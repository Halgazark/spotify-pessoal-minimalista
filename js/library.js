/* Trilha · library.js
 * A biblioteca: importa arquivos, extrai capas e letras, monta os índices
 * (álbuns, artistas, gêneros, décadas), busca, curtidas, contagem de plays,
 * playlists e backup. Tudo local: nada sai do navegador, a não ser os nomes que a busca opcional de
 * fotos e capas (artwork.js) manda ao Deezer, quando a pessoa liga.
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
  const VARIOUS = 'Vários artistas';
  // "Various Artists", "VA", "Vários artistas"... como artista do álbum quer dizer coletânea, não um
  // artista: o álbum mostra "Vários artistas" e ninguém ganha página com esse nome.
  const VARIOUS_TAG = /^(?:v\.?\s?a\.?|various(?:\s+artists?)?|varios(?:\s+artistas)?|diversos(?:\s+artistas)?|artistas\s+(?:variados|diversos)|multiple\s+artists)$/;
  const isVarious = (n) => VARIOUS_TAG.test(u.norm(n));

  const L = {
    tracks: new Map(), // id → track (persistido): uma de cada música, as que aparecem
    spare: new Map(), // id → track (persistido): outros arquivos de uma música que já aparece (repetidas.js), fora das telas
    twin: new Map(), // id de uma cópia (em spare) → id da música que aparece
    was: new Map(), // id de um arquivo que já saiu → id do outro, da mesma música, que ficou (kv "repetidas")
    homes: new Map(), // pares de pastas que são um álbum só, embora as cópias que mostravam isso já tenham saído (o mesmo kv)
    joined: new Map(), // id de um álbum que se juntou a outro → id desse outro (tudo o que se juntou nesta sessão)
    covers: new Map(), // id → { id, thumb, full, color }
    held: new Set(), // conjuntos de capas que a limpeza não leva: as de músicas que ainda vêm de outro aparelho (sync.js)
    playlists: new Map(),
    roots: new Map(), // pastas vinculadas
    session: new Map(), // id → File, para músicas "só nesta sessão"
    albums: new Map(),
    artists: new Map(),
    credits: new Map(), // id da música → artistas com a regra 4, só quando diferem de track.artists
    genres: new Map(),
    decades: new Map(),
    albumOf: new Map(), // id da música → id do álbum
    text: new Map(), // id da música → texto normalizado para busca
    history: [], // [{ id, at, src: {type, id, name} }]
    // Imagens escolhidas para artistas (r: chave do artista) e álbuns (a: id do álbum), da internet
    // ou de um arquivo da pessoa. Persistidas no kv como "arte:r:<chave>" e "arte:a:<id>".
    art: { r: new Map(), a: new Map() },
    web: new Map(), // id 'w…' → { s, b }: imagem da internet ainda sem cópia no aparelho, mostrada pelo endereço
    artAuto: false, // mostrar o que a busca automática achou (só com ela ligada)
    importing: null, // o resumo da importação em andamento (runImport)
    get queued() {
      return turns.filter((x) => !x.on && !x.job.cancel).length; // quantas esperam a vez
    },
    ver: 0,
    get late() {
      let n = 0; // quantas ainda vão ser conferidas (checkFiles)
      for (const m of [L.tracks, L.spare]) for (const t of m.values()) if (t.late && !shut.has(t.id)) n++;
      return n;
    },
  };

  /* ---------- artistas: o mesmo critério do Spotify ---------- */
  // No Spotify, cada artista de uma música (principal ou participação) é um nome à parte, com página
  // própria, e o nome fica inteiro do jeito que o artista usa: "Jorge & Mateus", "Earth, Wind & Fire".
  // Os arquivos guardam tudo num campo só ("A; B; C", "A feat. B"), então o app refaz a separação:
  //   1. separadores de lista: ";" (é como os baixadores gravam "A; B; C"), o separador nulo dos
  //      valores múltiplos e "/" (o ID3v2.3 separa assim), menos em nomes curtos como "AC/DC";
  //   2. participação no campo de artista: "A feat. B", "ft.", "featuring", "part.";
  //   3. participação no título: "Música (feat. B)" credita B (o título continua como veio);
  //   4. ",", "&", " e ", " and ", " x " e "+" só separam quando cada parte é um artista que aparece
  //      sozinho em outra música da biblioteca: "Jorge & Mateus" fica inteiro; "A, B" vira A e B se a
  //      biblioteca tem A e B. Nomes com vírgula dentro de uma lista também saem certos
  //      ("Tyler, The Creator, Kali Uchis" → Tyler, The Creator e Kali Uchis).
  // 1 a 3 valem ao criar a música (importação e carga) e ficam em track.artists; 4 depende da
  // biblioteca toda, é refeito em cada rebuild e fica em L.credits (veja artistsOf).
  const LIST = /\s*[;\uff1b\u0000]\s*/;
  const SLASH = /\s*\/\s*/;
  const FEAT = /\s+(?:feat\.?|ft\.|featuring|part\.)\s+/i;
  const FEAT_PAREN = /\s*[([]\s*(?:feat\.?|ft\.|featuring|part\.)\s+([^)\]]+)[)\]]/gi;
  const TITLE_FEAT = /[([]\s*(?:feat\.?|ft\.|featuring|part\.)\s+([^)\]]+)[)\]]|\s(?:feat\.|ft\.|featuring)\s+([^()[\]]+)$/gi;
  const NUMBER = /^\s*(?:\d+|[IVXLC]+)\s*$/; // "(Part. 2)" e "(Part. II)" não são artistas
  const JOIN = /(\s*,\s*|\s+(?:&|e|and|x|\+)\s+)/i;
  // "/" separa, menos quando todas as partes são curtas ("AC/DC").
  const slash = (s) => {
    const parts = s.split(SLASH).map((p) => p.trim()).filter(Boolean);
    return parts.length > 1 && parts.some((p) => p.length > 3) ? parts : [s];
  };
  // Regras 1 e 2: campo(s) de artista → nomes, sem vazios nem repetidos (maiúsculas e acentos não
  // contam para repetir: fica a primeira grafia).
  function splitNames(list) {
    const out = [];
    const seen = new Set();
    const add = (s) => {
      s = s.trim();
      const k = u.norm(s);
      if (k && !seen.has(k)) {
        seen.add(k);
        out.push(s);
      }
    };
    const take = (text) => {
      for (const piece of text.split(LIST)) {
        const guests = [];
        const main = piece.replace(FEAT_PAREN, (m, names) => (NUMBER.test(names) ? m : (guests.push(names), ' ')));
        for (const part of main.split(FEAT)) for (const n of slash(part)) add(n);
        for (const g of guests) take(g);
      }
    };
    for (const a of Array.isArray(list) ? list : [list]) if (a != null && a !== '') take(String(a));
    return out;
  }
  // Regra 3: participações escritas no título.
  function titleGuests(title) {
    const out = [];
    String(title || '').replace(TITLE_FEAT, (m, a, b) => {
      const names = a || b;
      if (names && !NUMBER.test(names)) out.push(names);
      return m;
    });
    return out;
  }
  // Artistas de uma música nova: o campo de artista e as participações do título.
  const creditsOf = (artists, title) => splitNames([...(Array.isArray(artists) ? artists : [artists]), ...titleGuests(title)]);

  // Regra 4. known: nomes que aparecem inteiros em alguma música ou artista do álbum (refeito em
  // cada rebuild); parts: cache nome → partes (ou null), valendo até o próximo rebuild.
  let known = new Set();
  const parts = new Map();
  function segment(name) {
    let r = parts.get(name);
    if (r !== undefined) return r;
    r = null;
    const bits = JOIN.test(name) ? name.split(JOIN) : [];
    // bits = [nome, separador, nome, ...]. Procura a divisão em menos partes, todas conhecidas
    // (o nome inteiro não conta: ele sempre é "conhecido", pela própria música).
    if (bits.length >= 3 && bits.length <= 31) {
      const n = (bits.length + 1) / 2;
      const piece = (i, j) => bits.slice(2 * i, 2 * j - 1).join('').trim();
      const best = new Array(n + 1).fill(Infinity);
      const from = new Array(n + 1).fill(-1);
      best[0] = 0;
      for (let j = 1; j <= n; j++) {
        for (let i = 0; i < j; i++) {
          if (best[i] + 1 >= best[j] || (i === 0 && j === n) || !known.has(u.norm(piece(i, j)))) continue;
          best[j] = best[i] + 1;
          from[j] = i;
        }
      }
      if (best[n] !== Infinity) {
        r = [];
        for (let j = n; j > 0; j = from[j]) r.unshift(piece(from[j], j));
      }
    }
    parts.set(name, r);
    return r;
  }
  // Nomes (já separados pelas regras 1 a 3) → nomes com a regra 4. Devolve a mesma lista quando
  // nada muda.
  function creditNames(names) {
    let out = null;
    for (let i = 0; i < names.length; i++) {
      const p = segment(names[i]);
      if (p) (out = out || names.slice(0, i)).push(...p);
      else if (out) out.push(names[i]);
    }
    return out ? uniq(out) : names;
  }
  const uniq = (names) => {
    const seen = new Set();
    return names.filter((n) => {
      const k = u.norm(n);
      return k && !seen.has(k) && seen.add(k);
    });
  };
  // Os artistas de uma música, como aparecem na tela e nos índices.
  const artistsOf = (t) => L.credits.get(t.id) || t.artists || [];

  /* ---------- textos de exibição ---------- */
  const UNKNOWN = 'Artista desconhecido';
  const artistName = (t) => {
    const a = artistsOf(t);
    return a.length ? a.join(', ') : UNKNOWN;
  };
  const primary = (t) => artistsOf(t)[0] || '';
  // Mantida para o diário da Retrospectiva e para quem já usava: os mesmos nomes de artistsOf.
  const splitArtists = (t) => artistsOf(t);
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
  // "Artista/Álbum (2003)/CD1/03 - Título.mp3" → { artistDir, album, year, disc, track, title }.
  // artists: os artistas das tags do próprio arquivo, pista para o lado do artista numa pasta
  // "X - Y". v1: as regras de antes da 1.3.1, para L.load saber quais músicas lidas antes mudam.
  const DASH = /\s+[-–—]\s+/;
  function fromPath(path, artists, v1) {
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
    const seg = base.split(DASH);
    let lead = ''; // "01 - Fulano - Título": Fulano é o artista se bater com a pasta ou com as tags
    if (seg.length >= 3 && /^\d{1,3}$/.test(seg[1])) {
      out.fileArtist = seg[0];
      out.track = out.track || +seg[1];
      base = seg.slice(2).join(' - ');
    } else if (seg.length === 2 && !out.track) {
      out.fileArtist = seg[0];
      base = seg[1];
    } else if (seg.length === 2 && !v1) lead = seg[0].trim();
    out.title = base.trim() || out.fullTitle;
    const same = (a, b) => !!a && !!b && u.norm(a) === u.norm(b);
    const tagged = (n) => !!artists && artists.some((a) => same(a, n));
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
      const s = al.split(DASH);
      let g = parts.length - 2;
      // "Álbum - Artista/Álbum - Artista/" (um .zip extraído numa pasta de mesmo nome) conta uma vez.
      if (s.length === 2 && !v1) while (g >= 0 && same(parts[g], parent)) g--;
      const gp = g >= 0 && !GENERIC.test(parts[g]) ? parts[g].trim() : '';
      // Qual lado de "X - Y" é o artista: o que está nas tags do arquivo, o do nome do arquivo ou o
      // da pasta de cima, nessa ordem ("Jade - Yelva/Yelva - Música.mp3" → Yelva, álbum Jade).
      let side = -1;
      if (s.length === 2 && !v1) {
        for (const is of [tagged, (n) => same(n, out.fileArtist || lead), (n) => same(n, gp)]) {
          const a = is(s[0]);
          if (a !== is(s[1])) {
            side = a ? 0 : 1;
            break;
          }
        }
      }
      if (side >= 0) {
        out.artistDir = s[side].trim();
        al = s[1 - side];
      } else if (s.length === 2 && !gp) {
        // Sem pista: "Artista - Álbum". Com uma pasta de artista acima, o nome inteiro é o álbum.
        out.artistDir = s[0].trim();
        al = s[1];
      } else if (gp) out.artistDir = gp;
      out.album = al.trim();
    }
    if (lead && (same(lead, out.artistDir) || tagged(lead))) {
      out.fileArtist = lead;
      out.title = seg[1].trim() || out.fullTitle;
    }
    return out;
  }
  // Título pelo nome do arquivo, para quem não tem a tag: "Fulano - Título" perde o "Fulano - "
  // quando Fulano é o artista (o primeiro das tags ou o da pasta) ou quando não há outro artista.
  const fileTitle = (pi, artists) => {
    const known = (artists && artists[0]) || pi.artistDir;
    return (pi.fileArtist && known && u.norm(pi.fileArtist) !== u.norm(known) ? pi.fullTitle : pi.title) || '';
  };

  // Pasta do álbum, sem a subpasta de disco ("Álbum/CD2" → "álbum").
  function dirKey(path) {
    const parts = String(path || '').toLowerCase().split('/');
    parts.pop();
    if (parts.length && DISC_DIR.test(parts[parts.length - 1])) parts.pop();
    return parts.join('/');
  }

  /* ---------- letras ---------- */
  // LRC: "[01:02.50]verso" (várias marcas por linha e [offset:] aceitos). As marcas de cada palavra (<01:02.80>) saem, e
  // as linhas do mesmo instante (o verso e a tradução dele) viram um verso só.
  function parseLRC(text) {
    const lines = [];
    let offset = 0;
    for (const raw of String(text || '').split(/\r\n?|\n/)) {
      const off = raw.match(/^\[offset:\s*([+-]?\d+)\]/i);
      if (off) offset = +off[1] / 1000;
      const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{1,2})(?:[.,:](\d{1,3}))?\]/g)];
      if (!stamps.length) continue;
      const words = raw.replace(/\[[^\]]*\]|<\d{1,3}:\d{1,2}(?:[.,:]\d{1,3})?>/g, '').replace(/\s+/g, ' ').trim();
      for (const s of stamps) lines.push({ t: +s[1] * 60 + parseFloat(`${s[2]}.${s[3] || 0}`), s: words });
    }
    lines.sort((a, b) => a.t - b.t);
    const out = [];
    for (const l of lines) {
      const last = out[out.length - 1];
      if (!last || last.t !== l.t) out.push(l);
      else if (l.s && l.s !== last.s) last.s = last.s ? `${last.s}\n${l.s}` : l.s;
    }
    if (out.length < 3) return null;
    out.forEach((l) => (l.t = Math.max(0, l.t - offset)));
    return out;
  }
  // Um LRC que não serve para acompanhar (poucas marcas, ou todas iguais) aparece como texto, sem as marcas.
  const LRC_MARKS = /\[(?:ar|ti|al|au|by|re|ve|la|tool|length|offset):[^\]\n]*\]|[[<]\d{1,3}:\d{1,2}(?:[.,:]\d{1,3})?[\]>]/gi;
  const bareLRC = (text) => (/\[\d{1,3}:\d{1,2}(?:[.,:]\d{1,3})?\]/.test(text) ? text.replace(LRC_MARKS, '').trim() : text);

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
  // Ids de capa: 'c…' é uma imagem guardada no store covers; 'w…' é uma imagem da internet que ainda
  // não tem cópia no aparelho, mostrada pelo endereço (veja "imagens escolhidas", abaixo).
  function coverURL(id, full) {
    if (id && id[0] === 'w') {
      const w = L.web.get(id);
      return w ? (full ? w.b : w.s) : '';
    }
    const c = id && L.covers.get(id);
    if (!c) return '';
    const big = full && c.full;
    const key = big ? id + ':f' : id;
    let url = coverUrls.get(key);
    if (!url) coverUrls.set(key, (url = URL.createObjectURL(big ? c.full : c.thumb)));
    return url;
  }
  // As capas que saíram ainda estão na tela até ela se refazer (durante uma importação, só quando a pessoa para
  // de mexer): com o endereço solto na hora, a que não tivesse carregado apareceria em branco ao rolar.
  const dropUrls = (urls) => void setTimeout(() => urls.forEach((url) => URL.revokeObjectURL(url)), 60000);
  // Imagem da internet sem cópia não tem cor: a tela usa um tom tirado do nome.
  const coverColor = (id) => {
    const c = id && id[0] !== 'w' && L.covers.get(id);
    return (c && c.color) || null;
  };

  /* ---------- imagens escolhidas: foto de artista e capa de álbum ---------- */
  // Vêm de duas fontes: a busca na internet (artwork.js) ou um arquivo de imagem da pessoa.
  // Cada escolha fica no kv ("arte:r:<chave do artista>", "arte:a:<id do álbum>") com um destes valores:
  //   { s, b, by, src: 'deezer', ref, name, how, at, cover? }  imagem da internet: endereços de 500 e
  //       1000 px e, depois que artwork.js baixa a imagem, cover: a cópia guardada no store covers
  //       (keepArt). Com a cópia, a imagem aparece mesmo sem internet; até lá, aparece pelo endereço,
  //       e sem internet a tela volta para a capa dos arquivos. Guardar a cópia foi pedido do dono do
  //       app, para usar offline (a FAQ de desenvolvedores do Deezer diz que as imagens não podem ser
  //       guardadas; veja docs/ARQUITETURA.md);
  //   { cover: 'c…', by: 'manual', src: 'arquivo', at }       imagem escolhida do computador, guardada
  //       no store covers como as capas dos arquivos;
  //   { off: 1, by: 'manual', at }  a pessoa voltou ao padrão: a busca automática não mexe mais;
  //   { none: 1, by: 'auto', at }   a busca automática não achou; tenta de novo depois de 30 dias.
  // by: 'manual' foi escolhido pela pessoa e vale mais que tudo; 'auto' veio da busca automática e só
  // preenche o que falta (álbum sem capa nos arquivos, artista sem foto).
  const ART_KV = 'arte:';
  const WEB_IMG = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.dzcdn\.net\/images\/(?:artist|cover)\/[0-9a-f]{32}\/[\w.-]+\.(?:jpe?g|png|webp)$/i;
  const webOk = (s) => typeof s === 'string' && s.length < 300 && WEB_IMG.test(s);
  // Confere e limpa um valor que veio do banco ou de um backup (pode ter sido editado à mão).
  function cleanArt(v) {
    if (!v || typeof v !== 'object') return null;
    const at = Number.isFinite(+v.at) && +v.at > 0 ? +v.at : Date.now();
    if (v.off) return { off: 1, by: 'manual', at };
    if (v.none) return { none: 1, by: 'auto', at };
    const cover = typeof v.cover === 'string' && /^c[0-9a-z]+$/i.test(v.cover) ? v.cover : null;
    const s = webOk(v.s) ? v.s : webOk(v.b) ? v.b : null;
    if (!s) return cover ? { cover, by: 'manual', src: 'arquivo', at } : null;
    const out = { s, b: webOk(v.b) ? v.b : s, by: v.by === 'manual' ? 'manual' : 'auto', src: 'deezer', at };
    if (Number.isSafeInteger(+v.ref) && +v.ref > 0) out.ref = +v.ref;
    if (typeof v.name === 'string' && v.name) out.name = v.name.slice(0, 200);
    if (typeof v.how === 'string' && v.how) out.how = v.how.slice(0, 16);
    if (cover) out.cover = cover;
    return out;
  }
  // Id de capa da escolha, ou null quando ela não tem imagem (ou a imagem do arquivo sumiu). Imagem da
  // internet: a cópia guardada, se houver; senão o endereço (id 'w…').
  function artCover(e) {
    if (!e || e.off || e.none) return null;
    if (e.cover && L.covers.has(e.cover)) return e.cover;
    if (!e.s) return null;
    const id = 'w' + u.hashId(e.s);
    if (!L.web.has(id)) L.web.set(id, { s: e.s, b: e.b || e.s });
    return id;
  }
  // A imagem da internet já tem cópia guardada no aparelho?
  const artSaved = (e) => !!(e && e.s && e.cover && L.covers.has(e.cover));
  // Põe as escolhas sobre o que veio dos arquivos. Álbum: a capa escolhida pela pessoa, senão a dos
  // arquivos, senão a achada na internet. Artista: a foto, senão a capa do álbum mais recente dele.
  // Barato (passa só por álbuns e artistas): roda no fim de rebuild() e a cada escolha.
  // O que a busca automática achou só aparece com ela ligada (L.artAuto, ligado por artwork.js).
  const artOn = (e) => (e && (e.by === 'manual' || L.artAuto) ? e : null);
  function applyArt() {
    L.web.clear(); // refeito abaixo: assim não sobra endereço de escolha antiga
    for (const a of L.albums.values()) {
      const e = a.loose ? null : artOn(L.art.a.get(a.id));
      const w = artCover(e);
      a.coverSet = !!(w && e.by === 'manual');
      a.cover = a.coverSet ? w : a.cover0 || w || null;
    }
    for (const r of L.artists.values()) {
      const w = artCover(artOn(L.art.r.get(r.key)));
      const first = L.albums.get(r.first);
      r.photo = !!w;
      r.cover = w || (first ? first.cover : null);
      // Reserva para quando a imagem da internet não carrega (sem conexão): a capa do álbum, se ela
      // não vier também da internet; senão a dos arquivos.
      r.cover0 = !first ? null : first.cover && first.cover[0] !== 'w' ? first.cover : first.cover0;
    }
  }
  // A capa de uma música: a escolhida pela pessoa para o álbum vale para todas as faixas; senão a do
  // arquivo; senão a do álbum (que pode ter vindo da internet).
  function coverOf(t) {
    if (!t) return null;
    const a = L.albums.get(L.albumOf.get(t.id));
    return a && a.coverSet ? a.cover : t.cover || (a ? a.cover : null);
  }
  const emitArt = u.debounce(() => V.emit('art'), 120);
  // kind: 'r' (artista, pela chave) ou 'a' (álbum, pelo id). v: um dos valores acima, ou null para
  // apagar a escolha.
  async function setArt(kind, key, v) {
    const m = L.art[kind];
    if (!m || !key) return;
    const old = m.get(key);
    v = v ? cleanArt(v) : null;
    if (v) m.set(key, v);
    else m.delete(key);
    V.emit('art-set', { kind, key, v, old });
    applyArt();
    L.ver++;
    emitArt();
    const k = ART_KV + kind + ':' + key;
    await (v ? store.put('kv', { k, v }) : store.del('kv', k)).catch(() => {});
    if (old && old.cover && (!v || v.cover !== old.cover)) await gcCovers([old.cover]);
  }
  // Guarda a cópia de uma imagem da internet (artwork.js baixa os bytes) e liga à escolha, se ela ainda
  // for a mesma (s, o endereço); senão a cópia fica sem dona e sai. Devolve o id da capa, ou null.
  async function keepArt(kind, key, s, data, mime) {
    const id = await L.coverFromBytes(data, mime); // L.: os testes trocam
    if (!id) return null;
    const cur = L.art[kind] && L.art[kind].get(key);
    if (!cur || cur.s !== s) {
      await gcCovers([id]);
      return null;
    }
    await setArt(kind, key, { ...cur, cover: id });
    return id;
  }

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
    // Vale o primeiro nome do artista do álbum: baixadores que repetem ali os artistas de cada
    // faixa ("A; B", "A; C") não podem partir o álbum em vários.
    const aa = (t) => {
      const n = albumNames(t.albumArtist)[0] || '';
      return isVarious(n) ? '*' : u.norm(n);
    };
    const eff = (t) => aa(t) || u.norm(primary(t));
    for (const [g, { dir, list }] of groups) {
      let sub = () => '';
      if (!dir) sub = (t) => (t.compilation ? '*' : eff(t));
      else if (!list.some((t) => t.compilation)) {
        const tagged = new Set(list.map(aa));
        if (!tagged.has('') && tagged.size > 1) sub = aa;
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
  // Artista do álbum pelas tags: os nomes que todas as faixas marcadas têm em comum ("A; B" em
  // todas → A e B). Baixadores que repetem ali os artistas de cada faixa ("A; B", "A; C") ficam
  // com "A". Sem nome em comum (uma faixa com tag errada), vale o valor mais frequente.
  function albumArtists(items) {
    const vals = new Set();
    for (const t of items) if (t.albumArtist) vals.add(t.albumArtist);
    const lists = [...vals].map(albumNames).filter((l) => l.length);
    if (lists.length < 2) return lists[0] || [];
    const has = (l, n) => l.some((m) => u.norm(m) === u.norm(n));
    const common = lists[0].filter((n) => lists.every((l) => has(l, n)));
    return common.length ? common : albumNames(mostCommon(items.map((t) => t.albumArtist))[0]);
  }
  // Nomes de um "artista do álbum", com as 4 regras (cache válido até o próximo rebuild).
  const albumCache = new Map();
  function albumNames(s) {
    if (!s) return [];
    let r = albumCache.get(s);
    if (r === undefined) albumCache.set(s, (r = creditNames(splitNames(s))));
    return r;
  }

  // Texto da busca de cada música. Os campos de texto de uma música nunca mudam no lugar (reler o
  // arquivo cria outro objeto), então o texto fica guardado junto ao objeto.
  const texts = new WeakMap();
  const textOf = (t) => {
    let s = texts.get(t);
    if (s === undefined) texts.set(t, (s = u.norm([t.title, (t.artists || []).join(', '), t.album, t.albumArtist, t.genre, t.year || '', t.name].join(' '))));
    return s;
  };
  function rebuild() {
    for (const id of L.spare.keys()) if (L.tracks.has(id)) L.spare.delete(id); // cada arquivo está de um lado só
    const all = [...L.tracks.values(), ...L.spare.values()];
    // Regra 4 dos artistas: quem aparece inteiro em alguma música ou artista do álbum.
    known = new Set();
    parts.clear();
    albumCache.clear();
    L.credits.clear();
    const aaSeen = new Set();
    for (const t of all) {
      for (const n of t.artists || []) known.add(u.norm(n));
      if (t.albumArtist && !aaSeen.has(t.albumArtist)) {
        aaSeen.add(t.albumArtist);
        for (const n of splitNames(t.albumArtist)) known.add(u.norm(n));
      }
    }
    // Nomes compostos de outros nomes conhecidos saem: "(feat. Birel & Hamiro)" no título de uma
    // música põe "Birel & Hamiro" na lista dela, e com ele "Masoro, Birel & Hamiro" viraria
    // Masoro e "Birel & Hamiro" (a divisão em menos partes), em vez de Masoro, Birel e Hamiro.
    // Uma passada basta: as partes de um composto também se dividem em nomes que ficam.
    const compound = [];
    for (const k of known) if (JOIN.test(k) && segment(k)) compound.push(k);
    if (compound.length) {
      for (const k of compound) known.delete(k);
      parts.clear();
    }
    for (const t of all) {
      const c = creditNames(t.artists || []);
      if (c !== t.artists) L.credits.set(t.id, c);
    }
    const news = fold(all);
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
    const keys = albumKeys(all);
    unite(keys);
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
        if (G.tracks[G.tracks.length - 1] === t.id) continue;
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
      // a.artist: o texto exibido; a.artists: os nomes, cada um com página de artista.
      const tagged = albumArtists(a.items);
      const vaTag = tagged.length > 0 && tagged.every(isVarious);
      if (tagged.length && !vaTag) {
        a.artist = tagged.join(', ');
        a.artists = tagged;
      } else {
        const [pa, pn] = mostCommon(a.items.map(primary));
        const various = vaTag || a.items.some((t) => t.compilation) || (a.items.length > 2 && pn / a.items.length < 0.5);
        a.artist = various ? VARIOUS : pa || UNKNOWN;
        a.artists = various || !pa ? [] : [pa];
      }
      // Um "artista do álbum" escrito "Vários artistas" ou "Artista desconhecido" não vira página.
      a.artists = a.artists.filter((n) => !isVarious(n) && n !== UNKNOWN);
      a.year = mostCommon(a.items.map((t) => t.year))[0] || 0;
      // cover0: a capa dos arquivos; a.cover sai de applyArt() (com as imagens escolhidas).
      a.cover0 = a.cover = mostCommon(a.items.map((t) => t.cover))[0] || null;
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
      for (const n of a.artists) artistEntry(n).albums.add(a.id);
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
      r.first = first ? first.id : null; // a capa dele faz as vezes de foto (applyArt)
    }
    for (const g of genres.values()) g.name = mostCommon(g.names)[0];
    L.albums = byId;
    L.artists = new Map([...artists.values()].map((r) => [r.id, r]));
    L.genres = genres;
    L.decades = decades;
    applyArt();
    L.ver++;
    if (news.size) V.emit('gemeas', news); // o player troca a música sem parar o som
  }

  /* ---------- a mesma música em mais de um arquivo ---------- */
  // As regras estão em repetidas.js. Aqui, a cada rebuild: as cópias saem de L.tracks para L.spare, e tudo que a pessoa
  // tinha nelas (curtida, plays, lugar nas playlists) passa para a que aparece. O arquivo da cópia continua guardado.
  const NONE = new Set();
  let leaving = NONE; // arquivos que estão de saída (removeTracks): se a música tem outro, é o outro que aparece
  function fold(all) {
    const twin = V.repetidas.find(all, leaving);
    const news = new Map(); // cópia → a que aparece, só as que mudaram
    for (const [id, t] of L.spare) if (!twin.has(id)) L.spare.delete(id), L.tracks.set(id, t);
    for (const [id, to] of twin) {
      if (L.twin.get(id) !== to) news.set(id, to);
      const t = L.tracks.get(id);
      if (t) L.tracks.delete(id), L.spare.set(id, t);
    }
    L.twin = twin;
    if (news.size) pass(news);
    return news;
  }
  // O que era da cópia passa para a que aparece. A cópia fica zerada: repetir a conta não soma duas vezes.
  function pass(news) {
    const touched = new Set();
    for (const [id, to] of news) {
      const a = L.spare.get(id);
      const b = L.tracks.get(to);
      const has = (k) => !!(a[k] && touched.add(a).add(b));
      if (has('liked') || has('likedAt')) {
        // Curtida em um dos dois arquivos: continua curtida, mesmo que o outro tenha sido descurtido depois. Aí a data anda
        // um passo, para o outro aparelho, que só viu a descurtida, ficar igual a este.
        const [x, y] = [a, b].map((t) => t.likedAt || t.liked || 0);
        const undone = (a.liked && !b.liked && y >= x) || (b.liked && !a.liked && x >= y);
        b.likedAt = Math.max(x, y) + (undone ? 1 : 0);
        b.liked = b.liked || a.liked || 0;
      }
      if (has('plays')) b.plays = (b.plays || 0) + a.plays;
      if (has('lastPlayed')) b.lastPlayed = Math.max(b.lastPlayed || 0, a.lastPlayed);
      a.liked = a.likedAt = a.plays = a.lastPlayed = 0;
      if (a.added && a.added < b.added) (b.added = a.added), touched.add(b); // a música já era da biblioteca
      if (a.cover && !b.cover) (b.cover = a.cover), touched.add(b);
      passLyrics(a, b);
    }
    if (touched.size) store.putMany('tracks', [...touched]).catch(() => {});
    repoint(news);
  }
  // A letra da cópia vale quando foi a pessoa que escolheu, ou quando a que aparece não tem nenhuma tão completa.
  async function passLyrics(a, b) {
    const chosen = (t) => (t.lyrWeb && (t.lyrWeb.k === 'mine' || t.lyrWeb.k === 'off') ? t.lyrWeb.at : 0);
    if (!(chosen(a) > chosen(b) || (!chosen(b) && (a.lyr || 0) > (b.lyr || 0)))) return;
    try {
      const r = (await store.get('lyrics', a.id)) || (chosen(a) ? { text: '' } : null);
      if (!r || L.tracks.get(b.id) !== b) return;
      await store.put('lyrics', { ...r, id: b.id });
      if (L.tracks.get(b.id) !== b) return;
      b.lyr = a.lyr || 0;
      if (a.lyrWeb) b.lyrWeb = a.lyrWeb;
      else delete b.lyrWeb;
      await saveTrack(b);
    } catch {}
  }
  // Playlists e histórico passam a apontar para a que ficou. Não é uma mudança da pessoa: a data da playlist continua, e o
  // outro aparelho faz a mesma conta por lá.
  function repoint(news) {
    for (const p of L.playlists.values()) {
      if (!p.ids.some((id) => news.has(id))) continue;
      const have = new Set(p.ids);
      const ids = [];
      for (const id of p.ids) {
        const to = news.get(id);
        if (!to) ids.push(id);
        else if (!have.has(to)) have.add(to), ids.push(to);
      }
      p.ids = ids;
      savePl(p);
    }
    let moved = false;
    for (const h of L.history) if (news.has(h.id)) (h.id = news.get(h.id)), (moved = true);
    if (moved) saveHistory();
  }
  // As pastas que já foram um álbum só (homes): as chaves delas, se as duas ainda têm músicas e um artista em comum.
  function together(keys) {
    const out = [];
    if (!L.homes.size) return out;
    const used = new Map(); // o álbum numa pasta → chave → artistas
    for (const pair of L.homes.values()) for (const h of pair) used.set(h, new Map());
    for (const t of L.tracks.values()) {
      const m = t.album && used.get(V.repetidas.home(t));
      if (!m) continue;
      const k = keys.get(t.id);
      if (!m.has(k)) m.set(k, new Set());
      for (const n of artistsOf(t)) m.get(k).add(u.norm(n));
    }
    for (const [a, b] of L.homes.values())
      for (const [k, x] of used.get(a)) for (const [j, y] of used.get(b)) if ([...x].some((n) => y.has(n))) out.push([k, j]);
    return out;
  }
  // Um álbum só, mesmo com as cópias em pastas diferentes: vale a chave da pasta com mais músicas à vista, com a capa que
  // a pessoa tinha escolhido em qualquer uma delas.
  function unite(keys) {
    if (!L.twin.size && !L.homes.size) return;
    const up = new Map();
    const root = (k) => {
      while (up.has(k)) k = up.get(k);
      return k;
    };
    const join = (a, b) => {
      [a, b] = [root(a), root(b)];
      if (a !== b) up.set(a, b);
    };
    for (const [id, to] of L.twin) if (L.tracks.get(to).album) join(keys.get(id), keys.get(to));
    for (const [a, b] of together(keys)) join(a, b);
    if (!up.size) return;
    const n = new Map();
    for (const id of L.tracks.keys()) n.set(keys.get(id), (n.get(keys.get(id)) || 0) + 1);
    const best = new Map(); // raiz → a chave que vale
    for (const k of new Set([...up.keys(), ...up.values()])) {
      const r = root(k);
      const b = best.get(r);
      const d = b === undefined ? 1 : (n.get(k) || 0) - (n.get(b) || 0);
      if (d > 0 || (d === 0 && k < b)) best.set(r, k);
    }
    for (const [id, k] of keys) if (best.has(root(k))) keys.set(id, best.get(root(k)));
    const now = new Map();
    for (const k of new Set([...up.keys(), ...up.values()])) {
      const [from, to] = [k, best.get(root(k))].map((x) => 'a' + u.hashId(x));
      if (from === to) continue;
      now.set(from, to);
      L.joined.set(from, to);
      const e = L.art.a.get(from);
      const cur = L.art.a.get(to);
      if (!e || e.none || (cur && !(e.by === 'manual' && cur.by !== 'manual'))) continue;
      L.art.a.set(to, e);
      store.put('kv', { k: ART_KV + 'a:' + to, v: e }).catch(() => {});
    }
    let moved = false;
    for (const h of L.history) {
      const to = h.src && h.src.type === 'album' && now.get(h.src.id);
      if (to) (h.src = { ...h.src, id: to }), (moved = true);
    }
    if (moved) saveHistory();
  }
  // Um álbum pelo id, mesmo que ele tenha se juntado a outro (uma página aberta, um endereço guardado, o que está tocando).
  function album(id) {
    for (let x = id, n = 0; x && n < 30; n++) {
      if (L.albums.has(x)) return L.albums.get(x);
      x = L.joined.get(x);
    }
  }
  // O arquivo com este id, apareça ele ou não.
  const any = (id) => L.tracks.get(id) || L.spare.get(id);
  // O id da música que aparece, dado o de qualquer arquivo dela, até de um que já saiu. Se ela não está aqui, o último id
  // que teve: é com ele que ela ainda pode chegar de outro aparelho.
  function shown(id) {
    let x = id;
    for (let n = 0; n < 200 && !L.tracks.has(x); n++) {
      const to = L.twin.get(x) || L.was.get(x);
      if (!to) break;
      x = to;
    }
    return x;
  }
  const find = (id) => L.tracks.get(shown(id));
  // Música que aparece → ids das cópias dela.
  function copies() {
    const out = new Map();
    for (const [id, to] of L.twin) out.has(to) ? out.get(to).push(id) : out.set(to, [id]);
    return out;
  }
  // Os outros arquivos da mesma música.
  const twinsOf = (id, all = copies()) => {
    const to = L.twin.get(id) || id;
    return [to, ...(all.get(to) || [])].filter((x) => x !== id);
  };
  // Estes ids (de arquivos que não estão aqui) são destas músicas: { id → id daqui }. Vale para o que ainda chegar com
  // eles: um recado do outro aparelho, o diário, um backup.
  const WAS_MAX = 20000;
  function alias(news) {
    // No fim, porque os mais antigos saem primeiro. O id de destino é o atual: se um dia ele levou a outro, não leva mais.
    for (const [id, to] of news) L.was.delete(id), L.was.set(id, to), L.was.delete(to);
    for (const [m, max] of [[L.was, WAS_MAX], [L.homes, 2000]]) for (const k of m.keys()) m.size > max && m.delete(k);
    store.setKv('repetidas', { f: [...L.was], a: [...L.homes.values()] });
  }
  // Arquivos que saem de vez, de músicas que continuam com outro. Devolve quantos saíram.
  async function dropCopies(ids) {
    const gone = ids.filter((id) => L.spare.has(id) && L.tracks.has(L.twin.get(id)));
    if (!gone.length) return 0;
    V.emit('removed', gone.map((id) => L.spare.get(id))); // sync.js olha L.twin para saber que a música continua
    for (const id of gone) {
      const pair = [L.spare.get(id), L.tracks.get(L.twin.get(id))].map(V.repetidas.home);
      if (pair[0] && pair[1] && pair[0] !== pair[1]) L.homes.set(pair.join('\n'), pair);
    }
    alias(new Map(gone.map((id) => [id, L.twin.get(id)])));
    const covers = new Set();
    for (const id of gone) {
      covers.add(L.spare.get(id).cover);
      L.spare.delete(id);
      L.twin.delete(id);
      L.session.delete(id);
    }
    L.ver++; // sync.js refaz a lista do que está aqui
    await erase(gone, covers);
    return gone.length;
  }
  // A pessoa disse que esta cópia é outra música (on), ou voltou atrás.
  function setApart(id, on) {
    const t = any(id);
    if (!t) return;
    if (on) t.solo = 1;
    else delete t.solo;
    saveTrack(t);
    changed();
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
    if (!t.codec || !MIME[t.codec] || typeof document === 'undefined') return true; // sem página: os testes de Node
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
      if (p === 'prompt' && ask) {
        p = await r.handle.requestPermission({ mode: 'read' });
        if (p === 'granted') checkSoon();
      }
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
  // Se não der, o erro tem code: 'session', 'missing' (o arquivo não está mais lá), 'permission' ou 'read' (está, e não abre).
  async function getFile(t, ask) {
    const no = (code, msg) => Object.assign(new Error(msg), { code });
    if (t.src === 'demo') return V.demo.render(t);
    if (t.src === 'session' || (t.src === 'handle' && L.session.has(t.id))) {
      const f = L.session.get(t.id);
      if (!f) throw no('session', 'indisponível');
      return f;
    }
    const m = await store.get('media', t.id);
    if (m && m.blob) return m.blob;
    if (!m || !m.handle) throw no('missing', 'arquivo não encontrado');
    const p = await rootPermission(t.rootId, ask);
    if (p === 'missing') throw no('missing', 'a pasta não está mais na biblioteca');
    if (p !== 'granted') throw no('permission', 'sem permissão');
    const f = await m.handle.getFile().catch((e) => {
      throw no(e.name === 'NotFoundError' ? 'missing' : e.name === 'NotAllowedError' ? 'permission' : 'read', e.message);
    });
    // Outra música tomou o endereço desta, e a pessoa preferiu não tirar as que sumiram: o arquivo de lá não é o dela.
    if ((f.size !== t.size || f.lastModified !== t.mtime) && [L.tracks, L.spare].some((m) => [...m.values()].some((x) => x !== t && x.rootId === t.rootId && x.path === t.path && x.size === f.size && x.mtime === f.lastModified)))
      throw no('missing', 'outra música está no lugar desta');
    return f;
  }
  // A pasta conectada ainda está lá, com alguma coisa dentro? (Um HD desligado, uma pasta que mudou de lugar.)
  async function rootOpens(rootId) {
    const r = L.roots.get(rootId);
    try {
      return !!r && !!r.handle && !(await r.handle.keys().next()).done;
    } catch {
      return false;
    }
  }

  // Letra de uma música. No banco: { id, text, own }, e own é o texto que veio no arquivo, guardado quando outra
  // letra toma o lugar dele. Na música: lyr (0 sem letra, 1 só o texto, 2 com os tempos) e lyrWeb, o que a busca na
  // internet ou a pessoa decidiu (letras.js): { k, at, d, ref }, com d a duração que a música tinha na procura.
  const LYR_KINDS = ['auto', 'mine', 'own', 'off', 'none', 'inst'];
  const LYR_OURS = ['auto', 'mine', 'off']; // a letra guardada não é a do arquivo
  function cleanLyrWeb(w) {
    if (!w || typeof w !== 'object' || !LYR_KINDS.includes(w.k) || !(w.at > 0)) return null;
    const out = { k: w.k, at: +w.at };
    if (w.d > 0) out.d = Math.round(w.d);
    if (Number.isSafeInteger(w.ref) && w.ref > 0) out.ref = w.ref;
    return out;
  }
  const lyrOf = (text) => (!text ? 0 : parseLRC(text) ? 2 : 1);
  async function lyricsOf(t) {
    if (!t || !(t.lyr || t.lyrWeb)) return null;
    try {
      const r = await store.get('lyrics', t.id);
      if (!r) return null;
      const synced = parseLRC(r.text);
      return { text: synced ? r.text : bareLRC(String(r.text || '')), synced, own: r.own || '' };
    } catch {
      return null;
    }
  }
  // k: 'auto' e 'mine' trocam a letra por text; 'own' volta a do arquivo; 'off' tira; 'none' e 'inst' só anotam que
  // não há outra. Devolve false se não deu para gravar.
  async function setLyrics(id, k, text = '', ref = 0) {
    const t = L.tracks.get(id);
    if (!t) return false;
    const web = cleanLyrWeb({ k, at: Date.now(), d: t.duration, ref });
    if (k === 'none' || k === 'inst') {
      t.lyrWeb = t.lyrWeb && LYR_OURS.includes(t.lyrWeb.k) ? { ...web, k: t.lyrWeb.k, ref: t.lyrWeb.ref } : web;
      await saveTrack(t);
      return true;
    }
    // Enquanto o banco trabalha, a música pode sair da biblioteca: gravada depois disso, ela voltaria, sem o arquivo.
    const here = () => L.tracks.get(id) === t;
    let next = '';
    try {
      const r = await store.get('lyrics', id);
      if (!here()) return true;
      const own = !r ? '' : r.own || (t.lyrWeb && LYR_OURS.includes(t.lyrWeb.k) ? '' : r.text);
      next = k === 'own' ? own : k === 'off' ? '' : text;
      await store.put('lyrics', k !== 'own' && own ? { id, text: next, own } : { id, text: next });
    } catch {
      return false;
    }
    if (!here()) return true;
    t.lyr = lyrOf(next);
    t.lyrWeb = web;
    await saveTrack(t);
    return true;
  }
  // A letra que veio no arquivo t, lido agora (text pode ser vazio). Quando é uma releitura (old), continuam a que a
  // pessoa escolheu ou tirou e a que a busca achou, esta só se a música é a mesma e o arquivo não traz os tempos.
  async function fileLyrics(t, text, old, pending) {
    const put = (row) => pending ? (pending.lyric = row) : store.put('lyrics', row);
    const w = old && old.lyrWeb;
    const same = w && u.norm(old.title) === u.norm(t.title) && u.norm(old.artists[0]) === u.norm(t.artists[0]) && Math.abs((old.duration || 0) - t.duration) <= 3;
    try {
      if (w && (w.k === 'mine' || w.k === 'off' || (w.k === 'auto' && same && lyrOf(text) < 2))) {
        const r = (await store.get('lyrics', t.id)) || { text: '' };
        await put(text ? { id: t.id, text: r.text, own: text } : { id: t.id, text: r.text });
        t.lyr = lyrOf(r.text);
        t.lyrWeb = w;
        return;
      }
      if (text) await put({ id: t.id, text });
      else if (old && (old.lyr || w)) {
        if (pending) pending.lyric = null;
        else await store.del('lyrics', t.id);
      } // a da leitura anterior passaria por "a do arquivo"
      t.lyr = lyrOf(text);
      if (same && !LYR_OURS.includes(w.k)) t.lyrWeb = w; // já se sabe que a internet não tem, ou que a pessoa prefere a do arquivo
    } catch {} // sem lugar no disco: a música entra sem a letra
  }

  /* ---------- importação ---------- */
  const trackId = (path, size, inDir) => 't' + u.hashId(inDir ? 'p:' + path.toLowerCase() : 'f:' + path.toLowerCase() + '|' + size);
  // A chave antiga continua válida. Para comparar cópias em caminhos diferentes, leia todo o
  // conteúdo em blocos limitados, sem manter uma segunda cópia do arquivo inteiro em memória.
  async function fileKeyOf(file) {
    if (!globalThis.crypto?.subtle) return '';
    const block = 4 * 1024 * 1024;
    const hashes = new Uint8Array(32 * Math.ceil(file.size / block));
    for (let i = 0; i < file.size; i += block) {
      const bytes = await file.slice(i, i + block).arrayBuffer();
      hashes.set(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), 32 * (i / block));
    }
    const key = await crypto.subtle.digest('SHA-256', hashes);
    return Array.from(new Uint8Array(key), (v) => v.toString(16).padStart(2, '0')).join('');
  }
  /* A conferência depois da importação (2.8.6). O resumo do conteúdo (fileKeyOf) lê o arquivo inteiro: numa pasta grande, cem
   * vezes mais do que as etiquetas. A música entra sem ele, com t.late = 1 (fica no banco: fechar a Trilha no meio não perde
   * nada), e aqui, uma de cada vez, ganha t.signature e perde t.late. As que entraram antes da 2.5.2, sem resumo e sem late,
   * continuam como estão. Quem precisa do resumo é a sincronização, que só fala das conferidas (sync.js), e a restauração.
   * Emite 'checked' a cada 3 s e no fim ({ last: true }). */
  const ahead = new Set(); // ids que alguém espera (checkFirst): antes dos outros
  const shut = new Set(); // arquivos que não abriram agora (sem permissão, HD desligado): na próxima vez
  let checking = null;
  let step = null; // termina a cada arquivo conferido
  const isLate = (id) => !!any(id)?.late && !shut.has(id);
  const asleep = () => !!(V.copia && (V.copia.mute || V.copia.dormant)); // outra cópia da Trilha tem a vez
  async function check(t) {
    let key = '';
    try {
      key = await fileKeyOf(await getFile(t, false));
    } catch {}
    const now = any(t.id);
    // Enquanto lia, a música pode ter saído ou entrado de novo, com outro arquivo.
    if (!now?.late || now.size !== t.size || now.mtime !== t.mtime || asleep()) return false;
    if (!key) return void shut.add(t.id);
    now.signature = key;
    delete now.late;
    await saveTrack(now);
    return true;
  }
  const checkFiles = () => (checking ||= checkAll().finally(() => (checking = null)));
  async function checkAll() {
    let [n, said] = [0, Date.now()];
    let list = [];
    while (!asleep()) {
      let id = [...ahead].find(isLate);
      if (!id) {
        ahead.clear();
        if (L.importing) break; // recomeça quando ela terminar (runImport)
        while (list.length && !isLate(list[list.length - 1])) list.pop();
        if (!list.length) list = [L.tracks, L.spare].flatMap((m) => [...m.values()]).filter((t) => isLate(t.id)).map((t) => t.id).reverse();
        id = list.pop();
      }
      if (!id) break;
      let end;
      step = new Promise((ok) => (end = ok));
      if (await check(any(id))) n++;
      ahead.delete(id);
      end();
      if (n && Date.now() - said > 3000) (said = Date.now()), V.emit('checked', {});
    }
    if (n) V.emit('checked', { last: true });
  }
  // Estas primeiro, por até ms: quem vai falar delas com outro aparelho, ou restaurar um backup, precisa do resumo.
  async function checkFirst(ids, ms) {
    const end = Date.now() + ms;
    const left = () => ids.filter(isLate);
    for (let list; (list = left()).length && Date.now() < end && !asleep(); ) {
      for (const id of list) ahead.add(id);
      checkFiles();
      await Promise.race([step, u.sleep(Math.max(0, Math.min(1000, end - Date.now())))]);
    }
  }
  const checkLater = u.debounce(checkFiles, 1500);
  const checkSoon = () => (shut.clear(), checkLater()); // uma pasta foi lida, ou liberada: vale tentar de novo as que não abriram

  const dirOf = (p) => p.slice(0, Math.max(0, p.lastIndexOf('/')));
  const baseDir = (p) => dirOf(p).split('/').pop();
  const baseOf = (p) => p.slice(p.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '').toLowerCase();

  // Lista {path, file?, handle?} → separa áudio, imagens e .lrc por pasta.
  function classify(entries) {
    const audio = [];
    const images = new Map();
    const lrcs = new Map();
    for (const e of entries) {
      const name = e.path.slice(e.path.lastIndexOf('/') + 1);
      if (name.startsWith('.') || e.path.includes('/.')) continue; // arquivo oculto, ou dentro de uma pasta oculta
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
   * Uma por vez (2.8.5): a nova espera as de antes. Só não espera a mesma pasta, ou os mesmos arquivos, lidos de novo: a
   * leitura nova vale no lugar da antiga, que para. opts.now: passa na frente, e a que está em andamento espera por ela.
   * Emite 'import' com o progresso e devolve o resumo. */
  const running = new Set(); // importações em andamento, com as que esperam a vez
  const turns = []; // as mesmas, na ordem: { job, paths, on (começou), hold (dá a vez a esta), over (termina), wake, stock }
  const stop = (x) => {
    x.job.cancel = true;
    x.wake?.();
  };
  // Capas entregues a músicas que ainda estão sendo importadas (fora de L.tracks até o fim da
  // leitura). coverFromBytes devolve a capa que já existe quando a imagem é a mesma, então remover
  // um álbum enquanto entra outra cópia dele apagaria a capa que a cópia nova vai usar.
  const claimed = new Set();
  function importEntries(entries, opts = {}) {
    if (clearing) return clearing.then(() => importEntries(entries, opts));
    const p = runImport(entries, opts);
    running.add(p);
    const done = () => {
      running.delete(p);
      if (!running.size) claimed.clear();
    };
    p.then(done, done);
    return p;
  }
  // Cancela a importação em andamento e as que esperam a vez, e espera as músicas que já estavam sendo lidas terminarem.
  const cancelImports = () => turns.forEach(stop);
  async function stopImports() {
    cancelImports();
    await Promise.allSettled([...running]);
  }
  async function runImport(entries, opts) {
    const found = classify(entries);
    const { audio } = found;
    // same: arquivo que não entrou porque um idêntico já está aqui (id → id dele). twins: entraram, mas a música já estava
    // aqui em outro arquivo; better: e este é melhor. quota: faltou espaço para alguma. unsaved: quantas o navegador não
    // guardou por outro motivo, e só tocam até a Trilha fechar.
    const job = { total: audio.length, done: 0, added: 0, updated: 0, twins: 0, better: 0, same: new Map(), accepted: new Map(), failed: 0, cancel: false, quota: false, unsaved: 0, mode: opts.mode || 'copy', rootId: opts.rootId || null };
    if (!audio.length) return job;
    // Duas pastas de mesmo nome têm os mesmos endereços: o que diz se é a mesma lista são os arquivos.
    const mark = (e) => e.path + (e.file ? '|' + e.file.size + '|' + e.file.lastModified : '');
    const me = { job, paths: new Set(audio.map(mark)), on: false, hold: null, wake: null, stock: null };
    let end;
    me.over = new Promise((ok) => (end = ok));
    const again = (x) => (job.rootId || x.job.rootId ? x.job.rootId === job.rootId : [...x.paths].every((p) => me.paths.has(p)));
    const others = turns.filter((x) => !again(x));
    for (const x of turns) if (!others.includes(x)) stop(x);
    turns.push(me);
    try {
      if (opts.now) for (const x of others) x.hold = me;
      else if (others.length) {
        if (L.importing) V.emit('import', L.importing); // a tela conta mais uma na espera
        await Promise.race([Promise.all(others.map((x) => x.over)), new Promise((ok) => (me.wake = ok))]);
      }
      while (me.hold && !job.cancel) await me.hold.over;
      if (!job.cancel) await readFiles(me, found, opts);
    } finally {
      turns.splice(turns.indexOf(me), 1);
      for (const x of turns) if (x.hold === me) x.hold = null;
      job.finished = true;
      if (L.importing === job) L.importing = turns.filter((x) => x.on && !x.job.cancel).pop()?.job || null;
      end();
      V.emit('import', job);
      if (!L.importing && !L.queued) checkSoon();
    }
    return job;
  }
  async function readFiles(me, { audio, images, lrcs }, opts) {
    const { job } = me;
    me.on = true;
    L.importing = job;
    V.emit('import', job);
    if (job.mode !== 'session') store.persist();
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
      const b = batch.filter((t) => any(t.id) === t);
      batch = [];
      if (b.length)
        await store.putMany('tracks', b).catch((err) => {
          if (!store.isFull(err)) for (const t of b) if (fresh.has(t.id)) lost.add(t.id); // da falta de espaço, store.js avisa
        });
      if (last || Date.now() - built >= 2000) {
        built = Date.now();
        changed();
      }
    };
    const queue = audio.slice();
    const now = Date.now();
    const fresh = new Set(); // ids que entraram agora
    const lost = new Set(); // ids que o navegador não guardou (job.unsaved)
    const freed = new Set(); // pastas vinculadas com músicas que agora são cópias
    // As guardadas na Trilha, pelo tamanho do arquivo: uma que já está aqui não ocupa espaço de novo.
    const bySize = new Map();
    const stock = (t) => t.src === 'blob' && (bySize.has(t.size) ? bySize.get(t.size).push(t) : bySize.set(t.size, [t]));
    if (job.mode !== 'link') for (const m of [L.tracks, L.spare]) for (const t of m.values()) stock(t);
    if (job.mode !== 'link') me.stock = stock;
    async function twinOf(t, file) {
      for (const x of bySize.get(file.size) || []) {
        if (any(x.id) !== x || !V.repetidas.like(t, x)) continue;
        const kept = await getFile(x).catch(() => null);
        if (kept && (await V.repetidas.equal(file, kept)) && any(x.id) === x) return x;
      }
      return null;
    }

    // Dois do mesmo tamanho na mesma leva podem ser o mesmo arquivo: o segundo espera o primeiro entrar.
    const lined = new Map();
    const paths = new Map();
    const origin = (path, root) => (root || '') + '/' + path;
    // Um endereço pode ter mais de uma música: a pasta "CD1" de um álbum e a de outro (2.8.8).
    const seat = (path, id) => (paths.has(path) ? paths.get(path).add(id) : paths.set(path, new Set([id])));
    for (const m of [L.tracks, L.spare]) for (const t of m.values())
      if (t.path?.includes('/')) seat(origin(t.path, t.rootId), t.id);
    // O que o arquivo diz da música, antes de ela ter uma ficha.
    async function saysOf(path, file) {
      const meta = await V.tags.parse(file);
      const names = splitNames(meta.artists);
      const pi = fromPath(path, names);
      const title = meta.title || fileTitle(pi, names) || 'Sem título';
      return { ...meta, path, size: file.size, title, artists: creditsOf(names.length ? names : pi.artistDir || pi.fileArtist, title),
        album: meta.album || pi.album, track: meta.track || pi.track || 0, disc: meta.disc || pi.disc || 0, duration: meta.duration || 0, src: '' };
    }
    async function one(e) {
      const file = await fileOf(e);
      if (!file.size) throw new Error('arquivo vazio ou ilegível');
      const pathKey = trackId(e.path, file.size, e.path.includes('/'));
      const mine = Promise.all([lined.get(file.size), lined.get(pathKey)]).then(() => take(e, file));
      const done = mine.catch(() => {});
      lined.set(file.size, done);
      lined.set(pathKey, done);
      await mine;
    }
    async function take(e, file) {
      const inDir = e.path.includes('/');
      const path = origin(e.path, opts.rootId);
      const base = trackId(e.path, file.size, inDir);
      let key = '';
      const keyOf = async () => (key ||= await fileKeyOf(file));
      const stat = (t) => t.mtime === file.lastModified && t.size === file.size;
      const linkedHere = (t) => t.rootId === opts.rootId && t.src === 'handle' && t.path === e.path;
      const seats = inDir ? [...(paths.get(path) || [])].filter(any) : [];
      // Ainda é a música t, corrigida ou noutra gravação? kept: o áudio dela, que só existe numa cópia.
      let says = null;
      const keptOf = (t) => (t.src === 'handle' ? null : getFile(t).catch(() => null));
      const goesOn = async (t, kept) => V.repetidas.follows(t, (says ||= await saysOf(e.path, file)), file, kept, job.mode === 'link');
      let id = seats[0] || base;
      if (seats.length > 1) {
        // Qual delas é este arquivo? A de uma pasta vinculada que não mudou, a de mesmo conteúdo, ou a que ele corrige.
        let one = seats.find((x) => linkedHere(any(x)) && stat(any(x)));
        if (!one && (await keyOf())) one = seats.find((x) => any(x)?.signature === key);
        for (const x of one ? [] : seats) {
          const t = any(x);
          if (t && !t.signature && t.src === 'blob' && t.size === file.size && (await V.repetidas.equal(file, await getFile(t).catch(() => null)))) one = x;
        }
        for (const x of seats) if (!one && any(x) && (await goesOn(any(x), await keptOf(any(x))))) one = x;
        id = one || id;
      }
      let old = any(id);
      const stillHere = () => !job.cancel && any(id) === old && (job.mode !== 'link' || L.roots.has(opts.rootId));
      // other: outra música, no mesmo endereço. O id dela vem do conteúdo.
      const separate = (other) => {
        id = 't' + u.hashId(path + '|' + (inDir && job.mode !== 'session' && !other ? '' : signature || (other ? file.size + '|' : '') + file.lastModified));
        old = any(id);
      };
      // O caminho de uma pasta vinculada pertence àquela raiz. Um avulso ou uma sessão
      // não pode assumir a ficha de outro arquivo só por coincidir o nome.
      const sameStat = old && stat(old);
      // Um arquivo novo é conferido depois (late): ler todos inteiros é o que mais demora numa pasta grande.
      const known = sameStat && linkedHere(old);
      const signature = !old ? '' : known ? old.signature : await keyOf();
      if (!stillHere()) return;
      if (old && old.src !== 'demo') {
        const persistent = old.src === 'blob' || old.src === 'handle';
        const linked = job.mode === 'link';
        // No Android, reler o vínculo antigo depois de copiar parte da pasta não
        // deve recriar vínculos para os arquivos que já são cópias locais.
        if (linked && !canLink() && old.src === 'blob' && old.path === e.path && old.size === file.size) {
          const equal = (signature && signature === old.signature) || await V.repetidas.equal(file, await getFile(old).catch(() => null));
          if (!stillHere()) return;
          if (equal) {
            job.accepted.set(e, id);
            job.updated++;
            return;
          }
        }
        if (linked && (old.rootId !== opts.rootId || old.path !== e.path)) separate();
        else if (!inDir || old.path !== e.path || (persistent && job.mode === 'session') || (!linked && old.src === 'handle')) {
          const kept = old.size === file.size && await getFile(old).catch(() => null);
          // Uma ainda por conferir, de uma pasta que agora não abre: valem o endereço, o tamanho e a data, como ao reler a pasta.
          const equal = (signature && old.signature === signature) ||
            (kept ? await V.repetidas.equal(file, kept) : !!old.late && sameStat && inDir && old.path === e.path);
          if (!stillHere()) return;
          if (equal && job.mode === 'session' && persistent) {
            if (old.src === 'handle') L.session.set(id, file);
            job.accepted.set(e, id);
            job.updated++;
            return;
          }
          if (equal && old.src === 'handle' && job.mode === 'copy' && canLink() && sameStat) {
            job.accepted.set(e, id);
            job.updated++;
            return;
          }
          if (!equal && (persistent || old.src !== 'session' || L.session.has(id))) separate();
        } else if (!known && !(signature && old.signature === signature)) {
          // O mesmo endereço, com outro conteúdo ou por conferir: a música de antes corrigida, ou outra (follows).
          const kept = await keptOf(old);
          const equal = kept ? await V.repetidas.equal(file, kept) : sameStat && !(signature && old.signature);
          const goes = equal || (await goesOn(old, kept));
          if (!stillHere()) return;
          if (!goes) separate(true);
        }
      }
      if (old && id !== base && (old.path !== e.path || (old.rootId || '') !== (opts.rootId || '') ||
          ((!inDir || job.mode === 'session') && (!signature || old.signature !== signature)))) {
        job.failed++;
        return;
      }
      const same = old && old.mtime === file.lastModified && old.size === file.size && old.src !== 'demo' &&
        (!signature || old.signature === signature);
      const dir = dirOf(e.path);
      const extras = lrcs.has(dir + '/' + baseOf(e.path)) || images.has(dir) || (DISC_DIR.test(baseDir(e.path)) && images.has(dirOf(dir)));
      const read = !same || extras;
      let t = old && { ...old };
      let lyrics;
      if (read) {
        const meta = await V.tags.parse(file);
        const tagArtists = splitNames(meta.artists);
        const pi = fromPath(e.path, tagArtists);
        const title = meta.title || fileTitle(pi, tagArtists);
        let cover = null;
        if (meta.picture) cover = await coverFromBytes(meta.picture.data, meta.picture.mime);
        if (!cover) cover = await dirCover(dirOf(e.path));
        if (!cover && DISC_DIR.test(baseDir(e.path))) cover = await dirCover(dirOf(dirOf(e.path))); // "Álbum/CD2": a do álbum
        if (cover) claimed.add(cover);
        lyrics = meta.lyrics;
        const side = lrcs.get(dirOf(e.path) + '/' + baseOf(e.path));
        if (side) {
          try {
            const txt = await u.readText(await fileOf(side));
            if (parseLRC(txt) || !lyrics) lyrics = txt;
          } catch {}
        }
        t = {
          id,
          path: e.path,
          name: e.path.slice(e.path.lastIndexOf('/') + 1),
          size: file.size,
          mtime: file.lastModified,
          added: (old && old.added) || now,
          title: title || 'Sem título',
          artists: creditsOf(tagArtists.length ? tagArtists : pi.artistDir || pi.fileArtist, title || 'Sem título'),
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
          discPicture: !!meta.discPicture,
          lyr: 0,
          plays: (old && old.plays) || 0,
          lastPlayed: (old && old.lastPlayed) || 0,
          liked: (old && old.liked) || 0,
        };
        if (old && old.solo) t.solo = 1;
        if (old && old.likedAt) t.likedAt = old.likedAt;
        const twin = !old && job.mode !== 'link' && (await twinOf(t, file));
        if (!stillHere()) return;
        if (twin) {
          job.accepted.set(e, twin.id);
          if (job.mode === 'copy' && twin.from) {
            twin.own = 1;
            delete twin.old;
          }
          // O áudio é o mesmo, mas esta pasta pode ter a capa ou a letra que faltava.
          const to = find(twin.id) || twin;
          if (t.cover && !to.cover) to.cover = t.cover;
          if (lyrics && lyrics.trim() && !to.lyr) await fileLyrics(to, lyrics, to);
          batch.push(twin, to);
          job.same.set(id, twin.id);
          job.updated++;
          return;
        }
      }
      if (!stillHere()) return;
      const kept = job.mode === 'link' && !canLink() && old && old.src === 'blob';
      let src = kept ? 'blob' : job.mode === 'link' ? 'handle' : job.mode === 'session' ? 'session' : 'blob';
      if (signature) (t.signature = signature), delete t.late;
      else if (globalThis.crypto?.subtle && (!old || old.late)) t.late = 1;
      const prepared = () => {
        if (old && old.src !== 'demo') {
          for (const k of ['plays', 'lastPlayed', 'liked', 'likedAt', 'solo', 'from', 'own', 'as', 'old']) {
            if (k in old) t[k] = old[k];
            else delete t[k];
          }
        }
        if (job.mode === 'copy' && src === 'blob' && t.from) {
          t.own = 1;
          delete t.old;
        }
        t.src = src;
        if (src === 'handle') t.rootId = opts.rootId;
        else delete t.rootId;
        return t;
      };
      const ficha = { valid: stillHere, prepare: prepared };
      if (read) await fileLyrics(t, lyrics && lyrics.trim() ? lyrics : '', old, ficha);
      if (!stillHere()) return;
      const reuse = same && !read && old.src === src && src === 'blob';
      if (src !== 'session' && !reuse) {
        const media = src === 'blob' ? { id, blob: file } : { id, handle: e.handle };
        try {
          if ((await store.put('media', media, false, ficha)) === false) return;
        } catch (err) {
          const full = store.isFull(err);
          if (full) job.quota = true;
          if (src === 'handle' || (old && (old.src === 'blob' || old.src === 'handle'))) {
            job.failed++;
            return;
          }
          if (!full) lost.add(id);
          src = 'session';
        }
      }
      if (!stillHere()) return;
      if (src === 'session') {
        if (ficha.lyric) await store.put('lyrics', ficha.lyric).catch(() => {});
        else if (ficha.lyric === null) await store.del('lyrics', id).catch(() => {});
        if (!stillHere()) return;
        L.session.set(id, file);
      } else L.session.delete(id);
      if (src === 'blob' && old && old.rootId) freed.add(old.rootId);
      // Releia as edições feitas durante a espera pelo banco, inclusive uma descurtida.
      prepared();
      (L.spare.has(id) ? L.spare : L.tracks).set(id, t);
      if (inDir) seat(path, id);
      stays(id);
      job.accepted.set(e, id);
      if (old || src === 'session' || !store.persistent) batch.push(t);
      if (old && old.src !== 'demo') job.updated++; // já era da biblioteca, mesmo que o arquivo tenha mudado
      else {
        job.added++;
        fresh.add(id);
        for (const x of turns) x.stock?.(t);
      }
    }

    const worker = async () => {
      while (queue.length && !job.cancel) {
        if (me.hold) {
          await me.hold.over;
          continue;
        }
        const e = queue.shift();
        try {
          await one(e);
        } catch (err) {
          job.failed++;
          console.warn('Trilha: falha ao importar', e.path, err);
        }
        job.done++;
        if (batch.length >= 30) await flush();
        V.emit('import', job);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    // No Android, a pasta que ficou sem nenhuma música vinculada só serviria para pedir a permissão a cada abertura.
    if (!canLink())
      for (const id of freed) {
        if ([L.tracks, L.spare].some((m) => [...m.values()].some((t) => t.rootId === id))) continue;
        L.roots.delete(id);
        await store.del('roots', id).catch(() => {});
      }
    await flush(true);
    // Das que entraram, as que já eram da biblioteca, em outro arquivo.
    const twins = copies();
    for (const id of L.spare.size ? fresh : []) {
      const before = any(id) ? twinsOf(id, twins).filter((x) => !fresh.has(x)) : [];
      if (!before.length && !L.spare.has(id)) continue;
      job.added--;
      const [mine, best] = [V.repetidas.grade(any(id)), Math.max(0, ...before.map((x) => V.repetidas.grade(any(x))))];
      if (before.length && L.tracks.has(id) && mine > best) job.better++;
      else job.twins++;
    }
    if (hadDemo && job.added + job.updated + job.twins + job.better > 0) await removeDemo();
    job.unsaved = lost.size;
  }

  /* ---------- fontes de arquivos ---------- */
  // failed recebe as pastas de dentro que não abrem (lost+found, System Volume Information…): a leitura segue sem elas.
  // A própria pasta vinculada não abrir é um erro, e sobe.
  async function walk(dir, prefix, out, failed) {
    for await (const [name, h] of dir.entries()) {
      if (name.startsWith('.')) continue;
      const path = prefix + '/' + name;
      if (h.kind === 'directory') {
        await walk(h, path, out, failed).catch(() => failed.push(path + '/'));
      } else if (AUDIO.test(name) || IMAGE.test(name) || LRC.test(name)) out.push({ path, handle: h });
    }
    return out;
  }

  // Vincular uma pasta só funciona na página principal (fora de iframes), em navegadores com File System Access. No Android,
  // “Adicionar pasta” copia, embora o Chrome de lá também tenha o seletor desde a versão 132: num celular, a música tem de
  // tocar sem depender da pasta nem de uma permissão.
  const inFrame = (() => {
    try {
      return window.self !== window.top;
    } catch {
      return true;
    }
  })();
  const canLink = () => !inFrame && !u.ANDROID && typeof window.showDirectoryPicker === 'function';

  // Abre o seletor de pastas nativo e registra a pasta vinculada (modo 'link').
  async function pickRoot() {
    // O id é interno (vem do nome antigo do app): o navegador lembra por ele a última pasta escolhida.
    const dir = await window.showDirectoryPicker({ id: 'vitrola-musica', mode: 'read' });
    for (const r of L.roots.values()) if (r.handle && (await r.handle.isSameEntry(dir).catch(() => false))) return r;
    // Outra pasta de mesmo nome (a "Música" do computador e a do HD): o endereço das músicas começa pelo nome dela, e as duas
    // dividiriam as mesmas. A segunda ganha um número. A primeira fica como está, com as curtidas e contagens dela.
    const taken = new Set([...L.roots.values()].map((r) => r.name.toLowerCase()));
    let name = dir.name;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${dir.name} (${n})`;
    const root = { id: 'd' + u.hashId(dir.name + ':' + Date.now()), name, handle: dir, added: Date.now() };
    try {
      await store.put('roots', root);
    } catch (cause) {
      throw Object.assign(new Error('Não consegui guardar o acesso à pasta. Confira o espaço livre e tente de novo.'), { code: 'pasta', cause });
    }
    L.roots.set(root.id, root);
    return root;
  }
  // Lê a pasta de novo: entra o que é novo e sai o que não está mais nela. Uma pasta que voltou vazia, ou sem a
  // maior parte do que tinha, quase sempre é outra coisa: a nuvem ainda não baixou nada, o disco era outro. Tirar
  // tudo levaria junto curtidas, contagens e as cópias nos outros aparelhos. Nesse caso, só com a resposta de
  // ask({ root, gone, total }); sem ela, as músicas ficam (job.kept).
  const scans = new WeakMap();
  async function scanRoot(root, ask) {
    const turn = Symbol();
    scans.set(root, turn);
    const stale = () => scans.get(root) !== turn || L.roots.get(root.id) !== root;
    const failed = [];
    const entries = await walk(root.handle, root.name, [], failed);
    if (stale()) return { cancel: true, total: 0, added: 0 };
    // A confirmação compara com o que a pasta tinha antes. Um cartão trocado pode trazer
    // muitas músicas novas e, ainda assim, nenhuma das que estavam nele.
    const here = () => [L.tracks, L.spare].flatMap((m) => [...m.values()].filter((t) => t.rootId === root.id));
    const previous = here();
    const total = new Set(previous.map((t) => shown(t.id))).size;
    const job = await importEntries(entries, { mode: 'link', rootId: root.id });
    job.unread = failed.length; // o que está nelas não conta como sumido
    if (stale()) job.cancel = true;
    if (!job.cancel) {
      const seen = new Set();
      for (const e of entries) if (AUDIO.test(e.path)) seen.add(e.path);
      const away = (p) => !seen.has(p) && !failed.some((f) => p.startsWith(f));
      // O arquivo daquele endereço agora é outra música: a de antes não está mais na pasta.
      const holder = new Map();
      for (const [e, id] of job.accepted) holder.set(e.path, id);
      const ousted = (t) => holder.has(t.path) && holder.get(t.path) !== t.id;
      const missing = () => previous.filter((t) => any(t.id) === t && t.rootId === root.id && (away(t.path) || ousted(t))).map((t) => t.id);
      const songs = (ids) => new Set(ids.map(shown)).size;
      // Um arquivo que só mudou de nome ou de pasta acabou de entrar com o endereço novo: a música dele não sumiu.
      const lost = (ids) => {
        const [out, twins] = [new Set(ids), copies()];
        return ids.filter((id) => twinsOf(id, twins).every((x) => out.has(x)));
      };
      let gone = missing();
      let n = songs(lost(gone));
      if (n && (n === total || (n >= 20 && n > total / 2))) {
        const ok = ask ? await ask({ root, gone: n, total }).catch(() => false) : false;
        // Uma resposta da leitura anterior não autoriza tirar o que a nova acaba de reencontrar.
        if (stale()) return { ...job, cancel: true, removed: 0 };
        gone = missing(); // a biblioteca pode ter mudado enquanto a pessoa pensava
        const out = new Set(lost(gone));
        n = songs([...out]);
        if (!ok) {
          job.kept = n;
          n = 0;
          gone = gone.filter((id) => !out.has(id));
        }
      }
      if (gone.length) await removeTracks(gone, true);
      job.removed = n;
    }
    return job;
  }
  async function unlinkRoot(id) {
    // A pasta sai primeiro e a leitura dela em andamento para (runImport confere L.roots): senão a
    // leitura continuava pondo músicas de uma pasta que não existe mais, que nunca tocariam.
    L.roots.delete(id);
    const reading = turns.filter((x) => x.job.rootId === id);
    reading.forEach(stop);
    await Promise.all(reading.map((x) => x.over));
    const ids = [L.tracks, L.spare].flatMap((m) => [...m.values()].filter((t) => t.rootId === id).map((t) => t.id));
    await removeTracks(ids, true);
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
  // Uma curtida durante a limpeza não deve gravar de novo uma ficha sem o arquivo,
  // nem restaurar contagens antigas. Se a limpeza falhar, a edição ainda vale.
  let clearing = null, clearingPlays = null;
  async function saveTrack(t) {
    if (V.retro?.clearing && (clearing || clearingPlays)) {
      await Promise.allSettled([clearing, clearingPlays]);
      if (any(t.id) !== t) return;
    }
    return store.put('tracks', t).catch(() => {});
  }

  // Tira músicas da biblioteca, com as cópias delas. files: só estes arquivos saem, e quem decidiu não foi a pessoa (eles
  // sumiram da pasta, ela foi desvinculada, o outro aparelho os tirou). Aí a música que tem outro arquivo aqui continua, com
  // ele e com tudo que era dela. Avisos e memória mudam antes do primeiro await: sync.js depende disso.
  async function removeTracks(ids, files) {
    if (!ids.length) return;
    let copy = null;
    if (L.spare.size && files) {
      leaving = new Set(ids);
      const all = copies();
      const heirs = ids.map((id) => [id, L.tracks.has(id) && twinsOf(id, all).find((x) => !leaving.has(x))]).filter(([, x]) => x);
      rebuild();
      leaving = NONE;
      // Com três arquivos parecidos, a conta nova pode deixar sem par um que sai: o que era dele vai para o par de antes.
      const news = new Map(heirs.filter(([id]) => L.tracks.has(id)).map(([id, x]) => [id, shown(x)]));
      for (const [id, to] of news) L.spare.set(id, L.tracks.get(id)), L.tracks.delete(id), L.twin.set(id, to);
      for (const [id, to] of L.twin) if (news.has(to)) L.twin.set(id, news.get(to));
      if (news.size) pass(news), V.emit('gemeas', news);
      copy = dropCopies(ids.filter((id) => L.spare.has(id)));
      ids = ids.filter((id) => L.tracks.has(id));
    } else if (L.spare.size) {
      const all = copies();
      ids = [...new Set(ids.flatMap((id) => [id, ...twinsOf(id, all)]))];
    }
    const list = ids.map(any).filter(Boolean);
    if (list.length) V.emit('removed', list); // antes de apagar: sync.js precisa dos dados
    const names = new Map(ids.filter((id) => L.twin.has(id)).map((id) => [id, L.twin.get(id)]));
    if (names.size) alias(names); // se uma delas voltar, os outros ids continuam sendo dela
    const covers = new Set();
    for (const id of ids) {
      const t = any(id);
      if (t && t.cover) covers.add(t.cover);
      L.tracks.delete(id);
      L.spare.delete(id);
      L.twin.delete(id);
      L.session.delete(id);
    }
    // A tela e a fila ficam sabendo já: o banco pode demorar a apagar, e até lá elas continuariam na lista, sem tocar.
    changed();
    const done = await erase(ids, covers);
    await copy;
    return done;
  }
  // Uma remoção que o banco não fez fica anotada, e termina na próxima abertura (load). Devolve false se nem isso deu. (2.8.8)
  const LEFT = 'apagar'; // no banco, a lista de ids
  const left = new Set();
  const noteLeft = () => (left.size ? store.put('kv', { k: LEFT, v: [...left] }) : store.del('kv', LEFT)).then(() => true, () => false);
  // Uma delas entrou de novo, da pasta ou de outro aparelho: esta fica.
  const stays = (id) => left.delete(id) && void noteLeft();
  async function erase(ids, covers) {
    const go = () => store.delSongs(ids);
    let done = await go().catch(() => u.sleep(300).then(go)).then(() => true, () => false);
    if (!done) {
      for (const id of ids) if (!any(id)) left.add(id);
      done = await noteLeft();
    }
    await gcCovers(covers);
    return done;
  }
  // As que ficaram para trás: fora da lista, e outra tentativa no banco, antes de qualquer uma poder entrar de novo.
  async function leftovers(tracks) {
    const list = await store.kv(LEFT, null);
    if (!Array.isArray(list) || !list.length) return tracks;
    const out = new Set(list);
    for (const id of out) left.add(id);
    await store.delSongs(list).then(() => (left.clear(), noteLeft()), () => {});
    return tracks.filter((t) => !out.has(t.id));
  }
  // Apaga, das capas indicadas (cand), as que ninguém usa mais. Só as indicadas: as outras sem dona podem
  // estar esperando a dela, como a capa que chegou de outro aparelho antes da música ou a imagem que acabou
  // de ser baixada. Até a 1.6.2 a limpeza varria todas, e quem recebia músicas ficava sem as capas dos
  // arquivos. Uma indicada também fica se a importação já a entregou a uma música que ainda está lendo
  // (claimed) ou se ela é de uma música que ainda vem de outro aparelho (held).
  async function gcCovers(cand) {
    const used = new Set([...L.tracks.values(), ...L.spare.values()].map((t) => t.cover));
    for (const c of claimed) used.add(c);
    for (const set of L.held) for (const c of set) used.add(c);
    for (const m of [L.art.r, L.art.a]) for (const e of m.values()) if (e.cover) used.add(e.cover); // imagens escolhidas do computador
    const dead = [...new Set(cand)].filter((id) => L.covers.has(id) && !used.has(id));
    if (!dead.length) return;
    const urls = [];
    for (const id of dead) {
      L.covers.delete(id);
      for (const k of [id, id + ':f']) {
        if (coverUrls.has(k)) urls.push(coverUrls.get(k));
        coverUrls.delete(k);
      }
    }
    if (urls.length) dropUrls(urls);
    await store.delMany('covers', dead).catch(() => {});
  }
  // As que sobraram sem dona de uma importação ou de um envio interrompido. Quem chama é sync.js, uma vez,
  // ao abrir, e só quando não há músicas para receber: as capas chegam antes delas, e o próximo envio
  // continua com as que já estão aqui. Se alguma leitura do banco falhou, não apaga nada: sem a lista
  // de músicas inteira, uma capa em uso pareceria sobra.
  let whole = false;
  const sweepCovers = () => (whole ? gcCovers(L.covers.keys()) : Promise.resolve());
  async function removeDemo() {
    const ids = [...L.tracks.values()].filter((t) => t.src === 'demo').map((t) => t.id);
    await removeTracks(ids);
    await V.retro.forget(ids);
    await store.setKv('demoDone', true);
    return ids.length;
  }
  function clearAll() {
    return clearing ||= eraseAll().finally(() => { clearing = null; });
  }
  async function eraseAll() {
    // Senão a importação, ou o envio de outro aparelho, continua e põe músicas de volta depois de limpar.
    await stopImports();
    if (V.sync && V.sync.reset) await V.sync.reset();
    await V.retro.clear(() => store.clear('tracks', ['media', 'covers', 'lyrics', 'playlists', 'roots'],
      [ART_KV, 'onda:', 'cd-print:', 'cd-web:', 'play:']));
    dropUrls([...coverUrls.values()]);
    coverUrls.clear();
    for (const m of [L.tracks, L.spare, L.twin, L.was, L.homes]) m.clear();
    L.covers.clear();
    L.playlists.clear();
    L.roots.clear();
    L.session.clear();
    L.art.r.clear();
    L.art.a.clear();
    L.history = [];
    changed();
    V.emit('playlists');
  }
  // Apaga o histórico de escuta: diário da retrospectiva, tocadas recentemente e contagens de plays.
  function clearListening() {
    return clearingPlays ||= eraseListening().finally(() => { clearingPlays = null; });
  }
  async function eraseListening() {
    const at = Date.now();
    await V.retro.clear(() => {
      const touched = [];
      for (const t of L.tracks.values())
        if (t.plays || t.lastPlayed) touched.push({ ...t, plays: 0, lastPlayed: 0 });
      return store.delRange('kv', 'play:', 'play:\uffff', touched);
    });
    for (const t of L.tracks.values()) t.plays = t.lastPlayed = 0;
    L.history = [];
    V.emit('listening-cleared', at);
    changed();
    // As novas audições já podem começar. Não faça outra limpeza depois desta gravação.
    await saveHistory();
  }

  // liked: quando foi curtida (0 = não curtida). likedAt: quando a curtida mudou pela última vez, para
  // a sincronização entre aparelhos (sync.js) saber qual mudança é a mais nova.
  function toggleLike(id, on) {
    const t = find(id);
    if (!t) return false;
    const was = !!t.liked;
    t.liked = (on === undefined ? !t.liked : on) ? t.liked || Date.now() : 0;
    if (was !== !!t.liked) t.likedAt = Math.max(Date.now(), (t.likedAt || 0) + 1); // sempre cresce, mesmo no mesmo milissegundo
    saveTrack(t);
    V.emit('like', t.id);
    return !!t.liked;
  }

  // Grava na hora: uma música conta no máximo a cada poucos segundos, e uma gravação adiada
  // se perdia ao fechar ou recarregar a página logo depois (o IndexedDB não termina na saída).
  const saveHistory = () => store.setKv('history', L.history.slice(0, 300));
  // Soma um play e devolve o momento gravado (o diário da retrospectiva usa o mesmo).
  function countPlay(id, src) {
    const t = find(id);
    if (!t || V.retro?.clearing) return 0;
    t.plays = (t.plays || 0) + 1;
    t.lastPlayed = Date.now();
    const album = L.albums.get(L.albumOf.get(t.id));
    if (album) album.plays++, album.lastPlayed = t.lastPlayed;
    for (const name of splitArtists(t)) {
      const artist = L.artists.get('r' + u.hashId(u.norm(name)));
      if (artist) artist.plays++;
    }
    saveTrack(t);
    L.history.unshift({ id: t.id, at: t.lastPlayed, src: src || null });
    if (L.history.length > 300) L.history.length = 300;
    saveHistory();
    return t.lastPlayed;
  }

  /* ---------- playlists ---------- */
  const warnPlaylist = () => V.ui && V.ui.toast('Não consegui guardar a mudança na playlist. Confira o espaço livre e tente de novo.');
  async function savePl(p) {
    if (clearing) {
      await clearing.catch(() => {});
      if (L.playlists.get(p.id) !== p) return;
    }
    return store.put('playlists', p).catch(warnPlaylist);
  }
  // Data da última mudança: sempre cresce, mesmo com duas mudanças no mesmo milissegundo (a
  // sincronização entre aparelhos fica com a mudança de data maior).
  const bump = (p) => (p.updated = Math.max(Date.now(), (p.updated || 0) + 1));
  // Cada música uma vez, pelo id da que aparece: um "Desfazer" ou uma tela aberta pode ter guardado o de um arquivo que virou cópia.
  const once = (ids) => [...new Set(ids.map(shown))];
  function createPlaylist(name, ids = []) {
    const p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: name || 'Nova playlist', ids: once(ids), created: Date.now(), updated: Date.now() };
    L.playlists.set(p.id, p);
    savePl(p);
    V.emit('playlists', { id: p.id });
    return p;
  }
  function addToPlaylist(pid, ids) {
    const p = L.playlists.get(pid);
    if (!p) return 0;
    const have = new Set(p.ids);
    const fresh = once(ids).filter((id) => !have.has(id));
    for (const id of fresh) p.ids.push(id); // sem push(...fresh): estoura a pilha com listas enormes
    bump(p);
    savePl(p);
    V.emit('playlists', { id: p.id });
    return fresh.length;
  }
  function removeFromPlaylist(pid, index) {
    const p = L.playlists.get(pid);
    if (!p) return;
    p.ids.splice(index, 1);
    bump(p);
    savePl(p);
    V.emit('playlists', { id: p.id });
  }
  function movePlaylistItem(pid, from, to) {
    const p = L.playlists.get(pid);
    if (!p || from === to || from < 0 || to < 0 || from >= p.ids.length || to >= p.ids.length) return;
    const [x] = p.ids.splice(from, 1);
    p.ids.splice(to, 0, x);
    bump(p);
    savePl(p);
    V.emit('playlists', { id: p.id });
  }
  // Várias músicas de uma vez (arrastar uma seleção): saem de onde estão e entram juntas, na ordem em que
  // estavam na playlist, antes da que está na posição before (p.ids.length: no fim).
  function movePlaylistItems(pid, ids, before) {
    const p = L.playlists.get(pid);
    if (!p) return;
    const set = new Set(ids);
    const moving = p.ids.filter((id) => set.has(id));
    if (!moving.length) return;
    before = u.clamp(before, 0, p.ids.length);
    const next = [...p.ids.slice(0, before).filter((id) => !set.has(id)), ...moving, ...p.ids.slice(before).filter((id) => !set.has(id))];
    if (next.every((id, i) => id === p.ids[i])) return; // já estavam ali
    setPlaylistIds(pid, next);
  }
  // Troca a lista inteira de uma vez: ordenar, tirar várias, desfazer. Uma mudança só, uma gravação só.
  function setPlaylistIds(pid, ids, preserve = false) {
    const p = L.playlists.get(pid);
    if (!p) return;
    p.ids = preserve ? ids.map(shown) : once(ids);
    bump(p);
    savePl(p);
    V.emit('playlists', { id: p.id });
  }
  // Desfaz só a edição indicada. Se houve outra mudança, respeita a ordem atual e
  // recoloca as faixas retiradas ao lado da vizinha que ainda estiver na lista.
  function undoPlaylist(pid, before, after) {
    const p = L.playlists.get(pid);
    if (!p) return false;
    if (p.ids.length === after.length && after.every((id, i) => p.ids[i] === id)) {
      setPlaylistIds(pid, before, true);
      return true;
    }
    const was = new Set(before), now = new Set(after);
    const added = new Set(after.filter((id) => !was.has(id)));
    const removed = new Set(before.filter((id) => !now.has(id)));
    if (!removed.size && !added.size) return false;
    const current = p.ids.filter((id) => !added.has(id));
    const have = new Set(current);
    const groups = new Map();
    let anchor = null;
    for (const id of before) {
      if (have.has(id)) anchor = id;
      else if (removed.has(id)) {
        if (!groups.has(anchor)) groups.set(anchor, []);
        groups.get(anchor).push(id);
      }
    }
    const out = groups.get(null) || [];
    for (const id of current) {
      out.push(id);
      if (groups.has(id)) {
        for (const x of groups.get(id)) out.push(x);
        groups.delete(id);
      }
    }
    setPlaylistIds(pid, out, true);
    return true;
  }
  function insertIntoPlaylist(pid, index, id) {
    const p = L.playlists.get(pid);
    if (!p) return;
    p.ids.splice(u.clamp(index, 0, p.ids.length), 0, id);
    bump(p);
    savePl(p);
    V.emit('playlists', { id: p.id });
  }
  function renamePlaylist(pid, name) {
    const p = L.playlists.get(pid);
    if (!p || !name) return;
    p.name = name;
    bump(p);
    savePl(p);
    V.emit('playlists', { id: p.id });
  }
  function deletePlaylist(pid) {
    if (!L.playlists.delete(pid)) return;
    store.del('playlists', pid).catch(warnPlaylist);
    store.del('kv', 'cd-print:playlist:' + pid).catch(() => {});
    V.emit('playlists', { id: pid, del: true });
  }
  // Ids presentes na biblioteca, na ordem da playlist (os ausentes ficam guardados).
  const playlistTracks = (p) => p.ids.filter((id) => L.tracks.has(id));
  const playlistCovers = (p) => {
    const out = [];
    for (const id of p.ids) {
      const c = coverOf(L.tracks.get(id));
      if (c && !out.includes(c)) out.push(c);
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
    const playlists = ranked([...L.playlists.values()].filter((p) => hit(u.norm(p.name))), (p) => p.name, (a, b) => b.updated - a.updated);
    const cands = [
      artists[0] && { type: 'artist', item: artists[0], s: score(artists[0].name) + 0.2 },
      playlists[0] && { type: 'playlist', item: playlists[0], s: score(playlists[0].name) + 0.15 },
      albums[0] && { type: 'album', item: albums[0], s: score(albums[0].title) + 0.1 },
      tracks[0] && { type: 'track', item: tracks[0], s: score(tracks[0].title) },
    ].filter(Boolean);
    cands.sort((a, b) => b.s - a.s);
    return { q, tracks: tracks.map((t) => t.id), albums: albums.map((a) => a.id), artists: artists.map((r) => r.id), playlists: playlists.map((p) => p.id), top: cands[0] || null };
  }

  /* ---------- seleções para a tela inicial ---------- */
  function recentSources(limit = 8) {
    const out = [];
    const seen = new Set();
    // Sem protótipo: um tipo estranho, vindo de um backup ("constructor"), não acha nada.
    const exists = { __proto__: null, album: L.albums, artist: L.artists, playlist: L.playlists, genre: L.genres, decade: L.decades };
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
  // Um sorteio que é o mesmo o dia todo: cada item tira um número a partir do id dele e do dia, e a ordem é a dos números.
  // Embaralhar a lista não serve: a ordem dela muda ao recarregar, e uma música que entra ou sai mudaria o sorteio inteiro.
  const drawn = (items, seed) => {
    const nums = new Float64Array(items.length); // o número tirado (32 bits) e, no fim dele, a posição do item (21 bits)
    items.forEach(({ id }, i) => {
      let h = seed;
      for (let k = 0; k < id.length; k++) h = Math.imul(h ^ id.charCodeAt(k), 16777619);
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      nums[i] = ((h ^ (h >>> 16)) >>> 0) * 2 ** 21 + i;
    });
    return Array.from(nums.sort(), (n) => items[n % 2 ** 21]);
  };
  function dailyMix() {
    const pool = drawn([...L.tracks.values()].filter(available), u.daySeed());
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
    return drawn(list, u.daySeed() + 7).slice(0, limit).map((a) => a.id);
  }

  /* ---------- sugestões para uma playlist ---------- */
  const decadeOf = (t) => (t.year >= 1900 && t.year <= 2100 ? Math.floor(t.year / 10) * 10 : 0);
  // Os gêneros se repetem muito: cada texto ("Rock; Pop") é dividido uma vez só.
  const genreMemo = new Map();
  const genresOf = (t) => {
    if (!t.genre) return [];
    let g = genreMemo.get(t.genre);
    if (!g) {
      if (genreMemo.size > 5000) genreMemo.clear();
      genreMemo.set(t.genre, (g = String(t.genre).split(/\s*;\s*/).filter(Boolean).map(u.norm)));
    }
    return g;
  };
  const spaced = (s) => ` ${u.norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  // Num texto que passou por spaced(): "anos 90", "década de 1990" e "90s" são décadas; "2019" é um ano.
  function yearsIn(text) {
    const decades = new Set();
    const years = new Set();
    const full = (x) => (x.length === 4 ? +x : +x + (+x >= 30 ? 1900 : 2000));
    const rest = text.replace(/ (?:anos|decada(?: de)?) (\d{4}|\d0)(?= )| (\d0)s(?= )/g, (_, a, b) => {
      decades.add(Math.floor(full(a || b) / 10) * 10);
      return '';
    });
    for (const m of rest.matchAll(/ ((?:19|20)\d\d)(?= )/g)) years.add(+m[1]);
    return { decades, years };
  }
  // O que o nome de uma playlist diz sobre ela: "Anos 90", "Verão 2019", "Rock para a estrada", o nome de um
  // artista daqui, ou uma palavra que aparece nos títulos. Devolve música → de 0 a 1, ou null sem pista.
  function nameHint(name) {
    const text = spaced(name);
    const words = text.split(' ').filter(Boolean);
    if (!words.length || /^ (?:minha|nova) playlist /.test(text)) return null;
    const { decades, years } = yearsIn(text);
    const has = (key) => key.length > 2 && text.includes(spaced(key));
    const genres = new Set();
    for (const k of L.genres.keys()) {
      const gw = spaced(k).split(' ');
      if (has(k) || words.some((w) => w.length > 2 && gw.includes(w))) genres.add(k);
    }
    const ids = new Set();
    const used = new Set(); // palavras de um artista achado pelo nome inteiro: “Maria Rita” não traz toda música com “Maria”
    for (const r of L.artists.values()) {
      if (!has(r.key)) continue;
      for (const id of r.tracks) ids.add(id);
      for (const w of spaced(r.key).split(' ')) used.add(w);
    }
    const long = words.filter((w) => w.length > 3 && !used.has(w) && !/^(?:anos?|decada|para|musicas?|playlist|minhas?|meus?|melhores?|favorit[ao]s?)$/.test(w));
    if (!decades.size && !years.size && !genres.size && !ids.size && !long.length) return null;
    return (t) => {
      if (ids.has(t.id) || years.has(t.year) || decades.has(decadeOf(t)) || (genres.size && genresOf(t).some((k) => genres.has(k)))) return 1;
      if (!long.length) return 0;
      const s = L.text.get(t.id) || '';
      return long.some((w) => s.includes(w)) ? 0.5 : 0;
    };
  }
  // Músicas daqui que combinam com as de uma playlist (ids). A nota soma o que têm em comum (artista, gênero,
  // década), o que anda junto em outras playlists e o que foi ouvido na mesma hora; curtidas, mais ouvidas e
  // recém-chegadas desempatam. O nome da playlist pesa mais no começo e menos conforme ela cresce. Com a
  // playlist vazia e um nome sem pista, vêm as que a pessoa mais ouve. Tudo com o que está no aparelho.
  // o: { name, limit, skip (ids que não devem aparecer), pid (a própria playlist), seed }
  function suggest(ids, o = {}) {
    const limit = o.limit || 30;
    const have = ids.map((id) => L.tracks.get(id)).filter(Boolean);
    const n = have.length;
    const out = new Set(ids);
    for (const id of o.skip || []) out.add(id);
    const count = (keys) => {
      const m = new Map();
      for (const t of have) for (const k of new Set(keys(t))) m.set(k, (m.get(k) || 0) + 1);
      return m;
    };
    const byArtist = (t) => artistsOf(t).map(u.norm);
    const A = count(byArtist);
    const G = count(genresOf);
    const D = count((t) => [decadeOf(t)]);
    const near = new Map(); // ouvidas perto (até 3 posições e 40 min) de uma que está na playlist
    const inPl = new Set(ids);
    if (n) {
      const h = L.history;
      for (let i = 0; i < h.length; i++) {
        if (!inPl.has(h[i].id)) continue;
        for (let j = Math.max(0, i - 3); j <= Math.min(h.length - 1, i + 3); j++) {
          if (!inPl.has(h[j].id) && Math.abs(h[j].at - h[i].at) < 24e5) near.set(h[j].id, (near.get(h[j].id) || 0) + 1);
        }
      }
      for (const p of L.playlists.values()) {
        if (p.id === o.pid) continue;
        let k = 0;
        for (const id of p.ids) if (inPl.has(id)) k++;
        if (!k) continue;
        const w = 2 * Math.min(1, k / Math.min(n, 6));
        for (const id of p.ids) if (!inPl.has(id)) near.set(id, (near.get(id) || 0) + w);
      }
    }
    const hint = nameHint(o.name || '');
    const hw = 4 / (1 + n / 4);
    const rnd = u.rng(o.seed || u.daySeed());
    const month = Date.now() - 30 * 864e5;
    const best = (m, keys) => keys.reduce((x, k) => Math.max(x, m.get(k) || 0), 0);
    const all = [];
    for (const t of L.tracks.values()) {
      const r = rnd(); // um por música, sempre na mesma ordem: a mesma semente dá as mesmas sugestões
      if (out.has(t.id) || !available(t) || !playable(t)) continue;
      const keys = byArtist(t);
      let s = 0;
      if (n) {
        const d = decadeOf(t);
        s = 3 * Math.sqrt(best(A, keys) / n) + 2 * Math.sqrt(best(G, genresOf(t)) / n) + (d ? 0.8 * ((D.get(d) || 0) / n) : 0) + Math.min(3, 0.6 * (near.get(t.id) || 0));
      }
      if (hint) s += hw * hint(t);
      if (s > 0) s += 10; // as que têm algo a ver vêm antes de qualquer outra
      s += (t.liked ? 0.5 : 0) + Math.min(0.8, Math.log2(1 + (t.plays || 0)) / 7) + ((t.added || 0) > month ? 0.2 : 0) + r * 0.3;
      all.push({ id: t.id, s, k: keys[0] || '', al: L.albumOf.get(t.id) });
    }
    // Só as melhores entram na escolha final, que evita uma fileira do mesmo artista ou do mesmo álbum.
    const K = Math.max(200, limit * 6);
    if (all.length > K) {
      const cut = Float64Array.from(all, (x) => x.s).sort()[all.length - K];
      for (let i = all.length - 1; i >= 0; i--) if (all[i].s < cut) (all[i] = all[all.length - 1]), all.pop();
    }
    all.sort((a, b) => b.s - a.s || (a.id < b.id ? -1 : 1));
    const seen = new Map();
    const pen = (x) => 0.55 * (seen.get(x.k) || 0) + 0.35 * (seen.get(x.al) || 0);
    const res = [];
    while (res.length < limit && all.length) {
      let bi = 0;
      let bs = -Infinity;
      for (let i = 0; i < all.length; i++) {
        const v = all[i].s - pen(all[i]);
        if (v > bs) (bs = v), (bi = i);
        else if (all[i].s < bs) break; // daqui em diante nenhuma passa, mesmo sem desconto
      }
      const [x] = all.splice(bi, 1);
      seen.set(x.k, (seen.get(x.k) || 0) + 1);
      seen.set(x.al, (seen.get(x.al) || 0) + 1);
      res.push(x.id);
    }
    return res;
  }

  /* ---------- backup (sem áudio) ---------- */
  const onlyWeb = ({ cover, ...v }) => v; // escolha da internet sem a cópia guardada
  // version 2 acrescenta "listens" (o diário da retrospectiva). A 1.0 lê o arquivo e ignora o campo.
  async function exportBackup() {
    return JSON.stringify(
      {
        app: 'trilha',
        version: 2,
        exported: new Date().toISOString(),
        tracks: [...L.tracks.values()].map((t) => ({ id: t.id, path: t.path, size: t.size, signature: t.signature, duration: t.duration, title: t.title, artist: artistName(t), album: t.album, plays: t.plays || 0, lastPlayed: t.lastPlayed || 0, liked: t.liked || 0 })),
        playlists: [...L.playlists.values()],
        history: L.history.slice(0, 300),
        listens: await V.retro.exportData(),
        // Fotos e capas da internet (só os endereços: a cópia guardada é deste aparelho, e o outro baixa
        // a dele) e as voltas ao padrão. Imagens escolhidas do computador ficam de fora, como o áudio.
        art: ['r', 'a'].flatMap((kind) => [...L.art[kind]].filter(([, v]) => v.s || v.off).map(([key, v]) => ({ kind, key, v: v.s ? onlyWeb(v) : v }))),
        // As curvas do equalizador, no texto delas.
        eq: V.eq ? V.eq.text() : undefined,
      },
      null,
      1
    );
  }
  // Um arquivo daqui ainda por conferir (late) pode ser o de uma linha do backup que, sem o resumo, ninguém reconheceria: o
  // nome ou a pasta mudou. Só esses são lidos antes de restaurar.
  async function checkBackup(rows, all, byPath) {
    const late = new Map();
    for (const t of all) if (t.late) late.has(t.size) ? late.get(t.size).push(t) : late.set(t.size, [t]);
    if (!late.size) return;
    const known = new Set(all.map((t) => t.signature));
    const need = new Set();
    for (const b of rows) {
      if (!b?.signature || known.has(b.signature) || !late.has(b.size)) continue;
      const t = byPath.get(String(b.path || '').toLowerCase() + '|' + b.size);
      if (!t?.late || u.norm(t.title) !== u.norm(b.title)) for (const x of late.get(b.size)) need.add(x.id);
    }
    if (need.size) await checkFirst([...need], 10 * 60000);
  }
  async function importBackup(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Este arquivo não é um backup da Trilha.');
    }
    // Backups feitos quando o app se chamava Vitrola (até a 1.2) ou Onda (primeira publicação da
    // 1.3) continuam valendo.
    if (!data || !['trilha', 'onda', 'vitrola'].includes(data.app) || !Array.isArray(data.tracks) ||
        (data.playlists != null && !Array.isArray(data.playlists))) throw new Error('Este arquivo não é um backup da Trilha.');
    const all = [...L.spare.values(), ...L.tracks.values()];
    const byPath = new Map(all.map((t) => [t.path.toLowerCase() + '|' + t.size, t]));
    await checkBackup(data.tracks, all, byPath);
    // O mesmo arquivo em outra pasta, ou escolhido sem pasta nenhuma (no celular, "Escolher arquivos"):
    // nome e tamanho iguais, quando só uma música daqui os tem.
    const fileKey = (x) => String(x.path || '').split('/').pop().toLowerCase() + '|' + x.size;
    const byFile = new Map();
    const bySignature = new Map();
    for (const t of all) {
      if (t.signature) {
        const seen = bySignature.get(t.signature);
        bySignature.set(t.signature, seen === undefined || (seen && shown(seen.id) === shown(t.id)) ? t : null);
      }
      if (!t.size) continue;
      const was = byFile.get(fileKey(t));
      byFile.set(fileKey(t), byFile.has(fileKey(t)) && !(was && shown(was.id) === shown(t.id)) ? null : t);
    }
    const map = new Map();
    // Até a 1.9.12 cada arquivo contava os próprios plays. Some os de arquivos distintos,
    // sem repetir a contagem se o mesmo id aparecer em duas linhas de um backup danificado.
    const changes = new Map();
    const number = (n) => Number.isSafeInteger(n) && n > 0 ? n : 0;
    let matched = 0;
    for (const b of data.tracks) {
      if (!b || typeof b.id !== 'string' || !b.id || map.has(b.id)) continue; // uma linha estragada não derruba a restauração inteira
      const file = byPath.get(String(b.path || '').toLowerCase() + '|' + b.size) || byFile.get(fileKey(b));
      const direct = any(b.id);
      const candidate = bySignature.get(b.signature) || direct || file || find(b.id);
      const signed = b.signature && candidate?.signature;
      if (candidate && (signed ? b.signature !== candidate.signature :
          (b.size && candidate.size && b.size !== candidate.size && direct) ||
          (b.duration && candidate.duration && Math.abs(b.duration - candidate.duration) > 3) ||
          (b.title && candidate.title && u.norm(b.title) !== u.norm(candidate.title) && !L.was.has(b.id)))) {
        // Um id em conflito também não pode apontar a playlist e o diário para o arquivo errado.
        // Guarde um id pendente, como quando a faixa ainda não chegou do outro aparelho.
        if (find(b.id)) {
          const key = b.signature ? 'bytes:' + b.signature : JSON.stringify([b.path, b.size, b.title, b.duration]);
          map.set(b.id, 't' + u.hashId(b.id + '|' + key));
        }
        continue;
      }
      const t = candidate && find(candidate.id);
      if (!t) continue;
      map.set(b.id, t.id);
      matched++;
      const change = changes.get(t) || { plays: 0, lastPlayed: 0 };
      change.plays = Math.min(Number.MAX_SAFE_INTEGER, change.plays + number(b.plays));
      change.lastPlayed = Math.max(change.lastPlayed, t.lastPlayed || 0, number(b.lastPlayed));
      // Uma curtida de agora: vale mesmo se o relógio do outro aparelho estava adiantado.
      if (number(b.liked) && !t.liked && !change.liked) {
        change.liked = b.liked;
        change.likedAt = Math.max(Date.now(), (t.likedAt || 0) + 1);
      }
      changes.set(t, change);
    }
    // A gravação do lote é uma transação só. Não mude os objetos da tela se ela falhar.
    const touched = [];
    for (const [t, change] of changes) {
      change.plays = Math.max(t.plays || 0, change.plays);
      touched.push({ ...t, ...change });
    }
    await store.putMany('tracks', touched).catch(() => {
      throw new Error('Não consegui guardar o backup. Confira o espaço livre e tente de novo.');
    });
    for (const [t, change] of changes) {
      t.plays = Math.max(t.plays || 0, change.plays);
      t.lastPlayed = Math.max(t.lastPlayed || 0, change.lastPlayed);
      if (change.liked && !t.liked && !(t.likedAt >= change.likedAt)) (t.liked = change.liked), (t.likedAt = change.likedAt);
    }
    let partial = false;
    let lists = 0;
    for (const p of data.playlists || []) {
      if (!p || typeof p.id !== 'string' || !p.id || !Array.isArray(p.ids) || !p.ids.every((id) => typeof id === 'string' && id)) continue;
      // Dois ids do backup podem dar na mesma música daqui (lá, o arquivo estava em duas pastas): ela entra uma
      // vez. Uma repetição que já era da playlist continua.
      const by = new Map(); // id daqui → id do backup que chegou primeiro nele
      const ids = [];
      for (const id of p.ids) {
        const to = map.get(id) || String(id);
        if (!by.has(to)) by.set(to, id);
        if (by.get(to) === id) ids.push(to);
      }
      const cur = L.playlists.get(String(p.id));
      const q = { id: String(p.id), name: String(p.name || 'Playlist'), ids, created: +p.created || Date.now(), updated: cur ? cur.updated : 0 };
      bump(q); // como a curtida: a que volta agora é a mais nova
      try {
        await store.put('playlists', q);
        if (L.playlists.get(q.id) === cur) L.playlists.set(q.id, q);
        lists++;
      } catch {
        partial = true;
      }
    }
    // Diário da retrospectiva antes do histórico recente: na primeira leitura, o diário começa pelo
    // histórico daqui, e o do backup (que não tem o tempo ouvido) tomaria o lugar dos registros
    // exatos. Um backup da 1.0 não tem "listens": o histórico recente dele serve de começo.
    const listens = await V.retro.importData(Array.isArray(data.listens) ? data.listens : data.history, map).catch(() => {
      partial = true;
      return 0;
    });
    if (Array.isArray(data.history) && !L.history.length) {
      const history = data.history
        .filter((h) => h && typeof h.id === 'string' && h.at > 0)
        .slice(0, 300)
        .map((h) => ({ id: map.get(h.id) || h.id, at: +h.at, src: h.src && typeof h.src === 'object' ? h.src : null }));
      try {
        await store.put('kv', { k: 'history', v: history });
        if (!L.history.length) L.history = history;
      } catch {
        partial = true;
      }
    }
    // Fotos e capas (backup da 1.4 em diante). Uma escolha feita aqui pela pessoa vale mais. Só entram
    // os endereços: as cópias no aparelho, artwork.js baixa depois (V.art.keepAll, chamado por quem
    // importa); a cópia que já existe aqui da mesma imagem continua valendo.
    let arts = 0;
    const replaced = [];
    for (const x of Array.isArray(data.art) ? data.art : []) {
      if (!x || (x.kind !== 'r' && x.kind !== 'a') || typeof x.key !== 'string' || !x.key || x.key.length > 300) continue;
      let v = cleanArt(x.v);
      const cur = L.art[x.kind].get(x.key);
      if (!v || !(v.s || v.off) || (cur && cur.by === 'manual')) continue;
      if (v.s) v = onlyWeb(v);
      if (cur && cur.cover && v.s && v.s === cur.s) v.cover = cur.cover;
      try {
        await store.put('kv', { k: ART_KV + x.kind + ':' + x.key, v });
        if (L.art[x.kind].get(x.key) !== cur) continue;
        if (cur && cur.cover && cur.cover !== v.cover) replaced.push(cur.cover);
        L.art[x.kind].set(x.key, v);
        arts++;
      } catch {
        partial = true;
      }
    }
    if (replaced.length) await gcCovers(replaced);
    // Curvas do equalizador (backup da 1.8 em diante). null: não deu para gravar; o resto do backup vale.
    const eq = V.eq ? await V.eq.restore(data.eq).catch(() => null) : false;
    changed();
    V.emit('playlists');
    if (arts) V.emit('art');
    V.emit('backup-restored');
    return { matched, total: data.tracks.length, lists, listens, arts, eq, partial };
  }

  /* ---------- carga inicial ---------- */
  // Regras de pasta e nome de arquivo (fromPath) da biblioteca gravada; abaixo desta, L.load refaz
  // uma vez o que as regras novas mudam.
  const PATH_RULES = 2;
  const sameNames = (a, b) => a.length === b.length && a.every((n, i) => u.norm(n) === u.norm(b[i]));
  // Música lida antes da 1.3.1, com as regras antigas de pasta: refaz o título, os artistas e o álbum
  // que vieram do caminho, sem reler o arquivo ("Jade - Yelva/Jade - Yelva/Yelva - Música.mp3" dava
  // artista e álbum "Jade - Yelva"; agora Yelva, álbum Jade). Um campo veio do caminho quando é igual
  // ao que as regras antigas tiravam dele; os que vieram das tags ficam. Devolve true se mudou.
  function repath(t) {
    if (!t.path || !DASH.test(t.path)) return false;
    const o = fromPath(t.path, null, true);
    const own = !sameNames(t.artists, creditsOf(o.artistDir || o.fileArtist, t.title)); // vieram das tags
    const ot = fileTitle(o, t.artists) || 'Sem título';
    // Os artistas servem de pista para o lado do artista numa pasta "X - Y", como as tags numa
    // importação, menos quando nada na música indica tags (tudo igual ao que o caminho dava): aí eles
    // também vieram do caminho, e a pista seria a própria regra antiga.
    const bare = !own && t.title === ot && t.album === o.album && !t.albumArtist && !t.genre && !t.trackTotal && !t.discTotal && (t.track || 0) === o.track && (t.disc || 0) === o.disc && (t.year || 0) === o.year;
    const n = fromPath(t.path, bare ? [] : t.artists);
    if (n.album === o.album && n.artistDir === o.artistDir && n.fileArtist === o.fileArtist && n.title === o.title) return false;
    const before = JSON.stringify([t.title, t.album, t.artists]);
    if (t.title === ot) t.title = fileTitle(n, own ? t.artists : []) || 'Sem título';
    if (!own) t.artists = creditsOf(n.artistDir || n.fileArtist, t.title);
    if (t.album === o.album) t.album = n.album;
    return JSON.stringify([t.title, t.album, t.artists]) !== before;
  }
  async function load() {
    // Só entregue a biblioteca inteira. Uma lista vazia por erro de leitura parece uma remoção
    // de verdade para o player, a limpeza de capas e os aparelhos conectados.
    whole = false;
    const [tracks, covers, playlists, roots, history, rules, art, was] = await Promise.all([
      store.all('tracks'),
      store.all('covers'),
      store.all('playlists'),
      store.all('roots'),
      store.kv('history', [], true),
      store.kv('pathRules', 0, true),
      store.range('kv', ART_KV, ART_KV + '\uffff'),
      store.kv('repetidas', {}, true),
    ]).catch((e) => { throw store.unavailable(e); });
    const pairs = (list) => (Array.isArray(list) ? list : []).filter((x) => Array.isArray(x) && x.length === 2 && x[0] !== x[1]).map((x) => x.map(String));
    for (const [id, to] of pairs(was && was.f)) L.was.set(id, to);
    for (const pair of pairs(was && was.a)) L.homes.set(pair.join('\n'), pair);
    for (const rec of art) {
      const m = rec && /^arte:([ra]):(.+)$/.exec(rec.k);
      const v = m && cleanArt(rec.v);
      if (v) L.art[m[1]].set(m[2], v);
    }
    const redone = rules < PATH_RULES ? [] : null;
    for (const t of await leftovers(tracks)) {
      // Músicas guardadas antes da 1.3 podem ter "A; B" ou "A feat. B" como um nome só: separa ao
      // carregar (o objeto acabou de sair do banco; nada guardou texto dele ainda).
      t.artists = creditsOf(t.artists || [], t.title);
      if (redone && repath(t)) redone.push(t);
      L.tracks.set(t.id, t);
    }
    // A marca só é gravada depois das músicas: se a gravação falhar, a conta é refeita na próxima.
    if (redone) (redone.length ? store.putMany('tracks', redone) : Promise.resolve()).then(() => store.setKv('pathRules', PATH_RULES), () => {});
    for (const c of covers) L.covers.set(c.id, c);
    for (const p of playlists) L.playlists.set(p.id, p);
    for (const r of roots) L.roots.set(r.id, r);
    L.history = Array.isArray(history) ? history : [];
    rebuild();
    whole = true;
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
    let spare = 0; // o que as cópias guardadas na Trilha ocupam
    for (const t of L.spare.values()) if (t.src === 'blob') spare += t.size || 0;
    return { tracks: L.tracks.size, albums: [...L.albums.values()].filter((a) => !a.loose).length, artists: L.artists.size, duration, bytes: bytes + spare, unavailable, copies: L.spare.size, spare };
  }

  Object.assign(L, {
    VARIOUS, UNKNOWN, artistName, primary, splitArtists, splitNames, creditsOf, creditNames, artistsOf, quality, fromPath, fileTitle, repath, parseLRC, coverFromBytes, coverURL, coverColor, decodeImage, scaled,
    coverOf, setArt, keepArt, applyArt, cleanArt, webOk, artSaved,
    rebuild, changed, sorted, playable, available, getFile, rootOpens, lyricsOf, setLyrics, cleanLyrWeb, rootPermission, needsPermission,
    importEntries, cancelImports, checkFiles, checkFirst, isLate, totalSize, canLink, pickRoot, scanRoot, unlinkRoot, fromFileList, fromDrop, classify,
    any, shown, find, copies, twinsOf, alias, repoint, dropCopies, setApart, dirKey, album,
    saveTrack, stays, fileLyrics, removeTracks, removeDemo, sweepCovers, clearAll, clearListening, toggleLike, countPlay,
    createPlaylist, addToPlaylist, removeFromPlaylist, insertIntoPlaylist, movePlaylistItem, movePlaylistItems, setPlaylistIds, undoPlaylist, renamePlaylist, deletePlaylist, playlistTracks, playlistCovers,
    suggest, search, recentSources, dailyMix, rediscover, exportBackup, importBackup, load, stats, trackId,
  });
  V.lib = L;
})();
