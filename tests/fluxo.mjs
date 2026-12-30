// O Modo CD num Chromium de verdade: a tela Tocando, "A seguir", a letra inteira e o descanso. No computador (mouse e
// teclado) e num Android emulado (toques de verdade e o botão Voltar), ao mesmo tempo; depois, muitas formas de tela, a
// letra sem os tempos e a biblioteca vazia.
//
// Uso: node tests/fluxo.mjs [uso|computador|celular|telas|mouse|toque|barra|disco]
//   uso    só o computador e o celular (ou um deles, pelo nome, numa máquina que não aguenta os dois juntos); telas, só as formas de tela (ou mouse, ou toque); barra, só o progresso da música; disco, só o CD (dá
//          para rodar as partes ao mesmo tempo). Sem nada, roda tudo.
// CAPTURAS=pasta guarda fotos; precisa do Playwright, como o e2e.mjs.
//
// Confere o palco (js/fluxo.js): arrastar o disco, letra inteira, descanso, tela inteira e o ⋯ de cada lugar. "A seguir"
// (js/rio.js): abrir, tocar, tirar, o teclado e o Voltar, uma camada por vez. O progresso e os tempos da faixa.
// A Coleção, os encartes e Procurar têm a própria suíte (encarte.mjs). A entrada e a saída ficam no e2e.mjs.

import { start, ok, PC, PHONE } from './navegador.mjs';

const part = process.argv[2] || '';
if (part && !['uso', 'computador', 'celular', 'telas', 'mouse', 'toque', 'barra', 'disco'].includes(part)) {
  console.error('Uso: node tests/fluxo.mjs [uso|computador|celular|telas|mouse|toque|barra|disco]');
  process.exit(2);
}
const t = await start();
// Direto em Tocando: a Coleção tem sua própria suíte.
async function palco(...args) {
  const g = await t.open(...args);
  await g.js(() => { V.ui.settings.visual = 'tocando'; });
  return g;
}
const state = (g) => g.js(() => V.fluxo.state());
const title = (g) => g.js(() => document.querySelector('#fx-title').dataset.text);
const turns = (g, name, msg) => g.until((n) => document.querySelector('#fx-title').dataset.text === n, name, msg, 3000);
// Um movimento da lista ou da letra leva até 440 ms.
const calm = (g) => g.p.waitForTimeout(520);
// O que se pode usar na tela agora, pelo nome que um leitor de tela diria.
const seen = (g) => g.js(() => [...document.querySelectorAll('#fx button, #fx a, #fx input, #fx [role="slider"]')].filter((b) => {
  const r = b.getBoundingClientRect();
  return b.offsetParent && r.width && r.right > 0 && r.left < innerWidth && b.tabIndex >= 0 && getComputedStyle(b).visibility !== 'hidden';
}).map((b) => b.getAttribute('aria-label') || b.textContent.trim()));
const menuOf = async (g, sel) => {
  await g.p.locator(sel)[g.touches ? 'tap' : 'click']();
  await g.p.waitForSelector('#layer .menu');
  const items = (await g.p.locator('#layer .menu button').evaluateAll((l) => l.map((b) => b.querySelector('span')?.textContent || b.textContent))).map((x) => x.trim());
  await g.p.keyboard.press('Escape');
  return items;
};
const VERSE = 'Abre a janela, deixa o sol entrar';

