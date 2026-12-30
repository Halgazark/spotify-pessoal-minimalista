// Um comando anda uma música só (2.8): cada jeito de avançar e de voltar, um de cada vez e vários seguidos, com a música aberta, ainda
// abrindo, esperando o CD ser lido e no instante em que a de antes acaba. Três toques andam três; uma tecla segurada, uma.
//
//   node tests/avancar.mjs                  tudo (dois minutos)
//   node tests/avancar.mjs computador       ou celular, ou ouvir (pôr um CD começa da primeira música)
import { start, ok, PC, PHONE } from './navegador.mjs';
// O arquivo que não abre é de propósito.
const t = await start({ expected: /ERR_FILE_NOT_FOUND/ });

// Doze músicas de 6 segundos que abrem na hora, em quatro CDs de três. moves: as músicas que entraram desde o último zero().
const songs = async () => {
  const wav = (hz) => {
    const [rate, len] = [8000, 48000];
    const d = new DataView(new ArrayBuffer(44 + len * 2));
    const w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); d.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, len * 2, true);
    for (let i = 0; i < len; i++) d.setInt16(44 + i * 2, Math.sin((i / rate) * hz * 6.2832) * 6000, true);
    return d.buffer;
  };
  const dt = new DataTransfer();
  const two = (n) => String(n).padStart(2, '0');
  for (let i = 1; i <= 12; i++) dt.items.add(new File([wav(200 + i * 30)], `${two(i)} Tom ${two(i)}.wav`, { type: 'audio/wav' }));
  await V.lib.importEntries(V.lib.fromFileList(dt.files));
  const [P, L] = [V.player, V.lib];
  window.ids = [...L.tracks.values()].filter((t) => t.src !== 'demo').sort((a, b) => (a.title < b.title ? -1 : 1)).map((t) => t.id);
  window.at = () => ids.indexOf(P.current) + 1;
  window.moves = [];
  V.on('track', () => moves.push(at()));
  window.zero = async (n, { slow = 0, shuffle = false } = {}) => {
    window.lag = slow;
    P.setShuffle(false);
    P.clearQueue();
    P.playContext(ids, n - 1, { type: 'songs', id: 'songs', name: 'Músicas' });
    if (shuffle) P.setShuffle(true);
    for (let i = 0; i < 200 && !(P.isPlaying() && P.time() > 0.05); i++) await V.u.sleep(20);
    moves.length = 0;
  };
  // Um arquivo que demora a abrir, como num celular ocupado.
  const real = L.getFile;
  window.lag = 0;
  L.getFile = async (...x) => (lag && (await V.u.sleep(lag)), real(...x));
  document.querySelectorAll('.toast').forEach((x) => x.remove());
};
const media = () => {
  // Os botões da tela bloqueada, do fone e do teclado chegam por aqui.
  window.keys = {};
  const ms = navigator.mediaSession;
  const real = ms.setActionHandler.bind(ms);
  ms.setActionHandler = (k, fn) => (real(k, fn), (keys[k] = fn));
};

async function group(label, opts, ways) {
  const g = await t.open(label, opts, (c) => c.addInitScript(media));
  const { js, p } = g;
  const wait = (ms) => p.waitForTimeout(ms);
  const got = () => js(() => ({ moves: [...moves], at: at(), on: V.player.isOn() }));
  const zero = (n, o) => js(([n, o]) => zero(n, o), [n, o]);
  const eq = (r, want, what) => ok(JSON.stringify(r.moves) === JSON.stringify(want) && r.on, `${what}: passou por ${JSON.stringify(r.moves)} (devia ser ${JSON.stringify(want)})${r.on ? '' : ', e parou'}`);
  await js(songs);
  for (const [name, { show, next, prev }] of Object.entries(ways(g))) {
    await g.step(`${name}: um comando, uma música`, async () => {
      await js(show);
      await wait(700);
      const bad = [];
      const see = async (what, from, o, want, act) => {
        await zero(from, o);
        await act();
        await wait(500 + (o?.slow || 0));
        try {
          eq(await got(), want, what);
        } catch (e) {
          bad.push(e.message);
        }
      };
      await see('um', 2, {}, [3], next);
      await see('um, com a música demorando a abrir', 2, { slow: 500 }, [3], next);
      await see('três seguidos', 2, {}, [3, 4, 5], async () => { for (let i = 0; i < 3; i++) await next(); });
      await see('três seguidos, com as músicas demorando a abrir', 5, { slow: 400 }, [6, 7, 8], async () => { for (let i = 0; i < 3; i++) await next(); });
      if (prev) {
        await see('voltar um', 6, {}, [5], prev);
        await see('voltar três', 9, {}, [8, 7, 6], async () => { for (let i = 0; i < 3; i++) await prev(); });
        await see('ir e voltar', 6, { slow: 300 }, [7, 6], async () => { await next(); await prev(); });
      }
      ok(!bad.length, bad.join(' | '));
    });
  }
  return { g, js, p, wait, zero, got, eq };
}

