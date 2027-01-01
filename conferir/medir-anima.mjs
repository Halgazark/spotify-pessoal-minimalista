// Mede cada animação do Modo CD, em tempo real, num celular emulado com o processador freado.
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


/* ---------- as animações do Modo CD, uma por uma, em tempo real ---------- */
const click = (sel) => p.evaluate((s) => { V.fluxo.stir(); V.fluxo.stir(); const el = document.querySelector(s); if (!el) throw Error('não há ' + s); el.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch' })); }, sel);
const wait = (ms) => p.waitForTimeout(ms);
const at = (n) => 'Disco ' + String(n).padStart(3, '0');
const prep = async (fn) => { await freio(1); await fn(); await freio(RATE); await wait(500); };
const shelf = (n) => prep(async () => { if (await p.evaluate(() => V.ui.settings.visual) !== 'encarte') { await click('#fx-books'); await wait(900); } for (let k = 0; k < 3 && await p.evaluate(() => V.fluxo.back()); k++) await wait(500); await p.evaluate((t) => V.fluxo.encarte.pick('album:' + [...V.lib.albums.values()].find((a) => a.title === t).id, false), at(n)); await wait(1500); });
const mix = (k = 0) => prep(async () => { await p.evaluate((k) => { const ids = [1, 2, 3, 4, 5, 6].map((n) => [...V.lib.albums.values()].find((a) => a.title === 'Disco 00' + n).tracks[0]); return V.player.playContext(ids, k, { type: 'search', id: 'x', name: 'Mistura' }); }, k); if (await p.evaluate(() => V.ui.settings.visual) !== 'tocando') await click('#fx-visual'); await wait(3600); });
const deck = (n, index = 0) => prep(async () => { await p.evaluate(([t, index]) => V.ui.playCtx('album:' + [...V.lib.albums.values()].find((a) => a.title === t).id, { index }), [at(n), index]); if (await p.evaluate(() => V.ui.settings.visual) !== 'tocando') await click('#fx-visual'); await wait(2600); });
const y = 290, LOAD = '.cd-actions [data-book=load]';
await p.evaluate(() => { V.ui.settings.visual = 'encarte'; V.fluxo.show(true, { instant: true }); });
await wait(1500);
out.faixas = await p.evaluate(() => V.lib.tracks.size);
await shelf(2);
await scene('estante: um CD por vez', async () => { for (let i = 0; i < 6; i++) { await swipe(290, 130, y, 10); await wait(1000); } });
await scene('estante: peteleco', async () => { for (let i = 0; i < 4; i++) { await swipe(300, 90, y, 4, 8); await wait(1500); } });
await scene('estante: voltar', async () => { for (let i = 0; i < 6; i++) { await swipe(110, 270, y, 10); await wait(1000); } });
await scene('trilho', async () => { for (let k = 4; k <= 40; k += 2) { await p.evaluate((k) => { const r = document.querySelector('#cd-rail input'); r.value = k; r.dispatchEvent(new Event('input', { bubbles: true })); }, k); await wait(50); } await wait(1500); });
await shelf(2);
await scene('primeiro Ouvir', async () => { await p.locator(LOAD).tap(); await wait(4200); return p.evaluate(() => V.player.isPlaying()); });
await scene('disco girando', async () => { await wait(4000); });
await scene('Tocando para Coleção', async () => { await click('#fx-books'); await wait(1500); });
await scene('Coleção para Tocando', async () => { await click('#fx-visual'); await wait(1500); });
await scene('artista, de Tocando', async () => { await p.evaluate(() => V.fluxo.goTo({ v: 'artista', id: V.lib.artists.keys().next().value })); await wait(1500); });
await scene('voltar a todos', async () => { await p.evaluate(() => document.querySelector('#cd-only')?.click()); await wait(1200); });
await scene('artista, na Coleção', async () => { await p.evaluate(() => V.fluxo.goTo({ v: 'artista', id: [...V.lib.artists.keys()][3] })); await wait(1200); });
await p.evaluate(() => document.querySelector('#cd-only')?.click()); await wait(900);
await shelf(5);
await scene('Ouvir outro CD', async () => { await p.locator(LOAD).tap(); await wait(4200); });
await shelf(6);
await scene('Ouvir logo ao chegar', async () => { await swipe(290, 130, y, 10); await wait(450); await p.locator(LOAD).tap(); await wait(4200); });
await shelf(3);
await scene('abrir o encarte', async () => { await click('[data-book=open]'); await wait(1200); });
await scene('fechar o encarte', async () => { await click('#fx-back'); await wait(1200); });
await deck(2);
await scene('pausar', async () => { await click('#fx-play'); await wait(1400); });
await scene('tocar', async () => { await click('#fx-play'); await wait(1600); });
await scene('próxima do mesmo CD', async () => { await click('#fx-next'); await wait(1600); });
await scene('A seguir: abrir', async () => { await click('#fx-queue'); await wait(1200); });
await scene('A seguir: fechar', async () => { await click('#fx-back'); await wait(1200); });
await mix();
await scene('próxima de outro CD', async () => { await click('#fx-next'); await wait(2200); });
await mix();
await scene('três próximas de outros CDs', async () => { for (let k = 0; k < 3; k++) { await click('#fx-next'); await wait(260); } await wait(2200); });
await mix();
await scene('puxar o disco', async () => { await swipe(280, 90, 260, 16); await wait(2200); });
await mix();
await p.evaluate(() => 0); await prep(async () => { await click('#fx-books'); await wait(1500); });
await scene('próxima de outro CD, no mini player', async () => { await click('#fx-next'); await wait(1800); });
await deck(2, 9);
await scene('fim do CD', async () => { await click('#fx-next'); await wait(2400); });
await prep(async () => { await p.evaluate(() => { V.fluxo.setLayout('classica'); }); await wait(900); });
await scene('entrar no Modo CD', async () => { await p.evaluate(() => V.fluxo.setLayout('fluxo')); await wait(1200); });
await scene('sair do Modo CD', async () => { await p.evaluate(() => V.fluxo.setLayout('classica')); await wait(1200); });
console.log('ERROS', JSON.stringify(errors));
const line = Object.entries(out.scenes).map(([k, s]) => `LINHA ${name} | ${k} | longas ${s.n.longas || 0} pior ${s.n.pior || 0} ms | quadros sentidos ${s.destino.sentidos || 0} fila ${s.destino.fila || 0} de ${Object.entries(s.destino).filter(([x]) => x !== 'sentidos' && x !== 'fila' && x !== 'falta').reduce((a, [, n]) => a + n, 0)} | principal ${Math.round(s.ms.principal || 0)} ms | raster ${Math.round(s.ms.raster || 0)} ms`).join('\n');
console.log(line);
await browser.close(); server.close(); process.exit(0);
