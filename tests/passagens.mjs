// O que se move no Modo CD (2.1): as passagens entre as telas (js/passagens.js), a estante que segue o dedo e o trilho
// (js/encarte.js), a troca do disco e o visor (js/fluxo.js).
import { start, ok, PHONE } from './navegador.mjs';
const t = await start();
const g = await t.open('celular', { ...t.devices[PHONE], viewport: { width: 390, height: 844 } });
const { p, js, step, until, touch } = g;
const wait = (ms) => p.waitForTimeout(ms);
const COPIES = '.cd-ghost, .cd-double, .cd-flap, .cd-scene, .cd-tray, .fx-slab[inert], .fx-flying';
// O que está em cena agora: quantas peças se movem e quantas cópias há.
const scene = () => js((s) => ({ moves: document.getAnimations().filter((a) => a.id === 'passagem').length, copies: document.querySelectorAll(s).length }), COPIES);
const still = (what) => until((s) => !document.getAnimations().some((a) => a.id === 'passagem') && !document.querySelector(s), COPIES, 'nada sobrar depois de ' + what);
// Olha a estante por um tempo, quadro a quadro. Devolve o que se mexeu nela, ou null.
const moved = (ms) => js((ms) => new Promise((done) => {
  const parts = () => [...document.querySelectorAll('#cd-body .cd-case')].flatMap((b) => [b, ...b.querySelectorAll('.cd-glare, .cd-glare canvas, .cd-shade, .cd-plastic, .cd-mirror')]);
  const look = () => parts().map((el) => {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return [el.className, s.transform, s.translate, s.rotate, s.opacity, r.x.toFixed(2), r.width.toFixed(2)].join(' ');
  });
  const first = look(), end = performance.now() + ms;
  (function tick() {
    const now = look();
    const odd = now.find((x, i) => x !== first[i]) || (parts().some((el) => el.getAnimations().length) ? 'há animação numa caixa parada' : null);
    if (odd || performance.now() > end) done(odd || null);
    else requestAnimationFrame(tick);
  })();
}), ms);
const pick = (title) => js((t) => V.fluxo.encarte.pick('album:' + [...V.lib.albums.values()].find((a) => a.title === t).id, false), title);
const middle = () => js(() => {
  const r = document.querySelector('#cd-body [data-offset="0"]').getBoundingClientRect();
  return { x: r.x, w: r.width, name: document.querySelector('#cd-body .cd-name h2').textContent };
});

await step('cada passagem anima na ida e na volta, a tela nova responde no meio dela, e nada sobra no fim', async () => {
  await js(() => { V.ui.settings.visual = 'encarte'; V.fluxo.show(true); });
  await g.album('Janela Aberta');
  await g.playing('Manhã de Domingo');
  await pick('Janela Aberta');
  await wait(500);
  const run = async (what, act, there) => {
    // A mudança e a medida na mesma tarefa: num computador lento, a passagem acabaria antes da pergunta.
    const now = await js(([act, there, s]) => {
      new Function(act)();
      const el = document.querySelector(there);
      return {
        moves: document.getAnimations().filter((a) => a.id === 'passagem').length,
        copies: document.querySelectorAll(s).length,
        ready: !!el && !!el.offsetWidth && !el.closest('[inert]'),
        dead: [...document.querySelectorAll(s)].every((x) => x.inert && x.getAttribute('aria-hidden') === 'true' && getComputedStyle(x).pointerEvents === 'none'),
      };
    }, [act, there, COPIES]);
    ok(now.moves > 2 && now.copies > 0 && now.ready && now.dead, what + ': ' + JSON.stringify(now));
    await still(what);
  };
  await run('abrir o encarte', `document.querySelector('.cd-actions [data-book=open]').click()`, '#cd-body .cd-row');
  await run('fechar o encarte', `V.fluxo.back()`, '#cd-body .cd-actions .primary');
  await run('ir até o CD que toca', `document.querySelector('.cd-actions [data-book=load]').click()`, '#fx-play');
  await run('voltar à estante', `V.fluxo.back()`, '#cd-body .cd-actions .primary');
  await js(() => V.fluxo.visual('tocando'));
  await run('abrir "A seguir"', `V.fluxo.ahead()`, '#fx-cards .fx-card');
  await until(() => V.fluxo.state().lyrics, null, 'a letra', 15000).catch(() => {});
  await js(() => V.fluxo.rio.back());
  await still('fechar "A seguir"');
  await js(() => V.player.seek(6));
  await until(() => document.querySelector('#fx-lyr .v-now')?.textContent.length > 3, null, 'o verso');
  await run('abrir a letra inteira', `V.fluxo.setWhole(true)`, '#fx-all .ln');
  await run('fechar a letra inteira', `V.fluxo.setWhole(false)`, '#fx-lyr');
  // Uma no meio da outra: a de antes acaba na hora, e a tela é sempre a última pedida.
  await js(() => { V.fluxo.encarte.leave(); document.querySelector('.cd-actions [data-book=open]').click(); V.fluxo.back(); document.querySelector('.cd-actions [data-book=load]').click(); });
  await still('quatro passagens seguidas');
  ok(await js(() => V.fluxo.state().visual === 'tocando' && !document.querySelector('#fx').matches('.inside, .folio') && getComputedStyle(document.querySelector('.fx-cd')).transform === 'none'), 'a tela pedida por último');
});

