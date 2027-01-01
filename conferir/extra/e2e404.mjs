// O e2e no Chrome de verdade, dizendo o endereço de cada erro de console.
import fs from 'node:fs';
fs.writeFileSync('tests/e2e.mjs', fs.readFileSync('tests/e2e.mjs', 'utf8').replaceAll('`[console] ${m.text()}`', '`[console] ${m.text()} ${m.location().url}`'));
process.argv.push('e2e');
await import('./rev-chrome.mjs');
