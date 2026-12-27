/* Trilha · rotulo-web.js
 * Fotos de discos pela internet, para os CDs do Modo CD. Opcional: começa desligada e só liga em Ajustes → Rótulos de
 * CD. Nenhum áudio sai do aparelho. O MusicBrainz recebe os nomes do álbum e do artista, e o Cover Art Archive, só ids.
 *
 * O caminho de um álbum:
 *   1. MusicBrainz, uma busca para até 8 álbuns juntos: em que grupo está cada um (o álbum, com todas as edições dele).
 *   2. MusicBrainz, as edições oficiais do grupo, com quantas fotos cada uma tem. Servem as que saíram em CD e têm mais
 *      do que a frente e o verso: nas outras, a foto do disco nunca aparece.
 *   3. Cover Art Archive, a lista de fotos da edição e a imagem. Só entra uma foto aprovada do tipo Medium (a mídia) em
 *      que disco.js encontra o CD inteiro.
 *
 * O MusicBrainz anda sempre cheio e recusa pedidos de todo mundo (503), sem relação com quem pede. Medido em dezembro de
 * 2026: passavam umas 15 de cada 100 buscas e 56 de cada 100 listas de edições. Por isso a Trilha insiste no mesmo
 * pedido, um por vez e cada vez com mais calma. Até a 1.9.23 ela desistia na segunda recusa, e recomeçava do primeiro
 * álbum dez minutos depois: na prática, não saía do lugar.
 *
 * O que falha fica para depois sem segurar o resto: um álbum sem resposta do arquivo de fotos vai para o fim da fila, e
 * a busca que parou continua sozinha, de onde estava. O que não existe fica marcado por 30 dias, ou até "Procurar de novo".
 */
