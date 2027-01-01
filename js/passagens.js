/* Trilha · passagens.js
 * O que se vê entre uma tela e outra do Modo CD (versão 2.1): a caixa e o encarte, a caixa e o aparelho, o aparelho e o mini
 * player, o verso e a letra inteira, e a troca de um disco por outro. Cada passagem tem ida e volta, com o mesmo caminho. A única
 * só de ida é a caixa que se abre: o CD que toca fica no aparelho (versão 2.4).
 *
 * A tela nova já está pronta e responde ao toque desde o primeiro instante: aqui só se anima, com transform e opacity, o
 * caminho de cada peça até o lugar em que ela já está. As peças da tela que saiu são cópias, que ninguém toca nem lê, e somem
 * no fim. Uma passagem nova encerra a que estava no meio, sem corte (2.8.10): o que já andava parte de onde está, e as cópias dela
 * acabam de se apagar. Com "reduzir movimento", begin() responde false e nada disso corre.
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
  const going = (a) => !!a && a.playState !== 'idle' && a.playState !== 'finished';
  // Um palco: o que corre nele, as peças de cena e o que desfazer no fim. O do Modo CD está aqui; o da Clássica, em viagem.js. O que
  // começa num palco encerra só o que estava no meio nele mesmo. open: se o lugar está à vista. tail: em quantos ms as cópias de uma
  // passagem interrompida se apagam.
  function stage(open, tail = 0) {
    let run = [];
    let props = [];
    let turn = 0;
    let bye = null; // o que desfazer quando a passagem acaba, também no meio

    // soft: outra passagem vem por cima desta. As cópias seguem o caminho delas enquanto se apagam, e as que têm away (o disco que
    // ainda sai da bandeja) vão até o fim dele, se keep.
    function stop(soft = false, keep = false) {
      turn++;
      const stay = soft && keep ? props.filter((el) => el.away && el.isConnected) : [];
      const fading = soft && tail ? props.filter((el) => !stay.includes(el) && !el.brief && el.isConnected) : [];
      const own = new Map(fading.map((el) => [el, []]));
      const on = [];
      for (const a of run) {
        const of = (list) => list.find((el) => el.contains(a.effect.target) || el.veiled?.contains(a.effect.target));
        const el = of(fading);
        if (of(stay)) on.push(a);
        else if (el) own.get(el).push(a);
        else a.cancel();
      }
      for (const el of props) if (!stay.includes(el) && !own.has(el)) el.remove();
      for (const [el, its] of own) fadeOut(el, its);
      run = on;
      props = stay;
      const last = bye;
      bye = null;
      last?.();
    }
    function fadeOut(el, its) {
      if (el.parentNode === deck) loose(el);
      const over = () => {
        for (const a of its) a.cancel();
        el.remove();
      };
      el.animate([{}, { opacity: 0 }], { id: 'resto', duration: tail, fill: 'forwards' }).finished.then(over, over);
    }
    // Encerra a passagem de antes e diz se esta pode correr. Meça os lugares de saída depois disto, menos o do que já andava. hard: sem
    // deixar rastro, para a passagem que retoma a de antes do ponto em que ela estava.
    function begin({ keep = false, hard = false } = {}) {
      const can = !still.matches && !document.hidden && open() && !!fx.animate;
      stop(can && !hard, keep);
      return can;
    }
    // Um toque para pular: o que falta corre em ms, sem corte.
    function hurry(ms) {
      const live = run.filter(going);
      const left = Math.max(0, ...live.map((a) => a.effect.getComputedTiming().endTime - (a.currentTime || 0)));
      if (left > ms) for (const a of live) a.updatePlaybackRate(left / ms);
    }
    // Põe a passagem que acabou de começar no instante ms dela.
    function seek(ms) {
      for (const a of run) a.currentTime = ms;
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
      el.hang?.();
      props.push(el);
      return el;
    }
    return { begin, stop, hurry, seek, busy, after, later, move, fade, end, prop };
  }
  const { begin, stop, hurry, seek, busy, after, later, move, fade, end, prop } = stage(() => !fx.hidden, 150);

  const rect = (el) => el.getBoundingClientRect();
  // Em que fração do tempo uma animação com esta curva chega à fração v do caminho.
  function when([a, b, c, d], v) {
    const on = (p, q, s) => 3 * s * (1 - s) ** 2 * p + 3 * s * s * (1 - s) * q + s ** 3;
    let [low, high] = [0, 1];
    for (let i = 0; i < 24; i++) {
      const s = (low + high) / 2;
      if (on(b, d, s) < v) low = s;
      else high = s;
    }
    return on(a, c, low);
  }
  // O que leva uma peça do lugar b ao lugar a, pelo meio dela.
  const onto = (a, b) => `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${a.width / b.width})`;
  function at(el, r, home = fx) {
    const o = rect(home);
    Object.assign(el.style, { position: 'absolute', left: r.left - o.left + 'px', top: r.top - o.top + 'px', width: r.width + 'px', height: r.height + 'px' });
    return el;
  }
  // A bandeja muda de tamanho e de lugar de uma tela para a outra. Uma cópia que estava nela fica solta na tela, onde estava.
  function loose(el) {
    const o = rect(fx), h = rect(deck);
    if (el.style.left) Object.assign(el.style, { left: parseFloat(el.style.left) + h.left - o.left + 'px', top: parseFloat(el.style.top) + h.top - o.top + 'px' });
    else at(el, h);
    $('#fx-stage').after(el); // depois do disco de verdade: quem procura por .fx-cd acha esse
  }
  // Uma cópia do que está na tela. cloneNode não leva o desenho dos canvas nem espera as capas abrirem.
  function copy(el, but = '') {
    const out = el.cloneNode(true);
    const [from, to] = [el, out].map((x) => x.querySelectorAll('canvas'));
    from.forEach((c, i) => {
      if (but && c.closest(but)) return; // não vai aparecer
      const k = Math.min(1, 640 / (c.width || 1)); // a impressão inteira pesaria no celular
      to[i].width = Math.round(c.width * k);
      to[i].height = Math.round(c.height * k);
      if (to[i].width) to[i].getContext('2d').drawImage(c, 0, 0, to[i].width, to[i].height);
    });
    for (const img of out.querySelectorAll('img')) (img.loading = 'eager'), (img.decoding = 'sync');
    return out;
  }
  // Uma cópia de uma parte que a tela nova também tem (os mesmos ids e nomes) fica à parte da página, com o mesmo CSS: quem procura por
  // um deles acha só o de verdade. host: o lugar dela na tela. Um navegador que não deixa fica sem a da
  // tela inteira (echo).
  let css = null;
  function dye() {
    if (css) return css;
    try {
      const sheet = new CSSStyleSheet(), from = document.styleSheets[0];
      const full = (all, q, to) => `url(${q}${new URL(to, from.href).href}${q})`; // os endereços são os do arquivo, e não os da página
      sheet.replaceSync([...from.cssRules].map((r) => r.cssText).join('\n').replace(/url\(("?)(?!data:|#)([^")]+)\1\)/g, full));
      return (css = [sheet]);
    } catch {
      return null;
    }
  }
  // Ela só entra no host com ele já na página (prop e away chamam hang): posta antes, o WebKit a mede sem o CSS até o quadro seguinte.
  function veil(host, el) {
    host.veiled = el;
    host.hang = () => {
      host.hang = null;
      const root = dye() ? host.attachShadow({ mode: 'closed' }) : host;
      if (css) root.adoptedStyleSheets = css;
      root.append(el);
    };
    return host;
  }
  // A tela de antes, inteira e parada, para se apagar por cima da nova em vez de sumir num corte (2.8.10). but: o que não vai nela,
  // porque anda de uma tela para a outra. show: o que vai, mesmo estando dentro disso. all: com o fundo, para sair do Modo CD.
  function echo({ but = '', show = '', all = false } = {}) {
    if (still.matches || document.hidden || fx.hidden || !fx.animate || !dye()) return null;
    const shown = (el) => getComputedStyle(el).display !== 'none';
    // O que estava no meio de um movimento sai como estava.
    const live = new Set(fx.getAnimations({ subtree: true }).filter((a) => !a.effect.pseudoElement).map((a) => a.effect.target));
    for (const el of live) {
      const { opacity, transform, translate, scale, rotate } = getComputedStyle(el);
      el.dataset.was = `opacity:${opacity};transform:${transform};translate:${translate};scale:${scale};rotate:${rotate}`;
    }
    const out = fx.cloneNode(false);
    out.removeAttribute('id');
    out.classList.add('fx-echo');
    out.classList.toggle('all', all);
    // O que não aparece vai assim mesmo, para o resto ficar no lugar. Da estante, só a caixa: ela pesa, e não empurra ninguém.
    for (const el of fx.children) if (!el.inert && shown(el) && (all || !el.matches('.fx-field, .fx-glow'))) out.append(but && el.id === 'fx-book' && el.matches(but) ? el.cloneNode(false) : copy(el, but));
    for (const el of live) delete el.dataset.was;
    for (const el of out.querySelectorAll('[inert]')) el.remove();
    for (const el of out.querySelectorAll('[data-was]')) el.style.cssText += ';' + el.dataset.was;
    if (but) for (const el of out.querySelectorAll(but)) el.style.visibility = 'hidden';
    if (show) for (const el of out.querySelectorAll(show)) el.style.visibility = 'visible';
    const rolled = ['#fx-cards', '#fx-all', '#cd-print'].map((s) => [out.querySelector(s), $(s, fx)?.scrollTop]).filter(([el, top]) => el && top);
    const host = document.createElement('div');
    host.className = 'fx-veil';
    host.inert = true;
    host.setAttribute('aria-hidden', 'true');
    veil(host, out);
    return { el: out, host, rolled };
  }
  function away({ host, rolled }, ms) {
    fx.after(host);
    host.hang();
    for (const [x, top] of rolled) x.scrollTop = top;
    const over = () => host.remove();
    host.animate([{ opacity: 1 }, { opacity: 0 }], { id: 'eco', duration: ms, easing: 'ease-out', fill: 'forwards' }).finished.then(over, over);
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
      tray(was.deck);
      const rise = [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }];
      for (const el of [slab, ...parts('.fx-loud', '#fx-verso', '#fx-seek')]) move(el, rise, 320, { delay: 40 });
      [...$('#fx-cards').children].slice(0, 12).forEach((el, i) => move(el, [{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }], 320, { delay: 60 + 30 * i }));
    } else {
      card(was);
      around(300, 160, 320); // com a tampa e o visor já na tela, o disco que sobe passaria por baixo deles
      for (const el of parts('#fx-seek', '.fx-times', '.fx-save', '.fx-loud', '#fx-shuffle', '#fx-repeat')) fade(el, 260, { delay: 160 });
    }
    return true;
  }
  // A bandeja vazia some embaixo do disco que sai.
  function tray(r) {
    const el = document.createElement('div');
    el.className = 'cd-tray';
    move(prop(at(el, r), fx, $('#fx-book')), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }], 220);
  }
  // O cartão do mini player, que já não está na tela, se apaga, com o disco que saiu do aparelho (old), se for o caso.
  function card(was, old) {
    const away = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(14px)' }];
    if (was.slab.width) move(prop(at(slab.cloneNode(), was.slab), fx, $('#fx-book')), away, 240);
    if (old) move(prop(at(old, was.cd), fx), away, 240).finished.then(() => old.remove(), () => {});
  }
  // Um grupo sem caixa própria (display: contents, no celular) não se apaga: quem se move são os botões dele.
  const parts = (...sels) => sels.flatMap((s) => [...fx.querySelectorAll(s)]).flatMap((el) => (getComputedStyle(el).display === 'contents' ? [...el.children] : el));
  // A bandeja, em volta do disco, e, aos late ms, o que fica por cima dele: o visor e a tampa.
  function around(ms, delay, late = delay) {
    for (const pseudoElement of RINGS) move(deck, [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], ms, { delay, pseudoElement });
    for (const el of [$('.cd-display', deck), $('.cd-glass', deck)]) fade(el, late > delay ? 220 : ms, { delay: late });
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

  // O CSS das cópias fica pronto com o Modo CD já aberto, e não no primeiro toque.
  V.on('fluxo', (on) => on && (window.requestIdleCallback || setTimeout)(dye));

  V.passagens = { stage, begin, stop, hurry, seek, when, going, busy, after, later, move, fade, end, rect, onto, prop, at, copy, veil, echo, away, disc, spots, ride, lean, tray, card, settle, tap, EVEN };
})();
