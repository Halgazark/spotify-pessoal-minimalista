// Que camadas a tela tem, quais são pintadas de novo e quantos quadros saem com pedaço faltando.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const [root, name] = process.argv.slice(2);
const { startServer } = await import(pathToFileURL(path.resolve(root, 'tests/servidor.mjs')));
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const { port } = await startServer({ root: path.resolve(root) });
const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ serviceWorkers: 'block', colorScheme: 'dark', ...pw.devices['Galaxy S24'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
await ctx.route(/^https:\/\//, (r) => r.abort());
await ctx.addInitScript(() => { window.__trilhaSync = { relays: [], ice: [] }; });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('ERRO', e.message));
await p.goto(`http://127.0.0.1:${port}/index.html`);
await p.waitForSelector('html.ready');
await p.evaluate(async () => {
  const rate = 8000, len = rate * 60, b = new DataView(new ArrayBuffer(44 + len * 2));
  const w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, len * 2, true);
  const wav = new Blob([b.buffer], { type: 'audio/wav' });
  V.demo.render = async () => wav;
  V.ui.settings.visual = 'encarte';
  V.fluxo.show(true, { instant: true });
});
await p.waitForTimeout(1200);
const idOf = (t) => p.evaluate((t) => 'album:' + [...V.lib.albums.values()].find((a) => a.title === t).id, t);
const shelf = async (t) => { const id = await idOf(t); await p.evaluate((id) => V.fluxo.encarte.pick(id, false), id); await p.waitForTimeout(1200); };
const click = (sel) => p.evaluate((s) => { V.fluxo.stir(); V.fluxo.stir(); const el = document.querySelector(s); el.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch' })); }, sel);
const cdp = await ctx.newCDPSession(p);
const bc = await browser.newBrowserCDPSession();
await cdp.send('DOM.enable'); await cdp.send('LayerTree.enable');
let tree = [];
cdp.on('LayerTree.layerTreeDidChange', (e) => { if (e.layers) tree = e.layers; });
async function look(label, ms) {
  const before = new Map(tree.map((l) => [l.layerId, l.paintCount]));
  const events = []; const on = (e) => events.push(...e.value);
  bc.on('Tracing.dataCollected', on);
  await bc.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['cc', 'benchmark', 'viz', 'cc,benchmark'], recordMode: 'recordAsMuchAsPossible' } });
  await p.waitForTimeout(ms);
  const end = new Promise((ok) => bc.once('Tracing.tracingComplete', ok));
  await bc.send('Tracing.end'); await end; bc.off('Tracing.dataCollected', on);
  const states = {}; let missing = 0, raster = 0;
  for (const e of events) {
    if (e.name === 'RasterTask') raster++;
    const r = e.args?.chrome_frame_reporter; if (!r) continue;
    states[r.state] = (states[r.state] || 0) + 1; if (r.has_missing_content) missing++;
  }
  if (!look.done) { look.done = 1; const n = {}; for (const e of events) if (/Pipeline|Frame|Draw|Missing|heckerboard/i.test(e.name)) n[e.name + '|' + e.ph] = (n[e.name + '|' + e.ph] || 0) + 1; console.log('NOMES', JSON.stringify(n).slice(0, 3000)); const x = events.filter((e) => /PipelineReporter/.test(e.name)); console.log('AMOSTRA', JSON.stringify(x.slice(0, 6)).slice(0, 2500)); }
  const own = tree.filter((l) => l.drawsContent);
  console.log('CENA', name, label, JSON.stringify({ estados: states, faltando: missing, raster, camadas: own.length, MB: Math.round(own.reduce((a, l) => a + l.width * l.height * 16, 0) / 1e5) / 10 }));
  for (const l of own) {
    let who = '';
    try { const { node } = await cdp.send('DOM.describeNode', { backendNodeId: l.backendNodeId }); const at = node.attributes || []; const g = (k) => { const i = at.indexOf(k); return i < 0 ? '' : at[i + 1]; }; who = node.nodeName + '#' + g('id') + '.' + g('class'); } catch { who = '?'; }
    let why = ''; try { why = (await cdp.send('LayerTree.compositingReasons', { layerId: l.layerId })).compositingReasonIds?.join(',') || ''; } catch {}
    console.log('  ', Math.round(l.width) + 'x' + Math.round(l.height), 'pintada', l.paintCount - (before.get(l.layerId) ?? 0), who.slice(0, 70), why.slice(0, 90));
  }
}
await shelf('Maré Mansa');
await look('estante parada', 1000);
await shelf('Café Lunar');
await p.evaluate(() => document.querySelector('.cd-case[data-offset="1"]').click());
await look('passando um', 800);
await shelf('Maré Mansa');
await click('.cd-actions [data-book=load]'); await p.waitForTimeout(1500);
await look('lendo', 900);
await p.waitForTimeout(1800);
await look('tocando', 1500);
await click('#fx-books'); await p.waitForTimeout(1500);
await look('estante com musica', 1500);
process.exit(0);
