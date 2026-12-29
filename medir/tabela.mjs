import fs from 'node:fs';
const dir = process.argv[2];
const all = fs.readdirSync(dir).filter((f) => /-\d\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(dir + '/' + f)));
const names = [...new Set(all.map((x) => x.name))];
const med = (a) => { a = a.filter((x) => x != null && !Number.isNaN(x)).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
const get = (x, path) => path.split('.').reduce((o, k) => o?.[k], x);
const cols = [['tarefa', 'principal'], ['script', 'script'], ['estilo', 'estilo'], ['layout', 'layout'], ['ms.raster', 'raster'], ['ms.gpu', 'gpu'], ['tela.quadros', 'quadros'], ['tela.p95', 'p95'], ['tela.pior', 'pior'], ['tela.acima50', '>50'], ['tela.longas', 'longas'], ['tela.somaLongas', 'soma longas']];
for (const s of Object.keys(all[0].scenes)) {
  console.log('\n' + s + '\n  ' + ''.padEnd(10) + cols.map(([, c]) => c.padStart(12)).join(''));
  for (const n of names) console.log('  ' + n.padEnd(10) + cols.map(([k]) => String(med(all.filter((x) => x.name === n).map((x) => get(x.scenes[s], k))) ?? '-').padStart(12)).join(''));
}
console.log('\nabrir (ms, pagina)');
for (const n of names) console.log('  ' + n.padEnd(10), med(all.filter((x) => x.name === n).flatMap((x) => x.abrir.slice(1).map((a) => a.pagina))));
console.log('\nmemoria');
for (const n of names) console.log('  ' + n.padEnd(10), JSON.stringify(med(all.filter((x) => x.name === n).map((x) => x.memoria.heapMB))), JSON.stringify(all.find((x) => x.name === n).memoria), JSON.stringify([...new Set(all.filter((x) => x.name === n).flatMap((x) => x.errors))]));
