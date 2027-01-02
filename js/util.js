/* Trilha · util.js
 * Utilidades compartilhadas: DOM, texto, tempo, hashes, aleatoriedade, cores e ícones.
 * Tudo fica em V.u. Carregado antes de todos os outros scripts.
 */
(() => {
  const V = (window.V = window.V || {});

  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  // Todo texto vindo de arquivos (títulos, artistas...) passa por esc() antes de virar HTML.
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // O laço de uma tela que anda com a música. run: no próximo quadro. later: só daqui a ms, porque o relógio, a barrinha e o
  // verso mudam poucas vezes por segundo, e acordar a cada quadro só gastava bateria. Com a página escondida, o quadro não
  // vem, e ele espera.
  const pacer = (draw) => {
    let raf = 0;
    let nap = 0;
    const stop = () => {
      cancelAnimationFrame(raf);
      clearTimeout(nap);
      raf = nap = 0;
    };
    const run = () => {
      clearTimeout(nap);
      nap = 0;
      raf = raf || requestAnimationFrame((now) => {
        raf = 0;
        draw(now);
      });
    };
    const later = (ms) => {
      if (!raf && !nap) nap = setTimeout(run, ms);
    };
    return { run, later, stop, get on() { return !!(raf || nap); } };
  };
  // Num trabalho comprido, devolve a vez à tela entre um pedaço e outro: a conta espera o navegador ficar livre.
  const breathe = () => new Promise((r) => (window.requestIdleCallback ? requestIdleCallback(() => r(), { timeout: 120 }) : setTimeout(r)));
  const glide = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'); // o behavior de uma rolagem

  // Que aparelho é este. Num tablet Android, o Chrome, o Samsung Internet e o Firefox costumam abrir os sites no modo
  // computador e se apresentam como um Linux (developer.chrome.com/blog/desktop-mode). Quem os entrega é a tela: num
  // computador com Linux, o ponteiro principal é o mouse.
  const UA = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  const byTouch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const ANDROID = /Android/i.test(UA) || (/X11; Linux/.test(UA) && byTouch());
  // Como chamar este aparelho nos textos: "neste tablet". 600 é a medida com que o próprio Android separa os dois.
  const kind = () => {
    if (!ANDROID && !byTouch()) return 'computador';
    return typeof screen !== 'undefined' && Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'celular';
  };

  const fmtTime = (s) => {
    s = Math.max(0, Math.floor(s || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const x = String(s % 60).padStart(2, '0');
    return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
  };
  // "45 s", "12 min", "1 h 5 min". Arredonda os minutos antes de separar as horas
  // (assim 1 h 59 min 40 s vira "2 h", e não "1 h 60 min").
  const fmtLong = (s) => {
    s = Math.round(s || 0);
    if (s < 60) return `${s} s`;
    const t = Math.round(s / 60);
    const h = Math.floor(t / 60);
    const m = t % 60;
    if (h) return m ? `${h} h ${m} min` : `${h} h`;
    return `${m} min`;
  };
  // Formatadores criados uma vez só (criar um por chamada é lento).
  const NUM = new Intl.NumberFormat('pt-BR');
  const NUM1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
  const NUM0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const fmtBytes = (b) => {
    if (!b) return '0 MB';
    const u = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(u.length - 1, Math.floor(Math.log(b) / Math.log(1024)));
    return (i > 2 ? NUM1 : NUM0).format(b / 1024 ** i) + ' ' + u[i];
  };
  const num = (n) => NUM.format(Number(n || 0));
  // O texto de um arquivo. Quase todos são UTF-8; programas antigos do Windows salvavam de outros dois jeitos.
  async function readText(file) {
    const b = new Uint8Array(await file.arrayBuffer());
    const wide = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : '';
    try {
      return new TextDecoder(wide || 'utf-8', { fatal: true }).decode(b);
    } catch {
      return new TextDecoder('windows-1252').decode(b);
    }
  }
  const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;

  // Normaliza para busca: sem acento, minúsculas ("Canção" → "cancao").
  // Sem acento e minúsculo. Nomes de artista, álbum e gênero se repetem muito, e L.rebuild, a busca
  // e a Retrospectiva chamam isto dezenas de milhares de vezes: os textos curtos ficam guardados.
  const normMemo = new Map();
  const normRaw = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const norm = (s) => {
    s = String(s || '');
    if (s.length > 64) return normRaw(s);
    let r = normMemo.get(s);
    if (r === undefined) {
      if (normMemo.size >= 50000) normMemo.clear();
      normMemo.set(s, (r = normRaw(s)));
    }
    return r;
  };
  const collator = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
  const cmp = (a, b) => collator.compare(a || '', b || '');

  // cyrb53: hash rápido de 53 bits para gerar ids estáveis.
  function mix(h1, h2) {
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
    h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
    h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  function hashId(str) {
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 2654435761);
      h2 = Math.imul(h2 ^ c, 1597334677);
    }
    return mix(h1, h2);
  }
  // Hash de bytes por amostragem (~4096 pontos + tamanho): suficiente para deduplicar capas.
  function hashBytes(b) {
    let h1 = 0xdeadbeef ^ b.length;
    let h2 = 0x41c6ce57 ^ b.length;
    const step = Math.max(1, Math.floor(b.length / 4096));
    for (let i = 0; i < b.length; i += step) {
      h1 = Math.imul(h1 ^ b[i], 2654435761);
      h2 = Math.imul(h2 ^ b[i], 1597334677);
    }
    return mix(h1, h2);
  }

  const debounce = (fn, ms) => {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  };
  const throttle = (fn, ms) => {
    let last = 0;
    let t;
    return (...a) => {
      const now = Date.now();
      clearTimeout(t);
      if (now - last >= ms) {
        last = now;
        fn(...a);
      } else t = setTimeout(() => { last = Date.now(); fn(...a); }, ms - (now - last));
    };
  };
  // mulberry32: gerador determinístico (mixes do dia, músicas de exemplo).
  const rng = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  function shuffle(a, rnd = Math.random) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const daySeed = () => {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  };
  const greeting = () => {
    const h = new Date().getHours();
    return h >= 5 && h < 12 ? 'Bom dia' : h >= 12 && h < 18 ? 'Boa tarde' : 'Boa noite';
  };
  const isTyping = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) && !/^(range|checkbox|radio|button)$/.test(el.type || '');

  /* ---------- cores ---------- */
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  function hslToRgb(h, s, l) {
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
  }
  const luminance = ([r, g, b]) => {
    const c = [r, g, b].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  // Razão de contraste WCAG entre duas cores [r, g, b].
  const contrast = (a, b) => {
    const x = luminance(a);
    const y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  // Cor de destaque a partir da cor da capa, com contraste garantido; null se a capa é cinza demais.
  // Texto sobre o destaque (branco no claro, --on-accent no escuro) com pelo menos 5:1, e o destaque sobre o fundo que
  // menos contrasta com ele (--panel no claro, --raise no escuro) com pelo menos 4,5:1.
  // Começa no tom mais vivo e escurece (claro) ou clareia (escuro) até chegar lá.
  function accentFrom(rgb, dark) {
    if (!rgb) return null;
    const [h, s] = rgbToHsl(...rgb);
    if (s < 0.14) return null;
    const sat = clamp(s, 0.5, 0.85);
    const ref = dark ? [26, 10, 11] : [255, 255, 255];
    const base = dark ? [30, 30, 34] : [240, 240, 242];
    for (let i = 0; i <= 14; i++) {
      const c = hslToRgb(h, sat, dark ? 0.62 + i * 0.02 : 0.46 - i * 0.02);
      if (contrast(c, ref) >= 5 && contrast(c, base) >= 4.5) return c;
    }
    return null;
  }
  // Cor dominante: reduz a imagem a 32×32 e escolhe a faixa de matiz com mais peso
  // (saturação e luminosidade média pesam mais), devolvendo a média dessa faixa.
  function dominantColor(img) {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = 32;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 32, 32);
      const d = g.getImageData(0, 0, 32, 32).data;
      const bins = Array.from({ length: 13 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
      for (let i = 0; i < d.length; i += 4) {
        const [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
        const bin = s < 0.15 ? 12 : Math.floor(h / 30) % 12;
        const w = (s < 0.15 ? 0.25 : 0.4 + s) * (1 - Math.abs(l - 0.5) * 1.4);
        if (w <= 0) continue;
        const B = bins[bin];
        B.w += w; B.r += d[i] * w; B.g += d[i + 1] * w; B.b += d[i + 2] * w;
      }
      const best = bins.reduce((a, b) => (b.w > a.w ? b : a));
      if (!best.w) return [90, 90, 96];
      return [Math.round(best.r / best.w), Math.round(best.g / best.w), Math.round(best.b / best.w)];
    } catch {
      return null;
    }
  }
  const hueOf = (s) => parseInt(hashId(s || '?').slice(-4), 36) % 360;

  /* ---------- ícones (SVG 24×24, traço herdado da cor do texto) ---------- */
  const F = 'fill="currentColor" stroke="none"';
  const ICONS = {
    home: '<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v10.5a1 1 0 0 0 1 1h4v-6h3v6h4a1 1 0 0 0 1-1V9"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m20.5 20.5-4.9-4.9"/>',
    library: '<path d="M4.5 4v16M9 4v16"/><path d="m13.5 4.6 4.2 15"/>',
    album: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".6"/>',
    artist: '<circle cx="12" cy="8.5" r="4"/><path d="M4.5 20.5c.8-3.6 3.9-6 7.5-6s6.7 2.4 7.5 6"/>',
    note: '<path d="M9 18.5V6l11-2.5v12"/><circle cx="6.5" cy="18.5" r="2.5"/><circle cx="17.5" cy="15.5" r="2.5"/>',
    heart: '<path d="M12 20.3s-7.8-4.6-8.9-9.8C2.4 7 4.6 4.6 7.4 4.6c1.9 0 3.5 1.1 4.6 2.8 1.1-1.7 2.7-2.8 4.6-2.8 2.8 0 5 2.4 4.3 5.9-1.1 5.2-8.9 9.8-8.9 9.8z"/>',
    heartf: `<path ${F} d="M12 20.3s-7.8-4.6-8.9-9.8C2.4 7 4.6 4.6 7.4 4.6c1.9 0 3.5 1.1 4.6 2.8 1.1-1.7 2.7-2.8 4.6-2.8 2.8 0 5 2.4 4.3 5.9-1.1 5.2-8.9 9.8-8.9 9.8z"/>`,
    plus: '<path d="M12 5v14M5 12h14"/>',
    play: `<path ${F} d="M8 5.6v12.8a1 1 0 0 0 1.5.86l10.8-6.4a1 1 0 0 0 0-1.72L9.5 4.74A1 1 0 0 0 8 5.6z"/>`,
    pause: `<rect ${F} x="6.5" y="5" width="4" height="14" rx="1.3"/><rect ${F} x="13.5" y="5" width="4" height="14" rx="1.3"/>`,
    next: `<path ${F} d="M5 6v12a.9.9 0 0 0 1.4.75l9-6a.9.9 0 0 0 0-1.5l-9-6A.9.9 0 0 0 5 6z"/><rect ${F} x="16.6" y="5" width="2.6" height="14" rx="1.1"/>`,
    prev: `<path ${F} d="M19 6v12a.9.9 0 0 1-1.4.75l-9-6a.9.9 0 0 1 0-1.5l9-6A.9.9 0 0 1 19 6z"/><rect ${F} x="4.8" y="5" width="2.6" height="14" rx="1.1"/>`,
    shuffle: '<path d="M3 7h2.8c2 0 3.4 1 4.5 2.7l3.4 4.9c1.1 1.6 2.5 2.4 4.4 2.4H21"/><path d="m18 14 3 3-3 3"/><path d="M3 17h2.8c1.3 0 2.3-.4 3.2-1.2M14.2 8.2c.9-.8 1.9-1.2 3.2-1.2H21"/><path d="m18 4 3 3-3 3"/>',
    repeat: '<path d="m17 3 3 3-3 3"/><path d="M4 11.5V10a4 4 0 0 1 4-4h12"/><path d="m7 21-3-3 3-3"/><path d="M20 12.5V14a4 4 0 0 1-4 4H4"/>',
    repeat1: '<path d="m17 3 3 3-3 3"/><path d="M4 11.5V10a4 4 0 0 1 4-4h12"/><path d="m7 21-3-3 3-3"/><path d="M20 12.5V14a4 4 0 0 1-4 4H4"/><path d="M11 10.5 12.3 9.8v4.7"/>',
    queue: `<path d="M4 6h13M4 11h13M4 16h8"/><path ${F} d="M15.5 13.6v6.3l5.2-3.15z"/>`,
    vol: `<path ${F} d="M4 9.3h3.2L11.5 5v14l-4.3-4.3H4z"/><path d="M15.2 9.2a4 4 0 0 1 0 5.6M17.9 6.6a7.6 7.6 0 0 1 0 10.8"/>`,
    vol1: `<path ${F} d="M4 9.3h3.2L11.5 5v14l-4.3-4.3H4z"/><path d="M15.2 9.2a4 4 0 0 1 0 5.6"/>`,
    mute: `<path ${F} d="M4 9.3h3.2L11.5 5v14l-4.3-4.3H4z"/><path d="m15.5 9.5 5 5M20.5 9.5l-5 5"/>`,
    expand: '<path d="M14.5 4.5h5v5M9.5 19.5h-5v-5M19.5 4.5l-6 6M4.5 19.5l6-6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    left: '<path d="m15 5-7 7 7 7"/>',
    right: '<path d="m9 5 7 7-7 7"/>',
    more: `<circle ${F} cx="5" cy="12" r="1.7"/><circle ${F} cx="12" cy="12" r="1.7"/><circle ${F} cx="19" cy="12" r="1.7"/>`,
    minus: '<path d="M5 12h14"/>',
    undo: '<path d="M8.5 5 4 9.5 8.5 14"/><path d="M4 9.5h10a5.5 5.5 0 0 1 0 11h-3"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    sort: '<path d="M7 5v14M3.5 15.5 7 19l3.5-3.5M13 7h7.5M13 12h5.5M13 17h3"/>',
    sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    eq: '<path d="M6 4v9M6 17.5V20M12 4v2.5M12 11v9M18 4v6.5M18 15v5"/><circle cx="6" cy="15.2" r="2.2"/><circle cx="12" cy="8.8" r="2.2"/><circle cx="18" cy="12.8" r="2.2"/>', // equalizador: três controles em pé
    folder: '<path d="M3.5 7a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    file: '<path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-10z"/><path d="M14 3.5v5h5"/>',
    trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
    disc: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="2.5"/>',
    cd: '<circle cx="12" cy="12" r="9.6"/><circle cx="12" cy="12" r="2.4"/><path d="M6 11a6 6 0 0 1 5-5m7 7a6 6 0 0 1-5 5"/>',
    wave: '<path d="M3 12C6 6.7 9 6.7 12 12s6 5.3 9 0"/>', // a onda do logo
    layout: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9 4.5v11M3.5 15.5h17"/>', // a Clássica: barra lateral e player embaixo
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    share: '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4m-6.8 7 6.8 4"/>',
    download: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 16V5M7 9.5l5-5 5 5M5 20h14"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    moon: '<path d="M20 14.6A8.3 8.3 0 0 1 9.4 4 8.3 8.3 0 1 0 20 14.6z"/>', // o timer para parar de tocar
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.2"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0 0 14.3 4.9L20 16M20 20v-4h-4"/>',
    computer: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.5V20"/>',
    phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7L11.5 6.8M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5"/>',
    scan: '<path d="M4 8.5V6a2 2 0 0 1 2-2h2.5M15.5 4H18a2 2 0 0 1 2 2v2.5M20 15.5V18a2 2 0 0 1-2 2h-2.5M8.5 20H6a2 2 0 0 1-2-2v-2.5"/><path d="M4 12h16"/>', // ler código: o visor com a linha
    camera: '<path d="M3.5 8.5a2 2 0 0 1 2-2h2.2l1.6-2.2h5.4l1.6 2.2h2.2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/><circle cx="12" cy="12.8" r="3.6"/>',
    stats: '<path d="M4 20h16"/><path d="M7 16.5v-5M12 16.5v-10M17 16.5V13"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="9.5" r="1.8"/><path d="m4 17.5 5-5 4 4 2.5-2.5 4.5 4.5"/>',
    grip: '<path d="M5 9h14M5 15h14"/>', // alça de arrastar
    lines: '<path d="M4 6.5h16M4 12h16M4 17.5h9"/>', // a letra inteira
    copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2.5"/><path d="M15.5 5.5v-.5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h.5"/>',
    spark: '<path d="M12 3.5c.6 4.4 2.1 5.9 6.5 6.5-4.4.6-5.9 2.1-6.5 6.5-.6-4.4-2.1-5.9-6.5-6.5 4.4-.6 5.9-2.1 6.5-6.5z"/><path d="M18.5 15.5c.3 1.9.9 2.5 2.8 2.8-1.9.3-2.5.9-2.8 2.8-.3-1.9-.9-2.5-2.8-2.8 1.9-.3 2.5-.9 2.8-2.8z"/>',
  };
  const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  V.u = {
    $, $$, esc, clamp, sleep, pacer, breathe, glide, ANDROID, kind, fmtTime, fmtLong, fmtBytes, num, plural, norm, cmp, hashId, hashBytes, debounce, throttle,
    rng, shuffle, daySeed, greeting, isTyping, rgbToHsl, hslToRgb, accentFrom, luminance, contrast, dominantColor, hueOf, icon, readText,
  };

  // Barramento de eventos entre módulos: V.on('track', fn) / V.emit('track', dados).
  // Eventos: library, track, state, time, volume, queue, mode, like, playlists, import, gemeas, repetidas, nap,
  // play-error, play-skip, play-stop, play-end, play-nap, permission, view, settings-mounted, e os da sincronização entre
  // aparelhos (listen, removed, art-set, listening-cleared, backup-restored, sync, synced, rede). Tabela completa no AGENTS.md.
  const bus = new EventTarget();
  // A versão da Trilha: Ajustes → Aplicativo e sobre, o "estou aqui" aos aparelhos conectados e "Copiar detalhes".
  V.versao = '2.8.13';
  // O endereço do site desta edição, e se ela é a dos amigos. Os dois ficam no index.html, o único arquivo do app que
  // tools/empacotar.py --site muda na cópia que vai para o site deles. Nos testes sem página, ficam vazios.
  const head = (sel, attr) => (typeof document === 'undefined' ? null : document.querySelector?.(sel)?.getAttribute(attr)) || '';
  V.site = head('link[rel="canonical"]', 'href');
  V.amigos = head('meta[name="edicao"]', 'content') === 'amigos';
  // O app do Android que toca a música ele mesmo: js/nativo.js troca por { on: true, … } quando a página está nele.
  V.nativo = { on: false };
  V.on = (name, fn) => bus.addEventListener(name, (e) => fn(e.detail));
  V.emit = (name, detail) => bus.dispatchEvent(new CustomEvent(name, { detail }));
})();
