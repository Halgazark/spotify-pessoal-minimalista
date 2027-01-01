/* Trilha · rio.js
 * "A seguir", no Modo CD: a fila e o que vem depois da música que toca, numa lista que se arruma (ordem.js).
 * Ela ocupa o lugar da Coleção ou de Tocando (F.open), com o mini player embaixo, e Voltar devolve a tela de antes.
 * Cada linha só é montada quando a rolagem chega perto dela.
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
  const cards = $('#fx-cards');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const CHUNK = 40;

  F.open = false;
  let ids = []; // a lista: primeiro as que a pessoa pôs na fila (as own primeiras), depois as do CD ou da lista que toca
  let own = 0;
  let drawn = 0; // quantas linhas já foram montadas
  let rowTab = 0; // a linha que recebe o Tab (às outras se vai pelas setas)

  /* ---------- desenhar ---------- */
  function rowHTML(n) {
    const t = L.tracks.get(ids[n]);
    if (!t) return ''; // saiu da biblioteca há pouco, e a lista ainda não foi refeita (renderSoon)
    const by = L.artistName(t);
    const tab = `tabindex="${n === rowTab ? 0 : -1}"`;
    const [act, ic, label] = n < own ? ['drop', 'x', `Tirar ${t.title} da fila`] : ['menu', 'more', `Mais opções de ${t.title}`];
    return `<div class="fx-cell" data-n="${n}"${UI.FINE ? ' title="Arraste para mudar a ordem"' : ''}><button type="button" class="fx-card${L.available(t) ? '' : ' off'}" ${tab}><span class="sr">Tocar </span>${UI.cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover })}<span class="fx-ct"><b>${esc(t.title)}</b> <span>${n < own ? '<em class="fx-tag">Na fila</em> · ' : ''}${esc(by)}</span></span></button><button type="button" class="ib fx-side" data-side="${act}" ${tab} aria-label="${esc(label)}"${act === 'menu' ? ' aria-haspopup="menu"' : ''}>${icon(ic)}</button><span class="grip" aria-hidden="true">${icon('grip')}</span></div>`;
  }
  function chunk(to) {
    let h = '';
    for (to = Math.min(to, ids.length); drawn < to; drawn++) h += rowHTML(drawn);
    return h;
  }
  // Perto do fim do que já foi montado, monta mais.
  function grow() {
    if (F.open && drawn < ids.length && cards.scrollHeight - cards.scrollTop - cards.clientHeight < cards.clientHeight) cards.insertAdjacentHTML('beforeend', chunk(drawn + CHUNK));
  }
  function render(first) {
    if (!F.open || V.ordem.busy()) return; // com uma música levantada, ordem.js redesenha quando ela pousar
    const a = document.activeElement;
    const was = cards.contains(a) && a !== cards ? +a.closest('.fx-cell').dataset.n : -1;
    const side = was >= 0 && !!a.dataset.side;
    const top = first ? 0 : cards.scrollTop;
    const want = first ? CHUNK : Math.max(CHUNK, drawn);
    const { queue, next } = P.upcoming(Infinity);
    ids = queue.concat(next);
    own = queue.length;
    rowTab = first ? 0 : Math.max(0, Math.min(rowTab, ids.length - 1));
    drawn = 0;
    cards.innerHTML = chunk(want) || `<p class="fx-empty">${P.current ? 'Nada depois desta música.' : 'Nada tocando.'}</p>`;
    cards.scrollTop = top;
    grow();
    // Quem estava com o foco numa linha continua nela ou, se a lista acabou, na seta de voltar.
    if (was < 0) return;
    if (ids.length) focusRow(Math.min(was, ids.length - 1), true, side);
    else $('#fx-back').focus({ preventScroll: true });
  }
  const renderSoon = u.debounce(() => render(), 80);
  const renderLater = u.debounce(() => render(), 400);
  const cell = (n) => cards.querySelector(`.fx-cell[data-n="${n}"]`);
  function setTab(n) {
    for (const [k, tab] of [[rowTab, -1], [n, 0]]) for (const b of cell(k)?.querySelectorAll('button') || []) b.tabIndex = tab;
    rowTab = n;
  }
  function focusRow(n, stay, side) {
    if (n >= drawn) cards.insertAdjacentHTML('beforeend', chunk(n + CHUNK));
    const c = cell(n);
    if (!c) return;
    setTab(n);
    ((side && c.querySelector('.fx-side')) || c.firstElementChild).focus({ preventScroll: true });
    if (stay) return;
    // Só a lista rola: scrollIntoView também rolaria o Modo CD inteiro.
    const b = cards.getBoundingClientRect();
    const r = c.getBoundingClientRect();
    const by = r.top < b.top + 6 ? r.top - b.top - 6 : r.bottom > b.bottom - 28 ? Math.min(r.bottom - b.bottom + 28, r.top - b.top - 6) : 0;
    if (by) cards.scrollBy({ top: by, behavior: still.matches ? 'auto' : 'smooth' });
  }

  /* ---------- abrir e fechar ---------- */
  let off = null; // Voltar do Android
  function rise(on) {
    on = !!on;
    if (on === F.open) return;
    if (on) F.skip();
    if (off) off = void off();
    F.flip(() => {
      if (on && F.whole) F.setWhole(false); // numa mudança só: a letra não passa por Tocando a caminho da lista
      F.open = on;
      fx.classList.toggle('open', on);
      cards.hidden = !on;
      F.paintLyr();
      if (on) render(true);
      else cards.replaceChildren();
    });
    if (on)
      off = UI.onBack(() => {
        off = null;
        back();
      });
    F.stir();
  }
  function back() {
    if (!F.open) return false;
    const inside = !!document.activeElement.closest('#fx-cards, .fx-top');
    rise(false);
    if (inside) F.refocus('#fx-queue', '#fx-books', '#fx-back'); // aberta com Q na Coleção ou num encarte, o botão dela não está lá
    return true;
  }
  // O botão "A seguir" e a tecla Q.
  F.ahead = (focus) => {
    rise(true);
    if (focus) ids.length ? focusRow(rowTab) : $('#fx-back').focus({ preventScroll: true });
  };
  $('#fx-queue').addEventListener('click', (e) => F.ahead(!e.detail));

  /* ---------- a lista ---------- */
  V.ordem.bind(cards, { on: () => F.open, paint: () => render(), focus: (n) => (ids.length ? focusRow(Math.min(n, ids.length - 1)) : $('#fx-back').focus({ preventScroll: true })) });
  cards.addEventListener('click', (e) => {
    const c = e.target.closest('.fx-cell');
    if (!c || e.target.closest('.grip')) return;
    const n = +c.dataset.n;
    UI.touched = true;
    setTab(n);
    const side = e.target.closest('.fx-side');
    if (!side) P.playAhead(n);
    else if (side.dataset.side === 'drop') V.ordem.remove(n);
    else UI.aheadMenu(side, n);
  });
  cards.addEventListener('focusin', (e) => {
    const c = e.target.closest('.fx-cell');
    if (c && +c.dataset.n !== rowTab) setTab(+c.dataset.n);
  });
  // O menu da música pelo botão direito, por um toque longo ou pela tecla de menu.
  cards.addEventListener('contextmenu', (e) => {
    const c = e.target.closest('.fx-cell');
    if (!c) return;
    e.preventDefault();
    const r = c.getBoundingClientRect();
    const within = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    UI.aheadMenu(within ? { x: e.clientX, y: e.clientY } : c, +c.dataset.n);
  });
  cards.addEventListener('scroll', grow, { passive: true });
  new ResizeObserver(grow).observe(cards);
  cards.addEventListener('keydown', (e) => {
    const c = e.target.closest('.fx-cell');
    if (!c || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const n = +c.dataset.n;
    const to = { ArrowUp: n - 1, ArrowDown: n + 1, Home: 0, End: ids.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (to < 0) $('#fx-back').focus({ preventScroll: true });
    else if (to < ids.length) focusRow(to);
  });
  // Com o dedo: puxar os botões de Tocando para cima abre a lista, e puxar a lista para baixo, do começo dela, fecha.
  function pull(el, ok, far, run) {
    let at = null;
    el.addEventListener('touchstart', (e) => {
      const f = e.touches[0];
      at = e.touches.length === 1 && !e.target.closest('input, .grip') && ok() ? { x: f.clientX, y: f.clientY } : null;
    }, { passive: true });
    el.addEventListener('touchmove', (e) => {
      if (!at) return;
      const dx = Math.abs(e.touches[0].clientX - at.x);
      const dy = e.touches[0].clientY - at.y;
      if (!ok() || (dx > 14 && dx > Math.abs(dy))) return void (at = null);
      if (dy / far < 1) return;
      at = null;
      run();
    }, { passive: true });
  }
  pull(fx.querySelector('.fx-ctl'), () => !F.open && !fx.classList.contains('folio') && !!P.current, -40, () => F.ahead());
  pull(cards, () => F.open && cards.scrollTop <= 0, 70, back);

  /* ---------- eventos ---------- */
  for (const ev of ['track', 'mode', 'queue']) V.on(ev, () => F.open && !V.ordem.busy() && renderSoon());
  for (const ev of ['library', 'art']) V.on(ev, () => F.open && renderLater());

  F.rio = {
    rise,
    back,
    // O que o ⋯ da lista faz com ela inteira.
    items: () => (F.open && ids.length ? [{ label: 'Salvar como playlist', icon: 'plus', run: () => UI.saveQueue() }, ...(own ? [{ label: 'Limpar a fila', icon: 'x', run: () => UI.clearQueue() }] : [])] : []),
    // O Modo CD fechou: da próxima vez, a lista começa fechada.
    reset() {
      if (off) off = void off();
      F.open = false;
      fx.classList.remove('open');
      cards.hidden = true;
      cards.replaceChildren();
    },
    state: () => ({ open: F.open, cards: F.open ? drawn : 0 }),
  };
})();
