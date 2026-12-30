// Duas cópias da Trilha abertas no mesmo aparelho: no celular, o APK e o app instalado pelo Chrome
// (ou uma aba); no computador, a janela do app e uma aba. As cópias dividem o armazenamento do
// navegador, então têm o mesmo id e o mesmo par: para o outro aparelho, são um aparelho só.
//
// Uso:
//   node tests/duas-copias.mjs
//   ORDEM=computador node tests/duas-copias.mjs   (ou ORDEM=celular: quem abre a conexão direta)
//
// Antes da 1.6.1, as duas cópias respondiam ao mesmo convite e a conexão caía antes de abrir ("sem
// conexão direta", estado final "disconnected"): o mesmo resultado do relatório de um computador com
// Windows e um celular Android em 21 de dezembro de 2026, que também aparece quando o Wi-Fi não deixa
// os aparelhos se falarem (rede.mjs, isolamento). Com o computador aberto duas vezes e
// ORDEM=computador, as 4 rodadas falhavam. Desde a 1.6.1, só uma cópia fica ativa por aparelho (js/copias.js). Confere:
//   - a cópia nova assume quando a outra está parada, e a outra para (aviso, sem relays, sem gravar);
//   - com o celular, e depois com o computador, aberto duas vezes, cada "Sincronizar agora" do outro
//     aparelho sincroniza, e a cópia parada nunca abre sessão;
//   - fechar a cópia parada não desfaz o estado do player da ativa;
//   - fechar a cópia ativa devolve a vez à parada, que recarrega;
//   - com a ativa tocando, a nova mostra o aviso e espera, e assume sozinha quando a música para;
//   - "Usar aqui" na parada: ela recarrega e assume, e a música da outra para;
//   - a parada que volta à frente, com a outra parada, assume sozinha;
//   - "Copiar detalhes": o relatório de 21 de dezembro (sem saber se conectou) continua "isolado";
//     com "connected" registrado, o motivo é "caiu".
// Nos testes, todas as páginas contam como à vista (o Chromium sem janela não esconde nenhuma).

import { canalSimulado } from './canal-simulado.mjs';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startServer } from './servidor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORDEM = process.env.ORDEM || '';
const ROUNDS = Math.max(1, +process.env.RODADAS || 4);
if (!['', 'computador', 'celular'].includes(ORDEM)) {
  console.error('ORDEM deve ser "computador" ou "celular" (quem abre a conexão direta).');
  process.exit(2);
}

