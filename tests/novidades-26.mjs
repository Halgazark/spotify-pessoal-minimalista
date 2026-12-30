// Voltar uma faixa, o visor e a tampa, gestos na Clássica e navegação dos Ajustes.
import { start, ok, PHONE, PC } from './navegador.mjs';

const t = await start();
const g = await t.open('celular', { ...t.devices[PHONE], deviceScaleFactor: 1, viewport: { width: 360, height: 780 } });
const { js, p, step, until } = g;
const pos = () => js(() => V.player.ctx.pos);
const tap = s => p.locator(s).tap();
const seek = async () => {
  await js(() => V.player.seek(12));
  await until(() => V.player.time() >= 11.9, null, 'ultrapassar os três segundos');
};
await step('Anterior na segunda faixa aos 12 s volta com um toque, mesmo em pausa', async () => {
  await g.album('Janela Aberta', 1);
  await g.playing('Café na Varanda');
  await js(() => { V.ui.settings.visual = 'tocando'; V.fluxo.show(true); });
  for (const paused of [false, true]) {
    if (paused) {
      await tap('#fx-next');
      await g.playing('Café na Varanda');
      await tap('#fx-play');
      await until(() => !V.player.isOn(), null, 'pausa');
    }
    await seek();
    await tap('#fx-prev');
    ok(await pos() === 0, 'ficou na segunda faixa');
    await g.playing('Manhã de Domingo');
  }
  await seek();
  await tap('#fx-prev');
  await until(() => V.player.ctx.pos === 0 && V.player.time() < 2, null, 'voltar ao início na primeira');
});
await step('os números acompanham a faixa, o tempo e a pausa, com e sem movimento', async () => {
  await tap('#fx-next');
  await g.playing('Café na Varanda');
  await seek();
  await tap('#fx-play');
  await until(() => document.querySelector('#fx-visor').dataset.mode === 'Pausa', null, 'indicar pausa');
  const digits = p.locator('#cd-digits');
  ok(await digits.getAttribute('data-value') === '02' && await digits.locator('svg').count() === 2 && await digits.locator('path.on').count() === 11 && await digits.locator('path').count() === 14, 'dois dígitos, com os segmentos apagados à vista');
  ok(await p.locator('#cd-matrix .off').textContent() === '1' && await p.locator('#cd-matrix .now').textContent() === '2', 'fileira das faixas');
  const dial = p.locator('#cd-dial');
  ok(await dial.evaluate(el => getComputedStyle(el).animationName) === 'cd-pausa', 'tempo parado sem piscar');
  await tap('#fx-visor');
  await until(() => document.querySelector('#cd-dial').dataset.value.startsWith('-'), null, 'tempo que falta');
  await p.emulateMedia({ reducedMotion: 'reduce' });
  ok(await dial.evaluate(el => getComputedStyle(el).animationName) !== 'cd-pausa', 'tempo piscando com movimento reduzido');
  await tap('#fx-visor');
  await p.emulateMedia({ reducedMotion: 'no-preference' });
  await tap('#fx-play');
  await g.playing();
  await g.shot('visor');
});
await step('a tampa fica parada e deixa o dedo arrastar o disco para a direita', async () => {
  const lid = p.locator('#fx-deck .cd-glass');
  ok(await lid.isVisible(), 'sem tampa');
  await p.waitForTimeout(600);
  const read = () => lid.evaluate(el => [getComputedStyle(el).transform, getComputedStyle(el.parentElement.querySelector('.cd-rotor')).transform]);
  const a = await read();
  await p.waitForTimeout(220);
  const b = await read();
  ok(a[0] === b[0] && a[1] !== b[1], 'disco parado ou reflexo girando');
  await seek();
  const {x,y,width:w,height:h} = await p.locator('#fx-deck').boundingBox();
  await g.swipe(x + .25*w, y + .4*h, x + .75*w, y + .4*h);
  ok(await pos() === 0, 'gesto não voltou');
  await g.playing();
});
await step('mini player troca nos dois sentidos, ignora um arrasto curto e mantém o + em Tocando agora', async () => {
  await g.album('Janela Aberta', 0);
  await g.playing('Manhã de Domingo');
  await js(() => V.fluxo.show(false));
  await p.waitForSelector('#bar-title');
  await p.waitForTimeout(450);
  await g.shot('mini player');
  ok(!await p.locator('#bar-add').isVisible(), 'botão + na barra pequena');
  const slide = async dx => {
    // Um verso pode aparecer ou sumir ao trocar de faixa.
    const { x, y, width, height } = await p.locator('#bar-title').boundingBox();
    await g.swipe(x + width / 2, y + height / 2, x + width / 2 + dx, y + height / 2);
  };
  await slide(-26);
  ok(await pos() === 0 && !await p.locator('#np').isVisible(), 'arrasto curto mudou de tela ou faixa');
  await slide(-95);
  ok(await pos() === 1, 'não avançou');
  await g.playing('Café na Varanda');
  await seek();
  await slide(100);
  ok(await pos() === 0 && !await p.locator('#np').isVisible(), 'não voltou ou abriu Tocando agora');
  // A música vai com o dedo, e a vizinha vem colada nela.
  const look = () => js(() => { const r = (s) => document.querySelector(s)?.getBoundingClientRect(); const [a, b] = [r('#bar-song'), r('.bar-ghost')]; return { x: Math.round(new DOMMatrix(getComputedStyle(document.querySelector('#bar-song')).transform).e + (parseFloat(getComputedStyle(document.querySelector('#bar-song')).translate) || 0)), gap: a && b ? Math.round(b.left > a.left ? b.left - a.right : a.left - b.right) : null, name: document.querySelector('.bar-ghost .bar-title')?.textContent, n: document.querySelectorAll('.bar-ghost').length, like: Math.round(r('#bar-like').left), lane: Math.round(r('.bar-lane').right), step: b ? Math.round(10 * Math.abs(r('.bar-ghost .bar-title').top - r('#bar-title').top) + 10 * Math.abs(r('.bar-ghost .bar-title').height - r('#bar-title').height)) / 10 : 0 }; });
  const still = await look();
  const box = await p.locator('#bar-title').boundingBox();
  const y = box.y + box.height / 2;
  let seen;
  await g.swipe(260, y, 160, y, { hold: 60, during: async () => (seen = await look()) });
  ok(seen.x < -80 && seen.x > -100 && seen.gap === 20 && seen.name === 'Café na Varanda', 'com o dedo: ' + JSON.stringify(seen));
  ok(seen.like === still.like && seen.lane <= seen.like && still.lane > still.like - 8 && seen.step < .5, 'os botões ficam no lugar, e a vizinha entra na mesma altura, antes deles: ' + JSON.stringify([still, seen]));
  await g.playing('Café na Varanda');
  await p.waitForTimeout(500);
  ok((seen = await look()).x === 0 && seen.n === 0, 'depois de trocar, sobrou: ' + JSON.stringify(seen));
  await g.album('Janela Aberta', 0);
  await g.playing('Manhã de Domingo');
  await g.swipe(160, y, 300, y, { hold: 60, during: async () => (seen = await look()) });
  ok(seen.x > 4 && seen.x < 50 && seen.n === 0, 'no começo da fila, devia só ceder: ' + JSON.stringify(seen));
  await p.waitForTimeout(400);
  ok(await pos() === 0 && (await look()).x === 0, 'e voltar para o lugar');
  await tap('#bar-title');
  await p.waitForSelector('#np-add');
  await js(() => V.ui.closeNp());
});
await step('Ajustes é uma lista de nove partes: cada uma abre numa página, e Voltar traz de volta à mesma linha', async () => {
  await js(() => V.ui.go('ajustes'));
  await p.waitForSelector('.set-list');
  await p.waitForTimeout(400);
  const rows = p.locator('.set-list .lib-item:visible');
  const names = await rows.locator('.nm').allInnerTexts();
  ok(names.join() === 'Sua biblioteca,Seus aparelhos,Equalizador,Interface e Modo CD,Reprodução,Letras,Fotos e rótulos de CD,Backup e dados,Aplicativo e sobre', 'as linhas: ' + names);
  ok(!await p.locator('.set-part').count(), 'uma parte já aberta');
  ok(await rows.evaluateAll(list => list.every(el => el.clientWidth >= el.scrollWidth && el.offsetHeight >= 56 && el.querySelector('.sb').textContent)), 'linha cortada, baixa ou sem o estado');
  await g.shot('ajustes');
  const state = () => js(() => document.querySelector('.set-list [data-id=lyr] .sb').textContent);
  const old = await state();
  for (const id of ['library', 'sync', 'ui', 'play', 'lyr', 'art', 'backup', 'about']) {
    await tap(`.set-list [data-id=${id}]`);
    await p.waitForTimeout(450);
    const s = await js(() => ({ part: document.querySelector('.set-part')?.dataset.part, list: !!document.querySelector('.set-list'), title: document.querySelector('#top-title').textContent, h1: document.querySelector('#view h1').textContent, back: document.querySelector('#back').checkVisibility() && !document.querySelector('#back').disabled, tab: document.querySelector('.tabs [aria-current]').textContent.trim(), top: document.querySelector('#main').scrollTop, wide: document.querySelector('#main').scrollWidth - innerWidth }));
    ok(s.part === id && !s.list && s.title === s.h1 && s.back && s.tab === 'Ajustes' && !s.top && s.wide <= 0, id + ': ' + JSON.stringify(s));
    if (id === 'lyr') {
      await g.shot('ajustes letras');
      await tap('#lyr-set [data-act=toggle-lyr]');
      await js(() => V.ui.refresh());
      ok(await p.locator('#lyr-set [data-act=toggle-lyr]').isVisible(), 'a parte fechou ao redesenhar');
    }
    if (id === 'about') await tap('#back');
    else await g.back();
    await p.waitForTimeout(150);
    // Pela seta, o foco fica nela, como nas outras telas.
    ok(await js((id) => (id === 'about' || document.activeElement.dataset.id === id) && !!document.querySelector('.set-list') && !document.querySelector('.set-part'), id), 'Voltar devia trazer a lista, na linha de ' + id);
  }
  ok(await state() !== old, 'o estado na lista não acompanhou a chave');
});
await step('quem é levado a uma parte de Ajustes chega à página certa, e ao pedaço certo dela', async () => {
  for (const [id, part] of [['cd', 'art'], ['erase', 'backup'], ['sync', 'sync'], ['about', 'about']]) {
    await js((id) => (V.ui.go('inicio'), V.ui.openSetting(id)), id);
    await p.waitForTimeout(150);
    const s = await js((id) => ({ part: document.querySelector('.set-part').dataset.part, y: document.getElementById(id + '-set').getBoundingClientRect().top, top: document.querySelector('.top').getBoundingClientRect().bottom, end: document.querySelector('#main').scrollHeight - document.querySelector('#main').clientHeight - document.querySelector('#main').scrollTop }), id);
    ok(s.part === part && s.y >= s.top - 2 && (s.y < s.top + 90 || s.end < 2), id + ': ' + JSON.stringify(s));
  }
  await g.back();
  ok(await js(() => V.ui.route.v === 'inicio'), 'e Voltar devia trazer a tela de onde veio');
});
await g.close();

