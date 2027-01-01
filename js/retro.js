/* Trilha · retro.js
 * Diário de escuta e as contas da Retrospectiva, feitas aqui mesmo: nada sai do navegador.
 *
 * Diário: cada música que conta como ouvida (regra em player.js) vira um registro no store kv.
 *   chave  "play:<momento em ms, 13 dígitos>:<id da música>"  (ordem das chaves = ordem no tempo)
 *   valor  { id, at, s, ti, ar, al }
 *          at          quando contou (ms; o mesmo valor de track.lastPlayed e do L.history)
 *          s           segundos ouvidos de fato; cresce enquanto a música toca
 *          ti, ar, al  título, artistas (lista) e álbum daquele momento, para a retrospectiva
 *                      continuar certa mesmo se a música sair da biblioteca
 * O diário só é lido do banco quando alguém precisa dele (load) e depois fica em memória (R.log).
 * As funções de conta (summarize, periods, bounds...) são puras e testadas em tests/retro.test.mjs.
 */
(() => {
  const V = window.V;
  const { u, store } = V;
  const L = V.lib;

  const PRE = 'play:';
  const LO = PRE;
  const HI = PRE + '\uffff';
  const DROP = 'retro:apagar'; // até que momento apagar, enquanto isso não terminou: uma falha do banco não traz nada de volta (2.8.8)
  const DAY = 864e5;
  const keyOf = (e) => PRE + String(e.at).padStart(13, '0') + ':' + e.id;
  const snap = (t) => ({ ti: t.title || '', ar: L.splitArtists(t), al: t.album || '' });
  const byTime = (a, b) => a.at - b.at;

  const R = { log: null }; // null até a primeira leitura
  let loading = null;
  let current = null; // registro da música que está tocando agora
  let told = 0; // segundos de current já avisados no evento 'listen' (sync.js manda para o outro aparelho)
  const fresh = []; // registros criados antes de o diário ser lido (objetos vivos)
  const dirty = new Map();
  let timer = 0;

  /* ---------- gravação ---------- */
  const save = (list) => list.length ? store.putMany('kv', list.map((e) => ({ k: keyOf(e), v: e }))) : Promise.resolve();
  const write = (list) => save(list).catch(() => {});

  const text = (x, max) => (typeof x === 'string' ? x.slice(0, max) : '');
  // Registro conferido (vindo do banco ou de um backup), ou null se não servir.
  function clean(v) {
    if (!v || typeof v.id !== 'string' || !v.id || v.id.length > 200) return null;
    const at = Math.round(+v.at);
    if (!(at > 0 && at < Date.now() + DAY)) return null;
    return {
      id: v.id,
      at,
      s: Math.max(0, Math.min(86400, Math.round(+v.s) || 0)),
      ti: text(v.ti, 300),
      ar: Array.isArray(v.ar) ? v.ar.filter((a) => typeof a === 'string' && a).slice(0, 12).map((a) => a.slice(0, 200)) : [],
      al: text(v.al, 300),
    };
  }

  // O player chama start quando a música conta como ouvida, progress enquanto ela toca
  // e end quando ela acaba ou troca. at é o mesmo momento gravado por L.countPlay.
  function start(id, secs, at) {
    const t = L.tracks.get(id);
    if (!t || R.clearing) return null;
    end();
    const e = { id, at: at || Date.now(), s: Math.round(secs || 0), ...snap(t) };
    current = e;
    told = e.s;
    if (R.log) R.log.push(e);
    else fresh.push(e);
    write([e]);
    V.emit('listen', e);
    return e;
  }
  function progress(secs) {
    const e = current;
    const s = Math.round(secs || 0);
    if (!e || s <= e.s) return;
    e.s = s;
    dirty.set(keyOf(e), e);
    if (!timer) timer = setTimeout(flush, 15000);
  }
  function flush() {
    clearTimeout(timer);
    timer = 0;
    if (!dirty.size || R.clearing) return;
    const list = [...dirty.values()];
    dirty.clear();
    write(list);
  }
  // No fim da audição, o tempo ouvido de fato vai de novo para o outro aparelho (se cresceu bem).
  function end() {
    flush();
    if (current && current.s >= told + 5) V.emit('listen', current);
    current = null;
  }
  // A audição em andamento (o registro que progress atualiza), ou null.
  const live = () => current;
  // A página recarregou no meio de uma música que já tinha contado: a mesma audição continua,
  // sem contar de novo. O player guarda { id, at, s } no estado salvo e chama isto ao retomar.
  function resume(id, at, secs) {
    end();
    const t = L.tracks.get(id);
    if (!t || !(at > 0)) return null;
    let e = (R.log || fresh).find((x) => x.at === at && (x.id === id || L.shown(x.id) === id));
    if (!e && R.log) return null; // não está no diário (foi apagado): não volta
    if (!e) fresh.push((e = { id, at, s: 0, ...snap(t) })); // load junta com o registro do banco
    e.s = Math.max(e.s, Math.round(secs || 0));
    current = e;
    told = e.s;
    return e;
  }

  /* ---------- leitura ---------- */
  function load() {
    if (R.log) return Promise.resolve(R.log);
    if (!loading) {
      loading = (async () => {
        try {
          // Uma leitura que falhou não vira um diário vazio guardado em memória.
          // O backup precisa falhar junto, e a próxima tentativa deve ler o banco de novo.
          const late = (owed = +(await store.kv(DROP, 0)) || 0);
          if (late) await wipe(late);
          const recs = await store.range('kv', LO, HI);
          const map = new Map();
          for (const r of recs) {
            const e = r && clean(r.v);
            if (e && e.at > late) map.set(r.k, e);
          }
          // Uma vez só: quem já usava a versão 1.0 tem o histórico recente (até 300 músicas).
          // O que tocou nesta página (fresh) também está no histórico, com o tempo certo: fica de fora.
          if (!(await store.kv('retroSeeded', false, true))) {
            const skip = new Set(fresh.map(keyOf));
            const seed = [];
            for (const h of L.history) {
              const t = h && L.tracks.get(h.id);
              if (!t || !(h.at > 0)) continue;
              const e = { id: h.id, at: h.at, s: Math.round(Math.min(t.duration || 0, 1200)), ...snap(t) };
              const k = keyOf(e);
              if (!map.has(k) && !skip.has(k)) map.set(k, e), seed.push(e);
            }
            await save(seed);
            await store.setKv('retroSeeded', true);
          }
          // Depois do último await: o que tocou durante a leitura entra como objeto vivo
          // (é ele que continua crescendo), com o maior tempo entre ele e o do banco.
          for (const e of fresh.splice(0)) {
            const old = map.get(keyOf(e));
            if (old && old.s > e.s) e.s = old.s;
            map.set(keyOf(e), e);
          }
          R.log = [...map.values()].sort(byTime);
          return R.log;
        } finally {
          loading = null;
        }
      })();
    }
    return loading;
  }

  /* ---------- apagar ---------- */
  // Apaga do banco o que é de até t. Devolve false se ele não deixou, nem na segunda vez.
  let owed = 0; // o que ficou por apagar
  const wipe = (t) => {
    const go = () => store.delRange('kv', LO, PRE + String(Math.floor(t)).padStart(13, '0') + ':\uffff');
    return go().catch(go).then(() => store.del('kv', DROP)).then(() => ((owed = 0), true), () => false);
  };
  // As chamadas podem vir do backup e de vários aparelhos ao mesmo tempo.
  let lastWrite = Promise.resolve();
  function serial(fn) {
    const next = lastWrite.then(fn);
    lastWrite = next.catch(() => {});
    return next;
  }
  async function clear(erase = () => store.delRange('kv', LO, HI)) {
    if (loading) await loading.catch(() => {});
    R.clearing = true;
    try {
      await erase();
    } catch (e) {
      if (dirty.size && !timer) timer = setTimeout(flush, 15000);
      throw e;
    } finally {
      R.clearing = false;
    }
    clearTimeout(timer);
    timer = 0;
    dirty.clear();
    current = null;
    fresh.length = 0;
    if (R.log) R.log = [];
    V.emit('listens-cleared'); // o player esquece a audição que retomaria depois de recarregar
  }
  // Tira do diário as músicas dadas (os exemplos, quando saem da biblioteca).
  async function forget(ids) {
    const gone = new Set(ids);
    if (!gone.size) return;
    const drop = () => {
      if (current && gone.has(current.id)) current = null;
      for (const [k, e] of dirty) if (gone.has(e.id)) dirty.delete(k);
      for (let i = fresh.length - 1; i >= 0; i--) if (gone.has(fresh[i].id)) fresh.splice(i, 1);
      if (R.log) R.log = R.log.filter((e) => !gone.has(e.id));
    };
    if (loading) await loading.catch(() => {});
    drop();
    const recs = await store.range('kv', LO, HI).catch(() => []);
    await store.delMany('kv', recs.filter((r) => r && r.v && gone.has(r.v.id)).map((r) => r.k)).catch(() => {});
    // Uma leitura do diário que começou no meio do caminho pode ter trazido os registros de volta.
    if (loading) await loading.catch(() => {});
    drop();
  }

  /* ---------- backup ---------- */
  async function exportData() {
    flush();
    return (await load()).map((e) => ({ ...e }));
  }
  // Junta os registros de um backup ao diário. map: id no backup → id aqui. Aceita também o
  // histórico de um backup da versão 1.0 ({ id, at }), completando com a música da biblioteca.
  async function importData(list, map) {
    const log = await load();
    const have = new Set(log.map(keyOf));
    const add = [];
    for (const raw of Array.isArray(list) ? list : []) {
      const e = clean(raw);
      if (!e) continue;
      // Um backup antigo pode ainda apontar para a pasta de antes da mudança.
      if (have.has(keyOf(e))) continue;
      e.id = (map && map.get(e.id)) || e.id;
      const t = L.tracks.get(e.id);
      if (t && !e.ti) Object.assign(e, snap(t));
      if (t && !e.s) e.s = Math.round(Math.min(t.duration || 0, 1200));
      if (!e.ti) continue;
      if (have.has(keyOf(e))) continue;
      have.add(keyOf(e));
      add.push(e);
    }
    if (!add.length) return 0;
    await save(add);
    R.log = (R.log || log).concat(add).sort(byTime);
    return add.length;
  }

  /* ---------- outro aparelho (sync.js) ---------- */
  // Junta registros vindos de outro aparelho. Um registro é o mesmo quando tem a mesma chave
  // (momento + id) ou o mesmo momento e o mesmo título (a mesma música com outro id lá). Os novos
  // entram; nos que já existem, fica o maior tempo ouvido. Devolve { added, grown }.
  async function upsert(list) {
    const log = await load();
    const byKey = new Map();
    const byAt = new Map();
    for (const e of log) {
      byKey.set(keyOf(e), e);
      byAt.set(e.at + '|' + u.norm(e.ti), e);
    }
    if (owed) await wipe(owed); // antes de gravar: um backup pode trazer escutas daquele tempo, e elas ficam
    const added = [];
    const updates = new Map();
    for (const raw of Array.isArray(list) ? list : []) {
      const e = clean(raw);
      if (!e || !e.ti) continue;
      const old = byKey.get(keyOf(e)) || byAt.get(e.at + '|' + u.norm(e.ti));
      if (old) {
        if (e.s > (updates.get(old)?.s ?? old.s)) updates.set(old, { ...old, s: e.s });
        continue;
      }
      byKey.set(keyOf(e), e);
      byAt.set(e.at + '|' + u.norm(e.ti), e);
      added.push(e);
    }
    const grown = [...updates.values()];
    await save(added.concat(grown));
    for (const e of grown) {
      const old = byKey.get(keyOf(e));
      old.s = Math.max(old.s, e.s);
    }
    if (added.length) R.log = (R.log || log).concat(added).sort(byTime);
    return { added, grown };
  }
  // Tira do diário tudo até o momento t (o "apagar histórico" feito no outro aparelho).
  async function dropUpTo(t) {
    const log = await load();
    if (current && current.at <= t) current = null;
    for (const [k, e] of dirty) if (e.at <= t) dirty.delete(k);
    R.log = log.filter((e) => e.at > t);
    V.emit('listens-cleared', t); // o player esquece a audição de antes, que retomaria depois de recarregar
    await store.setKv(DROP, (owed = t));
    await wipe(t);
    return R.log;
  }

  /* ---------- períodos ---------- */
  const yearOf = (ms) => new Date(ms).getFullYear();
  // Número do dia no calendário local: inteiro e imune ao horário de verão.
  const dayNum = (ms) => {
    const d = new Date(ms);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY;
  };
  const years = (log) => [...new Set(log.map((e) => yearOf(e.at)))].sort((a, b) => b - a);

  // Chips do topo: anos com músicas (o mais recente primeiro), "Últimos 30 dias" e "Sempre".
  function periods(log) {
    const ys = years(log);
    const out = ys.map((y) => ({ id: String(y), label: String(y) }));
    out.push({ id: '30d', label: 'Últimos 30 dias' });
    if (ys.length > 1) out.push({ id: 'all', label: 'Sempre' });
    return out;
  }
  // O ano corrente; em janeiro, o ano que acabou de terminar (se tiver músicas).
  function defaultPeriod(log, now = Date.now()) {
    const d = new Date(now);
    const y = d.getFullYear();
    const ys = years(log);
    if (d.getMonth() === 0 && ys.includes(y - 1)) return String(y - 1);
    if (ys.includes(y) || !ys.length) return String(y);
    return String(ys[0]);
  }
  // Nome da seleção das mais ouvidas de um período (playlist salva, "Tocando de..."): a trilha
  // sonora do período, que é de onde vem o nome do app.
  const topName = (id) => (id === '30d' ? 'Trilha sonora dos últimos 30 dias' : id === 'all' ? 'Trilha sonora de todos os tempos' : `Trilha sonora de ${id}`);
  function bounds(id, now = Date.now()) {
    const d = new Date(now);
    if (id === '30d') {
      return {
        kind: 'days',
        from: new Date(d.getFullYear(), d.getMonth(), d.getDate() - 29).getTime(),
        to: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(),
      };
    }
    if (id === 'all') return { kind: 'all', from: 0, to: Infinity };
    const y = parseInt(id, 10) || d.getFullYear();
    return { kind: 'year', year: y, from: new Date(y, 0, 1).getTime(), to: new Date(y + 1, 0, 1).getTime() };
  }

  /* ---------- as contas ---------- */
  // Quem é a música de um registro: a da biblioteca, se ainda existe; senão, o que o registro guardou.
  function who(e) {
    const t = L.find(e.id);
    // Registros de antes da 1.3 podem ter "A; B" como um nome só: separa com as mesmas regras.
    const names = t ? L.artistsOf(t) : L.creditNames(L.splitNames(e.ar));
    return { t, title: (t ? t.title : e.ti) || 'Sem título', names, album: t ? t.album : e.al };
  }
  const rank = (a, b) => b.plays - a.plays || b.secs - a.secs || b.last - a.last;
  const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  /* Resume um período (id: '2026', '30d' ou 'all') a partir do diário em ordem de tempo. Devolve:
   *   plays, secs, songs, artists, days        totais (músicas diferentes, artistas, dias com música)
   *   top[]          até 50 músicas { key, id, title, artist, plays, secs, cover } (id: null se saiu)
   *   topArtists[]   até 10 { key, id, name, plays, secs, cover }
   *   topAlbums[]    até 10 { key, id, title, artist, plays, secs, cover }
   *   hours[24], weekdays[7] (0 = domingo)    músicas por hora do dia e dia da semana
   *   timeline[]     { label, plays, secs } por mês (ano), dia (30 dias) ou ano (sempre)
   *   streak         { len, from, to } maior sequência de dias seguidos (dias em dayNum), ou null
   *   peakDay        { day, plays } o dia com mais músicas, ou null
   *   repeat         { title, artist, n, day } a música mais repetida num dia só (3+ vezes), ou null
   *   discovery      { name, id, plays, first } artista ouvido pela primeira vez no período, ou null
   *   genre          { name, share } gênero mais ouvido (fração das músicas com gênero), ou null */
  function summarize(log, id, now = Date.now()) {
    const b = bounds(id, now);
    const list = log.filter((e) => e.at >= b.from && e.at < b.to);
    const out = {
      id, ...b, plays: list.length, secs: 0, songs: 0, artists: 0, days: 0,
      top: [], topArtists: [], topAlbums: [], hours: new Array(24).fill(0), weekdays: new Array(7).fill(0), timeline: [],
      streak: null, peakDay: null, repeat: null, discovery: null, genre: null,
    };
    if (!list.length) return out;

    const songs = new Map();
    const artists = new Map();
    const albums = new Map();
    const days = new Map();
    const genres = new Map();
    let withGenre = 0;
    let repeat = null;
    const bump = (m, k, make, e) => {
      let x = m.get(k);
      if (!x) m.set(k, (x = { ...make(), key: k, plays: 0, secs: 0, last: 0 }));
      x.plays++;
      x.secs += e.s;
      x.last = e.at;
      return x;
    };

    // Timeline
    const first = list[0].at;
    const last = list[list.length - 1].at;
    let slot;
    if (b.kind === 'year') {
      out.timeline = MONTHS.map((m) => ({ label: m, plays: 0, secs: 0 }));
      slot = (e) => new Date(e.at).getMonth();
    } else if (b.kind === 'days') {
      const d0 = dayNum(b.from);
      out.timeline = Array.from({ length: 30 }, (_, i) => {
        const d = new Date((d0 + i) * DAY);
        return { label: `${d.getUTCDate()}/${d.getUTCMonth() + 1}`, plays: 0, secs: 0 };
      });
      slot = (e) => dayNum(e.at) - d0;
    } else {
      const y0 = yearOf(first);
      out.timeline = Array.from({ length: yearOf(last) - y0 + 1 }, (_, i) => ({ label: String(y0 + i), plays: 0, secs: 0 }));
      slot = (e) => yearOf(e.at) - y0;
    }

    for (const e of list) {
      const { t, title, names, album } = who(e);
      const main = names[0] || '';
      out.secs += e.s;
      // Música: mesmo título e mesmo artista principal contam juntos, mesmo em arquivos diferentes.
      const sk = u.norm(title) + '|' + u.norm(main);
      const S = bump(songs, sk, () => ({ title, artist: names.join(', ') || 'Artista desconhecido', ids: new Map(), cover: null, fb: null }), e);
      if (t) {
        S.ids.set(t.id, (S.ids.get(t.id) || 0) + 1);
        // A capa que a tela mostra (pode ser a escolhida para o álbum, até da internet) e a do arquivo,
        // de reserva para quando a imagem da internet não carrega.
        const c = L.coverOf(t);
        if (c) (S.cover = c), (S.fb = t.cover || null);
      }
      for (const n of names) {
        const k = u.norm(n);
        if (k) bump(artists, k, () => ({ name: n, firstAt: e.at }), e);
      }
      // Álbum: o da biblioteca (sem "Faixas avulsas"); se a música saiu, o nome guardado.
      const al = t && L.albums.get(L.albumOf.get(t.id));
      if (al && !al.loose) bump(albums, al.id, () => ({ id: al.id, title: al.title, artist: al.artist, cover: al.cover, fb: al.cover0 || null }), e);
      else if (!t && album) bump(albums, 'x|' + u.norm(album) + '|' + u.norm(main), () => ({ id: null, title: album, artist: main || 'Artista desconhecido', cover: null, fb: null }), e);
      if (t && t.genre) {
        withGenre++;
        const seenGenres = new Set();
        for (const g of new Set(String(t.genre).split(/\s*;\s*/).filter(Boolean).map((x) => x.trim()))) {
          const k = u.norm(g);
          if (!k || seenGenres.has(k)) continue;
          seenGenres.add(k);
          const G = genres.get(k) || genres.set(k, { name: g, n: 0 }).get(k);
          G.n++;
        }
      }
      const dn = dayNum(e.at);
      let D = days.get(dn);
      if (!D) days.set(dn, (D = { day: dn, plays: 0, by: new Map() }));
      D.plays++;
      const c = (D.by.get(sk) || 0) + 1;
      D.by.set(sk, c);
      if (!repeat || c > repeat.n) repeat = { sk, n: c, day: dn };
      const dt = new Date(e.at);
      out.hours[dt.getHours()]++;
      out.weekdays[dt.getDay()]++;
      const T = out.timeline[slot(e)];
      if (T) {
        T.plays++;
        T.secs += e.s;
      }
    }

    out.songs = songs.size;
    out.artists = artists.size;
    out.days = days.size;
    out.top = [...songs.values()].sort(rank).slice(0, 50).map((S) => {
      let id = null;
      let best = 0;
      for (const [k, n] of S.ids) if (L.tracks.has(k) && n > best) (best = n), (id = k);
      return { key: S.key, id, title: S.title, artist: S.artist, plays: S.plays, secs: S.secs, cover: S.cover, fb: S.fb };
    });
    out.topArtists = [...artists.values()].sort(rank).slice(0, 10).map((A) => {
      const r = L.artists.get('r' + u.hashId(A.key));
      return { key: A.key, id: r ? r.id : null, name: r ? r.name : A.name, plays: A.plays, secs: A.secs, cover: r ? r.cover : null, fb: r ? r.cover0 : null };
    });
    out.topAlbums = [...albums.values()].sort(rank).slice(0, 10).map(({ key, id, title, artist, plays, secs, cover, fb }) => ({ key, id, title, artist, plays, secs, cover, fb }));

    // Maior sequência de dias seguidos e o dia com mais músicas.
    let run = 0;
    let runFrom = 0;
    let prev = NaN;
    let streak = null;
    let peak = null;
    for (const d of [...days.keys()].sort((x, y) => x - y)) {
      if (d === prev + 1) run++;
      else (run = 1), (runFrom = d);
      if (!streak || run > streak.len) streak = { len: run, from: runFrom, to: d };
      prev = d;
      const D = days.get(d);
      if (!peak || D.plays > peak.plays) peak = { day: d, plays: D.plays };
    }
    if (streak && streak.len >= 2) out.streak = streak;
    if (days.size >= 2 && peak.plays >= 2) out.peakDay = peak;
    if (repeat && repeat.n >= 3) {
      const S = songs.get(repeat.sk);
      out.repeat = { title: S.title, artist: S.artist, n: repeat.n, day: repeat.day };
    }

    // Descoberta: o artista mais ouvido do período que nunca tinha tocado antes dele.
    if (b.kind !== 'all' && log.length && log[0].at < b.from) {
      const before = new Set();
      for (const e of log) {
        if (e.at >= b.from) break;
        for (const n of who(e).names) before.add(u.norm(n));
      }
      const found = [...artists.values()].filter((A) => !before.has(A.key) && A.plays >= 3).sort(rank)[0];
      if (found) {
        const r = L.artists.get('r' + u.hashId(found.key));
        out.discovery = { name: r ? r.name : found.name, id: r ? r.id : null, plays: found.plays, first: found.firstAt };
      }
    }

    // Gênero mais ouvido, se a maioria das músicas tiver gênero nas tags.
    if (withGenre >= Math.max(5, list.length / 2)) {
      const g = [...genres.values()].sort((x, y) => y.n - x.n)[0];
      if (g) out.genre = { name: g.name, share: g.n / withGenre };
    }
    return out;
  }

  Object.assign(R, {
    start, progress, end, flush, live, resume, load, forget, exportData,
    clear: (erase) => serial(() => clear(erase)),
    importData: (list, map) => serial(() => importData(list, map)),
    upsert: (list) => serial(() => upsert(list)),
    dropUpTo: (t) => serial(() => dropUpTo(t)),
    periods, defaultPeriod, bounds, topName, summarize, dayNum, keyOf, clean, MONTHS,
    // Só para os testes: esquece o que está em memória, como se a página tivesse recarregado.
    _reset: () => {
      R.log = null;
      loading = null;
      owed = 0;
      current = null;
      fresh.length = 0;
      dirty.clear();
      clearTimeout(timer);
      timer = 0;
    },
  });
  V.retro = R;
})();
