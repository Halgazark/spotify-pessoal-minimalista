// Criar e montar playlists, num Chromium de verdade: no computador (mouse e teclado) e num Android
// emulado (toques de verdade e o botão Voltar), ao mesmo tempo.
//
// Uso: node tests/playlists.mjs      (CAPTURAS=pasta guarda fotos; precisa do Playwright, como o e2e.mjs)
//
// Confere a tela de montar (js/montar.js): sugestões, busca, álbum inteiro, ouvir um trecho, mudar a ordem,
// desfazer, fechar sem escolher nada; a seleção de várias músicas, arrastar para a barra lateral, o menu
// com ✓, a fila salva como playlist e as sugestões na tela da playlist (js/ui.js, js/views.js).

import { start, ok, PC, PHONE, COMPOSE } from './navegador.mjs';

const t = await start();
const names = (g, id) => g.js((id) => V.lib.playlists.get(id).ids.map((x) => V.lib.tracks.get(x).title), id);
const make = (g, name, from, to) => g.js(([name, a, b]) => V.lib.createPlaylist(name, [...V.lib.tracks.keys()].slice(a, b)).id, [name, from, to]);
const count = (g) => g.js(() => V.lib.playlists.size);
// Quatro + seguidos na tela da playlist, como quem está montando: cada aviso toma o lugar do anterior (sem
// isso eles se empilhavam e cobriam o próximo botão), e "Desfazer" vale para a última música.
async function notices(g) {
  const id = await make(g, 'Rápido', 0, 3);
  await g.js((id) => V.ui.go({ v: 'playlist', id }), id);
  await g.p.waitForSelector('.mt-sug [data-mt="add"]');
  const low = () => g.js(() => document.querySelector('#main').scrollTo(0, 1e5));
  await low();
  for (let i = 0; i < 4; i++) {
    const add = g.p.locator('.mt-sug [data-mt="add"]').first();
    await (g.touches ? add.tap({ timeout: 3000 }) : add.click({ timeout: 3000 }));
    await g.until((n) => V.lib.playlists.get(V.ui.route.id).ids.length === n, 4 + i, 'a sugestão entrar');
    await g.p.waitForTimeout(350);
    await low();
  }
  const s = await g.js(() => ({
    avisos: document.querySelectorAll('#toasts .toast:not(.out)').length,
    cobertos: [...document.querySelectorAll('.mt-sug [data-mt="add"]')].filter((b) => { const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && e.closest('.toast'); }).length,
  }));
  ok(s.avisos === 1 && s.cobertos === 0, 'avisos na tela: ' + JSON.stringify(s));
  await g.p.locator('#toasts .toast button').last().click();
  await g.until(() => V.lib.playlists.get(V.ui.route.id).ids.length === 6, null, '“Desfazer” tirar só a última');
}

