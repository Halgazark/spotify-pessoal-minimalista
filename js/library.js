/* Vitrola · library.js
 * A biblioteca: importa arquivos, extrai capas e letras, monta os índices
 * (álbuns, artistas, gêneros, décadas), busca, curtidas, contagem de plays,
 * playlists e backup. Tudo local, nada sai do navegador.
 *
 * Três jeitos de guardar o áudio (campo track.src):
 *   'blob'    cópia do arquivo dentro do IndexedDB (funciona em qualquer navegador)
 *   'handle'  arquivo vinculado pela File System Access API (Chrome/Edge fora de iframes);
 *             o arquivo fica onde está e o app guarda só o endereço
 *   'session' arquivo só em memória; na próxima visita aparece indisponível até a pasta
 *             ser adicionada de novo (casado pelo mesmo caminho)
 *   'demo'    música de exemplo, sintetizada na hora por demo.js
 */
(() => {
  const V = window.V;
  const { u, store } = V;

  const AUDIO = /\.(mp3|flac|m4a|m4b|aac|mp4|ogg|oga|opus|wav|wave|webm|weba)$/i;
  const IMAGE = /\.(jpe?g|png|webp|gif)$/i;
  const LRC = /\.lrc$/i;
  const COVER_NAMES = ['cover', 'folder', 'front', 'album', 'capa', 'albumart', 'albumartsmall'];
  // Pastas que não dizem nada sobre álbum ou artista.
  const GENERIC = /^(m[uú]sicas?|music|my music|minhas m[uú]sicas|mp3s?|flacs?|downloads?|audio|[aá]udio|songs|biblioteca|library|itunes( media)?|media|m[ií]dia|albums|[aá]lbuns|artists|artistas|desktop|[aá]rea de trabalho|documentos|documents)$/i;
  const DISC_DIR = /^(?:cd|dis[ck]o?|volume|vol\.?)[\s._-]*(\d{1,2})$/i;
  const FEAT = /\s+(?:feat\.?|ft\.|featuring)\s+/i;
  const VARIOUS = 'Vários artistas';

  const L = {
    tracks: new Map(), // id → track (persistido)
    covers: new Map(), // id → { id, thumb, full, color }
    playlists: new Map(),
    roots: new Map(), // pastas vinculadas
    session: new Map(), // id → File, para músicas "só nesta sessão"
    albums: new Map(),
    artists: new Map(),
    genres: new Map(),
    decades: new Map(),
    albumOf: new Map(), // id da música → id do álbum
    text: new Map(), // id da música → texto normalizado para busca
    history: [], // [{ id, at, src: {type, id, name} }]
    importing: null,
    ver: 0,
  };

  /* ---------- textos de exibição ---------- */
  const artistName = (t) => (t.artists && t.artists.length ? t.artists.join(', ') : 'Artista desconhecido');
  const primary = (t) => (t.artists && t.artists[0] ? t.artists[0].split(FEAT)[0].trim() : '');
  const splitArtists = (t) => {
    const out = [];
    for (const a of t.artists || []) for (const p of a.split(FEAT)) if (p.trim()) out.push(p.trim());
    return [...new Set(out)];
  };
  // "FLAC · 24-bit/96 kHz" ou "MP3 · 320 kbps". O formatador é um só: criar um a cada chamada
  // (toLocaleString com opções) custava mais que todo o resto de L.rebuild junto.
  const KHZ = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  function quality(t) {
    if (!t || !t.codec) return '';
    const khz = t.sampleRate ? KHZ.format(t.sampleRate / 1000) + ' kHz' : '';
    if (t.lossless) return [t.codec, [t.bits ? t.bits + '-bit' : '', khz].filter(Boolean).join('/')].filter(Boolean).join(' · ');
    return [t.codec, t.bitrate ? Math.round(t.bitrate / 1000) + ' kbps' : ''].filter(Boolean).join(' · ');
  }

  /* ---------- caminho do arquivo como reserva para tags ausentes ---------- */
  // "Artista/Álbum (2003)/CD1/03 - Título.mp3" → { artistDir, album, year, disc, track, title }
  function fromPath(path) {
    const parts = String(path || '').split('/').filter(Boolean);
    const file = parts.pop() || '';
    const out = { title: '', fullTitle: '', track: 0, disc: 0, year: 0, album: '', artistDir: '', fileArtist: '' };
    let base = file.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
    let m;
    if (parts.length && (m = parts[parts.length - 1].match(DISC_DIR))) {
      out.disc = +m[1];
      parts.pop();
    }
    if ((m = base.match(/^(\d{1,2})[-.](\d{1,3})(?:\s*[-.)]\s*|\s+)(.+)$/)) && +m[1] > 0 && +m[1] <= 20) {
      out.disc = out.disc || +m[1];
      out.track = +m[2];
      base = m[3];
    } else if ((m = base.match(/^(\d{1,3})(?:\s*[-.)]\s*|\s+)(.+)$/))) {
      out.track = +m[1];
      base = m[2];
    }
    out.fullTitle = base.trim();
    const seg = base.split(/\s+[-–—]\s+/);
    if (seg.length >= 3 && /^\d{1,3}$/.test(seg[1])) {
      out.fileArtist = seg[0];
      out.track = out.track || +seg[1];
      base = seg.slice(2).join(' - ');
    } else if (seg.length === 2 && !out.track) {
      out.fileArtist = seg[0];
      base = seg[1];
    }
    out.title = base.trim() || out.fullTitle;
    const parent = parts[parts.length - 1];
    if (parent && !GENERIC.test(parent)) {
      let al = parent.trim();
      if ((m = al.match(/^(.*?)\s*[([](\d{4})[)\]]\s*$/)) && m[1]) {
        al = m[1];
        out.year = +m[2];
      } else if ((m = al.match(/^[([]?(\d{4})[)\]]?\s*[-–.]?\s+(.+)$/))) {
        out.year = +m[1];
        al = m[2];
      }
      if (out.year < 1900 || out.year > 2100) out.year = 0;
      const gp = parts[parts.length - 2];
      const s = al.split(/\s+[-–—]\s+/);
      if (s.length === 2 && (!gp || GENERIC.test(gp))) {
        out.artistDir = s[0].trim();
        al = s[1];
      } else if (gp && !GENERIC.test(gp)) out.artistDir = gp.trim();
      out.album = al.trim();
    }
    return out;
  }

  // Pasta do álbum, sem a subpasta de disco ("Álbum/CD2" → "álbum").
  function dirKey(path) {
    const parts = String(path || '').toLowerCase().split('/');
    parts.pop();
    if (parts.length && DISC_DIR.test(parts[parts.length - 1])) parts.pop();
    return parts.join('/');
  }

  /* ---------- letras ---------- */
  // LRC: "[01:02.50]verso" (várias marcas por linha e [offset:] aceitos).
  function parseLRC(text) {
    const lines = [];
    let offset = 0;
    for (const raw of String(text || '').split(/\r?\n/)) {
      const off = raw.match(/^\[offset:\s*([+-]?\d+)\]/i);
      if (off) offset = +off[1] / 1000;
      const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2}(?:[.,]\d{1,3})?)\]/g)];
      if (!stamps.length) continue;
      const words = raw.replace(/\[[^\]]*\]/g, '').trim();
      for (const s of stamps) lines.push({ t: +s[1] * 60 + parseFloat(s[2].replace(',', '.')), s: words });
    }
    if (lines.length < 3) return null;
    lines.sort((a, b) => a.t - b.t);
    lines.forEach((l) => (l.t = Math.max(0, l.t - offset)));
    return lines;
  }

  /* ---------- capas ---------- */
  const pendingCovers = new Map();
  const coverUrls = new Map();

  async function decodeImage(blob) {
    try {
      return await createImageBitmap(blob);
    } catch {
      const url = URL.createObjectURL(blob);
      try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return img;
      } catch {
        return null;
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  }
  function scaled(img, max) {
    const w = img.width || img.naturalWidth;
    const h = img.height || img.naturalHeight;
    const k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob((b) => res(b), 'image/jpeg', 0.86));
  }
  // Guarda a capa uma vez só (por hash dos bytes) em dois tamanhos + cor dominante.
  function coverFromBytes(data, mime) {
    if (!data || data.length < 64) return Promise.resolve(null);
    const id = 'c' + u.hashBytes(data);
    if (L.covers.has(id)) return Promise.resolve(id);
    if (pendingCovers.has(id)) return pendingCovers.get(id);
    const p = (async () => {
      const img = await decodeImage(new Blob([data], { type: mime || 'image/jpeg' }));
      if (!img) return null;
      const big = Math.max(img.width || img.naturalWidth, img.height || img.naturalHeight);
      const rec = { id, thumb: await scaled(img, 360), full: big > 480 ? await scaled(img, 960) : null, color: u.dominantColor(img) };
      if (img.close) img.close();
      if (!rec.thumb) return null;
      await store.put('covers', rec);
      L.covers.set(id, rec);
      return id;
    })()
      .catch(() => null)
      .finally(() => pendingCovers.delete(id));
    pendingCovers.set(id, p);
    return p;
  }
  function coverURL(id, full) {
    const c = id && L.covers.get(id);
    if (!c) return '';
    const big = full && c.full;
    const key = big ? id + ':f' : id;
    let url = coverUrls.get(key);
    if (!url) coverUrls.set(key, (url = URL.createObjectURL(big ? c.full : c.thumb)));
    return url;
  }
  const coverColor = (id) => (id && L.covers.get(id) && L.covers.get(id).color) || null;

  /* ---------- índices ---------- */
  /* Chave de álbum de cada música (Map id → chave).
   * 1. Mesmo título de álbum + mesma pasta (sem a subpasta de disco) = mesmo álbum, mesmo que
   *    só parte das faixas tenha "artista do álbum" marcado (caso comum em coleções reais).
   * 2. Dentro de uma pasta, só separa com sinal claro de discos diferentes: todas as faixas com
   *    artista do álbum e valores distintos, ou 2–3 artistas com 3+ faixas cada (pasta "plana"
   *    com dois "Greatest Hits", por exemplo). Coletânea marcada nunca é separada.
   * 3. Arquivos soltos (sem pasta): título + artista do álbum (ou artista principal).
   * Sem título de álbum: "Faixas avulsas" do artista principal. */
  function albumKeys(tracks) {
    const keys = new Map();
    const groups = new Map();
    for (const t of tracks) {
      if (!t.album) {
        keys.set(t.id, 'avulsas|' + u.norm(primary(t)));
        continue;
      }
      const dir = dirKey(t.path);
      const g = u.norm(t.album) + '|' + dir;
      if (!groups.has(g)) groups.set(g, { dir, list: [] });
      groups.get(g).list.push(t);
    }
    const eff = (t) => u.norm(t.albumArtist || primary(t));
    for (const [g, { dir, list }] of groups) {
      let sub = () => '';
      if (!dir) sub = (t) => (t.compilation ? '*' : eff(t));
      else if (!list.some((t) => t.compilation)) {
        const tagged = new Set(list.map((t) => u.norm(t.albumArtist || '')));
        if (!tagged.has('') && tagged.size > 1) sub = (t) => u.norm(t.albumArtist);
        else {
          const count = new Map();
          for (const t of list) count.set(eff(t), (count.get(eff(t)) || 0) + 1);
          if (count.size >= 2 && count.size <= 3 && [...count.values()].every((c) => c >= 3)) sub = eff;
        }
      }
      for (const t of list) keys.set(t.id, g + '|' + sub(t));
    }
    return keys;
  }
  const mostCommon = (arr) => {
    const m = new Map();
    let best = null;
    let n = 0;
    for (const x of arr) {
      if (!x) continue;
      const c = (m.get(x) || 0) + 1;
      m.set(x, c);
      if (c > n) (n = c), (best = x);
    }
    return [best, n];
  };
  const byDiscTrack = (a, b) => (a.disc || 1) - (b.disc || 1) || (a.track || 999) - (b.track || 999) || u.cmp(a.title, b.title);

  // Texto da busca de cada música. Os campos de texto de uma música nunca mudam no lugar (reler o
  // arquivo cria outro objeto), então o texto fica guardado junto ao objeto.
  const texts = new WeakMap();
  const textOf = (t) => {
    let s = texts.get(t);
    if (s === undefined) texts.set(t, (s = u.norm([t.title, artistName(t), t.album, t.albumArtist, t.genre, t.year || '', t.name].join(' '))));
    return s;
  };
  function rebuild() {
    const albums = new Map();
    const artists = new Map();
    const genres = new Map();
    const decades = new Map();
    L.albumOf.clear();
    L.text.clear();
    const artistEntry = (name) => {
      const key = u.norm(name);
      let a = artists.get(key);
      if (!a) artists.set(key, (a = { id: 'r' + u.hashId(key), key, name, albums: new Set(), appears: new Set(), tracks: [], plays: 0, names: [] }));
      a.names.push(name);
      return a;
    };
    const keys = albumKeys(L.tracks.values());
    for (const t of L.tracks.values()) {
      const key = keys.get(t.id);
      let a = albums.get(key);
      if (!a) albums.set(key, (a = { id: 'a' + u.hashId(key), key, items: [], title: t.album || 'Faixas avulsas', loose: !t.album }));
      a.items.push(t);
      L.text.set(t.id, textOf(t));
      for (const g of String(t.genre || '').split(/\s*;\s*/)) {
        if (!g) continue;
        const k = u.norm(g);
        let G = genres.get(k);
        if (!G) genres.set(k, (G = { id: k, names: [], tracks: [] }));
        G.names.push(g);
        G.tracks.push(t.id);
      }
      if (t.year >= 1900 && t.year <= 2100) {
        const d = Math.floor(t.year / 10) * 10;
        if (!decades.has(d)) decades.set(d, { id: d, name: `Anos ${String(d).slice(d < 2000 ? 2 : 0)}`, tracks: [] });
        decades.get(d).tracks.push(t.id);
      }
    }
    const byId = new Map();
    for (const a of albums.values()) {
      a.items.sort(byDiscTrack);
      a.tracks = a.items.map((t) => t.id);
      const [aa] = mostCommon(a.items.map((t) => t.albumArtist));
      const [pa, pn] = mostCommon(a.items.map(primary));
      a.artist = aa || (a.items.some((t) => t.compilation) || (a.items.length > 2 && pn / a.items.length < 0.5) ? VARIOUS : pa || 'Artista desconhecido');
      a.year = mostCommon(a.items.map((t) => t.year))[0] || 0;
      a.cover = mostCommon(a.items.map((t) => t.cover))[0] || null;
      // Com reduce, e não Math.max(...lista): acima de ~120 mil argumentos o espalhamento estoura a
      // pilha, e "Faixas avulsas" de quem não tem tag nenhuma pode passar disso.
      a.added = a.items.reduce((m, t) => Math.max(m, t.added || 0), 0);
      a.duration = a.items.reduce((s, t) => s + (t.duration || 0), 0);
      a.plays = a.items.reduce((s, t) => s + (t.plays || 0), 0);
      a.lastPlayed = a.items.reduce((m, t) => Math.max(m, t.lastPlayed || 0), 0);
      a.discs = new Set(a.items.map((t) => t.disc || 1)).size;
      const q = new Set(a.items.map(quality));
      a.quality = q.size === 1 ? [...q][0] : '';
      a.demo = a.items.every((t) => t.src === 'demo');
      for (const t of a.items) L.albumOf.set(t.id, a.id);
      if (a.artist !== VARIOUS && a.artist !== 'Artista desconhecido') artistEntry(a.artist).albums.add(a.id);
      delete a.items;
      byId.set(a.id, a);
    }
    for (const t of L.tracks.values()) {
      for (const name of splitArtists(t)) {
        const r = artistEntry(name);
        r.tracks.push(t.id);
        r.plays += t.plays || 0;
        const al = L.albumOf.get(t.id);
        if (!r.albums.has(al)) r.appears.add(al);
      }
    }
    for (const r of artists.values()) {
      r.name = mostCommon(r.names)[0] || r.name;
      delete r.names;
      for (const al of r.albums) r.appears.delete(al);
      r.albums = [...r.albums].sort((x, y) => (byId.get(y).year || 0) - (byId.get(x).year || 0));
      r.appears = [...r.appears];
      const first = byId.get(r.albums[0] || r.appears[0]);
      r.cover = first ? first.cover : null;
    }
    for (const g of genres.values()) g.name = mostCommon(g.names)[0];
    L.albums = byId;
    L.artists = new Map([...artists.values()].map((r) => [r.id, r]));
    L.genres = genres;
    L.decades = decades;
    L.ver++;
  }

  const emitLibrary = u.debounce(() => V.emit('library'), 60);
  function changed() {
    rebuild();
    emitLibrary();
  }

  /* ---------- ordenação ---------- */
  const SORTS = {
    artist: (a, b) => u.cmp(primary(a) || '~', primary(b) || '~') || (a.year || 0) - (b.year || 0) || u.cmp(a.album, b.album) || byDiscTrack(a, b),
    title: (a, b) => u.cmp(a.title, b.title) || u.cmp(primary(a), primary(b)),
    album: (a, b) => u.cmp(a.album || '~', b.album || '~') || byDiscTrack(a, b),
    added: (a, b) => (b.added || 0) - (a.added || 0) || byDiscTrack(a, b),
    plays: (a, b) => (b.plays || 0) - (a.plays || 0) || (b.lastPlayed || 0) - (a.lastPlayed || 0),
    duration: (a, b) => (a.duration || 0) - (b.duration || 0),
    liked: (a, b) => (b.liked || 0) - (a.liked || 0),
  };
  function sorted(ids, key) {
    const list = ids.map((id) => L.tracks.get(id)).filter(Boolean);
    return list.sort(SORTS[key] || SORTS.artist).map((t) => t.id);
  }

  /* ---------- disponibilidade e acesso ao áudio ---------- */
  const codecOk = new Map();
  const MIME = { MP3: 'audio/mpeg', FLAC: 'audio/flac', AAC: 'audio/mp4; codecs="mp4a.40.2"', ALAC: 'audio/mp4; codecs="alac"', Opus: 'audio/ogg; codecs="opus"', Vorbis: 'audio/ogg; codecs="vorbis"', WAV: 'audio/wav' };
  function playable(t) {
    if (!t.codec || !MIME[t.codec]) return true;
    if (!codecOk.has(t.codec)) {
      const a = document.createElement('audio');
      codecOk.set(t.codec, a.canPlayType(MIME[t.codec]) !== '' || (t.codec === 'Opus' && a.canPlayType('audio/webm; codecs="opus"') !== ''));
    }
    return codecOk.get(t.codec);
  }
  const available = (t) => !!t && (t.src !== 'session' || L.session.has(t.id));

  async function rootPermission(rootId, ask) {
    const r = L.roots.get(rootId);
    if (!r || !r.handle) return 'missing';
    try {
      let p = await r.handle.queryPermission({ mode: 'read' });
      if (p === 'prompt' && ask) p = await r.handle.requestPermission({ mode: 'read' });
      return p;
    } catch {
      return 'denied';
    }
  }
  async function needsPermission() {
    const out = [];
    for (const r of L.roots.values()) if ((await rootPermission(r.id, false)) !== 'granted') out.push(r);
    return out;
  }

  // Devolve o Blob do áudio. ask=true pode abrir o pedido de permissão (só dentro de um clique).
  async function getFile(t, ask) {
    if (t.src === 'demo') return V.demo.render(t);
    if (t.src === 'session') {
      const f = L.session.get(t.id);
      if (!f) throw Object.assign(new Error('indisponível'), { code: 'session' });
      return f;
    }
    const m = await store.get('media', t.id);
    if (!m) throw Object.assign(new Error('arquivo não encontrado'), { code: 'missing' });
    if (m.blob) return m.blob;
    if (m.handle) {
      const p = await rootPermission(t.rootId, ask);
      if (p !== 'granted') throw Object.assign(new Error('sem permissão'), { code: 'permission' });
      return m.handle.getFile();
    }
    throw Object.assign(new Error('arquivo não encontrado'), { code: 'missing' });
  }

  async function lyricsOf(t) {
    if (!t || !t.lyr) return null;
    try {
      const r = await store.get('lyrics', t.id);
      if (!r) return null;
      return { text: r.text, synced: parseLRC(r.text) };
    } catch {
      return null;
    }
  }

  /* ---------- importação ---------- */
  const trackId = (path, size, inDir) => 't' + u.hashId(inDir ? 'p:' + path.toLowerCase() : 'f:' + path.toLowerCase() + '|' + size);
  const dirOf = (p) => p.slice(0, Math.max(0, p.lastIndexOf('/')));
  const baseOf = (p) => p.slice(p.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '').toLowerCase();

  // Lista {path, file?, handle?} → separa áudio, imagens e .lrc por pasta.
  function classify(entries) {
    const audio = [];
    const images = new Map();
    const lrcs = new Map();
    for (const e of entries) {
      const name = e.path.slice(e.path.lastIndexOf('/') + 1);
      if (name.startsWith('.') || name.startsWith('._')) continue;
      if (AUDIO.test(name)) audio.push(e);
      else if (IMAGE.test(name)) {
        const d = dirOf(e.path);
        if (!images.has(d)) images.set(d, []);
        images.get(d).push(e);
      } else if (LRC.test(name)) lrcs.set(dirOf(e.path) + '/' + baseOf(e.path), e);
    }
    return { audio, images, lrcs };
  }
  const fileOf = async (e) => e.file || (await e.handle.getFile());

  function folderCoverEntry(list) {
    if (!list || !list.length) return null;
    const named = (n) => list.find((e) => baseOf(e.path) === n);
    for (const n of COVER_NAMES) {
      const hit = named(n);
      if (hit) return hit;
    }
    const loose = list.find((e) => /cover|front|capa|folder/i.test(baseOf(e.path)));
    return loose || (list.length === 1 ? list[0] : null);
  }

  async function totalSize(entries) {
    let n = 0;
    for (const e of entries) n += e.file ? e.file.size : 0;
    return n;
  }

  /* Importa uma lista de entradas.
   * opts.mode: 'copy' | 'link' | 'session'; opts.rootId para 'link'.
   * Emite 'import' com o progresso e devolve o resumo. */
  const running = new Set(); // importações em andamento (uma nova cancela a anterior)
  // Capas entregues a músicas que ainda estão sendo importadas (fora de L.tracks até o fim da
  // leitura). coverFromBytes devolve a capa que já existe quando a imagem é a mesma, então remover
  // um álbum enquanto entra outra cópia dele apagaria a capa que a cópia nova vai usar.
  const claimed = new Set();
  function importEntries(entries, opts = {}) {
    const p = runImport(entries, opts);
    running.add(p);
    const done = () => {
      running.delete(p);
      if (!running.size) claimed.clear();
    };
    p.then(done, done);
    return p;
  }
  // Cancela a importação em andamento e espera as músicas que já estavam sendo lidas terminarem.
  async function stopImports() {
    if (L.importing) L.importing.cancel = true;
    await Promise.allSettled([...running]);
  }
  async function runImport(entries, opts) {
    const { audio, images, lrcs } = classify(entries);
    const job = { total: audio.length, done: 0, added: 0, updated: 0, failed: 0, cancel: false, quota: false, mode: opts.mode || 'copy', rootId: opts.rootId || null };
    if (!audio.length) return job;
    if (L.importing) L.importing.cancel = true;
    L.importing = job;
    V.emit('import', job);
    if (job.mode === 'copy') store.persist();
    const hadDemo = [...L.tracks.values()].some((t) => t.src === 'demo');
    const dirCovers = new Map();
    const dirCover = (d) => {
      if (!dirCovers.has(d))
        dirCovers.set(
          d,
          (async () => {
            const e = folderCoverEntry(images.get(d));
            if (!e) return null;
            const f = await fileOf(e);
            return coverFromBytes(new Uint8Array(await f.arrayBuffer()), f.type);
          })().catch(() => null)
        );
      return dirCovers.get(d);
    };
    let batch = [];
    let built = 0;
    // Grava a cada lote, mas refaz os índices no máximo a cada 2 s (numa biblioteca grande, refazer
    // a cada 30 músicas tomava a maior parte do tempo da importação). No fim, sempre.
    const flush = async (last) => {
      // Só as que continuam na biblioteca: uma música removida enquanto esperava o lote (ela já
      // aparece na tela) voltaria ao banco sem áudio e reapareceria quebrada ao recarregar.
      const b = batch.filter((t) => L.tracks.get(t.id) === t);
      batch = [];
      if (b.length) await store.putMany('tracks', b).catch(() => {});
      if (last || Date.now() - built >= 2000) {
        built = Date.now();
        changed();
      }
    };
    const queue = audio.slice();
    const now = Date.now();

    async function one(e) {
      const file = await fileOf(e);
      if (!file.size) throw new Error('arquivo vazio ou ilegível');
      const inDir = e.path.includes('/');
      const id = trackId(e.path, file.size, inDir);
      const old = L.tracks.get(id);
      const same = old && old.mtime === file.lastModified && old.size === file.size && old.src !== 'demo';
      let t = old;
      if (!same) {
        const meta = await V.tags.parse(file);
        const pi = fromPath(e.path);
        const tagArtist = meta.artists[0] || '';
        const known = tagArtist || pi.artistDir;
        let title = meta.title;
        if (!title) title = pi.fileArtist && known && u.norm(pi.fileArtist) !== u.norm(known) ? pi.fullTitle : pi.title;
        let cover = null;
        if (meta.picture) cover = await coverFromBytes(meta.picture.data, meta.picture.mime);
        if (!cover) cover = await dirCover(dirOf(e.path));
        if (cover) claimed.add(cover);
        let lyr = 0;
        let lyrics = meta.lyrics;
        const side = lrcs.get(dirOf(e.path) + '/' + baseOf(e.path));
        if (side) {
          try {
            const txt = await (await fileOf(side)).text();
            if (parseLRC(txt) || !lyrics) lyrics = txt;
          } catch {}
        }
        if (lyrics && lyrics.trim()) {
          lyr = parseLRC(lyrics) ? 2 : 1;
          await store.put('lyrics', { id, text: lyrics }).catch(() => (lyr = 0));
        }
        t = {
          id,
          path: e.path,
          name: e.path.slice(e.path.lastIndexOf('/') + 1),
          size: file.size,
          mtime: file.lastModified,
          added: (old && old.added) || now,
          title: title || 'Sem título',
          artists: meta.artists.length ? meta.artists : [pi.artistDir || (pi.fileArtist && !pi.artistDir ? pi.fileArtist : '')].filter(Boolean),
          albumArtist: meta.albumArtist || '',
          album: meta.album || pi.album,
          year: meta.year || pi.year || 0,
          track: meta.track || pi.track || 0,
          trackTotal: meta.trackTotal || 0,
          disc: meta.disc || pi.disc || 0,
          discTotal: meta.discTotal || 0,
          genre: meta.genre || '',
          compilation: !!meta.compilation,
          duration: meta.duration || 0,
          codec: meta.codec || '',
          sampleRate: meta.sampleRate || 0,
          bits: meta.bitsPerSample || 0,
          channels: meta.channels || 0,
          bitrate: meta.bitrate || 0,
          lossless: !!meta.lossless,
          rgTrack: meta.rgTrack,
          rgAlbum: meta.rgAlbum,
          cover,
          lyr,
          plays: (old && old.plays) || 0,
          lastPlayed: (old && old.lastPlayed) || 0,
          liked: (old && old.liked) || 0,
        };
      }
      // A pasta foi desvinculada (ou a biblioteca limpa) durante a leitura: para sem pôr a música.
      if (job.mode === 'link' && !L.roots.has(opts.rootId)) {
        job.cancel = true;
        return;
      }
      // Onde o áudio fica guardado.
      let src = job.mode === 'link' ? 'handle' : job.mode === 'session' ? 'session' : 'blob';
      if (src === 'blob' && !(same && old.src === 'blob')) {
        try {
          await store.put('media', { id, blob: file });
        } catch (err) {
          job.quota = job.quota || /quota/i.test(String(err && err.name));
          src = 'session';
        }
      } else if (src === 'handle') await store.put('media', { id, handle: e.handle }).catch(() => {});
      if (src === 'session') L.session.set(id, file);
      if (same && old.src === 'blob' && src === 'session') src = 'blob';
      t.src = src;
      if (src === 'handle') t.rootId = opts.rootId;
      else delete t.rootId;
      L.tracks.set(id, t);
      batch.push(t);
      if (same) job.updated++;
      else job.added++;
    }

    const worker = async () => {
      while (queue.length && !job.cancel) {
        const e = queue.shift();
        try {
          await one(e);
        } catch (err) {
          job.failed++;
          console.warn('Vitrola: falha ao importar', e.path, err);
        }
        job.done++;
        if (batch.length >= 30) await flush();
        V.emit('import', job);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    await flush(true);
    if (hadDemo && job.added + job.updated > 0) await removeDemo();
    job.finished = true;
    if (L.importing === job) L.importing = null;
    V.emit('import', job);
    return job;
  }

  /* ---------- fontes de arquivos ---------- */
  async function walk(dir, prefix, out) {
    for await (const [name, h] of dir.entries()) {
      if (name.startsWith('.')) continue;
      const path = prefix + '/' + name;
      if (h.kind === 'directory') await walk(h, path, out);
      else if (AUDIO.test(name) || IMAGE.test(name) || LRC.test(name)) out.push({ path, handle: h });
    }
    return out;
  }

  // Só funciona na página principal (fora de iframes) em navegadores com File System Access.
  const inFrame = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();
  const canLink = () => !inFrame && typeof window.showDirectoryPicker === 'function';

  // Abre o seletor de pastas nativo e registra a pasta vinculada (modo 'link').
  async function pickRoot() {
    const dir = await window.showDirectoryPicker({ id: 'vitrola-musica', mode: 'read' });
    for (const r of L.roots.values()) if (r.handle && (await r.handle.isSameEntry(dir).catch(() => false))) return r;
    const root = { id: 'd' + u.hashId(dir.name + ':' + Date.now()), name: dir.name, handle: dir, added: Date.now() };
    await store.put('roots', root).catch(() => {});
    L.roots.set(root.id, root);
    return root;
  }
  async function scanRoot(root) {
    const entries = await walk(root.handle, root.handle.name, []);
    const job = await importEntries(entries, { mode: 'link', rootId: root.id });
    if (!job.cancel) {
      const seen = new Set();
      for (const e of entries) if (AUDIO.test(e.path)) seen.add(e.path.toLowerCase());
      const gone = [...L.tracks.values()].filter((t) => t.rootId === root.id && !seen.has(t.path.toLowerCase())).map((t) => t.id);
      if (gone.length) await removeTracks(gone);
      job.removed = gone.length;
    }
    return job;
  }
  async function unlinkRoot(id) {
    // A pasta sai primeiro e a leitura dela em andamento para (runImport confere L.roots): senão a
    // leitura continuava pondo músicas de uma pasta que não existe mais, que nunca tocariam.
    L.roots.delete(id);
    if (L.importing && L.importing.rootId === id) await stopImports();
    const ids = [...L.tracks.values()].filter((t) => t.rootId === id).map((t) => t.id);
    await removeTracks(ids);
    await store.del('roots', id).catch(() => {});
    changed();
  }

  // <input type=file> (com ou sem webkitdirectory) → entradas.
  const fromFileList = (files) => [...files].map((f) => ({ path: f.webkitRelativePath || f.name, file: f }));

  // Arquivos e pastas soltos na janela (DataTransfer).
  async function fromDrop(dt) {
    const items = [...(dt.items || [])].filter((i) => i.kind === 'file');
    const roots = items.map((i) => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null));
    if (!roots.some(Boolean)) return fromFileList(dt.files || []);
    const out = [];
    const readAll = (reader) =>
      new Promise((res) => {
        const acc = [];
        const next = () =>
          reader.readEntries((batch) => {
            if (!batch.length) return res(acc);
            acc.push(...batch);
            next();
          }, () => res(acc));
        next();
      });
    const visit = async (entry) => {
      if (!entry || entry.name.startsWith('.')) return;
      if (entry.isDirectory) for (const c of await readAll(entry.createReader())) await visit(c);
      else if (AUDIO.test(entry.name) || IMAGE.test(entry.name) || LRC.test(entry.name)) {
        const file = await new Promise((res) => entry.file(res, () => res(null)));
        if (file) out.push({ path: entry.fullPath.replace(/^\/+/, ''), file });
      }
    };
    for (const r of roots) await visit(r);
    return out;
  }

  /* ---------- edição ---------- */
  const saveTrack = (t) => store.put('tracks', t).catch(() => {});

  async function removeTracks(ids) {
    if (!ids.length) return;
    const covers = new Set();
    for (const id of ids) {
      const t = L.tracks.get(id);
      if (t && t.cover) covers.add(t.cover);
      L.tracks.delete(id);
      L.session.delete(id);
    }
    await store.delMany('tracks', ids).catch(() => {});
    await store.delMany('media', ids).catch(() => {});
    await store.delMany('lyrics', ids).catch(() => {});
    await gcCovers(covers);
    changed();
  }
  // Apaga as capas que nenhuma música usa. Com uma importação em andamento, a capa recém-gravada de
  // uma música que ainda está sendo lida não tem dona em L.tracks: aí só as capas das músicas
  // removidas (cand) podem sair, e nunca uma que a importação já entregou (claimed), senão ela
  // sumiria e a música ficaria sem capa.
  async function gcCovers(cand) {
    const used = new Set([...L.tracks.values()].map((t) => t.cover));
    for (const c of claimed) used.add(c);
    const pool = running.size && cand ? cand : L.covers.keys();
    const dead = [...pool].filter((id) => L.covers.has(id) && !used.has(id));
    for (const id of dead) {
      L.covers.delete(id);
      for (const k of [id, id + ':f']) {
        if (coverUrls.has(k)) URL.revokeObjectURL(coverUrls.get(k));
        coverUrls.delete(k);
      }
    }
    await store.delMany('covers', dead).catch(() => {});
  }
  async function removeDemo() {
    const ids = [...L.tracks.values()].filter((t) => t.src === 'demo').map((t) => t.id);
    await removeTracks(ids);
    await V.retro.forget(ids);
    await store.setKv('demoDone', true);
    return ids.length;
  }
  async function clearAll() {
    await stopImports(); // senão a importação continua e põe músicas de volta depois de limpar
    for (const s of ['tracks', 'media', 'covers', 'lyrics', 'playlists', 'roots']) await store.clear(s).catch(() => {});
    for (const url of coverUrls.values()) URL.revokeObjectURL(url);
    coverUrls.clear();
    L.tracks.clear();
    L.covers.clear();
    L.playlists.clear();
    L.roots.clear();
    L.session.clear();
    L.history = [];
    await store.setKv('history', []);
    await V.retro.clear();
    await store.setKv('demoDone', true);
    changed();
    V.emit('playlists');
  }
  // Apaga o histórico de escuta: diário da retrospectiva, tocadas recentemente e contagens de plays.
  async function clearListening() {
    L.history = [];
    await store.setKv('history', []);
    const touched = [];
    for (const t of L.tracks.values()) {
      if (!t.plays && !t.lastPlayed) continue;
      t.plays = 0;
      t.lastPlayed = 0;
      touched.push(t);
    }
    await store.putMany('tracks', touched).catch(() => {});
    await V.retro.clear();
    changed();
  }

  function toggleLike(id, on) {
    const t = L.tracks.get(id);
    if (!t) return false;
    t.liked = (on === undefined ? !t.liked : on) ? t.liked || Date.now() : 0;
    saveTrack(t);
    V.emit('like', id);
    return !!t.liked;
  }

  // Grava na hora: uma música conta no máximo a cada poucos segundos, e uma gravação adiada
  // se perdia ao fechar ou recarregar a página logo depois (o IndexedDB não termina na saída).
  const saveHistory = () => store.setKv('history', L.history.slice(0, 300));
  // Soma um play e devolve o momento gravado (o diário da retrospectiva usa o mesmo).
  function countPlay(id, src) {
    const t = L.tracks.get(id);
    if (!t) return 0;
    t.plays = (t.plays || 0) + 1;
    t.lastPlayed = Date.now();
    saveTrack(t);
    L.history.unshift({ id, at: t.lastPlayed, src: src || null });
    if (L.history.length > 300) L.history.length = 300;
    saveHistory();
    return t.lastPlayed;
  }

  /* ---------- playlists ---------- */
  const savePl = (p) => store.put('playlists', p).catch(() => {});
  function createPlaylist(name, ids = []) {
    const p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name || 'Nova playlist', ids: [...new Set(ids)], created: Date.now(), updated: Date.now() };
    L.playlists.set(p.id, p);
    savePl(p);
    V.emit('playlists');
    return p;
  }
  function addToPlaylist(pid, ids) {
    const p = L.playlists.get(pid);
    if (!p) return 0;
    const have = new Set(p.ids);
    const fresh = ids.filter((id) => !have.has(id));
    for (const id of fresh) p.ids.push(id); // sem push(...fresh): estoura a pilha com listas enormes
    p.updated = Date.now();
    savePl(p);
    V.emit('playlists');
    return fresh.length;
  }
  function removeFromPlaylist(pid, index) {
    const p = L.playlists.get(pid);
    if (!p) return;
    p.ids.splice(index, 1);
    p.updated = Date.now();
    savePl(p);
    V.emit('playlists');
  }
  function movePlaylistItem(pid, from, to) {
    const p = L.playlists.get(pid);
    if (!p || from === to || from < 0 || to < 0 || from >= p.ids.length || to >= p.ids.length) return;
    const [x] = p.ids.splice(from, 1);
    p.ids.splice(to, 0, x);
    p.updated = Date.now();
    savePl(p);
    V.emit('playlists');
  }
  function insertIntoPlaylist(pid, index, id) {
    const p = L.playlists.get(pid);
    if (!p) return;
    p.ids.splice(u.clamp(index, 0, p.ids.length), 0, id);
    p.updated = Date.now();
    savePl(p);
    V.emit('playlists');
  }
  function renamePlaylist(pid, name) {
    const p = L.playlists.get(pid);
    if (!p || !name) return;
    p.name = name;
    p.updated = Date.now();
    savePl(p);
    V.emit('playlists');
  }
  function deletePlaylist(pid) {
    L.playlists.delete(pid);
    store.del('playlists', pid).catch(() => {});
    V.emit('playlists');
  }
  // Ids presentes na biblioteca, na ordem da playlist (os ausentes ficam guardados).
  const playlistTracks = (p) => p.ids.filter((id) => L.tracks.has(id));
  const playlistCovers = (p) => {
    const out = [];
    for (const id of p.ids) {
      const t = L.tracks.get(id);
      if (t && t.cover && !out.includes(t.cover)) out.push(t.cover);
      if (out.length === 4) break;
    }
    return out;
  };

  /* ---------- busca ---------- */
  function search(q) {
    const toks = u.norm(q).split(/\s+/).filter(Boolean);
    if (!toks.length) return null;
    const all = toks.join(' ');
    const hit = (s) => toks.every((k) => s.includes(k));
    const score = (name) => {
      const n = u.norm(name);
      return n === all ? 4 : n.startsWith(all) ? 3 : n.includes(all) ? 2 : 1;
    };
    // A nota de cada resultado é calculada uma vez só, não a cada comparação da ordenação.
    const ranked = (list, name, tie) => list.map((x) => ({ x, s: score(name(x)) })).sort((a, b) => b.s - a.s || tie(a.x, b.x)).map((r) => r.x);
    const hits = [];
    for (const t of L.tracks.values()) if (hit(L.text.get(t.id) || '')) hits.push(t);
    const tracks = ranked(hits, (t) => t.title, (a, b) => (b.plays || 0) - (a.plays || 0) || u.cmp(a.title, b.title));
    const albums = ranked([...L.albums.values()].filter((a) => !a.loose && hit(u.norm(a.title + ' ' + a.artist))), (a) => a.title, (a, b) => u.cmp(a.title, b.title));
    const artists = ranked([...L.artists.values()].filter((r) => hit(u.norm(r.name))), (r) => r.name, (a, b) => b.tracks.length - a.tracks.length);
    const cands = [
      artists[0] && { type: 'artist', item: artists[0], s: score(artists[0].name) + 0.2 },
      albums[0] && { type: 'album', item: albums[0], s: score(albums[0].title) + 0.1 },
      tracks[0] && { type: 'track', item: tracks[0], s: score(tracks[0].title) },
    ].filter(Boolean);
    cands.sort((a, b) => b.s - a.s);
    return { q, tracks: tracks.map((t) => t.id), albums: albums.map((a) => a.id), artists: artists.map((r) => r.id), top: cands[0] || null };
  }

  /* ---------- seleções para a tela inicial ---------- */
  function recentSources(limit = 8) {
    const out = [];
    const seen = new Set();
    const exists = { album: L.albums, artist: L.artists, playlist: L.playlists, genre: L.genres, decade: L.decades };
    for (const h of L.history) {
      if (!L.tracks.has(h.id)) continue;
      const s = h.src;
      const src = s && (exists[s.type] || s.type === 'liked' || s.type === 'mix') ? s : { type: 'album', id: L.albumOf.get(h.id) };
      const key = src.type + ':' + src.id;
      if (src.id == null || seen.has(key)) continue;
      if (exists[src.type] && !exists[src.type].has(src.id)) continue;
      seen.add(key);
      out.push(src);
      if (out.length >= limit) break;
    }
    return out;
  }
  // Mix do dia: até 40 músicas sorteadas com a semente do dia, no máximo 3 por artista.
  function dailyMix() {
    const rnd = u.rng(u.daySeed());
    const pool = u.shuffle([...L.tracks.values()].filter(available), rnd);
    const per = new Map();
    const out = [];
    for (const t of pool) {
      const k = u.norm(primary(t));
      if ((per.get(k) || 0) >= 3) continue;
      per.set(k, (per.get(k) || 0) + 1);
      out.push(t.id);
      if (out.length >= 40) break;
    }
    return out;
  }
  // Redescubra: álbuns pouco ouvidos ultimamente, em ordem sorteada do dia.
  function rediscover(limit = 10) {
    const month = Date.now() - 30 * 864e5;
    const list = [...L.albums.values()].filter((a) => !a.loose && (a.lastPlayed || 0) < month);
    return u.shuffle(list, u.rng(u.daySeed() + 7)).slice(0, limit).map((a) => a.id);
  }

  /* ---------- backup (sem áudio) ---------- */
  // version 2 acrescenta "listens" (o diário da retrospectiva). A 1.0 lê o arquivo e ignora o campo.
  async function exportBackup() {
    return JSON.stringify(
      {
        app: 'vitrola',
        version: 2,
        exported: new Date().toISOString(),
        tracks: [...L.tracks.values()].map((t) => ({ id: t.id, path: t.path, size: t.size, title: t.title, artist: artistName(t), album: t.album, plays: t.plays || 0, lastPlayed: t.lastPlayed || 0, liked: t.liked || 0 })),
        playlists: [...L.playlists.values()],
        history: L.history.slice(0, 300),
        listens: await V.retro.exportData(),
      },
      null,
      1
    );
  }
  async function importBackup(text) {
    const data = JSON.parse(text);
    if (!data || data.app !== 'vitrola' || !Array.isArray(data.tracks)) throw new Error('Este arquivo não é um backup do Vitrola.');
    const byPath = new Map([...L.tracks.values()].map((t) => [t.path.toLowerCase() + '|' + t.size, t]));
    const map = new Map();
    let matched = 0;
    const touched = [];
    for (const b of data.tracks) {
      const t = L.tracks.get(b.id) || byPath.get(String(b.path || '').toLowerCase() + '|' + b.size);
      if (!t) continue;
      map.set(b.id, t.id);
      matched++;
      t.plays = Math.max(t.plays || 0, b.plays || 0);
      t.lastPlayed = Math.max(t.lastPlayed || 0, b.lastPlayed || 0);
      if (b.liked && !t.liked) t.liked = b.liked;
      touched.push(t);
    }
    await store.putMany('tracks', touched).catch(() => {});
    let lists = 0;
    for (const p of data.playlists || []) {
      if (!p || !p.id || !Array.isArray(p.ids)) continue;
      const q = { id: String(p.id), name: String(p.name || 'Playlist'), ids: p.ids.map((id) => map.get(id) || String(id)), created: +p.created || Date.now(), updated: Date.now() };
      L.playlists.set(q.id, q);
      await savePl(q);
      lists++;
    }
    // Diário da retrospectiva antes do histórico recente: na primeira leitura, o diário começa pelo
    // histórico daqui, e o do backup (que não tem o tempo ouvido) tomaria o lugar dos registros
    // exatos. Um backup da 1.0 não tem "listens": o histórico recente dele serve de começo.
    const listens = await V.retro.importData(Array.isArray(data.listens) ? data.listens : data.history, map);
    if (Array.isArray(data.history) && !L.history.length) {
      L.history = data.history
        .filter((h) => h && typeof h.id === 'string' && h.at > 0)
        .slice(0, 300)
        .map((h) => ({ id: map.get(h.id) || h.id, at: +h.at, src: h.src && typeof h.src === 'object' ? h.src : null }));
      saveHistory();
    }
    changed();
    V.emit('playlists');
    return { matched, total: data.tracks.length, lists, listens };
  }

  /* ---------- carga inicial ---------- */
  async function load() {
    const [tracks, covers, playlists, roots, history] = await Promise.all([
      store.all('tracks').catch(() => []),
      store.all('covers').catch(() => []),
      store.all('playlists').catch(() => []),
      store.all('roots').catch(() => []),
      store.kv('history', []),
    ]);
    for (const t of tracks) L.tracks.set(t.id, t);
    for (const c of covers) L.covers.set(c.id, c);
    for (const p of playlists) L.playlists.set(p.id, p);
    for (const r of roots) L.roots.set(r.id, r);
    L.history = Array.isArray(history) ? history : [];
    rebuild();
  }

  function stats() {
    let duration = 0;
    let bytes = 0;
    let unavailable = 0;
    for (const t of L.tracks.values()) {
      duration += t.duration || 0;
      if (t.src === 'blob') bytes += t.size || 0;
      if (!available(t)) unavailable++;
    }
    return { tracks: L.tracks.size, albums: [...L.albums.values()].filter((a) => !a.loose).length, artists: L.artists.size, duration, bytes, unavailable };
  }

  Object.assign(L, {
    VARIOUS, artistName, primary, splitArtists, quality, fromPath, parseLRC, coverFromBytes, coverURL, coverColor,
    rebuild, changed, sorted, playable, available, getFile, lyricsOf, rootPermission, needsPermission,
    importEntries, totalSize, canLink, pickRoot, scanRoot, unlinkRoot, fromFileList, fromDrop, classify,
    saveTrack, removeTracks, removeDemo, clearAll, clearListening, toggleLike, countPlay,
    createPlaylist, addToPlaylist, removeFromPlaylist, insertIntoPlaylist, movePlaylistItem, renamePlaylist, deletePlaylist, playlistTracks, playlistCovers,
    search, recentSources, dailyMix, rediscover, exportBackup, importBackup, load, stats, trackId,
  });
  V.lib = L;
})();
