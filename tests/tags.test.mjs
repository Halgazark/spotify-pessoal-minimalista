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
  for (const key of ['picture', 'discPicture']) {
    if (!(key in exp)) continue;
    checks++;
    const got = m[key] ? [m[key].mime, m[key].data.length] : null;
    if (!same(got, exp[key])) errs.push(`${key}: esperado ${JSON.stringify(exp[key])}, veio ${JSON.stringify(got)}`);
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
let extraFailed = 0;
// Campo ARTISTS (um valor por artista, como o MusicBrainz Picard grava): arquivos montados aqui
// mesmo, byte a byte, para não depender das fixtures. ARTISTS vale mais que ARTIST ("A & B").
{
  const lat = (str) => Uint8Array.from(str, (c) => c.charCodeAt(0));
  const utf = (str) => new TextEncoder().encode(str);
  const cat = (...ps) => { const o = new Uint8Array(ps.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of ps) { o.set(x, i); i += x.length; } return o; };
  const be32 = (n) => new Uint8Array([n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
  const le32 = (n) => new Uint8Array([n & 255, (n >> 8) & 255, (n >> 16) & 255, n >>> 24]);
  const ss = (n) => new Uint8Array([(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]);
  // MP3 com ID3v2.4: TPE1 "Ana Lima & Bia Souza" e TXXX:ARTISTS com os dois nomes separados por NUL
  const frame = (id, data) => cat(lat(id), ss(data.length), new Uint8Array(2), data);
  const utf8 = (str) => cat(new Uint8Array([3]), utf(str));
  const tag = cat(frame('TIT2', utf8('Juntas')), frame('TPE1', utf8('Ana Lima & Bia Souza')), frame('TXXX', cat(utf8('ARTISTS'), new Uint8Array([0]), utf('Ana Lima\u0000Bia Souza'))));
  const mp3 = cat(lat('ID3'), new Uint8Array([4, 0, 0]), ss(tag.length), tag);
  // FLAC: STREAMINFO zerado + VORBIS_COMMENT com ARTIST e dois ARTISTS
  const block = (type, last, data) => cat(new Uint8Array([(last ? 128 : 0) | type, data.length >> 16, (data.length >> 8) & 255, data.length & 255]), data);
  const vc = (pairs) => cat(le32(4), lat('test'), le32(pairs.length), ...pairs.map((x) => cat(le32(utf(x).length), utf(x))));
  const flac = cat(lat('fLaC'), block(0, false, new Uint8Array(34)), block(4, true, vc(['TITLE=Juntas', 'ARTIST=Ana Lima & Bia Souza', 'ARTISTS=Ana Lima', 'ARTISTS=Bia Souza'])));
  // M4A: ----:com.apple.iTunes:ARTISTS com um átomo data por artista
  const box = (type, ...ps) => { const b = cat(...ps); return cat(be32(8 + b.length), lat(type), b); };
  const data = (str) => box('data', be32(1), be32(0), utf(str));
  const ilst = box('ilst', box('\u00a9nam', data('Juntas')), box('\u00a9ART', data('Ana Lima & Bia Souza')),
    box('----', box('mean', be32(0), lat('com.apple.iTunes')), box('name', be32(0), lat('ARTISTS')), data('Ana Lima'), data('Bia Souza')));
  const m4a = cat(box('ftyp', lat('M4A '), be32(0)), box('moov', box('udta', box('meta', be32(0), box('hdlr', be32(0), be32(0), lat('mdir'), new Uint8Array(12)), ilst))));
  // sem ARTISTS, nada muda: ARTIST continua como está (quem separa "A & B" é library.js)
  const flacSo = cat(lat('fLaC'), block(0, false, new Uint8Array(34)), block(4, true, vc(['TITLE=Juntas', 'ARTIST=Ana Lima & Bia Souza'])));
  for (const [name, bytes, want] of [['ARTISTS no MP3 (ID3v2.4)', mp3, ['Ana Lima', 'Bia Souza']], ['ARTISTS no FLAC', flac, ['Ana Lima', 'Bia Souza']],
    ['ARTISTS no M4A', m4a, ['Ana Lima', 'Bia Souza']], ['FLAC sem ARTISTS', flacSo, ['Ana Lima & Bia Souza']]]) {
    const m = await globalThis.V.tags.parse(new Blob([bytes]));
    const ok = JSON.stringify(m.artists) === JSON.stringify(want) && m.title === 'Juntas' && !m.error && !('artistList' in m);
    checks++;
    if (!ok) extraFailed++;
    console.log(`${ok ? 'ok    ' : 'FALHOU'} ${name}${ok ? '' : `: veio ${JSON.stringify(m.artists)} ${m.title} ${m.error || ''}`}`);
  }
  // Acentos: UTF-8 gravado como se fosse latin1 (ID3v2 com codificação 0, ou ID3v1) sai certo, e o latin1 de
  // verdade também, até onde ele se parece com UTF-8 ("Ã" no fim).
  const id3v2 = (title, artist) => { const t = cat(frame('TIT2', cat(new Uint8Array([0]), title)), frame('TPE1', cat(new Uint8Array([0]), artist))); return cat(lat('ID3'), new Uint8Array([4, 0, 0]), ss(t.length), t); };
  const id3v1 = (title, artist) => { const t = new Uint8Array(128); t.set(lat('TAG')); t.set(title, 3); t.set(artist, 33); t[127] = 255; return cat(new Uint8Array(512), t); };
  for (const [name, make] of [['ID3v2', id3v2], ['ID3v1', id3v1]])
    for (const [kind, enc] of [['UTF-8 que diz ser latin1', utf], ['latin1', lat]])
      for (const [title, artist] of [['Coração de Papel', 'João Limão'], ['CANÇÃO DA MANHÃ', 'Zé da Fé'], ['Songs', 'Ana Lume']]) {
        const m = await globalThis.V.tags.parse(new Blob([make(enc(title), enc(artist))]));
        const ok = m.title === title && m.artists.join() === artist && !m.error;
        checks++;
        if (!ok) extraFailed++;
        if (!ok || title === 'Songs') console.log(`${ok ? 'ok    ' : 'FALHOU'} acentos: ${name}, ${kind}${ok ? '' : `: veio ${JSON.stringify([m.title, m.artists])} ${m.error || ''}`}`);
      }
}
console.log(`\n${Object.keys(expected).length - failed}/${Object.keys(expected).length} arquivos ok, ${checks} verificações`);
process.exit(failed || extraFailed ? 1 : 0);
