// Situações ruins e cantos da interface (1.7.1 a 1.8.1), num Chromium de verdade: o banco que demora ou não abre, a
// pasta que volta vazia, o disco que enche, o volume, a fila enorme, o foco do teclado, o dedo que fica na tela, os nomes enormes,
// as telas estreitas, o celular deitado e o alto contraste do Windows.
//
//   node tests/situacoes.mjs
//   node tests/situacoes.mjs deitado telas    só alguns grupos (computador, pasta, android, iphone, volume, disco,
//                                             dedo, abertura, deitado, tablet, entalhe, pintado, contraste, abrir, telas, avisos)
//   CAPTURAS=pasta node tests/situacoes.mjs   guarda uma foto de cada etapa que falhar
//
// Cada etapa nasceu de um defeito que existia na 1.7 (as do disco, na 1.7.1). O envio entre aparelhos em situações ruins fica em
// envio.mjs, e a troca de versão do app, em atualizacao.mjs.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start, ok, PC, PHONE, COMPOSE } from './navegador.mjs';
import { strange, curves } from './estranha.mjs';

const t = await start({ expected: /A sua biblioteca não respondeu agora/ });
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} (devia ser ${JSON.stringify(b)})`);
// Onde está o foco: '' quando ele se perdeu (o teclado recomeçaria do topo da página).
const focus = (g) =>
  g.js(() => {
    const el = document.activeElement;
    return !el || el === document.body ? '' : `${el.tagName}#${el.id}.${el.className} ${JSON.stringify({ ...el.dataset })}`;
  });
// Uma biblioteca comprida, sem arquivos: só para a tela.
const fill = (g, n) =>
  g.js((n) => {
    const L = V.lib;
    const base = [...L.tracks.values()][0];
    for (let i = 0; i < n; i++) {
      const id = 'tz' + i.toString(36);
      L.tracks.set(id, { ...base, id, title: 'Faixa ' + String(i).padStart(4, '0'), album: 'Disco ' + (i % 40), artists: ['Banda ' + (i % 25)], albumArtist: 'Banda ' + (i % 25), track: (i % 12) + 1, src: 'session', path: `x/${i}.mp3`, name: i + '.mp3', size: 1000 + i });
    }
    L.changed();
  }, n);
const reload = async (g) => {
  await g.p.reload();
  await g.p.waitForSelector('html.ready', { timeout: 30000 });
};
const player = (g) => g.js(() => ({ volume: V.player.volume, som: +V.player.audio.volume.toFixed(4), mudo: V.player.audio.muted }));
// O estado do player como uma versão antiga o deixava guardado.
const leave = (g, change) =>
  g.js(async (change) => {
    V.player.flush();
    await new Promise((r) => setTimeout(r, 300));
    const s = { ...(await V.store.kv('player')), ...change };
    if (change.v === null) delete s.v;
    // O que a página ainda gravar até recarregar não vale: fica este estado, no banco e na cópia do localStorage.
    const put = V.store.put;
    await put('kv', { k: 'player', v: s });
    V.store.put = (store, x, y) => (store === 'kv' && x.k === 'player' ? Promise.resolve() : put(store, x, y));
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      return set.call(this, k, k === 'vitrola:player' ? JSON.stringify({ ...s, at: Date.now() }) : v);
    };
    localStorage.setItem('vitrola:player', '');
  }, change);

/* =================== computador: teclado, menus, fila, backup =================== */
async function computador() {
  const g = await t.open('computador', PC, (ctx) =>
    ctx.addInitScript(() => {
      // guarda as conexões com o banco, para fechá-las no meio do uso
      window.__dbs = [];
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (...a) {
        const r = open.apply(this, a);
        r.addEventListener('success', () => window.__dbs.push(r.result));
        return r;
      };
    })
  );
  await fill(g, 300);

  await g.step('um submenu comprido cabe na tela, mesmo aberto perto do fim dela', async () => {
    const r = await g.js(async () => {
      for (let i = 0; i < 25; i++) V.lib.createPlaylist('Lista ' + i, []);
      V.ui.menu({ x: 500, y: innerHeight - 60 }, [{ label: 'Tocar', run() {} }, { label: 'Adicionar à playlist', sub: () => [...V.lib.playlists.values()].map((p) => ({ label: p.name, run() {} })) }], 'x');
      const m = document.querySelector('#layer .menu');
      m.querySelectorAll('button')[1].click();
      await new Promise((r) => setTimeout(r, 200));
      const b = m.getBoundingClientRect();
      return { topo: b.top, fim: b.bottom, tela: innerHeight };
    });
    await g.p.keyboard.press('Escape');
    ok(r.topo >= 0 && r.fim <= r.tela, 'o submenu passa da tela: ' + JSON.stringify(r));
  });

  await g.step('diálogo aberto por um menu: ao fechar, o foco volta para o botão do menu', async () => {
    await g.js(() => V.ui.go('musicas'));
    await g.p.waitForSelector('#view .tr');
    // A tela também pode ser refeita nesse meio-tempo (uma música que chega): com o menu ou o diálogo aberto.
    const redo = () =>
      g.js(() => {
        const old = document.querySelector('#view').firstElementChild;
        V.ui.refresh();
        return old !== document.querySelector('#view').firstElementChild;
      });
    for (const when of ['', 'menu', 'diálogo']) {
      const more = g.p.locator('#view .tr').nth(2).locator('[data-act="row-menu"]').first();
      await more.focus();
      const before = await focus(g);
      await g.p.keyboard.press('Enter');
      await g.p.waitForSelector('#layer .menu');
      if (when === 'menu') ok(await redo(), 'a tela devia ter sido refeita');
      await g.menu('Detalhes do arquivo');
      await g.p.waitForSelector('#layer .dlg');
      if (when === 'diálogo') ok(await redo(), 'a tela devia ter sido refeita');
      await g.p.keyboard.press('Escape');
      await g.p.waitForSelector('#layer .dlg', { state: 'detached' });
      eq(await focus(g), before, `foco${when && `, com a tela refeita durante o ${when}`}`);
    }
  });

  await g.step('Enter no nome de uma janela só fecha a janela: não aperta de novo o botão que a abriu', async () => {
    const open = () => g.js(() => document.querySelectorAll('#layer .dlg, #layer .menu').length);
    const id = await g.js(() => {
      const p = V.lib.createPlaylist('Nome velho', [...V.lib.tracks.keys()].slice(0, 3));
      V.ui.go({ v: 'playlist', id: p.id });
      return p.id;
    });
    await g.p.waitForSelector('#view [data-act="ctx-menu"]');
    await g.p.locator('#view [data-act="ctx-menu"]').first().focus();
    await g.p.keyboard.press('Enter');
    await g.menu('Renomear');
    await g.p.keyboard.type('Nome novo');
    await g.p.keyboard.press('Enter');
    await g.p.waitForTimeout(250);
    eq([await g.js((id) => V.lib.playlists.get(id).name, id), await open()], ['Nome novo', 0], 'mudar o nome: o nome e o que ficou aberto');
    // A fila que vira playlist: a janela do nome reabria, e outro Enter criava uma segunda.
    const was = await g.js(() => {
      V.player.playContext([...V.lib.tracks.keys()].slice(0, 5), 0, null, { play: false });
      V.ui.toggleQueue(true);
      return V.lib.playlists.size;
    });
    await g.p.locator('#queue [data-act="q-save"]').click();
    await g.p.waitForSelector('#layer .dlg input');
    await g.p.keyboard.type('Da fila');
    await g.p.keyboard.press('Enter');
    await g.p.waitForTimeout(250);
    eq([(await g.js(() => V.lib.playlists.size)) - was, await open()], [1, 0], 'salvar a fila: playlists novas e o que ficou aberto');
    await g.js(() => V.ui.toggleQueue(false));
  });

  await g.step('Tab com um menu aberto: ele fecha, e o teclado segue de quem o abriu', async () => {
    await g.js(() => V.ui.go('musicas'));
    await g.p.waitForSelector('#view .tr');
    for (const sel of ['#add-btn', '#view .tr [data-act="row-menu"]']) {
      const b = g.p.locator(sel).first();
      await b.focus();
      await g.p.keyboard.press('Tab');
      const next = await focus(g); // para onde o Tab vai sem menu nenhum
      ok(next, 'o Tab não tinha para onde ir');
      await b.focus();
      await g.p.keyboard.press('Enter');
      await g.p.waitForSelector('#layer .menu');
      await g.p.keyboard.press('Tab');
      await g.p.waitForSelector('#layer .menu', { state: 'detached' });
      eq(await focus(g), next, `depois do Tab no menu de ${sel}`);
    }
  });

  await g.step('o botão direito em cima do nome do artista ou do álbum abre o menu da música, e não o do navegador', async () => {
    await g.js(() => V.ui.go('musicas'));
    for (const [sel, what] of [['.ta a', 'artista'], ['.al a', 'álbum']]) {
      await g.p.locator('#view .tr').nth(1).locator(sel).first().click({ button: 'right' });
      await g.until(() => [...document.querySelectorAll('#layer .menu button')].some((b) => b.textContent.includes('Tocar a seguir')), null, `o menu da música abrir no nome do ${what}`);
      await g.p.keyboard.press('Escape');
      await g.until(() => !document.querySelector('#layer .menu'), null, 'o menu fechar');
    }
  });
  await g.step('toda tela tem um título, e é nele que um leitor de tela começa', async () => {
    const bad = await g.js(async () => {
      const L = V.lib;
      const first = (m) => [...m.keys()][0];
      const out = [];
      for (const r of [
        ...['inicio', 'busca', 'retrospectiva', 'biblioteca', 'albuns', 'artistas', 'musicas', 'curtidas', 'playlists', 'equalizador', 'ajustes', 'mix'].map((v) => ({ v })),
        { v: 'album', id: first(L.albums) }, { v: 'artista', id: first(L.artists) }, { v: 'playlist', id: first(L.playlists) },
      ]) {
        V.ui.go(r);
        await new Promise((r) => setTimeout(r, 40));
        const h = document.querySelectorAll('#view h1');
        if (h.length !== 1 || !h[0].textContent.trim() || document.activeElement !== h[0]) out.push(`${r.v}: ${h.length} título(s), foco em ${document.activeElement.tagName}#${document.activeElement.id}`);
      }
      return out;
    });
    ok(!bad.length, bad.join(' | '));
  });

  await g.step('arrastar um texto selecionado na lista não dá erro, e o "Disco 1" nem se seleciona', async () => {
    const errors = [];
    const hear = (e) => errors.push(e.message);
    g.p.on('pageerror', hear);
    await g.js(() => {
      const L = V.lib;
      const some = [...L.tracks.values()].filter((t) => t.id.startsWith('tz')).slice(0, 4);
      some.forEach((t, i) => Object.assign(t, { album: 'Dois Discos', albumArtist: 'Banda Dupla', artists: ['Banda Dupla'], disc: i < 2 ? 1 : 2, track: 1 + (i % 2) }));
      L.changed();
      V.ui.go({ v: 'album', id: [...L.albums.values()].find((a) => a.title === 'Dois Discos').id });
    });
    const disc = g.p.locator('#view .disc-h').first();
    await disc.waitFor();
    await disc.click({ clickCount: 3 });
    eq(await g.js(() => String(getSelection()).trim()), '', 'o que ficou selecionado');
    // Quem arrasta um texto manda o próprio texto como alvo do evento, e ele não é um elemento.
    await g.js(() => document.querySelector('#view .disc-h').lastChild.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() })));
    await g.p.waitForTimeout(50);
    g.p.off('pageerror', hear);
    eq(errors, [], 'erros');
  });

  await g.step('a música acaba com a barra de tempo ainda na mão: a que entra começa do começo', async () => {
    await g.js(() => V.player.playContext([...V.lib.tracks.keys()].slice(0, 3), 0, null));
    await g.playing();
    const r = await g.p.locator('#seek').boundingBox();
    const y = r.y + r.height / 2;
    const drag = async (from, to) => {
      await g.p.mouse.move(r.x + r.width * from, y);
      await g.p.mouse.down();
      await g.p.mouse.move(r.x + r.width * to, y, { steps: 4 });
    };
    const was = await g.js(() => V.player.current);
    await drag(0.5, 0.8);
    await g.js(() => V.player.next());
    await g.until((id) => V.player.current !== id && V.player.isPlaying() && V.player.time() > 0.1, was, 'a próxima começar', COMPOSE);
    await g.p.mouse.up();
    await g.p.waitForTimeout(200);
    const at = () => g.js(() => V.player.time() / V.player.duration());
    ok((await at()) < 0.2, `a música nova foi parar em ${Math.round((await at()) * 100)}% dela`);
    // Na mesma música, soltar a barra continua valendo.
    await drag(0.3, 0.6);
    await g.p.mouse.up();
    await g.p.waitForTimeout(200);
    ok(Math.abs((await at()) - 0.6) < 0.05, `soltar a barra em 60% deixou a música em ${Math.round((await at()) * 100)}%`);
    await g.js(() => V.player.pause());
  });

  await g.step('clicar no texto de uma janela não tira o foco dela, e o Tab dá a volta por dentro', async () => {
    await g.js(() => void V.ui.promptDlg('Nova playlist', 'Nome da playlist', 'Domingo', 'Criar'));
    const inside = () => g.js(() => document.querySelector('#layer .dlg').contains(document.activeElement) && (document.activeElement.textContent.trim() || document.activeElement.tagName));
    eq(await inside(), 'INPUT', 'ao abrir');
    await g.p.click('#layer .dlg h2');
    ok(await inside(), 'o clique no título tirou o foco da janela');
    await g.p.keyboard.press('Shift+Tab');
    eq(await inside(), 'Criar', 'Shift+Tab a partir do texto');
    await g.p.keyboard.press('Tab');
    eq(await inside(), 'INPUT', 'Tab no último botão');
    await g.p.keyboard.press('Escape');
    await g.p.waitForSelector('#layer .dlg', { state: 'detached' });
  });

  await g.step('Ctrl+K, um clique num aviso e outra janela por cima: o teclado não sai da janela aberta', async () => {
    await g.js(async () => {
      await V.eq.commit(V.curvas.lines('curva rock = +4 +3 +1 0 -1 0 +1 +2 +3 +3\nVários | * | rock'), 'colar');
      void V.eqTela.open('t:' + [...V.lib.tracks.keys()][0]);
    });
    const inside = () => g.js(() => [...document.querySelectorAll('#layer .dlg')].pop().contains(document.activeElement));
    ok(await inside(), 'ao abrir');
    await g.p.keyboard.press('Control+k');
    ok(await inside(), 'Ctrl+K levou o foco para a busca, por baixo da janela');
    await g.js(() => V.ui.toast('Um aviso qualquer'));
    await g.p.click('#toasts .toast:has-text("Um aviso qualquer")');
    ok(await inside(), 'o clique no aviso tirou o foco da janela');
    await g.js(() => document.querySelector('#b-play').focus());
    await g.p.keyboard.press('Tab');
    ok(await inside(), 'com o foco fora da janela, o Tab passeou pela página de trás');
    // O editor abre por cima. Ao salvar, a janela de baixo é redesenhada, e o botão que o abriu já não existe.
    await g.p.click('.ez-win .ez-tile[data-val="rock"]');
    await g.p.click('.ez-win [data-key="edit"]');
    await g.p.waitForSelector('.ez-ed');
    await g.p.click('.ez-ed [data-b="0"] [data-e="less"]');
    await g.p.click('.ez-ed [data-e="save"]');
    await g.p.waitForSelector('.ez-ed', { state: 'detached' });
    ok(await inside(), 'o editor fechou, e o foco não voltou para a janela de baixo');
    await g.p.keyboard.press('Escape');
    await g.p.waitForSelector('#layer .dlg', { state: 'detached' });
    await g.js(async () => {
      await V.eq.commit([], 'excluir');
      document.querySelector('#toasts').textContent = ''; // o "Desfazer" daqui não pode ficar para a etapa seguinte
    });
  });

  await g.step('um clique fora fecha só a janela de cima, e o teclado fica na de baixo, na pergunta ou em quem a abriu', async () => {
    const top = () => g.js(() => [...document.querySelectorAll('#layer .dlg')].pop().contains(document.activeElement));
    const edit = async () => {
      await g.p.click('.ez-win [data-key="edit"]');
      await g.p.waitForSelector('.ez-ed');
    };
    await g.js(async () => {
      await V.eq.commit(V.curvas.lines('curva rock = +4 +3 +1 0 -1 0 +1 +2 +3 +3\nVários | * | rock'), 'colar');
      document.querySelector('#b-play').focus();
      void V.eqTela.open('t:' + [...V.lib.tracks.keys()][0]);
    });
    await g.p.click('.ez-win .ez-tile[data-val="rock"]');
    await edit();
    await g.p.mouse.click(20, 20);
    await g.p.waitForSelector('.ez-ed', { state: 'detached' });
    ok(await top(), 'o editor fechou, e o foco não ficou na janela de baixo');
    await edit();
    await g.p.click('.ez-ed [data-b="0"] [data-e="less"]');
    await g.p.mouse.click(20, 20);
    await g.p.waitForSelector('.dlg:has-text("Salvar as mudanças?")');
    ok(await top(), 'a pergunta abriu, e o foco não ficou nela');
    await g.p.click('.dlg:has-text("Salvar as mudanças?") button:has-text("Descartar")');
    await g.p.waitForSelector('.ez-ed', { state: 'detached' });
    // Apertar dentro e soltar fora (quem seleciona um texto, por exemplo) não fecha.
    const h = await g.p.locator('.ez-win h2').boundingBox();
    await g.p.mouse.move(h.x + 5, h.y + h.height / 2);
    await g.p.mouse.down();
    await g.p.mouse.move(20, 20, { steps: 4 });
    await g.p.mouse.up();
    ok(await g.js(() => !!document.querySelector('.ez-win')), 'soltar fora, depois de apertar dentro, fechou a janela');
    await g.p.mouse.click(20, 20);
    await g.p.waitForSelector('#layer .dlg', { state: 'detached' });
    eq(await g.js(() => document.activeElement.id), 'b-play', 'fechada a última janela, o foco devia voltar para quem a abriu');
    await g.js(async () => {
      await V.eq.commit([], 'excluir');
      document.querySelector('#toasts').textContent = '';
    });
  });

  await g.step('um atalho do Android abre outra tela com uma janela aberta: a janela fecha, e a tela pedida aparece', async () => {
    await g.js(() => {
      V.ui.go('albuns');
      void V.ui.confirmDlg('Excluir playlist?', 'Uma pergunta qualquer.', 'Excluir', true).then((v) => (window.__resposta = v));
      location.hash = 'curtidas'; // é o que o atalho faz
    });
    await g.until(() => V.ui.route.v === 'curtidas' && !document.querySelector('#layer .dlg'), null, 'a janela fechar e as Curtidas abrirem');
    eq(await g.js(() => window.__resposta), false, 'a resposta da janela');
  });

  await g.step('o botão de um aviso leva a outra tela com uma janela aberta: ela sai da frente antes; com algo por salvar, pergunta e fica', async () => {
    const say = () => g.js(async () => {
      V.ui.go('albuns');
      const id = [...V.lib.tracks.keys()][0];
      const pl = [...V.lib.playlists.values()].find((p) => p.name === 'Do aviso') || (await V.lib.createPlaylist('Do aviso', [id]));
      window.__pl = pl.id;
      V.ui.addTo(pl.id, [id]); // "Já estava em “Do aviso”", com o botão "Abrir"
    });
    const open = () => g.p.locator('#toasts .toast', { hasText: 'Do aviso' }).getByRole('button', { name: 'Abrir' }).click();
    const where = () => g.js(() => ({ on: V.ui.route.v, dlg: [...document.querySelectorAll('#layer .dlg h2')].map((x) => x.textContent), in: !!document.activeElement.closest('.dlg') }));
    await say();
    await g.js(() => void V.ui.confirmDlg('Uma pergunta', 'Aberta antes do aviso sair.'));
    await open();
    await g.until(() => V.ui.route.v === 'playlist' && V.ui.route.id === window.__pl, null, 'a playlist abrir');
    eq(await where(), { on: 'playlist', dlg: [], in: false }, 'a janela saiu, e a tela é a pedida');
    await say();
    await g.js(() => void V.eqTela.edit({ gains: [3, 0, 0, 0, 0, 0, 0, 0, 0, 0] }));
    await g.p.waitForSelector('.dlg.ez-ed');
    await g.p.locator('.ez-ed .ez-r').first().focus();
    await g.p.keyboard.press('ArrowUp');
    await open();
    await g.p.waitForSelector('.dlg:not(.ez-ed)');
    const { on, dlg, in: inside } = await where();
    eq([on, dlg.length, dlg[1], inside], ['albuns', 2, 'Salvar as mudanças?', true], 'a pergunta aparece, e nada se perde');
    await g.p.getByRole('button', { name: 'Descartar' }).click();
    await g.until(() => !document.querySelector('#layer .dlg'), null, 'o editor fechar');
  });

  await g.step('Voltar (Alt+←): o foco volta para onde estava, e não se perde', async () => {
    await g.js(() => V.ui.go('albuns'));
    await g.p.waitForSelector('#view .card [data-go], #view .card .c-link');
    await g.p.locator('#view .card .c-link').nth(4).focus();
    const before = await focus(g);
    await g.p.keyboard.press('Enter');
    await g.until(() => V.ui.route.v === 'album', null, 'abrir o álbum');
    await g.p.keyboard.press('Alt+ArrowLeft');
    await g.until(() => V.ui.route.v === 'albuns', null, 'voltar');
    await g.p.waitForTimeout(200);
    eq(await focus(g), before, 'foco');
  });

  await g.step('a biblioteca muda sozinha (uma música que chega): a barra lateral não perde o foco', async () => {
    await g.js(() => document.querySelector('#side-pls a').focus());
    const before = await focus(g);
    await g.js(() => (V.lib.createPlaylist('Chegou agora', []), V.lib.changed()));
    await g.p.waitForTimeout(300);
    eq(await focus(g), before, 'foco');
    // A playlist com o foco é apagada noutro aparelho: ele vai para outra coisa da tela, e não some.
    await g.js(() => V.lib.deletePlaylist(document.activeElement.dataset.id));
    await g.p.waitForTimeout(300);
    ok(await focus(g), 'o foco se perdeu com a playlist apagada');
  });

  await g.step('músicas saem da biblioteca enquanto a pessoa rola os álbuns: nenhuma capa fica em branco', async () => {
    await g.js(async () => {
      const L = V.lib;
      const base = [...L.tracks.values()][0];
      for (let i = 0; i < 160; i++) {
        const c = new OffscreenCanvas(300, 300);
        const x = c.getContext('2d');
        x.fillStyle = `hsl(${i * 7} 60% 50%)`;
        x.fillRect(0, 0, 300, 300);
        const thumb = await c.convertToBlob({ type: 'image/png' });
        L.covers.set('cs' + i, { id: 'cs' + i, thumb, full: thumb, color: [90, 90, 90] });
        L.tracks.set('ts' + i, { ...base, id: 'ts' + i, title: 'Faixa ' + i, album: 'Some ' + String(i).padStart(3, '0'), albumArtist: 'Banda ' + (i % 9), artists: ['Banda ' + (i % 9)], cover: 'cs' + i, src: 'session', added: Date.now() + 1000 - i, path: `s/${i}.mp3`, name: i + '.mp3' });
      }
      L.changed();
      V.ui.go('albuns');
    });
    await g.p.waitForTimeout(700);
    const r = await g.js(async () => {
      const L = V.lib;
      const main = document.querySelector('#main');
      const late = [...document.querySelectorAll('#view img')].filter((i) => !i.naturalWidth).length;
      L.importing = { total: 1, done: 0 }; // chegando mais músicas: a tela só se refaz quando a pessoa para
      void L.removeTracks([...L.tracks.keys()].filter((id) => /^ts\d/.test(id) && +id.slice(2) >= 30));
      const blank = new Set();
      for (let i = 0; i < 30; i++) {
        main.scrollTop += 200;
        await new Promise((ok) => setTimeout(ok, 30));
        for (const x of document.querySelectorAll('#view img')) if (x.complete && !x.naturalWidth && x.getBoundingClientRect().top < innerHeight) blank.add(x.src);
      }
      L.importing = null;
      await L.removeTracks([...L.tracks.keys()].filter((id) => /^ts\d/.test(id)));
      return { late, blank: blank.size };
    });
    ok(r.late > 20, `só ${r.late} capas ainda por carregar: a prova não vale`);
    eq(r.blank, 0, 'capas em branco');
    await g.js(() => V.ui.go('inicio'));
    await g.p.waitForTimeout(400);
  });
  await g.step('o banco demora a apagar: as músicas removidas saem da tela e da fila na hora', async () => {
    await g.js(async () => {
      const L = V.lib;
      const base = [...L.tracks.values()][0];
      for (let i = 0; i < 12; i++) L.tracks.set('td' + i, { ...base, id: 'td' + i, title: 'Vai sair ' + i, album: 'Vai sair', albumArtist: 'Banda', artists: ['Banda'], track: i + 1 });
      L.changed();
      V.ui.go({ v: 'album', id: [...L.albums.values()].find((a) => a.title === 'Vai sair').id });
      V.player.playContext([...Array(12).keys()].map((i) => 'td' + i), 1, null, { play: false });
      V.player.queue.push('td2', 'td3');
    });
    await g.until(() => document.querySelectorAll('#view .tr').length === 12, null, 'o álbum aparecer');
    const r = await g.js(async () => {
      const L = V.lib;
      const del = V.store.delMany;
      V.store.delMany = async (...a) => (await new Promise((ok) => setTimeout(ok, 700)), del(...a));
      const gone = L.removeTracks(['td2', 'td4', 'td6', 'td8']);
      await new Promise((ok) => setTimeout(ok, 700));
      const now = { linhas: document.querySelectorAll('#view .tr').length, contexto: V.player.ctx.ids.length, fila: V.player.queue.join() };
      await gone;
      V.store.delMany = del;
      V.player.queue.length = 0;
      await L.removeTracks([...Array(12).keys()].map((i) => 'td' + i));
      return now;
    });
    eq(r, { linhas: 8, contexto: 8, fila: 'td3' }, '0,7 s depois de remover 4 de 12');
    await g.js(() => V.ui.go('inicio'));
    await g.p.waitForTimeout(400);
  });
  await g.step('limpar a biblioteca com o banco lento: ela some na hora, e uma curtida no meio não traz a música de volta', async () => {
    const r = await g.js(async () => {
      const L = V.lib;
      const id = [...L.tracks.keys()][0];
      const clear = V.store.clear;
      V.store.clear = async (...a) => (await new Promise((ok) => setTimeout(ok, 150)), clear(...a));
      const done = L.clearAll();
      await new Promise((ok) => setTimeout(ok, 220)); // as músicas já saíram do banco; os áudios e as capas, ainda não
      const now = L.tracks.size;
      if (L.tracks.has(id)) L.toggleLike(id);
      await done;
      V.store.clear = clear;
      await new Promise((ok) => setTimeout(ok, 200));
      return { logo: now, noFim: L.tracks.size, gravadas: (await V.store.all('tracks')).length };
    });
    eq(r, { logo: 0, noFim: 0, gravadas: 0 }, 'músicas');
    await g.js(() => V.demo.install().then(() => V.ui.go('inicio')));
    await g.until(() => V.lib.tracks.size > 0, null, 'os exemplos voltarem para as próximas etapas');
    await g.p.waitForTimeout(400);
  });
  await g.step('"Desfazer" depois de a playlist chegar de outro aparelho não tira a música que veio de lá', async () => {
    const r = await g.js(() => {
      const L = V.lib;
      const ids = [...L.tracks.keys()];
      const p = L.createPlaylist('Viagem', ids.slice(0, 2));
      V.ui.addTo(p.id, [ids[5]]);
      // a sincronização troca o objeto da playlist e traz outra música
      L.playlists.set(p.id, { ...L.playlists.get(p.id), ids: [...L.playlists.get(p.id).ids, ids[7]] });
      [...document.querySelectorAll('#toasts .toast button')].find((x) => x.textContent === 'Desfazer').click();
      return L.playlists.get(p.id).ids.map((x) => ids.indexOf(x));
    });
    eq(r, [0, 1, 7], 'músicas');
  });

  await g.step('fila de 3.000 músicas: a tela mostra as primeiras 200 e diz quantas faltam', async () => {
    const r = await g.js(() => {
      const ids = [...V.lib.tracks.keys()];
      V.player.addToQueue(Array.from({ length: 3000 }, (_, i) => ids[i % ids.length]));
      V.ui.toggleQueue(true);
      const b = document.querySelector('#queue-b');
      const out = { linhas: b.querySelectorAll('[data-act="q-remove"]').length, resto: b.querySelector('.q-more').textContent, fila: V.player.queue.length };
      V.ui.toggleQueue(false);
      V.player.clearQueue();
      return out;
    });
    ok(r.linhas <= 200 && r.fila === 3000 && r.resto === 'e mais 2.800 músicas', JSON.stringify(r));
  });

  await g.step('backup: dois ids que viram a mesma música entram uma vez; a curtida e a playlist voltam como as mais novas, mesmo depois de uma mudança num aparelho com o relógio adiantado', async () => {
    const r = await g.js(async () => {
      const L = V.lib;
      const x = { ...[...L.tracks.values()].find((y) => y.src === 'session'), id: 'tbackup', path: 'Pasta/Faixa.mp3', size: 777, src: 'blob', liked: 0, likedAt: 0 };
      L.tracks.set(x.id, x);
      L.toggleLike(x.id);
      const liked = x.liked;
      await new Promise((r) => setTimeout(r, 20));
      L.toggleLike(x.id); // descurtida depois, noutro aparelho, com o relógio um minuto adiantado
      const off = (x.likedAt += 60000);
      L.playlists.set('pl-b', { id: 'pl-b', name: 'Mudada lá', ids: [], created: 1, updated: off });
      await L.importBackup(
        JSON.stringify({
          app: 'trilha',
          tracks: [{ id: 'velho1', path: x.path, size: x.size, liked }, { id: 'velho2', path: x.path, size: x.size }],
          playlists: [{ id: 'pl-b', name: 'Restaurada', ids: ['velho1', 'velho2'] }],
        })
      );
      const t = L.tracks.get(x.id);
      const pl = L.playlists.get('pl-b');
      return { nome: pl.name, ids: pl.ids, curtida: t.liked === liked, vence: t.likedAt > off, lista: pl.updated > off };
    });
    eq(r, { nome: 'Restaurada', ids: ['tbackup'], curtida: true, vence: true, lista: true }, 'backup');
  });

  await g.step('o navegador fecha o banco no meio do uso: a Trilha abre outro e continua gravando', async () => {
    const r = await g.js(async () => {
      for (const d of window.__dbs) d.close();
      const n = window.__dbs.length;
      await Promise.all([1, 2, 3].map((i) => V.store.setKv('teste' + i, i)));
      const back = await Promise.all([1, 2, 3].map((i) => V.store.kv('teste' + i)));
      for (const i of [1, 2, 3]) await V.store.del('kv', 'teste' + i);
      return { back, abriu: window.__dbs.length - n };
    });
    eq(r, { back: [1, 2, 3], abriu: 1 }, 'depois de fechado');
  });

  await g.step('espaço: o navegador diz sempre 10 GB livres, e a Trilha não repete isso como se fosse verdade', async () => {
    const free = await g.js(() => V.store.free());
    const est = await g.js(async () => (({ quota, usage }) => (quota - usage) / 2 ** 30)(await navigator.storage.estimate()));
    ok(Number.isInteger(est) ? free === null : free > 0, `o navegador disse ${est} GB livres, a Trilha entendeu ${free}`);
    if (free !== null) return; // um Chromium que ainda conta de verdade
    await g.js(() => V.ui.openSetting('library'));
    await g.until(() => /usados pela Trilha neste aparelho/.test(document.querySelector('#view').textContent), null, 'o texto do armazenamento em Ajustes');
    ok(!(await g.js(() => /disponíveis para a Trilha/.test(document.querySelector('#view').textContent))), 'Ajustes ainda promete espaço');
  });
  await g.close();
}