async function computador() {
  const g = await palco('computador', PC);
  const { p, js, until, step } = g;
  const cell = (text) => p.locator('.fx-cell', { hasText: text });
  const focus = () => js(() => { const a = document.activeElement; return a.id || (a.closest('.fx-cell') ? (a.dataset.side ? 'lado:' : 'linha:') + a.closest('.fx-cell').dataset.n : a.dataset.book || a.className); });
  await js(() => V.lib.createPlaylist('Pra dirigir', [...V.lib.tracks.keys()].slice(0, 9)));

  await step('Tocando só mostra o que se usa ouvindo, cada coisa num lugar, e o ⋯ tem o resto', async () => {
    await p.keyboard.press('v');
    await until(() => V.fluxo.on, null, 'o Modo CD abrir');
    await g.album('Janela Aberta');
    await g.playing('Manhã de Domingo');
    await js(() => V.player.seek(5));
    await until((v) => document.querySelector('#fx-lyr').textContent === v, VERSE, 'o verso');
    const shown = await seen(g);
    const want = ['Coleção', 'Tocando', 'Procurar', 'Interface Clássica', 'Mais opções', shown[5], 'Ana Lume', 'Janela Aberta', VERSE, 'Posição na música', 'Curtir', 'Adicionar à playlist', 'Compartilhar trecho', 'Aleatório', 'Anterior', 'Pausar', 'Próxima', 'Repetir: desligado', 'A seguir', 'Silenciar', 'Volume'];
    ok(shown.join('|') === want.join('|'), 'à vista: ' + shown.join(' | '));
    ok(/^Faixa 01 \/ 03 \d{2}:\d{2}\. Mostrar o tempo que falta$/.test(shown[5]), 'faixa, tempo e ação do visor');
    const items = await menuOf(g, '#fx-menu');
    ok(['Esconder a letra', 'Tela inteira', 'Interface Clássica', 'Parar de tocar…'].every((x) => items.includes(x)), 'o ⋯ da música: ' + items.join(' | '));
    ok(items.filter(x => want.includes(x)).join() === 'Interface Clássica', 'só a troca de interface se repete no ⋯: ' + items.join(' | '));
  });

  await step('"A seguir": o botão abre a lista; dá para tocar, tirar da fila, salvar e limpar; fechar volta ao botão', async () => {
    await js(() => V.player.addToQueue([...V.lib.tracks.values()].filter((x) => x.album === 'Maré Mansa').slice(0, 2).map((x) => x.id)));
    await p.click('#fx-queue');
    await calm(g);
    let s = await state(g);
    ok(s.open && s.cards === 4 && (await p.locator('.fx-tag').count()) === 2, 'as duas da fila e as duas do álbum: ' + JSON.stringify(s));
    ok((await p.locator('#fx-ahead').isVisible()) && (await p.textContent('#fx-from')) === 'de Janela Aberta' && !(await p.locator('#fx-places').isVisible()), 'o alto diz o que é a lista e de onde vem');
    await p.locator('.fx-side[data-side="drop"]').first().click();
    await until(() => V.player.queue.length === 1 && document.querySelectorAll('.fx-tag').length === 1, null, '✕ tirar da fila');
    // O ⋯ do alto é o da lista inteira.
    const items = await menuOf(g, '#fx-menu');
    ok(items.slice(0, 5).join('|') === 'Interface Clássica|Navegar|Adicionar músicas|Salvar como playlist|Limpar a fila' && !items.includes('Detalhes do arquivo'), 'o ⋯ da lista: ' + items.join(' | '));
    await p.click('#fx-menu');
    await g.menu('Salvar como playlist');
    await p.waitForSelector('#dlg-input');
    await p.keyboard.press('Escape');
    await until(() => !document.querySelector('.dlg'), null, 'Esc fechar só o diálogo');
    ok((await state(g)).open, 'a lista devia continuar aberta');
    await p.click('#fx-menu');
    await g.menu('Limpar a fila');
    await until(() => !V.player.queue.length && !document.querySelector('.fx-tag'), null, '“Limpar a fila” esvaziar a fila');
    ok(!(await menuOf(g, '#fx-menu')).includes('Limpar a fila'), 'sem fila, não há o que limpar');
    // O ⋯ de uma linha é o da música dela.
    await cell('Bicicleta').locator('.fx-side').click();
    await p.waitForSelector('#layer .menu');
    ok(!(await p.locator('#layer .menu button').allInnerTexts()).some((x) => /Selecionar/.test(x)), 'aqui não dá para selecionar várias');
    await p.keyboard.press('Escape');
    ok((await state(g)).open && !(await p.locator('#layer .menu').count()), 'Esc no menu devia fechar só o menu');
    await cell('Bicicleta').locator('.fx-card').click();
    await g.playing('Bicicleta');
    s = await state(g);
    ok(s.open && !s.cards && (await p.textContent('#fx-cards')) === 'Nada depois desta música.', 'tocar a última deixa a lista vazia, e aberta: ' + JSON.stringify(s));
    await p.keyboard.press('Escape');
    await calm(g);
    s = await state(g);
    ok(s.on && !s.open && (await focus()) === 'fx-queue', 'Esc fecha a lista e devolve o foco ao botão: ' + (await focus()));
  });

  await step('“de …” abre o encarte de onde a música vem, e o nome do artista, a estante só com os CDs dele', async () => {
    await p.keyboard.press('q');
    await p.locator('#fx-from a').click();
    await until(() => !!document.querySelector('#fx.inside') && !V.fluxo.state().open, null, 'o encarte abrir no lugar da lista');
    ok((await js(() => V.fluxo.encarte.selected().title)) === 'Janela Aberta' && (await p.locator('.cd-row').count()) === 3, 'o CD de onde a música vem');
    await p.keyboard.press('Escape');
    await until(() => V.fluxo.state().visual === 'tocando' && !V.fluxo.state().open, null, 'Esc devolver a Tocando, de onde a pessoa veio');
    await p.locator('#fx-sub a[data-go="artista"]').first().click();
    await until(() => document.querySelector('#cd-only').offsetWidth && document.querySelector('#cd-only').textContent === 'Ana Lume', null, 'a estante só com os CDs do artista');
    ok((await state(g)).on, 'saiu do Modo CD');
    await p.click('#cd-only');
    await p.click('#fx-visual');
  });

  await step('a lista anda com as setas, Home e End, e só ela rola', async () => {
    await p.setViewportSize({ width: 800, height: 600 });
    await js(() => V.ui.playCtx('playlist:' + V.lib.createPlaylist('Tudo', [...V.lib.tracks.keys()]).id));
    await g.playing();
    await p.keyboard.press('q');
    await calm(g);
    ok((await focus()) === 'linha:0', 'com a tecla Q, o foco vai para a primeira: ' + (await focus()));
    const last = (await js(() => V.player.upcoming(Infinity).next.length)) - 1;
    const where = () => js(() => { const c = document.querySelector('#fx-cards'); const on = document.activeElement.getBoundingClientRect(); const b = c.getBoundingClientRect(); return { fx: document.querySelector('#fx').scrollTop + document.querySelector('#fx').scrollLeft, across: c.scrollLeft, down: c.scrollTop, seen: on.top >= b.top - 1 && on.bottom <= b.bottom + 1 }; });
    const stop = async () => { for (let a = '', i = 0; i < 30; i++) { await p.waitForTimeout(150); const b = JSON.stringify(await where()); if (a === b) return where(); a = b; } };
    await p.keyboard.press('End');
    let s = await stop();
    ok((await focus()) === 'linha:' + last && s.seen && s.down > 0 && !s.fx && !s.across, 'End: ' + (await focus()) + ' ' + JSON.stringify(s));
    await p.keyboard.press('ArrowUp');
    ok((await focus()) === 'linha:' + (last - 1), '↑: ' + (await focus()));
    await p.keyboard.press('Tab');
    ok((await focus()) === 'lado:' + (last - 1), 'Tab vai para o ⋯ da linha: ' + (await focus()));
    // Com o foco no ⋯, as setas andam pela lista, e não na música.
    const at = await js(() => V.player.time());
    await p.keyboard.press('ArrowDown');
    ok((await focus()) === 'linha:' + last && (await js(() => V.player.time())) - at < 3, '↓ no ⋯: ' + (await focus()));
    await p.keyboard.press('Home');
    s = await stop();
    ok((await focus()) === 'linha:0' && s.seen && !s.fx, 'Home: ' + JSON.stringify(s));
    // Enter toca a escolhida, e o foco fica na lista.
    const name = await js(() => document.activeElement.querySelector('b').textContent);
    await p.keyboard.press('Enter');
    await g.playing(name);
    await until(() => document.activeElement.closest('.fx-cell')?.dataset.n === '0', null, 'o foco continuar na lista');
    await p.keyboard.press('Escape');
    await p.setViewportSize(PC.viewport);
    await calm(g);
  });

  await step('+ da música, volume nos dois controles e uma playlist feita sem sair do Modo CD', async () => {
    await p.click('#fx-add');
    await p.waitForSelector('#layer .menu');
    ok((await p.locator('#layer .menu button', { hasText: 'Pra dirigir' }).count()) === 1, '+ devia listar as playlists');
    await p.keyboard.press('Escape');
    await js(() => { const v = document.querySelector('#fx-vol'); v.value = 40; v.dispatchEvent(new Event('input', { bubbles: true })); });
    ok(await js(() => Math.abs(V.player.volume - 0.4) < 0.01 && document.querySelector('#vol').value === '40'), 'o volume devia valer nos dois controles');
    // Pelo teclado também com o foco na barra, onde as setas sozinhas andam na música.
    await p.focus('#fx-seek');
    const at = await js(() => (V.player.pause(), V.player.seek(3), V.player.time()));
    await p.keyboard.press('Shift+ArrowUp');
    ok(await js((at) => V.player.volume > 0.41 && Math.abs(V.player.time() - at) < 0.5, at), 'Shift+↑ na barra devia aumentar o volume, e não andar na música: ' + (await js(() => JSON.stringify([V.player.volume, V.player.time()]))));
    await p.keyboard.press('Shift+ArrowDown');
    ok(await js(() => Math.abs(V.player.volume - 0.4) < 0.01), 'Shift+↓ devia diminuir');
    await p.keyboard.press('ArrowRight');
    ok(await js((at) => V.player.time() > at + 4, at), 'a seta sozinha anda na música');
    await js(() => V.player.play());
    await p.keyboard.press('/'); // Procurar, com o foco no campo
    await p.waitForSelector('.cd-find');
    ok(await js(() => document.activeElement.matches('.cd-find input')), 'a tecla / devia pôr o foco no campo');
    await p.click('.cd-find [data-tab="playlist"]');
    await p.locator('.cd-find .fx-card', { hasText: 'Nova playlist' }).click();
    await p.waitForSelector('.dlg.montar');
    await p.fill('#mt-name', 'Feita no Modo CD');
    await p.locator('#mt-a [data-mt="add"]').first().click();
    await p.click('[data-mt="done"]');
    await until(() => !!document.querySelector('#fx.inside') && V.fluxo.encarte.selected()?.title === 'Feita no Modo CD', null, 'o encarte da playlist nova abrir');
    ok((await state(g)).on && (await p.locator('.cd-row').count()) === 1, 'a música escolhida, no encarte');
    await p.keyboard.press('Escape');
    await until(() => V.fluxo.state().visual === 'tocando', null, 'Esc devolver a Tocando, de onde a pessoa veio');
    await p.click('#fx-books');
    await until(() => document.querySelector('.cd-name h2')?.textContent === 'Feita no Modo CD', null, 'a estante ficar na playlist nova');
  });

  await step('na Coleção, a roda do mouse passa os CDs, o botão direito é o menu do CD, e o mini player abre Tocando', async () => {
    await p.click('#cd-only');
    await js(() => V.fluxo.encarte.pick('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Janela Aberta').id, false));
    await calm(g);
    const now = await js(() => V.player.current);
    const name = () => p.textContent('.cd-name h2');
    const c = await p.locator('.cd-case[data-offset="0"]').boundingBox();
    await p.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
    await p.mouse.wheel(0, 100);
    await until(() => document.querySelector('.cd-name h2').textContent !== 'Janela Aberta', null, 'a roda passar um CD');
    await p.waitForTimeout(300);
    await p.mouse.wheel(0, -100);
    await until(() => document.querySelector('.cd-name h2').textContent === 'Janela Aberta', null, 'a roda voltar');
    ok((await js(() => V.player.current)) === now, 'passar os CDs trocou a música');
    await calm(g);
    await p.locator('.cd-case[data-offset="0"]').click({ button: 'right' });
    await p.waitForSelector('#layer .menu');
    ok((await p.locator('#layer .menu button', { hasText: 'Personalizar CD' }).count()) === 1, 'o menu do CD pelo botão direito');
    await p.keyboard.press('Escape');
    ok((await name()) === 'Janela Aberta', 'Esc no menu fechou mais do que o menu');
    // Uma música com letra: no mini player, o verso é uma linha que não muda o tamanho do cartão (do alto dele ao fio de baixo).
    const card = () => js(() => ['.cd-now', '#fx-seek'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().top)).join());
    await g.album('Maré Mansa'); // sem letra
    await g.playing();
    await until(() => !V.fluxo.state().lyrics, null, 'a música sem letra');
    const none = await card();
    await g.album('Janela Aberta');
    await g.playing('Manhã de Domingo');
    await until(() => V.fluxo.state().lyrics, null, 'a letra');
    ok((await card()) === none, `o mini player mudou de lugar com a letra: ${none} → ${await card()}`);
    // Com o mouse, o traço de progresso leva a música, sem abrir nada.
    await js(() => V.player.seek(2));
    const w = await p.locator('#fx-seek').boundingBox();
    await p.mouse.click(w.x + w.width * 0.5, w.y + w.height / 2);
    await p.waitForTimeout(250);
    ok(await js(() => Math.abs(V.player.time() / V.player.duration() - 0.5) < 0.06), 'o traço devia levar ao meio da música: ' + (await js(() => V.player.time() / V.player.duration())));
    ok((await p.locator('#fx-book').isVisible()) && !(await state(g)).whole, 'clicar no traço abriu outra coisa');
    await js(() => V.player.seek(6));
    await p.click('#fx-verso');
    await calm(g);
    ok((await state(g)).whole, 'o verso do mini player abre a letra inteira');
    await p.click('#fx-back');
    await calm(g);
    ok(!(await state(g)).whole && (await p.locator('#fx-book').isVisible()), 'e a seta devolve a Coleção');
    await p.locator('.cd-now').click();
    await calm(g);
    ok((await state(g)).visual === 'tocando' && (await p.locator('#fx-deck > .fx-cd').isVisible()), 'o mini player abre Tocando');
  });

  const box = async () => { const c = await p.locator('#fx-deck').boundingBox(); return { x: c.x + c.width / 2, y: c.y + c.height / 2, w: c.width, c }; };

  await step('a música acaba com a barra ainda na mão: a que entra começa do começo', async () => {
    const w = await p.locator('#fx-seek').boundingBox();
    const y = w.y + w.height / 2;
    const at = () => js(() => V.player.time() / V.player.duration());
    const drag = async (from, to) => {
      await p.mouse.move(w.x + w.width * from, y);
      await p.mouse.down();
      await p.mouse.move(w.x + w.width * to, y, { steps: 4 });
    };
    await g.album('Janela Aberta');
    await g.playing('Manhã de Domingo');
    await drag(0.4, 0.8);
    const was = await js(() => V.player.current);
    await js(() => V.player.next());
    await until((id) => V.player.current !== id && V.player.isPlaying() && V.player.time() > 0.1, was, 'a próxima começar', 15000);
    await p.mouse.up();
    await p.waitForTimeout(200);
    ok((await at()) < 0.2, `a música nova foi parar em ${Math.round((await at()) * 100)}% dela`);
    await drag(0.3, 0.6);
    await p.mouse.up();
    await p.waitForTimeout(200);
    ok(Math.abs((await at()) - 0.6) < 0.05, `na mesma música, soltar em 60% deixou em ${Math.round((await at()) * 100)}%`);
  });

  await step('arrastar o disco troca de música (longe ou num peteleco); na primeira, ele resiste e volta', async () => {
    await g.album('Janela Aberta');
    await g.playing('Manhã de Domingo');
    const { x, y, w, c } = await box();
    // solta parado, sem velocidade
    const drag = async (dx) => {
      await p.mouse.move(x, y);
      await p.mouse.down();
      for (let i = 1; i <= 8; i++) (await p.mouse.move(x + (dx * i) / 8, y + 3), await p.waitForTimeout(16));
      await p.waitForTimeout(120);
      await p.mouse.up();
      await p.waitForTimeout(80);
    };
    await drag(-60);
    ok((await title(g)) === 'Manhã de Domingo', 'arrastar pouco não devia trocar');
    await drag(-w * 0.6);
    await turns(g, 'Café na Varanda', 'para a esquerda, a próxima');
    await p.waitForTimeout(700);
    ok(await js(() => !document.querySelector('.fx-cd').style.transform), 'o disco devia pousar no lugar');
    await g.playing('Café na Varanda');
    await js(() => V.player.seek(6));
    await drag(w * 0.6);
    await turns(g, 'Manhã de Domingo', 'para a direita, a anterior, mesmo depois de 3 s');
    await p.waitForTimeout(450);
    await drag(w * 0.8);
    ok(await js(() => V.player.ctx.pos === 0 && !document.querySelector('.fx-cd').style.transform), 'na primeira, o disco devia voltar');
    await p.mouse.move(x, y);
    await p.mouse.down();
    for (const d of [-14, -34, -58, -80]) await p.mouse.move(x + d, y);
    await p.mouse.up();
    await p.waitForTimeout(150);
    await turns(g, 'Café na Varanda', 'um peteleco devia trocar');
    await p.waitForTimeout(500);
    // um clique que começa na borda do disco e solta fora não deixa o arraste preso
    await p.mouse.move(c.x + c.width - 3, y);
    await p.mouse.down();
    await p.mouse.move(c.x + c.width + 3, y);
    await p.mouse.up();
    await drag(-w * 0.6);
    await turns(g, 'Bicicleta', 'depois do clique solto fora, arrastar parou de funcionar');
    await p.waitForTimeout(400);
  });

  // O ⋯ esconde e mostra a letra.
  const legend = async (on) => {
    await p.click('#fx-menu');
    await g.menu(on ? 'Mostrar a letra' : 'Esconder a letra');
    await calm(g);
  };
  await step('a letra, embaixo do disco e do título: um verso leva até ele, rolar pausa o acompanhamento, e o ⋯ esconde e mostra', async () => {
    await p.setViewportSize({ width: 1360, height: 640 }); // os oito versos não cabem de uma vez
    await g.album('Janela Aberta');
    await g.playing('Manhã de Domingo');
    await until(() => V.fluxo.state().lyrics, null, 'a letra aparecer');
    await calm(g);
    let s = await state(g);
    ok(!s.whole && (await js(() => document.querySelector('#fx-all').hidden && document.querySelector('#fx-lyr .v-now').offsetHeight > 0)), 'só um verso: ' + JSON.stringify(s));
    const order = await js(() => ['#fx-deck', '#fx-title', '#fx-sub', '#fx-lyr'].map((s) => document.querySelector(s).getBoundingClientRect()).map((r) => [Math.round(r.top), Math.round(r.bottom)]));
    ok(order.every((r, i) => !i || r[0] >= order[i - 1][1] - 1), 'disco, título, artista e letra, um embaixo do outro: ' + JSON.stringify(order));
    await p.click('#fx-lyr');
    await calm(g);
    ok(await p.locator('#fx-all .ln').count() === 8, 'a letra inteira tem oito versos');
    await p.locator('#fx-all .ln').nth(5).click();
    await until(() => document.querySelector('#fx-all .ln.on')?.dataset.i === '5', null, 'o verso clicado ser o cantado', 3000);
    await p.waitForTimeout(650);
    // No alto da caixa, ou mais embaixo se a letra já chegou ao fim: ela termina logo acima da barra, sem sobrar um vão.
    const pos = await js(() => {
      const box = document.querySelector('#fx-all');
      const [a, b] = [box, box.querySelector('.ln.on')].map((e) => e.getBoundingClientRect());
      return { at: +((b.top - a.top) / a.height).toFixed(2), whole: b.top >= a.top && b.bottom <= a.bottom, end: box.scrollHeight - box.clientHeight - box.scrollTop < 2 };
    });
    ok(pos.whole && (pos.at < 0.45 || pos.end), 'o verso cantado devia ficar no alto da caixa: ' + JSON.stringify(pos));
    await g.shot('fluxo letra');
    const all = await p.locator('#fx-all').boundingBox();
    await p.mouse.move(all.x + all.width / 2, all.y + all.height / 2);
    const top = () => js(() => document.querySelector('#fx-all').scrollTop);
    const sung = await top();
    await p.mouse.wheel(0, -300);
    await p.waitForTimeout(400);
    const was = await top();
    ok(was < sung - 20, `a roda do mouse devia rolar a letra: de ${sung} para ${was}`);
    await js(() => V.player.seek(V.player.time() + 6));
    await p.waitForTimeout(600);
    ok(Math.abs((await top()) - was) < 3, 'depois de rolar, a letra devia esperar antes de voltar a acompanhar');
    await p.click('#fx-back');
    await calm(g);
    const art = () => js(() => { const r = document.querySelector('#fx-deck').getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round).join(); });
    const cover = await art();
    for (const on of [false, true]) {
      await legend(on);
      s = await state(g);
      ok(s.lyrics === on, `o ⋯ devia ${on ? 'mostrar' : 'esconder'} a letra: ` + JSON.stringify(s));
      ok((await art()) === cover, 'o disco devia ficar no mesmo lugar: ' + (await art()));
    }
    await p.setViewportSize(PC.viewport);
    await calm(g);
  });

  await step('descanso: 5 s parado fica só a música; mexer traz os controles; pausado, eles ficam', async () => {
    const { x, y } = await box();
    const idle = (msg) => until(() => V.fluxo.state().idle, null, msg, 6500);
    // A etapa da letra deixou a música perto do fim. Uma troca no meio reinicia o relógio do descanso.
    await js(() => V.player.seek(2));
    await g.playing();
    await p.mouse.move(x, y);
    await idle('os controles saírem');
    await p.waitForTimeout(900);
    await g.shot('fluxo descanso');
    await p.mouse.move(x + 40, y + 40);
    ok(!(await state(g)).idle, 'mexer o mouse devia trazer os controles');
    await idle('os controles saírem de novo');
    // uma música que demora a abrir não traz os controles; uma pausa traz
    await js(() => { const get = V.lib.getFile; window.fast = () => (V.lib.getFile = get); V.lib.getFile = async (...a) => (await new Promise((r) => setTimeout(r, 1500)), get(...a)); });
    await g.album('Café Lunar');
    await p.waitForTimeout(1000);
    ok((await state(g)).idle, 'uma música que demora a abrir não devia trazer os controles');
    await js(() => fast());
    await g.playing();
    await js(() => V.player.pause());
    await until(() => !V.fluxo.state().idle, null, 'a pausa trazer os controles', 2500);
    await p.waitForTimeout(5600);
    ok(!(await state(g)).idle, 'pausado, os controles deviam ficar');
    await js(() => V.player.play());
    await g.playing();
    await idle('tocando de novo, os controles saírem');
    await p.keyboard.press('Shift');
    ok(!(await state(g)).idle, 'uma tecla devia trazer os controles');
  });

  await step('F ocupa a tela inteira, o ⋯ também sai dela, e sair do Modo CD sai dela', async () => {
    await p.keyboard.press('f');
    await until(() => !!document.fullscreenElement, null, 'F pôr em tela inteira');
    ok((await menuOf(g, '#fx-menu')).includes('Sair da tela inteira'), 'o ⋯ devia oferecer sair da tela inteira');
    await p.keyboard.press('v');
    await until(() => !document.fullscreenElement && !V.fluxo.on, null, 'sair do Modo CD sair da tela inteira');
  });

  await step('a biblioteca esvazia com "A seguir" ou um encarte aberto: os dois lugares convidam a adicionar músicas', async () => {
    await js(() => (V.player.pause(), V.fluxo.show(true)));
    await p.click('#fx-books');
    await p.locator('.cd-actions [data-book="open"]').click();
    await p.keyboard.press('q');
    await calm(g);
    ok((await state(g)).open, 'a lista, por cima do encarte');
    await js(() => V.lib.clearAll());
    await until(() => document.querySelector('#fx-cards').textContent === 'Nada tocando.', null, 'a lista vazia');
    await p.keyboard.press('Escape');
    await calm(g);
    ok((await p.textContent('.cd-empty')).includes('Sua coleção começa aqui') && (await p.locator('.cd-empty [data-act="add-menu"]').isVisible()), 'a Coleção devia convidar: ' + (await p.textContent('#cd-body')));
    await p.click('#fx-visual');
    await p.click('#fx-none');
    await p.waitForSelector('#layer .menu');
    ok((await p.textContent('#fx-title')) === 'Sua biblioteca está vazia' && (await p.locator('#layer .menu button', { hasText: 'Adicionar' }).count()) > 0, 'Tocando devia oferecer adicionar músicas');
    await p.keyboard.press('Escape');
  });
  await g.close();
}

