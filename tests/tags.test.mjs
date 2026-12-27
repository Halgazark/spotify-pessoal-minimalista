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
  // MP3 com dois ID3, ou com zeros a mais depois dele: a duração e o formato vêm do áudio, e as informações, do primeiro.
  {
    const quadro = new Uint8Array(417);
    quadro.set([0xff, 0xfb, 0x90, 0x00]); // MPEG 1, camada 3, 128 kbps, 44,1 kHz
    const audio = cat(...Array(100).fill(quadro)); // 2,6 s
    const id3 = (...fs) => { const t = cat(...fs); return cat(lat('ID3'), new Uint8Array([4, 0, 0]), ss(t.length), t); };
    const foto = (n) => frame('APIC', cat(new Uint8Array([3]), lat('image/png'), new Uint8Array([0, 3, 0]), new Uint8Array(n).fill(7)));
    const novo = id3(frame('TIT2', utf8('Nova')), foto(40));
    const velho = id3(frame('TIT2', utf8('Velha')), frame('TALB', utf8('Só no velho')), foto(90));
    for (const [name, bytes, want] of [
      ['MP3 com dois ID3', cat(novo, velho, audio), ['Nova', 'Só no velho', 40]],
      ['MP3 com zeros depois do ID3', cat(novo, new Uint8Array(3000), audio), ['Nova', '', 40]],
      ['MP3 com 300 KB de zeros depois do ID3', cat(novo, new Uint8Array(300000), audio), ['Nova', '', 40]],
      ['MP3 com zeros entre dois ID3', cat(novo, new Uint8Array(70000), velho, new Uint8Array(9), audio), ['Nova', 'Só no velho', 40]],
    ]) {
      const m = await globalThis.V.tags.parse(new Blob([bytes]));
      const got = [m.title, m.album, m.picture && m.picture.data.length];
      const ok = JSON.stringify(got) === JSON.stringify(want) && m.codec === 'MP3' && m.sampleRate === 44100 && Math.abs(m.duration - 2.6) < 0.05 && !m.error;
      checks++;
      if (!ok) extraFailed++;
      console.log(`${ok ? 'ok    ' : 'FALHOU'} ${name}${ok ? '' : `: veio ${JSON.stringify([...got, m.codec, m.sampleRate, m.duration])} ${m.error || ''}`}`);
    }
  }
  // Com dois ID3, vale o primeiro também no que só se grava quando falta: o artista do álbum no TXXX e a foto do CD (2.0.4).
  {
    const quadro = new Uint8Array(417);
    quadro.set([0xff, 0xfb, 0x90, 0x00]);
    const audio = cat(...Array(100).fill(quadro));
    const id3 = (...fs) => { const t = cat(...fs); return cat(lat('ID3'), new Uint8Array([4, 0, 0]), ss(t.length), t); };
    const txxx = (k, v) => frame('TXXX', cat(new Uint8Array([3]), utf(k), new Uint8Array([0]), utf(v)));
    const cd = (n) => frame('APIC', cat(new Uint8Array([3]), lat('image/png'), new Uint8Array([0, 6, 0]), new Uint8Array(n).fill(5)));
    const novo = id3(frame('TIT2', utf8('Nova')), txxx('ALBUMARTIST', 'Banda Nova'), cd(30));
    const velho = id3(frame('TIT2', utf8('Velha')), txxx('ALBUMARTIST', 'Banda Velha'), cd(70), frame('TCMP', utf8('1')));
    const m = await globalThis.V.tags.parse(new Blob([cat(novo, velho, audio)]));
    const got = [m.title, m.albumArtist, m.discPicture && m.discPicture.data.length, m.compilation];
    const want = ['Nova', 'Banda Nova', 30, true]; // a coletânea só existe no velho: falta no novo, e vem dele
    const ok = JSON.stringify(got) === JSON.stringify(want) && !m.error;
    checks++;
    if (!ok) extraFailed++;
    console.log(`${ok ? 'ok    ' : 'FALHOU'} MP3 com dois ID3: artista do álbum e foto do CD do primeiro${ok ? '' : `: veio ${JSON.stringify(got)} ${m.error || ''}`}`);
  }
  // M4A de 88,2 kHz ou mais: a taxa não cabe na faixa, e vem do relógio dela. O ALAC de 24 bits diz isso no bloco dele.
  {
    const be16 = (n) => new Uint8Array([(n >> 8) & 255, n & 255]);
    const faixa = (fmt, campo, taxa, bits) => {
      const cfg = fmt === 'alac' ? box('alac', be32(0), be32(4096), new Uint8Array([0, bits, 40, 10, 14, 2]), be16(255), be32(0), be32(0), be32(taxa)) : new Uint8Array(0);
      const entrada = box(fmt, new Uint8Array(6), be16(1), be32(0), be32(0), be16(2), be16(16), be32(0), be16(campo), be16(0), cfg);
      return cat(box('ftyp', lat('M4A '), be32(0)), box('moov', box('mvhd', be32(0), be32(0), be32(0), be32(1000), be32(3000)),
        box('trak', box('mdia', box('mdhd', be32(0), be32(0), be32(0), be32(taxa), be32(taxa * 3)), box('minf', box('stbl', box('stsd', be32(0), be32(1), entrada)))))));
    };
    for (const [name, bytes, want] of [
      ['ALAC 24/96, sem a taxa na faixa', faixa('alac', 0, 96000, 24), ['ALAC', 96000, 24]],
      ['ALAC 24/88,2, com o resto da taxa na faixa', faixa('alac', 88200 & 65535, 88200, 24), ['ALAC', 88200, 24]],
      ['AAC 96 kHz', faixa('mp4a', 0, 96000), ['AAC', 96000, 0]],
      ['ALAC 16/44,1', faixa('alac', 44100, 44100, 16), ['ALAC', 44100, 16]],
    ]) {
      const m = await globalThis.V.tags.parse(new Blob([bytes]));
      const got = [m.codec, m.sampleRate, m.bitsPerSample];
      const ok = JSON.stringify(got) === JSON.stringify(want) && Math.abs(m.duration - 3) < 0.01 && !('scale' in m) && !m.error;
      checks++;
      if (!ok) extraFailed++;
      console.log(`${ok ? 'ok    ' : 'FALHOU'} ${name}${ok ? '' : `: veio ${JSON.stringify([...got, m.duration])} ${m.error || ''}`}`);
    }
  }
  // M4A, Ogg e WAV com um ID3 na frente (há programas que o põem em qualquer arquivo): o áudio começa depois dele (2.0.4).
  {
    const id3 = cat(lat('ID3'), new Uint8Array([4, 0, 0]), ss(frame('TIT2', utf8('Com ID3')).length), frame('TIT2', utf8('Com ID3')));
    const be16 = (n) => new Uint8Array([(n >> 8) & 255, n & 255]);
    const le16 = (n) => new Uint8Array([n & 255, (n >> 8) & 255]);
    const entrada = box('mp4a', new Uint8Array(6), be16(1), be32(0), be32(0), be16(2), be16(16), be32(0), be16(44100), be16(0));
    const m4a = cat(box('ftyp', lat('M4A '), be32(0)), box('moov', box('mvhd', be32(0), be32(0), be32(0), be32(1000), be32(3000)),
      box('trak', box('mdia', box('mdhd', be32(0), be32(0), be32(0), be32(44100), be32(44100 * 3)), box('minf', box('stbl', box('stsd', be32(0), be32(1), entrada)))))));
    // Ogg: uma página por pacote, e a última diz quantas amostras houve (3 s a 48 kHz).
    const pagina = (granule, seq, pacote) => cat(lat('OggS'), new Uint8Array([0, seq ? 0 : 2]), le32(granule), le32(0), le32(77), le32(seq), le32(0), new Uint8Array([1, pacote.length]), pacote);
    const opus = cat(pagina(0, 0, cat(lat('OpusHead'), new Uint8Array([1, 2]), le16(0), le32(48000), le16(0), new Uint8Array([0]))),
      pagina(0, 1, cat(lat('OpusTags'), le32(0), le32(0))), pagina(48000 * 3, 2, new Uint8Array(20)));
    const dados = new Uint8Array(44100 * 4 * 3);
    const wav = cat(lat('RIFF'), le32(36 + dados.length), lat('WAVE'), lat('fmt '), le32(16), le16(1), le16(2), le32(44100), le32(44100 * 4), le16(4), le16(16), lat('data'), le32(dados.length), dados);
    for (const [name, bytes, want] of [
      ['M4A com ID3 na frente', cat(id3, m4a), ['AAC', 44100]],
      ['Opus com ID3 na frente', cat(id3, opus), ['Opus', 48000]],
      ['WAV com ID3 na frente', cat(id3, wav), ['WAV', 44100]],
      ['M4A com ID3 e zeros na frente', cat(id3, new Uint8Array(500), m4a), ['AAC', 44100]],
    ]) {
      const m = await globalThis.V.tags.parse(new Blob([bytes]));
      const got = [m.codec, m.sampleRate];
      const ok = JSON.stringify(got) === JSON.stringify(want) && m.title === 'Com ID3' && Math.abs(m.duration - 3) < 0.01 && !m.error;
      checks++;
      if (!ok) extraFailed++;
      console.log(`${ok ? 'ok    ' : 'FALHOU'} ${name}${ok ? '' : `: veio ${JSON.stringify([...got, m.title, m.duration])} ${m.error || ''}`}`);
    }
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
