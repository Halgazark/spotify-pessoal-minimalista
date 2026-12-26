/* Trilha · pulso.js
 * Visual do Fluxo. Usa a decodificação da onda, sem abrir o microfone nem mudar o caminho do som.
 * O desenho é função da posição na música, inclusive quando a pessoa arrasta a onda com a música pausada.
 */
(() => {
  const { u } = window.V;
  const tau = 2 * Math.PI;
  const hz = 25;

  // Três energias por janela de 40 ms. Dois filtros passa-baixas separam as regiões aproximadas.
  // Acumular a potência de cada canal evita que os dois lados do estéreo se cancelem.
  function bands(chs, rate) {
    if (!chs.length || !(rate > 0)) return new Uint8Array();
    const count = Math.ceil(chs[0].length * hz / rate);
    const energy = new Float32Array(count * 3);
    const a = 1 - Math.exp(-tau * 165 / rate);
    const b = 1 - Math.exp(-tau * 1350 / rate);
    for (const ch of chs) {
      let bass = 0, body = 0, i = 0;
      for (let j = 0; j < count; j++) {
        const end = Math.min(ch.length, Math.round((j + 1) * rate / hz));
        const n = Math.max(1, end - i);
        let l = 0, m = 0, h = 0;
        for (; i < end; i++) {
          const x = ch[i];
          bass += (x - bass) * a;
          body += (x - body) * b;
          l += bass * bass;
          m += (body - bass) ** 2;
          h += (x - body) ** 2;
        }
        energy[j * 3] += l / n;
        energy[j * 3 + 1] += m / n;
        energy[j * 3 + 2] += h / n;
      }
    }
    // Um byte por banda. Piso comum para não acender o desenho com ruído de fundo.
    const out = new Uint8Array(energy.length);
    for (let i = 0; i < 3; i++) {
      let max = .0004 * chs.length;
      for (let j = i; j < energy.length; j += 3) max = Math.max(max, energy[j]);
      for (let j = i; j < energy.length; j += 3) out[j] = Math.round(255 * Math.sqrt(energy[j] / max));
    }
    return out;
  }

  // Ataque rápido, cauda curta. Consultar as amostras vizinhas em vez de guardar estado
  // faz o desenho se acertar mesmo depois de um salto para trás ou da tela apagada.
  function level(p, sec, band) {
    if (!p || p.length < 3) return 0;
    const at = u.clamp(sec * hz, 0, p.length / 3 - 1);
    const i = Math.floor(at) * 3 + band;
    const read = (j) => p[u.clamp(j, band, p.length - 3 + band)];
    const smooth = (j) => .44 * read(j) + .27 * read(j - 3) + .18 * read(j - 6) + .11 * read(j - 9);
    const k = at % 1;
    return ((1 - k) * smooth(i) + k * smooth(i + 3)) / 255;
  }

  // A altura do desenho é 1,76 vezes o lado do palco. Medidas em milésimos da altura.
  function scene(canvas, kick) {
    const g = canvas.getContext('2d');
    let width = 0, height = 0, last = -Infinity, dirty = true, tone = 0, seed = 0, dark = true, gradient;
    new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
      dirty = true;
      kick();
    }).observe(canvas);

    function palette(rgb, id, ink) {
      const [h, s] = rgb ? u.rgbToHsl(...rgb) : [0, 0];
      seed = u.hueOf(id) * tau / 360;
      tone = s > .1 ? h : u.hueOf(id);
      const channels = ink.match(/\d+/g);
      dark = !channels || channels.length < 3 || u.luminance(channels.slice(0, 3).map(Number)) > .4;
      gradient = null;
      dirty = true;
    }
    let focus = 0, lastSec, lastDrag;
    function draw(now, sec, p, calm, drag, idle) {
      if (!width || !height || !g) return;
      const target = idle ? 1 : 0;
      if (!dirty && focus === target && (calm || (lastSec === sec && lastDrag === drag))) return;
      if (!dirty && now - last < 32) return true;
      lastSec = sec;
      lastDrag = drag;
      // No descanso, o anel se abre em duas ondas. A troca pode ser desfeita a meio caminho.
      const step = calm ? 1 : Math.min(64, Math.max(0, now - last)) / 780;
      focus += u.clamp(target - focus, -step, step);
      const open = focus * focus * (3 - 2 * focus);
      dirty = false;
      last = now;
      // No máximo um megapixel. A largura extra abre espaço para o descanso no computador.
      const ratio = width / height;
      const scale = Math.min(devicePixelRatio || 1, 1.65, 1000 / Math.sqrt(width * height));
      const w = Math.max(1, Math.round(width * scale));
      const side = Math.max(1, Math.round(height * scale));
      if (canvas.width !== w || canvas.height !== side) {
        canvas.width = w;
        canvas.height = side;
        gradient = null;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, side);
      g.setTransform(side / 1000, 0, 0, side / 1000, w / 2, side / 2);
      if (!gradient) {
        gradient = g.createLinearGradient(-290, -170, 270, 190);
        const color = (h, l) => 'hsl(' + (tone + h) + ' 96% ' + (dark ? l : l - 22) + '%)';
        gradient.addColorStop(0, color(48, 68));
        gradient.addColorStop(.36, color(0, 61));
        gradient.addColorStop(.72, color(-46, 64));
        gradient.addColorStop(1, color(-102, 69));
      }
      const t = calm ? 0 : sec;
      const l = calm ? 0 : level(p, t, 0);
      const m = calm ? 0 : level(p, t, 1);
      const h = calm ? 0 : level(p, t, 2);
      const pull = calm ? 0 : u.clamp(drag, -1, 1);
      if (ratio < .8) g.scale(ratio / .8, 1);
      g.translate(64 * pull, 0);
      g.rotate(pull * .65);
      g.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      g.strokeStyle = g.fillStyle = gradient;

      // Unir os fios nos nós e abri-los em leque nos intervalos. Os graves alargam o
      // anel, os médios ondulam as dobras e os agudos dão relevo à borda e às faíscas.
      const n = side > 650 ? 160 : 128;
      const threads = 26;
      const reach = 496 * Math.max(.8, ratio);
      const phase = t * .85 + seed;
      const folds = 3 + Math.floor(seed) % 2;
      for (let j = 0; j <= threads; j++) {
        const f = j / threads;
        const z = 2 * f - 1;
        g.beginPath();
        for (let i = 0; i < n; i++) {
          const a = tau * i / n;
          const fold = Math.sin(folds * a + phase + z * .88);
          const r = 269 + l * 45 + (28 + m * 48) * fold
            + 21 * Math.sin(5 * a - t * 1.24 + z * 1.6)
            + (4 + h * 13) * Math.sin(9 * a + t * 1.6 + seed + z)
            + z * (26 + 12 * Math.cos(2 * a - phase));
          let y = r * Math.sin(a) * .81;
          if (open) {
            const curve = (86 + 88 * l) * Math.sin(2 * a + phase) + (36 + 46 * m) * Math.cos(4 * a - t + seed)
              + z * 104 * Math.sin(3 * a - t * .56 + z * .52) + (5 + 14 * h) * Math.sin(7 * a + t * 2);
            y += open * (curve - y);
          }
          g.lineTo(Math.cos(a) * ((1 - open) * r * 1.09 + open * reach), y);
        }
        g.closePath();
        if (j % 6 === 0) {
          g.lineWidth = 23;
          g.globalAlpha = dark ? .038 : .055;
          g.stroke();
        }
        g.lineWidth = j % 8 === 0 ? 2.2 : 1.35;
        g.globalAlpha = (dark ? .46 : .61) * (1 - Math.abs(z) * .58);
        g.stroke();
      }
      for (let i = 0; i < 92; i++) {
        const a = 2.4 * i + seed + t * (.08 + i % 5 * .025);
        const f = (i * .618 + t * .14) % 1;
        const r = 255 + 182 * f + l * 24;
        g.globalAlpha = Math.sin(Math.PI * f) * (.38 + .62 * h);
        g.beginPath();
        g.arc(r * Math.cos(a), r * .78 * Math.sin(a), (1.2 + i % 4 * .56) * (1 + h), 0, tau);
        g.fill();
      }
      g.globalAlpha = 1;
      return focus !== target;
    }
    return { palette, draw, refresh: () => { dirty = true; } };
  }
  window.V.pulso = { bands, level, scene };
})();