// Uma pasta de verdade, no armazenamento privado da página: n músicas (WAV curtos, de tamanhos diferentes).
const folder = (g, n) =>
  g.js(async (n) => {
    const wav = (n) => {
      const v = new DataView(new ArrayBuffer(44 + n));
      const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'), v.setUint32(4, 36 + n, true), w(8, 'WAVE'), w(12, 'fmt ');
      v.setUint32(16, 16, true), v.setUint16(20, 1, true), v.setUint16(22, 1, true), v.setUint32(24, 8000, true);
      v.setUint32(28, 8000, true), v.setUint16(32, 1, true), v.setUint16(34, 8, true), w(36, 'data'), v.setUint32(40, n, true);
      return v.buffer;
    };
    const top = await (await navigator.storage.getDirectory()).getDirectoryHandle('Minhas músicas', { create: true });
    window.__pasta = {
      top,
      nome: (i) => `Banda ${1 + (i % 3)} - Canção ${String(i).padStart(2, '0')}.wav`,
      async por(i) {
        const w = await (await top.getFileHandle(this.nome(i), { create: true })).createWritable();
        await w.write(wav(8000 + i * 10));
        await w.close();
      },
      tirar: (i) => top.removeEntry(window.__pasta.nome(i)),
    };
    for (let i = 0; i < n; i++) await window.__pasta.por(i);
    window.showDirectoryPicker = async () => top;
  }, n);
// Vincula a pasta de teste, como "Vincular pasta" faz.
const link = (g) =>
  g.js(async () => {
    const root = { id: 'pteste', name: 'Minhas músicas', handle: window.__pasta.top, added: Date.now() };
    V.lib.roots.set(root.id, root);
    await V.lib.scanRoot(root, V.ui.askGone);
  });

/* =================== pasta vinculada que volta vazia =================== */
async function pasta() {
  const g = await t.open('pasta', PC);
  await folder(g, 24);
  const songs = () => g.js(() => [...V.lib.tracks.values()].filter((x) => x.rootId).length);
  const root = () => g.js(() => [...V.lib.roots.keys()][0]);
  const rescan = async () => {
    await g.js(() => V.ui.go('ajustes'));
    await g.js(() => V.ui.openSetting('roots'));
    await g.p.click(`[data-act="rescan"]`);
  };
  const ask = '#layer .dlg:has(h2:text("Tirar as músicas que sumiram?"))';

  await g.step('uma pasta de 24 músicas entra na biblioteca', async () => {
    await link(g);
    eq([await root(), await songs()], ['pteste', 24], 'pasta e músicas');
    await g.js(() => V.lib.toggleLike([...V.lib.tracks.values()].find((x) => x.rootId).id));
  });

  await g.step('duas músicas apagadas da pasta saem sem pergunta', async () => {
    await g.js(async () => (await window.__pasta.tirar(0), await window.__pasta.tirar(1)));
    await rescan();
    await g.toast('2 removidas');
    eq(await songs(), 22, 'músicas');
  });

  await g.step('a pasta volta vazia: a Trilha pergunta antes de tirar tudo, e "Manter" guarda as músicas', async () => {
    await g.js(async () => {
      for (let i = 2; i < 24; i++) await window.__pasta.tirar(i);
    });
    await rescan();
    await g.p.waitForSelector(ask);
    ok(/22/.test(await g.p.textContent(ask)), 'o diálogo devia dizer quantas sumiram: ' + (await g.p.textContent(ask)));
    await g.shot('pasta vazia');
    await g.p.locator(ask).locator('button', { hasText: 'Manter' }).click();
    await g.toast('ausentes continuam');
    eq(await songs(), 22, 'músicas');
  });

  await g.step('sem ninguém para responder (a leitura sozinha ao abrir), nada sai; os arquivos voltam e tudo toca', async () => {
    eq(await g.js(async () => (await V.lib.scanRoot([...V.lib.roots.values()][0])).kept), 22, 'mantidas');
    await g.js(async () => {
      for (let i = 2; i < 24; i++) await window.__pasta.por(i);
    });
    await rescan();
    await g.until(() => [...document.querySelectorAll('#toasts .toast')].some((x) => /lida de novo: 0 novas$/.test(x.textContent)), null, 'a leitura terminar');
    const r = await g.js(() => ({ n: [...V.lib.tracks.values()].filter((x) => x.rootId).length, curtidas: [...V.lib.tracks.values()].filter((x) => x.rootId && x.liked).length }));
    ok(r.n === 22, JSON.stringify(r));
  });

  await g.step('a pessoa confirma que apagou: aí as músicas saem', async () => {
    await g.js(async () => {
      for (let i = 2; i < 24; i++) await window.__pasta.tirar(i);
    });
    await rescan();
    await g.p.waitForSelector(ask);
    await g.p.locator(ask).locator('button', { hasText: 'Tirar' }).click();
    await g.toast('22 removidas');
    eq(await songs(), 0, 'músicas');
  });
  await g.close();
}