// O mesmo controle acompanha a faixa, com ou sem visor, e vira o traço do mini player.
async function barra() {
  const g = await palco('barra', PC);
  const { p, js, until, step } = g;
  const track = p.locator('#fx-seek');
  const current = p.locator('#fx-cur');
  const elapsed = () => js(() => V.player.time());
  const fill = (at) => until((n) => {
    const el = document.querySelector('.fx-segments');
    return Math.abs(new DOMMatrix(getComputedStyle(el, '::before').transform).a - n) < 0.003;
  }, at, 'a posição desenhada em ' + at);
  await js(() => {
    window.__dec = 0;
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (...a) { window.__dec++; return decode.apply(this, a); };
  });
  await g.album('Janela Aberta');
  await g.playing('Manhã de Domingo');
  await js(() => { V.player.pause(); V.player.seek(12); V.fluxo.show(true, { instant: true }); });
  await until(() => V.fluxo.state().lyrics && document.querySelector('#fx-cur').textContent === '0:12', null, 'a letra e o tempo');
  await step('o visor guarda o relógio, a duração fica à direita e os segmentos não limitam a busca', async () => {
    ok(!await current.isVisible() && await p.locator('#fx-visor').isVisible(), 'tempo sem duplicação');
    ok(await p.locator('#fx-dur').isVisible() && await p.textContent('#fx-dur') === await js(() => V.u.fmtTime(V.player.duration())), 'duração da faixa');
    const b = await track.boundingBox();
    ok(b.height === 44 && (await p.locator('.fx-segments').boundingBox()).height === 5, '44 px de toque e 5 px de luz');
    const k = 0.413;
    await p.mouse.click(b.x + k * b.width, b.y + 2);
    await fill(k);
    ok(await js((n) => !V.player.isPlaying() && Math.abs(V.player.time() / V.player.duration() - n) < 0.001, k), 'clique preciso, em pausa');
    const was = await elapsed();
    await p.click('#fx-visor');
    await until(() => document.querySelector('.cd-clock').textContent.startsWith('-'), null, 'tempo restante');
    ok(await elapsed() === was && !await current.isVisible(), 'mudar o relógio não muda a posição');
    await fill(k);
  });
  await step('ao abrir a letra, os dois tempos ficam junto da mesma barra, com teclado e leitor de tela', async () => {
    await p.click('#fx-lyr');
    await calm(g);
    ok(await current.isVisible() && await p.locator('#fx-dur').isVisible() && !(await p.locator('#fx-visor').isVisible()), 'os dois tempos com a letra');
    await track.press('Home');
    await fill(0);
    await track.press('PageUp');
    await until(() => document.querySelector('#fx-cur').textContent === '0:30', null, '30 s');
    ok((await track.getAttribute('aria-valuetext')) === '0:30 de ' + await p.textContent('#fx-dur'), 'tempo acessível');
    await track.press('ArrowLeft');
    await until(() => document.querySelector('#fx-cur').textContent === '0:25', null, '25 s');
    await track.press('End');
    ok(await js(() => Math.abs(V.player.duration() - V.player.time() - 0.5) < 0.1), 'fim');
    await track.press('PageDown');
    ok(await elapsed() < 13, 'voltar 30 s');
    await p.click('#fx-back');
    await calm(g);
    ok(!await current.isVisible(), 'o tempo volta ao visor');
  });
  await step('marca só durante a interação e leitura em alto contraste', async () => {
    await p.emulateMedia({ forcedColors: 'active' });
    const b = await track.boundingBox();
    const marker = () => track.evaluate((el) => getComputedStyle(el, '::after').content !== 'none');
    await p.mouse.move(b.x + b.width * 0.3, b.y + 22);
    ok(await marker() && await p.locator('#fx-tip').isVisible(), 'marca e dica no mouse');
    ok(await js(() => {
      const el = document.querySelector('.fx-segments');
      return getComputedStyle(el).backgroundColor !== getComputedStyle(el, '::before').backgroundColor;
    }), 'preenchimento visível em alto contraste');
    await p.mouse.move(b.x, b.y - 80);
    ok(!(await marker()) && !(await p.locator('#fx-tip').isVisible()), 'a marca e a dica saem com o mouse');
    await p.emulateMedia({ forcedColors: 'none' });
  });
  await step('a faixa atual e a próxima não pedem decodificação nem escrevem ondas', async () => {
    await js(() => V.player.next());
    await g.playing('Café na Varanda');
    await js(() => { V.player.pause(); V.player.seek(8); });
    await fill(await js(() => 8 / V.player.duration()));
    await p.waitForTimeout(600);
    ok(await js(async () => window.__dec === 0 && !(await V.store.range('kv', 'onda:', 'onda:\uffff')).length), 'nenhuma decodificação extra ou onda');
  });
  await step('o cache antigo é ignorado durante o uso e acompanha a remoção da música', async () => {
    const ids = await js(async () => {
      const ids = [...V.lib.tracks.keys()].slice(0, 2);
      for (const id of ids) await V.store.setKv('onda:' + id, { d: new Uint8Array(480) });
      return ids;
    });
    await js((id) => V.lib.removeTracks([id]), ids[0]);
    await until(async (id) => !(await V.store.kv('onda:' + id, null)), ids[0], 'sair o registro antigo');
    ok(await js(async id => !!await V.store.kv('onda:' + id, null), ids[1]), 'a outra faixa fica intacta');
    await js(() => V.lib.clearAll());
    ok(await js(async () => !(await V.store.range('kv', 'onda:', 'onda:\uffff')).length), 'a limpeza inclui as ondas antigas');
  });
  await g.close();
}

