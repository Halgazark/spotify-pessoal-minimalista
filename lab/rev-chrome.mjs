// Corre um teste do projeto no Chrome de verdade da máquina, e não no Chromium de teste. node tests/rev-chrome.mjs e2e
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const [, , ...tests] = process.argv;
for (const f of ['tests/navegador.mjs', 'tests/e2e.mjs']) fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace(/chromium\.launch\(\{ env/, "chromium.launch({ channel: 'chrome', env"));
// O Chrome de verdade não deixa o Playwright entregar uma pasta ao seletor: os arquivos dela vão direto ao campo.
fs.writeFileSync('tests/situacoes.mjs', fs.readFileSync('tests/situacoes.mjs', 'utf8').replace('await chooser.setFiles(dir);', `{
      const list = fs.readdirSync(dir, { recursive: true }).filter((f) => fs.statSync(path.join(dir, f)).isFile()).map((f) => [path.basename(dir) + '/' + f, fs.readFileSync(path.join(dir, f)).toString('base64'), Math.round(fs.statSync(path.join(dir, f)).mtimeMs)]);
      await g.js((list) => {
        const files = list.map(([rel, b, m]) => Object.defineProperty(new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], rel.split('/').pop(), { type: 'audio/wav', lastModified: m }), 'webkitRelativePath', { value: rel }));
        const input = document.querySelector('#in-folder');
        Object.defineProperty(input, 'files', { value: files, configurable: true });
        input.dispatchEvent(new Event('change'));
      }, list);
    }`));
for (const x of tests) {
  const r = spawnSync('node', ['tests/todos.mjs', x], { encoding: 'utf8', env: { ...process.env, JUNTOS: '1' }, timeout: 800000 });
  console.log(`RESULTADO chrome ${x}: ${r.status}`);
  const dir = '/tmp/trilha-testes/';
  for (const n of fs.readdirSync(dir)) { const s = fs.readFileSync(dir + n, 'utf8').split('\n'); console.log(n, s.flatMap((l, i) => (/✗/.test(l) ? [l, s[i + 1]] : /vinculad|pasta/.test(l) ? [l] : [])).join('\n').slice(0, 5000)); console.log(s.slice(-14).join('\n').slice(0, 3000)); fs.unlinkSync(dir + n); }
}
