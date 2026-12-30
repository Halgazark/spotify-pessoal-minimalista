// Teste de ponta a ponta dos aparelhos conectados (sync.js, nostr.js, qr.js e aparelhos.js): dois
// navegadores de verdade (Chromium, via Playwright), um no papel do computador e outro no de um
// celular Android, e um relay Nostr mínimo, local, no lugar dos relays públicos.
//
// Uso:
//   node tests/aparelhos.mjs <pasta_fixtures> [pasta_capturas]
//   ORDEM=computador node tests/aparelhos.mjs <pasta_fixtures>   (ou ORDEM=celular)
//   CELULAR=<pasta de outra versão> node tests/aparelhos.mjs <pasta_fixtures>   (ou COMPUTADOR=)
//
//   pasta_fixtures  saída de `python3 tests/make_fixtures.py <pasta>` (as músicas do computador).
//   pasta_capturas  onde salvar capturas de tela das etapas (e de cada etapa que falhar).
//   ORDEM           qual dos dois abre a conexão direta (o de id menor). Sem ela, os ids são
//                   sorteados, como no app; o resumo do fim diz qual abriu.
//   CELULAR, COMPUTADOR  a pasta da Trilha que aquele aparelho usa (a de uma versão anterior, por exemplo). Sem
//                   elas, os dois usam esta. Os aparelhos de uma pessoa nunca se atualizam na mesma hora: quem mexe
//                   no que eles se dizem roda os dois sentidos. Só pode falhar o que a versão antiga não fazia.
//
// Confere: o QR code e o link de pareamento (e os erros: código estragado, link aberto no próprio
// computador); a pergunta de quais músicas trazer; a transferência com "Parar" e "Sincronizar
// agora" nos dois aparelhos (um deles é sempre o que não abre a conexão direta); músicas, capas,
// letras, curtidas, playlists, contagens e Retrospectiva iguais nos dois; mudanças nos dois
// sentidos pelo relay, inclusive com um dos aparelhos fechado e com o relay fora do ar por uns
// segundos (e a reconexão na hora quando a tela acende); oferta e resposta perdidas no relay;
// remoção; "Receber de novo" no meio de um envio; apagar histórico; desconectar; e conectar de novo
// pelo "Ler código" do celular (câmera falsa do Chromium; o leitor de QR, que o Chromium do Linux não
// tem, é trocado por um que devolve o link do código). E, do lado do
// relay: assinaturas BIP-340 válidas, ids certos, a resposta ao AUTH (NIP-42) e só texto cifrado
// (nenhum nome de música).
//
// O relay e o site rodam num servidor só, numa porta livre (tests/servidor.mjs). O Chromium sobe com
// WebRTC liberado para endereços locais (no contêiner não há mDNS) e sem exigir clique para tocar. A
// conexão direta com o mDNS de verdade, entre duas redes, fica no teste de rede (tests/rede.mjs).

import { canalSimulado } from './canal-simulado.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startServer } from './servidor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = process.argv[2] ? path.resolve(process.argv[2]) : null;
const SHOTS = process.argv[3] ? path.resolve(process.argv[3]) : null;
if (!FIX || !fs.existsSync(path.join(FIX, 'biblioteca'))) {
  console.error('Uso: node tests/aparelhos.mjs <pasta_fixtures> [pasta_capturas]\n(a pasta vem de: python3 tests/make_fixtures.py <pasta>)');
  process.exit(2);
}
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ORDEM = process.env.ORDEM || '';
if (!['', 'computador', 'celular'].includes(ORDEM)) {
  console.error('ORDEM deve ser "computador" ou "celular" (quem abre a conexão direta).');
  process.exit(2);
}

/* ---------- Playwright ---------- */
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

/* ---------- BIP-340 (só para conferir as assinaturas que chegam ao relay) ---------- */
const FP = 2n ** 256n - 2n ** 32n - 977n;
const FN = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const GP = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n, 1n];
const md = (a, m = FP) => ((a % m) + m) % m;
function powm(b, e, m) {
  let r = 1n;
  b = md(b, m);
  for (; e > 0n; e >>= 1n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
  }
  return r;
}
function invm(a, m = FP) {
  let [x0, x1, r0, r1] = [0n, 1n, m, md(a, m)];
  while (r1) {
    const q = r0 / r1;
    [x0, x1] = [x1, x0 - q * x1];
    [r0, r1] = [r1, r0 - q * r1];
  }
  return md(x0, m);
}
// Pontos em coordenadas jacobianas [X, Y, Z]; Z = 0 é o infinito.
function jdbl([X, Y, Z]) {
  if (!Z || !Y) return [0n, 1n, 0n];
  const S = md(4n * X * Y * Y);
  const M = md(3n * X * X);
  const X3 = md(M * M - 2n * S);
  return [X3, md(M * (S - X3) - 8n * Y ** 4n), md(2n * Y * Z)];
}
function jadd(p, q) {
  if (!p[2]) return q;
  if (!q[2]) return p;
  const [X1, Y1, Z1] = p;
  const [X2, Y2, Z2] = q;
  const U1 = md(X1 * Z2 * Z2);
  const U2 = md(X2 * Z1 * Z1);
  const S1 = md(Y1 * Z2 ** 3n);
  const S2 = md(Y2 * Z1 ** 3n);
  if (U1 === U2) return S1 === S2 ? jdbl(p) : [0n, 1n, 0n];
  const H = md(U2 - U1);
  const R = md(S2 - S1);
  const X3 = md(R * R - H ** 3n - 2n * U1 * H * H);
  return [X3, md(R * (U1 * H * H - X3) - S1 * H ** 3n), md(H * Z1 * Z2)];
}
function jmul(p, k) {
  let acc = [0n, 1n, 0n];
  for (; k > 0n; k >>= 1n) {
    if (k & 1n) acc = jadd(acc, p);
    p = jdbl(p);
  }
  return acc;
}
const sha256 = (...parts) => crypto.createHash('sha256').update(Buffer.concat(parts)).digest();
const tagged = (tag, msg) => {
  const t = sha256(Buffer.from(tag));
  return sha256(t, t, msg);
};
function verify(pubHex, msgHex, sigHex) {
  try {
    const px = BigInt('0x' + pubHex);
    if (px >= FP) return false;
    const y2 = md(px ** 3n + 7n);
    let y = powm(y2, (FP + 1n) / 4n, FP);
    if (md(y * y) !== y2) return false;
    if (y & 1n) y = FP - y;
    const r = BigInt('0x' + sigHex.slice(0, 64));
    const s = BigInt('0x' + sigHex.slice(64, 128));
    if (r >= FP || s >= FN) return false;
    const e = md(BigInt('0x' + tagged('BIP0340/challenge', Buffer.concat([Buffer.from(sigHex.slice(0, 64), 'hex'), Buffer.from(pubHex, 'hex'), Buffer.from(msgHex, 'hex')])).toString('hex')), FN);
    const R = jadd(jmul(GP, s), jmul([px, FP - y, 1n], e));
    if (!R[2]) return false;
    const zi = invm(R[2]);
    const x = md(R[0] * zi * zi);
    const yy = md(R[1] * zi * zi * zi);
    return !(yy & 1n) && x === r;
  } catch {
    return false;
  }
}
// Vetores de teste da BIP-340 (0 e 1): a conferência do relay confere a si mesma antes.
if (
  !verify('f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9', '0'.repeat(64), 'e907831f80848d1069a5371b402410364bdf1c5f8307b0084c55f1ce2dca821525f66a4a85ea8b71e482a74f382d2ce5ebeee8fdb2172f477df4900d310536c0') ||
  !verify('dff1d77f2a671c5f36183726db2341be58feae1da2deced843240f7b502ba659', '243f6a8885a308d313198a2e03707344a4093822299f31d0082efa98ec4e6c89', '6896bd60eeae296db48a229ff71dfe071bde413e6d43f917dc8dcf8c78de33418906d11ac976abccb20b091292bff4ea897efcb639ea871cfa95f6de339e4b0a')
) {
  console.error('A conferência de assinaturas do teste está errada (vetores da BIP-340).');
  process.exit(2);
}

