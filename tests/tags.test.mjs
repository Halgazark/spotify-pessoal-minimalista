// Testa js/tags.js contra os arquivos gerados por make_fixtures.py.
// Uso: node tests/tags.test.mjs <pasta_fixtures>
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
globalThis.window = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(here, '../js/tags.js'), 'utf8'), { filename: 'tags.js' });

const dir = process.argv[2];
if (!dir) {
  console.error('Uso: node tests/tags.test.mjs <pasta_fixtures>');
  process.exit(2);
}
const expected = JSON.parse(fs.readFileSync(path.join(dir, 'expected.json'), 'utf8'));
const FIELDS = ['title', 'artists', 'albumArtist', 'album', 'year', 'track', 'trackTotal', 'disc', 'discTotal', 'genre',
  'codec', 'sampleRate', 'bitsPerSample', 'lossless', 'bitrate', 'rgTrack'];

let failed = 0;
let checks = 0;
for (const [rel, exp] of Object.entries(expected)) {
  const blob = await fs.openAsBlob(path.join(dir, 'biblioteca', rel));
  const t0 = performance.now();
  const m = await globalThis.V.tags.parse(blob);
  const ms = performance.now() - t0;
  const errs = [];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const k of FIELDS) {
    if (!(k in exp)) continue;
    checks++;
    if (!same(m[k], exp[k])) errs.push(`${k}: esperado ${JSON.stringify(exp[k])}, veio ${JSON.stringify(m[k])}`);
  }
  if ('duration' in exp) {
    checks++;
    if (Math.abs(m.duration - exp.duration) > exp.tol) errs.push(`duration: esperado ${exp.duration}±${exp.tol}, veio ${m.duration.toFixed(3)}`);
  }
  if ('picture' in exp) {
    checks++;
    const got = m.picture ? [m.picture.mime, m.picture.data.length] : null;
    if (!same(got, exp.picture)) errs.push(`picture: esperado ${JSON.stringify(exp.picture)}, veio ${JSON.stringify(got)}`);
  }
  if ('lyricsStart' in exp) {
    checks++;
    if (!m.lyrics.startsWith(exp.lyricsStart)) errs.push(`lyrics: começa com ${JSON.stringify(m.lyrics.slice(0, 24))}`);
  }
  if (m.error) errs.push('erro interno: ' + m.error);
  if (errs.length) failed++;
  console.log(`${errs.length ? 'FALHOU' : 'ok    '} ${rel}  (${ms.toFixed(1)} ms, ${m.codec} ${m.duration.toFixed(2)}s)`);
  for (const e of errs) console.log('         - ' + e);
}
console.log(`\n${Object.keys(expected).length - failed}/${Object.keys(expected).length} arquivos ok, ${checks} verificações`);
process.exit(failed ? 1 : 0);
