/* Trilha · passagens.js
 * O que se vê entre uma tela e outra do Modo CD (versão 2.1): a caixa e o encarte, a caixa e o aparelho, o aparelho e o mini
 * player, o verso e a letra inteira, e a troca de um disco por outro. Cada passagem tem ida e volta, com o mesmo caminho.
 *
 * A tela nova já está pronta e responde ao toque desde o primeiro instante: aqui só se anima, com transform e opacity, o
 * caminho de cada peça até o lugar em que ela já está. As peças da tela que saiu são cópias, que ninguém toca nem lê, e somem
 * no fim. Uma passagem nova encerra a que estava no meio. Com "reduzir movimento", begin() responde false e nada disso corre.
 */
(() => {
  const V = window.V;
  if (typeof document === 'undefined' || !document.getElementById('fx')) return;
  const { $ } = V.u;
  const fx = $('#fx');
  const deck = $('#fx-deck');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const SOFT = [.25, .75, .2, 1]; // sai depressa e pousa devagar
  const EVEN = [.42, .12, .2, 1]; // para o que atravessa a tela
  // Um palco: o que corre nele, as peças de cena e o que desfazer no fim. O do Modo CD está aqui; o da Clássica, em viagem.js. O que
  // começa num palco encerra só o que estava no meio nele mesmo. open: se o lugar está à vista.
  function stage(open) {
    let run = [];
    let props = [];
    let turn = 0;
    let bye = null; // o que desfazer quando a passagem acaba, também no meio

    function stop() {
      turn++;
      for (const a of run) a.cancel();
      for (const el of props) el.remove();
      run = [];
      props = [];
      const last = bye;
      bye = null;
      last?.();
    }
    // Encerra a passagem de antes e diz se esta pode correr. Meça os lugares de saída depois disto.
    function begin() {
      stop();
      return !still.matches && !document.hidden && open() && !!fx.animate;
    }
    // back: a mesma animação ao contrário, com a curva espelhada, para a volta também pousar devagar.
    function move(el, frames, ms, { curve = SOFT, back = false, ...o } = {}) {
      if (!el) return null;
      const [a, b, c, d] = back ? [1 - curve[2], 1 - curve[3], 1 - curve[0], 1 - curve[1]] : curve;
      const it = el.animate(frames, { id: 'passagem', fill: 'both', direction: back ? 'reverse' : 'normal', duration: ms, easing: `cubic-bezier(${a},${b},${c},${d})`, ...o });
      run.push(it);
      return it;
    }
    const fade = (el, ms, o) => move(el, [{ opacity: 0 }, { opacity: 1 }], ms, o);
    // No fim de tudo, as cópias saem e as peças ficam só com o CSS delas. also: outra coisa que tem de acabar antes.
    function end(then, also) {
      const my = turn;
      Promise.all([...run.filter((a) => a.playState !== 'idle').map((a) => a.finished), also]).then(() => {
        if (my !== turn) return;
        stop();
        then?.();
      }, () => {});
    }
    const after = (fn) => (bye = fn);
    const busy = () => run.length > 0;
    // Um instante no meio da passagem, contado do primeiro quadro dela: num celular ocupado, ele demora. Se ela acabar antes,
    // não acontece.
    function later(fn, ms) {
      const my = turn;
      run[0]?.ready.then(() => setTimeout(() => my === turn && fn(), ms), () => {});
    }
    // Uma peça de cena: fora da leitura, do foco e do toque.
    function prop(el, home, before = null) {
      el.setAttribute('aria-hidden', 'true');
      el.inert = true;
      home.insertBefore(el, before);
      props.push(el);
      return el;
    }
    return { begin, stop, busy, after, later, move, fade, end, prop };
  }
  const { begin, stop, after, later, move, fade, end, prop } = stage(() => !fx.hidden);

  const rect = (el) => el.getBoundingClientRect();
  // O que leva uma peça do lugar b ao lugar a, pelo meio dela.
  const onto = (a, b) => `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})`;
  function at(el, r, home = fx) {
    const o = rect(home);
    Object.assign(el.style, { position: 'absolute', left: r.left - o.left + 'px', top: r.top - o.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    return el;
  }
  // Uma cópia do que está na tela. cloneNode não leva o desenho dos canvas nem espera as capas abrirem.
  function copy(el) {
    const out = el.cloneNode(true);
    const [from, to] = [el, out].map((x) => x.querySelectorAll('canvas'));
    from.forEach((c, i) => {
      const k = Math.min(1, 640 / (c.width || 1)); // a impressão inteira pesaria no celular
      to[i].width = Math.round(c.width * k);
      to[i].height = Math.round(c.height * k);
      if (to[i].width) to[i].getContext('2d').drawImage(c, 0, 0, to[i].width, to[i].height);
    });
    for (const img of out.querySelectorAll('img')) (img.loading = 'eager'), (img.decoding = 'sync');
    return out;
  }
  // O disco como ele está agora, também no meio de uma volta.
  function disc() {
    const out = document.createElement('span');
    out.className = 'cd-double';
    out.append(copy($('.fx-cd')));
    out.firstChild.style.transform = ''; // o quanto o dedo o puxou é de quem anima
    out.classList.toggle('playing', deck.classList.contains('playing'));
    return out;
  }

  /* ---------- o aparelho e o mini player ---------- */
  const parts = (...sels) => sels.flatMap((s) => [...fx.querySelectorAll(s)]);
  const RINGS = ['::before', '::after']; // a bandeja (app.css, .fx-art)
  const SOON = 80;
  // O disco encolhe como disco até a miniatura, e o mini player sobe para o lugar dele.
  function shrink(from, was) {
    const to = rect(deck);
    if (!to.width) return end();
    const d = prop(at(was, from), fx);
    move(d, [{ transform: 'none', opacity: 1 }, { transform: onto(to, from), opacity: 1, offset: .88 }, { transform: onto(to, from), opacity: 0 }], 460, { curve: EVEN });
    move($('#fx-art'), [{ opacity: 0 }, { opacity: 0, offset: .8 }, { opacity: 1 }], 440);
    const rise = [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }];
    for (const el of parts('.fx-type', '.fx-main', '.fx-loud', '#fx-verso', '#fx-seek')) move(el, rise, 300, { delay: 60 });
    move(fx, rise, 300, { delay: 60, pseudoElement: '::after' });
    [...$('#fx-cards').children].slice(0, 12).forEach((el, i) => move(el, [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], 320, { delay: 60 + 30 * i }));
    fade($('#cd-body'), 240, { delay: 60 });
    end();
  }
  // E a volta: o disco cresce da miniatura até a bandeja.
  function grow(from) {
    const cd = $('.fx-cd');
    const to = rect(cd);
    if (to.width && from.width) move(cd, [{ transform: onto(from, to) }, { transform: 'none' }], 460, { curve: EVEN });
    settle(240, 140);
    end();
  }
  // O que está em volta do disco, em Tocando. Com uma caixa aberta na frente (box, o lugar dela), a bandeja e o visor esperam;
  // o texto e os controles já aparecem, se não ficarem embaixo dela.
  function settle(ms, delay, box = null) {
    for (const pseudoElement of RINGS) move(deck, [{ opacity: 0 }, { opacity: 1 }], ms, { delay, pseudoElement });
    fade($('.cd-display', deck), ms, { delay });
    const under = (r) => r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
    // Com o celular deitado, o texto não tem uma caixa só dele: cada linha é uma parte.
    const type = $('.fx-type');
    for (const group of [getComputedStyle(type).display === 'contents' ? [...type.children] : [type], parts('#fx-seek', '.fx-times', '.fx-ctl')]) {
      const soon = box && !group.some((el) => under(rect(el)));
      for (const el of group) fade(el, ms, { delay: soon ? SOON : delay });
    }
  }

  /* ---------- a vibração do celular ---------- */
  // Um toque leve quando algo encaixa, e só com o dedo na tela: 8 ms para um CD que passa pelo meio, 20 para o disco que
  // assenta. Quem não quer desliga a vibração ao toque no Android.
  let felt = 0;
  function tap(ms) {
    const now = performance.now();
    if (!navigator.vibrate || now - felt < 45) return;
    felt = now;
    navigator.vibrate(ms);
  }

  V.passagens = { stage, begin, stop, after, later, move, fade, end, rect, onto, prop, at, copy, disc, shrink, grow, settle, tap, EVEN };
})();