async function computador() {
  const g = await t.open('computador', PC);
  const { p, js, until, step } = g;
  const row = (i) => p.locator('#tracklist .tr, .tl .tr').nth(i);
  const at = { position: { x: 300, y: 12 } }; // fora de links e botões
  const builder = () => p.waitForSelector('.dlg.montar');
  const gone = () => until(() => !document.querySelector('.montar'), null, 'a tela de montar fechar');

  await step('fechar a tela de montar sem escolher nada não deixa playlist vazia', async () => {
    await p.click('.side [data-act="new-playlist"]');
    await builder();
    ok(await js(() => document.activeElement.id === 'mt-name' && document.activeElement.value === 'Minha playlist nº 1'), 'o nome devia vir pronto e com o foco: ' + (await p.inputValue('#mt-name')));
    ok((await p.textContent('[data-mt="done"]')) === 'Criar', 'sem nada escolhido, o botão devia dizer Criar');
    await p.keyboard.press('Escape');
    await gone();
    ok((await count(g)) === 0, 'ficou uma playlist vazia');
  });

  await step('monta uma playlist: nome, sugestões, busca com Enter e um álbum inteiro', async () => {
    await p.keyboard.press('n');
    await builder();
    await p.fill('#mt-name', 'Para o domingo');
    await until(() => document.querySelectorAll('#mt-a .mt-r').length > 5, null, 'as sugestões aparecerem');
    await p.locator('#mt-a .mt-r').nth(0).locator('[data-mt="add"]').click();
    await p.locator('#mt-a .mt-r').nth(1).click({ position: { x: 200, y: 20 } });
    await until(() => document.querySelectorAll('#mt-b .mt-r').length === 2, null, 'as duas entrarem na lista ao lado');
    ok((await p.textContent('#mt-sum')).startsWith('2 músicas'), 'resumo: ' + (await p.textContent('#mt-sum')));
    ok((await p.textContent('[data-mt="done"]')) === 'Pronto', 'com músicas, o botão devia dizer Pronto');
    // a busca: Enter põe a primeira música achada (uma que ainda não veio nas sugestões, que são sorteadas)
    const song = await js(() => ['Bicicleta', 'Satélite', 'Fogueira'].find((n) => ![...document.querySelectorAll('#mt-b b')].some((x) => x.textContent === n)));
    await p.fill('#mt-q', song.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
    await until((n) => document.querySelector('#mt-a .mt-r[data-id] b')?.textContent === n, song, 'a busca achar ' + song);
    await p.keyboard.press('Enter');
    await until((n) => [...document.querySelectorAll('#mt-b b')].some((x) => x.textContent === n), song, 'Enter pôr ' + song);
    // Esc limpa a busca antes de fechar
    await p.keyboard.press('Escape');
    ok((await p.inputValue('#mt-q')) === '' && (await p.locator('.montar').count()), 'Esc devia só limpar a busca');
    // um álbum (nenhuma música dele está na playlist ainda): abre, e "Adicionar todas"
    const alb = await js(() => { const own = new Set([...V.lib.playlists.values()][0].ids); const a = [...V.lib.albums.values()].find((a) => !a.tracks.some((id) => own.has(id))); return { title: a.title, songs: a.tracks.map((id) => V.lib.tracks.get(id).title) }; });
    await p.click('[data-mt="src"][data-src="albums"]');
    await p.locator('#mt-a .mt-r', { hasText: alb.title }).click({ position: { x: 200, y: 20 } });
    await p.locator('.mt-into [data-mt="all"]').click();
    await until(() => document.querySelector('.mt-into [data-mt="all"]').textContent === 'Tirar todas', null, 'o álbum inteiro entrar');
    await g.shot('montar computador');
    // A busca espera a digitação parar: quem abre um álbum antes disso não pode ser tirado dele.
    await js(() => { const q = document.querySelector('#mt-q'); q.value = 'maré'; q.dispatchEvent(new Event('input')); });
    await until(() => [...document.querySelectorAll('#mt-a .grp[data-grp^="album"] b')].some((x) => x.textContent === 'Maré Mansa'), null, 'a busca achar o álbum');
    await js(() => { const q = document.querySelector('#mt-q'); q.value = 'maré mansa'; q.dispatchEvent(new Event('input')); document.querySelector('#mt-a .grp[data-grp^="album"] .mt-tx').click(); q.dispatchEvent(new Event('input')); });
    await p.waitForTimeout(300);
    ok((await p.textContent('.mt-into b')) === 'Maré Mansa' && (await p.locator('.mt-into').isVisible()), 'o álbum aberto logo depois de digitar fechou sozinho');
    await p.click('[data-mt="done"]');
    await gone();
    await p.waitForSelector('.hero h1:text-is("Para o domingo")');
    const id = await js(() => V.ui.route.id);
    const n = await names(g, id);
    ok(n.includes(song) && alb.songs.every((x) => n.includes(x)), 'ficou com: ' + n.join(', '));
    ok(new Set(n).size === n.length, 'uma música repetida: ' + n.join(', '));
  });

  await step('na tela de montar: muda a ordem arrastando e por Alt + ↓, tira com Delete e desfaz tudo', async () => {
    const id = await make(g, 'Ordem', 0, 6);
    const was = await names(g, id);
    await js((id) => void V.montar.open(id, 'list'), id);
    await builder();
    await p.waitForTimeout(250);
    const a = await p.locator('#mt-b .mt-grip').nth(0).boundingBox();
    await p.mouse.move(a.x + 10, a.y + 22);
    await p.mouse.down();
    await p.mouse.move(a.x + 10, a.y + 22 + 60 * 3, { steps: 10 });
    await p.mouse.up();
    await until(([id, t]) => V.lib.tracks.get(V.lib.playlists.get(id).ids[3]).title === t, [id, was[0]], 'a primeira ir para a quarta posição');
    await p.locator('#mt-b .mt-r').first().focus();
    await p.keyboard.press('Alt+ArrowDown');
    await until(([id, t]) => V.lib.tracks.get(V.lib.playlists.get(id).ids[1]).title === t, [id, was[1]], 'Alt + ↓ descer uma posição');
    ok(await js(() => document.activeElement.dataset.k === '1'), 'o foco devia acompanhar a música');
    await p.keyboard.press('Delete');
    await until((id) => V.lib.playlists.get(id).ids.length === 5, id, 'Delete tirar a música');
    for (let i = 0; i < 3; i++) await p.click('.mt-h [data-mt="undo"]');
    ok((await names(g, id)).join() === was.join(), 'desfazer três vezes devia voltar ao começo: ' + (await names(g, id)).join());
    ok(await p.locator('.mt-h [data-mt="undo"]').isHidden(), 'sem mais nada a desfazer, o botão devia sumir');
    await p.click('[data-mt="close"]');
    await gone();
  });

  await step('com a tela de montar aberta, o “Desfazer” de um aviso que esvazia a lista deixa o foco nela', async () => {
    const id = await make(g, 'Só uma', 0, 0);
    await js((id) => V.ui.go({ v: 'playlist', id }), id);
    await p.locator('.mt-sug [data-mt="add"]').first().click();
    await g.toast('Desfazer');
    await js((id) => void V.montar.open(id, 'list'), id);
    await builder();
    await p.locator('#mt-b .mt-r').first().focus();
    await p.locator('#toasts button', { hasText: 'Desfazer' }).click();
    await until((id) => !V.lib.playlists.get(id).ids.length && !document.querySelector('#mt-b .mt-r'), id, 'o aviso tirar a única música');
    ok(await js(() => document.activeElement.dataset.mt === 'done'), 'o foco caiu em ' + (await js(() => document.activeElement.outerHTML.slice(0, 80))));
    await p.keyboard.press('Escape');
    await gone();
  });

  await step('com a tela de montar aberta, o que sai da biblioteca não deixa uma linha vazia', async () => {
    const rows = () => js(() => [...document.querySelectorAll('#mt-a .mt-r')].map((r) => r.dataset.id || r.dataset.grp || ''));
    const leave = (ids) => js((ids) => (ids.forEach((id) => V.lib.tracks.delete(id)), V.lib.rebuild(), V.emit('library')), ids); // apagada, ou agora escondida (repetidas.js)
    await js(() => ((window.__todas = [...V.lib.tracks]), void V.montar.open()));
    await builder();
    const [, second] = await rows();
    await leave([second]);
    ok(!(await rows()).some((id) => !id || id === second), 'ficou uma linha vazia nas sugestões');
    await p.locator('.mt-chips [data-src="albums"]').click();
    await p.locator('#mt-a .mt-r.grp').first().click();
    const album = await rows();
    await leave([album[0]]);
    ok((await rows()).join() === album.slice(1).join(), 'o álbum aberto não acompanhou: ' + (await rows()).join());
    await leave(album);
    ok((await js(() => document.querySelector('.mt-into').hidden)) && !(await rows()).includes(''), 'o álbum saiu da biblioteca e continuou aberto');
    await js(() => {
      V.lib.tracks.clear();
      for (const [id, t] of window.__todas) V.lib.tracks.set(id, t);
      V.lib.rebuild();
      V.emit('library');
    });
    await p.keyboard.press('Escape');
    await gone();
  });

  await step('na tela de montar, nenhum botão deixa o foco cair fora dela, e rolar a lista não o tira da linha', async () => {
    await p.setViewportSize({ width: 1360, height: 560 }); // baixa: a primeira linha sai de vista ao rolar
    await js(() => void V.montar.open());
    await builder();
    const inside = async (what) => {
      await p.waitForTimeout(120);
      const [own, who] = await js(() => { const a = document.activeElement; return [document.querySelector('.montar').contains(a), `${a.tagName} ${a.dataset.mt || ''}`]; });
      ok(own, `${what}: o foco caiu em ${who}`);
      return who;
    };
    await p.click('[data-mt="src"][data-src="new"]');
    await p.locator('#mt-a [data-mt="add"]').first().click();
    const k = await js(() => document.activeElement.closest('.mt-r').dataset.k);
    await p.locator('#mt-a').hover();
    await p.mouse.wheel(0, 2000);
    await until(() => !document.querySelector('#mt-a .mt-r[data-k="1"]'), null, 'as primeiras linhas saírem de vista');
    ok((await inside('rolar a lista')) === 'BUTTON add' && (await js(() => document.activeElement.closest('.mt-r').dataset.k)) === k, 'rolar devia deixar o foco na mesma linha');
    await p.keyboard.press('ArrowDown');
    ok(await js((k) => { const r = document.activeElement.getBoundingClientRect(); const s = document.querySelector('#mt-a').getBoundingClientRect(); return document.activeElement.dataset.k === String(+k + 1) && r.top >= s.top - 1 && r.bottom <= s.bottom + 1; }, k), '↓ devia seguir da linha de antes, e trazê-la para a vista');
    await p.click('.mt-h [data-mt="undo"]');
    ok((await inside('desfazer o último')) === 'BUTTON done', 'sem mais nada a desfazer, o foco devia ir para Pronto');
    await p.click('[data-mt="src"][data-src="albums"]');
    await p.locator('#mt-a .mt-r').first().click({ position: { x: 200, y: 20 } });
    for (const want of ['Tirar todas', 'Adicionar todas']) {
      await p.locator('.mt-into [data-mt="all"]').click();
      await until((x) => document.querySelector('.mt-into [data-mt="all"]').textContent === x, want, want);
      ok((await inside(want)) === 'BUTTON all', 'o foco devia ficar no mesmo botão');
    }
    await p.click('[data-mt="close"]');
    await gone();
    await p.setViewportSize(PC.viewport);
  });

  await step('ouvir um trecho pausa a música e devolve ao fechar; não conta como escuta', async () => {
    await js(() => V.ui.playCtx('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Janela Aberta').id));
    await g.playing();
    const log = await js(() => V.lib.history.length);
    await p.keyboard.press('n');
    await builder();
    await p.click('[data-mt="src"][data-src="new"]');
    await p.locator('#mt-a .mt-r').nth(4).locator('.mt-art').click();
    await until(() => V.montar.hear.live && V.montar.hear.audio.currentTime > 0 && !V.montar.hear.audio.paused, null, 'o trecho tocar', COMPOSE);
    ok(await js(() => !V.player.isPlaying()), 'a música de antes devia pausar');
    ok(await js(() => V.montar.hear.audio.currentTime > V.montar.hear.audio.duration * 0.25), 'o trecho devia começar mais para o meio');
    await p.keyboard.press('Escape');
    await gone();
    await until(() => !V.montar.hear.id && V.player.isPlaying(), null, 'a música de antes voltar');
    ok((await js(() => V.lib.history.length)) === log, 'o trecho não devia contar como escuta');
    await js(() => V.player.pause());
  });

  await step('seleciona várias (Shift, Ctrl, Ctrl + A, Esc) e a barra diz quantas', async () => {
    await p.click('.side [data-nav="musicas"]');
    await p.waitForSelector('.tl .tr');
    const n = async () => parseInt(await p.textContent('#sel-n'), 10);
    await row(1).click(at);
    ok(await p.locator('#selbar').isHidden(), 'com uma só, a barra não devia aparecer');
    await row(4).click({ ...at, modifiers: ['Shift'] });
    ok((await n()) === 4, 'Shift + clique: ' + (await n()));
    await row(6).click({ ...at, modifiers: ['Control'] });
    ok((await n()) === 5, 'Ctrl + clique: ' + (await n()));
    await p.keyboard.press('Control+a');
    ok((await n()) === 15, 'Ctrl + A: ' + (await n()));
    await p.keyboard.press('Escape');
    ok(await p.locator('#selbar').isHidden(), 'Esc devia limpar a seleção');
    await row(0).click(at);
    await p.keyboard.press('Shift+ArrowDown');
    await p.keyboard.press('Shift+ArrowDown');
    ok((await n()) === 3, 'Shift + ↓ duas vezes: ' + (await n()));
    await p.keyboard.press('Escape');
  });

  await step('arrasta a seleção para uma playlist da barra lateral, com Desfazer', async () => {
    const id = await make(g, 'Alvo', 0, 2);
    await row(2).click(at);
    await row(5).click({ ...at, modifiers: ['Shift'] });
    const from = await row(3).boundingBox();
    const to = await p.locator('#side-pls a', { hasText: 'Alvo' }).boundingBox();
    await p.mouse.move(from.x + 200, from.y + 20);
    await p.mouse.down();
    await p.mouse.move(from.x + 190, from.y + 30, { steps: 3 });
    await p.mouse.move(to.x + 60, to.y + 15, { steps: 8 });
    await until(() => document.querySelector('#side-pls a.aim'), null, 'a playlist debaixo do mouse se destacar');
    const still = await p.locator('#side-pls a', { hasText: 'Alvo' }).boundingBox();
    ok(Math.abs(still.y - to.y) < 1, 'as playlists não deviam sair do lugar durante o arrasto');
    await p.mouse.up();
    await until((id) => V.lib.playlists.get(id).ids.length >= 4, id, 'as músicas entrarem');
    ok(await p.locator('#selbar').isHidden(), 'soltar devia acabar com a seleção');
    await p.locator('#toasts .toast button', { hasText: 'Desfazer' }).last().click();
    ok((await names(g, id)).length === 2, 'Desfazer devia voltar às 2 de antes');
  });

  await step('arrasta um álbum até “Nova playlist”: pede o nome, já com o do álbum', async () => {
    const before = await count(g);
    await p.click('.side [data-nav="albuns"]');
    await p.waitForSelector('.card');
    const c = await p.locator('.card', { hasText: 'Café Lunar' }).boundingBox();
    ok(!(await p.locator('#side-new').isVisible()), 'sem arrastar nada, a zona não devia aparecer');
    await p.mouse.move(c.x + 60, c.y + 60);
    await p.mouse.down();
    await p.mouse.move(c.x + 50, c.y + 70, { steps: 3 });
    await p.waitForTimeout(120);
    const z = await p.locator('#side-new').boundingBox();
    ok(z && z.height > 20, '“Nova playlist” devia aparecer ao arrastar');
    await p.mouse.move(z.x + 60, z.y + 15, { steps: 6 });
    await p.mouse.up();
    await p.waitForSelector('#dlg-input');
    ok((await p.inputValue('#dlg-input')) === 'Café Lunar', 'nome sugerido: ' + (await p.inputValue('#dlg-input')));
    await p.keyboard.press('Enter');
    await until((n) => V.lib.playlists.size === n + 1, before, 'a playlist nascer');
    const n = await js(() => [...V.lib.playlists.values()].pop().ids.length);
    ok(n === (await js(() => [...V.lib.albums.values()].find((a) => a.title === 'Café Lunar').tracks.length)), 'músicas do álbum: ' + n);
  });

  await step('o menu de playlists marca as que já têm a música (✓), e clicar nela tira', async () => {
    const id = await make(g, 'Com ela', 0, 1);
    const title = (await names(g, id))[0];
    await p.click('.side [data-nav="musicas"]');
    await p.waitForSelector('.tl .tr');
    const open = async () => {
      const r = p.locator('.tl .tr', { hasText: title }).first();
      await r.hover();
      await r.locator('.mo').click();
      await g.menu('Adicionar à playlist');
    };
    await open();
    const b = p.locator('#layer .menu button', { hasText: 'Com ela' });
    ok((await b.getAttribute('aria-checked')) === 'true', 'a playlist com a música devia vir marcada: ' + (await b.evaluate((x) => x.outerHTML.slice(0, 160))));
    await b.click();
    await until((id) => V.lib.playlists.get(id).ids.length === 0, id, 'clicar na marcada tirar a música');
    await g.toast('Com ela');
    await p.keyboard.press('Escape');
  });

  await step('dentro da playlist, arrastar muda a ordem; o lápis abre a tela de montar', async () => {
    const id = await make(g, 'Arrastar', 0, 6);
    const was = await names(g, id);
    await js((id) => V.ui.go({ v: 'playlist', id }), id);
    await p.waitForSelector('.hero h1:text-is("Arrastar")');
    await js(() => document.querySelector('#main').scrollTo(0, 330));
    await p.waitForTimeout(250);
    const a = await row(0).boundingBox();
    const b = await row(3).boundingBox();
    await p.mouse.move(a.x + 200, a.y + 20);
    await p.mouse.down();
    await p.mouse.move(a.x + 200, a.y + 40, { steps: 3 });
    await p.mouse.move(b.x + 200, b.y + b.height - 6, { steps: 8 });
    await p.mouse.up();
    await until(([id, t]) => V.lib.tracks.get(V.lib.playlists.get(id).ids[3]).title === t, [id, was[0]], 'a primeira ir para depois da quarta');
    await p.click('.actions [data-act="pl-edit"]');
    await builder();
    ok(await js(() => document.querySelector('.mt-cols').dataset.tab === 'list'), 'o lápis devia abrir em “Na playlist”');
    await p.keyboard.press('Escape');
    await gone();
  });

  await step('sugestões na tela da playlist: + põe a música e “Mostrar outras” troca a lista', async () => {
    const n = (await names(g, await js(() => V.ui.route.id))).length;
    const list = () => js(() => [...document.querySelectorAll('.mt-sug .mt-r')].map((r) => r.dataset.id).join());
    await js(() => document.querySelector('.mt-sug').scrollIntoView({ block: 'center' })); // longe dos avisos de baixo
    const was = await list();
    ok(was.split(',').length === 6, 'deviam ser 6 sugestões: ' + was.split(',').length);
    const have = await js(() => { const ids = V.lib.playlists.get(V.ui.route.id).ids; return [...document.querySelectorAll('.mt-sug .mt-r')].some((r) => ids.includes(r.dataset.id)); });
    ok(!have, 'uma sugestão já está na playlist');
    await p.locator('.mt-sug [data-mt="add"]').first().click();
    await until((n) => V.lib.playlists.get(V.ui.route.id).ids.length === n + 1, n, 'a sugestão entrar');
    await until((x) => document.querySelector('.mt-sug .mt-r').dataset.id !== x, was.split(',')[0], 'outra sugestão tomar o lugar');
    const now = await list();
    await p.click('[data-mt="page-others"]');
    await until((x) => [...document.querySelectorAll('.mt-sug .mt-r')].map((r) => r.dataset.id).join() !== x, now, '“Mostrar outras” trocar as sugestões');
  });

  await step('várias sugestões seguidas deixam um aviso só, que não cobre o próximo +', () => notices(g));

  await step('A abre as playlists para a música que toca; a fila vira playlist', async () => {
    await js(() => V.player.play());
    await g.playing();
    await js(() => document.activeElement && document.activeElement.blur());
    await p.keyboard.press('a');
    await p.waitForSelector('#layer .menu');
    ok((await p.locator('#layer .menu button', { hasText: 'Nova playlist' }).count()) === 1, 'A devia abrir as playlists');
    await p.keyboard.press('Escape');
    const before = await count(g);
    await p.keyboard.press('q');
    await p.click('#queue [data-act="q-save"]');
    await p.waitForSelector('#dlg-input');
    await p.fill('#dlg-input', 'Da fila');
    await p.keyboard.press('Enter');
    await until((n) => V.lib.playlists.size === n + 1, before, 'a fila virar playlist');
    const r = await js(() => { const up = V.player.upcoming(Infinity); const p = [...V.lib.playlists.values()].pop(); return { ids: p.ids, want: [...new Set([V.player.current, ...up.queue, ...up.next])] }; });
    ok(r.ids.join() === r.want.join(), 'a playlist devia ter a que toca e as próximas, na ordem');
    await js(() => V.player.pause());
  });
  await g.close();
}

