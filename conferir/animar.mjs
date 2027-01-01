// Filma, quadro a quadro, a 60 por segundo, todas as animações do Modo CD, e anota onde está cada peça em cada quadro.
//   node animar.mjs <pasta da versão> <nome> <saida> <celular|computador|deitado|tablet> <grupo[:cena,cena]>  (TEMA=light, REDUZ=1)
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { open, PHONE, PC, HERE } from './comum.mjs';
import { clock } from './relogio.mjs';
const [root, name, outDir, size, what] = process.argv.slice(2);
const [group, only = ''] = what.split(':');
fs.mkdirSync(outDir, { recursive: true });
const tema = process.env.TEMA || 'dark', reduz = !!process.env.REDUZ;
const touch = size !== 'computador';
const view = { celular: PHONE(390, 844), computador: PC(1360, 820), deitado: PHONE(844, 390), tablet: PHONE(800, 1280) }[size];
if (size === 'tablet') view.deviceScaleFactor = 1;
const { p, end } = await open(root, view, { init: clock, tema, reduz });
const sleep = (ms) => p.waitForTimeout(ms);
const js = (fn, arg) => p.evaluate(fn, arg);

// Mais CDs, só com capa, para a estante ser uma estante de verdade, e letra com tempos num deles.
await js(async () => {
  const L = V.lib, now = Date.now(), tracks = [];
  for (let i = 0; i < 26; i++) {
    const c = Object.assign(document.createElement('canvas'), { width: 700, height: 700 }), g = c.getContext('2d'), r = V.u.rng(i + 3);
    g.fillStyle = `hsl(${i * 47} ${i % 5 ? 52 : 4}% ${[38, 22, 84, 55, 12][i % 5]}%)`; g.fillRect(0, 0, 700, 700);
    for (let k = 0; k < 9; k++) { g.fillStyle = `hsl(${i * 47 + 30 * k} 60% ${25 + r() * 55}% / .8)`; g.beginPath(); g.arc(r() * 700, r() * 700, 30 + r() * 190, 0, 7); g.fill(); }
    g.fillStyle = '#fff'; g.font = '800 92px sans-serif'; g.fillText('R' + (i + 1), 40, 640);
    const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', .9));
    const cover = await L.coverFromBytes(new Uint8Array(await blob.arrayBuffer()), 'image/jpeg');
    const al = 'Rua ' + String(i + 1).padStart(2, '0'), by = 'Banda ' + 'ABCDEFG'[i % 7];
    for (let k = 1; k <= 8; k++) { const id = `r${i}x${k}`; const t = { id, src: 'blob', path: `Música/${by}/${al}/${k}.wav`, name: `${k}.wav`, title: `Número ${k}`, artists: [by], albumArtist: by, album: al, year: 1971 + i, track: k, trackTotal: 8, disc: 1, discTotal: 1, genre: 'Rock', codec: 'WAV', duration: 180 + k, size: 9e5 + i * 100 + k, mtime: now, added: now - 1e7 - i * 1e5, plays: 0, lastPlayed: 0, liked: 0, likedAt: 0, lyr: 0, cover }; L.tracks.set(id, t); tracks.push(t); }
  }
  await V.store.putMany('tracks', tracks);
  const versos = ['A luz da sala ficou acesa', 'e a rua inteira foi dormir', 'Eu conto os passos da escada', 'até você voltar aqui', 'Um rádio toca lá embaixo, baixinho, a noite toda', 'a mesma música de abril', 'Tem chuva fina na vidraça', 'e um barco de papel no rio', 'Amanhã', 'a gente aprende a partir'];
  const lrc = (gap) => Array.from({ length: 40 }, (_, i) => { const s = 1 + i * gap; return `[${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(2).padStart(5, '0')}]${versos[i % 10]}`; }).join('\n');
  L.changed(); await new Promise((r) => setTimeout(r, 300));
  for (const t of [...L.tracks.values()].filter((t) => t.album === 'Pequenas Órbitas')) await L.setLyrics(t.id, 'mine', lrc(2));
  L.changed(); await new Promise((r) => setTimeout(r, 300));
});