/* =================== "Adicionar pasta" num celular Android =================== */
// A pasta de folder(), agora no disco, para o seletor de pastas do navegador: as músicas de números list e, numa pasta oculta,
// mais uma, que não deve entrar.
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'trilha-pasta-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
const onDisk = (list) => {
  const wav = (n) => {
    const b = Buffer.alloc(44 + n);
    b.write('RIFF', 0), b.writeUInt32LE(36 + n, 4), b.write('WAVEfmt ', 8), b.writeUInt32LE(16, 16), b.writeUInt16LE(1, 20), b.writeUInt16LE(1, 22);
    b.writeUInt32LE(8000, 24), b.writeUInt32LE(8000, 28), b.writeUInt16LE(1, 32), b.writeUInt16LE(8, 34), b.write('data', 36), b.writeUInt32LE(n, 40);
    return b;
  };
  const top = path.join(fs.mkdtempSync(path.join(TMP, 'p')), 'Minhas músicas');
  fs.mkdirSync(path.join(top, '.lixeira'), { recursive: true });
  for (const i of list) fs.writeFileSync(path.join(top, `Banda ${1 + (i % 3)} - Canção ${String(i).padStart(2, '0')}.wav`), wav(8000 + i * 10));
  fs.writeFileSync(path.join(top, '.lixeira', 'Apagada.wav'), wav(7000));
  return top;
};
// O Chrome do Android tem showDirectoryPicker desde a versão 132, e o do teste também, com a pasta de folder(): se a Trilha o
// usasse, as músicas entrariam vinculadas, dependendo da pasta e de uma permissão.
async function android() {
  const g = await t.open('pasta no Android', PHONE);
  const add = async (dir, screen) => {
    await g.js((v) => V.ui.go(v, { force: true }), screen);
    if (screen === 'ajustes') await g.p.tap('.set-list [data-id=library]');
    const [chooser] = await Promise.all([g.p.waitForEvent('filechooser', { timeout: 4000 }).catch(() => null), g.p.tap('#view [data-act="add-folder"]')]);
    ok(chooser && (await chooser.element().evaluate((e) => e.webkitdirectory)), 'devia abrir a escolha de uma pasta para copiar');
    if (!dir) return;
    await chooser.setFiles(dir);
    await g.p.waitForTimeout(100);
    await g.until(() => !V.lib.importing && [...V.lib.tracks.values()].some((x) => x.src !== 'demo'), null, 'a importação terminar');
  };
  const upload = () => g.js(() => [...document.querySelectorAll('#toasts .toast')].map((x) => x.textContent).filter((x) => /upload/.test(x)));
  const kept = () => g.js(() => [...V.lib.tracks.values()].map((x) => x.src).sort().join());

  await g.step('o Chrome vai perguntar sobre “upload”: um aviso diz antes que nada sai do celular, e some se a pessoa desistir', async () => {
    await folder(g, 6);
    await add(null, 'inicio');
    eq(await upload(), ['Se o navegador perguntar sobre “upload”, pode confirmar: a cópia fica neste celular e nada vai para a internet.'], 'aviso');
    await g.shot('android pasta aviso');
    await g.js(() => document.querySelector('#in-folder').dispatchEvent(new Event('cancel')));
    eq(await upload(), [], 'aviso, depois de desistir');
  });
  await g.step('“Adicionar pasta” copia as músicas: nada de vínculo, e as pastas ocultas ficam de fora', async () => {
    await add(onDisk([0, 1, 2, 3, 4, 5]), 'inicio');
    await g.toast('6 músicas adicionadas');
    eq([await kept(), await g.js(() => V.lib.roots.size), await upload()], [Array(6).fill('blob').join(), 0, []], 'músicas, pastas vinculadas e avisos que sobraram');
  });
  await g.step('ao abrir de novo, elas tocam sem pedir acesso, e Ajustes diz que são cópias', async () => {
    await reload(g);
    eq(await g.js(async () => Promise.all([...V.lib.tracks.values()].map(async (x) => (await V.lib.getFile(x)).size === x.size))), Array(6).fill(true), 'arquivos inteiros');
    await g.js(() => V.ui.playCtx('songs', { index: 0 }));
    await g.playing();
    eq(await g.js(() => document.querySelector('#perm-note').hidden), true, 'o pedido de acesso');
    await g.js(() => V.ui.openSetting('library'));
    ok(await g.js(() => /As músicas são copiadas para a Trilha/.test(document.querySelector('#view').textContent)), 'o texto de Ajustes');
  });
  await g.step('uma pasta que a 2.2.1 vinculou continua lá; o que a pessoa adiciona de novo vira cópia, e fica cópia', async () => {
    await g.js(() => (V.player.pause(), V.lib.clearAll()));
    await folder(g, 6);
    await g.js(async () => {
      const root = { id: 'pantiga', name: 'Minhas músicas', handle: window.__pasta.top, added: Date.now() };
      await V.store.put('roots', root);
      V.lib.roots.set(root.id, root);
      await V.lib.scanRoot(root);
      V.lib.toggleLike([...V.lib.tracks.values()].find((x) => /00\.wav$/.test(x.name)).id);
    });
    eq(await kept(), Array(6).fill('handle').join(), 'vinculadas');
    await add(onDisk([0, 1, 2]), 'ajustes');
    await g.toast('3 já estavam na biblioteca');
    const half = 'blob,blob,blob,handle,handle,handle';
    eq([await kept(), await g.js(() => V.lib.roots.size)], [half, 1], 'três copiadas, e a pasta das outras três');
    await g.js(() => V.ui.go('ajustes', { force: true }));
    await g.p.click('.set-list [data-id=library]');
    await g.p.tap('[data-act="rescan"]');
    await g.toast('lida de novo: 0 novas');
    eq(await kept(), half, 'depois de “Ler de novo”');
  });
  await g.step('com a pasta inteira copiada, o vínculo sai, e o pedido de acesso não aparece mais', async () => {
    await add(onDisk([0, 1, 2, 3, 4, 5]), 'ajustes');
    await g.toast('6 já estavam na biblioteca');
    const state = () => g.js(async () => [V.lib.roots.size, (await V.store.all('roots')).length, [...V.lib.tracks.values()].filter((x) => x.liked).map((x) => x.name)]);
    eq([await kept(), await state()], [Array(6).fill('blob').join(), [0, 0, ['Banda 1 - Canção 00.wav']]], 'músicas, pastas e curtida');
    await reload(g);
    eq([await kept(), await state()], [Array(6).fill('blob').join(), [0, 0, ['Banda 1 - Canção 00.wav']]], 'ao abrir de novo');
    eq(await g.js(() => V.lib.needsPermission().then((r) => r.length)), 0, 'pastas esperando permissão');
  });
  await g.close();
}

/* =================== iPhone: a aba do navegador e o app da Tela de Início, cada um com a sua biblioteca =================== */
async function iphone() {
  // Como no Safari: sem o seletor de pastas do Chrome e sem leitor de códigos. app: aberto pela Tela de Início, com uma câmera de mentira.
  const open = (label, device, app) =>
    t.open(label, { ...t.devices[device], colorScheme: 'light' }, (ctx) =>
      ctx.addInitScript((app) => {
        delete window.showDirectoryPicker;
        delete window.BarcodeDetector;
        if (!app) return;
        Object.defineProperty(navigator, 'standalone', { value: true });
        navigator.mediaDevices.getUserMedia = async () => document.createElement('canvas').captureStream();
      }, !!app)
    );
  // Toca num botão e diz o que abriu: a escolha dos arquivos, uma janela, ou nada.
  const tap = async (g, sel) => {
    const [chooser] = await Promise.all([g.p.waitForEvent('filechooser', { timeout: 1000 }).catch(() => null), g.p.tap(sel)]);
    return { chooser, text: await g.js(() => document.querySelector('#layer .dlg')?.innerText || '') };
  };
  const go = (g, v) => g.js((v) => V.ui.go(v, { force: true }), v);
  const link = async (g) => {
    await g.js(() => (location.hash = '#parear=um-codigo-qualquer'));
    await g.p.waitForSelector('#layer .dlg');
    const text = await g.js(() => document.querySelector('#layer .dlg').innerText);
    await g.p.tap('#layer .dlg .acts .btn:not(.primary)');
    await g.p.waitForSelector('#layer .dlg', { state: 'detached' });
    ok(/^Conectar aparelhos\?/.test(text), 'a janela devia perguntar se conecta: ' + text);
    return text;
  };

  const g = await open('iPhone', 'iPhone 13');
  await g.step('antes das primeiras músicas, a Trilha ensina a instalar, e a escolha dos arquivos não abre', async () => {
    for (const act of ['add-folder', 'add-files']) {
      let r = await tap(g, `#view [data-act="${act}"]`);
      ok(!r.chooser && /^Instale a Trilha antes de adicionar músicas/.test(r.text), `${act}: ${r.chooser ? 'abriu a escolha dos arquivos' : r.text || 'nada abriu'}`);
      for (const say of ['No iPhone, o app da Tela de Início não vê as músicas adicionadas nesta aba', 'Compartilhar', 'Adicionar à Tela de Início', 'Abra a Trilha pelo ícone']) ok(r.text.includes(say), `falta “${say}”: ${r.text}`);
      await g.p.waitForTimeout(300);
      await g.shot('iphone instalar antes');
      r = await tap(g, '#layer .dlg .btn.primary');
      eq([!!r.chooser, r.text], [false, ''], 'depois de “Vou instalar”: a escolha dos arquivos e a janela');
    }
  });
  await g.step('quem chega pelo código do computador também fica sabendo, antes de trazer as músicas para a aba', async () => {
    const text = await link(g);
    ok(/as músicas vão ficar só nesta aba do navegador/.test(text) && /Ajustes → Aplicativo/.test(text), text);
  });
  await g.step('“Adicionar aqui” abre a escolha dos arquivos no mesmo toque, e a pergunta não volta', async () => {
    await tap(g, '#view [data-act="add-files"]');
    const here = await tap(g, '#layer .dlg .acts .btn:not(.primary)');
    eq([!!here.chooser, here.text], [true, ''], 'em “Adicionar aqui”');
    const again = await tap(g, '#view [data-act="add-files"]'); // desistiu de escolher, e tocou de novo
    eq([!!again.chooser, again.text], [true, ''], 'no segundo toque');
    const top = onDisk([0, 1]);
    await again.chooser.setFiles(fs.readdirSync(top).filter((f) => f.endsWith('.wav')).map((f) => path.join(top, f)));
    await g.toast('2 músicas adicionadas');
    await reload(g);
    await go(g, 'ajustes');
    await g.p.click('.set-list [data-id=library]');
    for (const act of ['add-folder', 'add-files']) {
      const r = await tap(g, `#view [data-act="${act}"]`);
      eq([!!r.chooser, r.text], [true, ''], `${act}, com músicas na aba`);
    }
    ok(!/só nesta aba/.test(await link(g)), 'o código do computador, com músicas na aba, não precisa do aviso');
  });
  await g.close();

  const app = await open('iPhone, app instalado', 'iPhone 13', true);
  await app.step('no app da Tela de Início, a escolha dos arquivos abre direto', async () => {
    for (const act of ['add-folder', 'add-files']) {
      const r = await tap(app, `#view [data-act="${act}"]`);
      eq([!!r.chooser, r.text], [true, ''], act);
    }
    ok(!/só nesta aba/.test(await link(app)), 'o código do computador, no app, não precisa do aviso');
  });
  await app.step('nele, “Ler código” manda colar o link: pela câmera do iPhone, o link abriria no Safari, com a outra biblioteca', async () => {
    await go(app, 'ajustes');
    await app.p.tap('.set-list [data-id=sync]');
    await app.p.tap('[data-act="sync-scan"]');
    await app.p.waitForSelector('#layer .scan-paste:not([hidden])');
    const text = await app.js(() => document.querySelector('#layer .dlg').innerText);
    ok(/toque em “Copiar link”.*cole aqui/.test(text) && !/app da câmera|aponte/.test(text), text);
    await app.shot('iphone app colar link');
  });
  await app.close();

  const pad = await open('iPad', 'iPad Pro 11');
  await pad.step('no iPad, o texto fala do iPad', async () => {
    const r = await tap(pad, '#view [data-act="add-files"]');
    ok(!r.chooser && /No iPad, o app da Tela de Início/.test(r.text) && !/iPhone/.test(r.text), r.text || (r.chooser ? 'abriu a escolha dos arquivos' : 'nada abriu'));
  });
  await pad.close();
}

