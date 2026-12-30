/* ---------- miudezas ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
let calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const lento = () => ($('#lento').checked ? 3 : 1);
const IC = { play: 'M7 4.5v15l12.5-7.5z', pause: 'M6.5 5h4v14h-4zM13.500 5h4v14h-4z', next: 'M5 5v14l10-7zM16 5h3v14h-3z', prev: 'M19 5v14L9 12zM5 5h3v14H5z' };
const ic = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${IC[n]}"/></svg>`;
const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
const dd = (n) => String(n).padStart(2, '0');

/* ---------- CDs inventados ---------- */
const CDS = [
  { t: 'Pequenas Órbitas', by: 'Caio Beraldo', y: 2005, cor: '#c98a5e', cor2: '#35c9b6', m: 'm0.mp3', f: [['Luz Acesa', 267], ['Avenida Vazia', 264], ['Primeira Chuva', 261], ['Varal', 258], ['Estação Central', 255], ['Bem Devagar', 201], ['Corredor', 188]] },
  { t: 'A Cidade Vista de Cima', by: 'Vento Norte', y: 2012, cor: '#3fa99a', cor2: '#e8604c', m: 'm1.mp3', f: [['Longe Daqui', 160], ['O Mesmo Sofá', 170], ['Mil Quilômetros', 180], ['Avenida Vazia', 190], ['Relógio de Parede', 200], ['Sem Sinal', 210], ['Corredor', 220], ['Nem Tão Cedo', 230], ['Varal', 240], ['Primeira Chuva', 250]] },
  { t: 'Doze Janelas', by: 'Lume & Sal', y: 2005, cor: '#7160c8', cor2: '#a996f2', m: 'm2.mp3', f: [['Primeira Chuva', 183], ['O Mesmo Sofá', 216], ['Sete Quedas', 249], ['Luz Acesa', 162], ['Pó de Café', 195], ['Varal', 228], ['Mil Quilômetros', 261], ['Sem Sinal', 174], ['Avenida Vazia', 207]] },
  { t: 'Domingo sem Fim', by: 'Trio Quintal', y: 1998, cor: '#5f96c9', cor2: '#efc46a', m: 'm0.mp3', f: [['Mil Quilômetros', 254], ['Primeira Chuva', 238], ['O Mesmo Sofá', 222], ['Estação Central', 206], ['Sem Sinal', 190], ['Relógio de Parede', 174], ['Longe Daqui', 158], ['Nem Tão Cedo', 262]] },
  { t: 'Quase Verão', by: 'Ruído Manso', y: 2019, cor: '#2f9a5c', cor2: '#8fe07a', m: 'm1.mp3', f: [['Mil Quilômetros', 189], ['Avenida Vazia', 228], ['Bem Devagar', 267], ['Estação Central', 186], ['Primeira Chuva', 225], ['Luz Acesa', 264]] },
];
CDS.forEach((c, i) => { c.capa = IMG['capa' + i]; c.disco = IMG['disco' + i]; c.total = c.f.reduce((a, x) => a + x[1], 0); });

