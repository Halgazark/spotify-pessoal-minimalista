/* Trilha · ui.js
 * Peças da interface: navegação (com histórico interno e #hash nas seções principais),
 * lista virtual de músicas, cartões, menus, diálogos, avisos, barra do player,
 * fila lateral, tela "tocando agora" e o fluxo de importação.
 * As telas em si ficam em views.js (V.views).
 */
(() => {
  const V = window.V;
  const { u } = V;
  const { $, $$, esc, icon } = u;
  const L = V.lib;
  const P = V.player;
  const W = V.verso;
  const main = $('#main');
  const view = $('#view');

  const UI = {
    route: null,
    cdPage: null,
    hist: [],
    hi: -1,
    lists: new Set(),
    q: '',
    mobile: matchMedia('(max-width: 759px)'),
    settings: { dynColor: true, webArt: undefined, sorts: {}, verso: true },
  };

  // Ícones do HTML estático: <i data-ic="nome"> vira SVG.
  for (const el of $$('i[data-ic]')) el.outerHTML = icon(el.dataset.ic);

  // Arrastar músicas e cartões é do mouse: no toque, um elemento "draggable" disputa o toque longo com o menu.
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  /* ---------- o segundo de dois toques rápidos ---------- */
  // Ele é do botão em que o primeiro caiu. Se a tela mudou entre os dois, cairia no que apareceu embaixo do dedo: dois toques num
  // álbum tocavam uma música da página dele, e dois no verso levavam a música para outro ponto (2.8.12). Nesse caso ele não faz nada.
  // Um botão que continua ali recebe os dois, mesmo redesenhado, e o que tomou o lugar dele com o mesmo nome também: as setas de
  // voltar, uma tela depois da outra.
  // Com o dedo, o nome do artista numa linha é a linha inteira (List): sem isto, ele teria o mesmo nome que o cartão do artista.
  const partOf = ({ target: el, pointerType }) => {
    const part = el.closest('button, a, input, select, label, summary, [data-act], [data-go], .tr, .mt-r') || el;
    return (pointerType !== 'mouse' && part.matches('.tr a') && part.closest('.tr')) || part;
  };
  const nameOf = (el) => {
    const { act, key = '', go, id = '', book, mt, grp } = el.dataset;
    if (act) return act + key;
    if (go) return go + id;
    if (mt || grp) return mt || grp;
    if (book) return book === 'box' ? 'choose' : book; // as caixas da Coleção são uma estante só
    return el.id || (el.closest('.menu') ? el.textContent : `${el.tagName} ${el.classList[0] || ''}`);
  };
  let tapped = null; // o primeiro: { el, name, label, x, y, t }
  let lost = false; // o último toque foi deixado de lado
  // Este toque (um click ou um pointerdown) é o segundo, e o que o primeiro tocou já não está ali?
  function stray(e) {
    const s = tapped;
    const since = s && e.timeStamp - s.t;
    if (!s || since > 500 || !(e.detail > 1 || e.type === 'pointerdown' || (e.pointerType === 'touch' && since < 350)) || Math.hypot(e.clientX - s.x, e.clientY - s.y) > 24 || !(e.target instanceof Element)) return false;
    const top = document.elementFromPoint(s.x, s.y);
    const el = partOf(e);
    return !(top && s.el.contains(top)) && nameOf(el) !== s.name && !(s.label && el.ariaLabel === s.label);
  }
  addEventListener('click', (e) => {
    if (!e.detail || !e.isTrusted || !(e.target instanceof Element)) return; // do teclado, de um leitor de tela ou de um script
    if ((lost = stray(e))) return void (e.preventDefault(), e.stopImmediatePropagation());
    const el = partOf(e);
    tapped = { el, name: nameOf(el), label: el.ariaLabel, x: e.clientX, y: e.clientY, t: e.timeStamp };
  }, true);
  addEventListener('dblclick', (e) => lost && e.stopImmediatePropagation(), true); // o navegador o manda junto com o segundo

  /* Botão (ou gesto) Voltar do Android: fecha o que está por cima (menu, diálogo, seleção, Fluxo, tela
     cheia) e, sem nada por cima, volta uma tela, como em qualquer app. Sem isto, voltar fechava a Trilha
     inteira, porque a navegação daqui não passa pelo histórico do navegador. É o CloseWatcher do Chrome
     (126 em diante): um de cada vez, com a pilha guardada aqui. Só no Android: no computador ele responde
     ao Esc, que o app já trata. O app do Android que toca a música (nativo.js) recebe o Voltar ele mesmo e
     chama goBack. */
  const ANDROID = u.ANDROID && typeof window.CloseWatcher === 'function' && !V.nativo.on;
  const backs = []; // o que fechar, do mais antigo para o mais novo
  let watcher = null;
  function armBack() {
    if (!ANDROID) return;
    const need = backs.length > 0 || UI.hi > 0 || !!upper();
    if (need === !!watcher) return;
    if (!need) {
      const w = watcher;
      watcher = null;
      return w.destroy();
    }
    try {
      watcher = new window.CloseWatcher();
    } catch {
      return;
    }
    watcher.onclose = () => {
      if (!watcher) return; // desligado aqui mesmo, sem ninguém voltar
      watcher = null;
      goBack();
    };
  }
  // false quando não há nada para fechar nem tela para voltar.
  function goBack() {
    const top = backs.pop();
    if (!top && UI.hi <= 0 && !upper()) return false;
    if (top) top.fn();
    else step(-1);
    armBack();
    return true;
  }
  // Quem abre alguma coisa por cima da tela chama onBack(fechar) e guarda a função devolvida, que tira
  // da pilha: precisa ser chamada ao fechar por qualquer outro caminho.
  function onBack(fn) {
    const me = { fn };
    backs.push(me);
    armBack();
    return () => {
      const i = backs.indexOf(me);
      if (i >= 0) backs.splice(i, 1);
      armBack();
    };
  }

  /* ---------- pedaços de HTML ---------- */
  // Capa ou foto. Uma imagem da internet (id 'w…', veja artwork.js) leva a reserva o.fb, o id da capa
  // dos arquivos: sem internet, ou se a imagem não carregar, a tela troca por ela (e, sem reserva,
  // pelo desenho de capa vazia). O endereço da página não vai junto no pedido (no-referrer).
  function cover(id, o = {}) {
    const web = !!id && id[0] === 'w';
    if (web && navigator.onLine === false) return cover(o.fb, { ...o, fb: null });
    const url = L.coverURL(id, o.full);
    const cls = o.cls ? ' ' + o.cls : '';
    if (url) {
      const extra = web ? ` referrerpolicy="no-referrer" data-fb="${esc(L.coverURL(o.fb, o.full))}"${o.hue == null ? '' : ` data-h="${o.hue}"`}` : '';
      return `<img class="cover${cls}" src="${esc(url)}" alt="${esc(o.alt || '')}" loading="lazy" decoding="async" draggable="false"${extra}>`;
    }
    const label = o.alt ? `role="img" aria-label="${esc(o.alt)}"` : 'aria-hidden="true"';
    // sem tom (nada tocando), o CSS usa o coral do logo
    return `<span class="cover ph${cls}"${o.hue == null ? '' : ` style="--h:${o.hue}"`} ${label}></span>`;
  }
  function mosaic(covers, hue, full) {
    if (!covers.length) return cover(null, { hue });
    if (covers.length < 4) return cover(covers[0], { full });
    return `<div class="mosaic">${covers.map((c) => cover(c)).join('')}</div>`;
  }
  const artistId = (name) => {
    const id = 'r' + u.hashId(u.norm(name));
    if (L.artists.has(id)) return id;
    const first = String(name).split(/\s+(?:feat\.?|ft\.|featuring)\s+/i)[0];
    const id2 = 'r' + u.hashId(u.norm(first));
    return L.artists.has(id2) ? id2 : null;
  };
  function artistLinks(t, tab = -1) {
    const names = L.artistsOf(t);
    if (!names.length) return '<span>Artista desconhecido</span>';
    return names
      .map((n) => {
        const id = artistId(n);
        return id ? `<a data-go="artista" data-id="${id}" tabindex="${tab}" role="link">${esc(n)}</a>` : esc(n);
      })
      .join(', ');
  }
  const eq = (playing) => `<span class="eq${playing ? '' : ' paused'}" aria-hidden="true"><i></i><i></i><i></i></span>`;
  // De onde a música que toca veio, escrito como em data-ctx ('album:…', 'liked'...).
  const srcCtx = (s) => (!s ? '' : s.type === 'search' ? (s.id === UI.q ? 'search' : '') : ['liked', 'mix', 'songs'].includes(s.type) ? s.type : `${s.type}:${s.id}`);
  function ctxOn(ctx) {
    if (!P.current || !P.ctx) return false;
    const a = String(ctx).startsWith('album:') && L.album(ctx.slice(6)); // um álbum que se juntou a outro responde por esse
    return srcCtx(P.ctx.src) === (a ? 'album:' + a.id : ctx);
  }
  // O botão redondo de tocar um álbum, um artista, uma playlist...: quando o que toca vem dali, ele pausa e continua, em
  // vez de começar tudo de novo. name: o que ele diz a um leitor de tela depois de "Tocar" ou "Pausar".
  function playBtn(cls, ctx, name = '', attrs = 'data-act="play"') {
    const on = ctxOn(ctx) && P.isOn();
    return `<button class="${cls}" ${attrs} data-ctx="${esc(ctx)}" data-face="${on ? 'pause' : 'play'}" data-name="${esc(name)}" aria-label="${esc(`${on ? 'Pausar' : 'Tocar'} ${name}`.trim())}">${icon(on ? 'pause' : 'play')}</button>`;
  }
  function paintPlays() {
    for (const b of $$('[data-face]')) {
      const face = ctxOn(b.dataset.ctx) && P.isOn() ? 'pause' : 'play';
      if (b.dataset.face === face) continue;
      b.dataset.face = face;
      b.innerHTML = icon(face);
      b.setAttribute('aria-label', `${face === 'pause' ? 'Pausar' : 'Tocar'} ${b.dataset.name}`.trim());
    }
  }
  function card(o) {
    return `<div class="card${o.round ? ' round' : ''}${o.on ? ' on' : ''}" data-menu="${esc(o.menu || '')}"${FINE && o.menu ? ' draggable="true"' : ''}>
      <div class="art">${o.art}${o.tag ? `<span class="tag">${esc(o.tag)}</span>` : ''}${o.ctx ? playBtn('fab', o.ctx, o.title) : ''}</div>
      <button class="c-link c-t" data-go="${o.go}"${o.id != null ? ` data-id="${esc(o.id)}"` : ''}>${esc(o.title)}</button>
      <p class="c-s">${o.sub || ''}</p>
    </div>`;
  }
  // sub: outro texto embaixo do nome (num .map, o segundo argumento é o índice, e não vale).
  const under = (sub, usual) => esc(typeof sub === 'string' ? sub : usual);
  const albumCard = (a, sub) =>
    card({ go: 'album', id: a.id, title: a.title, sub: under(sub, [a.artist, a.year || ''].filter(Boolean).join(' · ')), art: cover(a.cover, { hue: u.hueOf(a.title), fb: a.cover0 }), ctx: 'album:' + a.id, menu: 'album:' + a.id, on: P.current && L.albumOf.get(P.current) === a.id });
  const artistCard = (r, sub) =>
    card({ go: 'artista', id: r.id, title: r.name, sub: under(sub, songsIn(r.tracks)), art: cover(r.cover, { cls: 'round', hue: u.hueOf(r.name), fb: r.cover0 }), ctx: 'artist:' + r.id, menu: 'artist:' + r.id, round: true });
  const playlistCard = (p, sub) =>
    card({ go: 'playlist', id: p.id, title: p.name, sub: under(sub, songsIn(L.playlistTracks(p))), art: mosaic(L.playlistCovers(p), u.hueOf(p.name)), ctx: 'playlist:' + p.id, menu: 'playlist:' + p.id });
  const songsIn = (ids) => u.plural(ids.length, 'música', 'músicas');
  // Cartão do que a pessoa ouviu (L.recentSources). Aqui os tipos se misturam, então o texto embaixo do nome
  // começa dizendo o que é. Curtidas e Mix do dia mostram as capas das músicas deles, com o ícone por cima.
  function sourceCard(s) {
    const kind = SRC_NAMES[s.type];
    if (s.type === 'liked' || s.type === 'mix') {
      const ids = s.type === 'liked' ? likedIds() : L.dailyMix();
      if (!ids.length) return '';
      const art = `<div class="src-art">${mosaic(L.playlistCovers({ ids }))}${icon(s.type === 'liked' ? 'heartf' : 'wave')}</div>`;
      return card({ go: s.type === 'liked' ? 'curtidas' : 'mix', title: kind, sub: songsIn(ids), art, ctx: s.type });
    }
    const it = { album: L.albums, artist: L.artists, playlist: L.playlists, genre: L.genres, decade: L.decades }[s.type]?.get(s.type === 'decade' ? +s.id : s.id);
    if (!it) return '';
    if (s.type === 'album') return albumCard(it, it.loose ? it.artist : `${kind} · ${it.artist}`);
    if (s.type === 'artist') return artistCard(it, kind);
    if (s.type === 'playlist') return playlistCard(it, `${kind} · ${songsIn(L.playlistTracks(it))}`);
    return card({ go: s.type === 'genre' ? 'genero' : 'decada', id: it.id, title: it.name, sub: `${kind} · ${songsIn(it.tracks)}`, art: `<div class="mix-art" style="--h:${u.hueOf(it.name)}">${icon('note')}</div>`, ctx: `${s.type}:${it.id}` });
  }
  // Seção com prateleira horizontal: no computador, um número inteiro de capas por vez (app.css) e setas, que
  // somem quando cabe tudo; no celular, rolagem com o dedo, com as capas saindo pela borda da tela.
  function shelf(title, items, more, cls = '') {
    items = items.filter(Boolean);
    if (!items.length) return '';
    return `<section class="shelf-s ${cls}"><div class="sec-h"><h2>${esc(title)}</h2>${more ? `<button class="more" data-go="${more}">Mostrar tudo</button>` : ''}<span class="scroll-btns row"><button class="ib sm" data-act="shelf" data-dir="-1" aria-label="Rolar para a esquerda" aria-disabled="true">${icon('left')}</button><button class="ib sm" data-act="shelf" data-dir="1" aria-label="Rolar para a direita">${icon('right')}</button></span></div><div class="shelf" tabindex="-1">${items.join('')}</div></section>`;
  }
  const shelves = () => [...view.querySelectorAll('.shelf')];
  const shelfName = (sh) => sh.previousElementSibling.querySelector('h2').textContent;
  // A seta apaga no fim da prateleira, mas continua recebendo o foco: quem rola pelo teclado não se perde.
  function shelfEnds(sh) {
    const end = sh.scrollWidth - sh.clientWidth - 2;
    for (const b of sh.previousElementSibling.querySelectorAll('[data-dir]')) {
      const off = String(b.dataset.dir < 0 ? sh.scrollLeft <= 2 : sh.scrollLeft >= end);
      if (b.getAttribute('aria-disabled') !== off) b.setAttribute('aria-disabled', off);
    }
  }
  view.addEventListener('scroll', (e) => e.target.classList.contains('shelf') && shelfEnds(e.target), { capture: true, passive: true });
  new ResizeObserver(() => shelves().forEach(shelfEnds)).observe(view);
  // Onde cada prateleira da tela está, pelo título. Ela volta para lá quando a tela é refeita (a cada poucos
  // segundos, com músicas chegando de outro aparelho) e quando a pessoa abre um álbum e volta.
  const shelfPos = () => new Map(shelves().filter((sh) => sh.scrollLeft > 0).map((sh) => [shelfName(sh), sh.scrollLeft]));

  /* ---------- contextos tocáveis ---------- */
  const SRC_NAMES = { album: 'Álbum', artist: 'Artista', playlist: 'Playlist', liked: 'Curtidas', mix: 'Mix do dia', genre: 'Gênero', decade: 'Década', songs: 'Músicas', search: 'Busca', retro: 'Retrospectiva' };
  function artistTracks(r) {
    const all = L.sorted(r.tracks, 'artist');
    const top = all.filter((id) => (L.tracks.get(id).plays || 0) > 0).sort((a, b) => L.tracks.get(b).plays - L.tracks.get(a).plays).slice(0, 10);
    const set = new Set(top);
    return [...top, ...all.filter((id) => !set.has(id))];
  }
  const likedIds = () => L.sorted([...L.tracks.values()].filter((t) => t.liked).map((t) => t.id), 'liked');
  function resolve(ctx) {
    const [type, ...rest] = String(ctx || '').split(':');
    const id = rest.join(':');
    switch (type) {
      case 'album': {
        const a = L.album(id);
        return a && { ids: a.tracks, src: { type, id: a.id, name: a.title } };
      }
      case 'artist': {
        const r = L.artists.get(id);
        return r && { ids: artistTracks(r), src: { type, id, name: r.name } };
      }
      case 'playlist': {
        const p = L.playlists.get(id);
        return p && { ids: L.playlistTracks(p), src: { type, id, name: p.name } };
      }
      case 'liked':
        return { ids: likedIds(), src: { type, id: 'liked', name: 'Curtidas' } };
      case 'mix':
        return { ids: (UI.route?.v === 'mix' && [...UI.lists].find((l) => l.o.src?.type === 'mix')?.ids) || L.dailyMix(), src: { type, id: 'mix', name: 'Mix do dia' } };
      case 'genre': {
        const g = L.genres.get(id);
        return g && { ids: L.sorted(g.tracks, 'artist'), src: { type, id, name: g.name } };
      }
      case 'decade': {
        const d = L.decades.get(+id);
        return d && { ids: L.sorted(d.tracks, 'artist'), src: { type, id: +id, name: d.name } };
      }
      case 'songs':
        return { ids: L.sorted([...L.tracks.keys()], UI.settings.sorts.musicas || 'artist'), src: { type, id: 'songs', name: 'Músicas' } };
      case 'search':
        return { ids: UI.searchIds || [], src: { type, id: UI.q, name: `“${UI.q}”` } };
      case 'retro': {
        // As mais ouvidas de um período ('2026', '30d', 'all'), na ordem do ranking (views.js).
        const ids = UI.retroIds && UI.retroIds(id);
        return ids && { ids, src: { type, id, name: V.retro.topName(id) } };
      }
    }
    return null;
  }
  // Curtidas ('liked') e Mix do dia ('mix') com a forma de uma playlist: na Coleção do Modo CD, cada um é um CD.
  function mixtape(type) {
    const { ids, src } = resolve(type);
    return { id: type, ctx: type, name: src.name, ids };
  }
  function playCtx(ctx, opts = {}) {
    const r = resolve(ctx);
    if (!r || !r.ids.length) return nothing();
    // Um álbum começa pela primeira música, como um CD no Modo CD: com o aleatório ligado, só as outras vêm sorteadas. Quem
    // pede "Tocar no aleatório" quer o sorteio inteiro.
    const first = opts.first ?? (opts.index == null && r.src.type === 'album' && !opts.shuffle);
    P.playContext(r.ids, opts.index, r.src, { shuffle: opts.shuffle || undefined, first, wait: opts.wait });
  }

  /* ---------- seleção de várias músicas ---------- */
  // Vale para as listas de músicas da tela atual. No computador: Ctrl (⌘) ou Shift + clique, Shift + setas,
  // Ctrl + A e Ctrl + espaço. No toque: "Selecionar" no menu ⋯ de uma música e, daí em diante (mode), tocar
  // numa linha marca e desmarca. Com duas ou mais (ou em mode), a barra #selbar traz o que fazer com elas.
  const sel = { ids: new Set(), anchor: null, mode: false, route: null, off: null };
  const listWith = (id) => [...UI.lists].find((l) => l.kOf(id) >= 0);
  // Na ordem em que aparecem na tela, e não na ordem dos cliques.
  function selIds() {
    const out = new Set();
    for (const l of UI.lists) for (const it of l.items) if (it.id && sel.ids.has(it.id)) out.add(it.id);
    return [...out];
  }
  function selPaint() {
    for (const l of UI.lists) l.paintSel();
    const bar = $('#selbar');
    const open = sel.mode || sel.ids.size > 1;
    const inside = !open && bar.contains(document.activeElement);
    bar.hidden = !open;
    document.body.classList.toggle('selecting', open);
    if (open && !sel.off) sel.off = onBack(selClear);
    if (!open && sel.off) sel.off = void sel.off();
    if (inside) {
      // O foco estava num botão da barra que sumiu: volta para a lista.
      const l = [...UI.lists][0];
      const r = l && l.rows.get(l.focusK);
      if (r) r.focus({ preventScroll: true });
    }
    if (!open) return;
    const n = sel.ids.size;
    const l = listWith(sel.anchor) || [...UI.lists][0];
    $('#sel-n').innerHTML = n ? `${u.num(n)}<span class="t-wide"> ${n === 1 ? 'música' : 'músicas'}</span>` : 'Toque nas músicas';
    $('#sel-remove').hidden = !(l && l.o.playlist);
    for (const b of $$('#selbar [data-need]')) b.disabled = !n;
  }
  function selSet(ids, o = {}) {
    if (!o.add) sel.ids.clear();
    for (const id of ids) sel.ids.add(id);
    sel.anchor = o.anchor !== undefined ? o.anchor : ids.length ? ids[0] : null;
    sel.route = UI.route;
    selPaint();
  }
  function selToggle(id) {
    if (!sel.ids.delete(id)) sel.ids.add(id);
    sel.anchor = id;
    sel.route = UI.route;
    selPaint();
  }
  // Liga o modo em que tocar numa linha marca e desmarca, já com uma música marcada.
  function selStart(id) {
    sel.mode = true;
    selSet([id]);
  }
  function selClear() {
    if (!sel.ids.size && !sel.mode) return;
    sel.ids.clear();
    sel.anchor = null;
    sel.mode = false;
    selPaint();
  }
  // Depois de redesenhar: numa tela nova a seleção acaba; na mesma, sai dela o que não está mais lá.
  function selPrune() {
    if (!sel.ids.size && !sel.mode) return;
    if (sel.route !== UI.route || !UI.lists.size) return selClear();
    const here = new Set();
    for (const l of UI.lists) for (const it of l.items) here.add(it.id);
    for (const id of sel.ids) if (!here.has(id)) sel.ids.delete(id);
    selPaint();
  }
  function selMenu(anchor) {
    const ids = selIds();
    const l = listWith(ids[0]) || [...UI.lists][0];
    if (!l) return;
    const pl = l.o.playlist;
    const n = ids.length;
    const all = l.between(0, l.items.length - 1);
    const liked = n > 0 && ids.every((id) => L.tracks.get(id).liked);
    const end = (fn) => () => {
      fn();
      selClear();
    };
    menu(
      anchor,
      [
        ...(n
          ? [
              { label: 'Tocar', icon: 'play', run: end(() => P.playContext(ids, null, n < all.length && l.o.src?.type === 'songs' ? null : l.o.src, { own: n < all.length })) }, // algumas não são a coleção inteira (player.js, lineUp)
              { label: 'Tocar a seguir', icon: 'queue', run: end(() => (P.playNext(ids), toast('Vão tocar a seguir', { key: 'fila' }))) },
              { label: 'Adicionar à fila', icon: 'list', run: end(() => queueMany(ids)) },
              { label: 'Adicionar à playlist', icon: 'plus', sub: playlistSub(ids, selClear) },
              { label: liked ? 'Descurtir' : 'Curtir', icon: liked ? 'heartf' : 'heart', run: end(() => likeMany(ids, !liked)) },
              { label: 'Equalização…', icon: 'eq', run: end(() => void V.eqTela.open('l:sel', false, ids)) },
              '-',
            ]
          : []),
        ...(n < all.length ? [{ label: 'Selecionar todas', icon: 'check', key: FINE ? 'Ctrl + A' : '', run: () => selSet(all) }] : []),
        ...(n && pl ? [{ label: 'Remover desta playlist', icon: 'x', key: FINE ? 'Delete' : '', run: () => removeMany(pl, ids) }] : []),
        ...(n ? [{ label: 'Remover da biblioteca', icon: 'trash', danger: true, run: () => void removeTracksAsk(ids) }] : []),
      ],
      n ? u.plural(n, 'música selecionada', 'músicas selecionadas') : 'Seleção'
    );
  }
  function likeMany(ids, on) {
    let n = 0;
    for (const id of ids) if (!!L.tracks.get(id).liked !== on) (L.toggleLike(id, on), n++);
    toast(on ? `${u.plural(n, 'música adicionada', 'músicas adicionadas')} às Curtidas` : `${u.plural(n, 'música removida', 'músicas removidas')} das Curtidas`, { key: 'curtir' });
  }
  function queueMany(ids) {
    P.addToQueue(ids);
    toast(ids.length > 1 ? `${u.plural(ids.length, 'música adicionada', 'músicas adicionadas')} à fila` : 'Adicionada à fila', { key: 'fila' });
  }
  const nothing = () => toast('Nada para tocar aqui.');

  /* ---------- arrastar com o mouse ---------- */
  // Uma música, a seleção inteira, um álbum, um artista ou uma playlist vão para uma playlist da barra
  // lateral, para "Nova playlist" (que só aparece ali durante o arrasto) ou para a fila aberta. Dentro de
  // uma playlist, arrastar muda a ordem (VList.bindDrag).
  let drag = null; // { ids, list, name } enquanto dura
  let dropEl = null;
  function dropMark(el) {
    if (el === dropEl) return;
    if (dropEl) dropEl.classList.remove('aim');
    dropEl = el;
    if (el) el.classList.add('aim');
  }
  function startDrag(e, d, label) {
    drag = d;
    e.dataTransfer.effectAllowed = 'copyMove';
    e.dataTransfer.setData('text/plain', label);
    const g = document.createElement('div');
    g.className = 'drag-tip';
    g.textContent = label;
    document.body.append(g);
    e.dataTransfer.setDragImage(g, -12, -8);
    // Mudar a página no próprio dragstart cancela o arrasto no Chrome: fica para logo depois.
    setTimeout(() => {
      g.remove();
      if (drag) document.documentElement.classList.add('carrying');
    });
  }
  function endDrag() {
    const late = drag && drag.late;
    drag = null;
    dropMark(null);
    document.documentElement.classList.remove('carrying');
    if (late) refreshFast();
  }
  document.addEventListener('dragstart', (e) => {
    const m = e.target instanceof Element && e.target.closest('[data-menu][draggable="true"]');
    if (!m || drag) return;
    const r = resolve(m.dataset.menu);
    if (!r || !r.ids.length) return e.preventDefault();
    startDrag(e, { ids: r.ids, name: r.src.name }, `${r.src.name}, ${u.plural(r.ids.length, 'música', 'músicas')}`);
  });
  const dropZone = (e) => (drag && e.target instanceof Element ? e.target.closest('#side-pls a[data-id], #side-new, #queue') : null);
  document.addEventListener('dragover', (e) => {
    const z = dropZone(e);
    dropMark(z);
    if (!z) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('drop', (e) => {
    const z = dropZone(e);
    if (!z) return;
    e.preventDefault();
    const d = drag;
    endDrag();
    if (z.id === 'queue') queueMany(d.ids);
    else if (z.id === 'side-new') void newPlaylist(d.ids, d.name);
    else addTo(z.dataset.id, d.ids);
    if (d.list) selClear();
  });
  document.addEventListener('dragend', endDrag);
  // Se a linha arrastada saiu da página no meio do arrasto, o dragend não chega: o mouse andando de novo
  // (durante um arrasto ele não manda pointermove) mostra que acabou.
  addEventListener('pointermove', () => drag && endDrag(), { passive: true, capture: true });

  /* ---------- lista virtual de músicas ---------- */
  const ROW = 56;
  class VList {
    // o: { ids, items?, src, album, thumbs, numbers: 'index'|'track', playlist, header }
    constructor(el, o) {
      this.el = el;
      this.o = o;
      this.ids = o.ids;
      this.items = o.items || o.ids.map((id, i) => ({ id, i }));
      this.focusK = this.items.findIndex((it) => !it.disc);
      el.classList.add('tl');
      el.classList.toggle('noalb', !o.album);
      el.innerHTML =
        (o.header === false
          ? ''
          : `<div class="tl-h" aria-hidden="true"><span class="n">#</span><span>Título</span>${o.album ? '<span class="al">Álbum</span>' : ''}<span></span><span class="r">${icon('clock')}</span><span></span></div>`) +
        `<div class="tl-body" role="list" aria-label="${esc(o.label || 'Músicas')}"></div>`;
      this.body = el.lastElementChild;
      this.body.style.height = this.items.length * ROW + 'px';
      this.rows = new Map();
      this.draw = this.draw.bind(this);
      main.addEventListener('scroll', this.draw, { passive: true });
      this.ro = new ResizeObserver(this.draw);
      this.ro.observe(main);
      el._list = this;
      UI.lists.add(this);
      this.bind();
      this.draw();
    }
    destroy() {
      main.removeEventListener('scroll', this.draw);
      this.ro.disconnect();
      UI.lists.delete(this);
    }
    range(spare) {
      // Linhas perto da área visível (spare de folga de cada lado), sempre dentro da lista: 0 ≤ a ≤ b ≤ n.
      // Com a lista inteira bem acima da tela (busca ou artista rolados até o fim), o intervalo fica vazio.
      const r = this.body.getBoundingClientRect();
      const s = main.getBoundingClientRect();
      const n = this.items.length;
      const a = u.clamp(Math.floor((s.top - r.top) / ROW) - spare, 0, n);
      const b = u.clamp(Math.ceil((s.bottom - r.top) / ROW) + spare, a, n);
      return [a, b];
    }
    draw(force) {
      if (!this.body.isConnected) return;
      // Rolando, as linhas entram em grupos: enquanto há 4 prontas depois da borda da tela, não há o que montar.
      if (force !== true && this.drawn) {
        const [a, b] = this.range(4);
        if (a >= this.drawn[0] && b <= this.drawn[1]) return;
      }
      const [a, b] = (this.drawn = this.range(12));
      const focusedK = this.body.contains(document.activeElement) ? +document.activeElement.closest('[data-k]')?.dataset.k : null;
      for (const [k, el] of this.rows)
        if (force === true || k < a || k >= b) {
          el.remove();
          this.rows.delete(k);
        }
      let html = '';
      for (let k = a; k < b; k++) if (!this.rows.has(k)) html += this.row(k);
      if (html) {
        const tpl = document.createElement('template');
        tpl.innerHTML = html;
        for (const el of tpl.content.children) this.rows.set(+el.dataset.k, el);
        this.body.append(tpl.content);
      }
      if (focusedK != null && force === true && this.rows.has(focusedK)) this.rows.get(focusedK).focus({ preventScroll: true });
    }
    refresh() {
      this.draw(true);
    }
    row(k) {
      const it = this.items[k];
      const pos = `style="transform:translateY(${k * ROW}px)" data-k="${k}"`;
      if (it.disc) return `<div class="disc-h" ${pos} role="presentation">${icon('disc')}Disco ${it.disc}</div>`;
      const t = L.tracks.get(it.id);
      if (!t) return `<div class="tr off" ${pos}></div>`;
      const on = t.id === P.current;
      const ok = L.available(t) && L.playable(t);
      const s = sel.ids.has(t.id);
      const num = this.o.numbers === 'track' ? t.track || it.i + 1 : it.i + 1;
      const flag = !L.playable(t) ? `<span class="flag">${esc(t.codec)} não toca aqui</span>` : !L.available(t) ? '<span class="flag">indisponível</span>' : '';
      return `<div class="tr${on ? ' on' : ''}${ok ? '' : ' off'}${s ? ' sel' : ''}" role="listitem" ${pos} data-id="${t.id}" tabindex="${k === this.focusK ? 0 : -1}"${FINE ? ' draggable="true"' : ''} aria-label="${this.label(t, s)}">
<div class="n"><span class="num">${on ? eq(P.isPlaying()) : num}</span><button class="pb" data-act="row-play" tabindex="-1" aria-label="${on && P.isOn() ? 'Pausar' : 'Tocar'} ${esc(t.title)}">${icon(on && P.isOn() ? 'pause' : 'play')}</button></div>
<div class="ti">${this.o.thumbs ? cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover }) : ''}<div class="tt"><span class="tn">${esc(t.title)}${flag}</span><span class="ta">${artistLinks(t)}</span></div></div>
${this.o.album ? `<div class="al">${t.album ? `<a data-go="album" data-id="${L.albumOf.get(t.id)}" tabindex="-1" role="link">${esc(t.album)}</a>` : ''}</div>` : ''}
<button class="ib like" data-act="like" data-id="${t.id}" tabindex="-1" aria-pressed="${!!t.liked}" aria-label="${t.liked ? 'Descurtir' : 'Curtir'} ${esc(t.title)}">${icon(t.liked ? 'heartf' : 'heart')}</button>
<div class="dur">${u.fmtTime(t.duration)}</div>
<button class="ib mo" data-act="row-menu" tabindex="-1" aria-label="Mais opções para ${esc(t.title)}">${icon('more')}</button></div>`;
    }
    label(t, s) {
      return `${esc(t.title)}, ${esc(L.artistName(t))}${t.id === P.current ? ', tocando agora' : ''}${s ? ', selecionada' : ''}`;
    }
    // A seleção mudou: marca as linhas da tela sem trocá-las (trocar no primeiro clique engoliria o duplo).
    paintSel() {
      for (const r of this.rows.values()) {
        const t = r.dataset.id && L.tracks.get(r.dataset.id);
        if (!t) continue;
        const s = sel.ids.has(t.id);
        if (r.classList.contains('sel') === s) continue;
        r.classList.toggle('sel', s);
        r.setAttribute('aria-label', `${t.title}, ${L.artistName(t)}${t.id === P.current ? ', tocando agora' : ''}${s ? ', selecionada' : ''}`);
      }
    }
    // Os ids entre duas linhas da lista (as duas incluídas), de cima para baixo.
    between(a, b) {
      return this.items.slice(Math.min(a, b), Math.max(a, b) + 1).filter((it) => !it.disc).map((it) => it.id);
    }
    kOf(id) {
      return id == null ? -1 : this.items.findIndex((it) => it.id === id);
    }
    itemOf(el) {
      if (!(el instanceof Element)) el = el.parentElement; // quem arrasta um texto selecionado pega o texto, que não é elemento
      const r = el.closest('[data-k]');
      return r ? { k: +r.dataset.k, it: this.items[+r.dataset.k], el: r } : null;
    }
    play(k) {
      const it = this.items[k];
      if (!it || it.disc) return;
      const t = L.tracks.get(it.id);
      if (t && !L.available(t)) return V.emit('play-error', { track: t, code: 'session' });
      if (t && !L.playable(t)) return V.emit('play-error', { track: t, code: 'codec' });
      P.playContext(this.ids, it.i, this.o.src, {});
    }
    focusRow(k) {
      k = u.clamp(k, 0, this.items.length - 1);
      // Cabeçalho de disco não recebe foco: segue na direção do movimento ou, sem música desse lado
      // (Home ou PageUp chegando ao "Disco 1" do topo), volta para a primeira música do outro lado.
      if (this.items[k] && this.items[k].disc) {
        const d = k > this.focusK ? 1 : -1;
        k = this.items[k + d] && !this.items[k + d].disc ? k + d : k - d;
      }
      if (!this.items[k] || this.items[k].disc) return;
      this.focusK = k;
      const top = this.body.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop + k * ROW;
      if (top < main.scrollTop + 8) main.scrollTop = top - 8;
      else if (top + ROW > main.scrollTop + main.clientHeight - 8) main.scrollTop = top + ROW - main.clientHeight + 8;
      this.draw();
      for (const [kk, el] of this.rows) if (el.classList.contains('tr')) el.tabIndex = kk === k ? 0 : -1;
      const el = this.rows.get(k);
      if (el) el.focus({ preventScroll: true });
    }
    bind() {
      let pointer = 'mouse';
      const el = this.el;
      el.addEventListener('pointerdown', (e) => (pointer = e.pointerType));
      el.addEventListener('click', (e) => {
        const hit = this.itemOf(e.target);
        if (!hit || hit.it.disc) return;
        const ctrl = e.ctrlKey || e.metaKey;
        const marking = sel.mode || (pointer === 'mouse' && (ctrl || e.shiftKey));
        if (marking && !e.target.closest('button:not(.pb)')) {
          // Marcando: o clique vale para a linha inteira, inclusive por cima do nome do artista.
          e.preventDefault();
          e.stopPropagation();
          this.focusK = hit.k;
          const from = e.shiftKey ? this.kOf(sel.anchor) : -1;
          if (from >= 0) selSet(this.between(from, hit.k), { add: ctrl || sel.mode, anchor: sel.anchor });
          else selToggle(hit.it.id);
          return;
        }
        if (e.detail && pointer !== 'mouse' && e.target.closest('a')) {
          // Com o dedo, a linha inteira é a música: o nome do artista, de 16 px de altura, levava à página
          // dele quem só queria tocar. A página está no menu ⋯. (Um leitor de tela, sem detail, segue o link.)
          e.preventDefault();
          e.stopPropagation();
          return this.play(hit.k);
        }
        if (e.target.closest('[data-act],[data-go],a,button')) return;
        if (pointer !== 'mouse') return this.play(hit.k);
        selSet([hit.it.id]);
        this.focusK = hit.k;
      });
      el.addEventListener('dblclick', (e) => {
        if (sel.mode || e.ctrlKey || e.metaKey || e.shiftKey || e.target.closest('[data-act],[data-go],a,button')) return;
        const hit = this.itemOf(e.target);
        if (hit) this.play(hit.k);
      });
      el.addEventListener('focusin', (e) => {
        const hit = this.itemOf(e.target);
        if (hit && hit.el.classList.contains('tr')) {
          this.focusK = hit.k;
          for (const [kk, r] of this.rows) if (r.classList.contains('tr')) r.tabIndex = kk === hit.k ? 0 : -1;
        }
      });
      el.addEventListener('contextmenu', (e) => {
        const hit = this.itemOf(e.target);
        if (!hit || hit.it.disc) return;
        e.preventDefault();
        rowMenu({ x: e.clientX, y: e.clientY }, hit.it.id, this, hit.k);
      });
      el.addEventListener('keydown', (e) => {
        const hit = this.itemOf(e.target);
        if (!hit || e.target !== hit.el) return;
        const pl = this.o.playlist;
        const ctrl = e.ctrlKey || e.metaKey;
        // Andar sem Shift: a única marcada (por um clique) deixa de estar, e a seleção seguinte parte daqui.
        const move = (k) => {
          e.preventDefault();
          if (!sel.mode && sel.ids.size === 1) selClear();
          this.focusRow(k);
        };
        if (ctrl && e.key.toLowerCase() === 'a') {
          e.preventDefault();
          selSet(this.between(0, this.items.length - 1), { anchor: hit.it.id });
        } else if (ctrl && e.key === ' ') {
          e.preventDefault();
          selToggle(hit.it.id);
        } else if (ctrl) return;
        else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.shiftKey && !e.altKey) {
          // Shift + setas: a seleção vai da âncora até a música em foco.
          e.preventDefault();
          const from = this.kOf(sel.anchor);
          const base = from < 0 ? hit.k : from;
          this.focusRow(hit.k + (e.key === 'ArrowDown' ? 1 : -1));
          selSet(this.between(base, this.focusK), { anchor: this.items[base].id });
        } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.altKey && pl) {
          e.preventDefault();
          const to = hit.k + (e.key === 'ArrowDown' ? 1 : -1);
          if (this.items[to]) {
            L.movePlaylistItem(pl, hit.it.pi, this.items[to].pi);
            // Redesenha já: com a lista antiga na tela, a tecla seguinte (ou a repetição de quem
            // segura Alt + seta) moveria a música que está no lugar antigo, e não esta.
            UI.pendingFocus = to;
            refresh();
          }
        } else if (e.key === 'ArrowDown') move(hit.k + 1);
        else if (e.key === 'ArrowUp') move(hit.k - 1);
        else if (e.key === 'Home') move(0);
        else if (e.key === 'End') move(this.items.length - 1);
        else if (e.key === 'PageDown') move(hit.k + 10);
        else if (e.key === 'PageUp') move(hit.k - 10);
        else if (e.key === 'Enter') {
          e.preventDefault();
          if (sel.mode) selToggle(hit.it.id);
          else this.play(hit.k);
        }
        else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
          e.preventDefault();
          rowMenu(hit.el.querySelector('.mo'), hit.it.id, this, hit.k);
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && pl) {
          e.preventDefault();
          if (sel.ids.size > 1 && sel.ids.has(hit.it.id)) removeMany(pl, [...sel.ids]);
          else removeFromPlaylist(pl, hit.it);
          // O foco vai para a música que tomou o lugar da removida (sem isso, caía no <body>).
          UI.pendingFocus = hit.k;
          refresh();
        }
      });
      if (FINE) this.bindDrag();
    }
    // Arrastar com o mouse: leva a música (ou a seleção inteira) para uma playlist da barra lateral ou para a
    // fila e, dentro de uma playlist, muda a ordem.
    bindDrag() {
      const pl = this.o.playlist;
      let mark = null;
      const clear = () => mark && (mark.classList.remove('drop-before', 'drop-after'), (mark = null));
      const here = () => !!drag && drag.list === this;
      const target = (e) => {
        const y = e.clientY - this.body.getBoundingClientRect().top;
        const k = u.clamp(Math.floor(y / ROW), 0, this.items.length - 1);
        return { k, after: y - k * ROW > ROW / 2 };
      };
      this.body.addEventListener('dragstart', (e) => {
        const hit = this.itemOf(e.target);
        if (!hit || hit.it.disc) return;
        const many = sel.ids.size > 1 && sel.ids.has(hit.it.id);
        const ids = many ? [...sel.ids] : [hit.it.id];
        startDrag(e, { ids, list: this }, many ? u.plural(ids.length, 'música', 'músicas') : (L.tracks.get(hit.it.id) || {}).title || '');
      });
      if (!pl) return;
      this.body.addEventListener('dragover', (e) => {
        if (!here()) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        const { k, after } = target(e);
        clear();
        mark = this.rows.get(k);
        if (mark) mark.classList.add(after ? 'drop-after' : 'drop-before');
      });
      this.body.addEventListener('dragleave', (e) => !this.body.contains(e.relatedTarget) && clear());
      this.body.addEventListener('drop', (e) => {
        if (!here()) return;
        e.preventDefault();
        clear();
        const { k, after } = target(e);
        const p = L.playlists.get(pl);
        const next = this.items[k + 1];
        const before = after ? (next ? next.pi : p ? p.ids.length : 0) : this.items[k].pi;
        L.movePlaylistItems(pl, drag.ids, before);
        endDrag();
        refresh(); // a lista na tela precisa refletir a ordem nova antes do próximo arrasto
      });
      this.body.addEventListener('dragend', clear);
    }
    exportRows() {
      return this.items
        .filter((it) => !it.disc)
        .map((it) => L.tracks.get(it.id))
        .filter(Boolean)
        .map((t) => ({ Título: t.title, Artista: L.artistName(t), Álbum: t.album || '', Ano: t.year || '', Duração: u.fmtTime(t.duration), Curtida: t.liked ? 'sim' : '', Arquivo: t.path }));
    }
  }
  function mountList(el, o) {
    const l = new VList(el, o);
    // Uma busca refaz a lista sem trocar de tela: a seleção fica só com o que continua nela.
    if (sel.ids.size || sel.mode) queueMicrotask(selPrune);
    return l;
  }
  function updateRows(fn) {
    for (const l of UI.lists) l.refresh();
    if (fn) fn();
  }

  /* ---------- navegação ---------- */
  const TOP = ['inicio', 'busca', 'retrospectiva', 'biblioteca', 'albuns', 'artistas', 'musicas', 'curtidas', 'playlists', 'equalizador', 'ajustes'];
  // As quatro abas do celular. As outras telas ficam dentro de uma delas (TAB, abaixo) e têm a seta de voltar.
  const ROOT = ['inicio', 'busca', 'biblioteca', 'ajustes'];
  const SECTION = { album: 'albuns', artista: 'artistas', playlist: 'playlists', genero: 'busca', decada: 'busca', mix: 'inicio' };
  // No celular só há 4 abas: o que mora na Biblioteca acende a aba Biblioteca.
  const TAB = { albuns: 'biblioteca', artistas: 'biblioteca', musicas: 'biblioteca', curtidas: 'biblioteca', playlists: 'biblioteca', retrospectiva: 'biblioteca', album: 'biblioteca', artista: 'biblioteca', playlist: 'biblioteca', genero: 'busca', decada: 'busca', mix: 'inicio', equalizador: 'ajustes' };
  const sameRoute = (a, b) => a && b && a.v === b.v && String(a.id ?? '') === String(b.id ?? '');

  const keepPlace = () => UI.route && Object.assign(UI.route, { scroll: main.scrollTop, shelves: shelfPos(), focus: focusMark(document.activeElement) });
  // Telas compartilhadas do Modo CD. Guardar a pilha inteira da Clássica permite voltar a ela
  // depois, inclusive com a busca e a posição das prateleiras. O disco permanece montado por baixo.
  function beginCdPage() {
    keepPlace();
    selClear();
    const { route, hist, hi, q } = UI;
    const back = () => {
      step(-1);
      if (UI.cdPage) UI.cdPage.off = onBack(back);
    };
    UI.cdPage = { previous: { route, hist, hi, q }, off: onBack(back) };
    UI.hist = [];
    UI.hi = -1;
    UI.route = null;
    UI.q = $('#q').value = '';
    $('#fx').inert = true;
    $('#app').inert = false;
    document.documentElement.classList.add('cd-page');
    V.fluxo.suspend();
    startLoop();
  }
  function closeCdPage() {
    if (!UI.cdPage) return;
    closeMenu();
    selClear();
    UI.cdPage.off();
    Object.assign(UI, UI.cdPage.previous);
    UI.cdPage = null;
    $('#q').value = UI.q;
    $('#app').inert = true;
    $('#fx').inert = false;
    document.documentElement.classList.remove('cd-page');
    if (UI.route) render({ scroll: UI.route.scroll, shelves: UI.route.shelves });
    V.fluxo.resume();
  }
  function go(route, opts = {}) {
    if (typeof route === 'string') route = { v: route };
    if (!V.views[route.v]) route = { v: 'inicio' };
    closeMenu();
    // No disco, os destinos com encarte abrem nele. Em Navegar, inclusive nos links internos,
    // ficam disponíveis as páginas completas, com todas as ações de cada lista.
    if (fluxoOn() && !opts.replace && !opts.silent) {
      if (!opts.page && V.fluxo.goTo(route)) return;
      beginCdPage();
    }
    // A entrada explícita “Gêneros e décadas” também funciona depois de uma pesquisa na página.
    if (opts.page && route.v === 'busca' && UI.q) {
      UI.q = $('#q').value = '';
      if (UI.route?.v === 'busca') opts = { ...opts, replace: true, force: true };
    }
    const inNp = !$('#np').hidden;
    if (inNp && !opts.keepNp) closeNp();
    if (UI.mobile.matches && !$('#queue').hidden) toggleQueue(false);
    if (sameRoute(route, UI.route) && !opts.force) {
      main.scrollTo({ top: 0, behavior: u.glide() });
      return;
    }
    keepPlace();
    if (opts.replace && UI.hi >= 0) UI.hist[UI.hi] = route;
    else {
      UI.hist = UI.hist.slice(0, UI.hi + 1);
      UI.hist.push(route);
      UI.hi = UI.hist.length - 1;
    }
    const land = inNp ? null : V.viagem.leave(route, opts); // a capa do cartão vai até o alto da tela nova
    UI.route = route;
    render({ scroll: 0, focus: !opts.silent });
    land?.();
  }
  // Aberta direto (pelo endereço, ou ao reabrir o app), uma tela do celular não tem anterior: Voltar leva à aba dela.
  // Antes da primeira tela (UI.route ainda null, ou a biblioteca que não abriu), não há aba: o Voltar fecha o que estiver aberto.
  // Uma parte de Ajustes é uma tela dentro dela mesma.
  const inner = (r) => !ROOT.includes(r.v) || (r.v === 'ajustes' && !!r.id);
  const upper = () => (UI.mobile.matches && UI.route && inner(UI.route) ? TAB[UI.route.v] || (UI.route.v === 'ajustes' ? 'ajustes' : 'inicio') : '');
  function step(d) {
    const i = UI.hi + d;
    if (i < 0 && UI.cdPage) return closeCdPage();
    if (i < 0 && upper()) return go(upper(), { replace: true, back: true });
    if (i < 0 || i >= UI.hist.length) return;
    keepPlace();
    const inside = view.contains(document.activeElement);
    const land = V.viagem.leave(UI.hist[i], { back: d < 0, ahead: d > 0 });
    UI.hi = i;
    UI.route = UI.hist[i];
    render({ scroll: UI.route.scroll || 0, shelves: UI.route.shelves });
    // O foco, que estava na tela que saiu, volta para onde estava nesta (o álbum aberto daqui, por exemplo).
    if (inside) focusAgain(UI.route.focus);
    land();
  }
  // O endereço que a tela atual pede: o dela, ou o da seção de que ela faz parte (um álbum: #albuns).
  const hashName = () => (TOP.includes(UI.route.v) ? UI.route.v : SECTION[UI.route.v] || 'inicio');
  function syncHash() {
    if (UI.cdPage) return; // o endereço continua sendo o da tela que estava sob o CD
    const name = hashName();
    if (location.hash.slice(1) === name) return;
    try {
      location.replace('#' + name);
    } catch {}
  }
  // No celular, com a capa e o nome à vista, a barra do alto não repete o nome e continua a cor da capa. O nome entra
  // nela quando o da página sobe para fora da tela.
  const heroSeen = new IntersectionObserver((es) => $('.top').classList.toggle('on-hero', es.pop().isIntersecting), { root: main });
  function seeHero() {
    const top = $('.top');
    const hero = view.querySelector('.hero');
    const h1 = hero && hero.querySelector('h1');
    heroSeen.disconnect();
    top.classList.toggle('on-hero', !!h1 && h1.getBoundingClientRect().bottom > main.getBoundingClientRect().top);
    if (!h1) return;
    top.style.setProperty('--tint', getComputedStyle(hero).getPropertyValue('--tint'));
    heroSeen.observe(h1);
  }
  function render(o = {}) {
    const r = UI.route;
    for (const l of [...UI.lists]) l.destroy();
    UI.exportFn = null;
    const out = (V.views[r.v] || V.views.inicio)(r) || {};
    const pos = o.keep ? shelfPos() : o.shelves;
    view.innerHTML = out.html || '';
    $('#top-title').textContent = out.bar || out.title || '';
    const top = $('.top');
    top.classList.toggle('sub', inner(r));
    top.dataset.v = r.v;
    if (out.mount) out.mount(view);
    if (o.keep) main.scrollTop = o.keep;
    else main.scrollTop = o.scroll || 0;
    seeHero();
    if (pos && pos.size) for (const sh of shelves()) if (pos.has(shelfName(sh))) sh.scrollLeft = pos.get(shelfName(sh));
    for (const l of UI.lists) l.draw();
    const nav = TOP.includes(r.v) ? r.v : SECTION[r.v] || '';
    const tab = TAB[r.v] || r.v;
    for (const a of $$('[data-nav]')) {
      const on = a.dataset.nav === (a.closest('.tabs') ? tab : nav);
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    for (const a of $$('#side-pls a')) a.classList.toggle('on', r.v === 'playlist' && r.id === a.dataset.id);
    $('#back').disabled = !UI.cdPage && UI.hi <= 0 && !upper();
    $('#fwd').disabled = UI.hi >= UI.hist.length - 1;
    syncHash();
    // No título, para o leitor de tela dizer qual é a tela; mas não se ela já pôs o foco num campo (a busca do celular).
    if (o.focus && !o.keep && !view.contains(document.activeElement)) {
      const h = view.querySelector('h1');
      if (h) {
        h.tabIndex = -1;
        h.focus({ preventScroll: true });
      }
    }
    if (UI.pendingFocus != null) {
      const l = [...UI.lists][0];
      if (l) l.focusRow(UI.pendingFocus);
      UI.pendingFocus = null;
    }
    selPrune();
    armBack();
    V.emit('view', r);
  }
  // Redesenha a tela atual mantendo a rolagem e o foco (depois de importar, curtir, etc.).
  // O foco volta para o controle equivalente na tela nova: mesmo id, ou mesma ação e mesmo item.
  const FOCUS_ATTRS = ['data-act', 'data-go', 'data-id', 'data-ctx', 'data-i', 'data-k', 'data-key', 'data-val', 'data-tab', 'data-dir', 'data-mt'];
  // As partes da página que são refeitas com o foco dentro.
  const zoneOf = (el) => (!el ? '' : view.contains(el) ? '#view' : el.closest('#side-pls') ? '#side-pls' : '');
  function focusKey(el) {
    if (el.matches('h1')) return 'h1'; // o título, que recebe o foco ao trocar de tela
    if (el.id) return '#' + CSS.escape(el.id);
    const sel = FOCUS_ATTRS.filter((a) => el.hasAttribute(a)).map((a) => `[${a}="${CSS.escape(el.getAttribute(a))}"]`).join('');
    return sel ? el.tagName.toLowerCase() + sel : null;
  }
  // O mesmo álbum pode estar em duas prateleiras, e as setas de todas são iguais: vale a ordem na tela.
  function focusMark(el) {
    const zone = zoneOf(el);
    const key = zone && focusKey(el);
    return key ? { zone, key, nth: $$(key, $(zone)).indexOf(el) } : null;
  }
  // Põe o foco no elemento marcado, do jeito que ele está na tela de agora. Sem ele, no título.
  function focusAgain(mark) {
    const els = mark ? $$(mark.key, $(mark.zone)) : [];
    const el = els[mark ? mark.nth : 0] || els[0] || view.querySelector('h1');
    if (!el) return;
    if (el.matches('h1')) el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }
  // Guarda quem tem o foco e devolve a função que o entrega de volta. Se a tela foi refeita nesse meio-tempo
  // (renomear uma playlist, por exemplo), ele vai para o elemento que ficou no lugar. O mesmo vale para uma janela
  // que estava por baixo de outra: a do equalizador se redesenha a cada mudança feita no editor.
  function holdFocus(el) {
    const mark = focusMark(el);
    const box = el && el.closest('.dlg');
    const key = box && focusKey(el);
    return () => {
      const to = el && el !== document.body && el.isConnected ? el : key && box.querySelector(key);
      if (to) to.focus({ preventScroll: true });
      else if (mark) focusAgain(mark);
    };
  }
  const refresh = () => {
    if (!UI.route) return;
    if (drag) return void (drag.late = true); // trocar as linhas no meio de um arrasto o cancelaria
    V.viagem.stop();
    const mark = UI.pendingFocus == null && focusMark(document.activeElement);
    render({ keep: main.scrollTop || 0.01 });
    if (mark && $(mark.zone).querySelector(mark.key)) focusAgain(mark);
  };
  // Durante uma importação, a tela se atualiza a cada poucos segundos (os índices são refeitos a
  // cada 2 s), mas não no meio de uma rolagem, um toque ou uma tecla: espera a pessoa parar.
  let busyAt = 0;
  const busy = () => (busyAt = Date.now());
  for (const ev of ['wheel', 'touchmove', 'pointerdown', 'keydown']) addEventListener(ev, busy, { passive: true, capture: true });
  main.addEventListener('scroll', busy, { passive: true });
  // Com o dedo na tela, nada é refeito: trocar o que está embaixo dele interromperia a rolagem.
  // O fim do toque chega ao elemento onde ele começou e, se esse elemento já saiu da página (uma linha da
  // lista, depois de rolar bastante), só a ele: por isso quem escuta o fim é ele, e não a janela.
  let finger = false;
  const lift = (e) => {
    finger = e.touches.length > 0;
    unpress(e.type === 'touchend');
    e.currentTarget.removeEventListener('touchend', lift);
    e.currentTarget.removeEventListener('touchcancel', lift);
  };
  addEventListener('touchstart', (e) => {
    finger = true;
    e.target.addEventListener('touchend', lift, { passive: true });
    e.target.addEventListener('touchcancel', lift, { passive: true });
    pressOn(e);
  }, { passive: true, capture: true });
  // O cartão e a linha da música respondem ao dedo antes de a outra tela aparecer (2.3, .press no app.css). Só com ele
  // parado há 60 ms: quem encosta para rolar, ou para parar uma rolagem, não vê nada acender. Um toque mais curto que isso
  // acende ao soltar, pelo tempo de se ver.
  const SEEN = 110;
  let press = null; // { el, x, y, timer, at: quando acendeu }
  let rolled = 0;
  function pressOn(e) {
    unpress();
    const el = e.touches.length === 1 && performance.now() - rolled > 120 && e.target.closest('.card, .best, .genre, .lib-item, .tr');
    const btn = el && e.target.closest('button'); // os outros botões dentro deles (⋯, tocar) já respondem por si
    if (!el || (btn && btn !== el && el.contains(btn) && !btn.matches('.c-link'))) return;
    const { clientX: x, clientY: y } = e.touches[0];
    press = { el, x, y, at: 0, timer: setTimeout(() => (press.at = performance.now(), el.classList.add('press')), 60) };
  }
  function unpress(tapped) {
    const was = press;
    press = null;
    if (!was) return;
    clearTimeout(was.timer);
    if (tapped && !was.at) was.el.classList.add('press');
    const left = tapped ? SEEN - (was.at && performance.now() - was.at) : 0;
    const off = () => (!press || press.el !== was.el) && was.el.classList.remove('press');
    if (left > 0) setTimeout(off, left);
    else off();
  }
  addEventListener('touchmove', (e) => {
    if (press && Math.hypot(e.touches[0].clientX - press.x, e.touches[0].clientY - press.y) > 6) unpress();
  }, { passive: true, capture: true });
  addEventListener('scroll', () => {
    rolled = performance.now();
    unpress();
  }, { passive: true, capture: true });
  // Encostar o dedo num controle deslizante já muda o valor dele: o navegador não espera para saber se vem um
  // arrasto. Quem só queria rolar a tela a partir dali mudava a curva, a intensidade ou o ponto da música. Aqui o valor
  // do encostar fica de lado: vale se o dedo levantar ali mesmo (um toque naquele ponto). Num arrasto de lado, valem os
  // do arrasto, que vêm depois; se a tela rolar, nada muda.
  let slide = null; // { el, was: o valor de antes, at: o do encostar, still: o dedo ainda não andou, x, y }
  addEventListener('touchstart', (e) => {
    const el = e.target;
    const t = e.touches[0];
    slide = e.touches.length === 1 && el instanceof HTMLInputElement && el.type === 'range' ? { el, was: el.value, at: null, still: true, x: t.clientX, y: t.clientY } : null;
  }, { passive: true, capture: true });
  addEventListener('input', (e) => {
    if (!slide || e.target !== slide.el) return;
    if (!slide.still) return void (slide = null); // já é um arrasto
    slide.at = slide.el.value;
    slide.el.value = slide.was;
    e.stopImmediatePropagation();
  }, true);
  addEventListener('touchmove', (e) => {
    if (!slide) return;
    slide.still = false;
    const t = e.touches[0];
    if (Math.hypot(t.clientX - slide.x, t.clientY - slide.y) > 10) slide = null;
  }, { passive: true, capture: true });
  addEventListener('touchend', () => {
    const s = slide;
    slide = null;
    if (!s || s.at === null) return;
    s.el.value = s.at;
    s.el.dispatchEvent(new Event('input', { bubbles: true })); // o "change" do navegador vem em seguida
  }, { passive: true, capture: true });
  for (const ev of ['touchcancel', 'pointercancel']) addEventListener(ev, () => (slide = null), true);
  const whenIdle = (fn) => {
    const d = u.debounce(() => (finger || Date.now() - busyAt < 1500 ? d() : fn()), 1500);
    return d;
  };
  // O que muda sozinho (músicas e escutas chegando, capas) redesenha a tela. A do equalizador troca só as partes
  // que mudaram: refeita inteira, soltaria o controle no meio do arrasto e levaria o cursor da busca para o começo.
  // Com o dedo na tela, ou a capa ainda no caminho (viagem.js), espera.
  const renew = () => (UI.route && UI.route.v === 'equalizador' ? V.eqTela.paint() : refresh());
  const refreshFast = u.debounce(() => (finger || V.viagem.busy() ? refreshFast() : renew()), 250);
  const refreshSlow = whenIdle(renew);
  // Músicas chegando aos montes (importação, ou vindo de outro aparelho): a tela espera a pessoa parar.
  const bulk = () => !!(L.importing || (V.sync && V.sync.receiving));
  const refreshSoon = () => (bulk() ? refreshSlow() : refreshFast());
  const results = () => UI.renderResults && UI.renderResults();
  const resultsSlow = whenIdle(results);

  /* ---------- menus ---------- */
  let menuEl = null;
  let menuRefocus = null; // devolve o foco a quem abriu o menu
  let menuBack = null;
  function closeMenu(restore) {
    if (!menuEl) return;
    menuEl.remove();
    menuEl = null;
    menuBack();
    document.removeEventListener('pointerdown', outside, true);
    if (restore) menuRefocus();
  }
  // Com o mouse, o clique que fecha o menu também vale para o que foi clicado. Com o dedo, ele só fecha: o menu
  // cobre quase toda a tela do celular, e quem toca fora quer sair dele, não tocar a música que está ali.
  function outside(e) {
    if (!menuEl || menuEl.contains(e.target)) return;
    closeMenu();
    if (e.pointerType !== 'touch') return;
    e.stopPropagation(); // a barra e o disco do Modo CD agem já no começo do toque
    const eat = (c) => {
      removeEventListener('click', eat, true);
      removeEventListener('pointerdown', eat, true); // o toque virou rolagem: o próximo já não é dele
      if (c.type === 'click' && c.pointerId === e.pointerId) (c.preventDefault(), c.stopPropagation());
    };
    addEventListener('click', eat, true);
    addEventListener('pointerdown', eat, true);
  }
  // items: [{ label, icon, run, danger, key, on, sub: () => items }, '-', { head: 'texto' }]
  // on (true ou false): item que liga e desliga, com um ✓ quando ligado.
  function menu(anchor, items, title) {
    closeMenu();
    menuRefocus = holdFocus(anchor instanceof Element ? anchor : document.activeElement);
    const el = document.createElement('div');
    el.className = 'menu';
    el.setAttribute('role', 'menu');
    if (title) el.setAttribute('aria-label', title);
    const fill = (list, back) => {
      el.innerHTML = '';
      el.classList.toggle('cd-submenu', !!back && anchor instanceof Element && anchor.dataset.act === 'fx-menu');
      const shown = back ? [{ label: 'Voltar', icon: 'left', run: () => (fill(back.list, back.back), false) }, '-', ...list] : list;
      shown.forEach((it) => {
        if (it === '-') return el.insertAdjacentHTML('beforeend', '<hr>');
        if (it.head) return el.insertAdjacentHTML('beforeend', `<div class="mh">${esc(it.head)}</div>`);
        const b = document.createElement('button');
        b.setAttribute('role', it.on === undefined ? 'menuitem' : 'menuitemcheckbox');
        if (it.on !== undefined) b.setAttribute('aria-checked', String(it.on));
        if (it.sub) b.setAttribute('aria-haspopup', 'menu');
        if (it.danger) b.className = 'danger';
        b.innerHTML = `${it.icon === '' ? '' : icon(it.icon || 'note')}<span>${esc(it.label)}</span>${it.sub ? `<span class="k">${icon('right')}</span>` : it.on ? `<span class="k on">${icon('check')}</span>` : it.key ? `<span class="k">${esc(it.key)}</span>` : ''}`;
        b.onclick = () => {
          if (it.sub) return fill(it.sub(), { list, back });
          const keep = it.run && it.run() === false;
          if (!keep) closeMenu(true);
        };
        el.append(b);
      });
      el.scrollTop = 0;
      place();
      const first = el.querySelector('button');
      if (first) first.focus({ preventScroll: true });
    };
    // Um submenu (as playlists, por exemplo) pode ser bem mais alto que o menu de onde saiu: a posição é
    // refeita a cada lista, para nada passar da borda da tela.
    const r = anchor instanceof Element ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
    const place = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const x = Math.min(anchor instanceof Element ? r.right - w : r.left, innerWidth - w - 8);
      let y = r.bottom + 6;
      // Com o foco num botão, dá para rolar até ele sair da vista e apertar Enter: o menu abre na borda, à vista.
      if (y + h > innerHeight - 8) y = r.top - h - 6 >= 8 ? Math.min(r.top, innerHeight) - h - 6 : innerHeight - h - 8;
      el.style.left = Math.max(8, x) + 'px';
      el.style.top = Math.max(8, y) + 'px';
    };
    // entra na página antes de preencher: foco num botão fora do documento não pega
    $('#layer').append(el);
    menuEl = el;
    menuBack = onBack(() => closeMenu(true));
    fill(items);
    el.addEventListener('keydown', (e) => {
      const bs = [...el.querySelectorAll('button')];
      const i = bs.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') (e.preventDefault(), bs[(i + 1) % bs.length].focus());
      else if (e.key === 'ArrowUp') (e.preventDefault(), bs[(i - 1 + bs.length) % bs.length].focus());
      else if (e.key === 'Home') (e.preventDefault(), bs[0].focus());
      else if (e.key === 'End') (e.preventDefault(), bs[bs.length - 1].focus());
      else if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), closeMenu(true));
      else if (e.key === 'Tab') closeMenu(true); // o foco volta para quem abriu o menu, e o Tab segue dali
    });
    setTimeout(() => document.addEventListener('pointerdown', outside, true));
  }

  // O menu "Adicionar à playlist". O ✓ marca as playlists que já têm a música (ou todas as escolhidas), e
  // escolher uma delas tira de lá: o mesmo menu serve para conferir, pôr e tirar. after: roda depois da
  // escolha; name: sugestão de nome para "Nova playlist…" (o do álbum, por exemplo).
  function playlistSub(ids, after, name) {
    const done = () => after && after();
    return () => {
      const list = [...L.playlists.values()].sort((a, b) => b.updated - a.updated);
      const has = (p) => {
        const set = new Set(p.ids);
        return ids.length > 0 && ids.every((id) => set.has(id));
      };
      return [
        { label: 'Nova playlist…', icon: 'plus', run: () => void newPlaylist(ids, name).then((p) => p && done()) },
        ...(list.length ? ['-'] : []),
        ...list.map((p) => ({
          label: p.name,
          icon: 'list',
          on: has(p),
          run: () => {
            if (has(p)) removeMany(p.id, ids);
            else addTo(p.id, ids);
            done();
          },
        })),
      ];
    };
  }
  const openPlaylist = (p) => ({ key: 'playlist', action: 'Abrir', run: () => leaveTo({ v: 'playlist', id: p.id }) });
  function addTo(pid, ids) {
    const p = L.playlists.get(pid);
    if (!p) return;
    const had = new Set(p.ids);
    const fresh = new Set(ids.filter((id) => !had.has(id)));
    if (!fresh.size) return toast(`Já ${ids.length > 1 ? 'estavam' : 'estava'} em “${p.name}”`, openPlaylist(p));
    L.addToPlaylist(pid, [...fresh]);
    const old = ids.length - fresh.size;
    toast(`${ids.length > 1 ? u.plural(fresh.size, 'música adicionada', 'músicas adicionadas') : 'Adicionada'} a “${p.name}”${old > 0 ? ` (${old === 1 ? 'uma já estava' : `${u.num(old)} já estavam`})` : ''}`, {
      key: 'playlist',
      action: 'Desfazer',
      run: () => {
        const now = L.playlists.get(pid); // outro aparelho pode ter mudado a playlist nesse meio-tempo
        if (now) L.setPlaylistIds(pid, now.ids.filter((id) => !fresh.has(id)));
      },
    });
  }
  // O nome que uma playlist nova recebe antes de a pessoa escolher: o primeiro número ainda livre.
  function nextName() {
    const names = new Set([...L.playlists.values()].map((p) => p.name));
    let n = L.playlists.size + 1;
    while (names.has(`Minha playlist nº ${n}`)) n++;
    return `Minha playlist nº ${n}`;
  }
  // Com as músicas já escolhidas só falta o nome; sem nenhuma, abre a tela de montar (montar.js).
  async function newPlaylist(ids = [], suggested = '') {
    if (!ids.length) return void V.montar.open();
    const name = await promptDlg('Nova playlist', 'Nome da playlist', suggested || nextName(), 'Criar');
    if (!name) return null;
    const p = L.createPlaylist(name, ids);
    toast(`Playlist “${p.name}” criada com ${u.plural(p.ids.length, 'música', 'músicas')}`, openPlaylist(p));
    return p;
  }
  // Devolve à playlist o que saiu, no lugar de antes, sem perder o que mudou nela desde então.
  function undoList(pid, before, after) {
    if (!L.undoPlaylist(pid, before, after)) toast('A playlist mudou. Mantive a ordem atual.');
  }
  function removeMany(pid, ids) {
    const p = L.playlists.get(pid);
    if (!p) return;
    const before = p.ids.slice();
    const gone = new Set(ids);
    const after = before.filter((id) => !gone.has(id));
    L.setPlaylistIds(pid, after, true);
    const n = before.length - p.ids.length;
    toast(`${n > 1 ? u.plural(n, 'música removida', 'músicas removidas') : 'Removida'} de “${p.name}”`, { key: 'playlist', action: 'Desfazer', run: () => undoList(pid, before, after) });
  }
  const removeFromPlaylist = (pid, it) => removeMany(pid, [it.id]);
  // Arruma a playlist de uma vez (não é um filtro de exibição): a ordem nova fica guardada, e dá para
  // desfazer. As que não estão neste aparelho continuam na playlist, no fim.
  const ORDERS = [['artist', 'Por artista', 'por artista'], ['title', 'Por título', 'por título'], ['album', 'Por álbum', 'por álbum'], ['plays', 'Mais ouvidas primeiro', 'das mais ouvidas para as menos'], ['added', 'Recém-chegadas primeiro', 'das mais novas na biblioteca para as mais antigas']];
  function sortPlaylist(pid, key) {
    const p = L.playlists.get(pid);
    if (!p) return;
    const before = p.ids.slice();
    const here = L.playlistTracks(p);
    const next = key === 'shuffle' ? u.shuffle(here.slice()) : L.sorted(here, key);
    const after = [...next, ...before.filter((id) => !L.tracks.has(id))];
    L.setPlaylistIds(pid, after, true);
    const o = ORDERS.find((x) => x[0] === key);
    toast(o ? `“${p.name}” em ordem ${o[2]}` : `“${p.name}” embaralhada`, { key: 'playlist', action: 'Desfazer', run: () => undoList(pid, before, after) });
  }
  function duplicatePlaylist(pid) {
    const p = L.playlists.get(pid);
    if (!p) return;
    const c = L.createPlaylist(`${p.name} (cópia)`, p.ids);
    toast(`“${c.name}” criada`, openPlaylist(c));
  }
  // A música que toca, a fila manual e o resto do que está tocando, na ordem em que vêm.
  function saveQueue() {
    const up = P.upcoming(Infinity);
    const ids = [...new Set([P.current, ...up.queue, ...up.next])].filter((id) => L.tracks.has(id));
    if (!ids.length) return toast('Nada na fila para salvar.');
    void newPlaylist(ids);
  }
  function clearQueue() {
    const was = P.queue.slice();
    P.clearQueue();
    toast('Fila limpa', { key: 'fila', action: 'Desfazer', run: () => P.playNext(was) });
  }
  // O "+" da música que toca: em qual playlist ela entra (ou de qual sai).
  function addCurrent(anchor) {
    if (!P.current) return toast('Nada tocando.');
    menu(anchor, playlistSub([P.current])(), 'Adicionar à playlist');
  }

  /* O timer para parar de tocar (P.nap, player.js): fica no ⋯ da música que toca e, enquanto conta, também à vista: na barra,
     em "Tocando agora" e no alto do Modo CD. */
  const NAPS = [[15, 'Em 15 minutos'], [30, 'Em 30 minutos'], [45, 'Em 45 minutos'], [60, 'Em 1 hora'], ['end', 'No fim desta música']];
  const napMin = () => (P.nap && P.nap.at ? Math.max(1, Math.ceil((P.nap.at - Date.now()) / 60000)) : 0);
  function setNap(min) {
    P.sleepIn(min);
    toast(!min ? 'Não vai mais parar de tocar.' : `Vai parar de tocar ${min === 'end' ? 'no fim desta música' : `em ${min === 60 ? '1 hora' : `${min} minutos`}`}.`, { key: 'timer' });
  }
  const napItems = () => [...(P.nap ? [{ label: 'Não parar mais', icon: 'x', run: () => setNap(0) }, '-'] : []), ...NAPS.map(([min, label]) => ({ label, icon: 'clock', ...(min === 'end' && P.nap ? { on: !!P.nap.end } : {}), run: () => setNap(min) }))];
  function napMenu(el) {
    menu(el, napItems(), 'Parar de tocar');
    // Sem o timer, o botão dele some: o foco passa para um vizinho.
    menuRefocus = () => (el.hidden ? el.closest('section, footer').querySelector('[data-act="np-menu"], [data-act="fx-menu"], #b-queue') : el).focus({ preventScroll: true });
  }
  function paintNap() {
    const min = napMin();
    const say = (time) => `Vai parar de tocar ${min ? `em ${time}` : 'no fim da música'}`;
    for (const el of $$('.nap')) {
      const text = el.querySelector('span');
      el.hidden = !P.nap;
      el.title = say(u.plural(min, 'minuto', 'minutos'));
      el.setAttribute('aria-label', text ? say(`${min} min`) : el.title); // com o tempo à vista, o nome repete o que se lê
      if (text) text.innerHTML = min ? min + '<span> min</span>' : '<span>Fim da música</span>'; // no celular, só a lua e o número
    }
  }
  V.on('nap', paintNap);

  // "Ir para o artista": com mais de um artista, abre a lista deles (como no Spotify).
  function artistItems(names, but) {
    const seen = new Set([but]);
    const list = names.map((n) => ({ n, id: artistId(n) })).filter((x) => x.id && !seen.has(x.id) && seen.add(x.id));
    const to = (x) => () => go({ v: 'artista', id: x.id });
    // Na página de um deles (`but`), "o artista" não diria qual.
    if (list.length < 2) return list.map((x) => ({ label: but && names.length > 1 ? `Ir para ${x.n}` : 'Ir para o artista', icon: 'artist', run: to(x) }));
    return [{ label: 'Ir para o artista', icon: 'artist', sub: () => list.map((x) => ({ label: x.n, icon: 'artist', run: to(x) })) }];
  }
  // more: { first, last }, o que a tela de onde o menu abriu põe no começo dele e antes de "Remover da biblioteca".
  function trackMenu(anchor, id, list, k, { first = [], last = [] } = {}) {
    const t = L.tracks.get(id);
    if (!t) return;
    // Numa música de "A seguir", k é o lugar dela quando o menu abriu; a lista pode ter andado desde então.
    const ahead = !!list && !!list.ahead;
    const there = (fn) => () => ((k = V.ordem.where(id, k)) < 0 ? undefined : fn(k));
    const albumId = L.albumOf.get(id);
    const pl = list && list.o.playlist;
    const now = !list && id === P.current; // o ⋯ da música que está tocando: ali, tocar, curtir e + já estão à vista
    const cd = now && fluxoOn() && V.rotulo.playing(t);
    const at = (list && !ahead && !fluxoOn() && UI.route) || {}; // a página em que a lista está: "Ir para" ela não leva a lugar nenhum
    menu(
      anchor,
      [
        ...first,
        ...(now
          ? []
          : [
              { label: 'Tocar', icon: 'play', run: ahead ? there((n) => P.playAhead(n)) : () => (list ? list.play(k) : P.playContext([id], 0, null)) },
              ...(ahead
                ? [
                    ...(k > 0 ? [{ label: 'Tocar a seguir', icon: 'queue', run: there((n) => V.ordem.move(n, 0)) }] : []),
                    ...(k >= P.queue.length ? [{ label: 'Tirar de “A seguir”', icon: 'x', run: there((n) => V.ordem.remove(n)) }] : []), // as postas na fila à mão têm o ✕ à vista
                  ]
                : [
                    { label: 'Tocar a seguir', icon: 'queue', run: () => (P.playNext([id]), toast('Vai tocar a seguir', { key: 'fila' })) },
                    { label: 'Adicionar à fila', icon: 'list', run: () => queueMany([id]) },
                  ]),
              { label: 'Adicionar à playlist', icon: 'plus', sub: playlistSub([id]) },
              { label: t.liked ? 'Descurtir' : 'Curtir', icon: t.liked ? 'heartf' : 'heart', run: () => like(id) },
              ...(list && list.paintSel && list.items.length > 1 ? [{ label: 'Selecionar', icon: 'check', key: FINE ? 'Ctrl + clique' : '', run: () => selStart(id) }] : []),
              '-',
            ]),
        ...(cd ? [{ label: 'Personalizar CD', icon: 'edit', run: () => void V.rotulo.edit(cd) }] : []),
        ...(albumId && t.album && !(at.v === 'album' && at.id === albumId) ? [{ label: 'Ir para o álbum', icon: 'album', run: () => go({ v: 'album', id: albumId }) }] : []),
        ...artistItems(L.artistsOf(t), at.v === 'artista' ? at.id : null),
        ...(pl ? [{ label: 'Remover desta playlist', icon: 'x', run: () => removeFromPlaylist(pl, list.items[k]) }] : []),
        ...(now ? [{ label: 'Meus vídeos', icon: 'folder', run: () => void V.trecho.videos() }] : []), // compartilhar um trecho tem o botão dele, à vista
        ...(now && t.src !== 'demo' ? [{ label: t.lyr ? 'Trocar letra…' : 'Buscar letra…', icon: 'mic', run: () => void V.letras.pick(id) }] : []),
        { label: 'Equalização…', icon: 'eq', run: () => void V.eqTela.open('t:' + id) },
        ...(now ? [{ label: !P.nap ? 'Parar de tocar…' : P.nap.end ? 'Vai parar no fim da música' : `Vai parar em ${napMin()} min`, icon: 'moon', sub: napItems }] : []),
        ...(now && !$('#np').hidden ? [] : [{ label: 'Detalhes do arquivo', icon: 'info', run: () => void details(t) }]), // em "Tocando agora", é uma das abas
        ...last,
        '-',
        { label: 'Remover da biblioteca', icon: 'trash', danger: true, run: () => void removeTracksAsk([id]) },
      ],
      t.title
    );
  }
  // O menu de uma música de "A seguir" (n: o lugar dela na lista, como em ordem.js).
  const AHEAD = { ahead: true, o: {} };
  function aheadMenu(anchor, n) {
    const { queue, next } = P.upcoming(Infinity);
    trackMenu(anchor, n < queue.length ? queue[n] : next[n - queue.length], AHEAD, n);
  }
  // O menu ⋯ (ou o botão direito) de uma linha: com várias marcadas e esta entre elas, vale para todas.
  function rowMenu(anchor, id, list, k) {
    if (sel.ids.size > 1 && sel.ids.has(id)) return selMenu(anchor);
    if (sel.ids.size > 1 && !sel.mode) selSet([id]);
    trackMenu(anchor, id, list, k);
  }
  // edit(itens): a Coleção do Modo CD tira e põe itens (encarte.js).
  function ctxMenu(anchor, ctx, edit = (items) => items) {
    const [type, ...rest] = ctx.split(':');
    const id = rest.join(':');
    const r = resolve(ctx);
    if (!r) return;
    const items = [
      { label: 'Tocar', icon: 'play', run: () => playCtx(ctx) },
      { label: 'Tocar no aleatório', icon: 'shuffle', run: () => playCtx(ctx, { shuffle: true }) },
      { label: 'Tocar a seguir', icon: 'queue', run: () => (r.ids.length ? (P.playNext(r.ids), toast('Vai tocar a seguir', { key: 'fila' })) : nothing()) },
      { label: 'Adicionar à fila', icon: 'list', run: () => (r.ids.length ? queueMany(r.ids) : nothing()) },
    ];
    const curve = { label: 'Equalização…', icon: 'eq', run: () => void V.eqTela.open('l:' + ctx) }; // a mesma em todas as músicas daqui
    if (type !== 'playlist') items.push({ label: 'Adicionar à playlist', icon: 'plus', sub: playlistSub(r.ids, null, ['album', 'artist', 'genre', 'decade'].includes(type) ? r.src.name : '') });
    if (type === 'album') {
      const a = L.album(id);
      const to = [...artistItems(a ? a.artists : []), curve];
      if (a && !a.loose) to.push({ label: 'Trocar capa…', icon: 'image', run: () => void V.art.pick('a', id) });
      items.push('-', ...to, '-', { label: 'Remover álbum da biblioteca', icon: 'trash', danger: true, run: () => void removeTracksAsk(r.ids, a && a.title) });
    }
    if ((type === 'liked' || type === 'genre') && r.ids.length) items.push('-', curve);
    if (type === 'artist') items.push('-', { label: 'Equalização…', icon: 'eq', run: () => void V.eqTela.open('a:' + r.src.name) }, { label: 'Trocar foto…', icon: 'image', run: () => void V.art.pick('r', id) });
    if (type === 'playlist') {
      const some = r.ids.length > 1;
      items.push(
        '-',
        { label: fluxoOn() ? 'Adicionar à playlist…' : 'Adicionar músicas…', icon: 'plus', run: () => void V.montar.open(id) },
        ...(some ? [{ label: 'Editar…', icon: 'grip', run: () => void V.montar.open(id, 'list') }, { label: 'Ordenar', icon: 'sliders', sub: () => [...ORDERS.map(([key, label]) => ({ label, icon: 'sliders', run: () => sortPlaylist(id, key) })), { label: 'Embaralhar', icon: 'shuffle', run: () => sortPlaylist(id, 'shuffle') }] }] : []),
        ...(r.ids.length ? [curve] : []),
        { label: 'Renomear', icon: 'edit', run: () => void renamePlaylist(id) },
        ...(r.ids.length ? [{ label: 'Duplicar', icon: 'copy', run: () => duplicatePlaylist(id) }] : []),
        '-',
        { label: 'Excluir playlist', icon: 'trash', danger: true, run: () => void deletePlaylist(id) }
      );
    }
    menu(anchor, edit(items), r.src.name);
  }
  async function renamePlaylist(id) {
    const p = L.playlists.get(id);
    if (!p) return;
    const name = await promptDlg('Renomear playlist', 'Nome da playlist', p.name, 'Salvar');
    if (name && name.trim()) L.renamePlaylist(id, name.trim());
  }
  async function deletePlaylist(id) {
    const p = L.playlists.get(id);
    if (!p) return;
    if (!(await confirmDlg('Excluir playlist?', `“${p.name}” será excluída. As músicas continuam na sua biblioteca.`, 'Excluir', true))) return;
    L.deletePlaylist(id);
    toast('Playlist excluída', { key: 'playlist' });
    if (UI.route && UI.route.v === 'playlist' && UI.route.id === id) go('playlists', { replace: true });
  }
  async function removeTracksAsk(ids, name) {
    const t = L.tracks.get(ids[0]);
    if (!t) return;
    const what = ids.length > 1 ? `${name ? `“${name}” (${u.plural(ids.length, 'música', 'músicas')})` : u.plural(ids.length, 'música', 'músicas')}` : `“${t.title}”`;
    const all = L.copies();
    const files = ids.flatMap((id) => [id, ...L.twinsOf(id, all)]).map(L.any).filter(Boolean); // com os outros arquivos delas
    const has = (src) => files.some((f) => f.src === src);
    const kept = files.filter((f) => f.src === 'handle').length > 1 ? 'Os arquivos continuam na pasta' : 'O arquivo continua na pasta';
    const some = files.filter((f) => f.src === 'blob').length > 1;
    const lost = files.every((f) => f.from) ? (some ? 'As cópias guardadas neste aparelho são apagadas' : 'A cópia guardada neste aparelho é apagada') : some ? 'As cópias guardadas na Trilha são apagadas; os arquivos originais não são tocados' : 'A cópia guardada na Trilha é apagada; o arquivo original não é tocado';
    const where = has('blob') ? `${lost}.` : has('handle') ? `${kept}.` : '';
    const note = V.devices ? V.devices.removeNote(ids) : '';
    if (!(await confirmDlg('Remover da biblioteca?', `${what} ${ids.length > 1 && !name ? 'saem' : 'sai'} da sua biblioteca. ${where} ${note}`.trim(), 'Remover', true))) return;
    if ((await L.removeTracks(ids)) === false) return toast('Não consegui apagar agora. Ao abrir de novo, a Trilha pode mostrar o que você removeu: tente outra vez.', { ms: 9000 });
    toast(ids.length > 1 ? u.plural(ids.length, 'música removida', 'músicas removidas') : 'Música removida');
  }
  function like(id) {
    const on = L.toggleLike(id);
    toast(on ? 'Adicionada às Curtidas' : 'Removida das Curtidas', { key: 'curtir' });
  }

  /* ---------- diálogos ---------- */
  const openDialogs = new Set(); // o done() de cada diálogo aberto
  // Fecha todos, como o Esc (copias.js, quando outra cópia toma a vez: cancela um pareamento no meio).
  const closeDialogs = () => [...openDialogs].forEach((done) => done(null));
  // Para o botão de um aviso, que fica por cima das janelas: sem fechá-las, a tela nova apareceria por baixo, e o foco iria
  // com ela. A janela com algo por salvar pergunta antes, e a tela não muda.
  const leaveTo = (route) => [...openDialogs].reverse().every((done) => !done.held() && (done(null), true)) && go(route);
  // A caixa tem tabindex -1: um clique no texto dela mantém o foco dentro da janela.
  // cls: classe da caixa, para um diálogo com desenho próprio (montar.js). focus: quem recebe o foco ao
  // abrir (sem ele, o primeiro campo ou o botão principal). onEsc: devolve true quando o Esc (ou o Voltar do
  // Android) já fez alguma coisa ali dentro e o diálogo deve continuar aberto. hold: chamado quando a pessoa vai
  // sair por Esc, Voltar ou clique fora; se devolver uma função, o diálogo continua aberto e ela é chamada (para
  // perguntar o que fazer com o que não foi salvo, por exemplo).
  function dialog({ title, body = '', actions = [], wide = false, cls = '', focus = '', onOpen, onEsc, hold }) {
    return new Promise((resolve) => {
      // Aberto por um item de menu, o foco volta para quem abriu o menu: o item some com ele.
      const refocus = menuEl && menuEl.contains(document.activeElement) ? menuRefocus : holdFocus(document.activeElement);
      closeMenu();
      const scrim = document.createElement('div');
      scrim.className = 'scrim';
      const id = 'dlg' + Date.now();
      scrim.innerHTML = `<div class="dlg${wide ? ' wide' : ''}${cls ? ' ' + cls : ''}" role="dialog" aria-modal="true" aria-labelledby="${id}" tabindex="-1"><h2 id="${id}">${esc(title)}</h2>${body}<div class="acts">${actions
        .map((a, i) => `<button class="btn${a.primary ? ' primary' : ''}${a.danger ? ' danger' : ''}" data-i="${i}">${esc(a.label)}</button>`)
        .join('')}</div></div>`;
      const box = scrim.firstElementChild;
      const said = box.querySelector(':scope > p:not([id])'); // o leitor de tela lê o texto junto com o título, e não só o botão com o foco
      if (said) (said.id = id + 'p'), box.setAttribute('aria-describedby', said.id);
      const done = (v) => {
        if (!openDialogs.delete(done)) return; // já fechou
        back();
        scrim.remove();
        document.removeEventListener('keydown', key, true);
        refocus();
        // Aberto por cima de outra janela, o foco nunca passa dela para a página que está por baixo das duas.
        const under = $$('#layer .dlg').pop();
        if (under && !under.contains(document.activeElement)) under.focus({ preventScroll: true });
        resolve(v);
      };
      const held = () => {
        const ask = hold && hold();
        if (ask) queueMicrotask(ask); // depois de este voltar para a pilha do Voltar: a pergunta fica por cima
        return !!ask;
      };
      done.held = held;
      const stay = () => !!(onEsc && onEsc()) || held();
      const esc1 = () => (stay() ? (back = onBack(esc1)) : done(null));
      let back = onBack(esc1);
      const key = (e) => {
        if (menuEl) return; // um menu aberto por cima do diálogo cuida das próprias teclas
        if ([...openDialogs].pop() !== done) return; // e um diálogo aberto por cima deste também
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (!stay()) done(null);
        }
        if (e.key === 'Tab') {
          const f = [...box.querySelectorAll('button, input, select, textarea, [tabindex="0"]')].filter((x) => !x.disabled && x.tabIndex >= 0 && x.offsetParent);
          if (!f.length) return;
          const at = document.activeElement;
          const out = !box.contains(at); // fora da janela, o Tab passearia pela página que está por baixo
          if (e.shiftKey && (out || at === f[0] || at === box)) (e.preventDefault(), f[f.length - 1].focus());
          else if (!e.shiftKey && (out || at === f[f.length - 1])) (e.preventDefault(), f[0].focus());
        }
      };
      openDialogs.add(done);
      document.addEventListener('keydown', key, true);
      // Fora da caixa, vale o clique inteiro, e não o começo dele: se a janela sumisse já no toque, o clique cairia
      // no que está por trás. Ele tem de começar ali (selecionar um texto e soltar fora não fecha), e não mexe no foco.
      let press = false;
      scrim.addEventListener('pointerdown', (e) => (press = e.target === scrim));
      scrim.addEventListener('mousedown', (e) => e.target === scrim && e.preventDefault());
      scrim.addEventListener('click', (e) => press && e.target === scrim && !held() && done(null));
      box.addEventListener('click', (e) => {
        const b = e.target.closest('.acts > [data-i]');
        if (b) {
          const a = actions[+b.dataset.i];
          done(a.value !== undefined ? (typeof a.value === 'function' ? a.value(box) : a.value) : a.label);
        }
        const c = e.target.closest('[data-choice]');
        if (c) done(c.dataset.choice);
      });
      $('#layer').append(scrim);
      // Só o que está à vista recebe o foco: num campo escondido ele se perderia, e o teclado ficaria sem lugar.
      // Sem rolar: uma janela mais alta que a tela abre no começo, e não no botão do fim.
      const seen = (sel) => sel && [...box.querySelectorAll(sel)].find((x) => !x.disabled && x.offsetParent);
      (seen(focus) || seen('input') || seen('.btn.primary') || seen('button') || box).focus({ preventScroll: true });
      if (onOpen) onOpen(box, done);
    });
  }
  const confirmDlg = (title, text, ok = 'Confirmar', danger = false) =>
    dialog({ title, body: `<p>${esc(text)}</p>`, actions: [{ label: 'Cancelar', value: false }, { label: ok, value: true, primary: !danger, danger }] }).then(Boolean);
  function promptDlg(title, label, value = '', ok = 'OK') {
    return dialog({
      title,
      body: `<input class="field" id="dlg-input" aria-label="${esc(label)}" value="${esc(value)}" maxlength="120">`,
      actions: [{ label: 'Cancelar', value: null }, { label: ok, primary: true, value: (box) => box.querySelector('input').value.trim() || null }],
      onOpen: (box, done) => {
        const i = box.querySelector('input');
        i.select();
        i.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' || e.isComposing) return;
          e.preventDefault(); // senão a mesma tecla aciona o botão que recebe o foco quando a janela fecha
          done(i.value.trim() || null);
        });
      },
    });
  }
  function details(t) {
    const where = { blob: 'Cópia guardada na Trilha', handle: 'Vinculado à pasta' + (L.roots.get(t.rootId) ? ` “${L.roots.get(t.rootId).name}”` : ''), session: 'Só nesta sessão', demo: 'Exemplo gerado pelo app' }[t.src] || t.src;
    const rows = [
      ['Título', t.title],
      ['Artista', L.artistName(t)],
      ['Álbum', t.album || '—'],
      ['Faixa', t.track ? `${t.track}${t.trackTotal ? ' de ' + t.trackTotal : ''}${t.disc ? ` · disco ${t.disc}` : ''}` : '—'],
      ['Ano', t.year || '—'],
      ['Gênero', t.genre || '—'],
      ['Duração', u.fmtTime(t.duration)],
      ['Formato', L.quality(t) || t.codec || '—'],
      ['Canais', t.channels ? (t.channels === 1 ? 'mono' : t.channels === 2 ? 'estéreo' : t.channels) : '—'],
      ['ReplayGain', Number.isFinite(t.rgTrack) ? `${t.rgTrack} dB` : '—'],
      ['Equalização', V.eqTela.sayOf(t)],
      ['Arquivo', t.path],
      ['Tamanho', t.size ? u.fmtBytes(t.size) : '—'],
      ['Guardado', where],
      ...L.twinsOf(t.id).map((id) => ['Também em', `${L.any(id).path}${L.quality(L.any(id)) ? ` (${L.quality(L.any(id))})` : ''}`]), // a mesma música em outro arquivo (repetidas.js)
      ['Adicionada em', t.added ? new Date(t.added).toLocaleDateString('pt-BR') : '—'],
      ['Tocada', u.plural(t.plays || 0, 'vez', 'vezes')],
    ];
    dialog({ title: 'Detalhes do arquivo', wide: true, body: `<div class="info"><dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>`, actions: [{ label: 'Fechar', primary: true }] });
  }

  /* ---------- avisos ---------- */
  // key: um aviso novo do mesmo assunto (playlist, fila, curtir…) toma o lugar do anterior. Numa série de ações
  // parecidas só o último interessa, e a pilha cobriria os botões da lista. No máximo dois à vista.
  // keep: diz por que a música parou, e não dá lugar a um aviso qualquer.
  function toast(msg, o = {}) {
    const box = $('#toasts');
    if (o.key) for (const x of [...box.children]) if (x.dataset.key === o.key) x.remove();
    const el = document.createElement('div');
    el.className = 'toast';
    if (o.key) el.dataset.key = o.key;
    el.innerHTML = `<span>${esc(msg)}</span>`;
    if (o.action) {
      const b = document.createElement('button');
      b.textContent = o.action;
      b.onclick = () => {
        el.remove();
        o.run && o.run();
      };
      el.append(b);
    }
    el.keep = o.keep;
    while (box.children.length >= 2) ([...box.children].find((x) => !x.keep) || box.firstElementChild).remove();
    box.append(el);
    // O tempo só conta com a janela à vista: um aviso que surge com ela minimizada espera a pessoa voltar. E para enquanto o
    // mouse está em cima dele ou o teclado está no botão: ninguém perde um "Desfazer" no meio do caminho.
    let left = o.ms || (o.action ? 8000 : 3200);
    let at = 0;
    let timer = 0;
    let over = false;
    const count = () => {
      if (!el.isConnected) return document.removeEventListener('visibilitychange', count);
      clearTimeout(timer);
      if (at) left = Math.max(1500, left - (Date.now() - at));
      at = 0;
      if (document.hidden || over || el.contains(document.activeElement)) return;
      at = Date.now();
      timer = setTimeout(() => (el.remove(), count()), left);
    };
    el.addEventListener('pointerenter', (e) => ((over = e.pointerType === 'mouse'), count()));
    el.addEventListener('pointerleave', () => ((over = false), count()));
    el.addEventListener('focusin', count);
    el.addEventListener('focusout', () => setTimeout(count));
    document.addEventListener('visibilitychange', count);
    count();
  }
  // Um clique num aviso não tira o foco de onde ele estava (de uma janela aberta, por exemplo).
  $('#toasts').addEventListener('mousedown', (e) => e.preventDefault());

  /* ---------- cor de destaque ---------- */
  function applyAccent(t) {
    const root = document.documentElement;
    const rgb = t && UI.settings.dynColor ? L.coverColor(L.coverOf(t)) : null;
    const l = u.accentFrom(rgb, false);
    const d = u.accentFrom(rgb, true);
    if (l && d) {
      root.style.setProperty('--dyn-l', `rgb(${l.join(' ')})`);
      root.style.setProperty('--dyn-d', `rgb(${d.join(' ')})`);
      root.classList.add('dyn');
    } else root.classList.remove('dyn');
  }
  const tintOf = (coverId, name) => {
    const rgb = L.coverColor(coverId);
    const c = u.accentFrom(rgb, false);
    return c ? `rgb(${c.join(' ')})` : rgb ? `rgb(${rgb.join(' ')})` : `hsl(${u.hueOf(name)} 45% 45%)`;
  };

  /* ---------- barra do player ---------- */
  const bar = {
    seek: $('#seek'),
    dragging: false,
    track: null, // a música em que o arrasto começou
  };
  function setRange(el, frac) {
    el.style.setProperty('--p', u.clamp(frac, 0, 1) * 100 + '%');
  }
  // Roda a cada quadro: só escreve o que mudou. Reescrever o mesmo texto já faz o navegador refazer a tela, e eram 60
  // vezes por segundo, a música inteira.
  const put = (el, text) => el.textContent !== text && (el.textContent = text);
  let line = -1;
  function paintTime() {
    const dur = P.duration();
    const cur = P.time();
    const at = dur ? Math.round((cur / dur) * 1000) : 0;
    if (!bar.dragging) {
      const said = `${u.fmtTime(cur)} de ${u.fmtTime(dur)}`;
      for (const el of [bar.seek, $('#np-seek')]) {
        if (+el.value !== at) (el.value = at), setRange(el, at / 1000);
        if (el.getAttribute('aria-valuetext') !== said) el.setAttribute('aria-valuetext', said);
      }
      for (const id of ['#t-cur', '#np-cur']) put($(id), u.fmtTime(cur));
    }
    for (const id of ['#t-dur', '#np-dur']) put($(id), u.fmtTime(dur));
    if (at !== line) $('#bar-line').style.width = (line = at) / 10 + '%';
  }
  const fluxoOn = () => !!V.fluxo?.on && !UI.cdPage;
  // Com o Fluxo na frente, a barra fica parada (o Fluxo desenha o próprio progresso) e volta ao fechar.
  const pace = u.pacer(() => {
    if (fluxoOn()) return;
    paintTime();
    if (!bar.dragging) W.tick();
    if (P.isPlaying()) pace.later(W.due(100));
  });
  const startLoop = pace.run;
  for (const el of [bar.seek, $('#np-seek')]) {
    el.addEventListener('input', () => {
      if (!bar.dragging) bar.track = P.current;
      bar.dragging = true;
      const t = (el.value / 1000) * P.duration();
      setRange(el, el.value / 1000);
      $('#t-cur').textContent = $('#np-cur').textContent = u.fmtTime(t);
      W.tick(t); // a letra mostra o verso daquele ponto
    });
    el.addEventListener('change', () => {
      // Se a música do arrasto acabou no meio dele, o ponto escolhido era dela, e não da que entrou.
      if (bar.dragging && bar.track === P.current) P.seek((el.value / 1000) * P.duration());
      bar.dragging = false;
      paintTime();
    });
    // O toque virou outra coisa: rolar a tela a partir da barra (o "change" ainda vem, e não vale), o gesto de
    // voltar ou uma ligação (não vem, e a barra ficaria parada até o próximo arrasto).
    for (const ev of ['touchcancel', 'pointercancel'])
      el.addEventListener(ev, () => {
        bar.dragging = false;
        paintTime();
      });
    el.addEventListener('keydown', (e) => {
      const d = { ArrowLeft: -5, ArrowRight: 5, ArrowDown: -5, ArrowUp: 5, PageDown: -30, PageUp: 30 }[e.key];
      if (d) {
        e.preventDefault();
        e.stopPropagation();
        P.seek(P.time() + d);
        paintTime();
      }
    });
  }
  for (const el of [$('#vol'), $('#np-vol'), $('#fx-vol')]) if (el) el.addEventListener('input', () => P.setVolume(el.value / 100));

  /* ---------- o gesto no mini player (celular) ---------- */
  // A música vai com o dedo, e a vizinha vem colada nela, do outro lado. Solta depois de 28% do caminho, ou num gesto rápido, como o
  // disco do Modo CD, ela troca; antes disso, volta. Onde a fila acaba, ela resiste. Um toque curto continua abrindo a capa ou a
  // letra, e os botões têm os próprios gestos.
  // Só a peça #bar-song anda. As vizinhas são cópias dentro dela, uma de cada lado, que ninguém lê nem toca. Na troca, quem passa a
  // ser a música é a peça de verdade, no lugar onde a vizinha estava: a que saiu vira a cópia.
  const miniBar = $('#bar'), song = $('#bar-song');
  const GAP = 20; // px entre uma e outra
  let swipe = null, landing = null, suppress = 0;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const slideTo = x => (song.style.translate = x ? x.toFixed(1) + 'px' : '');
  // side: 1, a próxima, à direita; -1, a anterior.
  function ghost(t, side) {
    const el = document.createElement('div');
    el.className = 'bar-ghost';
    el.inert = true;
    el.setAttribute('aria-hidden', 'true');
    el.style[side > 0 ? 'left' : 'right'] = `calc(100% + ${GAP}px)`;
    const art = cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover }).replace('loading="lazy" decoding="async"', 'decoding="sync"');
    el.innerHTML = `<span class="bar-art">${art}</span><span class="bar-meta"><span class="bar-title">${esc(t.title)}</span><span class="bar-sub">${esc(L.artistName(t))}</span></span>`;
    song.append(el);
  }
  function rest() {
    const it = landing;
    landing = null;
    it?.cancel();
    for (const el of song.querySelectorAll('.bar-ghost')) el.remove();
    slideTo(0);
    miniBar.classList.remove('swiping');
  }
  // De x até o lugar, com a pressa que o dedo tinha (px por ms).
  function land(x, speed) {
    slideTo(0);
    if (!x || motion.matches || !song.animate) return rest();
    const ms = u.clamp(Math.abs(x) / Math.max(.55, Math.abs(speed)) * 1.5, 190, 340);
    const it = landing = song.animate([{ translate: x + 'px' }, { translate: '0px' }], { duration: ms, easing: 'cubic-bezier(.22,.8,.24,1)', id: 'mini-player' });
    it.finished.then(() => landing === it && rest(), () => {});
  }
  function endSwipe(e, cancel = false) {
    if (!swipe || (e && e.pointerId !== swipe.id)) return;
    const s = swipe;
    swipe = null;
    if (!s.drag) return;
    suppress = performance.now() + 450;
    const [t0, x0] = s.path[0], [t1, x1] = s.path.at(-1);
    const speed = e && t1 > t0 && e.timeStamp - t1 < 90 ? (x1 - x0) / (t1 - t0) : 0;
    const far = Math.abs(s.x) > s.w * .28 || (Math.abs(speed) > .45 && Math.abs(s.x) > 34 && Math.sign(speed) === Math.sign(s.x));
    const was = L.tracks.get(s.track);
    if (cancel || !far || !s.next || !was || s.track !== P.current || !UI.mobile.matches || P.peek(s.dir) !== s.next) return land(s.shown, speed);
    if (s.dir > 0) P.next();
    else P.prev(true);
    for (const el of song.querySelectorAll('.bar-ghost')) el.remove();
    if (P.current === s.track || motion.matches) return land(s.shown, speed);
    ghost(was, -s.dir);
    land(s.shown + s.dir * (s.w + GAP), speed);
  }
  miniBar.addEventListener('pointerdown', e => {
    suppress = 0;
    if (!e.isPrimary) return endSwipe(null, true);
    if (!UI.mobile.matches || e.pointerType === 'mouse' || !P.current || e.target.closest('.ib, .play, .cd-mobile, input')) return;
    swipe = { id: e.pointerId, from: e.clientX, y: e.clientY, track: P.current, x: 0, shown: 0, dir: 0, path: [] };
  });
  miniBar.addEventListener('pointermove', e => {
    const s = swipe;
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.from, dy = e.clientY - s.y;
    if (!s.drag) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
      if (Math.abs(dx) < 1.3 * Math.abs(dy)) return void (swipe = null);
      if (landing) rest();
      s.drag = true;
      s.from += Math.sign(dx) * 9; // ela parte de onde está, sem o salto do que o dedo já andou
      s.w = song.clientWidth;
      miniBar.setPointerCapture(e.pointerId);
      miniBar.classList.add('swiping');
    }
    s.x = e.clientX - s.from;
    s.path.push([e.timeStamp, s.x]);
    if (s.path.length > 5) s.path.shift();
    const dir = s.x < 0 ? 1 : -1;
    if (dir !== s.dir) {
      s.dir = dir;
      s.next = P.peek(dir);
      const t = s.next && L.tracks.get(s.next);
      if (!t) s.next = null;
      else if (!motion.matches && !s['seen' + dir]) (s['seen' + dir] = true), ghost(t, dir);
    }
    s.shown = s.next ? u.clamp(s.x, -s.w - GAP, s.w + GAP) : s.w * .14 * Math.tanh(s.x / s.w * 2);
    if (!motion.matches) slideTo(s.shown);
  });
  miniBar.addEventListener('pointerup', e => endSwipe(e));
  miniBar.addEventListener('pointercancel', e => endSwipe(e, true));
  miniBar.addEventListener('lostpointercapture', e => {
    // A captura inicial de um toque passa da capa ou do título para a barra.
    if (e.target === miniBar) endSwipe(e, true);
  });
  window.addEventListener('blur', () => endSwipe(null, true));
  miniBar.addEventListener('click', e => {
    if (e.detail && performance.now() < suppress) {
      e.preventDefault();
      e.stopPropagation();
      suppress = 0;
    }
  }, true);

  let painted = null; // a música desenhada na barra
  function paintTrack(t) {
    painted = t;
    const has = !!t;
    const art = t ? cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover }) : cover(null);
    $('#bar-art').outerHTML = art.replace('class="cover', 'id="bar-art" class="cover');
    $('#bar-title').textContent = t ? t.title : 'Nada tocando';
    $('#bar-sub').innerHTML = t ? artistLinks(t, 0) : 'Escolha uma música';
    for (const b of els('bar-like', 'bar-add', 'np-share', 'fx-share')) b.hidden = !has;
    paintLike();
    applyAccent(t);
    paintNp();
    paintTime();
  }
  const els = (...ids) => ids.map((id) => document.getElementById(id)).filter(Boolean);
  function paintLike() {
    const t = L.tracks.get(P.current);
    for (const b of els('bar-like', 'np-like', 'fx-like')) {
      b.setAttribute('aria-pressed', String(!!(t && t.liked)));
      b.setAttribute('aria-label', t && t.liked ? 'Descurtir' : 'Curtir');
      b.innerHTML = icon(t && t.liked ? 'heartf' : 'heart');
    }
  }
  function paintState() {
    const playing = P.isPlaying();
    const on = P.isOn() && !P.waiting; // com o disco ainda sendo lido, o botão põe a música na hora
    const label = on ? 'Pausar' : 'Tocar';
    for (const b of els('b-play', 'np-play', 'b-play-m', 'fx-play')) {
      b.innerHTML = icon(on ? 'pause' : 'play');
      b.setAttribute('aria-label', label);
    }
    for (const el of els('bar', 'fx')) el.classList.toggle('loading', P.loading);
    for (const e of $$('.tr.on .eq')) e.classList.toggle('paused', !playing);
    for (const b of $$('.tr.on .pb')) {
      b.innerHTML = icon(on ? 'pause' : 'play');
      b.setAttribute('aria-label', `${label} ${b.closest('.tr').querySelector('.tn').textContent}`);
    }
    paintPlays();
    if (playing) startLoop();
    else paintTime();
  }
  function paintMode() {
    const labels = { off: 'Repetir: desligado', all: 'Repetir: tudo', one: 'Repetir: esta música' };
    // O aleatório é um modo só: o botão do player, o das telas e o do Fluxo mostram e mudam o mesmo.
    for (const b of $$('[data-act="shuffle-toggle"]')) b.setAttribute('aria-pressed', String(P.shuffle));
    for (const b of els('b-repeat', 'np-repeat', 'fx-repeat')) {
      b.classList.toggle('on', P.repeat !== 'off');
      b.setAttribute('aria-label', labels[P.repeat]);
      b.title = labels[P.repeat] + ' (R)';
      b.innerHTML = icon(P.repeat === 'one' ? 'repeat1' : 'repeat');
    }
  }
  function paintVolume() {
    const v = P.muted ? 0 : P.volume;
    for (const el of els('vol', 'np-vol', 'fx-vol')) {
      el.value = Math.round(v * 100);
      setRange(el, v);
      el.setAttribute('aria-valuetext', Math.round(v * 100) + '%');
    }
    for (const b of els('b-mute', 'np-mute', 'fx-mute')) {
      b.innerHTML = icon(v === 0 ? 'mute' : v < 0.5 ? 'vol1' : 'vol');
      b.setAttribute('aria-label', P.muted ? 'Ativar som' : 'Silenciar');
    }
  }

  /* ---------- fila lateral ---------- */
  let qTab = 0; // a linha de "A seguir" que recebe o Tab; às outras se vai pelas setas
  // n: o lugar da música em "A seguir" (ordem.js); null é a que está tocando. As postas na fila à mão (own) têm o ✕; as
  // que vêm de onde a música veio, o ⋯.
  function queueItem(id, n, own) {
    const t = L.tracks.get(id);
    if (!t) return '';
    const now = n === null;
    const name = esc(t.title);
    const act = (a, ic, label) => `<button class="ib x" data-act="${a}" data-i="${n}" tabindex="${n === qTab ? 0 : -1}" aria-label="${label}"${a === 'q-menu' ? ' aria-haspopup="menu"' : ''}>${icon(ic)}</button>`;
    return `<div class="qi${now ? ' on' : ''}"${now ? '' : ` data-n="${n}"`}>${cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover })}<div class="tt"><button class="tn c-link stretch" ${now ? 'data-act="open-np"' : `data-act="q-play" data-i="${n}" tabindex="${n === qTab ? 0 : -1}"`}>${name}</button><div class="ta">${esc(L.artistName(t))}</div></div>${
      now ? '' : `<div class="q-acts">${own ? act('q-remove', 'x', `Tirar ${name} da fila`) : act('q-menu', 'more', `Mais opções de ${name}`)}<span class="grip" aria-hidden="true" title="Arraste para mudar a ordem">${icon('grip')}</span></div>`
    }</div>`;
  }
  // Quantas músicas postas à mão na fila aparecem na lista: com milhares, cada troca de música travava a tela.
  const QUEUE_MAX = 200;
  function queueHTML() {
    const up = P.upcoming(60);
    const more = up.queue.length - QUEUE_MAX;
    let h = '';
    if (P.current) h += `<div class="q-sec"><span>Tocando agora</span>${up.queue.length + up.next.length ? '<button data-act="q-save">Salvar como playlist</button>' : ''}</div>${queueItem(P.current, null)}`;
    if (up.queue.length) h += `<div class="q-sec"><span>A seguir na fila</span>${P.current ? '' : '<button data-act="q-save">Salvar como playlist</button>'}<button data-act="q-clear">Limpar fila</button></div>${up.queue.slice(0, QUEUE_MAX).map((id, i) => queueItem(id, i, true)).join('')}${more > 0 ? `<p class="q-more">e mais ${u.plural(more, 'música', 'músicas')}</p>` : ''}`;
    if (up.next.length) h += `<div class="q-sec"><span>A seguir de ${esc(up.src ? up.src.name || SRC_NAMES[up.src.type] : 'Músicas')}</span></div>${up.next.map((id, k) => queueItem(id, up.queue.length + k)).join('')}`;
    if (!h) h = `<div class="empty">${icon('queue')}<h2>A fila está vazia</h2><p>Toque um álbum ou adicione músicas à fila pelo menu ⋯ de cada uma.</p></div>`;
    return h;
  }
  function paintQueue() {
    if (V.ordem.busy()) return; // com uma música levantada, quem a levantou redesenha quando ela pousar
    if (!$('#queue').hidden) drawQueue($('#queue-b'));
    if (npAt('queue')) drawQueue($('#np-panel'));
  }
  // Refaz a lista sem perder o foco do teclado: ele segue a música (que anda uma linha quando a de cima começa a tocar)
  // ou, se ela saiu, fica na linha em que estava.
  function drawQueue(box) {
    const el = document.activeElement;
    const had = box.contains(el) && el.matches(':focus-visible') && { ...el.dataset, name: el.textContent };
    box.innerHTML = queueHTML();
    const first = box.querySelector('[data-n]');
    if (first && !box.querySelector('[data-n] [tabindex="0"]')) qRove(box, +first.dataset.n); // a lista encurtou
    if (!had) return;
    const row = (n) => box.querySelector(`.tn[data-i="${n}"]`);
    const up = +had.i - 1;
    if (had.i === undefined) (box.querySelector(`[data-act="${had.act}"]`) || box.querySelector('button') || $('#queue .ib')).focus({ preventScroll: true });
    else focusQueue(box, had.act === 'q-play' && row(up) && row(up).textContent === had.name && !(row(had.i) && row(had.i).textContent === had.name) ? up : +had.i, had.act !== 'q-play');
  }
  function focusQueue(box, n, side) {
    const rows = [...box.querySelectorAll('[data-n]')];
    const at = rows.find((r) => +r.dataset.n === n) || rows[rows.length - 1];
    if (!at) return (box.querySelector('button') || (box.id === 'np-panel' ? $('#np .seg [aria-selected="true"]') : $('#queue .ib'))).focus({ preventScroll: true });
    qRove(box, +at.dataset.n);
    at.scrollIntoView({ block: 'nearest' });
    at.querySelector(side ? '.x' : '.tn').focus({ preventScroll: true });
  }
  function qRove(box, n) {
    qTab = n;
    for (const b of box.querySelectorAll('[data-n] button')) b.tabIndex = +b.dataset.i === n ? 0 : -1;
  }
  for (const [box, on] of [[$('#queue-b'), () => !$('#queue').hidden], [$('#np-panel'), () => npAt('queue')]]) {
    V.ordem.bind(box, { on, paint: () => drawQueue(box), focus: (n) => focusQueue(box, n), has: (n) => !!box.querySelector(`[data-n="${n}"]`) });
    const rowOf = (e) => (on() ? e.target.closest('[data-n]') : null);
    box.addEventListener('focusin', (e) => {
      const r = rowOf(e);
      if (r && +r.dataset.n !== qTab) qRove(box, +r.dataset.n);
    });
    box.addEventListener('keydown', (e) => {
      const r = rowOf(e);
      if (!r || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const rows = [...box.querySelectorAll('[data-n]')];
      const i = rows.indexOf(r);
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: rows.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      if (rows[to]) focusQueue(box, +rows[to].dataset.n);
    });
    box.addEventListener('contextmenu', (e) => {
      const r = on() && e.target.closest('.qi');
      if (!r) return;
      e.preventDefault();
      const at = { x: e.clientX, y: e.clientY };
      if (r.dataset.n) aheadMenu(at, +r.dataset.n);
      else trackMenu(at, P.current);
    });
  }
  let queueBack = null;
  function toggleQueue(force) {
    if (UI.cdPage && force !== false) {
      closeCdPage();
      return V.fluxo.ahead(true);
    }
    const q = $('#queue');
    const open = force === undefined ? q.hidden : force;
    const inside = q.contains(document.activeElement);
    q.hidden = !open;
    $('#b-queue').setAttribute('aria-pressed', String(open));
    if (queueBack) queueBack = void queueBack();
    if (open && UI.mobile.matches) queueBack = onBack(() => toggleQueue(false));
    if (open) {
      qTab = 0;
      paintQueue();
      if (UI.mobile.matches || innerWidth < 1200) q.querySelector('.ib').focus();
    } else if (inside) {
      // O foco estava na fila que sumiu: volta para quem abre a fila (ou para o botão de tocar, no celular).
      const b = $('#b-queue').offsetParent ? $('#b-queue') : $('#b-play-m').offsetParent ? $('#b-play-m') : $('#b-play');
      b.focus({ preventScroll: true });
    }
    for (const l of UI.lists) l.draw();
  }

  /* ---------- tocando agora ---------- */
  // Uma coluna só, na mesma ordem em qualquer janela: a capa (sempre do mesmo tamanho), o nome, a letra embaixo dele, o
  // tempo e os botões. É a aba "Capa", em que a tela sempre abre. "Letra" abre a letra inteira no lugar da capa; "A
  // seguir" e "Detalhes" abrem ao lado da coluna, se a janela for larga (npWide), ou também no lugar da capa.
  const npSlim = matchMedia('(max-width: 759px), (max-height: 480px) and (orientation: landscape)');
  const npWide = matchMedia('(min-width: 1000px) and (min-height: 481px)');
  let npTab = 'cover';
  let npBack = null;
  let tabBack = null;
  const npOn = () => !$('#np').hidden;
  const npAt = (tab) => npOn() && npTab === tab;
  const npBeside = () => npWide.matches && (npTab === 'queue' || npTab === 'info');
  // Com a capa, só o verso atual. Tocar nele abre a letra inteira no painel.
  W.rolo($('#np-panel'), { on: () => npAt('lyrics'), lit: () => npSlim.matches || !FINE, none: (t) => V.letras.emptyHTML(t), end: (t) => V.letras.sourceHTML(t) });
  W.legenda($('#np-verso'), { text: () => npTab === 'cover' || npBeside(), on: () => npOn() && npTab !== 'lyrics' });
  W.legenda($('#bar-verso'), { on: () => UI.settings.verso && !npOn() && !fluxoOn() });
  function paintVerso() {
    // sing: o player tem o lugar do verso (--bar-h). No computador, em todas as músicas, se a biblioteca tem letra que
    // acompanhe: os botões de pular não podem sair do lugar de uma música para outra. No celular, só quando há verso.
    let room = !!W.lines;
    if (!UI.mobile.matches) for (const t of L.tracks.values()) if ((room = room || t.lyr === 2)) break;
    document.documentElement.classList.toggle('sing', room && UI.settings.verso);
    // Sem letra, embaixo do nome fica o motivo; tocar nele leva ao painel, que explica e deixa procurar.
    const t = L.tracks.get(P.current);
    const has = !!W.lines || !!W.text;
    $('#np-none').hidden = has || !t;
    $('#np-none').textContent = has || !t ? '' : V.letras.whyNot(t);
  }
  V.on('letra', paintVerso);
  V.on('library', paintVerso);
  UI.mobile.addEventListener('change', paintVerso);
  // 'simple' é a capa com menos detalhes. Usa a mesma pilha das abas para Voltar e Esc
  // devolverem a tela completa antes de fechar. A escolha dura até sair desta tela.
  function npGo(tab) {
    npTab = tab;
    if (tab !== 'cover' && !tabBack) tabBack = onBack(() => ((tabBack = null), npGo('cover')));
    else if (tab === 'cover' && tabBack) tabBack = void tabBack();
    $('#np-panel').scrollTop = 0;
    paintNp();
    W.paint();
  }
  // Esc: primeiro volta para a capa.
  UI.npUp = () => (npTab === 'cover' ? closeNp() : npGo('cover'));
  for (const m of [npSlim, npWide]) m.addEventListener('change', () => npOn() && npGo(npTab));
  function openNp(tab = 'cover') {
    if (UI.cdPage) {
      closeCdPage();
      V.fluxo.visual('tocando');
      if (tab === 'lyrics' && W.has()) V.fluxo.setWhole(true);
      return V.fluxo.refocus('#fx-play');
    }
    if (fluxoOn()) return;
    const np = $('#np');
    if (!np.hidden) return npGo(tab);
    // A capa do mini player vai até a daqui, e a tela sobe (viagem.js).
    V.viagem.rise(() => {
      np.hidden = false;
      $('#app').inert = true; // o resto do app fica fora do alcance do Tab enquanto a tela cheia está aberta
      UI.npOpener = document.activeElement;
      if (!npBack) npBack = onBack(() => closeNp());
      npGo(tab);
      $('#np-play').focus({ preventScroll: true }); // como no Fluxo: espaço pausa, e não fecha a tela
    });
    startLoop();
  }
  // gone: a tela já saiu da vista (puxada com o dedo) ou some debaixo de outra. Sem isto, ela desce, e a capa volta ao mini player.
  function closeNp(gone = false) {
    const hide = () => {
      if (tabBack) tabBack = void tabBack();
      if (npBack) npBack = void npBack();
      npTab = 'cover';
      $('#np').hidden = true;
      $('#app').inert = fluxoOn();
      W.paint();
      // Com uma janela já aberta por cima (um toque enquanto a tela descia), o foco é dela.
      if (UI.npOpener && UI.npOpener.isConnected && !openDialogs.size) UI.npOpener.focus({ preventScroll: true });
    };
    if (gone) V.viagem.stop(), hide();
    else V.viagem.sink(hide);
  }
  // Com o dedo, puxar a tela para baixo fecha: ela vai junto e, solta depois de um pedaço ou num peteleco, sai. As barras
  // de arrastar, a letra e o painel, que rolam, ficam de fora.
  (() => {
    const np = $('#np');
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    let s = null;
    const settle = (shut) => {
      const from = np.style.transform;
      const done = () => ((np.style.transform = ''), shut && closeNp(true));
      if (!from || still.matches || !np.animate) return done();
      const a = np.animate([{ transform: from }, { transform: shut ? 'translateY(100%)' : 'none' }], { duration: shut ? 180 : 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
      a.onfinish = a.oncancel = done;
    };
    np.addEventListener('touchstart', (e) => {
      if (s && s.on) settle(false); // um segundo dedo: desiste
      const f = e.touches[0];
      s = e.touches.length > 1 || e.target.closest('input, .rolo') || np.querySelector('.np-body').scrollTop > 0 ? null : { x: f.clientX, y: f.clientY, on: false, hist: [[e.timeStamp, 0]] };
    }, { passive: true });
    np.addEventListener('touchmove', (e) => {
      if (!s) return;
      const dy = e.touches[0].clientY - s.y;
      const dx = Math.abs(e.touches[0].clientX - s.x);
      if (!s.on) {
        if (Math.max(dx, Math.abs(dy)) < 8) return;
        if (dy < dx * 1.5) return void (s = null);
        s.on = true;
        V.viagem.stop(); // ainda subindo: daqui em diante, ela é do dedo
      }
      if (e.cancelable) e.preventDefault();
      s.hist.push([e.timeStamp, dy]);
      if (s.hist.length > 5) s.hist.shift();
      np.style.transform = `translateY(${Math.max(0, dy)}px)`;
    }, { passive: false });
    const end = (e) => {
      if (!s || !s.on) return void (s = null);
      const [t0, y0] = s.hist[0];
      const [t1, y1] = s.hist[s.hist.length - 1];
      const speed = t1 > t0 && e.timeStamp - t1 < 90 ? (y1 - y0) / (t1 - t0) : 0; // px por ms, no fim do gesto
      s = null;
      settle(e.type === 'touchend' && speed > -0.2 && (y1 > np.offsetHeight * 0.2 || (speed > 0.5 && y1 > 40)));
    };
    np.addEventListener('touchend', end);
    np.addEventListener('touchcancel', end);
  })();
  // De onde vem a música: "Tocando de Álbum · Faróis", "Tocando de Curtidas", "Tocando da fila". No celular, só o nome.
  function fromHTML() {
    const src = P.fromQueue ? { type: 'queue' } : P.ctx && P.ctx.src;
    if (!src || !P.current) return '';
    const pre = (s) => `<span class="t-wide">${s} </span>`;
    if (src.type === 'queue') return pre('Tocando da') + '<b>fila</b>';
    const kind = SRC_NAMES[src.type];
    const name = src.name && src.name !== kind ? String(src.name) : '';
    if (!kind) return name ? `${pre('Tocando de')}<b>${esc(name)}</b>` : '';
    return name ? `${pre(`Tocando de ${esc(kind)} ·`)}<b>${esc(name)}</b>` : `${pre('Tocando de')}<b>${esc(kind)}</b>`;
  }
  function paintNp() {
    const np = $('#np');
    if (np.hidden) return;
    const t = L.tracks.get(P.current);
    np.style.setProperty('--tint', t ? tintOf(L.coverOf(t), t.album) : 'var(--accent)');
    // Só troca a imagem quando é outra: refeita a cada aba, ela piscaria.
    const art = document.createElement('div');
    art.innerHTML = (t ? cover(L.coverOf(t), { full: true, hue: u.hueOf(t.album), alt: t.album ? `Capa de ${t.album}` : '', fb: t.cover }) : cover(null)).replace('class="cover', 'id="np-art" class="cover');
    if (!art.firstChild.isEqualNode($('#np-art'))) $('#np-art').replaceWith(art.firstChild);
    $('#np-title').textContent = t ? t.title : 'Nada tocando';
    $('#np-artist').innerHTML = t ? artistLinks(t, 0) : '';
    const q = t ? L.quality(t) : '';
    // No celular, o formato divide a linha com os tempos e com a curva: "FLAC 24/96", "MP3 320".
    $('#np-q').innerHTML = `<span class="t-wide">${esc(q)}</span><span class="t-slim">${esc(q.replace(' · ', ' ').replace('-bit', '').replace(/ (kHz|kbps)/, ''))}</span>`;
    $('#np-q').hidden = !q;
    $('#np-from').innerHTML = fromHTML();
    // beside: o painel ao lado da coluna. panel: o painel no lugar da capa.
    const simple = npTab === 'simple';
    const tab = simple ? 'cover' : npTab;
    const toggle = $('.np-art', np);
    toggle.dataset.tab = simple ? 'cover' : 'simple';
    toggle.setAttribute('aria-pressed', String(simple));
    toggle.title = simple ? 'Mostrar todos os detalhes' : 'Mostrar menos detalhes';
    np.classList.toggle('simple', simple);
    np.classList.toggle('beside', npBeside());
    np.classList.toggle('panel', tab !== 'cover' && !npBeside());
    for (const b of $$('#np .seg button')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    const panel = $('#np-panel');
    panel.setAttribute('aria-labelledby', 'tab-' + tab);
    if (npTab === 'queue') paintQueue();
    else if (npTab === 'info') panel.innerHTML = t ? infoHTML(t) : '';
  }
  function infoHTML(t) {
    const rows = [
      ['Álbum', t.album || '—'],
      ['Ano', t.year || '—'],
      ['Gênero', t.genre || '—'],
      ['Formato', L.quality(t) || '—'],
      ['Equalização', V.eqTela.sayOf(t)],
      ['Tocada', u.plural(t.plays || 0, 'vez', 'vezes')],
      ['Arquivo', t.path],
    ];
    return `<div class="info"><dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl><p style="margin-top:16px"><button class="btn sm" data-act="details-current">Mais detalhes</button></p></div>`;
  }

  /* ---------- barra lateral: playlists ---------- */
  let sideHTML = null;
  function paintSidePlaylists() {
    const list = [...L.playlists.values()].sort((a, b) => b.updated - a.updated);
    const html = list.length
      ? list
          .map((p) => `<a data-go="playlist" data-id="${esc(p.id)}" tabindex="0" role="link" title="${esc(p.name)}" data-menu="playlist:${esc(p.id)}"><span class="pl-art">${mosaic(L.playlistCovers(p), u.hueOf(p.name))}</span><span class="label">${esc(p.name)}</span></a>`)
          .join('')
      : `<p class="side-h label" style="font-weight:500">${FINE ? 'Arraste músicas para cá ou use o botão +' : 'Crie playlists pelo botão +'}</p>`;
    // A biblioteca avisa a cada lote de uma importação ou de um envio: sem mudança aqui, nada é refeito; com
    // mudança, o foco continua na mesma playlist.
    if (html !== sideHTML) {
      const box = $('#side-pls');
      const mark = box.contains(document.activeElement) && focusMark(document.activeElement);
      box.innerHTML = sideHTML = html;
      if (mark) focusAgain(mark);
    }
    for (const a of $$('#side-pls a')) a.classList.toggle('on', UI.route && UI.route.v === 'playlist' && UI.route.id === a.dataset.id);
  }

  /* ---------- importação ---------- */
  const GB = 1024 ** 3;
  function showTask(title, sub, frac) {
    const t = $('#task');
    t.hidden = false;
    $('#task-title').textContent = title;
    $('#task-sub').textContent = sub || '';
    $('#task-bar').style.width = (frac == null ? 0 : u.clamp(frac, 0, 1) * 100) + '%';
  }
  // Com outra pasta entrando, ou esperando a vez, a caixa continua.
  const hideTask = () => (L.importing || L.queued) || ($('#task').hidden = true);
  // O que a pessoa acaba de adicionar começa já, ou espera a pasta que está entrando. A mesma pasta de novo não espera (runImport).
  function startTask(title, sub, name, root) {
    if (!L.importing || (root && L.importing.rootId === root)) return showTask(title, sub, 0);
    toast(`${name} ${name.startsWith('As ') ? 'entram' : 'entra'} quando a leitura de agora terminar.`, { key: 'espera', ms: 5000 });
  }

  async function addFolder() {
    if (V.pwa.homeFirst() && !(await V.pwa.askHome())) return; // no iPhone, instalar vem antes
    if (L.canLink()) {
      let root = null;
      try {
        root = await L.pickRoot();
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        if (e && e.code === 'pasta') return toast(e.message, { ms: 8000 });
        console.warn('Trilha: seletor de pastas indisponível, usando o <input>', e);
      }
      if (root) {
        // A pasta já foi escolhida: se a leitura falhar, avisa em vez de abrir outro seletor (que,
        // longe do clique, o navegador nem deixa abrir).
        startTask('Lendo a pasta', `“${root.name}”`, `A pasta “${root.name}”`, root.id);
        try {
          return afterImport(await L.scanRoot(root, askGone));
        } catch (e) {
          console.warn('Trilha: falha ao ler a pasta', e);
          hideTask();
          return toast(`Não consegui ler a pasta “${root.name}”. Tente “Ler de novo” em Ajustes.`, { ms: 6000 });
        }
      }
    }
    // O Chrome do Android pergunta se pode fazer “upload” da pasta escolhida, com o Cancelar em destaque. Dito antes, não assusta.
    if (u.ANDROID && !V.nativo.on) toast(`Se o navegador perguntar sobre “upload”, pode confirmar: a cópia fica neste ${u.kind()} e nada vai para a internet.`, { key: 'pasta', ms: 30000 });
    $('#in-folder').click();
  }
  async function addFiles() {
    if (V.pwa.homeFirst() && !(await V.pwa.askHome())) return;
    $('#in-files').click();
  }
  const addItems = () => [
    { label: 'Adicionar pasta…', icon: 'folder', run: () => void UI.addFolder() },
    { label: 'Escolher arquivos…', icon: 'file', run: () => void UI.addFiles() },
    ...(FINE ? ['-', { head: 'Ou arraste arquivos e pastas para a janela' }] : []),
  ];
  // Muitas músicas sumiram da pasta de uma vez (library.js, scanRoot): quem decide é a pessoa.
  const askGone = ({ root, gone, total }) => {
    hideTask();
    const all = gone === total;
    return dialog({
      title: 'Tirar as músicas que sumiram?',
      body: `<p>${all ? `A pasta “${esc(root.name)}” está sem ${total === 1 ? 'a música que tinha' : `as ${u.num(total)} músicas que tinha`}.` : `Na pasta “${esc(root.name)}” faltam ${u.num(gone)} das ${u.num(total)} músicas.`} Se ela fica num disco externo ou na nuvem, pode ser só o disco desligado ou os arquivos ainda não baixados.</p><p>Tirar da biblioteca apaga também as curtidas e as contagens ${gone === 1 ? 'dela' : 'delas'}${V.sync && V.sync.pairs && V.sync.pairs.length ? ', e as cópias nos seus aparelhos conectados' : ''}.</p>`,
      actions: [{ label: gone === 1 ? 'Tirar' : `Tirar ${u.num(gone)}`, value: true, danger: true }, { label: 'Manter na biblioteca', value: false, primary: true }],
    }).then(Boolean);
  };

  async function chooseMode(size, free, count) {
    const fits = size < free * 0.9;
    return dialog({
      title: `Adicionar ${u.plural(count, 'música', 'músicas')}`,
      body: `<p>São ${u.fmtBytes(size)} de áudio. Como a Trilha deve guardar?</p>
        <button class="choice" data-choice="copy"${fits ? '' : ' disabled'}>${icon('download')}<div><b>Guardar uma cópia na Trilha</b><span>${fits ? `Fica disponível sempre, mesmo sem a pasta. Ocupa ${u.fmtBytes(size)}.` : `Não cabe: há cerca de ${u.fmtBytes(free)} livres para a Trilha.`}</span></div></button>
        <button class="choice" data-choice="session">${icon('clock')}<div><b>Usar só nesta sessão</b><span>Não ocupa espaço. Na próxima visita, adicione a pasta de novo e tudo volta: curtidas, playlists e contagens ficam guardadas.</span></div></button>`,
      actions: [{ label: 'Cancelar', value: null }],
    });
  }
  // Devolve a importação terminada (ou null se não houve), para quem quiser tocar o que entrou.
  // now: na frente das que esperam (as músicas abertas pelo sistema, que a pessoa quer ouvir já).
  async function importFlow(entries, { now = false } = {}) {
    const { audio } = L.classify(entries);
    if (!audio.length) {
      toast('Nenhum arquivo de áudio encontrado (MP3, FLAC, M4A, OGG, Opus ou WAV).', { ms: 5000 });
      return null;
    }
    let mode = 'copy';
    if (!V.store.persistent) mode = 'session';
    else {
      const size = audio.reduce((s, e) => s + (e.file ? e.file.size : 0), 0);
      const left = await V.store.free();
      const free = left == null ? Infinity : left;
      if (size > 2 * GB || size > free * 0.9) mode = await chooseMode(size, free, audio.length);
      if (!mode) return null;
    }
    if (now) showTask('Adicionando músicas', `0 de ${audio.length}`, 0);
    else startTask('Adicionando músicas', `0 de ${audio.length}`, audio.length === 1 ? 'A música' : `As ${u.num(audio.length)} músicas`);
    const job = await L.importEntries(entries, { mode, now });
    afterImport(job);
    return job;
  }
  // Pastas de dentro que o sistema não deixou abrir (library.js, walk): as músicas delas ficam como estavam.
  const unread = (n) => u.plural(n, 'pasta não abriu', 'pastas não abriram');
  function afterImport(job) {
    hideTask();
    const shut = job && job.unread ? unread(job.unread) : '';
    if (!job || !job.total) return toast((job && job.kept ? `Nenhuma música na pasta agora. ${job.kept === 1 ? 'A que ela tinha continua' : `As ${u.num(job.kept)} que ela tinha continuam`} na biblioteca.` : 'Nenhum arquivo de áudio encontrado nessa pasta.') + (shut && ` ${shut}.`), { ms: 5000 });
    const parts = [];
    if (job.added) parts.push(u.plural(job.added, 'música adicionada', 'músicas adicionadas'));
    const had = job.updated + job.twins; // o mesmo arquivo, ou outro da mesma música
    if (had) parts.push(u.plural(had, 'já estava', 'já estavam') + ' na biblioteca');
    if (job.better) parts.push(u.plural(job.better, 'já estava, e este arquivo é melhor', 'já estavam, e estes arquivos são melhores'));
    if (job.removed) parts.push(u.plural(job.removed, 'sumiu da pasta', 'sumiram da pasta'));
    if (job.kept) parts.push(u.plural(job.kept, 'ausente continua', 'ausentes continuam') + ' na biblioteca');
    if (job.failed) parts.push(u.plural(job.failed, 'com erro', 'com erro'));
    if (shut) parts.push(shut);
    if (job.cancel) parts.unshift('Importação interrompida');
    toast(parts.join(' · ') || 'Pronto', { ms: 5000 });
    if (job.quota) toast('Falta espaço neste aparelho: as músicas que não couberam tocam só até você fechar a Trilha.', { ms: 9000 });
    else if (job.unsaved)
      toast(`Não consegui guardar ${u.plural(job.unsaved, 'música: ela toca', 'músicas: elas tocam')} só até você fechar a Trilha. ${V.pwa.standalone() ? 'Tente adicionar de novo.' : 'Numa aba privada ou anônima, nada fica guardado: abra a Trilha numa aba comum e adicione de novo.'}`, { keep: true, ms: 15000 });
    if (job.mode === 'session' && !V.store.persistent) toast('Este navegador não deixa guardar dados aqui: a biblioteca dura até fechar a página.', { ms: 8000 });
  }
  V.on('import', (job) => {
    if (job.finished || !job.total) return;
    showTask(job.mode === 'link' ? 'Lendo a pasta' : 'Adicionando músicas', `${u.num(job.done)} de ${u.num(job.total)}${L.queued ? ` · mais ${L.queued} na espera` : ''}`, job.done / job.total);
  });
  for (const id of ['in-folder', 'in-files']) {
    const answered = () => $('#toasts [data-key="pasta"]')?.remove();
    $('#' + id).addEventListener('cancel', answered);
    $('#' + id).addEventListener('change', (e) => {
      answered();
      const files = [...e.target.files];
      e.target.value = '';
      if (files.length) importFlow(L.fromFileList(files));
    });
  }

  /* ---------- a música que não tocou ---------- */
  const folderOf = (t) => (L.roots.has(t.rootId) ? ` “${L.roots.get(t.rootId).name}”` : '');
  const permit = (t, then) => ({
    action: 'Permitir',
    run: async () => {
      if ((await L.rootPermission(t.rootId, true)) !== 'granted') return;
      if (then) then();
      V.emit('permission');
    },
  });
  // Uma música que não toca, com o que dá para fazer.
  function cannot(t, code, o) {
    const say = (msg, more) => toast(msg, { key: 'parou', ms: 6000, ...o, ...more });
    if (code === 'permission') return say(`Permita o acesso à pasta${folderOf(t)} para tocar.`, permit(t, P.retry));
    if (code === 'session') return say(`“${t.title}” foi adicionada só para aquela sessão. Adicione a pasta de novo para ouvir.`, { action: 'Adicionar pasta', run: addFolder });
    if (code === 'codec') return say(`Este navegador não toca ${t.codec || 'este formato'}. ${t.codec === 'ALAC' ? 'No Safari funciona; ou converta para FLAC.' : ''}`.trim());
    if (code === 'missing') return say(`Não encontrei o arquivo de “${t.title}”. Ele pode ter sido movido ou apagado.`);
    if (code === 'read') return say(`Não consegui ler o arquivo de “${t.title}”.`);
    if (code === 'slow') return say(`“${t.title}” demorou demais para abrir.`);
    say(`Não deu para tocar “${t.title}”.`);
  }
  V.on('play-error', ({ track: t, code }) => t && cannot(t, code));

  // Por que uma, ou várias, ficaram para trás.
  const WHY = {
    missing: ['não encontrei o arquivo', 'não encontrei os arquivos'],
    read: ['não consegui ler o arquivo', 'não consegui ler os arquivos'],
    slow: ['o arquivo demorou demais para abrir', 'os arquivos demoraram demais para abrir'],
    codec: ['este navegador não toca esse formato', 'este navegador não toca esses formatos'],
    session: ['ela foi adicionada só para aquela sessão', 'elas foram adicionadas só para aquela sessão'],
    empty: ['o arquivo está cortado ou não tem som', 'os arquivos estão cortados ou não têm som'],
  };
  const why = (list) => {
    const same = list.every((x) => x.code === list[0].code) && WHY[list[0].code];
    return (same || ['o arquivo não abriu', 'os arquivos não abriram'])[list.length > 1 ? 1 : 0];
  };
  // A lista passou sozinha por cima do que não abre (player.js). Enquanto o aviso está na tela (com a janela minimizada, ele
  // espera a pessoa voltar), as próximas somam com estas.
  let skipped = [];
  V.on('play-skip', ({ list }) => {
    if (!$('#toasts [data-key="pulada"]')) skipped = [];
    skipped.push(...list);
    const all = skipped.find((x) => x.all);
    const shut = all && all.code === 'permission';
    const msg = all
      ? `As músicas da pasta${folderOf(all.track)} foram puladas: ${shut ? 'falta permitir o acesso' : 'ela não está mais lá'}.`
      : `${skipped.length > 1 ? `${skipped.length} músicas foram puladas` : `“${skipped[0].track.title}” foi pulada`}: ${why(skipped)}.`;
    toast(msg, { key: 'pulada', ms: 8000, ...(shut && permit(all.track)) });
  });
  // O aleatório ligado por um "Tocar no aleatório" de antes da 2.8.8 ficava para tudo. Ele sai na primeira lista nova, à vista.
  V.on('shuffle-off', () => toast('O aleatório valia só para a lista de antes, e foi desligado.', { key: 'aleatorio', ms: 9000, action: 'Ligar', run: () => P.setShuffle(true) }));
  // Nada mais toca: a música está parada na tela, e aqui está o motivo.
  V.on('play-stop', ({ track: t, code, list }) => {
    const say = (msg, action) => toast(msg, { key: 'parou', keep: true, ms: 12000, action, run: () => P.play() });
    if (code === 'sound') return say('A música parou: a saída de som não respondeu.', 'Continuar');
    if (code === 'held') return say(`“${t.title}” não começou sozinha.`, 'Tocar');
    if (code === 'permission' || list.length < 2) return cannot(t, code, { keep: true, ms: 12000 });
    say(`Parei em “${t.title}”: ${list.some((x) => x.all) ? `a pasta${folderOf(t)} não está mais lá` : `daqui em diante ${why(list)}`}.`, 'Tentar de novo');
  });
  // A lista acabou. Para quem estava longe, parece igual a ela ter parado sozinha.
  V.on('play-end', ({ src, shuffle }) => {
    if (P.over) return; // o aparelho do Modo CD está à vista, e é nele que se vê (fluxo.js)
    const name = src && src.name ? (src.type === 'search' ? src.name : `“${src.name}”`) : '';
    const msg = src && src.type === 'songs' ? 'Todas as suas músicas já tocaram.' : shuffle ? `Todas as músicas ${name ? 'de ' + name : 'da lista'} já tocaram.` : `${name || 'A lista'} terminou.`;
    toast(msg, { key: 'parou', keep: true, ms: 8000, action: 'Tocar de novo', run: () => P.play() });
  });
  // O aparelho encheu (store.js). O aviso volta de meia em meia hora, e não a cada gravação que falha.
  let fullAt = -Infinity;
  V.on('store-full', () => {
    if (performance.now() - fullAt < 30 * 60e3) return;
    fullAt = performance.now();
    toast('Este aparelho está sem espaço. Curtidas, playlists e contagens feitas agora se perdem ao fechar a Trilha. Libere espaço para ela voltar a guardar.', { key: 'cheio', keep: true, ms: 15000 });
  });
  // O timer: quem volta e encontra a música parada vê que foi ele.
  V.on('play-nap', ({ min }) => {
    toast(min ? `A música parou: ${min === 60 ? 'passou 1 hora' : `passaram ${min} minutos`}.` : 'A música acabou e a Trilha parou, como combinado.', { key: 'parou', keep: true, ms: 8000, action: 'Continuar', run: () => P.play() });
  });
  V.on('state', () => {
    const el = $('#toasts [data-key="parou"]');
    if (el && P.isPlaying()) el.remove(); // já está tocando de novo
  });

  /* ---------- eventos globais ---------- */
  V.on('track', (t) => {
    paintTrack(t || null);
    for (const l of UI.lists) l.refresh();
    for (const c of $$('.card')) {
      const link = c.querySelector('.c-link[data-go="album"]');
      if (link) c.classList.toggle('on', !!t && L.albumOf.get(t.id) === link.dataset.id);
    }
    paintQueue();
  });
  V.on('state', paintState);
  V.on('mode', () => {
    paintMode();
    paintQueue();
  });
  V.on('volume', paintVolume);
  V.on('queue', paintQueue);
  V.on('time', () => {
    if (fluxoOn()) return;
    if (pace.on) return pace.run(); // sem esperar a vez: a música pode ter pulado para outro ponto
    paintTime();
    if (!bar.dragging) W.tick();
  });
  V.on('like', (id) => {
    if (id === P.current) paintLike();
    if (UI.route && UI.route.v === 'curtidas') return refreshSoon();
    if (UI.route?.v === 'inicio' && !!$('.starts [data-go="curtidas"]') !== [...L.tracks.values()].some((t) => t.liked)) return refreshSoon();
    for (const l of UI.lists) if ([...l.rows.values()].some((r) => r.dataset.id === id)) l.refresh();
  });
  V.on('playlists', () => {
    paintSidePlaylists();
    if (UI.route?.v === 'busca') return results();
    if (UI.route && ['playlists', 'playlist', 'inicio', 'biblioteca'].includes(UI.route.v)) refreshSoon();
  });
  V.on('library', () => {
    // Só redesenha a barra (e a letra, com a tela cheia aberta) se a música atual foi relida;
    // a cada lote de uma importação longa, a letra piscaria à toa.
    const cur = P.current && L.tracks.get(P.current);
    if (cur && cur !== painted) paintTrack(cur);
    paintSidePlaylists();
    if (UI.route && UI.route.v === 'busca') return bulk() ? resultsSlow() : results();
    if (UI.route) refreshSoon();
  });
  // Foto ou capa nova (escolha da pessoa, busca automática ou cópia guardada no aparelho): enquanto a
  // busca automática roda ou as cópias são baixadas, a tela espera a pessoa parar de rolar, como numa
  // importação.
  V.on('art', () => {
    const cur = P.current && L.tracks.get(P.current);
    if (cur) paintTrack(cur);
    paintSidePlaylists();
    if (!UI.route) return;
    const busy = V.art.running || V.art.saving > 0;
    if (UI.route.v === 'busca') return busy ? resultsSlow() : results();
    (busy ? refreshSlow : refreshFast)();
  });
  // Imagem da internet que não carregou (sem internet, endereço que saiu do ar): vai para a reserva
  // (data-fb) e, sem ela, para o desenho de capa vazia.
  document.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (!(img instanceof HTMLImageElement) || !img.hasAttribute('data-fb')) return;
      const fb = img.getAttribute('data-fb');
      if (fb) {
        img.setAttribute('data-fb', '');
        img.src = fb;
        return;
      }
      const ph = document.createElement('span');
      ph.className = img.className + ' ph';
      if (img.dataset.h) ph.style.setProperty('--h', img.dataset.h);
      if (img.id) ph.id = img.id;
      if (img.alt) {
        ph.setAttribute('role', 'img');
        ph.setAttribute('aria-label', img.alt);
      } else ph.setAttribute('aria-hidden', 'true');
      img.replaceWith(ph);
    },
    true
  );
  UI.mobile.addEventListener('change', () => UI.route && refresh());
  // A Trilha aberta de um dia para o outro: o cumprimento do Início, o Mix do dia e o "Redescubra" trocam sozinhos.
  const today = () => u.greeting() + u.daySeed();
  let day = '';
  V.on('view', () => (day = today()));
  const newDay = () => document.visibilityState === 'visible' && UI.route && ['inicio', 'mix'].includes(UI.route.v) && day !== today() && refreshSoon();
  document.addEventListener('visibilitychange', newDay);
  setInterval(newDay, 60e3);

  Object.assign(UI, {
    cover, mosaic, card, ctxOn, playBtn, albumCard, artistCard, playlistCard, sourceCard, shelf, artistLinks, artistId, eq, resolve, mixtape, playCtx, SRC_NAMES,
    mountList, updateRows, go, step, closeCdPage, hashName, render, refresh, refreshSoon, onBack, goBack, menu, closeMenu, trackMenu, napMenu, rowMenu, ctxMenu, aheadMenu, playlistSub, addTo, newPlaylist, nextName,
    renamePlaylist, deletePlaylist, removeMany, sortPlaylist, saveQueue, clearQueue, addCurrent, sel, selIds, selMenu, selClear, queueMany, FINE, removeTracksAsk, like, stray, dialog, closeDialogs, leaveTo, confirmDlg, promptDlg, details, toast, applyAccent, tintOf,
    paintTrack, paintState, paintMode, paintVolume, paintTime, startLoop, paintQueue, paintSidePlaylists, toggleQueue, openNp, closeNp, npGo, paintNp, paintVerso, fromHTML,
    addFolder, addFiles, addItems, askGone, unread, importFlow, showTask, startTask, hideTask, likedIds, artistTracks,
  });
  V.ui = UI;
})();
