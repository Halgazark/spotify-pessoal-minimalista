/* Trilha · player.js
 * Um único <audio> para o app inteiro. Mantém o contexto (álbum, playlist...),
 * a fila manual "A seguir", aleatório, repetição, volume, contagem de plays (e o diário da
 * retrospectiva, em retro.js), Media Session (teclas de mídia e tela de bloqueio) e o estado salvo.
 *
 * Contexto: { ids[], order[] (índices em ids), pos (posição em order), src }
 * src descreve a origem para o histórico: { type: 'album'|'artist'|'playlist'|'liked'|'mix'|'genre'|'decade'|'songs'|'search', id, name }
 */
(() => {
  const V = window.V;
  const { u, store } = V;
  const L = V.lib;
  const audio = document.createElement('audio');
  audio.preload = 'auto';

  const P = {
    audio,
    ctx: null,
    queue: [],
    fromQueue: false,
    current: null,
    shuffle: false,
    repeat: 'off', // 'off' | 'all' | 'one'
    volume: 1,
    muted: false,
    rg: false,
    loading: false,
    pendingTime: 0,
  };

  let token = 0;
  let halt = false; // pausada enquanto ainda abria
  let url = null;
  let loadedFile = null; // a mesma referência usada na URL. O trecho pode usar o áudio já aberto.
  let loadedId = null; // a música que está no <audio>: até a nova abrir, ainda é a de antes
  let reused = false; // a atual já estava no <audio>, e o arquivo dela não foi buscado de novo
  let placed = false; // o <audio> já está no ponto pedido: antes disso, o tempo que ele marca (0) não vale
  let counted = false;
  let listened = 0;
  let lastTime = 0;
  let fails = 0;
  let prefetched = null;
  let failedToken = -1;
  let resume = null; // { id, at, s }: audição que já tinha contado antes de a página recarregar

  /* ---------- áudio silencioso para destravar o Safari no primeiro clique ---------- */
  let silent = null;
  let unlocked = false;
  function unlock() {
    V.som.wake(); // o caminho do equalizador, se houver curvas: só um toque da pessoa pode ligar
    if (unlocked) return;
    unlocked = true;
    try {
      if (!silent) {
        const b = new DataView(new ArrayBuffer(52));
        const w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
        w(0, 'RIFF'); b.setUint32(4, 44, true); w(8, 'WAVE'); w(12, 'fmt ');
        b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
        b.setUint32(24, 8000, true); b.setUint32(28, 16000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
        w(36, 'data'); b.setUint32(40, 8, true);
        silent = URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
      }
      if (!loadedId) {
        audio.src = silent;
        audio.play().catch(() => {});
      }
    } catch {}
  }

  /* ---------- volume ---------- */
  // No celular e no tablet quem manda no volume são as teclas do aparelho: a Trilha toca sempre no máximo dela
  // e não mostra controle de som (classe keys-vol, no CSS). No computador, o volume da barra é dela.
  const KEYS = !matchMedia('(hover: hover) and (pointer: fine)').matches;
  document.documentElement.classList.toggle('keys-vol', KEYS);
  // Ganho só com número de verdade: uma tag ReplayGain ilegível vira NaN, e audio.volume = NaN
  // lança erro (no boot, a página nem abria).
  const isGain = (db) => typeof db === 'number' && isFinite(db);
  function gainFor(t) {
    if (!P.rg || !t) return 1;
    const albumCtx = P.ctx && P.ctx.src && P.ctx.src.type === 'album';
    const db = albumCtx && isGain(t.rgAlbum) ? t.rgAlbum : t.rgTrack;
    return isGain(db) ? Math.min(1, 10 ** (db / 20)) : 1;
  }
  // O volume com que uma música sai, de 0 a 1. Em 1, o som é o do arquivo, sem mudar nada.
  const level = (t) => u.clamp((KEYS ? 1 : P.volume * P.volume) * gainFor(t), 0, 1);
  function applyVolume() {
    audio.muted = !KEYS && P.muted;
    audio.volume = level(L.tracks.get(P.current));
  }

  /* ---------- carregar e tocar ---------- */
  const err = (code, msg) => Object.assign(new Error(msg || code), { code });

  async function load(id, autoplay = true, at = 0, ask = true) {
    const t = L.tracks.get(id);
    if (!t) return false;
    const my = ++token;
    halt = false;
    V.retro.end();
    P.current = id;
    P.pendingTime = at;
    counted = false;
    listened = 0;
    lastTime = at;
    // Retomando, do ponto salvo, a música que já tinha contado antes de recarregar: é a mesma
    // audição (não conta de novo). Começar do zero ou trocar de música é uma audição nova.
    if (resume && (resume.id !== id || !(at > 0))) resume = null;
    if (resume) {
      counted = true;
      listened = resume.s;
      V.retro.resume(id, resume.at, resume.s);
    }
    P.loading = autoplay;
    V.emit('track', t);
    V.emit('state');
    try {
      if (!L.available(t)) throw err('session');
      if (!L.playable(t)) throw err('codec');
      // A música ainda está no <audio> ("próxima" e "anterior" em seguida, ou tocar a mesma de novo): só volta ao ponto
      // pedido. Buscar o arquivo outra vez deixaria o som de antes correndo, para recomeçar sozinho quando ele chegasse.
      reused = loadedId === id && !audio.error && audio.readyState > 0;
      // O ponto pedido, ou o que a pessoa escolheu enquanto a música abria.
      const place = () => {
        if (my !== token) return;
        if (reused || P.pendingTime > 0) audio.currentTime = Math.max(0, Math.min(P.pendingTime, (audio.duration || P.pendingTime + 1) - 0.5));
        placed = true;
      };
      if (reused) {
        if (!autoplay) audio.pause();
        place();
      } else {
        let blob;
        if (prefetched && prefetched.id === id) blob = await prefetched.blob;
        else blob = await L.getFile(t, ask);
        prefetched = null;
        if (my !== token) return false;
        await V.som.ready();
        if (my !== token) return false;
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(blob);
        loadedFile = blob;
        loadedId = id;
        placed = false;
        audio.src = url;
        audio.addEventListener('loadedmetadata', place, { once: true });
      }
      resume = null; // se der erro antes daqui (permissão da pasta), a nova tentativa ainda retoma
      V.eq.swap(); // a curva desta música
      applyVolume();
      mediaMeta(t);
      if (autoplay && !halt) await audio.play();
      return true;
    } catch (e) {
      if (my !== token) return false;
      if (e && e.name === 'AbortError') return false;
      if (e && e.name === 'NotAllowedError') return false;
      fail(t, e, autoplay, my);
      return false;
    } finally {
      if (my === token) {
        P.loading = false;
        V.emit('state');
        persist();
      }
    }
  }

  function fail(t, e, wasAuto, tok = token) {
    if (tok === failedToken) return; // o mesmo erro chega pelo play() e pelo evento 'error'
    failedToken = tok;
    const code = (e && e.code) || (e && e.name === 'NotSupportedError' ? 'codec' : 'error');
    V.emit('play-error', { track: t, code, auto: wasAuto && fails > 0 });
    if (code === 'permission') return; // espera o clique em "Permitir"
    if (++fails <= 3 && wasAuto) next(false);
    else fails = 0;
  }

  audio.addEventListener('error', () => {
    if (!loadedId || audio.src === silent || !audio.error) return;
    const id = loadedId;
    loadedId = null;
    loadedFile = null;
    if (id !== P.current) return; // a de antes, que ainda soava enquanto a nova abre
    if (reused) return void load(id, !halt, P.pendingTime, false); // o arquivo mudou desde que foi aberto: busca de novo
    fail(L.tracks.get(id), err(audio.error.code === 4 ? 'codec' : 'error'), true);
  });

  /* ---------- navegação no contexto ---------- */
  const ok = (id) => {
    const t = L.tracks.get(id);
    return !!t && L.available(t) && L.playable(t);
  };
  // Primeira posição tocável a partir de start, andando em dir (+1/-1); -1 se não houver.
  function findFrom(start, dir) {
    const c = P.ctx;
    for (let p = start; p >= 0 && p < c.order.length; p += dir) if (ok(c.ids[c.order[p]])) return p;
    return -1;
  }
  function go(pos, autoplay = true) {
    P.ctx.pos = pos;
    P.fromQueue = false;
    V.emit('queue');
    return load(P.ctx.ids[P.ctx.order[pos]], autoplay);
  }

  // index: a música escolhida na lista. Sem uma (null: o botão de tocar de um álbum, por exemplo), começa
  // pela primeira ou, com o aleatório ligado, por qualquer uma.
  function playContext(ids, index = null, src = null, opts = {}) {
    unlock();
    // O índice aponta para a lista recebida: desconta as músicas que já saíram da biblioteca antes
    // dele (uma lista na tela ainda sem redesenhar), senão toca a música errada.
    const gone = ids.map((id) => !L.tracks.has(id));
    if (index > 0) index -= gone.slice(0, index).filter(Boolean).length;
    ids = ids.filter((_, i) => !gone[i]);
    if (!ids.length) return;
    if (index >= ids.length) index = ids.length - 1; // a clicada era a última e saiu
    const before = { ctx: P.ctx, shuffle: P.shuffle };
    if (opts.shuffle !== undefined) P.shuffle = opts.shuffle;
    if (index == null) index = P.shuffle ? -1 : 0;
    let start = index >= 0 && index < ids.length ? index : Math.floor(Math.random() * ids.length);
    let order = [...ids.keys()];
    let pos = start;
    if (P.shuffle) {
      order = [start, ...u.shuffle(order.filter((i) => i !== start))];
      pos = 0;
    }
    P.ctx = { ids, order, pos, src };
    if (!ok(ids[order[pos]])) {
      const alt = findFrom(pos, 1);
      if (alt < 0) {
        // Nada tocável aqui: o que está tocando continua, com o contexto e o aleatório de antes
        // (senão "próxima" e o fim da música andariam numa lista que não toca).
        P.ctx = before.ctx;
        P.shuffle = before.shuffle;
        return V.emit('play-error', { track: L.tracks.get(ids[start]), code: L.available(L.tracks.get(ids[start])) ? 'codec' : 'session' });
      }
      pos = alt;
    }
    fails = 0;
    V.emit('mode');
    go(pos, true);
  }

  // A mesma música começa de novo (repetir uma, voltar ao começo): é uma nova audição, que
  // conta de novo pela regra de sempre. Fecha o registro do diário da anterior.
  function newListen() {
    V.retro.end();
    counted = false;
    listened = 0;
  }

  async function next(manual = true) {
    if (manual) fails = 0;
    if (!manual && P.repeat === 'one' && loadedId === P.current) {
      newListen();
      lastTime = 0;
      audio.currentTime = 0;
      return audio.play().catch(() => {});
    }
    if (P.queue.length) {
      const id = P.queue.shift();
      P.fromQueue = true;
      V.emit('queue');
      return load(id, true);
    }
    const c = P.ctx;
    if (!c) return;
    let pos = findFrom(c.pos + 1, 1);
    if (pos >= 0) return go(pos, true);
    if (P.repeat === 'all') {
      if (P.shuffle) {
        const last = c.order[c.pos];
        c.order = u.shuffle([...c.ids.keys()]);
        if (c.order.length > 1 && c.order[0] === last) c.order.push(c.order.shift());
      }
      pos = findFrom(0, 1);
      if (pos >= 0) return go(pos, true);
      return;
    }
    // Fim do contexto: volta para o começo, pausado.
    pos = findFrom(0, 1);
    if (pos >= 0) go(pos, false);
  }

  // force: vai para a anterior mesmo com a música andando (arrastar a capa no Fluxo).
  function prev(force) {
    unlock();
    if ((time() > 3 && force !== true) || !P.ctx) return seek(0);
    if (P.fromQueue) {
      P.fromQueue = false;
      V.emit('queue');
      return load(P.ctx.ids[P.ctx.order[P.ctx.pos]], true);
    }
    const pos = findFrom(P.ctx.pos - 1, -1);
    if (pos < 0) return seek(0);
    return go(pos, true);
  }

  // A música que viria com "próxima" (1) ou com "anterior" (-1), sem mudar nada: a capa que aparece por
  // baixo ao arrastar a do Fluxo. null: não há, ou só se sabe na hora (o aleatório que vai recomeçar).
  function peek(dir) {
    const c = P.ctx;
    if (dir > 0 && P.queue.length) return P.queue[0];
    if (!c) return null;
    let pos = dir > 0 ? findFrom(c.pos + 1, 1) : P.fromQueue ? c.pos : findFrom(c.pos - 1, -1);
    if (dir > 0 && pos < 0 && P.repeat === 'all' && !P.shuffle) pos = findFrom(0, 1);
    return pos < 0 ? null : c.ids[c.order[pos]];
  }

  function play() {
    unlock();
    if (!P.current) {
      const all = L.sorted([...L.tracks.keys()], 'artist');
      if (all.length) playContext(all, null, { type: 'songs', id: 'songs', name: 'Músicas' });
      return;
    }
    if (loadedId !== P.current) {
      if (!P.loading) return load(P.current, true, P.pendingTime);
      halt = false; // já está abrindo: começa quando ficar pronta
      return V.emit('state');
    }
    audio.play().catch((e) => e && e.name === 'NotSupportedError' && fail(L.tracks.get(P.current), e, false));
  }
  const pause = () => {
    halt = true; // se a música ainda está abrindo, ela fica pronta, mas não começa
    audio.pause();
    if (P.loading) V.emit('state');
  };
  const toggle = () => (isOn() ? pause() : play());
  function seek(t) {
    if (!P.current) return;
    t = u.clamp(t, 0, Math.max(0, duration() - 0.25));
    if (!ready()) {
      P.pendingTime = t; // a música ainda não abriu: vai começar dali
      V.emit('time');
      return;
    }
    audio.currentTime = t;
    lastTime = t;
    if (t < 1 && counted) newListen(); // "anterior" com a música andando, ou arrastar até o começo
  }

  /* ---------- fila ---------- */
  // Sem push(...ids) / unshift(...ids): "Tocar a seguir" de todas as músicas de uma biblioteca
  // enorme passaria do limite de argumentos e estouraria a pilha.
  function addToQueue(ids) {
    P.queue = P.queue.concat(ids.filter((id) => L.tracks.has(id)));
    V.emit('queue');
    persist();
  }
  function playNext(ids) {
    P.queue = ids.filter((id) => L.tracks.has(id)).concat(P.queue);
    V.emit('queue');
    persist();
  }
  function removeQueued(i) {
    P.queue.splice(i, 1);
    V.emit('queue');
    persist();
  }
  function clearQueue() {
    P.queue = [];
    V.emit('queue');
    persist();
  }
  function playQueued(i) {
    unlock();
    const id = P.queue[i];
    P.queue.splice(0, i + 1);
    P.fromQueue = true;
    V.emit('queue');
    load(id, true);
  }
  function playUpcoming(k) {
    unlock();
    const c = P.ctx;
    if (!c) return;
    const pos = c.pos + 1 + k;
    if (pos < c.order.length) go(pos, true);
  }
  // O que vem depois: a fila manual e o resto do contexto (até limit).
  function upcoming(limit = 100) {
    const c = P.ctx;
    const rest = c ? c.order.slice(c.pos + 1, c.pos + 1 + limit).map((i) => c.ids[i]) : [];
    return { queue: P.queue.slice(), next: rest, src: c && c.src };
  }

  /* ---------- modos ---------- */
  function setShuffle(on) {
    P.shuffle = on;
    const c = P.ctx;
    if (c) {
      const cur = c.order[c.pos];
      if (on) {
        c.order = [cur, ...u.shuffle([...c.ids.keys()].filter((i) => i !== cur))];
        c.pos = 0;
      } else {
        c.order = [...c.ids.keys()];
        c.pos = cur;
      }
    }
    V.emit('mode');
    V.emit('queue');
    persist();
  }
  function cycleRepeat() {
    P.repeat = P.repeat === 'off' ? 'all' : P.repeat === 'all' ? 'one' : 'off';
    V.emit('mode');
    persist();
  }
  function setVolume(v) {
    if (KEYS) return;
    P.volume = u.clamp(v, 0, 1);
    if (P.volume > 0) P.muted = false;
    applyVolume();
    V.emit('volume');
    persist();
  }
  function toggleMute() {
    if (KEYS) return;
    P.muted = !P.muted;
    if (!P.muted && P.volume === 0) P.volume = 0.5;
    applyVolume();
    V.emit('volume');
    persist();
  }
  function setRG(on) {
    P.rg = !!on;
    applyVolume();
    persist();
  }

  /* ---------- eventos do <audio> ---------- */
  audio.addEventListener('play', () => V.emit('state'));
  audio.addEventListener('pause', () => {
    V.emit('state');
    savePos();
    V.retro.flush();
  });
  audio.addEventListener('playing', () => {
    fails = 0;
    V.emit('state');
  });
  audio.addEventListener('waiting', () => V.emit('state'));
  audio.addEventListener('ended', () => {
    if (loadedId && loadedId === P.current) next(false); // a de antes acabou com a nova abrindo: a nova já vem
  });
  audio.addEventListener('loadedmetadata', () => {
    const t = L.tracks.get(loadedId);
    if (t && isFinite(audio.duration) && audio.duration > 0 && Math.abs(audio.duration - (t.duration || 0)) > 1.5) {
      t.duration = audio.duration;
      L.saveTrack(t);
      V.emit('time');
    }
  });
  audio.addEventListener('timeupdate', () => {
    if (!loadedId || loadedId !== P.current) return;
    const ct = audio.currentTime;
    const d = ct - lastTime;
    if (d > 0 && d < 1.5) listened += d;
    lastTime = ct;
    const t = L.tracks.get(loadedId);
    const dur = audio.duration || (t && t.duration) || 0;
    if (!counted && t && listened >= Math.min(30, Math.max(5, dur * 0.5))) {
      counted = true;
      const at = L.countPlay(t.id, P.fromQueue ? { type: 'queue' } : P.ctx && P.ctx.src);
      V.retro.start(t.id, listened, at);
    } else if (counted) V.retro.progress(listened);
    if (dur && dur - ct < 15 && !prefetched) prefetchNext();
    V.emit('time');
    positionState();
    savePosSoon();
  });

  function prefetchNext() {
    let id = P.queue[0];
    if (!id && P.ctx) {
      const pos = findFrom(P.ctx.pos + 1, 1);
      if (pos >= 0) id = P.ctx.ids[P.ctx.order[pos]];
    }
    if (!id || id === P.current || P.repeat === 'one') return;
    const t = L.tracks.get(id);
    if (!t || !ok(id)) return;
    const blob = L.getFile(t, false);
    blob.catch(() => (prefetched = null));
    prefetched = { id, blob };
  }

  /* ---------- Media Session ---------- */
  function mediaMeta(t) {
    const ms = navigator.mediaSession;
    if (!ms || typeof MediaMetadata === 'undefined') return;
    try {
      // A capa que a tela mostra (pode vir da internet: sem conexão, fica a do arquivo).
      let id = L.coverOf(t);
      if (id && id[0] === 'w' && navigator.onLine === false) id = t.cover;
      const url = id ? L.coverURL(id, true) : '';
      const art = url ? [{ src: url, sizes: id[0] === 'w' ? '1000x1000' : '512x512', type: 'image/jpeg' }] : [];
      ms.metadata = new MediaMetadata({ title: t.title, artist: L.artistName(t), album: t.album || '', artwork: art });
    } catch {}
  }
  const positionState = u.throttle(() => {
    try {
      const d = audio.duration;
      if (navigator.mediaSession && navigator.mediaSession.setPositionState && isFinite(d) && d > 0)
        navigator.mediaSession.setPositionState({ duration: d, playbackRate: audio.playbackRate || 1, position: Math.min(audio.currentTime, d) });
    } catch {}
  }, 1000);
  try {
    const ms = navigator.mediaSession;
    const H = {
      play: () => play(),
      pause: () => pause(),
      stop: () => pause(),
      previoustrack: () => prev(),
      nexttrack: () => next(),
      seekto: (d) => seek(d.seekTime),
      seekbackward: (d) => seek(time() - ((d && d.seekOffset) || 10)),
      seekforward: (d) => seek(time() + ((d && d.seekOffset) || 10)),
    };
    if (ms) for (const k in H) try { ms.setActionHandler(k, H[k]); } catch {}
  } catch {}

  /* ---------- estado salvo ---------- */
  const LS = 'vitrola:player'; // nome antigo do app, de propósito: trocar perderia a fila guardada
  // heard: a audição da música atual que já contou (para não contar de novo depois de recarregar).
  const heard = () => {
    const e = V.retro.live();
    return e && e.id === P.current ? { id: e.id, at: e.at, s: e.s } : resume;
  };
  // v: 2 desde a 1.7.1, quando o volume de quem nunca mexeu nele passou de 80% para 100% (ver restore).
  const snapshot = () => ({
    v: 2, ctx: P.ctx, queue: P.queue, fromQueue: P.fromQueue, current: P.current,
    shuffle: P.shuffle, repeat: P.repeat, volume: P.volume, muted: P.muted, rg: P.rg,
    pos: P.current ? { id: P.current, t: time() } : null, heard: heard(), at: Date.now(),
  });
  const persistNow = () => store.setKv('player', snapshot());
  const persist = u.debounce(persistNow, 500);
  const savePos = () => P.current && store.setKv('pos', { id: P.current, t: time() });
  const savePosSoon = u.throttle(savePos, 5000);
  // Ao sair (fechar a aba, recarregar, trocar de app no celular), grava na hora. A página pode
  // sumir antes de o IndexedDB terminar, então vai também uma cópia síncrona no localStorage.
  const flush = () => {
    if (V.copia && V.copia.mute) return; // outra cópia da Trilha tem a vez (copias.js): o estado daqui está velho
    if (!store.persistent) return; // em memória: a cópia no localStorage é da biblioteca que não abriu
    const s = snapshot();
    store.setKv('player', s);
    savePos();
    V.retro.flush();
    try {
      localStorage.setItem(LS, JSON.stringify(s));
    } catch {}
  };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());

  // Tira do contexto as músicas que saíram da biblioteca, mantendo a ordem e a posição.
  // Uma playlist pode repetir a mesma música, por isso o mapa é por posição, não por id.
  function pruneCtx(c) {
    const remap = [];
    const ids = [];
    c.ids.forEach((id, i) => (remap[i] = L.tracks.has(id) ? ids.push(id) - 1 : -1));
    if (!ids.length) return null;
    const order = [];
    let pos = 0;
    c.order.forEach((i, p) => {
      if (remap[i] < 0) return;
      if (p <= c.pos) pos = order.length; // a atual, ou a última que sobrou antes dela
      order.push(remap[i]);
    });
    return { ...c, ids, order, pos };
  }

  async function restore() {
    let s = await store.kv('player', null);
    let fromMirror = false;
    try {
      const m = JSON.parse(localStorage.getItem(LS) || 'null');
      if (m && (!s || (m.at || 0) > (s.at || 0))) (s = m), (fromMirror = true);
    } catch {}
    if (s) {
      P.shuffle = !!s.shuffle;
      P.repeat = ['off', 'all', 'one'].includes(s.repeat) ? s.repeat : 'off';
      P.volume = typeof s.volume === 'number' ? u.clamp(s.volume, 0, 1) : 1;
      // Até a 1.7 o volume começava em 80%, que tira 3,9 dB do som sem ninguém ter pedido. Quem ficou no de
      // fábrica passa para 100% uma vez só (app.js avisa); outro valor é escolha da pessoa e fica.
      if (!(s.v >= 2) && P.volume === 0.8) {
        P.volume = 1;
        P.raised = !KEYS;
        persist();
      }
      P.muted = !!s.muted;
      P.rg = !!s.rg;
      P.queue = (s.queue || []).filter((id) => L.tracks.has(id));
      const c = s.ctx;
      const valid = c && Array.isArray(c.ids) && Array.isArray(c.order) && c.ids.length === c.order.length && c.pos >= 0 && c.pos < c.order.length;
      if (valid && c.order.every((i) => Number.isInteger(i) && i >= 0 && i < c.ids.length)) P.ctx = pruneCtx(c);
      P.fromQueue = !!s.fromQueue && !!P.ctx;
      if (s.current && L.tracks.has(s.current)) P.current = s.current;
      const h = s.heard;
      if (P.current && h && h.id === P.current && h.at > 0) resume = { id: h.id, at: +h.at, s: Math.max(0, +h.s || 0) };
    }
    const pos = fromMirror && s.pos ? s.pos : await store.kv('pos', null);
    if (P.current && pos && pos.id === P.current) P.pendingTime = +pos.t || 0;
    applyVolume();
    if (P.current) V.emit('track', L.tracks.get(P.current));
    V.emit('mode');
    V.emit('volume');
    V.emit('queue');
    V.emit('state');
  }

  // O histórico de escuta foi apagado: a audição salva não volta para o diário.
  V.on('listens-cleared', () => (resume = null));
  // Capa trocada (artwork.js): a notificação do sistema também troca.
  V.on('art', () => {
    const t = L.tracks.get(P.current);
    if (t) mediaMeta(t);
  });

  // A biblioteca mudou (remoções): tira do player o que sumiu.
  V.on('library', () => {
    P.queue = P.queue.filter((id) => L.tracks.has(id));
    if (P.ctx && !P.ctx.ids.every((id) => L.tracks.has(id))) P.ctx = pruneCtx(P.ctx);
    if (P.current && !L.tracks.has(P.current)) {
      token++; // um load() dessa música ainda esperando o arquivo não pode mais tocá-la
      V.retro.end();
      audio.pause();
      audio.removeAttribute('src');
      audio.load(); // sem isso o elemento guarda a duração e o tempo da música antiga
      loadedId = null;
      loadedFile = null;
      P.current = null;
      P.loading = false;
      try {
        if (navigator.mediaSession) navigator.mediaSession.metadata = null; // a notificação não fica com a que saiu
      } catch {}
      V.emit('state');
      V.emit('track', null);
    }
    V.emit('queue');
  });

  const isPlaying = () => !audio.paused && loadedId === P.current;
  // Tocando ou abrindo para tocar: é o que o botão mostra, e ele não pisca entre uma música e outra.
  const isOn = () => (P.loading ? !halt : isPlaying());
  const ready = () => loadedId === P.current && placed;
  const time = () => (P.current ? (ready() ? audio.currentTime : P.pendingTime) || 0 : 0);
  const duration = () => {
    if (!P.current) return 0;
    const t = L.tracks.get(P.current);
    return (loadedId === P.current && isFinite(audio.duration) && audio.duration) || (t && t.duration) || 0;
  };
  // Permite tentar de novo depois que a pessoa deu permissão à pasta.
  const retry = () => P.current && load(P.current, true, time());

  Object.assign(P, {
    unlock, load, playContext, next, prev, peek, play, pause, toggle, seek, addToQueue, playNext, removeQueued, clearQueue,
    playQueued, playUpcoming, upcoming, setShuffle, cycleRepeat, setVolume, toggleMute, setRG, level, restore, isPlaying, isOn, time, duration, retry, flush,
    isLoaded: () => loadedId === P.current,
    currentFile: () => loadedId === P.current ? loadedFile : null,
  });
  V.player = P;
})();
