// O mesmo teste várias vezes. node tests/vezes.mjs encarte 4
import { spawnSync } from 'node:child_process';
const [, , test, n] = process.argv;
for (let i = 0; i < +n; i++) { const r = spawnSync('node', ['tests/' + test + '.mjs'], { encoding: 'utf8', timeout: 300000 }); console.log('VEZ ' + (i + 1) + ': ' + r.status + ' ' + (r.stdout.match(/✗.*\n.*/g) || []).join(' | ').slice(0, 400)); }
