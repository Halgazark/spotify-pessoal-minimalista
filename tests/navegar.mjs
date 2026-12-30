// As telas e o caminho entre elas (1.9.1 e 1.9.2), no computador e num celular Android emulado, com as músicas de exemplo.
//
//   node tests/navegar.mjs
//
// O que ele guarda: em cada tela, um título só para o leitor de tela e um nome só à vista; a seta de voltar do
// celular, que sempre leva a algum lugar, mesmo numa tela aberta direto; a ordem das listas, em botões lado a lado no
// computador e num menu no celular; os atalhos da Biblioteca com a conta de cada um; o + só onde ele é usado; o clique
// no campo de busca; os menus, que não repetem o que já está à vista nem levam para a tela em que a pessoa está; a
// barra do player, em que a capa abre "Tocando agora" e nada passa por cima de nada, em nenhuma largura; os gêneros,
// em cartões neutros, com a mesma cor em todos os lugares; no celular (2.3), a resposta do cartão e da linha ao dedo e
// quantas músicas já aparecem ao abrir um álbum; e a capa que viaja de uma tela para outra (2.3, js/viagem.js).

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
// Os cartões de gênero e década à vista em Buscar: o fundo, a conta e o que o leitor de tela diz.
const tiles = (g) =>
  g.js(() => {
    V.ui.go('busca');
    const all = (kind) => (kind === 'genero' ? V.lib.genres : V.lib.decades);
    return [...document.querySelectorAll('.genres .genre')].map((b) => {
      const x = [...all(b.dataset.go).values()].find((y) => String(y.id) === b.dataset.id);
      const i = b.querySelector('i');
      const span = b.querySelector('span');
      const r = b.getBoundingClientRect();
      return { name: x.name, n: x.tracks.length, text: span.textContent, count: i && i.offsetWidth ? i.textContent : '', label: b.getAttribute('aria-label') || '', bg: getComputedStyle(b).backgroundColor, x: Math.round(r.x), w: r.width, h: r.height, cut: span.scrollHeight > span.clientHeight + 1 || span.scrollWidth > span.clientWidth + 1 };
    });
  });