const require = createRequire(import.meta.url);
let pw = null;
for (const id of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright']) {
  if (!id) continue;
  try {
    pw = require(id);
    break;
  } catch {}
}
if (!pw) {
  console.error('Playwright não encontrado. Instale com: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

const { server, port: PORT } = await startServer({ root: ROOT });
const URL_APP = `http://127.0.0.1:${PORT}/index.html`;
const CFG = { relays: [`ws://127.0.0.1:${PORT}/relay`], ice: [] };
const utf8 = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || '') ? {} : { LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' };
const browser = await pw.chromium.launch({
  env: { ...process.env, ...utf8 },
  args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection', '--autoplay-policy=no-user-gesture-required'],
});
const errors = [];
const watch = (p, who) => {
  p.on('console', (m) => m.type() === 'error' && errors.push(`[${who}] ${m.text()}`));
  p.on('pageerror', (e) => errors.push(`[${who}] ${e.message}`));
};
const setCfg = (cfg) => {
  window.__trilhaSync = cfg;
};
const canal = process.env.CANAL_SIMULADO === '1' && canalSimulado();
const pcCtx = await browser.newContext({ viewport: { width: 1280, height: 860 }, permissions: ['clipboard-read', 'clipboard-write'] });
if (canal) await canal(pcCtx);
await pcCtx.addInitScript(setCfg, CFG);
const celCtx = await browser.newContext({ ...pw.devices['Galaxy S24'] });
if (canal) await canal(celCtx);
await celCtx.addInitScript(setCfg, CFG);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const js = (p, fn, arg) => p.evaluate(fn, arg);
const until = (p, fn, arg, timeout = 15000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
// Como until, mas atravessa um recarregar da página (o contexto some no meio).
async function across(p, fn, arg, timeout = 20000) {
  const t0 = Date.now();
  for (;;) {
    try {
      if (await p.evaluate(fn, arg)) return;
    } catch {}
    if (Date.now() - t0 > timeout) throw new Error('não aconteceu em ' + timeout / 1000 + ' s: ' + String(fn).slice(0, 160));
    await sleep(150);
  }
}
async function openPage(ctx, who, { ready = true } = {}) {
  const p = await ctx.newPage();
  watch(p, who);
  await p.goto(URL_APP);
  if (ready) await p.waitForSelector('html.ready', { timeout: 20000 });
  return p;
}
// Quem tem o id menor abre a conexão direta.
async function forceOrder(p, who) {
  if (!ORDEM) return;
  const id = (ORDEM === who ? '0000' : 'ffff') + crypto.randomBytes(6).toString('hex');
  await js(p, async (id) => {
    await V.sync.start();
    const me = { ...V.sync.me, id };
    await V.store.setKv('sync:me', me);
    V.sync._t.setMe(me);
  }, id);
}

let passed = 0;
const failed = [];
function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (e) {
    failed.push(name);
    console.log('  ✗ ' + name + '\n      ' + String((e && e.message) || e).split('\n').slice(0, 6).join('\n      '));
  }
}

// O estado do par numa cópia: sessão aberta, última sincronização e última falha.
const state = (p) =>
  js(p, () => {
    const x = V.sync.list()[0];
    return x ? { session: x.session ? x.session.phase || 'sim' : null, synced: x.synced || 0, fail: x.fail, online: x.online, relays: x.relays } : null;
  });
// A trava de uma cópia: tem a vez, está parada, e o aviso na frente (texto).
const copia = (p) =>
  js(p, () => {
    const box = document.querySelector('.copia:not([hidden])');
    return { active: V.copia.active, dormant: V.copia.dormant, mute: V.copia.mute, ready: document.documentElement.classList.contains('ready'), notice: box ? box.textContent.replace(/\s+/g, ' ').trim() : '' };
  });
const idle = (p) => until(p, () => !V.sync.list().some((x) => x.session) && !V.player.isPlaying(), null, 40000);
const linked = (p) => until(p, () => V.sync.list()[0] && V.sync.list()[0].relays > 0, null, 20000);
// Uma rodada: "Sincronizar agora" em p e espera terminar (sincronizado de novo, ou falha).
async function round(p) {
  const before = (await state(p)).synced;
  await js(p, () => V.devices.syncNow(V.sync.pairs[0].id));
  const t0 = Date.now();
  let s = null;
  for (;;) {
    s = await state(p);
    if (!s.session && (s.synced > before || (s.fail && s.fail.at > t0))) break;
    if (Date.now() - t0 > 50000) break;
    await sleep(200);
  }
  return { ok: s.synced > before, fail: s.fail && s.fail.at > t0 ? s.fail : null, secs: Math.round((Date.now() - t0) / 100) / 10 };
}
const brief = (f) => (f ? `${f.why}${f.net ? ` (daqui: ${f.net.mine.join('+') || '-'}; de lá: ${f.net.peer.join('+') || '-'}; estado final: ${f.net.ice})` : ''}` : '');
// ROUNDS rodadas a partir de opener, contando as vezes em que a cópia parada tinha sessão.
async function rounds(opener, parked) {
  let stop = false;
  let seen = 0;
  const sampler = (async () => {
    while (!stop) {
      const s = await state(parked).catch(() => null);
      if (s && s.session) seen++;
      await sleep(150);
    }
  })();
  const results = [];
  for (let i = 0; i < ROUNDS; i++) {
    const r = await round(opener);
    results.push(r);
    console.log(`      rodada ${i + 1}: ${r.ok ? 'sincronizou' : 'falhou: ' + (brief(r.fail) || 'sem resposta em 50 s')} · ${r.secs} s`);
    await sleep(1000);
  }
  stop = true;
  await sampler;
  const bad = results.filter((r) => !r.ok);
  ok(!bad.length, `${bad.length} de ${ROUNDS} rodadas falharam: ${[...new Set(bad.map((r) => brief(r.fail) || 'sem resposta'))].join(' | ')}`);
  ok(seen === 0, `a cópia parada abriu sessão (${seen} amostras)`);
}
const tocar = (p) =>
  js(p, async () => {
    const id = [...V.lib.tracks.keys()][0];
    V.player.playContext([id], 0, { type: 'songs', id: 'songs', name: 'Músicas' });
    const t0 = Date.now();
    while (!V.player.isPlaying() && Date.now() - t0 < 10000) await new Promise((r) => setTimeout(r, 100));
    return { id, playing: V.player.isPlaying() };
  });

console.log(`\nDuas cópias da Trilha no mesmo aparelho · ${ROUNDS} rodadas por caso${ORDEM ? ` · abre a conexão: ${ORDEM}` : ''}`);
let pc = null;
let cel = null; // a cópia do celular com a vez
let celB = null;
let tocada = null;

await step('conecta o computador e o celular, e a primeira sincronização termina', async () => {
  pc = await openPage(pcCtx, 'computador');
  await forceOrder(pc, 'computador');
  await js(pc, () => V.ui.go('ajustes'));
  await pc.click('.set-list [data-id=sync]');
  await pc.click('#sync-set [data-act="sync-invite"]');
  await pc.waitForSelector('.dlg .pair-qr svg', { timeout: 10000 });
  await pc.click('.dlg [data-copy]');
  const link = await js(pc, () => navigator.clipboard.readText());
  cel = await openPage(celCtx, 'celular');
  await forceOrder(cel, 'celular');
  await cel.goto(link);
  await cel.waitForSelector('html.ready', { timeout: 20000 });
  await cel.waitForSelector('.dlg h2:has-text("Conectar aparelhos?")', { timeout: 10000 });
  await cel.click('.dlg .btn.primary');
  await until(pc, () => V.sync.list()[0] && V.sync.list()[0].synced > 0, null, 60000);
  await until(cel, () => V.sync.list()[0] && V.sync.list()[0].synced > 0, null, 60000);
  await pc.keyboard.press('Escape'); // fecha o QR
});

await step('celular aberto de novo, com a outra cópia parada: a nova assume e a outra para', async () => {
  await idle(cel);
  celB = await openPage(celCtx, 'celular, cópia 2');
  await until(cel, () => V.copia.dormant && !!document.querySelector('.copia:not([hidden])'), null, 10000);
  const a = await copia(cel);
  ok(/A Trilha foi aberta em outra janela/.test(a.notice) && /Usar aqui/.test(a.notice) && /app da Trilha e a Trilha aberta no Chrome/.test(a.notice), a.notice);
  ok(!a.active && a.mute, 'a cópia antiga devia parar: ' + JSON.stringify(a));
  ok((await state(cel)).relays === 0, 'a cópia parada continuou ligada aos relays');
  ok(await js(cel, () => document.activeElement && document.activeElement.dataset.copia === 'usar' && document.querySelector('#app').inert), 'o foco devia ficar no aviso, com o app inerte');
  const b = await copia(celB);
  ok(b.active && !b.mute && !b.notice, 'a cópia nova devia ter a vez: ' + JSON.stringify(b));
  await linked(celB);
});

await step('com o celular aberto duas vezes, cada “Sincronizar agora” do computador sincroniza, e a cópia parada não conecta', async () => {
  await sleep(1500); // o "estou aqui" da cópia nova chega ao computador
  await rounds(pc, cel);
});

await step('a cópia parada não grava: fechar a janela dela não desfaz o estado do player da outra', async () => {
  const t = await tocar(celB);
  ok(t.playing, 'a música não tocou');
  tocada = t.id;
  await js(celB, () => V.player.pause());
  await sleep(1200); // o player grava o estado meio segundo depois de pausar
  const antes = await js(celB, async () => {
    V.player.flush();
    await new Promise((r) => setTimeout(r, 300));
    return { ls: JSON.parse(localStorage.getItem('vitrola:player')), kv: await V.store.kv('player') };
  });
  ok(antes.ls && antes.ls.current === tocada && antes.kv && antes.kv.current === tocada, 'estado do player: ' + JSON.stringify(antes).slice(0, 200));
  await cel.close(); // a parada recebe pagehide e tentaria gravar o estado velho dela
  await sleep(800);
  const depois = await js(celB, async () => ({ ls: JSON.parse(localStorage.getItem('vitrola:player')), kv: await V.store.kv('player') }));
  ok(depois.ls.at === antes.ls.at && depois.ls.current === tocada, `a cópia parada gravou por cima no localStorage: ${JSON.stringify(depois.ls).slice(0, 160)}`);
  ok(depois.kv.current === tocada && depois.kv.at === antes.kv.at, `a cópia parada gravou por cima no banco: ${JSON.stringify(depois.kv).slice(0, 160)}`);
  cel = celB;
  celB = null;
});

await step('fechar a cópia com a vez devolve a vez à parada, que recarrega e continua de onde a outra parou', async () => {
  await idle(cel);
  const nova = await openPage(celCtx, 'celular, cópia 3');
  await until(cel, () => V.copia.dormant, null, 10000);
  ok((await copia(nova)).active, 'a cópia 3 devia ter a vez');
  await nova.close();
  await across(cel, () => V.copia.active && !V.copia.dormant && document.documentElement.classList.contains('ready'), null, 20000);
  ok(!(await copia(cel)).notice, 'o aviso continuou depois de a vez voltar');
  ok((await js(cel, () => V.player.current)) === tocada, 'depois de recarregar, o player devia estar na música da outra cópia');
  await linked(cel);
  const r = await round(pc);
  ok(r.ok, 'sincronizar depois: ' + (brief(r.fail) || 'sem resposta'));
});

await step('com a cópia ativa tocando, a nova mostra o aviso e espera; quando a música para, assume sozinha', async () => {
  await idle(cel);
  ok((await tocar(cel)).playing, 'a música não tocou');
  celB = await openPage(celCtx, 'celular, cópia 4', { ready: false });
  await until(celB, () => !!document.querySelector('.copia:not([hidden])') && /tocando música/.test(document.querySelector('.copia').textContent), null, 10000);
  await sleep(4000); // passa pelo menos uma pergunta de 3 s
  const b = await copia(celB);
  ok(!b.ready && !b.active && /A Trilha já está aberta em outra janela/.test(b.notice), 'a cópia nova devia esperar: ' + JSON.stringify(b));
  ok(await js(cel, () => V.player.isPlaying() && V.copia.active), 'a cópia que toca devia continuar');
  await js(cel, () => V.player.pause());
  await celB.waitForSelector('html.ready', { timeout: 15000 });
  await until(cel, () => V.copia.dormant, null, 10000);
  ok((await copia(celB)).active && !(await copia(celB)).notice, 'a cópia nova devia assumir sem o aviso');
});

await step('“Usar aqui” na cópia parada: ela recarrega e assume, e a música da outra para', async () => {
  ok((await tocar(celB)).playing, 'a música não tocou');
  await cel.click('.copia [data-copia="usar"]');
  await across(cel, () => V.copia.active && !V.copia.dormant && document.documentElement.classList.contains('ready'), null, 20000);
  await until(celB, () => V.copia.dormant && !V.player.isPlaying(), null, 10000);
  const b = await copia(celB);
  ok(/A Trilha foi aberta em outra janela/.test(b.notice), 'aviso na cópia que perdeu a vez: ' + b.notice);
  ok(await js(celB, () => !navigator.mediaSession || navigator.mediaSession.playbackState === 'none'), 'a cópia parada devia sair dos controles da tela de bloqueio');
});

await step('a cópia parada que volta à frente, com a outra parada, assume sozinha', async () => {
  await idle(cel);
  await js(celB, () => {
    const set = (v) => Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    set('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    set('visible');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await across(celB, () => V.copia.active && !V.copia.dormant && document.documentElement.classList.contains('ready'), null, 20000);
  await until(cel, () => V.copia.dormant, null, 10000);
  await cel.close();
  cel = celB;
  celB = null;
  await linked(cel);
});

await step('computador aberto duas vezes (janela do app e uma aba): cada “Sincronizar agora” do celular sincroniza, e a cópia parada não conecta', async () => {
  await idle(pc);
  const pcB = await openPage(pcCtx, 'computador, cópia 2');
  await until(pc, () => V.copia.dormant, null, 10000);
  ok(/A janela do app instalado e uma aba do navegador contam como duas/.test((await copia(pc)).notice), 'aviso no computador');
  await linked(pcB);
  await sleep(1500);
  await rounds(cel, pc);
  await pc.close();
  pc = pcB;
});

await step('“Copiar detalhes”: o relatório de 21 de dezembro continua “isolado”; “caiu” só com a conexão aberta', async () => {
  // "disconnected" sozinho não prova que os dois se acharam: no Chromium, ele também vem quando a
  // conexão nunca abriu (rede.mjs, isolamento). Só "connected" (net.up, desde a 1.6.1) prova.
  const report = (extra, par = {}) =>
    js(pc, async ([extra, par]) => {
      const orig = V.sync.list;
      const net = { mine: ['mdns', 'stun'], peer: ['ip', 'stun'], ice: 'disconnected', gotPeer: true, same: true, myNet: '', peerNet: 'wifi', ...extra };
      // O relatório antigo não oferecia câmera. Não herdar a oferta do celular emulado de hoje.
      V.sync.list = () => orig().map((x) => ({ ...x, show: '', ...par, fail: { at: Date.now(), why: 'sem conexão direta', net } }));
      try {
        await V.devices.copyDetails(V.sync.pairs[0].id);
        V.ui.go('ajustes', { force: true }); // desenha de novo, mesmo já em Ajustes
        V.ui.openSetting('sync');
        await new Promise((r) => setTimeout(r, 300));
        return { copied: await navigator.clipboard.readText(), screen: document.querySelector('#sync-set').textContent };
      } finally {
        V.sync.list = orig;
        V.ui.go('ajustes', { force: true });
      V.ui.openSetting('sync');
      }
    }, [extra, par]);
  const old = await report({}); // como veio da 1.6: sem "up" nem versão do outro
  ok(/motivo provável: isolado/.test(old.copied) && !/caiu/.test(old.copied), old.copied);
  const versao = await js(pc, () => V.versao);
  ok(/chegou a conectar: não deu para saber/.test(old.copied) && /O outro: Trilha anterior à 1\.6\.1/.test(old.copied) && old.copied.startsWith(`Trilha ${versao} · `), old.copied);
  ok(/O Celular Android não respondeu pelo Wi-Fi\. Deixe a Trilha aberta na tela dele e confira se os dois estão no mesmo Wi-Fi/.test(old.screen), 'texto na tela: ' + old.screen.slice(0, 300));
  // Num celular que exige a permissão de rede local (Android 17), lembra dela só quando não se sabe se está lá.
  ok(!/Dispositivos por perto/.test(old.screen), 'Android 14: não fala da permissão que ele não tem');
  const naoSei = await report({}, { os: 'Android 17', lan: '' });
  ok(/com o mesmo nome\. No Celular Android, confira também se o navegador tem a permissão “Dispositivos por perto”\./.test(naoSei.screen), 'Android 17 sem conferir: lembra da permissão: ' + naoSei.screen.slice(0, 500));
  const a17 = await report({}, { os: 'Android 17', lan: 'ok' });
  ok(/não respondeu pelo Wi-Fi/.test(a17.screen) && !/Dispositivos por perto/.test(a17.screen), 'Android 17 com a permissão: não manda conferir de novo: ' + a17.screen.slice(0, 500));
  ok(/· Android 17 · rede: wifi · rede local: liberada/.test(a17.copied), a17.copied);
  const semPermissao = await report({ peerLan: 'falta' }, { os: 'Android 17', lan: 'falta' });
  ok(/motivo provável: android-la/.test(semPermissao.copied) && /Falta uma permissão no .*toque em “Permitir no Android”/.test(semPermissao.screen), 'a falta no celular, vista do computador: ' + semPermissao.screen.slice(0, 500));
  const never = await report({ up: false, peerVer: '1.6.1' });
  ok(/motivo provável: isolado/.test(never.copied) && /chegou a conectar: não/.test(never.copied) && /O outro: Trilha 1\.6\.1 /.test(never.copied), never.copied);
  const up = await report({ up: true, peerVer: '1.6.1' });
  ok(/motivo provável: caiu/.test(up.copied) && /chegou a conectar: sim/.test(up.copied), up.copied);
  ok(/chegaram a se conectar, mas a conexão caiu/.test(up.screen), 'texto na tela: ' + up.screen.slice(0, 300));
});

await browser.close();
server.close();
if (errors.length) console.log('\nErros no console:\n  ' + [...new Set(errors)].slice(0, 12).join('\n  '));
console.log(`\n${failed.length || errors.length ? '✗' : '✓'} ${passed}/${passed + failed.length} etapas${errors.length ? ', com erros no console' : ''}`);
process.exit(failed.length || errors.length ? 1 : 0);
