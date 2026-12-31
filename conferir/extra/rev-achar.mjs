// Corre um teste e mostra só o que falhou, com o motivo. node tests/rev-achar.mjs regressao-252-extra
import { spawnSync } from 'node:child_process';
const r = spawnSync('node', [`tests/${process.argv[2]}.mjs`, ...process.argv.slice(3)], { encoding: 'utf8', timeout: 800000 });
const l = (r.stdout + r.stderr).split('\n');
console.log(l.flatMap((x, i) => (/✗/.test(x) ? [l[i - 1], x, l[i + 1], l[i + 2]] : [])).join('\n').slice(0, 6000));