await step('o CD que toca fica no aparelho: voltar à estante o leva girando até o mini player, sem abrir a caixa, e ir é o mesmo caminho', async () => {
  // Onde estão o disco, o ▶ e o nome agora, e se o disco gira.
  const at = () => js(() => {
    const cd = document.querySelector('#fx-deck > .fx-cd');
    const r = (el) => { const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width }; };
    return { cd: r(cd), play: r(document.querySelector('#fx-play')), name: r(document.querySelector('#fx-title .w')), spin: cd.querySelector('.cd-rotor').getAnimations().find((a) => a.id === 'giro')?.playState === 'running',
      scene: !!document.querySelector('.cd-scene'), slab: r(document.querySelector('.fx-slab:not([inert])')), shut: getComputedStyle(document.querySelector('[data-offset="0"] .cd-face')).display === 'none' };
  });
  const near = (a, b, d = 6) => Math.abs(a.x - b.x) < d && Math.abs(a.y - b.y) < d && Math.abs(a.w - b.w) < d;
  const turning = () => until(() => document.querySelector('.cd-rotor').getAnimations().some((a) => a.id === 'giro'), null, 'o disco na velocidade de leitura');
  await pick('Janela Aberta');
  await js(() => V.fluxo.visual('tocando'));
  if (!(await js(() => V.player.isPlaying()))) await js(() => V.player.play());
  await turning();
  for (const [width, height] of [[390, 844], [740, 360], [1280, 720]]) {
    await p.setViewportSize({ width, height });
    await wait(300);
    const size = width + ' × ' + height + ': ';
    const big = await at();
    // A tela troca e, na mesma tarefa, cada peça ainda está onde estava.
    const go = (act) => js((act) => { window.__spin = document.querySelector('.cd-rotor').getAnimations().find((a) => a.id === 'giro'); new Function(act)(); for (const a of document.getAnimations()) if (a.id === 'passagem') a.pause(), a.currentTime = 0; }, act);
    const on = () => js(() => { for (const a of document.getAnimations()) if (a.id === 'passagem' && a.playState !== 'idle') a.play(); });
    await go(`V.fluxo.encarte.leave()`);
    let s = await at();
    ok(!s.scene && s.shut, size + 'voltar abriu a caixa, com o CD ainda tocando');
    ok(near(s.cd, big.cd) && near(s.play, big.play), size + 'o disco e o ▶ saem do lugar em que estavam: ' + JSON.stringify([big, s]));
    if (height > 400) ok(Math.abs(s.name.x - big.name.x) < 8 && Math.abs(s.name.y - big.name.y) < 8, size + 'o nome também: ' + JSON.stringify([big.name, s.name]));
    await on();
    await still(size + 'voltar à estante');
    const small = await at();
    ok(small.cd.w > 40 && small.cd.w < 50 && small.cd.x > small.slab.x - small.slab.w / 2 && Math.abs(small.cd.y - small.slab.y) < 24, size + 'o disco pousa no mini player: ' + JSON.stringify(small));
    ok(small.spin && await js(() => __spin.playState === 'running'), size + 'ele parou de girar no caminho');
    ok(await js(() => { const [a, b] = ['#fx-deck > .fx-cd', '.cd-now'].map((x) => document.querySelector(x).getBoundingClientRect()); return document.elementFromPoint(a.x + a.width / 2, a.y + a.height / 2).className === 'cd-now' && b.width > 100; }), size + 'tocar no disco pequeno abre Tocando');
    await go(`V.fluxo.encarte.enter()`);
    s = await at();
    ok(!s.scene && near(s.cd, small.cd, 3) && near(s.play, small.play), size + 'ir a Tocando começa de onde ele está: ' + JSON.stringify([small, s]));
    await on();
    await still(size + 'ir a Tocando');
    s = await at();
    ok(near(s.cd, big.cd, 2) && s.spin && await js(() => __spin.playState === 'running'), size + 'o disco volta à bandeja, girando');
  }
  await p.setViewportSize({ width: 390, height: 844 });
  // A tela que muda sem passagem (um atalho, um link) no meio de uma: o disco já está no lugar dele.
  await js(() => { V.fluxo.encarte.leave(); V.fluxo.visual('tocando'); });
  ok(near((await at()).cd, await js(() => { const b = document.querySelector('#fx-deck').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width }; }), 1), 'o disco ficou no meio do caminho: ' + JSON.stringify(await at()));
  // No meio do caminho, voltar atrás: o disco parte de onde está, sem pular.
  await js(() => { V.fluxo.encarte.leave(); for (const a of document.getAnimations()) if (a.id === 'passagem') a.pause(), a.currentTime = 200; });
  const half = await at();
  await js(() => { V.fluxo.encarte.enter(); for (const a of document.getAnimations()) if (a.id === 'passagem') a.pause(), a.currentTime = 0; });
  ok(near((await at()).cd, half.cd, 4), 'a volta no meio da ida pulou: ' + JSON.stringify([half.cd, (await at()).cd]));
  await js(() => { for (const a of document.getAnimations()) if (a.id === 'passagem') a.play(); });
  await still('a volta no meio da ida');
  // Em pausa também: quem tira o CD do aparelho é outro CD.
  await js(() => V.player.pause());
  await until(() => !document.querySelector('.cd-rotor').style.transform, null, 'o disco parar');
  await js(() => V.fluxo.encarte.leave());
  ok(!(await at()).scene, 'em pausa, a caixa abriu');
  await still('voltar em pausa');
  const calm = await at();
  ok(calm.cd.w > 40 && !calm.spin, 'em pausa, o disco continua no mini player, parado: ' + JSON.stringify(calm));
  await js(() => V.player.play());
  await turning();
  await js(() => V.player.pause());
  await until(() => !document.querySelector('.cd-rotor').style.transform, null, 'pausar pelo mini player freia o disco');
  await js(() => V.player.play());
  await turning();
  const odd = await moved(1200);
  ok(!odd, 'com a música tocando, algo se mexeu nas caixas: ' + odd);
});

