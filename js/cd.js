/* Trilha · cd.js
 * Em velocidade, cada ponto de tinta deixa um traço circular. A luz da sala continua no mesmo lugar.
 * Calculamos a exposição de uma volta por impressão, sem mover a imagem na tela.
 */
(() => {
  const V = window.V;
  const { lib: L, player: P, u } = V;

  // A serigrafia usa o título do objeto escolhido, inclusive para uma playlist com vários artistas.
  function label(t) {
    const src = P.ctx?.src;
    const pl = !P.fromQueue && src?.type === 'playlist' && L.playlists.get(src.id);
    const album = L.albums.get(L.albumOf.get(t.id));
    const title = pl ? pl.name : album && !album.loose ? album.title : t.album || t.title;
    const artist = pl ? 'PLAYLIST' : album?.artist || L.artistName(t);
    const year = pl ? '' : album?.year || t.year;
    const count = pl ? P.ctx.ids.length : album?.loose ? 1 : album?.tracks.length || 1;
    return { title, artist, year, count };
  }
  function print({ title, artist, year, count }) {
    const fit = (str, n) => {
      const letters = Array.from(str);
      return u.esc(letters.length > n ? letters.slice(0, n - 1).join('') + '…' : str);
    };
    const color = 'hsl(' + u.hueOf(title) + ' 55% 30%)';
    const lines = Array.from({ length: 13 }, (_, i) =>
      `<path d="M218 ${745 + 6 * i} C390 ${605 + 14 * i} 594 ${975 - 16 * i} 782 ${745 + 6 * i}"/>`
    ).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" text-anchor="middle" fill="currentColor" font-weight="800">
      <text x="500" y="177" font-size="36" letter-spacing="6" data-width="522">${fit(artist.toUpperCase(), 30)}</text>
      <text x="500" y="268" font-size="82" letter-spacing="-3" data-width="650">${fit(title, 29)}</text>
      <path fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="12" d="M114 473q22-38 44 0t44 0"/>
      <text x="158" y="545" font-size="46" letter-spacing="-2">Trilha</text>
      <text x="840" y="490" font-size="42" letter-spacing="3">CD</text>
      <text x="840" y="527" font-size="20" letter-spacing="2">${count > 999 ? 'ÁUDIO' : u.plural(count, 'FAIXA', 'FAIXAS')}</text>
      <g fill="none" stroke="${color}" stroke-width="3.2">${lines}</g>
      <text x="500" y="892" font-size="21" letter-spacing="5">${year ? u.esc(String(year)) + '  ·  ' : ''}ÁUDIO DIGITAL</text>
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

  V.cd = disc => {
    const ink = disc.querySelector('.cd-ink');
    const trace = disc.querySelector('.cd-trace');
    const arc = disc.querySelector('.cd-arc');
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
        // Exposição intermediária de 20°. Todas as amostras formam uma única imagem fora da animação.
        const mid = arc.getContext('2d');
        const center = arc.width / 2;
        mid.clearRect(0, 0, arc.width, arc.height);
        mid.save();
        mid.globalCompositeOperation = 'lighter';
        mid.globalAlpha = 1 / 25;
        for (let i = -12; i <= 12; i++) {
          const a = i * Math.PI / 216;
          mid.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), center, center);
          mid.drawImage(img, -center, -center, arc.width, arc.height);
        }
        mid.restore();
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
      label(t) {
        const data = t && label(t);
        const key = JSON.stringify(data);
        if (key === id) return;
        id = key;
        disc.classList.remove('exposed');
        ink.innerHTML = data ? print(data) : '';
        if (ink.clientWidth) fit();
        if (data) void develop(ink.firstElementChild);
      }
    };
  };
  V.cd.print = print;
  V.cd.exposure = exposure;
})();
