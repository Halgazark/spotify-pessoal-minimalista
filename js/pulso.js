/* Trilha · pulso.js
 * Visual do Fluxo. Usa a decodificação da onda, sem abrir o microfone nem mudar o caminho do som.
 * A música determina a intensidade. O intervalo entre quadros determina o movimento da fita.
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

  // As janelas são de 40 ms. Uma média centrada e uma B-spline cúbica deixam
  // a velocidade contínua entre elas, sem depender da taxa de quadros da tela.
  function level(p, sec, band) {
    if (!p || p.length < 3) return 0;
    const at = u.clamp(sec * hz, 0, p.length / 3) - .5;
    const i = Math.floor(at) * 3 + band;
    const read = (j) => p[u.clamp(j, band, p.length - 3 + band)];
    const smooth = (j) => read(j - 6) + 4 * read(j - 3) + 6 * read(j) + 4 * read(j + 3) + read(j + 6);
    const k = at - Math.floor(at);
    const v = 1 - k;
    return (v ** 3 * smooth(i - 3) + (4 - 6 * k * k + 3 * k ** 3) * smooth(i)
      + (4 - 6 * v * v + 3 * v ** 3) * smooth(i + 3) + k ** 3 * smooth(i + 6)) / (6 * 16 * 255);
  }

  // Mola com amortecimento crítico. Conservar a velocidade ao inverter um gesto
  // evita o tranco no meio da abertura. dt é em segundos, inclusive a 90 e 120 Hz.
  function spring(speed, circular = false) {
    let x = 0, velocity = 0;
    return (goal, dt, instant) => {
      const delta = circular ? -angle(x, goal) : x - goal;
      const c = (velocity + speed * delta) * dt;
      const decay = Math.exp(-speed * dt);
      x = goal + (delta + c) * decay;
      velocity = (velocity - speed * c) * decay;
      if (instant || (Math.abs(x - goal) < .001 && Math.abs(velocity) < .01)) {
        x = goal;
        velocity = 0;
      }
      return x;
    };
  }
  const mix = (a, b, k) => a + (b - a) * k;
  // Em graus, sempre pelo caminho mais curto, inclusive ao passar pelo vermelho.
  const angle = (a, b) => ((b - a) % 360 + 540) % 360 - 180;

  // A geometria é calculada uma vez por quadro, independentemente do número de fios.
  // Cada ponto guarda o centro da fita, a meia largura e a curvatura da seção.
  function ribbon(n) {
    const points = new Float32Array(n * 6);
    const x = Float32Array.from({ length: n }, (_, i) => Math.cos(tau * i / n));
    const y = Float32Array.from({ length: n }, (_, i) => Math.sin(tau * i / n));
    function shape(t, seed, low, mid, high, open, reach) {
      const phase = t * .76 + seed;
      const base = 260 + low * 58;
      for (let i = 0; i < n; i++) {
        const a = i * tau / n, c = x[i], s = y[i];
        const fold = Math.sin(3 * a + phase);
        const turn = Math.sin(2 * a - t * .66 + seed);
        const ripple = Math.sin(5 * a - t * 1.08 - seed);
        const radius = base + (27 + 36 * mid) * fold + 19 * turn + 12 * ripple;
        const twist = 2 * a + t * .71 + 1.1 * ripple + seed;
        const span = (52 + 27 * mid) * Math.sin(twist);
        const bow = 21 * Math.cos(twist);
        const j = i * 6;
        points[j] = c * mix(1.09 * radius, reach, open);
        points[j + 1] = s * radius * .84;
        points[j + 2] = c * span * 1.13 * (1 - open);
        points[j + 3] = s * span;
        points[j + 4] = -s * bow * (1 - open);
        points[j + 5] = c * bow;
        if (open) {
          // As duas faces do anel continuam unidas nas pontas.
          const wave = Math.sin(c * 4.3 - t * 1.15 + seed);
          const arc = Math.cos(c * 3.2 + phase);
          const center = (63 + low * 66) * wave + (66 + mid * 57) * s * arc;
          points[j + 1] = mix(points[j + 1], center + 18 * Math.sin(4 * a - phase), open);
          points[j + 3] = mix(points[j + 3], (86 + 42 * high) * Math.sin(5 * c + phase + 1.1 * s), open);
          points[j + 5] = mix(points[j + 5], 35 * arc, open);
        }
      }
    }
    function trace(g, z) {
      const curve = 1 - z * z;
      g.beginPath();
      for (let j = 0; j < points.length; j += 6) {
        g.lineTo(points[j] + z * points[j + 2] + curve * points[j + 4],
          points[j + 1] + z * points[j + 3] + curve * points[j + 5]);
      }
      g.closePath();
    }
    return { shape, trace, points };
  }

  // Uma única textura de luz para os reflexos que deslizam pelas dobras.
  function light() {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 80;
    const ctx = sprite.getContext('2d');
    if (!ctx) return sprite;
    const glow = ctx.createRadialGradient(40, 40, 0, 40, 40, 40);
    glow.addColorStop(0, '#fff');
    glow.addColorStop(.08, '#fff9');
    glow.addColorStop(.24, '#fff3');
    glow.addColorStop(1, '#fff0');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 80, 80);
    return sprite;
  }

  // A parcela visível do desenho tem 640 unidades de altura. O recorte evita
  // pintar e compor toda a parte de cima e de baixo que ficava transparente.
  function scene(canvas, kick) {
    const g = canvas.getContext('2d');
    const focus = spring(12), tilt = spring(23);
    const tint = spring(10, true), pattern = spring(9, true);
    const silk = ribbon(160);
    let width = 0, height = 0, dirty = true, dark = true;
    let hue = 0, seed = 0, destHue = 0, destSeed = 0;
    let last, lastSec, t = 0, moving = false;
    let spark, track, switched = false, wasPlaying = false;
    const energy = [0, 0, 0];
    new ResizeObserver(([entry]) => {
      width = entry.contentRect.width;
      height = entry.contentRect.height;
      dirty = true;
      kick();
    }).observe(canvas);

    function palette(rgb, id, ink) {
      const [h, s] = rgb ? u.rgbToHsl(...rgb) : [0, 0];
      if (id !== track) switched = true;
      track = id;
      destSeed = u.hueOf(id);
      destHue = s > .1 ? h : destSeed;
      const channels = ink.match(/\d+/g);
      dark = !channels || channels.length < 3 || u.luminance(channels.slice(0, 3).map(Number)) > .4;
      dirty = true;
    }
    function draw(now, sec, p, calm, drag, idle, playing) {
      if (!width || !height || !g) return;
      if (!dirty && (calm || (!moving && !playing && lastSec === sec && !drag))) return;
      const dt = last == null ? 0 : u.clamp((now - last) / 1000, 0, .05);
      const instant = calm || last == null;
      const open = focus(+idle, dt, instant);
      const target = calm ? 0 : u.clamp(drag, -1, 1);
      const pull = tilt(target, dt, instant);
      hue = tint(destHue, dt, instant);
      seed = pattern(destSeed, dt, instant);
      moving = open !== +idle || pull !== target || hue !== destHue || seed !== destSeed;

      // Leitura musical no ponto real da barra. A corrente de luz usa o tempo entre
      // quadros, para não saltar quando a música muda ou o relógio do áudio é impreciso.
      if (calm) t = 0;
      else if (last == null || (!playing && !wasPlaying && !switched && Math.abs(sec - lastSec) > .2)) t = sec;
      else if (playing) t += dt;
      const response = instant || (!playing && !wasPlaying && !switched) ? 1 : 1 - Math.exp(-dt * 19);
      for (let i = 0; i < 3; i++) {
        const value = calm ? 0 : level(p, sec, i);
        energy[i] = mix(energy[i], value, response);
      }
      wasPlaying = playing;
      switched = false;
      last = now;
      lastSec = sec;
      dirty = false;
      const ratio = .64 * width / height;
      const scale = Math.min(devicePixelRatio || 1, 1.65, 665 / Math.sqrt(width * height));
      const w = Math.max(1, Math.round(width * scale));
      const side = Math.max(1, Math.round(height * scale));
      if (canvas.width !== w || canvas.height !== side) {
        canvas.width = w;
        canvas.height = side;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, side);
      g.setTransform(side / 640, 0, 0, side / 640, w / 2, side / 2);
      if (ratio < .8) g.scale(ratio / .8, 1);
      g.translate(64 * pull, 0);
      g.rotate(pull * .54);
      paint(open, Math.max(.8, ratio));
      return moving;
    }

    function paint(open, ratio) {
      const [l, m, h] = energy;
      const phase = seed * tau / 360;
      silk.shape(t, phase, l, m, h, open, ratio * 524);
      const dx = mix(282, 390 * ratio, open);
      const dy = 138 * Math.sin(t * .43 + phase);
      const gradient = g.createLinearGradient(-dx, dy, dx, -dy);
      const color = (offset, light) => 'hsl(' + (hue + offset) + ' 98% ' + (dark ? light : light - 24) + '%)';
      gradient.addColorStop(0, color(29, 65));
      gradient.addColorStop(.34, color(0, 60));
      gradient.addColorStop(.67, color(-45, 59));
      gradient.addColorStop(1, color(-89, 65));
      g.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      g.strokeStyle = g.fillStyle = gradient;
      g.lineJoin = 'round';
      function stroke(width, alpha) {
        g.lineWidth = width;
        g.globalAlpha = alpha;
        g.stroke();
      }

      // Bordas de luz largas e transparentes sob os fios finos. Sem desfoque a cada quadro.
      const count = 18;
      for (let j = 0; j <= count; j++) {
        const z = 2 * j / count - 1;
        silk.trace(g, z);
        if (j === count / 2) {
          stroke(92, .025);
          stroke(56, .047);
          stroke(32, .075);
          stroke(17, .10);
          stroke(8, .13);
        }
        const shine = 1 - Math.abs(z);
        stroke(1.45 + shine * .6, .14 + shine * .42);
      }
      silk.trace(g, 0);
      stroke(2.7, .7 + .28 * h);
      // Pontos que percorrem a própria fita, com distâncias e velocidades diferentes.
      const points = silk.points;
      const n = points.length / 6;
      if (dark) {
        if (!spark) spark = light();
        for (let i = 0; i < 4; i++) {
          const pos = i * .25 + .052 * t + seed / 360;
          const at = n * (pos - Math.floor(pos));
          const j = Math.floor(at) * 6;
          const k = (j + 6) % points.length;
          const x = mix(points[j] + points[j + 4], points[k] + points[k + 4], at % 1);
          const y = mix(points[j + 1] + points[j + 5], points[k + 1] + points[k + 5], at % 1);
          const size = 39 + 47 * h + 17 * Math.sin(t * 1.6 + i * 1.57);
          const halo = size * 3.6;
          g.globalAlpha = .18;
          g.drawImage(spark, x - halo / 2, y - halo / 2, halo, halo);
          g.globalAlpha = .72;
          g.drawImage(spark, x - size / 2, y - size / 2, size, size);
        }
      }
      for (let i = 0; i < 56; i++) {
        const age = (i * .618 + t * .155) % 1;
        const at = n * ((i * .382 + t * (.023 + i % 4 * .005)) % 1);
        const j = Math.floor(at) * 6, k = (j + 6) % points.length;
        const z = Math.sin(i * 2.36) * (1.1 + age);
        const x = mix(points[j] + z * points[j + 2], points[k] + z * points[k + 2], at % 1);
        const y = mix(points[j + 1] + z * points[j + 3], points[k + 1] + z * points[k + 3], at % 1);
        const r = (1.35 + i % 4 * .64) * (1 + .6 * h);
        g.globalAlpha = Math.sin(Math.PI * age) * (.55 + .42 * h);
        g.beginPath();
        g.arc(x, y, r, 0, tau);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    return { palette, draw, refresh: () => { dirty = true; } };
  }
  window.V.pulso = { bands, level, scene, spring, angle };
})();
