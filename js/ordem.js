/* Trilha · ordem.js
 * "A seguir" que se arruma, igual nas duas interfaces: a fila da Clássica (ao lado e em "Tocando agora") e o rio do
 * Fluxo. A lista é uma só, a de V.player.upcoming(): a fila, que a pessoa montou, e depois dela o resto de onde a
 * música veio. Cada linha ou cartão tem data-n, o lugar dele nessa lista (0 é a próxima a tocar).
 *   - arrastar muda o lugar: com o mouse, de qualquer ponto da linha; com o dedo, pela alça ≡, porque o resto da
 *     linha rola a lista;
 *   - Alt + ↑ ↓ também muda, e Delete tira;
 *   - quem desenha a lista espera enquanto uma música está levantada (busy) e redesenha quando ela pousa.
 */
(() => {
  const V = window.V;
  const { u } = V;
  const P = V.player;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const lists = []; // { box, on, paint, focus, has }
  let up = null; // a música levantada
  let hush = false; // a lista está mudando: quem a desenha espera o fim

  const flat = () => {
    const { queue, next } = P.upcoming(Infinity);
    return queue.concat(next);
  };
  const same = (a, b) => a.length === b.length && a.every((id, i) => id === b[i]);
  // Muda a lista e redesenha na hora, uma vez só: a tecla ou o toque seguinte já encontra a ordem nova na tela.
  function change(fn) {
    hush = true;
    try {
      fn();
    } finally {
      hush = false;
    }
    for (const l of lists) if (l.on()) l.paint();
  }
  // Com o teclado, o foco vai junto. Com o mouse ou o dedo não: a linha ficaria acesa sem ninguém ter pedido.
  const typing = () => {
    const el = document.activeElement;
    return el && el.matches(':focus-visible') && lists.find((l) => l.on() && l.box.contains(el));
  };
  function move(from, to) {
    const l = typing();
    change(() => P.moveAhead(from, to));
    if (l) l.focus(to);
  }
  function remove(n) {
    const l = typing();
    change(() => P.removeAhead(n));
    if (l) l.focus(n);
  }
  // O lugar de agora da música que estava em n (a lista pode ter andado com um menu aberto); -1: não vem mais.
  function where(id, n) {
    const list = flat();
    while (n >= 0 && list[n] !== id) n--;
    return n;
  }

  /* Liga uma lista. box: o elemento que rola; on(): é "A seguir" que está nele agora; paint(): redesenha;
     focus(n): põe o foco na música n (ou na última); has(n): ela está desenhada, ou pode ser. */
  function bind(box, o) {
    lists.push({ box, has: () => true, ...o });
    const l = lists[lists.length - 1];
    const cellOf = (t) => (o.on() && t instanceof Element ? t.closest('[data-n]') : null);
    box.addEventListener('pointerdown', (e) => {
      const el = cellOf(e.target);
      if (!el || up || !e.isPrimary || e.button) return;
      const grip = e.target.closest('.grip');
      if (!grip && (e.pointerType !== 'mouse' || e.target.closest('.x, .fx-side'))) return;
      press(e, l, el);
    });
    // Sem isto, o navegador arrastaria a imagem da capa.
    box.addEventListener('dragstart', (e) => cellOf(e.target) && e.preventDefault());
    // Segurar a alça é arrastar: o menu do toque longo não abre por cima.
    box.addEventListener('contextmenu', (e) => cellOf(e.target) && (up || e.target.closest('.grip')) && (e.preventDefault(), e.stopImmediatePropagation()), true);
    box.addEventListener('keydown', (e) => {
      const el = cellOf(e.target);
      if (!el || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const n = +el.dataset.n;
      const by = e.altKey ? { ArrowUp: -1, ArrowDown: 1 }[e.key] : 0;
      if (!by && (e.altKey || !['Delete', 'Backspace'].includes(e.key))) return;
      e.preventDefault();
      e.stopPropagation();
      if (up) return;
      if (!by) remove(n);
      else if (n + by >= 0 && n + by < flat().length && l.has(n + by)) move(n, n + by);
    });
  }

  // O dedo ou o mouse desceu numa música: com o dedo ela já levanta; com o mouse, só depois de andar um pouco (senão
  // é um clique).
  function press(e, l, el) {
    const { box } = l;
    const n = +el.dataset.n;
    const from = { x: e.clientX, y: e.clientY };
    const at = { ...from };
    let raf = 0;
    // offsetLeft/Top não contam o que está fora do lugar por transform: dá para medir de novo no meio do arrasto.
    const measure = () => {
      up.kids = box.childElementCount;
      up.cells = [...box.querySelectorAll('[data-n]')].map((c) => ({ c, n: +c.dataset.n, x: c.offsetLeft, y: c.offsetTop }));
      up.j = up.cells.findIndex((c) => c.c === el);
      const xs = up.cells.map((c) => c.x);
      const ys = up.cells.map((c) => c.y);
      up.min = { x: Math.min(...xs), y: Math.min(...ys) };
      up.max = { x: Math.max(...xs), y: Math.max(...ys) };
    };
    const lift = () => {
      up = { songs: flat(), scroll: { x: box.scrollLeft, y: box.scrollTop } };
      measure();
      up.to = up.j;
      el.classList.add('lift');
      box.classList.add('moving');
      try {
        box.setPointerCapture(e.pointerId);
      } catch {}
      if (e.pointerType !== 'mouse' && navigator.vibrate) navigator.vibrate(10);
    };
    // Perto da borda para onde se arrasta, a lista rola.
    const push = (p, start, a, z) => {
      const m = Math.min(72, (z - a) / 5);
      const v = p < a + m ? p - a - m : p > z - m ? p - z + m : 0;
      return v * (p - start) > 0 ? v * 0.25 : 0;
    };
    const step = () => {
      raf = 0;
      const b = box.getBoundingClientRect();
      const was = box.scrollLeft + box.scrollTop;
      if (box.scrollHeight > box.clientHeight + 1) box.scrollTop += push(at.y, from.y, b.top, b.bottom);
      if (box.scrollWidth > box.clientWidth + 1) box.scrollLeft += push(at.x, from.x, b.left, b.right);
      if (box.childElementCount !== up.kids) measure(); // o rio montou mais cartões
      const me = up.cells[up.j];
      // Presa ao espaço da lista: numa coluna só anda para cima e para baixo; numa fileira, para os lados.
      const x = u.clamp(me.x + at.x - from.x + box.scrollLeft - up.scroll.x, up.min.x, up.max.x);
      const y = u.clamp(me.y + at.y - from.y + box.scrollTop - up.scroll.y, up.min.y, up.max.y);
      let to = up.j;
      let near = Infinity;
      up.cells.forEach((c, i) => {
        const d = (c.x - x) ** 2 + (c.y - y) ** 2;
        if (d < near) (near = d), (to = i);
      });
      if (to !== up.to) {
        up.to = to;
        up.cells.forEach((c, i) => {
          if (i === up.j) return;
          const k = up.cells[up.j < i && i <= to ? i - 1 : to <= i && i < up.j ? i + 1 : i];
          c.c.style.transform = k === c ? '' : `translate(${k.x - c.x}px, ${k.y - c.y}px)`;
        });
      }
      el.style.transform = `translate(${x - me.x}px, ${y - me.y}px)`;
      if (box.scrollLeft + box.scrollTop !== was) raf = requestAnimationFrame(step);
    };
    const go = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      at.x = ev.clientX;
      at.y = ev.clientY;
      if (!up) {
        if (Math.hypot(at.x - from.x, at.y - from.y) < 6) return;
        if (!el.isConnected || !l.on()) return end(false); // a lista se redesenhou entre apertar e puxar
        lift();
      }
      if (!raf) raf = requestAnimationFrame(step);
    };
    const drop = (ev) => ev.pointerId === e.pointerId && end(ev.type === 'pointerup');
    const esc = (ev) => ev.key === 'Escape' && up && (ev.preventDefault(), ev.stopImmediatePropagation(), end(false));
    const on = { pointermove: go, pointerup: drop, pointercancel: drop, keydown: esc };
    for (const k in on) addEventListener(k, on[k], true);
    function end(ok) {
      for (const k in on) removeEventListener(k, on[k], true);
      if (!up) return;
      if (raf) cancelAnimationFrame(raf), ok && step(), cancelAnimationFrame(raf);
      const { songs, cells } = up;
      const seen = el.getBoundingClientRect();
      let a = n;
      let b = cells[up.to].n;
      for (const { c } of cells) c.style.transform = '';
      el.classList.remove('lift');
      box.classList.remove('moving');
      up = null;
      // O clique que o navegador dispara ao soltar o mouse não é para a música que ficou embaixo dele.
      const eat = (ev) => (ev.preventDefault(), ev.stopPropagation());
      addEventListener('click', eat, true);
      setTimeout(() => removeEventListener('click', eat, true), 50);
      // A música acabou no meio do arrasto: a lista andou, e os lugares são outros. Mudou de outro jeito: nada muda de lugar.
      const now = flat();
      const gone = songs.length - now.length;
      if (gone > 0 && same(now, songs.slice(gone))) (a -= gone), (b = Math.max(0, b - gone));
      else if (!same(now, songs)) ok = false;
      if (!l.on() || a < 0 || a === b) ok = false;
      change(() => ok && P.moveAhead(a, b));
      const land = l.on() && box.querySelector(`[data-n="${ok ? b : a}"]`);
      if (!land || still.matches) return;
      const r = land.getBoundingClientRect();
      land.animate([{ transform: `translate(${seen.left - r.left}px, ${seen.top - r.top}px)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], { duration: 160, easing: 'ease-out' });
    }
    if (e.pointerType !== 'mouse') (e.preventDefault(), lift());
  }

  V.ordem = { bind, move, remove, where, busy: () => !!up || hush };
})();
