/* Trilha · verso.js
 * A letra que acompanha a música, em qualquer tela. Só aqui se sabe qual é a letra da música atual e que verso
 * está sendo cantado (V.verso.lines e V.verso.i), e só aqui ela é desenhada, de dois jeitos:
 *   - o rolo: a letra inteira, que anda sozinha com o verso cantado em destaque. Tocar num verso leva a música
 *     até ele; rolar com a roda ou o dedo pausa o acompanhamento por alguns segundos;
 *   - a legenda: só o verso de agora.
 * As duas vivem num espaço de tamanho fixo, que o CSS de cada tela define. Um verso comprido diminui até caber
 * ou, numa linha só, corre para o lado: nunca empurra a capa nem os botões.
 *
 * O relógio é o de quem está na frente (o laço de ui.js ou o de fluxo.js), que chama tick(). Quando a letra
 * chega, muda ou some, sai o evento 'letra', e cada tela arruma o que está em volta.
 */
(() => {
  const V = window.V;
  const LEAD = 0.15; // segundos: o verso acende um pouco antes de ser cantado

  // Linha da letra sincronizada no tempo t (segundos): a última que já começou; -1 antes da primeira.
  // lines vem de L.lyricsOf (ordenada por tempo).
  function lineAt(lines, t) {
    if (!lines || !lines.length) return -1;
    let lo = 0;
    let hi = lines.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid].t <= t) {
        ans = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return ans;
  }

  // id: a música desta letra. lines: os versos com tempo, ou null. text: a letra sem tempos. i: o verso cantado.
  // still: a letra espera no verso em que está (o que ele faz ao voar de uma tela para a outra, em fluxo.js).
  const W = { id: null, lines: null, text: '', i: -1, still: false, lineAt };
  W.at = (t) => lineAt(W.lines, t + LEAD);
  // Milissegundos até o próximo verso acender, no máximo most: até lá, quem está na frente não precisa olhar o relógio.
  W.due = (most) => {
    const next = W.lines && !W.still && W.id === V.player.current && W.lines[W.i + 1];
    return next ? Math.min(most, Math.max(0, (next.t - LEAD - V.player.time()) * 1000)) : most;
  };
  V.verso = W;
  if (typeof document === 'undefined') return; // no Node, só as contas (tests/fluxo.test.mjs)

  const { esc } = V.u;
  const L = V.lib;
  const P = V.player;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const views = [];
  const say = (l) => (l && l.s) || '♪'; // antes do primeiro verso e nos trechos só instrumentais

  /* ---------- a letra da música atual ---------- */
  W.has = () => W.id === P.current && (!!W.lines || !!W.text);
  let turn = 0;
  let seen = null; // a música lida e o que se sabia da letra dela
  const about = (t) => (t ? `${t.lyr || 0} ${JSON.stringify(t.lyrWeb || 0)}` : '');
  async function load() {
    const my = ++turn;
    const t = L.tracks.get(P.current) || null;
    seen = { t, about: about(t) };
    const d = await L.lyricsOf(t);
    if (my !== turn) return;
    W.id = P.current;
    W.lines = (d && d.synced) || null;
    W.text = d && !d.synced ? String(d.text || '').trim() : '';
    W.i = W.at(P.time());
    V.emit('letra', W.id);
    W.paint();
  }
  V.on('track', load);
  V.on('lyrics', (id) => id === P.current && load());
  // A música foi relida (pasta atualizada, músicas chegando de outro aparelho): a letra dela pode ter mudado.
  V.on('library', () => {
    const t = L.tracks.get(P.current) || null;
    if (seen && (t !== seen.t || about(t) !== seen.about)) load();
  });

  W.paint = () => {
    for (const v of views) v.paint();
    W.awake();
  };
  // t: onde a música está ou, no meio de um arrasto, onde o dedo está.
  W.tick = (t = P.time()) => {
    if (!W.lines || W.still || W.id !== P.current) return;
    const i = W.at(t);
    if (i === W.i) return;
    const was = W.i;
    W.i = i;
    for (const v of views) v.sync(was);
  };

  /* ---------- o rolo ---------- */
  // on(): esta caixa está à vista e é da letra. none(música): o que mostrar sem letra. end(música): o que vem
  // depois do último verso. lit(): com ele aberto, a tela do aparelho não apaga sozinha.
  W.rolo = (box, { on, none = () => '', end = () => '', lit = () => false }) => {
    let html = '';
    let root = null; // a letra desenhada (ui.js usa a mesma caixa para a fila e os detalhes)
    let hold = 0; // a pessoa rolou a letra: não acompanhar a música até este instante
    const keep = () => (hold = performance.now() + 4000);
    // Quanto do degradê cada ponta mostra, de 0 a 1: só o que ainda há para rolar daquele lado.
    let fade = '';
    function edges() {
      const [up, down] = [box.scrollTop / 64, (box.scrollHeight - box.clientHeight - box.scrollTop) / 96].map((x) => Math.max(0, Math.min(1, x)).toFixed(2));
      if (fade === (fade = up + down)) return;
      box.style.setProperty('--fade-top', up);
      box.style.setProperty('--fade-end', down);
    }
    const draw = () => {
      const t = L.tracks.get(W.id);
      if (W.lines) return `<div class="lyrics">${W.lines.map((l, i) => `<button type="button" class="ln" data-i="${i}">${esc(say(l))}</button>`).join('')}${end(t)}</div>`;
      return W.text ? `<div class="lyrics plain"><p>${esc(W.text)}</p>${end(t)}</div>` : none(t);
    };
    // O verso cantado fica no alto da caixa, com os próximos embaixo: numa caixa baixa (até 260 px), logo no começo; numa
    // alta, a um terço dela, com os que já passaram à vista. O comprido sobe mais, sem entrar no degradê de cima (.rolo).
    function center(i, quick) {
      const el = root && root.children[i];
      if (!el) return;
      const h = box.clientHeight;
      const at = Math.max(Math.min(80, Math.max(10, h - 250)), Math.min(h - 250, h * 0.34, h * 0.82 - el.offsetHeight));
      box.scrollTo({ top: i ? el.offsetTop - at : 0, behavior: quick || still.matches ? 'auto' : 'smooth' });
    }
    function mark(quick) {
      if (!W.lines) return;
      const at = Math.max(0, W.i);
      const free = !box.contains(document.activeElement); // com o foco nos versos, quem anda é a pessoa
      for (let k = 0; k < W.lines.length; k++) {
        const el = root.children[k];
        el.classList.toggle('on', k === W.i);
        el.classList.toggle('past', k < W.i);
        if (free) el.tabIndex = k === at ? 0 : -1;
      }
      if (performance.now() >= hold) center(at, quick);
    }
    const v = {
      lit: () => on() && lit(),
      paint() {
        if (!on() || W.id !== P.current) return; // a letra da música nova ainda está vindo: fica a de antes
        const next = draw();
        if (next !== html || !root || root.parentNode !== box) {
          box.innerHTML = html = next;
          root = box.firstElementChild;
          box.scrollTop = hold = 0;
        }
        mark(true);
        edges();
      },
      sync() {
        if (!on() || !root || root.parentNode !== box) return;
        mark();
        edges();
      },
    };
    box.addEventListener('click', (e) => {
      const b = e.target.closest('.ln');
      if (!b || !W.lines) return;
      hold = 0;
      const to = W.lines[+b.dataset.i].t;
      P.seek(to);
      W.tick(to);
      mark();
    });
    for (const n of ['wheel', 'touchmove']) box.addEventListener(n, keep, { passive: true });
    box.addEventListener('scroll', edges, { passive: true });
    // Com o mouse, o verso não fica com o foco: na próxima tecla, ganharia o contorno de quem usa o teclado.
    box.addEventListener('mousedown', (e) => e.target.closest('.ln') && e.preventDefault());
    box.addEventListener('keydown', (e) => {
      if (!e.shiftKey && /^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(e.key)) keep();
      const b = e.target.closest('.ln');
      if (!b || e.shiftKey || !/^Arrow(Up|Down)$/.test(e.key)) return;
      e.preventDefault(); // na ponta também: não deixa a caixa rolar por baixo do foco
      const to = e.key === 'ArrowDown' ? b.nextElementSibling : b.previousElementSibling;
      if (!to || !to.matches('.ln')) return;
      b.tabIndex = -1;
      to.tabIndex = 0;
      to.focus({ preventScroll: true });
      center(+to.dataset.i);
    });
    // A caixa mudou de tamanho (a letra acabou de abrir, o celular girou): o verso volta para o lugar dele.
    new ResizeObserver(() => {
      if (!on() || !root || root.parentNode !== box) return;
      if (W.lines && performance.now() >= hold) center(Math.max(0, W.i), true);
      edges();
    }).observe(box);
    views.push(v);
    return v;
  };

  /* ---------- a legenda ---------- */
  // text(): sem tempos, a primeira linha é um atalho para a letra inteira.
  W.legenda = (el, { on, text = () => false }) => {
    const single = el.classList.contains('one');
    const now = Object.assign(document.createElement('span'), { className: 'v-now' });
    el.replaceChildren(now);
    let run = null;
    // A altura que o texto pode usar: a da caixa sem a margem de dentro, que no celular aumenta só a área do dedo.
    const room = (css) => el.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
    function write() {
      if (run) run = void run.cancel();
      const s = W.lines ? say(W.lines[W.i]) : W.text.split(/\r?\n/, 1)[0];
      now.textContent = s;
      now.style.fontSize = '';
      const css = getComputedStyle(el);
      const high = room(css);
      let px = parseFloat(css.fontSize);
      let line = single || high < px * 2.4;
      el.classList.toggle('one', line);
      el.classList.remove('long');
      // O verso comprido diminui até caber; se nem com 14 px couber, vira a linha que corre.
      while (!line && now.offsetHeight > high) px > 14 ? (now.style.fontSize = (px = Math.max(14, px - 1.5)) + 'px') : (line = true);
      // O texto fica centralizado. Só pode subir 0,6 em se houver essa folga embaixo.
      if (!line) return high - now.offsetHeight >= 1.2 * px;
      el.classList.add('one');
      now.style.fontSize = '';
      now.textContent = s.split('\n')[0]; // sem a tradução
      slide();
      return false;
    }
    // Uma linha só: o verso que não cabe corre para o lado enquanto é cantado, e para com a música.
    function slide() {
      const css = getComputedStyle(el);
      const over = now.offsetWidth - (el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight));
      el.classList.toggle('long', over > 0);
      if (over <= 0 || !W.lines || still.matches || !now.animate) return;
      const from = W.i >= 0 ? W.lines[W.i].t : 0;
      const till = W.lines[W.i + 1] ? W.lines[W.i + 1].t : from + 6;
      const ms = Math.min(9, Math.max(1.2, till - from)) * 1000;
      const [a, b] = ['translateX(0)', `translateX(${-Math.ceil(over)}px)`];
      run = now.animate([{ transform: a }, { transform: a, offset: 0.15 }, { transform: b, offset: 0.8 }, { transform: b }], { duration: ms, fill: 'forwards' });
      run.currentTime = Math.min(ms, Math.max(0, P.time() - from) * 1000);
      if (!P.isPlaying()) run.pause();
    }
    V.on('state', () => run && (P.isPlaying() ? run.play() : run.pause()));
    const v = {
      paint() {
        if (on() && W.id !== P.current) return; // a letra da música nova ainda está vindo: fica a de antes
        el.hidden = !on() || !(W.lines || (W.text && text()));
        el.classList.toggle('plain', !W.lines);
        if (!el.hidden) write();
      },
      sync(was) {
        if (el.hidden) return;
        const lift = write();
        if (W.i !== was + 1 || still.matches || !el.animate) return;
        now.animate(lift ? [{ transform: 'translateY(.6em)', opacity: 0 }, { transform: 'none', opacity: 1 }] : [{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
      },
    };
    new ResizeObserver(() => el.hidden || write()).observe(el);
    views.push(v);
    return v;
  };

  // Quem desenha a letra do próprio jeito (o encarte do Modo CD) só pede para ser avisado: paint() quando a letra chega ou
  // muda, sync(anterior) a cada verso novo e lit() para a tela não apagar.
  W.watch = (v) => void views.push(v);

  /* ---------- a tela não apaga com a letra aberta ---------- */
  let lock = null;
  let asking = false;
  const want = () => P.isPlaying() && !document.hidden && !(V.copia && V.copia.dormant) && W.has() && views.some((v) => v.lit && v.lit());
  W.awake = async () => {
    if (!want()) {
      if (lock) lock.release().catch(() => {});
      lock = null;
      return;
    }
    if (lock || asking || !navigator.wakeLock) return;
    asking = true;
    try {
      const l = await navigator.wakeLock.request('screen');
      l.addEventListener('release', () => lock === l && (lock = null));
      lock = l;
    } catch {} // bateria fraca, ou o navegador não deixa: a tela apaga como sempre
    asking = false;
    if (!want()) W.awake();
  };
  Object.defineProperty(W, 'lit', { get: () => !!lock });
  V.on('state', () => W.awake());
  document.addEventListener('visibilitychange', () => W.awake());
})();
