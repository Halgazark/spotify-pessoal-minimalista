/* Trilha · tags.js
 * Leitor de metadados de áudio, sem dependências. Lê só os trechos necessários
 * do arquivo (Blob.slice), então funciona rápido mesmo com FLAC grandes.
 *
 * Formatos:
 *   MP3  — ID3v2.2/2.3/2.4 (+ ID3v1), duração por Xing/Info/VBRI ou estimativa CBR
 *   FLAC — STREAMINFO, VORBIS_COMMENT, PICTURE (inclusive FLAC com ID3 na frente)
 *   OGG  — Vorbis, Opus e FLAC-em-Ogg (comentários + METADATA_BLOCK_PICTURE)
 *   MP4  — M4A/AAC/ALAC (átomos ilst, mvhd, stsd), moov no início ou no fim
 *   WAV  — fmt/data, LIST INFO e chunk "id3 "
 *
 * Artistas: se houver o campo ARTISTS (um valor por artista, como o MusicBrainz Picard grava),
 * ele substitui ARTIST. A separação de "A; B", "A feat. B" etc. fica em library.js.
 *
 * API pública:
 *   V.tags.parse(blob) -> Promise<Meta>
 *   Meta = { title, artists[], albumArtist, album, year, track, trackTotal, disc,
 *            discTotal, genre, compilation, duration (s), lyrics, picture, discPicture
 *            {mime, data: Uint8Array} | null, codec, sampleRate, bitsPerSample,
 *            channels, bitrate (bps), lossless, rgTrack, rgAlbum, error? }
 */
