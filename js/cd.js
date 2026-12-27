/* Trilha · cd.js
 * Em velocidade, cada ponto de tinta deixa um traço circular. A luz da sala continua no mesmo lugar.
 * A média da volta e o desfoque em arco são preparados uma vez por impressão.
 */
(() => {
  const V = window.V;
  const { lib: L, player: P, u } = V;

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
    const ids = !P.fromQueue && ['playlist', 'liked', 'mix'].includes(ctx?.src?.type) ? ctx.ids : album && !album.loose ? album.tracks : [];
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
    let id, currentKey;
    // A mesma impressão em alta resolução fica visível na pausa e dá origem às duas exposições.
    async function develop(data, request) {
      try {
        const img = await V.rotulo.render(data);
        if (id !== request) return;
        ink.replaceChildren(img);
        const size = trace.width;
        const half = size / 2;
        const ctx = trace.getContext('2d', { willReadFrequently: true });
        // As duas exposições partem de uma cópia do tamanho delas: a impressão inteira pesaria no celular.
        const small = document.createElement('canvas');
        small.width = small.height = size;
        const copy = small.getContext('2d', { willReadFrequently: true });
        copy.imageSmoothingQuality = 'high';
        copy.drawImage(img, 0, 0, size, size);
        const rings = exposure(copy.getImageData(0, 0, size, size).data, size);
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
          mid.drawImage(small, -center, -center, arc.width, arc.height);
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
    // O disco desta música é o que já está na bandeja?
    const same = t => JSON.stringify(t && V.rotulo.playing(t)) === currentKey;
    // Devolve, quando o disco é outro, a promessa de que a impressão dele está pronta.
    function label(t, changed) {
      start = t ? startOf(t) : 0;
      const data = t && V.rotulo.playing(t);
      const key = JSON.stringify(data);
      if (key === currentKey && !changed) return null;
      currentKey = key;
      id = {};
      freeze();
      disc.classList.remove('exposed');
      ink.textContent = '';
      return data ? develop(data, id) : null;
    }
    V.on('cd-print', key => {
      const t = L.tracks.get(P.current);
      if (t && (!key || key === V.rotulo.keyOf(V.rotulo.playing(t)))) label(t, true);
    });
    return { frame, freeze, label, same };
  };
  V.cd.exposure = exposure;
  V.cd.motor = motor;
  V.cd.rate = rate;
})();
