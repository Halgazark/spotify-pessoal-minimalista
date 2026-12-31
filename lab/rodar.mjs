// Laboratório: a transferência com a Trilha fora da tela num Android de verdade (emulador). Só neste ramo de trabalho.
//   node lab/rodar.mjs <chrome|apk> <receber|enviar> <cenario> [minutos]
// cenario: outro (outro app na frente), apagada (tela apagada), musica (tocando), queda (Wi-Fi cai 90 s)
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [alvo, sentido, cenario = 'outro', min = '8'] = process.argv.slice(2);
const root = path.resolve(import.meta.dirname, '..');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT + '/index.mjs').href);
const { startServer } = await import(pathToFileURL(root + '/tests/servidor.mjs').href);
const PORT = 8099;
const N = +(process.env.N || 420);
const PAUSA = +(process.env.PAUSA || 1500); // ms por música, sempre do lado do computador
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s]`, ...a);
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', timeout: 60000 }); return (r.stdout || '') + (r.stderr || ''); };
const sh = (c) => adb('shell', c);
const PKG = alvo === 'chrome' ? 'com.android.chrome' : 'io.github.halgazark.trilha.player';

/* o site, com o relay local e um registro de cada segundo */
const site = '/tmp/site';
fs.rmSync(site, { recursive: true, force: true });
fs.cpSync(fs.realpathSync(process.env.SITE || root), site, { recursive: true, filter: (f) => !/\/(\.git|android|lab|node_modules|docs)(\/|$)/.test(f) });
const INJ = `<script>window.__trilhaSync={relays:['ws://'+location.host+'/relay'],ice:[]};window.__log=[];
setInterval(()=>{let n=-1,s=null;try{n=[...V.lib.tracks.values()].filter(x=>x.from).length;s=V.sync.list()[0]?.session}catch{}__log.push([Date.now(),document.hidden?1:0,n,s?(s.recv.n+'/'+s.recv.total+' '+s.sent.n+'/'+(s.sent.total||0)):'-'])},1000);
window.__sin=[];{let u=null,f=null;setInterval(()=>{const n=window.V&&V.nativo;if(n&&n.receiving&&n.receiving!==f){const o=n.receiving;f=n.receiving=(a,h)=>{if(a!==u){u=a;__sin.push([Date.now(),a,navigator.connection&&navigator.connection.type,(new Error().stack||'').split('\\n').slice(2,7).map(x=>x.trim().replace(/^at /,'').replace(/https?:.*?js./,'')).join(' < ')])}return o(a,h)}}},100)}
for(const e of ['visibilitychange','freeze','resume'])document.addEventListener(e,()=>__log.push([Date.now(),e,document.visibilityState]));__log.push([Date.now(),'abriu',document.visibilityState]);</script>`;
const idx = fs.readFileSync(site + '/index.html', 'utf8');
fs.writeFileSync(site + '/index.html', idx.replace(/<script/, INJ + '\n<script'));
fs.rmSync(site + '/sw.js', { force: true });
const srv = await startServer({ root: site, port: PORT, host: '0.0.0.0', board: true });

/* músicas: ruído, cada uma diferente, e uma longa para tocar */
const dir = '/tmp/musicas';
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
function wav(file, rate, secs, amp) {
  const n = rate * secs, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round((Math.random() * 2 - 1) * amp), 44 + i * 2);
  fs.writeFileSync(file, b);
}
for (let i = 1; i <= N; i++) { const d = `${dir}/Artista/Album ${Math.ceil(i / 20)}`; fs.mkdirSync(d, { recursive: true }); wav(`${d}/${String(((i - 1) % 20) + 1).padStart(2, '0')} - Faixa ${i}.wav`, 16000, 8, 3000); }
fs.mkdirSync(`${dir}/Artista/Longa`, { recursive: true });
wav(`${dir}/Artista/Longa/01 - Longa.wav`, 8000, 1500, 3000);
const TOTAL = N + 1;

/* computador */
const br = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
async function pc(nome) {
  const ctx = await br.newContext();
  const p = await ctx.newPage();
  p.on('pageerror', (e) => log(nome, 'ERRO', e.message));
  await p.goto(`http://127.0.0.1:${PORT}/`);
  await p.waitForFunction(() => window.V && V.sync && V.lib && V.store, null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  return p;
}
const PC = await pc('PC');
await PC.setInputFiles('#in-folder', dir);
await PC.waitForFunction((n) => !V.lib.importing && [...V.lib.tracks.values()].filter((x) => x.src === 'blob').length === n, TOTAL, { timeout: 300000 });
await PC.evaluate(() => { const l = [...V.lib.tracks.values()].find((x) => /Longa/.test(x.title)); V.lib.toggleLike(l.id, true); });
log('computador com', TOTAL, 'músicas');
const lento = (p, ms) => p.evaluate((ms) => { if (!V.__get) { V.__get = V.lib.getFile; V.__put = V.store.put; } const S = (m) => new Promise((r) => setTimeout(r, m)); V.lib.getFile = async (...a) => (await S(ms), V.__get(...a)); V.store.put = async (...a) => (a[0] === 'media' && (await S(ms)), V.__put(...a)); }, ms);