const SENSOR = ['.fx', '#app', '.fx-art > .fx-cd', '.cd-light', '.cd-glass', '.cd-display', '.fx-type', '#fx-title', '#fx-sub', '#fx-by', '#fx-play', '#fx-prev', '#fx-next', '#fx-queue', '#fx-like', '.fx-grid-slab > .fx-slab', '#fx-seek', '.fx-times', '#fx-lyr', '#fx-none', '#fx-all', '#fx-cards', '#fx-verso', '#cd-body', '[data-offset="0"]', '[data-offset="1"]', '[data-offset="-1"]', '#cd-caption', '.cd-leaf', '.cd-left', '.cd-flap', '.cd-scene', '.cd-scene > .cd-face', '.cd-lid', '.cd-double', '.cd-tray', '.cd-ghost', '.fx-flying', '.cd-spread', '#cd-rail', '#cd-only', '.scrim', '.dlg', '.menu', '.toast', '.fx-top'];
const sense = () => js((list) => {
  const out = {};
  for (const s of list) {
    const el = document.querySelector(s.replace('.fx-grid-slab > ', '#fx > '));
    if (!el) continue;
    const r = el.getBoundingClientRect();
    let o = 1, seen = !!r.width; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = getComputedStyle(e); o *= +c.opacity; if (c.visibility === 'hidden' && e === el) seen = false; }
    if (seen) out[s] = [r.left, r.top, r.width, r.height, o].map((x) => Math.round(x * 100) / 100);
  }
  const paint = (s) => document.querySelector(s)?.textContent.trim().slice(0, 60);
  return { at: out, title: paint('#fx-title'), what: paint('#cd-what') + '|' + paint('#cd-mode') + '|' + (document.querySelector('#cd-dial')?.dataset.value || ''), cap: paint('#cd-caption h2'), anims: __clock.anims.size, spin: +(document.querySelector('.cd-rotor')?.getAnimations().length || 0) };
}, SENSOR);

const notes = [];
let filming = false, frame = async () => {};
async function film(scene, ms, act, { antes, depois = 700 } = {}) {
  if (only && !only.split(',').includes(scene)) return;
  await js(() => { V.fluxo.stir?.(); });
  if (antes) await antes();
  const dir = `/tmp/quadros/${scene}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  await js(() => __clock.start());
  const n = Math.round(ms * 60 / 1000), data = []; let i = 0;
  frame = async (k = 1) => { while (k--) { await js(() => __clock.step(1000 / 60)); data.push(await sense()); await p.screenshot({ path: `${dir}/${String(i++).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 88 }); } };
  filming = true;
  await frame(6);
  let err = '';
  try { await act(); } catch (e) { err = e.message; console.log('ERRO na cena', scene, e.message); }
  while (i < n) await frame();
  filming = false;
  const over = await js(() => document.querySelectorAll('.cd-ghost, .cd-scene, .cd-flap, .cd-double, .cd-tray, .fx-flying').length);
  await js(() => __clock.stop());
  const base = `${outDir}/${name}-${size}${tema === 'light' ? '-claro' : ''}${reduz ? '-reduz' : ''}-${group}-${scene}`;
  fs.writeFileSync(`${dir}/dados.json`, JSON.stringify({ scene, err, over, data }));
  spawnSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '60', '-i', `${dir}/%04d.jpg`, '-c:v', 'libx264', '-crf', '21', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-movflags', '+faststart', base + '.mp4'], { stdio: 'inherit' });
  const r = spawnSync('python3', [path.join(HERE, 'folha.py'), dir, base, String(view.viewport.width)], { encoding: 'utf8' });
  console.log(`CENA ${size} ${group} ${scene} quadros ${i} sobras ${over}${err ? ' ERRO ' + err : ''}\n${r.stdout}${r.stderr}`);
  notes.push(scene);
  await sleep(depois);
}

