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
    lent: 0, // o aleatório veio de um "Tocar no aleatório", e vale só para esta lista (2.8.8). 2: já estava ligado antes disso
    repeat: 'off', // 'off' | 'all' | 'one'
    volume: 1,
    muted: false,
    rg: false,
    nap: null, // o timer: { at, min } (a hora de parar e quantos minutos foram pedidos) ou { end: true } (no fim da música)
    loading: false,
    waiting: 0, // abrindo, e esperando o aparelho do Modo CD ler o disco (o.wait, em load): a hora em que ela entra (performance.now)
    over: false, // a lista acabou com a tela mostrando o fim dela: a última música continua aqui, até tocar de novo ou sair dali
    ending: null, // (src) => a tela mostra o fim desta lista? Quem responde é o Modo CD (fluxo.js)
    interrupted: false, // o iPhone avisou que vai devolver a saída de som (navigator.audioSession)
    pendingTime: 0,
  };

  let token = 0;
  let wants = false; // é para haver som: a pessoa ou a lista mandou tocar, e ninguém pausou (vale também com a música abrindo)
  let how = {}; // o jeito da última carga (ver load)
  let url = null;
  let loadedFile = null; // a mesma referência usada na URL. O trecho pode usar o áudio já aberto.
  let loadedId = null; // a música que está no <audio>: até a nova abrir, ainda é a de antes
  let loadedTrack = null;
  let reused = false; // a atual já estava no <audio>, e o arquivo dela não foi buscado de novo
  let placed = false; // o <audio> já está no ponto pedido: antes disso, o tempo que ele marca (0) não vale
  let counted = false;
  let listened = 0;
  let lastTime = 0;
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
  let dim = 1; // o timer: quanto desse volume ainda sai enquanto a música vai sumindo
  function applyVolume() {
    audio.muted = !KEYS && P.muted;
    audio.volume = level(L.tracks.get(P.current)) * dim;
    if (V.montar?.hear.live) V.emit('preview-volume', dim);
  }

  /* ---------- parar de tocar daqui a pouco ---------- */
  // Vale até fechar a Trilha. Pela hora, a música vai sumindo nos últimos segundos, sem mexer no volume escolhido. Se ela já
  // está pausada quando a hora chega, o timer só sai.
  const FADE = 12000;
  let napT = 0;
  // min: daqui a quantos minutos; 'end': no fim da música que estiver tocando; 0: não para mais.
  function sleepIn(min) {
    P.nap = min === 'end' ? { end: true } : min > 0 ? { at: Date.now() + min * 60000, min } : null;
    V.emit('nap');
    doze();
  }
  // Uma vez por minuto, para a conta na tela, e várias por segundo no fim. No fim, a música andando também chama (timeupdate):
  // com a janela escondida, o navegador atrasa os relógios.
  function doze() {
    clearTimeout(napT);
    const left = P.nap && P.nap.at ? P.nap.at - Date.now() : Infinity;
    if (left <= 0) return rest();
    const was = dim;
    dim = left < FADE ? (left / FADE) ** 2 : 1;
    if (dim !== was) applyVolume();
    if (left === Infinity) return;
    napT = setTimeout(() => (V.emit('nap'), doze()), dim < 1 ? 100 : Math.min(left - FADE, left % 60000) + 20);
  }
  function rest() {
    const { min } = P.nap;
    const on = isOn();
    clearTimeout(napT);
    P.nap = null;
    V.montar?.hearStop(true);
    pause();
    if (dim !== 1) setTimeout(() => ((dim = 1), applyVolume()), 250); // só depois de o som parar mesmo, senão ele voltaria alto por um instante
    V.emit('nap');
    if (on) V.emit('play-nap', { min });
  }

  /* ---------- carregar e tocar ---------- */
  const err = (code, msg) => Object.assign(new Error(msg || code), { code });
  const codeOf = (e) => (e && typeof e.code === 'string' && e.code) || (e && e.name === 'NotSupportedError' ? 'codec' : 'error');

  // O arquivo de uma música, com o começo já lido: acorda o disco, traz o que a nuvem guardou só no nome e descobre o que
  // não abre. Sem a pessoa por perto (sem ask), a espera tem fim: um disco que não responde não segura a lista.
  const SLOW = 25000;
  const within = (job, ms, code) => Promise.race([job, u.sleep(ms).then(() => Promise.reject(err(code)))]);
  async function open(t, ask) {
    const one = async (x, ask) => {
      const file = await L.getFile(x, ask);
      await file.slice(0, 65536).arrayBuffer().catch(() => {
        throw err('read');
      });
      return file;
    };
    try {
      return await one(t, ask);
    } catch (e) {
      // A mesma música pode estar aqui em outro arquivo (repetidas.js).
      for (const x of L.twinsOf(t.id).map(L.any)) if (L.available(x) && L.playable(x)) try { return await one(x, false); } catch {}
      throw e;
    }
  }
  // Uma leitura que falha uma vez (o celular sem fôlego, o banco ocupado) ganha outra chance, antes de a lista passar adiante:
  // pular a música seria andar duas com um toque (2.8.8). O que não está lá, ou não tem permissão, não muda em meio segundo.
  const twice = (t, ask) => open(t, ask).catch((e) => {
    if (!['read', 'error'].includes(codeOf(e))) throw e;
    return u.sleep(400).then(() => open(t, ask));
  });
  const reach = (t, ask) => (ask ? twice(t, true) : within(twice(t, false), SLOW, 'slow'));

  // No Modo CD, a música de outro CD só entra depois de o aparelho ler o disco. O som de antes cala na hora, o arquivo abre
  // nesse meio-tempo, e ela sai do começo. Quem espera é uma carga só, a de agora. Tocar, pausar, trocar de música, mexer no
  // ponto, esconder a página ou um erro acabam com a espera, que nunca passa do tempo pedido.
  let gate = null; // { open, t }
  function stay(ms) {
    if (loadedId) audio.pause();
    void V.emenda.hold(); // no Android, a notificação fica enquanto não há música
    P.waiting = performance.now() + ms;
    return new Promise((open) => (gate = { open, t: setTimeout(() => hurry() && V.emit('state'), ms) }));
  }
  function hurry() {
    if (!gate) return false;
    clearTimeout(gate.t);
    gate.open();
    gate = null;
    P.waiting = 0;
    return true;
  }

  // o: { at: de onde; ask: a pessoa está mexendo (pode abrir o pedido de permissão da pasta); picked: ela escolheu esta
  // música; back: ela pediu a anterior; again: a mesma audição continua (broke); wait: quantos ms esperar antes de ela
  // entrar }. Sem nada, é a lista passando sozinha.
  async function load(id, autoplay = true, o = {}) {
    const t = L.tracks.get(id);
    if (!t) return false;
    const my = ++token;
    hurry();
    P.over = false;
    P.interrupted = false;
    externalPause = -Infinity;
    away = '';
    const at = o.at || 0;
    const ask = !!o.ask && !document.hidden; // a tecla "próxima" do teclado, com a janela minimizada: ninguém veria o pedido
    how = o;
    wants = autoplay;
    if (!o.again) V.retro.end();
    P.current = id;
    P.pendingTime = at;
    lastTime = at;
    if (!o.again) {
      counted = false;
      listened = 0;
      // Retomando, do ponto salvo, a música que já tinha contado antes de recarregar: é a mesma
      // audição (não conta de novo). Começar do zero ou trocar de música é uma audição nova.
      if (resume && (resume.id !== id || !(at > 0))) resume = null;
      if (resume) {
        counted = true;
        listened = resume.s;
        V.retro.resume(id, resume.at, resume.s);
      }
    }
    P.loading = autoplay;
    const read = o.wait > 0 && autoplay && !o.again && !document.hidden && stay(o.wait);
    if (!o.again) V.emit('track', t);
    V.emit('state');
    let more = false; // não tocou, mas vem outra tentativa por aí
    try {
      if (!L.available(t)) throw err('session');
      if (!L.playable(t)) throw err('codec');
      // A música ainda está no <audio> ("próxima" e "anterior" em seguida, ou tocar a mesma de novo): só volta ao ponto
      // pedido. Buscar o arquivo outra vez deixaria o som de antes correndo, para recomeçar sozinho quando ele chegasse.
      reused = !o.again && loadedId === id && loadedTrack === t && !audio.error && audio.readyState > 0;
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
        const early = opened && opened.track === t && opened.id === id && opened.file;
        const file = await (early && ask ? early.catch(() => reach(t, true)) : early || reach(t, ask));
        if (my !== token) return false;
        opened = null;
        await V.som.ready();
        if (my !== token) return false;
        if (wants && V.emenda.needed()) {
          await V.emenda.hold(); // no Android, a notificação não pode sumir no meio da troca
          if (my !== token) return false;
        }
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(file);
        loadedTrack = t;
        loadedFile = file;
        loadedId = L.shown(id); // enquanto abria, a música pode ter passado para outro arquivo dela (relink)
        placed = false;
        audio.src = url;
        audio.addEventListener('loadedmetadata', place, { once: true });
      }
      resume = null; // se der erro antes daqui (permissão da pasta), a nova tentativa ainda retoma
      V.eq.swap(); // a curva desta música
      applyVolume();
      mediaMeta(t);
      if (read) await read;
      if (my !== token) return false;
      if (wants) {
        await audio.play();
        if (my !== token) return false;
        if (failedToken === my) more = true; // falhou nesse meio-tempo, e já há outra tentativa andando
        else told();
      }
      return true;
    } catch (e) {
      if (my !== token) return false;
      hurry();
      // Uma falha do <audio> chega por aqui e pelo evento 'error', que cuida dela.
      if (my === failedToken || (audio.error && loadedId === id)) more = true;
      else if (e && (e.name === 'AbortError' || e.name === 'NotAllowedError')) more = audio.paused && held(t);
      else more = failed(t, codeOf(e));
      return false;
    } finally {
      if (my === token && !more) {
        P.loading = false;
        V.emit('state');
        persist();
      }
    }
  }

  /* ---------- o que não toca ---------- */
  // Com a janela minimizada ou a tela apagada ninguém vê um aviso nem escolhe outra música: a lista não pode parar por
  // causa de um arquivo. O que não abre fica para trás, sem limite e sem passar pela tela, e a pessoa fica sabendo quando
  // voltar (play-skip). Se nada mais abre, a lista para na primeira que falhou e diz por quê (play-stop).
  const bad = new Set(); // ids: a lista passa direto por elas (ok), até uma tocar ou alguém mexer no player
  const shut = new Set(); // rootIds: a pasta inteira, sem permissão ou que não está mais lá
  let news = []; // { track, code, all }: as que ficaram para trás desde a última que tocou; all: a pasta toda dela
  let opened = null; // { id, file, good }: o arquivo da próxima, aberto antes da hora
  let flops = 0; // as que tentaram tocar e falharam, em seguida
  let redo = null; // { id, n, at }: as novas tentativas da mesma música
  let era = 0;
  function clean() {
    era++;
    bad.clear();
    shut.clear();
    news = [];
  }
  // Alguém mexeu no player: tudo merece outra tentativa.
  function fresh() {
    clean();
    flops = 0;
    redo = null;
  }
  // Uma música começou: conta as que ficaram no caminho (ela mesma pode ter aberto na segunda chance).
  function told() {
    const list = news.filter((x) => x.track.id !== P.current);
    clean();
    if (list.length) V.emit('play-skip', { list });
  }

  async function miss(t, code, my = era) {
    if (my !== era || bad.has(t.id)) return;
    bad.add(t.id);
    // Três da mesma pasta (ou duas que nem respondem): se a pasta inteira não está lá, como num HD desligado, não procura
    // uma por uma.
    const root = t.rootId;
    const many = root && news.filter((x) => x.track.rootId === root).length > (code === 'slow' ? 0 : 1);
    const all = code === 'permission' || (!!many && !(await within(L.rootOpens(root), 5000).catch(() => false)));
    if (my !== era) return;
    if (all && root) shut.add(root);
    news.push({ track: t, code, all });
  }

  // Abre a próxima antes da hora: nos últimos segundos da atual ou, já em silêncio, à procura de uma que toque.
  function prepare(id) {
    const t = L.tracks.get(id);
    const my = era;
    const file = reach(t, false);
    const mine = { id, file, track: t };
    mine.good = file.then(
      () => true,
      async (e) => {
        if (opened === mine) opened = null;
        await miss(t, codeOf(e), my);
        return false;
      }
    );
    opened = mine;
    return mine.good;
  }

  // A atual não tocou. Devolve true quando vem outra tentativa por aí.
  function failed(t, code) {
    if (failedToken === token) return true;
    failedToken = token;
    if (!wants) return false; // ficaria só pronta e parada: o motivo aparece quando a pessoa apertar play
    if (code === 'permission' && how.picked) {
      wants = false; // a pessoa escolheu esta: espera o clique em "Permitir"
      V.emit('play-error', { track: t, code });
      return false;
    }
    if (++flops > 8) return stop(t, code);
    search(t, code);
    return true;
  }
  const PATIENCE = 90000; // procurando em silêncio
  async function search(t, code) {
    const my = token;
    const c = P.ctx;
    const end = performance.now() + PATIENCE;
    P.loading = true;
    V.emit('state');
    await miss(t, code);
    if (my !== token) return;
    if (how.back && c && !P.fromQueue && behind() >= 0) return void go(behind(), true, how);
    for (let id = coming(); id && wants && performance.now() < end; id = coming()) {
      const good = await (opened && opened.id === id ? opened.good : prepare(id));
      if (my !== token) return;
      if (good && wants) return void next(false);
    }
    if (wants) return void stop(t, code);
    P.loading = false; // a pessoa pausou no meio da procura
    V.emit('state');
    persist();
  }
  // A que a lista tocaria agora. No aleatório que recomeça, a primeira da volta seguinte só sai na hora: vale qualquer uma.
  const coming = () => peek(1) || (P.repeat === 'all' && P.ctx && P.ctx.ids.find((id) => id !== P.ctx.bye && ok(id))) || null;

  // Para de vez, com o motivo na tela. Tocar tenta de novo, do mesmo ponto.
  function stop(t, code) {
    const list = news;
    fresh();
    wants = false;
    P.loading = false;
    audio.pause();
    V.emit('state');
    persist();
    V.emit('play-stop', { track: t, code, list });
    return false;
  }

  // O navegador ou o sistema não deixou a música começar, e ninguém pediu para parar. No computador, uma nova tentativa
  // costuma bastar. No celular quem está com o som é uma ligação ou outro app, e a Trilha não disputa com eles.
  let nudged = -1;
  function held(t) {
    const my = token;
    if (!wants) return false;
    if (KEYS || nudged === my) return stop(t, 'held');
    nudged = my;
    P.loading = true;
    setTimeout(() => {
      if (my !== token) return;
      if (wants) return void audio.play().then(told, () => my === token && held(t));
      P.loading = false; // a pessoa pausou nesse meio-tempo
      V.emit('state');
    }, 1500);
    return true;
  }

  // A música parou no meio. A saída de som falha quando um fone desliga ou o Windows troca de saída, e costuma voltar em
  // instantes: tenta de novo, do mesmo ponto, esperando cada vez um pouco mais. Um arquivo ganha uma nova tentativa só, também
  // quando falha ao abrir: ele pode ter mudado, ou o celular estava sem fôlego, e pular a música seria andar duas.
  const WAITS = [300, 1000, 2000, 4000, 8000, 10000];
  function broke(why, at) {
    hurry();
    const id = P.current;
    const t = L.tracks.get(id);
    loadedId = null;
    loadedFile = null;
    placed = false;
    P.pendingTime = at;
    if (!wants) return void V.emit('state'); // pausada: abre de novo quando a pessoa tocar
    if (!redo || redo.id !== id) redo = { id, n: 0 };
    redo.at = at;
    const wait = why === 'sound' ? WAITS[redo.n] : redo.n ? undefined : 0;
    redo.n++;
    if (wait === undefined) return void (why === 'sound' ? stop(t, why) : failed(t, why));
    failedToken = token; // o play() que ainda esperava é da mesma falha
    const my = token;
    P.loading = true;
    V.emit('state');
    setTimeout(() => my === token && load(id, wants, { ...how, at, again: true }), wait);
  }
  audio.addEventListener('error', () => {
    if (!loadedId || audio.src === silent || !audio.error) return;
    if (loadedId === P.current) {
      const { code, message } = audio.error;
      const out = /RENDERER|CUBEB/.test(message || ''); // como o Chrome e o Firefox chamam a saída de som
      return broke(out ? 'sound' : code === 4 ? 'codec' : 'error', placed ? audio.currentTime : P.pendingTime);
    }
    loadedId = null; // a de antes, que ainda soava enquanto a nova abre
    loadedFile = null;
  });

  // A vigia. Era para haver som, e o tempo da música não anda: seja qual for o motivo, a lista não fica muda para sempre.
  let beat = -1;
  let still = 0;
  setInterval(() => {
    const now = audio.currentTime;
    const ctx = V.som.context();
    const idle = !wants || P.waiting || !loadedId || loadedId !== P.current || now !== beat || (ctx && ctx.state === 'interrupted'); // o CD ainda sendo lido, ou uma ligação no iPhone
    beat = now;
    if (idle) return void (still = 0);
    const fed = audio.readyState > 2; // há o que tocar: quem não anda é a saída de som
    if (++still < (fed ? 3 : 6)) return;
    still = 0;
    if (audio.ended || audio.duration - now < 0.5) finished();
    else broke(fed ? 'sound' : 'slow', placed ? now : P.pendingTime);
  }, 5000);

  /* ---------- navegação no contexto ---------- */
  const ok = (id) => {
    const t = L.tracks.get(id);
    return !!t && L.available(t) && L.playable(t) && !bad.has(id) && !shut.has(t.rootId);
  };
  // Primeira posição tocável a partir de start, andando em dir (+1/-1); -1 se não houver.
  function findFrom(start, dir) {
    const c = P.ctx;
    for (let p = start; p >= 0 && p < c.order.length; p += dir) if (ok(c.ids[c.order[p]])) return p;
    return -1;
  }
  // P.ctx é { ids: a lista; order: a ordem de tocar, em posições dela; pos: onde está, na ordem; src: de onde veio; past }.
  // past são os ids do que já tocou nesta volta da lista, da mais antiga para a mais nova. É por ele que o aleatório não
  // repete: o que está ali só volta quando a lista acaba (next) ou começa de novo (playContext).
  const here = (c) => c.ids[c.order[c.pos]];
  // A música acabou, pelo evento ended ou pela vigia (o <audio> que empaca no fim): a próxima, e o timer "no fim da música".
  function finished() {
    // Um arquivo cortado acaba assim que começa, sem erro nenhum: era como se um toque andasse duas, e ninguém dizia (2.8.8).
    const t = L.tracks.get(P.current);
    if (t && !(audio.duration >= 1)) {
      if (++flops > 8) return stop(t, 'empty');
      news.push({ track: t, code: 'empty' });
    }
    next(false);
    alone = { at: performance.now(), id: P.current, ctx: P.ctx };
    if (P.nap && P.nap.end) rest(); // a próxima já fica na tela, pausada
  }
  // Um comando, uma música (2.8). Quem pede a próxima no instante em que a de agora acaba queria sair dela, e ela já saiu: em menos
  // de 400 ms, ninguém viu a seguinte entrar para não a querer.
  let alone = null; // a última que entrou sem ninguém pedir, e quando
  const passed = (at) => !!alone && at - alone.at < 400 && alone.id === P.current && alone.ctx === P.ctx && isOn();
  // Com a tela travada, os toques esperam na fila do navegador, e chegam juntos: quem tocou de novo antes de ver a primeira troca
  // queria andar uma só (2.8.8). at: quando o dedo tocou. Com a tela respondendo, cada toque continua valendo um.
  let moved = -Infinity; // quando a última troca pedida por um toque aconteceu
  const stuck = (at) => performance.now() - at > 400 && at < moved;
  const note = (c, id) => (c.past = [...c.past.filter((x) => x !== id), id]);
  // A música que a pessoa tirou da playlist enquanto ela tocava (c.bye) já deu a vez: sai da lista.
  function shed() {
    const c = P.ctx;
    const id = c?.bye;
    if (!id) return;
    delete c.bye;
    c.past = c.past.filter((x) => x !== id);
    for (let p = c.order.length - 1; p >= 0; p--) if (p !== c.pos && c.ids[c.order[p]] === id) take(p);
  }
  function go(pos, autoplay = true, o) {
    const c = P.ctx;
    if (c.pos >= 0 && pos !== c.pos && !bad.has(here(c))) note(c, here(c)); // a que não abriu não conta como tocada
    c.pos = pos;
    if (here(c) !== c.bye) shed();
    P.fromQueue = false;
    V.emit('queue');
    return load(here(c), autoplay, o);
  }
  // A música da lista já começou? Não, quando a lista acabou e está parada no começo da volta seguinte.
  const begun = () => P.fromQueue || isOn() || time() > 0;

  // A ordem da lista, sem sorteio. No Modo CD, uma que mistura CDs toca um de cada vez, na ordem em que eles aparecem nela: Próxima
  // segue o CD que está no aparelho (2.8). As músicas sem álbum ficam na ordem da lista.
  function row(c, byDisc) {
    if (!byDisc) return [...c.ids.keys()];
    const cds = new Map(), at = new Map();
    c.ids.forEach((id, i) => {
      const cd = L.albumOf.get(id);
      if (!cds.has(cd)) {
        cds.set(cd, []);
        const a = L.albums.get(cd);
        if (a && !a.loose) a.tracks.forEach((x, k) => at.set(x, k));
      }
      cds.get(cd).push(i);
    });
    const nth = (i) => at.get(c.ids[i]) ?? 0;
    return [...cds.values()].flatMap((cd) => cd.sort((a, b) => nth(a) - nth(b)));
  }
  // Põe a lista nessa ordem, sem trocar a música em que ela está.
  function lineUp(c, byDisc) {
    const cur = c.order[c.pos] ?? -1;
    c.order = row(c, byDisc);
    c.pos = cur < 0 ? cur : c.order.indexOf(cur);
  }
  const discs = () => !!V.fluxo?.on;
  const library = (src) => src?.type === 'songs'; // a coleção inteira, que ninguém escolheu música por música
  // O Modo CD abriu ou fechou: a coleção inteira passa a tocar como ele pede. Uma lista arrumada em "A seguir" fica como está.
  function arrange() {
    const c = P.ctx;
    if (P.shuffle || !c || !library(c.src)) return;
    const was = row(c, !discs());
    if (was.some((i, p) => i !== c.order[p])) return;
    lineUp(c, discs());
    if (!was.some((i, p) => i !== c.order[p])) return;
    V.emit('queue');
    persist();
  }

  // A ordem do aleatório, um sorteio puro: antes de pos, o que já tocou nesta volta; em pos, a música cur (a posição dela na
  // lista; sem ela, a primeira sorteada); depois, as que faltam. Cada uma entra uma vez só, mesmo que a lista a tenha duas.
  // rest: ids que já esperavam a vez, e continuam na mesma ordem entre eles (a pessoa pode ter arrumado).
  function deal(c, cur = -1, rest = []) {
    const heard = new Map(c.past.map((id, k) => [id, k]));
    const seen = new Set(cur >= 0 ? [c.ids[cur]] : []);
    const gone = [];
    const left = [];
    for (const i of c.ids.keys()) {
      if (i === cur) continue;
      const id = c.ids[i];
      (heard.has(id) || seen.has(id) ? gone : left).push(i);
      seen.add(id);
    }
    const when = (i) => heard.get(c.ids[i]) ?? -1;
    gone.sort((a, b) => when(a) - when(b));
    u.shuffle(left);
    const turn = new Map(rest.map((id, k) => [id, k]));
    const kept = left.filter((i) => turn.has(c.ids[i])).sort((a, b) => turn.get(c.ids[a]) - turn.get(c.ids[b]));
    let n = 0;
    c.order = [...gone, ...(cur >= 0 ? [cur] : []), ...left.map((i) => (turn.has(c.ids[i]) ? kept[n++] : i))];
    c.pos = gone.length;
  }
  // Escolher uma música no aleatório (i, a posição dela na lista) não recomeça o sorteio: ela toca já, as que tocaram não
  // voltam, e as que faltam ainda vêm, na ordem em que estavam. was: o contexto de antes, quando c é a mesma lista tocada de novo.
  function choose(c, i, was = c) {
    const on = begun();
    const rest = was.order.slice(was.pos + (on ? 1 : 0)).map((k) => was.ids[k]);
    c.past = on ? note(was, here(was)) : was.past;
    deal(c, i, rest);
  }

  // As que este navegador não toca, do lugar from até antes de to, na ordem: a pessoa fica sabendo, uma vez de cada, por que a
  // lista andou mais de uma, ou não começou pela primeira (told).
  // Quando foi um toque que passou por cima delas (asked), o aviso vem sempre: senão, da segunda vez, parecia que ele andou várias.
  const jumped = new Set();
  function over(c, from, to, asked) {
    for (let p = from; p < to; p++) {
      const t = L.tracks.get(c.ids[c.order[p]]);
      if (!t || ok(t.id) || bad.has(t.id) || shut.has(t.rootId) || (!asked && jumped.has(t.id))) continue;
      jumped.add(t.id);
      news.push({ track: t, code: L.available(t) ? 'codec' : 'session' });
    }
  }

  // index: a música escolhida na lista. Sem uma (null: o botão de tocar de um álbum, por exemplo), começa
  // pela primeira ou, com o aleatório ligado, por qualquer uma. first: pela primeira também com ele ligado, e as outras vêm
  // sorteadas. É como a pessoa põe um CD para tocar (2.8).
  function playContext(ids, index = null, src = null, opts = {}) {
    unlock();
    fresh();
    const picked = index != null;
    // O índice aponta para a lista recebida: desconta as músicas que já saíram da biblioteca antes
    // dele (uma lista na tela ainda sem redesenhar), senão toca a música errada.
    const gone = ids.map((id) => !L.tracks.has(id));
    if (index > 0) index -= gone.slice(0, index).filter(Boolean).length;
    ids = ids.filter((_, i) => !gone[i]);
    if (!ids.length) return;
    if (index >= ids.length) index = ids.length - 1; // a clicada era a última e saiu
    const before = { ctx: P.ctx, shuffle: P.shuffle, lent: P.lent };
    const again = !!src && !!before.ctx?.src && before.ctx.src.type === src.type && before.ctx.src.id === src.id; // a mesma lista
    // "Tocar no aleatório" é daquela lista. Ligado para sempre, o CD posto depois começava na faixa 1 e a Próxima ia para a 6:
    // um toque parecia andar várias (2.8.8). O botão do aleatório continua valendo para tudo, até a pessoa desligar.
    if (opts.shuffle) {
      if (!P.shuffle) P.lent = 1;
      P.shuffle = true;
    } else if (opts.shuffle === false || (P.lent && !again)) {
      P.shuffle = false;
      P.lent = 0;
    }
    if (index == null) index = P.shuffle && !opts.first ? -1 : 0;
    // own: as músicas que a pessoa marcou, na ordem dela. Nenhuma tela rearruma essa lista (setShuffle).
    const c = { ids, order: [...ids.keys()], pos: Math.max(0, index), src, past: [], ...((opts.own || !src) && { own: 1 }) };
    if (P.shuffle && opts.first) {
      // Sorteia com a primeira que toca já no lugar: a ordem do CD diz qual é.
      const one = ids.findIndex(ok);
      if (one > 0) over(c, 0, (index = one));
    }
    if (P.shuffle) {
      const was = before.shuffle && before.ctx;
      if (picked && was && again) choose(c, index, was);
      else deal(c, index);
    } else if (discs() && library(src)) {
      lineUp(c, true);
      if (!picked) c.pos = 0;
    }
    P.ctx = c;
    let pos = c.pos;
    if (!ok(here(c))) {
      const start = c.order[pos];
      const alt = findFrom(pos, 1);
      if (alt < 0) {
        // Nada tocável aqui: o que está tocando continua, com o contexto e o aleatório de antes
        // (senão "próxima" e o fim da música andariam numa lista que não toca).
        Object.assign(P, before);
        return V.emit('play-error', { track: L.tracks.get(ids[start]), code: L.available(L.tracks.get(ids[start])) ? 'codec' : 'session' });
      }
      over(c, pos, alt);
      c.pos = pos = alt;
    }
    inList = listIds();
    V.emit('mode');
    if (before.lent === 2 && !P.shuffle) V.emit('shuffle-off'); // ligado por uma versão anterior, que não guardava o motivo: a tela diz
    go(pos, true, { ask: true, picked, wait: opts.wait });
  }

  // As posições de uma sequência de números diferentes que já estão em ordem crescente, no maior número possível: as outras é que
  // mudaram de lugar.
  function inPlace(seq) {
    const tails = [], prev = [];
    seq.forEach((v, i) => {
      let a = 0, b = tails.length;
      while (a < b) {
        const m = (a + b) >> 1;
        if (seq[tails[m]] < v) a = m + 1;
        else b = m;
      }
      prev[i] = a ? tails[a - 1] : -1;
      tails[a] = i;
    });
    const out = new Set();
    for (let i = tails.length ? tails[tails.length - 1] : -1; i >= 0; i = prev[i]) out.add(i);
    return out;
  }
  // O lugar de cada posição da lista na playlist (at). Uma música que não está nela fica com a que vem antes.
  function ranks(c, list) {
    const at = new Map();
    list.forEach((id, k) => (at.has(id) ? at.get(id).push(k) : at.set(id, [k])));
    const seen = new Map();
    let last = -1;
    return c.ids.map((id) => {
      const k = at.get(id)?.[seen.get(id) || 0];
      if (k === undefined) return last;
      seen.set(id, (seen.get(id) || 0) + 1);
      return (last = k);
    });
  }
  /* A playlist que toca mudou de ordem, e o que vem a seguir muda junto (2.8.9, escolha da pessoa). was e now: as músicas dela, antes e agora.
   * Uma música arrastada vale pelo lugar novo: abaixo da que toca, ainda vem; acima, não. Quando quem mudou de lugar foi a que toca, ou
   * a playlist inteira foi ordenada, o que faltava ouvir continua vindo, na ordem nova, e o que já passou não volta.
   * Não muda nada no aleatório, numa seleção da pessoa (own), nem numa lista que ela arrumou em "A seguir". */
  function reorder(c, was, now) {
    if (P.shuffle || c.own) return;
    const [old, rank] = [ranks(c, was), ranks(c, now)];
    const inBoth = new Set(now); // was e now têm as mesmas músicas
    const next = c.order.slice(c.pos + 1);
    if (next.some((i, k) => !inBoth.has(c.ids[i]) || (k && old[i] <= old[next[k - 1]]))) return; // arrumada à mão
    const cur = c.order[c.pos] ?? -1;
    const ahead = new Set(next);
    if (cur >= 0 && inBoth.has(c.ids[cur]) && !P.over) {
      const all = [...c.ids.keys()].filter((i) => inBoth.has(c.ids[i])).sort((a, b) => old[a] - old[b]);
      const fixed = (list) => new Set([...inPlace(list.map((i) => rank[i]))].map((k) => list[k]));
      const rest = all.filter((i) => i !== cur);
      let [stay, others] = [fixed(all), fixed(rest)];
      const self = others.size === stay.size; // tanto faz dizer que foi a que toca, ou outra, que mudou de lugar
      if (self) stay = others;
      const moved = rest.filter((i) => !stay.has(i));
      // Mais de um terço fora do lugar não é uma arrastada: a playlist foi ordenada ou embaralhada.
      if (moved.length <= Math.max(1, all.length / 3)) for (const i of moved) {
        if (rank[i] > rank[cur]) ahead.add(i);
        else if (old[i] > old[cur]) ahead.delete(i); // passou para cima dela; a que já estava acima continua como estava
      }
      // A vizinha de cima que passou para baixo, sem ter tocado: pode ter sido ela a arrastada, e então é para vir.
      if (self) for (const i of rest) if (old[i] === old[cur] - 1 && rank[i] === rank[cur] + 1 && !c.past.includes(c.ids[i])) ahead.add(i);
    }
    const by = (a, b) => rank[a] - rank[b] || a - b;
    const back = c.order.filter((i) => i !== cur && !ahead.has(i)).sort(by);
    c.order = [...back, ...(cur >= 0 ? [cur] : []), ...[...ahead].sort(by)];
    c.pos = cur >= 0 ? back.length : -1;
    c.turn = 1; // a volta seguinte é a playlist como ela está (round)
  }
  // A lista na ordem da playlist, sem mexer no que toca nem no que vem a seguir: é a ordem que vale ao desligar o aleatório.
  function settle(c, now) {
    const rank = ranks(c, now);
    const to = [...c.ids.keys()].sort((a, b) => rank[a] - rank[b] || a - b);
    const put = [];
    to.forEach((i, k) => (put[i] = k));
    c.ids = to.map((i) => c.ids[i]);
    c.order = c.order.map((i) => put[i]);
  }

  // A playlist que está tocando, como ela estava da última vez que mudou: o que a pessoa puser nela depois entra no que
  // vem a seguir (no fim; no meio, se foi no meio dela, como ao desfazer; no aleatório, em qualquer lugar), e o que tirar sai.
  let inList = null;
  const listIds = () => {
    const s = P.ctx && P.ctx.src;
    const p = s && s.type === 'playlist' && L.playlists.get(s.id);
    return p ? p.ids.slice() : null;
  };
  V.on('playlists', () => {
    const was = inList;
    inList = listIds();
    if (!was || !inList) return;
    const [old, now] = [new Set(was), new Set(inList)];
    const c = P.ctx;
    const out = new Set(was.filter((id) => !now.has(id)));
    for (let p = c.order.length - 1; out.size && p >= 0; p--) if (p !== c.pos && out.has(c.ids[c.order[p]])) take(p);
    // A que toca vai até o fim, e então sai da lista: com "Repetir tudo", ela voltava (2.8.8).
    const cur = here(c);
    if (out.has(cur)) c.bye = cur;
    else if (c.bye && now.has(c.bye)) delete c.bye;
    const has = new Set(c.ids);
    const put = inList.filter((id) => !old.has(id) && L.tracks.has(id) && !has.has(id));
    const name = L.playlists.get(c.src.id).name;
    const kept = [was.filter((id) => now.has(id)), inList.filter((id) => old.has(id))];
    const mixed = kept[0].some((id, k) => id !== kept[1][k]);
    if (!put.length && !out.size && !mixed && c.src.name === name) return;
    c.src = { ...c.src, name };
    if (mixed) reorder(c, kept[0], kept[1]);
    const fresh = new Set(put);
    let end = inList.length;
    while (end && fresh.has(inList[end - 1])) end--;
    // Fora do aleatório: logo depois da que está antes dela na playlist.
    const place = (id) => {
      let k = inList.indexOf(id);
      if (k >= end) return c.order.length;
      while (k-- > 0) {
        const p = c.order.findIndex((i) => c.ids[i] === inList[k]);
        if (p >= 0) return p + 1;
      }
      return 0;
    };
    for (const id of put) {
      const heard = c.past.includes(id); // já tocou nesta volta: o aleatório não a traz de novo
      const p = !P.shuffle ? place(id) : heard ? 0 : c.pos + 1 + Math.floor(Math.random() * (c.order.length - c.pos));
      c.order.splice(p, 0, c.ids.push(id) - 1);
      if (p <= c.pos) c.pos++;
    }
    if (!c.own && (put.length || mixed)) settle(c, inList);
    V.emit('queue');
    persist();
  });

  // A mesma música começa de novo (repetir uma, voltar ao começo): é uma nova audição, que
  // conta de novo pela regra de sempre. Fecha o registro do diário da anterior.
  function newListen() {
    V.retro.end();
    counted = false;
    listened = 0;
  }

  // quiet: a lista acabou porque a última música saiu da biblioteca, e não porque tocou até o fim. Não há o que anunciar.
  // when: a hora do toque (event.timeStamp), se foi um.
  async function next(manual = true, quiet = false, when = performance.now()) {
    if (manual && (passed(when) || stuck(when))) return;
    if (manual) moved = performance.now();
    if (P.over && !P.queue.some(ok)) return manual ? play() : undefined; // depois do fim, a próxima é a primeira
    if (manual) fresh();
    const o = { ask: manual };
    if (!manual && P.repeat === 'one' && P.current && loadedId === P.current) {
      newListen();
      lastTime = 0;
      audio.currentTime = 0;
      return audio.play().catch(() => held(L.tracks.get(P.current)));
    }
    while (P.queue.length) {
      const id = P.queue.shift();
      if (ok(id)) return playQueued(id, o);
      const t = L.tracks.get(id);
      if (t && !bad.has(id)) news.push({ track: t, code: L.available(t) ? 'codec' : 'session' });
    }
    const c = P.ctx;
    const pos = c ? findFrom(c.pos + 1, 1) : -1;
    if (pos >= 0) {
      over(c, c.pos + 1, pos, manual);
      return go(pos, true, o);
    }
    const lives = !!c && c.ids.some((id) => id !== c.bye && ok(id));
    const again = lives && P.repeat === 'all';
    // A lista não acabou: as que faltam é que não abrem. Fica na primeira delas, que ganha a última chance (search para nela).
    const p = again || !c ? -1 : c.order.findIndex((i, p) => (p > c.pos || P.repeat === 'all') && bad.has(c.ids[i]));
    if (p >= 0) return go(p, true, o);
    if (!lives) {
      wants = false;
      return told();
    }
    // A lista acabou: a volta seguinte começa ou, sem "repetir tudo", fica pronta e pausada.
    P.over = !again && !quiet && !P.fromQueue && !!P.ending && P.ending(c.src);
    const end = !again && !quiet && (c.ids.length > 1 || P.over);
    const done = P.over ? halt() : round(again, o);
    if (again) return done;
    if (P.over) {
      newListen();
      savePos();
      persist();
    }
    // Vista de longe, uma lista que acabou é igual a uma que parou sozinha: a tela diz.
    told();
    if (end) V.emit('play-end', { src: c.src, shuffle: P.shuffle });
    return done;
  }
  // A volta seguinte da lista, do começo. No aleatório ela tem outra ordem, que não começa pela música que acabou de tocar.
  function round(on, o) {
    const c = P.ctx;
    c.past = [];
    if (c.bye && c.ids.length > 1) {
      c.pos = -1;
      shed();
    }
    if (c.turn && !P.shuffle) lineUp(c);
    delete c.turn;
    c.pos = 0;
    if (P.shuffle) {
      // Um álbum que tocou inteiro começa de novo pela primeira música. Com "Repetir tudo", a volta é outro sorteio.
      const one = P.repeat !== 'all' && c.src?.type === 'album' ? c.ids.findIndex(ok) : -1;
      deal(c, one);
      if (one < 0 && here(c) === P.current && c.pos + 1 < c.order.length) c.order.push(...c.order.splice(c.pos, 1));
    }
    c.pos = findFrom(c.pos, 1);
    return go(c.pos, on, o);
  }
  // A tela que mostrava o fim da lista saiu de cena: a volta seguinte fica pronta, e pausada.
  function rewind() {
    if (!P.over) return;
    if (P.ctx && P.ctx.ids.some(ok)) return void round(false);
    P.over = false;
    V.emit('state');
  }
  // Uma música da fila conta como tocada nesta volta: se ela também está na lista, o aleatório não a traz de novo.
  function playQueued(id, o) {
    const c = P.ctx;
    P.fromQueue = true;
    if (c) {
      note(c, id);
      const p = P.shuffle ? waiting(id) : -1;
      if (p >= 0) {
        // Se a origem saiu durante a fila, pos é -1. O primeiro lugar livre é o zero.
        c.order.splice(Math.max(0, c.pos), 0, c.order.splice(p, 1)[0]);
        c.pos++;
      }
    }
    V.emit('queue');
    return load(id, true, o);
  }
  // Onde, na ordem, esta música espera a vez (-1: não vem mais).
  const waiting = (id) => P.ctx.order.findIndex((i, p) => p > P.ctx.pos && P.ctx.ids[i] === id);

  // A posição da música de antes desta (-1: nenhuma). No aleatório, só vale uma que já tocou nesta volta.
  function behind() {
    const c = P.ctx;
    let p = findFrom(c.pos - 1, -1);
    while (P.shuffle && p >= 0 && !c.past.includes(c.ids[c.order[p]])) p = findFrom(p - 1, -1);
    return p;
  }

  // No Modo CD, a tecla, o fone e o gesto voltam uma faixa com um só comando.
  // Na Clássica, só o gesto (force) pula a regra dos três segundos.
  function prev(force, when = performance.now()) {
    unlock();
    if (stuck(when)) return;
    moved = performance.now();
    if (!P.ctx || P.over || (force !== true && !V.fluxo?.on && time() > 3)) return seek(0);
    fresh();
    const o = { ask: true, picked: true, back: true };
    if (P.fromQueue) {
      if (P.ctx.pos < 0) return seek(0);
      P.fromQueue = false;
      V.emit('queue');
      return load(P.ctx.ids[P.ctx.order[P.ctx.pos]], true, o);
    }
    const pos = behind();
    if (pos < 0) return seek(0);
    return go(pos, true, o);
  }

  // A música que viria com "próxima" (1) ou com "anterior" (-1), sem mudar nada: a capa que aparece por
  // baixo ao arrastar a do Fluxo. null: não há, ou só se sabe na hora (o aleatório que vai recomeçar).
  function peek(dir) {
    const c = P.ctx;
    const queued = dir > 0 && P.queue.find(ok);
    if (queued) return queued;
    if (!c) return null;
    let pos = dir > 0 ? findFrom(c.pos + 1, 1) : P.fromQueue ? c.pos : behind();
    if (dir > 0 && pos < 0 && P.repeat === 'all' && !P.shuffle) {
      if (c.turn) return c.ids.find((id) => id !== c.bye && ok(id)) || null; // a volta seguinte é na ordem nova (round)
      pos = findFrom(0, 1);
      if (pos >= 0 && c.ids[c.order[pos]] === c.bye) pos = findFrom(pos + 1, 1); // ela não volta
    }
    return pos < 0 ? null : c.ids[c.order[pos]];
  }

  /* Outro som precisa da saída: uma ligação, um vídeo, a voz do mapa. A Trilha não disputa nem adivinha: abrir a janela ou
     acender a tela não diz nada sobre quem está usando o som.
     No Android, quem pausa a música é o navegador, e é ele que a faz tocar de novo no fim: away fica 'volta'. Se nesse
     meio-tempo alguém pausou (o timer, o fone que saiu do lugar), ela não volta: 'fica'. */
  let away = '';
  // No iPhone, o navegador avisa (navigator.audioSession), e quem pausa e volta é a Trilha. A pausa dele pode chegar um
  // pouco antes do aviso.
  let externalPause = -Infinity;
  function interrupt() {
    if (P.interrupted || !P.current || audio.ended || (!wants && performance.now() - externalPause > 600)) return;
    P.interrupted = true;
    // Se o primeiro play ainda aguarda o evento playing, ele vai receber AbortError.
    if (loadedId === P.current && !audio.paused) P.loading = false;
    halt();
  }
  const session = navigator.audioSession;
  if (session && session.addEventListener) {
    session.addEventListener('statechange', () => {
      if (session.state === 'interrupted') interrupt();
      else if (session.state === 'active' && P.interrupted) P.nap && P.nap.at <= Date.now() ? rest() : play();
    });
  }

  function play() {
    P.interrupted = false;
    externalPause = -Infinity;
    away = '';
    unlock();
    if (P.over && P.ctx && P.ctx.ids.some(ok)) return void round(true, { ask: true });
    P.over = false;
    if (!P.current) {
      if (P.queue.some(ok)) return void next(); // nada tocou ainda, mas a pessoa já escolheu por onde começar
      const all = L.sorted([...L.tracks.keys()], 'artist');
      if (all.length) playContext(all, null, { type: 'songs', id: 'songs', name: 'Músicas' });
      return;
    }
    if ((loadedId !== P.current || loadedTrack !== L.tracks.get(P.current)) && !P.loading) return retry();
    wants = true;
    hurry();
    if (P.loading) return V.emit('state'); // já está abrindo: começa quando ficar pronta
    const my = token;
    audio.play().catch(() => {
      if (my !== token || !wants || !audio.paused) return;
      wants = false;
      V.emit('state');
    });
    V.emit('state'); // o botão muda na hora: o aviso do <audio> leva alguns centésimos de segundo
  }
  const pause = (preview = false) => {
    if (preview !== true && V.montar?.hear.id) {
      V.montar.hear.was = false;
      if (V.montar.hear.live) V.montar.hearStop(true);
    }
    P.interrupted = false;
    halt();
  };
  function halt() {
    externalPause = -Infinity;
    if (away) away = 'fica';
    wants = false; // se a música ainda está abrindo, ela fica pronta, mas não começa
    hurry();
    V.emenda.drop(); // antes dela, senão a notificação continuaria dizendo que toca
    audio.pause();
    V.emit('state');
  }
  const toggle = () => (isOn() && !P.waiting ? pause() : play()); // com o disco ainda sendo lido, é tocar já
  function seek(t) {
    if (!P.current) return;
    if (hurry() || P.over) {
      P.over = false; // voltar um pouco, no fim do CD, é voltar na última faixa
      V.emit('state');
    }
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
  function clearQueue() {
    P.queue = [];
    V.emit('queue');
    persist();
  }
  // "A seguir" é uma lista só: a fila e, depois dela, o resto de onde a música veio. n é o lugar nela (0: a próxima).
  // Tocar uma mais à frente pula as de antes. No aleatório, não: só ela passa na frente, e as outras ainda vão tocar.
  function playAhead(n) {
    if (!(n >= 0 && n < ahead())) return;
    unlock();
    fresh();
    const o = { ask: true, picked: true };
    if (n < P.queue.length) return void playQueued(P.shuffle ? P.queue.splice(n, 1)[0] : P.queue.splice(0, n + 1).pop(), o);
    const c = P.ctx;
    const pos = slot(n);
    if (!P.shuffle) {
      P.queue = [];
      return void go(pos, true, o);
    }
    choose(c, c.order[pos]);
    go(c.pos, true, o);
  }
  // Tira da lista a que está na posição p da ordem (nunca a que toca). Sai das duas, porque a ordem é sempre uma permutação
  // da lista (restore confere).
  function take(p) {
    const c = P.ctx;
    const [x] = c.order.splice(p, 1);
    const [id] = c.ids.splice(x, 1);
    c.order = c.order.map((i) => (i > x ? i - 1 : i));
    if (p < c.pos) c.pos--;
    return id;
  }
  // A prévia da fila e os comandos por posição usam as mesmas posições visíveis.
  // No aleatório, a faixa antecipada pela fila não aparece de novo no contexto.
  function slots(limit = Infinity) {
    const c = P.ctx, out = [];
    if (!c) return out;
    const scheduled = P.shuffle && P.queue.length ? new Set(P.queue) : null;
    for (let i = c.pos + 1; i < c.order.length && out.length < limit; i++)
      if (!scheduled?.has(c.ids[c.order[i]])) out.push(i);
    return out;
  }
  const slot = (n) => slots(n - P.queue.length + 1)[n - P.queue.length];
  const ahead = () => P.queue.length + slots().length;
  function removeAhead(n) {
    if (!(n >= 0 && n < ahead())) return;
    const c = P.ctx;
    if (n < P.queue.length) P.queue.splice(n, 1);
    else {
      // Vai para o começo de past: ela não volta nesta volta, nem é a "anterior" de ninguém.
      const id = take(slot(n));
      if (!c.past.includes(id)) c.past.unshift(id);
    }
    V.emit('queue');
    persist();
  }
  // Muda de lugar: from sai de onde está e fica em to. Uma música do resto que sobe até a fila passa a ser da fila (e
  // fica nela mesmo se a pessoa tocar outro álbum); uma da fila que desce entra no resto. A playlist ou o álbum de onde
  // elas vieram não muda.
  function moveAhead(from, to) {
    const n = P.queue.length;
    if (from === to || ![from, to].every((i) => i >= 0 && i < ahead())) return;
    const c = P.ctx;
    if (c && to >= n) delete c.turn; // arrumada à mão: vale a ordem da pessoa, também na volta seguinte
    const a = from >= n ? slot(from) : -1, b = to >= n ? slot(to) : -1;
    if (from < n) {
      const [id] = P.queue.splice(from, 1);
      if (to < n) P.queue.splice(to, 0, id);
      else {
        // No aleatório cada música vem uma vez só: se esta já esperava a vez, é a mesma que muda de lugar.
        const p = P.shuffle ? waiting(id) : -1;
        const x = p < 0 ? c.ids.push(id) - 1 : c.order.splice(p, 1)[0];
        const at = b + 1;
        c.order.splice(p >= 0 && p < at ? at - 1 : at, 0, x);
      }
    } else if (to < n) P.queue.splice(to, 0, take(a));
    else {
      const [x] = c.order.splice(a, 1);
      c.order.splice(b, 0, x);
    }
    V.emit('queue');
    persist();
  }
  // O que vem depois: a fila manual e o resto do contexto (até limit).
  function upcoming(limit = 100) {
    const c = P.ctx;
    const rest = slots(limit).map((i) => c.ids[c.order[i]]);
    return { queue: P.queue.slice(), next: rest, src: c && c.src };
  }

  /* ---------- modos ---------- */
  function setShuffle(on) {
    P.shuffle = on;
    P.lent = 0;
    const c = P.ctx;
    if (c) {
      const cur = c.order[c.pos] ?? -1;
      if (on) {
        deal(c, cur);
        if (cur < 0) c.pos--;
      }
      else lineUp(c, discs() && c.src && !c.own && !['album', 'playlist', 'liked', 'mix'].includes(c.src?.type));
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
  audio.addEventListener('play', () => {
    if ((P.interrupted || (away === 'fica' && !wants)) && !audio.paused) return audio.pause();
    away = '';
    if (loadedId && isPlaying()) wants = true; // também quando é o sistema que retoma, depois de uma ligação
    V.emit('state');
  });
  audio.addEventListener('pause', () => {
    // Ninguém da Trilha pausou, e a música não acabou: o sistema precisou do som (uma ligação, outro app).
    if (wants && audio.paused && !P.loading && loadedId === P.current && !audio.ended) {
      externalPause = performance.now();
      away = 'volta';
      if (!session && !how.ask && audio.currentTime < 2) held(L.tracks.get(P.current));
      else wants = false;
    }
    V.emit('state');
    savePos();
    V.retro.flush();
  });
  audio.addEventListener('playing', () => {
    if (loadedId === P.current) P.loading = false;
    V.emit('state');
  });
  audio.addEventListener('waiting', () => V.emit('state'));
  audio.addEventListener('ended', () => {
    if (!loadedId || loadedId !== P.current) return; // a de antes acabou com a nova abrindo: a nova já vem
    finished();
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
    if (listened > 1) flops = 0; // esta toca
    if (redo && ct > redo.at + 3) redo = null;
    const t = L.tracks.get(loadedId);
    const dur = audio.duration || (t && t.duration) || 0;
    if (!counted && t && listened >= Math.min(30, Math.max(5, dur * 0.5))) {
      counted = true;
      const at = L.countPlay(t.id, P.fromQueue ? { type: 'queue' } : P.ctx && P.ctx.src);
      V.retro.start(t.id, listened, at);
    } else if (counted) V.retro.progress(listened);
    // Com P.loading, esta ainda não disse quais ficaram para trás (told): as seguintes esperam.
    if (wants && !P.loading && dur && dur - ct < 30 && P.repeat !== 'one') {
      const id = peek(1);
      if (id && id !== P.current && !(opened && opened.id === id)) prepare(id);
    }
    if (P.nap && P.nap.at - Date.now() < FADE) doze();
    V.emit('time');
    positionState();
    savePosSoon();
  });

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
  // Há fone e carro que mandam o mesmo comando duas vezes, e uma tecla de mídia segurada repete sozinha. Dois toques de verdade
  // ficam a mais de 110 ms um do outro.
  let press = { at: -Infinity };
  function pressed(what) {
    const was = press;
    press = { what, at: performance.now() };
    return was.what !== what || press.at - was.at > 110;
  }
  try {
    const ms = navigator.mediaSession;
    const H = {
      play: () => play(),
      pause: () => pause(),
      stop: () => pause(),
      previoustrack: () => pressed('prev') && prev(),
      nexttrack: () => pressed('next') && next(),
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
    return e && L.shown(e.id) === P.current ? { id: P.current, at: e.at, s: e.s } : resume;
  };
  // O fim de um CD é só da tela: ao abrir de novo, a lista está no começo.
  const spot = () => P.current && { id: P.current, t: P.over ? 0 : time() };
  function place() {
    const c = P.ctx;
    if (!P.over || !c) return { ctx: c, current: P.current };
    const order = P.shuffle ? u.shuffle([...c.order]) : c.order;
    return { ctx: { ...c, order, pos: 0, past: [] }, current: c.ids[order[0]] };
  }
  // v: 2 desde a 1.7.1, quando o volume de quem nunca mexeu nele passou de 80% para 100% (ver restore).
  const snapshot = () => ({
    v: 2, ...place(), queue: P.queue, fromQueue: P.fromQueue,
    shuffle: P.shuffle, lent: P.lent, repeat: P.repeat, volume: P.volume, muted: P.muted, rg: P.rg,
    pos: spot(), heard: heard(), at: Date.now(),
  });
  const persistNow = () => restored && store.setKv('player', snapshot());
  const persist = u.debounce(persistNow, 500);
  const savePos = () => P.current && store.setKv('pos', spot());
  const savePosSoon = u.throttle(savePos, 5000);
  // Ao sair (fechar a aba, recarregar, trocar de app no celular), grava na hora. A página pode
  // sumir antes de o IndexedDB terminar, então vai também uma cópia síncrona no localStorage.
  const flush = () => {
    if (V.copia && V.copia.mute) return; // outra cópia da Trilha tem a vez (copias.js): o estado daqui está velho
    // Enquanto a fila e a posição ainda estão vindo do banco, a fila vazia não vale.
    if (!restored || !store.persistent) return;
    const s = snapshot();
    store.setKv('player', s);
    savePos();
    V.retro.flush();
    try {
      localStorage.setItem(LS, JSON.stringify(s));
    } catch {}
  };
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    if (hurry()) V.emit('state'); // ninguém olha o disco: a música entra já
    flush();
  });

  // Tira do contexto as músicas que saíram da biblioteca, mantendo a ordem e a posição.
  // Uma playlist pode repetir a mesma música, por isso o mapa é por posição, não por id. out: outras posições que saem.
  function pruneCtx(c, out) {
    const remap = [];
    const ids = [];
    c.ids.forEach((id, i) => (remap[i] = L.tracks.has(id) && !(out && out.has(i)) ? ids.push(id) - 1 : -1));
    if (!ids.length) return null;
    const order = [];
    // Se a origem da fila sumiu, a primeira sobrevivente ainda está por tocar.
    let pos = P.fromQueue ? -1 : 0;
    c.order.forEach((i, p) => {
      if (remap[i] < 0) return;
      if (p <= c.pos) pos = order.length; // a atual, ou a última que sobrou antes dela
      order.push(remap[i]);
    });
    // Até a 1.9.10 o que já tocou não era guardado: no aleatório, é o que está antes da atual na ordem.
    const past = Array.isArray(c.past) ? c.past.filter((id) => L.tracks.has(id)) : P.shuffle ? order.slice(0, pos).map((i) => ids[i]) : [];
    return follow({ ...c, ids, order, pos, past });
  }
  // O álbum que toca se juntou a outro (library.js, unite): a lista passa a ser desse.
  function follow(c) {
    const a = c && c.src && c.src.type === 'album' && L.album(c.src.id);
    return a && a.id !== c.src.id ? { ...c, src: { ...c.src, id: a.id, name: a.title } } : c;
  }
  // O mesmo com a troca dos ids: a música que estava em dois arquivos (library.js, fold) segue com o id da que aparece. Se
  // as duas estavam na lista, fica uma: a que toca agora ou, das outras, a que vinha antes (o aleatório não a repete).
  function relink(c) {
    const ids = c.ids.map(L.shown);
    const both = new Set(ids.filter((id, i) => id !== c.ids[i]));
    if (!both.size) return pruneCtx(c);
    const cur = c.order[c.pos];
    const seen = new Set([ids[cur]]);
    const out = new Set();
    for (const i of c.order) if (i !== cur && both.has(ids[i])) seen.has(ids[i]) ? out.add(i) : seen.add(ids[i]);
    const past = Array.isArray(c.past) ? [...new Set(c.past.map(L.shown))] : c.past;
    return pruneCtx({ ...c, ids, past, ...(c.bye && { bye: L.shown(c.bye) }) }, out);
  }
  // Uma lista de ids com a mesma troca, sem pôr de novo uma que já está nela.
  function relinked(list) {
    const have = new Set(list);
    return list.flatMap((id) => {
      const to = L.shown(id);
      if (to === id) return [id];
      return have.has(to) ? [] : (have.add(to), [to]);
    });
  }
  let restored = false; // antes disso não há o que trocar, e gravar apagaria o que estava guardado
  V.on('gemeas', (news) => {
    if (!restored) return;
    P.queue = relinked(P.queue);
    if (P.ctx) P.ctx = relink(P.ctx);
    if (inList) inList = listIds();
    if (opened && news.has(opened.id)) opened = null;
    if (news.has(loadedId)) loadedId = news.get(loadedId); // o som continua, do arquivo que já estava aberto
    for (const x of [resume, redo]) if (x && news.has(x.id)) x.id = news.get(x.id);
    if (news.has(P.current)) {
      P.current = news.get(P.current);
      V.emit('track', L.tracks.get(P.current));
    }
    V.emit('queue');
    persist();
  });

  async function restore() {
    let s = await store.kv('player', null, true);
    let fromMirror = false;
    try {
      const m = JSON.parse(localStorage.getItem(LS) || 'null');
      if (m && (!s || (m.at || 0) > (s.at || 0))) (s = m), (fromMirror = true);
    } catch {}
    if (s) {
      P.shuffle = !!s.shuffle;
      P.lent = !P.shuffle ? 0 : 'lent' in s ? (s.lent === 1 || s.lent === 2 ? s.lent : 0) : 2;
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
      // Um estado estragado (outra versão, gravação cortada) não pode impedir a Trilha de abrir.
      P.queue = relinked(Array.isArray(s.queue) ? s.queue.filter((id) => typeof id === 'string') : []).filter((id) => L.tracks.has(id));
      const c = s.ctx;
      const valid = c && Array.isArray(c.ids) && Array.isArray(c.order) && c.ids.length === c.order.length && Number.isInteger(c.pos) && c.pos >= (s.fromQueue ? -1 : 0) && c.pos < c.order.length && new Set(c.order).size === c.order.length;
      P.fromQueue = !!s.fromQueue;
      if (valid && c.order.every((i) => Number.isInteger(i) && i >= 0 && i < c.ids.length)) P.ctx = relink(c);
      P.fromQueue = !!s.fromQueue && !!P.ctx;
      inList = listIds();
      const cur = s.current && L.shown(s.current);
      if (cur && L.tracks.has(cur)) P.current = cur;
      const h = s.heard;
      const zera = +(await store.kv('sync:zera', 0)) || 0; // o histórico até aqui foi apagado
      if (P.current && h && L.shown(h.id) === P.current && h.at > zera) resume = { id: P.current, at: +h.at, s: Math.max(0, +h.s || 0) };
    }
    const pos = fromMirror && s.pos ? s.pos : await store.kv('pos', null, true);
    if (P.current && pos && L.shown(pos.id) === P.current) P.pendingTime = +pos.t || 0;
    restored = true;
    applyVolume();
    if (P.current) V.emit('track', L.tracks.get(P.current));
    V.emit('mode');
    V.emit('volume');
    V.emit('queue');
    V.emit('state');
  }

  // O histórico de escuta foi apagado: a audição salva não volta para o diário.
  // t: até quando, se foi no outro aparelho. Guarda já: senão, ela voltava na abertura seguinte (2.8.8).
  V.on('listens-cleared', (t) => {
    if (!resume || (t > 0 && resume.at > t)) return;
    resume = null;
    persistNow();
  });
  // Capa trocada (artwork.js): a notificação do sistema também troca.
  V.on('art', () => {
    const t = L.tracks.get(P.current);
    if (t) mediaMeta(t);
  });

  // A biblioteca mudou (remoções): tira do player o que sumiu.
  V.on('library', () => {
    P.queue = P.queue.filter((id) => L.tracks.has(id));
    const c = P.ctx;
    const cut = P.current && !L.tracks.has(P.current);
    // Nada sobrou da que saiu para trás: a que viria a seguir é a primeira da lista, e não a segunda.
    const first = cut && c && !c.order.slice(0, c.pos + 1).some((i) => L.tracks.has(c.ids[i]));
    if (c) P.ctx = c.ids.every((id) => L.tracks.has(id)) ? follow(c) : pruneCtx(c);
    if (cut) {
      P.interrupted = false;
      token++; // um load() dessa música ainda esperando o arquivo não pode mais tocá-la
      hurry();
      P.over = false;
      wants = false;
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
      // A lista não acaba com ela: a que viria a seguir fica na tela, pausada.
      const p = first && P.ctx ? findFrom(0, 1) : -1;
      const queued = P.queue.some(ok);
      if (p >= 0 && !queued) go(p, false);
      else {
        if (p >= 0) P.queue.push(P.ctx.ids[P.ctx.order[p]]); // as da fila vêm antes, e a primeira da lista não é pulada
        next(false, true);
        halt();
      }
      if (!P.current) V.emit('track', null);
    }
    V.emit('queue');
  });

  // O primeiro toque destrava o áudio com silêncio. Nesse instante os dois ids são nulos.
  const isLoaded = () => !!loadedId && loadedId === P.current;
  const isPlaying = () => isLoaded() && !audio.paused;
  // Tocando ou abrindo para tocar: é o que o botão mostra, e ele não pisca entre uma música e outra.
  const isOn = () => P.interrupted || (P.loading ? wants : isPlaying());
  const ready = () => isLoaded() && placed;
  const time = () => (!P.current ? 0 : P.over ? duration() : (ready() ? audio.currentTime : P.pendingTime) || 0);
  const duration = () => {
    if (!P.current) return 0;
    const t = L.tracks.get(P.current);
    return (loadedId === P.current && isFinite(audio.duration) && audio.duration) || (t && t.duration) || 0;
  };
  // Abre de novo a atual, de onde estava: depois de a pessoa permitir a pasta, ou de uma parada (stop).
  const retry = () => {
    if (!P.current) return;
    fresh();
    return load(P.current, true, { at: time(), ask: true, picked: true });
  };

  Object.assign(P, {
    unlock, playContext, next, prev, peek, rewind, play, pause, toggle, seek, addToQueue, playNext, clearQueue,
    playAhead, removeAhead, moveAhead, upcoming, setShuffle, arrange, cycleRepeat, setVolume, toggleMute, setRG, sleepIn, level, restore, isPlaying, isOn, time, duration, retry, flush,
    isBusy: () => wants || P.interrupted, // também no instante entre uma música e outra
    isLoaded,
    currentFile: () => loadedId === P.current ? loadedFile : null,
  });
  V.player = P;
})();