/* ---------- site e relay ---------- */
// O site e o relay Nostr mínimo ficam em tests/servidor.mjs (o teste de rede usa os mesmos).
// Cada aparelho com a sua versão (CELULAR, COMPUTADOR), ou os dois com esta.
const APP = { computador: path.resolve(process.env.COMPUTADOR || ROOT), celular: path.resolve(process.env.CELULAR || ROOT) };
const VER = Object.fromEntries(Object.entries(APP).map(([who, dir]) => [who, (fs.readFileSync(path.join(dir, 'js/util.js'), 'utf8').match(/V\.versao = '([^']+)'/) || [])[1]]));
const { server, relay, port: PORT, BIG } = await startServer({ root: APP.computador, phone: APP.celular, verify });
const URL_APP = `http://127.0.0.1:${PORT}/index.html`;
const CFG = { relays: [`ws://127.0.0.1:${PORT}/relay`], ice: [] };

/* ---------- navegadores ---------- */
const utf8 = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || '') ? {} : { LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' };
const browser = await pw.chromium.launch({
  env: { ...process.env, ...utf8 },
  args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
const errors = [];
let outage = false; // relay fora do ar de propósito: o navegador registra as tentativas de conexão
const watch = (p, who) => {
  p.on('console', (m) => m.type() === 'error' && !(outage && /^WebSocket connection to 'ws:\/\/127\.0\.0\.1:\d+\/relay' failed/.test(m.text())) && errors.push(`[${who}] ${m.text()}`));
  p.on('pageerror', (e) => errors.push(`[${who}] ${e.message}`));
};
const setCfg = (cfg) => {
  window.__trilhaSync = cfg;
};
// No aparelho que recebe a conexão, o Chromium anuncia o canal como aberto um instante antes de conseguir
// mandar, e o que sai nessa hora some, sem erro. No navegador é raro e depende de qual parte dele chega
// primeiro (2 em cerca de 420 sincronizações paravam por 60 s); aqui acontece sempre: o que sair antes de
// chegar algo do outro se perde.
const surdo = () => {
  const cedo = new WeakSet();
  const PC = window.RTCPeerConnection;
  window.RTCPeerConnection = class extends PC {
    constructor(...a) {
      super(...a);
      this.addEventListener('datachannel', ({ channel }) => {
        cedo.add(channel);
        channel.addEventListener('message', () => cedo.delete(channel), { once: true });
      });
    }
  };
  const send = RTCDataChannel.prototype.send;
  RTCDataChannel.prototype.send = function (data) {
    if (!cedo.has(this)) return send.call(this, data);
    console.error('mensagem perdida: saiu antes de o canal poder mandar: ' + String(data).slice(0, 80));
  };
};
const canal = process.env.CANAL_SIMULADO === '1' && canalSimulado();
const pcCtx = await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'dark', deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'] });
if (canal) await canal(pcCtx);
await pcCtx.addInitScript(setCfg, CFG);
await pcCtx.addInitScript(surdo);
const celCtx = await browser.newContext({ ...pw.devices['Galaxy S24'], colorScheme: 'light' });
if (canal) await canal(celCtx);
await celCtx.addInitScript(setCfg, CFG);
await celCtx.addInitScript(surdo);
// Celular: o leitor de QR do Chrome do Android (BarcodeDetector) não existe no Chromium do Linux; este
// devolve o que estiver em window.__qr. E a conta das câmeras ligadas, para ver que o leitor desliga.
await celCtx.addInitScript(() => {
  if (!('BarcodeDetector' in window))
    window.BarcodeDetector = class {
      static async getSupportedFormats() {
        return ['qr_code'];
      }
      async detect() {
        return window.__qr ? [{ rawValue: window.__qr, format: 'qr_code' }] : [];
      }
    };
  const md = navigator.mediaDevices;
  if (!md || !md.getUserMedia) return;
  const streams = [];
  const get = md.getUserMedia.bind(md);
  md.getUserMedia = async (c) => {
    const st = await get(c);
    streams.push(st);
    return st;
  };
  window.__camLive = () => streams.filter((st) => st.getTracks().some((t) => t.readyState === 'live')).length;
});
async function openPage(ctx, who, url = URL_APP, before) {
  const p = await ctx.newPage();
  watch(p, who);
  if (before) await before(p);
  await p.goto(url);
  await p.waitForSelector('html.ready', { timeout: 20000 });
  return p;
}

/* ---------- mini harness ---------- */
let passed = 0;
const failed = [];
let pc = null;
let cel = null;
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}
// Com uma versão em cada aparelho, os dois continuam na sua do começo ao fim (o navegador e o service worker não as misturam).
async function own() {
  if (VER.computador === VER.celular) return;
  for (const [p, who] of [[pc, 'computador'], [cel, 'celular']]) {
    if (!p || p.isClosed()) continue;
    const v = await p.evaluate(() => V.versao);
    ok(v === VER[who], `o ${who} está na ${v}, e devia estar na ${VER[who]}`);
  }
}
async function step(name, fn) {
  try {
    await fn();
    await own();
    passed++;
    console.log('  ✓ ' + name);
  } catch (e) {
    failed.push(name);
    console.log('  ✗ ' + name + '\n      ' + String((e && e.message) || e).split('\n').slice(0, 3).join('\n      '));
    // O estado da sincronização nos dois, para entender a falha sem rodar de novo.
    for (const [p, who] of [[pc, 'computador'], [cel, 'celular']]) {
      if (!p || p.isClosed()) continue;
      const st = await p.evaluate(() => JSON.stringify(V.sync.list().map((x) => ({ ...x, stats: undefined })))).catch(() => '?');
      console.log(`      ${who}: ${st.slice(0, 600)}`);
    }
    if (SHOTS) {
      for (const [p, who] of [[pc, 'computador'], [cel, 'celular']]) if (p && !p.isClosed()) await p.screenshot({ path: path.join(SHOTS, `falha-${slug(name)}-${who}.png`) }).catch(() => {});
    }
  }
}
const shot = async (p, name) => {
  if (!SHOTS || !p) return;
  await sleep(450); // o fim das animações de entrada (diálogo, aviso)
  await p.screenshot({ path: path.join(SHOTS, name + '.png') });
};
// Cola um texto no equalizador, como a pessoa faria (js/equalizador-tela.js).
const paste = (p, text) => js(p, (text) => V.eq.commit(V.curvas.paste(V.eq.lines, text).lines, 'colar'), text);
const until = (p, fn, arg, timeout = 15000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const js = (p, fn, arg) => p.evaluate(fn, arg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const toastHas = (p, text, timeout = 15000) => until(p, (t) => [...document.querySelectorAll('#toasts .toast')].some((x) => (t.startsWith('/') ? new RegExp(t.slice(1, -1)) : null)?.test(x.textContent) ?? x.textContent.includes(t)), text, timeout);
async function waitNode(fn, timeout, msg) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > timeout) throw new Error(msg);
    await sleep(100);
  }
}
// Uma escuta de verdade: toca a música 4× mais rápido até contar (5 s de música) e pausa.
async function listen(p, id) {
  const n = await js(p, () => V.lib.history.length);
  await js(p, (id) => V.player.playContext([id], 0, { type: 'songs', id: 'songs', name: 'Músicas' }), id);
  await until(p, () => V.player.isPlaying() && V.player.audio.currentTime > 0.05, null, 15000);
  await js(p, () => (V.player.audio.playbackRate = 4));
  await until(p, (n) => V.lib.history.length > n, n, 20000);
  await js(p, () => {
    V.player.audio.playbackRate = 1;
    if (V.player.isPlaying()) V.player.toggle();
  });
}
const copies = (p) => js(p, () => [...V.lib.tracks.values()].filter((t) => t.from).length);
// Com ORDEM, troca o id deste aparelho antes de conectar: quem tem o id menor abre a conexão direta.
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
let opener = ''; // quem abriu a conexão direta (o de id menor)
const pairId = (p) => js(p, () => V.sync.pairs[0] && V.sync.pairs[0].id);
// O que os dois aparelhos devem ter igual.
const snap = (p) =>
  js(p, async () => {
    const tracks = [...V.lib.tracks.values()].filter((t) => t.src !== 'demo').sort((a, b) => (a.id < b.id ? -1 : 1));
    const log = await V.retro.load();
    return {
      ids: tracks.map((t) => t.id).join(','),
      titles: tracks.map((t) => t.title).join('|'),
      albums: tracks.map((t) => t.album + '/' + t.artists.join('+')).join('|'),
      liked: tracks.filter((t) => t.liked).map((t) => t.id).join(','),
      plays: tracks.map((t) => t.plays || 0).join(','),
      covers: tracks.map((t) => (t.cover ? (V.lib.covers.has(t.cover) ? 'ok' : 'falta') : '-')).join(','),
      lyr: tracks.map((t) => t.lyr || 0).join(','),
      pls: [...V.lib.playlists.values()].map((x) => x.name + ':' + x.ids.join('+')).sort().join('|'),
      log: log.map((e) => e.at + ':' + e.id).sort().join(','),
      hist: V.lib.history.map((h) => h.at + ':' + h.id).sort().join(','),
      eq: [...V.curvas.items(V.eq.lines).values()].map((x) => x.line).sort().join('; '),
    };
  });

console.log('\nComputador (1280×860, escuro) e celular Android (Galaxy S24, claro)');
const ids = {}; // músicas usadas nas etapas, pelo título
let link = '';
let plId = '';

await step('dentro de uma moldura (como no artefato do Claude), a seção explica onde funciona', async () => {
  const p = await pcCtx.newPage();
  watch(p, 'moldura');
  await p.goto(`http://127.0.0.1:${PORT}/__iframe.html`);
  const f = p.frameLocator('iframe');
  await f.locator('.set-list [data-id=sync]').click({ timeout: 20000 });
  await f.locator('#sync-set').waitFor({ timeout: 20000 });
  const text = await f.locator('#sync-set').textContent();
  ok(/Dentro do Claude/.test(text) && (await f.locator('#sync-set [data-act="sync-invite"]').count()) === 0, text);
  await p.close();
});

await step('computador: importa a pasta de teste (21 músicas copiadas)', async () => {
  pc = await openPage(pcCtx, 'computador');
  await forceOrder(pc, 'computador');
  await pc.setInputFiles('#in-folder', path.join(FIX, 'biblioteca'));
  await until(pc, () => !V.lib.importing && [...V.lib.tracks.values()].filter((t) => t.src === 'blob').length === 21 && ![...V.lib.tracks.values()].some((t) => t.src === 'demo'), null, 90000);
  Object.assign(
    ids,
    await js(pc, () => {
      const by = (title) => [...V.lib.tracks.values()].find((t) => t.title === title).id;
      return { mar: by('Canção do Mar'), noite: by('夜の海'), abertura: by('Abertura'), segunda: by('Segunda'), expresso: by('Expresso'), coado: by('Coado'), ensaio: by('Ensaio Geral'), take: by('Take Dois'), vento: by('Vento Sul'), antiga: by('Tag Antiga'), xss: by('<img src=x onerror="window.__xss=1">'), ruido: by('Ruído MP3') };
    })
  );
});

await step('computador: curtidas, uma playlist, curvas do equalizador, escutas e contagens antigas antes de conectar', async () => {
  await paste(pc, 'curva grave-mar = +6 +4 +2 0 0 0 0 0 0 0\nMaré Alta | * | grave-mar\n\n# ===== Para o café =====\nTrio Garoa | Expresso | 0 0 0 0 0 +1 +2 +2 0 0');
  plId = await js(pc, (ids) => {
    V.lib.toggleLike(ids.mar);
    V.lib.toggleLike(ids.xss);
    const t = V.lib.tracks.get(ids.antiga);
    t.plays = 5; // tocada 5 vezes antes do diário de escuta existir
    V.lib.saveTrack(t);
    return V.lib.createPlaylist('Viagem', [ids.abertura, ids.segunda, ids.mar]).id;
  }, ids);
  await listen(pc, ids.mar);
  await listen(pc, ids.expresso);
  await listen(pc, ids.ruido);
  const s = await js(pc, (ids) => ({ h: V.lib.history.length, p: V.lib.tracks.get(ids.mar).plays }), ids);
  ok(s.h === 3 && s.p === 1, JSON.stringify(s));
});

// Os textos mudaram na 2.0.3 (o outro aparelho pode ser um tablet): uma versão anterior num dos dois ainda diz “o celular”.
const WAITING = /Esperando o (outro aparelho|celular)/;
const waiting = () => /Esperando o (outro aparelho|celular)/.test(document.querySelector('.dlg .pair-st').textContent);

await step('computador: Ajustes → Seus aparelhos → “Conectar outro aparelho” mostra o QR code do link', async () => {
  await js(pc, () => (V.ui.go('ajustes'), V.ui.openSetting('sync')));
  const sec = await pc.textContent('#sync-set');
  ok(/Tenha no celular( e no tablet)? as mesmas músicas daqui/.test(sec), sec);
  await pc.click('#sync-set [data-act="sync-invite"]');
  await pc.waitForSelector('.dlg .pair-qr svg', { timeout: 10000 });
  await until(pc, waiting, null, 10000);
  await pc.click('.dlg [data-copy]');
  link = await js(pc, () => navigator.clipboard.readText());
  ok(new RegExp(`^http://127\\.0\\.0\\.1:${PORT}/#parear=[A-Za-z0-9_-]{22}$`).test(link), 'link: ' + link);
  // O navegador reescreve o SVG ao montar (aspas, tags vazias): compara montado com montado.
  const same = await js(pc, (url) => {
    const box = document.createElement('div');
    box.innerHTML = V.qr.svg(url, { ecl: 'M', border: 4, label: document.querySelector('.dlg .pair-qr svg').getAttribute('aria-label') });
    return document.querySelector('.dlg .pair-qr').innerHTML === box.innerHTML;
  }, link);
  ok(same, 'o QR na tela não é o do link copiado');
  await toastHas(pc, 'Link copiado');
  await shot(pc, 'computador-qr');
  if (SHOTS) await pc.locator('.dlg .pair-qr').screenshot({ path: path.join(SHOTS, 'qr-code.png') });
});

await step('o link aberto no próprio computador (outra aba) explica que é para o outro aparelho', async () => {
  // Uma Trilha ativa por aparelho (js/copias.js): a aba nova espera, porque a outra está conectando,
  // e o aviso explica que o link é para o outro aparelho. Antes da 1.6.1, a aba abria e o computador
  // respondia "self" ao convite.
  const tab = await pcCtx.newPage();
  watch(tab, 'computador, outra aba');
  await tab.goto(link);
  await tab.waitForSelector('.copia:not([hidden])', { timeout: 10000 });
  await tab.waitForFunction(() => /próprio aparelho que mostra o código/.test(document.querySelector('.copia').textContent), null, { timeout: 10000 });
  const text = await tab.textContent('.copia');
  ok(/A Trilha já está aberta em outra janela/.test(text) && /Usar aqui/.test(text), text);
  ok(!/parear/.test(await js(tab, () => location.hash)), 'o código ficou no endereço da aba');
  ok(await js(tab, () => !document.documentElement.classList.contains('ready') && !V.copia.active), 'a aba devia esperar, sem abrir a biblioteca');
  await tab.close();
  ok(WAITING.test(await pc.textContent('.dlg .pair-st')), 'o código do computador parou de valer');
  ok(await js(pc, () => V.copia.active && !V.copia.dormant), 'o computador perdeu a vez para a aba');
});

await step('celular: código estragado no link dá um aviso claro; a Trilha pergunta uma vez por link, também já aberta', async () => {
  // Instalada, a Trilha recebe o endereço em que abriu duas vezes: na página e na fila de abertura do navegador.
  cel = await openPage(celCtx, 'celular', URL_APP + '#parear=abc', (p) =>
    p.addInitScript(() => {
      const { href } = location;
      if (/#parear=/.test(href)) Object.defineProperty(window, 'launchQueue', { configurable: true, value: { setConsumer: (f) => f({ targetURL: href, files: [] }) } });
    })
  );
  await forceOrder(cel, 'celular');
  const refused = async () => {
    await cel.waitForSelector('.dlg h2:has-text("Conectar aparelhos?")', { timeout: 10000 });
    await cel.click('.dlg .btn.primary');
    await cel.waitForSelector('.dlg h2:has-text("Não deu para conectar")', { timeout: 10000 });
    ok(/Este código não funciona/.test(await cel.textContent('.dlg')), 'aviso');
    await cel.click('.dlg .btn.primary');
    await cel.waitForSelector('.dlg', { state: 'detached' });
    await sleep(500);
    ok(!(await cel.locator('.dlg').count()), 'a Trilha perguntou duas vezes pelo mesmo link');
  };
  await refused();
  // Com a janela já aberta, o endereço só chega pela fila.
  await js(cel, (url) => V.pwa.launch({ targetURL: url }), URL_APP + '#parear=abc');
  await refused();
});

await step('celular: abre o link do QR; o código sai do endereço e a Trilha pergunta antes de conectar', async () => {
  await cel.goto(link);
  await cel.waitForSelector('html.ready', { timeout: 20000 });
  ok(!/parear/.test(await js(cel, () => location.href)), 'o código ficou no endereço');
  await cel.waitForSelector('.dlg h2:has-text("Conectar aparelhos?")', { timeout: 10000 });
  await shot(cel, 'celular-confirmar');
  await cel.click('.dlg .btn.primary');
});

await step('os dois se conectam: avisos, o QR fecha e cada um vê o outro em Ajustes', async () => {
  await toastHas(pc, 'Conectado com o Celular Android', 30000);
  await toastHas(cel, 'Conectado com o Computador Linux', 30000);
  await until(pc, () => !document.querySelector('.dlg .pair-qr'), null, 5000);
  await until(cel, () => V.ui.route.v === 'ajustes' && document.querySelector('#sync-set .dev b'), null, 5000);
  ok((await cel.textContent('#sync-set .dev b')) === 'Computador Linux', 'nome no celular');
  await until(pc, () => document.querySelector('#sync-set .dev b') && document.querySelector('#sync-set .dev b').textContent === 'Celular Android', null, 5000);
  ok((await pairId(pc)) === (await pairId(cel)), 'os dois guardaram pares diferentes');
  opener = (await js(pc, () => V.sync.me.id)) < (await js(cel, () => V.sync.me.id)) ? 'computador' : 'celular';
  ok(!ORDEM || opener === ORDEM, `ORDEM=${ORDEM}, mas quem abre a conexão é o ${opener}`);
});

await step('celular: pergunta quais músicas trazer, com quantas são e o tamanho', async () => {
  await cel.waitForSelector('.dlg h2:has-text("Quais músicas trazer?")', { timeout: 30000 });
  const text = await cel.textContent('.dlg');
  ok(/O Computador Linux tem 21 músicas que não estão aqui/.test(text), text);
  ok((await cel.locator('.dlg [data-choice="curtidas"]').count()) === 1, 'sem a opção “Só as curtidas e as das playlists”');
  ok(/4 músicas/.test(await cel.textContent('.dlg [data-choice="curtidas"]')), 'curtidas + playlist deviam ser 4');
  await shot(cel, 'celular-pergunta');
  // O envio fica devagar (um arquivo a cada 350 ms), para dar tempo de ver o andamento e de parar.
  await js(pc, () => {
    const get = V.lib.getFile;
    window.__getFile = get;
    V.lib.getFile = async (t, ask) => (await new Promise((r) => setTimeout(r, 350)), get(t, ask));
  });
  await cel.click('.dlg [data-choice="tudo"]');
});

await step('andamento na linha do aparelho em Ajustes e no cabeçalho das outras telas, sem cobrir a navegação', async () => {
  const line = (p, what) =>
    until(
      p,
      (what) => {
        const q = (s) => document.querySelector('#sync-set ' + s);
        return new RegExp(`^${what} \\d+ de 21 músicas`).test(q('[data-dev-st]').textContent) && !q('[data-dev-m]').hidden && q('[data-dev-go]').textContent === 'Parar' && document.querySelector('#task').hidden && !document.querySelector('#sync-progress')?.offsetWidth;
      },
      what,
      20000
    );
  await Promise.all([line(cel, 'Recebendo'), line(pc, 'Enviando')]);
  await shot(cel, 'celular-recebendo');
  await shot(pc, 'computador-enviando');
  for (const p of [cel, pc]) await js(p, () => V.ui.go('inicio'));
  const indicator = (p, title) => until(p, (t) => {
    const b = document.querySelector('#sync-progress');
    if (!b) return !document.querySelector('#task').hidden && document.querySelector('#task-title').textContent === t; // outra versão
    const r = b.getBoundingClientRect();
    return document.querySelector('#task').hidden && b.title.startsWith(t) && /^\d+%$/.test(b.textContent) &&
      r.height >= 44 && r.width <= 90 && r.bottom <= document.querySelector('#main').getBoundingClientRect().top &&
      b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  }, title, 10000);
  await Promise.all([indicator(cel, 'Recebendo do Computador Linux'), indicator(pc, 'Enviando para o Celular Android')]);
  await shot(cel, 'celular-recebendo-inicio');
  if (await cel.locator('#sync-progress').count()) {
    await cel.click('#sync-progress');
    await cel.waitForSelector('.sync-detail .meter[aria-valuenow]');
    ok(/de 21 músicas/.test(await cel.innerText('.sync-detail')), 'faltou a contagem de músicas');
    await cel.keyboard.press('Escape');
    ok(await cel.locator('#sync-progress:focus').count(), 'fechar deve devolver o foco e manter o envio');
    await cel.click('.tabs [data-go="biblioteca"]');
    await indicator(cel, 'Recebendo do Computador Linux');
  }
  await js(pc, () => (V.ui.go('ajustes'), V.ui.openSetting('sync')));
  await line(pc, 'Enviando');
});

await step('“Parar” no celular interrompe o envio, e ele não recomeça sozinho', async () => {
  await until(cel, () => V.sync.list()[0].session && V.sync.list()[0].session.recv.n >= 3, null, 30000);
  if (await cel.locator('#sync-progress').count()) {
    await cel.click('#sync-progress');
    await cel.click('.sync-detail button:has-text("Parar")');
    ok(await cel.locator('#sync-progress').isHidden(), 'o indicador ficou após parar');
  } else await cel.click('#task [data-act="sync-stop"]'); // outra versão
  await toastHas(cel, 'Envio parado');
  await js(cel, () => (V.ui.go('ajustes'), V.ui.openSetting('sync')));
  const n = await copies(cel);
  ok(n >= 3 && n < 21, 'recebidas: ' + n);
  await until(pc, () => !V.sync.list()[0].session && document.querySelector('#task').hidden && !document.querySelector('#sync-progress')?.offsetWidth, null, 10000);
  // O computador fica sabendo que foi uma pausa lá, não uma falha.
  await toastHas(pc, 'O envio foi pausado no Celular Android', 10000);
  await sleep(4000);
  const after = await js(cel, () => ({ n: [...V.lib.tracks.values()].filter((t) => t.from).length, s: !!V.sync.list()[0].session, st: document.querySelector('#sync-set [data-dev-st]').textContent, task: document.querySelector('#task').hidden }));
  ok(after.n === n && !after.s && after.task, 'recomeçou sozinho: ' + JSON.stringify(after));
  ok(/Pausado aqui/.test(after.st), after.st);
  const st = await pc.textContent('#sync-set [data-dev-st]');
  ok(/Pausado no Celular Android/.test(st), 'computador: ' + st);
  await shot(cel, 'celular-pausado');
});

await step('“Sincronizar agora” no celular continua de onde parou, na hora', async () => {
  const before = await copies(cel);
  await cel.click('#sync-set [data-act="sync-now"]');
  await until(cel, (b) => [...V.lib.tracks.values()].filter((t) => t.from).length >= b + 3, before, 20000);
  ok(!(await js(pc, () => V.sync.list()[0].held)), 'o computador continuou achando que o celular estava pausado');
});

await step('“Parar” no computador pausa o envio; o celular avisa que pausou lá e não insiste', async () => {
  await pc.click('#sync-set [data-act="sync-stop"]');
  await toastHas(pc, 'Envio parado');
  await until(pc, () => document.querySelector('#sync-set [data-dev-go]').textContent === 'Sincronizar agora', null, 3000);
  await toastHas(cel, 'O envio foi pausado no Computador Linux', 10000);
  await until(cel, () => !V.sync.list()[0].session && document.querySelector('#task').hidden && !document.querySelector('#sync-progress')?.offsetWidth, null, 10000);
  const n = await copies(cel);
  ok(n < 21, 'o envio terminou antes de parar');
  await sleep(4000);
  const after = await js(cel, () => ({ n: [...V.lib.tracks.values()].filter((t) => t.from).length, s: !!V.sync.list()[0].session, st: document.querySelector('#sync-set [data-dev-st]').textContent }));
  ok(after.n === n && !after.s && !(await js(pc, () => !!V.sync.list()[0].session)), 'recomeçou sozinho: ' + JSON.stringify(after));
  ok(/Pausado no Computador Linux/.test(after.st), 'celular: ' + after.st);
  const st = await pc.textContent('#sync-set [data-dev-st]');
  ok(/Pausado aqui/.test(st), 'computador: ' + st);
  await shot(pc, 'computador-pausado');
});

await step('“Sincronizar agora” no computador continua e termina (21 músicas)', async () => {
  const before = await copies(cel);
  await pc.click('#sync-set [data-act="sync-now"]');
  await toastHas(cel, `/${21 - before} músicas recebidas do Computador Linux/`, 30000);
  await toastHas(pc, 'músicas enviadas para o Celular Android', 10000);
  ok((await copies(cel)) === 21, 'faltaram músicas');
  await until(cel, () => document.querySelector('#task').hidden && !document.querySelector('#sync-progress')?.offsetWidth && !V.sync.list()[0].session, null, 10000);
  await js(pc, () => (V.lib.getFile = window.__getFile));
  // As linhas dos aparelhos em Ajustes acompanham o fim: sem "Recebendo", sem barra, sem "Pausado",
  // com as 21.
  const row = () =>
    js(cel, () => ({
      st: document.querySelector('#sync-set [data-dev-st]').textContent,
      n: document.querySelector('#sync-set [data-dev-n]').textContent,
      bar: !document.querySelector('#sync-set [data-dev-m]').hidden,
      bodies: document.querySelectorAll('#sync-body').length,
      vis: document.visibilityState,
      list: JSON.stringify({ ...V.sync.list()[0], stats: undefined }),
    }));
  const done = (r) => !/Recebendo|Pausado/.test(r.st) && /sincronizado/.test(r.st) && !r.bar && /^21 músicas vieram de lá$/.test(r.n);
  const t0 = Date.now();
  let r = await row();
  while (Date.now() - t0 < 5000 && !done(r)) {
    await sleep(200);
    r = await row();
  }
  ok(done(r), 'a linha do aparelho ficou parada: ' + JSON.stringify(r));
  // No computador, a conexão fecha um instante depois (o "bye"): espera a linha assentar.
  const pcRow = () => document.querySelector('#sync-set [data-dev-st]').textContent;
  await until(pc, () => !V.sync.list()[0].session && /sincronizado/.test(document.querySelector('#sync-set [data-dev-st]').textContent), null, 10000).catch(() => {});
  const st = await js(pc, pcRow);
  ok(/sincronizado/.test(st) && !/Pausado|Sincronizando|Enviando/.test(st), 'computador: ' + st);
});

await step('celular: as mesmas músicas, capas, letras, curtidas, playlist, curvas do equalizador, contagens e Retrospectiva', async () => {
  const a = await snap(pc);
  ok(a.eq.split('; ').length === 3, 'as curvas do computador: ' + a.eq);
  const b = await snap(cel);
  for (const k of Object.keys(a)) ok(a[k] === b[k], `${k} diferente:\n computador: ${a[k].slice(0, 300)}\n celular:    ${b[k].slice(0, 300)}`);
  const plays = await js(cel, (id) => V.lib.tracks.get(id).plays, ids.antiga);
  ok(plays === 5, 'as 5 vezes de antes do diário não vieram: ' + plays);
  ok(!(await js(cel, () => [...V.lib.tracks.values()].some((t) => t.src === 'demo'))), 'as músicas de exemplo continuaram');
  ok(!(await js(cel, () => window.__xss)), 'o título com HTML virou código');
  await shot(cel, 'celular-pronto');
});

// Até a 1.6.2, a limpeza das músicas de exemplo, na primeira música recebida, levava as capas que esperavam
// a música delas. Aqui elas somem de propósito, e a Trilha é aberta de novo, como depois de atualizar.
await step('celular: capas que faltam em músicas que já estão lá voltam sozinhas quando a Trilha abre de novo', async () => {
  const withCover = (p) => js(p, () => [...V.lib.tracks.values()].filter((t) => t.cover && V.lib.covers.has(t.cover)).length);
  const want = await withCover(cel);
  await js(cel, async () => {
    for (const id of [...V.lib.covers.keys()]) await V.store.del('covers', id);
  });
  await cel.close();
  cel = await openPage(celCtx, 'celular');
  ok(want > 0 && (await withCover(cel)) < want, 'as capas deviam ter sumido antes de voltar');
  await until(cel, (n) => [...V.lib.tracks.values()].filter((t) => t.cover && V.lib.covers.has(t.cover)).length === n, want, 40000);
  await until(cel, () => !V.sync.list()[0].session && !V.sync.pairs[0].need, null, 10000);
  await js(cel, () => V.ui.go('albuns'));
  await until(cel, () => document.querySelectorAll('#view img.cover[src^="blob:"]').length > 0, null, 5000);
  await js(cel, () => (V.ui.go('ajustes'), V.ui.openSetting('sync')));
});

await step('celular: toca uma música recebida', async () => {
  await js(cel, (id) => V.player.playContext([id], 0, { type: 'songs', id: 'songs', name: 'Músicas' }), ids.noite);
  await until(cel, () => V.player.isPlaying() && V.player.audio.currentTime > 0.3, null, 15000);
  await js(cel, () => V.player.isPlaying() && V.player.toggle());
});

await step('a Trilha sai da tela no celular: o computador diz “Aberto em segundo plano”, e volta ao normal com ela', async () => {
  // O Chromium sem janela não esconde nenhuma página: quem diz que ela saiu da tela é o teste.
  const screen = (v) => js(cel, (v) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v });
    document.dispatchEvent(new Event('visibilitychange'));
  }, v);
  const says = (re) => until(pc, (re) => new RegExp(re).test(document.querySelector('.dev [data-dev-st]').textContent), re, 10000);
  await js(pc, () => (V.ui.go('ajustes'), V.ui.openSetting('sync')));
  await says('^Aberto agora');
  await screen('hidden');
  await says('^Aberto em segundo plano');
  await screen('visible');
  await says('^Aberto agora');
});

await step('curtida no celular chega ao computador pelo relay, sem conexão direta', async () => {
  ok(!(await js(cel, () => !!V.sync.list()[0].session)), 'havia uma conexão direta aberta');
  await js(cel, (id) => V.lib.toggleLike(id), ids.coado);
  await until(pc, (id) => !!V.lib.tracks.get(id).liked, ids.coado, 40000);
  ok(!(await js(pc, () => !!V.sync.list()[0].session)), 'veio por conexão direta, não pelo relay');
});

await step('curva mudada no celular vale no computador, na música que está tocando, e a excluída sai', async () => {
  // no computador, uma música do artista da curva, tocando
  await js(pc, (id) => V.player.playContext([id], 0, { type: 'songs', id: 'songs', name: 'Músicas' }), ids.mar);
  await until(pc, () => V.player.isPlaying() && V.eq.now.name === 'grave-mar' && V.eq.now.real[0] === 6, null, 15000);
  await js(cel, () => V.eq.commit(V.curvas.save(V.eq.lines, 'grave-mar', [-3, 0, 0, 0, 0, 0, 0, 0, 0, 1], false).lines, 'curva'));
  await until(pc, () => V.eq.now.real && V.eq.now.real[0] === -3, null, 40000);
  await js(cel, () => V.eq.commit(V.curvas.drop(V.eq.lines, V.curvas.dropCurve(V.eq.lines, 'grave-mar')), 'excluir'));
  await until(pc, () => !V.eq.data.curves.has('grave-mar') && !V.eq.now.rule, null, 40000);
  ok(await js(pc, () => V.eq.data.rules.length === 1 && V.eq.copies[0].why === 'aparelho'), 'a outra regra continua, e há uma cópia de antes');
  await js(pc, () => V.player.isPlaying() && V.player.toggle());
});

await step('escuta no celular soma no computador: contagem, tocadas recentemente e Retrospectiva', async () => {
  const before = await js(pc, (id) => V.lib.tracks.get(id).plays || 0, ids.vento);
  await js(pc, () => V.retro.load());
  await listen(cel, ids.vento);
  const at = await js(cel, () => V.lib.history[0].at);
  await until(pc, ([id, n, at]) => (V.lib.tracks.get(id).plays || 0) === n + 1 && (V.retro.log || []).some((e) => e.at === at && e.id === id) && V.lib.history.some((h) => h.at === at && h.id === id), [ids.vento, before, at], 40000);
});

await step('playlist editada no computador muda no celular', async () => {
  await js(pc, ([pid, id]) => V.lib.addToPlaylist(pid, [id]), [plId, ids.take]);
  await until(cel, ([pid, id]) => V.lib.playlists.get(pid) && V.lib.playlists.get(pid).ids.includes(id), [plId, ids.take], 40000);
});

await step('com o celular fechado, o computador muda; ao abrir, o celular recebe o recado guardado no relay', async () => {
  await cel.close();
  const t0 = Math.floor(Date.now() / 1000);
  const n0 = relay.events.filter((e) => e.kind === 30078).length;
  await js(pc, ([id, pid]) => {
    V.lib.toggleLike(id);
    V.lib.deletePlaylist(pid);
  }, [ids.ensaio, plId]);
  await paste(pc, 'curva brisa = 0 0 0 0 0 0 0 +1 +2 +2\nMaré Alta | * | brisa');
  await waitNode(() => relay.events.filter((e) => e.kind === 30078).length > n0 && relay.events.some((e) => e.kind === 30078 && e.created_at >= t0), 40000, 'o computador não publicou o recado');
  cel = await openPage(celCtx, 'celular');
  await until(cel, ([id, pid]) => !!V.lib.tracks.get(id).liked && !V.lib.playlists.has(pid), [ids.ensaio, plId], 30000);
  await until(cel, () => V.eq.data.rules.some((r) => r.curve === 'brisa'), null, 30000);
});

await step('relay fora do ar por uns segundos: os dois reconectam e a mudança chega', async () => {
  outage = true;
  relay.down = true;
  for (const c of relay.conns) c.socket.destroy();
  await until(cel, () => V.sync.list()[0] && V.sync.list()[0].relays === 0, null, 10000);
  await js(cel, (id) => V.lib.toggleLike(id), ids.segunda);
  await sleep(3000);
  relay.down = false;
  await sleep(300); // tentativa que estava no meio do caminho termina (recusada)
  // O celular "acende a tela": reconecta na hora, sem a espera crescente entre tentativas. O
  // computador fica com a espera normal.
  const t0 = Date.now();
  await js(cel, () => document.dispatchEvent(new Event('visibilitychange')));
  await until(cel, () => V.sync.list()[0].relays > 0, null, 5000);
  ok(Date.now() - t0 < 2000, `o celular levou ${Date.now() - t0} ms para reconectar`);
  await until(pc, (id) => !!V.lib.tracks.get(id).liked, ids.segunda, 60000);
  outage = false;
});

await step('oferta e resposta perdidas no relay: a conexão direta abre assim mesmo', async () => {
  // Os avisos pelo relay não ficam guardados: o relay perde a primeira oferta e a primeira resposta.
  // A oferta vai de novo a cada 4 s, e a mesma oferta faz o outro repetir a resposta.
  await until(cel, () => !V.sync.list()[0].session, null, 30000);
  await until(pc, () => !V.sync.list()[0].session, null, 30000);
  const other = opener === 'computador' ? 'celular' : 'computador';
  relay.lose = { [opener]: 1, [other]: 1 };
  relay.lost = [];
  const big = () => relay.events.filter((e) => e.kind === 21088 && e.content.length > BIG).length;
  const n0 = big();
  const t0 = Date.now();
  await js(cel, () => V.sync.syncNow(V.sync.pairs[0].id));
  await until(cel, (t0) => V.sync.list()[0].synced > t0 && !V.sync.list()[0].session, t0, 30000);
  const secs = (Date.now() - t0) / 1000;
  ok(relay.lost.length === 2 && relay.lost.includes(opener) && relay.lost.includes(other), 'o relay não perdeu a oferta e a resposta: ' + relay.lost.join(', '));
  ok(big() - n0 >= 4, `só ${big() - n0} avisos com SDP (oferta e resposta perdidas, e as duas de novo)`);
  ok(secs < 20, `a conexão levou ${secs.toFixed(1)} s`);
  await until(pc, (t0) => V.sync.list()[0].synced > t0, t0, 5000);
  for (const [p, who] of [[pc, 'computador'], [cel, 'celular']]) {
    const f = await js(p, () => V.sync.list()[0].fail);
    ok(!f, `${who}: falha ${JSON.stringify(f)}`);
  }
  relay.lose = {};
});

await step('música apagada no computador sai do celular', async () => {
  await js(pc, (id) => V.lib.removeTracks([id]), ids.take);
  await until(cel, (id) => !V.lib.tracks.has(id), ids.take, 40000);
});

await step('cópia apagada no celular continua no computador e não volta; “Receber de novo” traz, mesmo no meio de um envio', async () => {
  await js(cel, (id) => V.lib.removeTracks([id]), ids.abertura);
  await js(cel, () => (V.ui.go('ajustes'), V.ui.openSetting('sync')));
  await until(cel, () => /1 música apagada aqui/.test(document.querySelector('#sync-set').textContent), null, 5000);
  const t1 = Date.now();
  await js(cel, () => V.sync.syncNow(V.sync.pairs[0].id)); // uma comparação completa não traz de volta
  await until(cel, (t1) => V.sync.list()[0].synced > t1 && !V.sync.list()[0].session, t1, 30000);
  ok(!(await js(cel, (id) => V.lib.tracks.has(id), ids.abertura)), 'a cópia apagada voltou');
  ok(await js(pc, (id) => V.lib.tracks.has(id), ids.abertura), 'sumiu do computador');
  // Uma música nova no computador vem devagar e, no meio do envio, "Receber de novo". O plano daquela
  // conexão já estava feito: a cópia apagada tem de vir na seguinte.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trilha-nova-'));
  const nova = path.join(dir, 'Faixa Nova.mp3');
  // Uma das músicas de teste com outro título (do mesmo tamanho): com o título igual, ela seria só mais um arquivo da mesma.
  const bytes = fs.readFileSync(path.join(FIX, 'biblioteca', 'Maré Alta', 'Faróis (2021)', '02 Canção do Mar.mp3'));
  let swaps = 0;
  for (const enc of ['utf8', 'latin1', 'utf16le']) {
    const from = Buffer.from('Canção do Mar', enc);
    for (let at = bytes.indexOf(from); at >= 0; at = bytes.indexOf(from, at + 1)) swaps += !!Buffer.from('Canção do Rio', enc).copy(bytes, at);
  }
  ok(swaps > 0, 'o título não está no arquivo de teste');
  fs.writeFileSync(nova, bytes);
  try {
    await js(pc, () => {
      const get = V.lib.getFile;
      window.__getFile = get;
      V.lib.getFile = async (t, ask) => (await new Promise((r) => setTimeout(r, 2500)), get(t, ask));
    });
    const known = await js(pc, () => [...V.lib.tracks.keys()]);
    await pc.setInputFiles('#in-files', nova);
    await until(pc, (n) => !V.lib.importing && V.lib.tracks.size === n + 1, known.length, 30000);
    const novaId = await js(pc, (known) => [...V.lib.tracks.keys()].find((id) => !known.includes(id)), known);
    await js(cel, () => V.sync.syncNow(V.sync.pairs[0].id));
    await until(cel, () => V.sync.list()[0].session && V.sync.list()[0].session.recv.total === 1, null, 20000);
    await cel.click('#sync-set [data-act="sync-forget"]');
    await until(cel, (id) => V.lib.tracks.has(id), ids.abertura, 40000);
    ok(await js(cel, (id) => V.lib.tracks.has(id), novaId), 'a música nova não veio');
  } finally {
    await js(pc, () => window.__getFile && (V.lib.getFile = window.__getFile)).catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

await step('apagar o histórico no computador apaga no celular também', async () => {
  await js(cel, () => V.retro.load());
  await js(pc, () => V.lib.clearListening());
  await until(cel, () => (V.retro.log || []).length === 0 && V.lib.history.length === 0 && [...V.lib.tracks.values()].every((t) => !t.plays), null, 40000);
});

await step('“Desconectar” no celular desconecta os dois; as músicas ficam', async () => {
  const n = await copies(cel);
  await cel.click('#sync-set [data-act="sync-unpair"]');
  await cel.click('.dlg .btn.danger');
  await toastHas(cel, 'Computador Linux desconectado');
  await until(pc, () => V.sync.pairs.length === 0 && document.querySelector('#sync-set [data-act="sync-invite"].primary'), null, 20000);
  ok((await copies(cel)) === n, 'as músicas recebidas sumiram');
  await shot(cel, 'celular-desconectado');
});

await step('celular: “Ler código” lê o QR pela câmera da própria Trilha e conecta, sem perguntar de novo', async () => {
  await until(cel, () => !!document.querySelector('#sync-set [data-act="sync-scan"].primary'), null, 10000);
  await pc.click('#sync-set [data-act="sync-invite"]');
  await until(pc, waiting, null, 10000);
  await pc.click('.dlg [data-copy]');
  const url = await js(pc, () => navigator.clipboard.readText());
  await cel.click('#sync-set [data-act="sync-scan"]');
  // A câmera (falsa) liga e o leitor procura; ainda não há código na frente.
  await until(cel, () => {
    const v = document.querySelector('.dlg .scan video');
    return !!v && !!v.srcObject && v.readyState >= 2 && /Aponte para o código/.test(document.querySelector('.dlg .pair-st').textContent);
  }, null, 10000);
  await shot(cel, 'celular-ler-codigo');
  // Um QR que não é da Trilha: avisa e continua procurando.
  await js(cel, () => (window.__qr = 'https://exemplo.com/cardapio'));
  await until(cel, () => /não é da Trilha/.test(document.querySelector('.dlg .pair-st').textContent), null, 5000);
  await js(cel, (u) => (window.__qr = u), url);
  await toastHas(cel, 'Conectado com o Computador Linux', 20000);
  await js(cel, () => (window.__qr = '')); // o código sai da frente da câmera
  const after = await js(cel, () => ({
    scan: !!document.querySelector('.dlg .scan'),
    asked: [...document.querySelectorAll('.dlg h2')].some((h) => /Conectar aparelhos\?/.test(h.textContent)),
    cam: window.__camLive(),
  }));
  ok(!after.scan && !after.asked && after.cam === 0, 'leitor aberto, pergunta repetida ou câmera ligada: ' + JSON.stringify(after));
  await until(pc, () => V.sync.pairs.length === 1 && !document.querySelector('.dlg .pair-qr'), null, 20000);
  ok((await js(cel, () => V.sync.pairs.length)) === 1, 'o celular não guardou o par');
  // Pode vir a pergunta de quais músicas trazer (o par é novo): "Agora não".
  await sleep(1500);
  if (await js(cel, () => [...document.querySelectorAll('.dlg h2')].some((h) => /Quais músicas trazer/.test(h.textContent)))) await cel.click('.dlg .acts .btn');
});

await step('celular: “Colar o link” aceita só um link de código da Trilha', async () => {
  await cel.click('#sync-set [data-act="sync-scan"]');
  await cel.waitForSelector('.dlg [data-show-paste]', { timeout: 5000 });
  await cel.click('.dlg [data-show-paste]');
  await cel.fill('.dlg .scan-paste input', 'https://exemplo.com/#outra-coisa');
  await cel.click('.dlg [data-paste]');
  await until(cel, () => /não é um código da Trilha/.test(document.querySelector('.dlg .pair-st').textContent), null, 5000);
  // Um código bem escrito (inventado: ninguém o mostrou), com Enter: a mesma tecla não pode apertar o "Cancelar"
  // da janela seguinte, nem abrir de novo a de ler o código.
  await cel.fill('.dlg .scan-paste input', 'https://exemplo.com/#parear=' + 'A'.repeat(22));
  await cel.press('.dlg .scan-paste input', 'Enter');
  await sleep(700);
  const after = await js(cel, () => [...document.querySelectorAll('.dlg h2')].map((h) => h.textContent));
  ok(after.length === 1 && after[0] === 'Conectando…', 'depois do Enter: ' + JSON.stringify(after));
  await cel.click('.dlg .acts .btn');
  await until(cel, () => !document.querySelector('.dlg .scan') && window.__camLive() === 0, null, 5000);
});

await step('o relay só viu texto cifrado, com assinaturas e ids certos, e o AUTH respondido', async () => {
  const words = ['Canção do Mar', 'Viagem', 'grave-mar', 'brisa', 'Expresso', 'Celular Android', 'Computador Linux', 'Maré Alta', 'parear'];
  const leaked = relay.events.filter((e) => words.some((w) => e.content.includes(w) || JSON.stringify(e.tags).includes(w)));
  ok(!leaked.length, 'texto aberto no relay: ' + JSON.stringify(leaked[0] || null).slice(0, 200));
  ok(relay.badId === 0 && relay.badSig === 0, `ids errados: ${relay.badId}, assinaturas erradas: ${relay.badSig}`);
  ok(relay.events.some((e) => e.kind === 30078) && relay.events.some((e) => e.kind === 21088), 'faltou um dos tipos de evento');
  ok(relay.stored.every((e) => e.kind === 30078), 'o relay guardou um aviso efêmero');
  ok(relay.auths > 0, 'ninguém respondeu ao AUTH');
});

await step('sem erros no console dos aparelhos', async () => {
  ok(!errors.length, errors.slice(0, 5).join('\n'));
});

console.log(`\n${failed.length ? '✗' : '✓'} ${passed}/${passed + failed.length} etapas${VER.computador === VER.celular ? '' : ` · computador na ${VER.computador}, celular na ${VER.celular}`} · relay: ${relay.events.length} eventos (${relay.events.filter((e) => e.kind === 30078).length} recados), ${relay.auths} AUTH · quem abriu a conexão direta: ${opener || '?'}${ORDEM ? ' (ORDEM)' : ' (sorteado)'}`);
await browser.close();
server.close();
process.exit(failed.length ? 1 : 0);
