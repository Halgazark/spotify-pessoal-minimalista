// Dois toques seguidos em "anterior", no encarte: o que acontece com cada um.
import { start, ok, PHONE } from './navegador.mjs';
const t = await start();
const g = await t.open('coleção', { ...t.devices[PHONE], viewport: { width: 390, height: 805 } });
const { p, js, step, until } = g;
const btn = a => p.locator('[data-book="' + a + '"]').first();
await step('folha', async () => {
  await g.album('Janela Aberta', 0);
  await g.playing('Manhã de Domingo');
  await js(() => {
    V.ui.settings.visual = 'encarte'; V.fluxo.show(true);
    V.fluxo.encarte.pick('album:' + V.lib.albumOf.get(V.player.current), false);
    window.__log = [];
    const t0 = performance.now(), log = (x) => window.__log.push(Math.round(performance.now() - t0) + ' ' + x);
    for (const n of ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'click']) document.addEventListener(n, (e) => log(n + ' ' + (e.target.closest?.('[data-book]')?.dataset.book || e.target.className || e.target.id || e.target.nodeName) + (e.target.isConnected ? '' : ' SOLTO')), true);
    new MutationObserver((l) => { for (const m of l) if ([...m.addedNodes].some((n) => n.className === 'cd-spread')) log('pagina: ' + (document.querySelector('.cd-leaf footer span')?.textContent || 'faixas')); }).observe(document.querySelector('#cd-body'), { childList: true });
    window.__say = log;
  });
  await p.waitForTimeout(600);
  const tap = async a => { await js((a) => window.__say('pw ' + a), a); await btn(a).tap(); await p.waitForTimeout(120); };
  await tap('open');
  await tap('lyrics');
  await until(() => document.querySelector('.cd-words')?.textContent.includes('O café já passou'), null, 'letra');
  await g.swipe(280, 260, 64, 260);
  await until(() => document.querySelector('.cd-heading h2')?.textContent === 'Café na Varanda', null, 'passar a página');
  // Um botão parado, fora do papel, tocado logo depois do arrasto. Quanto tempo depois ele volta a valer?
  const c = await p.locator('#cd-pages [data-book="tracks"]').boundingBox(), d = await p.locator('#cd-pages [data-book="lyrics"]').boundingBox();
  const quick = async (x) => { await g.touch('touchStart', x.x + x.width / 2, x.y + x.height / 2); await g.touch('touchEnd'); };
  const out = [];
  for (let k = 0; k < 2; k++) for (const ms of [100, 140, 180, 220, 260, 300, 350, 400]) {
    await quick(d);
    await p.waitForTimeout(800);
    await g.swipe(280, 260, 64, 260);
    await p.waitForTimeout(ms);
    const n = await js(() => window.__log.filter((x) => /click tracks/.test(x)).length);
    await js(() => window.__say('pronto'));
    await quick(c);
    await p.waitForTimeout(700);
    out.push(await js((n) => { const l = window.__log, up = +l.findLast((x) => /pointerup dragging/.test(x)).split(' ')[0], down = +l.findLast((x) => /pointerdown tracks/.test(x)).split(' ')[0]; return (down - up) + (l.filter((x) => /click tracks/.test(x)).length > n ? ' vale' : ' perdido'); }, n));
  }
  console.log('FOLHA\n' + (await js(() => window.__log.slice(-20).join('\n'))));
  console.log('TOQUES ' + out.join(' | '));
  
});
await g.close();
await t.done();