await step('pôr outro CD: a caixa abre com as faixas por dentro da tampa, o disco solta do berço e vai num arco só até a bandeja', async () => {
  // A cena parada num instante, em ms.
  const { SCENE, LOOSE, SHUT } = await js(() => V.fluxo.encarte.tempos);
  const at = (ms) => js((ms) => {
    for (const a of window.__cena) a.currentTime = ms;
    const el = (s) => document.querySelector(s);
    const flying = el('#fx-deck > .fx-cd');
    const seen = (x) => +getComputedStyle(x).opacity;
    const r = (x) => { const b = x.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, top: b.top, left: b.left, right: b.right }; };
    return { lid: new DOMMatrix(getComputedStyle(el('.cd-lid')).transform).m11, top: r(el('.cd-lid')).top, tabs: el('#fx-places').getBoundingClientRect(), box: r(el('.cd-base')), lying: r(el('.cd-scene > .cd-face')),
      disc: r(flying), inBox: seen(el('.cd-scene > .cd-face')), out: seen(flying), page: el('.cd-inlay').textContent, wide: innerWidth };
  }, ms);
  const near = (a, b, d = 2) => Math.abs(a - b) < d;
  // Guarda as animações: parada fora do tempo dela, uma sai da lista do navegador, e a cena nunca acabaria.
  const go = () => js(() => {
    document.querySelector('.cd-actions [data-book=load]').click();
    window.__cena = document.getAnimations().filter((a) => a.id === 'passagem');
    for (const a of __cena) a.pause();
  });
  const end = () => js(() => { for (const a of window.__cena || []) if (a.playState !== 'idle') a.finish(); });
  const play = (title) => js((t) => V.ui.playCtx('album:' + [...V.lib.albums.values()].find((a) => a.title === t).id, { index: 0 }), title);
  try {
    for (const [width, height] of [[390, 844], [320, 568], [740, 360], [1280, 720]]) {
      const size = width + ' × ' + height + ': ';
      await p.setViewportSize({ width, height });
      await js(() => V.fluxo.visual('encarte'));
      await play('Café Lunar');
      await pick('Janela Aberta');
      await wait(700);
      const rest = await js(() => { const b = document.querySelector('#cd-body [data-offset="0"]').getBoundingClientRect(); return { x: b.x + b.width / 2, w: b.width }; });
      await go();
      let s = await at(0);
      ok(near(s.lid, 1, .01) && near(s.box.x, rest.x) && near(s.box.w, rest.w), size + 'a caixa começa fechada, no lugar dela: ' + JSON.stringify(s));
      ok(s.inBox === 1 && s.out === 0, size + 'fechada, o disco está dentro dela');
      ok(/^Janela Aberta1\. Manhã de Domingo2\. /.test(s.page), size + 'as faixas por dentro da tampa: ' + s.page);
      // Em pé, no meio da volta, a tampa cresce na direção de quem olha. Ela não chega às abas que estiverem em cima dela.
      for (const ms of [60, 100, 130, 160, 200, 260]) {
        s = await at(ms);
        if (s.tabs.right > s.box.left && s.tabs.left < s.box.right) ok(s.top >= s.tabs.bottom - 1, `${size}aos ${ms} ms a tampa passou por baixo das abas: ${s.top} e ${s.tabs.bottom}`);
      }
      s = await at(LOOSE + 2);
      ok(s.lid < -.4, size + 'o disco só solta com a tampa aberta: ' + s.lid);
      ok(s.inBox === 0 && s.out === 1 && near(s.disc.x, s.lying.x, 6) && near(s.disc.w, s.lying.w, 4), size + 'o disco que solta é o que estava deitado, no mesmo lugar: ' + JSON.stringify([s.disc, s.lying]));
      const lying = s.lying;
      s = await at(440);
      ok(s.lid < -.8 && s.box.right <= s.wide - 7 && s.box.x > rest.x, size + 'aberta, com a base inteira na tela: ' + JSON.stringify(s));
      ok(s.disc.y < lying.y, size + 'ele sobe');
      // Um movimento só: do berço à bandeja, em nenhum momento ele para no meio, nem sai da tela.
      let was = null;
      const steps = [];
      for (let ms = LOOSE + 60; ms < SCENE - 60; ms += 40) {
        s = await at(ms);
        ok(s.disc.top > -1 && s.disc.right < s.wide + 1, `${size}aos ${ms} ms o disco sai da tela: ` + JSON.stringify(s.disc));
        if (was) steps.push(Math.hypot(s.disc.x - was.x, s.disc.y - was.y) + Math.abs(s.disc.w - was.w));
        was = s.disc;
      }
      const top = Math.max(...steps), from = steps.findIndex((x) => x > top * .5);
      ok(!steps.slice(from, steps.findLastIndex((x) => x > top * .5)).some((x) => x < top * .12), size + 'ele parou no meio do caminho: ' + steps.map((x) => x.toFixed(1)));
      s = await at(SCENE - 1);
      const tray = await js(() => { const b = document.querySelector('#fx-deck').getBoundingClientRect(); return { x: b.left + b.width / 2, w: b.width }; });
      ok(s.lid > .97 && near(s.disc.x, tray.x) && near(s.disc.w, tray.w, 3), size + 'o disco na bandeja, e a caixa já fechada: ' + JSON.stringify([s.disc, tray, s.lid]));
      ok(await js(() => document.querySelector('.fx-cd .cd-ink').textContent.includes('Janela Aberta')), size + 'o disco novo, já impresso');
      await end();
      await still(size + 'a cena da caixa');
    }
    ok(SHUT > LOOSE && SCENE < 1021, 'a caixa não demora mais que na 2.3');
  } finally {
    await end();
    await p.setViewportSize({ width: 390, height: 844 });
    await pick('Janela Aberta');
    await js(() => V.fluxo.visual('tocando'));
    await wait(300);
  }
});

