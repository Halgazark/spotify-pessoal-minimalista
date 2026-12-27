// Teste do timer para parar de tocar, no Chromium: o menu, o que fica à vista, o som sumindo no fim, e parar no fim da música.
//
// Uso (precisa do Playwright, como o e2e):
//   node tests/timer.mjs
//
// As músicas são as de exemplo. O timer da tela conta minutos; o teste pede frações deles (P.sleepIn(0.1) são 6 segundos).

import { start, ok, PC, PHONE } from './navegador.mjs';

const t = await start();
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)}, e não ${JSON.stringify(b)}`);
// O que o timer mostra em cada lugar: null quando está escondido.
// Na barra o botão é só o desenho, e o nome diz tudo; nos outros, o nome repete o que está escrito ("30 min").
const chips = (g) => g.js(() => Object.fromEntries(['b-nap', 'np-nap', 'fx-nap'].map((id) => { const el = document.getElementById(id); return [id, el.hidden ? null : el.getAttribute('aria-label')]; })));
const state = (g) => g.js(() => ({ on: V.player.isPlaying(), nap: !!V.player.nap, vol: Math.round(V.player.audio.volume * 1000) / 1000, chosen: V.player.volume, title: (V.lib.tracks.get(V.player.current) || {}).title }));
const quiet = (g) => g.until(() => !document.querySelector('#toasts .toast'), null, 'os avisos saírem', 15000);

async function computador() {
  const g = await t.open('computador', PC);
  const { p, js, step, until, toast } = g;
  await g.album('Janela Aberta', 0);
  await g.playing();

  await step('o ⋯ da música que toca tem “Parar de tocar…”, e o timer fica à vista na barra, em “Tocando agora” e no Modo CD', async () => {
    eq(await chips(g), { 'b-nap': null, 'np-nap': null, 'fx-nap': null }, 'sem timer, nada aparece');
    await p.click('.bar-title', { button: 'right' });
    await g.menu('Parar de tocar…');
    eq(await js(() => [...document.querySelectorAll('.menu button')].map((b) => b.textContent)), ['Voltar', 'Em 15 minutos', 'Em 30 minutos', 'Em 45 minutos', 'Em 1 hora', 'No fim desta música'], 'as escolhas');
    await g.menu('Em 30 minutos');
    await toast('Vai parar de tocar em 30 minutos.');
    const say = 'Vai parar de tocar em 30 min';
    eq(await chips(g), { 'b-nap': say + 'utos', 'np-nap': say, 'fx-nap': say }, 'com o timer');
    ok(await p.isVisible('#b-nap'), 'a lua devia estar na barra');
    await js(() => (V.player.nap.at -= 60000 * 18.5, V.emit('nap'))); // passaram 18 minutos e meio
    eq((await chips(g))['np-nap'], 'Vai parar de tocar em 12 min', 'a conta');
    await p.click('.bar-title');
    await p.waitForSelector('#np:not([hidden])');
    ok((await p.isVisible('#np-nap')) && (await p.textContent('#np-nap')) === '12 min', 'a etiqueta de “Tocando agora”');
    await p.click('#np [data-act="np-menu"]');
    await g.menu('Vai parar em 12 min');
    await p.keyboard.press('Escape');
    await js(() => (V.ui.closeNp ? V.ui.closeNp() : document.querySelector('[data-act="close-np"]').click(), V.fluxo.show(true, { instant: true })));
    await p.waitForTimeout(400);
    for (const where of ['encarte', 'tocando']) {
      await js((v) => V.fluxo.visual(v), where);
      await p.waitForTimeout(400);
      eq([await p.isVisible('#fx-nap'), await p.textContent('#fx-nap')], [true, '12 min'], `no alto do Modo CD (${where})`);
    }
  });

  await step('“Não parar mais” desliga, e o foco passa para um botão ao lado', async () => {
    await p.focus('#fx-nap');
    await p.keyboard.press('Enter');
    await g.menu('Não parar mais');
    await toast('Não vai mais parar de tocar.');
    eq([(await state(g)).nap, await chips(g)], [false, { 'b-nap': null, 'np-nap': null, 'fx-nap': null }], 'desligado');
    eq(await js(() => document.activeElement.id), 'fx-menu', 'o foco');
    await js(() => V.fluxo.show(false, { instant: true }));
  });

  await step('na hora marcada, o som vai sumindo e para; o volume escolhido não muda, e “Continuar” volta com ele', async () => {
    await js(() => V.player.setVolume(0.6));
    const full = (await state(g)).vol;
    await js(() => {
      window.__v = [];
      window.__t = setInterval(() => window.__v.push(V.player.audio.paused ? -1 : V.player.audio.volume), 100);
      V.player.sleepIn(0.1);
    });
    await until(() => !V.player.isPlaying(), null, 'parar', 9000);
    const v = await js(() => (clearInterval(window.__t), window.__v.filter((x) => x >= 0)));
    ok(v.length > 45 && v.every((x, i) => !i || x <= v[i - 1] + 1e-6), 'o som devia só diminuir: ' + v.map((x) => x.toFixed(2)).join(' '));
    ok(v.at(-1) < 0.01 && v.every((x, i) => !i || v[i - 1] - x < 0.03), 'aos poucos, até quase nada: ' + v.map((x) => x.toFixed(2)).join(' '));
    await toast('A música parou');
    await p.waitForTimeout(400);
    const s = await state(g);
    eq([s.on, s.nap, s.vol, s.chosen], [false, false, full, 0.6], 'parada, com o volume de sempre');
    await p.locator('#toasts .toast').getByRole('button', { name: 'Continuar' }).click();
    await g.playing();
    eq((await state(g)).vol, full, 'continuando');
  });

  await step('desistir enquanto o som some devolve o volume na hora', async () => {
    const full = (await state(g)).vol;
    await js(() => V.player.sleepIn(0.1));
    await p.waitForTimeout(1500);
    ok((await state(g)).vol < full * 0.6, 'o som devia estar mais baixo');
    await js(() => V.player.sleepIn(0));
    eq([(await state(g)).vol, (await state(g)).on], [full, true], 'o volume de volta');
    await p.waitForTimeout(5500);
    ok((await state(g)).on, 'a música não devia mais parar');
  });

  await step('com a janela escondida o navegador atrasa os relógios: a própria música avisa que chegou a hora', async () => {
    await js(() => {
      window.__st = window.setTimeout;
      window.setTimeout = (fn, ms, ...a) => window.__st(fn, Math.max(ms || 0, 60000), ...a);
      V.player.sleepIn(0.04);
    });
    try {
      await until(() => !V.player.isPlaying() && !V.player.nap, null, 'parar sem os relógios', 6000);
    } finally {
      await js(() => (window.setTimeout = window.__st));
      await js(() => (V.player.setVolume(1), V.player.sleepIn(0)));
    }
    await js(() => V.player.play());
    await g.playing();
    eq(await p.locator('#toasts [data-key="parou"]').count(), 0, 'tocando de novo, o aviso sai');
  });

  await step('pausada quando chega a hora: o timer só sai, sem aviso', async () => {
    await quiet(g);
    await js(() => (V.player.pause(), V.player.sleepIn(0.02)));
    await until(() => !V.player.nap, null, 'o timer sair', 5000);
    eq([(await state(g)).on, await p.locator('#toasts .toast').count()], [false, 0], 'nada muda');
    await js(() => V.player.play());
    await g.playing();
  });

  await step('“No fim desta música”: a seguinte fica na tela, pausada no começo; passar de música não desliga', async () => {
    await js(() => (V.player.setVolume(0.6), V.ui.playCtx('album:' + V.lib.albumOf.get(V.player.current), { index: 0 })));
    await g.playing();
    const list = await js(() => V.player.ctx.ids.map((id) => V.lib.tracks.get(id).title));
    await js(() => V.player.sleepIn('end'));
    eq((await chips(g))['b-nap'], 'Vai parar de tocar no fim da música', 'a etiqueta');
    await js(() => V.player.next());
    await g.playing(list[1]);
    ok((await state(g)).nap, 'a próxima, pedida à mão, toca, e o timer continua');
    await js(() => V.player.seek(V.player.duration() - 1));
    await until((x) => V.lib.tracks.get(V.player.current).title === x, list[2], 'passar para a terceira', 8000);
    await toast('A música acabou e a Trilha parou');
    await p.waitForTimeout(800);
    const s = await state(g);
    eq([s.on, s.title, s.nap, await js(() => V.player.isOn()), await js(() => V.player.time() < 0.3)], [false, list[2], false, false, true], 'a terceira, pronta e pausada');
    await js(() => V.player.play());
    await g.playing(list[2]);
  });

  await step('“No fim desta música” com “repetir uma” e na última da lista também para', async () => {
    await js(() => { while (V.player.repeat !== 'one') V.player.cycleRepeat(); V.player.sleepIn('end'); V.player.seek(V.player.duration() - 1); });
    const { title } = await state(g);
    await until(() => !V.player.nap, null, 'o fim da música', 8000);
    await p.waitForTimeout(500);
    eq([(await state(g)).on, (await state(g)).title], [false, title], 'repetindo uma');
    await js(() => {
      while (V.player.repeat !== 'off') V.player.cycleRepeat();
      V.ui.playCtx('album:' + V.lib.albumOf.get(V.player.current), { index: V.player.ctx.ids.length - 1 });
    });
    await g.playing();
    await js(() => (V.player.sleepIn('end'), V.player.seek(V.player.duration() - 1)));
    await until(() => !V.player.nap, null, 'o fim da lista', 8000);
    await p.waitForTimeout(500);
    eq([(await state(g)).on, (await chips(g))['b-nap']], [false, null], 'a última da lista');
  });
  await g.close();
}

async function celular(width, height) {
  const g = await t.open(`celular ${width}`, { ...t.devices[PHONE], viewport: { width, height } });
  const { p, js, step } = g;
  await g.album('Janela Aberta', 0);
  await g.playing();
  await step('o timer cabe em “Tocando agora” e no Fluxo, sem cobrir nada, e abre o menu dele', async () => {
    await js(() => (V.ui.openNp ? V.ui.openNp() : document.querySelector('[data-act="open-np"]').click()));
    await p.waitForTimeout(500);
    // Tudo o que aparece na linha dele: inteiro na tela e sem encostar um no outro.
    const free = (sel) => js((sel) => {
      const r = [...document.querySelectorAll(sel)].filter((x) => x.checkVisibility() && x.getClientRects().length).map((x) => ({ n: x.id || x.className || x.textContent, b: x.getBoundingClientRect() })).sort((a, b) => a.b.left - b.b.left);
      return r.filter((x, i) => x.b.left < 0 || x.b.right > innerWidth || (i && x.b.left < r[i - 1].b.right - 0.5)).map((x) => x.n);
    }, sel);
    for (const v of [12, 'end']) {
      await js((v) => V.player.sleepIn(v), v);
      ok(await p.isVisible('#np-nap'), 'a etiqueta em “Tocando agora”');
      eq(await free('.np-times > .t, .np-tags > *'), [], `“Tocando agora” (${v})`);
    }
    await p.locator('#np-nap').tap();
    await p.waitForSelector('.menu');
    ok(await js(() => [...document.querySelectorAll('.menu button')].some((b) => b.textContent === 'Não parar mais')), 'o menu do timer');
    await g.back();
    await js(() => V.fluxo.show(true, { instant: true }));
    await p.waitForTimeout(600);
    for (const v of [12, 'end']) {
      await js((v) => V.player.sleepIn(v), v);
      for (const [where, open] of [
        ['Coleção', () => V.fluxo.visual('encarte')],
        ['encarte', () => V.fluxo.encarte.pick('album:' + V.lib.albumOf.get(V.player.current))],
        ['“A seguir”', () => V.fluxo.ahead()],
        ['Tocando', () => (V.fluxo.rio.rise(false), V.fluxo.visual('tocando'))],
        ['letra inteira', () => V.fluxo.setWhole(true)],
      ]) {
        await js(open);
        await p.waitForTimeout(450);
        ok(await p.isVisible('#fx-nap'), `o timer à vista: ${where}`);
        eq(await free('.fx-top > :not(.fx-tabs, .fx-acts), .fx-tabs > *, .fx-acts > *'), [], `o alto do Modo CD: ${where} (${v})`);
      }
      await js(() => V.fluxo.setWhole(false));
    }
    // A etiqueta do timer é mais curta nas telas estreitas.
    if (width === 360) {
      for (const w of [380, 420, 440, 448, 480, 760]) {
        await p.setViewportSize({ width: w, height });
        eq(await free('.fx-top > :not(.fx-tabs, .fx-acts), .fx-tabs > *, .fx-acts > *'), [], `abas e timer em ${w} px`);
      }
    }
  });
  await g.close();
}

// O <audio> às vezes empaca no fim sem avisar que acabou (ended): quem passa de música é a vigia do player.js.
async function empacada() {
  const g = await t.open('empacada', PC, (ctx) => ctx.addInitScript(() => {
    const every = window.setInterval;
    window.setInterval = (f, ms, ...a) => every(f, ms === 5000 ? 400 : ms, ...a); // a vigia, mais depressa
  }));
  const { js, step, until } = g;
  await step('“No fim desta música” também vale quando o fim da música não é avisado pelo navegador', async () => {
    await g.album('Janela Aberta', 0);
    await g.playing();
    const list = await js(() => V.player.ctx.ids.map((id) => V.lib.tracks.get(id).title));
    await js(() => {
      window.__perdidos = 0;
      V.player.audio.addEventListener('ended', (e) => (window.__perdidos++, e.stopImmediatePropagation()), { capture: true });
      V.player.sleepIn('end');
      V.player.seek(V.player.duration() - 1);
    });
    await until((x) => V.lib.tracks.get(V.player.current).title === x, list[1], 'passar para a segunda', 12000);
    await g.toast('A música acabou e a Trilha parou');
    await g.p.waitForTimeout(700);
    const s = await state(g);
    eq([s.on, s.title, s.nap, await js(() => window.__perdidos > 0)], [false, list[1], false, true], 'a segunda, pronta e pausada');
  });
  await g.close();
}

await Promise.all([computador(), empacada()]);
await Promise.all([celular(360, 780), celular(320, 568)]);
await t.done();
