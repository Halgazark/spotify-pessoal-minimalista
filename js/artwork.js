/* Trilha · artwork.js
 * Fotos de artistas e capas de álbuns pela internet. Opcional: fica desligado até a pessoa ligar
 * (aviso na tela Artistas ou Ajustes → Fotos e rótulos de CD) ou pedir uma busca no menu de um artista ou
 * álbum ("Trocar foto…", "Trocar capa…").
 *
 * Fonte: a API pública do Deezer, sem conta nem chave. Saem do aparelho só os nomes usados na busca
 * (artista, álbum, título de música). O app guarda a escolha com o endereço da imagem (L.setArt, em
 * library.js) e logo baixa a imagem e guarda uma cópia no aparelho (L.keepArt), para ela aparecer
 * mesmo sem internet. Até a cópia ficar pronta, a tela mostra pelo endereço; sem internet, volta para
 * a capa dos arquivos. Guardar as imagens foi pedido do dono do app (é um app pessoal); a FAQ de
 * desenvolvedores do Deezer diz que elas não podem ser guardadas. Por isso a edição dos amigos
 * (V.amigos) só mostra pelo endereço e não guarda cópia nenhuma (keeps). Veja docs/ARQUITETURA.md.
 *
 * Como os pedidos à API saem: ela responde em JSONP (um <script> que chama uma função com os dados).
 * Para que esse script de fora nunca rode dentro do app, com acesso à biblioteca, ele roda num iframe
 * isolado: sandbox sem allow-same-origin, ou seja, outra origem, sem o IndexedDB e sem o DOM do app.
 * O iframe devolve só os dados, por postMessage, e o app confere cada campo que usa; endereço de
 * imagem só entra se for do Deezer (L.webOk).
 *
 * Busca automática: para cada artista sem foto, confere no Deezer uma música ou um álbum dele (o
 * artista do resultado tem de ter o mesmo nome; numa participação, vale a lista de créditos da
 * música). Só sem nenhuma confirmação aceita o nome sozinho, e só se houver um único artista com
 * aquele nome e ele tiver pelo menos 4 letras. Álbum sem capa nos arquivos: título e artista iguais; com
 * vários álbuns de título parecido, vale o que tem uma música da pessoa.
 * O que não achou fica marcado e é tentado de novo depois de 30 dias (ou em "Procurar de novo").
 *
 * Cópias no aparelho: a imagem é baixada com fetch (o servidor de imagens do Deezer precisa permitir,
 * por CORS), conferida pelos primeiros bytes (JPEG, PNG ou WebP, até 8 MB) e guardada pelo mesmo
 * caminho das capas dos arquivos (L.coverFromBytes). Álbum: a imagem de 1000 px; artista: a de 500 px.
 * O que não deu para baixar é tentado de novo ao abrir o app, quando a internet volta e em "Procurar
 * de novo"; três falhas seguidas pausam as cópias até uma dessas ocasiões.
 *
 * Dentro do artefato do Claude, o navegador bloqueia scripts e imagens de fora: `available` fica
 * false, a busca some da interface e sobra a troca por uma imagem do aparelho.
 */
