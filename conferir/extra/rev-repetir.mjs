// Repete um teste muitas vezes e mostra só o que falhou. node tests/rev-repetir.mjs navegar 10
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const [, , name, times = '8', ...rest] = process.argv;
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), name + '.mjs');
const end = Date.now() + 780000;
let bad = 0, n = 0;
for (; n < +times && Date.now() < end; n++) {
  const r = spawnSync('node', [file, ...rest], { encoding: 'utf8', timeout: 400000, env: process.env });
  const out = String(r.stdout) + String(r.stderr);
  const lines = out.split('\n');
  const show = lines.flatMap((l, i) => (/✗/.test(l) ? [l, lines[i + 1] || ''] : []));
  if (r.status) bad++, console.log(`— volta ${n + 1}: código ${r.status}\n` + (show.length ? show : lines.slice(-6)).join('\n').slice(0, 3000));
}
console.log(`RESULTADO repetir ${name} ${rest.join(' ')}: ${bad} com falha em ${n}`);
