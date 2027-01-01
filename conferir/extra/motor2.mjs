// O CSS das cópias no WebKit: o que chega e o que se perde.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const which = process.argv[2] || 'webkit';
if (which !== 'chromium') console.log(spawnSync('npx', ['--prefix', '/tmp/pw', 'playwright', 'install', '--with-deps', which], { encoding: 'utf8' }).status);
const src = fs.readFileSync(new URL('./navegador.mjs', import.meta.url), 'utf8');
fs.writeFileSync(new URL('./rev-nav2.mjs', import.meta.url), src.replace('pw.chromium.launch({', `pw.${which}.launch({`).replace("args: ['--autoplay-policy=no-user-gesture-required', ...args]", 'args: []'));
const { start } = await import('./rev-nav2.mjs');
const t = await start({ expected: /./ });
const g = await t.open('celular', { hasTouch: true, viewport: { width: 390, height: 844 } });
const r = await g.js(async () => {
  const out = {};
  V.ui.settings.visual = 'encarte'; V.fluxo.show(true); await V.u.sleep(900);
  out.ua = navigator.userAgent;
  const from = document.styleSheets[0];
  out.href = from.href; out.n = from.cssRules.length;
  const full = (all, q, to) => `url(${q}${new URL(to, from.href).href}${q})`;
  const text = [...from.cssRules].map((r) => r.cssText).join('\n').replace(/url\(("?)(?!data:|#)([^")]+)\1\)/g, full);
  const s = new CSSStyleSheet(); try { s.replaceSync(text); } catch (e) { out.erro = String(e); }
  out.m = s.cssRules.length;
  const lost = []; let j = 0;
  for (let i = 0; i < from.cssRules.length && lost.length < 12; i++) { const a = from.cssRules[i], b = s.cssRules[j]; if (b && a.cssText === b.cssText) j++; else if (b && a.selectorText === b.selectorText) { lost.push('diferente: ' + a.cssText.slice(0, 160) + ' => ' + b.cssText.slice(0, 160)); j++; } else lost.push('perdida: ' + a.cssText.slice(0, 200)); }
  out.lost = lost;
  const host = document.createElement('div'); document.querySelector('#fx').append(host);
  const el = document.createElement('div'); el.className = 'cd-ghost whole'; el.innerHTML = '<div class="cd-spread"><div class="cd-left"></div><section class="cd-leaf">x</section></div>';
  V.passagens.veil(host, el);
  const st = (x) => { const c = getComputedStyle(x); return [c.display, c.position, c.width, c.backgroundColor, c.fontFamily].join(' | '); };
  out.own = [st(el), st(el.firstChild), st(el.firstChild.lastChild)];
  const h2 = document.createElement('div'); document.querySelector('#fx').append(h2); const root = h2.attachShadow({ mode: 'closed' }); const e2 = el.cloneNode(true); root.append(e2); root.adoptedStyleSheets = [s];
  out.depois = [st(e2), st(e2.firstChild), st(e2.firstChild.lastChild)];
  await V.u.sleep(300);
  out.maisTarde = [st(el), st(e2)];
  const h3 = document.createElement('div'); document.querySelector('#fx').append(h3); const r3 = h3.attachShadow({ mode: 'open' }); const sty = document.createElement('style'); const t0 = performance.now(); sty.textContent = text; const e3 = el.cloneNode(true); r3.append(sty, e3); out.style = [st(e3), st(e3.firstChild)]; out.styleMs = performance.now() - t0;
  out.disabled = [from.disabled, s.disabled, s.media?.mediaText];
  return out;
});
console.log('CSS ' + JSON.stringify(r, null, 1));
await g.close(); await t.done();