const spoken = (x) => `${x.name}, ${x.n} ${x.n === 1 ? 'música' : 'músicas'}`;
// Onde o nome da tela aparece: na barra do alto (celular) e no título da página.
const names = (g, r) =>
  g.js(async (r) => {
    V.ui.go(r);
    await new Promise((f) => setTimeout(f, 320)); // a barra do alto troca de nome em 0,2 s, e numa máquina ocupada em mais
    await Promise.all(document.querySelector('.top').getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {})));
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
    const twice = ['Tocar', 'Tocar a seguir', 'Adicionar à fila', 'Adicionar à playlist', 'Curtir', 'Descurtir', 'Selecionar', 'Compartilhar trecho…', 'Detalhes do arquivo'].filter((x) => l.includes(x));
    ok(!twice.length && l.includes('Equalização…') && l.includes('Ir para o álbum') && l.includes('Remover da biblioteca'), 'o menu: ' + l);
  });

  await step('a capa do player abre “Tocando agora” e mostra isso com o mouse em cima; nenhum outro botão da barra faz o mesmo', async () => {
    ok((await p.locator('.bar-side [data-act="open-np"]').count()) === 0, 'os botões da direita não deviam repetir o que a capa faz');
    const art = p.locator('.bar-art');
    const sign = (o, msg) => until((o) => getComputedStyle(document.querySelector('.bar-art > .ic')).opacity === o, o, msg);
    const open = (yes, msg) => until((yes) => document.querySelector('#np').hidden !== yes, yes, msg);
    await p.mouse.move(700, 300);
    await sign('0', 'a capa aparecer inteira');
    await art.hover();
    await sign('1', 'com o mouse em cima, a capa mostrar que abre');
    ok(/\(F\)/.test(await art.getAttribute('title')), 'a dica devia dizer a tecla: ' + (await art.getAttribute('title')));
    await art.click();
    await open(true, 'a capa abrir “Tocando agora”');
    await p.keyboard.press('f');
    await open(false, 'F fechar');
    ok(await js(() => document.activeElement.matches('.bar-art')), 'o foco devia voltar para a capa');
    await p.mouse.move(700, 300);
    await sign('0', 'a capa voltar a aparecer inteira depois de fechar');
    await p.keyboard.press('f');
    await open(true, 'F abrir');
    await p.keyboard.press('Escape');
    await open(false, 'Esc fechar');
    await js(() => document.activeElement.blur());
  });

  await step('na barra do player, nenhum botão passa por cima do tempo da música, de 760 a 1920 px', async () => {
    // Um nome comprido, para a coluna da esquerda também ficar cheia.
    const name = await js(() => { const b = document.querySelector('#bar-title'); const was = b.textContent; b.textContent = 'Um nome de música bem mais comprido do que o lugar que existe para ele'; return was; });
    const bad = [];
    for (const width of [760, 800, 899, 900, 999, 1000, 1040, 1100, 1199, 1200, 1239, 1240, 1246, 1280, 1360, 1440, 1600, 1920]) {
      await p.setViewportSize({ width, height: 820 });
      const x = await js(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        const shown = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetWidth).map((e) => e.getBoundingClientRect());
        return {
          left: Math.round(box('#t-cur').left - Math.max(...shown('.bar-now > *').map((r) => r.right))),
          right: Math.round(Math.min(...shown('.bar-side > *').map((r) => r.left)) - box('#t-dur').right),
          end: Math.round(innerWidth - Math.max(...shown('.bar-side > *').map((r) => r.right))),
          name: Math.round(box('#bar-title').width),
        };
      });
      if (x.left < 8 || x.right < 8 || x.end < 8 || x.name < 60) bad.push(`${width} px: ${JSON.stringify(x)}`);
    }
    await p.setViewportSize(PC.viewport);
    await js((name) => (document.querySelector('#bar-title').textContent = name), name);
    ok(!bad.length, bad.join(' | '));
  });

  await step('os gêneros são cartões neutros, com a conta, e cada um tem a mesma cor em Buscar, na página dele e no Início', async () => {
    const all = await tiles(g);
    ok(all.length === 7, 'esperava 5 gêneros e 2 décadas: ' + all.length);
    const bad = all.filter((x) => x.text !== x.name || x.count !== String(x.n) || x.label !== spoken(x) || x.cut || x.h < 44);
    ok(!bad.length, 'nome, conta e texto: ' + JSON.stringify(bad));
    const bg = await js(() => { const d = document.body.appendChild(document.createElement('div')); d.style.background = 'var(--panel)'; const c = getComputedStyle(d).backgroundColor; d.remove(); return c; });
    ok(all.every((x) => x.bg === bg), `o fundo de todos devia ser ${bg}: ${[...new Set(all.map((x) => x.bg))]}`);
    const hue = (sel) => js((sel) => { const e = document.querySelector(sel); return e ? e.style.getPropertyValue('--h').trim() : 'nada em ' + sel; }, sel);
    for (const kind of ['genero', 'decada']) {
      const id = await js((kind) => {
        const [type, m] = kind === 'genero' ? ['genre', V.lib.genres] : ['decade', V.lib.decades];
        const x = [...m.values()][0];
        V.lib.history = [{ id: x.tracks[0], at: Date.now(), src: { type, id: x.id, name: x.name } }];
        V.ui.go('busca');
        return String(x.id);
      }, kind);
      const at = { busca: await hue(`.genre[data-go="${kind}"][data-id="${id}"]`) };
      await p.locator(`.genre[data-go="${kind}"][data-id="${id}"]`).click();
      await until((k) => V.ui.route.v === k, kind, 'o cartão abrir a página dele');
      at.pagina = await hue('.hero');
      await js(() => V.ui.go('inicio'));
      at.inicio = await hue('.shelf .card .mix-art');
      ok(/^\d+$/.test(at.busca) && new Set(Object.values(at)).size === 1, `${kind}: ${JSON.stringify(at)}`);
    }
  });

  await step('nas abas, as setas do teclado vão para a vizinha; depois de um clique, continuam a andar na música', async () => {
    // Onde está o foco, e a aba escolhida: devem ser a mesma.
    const tab = (list) => js((list) => {
      const all = [...document.querySelectorAll(list + ' [role="tab"]')];
      const on = all.findIndex((x) => x.getAttribute('aria-selected') === 'true');
      return { n: all.length, on, focus: all.indexOf(document.activeElement) };
    }, list);
    const walk = async (list, where) => {
      const { n } = await tab(list);
      ok(n > 1, where + ': sem abas');
      await p.keyboard.press('Tab'); // o foco chega pelo teclado
      await p.locator(list + ' [role="tab"][aria-selected="true"]').focus();
      for (const [key, to] of [['Home', 0], ['ArrowRight', 1], ['End', n - 1], ['ArrowRight', 0], ['ArrowLeft', n - 1], ['ArrowLeft', (2 * n - 2) % n]]) {
        await p.keyboard.press(key);
        const is = await tab(list);
        ok(is.on === to && is.focus === to, `${where}, ${key}: devia ir para a aba ${to}: ${JSON.stringify(is)}`);
      }
    };
    await js(() => (V.player.pause(), V.player.seek(2)));
    await p.keyboard.press('f');
    await until(() => !document.querySelector('#np').hidden, null, 'F abrir');
    const at = await js(() => V.player.time());
    await walk('#np', '“Tocando agora”');
    ok(Math.abs((await js(() => V.player.time())) - at) < 0.3, 'as setas nas abas andaram na música');
    await p.click('#np #tab-cover');
    await p.keyboard.press('ArrowRight');
    ok((await js(() => V.player.time())) > at + 4, 'depois de um clique na aba, a seta devia andar na música');
    await p.keyboard.press('Escape');
    await until(() => document.querySelector('#np').hidden, null, 'Esc fechar');
    await js(async () => {
      await V.eq.commit(V.curvas.lines('curva rock = +4 +3 +1 0 -1 0 +1 +2 +3 +3\nVários | * | rock'), 'colar');
      V.ui.go('equalizador');
    });
    await walk('#ez', 'equalizador');
    await js(() => V.eq.commit([], 'excluir'));
  });

  await step('uma pergunta diz o texto dela junto com o título, e quem já tem um texto só para o leitor de tela fica com ele', async () => {
    void js(() => void V.ui.confirmDlg('Excluir a playlist?', 'As músicas <b> continuam na biblioteca.', 'Excluir', true));
    await p.waitForSelector('.dlg');
    const said = () => js(() => {
      const d = document.querySelector('.dlg');
      const id = d.getAttribute('aria-describedby');
      return { text: id ? document.getElementById(id)?.textContent : null, ids: new Set([...document.querySelectorAll('[id]')].map((x) => x.id)).size === document.querySelectorAll('[id]').length };
    });
    const a = await said();
    ok(a.text === 'As músicas <b> continuam na biblioteca.' && a.ids, JSON.stringify(a));
    await p.keyboard.press('Escape');
    await until(() => !document.querySelector('.dlg'), null, 'a pergunta fechar');
  });

  await step('“Ver atalhos”, em Ajustes, abre a lista, e o foco volta para o botão', async () => {
    await p.click('.side [data-nav="ajustes"]');
    await p.click('.set-list [data-id=about]');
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
    // O Voltar do Android faz o mesmo que a seta. Na aba, ele sai da Trilha: não há mais nada aqui para ele.
    await js(() => V.ui.go('curtidas'));
    await until(() => location.hash === '#curtidas', null, 'o endereço mudar');
    await p.reload();
    await p.waitForSelector('html.ready');
    await g.back();
    ok(await js(() => V.ui.route.v === 'biblioteca' && V.ui.hist.length === 1), 'o Voltar do Android devia levar à aba: ' + (await js(() => V.ui.route.v)));
    ok(!(await js(() => V.ui.goBack())), 'na aba, o Voltar é do sistema');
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

  await step('os gêneros, em duas colunas: só o nome à vista, inteiro, e a conta para o leitor de tela', async () => {
    const all = await tiles(g);
    ok(all.length === 7 && new Set(all.map((x) => x.x)).size === 2, 'sete cartões em duas colunas: ' + JSON.stringify(all.map((x) => x.x)));
    ok(new Set(all.map((x) => x.bg)).size === 1, 'um fundo só: ' + [...new Set(all.map((x) => x.bg))]);
    const bad = all.filter((x) => x.text !== x.name || x.count || x.label !== spoken(x) || x.cut || x.h < 44);
    ok(!bad.length, JSON.stringify(bad));
  });

  await step('o cartão e a linha da música respondem ao dedo parado, antes de a tela mudar; rolar não acende nada', async () => {
    await js(() => V.ui.go('albuns'));
    const b = await p.locator('#view .card').first().boundingBox();
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await g.touch('touchStart', x, y);
    await until(() => { const c = document.querySelector('#view .card.press'); return c && +getComputedStyle(c).opacity < 0.75 && getComputedStyle(c).transform.startsWith('matrix(0.95'); }, null, 'o cartão encolher e escurecer com o dedo parado');
    ok(await js(() => V.ui.route.v === 'albuns'), 'a tela só muda ao soltar');
    await g.touch('touchEnd');
    await until(() => V.ui.route.v === 'album', null, 'soltar abrir o álbum');
    // O resto com toques montados aqui: quanto o dedo espera não depende de quanto o computador está ocupado.
    const got = await js(async () => {
      const wait = (ms) => new Promise((f) => setTimeout(f, ms));
      const touch = (type, el, dy = 0) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [new Touch({ identifier: 1, target: el, clientX: 100, clientY: 300 + dy })] }));
      const row = document.querySelector('.tl .tr');
      const lit = () => row.classList.contains('press');
      const res = {};
      await wait(200); // a rolagem da tela que acabou de abrir
      const calm = getComputedStyle(row).backgroundColor;
      touch('touchstart', row);
      await wait(20);
      touch('touchmove', row, -9);
      await wait(120);
      res.rolar = lit();
      touch('touchend', row);
      touch('touchstart', row);
      await wait(260);
      res.segurar = lit() && getComputedStyle(row).backgroundColor !== calm;
      touch('touchmove', row, -9);
      res.desistir = lit();
      touch('touchend', row);
      touch('touchstart', row);
      touch('touchend', row);
      res.rapido = lit();
      await wait(200);
      res.depois = lit();
      touch('touchstart', row.querySelector('.mo'));
      await wait(120);
      res.menu = lit();
      touch('touchend', row.querySelector('.mo'));
      document.querySelector('#main').dispatchEvent(new Event('scroll'));
      touch('touchstart', row); // o dedo que para uma rolagem
      await wait(100);
      res.parar = lit();
      touch('touchend', row);
      return res;
    });
    ok(JSON.stringify(got) === JSON.stringify({ rolar: false, segurar: true, desistir: false, rapido: true, depois: false, menu: false, parar: false }), JSON.stringify(got));
  });

  await step('ao abrir um álbum, um artista, uma playlist ou as Curtidas, as músicas já estão à vista, e o tipo da página continua para o leitor de tela', async () => {
    const pages = await js(() => {
      const id = (m, name) => [...m.values()].find((x) => (x.title || x.name) === name).id;
      return [['Álbum', { v: 'album', id: id(V.lib.albums, 'Janela Aberta') }], ['Playlist', { v: 'playlist', id: id(V.lib.playlists, 'Todas') }], ['Coleção', { v: 'curtidas' }], ['Artista', { v: 'artista', id: id(V.lib.artists, 'Ana Lume') }]];
    });
    const bad = [];
    for (const [width, height, songs] of [[360, 780, 4], [412, 915, 6]]) {
      await p.setViewportSize({ width, height });
      for (const [kind, r] of pages) {
        await js((r) => V.ui.go(r), r);
        // Quantas linhas inteiras cabem entre a primeira e o mini player (os exemplos têm 3 músicas por álbum).
        const n = await js(() => Math.floor((document.querySelector('#main').getBoundingClientRect().bottom - document.querySelector('.tl-body').getBoundingClientRect().top) / 56));
        const want = kind === 'Artista' ? songs - 1 : songs; // com o título "Populares" no meio
        if (n < want) bad.push(`${kind} em ${width} × ${height}: ${n} músicas à vista, e não ${want}`);
        const said = await p.locator('.hero').ariaSnapshot();
        if (!said.includes(kind) || (await js(() => document.querySelector('.hero .kind').offsetWidth)) > 1) bad.push(`${kind}: ${said}`);
      }
    }
    ok(!bad.length, bad.join(' | '));
  });
  await g.close();
}

