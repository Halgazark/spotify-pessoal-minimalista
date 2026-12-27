// O Fluxo num Chromium de verdade: no computador (mouse e teclado) e num Android emulado (toques de verdade
// e o botão Voltar), ao mesmo tempo; depois, muitas formas de tela, a letra sem os tempos e a biblioteca vazia.
//
// Uso: node tests/fluxo.mjs [uso|telas|onda|disco]
//   uso    só o computador e o celular; telas, só as formas de tela; onda, só a onda da música (dá para rodar as
//          partes ao mesmo tempo). Sem nada, roda tudo.
// CAPTURAS=pasta guarda fotos; precisa do Playwright, como o e2e.mjs.
//
// Confere o palco (js/fluxo.js): arrastar a capa, letra inteira, descanso, tela inteira. E o rio (js/rio.js):
// abas, subir e recolher, abrir álbum, artista ou playlist ali mesmo, a fila, o teclado e o Voltar, uma camada
// por vez. E a onda da música, que fica guardada. Abrir e sair do Fluxo e a busca ficam no e2e.mjs; as contas da
// onda, no fluxo.test.mjs.

import { start, ok, PHONE } from './navegador.mjs';

const part = process.argv[2] || '';
if (part && !['uso', 'telas', 'onda', 'disco'].includes(part)) {
  console.error('Uso: node tests/fluxo.mjs [uso|telas|onda|disco]');
  process.exit(2);
}
const t = await start();
// Palco com a onda e o rio. A entrada nova pelo encarte tem sua própria suíte.
async function palco(...args) {
  const g = await t.open(...args);
  await g.js(() => { V.ui.settings.visual = 'tocando'; });
  return g;
}
// Numa janela com menos de 920 px de altura, do rio parado ficam só as abas (rio.js, low): aqui interessam os cartões também.
const TALL = { viewport: { width: 1360, height: 960 } };
const state = (g) => g.js(() => V.fluxo.state());
const title = (g) => g.js(() => document.querySelector('#fx-title').dataset.text);
const turns = (g, name, msg) => g.until((n) => document.querySelector('#fx-title').dataset.text === n, name, msg, 3000);
// Um movimento do rio ou da letra leva até 420 ms.
const calm = (g) => g.p.waitForTimeout(520);