await step('o título só entra palavra por palavra quando a música é outra', async () => {
  await until(() => !document.querySelector('.fx-title.new'), null, 'o título assentar');
  const words = () => js(() => document.getAnimations().filter((a) => a.animationName === 'fx-word').length);
  await js(() => V.fluxo.ahead());
  await js(() => V.fluxo.rio.back());
  ok((await words()) === 0, 'a mesma música: o título entrou de novo ao fechar "A seguir"');
  await js(() => V.fluxo.encarte.leave());
  await js(() => V.fluxo.encarte.enter());
  ok((await words()) === 0, 'a mesma música: o título entrou de novo ao voltar da Coleção');
  ok(await js(() => (void V.player.next(), document.getAnimations().some((a) => a.animationName === 'fx-word'))), 'outra música: as palavras deviam entrar');
  await g.playing('Café na Varanda');
});

await step('o disco muda quando a próxima é de outro CD, e o visor diz o que está lendo', async () => {
  await js(() => {
    const of = (t) => [...V.lib.albums.values()].find((a) => a.title === t).tracks;
    V.player.playContext([of('Janela Aberta')[0], of('Café Lunar')[0], of('Café Lunar')[1]], 0, { type: 'search', id: 'x', name: 'x' });
  });
  await g.playing('Manhã de Domingo');
  await wait(400);
  await js(() => { window.__said = []; const v = document.querySelector('#fx-visor'), at = (s) => v.querySelector(s).dataset.value; new MutationObserver(() => __said.push(v.dataset.say && [v.dataset.say, at('#cd-digits'), at('#cd-dial')].join(' '))).observe(v, { attributes: true, attributeFilter: ['data-say', 'data-value'], subtree: true }); });
  const now = await js(() => (void V.player.next(), { old: document.querySelectorAll('#fx-deck > .cd-double').length, say: document.querySelector('#fx-visor').classList.contains('saying'), wide: document.querySelector('#fx-visor').offsetWidth }));
  ok(now.old === 1 && now.say, 'o disco de antes devia sair enquanto o outro entra: ' + JSON.stringify(now));
  const up = () => js(() => { const m = getComputedStyle(document.querySelector('#fx-deck .cd-glass')).transform; return m === 'none' ? 1 : new DOMMatrix(m).m22; });
  await until(() => new DOMMatrix(getComputedStyle(document.querySelector('#fx-deck .cd-glass')).transform).m22 < .2, null, 'a tampa abrir para a troca');
  await still('a troca do disco');
  ok(await js(() => document.querySelector('.fx-cd .cd-ink').textContent.includes('Café Lunar')), 'o disco novo na bandeja, já impresso');
  await until(() => !document.querySelector('#fx-visor.saying'), null, 'o visor voltar à faixa');
  const said = await js(() => __said.filter(Boolean));
  ok(/^le /.test(said[0]) && /^total 03 \d\d:\d\d$/.test(said.at(-1)), 'o visor: ' + said.join(' | '));
  ok(await js(() => (void V.player.next(), !document.querySelector('.cd-double') && !document.querySelector('#fx-visor.saying'))), 'entre faixas do mesmo CD, o disco fica');
  await g.playing('Xícara Azul');
  // Arrastar: o disco que vai embora acompanha o dedo.
  const c = await p.locator('#fx-deck').boundingBox();
  const y = c.y + c.height * 0.3;
  await touch('touchStart', c.x + c.width / 2, y);
  await touch('touchMove', c.x + c.width / 2 - 20, y);
  await touch('touchMove', c.x + c.width / 2 - 90, y);
  await wait(60);
  ok(Math.abs(await js(() => new DOMMatrix(getComputedStyle(document.querySelector('.fx-cd')).transform).e)) < 70, 'sem outro disco daquele lado, ele só cede um pouco');
  ok((await up()) === 1 && await js(() => parseFloat(document.querySelector('#fx-deck .cd-glass').style.translate) === new DOMMatrix(getComputedStyle(document.querySelector('.fx-cd')).transform).e), 'a tampa vai junto, fechada');
  await touch('touchCancel');
  await js(() => V.player.prev(true));
  await g.playing('Fase Crescente');
  await wait(400);
  await touch('touchStart', c.x + c.width / 2, y);
  await touch('touchMove', c.x + c.width / 2 + 20, y);
  await touch('touchMove', c.x + c.width / 2 + 90, y);
  await wait(60);
  const e = await js(() => new DOMMatrix(getComputedStyle(document.querySelector('.fx-cd')).transform).e);
  ok(Math.abs(e - 90) < 3, 'com outro disco daquele lado, ele sai com o dedo: ' + e);
  ok((await up()) < .2, 'a tampa abre para o disco sair');
  await touch('touchMove', c.x + c.width / 2 + 150, y);
  await touch('touchEnd');
  await g.playing('Manhã de Domingo');
  await still('a troca pelo dedo');
  ok(await js(() => !document.querySelector('.fx-cd').style.transform), 'o disco no lugar');
  await until(() => { const l = document.querySelector('#fx-deck .cd-glass'); return getComputedStyle(l).transform === 'none' && !l.getAttribute('style') && !l.getAnimations({ subtree: true }).length; }, null, 'a tampa fechada e parada');
});

