/* Trilha · viagem.js
 * A capa viaja entre as telas da Clássica (versão 2.3): do cartão até o alto do álbum, e do mini player até "Tocando agora". Voltar é o
 * mesmo caminho. As peças do movimento são as de passagens.js, num palco só daqui.
 *
 * A tela nova já está pronta, na rolagem dela, e responde ao toque desde o primeiro instante (ui.js): quem voa é uma cópia da capa,
 * por cima, e o que havia antes se desfaz sobre ela. Se a capa não está à vista nas duas pontas (a página rolada, um cartão fora da
 * tela), as telas só se misturam. Mexer na rolagem, redesenhar a tela ou ir a outra acaba com a viagem na hora.
 */
(() => {
  const V = window.V;
  const { u, ui: UI, passagens: X } = V;
  const { $ } = u;
  const main = $('#main');
  const view = $('#view');
  const np = $('#np');
  const T = X.stage(() => true);
  const curve = X.EVEN;
  const HEAD = '.hero .h-art > :first-child';
  const ART = ':is(.cover, .mosaic, .src-art, .mix-art, .liked-art)';

  // A capa do cartão (ou da linha da Biblioteca) em que está este botão.
  const artOf = (link) => link.closest('.card, .best, .lib-item')?.querySelector(`.art > ${ART}`);
  // As capas que levam a uma tela. A do cartão que a pessoa abriu, onde o foco voltou a ficar, vem antes.
  function artsTo(route) {
    const links = [...view.querySelectorAll(`[data-go="${CSS.escape(route.v)}"]`)].filter((el) => (el.dataset.id ?? '') === String(route.id ?? ''));
    return links.sort((a, b) => (b === document.activeElement) - (a === document.activeElement)).map(artOf).filter(Boolean);
  }
  // Boa parte dela está à vista nesta caixa.
  function seen(el, box) {
    const r = X.rect(el);
    const part = (from, to, a, b) => Math.min(to, b) - Math.max(from, a);
    return !!r.width && part(r.left, r.right, box.left, box.right) > r.width * 0.3 && part(r.top, r.bottom, box.top, box.bottom) > r.height * 0.3;
  }
  function clone(el) {
    const out = X.copy(el);
    out.removeAttribute('id');
    if (out.matches('img')) (out.loading = 'eager'), (out.decoding = 'sync');
    out.dataset.round = getComputedStyle(el).borderRadius;
    return out;
  }
  // Tira da tela o que está à vista, cada parte presa no lugar dela, com as prateleiras onde a pessoa as deixou; de uma grade grande,
  // só as fileiras que se veem. Mudar de lugar a página inteira de uma coleção com centenas de álbuns atrasaria a tela nova. Primeiro
  // lê tudo; só depois mexe. E ela sai sem os ids: a tela nova pode ter uma parte com o mesmo nome (#tracklist).
  function lift(box, home) {
    const page = view.firstElementChild;
    const parts = [...page.children].map((el) => [el, X.rect(el)]).filter(([, r]) => r.width && r.bottom > box.top && r.top < box.bottom);
    const cuts = parts.flatMap(([el]) => (el.matches('.grid') ? [el] : [...el.querySelectorAll('.grid')])).filter((el) => el.childElementCount > 60).map((el) => {
      const cards = [...el.children];
      const cols = getComputedStyle(el).gridTemplateColumns.split(' ').length;
      const top = (row) => X.rect(cards[row * cols]).top;
      // A primeira fileira que começa abaixo desta altura.
      const under = (y) => {
        let [a, b] = [0, Math.ceil(cards.length / cols)];
        while (a < b) {
          const m = (a + b) >> 1;
          if (top(m) > y) b = m;
          else a = m + 1;
        }
        return a;
      };
      const first = Math.max(0, under(box.top) - 1);
      return [el, top(first) - top(0), cards.slice(first * cols, under(box.bottom) * cols)];
    });
    const shelves = [...page.querySelectorAll('.shelf')].filter((el) => el.scrollLeft).map((el) => [el, el.scrollLeft]);
    for (const [el, skip, cards] of cuts) (el.style.paddingTop = skip + 'px'), el.replaceChildren(...cards);
    for (const [el, r] of parts) Object.assign(el.style, { position: 'absolute', left: r.left - box.left + 'px', top: r.top - box.top + 'px', width: r.width + 'px', margin: 0 });
    const flat = page.cloneNode();
    flat.append(...parts.map(([el]) => el));
    for (const el of [flat, ...flat.querySelectorAll('[id]')]) el.removeAttribute('id');
    home.append(flat);
    for (const [el, x] of shelves) el.scrollLeft = x;
  }
  const gone = (el, ms) => T.move(el, [{ opacity: 0 }, { opacity: 0 }], ms);
  // Onde as peças voam: uma camada do tamanho de box, que corta o que passa dela.
  function layer(box, home, cls = '') {
    const el = document.createElement('div');
    el.className = 'air' + cls;
    Object.assign(el.style, { left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px' });
    return T.prop(el, home);
  }
  // A cópia sai do lugar a e pousa no da capa to, que só aparece no fim. No caminho, a imagem de to, maior ou menor, entra por cima
  // da que saiu assim que abre: a troca de uma pela outra não se vê. Cada uma tem os cantos do lugar dela, sem crescer com o tamanho.
  // Devolve quando tudo está pronto para a de verdade aparecer.
  function fly(air, out, a, to, ms) {
    const b = X.rect(to);
    const { borderRadius, boxShadow } = getComputedStyle(to);
    const el = X.at(document.createElement('div'), b, air);
    el.className = 'fly';
    Object.assign(el.style, { borderRadius, boxShadow });
    const over = clone(to);
    over.style.opacity = 0;
    if (/^[\d.]+px$/.test(out.dataset.round)) out.style.borderRadius = (parseFloat(out.dataset.round) * b.width) / a.width + 'px';
    el.append(out, over);
    air.append(el);
    T.move(el, [{ transform: X.onto(a, b) }, { transform: 'none' }], ms, { curve });
    gone(to, ms);
    const imgs = to.matches('img') ? [to] : [...to.querySelectorAll('img')];
    const open = Promise.all(imgs.map((i) => ((i.loading = 'eager'), i.decode()))).catch(() => {});
    void open.then(() => {
      if (!el.isConnected) return;
      T.fade(over, 140);
      T.move(out, [{ opacity: 1 }, { opacity: 0 }], 80, { delay: 140 });
    });
    return Promise.race([open, u.sleep(900)]);
  }

  /* ---------- de uma tela para outra ---------- */
  // Chamada por ui.js antes de a tela trocar. next: a que vem. from: o que a pessoa tocou; back: é uma volta; ahead: é um Avançar.
  // Devolve o que fazer com a nova já pronta. Só há viagem de um cartão para a tela dele e de volta; no resto, a troca é seca.
  const none = () => {};
  function leave(next, { from = null, back = false, ahead = false } = {}) {
    const go = T.begin();
    const was = UI.route;
    const art = go && was && (back ? view.querySelector(HEAD) : from ? artOf(from) : ahead && artsTo(next)[0]);
    if (!art) return none;
    const box = X.rect(main);
    const a = X.rect(art);
    const out = seen(art, box) && clone(art);
    // O que estava na tela não é copiado: sai dela como está.
    const old = document.createElement('div');
    old.className = 'was';
    old.style.width = main.clientWidth + 'px';
    const air = layer(box, main.parentNode);
    air.append(old);
    lift(box, old);
    if (out) art.style.visibility = 'hidden';
    return () => {
      const ends = back ? artsTo(was) : [view.querySelector(HEAD)].filter(Boolean);
      if (!ends.length) return T.stop();
      const at = main.scrollTop;
      const rolled = () => Math.abs(main.scrollTop - at) > 1 && T.stop();
      main.addEventListener('scroll', rolled, { passive: true });
      T.after(() => main.removeEventListener('scroll', rolled));
      T.move(old, [{ opacity: 1 }, { opacity: 0 }], 280, { curve });
      const to = out && ends.find((el) => seen(el, box));
      T.end(null, to && fly(air, out, a, to, back ? 380 : 400));
    };
  }

  /* ---------- do mini player para Tocando agora ---------- */
  const all = () => layer({ left: 0, top: 0, width: innerWidth, height: innerHeight }, document.body, ' over');
  const away = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(60px)' }];
  // show: o que abre a tela (ui.js).
  function rise(show) {
    const go = T.begin();
    const from = $('#bar-art');
    const a = X.rect(from);
    const out = go && a.width && clone(from);
    show();
    if (!go) return;
    const to = $('#np-art');
    const trip = out && X.rect(to).width && fly(all(), out, a, to, 420);
    if (trip) gone(from, 420);
    T.move(np, [away[1], away[0]], 320, { curve });
    T.end(null, trip);
  }
  // hide: o que a fecha. Para o resto do app, ela já está fechada: só continua à vista enquanto desce (.leaving, no app.css), com o
  // verso que estava nela.
  function sink(hide) {
    const go = T.begin();
    const from = $('#np-art');
    const a = X.rect(from);
    const out = go && a.width && clone(from);
    const verse = $('#np-verso');
    const sung = !verse.hidden;
    hide();
    if (!go) return;
    np.classList.add('leaving');
    np.inert = true;
    verse.hidden = !sung;
    T.after(() => {
      np.classList.remove('leaving');
      np.inert = false;
      verse.hidden = true;
    });
    T.move(np, away, 300, { curve });
    const to = $('#bar-art');
    const trip = out && X.rect(to).width && fly(all(), out, a, to, 380);
    if (trip) gone(from, 380);
    T.end(null, trip);
  }

  V.viagem = { leave, rise, sink, stop: T.stop, busy: T.busy };
})();
