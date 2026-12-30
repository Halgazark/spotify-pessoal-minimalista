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
  await tap('#bar-title');
  await p.waitForSelector('#np-add');
  await js(() => V.ui.closeNp());
});
await step('Ajustes começa compacto, atualiza o resumo e preserva os painéis ao redesenhar', async () => {
  await js(() => V.ui.go('ajustes'));
  await p.waitForSelector('#library-set summary');
  await p.waitForTimeout(400);
  const entries = p.locator('.set-index summary:visible');
  ok(await entries.count() >= 9 && !await p.locator('.set-index details[open]').count(), 'índice ausente ou já aberto');
  ok(await entries.evaluateAll(list => list.every(el => el.clientWidth >= el.scrollWidth && el.querySelector('small').textContent)), 'resumo cortado ou vazio');
  await g.shot('ajustes');
  await tap('#lyr-set summary');
  const label = p.locator('#lyr-set small');
  const old = await label.innerText();
  await tap('#lyr-set [data-act=toggle-verso]');
  ok(await label.innerText() !== old, 'resumo sem atualização');
  await js(() => V.ui.render());
  ok(await p.locator('#lyr-set [data-act=toggle-verso]').isVisible(), 'a seção fechou sozinha');
  await tap('#lyr-set summary');
  ok(!await p.locator('#lyr-set [data-act=toggle-verso]').isVisible(), 'não fechou');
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
await pc.close();
await t.done();
