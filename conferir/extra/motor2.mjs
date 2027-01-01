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
  const st = (x) => { const c = getComputedStyle(x); return [c.display, c.position, c.width, c.backgroundColor].join(' | '); };
  const mk = () => { const el = document.createElement('div'); el.className = 'cd-ghost whole'; el.innerHTML = '<div class="cd-spread"><div class="cd-left"></div><section class="cd-leaf">x</section></div>'; return el; };
  const see = async (nome, el) => { const l = el.firstChild.lastChild; out[nome] = [st(el), st(l)]; await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); out[nome].push('depois: ' + st(el), st(l)); };
  const X = V.passagens, $ = (q) => document.querySelector(q), fxb = $('#fx-book'), body = $('#cd-body');
  const now = (el) => st(el.firstChild.lastChild).startsWith('flex') ? 'certo' : 'ERRADO';
  const novo = () => document.createElement('div');
  const caso = async (nome, fn) => { const r = fn(); out[nome] = r.map((x) => typeof x === 'function' ? x() : x).join(' '); await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); document.querySelectorAll('.prova').forEach((x) => x.remove()); await new Promise(requestAnimationFrame); };
  for (let k = 0; k < 2; k++) {
  await caso(k + ' simples em #fx-book', () => { const el = mk(), h = X.veil(novo(), el); h.classList.add('prova'); fxb.append(h); return [now(el), now(el)]; });
  await caso(k + ' com classe', () => { const el = mk(), h = X.veil(novo(), el); h.className = 'cd-ghost prova'; fxb.append(h); return [now(el), now(el)]; });
  await caso(k + ' com inert', () => { const el = mk(), h = X.veil(novo(), el); h.classList.add('prova'); h.inert = true; fxb.append(h); return [now(el), now(el)]; });
  await caso(k + ' depois de medir', () => { X.rect(body); const el = mk(), h = X.veil(novo(), el); h.classList.add('prova'); X.rect(body); fxb.append(h); return [now(el), now(el)]; });
  await caso(k + ' mudando a pagina antes', () => { const el = mk(), h = X.veil(novo(), el); h.classList.add('prova'); body.dataset.x = Math.random(); fxb.append(h); X.rect(body); return [now(el), now(el)]; });
  await caso(k + ' veu com o host ja posto', () => { const el = mk(), h = novo(); h.className = 'cd-ghost prova'; h.inert = true; X.rect(body); fxb.append(h); X.rect(body); X.veil(h, el); return [now(el), now(el)]; });
  await caso(k + ' dois veus', () => { const el = mk(), h = X.veil(novo(), el), e2 = mk(), h2 = X.veil(novo(), e2); h.className = h2.className = 'cd-ghost prova'; fxb.append(h); const a = now(el); fxb.append(h2); return [a, now(e2), now(el)]; });
  }
  const CASOS = ['nada', 'readota', 'host.offsetWidth', 'getAnimations', 'classe no host'];
  const book = fxb;
  $('.cd-actions [data-book=open]').click(); await V.u.sleep(900);
  for (const c of CASOS) {
    $('#cd-pages [data-book=' + (CASOS.indexOf(c) % 2 ? 'tracks' : 'lyrics') + ']').click();
    const h = $('.cd-ghost'), leaf = h.veiled.querySelector('.cd-leaf');
    const a = st(leaf).slice(0, 5);
    if (c === 'readota') { const s = leaf.getRootNode(); s.adoptedStyleSheets = [...s.adoptedStyleSheets]; }
    if (c === 'host.offsetWidth') h.offsetWidth;
    if (c === 'getAnimations') leaf.getRootNode().getAnimations?.();
    if (c === 'classe no host') h.classList.add('x');
    out['virando, ' + c] = a + ' > ' + st(leaf).slice(0, 5);
    await V.u.sleep(900);
  }
  await V.u.sleep(900);
  V.fluxo.ahead(); const v = document.querySelector('.fx-veil')?.veiled; out.eco = v && [st(v), st(v.querySelector('#fx-book'))]; await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); out.eco2 = v && [st(v), st(v.querySelector('#fx-book'))];
  return out;
});
console.log('CSS ' + JSON.stringify(r, null, 1));
await g.close(); await t.done();
