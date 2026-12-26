/* Trilha · rio.js
 * O "rio" do Fluxo: o que ouvir, embaixo do palco, sem sair dali. Tem dois estados:
 *   - baixo: uma fileira de cartões que correm para o lado. Tocar num cartão toca;
 *   - aberto (F.open): o rio sobe, o palco vira uma faixa com a capa pequena e os controles, e os cartões
 *     viram uma lista que rola para baixo. Aqui dá para escolher com calma: tocar num álbum, artista ou
 *     playlist abre as músicas dele (F.into), e o ▶ ao lado toca tudo.
 * O botão › de um cartão, o nome do artista ou do álbum no palco e a busca no celular já sobem o rio.
 * As listas são preguiçosas: cada cartão só é montado quando a rolagem chega perto dele.
 */
(() => {
  const V = window.V;
  const F = V.fluxo;
  if (typeof document === 'undefined' || !document.getElementById('fx')) return;
  const { u } = V;
  const { $, esc, icon } = u;
  const L = V.lib;
  const P = V.player;
  const UI = V.ui;
  const fx = $('#fx');
  const river = $('#fx-river');
  const chips = $('#fx-chips');
  const cards = $('#fx-cards');
  const into = $('#fx-into');
  const tools = $('#fx-tools');
  const find = $('#fx-find');
  const q = $('#fx-q');
  const riseBtn = $('#fx-rise');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  // Tela baixa (as mesmas medidas do app.css): do rio só cabem as abas, e abrir uma delas já o sobe.
  const low = matchMedia('(max-height: 560px) and (orientation: landscape), (max-width: 759px) and (max-height: 829px), (min-width: 760px) and (max-height: 919px)');
  const TABS = ['next', 'mix', 'recent', 'albums', 'artists', 'playlists', 'liked', 'search'];
  const CHUNK = 40;

  F.tab = null;
  F.open = false;
  F.into = null; // { ctx, from, tab, at, rose }: o álbum, artista ou playlist aberto no rio

  /* ---------- os cartões ---------- */
  // Um cartão: { art, title, sub, label, run } e, conforme o que é, ctx (álbum, artista, playlist...: abre
  // no rio), tid (uma música), n (o lugar dela em "A seguir": ver ordem.js), own (posta na fila à mão) e on (é o que toca).
  let shown = [];
  let cardTab = 0; // o cartão que recebe o Tab (os outros vão pelas setas)
  const trackItem = (id, run, o = {}) => {
    const t = L.tracks.get(id);
    if (!t) return null;
    const by = L.artistName(t);
    return { art: UI.cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover }), title: t.title, sub: by, tid: id, on: id === P.current, off: !L.available(t), label: `Tocar ${t.title}${by ? `, ${by}` : ''}`, run, ...o };
  };
  const group = (ctx, what, o) => ({ ctx, label: `Tocar ${what}`, open: `Abrir ${what}`, run: () => UI.playCtx(ctx), ...o });
  const albumItem = (a) =>
    a &&
    group('album:' + a.id, `o álbum ${a.title}${a.artist ? `, ${a.artist}` : ''}`, {
      art: UI.cover(a.cover, { hue: u.hueOf(a.title), fb: a.cover0 }),
      title: a.title,
      sub: [a.artist, a.year || ''].filter(Boolean).join(' · '),
      on: !!P.current && L.albumOf.get(P.current) === a.id,
    });
  const artistItem = (r) =>
    r && group('artist:' + r.id, r.name, { art: UI.cover(r.cover, { cls: 'round', hue: u.hueOf(r.name), fb: r.cover0 }), title: r.name, sub: 'Artista', round: true });
  const playlistItem = (p) =>
    p && group('playlist:' + p.id, `a playlist ${p.name}`, { art: UI.mosaic(L.playlistCovers(p), u.hueOf(p.name)), title: p.name, sub: u.plural(L.playlistTracks(p).length, 'música', 'músicas') });
  const tile = (name, cls = '') => `<span class="fx-tile${cls}">${icon(name)}</span>`;
  const likedItem = () => group('liked', 'as Curtidas', { art: tile('heartf'), title: 'Curtidas', sub: u.plural(UI.likedIds().length, 'música', 'músicas') });
  const mixItem = () => group('mix', 'o Mix do dia', { art: tile('spark', ' mix'), title: 'Mix do dia', sub: 'Muda todo dia' });
  const plainItem = (ctx, name, kind) => group(ctx, name, { art: UI.cover(null, { hue: u.hueOf(name) }), title: name, sub: kind });
  const newItem = () => ({ art: tile('plus', ' new'), title: 'Nova playlist', sub: 'Junte músicas do seu jeito', label: 'Nova playlist', run: () => UI.newPlaylist() });
  function srcItem(s) {
    switch (s.type) {
      case 'album': return albumItem(L.album(s.id));
      case 'artist': return artistItem(L.artists.get(s.id));
      case 'playlist': return playlistItem(L.playlists.get(s.id));
      case 'liked': return likedItem();
      case 'mix': return mixItem();
      case 'genre': {
        const x = L.genres.get(s.id);
        return x && plainItem('genre:' + s.id, x.name, 'Gênero');
      }
      case 'decade': {
        const x = L.decades.get(+s.id);
        return x && plainItem('decade:' + s.id, x.name, 'Década');
      }
    }
    return null;
  }

  /* ---------- as listas ---------- */
  // Uma lista: n itens e item(k), que monta o k-ésimo quando ele vai aparecer.
  const of = (arr, item, empty) => ({ n: arr.length, item: (k) => item(arr[k], k), empty });
  function listFor(tab) {
    switch (tab) {
      case 'next': {
        const up = P.upcoming(Infinity);
        const nq = up.queue.length;
        return {
          n: nq + up.next.length,
          item: (k) => trackItem(k < nq ? up.queue[k] : up.next[k - nq], () => P.playAhead(k), { n: k, own: k < nq }),
          empty: P.current ? 'Nada depois desta música. Escolha algo em Mix do dia, Recentes ou Álbuns.' : 'Nada tocando. Escolha algo em Mix do dia, Recentes ou Álbuns.',
          tools: nq + up.next.length ? `<button class="btn sm" data-act="q-save">${icon('plus')}Salvar como playlist</button>${nq ? `<button class="btn sm" data-act="q-clear">${icon('x')}Limpar a fila</button>` : ''}` : '',
        };
      }
      case 'mix':
        return of(L.dailyMix(), (id, k) => trackItem(id, () => UI.playCtx('mix', { index: k })), 'Nenhuma música disponível para o mix de hoje.');
      case 'recent':
        return of(L.recentSources(24).map(srcItem).filter(Boolean), (it) => it, 'O que você ouvir aparece aqui.');
      case 'albums':
        return of([...L.albums.values()].filter((a) => !a.loose).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || (b.added || 0) - (a.added || 0) || u.cmp(a.title, b.title)), albumItem, 'Nenhum álbum ainda.');
      case 'artists':
        return of([...L.artists.values()].sort((a, b) => (b.plays || 0) - (a.plays || 0) || b.tracks.length - a.tracks.length || u.cmp(a.name, b.name)), artistItem, 'Nenhum artista ainda.');
      case 'playlists':
        return of([null, ...[...L.playlists.values()].sort((a, b) => b.updated - a.updated)], (p) => (p ? playlistItem(p) : newItem()), '');
      case 'liked':
        return of(UI.likedIds(), (id, k) => trackItem(id, () => UI.playCtx('liked', { index: k })), 'Curta músicas com o coração para elas aparecerem aqui.');
    }
    return { n: 0, empty: '' };
  }
  // Busca: o melhor resultado (artista, álbum ou playlist) primeiro, depois as músicas, as playlists, os artistas e os álbuns.
  function found() {
    const text = q.value.trim();
    const r = text && L.search(text);
    if (!r) return { n: 0, empty: 'Digite o nome de uma música, de um artista, de um álbum ou de uma playlist.' };
    const src = { type: 'search', id: text, name: `“${text}”` };
    const top = r.top && r.top.type !== 'track' ? r.top : null;
    const other = (id) => !top || top.item.id !== id;
    const songs = r.tracks.slice(0, F.open ? 200 : 12);
    const ids = r.tracks.slice(0, 200);
    const list = [
      ...(top ? [() => ({ artist: artistItem, album: albumItem, playlist: playlistItem })[top.type](top.item)] : []),
      ...songs.map((id, k) => () => trackItem(id, () => P.playContext(ids, k, src))),
      ...r.playlists.filter(other).slice(0, 6).map((id) => () => playlistItem(L.playlists.get(id))),
      ...r.artists.filter(other).slice(0, 6).map((id) => () => artistItem(L.artists.get(id))),
      ...r.albums.filter(other).slice(0, 8).map((id) => () => albumItem(L.albums.get(id))),
    ];
    // Com muitas músicas achadas, os artistas e álbuns vêm logo depois das primeiras.
    const cut = (top ? 1 : 0) + 6;
    if (F.open && songs.length > 12) list.splice(cut, 0, ...list.splice(cut + songs.length - 6));
    return of(list, (make) => make(), `Nada encontrado para “${text}”.`);
  }
  // As músicas do que está aberto no rio.
  function inside(r) {
    const { ctx } = F.into;
    const type = r.src.type;
    const songs = { o: { playlist: type === 'playlist' ? r.src.id : null }, items: r.ids.map((id) => ({ id })), play: (k) => UI.playCtx(ctx, { index: k }) };
    return of(
      r.ids,
      (id, k) => {
        const t = L.tracks.get(id);
        const o = { list: songs, k };
        // Num álbum a capa é uma só: no lugar dela, o número da faixa.
        if (type === 'album') Object.assign(o, { art: `<span class="fx-num">${t && t.track ? t.track : k + 1}</span>`, sub: t && `${L.artistName(t)} · ${u.fmtTime(t.duration)}` });
        if (type === 'artist') o.sub = t && (t.album || '');
        return trackItem(id, () => songs.play(k), o);
      },
      type === 'playlist' ? 'Esta playlist está vazia.' : 'Nenhuma música aqui.'
    );
  }
  function headHTML(r) {
    const { type, id, name } = r.src;
    const src = srcItem({ type, id }) || {};
    const secs = r.ids.reduce((s, x) => s + ((L.tracks.get(x) || {}).duration || 0), 0);
    const al = type === 'album' && L.album(id);
    const sub = [al && al.artist, u.plural(r.ids.length, 'música', 'músicas'), secs && u.fmtLong(secs)].filter(Boolean).join(' · ');
    const b = (act, ic, label) => `<button class="ib" data-rio="${act}" aria-label="${label}" title="${label}">${icon(ic)}</button>`;
    return `${b('back', 'left', 'Voltar')}<span class="fx-in-art${src.round ? ' round' : ''}">${src.art || ''}</span><div class="fx-ct"><b>${esc(name)}</b><span>${esc(sub)}</span></div><div class="fx-in-acts">${r.ids.length ? UI.playBtn('play', F.into.ctx, name, 'data-rio="play"') : ''}${r.ids.length > 1 ? `<button class="ib mode" data-act="shuffle-toggle" aria-label="Aleatório" aria-pressed="${P.shuffle}" title="Aleatório (S)">${icon('shuffle')}</button>` : ''}${type === 'playlist' ? b('add', 'plus', 'Adicionar músicas') : ''}${b('more', 'more', 'Mais opções')}</div>`;
  }

  /* ---------- desenhar ---------- */
  let view = null; // a lista na tela
  let nextK = 0; // o próximo item a montar
  let key = null; // o que está desenhado (aba, ou o que está aberto)
  function cellHTML(it, i) {
    const opens = F.open && it.ctx; // com o rio aberto, tocar no álbum abre, e o ▶ ao lado toca
    const b = (act, ic, label) => `<button type="button" class="ib fx-side" data-side="${act}" tabindex="${i === cardTab ? 0 : -1}" aria-label="${esc(label)}"${act === 'menu' ? ' aria-haspopup="menu"' : ''}>${icon(ic)}</button>`;
    const side = it.ctx ? (opens ? UI.playBtn('ib fx-side', it.ctx, it.label.slice(6), `type="button" data-side="play" tabindex="${i === cardTab ? 0 : -1}"`) : b('open', 'right', `Ver as músicas de ${it.title}`)) : it.own ? b('drop', 'x', `Tirar ${it.title} da fila`) : it.tid ? b('menu', 'more', `Mais opções de ${it.title}`) : '';
    const placed = it.n !== undefined;
    return `<div class="fx-cell${side ? ' has' : ''}"${placed ? ` data-n="${it.n}"${UI.FINE ? ' title="Arraste para mudar a ordem"' : ''}` : ''}><button type="button" class="fx-card${it.on ? ' on' : ''}${it.round ? ' round' : ''}${it.off ? ' off' : ''}" data-i="${i}" tabindex="${i === cardTab ? 0 : -1}"${it.ctx ? ` data-menu="${esc(it.ctx)}"` : ''}${it.tid ? ` data-tid="${esc(it.tid)}"` : ''} aria-label="${esc(opens ? it.open : it.label)}"${it.on && it.tid ? ' aria-current="true"' : ''}>${it.art}<span class="fx-ct"><b>${esc(it.title)}</b><span>${it.own ? '<em class="fx-tag">Na fila</em> · ' : ''}${esc(it.sub || '')}</span></span></button>${side}${placed ? `<span class="grip" aria-hidden="true">${icon('grip')}</span>` : ''}</div>`;
  }
  function chunk(upTo) {
    let h = '';
    for (; nextK < view.n && nextK < upTo; nextK++) {
      const it = view.item(nextK);
      if (it) h += cellHTML(it, shown.push(it) - 1);
    }
    return h;
  }
  // Perto do fim do que já foi montado, monta mais.
  function grow() {
    if (!view || nextK >= view.n) return;
    const left = F.open ? cards.scrollHeight - cards.scrollTop - cards.clientHeight : cards.scrollWidth - cards.scrollLeft - cards.clientWidth;
    if (left < (F.open ? cards.clientHeight : cards.clientWidth)) cards.insertAdjacentHTML('beforeend', chunk(nextK + CHUNK));
  }
  const ahead = () => F.on && F.tab === 'next' && !F.into;
  function render() {
    if (!F.on || (ahead() && V.ordem.busy())) return; // com uma música levantada, ordem.js redesenha quando ela pousar
    const none = !L.tracks.size;
    let r = F.into && UI.resolve(F.into.ctx);
    if (F.into && !r) return closeInto(); // a playlist foi excluída, o álbum saiu da biblioteca
    if (none && F.open) return rise(false);
    river.classList.toggle('none', none);
    chips.hidden = none || !!F.into;
    riseBtn.hidden = none || !!F.into;
    into.hidden = !F.into;
    if (none) {
      find.hidden = true;
      tools.innerHTML = '';
      shown = [];
      view = key = null;
      cards.innerHTML = `<div class="fx-start"><button class="btn primary sm" data-act="add-folder">${icon('folder')}Adicionar pasta</button><button class="btn sm" data-act="add-files">${icon('file')}Escolher arquivos</button></div>`;
      return;
    }
    const act = document.activeElement;
    const was = act && cards.contains(act) ? act.closest('.fx-cell').firstElementChild.dataset.i : null;
    const side = was != null && act.dataset.side;
    const head = into.contains(act) ? [...into.querySelectorAll('button')].indexOf(act) : -1;
    if (F.into) into.innerHTML = headHTML(r);
    find.hidden = !!F.into || F.tab !== 'search';
    view = F.into ? inside(r) : F.tab === 'search' ? found() : listFor(F.tab);
    const now = (F.into ? F.into.ctx : F.tab) + (F.open ? '+' : '');
    const same = now === key;
    const at = same ? [cards.scrollLeft, cards.scrollTop] : [0, 0];
    const want = same ? Math.max(CHUNK, shown.length) : CHUNK;
    if (!same) cardTab = 0;
    key = now;
    shown = [];
    nextK = 0;
    cards.innerHTML = chunk(want) || `<p class="fx-empty">${esc(view.empty)}</p>`;
    tools.innerHTML = (F.open && !F.into && view.tools) || '';
    if (cardTab >= shown.length) setTab(Math.max(0, shown.length - 1));
    [cards.scrollLeft, cards.scrollTop] = at;
    grow();
    // Quem estava com o foco num cartão, ou no topo do que está aberto, continua nele.
    if (was != null && shown.length) {
      const i = Math.min(+was, shown.length - 1);
      focusCard(i, true);
      const s = side && cell(i).querySelector('.fx-side');
      if (s) s.focus({ preventScroll: true });
    } else if (head >= 0 && F.into) (into.querySelectorAll('button')[head] || into.firstElementChild).focus({ preventScroll: true });
  }
  // Trocou a música: nas listas que não mudam com isso, só passa a marca para o cartão certo.
  function mark() {
    if (F.tab === 'next' && !F.into) return render();
    const al = P.current && L.albumOf.get(P.current);
    cards.querySelectorAll('.fx-card').forEach((b, i) => {
      const it = shown[i];
      const on = !!P.current && (it.tid ? it.tid === P.current : !!al && it.ctx === 'album:' + al);
      b.classList.toggle('on', on);
      if (on && it.tid) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    if (F.tab === 'recent' && !F.into) renderLater();
  }
  const markSoon = u.debounce(mark, 80);
  const renderSoon = u.debounce(render, 80);
  const renderLater = u.debounce(render, 400);
  const cell = (i) => {
    const b = cards.querySelector(`.fx-card[data-i="${i}"]`);
    return b && b.parentElement;
  };
  function setTab(i) {
    const old = cell(cardTab);
    if (old) for (const b of old.children) b.tabIndex = -1;
    cardTab = i;
    const now = cell(i);
    if (now) for (const b of now.children) b.tabIndex = 0;
  }
  // Traz um item para a parte visível da lista que rola, sem mexer no resto: scrollIntoView também rolaria o
  // Fluxo inteiro, que esconde o que passa da borda.
  function reveal(box, el, smooth) {
    const b = box.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const css = getComputedStyle(box);
    const gap = (side) => parseFloat(css['scrollPadding' + side]) || 0;
    const move = (from, to, a, z) => (a < from ? a - from : z > to ? Math.min(z - to, a - from) : 0);
    const left = move(b.left + gap('Left'), b.right - gap('Right'), r.left, r.right);
    const top = move(b.top + gap('Top'), b.bottom - gap('Bottom'), r.top, r.bottom);
    if (left || top) box.scrollBy({ left, top, behavior: smooth && !still.matches ? 'smooth' : 'auto' });
  }
  function focusCard(i, stay) {
    if (i >= shown.length && nextK < view.n) cards.insertAdjacentHTML('beforeend', chunk(nextK + CHUNK));
    const c = cell(i);
    if (!c) return;
    setTab(i);
    c.firstElementChild.focus({ preventScroll: true });
    if (!stay) reveal(cards, c, true);
  }

  /* ---------- abas ---------- */
  function chip(name, focus) {
    if (!TABS.includes(name)) name = 'next';
    if (F.whole) F.setWhole(false);
    F.into = null;
    F.tab = name;
    for (const b of chips.querySelectorAll('[role="tab"]')) {
      const on = b.dataset.chip === name;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    const sel = $('#fx-chip-' + name);
    $('#fx-panel').setAttribute('aria-labelledby', sel.id);
    fx.classList.toggle('searching', name === 'search');
    // No celular, a busca já sobe o rio: o teclado cobriria os resultados.
    if (name === 'search' && focus && (UI.mobile.matches || low.matches) && !F.open) rise(true);
    else render();
    if (focus) (name === 'search' ? q : sel).focus({ preventScroll: true });
    if (chips.scrollWidth > chips.clientWidth) reveal(chips, sel);
  }
  // Primeira aba: o que vem a seguir, se houver; senão o que tocou por último; senão o mix do dia.
  const firstTab = () => {
    const up = P.upcoming(1);
    return up.queue.length || up.next.length ? 'next' : L.history.length ? 'recent' : 'mix';
  };

  /* ---------- o rio sobe e desce ---------- */
  let off = null; // Voltar do Android
  function rise(on, change) {
    on = !!on;
    if (on === F.open) {
      if (change) change();
      return render();
    }
    if (on && F.whole) F.setWhole(false);
    F.flip(() => {
      F.open = on;
      if (!on) F.into = null;
      if (change) change();
      fx.classList.toggle('open', on);
      F.paintLyr();
      render();
    });
    riseBtn.setAttribute('aria-expanded', String(on));
    riseBtn.setAttribute('aria-label', on ? 'Recolher a lista' : 'Abrir a lista');
    riseBtn.title = on ? 'Recolher a lista (Esc)' : 'Abrir a lista';
    if (!on && off) off = void off();
    watchBack();
    F.stir();
  }
  // Cada Voltar fecha uma camada: o álbum aberto, depois o rio.
  function watchBack() {
    if (F.open && !off)
      off = UI.onBack(() => {
        off = null;
        back();
        watchBack();
      });
  }
  // Abre no rio as músicas de um álbum, artista, playlist... from: o cartão de onde veio.
  function openInto(ctx, from = -1, focus = false) {
    if (!UI.resolve(ctx)) return;
    const was = F.into;
    const next = was ? { ...was, ctx } : { ctx, from, rose: !F.open, n: shown.length, at: [cards.scrollLeft, cards.scrollTop] };
    rise(true, () => (F.into = next));
    if (focus) (shown.length ? focusCard(0) : into.firstElementChild.focus({ preventScroll: true }));
  }
  function closeInto() {
    const was = F.into;
    F.into = null;
    const focus = river.contains(document.activeElement);
    if (was.rose) rise(false);
    else render();
    // De volta ao mesmo ponto da lista de antes.
    while (view && nextK < view.n && shown.length < was.n) cards.insertAdjacentHTML('beforeend', chunk(nextK + CHUNK));
    [cards.scrollLeft, cards.scrollTop] = was.at;
    if (was.from >= 0 && was.from < shown.length) focus ? focusCard(was.from, true) : setTab(was.from);
    else if (focus) $('#fx-chip-' + F.tab).focus({ preventScroll: true });
  }
  function back() {
    if (F.into) return closeInto(), true;
    if (F.open) {
      const focus = river.contains(document.activeElement);
      rise(false);
      if (focus) $('#fx-chip-' + F.tab).focus({ preventScroll: true });
      return true;
    }
    return false;
  }

  /* ---------- cliques ---------- */
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('[role="tab"]');
    if (!b) return;
    chip(b.dataset.chip, b.dataset.chip === 'search');
    if (low.matches) rise(true);
  });
  riseBtn.addEventListener('click', () => rise(!F.open));
  // Com o rio aberto, a faixa de cima (a capa e o título) é o caminho de volta para o palco.
  $('#fx-stage').addEventListener('click', (e) => F.open && !e.target.closest('a') && rise(false));
  const songMenu = (anchor, it) => (it.n === undefined ? UI.trackMenu(anchor, it.tid, it.list, it.k) : UI.aheadMenu(anchor, it.n));
  V.ordem.bind(cards, { on: ahead, paint: render, focus: (n) => (shown.length ? focusCard(Math.min(n, view.n - 1)) : $('#fx-chip-next').focus({ preventScroll: true })) });
  cards.addEventListener('click', (e) => {
    const c = e.target.closest('.fx-cell');
    if (!c || e.target.closest('.grip')) return;
    const i = +c.firstElementChild.dataset.i;
    const it = shown[i];
    if (!it) return;
    UI.touched = true;
    setTab(i);
    const side = e.target.closest('.fx-side');
    const act = side ? side.dataset.side : F.open && it.ctx ? 'open' : 'run';
    const key = e.detail === 0; // veio do teclado: o foco vai junto
    if (act === 'open' && UI.settings.visual === 'encarte' && F.encarte?.pick(it.ctx)) return;
    if (act === 'open') openInto(it.ctx, i, key);
    else if (act === 'menu') songMenu(side, it);
    else if (act === 'drop') V.ordem.remove(it.n);
    else if (act === 'play' && UI.ctxOn(it.ctx)) P.toggle();
    else it.run();
  });
  into.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rio]');
    if (!b || !F.into) return;
    const { ctx } = F.into;
    switch (b.dataset.rio) {
      case 'back': return closeInto();
      case 'play': return UI.ctxOn(ctx) ? P.toggle() : UI.playCtx(ctx);
      case 'more': return UI.ctxMenu(b, ctx);
      case 'add': return void V.montar.open(ctx.slice(9));
    }
  });
  cards.addEventListener('focusin', (e) => {
    const c = e.target.closest('.fx-cell');
    if (c && +c.firstElementChild.dataset.i !== cardTab) setTab(+c.firstElementChild.dataset.i);
  });
  // O nome do artista ou do álbum no palco, e o "Tocando de", abrem no próprio rio.
  for (const el of [$('#fx-sub'), $('#fx-from')])
    el.addEventListener('click', (e) => {
      const a = e.target.closest('[data-go], [data-ctx]');
      const ctx = a && (a.dataset.ctx || { artista: 'artist:', album: 'album:' }[a.dataset.go] + a.dataset.id);
      if (!ctx || !UI.resolve(ctx)) return;
      e.preventDefault();
      e.stopPropagation();
      openInto(ctx, -1, e.detail === 0);
    });
  // Menu da música (botão direito, toque longo ou tecla de menu). Álbuns, artistas e playlists têm
  // data-menu, que o app.js já trata.
  cards.addEventListener('contextmenu', (e) => {
    const b = e.target.closest('.fx-card[data-tid]');
    if (!b) return;
    e.preventDefault();
    const r = b.getBoundingClientRect();
    const within = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    songMenu(within ? { x: e.clientX, y: e.clientY } : b, shown[+b.dataset.i]);
  });
  cards.addEventListener('scroll', grow, { passive: true });
  new ResizeObserver(grow).observe(cards);
  // Fileira: a roda do mouse na vertical rola na horizontal.
  cards.addEventListener(
    'wheel',
    (e) => {
      if (F.open || Math.abs(e.deltaY) <= Math.abs(e.deltaX) || cards.scrollWidth <= cards.clientWidth) return;
      e.preventDefault();
      cards.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    },
    { passive: false }
  );
  // No toque: puxar o rio para cima abre, e para baixo (com a lista no começo) recolhe.
  let pull = null;
  river.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    pull = e.touches.length === 1 && !e.target.closest('input, .grip') ? { x: t.clientX, y: t.clientY, list: cards.contains(e.target) } : null;
  }, { passive: true });
  river.addEventListener('touchmove', (e) => {
    if (!pull) return;
    const dx = e.touches[0].clientX - pull.x;
    const dy = e.touches[0].clientY - pull.y;
    if (F.open && pull.list && cards.scrollTop > 0) return void (pull = null);
    if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) return void (pull = null);
    if (F.open ? dy < 70 : dy > -40) return;
    pull = null;
    if (L.tracks.size) rise(!F.open);
  }, { passive: true });

  /* ---------- busca e teclado ---------- */
  q.addEventListener('input', u.debounce(() => F.tab === 'search' && !F.into && ((cards.scrollTop = cards.scrollLeft = 0), render()), 150));
  // No celular, com o rio baixo, o teclado cobriria o campo e os resultados.
  q.addEventListener('focus', () => (UI.mobile.matches || low.matches) && rise(true));
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && q.value) {
      e.preventDefault();
      e.stopPropagation();
      q.value = '';
      render();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (UI.mobile.matches) return q.blur(); // no celular, só recolhe o teclado: os resultados já estão à vista
      if (F.tab === 'search' && !F.into) render(); // digitado depressa, a lista ainda é a da busca de antes
      const it = shown[0];
      if (it && it.run) it.run();
    } else if (e.key === 'ArrowDown' && shown.length) {
      e.preventDefault();
      focusCard(cardTab);
    }
  });
  // Quantos cartões cabem lado a lado no rio aberto.
  function columns() {
    const c = cards.querySelectorAll('.fx-cell');
    let n = 1;
    while (n < c.length && c[n].offsetTop === c[0].offsetTop) n++;
    return n;
  }
  // Setas entre as abas e entre os cartões. ↓ das abas vai para os cartões, ↑ dos cartões volta; na fileira,
  // ↓ num álbum, artista ou playlist abre as músicas dele.
  fx.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !e.target.closest) return;
    const k = e.key;
    const tabEl = e.target.closest('#fx-chips [role="tab"]');
    if (tabEl) {
      const tabs = [...chips.querySelectorAll('[role="tab"]')];
      const i = tabs.indexOf(tabEl);
      const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1 }[k];
      if (to != null && tabs[to]) {
        e.preventDefault();
        chip(tabs[to].dataset.chip, true);
      } else if (k === 'ArrowDown' && shown.length && F.tab !== 'search') {
        e.preventDefault();
        if (low.matches) rise(true);
        focusCard(cardTab);
      }
      return;
    }
    const c = e.target.closest('.fx-cell'); // o cartão ou o botão ao lado dele
    if (!c) return;
    const i = +c.firstElementChild.dataset.i;
    const rows = F.open ? columns() : 0;
    let to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: shown.length - 1, ...(rows && { ArrowUp: i - rows, ArrowDown: i + rows }) }[k];
    // ↓ sobre a última linha, que é mais curta: vai para o último cartão dela.
    if (rows && k === 'ArrowDown' && to >= shown.length && nextK >= view.n && Math.floor(i / rows) < Math.floor((shown.length - 1) / rows)) to = shown.length - 1;
    if (to == null && !['ArrowUp', 'ArrowDown'].includes(k)) return;
    e.preventDefault(); // na ponta também: não deixa a seta virar "voltar 5 s"
    if (to >= 0 && (to < shown.length || nextK < view.n)) focusCard(to);
    else if (k === 'ArrowUp') (F.into ? into.firstElementChild : F.tab === 'search' ? q : $('#fx-chip-' + F.tab)).focus({ preventScroll: true });
    else if (k === 'ArrowDown' && !F.open && shown[i].ctx) openInto(shown[i].ctx, i, true);
  });

  /* ---------- eventos ---------- */
  V.on('track', () => F.on && markSoon());
  for (const ev of ['mode', 'queue']) V.on(ev, () => ahead() && !V.ordem.busy() && renderSoon());
  V.on('library', () => F.on && renderLater());
  V.on('art', () => F.on && renderLater());
  V.on('playlists', () => F.on && (F.into ? renderSoon() : renderLater()));
  V.on('like', () => F.on && (F.tab === 'liked' || F.tab === 'recent' || (F.into && F.into.ctx === 'liked')) && renderLater());

  // Leva a uma aba (atalhos Q, / e o da busca).
  F.chip = (name, focus) => {
    if (!F.on) return;
    if (UI.settings.visual === 'encarte' && !F.open) rise(true);
    chip(name, focus);
    if (low.matches) rise(true);
  };
  // Abre um álbum, artista, playlist... no rio.
  F.openInto = (ctx) => F.on && openInto(ctx);
  // O destino de UI.go que cabe no Fluxo: "Ir para o álbum", o nome do artista no menu. false: é uma tela da Clássica.
  F.goTo = (r) => {
    const ctx = { album: 'album:', artista: 'artist:', playlist: 'playlist:' }[r.v];
    if (!F.on || !ctx || !UI.resolve(ctx + r.id)) return false;
    openInto(ctx + r.id);
    return true;
  };
  F.rio = {
    start: () => chip(F.tab || firstTab()),
    // O Fluxo fechou: da próxima vez, o rio começa baixo.
    reset() {
      F.open = false;
      F.into = null;
      fx.classList.remove('open');
      riseBtn.setAttribute('aria-expanded', 'false');
      if (off) off = void off();
    },
    rise,
    back,
    state: () => ({ tab: F.tab, cards: shown.length, open: F.open, into: F.into && F.into.ctx }),
  };
})();
