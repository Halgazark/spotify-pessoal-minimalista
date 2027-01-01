// O contorno de foco não pode aparecer no verso depois de um toque de verdade.
import { start, ok, PHONE } from './navegador.mjs';
const t = await start();
const g = await t.open('celular', { ...t.devices[PHONE], viewport: { width: 390, height: 844 } });
const { p, js, step, until } = g;
await step('foco', async () => {
  await js(() => { V.ui.settings.visual = 'tocando'; V.fluxo.show(true); });
  await g.album('Janela Aberta', 0);
  await g.playing('Manhã de Domingo');
  await until(() => V.fluxo.state().lyrics, null, 'a letra', 15000);
  await js(() => V.player.seek(12));
  await p.waitForTimeout(800);
  await p.locator('#fx-lyr').tap();
  await p.waitForTimeout(900);
  await p.locator('#fx-back').tap();
  await p.waitForTimeout(700);
  const s = await js(() => ({ foco: document.activeElement?.id, contorno: document.activeElement?.matches(':focus-visible'), estilo: getComputedStyle(document.activeElement).outlineStyle }));
  console.log('FOCO ' + JSON.stringify(s));
  ok(!s.contorno, JSON.stringify(s));
});
await g.close();
await t.done();
