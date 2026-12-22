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
  const main = $('#main');
  const view = $('#view');

  const UI = {
    route: null,
    hist: [],
    hi: -1,
    lists: new Set(),
    q: '',
    mobile: matchMedia('(max-width: 759px)'),
    settings: { dynColor: true, webArt: undefined, sorts: {} },
  };

  // Ícones do HTML estático: <i data-ic="nome"> vira SVG.
  for (const el of $$('i[data-ic]')) el.outerHTML = icon(el.dataset.ic);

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
  function mosaic(covers, hue) {
    if (!covers.length) return cover(null, { hue });
    if (covers.length < 4) return cover(covers[0]);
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
  function card(o) {
    return `<div class="card${o.round ? ' round' : ''}${o.on ? ' on' : ''}" data-menu="${esc(o.menu || '')}">
      <div class="art">${o.art}${o.tag ? `<span class="tag">${esc(o.tag)}</span>` : ''}${o.ctx ? `<button class="fab" data-act="play" data-ctx="${esc(o.ctx)}" aria-label="Tocar ${esc(o.title)}">${icon('play')}</button>` : ''}</div>
      <button class="c-link c-t" data-go="${o.go}"${o.id != null ? ` data-id="${esc(o.id)}"` : ''}>${esc(o.title)}</button>
      <p class="c-s">${o.sub || ''}</p>
    </div>`;
  }
  const albumCard = (a) =>
    card({ go: 'album', id: a.id, title: a.title, sub: esc([a.artist, a.year || ''].filter(Boolean).join(' · ')), art: cover(a.cover, { hue: u.hueOf(a.title), fb: a.cover0 }), ctx: 'album:' + a.id, menu: 'album:' + a.id, on: P.current && L.albumOf.get(P.current) === a.id });
  const artistCard = (r) =>
    card({ go: 'artista', id: r.id, title: r.name, sub: 'Artista', art: cover(r.cover, { cls: 'round', hue: u.hueOf(r.name), fb: r.cover0 }), ctx: 'artist:' + r.id, menu: 'artist:' + r.id, round: true });
  const playlistCard = (p) =>
    card({ go: 'playlist', id: p.id, title: p.name, sub: esc(u.plural(L.playlistTracks(p).length, 'música', 'músicas')), art: mosaic(L.playlistCovers(p), u.hueOf(p.name)), ctx: 'playlist:' + p.id, menu: 'playlist:' + p.id });
  function tile(o) {
    return `<div class="tile" data-menu="${esc(o.menu || '')}"><div class="art">${o.art}</div><button class="nm c-link stretch" data-go="${o.go}"${o.id != null ? ` data-id="${esc(o.id)}"` : ''}>${esc(o.title)}</button>${o.ctx ? `<button class="fab" data-act="play" data-ctx="${esc(o.ctx)}" aria-label="Tocar ${esc(o.title)}">${icon('play')}</button>` : ''}</div>`;
  }
  // Seção com prateleira horizontal (setas no desktop, rolagem com o dedo no celular).
  function shelf(title, items, more) {
    if (!items.length) return '';
    return `<section><div class="sec-h"><h2>${esc(title)}</h2>${more ? `<button class="more" data-go="${more}">Mostrar tudo</button>` : ''}<span class="scroll-btns row"><button class="ib sm" data-act="shelf" data-dir="-1" aria-label="Rolar para a esquerda">${icon('left')}</button><button class="ib sm" data-act="shelf" data-dir="1" aria-label="Rolar para a direita">${icon('right')}</button></span></div><div class="shelf" tabindex="-1">${items.join('')}</div></section>`;
  }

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
        const a = L.albums.get(id);
        return a && { ids: a.tracks, src: { type, id, name: a.title } };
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
        return { ids: L.dailyMix(), src: { type, id: 'mix', name: 'Mix do dia' } };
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
  function playCtx(ctx, opts = {}) {
    const r = resolve(ctx);
    if (!r || !r.ids.length) return toast('Nada para tocar aqui.');
    P.playContext(r.ids, opts.shuffle ? -1 : opts.index || 0, r.src, { shuffle: opts.shuffle ? true : opts.keepShuffle ? undefined : P.shuffle });
  }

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
    range() {
      // Linhas perto da área visível (10 de folga de cada lado), sempre dentro da lista: 0 ≤ a ≤ b ≤ n.
      // Com a lista inteira bem acima da tela (busca ou artista rolados até o fim), o intervalo fica vazio.
      const r = this.body.getBoundingClientRect();
      const s = main.getBoundingClientRect();
      const n = this.items.length;
      const a = u.clamp(Math.floor((s.top - r.top) / ROW) - 10, 0, n);
      const b = u.clamp(Math.ceil((s.bottom - r.top) / ROW) + 10, a, n);
      return [a, b];
    }
    draw(force) {
      if (!this.body.isConnected) return;
      const [a, b] = this.range();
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
      const num = this.o.numbers === 'track' ? t.track || it.i + 1 : it.i + 1;
      const flag = !L.playable(t) ? `<span class="flag">${esc(t.codec)} não toca aqui</span>` : !L.available(t) ? '<span class="flag">indisponível</span>' : '';
      return `<div class="tr${on ? ' on' : ''}${ok ? '' : ' off'}" role="listitem" ${pos} data-id="${t.id}" tabindex="${k === this.focusK ? 0 : -1}"${this.o.playlist ? ' draggable="true"' : ''} aria-label="${esc(t.title)}, ${esc(L.artistName(t))}${on ? ', tocando agora' : ''}">
<div class="n"><span class="num">${on ? eq(P.isPlaying()) : num}</span><button class="pb" data-act="row-play" tabindex="-1" aria-label="Tocar ${esc(t.title)}">${icon('play')}</button></div>
<div class="ti">${this.o.thumbs ? cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover }) : ''}<div class="tt"><span class="tn">${esc(t.title)}${flag}</span><span class="ta">${artistLinks(t)}</span></div></div>
${this.o.album ? `<div class="al">${t.album ? `<a data-go="album" data-id="${L.albumOf.get(t.id)}" tabindex="-1" role="link">${esc(t.album)}</a>` : ''}</div>` : ''}
<button class="ib like" data-act="like" data-id="${t.id}" tabindex="-1" aria-pressed="${!!t.liked}" aria-label="${t.liked ? 'Descurtir' : 'Curtir'} ${esc(t.title)}">${icon(t.liked ? 'heartf' : 'heart')}</button>
<div class="dur">${u.fmtTime(t.duration)}</div>
<button class="ib mo" data-act="row-menu" tabindex="-1" aria-label="Mais opções para ${esc(t.title)}">${icon('more')}</button></div>`;
    }
    itemOf(el) {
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
        if (e.target.closest('[data-act],[data-go],a,button')) return;
        const hit = this.itemOf(e.target);
        if (!hit || hit.it.disc) return;
        if (pointer !== 'mouse') return this.play(hit.k);
        for (const r of this.body.querySelectorAll('.tr.sel')) r.classList.remove('sel');
        hit.el.classList.add('sel');
        this.focusK = hit.k;
      });
      el.addEventListener('dblclick', (e) => {
        if (e.target.closest('[data-act],[data-go],a,button')) return;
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
        if (!hit || hit.it.disc || e.target.closest('a')) return;
        e.preventDefault();
        trackMenu({ x: e.clientX, y: e.clientY }, hit.it.id, this, hit.k);
      });
      el.addEventListener('keydown', (e) => {
        const hit = this.itemOf(e.target);
        if (!hit || e.target !== hit.el) return;
        const pl = this.o.playlist;
        if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.altKey && pl) {
          e.preventDefault();
          const to = hit.k + (e.key === 'ArrowDown' ? 1 : -1);
          if (this.items[to]) {
            L.movePlaylistItem(pl, hit.it.pi, this.items[to].pi);
            // Redesenha já: com a lista antiga na tela, a tecla seguinte (ou a repetição de quem
            // segura Alt + seta) moveria a música que está no lugar antigo, e não esta.
            UI.pendingFocus = to;
            refresh();
          }
        } else if (e.key === 'ArrowDown') (e.preventDefault(), this.focusRow(hit.k + 1));
        else if (e.key === 'ArrowUp') (e.preventDefault(), this.focusRow(hit.k - 1));
        else if (e.key === 'Home') (e.preventDefault(), this.focusRow(0));
        else if (e.key === 'End') (e.preventDefault(), this.focusRow(this.items.length - 1));
        else if (e.key === 'PageDown') (e.preventDefault(), this.focusRow(hit.k + 10));
        else if (e.key === 'PageUp') (e.preventDefault(), this.focusRow(hit.k - 10));
        else if (e.key === 'Enter') (e.preventDefault(), this.play(hit.k));
        else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
          e.preventDefault();
          trackMenu(hit.el.querySelector('.mo'), hit.it.id, this, hit.k);
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && pl) {
          e.preventDefault();
          removeFromPlaylist(pl, hit.it);
          // O foco vai para a música que tomou o lugar da removida (sem isso, caía no <body>).
          UI.pendingFocus = hit.k;
          refresh();
        }
      });
      if (this.o.playlist) this.bindDrag();
    }
    bindDrag() {
      let from = -1;
      let mark = null;
      const clear = () => mark && (mark.classList.remove('drop-before', 'drop-after'), (mark = null));
      const target = (e) => {
        const y = e.clientY - this.body.getBoundingClientRect().top;
        const k = u.clamp(Math.floor(y / ROW), 0, this.items.length - 1);
        return { k, after: y - k * ROW > ROW / 2 };
      };
      this.body.addEventListener('dragstart', (e) => {
        const hit = this.itemOf(e.target);
        if (!hit) return;
        from = hit.k;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', hit.it.id);
      });
      this.body.addEventListener('dragover', (e) => {
        if (from < 0) return;
        e.preventDefault();
        const { k, after } = target(e);
        clear();
        mark = this.rows.get(k);
        if (mark) mark.classList.add(after ? 'drop-after' : 'drop-before');
      });
      this.body.addEventListener('dragleave', (e) => !this.body.contains(e.relatedTarget) && clear());
      this.body.addEventListener('drop', (e) => {
        if (from < 0) return;
        e.preventDefault();
        clear();
        const { k, after } = target(e);
        let to = after ? k + 1 : k;
        if (to > from) to--;
        const moved = to !== from;
        if (moved) L.movePlaylistItem(this.o.playlist, this.items[from].pi, this.items[Math.min(to, this.items.length - 1)].pi);
        from = -1;
        if (moved) refresh(); // a lista na tela precisa refletir a ordem nova antes do próximo arrasto
      });
      this.body.addEventListener('dragend', () => (clear(), (from = -1)));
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
    return new VList(el, o);
  }
  function updateRows(fn) {
    for (const l of UI.lists) l.refresh();
    if (fn) fn();
  }

  /* ---------- navegação ---------- */
  const TOP = ['inicio', 'busca', 'retrospectiva', 'biblioteca', 'albuns', 'artistas', 'musicas', 'curtidas', 'playlists', 'ajustes'];
  const SECTION = { album: 'albuns', artista: 'artistas', playlist: 'playlists', genero: 'busca', decada: 'busca', mix: 'inicio' };
  // No celular só há 4 abas: o que mora na Biblioteca acende a aba Biblioteca.
  const TAB = { albuns: 'biblioteca', artistas: 'biblioteca', musicas: 'biblioteca', curtidas: 'biblioteca', playlists: 'biblioteca', retrospectiva: 'biblioteca', album: 'biblioteca', artista: 'biblioteca', playlist: 'biblioteca', genero: 'busca', decada: 'busca', mix: 'inicio' };
  const sameRoute = (a, b) => a && b && a.v === b.v && String(a.id ?? '') === String(b.id ?? '');

  function go(route, opts = {}) {
    if (typeof route === 'string') route = { v: route };
    if (!V.views[route.v]) route = { v: 'inicio' };
    closeMenu();
    // Ir para uma tela da Clássica (um artista, "Ver todos") esconde o Fluxo até a próxima vez. Trocas
    // feitas pelo próprio app (replace: a tela sumiu; silent: ao abrir) não o tiram da frente.
    if (V.fluxo && V.fluxo.on && !opts.replace && !opts.silent) V.fluxo.show(false, { restore: false });
    if (!$('#np').hidden && !opts.keepNp) closeNp();
    if (UI.mobile.matches && !$('#queue').hidden) toggleQueue(false);
    if (sameRoute(route, UI.route) && !opts.force) {
      main.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (UI.route) UI.route.scroll = main.scrollTop;
    if (opts.replace && UI.hi >= 0) UI.hist[UI.hi] = route;
    else {
      UI.hist = UI.hist.slice(0, UI.hi + 1);
      UI.hist.push(route);
      UI.hi = UI.hist.length - 1;
    }
    UI.route = route;
    render({ scroll: 0, focus: !opts.silent });
  }
  function step(d) {
    const i = UI.hi + d;
    if (i < 0 || i >= UI.hist.length) return;
    if (UI.route) UI.route.scroll = main.scrollTop;
    UI.hi = i;
    UI.route = UI.hist[i];
    render({ scroll: UI.route.scroll || 0 });
  }
  function syncHash() {
    const r = UI.route;
    const name = TOP.includes(r.v) ? r.v : SECTION[r.v] || 'inicio';
    if (location.hash.slice(1) === name) return;
    UI.ownHash = name;
    try {
      location.replace('#' + name);
    } catch {}
  }
  function render(o = {}) {
    const r = UI.route;
    for (const l of [...UI.lists]) l.destroy();
    UI.exportFn = null;
    const out = (V.views[r.v] || V.views.inicio)(r) || {};
    view.innerHTML = out.html || '';
    $('#top-title').textContent = out.title || '';
    $('.top').classList.toggle('sub', !TOP.includes(r.v));
    if (out.mount) out.mount(view);
    if (o.keep) main.scrollTop = o.keep;
    else main.scrollTop = o.scroll || 0;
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
    $('#back').disabled = UI.hi <= 0;
    $('#fwd').disabled = UI.hi >= UI.hist.length - 1;
    syncHash();
    if (o.focus && !o.keep) {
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
    V.emit('view', r);
  }
  // Redesenha a tela atual mantendo a rolagem e o foco (depois de importar, curtir, etc.).
  // O foco volta para o controle equivalente na tela nova: mesmo id, ou mesma ação e mesmo item.
  const FOCUS_ATTRS = ['data-act', 'data-go', 'data-id', 'data-ctx', 'data-i', 'data-k', 'data-key', 'data-val', 'data-tab', 'data-dir'];
  function focusKey(el) {
    if (!el || !view.contains(el)) return null;
    if (el.matches('h1')) return 'h1'; // o título, que recebe o foco ao trocar de tela
    if (el.id) return '#' + CSS.escape(el.id);
    const sel = FOCUS_ATTRS.filter((a) => el.hasAttribute(a)).map((a) => `[${a}="${CSS.escape(el.getAttribute(a))}"]`).join('');
    return sel ? el.tagName.toLowerCase() + sel : null;
  }
  const refresh = () => {
    if (!UI.route) return;
    const key = UI.pendingFocus == null && focusKey(document.activeElement);
    render({ keep: main.scrollTop || 0.01 });
    const el = key && view.querySelector(key);
    if (el && el.matches('h1')) el.tabIndex = -1;
    if (el) el.focus({ preventScroll: true });
  };
  // Durante uma importação, a tela se atualiza a cada poucos segundos (os índices são refeitos a
  // cada 2 s), mas não no meio de uma rolagem, um toque ou uma tecla: espera a pessoa parar.
  let busyAt = 0;
  const busy = () => (busyAt = Date.now());
  for (const ev of ['wheel', 'touchmove', 'pointerdown', 'keydown']) addEventListener(ev, busy, { passive: true, capture: true });
  main.addEventListener('scroll', busy, { passive: true });
  const whenIdle = (fn) => {
    const d = u.debounce(() => (Date.now() - busyAt < 1500 ? d() : fn()), 1500);
    return d;
  };
  const refreshFast = u.debounce(refresh, 250);
  const refreshSlow = whenIdle(refresh);
  // Músicas chegando aos montes (importação, ou vindo de outro aparelho): a tela espera a pessoa parar.
  const bulk = () => !!(L.importing || (V.sync && V.sync.receiving));
  const refreshSoon = () => (bulk() ? refreshSlow() : refreshFast());
  const results = () => UI.renderResults && UI.renderResults();
  const resultsSlow = whenIdle(results);

  /* ---------- menus ---------- */
  let menuEl = null;
  let menuOpener = null;
  function closeMenu(restore) {
    if (!menuEl) return;
    menuEl.remove();
    menuEl = null;
    document.removeEventListener('pointerdown', outside, true);
    if (restore && menuOpener && menuOpener.focus) menuOpener.focus({ preventScroll: true });
  }
  function outside(e) {
    if (menuEl && !menuEl.contains(e.target)) closeMenu();
  }
  // items: [{ label, icon, run, danger, key, sub: () => items }, '-', { head: 'texto' }]
  function menu(anchor, items, title) {
    closeMenu();
    menuOpener = anchor instanceof Element ? anchor : document.activeElement;
    const el = document.createElement('div');
    el.className = 'menu';
    el.setAttribute('role', 'menu');
    if (title) el.setAttribute('aria-label', title);
    const fill = (list, back) => {
      el.innerHTML = '';
      const shown = back ? [{ label: 'Voltar', icon: 'left', run: () => (fill(back.list, back.back), false) }, '-', ...list] : list;
      shown.forEach((it) => {
        if (it === '-') return el.insertAdjacentHTML('beforeend', '<hr>');
        if (it.head) return el.insertAdjacentHTML('beforeend', `<div class="mh">${esc(it.head)}</div>`);
        const b = document.createElement('button');
        b.setAttribute('role', 'menuitem');
        if (it.danger) b.className = 'danger';
        b.innerHTML = `${icon(it.icon || 'note')}<span>${esc(it.label)}</span>${it.sub ? `<span class="k">${icon('right')}</span>` : it.key ? `<span class="k">${esc(it.key)}</span>` : ''}`;
        b.onclick = () => {
          if (it.sub) return fill(it.sub(), { list, back });
          const keep = it.run && it.run() === false;
          if (!keep) closeMenu(true);
        };
        el.append(b);
      });
      const first = el.querySelector('button');
      if (first) first.focus({ preventScroll: true });
    };
    // entra na página antes de preencher: foco num botão fora do documento não pega
    $('#layer').append(el);
    menuEl = el;
    fill(items);
    // posição
    const r = anchor instanceof Element ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let x = anchor instanceof Element ? r.right - w : r.left;
    let y = r.bottom + 6;
    if (x + w > innerWidth - 8) x = innerWidth - w - 8;
    if (x < 8) x = 8;
    if (y + h > innerHeight - 8) y = Math.max(8, r.top - h - 6);
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.addEventListener('keydown', (e) => {
      const bs = [...el.querySelectorAll('button')];
      const i = bs.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') (e.preventDefault(), bs[(i + 1) % bs.length].focus());
      else if (e.key === 'ArrowUp') (e.preventDefault(), bs[(i - 1 + bs.length) % bs.length].focus());
      else if (e.key === 'Home') (e.preventDefault(), bs[0].focus());
      else if (e.key === 'End') (e.preventDefault(), bs[bs.length - 1].focus());
      else if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), closeMenu(true));
      else if (e.key === 'Tab') closeMenu();
    });
    setTimeout(() => document.addEventListener('pointerdown', outside, true));
  }

  function playlistSub(ids) {
    return () => [
      { label: 'Nova playlist…', icon: 'plus', run: () => void newPlaylist(ids) },
      ...(L.playlists.size ? ['-'] : []),
      ...[...L.playlists.values()]
        .sort((a, b) => b.updated - a.updated)
        .map((p) => ({ label: p.name, icon: 'list', run: () => void addTo(p.id, ids) })),
    ];
  }
  function addTo(pid, ids) {
    const p = L.playlists.get(pid);
    const n = L.addToPlaylist(pid, ids);
    toast(n ? `${ids.length > 1 ? u.plural(n, 'música adicionada', 'músicas adicionadas') : 'Adicionada'} a “${p.name}”` : `Já estava em “${p.name}”`);
  }
  async function newPlaylist(ids = []) {
    const name = await promptDlg('Nova playlist', 'Nome da playlist', `Minha playlist nº ${L.playlists.size + 1}`, 'Criar');
    if (!name) return;
    const p = L.createPlaylist(name.trim(), ids);
    toast(ids.length ? `Playlist “${p.name}” criada com ${u.plural(ids.length, 'música', 'músicas')}` : `Playlist “${p.name}” criada`);
    if (!ids.length) go({ v: 'playlist', id: p.id });
  }
  function removeFromPlaylist(pid, it) {
    const p = L.playlists.get(pid);
    if (!p) return;
    const id = p.ids[it.pi];
    L.removeFromPlaylist(pid, it.pi);
    toast('Removida da playlist', {
      action: 'Desfazer',
      run: () => L.insertIntoPlaylist(pid, it.pi, id),
    });
  }

  // "Ir para o artista": com mais de um artista, abre a lista deles (como no Spotify).
  function artistItems(names) {
    const seen = new Set();
    const list = names.map((n) => ({ n, id: artistId(n) })).filter((x) => x.id && !seen.has(x.id) && seen.add(x.id));
    const to = (x) => () => go({ v: 'artista', id: x.id });
    if (list.length < 2) return list.map((x) => ({ label: 'Ir para o artista', icon: 'artist', run: to(x) }));
    return [{ label: 'Ir para o artista', icon: 'artist', sub: () => list.map((x) => ({ label: x.n, icon: 'artist', run: to(x) })) }];
  }
  function trackMenu(anchor, id, list, k) {
    const t = L.tracks.get(id);
    if (!t) return;
    const albumId = L.albumOf.get(id);
    const pl = list && list.o.playlist;
    menu(
      anchor,
      [
        { label: 'Tocar', icon: 'play', run: () => (list ? list.play(k) : P.playContext([id], 0, null)) },
        { label: 'Tocar a seguir', icon: 'queue', run: () => (P.playNext([id]), toast('Vai tocar a seguir')) },
        { label: 'Adicionar à fila', icon: 'list', run: () => (P.addToQueue([id]), toast('Adicionada à fila')) },
        { label: 'Adicionar à playlist', icon: 'plus', sub: playlistSub([id]) },
        { label: t.liked ? 'Descurtir' : 'Curtir', icon: t.liked ? 'heartf' : 'heart', run: () => like(id) },
        '-',
        ...(albumId && t.album ? [{ label: 'Ir para o álbum', icon: 'album', run: () => go({ v: 'album', id: albumId }) }] : []),
        ...artistItems(L.artistsOf(t)),
        ...(pl ? [{ label: 'Remover desta playlist', icon: 'x', run: () => removeFromPlaylist(pl, list.items[k]) }] : []),
        { label: 'Detalhes do arquivo', icon: 'info', run: () => void details(t) },
        '-',
        { label: 'Remover da biblioteca', icon: 'trash', danger: true, run: () => void removeTracksAsk([id]) },
      ],
      t.title
    );
  }
  function ctxMenu(anchor, ctx) {
    const [type, ...rest] = ctx.split(':');
    const id = rest.join(':');
    const r = resolve(ctx);
    if (!r) return;
    const items = [
      { label: 'Tocar', icon: 'play', run: () => playCtx(ctx) },
      { label: 'Tocar no aleatório', icon: 'shuffle', run: () => playCtx(ctx, { shuffle: true }) },
      { label: 'Tocar a seguir', icon: 'queue', run: () => (P.playNext(r.ids), toast('Vai tocar a seguir')) },
      { label: 'Adicionar à fila', icon: 'list', run: () => (P.addToQueue(r.ids), toast(u.plural(r.ids.length, 'música adicionada', 'músicas adicionadas') + ' à fila')) },
    ];
    if (type !== 'playlist') items.push({ label: 'Adicionar à playlist', icon: 'plus', sub: playlistSub(r.ids) });
    if (type === 'album') {
      const a = L.albums.get(id);
      const to = artistItems(a ? a.artists : []);
      if (a && !a.loose) to.push({ label: 'Trocar capa…', icon: 'image', run: () => void V.art.pick('a', id) });
      if (to.length) items.push('-', ...to);
      items.push('-', { label: 'Remover álbum da biblioteca', icon: 'trash', danger: true, run: () => void removeTracksAsk(r.ids, a && a.title) });
    }
    if (type === 'artist') items.push('-', { label: 'Trocar foto…', icon: 'image', run: () => void V.art.pick('r', id) });
    if (type === 'playlist') {
      items.push('-', { label: 'Renomear', icon: 'edit', run: () => void renamePlaylist(id) }, { label: 'Excluir playlist', icon: 'trash', danger: true, run: () => void deletePlaylist(id) });
    }
    menu(anchor, items, r.src.name);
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
    toast('Playlist excluída');
    if (UI.route && UI.route.v === 'playlist' && UI.route.id === id) go('playlists', { replace: true });
  }
  async function removeTracksAsk(ids, name) {
    const t = L.tracks.get(ids[0]);
    if (!t) return;
    const what = ids.length > 1 ? `${name ? `“${name}” (${u.plural(ids.length, 'música', 'músicas')})` : u.plural(ids.length, 'música', 'músicas')}` : `“${t.title}”`;
    const where = t.src === 'handle' ? 'O arquivo continua na pasta do seu computador.' : t.src === 'blob' ? (t.from ? 'A cópia guardada neste aparelho é apagada.' : 'A cópia guardada no navegador é apagada; o arquivo original no seu computador não é tocado.') : '';
    const note = V.devices ? V.devices.removeNote(ids) : '';
    if (!(await confirmDlg('Remover da biblioteca?', `${what} ${ids.length > 1 && !name ? 'saem' : 'sai'} da sua biblioteca. ${where} ${note}`.trim(), 'Remover', true))) return;
    await L.removeTracks(ids);
    toast(ids.length > 1 ? u.plural(ids.length, 'música removida', 'músicas removidas') : 'Música removida');
  }
  function like(id) {
    const on = L.toggleLike(id);
    toast(on ? 'Adicionada às Curtidas' : 'Removida das Curtidas');
  }

  /* ---------- diálogos ---------- */
  const openDialogs = new Set(); // o done() de cada diálogo aberto
  // Fecha todos, como o Esc (copias.js, quando outra cópia toma a vez: cancela um pareamento no meio).
  const closeDialogs = () => [...openDialogs].forEach((done) => done(null));
  function dialog({ title, body = '', actions = [], wide = false, onOpen }) {
    return new Promise((resolve) => {
      closeMenu();
      const prev = document.activeElement;
      const scrim = document.createElement('div');
      scrim.className = 'scrim';
      const id = 'dlg' + Date.now();
      scrim.innerHTML = `<div class="dlg${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-labelledby="${id}"><h2 id="${id}">${esc(title)}</h2>${body}<div class="acts">${actions
        .map((a, i) => `<button class="btn${a.primary ? ' primary' : ''}${a.danger ? ' danger' : ''}" data-i="${i}">${esc(a.label)}</button>`)
        .join('')}</div></div>`;
      const box = scrim.firstElementChild;
      const done = (v) => {
        if (!openDialogs.delete(done)) return; // já fechou
        scrim.remove();
        document.removeEventListener('keydown', key, true);
        if (prev && prev.focus) prev.focus({ preventScroll: true });
        resolve(v);
      };
      const key = (e) => {
        if (e.key === 'Escape') (e.preventDefault(), e.stopPropagation(), done(null));
        if (e.key === 'Tab') {
          const f = [...box.querySelectorAll('button, input, select, textarea, [tabindex="0"]')].filter((x) => !x.disabled);
          if (!f.length) return;
          if (e.shiftKey && document.activeElement === f[0]) (e.preventDefault(), f[f.length - 1].focus());
          else if (!e.shiftKey && document.activeElement === f[f.length - 1]) (e.preventDefault(), f[0].focus());
        }
      };
      openDialogs.add(done);
      document.addEventListener('keydown', key, true);
      scrim.addEventListener('pointerdown', (e) => e.target === scrim && done(null));
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-i]');
        if (b) {
          const a = actions[+b.dataset.i];
          done(a.value !== undefined ? (typeof a.value === 'function' ? a.value(box) : a.value) : a.label);
        }
        const c = e.target.closest('[data-choice]');
        if (c) done(c.dataset.choice);
      });
      $('#layer').append(scrim);
      const auto = box.querySelector('input') || box.querySelector('.btn.primary') || box.querySelector('button');
      if (auto) auto.focus();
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
        i.addEventListener('keydown', (e) => e.key === 'Enter' && done(i.value.trim() || null));
      },
    });
  }
  function details(t) {
    const where = { blob: 'Cópia guardada no navegador', handle: 'Vinculado à pasta' + (L.roots.get(t.rootId) ? ` “${L.roots.get(t.rootId).name}”` : ''), session: 'Só nesta sessão', demo: 'Exemplo gerado pelo app' }[t.src] || t.src;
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
      ['Arquivo', t.path],
      ['Tamanho', t.size ? u.fmtBytes(t.size) : '—'],
      ['Guardado', where],
      ['Adicionada em', t.added ? new Date(t.added).toLocaleDateString('pt-BR') : '—'],
      ['Tocada', u.plural(t.plays || 0, 'vez', 'vezes')],
    ];
    dialog({ title: 'Detalhes do arquivo', wide: true, body: `<div class="info"><dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>`, actions: [{ label: 'Fechar', primary: true }] });
  }

  /* ---------- avisos ---------- */
  function toast(msg, o = {}) {
    const box = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast';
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
    while (box.children.length >= 3) box.firstElementChild.remove();
    box.append(el);
    setTimeout(() => el.remove(), o.ms || (o.action ? 6000 : 3200));
  }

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
    vol: $('#vol'),
    dragging: false,
  };
  function setRange(el, frac) {
    el.style.setProperty('--p', u.clamp(frac, 0, 1) * 100 + '%');
  }
  function paintTime() {
    const dur = P.duration();
    const cur = P.time();
    const frac = dur ? cur / dur : 0;
    if (!bar.dragging) {
      for (const el of [bar.seek, $('#np-seek')]) {
        el.value = Math.round(frac * 1000);
        setRange(el, frac);
        el.setAttribute('aria-valuetext', `${u.fmtTime(cur)} de ${u.fmtTime(dur)}`);
      }
      $('#t-cur').textContent = $('#np-cur').textContent = u.fmtTime(cur);
    }
    $('#t-dur').textContent = $('#np-dur').textContent = u.fmtTime(dur);
    $('#bar-line').style.width = frac * 100 + '%';
  }
  let raf = 0;
  const fluxoOn = () => !!(V.fluxo && V.fluxo.on);
  // Com o Fluxo na frente, a barra fica parada (o Fluxo desenha o próprio progresso) e volta ao fechar.
  function loop() {
    raf = 0;
    if (fluxoOn()) return;
    paintTime();
    if (!$('#np').hidden) syncLyrics();
    if (P.isPlaying()) raf = requestAnimationFrame(loop);
  }
  function startLoop() {
    if (!raf) raf = requestAnimationFrame(loop);
  }
  for (const el of [bar.seek, $('#np-seek')]) {
    el.addEventListener('input', () => {
      bar.dragging = true;
      const t = (el.value / 1000) * P.duration();
      setRange(el, el.value / 1000);
      $('#t-cur').textContent = $('#np-cur').textContent = u.fmtTime(t);
    });
    el.addEventListener('change', () => {
      P.seek((el.value / 1000) * P.duration());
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
  bar.vol.addEventListener('input', () => P.setVolume(bar.vol.value / 100));

  let painted = null; // a música desenhada na barra
  function paintTrack(t) {
    painted = t;
    const has = !!t;
    const art = t ? cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover }) : cover(null);
    $('#bar-art').outerHTML = art.replace('class="cover', 'id="bar-art" class="cover');
    $('#bar-title').textContent = t ? t.title : 'Nada tocando';
    $('#bar-sub').innerHTML = t ? artistLinks(t, 0) : 'Escolha uma música';
    $('#bar-like').hidden = !has;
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
    const label = playing ? 'Pausar' : 'Tocar';
    for (const b of els('b-play', 'np-play', 'b-play-m', 'fx-play')) {
      b.innerHTML = icon(playing ? 'pause' : 'play');
      b.setAttribute('aria-label', label);
    }
    $('#bar').classList.toggle('loading', P.loading);
    for (const e of $$('.tr.on .eq')) e.classList.toggle('paused', !playing);
    if (playing) startLoop();
    else paintTime();
  }
  function paintMode() {
    const labels = { off: 'Repetir: desligado', all: 'Repetir: tudo', one: 'Repetir: esta música' };
    for (const b of els('b-shuffle', 'np-shuffle', 'fx-shuffle')) b.setAttribute('aria-pressed', String(P.shuffle));
    for (const b of els('b-repeat', 'np-repeat', 'fx-repeat')) {
      b.classList.toggle('on', P.repeat !== 'off');
      b.setAttribute('aria-label', labels[P.repeat]);
      b.title = labels[P.repeat] + ' (R)';
      b.innerHTML = icon(P.repeat === 'one' ? 'repeat1' : 'repeat');
    }
  }
  function paintVolume() {
    const v = P.muted ? 0 : P.volume;
    bar.vol.value = Math.round(v * 100);
    setRange(bar.vol, v);
    bar.vol.setAttribute('aria-valuetext', Math.round(v * 100) + '%');
    for (const b of els('b-mute', 'fx-mute')) {
      b.innerHTML = icon(v === 0 ? 'mute' : v < 0.5 ? 'vol1' : 'vol');
      b.setAttribute('aria-label', P.muted ? 'Ativar som' : 'Silenciar');
    }
  }

  /* ---------- fila lateral ---------- */
  function queueItem(id, act, i, on) {
    const t = L.tracks.get(id);
    if (!t) return '';
    return `<div class="qi${on ? ' on' : ''}">${cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover })}<div class="tt"><button class="tn c-link stretch" ${act ? `data-act="${act}" data-i="${i}"` : 'data-act="open-np"'}>${esc(t.title)}</button><div class="ta">${esc(L.artistName(t))}</div></div>${
      act === 'q-play' ? `<button class="ib x" data-act="q-remove" data-i="${i}" aria-label="Tirar ${esc(t.title)} da fila">${icon('x')}</button>` : ''
    }</div>`;
  }
  function queueHTML() {
    const up = P.upcoming(60);
    let h = '';
    if (P.current) h += `<div class="q-sec"><span>Tocando agora</span></div>${queueItem(P.current, null, 0, true)}`;
    if (up.queue.length) h += `<div class="q-sec"><span>A seguir na fila</span><button data-act="q-clear">Limpar fila</button></div>${up.queue.map((id, i) => queueItem(id, 'q-play', i)).join('')}`;
    if (up.next.length) h += `<div class="q-sec"><span>A seguir de ${esc(up.src ? up.src.name || SRC_NAMES[up.src.type] : 'Músicas')}</span></div>${up.next.map((id, k) => queueItem(id, 'q-next', k)).join('')}`;
    if (!h) h = `<div class="empty">${icon('queue')}<h2>A fila está vazia</h2><p>Toque um álbum ou adicione músicas à fila pelo menu ⋯ de cada uma.</p></div>`;
    return h;
  }
  function paintQueue() {
    if (!$('#queue').hidden) $('#queue-b').innerHTML = queueHTML();
    if (!$('#np').hidden && UI.npTab === 'queue') $('#np-panel').innerHTML = queueHTML();
  }
  function toggleQueue(force) {
    const q = $('#queue');
    const open = force === undefined ? q.hidden : force;
    const inside = q.contains(document.activeElement);
    q.hidden = !open;
    $('#b-queue').setAttribute('aria-pressed', String(open));
    if (open) {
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
  UI.npTab = 'lyrics';
  let lyr = null;
  let lyrLine = -1;
  function openNp(tab) {
    if (fluxoOn()) return;
    const np = $('#np');
    if (tab) UI.npTab = tab;
    np.hidden = false;
    $('#app').inert = true; // o resto do app fica fora do alcance do Tab enquanto a tela cheia está aberta
    UI.npOpener = document.activeElement;
    paintNp();
    np.querySelector('[data-act="close-np"]').focus();
    startLoop();
  }
  function closeNp() {
    $('#np').hidden = true;
    $('#app').inert = fluxoOn();
    if (UI.npOpener && UI.npOpener.isConnected) UI.npOpener.focus({ preventScroll: true });
  }
  // De onde vem a música: "Tocando de Álbum · Faróis", "Tocando de Curtidas", "Tocando da fila".
  function fromHTML() {
    const src = P.fromQueue ? { type: 'queue' } : P.ctx && P.ctx.src;
    if (!src || !P.current) return '';
    if (src.type === 'queue') return 'Tocando da <b>fila</b>';
    const kind = SRC_NAMES[src.type];
    const name = src.name && src.name !== kind ? String(src.name) : '';
    if (!kind) return name ? `Tocando de <b>${esc(name)}</b>` : '';
    return name ? `Tocando de ${esc(kind)} · <b>${esc(name)}</b>` : `Tocando de <b>${esc(kind)}</b>`;
  }
  async function paintNp() {
    const np = $('#np');
    if (np.hidden) return;
    const t = L.tracks.get(P.current);
    np.style.setProperty('--tint', t ? tintOf(L.coverOf(t), t.album) : 'var(--accent)');
    $('#np-art').outerHTML = (t ? cover(L.coverOf(t), { full: true, hue: u.hueOf(t.album), alt: t.album ? `Capa de ${t.album}` : '', fb: t.cover }) : cover(null)).replace('class="cover', 'id="np-art" class="cover');
    $('#np-title').textContent = t ? t.title : 'Nada tocando';
    $('#np-artist').innerHTML = t ? artistLinks(t, 0) : '';
    $('#np-q').textContent = t ? L.quality(t) : '';
    $('#np-q').hidden = !(t && L.quality(t));
    $('#np-from').innerHTML = fromHTML();
    for (const b of $$('#np .seg button')) b.setAttribute('aria-selected', String(b.dataset.tab === UI.npTab));
    const panel = $('#np-panel');
    panel.setAttribute('aria-labelledby', 'tab-' + UI.npTab);
    if (UI.npTab === 'queue') panel.innerHTML = queueHTML();
    else if (UI.npTab === 'info') panel.innerHTML = t ? infoHTML(t) : '';
    else {
      const id = P.current;
      panel.innerHTML = '';
      lyr = null;
      lyrLine = -1;
      const data = t ? await L.lyricsOf(t) : null;
      if (id !== P.current || UI.npTab !== 'lyrics') return;
      if (data && data.synced) {
        lyr = data.synced;
        panel.innerHTML = `<div class="lyrics">${lyr.map((l, i) => `<p data-act="lyric" data-i="${i}">${esc(l.s) || '♪'}</p>`).join('')}</div>`;
        syncLyrics(true);
      } else if (data && data.text) panel.innerHTML = `<div class="lyrics plain"><p>${esc(data.text.trim())}</p></div>`;
      else panel.innerHTML = `<div class="empty">${icon('mic')}<h2>Sem letra</h2><p>Letras embutidas no arquivo (USLT, LYRICS) ou um .lrc com o mesmo nome da música, na mesma pasta, aparecem aqui.</p></div>`;
    }
  }
  function infoHTML(t) {
    const rows = [
      ['Álbum', t.album || '—'],
      ['Ano', t.year || '—'],
      ['Gênero', t.genre || '—'],
      ['Formato', L.quality(t) || '—'],
      ['Tocada', u.plural(t.plays || 0, 'vez', 'vezes')],
      ['Arquivo', t.path],
    ];
    return `<div class="info"><dl>${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl><p style="margin-top:16px"><button class="btn sm" data-act="details-current">Mais detalhes</button></p></div>`;
  }
  UI.seekLyric = (i) => {
    if (lyr && lyr[i]) {
      P.seek(lyr[i].t);
      UI.lyricHold = false;
      syncLyrics(true);
    }
  };
  function syncLyrics(force) {
    if (!lyr || UI.npTab !== 'lyrics') return;
    const t = P.time() + 0.15;
    let i = -1;
    for (let k = 0; k < lyr.length && lyr[k].t <= t; k++) i = k;
    if (i === lyrLine && !force) return;
    lyrLine = i;
    const ps = $$('#np-panel .lyrics p');
    ps.forEach((p, k) => {
      p.classList.toggle('on', k === i);
      p.classList.toggle('past', k < i);
    });
    const cur = ps[i];
    const panel = $('#np-panel');
    if (cur && !UI.lyricHold) {
      const top = cur.offsetTop - panel.clientHeight * 0.35;
      panel.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }
  // Rolar a letra com a roda/dedo pausa o acompanhamento automático por alguns segundos.
  let holdT = 0;
  $('#np-panel').addEventListener('wheel', () => {
    UI.lyricHold = true;
    clearTimeout(holdT);
    holdT = setTimeout(() => (UI.lyricHold = false), 4000);
  }, { passive: true });
  $('#np-panel').addEventListener('touchmove', () => {
    UI.lyricHold = true;
    clearTimeout(holdT);
    holdT = setTimeout(() => (UI.lyricHold = false), 4000);
  }, { passive: true });

  /* ---------- barra lateral: playlists ---------- */
  function paintSidePlaylists() {
    const list = [...L.playlists.values()].sort((a, b) => b.updated - a.updated);
    $('#side-pls').innerHTML = list.length
      ? list
          .map((p) => `<a data-go="playlist" data-id="${esc(p.id)}" tabindex="0" role="link" title="${esc(p.name)}" data-menu="playlist:${esc(p.id)}"><span class="pl-art">${mosaic(L.playlistCovers(p), u.hueOf(p.name))}</span><span class="label">${esc(p.name)}</span></a>`)
          .join('')
      : `<p class="side-h label" style="font-weight:500">Crie playlists pelo botão +</p>`;
    for (const a of $$('#side-pls a')) a.classList.toggle('on', UI.route && UI.route.v === 'playlist' && UI.route.id === a.dataset.id);
  }

  /* ---------- importação ---------- */
  const GB = 1024 ** 3;
  // act: o que o botão "Parar" faz (importação, ou o envio entre aparelhos com o id do par).
  function showTask(title, sub, frac, act = 'cancel-import', id = '') {
    const t = $('#task');
    t.hidden = false;
    $('#task-title').textContent = title;
    $('#task-sub').textContent = sub || '';
    $('#task-bar').style.width = (frac == null ? 0 : u.clamp(frac, 0, 1) * 100) + '%';
    const b = t.querySelector('button');
    b.dataset.act = act;
    if (id) b.dataset.id = id;
    else delete b.dataset.id;
  }
  const hideTask = () => ($('#task').hidden = true);

  async function addFolder() {
    if (L.canLink()) {
      let root = null;
      try {
        root = await L.pickRoot();
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        console.warn('Trilha: seletor de pastas indisponível, usando o <input>', e);
      }
      if (root) {
        // A pasta já foi escolhida: se a leitura falhar, avisa em vez de abrir outro seletor (que,
        // longe do clique, o navegador nem deixa abrir).
        showTask('Lendo a pasta', `“${root.name}”`, 0);
        try {
          return afterImport(await L.scanRoot(root));
        } catch (e) {
          console.warn('Trilha: falha ao ler a pasta', e);
          hideTask();
          return toast(`Não consegui ler a pasta “${root.name}”. Tente “Ler de novo” em Ajustes.`, { ms: 6000 });
        }
      }
    }
    $('#in-folder').click();
  }
  const addFiles = () => $('#in-files').click();

  async function chooseMode(size, free, count) {
    const fits = size < free * 0.9;
    return dialog({
      title: `Adicionar ${u.plural(count, 'música', 'músicas')}`,
      body: `<p>São ${u.fmtBytes(size)} de áudio. Como a Trilha deve guardar?</p>
        <button class="choice" data-choice="copy"${fits ? '' : ' disabled'}>${icon('download')}<div><b>Guardar uma cópia no navegador</b><span>${fits ? `Fica disponível sempre, mesmo sem a pasta. Ocupa ${u.fmtBytes(size)}.` : `Não cabe: há cerca de ${u.fmtBytes(free)} livres para este site.`}</span></div></button>
        <button class="choice" data-choice="session">${icon('clock')}<div><b>Usar só nesta sessão</b><span>Não ocupa espaço. Na próxima visita, adicione a pasta de novo e tudo volta: curtidas, playlists e contagens ficam guardadas.</span></div></button>`,
      actions: [{ label: 'Cancelar', value: null }],
    });
  }
  // Devolve a importação terminada (ou null se não houve), para quem quiser tocar o que entrou.
  async function importFlow(entries) {
    const { audio } = L.classify(entries);
    if (!audio.length) {
      toast('Nenhum arquivo de áudio encontrado (MP3, FLAC, M4A, OGG, Opus ou WAV).', { ms: 5000 });
      return null;
    }
    let mode = 'copy';
    if (!V.store.persistent) mode = 'session';
    else {
      const size = audio.reduce((s, e) => s + (e.file ? e.file.size : 0), 0);
      const est = await V.store.estimate();
      const free = est && est.quota ? est.quota - (est.usage || 0) : Infinity;
      if (size > 2 * GB || size > free * 0.9) mode = await chooseMode(size, free, audio.length);
      if (!mode) return null;
    }
    showTask('Adicionando músicas', `0 de ${audio.length}`, 0);
    const job = await L.importEntries(entries, { mode });
    afterImport(job);
    return job;
  }
  function afterImport(job) {
    hideTask();
    if (!job || !job.total) return toast('Nenhum arquivo de áudio encontrado nessa pasta.', { ms: 5000 });
    const parts = [];
    if (job.added) parts.push(u.plural(job.added, 'música adicionada', 'músicas adicionadas'));
    if (job.updated) parts.push(u.plural(job.updated, 'já estava', 'já estavam') + ' na biblioteca');
    if (job.removed) parts.push(u.plural(job.removed, 'sumiu da pasta', 'sumiram da pasta'));
    if (job.failed) parts.push(u.plural(job.failed, 'com erro', 'com erro'));
    if (job.cancel) parts.unshift('Importação interrompida');
    toast(parts.join(' · ') || 'Pronto', { ms: 5000 });
    if (job.quota) toast('O armazenamento do navegador encheu: as músicas restantes ficaram só nesta sessão.', { ms: 8000 });
    if (job.mode === 'session' && !V.store.persistent) toast('Este navegador não deixa guardar dados aqui: a biblioteca dura até fechar a página.', { ms: 8000 });
  }
  V.on('import', (job) => {
    if (job.finished || !job.total) return;
    showTask(job.mode === 'link' ? 'Lendo a pasta' : 'Adicionando músicas', `${u.num(job.done)} de ${u.num(job.total)}`, job.done / job.total);
  });
  for (const id of ['in-folder', 'in-files']) {
    $('#' + id).addEventListener('change', (e) => {
      const files = [...e.target.files];
      e.target.value = '';
      if (files.length) importFlow(L.fromFileList(files));
    });
  }

  /* ---------- erros de reprodução ---------- */
  V.on('play-error', ({ track: t, code }) => {
    if (!t) return;
    if (code === 'permission') {
      const root = L.roots.get(t.rootId);
      return toast(`Permita o acesso à pasta${root ? ` “${root.name}”` : ''} para tocar.`, {
        action: 'Permitir',
        run: async () => {
          const p = await L.rootPermission(t.rootId, true);
          if (p === 'granted') {
            P.retry();
            V.emit('permission');
          }
        },
      });
    }
    if (code === 'session') return toast(`“${t.title}” foi adicionada só para aquela sessão. Adicione a pasta de novo para ouvir.`, { action: 'Adicionar pasta', run: addFolder, ms: 7000 });
    if (code === 'codec') return toast(`Este navegador não toca ${t.codec || 'este formato'}. ${t.codec === 'ALAC' ? 'No Safari funciona; ou converta para FLAC.' : ''}`.trim(), { ms: 6000 });
    if (code === 'missing') return toast(`Não encontrei o arquivo de “${t.title}”. Ele pode ter sido movido ou apagado.`, { ms: 6000 });
    toast(`Não deu para tocar “${t.title}”.`);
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
    if (!raf && !fluxoOn()) paintTime();
  });
  V.on('like', (id) => {
    if (id === P.current) paintLike();
    if (UI.route && UI.route.v === 'curtidas') return refreshSoon();
    for (const l of UI.lists) if (l.rows.size) l.refresh();
  });
  V.on('playlists', () => {
    paintSidePlaylists();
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

  Object.assign(UI, {
    cover, mosaic, card, albumCard, artistCard, playlistCard, tile, shelf, artistLinks, artistId, eq, resolve, playCtx, SRC_NAMES,
    mountList, updateRows, go, step, render, refresh, refreshSoon, menu, closeMenu, trackMenu, ctxMenu, playlistSub, addTo, newPlaylist,
    renamePlaylist, deletePlaylist, removeTracksAsk, like, dialog, closeDialogs, confirmDlg, promptDlg, details, toast, applyAccent, tintOf,
    paintTrack, paintState, paintMode, paintVolume, paintTime, startLoop, paintQueue, paintSidePlaylists, toggleQueue, openNp, closeNp, paintNp, fromHTML,
    addFolder, addFiles, importFlow, showTask, hideTask, likedIds, artistTracks,
  });
  V.ui = UI;
})();
