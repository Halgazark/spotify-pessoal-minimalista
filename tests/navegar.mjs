// As telas e o caminho entre elas (1.9.1), no computador e num celular Android emulado, com as músicas de exemplo.
//
//   node tests/navegar.mjs
//
// O que ele guarda: em cada tela, um título só para o leitor de tela e um nome só à vista; a seta de voltar do
// celular, que sempre leva a algum lugar, mesmo numa tela aberta direto; a ordem das listas, em botões lado a lado no
// computador e num menu no celular; os atalhos da Biblioteca com a conta de cada um; o + só onde ele é usado; o clique
// no campo de busca; e os menus, que não repetem o que já está à vista nem levam para a tela em que a pessoa está.

import { start, ok, PC, PHONE } from './navegador.mjs';

const t = await start();

const labels = (g) => g.js(() => [...document.querySelectorAll('#layer .menu button > span:first-of-type')].map((s) => s.textContent));
const shut = async (g) => {
  await g.js(() => V.ui.closeMenu());
  await g.until(() => !document.querySelector('.menu'), null, 'o menu fechar');
};
// Todas as telas, com um exemplo de cada tela de detalhe.
const routes = (g) =>
  g.js(() => {
    const L = V.lib;
    const first = (m) => [...m.keys()][0];
    return ['inicio', 'busca', 'albuns', 'artistas', 'musicas', 'curtidas', 'playlists', 'retrospectiva', 'equalizador', 'ajustes', 'mix', { v: 'album', id: first(L.albums) }, { v: 'artista', id: first(L.artists) }, { v: 'playlist', id: first(L.playlists) }, { v: 'genero', id: first(L.genres) }, { v: 'decada', id: first(L.decades) }, { v: 'album', id: 'saiu' }].map((r) => (typeof r === 'string' ? { v: r } : r));
  });
const seed = (g) =>
  g.js(() => {
    const ids = [...V.lib.tracks.keys()];
    V.lib.createPlaylist('Domingo', ids.slice(0, 4));
    V.lib.createPlaylist('Para correr', ids.slice(3, 9));
    for (const id of ids.slice(0, 3)) V.lib.toggleLike(id, true);
  });
// Onde o nome da tela aparece: na barra do alto (celular) e no título da página.
const names = (g, r) =>
  g.js(async (r) => {
    V.ui.go(r);
    await new Promise((f) => setTimeout(f, 320)); // a barra do alto troca de nome em 0,2 s
    const seen = (el) => {
      const b = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.5 && b.width > 1 && b.bottom > 0 && b.top < innerHeight;
    };
    const h1 = [...document.querySelectorAll('h1')];
    const bar = document.querySelector('#top-title');
    return { h1: h1.map((h) => h.textContent.trim()), bar: seen(bar) ? bar.textContent.trim() : '', page: h1.filter(seen).length };
  }, r);

