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
const bc = await browser.newBrowserCDPSession();
const CATS = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.invalidationTracking', 'blink.animations', 'cc', 'benchmark'];
async function look(label, act, ms) {
  const events = []; const on = (e) => events.push(...e.value);
  bc.on('Tracing.dataCollected', on);
  await bc.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: CATS, recordMode: 'recordAsMuchAsPossible' } });
  await act(); await p.waitForTimeout(ms);
  const end = new Promise((ok) => bc.once('Tracing.tracingComplete', ok));
  await bc.send('Tracing.end'); await end; bc.off('Tracing.dataCollected', on);
  const n = {}; const why = {}; const t0 = events.filter((e) => e.ts).reduce((a, e) => Math.min(a, e.ts), Infinity);
  const main = [];
  for (const e of events) {
    if (/^(FireAnimationFrame|RequestAnimationFrame|UpdateLayoutTree|Layout|PrePaint|Paint|Layerize|Commit|TimerFire|EventDispatch|FunctionCall|BeginMainThreadFrame)$/.test(e.name)) { const k = n[e.name] = n[e.name] || { n: 0, ms: 0 }; k.n++; k.ms += (e.dur || 0) / 1000; }
    if (e.name === 'UpdateLayoutTree') main.push([Math.round((e.ts - t0) / 1000), e.args?.elementCount, Math.round((e.dur || 0) / 100) / 10]);
    if (/InvalidationTracking/.test(e.name)) { const d = e.args?.data || {}; const k = [e.name.replace('InvalidationTracking', ''), d.reason || d.cause?.reason, d.extraData, d.nodeName].filter(Boolean).join(' | ').slice(0, 160); why[k] = (why[k] || 0) + 1; }
    if (e.name === 'FunctionCall') { const d = e.args?.data || {}; const k = 'JS ' + d.functionName + ' ' + (d.url || '').split('/').pop() + ':' + d.lineNumber; const x = why[k] = why[k] || 0; why[k] = x + 1; }
  }
  for (const k in n) n[k].ms = Math.round(n[k].ms * 10) / 10;
  console.log('CENA', name, label, JSON.stringify(n));
  console.log('  estilos', JSON.stringify(main));
  console.log(Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => '   ' + v + '  ' + k).join('\n'));
}
const next = () => p.evaluate(() => document.querySelector('.cd-case[data-offset="1"]').click());
await shelf('Café Lunar'); await p.waitForTimeout(800);
await look('sem musica', next, 900);
await shelf('Maré Mansa');
await click('.cd-actions [data-book=load]'); await p.waitForTimeout(3600);
await click('#fx-books'); await p.waitForTimeout(1800);
await shelf('Café Lunar'); await p.waitForTimeout(800);
await look('com musica', next, 900);
process.exit(0);
