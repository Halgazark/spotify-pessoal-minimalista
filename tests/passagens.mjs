// O que se move no Modo CD (2.1): as passagens entre as telas (js/passagens.js), a estante que segue o dedo e o trilho
// (js/encarte.js), a troca do disco e o visor (js/fluxo.js).
import { start, ok, PHONE } from './navegador.mjs';
const t = await start();
const g = await t.open('celular', { ...t.devices[PHONE], viewport: { width: 390, height: 844 } });
const { p, js, step, until, touch } = g;
const wait = (ms) => p.waitForTimeout(ms);
const COPIES = '.cd-ghost, .cd-double, .cd-flap, .cd-scene, .fx-flying';
// O que está em cena agora: quantas peças se movem e quantas cópias há.
const scene = () => js((s) => ({ moves: document.getAnimations().filter((a) => a.id === 'passagem').length, copies: document.querySelectorAll(s).length }), COPIES);
const still = (what) => until((s) => !document.getAnimations().some((a) => a.id === 'passagem') && !document.querySelector(s), COPIES, 'nada sobrar depois de ' + what);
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
  await run('tirar o disco da caixa', `document.querySelector('.cd-actions [data-book=load]').click()`, '#fx-play');
  await run('devolver o disco à caixa', `V.fluxo.back()`, '#cd-body .cd-actions .primary');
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

