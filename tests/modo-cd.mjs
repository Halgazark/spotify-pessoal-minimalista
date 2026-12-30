// Acesso às páginas completas pelo CD. Cada cenário usa uma biblioteca local descartável.
import { start, ok, PC, PHONE } from './navegador.mjs';
const t = await start();
const phone = { ...t.devices[PHONE], viewport: { width: 320, height: 568 } };
const destinations = [
  ['Início', 'inicio'], ['Gêneros e décadas', 'busca'], ['Biblioteca', 'biblioteca'],
  ['Músicas', 'musicas'], ['Artistas', 'artistas'], ['Álbuns', 'albuns'], ['Curtidas', 'curtidas'],
  ['Playlists', 'playlists'], ['Retrospectiva', 'retrospectiva'], ['Equalizador', 'equalizador'], ['Ajustes', 'ajustes'],
];

async function check(name, device) {
  const g = await t.open(name, device);
  const { p, js, step, until, touches } = g;
  const hit = s => (typeof s === 'string' ? p.locator(s) : s)[touches ? 'tap' : 'click']();
  const item = text => hit(p.locator('#layer .menu button').filter({ hasText: text }).first());
  const enter = () => hit('#bar [data-act=fluxo]:visible');
  const back = () => touches ? g.back() : p.keyboard.press('Escape');
  const menu = () => hit('#fx-menu:visible, .cd-nav:visible');
  const page = async label => {
    await menu();
    await item('Navegar');
    await item(label);
    await p.locator('.cd-page .cd-return').waitFor();
  };
  const cd = () => js(() => V.fluxo.on && !V.ui.cdPage && !document.querySelector('#fx').inert && document.querySelector('#app').inert);
  const selected = () => js(() => V.fluxo.encarte.selected()?.title);
  const checkRoute = async v => {
    await until(v => V.ui.route.v === v && !document.querySelector('#app').inert && document.querySelector('#fx').inert, v, v + ' no CD');
    ok(await js(() => V.fluxo.on && V.ui.settings.layout === 'fluxo'), 'mudou a interface em ' + v);
    ok(await js(() => ['.top', '#bar', '#main'].every(sel => {
      const el = document.querySelector(sel);
      return el.scrollWidth <= el.clientWidth + 1;
    })), 'rolagem para o lado em ' + v);
    ok(await p.locator('#back').isEnabled() && await p.locator('#back').isVisible(), 'Voltar em ' + v);
  };

  await step('o player abre o CD, e o menu tem a troca e a importação mesmo com músicas', async () => {
    await js(() => { V.ui.go('artistas'); V.ui.setQuery('Lunar'); });
    await g.album('Café Lunar');
    await g.playing();
    await enter();
    ok(await cd(), 'entrar na Coleção');
    await menu();
    const first = p.locator('.menu button').first();
    ok((await first.innerText()).includes('Interface Clássica') && (await first.boundingBox()).y >= 0, 'troca no topo');
    await item('Adicionar músicas');
    ok(await p.locator('.menu button', { hasText: 'Adicionar pasta' }).isVisible() && await p.locator('.menu button', { hasText: 'Escolher arquivos' }).isVisible(), 'pasta e arquivos');
    await back();
    await hit('#fx-search');
    await hit(p.locator('.cd-find .fx-card').filter({ hasText: 'Maré Mansa' }).first());
    await hit('#cd-caption [data-book=open]');
    await p.locator('#cd-print').waitFor();
  });
  await step('as onze seções, a busca por década e os ajustes não interrompem o player nem perdem a página do encarte', async () => {
    const track = await js(() => V.player.current);
    for (const [label, v] of destinations) {
      await page(label);
      await checkRoute(v);
      if (v === 'busca') {
        await hit(p.locator('#results [data-go=decada]').first());
        await checkRoute('decada');
        await back();
        await checkRoute('busca');
        await p.fill(touches ? '#q2' : '#q', 'Lunar');
        await page('Gêneros e décadas');
        await p.locator('#results [data-go=decada]').first().waitFor();
        ok(await js(() => !V.ui.q), 'a pesquisa anterior não esconde as décadas');
      }
    }
    await hit('.set-list [data-id=backup]');
    ok(await p.locator('#export-btn').isVisible(), 'backup');
    if (touches) await back();
    await hit('.set-list [data-id=sync]');
    ok(await p.locator('#sync-set').isVisible(), 'aparelhos');
    if (touches) await back();
    await hit('.cd-return');
    ok(await cd() && await selected() === 'Maré Mansa' && await p.locator('#cd-print').isVisible(), 'encarte original');
    ok(await js(id => V.player.isPlaying() && V.player.current === id, track), 'a mesma faixa continua tocando');
  });
  await step('Voltar fecha uma camada por vez, inclusive vindo do equalizador da música ou do álbum', async () => {
    await page('Biblioteca');
    await hit('.lib [data-go=musicas]');
    await checkRoute('musicas');
    await back();
    await checkRoute('biblioteca');
    await hit('#back');
    ok(await cd(), 'a seta da primeira página volta ao CD');
    await menu();
    await item('Equalização');
    await hit('.ez-win [data-key=page]');
    await checkRoute('equalizador');
    await back();
    ok(await cd() && await p.locator('#cd-print').isVisible(), 'Voltar deve fechar apenas o equalizador');
  });
  await step('o equalizador completo aberto pela busca aparece na frente e volta direto ao encarte', async () => {
    await hit('#fx-search');
    await hit('.cd-find [data-tab=track]');
    await hit(p.locator('.cd-results [data-more]').first());
    await item('Equalização');
    await hit('.ez-win [data-key=page]');
    await checkRoute('equalizador');
    ok(!await p.locator('#layer .scrim').count(), 'a página ficou atrás de uma janela');
    await back();
    ok(await cd() && await selected() === 'Maré Mansa', 'ficou uma janela na pilha do Voltar');
  });
  await step('a Clássica conserva sua busca e seu histórico e o CD conserva a seleção ao voltar', async () => {
    if (touches) {
      await menu();
      await item('Interface Clássica');
    } else await hit('#fx-classic');
    ok(await js(() => !V.fluxo.on && V.ui.settings.layout === 'classica' && V.ui.route.v === 'busca' && V.ui.q === 'Lunar' && V.ui.hist[V.ui.hi - 1].v === 'artistas'), 'busca anterior');
    await enter();
    ok(await selected() === 'Maré Mansa' && await p.locator('.cd-leaf').isVisible(), 'álbum diferente do que toca');
    await back();
    ok(await cd() && await selected() === 'Maré Mansa' && await p.locator('.cd-name').isVisible(), 'encarte → estante');
    await back();
    ok(await js(() => !V.fluxo.on && V.ui.settings.layout === 'fluxo'), 'saída temporária, sem alterar a preferência');
  });
  await step('navegar a partir de A seguir devolve a fila, e as duas interfaces usam o mesmo player', async () => {
    await enter();
    await hit('#fx-visual');
    await hit('#fx-queue');
    await page('Ajustes');
    await back();
    ok(await cd() && await p.locator('#fx-cards').isVisible(), 'fila preservada');
    if (touches) ok(await js(() => document.querySelector('#fx-seek[role=progressbar]').tabIndex === -1), 'traço informativo');
    await hit('#fx-back');
    ok(await js(() => document.querySelector('#fx-seek[role=slider]').tabIndex === 0), 'controle de posição em Tocando');
    await page('Início');
    await hit('#bar-title');
    ok(await cd() && await js(() => V.fluxo.state().visual === 'tocando'), 'o player da página abre Tocando');
  });
  await step('a troca preserva o filtro de artista e a página de letras, mesmo passando pelos ajustes', async () => {
    await hit('#fx-search');
    await hit('.cd-find [data-tab=artist]');
    await hit(p.locator('.cd-find .fx-card').filter({ hasText: 'Ana Lume' }).first());
    await hit('#cd-caption [data-book=open]');
    await hit('#cd-pages [data-book=lyrics]');
    const title = await p.locator('.cd-leaf h2').textContent();
    await page('Ajustes');
    if (touches) await hit('.set-list [data-id=ui]');
    if (touches) await hit('#ui-set [data-val=classica]');
    else await p.keyboard.press('v');
    ok(await js(() => !V.fluxo.on && !V.ui.cdPage), 'a troca sai também da página');
    await enter();
    ok(await p.locator('#cd-pages [data-book=lyrics]').getAttribute('aria-pressed') === 'true' && await p.locator('.cd-leaf h2').textContent() === title, 'a mesma página');
    await hit('#fx-back');
    ok(await p.locator('#cd-only').isVisible() && await p.locator('#cd-only').textContent() === 'Ana Lume', 'só os CDs da artista');
  });
  await g.close();
}