const click = (sel) => js(([s, touch]) => { V.fluxo.stir(); V.fluxo.stir(); const el = typeof s === 'string' ? document.querySelector(s) : null; if (!el) throw Error('não há ' + s); el.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: touch ? 'touch' : 'mouse' })); }, [sel, touch]);
const key = (k, o = {}) => js(([k, o]) => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...o })), [k, o]);
const send = (type, x, y, sel) => js(([sel, type, x, y, touch]) => {
  const at = document.elementFromPoint(x, y) || document.querySelector(sel);
  const e = new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, isPrimary: true, button: 0, buttons: 1, pointerType: touch ? 'touch' : 'mouse' });
  Object.defineProperty(e, 'timeStamp', { value: performance.now() });
  const old = Element.prototype.setPointerCapture; Element.prototype.setPointerCapture = () => {};
  (type === 'pointerdown' ? at : document.querySelector(sel)).dispatchEvent(e); Element.prototype.setPointerCapture = old;
}, [sel, type, x, y, touch]);
// Um dedo que anda de x0 a x1 em n quadros. soft: como uma mão, que parte e chega devagar.
async function finger(sel, x0, x1, y, n, { soft = true, up = true, down = true } = {}) {
  if (down) await send('pointerdown', x0, y, sel);
  for (let k = 1; k <= n; k++) { const t = k / n, e = soft ? t * t * (3 - 2 * t) : t; await send('pointermove', x0 + (x1 - x0) * e, y, sel); await frame(); }
  if (up) await send('pointerup', x1, y, sel);
}
const idOf = (t) => js((t) => [...V.lib.albums.values()].find((a) => a.title === t).id, t);
const shelf = async (t, page) => { if (await js(() => V.ui.settings.visual) !== 'encarte') { await click('#fx-books'); await sleep(900); } while (await js(() => V.fluxo.back())) await sleep(500); await js((id) => V.fluxo.encarte.pick('album:' + id, false), await idOf(t)); await sleep(1100); if (page) { await click('[data-book=open]'); await sleep(900); } };
const play = async (t, index = 0) => { await js(([id, index]) => V.ui.playCtx('album:' + id, { index }), [await idOf(t), index]); await sleep(900); };
const deck = async (t, index = 0) => { await play(t, index); if (await js(() => V.ui.settings.visual) !== 'tocando') await click('#fx-visual'); await sleep(2200); };
const mixed = async (k = 0) => { await js((k) => { const ids = ['Pequenas Órbitas', 'A Cidade Vista de Cima', 'Doze Janelas', 'Domingo sem Fim', 'Quase Verão'].map((t) => [...V.lib.albums.values()].find((a) => a.title === t).tracks[0]); return V.player.playContext(ids, k, { type: 'search', id: 'x', name: 'Mistura' }); }, k); if (await js(() => V.ui.settings.visual) !== 'tocando') await click('#fx-visual'); await sleep(2600); };
const LOAD = '.cd-actions [data-book=load]', W = view.viewport.width, H = view.viewport.height;
const mid = (sel) => js((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2, r.width, r.height]; }, sel);
await js(() => { V.ui.settings.visual = 'encarte'; V.fluxo.show(true, { instant: true }); }); await sleep(1300);

