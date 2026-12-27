/* Trilha · letras.js
 * Letras pela internet. Opcional: fica desligado até a pessoa ligar, no painel "Letra" de uma música sem letra
 * ou em Ajustes → Letras. A procura pedida no menu da música ("Buscar letra…", "Trocar letra…") funciona sempre.
 *
 * Fonte: o LRCLIB (https://lrclib.net), um acervo aberto de letras feito para players, sem conta nem chave. Saem
 * do aparelho só o título, o artista principal e a duração da música. Nada identifica o app nem a pessoa: o
 * pedido vai sem cookies e sem o endereço da página de onde saiu (o navegador manda só o endereço do site).
 *
 * Ligada, a busca passa pela biblioteca inteira, uma música de cada vez, e a que está tocando passa na frente.
 * A letra fica guardada no aparelho (L.setLyrics, em library.js) e acompanha a música mesmo sem internet. Uma
 * letra com os tempos que veio no arquivo, ou no .lrc ao lado dele, nunca é trocada sozinha; a que veio só com o
 * texto dá lugar a uma com os tempos, e o texto do arquivo continua guardado para poder voltar.
 *
 * Como confere cada resposta (judge): o título e o artista principal têm de ser os mesmos, na mesma versão (ao
 * vivo, acústica, remix...). Os tempos só valem com a duração quase igual (NEAR); com outra duração, fica só o
 * texto. O que não achou é procurado de novo depois de 30 dias, ou em "Procurar de novo".
 *
 * Dentro do artefato do Claude, o navegador bloqueia os pedidos: `available` fica false, e sobram as letras dos
 * arquivos e o "Abrir arquivo .lrc…".
 */