await step('tocar no visor troca o tempo que passou pelo que falta, e a escolha fica guardada', async () => {
  await until(() => !document.querySelector('#fx-visor.saying'), null, 'o visor livre');
  const clock = () => p.locator('.cd-clock').textContent();
  ok(/^\d\d:\d\d$/.test(await clock()), 'o tempo que passou: ' + (await clock()));
  const r = await p.locator('#fx-visor').boundingBox();
  await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
  await until(() => /^-\d\d:\d\d$/.test(document.querySelector('.cd-clock').textContent), null, 'o tempo que falta');
  ok(await js(() => { const [m, s] = document.querySelector('.cd-clock').textContent.slice(1).split(':').map(Number); return Math.abs(m * 60 + s - (V.player.duration() - V.player.time())) < 2.2; }), 'a conta do que falta: ' + (await clock()));
  ok(!(await js(() => V.fluxo.state().idle)), 'tocar no visor não esconde os controles, como tocar no disco');
  ok((await p.getAttribute('#fx-visor', 'aria-label')).endsWith('Mostrar o tempo que passou'), 'o nome do botão: ' + (await p.getAttribute('#fx-visor', 'aria-label')));
  await until(async () => (await V.store.kv('settings', {})).left === true, null, 'a escolha guardada');
  await p.locator('#fx-visor').tap();
  await until(() => /^\d\d:\d\d$/.test(document.querySelector('.cd-clock').textContent), null, 'de novo, o que passou');
  ok(await js(() => { const el = document.querySelector('#fx-sub a[data-go=album]'); const img = el.querySelector('.fx-stamp img'); return !!img && img.naturalWidth > 0 && el.textContent === 'Janela Aberta' && img.offsetWidth < 26; }), 'a capa ao lado do nome do álbum');
  ok(await js(() => { const el = document.querySelector('.fx-stamp'); const old = el.innerHTML; el.innerHTML = V.ui.cover(null); const wide = el.offsetWidth; el.innerHTML = old; return el.offsetWidth > 15 && wide === 0; }), 'num álbum sem capa, um vão antes do nome');
});

