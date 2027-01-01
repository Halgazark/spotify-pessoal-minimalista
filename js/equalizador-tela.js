/* Trilha · equalizador-tela.js
 * As telas do equalizador: a página (Agora, Curvas e Arquivo), a janela "Equalização" de uma música, de um artista
 * ou de uma lista, o editor de curvas, colar, pedir a uma IA, exportar, e o que aparece no player (o botão, a etiqueta
 * e a tecla E).
 * O estado e o que é gravado estão em V.eq (equalizador.js); o texto e as contas, em V.curvas.
 *
 * As ações chegam por data-act="eq" (app.js): data-key diz o que fazer (ACTS), data-val e data-id, com o quê.
 * Um alvo ("de quem é a curva") é 't:<id da música>', 'a:<nome do artista>' ou 'l:<lista>': 'l:album:<id>',
 * 'l:playlist:<id>', 'l:genre:<id>', 'l:liked' ou 'l:sel' (as músicas marcadas).
 */
(() => {
  const V = window.V;
  const { u } = V;
  const { $, $$, esc, icon } = u;
  const C = V.curvas;
  const E = V.eq;
  const L = V.lib;
  const P = V.player;
  const UI = V.ui;

  const ZERO = C.BANDS.map(() => 0);
  const HZ = C.BANDS.map((f) => (f < 1000 ? `${f} Hz` : `${f / 1000} kHz`));
  const COL = C.BANDS.map((f) => (f < 1000 ? String(f) : `${f / 1000}k`));
  const TILES = 14; // curvas à vista na escolha, antes de "Ver todas"
  const ROWS = 200; // e regras na lista

  const num = (g) => {
    const n = Math.round(g * 10) / 10;
    return n ? (n > 0 ? '+' : '−') + String(Math.abs(n)).replace('.', ',') : '0';
  };
  const named = () => [...E.data.info].filter(([, it]) => !it.own).map(([name]) => name);
  const gainsOf = (name) => E.data.curves.get(name) || ZERO;
  const isOwn = (name) => !!(E.data.info.get(name) || {}).own;
  const names = (list) => (list.length > 1 ? `${list.slice(0, -1).join(', ')} e ${list[list.length - 1]}` : list[0] || '');
  const phrase = (s) => s[0].toUpperCase() + s.slice(1) + (/[.!?)]$/.test(s) ? '' : '.');

  /* ---------- desenhos ---------- */
  // O som que a curva faz, da primeira faixa (31 Hz) à última (16 kHz). pad: 5 põe cada faixa no meio da coluna
  // dela, e os números de baixo e os controles do editor caem no lugar certo; 0 usa a largura toda (miniaturas).
  // min: até quantos dB a altura mostra, no mínimo; uma curva mais forte que isso encolhe para caber.
  const drawn = new Map(); // as mesmas curvas são desenhadas de novo a cada ajuste
  function graph(gains, { pad = 0, min = 6, label = '' } = {}) {
    const k = `${gains}|${pad}|${min}|${label}`;
    if (!drawn.has(k)) {
      if (drawn.size > 500) drawn.clear();
      drawn.set(k, draw(gains, pad, min, label));
    }
    return drawn.get(k);
  }
  const N = 72;
  const trace = (gains) => Array.from({ length: N + 1 }, (_, i) => C.response(gains, 31.25 * 2 ** ((i / N) * 9)));
  const reach = (min, pts) => Math.max(min, ...pts.map((y) => Math.abs(y) * 1.06)); // quantos dB a altura mostra
  const spot = (y, top) => 50 - (y / top) * 47; // onde fica, em % da altura
  const svg = (paths, label) =>
    `<svg class="ez-g" viewBox="0 0 100 100" preserveAspectRatio="none" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}><path class="z" d="M0,50H100"/>${paths}</svg>`;
  const line = (pts, pad, top) => pts.map((y, i) => `${(pad + (i / N) * (100 - 2 * pad)).toFixed(2)},${spot(y, top).toFixed(2)}`).join('L');
  function draw(gains, pad, min, label) {
    const pts = trace(gains);
    const xy = line(pts, pad, reach(min, pts));
    return svg(`<path class="a" d="M${pad},50L${xy}L${100 - pad},50Z"/><path class="l" d="M${xy}"/>`, label);
  }
  // As curvas diferentes de uma lista de músicas, uma por cima da outra.
  function several(all, label) {
    const each = all.map(trace);
    const top = reach(8, each.flat());
    return svg(each.map((pts) => `<path class="l" d="M${line(pts, 5, top)}"/>`).join(''), label);
  }
  const spoken = (gains) => (C.isFlat(gains) ? 'Sem mudança no som' : C.BANDS.map((_, i) => `${HZ[i]}: ${num(gains[i])}`).join(', '));
  // Os valores de cinco letras (“+14,5”) levam a classe l: no celular, são um pouco menores, para não encostar no vizinho.
  const columns = (gains) => `<div class="ez-v" aria-hidden="true">${gains.map(num).map((s, i) => `<span><b${s.length > 4 ? ' class="l"' : ''}>${s}</b>${COL[i]}</span>`).join('')}</div>`;
  const ranges = '<div class="ez-w" aria-hidden="true"><span>Graves</span><span>Médios</span><span>Agudos</span></div>';
  // A faixa pintada de um controle: do zero até onde ele está (from: onde fica o zero, de 0 a 1).
  function fill(el, frac, from) {
    el.style.setProperty('--a', Math.min(frac, from) * 100 + '%');
    el.style.setProperty('--b', Math.max(frac, from) * 100 + '%');
  }

  // Troca o miolo de um pedaço da tela só quando ele mudou, e devolve o foco ao botão que ficou no lugar.
  function put(el, html) {
    if (!el || el._ez === html) return;
    const f = el !== document.activeElement && el.contains(document.activeElement) ? document.activeElement : null;
    const key = f && ['data-key', 'data-id', 'data-val'].filter((a) => f.hasAttribute(a)).map((a) => `[${a}="${CSS.escape(f.getAttribute(a))}"]`).join('');
    el.innerHTML = el._ez = html;
    if (!f) return;
    const to = (key && el.querySelector(key)) || el.querySelector('[aria-pressed="true"]') || el.closest('.dlg') || $('#view h1');
    if (to.matches('h1')) to.tabIndex = -1;
    to.focus({ preventScroll: true });
  }

  /* ---------- gravar, com Desfazer ---------- */
  function fail(e) {
    const mine = e && e.code === 'curvas';
    if (!mine) console.error('Trilha: equalizador', e);
    UI.toast(mine ? phrase(e.message) : 'Algo deu errado com as curvas. Tente de novo.', { key: 'eq', ms: 6000 });
  }
  // Grava as linhas novas e avisa. Devolve false se não deu, ou se nada mudou (same: o que dizer nesse caso).
  async function change(lines, why, msg, same = 'Já estava assim.') {
    const before = E.lines;
    try {
      if (!(await E.commit(lines, why))) return UI.toast(same, { key: 'eq' }), false;
    } catch (e) {
      return fail(e), false;
    }
    const ver = E.ver;
    UI.toast(msg, {
      key: 'eq',
      action: 'Desfazer',
      run: () => {
        if (E.ver !== ver) return UI.toast('As curvas mudaram depois disso. Para voltar atrás, use as cópias anteriores, na aba Arquivo.', { key: 'eq', ms: 7000 });
        E.commit(before, 'desfazer').then(() => UI.toast('Desfeito', { key: 'eq' }), fail);
      },
    });
    return true;
  }

  /* ---------- o alvo ---------- */
  // names: os artistas; who: todos os nomes por que uma regra pode chamar a música.
  function target(k) {
    const id = k.slice(2);
    if (k[0] === 'a') return { k, t: null, names: [id], who: [id], ...E.ofArtist(id) };
    if (k[0] === 'l') return group(k, id);
    const t = L.tracks.get(id);
    return t ? { k, t, names: L.artistsOf(t), who: E.namesOf(t), ...E.of(t) } : null;
  }
  // Uma lista (list) não tem regra dela: cada música tem a sua, ou nenhuma. name é a curva que todas usam, ou null se há
  // mais de uma; sum, [o nome de uma curva, em quantas ela toca], da mais usada para a menos; none, quantas não têm
  // regra; mine, quantas têm uma só delas.
  let marked = []; // as músicas marcadas quando a janela abriu
  const KIND = { album: 'Álbum', playlist: 'Playlist', genre: 'Gênero', sel: 'Músicas marcadas' };
  function group(k, ctx) {
    const r = ctx === 'sel' ? { ids: marked, src: { type: 'sel', name: KIND.sel } } : UI.resolve(ctx);
    const list = r ? [...new Set(r.ids)].map((id) => L.tracks.get(id)).filter(Boolean) : [];
    if (!list.length) return null;
    const its = list.map(E.of);
    const by = new Map();
    for (const { label } of its) by.set(label, (by.get(label) || 0) + 1);
    const curves = [...new Set(its.map((it) => it.name))];
    return {
      k, t: null, list, names: [], who: [], rule: null, kind: null, type: r.src.type, id: r.src.id, title: r.src.name,
      block: r.src.type === 'sel' ? C.PANEL : r.src.type === 'liked' ? r.src.name : `${KIND[r.src.type]} ${r.src.name}`,
      name: curves.length > 1 ? null : curves[0], curves, sum: [...by].sort((a, b) => b[1] - a[1]),
      none: its.filter((it) => !it.rule).length, mine: its.filter((it) => it.kind === 'song').length,
    };
  }
  const songOf = (t) => ({ artist: L.artistsOf(t)[0] || L.artistName(t), title: t.title, who: E.namesOf(t) });
  const songs = (n) => u.plural(n, 'música', 'músicas');
  const live = (g) => (g.list ? g.list.some((t) => t.id === P.current) : !!g.t && g.t.id === P.current);
  // Uma curva tocada na escolha e ainda não guardada: { k, name }. Na música que está tocando, já dá para ouvir.
  let pick = null;
  let allTiles = false;
  const pending = (g) => !!pick && pick.k === g.k;
  const chosen = (g) => (pending(g) ? pick.name : g.name);
  function unpick() {
    E.compare(false);
    if (!pick) return;
    pick = null;
    if (!ed) E.attempt(null);
  }

  /* ---------- a música, a curva dela e a escolha ---------- */
  function whoHTML(g) {
    if (g.list) {
      const cut = [...new Set(g.list.map((t) => L.coverOf(t)).filter(Boolean))].slice(0, 4);
      const art = g.type === 'album' ? UI.cover(cut[0], { hue: u.hueOf(g.title) }) : UI.mosaic(cut, u.hueOf(g.title));
      return `<div class="ez-who"><span class="ez-art">${art}</span><div><b>${esc(g.type === 'sel' ? songs(g.list.length) : g.title)}</b><span>${g.type === 'sel' ? KIND.sel : `${KIND[g.type] ? KIND[g.type] + ' · ' : ''}${songs(g.list.length)}`}</span></div></div>`;
    }
    if (!g.t) {
      const id = UI.artistId(g.names[0]);
      const a = id && L.artists.get(id);
      return `<div class="ez-who">${UI.cover(a && a.cover, { cls: 'round', hue: u.hueOf(g.names[0]), fb: a && a.cover0 })}<div><b>${esc(g.names[0])}</b><span>${a ? `Artista · ${u.plural(a.tracks.length, 'música', 'músicas')}` : 'Artista'}</span></div></div>`;
    }
    return `<div class="ez-who">${UI.cover(L.coverOf(g.t), { hue: u.hueOf(g.t.album), fb: g.t.cover })}<div><b>${esc(g.t.title)}</b><span>${esc(L.artistName(g.t))}</span></div></div>`;
  }
  // "9 com rock, 3 sem curva": o que toca nas músicas de uma lista.
  function sumText(g) {
    const few = g.sum.length > 4 ? g.sum.slice(0, 3) : g.sum;
    const rest = g.sum.slice(few.length).reduce((s, [, n]) => s + n, 0);
    const each = few.map(([label, n]) => `${n} ${label === 'Sem equalização' ? 'sem curva' : `com ${label === 'Curva própria' ? 'curva própria' : label}`}`);
    return names(rest ? [...each, `${rest} com outras`] : each);
  }
  const fromText = (g) =>
    g.list ? (g.name === null ? sumText(g) : g.none === g.list.length ? 'Nenhuma curva escolhida para estas músicas' : 'Em todas estas músicas') :
    g.kind === 'song' ? 'Escolhida para esta música' : g.kind === 'artist' ? `Escolhida para todas de ${names(g.rule.artists)}` : `Nenhuma curva escolhida para ${g.t ? 'esta música' : 'este artista'}`;
  // Ouvir com e sem a curva, no mesmo volume (som.js): sem isso, a mais alta das duas pareceria sempre a melhor.
  const abHTML = (off) =>
    `<div class="seg ez-ab" role="group" aria-label="Comparar no mesmo volume">${[['', 'Com a curva'], ['1', 'Sem a curva']].map(([v, text]) => `<button data-act="eq" data-key="bare" data-val="${v}" aria-pressed="${!!v === E.bare}"${off ? ' disabled' : ''}>${text}</button>`).join('')}</div>`;
  function curHTML(g) {
    const name = chosen(g);
    if (name === null) {
      return `<div class="ez-cur mix"><div class="ez-nm"><b>Curvas diferentes</b></div><p class="ez-from">${esc(fromText(g))}</p>${several(g.curves.slice(0, 12).map(gainsOf), 'As curvas destas músicas, juntas')}</div>`;
    }
    const trying = live(g) && E.trying;
    const heard = live(g) && !!E.now && !!E.now.real && (!!trying || E.now.name === name);
    const bare = heard && E.bare;
    const real = E.on ? C.scale(trying || gainsOf(name), E.pct) : ZERO;
    const flat = C.isFlat(real);
    const pre = C.preamp(real);
    const from = (pending(g) ? (trying ? 'Ouvindo, sem salvar ainda' : 'Escolha onde usar, para salvar') : fromText(g)) + (pre ? ' · toca mais baixo, para não distorcer' : '');
    // Comparando, a frase é outra, no mesmo lugar: com uma linha a menos, os botões andariam embaixo do dedo.
    const line = heard ? `<span${bare ? ' class="off"' : ''}>${esc(from)}</span><span${bare ? '' : ' class="off"'}>Tocando sem a curva, no mesmo volume</span>` : esc(from);
    const off = E.on ? '' : `<p class="ez-off">${icon('info')}<span>O equalizador está desligado.</span><button class="link" data-act="eq" data-key="on">Ligar</button></p>`;
    const label = E.labelOf(name);
    return `<div class="ez-cur${flat ? ' flat' : ''}${bare ? ' bare' : ''}"><div class="ez-nm"><b${label.length > 18 ? ' class="long"' : ''}>${esc(label)}</b>${name === C.FLAT ? '' : `<button class="ib" data-act="eq" data-key="edit" data-val="${esc(name)}" aria-label="Editar esta curva" title="Editar esta curva">${icon('edit')}</button>`}</div><p class="ez-from">${line}</p>${off}${graph(real, { pad: 5, min: 8, label: spoken(real) })}${columns(real)}${heard ? abHTML() : ''}</div>`;
  }
  // As curvas para escolher, cada uma com o desenho dela.
  function tilesHTML(g) {
    const name = chosen(g);
    const had = [g.name, name].filter(Boolean); // numa lista com curvas diferentes, nenhuma
    let list = [...new Set([C.FLAT, ...had.filter(isOwn), ...named()])];
    const cut = !allTiles && list.length > TILES;
    if (cut) list = [...new Set([C.FLAT, ...had, ...list])].slice(0, TILES);
    return `<div class="ez-tiles" role="group" aria-label="Curvas">${list
      .map((n) => `<button class="ez-tile" data-act="eq" data-key="pick" data-id="${esc(g.k)}" data-val="${esc(n)}" aria-pressed="${n === name}">${graph(gainsOf(n))}<span>${esc(E.labelOf(n))}</span></button>`)
      .join('')}${cut ? `<button class="ez-tile more" data-act="eq" data-key="tiles">${icon('more')}<span>Ver todas (${named().length})</span></button>` : ''}<button class="ez-tile more" data-act="eq" data-key="new" data-id="${esc(g.k)}">${icon('plus')}<span>Criar curva</span></button>${g.list ? `<button class="ez-tile more" data-act="eq" data-key="ai" data-id="${esc(g.k)}">${icon('spark')}<span>Pedir a uma IA</span></button>` : ''}</div>`;
  }
  // Onde usar a curva escolhida. A opção que já vale aparece com ✓.
  const inAll = (artist, name) => {
    const a = E.ofArtist(artist);
    return !!a.rule && a.name === name;
  };
  function useHTML(g) {
    const name = chosen(g);
    const btn = (key, on, text, main) => `<button class="btn${main && !on ? ' primary' : ''}" data-act="eq" data-key="${key}" data-id="${esc(g.k)}"${on ? ' aria-pressed="true"' : ''}${key === 'all' && g.names.length > 1 ? ' aria-haspopup="menu"' : ''}>${on ? icon('check') : ''}${esc(text)}</button>`;
    const title = `<h3>${name === C.FLAT ? 'Deixar sem equalização' : `Usar “${esc(E.labelOf(name))}” em`}</h3>`;
    const tip = `<p class="ez-tip">${live(g) && E.on ? 'Toque numa curva para ouvir. Ela só fica salva quando você escolher onde usar.' : 'Toque numa curva e escolha onde usar.'}`;
    if (g.list) {
      const n = g.list.length;
      if (!pending(g)) return `${tip}${['playlist', 'liked', 'genre'].includes(g.type) ? ' Vale para as que já estão aqui.' : ''}</p>`;
      const some = name !== C.FLAT && g.none && g.none < n; // as que ainda não têm nenhuma, sem mexer nas outras
      return `<div class="ez-use on">${title}<div class="row">${btn('many', false, n > 1 ? `Todas as ${n} músicas` : 'Esta música', true)}${some ? btn('rest', false, g.none > 1 ? `Só as ${g.none} sem curva` : 'Só a que está sem curva') : ''}</div></div>`;
    }
    let h = '';
    if (pending(g) || g.rule) {
      const one = g.t ? btn('song', g.kind === 'song' && g.name === name, 'Só esta música', pending(g)) : '';
      const all = g.names.length ? btn('all', g.names.every((n) => inAll(n, name)), g.names.length > 1 ? 'Todas de um artista…' : g.t ? 'Todas deste artista' : 'Todas as músicas', pending(g) && !g.t) : '';
      h = `<div class="ez-use${pending(g) ? ' on' : ''}">${title}<div class="row">${one}${all}</div></div>`;
    } else h = `${tip}</p>`;
    return h;
  }
  // Tirar a regra que vale agora, dizendo o que fica no lugar. inWin: na janela, também o caminho para a página.
  function footHTML(g, inWin) {
    let h = '';
    if (g.rule && !pending(g)) {
      const next = g.t ? C.pick(E.data.rules.filter((r) => r !== g.rule), g.who, g.t.title) : null;
      const text = g.kind === 'artist' ? `Tirar a curva ${g.rule.artists.length > 1 ? 'destes artistas' : 'do artista'}` : next ? `Voltar para ${next.song == null ? 'a do artista' : 'a outra regra dela'}: ${E.labelOf(next.curve)}` : 'Tirar a curva desta música';
      h += `<button class="link" data-act="eq" data-key="unrule" data-id="${esc(g.k)}">${esc(text)}</button>`;
    }
    if (g.list && g.mine && !pending(g)) h += `<button class="link" data-act="eq" data-key="unrule" data-id="${esc(g.k)}">Tirar a curva de ${songs(g.mine)}</button>`;
    return h + (inWin ? '<button class="link" data-act="eq" data-key="page">Abrir o equalizador</button>' : '');
  }

  /* ---------- a página ---------- */
  const onHTML = () => `<span class="ez-onl">${E.on ? 'Ligado' : 'Desligado'}</span><button class="sw" role="switch" data-act="eq" data-key="on" aria-checked="${E.on}" aria-label="Equalizador"></button>`;
  const TABS = [['agora', 'Agora'], ['curvas', 'Curvas'], ['arquivo', 'Arquivo']];
  const tabOf = () => (TABS.some(([id]) => id === UI.route.tab) ? UI.route.tab : 'agora');
  const page = () => (UI.route && UI.route.v === 'equalizador' ? $('#ez') : null);

  V.views.equalizador = () => {
    if (E.empty() && !E.data.errors.length) {
      return {
        title: 'Equalizador',
        html: `<div class="view" id="ez" data-none="1"><div class="empty big">${icon('eq')}<h1>Equalizador</h1><p>Dê a cada música o som que combina com ela. Você cria as curvas, diz em quais músicas ou artistas cada uma toca, e a Trilha troca sozinha.</p>
        <div class="row ez-start"><button class="btn primary" data-act="eq" data-key="paste">${icon('download')}Colar equalizações</button><button class="btn" data-act="eq" data-key="new">${icon('plus')}Criar curva</button></div>
        <p class="hint">Já tem suas curvas em texto, de outro app ou de outro aparelho? Cole tudo de uma vez.${L.tracks.size ? ' Se não tem, uma IA pode criar para você.' : ''}</p>${L.tracks.size ? '<button class="link" data-act="eq" data-key="ai">Pedir curvas a uma IA</button>' : ''}${E.copies.length ? '<button class="link" data-act="eq" data-key="copies">Ver cópias anteriores</button>' : ''}</div></div>`,
      };
    }
    const tab = tabOf();
    return {
      title: 'Equalizador',
      html: `<div class="view ez" id="ez"><div class="page-h"><div><h1>Equalizador</h1><p class="sub">Muda sozinho a cada música.</p></div><div class="ez-on" id="ez-on">${onHTML()}</div></div>
      <div class="seg" role="tablist" aria-label="Partes do equalizador">${TABS.map(([id, name]) => `<button role="tab" id="ez-t-${id}" data-act="eq" data-key="tab" data-val="${id}" aria-controls="ez-p" aria-selected="${id === tab}">${name}</button>`).join('')}</div>
      <div class="ez-p" id="ez-p" role="tabpanel" aria-labelledby="ez-t-${tab}">${panel(tab)}</div></div>`,
      mount: () => paint(),
    };
  };
  const panel = (tab) =>
    tab === 'agora'
      ? `<div class="ez-2"><section class="ez-box" id="ez-now"></section><section id="ez-pick"></section><section id="ez-int">${pctHTML()}</section><section id="ez-last"></section></div>`
      : tab === 'curvas'
        ? `<div class="ez-bar"><button class="btn primary" data-act="eq" data-key="create">${icon('plus')}Criar curva</button><button class="btn" data-act="eq" data-key="paste">${icon('download')}Colar equalizações</button></div>
          <label class="ez-q">${icon('search')}<input type="search" id="ez-q" placeholder="Curva, artista ou música" value="${esc(UI.route.q || '')}" autocomplete="off" spellcheck="false" aria-label="Buscar nas curvas e nas regras"></label>
          <section id="ez-cards"></section><section id="ez-rules"></section>`
        : '<div class="set" id="ez-file"></div>';
  function showTab(id) {
    const el = page();
    if (!el || !el.querySelector('#ez-p')) return UI.go({ v: 'equalizador', tab: id });
    unpick();
    UI.route.tab = id;
    for (const b of $$('.seg [role="tab"]', el)) b.setAttribute('aria-selected', String(b.dataset.val === id));
    const p = $('#ez-p');
    p.setAttribute('aria-labelledby', 'ez-t-' + id);
    p.innerHTML = panel(id);
    $('#main').scrollTop = 0;
    paint();
  }

  /* Agora */
  const pctHTML = () => `<div class="sec-h"><h2>Intensidade</h2><output id="ez-pct-n"></output></div>
    <div class="ez-pct"><button class="ib" data-act="eq" data-key="pct" data-val="-5" aria-label="Menos intensidade">${icon('minus')}</button><input class="range ez-r" type="range" id="ez-pct" min="0" max="150" step="5" aria-label="Intensidade das curvas"><button class="ib" data-act="eq" data-key="pct" data-val="5" aria-label="Mais intensidade">${icon('plus')}</button></div>
    <p class="muted">100% é a curva como foi feita. Menos suaviza, mais exagera. Vale para todas as músicas, neste aparelho.</p>`;
  function paintPct() {
    const el = $('#ez-pct');
    if (!el) return;
    if (+el.value !== E.pct) el.value = E.pct;
    fill(el, E.pct / 150, 0);
    el.setAttribute('aria-valuetext', E.pct + '%');
    $('#ez-pct-n').textContent = E.pct + '%';
  }
  function lastHTML() {
    const ids = [...new Set(L.history.map((h) => h.id))].filter((id) => L.tracks.has(id)).slice(0, 12);
    const rows = ids.map((id) => {
      const t = L.tracks.get(id);
      const it = E.of(t);
      return `<button class="ez-row" data-act="eq" data-key="open" data-val="t:${esc(id)}">${UI.cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover })}<span class="tx"><b>${esc(t.title)}</b><span>${esc(L.artistName(t))}</span></span><span class="cv${it.name === C.FLAT ? ' none' : ''}">${esc(it.name === C.FLAT ? 'Sem curva' : it.label)}</span></button>`;
    });
    return `<div class="sec-h"><h2>Últimas músicas</h2></div>${rows.length ? `<div class="ez-rows">${rows.join('')}</div>` : '<p class="muted">Nada tocou ainda.</p>'}`;
  }

  /* Curvas */
  // As próprias têm os valores escritos na regra de uma música (ou de um artista) e por isso não têm nome. Elas são
  // contadas ao lado das que têm nome, e um toque na conta troca os cartões (UI.route.own).
  const ownRules = () => E.data.rules.filter((r) => isOwn(r.curve));
  let allRules = false; // a lista inteira, depois de “Mostrar todas”
  const nothing = () => `<p class="muted">Nada encontrado para “${esc((UI.route.q || '').trim())}”.</p>`;
  const onlyOwn = () => !!UI.route.own && E.data.rules.some((r) => isOwn(r.curve)); // a última própria saiu: voltam as com nome
  const allRow = (n) => `<div class="row ez-all"><button class="btn" data-act="eq" data-key="rules">Mostrar todas (${u.num(n)})</button></div>`;
  const short = (list, q) => (!allRules && !q && list.length > ROWS + 20 ? list.slice(0, ROWS) : list);
  // Um toque no cartão edita a curva. menu: a ação dos três pontos ('curve' ou 'rule'), e val, com o quê.
  const cardHTML = (name, title, sub, menu, val, away) => {
    const on = E.on && E.now && E.now.track && E.now.name === name;
    return `<div class="ez-card${on ? ' on' : ''}${away ? ' away' : ''}"><button class="ez-go" data-act="eq" data-key="edit" data-val="${esc(name)}" aria-label="Editar ${esc(title)}">${graph(gainsOf(name))}<b>${esc(title)}</b><span>${on ? 'tocando agora' : esc(sub)}</span></button><button class="ib" data-act="eq" data-key="${menu}" data-val="${esc(val)}" aria-haspopup="menu" aria-label="Mais opções de ${esc(title)}">${icon('more')}</button></div>`;
  };
  function curvesHTML(q) {
    const uses = E.usage();
    const own = ownRules();
    const all = named();
    const head = (title, n, of, other, text) =>
      `<div class="sec-h ez-h"><h2>${title}</h2><span class="muted">${q ? `${n}<i> de ${of}</i>` : of}</span>${other ? `<button class="more" data-act="eq" data-key="kind"><span>${u.num(other)} <i>${other === 1 ? 'curva' : 'curvas'} </i>${text}</span>${icon('right')}</button>` : ''}</div>`;
    if (onlyOwn()) {
      const list = q ? own.filter((r) => C.norm(`${r.artists.join(' ')} ${r.title}`).includes(q)) : own;
      const see = short(list, q);
      const card = (r) => {
        const who = names(r.artists);
        return cardHTML(r.curve, r.song == null ? who : r.title, r.song == null ? 'todas as músicas' : who, 'rule', r.line, !(uses.get(r.line) || []).length);
      };
      return `${head('Curvas próprias', list.length, own.length, all.length, 'com nome')}${q ? '' : '<p class="muted ez-note">Cada uma foi feita para uma música, ou para um artista, e só vale ali.</p>'}${list.length ? `<div class="ez-cards">${see.map(card).join('')}</div>${see.length < list.length ? allRow(list.length) : ''}` : nothing()}`;
    }
    const count = new Map(); // curva → [regras, músicas da biblioteca]
    for (const r of E.data.rules) {
      const c = count.get(r.curve) || count.set(r.curve, [0, 0]).get(r.curve);
      c[0]++;
      c[1] += (uses.get(r.line) || []).length;
    }
    const list = all.filter((n) => !q || C.norm(n).includes(q));
    if (q && !list.length) return ''; // o que a busca achou está nas regras, embaixo
    const sub = (n) => {
      const [rules, songs] = count.get(n) || [0, 0];
      return songs ? u.plural(songs, 'música', 'músicas') : rules ? u.plural(rules, 'regra', 'regras') : 'sem uso';
    };
    return `${head('Curvas com nome', list.length, all.length, own.length, own.length === 1 ? 'própria' : 'próprias')}${list.length ? `<div class="ez-cards">${list.map((n) => cardHTML(n, n, sub(n), 'curve', n)).join('')}</div>` : '<p class="muted">Nenhuma curva com nome ainda.</p>'}`;
  }
  function rulesHTML(q) {
    if (onlyOwn()) return '';
    const uses = E.usage();
    const all = E.data.rules;
    const hit = (r) => C.norm(`${r.artists.join(' ')} ${r.title} ${E.labelOf(r.curve)} ${r.block === C.PANEL ? '' : r.block}`).includes(q);
    const list = q ? all.filter(hit) : all;
    const see = short(list, q);
    const head = `<div class="sec-h ez-h"><h2>Onde cada curva toca</h2><span class="muted">${q ? `${list.length} de ${all.length}` : all.length}</span></div>`;
    if (!all.length && !q) return `${head}<p class="muted">Nenhuma ainda. Numa música, abra o menu ⋯ e toque em “Equalização…” para escolher a curva dela ou a de todas do artista.</p>`;
    if (!list.length) return named().some((n) => C.norm(n).includes(q)) ? '' : nothing();
    let block = null;
    let h = `${head}${q ? '' : '<p class="muted ez-note">A curva da música vale mais que a do artista. Se duas servem, vale a de cima.</p>'}<div class="ez-rows">`;
    for (const r of see) {
      if (r.block !== block) {
        block = r.block;
        if (block) h += `<h3>${esc(block === C.PANEL ? 'Escolhas feitas aqui' : block)}</h3>`;
      }
      const ids = uses.get(r.line) || [];
      const who = names(r.artists);
      let art;
      if (r.song == null) {
        const a = L.artists.get(UI.artistId(r.artists[0]));
        art = UI.cover(a && a.cover, { cls: 'round', hue: u.hueOf(r.artists[0]), fb: a && a.cover0 });
      } else {
        const t = L.tracks.get(ids[0]);
        art = UI.cover(t ? L.coverOf(t) : null, { hue: u.hueOf(t ? t.album : r.title), fb: t && t.cover });
      }
      const sub = r.song == null ? `Todas as músicas${ids.length ? ` (${u.num(ids.length)})` : ''}` : who;
      h += `<button class="ez-row${ids.length ? '' : ' away'}" data-act="eq" data-key="rule" data-val="${r.line}" aria-haspopup="menu">${art}<span class="tx"><b>${esc(r.song == null ? who : r.title)}</b><span>${esc(sub)}</span></span><span class="cv${r.curve === C.FLAT ? ' none' : ''}">${esc(E.labelOf(r.curve))}</span>${icon('more')}</button>`;
    }
    return `${h}</div>${see.length < list.length ? allRow(list.length) : ''}`;
  }

  /* Arquivo */
  const total = (n) => `${u.plural(n.curves, 'curva', 'curvas')}${n.own ? ` com nome, ${u.plural(n.own, 'própria', 'próprias')}` : ''} e ${u.plural(n.rules, 'regra', 'regras')}`;
  const HOWTO = `curva rock = +4 +3 +1 0 -1 0 +1 +2 +3 +3
Trio Garoa | Garoa Fina | rock
Maré Alta | * | rock
Trio Garoa; Maré Alta | Duas Marés | -2 0 0 0 +1 +1 0 0 -1 0
Banda Lume | Voz e Violão | plano

# ===== Para dormir =====
curva calma = 0 0 0 0 0 -1 -2 -3 -4 -4
Ana Lume | * | calma

excluir curva antiga
excluir Trio Garoa | Outra Música`;
  function fileHTML() {
    const bad = E.data.errors;
    const row = (title, text, btns) => `<div class="set-row"><div><b>${title}</b><p class="d">${text}</p></div><div class="row">${btns}</div></div>`;
    const b = (key, ic, text, cls = '') => `<button class="btn${cls}" data-act="eq" data-key="${key}">${icon(ic)}${text}</button>`;
    return `${bad.length ? `<div class="note ez-bad">${icon('info')}<p><strong>${bad.length === 1 ? 'Uma linha do arquivo tem problema' : `${bad.length} linhas do arquivo têm problema`}</strong>${esc(bad.slice(0, 4).map((e) => `Linha ${e.line}: ${e.msg}`).join('; '))}${bad.length > 4 ? '…' : ''}.</p>${b('file', 'edit', 'Corrigir')}</div>` : ''}
      <section>${row('Colar equalizações', 'Junta um texto às curvas daqui: troca o que já existe e acrescenta o resto. Você vê o que vai mudar antes de aplicar.', b('paste', 'download', 'Colar', ' primary'))}
      ${L.tracks.size ? row('Pedir curvas a uma IA', 'A Trilha escreve o pedido com as suas músicas. Você leva à IA que preferir e cola a resposta aqui.', b('ai', 'spark', 'Pedir')) : ''}
      ${row('Levar as curvas para outro lugar', `${total(C.count(E.lines))}. O texto pode ser colado em outro aparelho ou no app de onde ele veio.${V.sync.pairs.length ? ' Nos aparelhos conectados a este, as curvas já chegam sozinhas.' : ''}`, b('copy', 'copy', 'Copiar') + (canShare() ? b('share', 'upload', 'Compartilhar') : '') + b('save', 'file', 'Salvar arquivo'))}</section>
      <section>${row('Editar o arquivo inteiro', 'O texto com todas as curvas e regras, para mudar à mão.', b('file', 'edit', 'Editar'))}
      ${row('Restaurar cópia anterior', E.copies.length ? `Antes de cada mudança, a Trilha guarda como estava: ${E.copies.length === 1 ? 'há uma cópia' : `há ${E.copies.length} cópias`}.` : 'Antes de cada mudança, a Trilha guarda como estava. Ainda não há cópias.', E.copies.length ? b('copies', 'clock', 'Ver cópias') : '')}</section>
      <section><details class="ez-how"><summary>Como escrever o texto${icon('right')}</summary><pre tabindex="0" role="region" aria-label="Exemplo do texto">${esc(HOWTO)}</pre>
        <ul><li>Uma curva tem 10 valores, do som mais grave (31 Hz) ao mais agudo (16 kHz), de −15 a +15.</li><li>Uma regra é <b>Artista | Música | curva</b>. No lugar da música, <b>*</b> vale para todas do artista. No lugar da curva dá para escrever os 10 valores, ou <b>plano</b> para deixar sem equalização.</li><li>Vários artistas vão separados por ponto e vírgula: basta um deles bater. Maiúsculas e acentos não fazem diferença.</li><li>Versões como (feat.), Ao Vivo, Radio Edit, Mono e Explicit usam a curva da música. Remix e Deluxe usam a do artista.</li><li>Linhas com # são comentários, e <b># ===== Título =====</b> abre um bloco.</li><li>As linhas com <b>excluir</b> só funcionam num texto colado.</li></ul></details></section>
      <section>${row('Apagar todas as curvas', 'Todas as músicas voltam a tocar sem equalização. A cópia anterior continua guardada.', b('wipe', 'trash', 'Apagar todas', ' danger'))}</section>`;
  }

  /* ---------- pintar ---------- */
  function paint() {
    paintBar();
    if (win) paintWin();
    if (ed) paintHear();
    const el = page();
    if (!el) return;
    if (!!el.dataset.none !== (E.empty() && !E.data.errors.length)) return UI.refresh(); // apareceu a primeira curva, ou saiu a última
    if (el.dataset.none) return;
    put($('#ez-on'), onHTML());
    const tab = tabOf();
    if (tab === 'agora') {
      const g = P.current ? target('t:' + P.current) : null;
      put($('#ez-now'), g ? whoHTML(g) + curHTML(g) : `<div class="ez-idle">${icon('note')}<p>Nada tocando. Toque uma música para ver e trocar a curva dela.</p></div>`);
      put($('#ez-pick'), g ? `<div class="sec-h"><h2>Trocar a curva</h2></div>${tilesHTML(g)}${useHTML(g)}<div class="ez-foot">${footHTML(g)}</div>` : '');
      paintPct();
      put($('#ez-last'), lastHTML());
    } else if (tab === 'curvas') {
      const q = C.norm(UI.route.q || '');
      put($('#ez-cards'), curvesHTML(q));
      put($('#ez-rules'), rulesHTML(q));
    } else {
      const open = $('#ez-file details') && $('#ez-file details').open;
      put($('#ez-file'), fileHTML());
      if (open) $('#ez-file details').open = true;
    }
  }
  // O player: o botão da barra, a etiqueta de "Tocando agora" e a do Modo CD, que só aparece quando há o que dizer.
  function paintBar() {
    const n = E.now;
    const t = n && n.track;
    const acting = !!(n && n.real) && !E.bare;
    const say = !t ? '' : !E.on ? 'equalizador desligado' : E.bare ? 'sem a curva, para comparar' : E.trying ? 'experimentando' : acting ? n.label : 'sem curva';
    const b = $('#b-eq');
    b.setAttribute('aria-pressed', String(acting));
    b.setAttribute('aria-label', say ? `Equalização: ${say}` : 'Equalizador');
    b.title = (say ? `Equalização: ${say}` : 'Equalizador') + (E.empty() ? '' : ` (E ${E.on ? 'desliga' : 'liga'})`);
    for (const el of [$('#np-eq'), $('#fx-eq')]) {
      el.hidden = !t || E.empty() || (el.id === 'fx-eq' && !acting && !E.trying && !E.bare);
      if (el.hidden) continue;
      put(el, `${icon('eq')}<span>${esc(!E.on ? 'Desligado' : E.bare ? 'Sem a curva' : E.trying ? 'Experimentando' : acting ? n.label : 'Sem curva')}</span>`);
      el.classList.toggle('on', acting);
      el.setAttribute('aria-label', `Equalização: ${say}`);
    }
  }
  const sayOf = (t) => {
    const it = E.of(t);
    return !it.rule ? 'Sem curva' : `${it.label} (${it.kind === 'song' ? 'escolhida para esta música' : 'de todas do artista'})`;
  };

  V.on('eq', paint);
  V.on('track', () => {
    if (ed && ed.hear) E.attempt(ed.gains.slice()); // o editor continua ouvindo a curva dele na música que entrou
    // Com uma curva tocada e ainda não salva, a janela continua na música em que a pessoa estava escolhendo.
    if (win && win.follow && P.current && !(pick && pick.k === win.k)) win.k = 't:' + P.current;
    if (pick && !(win && win.k === pick.k)) pick = null;
    // A curva que se experimenta numa lista continua na próxima música dela.
    const g = pick && pick.k[0] === 'l' && !ed && E.on ? target(pick.k) : null;
    if (g && live(g)) E.attempt(gainsOf(pick.name));
    paint();
  });
  V.on('state', () => ed && paintHear());
  V.on('listen', () => page() && tabOf() === 'agora' && put($('#ez-last'), lastHTML()));
  V.on('view', (r) => r.v !== 'equalizador' && !win && unpick());
  V.on('library', () => win && (target(win.k) ? paintWin() : win.done(null)));

  $('#view').addEventListener('input', (e) => {
    if (e.target.id === 'ez-pct') E.setPct(+e.target.value);
    if (e.target.id === 'ez-q') {
      UI.route.q = e.target.value;
      search();
    }
  });
  const search = u.debounce(() => page() && tabOf() === 'curvas' && paint(), 120);

  /* ---------- a janela de uma música, de um artista ou de uma lista ---------- */
  let win = null; // { k, box, done, follow (acompanha a música que toca) }
  function paintWin() {
    const g = target(win.k);
    if (!g) return;
    const at = (p) => win.box.querySelector(`[data-p="${p}"]`);
    put(at('who'), whoHTML(g));
    put(at('cur'), curHTML(g));
    put(at('tiles'), tilesHTML(g));
    put(at('use'), useHTML(g));
    put(at('foot'), footHTML(g, true));
  }
  // ids: as músicas marcadas, para o alvo 'l:sel'.
  function open(k, follow = false, ids = null) {
    if (ids) marked = ids;
    const g = target(k);
    if (!g) return;
    unpick();
    allTiles = false;
    return UI.dialog({
      title: 'Equalização',
      cls: 'ez-win',
      focus: chosen(g) === null ? '.ez-tile' : '.ez-tile[aria-pressed="true"]',
      body: `<div class="ez-wh"><div data-p="who">${whoHTML(g)}</div><button class="ib" data-act="eq" data-key="close" aria-label="Fechar">${icon('x')}</button></div><div class="ez-box" data-p="cur">${curHTML(g)}</div><div data-p="tiles">${tilesHTML(g)}</div><div data-p="use">${useHTML(g)}</div><div class="ez-foot" data-p="foot">${footHTML(g, true)}</div>`,
      onOpen: (box, done) => {
        win = { k, box, done, follow };
        paintWin();
      },
    }).then((v) => {
      win = null;
      unpick();
      // A janela da faixa também pode ter vindo de Procurar, que cobriria a página.
      if (v === 'page') UI.leaveTo('equalizador');
    });
  }

  /* ---------- escolher ---------- */
  function choosePick(k, name) {
    const g = target(k);
    if (!g) return;
    if (name === g.name) return unpick(), paint(); // a que já vale: nada para salvar
    pick = { k, name };
    // Na música que toca, a curva já soa: a pessoa ouve antes de escolher onde usar.
    if (live(g) && E.on) E.attempt(gainsOf(name));
    paint();
  }
  async function use(g, all, artist) {
    const name = chosen(g);
    let lines;
    try {
      lines = C.choose(E.lines, artist, all ? '' : g.t.title, name, all, all ? artist : g.who);
    } catch (e) {
      return fail(e);
    }
    const label = E.labelOf(name);
    const flat = name === C.FLAT;
    const what = all ? `Todas de ${artist} ${flat ? 'tocam sem equalização' : `usam “${label}”`}.` : `“${g.t.title}” ${flat ? 'toca sem equalização' : `usa “${label}”`}.`;
    // A escolha que valia só para esta música continua na frente da do artista: é melhor avisar.
    const own = all && g.kind === 'song' && g.name !== name ? ' Esta música continua com a curva dela.' : '';
    pick = null;
    E.trying = null; // a curva experimentada vira a da música na mesma mudança, sem passar pela antiga
    if (!(await change(lines, 'escolha', what + own))) E.apply();
    if (win) win.done(null); // a janela era para isto
  }
  // A curva escolhida em cada música de uma lista. some: só nas que ainda não têm nenhuma.
  async function useMany(g, some) {
    const name = chosen(g);
    const list = some ? g.list.filter((t) => !E.of(t).rule) : g.list;
    let lines;
    try {
      lines = C.chooseMany(E.lines, list.map(songOf), name, g.block);
    } catch (e) {
      return fail(e);
    }
    pick = null;
    E.trying = null;
    if (!(await change(lines, 'escolha', `${songs(list.length)}: ${name === C.FLAT ? 'sem equalização' : `“${E.labelOf(name)}”`}.`))) E.apply();
    if (win) win.done(null);
  }
  function unrule(g) {
    if (g.list) return change(C.dropMany(E.lines, g.list.map(songOf)), 'excluir', `${g.mine > 1 ? `${g.mine} músicas não têm mais uma curva só delas` : 'Uma música não tem mais uma curva só dela'}.`);
    let lines;
    try {
      lines = C.drop(E.lines, C.dropRule(E.lines, g.rule.line, E.lines[g.rule.line - 1]));
    } catch (e) {
      return fail(e);
    }
    return change(lines, 'excluir', g.kind === 'song' ? `“${g.t.title}” não tem mais uma curva só dela.` : `${names(g.rule.artists)}: a curva do artista saiu.`);
  }

  /* ---------- excluir ---------- */
  const TAKES = 'vale a próxima regra que servir, ou a música toca sem equalização';
  function ask(title, body, ok) {
    return UI.dialog({ title, body, actions: [{ label: 'Cancelar', value: false }, { label: ok, value: true, danger: true }] }).then(Boolean);
  }
  async function dropCurve(name) {
    let plan;
    try {
      plan = C.dropCurve(E.lines, name);
    } catch (e) {
      return fail(e), false;
    }
    const n = plan.uses.length;
    const list = n ? `<ul class="ez-uses">${plan.uses.slice(0, 8).map((x) => `<li>${esc(x)}</li>`).join('')}${n > 8 ? `<li>e mais ${n - 8}</li>` : ''}</ul>` : '';
    const text = plan.own
      ? `A regra sai junto com os valores dela. Depois, ${TAKES}.`
      : !n
        ? 'Nenhuma regra usa esta curva.'
        : `${n === 1 ? 'Esta regra usa a curva e também sai' : `Estas ${n} regras usam a curva e também saem`}. Nessas músicas, ${TAKES}.`;
    if (!(await ask(plan.own ? 'Excluir esta regra?' : `Excluir a curva “${plan.label}”?`, `<p>${esc(text)}</p>${list}`, 'Excluir'))) return false;
    try {
      plan = C.dropCurve(E.lines, name); // o texto pode ter mudado enquanto a pergunta estava aberta
      return change(C.drop(E.lines, plan), 'excluir', plan.own ? 'Regra excluída' : `Curva “${name}” excluída`);
    } catch (e) {
      return fail(e), false;
    }
  }
  async function dropRule(r) {
    const text = E.lines[r.line - 1];
    if (!(await ask('Excluir esta regra?', `<p><b>${esc(C.ruleLabel(text))}</b></p><p>Depois, ${esc(TAKES)}.</p>`, 'Excluir'))) return;
    try {
      const line = E.lines[r.line - 1] === text ? r.line : E.lines.indexOf(text) + 1;
      await change(C.drop(E.lines, C.dropRule(E.lines, line, text)), 'excluir', 'Regra excluída');
    } catch (e) {
      fail(e);
    }
  }

  /* ---------- menus ---------- */
  function curveMenu(el, name) {
    UI.menu(el, [
      { label: 'Editar', icon: 'edit', run: () => void edit({ name }) },
      { label: 'Criar outra a partir desta', icon: 'copy', run: () => void edit({ gains: gainsOf(name) }) },
      { label: 'Mudar o nome…', icon: 'lines', run: () => void rename(name) },
      '-',
      { label: 'Excluir…', icon: 'trash', danger: true, run: () => void dropCurve(name) },
    ], name);
  }
  function ruleMenu(el, line) {
    const r = E.data.rules.find((x) => x.line === line);
    if (!r) return;
    const text = E.lines[line - 1];
    const ids = E.usage().get(line) || [];
    const to = (curve) => () => {
      try {
        void change(C.repoint(E.lines, line, text, curve), 'escolha', `${r.song == null ? `Todas de ${names(r.artists)}` : `“${r.title}”`}: ${E.labelOf(curve) === 'Sem equalização' ? 'sem equalização' : `“${curve}”`}.`);
      } catch (e) {
        fail(e);
      }
    };
    const artist = r.song == null && UI.artistId(r.artists[0]);
    UI.menu(el, [
      { head: C.ruleLabel(text) },
      { label: 'Trocar a curva', icon: 'eq', sub: () => [C.FLAT, ...named()].map((n) => ({ label: E.labelOf(n), icon: 'eq', on: n === r.curve, run: to(n) })) },
      ...(r.curve === C.FLAT ? [] : [{ label: isOwn(r.curve) ? 'Editar a curva dela' : `Editar “${r.curve}”`, icon: 'edit', run: () => void edit({ name: r.curve }) }]),
      ...(ids.length ? [{ label: r.song == null ? 'Tocar as músicas' : 'Tocar', icon: 'play', run: () => (artist ? UI.playCtx('artist:' + artist) : P.playContext(ids, 0, null)) }] : []),
      '-',
      { label: 'Excluir…', icon: 'trash', danger: true, run: () => void dropRule(r) },
    ], 'Regra');
  }
  async function rename(name) {
    const to = await askName({ title: 'Mudar o nome da curva', value: name, ok: 'Salvar', free: name });
    if (!to || to.name === name) return;
    try {
      await change(C.rename(E.lines, name, to.name), 'curva', `“${name}” agora se chama “${to.name}”.`);
    } catch (e) {
      fail(e);
    }
  }

  /* ---------- dar um nome ---------- */
  // Pergunta o nome (que vira letras minúsculas, sem acento e com hífen) e, numa curva nova, onde usar (places:
  // [{ label, artist, title, who, all }]). free: um nome que pode se repetir (o da própria curva).
  function askName({ title, value = '', ok, places = [], free = null }) {
    let place = 0;
    const read = (box) => C.slug(box.querySelector('#ez-name').value);
    const wrong = (s) => (!s ? null : s === C.FLAT ? '“plano” é o nome de quem toca sem equalização. Escolha outro.' : s !== free && E.data.curves.has(s) ? `Já existe uma curva chamada “${s}”.` : '');
    const result = (box) => ({ name: read(box), place: places[place] || null });
    return UI.dialog({
      title,
      cls: 'ez-ask',
      body: `<input class="field" id="ez-name" maxlength="40" placeholder="Ex.: rock-pesado" value="${esc(value)}" aria-label="Nome da curva" aria-describedby="ez-name-h" autocomplete="off" autocapitalize="off" spellcheck="false"><p class="ez-hint" id="ez-name-h" role="status"></p>${
        places.length > 1 ? `<h3>Onde usar</h3><div class="ez-places" role="group" aria-label="Onde usar">${places.map((p, i) => `<button class="choice" data-p="${i}" aria-pressed="${i === 0}"><span>${esc(p.label)}</span></button>`).join('')}</div>` : ''
      }`,
      actions: [{ label: 'Cancelar', value: null }, { label: ok, primary: true, value: result }],
      onOpen: (box, done) => {
        const inp = box.querySelector('#ez-name');
        const main = box.querySelector('.btn.primary');
        const check = () => {
          const s = read(box);
          const bad = wrong(s);
          main.disabled = bad !== '';
          box.querySelector('#ez-name-h').textContent = bad || (s && s !== inp.value.trim() ? `Vai se chamar ${s}.` : inp.value.trim() && !s ? 'Use letras ou números no nome.' : '');
        };
        inp.select();
        check();
        inp.addEventListener('input', check);
        inp.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' || e.isComposing) return;
          e.preventDefault(); // senão a mesma tecla aciona o botão que recebe o foco quando esta janela fecha
          if (!main.disabled) done(result(box));
        });
        box.addEventListener('click', (e) => {
          const b = e.target.closest('[data-p]');
          if (!b) return;
          place = +b.dataset.p;
          for (const x of $$('[data-p]', box)) x.setAttribute('aria-pressed', String(x === b));
        });
      },
    });
  }

  /* ---------- o editor ---------- */
  // { name (null: curva nova), line (o texto dela no arquivo ao abrir), gains, start, k (de quem ela pode ser),
  //   hear (tocando na música, sem salvar), past (para desfazer), last, box, done, top (quantos dB o desenho mostra),
  //   grab (o ponto do desenho que está na mão: bindGraph) }
  let ed = null;
  const dirty = () => C.fmtGains(ed.gains) !== C.fmtGains(ed.start);
  const lineOf = (name) => (E.data.info.has(name) ? E.lines[E.data.info.get(name).line - 1] : null);

  function edit({ name = null, gains = null, k = '' } = {}) {
    if (ed) return;
    if (name && !E.data.info.has(name)) return;
    const hold = pick && win ? { ...pick } : null; // voltando do editor, a janela continua na mesma escolha
    pick = null;
    const start = (name ? gainsOf(name) : gains || ZERO).slice();
    ed = { name, line: name && lineOf(name), gains: start.slice(), start, k: k || (P.current ? 't:' + P.current : ''), hear: E.on && P.isPlaying(), past: [], last: null };
    const own = name && isOwn(name);
    const rules = name && !own ? E.data.rules.filter((r) => r.curve === name).length : 0;
    const title = !name ? 'Curva nova' : own ? 'Curva própria' : name;
    const sub = !name ? 'Ajuste e salve com um nome' : own ? E.data.info.get(name).label : rules ? `Usada em ${u.plural(rules, 'regra', 'regras')}` : 'Sem uso ainda';
    const band = (i) => `<div class="ez-b" data-b="${i}"><span class="hz" id="ez-hz-${i}">${HZ[i]}</span><button class="ib" data-e="less" aria-label="Diminuir ${HZ[i]}">${icon('minus')}</button><input class="range ez-r" type="range" min="-${C.MAX}" max="${C.MAX}" step="0.5" aria-labelledby="ez-hz-${i}"><button class="ib" data-e="more" aria-label="Aumentar ${HZ[i]}">${icon('plus')}</button><output></output></div>`;
    let unfit = () => {};
    return UI.dialog({
      title,
      cls: 'ez-ed',
      focus: '.ez-r',
      body: `<div class="ez-eh"><button class="ib" data-e="close" aria-label="Fechar">${icon('x')}</button><div class="ez-et"><b>${esc(title)}</b><span>${esc(sub)}</span></div><button class="btn primary" data-e="save">Salvar</button></div>
        <div class="ez-eb"><div class="ez-hear"></div><div class="ez-view"><div class="ez-eg" title="${UI.FINE ? 'Arraste um ponto para cima ou para baixo' : ''}"></div>${ranges}</div>
        <div class="ez-bands" role="group" aria-label="Faixas, do grave ao agudo">${C.BANDS.map((_, i) => band(i)).join('')}</div>
        <div class="ez-tools"><button class="btn sm" data-e="undo">${icon('undo')}Desfazer</button><button class="btn sm" data-e="zero">Zerar</button>${name ? `<button class="btn sm" data-e="as">${icon('copy')}Salvar como nova</button><button class="btn sm ghost danger" data-e="drop">${icon('trash')}Excluir</button>` : ''}</div></div>`,
      hold: () => (dirty() ? leave : null),
      onEsc: () => !!ed.grab && (ed.grab.back(), true), // com um ponto na mão, o Esc só o devolve
      onOpen: (box, done) => {
        ed.box = box;
        ed.done = done;
        unfit = fit(box);
        bindEditor(box);
        bindGraph(box.querySelector('.ez-eg'));
        paintHear();
        paintEditor();
        E.attempt(ed.hear ? ed.gains.slice() : null); // sem ouvir, sai também a curva que a janela experimentava
      },
    }).then((v) => {
      ed = null;
      window.removeEventListener('pointerup', stopHold);
      unfit();
      if (hold && win && win.k === hold.k && !v) choosePick(hold.k, hold.name);
      else E.attempt(null);
      paint();
    });
  }
  // O teclado do celular cobre a parte de baixo sem mudar o tamanho da página (como em montar.js): a janela de
  // tela inteira acompanha a parte que sobra. Devolve a função que para de acompanhar.
  function fit(box) {
    const vv = window.visualViewport;
    if (!vv) return () => {};
    const to = () => box.style.setProperty('--vh', vv.height + 'px');
    vv.addEventListener('resize', to);
    return () => vv.removeEventListener('resize', to);
  }

  function paintEditor() {
    const { box, gains, grab } = ed;
    const f = document.activeElement;
    // Enquanto um ponto ou um controle está na mão, a escala não encolhe: a linha andaria sozinha.
    ed.top = reach(ed.drag && ed.top ? ed.top : 12, trace(gains));
    const dot = (hz, i) => `<i class="ez-dot${grab && grab.b === i ? ' on' : ''}" style="left:${5 + 10 * i}%;top:${spot(C.response(gains, hz), ed.top).toFixed(2)}%"></i>`;
    box.querySelector('.ez-eg').innerHTML = `${graph(gains, { pad: 5, min: ed.top, label: spoken(gains) })}<span aria-hidden="true">${C.BANDS.map(dot).join('')}${grab ? `<b class="ez-say${grab.b < 5 ? ' r' : ''}">${HZ[grab.b]}<i>${num(gains[grab.b])}</i></b>` : ''}</span>`;
    for (const el of $$('.ez-b', box)) {
      const g = gains[+el.dataset.b];
      const r = el.querySelector('input');
      if (+r.value !== g) r.value = g;
      r.setAttribute('aria-valuetext', num(g));
      fill(r, (g + C.MAX) / (2 * C.MAX), 0.5);
      el.classList.toggle('set', !!g);
      el.querySelector('output').textContent = num(g);
      el.querySelector('[data-e="less"]').disabled = g <= -C.MAX;
      el.querySelector('[data-e="more"]').disabled = g >= C.MAX;
    }
    box.querySelector('[data-e="undo"]').disabled = !ed.past.length;
    box.querySelector('[data-e="zero"]').disabled = C.isFlat(gains);
    box.querySelector('[data-e="save"]').disabled = ed.name ? !dirty() : C.isFlat(gains);
    // Um botão que acaba de se desativar perde o foco, e as teclas junto: passa para o controle da faixa ou para a janela.
    if (f && f.disabled && box.contains(f)) ((f.closest('.ez-b') && f.closest('.ez-b').querySelector('input')) || box).focus({ preventScroll: true });
  }
  // Ouvir a curva na música que toca, sem salvar.
  function paintHear() {
    const el = ed.box && ed.box.querySelector('.ez-hear');
    if (!el) return;
    const t = L.tracks.get(P.current);
    if (!t) return put(el, '<p class="muted">Toque uma música para ouvir a curva enquanto ajusta.</p>');
    if (!E.on) return put(el, '<p class="muted">O equalizador está desligado.</p><button class="btn sm" data-key="on" data-e="on">Ligar para ouvir</button>');
    const playing = P.isPlaying();
    put(el, `<button class="ib" data-key="play" data-act="toggle" aria-label="${playing ? 'Pausar' : 'Tocar'}">${icon(playing ? 'pause' : 'play')}</button><div class="tx"><b>${esc(t.title)}</b><span id="ez-hl">Ouvir enquanto ajusto</span></div>${abHTML(!ed.hear || !E.now || !E.now.real)}<button class="sw" role="switch" data-key="hear" data-e="hear" aria-checked="${ed.hear}" aria-labelledby="ez-hl"></button>`);
  }
  // Guarda como estava, para desfazer: um arrasto inteiro é um passo só, e toques seguidos na mesma faixa também.
  function mark(b) {
    const now = Date.now();
    const same = ed.last && ed.last.b === b && (ed.drag || now - ed.last.at < 900);
    if (!same) ed.past = [...ed.past.slice(-99), ed.gains.slice()];
    ed.last = { b, at: now };
  }
  function setBand(b, g) {
    g = u.clamp(Math.round(g * 2) / 2, -C.MAX, C.MAX) || 0;
    if (g === ed.gains[b]) return;
    mark(b);
    ed.gains[b] = g;
    changed();
  }
  function changed() {
    paintEditor();
    if (ed.hear) E.attempt(ed.gains.slice());
  }
  // Os pontos do desenho: arrastar para cima ou para baixo, em qualquer lugar da coluna de uma faixa, muda o valor dela
  // tanto quanto o ponto anda. Quem usa o teclado ou um leitor de tela tem os controles, logo embaixo.
  function bindGraph(el) {
    el.addEventListener('mousedown', (e) => e.preventDefault()); // o foco fica no controle da faixa
    el.addEventListener('pointerdown', (e) => {
      if (ed.grab || e.button || !e.isPrimary || (e.pointerType !== 'mouse' && getComputedStyle(el).touchAction !== 'none')) return;
      const r = el.getBoundingClientRect();
      const b = u.clamp(Math.floor(((e.clientX - r.left) / r.width) * 10), 0, 9);
      const was = { gains: ed.gains.slice(), past: ed.past };
      const y = e.clientY;
      const db = ed.top / (0.47 * r.height); // quantos dB vale um pixel
      const move = (ev) => ev.pointerId === e.pointerId && setBand(b, was.gains[b] + (y - ev.clientY) * db);
      const end = (ev) => {
        if (ev && ev.pointerId !== e.pointerId) return;
        el.removeEventListener('pointermove', move);
        el.removeEventListener('pointerup', end);
        el.removeEventListener('pointercancel', back);
        if (!ed) return;
        ed.grab = ed.last = null;
        ed.drag = false;
        paintEditor();
      };
      // O gesto não valeu: fica como estava antes dele, também no "Desfazer".
      const back = (ev) => {
        if (ev && ev.pointerId !== e.pointerId) return;
        const moved = ed.past !== was.past;
        Object.assign(ed, was);
        end();
        if (moved) changed();
      };
      ed.last = null; // um arrasto é um passo só para desfazer
      ed.drag = true;
      ed.grab = { b, back: () => back() };
      el.setPointerCapture(e.pointerId);
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', back);
      ed.box.querySelector(`.ez-b[data-b="${b}"] input`).focus({ preventScroll: true });
      paintEditor();
    });
  }
  // Segurar o − ou o + repete.
  let holdT = 0;
  let heldFor = 0;
  function stopHold() {
    clearTimeout(holdT);
    clearInterval(holdT);
    holdT = 0;
    if (ed && ed.drag) (ed.drag = false), (ed.last = null);
  }
  function bindEditor(box) {
    box.addEventListener('input', (e) => {
      const b = e.target.closest('.ez-b');
      if (b) setBand(+b.dataset.b, +e.target.value);
    });
    box.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') return e.preventDefault(), undo();
      const b = e.target.matches('.ez-r') && e.target.closest('.ez-b');
      if (!b || e.ctrlKey || e.metaKey || e.altKey) return;
      const i = +b.dataset.b;
      const to = { ArrowUp: ed.gains[i] + 0.5, ArrowRight: ed.gains[i] + 0.5, ArrowDown: ed.gains[i] - 0.5, ArrowLeft: ed.gains[i] - 0.5, PageUp: ed.gains[i] + 3, PageDown: ed.gains[i] - 3, Home: -C.MAX, End: C.MAX, 0: 0 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      setBand(i, to);
    });
    // Pegar num controle começa um passo novo.
    box.addEventListener('pointerdown', (e) => e.target.matches('.ez-r') && ((ed.last = null), (ed.drag = true)));
    const nudge = (el) => setBand(+el.closest('.ez-b').dataset.b, ed.gains[+el.closest('.ez-b').dataset.b] + (el.dataset.e === 'more' ? 0.5 : -0.5));
    box.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('[data-e="less"], [data-e="more"]');
      heldFor = 0;
      if (!el || (e.pointerType === 'mouse' && e.button)) return;
      holdT = setTimeout(() => {
        holdT = setInterval(() => (el.disabled || !ed ? stopHold() : (heldFor++, nudge(el))), 90);
      }, 420);
    });
    window.addEventListener('pointerup', stopHold);
    box.addEventListener('pointercancel', stopHold);
    box.addEventListener('contextmenu', (e) => e.target.closest('[data-e="less"], [data-e="more"]') && e.preventDefault()); // o toque longo é o "segurar"
    box.addEventListener('click', (e) => {
      const el = e.target.closest('[data-e]');
      if (!el || el.disabled) return;
      const what = el.dataset.e;
      if (what === 'less' || what === 'more') return void (heldFor ? (heldFor = 0) : nudge(el));
      ({
        close: () => (dirty() ? leave() : ed.done(null)),
        save: () => (ed.name ? saveCurve() : saveNew()),
        as: saveNew,
        undo,
        zero: () => (mark(-1), (ed.last = null), (ed.gains = ZERO.slice()), changed()),
        drop: async () => (await dropCurve(ed.name)) && ed && ed.done('drop'),
        on: () => (E.setOn(true), (ed.hear = P.isPlaying()), ed.hear && E.attempt(ed.gains.slice()), paintHear()),
        hear: () => ((ed.hear = !ed.hear), E.attempt(ed.hear ? ed.gains.slice() : null), paintHear()),
      })[what]();
    });
  }
  function undo() {
    if (!ed.past.length) return;
    ed.gains = ed.past.pop();
    ed.last = null;
    changed();
  }
  async function leave() {
    const v = await UI.dialog({
      title: 'Salvar as mudanças?',
      body: '<p>Você mexeu nesta curva e ainda não salvou.</p>',
      actions: [{ label: 'Descartar', value: 'no', danger: true }, { label: 'Continuar editando', value: null }, { label: 'Salvar', value: 'yes', primary: true }],
    });
    if (!ed) return;
    if (v === 'no') ed.done(null);
    if (v === 'yes') ed.name ? saveCurve() : saveNew();
  }
  // Grava o que está no editor e fecha. Se não deu, ele continua aberto, e tocando a curva dele.
  async function keep(lines, msg) {
    E.trying = null; // a curva experimentada vira a da música na mesma mudança
    const ok = await change(lines, 'curva', msg);
    if (!ed) return;
    if (ok) ed.done('saved');
    else if (ed.hear) E.attempt(ed.gains.slice());
  }
  async function saveCurve() {
    const { name, line } = ed;
    // O arquivo pode ter mudado com o editor aberto (outro aparelho, por exemplo): o nome de uma curva própria
    // vem do número da linha, e salvar às cegas mexeria em outra regra.
    if (lineOf(name) !== line) {
      UI.toast('Esta curva mudou enquanto o editor estava aberto. Salve os seus ajustes como uma curva nova.', { key: 'eq', ms: 6000 });
      return saveNew();
    }
    try {
      await keep(C.save(E.lines, name, ed.gains, false).lines, isOwn(name) ? 'Curva própria salva' : `Curva “${name}” salva`);
    } catch (e) {
      fail(e);
    }
  }
  // Uma curva nova: o nome e onde usar. A música é a de quando o editor abriu, mesmo que já toque outra.
  async function saveNew() {
    const g = ed.k && target(ed.k);
    const places = g && g.list
      ? [{ label: g.type === 'sel' ? `Nas ${songs(g.list.length)} marcadas` : `Nas ${songs(g.list.length)} de “${g.title}”`, many: g }, { label: 'Em nenhuma por enquanto' }]
      : g
      ? [
          ...(g.t ? [{ label: `Só em “${g.t.title}”`, artist: g.names[0] || g.who[0], title: g.t.title, who: g.who, all: false }] : []),
          ...g.names.map((n) => ({ label: `Em todas de ${n}`, artist: n, title: '', who: n, all: true })),
          { label: 'Em nenhuma por enquanto' },
        ]
      : [];
    if (ed.name && places.length) places.unshift(places.pop()); // cópia de uma curva: por padrão, só cria
    const r = await askName({ title: ed.name ? 'Salvar como nova curva' : 'Salvar a curva', ok: 'Salvar', places });
    if (!r || !ed) return;
    try {
      let { lines } = C.save(E.lines, r.name, ed.gains, true);
      const p = r.place && (r.place.artist || r.place.many) ? r.place : null;
      if (p) lines = p.many ? C.chooseMany(lines, p.many.list.map(songOf), r.name, p.many.block) : C.choose(lines, p.artist, p.title, r.name, p.all, p.who);
      await keep(lines, p ? `Curva “${r.name}” criada, em ${p.many ? songs(p.many.list.length) : p.all ? `todas de ${p.artist}` : `“${p.title}”`}.` : `Curva “${r.name}” criada`);
    } catch (e) {
      fail(e);
    }
  }

  /* ---------- colar ---------- */
  // clip: já com o que a pessoa copiou. stay: depois de aplicar, continua na tela de antes. Devolve true se aplicou.
  function paste({ clip = false, stay = false } = {}) {
    let plan = null;
    const IC = { nova: 'plus', troca: 'refresh', sai: 'trash', nada: 'info' };
    return UI.dialog({
      title: 'Colar equalizações',
      cls: 'ez-paste',
      wide: true,
      focus: UI.FINE ? 'textarea' : '[data-e="clip"]', // no celular, o teclado só abre se a pessoa tocar na caixa
      body: `<div data-s="in"><p>Curvas, músicas e artistas, do jeito que estão no arquivo. Antes de aplicar, você vê o que muda.</p>
        <div class="row"><button class="btn sm" data-e="clip">${icon('copy')}Colar do que copiei</button><button class="btn sm" data-e="file">${icon('file')}Abrir arquivo</button></div>
        <textarea class="field ez-t" aria-label="Texto das equalizações" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="curva rock = +4 +3 +1 0 -1 0 +1 +2 +3 +3&#10;Artista | Música | rock&#10;Artista | * | rock"></textarea><p class="ez-err" role="alert" hidden></p>
        <div class="acts"><button class="btn" data-e="close">Cancelar</button><button class="btn primary" data-e="check">Conferir</button></div></div>
        <div data-s="out" hidden></div>`,
      onOpen: (box, done) => {
        const area = box.querySelector('textarea');
        const [one, two] = $$('[data-s]', box);
        const err = box.querySelector('.ez-err');
        const wrong = (msg) => {
          err.hidden = !msg;
          err.textContent = msg ? phrase(msg) : '';
        };
        function check() {
          try {
            plan = C.paste(E.lines, area.value);
          } catch (e) {
            if (e.code !== 'curvas') return fail(e);
            wrong(e.message);
            return area.focus();
          }
          wrong('');
          const rows = plan.list.map((x) => `<li class="${x.op}">${icon(IC[x.op])}<span>${esc(x.text)}</span></li>`).join('');
          two.innerHTML = plan.changed
            ? `<p class="ez-sum" tabindex="-1">${esc(phrase(plan.total))}</p><ul class="ez-diff">${rows}</ul><div class="acts"><button class="btn" data-e="back">Voltar</button><button class="btn primary" data-e="apply">Aplicar</button></div>`
            : `<p class="ez-sum" tabindex="-1">${plan.list.length ? 'Nada para mudar.' : 'Tudo isso já está igual nas suas curvas.'}</p>${rows ? `<ul class="ez-diff">${rows}</ul>` : ''}<div class="acts"><button class="btn" data-e="back">Voltar</button><button class="btn primary" data-e="close">Fechar</button></div>`;
          one.hidden = true;
          two.hidden = false;
          two.querySelector('.ez-sum').focus();
        }
        const fillIn = (s) => {
          area.value = s;
          if (s.trim()) check();
        };
        const fromClip = async () => {
          try {
            const s = await navigator.clipboard.readText();
            if (!box.isConnected) return;
            if (!s.trim()) return wrong('não há texto copiado');
            fillIn(s);
          } catch {
            wrong('não consegui ler o que você copiou. Toque na caixa e cole');
            area.focus();
          }
        };
        if (clip) void fromClip();
        box.addEventListener('click', async (e) => {
          const b = e.target.closest('[data-e]');
          if (!b) return;
          const what = b.dataset.e;
          if (what === 'close') return done(null);
          if (what === 'check') return check();
          if (what === 'back') {
            two.hidden = true;
            one.hidden = false;
            return area.focus();
          }
          if (what === 'clip') return fromClip();
          if (what === 'file') {
            const s = await openText();
            if (s != null && box.isConnected) fillIn(s);
            return;
          }
          if (what === 'apply') {
            // Refeito com o texto de agora: outro aparelho pode ter mudado as curvas com a janela aberta.
            try {
              plan = C.paste(E.lines, area.value);
            } catch (e2) {
              return fail(e2);
            }
            if (await change(plan.lines, 'colar', phrase(plan.total))) done(true);
          }
        });
      },
    }).then((ok) => {
      if (ok && !stay && UI.route && UI.route.v !== 'equalizador') UI.go('equalizador');
      return ok === true;
    });
  }

  /* ---------- pedir curvas a uma IA ---------- */
  // A Trilha escreve o pedido (V.curvas.request) e a pessoa o leva a uma IA: nada sai daqui sozinho. A resposta entra por
  // "Colar", como qualquer texto. k: a lista de onde a janela abriu; sem ela, a biblioteca, começando pelas mais ouvidas.
  const ASK = 150; // músicas num pedido: com mais, as IAs costumam parar no meio da resposta
  async function askAI(k) {
    const g = k ? target(k) : null;
    let gear = await V.store.kv('eq:fone', '').catch(() => '');
    const every = (g ? g.list : [...L.tracks.values()]).slice().sort((a, b) => (b.plays || 0) - (a.plays || 0));
    const none = () => every.filter((t) => !E.of(t).rule);
    let all = !none().length;
    const text = () => C.request({ songs: (all ? every : none()).slice(0, ASK).map(songOf), lines: E.lines, gear, title: g ? g.block : 'Curvas feitas por uma IA' });
    const chip = (on, label) => `<button class="chip" data-e="${on ? 'all' : 'none'}" aria-pressed="${on === all}">${label}</button>`;
    const pickHTML = () => {
      const n = none().length;
      const m = all ? every.length : n;
      return `${n && n < every.length ? `<div class="chips" role="group" aria-label="De quais músicas">${chip(false, `Sem curva (${u.num(n)})`)}${chip(true, `Todas (${u.num(every.length)})`)}</div>` : ''}<p class="ez-hint">${m > ASK ? `Vão as ${ASK} mais ouvidas. Depois de colar a resposta, peça de novo para as próximas.` : `${m > 1 ? 'Vão' : 'Vai'} ${songs(m)}.`}</p>`;
    };
    return UI.dialog({
      title: 'Pedir curvas a uma IA',
      cls: 'ez-ai',
      focus: '[data-e="copy"]',
      body: `<ol><li><b>Leve o pedido</b><p>Ele tem a lista das músicas e o formato certo. Cole na IA que você usa.</p><div data-p="which">${pickHTML()}</div>
        <input class="field" maxlength="120" placeholder="Seu fone (se quiser)" aria-label="Seu fone ou caixa de som" value="${esc(gear)}" autocomplete="off">
        <button class="btn primary" data-e="copy">${icon('copy')}<span>Copiar o pedido</span></button><details class="ez-how"><summary>Ver o pedido${icon('right')}</summary><pre tabindex="0" role="region" aria-label="O pedido"></pre></details></li>
        <li><b>Traga a resposta</b><p>Copie o que a IA escreveu. Antes de aplicar, você vê o que muda.</p><button class="btn" data-e="answer">${icon('download')}Colar a resposta</button></li></ol>`,
      actions: [{ label: 'Fechar', value: null }],
      onOpen: (box, done) => {
        const see = box.querySelector('details');
        const show = () => see.open && (see.querySelector('pre').textContent = text());
        see.addEventListener('toggle', show);
        box.querySelector('input').addEventListener('input', (e) => {
          gear = e.target.value;
          V.store.setKv('eq:fone', gear.trim()).catch(() => {});
          show();
        });
        box.addEventListener('click', async (e) => {
          const b = e.target.closest('[data-e]');
          if (!b) return;
          const what = b.dataset.e;
          if (what === 'all' || what === 'none') {
            all = what === 'all';
            put(box.querySelector('[data-p]'), pickHTML());
            show();
          }
          if (what === 'copy' && (await copyText(text(), 'Pedido copiado. Agora cole na IA.')) && box.isConnected) {
            b.classList.remove('primary');
            b.querySelector('span').textContent = 'Copiar de novo';
            box.querySelector('[data-e="answer"]').classList.add('primary');
          }
          if (what === 'answer' && (await paste({ clip: true, stay: !!g }))) done(true);
        });
      },
    });
  }
  // Um arquivo .txt escolhido pela pessoa → o texto dele, ou null.
  const openText = () =>
    new Promise((res) => {
      const inp = $('#in-eq');
      inp.onchange = async () => {
        const f = inp.files[0];
        inp.value = '';
        res(f ? await u.readText(f).catch(() => null) : null);
      };
      inp.oncancel = () => res(null);
      inp.click();
    });

  /* ---------- levar para outro lugar ---------- */
  const day = () => {
    const d = new Date();
    return [d.getDate(), d.getMonth() + 1, d.getFullYear()].map((n) => String(n).padStart(2, '0'));
  };
  const outText = () => C.exportText(E.lines, `Equalizações da Trilha em ${day().join('/')}`);
  const canShare = () => typeof navigator.share === 'function';
  // Devolve true quando o texto foi copiado (sem permissão, ele aparece numa janela, para copiar à mão).
  async function copyText(text, msg) {
    try {
      await navigator.clipboard.writeText(text);
      UI.toast(msg, { key: 'eq' });
      return true;
    } catch {
      UI.dialog({
        title: 'Copie o texto',
        wide: true,
        body: `<p>Aqui não dá para copiar com um toque. Selecione tudo e copie.</p><textarea class="field ez-t" readonly aria-label="Equalizações">${esc(text)}</textarea>`,
        actions: [{ label: 'Fechar', primary: true }],
        onOpen: (box) => box.querySelector('textarea').select(),
      });
    }
  }
  async function saveText() {
    const text = outText();
    const r = await V.plat.saveFile(`trilha-equalizacoes-${day().reverse().join('-')}.txt`, text, 'text/plain');
    if (r === 'saved') return UI.toast(V.plat.sure() ? 'Arquivo salvo' : 'Download pedido ao navegador', { key: 'eq' });
    if (r === 'declined') return UI.toast('Nada foi salvo', { key: 'eq' });
    copyText(text, 'Aqui não dá para salvar arquivos: o texto foi copiado');
  }
  async function shareText() {
    try {
      await navigator.share({ title: 'Equalizações da Trilha', text: outText() });
    } catch (e) {
      if (!e || e.name !== 'AbortError') copyText(outText(), 'Não deu para compartilhar: o texto foi copiado');
    }
  }

  /* ---------- editar o arquivo inteiro ---------- */
  function editFile() {
    const ver = E.ver;
    const start = E.text();
    let area = null;
    const moved = () => area && area.value !== start;
    const save = async (done) => {
      const lines = C.lines(area.value);
      if (!lines.some((l) => l.trim())) return show([{ msg: 'o arquivo ficaria vazio. Para tirar tudo, use “Apagar todas as curvas”' }]);
      const bad = C.parse(lines).errors.filter((e) => !e.dup);
      if (bad.length) return show(bad);
      show([]);
      if (E.ver !== ver && !(await UI.confirmDlg('Salvar por cima?', 'As curvas mudaram com este texto aberto. Salvando, fica o que está aqui. A versão de antes continua nas cópias anteriores.', 'Salvar'))) return;
      if (await change(lines, 'arquivo', 'Arquivo salvo')) done(true);
    };
    let show = () => {};
    let unfit = () => {};
    return UI.dialog({
      title: 'Editar o arquivo',
      cls: 'ez-text',
      focus: 'textarea',
      body: `<textarea class="field ez-t" aria-label="Texto das curvas e regras" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off"></textarea><div class="ez-errs" role="alert"></div><div class="acts"><button class="btn" data-e="close">Cancelar</button><button class="btn primary" data-e="save">Salvar</button></div>`,
      hold: () => (moved() ? () => out() : null),
      onOpen: (box, done) => {
        area = box.querySelector('textarea');
        area.value = start; // dentro do HTML, uma linha em branco no começo se perderia
        area.setSelectionRange(0, 0);
        unfit = fit(box);
        const list = box.querySelector('.ez-errs');
        show = (bad) => {
          list.innerHTML = bad.length ? `<p><b>Corrija antes de salvar:</b></p>${bad.slice(0, 5).map((e) => (e.line ? `<button class="link" data-line="${e.line}">Linha ${e.line}: ${esc(e.msg)}</button>` : `<p>${esc(phrase(e.msg))}</p>`)).join('')}${bad.length > 5 ? `<p>e mais ${bad.length - 5}</p>` : ''}` : '';
        };
        out = async () => {
          if (await UI.dialog({ title: 'Descartar as mudanças?', body: '<p>O que você mudou no texto ainda não foi salvo.</p>', actions: [{ label: 'Descartar', value: true, danger: true }, { label: 'Continuar editando', value: false, primary: true }] })) done(null);
        };
        box.addEventListener('click', (e) => {
          const go = e.target.closest('[data-line]');
          if (go) {
            // Leva à linha com problema, já selecionada.
            const rows = area.value.split('\n');
            const at = rows.slice(0, +go.dataset.line - 1).join('\n').length + (+go.dataset.line > 1 ? 1 : 0);
            area.focus();
            area.setSelectionRange(at, at + rows[+go.dataset.line - 1].length);
            area.scrollTop = Math.max(0, (+go.dataset.line - 4) * parseFloat(getComputedStyle(area).lineHeight));
            return;
          }
          const b = e.target.closest('[data-e]');
          if (b) b.dataset.e === 'save' ? save(done) : moved() ? out() : done(null);
        });
        if (E.data.errors.some((e) => !e.dup)) show(E.data.errors.filter((e) => !e.dup));
      },
    }).then(() => unfit());
  }
  let out = () => {};

  /* ---------- cópias anteriores ---------- */
  const WHY = {
    colar: 'antes de colar um texto', curva: 'antes de salvar uma curva', escolha: 'antes de trocar uma curva', excluir: 'antes de excluir', arquivo: 'antes de editar o arquivo',
    copia: 'antes de restaurar uma cópia', desfazer: 'antes de desfazer', backup: 'antes de restaurar um backup', aparelho: 'antes de receber de outro aparelho',
  };
  const when = (at) => new Date(at).toLocaleString('pt-BR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  async function copies() {
    const list = E.copies.slice();
    const i = await UI.dialog({
      title: 'Cópias anteriores',
      body: `<p>Como as curvas estavam antes de cada mudança.</p>${list.map((c, k) => `<button class="choice" data-choice="${k}">${icon('clock')}<span><b>${esc(when(c.at))}</b>${esc(total(C.count(C.lines(c.text))))}, ${esc(WHY[c.why] || 'antes de uma mudança')}</span></button>`).join('')}`,
      actions: [{ label: 'Fechar', value: null }],
      focus: '.choice',
    });
    const c = list[i];
    if (!c) return;
    const ok = await UI.dialog({
      title: when(c.at),
      wide: true,
      body: `<p>${esc(phrase(total(C.count(C.lines(c.text)))))} O que está valendo agora também fica guardado como cópia.</p><textarea class="field ez-t" readonly wrap="off" aria-label="Texto da cópia">${esc(c.text)}</textarea>`,
      actions: [{ label: 'Voltar', value: 'back' }, { label: 'Restaurar', value: 'go', primary: true }],
      focus: '.btn.primary',
    });
    if (ok === 'back') return copies();
    if (ok === 'go') change(C.lines(c.text), 'copia', 'Cópia restaurada');
  }
  async function wipe() {
    const n = C.count(E.lines);
    if (await ask('Apagar todas as curvas?', `<p>Saem ${esc(total(n))}, e todas as músicas tocam sem equalização. Dá para voltar atrás em “Restaurar cópia anterior”.</p>`, 'Apagar todas')) change([], 'excluir', 'Todas as curvas foram apagadas');
  }

  /* ---------- ações ---------- */
  const now = () => (P.current ? open('t:' + P.current, true) : UI.go('equalizador'));
  // Vários artistas na música: em qual deles usar? São os mesmos nomes que o resto do app mostra.
  function artistMenu(el, g) {
    const name = chosen(g);
    UI.menu(el, [{ head: 'Usar em todas de' }, ...g.names.map((n) => ({ label: n, icon: 'artist', on: inAll(n, name), run: () => void use(g, true, n) }))], 'Artista');
  }
  const ACTS = {
    on: () => E.setOn(!E.on),
    now,
    page: () => (win ? win.done('page') : UI.go('equalizador')),
    close: () => win && win.done(null),
    tab: (val) => showTab(val),
    open: (val) => open(val),
    pick: (val, id) => choosePick(id, val),
    tiles: () => ((allTiles = true), paint()),
    rules: () => ((allRules = true), paint()),
    kind: () => ((UI.route.own = !onlyOwn()), paint()),
    song: (val, id) => use(target(id), false, target(id).names[0] || target(id).who[0]),
    many: (val, id) => useMany(target(id), false),
    rest: (val, id) => useMany(target(id), true),
    bare: (val) => E.compare(!!val),
    ai: (val, id) => askAI(id),
    all: (val, id, el) => (target(id).names.length > 1 ? artistMenu(el, target(id)) : use(target(id), true, target(id).names[0])),
    unrule: (val, id) => unrule(target(id)),
    new: (val, id) => {
      const g = id && target(id);
      const name = g && chosen(g);
      edit({ gains: name ? gainsOf(name) : null, k: id || '' });
    },
    // "Criar curva" da aba Curvas: do zero, ou a partir da que está tocando.
    create: (val, id, el) => {
      const n = E.now;
      if (!n || C.isFlat(n.gains)) return edit();
      UI.menu(el, [
        { label: 'Do zero', icon: 'plus', run: () => void edit() },
        { label: `A partir de “${n.label}”`, icon: 'copy', run: () => void edit({ gains: n.gains }) },
      ], 'Criar curva');
    },
    edit: (val) => edit({ name: val }),
    curve: (val, id, el) => curveMenu(el, val),
    rule: (val, id, el) => ruleMenu(el, +val),
    pct: (val) => E.setPct(E.pct + +val),
    paste: () => paste(),
    copy: () => copyText(outText(), 'Equalizações copiadas'),
    share: shareText,
    save: saveText,
    file: editFile,
    copies,
    wipe,
  };
  const act = (el) => {
    const fn = ACTS[el.dataset.key];
    if (fn) fn(el.dataset.val, el.dataset.id, el);
  };
  // A tecla E.
  function toggle() {
    if (E.empty()) return UI.toast('Você ainda não tem curvas de equalização.', { key: 'eq', action: 'Criar', run: () => UI.leaveTo('equalizador') });
    E.setOn(!E.on);
    UI.toast(!E.on ? 'Equalizador desligado' : E.now && E.now.real ? `Equalizador ligado: ${E.now.label}` : 'Equalizador ligado', { key: 'eq' });
  }
  // Em Ajustes, no celular (lá não há barra lateral): o caminho para esta página.
  const link = () => `<a class="lib-item ez-link" href="#equalizador" data-go="equalizador"><span class="art acc">${icon('eq')}</span><div><div class="nm">Equalizador</div><div class="sb">${E.empty() ? 'Uma curva de som para cada música' : `${E.on ? 'Ligado' : 'Desligado'} · ${u.plural(named().length + ownRules().length, 'curva', 'curvas')}`}</div></div>${icon('right')}</a>`;

  V.eqTela = { act, open, toggle, paint, sayOf, link, edit, paste };
})();