/* =================== o disco quase cheio, e o que enche de vez =================== */
async function disco() {
  // Um navegador que ainda não protege os dados da Trilha (teste:protegido, no localStorage: passou a proteger).
  const g = await t.open('disco', PC, (ctx) =>
    ctx.addInitScript(() => {
      window.__pedidos = 0;
      StorageManager.prototype.persisted = async () => !!localStorage.getItem('teste:protegido');
      StorageManager.prototype.persist = async () => (window.__pedidos++, false);
    })
  );
  const asked = () => g.js(() => window.__pedidos);

  await g.step('só com os exemplos, a Trilha não pede nada; ao vincular uma pasta, pede que os dados não sejam apagados', async () => {
    eq(await asked(), 0, 'pedidos');
    await folder(g, 3);
    await link(g);
    ok((await asked()) > 0, 'com uma pasta vinculada, playlists, curtidas e histórico podiam ser apagados pelo navegador');
  });

  await g.step('se o navegador recusou, ela pede de novo a cada abertura; atendida, não pede mais', async () => {
    await reload(g);
    eq(await asked(), 1, 'pedidos ao abrir');
    await g.js(() => localStorage.setItem('teste:protegido', '1'));
    await reload(g);
    eq(await asked(), 0, 'pedidos com os dados já protegidos');
    await g.js(() => V.ui.openSetting('library'));
    await g.until(() => /Armazenamento protegido: o navegador não apaga/.test(document.querySelector('#storage').textContent), null, 'Ajustes dizer que está protegido');
  });

  await g.step('o disco enche de verdade no meio da importação: um aviso diz que as que não couberam tocam só até fechar', async () => {
    await folder(g, 9);
    const r = await g.js(async () => {
      // O erro que o Chromium dá com o disco cheio, antes da cota do site: a transação é cancelada no fim.
      let room = 5;
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...a) {
        const r = put.apply(this, a);
        if (this.name === 'media' && room-- <= 0)
          r.addEventListener('success', () => {
            Object.defineProperty(this.transaction, 'error', { value: new DOMException('Failed to write blobs (IO Error)', 'DataError') });
            this.transaction.abort();
          });
        return r;
      };
      const entries = [];
      for (let i = 0; i < 9; i++) {
        const file = await (await window.__pasta.top.getFileHandle(window.__pasta.nome(i))).getFile();
        entries.push({ path: 'Copiadas/' + file.name, file });
      }
      await V.ui.importFlow(entries);
      const mine = [...V.lib.tracks.values()].filter((x) => x.path.startsWith('Copiadas/'));
      return { blob: mine.filter((x) => x.src === 'blob').length, session: mine.filter((x) => x.src === 'session').length };
    });
    eq(r, { blob: 5, session: 4 }, 'guardadas e só até fechar');
    await g.toast('Falta espaço neste aparelho');
  });
  await g.close();

  // As abas privadas do Safari abrem o banco e guardam os textos, mas recusam os arquivos (WebKit, bug 156347).
  const v = await t.open('aba privada', { ...t.devices['iPhone 13'], colorScheme: 'light' });
  const add = (n) =>
    v.js(async (n) => {
      const entries = [];
      for (let i = 0; i < n; i++) {
        const file = await (await window.__pasta.top.getFileHandle(window.__pasta.nome(i))).getFile();
        entries.push({ path: 'Copiadas/' + file.name, file });
      }
      await V.ui.importFlow(entries);
      return [...document.querySelectorAll('#toasts .toast')].map((x) => x.textContent);
    }, n);
  const why = 'só até você fechar a Trilha. Numa aba privada ou anônima, nada fica guardado: abra a Trilha numa aba comum e adicione de novo.';
  await v.step('o navegador recusa os arquivos sem ser por falta de espaço: o aviso diz quantas, e o que fazer', async () => {
    await folder(v, 3);
    await v.js(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...a) {
        const r = put.apply(this, a);
        if (this.name === 'media' && !window.__aceita)
          r.addEventListener('success', () => {
            Object.defineProperty(this.transaction, 'error', { value: new DOMException('Error preparing Blob/File data to be stored in object store', 'UnknownError') });
            this.transaction.abort();
          });
        return r;
      };
    });
    eq(await add(1), ['1 música adicionada', `Não consegui guardar 1 música: ela toca ${why}`], 'avisos de uma');
    await v.js(() => document.querySelector('#toasts').replaceChildren());
    eq(await add(3), ['2 músicas adicionadas · 1 já estava na biblioteca', `Não consegui guardar 3 músicas: elas tocam ${why}`], 'avisos de três');
    await v.shot('aba privada');
    await v.js(() => V.ui.playCtx('songs', { index: 0 }));
    await v.playing();
  });
  await v.step('quando o navegador aceita, as mesmas ficam guardadas, e não há aviso', async () => {
    await v.js(() => (V.player.pause(), document.querySelector('#toasts').replaceChildren(), (window.__aceita = true)));
    eq(await add(3), ['3 já estavam na biblioteca'], 'avisos');
    await reload(v);
    eq(await v.js(async () => Promise.all([...V.lib.tracks.values()].map(async (x) => (await V.lib.getFile(x)).size === x.size))), [true, true, true], 'arquivos inteiros ao abrir de novo');
  });
  await v.close();

  const b = await t.open('backup', PC, (ctx) => ctx.addInitScript(() => {
    window.claude = { use: async () => null };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (s) => (window.__texto = s) } });
  }));
  await b.step('sem download, Copiar entrega o backup completo', async () => {
    await b.js(() => V.plat.exportBackup());
    await b.p.getByRole('button', { name: 'Copiar', exact: true }).click();
    ok(await b.js(() => {
      const d = JSON.parse(window.__texto || '{}');
      return d.app === 'trilha' && d.tracks.length === V.lib.tracks.size && Array.isArray(d.listens);
    }), 'não copiou o JSON');
  });
  await b.step('se uma playlist não couber, avisa da restauração parcial e aceita tentar de novo', async () => {
    const text = await b.js(async () => {
      const d = JSON.parse(await V.lib.exportBackup());
      d.playlists = [{ id: 'p_teste', name: 'Viagem', ids: [d.tracks[0].id] }];
      const put = V.store.put;
      V.store.put = async (...args) => {
        if (args[0] !== 'playlists') return put(...args);
        V.store.put = put;
        throw new DOMException('Disco cheio', 'QuotaExceededError');
      };
      return JSON.stringify(d);
    });
    const restore = () => b.p.setInputFiles('#in-backup', { name: 'teste.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await restore();
    await b.toast('Parte do backup ficou de fora');
    ok(await b.js(() => !V.lib.playlists.has('p_teste')), 'a playlist sem gravação apareceu');
    await restore();
    await b.toast('Backup restaurado');
    await reload(b);
    ok(await b.js(() => V.lib.playlists.get('p_teste')?.name === 'Viagem'), 'a segunda tentativa não gravou');
  });
  await b.close();
}

/* =================== volume =================== */
async function volume() {
  const g = await t.open('volume no computador', PC);
  await g.step('quem começa agora ouve o som do arquivo, sem redução (100%)', async () => {
    eq(await player(g), { volume: 1, som: 1, mudo: false }, 'volume');
    eq(await g.js(() => document.querySelector('#vol').value), '100', 'barra de volume');
  });
  await g.step('quem estava no volume de fábrica de antes (80%) passa para 100% uma vez, com um aviso', async () => {
    await leave(g, { volume: 0.8, v: null });
    await reload(g);
    eq(await player(g), { volume: 1, som: 1, mudo: false }, 'volume');
    await g.toast('O volume da Trilha foi de 80% para 100%');
    await reload(g);
    ok(!(await g.js(() => /volume da Trilha/.test(document.querySelector('#toasts').textContent))), 'o aviso apareceu de novo');
  });
  await g.step('o volume que a pessoa escolheu fica, mesmo que seja 80%', async () => {
    for (const x of [{ volume: 0.5, v: null }, { volume: 0.8, v: 2 }]) {
      await leave(g, x);
      await reload(g);
      eq((await player(g)).volume, x.volume, `guardado ${JSON.stringify(x)}`);
    }
    await g.js(() => (V.player.setVolume(1), V.player.toggleMute(), V.player.flush()));
    await reload(g);
    eq(await player(g), { volume: 1, som: 1, mudo: true }, 'mudo');
  });
  await g.step('pausar enquanto a música ainda abre: ela fica pronta, mas não começa', async () => {
    await g.js(async () => {
      const ids = [...V.lib.tracks.keys()];
      await V.lib.getFile(V.lib.tracks.get(ids[1]), false); // as de exemplo são feitas na primeira vez
      const get = V.lib.getFile;
      V.lib.getFile = async (...a) => (await new Promise((r) => setTimeout(r, 500)), get(...a));
      void V.player.playContext(ids, 1, null);
      setTimeout(() => V.player.pause(), 150); // o botão do fone, ou o da notificação
    });
    await g.until(() => V.player.isLoaded() && !V.player.loading, null, 'abrir a música');
    await g.p.waitForTimeout(400);
    ok(!(await g.js(() => V.player.isPlaying())), 'começou a tocar mesmo pausada');
    await g.js(() => V.player.play());
    await g.playing(null);
  });
  await g.close();

  const f = await t.open('volume no celular', PHONE);
  await f.step('no celular o som sai inteiro: quem manda é o botão do aparelho, e nada na tela abaixa', async () => {
    for (const x of [{}, { volume: 0.8, v: null }, { volume: 0.3, v: 2, muted: true }]) {
      if (Object.keys(x).length) await leave(f, x), await reload(f);
      const p = await player(f);
      ok(p.som === 1 && !p.mudo, `guardado ${JSON.stringify(x)}: ${JSON.stringify(p)}`);
    }
    ok(!(await f.js(() => /volume da Trilha/.test(document.querySelector('#toasts').textContent))), 'aviso de volume no celular');
    await f.js(() => void V.player.playContext([...V.lib.tracks.keys()], 0, null));
    await f.playing(null);
    await f.js(() => V.ui.openNp());
    await f.p.waitForTimeout(400);
    const seen = await f.js(() => ['#b-mute', '#vol', '#fx-mute', '#fx-vol'].filter((s) => document.querySelector(s) && getComputedStyle(document.querySelector(s)).display !== 'none'));
    eq(seen, [], 'controles de volume à mostra');
  });
  await f.close();
}

/* =================== dedo na tela =================== */
async function dedo() {
  const g = await t.open('celular', PHONE);
  await fill(g, 400);
  await g.step('a linha tocada some da página com o dedo ainda nela: a tela continua se atualizando', async () => {
    await g.js(() => V.ui.go('musicas'));
    await g.p.waitForSelector('#view .tr');
    await g.p.waitForTimeout(300);
    await g.touch('touchStart', 150, 600);
    for (let i = 1; i <= 10; i++) {
      await g.touch('touchMove', 150, 600 - i * 45);
      await g.p.waitForTimeout(16);
    }
    await g.js(() => document.querySelector('main').scrollBy(0, 6000)); // a lista troca as linhas
    await g.p.waitForTimeout(200);
    await g.touch('touchEnd');
    await g.p.waitForTimeout(1500);
    await g.js(() => {
      window.__antes = document.querySelector('#view').firstElementChild;
      V.ui.refreshSoon();
    });
    await g.until(() => window.__antes !== document.querySelector('#view').firstElementChild, null, 'a tela se refazer (ela achava que o dedo continuava ali)', 3000);
  });
  await g.step('um toque fora da janela só a fecha: o que está por trás dela não é apertado', async () => {
    const row = await g.js(() => {
      V.ui.go('musicas');
      window.__toques = [];
      document.addEventListener('click', (e) => window.__toques.push(e.target.className || e.target.tagName), true);
      void V.ui.confirmDlg('Uma pergunta?', 'Um texto qualquer.', 'Sim').then((v) => (window.__resposta = v));
      const box = document.querySelector('#layer .dlg').getBoundingClientRect();
      const r = [...document.querySelectorAll('#view .tr')].map((x) => x.getBoundingClientRect()).find((x) => x.top > 80 && x.bottom < box.top);
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, was: V.player.current };
    });
    await g.p.touchscreen.tap(row.x, row.y);
    await g.p.waitForSelector('#layer .dlg', { state: 'detached' });
    await g.p.waitForTimeout(500);
    const now = await g.js(() => ({ hits: window.__toques, answer: window.__resposta, current: V.player.current }));
    ok(now.answer === false && now.current === row.was && now.hits.join() === 'scrim', `o toque passou pela janela: ${JSON.stringify(now)}`);
  });
  await g.close();
  const m = await t.open('celular, menus', PHONE); // com as músicas de exemplo, que tocam
  await m.step('um toque fora de um menu só o fecha, e o toque seguinte já vale; rolar com o menu aberto também o fecha', async () => {
    await m.js(() => V.ui.go('musicas'));
    await m.p.waitForSelector('#view .tr');
    // As linhas inteiras à vista: o começo do nome, que não é botão nem link, e o ⋯.
    const rows = () => m.js(() => [...document.querySelectorAll('#view .tr')].map((r) => {
      const [box, more, name] = [r, r.querySelector('[data-act="row-menu"]'), r.querySelector('.tn')].map((x) => x.getBoundingClientRect());
      return { id: r.dataset.id, x: name.left + 6, y: name.top + name.height / 2, more: [more.left + more.width / 2, more.top + more.height / 2], top: box.top, bottom: box.bottom };
    }).filter((r) => r.top > 80 && r.bottom < innerHeight - 180));
    const open = async (r) => {
      await m.p.touchscreen.tap(...r.more);
      await m.p.waitForSelector('#layer .menu');
      await m.p.waitForTimeout(100); // o menu só ouve os toques fora depois do que o abriu
    };
    // Uma linha que o menu não cobre, e que não é a que está tocando.
    const free = async (but) => {
      const box = await m.js(() => document.querySelector('#layer .menu').getBoundingClientRect().toJSON());
      return (await rows()).find((r) => r.id !== but && (r.x < box.left - 4 || r.y < box.top - 4 || r.y > box.bottom + 4));
    };
    const now = () => m.js(() => ({ menu: !!document.querySelector('#layer .menu'), current: V.player.current, at: V.ui.route.v }));
    const was = await now();
    await open((await rows())[0]);
    const a = await free();
    await m.p.touchscreen.tap(a.x, a.y);
    await m.p.waitForTimeout(400);
    eq(await now(), was, 'o toque fora do menu fez mais do que fechá-lo');
    await m.p.touchscreen.tap(a.x, a.y);
    await m.until((id) => V.player.current === id, a.id, 'tocar a música, no toque seguinte', 4000);
    // O dedo que rola não vira clique: o menu fecha, e o próximo toque não se perde.
    await open((await rows())[0]);
    const b = await free(a.id);
    await m.touch('touchStart', b.x, b.y);
    for (let i = 1; i <= 6; i++) await m.touch('touchMove', b.x, b.y - i * 20);
    await m.touch('touchEnd');
    await m.p.waitForTimeout(700);
    ok(!(await now()).menu, 'o menu continuou aberto depois de rolar');
    const c = (await rows()).find((r) => r.id !== a.id);
    await m.p.touchscreen.tap(c.x, c.y);
    await m.until((id) => V.player.current === id, c.id, 'tocar a música, no primeiro toque depois de rolar', 4000);
  });
  const bar = () => m.js(() => ({ at: V.player.time() / V.player.duration(), shown: document.querySelector('#np-seek').value / 1000, scroll: document.querySelector('.np-body').scrollTop }));
  await m.step('o sistema toma o toque no meio do arrasto da barra de tempo: a música fica onde estava, e a barra volta a andar', async () => {
    await m.js(() => (V.ui.playCtx('songs'), V.ui.openNp()));
    await m.playing();
    await m.p.waitForTimeout(400);
    const r = await m.p.locator('#np-seek').boundingBox();
    const y = r.y + r.height / 2;
    await m.touch('touchStart', r.x + 20, y);
    for (let i = 1; i <= 8; i++) await m.touch('touchMove', r.x + 20 + i * 18, y);
    ok((await bar()).shown > 0.3, 'o arrasto devia mostrar o ponto escolhido: ' + JSON.stringify(await bar()));
    await m.touch('touchCancel');
    for (const ms of [300, 1200]) {
      await m.p.waitForTimeout(ms);
      const b = await bar();
      ok(b.at < 0.25 && Math.abs(b.at - b.shown) < 0.02, `${ms} ms depois, a barra não acompanha a música: ${JSON.stringify(b)}`);
    }
  });
  await m.step('deslizar o dedo para cima a partir da barra de tempo não pula a música; tocar nela e arrastar de lado, sim', async () => {
    const r = await m.p.locator('#np-seek').boundingBox();
    const y = r.y + r.height / 2;
    const was = (await bar()).at;
    await m.swipe(r.x + r.width * 0.7, y, r.x + r.width * 0.7 + 6, y - 190, { steps: 12 });
    await m.p.waitForTimeout(400);
    const now = await bar();
    ok(now.at - was < 0.1, `o gesto levou a música de ${Math.round(was * 100)}% para ${Math.round(now.at * 100)}%`);
    ok(!now.scroll, 'a tela cabe inteira: não devia rolar: ' + JSON.stringify(now));
    await m.p.touchscreen.tap(r.x + r.width * 0.5, y);
    await m.p.waitForTimeout(250);
    ok(Math.abs((await bar()).at - 0.5) < 0.05, 'um toque no meio da barra: ' + JSON.stringify(await bar()));
    await m.swipe(r.x + r.width * 0.5, y, r.x + r.width * 0.75, y, { hold: 60 });
    await m.p.waitForTimeout(250);
    ok(Math.abs((await bar()).at - 0.75) < 0.05, 'um arrasto até 75%: ' + JSON.stringify(await bar()));
    await m.js(() => (V.player.pause(), V.ui.closeNp()));
  });
  await m.step('uma janela que abre enquanto “Tocando agora” ainda desce com o dedo fica com o foco', async () => {
    await m.p.locator('#bar-title').tap();
    await m.until(() => !document.querySelector('#np').hidden, null, 'a tela cheia abrir');
    await m.p.waitForTimeout(400);
    const [x, y] = await m.js(() => { const r = document.querySelector('#np-art, .np-art, #np .cover').getBoundingClientRect(); return [r.left + r.width / 2, r.top + 40]; });
    await m.swipe(x, y, x + 4, y + 320, { hold: 60 });
    await m.js(() => void V.ui.confirmDlg('Uma janela', 'Aberta antes de a tela acabar de descer.'));
    await m.until(() => document.querySelector('#np').hidden, null, 'a tela cheia fechar');
    await m.p.waitForTimeout(150);
    ok(await m.js(() => document.querySelector('#layer .dlg').contains(document.activeElement)), 'o foco saiu da janela aberta: ' + (await focus(m)));
    await m.js(() => V.ui.closeDialogs());
  });
  await m.step('no mini player, tocar no nome do artista ou no espaço vazio também abre “Tocando agora”; os botões só fazem o deles', async () => {
    await m.js(() => (V.player.pause(), V.ui.closeNp()));
    await m.until(() => document.querySelector('#np').hidden && !V.player.isPlaying(), null, 'a tela cheia fechar e a música pausar');
    const mid = async (sel) => {
      const r = await m.p.locator(sel).first().boundingBox();
      return [r.x + r.width / 2, r.y + r.height / 2];
    };
    const [cd, play] = [await m.p.locator('.cd-mobile').boundingBox(), await m.p.locator('#b-play-m').boundingBox()];
    const now = () => m.js(() => ({ np: !document.querySelector('#np').hidden, at: V.ui.route.v, on: V.player.isPlaying(), like: !!V.lib.tracks.get(V.player.current).liked }));
    const was = await now();
    for (const [what, at] of [['o nome do artista', await mid('#bar-sub a')], ['o vazio entre os botões', [(cd.x + cd.width + play.x) / 2, play.y + play.height / 2]], ['a capa', await mid('.bar-art')]]) {
      await m.p.touchscreen.tap(...at);
      await m.p.waitForTimeout(450);
      eq(await now(), { ...was, np: true }, `tocar em ${what}`);
      await m.js(() => V.ui.closeNp());
      await m.p.waitForTimeout(350);
    }
    await m.p.touchscreen.tap(...(await mid('#bar-like')));
    await m.p.touchscreen.tap(...(await mid('#b-play-m')));
    await m.p.waitForTimeout(350);
    eq(await now(), { ...was, on: !was.on, like: !was.like }, 'curtir e tocar pelo mini player');
    await m.js(() => (V.player.pause(), V.lib.toggleLike(V.player.current)));
  });
  await m.step('numa lista, tocar no nome do artista toca a música, como no resto da linha; para um leitor de tela, ele ainda é um link', async () => {
    await m.js(() => (V.player.pause(), V.ui.closeNp(), V.ui.go('musicas')));
    // A lista já estava aberta, e rolada: ir para ela de novo a leva até o topo, aos poucos.
    await m.until(() => V.ui.route.v === 'musicas' && document.querySelector('#np').hidden && document.querySelector('#main').scrollTop === 0 && document.querySelectorAll('#view .tr .ta a').length > 4, null, 'a lista abrir e parar no topo');
    const row = m.p.locator('#view .tr').nth(2);
    const song = (await row.locator('.tn').textContent()).trim();
    const r = await row.locator('.ta a').first().boundingBox();
    await m.p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    await m.until((song) => V.ui.route.v !== 'musicas' || V.lib.tracks.get(V.player.current).title === song, song, 'a música da linha começar', 4000);
    await m.p.waitForTimeout(150);
    eq(await m.js(() => ({ at: V.ui.route.v, song: V.lib.tracks.get(V.player.current).title })), { at: 'musicas', song }, 'tocar no nome do artista');
    await m.js(() => (V.player.pause(), document.querySelectorAll('#view .tr')[2].querySelector('.ta a').click()));
    await m.until(() => V.ui.route.v === 'artista', null, 'a página do artista abrir para quem usa um leitor de tela');
  });
  await m.step('os botões que só têm símbolo no celular dizem o nome a um leitor de tela', async () => {
    const bad = [];
    for (const v of ['inicio', 'musicas', 'biblioteca', 'ajustes']) {
      await m.js((v) => V.ui.go(v), v);
      await m.p.waitForTimeout(350);
      // O + do alto só existe na Biblioteca.
      if ((await m.p.getByRole('button', { name: 'Adicionar', exact: true }).count()) !== +(v === 'biblioteca')) bad.push(`${v}: o botão + do alto está sem nome, ou fora do lugar`);
      if (await m.p.getByRole('button', { name: /^$/ }).count()) bad.push(`${v}: ${await m.p.getByRole('button', { name: /^$/ }).evaluateAll((l) => l.map((b) => b.outerHTML.slice(0, 80)).join(' '))}`);
    }
    ok(!bad.length, bad.join(' | '));
  });
  await m.close();
}