async function celular() {
  const middle = async (p) => { const c = await p.locator('#fx-deck').boundingBox(); return [c.x + c.width / 2, c.y + c.height / 2]; };
  const z = await palco('celular', PHONE);
  await z.step('sem nada tocando, um toque na bandeja vazia não esconde os controles', async () => {
    await z.js(() => V.fluxo.show(true));
    await z.p.waitForTimeout(300);
    await z.p.touchscreen.tap(...(await middle(z.p)));
    await z.p.waitForTimeout(400);
    ok(!(await state(z)).idle, 'os controles saíram de cena sem música nenhuma');
  });
  await z.close();

  const g = await palco('celular', PHONE);
  const { p, js, until, step } = g;
  const { width, height } = p.viewportSize();
  const cover = () => middle(p);

  await step('arrastar o disco com o dedo vai à próxima e à anterior', async () => {
    await js(() => V.lib.createPlaylist('Pra dirigir', [...V.lib.tracks.keys()].slice(0, 9)));
    await g.album('Janela Aberta');
    await g.playing('Manhã de Domingo');
    await p.locator('#bar-title').tap();
    await p.locator('#np [data-act="fluxo"]').tap();
    await until(() => V.fluxo.on && V.fluxo.state().lyrics, null, 'o Modo CD abrir com a letra');
    await p.waitForTimeout(400);
    const [x, y] = await cover();
    await g.swipe(x + 60, y, x - 110, y + 8, { hold: 120, during: async () => {
      ok(await js(() => document.querySelector('#fx-title').dataset.text === 'Manhã de Domingo' &&
        !document.querySelector('#fx-stage').innerText.includes('Café na Varanda')), 'o arrasto conserva só o título atual até soltar');
    } });
    await p.waitForTimeout(400);
    await turns(g, 'Café na Varanda', 'para a esquerda, a próxima');
    await g.swipe(x - 60, y, x + 110, y, { hold: 120 });
    await p.waitForTimeout(400);
    await turns(g, 'Manhã de Domingo', 'para a direita, a anterior');
  });

  await step('na barra: deslizar para cima não pula a música, um toque e um arrasto de lado, sim', async () => {
    const w = await p.locator('#fx-seek').boundingBox();
    const y = w.y + w.height / 2;
    const at = () => js(() => V.player.time() / V.player.duration());
    const was = await at();
    await g.swipe(w.x + w.width * 0.8, y, w.x + w.width * 0.8 + 6, y - 190, { steps: 12 });
    await p.waitForTimeout(250);
    ok((await at()) - was < 0.1, `deslizar para cima levou a música de ${Math.round(was * 100)}% para ${Math.round((await at()) * 100)}%`);
    await p.touchscreen.tap(w.x + w.width * 0.5, y);
    await p.waitForTimeout(250);
    ok(Math.abs((await at()) - 0.5) < 0.06, `um toque no meio da barra deixou a música em ${Math.round((await at()) * 100)}%`);
    await g.swipe(w.x + w.width * 0.5, y, w.x + w.width * 0.2, y + 8, { hold: 60 });
    await p.waitForTimeout(250);
    ok(Math.abs((await at()) - 0.2) < 0.06, `um arrasto até 20% deixou a música em ${Math.round((await at()) * 100)}%`);
  });

  await step('na barra, um segundo dedo que encosta não atrapalha o arrasto do primeiro', async () => {
    const w = await p.locator('#fx-seek').boundingBox();
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, ...on) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: on.map(([id, k]) => ({ id, x: w.x + w.width * k, y: w.y + w.height / 2 })) });
    const at = () => js(() => V.player.time() / V.player.duration());
    await touch('touchStart', [1, 0.3]);
    for (const k of [0.35, 0.4, 0.45]) await touch('touchMove', [1, k]);
    // O segundo encosta e sai. Pela porta de depuração os dedos só saem todos juntos: este é feito na página.
    await js((x) => {
      const el = document.querySelector('#fx-seek');
      const y = el.getBoundingClientRect().top + 10;
      for (const n of ['pointerdown', 'pointermove', 'pointerup']) el.dispatchEvent(new PointerEvent(n, { bubbles: true, cancelable: true, pointerId: 99, pointerType: 'touch', isPrimary: false, clientX: x, clientY: y }));
    }, w.x + w.width * 0.92);
    ok((await at()) < 0.35, `o segundo dedo levou a música para ${Math.round((await at()) * 100)}% no meio do arrasto`);
    for (const k of [0.5, 0.55, 0.6]) await touch('touchMove', [1, k]);
    await touch('touchEnd');
    await p.waitForTimeout(250);
    ok(Math.abs((await at()) - 0.6) < 0.06, `o arrasto até 60% deixou a música em ${Math.round((await at()) * 100)}%`);
    await js(() => V.player.seek(2)); // perto do fim, ela acabaria no meio das próximas etapas
  });

  await step('um toque fora do menu ⋯ só o fecha: a barra e o disco que estão ali não fazem nada', async () => {
    // Logo depois do arrasto rápido pelo CDP, o Chromium pode entregar o toque no menu sem gerar o clique.
    // Separe os dois gestos antes de abrir o menu. O toque que o fecha continua logo em seguida.
    await p.waitForTimeout(350);
    const now = () => js(() => ({ at: V.player.time(), id: V.player.current, menu: !!document.querySelector('#layer .menu'), idle: document.querySelector('#fx').classList.contains('idle') }));
    for (const sel of ['#fx-seek', '#fx-deck']) {
      await p.locator('#fx-menu').tap();
      await p.waitForSelector('#layer .menu');
      await p.waitForTimeout(200); // o menu só ouve os toques fora depois do que o abriu
      const spot = await js((sel) => {
        const [r, m] = [sel, '#layer .menu'].map((s) => document.querySelector(s).getBoundingClientRect());
        // Com o CD de 248 px, o menu deixa só 17 px livres à esquerda. Toque na borda, no meio do disco.
        const middle = r.top + r.height / 2;
        if (sel === '#fx-deck' && r.left + 8 < m.left - 6) return [r.left + 8, middle];
        for (let y = r.top + 4; y < r.bottom - 4; y += 4) for (const fx of [0.85, 0.12]) {
          const x = r.left + r.width * fx;
          if (x < m.left - 6 || x > m.right + 6 || y < m.top - 6 || y > m.bottom + 6) return [x, y];
        }
        return null;
      }, sel);
      ok(spot, `o menu cobriu ${sel} por inteiro`);
      const was = await now();
      await p.touchscreen.tap(...spot);
      await p.waitForTimeout(350);
      const is = await now();
      ok(!is.menu && is.id === was.id && is.at - was.at < 3 && is.at >= was.at && !is.idle, `o toque em ${sel} fez mais do que fechar o menu: ${JSON.stringify([was, is])}`);
    }
  });

  await step('puxar os controles abre "A seguir"; puxar a lista para baixo, do começo dela, fecha; Voltar, uma camada por vez', async () => {
    const r = await p.locator('.fx-ctl').boundingBox();
    await g.swipe(180, r.y + 30, 184, r.y - 80);
    await calm(g);
    ok((await state(g)).open, 'puxar os controles para cima devia abrir a lista');
    await g.shot('fluxo celular a seguir');
    const k = await p.locator('#fx-cards').boundingBox();
    await g.swipe(180, k.y + 60, 180, k.y + 200);
    await calm(g);
    ok(!(await state(g)).open, 'com a lista no começo, puxar para baixo devia fechar');
    await p.locator('#fx-queue').tap();
    await calm(g);
    ok((await state(g)).open, 'o botão devia abrir a lista');
    await g.back();
    let s = await state(g);
    ok(s.on && !s.open, 'Voltar devia fechar só a lista: ' + JSON.stringify(s));
    // Com um teclado no Android, a tecla e o Voltar chegam juntos: só uma coisa fecha. Aqui, a lista por cima de um encarte.
    await p.locator('#fx-books').tap();
    await p.locator('.cd-actions [data-book="open"]').tap();
    await p.keyboard.press('q');
    await calm(g);
    ok((await state(g)).open && !(await p.locator('#fx-book').isVisible()), 'a lista no lugar do encarte');
    await p.keyboard.press('Escape');
    await calm(g);
    ok(!(await state(g)).open && (await p.locator('.cd-leaf').isVisible()), 'Esc devia fechar só a lista');
    ok(await js(() => document.activeElement.id === 'fx-back'), 'o foco na seta do encarte: ' + (await js(() => document.activeElement.id)));
    await p.keyboard.press('Escape');
    await p.waitForTimeout(400);
    s = await state(g);
    ok(s.on && !(await p.locator('#cd-body .cd-leaf').count()) && (await p.locator('.cd-name').isVisible()), 'Esc de novo devia fechar só o encarte: ' + JSON.stringify(s));
  });

  await step('o mini player: a capa e o nome abrem Tocando, o verso abre a letra, e ⏸ ⏭ funcionam ali', async () => {
    ok((await seen(g)).slice(-4).join('|') === ['Abrir Tocando', await p.textContent('#fx-verso'), 'Pausar', 'Próxima'].join('|'), 'o que há no mini player: ' + (await seen(g)).join(' | '));
    await p.locator('#fx-play').tap();
    await until(() => !V.player.isPlaying(), null, '⏸ pausar');
    ok(await p.locator('#fx-book').isVisible(), 'pausar saiu da Coleção');
    await p.locator('#fx-play').tap();
    await g.playing();
    // O traço de progresso é fino demais para o dedo: ali ele só mostra, e tocar nele é tocar no verso, que o cobre.
    await js(() => V.player.seek(6));
    const w = await p.locator('#fx-seek').boundingBox();
    await p.touchscreen.tap(w.x + w.width * 0.85, w.y + w.height / 2);
    await calm(g);
    ok((await state(g)).whole, 'o verso devia abrir a letra inteira');
    ok(await js(() => V.player.time() / V.player.duration() < 0.6), 'o dedo no traço fino mudou a música de lugar: ' + (await js(() => V.player.time() / V.player.duration())));
    await g.back();
    ok(!(await state(g)).whole && (await p.locator('#fx-book').isVisible()), 'Voltar devolve a Coleção');
    await p.touchscreen.tap(...(await js(() => { const r = document.querySelector('#fx-title').getBoundingClientRect(); return [r.left + Math.min(30, r.width / 2), r.top + r.height / 2]; })));
    await calm(g);
    ok((await state(g)).visual === 'tocando', 'o nome da música devia abrir Tocando');
    await g.back();
    ok((await state(g)).on && (await p.locator('#fx-book').isVisible()), 'Voltar devolve ao lugar de onde a pessoa veio');
    // Logo depois de um Voltar, com o mini player ainda deslizando para o lugar dele, o nome já responde.
    const quick = await js(async () => {
      document.querySelector('#fx-verso').click();
      await new Promise((r) => setTimeout(r, 600));
      V.ui.goBack();
      const moves = ['#fx-deck', '.fx-type'].flatMap((x) => document.querySelector(x).getAnimations());
      for (const a of moves) (a.pause(), (a.currentTime = 400)); // de 440 ms: quase no lugar
      const r = document.querySelector('#fx-title').getBoundingClientRect();
      const el = document.elementFromPoint(r.left + Math.min(30, r.width / 2), r.top + r.height / 2);
      el.click();
      return { moves: moves.length, on: el.className || el.id, visual: V.fluxo.state().visual };
    });
    ok(quick.moves === 2 && quick.visual === 'tocando', 'o nome da música, no meio do movimento: ' + JSON.stringify(quick));
    await calm(g);
    await g.back();
    await p.locator('#fx-visual').tap();
  });

  await step('letra inteira: a tela não apaga enquanto toca; Voltar fecha só a letra', async () => {
    await until(() => V.fluxo.state().lyrics, null, 'a letra');
    await p.locator('#fx-lyr').tap();
    await calm(g);
    ok((await state(g)).whole, 'o verso devia abrir a letra inteira');
    const can = await js(() => ('wakeLock' in navigator ? navigator.wakeLock.request('screen').then((l) => (l.release(), true), () => false) : false));
    ok(!can || (await state(g)).awake, 'com a letra inteira e tocando, a tela não devia apagar');
    await g.back();
    const s = await state(g);
    ok(s.on && !s.whole && !s.awake, 'Voltar devia fechar a letra e soltar a tela: ' + JSON.stringify(s));
  });

  await step('tocar no disco deixa só a música; no descanso, os três botões funcionam e nada escondido responde', async () => {
    const [x, y] = await cover();
    await p.touchscreen.tap(x, y);
    await p.waitForTimeout(300);
    ok((await state(g)).idle, 'tocar no disco devia deixar só a música');
    await p.waitForTimeout(900);
    await g.shot('fluxo celular descanso');
    await p.touchscreen.tap(x, y);
    await p.waitForTimeout(300);
    ok(!(await state(g)).idle, 'tocar de novo devia trazer os controles');
    await until(() => V.fluxo.state().idle, null, 'os controles saírem depois de 10 s', 25000);
    const was = await title(g);
    await p.locator('#fx-next').tap();
    await until((x) => document.querySelector('#fx-title').dataset.text !== x, was, '“Próxima” funcionar no descanso', 2000);
    await p.waitForTimeout(200);
    ok((await state(g)).idle, 'usar os botões que ficam à vista não devia trazer o resto');
    // O toque que acorda não aciona o que apareceu debaixo do dedo.
    for (const sel of ['#fx-queue', '#fx-books', '#fx-like']) {
      const r = await p.locator(sel).boundingBox();
      const now = await title(g);
      await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
      await p.waitForTimeout(400);
      const s = await state(g);
      ok(!s.idle && !s.open && s.visual === 'tocando' && (await title(g)) === now && !(await js(() => V.lib.tracks.get(V.player.current).liked)), `o toque que acorda acionou ${sel}: ` + JSON.stringify(s));
      await p.touchscreen.tap(...(await cover()));
      await until(() => V.fluxo.state().idle, null, 'de volta ao descanso');
    }
    // O clique atrasado desse toque também não vale; o próximo toque, sim.
    const late = await js(async () => {
      const b = document.querySelector('#fx-queue');
      const ev = (el, n) => el.dispatchEvent(new PointerEvent(n, { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, detail: n === 'click' ? 1 : 0 }));
      ev(document.querySelector('#fx-stage'), 'pointerdown');
      ev(document.querySelector('#fx-stage'), 'pointerup');
      await new Promise((r) => setTimeout(r, 120));
      const woke = !V.fluxo.state().idle;
      ev(b, 'click');
      const same = !V.fluxo.state().open;
      for (const n of ['pointerdown', 'pointerup', 'click']) ev(b, n);
      return { woke, same, then: V.fluxo.state().open };
    });
    ok(late.woke && late.same && late.then, 'clique atrasado: ' + JSON.stringify(late));
    await calm(g);
    await g.back();
  });

  await step('uma playlist nova pelo Procurar, com o dedo, e o Voltar até sair do Modo CD', async () => {
    await js(() => V.player.pause());
    await p.locator('#fx-search').tap();
    await p.waitForSelector('.cd-find');
    ok(await js(() => !document.activeElement.matches('input')), 'o teclado do celular não devia subir sozinho');
    await p.locator('.cd-find [data-tab="playlist"]').tap();
    await p.locator('.cd-find .fx-card', { hasText: 'Nova playlist' }).tap();
    await p.waitForSelector('.dlg.montar');
    await until(() => document.querySelectorAll('#mt-a .mt-r').length > 3, null, 'as sugestões aparecerem');
    for (const i of [0, 1]) await p.locator('#mt-a .mt-r').nth(i).tap();
    await p.locator('[data-mt="done"]').tap();
    await until(() => !!document.querySelector('#fx.inside') && document.querySelectorAll('.cd-row').length === 2, null, 'o encarte da playlist nova abrir, com as duas');
    await p.waitForTimeout(300);
    await p.setViewportSize({ width: height, height: width });
    await p.waitForTimeout(400);
    await g.shot('fluxo celular deitado');
    ok(await js(() => { const r = document.querySelector('.cd-row').getBoundingClientRect(); return r.height > 20 && r.bottom < innerHeight; }), 'deitado, as faixas ficam à vista');
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(400);
    await g.back();
    let s = await state(g);
    ok(s.on && s.visual === 'tocando' && !(await p.locator('.cd-leaf').isVisible()), 'Voltar devia fechar o encarte e devolver Tocando, de onde a pessoa veio: ' + JSON.stringify(s));
    await g.back();
    s = await state(g);
    ok(!s.on && (await js(() => !document.querySelector('#app').inert)), 'com tudo fechado, Voltar devia sair do Modo CD: ' + JSON.stringify(s));
  });
  await g.close();
}

