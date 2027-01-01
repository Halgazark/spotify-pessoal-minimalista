/* Trilha · repetidas.js
 * A mesma música em mais de um arquivo: o álbum adicionado de novo por outra pasta, arquivos renomeados, MP3 e FLAC
 * lado a lado. A biblioteca mostra uma de cada (library.js, fold); as outras esperam em L.spare.
 *
 * Aqui ficam as regras (quais são a mesma, qual delas aparece) e a limpeza. A cópia idêntica, conferida byte a byte, sai
 * sozinha da Trilha (pedido do dono do app). A que é a mesma música em outro arquivo fica guardada até a pessoa apagar
 * (Ajustes, "Músicas repetidas"). Os arquivos de uma pasta vinculada nunca são tocados.
 *
 * Marcas de uma música (track): solo = a pessoa disse que não é repetida; e, nas que vieram de outro aparelho (sync.js),
 * old = o arquivo não existe mais lá, own = a pessoa também tinha posto a música aqui, as = o id que ela tem lá agora.
 */
(() => {
  const V = window.V;
  const { u, store } = V;
  const L = V.lib;

  /* ---------- quais são a mesma ---------- */
  // O título sem o que muda de um arquivo para outro: acento, maiúscula, pontuação e a participação ("(feat. Fulano)").
  const GUEST = /[([]\s*(?:feat\.?|ft\.|featuring|part\.)\s+([^)\]]+)[)\]]|\s(?:feat\.|ft\.|featuring)\s+([^()[\]]+)$/gi;
  const NUMBER = /^\s*(?:\d+|[IVXLC]+)\s*$/; // "(Part. 2)" é do título
  function bare(title) {
    const s = u.norm(String(title || '').replace(GUEST, (m, a, b) => (NUMBER.test(a || b) ? m : ' ')));
    return s.replace(/[^\p{L}\p{N}\p{M}]+/gu, '') || s;
  }
  // row: só se comparam as de mesmo álbum e mesmo título. home: o álbum dentro da pasta dele ('' sem álbum). Os textos de
  // uma música nunca mudam no lugar (library.js), então ficam guardados junto dela.
  const memo = new WeakMap();
  function tag(t) {
    let m = memo.get(t);
    if (!m) memo.set(t, (m = { row: u.norm(t.album) + '\n' + bare(t.title), home: t.album ? u.norm(t.album) + '|' + L.dirKey(t.path) : '' }));
    return m;
  }
  const names = (t) => L.artistsOf(t).map(u.norm);
  // Quantos segundos os dois arquivos podem diferir. Cada programa mede de um jeito, e a duração de um MP3 sem cabeçalho é
  // estimada: com o mesmo número no mesmo álbum e na mesma pasta, quase tudo já está provado. Sem o número, ou com um
  // título que não diz nada ("Faixa 1"), o tempo é quase a única prova.
  const NOTHING = /^(?:faixa|track|titulo|semtitulo|title|untitled|audio|musica)?\d*$/;
  function slack(a, b) {
    const long = Math.max(a.duration, b.duration);
    if (!a.album || NOTHING.test(bare(a.title))) return 1;
    if (!(a.track > 0 && b.track > 0)) return 2;
    return tag(a).home === tag(b).home ? Math.max(10, long * 0.1) : Math.max(3, long * 0.03);
  }
  // Estas duas, com o mesmo título e o mesmo álbum (ou nenhuma com álbum), são a mesma música?
  function same(a, b) {
    if (a.solo || b.solo) return false; // a pessoa disse que são diferentes
    if ((a.disc || 1) !== (b.disc || 1) || (a.track && b.track && a.track !== b.track)) return false;
    const size = a.size > 0 && a.size === b.size;
    const [x, y] = [names(a), names(b)];
    if (x.length && y.length && !x.some((n) => y.includes(n))) return false;
    if ((!x.length || !y.length) && !a.album && !size) return false;
    if (a.duration > 0 && b.duration > 0) return Math.abs(a.duration - b.duration) <= slack(a, b);
    return size || (!!a.album && a.track > 0 && b.track > 0);
  }
  // Um arquivo novo é a mesma música que já está aqui?
  const like = (a, b) => tag(a).row === tag(b).row && same(a, b);

  /* ---------- qual delas aparece ---------- */
  // A qualidade em um número. Sem perda, vale a do arquivo (16 bits/44,1 kHz: 1016). Com perda, a taxa em degraus de
  // 32 kbps, com o desconto dos formatos que soam melhor que o MP3 na mesma taxa: uma diferença pequena não conta.
  const GAIN = { Opus: 1.5, AAC: 1.25, Vorbis: 1.25 };
  const grade = (t) => (t.lossless ? 1000 + Math.round(((t.bits || 16) * (t.sampleRate || 44100)) / 44100) : Math.round(((t.bitrate || 0) * (GAIN[t.codec] || 1)) / 32000));
  // Primeiro a que toca agora e a de melhor qualidade. Depois a guardada na Trilha, que não depende da pasta; a que veio
  // do outro aparelho, para os dois falarem do mesmo arquivo; e a da pasta mais completa. O resto só desempata, igual em
  // qualquer aparelho.
  const plays = (t) => L.available(t) && L.playable(t);
  const order = (size, leaving) => (a, b) =>
    leaving.has(a.id) - leaving.has(b.id) ||
    plays(b) - plays(a) ||
    !!(a.old && !a.own) - !!(b.old && !b.own) ||
    grade(b) - grade(a) ||
    (b.src === 'blob') - (a.src === 'blob') ||
    !!b.from - !!a.from ||
    (size.get(tag(b).home) || 0) - (size.get(tag(a).home) || 0) ||
    !!b.track - !!a.track ||
    !!b.cover - !!a.cover ||
    (b.mtime || 0) - (a.mtime || 0) ||
    (b.size || 0) - (a.size || 0) ||
    (a.id < b.id ? -1 : 1);

  /* Separa as cópias. list: as músicas; leaving: ids que estão de saída, e só aparecem se não houver outra.
   * Devolve Map: id da cópia → id da que aparece.
   * Na mesma pasta basta ser a mesma música. Em pastas diferentes, dois álbuns de mesmo nome só viram um quando pelo menos
   * metade das músicas do menor está nos dois e os anos não se contradizem: duas coletâneas "Grandes Sucessos" continuam
   * separadas. */
  const MANY = 64; // um título repetido demais ("Faixa 1", sem tags) não prova nada: aí só se comparam os do mesmo tamanho
  function find(list, leaving = new Set()) {
    const twin = new Map();
    const rows = new Map();
    for (const t of list) {
      if (t.src === 'demo') continue;
      const k = tag(t).row;
      const r = rows.get(k);
      if (!r) rows.set(k, t);
      else if (Array.isArray(r)) r.push(t);
      else rows.set(k, [r, t]);
    }
    let many = [...rows.values()].filter(Array.isArray);
    if (!many.length) return twin;
    many = many.flatMap((r) => {
      if (r.length <= MANY) return [r];
      const by = new Map();
      for (const t of r) if (t.size > 0) by.has(t.size) ? by.get(t.size).push(t) : by.set(t.size, [t]);
      return [...by.values()].filter((x) => x.length > 1 && x.length <= MANY); // sem este limite, a conta cresce ao quadrado
    });
    const size = new Map(); // quantas músicas cada pasta tem do álbum
    for (const t of list) size.set(tag(t).home, (size.get(tag(t).home) || 0) + 1);
    const by = order(size, leaving);
    // Da melhor para a pior: cada uma é cópia da primeira que for a mesma, ou vai para a frente.
    const fold = (r, ok) => {
      const front = [];
      for (const t of r.sort(by)) {
        const f = front.find((x) => ok(x, t));
        if (f) twin.set(t.id, f.id);
        else front.push(t);
      }
      return front;
    };
    const fronts = [];
    for (const r of many) {
      const f = fold(r, (a, b) => tag(a).home === tag(b).home && same(a, b));
      for (const t of r) if (twin.has(t.id)) size.set(tag(t).home, size.get(tag(t).home) - 1);
      if (f.length > 1) fronts.push(f);
    }
    // Entre pastas.
    const pair = (a, b) => [tag(a).home, tag(b).home].sort().join('\n');
    const other = (a, b) => tag(a).home !== tag(b).home && same(a, b) && !(a.year && b.year && a.year !== b.year);
    const met = new Map(); // duas pastas → quantas músicas estão nas duas
    for (const f of fronts) {
      const here = new Set();
      f.forEach((a, i) => f.slice(i + 1).forEach((b) => a.album && other(a, b) && here.add(pair(a, b))));
      for (const k of here) met.set(k, (met.get(k) || 0) + 1);
    }
    const joined = (a, b) => (met.get(pair(a, b)) || 0) * 2 >= Math.min(size.get(tag(a).home), size.get(tag(b).home));
    for (const f of fronts) fold(f, (a, b) => !!a.album && other(a, b) && joined(a, b));
    // A cópia de uma que virou cópia vai direto para a que aparece.
    for (const [id, to] of twin) {
      let x = to;
      while (twin.has(x)) x = twin.get(x);
      twin.set(id, x);
    }
    return twin;
  }

  /* ---------- a limpeza ---------- */
  const BLOCK = 1 << 20;
  // Os dois arquivos são iguais, do primeiro ao último byte?
  async function equal(a, b) {
    if (!a || !b || !a.size || a.size !== b.size) return false;
    for (let i = 0; i < a.size; i += BLOCK) {
      const [x, y] = await Promise.all([a, b].map((f) => f.slice(i, i + BLOCK).arrayBuffer()));
      if (x.byteLength !== y.byteLength) return false;
      const n = x.byteLength >> 2;
      const [p, q] = [new Uint32Array(x, 0, n), new Uint32Array(y, 0, n)];
      for (let k = 0; k < n; k++) if (p[k] !== q[k]) return false;
      const [r, s] = [new Uint8Array(x, n * 4), new Uint8Array(y, n * 4)];
      for (let k = 0; k < r.length; k++) if (r[k] !== s[k]) return false;
    }
    return true;
  }
  // O mesmo som, com outras etiquetas? Corrigir o nome ou a capa muda o começo ou o fim do arquivo, e empurra o resto sem mexer
  // nele: pedaços do meio de a aparecem em b, todos com o mesmo desvio. Um trecho sem variação (silêncio) não prova nada.
  async function sameSound(a, b) {
    if (a.size > b.size) [a, b] = [b, a]; // as amostras saem do menor: o que o maior tem a mais pode ser uma capa
    const SIZE = 192;
    const bits = [];
    for (let k = 2; k <= 8 && bits.length < 5; k++) {
      const at = Math.floor((a.size * k) / 10);
      const x = new Uint8Array(await a.slice(at, at + SIZE).arrayBuffer());
      if (x.length === SIZE && new Set(x).size >= 24) bits.push({ at, x });
    }
    if (bits.length < 3) return false;
    const fits = (x, y, p) => {
      for (let i = 0; i < SIZE; i++) if (x[i] !== y[p + i]) return false;
      return true;
    };
    const reach = Math.min(b.size - a.size, 16e6) + 4 * BLOCK; // o quanto uma capa nova empurra o som
    for (const { at, x } of bits.slice(0, 2)) {
      const from = Math.max(0, at - reach);
      const y = new Uint8Array(await b.slice(from, at + reach + SIZE).arrayBuffer());
      for (let p = y.indexOf(x[0]); p >= 0 && p <= y.length - SIZE; p = y.indexOf(x[0], p + 1)) {
        if (!fits(x, y, p)) continue;
        let n = 0;
        for (const o of bits) {
          const q = o.at + from + p - at;
          if (q >= 0 && fits(o.x, new Uint8Array(await b.slice(q, q + SIZE).arrayBuffer()), 0)) n++;
        }
        if (n > bits.length / 2) return true;
      }
    }
    return false;
  }
  /* O arquivo de um endereço tem agora outro conteúdo: ainda é a mesma música, corrigida ou trocada por uma cópia melhor, ou é
   * outra que calhou de ter o mesmo endereço? Duas pastas "CD1" de álbuns diferentes chegam à Trilha com os mesmos nomes, porque
   * o navegador não conta o que há acima da pasta escolhida (2.8.8).
   * was: a ficha daqui; now: o que o arquivo novo diz; kept: o áudio de antes, ou null se ele não existe mais; linked: uma
   * pasta vinculada, onde o endereço é mesmo um só no disco. Na dúvida, numa cópia, são duas, e ninguém perde nada. */
  async function follows(was, now, file, kept, linked) {
    if (!NOTHING.test(bare(now.title))) {
      if (like({ ...was, solo: 0 }, now)) return true;
      // Artista, álbum, número e título iguais, e outra duração: a mesma música, noutra gravação (um arquivo cortado, ou ao vivo).
      const who = (t) => names(t).sort().join('\n');
      const nums = (t) => [t.disc || 1, t.track || 0].join();
      if (now.album && who(now) && tag(was).row === tag(now).row && who(was) === who(now) && nums(was) === nums(now)) return true;
    }
    if (kept) return sameSound(file, kept);
    const gap = was.duration > 0 && now.duration > 0 ? Math.abs(was.duration - now.duration) : NaN;
    if (linked) return bare(was.title) === bare(now.title) || !(gap > Math.max(3, was.duration * 0.03));
    return gap <= 0.05 && was.codec === now.codec && was.sampleRate === now.sampleRate && was.channels === now.channels;
  }
  const audio = async (t) => ((await store.get('media', t.id).catch(() => null)) || {}).blob || null;
  const unlike = new WeakMap(); // duas já comparadas e diferentes: não lê de novo a cada mudança da biblioteca
  // Outra cópia da Trilha tem a vez (copias.js), ou músicas ainda estão entrando: depois.
  const wait = () => !!(L.importing || (V.copia && (V.copia.mute || V.copia.dormant)) || (V.sync && V.sync.receiving));

  // Apaga da Trilha as cópias idênticas a outra que fica, uma de cada vez, e só depois de ler as duas inteiras. A que veio
  // de outro aparelho e não existe mais nem lá sai sem isto: foi trocada pela que está à vista.
  async function clean() {
    const out = { n: 0, bytes: 0 };
    const rows = new Map();
    for (const [id, to] of L.twin) rows.has(to) ? rows.get(to).push(id) : rows.set(to, [to, id]);
    for (const ids of rows.values()) {
      const kept = [];
      for (const id of ids) {
        if (wait()) return out;
        const t = L.any(id);
        if (!t || t.src !== 'blob') continue;
        let twin = !!(t.old && t.from && !t.own && L.spare.has(id));
        for (const x of twin ? [] : kept) {
          // Uma releitura cria outra ficha, mesmo quando mantém o id e o tamanho.
          if (x.size !== t.size || unlike.get(x)?.has(t)) continue;
          twin = await equal(await audio(x), await audio(t));
          if (twin) twin = L.any(x.id) === x && L.any(id) === t; // enquanto lia, uma delas pode ter saído
          else {
            if (!unlike.has(x)) unlike.set(x, new WeakSet());
            unlike.get(x).add(t);
          }
          if (!twin) continue;
          if (x.from && (!t.from || t.own)) {
            // Primeiro garanta a posse na cópia que fica. Se a gravação falhar, preserve as duas.
            x.own = 1;
            delete x.old;
            await store.put('tracks', x);
            if (wait() || L.any(x.id) !== x || L.any(id) !== t) return out;
          }
          break;
        }
        if (!twin) kept.push(t);
        else if (await L.dropCopies([id])) (out.n++, (out.bytes += t.size));
      }
    }
    return out;
  }
  let busy = false;
  const soon = u.debounce(async () => {
    if (busy || !L.spare.size) return;
    if (wait()) return soon();
    busy = true;
    const r = await clean().catch((e) => (console.warn('Trilha: músicas repetidas', e), { n: 0, bytes: 0 }));
    busy = false;
    const later = wait();
    if (r.n || !later) V.emit('repetidas', r);
    if (later) soon();
  }, 4000);
  function start() {
    V.on('library', () => L.spare.size && soon());
    soon();
  }

  V.repetidas = { find, same, like, grade, equal, sameSound, follows, clean, start, home: (t) => tag(t).home };
})();
