// As caixas, o encarte e a passagem ao aparelho no Modo CD.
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
await step('Ver CD mantém a posição, pousa na bandeja e volta à coleção depois da pausa', async () => {
  await tap('load');
  ok(await js(id => V.player.current === id && V.player.time() > 5 && V.player.isPlaying(), playing), 'reiniciou');
  await until(() => {
    const disc = document.querySelector('.fx-cd');
    return disc.offsetWidth && !disc.getAnimations({ subtree: true }).length && getComputedStyle(disc).transform === 'none';
  }, null, 'CD assentado na bandeja');
  const timer = await p.locator('.cd-clock').textContent();
  await until(t => document.querySelector('.cd-clock').textContent !== t, timer, 'visor avançar');
  await p.locator('#fx-play').tap();
  await until(() => !V.player.isPlaying() && !document.querySelector('#fx-deck.playing'), null, 'pausa');
  await until(() => getComputedStyle(document.querySelector('.cd-rotor')).transform === 'none'
    && getComputedStyle(document.querySelector('.cd-ink')).opacity === '1', null, 'a impressão volta à posição de leitura');
  ok(await p.locator('#fx-track-number').textContent() === 'Faixa 01 / 03', 'numeração');
  await g.back();
  ok(await title() === album, 'esqueceu a caixa');
});
await step('atalhos diretos, voltar às capas e manusear o disco sem reiniciar a faixa', async () => {
  const tabs = p.locator('.fx-tabs button');
  ok((await tabs.allTextContents()).join('/') === 'Coleção/Tocando', 'só duas opções');
  ok(!await js(() => V.pulso || document.getElementById('fx-pulse')), 'módulo extra ativo');
  const position = await js(() => V.player.time());
  await tap('open');
  await tap('lyrics');
  await tap('shelf');
  ok(await title() === album, 'voltar direto às capas');
  await tabs.nth(1).tap();
  await tabs.nth(1).tap();
  ok(await tabs.nth(1).getAttribute('aria-pressed') === 'true', 'segundo toque ainda no CD');
  ok(await p.locator('#fx-art').isHidden() && (await p.locator('.cd-ink').textContent()).includes(album), 'rótulo no disco, foto na caixa');
  ok(await js(at => !V.player.isPlaying() && V.player.time() === at, position), 'alternar abas alterou o áudio');
  await tabs.first().tap();
  const r = await p.locator('[data-offset="0"] .cd-face').boundingBox();
  const x = r.x + .86 * r.width, y = r.y + r.height / 2;
  await g.swipe(x, y, x + 22, y);
  await p.waitForTimeout(520);
  ok(await title() === album && !await js(() => V.player.isPlaying()), 'arrasto curto não carrega');
  await g.swipe(x, y, x + 42, y);
  await g.playing('Manhã de Domingo');
  ok(await p.locator('.fx-cd').isVisible() && await js(at => V.player.time() >= at, position), 'puxar carrega o disco');
  await g.back();
  await p.touchscreen.tap(x, y);
  await p.waitForSelector('.cd-display');
  ok(await js(() => Math.abs(V.player.time() - +document.querySelector('.cd-clock').textContent.split(':')[1]) < 1.1), 'relógio do visor');
  await g.back();
});
await step('playlist com nome especial, ordem, faixa, pausa e retomada', async () => {
  await tap('playlist');
  ok(await title() === name, 'nome da playlist');
  const stamp = await p.locator('.cd-case[data-offset="0"] .cd-face g[opacity]').innerHTML();
  await tap('open');
  await p.locator('.cd-row').nth(2).tap();
  await until(id => V.player.ctx.src.id === id && V.player.ctx.pos === 2 && V.player.isPlaying(), pl, 'a terceira faixa da playlist');
  await p.locator('.cd-row').nth(2).tap();
  await until(() => !V.player.isPlaying(), null, 'segunda vez pausa');
  await tap('earlier');
  await tap('load');
  await g.playing();
  ok(await js(id => V.player.ctx.src.id === id && V.player.ctx.pos === 2, pl), 'retomada da playlist');
  ok((await p.locator('.cd-ink').textContent()).includes(name), 'playlist impressa como texto');
  ok(await p.locator('.cd-ink g[opacity]').innerHTML() === stamp, 'a playlist conserva a estampa da caixa');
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
  await p.locator('#fx-visual').tap();
  await p.waitForTimeout(200);
  ok(await js(() => {
    const el = document.querySelector('.cd-optic');
    return getComputedStyle(el, '::after').transitionDuration === '0s'
      && getComputedStyle(document.querySelector('.cd-rotor')).transform === 'none'
      && getComputedStyle(document.querySelector('.cd-ink')).opacity === '1'
      && getComputedStyle(document.querySelector('.cd-trace')).opacity === '0';
  }), 'reduzir movimento mantém o rótulo fixo e dispensa a transição do eixo');
  await p.locator('#fx-books').tap();
  await btn('open').press('ArrowRight');
  ok(await title() !== album, 'teclado');
  await btn('open').press('ArrowLeft');
  ok(await title() === album, 'volta pelo teclado');
  for (const [width, height] of [[320,568],[390,805],[600,340],[740,360],[800,1280],[1280,720]]) {
    await p.setViewportSize({ width,height });
    for (const part of ['.cd-actions', '.cd-heading', '.cd-leaf footer']) {
      if (part === '.cd-heading') await tap('open');
      const bad = await js(part => [...document.querySelectorAll(part + ' button, #fx-visual, .cd-nav button, .cd-tools button, #fx-play')].filter(b => {
        const r = b.getBoundingClientRect();
        return r.width && (r.top < -1 || r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || !b.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2)));
      }).map(b => b.outerHTML.slice(0, 90)), part);
      ok(!bad.length, width + ' ' + bad.join(' '));
    }
    await tap('earlier');
  }
});
const sortBy = async name => {
  await tap('sort');
  await p.locator('.menu button').filter({ hasText: name }).tap();
  await p.waitForTimeout(150);
};
const list = p.locator('.cd-result b');
const field = p.locator('.cd-index input');
await step('ordenar por artista reúne os álbuns por ano e preserva a caixa e a faixa', async () => {
  await p.setViewportSize({ width: 390, height: 805 });
  await tap('album');
  const id = await js(() => V.player.current);
  await sortBy('Artista e ano');
  ok(await title() === album, 'mudou de caixa');
  await tap('index');
  ok(await p.locator('.cd-results h3').first().textContent() === 'Ana Lume', 'primeiro artista');
  ok((await list.allTextContents()).slice(0,2).join('/') === 'Noite na Cidade/Janela Aberta', 'ordem dos discos de Ana');
  ok(await p.locator('.cd-result[aria-current] b').textContent() === album, 'caixa marcada');
  await field.fill('não existe');
  ok(await p.locator('.cd-results [role=status]').isVisible(), 'busca vazia');
  await field.fill('ceu 2022');
  ok(await list.count() === 1, 'busca sem acento por duas palavras');
  await list.first().tap();
  await p.waitForSelector('.cd-index', { state: 'hidden' });
  ok(await title() === 'Órbita Baixa' && await js(prev => V.player.current === prev, id), 'a lista só abre a capa');
});
await step('filtro de artista, acesso às letras, troca de música e volta ao lugar de leitura', async () => {
  await tap('artist');
  await field.fill('lume');
  ok((await p.locator('.cd-result').first().textContent()).includes('2 álbuns'), 'total de CDs');
  await field.press('Enter');
  await p.waitForSelector('[data-book=artist].active');
  ok(await title() === 'Noite na Cidade', 'primeiro CD desse artista');
  await tap('index');
  ok(await list.count() === 2, 'a lista respeita o artista');
  await g.back();
  await tap('open');
  await tap('lyrics');
  ok(await btn('lyrics').getAttribute('aria-pressed') === 'true', 'aba Letras');
  await tap('tracks');
  ok(await p.locator('.cd-row').count() === 2, 'aba Faixas');
  await p.locator('.cd-now').tap();
  await p.waitForSelector('.fx-cd');
  const id = await js(() => V.player.current);
  await p.locator('#fx-next').tap();
  await until(prev => V.player.current !== prev, id, 'avançar uma música');
  await g.back();
  ok(await p.locator('.cd-heading h2').textContent() === 'Noite na Cidade', 'Voltar perdeu o encarte');
  ok(await js(() => document.activeElement.dataset.book === 'tracks'), 'foco de volta às faixas');
  await tap('lyrics');
  await p.locator('.cd-now').tap();
  await p.locator('#fx-books').tap();
  ok(await btn('lyrics').getAttribute('aria-pressed') === 'true', 'Coleção perdeu a página da letra');
  await p.locator('#fx-books').tap();
  ok(await title() === 'Noite na Cidade' && await btn('artist').textContent() === 'Ana Lume', 'volta às capas com filtro');
  await tap('artist');
  await tap('index');
  ok(await list.count() === 6, 'limpar filtro');
  await p.locator('.cd-dismiss').tap();
});
await step('ordem por ano e outros critérios não mudam o CD selecionado', async () => {
  const selected = await title();
  await sortBy('Ano mais novo');
  await tap('index');
  ok(await p.locator('.cd-results h3').first().textContent() === '2025' && await list.first().textContent() === album, 'ano decrescente');
  await g.back();
  for (const name of ['Mais tocados', 'Adicionados recentemente', 'Título de A a Z', 'Artista e ano']) {
    await sortBy(name);
    ok(await title() === selected, name);
  }
});
await step('playlists têm sua própria ordem, busca por nome e não mudam a sequência das faixas', async () => {
  const extra = await js(() => {
    const missing = Array.from({ length: 12 }, (_, i) => 'ausente-' + i);
    return V.lib.createPlaylist('A seleção', [...V.lib.tracks.keys()].slice(0, 2).concat(missing)).id;
  });
  const ids = await js(id => V.lib.playlists.get(id).ids.join(','), pl);
  await tap('playlist');
  ok(await btn('artist').isHidden(), 'filtro de álbum nas playlists');
  await tap('index');
  ok(await list.first().textContent() === 'A seleção', 'ordem inicial por nome');
  await g.back();
  await sortBy('Mais faixas');
  await tap('index');
  ok(await list.first().textContent() === name, 'mais faixas primeiro');
  await field.fill('selecao');
  ok((await p.locator('.cd-result').textContent()).includes('2 faixas'), 'só conta as músicas presentes');
  await list.first().tap();
  await p.waitForSelector('.cd-index', { state: 'hidden' });
  ok(await title() === 'A seleção', 'nome da playlist');
  await js(id => V.lib.deletePlaylist(id), extra);
  await until(title => document.querySelector('.cd-name h2')?.textContent === title, name, 'playlist restante');
  ok(await js(id => V.lib.playlists.get(id).ids.join(','), pl) === ids, 'a sequência mudou');
  const saved = await js(() => V.store.kv('sorts', {}));
  ok(saved.cdAlbums === 'artist' && saved.cdPlaylists === 'size', 'ordens guardadas separadamente');
});
await step('a lista grande carrega em partes e a busca alcança as últimas caixas', async () => {
  await js(() => {
    for (let i = 1; i <= 64; i++) {
      const id = 'teste-' + i;
      V.lib.playlists.set(id, { id, name: 'Disco ' + i, ids: [], updated: i, created: i });
    }
  });
  await tap('playlist');
  await tap('index');
  ok(await list.count() === 50, 'primeiro lote');
  await p.locator('.cd-results').evaluate(el => { el.scrollTop = el.scrollHeight; });
  await until(() => document.querySelectorAll('.cd-result').length === 65, null, 'carregar o restante');
  await g.back();
  await tap('index');
  await field.fill('Disco 64');
  await list.first().tap();
  await p.waitForSelector('.cd-index', { state: 'hidden' });
  ok(await title() === 'Disco 64', 'a busca só encontrou as capas já montadas');
  await js(() => { for (let i = 1; i <= 64; i++) V.lib.playlists.delete('teste-' + i); });
  await tap('playlist');
});
await step('uma playlist excluída não deixa o encarte antigo na tela', async () => {
  await tap('playlist');
  await tap('open');
  await js(id => V.lib.deletePlaylist(id), pl);
  await p.waitForSelector('[data-book="new"]');
  ok(!await p.locator('.cd-leaf').count(), 'sobrou o encarte');
});
await step('uma preferência antiga de Pulso abre em Tocando', async () => {
  await js(async () => {
    const settings = await V.store.kv('settings', {});
    await V.store.setKv('settings', { ...settings, layout: 'fluxo', visual: 'cd:pulso' });
  });
  await p.reload();
  await p.waitForSelector('#fx-visual[aria-pressed=true]');
  ok(await js(() => V.ui.settings.sorts.cdAlbums === 'artist' && V.ui.settings.sorts.cdPlaylists === 'size'), 'ordem depois de reabrir');
  ok(await js(() => V.fluxo.state().visual === 'tocando'), 'migração');
});
await g.close();
await t.done();