// Os blocos visíveis não se sobrepõem nem saem da tela; o disco é redondo e não some; a caixa e o nome do CD também.
const measure = () => {
  const fx = document.querySelector('#fx');
  const bad = [];
  const cross = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5;
  const out = (r) => r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1;
  // Sem a margem de dentro, que no celular aumenta só a área do dedo.
  const box = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return { left: r.left, right: r.right, width: r.width, height: r.height, top: r.top + parseFloat(s.paddingTop), bottom: r.bottom - parseFloat(s.paddingBottom) }; };
  const seen = (els) => els.map(([n, e]) => [n, e && box(e), e]).filter(([, r, e]) => r && r.width && r.height && e.offsetParent && getComputedStyle(e).visibility !== 'hidden');
  const check = (list) =>
    list.forEach(([n, r], i) => {
      if (out(r)) bad.push(`${n} fora da tela`);
      for (const [m, q] of list.slice(i + 1)) if (cross(r, q)) bad.push(`${n} × ${m}`);
    });
  const mini = fx.classList.contains('folio') || fx.classList.contains('open');
  const $ = (s) => [s, fx.querySelector(s)];
  // No mini player, a capa e o nome são um botão só, que cobre os dois.
  const blocks = ['.fx-top', '#cd-only', '.cd-case[data-offset="0"]', '.cd-name', '.cd-actions', '.cd-leaf', '#fx-cards', ...(mini ? ['.cd-now', '.fx-ctl'] : ['#fx-deck', '#fx-title', '#fx-sub', '#fx-lyr', '#fx-none', '#fx-all', '#fx-seek', '.fx-times', '.fx-ctl'])];
  const parts = seen(blocks.map($));
  // No meio do alto, a etiqueta da estante fica na mesma fileira das abas e dos botões.
  const top = [...fx.querySelectorAll('.fx-top button, .fx-top h2, .fx-top p')];
  check(parts.filter(([n]) => n !== '#cd-only' && n !== '.fx-top'));
  check(seen([...top, fx.querySelector('#cd-only')].map((b) => ['no alto, ' + (b.id || b.dataset.book || b.className), b])));
  check(seen([...fx.querySelectorAll('.fx-top button, .fx-ctl button, .cd-actions button, .cd-leaf footer button, .cd-heading button, .cd-empty button, #fx-verso, .cd-now')].map((b) => ['botão ' + (b.id || b.dataset.book || b.textContent), b])));
  const deck = !mini && parts.find(([n]) => n === '#fx-deck');
  if (deck && Math.abs(deck[1].width - deck[1].height) > 2) bad.push('o disco não está redondo');
  if (deck && deck[1].height < 90) bad.push(`disco pequeno demais (${Math.round(deck[1].height)}px)`);
  // O visor passa da borda de baixo do disco: não encosta no texto, não sai da tela, e o que está escrito nele cabe.
  const [vis] = deck ? seen([$('#fx-visor')]) : [];
  if (vis) {
    const r = vis[2].getBoundingClientRect(), label = deck[1].top + deck[1].height * .865;
    if (out(r)) bad.push('visor fora da tela');
    for (const [n, q] of parts) if (n !== '#fx-deck' && cross(r, q)) bad.push('visor × ' + n);
    if (r.top < label) bad.push(`o visor cobre o nome do artista no disco (${Math.round(label - r.top)}px)`);
    if (r.height < 44) bad.push(`visor baixo demais para o dedo (${Math.round(r.height)}px)`);
    for (const el of vis[2].querySelectorAll('.cd-readout, #cd-matrix')) if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) bad.push(`não coube no visor: ${el.id || el.className} (${el.scrollWidth}×${el.scrollHeight} em ${el.clientWidth}×${el.clientHeight})`);
  }
  const name = fx.querySelector('.cd-name h2');
  if (name?.offsetParent && name.firstChild.offsetHeight > name.clientHeight + 1) bad.push('o nome do CD não coube');
  // A fileira do alto é uma só.
  const line = seen(top.map((b) => ['', b])).map(([, r]) => (r.top + r.bottom) / 2);
  if (Math.max(...line) - Math.min(...line) > 6) bad.push('o alto em mais de uma fileira');
  if (document.documentElement.scrollWidth > innerWidth) bad.push('rolagem lateral');
  return bad;
};
const legend = () => {
  V.fluxo.menu(document.querySelector('#fx-menu'));
  [...document.querySelectorAll('#layer .menu button')].find((b) => /a letra$/.test(b.textContent.trim())).click();
};
const LONG = 'Uma playlist com um nome bem comprido para caber em qualquer tela';
const BAND = 'Orquestra Popular da Enseada do Vento Norte';

