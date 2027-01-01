// Roda um teste e mostra só o que falhou, com o que veio antes e depois.
import { spawnSync } from 'node:child_process';
for (const n of process.argv.slice(2)) {
  const r = spawnSync(process.execPath, [`tests/${n}.mjs`], { encoding: 'utf8', env: process.env, maxBuffer: 1e8 });
  const l = (r.stdout + r.stderr).split('\n');
  console.log(`== ${n}: codigo ${r.status}, ${l.filter((x) => /etapas/.test(x)).pop()}`);
  l.forEach((x, i) => /✗/.test(x) && console.log(l.slice(Math.max(0, i - 2), i + 3).join('\n') + '\n--'));
}
