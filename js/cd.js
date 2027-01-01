/* Trilha · cd.js
 * O disco do aparelho, um só: o mesmo na bandeja de Tocando e no mini player (passagens.js o leva de um lugar ao outro).
 * Em velocidade, cada ponto de tinta deixa um traço circular. A média da volta e o desfoque em arco são preparados uma vez por
 * impressão, em pedaços, para não segurar a tela.
 * A partida e a parada são desenhadas quadro a quadro. Na velocidade de leitura, quem gira é o navegador, sem a página: a volta
 * não engasga quando ela está ocupada. A luz do disco (.cd-light) é do CSS.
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
    // Retoma daqui: o ângulo e a velocidade em que o disco estava.
    function from(now, at, turns) {
      reset();
      last = now;
      phase = at;
      speed = turns;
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
    return { step, reset, from };
  }

  // As duas exposições de uma impressão: o traço de cada anel e um arco de 116°, que preserva a passagem das cores, sem letras
  // piscando a cada volta. Partem de uma cópia do tamanho delas: a impressão inteira pesaria no celular. Ficam guardadas enquanto
  // a impressão existir: o CD que a estante já preparou começa a girar sem conta nenhuma.
  const SIZE = 384;
  const shots = new WeakMap();
  function expose(img) {
    if (!shots.has(img)) shots.set(img, (async () => {
      const [small, trace, arc] = Array.from({ length: 3 }, () => {
        const c = document.createElement('canvas');
        c.width = c.height = SIZE;
        return c.getContext('2d', { willReadFrequently: true });
      });
      const half = SIZE / 2;
      await u.breathe();
      small.imageSmoothingQuality = 'high';
      small.drawImage(img, 0, 0, SIZE, SIZE);
      const pixels = small.getImageData(0, 0, SIZE, SIZE).data;
      await u.breathe();
      const rings = exposure(pixels, SIZE);
      const light = trace.createRadialGradient(half, half, 0, half, half, half);
      rings.forEach(([r, g, b, a], i) => light.addColorStop((i + .5) / half, 'rgba(' + [r, g, b, a].join(',') + ')'));
      trace.fillStyle = light;
      trace.fillRect(0, 0, SIZE, SIZE);
      arc.globalCompositeOperation = 'lighter';
      arc.globalAlpha = 1 / 51;
      for (let i = -25; i <= 25; i++) {
        if (i % 5 === 0) await u.breathe();
        const a = i * 58 * Math.PI / (25 * 180);
        arc.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), half, half);
        arc.drawImage(small.canvas, -half, -half);
      }
      await u.breathe();
      const moving = arc.getImageData(0, 0, SIZE, SIZE);
      balance(moving.data, rings, SIZE);
      arc.putImageData(moving, 0, 0);
      return [trace.canvas, arc.canvas];
    })());
    return shots.get(img);
  }

  V.cd = disc => {
    const ink = disc.querySelector('.cd-ink');
    const trace = disc.querySelector('.cd-trace');
    const arc = disc.querySelector('.cd-arc');
    const rotor = disc.querySelector('.cd-rotor');
    const drive = motor();
    let start = 0;
    let spin = null; // a volta constante, que o navegador desenha sozinho: { it, at, turns, now }
    function freeze() {
      drive.reset();
      spin?.it.cancel();
      spin = null;
      if (!rotor.style.transform) return;
      rotor.style.transform = ink.style.opacity = arc.style.opacity = trace.style.opacity = '';
    }
    function smear(speed) {
      const blur = Math.min(1, speed / 3);
      const blend = Math.round(Math.min(1, speed / 7.8) * 100) / 100;
      ink.style.opacity = 1 - blur;
      arc.style.opacity = blur * (.96 - .32 * blend);
      trace.style.opacity = blur * (.42 + .28 * blend);
    }
    // true: precisa do próximo quadro. Na velocidade de leitura, não precisa. already: a música já tocava com o disco fora da tela, e
    // ele volta a aparecer na velocidade em que estaria.
    function frame(now, playing, time, already = false) {
      if (!disc.classList.contains('exposed')) return false;
      const turns = rate(start + time);
      if (spin) {
        if (playing) {
          // A leitura vai do centro para a borda, e o disco gira cada vez mais devagar.
          if (Math.abs(turns / spin.now - 1) > .01) {
            spin.it.updatePlaybackRate((spin.now = turns) / spin.turns);
            smear(turns);
          }
          return false;
        }
        drive.from(now, (spin.at + spin.it.currentTime * spin.turns / 1000) % 1, spin.now);
        spin.it.cancel();
        spin = null;
      }
      if (already && playing) drive.from(now, 0, turns);
      const { phase, speed } = drive.step(now, playing, start + time);
      if (!speed) {
        if (!playing) freeze();
        return playing; // no primeiro quadro da partida o tempo ainda não andou: sem pedir o seguinte, ele dava um tranco
      }
      // Só as tintas mudam de ângulo. Os reflexos no policarbonato são da luz.
      rotor.style.transform = 'rotate(' + phase + 'turn)';
      smear(speed);
      if (!playing || Math.abs(speed - turns) > .001 || !rotor.animate) return true;
      const it = rotor.animate([{ transform: `rotate(${phase}turn)` }, { transform: `rotate(${phase + 1}turn)` }], { id: 'giro', duration: 1000 / turns, iterations: Infinity });
      it.startTime = document.timeline.currentTime; // já, e não quando o navegador puder: o disco pararia por um instante
      spin = { it, at: phase, turns, now: turns };
      return false;
    }
    let id, currentKey;
    // A mesma impressão em alta resolução fica visível na pausa e dá origem às duas exposições. keep: o disco de antes fica à
    // vista até a impressão nova estar pronta, e a troca é de um quadro para o outro.
    async function develop(data, request, keep) {
      let img;
      try {
        img = await V.rotulo.render(data);
        if (id !== request) return;
        if (!keep) ink.replaceChildren(img);
        const shot = await expose(img);
        if (id !== request) return;
        if (keep) ink.replaceChildren(img);
        [trace, arc].forEach((c, i) => {
          const g = c.getContext('2d');
          g.clearRect(0, 0, SIZE, SIZE);
          g.drawImage(shot[i], 0, 0);
        });
        disc.classList.add('exposed');
      } catch {
        // Se o navegador recusar a leitura do canvas, permanece a impressão nítida e imóvel.
        if (id !== request || !keep) return;
        still();
        if (img) ink.replaceChildren(img);
      }
    }
    function still(proof = '') {
      freeze();
      disc.classList.remove('exposed');
      ink.innerHTML = proof;
    }
    // O disco desta música é o que já está na bandeja?
    const keyOf = t => JSON.stringify(t && V.rotulo.playing(t));
    const same = t => keyOf(t) === currentKey;
    // Devolve, quando o disco é outro, a promessa de que a impressão dele está pronta. proof: o que mostrar até lá.
    function label(t, { changed = false, keep = false, proof = '' } = {}) {
      start = t ? startOf(t) : 0;
      const data = t && V.rotulo.playing(t);
      const key = JSON.stringify(data);
      if (key === currentKey && !changed) return null;
      currentKey = key;
      id = {};
      keep = keep && !!data && disc.classList.contains('exposed');
      if (!keep) still(proof);
      return data ? develop(data, id, keep) : null;
    }
    V.on('cd-print', key => {
      const t = L.tracks.get(P.current);
      if (t && (!key || key === V.rotulo.keyOf(V.rotulo.playing(t)))) label(t, { changed: true, keep: true });
    });
    return { frame, freeze, label, same, keyOf, get key() { return currentKey; } };
  };
  // O rótulo e as exposições de um disco que ainda vai tocar.
  V.cd.prepare = async data => void await expose(await V.rotulo.render(data));
  V.cd.exposure = exposure;
  V.cd.motor = motor;
  V.cd.rate = rate;
})();
