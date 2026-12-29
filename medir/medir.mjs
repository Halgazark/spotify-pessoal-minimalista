// Mede a Trilha de uma pasta (uma versão) num celular emulado, com o processador freado, e grava JSON.
//   node medir.mjs <pasta da versão> <nome> <saida.json> [freio=4]
// Usa só o servidor local do projeto. Nenhum pedido sai para a internet.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const [root, name, outFile, slow = '4'] = process.argv.slice(2);
const { startServer } = await import(pathToFileURL(path.resolve(root, 'tests/servidor.mjs')));
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const RATE = +slow, ALBUMS = +(process.env.ALBUNS || 60), TRACKS = 10;
const { server, port } = await startServer({ root: path.resolve(root) });
const out = { name, rate: RATE, scenes: {} };

// Uma coleção inventada, com capas do tamanho das de verdade (960 px, com detalhe), gravada no banco.
const seed = async ([ALBUMS, TRACKS]) => {
  const L = V.lib, u = V.u;
  await L.removeDemo();
  const rnd = u.rng(7);
  const wav = (() => {
    const rate = 8000, len = rate * 30, b = new DataView(new ArrayBuffer(44 + len * 2));
    const w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); b.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
    b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, len * 2, true);
    for (let i = 0; i < len; i++) b.setInt16(44 + i * 2, Math.sin(i / 6) * 3000, true);
    return new Blob([b.buffer], { type: 'audio/wav' });
  })();
  const now = Date.now(), tracks = [], media = [];
  for (let i = 0; i < ALBUMS; i++) {
    const c = Object.assign(document.createElement('canvas'), { width: 1000, height: 1000 });
    const g = c.getContext('2d');
    g.fillStyle = `hsl(${i * 47} 55% 45%)`; g.fillRect(0, 0, 1000, 1000);
    for (let k = 0; k < 260; k++) { g.fillStyle = `hsl(${rnd() * 360} 60% ${20 + rnd() * 60}% / .5)`; g.beginPath(); g.arc(rnd() * 1000, rnd() * 1000, 10 + rnd() * 120, 0, 7); g.fill(); }
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    const cover = await L.coverFromBytes(new Uint8Array(await blob.arrayBuffer()), 'image/jpeg');
    const album = `Disco ${String(i + 1).padStart(3, '0')}`, artist = `Artista ${i % 23}`;
    for (let k = 1; k <= TRACKS; k++) {
      const id = `m${i}x${k}`;
      const t = { id, src: 'blob', path: `Música/${artist}/${album}/${k}.wav`, name: `${k}.wav`, title: `Faixa ${k} do ${album}`, artists: [artist], albumArtist: artist, album, year: 1980 + i % 45, track: k, trackTotal: TRACKS, disc: 1, discTotal: 1, genre: 'Rock', codec: 'WAV', duration: 30, size: 480044 + i * 100 + k, mtime: now, added: now - i * 1e5, plays: 0, lastPlayed: 0, liked: 0, likedAt: 0, lyr: 0, cover };
      L.tracks.set(id, t); tracks.push(t);
      if (i < 12 && k < 4) media.push({ id, blob: wav });
    }
  }
  await V.store.putMany('tracks', tracks);
  await V.store.putMany('media', media);
  L.changed();
};