/* =================== a abertura, com o banco lento ou que não abre =================== */
async function abertura() {
  // window.__banco: 'lento' (responde depois de 5 s) ou 'recusa' (dá erro); fica guardado para as recargas.
  const g = await t.open('abertura', PHONE, (ctx) =>
    ctx.addInitScript(() => {
      const mode = () => sessionStorage.getItem('teste-banco') || '';
      const all = IDBObjectStore.prototype.getAll;
      IDBObjectStore.prototype.getAll = function (...a) {
        if (this.name === 'tracks' && mode() === 'leitura') throw new DOMException('Falhou a leitura', 'UnknownError');
        if (this.name === 'tracks' && mode() === 'saindo') {
          // A aba foi escondida depois de abrir o banco, antes da recuperação da fila.
          window.dispatchEvent(new Event('pagehide'));
        }
        return all.apply(this, a);
      };
      const open = IDBFactory.prototype.open;
      IDBFactory.prototype.open = function (name, ...a) {
        if (name !== 'vitrola' || !['lento', 'recusa'].includes(mode())) return open.call(this, name, ...a);
        const r = open.call(this, mode() === 'recusa' ? 'vitrola-recusa' : name, ...a);
        const h = {};
        for (const k of ['onsuccess', 'onerror', 'onupgradeneeded']) Object.defineProperty(r, k, { get: () => h[k], set: (f) => (h[k] = f) });
        if (mode() === 'recusa') r.addEventListener('success', () => (r.result.close(), h.onerror && h.onerror.call(r, new Event('error'))));
        else r.addEventListener('success', (e) => setTimeout(() => h.onsuccess && h.onsuccess.call(r, e), 5000));
        return r;
      };
    })
  );
  const mode = (m) => g.js((m) => sessionStorage.setItem('teste-banco', m), m);

  await g.step('com uma fila guardada, o banco demora 5 s: a tela explica a espera e a biblioteca abre inteira', async () => {
    await g.js(() => {
      const ids = [...V.lib.tracks.keys()];
      V.lib.createPlaylist('Guardada', ids.slice(0, 4));
      V.player.playContext(ids, 2, null);
      V.player.addToQueue(ids.slice(5, 8));
    });
    await g.playing(null);
    await g.js(() => (V.player.flush(), new Promise((r) => setTimeout(r, 500))));
    await mode('lento');
    await g.p.reload();
    await g.until(() => /demorando mais que o normal/.test(document.querySelector('#view').textContent), null, 'o aviso de que está demorando', 5000);
    await g.p.waitForSelector('html.ready', { timeout: 15000 });
    const r = await g.js(() => ({ guarda: V.store.persistent, playlist: [...V.lib.playlists.values()].some((p) => p.name === 'Guardada'), fila: V.player.queue.length, avisos: document.querySelector('#toasts').textContent }));
    eq(r, { guarda: true, playlist: true, fila: 3, avisos: '' }, 'depois de abrir');
  });

  await g.step('o banco não abre: em vez de uma biblioteca vazia, a tela diz o que houve e oferece tentar de novo', async () => {
    await mode('recusa');
    await g.p.reload();
    await g.p.waitForSelector('#view .empty', { timeout: 15000 });
    const text = await g.p.textContent('#view');
    ok(/A biblioteca não abriu/.test(text) && /continua guardada neste aparelho/.test(text), text);
    await g.shot('biblioteca não abriu');
    await mode('');
    await g.p.click('#reload');
    await g.p.waitForSelector('html.ready', { timeout: 15000 });
    ok(await g.js(() => V.store.persistent && V.player.queue.length === 3), 'a biblioteca não voltou');
  });

  await g.step('fechar a aba enquanto as músicas ainda estão sendo lidas não zera a fila', async () => {
    await mode('saindo');
    await reload(g);
    await mode('');
    eq(await g.js(() => V.player.queue.length), 3, 'fila da última visita');
  });

  await g.step('o banco abriu mas as músicas não vieram: interrompe a abertura até tentar de novo', async () => {
    await g.js(() => (V.player.clearQueue(), V.player.addToQueue([...V.lib.tracks.keys()].slice(0, 3)), V.player.flush()));
    await mode('leitura');
    await g.p.reload();
    await g.p.waitForSelector('#reload, html.ready', { state: 'attached' });
    await mode('');
    ok(await g.js(() => !!document.querySelector('#reload') && !V.plat.booted), 'abriu uma biblioteca incompleta');
    await g.p.keyboard.press('n');
    ok(await g.js(() => !document.querySelector('.dlg') && !!document.querySelector('.tabs').inert), 'a tela de erro deixou criar uma playlist');
    await g.p.click('#reload');
    await g.p.waitForSelector('html.ready');
    eq(await g.js(() => [V.player.queue.length, V.lib.tracks.size > 0, document.querySelector('.tabs').inert]), [3, true, false], 'fila, músicas e navegação na volta');
  });

  await g.step('"Abrir sem ela, só por agora": funciona em memória, e a fila de verdade continua guardada', async () => {
    await mode('recusa');
    await g.p.reload();
    await g.p.waitForSelector('#skip', { timeout: 15000 });
    await g.p.click('#skip');
    await g.p.waitForSelector('html.ready', { timeout: 15000 });
    ok(!(await g.js(() => V.store.persistent)), 'devia estar em memória');
    await g.js(() => (V.player.playContext([...V.lib.tracks.keys()].slice(0, 2), 0, null), V.player.clearQueue(), V.player.flush()));
    await g.p.evaluate(() => (sessionStorage.clear(), 0)); // o mesmo que fechar a aba
    await reload(g);
    const r = await g.js(() => ({ guarda: V.store.persistent, playlist: [...V.lib.playlists.values()].some((p) => p.name === 'Guardada'), fila: V.player.queue.length }));
    eq(r, { guarda: true, playlist: true, fila: 3 }, 'na volta');
  });

  await g.step('um estado do player estragado não impede a Trilha de abrir, e a música volta a tocar', async () => {
    const ids = await g.js(() => [...V.lib.tracks.keys()]);
    const order = ids.map((_, i) => i);
    for (const [why, change, fila] of [
      ['a fila não é uma lista', { queue: { length: 3 } }, 0],
      ['a fila com lixo no meio', { queue: [null, 5, ids[1], { id: ids[2] }] }, 1],
      ['a lista parada entre duas músicas', { queue: [], ctx: { ids, order, pos: 1.5, src: null } }, 0],
      ['a ordem com repetidas', { queue: [], ctx: { ids, order: order.map(() => 0), pos: 2, src: null } }, 0],
    ]) {
      await leave(g, change);
      await reload(g);
      eq(await g.js(() => V.player.queue.length), fila, why);
      await g.js(() => (V.player.play(), 0));
      await g.playing(null);
      const next = await g.js(() => V.player.upcoming(Infinity).next);
      ok(new Set(next).size === next.length, `${why}: "A seguir" com repetidas`);
      await g.js(() => V.player.pause());
    }
  });
  await g.close();
}

/* =================== os avisos: o tempo deles, e o aparelho cheio =================== */
async function avisos() {
  const g = await t.open('avisos', PC);
  const { js, step, until, p } = g;
  const shown = (key) => js((key) => !!document.querySelector(`#toasts [data-key="${key}"]`), key);
  const put = (o) => js((o) => (V.ui.toast('A playlist saiu.', { key: 'teste', action: 'Desfazer', run: () => (window.__desfez = true), ...o }), 0), o);

  await step('um aviso com botão espera enquanto o mouse está em cima dele, e sai depois', async () => {
    await put({ ms: 700 });
    await p.hover('#toasts [data-key="teste"]');
    await p.waitForTimeout(1800);
    ok(await shown('teste'), 'o aviso saiu debaixo do mouse');
    await p.click('#toasts [data-key="teste"] button');
    ok(await js(() => window.__desfez), 'o botão devia funcionar');
    await put({ ms: 700 });
    await p.hover('#toasts [data-key="teste"]');
    await p.waitForTimeout(300);
    await p.mouse.move(200, 300);
    await until(() => !document.querySelector('#toasts .toast'), null, 'o aviso sair', 4000);
  });

  await step('pelo teclado também: com o foco no botão, o aviso não some', async () => {
    await put({ ms: 700 });
    await p.focus('#toasts [data-key="teste"] button');
    await p.waitForTimeout(1500);
    ok(await shown('teste'), 'o aviso saiu com o foco nele');
    await js(() => document.activeElement.blur());
    await until(() => !document.querySelector('#toasts .toast'), null, 'o aviso sair', 4000);
  });

  await step('no tempo de sempre: sem ninguém em cima, com botão fica 8 segundos', async () => {
    const t0 = Date.now();
    await put({});
    await p.mouse.move(200, 300);
    await p.waitForTimeout(6500);
    ok(await shown('teste'), 'saiu cedo demais');
    await until(() => !document.querySelector('#toasts .toast'), null, 'o aviso sair', 4000);
    ok(Date.now() - t0 < 10500, 'ficou tempo demais');
  });

  await step('o aparelho encheu: uma curtida que não coube avisa, uma vez só, e a Trilha continua funcionando', async () => {
    await js(() => {
      // O erro que o Chromium dá com a cota cheia: a transação é cancelada no fim.
      const put = IDBObjectStore.prototype.put;
      window.__cheio = true;
      IDBObjectStore.prototype.put = function (...a) {
        const r = put.apply(this, a);
        if (window.__cheio && this.name !== 'media')
          r.addEventListener('success', () => {
            Object.defineProperty(this.transaction, 'error', { value: new DOMException('Encountered full disk while committing transaction.', 'QuotaExceededError') });
            this.transaction.abort();
          });
        return r;
      };
      const [a, b] = [...V.lib.tracks.keys()];
      V.lib.toggleLike(a, true);
      V.lib.toggleLike(b, true);
      V.lib.createPlaylist('Que não coube', [a]);
    });
    await g.toast('Este aparelho está sem espaço');
    eq(await js(() => document.querySelectorAll('#toasts [data-key="cheio"]').length), 1, 'avisos');
    eq(await js(() => [...V.lib.playlists.values()].some((x) => x.name === 'Que não coube')), true, 'a playlist na tela');
    await js(() => {
      window.__cheio = false;
      document.querySelector('#toasts [data-key="cheio"]').remove();
      V.lib.toggleLike([...V.lib.tracks.keys()][2], true);
    });
    await p.waitForTimeout(400);
    ok(!(await shown('cheio')), 'com espaço de novo, nada a avisar');
  });
  await g.close();
  const mobile = await t.open('transferência', phone(320, 568));
  await mobile.step('a transferência no ⋯ dos dois players deixa a letra livre e fecha os detalhes ao terminar', async () => {
    const { p, js, until } = mobile;
    await mobile.album('Janela Aberta', 0);
    await mobile.playing();
    await js(() => {
      V.player.pause();
      V.player.seek(12);
      window.__recv = { n: 5, total: 20, bytes: 250, totalBytes: 1000 };
      V.sync.list = () => [{ id: 'teste', name: 'Computador', session: { recv: window.__recv, sent: { n: 0, total: 0 } } }];
      V.sync.ui.progress();
      V.ui.openNp('cover');
    });
    for (const sel of ['#np [data-act="np-menu"]', '#fx-menu']) {
      const cd = sel === '#fx-menu';
      if (cd) {
        await js(() => {
          V.fluxo.show(true, { instant: true });
          V.fluxo.encarte.pick('album:' + V.lib.albumOf.get(V.player.current));
          document.querySelector('#cd-pages [data-book="lyrics"]').click();
        });
        await p.waitForSelector('#cd-print .now');
      }
      const menu = p.locator(sel);
      ok(/25%/.test(await menu.getAttribute('aria-description')) && await p.locator('#task').isHidden(), 'o andamento devia ficar só no ⋯');
      await menu.click();
      await p.locator('#layer .menu button', { hasText: 'Recebendo músicas' }).click();
      await p.waitForSelector('.sync-detail [aria-valuenow="25"]');
      if (!cd) {
        await p.locator('.sync-detail .btn.primary').click();
        ok(await menu.evaluate(b => document.activeElement === b), 'o foco devia voltar ao ⋯');
      }
    }
    await js(() => { window.__recv.bytes = 500; V.sync.ui.progress(); });
    await p.waitForSelector('.sync-detail [aria-valuenow="50"]');
    await js(() => { V.sync.list = () => []; V.sync.ui.progress(); });
    await until(() => !document.querySelector('.sync-detail, .transferring') && document.querySelector('#sync-progress').hidden, null, 'o indicador sumir');
    ok(await p.locator('#cd-print .now').isVisible() && await p.locator('#fx-verso').isHidden(), 'voltar ao encarte');
  });
  await mobile.close();
  await front('no celular', phone(360, 727), [[360, 727], [853, 384], [640, 360], [320, 568]]);
  await front('no tablet', phone(800, 1280), [[800, 1280], [1280, 800], [600, 960], [1024, 768]]);
  await front('no computador', PC, [[1250, 872], [1000, 700], [1920, 1080]]);
}

// Um aviso com "Desfazer" fica 8 segundos, e o progresso de uma importação, às vezes uma hora: nenhum dos dois pode ficar na frente dos
// controles. O que rola dentro do painel (a letra, a lista) não conta, porque sai de baixo dele, nem a capa, onde o aviso fica:
// ela recebe o toque em volta.
async function front(where, opts, sizes) {
  const g = await t.open('avisos ' + where, opts);
  // Os controles que param de receber o toque com o aviso, e com o progresso, na tela.
  const lost = (all) =>
    g.js(async (all) => {
      const next = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
      const free = (e) => {
        const r = e.getBoundingClientRect();
        const at = r.width > 4 && r.height > 4 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!at && e.contains(at);
      };
      const names = (list) => list.filter((e) => !free(e)).map((e) => e.getAttribute('aria-label') || e.textContent.trim());
      const list = [...document.querySelectorAll(all)].filter((e) => !e.closest('#np-panel, .np-art') && free(e));
      V.ui.toast('“Um nome nem curto nem comprido” usa “leve”.', { key: 'frente', action: 'Desfazer', run() {}, ms: 60000 });
      await next();
      const box = document.querySelector('#toasts [data-key="frente"]');
      const r = box.getBoundingClientRect();
      const aviso = names(list);
      box.remove();
      const task = document.querySelector('#task');
      task.hidden = false;
      await next();
      const progresso = names(list);
      task.hidden = true;
      return { controles: list.length > 3, aviso, progresso, inteiro: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight };
    }, all);
  const fine = { controles: true, aviso: [], progresso: [], inteiro: true };

  await g.step('nem um aviso nem o progresso de uma importação cobrem os controles de “Tocando agora”', async () => {
    await g.album('Janela Aberta', 0);
    await g.playing('Manhã de Domingo');
    await g.js(() => (V.player.pause(), V.eq.commit(V.curvas.lines('curva leve = +1 0 0 0 0 0 0 0 0 +1\n* | * | leve'), 'colar')));
    await g.js(() => (document.querySelector('#toasts').textContent = '')); // o de "1 curva nova"
    for (const [width, height] of sizes) {
      await g.p.setViewportSize({ width, height });
      for (const tab of ['cover', 'simple', 'lyrics', 'queue', 'info']) {
        await g.js((tab) => V.ui.openNp(tab), tab);
        await g.p.waitForTimeout(tab === 'cover' ? 400 : 120);
        eq(await lost('#np :is(button, a, input)'), fine, `${width}×${height}, ${tab}`);
      }
    }
  });

  await g.step('um menu abre por cima do aviso, com todos os itens à mão', async () => {
    for (const [width, height] of sizes) {
      await g.p.setViewportSize({ width, height });
      const seen = await g.js(async () => {
        V.ui.closeNp();
        V.ui.toast('“Um nome nem curto nem comprido” usa “leve”.', { key: 'frente', action: 'Desfazer', run() {}, ms: 60000 });
        await new Promise((r) => setTimeout(r, 300));
        const [toast, box] = [document.querySelector('#toasts [data-key="frente"]'), document.querySelector('#layer')];
        const r = toast.getBoundingClientRect();
        V.ui.menu({ x: r.left, y: r.bottom + 8 }, Array.from({ length: 6 }, (_, i) => ({ label: 'Item ' + (i + 1), run() {} })), 'Teste');
        const m = box.querySelector('.menu').getBoundingClientRect();
        const hidden = [...box.querySelectorAll('.menu button')].filter((b) => {
          const q = b.getBoundingClientRect();
          return !b.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2));
        });
        const out = { junto: m.top < r.bottom && m.bottom > r.top && m.left < r.right && m.right > r.left, cobertos: hidden.map((b) => b.textContent) };
        V.ui.closeMenu();
        toast.remove();
        return out;
      });
      eq(seen, { junto: true, cobertos: [] }, `${width}×${height}`);
    }
  });

  if (opts === PC)
    await g.step('com uma janela aberta, o aviso vai para o alto, e os botões dela continuam livres', async () => {
      for (const [width, height] of sizes) {
        await g.p.setViewportSize({ width, height });
        await g.js(() => void V.eqTela.open('t:' + V.player.current, true));
        await g.p.click('.ez-win .ez-tile:not([aria-pressed="true"])'); // só com uma curva por salvar os botões aparecem
        await g.p.waitForTimeout(250);
        eq({ ...(await lost('.scrim :is(button, input)')), progresso: [] }, fine, `${width}×${height}`);
        await g.p.keyboard.press('Escape');
        await g.until(() => !document.querySelector('.ez-win'), null, 'a janela fechar');
      }
    });
  await g.close();
}