/* ---------- a tinta em velocidade: as contas de js/cd.js, da própria Trilha ---------- */
const EX = new Map();
function exposicoes(cd) {
  if (!EX.has(cd)) EX.set(cd, (async () => {
    const img = new Image(); img.src = cd.disco; await img.decode();
    const n = 256, h = n / 2, novo = () => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
    const peq = novo(), g = peq.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, n, n);
    const px = g.getImageData(0, 0, n, n).data, an = Array.from({ length: h }, () => [0, 0, 0, 0, 0]);
    for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) { const a = an[Math.floor(Math.hypot(x + .5 - h, y + .5 - h))]; if (!a) continue; const k = px[o + 3]; a[0] += px[o] * k; a[1] += px[o + 1] * k; a[2] += px[o + 2] * k; a[3] += k; a[4]++; }
    const R = an.map(([r, v, b, a, q]) => a ? [Math.round(r / a), Math.round(v / a), Math.round(b / a), a / (255 * q)] : [0, 0, 0, 0]);
    const trilho = novo(), t = trilho.getContext('2d'), luz = t.createRadialGradient(h, h, 0, h, h, h);
    R.forEach((c, i) => luz.addColorStop((i + .5) / h, `rgba(${c.join(',')})`)); t.fillStyle = luz; t.fillRect(0, 0, n, n);
    const arco = novo(), m = arco.getContext('2d', { willReadFrequently: true }); m.globalCompositeOperation = 'lighter'; m.globalAlpha = 1 / 51;
    for (let i = -25; i <= 25; i++) { const a = i * 58 * Math.PI / 4500; m.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), h, h); m.drawImage(peq, -h, -h); }
    m.setTransform(1, 0, 0, 1, 0, 0);
    const D = m.getImageData(0, 0, n, n), d = D.data, pr = (x, a, b) => Math.max(a, Math.min(b, x));
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) { const b = R[Math.floor(Math.hypot(x + .5 - h, y + .5 - h))]; if (!b?.[3]) { d[i + 3] = 0; continue; } const a = d[i + 3] / 255, r = a * d[i] - b[3] * b[0], v = a * d[i + 1] - b[3] * b[1], z = a * d[i + 2] - b[3] * b[2], l = .213 * r + .715 * v + .072 * z, lim = 19 - .038 * (.213 * b[0] + .715 * b[1] + .072 * b[2]), s = pr(l - (a - b[3]) * 180, -lim, lim); d[i] = b[0] + s + r - l; d[i + 1] = b[1] + s + v - l; d[i + 2] = b[2] + s + z - l; d[i + 3] = b[3] * 255; }
    m.putImageData(D, 0, 0);
    return { trilho, arco };
  })());
  return EX.get(cd);
}
// Acelera até a velocidade de leitura e, ao parar, freia até o título ficar de pé (motor de js/cd.js, resumido).
function motor() {
  let ang = 0, v = 0, br = null, ult = null;
  const passo = (now, gira) => {
    const dt = ult == null ? 0 : Math.min(.1, (now - ult) / 1000); ult = now;
    if (gira) { br = null; const w = Math.min(7.7, v + 13 * dt); ang = (ang + dt * (v + w) / 2) % 1; v = w; }
    else if (v) {
      if (!br) { const t = Math.ceil(ang + v * .135) - ang, dur = Math.min(.8, 2 * t / v); br = { ang, t, dur, e: v * dur / t, s: 0 }; }
      br.s += dt; const t = Math.min(1, br.s / br.dur), r = 1 - t;
      ang = (br.ang + br.t * ((3 - 2 * t) * t * t + br.e * t * r * r)) % 1; v = r * (6 * t + br.e * (1 - 3 * t)) * br.t / br.dur;
      if (t === 1) { ang = v = 0; br = null; }
    }
    return { ang, v };
  };
  return { passo, para() { ang = v = 0; br = ult = null; } };
}

/* ---------- o visor de sete segmentos ---------- */
const SEG = { a: 'M2 0h7l1 1-1.500 1.500h-6L1 1z', g: 'M2.500 8.250h6L9.800 9.500 8.500 10.750h-6L1.200 9.500z', d: 'M2.500 16.500h6L10 18l-1 1H2l-1-1z', f: 'M0 1.500 1.500 3v5L.5 9 0 8.500z', b: 'M11 1.500 9.500 3v5l1 1 .5-.5z', e: 'M0 10.500l.5-.5 1 1v5L0 17.500z', c: 'M11 10.500l-.5-.5-1 1v5l1.500 1.500z' };
const NUM = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g', ' ': '' };
const seg = (s) => [...s].map((c) => c === ':' ? '<svg viewBox="0 0 3 19"><path class="on" d="M0 5h2.500v2.500H0zM0 12h2.500v2.500H0z"/></svg>' : `<svg viewBox="-.5 0 12 19">${Object.entries(SEG).map(([k, d]) => `<path class="${NUM[c].includes(k) ? 'on' : 'of'}" d="${d}"/>`).join('')}</svg>`).join('');

/* ---------- som: um contexto só, aberto no primeiro toque ---------- */
let ac = null, saida = null, R = null;
const faixas = new Map();
function acorda() {
  if (!ac) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return false;
    ac = new A(); saida = ac.createGain(); saida.connect(ac.destination); R = ruidos(ac, saida);
  }
  if (ac.state !== 'running') void ac.resume().catch(() => {});
  return true;
}
const traz = (m) => { if (!faixas.has(m)) faixas.set(m, fetch(m).then((r) => r.arrayBuffer()).then((b) => new Promise((ok, no) => ac.decodeAudioData(b, ok, no))).catch(() => { faixas.delete(m); return null; })); return faixas.get(m); };
const vibra = (p) => { try { navigator.vibrate?.(p); } catch {} };