/* celular */
if (process.env.LINHA) { sh(`echo "webview ${process.env.LINHA}" > /data/local/tmp/webview-command-line`); }
adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`);
if (alvo === 'chrome') {
  sh(`echo "chrome --disable-fre --no-first-run --no-default-browser-check ${process.env.LINHA || ''}" > /data/local/tmp/chrome-command-line`);
  sh(`am set-debug-app --persistent com.android.chrome`);
  sh('am force-stop com.android.chrome');
  sh('pm grant com.android.chrome android.permission.POST_NOTIFICATIONS');
} else sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
for (const q of ['ACCESS_LOCAL_NETWORK', 'NEARBY_WIFI_DEVICES']) sh(`pm grant ${PKG} android.permission.${q}`); // Android 17: falar com o outro aparelho
log('versões:', sh('getprop ro.build.version.release').trim(), '| chrome', (sh('dumpsys package com.android.chrome | grep versionName').trim().split('\n')[0] || '').trim(), '| webview', sh('dumpsys webviewupdate | grep -i "current webview"').trim());
log('congelador:', sh('dumpsys activity settings | grep -i -E "use_freezer|freeze_debounce"').replace(/\s+/g, ' ').trim());
const abrir = () => (alvo === 'chrome' ? sh(`am start -n com.android.chrome/com.google.android.apps.chrome.Main -a android.intent.action.VIEW -d http://localhost:${PORT}/`) : sh(`am start -n ${PKG}/io.github.halgazark.trilha.player.TelaActivity`));
const voltar = () => (alvo === 'chrome' ? sh('am start -n com.android.chrome/com.google.android.apps.chrome.Main') : abrir());
log(abrir().trim().split('\n').pop());