/* =================== todas as telas, menus e janelas, com nomes difíceis, em várias larguras =================== */
async function telas(label, opts, sizes) {
  const g = await t.open(label, { serviceWorkers: 'allow', ...opts }, async (ctx) => {
    await ctx.route('https://api.deezer.com/**', (route) => route.fulfill({ contentType: 'text/javascript', body: `${new URL(route.request().url()).searchParams.get('callback')}({"data":[]})` }));
    await ctx.addInitScript(() => {
      window.__espera = (ms = 0) => new Promise((r) => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(r)), ms));
      // O que passa dos lados de uma tela sem estar dentro de algo que corta ou rola: é o que faz tudo balançar de
      // lado sob o dedo. O fundo desfocado do Modo CD e da tela cheia, e as caixas dos lados da estante, passam de propósito.
      // O disco é redondo e gira: a caixa dele, de lado, é maior do que ele. Quem conta é o quadrado parado em volta.
      window.__passa = (sel) => {
        const root = document.querySelector(sel);
        if (!root || root.hidden) return ['não abriu'];
        const at = sel === '#main' ? root.getBoundingClientRect().left : 0;
        const end = at + (sel === '#main' ? root.clientWidth : innerWidth);
        const out = [];
        for (const e of root.querySelectorAll('*')) {
          const r = e.getBoundingClientRect();
          if (r.width < 1 || r.height < 1 || (r.right <= end + 1 && r.left >= at - 1) || e.closest('.fx-field, .np-bg, .cd-rotor, .cd-case:not([data-offset="0"])')) continue;
          if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
          let p = e.parentElement;
          while (p !== root && getComputedStyle(p).overflowX === 'visible') p = p.parentElement;
          if (p === root) out.push(`${e.tagName.toLowerCase()}.${String(e.className.baseVal ?? e.className).trim().replace(/\s+/g, '.')} (${Math.round(r.left)} a ${Math.round(r.right)}, a tela vai de ${Math.round(at)} a ${Math.round(end)})`);
        }
        // Uma palavra sem fim transborda sem a caixa dela passar de lugar nenhum: a janela ou o menu rola de lado, e a tela corta.
        for (const box of [root, ...root.querySelectorAll('.dlg, .menu')]) {
          if (box.scrollWidth <= box.clientWidth + 1 || (sel !== '#main' && /hidden|clip/.test(getComputedStyle(box).overflowX))) continue;
          const who = [...box.querySelectorAll('*')].filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible').pop() || box;
          out.push(`o texto de ${who.tagName.toLowerCase()}.${String(who.className).trim().replace(/\s+/g, '.')} transborda (${box.scrollWidth} de ${box.clientWidth}): “${who.textContent.trim().slice(0, 40)}”`);
        }
        return out.slice(0, 2);
      };
    });
  });
  await g.js(strange);
  await g.js(curves);
  for (const [width, height] of sizes) {
    const size = `${width}×${height}`;
    await g.p.setViewportSize({ width, height });
    await g.p.waitForTimeout(300);

    await g.step(`${size}: nenhuma tela passa da largura, nem com nomes enormes`, async () => {
      const bad = await g.js(async () => {
        const L = V.lib;
        const routes = [...['inicio', 'busca', 'retrospectiva', 'biblioteca', 'albuns', 'artistas', 'musicas', 'curtidas', 'playlists', 'ajustes', 'mix'].map((v) => ({ v })), { v: 'decada', id: '2000' }];
        for (const [v, m] of [['album', L.albums], ['artista', L.artists], ['playlist', L.playlists]]) for (const id of m.keys()) routes.push({ v, id });
        const out = [];
        for (const r of routes) {
          V.ui.go(r);
          await __espera(40);
          for (const x of __passa('#main')) out.push(`${r.v}: ${x}`);
        }
        for (const q of ['uma frase', 'umapal', 'feat', '<b>', 'أ', 'nadaparecidocomisso'.repeat(9)]) {
          V.ui.go('busca');
          V.ui.setQuery(q);
          await __espera(120);
          for (const x of __passa('#main')) out.push(`busca por “${q.slice(0, 20)}”: ${x}`);
        }
        V.ui.setQuery('');
        return out;
      });
      ok(!bad.length, bad.slice(0, 4).join(' | '));
    });

    await g.step(`${size}: a barra, a fila, "Tocando agora" e o Modo CD também não`, async () => {
      const bad = await g.js(async () => {
        const by = (re) => [...V.lib.tracks.values()].find((t) => re.test(t.title)).id;
        const out = [];
        const see = (name, sel) => __passa(sel).forEach((x) => out.push(`${name}: ${x}`));
        for (const id of [by(/^Umapal/), by(/^Uma frase/), by(/^أ/)]) {
          V.player.playContext([id, ...[...V.lib.tracks.keys()].slice(0, 30)], 0, null);
          await __espera(150);
          see('barra', '#bar');
          V.ui.toggleQueue(true), await __espera(300), see('fila', '#queue'), V.ui.toggleQueue(false);
          V.ui.openNp(), await __espera(400), see('tela cheia', '#np'), V.ui.closeNp(), await __espera(300);
          V.fluxo.show(true);
          for (const where of ['encarte', 'tocando']) V.fluxo.visual(where), await __espera(500), see(`Modo CD (${where})`, '#fx');
          V.fluxo.ahead(), await __espera(400), see('“A seguir” no Modo CD', '#fx');
          V.fluxo.rio.rise(false), V.fluxo.show(false), await __espera(300);
        }
        // No Modo CD, um álbum e uma playlist abrem no encarte, e um artista filtra a estante; os mesmos CDs, também na caixa.
        V.fluxo.show(true);
        V.fluxo.visual('encarte');
        await __espera(500);
        for (const [v, m] of [['album', V.lib.albums], ['artista', V.lib.artists], ['playlist', V.lib.playlists]]) {
          for (const x of [...m.values()].filter((x) => (x.title || x.name).length > 60 || /[<أف]/.test(x.title || x.name))) {
            V.ui.go({ v, id: x.id });
            await __espera(450); // a folha entra de lado
            see(`${v} no Modo CD`, '#fx');
            if (v === 'artista') continue;
            V.fluxo.encarte.pick(`${v}:${x.id}`, false);
            await __espera(450);
            see(`a caixa (${v})`, '#fx');
          }
        }
        for (const q of ['', 'umapal', 'feat', '<b>', 'nadaparecidocomisso'.repeat(9)]) {
          V.fluxo.encarte.find(q);
          await __espera(250);
          see(`Procurar “${q.slice(0, 20)}”`, '#layer');
          V.ui.closeDialogs();
          await __espera(250);
        }
        V.fluxo.show(false);
        await __espera(300);
        V.player.pause();
        return out;
      });
      ok(!bad.length, bad.slice(0, 4).join(' | '));
    });

    await g.step(`${size}: o equalizador também não, nas três partes, com curvas e regras de nome enorme`, async () => {
      const bad = await g.js(async () => {
        const by = (re) => [...V.lib.tracks.values()].find((t) => re.test(t.title)).id;
        const out = [];
        const tab = (id) => document.querySelector(`#ez-t-${id}`).click();
        V.ui.go('equalizador');
        const ofBig = [...V.lib.tracks.values()].find((t) => /^Umapal/.test(V.lib.artistsOf(t)[0]) && V.eq.of(t).kind === 'artist').id; // a curva dela é a de todas do artista de nome enorme
        for (const [re, id] of [/^Umapal/, /^Uma frase/, /^أ/, /^🎵/].map((re) => [re, by(re)]).concat([['a do artista', ofBig]])) {
          V.player.playContext([id], 0, null);
          tab('agora');
          await __espera(80);
          if (!document.querySelector('#ez .ez-cur')) out.push(`${re}: a curva da música não apareceu`);
          for (const on of [false, true]) { // desligado, a frase que diz de onde vem a curva é outra
            V.eq.setOn(on);
            await __espera(40);
            for (const x of __passa('#main')) out.push(`agora, ${on ? 'ligado' : 'desligado'}: ${x}`);
          }
          document.querySelector('.ez-tile:not([aria-pressed="true"]):not(.more)').click(); // escolhida e ainda não salva: aparece "Usar em"
          await __espera(40);
          if (!document.querySelector('#ez .ez-use.on')) out.push(`${re}: não perguntou onde usar a curva`);
          for (const x of __passa('#main')) out.push(`agora: ${x}`);
        }
        V.player.playContext([by(/^Umapal/)], 0, null); // a janela é de uma música que não está tocando
        void V.eqTela.open('t:' + ofBig);
        await __espera(300);
        if (!/^Escolhida para todas de Umapal/.test(document.querySelector('.ez-win .ez-from').textContent)) out.push('a janela não diz de onde vem a curva');
        for (const x of __passa('#layer')) out.push(`janela: ${x}`);
        V.ui.closeDialogs();
        V.player.pause();
        tab('curvas');
        await __espera(80);
        if (document.querySelectorAll('#ez-rules .ez-row').length < 10) out.push('as regras não apareceram');
        for (const x of __passa('#main')) out.push(`curvas: ${x}`);
        tab('arquivo');
        document.querySelector('#ez-file details').open = true;
        await __espera(80);
        for (const x of __passa('#main')) out.push(`arquivo: ${x}`);
        return out;
      });
      ok(!bad.length, bad.slice(0, 4).join(' | '));
    });

    await g.step(`${size}: um nome que não cabe na fila termina em “…”, e nenhum texto fica por cima de outro`, async () => {
      const bad = await g.js(async () => {
        const out = [];
        const over = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
        // As caixas dos textos à vista: só as letras, sem a área de toque em volta nem o que a própria caixa corta.
        const texts = (sel) =>
          [...document.querySelectorAll(sel)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => {
            const range = document.createRange();
            range.selectNodeContents(e);
            const [r, own] = [range, e].map((x) => x.getBoundingClientRect());
            const cuts = getComputedStyle(e).overflowX !== 'visible'; // sem isso, o texto passa da caixa e vai por cima do vizinho
            const box = { left: cuts ? Math.max(r.left, own.left) : r.left, right: cuts ? Math.min(r.right, own.right) : r.right, top: r.top, bottom: r.bottom };
            return { text: e.textContent.trim(), box };
          }).filter((x) => x.text && x.box.right > x.box.left);
        const clash = (where, list) => list.forEach((a, i) => list.slice(i + 1).forEach((b) => over(a.box, b.box) && out.push(`${where}: “${a.text}” por cima de “${b.text}”`)));
        const huge = [...V.lib.tracks.values()].find((t) => /^Umapal/.test(t.title)).id;
        V.player.playContext([huge, ...[...V.lib.tracks.keys()].filter((id) => id !== huge).slice(0, 30)], 0, null);
        V.player.pause();
        for (const [name, open, close, sel] of [['fila', () => V.ui.toggleQueue(true), () => V.ui.toggleQueue(false), '#queue .qi .tn'], ['fila da tela cheia', () => V.ui.openNp('queue'), () => V.ui.closeNp(), '#np-panel .qi .tn']]) {
          open();
          await __espera(400);
          const list = [...document.querySelectorAll(sel)];
          const long = list.filter((e) => e.scrollWidth > e.clientWidth + 1);
          if (!list.length || !long.length) out.push(`${name}: não achei um nome que não coubesse (${list.length} linhas)`);
          for (const e of list) {
            const [r, up] = [e, e.parentElement].map((x) => x.getBoundingClientRect());
            if (r.right > up.right + 1 || getComputedStyle(e).textOverflow !== 'ellipsis') out.push(`${name}: “${e.textContent.slice(0, 30)}” é cortado sem “…” (${Math.round(r.right)}, e a linha acaba em ${Math.round(up.right)})`);
          }
          close();
          await __espera(300);
        }
        void V.eqTela.open('t:' + huge);
        await __espera(400);
        // Os valores e as faixas da curva, na janela da música e na tela do equalizador (onde a coluna é ainda mais estreita).
        const columns = (where, sel) => {
          const all = texts(sel);
          if (all.length !== 10) out.push(`${where}: ${all.length} colunas à vista`);
          for (const c of all) if (c.box.bottom - c.box.top > 45) out.push(`${where}: “${c.text}” quebrou de linha`);
          clash(where, all);
        };
        columns('janela do equalizador', '.ez-win .ez-v span');
        V.ui.closeDialogs();
        V.ui.go('inicio');
        V.ui.go('equalizador');
        await __espera(400);
        columns('tela do equalizador', '#ez-now .ez-v span');
        V.fluxo.show(true);
        V.player.sleepIn(12);
        for (const [where, open] of [['Coleção', () => V.fluxo.visual('encarte')], ['Tocando', () => V.fluxo.visual('tocando')], ['“A seguir”', () => V.fluxo.ahead()]]) {
          open();
          await __espera(500);
          clash(`alto do Modo CD, ${where}`, texts('#fx .fx-tabs button, #fx-ahead, #fx-from, #fx-nap > span'));
        }
        V.player.sleepIn(0);
        V.fluxo.rio.rise(false);
        V.fluxo.show(false);
        await __espera(300);
        return [...new Set(out)];
      });
      ok(!bad.length, bad.slice(0, 6).join(' | '));
    });

    await g.step(`${size}: menus e janelas abrem à vista, inteiros na tela, e o foco vai para dentro`, async () => {
      const bad = await g.js(async () => {
        const L = V.lib;
        const pick = (m, re) => [...m.values()].find((x) => re.test(x.title || x.name));
        const track = pick(L.tracks, /^Umapal/);
        const list = pick(L.playlists, /^Umapal/);
        const press = (sel) => {
          const el = document.querySelector(sel);
          if (!el) throw new Error(`não achei ${sel}`);
          el.click();
        };
        const [named] = [...V.eq.data.info].find(([, it]) => !it.own);
        const [own] = [...V.eq.data.info].find(([, it]) => it.own);
        const big = new File([new Uint8Array(9)], 'Uma música.mp3', { type: 'audio/mpeg' });
        Object.defineProperty(big, 'size', { value: 3e9 });
        const open = {
          'menu da música, no canto de baixo': () => V.ui.trackMenu({ x: innerWidth - 5, y: innerHeight - 5 }, track.id),
          'menu da música, no canto de cima': () => V.ui.trackMenu({ x: 2, y: 2 }, track.id),
          'Detalhes do arquivo': () => V.ui.details(track),
          'capa do álbum': () => V.art.pick('a', pick(L.albums, /^Umapal/).id),
          'foto do artista': () => V.art.pick('r', pick(L.artists, /^Umapal/).id),
          'mostrar o código': () => V.devices.invite(),
          'ler o código': () => V.devices.scan(),
          'conectar pelo link': () => V.devices.join('abc'),
          'nova playlist': () => V.montar.open(),
          'montar playlist': () => V.montar.open(list.id, 'list'),
          'excluir playlist': () => V.ui.confirmDlg('Excluir playlist?', `“${list.name}” será excluída.`, 'Excluir', true),
          'renomear playlist': () => V.ui.promptDlg('Renomear playlist', 'Nome da playlist', list.name, 'Salvar'),
          'músicas que sumiram': () => V.ui.askGone({ root: { name: list.name }, gone: 30, total: 66 }),
          'como guardar as músicas': () => V.ui.importFlow([{ path: 'Uma música.mp3', file: big }]),
          'atalhos de teclado': () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true })),
          'equalização da música': () => V.eqTela.open('t:' + track.id),
          'equalização do artista': () => V.eqTela.open('a:' + L.artistsOf(track)[0]),
          'menu de uma curva': () => (V.ui.go('equalizador'), press('#ez-t-curvas'), press('[data-key="curve"]')),
          'menu de uma regra': () => press('[data-key="rule"]'),
          'excluir uma curva usada': () => (press('[data-key="curve"]'), [...document.querySelectorAll('#layer .menu button')].pop().click()),
          'editor de curvas': () => V.eqTela.edit({ name: named }),
          'editor, com os valores de uma música só': () => V.eqTela.edit({ name: own }),
          'nome de uma curva nova': () => (V.eqTela.edit({ name: named }), press('.ez-ed [data-e="as"]')),
          'colar equalizações': () => V.eqTela.paste(),
          'colar equalizações, o que muda': () => (V.eqTela.paste(V.eq.text().replace(/= .*/g, '= 1 1 1 1 1 1 1 1 1 1')), press('.ez-paste [data-e="check"]')),
          'editar o arquivo das curvas': () => (press('#ez-t-arquivo'), press('[data-key="file"]')),
          'cópias das curvas': () => press('[data-key="copies"]'),
          'apagar todas as curvas': () => press('[data-key="wipe"]'),
        };
        const out = [];
        for (const [name, go] of Object.entries(open)) {
          go();
          const el = () => [...document.querySelectorAll('#layer .menu, #layer .dlg')].pop();
          for (let i = 0; i < 40 && !(el() && !el().getAnimations().some((a) => a.playState === 'running')); i++) await __espera(25);
          const box = el();
          if (!box) {
            out.push(`${name}: não abriu`);
            continue;
          }
          const r = box.getBoundingClientRect();
          if (!box.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || r.width < 150 || r.height < 60) out.push(`${name}: abriu, mas não dá para ver (${Math.round(r.width)}×${Math.round(r.height)})`);
          else if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`${name}: passa da tela (${[r.left, r.top, r.right, r.bottom].map(Math.round)})`);
          else for (const x of __passa('#layer')) out.push(`${name}: ${x}`);
          if (!box.contains(document.activeElement)) out.push(`${name}: o foco ficou fora (${document.activeElement.tagName}#${document.activeElement.id})`);
          V.ui.closeMenu();
          V.ui.closeDialogs();
          for (let i = 0; i < 40 && (i < 2 || el()); i++) await __espera(25);
          if (el()) out.push(`${name}: não fechou`), (document.querySelector('#layer').textContent = '');
        }
        return out;
      });
      ok(!bad.length, bad.slice(0, 5).join(' | '));
    });
  }
  await g.close();
}

