/* Trilha · encarte.js
 * A coleção do Modo CD. Escolher uma caixa ou virar uma página não mexe no som.
 * page = -1 nas caixas, 0 no índice e 1 em diante nas letras, na ordem impressa.
 */
(() => {
  const V = window.V;
  const { u, lib: L, ui: UI, fluxo: F, player: P } = V;
  const { $, esc, icon } = u;
  const fx = $('#fx');
  const book = $('#fx-book');
  const body = $('#cd-body');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const num = n => String(n).padStart(2, '0');
  let kind = 'album';
  let items = [];
  let index = 0;
  let page = -1;
  let off = null;
  let offReturn = null;
  function clearReturn() {
    if (offReturn) offReturn = void offReturn();
  }
  let current = null; // a seleção no encarte, independente da música que toca
  let seen;
  let request = 0;
  const last = {};
  const label = a => kind === 'album' ? a.title : a.name;
  const idsOf = a => kind === 'album' ? a.tracks : L.playlistTracks(a);
  const btn = (act, ic, name, disabled = false) => `<button type="button" class="ib" data-book="${act}" title="${esc(name)}" aria-label="${esc(name)}"${disabled ? ' disabled' : ''}>${icon(ic)}</button>`;
  const cover = (a, full = false) => kind === 'album'
    ? UI.cover(a.cover, { full, hue: u.hueOf(a.title), fb: a.cover0 })
    : UI.mosaic(L.playlistCovers(a), u.hueOf(a.name));
  const focus = act => book.querySelector(`[data-book="${act}"]:not(:disabled)`)?.focus({ preventScroll: true });

  function collect(id) {
    items = kind === 'album'
      ? [...L.albums.values()].filter(a => !a.loose).sort((a,b) => u.cmp(a.title, b.title) || u.cmp(a.artist, b.artist))
      : [...L.playlists.values()].sort((a,b) => u.cmp(a.name, b.name));
    const pos = items.findIndex(a => a.id === id);
    if (pos < 0) page = -1;
    index = pos >= 0 ? pos : Math.min(index, Math.max(0, items.length - 1));
    for (const b of book.querySelectorAll('.cd-switch button')) b.setAttribute('aria-pressed', String(b.dataset.book === kind));
    draw();
  }
  function select(type, id = last[type]) {
    kind = type;
    index = 0;
    page = -1;
    collect(id);
  }
  function show(on) {
    if (on === !book.hidden) return;
    book.hidden = !on;
    fx.classList.toggle('folio', on);
    if (!on) {
      if (off) off = void off();
      request++;
      return;
    }
    const src = P.ctx?.src;
    if (P.current !== seen) {
      const pl = !P.fromQueue && src?.type === 'playlist' && L.playlists.has(src.id);
      if (pl || (![...L.albums.values()].some(a => !a.loose) && L.playlists.size)) select('playlist', pl ? src.id : undefined);
      else select('album', L.albumOf.get(P.current));
    } else collect(last[kind]);
    seen = P.current;
  }
  function reset() {
    clearReturn();
    show(false);
    items = [];
    current = null;
    seen = undefined;
    body.replaceChildren();
  }
  function watchBack() {
    if (page >= 0 && !off) off = UI.onBack(() => {
      off = null; // o Voltar remove a ação da pilha. O índice ainda precisa da sua.
      back();
    });
    if (page < 0 && off) off = void off();
  }
  function back() {
    if (offReturn) {
      F.visual('encarte');
      focus('open');
      return true;
    }
    if (book.hidden || page < 0) return false;
    turn(page > 0 ? 0 : -1);
    return true;
  }
  // O resultado de uma busca na biblioteca também leva à caixa correspondente.
  function pick(ctx) {
    if (!/^(album|playlist):/.test(ctx)) return false;
    const { type, id } = UI.resolve(ctx)?.src || {};
    if (!id || (type === 'album' && L.album(id)?.loose)) return false;
    F.rio.rise(false);
    select(type, id);
    turn(0);
    return true;
  }

  function draw(dir = 0) {
    ++request;
    watchBack();
    const a = items[index];
    book.classList.toggle('inside', page >= 0);
    if (!a) {
      current = null;
      const pl = kind === 'playlist';
      body.innerHTML = `<div class="cd-empty">${icon(pl ? 'list' : 'album')}<h2>${pl ? 'Nenhuma playlist ainda' : 'Nenhum álbum ainda'}</h2>
        <button class="btn" data-book="${pl ? 'new' : 'files'}">${pl ? 'Criar playlist' : 'Escolher arquivos'}</button>
        ${L.tracks.size ? '<button class="btn" data-book="all">Mix do dia</button>' : ''}</div>`;
      return;
    }
    last[kind] = a.id;
    const ids = idsOf(a);
    const title = label(a);
    const ctx = kind + ':' + a.id;
    const secs = ids.reduce((s, id) => s + (L.tracks.get(id)?.duration || 0), 0);
    const sub = [a.artist, a.year, u.plural(ids.length, 'faixa', 'faixas'), secs && u.fmtLong(secs)].filter(Boolean).join(' · ');
    const color = kind === 'album' ? a.cover : L.playlistCovers(a)[0];
    fx.style.setProperty('--disc-tint', F.fieldColors(L.coverColor(color), title)[0]);
    current = { a, title, sub, ids, ctx };
    if (page > ids.length) page = 0;
    if (page === -1) shelf(dir);
    else booklet(dir);
    mark();
  }

  // Só as cinco caixas mais próximas ficam montadas. As vizinhas passam ao centro sem piscar.
  function shelf(dir) {
    const { title, sub, ids } = current;
    if (!dir || !$('#cd-stack')) {
      body.innerHTML = '<div class="cd-space"><div id="cd-stack"></div></div><div id="cd-caption" aria-live="polite"></div>';
    }
    const stack = $('#cd-stack');
    const old = new Map([...stack.children].map(b => [+b.dataset.at, b]));
    for (let d = -2; d <= 2; d++) {
      const k = index + d;
      const a = items[k];
      if (!a) continue;
      let b = old.get(k);
      if (b) old.delete(k);
      else {
        b = document.createElement('button');
        b.type = 'button';
        b.className = 'cd-case';
        b.dataset.at = k;
        b.innerHTML = `<span class="cd-face" aria-hidden="true"></span><span class="cd-plastic">${cover(a, Math.abs(d) < 2)}</span>`;
        stack.append(b);
      }
      b.dataset.book = d ? 'choose' : 'open';
      b.dataset.offset = d;
      b.tabIndex = d ? -1 : 0;
      b.setAttribute('aria-label', (d ? 'Ver ' : 'Abrir encarte de ') + label(a));
    }
    for (const b of old.values()) b.remove();
    $('#cd-caption').innerHTML = `<div class="cd-name">
      ${btn('prev', 'left', 'CD anterior', !index)}
      <div><small>CD &nbsp; ${num(index + 1)} / ${num(items.length)}</small><h2 title="${esc(title)}">${esc(title)}</h2><p title="${esc(sub)}">${esc(sub)}</p></div>
      ${btn('next', 'right', 'Próximo CD', index === items.length - 1)}</div>
      <div class="cd-actions"><button class="btn" data-book="open">${icon('lines')}Abrir encarte</button>
      ${ids.length ? '<button type="button" class="btn" data-book="load"></button>' : btn('add', 'plus', 'Adicionar músicas')}</div>`;
  }

  function booklet(dir) {
    const { a, ids, title, sub, ctx } = current;
    const k = page - 1;
    const track = L.tracks.get(ids[k]);
    const name = track ? track.title : title;
    const by = track ? L.artistName(track) : sub;
    body.innerHTML = `<div class="cd-spread">
      <div class="cd-left" aria-hidden="true"><div class="cd-art">${cover(a, true)}</div><div class="cd-print"><b>${esc(title)}</b><i></i></div></div>
      <section class="cd-leaf" aria-label="Encarte de ${esc(title)}">
        <div class="cd-heading"><div class="cd-stamp">${cover(a)}</div>
          <div><small>${track ? 'Letra &nbsp; / &nbsp; Faixa ' + num(page) : 'Faixas'}</small>
          <h2 title="${esc(name)}">${esc(name)}</h2><p>${esc(by)}</p></div>
          ${track ? btn('song', 'play', 'Tocar ' + name) : ids.length ? UI.playBtn('play', ctx, title, 'type="button" data-book="listen"') : ''}</div>
        <div id="cd-print" tabindex="0" role="region" aria-label="${track ? 'Letra' : 'Lista de faixas'}"></div>
        <footer>${btn('earlier', 'left', page ? 'Página anterior' : 'Fechar encarte')}
          <button data-book="${page ? 'tracks' : 'lyrics'}" ${!ids.length ? 'disabled' : ''}>${icon(page ? 'list' : 'lines')}${page ? 'Faixas' : 'Letras'}</button>
          <span>${num(page + 1)} / ${num(ids.length + 1)}</span>${btn('later', 'right', 'Próxima página', page >= ids.length)}</footer>
      </section></div>`;
    const box = $('#cd-print');
    if (track) printLyrics(track, box, request);
    else if (!ids.length) box.innerHTML = '<button class="btn" data-book="add">Adicionar músicas</button>';
    else {
      let n = 0;
      const more = () => {
        const end = Math.min(n + 60, ids.length);
        let html = '';
        while (n < end) {
          const i = n++;
          const t = L.tracks.get(ids[i]);
          if (!t) continue;
          html += `<button data-book="row" data-pos="${i}" class="cd-row"><span>${num(i + 1)}</span>
            <div><b>${esc(t.title)}</b>${kind === 'playlist' || L.artistName(t) !== a.artist ? '<p>' + esc(L.artistName(t)) + '</p>' : ''}</div>
            <time>${t.duration ? u.fmtTime(t.duration) : ''}</time></button>`;
        }
        box.insertAdjacentHTML('beforeend', html);
      };
      more();
      box.onscroll = () => {
        if (n < ids.length && box.scrollTop + box.clientHeight >= box.scrollHeight - 180) {
          more();
          mark();
        }
      };
    }
    if (dir && !still.matches && box.animate) $('.cd-leaf').animate([
      { transform: `perspective(1000px) rotateY(${dir * -36}deg)`, opacity: .45 },
      { transform: 'perspective(1000px) rotateY(0)', opacity: 1 }
    ], { duration: 360, easing: 'cubic-bezier(.2,.75,.2,1)' });
  }

  async function printLyrics(track, box, my) {
    const data = await L.lyricsOf(track);
    if (my !== request || !box.isConnected) return;
    const words = data?.synced ? data.synced.map(line => line.s).join('\n') : data?.text;
    const p = document.createElement('p');
    p.className = 'cd-words';
    p.textContent = words || 'Esta faixa ainda não tem letra.';
    box.replaceChildren(p);
    if (!words && V.letras.stateOf(track)) box.insertAdjacentHTML('beforeend', '<button class="btn" data-book="get">Procurar letra</button>');
  }
  function mark() {
    if (book.hidden || !current) return;
    if (page < 0) {
      const b = book.querySelector('[data-book="load"]');
      if (!b) return;
      const loaded = !P.fromQueue && UI.ctxOn(current.ctx) && P.isOn();
      const name = loaded ? 'Ver CD' : 'Ouvir CD';
      if (b.textContent !== name) b.innerHTML = icon(loaded ? 'cd' : 'play') + name;
      return;
    }
    const active = current.ids.indexOf(P.current);
    const row = book.querySelector('.cd-row[aria-current]');
    if (row && +row.dataset.pos !== active) row.removeAttribute('aria-current');
    book.querySelector(`.cd-row[data-pos="${active}"]`)?.setAttribute('aria-current', 'true');
    const song = book.querySelector('[data-book="song"]');
    if (song) {
      const on = page === active + 1 && P.isOn() && UI.ctxOn(current.ctx);
      song.innerHTML = icon(on ? 'pause' : 'play');
      song.title = (on ? 'Pausar ' : 'Tocar ') + L.tracks.get(current.ids[page - 1])?.title;
      song.setAttribute('aria-label', song.title);
    }
  }
  function turn(to) {
    if (!current || to < -1 || to > current.ids.length) return;
    const dir = Math.sign(to - page);
    page = to;
    draw(dir);
    focus(page < 0 ? 'open' : page === 0 ? 'lyrics' : 'tracks');
  }
  function step(dir, act) {
    if (page >= 0) return turn(page + dir);
    const to = index + dir;
    if (!items[to]) return;
    index = to;
    draw(dir);
    focus(book.querySelector(`[data-book="${act}"]:not(:disabled)`) ? act : 'open');
  }
  // Tirar o CD da caixa leva ao aparelho. Se já está tocando, conserva a posição.
  function insert() {
    const rect = book.querySelector('[data-offset="0"] .cd-face').getBoundingClientRect();
    if (!UI.ctxOn(current.ctx) || P.fromQueue) UI.playCtx(current.ctx);
    else if (!P.isOn()) P.play();
    seen = P.current;
    F.visual('tocando');
    offReturn = UI.onBack(back);
    $('#fx-play').focus({ preventScroll: true });
    const deck = $('.fx-cd');
    if (still.matches || !deck.animate || !rect.width) return;
    const dest = deck.getBoundingClientRect();
    if (!dest.width) return;
    const x = rect.x - dest.x + (rect.width - dest.width) / 2;
    const y = rect.y - dest.y + (rect.height - dest.height) / 2;
    deck.animate([
      { transform: `translate(${x}px,${y}px) scale(${rect.width / dest.width})`, opacity: .82 },
      { transform: `translate(${x * .18}px,${y * .18}px) scale(1.036)`, offset: .69, opacity: 1 },
      { transform: 'none', opacity: 1 }
    ], { duration: 620, easing: 'cubic-bezier(.34,.09,.18,1)' });
  }
  function play(k) {
    if (current.ids[k] === P.current && UI.ctxOn(current.ctx)) P.toggle();
    else UI.playCtx(current.ctx, { index: k });
    mark();
  }
  book.addEventListener('click', e => {
    const b = e.target.closest('[data-book]');
    if (!b || b.disabled) return;
    // A parte exposta do disco é um atalho para o mesmo botão Ouvir CD.
    if (current?.ids.length && e.target.closest('[data-offset="0"] .cd-face')) return insert();
    const act = b.dataset.book;
    switch (act) {
      case 'album': case 'playlist': return select(act);
      case 'shelf': return turn(-1);
      case 'search': return F.chip('search', true);
      case 'queue': return F.chip('next', true);
      case 'new': return UI.newPlaylist();
      case 'files': return UI.addFiles();
      case 'all': return F.chip('mix', true);
      case 'choose': return step(+b.dataset.at - index, 'open');
      case 'prev': case 'next': return step(act === 'prev' ? -1 : 1, act);
      case 'open': return turn(0);
      case 'tracks': return turn(0);
      case 'lyrics': return turn(Math.max(0, current.ids.indexOf(P.current)) + 1);
      case 'earlier': case 'later': return turn(page + (act === 'earlier' ? -1 : 1));
      case 'load': return insert();
      case 'listen':
        if (UI.ctxOn(current.ctx)) P.toggle();
        else UI.playCtx(current.ctx);
        return;
      case 'row': return play(+b.dataset.pos);
      case 'song': return play(page - 1);
      case 'get': return V.letras.ask(current.ids[page - 1]);
      case 'add': return V.montar.open(current.a.id);
    }
  });
  book.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.shiftKey || e.metaKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    step(e.key === 'ArrowLeft' ? -1 : 1, 'open');
  });

  // Rolagem vertical livre no papel. Um arrasto lateral captura o dedo só depois de decidir a direção.
  let drag = null;
  body.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    const edge = current?.ids.length && e.target.closest('[data-offset="0"] .cd-face');
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, edge };
  });
  body.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (drag = null);
      if (Math.abs(dx) < 10) return;
      // Puxar para a direita tira o CD da caixa. Deslizar para a esquerda ainda passa à próxima caixa.
      if (dx < 0) drag.edge = null;
      body.setPointerCapture(e.pointerId);
      drag.on = true;
      body.classList.add('dragging');
    }
    if (still.matches) return;
    if (drag.edge) {
      const pull = u.clamp(dx, 0, drag.edge.clientWidth * .67);
      drag.edge.style.transform = 'translateX(' + pull + 'px)';
      body.style.setProperty('--pull', -pull * .54 + 'px');
    } else body.style.setProperty('--pull', u.clamp(dx * .6, -160, 160) + 'px');
  });
  function release(e) {
    // Ao capturar no corpo, o botão que estava debaixo do dedo perde sua captura implícita.
    if (e.type === 'lostpointercapture' && e.target !== body) return;
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x;
    const edge = drag.edge;
    const limit = edge ? Math.min(36, body.clientWidth * .075) : Math.min(60, body.clientWidth * .14);
    const move = drag.on && e.type === 'pointerup' && Math.abs(dx) > limit;
    drag = null;
    if (move && dx > 0 && edge?.isConnected && page < 0 && !book.hidden) insert();
    if (edge) edge.style.transform = '';
    body.classList.remove('dragging');
    body.style.removeProperty('--pull');
    if (move && !edge) step(dx < 0 ? 1 : -1, 'open');
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) body.addEventListener(name, release);
  const refresh = u.debounce(() => {
    if (book.hidden) return;
    const scroll = $('#cd-print')?.scrollTop;
    const action = book.contains(document.activeElement) && document.activeElement.dataset.book;
    const pos = document.activeElement.dataset.pos;
    const id = current?.ids[page - 1];
    collect(last[kind]);
    if (scroll && $('#cd-print') && !id) $('#cd-print').scrollTop = scroll;
    if (action === 'row') book.querySelector(`[data-pos="${pos}"]`)?.focus({ preventScroll: true });
    else if (action) focus(action);
  }, 180);
  for (const name of ['library', 'playlists', 'art']) V.on(name, refresh);
  V.on('lyrics', id => { if (page > 0 && id === current?.ids[page - 1]) refresh(); });
  for (const name of ['track', 'state']) V.on(name, mark);
  F.encarte = { show, reset, back, pick, clearReturn };
})();