async function computador() {
  const click = (g, s) => () => g.p.click(s);
  const press = (g, k) => () => g.p.keyboard.press(k);
  const key = (g, k) => () => g.js((k) => keys[k]({ action: k }), k);
  const { g, js, p, wait, zero, got, eq } = await group('computador', PC, (g) => ({
    'os botões da barra': { show: () => { V.fluxo.show(false, { instant: true }); V.ui.go('inicio'); }, next: click(g, '#b-next'), prev: click(g, '#b-prev') },
    'as setas do teclado': { show: () => {}, next: press(g, 'Shift+ArrowRight'), prev: press(g, 'Shift+ArrowLeft') },
    'os botões do teclado e do fone': { show: () => {}, next: async () => { await key(g, 'nexttrack')(); await g.p.waitForTimeout(130); }, prev: async () => { await key(g, 'previoustrack')(); await g.p.waitForTimeout(130); } },
    'os botões do Modo CD': { show: () => { V.ui.settings.visual = 'tocando'; V.fluxo.show(true, { instant: true }); V.fluxo.visual('tocando'); }, next: click(g, '#fx-next'), prev: click(g, '#fx-prev') },
    'arrastar o disco com o mouse': {
      show: () => {},
      next: async () => { const b = await g.p.locator('#fx-deck').boundingBox(); const [x, y] = [b.x + b.width * .8, b.y + b.height * .3]; await g.p.mouse.move(x, y); await g.p.mouse.down(); await g.p.mouse.move(x - b.width * .6, y, { steps: 6 }); await g.p.mouse.up(); },
      prev: async () => { const b = await g.p.locator('#fx-deck').boundingBox(); const [x, y] = [b.x + b.width * .2, b.y + b.height * .3]; await g.p.mouse.move(x, y); await g.p.mouse.down(); await g.p.mouse.move(x + b.width * .6, y, { steps: 6 }); await g.p.mouse.up(); },
    },
  }));
  // Uma tecla segurada repete sozinha, umas 30 vezes por segundo.
  const held = async (k, n = 12) => { for (let i = 0; i < n; i++) (await p.keyboard.down(k), await wait(30)); await p.keyboard.up(k); };
  await g.step('uma tecla segurada anda uma música: as setas, e Enter e espaço no botão', async () => {
    const bad = [];
    for (const [what, sel, act] of [
      ['Shift e seta', null, async () => { await p.keyboard.down('Shift'); await held('ArrowRight'); await p.keyboard.up('Shift'); }],
      ['Enter no botão', '#b-next', () => held('Enter')],
      ['espaço no botão', '#b-next', () => held('Space')],
      ['Enter no botão do Modo CD', '#fx-next', () => held('Enter')],
    ]) {
      await js((cd) => V.fluxo.show(cd, { instant: true }), !!sel?.includes('fx'));
      await wait(300);
      await zero(2);
      if (sel) await p.focus(sel), await p.keyboard.press('Shift'); // o foco chegou pelo teclado
      await act();
      await wait(400);
      await got().then((r) => eq(r, [3], what)).catch((e) => bad.push(e.message));
    }
    ok(!bad.length, bad.join(' | '));
  });
  await g.step('o fone que manda o mesmo comando duas vezes, ou repete enquanto se segura, anda uma', async () => {
    const bad = [];
    for (const [what, gaps] of [['duas vezes', [0, 12]], ['segurado', [0, 60, 60, 60, 60, 60]]]) {
      await zero(2);
      await js(async (gaps) => { for (const ms of gaps) (await V.u.sleep(ms), keys.nexttrack({ action: 'nexttrack' })); }, gaps);
      await wait(500);
      await got().then((r) => eq(r, [3], what)).catch((e) => bad.push(e.message));
    }
    ok(!bad.length, bad.join(' | '));
  });
  await g.step('avançar no instante em que a música acaba sozinha vale por ela: não pula a seguinte', async () => {
    const bad = [];
    for (const ms of [0, 60, 200]) {
      await zero(3);
      await js(async (ms) => {
        const P = V.player;
        const ended = new Promise((ok) => P.audio.addEventListener('ended', ok, { once: true }));
        P.seek(P.duration() - 0.4);
        await ended;
        await V.u.sleep(ms);
        document.querySelector('#b-next').click();
      }, ms);
      await wait(500);
      await got().then((r) => eq(r, [4], ms + ' ms depois do fim')).catch((e) => bad.push(e.message));
    }
    // Quem viu a seguinte entrar e não a quer, avança.
    await zero(3);
    await js(async () => {
      const P = V.player;
      P.seek(P.duration() - 0.4);
      await new Promise((ok) => P.audio.addEventListener('ended', ok, { once: true }));
      await V.u.sleep(900);
      document.querySelector('#b-next').click();
    });
    await wait(500);
    await got().then((r) => eq(r, [4, 5], '900 ms depois do fim')).catch((e) => bad.push(e.message));
    ok(!bad.length, bad.join(' | '));
  });
  await g.step('um arquivo que falha uma vez ao abrir ganha outra chance, em vez de ser pulado', async () => {
    const bad = [];
    for (const times of [1, 5]) {
      await zero(2);
      await js((times) => {
        const real = URL.createObjectURL;
        let n = 0;
        URL.createObjectURL = (x) => {
          if (!(x instanceof Blob) || !/audio/.test(x.type) || x.size < 90000) return real.call(URL, x);
          if (n++ >= times || at() !== 3) return (n > times && (URL.createObjectURL = real)), real.call(URL, x);
          const dead = real.call(URL, x);
          URL.revokeObjectURL(dead);
          return dead;
        };
        window.undo = () => (URL.createObjectURL = real);
      }, times);
      await p.keyboard.press('Shift+ArrowRight');
      await wait(1800);
      const want = times === 1 ? [3] : [3, 4]; // o que não abre mesmo fica para trás, com o aviso
      await got().then((r) => eq(r, want, `falhou ${times}x`)).catch((e) => bad.push(e.message));
      ok((await p.locator('.toast', { hasText: 'foi pulada' }).count()) === (times === 1 ? 0 : 1), 'o aviso de música pulada');
      await js(() => undo());
    }
    ok(!bad.length, bad.join(' | '));
  });
  await g.close();
}

