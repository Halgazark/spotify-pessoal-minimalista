/* Trilha · fluxo.js
 * Modo CD: a interface alternativa para ouvir, em tela cheia, por cima da Clássica (que continua igual). São dois lugares:
 *   - Coleção (encarte.js), com um CD em destaque, os encartes e a janela Procurar. Embaixo, o mini player;
 *   - Tocando, com o disco (cd.js), que se arrasta para trocar de faixa, o título, a letra, a barra e os controles.
 * No alto há sempre uma fileira só: onde se está, à esquerda (ou a seta de voltar, dentro de alguma coisa), e procurar e
 * o ⋯ à direita. O ⋯ é o do que está na tela (F.menu): o CD em destaque, a música que toca ou a lista "A seguir" (rio.js).
 *   - o fundo usa as cores da capa, sem deslocamento ou pulsação durante a música;
 *   - a barra segmentada mostra o progresso: clique ou arraste nela para ir a qualquer ponto;
 *   - o título entra palavra por palavra, e a letra acompanha a música (verso.js), sempre embaixo do disco e do
 *     título. O tamanho do disco só depende da janela, nunca da letra;
 *   - sem ninguém mexer, os controles saem de cena e fica só a música.
 * A escolha fica em Ajustes, "Interface ao abrir" (UI.settings.layout: 'classica' ou 'fluxo'), e vale ao abrir o app.
 * Esc e Voltar fecham uma camada por vez. Navegar abre as telas compartilhadas em ui.js.
 *
 * As contas de tempo, cor e título não dependem do DOM e têm teste no Node
 * (tests/fluxo.test.mjs); a tela só é montada no navegador, com o #fx do index.html.
 */
