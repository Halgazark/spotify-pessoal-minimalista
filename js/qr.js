/* Trilha · qr.js
 * Gerador de QR code (norma ISO/IEC 18004), escrito para a Trilha: modo byte (texto em UTF-8),
 * níveis de correção L, M, Q e H, versões 1 a 40 e máscara escolhida pela pontuação da norma.
 * Serve ao pareamento do celular (aparelhos.js): o computador mostra o link de pareamento num QR,
 * e a câmera do celular abre o link.
 *
 *   V.qr.matrix(texto, { ecl, mask, version }) → { size, version, ecl, mask, get(linha, coluna) }
 *   V.qr.svg(texto, { ecl, border, label })    → '<svg …>' (módulos pretos em fundo branco)
 *
 * Testes: tests/qr.test.mjs compara com matrizes de referência feitas por outro gerador.
 */
(() => {
  const V = window.V || (window.V = {});

  /* ---------- tabelas da norma, por versão (1 a 40) ---------- */
  // Códigos de correção em cada bloco e número de blocos, por nível.
  const EC_LEN = {
    L: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    M: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    Q: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    H: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  };
  const BLOCKS = {
    L: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    M: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    Q: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    H: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
  };
  const ECL_BITS = { L: 1, M: 0, Q: 3, H: 2 }; // indicador do nível nas informações de formato

  // Centros dos padrões de alinhamento: o primeiro em 6 e os outros igualmente espaçados a partir
  // de size - 7, com passo par (a versão 32 é a exceção da norma: passo 26).
  function alignPos(v) {
    if (v === 1) return [];
    const n = Math.floor(v / 7) + 2;
    const step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2;
    const out = [];
    for (let p = v * 4 + 10; out.length < n - 1; p -= step) out.unshift(p);
    return [6, ...out];
  }
  // Módulos livres para dados (tudo menos localizadores, separadores, temporização, alinhamento,
  // formato e versão). Conferido nos testes contra a contagem feita na própria matriz.
  function rawModules(v) {
    let n = (16 * v + 128) * v + 64;
    if (v >= 2) {
      const k = Math.floor(v / 7) + 2;
      n -= (25 * k - 10) * k - 55;
      if (v >= 7) n -= 36;
    }
    return n;
  }
  const totalCodewords = (v) => Math.floor(rawModules(v) / 8);
  const dataCodewords = (v, ecl) => totalCodewords(v) - BLOCKS[ecl][v - 1] * EC_LEN[ecl][v - 1];

  /* ---------- Reed-Solomon sobre GF(256), polinômio x^8 + x^4 + x^3 + x^2 + 1 ---------- */
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

  // Polinômio gerador de grau n, (x + α^0)(x + α^1)…(x + α^(n-1)); coeficientes do maior grau para o menor.
  const gens = new Map();
  function generator(n) {
    let g = gens.get(n);
    if (g) return g;
    g = [1];
    for (let i = 0; i < n; i++) {
      const next = new Array(g.length + 1).fill(0);
      for (let j = 0; j < g.length; j++) {
        next[j] ^= g[j];
        next[j + 1] ^= mul(g[j], EXP[i]);
      }
      g = next;
    }
    gens.set(n, g);
    return g;
  }
  // Resto da divisão de dados·x^n pelo gerador: os n códigos de correção do bloco.
  function ecc(data, n) {
    const g = generator(n);
    const rem = new Array(n).fill(0);
    for (const b of data) {
      const f = b ^ rem.shift();
      rem.push(0);
      if (f) for (let j = 0; j < n; j++) rem[j] ^= mul(g[j + 1], f);
    }
    return rem;
  }

  // Código BCH: os bits de dados seguidos do resto da divisão pelo gerador.
  function bch(data, gen, deg) {
    let r = data << deg;
    for (let i = 31 - Math.clz32(r); i >= deg; i--) if ((r >>> i) & 1) r ^= gen << (i - deg);
    return (data << deg) | r;
  }

  /* ---------- dados: modo byte, terminador, enchimento, blocos e intercalação ---------- */
  function codewords(bytes, v, ecl) {
    const cap = dataCodewords(v, ecl) * 8;
    const bits = [];
    const put = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };
    put(0b0100, 4); // modo byte
    put(bytes.length, v < 10 ? 8 : 16);
    for (const b of bytes) put(b, 8);
    put(0, Math.min(4, cap - bits.length)); // terminador
    put(0, (8 - (bits.length % 8)) % 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      data.push(b);
    }
    for (let pad = 0xec; data.length < cap / 8; pad ^= 0xec ^ 0x11) data.push(pad);

    // Blocos curtos primeiro; os longos têm um código de dados a mais.
    const nb = BLOCKS[ecl][v - 1];
    const ecLen = EC_LEN[ecl][v - 1];
    const total = totalCodewords(v);
    const longs = total % nb;
    const shortData = Math.floor(total / nb) - ecLen;
    const blocks = [];
    for (let i = 0, k = 0; i < nb; i++) {
      const len = shortData + (i >= nb - longs ? 1 : 0);
      const dat = data.slice(k, (k += len));
      blocks.push({ dat, ec: ecc(dat, ecLen) });
    }
    const out = [];
    for (let i = 0; i <= shortData; i++) for (const b of blocks) if (i < b.dat.length) out.push(b.dat[i]);
    for (let i = 0; i < ecLen; i++) for (const b of blocks) out.push(b.ec[i]);
    return out;
  }

  /* ---------- matriz ---------- */
  function base(v) {
    const size = v * 4 + 17;
    const m = new Uint8Array(size * size); // 1 = escuro
    const fn = new Uint8Array(size * size); // 1 = módulo de função (não recebe dados nem máscara)
    const set = (r, c, on) => {
      m[r * size + c] = on ? 1 : 0;
      fn[r * size + c] = 1;
    };
    // Localizadores 7×7 com o separador claro em volta: escuro no anel de fora e no miolo 3×3.
    for (const [r0, c0] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const ring = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
          set(r, c, ring !== 2 && ring !== 4);
        }
      }
    }
    for (let i = 8; i < size - 8; i++) {
      set(6, i, i % 2 === 0);
      set(i, 6, i % 2 === 0);
    }
    const al = alignPos(v);
    const last = al[al.length - 1];
    for (const r of al) {
      for (const c of al) {
        if ((r === 6 && c === 6) || (r === 6 && c === last) || (r === last && c === 6)) continue;
        for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) set(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
      }
    }
    if (v >= 7) {
      const bits = bch(v, 0x1f25, 12);
      for (let i = 0; i < 18; i++) {
        const on = (bits >>> i) & 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        set(b, a, on);
        set(a, b, on);
      }
    }
    format(m, fn, size, 0); // reserva a área do formato (os bits certos entram depois da máscara)
    return { size, m, fn };
  }
  // Informações de formato: nível e máscara, com BCH(15,5) e a máscara fixa 101010000010010.
  // Uma cópia em volta do localizador de cima à esquerda e outra dividida entre os outros dois.
  function format(m, fn, size, bits) {
    const set = (r, c, i) => {
      m[r * size + c] = (bits >>> i) & 1;
      fn[r * size + c] = 1;
    };
    for (let i = 0; i <= 5; i++) set(i, 8, i);
    set(7, 8, 6);
    set(8, 8, 7);
    set(8, 7, 8);
    for (let i = 9; i < 15; i++) set(8, 14 - i, i);
    for (let i = 0; i < 8; i++) set(8, size - 1 - i, i);
    for (let i = 8; i < 15; i++) set(size - 15 + i, 8, i);
    m[(size - 8) * size + 8] = 1; // módulo escuro fixo
    fn[(size - 8) * size + 8] = 1;
  }
  // Ziguezague de baixo para cima, em pares de colunas da direita para a esquerda, pulando a coluna 6.
  function place(m, fn, size, cw) {
    const total = cw.length * 8;
    let i = 0;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      const up = ((right + 1) & 2) === 0;
      for (let k = 0; k < size; k++) {
        const r = up ? size - 1 - k : k;
        for (let j = 0; j < 2; j++) {
          const p = r * size + right - j;
          if (fn[p]) continue;
          if (i < total) m[p] = (cw[i >>> 3] >>> (7 - (i & 7))) & 1;
          i++;
        }
      }
    }
  }
  const MASKS = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];
  function applyMask(m, fn, size, k) {
    const f = MASKS[k];
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (!fn[r * size + c] && f(r, c)) m[r * size + c] ^= 1;
  }

  // Pontuação de penalidade (quanto menor, mais fácil de ler): sequências de 5 ou mais módulos
  // iguais, quadrados 2×2 iguais, padrões parecidos com o localizador (1:1:3:1:1 com 4 claros de um
  // lado; fora do símbolo conta como claro, que é a margem) e desequilíbrio entre claro e escuro.
  function penalty(m, size) {
    let score = 0;
    const at = (r, c) => m[r * size + c];
    const finderLike = (line) => {
      let n = 0;
      const L = line.length;
      const get = (i) => (i < 0 || i >= L ? 0 : line[i]);
      for (let p = 0; p + 7 <= L; p++) {
        if (!(line[p] && !line[p + 1] && line[p + 2] && line[p + 3] && line[p + 4] && !line[p + 5] && line[p + 6])) continue;
        const before = !get(p - 1) && !get(p - 2) && !get(p - 3) && !get(p - 4);
        const after = !get(p + 7) && !get(p + 8) && !get(p + 9) && !get(p + 10);
        if (before || after) n++;
      }
      return n;
    };
    for (let dir = 0; dir < 2; dir++) {
      for (let a = 0; a < size; a++) {
        const line = new Uint8Array(size);
        for (let b = 0; b < size; b++) line[b] = dir ? at(b, a) : at(a, b);
        let run = 1;
        for (let b = 1; b <= size; b++) {
          if (b < size && line[b] === line[b - 1]) run++;
          else {
            if (run >= 5) score += 3 + run - 5;
            run = 1;
          }
        }
        score += 40 * finderLike(line);
      }
    }
    let dark = 0;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const x = at(r, c);
        dark += x;
        if (r + 1 < size && c + 1 < size && x === at(r, c + 1) && x === at(r + 1, c) && x === at(r + 1, c + 1)) score += 3;
      }
    }
    score += 10 * Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5);
    return score;
  }

  function matrix(text, opts = {}) {
    const ecl = opts.ecl && EC_LEN[opts.ecl] ? opts.ecl : 'M';
    const bytes = typeof text === 'string' ? new TextEncoder().encode(text) : Uint8Array.from(text);
    let v = Math.max(1, opts.version | 0);
    while (v <= 40 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > dataCodewords(v, ecl) * 8) v++;
    if (v > 40) throw new Error('Texto grande demais para um QR code.');
    const cw = codewords(bytes, v, ecl);
    const { size, m, fn } = base(v);
    place(m, fn, size, cw);
    const fmt = (k) => bch((ECL_BITS[ecl] << 3) | k, 0x537, 10) ^ 0x5412;
    let mask = Number.isInteger(opts.mask) && opts.mask >= 0 && opts.mask < 8 ? opts.mask : -1;
    if (mask < 0) {
      let best = Infinity;
      for (let k = 0; k < 8; k++) {
        const t = m.slice();
        applyMask(t, fn, size, k);
        format(t, fn, size, fmt(k));
        const s = penalty(t, size);
        if (s < best) (best = s), (mask = k);
      }
    }
    applyMask(m, fn, size, mask);
    format(m, fn, size, fmt(mask));
    return { size, version: v, ecl, mask, modules: m, get: (r, c) => m[r * size + c] === 1 };
  }

  // SVG com uma linha de retângulos por sequência de módulos escuros. Sempre preto no branco, com a
  // margem de 4 módulos da norma: câmeras leem melhor assim, mesmo no tema escuro.
  function svg(text, opts = {}) {
    const q = matrix(text, opts);
    const border = Number.isInteger(opts.border) ? opts.border : 4;
    const n = q.size + border * 2;
    let d = '';
    for (let r = 0; r < q.size; r++) {
      for (let c = 0; c < q.size; c++) {
        if (!q.get(r, c)) continue;
        let len = 1;
        while (c + len < q.size && q.get(r, c + len)) len++;
        d += `M${c + border} ${r + border}h${len}v1h-${len}z`;
        c += len - 1;
      }
    }
    const label = opts.label ? ` role="img" aria-label="${String(opts.label).replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`)}"` : ' aria-hidden="true"';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"${label}><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }

  V.qr = { matrix, svg, alignPos, rawModules, dataCodewords, ecc, base };
})();
