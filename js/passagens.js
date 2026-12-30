/* Trilha · passagens.js
 * O que se vê entre uma tela e outra do Modo CD (versão 2.1): a caixa e o encarte, a caixa e o aparelho, o aparelho e o mini
 * player, o verso e a letra inteira, e a troca de um disco por outro. Cada passagem tem ida e volta, com o mesmo caminho. A única
 * só de ida é a caixa que se abre: o CD que toca fica no aparelho (versão 2.4).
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
  const { begin, stop, busy, after, later, move, fade, end, prop } = stage(() => !fx.hidden);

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
  // Uma cópia do disco como ele está agora, para o que sai quando outro entra. A volta em que ele estava não vai junto: em
  // velocidade, quem o mostra é o borrão.
  function disc() {
    const out = document.createElement('span');
    out.className = 'cd-double';
    out.append(copy($('.fx-cd')));
    out.firstChild.style.transform = ''; // o quanto o dedo o puxou é de quem anima
    out.classList.toggle('playing', deck.classList.contains('playing'));
    return out;
  }

  /* ---------- o aparelho e o mini player ---------- */
  // Um caminho em curva do lugar a ao lugar b, num movimento só: os pontos são muitos, e a curva do tempo vale para todos. side: o
  // quanto ele se afasta da reta, em partes da distância. lift: o quanto a peça chega mais perto de quem olha no meio dele.
  function arc(a, b, { side = 0, lift = 0 } = {}) {
    const x = a.left + a.width / 2 - b.left - b.width / 2;
    const y = a.top + a.height / 2 - b.top - b.height / 2;
    const k = a.width / b.width;
    return Array.from({ length: 21 }, (_, i) => {
      const t = i / 20, rest = 1 - t, bow = 2 * t * rest;
      return { transform: `translate(${rest * x + bow * side * y}px,${rest * y - bow * side * x}px) scale(${k ** rest * (1 + lift * Math.sin(Math.PI * t))})` };
    });
  }
  // O disco, o nome e os botões estão nos dois lugares, e são os mesmos: andam de um ao outro. Onde estão agora, para medir antes e
  // depois de a tela trocar. Do nome, a primeira palavra: o resto dele se arruma de outro jeito em cada lugar.
  const KEYS = ['#fx-prev', '#fx-play', '#fx-next'];
  const slab = $('.fx-slab');
  function spots() {
    const word = $('#fx-title .w');
    return {
      mini: fx.matches('.folio, .open'), cd: rect($('.fx-cd')), word: word && rect(word), size: word && parseFloat(getComputedStyle(word).fontSize),
      keys: KEYS.map((s) => rect($(s))), slab: rect(slab), deck: rect(deck)
    };
  }
  // O quanto a luz vira no disco, em graus, com ele a (x, y) px da bandeja. Os leques de um CD apontam para o reflexo da lâmpada, que
  // está acima e um pouco à esquerda.
  const lean = (x, y) => (Math.atan2(-130 - x, 360 + y) - Math.atan2(-130, 360)) * 180 / Math.PI;
  const RINGS = ['::before', '::after']; // a bandeja (app.css, .fx-art)
  const RIDE = 500;
  // was: de onde (spots). O disco é o de verdade, sem parar de girar, e a tela nova já está pronta. false: ele não aparece numa das
  // duas pontas.
  function ride(was) {
    const now = spots();
    if (!was.cd.width || !now.cd.width) return false;
    const down = now.mini;
    // Descendo, ele cai para dentro do cartão; subindo, é o mesmo caminho.
    move($('.fx-cd'), arc(was.cd, now.cd, { side: down ? -.2 : .2 }), RIDE, { curve: EVEN });
    move($('.cd-light'), [{ rotate: '0deg' }, { rotate: '21deg' }], RIDE, { curve: EVEN, back: !down }); // (app.css, .cd-light)
    KEYS.forEach((s, i) => was.keys[i].width && now.keys[i].width && move($(s), [{ transform: onto(was.keys[i], now.keys[i]) }, { transform: 'none' }], RIDE, { curve: EVEN }));
    // O nome anda com a caixa dele, que é quem corta o que passa da linha.
    const type = $('.fx-type'), box = rect(type);
    if (box.width && was.word?.width && now.word?.width) {
      const k = was.size / now.size;
      const x = was.word.left - box.left - (now.word.left - box.left) * k;
      const y = was.word.top + was.word.height / 2 - box.top - (now.word.top + now.word.height / 2 - box.top) * k;
      move(type, [{ transform: `translate(${x}px,${y}px) scale(${k})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], RIDE, { curve: EVEN });
    } else fade($('#fx-title'), 240, { delay: 120 });
    KEYS.forEach((s, i) => !was.keys[i].width && now.keys[i].width && fade($(s), 260, { delay: 160 }));
    for (const el of parts('.fx-sub', '.fx-by', '#fx-lyr', '#fx-none')) fade(el, 240, { delay: down ? 160 : 220 });
    if (down) {
      // A bandeja vazia some embaixo do disco que sai.
      const tray = document.createElement('div');
      tray.className = 'cd-tray';
      move(prop(at(tray, was.deck), fx, $('#fx-book')), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }], 220);
      const rise = [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }];
      for (const el of [slab, ...parts('.fx-loud', '#fx-verso', '#fx-seek')]) move(el, rise, 320, { delay: 40 });
      [...$('#fx-cards').children].slice(0, 12).forEach((el, i) => move(el, [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], 320, { delay: 60 + 30 * i }));
    } else {
      card(was);
      around(300, 160);
      for (const el of parts('#fx-seek', '.fx-times', '.fx-save', '.fx-loud', '#fx-shuffle', '#fx-repeat')) fade(el, 260, { delay: 160 });
    }
    return true;
  }
  // O cartão do mini player, que já não está na tela, se apaga, com o disco que saiu do aparelho (old), se for o caso.
  function card(was, old) {
    const away = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(14px)' }];
    if (was.slab.width) move(prop(at(slab.cloneNode(), was.slab), fx, $('#fx-book')), away, 240);
    if (old) move(prop(at(old, was.cd), fx), away, 240).finished.then(() => old.remove(), () => {});
  }
  // Um grupo sem caixa própria (display: contents, no celular) não se apaga: quem se move são os botões dele.
  const parts = (...sels) => sels.flatMap((s) => [...fx.querySelectorAll(s)]).flatMap((el) => (getComputedStyle(el).display === 'contents' ? [...el.children] : el));
  // A bandeja e o visor, em volta do disco.
  function around(ms, delay) {
    for (const pseudoElement of RINGS) move(deck, [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], ms, { delay, pseudoElement });
    fade($('.cd-display', deck), ms, { delay });
    fade($('.cd-glass', deck), ms, { delay });
  }
  // O que está em volta do disco que sai da caixa. Com ela aberta na frente (box, o lugar dela), a bandeja e o visor esperam; o texto
  // e os controles já aparecem, se não ficarem embaixo dela.
  const SOON = 80;
  function settle(ms, delay, box) {
    around(ms, delay);
    const under = (r) => r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
    // Com o celular deitado, o texto não tem uma caixa só dele: cada linha é uma parte.
    const type = $('.fx-type');
    for (const group of [getComputedStyle(type).display === 'contents' ? [...type.children] : [type], parts('#fx-seek', '.fx-times', '.fx-ctl')]) {
      const soon = !group.some((el) => under(rect(el)));
      for (const el of group) move(el, [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], ms, { delay: soon ? SOON : delay });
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

  V.passagens = { stage, begin, stop, busy, after, later, move, fade, end, rect, onto, prop, at, copy, disc, spots, ride, lean, card, settle, tap, EVEN };
})();