/* ---------- o palco ---------- */
const NOVO = { abre: 1, le: 1, som: 1, visor: 1, lugar: 1, fim: 1, corre: 1, miolo: 1, tampa: 1 };
class Palco {
  constructor(casa, { f = {}, cd = 0, vivo = false, nota = false } = {}) {
    Object.assign(this, { f, vivo, i: cd, solto: 0, pos: 0, n: 0, toca: false, posto: null, resta: false, anims: new Set(), vez: 0, m: motor() });
    const el = (this.el = document.createElement('div'));
    el.className = 'pc col ' + (vivo ? '' : 'mudo ') + (f.visor ? 'nv ' : '') + (f.abre ? '' : 'hoje ') + (f.miolo ? 'miolo' : '');
    const B = vivo ? 'button type="button"' : 'span', b = vivo ? 'button' : 'span';
    el.innerHTML = `<div class="topo"><${vivo ? 'button type="button" data-v="col"' : 'button tabindex="-1"'}>Coleção</button><${vivo ? 'button type="button" data-v="toc"' : 'button tabindex="-1"'}>Tocando</button></div>
      <div class="setas"><button type="button" data-v="-1" aria-label="CD anterior">‹</button><button type="button" data-v="1" aria-label="Próximo CD">›</button></div>
      <div class="band1"></div>
      <div class="cx b"><div class="base"><div class="lomb"></div><div class="berco"></div></div></div>
      <div class="dc"><div class="op"></div><canvas class="trilho" width="256" height="256"></canvas><div class="rt"><canvas class="arco" width="256" height="256"></canvas><img class="tinta" alt=""></div></div>
      <div class="cx t"><div class="folha"><div class="frente"><div class="lomb"></div><img alt=""><div class="vidro"></div></div><div class="verso1"><p></p></div></div></div>
      <div class="vidro2"></div>
      <${B} class="vis${f.visor ? ' novo' : ''}"></${b}>
      <div class="g g-col"><div class="leg"><h4></h4><p></p><div class="row"><${B} class="ouvir" data-v="ouvir">${ic('play')}<span>Ouvir</span></${b}><span class="enc">Encarte</span></div></div>
        <div class="mini" hidden><span class="mc"><img alt=""></span><div><b></b><span></span></div>${ic('pause')}<i></i></div></div>
      <div class="g g-toc"><div class="nomes"><h4></h4><p></p></div><div class="fimd" hidden>O CD terminou. <button type="button" data-v="tocar">Tocar de novo</button></div><div class="prog"><i></i></div><div class="dur"></div>
        <div class="teclas"><button type="button" data-v="prev" aria-label="Anterior">${ic('prev')}</button><button type="button" class="tocar" data-v="tocar" aria-label="Tocar ou pausar">${ic('play')}</button><button type="button" data-v="next" aria-label="Próxima">${ic('next')}</button></div></div>
      <div class="aviso" hidden><span></span><b>Tocar de novo</b></div><div class="dedo"></div>`;
    if (!vivo) for (const x of $$('button', el)) x.tabIndex = -1;
    casa.append(el);
    if (nota) { this.nota = document.createElement('span'); this.nota.className = 'nota'; casa.closest('figure').querySelector('figcaption').append(this.nota); }
    this.q = (s) => $(s, el);
    this.dc = this.q('.dc'); this.folha = this.q('.folha'); this.vis = this.q('.vis');
    this.arruma(); this.pinta();
    if (vivo) this.liga();
  }
  get cd() { return CDS[this.i]; }
  get on() { return this.posto == null ? null : CDS[this.posto]; }

  /* animar: tudo passa por aqui, para parar de uma vez e correr em câmera lenta */
  move(alvo, quadros, ms, o = {}) {
    if (!alvo) return Promise.resolve();
    const k = this.vivo ? 1 : lento();
    const a = alvo.animate(quadros, { duration: Math.max(1, ms * k), fill: 'forwards', easing: 'cubic-bezier(.42,.12,.2,1)', ...o, delay: (o.delay || 0) * k });
    this.anims.add(a);
    return a.finished.then(() => { try { a.commitStyles(); } catch {} a.cancel(); this.anims.delete(a); }, () => {});
  }
  espera(ms) { const v = this.vez; return new Promise((r) => setTimeout(() => v === this.vez && r(), ms * (this.vivo ? 1 : lento()))); }
  para() { this.vez++; for (const a of this.anims) a.cancel(); this.anims.clear(); }