await step('mudar a ordem em Procurar não mexe no encarte aberto', async () => {
  await js(() => V.fluxo.encarte.leave());
  await pick('Janela Aberta');
  await js(() => { document.querySelector('.cd-actions [data-book=open]').click(); document.querySelector('#cd-pages [data-book=lyrics]').click(); });
  await until(() => document.querySelector('.cd-words'), null, 'a letra impressa');
  await js(() => { window.__paper = document.querySelector('.cd-words'); document.querySelector('#cd-print').scrollTop = 40; V.fluxo.encarte.find(); });
  await p.locator('.cd-find [data-sort]').tap();
  await g.menu('Ano mais novo');
  await wait(300);
  ok(await js(() => document.querySelector('.cd-words') === __paper), 'a página foi refeita, e a letra voltou ao começo');
  await js(() => { V.ui.closeDialogs(); V.ui.setSort('cdAlbums', 'title'); V.fluxo.back(); });
  await still('fechar o encarte');
});

const many = () => js(() => {
  const base = [...V.lib.tracks.values()][0];
  const words = ['Abacateiro', 'Beco', 'Cais', 'Duna', 'Eira', 'Garoa', 'Horta', 'Ilha', 'Jardim', 'Lagoa', 'Nuvem', 'Orvalho', 'Pipa', 'Quintal', 'Rua'];
  words.flatMap((w) => [w + ' Um', w + ' Dois']).forEach((album, i) => V.lib.tracks.set('m' + i, { ...base, id: 'm' + i, title: 'Faixa ' + i, album, albumArtist: 'Banda ' + (i % 7), artists: ['Banda ' + (i % 7)], year: 1980 + i }));
  V.lib.changed();
});
await step('a caixa anda o mesmo que o dedo, e solta para no CD mais perto', async () => {
  ok(await js(() => document.querySelector('#cd-rail').hidden), 'numa coleção pequena, não há trilho');
  await many();
  await until(() => V.lib.albums.size > 30, null, 'a coleção grande');
  await wait(300);
  await pick('Garoa Um');
  await wait(400);
  await js(() => { window.__buzz = []; Object.defineProperty(navigator, 'vibrate', { configurable: true, value: (n) => (__buzz.push(n), true) }); });
  const rest = await middle();
  await touch('touchStart', 250, 300);
  await touch('touchMove', 238, 300); // até aqui, ainda se decide se é um gesto de lado
  await wait(40);
  const from = await middle();
  await touch('touchMove', 178, 300);
  await wait(60);
  const at = await middle();
  ok(Math.abs(from.x - rest.x) < 2, 'a caixa pulou ao começar o gesto: ' + (from.x - rest.x));
  ok(Math.abs((from.x + from.w / 2) - (at.x + at.w / 2) - 60) < 12, `o dedo andou 60 px, e a caixa, ${(from.x + from.w / 2) - (at.x + at.w / 2)}`);
  ok(at.name === rest.name && at.w < rest.w, 'ela gira conforme sai do meio');
  // A janela refletida no plástico vai para o lado da caixa, à frente dela, o véu acompanha cada caixa, e o fundo já tem um pouco da cor da próxima. Nada disso espera ela parar.
  const light = () => js(() => {
    const b = document.querySelector('#cd-body [data-offset="0"]');
    const veil = (el) => +getComputedStyle(el.querySelector('.cd-shade')).opacity;
    return { glare: parseFloat(getComputedStyle(b.querySelector('.cd-glare canvas')).translate) || 0, mid: veil(b), next: veil(document.querySelector('#cd-body [data-offset="1"]')), glow: [...document.querySelectorAll('.fx-glow i')].map((i) => +i.style.opacity), done: !!b.querySelector('.cd-face').dataset.done };
  });
  let s = await light();
  ok(s.glare < -5 && s.mid > .04 && s.mid < .25 && s.next < .43, 'a luz e o véu no meio da passagem: ' + JSON.stringify(s));
  ok(s.glow.every((n) => n > .04 && n < .96) && Math.abs(s.glow[0] + s.glow[1] - 1) < .02, 'a cor do fundo passa de uma à outra com o dedo: ' + s.glow);
  await touch('touchMove', 60, 300);
  await wait(60);
  ok((await middle()).name !== rest.name, 'passando da metade, o CD do meio já é o outro');
  await wait(500);
  s = await light();
  ok(!s.done, 'com a estante na mão, o rótulo do disco guardado não é desenhado');
  await wait(120);
  await touch('touchEnd');
  await until(() => !document.querySelector('#cd-body.gliding'), null, 'a estante parar');
  const end = await middle();
  ok(Math.abs(end.x - rest.x) < 1 && end.name === 'Horta Dois', 'parada no lugar, no vizinho: ' + JSON.stringify(end));
  ok(await js(() => ![...document.querySelectorAll('#cd-body .cd-case, #cd-body .cd-name, #cd-body .cd-glare canvas')].some((el) => el.style.length)), 'parada, quem põe cada caixa no lugar é o CSS');
  await until(() => document.querySelector('#cd-body [data-offset="0"] .cd-face canvas'), null, 'parada, o rótulo ficar pronto');
  // Parada a caixa, a luz para com ela: nada na estante se mexe sozinho, nem com o tempo, nem com a música.
  const odd = await moved(1200);
  ok(!odd, 'com a estante parada, algo se mexeu nela: ' + odd);
  ok((await js(() => __buzz.join())) === '8', 'um toque leve por CD que passa: ' + (await js(() => __buzz.join())));
  // Um gesto que o sistema toma devolve a estante para onde estava.
  await touch('touchStart', 250, 300);
  for (const x of [230, 170, 120]) await touch('touchMove', x, 300);
  await touch('touchCancel');
  await until(() => !document.querySelector('#cd-body.gliding'), null, 'a estante voltar');
  ok((await middle()).name === 'Horta Dois', 'um gesto cancelado: ' + (await middle()).name);
  // O dedo pega a estante no meio do movimento, onde ela estiver.
  await js(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); });
  ok((await middle()).name === 'Horta Um', 'a tecla vale na hora: ' + (await middle()).name);
  await until(() => !document.querySelector('#cd-body.gliding'), null, 'a estante parar');
});

