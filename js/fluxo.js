/* Trilha · fluxo.js
 * Fluxo: a interface alternativa para ouvir, em tela cheia, por cima da Clássica (que continua igual).
 *   - o fundo é um campo de cor tirado da capa, que se move devagar e "respira" com o volume da música;
 *   - a onda da música é a barra de progresso: clique ou arraste nela para ir a qualquer ponto;
 *   - o título entra palavra por palavra e, com letra sincronizada, a linha cantada vira o destaque;
 *   - embaixo, um "rio" do que ouvir (a seguir, mix do dia, recentes, álbuns, artistas, playlists,
 *     curtidas e busca) toca sem sair do Fluxo.
 * A escolha fica em Ajustes, "Interface" (UI.settings.layout: 'classica' ou 'fluxo'), e vale ao abrir o app.
 * Esc, ou ir para uma tela da Clássica (um artista, "Ver todos"), só esconde o Fluxo até a próxima vez.
 *
 * A onda de verdade vem do próprio arquivo: só para a música que está tocando, só com o Fluxo aberto,
 * decodificada em baixa resolução (8 kHz) e guardada em memória (as últimas 30). Até ficar pronta, ou se o
 * formato não abrir neste navegador, aparece uma ondulação regular, que não finge ser a música.
 * As contas (peaks, calmWave, sample, lineAt, fieldColors) não usam o DOM e têm teste no Node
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

  const F = { on: false, tab: null, N, peaks, calmWave, sample, lineAt, fieldColors, titleSize, blend };
  V.fluxo = F;
  if (typeof document === 'undefined' || !document.getElementById('fx')) return;

  /* ---------- tela ---------- */
  const { $, esc, icon } = u;
  const L = V.lib;
  const P = V.player;
  const UI = V.ui;
  const fx = $('#fx');
  const field = fx.querySelector('.fx-field');
  const wave = $('#fx-wave');
  const cv = $('#fx-cv');
  const g = cv.getContext('2d');
  const tip = $('#fx-tip');
  const chipsEl = $('#fx-chips');
  const cards = $('#fx-cards');
  const find = $('#fx-find');
  const q = $('#fx-q');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const current = () => (P.current && L.tracks.get(P.current)) || null;
  const TABS = ['next', 'mix', 'recent', 'albums', 'artists', 'playlists', 'liked', 'search'];

  let opener = null; // quem tinha o foco antes de abrir
  let painted; // id da música desenhada no palco (undefined: nada desenhado ainda)
  let artHTML = '';

  /* ---------- palco: capa, título, artistas, cores ---------- */
  function paint() {
    const t = current();
    const id = t ? t.id : null;
    const changed = id !== painted;
    painted = id;
    const art = t ? UI.cover(L.coverOf(t), { full: true, hue: u.hueOf(t.album), alt: t.album ? `Capa de ${t.album}` : '', fb: t.cover }) : UI.cover(null);
    if (art !== artHTML) {
      artHTML = art;
      $('#fx-art').outerHTML = art.replace('class="cover', 'id="fx-art" class="cover');
    }
    const title = t ? t.title : L.tracks.size ? 'Nada tocando' : 'Sua biblioteca está vazia';
    const h = $('#fx-title');
    if (h.dataset.text !== title) {
      h.dataset.text = title;
      h.dataset.len = titleSize(title);
      // Cada palavra entra um pouco depois da anterior (CSS: .fx-title .w).
      h.innerHTML = title.split(/\s+/).filter(Boolean).map((w, i) => `<span class="w" style="--i:${Math.min(i, 12)}">${esc(w)}</span>`).join(' ');
    }
    const sub = $('#fx-sub');
    if (t) {
      const albumId = L.albumOf.get(t.id);
      const al = t.album && albumId ? ` <span aria-hidden="true">·</span> <a data-go="album" data-id="${esc(albumId)}" tabindex="0" role="link">${esc(t.album)}</a>` : '';
      sub.innerHTML = UI.artistLinks(t, 0) + al;
    } else sub.textContent = L.tracks.size ? 'Escolha algo para ouvir aqui embaixo.' : 'Adicione as suas músicas para começar.';
    $('#fx-from').innerHTML = UI.fromHTML();
    const [c1, c2, c3] = fieldColors(t ? L.coverColor(L.coverOf(t)) : [242, 85, 90], t ? t.album : '');
    fx.style.setProperty('--c1', c1);
    fx.style.setProperty('--c2', c2);
    fx.style.setProperty('--c3', c3);
    $('#fx-like').disabled = !t;
    $('#fx-menu').disabled = !t;
    wave.setAttribute('aria-disabled', String(!t));
    if (changed) {
      setWave(calmWave(), null, true);
      lyr = null;
      lyrIdx = -2;
      paintLyrBox();
      if (t) {
        loadPeaks(t);
        loadLyrics(t);
      }
    }
    kick();
  }

  /* ---------- a onda ---------- */
  let data = calmWave(); // a onda desenhada agora
  let waveId = null; // de que música é a onda de verdade desenhada (null: ondulação regular)
  let morph = null; // { from, to, at, buf }: passagem de uma onda para outra
  let dirtyBars = true; // refazer o desenho das barras (tamanho ou onda mudou)
  let barPath = null;
  let lastPx = -1;
  let lastSec = -1;
  let lastDur = -1;
  let dragging = false;
  let dragFrac = 0;
  let hoverFrac = null;
  let hoverDrawn = null;
  let raf = 0;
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
  const cache = new Map(); // id → onda (as últimas 30)
  let want = null;
  const asked = new Set(); // ids já na fila de decodificação
  let chain = Promise.resolve(); // uma decodificação por vez
  function loadPeaks(t) {
    const id = t.id;
    want = id;
    const hit = cache.get(id);
    if (hit) {
      cache.delete(id);
      cache.set(id, hit);
      return setWave(hit, id, !F.on);
    }
    if (!F.on || asked.has(id) || !decodable(t) || !audioCtx()) return;
    asked.add(id);
    chain = chain.then(async () => {
      try {
        await u.sleep(350); // deixa a música começar a tocar antes
        if (want !== id || !F.on) return;
        const blob = await L.getFile(t, false);
        if (want !== id || !F.on || blob.size > (low() ? 24 : 64) * 1048576) return;
        const ab = await decode(await blob.arrayBuffer());
        const chs = [];
        for (let c = 0; c < ab.numberOfChannels; c++) chs.push(ab.getChannelData(c));
        const d = peaks(chs, N);
        cache.set(id, d);
        if (cache.size > 30) cache.delete(cache.keys().next().value);
        if (want === id && F.on) setWave(d, id);
      } catch {
        // formato que o navegador não abre, arquivo sem permissão: fica a ondulação regular
      } finally {
        asked.delete(id);
      }
    });
  }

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

  /* ---------- quadro a quadro (só com o Fluxo aberto e tocando, arrastando ou mudando a onda) ---------- */
  let ampShown = -1;
  function frame(now) {
    raf = 0;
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
    const cur = dragging ? dragFrac * dur : P.time();
    const frac = dur ? u.clamp(cur / dur, 0, 1) : 0;
    const px = Math.round(frac * cv.width);
    if (dirtyBars || px !== lastPx || hoverFrac !== hoverDrawn) {
      draw(frac);
      lastPx = px;
      hoverDrawn = hoverFrac;
    }
    const sec = Math.floor(cur);
    if (sec !== lastSec || dur !== lastDur) {
      lastSec = sec;
      lastDur = dur;
      $('#fx-cur').textContent = u.fmtTime(cur);
      $('#fx-dur').textContent = u.fmtTime(dur);
      wave.setAttribute('aria-valuemax', String(Math.round(dur)));
      wave.setAttribute('aria-valuenow', String(Math.min(Math.round(cur), Math.round(dur))));
      wave.setAttribute('aria-valuetext', `${u.fmtTime(cur)} de ${u.fmtTime(dur)}`);
    }
    const playing = P.isPlaying();
    // O campo de cor "respira" com o volume do trecho que está tocando (CSS: .fx-field, --amp).
    const amp = playing && !reduce.matches ? Math.round(sample(data, frac - 0.003, frac + 0.003) * 20) / 20 : 0;
    if (amp !== ampShown) {
      ampShown = amp;
      field.style.setProperty('--amp', String(amp));
    }
    syncLyr(cur);
    if (playing || busy || dragging) raf = requestAnimationFrame(frame);
  }
  const kick = () => {
    if (F.on && !raf) raf = requestAnimationFrame(frame);
  };

  /* ---------- arrastar, apontar e teclado na onda ---------- */
  const fracAt = (e) => {
    const r = wave.getBoundingClientRect();
    return r.width ? u.clamp((e.clientX - r.left) / r.width, 0, 1) : 0;
  };
  function showTip(frac) {
    const dur = P.duration();
    if (!P.current || !dur) return (tip.hidden = true);
    tip.hidden = false;
    tip.textContent = u.fmtTime(frac * dur);
    tip.style.left = frac * 100 + '%';
  }
  wave.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !P.current || !P.duration()) return;
    e.preventDefault();
    wave.focus({ preventScroll: true });
    try {
      wave.setPointerCapture(e.pointerId);
    } catch {}
    dragging = true;
    dragFrac = fracAt(e);
    showTip(dragFrac);
    kick();
  });
  wave.addEventListener('pointermove', (e) => {
    const f = fracAt(e);
    if (dragging) dragFrac = f;
    else if (e.pointerType === 'mouse' && P.current) hoverFrac = f;
    if (dragging || e.pointerType === 'mouse') showTip(f);
    kick();
  });
  const endDrag = (commit) => {
    if (!dragging) return;
    dragging = false;
    if (commit) P.seek(dragFrac * P.duration());
    if (hoverFrac == null) tip.hidden = true;
    lastPx = -1;
    kick();
  };
  wave.addEventListener('pointerup', () => endDrag(true));
  wave.addEventListener('pointercancel', () => endDrag(false));
  wave.addEventListener('lostpointercapture', () => endDrag(true));
  wave.addEventListener('pointerleave', () => {
    hoverFrac = null;
    if (!dragging) tip.hidden = true;
    kick();
  });
  wave.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || !P.current) return;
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
  new ResizeObserver(size).observe(wave);
  // Tema claro/escuro e cor de destaque mudam no elemento raiz (UI.applyAccent): relê as cores da onda.
  new MutationObserver(() => F.on && readColors()).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => F.on && readColors());

  /* ---------- letra sincronizada ---------- */
  let lyr = null;
  let lyrIdx = -2;
  let lyrOn = true;
  async function loadLyrics(t) {
    const id = t.id;
    const d = await L.lyricsOf(t);
    if (painted !== id) return;
    lyr = d && d.synced ? d.synced : null;
    lyrIdx = -2;
    paintLyrBox();
    kick();
  }
  function paintLyrBox() {
    const b = $('#fx-lyr-btn');
    b.hidden = !lyr;
    b.setAttribute('aria-pressed', String(lyrOn));
    const show = !!lyr && lyrOn;
    $('#fx-lyr').hidden = !show;
    fx.classList.toggle('with-lyr', show);
    lyrIdx = -2;
  }
  function syncLyr(t) {
    if (!lyr || !lyrOn) return;
    const i = lineAt(lyr, t + 0.15);
    if (i === lyrIdx) return;
    const forward = i === lyrIdx + 1;
    lyrIdx = i;
    const line = (k) => (k >= 0 && k < lyr.length ? lyr[k].s || '♪' : '');
    const [a, b, c] = $('#fx-lyr').children;
    a.textContent = line(i - 1);
    b.textContent = i < 0 ? '♪' : line(i);
    c.textContent = line(i + 1);
    if (forward && !reduce.matches && b.animate) {
      [a, b, c].forEach((el, k) => el.animate([{ transform: 'translateY(0.6em)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, delay: k * 50, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
    }
  }
  $('#fx-lyr-btn').addEventListener('click', () => {
    lyrOn = !lyrOn;
    paintLyrBox();
    kick();
  });

  /* ---------- o rio: o que ouvir, sem sair do Fluxo ---------- */
  let shown = []; // itens da fileira de cartões
  let cardTab = 0; // o cartão que recebe o Tab (os outros vão pelas setas)
  let renderedTab = null;
  const trackItem = (id, run, badge) => {
    const t = L.tracks.get(id);
    if (!t) return null;
    const by = L.artistName(t);
    return { art: UI.cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover }), title: t.title, sub: by, badge, tid: id, on: id === P.current, label: `Tocar ${t.title}${by ? `, ${by}` : ''}`, run };
  };
  const albumItem = (a) =>
    a && {
      art: UI.cover(a.cover, { hue: u.hueOf(a.title), fb: a.cover0 }),
      title: a.title,
      sub: [a.artist, a.year || ''].filter(Boolean).join(' · '),
      menu: 'album:' + a.id,
      on: !!P.current && L.albumOf.get(P.current) === a.id,
      label: `Tocar o álbum ${a.title}${a.artist ? `, ${a.artist}` : ''}`,
      run: () => UI.playCtx('album:' + a.id),
    };
  const artistItem = (r) =>
    r && { art: UI.cover(r.cover, { cls: 'round', hue: u.hueOf(r.name), fb: r.cover0 }), title: r.name, sub: 'Artista', menu: 'artist:' + r.id, round: true, label: `Tocar ${r.name}`, run: () => UI.playCtx('artist:' + r.id) };
  const playlistItem = (p) =>
    p && {
      art: UI.mosaic(L.playlistCovers(p), u.hueOf(p.name)),
      title: p.name,
      sub: u.plural(L.playlistTracks(p).length, 'música', 'músicas'),
      menu: 'playlist:' + p.id,
      label: `Tocar a playlist ${p.name}`,
      run: () => UI.playCtx('playlist:' + p.id),
    };
  const likedItem = () => ({ art: `<span class="fx-tile">${icon('heartf')}</span>`, title: 'Curtidas', sub: u.plural(UI.likedIds().length, 'música', 'músicas'), menu: 'liked', label: 'Tocar as Curtidas', run: () => UI.playCtx('liked') });
  const mixItem = () => ({ art: `<span class="fx-tile mix">${icon('spark')}</span>`, title: 'Mix do dia', sub: 'Muda todo dia', menu: 'mix', label: 'Tocar o Mix do dia', run: () => UI.playCtx('mix') });
  const plainItem = (ctx, name, kind) => ({ art: UI.cover(null, { hue: u.hueOf(name) }), title: name, sub: kind, menu: ctx, label: `Tocar ${name}`, run: () => UI.playCtx(ctx) });
  const moreItem = (route, title) => ({ more: true, title, label: `${title} na interface Clássica`, run: () => UI.go(route) });
  function srcItem(s) {
    switch (s.type) {
      case 'album': return albumItem(L.albums.get(s.id));
      case 'artist': return artistItem(L.artists.get(s.id));
      case 'playlist': return playlistItem(L.playlists.get(s.id));
      case 'liked': return likedItem();
      case 'mix': return mixItem();
      case 'genre': {
        const x = L.genres.get(s.id);
        return x && plainItem('genre:' + s.id, x.name, 'Gênero');
      }
      case 'decade': {
        const x = L.decades.get(+s.id);
        return x && plainItem('decade:' + s.id, x.name, 'Década');
      }
    }
    return null;
  }
  const LIMIT = 40;
  function listFor(tab) {
    switch (tab) {
      case 'next': {
        const up = P.upcoming(LIMIT);
        const list = up.queue.map((id, i) => trackItem(id, () => P.playQueued(i), 'Na fila'));
        up.next.forEach((id, k) => list.push(trackItem(id, () => P.playUpcoming(k))));
        return { list, empty: P.current ? 'Nada depois desta música. Escolha algo em Mix do dia, Recentes ou Álbuns.' : 'Nada tocando. Escolha algo em Mix do dia, Recentes ou Álbuns.' };
      }
      case 'mix':
        return { list: L.dailyMix().map((id, k) => trackItem(id, () => UI.playCtx('mix', { index: k }))), empty: 'Nenhuma música disponível para o mix de hoje.' };
      case 'recent':
        return { list: L.recentSources(16).map(srcItem), empty: 'O que você ouvir aparece aqui.' };
      case 'albums': {
        const all = [...L.albums.values()].filter((a) => !a.loose).sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || (b.added || 0) - (a.added || 0) || u.cmp(a.title, b.title));
        const list = all.slice(0, LIMIT).map(albumItem);
        if (all.length > LIMIT) list.push(moreItem('albuns', `Ver todos os ${u.num(all.length)} álbuns`));
        return { list, empty: 'Nenhum álbum ainda.' };
      }
      case 'artists': {
        const all = [...L.artists.values()].sort((a, b) => (b.plays || 0) - (a.plays || 0) || b.tracks.length - a.tracks.length || u.cmp(a.name, b.name));
        const list = all.slice(0, LIMIT).map(artistItem);
        if (all.length > LIMIT) list.push(moreItem('artistas', `Ver todos os ${u.num(all.length)} artistas`));
        return { list, empty: 'Nenhum artista ainda.' };
      }
      case 'playlists':
        return { list: [...L.playlists.values()].sort((a, b) => b.updated - a.updated).map(playlistItem), empty: 'Nenhuma playlist ainda. Dá para criar na interface Clássica.' };
      case 'liked': {
        const ids = UI.likedIds();
        const list = ids.slice(0, LIMIT).map((id, k) => trackItem(id, () => UI.playCtx('liked', { index: k })));
        if (ids.length > LIMIT) list.push(moreItem('curtidas', `Ver todas as ${u.num(ids.length)} curtidas`));
        return { list, empty: 'Curta músicas com o coração para elas aparecerem aqui.' };
      }
    }
    return { list: [], empty: '' };
  }
  // Busca: o melhor resultado (artista ou álbum) primeiro, depois as músicas, os artistas e os álbuns.
  function found() {
    const text = q.value.trim();
    const r = text && L.search(text);
    if (!r) return { list: [], empty: 'Digite o nome de uma música, de um artista ou de um álbum.' };
    const src = { type: 'search', id: text, name: `“${text}”` };
    const ids = r.tracks.slice(0, 50);
    const top = r.top && r.top.type !== 'track' ? r.top : null;
    const list = [
      top && (top.type === 'artist' ? artistItem(top.item) : albumItem(top.item)),
      ...ids.slice(0, 12).map((id, k) => trackItem(id, () => P.playContext(ids, k, src))),
      ...r.artists.slice(0, 6).filter((id) => !top || top.item.id !== id).map((id) => artistItem(L.artists.get(id))),
      ...r.albums.slice(0, 8).filter((id) => !top || top.item.id !== id).map((id) => albumItem(L.albums.get(id))),
    ];
    return { list, empty: `Nada encontrado para “${text}”.` };
  }
  const cardHTML = (it, i) =>
    `<button type="button" class="fx-card${it.on ? ' on' : ''}${it.round ? ' round' : ''}${it.more ? ' more' : ''}" data-i="${i}" tabindex="${i === cardTab ? 0 : -1}"${it.menu ? ` data-menu="${esc(it.menu)}"` : ''}${it.tid ? ` data-tid="${esc(it.tid)}"` : ''} aria-label="${esc(it.label)}">${
      it.more ? `<span>${esc(it.title)}</span>${icon('right')}` : `${it.art}<span class="fx-ct"><b>${esc(it.title)}</b><span>${esc(it.sub || '')}</span></span>${it.badge ? `<span class="fx-tag">${esc(it.badge)}</span>` : ''}`
    }</button>`;
  function renderRiver() {
    if (!F.on) return;
    const empty = !L.tracks.size;
    chipsEl.hidden = empty;
    if (empty) {
      find.hidden = true;
      shown = [];
      renderedTab = null;
      cards.innerHTML = `<div class="fx-start"><p>Adicione as suas músicas para ouvir no Fluxo.</p><button class="btn primary sm" data-act="add-folder">${icon('folder')}Adicionar pasta</button><button class="btn sm" data-act="add-files">${icon('file')}Escolher arquivos</button></div>`;
      return;
    }
    find.hidden = F.tab !== 'search';
    const r = F.tab === 'search' ? found() : listFor(F.tab);
    const act = document.activeElement;
    const had = act && act.classList && act.classList.contains('fx-card') && cards.contains(act) ? +act.dataset.i : -1;
    const keep = renderedTab === F.tab ? cards.scrollLeft : 0;
    renderedTab = F.tab;
    shown = r.list.filter(Boolean);
    cardTab = u.clamp(cardTab, 0, Math.max(0, shown.length - 1));
    cards.innerHTML = shown.length ? shown.map(cardHTML).join('') : `<p class="fx-empty">${esc(r.empty)}</p>`;
    cards.scrollLeft = keep;
    if (had >= 0 && shown.length) focusCard(Math.min(had, shown.length - 1), true);
  }
  const renderSoon = u.debounce(renderRiver, 80);
  const renderLater = u.debounce(renderRiver, 400);
  function focusCard(i, keepScroll) {
    const list = cards.querySelectorAll('.fx-card');
    const b = list[i];
    if (!b) return;
    cardTab = i;
    for (const c of list) c.tabIndex = c === b ? 0 : -1;
    b.focus({ preventScroll: true });
    if (!keepScroll) b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduce.matches ? 'auto' : 'smooth' });
  }
  function chip(name, focus) {
    if (!TABS.includes(name)) name = 'next';
    if (F.tab !== name) cardTab = 0;
    F.tab = name;
    for (const b of chipsEl.querySelectorAll('[role="tab"]')) {
      const on = b.dataset.chip === name;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    }
    const sel = $('#fx-chip-' + name);
    $('#fx-panel').setAttribute('aria-labelledby', sel.id);
    fx.classList.toggle('searching', name === 'search');
    renderRiver();
    if (focus) (name === 'search' ? q : sel).focus({ preventScroll: true });
    if (chipsEl.scrollWidth > chipsEl.clientWidth) sel.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  // Primeira aba: o que vem a seguir, se houver; senão o que tocou por último; senão o mix do dia.
  const firstTab = () => {
    const up = P.upcoming(1);
    return up.queue.length || up.next.length ? 'next' : L.history.length ? 'recent' : 'mix';
  };

  chipsEl.addEventListener('click', (e) => {
    const b = e.target.closest('[role="tab"]');
    if (b) chip(b.dataset.chip, b.dataset.chip === 'search');
  });
  cards.addEventListener('click', (e) => {
    const b = e.target.closest('.fx-card');
    const it = b && shown[+b.dataset.i];
    if (!it || !it.run) return;
    UI.touched = true;
    cardTab = +b.dataset.i;
    it.run();
  });
  cards.addEventListener('focusin', (e) => {
    const b = e.target.closest('.fx-card');
    if (!b || +b.dataset.i === cardTab) return;
    cardTab = +b.dataset.i;
    for (const c of cards.querySelectorAll('.fx-card')) c.tabIndex = c === b ? 0 : -1;
  });
  // Menu da música (clique com o botão direito ou tecla de menu). Álbuns, artistas e playlists têm
  // data-menu, que o app.js já trata.
  cards.addEventListener('contextmenu', (e) => {
    const b = e.target.closest('.fx-card[data-tid]');
    if (!b) return;
    e.preventDefault();
    const r = b.getBoundingClientRect();
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    UI.trackMenu(inside ? { x: e.clientX, y: e.clientY } : b, b.dataset.tid);
  });
  // Roda do mouse na vertical rola a fileira na horizontal.
  cards.addEventListener(
    'wheel',
    (e) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || cards.scrollWidth <= cards.clientWidth) return;
      e.preventDefault();
      cards.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    },
    { passive: false }
  );
  q.addEventListener('input', u.debounce(() => F.tab === 'search' && renderRiver(), 150));
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && q.value) {
      e.preventDefault();
      e.stopPropagation();
      q.value = '';
      renderRiver();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const it = shown[0];
      if (it && it.run) it.run();
    } else if (e.key === 'ArrowDown' && shown.length) {
      e.preventDefault();
      focusCard(cardTab);
    }
  });
  // Setas entre as abas e entre os cartões; ↓ das abas vai para os cartões, ↑ dos cartões volta.
  fx.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    const tabEl = e.target.closest && e.target.closest('#fx-chips [role="tab"]');
    if (tabEl) {
      const tabs = [...chipsEl.querySelectorAll('[role="tab"]')];
      const i = tabs.indexOf(tabEl);
      const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: tabs.length - 1 }[k];
      if (to != null && tabs[to]) {
        e.preventDefault();
        chip(tabs[to].dataset.chip, true);
      } else if (k === 'ArrowDown' && shown.length && F.tab !== 'search') {
        e.preventDefault();
        focusCard(cardTab);
      }
      return;
    }
    const card = e.target.closest && e.target.closest('.fx-card');
    if (card) {
      const i = +card.dataset.i;
      const to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: shown.length - 1 }[k];
      if (to != null && to >= 0 && to < shown.length) {
        e.preventDefault();
        focusCard(to);
      } else if (to != null) e.preventDefault(); // na ponta: não deixa a seta virar "voltar 5 s"
      else if (k === 'ArrowUp') {
        e.preventDefault();
        (F.tab === 'search' ? q : $('#fx-chip-' + F.tab)).focus({ preventScroll: true });
      }
    }
  });

  /* ---------- abrir, fechar e escolher a interface ---------- */
  const visible = (el) => el && el.offsetParent !== null && el;
  F.show = (on, o = {}) => {
    on = !!on;
    if (on === F.on) return;
    F.on = on;
    if (on) {
      UI.closeMenu();
      if (!$('#np').hidden) UI.closeNp();
      opener = document.activeElement;
      fx.classList.toggle('instant', !!o.instant);
      fx.hidden = false;
      $('#app').inert = true;
      document.documentElement.classList.add('fx-on');
      if (!F.tab) F.tab = firstTab();
      size();
      readColors();
      paint();
      chip(F.tab);
      const t = current();
      if (t && waveId !== t.id) loadPeaks(t);
      if (!o.instant) $('#fx-play').focus({ preventScroll: true });
    } else {
      fx.hidden = true;
      if ($('#np').hidden) $('#app').inert = false;
      document.documentElement.classList.remove('fx-on');
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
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
    // Recarregar a página (F5) volta como estava nesta aba, com o Fluxo aberto ou não (app.js, boot).
    try {
      sessionStorage.setItem('trilha:fluxo', on ? '1' : '0');
    } catch {}
    paintChoice();
    V.emit('fluxo', on);
  };
  // Escolha explícita (Ajustes, botão "Clássica", botão de onda, tecla V): guarda para a próxima vez.
  F.setLayout = (v, o = {}) => {
    v = v === 'fluxo' ? 'fluxo' : 'classica';
    if (UI.settings.layout !== v) {
      UI.settings.layout = v;
      if (UI.saveSettings) UI.saveSettings();
    }
    const was = F.on;
    F.show(v === 'fluxo');
    if (was && !F.on && o.tell) UI.toast(UI.mobile.matches ? 'Interface Clássica. O Fluxo volta pelo botão de onda do Tocando agora ou em Ajustes.' : 'Interface Clássica. O Fluxo volta pelo botão de onda no player ou pela tecla V.', { ms: 5000 });
    paintChoice();
  };
  F.chip = (name, focus) => {
    if (F.on) chip(name, focus);
  };
  // Para os testes: o que está na tela agora.
  F.state = () => ({ on: F.on, tab: F.tab, wave: waveId && waveId === painted ? 'arquivo' : 'regular', lyrics: !fx.querySelector('#fx-lyr').hidden, cards: shown.length });
  // Os dois botões de "Interface" em Ajustes.
  function paintChoice() {
    for (const b of document.querySelectorAll('[data-act="layout"]')) b.setAttribute('aria-pressed', String(b.dataset.val === (UI.settings.layout || 'classica')));
  }

  /* ---------- eventos ---------- */
  V.on('track', () => {
    if (!F.on) return;
    paint();
    renderSoon();
  });
  V.on('state', kick);
  V.on('time', kick);
  V.on('mode', () => F.on && F.tab === 'next' && renderSoon());
  V.on('queue', () => F.on && F.tab === 'next' && renderSoon());
  V.on('library', () => {
    if (!F.on) return;
    paint();
    renderLater();
  });
  V.on('art', () => {
    if (!F.on) return;
    paint();
    renderLater();
  });
  V.on('playlists', () => F.on && renderLater());
  V.on('like', () => F.on && (F.tab === 'liked' || F.tab === 'recent') && renderLater());
  V.on('view', paintChoice);
})();
