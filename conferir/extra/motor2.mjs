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
  { const el = mk(), host = V.passagens.veil(document.createElement('div'), el); document.querySelector('#fx').append(host); await see('solto e depois posto', el); host.shadowRoot; }
  { const el = mk(), host = document.createElement('div'); document.querySelector('#fx').append(host); V.passagens.veil(host, el); await see('posto antes', el); document.querySelector('#fx-book').append(host); await see('posto antes e mudado de lugar', el); }
  { const el = mk(), host = V.passagens.veil(document.createElement('div'), el); host.className = 'cd-ghost'; V.passagens.prop(V.passagens.at(host, V.passagens.rect(document.querySelector('#cd-body')), document.querySelector('#fx-book')), document.querySelector('#fx-book')); await see('como no encarte', el); host.remove(); }
  const book = document.querySelector('#fx-book');
  document.querySelector('.cd-actions [data-book=open]').click(); await V.u.sleep(900);
  document.querySelector('#cd-pages [data-book=lyrics]').click();
  const gs = [...document.querySelectorAll('.cd-ghost')]; out.copias = gs.length;
  const leaf = gs[0]?.veiled?.querySelector('.cd-leaf'); out.virando = leaf && [st(gs[0].veiled), st(leaf.parentNode), st(leaf)];
  await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); out.virando2 = leaf && [st(gs[0].veiled), st(leaf.parentNode), st(leaf)];
  await V.u.sleep(900);
  V.fluxo.ahead(); const v = document.querySelector('.fx-veil')?.veiled; out.eco = v && [st(v), st(v.querySelector('#fx-book'))]; await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); out.eco2 = v && [st(v), st(v.querySelector('#fx-book'))];
  return out;
});
console.log('CSS ' + JSON.stringify(r, null, 1));
await g.close(); await t.done();