async function celular() {
  const g = await t.open('celular', PHONE);
  const { p, js, until, step } = g;
  const open = () => p.waitForSelector('.dlg.montar');
  const gone = () => until(() => !document.querySelector('.montar'), null, 'a tela de montar fechar');

  await step('“Nova playlist” é a primeira das playlists na Biblioteca; Voltar sai do álbum e depois da tela', async () => {
    await p.locator('.tabs [data-nav="biblioteca"]').tap();
    await p.waitForSelector('.lib-item');
    ok(await js(() => [...document.querySelectorAll('.sec-h')].find((x) => x.textContent === 'Suas playlists').parentElement.querySelector('.lib-item').textContent.startsWith('Nova playlist')), '“Nova playlist” devia ser a primeira das playlists');
    await p.locator('.lib-item [data-act="new-playlist"]').tap();
    await open();
    ok(await js(() => document.activeElement.tagName !== 'INPUT'), 'no celular, nenhum campo devia abrir o teclado sozinho');
    await p.locator('[data-mt="src"][data-src="albums"]').tap();
    await p.locator('#mt-a .mt-r').first().tap();
    await until(() => !document.querySelector('.mt-into').hidden, null, 'o álbum abrir');
    await g.back();
    ok((await p.locator('.montar').count()) && !(await p.locator('.mt-into').isVisible()), 'Voltar devia sair só do álbum');
    await g.back();
    await gone();
    ok((await count(g)) === 0 && (await js(() => V.ui.route.v)) === 'biblioteca', 'Voltar de novo devia fechar sem deixar nada');
  });

  await step('monta pelo toque: três sugestões e “Na playlist”', async () => {
    await p.locator('.lib-item [data-act="new-playlist"]').tap();
    await open();
    await until(() => document.querySelectorAll('#mt-a .mt-r').length > 3, null, 'as sugestões aparecerem');
    for (const i of [0, 1, 2]) await p.locator('#mt-a .mt-r').nth(i).tap();
    await until(() => document.querySelector('#mt-n').textContent === '3', null, 'o número em “Na playlist” chegar a 3');
    await p.locator('[data-mt="tab"][data-tab="list"]').tap();
    await until(() => document.querySelectorAll('#mt-b .mt-r').length === 3, null, 'as três aparecerem em “Na playlist”');
    await g.shot('montar celular');
    await p.locator('[data-mt="done"]').tap();
    await gone();
    await p.waitForSelector('.hero');
    ok((await names(g, await js(() => V.ui.route.id))).length === 3, 'a playlist devia abrir com 3 músicas');
  });

  await step('várias sugestões seguidas deixam um aviso só, que não cobre o próximo +', () => notices(g));

  await step('“Mudar a ordem”: a alça leva a música com o dedo, e perto da borda a lista rola', async () => {
    const id = await make(g, 'Longa', 0, 14);
    await js((id) => V.ui.go({ v: 'playlist', id }), id);
    await p.waitForSelector('.hero h1:text-is("Longa")');
    const was = await names(g, id);
    await p.locator('.pl-hint').tap();
    await open();
    await p.waitForTimeout(350);
    const a = await p.locator('#mt-b .mt-grip').nth(1).boundingBox();
    await g.swipe(a.x + 16, a.y + 22, a.x + 16, a.y + 22 + 180, { steps: 12, hold: 120 });
    await until(([id, t]) => V.lib.tracks.get(V.lib.playlists.get(id).ids[4]).title === t, [id, was[1]], 'a segunda ir para a quinta posição');
    const h = await js(() => innerHeight);
    const b = await p.locator('#mt-b .mt-grip').first().boundingBox();
    await g.swipe(b.x + 16, b.y + 22, b.x + 16, h - 20, { steps: 20, hold: 1500 });
    await until(([id, t]) => V.lib.tracks.get(V.lib.playlists.get(id).ids[13]).title === t, [id, was[0]], 'a primeira ir até o fim, com a lista rolando');
    await p.locator('[data-mt="close"]').tap();
    await gone();
  });

  await step('“Selecionar” no menu ⋯: tocar marca e desmarca; Voltar acaba com a seleção', async () => {
    await p.locator('.tl .tr .mo').first().tap();
    await g.menu('Selecionar');
    await until(() => !document.querySelector('#selbar').hidden, null, 'a barra da seleção aparecer');
    await p.locator('.tl .tr').nth(2).tap();
    ok(parseInt(await p.textContent('#sel-n'), 10) === 2, 'tocar devia marcar: ' + (await p.textContent('#sel-n')));
    ok(await js(() => !V.player.current), 'com a seleção aberta, tocar na linha não devia tocar a música');
    await p.locator('.tl .tr').nth(2).tap();
    ok(parseInt(await p.textContent('#sel-n'), 10) === 1, 'tocar de novo devia desmarcar');
    const r = await js(() => { const a = document.querySelector('#selbar').getBoundingClientRect(); return { fora: a.left < 0 || a.right > innerWidth, altos: [...document.querySelectorAll('#selbar button')].filter((b) => b.offsetWidth).every((b) => b.offsetHeight >= 36) }; });
    ok(!r.fora && r.altos, 'a barra não cabe na tela: ' + JSON.stringify(r));
    await g.back();
    ok(await p.locator('#selbar').isHidden(), 'Voltar devia acabar com a seleção');
    ok((await js(() => V.ui.route.v)) === 'playlist', 'e continuar na playlist');
  });
  await g.close();
}

console.log('\nPlaylists: criar, montar, selecionar e arrastar');
await Promise.all([computador(), celular()]);
await t.done();
