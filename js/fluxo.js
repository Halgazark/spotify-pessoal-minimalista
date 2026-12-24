/* Trilha · fluxo.js
 * Fluxo: a interface alternativa para ouvir, em tela cheia, por cima da Clássica (que continua igual).
 *   - o fundo é um campo de cor tirado da capa, que se move devagar e "respira" com o volume da música;
 *   - a capa é um baralho: arrastar para o lado troca de música;
 *   - a onda da música é a barra de progresso: clique ou arraste nela para ir a qualquer ponto;
 *   - o título entra palavra por palavra e, com letra sincronizada, a linha cantada vira o destaque; a
 *     letra também abre inteira;
 *   - sem ninguém mexer, os controles saem de cena e fica só a música;
 *   - embaixo, o "rio" do que ouvir (rio.js), que sobe e vira uma lista.
 * A escolha fica em Ajustes, "Interface" (UI.settings.layout: 'classica' ou 'fluxo'), e vale ao abrir o app.
 * Esc, ou ir para uma tela da Clássica, só esconde o Fluxo até a próxima vez.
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

  const F = { on: false, N, peaks, calmWave, sample, lineAt, fieldColors, titleSize, blend };
  V.fluxo = F;
  if (typeof document === 'undefined' || !document.getElementById('fx')) return;

  /* ---------- tela ---------- */
  const { $, esc } = u;
  const L = V.lib;
  const P = V.player;
  const UI = V.ui;
  const fx = $('#fx');
  const field = fx.querySelector('.fx-field');
  const deck = $('#fx-deck');
  const wave = $('#fx-wave');
  const cv = $('#fx-cv');
  const g = cv.getContext('2d');
  const tip = $('#fx-tip');
  const river = $('#fx-river');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const current = () => (P.current && L.tracks.get(P.current)) || null;

  let opener = null; // quem tinha o foco antes de abrir
  let painted; // id da música desenhada no palco (undefined: nada desenhado ainda)
  let artHTML = '';
  let last = { ctx: null, pos: -1 }; // onde estava no contexto: diz se a troca foi para a frente ou para trás

  /* ---------- palco: capa, título, artistas, cores ---------- */
  function paint() {
    const t = current();
    const id = t ? t.id : null;
    const changed = id !== painted;
    const first = painted === undefined;
    painted = id;
    const c = P.ctx;
    const dir = c && c === last.ctx && c.pos < last.pos ? -1 : 1;
    last = { ctx: c, pos: c ? c.pos : -1 };
    const art = t ? UI.cover(L.coverOf(t), { full: true, hue: u.hueOf(t.album), alt: t.album ? `Capa de ${t.album}` : '', fb: t.cover }) : UI.cover(null);
    if (changed || art !== artHTML) setArt(art, changed && !first ? dir : 0);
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
    // "Tocando de": clicar abre as músicas dali no rio.
    const src = !P.fromQueue && c && c.src;
    const ctx = src && (['liked', 'mix'].includes(src.type) ? src.type : ['album', 'artist', 'playlist', 'genre', 'decade'].includes(src.type) && `${src.type}:${src.id}`);
    $('#fx-from').innerHTML = ctx && t ? `<button type="button" class="fx-src" data-ctx="${esc(ctx)}">${UI.fromHTML()}</button>` : UI.fromHTML();
    const [c1, c2, c3] = fieldColors(t ? L.coverColor(L.coverOf(t)) : [242, 85, 90], t ? t.album : '');
    fx.style.setProperty('--c1', c1);
    fx.style.setProperty('--c2', c2);
    fx.style.setProperty('--c3', c3);
    for (const s of ['#fx-like', '#fx-add', '#fx-menu']) $(s).disabled = !t;
    wave.setAttribute('aria-disabled', String(!t));
    if (changed) {
      setWave(calmWave(), null, true);
      lyr = null;
      text = '';
      lyrIdx = -2;
      if (t) loadPeaks(t);
      // Com letra, a de antes fica até a nova chegar (é logo): senão a letra inteira piscaria na troca.
      if (t && t.lyr) loadLyrics(t);
      else paintLyr();
    }
    kick();
  }

  /* ---------- a capa: troca de música com movimento, e arrastar para trocar ---------- */
  const turn = (dx) => `translateX(${dx.toFixed(1)}px) rotate(${u.clamp(dx / 40, -8, 8).toFixed(2)}deg)`;
  // Põe a capa nova no palco. dir: a de antes sai para a esquerda (1: veio a próxima) ou para a direita
  // (-1); 0 troca sem movimento (o Fluxo abrindo, ou a capa que só agora carregou).
  function setArt(html, dir) {
    const old = $('#fx-art');
    const move = dir && F.on && !F.open && !document.hidden && !reduce.matches && !!old.animate;
    if (move) {
      const out = old.cloneNode(true);
      out.removeAttribute('id');
      out.classList.add('fx-fly');
      out.setAttribute('aria-hidden', 'true');
      out.decoding = 'sync';
      out.style.transform = '';
      deck.append(out);
      const from = slide && slide.on ? turn(slide.dx) : 'translateX(0) rotate(0deg)';
      const a = out.animate([{ transform: from, opacity: 1 }, { transform: `translateX(${-dir * 64}%) rotate(${-dir * 7}deg)`, opacity: 0 }], { duration: slide ? 260 : 420, easing: 'cubic-bezier(.3,0,.6,1)' });
      a.onfinish = a.oncancel = () => out.remove();
    }
    if (html !== artHTML) {
      artHTML = html;
      old.outerHTML = html.replace('class="cover', 'id="fx-art" class="cover');
    }
    const el = $('#fx-art');
    el.style.transform = '';
    if (move && !slide) el.animate([{ transform: 'scale(.88)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  // Arrastar a capa (dedo ou mouse): ela acompanha, a que vem aparece por baixo, e soltar longe o bastante
  // troca de música. Um toque sem arrastar deixa só a música na tela (ou traz os controles de volta).
  let slide = null; // { pid, x, y, w, on, dx, dir, under, hist, calm }
  function peekArt(dir) {
    const t = L.tracks.get(P.peek(dir));
    if (!t) return null;
    const el = document.createElement('div');
    el.className = 'fx-under';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = UI.cover(L.coverOf(t), { full: true, hue: u.hueOf(t.album), fb: t.cover });
    deck.prepend(el);
    return el;
  }
  function slideTo(dx) {
    const s = slide;
    const dir = dx < 0 ? 1 : -1;
    if (dir !== s.dir) {
      if (s.under) s.under.remove();
      s.dir = dir;
      s.under = peekArt(dir);
    }
    s.dx = s.under ? dx : dx * 0.25; // sem música desse lado, a capa resiste
    $('#fx-art').style.transform = turn(s.dx);
    if (s.under) {
      const k = Math.min(1, Math.abs(dx) / (s.w * 0.5));
      s.under.style.opacity = String(k);
      s.under.style.transform = `scale(${(0.86 + 0.14 * k).toFixed(3)})`;
    }
  }
  deck.addEventListener('pointerdown', (e) => {
    if ((slide && slide.on) || F.open || e.button !== 0 || !e.isPrimary) return;
    slide = { pid: e.pointerId, x: e.clientX, y: e.clientY, w: deck.clientWidth, on: false, dx: 0, dir: 0, under: null, hist: [], calm: wasIdle };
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
      if (ok && e.pointerType !== 'mouse' && !s.calm) rest(true);
      return;
    }
    const [t0, d0] = s.hist[0];
    const [t1, d1] = s.hist[s.hist.length - 1];
    const speed = t1 > t0 && e.timeStamp - t1 < 90 ? (d1 - d0) / (t1 - t0) : 0; // px por ms, no fim do gesto
    const enough = Math.abs(s.dx) > s.w * 0.28 || (Math.abs(speed) > 0.45 && Math.abs(s.dx) > 20 && Math.sign(speed) === Math.sign(s.dx));
    const was = painted;
    if (ok && enough && s.under) {
      s.under.style.opacity = '1';
      s.under.style.transform = 'none';
      if (s.dir > 0) P.next();
      else P.prev(true);
    }
    const el = $('#fx-art');
    const gone = () => s.under && s.under.remove();
    if (painted === was) {
      // Não trocou: a capa volta para o lugar.
      const from = turn(s.dx);
      el.style.transform = '';
      if (!reduce.matches && el.animate) el.animate([{ transform: from }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
      gone();
    } else if (el.decode) el.decode().then(gone, gone); // a de baixo segura o lugar até a nova estar pronta
    else gone();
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
  let lastSec = -1;
  let lastDur = -1;
  let dragging = false;
  let dragFrac = 0;
  let dragOf = null; // a música em que o arrasto começou
  let dragAt = null; // no toque: onde o dedo encostou, enquanto não se sabe se é mesmo um arrasto de lado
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
  // A dica: o tempo daquele ponto e, com letra sincronizada, o verso cantado ali.
  function showTip(frac) {
    const dur = P.duration();
    if (!P.current || !dur) return (tip.hidden = true);
    tip.hidden = false;
    tip.textContent = u.fmtTime(frac * dur);
    const i = lineAt(lyr, frac * dur);
    tip.dataset.line = i >= 0 ? lyr[i].s : '';
    const half = tip.offsetWidth / 2;
    tip.style.left = u.clamp(frac * wave.clientWidth, half, Math.max(half, wave.clientWidth - half)) + 'px';
  }
  wave.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !P.current || !P.duration()) return;
    e.preventDefault();
    wave.focus({ preventScroll: true });
    try {
      wave.setPointerCapture(e.pointerId);
    } catch {}
    dragging = true;
    dragOf = P.current;
    dragAt = e.pointerType === 'touch' ? { x: e.clientX, y: e.clientY } : null;
    dragFrac = fracAt(e);
    showTip(dragFrac);
    kick();
  });
  wave.addEventListener('pointermove', (e) => {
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

  /* ---------- letra ---------- */
  // Sincronizada: três linhas no palco (a cantada em destaque) ou inteira, que rola sozinha e em que tocar
  // num verso leva até ele. Sem tempos, só inteira. A escolha vale para as próximas músicas.
  let lyr = null; // linhas com tempo, ou null
  let text = ''; // a letra sem tempos
  let lyrIdx = -2;
  let lyrOn = true;
  let whole = false;
  let hold = 0; // a pessoa rolou a letra: não acompanhar a música até este instante
  let offWhole = null;
  const lines = $('#fx-lyr');
  const all = $('#fx-all');
  let turnLyr = 0;
  async function loadLyrics(t) {
    const my = ++turnLyr;
    const d = await L.lyricsOf(t);
    if (my !== turnLyr || !t || painted !== t.id) return;
    lyr = d && d.synced ? d.synced : null;
    text = d && !d.synced ? String(d.text || '').trim() : '';
    paintLyr();
    kick();
  }
  function paintLyr() {
    const has = !!lyr || !!text;
    const open = has && whole;
    const show = !!lyr && lyrOn && !open;
    const b = $('#fx-lyr-btn');
    b.hidden = !has && !V.letras.stateOf(current()); // sem letra, o botão leva à busca na internet (letras.js)
    b.setAttribute('aria-pressed', String(open || show));
    const w = $('#fx-lyr-all');
    w.hidden = !lyr;
    w.setAttribute('aria-pressed', String(open));
    lines.hidden = !show;
    all.hidden = !open;
    // Voltar (Android) fecha a letra só enquanto ela está à vista (a próxima música pode não ter letra).
    if (open && !offWhole) offWhole = UI.onBack(() => setWhole(false));
    else if (!open && offWhole) offWhole = void offWhole();
    all.innerHTML = !open ? '' : lyr ? lyr.map((l, i) => `<button type="button" class="fx-line" data-i="${i}" tabindex="${i ? -1 : 0}">${esc(l.s) || '♪'}</button>`).join('') : `<p class="fx-plain" tabindex="0">${esc(text)}</p>`;
    all.scrollTop = 0;
    fx.classList.toggle('with-lyr', show);
    fx.classList.toggle('lyr-all', open);
    lyrIdx = -2;
    hold = 0;
    awake();
  }
  // Abre ou fecha a letra inteira.
  function setWhole(on) {
    if (whole === on) return;
    if (on && F.open) F.rio.rise(false);
    whole = on;
    stir();
    flip(paintLyr);
    kick();
  }
  function syncLyr(t) {
    if (!lyr || !(whole || lyrOn)) return;
    const i = lineAt(lyr, t + 0.15);
    if (i === lyrIdx) return;
    const forward = i === lyrIdx + 1;
    const start = lyrIdx === -2;
    lyrIdx = i;
    if (whole) {
      const el = all.children;
      for (let k = 0; k < el.length; k++) {
        el[k].classList.toggle('on', k === i);
        el[k].classList.toggle('past', k < i);
        if (!all.contains(document.activeElement)) el[k].tabIndex = k === Math.max(0, i) ? 0 : -1;
      }
      if (performance.now() >= hold) center(Math.max(0, i), start);
      return;
    }
    const line = (k) => (k >= 0 && k < lyr.length ? lyr[k].s || '♪' : '');
    const [a, b, c] = lines.children;
    a.textContent = line(i - 1);
    b.textContent = i < 0 ? '♪' : line(i);
    c.textContent = line(i + 1);
    if (forward && !reduce.matches && b.animate) {
      [a, b, c].forEach((el, k) => el.animate([{ transform: 'translateY(0.6em)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, delay: k * 50, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
    }
  }
  function center(i, now) {
    const el = all.children[i];
    if (el) all.scrollTo({ top: el.offsetTop - all.clientHeight * 0.36, behavior: now || reduce.matches ? 'auto' : 'smooth' });
  }
  // "Letra" mostra e esconde. Sem tempos, não há as três linhas: abre logo a letra inteira.
  $('#fx-lyr-btn').addEventListener('click', () => {
    if (!lyr && !text) return void V.letras.ask(painted);
    if (!lyr) return setWhole(!whole);
    lyrOn = whole ? false : !lyrOn;
    if (whole) return setWhole(false);
    paintLyr();
    kick();
  });
  $('#fx-lyr-all').addEventListener('click', () => {
    if (whole) lyrOn = true; // volta para as três linhas
    setWhole(!whole);
  });
  lines.addEventListener('click', () => setWhole(true));
  all.addEventListener('click', (e) => {
    const b = e.target.closest('.fx-line');
    if (!b || !lyr) return;
    P.seek(lyr[+b.dataset.i].t);
    hold = 0;
    lyrIdx = -3;
    kick();
  });
  const holdOn = () => (hold = performance.now() + 4000);
  all.addEventListener('wheel', holdOn, { passive: true });
  all.addEventListener('touchmove', holdOn, { passive: true });
  all.addEventListener('keydown', (e) => {
    const b = e.target.closest('.fx-line');
    const to = b && { ArrowDown: b.nextElementSibling, ArrowUp: b.previousElementSibling }[e.key];
    if (!to || e.shiftKey) return;
    e.preventDefault();
    holdOn();
    b.tabIndex = -1;
    to.tabIndex = 0;
    to.focus({ preventScroll: true });
    center(+to.dataset.i);
  });
  // Com a letra inteira aberta e a música tocando, a tela do aparelho não apaga sozinha.
  let lock = null;
  let asking = false;
  async function awake() {
    const want = () => F.on && whole && !!(lyr || text) && P.isPlaying() && !document.hidden && !(V.copia && V.copia.dormant);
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
    if (!want()) awake();
  }

  /* ---------- só a música: sem ninguém mexer, os controles saem de cena ---------- */
  // Tocando, depois de um tempo parado, ficam a capa, o título, a letra e a onda (no toque, também tocar,
  // anterior e próxima). Mexer o mouse, tocar na tela ou usar uma tecla traz tudo de volta. No toque, usar o
  // que continua à vista (os três botões, a onda, arrastar a capa) não traz: dá para ficar assim ouvindo.
  const REST = UI.FINE ? 5000 : 10000;
  let restT = 0;
  let wasIdle = false; // como estava antes do toque de agora (o próprio toque já traz os controles)
  let at = null;
  const busy = () => {
    const a = document.activeElement;
    return dragging || !!slide || F.open || document.hidden || !!document.querySelector('.menu, .scrim') || (!!a && (a.id === 'fx-q' || (river.contains(a) && a.matches(':focus-visible'))));
  };
  function arm() {
    clearTimeout(restT);
    if (F.on && P.isPlaying()) restT = setTimeout(rest, REST);
  }
  function rest(asked) {
    clearTimeout(restT);
    if (!F.on || (asked !== true && !P.isPlaying())) return;
    if (busy()) return arm();
    // No computador saem também os botões do meio: a onda pode descer mais.
    fx.style.setProperty('--drop', Math.round(river.offsetHeight * (UI.FINE ? 0.8 : 0.6)) + 'px');
    fx.classList.add('idle');
  }
  function stir() {
    wasIdle = fx.classList.contains('idle');
    fx.classList.remove('idle');
    arm();
  }
  for (const n of ['keydown', 'wheel']) document.addEventListener(n, () => F.on && stir(), { capture: true, passive: true });
  const resting = (e) => F.on && e.pointerType !== 'mouse' && fx.classList.contains('idle');
  document.addEventListener('pointerdown', (e) => (resting(e) ? (wasIdle = true) : F.on && stir()), { capture: true, passive: true });
  // Os controles só voltam depois do clique do mesmo toque: antes, ele cairia no que acabou de aparecer
  // debaixo do dedo (um cartão invisível até ali começaria a tocar). E se o clique atrasar, não vale.
  for (const n of ['pointerup', 'pointercancel'])
    document.addEventListener(n, (e) => resting(e) && !(slide && slide.on) && !e.target.closest('.fx-main, .fx-wave') && setTimeout(() => F.on && stir(), 60), { capture: true, passive: true });
  fx.addEventListener(
    'click',
    (e) => {
      if (!wasIdle || !e.detail || e.pointerType === 'mouse' || !e.target.closest('.fx-top, .fx-river, .fx-pills, .fx-save, .fx-loud, #fx-shuffle, #fx-repeat')) return;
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
  // O rio que sobe, a letra inteira: cada parte desliza de onde estava para onde ficou. Mede antes, muda,
  // mede depois e anima só a diferença, com transform (nada se rearranja a cada quadro).
  function flip(change) {
    const parts = [deck, fx.querySelector('.fx-type'), wave, fx.querySelector('.fx-ctl'), river];
    const was = parts.map((el) => el.getBoundingClientRect());
    change();
    if (!F.on || reduce.matches || !fx.animate) return;
    // Um movimento ainda no meio (abrir e fechar rápido) falsearia a medida do lugar novo.
    for (const el of parts) for (const a of el.getAnimations()) if (a.id === 'flip') a.cancel();
    parts.forEach((el, i) => {
      const a = was[i];
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) return;
      const opt = { id: 'flip', duration: 440, easing: 'cubic-bezier(.2,.8,.2,1)' };
      if (!a.width || !a.height) return void el.animate([{ opacity: 0 }, { opacity: 1 }], opt);
      const k = el === deck ? a.width / b.width : 1;
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (Math.abs(dx) + Math.abs(dy) < 1 && Math.abs(k - 1) < 0.01) return;
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], opt);
    });
  }

  /* ---------- tela inteira de verdade (só no computador) ---------- */
  const scr = $('#fx-screen');
  scr.hidden = !(UI.FINE && document.fullscreenEnabled);
  let mine = false; // foi o Fluxo que pôs em tela inteira: ao sair dele, volta ao normal
  F.screen = () => {
    if (scr.hidden) return;
    if (document.fullscreenElement) return void document.exitFullscreen().catch(() => {});
    document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => (mine = true), () => {});
  };
  scr.addEventListener('click', F.screen);
  document.addEventListener('fullscreenchange', () => {
    const on = !!document.fullscreenElement;
    if (!on) mine = false;
    scr.setAttribute('aria-pressed', String(on));
    scr.setAttribute('aria-label', on ? 'Sair da tela inteira' : 'Tela inteira');
  });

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
      fx.hidden = false;
      $('#app').inert = true;
      document.documentElement.classList.add('fx-on');
      fit();
      size();
      readColors();
      paint();
      F.rio.start();
      const t = current();
      if (t && waveId !== t.id) loadPeaks(t);
      if (!o.instant) $('#fx-play').focus({ preventScroll: true });
      // Voltar (Android) sai do Fluxo que a pessoa abriu; quando ele já abre com o app, voltar sai do app.
      if (!o.instant) offShow = UI.onBack(() => F.show(false));
      stir();
    } else {
      F.rio.reset();
      if (whole) (whole = false), paintLyr();
      if (offShow) offShow = void offShow();
      if (mine && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      clearTimeout(restT);
      fx.classList.remove('idle');
      slide = null;
      for (const el of deck.querySelectorAll('.fx-under, .fx-fly')) el.remove();
      $('#fx-art').style.transform = '';
      fx.hidden = true;
      if ($('#np').hidden) $('#app').inert = false;
      document.documentElement.classList.remove('fx-on');
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      dragging = false;
      hoverFrac = null;
      tip.hidden = true;
      awake();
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
  // Esc: fecha só o que está aberto dentro do Fluxo (a letra inteira, um álbum, o rio). false: não havia nada.
  F.back = () => (all.hidden ? F.rio.back() : (setWhole(false), true));
  // Esta cópia parou (copias.js): nada de tela acesa nem relógio correndo.
  F.sleep = () => {
    clearTimeout(restT);
    awake();
  };
  // Para o rio.js.
  Object.assign(F, { flip, stir, setWhole });
  Object.defineProperty(F, 'whole', { get: () => whole });
  // Para os testes: o que está na tela agora.
  F.state = () => ({ on: F.on, wave: waveId && waveId === painted ? 'arquivo' : 'regular', lyrics: !lines.hidden, whole: !all.hidden, idle: fx.classList.contains('idle'), awake: !!lock, ...F.rio.state() });
  // Os dois botões de "Interface" em Ajustes.
  function paintChoice() {
    for (const b of document.querySelectorAll('[data-act="layout"]')) b.setAttribute('aria-pressed', String(b.dataset.val === (UI.settings.layout || 'classica')));
  }
  // O teclado do celular cobre a parte de baixo sem mudar o tamanho da página: o Fluxo encolhe para o que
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
    awake();
    clearTimeout(quietT);
    if (!F.on) return;
    // Entre uma música e outra há um instante sem tocar (maior, se o arquivo demora a abrir): só uma pausa
    // de verdade traz os controles.
    if (P.isPlaying()) fx.classList.contains('idle') || arm();
    else quietT = setTimeout(() => F.on && !P.isPlaying() && !P.loading && stir(), 900);
  });
  V.on('time', kick);
  V.on('library', () => F.on && paint());
  V.on('art', () => F.on && paint());
  V.on('lyrics', (id) => F.on && id === painted && loadLyrics(current()));
  V.on('view', paintChoice);
  document.addEventListener('visibilitychange', awake);
})();