await step('solta, a estante anda sem a página: ninguém escreve o lugar das caixas a cada quadro, e o dedo a pega onde ela estiver', async () => {
  const r = await js(() => new Promise((done) => {
    const stack = document.querySelector('#cd-stack');
    const box = stack.querySelector('[data-offset="0"]');
    const seen = new Set();
    let [writes, runs] = [0, 0];
    const eye = new MutationObserver(() => writes++);
    eye.observe(stack, { subtree: true, attributes: true, attributeFilter: ['style'] });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    const t0 = performance.now();
    (function look() {
      seen.add(Math.round(box.getBoundingClientRect().x));
      runs = Math.max(runs, stack.getAnimations({ subtree: true }).filter((a) => a.id === 'estante').length);
      if (performance.now() - t0 < 2500 && document.querySelector('#cd-body.gliding')) return requestAnimationFrame(look);
      eye.disconnect();
      done({ places: seen.size, writes, runs, left: stack.getAnimations({ subtree: true }).filter((a) => a.id === 'estante').length });
    })();
  }));
  ok(r.places > 8 && r.runs >= 9, 'a caixa devia passar por muitos lugares: ' + JSON.stringify(r));
  ok(r.writes <= 8 && !r.left, 'a página devia escrever só na saída, na passagem e na chegada: ' + JSON.stringify(r));
  const hold = await js(() => new Promise((done) => {
    const body = document.querySelector('#cd-body');
    const box = document.querySelector('#cd-stack [data-offset="0"]');
    const x = () => box.getBoundingClientRect().x;
    const capture = Element.prototype.setPointerCapture; // o dedo daqui não é de verdade
    Element.prototype.setPointerCapture = () => {};
    const send = (type, at) => body.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: at, clientY: 300, pointerId: 77, isPrimary: true, button: 0, buttons: 1, pointerType: 'touch' }));
    const from = x();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    const t0 = performance.now();
    (function look() {
      const before = x();
      if (performance.now() - t0 < 160) return requestAnimationFrame(look);
      send('pointerdown', 250);
      send('pointermove', 238);
      const after = x();
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const held = x();
        send('pointercancel', 238);
        Element.prototype.setPointerCapture = capture;
        done({ gone: Math.abs(before - from), jump: Math.abs(after - before), drift: Math.abs(held - after) });
      }));
    })();
  }));
  ok(hold.gone > 20 && hold.jump < 40 && hold.drift < 1, 'no meio do caminho, ela para na mão, sem saltar: ' + JSON.stringify(hold));
  await until(() => !document.querySelector('#cd-body.gliding'), null, 'a estante parar');
  await pick('Horta Um');
});

