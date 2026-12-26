// As caixas, o encarte e a passagem ao aparelho de CD no Fluxo.
import { start, ok, PHONE } from './navegador.mjs';
const t = await start();
const g = await t.open('coleção', { ...t.devices[PHONE], viewport: { width: 390, height: 805 } });
const { p, js, step, until } = g;
const btn = a => p.locator('[data-book="' + a + '"]').first();
const tap = async a => {
  await btn(a).tap();
  // Em Android o clique vem depois do touchend, na próxima pintura.
  await p.waitForTimeout(120);
};
const title = () => p.locator('.cd-name h2').textContent();
const album = 'Janela Aberta';
const name = 'Um <CD> & uma playlist';
const pl = await js(n => V.lib.createPlaylist(n, [...V.lib.tracks.keys()].slice(0, 9)).id, name);
await g.album(album, 0);
await g.playing();
await js(() => { V.player.seek(5); V.fluxo.show(true); });
const playing = await js(() => V.player.current);
await step('começa na caixa do álbum que toca, passar as caixas não muda o som', async () => {
  ok(await title() === album, 'capa inicial');
  await g.swipe(290, 245, 65, 245);
  await until(() => document.querySelector('.cd-name h2')?.textContent !== 'Janela Aberta', null, 'próximo CD');
  ok(!await p.locator('.cd-leaf').count(), 'arrasto abriu a caixa');
  await tap('prev');
  await until(a => document.querySelector('.cd-name h2')?.textContent === a, album, 'voltar à caixa');
  ok(await title() === album && await js(id => V.player.current === id && V.player.time() > 5, playing), 'a música mudou');
});
await step('abre, lê e folheia sem trocar a música. Voltar fecha uma página por vez', async () => {
  await tap('open');
  ok(await p.locator('.cd-row').count() === 3, 'faixas');
  await tap('lyrics');
  await until(() => document.querySelector('.cd-words')?.textContent.includes('O café já passou'), null, 'letra');
  await g.swipe(280, 260, 64, 260);
  await until(() => document.querySelector('.cd-heading h2')?.textContent === 'Café na Varanda', null, 'passar a página');
  ok(await p.locator('.cd-heading h2').textContent() === 'Café na Varanda', 'folhear');
  ok(await js(id => V.player.current === id, playing), 'troca durante leitura');
  await g.back();
  ok(await p.locator('.cd-row').count() === 3, 'voltar ao índice');
  await g.back();
  ok(await title() === album, 'voltar à capa');
});
await step('Ver CD mantém a posição, gira, pausa e retorna à coleção', async () => {
  await tap('load');
  ok(await js(id => V.player.current === id && V.player.time() > 5 && V.player.isPlaying(), playing), 'reiniciou');
  await until(() => getComputedStyle(document.querySelector('#fx-art')).animationPlayState === 'running', null, 'CD girar');
  await p.locator('#fx-play').tap();
  await until(() => getComputedStyle(document.querySelector('#fx-art')).animationPlayState === 'paused', null, 'CD parar');
  ok(await p.locator('#fx-track-number').textContent() === 'Faixa 01 / 03', 'numeração');
  await g.back();
  ok(await title() === album, 'esqueceu a caixa');
});
await step('playlist com nome especial, ordem, faixa, pausa e retomada', async () => {
  await tap('playlist');
  ok(await title() === name, 'nome da playlist');
  await tap('open');
  await p.locator('.cd-row').nth(2).tap();
  await until(id => V.player.ctx.src.id === id && V.player.ctx.pos === 2 && V.player.isPlaying(), pl, 'a terceira faixa da playlist');
  await p.locator('.cd-row').nth(2).tap();
  await until(() => !V.player.isPlaying(), null, 'segunda vez pausa');
  await tap('earlier');
  await tap('load');
  await g.playing();
  ok(await js(id => V.player.ctx.src.id === id && V.player.ctx.pos === 2, pl), 'retomada da playlist');
  await p.locator('#fx-books').tap();
  ok(await title() === name, 'a playlist tocando');
});
await step('a fila volta à coleção e a busca abre o encarte encontrado', async () => {
  await tap('queue');
  await p.waitForSelector('#fx.open');
  await g.back();
  await tap('search');
  await p.locator('#fx-q').fill('janela aberta');
  await p.locator('#fx-cards [data-menu^="album:"]').first().tap();
  await p.waitForSelector('.cd-leaf');
  ok(await p.locator('.cd-heading h2').textContent() === album, 'álbum da busca');
  await g.back();
});
await step('setas e movimento reduzido, em telas pequenas, deitadas e grandes', async () => {
  await p.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' });
  await btn('open').press('ArrowRight');
  ok(await title() !== album, 'teclado');
  await btn('open').press('ArrowLeft');
  ok(await title() === album, 'volta pelo teclado');
  for (const [width, height] of [[320,568],[390,805],[740,360],[800,1280],[1280,720]]) {
    await p.setViewportSize({ width,height });
    for (const part of ['.cd-actions', '.cd-heading', '.cd-leaf footer']) {
      if (part === '.cd-heading') await tap('open');
      const bad = await js(part => [...document.querySelectorAll(part + ' button, #fx-visual, .cd-nav button, #fx-play')].filter(b => {
        const r = b.getBoundingClientRect();
        return r.width && (r.top < -1 || r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || !b.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2)));
      }).map(b => b.outerHTML.slice(0, 90)), part);
      ok(!bad.length, width + ' ' + bad.join(' '));
    }
    await tap('earlier');
  }
});
await step('uma playlist excluída não deixa o encarte antigo na tela', async () => {
  await tap('playlist');
  await tap('open');
  await js(id => V.lib.deletePlaylist(id), pl);
  await p.waitForSelector('[data-book="new"]');
  ok(!await p.locator('.cd-leaf').count(), 'sobrou o encarte');
});
await g.close();
await t.done();