async function browserOf() {
  return pw.chromium.launch({ channel: process.env.CANAL || undefined, args: ['--autoplay-policy=no-user-gesture-required', '--enable-gpu-rasterization', '--ignore-gpu-blocklist'] });
}
const browser = await browserOf();
out.browser = browser.version();
const S24 = pw.devices['Galaxy S24'];
const ctx = await browser.newContext({ serviceWorkers: 'block', colorScheme: 'dark', ...S24 });
await ctx.route(/^https:\/\//, (r) => r.abort());
await ctx.addInitScript(() => { window.__trilhaSync = { relays: [], ice: [] }; });
const p = await ctx.newPage();
p.setDefaultTimeout(20000);
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const url = `http://127.0.0.1:${port}/index.html`;
await p.goto(url);
await p.waitForSelector('html.ready');
await p.evaluate(seed, [ALBUMS, TRACKS]);
await p.evaluate(() => { V.ui.settings.visual = 'encarte'; V.ui.saveSettings(); });
const cdp = await ctx.newCDPSession(p);
await cdp.send('Performance.enable');
const bc = await browser.newBrowserCDPSession();

const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
const CATS = ['benchmark', 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'toplevel', 'cc', 'viz', 'gpu', 'blink', 'latencyInfo'];
async function trace(fn) {
  const events = [];
  const on = (e) => events.push(...e.value);
  bc.on('Tracing.dataCollected', on);
  await bc.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: CATS, recordMode: 'recordAsMuchAsPossible' } });
  let r;
  try { r = await fn(); } finally {
    const end = new Promise((ok) => bc.once('Tracing.tracingComplete', ok));
    await bc.send('Tracing.end');
    await end;
    bc.off('Tracing.dataCollected', on);
  }
  return { events, r };
}
// Os quadros que a página conseguiu desenhar, e quanto a linha principal trabalhou.
// Sem OLHO, a página não ganha um laço só para ser medida: ele acordaria a linha principal a cada quadro, e o que anda sem ela
// pareceria custar.
const OLHO = !!process.env.OLHO;
const watch = () => p.evaluate((raf) => {
  const w = (window.__w = { t: [], long: [], on: true });
  const look = (n) => { if (!w.on) return; w.t.push(n); requestAnimationFrame(look); };
  if (raf) requestAnimationFrame(look);
  w.po = new PerformanceObserver((l) => { for (const e of l.getEntries()) w.long.push(Math.round(e.duration)); });
  w.po.observe({ entryTypes: ['longtask'] });
}, OLHO);
const stopWatch = () => p.evaluate(() => { const w = window.__w; w.on = false; w.po.disconnect(); return { t: w.t, long: w.long }; });