  /* lugares do disco, sempre a partir da bandeja */
  naCaixa(k = 1) { const x = this.f.abre ? 10 : 45; return `translate(${x}px,-2px) scale(${.759 * k})`; }
  arruma() { // o que está parado na Coleção
    const el = this.el;
    el.classList.toggle('col', true); el.classList.remove('toc');
    const c = this.cd, tocando = this.posto === this.i;
    for (const x of [this.q('.cx.b'), this.q('.cx.t'), this.folha, this.dc, this.q('.vidro2')]) x.style.transform = x.style.opacity = '';
    this.dc.classList.remove('ar');
    this.q('.frente img').src = c.capa; this.q('.tinta').src = c.disco;
    this.q('.verso1 p').innerHTML = `<b>${c.t}</b>` + c.f.map(([n], i) => `${i + 1}. ${n}`).join('<br>');
    this.dc.style.transform = this.naCaixa();
    this.dc.style.opacity = tocando && this.f.lugar ? 0 : 1;
    this.m.para(); this.gira(0, 0);
    this.q('.leg h4').textContent = c.t; this.q('.leg p').textContent = c.by + ' · ' + c.y;
    this.q('.ouvir span').textContent = tocando && this.toca ? 'Tocando' : 'Ouvir';
    el.style.setProperty('--cor', c.cor); el.style.setProperty('--cor2', c.cor2);
    const mi = this.q('.mini'); mi.hidden = !this.on;
    if (this.on) { $('b', mi).textContent = this.on.f[this.n][0]; $(':scope > div span', mi).textContent = this.on.by; const im = $('.mc img', mi); im.src = this.f.lugar ? this.on.disco : this.on.capa; $('.mc', mi).style.borderRadius = this.f.lugar ? '50%' : ''; }
    if (this.f.lugar && this.on) { const o = this.on; this.liso = ''; delete $('.mc img', mi).dataset.l; void exposicoes(o).then(({ arco }) => this.on === o && (this.liso = arco.toDataURL())); }
    void exposicoes(c).then(({ trilho, arco }) => { if (this.cd !== c && this.on !== c) return; for (const [s, x] of [['.trilho', trilho], ['.arco', arco]]) { const g = this.q(s).getContext('2d'); g.clearRect(0, 0, 256, 256); g.drawImage(x, 0, 0); } });
  }
  gira(ang, v) {
    const b = Math.min(1, v / 3), k = Math.min(1, v / 7.8), rt = this.q('.rt');
    rt.style.transform = v ? `rotate(${ang}turn)` : '';
    this.q('.tinta').style.opacity = 1 - b; this.q('.arco').style.opacity = b * (.96 - .32 * k); this.q('.trilho').style.opacity = b * (.42 + .28 * k);
  }
  diz(t) { this.fala = t; this.pinta(); }
  pinta() {
    const c = this.on || this.cd, n = c.f.length, s = Math.min(this.pos, c.f[this.n][1]);
    const at = s / c.f[this.n][1], el = this.el;
    if (at !== this.at) { this.at = at; this.q('.prog i').style.setProperty('--at', at); this.q('.mini > i').style.setProperty('--at', at); }
    const h = this.resta ? '-' + mmss(c.f[this.n][1] - Math.floor(s)).padStart(5, '0') : mmss(s).padStart(5, '0');
    const chave = [c.t, this.n, h, this.toca, this.fala].join();
    if (chave === this.chave) return;
    this.chave = chave;
    this.q('.nomes h4').textContent = c.f[this.n][0]; this.q('.nomes p').textContent = c.by + ' · ' + c.t; this.q('.dur').textContent = mmss(c.f[this.n][1]);
    this.q('.tocar').innerHTML = ic(this.toca ? 'pause' : 'play');
    const nt = this.nota; if (nt) { nt.textContent = this.toca ? 'Com música' : 'Sem música'; nt.classList.toggle('sim', this.toca); }
    const V = this.vis;
    if (this.f.visor) {
      const total = this.fala === 'total', le = this.fala === 'le';
      const [a, b, dir] = le ? ['Lendo', '--', '  :  '] : total ? ['Faixas', dd(n), dd(Math.floor(c.total / 60)) + ':' + dd(c.total % 60)] : ['Faixa', dd(this.n + 1), h];
      V.innerHTML = `<span><small>${a}</small><span class="dig">${seg(b)}</span></span><span style="text-align:right"><small>${le ? '&nbsp;' : total ? 'Tempo total' : this.toca ? '▶ Tocando' : 'Pausa'}</small><span class="dig hora">${seg(dir)}</span></span><span class="cal">${c.f.slice(0, 15).map((_, i) => `<i class="${le ? 'ja' : total || i > this.n ? '' : i === this.n ? 'eu' : 'ja'}">${i + 1}</i>`).join('')}</span>`;
      V.classList.toggle('pausa', !this.toca && !this.fala && this.posto != null);
    } else {
      V.innerHTML = `<span>FAIXA ${dd(this.n + 1)} / ${dd(n)}</span><span class="rel">${this.toca ? '▶' : '❚❚'} ${h}</span><span class="fala">${this.fala === 'le' ? 'LENDO' : dd(n) + ' FAIXAS ' + mmss(c.total)}</span>`;
      V.classList.toggle('diz', !!this.fala);
    }
  }
  /* cada quadro */
  quadro(now) {
    const dt = this.ult ? Math.min(.1, (now - this.ult) / 1000) : 0; this.ult = now;
    if (this.toca) {
      this.pos = this.vivo && this.src ? Math.max(0, ac.currentTime - this.t0) : this.pos + dt / (this.vivo ? 1 : lento()) * (this.pressa || 1);
      if (this.pos >= this.on.f[this.n][1]) { if (this.n + 1 < this.on.f.length) this.faixa(this.n + 1); else void this.acaba(); }
    }
    const { ang, v } = this.m.passo(now, this.girando);
    if (v || this.vv) this.gira(ang, v); this.vv = v;
    if (this.f.lugar && !this.q('.mini').hidden) { const mc = this.q('.mc img'), liso = this.toca && !calmo && this.liso; if (mc.dataset.l !== String(!!liso)) { mc.dataset.l = !!liso; mc.src = liso || this.on.disco; } mc.style.transform = liso ? `rotate(${now * .9 % 360}deg)` : ''; }
    this.pinta();
  }

