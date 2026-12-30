// Corre um teste do projeto no Chrome de verdade da máquina, e não no Chromium de teste. node tests/rev-chrome.mjs e2e
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const [, , ...tests] = process.argv;
for (const f of ['tests/navegador.mjs', 'tests/e2e.mjs']) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/chromium\.launch\(\{ env/, "chromium.launch({ channel: 'chrome', env"));
for (const x of tests) {
  const r = spawnSync('node', ['tests/todos.mjs', x], { encoding: 'utf8', env: { ...process.env, JUNTOS: '1' }, timeout: 800000 });
  console.log(`RESULTADO chrome ${x}: ${r.status}`);
  const dir = '/tmp/trilha-testes/';
  for (const n of fs.readdirSync(dir)) { const s = fs.readFileSync(dir + n, 'utf8').split('\n'); console.log(n, s.flatMap((l, i) => (/✗/.test(l) ? [l, s[i + 1]] : /vinculad|pasta/.test(l) ? [l] : [])).join('\n').slice(0, 5000)); console.log(s.slice(-14).join('\n').slice(0, 3000)); fs.unlinkSync(dir + n); }
}
