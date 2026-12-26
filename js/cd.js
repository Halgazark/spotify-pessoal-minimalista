/* Trilha · cd.js
 * O metal reflete o ambiente. A impressão e as presilhas giram com o disco.
 * Só o relógio de fluxo.js move o CD. Pausar e retomar preservam o ângulo, inclusive durante a frenagem.
 */
(() => {
  const V = window.V;
  const { lib: L, player: P, u } = V;

  // Integra a velocidade ao longo do intervalo, em vez de avançar um passo por quadro.
  function motor() {
    let speed = 0, angle = 0, last = null;
    function advance(now, playing) {
      const dt = last === null ? 0 : Math.min(.1, Math.max(0, now - last) / 1000);
      const target = playing ? 112 : 0; // giro em câmera lenta para acompanhar a impressão
      const tau = playing ? .32 : .14;
      const gain = -Math.expm1(-dt / tau);
      angle = (angle + target * dt + (speed - target) * tau * gain) % 360;
      speed += (target - speed) * gain;
      if (Math.abs(speed - target) < .5) speed = target;
      last = speed || playing ? now : null;
      return angle;
    }
    function freeze(reset) {
      last = null;
      speed = 0;
      if (reset) angle = 0;
    }
    return { advance, freeze, moving: () => speed !== 0 };
  }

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

  V.cd = disc => {
    const ink = disc.querySelector('.cd-ink');
    const optic = disc.querySelector('.cd-optic');
    const spin = motor();
    let id, lastAngle;
    function rotate(angle) {
      if (angle === lastAngle) return;
      lastAngle = angle;
      ink.style.transform = 'rotate(' + angle + 'deg)';
      optic.style.transform = 'rotate(' + (1.4 * Math.sin(angle * Math.PI / 180)) + 'deg)';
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
        spin.freeze(true);
        rotate(0);
        ink.innerHTML = data ? print(data) : '';
        if (ink.clientWidth) fit();
      },
      frame(now, playing) {
        rotate(spin.advance(now, playing));
        return spin.moving() || playing;
      },
      freeze(reset = false) {
        spin.freeze(reset);
        if (reset) rotate(0);
      }
    };
  };
  V.cd.motor = motor;
})();
