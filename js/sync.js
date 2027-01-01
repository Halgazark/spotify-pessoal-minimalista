/* Trilha · sync.js
 * Aparelhos conectados: o celular com as mesmas músicas do computador e, nos dois, as mesmas
 * curtidas, playlists, curvas do equalizador, contagens de plays, tocadas recentemente e Retrospectiva.
 *
 * Como funciona (detalhes em docs/ARQUITETURA.md, seção "Aparelhos conectados"):
 *   - Pareamento: o computador mostra um QR code com um link de uso único (#parear=<segredo>). O
 *     celular abre o link, os dois trocam um "oi" cifrado e guardam a chave do par, derivada do
 *     segredo e de dois números aleatórios que só passaram por mensagens efêmeras.
 *   - Recados: cada mudança local (curtida, escuta, playlist…) vira uma operação numerada num diário
 *     de saída. O diário vai, cifrado com a chave do par (AES-GCM), para relays públicos da rede
 *     Nostr (NIP-01/NIP-78), que guardam só a última versão de cada aparelho. Assim o outro
 *     aparelho recebe as mudanças mesmo que os dois nunca estejam abertos ao mesmo tempo. Os relays
 *     veem só uma chave pública aleatória do par, a hora e o tamanho dos recados.
 *   - Músicas: vão direto de um aparelho para o outro por WebRTC (canal de dados), com os dois
 *     abertos, de preferência no mesmo Wi-Fi. Os relays só levam os convites da conexão, cifrados.
 *     Na mesma conexão vai também o estado completo (diário de escuta inteiro, curtidas, playlists,
 *     imagens escolhidas), que conserta qualquer diferença.
 *   - Junção: escutas se somam (cada escuta é um registro com momento e música); curtidas, playlists
 *     e imagens ficam com a mudança mais recente; "apagar histórico" vale para os dois. No equalizador, a
 *     mudança mais recente vale para cada curva e cada regra, e não para o texto inteiro.
 *
 * Desligado dentro do artefato do Claude (iframe) e onde faltar crypto.subtle, WebSocket ou WebRTC.
 */