async function computador() {
  const g = await palco('computador', TALL);
  const { p, js, until, step } = g;
  const cell = (text) => p.locator('.fx-cell', { hasText: text });
  const focus = () => js(() => { const a = document.activeElement; return a.id || a.className + ':' + (a.dataset.i ?? a.dataset.rio ?? a.dataset.act ?? ''); });
  const open = async (key) => (await js((k) => V.fluxo.openInto(k), key), await calm(g));
  const pl = await js(() => V.lib.createPlaylist('Pra dirigir', [...V.lib.tracks.keys()].slice(0, 9)).id);

  await step('› abre o álbum no rio; a música toca dentro dele; Esc fecha uma coisa por vez', async () => {
    await p.keyboard.press('v');
    await until(() => V.fluxo.on, null, 'o Fluxo abrir');
    await p.click('#fx-chip-albums');
    await cell('Janela Aberta').locator('.fx-side').click();
    await calm(g);
    let s = await state(g);
    ok(s.open && s.into.startsWith('album:') && s.cards === 3, '› devia abrir o álbum: ' + JSON.stringify(s));
    await p.locator('.fx-card', { hasText: 'Café na Varanda' }).click();
    await g.playing('Café na Varanda');
    ok(await js(() => V.player.ctx.src.type === 'album' && V.player.ctx.pos === 1), 'devia tocar no contexto do álbum');
    ok(await js(() => document.querySelector('.fx-card.on b').textContent === 'Café na Varanda'), 'a que toca devia ficar marcada');
    await cell('Bicicleta').locator('.fx-side').click();
    await p.waitForSelector('#layer .menu');
    const items = await p.locator('#layer .menu button').allInnerTexts();
    ok(!items.some((x) => /Selecionar/.test(x)), 'o menu não devia oferecer Selecionar: ' + items.join('|'));
    await p.keyboard.press('Escape');
    ok((await state(g)).into && !(await p.locator('#layer .menu').count()), 'Esc no menu devia fechar só o menu');
    await p.keyboard.press('Escape');
    await calm(g);
    s = await state(g);
    ok(!s.into && !s.open && s.on && s.tab === 'albums', 'Esc devia fechar o álbum e o rio que ele subiu: ' + JSON.stringify(s));
  });

  await step('o rio sobe pelo botão; aberto, clicar no álbum abre, Voltar devolve a lista e ▶ toca', async () => {
    await p.click('#fx-rise');
    await calm(g);
    ok((await state(g)).open && (await p.getAttribute('#fx-rise', 'aria-expanded')) === 'true', 'o botão devia subir o rio');
    await p.locator('.fx-card', { hasText: 'Maré Mansa' }).click();
    await until(() => (V.fluxo.state().into || '').startsWith('album:'), null, 'o álbum abrir');
    await g.shot('fluxo rio aberto');
    await p.click('[data-rio="back"]');
    const s = await state(g);
    ok(s.open && !s.into && s.cards === 6, 'Voltar devia devolver a lista: ' + JSON.stringify(s));
    await cell('Órbita Baixa').locator('.fx-side').click();
    await until(() => V.player.ctx && V.player.ctx.src.name === 'Órbita Baixa', null, '▶ tocar o álbum');
  });

  await step('teclado no rio: setas, Tab para o botão do cartão, Enter abre e Esc volta de onde veio', async () => {
    await p.focus('#fx-chip-albums');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowDown');
    ok(/fx-card.*:[45]$/.test(await focus()), '↓ devia ir para a linha de baixo: ' + (await focus()));
    await p.keyboard.press('Tab');
    ok(/fx-side/.test(await focus()), 'Tab devia ir para o botão do cartão: ' + (await focus()));
    await p.keyboard.press('Shift+Tab');
    await p.keyboard.press('ArrowUp');
    await p.keyboard.press('ArrowUp');
    ok((await focus()) === 'fx-chip-albums', '↑ na primeira linha devia voltar à aba: ' + (await focus()));
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('Enter');
    await until(() => V.fluxo.state().into && document.activeElement.matches('.fx-card[data-i="0"]'), null, 'Enter abrir o álbum com o foco na primeira música');
    await p.keyboard.press('Escape');
    ok(/fx-card.*:1$/.test(await focus()) && !(await state(g)).into, 'Esc devia voltar ao cartão de onde veio: ' + (await focus()));
    await p.keyboard.press('Escape');
    await calm(g);
    const s = await state(g);
    ok(s.on && !s.open, 'Esc de novo devia recolher o rio: ' + JSON.stringify(s));
    // com o foco no ⋯, as setas andam pelos cartões, e não na música
    await open('playlist:' + pl);
    const at = await js(() => (document.querySelectorAll('.fx-cell')[2].querySelector('.fx-side').focus(), V.player.time()));
    await p.keyboard.press('ArrowRight');
    ok((await focus()).endsWith(':3') && (await js(() => V.player.time())) - at < 3, 'seta no ⋯ devia ir ao próximo cartão: ' + (await focus()));
    await js(() => { V.fluxo.back(); V.fluxo.back(); });
    await calm(g);
  });

  await step('o artista e “Tocando de” abrem no rio, sem sair do Fluxo; clicar no alto recolhe', async () => {
    await p.locator('#fx-sub a[data-go="artista"]').first().click();
    await calm(g);
    let s = await state(g);
    ok(s.on && s.into && s.into.startsWith('artist:'), 'o artista devia abrir no rio: ' + JSON.stringify(s));
    await p.keyboard.press('Escape');
    await calm(g);
    await p.click('.fx-src');
    await calm(g);
    ok(((await state(g)).into || '').startsWith('album:'), '“Tocando de” devia abrir o álbum');
    await p.locator('#fx-stage').click({ position: { x: 300, y: 20 } });
    await calm(g);
    s = await state(g);
    ok(s.on && !s.open, 'clicar no alto devia recolher o rio: ' + JSON.stringify(s));
  });

  await step('a fila no rio: tirar uma, limpar e salvar como playlist', async () => {
    await js(() => V.player.addToQueue([...V.lib.tracks.keys()].slice(0, 2)));
    await p.click('#fx-chip-next');
    await until(() => document.querySelectorAll('.fx-tag').length === 2, null, 'as duas aparecerem com a marca');
    await p.locator('.fx-cell .fx-side[data-side="drop"]').first().click();
    await until(() => V.player.queue.length === 1 && document.querySelectorAll('.fx-tag').length === 1, null, '✕ tirar da fila');
    await p.click('#fx-rise');
    await calm(g);
    await p.locator('#fx-tools [data-act="q-clear"]').click();
    await until(() => !V.player.queue.length && !document.querySelector('#fx-tools [data-act="q-clear"]'), null, '“Limpar” esvaziar a fila');
    await p.locator('#fx-tools [data-act="q-save"]').click();
    await p.waitForSelector('#dlg-input');
    await p.keyboard.press('Escape');
    await until(() => !document.querySelector('.dlg'), null, 'Esc fechar só o diálogo');
    ok((await state(g)).open, 'o rio devia continuar aberto');
    await p.click('#fx-rise');
    await calm(g);
  });

  await step('+ da música, volume nos dois controles e uma playlist feita sem sair do Fluxo', async () => {
    await p.click('#fx-add');
    await p.waitForSelector('#layer .menu');
    ok((await p.locator('#layer .menu button', { hasText: 'Pra dirigir' }).count()) === 1, '+ devia listar as playlists');
    await p.keyboard.press('Escape');
    await js(() => { const v = document.querySelector('#fx-vol'); v.value = 40; v.dispatchEvent(new Event('input', { bubbles: true })); });
    ok(await js(() => Math.abs(V.player.volume - 0.4) < 0.01 && document.querySelector('#vol').value === '40'), 'o volume devia valer nos dois controles');
    await p.click('#fx-chip-playlists');
    await p.locator('.fx-card', { hasText: 'Nova playlist' }).click();
    await p.waitForSelector('.dlg.montar');
    await p.fill('#mt-name', 'Feita no Fluxo');
    await p.locator('#mt-a [data-mt="add"]').first().click();
    await p.click('[data-mt="done"]');
    await until(() => (V.fluxo.state().into || '').startsWith('playlist:'), null, 'a playlist nova abrir no rio');
    const s = await state(g);
    ok(s.on && s.open && s.cards === 1, 'depois de criar: ' + JSON.stringify(s));
    await js(() => { V.fluxo.back(); V.fluxo.back(); });
    await calm(g);
  });

  await step('no rio, o aleatório só liga o modo (com o foco nele); ▶ começa por qualquer uma', async () => {
    await open('playlist:' + pl);
    await until(() => !V.player.loading, null, 'a música acabar de abrir');
    const was = await js(() => ({ id: V.player.current, on: V.player.isPlaying() }));
    await p.locator('.fx-in-acts [data-act="shuffle-toggle"]').focus();
    await p.keyboard.press('Enter');
    await p.waitForTimeout(350);
    const r = await js(() => ({ id: V.player.current, on: V.player.isPlaying(), sh: V.player.shuffle, all: [...document.querySelectorAll('[data-act="shuffle-toggle"]')].every((b) => b.getAttribute('aria-pressed') === 'true') }));
    ok(r.sh && r.all && r.id === was.id && r.on === was.on, 'ligar o modo mexeu no que tocava: ' + JSON.stringify([was, r]));
    ok((await focus()).endsWith(':shuffle-toggle'), 'o foco devia continuar no botão: ' + (await focus()));
    // a playlist muda (outro aparelho, por exemplo) e o cabeçalho é redesenhado: o foco fica
    await js((id) => V.emit('playlists', { id }), pl);
    await p.waitForTimeout(200);
    ok((await focus()).endsWith(':shuffle-toggle'), 'ao redesenhar, o foco saiu do botão: ' + (await focus()));
    const first = new Set();
    for (let i = 0; i < 10; i++) {
      await js(() => { V.player.ctx.src = null; V.emit('state'); }); // como se tocasse outra coisa: no que está tocando, ▶ é a pausa (ordem.mjs)
      await p.click('.fx-in-acts [data-rio="play"]');
      first.add(await js(() => V.player.current));
    }
    ok(first.size > 1, 'com o aleatório ligado, ▶ sempre começou pela mesma');
    await js(() => { V.player.setShuffle(false); V.fluxo.back(); V.fluxo.back(); });
    await calm(g);
  });

  await step('“Curtidas” aberta no rio acompanha o que muda; subir e descer rápido não tira nada do lugar', async () => {
    await js(() => { for (const id of [...V.lib.tracks.keys()].slice(0, 3)) V.lib.toggleLike(id, true); });
    await open('liked');
    ok((await state(g)).cards === 3, 'deviam ser 3 curtidas: ' + JSON.stringify(await state(g)));
    await js(() => V.ui.like([...V.lib.tracks.keys()][0]));
    await until(() => V.fluxo.state().cards === 2, null, 'a descurtida sair da lista aberta');
    await js(() => { V.fluxo.back(); V.fluxo.back(); });
    await calm(g);
    const place = () => js(() => ['#fx-deck', '.fx-type', '#fx-wave', '.fx-ctl', '#fx-river'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round).join(); }).join(' '));
    // num computador ocupado, a animação passa do tempo previsto: vale a medida que se repete
    const still = async () => { for (let a = await place(), b; ; a = b) { await p.waitForTimeout(300); if ((b = await place()) === a) return a; } };
    const was = await still();
    await js(async () => { for (let i = 0; i < 6; i++) { V.fluxo.rio.rise(i % 2 === 0); await new Promise((r) => setTimeout(r, 90)); } });
    await p.waitForTimeout(650);
    const now = await still();
    ok(now === was, 'algo ficou fora do lugar: ' + was + ' → ' + now);
  });

  await step('a lista rola até a que começa a tocar, e só ela: o Fluxo não escorrega de lado', async () => {
    const where = () => js(() => { const c = document.querySelector('#fx-cards'); const on = document.activeElement.getBoundingClientRect(); const b = c.getBoundingClientRect(); return { fx: document.querySelector('#fx').scrollLeft, across: c.scrollLeft, down: c.scrollTop, seen: on.left >= b.left - 1 && on.right <= b.right + 1 && on.top >= b.top - 1 && on.bottom <= b.bottom + 1 }; });
    // vai ao último cartão e espera a lista, que rola devagar, chegar lá e parar
    const last = async () => {
      await p.locator('.fx-card').first().focus();
      await p.keyboard.press('End');
      let was = '';
      for (let i = 0; i < 30; i++) {
        await p.waitForTimeout(150);
        const s = await where();
        if (s.seen && JSON.stringify(s) === was) return;
        was = JSON.stringify(s);
      }
    };
    // embaixo, os cartões ficam em fila e a lista rola para o lado
    await js(() => V.fluxo.chip('mix'));
    await calm(g);
    await last();
    let s = await where();
    ok(s.fx === 0 && s.across > 0 && s.seen, 'com o rio embaixo: ' + JSON.stringify(s));
    // aberto, ela rola para baixo (15 músicas numa janela pequena, para não caber inteira)
    await p.setViewportSize({ width: 800, height: 600 });
    await open('playlist:' + (await js(() => V.lib.createPlaylist('Tudo', [...V.lib.tracks.keys()]).id)));
    for (let i = 0; i < 3; i++) {
      await p.click('[data-rio="play"]');
      await p.waitForTimeout(120);
      await last();
    }
    s = await where();
    ok(s.fx === 0 && s.down > 0 && s.seen, 'com o rio aberto: ' + JSON.stringify(s));
    await js(() => { V.fluxo.back(); V.fluxo.back(); });
    await p.setViewportSize(TALL.viewport);
    await calm(g);
  });

  const box = async () => { const c = await p.locator('#fx-deck').boundingBox(); return { x: c.x + c.width / 2, y: c.y + c.height / 2, w: c.width, c }; };
  await step('na busca do rio, Enter toca o que se acabou de escrever, e não o primeiro da busca de antes', async () => {
    await js(() => V.fluxo.chip('search', true));
    await p.waitForTimeout(200);
    await p.keyboard.type('trio', { delay: 30 });
    await until(() => document.querySelector('.fx-card b') && !/Varanda/.test(document.querySelector('.fx-card b').textContent), null, 'a primeira busca aparecer');
    await p.keyboard.press('Control+a');
    await p.keyboard.type('varanda', { delay: 15 });
    await p.keyboard.press('Enter'); // antes de a lista se redesenhar
    await g.playing('Café na Varanda');
    await p.fill('#fx-q', '');
    await js(() => V.fluxo.chip('next'));
    await calm(g);
  });

  await step('a música acaba com a onda ainda na mão: a que entra começa do começo', async () => {
    const w = await p.locator('#fx-wave').boundingBox();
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

  await step('arrastar a capa troca de música (longe ou num peteleco); na primeira, ela resiste e volta', async () => {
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
    ok(await js(() => !document.querySelector('.fx-under, .fx-fly') && !document.querySelector('.fx-cd').style.transform), 'sobraram capas da troca');
    await g.playing('Café na Varanda');
    await js(() => V.player.seek(6));
    await drag(w * 0.6);
    await turns(g, 'Manhã de Domingo', 'para a direita, a anterior, mesmo depois de 3 s');
    await p.waitForTimeout(450);
    await drag(w * 0.8);
    ok(await js(() => V.player.ctx.pos === 0 && !document.querySelector('.fx-cd').style.transform), 'na primeira, a capa devia voltar');
    await p.mouse.move(x, y);
    await p.mouse.down();
    for (const d of [-14, -34, -58, -80]) await p.mouse.move(x + d, y);
    await p.mouse.up();
    await p.waitForTimeout(150);
    await turns(g, 'Café na Varanda', 'um peteleco devia trocar');
    await p.waitForTimeout(500);
    // um clique que começa na borda da capa e solta fora não deixa o arraste preso
    await p.mouse.move(c.x + c.width - 3, y);
    await p.mouse.down();
    await p.mouse.move(c.x + c.width + 3, y);
    await p.mouse.up();
    await drag(-w * 0.6);
    await turns(g, 'Bicicleta', 'depois do clique solto fora, arrastar parou de funcionar');
    await p.waitForTimeout(400);
  });

  await step('a letra, embaixo da capa e do título: um verso leva até ele, rolar pausa o acompanhamento, “Letra” esconde e mostra', async () => {
    await g.album('Janela Aberta');
    await g.playing('Manhã de Domingo');
    await until(() => V.fluxo.state().lyrics, null, 'a letra aparecer');
    await calm(g);
    let s = await state(g);
    ok(!s.whole && (await js(() => document.querySelector('#fx-all').hidden && document.querySelector('#fx-lyr .v-now').offsetHeight > 0 && document.querySelector('#fx-river').offsetHeight > 0)), 'um verso com o rio à vista: ' + JSON.stringify(s));
    const order = await js(() => ['#fx-deck', '#fx-title', '#fx-sub', '#fx-lyr'].map((s) => document.querySelector(s).getBoundingClientRect()).map((r) => [Math.round(r.top), Math.round(r.bottom)]));
    ok(order.every((r, i) => !i || r[0] >= order[i - 1][1] - 1), 'capa, título, artista e letra, um embaixo do outro: ' + JSON.stringify(order));
    await p.click('#fx-lyr');
    await calm(g);
    ok(await p.locator('#fx-all .ln').count() === 8, 'a letra inteira tem oito versos');
    await p.locator('#fx-all .ln').nth(5).click();
    await until(() => document.querySelector('#fx-all .ln.on')?.dataset.i === '5', null, 'o verso clicado ser o cantado', 3000);
    await p.waitForTimeout(650);
    // No alto da caixa, ou mais embaixo se a letra já chegou ao fim: ela termina logo acima da onda, sem sobrar um vão.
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
    await p.click('#fx-lyr-all');
    await calm(g);
    const art = () => js(() => { const r = document.querySelector('#fx-deck').getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round).join(); });
    const cover = await art();
    for (const on of [false, true]) {
      await p.click('#fx-lyr-btn');
      await calm(g);
      s = await state(g);
      ok(s.lyrics === on && (await js(() => document.querySelector('#fx-lyr-btn').getAttribute('aria-pressed'))) === String(on), `“Letra” devia ${on ? 'mostrar' : 'esconder'} a letra: ` + JSON.stringify(s));
      ok((await art()) === cover, 'a capa devia ficar no mesmo lugar: ' + (await art()));
    }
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

  await step('F ocupa a tela inteira; sair do Fluxo sai dela', async () => {
    await p.keyboard.press('f');
    await until(() => !!document.fullscreenElement && document.querySelector('#fx-screen').getAttribute('aria-pressed') === 'true', null, 'F pôr em tela inteira');
    await p.keyboard.press('v');
    await until(() => !document.fullscreenElement && !V.fluxo.on, null, 'sair do Fluxo sair da tela inteira');
  });

  await step('a biblioteca esvazia com uma playlist aberta: o rio desce e convida a adicionar músicas', async () => {
    await js(() => (V.player.pause(), V.fluxo.show(true)));
    await open('playlist:' + pl);
    await js(() => V.lib.clearAll());
    await until(() => { const s = V.fluxo.state(); return !s.open && !s.into && document.querySelector('.fx-start'); }, null, 'o rio descer com os botões de adicionar');
  });
  await g.close();
}

// A onda de verdade: a da próxima já vai ficando pronta, e todas ficam guardadas no aparelho.
async function onda() {
  const g = await palco('a onda', TALL);
  const { p, js, until, step } = g;
  const count = () => {
    window.__dec = 0; // quantos arquivos esta página decodificou
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (...a) { return window.__dec++, decode.apply(this, a); };
  };
  await js(count);
  await p.addInitScript(count);
  const real = (msg, ms = 20000) => until(() => V.fluxo.state().wave === 'arquivo', null, msg, ms);
  const saved = (title) => until(async (title) => !!(await V.store.kv('onda:' + [...V.lib.tracks.values()].find((x) => x.title === title).id, null)), title, `a onda de “${title}” ficar guardada`, 20000);

  await step('com a onda de uma pronta, a da próxima já é preparada: ao pular, aparece na hora', async () => {
    await g.album('Janela Aberta');
    await g.playing('Manhã de Domingo');
    await js(() => V.fluxo.setLayout('fluxo')); // a interface escolhida: volta depois de recarregar
    await real('a onda da primeira música');
    await saved('Café na Varanda');
    ok(await js(async () => {
      const item = await V.store.kv('onda:' + V.player.current, null);
      if (!item || item.d.length !== 480 || 'p' in item) return false;
      await V.store.setKv('onda:' + V.player.current, { ...item, p: new Uint8Array(6) });
      return true;
    }), 'novas ondas sem análise extra');
    const ms = await js(() => new Promise((res) => {
      const at = performance.now();
      const look = () => (V.fluxo.state().wave === 'arquivo' || performance.now() - at > 5000 ? res(performance.now() - at) : setTimeout(look, 10));
      V.player.next();
      look();
    }));
    ok(ms < 300, `a onda da próxima demorou ${Math.round(ms)} ms`);
  });

  await step('de novo, ou depois de recarregar, ela vem do aparelho, sem abrir o arquivo outra vez', async () => {
    await saved('Bicicleta');
    await p.reload();
    await p.waitForSelector('html.ready');
    await real('a onda da música em que parou', 3000);
    await p.waitForTimeout(900);
    ok((await js(() => window.__dec)) === 0, 'decodificou de novo um arquivo que já tinha a onda guardada');
  });

  await step('com a tela apagada não gasta a bateria com isso: a onda vem quando a tela acende', async () => {
    const dark = (on) => js((on) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => on }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    await dark(true);
    await g.album('Maré Mansa');
    await g.playing();
    await p.waitForTimeout(1200);
    ok((await js(() => window.__dec)) === 0 && (await state(g)).wave === 'regular', 'com a tela apagada, decodificou a música');
    await dark(false);
    await real('a onda, com a tela acesa');
  });

  await step('mudando o que vem a seguir, a onda da nova próxima também fica pronta', async () => {
    const id = await js(() => (V.player.moveAhead(1, 0), V.player.peek(1)));
    await until(async (id) => !!(await V.store.kv('onda:' + id, null)), id, 'a onda da nova próxima ficar guardada', 20000);
  });

  await step('a onda sai do aparelho junto com a música, e todas com a biblioteca', async () => {
    const left = () => js(async () => (await V.store.range('kv', 'onda:', 'onda:\uffff')).map((x) => x.k.slice(5)));
    const id = await js(() => [...V.lib.tracks.values()].find((x) => x.title === 'Bicicleta').id);
    ok((await left()).includes(id), 'a onda devia estar guardada');
    await js((id) => V.lib.removeTracks([id]), id);
    await until(async (id) => !(await V.store.kv('onda:' + id, null)), id, 'a onda da música removida sair');
    ok((await left()).length >= 3, 'as das outras músicas deviam ficar');
    await js(() => (V.player.pause(), V.lib.clearAll()));
    ok(!(await left()).length, 'limpar a biblioteca devia levar todas');
  });
  await g.close();
}

async function celular() {
  const middle = async (p) => { const c = await p.locator('#fx-deck').boundingBox(); return [c.x + c.width / 2, c.y + c.height / 2]; };
  const z = await palco('celular', PHONE);
  await z.step('sem nada tocando, um toque na capa não esconde os controles', async () => {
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

  await step('arrastar a capa com o dedo vai à próxima e à anterior', async () => {
    await js(() => V.lib.createPlaylist('Pra dirigir', [...V.lib.tracks.keys()].slice(0, 9)));
    await g.album('Janela Aberta');
    await g.playing('Manhã de Domingo');
    await p.locator('#bar-title').tap();
    await p.locator('#np [data-act="fluxo"]').tap();
    await until(() => V.fluxo.on && V.fluxo.state().lyrics, null, 'o Fluxo abrir com a letra');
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

  await step('na onda: deslizar para cima não pula a música, um toque e um arrasto de lado, sim', async () => {
    const w = await p.locator('#fx-wave').boundingBox();
    const y = w.y + w.height / 2;
    const at = () => js(() => V.player.time() / V.player.duration());
    const was = await at();
    await g.swipe(w.x + w.width * 0.8, y, w.x + w.width * 0.8 + 6, y - 190, { steps: 12 });
    await p.waitForTimeout(250);
    ok((await at()) - was < 0.1, `deslizar para cima levou a música de ${Math.round(was * 100)}% para ${Math.round((await at()) * 100)}%`);
    await p.touchscreen.tap(w.x + w.width * 0.5, y);
    await p.waitForTimeout(250);
    ok(Math.abs((await at()) - 0.5) < 0.06, `um toque no meio da onda deixou a música em ${Math.round((await at()) * 100)}%`);
    await g.swipe(w.x + w.width * 0.5, y, w.x + w.width * 0.2, y + 8, { hold: 60 });
    await p.waitForTimeout(250);
    ok(Math.abs((await at()) - 0.2) < 0.06, `um arrasto até 20% deixou a música em ${Math.round((await at()) * 100)}%`);
  });

  await step('na onda, um segundo dedo que encosta não atrapalha o arrasto do primeiro', async () => {
    const w = await p.locator('#fx-wave').boundingBox();
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, ...on) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: on.map(([id, k]) => ({ id, x: w.x + w.width * k, y: w.y + w.height / 2 })) });
    const at = () => js(() => V.player.time() / V.player.duration());
    await touch('touchStart', [1, 0.3]);
    for (const k of [0.35, 0.4, 0.45]) await touch('touchMove', [1, k]);
    // O segundo encosta e sai. Pela porta de depuração os dedos só saem todos juntos: este é feito na página.
    await js((x) => {
      const el = document.querySelector('#fx-wave');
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

  await step('um toque fora do menu ⋯ só o fecha: a onda e a capa que estão ali não fazem nada', async () => {
    // Logo depois do arrasto rápido pelo CDP, o Chromium pode entregar o toque no menu sem gerar o clique.
    // Separe os dois gestos antes de abrir o menu. O toque que o fecha continua logo em seguida.
    await p.waitForTimeout(350);
    const now = () => js(() => ({ at: V.player.time(), id: V.player.current, menu: !!document.querySelector('#layer .menu'), idle: document.querySelector('#fx').classList.contains('idle') }));
    for (const sel of ['#fx-wave', '#fx-deck']) {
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

  await step('puxar o rio abre; Voltar fecha uma camada por vez; no começo da lista, puxar recolhe', async () => {
    const r = await p.locator('#fx-river').boundingBox();
    await g.swipe(200, r.y + 40, 205, r.y - 60);
    await calm(g);
    ok((await state(g)).open, 'puxar para cima devia abrir o rio');
    await js(() => V.fluxo.chip('playlists'));
    await p.locator('.fx-card', { hasText: 'Pra dirigir' }).tap();
    await until(() => (V.fluxo.state().into || '').startsWith('playlist:'), null, 'tocar na playlist abrir as músicas');
    await g.shot('fluxo celular playlist');
    await g.back();
    let s = await state(g);
    ok(s.on && s.open && !s.into, 'Voltar devia fechar só a playlist: ' + JSON.stringify(s));
    await g.back();
    s = await state(g);
    ok(s.on && !s.open, 'Voltar de novo devia recolher o rio: ' + JSON.stringify(s));
    await p.locator('#fx-rise').tap();
    await calm(g);
    const k = await p.locator('#fx-cards').boundingBox();
    await g.swipe(200, k.y + 40, 200, k.y + 180);
    await calm(g);
    ok(!(await state(g)).open, 'com a lista no começo, puxar para baixo devia recolher');
    // com um teclado no Android, a tecla e o Voltar chegam juntos: só uma coisa fecha
    await p.locator('#fx-rise').tap();
    await calm(g);
    await js(() => V.fluxo.openInto('playlist:' + [...V.lib.playlists.keys()][0]));
    await p.keyboard.press('Escape');
    await p.waitForTimeout(400);
    s = await state(g);
    ok(s.open && !s.into, 'Esc devia fechar só a playlist: ' + JSON.stringify(s));
    await p.keyboard.press('Escape');
    await calm(g);
    s = await state(g);
    ok(s.on && !s.open, 'Esc de novo devia só recolher o rio: ' + JSON.stringify(s));
  });

  await step('num celular alto, tocar no campo da busca com o rio baixo abre a lista, já com o foco nele', async () => {
    // Com o rio baixo, o teclado do celular cobriria o campo e os resultados.
    const focus = () => js(() => document.activeElement.id);
    const write = (text) => js((text) => { const q = document.querySelector('#fx-q'); q.value = text; q.dispatchEvent(new Event('input', { bubbles: true })); }, text);
    try {
      await p.setViewportSize({ width: 412, height: 915 });
      await p.waitForTimeout(300);
      await p.locator('#fx-chip-search').tap(); // a aba já sobe o rio
      await calm(g);
      ok((await state(g)).open && (await focus()) === 'fx-q', 'a aba Buscar devia abrir a lista, com o foco no campo');
      await p.locator('#fx-rise').tap();
      await calm(g);
      let s = await state(g);
      ok(s.tab === 'search' && !s.open && (await p.locator('#fx-q').isVisible()), 'recolhido, o rio devia mostrar o campo: ' + JSON.stringify(s));
      await p.locator('#fx-q').tap();
      await calm(g);
      s = await state(g);
      ok(s.open && (await focus()) === 'fx-q', 'tocar no campo devia abrir a lista: ' + JSON.stringify(s));
      await write('bici');
      await until(() => /Bicicleta/.test(document.querySelector('.fx-card b')?.textContent), null, 'o resultado aparecer');
      await p.keyboard.press('Enter'); // recolhe o teclado (no campo, o Esc que faz as vezes do Voltar só apagaria o texto)
      ok((await focus()) !== 'fx-q', 'Enter devia recolher o teclado');
      await g.back();
      await calm(g);
      s = await state(g);
      ok(s.on && !s.open, 'Voltar devia recolher o rio: ' + JSON.stringify(s));
    } finally {
      await write('');
      await js(() => (V.fluxo.rio.rise(false), V.fluxo.chip('next')));
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(400);
    }
  });

  await step('letra inteira: a tela não apaga enquanto toca; Voltar fecha só a letra', async () => {
    await p.locator('#fx-lyr-all').tap();
    await calm(g);
    ok((await state(g)).whole, 'o botão devia abrir a letra inteira');
    const can = await js(() => ('wakeLock' in navigator ? navigator.wakeLock.request('screen').then((l) => (l.release(), true), () => false) : false));
    ok(!can || (await state(g)).awake, 'com a letra inteira e tocando, a tela não devia apagar');
    await g.back();
    const s = await state(g);
    ok(s.on && !s.whole && !s.awake, 'Voltar devia fechar a letra e soltar a tela: ' + JSON.stringify(s));
  });

  await step('tocar na capa deixa só a música; no descanso, os três botões funcionam e nada escondido responde', async () => {
    // Num celular mais alto, os cartões ficam à vista com o rio embaixo.
    await p.setViewportSize({ width: 412, height: 915 });
    await p.waitForTimeout(400);
    await js(() => V.fluxo.chip('next'));
    const [x, y] = await cover();
    await p.touchscreen.tap(x, y);
    await p.waitForTimeout(300);
    ok((await state(g)).idle, 'tocar na capa devia deixar só a música');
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
    const now = await title(g);
    const at = await js(() => { const r = document.querySelector('#fx-cards').getBoundingClientRect(); return [r.left + 80, r.top + 30]; });
    await p.touchscreen.tap(...at);
    await p.waitForTimeout(400);
    ok(!(await state(g)).idle && (await title(g)) === now, 'o toque que acorda tocou um cartão escondido: ' + (await title(g)));
    // o clique atrasado desse toque também não vale; o próximo toque, sim
    const late = await js(async () => {
      const card = document.querySelector('.fx-card');
      const was = V.player.current;
      const ev = (el, n) => el.dispatchEvent(new PointerEvent(n, { bubbles: true, cancelable: true, pointerId: 9, pointerType: 'touch', isPrimary: true, button: 0, detail: n === 'click' ? 1 : 0 }));
      document.querySelector('#fx').classList.add('idle');
      ev(document.querySelector('#fx-stage'), 'pointerdown');
      ev(document.querySelector('#fx-stage'), 'pointerup');
      await new Promise((r) => setTimeout(r, 120));
      const woke = !document.querySelector('#fx').classList.contains('idle');
      ev(card, 'click');
      const same = V.player.current === was;
      for (const n of ['pointerdown', 'pointerup', 'click']) ev(card, n);
      return { woke, same, then: V.player.current !== was };
    });
    ok(late.woke && late.same && late.then, 'clique atrasado: ' + JSON.stringify(late));
    // Neste celular, mais baixo, do rio ficam só as abas: o toque que acorda também não abre nenhuma delas.
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(400);
    await p.touchscreen.tap(...(await cover()));
    await p.waitForTimeout(300);
    ok((await state(g)).idle, 'tocar na capa devia deixar só a música, também na tela mais baixa');
    const tab = await p.locator('#fx-chip-albums').boundingBox();
    await p.touchscreen.tap(tab.x + tab.width / 2, tab.y + tab.height / 2);
    await p.waitForTimeout(400);
    const s = await state(g);
    ok(!s.idle && !s.open, 'o toque que acorda abriu uma aba escondida: ' + JSON.stringify(s));
  });

  await step('uma playlist nova pelo rio, com o dedo; deitado, uma aba abre a lista; Voltar sai de tudo', async () => {
    await js(() => (V.player.pause(), V.fluxo.chip('playlists')));
    await p.locator('.fx-card', { hasText: 'Nova playlist' }).tap();
    await p.waitForSelector('.dlg.montar');
    await until(() => document.querySelectorAll('#mt-a .mt-r').length > 3, null, 'as sugestões aparecerem');
    for (const i of [0, 1]) await p.locator('#mt-a .mt-r').nth(i).tap();
    await p.locator('[data-mt="done"]').tap();
    await until(() => (V.fluxo.state().into || '').startsWith('playlist:') && V.fluxo.state().cards === 2, null, 'a playlist nova abrir no rio');
    await g.back(); // de onde veio: o rio aberto, na aba Playlists
    await calm(g);
    let s = await state(g);
    ok(s.on && s.open && !s.into && s.tab === 'playlists', 'o Voltar devia devolver ao ponto de onde a pessoa saiu: ' + JSON.stringify(s));
    await g.back();
    await calm(g);
    ok(!(await state(g)).open, 'Voltar de novo devia recolher o rio');
    await p.setViewportSize({ width: height, height: width });
    await p.waitForTimeout(400);
    await p.locator('#fx-chip-albums').tap();
    await calm(g);
    s = await state(g);
    ok(s.open && s.tab === 'albums', 'deitado, tocar numa aba devia abrir a lista: ' + JSON.stringify(s));
    await g.shot('fluxo celular deitado');
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(400);
    await g.back();
    await g.back();
    s = await state(g);
    ok(!s.on && (await js(() => !document.querySelector('#app').inert)), 'com tudo fechado, Voltar devia sair do Fluxo: ' + JSON.stringify(s));
  });
  await g.close();
}

// Os blocos visíveis do Fluxo não se sobrepõem nem saem da tela; a capa é quadrada e não some.
const measure = () => {
  const fx = document.querySelector('#fx');
  const bad = [];
  const cross = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5;
  const out = (r) => r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1;
  // O CD é redondo: o nome do álbum, ao lado das abas, pode entrar no canto vazio do quadrado dele, mas não chegar ao disco.
  const cd = fx.querySelector('.fx-cd').getBoundingClientRect();
  const [cx, cy] = [cd.left + cd.width / 2, cd.top + cd.height / 2];
  const beside = (r) => cd.width > 0 && Math.hypot(Math.max(r.left - cx, cx - r.right, 0), Math.max(r.top - cy, cy - r.bottom, 0)) > cd.width / 2 + 4;
  // Sem a margem de dentro, que no celular aumenta só a área do dedo.
  const box = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return { left: r.left, right: r.right, width: r.width, height: r.height, top: r.top + parseFloat(s.paddingTop), bottom: r.bottom - parseFloat(s.paddingBottom) }; };
  const seen = (els) => els.map(([n, e]) => [n, e && (e.id === 'fx-sub' ? box(e) : e.getBoundingClientRect()), e]).filter(([, r, e]) => r && r.width && r.height && getComputedStyle(e).visibility !== 'hidden');
  const check = (list) =>
    list.forEach(([n, r], i) => {
      if (out(r)) bad.push(`${n} fora da tela`);
      for (const [m, q] of list.slice(i + 1)) if (cross(r, q) && !(n === '.fx-from' && m === '#fx-deck' && beside(r))) bad.push(`${n} × ${m}`);
    });
  const parts = seen(['.fx-brand', '.fx-from', '.fx-acts', '#fx-deck', '#fx-title', '#fx-sub', '#fx-lyr', '#fx-all', '#fx-wave', '.fx-times', '.fx-ctl', '#fx-verso', '.fx-head', '#fx-find', '#fx-cards'].map((s) => [s, fx.querySelector(s)]));
  check(parts);
  if (fx.querySelector('.fx-neighbor, #fx-before, #fx-after, #fx-preview')) bad.push('prévia de outra faixa no aparelho');
  check(seen([...fx.querySelectorAll('.fx-top button, .fx-ctl button, .fx-pills button, #fx-rise, .fx-into button, .fx-start button')].map((b) => ['botão ' + (b.id || b.dataset.rio || b.dataset.act || b.textContent), b])));
  const deck = parts.find(([n]) => n === '#fx-deck');
  if (deck && Math.abs(deck[1].width - deck[1].height) > 2) bad.push('a capa não está quadrada');
  if (deck && !fx.classList.contains('open') && deck[1].height < 90) bad.push(`capa pequena demais (${Math.round(deck[1].height)}px)`);
  if (document.documentElement.scrollWidth > innerWidth) bad.push('rolagem lateral');
  return bad;
};

// Com "reduzir movimento" ligado: nada se anima e cada estado já nasce no lugar.
async function telas(label, touch, sizes) {
  const g = await palco(label, { viewport: { width: sizes[0][0], height: sizes[0][1] }, reducedMotion: 'reduce', ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  const { p, js, until, step } = g;
  const tap = (sel) => (touch ? p.locator(sel).tap() : p.locator(sel).click());

  await step('com “reduzir movimento”, nada se anima ao abrir, subir o rio, ver a letra ou trocar de música', async () => {
    await js(() => V.lib.createPlaylist('Uma playlist com um nome bem comprido para caber', [...V.lib.tracks.keys()].slice(0, 9)));
    await g.album('Janela Aberta');
    await g.playing('Manhã de Domingo');
    const moving = () => js(() => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().duration > 50 && a.effect.target?.closest?.('#fx')).map((a) => a.effect.target.id || a.effect.target.className).join());
    const calm = async (what) => { const m = await moving(); ok(!m, `anima ao ${what}: ${m}`); };
    await js(() => V.fluxo.show(true));
    await calm('abrir');
    await js(() => V.fluxo.rio.rise(true));
    await calm('subir o rio');
    await js(() => V.fluxo.rio.rise(false));
    await until(() => V.fluxo.state().lyrics, null, 'a letra aparecer');
    await js(() => V.fluxo.setWhole(true));
    await calm('abrir a letra');
    await js(() => (V.fluxo.setWhole(false), V.player.next()));
    await until(() => document.querySelector('#fx-title').dataset.text === 'Café na Varanda', null, 'a próxima entrar');
    await calm('trocar de música');
    ok(await js(() => !document.querySelector('.fx-fly, .fx-under')), 'sobrou uma capa voando');
  });

  if (touch)
    await step('num celular, o nome da curva do equalizador cabe na linha dos botões, que não se espremem', async () => {
      await g.album('Janela Aberta');
      await until(() => V.fluxo.state().lyrics, null, 'a letra aparecer', 15000);
      await js(() => V.eq.commit(V.curvas.lines('curva suave = -3 0 0 -2 -1 0 +1 +1 -3 +2\nAna Lume | * | suave'), 'colar'));
      await until(() => document.querySelectorAll('.fx-pill:not([hidden])').length === 4, null, 'os quatro botões da linha');
      const bad = [];
      for (const width of [320, 360, 390, 412]) {
        await p.setViewportSize({ width, height: 780 });
        const r = await js(() => {
          const s = document.querySelector('#fx-eq span');
          const wide = [...document.querySelectorAll('.fx-pill:not([hidden])')].map((b) => Math.round(b.getBoundingClientRect().width));
          return { name: s.textContent, cut: s.scrollWidth > s.clientWidth, wide };
        });
        if (r.name !== 'suave' || r.cut || r.wide.length !== 4 || Math.min(...r.wide) < 38) bad.push(`${width}: ${JSON.stringify(r)}`);
      }
      ok(!bad.length, bad.join('\n      '));
      await js(() => V.eq.commit([], 'apagar'));
      await p.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    });

  await step(`${sizes.length} formas de tela, em 8 estados cada: nada sobreposto, cortado ou fora, e a capa no mesmo lugar em todos os que a mostram`, async () => {
    await g.album('Janela Aberta');
    await until(() => V.fluxo.state().lyrics, null, 'a letra aparecer', 15000);
    await js(() => (V.player.pause(), V.player.seek(13)));
    const bad = [];
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await p.emulateMedia({ colorScheme: width % 20 ? 'light' : 'dark' });
      let first = '';
      for (const [name, fn] of [
        ['letra', () => {}],
        ['sem letra', () => document.querySelector('#fx-lyr-btn').click()],
        ['letra inteira', () => V.fluxo.setWhole(true)],
        ['rio aberto', () => (V.fluxo.setWhole(false), V.fluxo.rio.rise(true))],
        ['dentro da playlist', () => V.fluxo.openInto('playlist:' + [...V.lib.playlists.keys()][0])],
        ['busca', () => { V.fluxo.back(); V.fluxo.chip('search'); const q = document.querySelector('#fx-q'); q.value = 'ana'; q.dispatchEvent(new Event('input', { bubbles: true })); }],
        ['busca, rio recolhido', () => V.fluxo.rio.rise(false)],
        ['busca vazia, rio recolhido', () => { const q = document.querySelector('#fx-q'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); }],
      ]) {
        await js(fn);
        await p.waitForTimeout(name.startsWith('busca') ? 260 : 90);
        const m = await js(measure);
        if (m.length) bad.push(`${width}×${height} ${name}: ${m.join(', ')}`);
        // Com o rio embaixo, o palco e a capa são sempre os mesmos: nem a letra nem a aba escolhida mudam o lugar deles.
        const stage = await js(() => (V.fluxo.state().open || V.fluxo.state().whole ? '' : ['.fx-stage', '#fx-deck'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return `${Math.round(r.top)} a ${Math.round(r.bottom)}`; }).join(', ')));
        if (stage && name !== 'letra' && stage !== first) bad.push(`${width}×${height} ${name}: o palco e a capa foram de ${first} para ${stage}`);
        if (name === 'letra') first = stage;
        if (process.env.CAPTURAS) await g.shot(`tela ${width}x${height} ${name}`);
      }
      // de volta ao começo
      await js(() => { const q = document.querySelector('#fx-q'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); V.fluxo.chip('next'); V.fluxo.rio.rise(false); document.querySelector('#fx-lyr-btn').click(); });
      await until(() => V.fluxo.state().lyrics && !V.fluxo.state().open, null, 'voltar ao começo');
    }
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
    await until(() => !document.querySelector('#fx-lyr-btn').hidden && document.querySelector('#fx-title').dataset.text === 'Bicicleta', null, 'o botão “Letra” aparecer');
    // A leitura no IndexedDB é assíncrona. O atalho de busca já pode estar visível antes da letra.
    await until(() => ['#fx-lyr', '#fx-all'].some(s => {
      const el = document.querySelector(s);
      return el.offsetHeight && el.textContent.startsWith('Primeira linha');
    }), null, 'a primeira linha da letra');
    // Embaixo do título, o texto: só a primeira linha. O botão das linhas o abre inteiro.
    ok(await js(() => { const x = ['#fx-lyr', '#fx-all'].map((s) => document.querySelector(s)).find((e) => e.offsetHeight); return x && x.textContent.startsWith('Primeira linha') && x.getBoundingClientRect().top > document.querySelector('#fx-title').getBoundingClientRect().bottom; }), 'o começo do texto devia estar à vista, embaixo do título');
    await tap('#fx-lyr-all');
    await until(() => document.querySelector('#fx-all .plain')?.textContent.includes('Refrão') && document.querySelector('#fx-all').offsetHeight, null, 'o texto da letra à vista');
    ok(await js(() => { const a = document.querySelector('#fx-all'); return a.scrollHeight > a.clientHeight + 50; }), 'a letra comprida devia rolar');
    await p.keyboard.press('Escape');
    await p.waitForTimeout(200);
    const s = await state(g);
    ok(s.on && !s.whole, 'Esc devia fechar só a letra: ' + JSON.stringify(s));
  });

  await step('biblioteca vazia: cada aba explica o que falta, e os botões de adicionar cabem em toda tela', async () => {
    await js(() => (V.player.pause(), V.lib.clearAll()));
    await until(() => document.querySelector('.fx-start'), null, 'os botões de adicionar aparecerem');
    const bad = [];
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(90);
      const m = await js(measure);
      if (m.length || !(await p.locator('.fx-start button').first().isVisible())) bad.push(`${width}×${height}: ${m.join(', ') || 'sem os botões'}`);
    }
    for (const tab of ['next', 'mix', 'recent', 'albums', 'artists', 'playlists', 'liked', 'search']) {
      await js((x) => V.fluxo.chip(x), tab);
      if (await js(() => document.querySelector('#fx-cards').textContent.trim().length < 6)) bad.push('aba ' + tab + ' vazia sem explicação');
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
  await step('o CD acompanha a reprodução e a onda controla a posição', async () => {
    await p.locator('#fx-visual').tap();
    ok(await p.locator('.fx-cd').isVisible(), 'botão ativa o CD');
    await until(() => document.querySelector('#fx-deck.playing'), null, 'visor de reprodução');
    const checkDisc = async on => {
      await until(playing => {
        const disc = document.querySelector('.fx-cd.exposed');
        const opacity = sel => +getComputedStyle(document.querySelector(sel)).opacity;
        return disc && !disc.getAnimations({ subtree: true }).length
          && opacity('.cd-ink') === (playing ? 0 : 1)
          && (playing ? opacity('.cd-arc') > .5 && opacity('.cd-trace') > .4
            : opacity('.cd-arc') === 0 && opacity('.cd-trace') === 0);
      }, on, 'partida ou frenagem do disco');
      ok(await js(playing => {
        const axis = getComputedStyle(document.querySelector('.cd-optic'), '::after');
        const parts = document.querySelectorAll('.fx-cd, .cd-optic, .cd-trace, .fx-field, .fx-field i');
        const rotor = document.querySelector('.cd-rotor');
        return !!rotor.style.transform === playing && axis.opacity === (playing ? '1' : '0')
          && [...parts].every(el => getComputedStyle(el).transform === 'none' && !el.getAnimations().length);
      }, on), 'só o rótulo gira, reflexos e fundo ficam no lugar');
    };
    await checkDisc(true);
    const angle = await js(() => document.querySelector('.cd-rotor').style.transform);
    await until(a => document.querySelector('.cd-rotor').style.transform !== a, angle, 'rotação visível');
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
    await p.locator('#fx-wave').tap();
    await until(() => Math.abs(V.player.time() / V.player.duration() - .5) < .03, null, 'posição na metade da faixa');
    ok(await js(() => !V.player.isPlaying()), 'buscar não deve tirar da pausa');
  });
  await step('só o CD atual aparece e as teclas e o arrasto respeitam a fila manual', async () => {
    const deck = p.locator('#fx-deck');
    const next = p.locator('#fx-next');
    await js(() => V.player.playNext([[...V.lib.tracks.values()].find(t => t.title === 'Bicicleta').id]));
    ok(!await deck.locator('button:visible, .cover:visible').count(), 'o CD não deve exibir atalhos ou capas laterais');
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
    ok(await p.locator('.fx-cd').isVisible(), 'o disco continua visível');
    await p.locator('#fx-deck').tap();
    await until(() => !V.fluxo.state().idle, null, 'sair do descanso');
    ok(!await p.locator('#fx-deck button:visible, #fx-deck .cover:visible').count(), 'nenhuma prévia volta ao sair do descanso');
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
    await until(() => !document.querySelector('.cd-rotor').style.transform, null, 'desligar motor na coleção');
  });
  await g.close();
  const c = await palco('disco no computador', { viewport: { width: 1247, height: 872 } });
  await c.step('o álbum de onde a música vem aparece ao lado das abas com espaço para ler, ou não aparece', async () => {
    await c.album('Janela Aberta', 0);
    await c.playing();
    await c.js(() => V.fluxo.show(true, { instant: true }));
    const bad = [];
    for (const [width, height] of [[1000, 700], [1100, 800], [1247, 872], [1250, 903], [1366, 660], [1440, 900], [1600, 900], [1920, 1080]]) {
      await c.p.setViewportSize({ width, height });
      await c.p.waitForTimeout(80);
      const problem = await c.js(() => {
        const b = document.querySelector('.fx-src');
        const name = b.querySelector('b');
        name.textContent = 'Um nome de álbum comprido demais para caber ao lado das abas';
        const r = b.getBoundingClientRect();
        b.focus();
        if (!r.width) return document.activeElement === b && 'um botão que não se vê recebe o foco';
        if (r.width < 100) return `só ${Math.round(r.width)} px para o nome`;
        if (getComputedStyle(name).display !== 'inline' && name.getBoundingClientRect().right > r.right) return 'o nome termina cortado, sem reticências';
        const d = document.querySelector('.fx-cd').getBoundingClientRect();
        const up = Math.max(0, d.top + d.height / 2 - r.bottom);
        const edge = d.left + d.width / 2 - Math.sqrt(Math.max(0, (d.width / 2) ** 2 - up ** 2));
        return r.right > edge && `por cima do disco: ${Math.round(r.right)} > ${Math.round(edge)}`;
      });
      if (problem) bad.push(`${width}×${height}: ${problem}`);
    }
    ok(!bad.length, bad.join(' | '));
  });
  await c.close();
}

if (!part || part === 'uso') {
  console.log('\nFluxo: a capa, o rio, a letra inteira e o descanso');
  await Promise.all([computador(), celular()]);
}
if (!part || part === 'disco') await disco();
if (part === 'onda') await onda();
if (!part || part === 'telas') {
  console.log('\nFluxo em muitas formas de tela, e a onda da música');
  await Promise.all([
    ...(part ? [] : [onda()]),
    telas('mouse', false, [[1366, 640], [1366, 560], [1366, 565], [800, 600], [1024, 768], [1920, 1080], [2560, 1080]]),
    telas('toque', true, [[390, 844], [340, 600], [360, 640], [412, 915], [600, 960], [820, 1180], [1180, 820], [640, 360], [740, 360], [915, 412]]),
  ]);
}
await t.done();