  /* o som deste palco (só o que está vivo) */
  r(nome, ...a) { if (this.toca && (nome === 'tecla' || nome === 'caixa')) return; /* nunca por cima da música */ if (this.vivo && this.f.som && comSom() && ac) R[nome](...a); }
  async musica(de = 0, atraso = 0) {
    this.toca = this.girando = true; this.pos = de;
    if (!this.vivo || !ac) return;
    const v = this.vez, m = this.on.m, b = await traz(m);
    if (!b || !this.toca || this.on.m !== m || v !== this.vez) return;
    this.cala();
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.loop = true;
    g.gain.setValueAtTime(0, ac.currentTime); g.gain.linearRampToValueAtTime(comSom() ? .8 : 0, ac.currentTime + .015);
    const t = ac.currentTime + atraso; s.connect(g).connect(saida); s.start(t, de % b.duration); this.src = s; this.gan = g; this.t0 = t - de;
  }
  cala(seg = .02) { const s = this.src, g = this.gan; this.src = null; if (!s) return; g.gain.cancelScheduledValues(ac.currentTime); g.gain.setValueAtTime(g.gain.value, ac.currentTime); g.gain.linearRampToValueAtTime(0, ac.currentTime + seg); s.stop(ac.currentTime + seg + .02); }

  /* ---------- pôr o CD ---------- */
  async ouvir() {
    if (this.posto === this.i) { this.toca || (this.fala = '', void this.musica(this.pos)); return this.mostra(); }
    const { f, el } = this; this.para();
    const v = this.vez, base = this.q('.cx.b'), cima = this.q('.cx.t'), dc = this.dc, ok = () => v === this.vez;
    this.cala(.08); this.toca = this.girando = false; this.fala = ''; this.pondo = true; this.q('.fimd').hidden = this.q('.aviso').hidden = true;
    if (this.vivo && ac) void traz(this.cd.m);
    dc.style.opacity = 1; dc.style.transform = this.naCaixa();
    const entra = () => { el.classList.remove('col'); el.classList.add('toc'); this.posto = this.i; this.n = 0; this.pos = 0; this.at = -1; this.pinta(); };
    if (calmo && !this.forca) { entra(); base.style.opacity = cima.style.opacity = 0; dc.style.transform = 'none'; this.pondo = false; if (f.tampa) this.q('.vidro2').style.opacity = 1; return void this.musica(0); }
    if (!f.abre) {
      entra();
      const sai = [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-74%) rotate(-2deg)', opacity: 1, offset: .7 }, { transform: 'translateX(-104%) rotate(-3deg)', opacity: 0 }];
      void this.move(base, sai, 420); void this.move(cima, sai, 420);
      if (!f.le) setTimeout(() => ok() && void this.musica(0), 420 * (this.vivo ? 1 : lento()));
      await this.move(dc, [{ transform: this.naCaixa() }, { transform: 'none' }], 500);
      if (!ok()) return;
    } else {
      // 1. a tampa vira na dobradiça
      this.r('abre'); if (this.vivo) vibra(10);
      const abre = [{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(-152deg)' }], lado = [{ transform: 'none' }, { transform: 'translateX(40px)' }];
      void this.move(this.folha, abre, 430, { easing: 'cubic-bezier(.35,0,.25,1)' });
      void this.move(base, lado, 430); void this.move(cima, lado, 430);
      void this.move(dc, [{ transform: this.naCaixa() }, { transform: 'translate(50px,-2px) scale(.759)' }], 430);
      await this.espera(400);
      // 2. o disco solta do meio e sobe
      this.r('solta'); dc.classList.add('ar'); if (this.vivo) vibra(8);
      await this.move(dc, [{ transform: 'translate(50px,-2px) scale(.759)' }, { transform: 'translate(50px,-13px) scale(.815)' }], 150, { easing: 'ease-out' });
      if (!ok()) return;
      // 3. vai para o aparelho, e a caixa fecha saindo
      entra();
      void this.move(this.folha, [{ transform: 'rotateY(-152deg)' }, { transform: 'rotateY(0deg)' }], 330);
      const vai = [{ transform: 'translateX(40px)', opacity: 1 }, { transform: 'translateX(-250px)', opacity: 1, offset: .82 }, { transform: 'translateX(-330px)', opacity: 0 }];
      void this.move(base, vai, 480); void this.move(cima, vai, 480);
      if (f.tampa) { const t = this.q('.vidro2'); t.style.opacity = 1; t.style.transform = 'perspective(900px) rotateX(82deg)'; }
      await this.move(dc, [{ transform: 'translate(50px,-13px) scale(.815)' }, { transform: 'translate(22px,-24px) scale(1.035)', offset: .62 }, { transform: 'none' }], 470);
      if (!ok()) return;
      dc.classList.remove('ar');
    }
    // 4. encaixa no eixo
    base.style.opacity = cima.style.opacity = 0;
    if (f.som) this.r('assenta'); if (this.vivo) vibra(20);
    if (f.tampa) { await this.espera(90); if (!ok()) return; setTimeout(() => ok() && this.r('tampa'), 190); await this.move(this.q('.vidro2'), [{ transform: 'perspective(900px) rotateX(82deg)' }, { transform: 'perspective(900px) rotateX(0deg)' }], 250, { easing: 'cubic-bezier(.5,0,.9,.6)' }); if (!ok()) return; }
    if (f.le) {
      // 5. lê, conta o que achou e só então toca
      this.diz('le'); this.girando = true; this.r('giro', 1.15); this.r('laser', .12); this.r('laser', .42, 3);
      await this.espera(620); if (!ok()) return;
      this.diz('total'); await this.espera(620); if (!ok()) return;
      this.fala = '';
    }
    this.pondo = false;
    if (!this.toca) await this.musica(0);
    this.pinta();
  }
  pula() { // um toque no meio do caminho vai direto à música
    if (!this.pondo) return;
    this.para(); this.pondo = false; this.fala = ''; this.el.classList.remove('col'); this.el.classList.add('toc'); this.posto = this.i; this.n = 0; this.dc.classList.remove('ar'); this.dc.style.transform = 'none'; this.dc.style.opacity = 1;
    for (const x of ['.cx.b', '.cx.t']) this.q(x).style.opacity = 0; this.folha.style.transform = ''; if (this.f.tampa) { this.q('.vidro2').style.opacity = 1; this.q('.vidro2').style.transform = ''; }
    void this.musica(0);
  }
  mostra() { // de volta a Tocando, com o mesmo disco
    if (!this.on || this.el.classList.contains('toc')) return;
    this.para(); this.i = this.posto; const k = this.toca, p = this.pos; this.arruma(); this.toca = this.girando = k; this.pos = p;
    this.el.classList.remove('col'); this.el.classList.add('toc'); this.dc.style.opacity = 1;
    for (const x of ['.cx.b', '.cx.t']) this.q(x).style.opacity = 0; if (this.f.tampa) this.q('.vidro2').style.opacity = 1;
    this.pinta();
    return this.move(this.dc, [{ transform: this.f.lugar ? 'translate(-148px,387px) scale(.16)' : this.naCaixa() }, { transform: 'none' }], calmo ? 1 : 460);
  }
  /* ---------- voltar à Coleção ---------- */
  async volta() {
    if (this.el.classList.contains('col') || this.pondo) return;
    this.para(); const v = this.vez, dc = this.dc, k = this.toca;
    if (this.posto != null) this.i = this.posto;
    this.arruma(); this.toca = k; this.q('.vidro2').style.opacity = 0;
    dc.style.opacity = 1;
    if (calmo && !this.forca) return this.arruma();
    if (this.f.lugar) {
      dc.classList.add('ar'); this.q('.mc').style.visibility = 'hidden';
      await this.move(dc, [{ transform: 'none' }, { transform: 'translate(-148px,387px) scale(.16)' }], 460);
      this.q('.mc').style.visibility = ''; if (v !== this.vez) return;
      dc.classList.remove('ar'); dc.style.opacity = 0; dc.style.transform = this.naCaixa();
    } else {
      this.girando = false;
      const vem = [{ transform: 'translateX(-104%)', opacity: 0 }, { transform: 'none', opacity: 1 }];
      void this.move(this.q('.cx.b'), vem, 420, { delay: 60 }); void this.move(this.q('.cx.t'), vem, 420, { delay: 60 });
      await this.move(dc, [{ transform: 'none' }, { transform: this.naCaixa() }], 480);
    }
  }
  /* ---------- fim do CD ---------- */
  async acaba() {
    this.toca = this.girando = false; this.cala(); const v = this.vez;
    if (this.f.fim) {
      this.pos = this.on.f[this.n][1]; this.pinta(); this.r('freia'); this.r('laser', .62, 4);
      await this.espera(760); if (v !== this.vez) return;
      this.diz('total'); this.q('.fimd').hidden = false; this.zero = true;
    } else { this.n = 0; this.pos = 0; this.at = -1; this.pinta(); const a = this.q('.aviso'); $('span', a).textContent = `“${this.on.t}” terminou.`; a.hidden = false; }
  }
  faixa(k) { if (!this.on) return; this.fala = ''; this.n = (k + this.on.f.length) % this.on.f.length; this.pos = 0; this.at = -1; this.q('.fimd').hidden = this.q('.aviso').hidden = true; if (this.toca) void this.musica(0); this.pinta(); }
  tocar() {
    if (this.pondo) return this.pula();
    if (this.posto == null) return this.ouvir();
    this.fala = ''; this.q('.fimd').hidden = this.q('.aviso').hidden = true;
    if (this.toca) { this.toca = this.girando = false; this.cala(); this.r('tecla', .02); this.r('freia', .6, .07); }
    else { this.r('tecla'); if (this.zero || this.pos >= this.on.f[this.n][1]) { this.n = 0; this.pos = 0; } this.zero = false; void this.musica(this.pos, this.f.som ? .07 : 0); }
    this.pinta();
  }
  // Segurar: pedaços curtos da música, cada vez mais adiante, como na busca de um CD player.
  corre(dir) {
    const passo = () => {
      const p = Math.max(0, Math.min(this.on.f[this.n][1] - 1, this.pos + dir * (this.seguro > 14 ? 2.2 : 1.1))); this.seguro++;
      this.pos = p;
      if (this.vivo && this.src) { const b = this.src.buffer; this.cala(.008); const s = ac.createBufferSource(), g = ac.createGain(), t = ac.currentTime; s.buffer = b; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(comSom() ? .38 : 0, t + .01); g.gain.setValueAtTime(comSom() ? .38 : 0, t + .1); g.gain.linearRampToValueAtTime(0, t + .118); s.connect(g).connect(saida); s.start(t, p % b.duration, .13); this.src = s; this.gan = g; this.t0 = t - p; }
      this.pinta();
    };
    this.seguro = 0; passo(); this.busca = setInterval(passo, 125);
  }
  solta() { clearInterval(this.busca); this.busca = 0; if (this.toca) void this.musica(this.pos); }

  /* ---------- na mão da pessoa ---------- */
  liga() {
    const el = this.el;
    el.addEventListener('click', (e) => {
      acorda();
      const v = e.target.closest('[data-v]')?.dataset.v;
      if (this.pondo && v !== 'ouvir') return this.pula();
      if (e.target.closest('.vis')) { this.resta = !this.resta; this.chave = ''; return this.pinta(); }
      if (v === 'ouvir') return void this.ouvir();
      if (v === 'col') return void this.volta();
      if (v === 'toc') return void this.mostra();
      if (v === 'tocar') return this.tocar();
      if (v === '1' || v === '-1') return this.passa(+v);
      const mi = e.target.closest('.mini'); if (mi) return e.target.closest('.ic') ? (this.tocar(), $('.ic', mi).outerHTML = ic(this.toca ? 'pause' : 'play')) : void this.mostra();
      if (e.target.closest('.cx.b, .leg h4') && el.classList.contains('col')) void this.ouvir();
    });
    for (const [s, d] of [['[data-v=next]', 1], ['[data-v=prev]', -1]]) {
      const b = this.q(s); let t = 0, longo = false;
      b.addEventListener('pointerdown', (e) => { acorda(); if (!this.on) return; longo = false; try { b.setPointerCapture(e.pointerId); } catch {} this.r('tecla'); if (this.f.corre && this.toca) t = setTimeout(() => { longo = true; this.corre(d); }, 420); });
      const fim = () => { clearTimeout(t); if (longo) { longo = false; return this.solta(); } };
      b.addEventListener('pointerup', () => { const l = longo; fim(); if (!l && this.on) d < 0 && this.pos > 3 ? (this.pos = 0, this.toca && this.musica(0)) : this.faixa(this.n + d); });
      b.addEventListener('pointercancel', fim);
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      b.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); acorda(); if (this.on && !e.repeat) { this.r('tecla'); this.faixa(this.n + d); } } });
    }
    let x0 = null;
    el.addEventListener('pointerdown', (e) => (x0 = el.classList.contains('col') ? e.clientX : null));
    el.addEventListener('pointerup', (e) => { const dx = x0 == null ? 0 : e.clientX - x0; x0 = null; if (Math.abs(dx) > 40) { acorda(); this.passa(dx < 0 ? 1 : -1); } });
  }
  passa(d) {
    if (!this.el.classList.contains('col') || this.pondo) return;
    this.para(); this.r('caixa'); if (this.vivo) vibra(8);
    const k = this.toca; this.i = (this.i + d + CDS.length) % CDS.length; this.arruma(); this.toca = k;
    if (calmo) return;
    const vem = [{ transform: `translateX(${d * 190}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }];
    for (const x of ['.cx.b', '.cx.t', '.leg']) void this.move(this.q(x), vem, 300);
    if (!this.f.abre && this.dc.style.opacity !== '0') void this.move(this.dc, [{ transform: `translateX(${d * 190}px) ` + this.naCaixa(), opacity: 0 }, { transform: this.naCaixa(), opacity: 1 }], 300);
  }
  zera(cd = this.i) { this.para(); this.cala(); clearInterval(this.busca); Object.assign(this, { i: cd, posto: null, n: 0, pos: 0, toca: false, girando: false, fala: '', pondo: false, zero: false, pressa: 0, at: -1, chave: '' }); this.q('.fimd').hidden = this.q('.aviso').hidden = true; this.arruma(); this.pinta(); }
  // Já em Tocando, para as prévias que começam ali.
  tocando(n = 0, pos = 0, toca = true) { this.zera(); Object.assign(this, { posto: this.i, n, pos, toca, girando: toca }); this.el.classList.remove('col'); this.el.classList.add('toc'); this.dc.style.transform = 'none'; for (const x of ['.cx.b', '.cx.t']) this.q(x).style.opacity = 0; if (this.f.tampa) this.q('.vidro2').style.opacity = 1; this.pinta(); }
  dedo(x, y, ms = 260) { // o dedo que aparece nas prévias; some sozinho, mesmo se a cena mudar no meio
    const d = this.q('.dedo'), k = this.vivo ? 1 : lento(), T = 360 + ms; d.style.left = x + 'px'; d.style.top = y + 'px'; this.toque?.cancel();
    this.toque = d.animate([{ opacity: 0, transform: 'scale(1.4)' }, { opacity: 1, transform: 'scale(1)', offset: 160 / T }, { opacity: 1, transform: 'scale(1)', offset: (160 + ms) / T }, { opacity: 0, transform: 'scale(1)' }], { duration: T * k });
    return this.espera(160 + ms);
  }
}