(() => {
  const V = window.V;
  const { u, store } = V;
  const L = V.lib;
  const R = V.retro;
  const NS = V.nostr;

  const CFG = Object.assign(
    {
      relays: ['wss://relay.damus.io', 'wss://nos.lol', 'wss://relay.primal.net', 'wss://nostr.mom'],
      ice: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }],
      site: V.site,
    },
    (typeof window !== 'undefined' && window.__trilhaSync) || {} // os testes de ponta a ponta trocam por um relay local
  );
  const LIVE = 21088; // eventos efêmeros (20000–29999): entregues na hora, não guardados
  const BOX = 30078; // NIP-78: substituível por chave + etiqueta d (o relay guarda só o último)
  const CHUNK = 64 * 1024; // pedaço de arquivo no canal de dados
  const HIGH = 4 * 1024 * 1024; // acima disto, espera o canal esvaziar
  const LOW = 1024 * 1024;
  const BOX_MAX = 36 * 1024; // tamanho máximo do recado comprimido, antes de cifrar
  const LOG_MAX = 5000; // operações guardadas à espera de confirmação
  const BATCH = 3; // músicas pedidas de cada vez
  const ONLINE = 3 * 60 * 1000; // visto há menos que isto = aberto agora
  const HOLD = 30 * 60 * 1000; // o outro aparelho tocou em "Parar": não insiste por este tempo
  // A conexão direta falhou: com os dois abertos, tenta de novo sozinha depois disto (a 1ª vez, a 2ª…). A rede
  // muda de uma hora para a outra: o celular troca de Wi-Fi, uma permissão chega, a tela acende.
  const AGAIN = [5000, 15000, 30000, 60000, 120000];
  const RULES = ['tudo', 'curtidas', 'nada'];

  const framed = (() => {
    try {
      return window.top !== window;
    } catch {
      return true;
    }
  })();
  // Por que não funciona aqui ('' = funciona): dentro do artefato do Claude, página sem https ou
  // navegador sem o necessário. As telas explicam cada caso.
  const why =
    typeof window === 'undefined'
      ? 'navegador'
      : framed || window.claude
        ? 'artefato'
        : !window.isSecureContext
          ? 'inseguro'
          : !(window.crypto && crypto.subtle) || typeof WebSocket === 'undefined' || typeof RTCPeerConnection === 'undefined'
            ? 'navegador'
            : '';
  const S = {
    available: !why,
    why,
    ready: false,
    me: null,
    pairs: [],
    // Telas (aparelhos.js) preenchem: ask(par, resumo) → regra; avisos de andamento e de fim; par novo;
    // e needPerm(par), quando o outro aparelho pede músicas de uma pasta que precisa de permissão aqui.
    // canShow() → a permissão ('camera' ou 'microphone') que faria o navegador mostrar o endereço deste
    // aparelho no Wi-Fi, ou ''.
    ui: { ask: null, progress: null, done: null, paired: null, needPerm: null, canShow: null },
  };

  /* ---------- bytes e cifra ---------- */
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const random = (n) => crypto.getRandomValues(new Uint8Array(n));
  const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  function concat(parts) {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let i = 0;
    for (const p of parts) out.set(p, i), (i += p.length);
    return out;
  }
  function b64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const b64url = (bytes) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64url = (s) => unb64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  const sha = async (label, ...parts) => new Uint8Array(await crypto.subtle.digest('SHA-256', concat([enc.encode(label), ...parts])));
  const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  const canZip = typeof CompressionStream !== 'undefined' && typeof DecompressionStream !== 'undefined';
  const aesKey = (raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  // Texto cifrado: base64(iv de 12 bytes || AES-GCM(1 byte de formato || JSON, comprimido ou não)).
  // ad (dados associados): o tipo do recado, para um não poder ser reaproveitado como outro.
  async function seal(key, obj, ad) {
    let data = enc.encode(JSON.stringify(obj));
    let flag = 0;
    if (canZip && data.length > 200) (data = await pipe(data, new CompressionStream('deflate-raw'))), (flag = 1);
    const iv = random(12);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(ad) }, key, concat([Uint8Array.of(flag), data])));
    return b64(concat([iv, ct]));
  }
  async function open(key, text, ad) {
    try {
      const b = unb64(text);
      if (b.length < 30) return null;
      const pt = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12), additionalData: enc.encode(ad) }, key, b.subarray(12)));
      let data = pt.subarray(1);
      if (pt[0] === 1) data = await pipe(data, new DecompressionStream('deflate-raw'));
      else if (pt[0] !== 0) return null;
      return JSON.parse(dec.decode(data));
    } catch {
      return null;
    }
  }
  // JSON grande (estado e manifesto) no canal de dados: comprimido quando dá.
  const pack = async (obj) => {
    const data = enc.encode(JSON.stringify(obj));
    return canZip ? { z: 1, bytes: await pipe(data, new CompressionStream('deflate-raw')) } : { z: 0, bytes: data };
  };
  const unpack = async (bytes, z) => JSON.parse(dec.decode(z ? await pipe(bytes, new DecompressionStream('deflate-raw')) : bytes));

  // Chaves do par a partir do segredo k2 (32 bytes).
  async function pairKeys(k2) {
    return {
      keys: await NS.keys(await sha('trilha:nostr:', k2)),
      aes: await aesKey(await sha('trilha:aes:', k2)),
      id: hex(await sha('trilha:id:', k2)).slice(0, 16),
      d: async (dev) => hex(await sha('trilha:d:', k2, enc.encode(dev))).slice(0, 32),
    };
  }

  /* ---------- estado guardado ---------- */
  let seq = 0; // número da última operação deste aparelho
  let log = []; // [{ seq, op, skip? }] operações ainda não confirmadas por todos os pares
  let excl = new Set(); // ids de cópias apagadas aqui: não recebe de novo
  let pd = {}; // playlists apagadas: { id: momento }
  let zera = 0; // último "apagar histórico de escuta" (daqui ou de um par)
  let gone = {}; // pares desfeitos: id do par → id do aparelho de lá (conectar de novo devolve as cópias)
  let eqs = new Map(); // equalizador: cada curva e regra, com a hora da última mudança (curvas.js, stamp)
  const live = new Map(); // id do par → conexão em andamento (relays, sessão)

  const kvLog = (n) => 'sync:o:' + String(n).padStart(12, '0');
  const savePairs = u.debounce(() => store.setKv('sync:pares', S.pairs).catch(() => {}), 150);
  const saveExcl = () => store.setKv('sync:excl', [...excl]).catch(() => {});
  const savePd = () => store.setKv('sync:pd', pd).catch(() => {});
  const saveEqs = () => store.setKv('sync:eq', [...eqs]).catch(() => {});
  const tell = u.debounce(() => V.emit('sync'), 80); // telas redesenham

  function cleanPair(p) {
    if (!p || typeof p.id !== 'string' || typeof p.k !== 'string' || !p.peer || typeof p.peer.id !== 'string') return null;
    return {
      id: p.id,
      k: p.k,
      peer: { id: p.peer.id, name: String(p.peer.name || 'Aparelho').slice(0, 60) },
      rule: RULES.includes(p.rule) ? p.rule : undefined,
      seen: +p.seen || 0,
      synced: +p.synced || 0,
      syncedLib: typeof p.syncedLib === 'string' ? p.syncedLib : '',
      peerLib: typeof p.peerLib === 'string' ? p.peerLib : '',
      need: p.need !== false,
      more: !!p.more,
      ack: +p.ack || 0,
      got: +p.got || 0,
      hole: Number.isFinite(p.hole) ? p.hole : null, // até aqui, mudanças se perderam antes de ele confirmar (makeBox)
      boxAt: +p.boxAt || 0,
      created: +p.created || Date.now(),
      lastCreated: +p.lastCreated || 0, // created_at do último recado (sempre cresce, mesmo depois de recarregar)
      stats: p.stats && typeof p.stats === 'object' ? p.stats : null,
      via: p.via && typeof p.via === 'object' ? p.via : null, // por onde a última conexão direta abriu (path)
      spot: HOME.test(p.spot || '') ? p.spot : '', // o último endereço de lá na rede de casa (path, seek). Só fica aqui
      // Músicas que ficaram sem a imagem da capa na última comparação completa (bare). Um par de antes da 1.7
      // não tem: com -1, os dois comparam tudo uma vez, e as capas e fotos perdidas voltam.
      bare: Number.isFinite(p.bare) ? p.bare : -1,
      eq: p.eq === true, // já mandei a ele todas as curvas daqui; depois disso, só o que muda (shareEq)
    };
  }
  // Músicas vindas deste par que apontam para uma capa que não está aqui. Até a 1.6.2, a limpeza de capas
  // (gcCovers) levava as que tinham chegado antes das músicas delas, na saída das músicas de exemplo ou em
  // qualquer troca de imagem no meio do envio; plan() pede essas de novo.
  function bare(pair) {
    let n = 0;
    for (const t of L.tracks.values()) if (t.from === pair.id && t.cover && !L.covers.has(t.cover)) n++;
    return n;
  }

  function deviceName() {
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
    if (u.ANDROID) {
      const name = u.kind() === 'tablet' ? 'Tablet' : 'Celular';
      // No mesmo celular, este app e a Trilha aberta pelo Chrome são dois aparelhos: cada um com a sua biblioteca.
      return V.nativo.on ? `${name} (app)` : `${name} Android`;
    }
    if (/iPhone/.test(ua)) return 'iPhone';
    if (/iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'iPad';
    if (/Windows/.test(ua)) return 'Computador Windows';
    if (/CrOS/.test(ua)) return 'Chromebook';
    if (/Mac OS X|Macintosh/.test(ua)) return 'Mac';
    if (/Linux/.test(ua)) return 'Computador Linux';
    return 'Navegador';
  }

  /* ---------- identidade das músicas ---------- */
  // Só o conteúdo confirmado permite casar ids diferentes. A versão antiga continua
  // reconhecendo o id original e ignora uma chave que ainda não conhece.
  function tkey(t) {
    if (!t || t.late) return ''; // ainda por conferir (library.js, 2.8.6): não se sabe
    if (t.signature) return 'bytes:' + t.signature;
    // Bibliotecas antigas ainda não têm o resumo do conteúdo. Exija também os dados
    // musicais completos disponíveis nos dois aparelhos, nunca só nome e tamanho.
    if (!t.title || !t.duration || !t.size) return '';
    return 'faixa:' + u.hashId(JSON.stringify([t.size, t.name, t.title, t.artists, t.album, t.duration]));
  }
  // Uma música que está em mais de um arquivo (repetidas.js) vale pelo que aparece, seja qual for o arquivo de que se fala.
  let keyIdx = null;
  let keyVer = -1;
  function byKey() {
    const n = L.tracks.size + L.spare.size;
    if (keyIdx && keyVer === L.ver && keyIdx.n === n) return keyIdx.map;
    const map = new Map();
    for (const m of [L.spare, L.tracks]) for (const t of m.values()) if (t.src !== 'demo') {
      const key = tkey(t);
      if (key) map.set(key, map.has(key) ? null : t);
    }
    keyIdx = { map, n };
    keyVer = L.ver;
    return map;
  }
  // Dois avulsos de mesmo nome e tamanho podem ter o mesmo id inicial em aparelhos diferentes.
  // Guarde o nome que o par conhece em 'as', como nas demais cópias que mudam de id.
  // Isso não vale entre a cópia e o arquivo de onde ela veio (2.8.3): se os bytes não são mais os mesmos, o arquivo foi
  // trocado ou corrigido, e a música continua uma só. from: o par de quem o outro lado recebeu a dele.
  function localId(id, key, pair, from) {
    if (copyOf(pair, id) || (pair && from === pair.id)) return id;
    const here = L.any(id);
    // Ainda por conferir (late), a daqui pode ser outra, de uma pasta com o mesmo nome: até saber, o que se diz da de lá não vai
    // para ela. Depois da conferência, a comparação completa acerta (meet).
    if (!(here?.signature || here?.late) || !/^bytes:[a-f0-9]{64}$/.test(key) || tkey(here) === key) return id;
    return byKey().get(key)?.id || 't' + u.hashId(id + '|' + key);
  }
  // A cópia daqui que faz as vezes da música id do par (as: o arquivo de lá mudou de nome), ou null. A que a pessoa também
  // tinha posto aqui por conta própria (own) não é só dele.
  function copyOf(pair, id) {
    const t = L.any(id) || L.find(id);
    return pair && t && t.from === pair.id && !t.own && (t.as || t.id) === id ? t : null;
  }
  // Essa cópia, quando o arquivo de lá não é mais o mesmo: a versão nova entra no lugar dela (takeTrack).
  function stale(pair, id, key) {
    const t = copyOf(pair, id);
    return t && t.signature && /^bytes:/.test(key) && tkey(t) !== key ? t : null;
  }
  // De qual par esta música veio, para ele a reconhecer pelo id mesmo depois de trocar o arquivo.
  const gotFrom = (t) => (t && t.from && !t.own ? t.from : undefined);
  function mapId(id, key, pair, from) {
    id = localId(id, key, pair, from);
    const x = L.shown(id);
    if (L.tracks.has(x)) return x;
    const t = key && byKey().get(key);
    return t ? L.shown(t.id) : id;
  }
  const real = (t) => !!t && t.src !== 'demo';
  // Músicas que este aparelho oferece a um par: guardadas aqui (cópia ou pasta vinculada), menos as
  // que vieram dele.
  // As que ainda vão ser conferidas (late) esperam: para o outro aparelho, é como se ainda estivessem entrando.
  const owned = (t, pair) => !!t && (t.src === 'blob' || t.src === 'handle') && t.from !== pair.id;
  const offered = (t, pair) => owned(t, pair) && !t.late;
  // Essas que esperam: quantas e quanto ocupam, para o outro perguntar quais trazer já contando com elas (plan). fn e fb: as
  // curtidas e as das playlists.
  const unchecked = (pair) => [...L.tracks.values()].filter((t) => t.late && owned(t, pair));
  function soon(pair) {
    const inPl = new Set([...L.playlists.values()].flatMap((p) => p.ids));
    const out = { n: 0, bytes: 0, fn: 0, fb: 0 };
    for (const t of unchecked(pair)) {
      const size = t.size || 0;
      out.n++;
      out.bytes += size;
      if (t.liked || inPl.has(t.id)) out.fn++, (out.fb += size);
    }
    return out;
  }
  function cleanSoon(x) {
    const n = (v) => (v > 0 && v < 1e16 ? Math.floor(v) : 0);
    const r = { n: n(x?.n), bytes: n(x?.bytes), fn: n(x?.fn), fb: n(x?.fb) };
    return r.n ? { ...r, fn: Math.min(r.fn, r.n), fb: Math.min(r.fb, r.bytes) } : { n: 0, bytes: 0, fn: 0, fb: 0 };
  }
  function libHash(pair) {
    const ids = [];
    for (const t of L.tracks.values()) if (offered(t, pair)) ids.push(t.signature ? t.id + ':' + t.signature : t.id);
    ids.sort();
    return ids.length + ':' + u.hashId(ids.join(','));
  }

  /* ---------- operações locais ---------- */
  let applying = 0; // > 0 enquanto aplica mudanças vindas de outro aparelho (não viram operação)
  const quiet = (fn) => {
    applying++;
    try {
      return fn();
    } finally {
      applying--;
    }
  };
  function addLog(op, skip) {
    const e = { seq: ++seq, op };
    if (skip) e.skip = skip;
    log.push(e);
    store.put('kv', { k: kvLog(e.seq), v: e }).catch(() => {});
    store.setKv('sync:seq', seq).catch(() => {});
    if (log.length > LOG_MAX) {
      // Um par sumido há muito tempo: as mais antigas saem; ele percebe o buraco e compara tudo depois.
      const drop = log.splice(0, log.length - LOG_MAX);
      for (const x of drop) for (const p of S.pairs) if (x.seq > p.ack && x.skip !== p.id) p.hole = x.seq;
      savePairs();
      store.delMany('kv', drop.map((x) => kvLog(x.seq))).catch(() => {});
    }
    for (const p of S.pairs) if (p.id !== skip) schedule(p);
  }
  function note(op) {
    if (applying || !S.pairs.length || !S.ready) return;
    addLog(op, null);
  }
  // Mudou algo aqui por causa de um par: os outros pares também ficam sabendo.
  const forward = (op, from) => {
    if (S.pairs.length > 1) addLog(op, from);
  };
  /* Uma mudança numa música ainda por conferir (late) entra no registro sem a chave dela. Ao mandar o recado, ela ganha a chave,
   * se a conferência já passou por lá. Se não, vai vazia: lá, a escuta, a curtida ou o lugar na playlist poderia cair em outra
   * música. Quando a conferência termina, os dois comparam tudo ('checked'), e nada fica para trás. A playlist com um arquivo
   * que não abre agora (HD desligado) não espera por ele: vai com o id sozinho. */
  function keyed(op) {
    if ((op.k === 'l' || op.k === 'lk') && !op.key) {
      const t = L.any(op.id) || L.find(op.id);
      return t?.late ? { k: 'x' } : tkey(t) ? { ...op, key: tkey(t) } : op;
    }
    if (op.k !== 'pl' || !op.p.items.some((x) => !x[1])) return op;
    if (op.p.items.some((x) => L.isLate(x[0]))) return { k: 'x' };
    return { ...op, p: { ...op.p, items: op.p.items.map((x) => (x[1] ? x : [x[0], tkey(L.any(x[0]) || L.find(x[0])) || null, ...x.slice(2)])) } };
  }
  // As músicas por conferir de que este par ainda vai saber: elas primeiro, por até ms.
  const ready = (pair, ms) =>
    L.checkFirst([...new Set(log.filter((e) => e.seq > pair.ack && e.skip !== pair.id).flatMap(({ op }) => (op.k === 'pl' ? op.p.items.map((x) => x[0]) : [op.id])))].filter((id) => L.any(id)?.late), ms);
  V.on('checked', ({ last }) => {
    keyIdx = null;
    if (last) {
      for (const p of S.pairs) {
        p.need = true; // na próxima conexão, compara tudo
        const s = live.get(p.id)?.session;
        if (s) s.again = true; // a de agora pode já ter mandado o estado, sem elas (endSession)
      }
      savePairs();
    }
    offer();
    tell();
  });
  // A biblioteca mudou (músicas novas): o par fica sabendo pelo recado.
  const offer = u.debounce(() => {
    for (const rt of live.values()) if (rt.lastLib && rt.lastLib !== libHash(rt.pair)) schedule(rt.pair, 20000);
  }, 3000);
  function prune() {
    if (!log.length) return;
    const done = (e) => S.pairs.every((p) => e.seq <= p.ack || e.skip === p.id);
    let n = 0;
    while (n < log.length && done(log[n])) n++;
    if (!n) return;
    const drop = log.splice(0, n);
    store.delMany('kv', drop.map((x) => kvLog(x.seq))).catch(() => {});
  }

  const text = (x, max) => (typeof x === 'string' ? x.slice(0, max) : '');
  const cleanSrc = (s) => (s && typeof s === 'object' && typeof s.type === 'string' ? { type: s.type.slice(0, 20), id: typeof s.id === 'number' ? s.id : text(s.id, 300), name: text(s.name, 300) } : null);
  const plOut = (p) => ({ id: p.id, name: p.name, created: p.created, updated: p.updated, items: p.ids.map((id) => {
    const t = L.tracks.get(id);
    return gotFrom(t) ? [id, tkey(t) || null, t.from] : [id, tkey(t) || null];
  }) });
  const artOut = (v) => {
    if (!v) return null;
    if (v.s) {
      const { cover, ...w } = v; // a cópia da imagem da internet é deste aparelho; o outro baixa a dele
      return w;
    }
    return v;
  };

  V.on('listen', (e) => {
    const t = L.tracks.get(e.id);
    if (!t || !real(t)) return;
    const h = L.history.find((x) => x.at === e.at && x.id === e.id);
    note({ k: 'l', id: e.id, key: tkey(t), f: gotFrom(t), at: e.at, s: e.s, ti: e.ti, ar: e.ar, al: e.al, src: h ? cleanSrc(h.src) : null });
  });
  V.on('like', (id) => {
    const t = L.tracks.get(id);
    if (!real(t)) return;
    note({ k: 'lk', id, key: tkey(t), f: gotFrom(t), v: t.liked || 0, t: t.likedAt || Date.now() });
  });
  V.on('playlists', (d) => {
    if (!d || typeof d.id !== 'string') return;
    if (d.del) {
      if (applying || !S.pairs.length) return;
      const t = Date.now();
      pd[d.id] = t;
      savePd();
      note({ k: 'pd', id: d.id, t });
      return;
    }
    const p = L.playlists.get(d.id);
    if (!p || applying || !S.pairs.length) return;
    // O recado leva a playlist inteira: os anteriores dela que ainda não foram ficam vazios (o número deles
    // continua valendo; quem recebe pula o que não conhece). Montar uma playlist música por música manda
    // uma cópia dela, e não uma por música.
    for (const e of log) {
      if (e.op.k !== 'pl' || e.op.p.id !== d.id) continue;
      e.op = { k: 'x' };
      store.put('kv', { k: kvLog(e.seq), v: e }).catch(() => {});
    }
    note({ k: 'pl', p: plOut(p) });
  });
  V.on('art-set', ({ kind, key, v, old }) => {
    if (applying || !S.pairs.length) return;
    // Só a cópia da imagem da internet ficou pronta (keepArt): é deste aparelho.
    if (v && old && v.s && v.s === old.s && v.by === old.by) return;
    // O que a busca automática acha vai na comparação completa, não um recado por imagem.
    if (v && v.by !== 'manual') return;
    note({ k: 'art', kind, key, v: artOut(v), t: v ? v.at : Date.now() });
  });
  V.on('removed', (list) => {
    if (applying || !S.pairs.length) return;
    const own = [];
    const left = new Set(list.map((t) => t.id));
    for (const t of list) {
      if (!real(t) || t.src === 'session') continue;
      const to = L.any(L.twin.get(t.id)); // t era uma cópia desta (repetidas.js)
      const goes = to && !left.has(to.id); // e a música continua aqui, com ela
      if (!t.from) own.push(goes ? [t.id, tkey(t), to.id, tkey(to), to.path] : [t.id, tkey(t)]);
      else if (!goes && !(to && to.from)) excl.add(t.id); // música de outro aparelho apagada aqui: não vem de novo
    }
    if (list.some((t) => t.from)) saveExcl();
    for (let i = 0; i < own.length; i += 500) note({ k: 'rm', ids: own.slice(i, i + 500), t: Date.now() });
  });
  V.on('listening-cleared', (t) => {
    if (applying || !S.pairs.length) return;
    zera = t;
    store.setKv('sync:zera', t).catch(() => {});
    note({ k: 'z', t });
  });
  V.on('backup-restored', () => {
    for (const p of S.pairs) p.need = true; // na próxima conexão, compara tudo
    savePairs();
  });

  /* ---------- as curvas do equalizador ---------- */
  // Cada curva com nome e cada regra é um item com a hora da última mudança; o que foi excluído fica marcado, para
  // não voltar do outro aparelho. As contas (stamp, join, bring) são de curvas.js; aqui, só o caminho. Num aparelho
  // sem ninguém conectado nada disto existe: ao conectar, os dois juntam o que têm.
  const EQ_OP = 6000; // tamanho de um recado de curvas, em letras de JSON
  let eqBusy = false; // gravando o que veio de outro aparelho: isto não é uma mudança daqui
  // As curvas que valem vão antes das regras que as usam, e as excluídas, depois das regras que as deixaram: um texto
  // grande vai em vários recados, e cada um tem que fazer sentido com os anteriores.
  function eqOps(rows) {
    const rank = ([k, s]) => (k[0] !== 'c' ? 1 : s.on ? 0 : 2);
    const out = [];
    let size = EQ_OP;
    for (const row of rows.slice().sort((a, b) => rank(a) - rank(b))) {
      const n = JSON.stringify(row).length;
      if (size + n > EQ_OP) out.push({ k: 'eq', i: [] }), (size = 0);
      out[out.length - 1].i.push(row);
      size += n;
    }
    return out;
  }
  // O texto das curvas mudou aqui, ou tinha mudado e não deu tempo de anotar: o que está diferente ganha a hora t e
  // vira recado. Um par que ainda não recebeu nenhuma curva vai receber todas de uma vez (shareEq).
  function noteEq(t = Date.now()) {
    if (!V.eq || eqBusy || !S.ready || !S.pairs.length) return;
    const was = eqs;
    eqs = V.curvas.stamp(was, V.eq.lines, t, S.me.id);
    const rows = [...eqs].filter(([k, s]) => was.get(k) !== s);
    if (!rows.length) return;
    saveEqs();
    if (S.pairs.some((p) => p.eq)) for (const op of eqOps(rows)) addLog(op, null);
  }
  // Ao abrir e ao conectar: o que ainda não tem hora ganha a da última mudança do texto.
  const catchUpEq = () => noteEq((V.eq && V.eq.at) || Date.now());
  V.on('eq-texto', (why) => why !== 'aparelho' && noteEq());
  // O outro aparelho entende curvas (a partir da 1.8, ele diz no recado e no "estou aqui") e ainda não recebeu as
  // daqui: vão todas, uma vez. Uma versão mais velha confirma o recado das curvas sem usar: por isso espera ele dizer.
  function shareEq(pair) {
    if (pair.eq || !V.eq) return;
    catchUpEq();
    pair.eq = true;
    savePairs();
    for (const op of eqOps([...eqs])) addLog(op, null);
  }
  const cleanEq = (rows) =>
    (Array.isArray(rows) ? rows : [])
      .slice(0, 20000)
      .filter((x) => Array.isArray(x) && x[1] && typeof x[1] === 'object' && x[1].t > 0 && x[1].t < 1e15 && typeof x[1].line === 'string' && x[1].line.length < 4000 && !/[\r\n]/.test(x[1].line) && V.curvas.itemKey(x[1].line) === x[0])
      .map(([k, s]) => [k, { on: s.on === true, t: +s.t, by: text(s.by, 40), line: s.line, block: text(s.block, 300) }]);
  // Junta as curvas do par com as daqui, uma junção de cada vez. full: vieram na comparação completa.
  let eqJob = Promise.resolve();
  const mergeEq = (pair, rows, full) =>
    (eqJob = eqJob
      .then(() => bringEq(pair, rows, full))
      .catch((e) => {
        console.warn('Trilha: curvas', e);
        // Não deu para gravar (sem espaço): o recado já conta como recebido, e só a comparação completa traz de novo.
        if (!full) (pair.need = true), savePairs();
      }));
  async function bringEq(pair, rows, full) {
    const C = V.curvas;
    catchUpEq(); // uma mudança daqui ainda sem hora não pode perder por falta dela
    const got = new Map();
    for (const [k, s] of rows) if (!got.has(k) || s.t >= got.get(k).t) got.set(k, s);
    const was = eqs;
    const joined = C.join(was, got);
    const r = C.bring(V.eq.lines, joined);
    if (r.changed) {
      eqBusy = true;
      try {
        await V.eq.commit(r.lines, 'aparelho');
      } finally {
        eqBusy = false;
      }
    }
    eqs = r.state;
    saveEqs();
    // Uma regra cuja curva não chegou (faltou um recado no meio): a comparação completa traz as duas.
    if (!full && [...joined].some(([k, s]) => s.on && !r.state.has(k))) pair.need = true;
    for (const op of eqOps([...eqs].filter(([k, s]) => was.get(k) !== s))) forward(op, pair.id);
    noteEq(); // o que a pessoa mudou enquanto gravava
  }

  /* ---------- aplicar o que veio do par ---------- */
  function cleanOp(op) {
    if (!op || typeof op !== 'object' || typeof op.k !== 'string') return null;
    const id = (x) => typeof x === 'string' && x.length > 0 && x.length < 200;
    switch (op.k) {
      case 'l':
        return id(op.id) && op.at > 0 ? op : null;
      case 'lk':
        return id(op.id) && op.t > 0 ? op : null;
      case 'pl':
        return op.p && id(op.p.id) && Array.isArray(op.p.items) && op.p.updated > 0 ? op : null;
      case 'pd':
        return id(op.id) && op.t > 0 ? op : null;
      case 'art':
        return (op.kind === 'r' || op.kind === 'a') && typeof op.key === 'string' && op.key && op.key.length < 300 && op.t > 0 ? op : null;
      case 'rm':
        return Array.isArray(op.ids) ? op : null;
      case 'z':
        return op.t > 0 ? op : null;
      case 'eq':
        return Array.isArray(op.i) ? op : null;
      default:
        return null;
    }
  }
  function cleanPl(p) {
    const items = p.items.filter((x) => Array.isArray(x) && typeof x[0] === 'string' && x[0].length < 200).slice(0, 50000);
    return { id: p.id, name: text(p.name, 200) || 'Playlist', created: +p.created || +p.updated, updated: +p.updated, items };
  }

  // Aplica uma lista de mudanças (operações e/ou estado). fx junta os efeitos para avisar as telas
  // uma vez só no fim.
  function newFx() {
    return { lib: false, likes: [], pl: false, hist: false, listens: [], fwd: [], covers: new Set(), eq: [], eqAll: false };
  }
  async function applyOps(pair, ops, fx) {
    fx.before ??= pair.got;
    for (const item of ops) {
      if (!Array.isArray(item)) continue;
      const [n, raw] = item;
      if (!(n > pair.got)) continue;
      const op = cleanOp(raw);
      if (op && (await applyOp(pair, op, fx))) fx.fwd.push(op);
      pair.got = n;
    }
  }
  async function applyOp(pair, op, fx) {
    switch (op.k) {
      case 'l': {
        if (!(op.at > zera)) return false;
        fx.listens.push({ rec: { id: mapId(op.id, op.key, pair, op.f), at: op.at, s: op.s, ti: op.ti, ar: op.ar, al: op.al }, src: cleanSrc(op.src), op });
        return false; // repassada depois, se entrou ou cresceu (applyListens)
      }
      case 'lk':
        return applyLike(pair, mapId(op.id, op.key, pair, op.f), op.v, op.t, fx);
      case 'pl':
        return applyPl(pair, cleanPl(op.p), fx);
      case 'pd':
        return applyPd(op.id, op.t, fx);
      case 'art':
        return applyArt(op.kind, op.key, op.v, op.t, fx);
      case 'rm': {
        const from = copiesFrom(pair);
        const news = new Map();
        const gone = [];
        for (const x of op.ids) {
          const [id, , to] = Array.isArray(x) ? x : [];
          for (const t of from.get(id) || []) {
            if (okId(to) && (t.id === to || !L.any(to))) {
              // O recado sozinho não prova que o conteúdo é o mesmo. O arquivo continua disponível até a conexão direta.
              L.saveTrack(Object.assign(t, { old: to }));
              if (to !== t.id) news.set(to, t.id);
              fx.lib = true;
            } else gone.push(t.id);
          }
        }
        if (news.size) await learn(news, fx);
        if (gone.length) await quiet(() => L.removeTracks([...new Set(gone)], true)), (fx.lib = true);
        return !!gone.length || !!news.size;
      }
      case 'z':
        return clearUpTo(op.t, fx);
      case 'eq':
        fx.eq.push(...cleanEq(op.i));
        return false; // juntadas todas de uma vez no fim, e repassadas de lá (bringEq)
    }
    return false;
  }
  const okId = (x) => typeof x === 'string' && /^t[0-9a-z]{1,16}$/.test(x);
  const listOf = (x) => (Array.isArray(x) ? x.filter(okId) : []);
  // As cópias daqui que vieram deste par, pelo id que o arquivo delas tem lá hoje (as) e pelo do que tomou o lugar dele
  // (old). Sem as que a pessoa também tinha posto aqui por conta própria (own).
  function copiesFrom(pair) {
    const out = new Map();
    for (const m of [L.tracks, L.spare])
      for (const t of m.values())
        if (t.from === pair.id && !t.own) for (const id of [t.as || t.id, t.old]) if (okId(id)) out.has(id) ? out.get(id).push(t) : out.set(id, [t]);
    return out;
  }
  // No par, o arquivo desta cópia mudou de nome ou de pasta, e com isso de id: ela passa a fazer as vezes dele (as), sem
  // baixar tudo de novo, com o endereço novo, que é o que junta as músicas de um álbum.
  function adopt(t, id, path) {
    const n = { ...t, as: id };
    if (id === t.id) delete n.as; // voltou ao nome de antes
    delete n.old;
    if (typeof path === 'string' && path) (n.path = path.slice(0, 1000)), (n.name = n.path.split('/').pop());
    (L.tracks.has(t.id) ? L.tracks : L.spare).set(t.id, n);
    L.saveTrack(n);
    return n;
  }
  // Estes ids, que não estão aqui, passam a valer por estas músicas. O que o diário já tinha com eles começa a contar.
  async function learn(news, fx) {
    const lost = (await R.load()).filter((e) => !L.find(e.id));
    for (const [id, to] of news) news.set(id, L.shown(to)); // a que aparece, e não uma cópia dela
    L.alias(news);
    L.repoint(news);
    const touched = new Set();
    for (const e of lost) {
      const t = L.find(e.id);
      if (!real(t)) continue;
      t.plays = (t.plays || 0) + 1;
      if (e.at > (t.lastPlayed || 0)) t.lastPlayed = e.at;
      touched.add(t);
    }
    if (touched.size) store.putMany('tracks', [...touched]).catch(() => {});
    fx.lib = true;
  }
  // As músicas que estão, ou já estiveram, em mais de um arquivo (repetidas.js), para o par saber que os ids são da mesma:
  // [id, tamanho, endereço, ids das cópias, ids dos arquivos que já saíram, as cópias tão boas quanto a que aparece, SHA-256 opcional].
  // Só para possíveis mudanças de nome, na conexão direta. Limite por arquivo e por encontro para não
  // ler uma biblioteca inteira ao sincronizar. Sem prova de igualdade, pede o arquivo normalmente.
  function fileDigestReader() {
    let left = 64 * 1024 * 1024;
    return async (t) => {
      if (!t.size || t.size > Math.min(left, 32 * 1024 * 1024)) return null;
      left -= t.size;
      try {
        const file = await L.getFile(t, false);
        if (file.size !== t.size) return null;
        return b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())));
      } catch {
        return null;
      }
    };
  }
  async function filesOut(pair) {
    const hidden = L.copies();
    const past = new Map();
    for (const id of L.was.keys()) {
      const to = L.any(id) ? null : L.shown(id);
      if (L.tracks.has(to)) past.has(to) ? past.get(to).push(id) : past.set(to, [id]);
    }
    const out = [];
    for (const id of new Set([...hidden.keys(), ...past.keys()])) {
      const t = L.tracks.get(id);
      const twins = hidden.get(id) || [];
      if (real(t)) out.push([id, t.size || 0, t.path || '', twins, past.get(id) || [], twins.filter((x) => V.repetidas.grade(L.spare.get(x)) >= V.repetidas.grade(t))]);
    }
    const digest = fileDigestReader();
    for (const row of out) {
      const t = L.tracks.get(row[0]);
      if (row[4].length && offered(t, pair)) row.push(await digest(t));
    }
    return out;
  }
  const cleanFiles = (list) =>
    (Array.isArray(list) ? list : []).filter((x) => Array.isArray(x) && okId(x[0])).map((x) => [x[0], +x[1] || 0, x[2], listOf(x[3]), listOf(x[4]), listOf(x[5]),
      typeof x[6] === 'string' && /^[\w-]{43}$/.test(x[6]) ? x[6] : null]);
  async function applyFiles(pair, files, fx) {
    const from = copiesFrom(pair);
    const news = new Map();
    const digest = fileDigestReader();
    for (const [id, size, path, hidden, past, , hash] of files) {
      const all = [id, ...hidden, ...past];
      if (!L.any(id)) {
        const t = [id, ...past].flatMap((x) => from.get(x) || []).find((x) => x.size === size);
        if (t) {
          const same = hash && (await digest(t)) === hash;
          if (L.any(t.id) === t && !t.own && !L.any(id)) {
            if (same && (t.as !== id || t.old || t.path !== path)) {
              adopt(t, id, path);
              fx.lib = true;
            } else if (!same && t.as === id) {
              // Uma versão anterior pode ter aceitado a troca só pelo tamanho.
              delete t.as;
              t.old = id;
              L.saveTrack(t);
              fx.lib = true;
            }
          }
        }
      }
      const here = all.map(L.find).find(Boolean);
      const to = here ? here.id : id;
      for (const x of all) if (x !== to && !L.find(x) && L.shown(x) !== to) news.set(x, to);
    }
    if (news.size) await learn(news, fx);
  }
  // A lista do que o par tem agora, comparada com as cópias dele daqui: a de um arquivo que não existe mais lá fica marcada,
  // e sai quando a música estiver aqui em outro (repetidas.js). Devolve os ids que vale buscar mesmo com a música aqui: os
  // de um arquivo melhor que o daqui, ou que tomou o lugar dele.
  function settle(pair, man, files) {
    const more = new Map(files.map((x) => [x[0], x]));
    const there = new Set(man.map((x) => Array.isArray(x) && x[0]));
    const now = new Map();
    for (const [id, , , hidden, past] of files) {
      for (const x of [id, ...hidden]) there.add(x);
      for (const x of past) now.set(x, id);
    }
    const marks = [];
    for (const m of [L.tracks, L.spare])
      for (const t of m.values()) {
        if (t.from !== pair.id) continue;
        const as = t.as && !there.has(t.as) && there.has(t.id) ? undefined : t.as;
        const old = t.own || there.has(as || t.id) ? undefined : now.get(as || t.id) || 1;
        if (as === t.as && old === t.old) continue;
        if (!as) delete t.as;
        if (old) t.old = old;
        else delete t.old;
        marks.push(t);
      }
    if (marks.length) store.putMany('tracks', marks).catch(() => {}), L.changed();
    const want = new Set();
    let copies = null;
    for (const x of man) {
      const id = Array.isArray(x) && okId(x[0]) && !L.any(x[0]) ? x[0] : null;
      const t = id && L.find(id);
      if (!t || t.from !== pair.id || t.own) continue;
      const [, , , hidden, , equal] = more.get(id) || [id, 0, '', [], [], []];
      const mine = [t.id, ...L.twinsOf(t.id, (copies = copies || L.copies()))].map(L.any).filter((y) => y.from === pair.id);
      if (mine.some((y) => !y.old && (y.as === id || !hidden.includes(y.as || y.id) || equal.includes(y.as || y.id)))) continue;
      want.add(id);
    }
    return want;
  }
  // Pede mais músicas ao par (regra nova, "Receber de novo", curtida de uma música que não está aqui).
  // Uma conexão que já fez o plano não sabe do pedido: ela não o apaga ao terminar, e outra começa.
  function wantMore(pair) {
    pair.more = true;
    const rt = live.get(pair.id);
    if (rt) rt.tried = ''; // o pedido é novo: vale tentar outra vez (wants)
    if (rt && rt.session && rt.session.planned) rt.session.stale = true;
  }
  function applyLike(pair, id, v, t, fx) {
    const tr = L.tracks.get(id);
    if (!real(tr)) {
      // Curtida de uma música que ainda não está aqui: com a regra "curtidas", vale buscar.
      if (v && pair.rule === 'curtidas') wantMore(pair);
      return false;
    }
    if (!(t > (tr.likedAt || tr.liked || 0))) return false;
    tr.liked = v > 0 ? +v : 0;
    tr.likedAt = +t;
    L.saveTrack(tr);
    fx.likes.push(id);
    return true;
  }
  function applyPl(pair, p, fx) {
    if ((pd[p.id] || 0) >= p.updated) return false;
    const cur = L.playlists.get(p.id);
    if (cur && cur.updated >= p.updated) return false;
    const q = { id: p.id, name: p.name, ids: [], created: p.created, updated: p.updated };
    const seen = new Set();
    for (const [id, key, from] of p.items) {
      const x = mapId(id, key, pair, from);
      if (!seen.has(x)) seen.add(x), q.ids.push(x);
    }
    L.playlists.set(q.id, q);
    store.put('playlists', q).catch(() => {});
    fx.pl = true;
    // Uma música dela ainda não está aqui: com a regra "curtidas", que traz também as das playlists, vale buscar (2.8.8).
    if (pair.rule === 'curtidas' && q.ids.some((id) => !L.find(id) && !excl.has(id))) wantMore(pair);
    return true;
  }
  function applyPd(id, t, fx) {
    const was = pd[id] || 0;
    if (t > was) (pd[id] = t), savePd();
    const cur = L.playlists.get(id);
    if (cur && cur.updated <= t) {
      L.playlists.delete(id);
      store.del('playlists', id).catch(() => {});
      fx.pl = true;
      return true;
    }
    return t > was;
  }
  // Os dois aparelhos têm uma imagem para o mesmo artista ou álbum: qual fica, igual nos dois? A que a pessoa
  // escolheu (entre duas escolhas, a mais nova) vale mais que qualquer uma que a busca achou. Entre duas
  // da busca, a mais antiga: ela não troca uma imagem que já existia. "Não achou" perde para todas.
  // Até a 1.6.2 valia só a mais nova, e a busca de um aparelho passava por cima da escolha feita no outro.
  const force = (v) => (v.by === 'manual' ? 2 : v.none ? 0 : 1);
  function beats(v, cur) {
    if (!cur) return true;
    const d = force(v) - force(cur);
    if (d) return d > 0;
    if (force(v) !== 1) return v.at > cur.at;
    return v.at < cur.at || (v.at === cur.at && String(v.s) < String(cur.s));
  }
  async function applyArt(kind, key, v, t, fx) {
    const cur = L.art[kind].get(key);
    if (!v) {
      if (!cur || cur.at >= t) return false;
      await quiet(() => L.setArt(kind, key, null));
      return true;
    }
    let w = L.cleanArt({ ...v, at: t });
    if (!w || !beats(w, cur)) return false;
    if (w.s) {
      delete w.cover;
      if (cur && cur.s === w.s && cur.cover) w.cover = cur.cover; // a cópia daqui da mesma imagem continua
    } else if (w.cover && !L.covers.has(w.cover)) {
      fx.covers.add(w.cover); // imagem que a pessoa escolheu: vem pela conexão direta
      pendArt.set(kind + ':' + key, { kind, key, v: w });
      return false;
    }
    await quiet(() => L.setArt(kind, key, w));
    return true;
  }
  const pendArt = new Map(); // escolhas com imagem da pessoa que ainda não chegou
  async function clearUpTo(t, fx) {
    if (!(t > zera)) return false;
    const was = zera;
    zera = t;
    // O pedido só vale como feito depois do diário: fechar a Trilha no meio deixava as escutas antigas aqui para sempre (2.8.8).
    const left = await R.dropUpTo(t).catch((e) => {
      if (zera === t) zera = was;
      throw e;
    });
    store.setKv('sync:zera', t).catch(() => {});
    const count = new Map();
    const last = new Map();
    for (const e of left) {
      const id = L.shown(e.id);
      count.set(id, (count.get(id) || 0) + 1);
      if (e.at > (last.get(id) || 0)) last.set(id, e.at);
    }
    const touched = [];
    for (const tr of L.tracks.values()) {
      const p = count.get(tr.id) || 0;
      const lp = last.get(tr.id) || 0;
      if ((tr.plays || 0) !== p || (tr.lastPlayed || 0) !== lp) (tr.plays = p), (tr.lastPlayed = lp), touched.push(tr);
    }
    await store.putMany('tracks', touched).catch(() => {});
    L.history = L.history.filter((h) => h.at > t);
    fx.hist = true;
    fx.lib = true;
    return true;
  }
  // Escutas novas somam um play na música (se ela está aqui) e entram nas tocadas recentemente.
  async function applyListens(fx) {
    const list = fx.listens.filter((x) => x.rec.at > zera); // um "apagar histórico" pode ter vindo na mesma leva
    fx.listens = [];
    if (!list.length) return;
    const result = await R.upsert(list.map((x) => x.rec)).catch(() => null);
    if (!result) {
      fx.retryListens = true;
      return;
    }
    const { added, grown } = result;
    if (!added.length && !grown.length) return;
    const key = (e) => e.at + '|' + e.id;
    const addedK = new Set(added.map(key));
    const changedAt = new Set(added.concat(grown).map((e) => e.at));
    const touched = new Map();
    for (const e of added) {
      const t = L.find(e.id);
      if (t && t.src !== 'demo') {
        t.plays = (t.plays || 0) + 1;
        if (e.at > (t.lastPlayed || 0)) t.lastPlayed = e.at;
        touched.set(t.id, t);
      }
    }
    const have = new Set(L.history.map(key));
    for (const x of list) {
      const k = key(x.rec);
      // Só as escutas que chegaram uma a uma (operações): na comparação completa, as tocadas
      // recentemente vêm prontas do outro aparelho (st.hist), e o diário inteiro não é "recente".
      if (x.op && addedK.has(k) && !have.has(k)) {
        L.history.push({ id: x.rec.id, at: x.rec.at, src: x.src });
        have.add(k);
        fx.hist = true;
      }
      if (x.op && changedAt.has(x.rec.at)) fx.fwd.push(x.op);
    }
    if (touched.size) {
      await store.putMany('tracks', [...touched.values()]).catch(() => {});
      fx.lib = true;
    }
  }
  // Fim de uma leva: grava, avisa as telas e repassa aos outros pares o que mudou aqui.
  async function finish(pair, fx) {
    await applyListens(fx);
    if (fx.retryListens) {
      pair.got = fx.before ?? pair.got;
      pair.need = true;
      pair.retryListens = true;
      if (V.ui?.toast) V.ui.toast('Não consegui guardar as audições. Vou tentar na próxima conexão.');
    }
    if (fx.eq.length && V.eq) await mergeEq(pair, fx.eq, fx.eqAll);
    if (fx.covers.size) pair.need = true; // a imagem ainda vem: se a Trilha fechar antes, a próxima conexão pede de novo
    if (fx.hist) {
      L.history.sort((a, b) => b.at - a.at);
      if (L.history.length > 300) L.history.length = 300;
      await store.setKv('history', L.history.slice(0, 300)).catch(() => {});
    }
    if (fx.lib || fx.pl) L.changed();
    if (fx.pl) quiet(() => V.emit('playlists'));
    for (const id of fx.likes) quiet(() => V.emit('like', id));
    for (const op of fx.fwd) forward(op, pair.id);
    if (fx.lib || fx.likes.length || fx.pl || fx.hist) V.emit('synced', { pair: pair.id });
  }

  /* ---------- estado completo (na conexão direta) ---------- */
  async function buildState(pair) {
    R.flush();
    catchUpEq();
    await ready(pair, 5000);
    const diary = await R.load();
    const waits = (id) => !!L.find(id)?.late; // por conferir: vai na comparação seguinte (keyed)
    const lk = [];
    for (const t of L.tracks.values()) if (real(t) && !t.late && (t.liked || t.likedAt)) lk.push([t.id, tkey(t), t.liked || 0, t.likedAt || t.liked || 0, gotFrom(t)]);
    const art = [];
    for (const kind of ['r', 'a']) for (const [key, v] of L.art[kind]) art.push([kind, key, artOut(v)]);
    const who = (id) => [L.shown(id), tkey(L.find(id)) || null];
    return {
      v: 1,
      from: S.me.id,
      seq,
      ops: log.filter((e) => e.seq > pair.ack && e.skip !== pair.id).map((e) => [e.seq, keyed(e.op)]),
      files: await filesOut(pair),
      listens: diary.filter((e) => !/^demo-/.test(e.id) && e.at > zera && !waits(e.id)).map((e) => [...who(e.id), e.at, e.s, e.ti, e.ar, e.al, gotFrom(L.find(e.id))]),
      hist: L.history.filter((h) => !/^demo-/.test(h.id) && !waits(h.id)).map((h) => [...who(h.id), h.at, h.src || null, gotFrom(L.find(h.id))]),
      likes: lk,
      pls: [...L.playlists.values()].filter((p) => !p.ids.some(L.isLate)).map(plOut),
      pd,
      art,
      zera,
      eq: [...eqs],
      webArt: V.ui && V.ui.settings ? V.ui.settings.webArt : undefined,
      webLyr: V.ui && V.ui.settings ? V.ui.settings.webLyr : undefined,
    };
  }
  // Ids do par que já estão nas playlists e no diário daqui, sem música nenhuma, e que agora se sabe de qual são: a mudança
  // chegou antes de o arquivo daqui ser conferido (late), ou de ele entrar.
  async function meet(pair, st, fx) {
    const lost = new Set();
    for (const p of L.playlists.values()) for (const id of p.ids) if (!L.find(id)) lost.add(id);
    for (const e of [...L.history, ...(await R.load())]) if (!L.find(e.id)) lost.add(e.id);
    if (!lost.size) return;
    const news = new Map();
    const see = (id, key, from) => {
      if (!okId(id) || typeof key !== 'string' || !key) return;
      const was = [id, 't' + u.hashId(id + '|' + key)].filter((x) => lost.has(x)); // o segundo: com a daqui por conferir (localId)
      const x = was.length && mapId(id, key, pair, from);
      for (const o of was) if (x !== o && L.tracks.has(x)) news.set(o, x);
    };
    const rows = (list) => (Array.isArray(list) ? list : []).filter(Array.isArray);
    for (const p of Array.isArray(st.pls) ? st.pls : []) for (const x of rows(p?.items)) see(x[0], x[1], x[2]);
    for (const x of rows(st.hist)) see(x[0], x[1], x[4]);
    for (const x of rows(st.listens)) see(x[0], x[1], x[7]);
    if (news.size) await learn(news, fx);
  }
  async function mergeState(pair, st) {
    const fx = newFx();
    const ops = Array.isArray(st.ops) ? st.ops : [];
    // As operações que o par ainda não sabia se eu tinha recebido (remoções e "apagar histórico" não
    // aparecem no estado).
    const before = pair.got;
    await applyOps(pair, ops, fx);
    pair.got = Math.max(before, pair.got, +st.seq || 0);
    if (st.zera > zera) await clearUpTo(+st.zera, fx);
    await applyFiles(pair, cleanFiles(st.files), fx); // antes do resto, que fala das músicas pelos ids de lá
    await meet(pair, st, fx);
    // Tocadas recentemente: junta as duas listas pelo momento (antes das escutas, que não trazem
    // o contexto de onde a música tocou).
    const have = new Set(L.history.map((h) => h.at + '|' + h.id));
    for (const x of Array.isArray(st.hist) ? st.hist : []) {
      if (!Array.isArray(x) || typeof x[0] !== 'string' || !(x[2] > zera)) continue;
      const id = mapId(x[0], x[1], pair, x[4]);
      if (have.has(x[2] + '|' + id)) continue;
      have.add(x[2] + '|' + id);
      L.history.push({ id, at: +x[2], src: cleanSrc(x[3]) });
      fx.hist = true;
    }
    for (const x of Array.isArray(st.listens) ? st.listens : []) {
      if (!Array.isArray(x) || typeof x[0] !== 'string' || !(x[2] > zera)) continue;
      fx.listens.push({ rec: { id: mapId(x[0], x[1], pair, x[7]), at: x[2], s: x[3], ti: x[4], ar: x[5], al: x[6] }, src: null, op: null });
    }
    await applyListens(fx);
    for (const x of Array.isArray(st.likes) ? st.likes : []) if (Array.isArray(x) && typeof x[0] === 'string') applyLike(pair, mapId(x[0], x[1], pair, x[4]), x[2], x[3], fx);
    if (st.pd && typeof st.pd === 'object') for (const [id, t] of Object.entries(st.pd)) if (t > 0) applyPd(id, +t, fx);
    for (const p of Array.isArray(st.pls) ? st.pls : []) if (p && typeof p.id === 'string' && Array.isArray(p.items) && p.updated > 0) applyPl(pair, cleanPl(p), fx);
    for (const x of Array.isArray(st.art) ? st.art : []) {
      if (!Array.isArray(x) || (x[0] !== 'r' && x[0] !== 'a') || typeof x[1] !== 'string' || !x[2]) continue;
      if (x[2].at > 0) await applyArt(x[0], x[1], x[2], +x[2].at, fx);
    }
    fx.eq.push(...cleanEq(st.eq));
    fx.eqAll = true;
    // Fotos e capas pela internet: ligadas lá e nunca respondidas aqui → liga aqui também.
    if (st.webArt === true && V.ui && V.ui.settings && V.ui.settings.webArt === undefined) {
      V.ui.settings.webArt = true;
      if (V.ui.saveSettings) V.ui.saveSettings();
      if (V.art && V.art.setOn) V.art.setOn(true);
    }
    if (st.webLyr === true && V.letras && V.letras.available && V.ui && V.ui.settings && V.ui.settings.webLyr === undefined) V.letras.setOn(true); // as letras, do mesmo jeito
    if (!fx.retryListens) delete pair.retryListens;
    await finish(pair, fx);
    if (V.art && V.art.keepAll) V.art.keepAll(); // cópias das imagens da internet escolhidas lá
    return fx;
  }
  // Músicas que este aparelho oferece ao par: [id, key, tamanho, capa].
  function manifest(pair) {
    const out = [];
    for (const t of L.tracks.values()) if (offered(t, pair)) out.push([t.id, tkey(t), t.size || 0, t.cover || null]);
    return out;
  }

  /* ---------- relays ---------- */
  function rtOf(pair) {
    return live.get(pair.id);
  }
  // Esta cópia da Trilha perdeu a vez para outra aberta no mesmo aparelho (copias.js): sem relays nem
  // conexão direta até recarregar. Duas cópias respondendo ao mesmo convite derrubavam a conexão.
  let asleep = false;
  S.sleep = () => {
    asleep = true;
    for (const id of [...live.keys()]) disconnect(id);
    tell();
  };
  async function connect(pair) {
    if (asleep || live.has(pair.id) || !S.available) return;
    const k2 = unb64url(pair.k);
    const pk = await pairKeys(k2);
    const rt = {
      pair,
      keys: pk.keys,
      aes: pk.aes,
      dMine: await pk.d(S.me.id),
      dPeer: await pk.d(pair.peer.id),
      pool: null,
      chain: Promise.resolve(),
      online: 0,
      session: null,
      pubTimer: 0,
      lastPub: 0,
      failAt: 0, // a última falha, e quanto esperar depois dela (later)
      failWait: 0,
      fails: 0, // falhas seguidas
      absent: false, // na última, o outro nem respondeu ao convite
      again: 0,
      ended: new Set(), // sids das conexões diretas que já terminaram aqui
      offerAt: 0, // horário (do outro) da oferta mais nova aceita aqui
      seenN: new Set(),
      relays: 0,
      lastLib: '',
      sentGot: -1,
      tried: '', // a biblioteca do outro com que já se tentou aqui, e o que faltou não tem como vir agora (wants)
      packed: false, // este aparelho encheu no meio de um envio: não pede mais músicas até a pessoa pedir
      off: false, // saiu do ar (detach): o que ainda vier dele não entra
    };
    // Enquanto as chaves eram preparadas, outra cópia tomou a vez ou o par foi desfeito.
    if (asleep || live.has(pair.id) || !S.pairs.includes(pair)) return;
    live.set(pair.id, rt);
    rt.pool = NS.pool(CFG.relays, {
      key: rt.keys,
      onEvent: (ev) => {
        if (rt.off || ev.pubkey !== rt.keys.pub) return;
        if (ev.kind === BOX) rt.chain = rt.chain.then(() => onBox(rt, ev)).catch((e) => console.warn('Trilha: recado', e));
        else if (ev.kind === LIVE) onLive(rt, ev).catch((e) => console.warn('Trilha: aviso', e));
      },
      onStatus: (st) => {
        const was = rt.relays;
        rt.relays = st.open;
        if (!was && st.open) {
          hi(rt, false, renew(rt));
          if (dirty(rt)) schedule(pair, 1500);
        }
        tell();
      },
    });
    rt.pool.sub('box', [{ kinds: [BOX], authors: [rt.keys.pub], '#d': [rt.dPeer] }]);
    rt.pool.sub('live', [{ kinds: [LIVE], authors: [rt.keys.pub], since: Math.floor(Date.now() / 1000) - 60 }]);
  }
  // Tira o par do ar: daqui em diante, nada que venha dele entra. Os relays continuam ligados, para a despedida (unpair).
  function detach(rt) {
    rt.off = true;
    live.delete(rt.pair.id);
    clearTimeout(rt.grace);
    if (rt.grace) updateReceiving();
    clearTimeout(rt.pubTimer);
    clearTimeout(rt.again);
    if (rt.session) endSession(rt.session, false, 'fechado');
  }
  function disconnect(pairId) {
    const rt = live.get(pairId);
    if (!rt) return;
    detach(rt);
    rt.pool.close();
  }

  // Precisa publicar: operações que o par não confirmou, confirmação nova, ou biblioteca mudou.
  const pending = (pair) => log.some((e) => e.seq > pair.ack && e.skip !== pair.id);
  const dirty = (rt) => pending(rt.pair) || rt.sentGot !== rt.pair.got || rt.lastLib !== libHash(rt.pair);
  function schedule(pair, delay = 4000) {
    const rt = rtOf(pair);
    if (!rt) return;
    clearTimeout(rt.pubTimer);
    const wait = Math.max(delay, rt.lastPub + 15000 - Date.now());
    rt.pubTimer = setTimeout(async () => {
      await ready(pair, 30000);
      if (!rt.off) await publishBox(rt).catch((e) => console.warn('Trilha: publicar', e));
    }, wait);
  }
  // O recado com o que o par ainda não confirmou. O que já saiu do registro ele confirmou, veio dele mesmo (skip) ou caiu no
  // buraco (pair.hole). Só nesse caso falta algo, e ele percebe porque from0 passa do que recebeu: aí compara tudo.
  async function makeBox(pair, aes) {
    const lib = libHash(pair);
    let from0, upto, ops;
    const gather = () => {
      from0 = Math.max(pair.ack, pair.hole || 0) + 1;
      upto = seq;
      ops = log.filter((e) => e.seq >= from0 && e.skip !== pair.id).map((e) => [e.seq, keyed(e.op)]);
    };
    gather();
    for (;;) {
      const body = { v: 1, from: S.me.id, name: S.me.name, at: Date.now(), ack: pair.got, from0, upto, seq, ops, lib, need: !!pair.need, eq: 1 };
      const content = await seal(aes, body, 'box');
      if (content.length * 0.75 <= BOX_MAX || !ops.length) return { content, lib };
      if (ops.length > 1) {
        // Grande demais: vão as mais antigas que couberem, e o resto no próximo.
        ops = ops.slice(0, Math.ceil(ops.length / 2));
        upto = ops[ops.length - 1][0];
      } else {
        // Uma mudança só já passa do tamanho (uma playlist com milhares de músicas): ela espera a conexão direta, e não
        // segura as curtidas e escutas que vieram depois.
        pair.hole = ops[0][0];
        savePairs();
        gather();
      }
    }
  }
  async function publishBox(rt) {
    const pair = rt.pair;
    clearTimeout(rt.pubTimer);
    if (!live.has(pair.id)) return;
    const { content, lib } = await makeBox(pair, rt.aes);
    // O relay guarda o recado de created_at maior (no empate, o de id menor): sempre um segundo a mais.
    const created = Math.max(Math.floor(Date.now() / 1000), (pair.lastCreated || 0) + 1);
    pair.lastCreated = created;
    const ev = await NS.event(rt.keys, BOX, [['d', rt.dMine]], content, created);
    rt.lastPub = Date.now();
    const res = await rt.pool.publish(ev);
    if (res.ok) {
      rt.sentGot = pair.got;
      rt.lastLib = lib;
      pair.sent = Date.now();
    } else schedule(pair, 30000); // nenhum relay aceitou: tenta de novo daqui a pouco
    tell();
    return res;
  }
  async function onBox(rt, ev) {
    const pair = rt.pair;
    const body = await open(rt.aes, ev.content, 'box');
    if (rt.off || !body || body.from !== pair.peer.id || !(body.at > pair.boxAt)) return;
    pair.boxAt = body.at;
    pair.seen = Math.max(pair.seen, body.at);
    if (typeof body.name === 'string' && body.name) pair.peer.name = body.name.slice(0, 60);
    if (body.ack > pair.ack) {
      pair.ack = Math.min(+body.ack, seq);
      prune();
    }
    if (body.from0 > pair.got + 1) pair.need = true; // faltou algo no meio: compara tudo na próxima conexão
    const gotBefore = pair.got;
    const fx = newFx();
    await applyOps(pair, Array.isArray(body.ops) ? body.ops : [], fx);
    if (body.upto > pair.got) pair.got = Math.min(+body.upto, +body.seq || +body.upto); // operações puladas (eram minhas) contam como vistas
    await finish(pair, fx);
    if (typeof body.lib === 'string') pair.peerLib = body.lib;
    if (body.need) pair.peerNeed = true;
    if (body.eq) shareEq(pair);
    savePairs();
    tell();
    if (pair.got !== gotBefore) schedule(pair, 10000); // confirma o recebimento
    maybeSession(rt, false);
  }

  // Avisos efêmeros: "estou aqui" e os convites da conexão direta.
  async function sendLive(rt, msg) {
    const body = { ...msg, from: S.me.id, at: Date.now(), n: hex(random(8)) };
    const ev = await NS.event(rt.keys, LIVE, [], await seal(rt.aes, body, 'live'));
    return rt.pool.publish(ev, 5000);
  }
  function wants(pair) {
    if (pair.manual) return true;
    const rt = live.get(pair.id);
    if (rt && rt.paused) return false; // "Parar" nesta sessão do app: só volta com "Sincronizar agora"
    if (pair.need || pendArt.size) return true;
    // tried: com esta mesma biblioteca do outro já se tentou, nesta abertura da Trilha, e algo não veio (um
    // arquivo que sumiu lá, falta de espaço aqui). Insistir a cada "estou aqui" repetiria a conversa inteira à
    // toa: espera ela mudar, a pessoa pedir ou a Trilha abrir de novo.
    if (rt && rt.tried && rt.tried === pair.peerLib) return false;
    return pair.more || (pair.rule !== 'nada' && !!pair.peerLib && pair.peerLib !== pair.syncedLib);
  }
  // go: a pessoa tocou em "Sincronizar agora" aqui (o outro tenta na hora, mesmo logo depois de uma falha).
  // novo: a tentativa que estava em andamento foi abandonada aqui (o outro larga a dele e recomeça).
  // fim: a tentativa (sid) que acabou de falhar aqui. Do outro lado ela também já não abre, mas ele só
  // descobriria no fim dos 30 s: assim, os dois explicam juntos e tentam de novo juntos.
  // os, lan e last: o sistema, a permissão de rede local (js/rede.js) e como a última falha terminou deste
  // lado, para a tela do outro explicar melhor. show: a permissão que falta para o navegador mostrar o
  // endereço daqui (S.ui.canShow). on: a Trilha está à vista (1.9.9); com ela em segundo plano ou a tela
  // apagada, o celular pode não responder à conexão direta. Nenhum endereço.
  function hi(rt, re, go, novo, fim) {
    if (!rt.relays) return;
    const f = rt.lastFail && Date.now() - rt.lastFail.at < 15 * 60000 ? rt.lastFail.net : null;
    const last = f && { ice: f.ice, held: f.held ? 1 : 0, sought: f.sought || 0, ...f.tries };
    sendLive(rt, {
      t: 'hi',
      want: wants(rt.pair),
      lib: libHash(rt.pair),
      re: re ? 1 : 0,
      ...(go ? { go: 1 } : {}),
      ...(novo ? { novo: 1 } : {}),
      ...(fim ? { fim } : {}),
      name: S.me.name,
      net: netType(),
      ver: V.versao || '',
      eq: 1,
      os: V.rede.os,
      lan: V.rede.report(),
      show: S.ui.canShow ? S.ui.canShow() : '',
      on: document.visibilityState === 'visible' ? 1 : 0,
      ...(last ? { last } : {}),
    }).catch(() => {});
  }
  // O fim da última tentativa do outro lado (last), conferido: só números e um estado do ICE.
  function cleanLast(l) {
    if (!l || typeof l !== 'object') return null;
    const n = (x) => (x >= 0 && x < 1e6 ? Math.floor(x) : 0);
    return { ice: String(l.ice || '').slice(0, 14), held: !!l.held, sought: n(l.sought), tries: 'out' in l ? { out: n(l.out), back: n(l.back), seen: n(l.seen), lan: n(l.lan) } : null };
  }
  async function onLive(rt, ev) {
    const pair = rt.pair;
    const m = await open(rt.aes, ev.content, 'live');
    if (rt.off || !m || m.from !== pair.peer.id || !(Math.abs(Date.now() - m.at) <= 5 * 60 * 1000) || rt.seenN.has(m.n)) return;
    rt.seenN.add(m.n);
    if (rt.seenN.size > 500) rt.seenN.clear();
    if (m.to && m.to !== S.me.id) return;
    // O outro voltou (estava fechado, sumido ou sem responder ao convite): a falha de antes não conta mais.
    if (m.t === 'hi' && (rt.absent || Date.now() - rt.online > ONLINE)) renew(rt);
    rt.online = Date.now();
    pair.seen = Date.now();
    tell();
    // Horários do relógio do outro: um pedido mais novo que o "Parar" dele quer dizer que ele saiu da
    // pausa; um "Parar" mais velho que um pedido dele chegou atrasado por outro relay.
    const after = m.at > (rt.holdAt || 0);
    if (m.t === 'hi') {
      if (typeof m.lib === 'string') pair.peerLib = m.lib;
      if (typeof m.name === 'string' && m.name) pair.peer.name = m.name.slice(0, 60);
      if (typeof m.net === 'string') rt.peerNet = m.net.slice(0, 20);
      if (typeof m.ver === 'string') rt.peerVer = m.ver.slice(0, 12); // antes da 1.6.1, não vinha
      if (typeof m.os === 'string') rt.peerOs = m.os.slice(0, 20); // os, lan e last: desde a 1.6.2
      if (m.eq) shareEq(pair);
      rt.peerLan = ['falta', 'talvez', 'ok'].includes(m.lan) ? m.lan : '';
      rt.peerLast = cleanLast(m.last);
      const show = typeof m.show !== 'string' ? null : m.show === 'camera' || m.show === 'microphone' ? m.show : ''; // null: antes da 1.7
      // O que faltava lá chegou: a falha de antes já não explica nada (a não ser que o endereço de lá já aparecesse nela).
      if (rt.peerShow && show === '' && rt.lastFail && !(rt.lastFail.net && rt.lastFail.net.peer.includes('ip'))) rt.lastFail = null;
      rt.peerShow = show;
      if (rt.peerOn === false && m.on === 1) allowResume(rt.session);
      rt.peerOn = m.on === 1 ? true : m.on === 0 ? false : null; // null: antes da 1.9.9
      if (m.want && after) {
        rt.wantAt = Math.max(rt.wantAt || 0, m.at);
        if (rt.heldAt) (rt.heldAt = 0), tell(); // em pausa, o outro não pede nada
      }
      if (!m.re) hi(rt, true);
      if (m.want && rt.paused && !pair.manual) return void sendLive(rt, { t: 'hold' }).catch(() => {});
      if (m.go === 1) rt.packed = false; // a pessoa pediu do outro aparelho: pode ter liberado espaço aqui
      // O outro largou a tentativa que estava em andamento (a permissão que faltava chegou lá). Um aviso
      // mais velho que a oferta que abriu a daqui fala de outra tentativa.
      if (m.novo && rt.session && !rt.session.net.opened && m.at >= rt.offerAt) endSession(rt.session, false, 'trocada');
      else if (m.fim && rt.session && rt.session.sid === m.fim && !rt.session.net.opened) endSession(rt.session, false, 'sem conexão direta');
      maybeSession(rt, !!m.want, m.go === 1);
    } else if (m.t === 'offer' && typeof m.sdp === 'string') {
      if (!after) return; // convite de antes do "Parar" dele
      rt.wantAt = Math.max(rt.wantAt || 0, m.at);
      if (rt.paused && !pair.manual) return void sendLive(rt, { t: 'hold' }).catch(() => {});
      rt.heldAt = 0;
      await answer(rt, m);
    } else if (m.t === 'hold') {
      if (m.at < (rt.wantAt || 0)) return; // "Parar" de antes de um pedido dele: já saiu da pausa
      // O outro aparelho tocou em "Parar": não insiste até ele pedir de novo. A conexão direta
      // costuma fechar antes deste aviso chegar: aquele fim foi a pausa, não uma falha.
      rt.heldAt = Date.now();
      finishGrace(rt);
      rt.holdAt = Math.max(rt.holdAt || 0, m.at);
      renew(rt);
      if (rt.lastFail && Date.now() - rt.lastFail.at < 15000) rt.lastFail = null;
      if (rt.session) endSession(rt.session, false, 'pausado lá');
      tell();
    } else if (m.t === 'answer' && typeof m.sdp === 'string') {
      const s = rt.session;
      if (s && s.sid === m.sid && s.initiator && s.pc.signalingState === 'have-local-offer') {
        noteCands(s, m.sdp, false);
        s.net.gotPeer = true;
        await s.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
        seek(s).catch(() => {});
      }
    } else if (m.t === 'seek') {
      if (m.to === S.me.id && rt.session && rt.session.sid === m.sid && !rt.session.net.up) hunt(rt.session);
    } else if (m.t === 'bye') {
      rt.online = 0;
      if (m.unpair) {
        await unpair(pair.id, true);
        if (S.ui.left) S.ui.left(pair);
      }
      tell();
    }
  }

  /* ---------- pareamento ---------- */
  function siteUrl() {
    if (/^https?:$/.test(location.protocol)) return location.origin + location.pathname.replace(/index\.html$/, '');
    return CFG.site;
  }
  async function inviteChannel(q) {
    const k0 = await sha('trilha:parear:', q);
    return { keys: await NS.keys(k0), aes: await aesKey(await sha('trilha:parear:aes:', q)) };
  }
  // Novo par (ou o mesmo aparelho pareado de novo): as cópias que vieram dele passam para o par novo.
  // Também vale para um aparelho desconectado antes ("Desconectar" e conectar de novo): as cópias
  // continuam sendo dele, e apagar a música lá volta a apagar a cópia aqui.
  async function addPair(p) {
    const old = S.pairs.find((x) => x.peer.id === p.peer.id);
    const was = new Set(Object.keys(gone).filter((k) => gone[k] === p.peer.id));
    if (old) was.add(old.id);
    if (was.size) {
      const moved = [];
      for (const m of [L.tracks, L.spare]) for (const t of m.values()) if (was.has(t.from)) (t.from = p.id), moved.push(t);
      if (moved.length) await store.putMany('tracks', moved).catch(() => {});
      for (const k of was) delete gone[k];
      await store.setKv('sync:antigos', gone).catch(() => {});
    }
    if (old) {
      disconnect(old.id);
      S.pairs = S.pairs.filter((x) => x !== old);
    }
    S.pairs.push(p);
    await store.setKv('sync:pares', S.pairs).catch(() => {});
    catchUpEq();
    await connect(p);
    V.rede.check();
    tell();
  }
  const fail = (code, msg) => Object.assign(new Error(msg), { code });
  // Computador: mostra o QR. Devolve { url, cancel }. onState(estado, dados): 'esperando';
  // 'rede' com { open, total } (relays ligados); 'conectado' (o celular respondeu) e 'pronto', com o par.
  async function invite(onState = () => {}) {
    if (!S.available) throw fail('indisponivel', 'indisponível');
    await S.start();
    const q = random(16);
    const ch = await inviteChannel(q);
    let accepted = null; // { nP, nC, pair }
    let done = false;
    const pool = NS.pool(CFG.relays, {
      key: ch.keys,
      onStatus: (st) => !done && onState('rede', st),
      onEvent: async (ev) => {
        if (ev.kind !== LIVE || ev.pubkey !== ch.keys.pub || done) return;
        const m = await open(ch.aes, ev.content, 'parear');
        if (!m || !(Math.abs(Date.now() - m.at) <= 5 * 60 * 1000)) return;
        if (m.from === S.me.id) {
          // O link foi aberto neste mesmo navegador (outra aba, ou colado aqui): avisa quem abriu.
          if (m.t === 'join' && typeof m.nP === 'string') {
            const self = { t: 'self', from: S.me.id, at: Date.now(), to: m.nP };
            pool.publish(await NS.event(ch.keys, LIVE, [], await seal(ch.aes, self, 'parear')), 4000);
          }
          return;
        }
        if (m.t === 'join' && typeof m.nP === 'string' && typeof m.id === 'string' && m.id.length < 40) {
          if (accepted && accepted.nP !== m.nP) return; // o código é de uso único
          if (!accepted) {
            const nC = random(16);
            const k2 = await sha('trilha:par:', q, nC, unb64url(m.nP));
            const pk = await pairKeys(k2);
            const pair = cleanPair({ id: pk.id, k: b64url(k2), peer: { id: m.id, name: m.name }, rule: 'tudo', created: Date.now(), need: true });
            accepted = { nP: m.nP, nC: b64url(nC), pair };
            await addPair(pair);
            onState('conectado', pair);
          }
          const reply = { t: 'welcome', from: S.me.id, at: Date.now(), id: S.me.id, name: S.me.name, nC: accepted.nC };
          pool.publish(await NS.event(ch.keys, LIVE, [], await seal(ch.aes, reply, 'parear')), 5000);
        } else if (m.t === 'ok' && accepted) {
          done = true;
          setTimeout(() => pool.close(), 3000);
          onState('pronto', accepted.pair);
          if (S.ui.paired) S.ui.paired(accepted.pair, 'computador');
        }
      },
    });
    pool.sub('p', [{ kinds: [LIVE], authors: [ch.keys.pub], since: Math.floor(Date.now() / 1000) - 60 }]);
    onState('esperando');
    return {
      url: siteUrl() + '#parear=' + b64url(q),
      cancel() {
        if (done) return;
        done = true;
        pool.close();
        // Celular que começou e não terminou: o par fica de fora se ele nunca apareceu.
        if (accepted && !accepted.pair.seen && !accepted.pair.synced) void unpair(accepted.pair.id, true);
      },
    };
  }
  // Celular: abre o link do QR. Resolve com o par criado. Erros (err.code): 'invalido' (código
  // estragado), 'self' (link aberto no mesmo aparelho que mostra o código), 'rede' (nenhum relay
  // respondeu), 'tempo' (o computador não respondeu em 2 minutos) e 'cancelado' (opts.signal).
  async function join(qText, onState = () => {}, opts = {}) {
    if (!S.available) throw fail('indisponivel', 'indisponível');
    await S.start();
    let q;
    try {
      q = unb64url(String(qText));
    } catch {
      throw fail('invalido', 'código inválido');
    }
    if (q.length !== 16) throw fail('invalido', 'código inválido');
    if (opts.signal && opts.signal.aborted) throw fail('cancelado', 'cancelado');
    const ch = await inviteChannel(q);
    const nP = random(16);
    const nPtext = b64url(nP);
    return new Promise((resolve, reject) => {
      let finished = false;
      let timer = 0;
      let limit = 0;
      let opened = false; // algum relay chegou a responder
      const onAbort = () => end(fail('cancelado', 'cancelado'));
      const end = (err, pair) => {
        if (finished) return;
        finished = true;
        clearInterval(timer);
        clearTimeout(limit);
        if (opts.signal) opts.signal.removeEventListener('abort', onAbort);
        setTimeout(() => pool.close(), err ? 0 : 2500);
        err ? reject(err) : resolve(pair);
      };
      const pool = NS.pool(CFG.relays, {
        key: ch.keys,
        onEvent: async (ev) => {
          if (ev.kind !== LIVE || ev.pubkey !== ch.keys.pub || finished) return;
          const m = await open(ch.aes, ev.content, 'parear');
          if (!m || finished) return;
          if (m.t === 'self' && m.from === S.me.id && m.to === nPtext) return end(fail('self', 'mesmo aparelho'));
          if (m.t !== 'welcome' || m.from === S.me.id || typeof m.nC !== 'string' || typeof m.id !== 'string' || m.id.length > 40) return;
          const k2 = await sha('trilha:par:', q, unb64url(m.nC), nP);
          const pk = await pairKeys(k2);
          if (finished) return; // cancelado enquanto calculava a chave
          const pair = cleanPair({ id: pk.id, k: b64url(k2), peer: { id: m.id, name: m.name }, created: Date.now(), need: true });
          await addPair(pair);
          const ok = { t: 'ok', from: S.me.id, at: Date.now() };
          for (let i = 0; i < 2; i++) pool.publish(await NS.event(ch.keys, LIVE, [], await seal(ch.aes, ok, 'parear')), 4000);
          onState('conectado', pair);
          if (S.ui.paired) S.ui.paired(pair, 'celular');
          end(null, pair);
        },
        onStatus: (st) => {
          if (st.open) (opened = true), onState('procurando');
        },
      });
      if (opts.signal) opts.signal.addEventListener('abort', onAbort);
      pool.sub('p', [{ kinds: [LIVE], authors: [ch.keys.pub], since: Math.floor(Date.now() / 1000) - 60 }]);
      const ask = async () => {
        if (finished) return;
        const m = { t: 'join', from: S.me.id, at: Date.now(), id: S.me.id, name: S.me.name, nP: nPtext };
        pool.publish(await NS.event(ch.keys, LIVE, [], await seal(ch.aes, m, 'parear')), 4000);
      };
      ask().catch(() => {});
      timer = setInterval(() => ask().catch(() => {}), 3000);
      limit = setTimeout(() => end(opened ? fail('tempo', 'O computador não respondeu.') : fail('rede', 'Sem conexão com os servidores.')), opts.wait || 120000);
    });
  }

  /* ---------- conexão direta (WebRTC) ---------- */
  const netType = () => (typeof navigator !== 'undefined' && navigator.connection && navigator.connection.type) || '';
  const cellular = () => netType() === 'cellular';
  // Endereços que cada lado ofereceu para a conexão direta (candidatos ICE), só pelo tipo:
  //   mdns  endereço do Wi-Fi escondido atrás de um nome .local (o padrão do navegador; o outro
  //         aparelho precisa achar o nome por multicast, que muitos roteadores não repassam);
  //   ip    endereço do Wi-Fi à mostra (o navegador mostra quando o site tem permissão de câmera);
  //   stun  endereço público, visto por um servidor STUN (os dois iguais = mesma saída para a internet);
  //   prflx, relay  descobertos no caminho / repasse (TURN, que a Trilha não usa).
  // Nenhum endereço sai do aparelho por aqui. Ficam só na memória: o público, para comparar, e os da rede de casa,
  // para a conferência da permissão de rede local (V.rede.saw), para saber se os dois estão na mesma rede e para
  // procurar o outro (seek).
  const V4 = /^\d{1,3}(\.\d{1,3}){3}$/;
  const HOME = /^(10\.\d+|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d+\.\d+$/; // só existem dentro de uma rede
  // A rede de casa de um endereço, em pedaços de 254 aparelhos, o dele primeiro. Quase sempre é um só: o endereço sem
  // o último número. Os sistemas mesh mais comuns juntam quatro: Deco, 192.168.68 a 71; eero, 192.168.4 a 7.
  function lan(addr) {
    const [a, b, c] = addr.split('.');
    const first = c & ~3;
    const all = a === '192' && (first === 68 || first === 4) ? [+c, first, first + 1, first + 2, first + 3] : [c];
    return [...new Set(all)].map((x) => `${a}.${b}.${x}`);
  }
  // Cada um numa rede de casa diferente (dois roteadores)? Só com os dois endereços à mostra. As redes de 10.x e
  // 172.x costumam ser maiores (empresas, escolas): com o segundo número igual, não dá para saber (null).
  function apart(n) {
    const two = (addr) => addr.split('.', 2).join('.');
    const all = [...n.home].flatMap((a) => [...n.peerHome].map((b) => (lan(a).includes(lan(b)[0]) ? true : !/^192/.test(a) && two(a) === two(b) ? null : false)));
    return all.includes(true) ? false : !all.length || all.includes(null) ? null : true;
  }
  function candKind(line) {
    const p = String(line).replace(/^a=/, '').trim().split(/\s+/);
    const i = p.indexOf('typ');
    if (!/^candidate:/.test(p[0] || '') || i < 0) return null;
    const after = (k) => (p.includes(k, i) ? p[p.indexOf(k, i) + 1] : '');
    const type = p[i + 1];
    const addr = p[4] || '';
    if (type === 'host') {
      if (!/\.local$/i.test(addr)) return { kind: 'ip', addr, cost: +after('network-cost') || 0 };
      // O nome esconde o endereço, mas não a porta. E a prioridade conta a família do endereço (o Chromium põe
      // ali a preferência da RFC 3484): 30 é IPv4; 40, por exemplo, IPv6. O Firefox deixa 0.
      const prio = +p[3] || 0;
      const v6 = prio >>> 24 === 126 && ![0, 30].includes((prio >>> 8) & 255);
      return { kind: 'mdns', prio, door: p[1] === '1' && /^udp$/i.test(p[2]) && !v6 ? +p[5] || 0 : 0 };
    }
    if (type === 'srflx') return { kind: 'stun', pub: V4.test(addr) ? addr : '', base: after('raddr') };
    return { kind: type === 'relay' ? 'relay' : 'prflx' };
  }
  // Um endereço daqui na rede de casa. A operadora também usa essas faixas no 4G, e uma VPN também: o Chromium marca
  // o custo de cada uma (a operadora, de 250 a 980; o Wi-Fi tem 10, o cabo 0, e 50 ou 999 é "não sei"; uma VPN soma 1).
  // Sem saber, com o celular no 4G, só vale 192.168, que é de roteador (o do próprio celular, por exemplo).
  const atHome = (addr, cost) => HOME.test(addr) && cost % 10 !== 1 && !(cost >= 100 && cost < 990) && (!cellular() || cost === 10 || /^192\.168\./.test(addr));
  let shows = null; // o navegador daqui mostrou o endereço na última tentativa? null: ainda não se sabe
  S.shows = () => shows;
  function noteCands(s, text, mine) {
    const n = s.net;
    for (const line of String(text || '').split(/\r?\n/)) {
      const c = candKind(line);
      if (!c) continue;
      (mine ? n.mine : n.peer).add(c.kind);
      if (c.pub) (mine ? n.myPub : n.peerPub).add(c.pub);
      if (mine) {
        if (c.addr) V.rede.saw(c.addr);
        if (c.addr && atHome(c.addr, c.cost)) n.home.add(c.addr);
        if (HOME.test(c.base || '')) n.base = n.base || c.base;
        if (c.kind === 'ip' || c.kind === 'mdns') shows = n.mine.has('ip');
      } else {
        if (c.door) n.doors.set(c.door, c.prio);
        if (V4.test(c.addr || '')) n.bare = true;
        if (HOME.test(c.addr || '')) n.peerHome.add(c.addr);
      }
    }
  }
  // Procurar o outro na rede em que este aparelho está (1.9.9). O navegador do computador esconde o endereço dele
  // atrás de um nome .local, que só se acha por multicast; nem todo Wi-Fi entrega multicast ao celular, e um
  // computador sem câmera nem microfone não tem como mostrar o endereço (aparelhos.js). Mas o convite dele traz a
  // porta, e aqui se sabe em que rede este aparelho está: a conexão tenta essa porta em cada endereço dela. Só o
  // outro responde, porque a senha da conexão veio no convite cifrado. A procura para quando a conexão abre, nunca
  // sai da rede daqui, e nem começa quando os dois saem para a internet por lugares diferentes (a rede daqui pode
  // ser a do trabalho, e o outro estar em casa).
  // Serve também quando o outro sabe o endereço deste e não o alcança: ao ouvir este, ele aprende o caminho.
  const LOOK = 1000; // antes disso, o caminho normal costuma abrir sozinho
  const PACE = 16; // endereços por segundo: o ritmo do Chromium (uma verificação a cada 62,5 ms). A rede toda, 16 s
  const SEEKS = 3; // as primeiras tentativas procuram; depois, uma em cada cinco, e nas outras só pair.spot
  // Os endereços a tentar: na rede por onde este aparelho sai para a internet, os números mais perto do daqui
  // primeiro (o roteador costuma dar números vizinhos). Com mais de uma rede (o Wi-Fi e um cabo USB, por
  // exemplo), uma por tentativa; os outros pedaços de uma rede mesh vêm no fim da fila.
  function around(n, turn) {
    const nets = new Map();
    const from = n.home.has(n.base) ? [n.base, ...n.home] : [...n.home];
    const add = (net, a) => nets.has(net) || nets.set(net, +a.split('.')[3]);
    for (const a of from) add(lan(a)[0], a);
    for (const a of from) for (const net of lan(a)) add(net, a);
    if (!nets.size) return [];
    const [net, me] = [...nets][turn % nets.size];
    const out = [];
    for (let d = 0; d < 254; d++) for (const h of d ? [me + d, me - d] : [me]) if (h > 0 && h < 255 && !n.home.has(`${net}.${h}`)) out.push(`${net}.${h}`);
    return out;
  }
  function knock(s, addr) {
    const n = s.net;
    if (n.sought.has(addr)) return;
    n.sought.add(addr);
    for (const [port, prio] of n.doors)
      s.pc.addIceCandidate({ candidate: `candidate:9 1 udp ${Math.max(1, (prio || 2113937151) - n.sought.size)} ${addr} ${port} typ host`, sdpMLineIndex: 0 }).catch(() => {});
  }
  async function seek(s) {
    const n = s.net;
    if (n.bare || !n.doors.size) return; // o outro mostra o endereço, ou não há porta para tentar
    if (s.pair.spot) knock(s, s.pair.spot);
    await u.sleep(LOOK);
    const turn = s.rt.fails;
    const list = (turn < SEEKS || turn % 5 === 0) && sameExit(n) !== false ? around(n, turn) : [];
    if (!list.length || s.closed || n.up) return;
    // O outro só espera por uma resposta às tentativas dele, e desistiria em 15 s: assim, ele espera a procura.
    hunt(s);
    sendLive(s.rt, { t: 'seek', to: s.pair.peer.id, sid: s.sid }).catch(() => {});
    const batch = Math.max(1, Math.floor(PACE / n.doors.size));
    for (let i = 0; i < list.length; i += batch) {
      for (const addr of list.slice(i, i + batch)) knock(s, addr);
      await u.sleep(1000);
      if (s.closed || n.up) return;
    }
    await u.sleep(3000); // a resposta dos últimos
    if (s.closed || n.up) return;
    await count(s);
    endSession(s, false, 'sem conexão direta');
  }
  // Uma procura em andamento, daqui ou de lá: a tentativa só termina quando ela acaba, ou no limite de sempre.
  function hunt(s) {
    s.net.hunt = true;
    s.last = Date.now();
  }
  // As tentativas da conexão direta (as verificações do ICE), contadas pelo navegador: out saíram daqui,
  // back tiveram resposta, seen chegaram do outro, e lan é com quantos endereços do Wi-Fi do outro o
  // navegador chegou a tentar (sem os da procura, seek). Muitas saídas e nenhuma resposta: algo no caminho, ou o
  // sistema de um dos dois, segura tudo. O navegador apaga tentativas velhas: fica o maior valor visto.
  async function count(s) {
    if (s.closed) return;
    const now = { out: 0, back: 0, seen: 0, lan: 0 };
    let pairs = 0;
    let counted = 0;
    try {
      const st = await s.pc.getStats();
      st.forEach((r) => {
        if (r.type !== 'candidate-pair') return;
        pairs++;
        if ('requestsSent' in r) counted++;
        now.out += r.requestsSent || 0;
        now.back += r.responsesReceived || 0;
        now.seen += r.requestsReceived || 0;
        const c = st.get(r.remoteCandidateId);
        if (c && c.candidateType === 'host' && !s.net.sought.has(c.address)) now.lan++;
      });
    } catch {
      return;
    }
    if (pairs && !counted) return; // este navegador não conta
    const t = s.net.tries || (s.net.tries = now);
    for (const k of Object.keys(now)) t[k] = Math.max(t[k], now[k]);
  }
  // Por onde a conexão abriu (o par de endereços que o ICE escolheu), só pelos tipos: numa falha seguinte,
  // "Copiar detalhes" conta como foi da última vez que deu certo. O navegador demora um pouco a contar qual foi, e
  // uma comparação sem músicas novas acaba em um segundo: pergunta até saber.
  // O endereço do outro, quando aparece, fica em pair.spot, só neste aparelho: é o primeiro que seek tenta.
  // near: o endereço daqui é o da rede de casa e o outro o viu assim, sem passar pela internet (plan).
  async function path(s, turn = 0) {
    if (s.closed || s.net.via) return;
    let mine = null;
    let peer = null;
    try {
      const st = await s.pc.getStats();
      let on = null;
      st.forEach((r) => {
        if (r.type === 'transport' && r.selectedCandidatePairId) on = st.get(r.selectedCandidatePairId);
      });
      if (!on) st.forEach((r) => r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded' && (on = on || r));
      mine = on && st.get(on.localCandidateId);
      peer = on && st.get(on.remoteCandidateId);
    } catch {}
    if (s.net.via) return;
    if (!mine || !peer) return void (turn < 12 && setTimeout(path, turn < 4 ? 200 : 1000, s, turn + 1)); // o par ainda não aparece nas contas
    const addr = String(mine.address || peer.address || '');
    s.net.via = s.pair.via = { at: Date.now(), mine: String(mine.candidateType || ''), peer: String(peer.candidateType || ''), ip: addr ? (addr.includes(':') ? 6 : 4) : 0, fails: s.rt.fails, sought: s.net.sought.has(peer.address) };
    s.net.near = mine.candidateType === 'host' && s.net.home.has(mine.address);
    if (HOME.test(peer.address || '')) s.pair.spot = peer.address;
    savePairs();
  }
  // Resumo para as telas, quando a conexão direta não abre (sem endereço nenhum).
  // Mesma saída para a internet (IPv4 público igual): no mesmo Wi-Fi, quase sempre sim. null: não se sabe.
  const sameExit = (n) => (n.myPub.size && n.peerPub.size ? [...n.myPub].some((a) => n.peerPub.has(a)) : null);
  function netSummary(s) {
    const n = s.net;
    return {
      mine: [...n.mine].sort(),
      peer: [...n.peer].sort(),
      same: sameExit(n),
      ice: n.ice,
      // O ICE chegou a conectar (e caiu antes de o canal abrir): a rede deixou os dois se acharem.
      up: n.up,
      gotPeer: n.gotPeer,
      myNet: netType(),
      peerNet: s.rt.peerNet || '',
      peerVer: s.rt.peerVer || '',
      tries: n.tries && { ...n.tries },
      sought: n.sought.size, // quantos endereços da rede daqui foram tentados (seek)
      apart: apart(n), // cada um num roteador da casa
      // O outro mostrou o endereço dele no Wi-Fi e o navegador daqui nem tentou falar com ele.
      held: !!n.tries && n.peer.has('ip') && !n.tries.lan,
      lan: V.rede.report(),
      peerLan: s.rt.peerLan || '',
      site: V.rede.site,
    };
  }
  // Depois de uma falha: marca a espera e, no fim dela, tenta de novo enquanto o app estiver aberto. As esperas
  // crescem, e voltam ao começo quando algo passou de um lado para o outro. Se o outro nem respondeu ao
  // convite, ele deve ter saído: em vez de insistir, espera o próximo "estou aqui" dele (onLive).
  function later(rt, s) {
    if (s.recv.n || s.sent.n) rt.fails = 0;
    rt.absent = !s.net.gotPeer;
    rt.failAt = Date.now();
    rt.failWait = rt.absent ? 60000 : AGAIN[Math.min(rt.fails, AGAIN.length - 1)];
    rt.fails++;
    clearTimeout(rt.again);
    if (rt.absent) return;
    rt.again = setTimeout(() => {
      if (live.get(rt.pair.id) !== rt || rt.session || rt.paused || rt.off) return;
      hi(rt); // a resposta dele diz o que ele quer, e quem abre a conexão é o de id menor
      maybeSession(rt, false);
    }, rt.failWait + 300);
  }
  // A falha de antes não vale mais (a rede pode ser outra, a pessoa pediu, o outro voltou): dá para tentar
  // já. Devolve se havia uma, para o outro aparelho também não esperar (o go do "estou aqui").
  function renew(rt) {
    const had = rt.fails > 0;
    clearTimeout(rt.again);
    rt.failAt = rt.failWait = rt.fails = 0;
    rt.absent = false;
    return had;
  }
  // peerWants: o outro quer sincronizar; asked: ele tocou em "Sincronizar agora" (tenta mesmo logo
  // depois de uma falha, como se fosse aqui).
  function maybeSession(rt, peerWants, asked) {
    const pair = rt.pair;
    if (rt.session || !rt.relays || Date.now() - rt.online > ONLINE) return;
    if (rt.paused && !pair.manual) return;
    if (!(peerWants || wants(pair) || pair.peerNeed)) return;
    if (!pair.manual && !peerWants && Date.now() - (rt.heldAt || 0) < HOLD) return;
    if (Date.now() - rt.failAt < rt.failWait && !pair.manual && !asked) return;
    if (S.me.id < pair.peer.id) startSession(rt, true).catch((e) => console.warn('Trilha: conexão', e));
    else if (!peerWants) hi(rt, true); // quem abre a conexão é o outro (o de id menor): ele vê o pedido
  }
  // Espera juntar os candidatos de rede (sem envio aos poucos): no máximo ms.
  function gathered(pc, ms) {
    return new Promise((resolve) => {
      if (pc.iceGatheringState === 'complete') return resolve();
      const t = setTimeout(resolve, ms);
      pc.addEventListener('icegatheringstatechange', () => {
        if (pc.iceGatheringState === 'complete') clearTimeout(t), resolve();
      });
    });
  }
  const downloading = (s) => !!s && !s.closed && s.recv.total > 0 && !s.myDone;
  const uploading = (s) => !!s && !s.closed && s.sent.total > 0 && !s.peerDone;
  // A página pode ficar sem executar tarefas enquanto o celular grava o lote.
  // O remetente também espera, inclusive depois de mandar o último bloco, até o “done”.
  function idleLimit(s) {
    if (s.ch?.readyState !== 'open') return 30000;
    const background = (downloading(s) && document.hidden) ||
      (uploading(s) && s.rt.peerOn === false);
    return background ? 180000 : 60000;
  }
  // O relógio pode voltar antes de o navegador entregar os dados que ficaram
  // na fila. Dê até 15 s para chegarem, sem renovar a espera a cada aviso.
  function allowResume(s) {
    if (!s || s.ch?.readyState !== 'open' || s.resuming === s.last) return;
    if (!downloading(s) && !uploading(s)) return;
    const now = Date.now();
    if (now - s.last > 45000) {
      s.resuming = s.last;
      s.resumeUntil = now + 15000;
    }
  }
  function newSession(rt, initiator, sid) {
    const pc = new RTCPeerConnection({ iceServers: CFG.ice });
    const s = {
      rt,
      pair: rt.pair,
      pc,
      ch: null,
      sid,
      initiator,
      started: Date.now(),
      phase: 'conectando',
      hello: null,
      state: false,
      man: null,
      planned: false,
      asking: false,
      want: [],
      wantCovers: [],
      coverReq: null,
      held: new Set(), // capas que nenhuma limpeza leva enquanto a música delas não chega
      fix: 0, // capas pedidas para músicas que já estavam aqui
      inflight: new Set(),
      recv: { n: 0, bytes: 0, total: 0, totalBytes: 0, miss: 0, perm: 0 },
      sent: { n: 0, bytes: 0 },
      result: {},
      myDone: false,
      peerDone: false,
      outQ: [],
      pumping: false,
      inBig: null,
      chain: Promise.resolve(),
      last: Date.now(),
      timer: 0,
      closed: false,
      peerLikes: new Set(),
      files: [], // as músicas que o par tem em mais de um arquivo (filesOut)
      up: new Set(), // as que vale buscar mesmo já estando aqui (settle)
      // O que cada lado ofereceu de endereço e até onde a conexão chegou (para explicar uma falha).
      net: { mine: new Set(), peer: new Set(), myPub: new Set(), peerPub: new Set(), ice: 'new', up: false, opened: false, gotPeer: false, tries: null, home: new Set(), peerHome: new Set(), base: '', doors: new Map(), bare: false, sought: new Set(), hunt: false, via: null, near: false },
    };
    rt.session = s;
    // Sem o canal nunca ter aberto, é "sem conexão direta" (os dois não se acharam); depois de aberto,
    // "parou de responder". Quem abre a conexão cria o canal antes de tudo: o canal existir não basta.
    const lost = () => (s.net.opened ? 'parou de responder' : 'sem conexão direta');
    pc.addEventListener('icecandidate', (e) => e.candidate && noteCands(s, e.candidate.candidate, true));
    pc.addEventListener('iceconnectionstatechange', () => {
      s.net.ice = pc.iceConnectionState;
      if (s.net.ice === 'connected' || s.net.ice === 'completed') {
        s.net.up = true;
        if (!cellular()) V.rede.works();
      } else if (!s.net.up) count(s);
    });
    pc.addEventListener('connectionstatechange', () => {
      // Com uma procura em andamento, ainda pode abrir: a primeira tentativa do outro que chegar aqui acorda a conexão.
      if (pc.connectionState === 'failed' && (s.net.up || !s.net.hunt)) count(s).then(() => endSession(s, false, lost()));
    });
    s.timer = setInterval(() => {
      if (s.asking) return sendCtl(s, { t: 'wait' });
      if (!s.net.up) count(s);
      const now = Date.now();
      if (now - s.last > idleLimit(s) && !(now < s.resumeUntil)) endSession(s, false, lost());
    }, 5000);
    tell();
    return s;
  }
  async function startSession(rt, initiator) {
    const s = newSession(rt, initiator, hex(random(6)));
    s.ch = s.pc.createDataChannel('trilha', { ordered: true });
    setupChannel(s);
    await s.pc.setLocalDescription(await s.pc.createOffer());
    await gathered(s.pc, 3000);
    if (s.closed) return;
    const offer = { t: 'offer', to: rt.pair.peer.id, sid: s.sid, sdp: s.pc.localDescription.sdp };
    // Os avisos pelo relay não ficam guardados: o que sai enquanto o outro está sem conexão com ele
    // (reconectando, a tela do celular acabou de acender) se perde. Enquanto a resposta não chega, a
    // oferta vai de novo a cada 4 s; o outro reconhece a mesma oferta (sid) e repete a resposta. A
    // conexão desiste sozinha em 30 s.
    while (!s.closed && s.pc.signalingState === 'have-local-offer') {
      await sendLive(rt, offer).catch(() => {});
      await u.sleep(4000);
    }
  }
  async function answer(rt, m) {
    const cur = rt.session;
    if (cur && cur.sid === m.sid) {
      // A mesma oferta de novo: a resposta daqui se perdeu no caminho (ou ainda está saindo). Repete.
      if (cur.reply) sendLive(rt, cur.reply).catch(() => {});
      return;
    }
    // Cópia atrasada de uma oferta velha (de uma conexão que já terminou aqui, ou que chegou por um
    // relay lento depois de uma mais nova): responder abriria uma conexão que ninguém espera.
    if (rt.ended.has(m.sid) || m.at < rt.offerAt) return;
    rt.offerAt = m.at;
    // Convite novo do outro lado vale mais que uma tentativa velha. Se ela já durava sem abrir, o outro
    // desistiu dela e começou de novo: também foi uma falha daqui, e a tela precisa explicar.
    if (cur) endSession(cur, false, !cur.net.opened && Date.now() - cur.started > 10000 ? 'sem conexão direta' : 'trocada');
    const s = newSession(rt, false, m.sid);
    s.pc.addEventListener('datachannel', (e) => {
      s.ch = e.channel;
      setupChannel(s);
    });
    noteCands(s, m.sdp, false);
    s.net.gotPeer = true;
    await s.pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
    await s.pc.setLocalDescription(await s.pc.createAnswer());
    await gathered(s.pc, 3000);
    if (s.closed) return;
    s.reply = { t: 'answer', to: rt.pair.peer.id, sid: s.sid, sdp: s.pc.localDescription.sdp };
    seek(s).catch(() => {});
    await sendLive(rt, s.reply);
  }
  // O hello: quem abriu a conexão manda assim que o canal abre; o outro, só quando o dele chega. No
  // aparelho que recebe a conexão, o Chromium anuncia o canal como aberto um instante antes de conseguir
  // mandar, e o que sai nessa hora some, sem erro. Sem o hello, o outro não mandava o estado, e os dois
  // esperavam 60 s à toa. Se algo já chegou de lá, o canal daqui manda.
  function greet(s) {
    sendCtl(s, { t: 'hello', v: 1, id: S.me.id, name: S.me.name, seq, lib: libHash(s.pair) });
  }
  function setupChannel(s) {
    const ch = s.ch;
    ch.binaryType = 'arraybuffer';
    ch.bufferedAmountLowThreshold = LOW;
    ch.addEventListener('open', () => {
      s.net.opened = true;
      setTimeout(path, 100, s); // o Chromium repete as contas de até 50 ms atrás, de antes de abrir
      s.phase = 'comparando';
      s.last = Date.now();
      if (s.initiator) greet(s);
      tell();
    });
    ch.addEventListener('close', () => endSession(s, s.myDone && s.peerDone, 'canal fechado'));
    ch.addEventListener('message', (e) => {
      if (s.closed) return;
      s.last = Date.now();
      if (typeof e.data === 'string') {
        let m;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        if (!m || typeof m.t !== 'string') return;
        if (m.t === 'big') {
          // Cabeçalho de um arquivo ou JSON grande: os pedaços binários que vêm a seguir são dele.
          s.inBig = { kind: m.kind, meta: m.meta || {}, size: Math.max(0, +m.size || 0), parts: [], got: 0 };
          if (!s.inBig.size) bigDone(s);
          return;
        }
        s.chain = s.chain.then(() => onCtl(s, m)).catch((err) => broke(s, err));
      } else {
        const b = s.inBig;
        if (!b) return;
        b.parts.push(e.data);
        b.got += e.data.byteLength;
        // Uma coleção com muitas capas pode levar mais de dois minutos até a primeira faixa.
        if ((b.kind === 'track' || b.kind === 'cover') && downloading(s)) stillGoing();
        if (b.kind === 'track') {
          s.recv.bytes += e.data.byteLength;
          progress(s);
        }
        if (b.got >= b.size) bigDone(s);
      }
    });
  }
  function bigDone(s) {
    const b = s.inBig;
    s.inBig = null;
    s.chain = s.chain.then(() => onBig(s, b)).catch((err) => broke(s, err));
  }
  const broke = (s, err) => endSession(s, false, store.isFull(err) ? 'sem espaço' : String((err && err.message) || err));
  function sendCtl(s, m) {
    if (s.ch && s.ch.readyState === 'open') s.ch.send(JSON.stringify(m));
  }
  function sendBig(s, kind, meta, blob) {
    s.outQ.push({ kind, meta, blob });
    pump(s);
  }
  function drained(s) {
    return new Promise((resolve) => {
      const done = () => (s.ch.removeEventListener('bufferedamountlow', done), s.ch.removeEventListener('close', done), resolve());
      s.ch.addEventListener('bufferedamountlow', done);
      s.ch.addEventListener('close', done);
    });
  }
  async function pump(s) {
    if (s.pumping) return;
    s.pumping = true;
    try {
      while (s.outQ.length && !s.closed && s.ch.readyState === 'open') {
        const { kind, meta, blob } = s.outQ.shift();
        const size = blob ? blob.size : 0;
        sendCtl(s, { t: 'big', kind, size, meta });
        for (let off = 0; off < size; off += CHUNK) {
          if (s.ch.bufferedAmount > HIGH) await drained(s);
          if (s.closed || s.ch.readyState !== 'open') return;
          let buf;
          try {
            buf = await blob.slice(off, off + CHUNK).arrayBuffer();
          } catch {
            // O arquivo falhou no meio, e o outro lado espera por ele inteiro: encerra. Na próxima conexão, daqui
            // a pouco, este fica de fora (readable) e os outros seguem.
            const t = kind === 'track' && meta.rec;
            broken.add(t ? t.id : meta.id);
            if (t) s.result.bad = t.title;
            return endSession(s, false, 'arquivo ilegível');
          }
          if (s.closed || s.ch.readyState !== 'open') return;
          s.ch.send(buf);
          s.last = Date.now();
          if (uploading(s)) stillGoing();
          if (kind === 'track') s.sent.bytes += buf.byteLength;
        }
        if (kind === 'track') s.sent.n++, progress(s);
      }
    } finally {
      s.pumping = false;
    }
  }

  async function onCtl(s, m) {
    const pair = s.pair;
    switch (m.t) {
      case 'hello': {
        if (m.id !== pair.peer.id) return endSession(s, false, 'aparelho diferente');
        s.hello = m;
        if (!s.initiator) greet(s);
        if (typeof m.lib === 'string') pair.peerLib = m.lib;
        // Músicas que acabaram de entrar aqui, ainda por conferir: as primeiras já vão nesta conversa, e o outro fica sabendo
        // quantas faltam. Com a lista vazia, ele acharia que não há nada a trazer, e não perguntaria.
        await L.checkFirst(unchecked(pair).slice(0, 40).map((t) => t.id), 5000);
        if (s.closed) return;
        s.again = false;
        const st = await pack(await buildState(pair));
        sendBig(s, 'state', { z: st.z }, new Blob([st.bytes]));
        const meta = { lib: libHash(pair), soon: soon(pair) };
        const man = await pack(manifest(pair));
        sendBig(s, 'man', { z: man.z, ...meta }, new Blob([man.bytes]));
        return;
      }
      case 'get':
        for (const id of Array.isArray(m.ids) ? m.ids.slice(0, 20) : []) await provideTrack(s, id);
        return;
      case 'covers':
        for (const id of Array.isArray(m.ids) ? m.ids.slice(0, 100) : []) {
          const c = typeof id === 'string' && L.covers.get(id);
          if (!c || !c.thumb || broken.has(id)) {
            sendCtl(s, { t: 'nocover', id });
            continue;
          }
          sendBig(s, 'cover', { id, color: c.color || null, tn: c.thumb.size, fn: c.full ? c.full.size : 0, tt: c.thumb.type || 'image/jpeg', ft: c.full ? c.full.type || 'image/jpeg' : '' }, new Blob(c.full ? [c.thumb, c.full] : [c.thumb]));
        }
        return;
      case 'plan':
        // Quantas músicas o outro lado vai pedir: barra de progresso daqui e, se alguma estiver numa
        // pasta vinculada sem permissão nesta sessão, o pedido para a pessoa permitir.
        s.sent.total = Math.max(0, Math.floor(+m.n || 0));
        s.sent.totalBytes = Math.max(0, +m.bytes || 0);
        if (s.sent.total || m.soon) await checkPerm(s);
        s.peerPlan = true;
        s.peerSoon = !!m.soon; // ele ainda espera as que faltam conferir aqui
        settled(s);
        updateReceiving(true);
        progress(s);
        return;
      case 'nocover':
        if (s.coverReq) s.coverReq.delete(m.id);
        for (const [k, p] of [...pendArt]) if (p.v.cover === m.id) pendArt.delete(k); // não existe lá: não adianta esperar
        return next(s);
      case 'miss':
        if (s.inflight.delete(m.id)) {
          s.recv.miss++;
          if (m.why === 'perm') s.recv.perm++;
          progress(s);
        }
        return next(s);
      case 'done':
        s.peerDone = true;
        updateReceiving();
        if (m.got > pair.ack) (pair.ack = Math.min(+m.got, seq)), prune();
        return maybeEnd(s);
      case 'wait':
        return;
      case 'bye':
        return endSession(s, s.myDone && s.peerDone, 'fim');
    }
  }
  // Escutas por música no diário daqui (refeito quando o diário cresce).
  async function counts(s) {
    const diary = await R.load();
    if (!s.counts || s.countsN !== diary.length) {
      const n = new Map();
      const last = new Map();
      for (const e of diary) {
        const id = L.shown(e.id);
        n.set(id, (n.get(id) || 0) + 1);
        if (e.at > (last.get(id) || 0)) last.set(id, e.at);
      }
      s.counts = { n, last };
      s.countsN = diary.length;
    }
    return s.counts;
  }
  function askPerm(s) {
    if (s.permAsked || !S.ui.needPerm) return;
    s.permAsked = true;
    S.ui.needPerm(s.pair);
  }
  async function checkPerm(s) {
    if (s.permAsked || !L.needsPermission) return;
    const roots = new Set((await L.needsPermission().catch(() => [])).map((r) => r.id));
    if (!roots.size) return;
    // Nenhuma pedida, mas ele espera as que faltam conferir: só essas importam.
    for (const t of s.sent.total ? L.tracks.values() : unchecked(s.pair)) if (t.src === 'handle' && roots.has(t.rootId) && owned(t, s.pair)) return askPerm(s);
  }
  // Um arquivo movido, trocado ou com defeito só dá erro na hora de ler. Confere antes de anunciar: o começo e
  // o fim dele; ou ele todo, se já falhou no meio de um envio (broken).
  const broken = new Set();
  async function readable(file, id) {
    if (!broken.has(id)) {
      await file.slice(0, 1).arrayBuffer();
      return void (await file.slice(Math.max(0, file.size - 1)).arrayBuffer());
    }
    for (let i = 0; i < file.size; i += 1 << 20) await file.slice(i, i + (1 << 20)).arrayBuffer();
    broken.delete(id);
  }
  async function provideTrack(s, id) {
    const t = typeof id === 'string' && L.any(id);
    if (!t || !offered(t, s.pair)) return sendCtl(s, { t: 'miss', id, why: 'gone' });
    let file;
    try {
      file = await L.getFile(t, false);
      await readable(file, id);
    } catch (e) {
      const perm = e && e.code === 'permission';
      if (perm) askPerm(s);
      return sendCtl(s, { t: 'miss', id, why: perm ? 'perm' : 'gone' });
    }
    const n = (await counts(s)).n.get(t.id) || 0;
    const { src, rootId, from, own, old, as, plays, lastPlayed, ...rec } = t;
    rec.extra = Math.max(0, (plays || 0) - n); // plays de antes do diário (o diário vai inteiro no estado)
    rec.lastPlayed = lastPlayed || 0;
    let lyr = null;
    if (t.lyr) {
      const r = await store.get('lyrics', t.id).catch(() => null);
      lyr = r && typeof r.text === 'string' ? r.text : null;
    }
    sendBig(s, 'track', { rec, lyr, mime: file.type || '', bytes: file.size }, file);
  }

  async function onBig(s, b) {
    if (s.rt.off) return; // desconectou: o que estava na fila não entra
    if (b.kind === 'track') {
      await takeTrack(s, b.meta, b.parts, b.got).catch((e) => noRoom(s, e, 1));
      s.inflight.delete(b.meta && b.meta.rec && b.meta.rec.id);
      return next(s);
    }
    const bytes = new Uint8Array(await new Blob(b.parts).arrayBuffer());
    switch (b.kind) {
      case 'state': {
        const st = await unpack(bytes, b.meta.z);
        if (!st || st.from !== s.pair.peer.id) return endSession(s, false, 'estado inválido');
        for (const x of Array.isArray(st.likes) ? st.likes : []) if (Array.isArray(x) && x[2]) s.peerLikes.add(x[0]);
        s.files = cleanFiles(st.files);
        await mergeState(s.pair, st);
        s.state = true;
        savePairs();
        return plan(s);
      }
      case 'man':
        s.man = await unpack(bytes, b.meta.z);
        if (!Array.isArray(s.man)) s.man = [];
        s.soon = cleanSoon(b.meta.soon);
        if (s.hello && typeof b.meta.lib === 'string') s.hello.lib = s.pair.peerLib = b.meta.lib; // mudou desde o hello: esta lista já é a nova
        return plan(s);
      case 'cover':
        await takeCover(b.meta, bytes).catch((e) => (noRoom(s, e, 0), (s.wantCovers = [])));
        if (s.coverReq) s.coverReq.delete(b.meta.id);
        return next(s);
    }
  }

  // O aparelho encheu no meio (o navegador não diz antes quanto cabe): as músicas que faltam não são pedidas,
  // nem agora nem nas próximas conexões, até a pessoa tocar em "Sincronizar agora" ou abrir a Trilha de novo.
  // Sem isto, a mesma música era baixada e perdida a cada tentativa. As que já estão a caminho ainda podem
  // caber. n: quantas acabaram de ficar de fora. Outro erro segue adiante.
  function noRoom(s, e, n) {
    if (!store.isFull(e)) throw e;
    s.rt.packed = true;
    s.result.full = (s.result.full || 0) + n + s.want.length;
    s.want = [];
  }
  // O que pedir: pela regra deste aparelho (tudo, curtidas e playlists, nada), sem o que já tem
  // (pelo id ou pelo arquivo) e sem o que a pessoa apagou daqui.
  function wanted(s, rule) {
    const inPl = new Set();
    for (const p of L.playlists.values()) for (const id of p.ids) inPl.add(id);
    const keys = byKey();
    // Um arquivo daqui ainda por conferir, do mesmo tamanho, pode ser este mesmo: decide-se depois, sem baixar outra vez.
    const late = new Set();
    for (const m of [L.tracks, L.spare]) for (const t of m.values()) if (t.late) late.add(t.size);
    let waits = 0;
    const fav = [];
    const rest = [];
    // A pessoa apagou daqui esta música, com este id ou com outro que ela já teve.
    const more = new Map(s.files.map((x) => [x[0], [...x[3], ...x[4]]]));
    const dropped = (id) => [id, ...(more.get(id) || [])].some((x) => excl.has(x) || excl.has(L.was.get(x)));
    for (const x of s.man) {
      if (!Array.isArray(x) || !okId(x[0])) continue;
      const [id, key, size, cover] = x;
      // O mesmo nome e tamanho também podem pertencer à versão que está sendo substituída.
      const target = localId(id, key, s.pair);
      const old = stale(s.pair, id, key);
      if (!old && (L.any(target) || (!s.up.has(id) && (L.find(target) || keys.get(key))))) continue;
      if (dropped(id) || (target !== id && dropped(target))) continue;
      if (!old && late.has(+size)) {
        waits++;
        continue;
      }
      const item = { id, size: +size || 0, cover: typeof cover === 'string' ? cover : null, key };
      (old || s.peerLikes.has(id) || inPl.has(target) ? fav : rest).push(item);
    }
    if (s.result) s.result.waits = waits;
    const all = { n: fav.length + rest.length, bytes: [...fav, ...rest].reduce((a, x) => a + x.size, 0) };
    const favs = { n: fav.length, bytes: fav.reduce((a, x) => a + x.size, 0) };
    const list = rule === 'tudo' ? fav.concat(rest) : rule === 'curtidas' ? fav : [];
    return { list, all, favs };
  }
  async function plan(s) {
    if (s.planned || !s.state || !s.man) return;
    s.planned = true;
    const pair = s.pair;
    s.up = settle(pair, s.man, s.files);
    let rule = pair.rule;
    const free = await store.free(); // null: o navegador não diz (noRoom cuida da falta de espaço)
    if (s.closed) return;
    if (!rule) {
      const w = wanted(s, 'nada');
      const { n, bytes, fn, fb } = s.soon;
      const all = { n: w.all.n + n, bytes: w.all.bytes + bytes };
      if (all.n && S.ui.ask) {
        s.asking = true;
        tell();
        try {
          rule = await S.ui.ask(pair, { all, favs: { n: w.favs.n + fn, bytes: w.favs.bytes + fb }, soon: n, free, from: pair.peer.name });
        } finally {
          s.asking = false;
          s.last = Date.now();
        }
      } else if (all.n || !s.result.waits) rule = 'tudo';
      // Senão, tudo o que há lá espera a conferência das daqui (wanted) e pode já estar aqui: pergunta depois dela, se faltar algo.
      if (rule) {
        pair.rule = RULES.includes(rule) ? rule : 'nada';
        savePairs();
      }
      tell();
      if (s.closed) return;
    }
    if (s.soon.n && pair.rule !== 'nada') s.result.soon = s.soon.n;
    const w = wanted(s, pair.rule);
    let list = w.list;
    // No 4G as músicas esperam. Mas se os dois se acharam pelo roteador ou pelo cabo do próprio celular, nada
    // passa pela operadora (near).
    if (list.length && cellular()) {
      for (let i = 0; i < 20 && !s.net.via && !s.closed; i++) await u.sleep(100);
      if (s.closed) return;
      if (!s.net.near) {
        s.result.cellular = true;
        list = [];
      }
    }
    if (pair.manual) s.rt.packed = false; // a pessoa pediu: pode ter liberado espaço
    if (list.length && s.rt.packed) {
      s.result.full = list.length;
      list = [];
    }
    if (free != null) {
      // Deixa uma folga de 5%: o navegador para de gravar perto do limite.
      let room = free * 0.95;
      const fit = [];
      for (const x of list) if (x.size <= room) (room -= x.size), fit.push(x);
      if (fit.length < list.length) s.result.full = list.length - fit.length;
      list = fit;
    }
    s.want = list;
    s.recv.total = list.length;
    s.recv.totalBytes = list.reduce((a, x) => a + x.size, 0);
    sendCtl(s, { t: 'plan', n: s.recv.total, bytes: s.recv.totalBytes, ...(s.result.soon ? { soon: 1 } : {}) });
    // As capas vêm antes das músicas: até lá, ninguém as usa, e a limpeza não pode levar.
    for (const x of list) if (x.cover) s.held.add(x.cover);
    for (const p of pendArt.values()) if (p.v.cover) s.held.add(p.v.cover);
    L.held.add(s.held);
    const needCovers = new Set([...s.held].filter((c) => !L.covers.has(c)));
    const n0 = needCovers.size;
    for (const x of s.man) {
      const t = Array.isArray(x) && L.find(x[0]);
      if (t && t.cover && t.cover === x[3] && !L.covers.has(t.cover)) needCovers.add(t.cover);
    }
    s.fix = needCovers.size - n0;
    s.wantCovers = [...needCovers];
    if (list.length) {
      s.phase = 'recebendo';
      // Se o sistema encerrar a página, na próxima abertura o par compara de novo o que falta.
      // Não use wantMore aqui: o pedido pertence a este plano, não ao seguinte.
      pair.more = true;
      s.rt.tried = '';
      savePairs();
      updateReceiving(true);
      try {
        // Uma decisão do navegador sobre armazenamento não deve segurar a primeira música.
        navigator.storage?.persist?.().catch(() => {});
      } catch {}
    }
    s.myPlan = true;
    settled(s);
    progress(s);
    next(s);
  }
  function next(s) {
    if (s.closed || !s.planned) return;
    if (s.coverReq && s.coverReq.size) return;
    if (s.coverReq) {
      s.coverReq = null;
      flushPendArt();
      if (s.fix && !s.wantCovers.length) (s.fix = 0), L.changed(); // as telas mostram as capas que faltavam
    }
    // Fora da tela, o Android pode demorar a gravar no IndexedDB. Evita acumular
    // três áudios inteiros ou dezenas de capas na memória enquanto espera pelo disco.
    const light = u.ANDROID && document.hidden;
    if (s.wantCovers.length) {
      const ids = s.wantCovers.splice(0, light ? 4 : 40);
      s.coverReq = new Set(ids);
      return sendCtl(s, { t: 'covers', ids });
    }
    if (s.inflight.size) return;
    if (s.want.length) {
      const ids = s.want.splice(0, light ? 1 : BATCH).map((x) => x.id);
      for (const id of ids) s.inflight.add(id);
      return sendCtl(s, { t: 'get', ids });
    }
    if (!s.myDone) {
      s.myDone = true;
      updateReceiving();
      if (s.recv.n) L.changed();
      sendCtl(s, { t: 'done', got: s.pair.got });
      progress(s);
      maybeEnd(s);
    }
  }
  async function flushPendArt() {
    const fx = newFx();
    for (const [k, p] of [...pendArt]) {
      if (!L.covers.has(p.v.cover)) continue;
      pendArt.delete(k);
      if (!beats(p.v, L.art[p.kind].get(p.key))) continue;
      await quiet(() => L.setArt(p.kind, p.key, p.v));
    }
    return fx;
  }
  async function takeCover(meta, bytes) {
    if (!meta || typeof meta.id !== 'string' || !/^c[0-9a-z]+$/.test(meta.id) || L.covers.has(meta.id)) return;
    const tn = Math.min(bytes.length, Math.max(0, +meta.tn || 0));
    const fn = Math.min(bytes.length - tn, Math.max(0, +meta.fn || 0));
    if (!tn) return;
    const imgType = (x) => (/^image\/(jpeg|png|webp)$/.test(x) ? x : 'image/jpeg');
    const rec = {
      id: meta.id,
      thumb: new Blob([bytes.slice(0, tn)], { type: imgType(meta.tt) }),
      full: fn ? new Blob([bytes.slice(tn, tn + fn)], { type: imgType(meta.ft) }) : null,
      color: Array.isArray(meta.color) && meta.color.length === 3 && meta.color.every((x) => Number.isFinite(x)) ? meta.color.map((x) => Math.max(0, Math.min(255, Math.round(x)))) : null,
    };
    await store.put('covers', rec);
    L.covers.set(rec.id, rec);
  }
  // Grava a música recebida como cópia deste aparelho (sem reimportar): áudio, letra e os dados.
  const STR = ['path', 'name', 'title', 'albumArtist', 'album', 'genre', 'codec'];
  const NUM = ['size', 'mtime', 'added', 'year', 'track', 'trackTotal', 'disc', 'discTotal', 'duration', 'sampleRate', 'bits', 'channels', 'bitrate', 'liked', 'likedAt', 'lastPlayed'];
  let rebuiltAt = 0;
  // O arquivo desta cópia foi trocado ou corrigido lá (2.8.3): entra no lugar, com a mesma curtida, contagem e lugar nas
  // playlists. O áudio, a ficha e a letra vão juntos: se não couberem, fica a versão de antes, inteira.
  async function swap(s, old, t, blob, lyr, lyrWeb) {
    const ficha = {
      valid: () => L.any(t.id) === old,
      prepare() {
        for (const k of ['added', 'plays', 'lastPlayed', 'liked', 'likedAt', 'solo', 'as']) if (k in old) t[k] = old[k]; else delete t[k];
        return t;
      },
    };
    await L.fileLyrics(t, lyr.trim() ? lyr : '', old, ficha); // continua a que a pessoa escolheu ou tirou aqui
    const web = L.cleanLyrWeb(lyrWeb);
    if (!(t.lyrWeb && ['mine', 'off', 'own'].includes(t.lyrWeb.k)) && web && (web.k === 'none' || (t.lyr > 0) === ['auto', 'mine', 'own'].includes(web.k))) t.lyrWeb = web;
    t.artists = L.creditsOf(t.artists, t.title);
    if ((await store.put('media', { id: t.id, blob }, false, ficha)) === false || !ficha.valid()) return;
    ficha.prepare(); // o que mudou enquanto gravava, inclusive uma descurtida
    (L.spare.has(t.id) ? L.spare : L.tracks).set(t.id, t);
    L.saveTrack(t);
    s.recv.n++;
    if (Date.now() - rebuiltAt > 2500) (rebuiltAt = Date.now()), L.changed();
    progress(s);
  }
  async function takeTrack(s, meta, parts, size) {
    const r = meta && meta.rec;
    if (!r || !okId(r.id)) return;
    const old = stale(s.pair, r.id, tkey(r));
    const id = old ? old.id : localId(r.id, tkey(r), s.pair);
    if (!old && L.any(id)) return;
    if (size !== +meta.bytes) return void s.recv.miss++; // chegou incompleta
    const t = { id };
    if (id !== r.id) t.as = r.id;
    if (/^[a-f0-9]{64}$/.test(r.signature)) t.signature = r.signature;
    for (const k of STR) t[k] = text(r[k], 1000);
    for (const k of NUM) t[k] = Number.isFinite(+r[k]) ? +r[k] : 0;
    t.artists = Array.isArray(r.artists) ? r.artists.filter((a) => typeof a === 'string' && a).slice(0, 30).map((a) => a.slice(0, 300)) : [];
    t.compilation = !!r.compilation;
    t.lossless = !!r.lossless;
    if (r.solo) t.solo = 1;
    if (Number.isFinite(r.rgTrack)) t.rgTrack = r.rgTrack;
    if (Number.isFinite(r.rgAlbum)) t.rgAlbum = r.rgAlbum;
    t.cover = typeof r.cover === 'string' && /^c[0-9a-z]+$/.test(r.cover) ? r.cover : null;
    t.lyr = 0;
    t.title = t.title || 'Sem título';
    t.src = 'blob';
    t.from = s.pair.id;
    const mime = typeof meta.mime === 'string' && /^(audio|video)\/[\w.+-]+$/.test(meta.mime) ? meta.mime : '';
    if (old) return swap(s, old, t, new Blob(parts, mime ? { type: mime } : {}), typeof meta.lyr === 'string' ? meta.lyr.slice(0, 500000) : '', r.lyrWeb);
    await store.put('media', { id: t.id, blob: new Blob(parts, mime ? { type: mime } : {}) });
    try {
      if (typeof meta.lyr === 'string' && meta.lyr.trim()) {
        const lyr = meta.lyr.slice(0, 500000);
        await store.put('lyrics', { id: t.id, text: lyr });
        t.lyr = L.parseLRC(lyr) ? 2 : 1;
      }
      // O que a busca de letras (letras.js) já sabe da música vem junto: aqui ela não é procurada de novo.
      const web = L.cleanLyrWeb(r.lyrWeb);
      if (web && (web.k === 'none' || (t.lyr > 0) === ['auto', 'mine', 'own'].includes(web.k))) t.lyrWeb = web;
      // Plays: os de antes do diário (extra) + as escutas desta música no diário daqui, que já é a
      // junção dos dois aparelhos. Se ela já está aqui em outro arquivo do par, os de antes já estão com ele (library.js, pass).
      const c = await counts(s);
      t.plays = (L.find(t.id) ? 0 : Math.max(0, Math.round(+r.extra || 0))) + (c.n.get(t.id) || 0);
      t.lastPlayed = Math.max(t.lastPlayed, c.last.get(t.id) || 0);
      t.artists = L.creditsOf(t.artists, t.title);
      await store.put('tracks', t);
    } catch (e) {
      for (const st of ['media', 'lyrics']) await store.del(st, t.id).catch(() => {}); // o áudio sem a música só ocuparia espaço
      throw e;
    }
    const first = !S.gotAny && [...L.tracks.values()].some((x) => x.src === 'demo');
    L.tracks.set(t.id, t);
    L.stays(t.id);
    s.recv.n++;
    S.gotAny = true;
    if (first) await L.removeDemo();
    if (Date.now() - rebuiltAt > 2500) (rebuiltAt = Date.now()), L.changed();
    progress(s);
  }
  function progress(s) {
    // A gravação e o pedido do lote seguinte não dependem do desenho do progresso.
    if (window.document?.hidden) return;
    if (S.ui.progress) S.ui.progress(s.pair, view(s));
    tell();
  }
  const view = (s) =>
    s && {
      phase: s.phase,
      asking: s.asking,
      recv: { ...s.recv },
      sent: { ...s.sent },
      myDone: s.myDone,
      result: { ...s.result },
    };
  function maybeEnd(s) {
    if (!s.myDone || !s.peerDone || s.closed) return;
    sendCtl(s, { t: 'bye' });
    setTimeout(() => endSession(s, true, 'fim'), 300);
  }
  function endSession(s, ok, why) {
    if (s.closed) return;
    s.closed = true;
    clearInterval(s.timer);
    s.inBig = null; // só os arquivos inteiros já na fila de gravação ainda servem
    s.outQ.length = 0;
    L.held.delete(s.held);
    try {
      if (s.ch) s.ch.close();
    } catch {}
    try {
      s.pc.close();
    } catch {}
    const rt = s.rt;
    if (rt.session === s) rt.session = null;
    rt.ended.add(s.sid);
    if (rt.ended.size > 20) rt.ended.delete(rt.ended.values().next().value);
    const pair = s.pair;
    const complete = ok && s.myDone && !s.result.cellular && !s.result.full && !s.result.waits && !s.recv.perm && s.recv.miss === 0;
    pair.manual = false; // "Sincronizar agora" vale para uma tentativa
    // "Parar" (aqui ou no outro aparelho), convite trocado e par desfeito não são falhas: não fazem
    // esperar antes de tentar de novo.
    const calm = ['parado', 'pausado lá', 'trocada', 'fechado'].includes(why);
    // Caiu no meio: dá tempo às tentativas de reconexão, sem deixar o serviço ligado indefinidamente. Trocada também conta: o
    // outro percebeu a queda antes e já mandou uma oferta nova. Fora da tela, o Android não deixa ligar o serviço de novo.
    const midway = (s.recv.total && !s.myDone && !s.result.full) || (s.sent.total && !s.peerDone);
    if (ok ? moreSoon(s) : midway && (!calm || why === 'trocada')) startGrace(rt, ok ? NEXT : LULL);
    else if (ok ? !s.result.cellular : calm && why !== 'trocada') finishGrace(rt); // no 4G, as músicas esperam o Wi-Fi voltar
    updateReceiving();
    if (!(ok && s.myDone) && !calm) rt.lastFail = { at: Date.now(), why, net: s.net.opened ? null : netSummary(s) };
    if (ok && s.myDone) {
      renew(rt);
      pair.synced = Date.now();
      pair.need = !!pair.retryListens || !!s.again;
      pair.bare = bare(pair);
      pair.peerNeed = false;
      if (complete && s.hello) {
        pair.syncedLib = s.hello.lib;
        if (!s.stale) pair.more = false;
      } else if (s.recv.perm || s.result.full || s.result.cellular) pair.more = true;
      // Faltou espaço aqui, ou o arquivo não existe mais lá: tentar de novo já não muda nada (wants).
      rt.tried = !complete && s.hello && !s.recv.perm && !s.result.cellular && !s.stale ? s.hello.lib : '';
      pair.stats = { at: Date.now(), got: s.recv.n, sent: s.sent.n, bytes: s.recv.bytes, perm: s.recv.perm, gone: s.recv.miss - s.recv.perm, full: s.result.full || 0, cellular: !!s.result.cellular };
    } else if (!calm) later(rt, s);
    // Não abriu: falta a permissão de rede local? O outro aparelho fica sabendo disso, de como terminou aqui
    // e de que esta tentativa acabou.
    if (!calm && !s.net.opened && !asleep) V.rede.check().then(() => live.get(pair.id) === rt && hi(rt, true, false, false, s.sid));
    if (s.recv.n) L.changed();
    savePairs();
    schedule(pair, 3000); // o recado com a confirmação e a biblioteca nova
    tell();
    if (s.stale && ok && s.myDone) setTimeout(() => live.get(pair.id) === rt && maybeSession(rt, false), 1000); // o pedido que chegou no meio
    if (!S.ui.done) return;
    const res = { ok: !!(ok && s.myDone), why, recv: { ...s.recv }, sent: { ...s.sent }, result: { ...s.result, mine: unchecked(pair).filter((t) => L.isLate(t.id)).length }, net: s.net.opened ? null : netSummary(s) };
    if (why !== 'canal fechado' || res.ok) return S.ui.done(pair, res);
    // Conexão fechada no meio: se foi o "Parar" do outro aparelho, o aviso dele (pelo relay) chega
    // logo depois, e a tela diz que pausou lá em vez de "parou em…".
    const at = Date.now();
    setTimeout(() => live.has(pair.id) && S.ui.done(pair, (rt.heldAt || 0) >= at - 2000 ? { ...res, why: 'pausado lá' } : res), 2000);
  }

  // A tela só fica acesa à vista. Fora dela, quem segura o app do Android vivo é o serviço dele (ponte 2.2), nos dois
  // sentidos: o celular que manda as músicas também para sem ele (2.8.7). Um serviço só, para todos os pares. O prazo dele é de
  // dois minutos, e só o início, a volta, os dados que passam e a espera por uma reconexão o renovam.
  const LULL = 10 * 60 * 1000; // a conexão caiu no meio: por quanto tempo o app continua tentando fora da tela
  const NEXT = 3 * 60 * 1000; // a conversa acabou bem, e outra vem em seguida (moreSoon)
  let wake = null, requesting = false, signaled = false, lastSignal = 0;
  // Já fora da tela, vale também enquanto os dois se acham e comparam as listas: trocar de app logo depois de abrir não
  // pode parar o que ainda nem começou. À vista não, para o aviso não piscar a cada comparação sem músicas.
  const meeting = (s) => !!s && document.hidden && !s.closed && !(s.myDone && s.peerDone);
  // Um dos dois ainda confere músicas novas (late, 2.8.6): elas vêm em seguida, em outra conversa.
  const moreSoon = (s) => !!s && !!(s.result.soon || s.peerSoon);
  const stillGoing = () => V.nativo?.receiving && Date.now() - lastSignal >= 20000 && updateReceiving(true);
  function startGrace(rt, ms) {
    clearTimeout(rt.grace);
    const until = Date.now() + ms;
    const beat = () => {
      if (Date.now() >= until) return finishGrace(rt);
      rt.grace = setTimeout(beat, 60000);
      updateReceiving(true);
    };
    rt.grace = setTimeout(beat, 60000);
  }
  function finishGrace(rt) {
    if (!rt.grace) return;
    clearTimeout(rt.grace);
    rt.grace = 0;
    updateReceiving();
  }
  // A conexão voltou: a espera acaba quando já se sabe que há músicas para passar, ou que não falta nenhuma. Antes disso, o
  // plano de um dos dois pode ainda não ter chegado, e soltar o serviço por um instante seria soltá-lo de vez.
  const settled = (s) => (downloading(s) || uploading(s) || (s.myPlan && s.peerPlan && !s.result.cellular)) && finishGrace(s.rt);
  async function updateReceiving(renewSignal = false) {
    const all = [...live.values()];
    const now = all.map((rt) => rt.session).find((s) => downloading(s) || uploading(s));
    const keep = !!now || all.some((rt) => meeting(rt.session) || (signaled && (rt.grace || (moreSoon(rt.session) && !rt.session.closed))));
    if (V.nativo?.receiving && (keep !== signaled || (keep && renewSignal))) {
      const down = downloading(now);
      const part = now && (down ? now.recv : now.sent);
      try {
        V.nativo.receiving(keep, part && { envia: !down, n: part.n, total: part.total });
        signaled = keep;
        lastSignal = Date.now();
      } catch {}
    }
    // Um celular que manda também não pode apagar a tela no meio. O computador só a segura quando recebe, como antes.
    const lit = () => document.visibilityState === 'visible' && [...live.values()].some((rt) => downloading(rt.session) || (u.kind() !== 'computador' && uploading(rt.session)));
    if (lit() && navigator.wakeLock && !wake && !requesting) {
      requesting = true;
      try {
        const w = await navigator.wakeLock.request('screen');
        if (!lit()) return void w.release().catch(() => {});
        wake = w;
        w.addEventListener('release', () => { if (wake === w) wake = null; });
      } catch {} finally {
        requesting = false;
      }
    } else if (wake && !lit()) {
      const w = wake;
      wake = null;
      w.release().catch(() => {});
    }
  }

  /* ---------- API ---------- */
  let starting = null;
  S.start = function start() {
    if (!S.available) return Promise.resolve();
    if (!starting)
      starting = (async () => {
        let me = await store.kv('sync:me', null);
        if (!me || typeof me.id !== 'string') {
          me = { id: hex(random(8)), name: deviceName() };
          await store.setKv('sync:me', me);
        } else if (u.ANDROID && me.name === 'Computador Linux') {
          // Até a 2.0.1, um tablet no modo computador do Chrome ganhava este nome. O certo vai no próximo recado.
          me = { ...me, name: deviceName() };
          await store.setKv('sync:me', me);
        }
        S.me = me;
        S.pairs = (await store.kv('sync:pares', [])).map(cleanPair).filter(Boolean);
        seq = +(await store.kv('sync:seq', 0)) || 0;
        log = (await store.range('kv', 'sync:o:', 'sync:o:\uffff').catch(() => []))
          .map((r) => r && r.v)
          .filter((e) => e && e.seq > 0 && e.op)
          .sort((a, b) => a.seq - b.seq);
        if (log.length) seq = Math.max(seq, log[log.length - 1].seq);
        // Um par de antes da 2.0.1 não dizia se faltava algo: na dúvida, falta.
        for (const p of S.pairs) if (p.hole == null) p.hole = log.length && log[0].seq > p.ack + 1 ? log[0].seq - 1 : 0;
        excl = new Set(await store.kv('sync:excl', []));
        pd = (await store.kv('sync:pd', {})) || {};
        zera = +(await store.kv('sync:zera', 0)) || 0;
        const g = await store.kv('sync:antigos', {});
        gone = g && typeof g === 'object' && !Array.isArray(g) ? g : {};
        eqs = new Map(V.eq ? cleanEq(await store.kv('sync:eq', [])) : []);
        S.ready = true;
        catchUpEq();
        // Capas que faltam e o outro ainda não disse que não tem: compara tudo na próxima conexão.
        for (const p of S.pairs) if (bare(p) > p.bare) p.need = true;
        if (!S.pairs.some(wants)) L.sweepCovers(); // nada para receber: capa sem música é sobra
        for (const p of S.pairs) await connect(p);
        if (S.pairs.length) V.rede.check();
        let away = false;
        addEventListener('pagehide', () => {
          away = true;
          for (const rt of live.values()) {
            if (dirty(rt)) publishBox(rt).catch(() => {});
            if (rt.relays) sendLive(rt, { t: 'bye' }).catch(() => {});
          }
        });
        const reconnect = () => {
          if (away) return;
          updateReceiving(true);
          for (const rt of live.values()) {
            const s = rt.session;
            if (s && !document.hidden) {
              allowResume(s);
              progress(s);
            }
            rt.pool.wake();
            if (rt.relays) hi(rt, false, renew(rt));
          }
        };
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') return reconnect();
          updateReceiving();
          for (const rt of live.values()) {
            if (dirty(rt)) publishBox(rt).catch(() => {});
            if (!away) hi(rt, true); // o outro fica sabendo que a Trilha saiu da tela (on)
          }
        });
        addEventListener('pageshow', () => {
          if (!away) return;
          away = false;
          reconnect();
        });
        document.addEventListener('resume', reconnect);
        addEventListener('online', reconnect);
        // Do 4G de volta para o Wi-Fi, o celular nunca ficou sem internet, e nenhum "online" chega. O evento também vem quando
        // só a velocidade muda.
        let net = netType();
        navigator.connection?.addEventListener?.('change', () => {
          if (netType() === net) return;
          net = netType();
          if (net && net !== 'none' && !cellular()) reconnect();
        });
        // Trocar de app não é sair. Mesmo em segundo plano o outro precisa saber que estamos aqui.
        setInterval(() => {
          if (!away) for (const rt of live.values()) hi(rt);
        }, 120000);
        V.on('library', offer);
        tell();
      })();
    return starting;
  };
  // Como está cada par, para as telas.
  S.list = () =>
    S.pairs.map((p) => {
      const rt = live.get(p.id);
      return {
        id: p.id,
        name: p.peer.name,
        rule: p.rule,
        online: !!rt && Date.now() - rt.online < ONLINE,
        relays: rt ? rt.relays : 0,
        seen: p.seen,
        synced: p.synced,
        sent: p.sent || 0,
        pending: pending(p),
        need: p.need,
        stats: p.stats,
        session: rt && rt.session ? view(rt.session) : null,
        paused: !!(rt && rt.paused), // "Parar" aqui
        held: !!rt && Date.now() - (rt.heldAt || 0) < HOLD, // "Parar" lá
        fail: rt && rt.lastFail && rt.lastFail.at > p.synced ? { ...rt.lastFail } : null,
        // Do último "estou aqui" do outro: sistema, permissão de rede local e como a última falha acabou lá.
        os: (rt && rt.peerOs) || '',
        lan: (rt && rt.peerLan) || '',
        last: (rt && rt.peerLast) || null,
        show: rt && rt.peerShow !== undefined ? rt.peerShow : null,
        front: rt && rt.peerOn !== undefined ? rt.peerOn : null, // a Trilha de lá está à vista (on)
        fails: rt ? rt.fails : 0,
        via: p.via,
      };
    });
  // Recebendo músicas agora (as telas se redesenham com calma, como numa importação).
  Object.defineProperty(S, 'receiving', {
    get: () => [...live.values()].some((rt) => downloading(rt.session)),
  });
  // fresh: larga uma tentativa que ainda não abriu e começa outra. A permissão que faltava chegou no
  // meio: o navegador já fechou o caminho daquela, e ela só terminaria em falha.
  // clean: esquece a falha de antes (o que a causou já foi resolvido).
  S.syncNow = (id, fresh, clean) => {
    const pair = S.pairs.find((p) => p.id === id);
    const rt = pair && live.get(id);
    if (!rt) return false;
    if (fresh && rt.session && !rt.session.net.opened) endSession(rt.session, false, 'trocada');
    else fresh = false;
    rt.paused = false;
    rt.heldAt = 0;
    if (clean) rt.lastFail = null;
    renew(rt);
    pair.manual = true;
    publishBox(rt).catch(() => {});
    hi(rt, false, true, fresh);
    maybeSession(rt, false);
    tell();
    return true;
  };
  // "Parar": encerra a conexão direta e não tenta de novo nesta sessão do app (o outro lado também
  // espera). Curtidas, playlists e escutas continuam indo pelos recados.
  S.stop = (id) => {
    const rt = live.get(id);
    if (!rt) return;
    rt.paused = true;
    finishGrace(rt);
    clearTimeout(rt.again);
    rt.pair.manual = false;
    if (rt.session) endSession(rt.session, false, 'parado');
    sendLive(rt, { t: 'hold' }).catch(() => {});
    tell();
  };
  // A pessoa pediu agora algo que precisa da conexão direta ("Receber de novo", outra escolha em
  // "Trazer músicas de lá"): tenta já, mesmo logo depois de uma falha, aqui e no outro aparelho (go).
  function nudge(rt) {
    rt.packed = false; // pode ter liberado espaço
    renew(rt);
    hi(rt, false, true);
    maybeSession(rt, false);
  }
  S.setRule = (id, rule) => {
    const pair = S.pairs.find((p) => p.id === id);
    if (!pair || !RULES.includes(rule)) return;
    pair.rule = rule;
    if (rule !== 'nada') wantMore(pair);
    savePairs();
    tell();
    const rt = live.get(id);
    if (rt && rule !== 'nada') nudge(rt);
    else if (rt) maybeSession(rt, false);
  };
  // Esquece o par (e avisa o outro lado, se ele estiver por perto). As músicas recebidas ficam.
  async function unpair(id, silent) {
    const rt = live.get(id);
    if (rt) {
      detach(rt);
      // Ninguém espera a despedida: sem internet, ela leva 5 s para desistir, e a tela e o banco já têm que ter
      // esquecido o par.
      (silent ? Promise.resolve() : sendLive(rt, { t: 'bye', unpair: 1 }).catch(() => {})).then(() => rt.pool.close());
    }
    const p = S.pairs.find((x) => x.id === id);
    if (p) {
      gone[id] = p.peer.id;
      const ks = Object.keys(gone);
      for (const k of ks.slice(0, Math.max(0, ks.length - 20))) delete gone[k]; // os 20 mais recentes
      await store.setKv('sync:antigos', gone).catch(() => {});
    }
    S.pairs = S.pairs.filter((p) => p.id !== id);
    await store.setKv('sync:pares', S.pairs).catch(() => {});
    if (!S.pairs.length) {
      await store.delRange('kv', 'sync:o:', 'sync:o:\uffff').catch(() => {});
      await store.del('kv', 'sync:eq').catch(() => {});
      log = [];
      eqs = new Map();
    } else prune();
    tell();
  }
  S.unpair = (id) => unpair(id, false);
  // "Limpar biblioteca" (clearAll, em library.js): desconecta todos e apaga o estado da sincronização. Só termina
  // quando o que já estava sendo gravado acabou: uma música que chegasse depois voltaria para a biblioteca limpa.
  S.reset = async () => {
    const busy = [];
    for (const rt of live.values()) busy.push(rt.chain, rt.session && rt.session.chain);
    await Promise.all(S.pairs.map((p) => unpair(p.id, false))); // juntos: todos param de receber já
    excl = new Set();
    pd = {};
    zera = 0;
    gone = {};
    for (const k of ['sync:excl', 'sync:pd', 'sync:zera', 'sync:antigos']) await store.del('kv', k).catch(() => {});
    tell();
    await Promise.race([Promise.allSettled(busy), u.sleep(5000)]); // o limite é para uma pergunta aberta (plan) não prender
  };
  // A permissão de rede local mudou aqui: conta ao outro, que pode estar explicando a falta dela.
  V.on('rede', () => {
    for (const rt of live.values()) hi(rt, true);
    tell();
  });
  S.invite = invite;
  S.join = join;
  S.excluded = () => excl.size;
  S.forgetExcluded = () => {
    excl = new Set();
    saveExcl();
    for (const p of S.pairs) wantMore(p);
    savePairs();
    tell();
    for (const rt of live.values()) nudge(rt); // com o outro aberto, já busca
  };
  // Só para os testes (tests/sync.test.mjs).
  S._t = {
    soon, cleanSoon, seal, open, pack, unpack, pairKeys, tkey, mapId, libHash, manifest, buildState, mergeState, applyOps, newFx, finish, makeBox, onBox, cleanPair, candKind, noteCands, netSummary, around, b64url, unb64url, takeTrack, takeCover, flushPendArt, wanted, settle, cleanFiles,
    get log() {
      return log;
    },
    get seq() {
      return seq;
    },
    set ready(v) {
      S.ready = v;
    },
    setPairs(list) {
      S.pairs = list;
    },
    setMe(me) {
      S.me = me;
    },
    get zera() {
      return zera;
    },
    get pd() {
      return pd;
    },
    get excl() {
      return excl;
    },
    get eqs() {
      return eqs;
    },
    shareEq,
    reset() {
      seq = 0;
      log = [];
      eqs = new Map();
      excl = new Set();
      pd = {};
      zera = 0;
      gone = {};
      pendArt.clear();
    },
    addPair: (p) => addPair(p),
    unpair: (id) => unpair(id, true),
  };
  V.sync = S;
})();
