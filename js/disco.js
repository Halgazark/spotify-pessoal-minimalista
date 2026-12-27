/* Trilha · disco.js
 * Acha o CD numa foto: o centro, a borda e onde a impressão começa, em volta do furo. Só faz contas com os pixels: não
 * usa a tela nem a rede. As fotos de discos trazem um pouco de fundo em volta e quase nunca estão centradas. Sem isto,
 * o fundo aparecia na borda do CD da Trilha e o furo não caía no eixo.
 *
 * Como: a borda é um círculo em que a cor muda na volta inteira. Primeiro, uma procura grossa por todos os círculos
 * grandes; depois, em cada um de 120 raios, o ponto exato da borda, e o círculo que passa por eles.
 */
(() => {
  const V = (window.V = window.V || {});
  const spokes = (n) => Array.from({ length: n }, (_, i) => [Math.cos((i * 2 * Math.PI) / n), Math.sin((i * 2 * Math.PI) / n)]);
  const FEW = spokes(48);
  const MANY = spokes(120);

  // Metade do tamanho, pela média de cada quadrado de 2 x 2.
  function half(rgba, w, h) {
    const W = w >> 1;
    const H = h >> 1;
    const out = new Uint8ClampedArray(W * H * 4);
    for (let y = 0, o = 0; y < H; y++) {
      for (let x = 0; x < W; x++, o += 4) {
        const i = (2 * y * w + 2 * x) * 4;
        const j = i + w * 4;
        for (let c = 0; c < 3; c++) out[o + c] = (rgba[i + c] + rgba[i + 4 + c] + rgba[j + c] + rgba[j + 4 + c]) / 4;
      }
    }
    return { rgba: out, w: W, h: H };
  }
  // Quanto a cor muda em cada ponto, na horizontal e na vertical: vale o canal que mais muda.
  function relief({ rgba, w, h }) {
    const gx = new Float32Array(w * h);
    const gy = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = (y * w + x) * 4;
        let a = 0;
        let b = 0;
        for (let c = i; c < i + 3; c++) {
          const dx = rgba[c + 4] - rgba[c - 4];
          const dy = rgba[c + w * 4] - rgba[c - w * 4];
          if (Math.abs(dx) > Math.abs(a)) a = dx;
          if (Math.abs(dy) > Math.abs(b)) b = dy;
        }
        gx[y * w + x] = a;
        gy[y * w + x] = b;
      }
    }
    return { gx, gy, w, h };
  }
  // Quanto a cor muda ali na direção do raio, para dentro ou para fora. -1: fora da foto.
  function edge({ gx, gy, w, h }, cx, cy, r, [c, s]) {
    const x = Math.round(cx + r * c);
    const y = Math.round(cy + r * s);
    return x < 1 || y < 1 || x > w - 2 || y > h - 2 ? -1 : Math.abs(gx[y * w + x] * c + gy[y * w + x] * s);
  }
  // Força da borda na volta inteira. Cada raio tem um teto: um desenho forte num lado só não vale mais que uma borda
  // fraca, mas contínua. hits: a parte dos raios que tem borda.
  function ring(map, dirs, cx, cy, r) {
    let sum = 0;
    let seen = 0;
    let hits = 0;
    for (const dir of dirs) {
      const g = edge(map, cx, cy, r, dir);
      if (g < 0) continue;
      seen++;
      sum += Math.min(g, 40);
      if (g > 7) hits++;
    }
    if (seen < dirs.length * 0.4) return { power: 0, hits: 0, seen: 0 };
    return { power: (sum / seen) * (hits / seen), hits: hits / seen, seen: seen / dirs.length };
  }
  // Círculo que passa mais perto dos pontos (mínimos quadrados, conta fechada).
  function circle(pts) {
    let mx = 0;
    let my = 0;
    for (const p of pts) (mx += p.x / pts.length), (my += p.y / pts.length);
    let uu = 0, uv = 0, vv = 0, uz = 0, vz = 0, zz = 0;
    for (const p of pts) {
      const a = p.x - mx;
      const b = p.y - my;
      const z = a * a + b * b;
      uu += a * a; uv += a * b; vv += b * b; uz += a * z; vz += b * z; zz += z;
    }
    const det = 2 * (uu * vv - uv * uv);
    if (Math.abs(det) < 1e-6) return null;
    const a = (uz * vv - vz * uv) / det;
    const b = (vz * uu - uz * uv) / det;
    return { x: a + mx, y: b + my, r: Math.sqrt(a * a + b * b + zz / pts.length) };
  }
  // Em cada raio, o ponto em que a cor mais muda perto do círculo. Depois, o círculo que passa por eles, sem os que fogem.
  function settle(map, at, reach) {
    let pts = [];
    for (const dir of MANY) {
      let best = 5;
      let r = 0;
      for (let d = -reach; d <= reach; d += 0.5) {
        const g = edge(map, at.x, at.y, at.r + d, dir) - 0.4 * Math.abs(d);
        if (g > best) (best = g), (r = at.r + d);
      }
      if (r) pts.push({ x: at.x + r * dir[0], y: at.y + r * dir[1] });
    }
    let out = null;
    for (let k = 0; k < 4; k++) {
      if (pts.length < MANY.length * 0.3) return null;
      out = circle(pts);
      if (!out) return null;
      const off = (p) => Math.abs(Math.hypot(p.x - out.x, p.y - out.y) - out.r);
      const mid = pts.map(off).sort((a, b) => a - b)[pts.length >> 1];
      const near = pts.filter((p) => off(p) <= Math.max(0.8, 2.2 * mid));
      if (near.length === pts.length) break;
      pts = near;
    }
    return { ...out, kept: pts.length / MANY.length };
  }
  // Cor média de um anel fino.
  function tint({ rgba, w, h }, d, r) {
    const sum = [0, 0, 0];
    let n = 0;
    for (const [c, s] of MANY) {
      const x = Math.round(d.x + r * c);
      const y = Math.round(d.y + r * s);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) sum[k] += rgba[i + k];
      n++;
    }
    return sum.map((v) => v / (n || 1));
  }
  // Onde a impressão começa: em volta do furo o disco é transparente, e a cor muda de uma vez onde a tinta (ou o metal)
  // chega. Vale a primeira mudança forte até 40% do raio; sem nenhuma (tudo da mesma cor), 0. Se o miolo inteiro é liso e
  // a mudança só vem bem depois, a foto é uma ampliação do meio do disco, e não o rótulo: null.
  function hub(img, d) {
    const steps = [];
    for (let f = 0.15; f <= 0.7; f += 0.005) {
      const [a, b] = [-1, 1].map((side) => {
        const m = [0.01, 0.02, 0.03].map((k) => tint(img, d, (f + side * k) * d.r));
        return [0, 1, 2].map((c) => (m[0][c] + m[1][c] + m[2][c]) / 3);
      });
      steps.push({ f, v: Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) });
    }
    const max = (list) => Math.max(...list.map((s) => s.v));
    const near = steps.filter((s) => s.f <= 0.4);
    const top = max(near);
    const far = max(steps.filter((s) => s.f > 0.42));
    if (far > 120 && top < 0.35 * far) return null;
    if (top < 45) return 0;
    const at = near.findIndex((s, i) => s.v >= 0.6 * top && s.v >= (near[i + 1]?.v || 0));
    return Math.min(near[at].f + 0.01, 0.39);
  }

  // rgba: os pixels de uma cópia pequena da foto (até uns 240 px). Devolve { x, y, r, hub, sure }: o centro e o raio em
  // partes da largura (y, da altura); hub, onde a impressão começa, em partes do raio; sure, se a borda é nítida na
  // volta inteira. null: não há um disco na foto.
  function find(rgba, w, h) {
    if (Math.min(w, h) < 60) return null;
    const img = { rgba, w, h };
    const small = half(rgba, w, h);
    const lo = relief(small);
    const hi = relief(img);
    // Procura grossa, na cópia menor: qualquer círculo grande com o centro perto do meio.
    const m = Math.min(small.w, small.h);
    const span = 0.15 * m;
    let best = { power: 0 };
    for (let y = -span; y <= span; y += 1.5) {
      for (let x = -span; x <= span; x += 1.5) {
        for (let r = 0.33 * m; r <= 0.54 * m; r++) {
          const at = { x: small.w / 2 + x, y: small.h / 2 + y, r };
          const q = ring(lo, FEW, at.x, at.y, r);
          const power = q.power * (0.6 + 0.4 * q.seen);
          if (power > best.power) best = { ...at, power };
        }
      }
    }
    if (!best.power) return null;
    const near = settle(hi, { x: best.x * 2 + 0.5, y: best.y * 2 + 0.5, r: best.r * 2 }, 6);
    if (!near) return null;
    // O círculo mais forte pode ser um anel do desenho, com o mesmo centro. A borda é o de fora, se também for nítido.
    const M = Math.min(w, h);
    const rings = [];
    for (let r = 0.3 * M; r <= 0.56 * M; r += 0.5) rings.push({ r, ...ring(hi, MANY, near.x, near.y, r) });
    const top = Math.max(...rings.map((q) => q.power));
    const rim = rings.findLast((q, i) => q.power >= 0.65 * top && q.hits > 0.5 && q.power >= (rings[i - 1]?.power || 0) && q.power >= (rings[i + 1]?.power || 0));
    const d = rim && settle(hi, { ...near, r: rim.r }, 4);
    if (!d) return null;
    const q = ring(hi, MANY, d.x, d.y, d.r);
    if (d.kept < 0.4 || q.hits < 0.88 || q.power < 25 || d.r < 0.33 * M) return null;
    const inner = hub(img, d);
    if (inner == null) return null;
    const middle = Math.hypot(d.x - w / 2, d.y - h / 2) < 0.08 * M;
    return { x: d.x / w, y: d.y / h, r: d.r / w, hub: inner, sure: middle && d.kept >= 0.6 && q.hits >= 0.93 && q.power >= 30 && d.r > 0.4 * M };
  }
  V.disco = { find };
})();