(() => {
  const V = window.V;
  const { u } = V;

  /* ---------- contas (sem DOM) ---------- */
  // A posição é contínua, mesmo entre dois segmentos. Enquanto o áudio abre pode ainda não haver duração.
  const progress = (time, duration) => duration > 0 && Number.isFinite(duration) && Number.isFinite(time) ? u.clamp(time / duration, 0, 1) : 0;
  // As três cores do campo de fundo: a da capa ([r, g, b]) e duas vizinhas no círculo das cores.
  // Capa cinza dá um campo cinza; sem cor de capa, o tom sai do nome (o mesmo do desenho de capa vazia).
  function fieldColors(rgb, name) {
    let h;
    let s;
    let l;
    if (rgb) [h, s, l] = u.rgbToHsl(...rgb);
    else [h, s, l] = [u.hueOf(name || ''), 0.5, 0.55];
    s = s < 0.12 ? 0.06 : u.clamp(s, 0.42, 0.8);
    l = u.clamp(l, 0.42, 0.6);
    const hsl = (hh, dl) => `hsl(${Math.round((((hh % 360) + 360) % 360))} ${Math.round(s * 100)}% ${Math.round((l + dl) * 100)}%)`;
    return [hsl(h, 0), hsl(h + 36, 0.05), hsl(h - 32, -0.04)];
  }
  // Tamanho do título pelo número de letras: curto (s), médio (m) ou longo (l).
  const titleSize = (s) => (s.length <= 16 ? 's' : s.length <= 34 ? 'm' : 'l');
  const F = { on: false, progress, fieldColors, titleSize };
  V.fluxo = F;
  if (typeof document === 'undefined' || !document.getElementById('fx')) return;

  /* ---------- tela ---------- */
  const { $, esc } = u;
  const L = V.lib;
  const P = V.player;
  const UI = V.ui;
  const W = V.verso;
  const X = V.passagens;
  const R = V.ruidos;
  const fx = $('#fx');
  const deck = $('#fx-deck');
  const seek = $('#fx-seek');
  // Só para medir os títulos, sem desenhar na tela.
  const g = document.createElement('canvas').getContext('2d');
  const tip = $('#fx-tip');
  const ctl = $('.fx-ctl', fx);
  const cards = $('#fx-cards');
  const back = $('#fx-back');
  const none = $('#fx-none');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const visual = $('#fx-visual');
  const books = $('#fx-books');
  const disc = $('.fx-cd');
  const light = $('.cd-light', disc);
  const fields = [...fx.querySelectorAll('.fx-field > b')];
  const slab = $('.fx-slab');
  const cd = V.cd(disc);
  const clock = $('.cd-clock');
  const visor = $('#fx-visor');
  const current = () => (P.current && L.tracks.get(P.current)) || null;
  const seen = () => F.on && !UI.cdPage && !document.hidden;
  const folio = () => fx.classList.contains('folio'); // a Coleção está à vista
  const sung = () => fx.classList.contains('lyr-all'); // a letra inteira está à vista: numa música sem letra, ela dá lugar à tela (2.8.12)
  const mini = () => F.open || folio(); // a música que toca está no mini player

  function showVisual() {
    const shelf = UI.settings.visual === 'encarte';
    books.setAttribute('aria-pressed', String(shelf));
    visual.setAttribute('aria-pressed', String(!shelf));
    kick();
  }
  F.visual = (style) => {
    if (style === UI.settings.visual && !whole && !F.open) return;
    if (style === 'encarte') F.skip();
    X.stop(); // o que corria ia para a tela de antes: o disco pararia fora do lugar
    F.encarte?.clearReturn();
    if (whole) setWhole(false);
    if (F.open) F.rio.rise(false);
    UI.settings.visual = style;
    UI.saveSettings();
    showVisual();
    paintLyr();
    stir();
  };
  visual.addEventListener('click', () => (UI.settings.visual === 'tocando' ? F.visual('tocando') : F.encarte.enter()));
  books.addEventListener('click', () => F.encarte.leave());

  // A largura de um nome numa linha, em em (com 2% de folga): o CSS (--one) tira dela o corpo com que ele cabe. A do
  // título é medida de novo quando uma fonte termina de carregar.
  F.wide = (el, s) => {
    g.font = `800 100px ${getComputedStyle(fx).fontFamily}`;
    el.style.setProperty('--w', Math.max(1, (g.measureText(s).width / 100 - 0.035 * s.length) * 1.02).toFixed(2));
  };
  const wide = () => F.wide($('#fx-title'), $('#fx-title').dataset.text || '');
  document.fonts.addEventListener('loadingdone', wide);

  let opener = null; // quem tinha o foco antes de abrir
  let painted; // id da música desenhada no palco (undefined: nada desenhado ainda)
  let fresh = 0; // o nome acabou de mudar
  // As cores da capa entram numa camada do fundo por cima da de antes, que se apaga: só a opacidade anda, e a tela não é pintada
  // de novo a cada quadro.
  let hues = '';
  function tint(colors) {
    if (hues === (hues = colors.join())) return;
    const [now, next] = fields[0].classList.contains('on') ? fields : [...fields].reverse();
    colors.forEach((c, i) => next.style.setProperty('--c' + (i + 1), c));
    next.classList.add('on');
    now.classList.remove('on');
    slab.style.setProperty('--c1', colors[0]);
  }
  /* ---------- palco: disco, título, artistas, cores ---------- */
  function paint({ opening = false } = {}) {
    const t = current();
    const id = t ? t.id : null;
    const was = painted;
    const changed = id !== was;
    painted = id;
    const c = P.ctx;
    // Em Tocando, o disco de outro CD entra no lugar do que sai. No mini player, só muda a impressão, quando ela está pronta; ao abrir
    // o app, a capa pequena faz as vezes dela por um instante. A classe folio só entra no próximo quadro.
    const swap = !opening && changed && was && t && seen() && !mini() && !sung() && !cd.same(t);
    if (!(swap && exchange(t))) cd.label(t, { keep: !opening && mini(), proof: t && (mini() || (opening && UI.settings.visual === 'encarte')) ? UI.cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover }).replace('loading="lazy" decoding="async"', 'decoding="sync"') : '' });
    deck.classList.toggle('loaded', !!t);
    number();
    const title = t ? t.title : L.tracks.size ? 'Nada tocando' : 'Sua biblioteca está vazia';
    const h = $('#fx-title');
    if (h.dataset.text !== title) {
      h.dataset.text = title;
      h.dataset.len = titleSize(title);
      wide();
      // Cada palavra entra um pouco depois da anterior (CSS: .fx-title.new .w). Só quando a música é outra: de volta a
      // Tocando com a mesma, o nome já está lá.
      h.classList.add('new');
      clearTimeout(fresh);
      fresh = setTimeout(() => h.classList.remove('new'), 1700);
      h.innerHTML = title.split(/\s+/).filter(Boolean).map((w, i) => `<span class="w" style="--i:${Math.min(i, 12)}">${esc(w)}</span>`).join(' ');
    }
    const sub = $('#fx-sub');
    if (t) {
      const albumId = L.albumOf.get(t.id);
      // Com o disco girando, a capa só aparece aqui, ao lado do nome que abre o encarte dela.
      const stamp = `<span class="fx-stamp" aria-hidden="true">${UI.cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover })}</span>`;
      const al = t.album && albumId ? ` <span aria-hidden="true">·</span> <a data-go="album" data-id="${esc(albumId)}" tabindex="0" role="link">${stamp}${esc(t.album)}</a>` : '';
      sub.innerHTML = UI.artistLinks(t, 0) + al;
    } else sub.textContent = '';
    $('#fx-by').textContent = t ? L.artistName(t) : '';
    // "A seguir" diz de onde a lista vem, e leva até lá.
    const src = t && c && c.src;
    const page = src && { album: 'album', playlist: 'playlist', artist: 'artista', liked: 'curtidas', mix: 'mix' }[src.type];
    const link = page && UI.resolve(src.type + ':' + src.id); // a playlist pode já não existir
    const name = src && src.name ? esc(src.name) : '';
    $('#fx-from').innerHTML = !name ? '' : 'de ' + (link ? `<a data-go="${page}" data-id="${esc(src.id)}" tabindex="0" role="link">${name}</a>` : `<b>${name}</b>`);
    tint(fieldColors(t ? L.coverColor(L.coverOf(t)) : [242, 85, 90], t ? t.album : ''));
    for (const s of ['#fx-like', '#fx-add']) $(s).disabled = !t;
    fx.classList.toggle('quiet', !t);
    seek.setAttribute('aria-disabled', String(!t));
    lastSrc = c?.src;
    lastPos = c?.pos;
    if (changed) {
      dragging = false;
      tip.hidden = true;
      prime();
    }
    kick();
  }

  // O visor do aparelho usa a numeração do encarte, mesmo ao ouvir em ordem aleatória.
  function number() {
    const badge = $('#fx-track-number');
    const c = P.ctx;
    const i = c?.order[c.pos];
    const ordered = !P.fromQueue && ['album', 'playlist', 'liked', 'mix'].includes(c?.src?.type) && c.ids[i] === P.current;
    const album = L.albums.get(L.albumOf.get(P.current));
    const tracks = ordered ? c.ids : album && !album.loose ? album.tracks : [];
    const pos = ordered ? i : tracks.indexOf(P.current);
    badge.hidden = pos < 0;
    if (!badge.hidden) badge.textContent = 'Faixa ' + two(pos + 1) + ' / ' + two(tracks.length);
    calendar(tracks, pos, ordered);
    face();
    return badge.hidden ? [] : tracks;
  }
  const two = (n) => String(n).padStart(2, '0');

  /* ---------- o visor ---------- */
  // Sete segmentos por algarismo, na ordem abcdefg. Como num aparelho, os apagados também estão lá, quase invisíveis: a cada
  // segundo só troca de classe o traço que acende ou apaga. ; é o : apagado.
  const bars = ['M2 0h7l1 1-1.5 1.5h-6L1 1z', 'M11 1.5 9.5 3v5l1 1 .5-.5z', 'M11 10.5l-.5-.5-1 1v5l1.5 1.5z', 'M2.5 16.5h6L10 18l-1 1H2l-1-1z',
    'M0 10.5l.5-.5 1 1v5L0 17.5z', 'M0 1.5 1.5 3v5L.5 9 0 8.5z', 'M2.5 8.25h6L9.8 9.5l-1.3 1.25h-6L1.2 9.5z'];
  const masks = { 0: 63, 1: 6, 2: 91, 3: 79, 4: 102, 5: 109, 6: 125, 7: 7, 8: 127, 9: 111, '-': 64, ' ': 0, ':': 1, ';': 0 };
  const cell = (d, box) => `<svg viewBox="${box}">${d.map((x) => `<path d="${x}"/>`).join('')}</svg>`;
  const shapes = [cell(bars, '-.5 0 12 19'), cell(['M0 5h2.5v2.5H0zM0 12h2.5v2.5H0z'], '0 0 3 19')];
  function digits(el, value) {
    if (el.dataset.value === value) return;
    const were = [...(el.dataset.value || '')], colon = (c) => +(c === ':' || c === ';');
    el.dataset.value = value;
    if (were.length !== value.length || were.some((c, i) => colon(c) !== colon(value[i]))) el.innerHTML = [...value].map((c) => shapes[colon(c)]).join('');
    [...el.children].forEach((x, i) => [...x.children].forEach((bar, k) => bar.classList.toggle('on', !!(masks[value[i]] & (1 << k)))));
  }
  const write = (el, text) => el.textContent !== text && (el.textContent = text);
  const [what, mark, mode, dial, matrix] = ['#cd-what', '#cd-digits', '#cd-mode', '#cd-dial', '#cd-matrix'].map((x) => $(x));
  // A fileira das faixas: a de agora acesa, e as que já tocaram, apagadas. Com o aleatório, quem diz o que já tocou é a fila. Um
  // disco grande mostra só as que ficam em volta da de agora, sem um elemento por música da biblioteca.
  let reads = { n: 0, pos: -1 };
  let row = '';
  function calendar(tracks, pos, ordered) {
    const n = tracks.length;
    reads = { n, pos };
    const limit = n <= 15 ? 15 : n <= 99 ? 11 : n <= 999 ? 8 : 6;
    const start = u.clamp(pos - (limit >> 1), 0, Math.max(0, n - limit));
    const past = ordered && P.shuffle ? new Set(P.ctx.past) : null;
    let items = '';
    for (let k = start; pos >= 0 && k < Math.min(n, start + limit); k++) {
      const state = k === pos ? 'now' : (past ? past.has(tracks[k]) : k < pos) ? 'off' : '';
      items += `<i class="${state}">${k + 1}</i>`;
    }
    if (row === items) return;
    matrix.innerHTML = row = items;
    matrix.classList.toggle('many', matrix.childElementCount > 11);
  }
  // O tempo que passou ou, com um toque, o que falta, como a tecla TIME de um aparelho. A escolha fica guardada.
  const left = () => !!UI.settings.left;
  // O que o visor diz sobre o disco, em vez da faixa: nada ainda ('off'), que o aparelho o está lendo ('le') ou o que achou nele
  // ('total'). talk.sum são os segundos do CD inteiro.
  let talk = { kind: '', sum: 0 };
  function face() {
    const name = left() ? 'Mostrar o tempo que passou' : 'Mostrar o tempo que falta';
    if (visor.title !== name) visor.title = name;
    const { kind, sum } = talk, { n, pos } = reads;
    write(what, { off: '', le: 'Lendo', total: n === 1 ? 'Faixa' : 'Faixas' }[kind] ?? 'Faixa');
    write(mode, { off: '', le: '', total: 'Tempo total' }[kind] ?? visor.dataset.mode ?? '');
    digits(mark, kind === 'off' ? '  ' : kind === 'total' ? two(n) : kind || pos < 0 ? '--' : two(pos + 1));
    digits(dial, { off: '  ;  ', le: '  :  ', total: sum ? u.fmtTime(sum).padStart(5, '0') : '--:--' }[kind] ?? clock.textContent);
    const badge = $('#fx-track-number');
    visor.setAttribute('aria-label', (badge.hidden ? '' : badge.textContent + ' ') + clock.textContent + '. ' + name);
  }
  visor.addEventListener('click', () => {
    UI.settings.left = !left();
    UI.saveSettings();
    face();
    hush();
    lastSec = -1;
    kick();
  });
  // Um disco novo na bandeja: o visor diz que está lendo, depois quantas faixas e minutos ele tem, e volta à faixa. Tudo isso nos
  // mesmos segmentos, sem mudar de tamanho.
  let saying = 0;
  function say(kind, sum = 0) {
    clearTimeout(saying);
    talk = { kind, sum };
    visor.dataset.say = kind;
    visor.classList.toggle('saying', !!kind);
    face();
  }
  const hush = () => say('');
  function count() {
    const tracks = number();
    say(tracks.length ? 'total' : '', tracks.reduce((n, id) => n + (L.tracks.get(id)?.duration || 0), 0));
  }
  function total() {
    count();
    saying = setTimeout(hush, 1100);
  }

  /* ---------- o fim do CD ---------- */
  // Em Tocando, o fim de um CD inteiro se vê no aparelho: o disco freia, o visor diz o que ele tem, e tocar de novo fica no lugar
  // do verso. A última faixa continua na tela (P.over, em player.js). Nos outros lugares, quem diz é o aviso (ui.js).
  P.ending = (src) => F.on && !UI.cdPage && !mini() && !sung() && ['album', 'playlist', 'liked', 'mix'].includes(src?.type);
  let ended = false;
  function finish() {
    if (ended === P.over) return;
    ended = P.over;
    hush();
    if (ended) {
      saying = setTimeout(count, 760); // o tempo de ele parar
      R.play('freia');
      R.play('laser', .62, 4);
    }
    $('#fx-live').textContent = ended ? 'O CD terminou.' : '';
    paintLyr();
  }

  /* ---------- a troca do disco ---------- */
  // O que tocava sai por um lado e o outro entra pelo outro, quando a impressão dele está pronta: quem olha nunca vê um disco
  // sem nada impresso. Entre duas músicas do mesmo CD, ele continua na bandeja.
  let seating = false; // ainda entrando: só gira depois de assentar, com a tampa fechada
  let reading = false; // a música espera o aparelho ler o disco (P.waiting): ele já gira, e o visor diz o que achou
  F.READ = 620; // ms: LENDO e, depois, as faixas e os minutos

  /* A tampa transparente, com a dobradiça no alto da bandeja (2.7). Fica em pé enquanto o disco chega ou sai, desce depois que ele
     assenta, e só então ele gira. Em pé, vem na direção de quem olha. Parada, não tem animação nem estilo nenhum.
     A janela refletida nela (o i de dentro) é a mesma das caixas da Coleção, no mesmo lugar: só aparece com a tampa quase
     deitada, e por isso escorrega para o lugar no fim da descida. */
  const lid = (() => {
    const glass = $('.cd-glass', deck), pane = glass.firstElementChild;
    const UP = 82, FALL = 250, REST = 130; // graus; ms até encostar e, depois, até parar de balançar
    let far = 1700; // de onde se olha: 5 tampas, para ela não crescer demais em pé
    let now = null; // o que corre: { runs, at (a hora de cada ângulo), then, t }
    let deg = 0;
    const tilt = (d) => (d ? { transform: `perspective(${far}px) rotateX(${d.toFixed(2)}deg)` } : { transform: 'none' });
    const shine = (d) => ({ translate: `0 ${(-46 * Math.min(1, Math.abs(d) / 40)).toFixed(2)}%` });
    // Encerra o que corre, e diz em que ângulo a tampa estava. O que esperava por ela acontece já, a não ser que drop.
    function halt(drop) {
      const it = now;
      if (!it) return deg;
      now = null;
      const d = it.at(it.runs[0]?.currentTime || 0);
      for (const a of it.runs) a.cancel();
      clearTimeout(it.t);
      if (!drop) it.then?.();
      return d;
    }
    function pose(d) {
      deg = d;
      glass.style.transform = d ? tilt(d).transform : '';
      pane.style.translate = d ? shine(d).translate : '';
    }
    // at(ms): o ângulo em cada instante. then: aos hit ms.
    function run(at, ms, hit, then, end) {
      pose(end);
      const n = Math.ceil(ms / 12), path = Array.from({ length: n + 1 }, (_, i) => at(i / n * ms));
      const o = { duration: ms, id: 'tampa' };
      const it = now = { runs: [glass.animate(path.map(tilt), o), pane.animate(path.map(shine), o)], at, then, t: 0 };
      it.runs[0].ready.then(() => now === it && (it.t = setTimeout(() => ((it.then = null), then?.()), hit)), () => {});
      it.runs[0].finished.then(() => now === it && ((now = null), it.then && (clearTimeout(it.t), then())), () => {});
    }
    const can = () => seen() && !mini() && !reduce.matches && !!glass.animate;
    const see = () => (far = Math.round((glass.offsetWidth || 345) * 5));
    return {
      FALL,
      // Já em pé, sem movimento: ela chega à tela junto com a bandeja.
      stand() {
        halt(true);
        if (!can()) return pose(0);
        see();
        pose(UP);
      },
      open(ms = 180) {
        const from = halt(true);
        if (!can()) return pose(0);
        if (!from) see();
        run((t) => from + (UP - from) * (1 - (1 - Math.min(1, t / ms)) ** 3), ms, ms, null, UP);
      },
      // Cai cada vez mais depressa, encosta, volta um grau e para. then: quando encosta.
      shut(wait = 0, then) {
        const from = halt(true);
        if (!can() || from < .5) return void (pose(0), then?.());
        const fall = Math.max(110, FALL * Math.sqrt(from / UP)), hop = 1.7 * from / UP;
        run((t) => {
          const p = (t - wait) / fall, q = (t - wait - fall) / REST;
          return p <= 0 ? from : p < 1 ? from * (1 - p ** 2.1) : q < 1 ? hop * Math.sin(Math.PI * q) * (1 - q) : 0;
        }, wait + fall + REST, wait + fall, then, 0);
      },
      // Na mão: x, de 0 a 1, é o quanto ela já abriu.
      lift(x) {
        if (!halt() && x) see();
        pose(UP * Math.min(1, x));
      },
      // Puxada de lado junto com o disco, que só cede um pouco. back: volta com ele.
      nudge(x, back) {
        const from = glass.style.translate;
        glass.style.translate = x ? x + 'px 0' : '';
        if (back && from) glass.animate([{ translate: from }, { translate: '0 0' }], back);
      },
      get deg() { return now ? now.at(now.runs[0].currentTime || 0) : deg; }
    };
  })();
  F.LID = 90 + lid.FALL; // ms, do disco assentado à tampa fechada
  // O disco que a pessoa tirou da caixa (encarte.js) está a caminho da bandeja, ou assentou nela.
  F.seat = (on) => {
    seating = true;
    if (on) {
      lid.stand();
      if (P.waiting) (reading = true), say('off'); // apagado, até haver o que ler
      return kick();
    }
    if (P.waiting - performance.now() > 420) R.play('tampa', (F.LID - 60) / 1000);
    lid.shut(P.waiting ? 90 : 0, () => {
      seating = false;
      kick();
      if (!P.waiting) return;
      reading = true;
      say('le');
      saying = setTimeout(total, F.READ);
      // O motor e a lente somem antes da primeira nota. Se a cena atrasou, soa o que ainda couber.
      const left = (P.waiting - performance.now()) / 1000 - .2;
      if (left > .3) {
        R.play('giro', 0, Math.min(1, left));
        R.play('laser', .12);
      }
      if (left > .54) R.play('laser', .42, 3);
    });
    kick();
  };
  // A impressão da música de agora, do começo, sem deixar à vista a do disco de antes.
  F.relabel = () => cd.label(current(), { changed: true });
  // Sem esperar mais. Um toque em qualquer lugar pula a leitura, e sair de Tocando também. Um botão faz o que ele faz, e a
  // música entra junto.
  // Sair com o CD no fim é tirar o fim da tela.
  F.skip = () => (P.waiting ? P.play() : P.rewind());
  document.addEventListener('click', (e) => {
    if (!P.waiting) return;
    const own = e.detail < 2 && e.target.closest('button, a, input, [role="link"]');
    if (own && !own.matches('#fx-play, #fx-visor')) return void setTimeout(F.skip);
    e.preventDefault();
    e.stopPropagation();
    if (e.detail > 1) return; // o segundo de um toque duplo em Ouvir não pula nada
    X.hurry(SKIP);
    P.play();
  }, true);
  const SKIP = 220; // ms: o que falta da cena de Ouvir, depois de um toque para pular
  let lastSrc = null; // de onde vinha a música de antes, e em que ponto da lista: diz o lado por que o disco entra
  let lastPos = 0;
  // A impressão do próximo disco já vai ficando pronta.
  const prime = u.debounce(() => {
    const next = L.tracks.get(P.peek(1));
    if (next && seen() && !reduce.matches && !cd.same(next)) V.cd.prepare(V.rotulo.playing(next)).catch(() => {});
  }, 2500);
  // Com toques seguidos, uma troca começa no meio da outra, e ninguém pula de lugar (2.8.10): o disco que ainda saía continua a sair, o
  // que entrava sai de onde está, e o que nem apareceu não aparece. Se quem volta é o que ainda estava saindo, ele volta dali.
  // false: a troca não se anima.
  const spot = (el) => {
    const { transform, opacity } = getComputedStyle(el);
    return { x: new DOMMatrix(transform).e, seen: +opacity };
  };
  let outs = []; // os discos que ainda saem da bandeja
  let since = 0; // quando o primeiro deles saiu
  function exchange(t) {
    const c = P.ctx;
    const dir = slide?.dir || (c && c.src === lastSrc && c.pos < lastPos ? -1 : 1);
    const { x, seen: there } = spot(disc); // antes de encerrar a troca de antes
    if (!X.begin({ keep: true })) return false;
    const byHand = slide?.touch;
    const far = Math.min(innerWidth * .96, deck.clientWidth * 1.5);
    const at = performance.now();
    outs = outs.filter((el) => el.isConnected);
    if (!outs.length) since = at;
    const same = outs.find((el) => el.away === cd.keyOf(t) && spot(el).seen > .05);
    // A tampa abre antes de ele sair. Com o dedo, ou no meio de outra troca, já está aberta.
    const lead = x || outs.length || lid.deg > 40 ? 0 : 80;
    lid.open();
    // O outro espera este deixar o meio: quase nada, se ele já vinha de lado.
    let hold = Math.max(0, since + 250 - at);
    if (there > .05) {
      const old = X.prop(X.disc(), deck);
      old.away = cd.key;
      outs.push(old);
      X.move(old, [{ transform: `translateX(${x}px)`, opacity: there }, { opacity: 1, offset: .6 }, { transform: `translateX(${-dir * far}px)`, opacity: 0 }], 340, { delay: lead, curve: x ? [.2, .6, .5, 1] : [.5, .05, .8, .6] });
      hold = lead + 170 - 130 * Math.min(1, Math.abs(x) / (deck.clientWidth * .28));
    }
    const away = { transform: `translateX(${dir * far}px)`, opacity: 0 };
    const wait = X.move(disc, [away, away], 900);
    const ready = cd.label(t);
    seating = true;
    reading = false;
    say('le');
    X.after(() => {
      hush();
      lid.shut(40, () => {
        seating = false;
        kick();
      });
    });
    let done = false;
    const enter = () => {
      if (done || wait.playState === 'idle') return;
      done = true;
      const back = same?.isConnected && spot(same);
      const from = back ? back.x : dir * far;
      for (const a of same?.getAnimations() || []) a.cancel();
      same?.remove();
      X.move(disc, [{ transform: `translateX(${from}px)`, opacity: back ? back.seen : 0 }, { opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }], 440, { curve: [.2, .8, .25, 1] });
      X.move(light, Array.from({ length: 9 }, (_, i) => ({ rotate: X.lean(from * (1 - i / 8), 0) + 'deg' })), 440, { curve: [.2, .8, .25, 1] });
      wait.cancel();
      X.end(() => {
        total();
        if (byHand) X.tap(20);
      });
    };
    // Uma impressão que demora (a foto do disco ainda está abrindo) não segura a troca por mais de meio segundo.
    void Promise.race([ready, u.sleep(600)]).then(() => u.sleep(same ? 0 : Math.max(0, hold - (performance.now() - at)))).then(enter);
    return true;
  }
  for (const ev of ['queue', 'mode']) V.on(ev, () => F.on && (number(), prime()));

  /* ---------- arrastar só o CD, sem deslocar o visor ---------- */
  let slide = null;
  function slideTo(dx) {
    const s = slide;
    const dir = dx < 0 ? 1 : -1;
    if (dir !== s.dir) {
      s.dir = dir;
      const next = P.peek(dir);
      s.canMove = !!next;
      s.other = !!next && !cd.same(L.tracks.get(next));
    }
    // No limite da fila, o disco oferece resistência. Se o próximo é outro disco, este sai com o dedo; se é uma faixa do mesmo
    // CD, ele só cede um pouco e volta.
    s.dx = s.canMove ? dx : dx * .25;
    if (reduce.matches || s.held) return;
    const x = s.other ? dx : s.w * .16 * Math.tanh(s.dx / s.w * 2);
    disc.style.transform = `translateX(${x}px)`;
    // Para um disco sair, a tampa abre com o dedo. Quando ele só cede, ela vai junto, fechada.
    lid.lift(s.other ? Math.abs(x) / (s.w * .15) : 0);
    lid.nudge(s.other ? 0 : x);
    light.style.rotate = X.lean(x, 0) + 'deg'; // fora do lugar, o disco pega a luz por outro lado
  }
  deck.addEventListener('pointerdown', (e) => {
    if ((slide && slide.on) || mini() || e.button !== 0 || !e.isPrimary || e.target.closest('.cd-display')) return;
    slide = { pid: e.pointerId, x: e.clientX, y: e.clientY, w: deck.clientWidth, track: P.current, on: false, dx: 0, dir: 0, hist: [], calm: wasIdle || UI.stray(e), touch: e.pointerType !== 'mouse' };
  });
  deck.addEventListener('pointermove', (e) => {
    const s = slide;
    if (!s || e.pointerId !== s.pid) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (!s.on) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) return void (slide = null);
      if (Math.abs(dx) < 8 || !P.current) return;
      s.on = true;
      s.held = seating || X.busy(); // um disco ainda chega: o gesto vale, mas não tira esse do caminho nem fecha a tampa nele
      try {
        deck.setPointerCapture(e.pointerId);
      } catch {}
    }
    s.hist.push([e.timeStamp, dx]);
    if (s.hist.length > 5) s.hist.shift();
    slideTo(dx);
  });
  function slideEnd(e, ok) {
    const s = slide;
    if (!s || e.pointerId !== s.pid) return;
    if (!s.on) {
      slide = null;
      if (ok && !s.calm && !P.waiting) rest(true);
      return;
    }
    const [t0, d0] = s.hist[0];
    const [t1, d1] = s.hist[s.hist.length - 1];
    const speed = t1 > t0 && e.timeStamp - t1 < 90 ? (d1 - d0) / (t1 - t0) : 0; // px por ms, no fim do gesto
    const enough = Math.abs(s.dx) > s.w * 0.28 || (Math.abs(speed) > 0.45 && Math.abs(s.dx) > 20 && Math.sign(speed) === Math.sign(s.dx));
    // A música acabou com o dedo no disco: a troca que ele pedia já aconteceu.
    if (ok && enough && s.canMove && s.track === P.current && P.peek(s.dir)) {
      if (s.dir > 0) P.next();
      else P.prev(true);
    }
    const from = disc.style.transform, lit = light.style.rotate;
    disc.style.transform = light.style.rotate = '';
    if (from && !seating && !reduce.matches && disc.animate) {
      const o = { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' };
      disc.animate([{ transform: from }, { transform: 'none' }], o);
      light.animate([{ rotate: lit }, { rotate: '0deg' }], o);
      lid.nudge(0, o);
      lid.shut(150);
    } else lid.nudge(0);
    slide = null;
  }
  // No documento: sem ter arrastado, o mouse pode soltar o botão fora da capa.
  document.addEventListener('pointerup', (e) => slideEnd(e, true));
  document.addEventListener('pointercancel', (e) => slideEnd(e, false));

  /* ---------- posição na música ---------- */
  let lastAt = -1;
  let lastSec = -1;
  let lastDur = -1;
  let dragging = false;
  let dragBy = null; // o dedo (ou o mouse) que arrasta: outro que encoste na barra não conta
  let dragFrac = 0;
  let dragOf = null; // a música em que o arrasto começou
  let dragAt = null; // no toque: onde o dedo encostou, enquanto não se sabe se é mesmo um arrasto de lado

  let unseen = false; // a música tocava com o disco fora da tela: ele volta já girando, e não parado
  document.addEventListener('visibilitychange', () => {
    if (seen()) return kick();
    unseen = F.on && P.isPlaying();
    cd.freeze();
  });
  // Compatibilidade: uma faixa removida leva consigo o desenho guardado até a 2.1.
  V.on('removed', (list) => {
    V.store.delMany('kv', list.map((t) => 'onda:' + t.id)).catch(() => {});
  });

  /* ---------- relógio, barra, CD e letra ---------- */
  const pace = u.pacer((now) => {
    if (!F.on || UI.cdPage) return;
    let busy = false;
    const dur = P.duration();
    const elapsedTime = P.time();
    const cur = dragging ? dragFrac * dur : elapsedTime;
    // Uma só medida para a barra do aparelho e o traço do mini player. Só o desenho é arredondado.
    const at = Math.round(progress(cur, dur) * 4096);
    if (at !== lastAt) seek.style.setProperty('--at', String((lastAt = at) / 4096));
    const sec = Math.floor(cur);
    if (sec !== lastSec || dur !== lastDur) {
      lastSec = sec;
      lastDur = dur;
      const elapsed = u.fmtTime(cur);
      clock.textContent = left() && dur ? '-' + u.fmtTime(Math.floor(dur) - sec).padStart(5, '0') : elapsed.padStart(5, '0');
      face();
      $('#fx-cur').textContent = elapsed;
      $('#fx-dur').textContent = u.fmtTime(dur);
      seek.setAttribute('aria-valuemax', String(Math.round(dur)));
      seek.setAttribute('aria-valuenow', String(Math.min(Math.round(cur), Math.round(dur))));
      seek.setAttribute('aria-valuetext', `${u.fmtTime(cur)} de ${u.fmtTime(dur)}`);
    }
    const playing = P.isPlaying() || (reading && !seating);
    deck.classList.toggle('playing', playing);
    const state = P.over ? 'Fim' : playing || P.isOn() ? 'Tocando' : 'Pausa'; // uma música que ainda abre não está em pausa
    if (visor.dataset.mode !== state) (visor.dataset.mode = state), face();
    // O disco gira onde estiver, na bandeja ou no mini player. Na letra inteira, ele não aparece.
    if (painted && !document.hidden && !sung() && !reduce.matches) {
      if (cd.frame(now, playing && !seating, elapsedTime, unseen)) busy = true;
      unseen = false;
    } else {
      cd.freeze();
      unseen = playing;
    }
    W.tick(cur); // no meio de um arrasto, a letra mostra o verso daquele ponto
    // Só o disco que parte ou freia e o arrasto pedem todos os quadros: girando, ele anda sozinho (cd.js).
    if (document.hidden) return;
    if (busy || dragging) pace.run();
    // O traço do mini player é curto: ele só acorda a tela quando já andou um ponto. O verso continua a mudar na hora dele.
    else if (playing) pace.later(W.due(mini() ? u.clamp(dur * 1000 / 360, 100, 500) : 100));
  });
  const kick = () => F.on && !UI.cdPage && pace.run();

  /* ---------- arrastar, apontar e teclado na barra ---------- */
  const fracAt = (e) => {
    const r = seek.getBoundingClientRect();
    return progress(e.clientX - r.left, r.width);
  };
  // A dica: o tempo daquele ponto e, com letra sincronizada, o verso cantado ali.
  function showTip(frac) {
    const dur = P.duration();
    if (!P.current || !dur) return (tip.hidden = true);
    seek.style.setProperty('--point', String(frac));
    tip.hidden = false;
    tip.textContent = u.fmtTime(frac * dur);
    // O verso daquele ponto. No meio de um arrasto, a letra que está na tela já o mostra.
    const i = W.id === P.current && !(dragging && lyrOn) ? W.at(frac * dur) : -1;
    tip.dataset.line = i >= 0 ? W.lines[i].s : '';
    const half = tip.offsetWidth / 2;
    tip.style.left = u.clamp(frac * seek.clientWidth, half, Math.max(half, seek.clientWidth - half)) + 'px';
  }
  seek.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || dragging || !P.current || !P.duration()) return;
    e.preventDefault();
    seek.focus({ preventScroll: true });
    try {
      seek.setPointerCapture(e.pointerId);
    } catch {}
    dragging = true;
    dragBy = e.pointerId;
    dragOf = P.current;
    dragAt = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null;
    dragFrac = fracAt(e);
    showTip(dragFrac);
    kick();
  });
  seek.addEventListener('pointermove', (e) => {
    if (dragging && e.pointerId !== dragBy) return;
    if (dragging && dragAt) {
      const dx = Math.abs(e.clientX - dragAt.x);
      const dy = Math.abs(e.clientY - dragAt.y);
      if (dy > 24 && dy > 2 * dx) return endDrag(false); // deslizou para cima ou para baixo: não era para mexer na música
      if (dx > 12) dragAt = null;
    }
    const f = fracAt(e);
    if (dragging) dragFrac = f;
    if (dragging || e.pointerType === 'mouse') showTip(f);
  });
  const endDrag = (commit) => {
    if (!dragging) return;
    dragging = false;
    // A música acabou no meio do arrasto: o ponto escolhido era da anterior, e não da que entrou.
    if (commit && dragOf === P.current) P.seek(dragFrac * P.duration());
    tip.hidden = true;
    kick();
  };
  seek.addEventListener('pointerup', (e) => e.pointerId === dragBy && endDrag(true));
  seek.addEventListener('pointercancel', (e) => e.pointerId === dragBy && endDrag(false));
  seek.addEventListener('lostpointercapture', (e) => e.pointerId === dragBy && endDrag(true));
  seek.addEventListener('pointerleave', () => {
    if (!dragging) tip.hidden = true;
  });
  seek.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !P.current) return; // com Shift: o volume e as faixas (app.js)
    const dur = P.duration();
    const d = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -30, PageUp: 30 }[e.key];
    let to = null;
    if (d) to = P.time() + d;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End' && dur) to = dur - 0.5;
    if (to == null) return;
    e.preventDefault();
    tip.hidden = true;
    P.seek(u.clamp(to, 0, dur || 0));
    kick();
  });
  reduce.addEventListener('change', () => {
    kick();
  });
  /* ---------- letra (verso.js) ---------- */
  // Só o verso atual, embaixo do título ou no mini player. Tocar nele abre a letra inteira no lugar do disco.
  const tight = matchMedia('(max-width: 759px), (max-height: 560px) and (orientation: landscape)');
  let lyrOn = true;
  let whole = false;
  let offWhole = null;
  const all = $('#fx-all');
  // As legendas antes da letra inteira: uma que ainda ocupa o lugar dela faz o verso parar na altura errada (2.8.10).
  W.legenda($('#fx-lyr'), { text: () => true, on: () => F.on && !UI.cdPage && !whole && lyrOn && !mini() && !P.over });
  const caption = W.legenda($('#fx-verso'), { on: () => F.on && !UI.cdPage && !whole && lyrOn && mini() && !fx.classList.contains('reading') });
  W.rolo(all, { on: () => F.on && !UI.cdPage && !F.open && whole, lit: () => tight.matches || !UI.FINE || !!document.fullscreenElement });
  // Em Letras só o papel mostra os versos. O mini player fica compacto enquanto se folheia o encarte, e as peças dele deslizam.
  F.reading = on => {
    if (fx.classList.contains('reading') === on) return;
    const parts = [slab, ...['.fx-stage', '.fx-main', '#fx-seek', '.fx-loud'].map((s) => $(s, fx))];
    const slides = F.on && !flipping && mini() && !reduce.matches && !document.hidden && !!fx.animate;
    const was = slides && parts.map((el) => el.getBoundingClientRect());
    fx.classList.toggle('reading', on);
    caption.paint();
    if (!slides) return;
    parts.forEach((el, i) => {
      const a = was[i], b = el.getBoundingClientRect();
      if (!a.height || !b.height || Math.abs(a.top - b.top) < 1) return;
      const from = el === slab ? `scaleY(${a.height / b.height})` : `translateY(${a.top - b.top}px)`; // o cartão só estica para cima
      el.animate([{ transform: from, transformOrigin: '50% 100%' }, { transform: 'none', transformOrigin: '50% 100%' }], { id: 'flip', duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
    if (!on) $('#fx-verso').animate([{ opacity: 0 }, { opacity: 1 }], { id: 'flip', duration: 260, delay: 80, fill: 'backwards' });
  };
  // No toque a barra de dois pixels só informa o progresso. Em Tocando, volta a aceitar arrasto e teclas.
  const touch = matchMedia('(hover: none)');
  function seekRole() {
    const passive = touch.matches && mini();
    seek.tabIndex = passive ? -1 : 0;
    seek.setAttribute('role', passive ? 'progressbar' : 'slider');
  }
  touch.addEventListener('change', seekRole);
  function paintLyr() {
    const has = W.has();
    // Numa música sem letra, a letra inteira dá lugar à tela de baixo. Em Tocando, ela volta com a próxima que tiver. Na Coleção, não:
    // a pessoa já pode estar num encarte, e a letra se abriria por cima dele (2.8.12).
    if (whole && !has && W.id === P.current && UI.settings.visual === 'encarte') whole = false;
    const open = F.on && has && whole;
    if (open && !sung() && !flipping) X.stop(); // o disco que trocava: a letra chegou por cima dele
    const show = has && lyrOn && !open;
    all.hidden = F.open || !open;
    // Voltar (Android) fecha a letra só enquanto ela está à vista (a próxima música pode não ter letra).
    if (open && !offWhole) offWhole = UI.onBack(() => setWhole(false));
    else if (!open && offWhole) offWhole = void offWhole();
    fx.classList.toggle('with-lyr', show);
    fx.classList.toggle('lyr-all', open);
    F.encarte?.show(F.on && UI.settings.visual === 'encarte' && !F.open && !open);
    seekRole();
    // Sem letra, no lugar dela fica o que dá para fazer: procurar por ela, escolher um CD ou trazer as primeiras músicas.
    const t = current();
    const say = P.over ? 'O CD terminou. ' : t ? !has && V.letras.stateOf(t) && V.letras.whyNot(t) : L.tracks.size ? 'Escolher um CD' : 'Adicionar músicas';
    none.hidden = !say;
    if (none.firstChild?.data !== say) none.textContent = say || '';
    if (P.over && !none.lastElementChild) none.insertAdjacentHTML('beforeend', '<b>Tocar de novo</b>');
    none.classList.toggle('over', P.over);
    none.classList.toggle('btn', !t);
    none.classList.toggle('primary', !t);
    if (t || L.tracks.size) delete none.dataset.act;
    else none.dataset.act = 'add-menu';
    W.paint();
  }
  none.addEventListener('click', () => {
    if (P.over) P.play(), refocus('#fx-play');
    else if (P.current) V.letras.ask(P.current);
    else if (!none.dataset.act) F.encarte.leave();
  });
  // Abre ou fecha a letra inteira.
  function setWhole(on) {
    on = !!on;
    if (whole === on) return;
    if (on) F.skip();
    const go = () => {
      if (on && F.open) F.rio.rise(false);
      whole = on;
      paintLyr();
    };
    stir();
    if (!on && !sung()) return go(); // nada à vista para fechar
    // O verso que ainda voava: o caminho de volta começa dele.
    const mid = flying?.isConnected && { at: flying.getBoundingClientRect(), size: parseFloat(getComputedStyle(flying).fontSize) * flying.getBoundingClientRect().width / flying.offsetWidth };
    // Da Coleção, quem abre a letra é o mini player, e é para ele que ela volta.
    if (flipping || mini() || UI.settings.visual === 'encarte' || !X.begin()) flip(go);
    else sing(on, go, mid);
    kick();
  }
  let flying = null; // a cópia do verso, a caminho
  // O verso cantado sobe para o lugar dele na letra, e os outros aparecem em volta. Fechar é o mesmo caminho: ele desce para
  // baixo do nome. Quem anda é uma cópia, por cima das duas telas: na letra inteira, as pontas da caixa apagam o texto.
  function sing(on, go, mid) {
    const text = (el) => {
      if (!el) return null;
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect();
    };
    const verse = () => $('#fx-lyr:not([hidden]) .v-now', fx);
    const line = () => {
      const el = $('.ln.on', all);
      const [r, box] = [el?.getBoundingClientRect(), all.getBoundingClientRect()];
      return r && r.top >= box.top - 4 && r.bottom <= box.bottom + 4 ? el : null; // a pessoa pode ter rolado para longe dele
    };
    const from = on ? verse() : line();
    const a = mid ? mid.at : text(from);
    const place = deck.getBoundingClientRect();
    const old = on && X.at(X.disc(), place);
    const size = mid ? mid.size : from && parseFloat(getComputedStyle(from).fontSize);
    // O resto da tela de antes se apaga. O verso cantado, a barra e os botões ficam de uma para a outra.
    const rest = echo('.fx-art, .ln.on, #fx-lyr, #fx-seek, .fx-times, .fx-ctl');
    // O texto que a tela de antes mostrava: ao fechar, a linha dele deixa de existir.
    flip(go, [seek, ctl]);
    const to = on ? line() : verse();
    const b = text(to);
    // Enquanto o verso voa, a letra não passa ao seguinte: ela andaria, e ele pousaria no lugar errado.
    W.still = true;
    X.after(() => {
      W.still = false;
      kick();
    });
    if (rest) X.away(rest, 170);
    if (on) {
      X.tray(place);
      X.prop(old, fx);
      X.move(old, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], 190);
      const box = all.getBoundingClientRect();
      const near = [...(all.firstElementChild?.children || [])].filter((el) => el !== to && el.getBoundingClientRect().bottom > box.top && el.getBoundingClientRect().top < box.bottom);
      // Os de baixo esperam o verso passar por eles.
      const past = near.filter((el) => to && el.offsetTop < to.offsetTop);
      near.forEach((el, i) => X.move(el, [{ opacity: 0, transform: 'translateY(10px)' }, {}], 260, { delay: past.includes(el) ? 100 + 22 * i : 210 + 26 * Math.min(i - past.length, 10), fill: 'backwards' }));
    } else X.fade(deck, 260, { delay: 110 });
    for (const el of fx.querySelectorAll('.fx-title, .fx-sub, .fx-by')) X.fade(el, 220, { delay: 130 });
    if (a?.width && b?.width) {
      const css = getComputedStyle(to);
      const it = document.createElement('div');
      flying = it;
      it.brief = true; // se outra passagem começar, é dela o verso que voa
      it.className = 'fx-flying';
      it.textContent = to.textContent;
      for (const k of ['font', 'letterSpacing', 'textAlign', 'textWrap', 'whiteSpace']) it.style[k] = css[k];
      it.style.color = getComputedStyle(fx).color;
      X.prop(X.at(it, { left: b.left, top: b.top, width: Math.ceil(b.width) + 1, height: b.height }), fx);
      const k = size / parseFloat(css.fontSize);
      X.move(it, [{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${k})` }, { transform: 'none' }], 420, { curve: X.EVEN }).finished.then(() => it.remove(), () => {}); // chegou: o verso de verdade aparece
      X.move(to, [{ opacity: 0 }, { opacity: 0 }], 420, { fill: 'backwards' });
    } else if (to) X.fade(to, 240, { delay: 120 });
    X.end();
  }
  tight.addEventListener('change', () => F.on && paintLyr());
  // O verso também é um botão: abre a letra inteira. Pelo teclado, o foco vai para a seta que a fecha.
  const toLyr = (e) => {
    setWhole(true);
    if (!e.detail) refocus('#fx-back');
  };
  $('#fx-lyr').addEventListener('click', toLyr);
  $('#fx-verso').addEventListener('click', toLyr);

  /* ---------- só a música: sem ninguém mexer, os controles saem de cena ---------- */
  // Tocando, depois de um tempo parado, ficam o disco, o título, a letra e a barra (no toque, também tocar,
  // anterior e próxima). Mexer o mouse, tocar na tela ou usar uma tecla traz tudo de volta. No toque, usar o
  // que continua à vista (os três botões, a barra, arrastar a capa) não traz: dá para ficar assim ouvindo.
  const REST = UI.FINE ? 5000 : 10000;
  let restT = 0;
  let wasIdle = false; // como estava antes do toque de agora (o próprio toque já traz os controles)
  let at = null;
  const busy = () => dragging || !!slide || mini() || document.hidden || !!document.querySelector('.menu, .scrim');
  function arm() {
    clearTimeout(restT);
    if (F.on && !UI.cdPage && P.isPlaying() && !folio()) restT = setTimeout(rest, REST);
  }
  function rest(asked) {
    clearTimeout(restT);
    if (!F.on || !P.current || (asked !== true && !P.isPlaying())) return; // sem música, não há o que deixar na tela
    if (busy()) return arm();
    tip.hidden = true;
    fx.classList.add('idle');
    kick();
  }
  function stir() {
    wasIdle = fx.classList.contains('idle');
    fx.classList.remove('idle');
    if (wasIdle) {
      kick();
    }
    arm();
  }
  for (const n of ['keydown', 'wheel']) document.addEventListener(n, () => F.on && stir(), { capture: true, passive: true });
  const resting = (e) => F.on && e.pointerType !== 'mouse' && fx.classList.contains('idle');
  document.addEventListener('pointerdown', (e) => (resting(e) ? (wasIdle = true) : F.on && stir()), { capture: true, passive: true });
  // Os controles só voltam depois do clique do mesmo toque: antes, ele cairia no que acabou de aparecer
  // debaixo do dedo (um botão invisível até ali agiria). E se o clique atrasar, não vale.
  for (const n of ['pointerup', 'pointercancel'])
    document.addEventListener(n, (e) => resting(e) && !(slide && slide.on) && !e.target.closest('.fx-main, .fx-seek') && setTimeout(() => F.on && stir(), 60), { capture: true, passive: true });
  fx.addEventListener(
    'click',
    (e) => {
      if (!wasIdle || !e.detail || e.pointerType === 'mouse' || !e.target.closest('.fx-top, .fx-save, .fx-loud, #fx-visor, #fx-none, #fx-eq, #fx-shuffle, #fx-repeat')) return;
      e.preventDefault();
      e.stopPropagation();
    },
    true
  );
  document.addEventListener(
    'pointermove',
    (e) => {
      if (!F.on || e.pointerType !== 'mouse') return;
      if (at && Math.abs(e.clientX - at.x) + Math.abs(e.clientY - at.y) < 6) return; // só um tremor
      at = { x: e.clientX, y: e.clientY };
      stir();
    },
    { capture: true, passive: true }
  );

  /* ---------- mudanças grandes de disposição ---------- */
  // A lista que abre, a letra inteira, o mini player que vira o aparelho: cada parte desliza de onde estava para onde
  // ficou. Mede antes, muda, mede depois e anima só a diferença, com transform (nada se rearranja a cada quadro).
  // Entre o mini player e Tocando, quem anda é o próprio disco, com o nome e os botões (passagens.js). O resto da tela de antes se
  // apaga por cima da nova (2.8.10). but: o que dela quem chamou já tira de cena de outro jeito.
  // Uma mudança dentro de outra é uma só: quem anima é a de fora.
  let flipping = false;
  // O disco e a bandeja saem de cena de outro jeito; o visor e a tampa, com o resto.
  const echo = (but) => X.echo({ but, show: '.cd-display, .cd-glass' });
  const where = () => (sung() ? 'letra' : F.open ? 'fila' : folio() ? 'colecao' : 'tocando');
  function flip(change, parts = [deck, $('.fx-type', fx), seek, ctl, cards, slab], but = '') {
    if (flipping) return change();
    const small = mini(), from = where(), big = parts[0] === deck;
    const was = parts.map((el) => el.getBoundingClientRect());
    const old = big && F.on && !UI.cdPage && echo('.fx-art, .fx-title, .fx-by, #fx-prev, #fx-play, #fx-next' + but);
    const spots = big && !!painted && F.on && X.spots(); // antes de encerrar a passagem de antes: o disco pode estar no caminho
    const scene = big && F.on && !UI.cdPage && X.begin();
    flipping = true;
    try {
      change();
    } finally {
      flipping = false;
    }
    if (!F.on || reduce.matches || !fx.animate) return;
    const moved = from !== where();
    const rode = scene && spots && small !== mini() && X.ride(spots);
    if (scene && moved && where() === 'colecao') F.encarte.arrive();
    if (scene && X.busy()) X.end();
    if (old && moved) {
      if (rode) $('.fx-slab', old.el)?.remove(); // esse desce enquanto se apaga
      X.away(old, 180);
    }
    if (rode) return;
    // Um movimento ainda no meio (abrir e fechar rápido) falsearia a medida do lugar novo.
    for (const el of parts) for (const a of el.getAnimations()) if (a.id === 'flip') a.cancel();
    parts.forEach((el, i) => {
      const a = was[i];
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) return;
      const opt = { id: 'flip', duration: 440, easing: 'cubic-bezier(.2,.8,.2,1)' };
      // Entre o mini player e Tocando, a barra e os controles são outros: aparecem no lugar novo.
      const other = (el === ctl || el === seek) && small !== mini();
      if (!a.width || !a.height || other) return void el.animate([{ opacity: 0 }, { opacity: 1 }], opt);
      const k = el === deck ? a.width / b.width : 1;
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (Math.abs(dx) + Math.abs(dy) < 1 && Math.abs(k - 1) < 0.01) return;
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], opt);
    });
  }

  /* ---------- tela inteira de verdade (só no computador) ---------- */
  const canFull = UI.FINE && document.fullscreenEnabled;
  let mine = false; // foi o Modo CD que pôs em tela inteira: ao sair dele, volta ao normal
  F.screen = () => {
    if (!canFull) return;
    if (document.fullscreenElement) return void document.exitFullscreen().catch(() => {});
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => (mine = true), () => {});
  };
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) mine = false;
  });

  /* ---------- o ⋯ do alto ---------- */
  // O começo do menu é igual na coleção, na fila, em Tocando e nas páginas compartilhadas.
  function destinations() {
    return [
      ['inicio', 'Início', 'home'], ['busca', 'Gêneros e décadas', 'search'], ['biblioteca', 'Biblioteca', 'library'],
      ['retrospectiva', 'Retrospectiva', 'stats'], ['equalizador', 'Equalizador', 'eq'], ['ajustes', 'Ajustes', 'sliders'],
      ['musicas', 'Músicas', 'note'], ['curtidas', 'Curtidas', 'heart'], ['albuns', 'Álbuns', 'album'],
      ['artistas', 'Artistas', 'artist'], ['playlists', 'Playlists', 'list'],
    ].map(([v, label, icon]) => ({ label, icon, run: () => UI.go(v, { page: true }) }));
  }
  F.menu = (el) => {
    const t = folio() ? null : current();
    const mode = [
      { label: 'Interface Clássica', icon: 'layout', key: UI.FINE ? 'V' : '', run: () => {
        F.setLayout('classica');
        UI.toast(UI.mobile.matches ? 'Volte ao Modo CD pelo botão de CD no player.' : 'Volte ao Modo CD pelo botão de CD no player ou pela tecla V.', { key: 'interface' });
      } },
      { label: 'Navegar', icon: 'library', sub: destinations },
      { label: 'Adicionar músicas', icon: 'plus', sub: UI.addItems },
      ...(UI.cdPage ? [] : V.devices.progressItems()),
    ];
    const full = canFull ? [{ label: document.fullscreenElement ? 'Sair da tela inteira' : 'Tela inteira', icon: 'expand', key: 'F', run: F.screen }] : [];
    if (UI.cdPage) return UI.menu(el, [...mode, ...full], 'Modo CD');
    if (F.encarte.open) return F.encarte.menu(el, mode, full);
    if (F.open || !t) {
      const own = F.rio.items();
      return UI.menu(el, [...mode, ...(own.length ? ['-', ...own] : []), ...full], own.length ? 'A seguir' : 'Modo CD');
    }
    UI.trackMenu(el, t.id, null, 0, {
      first: [...mode, '-', ...($('#fx-add').offsetParent ? [] : [{ label: 'Adicionar à playlist', icon: 'plus', sub: UI.playlistSub([t.id]) }])],
      last: [...(W.has() ? [{ label: lyrOn ? 'Esconder a letra' : 'Mostrar a letra', icon: 'mic', run: toggleLyr }] : []), ...full],
    });
  };
  function toggleLyr() {
    lyrOn = !lyrOn;
    if (whole) return setWhole(false);
    flip(paintLyr);
    kick();
  }

  /* ---------- abrir, fechar e escolher a interface ---------- */
  const visible = (el) => el && el.offsetParent !== null && el;
  F.suspend = () => {
    F.skip();
    R.hush();
    clearTimeout(restT);
    X.stop();
    cd.freeze();
    unseen = P.isPlaying();
    pace.stop();
    W.paint();
  };
  F.resume = () => {
    stir();
    paintLyr();
    kick();
    refocus('#fx-menu');
  };
  let offShow = null;
  F.show = (on, o = {}) => {
    on = !!on;
    const last = !on && F.on && !UI.cdPage && X.echo({ all: true }); // sair se apaga, como entrar se acende
    if (UI.cdPage) UI.closeCdPage();
    if (on === F.on) return;
    UI.closeMenu();
    F.on = on;
    P.arrange();
    if (on) {
      if (!$('#np').hidden) UI.closeNp(true);
      opener = document.activeElement;
      fx.classList.toggle('instant', !!o.instant);
      showVisual();
      fx.hidden = false;
      $('#app').inert = true;
      document.documentElement.classList.add('fx-on');
      // Voltar (Android) sai do Modo CD que a pessoa abriu; quando ele já abre com o app, voltar sai do app.
      if (!o.instant) offShow = UI.onBack(() => F.show(false));
      fit();
      paint({ opening: true }); // se a música mudou na Clássica, já abrir com o disco certo
      paintLyr();
      if (!o.instant) refocus('#fx-back', UI.settings.visual === 'encarte' ? '#fx-books' : '#fx-play', '#fx-menu');
      stir();
    } else {
      F.skip();
      R.hush();
      X.stop();
      F.encarte?.clearReturn();
      F.rio.reset();
      whole = false;
      paintLyr();
      if (offShow) offShow = void offShow();
      if (mine && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      clearTimeout(restT);
      fx.classList.remove('idle');
      slide = null;
      disc.style.transform = light.style.rotate = '';
      cd.freeze();
      fx.hidden = true;
      if (last) X.away(last, 280);
      if ($('#np').hidden) $('#app').inert = false;
      document.documentElement.classList.remove('fx-on');
      pace.stop();
      dragging = false;
      tip.hidden = true;
      UI.paintTime();
      if (P.isPlaying()) UI.startLoop();
      if (o.restore !== false) {
        const to = (opener && opener.isConnected && !fx.contains(opener) && visible(opener)) || visible($('#b-play')) || visible($('#b-play-m'));
        if (to) to.focus({ preventScroll: true });
      }
    }
    // Recarregar a página (F5) volta como estava nesta aba, com o Modo CD aberto ou não (app.js, boot).
    try {
      sessionStorage.setItem('trilha:fluxo', on ? '1' : '0');
    } catch {}
    paintChoice();
    V.emit('fluxo', on);
  };
  // Escolha explícita (Ajustes, o ⋯ do Modo CD, o botão de CD, a tecla V): guarda para a próxima vez.
  F.setLayout = (v) => {
    v = v === 'fluxo' ? 'fluxo' : 'classica';
    if (UI.settings.layout !== v) {
      UI.settings.layout = v;
      if (UI.saveSettings) UI.saveSettings();
    }
    F.show(v === 'fluxo');
    paintChoice();
  };
  // Quem estava num controle que saiu da tela continua no que ficou no lugar dele: o primeiro destes que estiver à vista.
  const refocus = (F.refocus = (...sels) => sels.map((s) => $(s)).find(visible)?.focus({ preventScroll: true }));
  // A seta do alto e o Esc: fecham só o que está aberto dentro do Modo CD (a letra inteira, "A seguir", um encarte).
  // false: não havia nada.
  F.back = () => {
    if (!offWhole) return F.rio.back() || !!F.encarte?.back();
    setWhole(false);
    refocus(mini() ? '#fx-verso' : '#fx-lyr');
    return true;
  };
  back.addEventListener('click', F.back);
  // Esta cópia parou (copias.js): nada de tela acesa nem relógio correndo.
  F.sleep = () => {
    clearTimeout(restT);
    W.awake();
  };
  // Para o rio.js.
  Object.assign(F, { flip, stir, setWhole, paintLyr });
  Object.defineProperty(F, 'whole', { get: () => whole });
  // Para os testes: o que está na tela agora.
  F.state = () => ({ on: F.on, visual: UI.settings.visual, lyrics: fx.classList.contains('with-lyr'), whole: fx.classList.contains('lyr-all'), idle: fx.classList.contains('idle'), awake: W.lit, ...F.rio.state() });
  // Os dois botões de "Interface" em Ajustes.
  function paintChoice() {
    for (const b of document.querySelectorAll('.lays [data-act="layout"]')) b.setAttribute('aria-pressed', String(b.dataset.val === (UI.settings.layout || 'classica')));
  }
  // O teclado do celular cobre a parte de baixo sem mudar o tamanho da página: o Modo CD encolhe para o que
  // sobra à vista. Com zoom de pinça, não: a parte visível encolhe por outro motivo.
  function fit() {
    const vv = window.visualViewport;
    if (vv && F.on) fx.style.height = vv.scale > 1.02 || vv.height > innerHeight - 90 ? '' : vv.height + 'px';
  }
  if (window.visualViewport) visualViewport.addEventListener('resize', fit);

  /* ---------- eventos ---------- */
  V.on('track', () => F.on && paint());
  let quietT = 0;
  V.on('state', () => {
    // A leitura acabou: o visor volta à faixa. O disco só para se a música não vier.
    if (reading && !P.waiting) {
      hush();
      reading = P.loading && P.isOn();
    }
    finish();
    kick();
    clearTimeout(quietT);
    if (!F.on) return;
    // Entre uma música e outra há um instante sem tocar (maior, se o arquivo demora a abrir): só uma pausa
    // de verdade traz os controles.
    if (P.isPlaying()) fx.classList.contains('idle') || arm();
    else quietT = setTimeout(() => F.on && !P.isPlaying() && !P.loading && stir(), 900);
  });
  V.on('time', kick);
  V.on('library', () => F.on && (paint(), paintLyr()));
  V.on('art', () => F.on && paint());
  V.on('playlists', () => { if (F.on && P.ctx?.src?.type === 'playlist') paint(); });
  V.on('letra', () => F.on && (paintLyr(), kick()));
  V.on('lyrics', (id) => F.on && id === painted && paintLyr()); // a busca na internet começou ou acabou
  V.on('view', paintChoice);
})();