async function loose() {
  const g = await t.open('sem álbum', phone);
  const { p, js, step, until } = g;
  await step('o menu da coleção vazia também permite navegar e importar músicas', async () => {
    await js(() => {
      window.__sample = [...V.lib.tracks];
      V.lib.tracks.clear();
      V.lib.rebuild();
      V.emit('library');
    });
    await p.locator('.cd-mobile').tap();
    await p.locator('.cd-empty [data-act=add-menu]').waitFor();
    await p.locator('#fx-menu').tap();
    await g.menu('Navegar');
    await g.menu('Ajustes');
    await p.locator('.cd-return').tap();
    await p.locator('.cd-empty [data-act=add-menu]').tap();
    ok(await p.locator('.menu button', { hasText: 'Escolher arquivos' }).isVisible(), 'adicionar com a coleção vazia');
    await g.back();
    await g.back();
    await js(() => { for (const [id, track] of __sample) V.lib.tracks.set(id, track); });
  });
  await step('a lista completa funciona sem digitar e o aviso de importação deixa o campo livre', async () => {
    await js(() => {
      for (const track of V.lib.tracks.values()) track.album = '';
      V.lib.rebuild();
      V.emit('library');
      V.ui.toast('Músicas adicionadas', { ms: 12000 });
    });
    await p.locator('.cd-mobile').tap();
    await p.locator('.cd-empty [data-book=songs]').tap();
    await until(() => document.querySelectorAll('.cd-results .fx-card').length === V.lib.tracks.size, null, 'todas as músicas');
    await p.locator('.cd-find input').tap();
    ok(await js(() => document.activeElement.matches('.cd-find input') && document.querySelector('.cd-ft').scrollWidth <= innerWidth), 'campo e abas acessíveis');
    await p.locator('.cd-results .fx-card').first().tap();
    await g.playing();
    ok(await js(() => V.player.ctx.ids.length === V.lib.tracks.size && V.player.ctx.src.type === 'songs'), 'a próxima também é avulsa');
  });
  await g.close();
}
await Promise.all([check('computador', PC), check('celular', phone), loose()]);
await t.done();