await step('o trilho aparece ao passar os CDs, diz a letra ou o ano, leva direto e some', async () => {
  await until(() => getComputedStyle(document.querySelector('#cd-rail')).visibility === 'hidden', null, 'o trilho sumir sozinho');
  const mark = () => p.locator('#cd-rail span').textContent();
  await js(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); });
  await until(() => getComputedStyle(document.querySelector('#cd-rail')).opacity === '1', null, 'o trilho aparecer');
  ok((await mark()) === 'I', 'a letra do CD: ' + (await mark()));
  const clear = await js(() => {
    const [r, a, m] = ['#cd-rail', '#cd-body .cd-actions', '.cd-now'].map((s) => document.querySelector(s).getBoundingClientRect());
    return r.top >= a.bottom && r.bottom <= m.top + 1 && r.height >= 44;
  });
  ok(clear, 'entre os botões e o mini player, com 44 px');
  const r = await p.locator('#cd-rail').boundingBox();
  await p.touchscreen.tap(r.x + r.width - 24, r.y + r.height / 2);
  await until(() => !document.querySelector('#cd-body.gliding'), null, 'a estante chegar');
  const last = await js(() => ({ at: +document.querySelector('#cd-body [data-offset="0"]').dataset.at, end: V.lib.albums.size - 1, img: document.querySelector('#cd-body [data-offset="0"] .cd-plastic img')?.src }));
  ok(last.at >= last.end - 1, 'a ponta do trilho é o fim da estante: ' + JSON.stringify(last));
  await js(() => { V.ui.setSort('cdAlbums', 'year'); V.fluxo.encarte.pick('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Rua Dois').id, false); });
  ok((await mark()) === '2009', 'por ano, o trilho diz o ano: ' + (await mark()));
  await js(() => { V.ui.setSort('cdAlbums', 'plays'); V.emit('library'); });
  await until(() => document.querySelector('#cd-rail span').textContent === '', null, 'numa ordem sem letra nem ano, nada escrito');
  await js(() => V.ui.setSort('cdAlbums', 'title'));
});

await step('com "reduzir movimento", nada passa: cada tela troca de uma vez, e a estante vai direto', async () => {
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await pick('Janela Aberta');
  for (const act of [`document.querySelector('.cd-actions [data-book=open]').click()`, `V.fluxo.back()`, `document.querySelector('.cd-actions [data-book=load]').click()`, `V.fluxo.ahead()`, `V.fluxo.rio.back()`, `V.fluxo.setWhole(true)`, `V.fluxo.setWhole(false)`, `V.player.next()`, `V.fluxo.encarte.leave()`, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))`]) {
    await js((act) => void new Function(act)(), act);
    const s = await scene();
    ok(!s.moves && !s.copies && !(await js(() => !!document.querySelector('#cd-body.gliding'))), act + ': ' + JSON.stringify(s));
  }
  await p.emulateMedia({ reducedMotion: 'no-preference' });
});
await step('a troca de discos só aparece em Tocando e acaba ao abrir a Coleção', async () => {
  await js(() => V.fluxo.visual('tocando'));
  await g.album('Janela Aberta', 0);
  await g.playing('Manhã de Domingo');
  await js(() => V.fluxo.show(false));
  await g.album('Café Lunar', 0);
  await g.playing('Fase Crescente');
  const state = await js(() => {
    const swapping = () => !!document.querySelector('#fx-deck > .cd-double, #fx-visor.saying');
    V.fluxo.show(true);
    const opening = swapping();
    V.ui.playCtx('album:' + [...V.lib.albums.values()].find(a => a.title === 'Janela Aberta').id, { index: 0 });
    const playing = swapping();
    V.fluxo.visual('encarte');
    return { opening, playing, shelf: swapping() };
  });
  ok(!state.opening && state.playing && !state.shelf, JSON.stringify(state));
});
await g.close();
await t.done();
