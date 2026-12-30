// O computador numa versão e o celular na outra, nos dois sentidos. node tests/rev-misto.mjs <sha da versão no ar> CELULAR aparelhos
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
const [, , sha, who, ...tests] = process.argv;
const sh = (c) => spawnSync(c, { shell: true, encoding: 'utf8' });
fs.mkdirSync('/tmp/velha', { recursive: true });
console.log(sh(`git fetch -q origin ${sha} && git archive ${sha} | tar -x -C /tmp/velha; grep -o 'name="versao" content="[^"]*"' /tmp/velha/index.html index.html`).stdout);
for (const x of tests) {
  const r = spawnSync('node', ['tests/todos.mjs', x], { encoding: 'utf8', env: { ...process.env, JUNTOS: '1', [who]: '/tmp/velha' }, timeout: 840000 });
  console.log(`RESULTADO ${who} na versão no ar, ${x}: ${r.status}`);
  for (const n of fs.readdirSync('/tmp/trilha-testes')) { const s = fs.readFileSync('/tmp/trilha-testes/' + n, 'utf8').split('\n'); console.log(n, s.flatMap((l, i) => (/✗/.test(l) ? [l, s[i + 1]] : [])).join('\n').slice(0, 5000)); console.log(s.slice(-8).join('\n').slice(0, 1500)); }
}