async function celular() {
  const tap = (g, s) => () => g.p.tap(s);
  const swipe = (g, sel, dir, o) => async () => {
    const b = await g.p.locator(sel).boundingBox();
    const [from, far] = o.from ? [o.from[dir < 0 ? 0 : 1], 130] : [b.width * (dir < 0 ? .85 : .15), b.width * .6];
    await g.swipe(b.x + from, b.y + b.height * .35, b.x + from + dir * far, b.y + b.height * .35, o);
  };
  const [slow, fast] = [{ steps: 8, pace: 8 }, { steps: 3 }];
  const mini = { from: [150, 20] }; // da capa ao nome: os botões da barra têm os gestos deles
  const { g } = await group('celular', PHONE, (g) => ({
    'os botões do Modo CD': { show: () => { V.ui.settings.visual = 'tocando'; V.fluxo.show(true, { instant: true }); V.fluxo.visual('tocando'); }, next: tap(g, '#fx-next'), prev: tap(g, '#fx-prev') },
    'arrastar o disco': { show: () => {}, next: swipe(g, '#fx-deck', -1, slow), prev: swipe(g, '#fx-deck', 1, slow) },
    'um arrasto rápido no disco': { show: () => {}, next: swipe(g, '#fx-deck', -1, fast), prev: swipe(g, '#fx-deck', 1, fast) },
    'arrastar o mini player': { show: () => { V.fluxo.show(false, { instant: true }); V.ui.go('inicio'); }, next: swipe(g, '#bar', -1, { ...slow, ...mini }), prev: swipe(g, '#bar', 1, { ...slow, ...mini }) },
    'um arrasto rápido no mini player': { show: () => {}, next: swipe(g, '#bar', -1, { ...fast, ...mini }), prev: swipe(g, '#bar', 1, { ...fast, ...mini }) },
    'os botões de Tocando agora': { show: () => V.ui.openNp('cover'), next: tap(g, '#np [data-act="next"]'), prev: tap(g, '#np [data-act="prev"]') },
  }));
  await g.close();
}