async function computador() {
  const g = await t.open('computador', PC);
  const { p, js, until, step } = g;
  await seed(g);

  await step('cada tela tem um título só, com o nome dela', async () => {
    const bad = [];
    for (const r of await routes(g)) {
      const x = await names(g, r);
      if (x.h1.length !== 1 || !x.h1[0] || x.bar) bad.push(r.v + ': ' + JSON.stringify(x));
    }
    ok(!bad.length, bad.join(' | '));
  });

  await step('a barra lateral não repete a busca, e o título “Suas playlists” abre todas', async () => {
    const shown = () => js(() => [...document.querySelectorAll('.side [data-nav]')].filter((a) => a.offsetParent).map((a) => a.dataset.nav));
    ok(!(await shown()).includes('busca'), 'o campo de busca já está no alto: ' + (await shown()));
    ok((await shown()).filter((x) => x === 'playlists').length === 1, 'um caminho só para as playlists: ' + (await shown()));
    await js(() => V.ui.go('inicio'));
    await p.click('.side a.side-h');
    await until(() => V.ui.route.v === 'playlists' && document.querySelector('.side a.side-h').getAttribute('aria-current') === 'page', null, 'abrir as playlists e marcar o título');
    // Com a barra estreita, só de ícones, os títulos somem: o caminho é o ícone.
    await p.setViewportSize({ width: 900, height: 820 });
    ok((await shown()).filter((x) => x === 'playlists').length === 1 && (await p.locator('.side .rail').isVisible()), 'na barra estreita, o ícone das playlists: ' + (await shown()));
    await p.setViewportSize(PC.viewport);
  });

  await step('um clique no campo de busca já mostra os gêneros e as décadas, e Voltar devolve a tela de antes', async () => {
    await p.click('.side [data-nav="albuns"]');
    await p.click('#q');
    await until(() => V.ui.route.v === 'busca' && document.querySelector('.genres .genre'), null, 'os gêneros aparecerem');
    ok(await js(() => document.activeElement.id === 'q'), 'o campo devia continuar com o foco');
    await p.keyboard.type('lume');
    await until(() => document.querySelector('#results .best'), null, 'o melhor resultado aparecer');
    await p.click('#back');
    await until(() => V.ui.route.v === 'albuns', null, 'voltar aos álbuns com um clique');
    // O que a busca achou continua lá, e o atalho leva ao mesmo lugar.
    await js(() => document.activeElement.blur());
    await p.keyboard.press('Control+k');
    await until(() => V.ui.route.v === 'busca' && document.activeElement.id === 'q' && document.querySelector('#results .best'), null, 'Ctrl + K abrir a busca com o resultado de antes');
    await p.fill('#q', '');
    await until(() => document.querySelector('.genres .genre'), null, 'os gêneros voltarem');
  });

  await step('a ordem das listas são botões lado a lado', async () => {
    await js(() => V.ui.go('albuns'));
    ok((await p.locator('.sorts').isVisible()) && !(await p.locator('.sort-b').isVisible()), 'os botões, e não o menu do celular');
    await p.locator('.sorts .chip', { hasText: 'A–Z' }).click();
    await until(() => { const l = [...document.querySelectorAll('#view .card .c-t')].map((x) => x.textContent); return l.length > 3 && l.join() === [...l].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(); }, null, 'os álbuns em ordem de título');
  });

  await step('na página de um álbum, o menu não oferece o próprio álbum; na de um artista, não oferece o próprio artista', async () => {
    const open = async (r) => {
      await js((r) => V.ui.go(r), r);
      const row = p.locator('#view .tl .tr').first();
      await row.hover();
      await row.locator('.mo').click();
      const l = await labels(g);
      await shut(g);
      return l;
    };
    const id = await js(() => [...V.lib.tracks.values()].find((x) => V.lib.artistsOf(x).length === 1).id);
    const at = await js((id) => ({ album: V.lib.albumOf.get(id), artist: V.ui.artistId(V.lib.artistsOf(V.lib.tracks.get(id))[0]) }), id);
    const album = await open({ v: 'album', id: at.album });
    ok(!album.includes('Ir para o álbum') && album.some((x) => /^Ir para o artista/.test(x)), 'no álbum: ' + album);
    const artist = await open({ v: 'artista', id: at.artist });
    ok(artist.includes('Ir para o álbum') && !artist.includes('Ir para o artista'), 'no artista: ' + artist);
    const all = await open({ v: 'musicas' });
    ok(['Tocar', 'Tocar a seguir', 'Adicionar à fila', 'Adicionar à playlist', 'Ir para o álbum'].every((x) => all.includes(x)), 'nas músicas: ' + all);
  });

  await step('o ⋯ da música que está tocando não repete os botões que já estão à vista', async () => {
    await js(() => V.player.playContext([...V.lib.tracks.keys()].slice(0, 3), 0, null));
    await g.playing();
    await js(() => V.ui.openNp());
    await p.click('#np [data-act="np-menu"]');
    const l = await labels(g);
    await shut(g);
    await js(() => V.ui.closeNp());
    const twice = ['Tocar', 'Tocar a seguir', 'Adicionar à fila', 'Adicionar à playlist', 'Curtir', 'Descurtir', 'Selecionar', 'Detalhes do arquivo'].filter((x) => l.includes(x));
    ok(!twice.length && l.includes('Equalização…') && l.includes('Ir para o álbum') && l.includes('Remover da biblioteca'), 'o menu: ' + l);
  });

  await step('“Ver atalhos”, em Ajustes, abre a lista, e o foco volta para o botão', async () => {
    await p.click('.side [data-nav="ajustes"]');
    await p.click('[data-act="keys"]');
    await p.waitForSelector('.dlg h2:text-is("Atalhos de teclado")');
    await p.keyboard.press('Escape');
    await until(() => !document.querySelector('.dlg') && document.activeElement.dataset.act === 'keys', null, 'o foco voltar');
  });
  await g.close();
}

