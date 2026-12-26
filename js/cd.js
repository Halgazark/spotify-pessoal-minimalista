/* Trilha · cd.js
 * Em velocidade, cada ponto de tinta deixa um traço circular. A luz da sala continua no mesmo lugar.
 * A média da volta e o desfoque em arco são preparados uma vez por impressão.
 */
(() => {
  const V = window.V;
  const { lib: L, player: P, u } = V;

  // A caixa e o aparelho dividem a mesma matriz. A cor é a que já está na biblioteca do aparelho.
  function edition(a, playlist) {
    if (playlist) {
      const covers = L.playlistCovers(a);
      return { id: a.id, title: a.name, artist: 'PLAYLIST', year: '', count: L.playlistTracks(a).length,
        color: covers.map(L.coverColor).find(Boolean) || null };
    }
    return { id: a.id, title: a.title, artist: a.artist, year: a.year, count: a.tracks.length,
      color: L.coverColor(a.cover) || L.coverColor(a.cover0) };
  }
  function label(t) {
    const src = P.ctx?.src;
    const pl = !P.fromQueue && src?.type === 'playlist' && L.playlists.get(src.id);
    if (pl) return edition(pl, true);
    const album = L.albums.get(L.albumOf.get(t.id));
    if (album && !album.loose) return edition(album, false);
    return { id: t.id, title: t.album || t.title, artist: L.artistName(t), year: t.year, count: 1, color: L.coverColor(L.coverOf(t)) };
  }

  // Seis composições de serigrafia. A família vem do crédito e do título. A edição escolhe
  // a segunda tinta, a posição dos detalhes e a largura das faixas, inclusive sem capa.
  function print({ id, title, artist, year, count, color }, slot = 'deck') {
    const family = parseInt(u.hashId(artist + '/' + title), 36) % 6;
    const code = u.hashId(JSON.stringify([id, artist, title, year]));
    const rnd = u.rng(parseInt(code, 36));
    const [h, s] = color ? u.rgbToHsl(...color) : [0, 0];
    const hue = s < .12 ? u.hueOf(code) : h;
    const tone = (sat, lum, shift = 0) => 'rgb(' + u.hslToRgb((hue + shift + 360) % 360, sat, lum).join(',') + ')';
    const dark = tone(.48, .105 + rnd() * .095);
    const paper = tone(.44, .94);
    const main = tone(u.clamp(s + .28, .62, .94), .40 + rnd() * .12);
    const accent = tone(.88, .64, (rnd() > .5 ? 1 : -1) * (23 + rnd() * 66));
    const variant = Math.round(68 * rnd());
    const fit = (str, n) => {
      const letters = Array.from(str);
      return u.esc(letters.length > n ? letters.slice(0, n - 1).join('') + '…' : str);
    };
    const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
    const ring = (r, width, ink) => `<circle cx="500" cy="500" r="${r}" fill="none" stroke="${ink}" stroke-width="${width}"/>`;
    const path = (ink, d) => `<path fill="${ink}" d="${d}"/>`;
    const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
    const bottom = family === 2 || family === 4;
    const light = family === 0 || family === 5;
    let art;
    switch (family) {
      case 0: // Planetário
        art = dot(500, 500, 474, dark) + ring(441, 26, main)
          + dot(705, 712, 88 + variant, accent)
          + `<ellipse cx="500" cy="524" rx="545" ry="63" transform="matrix(.94 -.342 .342 .94 -149 195)" stroke="${paper}" stroke-width="6" fill="none"/>`
          + repeat(27, () => dot(Math.round(rnd() * 1000), 330 + Math.round(rnd() * 480), 2 + Math.round(rnd() * 4), paper))
          + ring(460, 8, main);
        break;
      case 1: // Cordilheira
        art = dot(500, 500, 471, paper) + dot(700, 482, 128 + variant, main)
          + path(accent, 'M0 403L230 345 558 611 870 396 1000 464V1000H0Z')
          + path(main, 'M0 638L280 467 622 760 922 538 1000 610V1000H0Z')
          + path(dark, 'M0 502L420 751 682 630 1000 738V1000H0Z') + ring(458 - variant, 6, paper);
        break;
      case 2: // Colunas em perspectiva
        art = path(dark, 'M0 0H1000V596L0 302Z')
          + repeat(10, i => {
            const x = i * 104, y = 350 - variant + Math.round(240 * rnd());
            return path([main, accent, dark][i % 3], `M${x} ${y}l94 -70v${720 - y}l-94 70Z`);
          }) + ring(450, 38, main) + ring(470, 6, dark);
        break;
      case 3: // Sol recortado
        art = ring(443, 48, main)
          + path(dark, 'M0 554H1000V1000H0Z')
          + dot(484 + variant, 616, 265, main)
          + repeat(8, i => path(i < 5 ? accent : dark, `M0 ${610 + 34 * i}h1000v${6 + i * 3}H0Z`))
          + ring(206, 28, accent);
        break;
      case 4: // Eclipse
        art = path(dark, 'M0 0H1000V445L0 690Z') + `<path d="M150 647A${335 + variant} ${335 + variant} 0 1 1 850 647" stroke="${main}" stroke-width="46" fill="none"/>`
          + dot(505, 232, 128, accent) + dot(564 + variant, 188, 136, dark)
          + path(paper, 'M278 230l9 32 32 9-32 8-9 32-8-32-32-8 32-9ZM711 227l6 20 20 6-20 5-6 21-5-21-21-5 21-6Z')
          + ring(452, 14, accent);
        break;
      default: // Maré
        art = path(dark, 'M0 0H1000V414Q650 662 0 380Z')
          + path(main, `M0 324Q480 ${490 + variant} 1000 353V691Q622 838 0 590Z`)
          + repeat(6, i => path(i === 2 ? accent : paper, `M0 ${442 + 28 * i}C330 295 600 840 1000 ${467 + i * 27}v12C611 859 330 326 0 ${461 + i * 28}Z`))
          + ring(441, 14, main);
    }
    const topInk = light ? paper : dark;
    const type = family === 1 || family === 4 ? 'font-family="serif" font-style="italic"' : '';
    const marks = family === 0 || family === 4 || family === 2 ? paper : dark;
    const mask = 'cd-plate-' + u.esc(slot);
    // Furo, anel de fixação e borda ficam sem tinta. O metal transparece sob a serigrafia.
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" text-anchor="middle" font-weight="800">
      <defs><clipPath id="${mask}"><path clip-rule="evenodd" d="M24 500a476 476 0 1 0 952 0a476 476 0 1 0 -952 0M317 500a183 183 0 1 0 366 0a183 183 0 1 0 -366 0"/></clipPath></defs>
      <g clip-path="url(#${mask})">
        <g opacity=".86">${art}</g>
        <g fill="${topInk}">
          <text x="500" y="${bottom ? 863 : 172}" font-size="34" letter-spacing="6" data-width="484">${fit(artist.toUpperCase(), 30)}</text>
          <text x="500" y="${bottom ? 797 : 268}" ${type} font-size="82" letter-spacing="-3" data-width="646">${fit(title, 29)}</text>
        </g>
        <g fill="${marks}" stroke="${marks === dark ? paper : dark}" stroke-width="3" paint-order="stroke">
          <path fill="none" stroke="${marks}" stroke-linecap="round" stroke-width="11" d="M130 470q22-38 44 0t44 0"/>
          <text x="174" y="528" font-size="42" letter-spacing="-2">Trilha</text>
          <text x="826" y="488" font-size="43" letter-spacing="3">CD</text>
          <text x="826" y="524" font-size="20" letter-spacing="2">${count > 999 ? 'ÁUDIO' : u.plural(count, 'FAIXA', 'FAIXAS')}</text>
        </g>
        <text x="500" y="${bottom ? 104 : 910}" fill="${family === 5 ? dark : paper}" font-size="21" letter-spacing="4">${year ? u.esc(String(year)) + '  ·  ' : ''}ÁUDIO DIGITAL</text>
      </g>
    </svg>`;
  }

  // Média angular em anéis de um pixel. Transparência entra na média, sem escurecer as bordas das letras.
  function exposure(pixels, size) {
    const radius = size / 2;
    const rings = Array.from({ length: radius }, () => [0, 0, 0, 0, 0]);
    for (let y = 0, offset = 0; y < size; y++) {
      const dy = y + .5 - radius;
      for (let x = 0; x < size; x++, offset += 4) {
        const dx = x + .5 - radius;
        const ring = rings[Math.floor(Math.sqrt(dx * dx + dy * dy))];
        if (!ring) continue;
        const a = pixels[offset + 3];
        ring[0] += pixels[offset] * a;
        ring[1] += pixels[offset + 1] * a;
        ring[2] += pixels[offset + 2] * a;
        ring[3] += a;
        ring[4]++;
      }
    }
    return rings.map(([r, g, b, a, n]) => a ? [Math.round(r / a), Math.round(g / a), Math.round(b / a), a / (255 * n)] : [0, 0, 0, 0]);
  }

  // Na imagem móvel, conserve as cores do arco, limitando a oscilação de luminosidade
  // em relação à média de cada raio. Evita piscar quando metade do desenho é muito clara.
  function balance(data, rings, size) {
    const half = size / 2;
    for (let y = 0, i = 0; y < size; y++) {
      const dy = y + .5 - half;
      for (let x = 0; x < size; x++, i += 4) {
        const dx = x + .5 - half;
        const base = rings[Math.floor(Math.sqrt(dx * dx + dy * dy))];
        if (!base?.[3]) {
          data[i + 3] = 0;
          continue;
        }
        const a = data[i + 3] / 255;
        const r = a * data[i] - base[3] * base[0];
        const g = a * data[i + 1] - base[3] * base[1];
        const b = a * data[i + 2] - base[3] * base[2];
        const light = .213 * r + .715 * g + .072 * b;
        const limit = 19 - .038 * (.213 * base[0] + .715 * base[1] + .072 * base[2]);
        const shine = u.clamp(light - (a - base[3]) * 180, -limit, limit);
        data[i] = base[0] + shine + r - light;
        data[i + 1] = base[1] + shine + g - light;
        data[i + 2] = base[2] + shine + b - light;
        data[i + 3] = base[3] * 255;
      }
    }
  }

  // CD de áudio a 1,22 m/s. A área lida cresce com os segundos gravados (raios de 25 a 58 mm).
  // A posição é a do programa original, inclusive quando o aleatório pula entre as faixas.
  function rate(seconds) {
    const radius = Math.sqrt(25 ** 2 + (58 ** 2 - 25 ** 2) * u.clamp(seconds / (74 * 60), 0, 1));
    return 1220 / (2 * Math.PI * radius); // voltas por segundo
  }
  function startOf(t) {
    const ctx = P.ctx;
    const album = L.albums.get(L.albumOf.get(t.id));
    const ids = !P.fromQueue && ctx?.src?.type === 'playlist' ? ctx.ids : album && !album.loose ? album.tracks : [];
    let at = 0;
    for (const id of ids) {
      if (id === t.id) return at;
      at += L.tracks.get(id)?.duration || 0;
    }
    return 0;
  }
  function motor() {
    let last, phase = 0, speed = 0, brake;
    function reset() {
      last = brake = null;
      phase = speed = 0;
    }
    function step(now, playing, seconds) {
      const dt = last == null ? 0 : u.clamp((now - last) / 1000, 0, .1);
      last = now;
      if (playing) {
        brake = null;
        const next = speed + u.clamp(rate(seconds) - speed, -20 * dt, 20 * dt);
        phase = (phase + dt * (speed + next) / 2) % 1;
        speed = next;
      } else if (speed) {
        // Escolhe uma volta inteira à frente para frear até a posição de leitura.
        if (!brake) {
          const turns = Math.ceil(phase + speed * .135) - phase;
          const duration = Math.min(.8, 2 * turns / speed);
          brake = { phase, turns, duration, entry: speed * duration / turns, elapsed: 0 };
        }
        brake.elapsed += dt;
        const t = Math.min(1, brake.elapsed / brake.duration);
        // A curva cúbica parte da velocidade atual e termina em zero, mesmo ao pausar durante a partida.
        const rest = 1 - t;
        const distance = (3 - 2 * t) * t * t + brake.entry * t * rest * rest;
        phase = (brake.phase + brake.turns * distance) % 1;
        speed = rest * (6 * t + brake.entry * (1 - 3 * t)) * brake.turns / brake.duration;
        if (t === 1) reset();
      } else last = null;
      return { phase, speed };
    }
    return { step, reset };
  }

  V.cd = disc => {
    const ink = disc.querySelector('.cd-ink');
    const trace = disc.querySelector('.cd-trace');
    const arc = disc.querySelector('.cd-arc');
    const rotor = disc.querySelector('.cd-rotor');
    const drive = motor();
    let start = 0;
    function freeze() {
      drive.reset();
      if (!rotor.style.transform) return;
      rotor.style.transform = ink.style.opacity = arc.style.opacity = trace.style.opacity = '';
    }
    function frame(now, playing, time) {
      if (!disc.classList.contains('exposed')) return false;
      const { phase, speed } = drive.step(now, playing, start + time);
      if (!speed) {
        if (!playing) freeze();
        return false;
      }
      // Só as tintas mudam de ângulo. Os reflexos no policarbonato ficam na direção da luz.
      rotor.style.transform = 'rotate(' + phase + 'turn)';
      const blur = Math.min(1, speed / 3);
      const blend = Math.round(Math.min(1, speed / 7.8) * 100) / 100;
      ink.style.opacity = 1 - blur;
      arc.style.opacity = blur * (.96 - .32 * blend);
      trace.style.opacity = blur * (.42 + .28 * blend);
      return true;
    }
    let id;
    // A origem é o mesmo SVG local com os nomes já escapados. O trabalho independe do tamanho da tela.
    async function develop(svg) {
      try {
        const size = trace.width;
        const half = size / 2;
        const img = new Image();
        const copy = svg.cloneNode(true);
        copy.setAttribute('width', size);
        copy.setAttribute('height', size);
        copy.setAttribute('font-family', 'sans-serif');
        copy.setAttribute('color', getComputedStyle(ink).color);
        img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy));
        await img.decode();
        if (ink.firstElementChild !== svg) return; // já está em outro CD
        const ctx = trace.getContext('2d', { willReadFrequently: true });
        ctx.clearRect(0, 0, size, size);
        ctx.drawImage(img, 0, 0);
        const rings = exposure(ctx.getImageData(0, 0, size, size).data, size);
        const light = ctx.createRadialGradient(half, half, 0, half, half, half);
        rings.forEach(([r, g, b, a], i) => light.addColorStop((i + .5) / half, 'rgba(' + [r, g, b, a].join(',') + ')'));
        ctx.clearRect(0, 0, size, size);
        ctx.fillStyle = light;
        ctx.fillRect(0, 0, size, size);
        // Uma exposição de 116° preserva a passagem das cores, sem letras piscando a cada volta.
        const mid = arc.getContext('2d', { willReadFrequently: true });
        const center = arc.width / 2;
        mid.clearRect(0, 0, arc.width, arc.height);
        mid.save();
        mid.globalCompositeOperation = 'lighter';
        mid.globalAlpha = 1 / 51;
        for (let i = -25; i <= 25; i++) {
          const a = i * 58 * Math.PI / (25 * 180);
          mid.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), center, center);
          mid.drawImage(img, -center, -center, arc.width, arc.height);
        }
        mid.restore();
        const moving = mid.getImageData(0, 0, size, size);
        balance(moving.data, rings, size);
        mid.putImageData(moving, 0, 0);
        disc.classList.add('exposed');
      } catch {
        // Se o navegador recusar a leitura do canvas, permanece a impressão nítida e imóvel.
      }
    }
    function fit() {
      for (const el of ink.querySelectorAll('text[data-width]')) {
        el.removeAttribute('textLength');
        const width = Number(el.dataset.width);
        if (el.getComputedTextLength() > width) {
          el.setAttribute('lengthAdjust', 'spacingAndGlyphs');
          el.setAttribute('textLength', width);
        }
      }
    }
    // O álbum pode ter sido escolhido com o aparelho ainda oculto atrás da coleção.
    new ResizeObserver(() => { if (ink.clientWidth) fit(); }).observe(ink);
    document.fonts.addEventListener('loadingdone', fit);
    return {
      frame, freeze,
      label(t) {
        start = t ? startOf(t) : 0;
        const data = t && label(t);
        const key = JSON.stringify(data);
        if (key === id) return;
        id = key;
        freeze();
        disc.classList.remove('exposed');
        ink.innerHTML = data ? print(data) : '';
        if (ink.clientWidth) fit();
        if (data) void develop(ink.firstElementChild);
      }
    };
  };
  V.cd.print = print;
  V.cd.sleeve = (a, playlist, slot) => print(edition(a, playlist), 'case' + slot);
  V.cd.exposure = exposure;
  V.cd.motor = motor;
  V.cd.rate = rate;
})();