await step('a caixa abre: a tampa vira com as faixas por dentro, o disco solta do berço e vai para a bandeja, e a volta é igual', async () => {
  // A cena parada num instante (ms, no tempo inteiro). Na volta, o relógio dela anda ao contrário.
  const at = (ms, back) => js(([ms, back]) => {
    const all = window.__cena;
    const T = Math.max(...document.querySelector('.cd-scene').getAnimations().map((a) => a.effect.getComputedTiming().endTime));
    for (const a of all) a.currentTime = back ? T * (1 - ms / 1020) : T * ms / 1020;
    const el = (s) => document.querySelector(s);
    const flying = back ? el('#fx > .cd-double') : el('#fx-deck > .fx-cd');
    const seen = (x) => +getComputedStyle(x).opacity;
    const r = (x) => { const b = x.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, top: b.top, left: b.left, right: b.right }; };
    return { lid: new DOMMatrix(getComputedStyle(el('.cd-lid')).transform).m11, top: r(el('.cd-lid')).top, tabs: el('#fx-places').getBoundingClientRect(), box: r(el('.cd-base')), lying: r(el('.cd-scene > .cd-face')),
      disc: r(flying), inBox: seen(el('.cd-scene > .cd-face')), out: seen(flying), page: el('.cd-inlay').textContent, wide: innerWidth };
  }, [ms, back]);
  const near = (a, b, d = 2) => Math.abs(a - b) < d;
  // Guarda as animações: parada fora do tempo dela, uma sai da lista do navegador, e a cena nunca acabaria.
  const go = (back) => js((back) => {
    if (back) V.fluxo.back();
    else document.querySelector('.cd-actions [data-book=load]').click();
    window.__cena = document.getAnimations().filter((a) => a.id === 'passagem');
    for (const a of __cena) a.pause();
  }, back);
  const end = () => js(() => { for (const a of window.__cena || []) if (a.playState !== 'idle') a.finish(); });
  try {
    for (const [width, height] of [[390, 844], [320, 568], [740, 360], [1280, 720]]) {
      const size = width + ' × ' + height + ': ';
      await p.setViewportSize({ width, height });
      await js(() => V.fluxo.visual('encarte'));
      await pick('Janela Aberta');
      await wait(700);
      const rest = await js(() => { const b = document.querySelector('#cd-body [data-offset="0"]').getBoundingClientRect(); return { x: b.x + b.width / 2, w: b.width }; });
      for (const back of [false, true]) {
        const way = size + (back ? 'na volta, ' : '');
        await go(back);
        let s = await at(0, back);
        ok(near(s.lid, 1, .01) && near(s.box.x, rest.x) && near(s.box.w, rest.w), way + 'a caixa começa fechada, no lugar dela: ' + JSON.stringify(s));
        ok(s.inBox === 1 && s.out === 0, way + 'fechada, o disco está dentro dela');
        ok(/^Janela Aberta1\. Manhã de Domingo2\. /.test(s.page), way + 'as faixas por dentro da tampa: ' + s.page);
        // Em pé, no meio da volta, a tampa cresce na direção de quem olha. Ela não chega às abas que estiverem em cima dela.
        for (const ms of [60, 100, 130, 160, 200, 260]) {
          s = await at(ms, back);
          if (s.tabs.right > s.box.left && s.tabs.left < s.box.right) ok(s.top >= s.tabs.bottom - 1, `${way}aos ${ms} ms a tampa passou por baixo das abas: ${s.top} e ${s.tabs.bottom}`);
        }
        s = await at(395, back);
        ok(s.lid < -.8 && s.box.right <= s.wide - 7 && s.box.x > rest.x, way + 'aberta, com a base inteira na tela: ' + JSON.stringify(s));
        s = await at(402, back);
        ok(s.inBox === 0 && s.out === 1 && near(s.disc.x, s.lying.x, 4) && near(s.disc.w, s.lying.w, 4), way + 'o disco que solta é o que estava deitado, no mesmo lugar: ' + JSON.stringify([s.disc, s.lying]));
        s = await at(548, back);
        ok(s.disc.y < s.lying.y - 4 && s.disc.w > s.lying.w * 1.04, way + 'ele sobe e chega mais perto');
        for (const ms of [700, 760, 820]) {
          s = await at(ms, back);
          ok(s.disc.top > -1 && s.disc.right < s.wide + 1, `${way}aos ${ms} ms o disco sai da tela: ` + JSON.stringify(s.disc));
        }
        s = await at(1019, back);
        const tray = await js(() => { const b = document.querySelector('#fx-deck').getBoundingClientRect(); return { x: b.left + b.width / 2, w: b.width }; });
        ok(s.lid > .99 && (back || (near(s.disc.x, tray.x) && near(s.disc.w, tray.w, 3))), way + 'o disco na bandeja, e a caixa já fechada: ' + JSON.stringify([s.disc, tray, s.lid]));
        await end();
        await still(way + 'a cena da caixa');
      }
    }
    // Mexer na estante no meio da volta acaba com a cena: a caixa que se fechava é uma cópia, que ficaria parada na frente.
    await p.setViewportSize({ width: 390, height: 844 });
    await js(() => V.fluxo.encarte.enter());
    await still('ir a Tocando');
    ok(await js(() => { V.fluxo.encarte.leave(); const on = !!document.querySelector('.cd-scene'); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); return on && !document.querySelector('.cd-scene'); }), 'a estante andou com a cena por cima dela');
    await until(() => !document.querySelector('#cd-body.gliding'), null, 'a estante parar');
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
  await js(() => { window.__said = []; new MutationObserver(() => __said.push(document.querySelector('#fx-say').textContent)).observe(document.querySelector('#fx-say'), { childList: true, characterData: true, subtree: true }); });
  const now = await js(() => (void V.player.next(), { old: document.querySelectorAll('#fx-deck > .cd-double').length, say: document.querySelector('#fx-visor').classList.contains('saying'), wide: document.querySelector('#fx-visor').offsetWidth }));
  ok(now.old === 1 && now.say, 'o disco de antes devia sair enquanto o outro entra: ' + JSON.stringify(now));
  await still('a troca do disco');
  ok(await js(() => document.querySelector('.fx-cd .cd-ink').textContent.includes('Café Lunar')), 'o disco novo na bandeja, já impresso');
  await until(() => !document.querySelector('#fx-visor.saying'), null, 'o visor voltar à faixa');
  const said = await js(() => __said.filter(Boolean));
  ok(said[0] === 'Lendo' && /^03 faixas \d:\d\d$/.test(said.at(-1)), 'o visor: ' + said.join(' | '));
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
  await touch('touchMove', c.x + c.width / 2 + 150, y);
  await touch('touchEnd');
  await g.playing('Manhã de Domingo');
  await still('a troca pelo dedo');
  ok(await js(() => !document.querySelector('.fx-cd').style.transform), 'o disco no lugar');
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
  await touch('touchMove', 60, 300);
  await wait(60);
  ok((await middle()).name !== rest.name, 'passando da metade, o CD do meio já é o outro');
  await wait(120);
  await touch('touchEnd');
  await until(() => !document.querySelector('#cd-body.gliding'), null, 'a estante parar');
  const end = await middle();
  ok(Math.abs(end.x - rest.x) < 1 && end.name === 'Horta Dois', 'parada no lugar, no vizinho: ' + JSON.stringify(end));
  ok(await js(() => ![...document.querySelectorAll('#cd-body .cd-case, #cd-body .cd-name')].some((el) => el.style.length)), 'parada, quem põe cada caixa no lugar é o CSS');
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