(() => {
  const V = window.V;
  const { u } = V;
  const L = V.lib;

  const API = 'https://api.deezer.com/';
  const GAP = 250; // ms entre pedidos: 4 por segundo (o Deezer não publica um limite; bibliotecas da comunidade citam 50 a cada 5 s)
  const WAIT = 10000; // tempo máximo de um pedido
  const PAUSE = 2 * 60000; // quanto esperar para continuar uma busca que parou
  const AGAIN = 30 * 864e5; // quanto esperar para procurar de novo o que não achou
  const LIMIT = 4; // pedidos de créditos de música por artista, no máximo
  const MAX_IMG = 8 * 1024 * 1024; // tamanho máximo de uma imagem baixada
  const KEEP_MAX = 2; // imagens baixando ao mesmo tempo

  const framed = (() => {
    try {
      return window.top !== window;
    } catch {
      return true;
    }
  })();

  const A = {
    available: !framed && !window.claude && typeof document !== 'undefined',
    keeps: !V.amigos, // guarda no aparelho uma cópia das imagens; na edição dos amigos, não
    on: false, // busca automática ligada
    running: false,
    done: 0,
    total: 0,
    found: 0,
    error: '', // '', 'rede' (sem internet), 'fora' (o Deezer não respondeu) ou 'limite'
    saving: 0, // imagens na fila para guardar no aparelho
  };

  /* ---------- pedidos: JSONP dentro de um iframe isolado ---------- */
  // Roda dentro do iframe (vai como texto, por String(fn)): não pode usar nada de fora dela.
  function bridgeMain() {
    const P = parent;
    addEventListener('message', (e) => {
      if (e.source !== P || !e.data) return;
      const id = +e.data.id;
      const url = e.data.url;
      if (!(id > 0)) return;
      if (typeof url !== 'string' || url.indexOf('https://api.deezer.com/') !== 0 || /["'<>\s]/.test(url)) {
        P.postMessage({ id, error: 'url' }, '*');
        return;
      }
      const name = 'cb' + id;
      const s = document.createElement('script');
      const end = () => {
        try {
          delete window[name];
        } catch (_) {}
        s.remove();
      };
      window[name] = (data) => {
        end();
        try {
          P.postMessage({ id, data }, '*');
        } catch (_) {
          P.postMessage({ id, error: 'dados' }, '*');
        }
      };
      s.onerror = () => {
        end();
        P.postMessage({ id, error: 'rede' }, '*');
      };
      s.referrerPolicy = 'no-referrer';
      s.src = url + '&output=jsonp&callback=' + name;
      document.documentElement.appendChild(s);
    });
    P.postMessage({ hello: 1 }, '*');
  }

  let frame = null;
  let ready = null;
  let hello = null;
  let seq = 0;
  const pending = new Map(); // id → { ok, fail, timer }
  if (A.available)
    addEventListener('message', (e) => {
      if (!frame || e.source !== frame.contentWindow) return;
      const m = e.data;
      if (!m || typeof m !== 'object') return;
      if (m.hello) return hello && hello();
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      clearTimeout(p.timer);
      if (m.error) p.fail(new Error(m.error === 'url' ? 'api' : 'rede'));
      else p.ok(m.data);
    });
  function bridge() {
    if (ready) return ready;
    ready = new Promise((ok, fail) => {
      const f = document.createElement('iframe');
      f.setAttribute('sandbox', 'allow-scripts');
      f.setAttribute('aria-hidden', 'true');
      f.tabIndex = -1;
      f.title = 'Busca de imagens';
      f.style.cssText = 'position:fixed;left:-20px;top:-20px;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
      const t = setTimeout(() => {
        f.remove();
        frame = ready = hello = null;
        fail(new Error('rede'));
      }, WAIT);
      hello = () => {
        clearTimeout(t);
        hello = null;
        ok(f);
      };
      frame = f;
      f.srcdoc = '<!doctype html><meta charset="utf-8"><script>(' + String(bridgeMain) + ')()<\/script>';
      document.body.append(f);
    });
    return ready;
  }
  async function send(url) {
    const f = await bridge();
    return new Promise((ok, fail) => {
      const id = ++seq;
      const timer = setTimeout(() => {
        pending.delete(id);
        fail(new Error('rede'));
      }, WAIT);
      pending.set(id, { ok, fail, timer });
      f.contentWindow.postMessage({ id, url }, '*');
    });
  }

  // Fila com espaço entre pedidos; os da pessoa (escolha manual) passam na frente da busca automática.
  const queue = [];
  let pumping = false;
  let lastAt = 0;
  async function pump() {
    if (pumping) return;
    pumping = true;
    try {
      while (queue.length) {
        const i = queue.findIndex((j) => j.hi);
        const job = queue.splice(i < 0 ? 0 : i, 1)[0];
        const wait = lastAt + GAP - Date.now();
        if (wait > 0) await u.sleep(wait);
        lastAt = Date.now();
        A.send(job.url).then(job.ok, job.fail); // A.send: os testes trocam por respostas prontas
      }
    } finally {
      pumping = false;
    }
  }
  const cache = new Map(); // endereço → Promise, nesta sessão
  const forget = () => cache.clear(); // "Procurar de novo" pergunta de verdade outra vez
  function raw(path, params, hi) {
    const url = API + path + '?' + new URLSearchParams(params || {});
    if (cache.has(url)) return cache.get(url);
    if (cache.size > 400) cache.clear();
    const p = new Promise((ok, fail) => {
      queue.push({ url, hi, ok, fail });
      pump();
    }).then((d) => {
      if (!d || typeof d !== 'object') throw new Error('api');
      if (d.error) {
        const code = +d.error.code;
        if (code === 800) return null; // "nada encontrado"
        throw new Error(code === 4 ? 'limite' : 'api');
      }
      return d;
    });
    cache.set(url, p);
    p.catch(() => cache.delete(url));
    return p;
  }
  // Com o limite de pedidos estourado, espera e tenta de novo (até 3 vezes). Pedido da busca
  // automática (hi falso) para assim que a pessoa desliga a busca.
  async function get(path, params, hi) {
    for (let i = 0; ; i++) {
      if (!hi && !A.on) throw new Error('parado');
      try {
        return await raw(path, params, hi);
      } catch (e) {
        if (e.message !== 'limite' || i >= 2) throw e;
        await u.sleep(6000 * (i + 1));
      }
    }
  }
  // Para a busca automática: tira da fila os pedidos dela que ainda não saíram.
  function dropQueued() {
    for (let i = queue.length - 1; i >= 0; i--) if (!queue[i].hi) queue.splice(i, 1)[0].fail(new Error('parado'));
  }

  /* ---------- comparar nomes e títulos ---------- */
  // Nome para comparar: sem acento, sem maiúscula e só com letras e números; o cifrão vale "s"
  // ("A$AP Rocky" e "ASAP Rocky" dão "asaprocky").
  const nameKey = (s) => u.norm(s).replace(/\$/g, 's').replace(/[^\p{L}\p{N}]+/gu, '');
  // Título para comparar: sem o que vem entre parênteses ou colchetes (feat., remaster, deluxe...),
  // sem " - versão" no fim e sem pontuação.
  function bare(s) {
    const n = u.norm(s);
    const out = n
      .replace(/\s*[([{][^)\]}]*[)\]}]/g, ' ')
      .replace(/\s+[-–—]\s+.*$/, '')
      .replace(/\s+(?:feat\.?|ft\.|featuring)\s.*$/, '')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim();
    return out || n.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  }
  function sameTitle(a, b) {
    const x = bare(a).replace(/ /g, '');
    const y = bare(b).replace(/ /g, '');
    if (!x || !y) return false;
    return x === y || (Math.min(x.length, y.length) >= 6 && (x.startsWith(y) || y.startsWith(x)));
  }
  const list = (d) => (d && Array.isArray(d.data) ? d.data.filter((x) => x && typeof x === 'object') : []);
  const clip = (s, n = 200) => String(s == null ? '' : s).slice(0, n);

  // Imagem de um artista ou álbum do Deezer: endereços de 500 e 1000 px, ou null sem imagem (artista
  // sem foto vem com um endereço sem o código da imagem, que L.webOk recusa).
  function imgOf(x, kind) {
    const s = kind === 'r' ? x.picture_big : x.cover_big;
    const b = kind === 'r' ? x.picture_xl : x.cover_xl;
    if (!L.webOk(s) && !L.webOk(b)) return null;
    return { s: L.webOk(s) ? s : b, b: L.webOk(b) ? b : s };
  }
  const refOf = (x) => (Number.isSafeInteger(+x.id) && +x.id > 0 ? +x.id : 0);
  // Candidato para a escolha manual e para a busca automática.
  function artistCand(x) {
    const im = x && imgOf(x, 'r');
    return im && { ...im, ref: refOf(x), name: clip(x.name), fans: Math.max(0, +x.nb_fan || 0) };
  }
  function albumCand(x, artist) {
    const im = x && imgOf(x, 'a');
    return im && { ...im, ref: refOf(x), name: clip(x.title), artist: clip((x.artist && x.artist.name) || artist || ''), type: clip(x.record_type, 12) };
  }

  /* ---------- busca automática ---------- */
  const NONE = { none: 1 };
  const real = (t) => t && t.src !== 'demo';
  // Até n músicas do artista para conferir: primeiro as que são dele (artista principal), as mais
  // ouvidas antes, sem repetir título.
  function sampleTracks(r, n) {
    const ts = r.tracks.map((id) => L.tracks.get(id)).filter(real);
    const main = (t) => (u.norm(L.primary(t)) === r.key ? 1 : 0);
    ts.sort((a, b) => main(b) - main(a) || (b.plays || 0) - (a.plays || 0));
    const out = [];
    const seen = new Set();
    for (const t of ts) {
      const b = bare(t.title);
      if (!b || seen.has(b)) continue;
      seen.add(b);
      out.push(t);
      if (out.length >= n) break;
    }
    return out;
  }
  // ctx.credits: créditos já vistos nesta rodada (chave do nome → { c: candidato ou NONE, t: id da
  // música daqui }), para não pedir de novo os créditos da mesma música a cada participante.
  async function findArtist(r, ctx) {
    const k = nameKey(r.name);
    if (!k) return NONE;
    const mine = (x) => x && typeof x.name === 'string' && nameKey(x.name) === k;
    const pick = (x, how) => {
      const c = artistCand(x);
      return c ? { ...c, how } : NONE; // achou o artista, mas ele não tem foto no Deezer
    };
    const seen = ctx.credits.get(k);
    if (seen && r.tracks.includes(seen.t)) return seen.c;
    let asked = 0;
    // 1. uma música dele
    for (const t of sampleTracks(r, 3)) {
      const hits = list(await get('search', { q: `${r.name} ${bare(t.title)}`, limit: 10 })).filter((x) => x.type === 'track' && sameTitle(x.title, t.title));
      const main = hits.find((x) => mine(x.artist));
      if (main) return pick(main.artist, 'musica');
      // numa participação, o artista principal do resultado é outro: os créditos da música dizem
      for (const x of hits.slice(0, 2)) {
        if (asked >= LIMIT || !refOf(x)) break;
        asked++;
        const full = await get('track/' + refOf(x), {});
        const credits = full && Array.isArray(full.contributors) ? full.contributors.filter((c) => c && typeof c.name === 'string') : [];
        for (const c of credits) {
          const ck = nameKey(c.name);
          if (ck && !ctx.credits.has(ck)) ctx.credits.set(ck, { c: pick(c, 'musica'), t: t.id });
        }
        const c = credits.find(mine);
        if (c) return pick(c, 'musica');
      }
    }
    // 2. um álbum dele
    for (const id of r.albums.slice(0, 2)) {
      const a = L.albums.get(id);
      if (!a || a.loose || a.demo) continue;
      const x = list(await get('search/album', { q: `${r.name} ${bare(a.title)}`, limit: 10 })).find((x) => sameTitle(x.title, a.title) && mine(x.artist));
      if (x) return pick(x.artist, 'album');
    }
    // 3. só o nome: um único artista com esse nome exato, e um nome que não seja curto demais
    if (k.length < 4) return NONE;
    const exact = list(await get('search/artist', { q: r.name, limit: 10 })).filter(mine);
    return exact.length === 1 ? pick(exact[0], 'nome') : NONE;
  }
  async function findAlbum(a) {
    const names = a.artists.map(nameKey).filter(Boolean);
    if (!names.length) return NONE; // coletânea ou artista desconhecido: só pela escolha manual
    const ours = (x) => x.artist && names.includes(nameKey(x.artist.name));
    const hits = list(await get('search/album', { q: `${a.artists[0]} ${bare(a.title)}`, limit: 10 })).filter((x) => ours(x) && sameTitle(x.title, a.title));
    const pick = (x) => (albumCand(x) ? { ...albumCand(x), how: 'album' } : NONE);
    if (hits.length === 1) return pick(hits[0]);
    // Nenhum ou vários parecidos (os discos "Tim Maia" de 1970 a 1973 aparecem no Deezer como "Tim Maia 1973",
    // "Tim Maia 1970"...): vale o álbum de uma faixa dele com o mesmo título de álbum.
    for (const id of a.tracks.slice(0, 2)) {
      const t = L.tracks.get(id);
      if (!real(t)) continue;
      const y = list(await get('search', { q: `${a.artists[0]} ${bare(t.title)}`, limit: 10 })).find((y) => y.album && sameTitle(y.title, t.title) && sameTitle(y.album.title, a.title) && ours(y));
      if (y) return albumCand(y.album, y.artist.name) ? { ...albumCand(y.album, y.artist.name), how: 'musica' } : NONE;
    }
    // Sem a faixa: o de título igual (sem o que vem entre parênteses), senão o primeiro parecido.
    const same = hits.find((x) => bare(x.title) === bare(a.title)) || hits[0];
    return same ? pick(same) : NONE;
  }

  // O que falta procurar. Escolha da pessoa nunca é tocada; "não achou" só de novo depois de AGAIN
  // (ou já, com force).
  function needs(e, force) {
    if (!e) return true;
    return !!e.none && (force || Date.now() - e.at > AGAIN);
  }
  function todo(force) {
    const rs = [...L.artists.values()].filter((r) => needs(L.art.r.get(r.key), force) && r.tracks.some((id) => real(L.tracks.get(id))));
    const as = [...L.albums.values()].filter((a) => !a.loose && !a.demo && !a.cover0 && needs(L.art.a.get(a.id), force));
    rs.sort((x, y) => y.plays - x.plays || y.tracks.length - x.tracks.length);
    as.sort((x, y) => y.plays - x.plays);
    return { rs, as };
  }
  const progress = () => {
    V.emit('art-progress', A);
    const el = typeof document !== 'undefined' && document.getElementById('art-status');
    if (el) el.textContent = statusText();
  };
  async function save(kind, key, res) {
    const cur = L.art[kind].get(key);
    if (cur && cur.by === 'manual') return; // a pessoa escolheu no meio da busca
    await L.setArt(kind, key, res.s ? { ...res, by: 'auto', at: Date.now() } : { none: 1, at: Date.now() });
    if (!res.s) return;
    A.found++;
    keep(kind, key); // baixa sem esperar: a busca segue
  }
  let again = null;
  let late = false; // a biblioteca mudou no meio da busca: ao terminar, ela procura o que chegou
  async function run(force) {
    if (!A.available || !A.on || A.running) return;
    late = false;
    if (force) forget();
    const { rs, as } = todo(force);
    if (!rs.length && !as.length) {
      A.error = '';
      keepAll(force);
      return progress();
    }
    clearTimeout(again);
    Object.assign(A, { running: true, done: 0, total: rs.length + as.length, found: 0, error: '' });
    progress();
    const ctx = { credits: new Map() };
    // Uma resposta estranha ('api') pula só aquele artista ou álbum; sem internet, com o limite
    // estourado ou com a busca desligada, a rodada para.
    const one = async (fn) => {
      try {
        await fn();
      } catch (e) {
        if (e.message !== 'api') throw e;
      }
      A.done++;
      progress();
    };
    try {
      for (const r of rs) {
        if (!A.on) break;
        await one(async () => L.artists.has(r.id) && save('r', r.key, await findArtist(r, ctx))); // pode ter saído no meio
      }
      for (const a of as) {
        if (!A.on) break;
        await one(async () => L.albums.has(a.id) && save('a', a.id, await findAlbum(a)));
      }
    } catch (e) {
      if (e.message !== 'parado') {
        // Um pedido sem resposta com a internet ligada é um soluço do Deezer ou do Wi-Fi: não espera o evento 'online'.
        A.error = e.message === 'limite' ? 'limite' : typeof navigator !== 'undefined' && navigator.onLine === false ? 'rede' : 'fora';
        again = setTimeout(() => run(), PAUSE);
      }
    } finally {
      A.running = false;
      progress();
      keepAll(force); // o que ainda não tem cópia no aparelho
      if (late && !A.error) run();
    }
  }
  const soon = u.debounce(() => {
    if (!A.on || L.importing) return;
    if (A.running) late = true;
    else run();
  }, 8000);

  /* ---------- cópias no aparelho ---------- */
  // Bytes de uma imagem do Deezer, conferidos pelo começo do arquivo (não pelo tipo que o servidor
  // diz). Sem permissão do servidor (CORS), sem internet ou com resposta estranha, dá erro.
  function sniff(d) {
    if (d[0] === 0xff && d[1] === 0xd8 && d[2] === 0xff) return 'image/jpeg';
    if (d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47) return 'image/png';
    const tag = (i) => String.fromCharCode(d[i], d[i + 1], d[i + 2], d[i + 3]);
    if (d.length > 12 && tag(0) === 'RIFF' && tag(8) === 'WEBP') return 'image/webp';
    return '';
  }
  async function fetchBytes(url) {
    if (!L.webOk(url)) throw new Error('api');
    const stop = new AbortController();
    const t = setTimeout(() => stop.abort(), 3 * WAIT);
    try {
      const r = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', signal: stop.signal });
      if (!r.ok || +r.headers.get('content-length') > MAX_IMG) throw new Error('api');
      const data = new Uint8Array(await r.arrayBuffer());
      const type = data.length <= MAX_IMG && sniff(data);
      if (!type) throw new Error('api');
      return { data, type };
    } finally {
      clearTimeout(t);
    }
  }
  // Imagem da internet que aparece na tela e ainda não tem cópia no aparelho. A achada sozinha só
  // aparece com a busca ligada, e a de um álbum só quando ele não tem capa nos arquivos.
  function wants(kind, key, e) {
    if (!e || !e.s || L.artSaved(e)) return false;
    if (e.by !== 'manual' && !L.artAuto) return false;
    if (kind === 'r') return L.artists.has('r' + u.hashId(key));
    const a = L.albums.get(key);
    return !!a && !a.loose && (e.by === 'manual' || !a.cover0);
  }
  const keepQ = []; // 'r:chave' ou 'a:id', na ordem em que entraram
  const keeping = new Set(); // na fila ou baixando
  const failed = new Set(); // endereços que não deu para baixar nesta sessão
  let workers = 0;
  let streak = 0; // falhas seguidas
  let paused = false; // pausa depois de três falhas seguidas
  // force: a pessoa acabou de escolher (ou a internet voltou): tenta mesmo o que falhou e tira a pausa.
  function keep(kind, key, force) {
    const id = kind + ':' + key;
    const e = L.art[kind].get(key);
    if (!A.keeps || !A.available || keeping.has(id) || !wants(kind, key, e) || (failed.has(e.s) && !force)) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (paused && !force) return;
    if (force) (paused = false), (streak = 0);
    keeping.add(id);
    keepQ.push(id);
    A.saving = keeping.size;
    while (workers < KEEP_MAX && keepQ.length) work();
  }
  async function work() {
    workers++;
    try {
      while (keepQ.length && !paused) {
        const id = keepQ.shift();
        try {
          await keepOne(id[0], id.slice(2));
        } finally {
          keeping.delete(id);
          A.saving = keeping.size;
        }
      }
    } finally {
      workers--;
      if (!workers) progress();
    }
  }
  async function keepOne(kind, key) {
    const e = L.art[kind].get(key);
    if (!wants(kind, key, e)) return; // mudou enquanto esperava na fila
    let ok = false;
    try {
      const { data, type } = await A.fetchBytes(kind === 'a' ? e.b : e.s); // A.: os testes trocam
      ok = !!(await L.keepArt(kind, key, e.s, data, type));
      const now = L.art[kind].get(key);
      if (!ok && (!now || now.s !== e.s)) return; // a escolha mudou no meio: não é falha
    } catch {}
    if (ok) {
      streak = 0;
      failed.delete(e.s);
      return;
    }
    failed.add(e.s);
    if (++streak >= 3) {
      paused = true;
      for (const x of keepQ.splice(0)) keeping.delete(x);
      A.saving = keeping.size;
    }
  }
  // Põe na fila tudo o que aparece e ainda não tem cópia. force (internet de volta, "Procurar de
  // novo"): tenta de novo também o que falhou nesta sessão.
  function keepAll(force) {
    if (!A.available) return;
    if (force) {
      failed.clear();
      streak = 0;
      paused = false;
    }
    for (const kind of ['r', 'a']) for (const key of L.art[kind].keys()) keep(kind, key, force);
  }

  /* ---------- liga e desliga ---------- */
  // Chamado no boot, logo depois de L.load(): as imagens achadas sozinhas só aparecem com a busca ligada.
  function init(on) {
    A.on = !!on && A.available;
    L.artAuto = A.on;
    L.applyArt();
  }
  function start() {
    if (!A.available) return;
    V.on('library', soon);
    addEventListener('online', () => {
      keepAll(true);
      if (A.on && A.error && A.error !== 'limite') run();
    });
    setTimeout(() => (A.on ? run() : keepAll()), 3000); // run() termina chamando keepAll()
  }
  function setOn(on) {
    A.on = !!on && A.available;
    L.artAuto = A.on;
    L.applyArt();
    V.emit('art');
    if (A.on) run();
    else (dropQueued(), clearTimeout(again));
    progress();
  }
  // A tela Artistas oferece a busca enquanto a pessoa não decidiu (UI.settings.webArt indefinido).
  function offer() {
    if (!A.available || V.ui.settings.webArt !== undefined) return false;
    for (const r of L.artists.values()) if (!r.photo && r.tracks.some((id) => real(L.tracks.get(id)))) return true;
    return false;
  }
  function statusText() {
    if (!A.available) return 'Aberta dentro de outra página, como no Claude, a Trilha não consegue buscar na internet: use o site ou o app instalado. Aqui dá para trocar a foto de um artista ou a capa de um álbum por uma imagem deste aparelho, no menu dele.';
    if (!A.on) return ''; // a chave ao lado já diz que está desligada
    if (A.running) return `Procurando: ${A.done} de ${A.total}…`;
    if (A.error === 'rede') return 'Sem internet agora. A busca continua quando a conexão voltar.';
    if (A.error === 'limite') return 'O Deezer pediu uma pausa. A busca continua em 2 minutos.';
    if (A.error) return 'O Deezer não respondeu agora. A busca continua em 2 minutos.';
    let photos = 0;
    let covers = 0;
    let left = 0; // ainda sem cópia no aparelho
    const web = (e, id) => e && e.s && id && (id[0] === 'w' || id === e.cover);
    for (const r of L.artists.values()) {
      const e = L.art.r.get(r.key);
      if (r.photo && web(e, r.cover)) (photos++, L.artSaved(e) || left++);
    }
    for (const a of L.albums.values()) {
      const e = !a.loose && L.art.a.get(a.id);
      if (web(e, a.cover)) (covers++, L.artSaved(e) || left++);
    }
    const got = [photos && u.plural(photos, 'foto de artista', 'fotos de artistas'), covers && u.plural(covers, 'capa de álbum', 'capas de álbuns')].filter(Boolean);
    if (!got.length) return 'Nada encontrado por enquanto.';
    const from = `Da internet: ${got.join(' e ')}.`;
    if (!A.keeps) return from; // que elas só aparecem com internet, a chave ao lado já diz
    const all = photos + covers;
    const kept = !left
      ? all === 1 ? 'Guardada no aparelho: aparece mesmo sem internet.' : 'Todas guardadas no aparelho: aparecem mesmo sem internet.'
      : left === 1 ? `${all === 1 ? 'Ainda está' : '1 ainda está'} só na internet: ${paused ? 'não deu para guardar agora, e a Trilha tenta de novo depois' : 'fica guardada no aparelho assim que der'}.`
        : `${left === all ? 'Ainda estão' : `${u.num(left)} ainda estão`} só na internet: ${paused ? 'não deu para guardar agora, e a Trilha tenta de novo depois' : 'ficam guardadas no aparelho assim que der'}.`;
    return `${from} ${kept}`;
  }

  /* ---------- escolha manual ---------- */
  const TXT = {
    r: { title: (x) => `Foto de ${x.name}`, done: 'Foto trocada', reset: 'Usar a capa do álbum', resetDone: 'Voltou a capa do álbum' },
    a: { title: (x) => `Capa de ${x.title}`, done: 'Capa trocada', reset: 'Usar a capa dos arquivos', resetDone: 'Voltou a capa dos arquivos' },
  };
  const fmtFans = (n) => (n >= 1e6 ? `${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi de fãs` : n >= 1e3 ? `${Math.round(n / 1e3).toLocaleString('pt-BR')} mil fãs` : u.plural(n, 'fã', 'fãs'));
  const TYPES = { album: 'Álbum', single: 'Single', ep: 'EP', compile: 'Coletânea' };
  // kind: 'r' (artista, pelo id do artista) ou 'a' (álbum, pelo id do álbum).
  async function pick(kind, id) {
    const UI = V.ui;
    const it = kind === 'r' ? L.artists.get(id) : L.album(id);
    if (!it || (kind === 'a' && it.loose)) return;
    const key = kind === 'r' ? it.key : it.id;
    const cur = L.art[kind].get(key);
    const T = TXT[kind];
    const hasChoice = cur && (cur.s || cur.cover) && (cur.by === 'manual' || A.on);
    const resetLabel = kind === 'a' && !it.cover0 ? 'Tirar a capa' : T.reset;
    const q0 = kind === 'r' ? it.name : [it.artists[0] || '', it.title].filter(Boolean).join(' ');
    let found = [];
    const body = A.available
      ? `<form class="pick-q" role="search"><input class="field" id="pick-q" type="search" aria-label="Buscar no Deezer" value="${u.esc(q0)}" maxlength="120" enterkeyhint="search" autocomplete="off"><button class="btn" type="submit" aria-label="Buscar">${u.icon('search')}<span>Buscar</span></button></form>
        <div class="picks" id="picks" aria-live="polite"></div>
        <p class="src">Imagens do Deezer. ${A.keeps ? 'A escolhida fica guardada no aparelho e aparece mesmo sem internet.' : 'A escolhida só aparece com internet.'}</p>`
      : `<p>${u.esc(statusText())}</p>`;
    const actions = [{ label: 'Escolher deste aparelho…', value: 'file' }];
    if (hasChoice) actions.push({ label: resetLabel, value: 'reset' });
    actions.push({ label: 'Cancelar', value: null, primary: !A.available });
    const res = await UI.dialog({
      title: T.title(it),
      wide: true,
      body,
      actions,
      focus: UI.FINE ? '' : '.pick-q .btn', // no toque, o foco no campo abriria o teclado por cima das imagens
      onOpen(box) {
        if (!A.available) return;
        const input = box.querySelector('#pick-q');
        const out = box.querySelector('#picks');
        let n = 0;
        const search = async () => {
          const q = input.value.trim();
          if (!q) return;
          const my = ++n;
          out.innerHTML = `<p class="msg">Buscando…</p>`;
          try {
            const d = await get(kind === 'r' ? 'search/artist' : 'search/album', { q, limit: 24 }, true);
            if (my !== n || !out.isConnected) return;
            found = list(d).map((x) => (kind === 'r' ? artistCand(x) : albumCand(x))).filter(Boolean);
            out.innerHTML = found.length
              ? found
                  .map((c, i) => {
                    const on = cur && cur.ref && cur.ref === c.ref;
                    const sub = kind === 'r' ? fmtFans(c.fans) : [c.artist, TYPES[c.type] || ''].filter(Boolean).join(' · ');
                    return `<button type="button" class="pick${on ? ' on' : ''}" data-choice="${i}"${on ? ' aria-current="true"' : ''}><img class="cover${kind === 'r' ? ' round' : ''}" src="${u.esc(c.s)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false"><b>${u.esc(c.name)}</b><span>${u.esc(on ? 'Atual' : sub)}</span></button>`;
                  })
                  .join('')
              : `<p class="msg">Nada encontrado com imagem. Tente outro nome.</p>`;
          } catch (e) {
            if (my !== n || !out.isConnected) return;
            out.innerHTML = `<p class="msg">${e.message === 'limite' ? 'O Deezer pediu uma pausa. Tente de novo em alguns segundos.' : 'Não deu para buscar agora. Confira a internet e tente de novo.'}</p>`;
          }
        };
        box.querySelector('.pick-q').addEventListener('submit', (e) => {
          e.preventDefault();
          search();
        });
        search();
      },
    });
    if (res == null) return;
    if (res === 'file') return fromFile(kind, key, T);
    if (res === 'reset') {
      await L.setArt(kind, key, { off: 1 });
      return UI.toast(kind === 'a' && !it.cover0 ? 'Capa tirada' : T.resetDone);
    }
    const c = found[+res];
    if (!c) return;
    await L.setArt(kind, key, { s: c.s, b: c.b, ref: c.ref, name: c.name, how: 'escolha', by: 'manual', at: Date.now() });
    UI.toast(T.done);
    keep(kind, key, true); // guarda a cópia no aparelho
  }
  function fromFile(kind, key, T) {
    const UI = V.ui;
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/jpeg,image/png,image/webp,image/gif';
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      if (f.size > 30 * 1024 * 1024) return UI.toast('Essa imagem é grande demais (mais de 30 MB).');
      const id = await L.coverFromBytes(new Uint8Array(await f.arrayBuffer()), f.type);
      if (!id) return UI.toast('Não deu para abrir essa imagem.');
      await L.setArt(kind, key, { cover: id, by: 'manual', src: 'arquivo', at: Date.now() });
      UI.toast(T.done);
    });
    input.click();
  }

  Object.assign(A, { init, start, setOn, run, offer, statusText, pick, keep, keepAll, nameKey, bare, sameTitle, findArtist, findAlbum, artistCand, albumCand, todo, get, send, forget, fetchBytes });
  V.art = A;
})();
