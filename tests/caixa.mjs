// Um toque na caixa do CD em destaque, na Coleção do Modo CD, é o mesmo que Ouvir (2.8.12, pedido da pessoa): o CD toca da primeira
// música, ou, se já é o que está no aparelho, a tela só vai para Tocando. O encarte fica no botão dele.
//
//   node tests/caixa.mjs                um minuto; no celular e no computador
import { start, ok, PC, PHONE } from './navegador.mjs';
const t = await start();

async function group(label, opts, sizes) {
  const g = await t.open(label, opts);
  const { p, js, step, until } = g;
  const wait = (ms) => p.waitForTimeout(ms);
  await js(() => {
    window.album = (title) => [...V.lib.albums.values()].find((a) => a.title === title);
    window.caixa = () => document.querySelector('#cd-stack [data-offset="0"]');
    window.na = () => ({ visual: V.ui.settings.visual, toca: V.lib.tracks.get(V.player.current)?.title, de: V.player.ctx?.src.name, encarte: !!document.querySelector('#cd-body .cd-leaf') && !document.querySelector('#fx-book').hidden });
  });
  const say = (x) => JSON.stringify(x);
  const see = () => js(() => na());
  // A caixa parada, e o meio dela na tela.
  const box = async () => {
    await until(() => caixa() && !document.querySelector('#cd-body.gliding') && !document.getAnimations().some((a) => a.id === 'passagem'), null, 'a estante parar');
    const r = await p.locator('#cd-stack [data-offset="0"]').boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const press = async () => {
    const [x, y] = await box();
    await (g.touches ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
  };
  const shelf = (ctx) => js(async (ctx) => {
    if (!V.fluxo.on) {
      V.ui.settings.visual = 'encarte';
      V.fluxo.show(true, { instant: true });
    }
    V.fluxo.encarte.pick(ctx, false);
    await V.u.sleep(60);
  }, ctx);
  const of = (title) => js((t) => 'album:' + album(t).id, title);
  const label0 = () => js(() => caixa().getAttribute('aria-label'));

  await g.album('Maré Mansa', 1);
  await g.playing();
  await step('tocar na caixa põe o CD para tocar, da primeira música, e vai para Tocando, sem abrir o encarte', async () => {
    await shelf(await of('Janela Aberta'));
    ok((await label0()) === 'Ouvir Janela Aberta', 'o nome da caixa: ' + (await label0()));
    await press();
    await until(() => na().visual === 'tocando' && na().de === 'Janela Aberta', null, 'o CD da caixa entrar no aparelho');
    await g.playing('Manhã de Domingo');
    const now = await see();
    ok(!now.encarte && now.toca === 'Manhã de Domingo', say(now));
    await js(() => V.fluxo.back());
    await until(() => na().visual === 'encarte', null, 'Voltar devolver a Coleção');
    ok((await js(() => caixa().dataset.cd)) === (await of('Janela Aberta')) && !(await see()).encarte, 'Voltar devia dar na estante, no mesmo CD');
    ok(await js(() => document.activeElement === caixa()), 'o foco devia voltar para a caixa');
  });
  await step('a caixa do CD que já toca, ou que está em pausa, só leva a Tocando, sem recomeçar', async () => {
    await js(() => V.player.seek(9));
    await until(() => V.player.time() >= 9, null, 'o ponto escolhido');
    await shelf(await of('Janela Aberta'));
    await until(() => caixa().getAttribute('aria-label') === 'Ver no aparelho: Janela Aberta', null, 'o nome da caixa do CD que toca');
    await press();
    await until(() => na().visual === 'tocando', null, 'ir para Tocando');
    ok(await js(() => V.player.time() >= 9 && V.player.isOn()), 'a música recomeçou: ' + (await js(() => V.player.time())));
    await js(() => (V.player.pause(), V.fluxo.back()));
    await until(() => na().visual === 'encarte' && caixa().getAttribute('aria-label') === 'Ouvir Janela Aberta', null, 'em pausa, o nome volta a ser Ouvir');
    await press();
    await until(() => na().visual === 'tocando' && V.player.isPlaying(), null, 'em pausa, a música continuar');
    ok(await js(() => V.player.time() >= 9), 'em pausa, a música recomeçou');
  });
  await step('dois toques depressa valem por um: nada em Tocando se abre nem se esconde com o segundo', async () => {
    for (const title of ['Janela Aberta', 'Café Lunar']) {
      await shelf(await of(title));
      const [x, y] = await box();
      if (g.touches) for (let from = Date.now(), i = 0; i < 2; i++) {
        await g.touch('touchStart', x, y, from + i * 120); // a hora que cada toque diz ter: numa máquina lenta, o ritmo é o mesmo
        await g.touch('touchEnd', 0, 0, from + i * 120 + 30);
        await wait(60);
      } else await p.mouse.dblclick(x, y);
      await until((t) => na().visual === 'tocando' && na().de === t, title, 'ir para Tocando com ' + title);
      await wait(700);
      const now = await js(() => ({ ...na(), ...V.fluxo.state() }));
      ok(now.visual === 'tocando' && !now.idle && !now.whole && !now.encarte && now.de === title, title + ': ' + say(now));
      await g.playing();
    }
  });
  await step('playlists e Curtidas também; numa playlist vazia, a caixa convida a pôr músicas', async () => {
    const id = await js(() => {
      const ids = [...V.lib.tracks.values()].filter((x) => x.title !== 'Manhã de Domingo').slice(3, 7).map((x) => x.id);
      V.lib.toggleLike(ids[2]);
      window.liked = V.lib.tracks.get(ids[2]).title;
      window.first = V.lib.tracks.get(ids[0]).title;
      V.lib.createPlaylist('Sem nada', []);
      return V.lib.createPlaylist('Da viagem', ids).id;
    });
    await shelf('playlist:' + id);
    await press();
    await until(() => na().visual === 'tocando' && na().de === 'Da viagem' && na().toca === first, null, 'a playlist tocar da primeira');
    await g.playing();
    await shelf('liked');
    await press();
    await until(() => na().visual === 'tocando' && V.player.ctx.src.type === 'liked' && na().toca === liked, null, 'Curtidas tocar');
    await g.playing();
    await shelf(await js(() => 'playlist:' + [...V.lib.playlists.values()].find((x) => x.name === 'Sem nada').id));
    ok((await label0()) === 'Adicionar músicas a Sem nada', 'o nome da caixa vazia: ' + (await label0()));
    const was = (await see()).toca;
    await press();
    await until(() => document.querySelector('.scrim'), null, 'abrir a janela de escolher músicas');
    const now = await see();
    ok(now.toca === was && now.visual === 'encarte' && !now.encarte, say(now));
    await js(() => V.ui.closeDialogs());
  });
  await step('com a estante ainda andando, o toque a para na caixa tocada, e a música continua a mesma', async () => {
    await shelf(await of('Café Lunar'));
    await box();
    const was = (await see()).toca;
    const r = await js(async () => {
      // Passa dois CDs e toca na caixa que está no meio do caminho, no instante em que ela passa.
      const key = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      const at = +caixa().dataset.at;
      key(), key();
      for (let i = 0; i < 200 && +caixa().dataset.at !== at + 1; i++) await new Promise(requestAnimationFrame);
      const hit = caixa(), seen = +hit.dataset.at;
      hit.dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch' }));
      for (let i = 0; i < 300 && document.querySelector('#cd-body.gliding'); i++) await new Promise(requestAnimationFrame);
      return { at, seen, end: +caixa().dataset.at };
    });
    const now = await see();
    ok(r.seen === r.at + 1 && r.end === r.seen && now.visual === 'encarte' && now.toca === was, say({ ...r, ...now, was }));
  });
  await step('arrastar a caixa passa os CDs, sem tocar nenhum, mesmo se ela volta para o lugar', async () => {
    const was = (await see()).toca;
    for (const far of [28, 180]) {
      const [x, y] = await box();
      const at = await js(() => +caixa().dataset.at);
      const way = at ? 1 : -1;
      if (g.touches) await g.swipe(x, y, x + way * far, y, { hold: 120 });
      else {
        await p.mouse.move(x, y);
        await p.mouse.down();
        await p.mouse.move(x + way * far, y, { steps: 8 });
        await wait(120);
        await p.mouse.up();
      }
      await wait(400);
      await box();
      const now = await see();
      const to = await js(() => +caixa().dataset.at);
      ok(now.toca === was && now.visual === 'encarte' && !now.encarte && (far < 60 ? to === at : to !== at), `${far} px: ` + say({ ...now, was, at, to }));
    }
  });
  await step('a caixa vizinha só vem para o meio, e quem chegou ao meio já pode tocar', async () => {
    const was = (await see()).toca;
    const next = await js(() => {
      const b = document.querySelector('#cd-stack [data-offset="1"]') || document.querySelector('#cd-stack [data-offset="-1"]');
      b.click();
      return b.dataset.cd;
    });
    await until((cd) => caixa().dataset.cd === cd && !document.querySelector('#cd-body.gliding'), next, 'a vizinha vir para o meio');
    ok((await see()).toca === was && (await see()).visual === 'encarte', 'passar os CDs mexeu no som');
  });
  await step('o encarte continua no botão Encarte, à vista em toda tela, para CDs, playlists e Curtidas', async () => {
    const was = p.viewportSize();
    const bad = [];
    try {
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height });
        for (const ctx of [await of('Maré Mansa'), 'liked', await js(() => 'playlist:' + [...V.lib.playlists.values()].find((x) => x.name === 'Da viagem').id)]) {
          await shelf(ctx);
          await box();
          const r = await p.locator('.cd-actions [data-book="open"]').boundingBox();
          const on = r && (await js(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.textContent, [r.x + r.width / 2, r.y + r.height / 2]));
          if (on !== 'Encarte') { bad.push(`${width}×${height} ${ctx.split(':')[0]}: ${on}`); continue; }
          await p.locator('.cd-actions [data-book="open"]')[g.touches ? 'tap' : 'click']();
          await until(() => na().encarte && document.querySelector('.cd-row'), null, 'o encarte abrir');
          await js(() => V.fluxo.back());
          await until(() => caixa(), null, 'o encarte fechar');
        }
      }
    } finally {
      await p.setViewportSize(was);
    }
    ok(!bad.length, bad.join(' | '));
  });
  await step('pelo teclado, Enter na caixa toca; com menos movimento, o toque também', async () => {
    await shelf(await of('Maré Mansa'));
    await box();
    await js(() => caixa().focus());
    await p.keyboard.press('Enter');
    await until(() => na().visual === 'tocando' && na().de === 'Maré Mansa' && !V.player.waiting, null, 'Enter tocar na hora');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await shelf(await of('Janela Aberta'));
    await press();
    await until(() => na().visual === 'tocando' && na().de === 'Janela Aberta' && !V.player.waiting, null, 'sem movimento, o toque tocar na hora');
    await p.emulateMedia({ reducedMotion: 'no-preference' });
  });
  await g.close();
}

await Promise.all([
  group('celular', { ...t.devices[PHONE] }, [[320, 568], [360, 780], [740, 360], [800, 1280]]),
  group('computador', PC, [[1360, 820], [1024, 600], [1920, 1080]]),
]);
await t.done();
