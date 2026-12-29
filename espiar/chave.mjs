// Roda o teste ouvir-cd com um espião na hora em que a chave dos sons é tocada.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const [root] = process.argv.slice(2);
const f = root + '/tests/ouvir-cd.mjs';
let s = fs.readFileSync(f, 'utf8');
const a = `  await sw.tap();\n  ok(await sw.getAttribute('aria-checked') === 'true', 'a chave não ligou');`;
if (!s.includes(a)) throw new Error('mudou');
s = s.replace(a, `  await js(() => { window.__log = []; const t0 = performance.now(); window.__t0 = t0; const id = (e) => (e.id ? '#' + e.id : e.tagName + '.' + (e.getAttribute && e.getAttribute('class')));
    for (const n of ['touchstart', 'touchend', 'touchcancel', 'pointerdown', 'pointerup', 'pointercancel', 'click']) document.addEventListener(n, (e) => __log.push([n, Math.round(performance.now() - t0), id(e.target), e.defaultPrevented]), true);
    new PerformanceObserver((l) => l.getEntries().forEach((e) => __log.push(['longa', Math.round(e.startTime - t0), Math.round(e.duration)]))).observe({ entryTypes: ['longtask'] }); });
  await wait(+(process.env.ESPERA || 0));
  await sw.tap();
  await js(() => __log.push(['tocou', Math.round(performance.now() - __t0)]));
  const visto = [];
  for (let i = 0; i < 12; i++) { visto.push(await js(() => [Math.round(performance.now() - __t0), document.querySelector('#view [data-act="toggle-ruidos"]')?.getAttribute('aria-checked'), V.ui.settings.ruidos])); await wait(80); }
  console.log('CHAVE', JSON.stringify({ visto, log: await js(() => __log), caixa: await js(() => { const r = document.querySelector('#view [data-act="toggle-ruidos"]').getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return [r.left, r.top, r.width, r.height, at && at.outerHTML.slice(0, 120)]; }) }));
  process.exit(0);`);
fs.writeFileSync(f, s);
const r = spawnSync('node', ['tests/ouvir-cd.mjs'], { cwd: root, encoding: 'utf8', timeout: 240000 });
console.log(r.stdout.split('\n').filter((l) => /CHAVE|✗/.test(l)).join('\n') || r.stdout.slice(-1500), r.stderr.slice(-1500));
