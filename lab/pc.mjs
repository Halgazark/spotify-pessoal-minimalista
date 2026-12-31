// A transferência com as duas janelas do computador fora da vista (minimizadas), em navegadores de verdade. Só neste ramo.
//   node lab/pc.mjs <chrome|edge> [minutos]      A manda, B recebe; as duas escondidas o tempo todo
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [qual = 'chrome', min = '8'] = process.argv.slice(2);
const exe = { chrome: '/usr/bin/google-chrome', edge: '/usr/bin/microsoft-edge' }[qual] || qual;
const root = fs.realpathSync(process.env.SITE || path.resolve(import.meta.dirname, '..'));
const { startServer } = await import(pathToFileURL(root + '/tests/servidor.mjs').href);
const site = '/tmp/site-pc';
fs.cpSync(root, site, { recursive: true, filter: (f) => !/\/(\.git|android|lab|node_modules|docs)(\/|$)/.test(f) });
const idx = fs.readFileSync(site + '/index.html', 'utf8');
fs.writeFileSync(site + '/index.html', idx.replace(/<script/, `<script>window.__trilhaSync={relays:['ws://'+location.host+'/relay'],ice:[]};window.__t=[];setInterval(()=>__t.push(Date.now()),1000);window.__ev=[];for(const e of ['freeze','resume','visibilitychange'])document.addEventListener(e,()=>__ev.push([Date.now(),e,document.visibilityState]))</script>\n<script`));
const { port } = await startServer({ root: site });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const log = (...a) => console.log(`[${String(Math.round((Date.now() - t0) / 1000)).padStart(4)} s]`, ...a);
async function abre(nome) {
  const dir = fs.mkdtempSync('/tmp/lab-');
  const p = spawn(exe, ['--headless=new', '--no-sandbox', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection', '--window-size=1100,900', 'about:blank'], { stdio: 'ignore' });
  let porta;
  for (let i = 0; i < 100 && !porta; i++) { await sleep(200); try { porta = fs.readFileSync(dir + '/DevToolsActivePort', 'utf8').split('\n')[0]; } catch {} }
  const http = (x, o) => fetch(`http://127.0.0.1:${porta}/json/${x}`, o).then((r) => r.json());
  const aba = await http('new?' + encodeURIComponent(`http://127.0.0.1:${port}/`), { method: 'PUT' });
  const cdp = async (m, params = {}, url = aba.webSocketDebuggerUrl) => {
    const ws = new WebSocket(url);
    await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
    try {
      return await new Promise((r, j) => { ws.onmessage = (e) => { const x = JSON.parse(e.data); if (x.id === 1) x.error ? j(new Error(JSON.stringify(x.error))) : r(x.result); }; ws.send(JSON.stringify({ id: 1, method: m, params })); setTimeout(() => j(new Error('sem resposta: ' + m)), 90000); });
    } finally { ws.close(); }
  };
  // Liga e desliga a cada pergunta: um navegador com as ferramentas de desenvolvedor abertas não faz a página dormir.
  const js = async (fn, arg) => { const r = await cdp('Runtime.evaluate', { expression: `(${fn})(${JSON.stringify(arg ?? null)})`, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result.value; };
  const until = async (fn, arg, what, ms = 60000) => { const fim = Date.now() + ms; while (Date.now() < fim) { if (await js(fn, arg).catch(() => false)) return; await sleep(400); } throw new Error(nome + ': não aconteceu: ' + what); };
  const v = await http('version');
  const nav = v.webSocketDebuggerUrl;
  const some = async (st) => { const { windowId } = await cdp('Browser.getWindowForTarget', { targetId: aba.id }, nav); await cdp('Browser.setWindowBounds', { windowId, bounds: { windowState: st } }, nav); };
  await until(() => !!window.V && document.documentElement.classList.contains('ready') && !!V.sync, null, 'a Trilha abrir');
  return { nome, js, until, some, v: v.Browser, fecha: () => p.kill('SIGKILL') };
}
const N = +(process.env.N || 400);
const [A, B] = await Promise.all([abre('A'), abre('B')]);
log(A.v);
await A.js(async (N) => {
  const dt = new DataTransfer();
  for (let i = 1; i <= N; i++) {
    const len = 96000, d = new DataView(new ArrayBuffer(44 + len * 2)), w = (o, s) => [...s].forEach((c, k) => d.setUint8(o + k, c.charCodeAt(0)));
    w(0, 'RIFF'); d.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 16000, true); d.setUint32(28, 32000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, len * 2, true);
    for (let k = 0; k < len; k++) d.setInt16(44 + k * 2, (Math.random() - 0.5) * 6000, true);
    dt.items.add(new File([d.buffer], `Faixa ${i}.wav`, { type: 'audio/wav' }));
  }
  await V.lib.importEntries(V.lib.fromFileList(dt.files));
}, N);
await A.until((n) => !V.lib.importing && [...V.lib.tracks.values()].filter((x) => x.src === 'blob').length === n, N, 'importar', 240000);
// O disco lento é o de quem recebe: sem relógio da página, que escondida anda de segundo em segundo.
await B.js((ms) => { const put = V.store.put; const canal = new MessageChannel(); V.store.put = async (...a) => { if (a[0] === 'media') await new Promise((r) => setTimeout(r, ms)); return put(...a); }; V.sync.ui.ask = async () => 'tudo'; }, +(process.env.PAUSA || 1500));
const code = await A.js(async () => (window.__i = await V.sync.invite()).url.split('#parear=')[1]);
await B.js((c) => V.sync.join(c).then(() => 1), code);
const tem = () => B.js(() => [...V.lib.tracks.values()].filter((x) => x.from).length);
await B.until(() => [...V.lib.tracks.values()].filter((x) => x.from).length >= 5, null, '5 músicas');
await A.some('minimized'); await B.some('minimized');
await sleep(1500);
const saiu = Date.now();
log('escondidas:', await A.js(() => document.hidden), await B.js(() => document.hidden));
let ultimo = await tem(), parou = 0;
while (Date.now() - saiu < +min * 60000 && ultimo < N) {
  await sleep(20000);
  const n = await Promise.race([tem(), sleep(8000).then(() => -1)]).catch(() => -2);
  const s = Math.round((Date.now() - saiu) / 1000);
  if (n > ultimo) (ultimo = n), (parou = 0); else if (!parou) parou = s;
  log(`+${s}s chegaram ${n}`, parou ? `parado desde +${parou}s` : '');
}
for (const g of [A, B]) {
  const r = await g.js(() => ({ t: __t, ev: __ev })).catch((e) => ({ t: [], ev: [e.message] }));
  let maior = 0; for (let i = 1; i < r.t.length; i++) if (r.t[i] > saiu) maior = Math.max(maior, r.t[i] - r.t[i - 1]);
  log(g.nome, 'maior vão no relógio da página:', maior, 'ms; avisos:', JSON.stringify(r.ev.slice(-6)));
}
const dup = await B.js(async () => { const t = [...V.lib.tracks.values()].filter((x) => x.from); return { musicas: t.length, nomes: new Set(t.map((x) => x.title)).size, audios: (await V.store.all('media')).length }; });
log(`RESUMO pc ${qual}: ${ultimo} de ${N} com as duas janelas minimizadas por ${Math.round((Date.now() - saiu) / 60000)} min; parou em ${parou ? '+' + parou + ' s' : 'nunca'}; ${JSON.stringify(dup)}`);
A.fecha(); B.fecha();
process.exit(0);
