// A luz na caixa do meio, em tempo real: por onde ela anda parada, com música, com o dedo e quando a tela muda de tamanho.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const [root, name] = process.argv.slice(2);
const { startServer } = await import(pathToFileURL(path.resolve(root, 'tests/servidor.mjs')));
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
const { port } = await startServer({ root: path.resolve(root) });
const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ serviceWorkers: 'block', colorScheme: 'dark', ...pw.devices['Galaxy S24'] });
await ctx.route(/^https:\/\//, (r) => r.abort());
await ctx.addInitScript(() => { window.__trilhaSync = { relays: [], ice: [] }; });
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('ERRO', e.message));
await p.goto(`http://127.0.0.1:${port}/index.html`);
await p.waitForSelector('html.ready');
await p.evaluate(async () => {
  const rate = 8000, len = rate * 8, b = new DataView(new ArrayBuffer(44 + len * 2));
  const w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); b.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
  b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, len * 2, true);
  const wav = new Blob([b.buffer], { type: 'audio/wav' });
  V.demo.render = async () => wav;
  V.ui.settings.visual = 'encarte';
  V.fluxo.show(true, { instant: true });
});
await p.waitForTimeout(1500);
const cdp = await ctx.newCDPSession(p);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await p.evaluate(() => {
  window.O = { on: false, x: [], n: {} };
  const c = (k) => O.on && (O.n[k] = (O.n[k] || 0) + 1);
  for (const ev of ['animationstart', 'animationcancel', 'animationend', 'animationiteration']) document.addEventListener(ev, (e) => /cd-gleam|cd-sway/.test(e.animationName) && c(ev + ':' + e.animationName + ':' + (e.target.className || e.target.parentNode.className)));
  const body = document.querySelector('#cd-body');
  let g = body.classList.contains('gliding');
  new MutationObserver((list) => { for (const m of list) {
    if (m.target === body && m.attributeName === 'class') { const now = body.classList.contains('gliding'); if (now !== g) c(now ? 'anda' : 'para'); g = now; }
    if (m.type === 'childList' && m.target.id === 'cd-stack') c('caixas trocadas');
    if (m.attributeName === 'data-offset') c('data-offset');
  } }).observe(body, { attributes: true, childList: true, subtree: true, attributeFilter: ['class', 'data-offset'] });
  const tick = (t) => {
    if (O.on) {
      const el = document.querySelector('#cd-body .cd-case[data-offset="0"] .cd-glare > *');
      if (el) { const s = getComputedStyle(el); const w = el.offsetWidth; O.x.push([t, new DOMMatrix(s.transform).e + (parseFloat(s.translate) || 0) * w / 100, w, el.closest('.cd-case').offsetWidth, el.closest('.cd-case').dataset.cd]); }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
async function look(label, act, ms) {
  await p.evaluate(() => { O.x = []; O.n = {}; O.on = true; });
  await act();
  await p.waitForTimeout(ms);
  const r = await p.evaluate(() => { O.on = false; return { x: O.x, n: O.n }; });
  let trip = 0, jump = 0, fast = 0, turns = 0, dir = 0;
  for (let i = 1; i < r.x.length; i++) {
    if (r.x[i][4] !== r.x[i - 1][4]) continue;
    const d = r.x[i][1] - r.x[i - 1][1], dt = Math.max(1, r.x[i][0] - r.x[i - 1][0]);
    trip += Math.abs(d); jump = Math.max(jump, Math.abs(d)); fast = Math.max(fast, Math.abs(d) / dt * 1000);
    if (Math.abs(d) > .05) { const s = Math.sign(d); if (dir && s !== dir) turns++; dir = s; }
  }
  const xs = r.x.map((v) => v[1]);
  console.log('LUZ', name, label.padEnd(26), JSON.stringify({ quadros: r.x.length, caixa: r.x[0]?.[3], de: +Math.min(...xs).toFixed(1), a: +Math.max(...xs).toFixed(1), andou: +trip.toFixed(0), pulo: +jump.toFixed(1), rapido_px_s: +fast.toFixed(0), voltas: turns, eventos: r.n }));
  console.log('  ', r.x.filter((_, i) => i % Math.ceil(r.x.length / 40) === 0).map((v) => v[1].toFixed(0)).join(' '));
}
const box = () => p.evaluate(() => { const r = document.querySelector('#cd-body [data-offset="0"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
const swipe = async (dx, steps = 8) => { const { x, y } = await box(); await touch('touchStart', x, y); for (let i = 1; i <= steps; i++) { await touch('touchMove', x + dx * i / steps, y); await p.waitForTimeout(16); } await touch('touchEnd'); };
const jit = async (ms) => { const { x, y } = await box(); await touch('touchStart', x, y); const end = Date.now() + ms; let i = 0; while (Date.now() < end) { i++; await touch('touchMove', x + 14 + Math.sin(i * 1.7) * 2, y + Math.cos(i) * 2); await p.waitForTimeout(16); } await touch('touchEnd'); };
await look('parada', async () => {}, 14000);
await look('passar um', () => swipe(-120), 5000);
await look('passar tres seguidos', async () => { for (let i = 0; i < 3; i++) { await swipe(-110); await p.waitForTimeout(250); } }, 5000);
await look('dedo que treme', () => jit(1500), 3000);
await look('barra do endereco', async () => { for (const h of [724, 780, 724, 780]) { await p.setViewportSize({ width: 360, height: h }); await p.waitForTimeout(300); } }, 4000);
await p.evaluate(() => document.querySelector('.cd-actions [data-book=load]').click());
await p.waitForTimeout(5000);
await p.evaluate(() => { V.fluxo.stir?.(); document.querySelector('#fx-books').click(); });
await p.waitForTimeout(1500);
await look('com musica, troca a cada 8 s', async () => {}, 20000);
process.exit(0);