function sum(events) {
  const names = {}; const threads = {};
  for (const e of events) if (e.ph === 'M' && e.name === 'thread_name') threads[e.pid + ':' + e.tid] = e.args.name;
  const main = events.filter((e) => e.ph === 'X' && e.dur && threads[e.pid + ':' + e.tid] === 'CrRendererMain');
  const pid = (() => { const n = {}; for (const e of main) n[e.pid] = (n[e.pid] || 0) + e.dur; return +Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0]; })();
  const add = (k, ms) => (names[k] = (names[k] || 0) + ms);
  const count = {};
  // O destino de cada quadro que o navegador começou, e a maior fila de quadros perdidos com algo se movendo.
  const fate = {}; let gone = 0, worst = 0;
  for (const e of events.filter((e) => e.ph === 'b' && e.args?.frame_reporter).sort((a, b) => a.ts - b.ts)) {
    const f = e.args.frame_reporter, k = f.state.replace('STATE_', '');
    fate[k] = (fate[k] || 0) + 1;
    if (f.has_missing_content || f.checkerboarded_needs_raster) fate.falta = (fate.falta || 0) + 1;
    if (k === 'DROPPED' && f.affects_smoothness) worst = Math.max(worst, ++gone); else if (/PRESENTED/.test(k)) gone = 0;
    if (k === 'DROPPED' && f.affects_smoothness) fate.sentidos = (fate.sentidos || 0) + 1;
  }
  fate.fila = worst;
  for (const e of events) {
    if (e.ph !== 'X' || !e.dur) continue;
    const th = threads[e.pid + ':' + e.tid] || '';
    const ms = e.dur / 1000;
    if (e.pid === pid && th === 'CrRendererMain') {
      if (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') { if (e.name === 'RunTask') { add('principal', ms); if (ms > 50) { count.longas = (count.longas || 0) + 1; count.pior = Math.max(count.pior || 0, Math.round(ms)); } } }
      if (['FunctionCall', 'UpdateLayoutTree', 'Layout', 'PrePaint', 'Paint', 'Layerize', 'Commit', 'ImageDecodeTask', 'Decode Image', 'TimerFire', 'FireAnimationFrame', 'EventDispatch', 'RunMicrotasks'].includes(e.name)) { add('p.' + e.name, ms); count['n.' + e.name] = (count['n.' + e.name] || 0) + 1; }
    }
    if (e.name === 'RasterTask') { add('raster', ms); count.raster = (count.raster || 0) + 1; }
    if (e.name === 'GPUTask') add('gpu', ms);
    if (e.name === 'Decode Image' || e.name === 'ImageDecodeTask') add('imagem', ms);
    if (e.name === 'Display::DrawAndSwap' || e.name === 'DirectRenderer::DrawFrame') add(e.name, ms);
    if (e.name === 'DirectRenderer::DrawFrame') count.quadros = (count.quadros || 0) + 1;
  }
  for (const k in names) names[k] = Math.round(names[k] * 10) / 10;
  return { ms: names, n: count, destino: fate };
}
function frames({ t, long }) {
  const gap = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b);
  const q = (k) => Math.round((gap[Math.floor(gap.length * k)] || 0) * 10) / 10;
  return { quadros: t.length, meio: q(.5), p95: q(.95), pior: Math.round(gap.at(-1) || 0) || Math.max(0, ...long), acima34: gap.filter((x) => x > 34).length, acima50: gap.filter((x) => x > 50).length, longas: long.length, somaLongas: long.reduce((a, b) => a + b, 0) };
}
async function scene(label, fn, { keep = false } = {}) {
  await p.waitForTimeout(700);
  const m0 = await metrics();
  await watch();
  const { events, r } = await trace(fn);
  const w = await stopWatch();
  const m1 = await metrics();
  const d = (k) => Math.round((m1[k] - m0[k]) * 1000);
  out.scenes[label] = { tela: frames(w), script: d('ScriptDuration'), estilo: d('RecalcStyleDuration'), layout: d('LayoutDuration'), tarefa: d('TaskDuration'), estilos: m1.RecalcStyleCount - m0.RecalcStyleCount, layouts: m1.LayoutCount - m0.LayoutCount, ...sum(events), extra: r };
  if (keep) fs.writeFileSync(outFile.replace(/\.json$/, `-${label.replace(/\W+/g, '-')}.trace.json`), JSON.stringify({ traceEvents: events }));
  console.log(name, label, JSON.stringify(out.scenes[label]));
  fs.writeFileSync(outFile, JSON.stringify(out, null, 1)); // o que já foi medido não se perde
}
// As camadas que a tela usa agora, e quantos megabytes elas pediriam na densidade deste aparelho.
await cdp.send('LayerTree.enable');
let tree = [];
cdp.on('LayerTree.layerTreeDidChange', (e) => { if (e.layers) tree = e.layers; });
const layers = (label) => {
  const own = tree.filter((l) => l.drawsContent);
  (out.camadas = out.camadas || {})[label] = { n: own.length, MB: Math.round(own.reduce((a, l) => a + l.width * l.height * 4, 0) * S24.deviceScaleFactor ** 2 / 1e5) / 10 };
};
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
async function swipe(x0, x1, y, steps, gap = 16) {
  await touch('touchStart', x0, y);
  for (let i = 1; i <= steps; i++) { await touch('touchMove', x0 + (x1 - x0) * i / steps, y); await p.waitForTimeout(gap); }
  await touch('touchEnd');
}
const freio = (r) => cdp.send('Emulation.setCPUThrottlingRate', { rate: r });

/* ---------- abrir ---------- */
const opens = [];
for (let i = 0; i < 4; i++) {
  await freio(RATE);
  const t0 = Date.now();
  await p.reload({ waitUntil: 'commit' });
  await p.waitForSelector('html.ready');
  opens.push({ relogio: Date.now() - t0, pagina: await p.evaluate(() => Math.round(performance.now())) });
  await p.waitForTimeout(500);
  await freio(1);
}
out.abrir = opens;
const y = 290;
await p.evaluate(() => { V.ui.settings.visual = 'encarte'; V.fluxo.show(true, { instant: true }); });
await p.waitForTimeout(1500);
await freio(RATE);