const at = {
  tocando: () => deck('Pequenas Órbitas'),
  fila: async () => { await deck('Pequenas Órbitas'); await js(() => V.fluxo.ahead()); await sleep(900); },
  letra: async () => { await deck('Pequenas Órbitas'); await click('#fx-lyr'); await sleep(900); },
  estante: async () => { await play('Pequenas Órbitas'); await shelf('Doze Janelas'); },
  filaCol: async () => { await at.estante(); await js(() => V.fluxo.ahead()); await sleep(900); },
  letraCol: async () => { await at.estante(); await js(() => V.fluxo.setWhole(true)); await sleep(900); },
  faixas: async () => { await play('Pequenas Órbitas'); await shelf('Doze Janelas', true); },
  letras: async () => { await at.faixas(); await click('#cd-pages [data-book=lyrics]'); await sleep(900); },
};
async function cruzar(places) {
  const ways = {
    'aba-colecao': ['#fx-books'], 'aba-tocando': ['#fx-visual'], artista: ['#fx-sub [data-go=artista]'], album: ['#fx-sub [data-go=album]'],
    procura: ['#fx-search', async () => { await js(() => [...document.querySelectorAll('.cd-find .fx-card')].find((b) => /Rua 09/.test(b.textContent)).click()); }, async () => { await click('#fx-search'); await sleep(800); }],
  };
  await at.estante();
  if (places.includes('estante')) {
    await film('artista-que-toca', 1100, () => js(() => V.fluxo.goTo({ v: 'artista', id: [...V.lib.artists.values()].find((a) => a.name === 'Banda C').id })), { antes: async () => { await play('Rua 10'); await shelf('Rua 10'); } });
    await film('todos-do-artista', 1100, () => click('#cd-only'));
    await film('ordem-longe', 1500, async () => { await click('#cd-sort'); await frame(20); await js(() => [...document.querySelectorAll('.menu [role^=menuitem]')].find((b) => /Ano mais novo/.test(b.textContent)).click()); }, { antes: () => shelf('Rua 20') });
    await js(() => { V.ui.setSort('cdAlbums', 'title'); });
  }
  for (const from of places) for (const [way, [see, go, prepara]] of Object.entries(ways)) {
    await at[from]();
    const shown = await js((s) => { const e = document.querySelector(s), r = e?.getBoundingClientRect(); return !!r?.width && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !!document.elementFromPoint(r.left + Math.min(r.width / 2, 20), r.top + r.height / 2)?.closest(s); }, see);
    if (!shown) { console.log('SEM CAMINHO', from, way); continue; }
    if (prepara) await prepara();
    await film(`${from}-${way}`, 1100, go || (() => click(see)));
  }
}