async function alvoCDP(ms = 90000) {
  const fim = Date.now() + ms;
  let visto = '';
  while (Date.now() < fim) {
    try {
      let sock = 'chrome_devtools_remote';
      if (alvo === 'apk') { const m = sh('cat /proc/net/unix').match(/webview_devtools_remote_\d+/g); if (!m) throw new Error('sem webview'); const pid = sh(`pidof ${PKG}`).trim().split(/\s+/)[0]; sock = m.find((x) => x.endsWith('_' + pid)); if (!sock) throw new Error('sem webview do app'); }
      adb('forward', 'tcp:9333', `localabstract:${sock}`);
      const l = await (await fetch('http://127.0.0.1:9333/json', { signal: AbortSignal.timeout(8000) })).json();
      visto = JSON.stringify(l.map((x) => [x.type, x.url, x.title]));
      const p = l.find((x) => x.type === 'page' && x.url.includes(`:${PORT}`));
      if (p) return p.webSocketDebuggerUrl;
    } catch (e) { visto = String(e.message); }
    await sleep(1500);
  }
  if (!alvoCDP.dito) {
    alvoCDP.dito = true;
    const pid = sh(`pidof ${PKG}`).trim().split(' ')[0];
    log('a página sumiu. devtools:', visto, '\npid', pid, '\nsoquetes', sh('cat /proc/net/unix').match(/@\S*devtools\S*/g), '\nna frente', sh('dumpsys activity activities | grep -E "topResumedActivity|ResumedActivity"').trim(), '\nmemória', sh('cat /proc/meminfo | head -3'), '\n', estado());
    log(sh('logcat -d -b main,system,crash,events -t 6000').split('\n').filter((l) => l.includes(` ${pid} `) || /am_|WebView|chromium|Trilha|lowmem/.test(l)).slice(-90).map((l) => l.slice(0, 260)).join('\n'));
  }
  throw new Error('celular: página não apareceu: ' + visto);
}
// Liga, faz uma pergunta e desliga: nada fica preso à página enquanto ela está fora da tela.
async function cel(fn, arg, ms = 60000) {
  const url = await alvoCDP();
  const ws = new WebSocket(url);
  try {
    await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('ws')); setTimeout(() => j(new Error('ws tempo')), 15000); });
    const res = await new Promise((r, j) => {
      ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id === 1) m.error || m.result.exceptionDetails ? j(new Error(JSON.stringify(m.error || m.result.exceptionDetails).slice(0, 600))) : r(m.result.result.value); };
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: `(${fn})(${JSON.stringify(arg ?? null)})`, awaitPromise: true, returnByValue: true, userGesture: true } }));
      setTimeout(() => j(new Error('sem resposta da página')), ms);
    });
    return res;
  } finally { ws.close(); }
}
async function ate(fn, arg, nome, ms = 60000) { const fim = Date.now() + ms; let e; while (Date.now() < fim) { try { if (await cel(fn, arg)) return; } catch (x) { e = x; } await sleep(1000); } throw new Error('celular: tempo esperando ' + nome + (e ? ' · ' + e.message : '')); }
await ate(() => !!(window.V && V.sync && V.lib && V.store && V.sync.join), null, 'a Trilha abrir', 180000);
await sleep(2500);
log('celular:', JSON.stringify(await cel(() => ({ ua: navigator.userAgent, ponte: window.trilhaPonte, app: V.nativo.on, versao: V.versao, android: V.u.ANDROID }))));

async function parear(p) {
  await cel(() => { V.sync.ui.ask = async () => 'tudo'; return 1; });
  const code = await p.evaluate(async () => { V.sync.ui.ask = async () => 'tudo'; return (window.__invite = await V.sync.invite()).url.split('#parear=')[1]; });
  await cel((c) => V.sync.join(c).then(() => 1), code, 130000);
}
const tem = () => [...V.lib.tracks.values()].filter((x) => x.from).length;
const doCel = (n) => [...V.lib.tracks.values()].filter((x) => x.from).length >= n;