// A capa que viaja (js/viagem.js), parada no instante que se quer: o relógio das animações fica na mão do teste.
async function viagens() {
  const g = await t.open('viagem', { ...t.devices[PHONE], viewport: { width: 390, height: 844 } });
  const { p, js, until, step } = g;
  await seed(g);
  const HERO = '#view .hero .h-art > :first-child';
  const near = (a, b, d = 2) => !!a && !!b && a.every((x, i) => Math.abs(x - b[i]) <= d);
  const spot = (sel, n = 0) => js(([sel, n]) => { const r = [...document.querySelectorAll(sel)][n].getBoundingClientRect(); return [r.x, r.y, r.width]; }, [sel, n]);
  // Faz a troca e para tudo no começo dela, na mesma tarefa: num computador lento, a viagem acabaria antes da medida.
  const go = (act) => js((act) => {
    new Function(act)();
    window.__voo = document.getAnimations().filter((a) => a.id === 'passagem');
    for (const a of __voo) a.pause();
    return __voo.length;
  }, act);
  const at = (ms) => js((ms) => {
    for (const a of window.__voo) a.currentTime = ms;
    const box = (el) => { const r = el && el.getBoundingClientRect(); return r && [r.x, r.y, r.width]; };
    const seen = (el) => (el ? +getComputedStyle(el).opacity : null);
    const r = document.querySelector('#main').getBoundingClientRect();
    const ids = [...document.querySelectorAll('[id]')].map((x) => x.id);
    return { fly: box(document.querySelector('.fly')), was: seen(document.querySelector('.was')), np: seen(document.querySelector('#np')), air: document.querySelectorAll('.air').length,
      twice: ids.filter((x, i) => ids.indexOf(x) !== i),
      dead: [...document.querySelectorAll('.air')].every((x) => x.inert && x.getAttribute('aria-hidden') === 'true' && getComputedStyle(x).pointerEvents === 'none'),
      // O que se vê da tela de antes, e onde.
      left: [...document.querySelectorAll('.was :is(h1, h2, .c-t, .nm)')].map((x) => [x.textContent, x.getBoundingClientRect()]).filter(([, b]) => b.width > 2 && b.bottom > r.top && b.top < r.bottom).map(([name, b]) => name + ' ' + Math.round(b.x) + ',' + Math.round(b.y)) };
  }, ms);
  const now = () => js(() => {
    const r = document.querySelector('#main').getBoundingClientRect();
    return [...document.querySelectorAll('#view :is(h1, h2, .c-t, .nm)')].map((x) => [x.textContent, x.getBoundingClientRect()]).filter(([, b]) => b.width > 2 && b.bottom > r.top && b.top < r.bottom).map(([name, b]) => name + ' ' + Math.round(b.x) + ',' + Math.round(b.y));
  });
  const land = async (what) => {
    await js(() => { for (const a of window.__voo) if (a.playState !== 'idle') a.finish(); });
    await until(() => !document.querySelector('.air, .fly, .leaving') && !document.getAnimations().some((a) => a.id === 'passagem'), null, 'nada sobrar depois de ' + what);
  };
  const shown = (sel, n = 0) => js(([sel, n]) => { const s = getComputedStyle([...document.querySelectorAll(sel)][n]); return s.visibility === 'visible' && +s.opacity === 1; }, [sel, n]);

  await step('a capa do cartão vai até o alto da tela dele e volta ao mesmo lugar; a tela nova já é a de agora desde o começo', async () => {
    const id = await js(() => ({ mix: V.lib.createPlaylist('De tudo', [...V.lib.tracks.keys()].filter((_, i) => i % 2)).id, two: [...V.lib.artists.values()].find((a) => a.albums.length > 1).id }));
    await p.waitForTimeout(500); // a playlist nova redesenha a tela daqui a pouco
    // tela, cartão, quanto a página e a prateleira estão roladas
    const from = [
      ['inicio', '#view .shelf [data-go="album"]', 2, 0, 200],
      ['albuns', '#view .grid [data-go="album"]', 3, 90, 0],
      ['playlists', `#view .grid [data-go="playlist"][data-id="${id.mix}"]`, 0, 0, 0],
      ['playlists', '#view .grid [data-go="curtidas"]', 0, 0, 0],
      ['artistas', '#view .grid [data-go="artista"]', 1, 0, 0],
      [{ v: 'artista', id: id.two }, '#view .shelf [data-go="album"], #view .grid [data-go="album"]', 0, 400, 0], // as duas têm uma lista de músicas
      ['biblioteca', '#view .lib-item [data-go="playlist"]', 1, 0, 0],
    ];
    for (const [width, height] of [[390, 844], [1280, 720]]) {
      await p.setViewportSize({ width, height });
      for (const [v, link, n, roll, shelf] of from) {
        if (v === 'biblioteca' && width > 760) continue; // só no celular
        const what = `${width} × ${height}, ${v.v || v} ${link}: `;
        await js(([v, roll, shelf]) => { V.ui.go(v); document.querySelector('#main').scrollTop = roll; if (shelf) document.querySelector('#view .shelf').scrollLeft = shelf; }, [v, roll, shelf]);
        await p.waitForTimeout(150);
        const place = await js(() => [document.querySelector('#main').scrollTop, document.querySelector('#view .shelf')?.scrollLeft || 0]);
        // A capa do cartão: a marca que ela leva não sai com a tela.
        const art = `:is(.card, .lib-item):has(> .mira, * > .mira, .mira) .art > :first-child`;
        const mark = () => js(([link, n]) => { for (const x of document.querySelectorAll('.mira')) x.classList.remove('mira'); const el = [...document.querySelectorAll(link)][n]; el.classList.add('mira'); el.focus({ preventScroll: true }); return el.dataset.go; }, [link, n]);
        const kind = await mark();
        const a = await spot('#view ' + art);
        const before = await now();
        const moves = await go(`document.querySelector('.mira').click()`);
        ok(moves >= 3, what + 'nada se moveu: ' + moves);
        const b = await spot(HERO);
        let s = await at(0);
        ok(near(s.fly, a) && s.was === 1 && s.air === 1 && s.dead, what + 'começa na capa do cartão, com a tela de antes inteira: ' + JSON.stringify([s, a]));
        ok(!s.twice.length, what + 'dois elementos com o mesmo id: ' + s.twice);
        ok(JSON.stringify(s.left) === JSON.stringify(before), what + 'a tela de antes saiu do lugar: ' + JSON.stringify([before, s.left]));
        ok(await js((kind) => V.ui.route.v === kind && document.activeElement.matches('#view h1'), kind), what + 'a tela nova já é a de agora, com o foco no título');
        ok(!(await shown(HERO)), what + 'a capa de verdade espera a cópia chegar');
        s = await at(399.9);
        ok(near(s.fly, b, 3) && s.was < 0.02, what + 'chega à capa do alto: ' + JSON.stringify([s, b]));
        await land(what + 'a ida');
        ok(await shown(HERO), what + 'a capa de verdade aparece');
        await go('V.ui.goBack()');
        s = await at(0);
        ok(near(s.fly, b, 3) && s.was === 1 && !s.twice.length, what + 'na volta, começa na capa do alto: ' + JSON.stringify([s, b]));
        ok(JSON.stringify(await js(() => [document.querySelector('#main').scrollTop, document.querySelector('#view .shelf')?.scrollLeft || 0])) === JSON.stringify(place), what + 'a tela volta na rolagem em que estava');
        await mark();
        const c = await spot('#view ' + art);
        ok(near(c, a), what + 'o cartão está onde estava: ' + JSON.stringify([c, a]));
        ok(!(await shown('#view ' + art)), what + 'a capa do cartão espera a cópia chegar');
        s = await at(379.9);
        ok(near(s.fly, a, 3) && s.was < 0.02, what + 'e termina na do cartão: ' + JSON.stringify([s, a]));
        await land(what + 'a volta');
        ok(await shown('#view ' + art), what + 'a capa do cartão aparece');
      }
    }
    await p.setViewportSize({ width: 390, height: 844 });
  });

  await step('sem a capa à vista nas duas pontas, uma tela só se desfaz sobre a outra; sem um cartão, a troca é seca', async () => {
    await js(() => { V.ui.go('albuns'); document.querySelector('#view .grid [data-go="album"]').click(); });
    await js(() => { const m = document.querySelector('#main'); document.querySelector('#view > *').style.paddingBottom = '900px'; m.scrollTop = 320; });
    await p.waitForTimeout(150);
    ok(await js(() => !document.querySelector('.air')), 'rolar a tela acaba com a viagem');
    await go('V.ui.goBack()');
    let s = await at(0);
    ok(!s.fly && s.was === 1 && (await shown('#view .grid .art > :first-child')), 'sem a capa: ' + JSON.stringify(s));
    await land('uma volta sem a capa');
    for (const act of [`document.querySelector('.tabs [data-nav="inicio"]').click()`, `V.ui.go({ v: 'album', id: [...V.lib.albums.keys()][0] })`, `document.querySelector('#view .hero [data-go="artista"]').click()`]) {
      ok((await go(act)) === 0 && (await js(() => !document.querySelector('.air'))), 'devia ser seca: ' + act);
    }
  });

  await step('no meio da viagem, a tela nova já responde; rolar, redesenhar a tela ou ir a outra acaba com ela na hora', async () => {
    const open = `document.querySelector('#view .grid [data-go="album"]').click()`;
    const gone = () => js(() => !document.querySelector('.air, .fly') && !document.getAnimations().some((a) => a.id === 'passagem') && +getComputedStyle(document.querySelector('#view .art > :first-child, #view .h-art > :first-child')).opacity === 1);
    await js(() => V.ui.go('albuns'));
    await go(open);
    await at(60);
    const b = await p.locator('#view .actions .play').boundingBox();
    await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await g.playing();
    ok(await js(() => V.player.ctx.src.id === V.ui.route.id), 'o toque tocou o álbum aberto');
    await land('um toque no meio');
    for (const [what, act] of [['rolar', () => (document.querySelector('#main').scrollTop = 60)], ['redesenhar a tela', () => V.ui.refresh()], ['ir a outra tela', () => V.ui.go('musicas')]]) {
      await js(() => V.ui.go('albuns'));
      await js(() => (document.querySelector('#view').style.minHeight = '1600px'));
      ok((await go(open)) >= 3, what + ': havia uma viagem');
      await at(100);
      await js(act);
      await until(() => !document.querySelector('.air, .fly'), null, what + ' acabar com a viagem', 1500);
      if (what !== 'ir a outra tela') ok(await gone(), what + ': a capa de verdade aparece');
    }
    // O que muda sozinho (uma capa que chegou, uma importação) espera a viagem acabar.
    await js(() => (V.ui.go('albuns'), (document.querySelector('#view').style.minHeight = '')));
    await go(open);
    await js(() => { document.querySelector('#view > *').dataset.antes = 1; V.emit('library'); });
    await p.waitForTimeout(450);
    ok(await js(() => !!document.querySelector('.fly') && !!document.querySelector('#view > [data-antes]')), 'redesenhar sozinha não corta a viagem');
    await land('a viagem que fez a tela esperar');
    await until(() => !document.querySelector('#view > [data-antes]'), null, 'a tela se redesenhar depois dela', 3000);
  });

  await step('a capa do mini player vai até Tocando agora e volta; fechada, a tela já está fechada para o resto do app', async () => {
    await js(() => V.ui.go('inicio'));
    await g.album('Janela Aberta');
    await g.playing('Manhã de Domingo');
    await js(() => (V.player.pause(), V.player.seek(6)));
    await until(() => document.querySelector('#bar-verso .v-now')?.textContent.length > 3, null, 'o verso no mini player');
    const a = await spot('#bar-art');
    await go('V.ui.openNp()');
    const b = await js(() => { const np = document.querySelector('#np'); const m = new DOMMatrix(getComputedStyle(np).transform); const r = document.querySelector('#np-art').getBoundingClientRect(); return [r.x, r.y - m.m42, r.width]; });
    let s = await at(0);
    ok(near(s.fly, a) && s.np === 0 && s.dead, 'começa na capa do mini player: ' + JSON.stringify([s, a]));
    ok(await js(() => document.activeElement.id === 'np-play' && document.querySelector('#app').inert), 'o foco já está na tela que abriu');
    s = await at(419.9);
    ok(near(s.fly, b, 3) && s.np === 1, 'chega à capa grande: ' + JSON.stringify([s, b]));
    await land('abrir Tocando agora');
    ok((await shown('#np-art')) && (await shown('#bar-art')), 'as capas de verdade aparecem');
    await go('V.ui.closeNp()');
    ok(await js(() => { const np = document.querySelector('#np'); return np.hidden && np.inert && !document.querySelector('#app').inert && getComputedStyle(np).pointerEvents === 'none'; }), 'fechada na hora, e só à vista enquanto desce');
    s = await at(0);
    ok(near(s.fly, b, 3) && s.np === 1, 'na volta, começa na capa grande: ' + JSON.stringify([s, b]));
    ok(await js(() => { const [x, y] = ['#np-verso', '#bar-verso'].map((q) => document.querySelector(q)); return x.offsetHeight > 0 && x.textContent === y.textContent; }), 'o verso desce junto com a tela');
    // Um toque onde a tela ainda se vê já é do que está embaixo dela.
    const tab = await p.locator('.tabs [data-nav="biblioteca"]').boundingBox();
    await p.touchscreen.tap(tab.x + tab.width / 2, tab.y + tab.height / 2);
    await until(() => V.ui.route.v === 'biblioteca', null, 'o toque chegar à aba');
    await js(() => V.ui.go('inicio'));
    await js(() => V.ui.openNp());
    await go('V.ui.closeNp()');
    s = await at(379.9);
    ok(near(s.fly, a, 3) && s.np === 0, 'e termina na do mini player: ' + JSON.stringify([s, a]));
    await js(() => V.ui.openNp());
    ok(await js(() => { const np = document.querySelector('#np'); return !np.hidden && !np.inert && !np.classList.contains('leaving'); }), 'aberta de novo no meio da descida');
    await js(() => V.ui.closeNp());
    await until(() => !document.querySelector('.air, .fly, .leaving') && getComputedStyle(document.querySelector('#np')).display === 'none', null, 'sair da vista');
    // Na aba da letra, a capa não aparece: a tela só sobe.
    await go(`V.ui.openNp('lyrics')`);
    s = await at(0);
    ok(!s.fly && s.np === 0, 'na letra: ' + JSON.stringify(s));
    await land('abrir na letra');
    await js(() => V.ui.closeNp());
    await until(() => getComputedStyle(document.querySelector('#np')).display === 'none', null, 'fechar');
  });

  await step('com movimento reduzido, nada disso existe: as telas trocam na hora', async () => {
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await js(() => V.ui.go('albuns'));
    for (const act of [`document.querySelector('#view .grid [data-go="album"]').click()`, 'V.ui.goBack()', 'V.ui.openNp()', 'V.ui.closeNp()']) ok((await go(act)) === 0 && (await js(() => !document.querySelector('.air, .leaving'))), act);
    ok(await js(() => getComputedStyle(document.querySelector('#np')).display === 'none'), 'fechada na hora');
    await p.emulateMedia({ reducedMotion: 'no-preference' });
  });

  await step('numa coleção grande, da tela que sai só vai o que está à vista, no lugar em que estava', async () => {
    await js(() => {
      const base = [...V.lib.tracks.values()][0];
      for (let i = 0; i < 400; i++) V.lib.tracks.set('vg' + i, { ...base, id: 'vg' + i, title: 'Faixa ' + i, album: (i % 3 ? 'Disco ' : 'Um disco de nome bem comprido, de duas linhas, ') + String(i).padStart(3, '0'), albumArtist: 'Banda ' + (i % 9), artists: ['Banda ' + (i % 9)], added: i, src: 'session', path: `v/${i}.mp3`, name: i + '.mp3' });
      V.lib.changed();
    });
    for (const [width, height] of [[390, 844], [1280, 720]]) {
      await p.setViewportSize({ width, height });
      await js(() => V.ui.go('albuns'));
      await until(() => document.querySelectorAll('#view .card').length >= 120, null, 'a grade');
      await js(() => (document.querySelector('#main').scrollTop = 2150));
      await p.waitForTimeout(200);
      const before = await now();
      const all = await js(() => document.querySelectorAll('#view .card').length);
      await go(`const m = document.querySelector('#main').getBoundingClientRect(); [...document.querySelectorAll('#view .card')].find((c) => c.getBoundingClientRect().top > m.top + 20).querySelector('[data-go]').click()`);
      const s = await at(0);
      const kept = await js(() => document.querySelectorAll('.was .card').length);
      ok(JSON.stringify(s.left) === JSON.stringify(before) && before.length > 5, `${width} × ${height}, fora do lugar: ` + JSON.stringify([before, s.left]));
      ok(all >= 120 && kept < 45 && s.fly, `${width} × ${height}: ${kept} cartões de ${all}`);
      await land('sair da grade');
      await js(() => V.ui.goBack());
      // A rolagem suave que a segunda volta interrompe ainda anda uns 2 px, às vezes (igual na 2.7).
      ok(await js(() => document.querySelectorAll('#view .card').length >= 120 && Math.abs(document.querySelector('#main').scrollTop - 2150) < 4), 'a grade volta inteira, na mesma rolagem');
    }
  });
  await g.close();
}

const parts = { computador, celular, viagens };
const pick = process.argv.slice(2);
await Promise.all(Object.keys(parts).filter((k) => !pick.length || pick.includes(k)).map((k) => parts[k]()));
await t.done();