// Com "reduzir movimento" ligado: nada se anima e cada estado já nasce no lugar.
async function telas(label, touch, sizes) {
  const g = await palco(label, { viewport: { width: sizes[0][0], height: sizes[0][1] }, reducedMotion: 'reduce', ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const { p, js, until, step } = g;
  const tap = (sel) => (touch ? p.locator(sel).tap() : p.locator(sel).click());

  await step('com “reduzir movimento”, nada se anima ao abrir, ver "A seguir", a letra ou a Coleção, ou trocar de música', async () => {
    await js((name) => (window.__long = V.lib.createPlaylist(name, [...V.lib.tracks.keys()].slice(0, 9)).id), LONG);
    // Dois álbuns do mesmo artista, para a estante dele ter a etiqueta e o botão da ordem no alto.
    await js((band) => {
      for (const x of V.lib.tracks.values()) if (['Café Lunar', 'Maré Mansa'].includes(x.album)) Object.assign(x, { artists: [band], albumArtist: band });
      V.lib.changed();
      window.__band = [...V.lib.artists].find(([, a]) => a.name === band)[0];
    }, BAND);
    await g.album('Janela Aberta');
    await g.playing('Manhã de Domingo');
    const moving = () => js(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().duration > 50 && a.effect.target?.closest?.('#fx') && !a.effect.target.closest('.eq')).map((a) => a.effect.target.id || a.effect.target.className).join());
    const calm = async (what) => { const m = await moving(); ok(!m, `anima ao ${what}: ${m}`); };
    await js(() => V.fluxo.show(true));
    await calm('abrir');
    await js(() => V.fluxo.rio.rise(true));
    await calm('abrir "A seguir"');
    await js(() => V.fluxo.rio.rise(false));
    await until(() => V.fluxo.state().lyrics, null, 'a letra aparecer');
    await js(() => V.fluxo.setWhole(true));
    await calm('abrir a letra');
    await js(() => (V.fluxo.setWhole(false), V.fluxo.visual('encarte')));
    await calm('ir para a Coleção');
    await js(() => V.fluxo.encarte.pick('playlist:' + __long, false));
    await calm('passar de CD');
    await js(() => (V.fluxo.visual('tocando'), V.player.next()));
    await until(() => document.querySelector('#fx-title').dataset.text === 'Café na Varanda', null, 'a próxima entrar');
    await calm('trocar de música');
  });

  if (touch)
    await step('o equalizador cabe entre os tempos, sem tomar os 44 px da barra', async () => {
      await g.album('Janela Aberta');
      await until(() => V.fluxo.state().lyrics, null, 'a letra aparecer', 15000);
      await js(() => V.eq.commit(V.curvas.lines('curva suave = -3 0 0 -2 -1 0 +1 +1 -3 +2\nAna Lume | * | suave'), 'colar'));
      await until(() => document.querySelector('#fx-eq').offsetWidth > 0, null, 'a etiqueta da curva');
      const bad = [];
      for (const [width, height] of [[320, 780], [360, 780], [390, 780], [412, 780], [740, 360], [1360, 800]]) {
        await p.setViewportSize({ width, height });
        const r = await js(() => {
          const s = document.querySelector('#fx-eq span');
          const [a, e, b] = ['#fx-cur', '#fx-eq', '#fx-dur'].map((x) => document.querySelector(x).getBoundingClientRect());
          const bar = document.querySelector('#fx-seek').getBoundingClientRect();
          const x = e.left + e.width / 2;
          const hit = (y, sel) => !!document.elementFromPoint(x, y)?.closest(sel);
          const separate = Array.from({ length: 44 }, (_, dy) => dy).every((dy) => hit(bar.top + dy, '#fx-seek') && hit(e.top + dy, '#fx-eq'));
          return { name: s.textContent, cut: s.scrollWidth > s.clientWidth + 1, free: a.right <= e.left && e.right <= b.left && separate };
        });
        if (r.name !== 'suave' || r.cut || !r.free) bad.push(`${width}: ${JSON.stringify(r)}`);
      }
      ok(!bad.length, bad.join('\n      '));
      await js(() => V.eq.commit([], 'apagar'));
      await p.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    });

  const places = new Map(); // onde ficam o disco e a caixa em cada janela, para comparar com uma música sem letra
  const at = () => js(() => {
    const s = V.fluxo.state();
    if (s.open || s.whole || !!document.querySelector('#fx.inside')) return '';
    const sel = document.querySelector('#fx').classList.contains('folio') ? '.cd-case[data-offset="0"]' : '#fx-deck';
    const r = document.querySelector(sel).getBoundingClientRect();
    return sel[1] + [r.left, r.top, r.width, r.height].map(Math.round).join();
  });
  await step(`${sizes.length} formas de tela, em 10 estados cada: nada sobreposto, cortado ou fora, e o disco no mesmo lugar em todos os que o mostram`, async () => {
    await g.album('Janela Aberta');
    await until(() => V.fluxo.state().lyrics, null, 'a letra aparecer', 15000);
    await js(() => (V.player.pause(), V.player.seek(13)));
    // A estante com todos os CDs, sem a etiqueta.
    await js(() => (V.fluxo.encarte.pick('album:' + V.lib.albumOf.get(V.player.current), false), V.fluxo.visual('tocando')));
    const bad = [];
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await p.emulateMedia({ colorScheme: width % 20 ? 'light' : 'dark' });
      for (const [name, fn] of [
        ['letra', () => {}],
        ['letra escondida', legend],
        ['letra inteira', () => V.fluxo.setWhole(true)],
        ['A seguir', () => (V.fluxo.setWhole(false), V.fluxo.rio.rise(true))],
        ['Coleção', () => (V.fluxo.rio.rise(false), V.fluxo.visual('encarte'))],
        ['encarte, faixas', () => document.querySelector('.cd-actions [data-book=open]').click()],
        ['encarte, letra', () => document.querySelector('#cd-pages [data-book=lyrics]').click()],
        ['um nome comprido', () => V.fluxo.encarte.pick('playlist:' + __long, false)],
        ['um artista de nome comprido', () => V.fluxo.goTo({ v: 'artista', id: __band })],
        ['de volta a Tocando', () => (document.querySelector('#cd-only').click(), V.fluxo.visual('tocando'))],
      ]) {
        await js(fn);
        await p.waitForTimeout(90);
        const m = await js(measure);
        if (m.length) bad.push(`${width}×${height} ${name}: ${m.join(', ')}`);
        const now = await at();
        const key = `${width}×${height}${now[0]}`;
        if (now && !places.has(key)) places.set(key, now);
        // Um nome comprido desce a caixa só se a etiqueta entrar embaixo do alto, sem mudar o tamanho dela. Num celular muito
        // pequeno, em que não sobra altura, a caixa cede a da etiqueta.
        else if (now && name.endsWith('comprido')) {
          const [w, h] = [now, places.get(key)].map((x) => x.split(',').slice(2).map(Number));
          if (Math.max(h[0] - w[0], h[1] - w[1]) > (touch && height < 640 ? 50 : 0) || w[0] > h[0]) bad.push(`${width}×${height} ${name}: de ${places.get(key)} para ${now}`);
        } else if (now && now !== places.get(key)) bad.push(`${width}×${height} ${name}: de ${places.get(key)} para ${now}`);
        if (process.env.CAPTURAS) await g.shot(`tela ${width}x${height} ${name}`);
      }
      await js(legend); // mostra a letra de novo
      await until(() => V.fluxo.state().lyrics && !V.fluxo.state().open, null, 'voltar ao começo');
    }
    ok(!bad.length, bad.join(' | '));
  });

  await step('com uma música sem letra, o disco e a caixa ficam onde estavam', async () => {
    await g.album('Maré Mansa');
    await until(() => document.querySelector('#fx-title').dataset.text !== 'Manhã de Domingo' && !V.fluxo.state().lyrics, null, 'a música sem letra', 15000);
    await js(() => V.player.pause());
    const bad = [];
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      for (const v of ['tocando', 'encarte']) {
        await js((v) => V.fluxo.visual(v), v);
        if (v === 'encarte') await js(() => V.fluxo.encarte.pick('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Janela Aberta').id, false));
        await p.waitForTimeout(90);
        const now = await at();
        const was = places.get(`${width}×${height}${now[0]}`);
        if (now !== was) bad.push(`${width}×${height} ${v}: de ${was} para ${now}`);
        const m = await js(measure);
        if (m.length) bad.push(`${width}×${height} ${v}, sem letra: ${m.join(', ')}`);
      }
      await js(() => V.fluxo.visual('tocando'));
    }
    ok(!bad.length, bad.join(' | '));
  });

  await step('Procurar cabe em toda tela, com espaço para a lista', async () => {
    const bad = [];
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await js(() => V.fluxo.encarte.find('a'));
      await p.waitForTimeout(260);
      const r = await js(() => {
        const [d, l] = ['.cd-find', '.cd-results'].map((s) => document.querySelector(s).getBoundingClientRect());
        const free = [...document.querySelectorAll('.cd-find button, .cd-find input')].filter((b) => b.offsetParent && !b.closest('.cd-results')).map((b) => b.getBoundingClientRect());
        return { in: d.left >= -1 && d.top >= -1 && d.right <= innerWidth + 1 && d.bottom <= innerHeight + 1, list: Math.round(l.height), n: document.querySelectorAll('.cd-find .fx-card').length, out: free.filter((b) => b.right > d.right + 1 || b.left < d.left - 1).length };
      });
      if (!r.in || r.list < 120 || !r.n || r.out) bad.push(`${width}×${height}: ${JSON.stringify(r)}`);
      await js(() => V.ui.closeDialogs());
    }
    ok(!bad.length, bad.join(' | '));
  });

  await step('com o timer correndo, a fileira do alto cabe inteira', async () => {
    await g.album('Janela Aberta');
    await until(() => V.fluxo.state().lyrics, null, 'a letra aparecer', 15000);
    const bad = [];
    for (const nap of [45, 'end']) {
      await js((nap) => V.player.sleepIn(nap), nap);
      for (const [width, height = 760] of touch ? [[320], [340], [360], [412], [600], [640, 360], [800, 360]] : [[640], [800], [1000], [1247]]) {
        await p.setViewportSize({ width, height });
        for (const [name, fn] of [
          ['Tocando', () => V.fluxo.visual('tocando')],
          ['letra inteira', () => V.fluxo.setWhole(true)],
          ['A seguir', () => (V.fluxo.setWhole(false), V.fluxo.rio.rise(true))],
          ['Coleção', () => (V.fluxo.rio.rise(false), V.fluxo.encarte.pick('playlist:' + __long, false))],
          ['um artista de nome comprido', () => V.fluxo.goTo({ v: 'artista', id: __band })],
          ['encarte', () => document.querySelector('.cd-actions [data-book=open]').click()],
        ]) {
          await js(fn);
          await p.waitForTimeout(60);
          const m = (await js(measure)).filter((x) => /alto|fx-nap/.test(x));
          if (m.length || !(await p.locator('#fx-nap').isVisible())) bad.push(`${width}×${height} ${nap} ${name}: ${m.join(', ') || 'sem o timer'}`);
        }
      }
    }
    await js(() => V.player.sleepIn(0));
    await js(() => (document.querySelector('#cd-only').click(), V.fluxo.visual('tocando'), V.player.pause()));
    ok(!bad.length, bad.join(' | '));
  });

  await step('letra sem os tempos: o texto aparece embaixo do título; aberto inteiro, rola, e Esc fecha só ele', async () => {
    await p.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    await js(async () => {
      const x = [...V.lib.tracks.values()].find((x) => x.title === 'Bicicleta');
      await V.store.put('lyrics', { id: x.id, text: 'Primeira linha\nSegunda linha, um pouco mais comprida\n\nRefrão\n\n' + 'Mais uma linha\n'.repeat(40) });
      x.lyr = 1;
    });
    await g.album('Janela Aberta', 2);
    // A leitura no IndexedDB é assíncrona: a música chega antes da letra.
    await until(() => document.querySelector('#fx-title').dataset.text === 'Bicicleta' && document.querySelector('#fx-lyr').offsetHeight && document.querySelector('#fx-lyr').textContent.startsWith('Primeira linha'), null, 'a primeira linha da letra');
    ok(await js(() => document.querySelector('#fx-lyr').getBoundingClientRect().top >= document.querySelector('#fx-title').getBoundingClientRect().bottom - 1), 'o começo do texto devia ficar embaixo do título');
    await tap('#fx-lyr');
    await until(() => document.querySelector('#fx-all .plain')?.textContent.includes('Refrão') && document.querySelector('#fx-all').offsetHeight, null, 'o texto da letra à vista');
    ok(await js(() => { const a = document.querySelector('#fx-all'); return a.scrollHeight > a.clientHeight + 50; }), 'a letra comprida devia rolar');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(200);
    const s = await state(g);
    ok(s.on && !s.whole, 'Esc devia fechar só a letra: ' + JSON.stringify(s));
  });

  await step('biblioteca vazia: os dois lugares explicam o que falta, e o botão de adicionar cabe em toda tela', async () => {
    await js(() => (V.player.pause(), V.lib.clearAll()));
    await until(() => document.querySelector('#fx').classList.contains('quiet'), null, 'a bandeja ficar vazia');
    const bad = [];
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      for (const [v, button] of [['tocando', '#fx-none'], ['encarte', '.cd-empty .btn']]) {
        await js((v) => V.fluxo.visual(v), v);
        await p.waitForTimeout(60);
        const m = await js(measure);
        if (m.length || (await p.textContent(button)) !== 'Adicionar músicas' || !(await p.locator(button).isVisible())) bad.push(`${width}×${height} ${v}: ${m.join(', ') || 'sem o botão'}`);
      }
    }
    ok(!bad.length, bad.join(' | '));
  });
  await g.close();
}

