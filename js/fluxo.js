/* Trilha · fluxo.js
 * Modo CD: a interface alternativa para ouvir, em tela cheia, por cima da Clássica (que continua igual). São dois lugares:
 *   - Coleção (encarte.js), com um CD em destaque, os encartes e a janela Procurar. Embaixo, o mini player;
 *   - Tocando, com o disco (cd.js), que se arrasta para trocar de faixa, o título, a letra, a onda e os controles.
 * No alto há sempre uma fileira só: onde se está, à esquerda (ou a seta de voltar, dentro de alguma coisa), e procurar e
 * o ⋯ à direita. O ⋯ é o do que está na tela (F.menu): o CD em destaque, a música que toca ou a lista "A seguir" (rio.js).
 *   - o fundo usa as cores da capa, sem deslocamento ou pulsação durante a música;
 *   - a onda da música é a barra de progresso: clique ou arraste nela para ir a qualquer ponto;
 *   - o título entra palavra por palavra, e a letra acompanha a música (verso.js), sempre embaixo do disco e do
 *     título. O tamanho do disco só depende da janela, nunca da letra;
 *   - sem ninguém mexer, os controles saem de cena e fica só a música.
 * A escolha fica em Ajustes, "Interface" (UI.settings.layout: 'classica' ou 'fluxo'), e vale ao abrir o app.
 * Esc, ou ir para uma tela da Clássica, só esconde o Modo CD até a próxima vez.
 *
 * A onda de verdade vem do próprio arquivo, decodificado em baixa resolução (8 kHz): a da música que está
 * tocando e, com ela pronta, a da próxima, e só com o Modo CD à vista. Fica guardada no aparelho (kv,
 * "onda:<id>"), e da segunda vez em diante aparece na hora. Até ficar pronta, ou se o formato não abrir
 * neste navegador, aparece uma ondulação regular, que não finge ser a música.
 * As contas (peaks, pack, calmWave, sample, fieldColors) não usam o DOM e têm teste no Node
 * (tests/fluxo.test.mjs); a tela só é montada no navegador, com o #fx do index.html.
 */
