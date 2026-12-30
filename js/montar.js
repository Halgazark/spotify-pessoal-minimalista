/* Trilha · montar.js
 * A tela de montar uma playlist: o nome, de onde tirar músicas (sugestões, busca, álbuns, artistas...) e o
 * que já entrou, que se reordena arrastando. É um diálogo, e não uma tela, para abrir também por cima do
 * Modo CD. Cada mudança é guardada na hora (library.js): fechar no meio não perde nada, e "Desfazer" volta
 * uma a uma. As linhas de sugestão servem também à tela da playlist (sugHTML).
 * As ações ficam em data-mt (as do resto do app, em data-act).
 */
(() => {
  const V = window.V;
  const { u } = V;
  const { $, $$, esc, icon } = u;
  const L = V.lib;
  const P = V.player;
  const UI = V.ui;

  const H = 60; // altura de uma linha, igual à do CSS (.mt-r)
  const SRC = [
    ['sug', 'Sugestões'],
    ['recent', 'Recentes'],
    ['new', 'Novas'],
    ['liked', 'Curtidas'],
    ['albums', 'Álbuns'],
    ['artists', 'Artistas'],
  ];
  // A playlist sendo montada, ou null com a tela fechada:
  // { pid (null até existir), made (criada aqui), name, tab, src, q, into, sug, seen, seed, undo, cache, a, b }
  let S = null;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const list = () => (S && S.pid && L.playlists.get(S.pid)) || null;
  const ids = () => (list() ? list().ids : []);

  /* ---------- ouvir um trecho ---------- */
  // Um <audio> à parte: a fila e a música que tocava ficam como estavam. Ela pausa quando o trecho começa e
  // volta sozinha quando ele termina. Não conta como escuta nem entra na retrospectiva.
  // live: o trecho já soa (antes disso, o arquivo ainda está sendo aberto); was: havia música tocando.
  const hear = { id: null, audio: null, url: null, was: false, live: false, n: 0 };
  function hearStop(quiet) {
    if (!hear.id) return;
    hear.n++;
    hear.id = null;
    hear.audio.pause();
    hear.audio.removeAttribute('src');
    if (hear.url) URL.revokeObjectURL(hear.url);
    hear.url = null;
    const back = hear.was && hear.live && !quiet && !V.copia?.dormant && !V.copia?.mute;
    hear.was = hear.live = false;
    if (back && !P.isPlaying()) P.play();
    paintHear();
  }
  async function hearStart(id) {
    const t = L.tracks.get(id);
    if (!t) return;
    if (!L.available(t)) return V.emit('play-error', { track: t, code: 'session' });
    if (!L.playable(t)) return V.emit('play-error', { track: t, code: 'codec' });
    if (V.copia?.dormant) return;
    const continuing = hear.live;
    const was = continuing ? hear.was : P.isPlaying();
    hearStop(true);
    if (!hear.audio) {
      hear.audio = document.createElement('audio');
      hear.audio.addEventListener('ended', () => hearStop());
    }
    const my = ++hear.n;
    hear.id = id;
    hear.was = was;
    paintHear();
    try {
      const f = await L.getFile(t, true);
      if (my !== hear.n) return;
      const a = hear.audio;
      hear.url = URL.createObjectURL(f);
      a.src = hear.url;
      a.muted = P.audio.muted;
      a.volume = P.level(t);
      // Do meio para a frente: o começo costuma dizer pouco sobre a música.
      a.addEventListener('loadedmetadata', () => my === hear.n && isFinite(a.duration) && (a.currentTime = a.duration * 0.3), { once: true });
      if (P.isPlaying()) P.pause(true);
      else if (!continuing) hear.was = false;
      hear.live = true;
      paintHear();
      await a.play();
    } catch (e) {
      if (my !== hear.n || (e && e.name === 'AbortError')) return;
      hearStop();
      UI.toast(`Não deu para ouvir “${t.title}”.`);
    }
  }
  const hearToggle = (id) => (hear.id === id ? hearStop() : void hearStart(id));
  function paintHear() {
    for (const b of $$('[data-mt="hear"]')) {
      const on = b.closest('[data-id]').dataset.id === hear.id;
      b.classList.toggle('wait', on && !hear.live);
      if (b.classList.contains('on') === on) continue;
      b.classList.toggle('on', on);
      b.querySelector('.ov').innerHTML = icon(on ? 'pause' : 'play');
    }
  }
  // Tocar qualquer coisa no player (tecla de mídia, barra) encerra o trecho.
  V.on('preview-volume', (dim) => {
    if (!hear.live) return;
    hear.audio.muted = P.audio.muted;
    hear.audio.volume = P.level(L.tracks.get(hear.id)) * dim;
  });
  V.on('state', () => hear.live && P.isPlaying() && hearStop(true));

  /* ---------- linhas ---------- */
  const art = (id, name) => {
    const t = L.tracks.get(id);
    return `<button class="mt-art${hear.id === id ? ' on' : ''}" data-mt="hear" tabindex="-1" aria-label="Ouvir um trecho de ${esc(name)}" title="Ouvir um trecho">${UI.cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover })}<span class="ov">${icon(hear.id === id ? 'pause' : 'play')}</span></button>`;
  };
  // Uma música que dá para pôr (+) ou tirar (✓). have: já está na playlist.
  function trackRow(id, have) {
    const t = L.tracks.get(id);
    if (!t) return '<div class="mt-r"></div>';
    const by = L.artistName(t);
    return `<div class="mt-r${have ? ' in' : ''}${L.available(t) ? '' : ' off'}" role="listitem" data-id="${esc(id)}" aria-label="${esc(t.title)}, ${esc(by)}${have ? ', na playlist' : ''}">${art(id, t.title)}<div class="mt-tx"><b>${esc(t.title)}</b><span>${esc(by)}${t.album ? ` · ${esc(t.album)}` : ''}</span></div><button class="ib mt-add" data-mt="add" tabindex="-1" aria-pressed="${have}" aria-label="${have ? 'Tirar' : 'Adicionar'} ${esc(t.title)}">${icon(have ? 'check' : 'plus')}</button></div>`;
  }
  // Um álbum ou artista: tocar abre as músicas dele; o + leva todas.
  function groupRow(type, id, set) {
    const o = type === 'album' ? L.album(id) : L.artists.get(id);
    if (!o) return '<div class="mt-r"></div>';
    const name = type === 'album' ? o.title : o.name;
    const n = o.tracks.length;
    const have = n > 0 && o.tracks.every((x) => set.has(x));
    const sub = type === 'album' ? `Álbum · ${o.artist}` : `Artista · ${u.plural(n, 'música', 'músicas')}`;
    return `<div class="mt-r grp${have ? ' in' : ''}" role="listitem" data-grp="${type}:${esc(id)}" aria-label="${esc(name)}, ${esc(sub)}${have ? ', na playlist' : ''}"><span class="mt-art">${UI.cover(o.cover, { cls: type === 'artist' ? 'round' : '', hue: u.hueOf(name), fb: o.cover0 })}</span><div class="mt-tx"><b>${esc(name)}</b><span>${esc(sub)}</span></div>${icon('right', 'mt-go')}<button class="ib mt-add" data-mt="add" tabindex="-1" aria-pressed="${have}" aria-label="${have ? 'Tirar' : 'Adicionar'} todas de ${esc(name)}">${icon(have ? 'check' : 'plus')}</button></div>`;
  }
  // Uma música que já está na playlist: a alça muda a ordem, o x tira.
  function haveRow(id) {
    const t = L.tracks.get(id);
    if (!t) return '<div class="mt-r"></div>';
    return `<div class="mt-r own${L.available(t) ? '' : ' off'}" role="listitem" data-id="${esc(id)}" aria-label="${esc(t.title)}, ${esc(L.artistName(t))}"><span class="mt-grip" data-mt="grip" aria-hidden="true" title="Arraste para mudar a ordem">${icon('grip')}</span>${art(id, t.title)}<div class="mt-tx"><b>${esc(t.title)}</b><span>${esc(L.artistName(t))}</span></div><button class="ib" data-mt="drop" tabindex="-1" aria-label="Tirar ${esc(t.title)}">${icon('x')}</button></div>`;
  }

  /* ---------- lista virtual ---------- */
  // Linhas de altura fixa dentro de um elemento que rola; só as visíveis existem. Ao redesenhar, só troca as
  // que mudaram (sem piscar as capas e sem perder o foco). html(k) devolve a linha k.
  class Rows {
    constructor(scroll, label, html) {
      this.scroll = scroll;
      this.html = html;
      this.n = 0;
      this.focusK = 0;
      this.rows = new Map();
      this.move = null; // arrastando: { from, to, y, off }
      scroll.innerHTML = `<div class="mt-body" role="list" aria-label="${esc(label)}"></div><div class="mt-foot"></div>`;
      [this.body, this.foot] = scroll.children;
      scroll.addEventListener('scroll', () => this.draw(), { passive: true });
      this.ro = new ResizeObserver(() => this.draw());
      this.ro.observe(scroll);
    }
    set(n) {
      if (this.move) this.drop(false);
      this.n = n;
      this.focusK = u.clamp(this.focusK, 0, Math.max(0, n - 1));
      this.body.style.height = n * H + 'px';
      this.draw(true);
    }
    // Onde a linha k aparece: no lugar dela ou, durante um arrasto, abrindo espaço para a que está no ar.
    slot(k) {
      const m = this.move;
      if (!m) return k * H;
      if (k === m.from) return m.y;
      return (k > m.from && k <= m.to ? k - 1 : k < m.from && k >= m.to ? k + 1 : k) * H;
    }
    place(k, el) {
      el.style.transform = `translateY(${this.slot(k)}px)`;
    }
    draw(all) {
      const top = this.scroll.scrollTop - this.body.offsetTop;
      const a = u.clamp(Math.floor(top / H) - 6, 0, this.n);
      const b = u.clamp(Math.ceil((top + this.scroll.clientHeight) / H) + 6, a, this.n);
      const f = this.body.contains(document.activeElement) ? document.activeElement : null;
      const fk = f ? +f.closest('.mt-r').dataset.k : -1;
      const fa = f && f.dataset.mt;
      for (const [k, el] of this.rows) {
        if ((k >= a && k < b) || (this.move && k === this.move.from) || (!all && k === fk)) continue; // rolando, a do foco fica: as setas seguem dela
        el.remove();
        this.rows.delete(k);
      }
      for (let k = b - 1; k >= a; k--) {
        const old = this.rows.get(k);
        if (old && !all) continue;
        const h = this.html(k);
        if (old && old._h === h) continue;
        const tpl = document.createElement('template');
        tpl.innerHTML = h;
        const el = tpl.content.firstElementChild;
        el._h = h;
        el.dataset.k = k;
        el.tabIndex = k === this.focusK ? 0 : -1;
        this.place(k, el);
        if (old) old.replaceWith(el);
        else this.body.insertBefore(el, this.rows.get(k + 1) || (fk > k && this.rows.get(fk)) || null); // na ordem, para leitores de tela
        this.rows.set(k, el);
      }
      // A linha com o foco foi trocada: ele volta para a mesma, no mesmo botão. Se a lista esvaziou (o "Desfazer" de um
      // aviso tirou a única música), vai para "Pronto", e não para a página que está por baixo da janela.
      if (fk >= 0 && !this.body.contains(document.activeElement)) {
        const el = this.rows.get(Math.min(fk, this.n - 1));
        const t = el ? (fa && el.querySelector(`[data-mt="${fa}"]`)) || el : this.scroll.closest('.dlg').querySelector('[data-mt="done"]');
        t.focus({ preventScroll: true });
      }
    }
    focusRow(k) {
      if (!this.n) return;
      this.focusK = k = u.clamp(k, 0, this.n - 1);
      this.show(k);
      this.draw();
      for (const [kk, el] of this.rows) el.tabIndex = kk === k ? 0 : -1;
      this.rows.get(k).focus({ preventScroll: true });
    }
    show(k) {
      const top = this.body.offsetTop + k * H;
      const s = this.scroll;
      if (top < s.scrollTop) s.scrollTop = top;
      else if (top + H > s.scrollTop + s.clientHeight) s.scrollTop = top + H - s.clientHeight;
    }
    // Quantas linhas, contando do começo, já passaram pela tela com a rolagem de agora.
    seen() {
      return u.clamp(Math.ceil((this.scroll.scrollTop - this.body.offsetTop + this.scroll.clientHeight) / H), 0, this.n);
    }

    /* A alça: a linha acompanha o dedo ou o mouse, as outras abrem espaço, e perto da borda a lista rola. */
    lift(e, k, done) {
      const el = this.rows.get(k);
      const grip = e.target.closest('.mt-grip');
      if (!el || this.move) return;
      e.preventDefault();
      const y0 = e.clientY - this.body.getBoundingClientRect().top;
      const m = (this.move = { from: k, to: k, y: k * H, off: y0 - k * H, at: e.clientY, raf: 0 });
      el.classList.add('lift');
      this.body.classList.add('moving');
      if (e.pointerType === 'touch' && navigator.vibrate) navigator.vibrate(10);
      const step = () => {
        m.raf = 0;
        const box = this.scroll.getBoundingClientRect();
        const edge = Math.min(72, box.height / 5);
        const v = m.at < box.top + edge ? m.at - box.top - edge : m.at > box.bottom - edge ? m.at - box.bottom + edge : 0;
        const was = this.scroll.scrollTop;
        if (v) this.scroll.scrollTop += v * 0.25;
        m.y = u.clamp(m.at - this.body.getBoundingClientRect().top - m.off, -H / 2, (this.n - 0.5) * H);
        const to = u.clamp(Math.round(m.y / H), 0, this.n - 1);
        if (to !== m.to) {
          m.to = to;
          for (const [kk, r] of this.rows) if (kk !== m.from) this.place(kk, r);
        }
        this.place(m.from, el);
        if (this.scroll.scrollTop !== was) m.raf = requestAnimationFrame(step);
      };
      const move = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        m.at = ev.clientY;
        if (!m.raf) m.raf = requestAnimationFrame(step);
      };
      const end = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        const ok = ev.type === 'pointerup';
        if (ok) (m.at = ev.clientY), cancelAnimationFrame(m.raf), step(), cancelAnimationFrame(m.raf);
        this.drop(ok);
      };
      this.drop = (ok) => {
        cancelAnimationFrame(m.raf);
        this.drop = () => {};
        for (const [n, fn] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) grip.removeEventListener(n, fn);
        const { from, to, y } = m;
        this.move = null;
        this.focusK = ok ? to : from;
        this.body.classList.remove('moving');
        el.classList.remove('lift');
        for (const [kk, r] of this.rows) this.place(kk, r);
        if (ok && to !== from) done(from, to);
        const r = this.rows.get(ok ? to : from);
        if (r && !calm()) r.animate([{ transform: `translateY(${y}px)` }, { transform: r.style.transform }], { duration: 140, easing: 'ease-out' });
      };
      try {
        grip.setPointerCapture(e.pointerId);
      } catch {}
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', end);
      grip.addEventListener('pointercancel', end);
    }
    drop() {}
    destroy() {
      this.drop(false);
      this.ro.disconnect();
    }
  }

  /* ---------- o que aparece para escolher ---------- */
  const tr = (id) => ({ type: 'track', id });
  function items() {
    if (S.into) return S.into.ids.map(tr);
    const q = S.q.trim();
    if (q) {
      if (S.cache.q !== q) {
        const r = L.search(q);
        S.cache.q = q;
        S.cache.found = r ? [...r.artists.slice(0, 3).map((id) => ({ type: 'artist', id })), ...r.albums.slice(0, 4).map((id) => ({ type: 'album', id })), ...r.tracks.map(tr)] : [];
      }
      return S.cache.found;
    }
    if (S.src === 'sug') return S.sug.map(tr);
    if (!S.cache[S.src]) S.cache[S.src] = make(S.src);
    return S.cache[S.src];
  }
  function make(src) {
    switch (src) {
      case 'recent': return [...new Set(L.history.map((h) => h.id))].filter((id) => L.tracks.has(id)).map(tr);
      case 'new': return L.sorted([...L.tracks.keys()], 'added').slice(0, 300).map(tr);
      case 'liked': return UI.likedIds().map(tr);
      case 'albums': return [...L.albums.values()].filter((a) => !a.loose).sort((a, b) => u.cmp(a.title, b.title)).map((a) => ({ type: 'album', id: a.id }));
      case 'artists': return [...L.artists.values()].sort((a, b) => u.cmp(a.name, b.name)).map((r) => ({ type: 'artist', id: r.id }));
    }
    return [];
  }
  const suggest = (o) => L.suggest(ids(), { name: S.name, pid: S.pid, seed: S.seed, limit: 30, ...o });
  // Depois de pôr ou tirar uma música (ou de mudar o nome), as sugestões seguem a playlist. As que já
  // apareceram na tela ficam onde estão, para nada fugir do dedo: só muda o que vem abaixo.
  function tune(all) {
    if (!S || S.src !== 'sug') return;
    const keep = all ? [] : S.sug.slice(0, S.a.seen());
    S.sug = [...keep, ...suggest({ skip: [...S.seen, ...keep], limit: Math.max(12, 30 - keep.length) })];
    if (!S.q && !S.into) paintPick(all);
  }
  const tuneSoon = u.debounce(() => tune(false), 120);
  const renamed = u.debounce(() => tune(true), 400);
  function others() {
    for (const id of S.sug) S.seen.add(id);
    S.seed++;
    S.sug = suggest({ skip: S.seen });
    // Acabaram as novas: volta a mostrar as do começo.
    if (S.sug.length < 8) {
      S.seen.clear();
      S.sug.push(...suggest({ skip: S.sug, limit: 30 - S.sug.length }));
    }
    paintPick(true);
    S.a.focusRow(0);
  }

  /* ---------- desenhar ---------- */
  function paintPick(top) {
    const list = (S.items = items());
    const set = (S.set = new Set(ids()));
    if (top) S.a.scroll.scrollTop = 0;
    for (const b of S.box.querySelectorAll('.mt-chips button')) b.setAttribute('aria-pressed', String(!S.q.trim() && b.dataset.src === S.src));
    S.box.querySelector('.mt-chips').hidden = !!S.into;
    const into = S.box.querySelector('.mt-into');
    into.hidden = !S.into;
    if (S.into) {
      const all = S.into.ids.every((id) => set.has(id));
      const had = into.contains(document.activeElement) && document.activeElement.dataset.mt; // "Adicionar todas" troca o próprio botão
      into.innerHTML = `<button class="ib" data-mt="back" aria-label="Voltar">${icon('left')}</button><b>${esc(S.into.name)}</b><button class="btn sm" data-mt="all" aria-pressed="${all}">${all ? 'Tirar todas' : 'Adicionar todas'}</button>`;
      if (had) into.querySelector(`[data-mt="${had}"]`).focus({ preventScroll: true });
    }
    S.a.set(list.length);
    const q = S.q.trim();
    S.a.foot.innerHTML = !list.length
      ? `<p class="mt-none">${q ? `Nada encontrado para “${esc(q)}”.` : S.src === 'sug' ? 'Sem sugestões por enquanto. Procure uma música, um álbum ou um artista.' : 'Nada aqui ainda.'}</p>`
      : S.src === 'sug' && !q && !S.into
        ? `<button class="btn sm" data-mt="others">${icon('refresh')}Mostrar outras</button>`
        : '';
  }
  function paintHave(fresh) {
    const p = list();
    const have = (S.have = p ? L.playlistTracks(p) : []);
    S.b.set(have.length);
    S.b.foot.innerHTML = have.length ? '' : '<p class="mt-none">As músicas que você adicionar aparecem aqui.</p>';
    const secs = have.reduce((s, id) => s + (L.tracks.get(id).duration || 0), 0);
    $('#mt-sum').textContent = have.length ? `${u.plural(have.length, 'música', 'músicas')}, ${u.fmtLong(secs)}` : 'Nenhuma música ainda';
    $('#mt-n').textContent = have.length ? u.num(have.length) : '';
    $('#mt-cov').innerHTML = UI.mosaic(p ? L.playlistCovers(p) : [], u.hueOf(S.name || 'x'));
    const done = S.box.querySelector('[data-mt="done"]');
    const undo = S.box.querySelector('[data-mt="undo"]');
    if (!S.undo.length && undo === document.activeElement) done.focus({ preventScroll: true }); // sem mais nada a desfazer, ele some
    undo.hidden = !S.undo.length;
    done.textContent = S.pid && (!S.made || have.length) ? 'Pronto' : 'Criar';
    if (!fresh || !S.b.scroll.offsetParent) return;
    // A que acabou de entrar (no fim): a lista, se está à vista, mostra e realça.
    S.b.show(have.length - 1);
    S.b.draw();
    const el = S.b.rows.get(have.length - 1);
    if (el) el.classList.add('fresh');
  }
  function setTab(tab) {
    S.tab = tab;
    S.box.querySelector('.mt-cols').dataset.tab = tab;
    for (const b of S.box.querySelectorAll('[data-mt="tab"]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    S.a.draw();
    S.b.draw();
  }

  /* ---------- mudanças ---------- */
  // Toda mudança passa por aqui: guarda como estava (para "Desfazer") e cria a playlist se for a primeira.
  function change(fn) {
    if (!S.pid) {
      const p = L.createPlaylist(S.name.trim() || UI.nextName(), []);
      S.pid = p.id;
      S.made = true;
    }
    const entry = { before: ids().slice() };
    S.undo.push(entry);
    if (S.undo.length > 100) S.undo.shift();
    S.own = true; // as mudanças feitas aqui já redesenham; o aviso 'playlists' não precisa repetir
    fn(S.pid);
    entry.after = ids().slice();
    S.own = false;
  }
  function toggle(list) {
    if (!list.length) return;
    const set = new Set(ids());
    const off = list.every((id) => set.has(id));
    change((pid) => (off ? L.setPlaylistIds(pid, ids().filter((id) => !list.includes(id))) : L.addToPlaylist(pid, list)));
    paintHave(!off);
    paintPick();
    tuneSoon();
    say(off ? 'Removida' : 'Adicionada');
  }
  function drop(id) {
    change((pid) => L.setPlaylistIds(pid, ids().filter((x) => x !== id)));
    paintHave();
    paintPick();
    tuneSoon();
  }
  function reorder(from, to) {
    const id = S.have[from];
    const p = list();
    const at = p.ids.indexOf(S.have[to]);
    change((pid) => L.movePlaylistItems(pid, [id], to > from ? at + 1 : at));
    paintHave();
    say(`${L.tracks.get(id).title}: posição ${to + 1} de ${S.have.length}`);
  }
  function undo() {
    if (!S.undo.length) return;
    const was = S.undo.pop();
    S.own = true;
    const restored = L.undoPlaylist(S.pid, was.before, was.after);
    S.own = false;
    paintHave();
    paintPick();
    tuneSoon();
    say(restored ? 'Desfeito' : 'A playlist mudou. Mantive a ordem atual.');
  }
  // Para leitores de tela: o que acabou de mudar.
  const say = (msg) => ($('#mt-say').textContent = msg);
  const saveName = () => {
    const p = list();
    const name = S.name.trim();
    if (!S.typedName) return;
    S.typedName = false;
    if (p && name && name !== p.name) {
      S.own = true;
      L.renamePlaylist(p.id, name);
      S.own = false;
    }
  };
  const saveNameSoon = u.debounce(() => S && saveName(), 500);

  // O álbum ou artista de uma linha, com as músicas de agora; null se ele saiu da biblioteca.
  function inside(key) {
    const [type, ...r] = key.split(':');
    const id = r.join(':');
    const o = type === 'album' ? L.album(id) : L.artists.get(id);
    return o ? { name: type === 'album' ? o.title : o.name, ids: type === 'album' ? o.tracks : UI.artistTracks(o) } : null;
  }
  function openInto(key) {
    const it = inside(key);
    if (!it) return;
    S.into = { key, ...it, top: S.a.scroll.scrollTop, k: S.a.focusK };
    paintPick(true);
    S.a.focusRow(0);
  }
  function closeInto() {
    const { top, k } = S.into;
    S.into = null;
    paintPick();
    S.a.scroll.scrollTop = top;
    S.a.draw();
    S.a.focusRow(k);
  }
  function setSrc(src) {
    S.src = src;
    S.into = null;
    S.q = $('#mt-q').value = '';
    if (src === 'sug') {
      // Voltando às sugestões: as que já entraram dão lugar a outras.
      const set = new Set(ids());
      S.sug = S.sug.filter((id) => !set.has(id));
      S.a.scroll.scrollTop = 0;
      tune(false);
    }
    paintPick(true);
  }
  // Espera a digitação parar. Quem abriu um álbum nesse meio-tempo continua nele.
  const updatePick = () => {
    if (!S || !S.pendingSearch || S.into) return;
    S.pendingSearch = false;
    paintPick(true);
  };
  const typed = u.debounce(updatePick, 120);

  /* ---------- abrir e fechar ---------- */
  const body = (o) => `
    <div class="mt-top">
      <span class="mt-cov" id="mt-cov" aria-hidden="true"></span>
      <div class="mt-id"><input class="mt-name" id="mt-name" type="text" aria-label="Nome da playlist" value="${esc(o.name)}" maxlength="120" autocomplete="off" spellcheck="false" enterkeyhint="done"><p class="mt-sum" id="mt-sum"></p></div>
      <button class="btn primary" data-mt="done">Pronto</button>
      <button class="ib mt-x" data-mt="close" aria-label="Fechar" title="Fechar (Esc)">${icon('x')}</button>
    </div>
    <div class="seg mt-seg" role="tablist" aria-label="Montar playlist"><button role="tab" data-mt="tab" data-tab="add">Adicionar</button><button role="tab" data-mt="tab" data-tab="list">Na playlist <span id="mt-n"></span></button></div>
    <div class="mt-cols">
      <section class="mt-pick" aria-label="Adicionar músicas">
        <label class="mt-q">${icon('search')}<input id="mt-q" type="search" placeholder="Músicas, álbuns e artistas" aria-label="Buscar para adicionar" autocomplete="off" spellcheck="false" enterkeyhint="search"></label>
        <div class="mt-chips" role="group" aria-label="De onde">${SRC.filter(([k]) => (k !== 'recent' || L.history.length) && (k !== 'liked' || UI.likedIds().length)).map(([k, label]) => `<button class="chip" data-mt="src" data-src="${k}" aria-pressed="false">${label}</button>`).join('')}</div>
        <div class="mt-into" hidden></div>
        <div class="mt-scroll" id="mt-a"></div>
      </section>
      <section class="mt-have" aria-label="Na playlist">
        <div class="mt-h"><h3>Na playlist</h3><button class="link" data-mt="undo" hidden>Desfazer</button></div>
        <div class="mt-scroll" id="mt-b"></div>
      </section>
    </div>
    <p class="sr" id="mt-say" role="status"></p>`;

  // pid: a playlist a mudar (sem ele, uma nova). tab: 'add' (pôr músicas) ou 'list' (ordem e o que tirar).
  // to: 'page' (o normal: uma playlist nova abre na tela dela ao terminar) ou 'stay' (dentro do Modo CD).
  function open(pid = null, tab = 'add') {
    if (S) return;
    const p = pid && L.playlists.get(pid);
    S = { pid: p ? p.id : null, made: false, name: p ? p.name : UI.nextName(), tab, src: 'sug', q: '', into: null, sug: [], seen: new Set(), seed: u.daySeed() + Math.floor(Math.random() * 1e6), undo: [], cache: {}, items: [], have: [], set: new Set() };
    const phone = UI.mobile.matches;
    // No celular, nenhum campo ganha o foco sozinho: o teclado cobriria as sugestões.
    const focus = phone ? '.mt-top [data-mt="done"]' : p ? (tab === 'list' ? '[data-mt="done"]' : '#mt-q') : '#mt-name';
    return UI.dialog({
      title: p ? `Montar “${p.name}”` : 'Nova playlist',
      cls: 'montar',
      body: body(S),
      focus,
      onEsc() {
        if (S.q) return (S.q = $('#mt-q').value = ''), (S.into = null), paintPick(true), true;
        if (S.into) return closeInto(), true;
        return false;
      },
      onOpen(box, done) {
        S.box = box;
        S.done = done;
        S.a = new Rows($('#mt-a'), 'Músicas para adicionar', (k) => {
          const it = S.items[k];
          return it.type === 'track' ? trackRow(it.id, S.set.has(it.id)) : groupRow(it.type, it.id, S.set);
        });
        S.b = new Rows($('#mt-b'), 'Músicas da playlist', (k) => haveRow(S.have[k]));
        bind(box);
        setTab(tab);
        paintHave();
        S.sug = suggest();
        paintPick();
        fit();
        if (!p && !phone) $('#mt-name').select();
        if (tab === 'list' && !phone) S.b.focusRow(0);
      },
    }).then(closed);
  }
  function closed(how) {
    if (!S) return;
    const s = S;
    hearStop();
    saveName();
    s.a.destroy();
    s.b.destroy();
    let p = list();
    const n = ids().length;
    if (how === 'done' && !p && !pidGone(s)) p = L.createPlaylist(s.name.trim() || UI.nextName(), []);
    // Fechou sem escolher nada: não fica uma playlist vazia para trás.
    if (how !== 'done' && s.made && p && !n) (L.deletePlaylist(p.id), (p = null));
    S = null;
    if (!p || (s.pid && !s.made)) return;
    if (V.fluxo?.on && !UI.cdPage) {
      UI.toast(`Playlist “${p.name}” criada`, { key: 'playlist' });
      V.fluxo.goTo({ v: 'playlist', id: p.id });
    } else UI.go({ v: 'playlist', id: p.id });
  }
  // A playlist aberta foi excluída por outro aparelho enquanto era montada.
  const pidGone = (s) => !!s.pid && !L.playlists.has(s.pid);

  function bind(box) {
    $('#mt-name').addEventListener('input', (e) => {
      S.typedName = true;
      S.name = e.target.value;
      saveNameSoon();
      renamed();
    });
    $('#mt-name').addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return;
      e.preventDefault();
      if (UI.mobile.matches) e.target.blur();
      else $('#mt-q').focus();
    });
    $('#mt-q').addEventListener('input', (e) => {
      if (e.target.value === S.q) return; // o teclado do celular pode repetir o aviso quando o campo perde o foco
      S.q = e.target.value;
      S.into = null;
      S.pendingSearch = true;
      typed();
    });
    $('#mt-q').addEventListener('keydown', (e) => {
      if (e.isComposing) return;
      if (e.key === 'ArrowDown') (e.preventDefault(), updatePick(), S.a.focusRow(0));
      else if (e.key === 'Enter' && !e.isComposing) {
        // Enter põe o primeiro resultado que é música; outro Enter tira.
        e.preventDefault();
        if (UI.mobile.matches) return e.target.blur();
        updatePick();
        const first = S.items.find((it) => it.type === 'track');
        if (S.q.trim() && first) toggle([first.id]);
      }
    });
    // A linha inteira é o botão: música entra ou sai, álbum e artista abrem.
    $('#mt-a').addEventListener('click', (e) => {
      const r = e.target.closest('.mt-r');
      if (!r || e.target.closest('[data-mt]')) return;
      S.a.focusK = +r.dataset.k;
      if (r.dataset.grp) openInto(r.dataset.grp);
      else if (r.dataset.id) toggle([r.dataset.id]);
    });
    $('#mt-b').addEventListener('pointerdown', (e) => {
      const r = e.target.closest('.mt-grip') && e.target.closest('.mt-r');
      if (r && (e.pointerType !== 'mouse' || e.button === 0)) S.b.lift(e, +r.dataset.k, reorder);
    });
    for (const [rows, own] of [[S.a, false], [S.b, true]]) {
      rows.scroll.addEventListener('focusin', (e) => {
        const r = e.target.closest('.mt-r');
        if (!r) return;
        rows.focusK = +r.dataset.k;
        for (const [kk, el] of rows.rows) el.tabIndex = kk === rows.focusK ? 0 : -1;
      });
      rows.scroll.addEventListener('keydown', (e) => keys(e, rows, own));
    }
    box.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !u.isTyping(e.target)) (e.preventDefault(), undo());
    });
    // O teclado do celular cobre a parte de baixo sem mudar o tamanho da página: a tela se ajusta ao que sobra.
    if (window.visualViewport) visualViewport.addEventListener('resize', fit);
  }
  function fit() {
    if (!S) return visualViewport.removeEventListener('resize', fit);
    if (window.visualViewport) S.box.style.setProperty('--vh', visualViewport.height + 'px');
  }
  function keys(e, rows, own) {
    const r = e.target.closest('.mt-r');
    // Num botão da linha, só as setas para cima e para baixo são da lista: as outras teclas são dele.
    if (!r || e.ctrlKey || e.metaKey || (e.target !== r && !/^Arrow(?:Up|Down)$/.test(e.key))) return;
    const k = +r.dataset.k;
    const to = { ArrowDown: k + 1, ArrowUp: k - 1, Home: 0, End: rows.n - 1, PageDown: k + 8, PageUp: k - 8 }[e.key];
    const did = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    if (to !== undefined) {
      did();
      if (own && e.altKey && /^Arrow/.test(e.key)) {
        if (to < 0 || to >= rows.n) return;
        reorder(k, to);
        return rows.focusRow(to);
      }
      if (!own && e.key === 'ArrowUp' && k === 0) return $('#mt-q').focus();
      return rows.focusRow(to);
    }
    if (e.key === ' ' && r.dataset.id) return did(), hearToggle(r.dataset.id);
    if (own) {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      did();
      drop(r.dataset.id);
      return rows.n ? rows.focusRow(Math.min(k, rows.n - 1)) : S.box.querySelector('[data-mt="done"]').focus();
    }
    if (e.key === 'Enter') return did(), r.dataset.grp ? openInto(r.dataset.grp) : toggle([r.dataset.id]);
    if (e.key === 'ArrowRight' && r.dataset.grp) return did(), openInto(r.dataset.grp);
    if ((e.key === 'ArrowLeft' || e.key === 'Backspace') && S.into) return did(), closeInto();
    if (e.key === '+' && r.dataset.grp) return did(), toggle(groupIds(r.dataset.grp));
  }
  const groupIds = (key) => {
    const r = UI.resolve(key);
    return r ? r.ids : [];
  };

  // Outra parte do app (ou outro aparelho, pela sincronização) mudou alguma coisa com a tela aberta.
  V.on('playlists', (d) => {
    if (!S || S.own || (d && d.id !== S.pid)) return;
    if (d?.del || pidGone(S)) return S.done(null);
    if (list() && !S.typedName) $('#mt-name').value = S.name = list().name;
    paintHave();
    paintPick();
  });
  V.on('library', () => {
    if (!S) return;
    S.cache = {};
    // O que saiu, ou virou cópia de outra (repetidas.js), deixaria uma linha vazia no lugar.
    S.sug = [...new Set(S.sug.map(L.shown))].filter((id) => L.tracks.has(id));
    const now = S.into && inside(S.into.key);
    S.into = now && { ...S.into, ...now };
    paintHave();
    paintPick();
    if (S.sug.length < 12) tuneSoon();
  });

  /* ---------- sugestões na tela da playlist ---------- */
  const N = 6;
  // As sugestões ficam na rota (route.sug): voltar à tela, ou redesenhá-la, mostra as mesmas, e só as que
  // entraram na playlist (ou saíram da biblioteca) dão lugar a outras.
  function sugFor(p, route) {
    const have = new Set(p.ids);
    const now = (route.sug || []).filter((id) => !have.has(id) && L.tracks.has(id));
    if (now.length < N) {
      const seen = route.sugSeen || (route.sugSeen = new Set());
      const o = { name: p.name, pid: p.id, seed: u.daySeed() + (route.sugN || 0) };
      let more = L.suggest(p.ids, { ...o, limit: N - now.length, skip: [...now, ...seen] });
      if (!now.length && more.length < N && seen.size) {
        seen.clear();
        more.push(...L.suggest(p.ids, { ...o, limit: N - more.length, skip: more }));
      }
      now.push(...more);
    }
    return (route.sug = now);
  }
  function sugHTML(p, route) {
    const list = sugFor(p, route);
    if (!list.length) return '';
    return `<section class="mt-sug" data-pl="${esc(p.id)}"><div class="sec-h"><h2>Sugestões</h2><button class="more" data-mt="page-others">Mostrar outras</button></div><div class="mt-flow" role="list" aria-label="Sugestões para ${esc(p.name)}">${list.map((id) => trackRow(id, false).replace(/tabindex="-1"/g, '')).join('')}</div></section>`;
  }

  /* ---------- cliques ---------- */
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-mt]');
    if (!b || b.disabled) {
      // Tocar no texto de uma sugestão, na tela da playlist, também toca o trecho (na de montar, põe).
      const s = !b && e.target.closest('.mt-sug .mt-r');
      if (s) hearToggle(s.dataset.id);
      return;
    }
    UI.touched = true;
    const r = b.closest('.mt-r');
    const act = b.dataset.mt;
    if (act === 'hear') return hearToggle(r.dataset.id);
    // Na tela da playlist
    const page = b.closest('.mt-sug');
    if (page) {
      if (act === 'add') return UI.addTo(page.dataset.pl, [r.dataset.id]);
      if (act === 'page-others') {
        const seen = UI.route.sugSeen || (UI.route.sugSeen = new Set());
        for (const id of UI.route.sug || []) seen.add(id);
        UI.route.sug = [];
        UI.route.sugN = (UI.route.sugN || 0) + 1;
        hearStop();
        UI.refresh();
      }
      return;
    }
    if (!S) return;
    switch (act) {
      case 'add': return toggle(r.dataset.grp ? groupIds(r.dataset.grp) : [r.dataset.id]);
      case 'drop': return drop(r.dataset.id);
      case 'all': return toggle(S.into.ids);
      case 'back': return closeInto();
      case 'src': return setSrc(b.dataset.src);
      case 'tab': return setTab(b.dataset.tab);
      case 'others': return others();
      case 'undo': return undo();
      case 'done': return S.done('done');
      case 'close': return S.done(null);
    }
  });
  // Saiu da tela com o trecho tocando (ou a música deixou de ser sugestão): ele para.
  V.on('view', () => hear.id && !S && !document.querySelector(`.mt-sug [data-id="${CSS.escape(hear.id)}"]`) && hearStop());

  V.montar = { open, sugHTML, hearStop, hear, get on() { return !!S; } };
})();