async function disco() {
  const g = await t.open('disco', { ...t.devices[PHONE], viewport: { width: 390, height: 805 } });
  const { js, p, step, until } = g;
  await g.album('Janela Aberta');
  await g.playing('Manhã de Domingo');
  await js(() => V.fluxo.show(true, { instant: true }));
  await step('o CD acompanha a reprodução e a barra controla a posição', async () => {
    await p.locator('#fx-visual').tap();
    ok(await p.locator('#fx-deck > .fx-cd').isVisible(), 'botão ativa o CD');
    await until(() => document.querySelector('#fx-deck.playing'), null, 'visor de reprodução');
    const checkDisc = async on => {
      await until(playing => {
        const disc = document.querySelector('.fx-cd.exposed');
        const opacity = sel => +getComputedStyle(document.querySelector(sel)).opacity;
        return disc && disc.getAnimations({ subtree: true }).every(a => a.id === 'giro' || a.animationName === 'cd-sway')
          && opacity('.cd-ink') === (playing ? 0 : 1)
          && (playing ? opacity('.cd-arc') > .5 && opacity('.cd-trace') > .4
            : opacity('.cd-arc') === 0 && opacity('.cd-trace') === 0);
      }, on, 'partida ou frenagem do disco');
      ok(await js(playing => {
        const axis = getComputedStyle(document.querySelector('.cd-optic'), '::after');
        const parts = document.querySelectorAll('.fx-cd, .cd-trace, .fx-field, .fx-field i');
        const light = [...document.querySelectorAll('#fx-deck > .fx-cd .cd-optic, #fx-deck > .fx-cd .cd-light')].flatMap(el => el.getAnimations());
        const rotor = document.querySelector('.cd-rotor');
        return !!rotor.style.transform === playing && axis.opacity === (playing ? '1' : '0')
          && [...parts].every(el => getComputedStyle(el).transform === 'none' && !el.getAnimations().length)
          && light.length === 2 && light.every(a => a.playState === (playing ? 'running' : 'paused'));
      }, on), 'só o rótulo gira, a luz balança enquanto ele toca, e o fundo fica no lugar');
    };
    await checkDisc(true);
    const angle = () => js(() => getComputedStyle(document.querySelector('.cd-rotor')).transform);
    await until(a => getComputedStyle(document.querySelector('.cd-rotor')).transform !== a, await angle(), 'rotação visível');
    const light = await js(() => getComputedStyle(document.querySelector('.cd-light')).transform);
    await until(a => getComputedStyle(document.querySelector('.cd-light')).transform !== a, light, 'a luz andar no disco');
    // Na velocidade de leitura quem gira é o navegador: a página não acorda a cada quadro.
    await until(() => document.querySelector('.cd-rotor').getAnimations().some(a => a.id === 'giro'), null, 'a volta constante');
    const woke = await js(async () => {
      const raf = window.requestAnimationFrame;
      let n = 0;
      window.requestAnimationFrame = fn => (n++, raf(fn));
      await new Promise(r => setTimeout(r, 1000));
      window.requestAnimationFrame = raf;
      return n;
    });
    ok(woke < 16, 'com o disco girando, a página pediu ' + woke + ' quadros em um segundo');
    const time = await js(() => V.player.time());
    const pixels = () => js(() => {
      const c = document.querySelector('.cd-trace');
      const rgba = c.getContext('2d').getImageData(c.width / 2, 0, 1, c.height / 2).data;
      return Array.from(rgba).filter((_, i) => i % 4 === 3);
    });
    const profile = await pixels();
    ok(profile.some(a => a > 5), 'há tinta na exposição');
    await p.waitForTimeout(500);
    ok(JSON.stringify(profile) === JSON.stringify(await pixels()), 'traço estável durante a escuta');
    await checkDisc(true);
    ok(await js(t => V.player.time() > t, time), 'o disco acompanha áudio em progresso');
    await p.locator('#fx-play').tap();
    await until(() => !V.player.isPlaying(), null, 'pausa');
    await checkDisc(false);
    await p.locator('#fx-play').tap();
    await g.playing();
    await checkDisc(true);
    await p.locator('#fx-play').tap();
    await until(() => !V.player.isPlaying(), null, 'pausa antes da busca');
    await p.locator('#fx-seek').tap();
    await until(() => Math.abs(V.player.time() / V.player.duration() - .5) < .03, null, 'posição na metade da faixa');
    ok(await js(() => !V.player.isPlaying()), 'buscar não deve tirar da pausa');
  });
  await step('só o CD atual aparece e as teclas e o arrasto respeitam a fila manual', async () => {
    const deck = p.locator('#fx-deck');
    const next = p.locator('#fx-next');
    await js(() => V.player.playNext([[...V.lib.tracks.values()].find(t => t.title === 'Bicicleta').id]));
    ok(!await deck.locator('button:visible:not(.cd-display), .cover:visible').count(), 'o CD não deve exibir atalhos ou capas laterais');
    await next.tap();
    await g.playing('Bicicleta');
    await js(() => V.player.seek(6));
    const r = await deck.boundingBox();
    const y = r.y + r.height / 2;
    await g.swipe(r.x + r.width * .25, y, r.x + r.width * .75, y, { hold: 120 });
    await g.playing('Manhã de Domingo');
    ok(!(await state(g)).open && !(await state(g)).idle, 'o gesto mantém os controles à vista');
    await next.press('Enter');
    await g.playing('Café na Varanda');
    await p.locator('#fx-prev').tap();
    await g.playing('Manhã de Domingo');
  });
  await step('entrar e sair do descanso mantém o CD sozinho e os controles acessíveis', async () => {
    await p.locator('#fx-deck').tap();
    await until(() => V.fluxo.state().idle, null, 'entrar em descanso');
    ok(await p.locator('#fx-deck > .fx-cd').isVisible(), 'o disco continua visível');
    await p.locator('#fx-deck').tap();
    await until(() => !V.fluxo.state().idle, null, 'sair do descanso');
    ok(!await p.locator('#fx-deck button:visible:not(.cd-display), #fx-deck .cover:visible').count(), 'nenhuma prévia volta ao sair do descanso');
    for (const id of ['#fx-prev', '#fx-play', '#fx-next']) ok(await p.locator(id).isVisible(), 'controle ausente ' + id);
  });
  await step('cada CD tem sua impressão na caixa e na bandeja, sem perder a identidade durante o giro', async () => {
    const albums = await js(() => [...V.lib.albums.values()].filter(a => !a.loose).map(a => a.title));
    const inks = new Set(), exposures = new Set();
    for (const title of albums) {
      await g.album(title, 0);
      await g.playing();
      await until(name => {
        const label = document.querySelector('.fx-cd.exposed .cd-ink');
        return label?.textContent.includes(name) && getComputedStyle(label).opacity === '0';
      }, title, 'impressão de ' + title);
      const result = await js(async name => {
        const el = document.querySelector('.cd-ink canvas');
        const item = [...V.lib.albums.values()].find(a => a.title === name);
        const source = await V.rotulo.render(V.rotulo.edition(item, false));
        const arc = document.querySelector('.cd-arc');
        const pixels = arc.getContext('2d').getImageData(0, 0, arc.width, arc.height).data;
        const center = 4 * (arc.width * arc.height / 2 + arc.width / 2);
        return {
          same: source.toDataURL() === el.toDataURL(),
          print: V.u.hashId(el.toDataURL()), trace: V.u.hashId(document.querySelector('.cd-trace').toDataURL()),
          clear: pixels[center + 3] === 0,
          moving: pixels.some((v, i) => {
            const channel = i % 4;
            const opposite = pixels.length - 4 - (i - channel);
            return i < center && channel < 3 && Math.abs(v - pixels[opposite + channel]) > 8;
          })
        };
      }, title);
      ok(result.same && result.clear && result.moving, title + ' tem arte dos dois lados da navegação, centro livre e tinta fora de simetria');
      inks.add(result.print);
      exposures.add(result.trace);
    }
    ok(albums.length === 6 && inks.size === 6 && exposures.size === 6, 'os seis discos de exemplo devem ser diferentes');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await until(() => !document.querySelector('.cd-rotor').style.transform, null, 'reduzir movimento desliga o giro');
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    await until(() => !!document.querySelector('.cd-rotor').style.transform, null, 'reativar movimento');
    await p.locator('#fx-books').tap();
    await until(() => { const cd = document.querySelector('#fx-deck > .fx-cd'); return cd.offsetWidth > 40 && cd.offsetWidth < 50 && cd.querySelector('.cd-rotor').getAnimations().some(a => a.id === 'giro' && a.playState === 'running'); }, null, 'na Coleção, o disco continua girando no mini player');
    await p.locator('#fx-play').tap();
    await until(() => !document.querySelector('.cd-rotor').style.transform, null, 'pausado no mini player, ele para');
  });
  await g.close();
}

if (!part || ['uso', 'computador', 'celular'].includes(part)) {
  console.log('\nModo CD: Tocando, "A seguir", a letra inteira e o descanso');
  await Promise.all([part === 'celular' ? null : computador(), part === 'computador' ? null : celular()]);
}
if (!part || part === 'disco') await disco();
if (part === 'barra') await barra();
if (!part || ['telas', 'mouse', 'toque'].includes(part)) {
  console.log('\nModo CD em muitas formas de tela, e a barra da música');
  await Promise.all([
    ...(part ? [] : [barra()]),
    part === 'toque' ? null : telas('mouse', false, [[1366, 640], [1366, 560], [1250, 903], [800, 600], [1024, 768], [1920, 1080], [2560, 1080]]),
    part === 'mouse' ? null : telas('toque', true, [[390, 844], [320, 568], [340, 600], [360, 727], [412, 915], [600, 960], [820, 1180], [1180, 820], [640, 360], [740, 340], [915, 412]]),
  ]);
}
await t.done();