// Pôr um CD para tocar: sempre pela primeira música, também com o aleatório ligado. E as músicas que este navegador não toca.
async function ouvir() {
  const g = await t.open('ouvir', PHONE, (c) => c.addInitScript(media));
  const { js, p } = g;
  await js(songs);
  await js(async () => {
    for (const [name, from] of [['Um', 0], ['Dois', 4], ['Três', 8]]) await V.lib.createPlaylist('Disco ' + name, ids.slice(from, from + 4));
    V.fluxo.show(true, { instant: true });
    window.shelf = (name) => { const pl = [...V.lib.playlists.values()].find((x) => x.name === 'Disco ' + name); V.fluxo.visual('encarte'); V.fluxo.encarte.pick('playlist:' + pl.id, false); };
    window.order = () => V.player.upcoming(Infinity).next.map((id) => ids.indexOf(id) + 1);
  });
  const put = async (name, wait = 3600) => {
    await js((name) => shelf(name), name);
    await p.waitForTimeout(900);
    ok((await p.textContent('.cd-name')).includes('Disco ' + name), 'a caixa na frente: ' + (await p.textContent('.cd-name')));
    await js(() => (moves.length = 0));
    await p.tap('#cd-caption [data-book="load"]');
    await p.waitForTimeout(wait);
  };
  const now = () => js(() => ({ at: at(), on: V.player.isPlaying(), moves: [...moves], order: order(), shuffle: V.player.shuffle, visor: document.querySelector('#fx-track-number').textContent }));
  await g.step('Ouvir põe o CD da primeira música, com o aleatório desligado e ligado; ligado, só as outras vêm sorteadas', async () => {
    await js(() => V.player.setShuffle(false));
    await put('Um');
    let s = await now();
    ok(s.at === 1 && s.on && s.moves.join() === '1' && s.order.join() === '2,3,4', 'desligado: ' + JSON.stringify(s));
    await js(() => V.player.setShuffle(true));
    const seen = new Set();
    for (const [name, first] of [['Dois', 5], ['Três', 9], ['Um', 1], ['Dois', 5], ['Três', 9]]) {
      await put(name);
      s = await now();
      ok(s.at === first && s.on && s.shuffle && s.moves.join() === String(first) && [...s.order].sort((a, b) => a - b).join() === [1, 2, 3].map((k) => first + k).join() && /01 \/ 04/.test(s.visor), name + ': ' + JSON.stringify(s));
      seen.add(s.order.map((x) => x - first).join());
    }
    ok(seen.size > 1, 'as outras não foram sorteadas: ' + [...seen]);
  });
  await g.step('“Tocar no aleatório” continua começando por qualquer uma', async () => {
    const first = new Set();
    for (let i = 0; i < 12; i++) first.add(await js(() => (V.player.playContext(ids, null, { type: 'songs', id: 'songs', name: 'Músicas' }, { shuffle: true }), at())));
    ok(first.size > 2, 'começou sempre por ' + [...first]);
  });
  await g.step('a música que este navegador não toca fica para trás com um aviso, e o encarte diz qual é', async () => {
    await js(() => {
      V.player.setShuffle(false);
      V.player.pause();
      for (const n of [5, 7]) V.lib.tracks.get(ids[n - 1]).codec = 'XYZ';
      const real = V.lib.playable;
      V.lib.playable = (t) => t.codec !== 'XYZ' && real(t);
    });
    await put('Dois');
    let s = await now();
    ok(s.at === 6 && s.on && s.moves.join() === '6', 'a primeira que toca: ' + JSON.stringify(s));
    await g.toast('“Tom 05” foi pulada: este navegador não toca esse formato');
    await p.tap('#fx-next');
    await p.waitForTimeout(500);
    s = await now();
    ok(s.at === 8 && s.on, 'por cima da outra: ' + JSON.stringify(s));
    await g.toast('2 músicas foram puladas: este navegador não toca esses formatos');
    await js(() => shelf('Dois'));
    await p.waitForTimeout(700);
    await p.tap('#cd-caption [data-book="open"]');
    await p.waitForSelector('.cd-row');
    const rows = await js(() => [...document.querySelectorAll('.cd-row')].map((r) => (r.matches('.off') ? r.querySelector('p').textContent : '')));
    ok(rows.join('|') === 'XYZ não toca aqui||XYZ não toca aqui|', 'o encarte: ' + rows.join('|'));
    await g.shot('encarte com faixas que não tocam');
  });
  await g.close();
}

const groups = { computador, celular, ouvir };
const want = process.argv.slice(2).filter((x) => groups[x]);
for (const k of want.length ? want : Object.keys(groups)) await groups[k]();
await t.done();