(() => {
  const V = window.V;
  const { u, ui: UI, lib: L, store } = V;
  const MB = 'https://musicbrainz.org/ws/2/';
  const CAA = 'https://coverartarchive.org/release/';
  const IA = 'https://archive.org/cors/mbid-'; // os mesmos arquivos, direto do Internet Archive, se o caminho normal falhar
  const VARIOUS = '89ad4ac3-39f7-470e-963a-56509c546377'; // o "Various Artists" do MusicBrainz, artista das coletâneas
  const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const GAP = 1100; // ms entre pedidos ao MusicBrainz, que aceita em média um por segundo de cada pessoa
  const TRIES = 40; // recusas do mesmo pedido antes de uma pausa (uns 3 minutos)
  const BATCH = 8; // álbuns numa busca
  const LONG = 3500; // letras da busca, já no endereço, no máximo
  const EDITIONS = 6; // edições conferidas por álbum, no máximo
  const REST = 2 * 60000; // quanto esperar para continuar uma busca que parou. Dobra a cada parada seguida, até 16 minutos
  const AGAIN = 30 * 864e5; // quanto esperar para procurar de novo o que não existe
  const MAX_IMG = 6 * 1024 * 1024;

  // error: '', 'cheio' (o MusicBrainz não atendeu), 'fotos' (o arquivo de fotos não atendeu), 'rede' (sem internet) ou
  // 'disco' (sem espaço no aparelho). busy: recusas seguidas do pedido de agora.
  const web = { on: false, running: false, found: 0, total: 0, done: 0, busy: 0, error: '' };
  const fail = (why) => new Error(why);

  /* ---------- pedidos ---------- */
  // Desligar a chave interrompe também a espera.
  const pause = (ms, signal) => new Promise((resolve, reject) => {
    const stop = () => reject(fail('parou'));
    if (signal.aborted) return stop();
    signal.addEventListener('abort', stop, { once: true });
    u.sleep(ms).then(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    });
  });
  // Falha com 'parou', 'ocupado', 'pedido' (o serviço não entendeu), 'nada' (não existe) ou 'fora' (não respondeu).
  const KNOWN = { 400: 'pedido', 404: 'nada', 414: 'pedido', 429: 'ocupado', 503: 'ocupado' };
  async function request(url, signal, image = false) {
    if (signal.aborted) throw fail('parou');
    const timer = new AbortController();
    const cancel = () => timer.abort();
    signal.addEventListener('abort', cancel, { once: true });
    const clock = setTimeout(cancel, image ? 45000 : 20000);
    let why = 'fora';
    try {
      const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: timer.signal });
      if (!r.ok) throw fail(why = KNOWN[r.status] || why);
      if (!image) return (await r.json()) || {};
      if (+r.headers.get('content-length') > MAX_IMG) throw fail(why = 'nada');
      const blob = await r.blob();
      if (!/^image\/(?:jpeg|png|webp)\b/i.test(blob.type) || !blob.size || blob.size > MAX_IMG) throw fail(why = 'nada');
      return blob;
    } catch {
      throw fail(signal.aborted ? 'parou' : why);
    } finally {
      clearTimeout(clock);
      signal.removeEventListener('abort', cancel);
    }
  }
  // Um pedido ao MusicBrainz por vez, insistindo no mesmo. As recusas são avulsas: a próxima tentativa pode passar.
  let next = 0;
  async function ask(path, params, signal) {
    const url = MB + path + '?' + new URLSearchParams({ ...params, fmt: 'json' });
    for (let n = 0; ; ) {
      await pause(Math.max(0, next - Date.now()), signal);
      next = Date.now() + GAP;
      try {
        const data = await request(url, signal);
        busy(0);
        return data;
      } catch (e) {
        if (e.message !== 'ocupado' && e.message !== 'fora') throw e;
        // Sem resposta nenhuma, não adianta insistir tanto.
        n += e.message === 'ocupado' ? 1 : navigator.onLine === false ? TRIES : 10;
        if (n >= TRIES) throw fail('cheio');
        busy(n);
        next = Date.now() + Math.min(5000, GAP + 150 * n);
      }
    }
  }
  function busy(n) {
    if (n === web.busy) return;
    web.busy = n;
    progress();
  }
  // O endereço do Cover Art Archive leva ao Internet Archive. Se a resposta não chegar por ele, vale o direto.
  const archive = (release, path, file, signal, image) => request(CAA + release + path, signal, image).catch((e) => {
    if (e.message === 'parou' || e.message === 'nada') throw e;
    return request(IA + release + '/' + file, signal, image);
  });

  /* ---------- nomes ---------- */
  const low = (s) => u.norm(typeof s === 'string' ? s : '').trim();
  const key = (s) => V.art.nameKey(s || '') || low(s); // sem acento, maiúscula nem pontuação. "÷" também é título
  // O que, num título, fala da edição e não do álbum: "(Deluxe Edition)", "[2011 Remaster]", " - Single", "(Disc 2)".
  // "(Taylor's Version)" e "(Ao Vivo)" ficam: são outros álbuns.
  const EDITION = /\b(?:deluxe|editions?|edicao|edicoes|remaster\w*|expanded|anniversary|aniversario|bonus|explicit|reissue|mono|stereo|soundtrack|trilha sonora|ost|dis[ck]o? ?\d+|cd ?\d+|\d{4} (?:re)?mix)\b|\b(?:album|single|standard|international|original|clean) version\b|^(?:feat|ft|featuring)\b|^(?:single|ep|cd|\d{4})$/;
  const OTHER = /\b(?:live|ao vivo|en vivo|acoustic|acustic[oa]|unplugged|remix\w*|instrumental|karaoke|demos?|vol|volume|part|parte)\b/;
  const aside = (s) => EDITION.test(low(s)) && !OTHER.test(low(s).replace(/\b\d{4} remix\b/, ''));
  // O mesmo, sem parênteses nem traço: "Céu Deluxe Edition", "Céu. Collectors Edition."
  const TAIL = /[\s.,]+(?:(?:super|limited|special|expanded|extended|legacy|collector['’]?s?|\d+(?:st|nd|rd|th)|anniversary) )*(?:(?:deluxe|remaster(?:ed)?)(?: edition| version)?|edition|edi[cç][aã]o (?:especial|deluxe|de luxo|de colecionador|comemorativa))[.!]?$/i;
  function strip(title) {
    let s = title.replace(/\s*[([{]([^()[\]{}]*)[)\]}]/g, (all, t) => (aside(t) ? ' ' : all)).replace(/\s+/g, ' ').trim();
    for (let m; (m = /^(.*\S)(?: [-–—]|:) ([^:–—]+)$/.exec(s)) && aside(m[2]); ) s = m[1];
    return s.replace(TAIL, '').replace(/ EP$/, '') || title;
  }
  const DISC = /\b(?:dis[ck]o?|cd) ?(\d{1,2})\b/;
  // O que a busca precisa saber do álbum da pessoa.
  function about(a) {
    const n = low(a.title);
    const last = a.tracks.reduce((m, id) => Math.max(m, L.tracks.get(id)?.track || 0), a.tracks.length); // ele pode não estar inteiro aqui
    return {
      id: a.id, title: a.title, short: strip(a.title), artist: a.artist, artists: a.artists, year: +a.year || 0, count: a.tracks.length,
      kind: /[-–—([] ?single[)\]]?$/.test(n) ? 'Single' : /[-–—([ ]ep[)\]]?$/.test(n) ? 'EP' : last > 6 ? 'Album' : last > 3 ? 'EP' : 'Single',
      disc: +(DISC.exec(n)?.[1] || 1),
    };
  }

  /* ---------- 1. o grupo: em que álbum do MusicBrainz está o da pessoa ---------- */
  const quote = (s) => '"' + s.replace(/["\\]/g, '\\$&') + '"'; // aspas e barras da pessoa não mudam a busca
  const clause = (d) => `((releasegroup:${quote(d.short)} OR release:${quote(d.title)}) AND ` +
    (d.artists.length ? `(${d.artists.slice(0, 3).map((n) => 'artist:' + quote(n)).join(' OR ')})` : 'arid:' + VARIOUS) + ')';
  const arr = (x) => (Array.isArray(x) ? x : []);
  function mine(g, d) {
    const credits = arr(g['artist-credit']);
    if (!d.artists.length) return credits.some((c) => c.artist?.id === VARIOUS);
    const names = credits.flatMap((c) => [c.name, c.artist?.name, ...arr(c.artist?.aliases).map((x) => x.name)])
      .concat(credits.map((c) => (c.name || '') + (c.joinphrase || '')).join('')).filter((n) => n && typeof n === 'string');
    return names.some((n) => key(n) === key(d.artist) || d.artists.some((who) => V.letras.sameArtist(n, who)));
  }
  // Os títulos de um grupo: o dele, os das edições oficiais, e os mesmos sem o que fala da edição.
  const titles = new WeakMap();
  function titlesOf(g) {
    if (!titles.has(g)) {
      const all = [...new Set(arr(g.releases).filter((r) => r.status === 'Official').map((r) => r.title))].filter((x) => x && typeof x === 'string');
      const own = typeof g.title === 'string' ? g.title : '';
      titles.set(g, [[key(own)], all.map(key), [key(strip(own))], all.map((x) => key(strip(x)))]);
    }
    return titles.get(g);
  }
  const KINDS = { Single: ['Single', 'EP', 'Album'], EP: ['EP', 'Album', 'Single'], Album: ['Album', 'EP'] };
  // Só com o mesmo título e o mesmo artista. Se sobra mais de um (o disco com o nome da banda), decide o ano: sem ele, um CD
  // sem foto é melhor do que o CD errado. exact: ficou dúvida, e só serve uma edição com o mesmo número de músicas.
  function choose(d, list) {
    let best = [];
    let top = Infinity;
    const [full, short] = [key(d.title), key(d.short)];
    for (const g of arr(list)) {
      if (!UUID.test(g.id)) continue;
      const level = titlesOf(g).findIndex((some, i) => some.includes(i < 2 ? full : short));
      const kind = KINDS[d.kind].indexOf(g['primary-type']);
      if (level < 0 || (kind < 0 && g['primary-type'] === 'Single') || !mine(g, d)) continue;
      const rank = 10 * level + (kind < 0 ? 5 : kind);
      if (rank < top) {
        top = rank;
        best = [];
      }
      if (rank === top) best.push(g);
    }
    const first = (g) => parseInt(g['first-release-date'], 10) || 0;
    const far = (g) => (d.year && first(g) ? Math.min(2, Math.abs(first(g) - d.year)) : 2);
    if (best.length < 2) return best.length ? { id: best[0].id, exact: !d.artists.length && far(best[0]) > 1 } : null; // coletâneas repetem títulos
    if (!d.year) return null;
    const extras = (g) => arr(g['secondary-types']).length; // ao vivo, coletânea, remixes...
    const [g] = best.filter((g) => first(g) <= d.year + 1) // o ano das músicas pode ser o de uma reedição, nunca o de antes do disco
      .sort((a, b) => far(a) - far(b) || extras(a) - extras(b) || b.count - a.count);
    return g ? { id: g.id, exact: far(g) > 1 } : null;
  }
  const groups = new Map(); // id do álbum daqui → { id do grupo, exact } ou null. Vale enquanto a Trilha está aberta
  let size = BATCH;
  async function locate(batch, signal) {
    let found;
    try {
      found = await ask('release-group', { query: batch.map(clause).join(' OR '), limit: '100' }, signal);
    } catch (e) {
      if (e.message !== 'pedido' && e.message !== 'nada') throw e;
      size = 1; // algum nome atrapalha a busca: daqui em diante, um álbum por vez
      found = { count: 1 };
    }
    const list = arr(found['release-groups']);
    for (const d of batch) {
      const group = choose(d, list);
      // Vieram só os 100 primeiros, e o deste álbum pode ter ficado de fora: ele será procurado sozinho.
      if (group || batch.length < 2 || !(found.count > list.length)) groups.set(d.id, group);
    }
  }

  /* ---------- 2. as edições em CD, das que mais prometem para as que menos ---------- */
  const isCD = (format) => /CD\b/.test(format) && !/^(?:8cm|VCD|SVCD|Data)/.test(format);
  const isMate = (format) => /^(?:DVD|Blu-ray|HD-DVD|Digital Media)/.test(format); // vem com um CD sem confundir a foto, como o vinil faria
  function rank(list, d, exact) {
    const out = [];
    for (const r of arr(list)) {
      const art = r['cover-art-archive'] || {};
      const extra = art.count - (art.front ? 1 : 0) - (art.back ? 1 : 0);
      const media = arr(r.media).map((m) => String(m.format || ''));
      if (!UUID.test(r.id) || art.darkened || !(extra > 0) || !media.length || !isCD(media[0]) || !media.every((m) => isCD(m) || isMate(m))) continue;
      const songs = r.media.map((m) => m['track-count'] || 0);
      const whole = songs[0] === d.count || songs.reduce((s, n) => s + n, 0) === d.count;
      if (exact && !whole) continue;
      // Com três fotos a mais, quase sempre uma é a do disco. O resto escolhe a edição mais parecida com a da pessoa.
      const score = (extra > 2 ? 4 : extra) + (whole ? 2 : 0) + (key(r.title) === key(d.title) ? 2 : 0) +
        (d.year && parseInt(r.date, 10) === d.year ? 2 : 0) + (media.every(isCD) ? 1 : 0) - (media[0] === 'CD-R' ? 3 : 0);
      out.push({ id: r.id, score, extra });
    }
    return out.sort((a, b) => b.score - a.score || b.extra - a.extra).slice(0, EDITIONS).map((r) => r.id);
  }

  /* ---------- 3. a foto do disco ---------- */
  // Um exemplar de biblioteca, com adesivo, ou o disco errado da caixa só entram se nenhuma edição tiver coisa melhor (weak).
  const WORN = /\b(?:stickers?|adesivo|library|biblioteca|stamp(?:ed)?|carimbo|signed|autograph\w*)\b/;
  // Ficam de fora as ampliações do miolo (matriz), o lado de baixo e as outras mídias da caixa.
  const NOTES = /\b(?:matrix|matriz|runout|ifpi|mou?ld|hub|back|reverse|verso|dvd|blu-?ray|vinyl|vinil|lp|side [ab]|lado [ab])\b/;
  function photos(images, d) {
    const out = [];
    for (const x of arr(images)) {
      const types = arr(x.types);
      const note = low(x.comment);
      if (!x.approved || x.front || x.back || !types.includes('Medium') || !/^\d{1,18}$/.test(x.id) || NOTES.test(note) || types.some((t) => /^(?:Matrix|Raw)/.test(t))) continue;
      out.push({ id: x.id, rank: (WORN.test(note) ? 4 : 0) + (+(DISC.exec(note)?.[1] || 1) === d.disc ? 0 : 2) + (types.length > 1 ? 1 : 0) });
    }
    return out.sort((a, b) => a.rank - b.rank).slice(0, 3).map((x) => ({ id: x.id, weak: x.rank > 1 }));
  }
  // Os endereços são montados só com ids. A lista também traz links, que podem ser HTTP.
  const download = (release, id, px, signal) => archive(release, `/${id}-${px}.jpg`, `mbid-${release}-${id}_thumb${px}.jpg`, signal, true);
  async function photo(release, id, signal) {
    const blob = await download(release, id, 1200, signal).catch((e) => {
      if (e.message !== 'nada') throw e;
      return download(release, id, 500, signal);
    });
    const img = await L.decodeImage(blob);
    if (!img) return null;
    try {
      const disc = V.rotulo.discIn(img);
      const image = disc && await L.scaled(img, 1080);
      return image ? { image, disc, release } : null;
    } finally {
      img.close?.();
    }
  }
  async function find(d, group, signal) {
    const { releases } = await ask('release', { 'release-group': group.id, inc: 'media', status: 'official', limit: '100' }, signal);
    let misses = 0;
    let spare = null;
    for (const release of rank(releases, d, group.exact)) {
      try {
        const { images } = await archive(release, '', 'index.json', signal);
        for (const { id, weak } of photos(images, d)) {
          if (weak && spare) continue;
          const got = await photo(release, id, signal);
          if (got && !weak) return got;
          spare = spare || got;
        }
      } catch (e) {
        if (e.message === 'parou') throw e;
        if (e.message !== 'nada' && ++misses > 1) break;
      }
    }
    if (misses && !spare) throw fail('fotos');
    return spare || { image: null };
  }

  /* ---------- a fila ---------- */
  const kvKey = (id) => 'cd-web:' + id;
  const cached = (id) => store.kv(kvKey(id), null);
  const late = new Map(); // álbuns que ficaram para depois → quantas vezes. Com três, só ao abrir a Trilha de novo
  const named = (a) => !a.loose && a.title && a.title.length <= 200 && a.artist && a.artist.length <= 200 && a.artist !== L.UNKNOWN &&
    a.tracks.some((id) => L.tracks.get(id)?.src !== 'demo');
  // Uma escolha da pessoa ou a foto do arquivo já resolvem o álbum. O que versões até a 1.9.23 guardaram (sem v) é conferido:
  // nelas, a foto podia ser a do miolo do disco, e "não existe" vinha de uma busca bem mais curta.
  async function todo(force) {
    const read = async (from) => new Map((await store.range('kv', from, from + '\uffff')).map((r) => [r.k.slice(from.length), r.v]));
    const [saved, own] = await Promise.all([read('cd-web:'), read('cd-print:album:')]);
    const all = [...L.albums.values()].filter(named);
    for (const id of late.keys()) if (!L.albums.has(id)) late.delete(id);
    const queue = [];
    let found = 0;
    for (const a of all) {
      const was = saved.get(a.id);
      if (own.has(a.id) || L.tracks.get(V.rotulo.edition(a, false).discTrack)?.discPicture) continue;
      if (was?.image && was.v) found++;
      else if ((!was?.v || force || Date.now() - was.at > AGAIN) && !(late.get(a.id) > 2)) queue.push({ a, was });
    }
    queue.sort((x, y) => (late.get(x.a.id) || 0) - (late.get(y.a.id) || 0) || y.a.plays - x.a.plays || y.a.added - x.a.added);
    Object.assign(web, { total: all.length, done: all.length - queue.length, found });
    progress();
    return queue;
  }
  async function save(a, got, signal) {
    if (!L.albums.has(a.id)) return;
    try {
      await store.put('kv', { k: kvKey(a.id), v: { ...got, at: Date.now(), v: 2 } });
    } catch {
      throw fail('disco');
    }
    if (got.image && !signal.aborted) web.found++; // parada e ligada de novo no meio, a contagem nova já traz esta (todo)
  }
  async function one({ a, was }, queue, signal) {
    const data = V.rotulo.edition(a, false);
    const print = V.rotulo.keyOf(data);
    if (await store.kv(print, null) || await V.rotulo.hasOriginal(data)) return;
    const old = was?.image && await L.decodeImage(was.image);
    const disc = old && V.rotulo.discIn(old);
    old?.close?.();
    if (disc) return save(a, { image: was.image, release: was.release, disc }, signal);
    const d = about(a);
    if (!groups.has(a.id)) {
      // Os próximos da fila vão na mesma busca.
      const batch = [d];
      let room = LONG - encodeURIComponent(clause(d)).length;
      for (const { a: b } of queue) {
        if (batch.length >= size) break;
        if (groups.has(b.id)) continue;
        const other = about(b);
        room -= encodeURIComponent(clause(other)).length + 8;
        if (room < 0) break;
        batch.push(other);
      }
      await locate(batch, signal);
      if (!groups.has(a.id)) await locate([d], signal);
    }
    const group = groups.get(a.id);
    const got = group ? await find(d, group, signal) : { image: null };
    if (signal.aborted) throw fail('parou');
    await save(a, got, signal);
    if (got.image || old) V.rotulo.updated(print);
  }
  // O CD à vista na coleção passa na frente, e depois o que toca.
  function pick(queue) {
    const box = V.fluxo.encarte?.selected();
    for (const id of [box?.type === 'album' && box.id, L.albumOf.get(V.player.current)]) {
      const at = id ? queue.findIndex((x) => x.a.id === id) : -1;
      if (at >= 0) return queue.splice(at, 1)[0];
    }
    return queue.shift();
  }

  let controller;
  let retry;
  let later = false; // a biblioteca mudou durante a busca
  let rests = 0; // paradas seguidas, sem nenhum álbum resolvido no meio
  const idle = () => V.copia?.dormant || !web.on;
  async function run(force = false) {
    if (idle() || web.running) return;
    clearTimeout(retry);
    controller = new AbortController();
    const { signal } = controller;
    Object.assign(web, { running: true, busy: 0, error: '' });
    if (force) {
      groups.clear();
      late.clear();
    }
    let misses = 0;
    try {
      do {
        later = false;
        const queue = await todo(force);
        force = false;
        while (queue.length && !later) {
          if (signal.aborted || idle()) return;
          const item = pick(queue);
          try {
            if (L.albums.has(item.a.id)) await one(item, queue, signal);
            if (signal.aborted) return;
            late.delete(item.a.id);
            misses = rests = 0;
            web.done++;
            progress();
          } catch (e) {
            if (/^(?:parou|cheio|disco)$/.test(e.message)) throw e;
            late.set(item.a.id, (late.get(item.a.id) || 0) + 1);
            if (++misses > 2) throw e;
          }
        }
      } while (later && !signal.aborted);
      if ([...late.values()].some((n) => n < 3)) throw fail('fotos');
    } catch (e) {
      if (signal.aborted) return;
      web.error = e.message === 'disco' ? 'disco' : navigator.onLine === false ? 'rede' : e.message === 'cheio' ? 'cheio' : 'fotos';
      if (web.error !== 'disco') retry = setTimeout(() => void run(), REST * 2 ** Math.min(3, rests++));
    } finally {
      if (!signal.aborted) {
        web.running = false;
        web.busy = 0;
        progress();
      }
    }
  }

  /* ---------- Ajustes ---------- */
  function statusText() {
    if (!web.on) return 'O Modo CD usa o rótulo do arquivo ou cria um com a capa do álbum.';
    if (web.running) {
      if (!web.total) return 'Procurando…';
      return `Procurando: ${u.num(web.done)} de ${u.num(web.total)}. ${u.plural(web.found, 'rótulo encontrado', 'rótulos encontrados')}.` +
        (web.busy > 4 ? ' O MusicBrainz está cheio agora, e a Trilha insiste até conseguir.' : '');
    }
    if (web.error === 'disco') return 'A busca parou: não há espaço no aparelho para guardar os rótulos.';
    const left = web.total - web.done;
    const rest = left > 0 ? ` ${left === 1 ? 'Falta' : 'Faltam'} ${u.plural(left, 'álbum', 'álbuns')}.` : '';
    if (web.error === 'rede') return 'Sem internet agora. A busca continua quando a conexão voltar.' + rest;
    if (web.error) return `${web.error === 'fotos' ? 'O arquivo de fotos não respondeu' : 'O MusicBrainz está cheio agora'}. A busca continua sozinha daqui a alguns minutos, de onde parou.${rest}`;
    if (!web.total) return 'Adicione seus álbuns para procurar rótulos de CD.';
    return `${web.found ? u.plural(web.found, 'rótulo encontrado', 'rótulos encontrados') : 'Nenhum rótulo encontrado'} em ${u.plural(web.total, 'álbum', 'álbuns')}. Os outros CDs mantêm a arte do arquivo ou da capa.`;
  }
  const againText = () => (web.error && web.error !== 'disco' ? 'Tentar agora' : 'Procurar de novo');
  function progress() {
    const status = document.getElementById('cd-status');
    if (!status) return;
    status.setAttribute('aria-live', web.running ? 'off' : 'polite');
    status.textContent = statusText();
    const again = document.getElementById('cd-again');
    again.hidden = !web.on || web.running;
    again.textContent = againText();
  }
  function stop() {
    clearTimeout(retry);
    controller?.abort();
    Object.assign(web, { running: false, busy: 0, error: '' });
    later = false;
    rests = 0;
    progress();
  }
  function setOn(on) {
    web.on = on && V.art.available;
    UI.settings.webCD = web.on;
    UI.saveSettings();
    stop();
    late.clear(); // ligar de novo é pedir para tentar tudo
    V.rotulo.updated();
    if (web.on) void run();
  }
  // O botão continua a busca que parou. Com ela terminada, procura de novo o que não existia.
  const again = () => run(!web.error || web.error === 'disco');
  function start() {
    const soon = u.debounce(() => {
      if (!web.on || L.importing) return;
      if (web.running) later = true;
      else if (!web.error) void run(); // parada, ela já tem hora para continuar
    }, 4000);
    V.on('library', () => {
      if (L.tracks.size) return soon();
      Object.assign(web, { found: 0, total: 0, done: 0 });
      groups.clear();
      late.clear();
      stop();
    });
    addEventListener('online', () => {
      if (web.error && web.error !== 'disco') void run();
    });
    soon();
  }
  V.rotulo.web = Object.assign(web, { start, setOn, run, again, againText, statusText, cached, strip, about, choose, rank, photos });
})();
