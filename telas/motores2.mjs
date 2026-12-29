// A 2.4 no motor do Safari e no do Firefox: a estante, a caixa que abre, voltar e ir. Fotografa e anota os erros.
import path from 'node:path';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const [root, engine, out] = process.argv.slice(2);
const { startServer } = await import(pathToFileURL(path.resolve(root, 'tests/servidor.mjs')));
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT);
const { port } = await startServer({ root: path.resolve(root) });
fs.mkdirSync(out, { recursive: true });
const browser = await pw[engine].launch();
const ctx = await browser.newContext({ serviceWorkers: 'block', colorScheme: process.env.TEMA || 'dark', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, ...(engine === 'webkit' && { isMobile: true }) });
await ctx.route(/^https:\/\//, (r) => r.abort());
await ctx.addInitScript(() => { window.__trilhaSync = { relays: [], ice: [] }; });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load|blocked|access control/i.test(m.text()) && errors.push('console: ' + m.text()));
await p.goto(`http://127.0.0.1:${port}/index.html`);
await p.waitForSelector('html.ready');
await p.evaluate(() => { V.ui.settings.visual = 'encarte'; V.fluxo.show(true, { instant: true }); });
await p.waitForTimeout(1500);
let n = 0;
const shot = (label) => p.screenshot({ path: `${out}/${process.env.NOME}-${engine}-${String(n++).padStart(2, '0')}-${label}.jpg`, type: 'jpeg', quality: 80 });
const click = (sel) => p.evaluate((s) => { V.fluxo.stir(); V.fluxo.stir(); document.querySelector(s).click(); }, sel);
const state = (label) => p.evaluate((label) => {
  const r = (s) => { const x = document.querySelector(s)?.getBoundingClientRect(); return x && [Math.round(x.x), Math.round(x.y), Math.round(x.width)]; };
  return { label, name: document.querySelector('.cd-name h2')?.textContent, glide: !!document.querySelector('.gliding'), runs: document.getAnimations().map((a) => a.id || a.animationName || a.transitionProperty).reduce((o, k) => ((o[k] = (o[k] || 0) + 1), o), {}), disc: r('#fx-deck > .fx-cd'), box: r('.cd-case[data-offset="0"]') };
}, label).then((s) => console.log(engine, JSON.stringify(s)));
const trace = (label, ms) => p.evaluate(([label, ms]) => new Promise((done) => {
  const out = []; let raf = 0; const t0 = performance.now(), l0 = document.timeline.currentTime;
  const id0 = document.querySelector('.cd-case[data-offset="0"]');
  (function f() { raf++; if (performance.now() - t0 < ms) requestAnimationFrame(f); })();
  const it = setInterval(() => {
    out.push([Math.round(performance.now() - t0), Math.round(document.timeline.currentTime - l0), raf, id0 && Math.round(id0.getBoundingClientRect().x), !!document.querySelector('.gliding')]);
    if (performance.now() - t0 > ms) { clearInterval(it); done(label + ' ' + JSON.stringify(out)); }
  }, 100);
}), [label, ms]).then((x) => console.log(engine, x));
await shot('estante');
await trace('ocioso', 500);
await click('.cd-case[data-offset="1"]'); await trace('estante', 1500); await state('chegou'); await shot('chegou');
await click('.cd-actions [data-book=load]'); await p.waitForTimeout(250); await shot('caixa1'); await shot('caixa2'); await shot('caixa3'); await trace('depois', 1500); await state('tocando'); await shot('tocando');
console.log(engine, 'ERROS', JSON.stringify(errors));
process.exit(0);