const pc = await t.open('computador', PC);
await pc.step('a Clássica conserva o + e reinicia depois dos 3 s, o atalho no CD volta a faixa', async () => {
  await pc.album('Janela Aberta', 1);
  await pc.playing();
  ok(await pc.p.locator('#bar-add').isVisible(), 'faltou o +');
  await pc.js(() => V.player.seek(12));
  await pc.p.click('#b-prev');
  await pc.until(() => V.player.ctx.pos === 1 && V.player.time() < 2, null, 'reinício da faixa atual');
  await pc.js(() => { V.ui.settings.visual = 'tocando'; V.fluxo.show(true); V.player.seek(12); });
  await pc.p.waitForTimeout(500);
  await pc.p.keyboard.press('Shift+ArrowLeft');
  ok(await pc.js(() => V.player.ctx.pos === 0), 'atalho não voltou uma faixa');
});
await pc.step('no computador, as partes de Ajustes ficam ao lado da lista, sem encher o Voltar', async () => {
  const { p, js } = pc;
  await js(() => { V.fluxo.show(false, { instant: true }); V.ui.go('albuns'); V.ui.go('ajustes'); });
  await p.waitForTimeout(500);
  const see = () => js(() => { const r = (s) => document.querySelector(s)?.getBoundingClientRect(); const [a, b] = [r('.set-list'), r('.set-part')]; return { part: document.querySelector('.set-part')?.dataset.part, on: [...document.querySelectorAll('.set-list [aria-current]')].map((x) => x.dataset.id).join(), beside: !!a && !!b && a.right < b.left && Math.abs(a.top - b.top) < 12, focus: document.activeElement.dataset.id, wide: document.querySelector('#main').scrollWidth - document.querySelector('#main').clientWidth }; });
  let s = await see();
  ok(s.part === 'library' && s.on === 'library' && s.beside && s.wide <= 0, 'ao abrir: ' + JSON.stringify(s));
  await pc.shot('ajustes no computador');
  for (const id of ['sync', 'ui', 'lyr', 'about']) {
    await p.click(`.set-list [data-id=${id}]`);
    s = await see();
    ok(s.part === id && s.on === id && s.beside && s.focus === id && s.wide <= 0, id + ': ' + JSON.stringify(s));
  }
  await p.click('.set-list [data-id=lyr]');
  const state = () => js(() => document.querySelector('.set-list [data-id=lyr] .sb').textContent);
  const old = await state();
  await p.click('#lyr-set [data-act=toggle-lyr]');
  await p.waitForTimeout(200);
  ok(await state() !== old, 'o estado na lista não acompanhou a chave');
  // Com a fila aberta ao lado numa janela média, uma de cada vez; sem ela, lado a lado de novo.
  await p.setViewportSize({ width: 1200, height: 820 });
  await js(() => V.ui.toggleQueue(true));
  await p.waitForTimeout(400);
  s = await see();
  ok(s.part === 'lyr' && !s.on && s.wide <= 0, 'estreita: ' + JSON.stringify(s));
  await js(() => V.ui.toggleQueue(false));
  await p.setViewportSize({ width: 1360, height: 820 });
  await p.waitForTimeout(400);
  s = await see();
  ok(s.part === 'lyr' && s.on === 'lyr' && s.beside, 'larga de novo: ' + JSON.stringify(s));
  await p.keyboard.press('Alt+ArrowLeft');
  ok(await js(() => V.ui.route.v === 'albuns'), 'Voltar devia sair de Ajustes de uma vez');
});
await pc.close();
await t.done();