async function celular() {
  const g = await t.open('celular', PHONE);
  const { p, js, until, step } = g;
  await seed(g);

  await step('cada tela tem um título só, e o nome dela aparece uma vez', async () => {
    const bad = [];
    for (const r of [...(await routes(g)), { v: 'biblioteca' }]) {
      const x = await names(g, r);
      if (x.h1.length !== 1 || !x.h1[0] || (x.bar ? 1 : 0) + x.page !== 1) bad.push(r.v + ': ' + JSON.stringify(x));
    }
    ok(!bad.length, bad.join(' | '));
  });

  await step('na página de um álbum, o nome entra na barra do alto quando o de baixo sai da tela', async () => {
    await js(() => V.ui.go({ v: 'playlist', id: V.lib.createPlaylist('Todas', [...V.lib.tracks.keys()]).id }));
    const bar = () => js(() => ({ name: getComputedStyle(document.querySelector('#top-title')).visibility === 'visible', color: getComputedStyle(document.querySelector('.top')).backgroundColor, on: document.querySelector('.top').classList.contains('on-hero') }));
    await until(() => getComputedStyle(document.querySelector('#top-title')).visibility === 'hidden', null, 'com o cabeçalho à vista, a barra não repetir o nome');
    const a = await bar();
    ok(a.on && !a.name, 'no alto da página: ' + JSON.stringify(a));
    await js(() => document.querySelector('#main').scrollTo(0, 600));
    await until(() => !document.querySelector('.top').classList.contains('on-hero') && getComputedStyle(document.querySelector('#top-title')).opacity === '1', null, 'o nome entrar na barra');
    const b = await bar();
    ok(b.name && b.color !== a.color, 'rolada: ' + JSON.stringify([a, b]));
    await js(() => document.querySelector('#main').scrollTo(0, 0));
    await until(() => document.querySelector('.top').classList.contains('on-hero'), null, 'a barra voltar a ser parte do cabeçalho');
  });

  const back = p.locator('#back');
  await step('a seta de voltar: nas quatro abas não aparece; numa tela aberta direto, leva à aba dela', async () => {
    const seen = {};
    for (const v of ['inicio', 'busca', 'biblioteca', 'ajustes', 'albuns', 'curtidas', 'equalizador', 'retrospectiva']) {
      await js((v) => V.ui.go(v), v);
      seen[v] = await back.isVisible();
    }
    ok(JSON.stringify(seen) === JSON.stringify({ inicio: false, busca: false, biblioteca: false, ajustes: false, albuns: true, curtidas: true, equalizador: true, retrospectiva: true }), JSON.stringify(seen));
    for (const [v, up] of [['albuns', 'biblioteca'], ['curtidas', 'biblioteca'], ['equalizador', 'ajustes']]) {
      await js((v) => V.ui.go(v), v);
      await until((v) => location.hash === '#' + v, v, 'o endereço mudar');
      await p.reload();
      await p.waitForSelector('html.ready');
      ok(await js((v) => V.ui.route.v === v && V.ui.hi === 0, v), 'reaberta em ' + v + ', sem tela anterior');
      await back.tap();
      await until((up) => V.ui.route.v === up, up, `de ${v}, voltar levar a ${up}`);
      ok(await js(() => V.ui.hist.length === 1), 'voltar não devia empilhar telas');
    }
    // Com uma tela anterior, é ela que volta.
    await js(() => (V.ui.go('inicio'), V.ui.go({ v: 'album', id: [...V.lib.albums.keys()][0] })));
    await back.tap();
    await until(() => V.ui.route.v === 'inicio', null, 'voltar ao Início, de onde o álbum foi aberto');
  });

  await step('a ordem das listas é um botão com a ordem de agora, que abre as outras', async () => {
    await js(() => V.ui.go('albuns'));
    const b = p.locator('.sort-b');
    ok((await b.innerText()).trim() === 'Recentes' && !(await p.locator('.sorts').isVisible()), 'o botão: ' + (await b.innerText()));
    await b.tap();
    const on = await js(() => [...document.querySelectorAll('.menu [aria-checked="true"]')].map((x) => x.textContent.trim()).join());
    ok((await labels(g)).join() === 'Recentes,A–Z,Artista,Ano,Mais tocados' && on === 'Recentes', `${await labels(g)} · marcada: ${on}`);
    await g.menu('A–Z');
    await until(() => document.querySelector('.sort-b').innerText.trim() === 'A–Z', null, 'o botão dizer a ordem nova');
    ok(await js(() => { const l = [...document.querySelectorAll('#view .card .c-t')].map((x) => x.textContent); return l.length > 3 && l.join() === [...l].sort((a, b) => a.localeCompare(b, 'pt-BR')).join(); }), 'os álbuns em ordem de título');
    ok(await js(() => document.activeElement.classList.contains('sort-b')), 'o foco devia voltar ao botão');
  });

  await step('a Biblioteca tem um atalho para cada parte, com a conta, e as playlists uma a uma', async () => {
    await js(() => V.ui.go('biblioteca'));
    const got = await js(() => [...document.querySelectorAll('.lib .start')].map((b) => `${b.querySelector('span').textContent} ${(b.querySelector('i') || { textContent: '' }).textContent}`.trim()));
    const want = await js(() => { const s = V.lib.stats(); return ['Curtidas 3', 'Álbuns ' + s.albums, 'Artistas ' + s.artists, 'Músicas ' + s.tracks, 'Retrospectiva']; });
    ok(got.join() === want.join(), got.join());
    const list = await js(() => [...document.querySelectorAll('.lib-list .nm')].map((b) => b.textContent).join());
    ok(list === 'Nova playlist,Todas,Para correr,Domingo' || list === 'Nova playlist,Todas,Domingo,Para correr', 'as playlists: ' + list);
    for (const [name, v] of [['Álbuns', 'albuns'], ['Retrospectiva', 'retrospectiva']]) {
      await p.locator('.lib .start', { hasText: name }).tap();
      await until((v) => V.ui.route.v === v, v, 'abrir ' + name);
      ok((await p.locator('.tabs [data-nav="biblioteca"].on').count()) === 1, 'a aba Biblioteca devia ficar acesa');
      await back.tap();
      await until(() => V.ui.route.v === 'biblioteca', null, 'voltar à Biblioteca');
    }
  });

  await step('o + de adicionar músicas fica só na Biblioteca, e o menu dele não fala em arrastar', async () => {
    const seen = [];
    for (const v of ['inicio', 'busca', 'albuns', 'curtidas', 'ajustes', 'biblioteca']) {
      await js((v) => V.ui.go(v), v);
      if (await p.locator('#add-btn').isVisible()) seen.push(v);
    }
    ok(seen.join() === 'biblioteca', 'aparece em: ' + seen);
    await p.locator('#add-btn').tap();
    ok(!/arraste/i.test(await p.locator('.menu').innerText()), 'não há mouse no celular');
    await shut(g);
  });
  await g.close();
}

await Promise.all([computador(), celular()]);
await t.done();