let P = PC; // o computador da medida
let conta; // quantas músicas passaram, visto do computador
if (sentido === 'receber') {
  await lento(PC, PAUSA);
  await parear(PC);
  conta = () => PC.evaluate(() => { const l = V.sync.list()[0]; return { n: l?.session?.sent.n ?? -1, fase: l?.session?.phase || (l?.fail ? 'falha: ' + l.fail.why : '-'), aberto: l?.front, online: l?.online }; });
  await ate(doCel, 6, '6 músicas', 120000);
} else {
  await parear(PC);
  await ate(doCel, TOTAL, 'todas as músicas', 400000);
  await PC.context().close();
  P = await pc('PC2');
  await lento(P, PAUSA);
  await parear(P);
  conta = () => P.evaluate(() => { const l = V.sync.list()[0]; return { n: [...V.lib.tracks.values()].filter((x) => x.from).length, fase: l?.session?.phase || (l?.fail ? 'falha: ' + l.fail.why : '-'), aberto: l?.front, online: l?.online }; });
  await P.waitForFunction(() => [...V.lib.tracks.values()].filter((x) => x.from).length >= 6, null, { timeout: 120000 });
}
log('começou a passar', JSON.stringify(await conta()));
if (cenario.includes('musica')) {
  await ate(() => [...V.lib.tracks.values()].some((x) => /Longa/.test(x.title)), null, 'a longa', 60000);
  await cel(() => { const l = [...V.lib.tracks.values()].find((x) => /Longa/.test(x.title)); void V.player.playContext([l.id], 0, null); return 1; });
  await ate(() => V.player.isPlaying() && V.player.time() > 1, null, 'tocar', 30000);
}
function estado() {
  const p = sh(`dumpsys activity processes ${PKG}`);
  const adj = (p.match(/curAdj=(-?\d+)|cur=(-?\d+)/) || [])[0] || '';
  const st = (p.match(/curProcState=(\d+)/) || [])[1] || '';
  const fz = [...p.matchAll(/isFrozen=(\w+)/g)].map((x) => x[1]).join(',');
  const sv = sh(`dumpsys activity services ${PKG}`);
  const fg = [...sv.matchAll(/ServiceRecord\{[^}]*\/([^}\s:]+)[^]*?isForeground=(\w+)/g)].filter((x) => x[2] === 'true').map((x) => x[1].split('.').pop()).join(',');
  return `${adj} estado=${st} congelado=${fz || '?'} serviços=${fg || 'nenhum'}`;
};
log('antes de sair:', estado());
sh('logcat -b events -c');
const escuro = /apagada|soneca/.test(cenario);
if (escuro) { sh('input keyevent 26'); log('tela apagada:', sh('dumpsys power | grep mWakefulness=').trim()); }
else { sh('input keyevent 3'); await sleep(1500); sh('am start -a android.settings.SETTINGS'); }
const saiu = Date.now();
let ultimo = (await conta()).n, parou = 0, linhas = [];
const fimM = saiu + +min * 60000;
let caiu = false, voltou = false, trocou = false;
while (Date.now() < fimM) {
  await sleep(5000);
  const s = Math.round((Date.now() - saiu) / 1000);
  if (cenario === 'queda' && !caiu && s > 60) { caiu = true; sh('svc wifi disable; svc data disable'); log(`+${s}s rede desligada`); }
  if (cenario === 'queda' && caiu && !voltou && s > 60 + +(process.env.QUEDA || 90)) { voltou = true; sh('svc wifi enable; svc data enable'); log(`+${s}s rede ligada`); }
  if (cenario === 'soneca' && !trocou && s > 40) { trocou = true; sh('dumpsys battery unplug'); log(`+${s}s`, sh('dumpsys deviceidle force-idle deep').trim(), '|', sh('dumpsys deviceidle get deep').trim()); }
  if (cenario === 'outro' && !trocou && s > 40) { trocou = true; sh('am start -a android.intent.action.DIAL'); }
  const c = await conta();
  if (c.n > ultimo) { ultimo = c.n; parou = 0; } else if (!parou) parou = s;
  if (s % 30 < 5) { const l = `+${s}s passaram=${c.n} ${c.fase} visto=${c.aberto} parado_desde=${parou ? parou + 's' : '-'} | ${estado()}`; log(l); linhas.push(l); }
}
const n1 = (await conta()).n;
log('eventos do Android:', '\n' + sh('logcat -b events -d').split('\n').filter((l) => /am_freeze|am_unfreeze|am_kill|am_foreground_service|am_proc_died/.test(l) && (l.includes('trilha') || l.includes('chrome'))).slice(0, 30).join('\n'));
if (escuro) { if (cenario === 'soneca') { log('soneca no fim:', sh('dumpsys deviceidle get deep').trim()); sh('dumpsys deviceidle unforce'); sh('dumpsys battery reset'); } sh('input keyevent 224'); sh('wm dismiss-keyguard'); }
voltar();
const volta = Date.now();
await sleep(45000);
const n2 = (await conta()).n;
let reg = [];
try { reg = await cel(() => window.__log); } catch (e) { log('não deu para ler o registro do celular:', e.message); }
// buracos no relógio da página: congelada
const bur = [];
for (let i = 1; i < reg.length; i++) if (reg[i][0] - reg[i - 1][0] > 8000) bur.push(`de +${Math.round((reg[i - 1][0] - saiu) / 1000)}s a +${Math.round((reg[i][0] - saiu) / 1000)}s`);
log('avisos da página:', JSON.stringify(reg.filter((x) => typeof x[1] === 'string').map((x) => [Math.round((x[0] - saiu) / 1000), x[1], x[2]])));
try { log('serviço ligado e desligado pela página:\n' + (await cel(() => window.__sin)).map((x) => `  +${Math.round((x[0] - saiu) / 1000)}s ${x[1]} rede=${x[2]} ${x[3]}`).join('\n')); } catch {}
log('página sem relógio:', bur.join('; ') || 'nunca');
log(`RESUMO ${alvo} ${sentido} ${cenario}: fora da tela por ${min} min, passaram ${n1} de ${TOTAL}; parou em ${parou ? '+' + parou + ' s' : 'nunca'}; 45 s depois de voltar: ${n2}`);
await br.close();
srv.server.close();
process.exit(0);