const groups = {
  async ouvir() {
    await shelf('Pequenas Órbitas');
    await film('primeiro-ouvir', 4300, () => click(LOAD));
    if (only && !only.includes('primeiro-ouvir')) await deck('Pequenas Órbitas');
    await film('colecao', 1300, () => click('#fx-books'), { antes: () => deck('Pequenas Órbitas') });
    await film('tocando', 1300, () => click('#fx-visual'), { antes: () => shelf('Pequenas Órbitas') });
    await film('vai-e-volta', 2000, async () => { await click('#fx-books'); await frame(12); await click('#fx-visual'); await frame(14); await click('#fx-books'); });
    await film('ouvir-outro', 4300, () => click(LOAD), { antes: () => shelf('Doze Janelas') });
    await film('ouvir-pular', 2300, async () => { await click(LOAD); await frame(36); await click('#fx-deck'); }, { antes: () => shelf('Domingo sem Fim') });
    await film('ouvir-pular-tampa', 2600, async () => { await click(LOAD); await frame(66); await click('#fx-deck'); }, { antes: () => shelf('Quase Verão') });
    await film('ouvir-voltar', 2200, async () => { await click(LOAD); await frame(27); await click('#fx-books'); }, { antes: () => shelf('A Cidade Vista de Cima') });
    await film('ouvir-mesmo', 1400, () => click(LOAD), { antes: async () => { await play('Quase Verão'); await shelf('Quase Verão'); } });
    await film('ouvir-e-proxima', 3200, async () => { await click(LOAD); await frame(80); await click('#fx-next'); }, { antes: () => shelf('Pequenas Órbitas') });
    await film('ouvir-pausado', 4000, () => click(LOAD), { antes: async () => { await shelf('Doze Janelas'); await js(() => V.player.pause()); await sleep(900); } });
  },
  async estante() {
    const y = (await mid('#cd-stack'))[1], a = W * .72, b = W * .3, B = '#cd-body';
    const go = (t) => ({ antes: () => shelf(t) });
    await film('dedo', 1900, () => finger(B, a, b, y, 30), go('Domingo sem Fim'));
    await film('meia-volta', 1900, async () => { await finger(B, a, a - W * .24, y, 24, { up: false }); await finger(B, a - W * .24, a - 14, y, 26, { down: false }); }, go('Domingo sem Fim'));
    await film('solta-antes', 1700, () => finger(B, a, a - 50, y, 22), go('Domingo sem Fim'));
    await film('peteleco', 2000, () => finger(B, W * .82, W * .2, y, 7, { soft: false }), go('Domingo sem Fim'));
    await film('vizinha', 1300, () => click('[data-offset="1"]'), go('Doze Janelas'));
    await film('tres-teclas', 1700, async () => { for (let k = 0; k < 3; k++) { await key('ArrowRight'); await frame(6); } }, go('Domingo sem Fim'));
    await film('ponta', 1700, () => finger(B, W * .25, W * .85, y, 30), go('A Cidade Vista de Cima'));
    await film('pegar-no-meio', 2400, async () => { await finger(B, W * .82, W * .2, y, 7, { soft: false }); await frame(9); await finger(B, W * .5, W * .56, y, 16); }, go('Domingo sem Fim'));
    await film('trilho', 2600, async () => { for (let k = 4; k <= 22; k++) { await js((k) => { const r = document.querySelector('#cd-rail input'); r.value = k; r.dispatchEvent(new Event('input', { bubbles: true })); }, k); await frame(3); } }, go('Quase Verão'));
    await film('ordem', 1700, async () => { await click('#cd-sort'); await frame(20); await js(() => [...document.querySelectorAll('.menu [role^=menuitem]')].find((b) => /Ano mais novo/.test(b.textContent)).click()); }, go('Doze Janelas'));
    await js(() => { V.ui.setSort('cdAlbums', 'title'); }); await sleep(300);
    await film('artista', 1400, async () => { await js(() => V.fluxo.goTo({ v: 'artista', id: [...V.lib.artists.values()].find((a) => a.name === 'Banda C').id })); }, go('Doze Janelas'));
    await film('todos', 1400, () => click('#cd-only'));
    await film('procurar', 1000, () => click('#fx-search'), go('Doze Janelas'));
    await film('procurar-escolhe', 1400, () => js(() => [...document.querySelectorAll('.cd-find .fx-card')].find((b) => /Rua 09/.test(b.textContent)).click()));
    await film('procurar-fecha', 900, () => js(() => document.querySelector('.cd-find .cd-dismiss').click()), { antes: async () => { await click('#fx-search'); await sleep(700); } });
    await film('longe', 2600, () => js(() => { const r = document.querySelector('#cd-rail input'); r.value = 29; r.dispatchEvent(new Event('input', { bubbles: true })); }), go('A Cidade Vista de Cima'));
  },
  async encarte() {
    await shelf('Pequenas Órbitas'); await play('Pequenas Órbitas');
    await film('abrir', 1200, () => click('[data-book=open]'));
    await film('letras', 1200, () => click('#cd-pages [data-book=lyrics]'));
    await film('outra-letra', 1100, () => click('[data-book=later]'));
    await film('faixas', 1200, () => click('#cd-pages [data-book=tracks]'));
    await film('fechar', 1200, () => click('#fx-back'));
    await film('abre-e-fecha', 1700, async () => { await click('[data-book=open]'); await frame(13); await click('#fx-back'); await frame(14); await click('[data-book=open]'); });
    const y = (await mid('#cd-body'))[1];
    await film('puxar-pagina', 1500, () => finger('#cd-body', W * .75, W * .3, y, 22));
    await film('puxar-e-largar', 1500, () => finger('#cd-body', W * .6, W * .48, y, 22));
    await film('fechar-da-letra', 1200, () => click('#fx-back'));
    await film('link-do-album', 1300, () => click('#fx-sub [data-go=album]'), { antes: async () => { await deck('Pequenas Órbitas'); } });
    await film('link-volta', 1300, () => click('#fx-back'));
    await film('ouvir-no-encarte', 1500, () => click('[data-book=listen]'), { antes: () => shelf('Doze Janelas', true) });
    await film('tocar-faixa', 1300, () => click('.cd-row[data-pos="3"]'));
  },
  async tocando() {
    await deck('Domingo sem Fim');
    await film('pausa', 1600, () => click('#fx-play'));
    await film('tocar', 1700, () => click('#fx-play'));
    await film('pausa-e-toca', 2000, async () => { await click('#fx-play'); await frame(14); await click('#fx-play'); });
    await film('proxima', 1600, () => click('#fx-next'));
    await film('tres-proximas', 2000, async () => { for (let k = 0; k < 3; k++) { await click('#fx-next'); await frame(9); } });
    const [x, y, w] = await mid('#fx-deck'), D = '#fx-deck';
    await film('puxar-mesmo', 1600, () => finger(D, x + w * .25, x - w * .25, y, 22));
    await film('puxar-e-largar', 1500, () => finger(D, x + w * .1, x - w * .08, y, 20));
    await film('visor', 700, () => click('#fx-visor'));
    await film('visor-volta', 700, () => click('#fx-visor'));
    const s = await mid('#fx-seek');
    await film('barra', 1600, () => finger('#fx-seek', s[0] - s[2] * .2, s[0] + s[2] * .3, s[1], 40));
    await film('descanso', 1500, async () => { await js(() => { const d = document.querySelector('#fx-deck'), r = d.getBoundingClientRect(); for (const t of ['pointerdown', 'pointerup']) d.dispatchEvent(new PointerEvent(t, { bubbles: true, clientX: r.left + 80, clientY: r.top + 80, pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch' })); }); });
    await film('acordar', 900, () => js(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }))));
    await deck('Pequenas Órbitas');
    await film('versos', 5200, () => {});
    await film('proxima-com-letra', 1700, () => click('#fx-next'));
    await deck('Pequenas Órbitas', 6);
    await film('fim', 3200, () => click('#fx-next'));
    await film('de-novo', 2000, () => click('#fx-none'));
  },
  async troca() {
    await mixed();
    await film('proxima', 2200, () => click('#fx-next'));
    await film('anterior', 2200, () => click('#fx-prev'));
    await film('tres-seguidas', 3000, async () => { for (let k = 0; k < 3; k++) { await click('#fx-next'); await frame(11); } }, { antes: () => mixed() });
    await film('vai-e-volta', 2600, async () => { await click('#fx-next'); await frame(20); await click('#fx-prev'); }, { antes: () => mixed(1) });
    const [x, y, w] = await mid('#fx-deck'), D = '#fx-deck';
    await film('puxar', 2200, () => finger(D, x + w * .22, x - w * .3, y, 24), { antes: () => mixed() });
    await film('puxar-para-tras', 2200, () => finger(D, x - w * .22, x + w * .3, y, 24));
    await film('puxar-e-largar', 1800, async () => { await finger(D, x + w * .2, x - w * .15, y, 20, { up: false }); await finger(D, x - w * .15, x + w * .17, y, 16, { down: false }); });
    await film('peteleco', 2000, () => finger(D, x + w * .2, x - w * .14, y, 5, { soft: false }));
    await film('pegar-no-meio', 2800, async () => { await click('#fx-next'); await frame(18); await finger(D, x + w * .22, x - w * .3, y, 18); }, { antes: () => mixed() });
    await film('troca-e-colecao', 2000, async () => { await click('#fx-next'); await frame(16); await click('#fx-books'); }, { antes: () => mixed() });
    await film('mini-outro-cd', 1700, () => click('#fx-next'), { antes: () => mixed(1).then(() => click('#fx-books')).then(() => sleep(1300)) });
    await film('pausado-proxima', 2200, () => click('#fx-next'), { antes: async () => { await mixed(0); await click('#fx-play'); await sleep(900); } });
  },
  async telas() {
    await deck('Pequenas Órbitas');
    await film('seguir-abre', 1100, () => click('#fx-queue'));
    await film('seguir-fecha', 1100, () => click('#fx-back'));
    await film('seguir-rapido', 1700, async () => { await click('#fx-queue'); await frame(12); await click('#fx-back'); await frame(12); await click('#fx-queue'); });
    await click('#fx-back'); await sleep(700);
    await film('letra-abre', 1200, () => click('#fx-lyr'));
    await film('letra-anda', 4600, () => {});
    await film('letra-fecha', 1200, () => click('#fx-back'));
    await film('letra-rapido', 1800, async () => { await click('#fx-lyr'); await frame(13); await click('#fx-back'); await frame(13); await click('#fx-lyr'); });
    await click('#fx-back'); await sleep(700);
    await film('seguir-da-letra', 1200, () => js(() => V.fluxo.ahead()), { antes: async () => { await click('#fx-lyr'); await sleep(800); } });
    await click('#fx-back'); await sleep(700);
    await shelf('Pequenas Órbitas');
    await film('seguir-da-colecao', 1100, () => js(() => V.fluxo.ahead()));
    await film('seguir-para-colecao', 1100, () => click('#fx-back'));
    await film('letra-da-colecao', 1200, () => click('#fx-verso'));
    await film('letra-para-colecao', 1200, () => click('#fx-back'));
    await film('seguir-para-tocando', 1300, () => js(() => document.querySelector('#fx-stage').click()), { antes: async () => { await js(() => V.fluxo.ahead()); await sleep(800); } });
    await film('mini-proxima', 1500, () => click('#fx-next'), { antes: () => shelf('Doze Janelas') });
    await film('mini-pausa', 1400, () => click('#fx-play'));
    await film('mini-toca', 1400, () => click('#fx-play'));
    await film('menu', 800, () => click('#fx-menu'));
    await film('menu-fecha', 600, () => key('Escape'));
    await film('personalizar', 900, () => js(() => void V.rotulo.edit(V.fluxo.encarte.selected())));
    await film('personalizar-fecha', 800, () => key('Escape'));
  },
  // De cada tela, cada caminho até a Coleção (e de volta): abas, nome do artista, nome do álbum, Procurar.
  async cruzar() { await cruzar(['tocando', 'fila', 'letra']); },
  async cruzar2() { await cruzar(['filaCol', 'letraCol', 'estante', 'faixas', 'letras']); },
  async modo() {
    await play('Pequenas Órbitas'); await shelf('Pequenas Órbitas');
    await film('sair-da-colecao', 1100, () => js(() => V.fluxo.setLayout('classica')));
    await film('entrar-na-colecao', 1200, () => js(() => V.fluxo.setLayout('fluxo')));
    await deck('Pequenas Órbitas');
    await film('sair-de-tocando', 1100, () => js(() => V.fluxo.setLayout('classica')));
    await film('entrar-em-tocando', 1200, () => js(() => V.fluxo.setLayout('fluxo')));
    await film('navegar', 1100, () => js(() => V.ui.go('biblioteca', { page: true })));
    await film('navegar-volta', 1100, () => js(() => V.ui.closeCdPage()));
    await film('entra-e-sai', 1400, async () => { await js(() => V.fluxo.setLayout('classica')); await frame(14); await js(() => V.fluxo.setLayout('fluxo')); await frame(14); await js(() => V.fluxo.setLayout('classica')); });
  },
};
await groups[group]();
console.log('FEITO', size, group, notes.length);
await end(); process.exit(0);