/* =================== "Tocando agora" no celular: deitado, e com a letra acompanhando =================== */
async function deitado() {
  const g = await t.open('celular deitado', PHONE);
  await g.js(async () => {
    const [a] = V.lib.tracks.keys();
    await V.store.put('lyrics', { id: a, text: Array.from({ length: 40 }, (_, i) => `[00:${String(i).padStart(2, '0')}.00]Linha ${i + 1} da letra`).join('\n') });
    Object.assign(V.lib.tracks.get(a), { lyr: 2 });
    V.player.playContext([...V.lib.tracks.keys()], 0, null);
    V.ui.openNp();
  });
  await g.playing(null);
  for (const [width, height] of [[667, 375], [760, 340], [800, 360], [915, 412]]) {
    await g.step(`${width}×${height}: a capa e todos os botões aparecem inteiros, sem rolar e sem um cobrir o outro`, async () => {
      await g.p.setViewportSize({ width, height });
      await g.p.waitForTimeout(400);
      const r = await g.js(() => {
        const box = (s) => {
          const e = document.querySelector(s).getBoundingClientRect();
          return { s, l: Math.round(e.left), t: Math.round(e.top), r: Math.round(e.right), b: Math.round(e.bottom) };
        };
        return ['.np-top button', '.np-acts', '.np .seg', '.np-art', '.np-head', '.np-prog', '.np-btns', '#np-verso'].map(box);
      });
      for (const a of r) {
        ok(a.r - a.l > 20 && a.b - a.t > 10 && a.l >= 0 && a.t >= 0 && a.r <= width && a.b <= height, 'fora da tela: ' + JSON.stringify(a));
        for (const b of r) ok(a === b || a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t, `um em cima do outro: ${JSON.stringify([a, b])}`);
      }
    });
  }
  for (const [nome, width, height] of [['deitado', 800, 360], ['em pé', 360, 700]]) {
    await g.step(`${nome}: a letra anda dentro do painel, com os botões sempre no lugar`, async () => {
      await g.p.setViewportSize({ width, height });
      await g.js(() => document.querySelector('#tab-lyrics').click());
      await g.until(() => document.querySelectorAll('#np-panel .ln').length === 40, null, 'a letra aparecer');
      await g.p.waitForTimeout(400);
      const place = () => g.js(() => ['.np-head', '.np-prog', '.np-btns'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round).join(); }).join(' / '));
      const was = await place();
      const line = async (s) => {
        await g.js((s) => V.player.seek(s), s);
        await g.until((s) => /Linha (\d+)/.exec((document.querySelector('#np-panel .ln.on') || {}).textContent || '')?.[1] >= s, s, `a letra chegar aos ${s} s`);
        await g.p.waitForTimeout(700);
        return g.js(() => {
          const [a, b] = ['#np-panel', '#np-panel .ln.on'].map((s) => document.querySelector(s).getBoundingClientRect());
          return { at: (b.top - a.top) / a.height, end: a.bottom - b.bottom, scroll: document.querySelector('.np-body').scrollTop };
        });
      };
      for (const s of [8, 14, 30]) {
        const r = await line(s);
        ok(r.at >= 0 && r.at < 0.5 && r.end > 0, `aos ${s} s, a linha está em ${Math.round(r.at * 100)}% do painel`);
        ok(!r.scroll && (await place()) === was, `aos ${s} s, a tela se mexeu: ${was} → ${await place()}`);
      }
    });
  }
  await g.close();
}

/* =================== o entalhe, a barra do alto e a de gestos =================== */
// As áreas seguras de verdade, pelo protocolo do Chrome. O que se toca ou se lê fica fora delas em toda forma de tela; o
// que rola e as caixas dos lados da estante podem passar, cortados pela borda.
async function entalhe() {
  const wide = (width, height) => ({ ...phone(width, height), userAgent: undefined });
  const shapes = [
    ['celular deitado, com o entalhe', phone(800, 360), { top: 0, left: 48, right: 48, bottom: 24 }],
    ['celular em pé', phone(360, 780), { top: 40, left: 0, right: 0, bottom: 24 }],
    ['tablet deitado', wide(1280, 800), { top: 24, left: 0, right: 0, bottom: 24 }],
    ['tablet em pé', wide(800, 1280), { top: 24, left: 0, right: 0, bottom: 24 }],
  ];
  const one = async ([name, opts, ins]) => {
    const g = await t.open(name, opts);
    const cdp = await g.p.context().newCDPSession(g.p);
    const max = Object.fromEntries(Object.entries(ins).map(([side, v]) => [side + 'Max', v]));
    const has = await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { ...ins, ...max } }).then(() => true, () => false);
    if (!has) console.log(`  – ${name}: este Chromium não simula as áreas seguras`);
    else {
      await g.step('nada que se toca ou se lê fica embaixo do entalhe nem das barras do sistema', async () => {
        await g.js(() => V.ui.playCtx('songs'));
        await g.playing();
        const under = () => g.js((ins) => {
          const out = [];
          // Só a parte à vista: a linha de uma lista que rola é cortada pela borda da lista.
          const seen = (e) => {
            let { left, top, right, bottom } = e.getBoundingClientRect();
            for (let up = e.parentElement; up; up = up.parentElement) {
              if (getComputedStyle(up).overflowY === 'visible') continue;
              const r = up.getBoundingClientRect();
              [left, top, right, bottom] = [Math.max(left, r.left), Math.max(top, r.top), Math.min(right, r.right), Math.min(bottom, r.bottom)];
            }
            return { left, top, right, bottom, width: right - left, height: bottom - top };
          };
          for (const e of document.querySelectorAll('button:not(.cd-case), a[href], input, [role=slider], h1, h2, p, .toast')) {
            const r = seen(e);
            const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
            if (r.width < 2 || r.height < 2 || x < 0 || y < 0 || x > innerWidth || y > innerHeight || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
            const hit = document.elementFromPoint(x, y);
            if (!hit || !(e.contains(hit) || e.parentElement === hit)) continue; // embaixo de outra coisa
            const off = { esquerda: ins.left - r.left, direita: r.right - innerWidth + ins.right, alto: ins.top - r.top, baixo: r.bottom - innerHeight + ins.bottom };
            for (const [side, px] of Object.entries(off)) if (px > 1) out.push(`“${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 24)}” passa ${Math.round(px)} px (${side})`);
          }
          return out;
        }, ins);
        const screens = {
          'Início, com um aviso': () => (V.ui.go('inicio'), V.ui.toast('Um aviso', { action: 'Desfazer', run() {} })),
          'Músicas': () => V.ui.go('musicas'),
          'a fila': () => V.ui.toggleQueue(true),
          'Tocando agora': () => (V.ui.toggleQueue(false), V.ui.openNp()),
          'o disco do Modo CD': () => (V.ui.closeNp(), V.fluxo.show(true, { instant: true }), V.fluxo.visual('tocando')),
          'a Coleção': () => V.fluxo.visual('encarte'),
        };
        const bad = [];
        for (const [screen, go] of Object.entries(screens)) {
          await g.js(go);
          await g.p.waitForTimeout(650);
          const found = await under();
          if (found.length) bad.push(`${screen}: ${found.slice(0, 4).join('; ')}`);
        }
        ok(!bad.length, bad.join(' | '));
      });
    }
    await g.close();
  };
  await Promise.all(shapes.slice(0, 2).map(one));
  await Promise.all(shapes.slice(2).map(one));
}

/* =================== o que a tela diz mostrar está mesmo pintado =================== */
// Uma sombra ou uma cor pintada por cima escapa de toda medida: quem responde ao toque continua sendo o botão. Na 2.0.1 a
// sombra do player chegou a esconder os ícones da barra de baixo, e nenhum outro teste viu. Aqui quem responde é a foto da
// tela: no lugar de cada ícone e de cada texto à vista tem de haver mais do que a cor do fundo.
async function pintado() {
  const calm = (o) => ({ ...o, reducedMotion: 'reduce' });
  const shapes = [
    ['pintado, no celular em pé', calm(phone(360, 740))],
    ['pintado, no celular deitado', calm(phone(800, 360))],
    ['pintado, no computador', calm({ viewport: { width: 1250, height: 860 } })],
    ['pintado, no computador, tema claro', calm({ viewport: { width: 1000, height: 700 }, colorScheme: 'light' })],
  ];
  const screens = {
    'Início, com um aviso': () => (V.ui.go('inicio'), V.ui.toast('Um aviso', { action: 'Desfazer', run() {} })),
    'Biblioteca': () => V.ui.go('biblioteca'),
    'Músicas': () => V.ui.go('musicas'),
    'um álbum': () => V.ui.go({ v: 'album', id: [...V.lib.albums.keys()][0] }),
    'Ajustes': () => V.ui.go('ajustes'),
    'uma parte de Ajustes': () => V.ui.openSetting('ui'),
    'a fila': () => V.ui.toggleQueue(true),
    'Tocando agora': () => (V.ui.toggleQueue(false), V.ui.openNp('cover')),
    'o disco do Modo CD': () => (V.ui.closeNp(), V.fluxo.show(true, { instant: true }), V.fluxo.visual('tocando')),
    'a Coleção': () => V.fluxo.visual('encarte'),
  };
  const one = async ([name, opts]) => {
    const g = await t.open(name, opts);
    await g.step('cada ícone e cada texto à vista aparece mesmo na foto da tela', async () => {
      await g.js(() => V.ui.playCtx('songs'));
      await g.playing();
      await g.js(() => V.player.pause());
      const bad = [];
      let seen = 0;
      for (const [screen, go] of Object.entries(screens)) {
        await g.js(go);
        await g.p.waitForTimeout(700);
        const png = (await g.p.screenshot({ scale: 'css' })).toString('base64');
        const r = await g.js(async (png) => {
          const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: 'image/png' }));
          const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d', { willReadFrequently: true });
          c.drawImage(bmp, 0, 0);
          const out = [];
          let n = 0;
          // Só a parte à vista: a linha de uma lista que rola é cortada pela borda da lista.
          const check = (e, box, what) => {
            let { left, top, right, bottom } = box;
            for (let up = e.parentElement; up; up = up.parentElement) {
              const s = getComputedStyle(up);
              if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
              const b = up.getBoundingClientRect();
              [left, top, right, bottom] = [Math.max(left, b.left), Math.max(top, b.top), Math.min(right, b.right), Math.min(bottom, b.bottom)];
            }
            [left, top, right, bottom] = [Math.max(0, left), Math.max(0, top), Math.min(bmp.width, right), Math.min(bmp.height, bottom)].map(Math.round);
            // Inteiro, ou quase: de um texto cortado pela borda pode sobrar só o espaço entre as linhas.
            if (right - left < 6 || bottom - top < 8 || (right - left) * (bottom - top) < 0.8 * box.width * box.height) return;
            const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
            if (!hit || !(e.contains(hit) || hit.contains(e))) return; // embaixo de outra coisa, como uma janela
            n++;
            const d = c.getImageData(left, top, right - left, bottom - top).data;
            let [lo, hi] = [255, 0];
            for (let k = 0; k < d.length; k += 4) {
              const y = 0.3 * d[k] + 0.6 * d[k + 1] + 0.1 * d[k + 2];
              [lo, hi] = [Math.min(lo, y), Math.max(hi, y)];
            }
            if (hi - lo < 24) out.push(`${what} (${left}, ${top})`);
          };
          for (const e of document.querySelectorAll('svg.ic')) {
            if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
            const b = e.closest('button, a, [role=button]');
            check(e, e.getBoundingClientRect(), 'o ícone de “' + (b ? b.getAttribute('aria-label') || b.textContent : e.parentElement.className).trim().slice(0, 24) + '”');
          }
          const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          for (let x; (x = walk.nextNode()); ) {
            const e = x.parentElement;
            if (!x.data.trim() || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
            const range = document.createRange();
            range.selectNodeContents(x);
            check(e, range.getBoundingClientRect(), '“' + x.data.trim().slice(0, 24) + '”');
          }
          return { out, n };
        }, png);
        seen += r.n;
        if (r.out.length) bad.push(`${screen}: ${r.out.slice(0, 5).join(', ')}`);
      }
      ok(seen > 150, `só ${seen} ícones e textos conferidos`);
      ok(!bad.length, bad.join(' | '));
    });
    await g.close();
  };
  // Abertas sem pressa pelo navegador, as capas ficavam pretas por meio segundo. Com as animações ligadas, como no uso.
  const covers = async ([name, opts]) => {
    const g = await t.open(name, opts);
    await g.step('Modo CD: ao abrir a Coleção, a capa da caixa e a do player já entram pintadas', async () => {
      await g.album('Janela Aberta', 0);
      await g.playing('Manhã de Domingo');
      await g.js(() => V.player.pause());
      await g.p.waitForTimeout(800);
      const cdp = await g.p.context().newCDPSession(g.p);
      const frames = [];
      cdp.on('Page.screencastFrame', (f) => {
        frames.push(f.data);
        cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
      });
      await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, maxWidth: 1300, maxHeight: 1300, everyNthFrame: 1 });
      await g.p.waitForTimeout(250); // o primeiro quadro é o da tela de antes
      await g.js(() => (V.fluxo.show(true, { instant: true }), V.fluxo.visual('encarte')));
      await g.p.waitForTimeout(1500);
      await cdp.send('Page.stopScreencast');
      const r = await g.js(async (frames) => {
        const N = 7; // pontos por lado
        const read = (src, w, h, box) => {
          const c = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
          c.drawImage(src, 0, 0, w, h);
          return Array.from({ length: N * N }, (_, i) => c.getImageData((box.x + (((i % N) + 0.5) / N) * box.w) | 0, (box.y + ((((i / N) | 0) + 0.5) / N) * box.h) | 0, 1, 1).data);
        };
        const like = (a, b, far) => a.filter((p, i) => Math.abs(p[0] - b[i][0]) + Math.abs(p[1] - b[i][1]) + Math.abs(p[2] - b[i][2]) < far).length / N / N;
        const pics = [];
        for (const f of frames) pics.push(await createImageBitmap(new Blob([Uint8Array.from(atob(f), (c) => c.charCodeAt(0))], { type: 'image/jpeg' })));
        const whole = (p) => read(p, p.width, p.height, { x: 0, y: 0, w: p.width, h: p.height });
        const before = whole(pics[0]);
        const now = pics.filter((p) => like(whole(p), before, 24) < 0.8);
        const out = { n: now.length };
        // No player, o disco: os cantos do quadrado e o furo não são dele.
        for (const [what, sel, part] of [['a caixa', '.cd-case[data-offset="0"] .cd-plastic img', 0.6], ['o player', '#fx-deck .cd-ink canvas', 0.4]]) {
          const img = document.querySelector(sel);
          const b = img.getBoundingClientRect();
          const want = read(img, 210, 210, { x: 0, y: 0, w: 210, h: 210 });
          const k = pics[0].width / innerWidth;
          const got = now.map((p) => like(read(p, p.width, p.height, { x: b.x * k, y: b.y * k, w: b.width * k, h: b.height * k }), want, 150) > part);
          out[what] = { bare: got.filter((v) => !v).length, end: got.at(-1) };
        }
        return out;
      }, frames);
      for (const what of ['a caixa', 'o player']) {
        ok(r[what].end, `${what}: a capa não chegou a aparecer (${r.n} quadros)`);
        ok(r[what].bare < 4, `${what}: ${r[what].bare} de ${r.n} quadros sem a capa`);
      }
    });
    await g.close();
  };
  await Promise.all(shapes.slice(0, 2).map(one));
  await Promise.all(shapes.slice(2).map(one));
  await covers(['capas do Modo CD, no celular em pé', phone(360, 740)]);
  await covers(['capas do Modo CD, no celular deitado', phone(800, 360)]);
}