(() => {
  const V = window.V;
  const { u } = V;
  const N = 480; // pontos da onda guardada; a tela junta em barras de ~6 px

  /* ---------- contas (sem DOM) ---------- */
  // Envelope de volume: a raiz da média dos quadrados (RMS) de cada trecho, de 0 a 1 (o trecho mais alto
  // vale 1). chs: os canais (Float32Array do mesmo tamanho). Trecho longo: lê no máximo ~400 amostras.
  function peaks(chs, n = N) {
    const out = new Float32Array(n);
    const len = chs.length ? chs[0].length : 0;
    if (!len) return out;
    let max = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.min(len - 1, Math.floor((i * len) / n));
      const b = Math.min(len, Math.max(a + 1, Math.floor(((i + 1) * len) / n)));
      const step = Math.max(1, Math.floor((b - a) / 400));
      let sum = 0;
      let cnt = 0;
      for (const ch of chs) {
        for (let k = a; k < b; k += step) {
          sum += ch[k] * ch[k];
          cnt++;
        }
      }
      const v = cnt ? Math.sqrt(sum / cnt) : 0;
      out[i] = v;
      if (v > max) max = v;
    }
    if (max > 0) for (let i = 0; i < n; i++) out[i] /= max;
    return out;
  }
  // A onda guardada no aparelho: um byte por ponto.
  const pack = (d) => Uint8Array.from(d, (v) => Math.round(u.clamp(v, 0, 1) * 255));
  const unpack = (b) => Float32Array.from(b, (v) => v / 255);
  // Ondulação regular para quando a onda de verdade ainda não chegou: repetida de propósito, para não
  // parecer o desenho de uma música.
  function calmWave(n = N) {
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = 0.34 + 0.07 * Math.sin(i * 0.21) + 0.04 * Math.sin(i * 0.057 + 1);
    return out;
  }
  // O maior valor da onda entre as frações a e b da música (de 0 a 1).
  function sample(d, a, b) {
    const n = d.length;
    if (!n) return 0;
    let i = Math.max(0, Math.min(n - 1, Math.floor(a * n)));
    const j = Math.max(i + 1, Math.min(n, Math.ceil(b * n)));
    let m = 0;
    for (; i < j; i++) if (d[i] > m) m = d[i];
    return m;
  }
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
  // Mistura de duas ondas do mesmo tamanho (k de 0 a 1), escrita em out.
  function blend(a, b, k, out) {
    for (let i = 0; i < out.length; i++) out[i] = a[i] + (b[i] - a[i]) * k;
    return out;
  }

  const F = { on: false, N, peaks, pack, unpack, calmWave, sample, fieldColors, titleSize, blend };
  V.fluxo = F;
  if (typeof document === 'undefined' || !document.getElementById('fx')) return;

  /* ---------- tela ---------- */
  const { $, esc } = u;
  const L = V.lib;
  const P = V.player;
  const UI = V.ui;
  const W = V.verso;
  const X = V.passagens;
  const fx = $('#fx');
  const deck = $('#fx-deck');
  const wave = $('#fx-wave');
  const cv = $('#fx-cv');
  const g = cv.getContext('2d');
  const tip = $('#fx-tip');
  const ctl = $('.fx-ctl', fx);
  const cards = $('#fx-cards');
  const back = $('#fx-back');
  const none = $('#fx-none');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const visual = $('#fx-visual');
  const books = $('#fx-books');
  const disc = $('.fx-cd');
  const cd = V.cd(disc);
  const clock = $('.cd-clock');
  const visor = $('#fx-visor');
  const current = () => (P.current && L.tracks.get(P.current)) || null;
  const folio = () => fx.classList.contains('folio'); // a Coleção está à vista
  const mini = () => F.open || folio(); // a música que toca está no mini player

  function showVisual() {
    const shelf = UI.settings.visual === 'encarte';
    books.setAttribute('aria-pressed', String(shelf));
    visual.setAttribute('aria-pressed', String(!shelf));
    kick();
  }
  F.visual = (style) => {
    if (style === UI.settings.visual && !whole && !F.open) return;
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
  let artHTML = '';
  let fresh = 0; // o nome acabou de mudar
  /* ---------- palco: capa, título, artistas, cores ---------- */
  function paint() {
    const t = current();
    const id = t ? t.id : null;
    const was = painted;
    const changed = id !== was;
    painted = id;
    const c = P.ctx;
    const art = t ? UI.cover(L.coverOf(t), { full: true, hue: u.hueOf(t.album), alt: t.album ? `Capa de ${t.album}` : '', fb: t.cover }) : UI.cover(null);
    if (art !== artHTML) {
      artHTML = art;
      $('#fx-art').outerHTML = art.replace('class="cover', 'id="fx-art" class="cover').replace('loading="lazy" decoding="async"', 'decoding="sync"');
    }
    // Em Tocando, o disco de outro CD entra no lugar do que sai. Fora dela, só muda a impressão.
    if (changed && was && t && F.on && !mini() && !whole && !cd.same(t) && X.begin()) exchange(t);
    else cd.label(t);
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
    const [c1, c2, c3] = fieldColors(t ? L.coverColor(L.coverOf(t)) : [242, 85, 90], t ? t.album : '');
    fx.style.setProperty('--c1', c1);
    fx.style.setProperty('--c2', c2);
    fx.style.setProperty('--c3', c3);
    for (const s of ['#fx-like', '#fx-add']) $(s).disabled = !t;
    fx.classList.toggle('quiet', !t);
    wave.setAttribute('aria-disabled', String(!t));
    lastSrc = c?.src;
    lastPos = c?.pos;
    if (changed) {
      setWave(calmWave(), null, true);
      if (t) loadPeaks(t);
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
    face();
    return badge.hidden ? [] : tracks;
  }
  const two = (n) => String(n).padStart(2, '0');

  /* ---------- o visor ---------- */
  // O tempo que passou ou, com um toque, o que falta, como a tecla TIME de um aparelho. A escolha fica guardada.
  const left = () => !!UI.settings.left;
  function face() {
    const name = left() ? 'Mostrar o tempo que passou' : 'Mostrar o tempo que falta';
    const badge = $('#fx-track-number');
    visor.title = name;
    visor.setAttribute('aria-label', (badge.hidden ? '' : badge.textContent + '. ') + name);
  }
  visor.addEventListener('click', () => {
    UI.settings.left = !left();
    UI.saveSettings();
    face();
    hush();
    lastSec = -1;
    kick();
  });
  // Um disco novo na bandeja: o visor diz LENDO, depois quantas faixas e minutos ele tem, e volta à faixa. O que ele diz fica
  // por cima do resto, sem mudar a largura.
  let saying = 0;
  function say(text) {
    clearTimeout(saying);
    $('#fx-say').textContent = text;
    visor.classList.toggle('saying', !!text);
  }
  const hush = () => say('');
  function total() {
    const tracks = number();
    const sum = tracks.reduce((n, id) => n + (L.tracks.get(id)?.duration || 0), 0);
    if (tracks.length < 2) return hush();
    say(two(tracks.length) + ' faixas' + (sum ? ' ' + u.fmtTime(sum) : ''));
    saying = setTimeout(hush, 1100);
  }

  /* ---------- a troca do disco ---------- */
  // O que tocava sai por um lado e o outro entra pelo outro, quando a impressão dele está pronta: quem olha nunca vê um disco
  // sem nada impresso. Entre duas músicas do mesmo CD, ele continua na bandeja.
  let seating = false; // ainda entrando: só gira depois de assentar
  let lastSrc = null; // de onde vinha a música de antes, e em que ponto da lista: diz o lado por que o disco entra
  let lastPos = 0;
  // A impressão do próximo disco já vai ficando pronta.
  const prime = u.debounce(() => {
    const next = L.tracks.get(P.peek(1));
    if (next && seen() && !mini() && !reduce.matches && !cd.same(next)) V.rotulo.render(V.rotulo.playing(next)).catch(() => {});
  }, 2500);
  function exchange(t) {
    const c = P.ctx;
    const dir = slide?.dir || (c && c.src === lastSrc && c.pos < lastPos ? -1 : 1);
    const dx = slide ? new DOMMatrix(getComputedStyle(disc).transform).e : 0;
    const byHand = slide?.touch;
    const far = Math.min(innerWidth * .96, deck.clientWidth * 1.5);
    const old = X.prop(X.disc(), deck);
    X.move(old, [{ transform: `translateX(${dx}px)`, opacity: 1 }, { opacity: 1, offset: .6 }, { transform: `translateX(${-dir * far}px)`, opacity: 0 }], 340, { curve: dx ? [.2, .6, .5, 1] : [.5, .05, .8, .6] });
    const away = { transform: `translateX(${dir * far}px)`, opacity: 0 };
    const wait = X.move(disc, [away, away], 900);
    const at = performance.now();
    const ready = cd.label(t);
    seating = true;
    say('Lendo');
    X.after(() => {
      seating = false;
      hush();
      kick();
    });
    let done = false;
    const enter = () => {
      if (done || wait.playState === 'idle') return;
      done = true;
      X.move(disc, [away, { opacity: 1, offset: .35 }, { transform: 'none', opacity: 1 }], 440, { curve: [.2, .8, .25, 1] });
      wait.cancel();
      X.end(() => {
        total();
        if (byHand) X.tap(20);
      });
    };
    // Uma impressão que demora (a foto do disco ainda está abrindo) não segura a troca por mais de meio segundo.
    void Promise.race([ready, u.sleep(600)]).then(() => u.sleep(Math.max(0, (dx ? 40 : 170) - (performance.now() - at)))).then(enter);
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
    if (!reduce.matches) disc.style.transform = 'translateX(' + (s.other ? dx : s.w * .16 * Math.tanh(s.dx / s.w * 2)) + 'px)';
  }
  deck.addEventListener('pointerdown', (e) => {
    if ((slide && slide.on) || mini() || e.button !== 0 || !e.isPrimary || e.target.closest('.cd-display')) return;
    slide = { pid: e.pointerId, x: e.clientX, y: e.clientY, w: deck.clientWidth, on: false, dx: 0, dir: 0, hist: [], calm: wasIdle, touch: e.pointerType !== 'mouse' };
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
      if (ok && !s.calm) rest(true);
      return;
    }
    const [t0, d0] = s.hist[0];
    const [t1, d1] = s.hist[s.hist.length - 1];
    const speed = t1 > t0 && e.timeStamp - t1 < 90 ? (d1 - d0) / (t1 - t0) : 0; // px por ms, no fim do gesto
    const enough = Math.abs(s.dx) > s.w * 0.28 || (Math.abs(speed) > 0.45 && Math.abs(s.dx) > 20 && Math.sign(speed) === Math.sign(s.dx));
    if (ok && enough && s.canMove && P.peek(s.dir)) {
      if (s.dir > 0) P.next();
      else P.prev(true);
    }
    const from = disc.style.transform;
    disc.style.transform = '';
    if (from && !seating && !reduce.matches && disc.animate) disc.animate([{ transform: from }, { transform: 'none' }], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
    slide = null;
  }
  // No documento: sem ter arrastado, o mouse pode soltar o botão fora da capa.
  document.addEventListener('pointerup', (e) => slideEnd(e, true));
  document.addEventListener('pointercancel', (e) => slideEnd(e, false));

  /* ---------- a onda ---------- */
  let data = calmWave(); // a onda desenhada agora
  let waveId = null; // de que música é a onda de verdade desenhada (null: ondulação regular)
  let morph = null; // { from, to, at, buf }: passagem de uma onda para outra
  let dirtyBars = true; // refazer o desenho das barras (tamanho ou onda mudou)
  let barPath = null;
  let lastPx = -1;
  let lastAt = -1; // o mesmo, no traço do mini player
  let lastSec = -1;
  let lastDur = -1;
  let dragging = false;
  let dragBy = null; // o dedo (ou o mouse) que arrasta: outro que encoste na onda não conta
  let dragFrac = 0;
  let dragOf = null; // a música em que o arrasto começou
  let dragAt = null; // no toque: onde o dedo encostou, enquanto não se sabe se é mesmo um arrasto de lado
  let hoverFrac = null;
  let hoverDrawn = null;
  const colors = { acc: '#f2555a', ink: '#888' };

  function setWave(d, id, instant) {
    waveId = id;
    if (instant || reduce.matches || !F.on) {
      data = d;
      morph = null;
      dirtyBars = true;
    } else morph = { from: Float32Array.from(data), to: d, at: performance.now(), buf: new Float32Array(d.length) };
    kick();
  }

  // Decodificação: um OfflineAudioContext só, na menor taxa que o navegador aceitar.
  let ac;
  function audioCtx() {
    if (ac !== undefined) return ac;
    ac = null;
    const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    if (C) {
      for (const rate of [8000, 22050, 44100]) {
        try {
          ac = new C(1, 1, rate);
          break;
        } catch {}
      }
    }
    return ac;
  }
  const decode = (buf) =>
    new Promise((res, rej) => {
      const p = audioCtx().decodeAudioData(buf, res, rej);
      if (p && p.then) p.then(res, rej);
    });
  // Limites para não pesar: ao decodificar, o navegador abre a música inteira na memória por um instante.
  const low = () => (navigator.deviceMemory || 4) < 4 || UI.mobile.matches;
  const decodable = (t) => L.available(t) && L.playable(t) && !(t.duration > (low() ? 360 : 720));
  const KEY = 'onda:'; // no banco: { z e m: tamanho e data do arquivo de onde ela saiu, d: a onda }
  const cache = new Map(); // id → onda (as últimas 30)
  const jobs = new Map(); // id → a busca em andamento
  let want = null; // a música que toca
  let after = null; // a próxima, que já vai ficando pronta
  let gate = Promise.resolve(); // uma decodificação por vez
  const seen = () => F.on && !document.hidden; // com a tela apagada, ninguém vê a onda: não gasta a bateria com ela
  const need = (id) => seen() && (id === want || id === after);
  function keep(id, item) {
    cache.delete(id);
    cache.set(id, item);
    if (cache.size > 30) cache.delete(cache.keys().next().value);
    return item;
  }
  function waveOf(t) {
    let job = jobs.get(t.id);
    if (!job) jobs.set(t.id, (job = readWave(t).finally(() => jobs.delete(t.id))));
    return job;
  }
  // A guardada no aparelho (se o arquivo ainda é o mesmo) ou, na primeira vez, a do próprio arquivo. null: não deu, ou a
  // pessoa já passou para outra.
  async function readWave(t) {
    const { id, size, mtime } = t;
    const at = performance.now();
    const old = await V.store.kv(KEY + id, null);
    const saved = old && old.z === size && old.m === mtime && old.d && old.d.length === N;
    if (saved) return keep(id, unpack(old.d)); // o cache antigo também tem d
    if (!decodable(t) || !audioCtx()) return null;
    const before = gate;
    let done;
    gate = new Promise((res) => (done = res));
    await before;
    try {
      if (!need(id)) return null; // pulada enquanto esperava a vez
      await u.sleep(Math.max(0, at + 350 - performance.now())); // deixa a música começar a tocar antes
      if (!need(id)) return null;
      const blob = await L.getFile(t, false);
      if (!need(id) || blob.size > (low() ? 24 : 64) * 1048576) return null;
      const ab = await decode(await blob.arrayBuffer());
      const chs = [];
      for (let c = 0; c < ab.numberOfChannels; c++) chs.push(ab.getChannelData(c));
      const d = peaks(chs, N);
      if (!L.tracks.has(id)) return null;
      V.store.setKv(KEY + id, { z: size, m: mtime, d: pack(d) });
      return keep(id, d);
    } catch {
      return null; // formato que o navegador não abre, arquivo sem permissão: fica a ondulação regular
    } finally {
      done();
    }
  }
  async function loadPeaks(t) {
    const id = t.id;
    want = id;
    after = null;
    const saved = cache.get(id);
    if (saved) {
      keep(id, saved);
      setWave(saved, id, !F.on);
    }
    if (!seen()) return;
    if (!saved) {
      const item = await waveOf(t);
      if (want !== id) return;
      if (item && F.on) setWave(item, id);
    }
    readyNext();
  }
  // Com a onda desta pronta, a da próxima: pulando de uma em uma, cada onda já está lá.
  function readyNext() {
    const next = L.tracks.get(P.peek(1));
    if (!next || !want || next.id === want || next.id === after || cache.has(next.id) || !seen()) return;
    after = next.id;
    void waveOf(next);
  }
  // A próxima mudou no meio da música (a pessoa arrumou "A seguir", ligou o aleatório): a que não vem mais, se ainda
  // estava na vez, nem começa.
  V.on('queue', u.debounce(readyNext, 1500));
  document.addEventListener('visibilitychange', () => {
    const t = current();
    if (seen() && t && waveId !== t.id) void loadPeaks(t);
    if (seen()) kick();
    else cd.freeze();
  });
  V.on('removed', (list) => {
    for (const t of list) cache.delete(t.id);
    V.store.delMany('kv', list.map((t) => KEY + t.id)).catch(() => {});
  });

  function size() {
    const r = cv.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
      dirtyBars = true;
      kick();
    }
  }
  function bars() {
    const W = cv.width;
    const H = cv.height;
    const dpr = Math.min(2, devicePixelRatio || 1);
    const bw = Math.max(2, Math.round(3 * dpr));
    const gap = Math.max(2, Math.round(3 * dpr));
    const step = bw + gap;
    const n = Math.max(8, Math.floor((W + gap) / step));
    const x0 = Math.floor((W - (n * step - gap)) / 2);
    const path = new Path2D();
    const round = typeof path.roundRect === 'function';
    for (let i = 0; i < n; i++) {
      const v = sample(data, i / n, (i + 1) / n);
      const h = Math.max(bw, Math.round((0.08 + 0.92 * Math.pow(v, 0.9)) * H));
      const x = x0 + i * step;
      const y = Math.round((H - h) / 2);
      if (round) path.roundRect(x, y, bw, h, bw / 2);
      else path.rect(x, y, bw, h);
    }
    barPath = path;
    dirtyBars = false;
  }
  function draw(frac) {
    const W = cv.width;
    const H = cv.height;
    if (dirtyBars || !barPath) bars();
    g.clearRect(0, 0, W, H);
    g.globalAlpha = P.current ? 0.24 : 0.12;
    g.fillStyle = colors.ink;
    g.fill(barPath);
    const px = Math.round(frac * W);
    if (px > 0) {
      g.save();
      g.beginPath();
      g.rect(0, 0, px, H);
      g.clip();
      g.globalAlpha = 1;
      g.fillStyle = colors.acc;
      g.fill(barPath);
      g.restore();
    }
    if (hoverFrac != null && !dragging) {
      g.globalAlpha = 0.6;
      g.fillStyle = colors.ink;
      g.fillRect(Math.round(hoverFrac * W), 0, Math.max(1, Math.round(Math.min(2, devicePixelRatio || 1))), H);
    }
    g.globalAlpha = 1;
  }
  function readColors() {
    colors.acc = getComputedStyle(wave).color;
    colors.ink = getComputedStyle(fx).color;
    dirtyBars = true;
    kick();
  }

  /* ---------- quadro a quadro (só com o Modo CD aberto e tocando, arrastando ou mudando a onda) ---------- */
  const pace = u.pacer((now) => {
    if (!F.on) return;
    let busy = false;
    if (morph) {
      const k = Math.min(1, (now - morph.at) / 520);
      if (k >= 1) {
        data = morph.to;
        morph = null;
      } else {
        data = blend(morph.from, morph.to, 1 - Math.pow(1 - k, 3), morph.buf);
        busy = true;
      }
      dirtyBars = true;
    }
    const dur = P.duration();
    const elapsedTime = P.time();
    const cur = dragging ? dragFrac * dur : elapsedTime;
    const frac = dur ? u.clamp(cur / dur, 0, 1) : 0;
    const px = Math.round(frac * cv.width);
    if (mini()) {
      // No mini player, a onda é só um traço (app.css, --at).
      const at = Math.round(frac * 1000);
      if (at !== lastAt) wave.style.setProperty('--at', String((lastAt = at) / 1000));
    } else if (dirtyBars || px !== lastPx || hoverFrac !== hoverDrawn) {
      draw(frac);
      lastPx = px;
      hoverDrawn = hoverFrac;
    }
    const sec = Math.floor(cur);
    if (sec !== lastSec || dur !== lastDur) {
      lastSec = sec;
      lastDur = dur;
      const elapsed = u.fmtTime(cur);
      clock.textContent = left() && dur ? '-' + u.fmtTime(Math.floor(dur) - sec).padStart(5, '0') : elapsed.padStart(5, '0');
      $('#fx-cur').textContent = elapsed;
      $('#fx-dur').textContent = u.fmtTime(dur);
      wave.setAttribute('aria-valuemax', String(Math.round(dur)));
      wave.setAttribute('aria-valuenow', String(Math.min(Math.round(cur), Math.round(dur))));
      wave.setAttribute('aria-valuetext', `${u.fmtTime(cur)} de ${u.fmtTime(dur)}`);
    }
    const playing = P.isPlaying();
    deck.classList.toggle('playing', playing);
    if (painted && !document.hidden && UI.settings.visual === 'tocando' && !F.open && !whole && !reduce.matches) {
      if (cd.frame(now, playing && !seating, elapsedTime)) busy = true;
    } else cd.freeze();
    W.tick(cur); // no meio de um arrasto, a letra mostra o verso daquele ponto
    // Só o disco girando, a onda mudando e o arrasto pedem todos os quadros.
    if (document.hidden) return;
    if (busy || dragging) pace.run();
    else if (playing) pace.later(W.due(100));
  });
  const kick = () => F.on && pace.run();

  /* ---------- arrastar, apontar e teclado na onda ---------- */
  const fracAt = (e) => {
    const r = wave.getBoundingClientRect();
    return r.width ? u.clamp((e.clientX - r.left) / r.width, 0, 1) : 0;
  };
  // A dica: o tempo daquele ponto e, com letra sincronizada, o verso cantado ali.
  function showTip(frac) {
    const dur = P.duration();
    if (!P.current || !dur) return (tip.hidden = true);
    tip.hidden = false;
    tip.textContent = u.fmtTime(frac * dur);
    // O verso daquele ponto. No meio de um arrasto, a letra que está na tela já o mostra.
    const i = W.id === P.current && !(dragging && lyrOn) ? W.at(frac * dur) : -1;
    tip.dataset.line = i >= 0 ? W.lines[i].s : '';
    const half = tip.offsetWidth / 2;
    tip.style.left = u.clamp(frac * wave.clientWidth, half, Math.max(half, wave.clientWidth - half)) + 'px';
  }
  wave.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || (dragging && !e.isPrimary) || !P.current || !P.duration()) return;
    e.preventDefault();
    wave.focus({ preventScroll: true });
    try {
      wave.setPointerCapture(e.pointerId);
    } catch {}
    dragging = true;
    dragBy = e.pointerId;
    dragOf = P.current;
    dragAt = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null;
    dragFrac = fracAt(e);
    showTip(dragFrac);
    kick();
  });
  wave.addEventListener('pointermove', (e) => {
    if (dragging && e.pointerId !== dragBy) return;
    if (dragging && dragAt) {
      const dx = Math.abs(e.clientX - dragAt.x);
      const dy = Math.abs(e.clientY - dragAt.y);
      if (dy > 24 && dy > 2 * dx) return endDrag(false); // deslizou para cima ou para baixo: não era para mexer na música
      if (dx > 12) dragAt = null;
    }
    const f = fracAt(e);
    if (dragging) dragFrac = f;
    else if (e.pointerType === 'mouse' && P.current) hoverFrac = f;
    if (dragging || e.pointerType === 'mouse') showTip(f);
    kick();
  });
  const endDrag = (commit) => {
    if (!dragging) return;
    dragging = false;
    // A música acabou no meio do arrasto: o ponto escolhido era da anterior, e não da que entrou.
    if (commit && dragOf === P.current) P.seek(dragFrac * P.duration());
    if (hoverFrac == null) tip.hidden = true;
    lastPx = -1;
    kick();
  };
  wave.addEventListener('pointerup', (e) => e.pointerId === dragBy && endDrag(true));
  wave.addEventListener('pointercancel', (e) => e.pointerId === dragBy && endDrag(false));
  wave.addEventListener('lostpointercapture', (e) => e.pointerId === dragBy && endDrag(true));
  wave.addEventListener('pointerleave', () => {
    hoverFrac = null;
    if (!dragging) tip.hidden = true;
    kick();
  });
  wave.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || !P.current) return; // com Shift: o volume e as faixas (app.js)
    const dur = P.duration();
    const d = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -30, PageUp: 30 }[e.key];
    let to = null;
    if (d) to = P.time() + d;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End' && dur) to = dur - 0.5;
    if (to == null) return;
    e.preventDefault();
    P.seek(u.clamp(to, 0, dur || 0));
    kick();
  });
  reduce.addEventListener('change', () => {
    kick();
  });
  new ResizeObserver(size).observe(wave);
  // Tema claro/escuro e cor de destaque mudam no elemento raiz (UI.applyAccent): relê as cores da onda.
  new MutationObserver(() => F.on && readColors()).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => F.on && readColors());

  /* ---------- letra (verso.js) ---------- */
  // Só o verso atual, embaixo do título ou no mini player. Tocar nele abre a letra inteira no lugar do disco.
  const tight = matchMedia('(max-width: 759px), (max-height: 560px) and (orientation: landscape)');
  let lyrOn = true;
  let whole = false;
  let offWhole = null;
  const all = $('#fx-all');
  W.rolo(all, { on: () => F.on && !F.open && whole, lit: () => tight.matches || !UI.FINE || !!document.fullscreenElement });
  W.legenda($('#fx-lyr'), { text: () => true, on: () => F.on && !whole && lyrOn && !mini() });
  W.legenda($('#fx-verso'), { on: () => F.on && !whole && lyrOn && mini() });
  function paintLyr() {
    const has = W.has();
    const open = F.on && has && whole;
    const show = has && lyrOn && !open;
    all.hidden = F.open || !open;
    // Voltar (Android) fecha a letra só enquanto ela está à vista (a próxima música pode não ter letra).
    if (open && !offWhole) offWhole = UI.onBack(() => setWhole(false));
    else if (!open && offWhole) offWhole = void offWhole();
    fx.classList.toggle('with-lyr', show);
    fx.classList.toggle('lyr-all', open);
    F.encarte?.show(F.on && UI.settings.visual === 'encarte' && !F.open && !open);
    // Sem letra, no lugar dela fica o que dá para fazer: procurar por ela, escolher um CD ou trazer as primeiras músicas.
    const t = current();
    const say = t ? !has && V.letras.stateOf(t) && V.letras.whyNot(t) : L.tracks.size ? 'Escolher um CD' : 'Adicionar músicas';
    none.hidden = !say;
    if (none.textContent !== (say || '')) none.textContent = say || '';
    none.classList.toggle('btn', !t);
    none.classList.toggle('primary', !t);
    if (t || L.tracks.size) delete none.dataset.act;
    else none.dataset.act = 'add-menu';
    W.paint();
  }
  none.addEventListener('click', () => {
    if (P.current) V.letras.ask(P.current);
    else if (!none.dataset.act) F.visual('encarte');
  });
  // Abre ou fecha a letra inteira.
  function setWhole(on) {
    on = !!on;
    if (whole === on) return;
    if (on && F.open) F.rio.rise(false);
    whole = on;
    stir();
    // Da Coleção, quem abre a letra é o mini player, e é para ele que ela volta.
    if (mini() || UI.settings.visual === 'encarte' || !X.begin()) flip(paintLyr);
    else sing(on);
    kick();
  }
  // O verso cantado sobe para o lugar dele na letra, e os outros aparecem em volta. Fechar é o mesmo caminho: ele desce para
  // baixo do nome. Quem anda é uma cópia, por cima das duas telas: na letra inteira, as pontas da caixa apagam o texto.
  function sing(on) {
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
    const a = text(from);
    const old = on && X.at(X.disc(), deck.getBoundingClientRect());
    const size = from && parseFloat(getComputedStyle(from).fontSize);
    // O texto que a tela de antes mostrava: ao fechar, a linha dele deixa de existir.
    flip(paintLyr, [wave, ctl]);
    const to = on ? line() : verse();
    const b = text(to);
    if (on) {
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
      it.className = 'fx-flying';
      it.textContent = to.textContent;
      for (const k of ['font', 'letterSpacing', 'textAlign', 'textWrap', 'whiteSpace']) it.style[k] = css[k];
      it.style.color = getComputedStyle(fx).color;
      X.prop(X.at(it, { left: b.left, top: b.top, width: Math.ceil(b.width) + 1, height: b.height }), fx);
      const k = size / parseFloat(css.fontSize);
      X.move(it, [{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px,${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${k})` }, { transform: 'none' }], 420, { curve: X.EVEN });
      X.move(to, [{ opacity: 0 }, { opacity: 0 }], 420);
    } else if (to) X.fade(to, 240, { delay: 120 });
    X.end();
  }
  tight.addEventListener('change', () => F.on && paintLyr());
  // O verso também é um botão: abre a letra inteira. Pelo teclado, o foco vai para a seta que a fecha.
  const toLyr = (e) => {
    F.rio.rise(false);
    setWhole(true);
    if (!e.detail) refocus('#fx-back');
  };
  $('#fx-lyr').addEventListener('click', toLyr);
  $('#fx-verso').addEventListener('click', toLyr);

  /* ---------- só a música: sem ninguém mexer, os controles saem de cena ---------- */
  // Tocando, depois de um tempo parado, ficam o disco, o título, a letra e a onda (no toque, também tocar,
  // anterior e próxima). Mexer o mouse, tocar na tela ou usar uma tecla traz tudo de volta. No toque, usar o
  // que continua à vista (os três botões, a onda, arrastar a capa) não traz: dá para ficar assim ouvindo.
  const REST = UI.FINE ? 5000 : 10000;
  let restT = 0;
  let wasIdle = false; // como estava antes do toque de agora (o próprio toque já traz os controles)
  let at = null;
  const busy = () => dragging || !!slide || mini() || document.hidden || !!document.querySelector('.menu, .scrim');
  function arm() {
    clearTimeout(restT);
    if (F.on && P.isPlaying() && !folio()) restT = setTimeout(rest, REST);
  }
  function rest(asked) {
    clearTimeout(restT);
    if (!F.on || !P.current || (asked !== true && !P.isPlaying())) return; // sem música, não há o que deixar na tela
    if (busy()) return arm();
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
    document.addEventListener(n, (e) => resting(e) && !(slide && slide.on) && !e.target.closest('.fx-main, .fx-wave') && setTimeout(() => F.on && stir(), 60), { capture: true, passive: true });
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
  // Entre o mini player e Tocando, quem anda é o disco (passagens.js).
  function flip(change, parts = [deck, $('.fx-type', fx), wave, ctl, cards]) {
    const small = mini();
    const was = parts.map((el) => el.getBoundingClientRect());
    const scene = parts[0] === deck && !!painted && F.on && X.begin();
    const cdAt = scene && disc.getBoundingClientRect();
    const old = scene && !small && !whole && X.disc();
    change();
    if (!F.on || reduce.matches || !fx.animate) return;
    if (scene && small !== mini()) {
      if (small && !whole) return X.grow(was[0]);
      if (old && cdAt.width) return X.shrink(cdAt, old);
    }
    // Um movimento ainda no meio (abrir e fechar rápido) falsearia a medida do lugar novo.
    for (const el of parts) for (const a of el.getAnimations()) if (a.id === 'flip') a.cancel();
    parts.forEach((el, i) => {
      const a = was[i];
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) return;
      const opt = { id: 'flip', duration: 440, easing: 'cubic-bezier(.2,.8,.2,1)' };
      // Entre o mini player e Tocando, a onda e os controles são outros: aparecem no lugar novo.
      const other = (el === ctl || el === wave) && small !== mini();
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
  // O do que está na tela. No fim, o que vale para o Modo CD inteiro.
  F.menu = (el) => {
    const t = folio() ? null : current();
    const mode = [
      ...(canFull ? [{ label: document.fullscreenElement ? 'Sair da tela inteira' : 'Tela inteira', icon: 'expand', key: 'F', run: F.screen }] : []),
      { label: 'Interface Clássica', icon: 'layout', key: UI.FINE ? 'V' : '', run: () => F.setLayout('classica', { tell: true }) },
    ];
    if (F.encarte.open) return F.encarte.menu(el, mode);
    if (F.open || !t) {
      const own = F.rio.items();
      return UI.menu(el, [...own, ...(own.length ? ['-'] : []), ...mode], own.length ? 'A seguir' : 'Modo CD');
    }
    UI.trackMenu(el, t.id, null, 0, {
      first: $('#fx-add').offsetParent ? [] : [{ label: 'Adicionar à playlist', icon: 'plus', sub: UI.playlistSub([t.id]) }],
      last: [...(W.has() ? [{ label: lyrOn ? 'Esconder a letra' : 'Mostrar a letra', icon: 'mic', run: toggleLyr }] : []), '-', ...mode],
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
  let offShow = null;
  F.show = (on, o = {}) => {
    on = !!on;
    if (on === F.on) return;
    F.on = on;
    if (on) {
      UI.closeMenu();
      if (!$('#np').hidden) UI.closeNp();
      opener = document.activeElement;
      fx.classList.toggle('instant', !!o.instant);
      showVisual();
      fx.hidden = false;
      $('#app').inert = true;
      document.documentElement.classList.add('fx-on');
      fit();
      size();
      readColors();
      paint();
      paintLyr();
      const t = current();
      if (t && waveId !== t.id) loadPeaks(t);
      if (!o.instant) (UI.settings.visual === 'encarte' ? books : $('#fx-play')).focus({ preventScroll: true });
      // Voltar (Android) sai do Modo CD que a pessoa abriu; quando ele já abre com o app, voltar sai do app.
      if (!o.instant) offShow = UI.onBack(() => F.show(false));
      stir();
    } else {
      X.stop();
      F.encarte?.reset();
      F.rio.reset();
      whole = false;
      paintLyr();
      if (offShow) offShow = void offShow();
      if (mine && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      clearTimeout(restT);
      fx.classList.remove('idle');
      slide = null;
      disc.style.transform = '';
      cd.freeze();
      fx.hidden = true;
      if ($('#np').hidden) $('#app').inert = false;
      document.documentElement.classList.remove('fx-on');
      pace.stop();
      dragging = false;
      hoverFrac = null;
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
  F.setLayout = (v, o = {}) => {
    v = v === 'fluxo' ? 'fluxo' : 'classica';
    if (UI.settings.layout !== v) {
      UI.settings.layout = v;
      if (UI.saveSettings) UI.saveSettings();
    }
    const was = F.on;
    F.show(v === 'fluxo');
    if (was && !F.on && o.tell) UI.toast(UI.mobile.matches ? 'Interface Clássica. O Modo CD volta pelo botão de CD do Tocando agora ou em Ajustes.' : 'Interface Clássica. O Modo CD volta pelo botão de CD no player ou pela tecla V.', { ms: 5000 });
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
  F.state = () => ({ on: F.on, visual: UI.settings.visual, wave: waveId && waveId === painted ? 'arquivo' : 'regular', lyrics: fx.classList.contains('with-lyr'), whole: fx.classList.contains('lyr-all'), idle: fx.classList.contains('idle'), awake: W.lit, ...F.rio.state() });
  // Os dois botões de "Interface" em Ajustes.
  function paintChoice() {
    for (const b of document.querySelectorAll('[data-act="layout"]')) b.setAttribute('aria-pressed', String(b.dataset.val === (UI.settings.layout || 'classica')));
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