(() => {
  const V = window.V;
  const { u } = V;
  const L = V.lib;
  const { nameKey } = V.art;

  const API = 'https://lrclib.net/api/';
  const GAP = 250; // ms entre uma música e a próxima, na busca da biblioteca inteira
  const WAIT = 20000; // tempo máximo de um pedido
  const NEAR = 3; // diferença de duração, em segundos, em que os tempos da letra ainda servem
  const AGAIN = 30 * 864e5; // quanto esperar para procurar de novo o que não achou
  const PAUSE = 120000; // o serviço não respondeu: tenta de novo daqui a 2 minutos
  const MAX = 200000; // letras num texto, no máximo

  const A = {
    available: V.art.available, // fora do artefato do Claude
    on: false, // busca automática ligada
    running: false, // passando pela biblioteca
    done: 0,
    total: 0,
    error: '', // '', 'rede' (sem internet), 'fora' (o serviço não respondeu) ou 'disco' (não coube no aparelho)
  };

  /* ---------- pedidos ---------- */
  const fail = (why, wait) => Object.assign(new Error(why), { wait });
  // Resposta em JSON; null quando o LRCLIB não tem a música. Erros: 'rede', 'fora' e 'limite' (pediu para esperar).
  async function send(url) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), WAIT);
    try {
      const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: stop.signal }).catch(() => {
        throw fail('rede');
      });
      if (r.status === 429 || r.status === 503) throw fail('limite', u.clamp(+r.headers.get('retry-after') || 5, 1, 30));
      const data = await r.json().catch(() => null);
      if (r.ok && data) return data;
      // O "não encontrada" de verdade vem em JSON e com nome. Um 404 de outra coisa (o serviço fora do ar, a página de
      // entrada de um Wi-Fi) não pode marcar a biblioteca inteira como sem letra.
      if ((r.status === 404 || r.status === 400) && data && data.name) return null;
      throw fail('fora');
    } finally {
      clearTimeout(timer);
    }
  }
  async function get(path, params) {
    const url = API + path + '?' + new URLSearchParams(params);
    for (let i = 0; ; i++) {
      try {
        return await A.send(url); // A.send: os testes trocam por respostas prontas
      } catch (e) {
        if (e.message !== 'limite') throw e;
        if (i >= 2) throw fail('fora');
        await u.sleep((e.wait || 5) * 1000 * (i + 1));
      }
    }
  }

  /* ---------- comparar a música com a resposta ---------- */
  // Versões com outra letra ou outros tempos: as duas têm de ser a mesma.
  const VERSIONS = {
    vivo: /\b(?:live|ao vivo|en vivo)\b/,
    acustica: /\b(?:acoustic|acustic[oa]|unplugged|stripped)\b/,
    remix: /\b(?:remix|rmx|bootleg|mashup)\b/,
    demo: /\bdemo\b/,
    instrumental: /\binstrumental\b/,
    karaoke: /\bkaraoke\b/,
    rapida: /\b(?:sped up|speed up|nightcore)\b/,
    lenta: /\bslowed\b/,
    reprise: /\breprise\b/,
  };
  // O que vem no título e não muda a letra: participações, remasterização, edição do disco, "clipe oficial"...
  const NOISE = /^(?:feat|ft|featuring|with|com|prod)\b|^part\.\s+(?!\d|[ivx]+$)|\b(?:remaster(?:ed|izad[oa])?|deluxe|bonus|explicit|official|oficial|audio|video|videoclipe|clipe|lyrics?|visualizer|mono|stereo|hd|hq|4k)\b|\b(?:album|single|original|main|radio) (?:version|edit|mix)$|^\d{4}$/;
  // Título → { base: sem nada entre parênteses nem depois de " - "; full: só sem o que não muda a letra; ver }.
  // "Sol (feat. Lua) [Ao Vivo] - 2011 Remaster" → base "Sol", full "Sol [Ao Vivo]", ver "vivo".
  function split(title, artist) {
    let s = String(title || '').trim();
    const dash = s.split(/\s+[-–—]\s+/);
    if (dash.length > 1 && artist && nameKey(dash[0]) === nameKey(artist)) dash.shift(); // "Artista - Título"
    const ver = new Set();
    const see = (text, piece) => {
      const n = u.norm(text);
      let is = false;
      for (const [k, re] of Object.entries(VERSIONS)) if (re.test(n)) (is = true), ver.add(k);
      return is || !NOISE.test(n) ? piece : ' ';
    };
    const inner = (x) => x.replace(/\s*[([{]([^()[\]{}]*)[)\]}]/g, (m, t) => see(t, m)).replace(/\s+(?:feat\.?|ft\.|featuring)\s.*$/i, '');
    s = dash[0];
    let full = inner(s);
    for (const d of dash.slice(1)) if (see(d, '-') === '-') full += ' - ' + inner(d);
    const base = s.replace(/\s*[([{][^()[\]{}]*[)\]}]/g, ' ').replace(/\s+(?:feat\.?|ft\.|featuring)\s.*$/i, '');
    const tidy = (x) => x.replace(/\s+/g, ' ').trim();
    return { base: tidy(base) || tidy(s), full: tidy(full) || tidy(s), ver: [...ver].sort().join(' ') };
  }
  const key = (s) => nameKey(s) || u.norm(s); // "?" e "!!!" são títulos também
  // O artista principal está entre os do registro? "Lua", "Sol feat. Lua", "Sol, Lua" e "Lua & Sol" servem para Lua;
  // "Lua e Sol" e "Lua & Sol" são a mesma dupla.
  const AND = /\s*,\s*|\s+(?:&|e|and|y|x|with|com|\+)\s+/i;
  function sameArtist(credit, who) {
    const whole = (s) => key(s.split(AND).join(' '));
    const names = L.splitNames([credit]);
    return [credit, ...names].some((n) => whole(n) === whole(who)) || names.flatMap((n) => n.split(AND)).some((n) => key(n) === key(who));
  }
  const words = (x, k) => (typeof x[k] === 'string' ? x[k].slice(0, MAX).trim() : '');
  // Um registro do LRCLIB → { lyr: 2 com os tempos, 1 só texto, 0 instrumental; text, gap, ref, album } ou null.
  function judge(x, t) {
    if (!x || typeof x !== 'object') return null;
    const who = L.primary(t);
    const a = split(x.trackName || x.name, who);
    const b = split(t.title, who);
    if (a.ver !== b.ver || key(a.base) !== key(b.base) || !sameArtist(String(x.artistName || ''), who)) return null;
    const gap = t.duration > 0 && x.duration > 0 ? Math.abs(x.duration - t.duration) : Infinity;
    const near = gap <= NEAR;
    // Com outra duração, "Sol (Parte 2)" e "Sol" poderiam ser músicas diferentes: aí o título tem de ser o mesmo inteiro.
    if (!near && key(a.full) !== key(b.full)) return null;
    const c = { gap, ref: Number.isSafeInteger(x.id) ? x.id : 0, album: !!t.album && key(split(x.albumName).base) === key(split(t.album).base) };
    const synced = words(x, 'syncedLyrics');
    const lines = synced && L.parseLRC(synced);
    if (near && lines && lines[lines.length - 1].t <= t.duration + NEAR) return { ...c, lyr: 2, text: synced };
    const text = words(x, 'plainLyrics') || (lines ? lines.map((l) => l.s).join('\n').trim() : '');
    if (text) return { ...c, lyr: 1, text };
    return x.instrumental && near ? { ...c, lyr: 0, text: '' } : null;
  }
  const better = (a, b) => b.lyr - a.lyr || b.album - a.album || a.gap - b.gap;

  // Procura a letra de uma música: primeiro pelo nome e pela duração exatos (uma resposta curta); sem uma letra com
  // os tempos ali, pela lista das que têm o mesmo título e artista.
  async function find(t, go = () => true) {
    const who = L.primary(t);
    if (!who || !t.title) return null;
    const { base, full } = split(t.title, who);
    const secs = Math.round(t.duration || 0);
    const found = [];
    if (secs >= 1 && secs <= 3600) {
      const c = judge(await get('get', { track_name: full, artist_name: who, duration: secs }), t);
      if (c && c.lyr === 2) return c;
      if (c) found.push(c);
    }
    if (!go()) throw fail('parado');
    const xs = await get('search', { track_name: base, artist_name: who });
    if (xs && !Array.isArray(xs)) throw fail('fora');
    for (const x of xs || []) {
      const c = judge(x, t);
      if (c) found.push(c);
    }
    return found.sort(better)[0] || null;
  }

  /* ---------- busca automática ---------- */
  // t.lyrWeb diz o que a internet já deu para a música (L.setLyrics): 'auto' achou sozinha; 'mine' a pessoa
  // escolheu; 'own' ela preferiu a do arquivo; 'off' ela tirou; 'none' o LRCLIB não tem; 'inst' é instrumental.
  const real = (t) => !!t && t.src !== 'demo';
  const chosen = (t) => !!t.lyrWeb && ['mine', 'own', 'off'].includes(t.lyrWeb.k); // a pessoa decidiu: não se mexe
  function needs(t, force) {
    if (!real(t) || t.lyr === 2 || chosen(t)) return false;
    const w = t.lyrWeb;
    // A duração lida das tags pode estar errada, e o player corrige ao tocar: a procura feita com a outra não valeu.
    return !w || force || Date.now() - w.at > AGAIN || (w.d > 0 && Math.abs(w.d - (t.duration || 0)) > NEAR);
  }
  // As músicas sem letra que acompanhe, as mais ouvidas antes.
  function todo(force) {
    const list = [...L.tracks.values()].filter((t) => needs(t, force));
    const top = (t) => (t.id === V.player.current ? 1 : 0);
    return list.sort((a, b) => top(b) - top(a) || (b.plays || 0) - (a.plays || 0) || (b.liked ? 1 : 0) - (a.liked ? 1 : 0));
  }
  const busy = new Map(); // id → busca em andamento
  const failed = new Map(); // id → 'rede', 'fora' ou 'disco', até dar certo
  const told = (id) => V.emit('lyrics', id); // a letra (ou o que se sabe dela) mudou: a tela redesenha
  function look(t) {
    if (busy.has(t.id)) return busy.get(t.id);
    const p = (async () => {
      try {
        const c = await find(t, () => A.on);
        const now = L.tracks.get(t.id);
        // Saiu da biblioteca, ou a pessoa escolheu outra no meio da busca.
        if (now && now.lyr !== 2 && !chosen(now)) {
          const got = c && c.lyr > (now.lyr || 0);
          const saved = await L.setLyrics(t.id, got ? 'auto' : c && !c.lyr && !now.lyr ? 'inst' : 'none', got ? c.text : '', got ? c.ref : 0);
          if (!saved) throw fail('disco');
        }
        failed.delete(t.id);
      } catch (e) {
        if (e.message !== 'parado') failed.set(t.id, ['rede', 'disco'].includes(e.message) ? e.message : 'fora');
        throw e;
      } finally {
        busy.delete(t.id);
        told(t.id);
      }
    })();
    busy.set(t.id, p);
    told(t.id);
    return p;
  }
  const offline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
  const asleep = () => !!(V.copia && V.copia.dormant); // outra cópia da Trilha aberta tomou a vez
  // O andamento, em Ajustes. O leitor de tela não lê cada número da contagem, só o fim dela.
  const lacking = () => A.on && !A.running && [...L.tracks.values()].some((t) => real(t) && t.lyr !== 2 && !chosen(t));
  function progress() {
    const el = typeof document !== 'undefined' && document.getElementById('lyr-status');
    if (!el) return;
    el.setAttribute('aria-live', A.running ? 'off' : 'polite');
    el.textContent = statusText();
    document.getElementById('lyr-again').hidden = !lacking();
  }
  let again = null;
  let late = false; // a biblioteca mudou no meio da busca: ao terminar, ela procura o que chegou
  async function run(force) {
    if (!A.available || !A.on || A.running || asleep()) return;
    late = false;
    const list = todo(force);
    clearTimeout(again);
    Object.assign(A, { running: list.length > 0, done: 0, total: list.length, error: '' });
    progress();
    let odd = 0; // músicas seguidas com resposta estranha
    try {
      for (const { id } of list) {
        if (!A.on || asleep()) break;
        const t = L.tracks.get(id); // pode ter saído, ou já ter sido achada ao tocar
        if (needs(t, force)) {
          try {
            await look(t);
            odd = 0;
          } catch (e) {
            if (e.message === 'parado') break;
            if (['rede', 'disco'].includes(e.message) || ++odd >= 3) throw e;
          }
          await u.sleep(GAP);
        }
        A.done++;
        progress();
      }
    } catch (e) {
      // Sem internet, continua quando ela voltar ('online'); com o serviço fora do ar, daqui a 2 minutos.
      A.error = e.message === 'disco' ? 'disco' : e.message === 'rede' && offline() ? 'rede' : 'fora';
      if (A.error !== 'disco') again = setTimeout(() => run(), PAUSE);
    } finally {
      A.running = false;
      progress();
      if (late && !A.error) run();
    }
  }
  const soon = u.debounce(() => {
    if (!A.on || L.importing) return;
    if (A.running) late = true;
    else run();
  }, 9000);
  // A música que começou a tocar passa na frente da fila. Quem pula várias seguidas não gera um pedido para cada uma.
  const playing = u.debounce(() => {
    const t = L.tracks.get(V.player.current);
    if (A.on && !asleep() && needs(t)) look(t).catch(() => {});
  }, 500);

  /* ---------- liga e desliga ---------- */
  function init(on) {
    A.on = !!on && A.available;
  }
  function start() {
    if (!A.available) return;
    V.on('track', playing);
    V.on('library', soon);
    addEventListener('online', () => {
      failed.clear();
      playing();
      run();
    });
    playing();
    setTimeout(() => run(), 5000);
  }
  // quiet: quem chama já guardou a escolha (a sincronização entre aparelhos).
  function setOn(on) {
    A.on = !!on && A.available;
    V.ui.settings.webLyr = A.on;
    V.ui.saveSettings();
    failed.clear();
    if (A.on) {
      const t = L.tracks.get(V.player.current);
      if (needs(t)) look(t).catch(() => {}); // a que está tocando, já
      run();
    } else clearTimeout(again), (A.error = '');
    told(V.player.current);
    progress();
  }

  /* ---------- textos ---------- */
  const SENT = 'Vão para a internet só o nome da música, o do artista e a duração.';
  function statusText() {
    if (!A.available) return 'Aberta dentro de outra página, como no Claude, a Trilha não consegue buscar na internet: use o site ou o app instalado. Aqui aparecem as letras dos arquivos.';
    if (!A.on) return 'Desligado. As letras que vêm nos arquivos aparecem do mesmo jeito.';
    if (A.running) return `Procurando: ${u.num(A.done)} de ${u.num(A.total)}…`;
    if (A.error === 'rede') return 'Sem internet agora. A busca continua quando a conexão voltar.';
    if (A.error === 'disco') return 'A busca parou: não há espaço no aparelho para guardar as letras.';
    if (A.error) return 'O LRCLIB não respondeu agora. A Trilha tenta de novo em alguns minutos.';
    let all = 0;
    let sync = 0;
    let text = 0;
    for (const t of L.tracks.values()) if (real(t)) all++, t.lyr === 2 ? sync++ : t.lyr && text++;
    if (!all) return 'As letras chegam conforme você adiciona músicas.';
    return `${u.plural(sync, 'música com letra que acompanha', 'músicas com letra que acompanha')}${text ? `, ${u.num(text)} só com o texto` : ''}${all > sync + text ? `, ${u.num(all - sync - text)} sem letra` : ''}.`;
  }
  // Por que esta música está sem letra: 'oferta' (a busca está desligada), 'busca', 'rede', 'fora', 'disco', 'inst', 'off'
  // ou 'nada' (o LRCLIB não tem).
  function stateOf(t) {
    if (!real(t) || !A.available) return '';
    if (busy.has(t.id)) return 'busca';
    const w = t.lyrWeb && t.lyrWeb.k;
    if (w === 'off' || w === 'inst') return w;
    if (failed.has(t.id)) return failed.get(t.id) === 'disco' ? 'disco' : offline() ? 'rede' : 'fora';
    if (w) return 'nada';
    if (!A.on) return 'oferta';
    return offline() ? 'rede' : 'busca';
  }
  // O mesmo, em poucas palavras, para o lugar da letra embaixo do nome da música (ui.js).
  const WHY = { oferta: 'Buscar letras na internet', busca: 'Buscando a letra…', rede: 'Sem internet para buscar a letra', fora: 'A busca de letras não respondeu', disco: 'Sem espaço para guardar a letra', inst: 'Instrumental', nada: 'Letra não encontrada' };
  const whyNot = (t) => WHY[stateOf(t)] || 'Sem letra';
  // O painel "Letra" de uma música sem letra (ui.js).
  function emptyHTML(t) {
    const btn = (act, label, ic, cls = '') => `<button class="btn${cls}" data-act="${act}">${u.icon(ic)}${label}</button>`;
    const box = (title, text, more = '') => `<div class="empty">${u.icon('mic')}<h2>${title}</h2><p>${text}</p>${more}</div>`;
    const other = btn('lyr-pick', 'Procurar com outro nome', 'search');
    switch (stateOf(t)) {
      case 'oferta': return box('Sem letra', `A Trilha pode buscar as letras que faltam no LRCLIB, um acervo aberto, e guardar no aparelho. ${SENT}`, btn('lyr-on', 'Buscar letras na internet', 'search', ' primary'));
      case 'busca': return `<div class="empty" role="status">${u.icon('mic')}<p>Buscando a letra…</p></div>`;
      case 'rede': return box('Sem internet', 'A letra aparece aqui quando a conexão voltar.');
      case 'fora': return box('A busca não respondeu', 'A Trilha tenta de novo em alguns minutos.', btn('lyr-retry', 'Tentar agora', 'refresh'));
      case 'disco': return box('Falta espaço', 'A letra foi achada, mas não coube no aparelho. Libere espaço e tente de novo.', btn('lyr-retry', 'Tentar de novo', 'refresh'));
      case 'inst': return box('Instrumental', 'Segundo o LRCLIB, esta música não tem letra.', other);
      case 'off': return box('Sem letra', 'Você tirou a letra desta música.', btn('lyr-pick', 'Buscar letra', 'search'));
      case 'nada': return box('Letra não encontrada', `O LRCLIB ainda não tem a letra desta música.${A.on ? ' A Trilha procura de novo de tempos em tempos.' : ''}`, other);
      default: return box('Sem letra', 'Aparece aqui a letra que vem no arquivo, ou num .lrc com o mesmo nome da música, na mesma pasta.');
    }
  }
  // De onde veio a letra que está na tela, com a saída para trocar.
  const sourceHTML = (t) => (t && t.lyrWeb && t.lyrWeb.ref ? '<div class="lyr-src">Letra do LRCLIB <button class="link" data-act="lyr-pick">Trocar</button></div>' : '');

  /* ---------- a pessoa procura e escolhe ---------- */
  // No Modo CD, o que fica no lugar da letra que falta (e no encarte, "Procurar letra"): explica, liga a busca ou abre a procura.
  async function ask(id) {
    const t = L.tracks.get(id);
    const st = stateOf(t);
    if (st === 'busca') return V.ui.toast('Buscando a letra…', { key: 'letra' });
    if (st === 'rede') return V.ui.toast('Sem internet agora. A letra aparece quando a conexão voltar.', { key: 'letra' });
    if (st !== 'oferta') return pick(id);
    if (await V.ui.confirmDlg('Buscar letras na internet?', `A Trilha procura as letras que faltam no LRCLIB, um acervo aberto, e guarda no aparelho. ${SENT}`, 'Buscar letras')) {
      setOn(true);
      V.ui.toast('Buscando as letras das suas músicas. Elas aparecem aos poucos.', { key: 'letra' });
    }
  }
  // "Tentar agora", na música que está tocando; se der certo, a busca da biblioteca continua.
  function retry() {
    const t = L.tracks.get(V.player.current);
    if (real(t)) look(t).then(() => run(), () => {});
  }
  async function pick(id) {
    const UI = V.ui;
    const t = L.tracks.get(id);
    if (!real(t)) return;
    const cur = await L.lyricsOf(t);
    const { base } = split(t.title, L.primary(t));
    let found = [];
    const row = (x, i) => {
      const near = x.duration > 0 && Math.abs(x.duration - t.duration) <= NEAR;
      const on = !!(cur && cur.text && t.lyrWeb && t.lyrWeb.ref && t.lyrWeb.ref === x.id);
      return `<button type="button" class="lyr-hit${on ? ' on' : ''}" data-choice="${i}"${on ? ' aria-current="true"' : ''}><b>${u.esc(x.trackName || x.name)}</b><span class="t${near ? ' same' : ''}">${x.duration > 0 ? u.fmtTime(x.duration) : ''}</span><span>${u.esc([x.artistName, x.albumName].filter(Boolean).join(' · '))}</span><span class="how">${on && (t.lyr === 2 || !x.sync) ? 'Atual' : x.sync ? 'Acompanha' : 'Só o texto'}</span></button>`;
    };
    const body = A.available
      ? `<form class="pick-q" role="search"><input class="field" id="lyr-q" type="search" aria-label="Buscar no LRCLIB" value="${u.esc([L.primary(t), base].filter(Boolean).join(' '))}" maxlength="160" enterkeyhint="search" autocomplete="off"><button class="btn" type="submit" aria-label="Buscar">${u.icon('search')}<span>Buscar</span></button></form>
        <div class="lyr-hits" id="lyr-hits" aria-live="polite"></div>
        <p class="src">${t.duration > 0 ? `Sua música tem ${u.fmtTime(t.duration)}: uma letra com a mesma duração acompanha melhor. ` : ''}Letras do LRCLIB, um acervo aberto.</p>`
      : `<p>${u.esc(statusText())}</p>`;
    const actions = [{ label: 'Abrir arquivo .lrc…', value: 'file' }];
    if (cur && cur.own) actions.push({ label: 'Usar a do arquivo', value: 'own' });
    if (cur && cur.text) actions.push({ label: 'Tirar a letra', value: 'off' });
    actions.push({ label: 'Cancelar', value: null, primary: !A.available });
    const res = await UI.dialog({
      title: `Letra de ${t.title}`,
      wide: true,
      body,
      actions,
      focus: UI.FINE ? '' : '.pick-q .btn', // no toque, o foco no campo abriria o teclado por cima da lista
      onOpen(box) {
        if (!A.available) return;
        const input = box.querySelector('#lyr-q');
        const out = box.querySelector('#lyr-hits');
        let n = 0;
        const search = async () => {
          const q = input.value.trim();
          if (!q) return;
          const my = ++n;
          out.innerHTML = '<p class="msg">Buscando…</p>';
          let msg = '';
          try {
            const xs = await get('search', { q });
            if (my !== n || !out.isConnected) return;
            found = (Array.isArray(xs) ? xs : []).filter((x) => x && typeof x === 'object' && (words(x, 'syncedLyrics') || words(x, 'plainLyrics')));
            for (const x of found) x.sync = !!L.parseLRC(words(x, 'syncedLyrics'));
            // Primeiro as que acompanham; entre elas, as de duração mais parecida.
            const far = (x) => (x.duration > 0 && t.duration > 0 ? Math.abs(x.duration - t.duration) : 1e9);
            found.sort((a, b) => b.sync - a.sync || far(a) - far(b));
            if (!found.length) msg = 'Nenhuma letra com esse nome. Tente só o título, ou outro artista.';
          } catch (e) {
            if (my !== n || !out.isConnected) return;
            msg = e.message === 'rede' ? 'Não deu para buscar agora. Confira a internet e tente de novo.' : 'O LRCLIB não respondeu agora. Tente de novo em alguns segundos.';
          }
          out.innerHTML = msg ? `<p class="msg">${msg}</p>` : found.map(row).join('');
        };
        box.querySelector('.pick-q').addEventListener('submit', (e) => {
          e.preventDefault();
          search();
        });
        search();
      },
    });
    if (res == null) return;
    if (res === 'file') return fromFile(id);
    if (res === 'own' || res === 'off') {
      id = L.shown(id);
      await L.setLyrics(id, res);
      told(id);
      return UI.toast(res === 'own' ? 'Voltou a letra do arquivo' : 'Letra tirada', { key: 'letra' });
    }
    const x = found[+res];
    if (x) await put(id, x.sync ? words(x, 'syncedLyrics') : words(x, 'plainLyrics'), x.id);
  }
  async function put(id, text, ref) {
    id = L.shown(id); // com a janela aberta, a música pode ter passado para outro arquivo dela
    if (!L.tracks.has(id)) return; // ou saído da biblioteca
    const had = L.tracks.get(id).lyr;
    const saved = await L.setLyrics(id, 'mine', text, ref);
    if (saved) failed.delete(id);
    told(id);
    V.ui.toast(!saved ? 'A letra não foi guardada: falta espaço no aparelho.' : had ? 'Letra trocada' : 'Letra guardada', { key: 'letra' });
  }
  function fromFile(id) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.lrc,.txt,text/plain';
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      const text = f.size <= 2 * MAX ? (await u.readText(f).catch(() => '')).trim() : '';
      if (!text || text.includes('\u0000')) return V.ui.toast('Esse arquivo não parece uma letra.', { key: 'letra' });
      await put(id, text.slice(0, MAX));
    });
    input.click();
  }

  Object.assign(A, { init, start, setOn, lacking, run, retry, look, find, judge, split, sameArtist, needs, todo, stateOf, statusText, whyNot, emptyHTML, sourceHTML, ask, pick, send, get, SENT });
  V.letras = A;
})();