/* =================== alto contraste do Windows: o que só existe como fundo some =================== */
async function contraste() {
  const g = await t.open('alto contraste', { viewport: { width: 1200, height: 800 }, forcedColors: 'active' });
  // As cores num retrato do elemento, sem as de transição (menos de 40 pontos).
  const colors = async (sel, i = 0) => {
    const png = (await g.p.locator(sel).nth(i).screenshot()).toString('base64');
    return g.js(async (png) => {
      const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))], { type: 'image/png' }));
      const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
      c.drawImage(bmp, 0, 0);
      const d = c.getImageData(0, 0, bmp.width, bmp.height).data;
      const n = {};
      for (let k = 0; k < d.length; k += 4) n[`${d[k]},${d[k + 1]},${d[k + 2]}`] = (n[`${d[k]},${d[k + 1]},${d[k + 2]}`] || 0) + 1;
      return Object.keys(n).filter((k) => n[k] >= 40);
    }, png);
  };
  const seen = async (what, sel, want, i = 0) => {
    const got = await colors(sel, i);
    ok(got.length >= want, `${what}: só ${got.length} cor(es), e deviam ser pelo menos ${want} (${got.join(' e ')})`);
  };
  // O escolhido tem uma cor que os outros não têm.
  const stands = async (what, sel, i, other, j) => {
    const [a, b] = [await colors(sel, i), await colors(other, j)];
    ok(a.some((c) => !b.includes(c)), `${what}: igual ao resto (${a.join(' e ')})`);
  };
  await g.js(() => {
    V.ui.playCtx('songs');
    return V.eq.commit(V.curvas.lines('curva rock = 5 3 1 0 -1 0 1 3 4 5\nAna Lume | * | rock'), 'colar');
  });
  await g.playing();
  await g.js(() => V.player.pause());
  await g.js(() => V.player.seek(V.player.duration() / 2));
  await g.p.waitForTimeout(300);

  await g.step('a barra de tempo, o volume e os controles do equalizador aparecem, com a parte cheia de outra cor', async () => {
    await g.js(() => (V.player.setVolume(0.5), document.activeElement.blur()));
    await seen('barra de tempo', '#seek', 3); // o fundo, a parte que tocou e a que falta
    await seen('volume', '#vol', 3);
    await g.js(() => V.ui.go('equalizador'));
    await g.p.waitForSelector('#ez-pct');
    await seen('intensidade', '#ez-pct', 3);
    await g.js(() => void V.eqTela.edit({ name: 'rock' }));
    await g.p.waitForSelector('.dlg.ez-ed');
    await g.p.waitForTimeout(300);
    await seen('uma faixa do editor', '.ez-ed .ez-b[data-b="9"] input', 3);
    await g.js(() => V.ui.closeDialogs());
  });
  await g.step('os botões de ligar aparecem, e ligado é diferente de desligado', async () => {
    await g.js(() => V.ui.go('ajustes'));
    await g.p.click('.set-list [data-id=ui]');
    await g.p.waitForSelector('#view .sw');
    const [on, off] = await g.js(() => ['true', 'false'].map((v) => [...document.querySelectorAll('#view .sw')].findIndex((s) => s.getAttribute('aria-checked') === v)));
    ok(on >= 0 && off >= 0, `devia haver um ligado e um desligado: ${on} e ${off}`);
    await seen('ligado', '#view .sw', 2, on);
    await seen('desligado', '#view .sw', 2, off);
    await stands('ligado', '#view .sw', on, '#view .sw', off);
  });
  await g.step('dá para ver a aba escolhida, a tela em que se está, a música que toca e as escolhidas', async () => {
    await g.js(() => V.ui.go('musicas'));
    await g.p.waitForSelector('#view .tr.on');
    const [on, off] = await g.js(() => ['true', 'false'].map((v) => [...document.querySelectorAll('#view .chip')].findIndex((c) => c.getAttribute('aria-pressed') === v)));
    ok(on >= 0 && off >= 0, 'faltou a ordem escolhida na tela de Músicas');
    await stands('a ordem escolhida', '#view .chip', on, '#view .chip', off);
    await stands('na barra lateral, a tela em que se está', '.side [data-nav="musicas"]', 0, '.side [data-nav="albuns"]', 0);
    await stands('a música que toca', '#view .tr.on .tn', 0, '#view .tr:not(.on) .tn', 0);
    await g.p.locator('#view .tr:not(.on) .tn').nth(1).click({ position: { x: 5, y: 5 } }); // no nome, que não é link
    await g.p.mouse.move(5, 5);
    await g.p.waitForTimeout(150);
    await stands('uma música selecionada', '#view .tr.sel', 0, '#view .tr:not(.sel):not(.on)', 0);
    await g.js(() => V.ui.selClear());
    await g.js(() => V.ui.go('equalizador'));
    await g.p.waitForSelector('#ez [role="tab"]');
    await stands('a aba escolhida do equalizador', '#ez [role="tab"][aria-selected="true"]', 0, '#ez [role="tab"][aria-selected="false"]', 0);
  });
  await g.close();
}

// O arquivo demora a abrir (disco lento, pasta na rede): até lá, a música de antes ainda está no <audio>. O que a pessoa faz
// nesse intervalo tem de valer.
async function abrir() {
  const g = await t.open('música que demora a abrir', PC);
  const { p, js, until, step } = g;
  await step('o silêncio que prepara o áudio no primeiro toque não conta como música carregada nem tocando', async () => {
    const state = await js(() => {
      V.player.unlock();
      return [V.player.current, V.player.isLoaded(), V.player.isPlaying(), V.player.isOn()];
    });
    eq(state, [null, false, false, false], 'sem faixa');
  });
  // Quatro músicas já prontas: só a espera pedida em slow() conta, e não o tempo de compor as de exemplo.
  await js(async () => {
    const L = V.lib;
    window.__ids = [...L.tracks.keys()].slice(0, 4);
    const get = L.getFile;
    const files = new Map();
    for (const id of window.__ids) files.set(id, await get(L.tracks.get(id)));
    window.__ms = window.__asked = 0;
    L.getFile = async (t) => (window.__asked++, window.__ms && (await new Promise((r) => setTimeout(r, window.__ms))), files.get(t.id));
    window.__errors = [];
    V.on('play-error', (e) => window.__errors.push(e.code));
  });
  const slow = (ms) => js((ms) => ((window.__ms = ms), (window.__asked = 0), (window.__errors.length = 0)), ms);
  const now = () => js(() => ({ n: window.__ids.indexOf(V.player.current), at: V.player.time(), playing: V.player.isPlaying(), asked: window.__asked, errors: window.__errors.length, button: document.querySelector('#b-play').getAttribute('aria-label') }));
  // Toca a música k das quatro, já no segundo at.
  const from = async (k, at) => {
    await slow(0);
    await js((k) => V.player.playContext(window.__ids, k, null), k);
    await until((k) => V.player.current === window.__ids[k] && V.player.isPlaying() && !V.player.loading, k, 'a música começar');
    await js((at) => V.player.seek(at), at);
    await until((at) => V.player.time() > at + 0.05, at, 'a música seguir dali');
  };
  const press = (id) => p.locator(id).click();

  await step('“próxima” e “anterior” em seguida voltam à música de antes, do começo, e ela não recomeça sozinha depois', async () => {
    await from(0, 8);
    await slow(900);
    await press('#bar [data-act="next"]');
    await press('#bar [data-act="prev"]');
    await p.waitForTimeout(200);
    const a = await now();
    ok(a.n === 0 && a.playing && a.at < 1.2, 'a de antes devia estar tocando do começo: ' + JSON.stringify(a));
    await p.waitForTimeout(1300);
    const b = await now();
    ok(b.n === 0 && b.at - a.at > 1, 'a música recomeçou sozinha: ' + JSON.stringify([a, b]));
  });

  await step('o ponto escolhido na barra enquanto a música abre é onde ela começa', async () => {
    await from(0, 2);
    await slow(700);
    await press('#bar [data-act="next"]');
    const r = await p.locator('#seek').boundingBox();
    await p.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
    const part = () => js(() => V.player.time() / V.player.duration());
    ok(Math.abs((await part()) - 0.5) < 0.03, 'a barra não ficou onde a pessoa tocou');
    await until(() => V.player.isPlaying(), null, 'a próxima abrir');
    await p.waitForTimeout(250);
    ok((await now()).n === 1 && Math.abs((await part()) - 0.5) < 0.05, `a música começou em ${Math.round((await part()) * 100)}% dela`);
  });

  await step('a música de antes acaba, ou falha, com a escolhida ainda abrindo: a escolhida não é pulada', async () => {
    const len = await js(() => V.lib.tracks.get(window.__ids[0]).duration);
    await from(0, len - 0.9);
    await slow(1500);
    await js(() => V.player.playContext(window.__ids, 2, null));
    await until(() => V.player.isPlaying(), null, 'a escolhida abrir');
    let s = await now();
    ok(s.n === 2 && s.asked === 1, 'a de antes acabou e levou a escolhida junto: ' + JSON.stringify(s));
    await slow(500);
    await js(() => V.player.playContext(window.__ids, 1, null));
    await js(() => {
      const a = V.player.audio;
      Object.defineProperty(a, 'error', { configurable: true, get: () => ({ code: 2 }) });
      a.dispatchEvent(new Event('error'));
      delete a.error;
    });
    await until(() => V.player.isPlaying(), null, 'a escolhida abrir');
    s = await now();
    ok(s.n === 1 && !s.errors, 'o erro da música de antes valeu para a escolhida: ' + JSON.stringify(s));
  });

  await step('pausar com a música ainda abrindo a deixa pronta e parada; tocar de novo não recomeça a espera', async () => {
    await from(0, 2);
    await slow(700);
    await press('#bar [data-act="next"]');
    await press('#b-play');
    let s = await now();
    ok(s.button === 'Tocar', 'pausada, o botão devia oferecer tocar: ' + JSON.stringify(s));
    await until(() => V.player.isLoaded() && !V.player.loading, null, 'a música ficar pronta');
    await p.waitForTimeout(150);
    s = await now();
    ok(s.n === 1 && !s.playing && s.at === 0, 'pausada, ela não devia começar: ' + JSON.stringify(s));
    await press('#b-play');
    await until(() => V.player.isPlaying(), null, 'a música tocar', 1000);
    await press('#bar [data-act="next"]');
    await press('#b-play');
    await press('#b-play');
    await until(() => V.player.isPlaying(), null, 'a música tocar');
    s = await now();
    ok(s.n === 2 && s.asked === 2, 'uma espera por música devia bastar: ' + JSON.stringify(s));
  });

  await step('entre uma música e outra, o botão de tocar não pisca', async () => {
    await from(0, 2);
    await slow(300);
    await js(() => {
      window.__labels = [];
      const b = document.querySelector('#b-play');
      new MutationObserver(() => window.__labels.push(b.getAttribute('aria-label'))).observe(b, { attributes: true, attributeFilter: ['aria-label'] });
    });
    await js(() => V.player.next());
    await until(() => V.player.isPlaying() && V.player.time() > 0.2, null, 'a próxima tocar');
    const seen = [...new Set(await js(() => window.__labels))];
    eq(seen, ['Pausar'], 'o que o botão mostrou');
  });

  await step('tocar de novo a mesma música é na hora; se o arquivo dela mudou no disco, ele é buscado outra vez', async () => {
    await from(3, 6);
    await slow(400);
    await js(() => V.player.playContext(window.__ids, 3, null));
    await p.waitForTimeout(150);
    let s = await now();
    ok(s.n === 3 && s.playing && s.at < 1 && !s.asked, 'devia recomeçar na hora: ' + JSON.stringify(s));
    await js(() => {
      const a = V.player.audio;
      Object.defineProperty(a, 'error', { configurable: true, get: () => ({ code: 2 }) });
      a.dispatchEvent(new Event('error'));
      delete a.error;
    });
    await until(() => window.__asked === 1 && V.player.isPlaying(), null, 'o arquivo ser buscado de novo');
    s = await now();
    ok(s.n === 3 && !s.errors, 'a música devia continuar a mesma, sem aviso de erro: ' + JSON.stringify(s));
  });
  await g.close();
}

/* =================== o tablet =================== */
// O Chrome de um tablet Android grande abre os sites no modo computador e se apresenta como um Linux: aqui também.
async function tablet() {
  const userAgent = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
  const g = await t.open('tablet', { ...phone(800, 1280), userAgent });
  const size = async (width, height) => (await g.p.setViewportSize({ width, height }), await g.p.waitForTimeout(250));

  await g.step('o Chrome do tablet diz que é um Linux, e a Trilha sabe que é um tablet Android', async () => {
    await g.until(() => V.sync.me, null, 'o aparelho ter um nome');
    const r = await g.js(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      const out = { nome: V.sync.me.name, texto: V.u.kind(), rede: V.rede.android, emenda: V.emenda.needed() };
      delete document.hidden;
      return out;
    });
    // emenda: a música seguinte entra com a tela apagada (emenda.js). rede: a permissão que o Android 17 exige (rede.js).
    eq(r, { nome: 'Tablet Android', texto: 'tablet', rede: true, emenda: true }, 'o tablet');
  });

  await g.step('um tablet que já se chamava “Computador Linux” ganha o nome certo, com o mesmo id', async () => {
    const id = await g.js(async () => (await V.store.setKv('sync:me', { ...V.sync.me, name: 'Computador Linux' }), V.sync.me.id));
    await reload(g);
    await g.until(() => V.sync.me, null, 'o aparelho ter um nome');
    eq(await g.js(async () => [V.sync.me.name, V.sync.me.id, (await V.store.kv('sync:me')).name]), ['Tablet Android', id, 'Tablet Android'], 'o nome');
  });

  await g.step('o Voltar do tablet fecha o que está aberto e depois volta uma tela, em vez de sair da Trilha', async () => {
    await g.album('Janela Aberta', 0);
    await g.playing('Manhã de Domingo');
    await g.js(() => (V.player.pause(), V.ui.go('ajustes'), V.ui.openNp('cover')));
    await g.until(() => !document.querySelector('#np').hidden && document.querySelector('.set-list'), null, '“Tocando agora” por cima de Ajustes');
    await g.back();
    await g.until(() => document.querySelector('#np').hidden, null, 'o Voltar fechar “Tocando agora”');
    ok(await g.js(() => !!document.querySelector('.set-list')), 'o primeiro Voltar devia fechar só “Tocando agora”');
    await g.back();
    await g.until(() => !document.querySelector('.set-list'), null, 'o segundo Voltar trazer a tela anterior');
    await g.js(() => V.ui.go('ajustes'));
    await g.p.click('.set-list [data-id=sync]');
  });

  await g.step('Seus aparelhos fala do tablet, e dá ao botão do computador o nome que ele tem lá', async () => {
    const said = await g.js(() => document.querySelector('#sync-set').innerText);
    ok(/Tenha neste tablet as mesmas músicas do seu computador/.test(said) && /toque em “Conectar outro aparelho”/.test(said) && !/celular/i.test(said), said.slice(0, 400));
  });

  await g.step('o nome da música cabe no player, com os botões no lugar deles, em toda largura de tablet', async () => {
    for (const [w, h] of [[760, 1100], [800, 1280], [960, 600], [1024, 768], [1100, 700], [1180, 820]]) {
      await size(w, h);
      const r = await g.js(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        const name = document.querySelector('.bar-title');
        const [now, left, right, side] = [box('.bar-now'), box('#b-shuffle'), box('#b-repeat'), box('.bar-side')];
        return { falta: name.scrollWidth - name.clientWidth, antes: Math.round(left.left - now.right), depois: Math.round(side.left - right.right), borda: Math.round(innerWidth - side.right) };
      });
      ok(r.falta <= 0 && r.antes >= 0 && r.depois >= 0 && r.borda >= 0, `${w}×${h}: ${JSON.stringify(r)}`);
    }
  });

  await g.step('com o tablet deitado, Equalizador e Ajustes ficam à vista, e o resto da barra rola por baixo', async () => {
    for (const [w, h] of [[960, 552], [1024, 560], [1280, 600]]) {
      await size(w, h);
      const r = await g.js(() => {
        const side = document.querySelector('.side');
        side.scrollTop = 0;
        const foot = side.querySelector('.foot');
        const hit = (a) => {
          const r = a.getBoundingClientRect();
          return a.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
        };
        const kept = [...foot.querySelectorAll('a')].map(hit);
        // Pelo teclado (ou por um leitor de tela), quem estava embaixo deles sobe para a parte à vista.
        const lost = [...side.querySelectorAll('.nav:not(.foot) a')].filter((a) => a.offsetParent && (a.focus(), !hit(a))).map((a) => a.title);
        document.activeElement.blur();
        return { kept, lost };
      });
      eq(r, { kept: [true, true], lost: [] }, `${w}×${h}`);
    }
  });

  await g.step('com o tablet em pé, o encarte é uma folha só, que ocupa a tela; deitado, são duas', async () => {
    const id = await g.js(() => V.lib.albumOf.get(V.player.current));
    for (const [w, h, folhas] of [[800, 1280, 1], [834, 1112, 1], [1024, 1366, 1], [1280, 800, 2], [1112, 834, 2]]) {
      await size(w, h);
      await g.js((id) => (V.fluxo.show(true, { instant: true }), V.fluxo.encarte.pick('album:' + id)), id);
      await g.until(() => document.querySelector('.cd-spread'), null, 'o encarte');
      await g.p.waitForTimeout(500);
      const r = await g.js(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        const [leaf, body] = [box('.cd-leaf'), box('#cd-body')];
        return { folhas: box('.cd-left').width > 0 ? 2 : 1, selo: box('.cd-stamp').width > 0, largura: +(leaf.width / innerWidth).toFixed(2), altura: +(leaf.height / body.height).toFixed(2) };
      });
      ok(r.folhas === folhas && r.selo === (folhas === 1) && r.altura > (folhas === 1 ? .84 : .7) && r.largura > (folhas === 1 ? .7 : .4), `${w}×${h}: ${JSON.stringify(r)}`);
      await g.js(() => V.fluxo.show(false, { instant: true }));
    }
  });
  await g.close();
}

console.log('Situações ruins e cantos da interface');
const phone = (width, height) => ({ ...t.devices[PHONE], viewport: { width, height }, deviceScaleFactor: 1 });
const only = process.argv.slice(2);
const run = (groups) => Promise.all(Object.entries(groups).filter(([name]) => !only.length || only.includes(name)).map(([, fn]) => fn()));
await run({ computador, pasta, android, iphone, volume, disco });
await run({ dedo, abertura, deitado, contraste });
await run({ avisos, entalhe, pintado });
await run({ abrir, tablet });
await run({ telas: () => Promise.all([telas('telas do computador', PC, [[1440, 900], [860, 600]]), telas('telas do celular', phone(360, 700), [[360, 700], [320, 568], [280, 600], [760, 340]])]) });
await t.done();