/* ---------- a estante ---------- */
await scene('estante parada', async () => { await p.waitForTimeout(3000); });
layers('estante');
await scene('passar um CD por vez', async () => {
  for (let i = 0; i < 12; i++) { await swipe(290, 130, y, 10); await p.waitForTimeout(1100); }
  return p.evaluate(() => document.querySelector('#cd-caption h2').textContent);
}, { keep: true });
await scene('passar depressa', async () => {
  for (let i = 0; i < 4; i++) { await swipe(300, 90, y, 4, 8); await p.waitForTimeout(1600); }
  return p.evaluate(() => document.querySelector('#cd-caption h2').textContent);
});
await scene('voltar pelos mesmos', async () => {
  for (let i = 0; i < 6; i++) { await swipe(110, 270, y, 10); await p.waitForTimeout(1100); }
});

/* ---------- pôr um CD e ouvir ---------- */
await freio(1);
await p.evaluate(() => V.fluxo.encarte.pick('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Disco 002').id, false));
await p.waitForTimeout(900);
await freio(RATE);
await scene('Ouvir', async () => {
  await p.locator('.cd-actions [data-book=load]').tap();
  await p.waitForTimeout(4200);
  return p.evaluate(() => V.player.isPlaying());
}, { keep: true });
await scene('disco girando', async () => { await p.waitForTimeout(5000); return p.evaluate(() => V.player.isPlaying()); });
layers('tocando');
const click = (sel) => p.evaluate((s) => { V.fluxo.stir(); document.querySelector(s).click(); }, sel);
await scene('voltar a Colecao', async () => { await click('#fx-books'); await p.waitForTimeout(1600); });
await scene('ir a Tocando', async () => { await click('#fx-visual'); await p.waitForTimeout(1600); });
await scene('voltar de novo', async () => { await click('#fx-books'); await p.waitForTimeout(1600); });
layers('estante com musica');
await scene('passar um CD com musica', async () => {
  for (let i = 0; i < 8; i++) { await swipe(290, 130, y, 10); await p.waitForTimeout(1100); }
});
await scene('estante parada com musica', async () => { await p.waitForTimeout(3000); });
await scene('trocar o CD que toca', async () => {
  await freio(1);
  await p.evaluate(() => V.fluxo.encarte.pick('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Disco 005').id, false));
  await p.waitForTimeout(700);
  await freio(RATE);
  await p.locator('.cd-actions [data-book=load]').tap();
  await p.waitForTimeout(4200);
});

/* ---------- a Clássica ---------- */
await p.evaluate(() => { V.player.pause(); V.fluxo.show(false); V.ui.go('albuns'); });
await p.waitForTimeout(1500);
const roll = async (n) => { for (let i = 0; i < n; i++) { await touch('touchStart', 180, 600); for (let k = 1; k <= 8; k++) { await touch('touchMove', 180, 600 - 55 * k); await p.waitForTimeout(12); } await touch('touchEnd'); await p.waitForTimeout(450); } };
await scene('rolar os albuns', () => roll(6));
await p.evaluate(() => V.ui.go('musicas'));
await p.waitForTimeout(1200);
await scene('rolar as musicas', () => roll(8));
await p.evaluate(() => V.ui.go('inicio'));
await p.waitForTimeout(1200);
await scene('rolar o Inicio', () => roll(3));
await scene('abrir um album e voltar', async () => {
  for (let i = 0; i < 3; i++) { await p.evaluate((i) => V.ui.go('album', { id: [...V.lib.albums.values()][i].id }), i).catch(() => {}); await p.waitForTimeout(900); await p.evaluate(() => V.ui.goBack?.()); await p.waitForTimeout(900); }
});

/* ---------- memória ---------- */
await freio(1);
await cdp.send('HeapProfiler.enable'); await cdp.send('HeapProfiler.collectGarbage');
const m = await metrics();
out.memoria = { heapMB: Math.round(m.JSHeapUsedSize / 1e5) / 10, nos: m.Nodes, ouvintes: m.JSEventListeners };
out.errors = errors;
fs.writeFileSync(outFile, JSON.stringify(out, null, 1));
await browser.close();
server.close();
process.exit(0);