(() => {
  const V = (window.V = window.V || {});

  const dec = (label, opts) => new TextDecoder(label, opts);
  const D = { latin1: dec('latin1'), utf8: dec('utf-8'), le: dec('utf-16le'), be: dec('utf-16be') };
  const STRICT_UTF8 = dec('utf-8', { fatal: true });

  /* ---------- leitura binária ---------- */
  const u16be = (b, o) => (b[o] << 8) | b[o + 1];
  const u16le = (b, o) => b[o] | (b[o + 1] << 8);
  const u24be = (b, o) => (b[o] << 16) | (b[o + 1] << 8) | b[o + 2];
  const u32be = (b, o) => ((b[o] << 24) >>> 0) + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]);
  const u32le = (b, o) => ((b[o + 3] << 24) >>> 0) + ((b[o + 2] << 16) | (b[o + 1] << 8) | b[o]);
  const u64be = (b, o) => u32be(b, o) * 4294967296 + u32be(b, o + 4);
  const syncsafe = (b, o) => ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f);
  const ascii = (b, o, n) => {
    let s = '';
    for (let i = 0; i < n && o + i < b.length; i++) s += String.fromCharCode(b[o + i]);
    return s;
  };

  // Lê intervalos do arquivo sob demanda; os primeiros 256 KB ficam em cache.
  function reader(file) {
    const size = file.size;
    let head = null;
    return {
      size,
      async read(off, len) {
        off = Math.max(0, Math.floor(off));
        len = Math.max(0, Math.min(Math.floor(len), size - off));
        if (head && off + len <= head.length) return head.subarray(off, off + len);
        const b = new Uint8Array(await file.slice(off, off + len).arrayBuffer());
        if (!head && off === 0) head = b;
        return b;
      },
    };
  }

  /* ---------- texto ---------- */
  // enc (ID3): 0 latin1, 1 UTF-16 com BOM, 2 UTF-16BE, 3 UTF-8. Alguns programas gravam UTF-8 e dizem latin1:
  // "Coração" viraria "CoraÃ§Ã£o". Um texto latin1 com acentos quase nunca é um UTF-8 válido, então o UTF-8
  // válido ganha.
  function decodeText(b, enc) {
    if (!b || !b.length) return '';
    if (enc === 1) {
      if (b[0] === 0xff && b[1] === 0xfe) return D.le.decode(b.subarray(2));
      if (b[0] === 0xfe && b[1] === 0xff) return D.be.decode(b.subarray(2));
      return D.le.decode(b);
    }
    if (enc === 2) return D.be.decode(b);
    if (enc === 3) return D.utf8.decode(b);
    return utf8OrLatin1(b);
  }
  const wide = (enc) => enc === 1 || enc === 2;
  function term(b, o, enc) {
    if (wide(enc)) {
      for (let i = o; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i;
      return b.length;
    }
    for (let i = o; i < b.length; i++) if (b[i] === 0) return i;
    return b.length;
  }
  const clean = (s) => s.replace(/^\uFEFF/, '').replace(/\0+$/, '').trim();
  function utf8OrLatin1(b) {
    try { return STRICT_UTF8.decode(b); } catch { return D.latin1.decode(b); }
  }

  /* ---------- utilidades de campos ---------- */
  const GENRES = ('Blues|Classic Rock|Country|Dance|Disco|Funk|Grunge|Hip-Hop|Jazz|Metal|New Age|Oldies|Other|Pop|R&B|Rap|Reggae|Rock|Techno|Industrial|' +
    'Alternative|Ska|Death Metal|Pranks|Soundtrack|Euro-Techno|Ambient|Trip-Hop|Vocal|Jazz+Funk|Fusion|Trance|Classical|Instrumental|Acid|House|Game|Sound Clip|Gospel|Noise|' +
    'Alternative Rock|Bass|Soul|Punk|Space|Meditative|Instrumental Pop|Instrumental Rock|Ethnic|Gothic|Darkwave|Techno-Industrial|Electronic|Pop-Folk|Eurodance|Dream|Southern Rock|Comedy|Cult|Gangsta|' +
    'Top 40|Christian Rap|Pop/Funk|Jungle|Native American|Cabaret|New Wave|Psychedelic|Rave|Showtunes|Trailer|Lo-Fi|Tribal|Acid Punk|Acid Jazz|Polka|Retro|Musical|Rock & Roll|Hard Rock|' +
    'Folk|Folk-Rock|National Folk|Swing|Fast Fusion|Bebop|Latin|Revival|Celtic|Bluegrass|Avantgarde|Gothic Rock|Progressive Rock|Psychedelic Rock|Symphonic Rock|Slow Rock|Big Band|Chorus|Easy Listening|Acoustic|' +
    'Humour|Speech|Chanson|Opera|Chamber Music|Sonata|Symphony|Booty Bass|Primus|Porn Groove|Satire|Slow Jam|Club|Tango|Samba|Folklore|Ballad|Power Ballad|Rhythmic Soul|Freestyle|' +
    'Duet|Punk Rock|Drum Solo|A Cappella|Euro-House|Dance Hall|Goa|Drum & Bass|Club-House|Hardcore|Terror|Indie|Britpop|Afro-Punk|Polsk Punk|Beat|Christian Gangsta Rap|Heavy Metal|Black Metal|Crossover|' +
    'Contemporary Christian|Christian Rock|Merengue|Salsa|Thrash Metal|Anime|J-Pop|Synthpop').split('|');

  function genreName(g) {
    g = (g || '').trim();
    const m = /^\((\d+)\)(.*)$/.exec(g);
    if (m) return m[2].trim() || GENRES[+m[1]] || '';
    if (/^\d+$/.test(g)) return GENRES[+g] || '';
    if (/^\(?RX\)?$/.test(g)) return 'Remix';
    if (/^\(?CR\)?$/.test(g)) return 'Cover';
    return g;
  }
  // ReplayGain em dB ("-6.50 dB"); null se o texto não for um número.
  const gain = (s) => {
    const x = parseFloat(s);
    return isFinite(x) ? x : null;
  };
  const yearOf = (s) => {
    const m = /(\d{4})/.exec(s || '');
    return m ? +m[1] : 0;
  };
  function setNum(meta, key, v, total) {
    const m = /^\s*(\d+)(?:\s*\/\s*(\d+))?/.exec(v || '');
    if (!m) return;
    meta[key] = +m[1];
    const t = +(m[2] || total || 0);
    if (t) meta[key + 'Total'] = t;
  }
  function sniffMime(declared, d) {
    if (d[0] === 0xff && d[1] === 0xd8) return 'image/jpeg';
    if (d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47) return 'image/png';
    if (d[0] === 0x47 && d[1] === 0x49 && d[2] === 0x46) return 'image/gif';
    if (ascii(d, 0, 4) === 'RIFF' && ascii(d, 8, 4) === 'WEBP') return 'image/webp';
    if (d[0] === 0x42 && d[1] === 0x4d) return 'image/bmp';
    const m = (declared || '').toLowerCase().trim();
    if (m === 'jpg' || m === 'image/jpg') return 'image/jpeg';
    if (m === 'png') return 'image/png';
    return m.includes('/') ? m : 'image/jpeg';
  }
  // Prefere a capa frontal (tipo 3); senão fica com a primeira imagem encontrada.
  function setPic(meta, pic) {
    if (!pic || !pic.data || !pic.data.length) return;
    // Tipo 6 em ID3 e FLAC é a face impressa da mídia. Preserve a escolha da capa frontal.
    if (pic.type === 6 && !meta.discPicture) meta.discPicture = pic;
    if (!meta.picture || (pic.type === 3 && meta.picture.type !== 3)) meta.picture = pic;
  }
  function b64bytes(s) {
    const bin = atob(String(s).replace(/\s+/g, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /* ---------- ID3v2 ---------- */
  function unsync(b) {
    const out = new Uint8Array(b.length);
    let n = 0;
    for (let i = 0; i < b.length; i++) {
      out[n++] = b[i];
      if (b[i] === 0xff && b[i + 1] === 0x00) i++;
    }
    return out.subarray(0, n);
  }
  function validFrameAt(b, o, n) {
    if (o === b.length) return true;
    if (o > b.length - n) return false;
    if (b[o] === 0) return true;
    for (let i = 0; i < n; i++) {
      const c = b[o + i];
      if (!((c >= 65 && c <= 90) || (c >= 48 && c <= 57))) return false;
    }
    return true;
  }

  function id3Frames(b) {
    const ver = b[3];
    const flags = b[5];
    const end = Math.min(b.length, 10 + syncsafe(b, 6));
    let data = b.subarray(10, end);
    if (ver < 4 && flags & 0x80) data = unsync(data);
    let p = 0;
    if (flags & 0x40) p = ver === 3 ? 4 + u32be(data, 0) : ver === 4 ? syncsafe(data, 0) : 0;
    const idLen = ver === 2 ? 3 : 4;
    const hdr = ver === 2 ? 6 : 10;
    const frames = {};
    while (p + hdr <= data.length) {
      const id = ascii(data, p, idLen);
      if (!/^[A-Z0-9]+$/.test(id)) break;
      let size;
      let ff = 0;
      if (ver === 2) size = u24be(data, p + 3);
      else if (ver === 3) {
        size = u32be(data, p + 4);
        ff = u16be(data, p + 8);
      } else {
        size = syncsafe(data, p + 4);
        // Alguns programas antigos gravam tamanhos não-syncsafe em ID3v2.4.
        const raw = u32be(data, p + 4);
        if ((data[p + 4] | data[p + 5] | data[p + 6] | data[p + 7]) & 0x80) size = raw;
        else if (raw !== size && !validFrameAt(data, p + hdr + size, 4) && validFrameAt(data, p + hdr + raw, 4)) size = raw;
        ff = u16be(data, p + 8);
      }
      p += hdr;
      size = Math.min(size, data.length - p);
      if (size <= 0) continue;
      let f = data.subarray(p, p + size);
      p += size;
      if (ver === 3) {
        if (ff & 0x00c0) continue; // comprimido ou criptografado
        if (ff & 0x0020) f = f.subarray(1);
      } else if (ver === 4) {
        if (ff & 0x000c) continue;
        if (ff & 0x0040) f = f.subarray(1);
        if (ff & 0x0001) f = f.subarray(4);
        if (ff & 0x0002 || flags & 0x80) f = unsync(f);
      }
      (frames[id] = frames[id] || []).push(f);
    }
    return frames;
  }

  function parseID3v2(b, meta) {
    if (ascii(b, 0, 3) !== 'ID3' || b[3] < 2 || b[3] > 4) return;
    const fr = id3Frames(b);
    const texts = (...ids) => {
      for (const id of ids) {
        for (const f of fr[id] || []) {
          const v = decodeText(f.subarray(1), f[0]).split('\u0000').map(clean).filter(Boolean);
          if (v.length) return v;
        }
      }
      return [];
    };
    const text = (...ids) => texts(...ids)[0] || '';

    meta.title = text('TIT2', 'TT2') || meta.title;
    const ar = texts('TPE1', 'TP1');
    if (ar.length) meta.artists = ar;
    meta.albumArtist = text('TPE2', 'TP2') || meta.albumArtist;
    meta.album = text('TALB', 'TAL') || meta.album;
    meta.year = yearOf(text('TDRC', 'TYER', 'TDOR', 'TORY', 'TYE')) || meta.year;
    setNum(meta, 'track', text('TRCK', 'TRK'));
    setNum(meta, 'disc', text('TPOS', 'TPA'));
    const g = texts('TCON', 'TCO').map(genreName).filter(Boolean);
    if (g.length) meta.genre = [...new Set(g)].join('; ');
    if (text('TCMP', 'TCP') === '1') meta.compilation = true;

    for (const f of fr.TXXX || fr.TXX || []) {
      const enc = f[0];
      const e = term(f, 1, enc);
      const key = clean(decodeText(f.subarray(1, e), enc)).toUpperCase();
      const val = clean(decodeText(f.subarray(e + (wide(enc) ? 2 : 1)), enc));
      if (!val) continue;
      if ((key === 'ALBUMARTIST' || key === 'ALBUM ARTIST') && !meta.albumArtist) meta.albumArtist = val;
      else if (key === 'ARTISTS') meta.artistList = val.split('\u0000').map(clean).filter(Boolean);
      else if (key === 'REPLAYGAIN_TRACK_GAIN') meta.rgTrack = gain(val) ?? meta.rgTrack;
      else if (key === 'REPLAYGAIN_ALBUM_GAIN') meta.rgAlbum = gain(val) ?? meta.rgAlbum;
    }

    for (const f of fr.USLT || fr.ULT || []) {
      const enc = f[0];
      const e = term(f, 4, enc);
      const t = clean(decodeText(f.subarray(e + (wide(enc) ? 2 : 1)), enc));
      if (t) {
        meta.lyrics = t;
        break;
      }
    }

    for (const f of fr.APIC || []) {
      const enc = f[0];
      const me = term(f, 1, 0);
      const mime = D.latin1.decode(f.subarray(1, me));
      const type = f[me + 1];
      const de = term(f, me + 2, enc);
      const data = f.subarray(de + (wide(enc) ? 2 : 1));
      if (data.length) setPic(meta, { type, mime: sniffMime(mime, data), data });
    }
    for (const f of fr.PIC || []) {
      const enc = f[0];
      const type = f[4];
      const de = term(f, 5, enc);
      const data = f.subarray(de + (wide(enc) ? 2 : 1));
      if (data.length) setPic(meta, { type, mime: sniffMime(ascii(f, 1, 3), data), data });
    }
  }

  function parseID3v1(b, meta) {
    if (b.length < 128 || ascii(b, 0, 3) !== 'TAG') return false;
    const s = (o, n) => utf8OrLatin1(b.subarray(o, Math.min(o + n, term(b, o, 0)))).trim();
    if (!meta.title) meta.title = s(3, 30);
    if (!meta.artists.length && s(33, 30)) meta.artists = [s(33, 30)];
    if (!meta.album) meta.album = s(63, 30);
    if (!meta.year) meta.year = yearOf(s(93, 4));
    if (!meta.track && b[125] === 0 && b[126]) meta.track = b[126];
    if (!meta.genre && b[127] < GENRES.length) meta.genre = GENRES[b[127]];
    return true;
  }

  /* ---------- MPEG (MP3) ---------- */
  const BITRATES = {
    '1-1': [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
    '1-2': [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
    '1-3': [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
    '2-1': [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256],
    '2-2': [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  };
  const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

  function frameHeader(b, o) {
    if (o + 4 > b.length || b[o] !== 0xff || (b[o + 1] & 0xe0) !== 0xe0) return null;
    const vb = (b[o + 1] >> 3) & 3;
    const lb = (b[o + 1] >> 1) & 3;
    const bi = b[o + 2] >> 4;
    const si = (b[o + 2] >> 2) & 3;
    if (vb === 1 || lb === 0 || bi === 0 || bi === 15 || si === 3) return null;
    const layer = 4 - lb;
    const v1 = vb === 3;
    const bitrate = BITRATES[v1 ? '1-' + layer : layer === 1 ? '2-1' : '2-2'][bi] * 1000;
    const sampleRate = RATES[vb][si];
    const pad = (b[o + 2] >> 1) & 1;
    const spf = layer === 1 ? 384 : layer === 3 && !v1 ? 576 : 1152;
    const len = layer === 1 ? (Math.floor((12 * bitrate) / sampleRate) + pad) * 4 : Math.floor(((spf / 8) * bitrate) / sampleRate) + pad;
    return { v1, layer, bitrate, sampleRate, spf, len, mono: b[o + 3] >> 6 === 3 };
  }
  function findFrame(b, start) {
    for (let o = start; o + 4 <= b.length; o++) {
      if (b[o] !== 0xff) continue;
      const h = frameHeader(b, o);
      if (!h || h.len < 24) continue;
      const n = o + h.len;
      if (n + 4 <= b.length) {
        const h2 = frameHeader(b, n);
        if (!h2 || h2.sampleRate !== h.sampleRate || h2.layer !== h.layer) continue;
      }
      return { o, h };
    }
    return null;
  }

  async function parseMPEG(r, b, base, meta) {
    const tail = r.size >= 128 ? await r.read(r.size - 128, 128) : new Uint8Array(0);
    const v1 = parseID3v1(tail, meta);
    const fr = findFrame(b, 0);
    if (!fr) {
      for (let o = 0; o + 2 < b.length; o++) {
        if (b[o] === 0xff && (b[o + 1] & 0xf6) === 0xf0) {
          meta.codec = 'AAC';
          break;
        }
      }
      return;
    }
    const { o, h } = fr;
    meta.codec = h.layer === 3 ? 'MP3' : 'MP' + h.layer;
    meta.sampleRate = h.sampleRate;
    meta.channels = h.mono ? 1 : 2;
    const audioBytes = r.size - (v1 ? 128 : 0) - (base + o);
    const x = o + 4 + (h.v1 ? (h.mono ? 17 : 32) : h.mono ? 9 : 17);
    const xtag = ascii(b, x, 4);
    let frames = 0;
    let bytes = 0;
    let vbr = false;
    if ((xtag === 'Xing' || xtag === 'Info') && x + 16 <= b.length) {
      const fl = u32be(b, x + 4);
      if (fl & 1) frames = u32be(b, x + 8);
      if (fl & 2) bytes = u32be(b, x + 8 + (fl & 1 ? 4 : 0));
      vbr = xtag === 'Xing';
    } else if (ascii(b, o + 36, 4) === 'VBRI') {
      bytes = u32be(b, o + 36 + 10);
      frames = u32be(b, o + 36 + 14);
      vbr = true;
    }
    if (frames) {
      meta.duration = (frames * h.spf) / h.sampleRate;
      meta.bitrate = vbr ? Math.round(((bytes || audioBytes) * 8) / meta.duration) : h.bitrate;
    } else {
      meta.duration = (audioBytes * 8) / h.bitrate;
      meta.bitrate = h.bitrate;
    }
  }

  /* ---------- FLAC / Vorbis comments ---------- */
  function streamInfo(d, meta) {
    if (d.length < 18) return;
    const sr = (d[10] << 12) | (d[11] << 4) | (d[12] >> 4);
    const total = (d[13] & 0x0f) * 4294967296 + u32be(d, 14);
    meta.sampleRate = sr;
    meta.channels = ((d[12] >> 1) & 7) + 1;
    meta.bitsPerSample = (((d[12] & 1) << 4) | (d[13] >> 4)) + 1;
    if (sr && total) meta.duration = total / sr;
  }
  function flacPicture(d, o) {
    if (d.length < o + 32) return null;
    const type = u32be(d, o);
    o += 4;
    const ml = u32be(d, o);
    o += 4;
    const mime = D.latin1.decode(d.subarray(o, o + ml));
    o += ml;
    o += 4 + u32be(d, o); // descrição
    o += 16; // largura, altura, profundidade, cores
    const len = u32be(d, o);
    o += 4;
    const data = d.subarray(o, o + len);
    return data.length ? { type, mime: sniffMime(mime, data), data } : null;
  }
  function vorbisComments(d, o, meta) {
    const c = {};
    o += 4 + u32le(d, o); // vendor
    const n = u32le(d, o);
    o += 4;
    for (let i = 0; i < n && o + 4 <= d.length; i++) {
      const l = u32le(d, o);
      o += 4;
      if (o + l > d.length) break;
      const s = D.utf8.decode(d.subarray(o, o + l));
      o += l;
      const eq = s.indexOf('=');
      if (eq > 0) (c[s.slice(0, eq).toUpperCase()] = c[s.slice(0, eq).toUpperCase()] || []).push(s.slice(eq + 1));
    }
    const all = (...ks) => {
      for (const k of ks) {
        const v = (c[k] || []).map((s) => s.trim()).filter(Boolean);
        if (v.length) return v;
      }
      return [];
    };
    const one = (...ks) => all(...ks)[0] || '';
    meta.title = one('TITLE') || meta.title;
    const ar = all('ARTIST');
    if (ar.length) meta.artists = ar;
    const list = all('ARTISTS');
    if (list.length) meta.artistList = list;
    meta.albumArtist = one('ALBUMARTIST', 'ALBUM ARTIST', 'ALBUM_ARTIST') || meta.albumArtist;
    meta.album = one('ALBUM') || meta.album;
    meta.year = yearOf(one('DATE', 'YEAR', 'ORIGINALDATE', 'ORIGINALYEAR')) || meta.year;
    setNum(meta, 'track', one('TRACKNUMBER', 'TRACK'), one('TRACKTOTAL', 'TOTALTRACKS'));
    setNum(meta, 'disc', one('DISCNUMBER', 'DISC'), one('DISCTOTAL', 'TOTALDISCS'));
    const g = all('GENRE').map(genreName).filter(Boolean);
    if (g.length) meta.genre = [...new Set(g)].join('; ');
    if (one('COMPILATION') === '1') meta.compilation = true;
    meta.lyrics = one('LYRICS', 'UNSYNCEDLYRICS', 'UNSYNCED LYRICS', 'UNSYNCED_LYRICS') || meta.lyrics;
    const rt = one('REPLAYGAIN_TRACK_GAIN');
    const ra = one('REPLAYGAIN_ALBUM_GAIN');
    if (rt) meta.rgTrack = gain(rt) ?? meta.rgTrack;
    if (ra) meta.rgAlbum = gain(ra) ?? meta.rgAlbum;
    for (const s of c.METADATA_BLOCK_PICTURE || []) {
      try {
        setPic(meta, flacPicture(b64bytes(s), 0));
      } catch {}
    }
    if (!meta.picture && c.COVERART) {
      try {
        const data = b64bytes(c.COVERART[0]);
        setPic(meta, { type: 3, mime: sniffMime((c.COVERARTMIME || [''])[0], data), data });
      } catch {}
    }
  }

  async function parseFLAC(r, off, meta) {
    meta.codec = 'FLAC';
    meta.lossless = true;
    let p = off + 4;
    for (let i = 0; i < 512 && p + 4 <= r.size; i++) {
      const h = await r.read(p, 4);
      const last = h[0] & 0x80;
      const type = h[0] & 0x7f;
      const len = u24be(h, 1);
      p += 4;
      if (type === 0) streamInfo(await r.read(p, len), meta);
      else if (type === 4) vorbisComments(await r.read(p, len), 0, meta);
      else if (type === 6) setPic(meta, flacPicture(await r.read(p, len), 0));
      p += len;
      if (last) break;
    }
    if (meta.duration) meta.bitrate = Math.round(((r.size - p) * 8) / meta.duration);
  }

  /* ---------- OGG ---------- */
  function concat(parts) {
    if (parts.length === 1) return parts[0];
    let n = 0;
    for (const x of parts) n += x.length;
    const out = new Uint8Array(n);
    let o = 0;
    for (const x of parts) {
      out.set(x, o);
      o += x.length;
    }
    return out;
  }

  async function parseOgg(r, meta, off = 0) {
    const packets = [];
    let cur = [];
    let serial = null;
    let p = off;
    let want = 2;
    for (let i = 0; i < 4000 && packets.length < want && p + 27 <= r.size; i++) {
      const h = await r.read(p, 27 + 255);
      if (ascii(h, 0, 4) !== 'OggS') break;
      const nseg = h[26];
      const segs = h.subarray(27, 27 + nseg);
      let len = 0;
      for (const s of segs) len += s;
      const body = await r.read(p + 27 + nseg, len);
      const sn = u32le(h, 14);
      if (serial === null) serial = sn;
      if (sn === serial) {
        let bo = 0;
        for (const s of segs) {
          cur.push(body.subarray(bo, bo + s));
          bo += s;
          if (s < 255) {
            packets.push(concat(cur));
            cur = [];
            // FLAC-em-Ogg anuncia quantos pacotes de cabeçalho existem.
            if (packets.length === 1 && packets[0][0] === 0x7f && ascii(packets[0], 1, 4) === 'FLAC') want = Math.min(8, 1 + u16be(packets[0], 7));
          }
        }
      }
      p += 27 + nseg + len;
    }
    const id = packets[0];
    if (!id) return;
    let rate = 0;
    let preSkip = 0;
    if (ascii(id, 0, 8) === 'OpusHead') {
      meta.codec = 'Opus';
      meta.channels = id[9];
      preSkip = u16le(id, 10);
      rate = 48000;
      meta.sampleRate = u32le(id, 12) || 48000;
      if (packets[1] && ascii(packets[1], 0, 8) === 'OpusTags') vorbisComments(packets[1], 8, meta);
    } else if (id[0] === 1 && ascii(id, 1, 6) === 'vorbis') {
      meta.codec = 'Vorbis';
      meta.channels = id[11];
      rate = meta.sampleRate = u32le(id, 12);
      if (packets[1] && packets[1][0] === 3 && ascii(packets[1], 1, 6) === 'vorbis') vorbisComments(packets[1], 7, meta);
    } else if (id[0] === 0x7f && ascii(id, 1, 4) === 'FLAC') {
      meta.codec = 'FLAC';
      meta.lossless = true;
      streamInfo(id.subarray(17), meta);
      rate = meta.sampleRate;
      meta.duration = 0; // a duração real vem do último granule
      for (const pk of packets.slice(1)) {
        const t = pk[0] & 0x7f;
        if (t === 4) vorbisComments(pk, 4, meta);
        else if (t === 6) setPic(meta, flacPicture(pk, 4));
      }
    }
    if (!rate) return;
    const n = Math.min(r.size, 131072);
    const t = await r.read(r.size - n, n);
    for (let i = t.length - 27; i >= 0; i--) {
      if (t[i] !== 0x4f || t[i + 1] !== 0x67 || t[i + 2] !== 0x67 || t[i + 3] !== 0x53) continue;
      const lo = u32le(t, i + 6);
      const hi = u32le(t, i + 10);
      if ((lo === 0xffffffff && hi === 0xffffffff) || u32le(t, i + 14) !== serial) continue;
      meta.duration = Math.max(0, (hi * 4294967296 + lo - preSkip) / rate);
      break;
    }
    if (meta.duration) meta.bitrate = Math.round((r.size * 8) / meta.duration);
  }

  /* ---------- MP4 / M4A ---------- */
  const MP4_CONTAINERS = new Set(['trak', 'mdia', 'minf', 'stbl', 'udta', 'ilst']);

  function mp4Item(b, s, e, key, meta) {
    const datas = [];
    let name = '';
    for (let p = s; p + 8 <= e; ) {
      const size = u32be(b, p);
      if (size < 8 || p + size > e) break;
      const t = ascii(b, p + 4, 4);
      if (t === 'data' && size >= 16) datas.push({ type: u32be(b, p + 8) & 0xffffff, d: b.subarray(p + 16, p + size) });
      else if (t === 'name' && size >= 12) name = D.utf8.decode(b.subarray(p + 12, p + size));
      p += size;
    }
    if (!datas.length) return;
    const values = () => datas.map(({ type, d }) => (type === 2 ? D.be.decode(d) : D.utf8.decode(d)).replace(/\0+$/, '').trim()).filter(Boolean);
    const d0 = datas[0].d;
    const txt = () => (datas[0].type === 2 ? D.be.decode(d0) : D.utf8.decode(d0)).replace(/\0+$/, '').trim();
    switch (key) {
      case '\u00a9nam': meta.title = txt(); break;
      case '\u00a9ART': meta.artists = values(); break;
      case 'aART': meta.albumArtist = txt(); break;
      case '\u00a9alb': meta.album = txt(); break;
      case '\u00a9day': meta.year = yearOf(txt()); break;
      case '\u00a9gen': meta.genre = values().join('; '); break;
      case 'gnre': if (d0.length >= 2 && !meta.genre) meta.genre = GENRES[u16be(d0, 0) - 1] || ''; break;
      case 'trkn':
        if (d0.length >= 6) { meta.track = u16be(d0, 2); if (u16be(d0, 4)) meta.trackTotal = u16be(d0, 4); }
        break;
      case 'disk':
        if (d0.length >= 6) { meta.disc = u16be(d0, 2); if (u16be(d0, 4)) meta.discTotal = u16be(d0, 4); }
        break;
      case 'cpil': meta.compilation = d0[0] === 1; break;
      case '\u00a9lyr': meta.lyrics = txt(); break;
      case 'covr':
        for (const x of datas) if (x.d.length) { setPic(meta, { type: 3, mime: x.type === 14 ? 'image/png' : sniffMime('', x.d), data: x.d }); break; }
        break;
      case '----': {
        const n = name.toUpperCase();
        if (n === 'ARTISTS') meta.artistList = datas.map((x) => (x.type === 2 ? D.be.decode(x.d) : D.utf8.decode(x.d)).replace(/\0+$/, '').trim()).filter(Boolean);
        else if (n === 'REPLAYGAIN_TRACK_GAIN') meta.rgTrack = gain(txt()) ?? meta.rgTrack;
        else if (n === 'REPLAYGAIN_ALBUM_GAIN') meta.rgAlbum = gain(txt()) ?? meta.rgAlbum;
        break;
      }
    }
  }

  function mp4Boxes(b, start, end, meta, parent) {
    for (let p = start; p + 8 <= end; ) {
      let size = u32be(b, p);
      let hdr = 8;
      if (size === 1) { size = u64be(b, p + 8); hdr = 16; }
      else if (size === 0) size = end - p;
      if (size < hdr || p + size > end) break;
      const type = D.latin1.decode(b.subarray(p + 4, p + 8));
      const s = p + hdr;
      const e = p + size;
      if (parent === 'ilst') mp4Item(b, s, e, type, meta);
      else if (MP4_CONTAINERS.has(type)) mp4Boxes(b, s, e, meta, type);
      else if (type === 'meta') mp4Boxes(b, ascii(b, s + 4, 4) === 'hdlr' ? s : s + 4, e, meta, type);
      else if (type === 'mvhd' || type === 'mdhd') {
        const v = b[s];
        const ts = v === 1 ? u32be(b, s + 20) : u32be(b, s + 12);
        const du = v === 1 ? u64be(b, s + 24) : u32be(b, s + 16);
        if (ts && du && !meta.duration) meta.duration = du / ts;
        if (type === 'mdhd') meta.scale = ts;
      } else if (type === 'stsd' && !meta.codec) {
        const E = s + 8;
        const fmt = ascii(b, E + 4, 4);
        meta.codec = { mp4a: 'AAC', alac: 'ALAC', fLaC: 'FLAC', Opus: 'Opus', '.mp3': 'MP3' }[fmt] || fmt.trim().toUpperCase();
        meta.lossless = fmt === 'alac' || fmt === 'fLaC';
        meta.channels = u16be(b, E + 24);
        meta.bitsPerSample = meta.lossless ? u16be(b, E + 26) : 0;
        meta.sampleRate = u16be(b, E + 32);
        // A taxa tem 16 bits aqui: 88,2 kHz ou mais não cabe, e vem zero ou o resto. O relógio da faixa (mdhd) traz a de verdade.
        if (meta.scale > 65535 && [0, meta.scale & 65535].includes(meta.sampleRate)) meta.sampleRate = meta.scale;
        // O ALAC diz o que tem no bloco dele: há programas que põem 16 bits na faixa seja qual for a música.
        if (fmt === 'alac' && ascii(b, E + 40, 4) === 'alac' && b[E + 53]) meta.bitsPerSample = b[E + 53];
      }
      p += size;
    }
  }

  async function parseMP4(r, meta, off = 0) {
    for (let p = off, i = 0; p + 8 <= r.size && i < 1000; i++) {
      const h = await r.read(p, 16);
      let size = u32be(h, 0);
      let hdr = 8;
      if (size === 1) { size = u64be(h, 8); hdr = 16; }
      else if (size === 0) size = r.size - p;
      if (size < hdr) break;
      if (ascii(h, 4, 4) === 'moov') {
        const moov = await r.read(p + hdr, Math.min(size - hdr, 64 * 1024 * 1024));
        mp4Boxes(moov, 0, moov.length, meta, 'moov');
        break;
      }
      p += size;
    }
    delete meta.scale;
    if (!meta.codec) meta.codec = 'AAC';
    if (meta.duration) meta.bitrate = Math.round((r.size * 8) / meta.duration);
  }

  /* ---------- WAV ---------- */
  const RIFF_INFO = { INAM: 'title', IART: 'artist', IPRD: 'album', ICRD: 'year', IGNR: 'genre', ITRK: 'track', IPRT: 'track' };

  async function parseWAV(r, meta, off = 0) {
    meta.codec = 'WAV';
    meta.lossless = true;
    let byteRate = 0;
    let dataSize = 0;
    for (let p = off + 12, i = 0; p + 8 <= r.size && i < 1000; i++) {
      const h = await r.read(p, 8);
      const id = ascii(h, 0, 4);
      const size = u32le(h, 4);
      const s = p + 8;
      if (id === 'fmt ') {
        const d = await r.read(s, Math.min(size, 64));
        if (u16le(d, 0) === 3) meta.codec = 'WAV float';
        meta.channels = u16le(d, 2);
        meta.sampleRate = u32le(d, 4);
        byteRate = u32le(d, 8);
        meta.bitsPerSample = u16le(d, 14);
      } else if (id === 'data') {
        dataSize = size === 0xffffffff || s + size > r.size ? r.size - s : size;
      } else if (id === 'LIST') {
        const d = await r.read(s, Math.min(size, 1 << 20));
        if (ascii(d, 0, 4) === 'INFO') {
          for (let q = 4; q + 8 <= d.length; ) {
            const k = RIFF_INFO[ascii(d, q, 4)];
            const n = u32le(d, q + 4);
            const v = utf8OrLatin1(d.subarray(q + 8, q + 8 + n)).replace(/\0+$/, '').trim();
            if (k && v) {
              if (k === 'artist') meta.artists = meta.artists.length ? meta.artists : [v];
              else if (k === 'year') meta.year = meta.year || yearOf(v);
              else if (k === 'track') meta.track = meta.track || parseInt(v, 10) || 0;
              else if (!meta[k]) meta[k] = v;
            }
            q += 8 + n + (n & 1);
          }
        }
      } else if (id === 'id3 ' || id === 'ID3 ') {
        parseID3v2(await r.read(s, size), meta);
      }
      p = s + size + (size & 1);
    }
    if (byteRate && dataSize) {
      meta.duration = dataSize / byteRate;
      meta.bitrate = byteRate * 8;
    }
  }

  /* ---------- entrada ---------- */
  const blank = () => ({
    title: '', artists: [], albumArtist: '', album: '', year: 0, track: 0, trackTotal: 0, disc: 0, discTotal: 0,
    genre: '', compilation: false, duration: 0, lyrics: '', picture: null, discPicture: null, codec: '', sampleRate: 0,
    bitsPerSample: 0, channels: 0, bitrate: 0, lossless: false, rgTrack: null, rgAlbum: null,
  });
  const empty = (v) => v == null || v === '' || v === 0 || v === false || (Array.isArray(v) && !v.length);

  async function parse(file) {
    const meta = blank();
    try {
      const r = reader(file);
      let off = 0;
      let b = await r.read(0, 262144);
      // O ID3 vem antes do áudio. Há arquivos com dois (um programa pôs o dele sem tirar o de antes) e com zeros a mais depois
      // dele: sem passar por tudo isso, o áudio não aparece, e a música fica com 0:00.
      const ids = [];
      while (ids.length < 4 && ascii(b, 0, 3) === 'ID3') {
        const size = 10 + syncsafe(b, 6) + (b[5] & 0x10 ? 10 : 0);
        ids.push(size <= b.length ? b.subarray(0, size) : await r.read(off, size));
        off += size;
        b = await r.read(off, 65536);
        for (let k = 0; k < 64 && b.length && !b[0] && ascii(b, 4, 4) !== 'ftyp'; k++) {
          const z = b.findIndex((x) => x);
          // O tamanho da primeira caixa de um M4A começa com zeros: o áudio começa neles, e não no primeiro byte que não é zero.
          let at = z;
          for (let d = 1; d <= 3 && z - d >= 0; d++) if (ascii(b, z - d + 4, 4) === 'ftyp') at = z - d;
          off += z < 0 ? b.length : at;
          b = await r.read(off, 65536);
        }
      }
      // Com mais de um, vale o primeiro, o último a ser escrito; dos outros vem só o que falta nele. Cada um é lido à parte:
      // lido por cima do outro, o que só se grava quando falta (o artista do álbum no TXXX, a foto do CD) vinha do antigo.
      for (const x of ids) {
        const m = blank();
        parseID3v2(x, m);
        for (const k of Object.keys(m)) if (empty(meta[k]) && !empty(m[k])) meta[k] = m[k];
      }
      // O áudio começa depois do ID3 (off): M4A, Ogg e WAV também podem vir com um na frente.
      if (ascii(b, 0, 4) === 'fLaC') await parseFLAC(r, off, meta);
      else if (ascii(b, 0, 4) === 'OggS') await parseOgg(r, meta, off);
      else if (ascii(b, 4, 4) === 'ftyp') await parseMP4(r, meta, off);
      else if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WAVE') await parseWAV(r, meta, off);
      else await parseMPEG(r, b.subarray(0, 65536), off, meta);
    } catch (e) {
      meta.error = String((e && e.message) || e);
    }
    // ARTISTS (gravado pelo MusicBrainz Picard, beets e outros) traz cada artista num valor:
    // vale mais que ARTIST, que costuma juntar todos num texto só ("A & B", "A feat. B").
    if (meta.artistList) {
      if (meta.artistList.length) meta.artists = meta.artistList;
      delete meta.artistList;
    }
    meta.artists = [...new Set(meta.artists.map((a) => a.trim()).filter(Boolean))];
    if (!isFinite(meta.duration) || meta.duration < 0) meta.duration = 0;
    return meta;
  }

  V.tags = { parse, genreName, GENRES };
})();
