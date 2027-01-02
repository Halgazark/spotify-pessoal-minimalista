// A Coleção do Modo CD: a estante, o encarte, Procurar e a passagem ao aparelho (js/encarte.js e js/rotulo.js).
import { start, ok, PHONE, COMPOSE } from './navegador.mjs';
const t = await start({ expected: /status of 503/ }); // a busca de rótulos insiste quando o serviço está cheio
const g = await t.open('coleção', { ...t.devices[PHONE], viewport: { width: 390, height: 805 } });
const { p, js, step, until } = g;
const btn = a => p.locator('[data-book="' + a + '"]').first();
const tap = async a => {
  await btn(a).tap();
  // Em Android o clique vem depois do touchend, na próxima pintura.
  await p.waitForTimeout(120);
};
const shut = async () => { await p.locator('#fx-back').tap(); await p.waitForTimeout(120); };
const title = () => p.locator('.cd-name h2').textContent();
const chip = p.locator('#cd-only');
// Procurar: a janela de onde se chega a qualquer CD, artista, playlist ou música.
const finder = p.locator('.cd-find');
const field = p.locator('.cd-find input');
const list = p.locator('.cd-find .fx-card b');
const open = async tab => {
  await tap('find');
  await finder.waitFor();
  if (tab) await finder.locator(`[data-tab="${tab}"]`).tap();
};
const gone = async () => { await finder.waitFor({ state: 'hidden' }); await p.waitForTimeout(150); };
const choose = async (tab, name) => {
  await open(tab);
  await finder.locator('.fx-card').filter({ has: p.locator('b', { hasText: name }) }).first().tap();
  await gone();
};
const more = async name => {
  await p.locator('#fx-menu').tap();
  await p.locator('#layer .menu button', { hasText: name }).tap();
};
// O que se pode tocar na tela agora, pelo nome que um leitor de tela diria.
const seen = () => js(() => [...document.querySelectorAll('#fx button, #fx a, #fx input, #fx [role="slider"]')].filter(b => {
  const r = b.getBoundingClientRect();
  return b.offsetParent && r.width && r.right > 0 && r.left < innerWidth && b.tabIndex >= 0 && getComputedStyle(b).visibility !== 'hidden';
}).map(b => b.getAttribute('aria-label') || b.textContent.trim()));
const place = sel => js(s => { const r = document.querySelector(s)?.getBoundingClientRect(); return r && [r.x, r.y, r.width, r.height].map(Math.round).join(); }, sel);
const album = 'Janela Aberta';
const name = 'Um <CD> & uma playlist';
const pl = await js(n => V.lib.createPlaylist(n, [...V.lib.tracks.keys()].slice(0, 9)).id, name);
let empty; // a caixa, sem nada tocando
await step('sem nada tocando: a caixa já está do tamanho certo, e a bandeja vazia leva à Coleção', async () => {
  await js(() => { V.ui.settings.visual = 'encarte'; V.fluxo.show(true); });
  await p.waitForTimeout(500);
  empty = await place('.cd-case[data-offset="0"]');
  ok(!(await seen()).includes('Abrir Tocando'), 'um mini player sem música: ' + await seen());
  await p.locator('#fx-visual').tap();
  ok(await p.locator('#fx-deck > .fx-cd').isHidden() && await p.locator('.fx-ctl').isHidden() && await p.locator('#fx-title').textContent() === 'Nada tocando', 'a bandeja devia estar vazia');
  await p.locator('#fx-none').tap();
  ok(await p.locator('#fx-book').isVisible() && await p.locator('#fx-none').textContent() === 'Escolher um CD', 'o convite não levou à Coleção');
  await js(() => V.fluxo.show(false));
});
await g.album(album, 0);
await g.playing();
await js(() => { V.player.seek(5); V.fluxo.show(true); });
const playing = await js(() => V.player.current);
await step('a Coleção só tem o que importa: uma fileira em cima, o CD com dois botões e o mini player', async () => {
  await until(() => document.querySelector('#fx-verso')?.textContent.includes('Abre a janela'), null, 'o verso no mini player');
  const want = ['Coleção', 'Tocando', 'Ordenar (Título de A a Z)', 'Procurar', 'Interface Clássica', 'Mais opções', 'Ver no aparelho: ' + album, 'Tocando', 'Encarte', 'Abrir Tocando', 'Abre a janela, deixa o sol entrar', 'Pausar', 'Próxima'];
  ok((await seen()).join() === want.join(), 'à vista: ' + (await seen()).join(' | '));
  const tops = await js(() => [...document.querySelectorAll('.fx-top button')].filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(); return Math.round(r.top + r.height / 2); }));
  ok(new Set(tops).size === 1, 'a fileira do alto se dividiu: ' + tops);
  ok(await js(() => document.querySelector('[data-offset="0"]').getBoundingClientRect().width > innerWidth * .7), 'a caixa é o que há de maior na tela');
  // Os botões do CD: Ouvir vira "Tocando", com as barras em movimento, no que está tocando.
  ok(await js(() => { const i = document.querySelector('.cd-actions .eq i'); return !!i && getComputedStyle(i).animationName !== 'none' && getComputedStyle(i).animationPlayState === 'running'; }), 'as barras do CD que toca estão paradas');
});
await step('a caixa, o nome e os botões ficam no mesmo lugar em todo CD, com ou sem música e letra', async () => {
  const at = async () => [await place('.cd-case[data-offset="0"]'), await place('.cd-actions .primary'), await place('.cd-name p')].map((x, i) => i ? x.split(',')[1] : x).join(' / ');
  const size = s => s.split(',').slice(2).join();
  const first = await at();
  ok(size(empty) === size(first.split(' ')[0]), `a caixa mudou de tamanho quando a música começou: ${empty} → ${first}`);
  await js(() => {
    const t = [...V.lib.tracks.values()];
    window.long = V.lib.createPlaylist('Um nome de playlist que não acaba nunca, com vírgulas, números de 1 a 100 e palavras suficientes para encher quatro linhas', [t[0].id]).id;
    window.short = V.lib.createPlaylist('Oi', [t[1].id]).id;
  });
  const bad = [];
  for (const [what, ctx] of [['outro álbum', 'album:' + await js(() => [...V.lib.albums.values()].find(a => a.title === 'Maré Mansa').id)], ['nome comprido', 'playlist:' + await js(() => long)], ['nome curto', 'playlist:' + await js(() => short)], ['Mix do dia', 'mix']]) {
    await js(c => V.fluxo.encarte.pick(c, false), ctx);
    await p.waitForTimeout(650);
    const now = await at();
    // A etiqueta "Playlists" desce a caixa, sem mudar o tamanho dela.
    if (size(now.split(' ')[0]) !== size(first.split(' ')[0]) || (what === 'outro álbum' && now !== first)) bad.push(`${what}: ${first} → ${now}`);
    const cut = await js(() => { const h = document.querySelector('.cd-name h2'); return h.scrollHeight > h.clientHeight + 1 || h.scrollWidth > h.clientWidth + 1 || h.firstChild.offsetHeight > h.clientHeight + 1; });
    if (cut) bad.push('o nome não coube: ' + what);
  }
  await js(() => { V.lib.deletePlaylist(long); V.lib.deletePlaylist(short); });
  await chip.tap();
  await p.waitForTimeout(500);
  ok(await title() === 'Maré Mansa', 'a etiqueta volta aos álbuns, no de antes: ' + await title());
  await choose('album', album);
  await p.waitForTimeout(500);
  await js(() => V.player.pause());
  await p.waitForTimeout(300);
  if (await at() !== first) bad.push('pausado: ' + await at());
  await js(() => V.player.play());
  await g.playing();
  ok(!bad.length, bad.join(' | '));
});
await step('começa na caixa do álbum que toca, passar as caixas não muda o som', async () => {
  ok(await title() === album, 'capa inicial');
  await g.swipe(290, 245, 65, 245, { steps: 16, hold: 60 });
  await until(() => document.querySelector('.cd-name h2')?.textContent !== 'Janela Aberta', null, 'próximo CD');
  ok(!await p.locator('.cd-leaf').count(), 'arrasto abriu a caixa');
  await g.swipe(65, 245, 250, 245, { steps: 16, hold: 60 });
  await until(a => document.querySelector('.cd-name h2')?.textContent === a, album, 'voltar à caixa');
  ok(await title() === album && await js(id => V.player.current === id && V.player.time() > 5, playing), 'a música mudou');
  await p.waitForTimeout(400);
  const clear = await js(() => [...document.querySelectorAll('.cd-case')].filter(el => getComputedStyle(el).opacity !== '1').length);
  ok(!clear, clear + ' caixas transparentes: a de trás aparece através da que está na frente');
});
await step('um peteleco passa vários CDs de uma vez, e tocar numa caixa vizinha a traz para o meio', async () => {
  const at = () => js(() => +document.querySelector('[data-offset="0"]').dataset.at);
  await choose('album', 'Café Lunar'); // o primeiro, por título
  const first = await at();
  await g.swipe(300, 245, 40, 245, { steps: 4, pace: 40 });
  await until(n => +document.querySelector('[data-offset="0"]')?.dataset.at === n + 2, first, 'passar de um só gesto por dois CDs');
  await p.waitForTimeout(700);
  const now = await at();
  const near = () => p.locator('.cd-case[data-offset="-1"]').boundingBox();
  let side = await near();
  for (let was = null; was?.x !== side.x; side = await near()) (was = side), await p.waitForTimeout(120); // numa máquina ocupada, a estante ainda andava, e o toque só a segurava
  await p.touchscreen.tap(Math.max(12, side.x + 12), side.y + side.height / 2);
  await until(n => +document.querySelector('[data-offset="0"]')?.dataset.at === n - 1, now, 'a vizinha vir para o meio');
  ok(await js(id => V.player.current === id, playing), 'trocou a música');
  await choose('album', album);
});
await step('passando os CDs, a capa do meio é sempre a grande, e a caixa que já estava montada é a mesma', async () => {
  await choose('album', 'Café Lunar');
  ok(await js(() => [...V.lib.albums.values()].every(a => V.lib.coverURL(a.cover, true) !== V.lib.coverURL(a.cover))), 'as capas de exemplo têm dois tamanhos');
  for (const n of [1, 2, 3]) {
    await js(() => { window.__case = document.querySelector('[data-offset="1"]'); });
    await p.keyboard.press('ArrowRight');
    await until(() => document.querySelector('[data-offset="0"]') === window.__case, null, n + 'º passo: a vizinha devia passar para o meio, e não ser feita de novo');
    await until(() => {
      const b = document.querySelector('[data-offset="0"]');
      const img = b.querySelector('.cd-plastic img');
      return img && img.src === V.lib.coverURL(V.lib.albums.get(b.dataset.cd.slice(6)).cover, true) && img.complete && img.naturalWidth;
    }, null, n + 'º passo: a capa do meio devia ser a grande');
  }
  // O rótulo de um CD que já passou pelo meio muda (a foto do disco chegou): ao voltar a ele, aparece o novo.
  const printed = msg => until(() => {
    const face = document.querySelector('[data-offset="0"] .cd-face');
    return face.dataset.done && face._print === null && face.querySelector('canvas');
  }, null, msg);
  const fresh = () => js(() => !document.querySelector('[data-offset="0"] .cd-face canvas').dataset.old);
  await p.keyboard.press('ArrowLeft');
  await printed('o rótulo do CD do meio');
  const key = await js(() => {
    const b = document.querySelector('[data-offset="0"]');
    b.querySelector('canvas').dataset.old = 1;
    return 'cd-print:' + b.dataset.cd;
  });
  await p.keyboard.press('ArrowRight');
  await printed('o rótulo do vizinho');
  await p.keyboard.press('ArrowLeft');
  await p.waitForTimeout(400);
  ok(!(await fresh()), 'sem mudança, o rótulo não precisa ser desenhado de novo');
  await p.keyboard.press('ArrowRight');
  await js(key => V.emit('cd-print', key), key);
  await p.waitForTimeout(300);
  await p.keyboard.press('ArrowLeft');
  await printed('o rótulo novo');
  ok(await fresh(), 'o rótulo que mudou devia ser desenhado de novo');
  await choose('album', album);
});
await step('uma capa que chega enquanto se puxa um CD não o tira da mão; a que é dele entra na mesma caixa', async () => {
  const x = () => js(() => Math.round(document.querySelector('[data-offset="0"]').getBoundingClientRect().x));
  // Com o dedo na caixa: a coleção muda por fora (a busca guardou uma capa), e o CD continua na mão.
  await js(() => { window.__case = document.querySelector('[data-offset="0"]'); });
  // (Menos de meia caixa de lado: dali em diante, o CD do meio já é o vizinho.)
  await g.swipe(290, 245, 190, 245, { steps: 12, hold: 60, during: async () => {
    const before = await x();
    await js(() => V.emit('art'));
    await p.waitForTimeout(400);
    ok(await js(() => document.querySelector('[data-offset="0"]') === window.__case), 'a caixa foi feita de novo no meio do arrasto');
    ok(Math.abs(await x() - before) < 3, `a caixa voltou sozinha para o meio: ${before} → ${await x()}`);
  } });
  await p.waitForTimeout(500);
  await choose('album', album);
  await js(async () => {
    const c = new OffscreenCanvas(600, 600);
    const pen = c.getContext('2d');
    pen.fillStyle = '#2468a0';
    pen.fillRect(0, 0, 600, 600);
    const cover = await V.lib.coverFromBytes(new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()), 'image/png');
    const b = window.__case = document.querySelector('[data-offset="0"]');
    await V.lib.setArt('a', b.dataset.cd.slice(6), { cover, by: 'manual', src: 'arquivo', at: Date.now() });
    window.__cover = cover;
  });
  const has = msg => until(() => {
    const b = document.querySelector('[data-offset="0"]');
    const img = b.querySelector('.cd-plastic img');
    return b === window.__case && img?.src === V.lib.coverURL(V.lib.albums.get(b.dataset.cd.slice(6)).cover, true) && img.naturalWidth;
  }, null, msg);
  await until(() => V.lib.albums.get(document.querySelector('[data-offset="0"]').dataset.cd.slice(6)).cover === window.__cover, null, 'a capa do álbum mudar');
  await has('a capa nova devia entrar na mesma caixa');
  await js(() => V.lib.setArt('a', document.querySelector('[data-offset="0"]').dataset.cd.slice(6), null));
  await until(() => V.lib.albums.get(document.querySelector('[data-offset="0"]').dataset.cd.slice(6)).cover !== window.__cover, null, 'a capa do arquivo voltar');
  await has('a capa do arquivo devia voltar para a mesma caixa');
});
await step('abre, lê e folheia sem trocar a música. Voltar devolve a estante de uma vez', async () => {
  await tap('open');
  ok(await p.locator('.cd-row').count() === 3, 'faixas');
  ok(await p.locator('.cd-leaf footer').count() === 0, 'a lista de faixas não precisa de rodapé');
  await tap('lyrics');
  await until(() => document.querySelector('.cd-words')?.textContent.includes('O café já passou'), null, 'letra');
  await g.swipe(280, 260, 64, 260);
  await until(() => document.querySelector('.cd-heading h2')?.textContent === 'Café na Varanda', null, 'passar a página');
  ok(await p.locator('.cd-heading h2').textContent() === 'Café na Varanda' && await p.locator('.cd-leaf footer span').textContent() === '2 de 3', 'folhear');
  await p.waitForTimeout(400); // o navegador não dá clique para um toque colado no fim de um arrasto
  ok(await js(id => V.player.current === id, playing), 'troca durante leitura');
  await tap('earlier');
  await tap('earlier');
  ok(await p.locator('.cd-row').count() === 3 && await btn('tracks').getAttribute('aria-pressed') === 'true', 'antes da primeira letra vêm as faixas');
  await tap('lyrics');
  await g.back();
  // O papel que se fecha até a caixa é uma cópia, por cima da estante, que já está pronta.
  ok(await title() === album && !await p.locator('#cd-body .cd-leaf').count(), 'voltar à capa');
});
await step('em Letras o verso só aparece no papel. Faixas, estante e A seguir recuperam a legenda', async () => {
  const verse = p.locator('#fx-verso');
  await tap('open');
  const tracks = await verse.isVisible();
  const height = () => js(() => document.querySelector('#fx-book').offsetHeight);
  const before = await height();
  await tap('lyrics');
  await until(() => document.querySelector('#cd-print .cd-words.live'), null, 'a letra da faixa que toca');
  const first = await verse.isHidden() && await height() > before;
  await until(() => !document.getAnimations().some((a) => a.id === 'flip'), null, 'o mini player desliza até o lugar novo');
  const play = await place('#fx-play');
  await tap('later');
  const next = await verse.isHidden() && await place('#fx-play') === play;
  await p.keyboard.press('q');
  await p.waitForSelector('#fx-cards');
  const queue = await verse.isVisible();
  await shut();
  const back = await verse.isHidden();
  await tap('tracks');
  const list = await verse.isVisible();
  await tap('lyrics');
  await shut();
  const shelf = await verse.isVisible();
  ok(tracks && first && next && queue && back && list && shelf, JSON.stringify({ tracks, first, next, queue, back, list, shelf }));
});
await step('a letra impressa acompanha a música e não puxa quem lê outro trecho', async () => {
  const view = () => js(() => {
    const box = document.querySelector('#cd-print'), el = box.querySelector('.now');
    const seen = !!el && el.offsetTop >= box.scrollTop - 1 && el.offsetTop + el.offsetHeight <= box.scrollTop + box.clientHeight + 1;
    return { text: el?.textContent || '', seen, top: Math.round(box.scrollTop), live: !!box.querySelector('.live'), page: document.querySelector('.cd-leaf footer span').textContent };
  });
  const sung = start => until(s => document.querySelector('.cd-words .now')?.textContent.startsWith(s), start, 'marcar “' + start + '”');
  await p.setViewportSize({ width: 360, height: 560 }); // a letra não cabe inteira
  try {
    await tap('open');
    await tap('lyrics');
    await js(() => V.player.seek(24.5));
    await sung('Manhã de domingo, fica');
    await js(() => V.player.seek(37.4));
    await sung('Quem escolhe');
    await until(() => document.querySelector('#cd-print').scrollTop > 20, null, 'o papel anda com o verso');
    await p.waitForTimeout(500); // fim da rolagem suave
    ok((await view()).seen, 'o verso cantado está à vista: ' + JSON.stringify(await view()));
    ok(await js(() => getComputedStyle(document.querySelector('.cd-words .now')).backgroundColor !== getComputedStyle(document.querySelector('.cd-words span:not(.now)')).backgroundColor), 'marcado no papel');
    // Rolar com o dedo vale mais do que acompanhar.
    await g.swipe(180, 220, 180, 350, { steps: 6 });
    await p.waitForTimeout(400);
    const own = await view();
    ok(!own.seen, 'a pessoa voltou para o alto da letra: ' + JSON.stringify(own));
    await js(() => V.player.seek(32.4));
    await sung('Manhã de domingo, a semana');
    await p.waitForTimeout(500);
    ok((await view()).top === own.top, 'o papel saiu do lugar enquanto a pessoa lia');
    // Tocar num verso leva a música até ele.
    await p.locator('.cd-words span').filter({ hasText: 'O café já passou' }).tap();
    await sung('O café já passou');
    ok(await js(id => V.player.current === id && V.player.time() > 7 && V.player.time() < 12, playing), 'ir ao verso: ' + await js(() => V.player.time()));
    // A página de outra música é só papel. E, refeita (uma capa que chegou), continua no mesmo ponto.
    await js(() => V.ui.playCtx('album:' + V.lib.albumOf.get(V.player.current), { index: 1 }));
    await until(() => !document.querySelector('.cd-words.live'), null, 'outra música');
    await p.waitForTimeout(500); // a rolagem suave até o verso tocado acabou
    await js(() => { document.querySelector('#cd-print').scrollTop = 50; });
    await js(() => V.emit('art'));
    await p.waitForTimeout(500);
    const other = await view();
    ok(other.top === 50 && !other.live && !other.text, 'a página refeita voltou ao começo: ' + JSON.stringify(other));
    const now = await js(() => V.player.current);
    await p.locator('.cd-words span').last().tap();
    await p.waitForTimeout(150);
    ok(await js(id => V.player.current === id && V.player.time() < 8, now), 'tocar na letra de outra música não mexe no som');
    // Com o mouse, arrastar seleciona o texto em vez de virar a página.
    const r = await p.locator('.cd-words').boundingBox();
    const line = await p.locator('#cd-print').evaluate(el => el.getBoundingClientRect().y + 60);
    await p.mouse.move(r.x + 4, line);
    await p.mouse.down();
    await p.mouse.move(r.x + 250, line + 6, { steps: 8 });
    await p.mouse.up();
    await p.waitForTimeout(150);
    ok((await js(() => getSelection().toString())).length > 8 && (await view()).page === other.page, 'selecionar a letra virou a página');
    // Uma capa que chega para outro álbum não mexe na página: ela não pisca, e o texto escolhido continua escolhido.
    await js(() => { window.__words = document.querySelector('.cd-words'); V.emit('art'); });
    await p.waitForTimeout(400);
    ok(await js(() => document.querySelector('.cd-words') === window.__words && getSelection().toString().length > 8), 'a página foi feita de novo, e a seleção se perdeu');
  } finally {
    await js(() => { getSelection().removeAllRanges(); V.ui.playCtx('album:' + V.lib.albumOf.get(V.player.current), { index: 0 }); });
    await g.playing('Manhã de Domingo');
    await js(() => V.player.seek(6));
    await p.setViewportSize({ width: 390, height: 805 });
    if (await p.locator('.cd-leaf').count()) await shut();
  }
  ok(await title() === album, 'volta à capa');
});
await step('Ver CD mantém a posição, pousa na bandeja e volta à coleção depois da pausa', async () => {
  await tap('load');
  ok(await js(id => V.player.current === id && V.player.time() > 5 && V.player.isPlaying(), playing), 'reiniciou');
  await until(() => {
    const disc = document.querySelector('.fx-cd');
    return disc.offsetWidth && !document.getAnimations().some(a => a.id === 'passagem') && getComputedStyle(disc).transform === 'none';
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
  ok(await btn('load').textContent() === 'Ouvir', 'pausado, o botão volta a dizer Ouvir');
});
await step('dois lugares, sem telas extras, e a caixa fechada, que devolve o disco sem reiniciar a faixa', async () => {
  const tabs = p.locator('#fx-places button');
  ok((await tabs.allTextContents()).join('/') === 'Coleção/Tocando', 'só duas opções');
  ok(!await js(() => V.pulso || document.getElementById('fx-pulse')), 'módulo extra ativo');
  const position = await js(() => V.player.time());
  await tap('open');
  await tap('lyrics');
  ok(await p.locator('#fx-places').isHidden() && (await seen()).slice(0, 6).join() === 'Voltar,Faixas,Letras,Procurar,Interface Clássica,Mais opções', 'dentro do encarte, a fileira do alto é a dele: ' + (await seen()).slice(0, 6));
  await shut();
  ok(await title() === album, 'voltar direto às capas');
  await tabs.nth(1).tap();
  await tabs.nth(1).tap();
  ok(await tabs.nth(1).getAttribute('aria-pressed') === 'true', 'segundo toque ainda no CD');
  ok(await p.locator('#fx-deck .cover').count() === 0 && (await p.locator('.cd-ink').textContent()).includes(album), 'rótulo no disco, foto na caixa');
  ok(await js(at => !V.player.isPlaying() && V.player.time() === at, position), 'alternar abas alterou o áudio');
  await tabs.first().tap();
  // A caixa está no meio e fechada, sem a ponta do disco ao lado. Tocar em qualquer parte dela é o mesmo que Ouvir (2.8.12).
  const r = await p.locator('[data-offset="0"]').boundingBox();
  ok(Math.abs(r.x + r.width / 2 - 195) < 1 && await js(() => [...document.querySelectorAll('.cd-case .cd-face')].every(el => !el.offsetWidth)), 'a caixa fechada, no meio: ' + JSON.stringify(r));
  await p.touchscreen.tap(r.x + r.width - 5, r.y + r.height / 2);
  await g.playing('Manhã de Domingo');
  ok(await p.locator('#fx-deck > .fx-cd').isVisible() && !await p.locator('.cd-leaf').count() && await js(at => V.player.time() >= at, position), 'a borda da caixa também continua de onde a faixa parou');
  await js(() => V.player.pause());
  await g.back();
  await tap('load');
  await g.playing('Manhã de Domingo');
  ok(await p.locator('#fx-deck > .fx-cd').isVisible() && await js(at => V.player.time() >= at, position), 'Ouvir continua de onde a faixa parou');
  ok(await js(() => Math.abs(V.player.time() - +document.querySelector('.cd-clock').textContent.split(':')[1]) < 1.1), 'relógio do visor');
  await g.back();
});
await step('playlist com nome especial, ordem, faixa, pausa e retomada', async () => {
  await choose('playlist', 'uma playlist');
  ok(await title() === name, 'nome da playlist');
  ok(await chip.textContent() === 'Playlists' && await chip.getAttribute('aria-label') === 'Playlists: voltar a todos os CDs', 'a etiqueta diz o que está na estante');
  const stamp = await p.locator('.cd-case[data-offset="0"] .cd-face canvas').evaluate(el => el.toDataURL());
  await tap('open');
  await p.locator('.cd-row').nth(2).tap();
  await until(id => V.player.ctx.src.id === id && V.player.ctx.pos === 2 && V.player.isPlaying(), pl, 'a terceira faixa da playlist', COMPOSE);
  await p.locator('.cd-row').nth(2).tap();
  await until(() => !V.player.isPlaying(), null, 'segunda vez pausa');
  await shut();
  await tap('load');
  await g.playing();
  ok(await js(id => V.player.ctx.src.id === id && V.player.ctx.pos === 2, pl), 'retomada da playlist');
  ok((await p.locator('.cd-ink').textContent()).includes(name), 'playlist impressa como texto');
  await p.waitForSelector('.fx-cd.exposed .cd-ink canvas');
  ok(await js(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 384;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(document.querySelector('.cd-ink canvas'), 0, 0, 384, 384);
    return c.toDataURL();
  }) === stamp, 'a playlist conserva a estampa da caixa');
  await p.locator('#fx-books').tap();
  ok(await title() === name, 'a playlist tocando');
});
await step('Curtidas e Mix do dia são CDs: abrem o encarte, tocam e ficam antes das playlists', async () => {
  await js(() => { for (const id of [...V.lib.tracks.keys()].slice(0, 3)) V.lib.toggleLike(id, true); });
  await open('playlist');
  ok((await list.allTextContents()).slice(0, 3).join('/') === 'Nova playlist/Curtidas/Mix do dia', 'a ordem: ' + await list.allTextContents());
  await finder.locator('.fx-card', { hasText: 'Curtidas' }).tap();
  await gone();
  ok(await title() === 'Curtidas' && await p.locator('.cd-name p').textContent() === '3 faixas', 'o CD das curtidas');
  await tap('open');
  await p.locator('.cd-row').nth(1).tap();
  await until(() => V.player.ctx.src.type === 'liked' && V.player.isPlaying(), null, 'tocar as curtidas', COMPOSE);
  await js(() => V.ui.like(V.player.ctx.ids[2]));
  await until(() => document.querySelectorAll('.cd-row').length === 2, null, 'a descurtida sair do encarte');
  await shut();
  await tap('load');
  ok(/^Faixa 02 \/ 0[23]$/.test(await p.locator('#fx-track-number').textContent()), 'a numeração: ' + await p.locator('#fx-track-number').textContent());
  await g.back();
  await js(() => { for (const id of [...V.lib.tracks.keys()].slice(0, 3)) V.lib.toggleLike(id, false); });
  await until(() => document.querySelector('.cd-name h2')?.textContent !== 'Curtidas', null, 'sem curtidas, o CD delas sai da estante');
  await chip.tap();
});
await step('"A seguir" volta para onde se estava, e Procurar leva ao CD ou toca a música sem sair do lugar', async () => {
  await choose('album', album);
  await p.keyboard.press('q');
  await p.waitForSelector('#fx.open');
  ok(await p.locator('#fx-ahead').isVisible() && await p.locator('#fx-book').isHidden(), 'a lista no lugar da Coleção');
  await g.back();
  ok(await title() === album && await js(() => document.activeElement.id === 'fx-books'), 'de volta à Coleção, com o foco nela: ' + await js(() => document.activeElement.id));
  await open();
  await field.fill('maré mansa');
  await until(() => document.querySelector('.cd-find .fx-card b')?.textContent === 'Maré Mansa', null, 'o álbum em primeiro');
  await finder.locator('.fx-card').first().tap();
  await gone();
  ok(await title() === 'Maré Mansa' && !await p.locator('.cd-leaf').count(), 'o CD da busca no meio da estante');
  await open();
  await field.fill('bicicleta');
  await until(() => document.querySelector('.cd-find .fx-card b')?.textContent === 'Bicicleta', null, 'a música em primeiro');
  await field.press('Enter');
  await gone();
  await g.playing('Bicicleta');
  ok(await title() === 'Maré Mansa' && await p.locator('#fx-title').textContent() === 'Bicicleta', 'tocar uma música tirou a pessoa do lugar');
  await g.album(album, 0);
  await g.playing('Manhã de Domingo');
  await choose('album', album);
});
const dialog = p.locator('.cd-editor');
const key = await js(() => V.rotulo.keyOf(V.fluxo.encarte.selected()));
const saved = () => js(k => V.store.kv(k, null), key);
const proof = () => dialog.locator('canvas').evaluate(el => V.u.hashId(el.toDataURL()));
const art = Buffer.from(await js(async () => {
  const other = [...V.lib.albums.values()].find(a => a.title === 'Maré Mansa');
  return Array.from(new Uint8Array(await V.lib.covers.get(other.cover).thumb.arrayBuffer()));
}));
await step('o ⋯ da Coleção é o do CD à vista: não o da música que toca, e com Personalizar CD', async () => {
  await choose('album', 'Maré Mansa');
  await p.locator('#fx-menu').tap();
  const items = (await p.locator('#layer .menu button').allTextContents()).map(s => s.trim());
  ok(['Tocar a seguir', 'Personalizar CD', 'Interface Clássica'].every(x => items.includes(x)) && !items.some(x => /^(Tocar|Ouvir|Encarte|Curtir|Descurtir|Parar de tocar.*|Compartilhar.*)$/.test(x)), 'itens: ' + items.join(' | '));
  await p.locator('#layer .menu button', { hasText: 'Personalizar CD' }).tap();
  await dialog.waitFor();
  ok((await dialog.textContent()).includes('Maré Mansa') || await js(() => V.fluxo.encarte.selected().title === 'Maré Mansa'), 'o CD do editor');
  await dialog.locator('.acts button').first().tap();
  await choose('album', album);
});
await step('ajustar e cancelar não grava nem troca a capa ou o áudio', async () => {
  const before = await js(() => V.player.current);
  await more('Personalizar CD');
  const initial = await proof();
  await dialog.locator('input[type=file]').setInputFiles({ name: 'disco.jpg', mimeType: 'image/jpeg', buffer: art });
  await until(() => !document.querySelector('.cd-editor [type=checkbox]').checked, null, 'foto sem texto por cima');
  ok(await proof() !== initial, 'a imagem local entrou na prévia');
  await dialog.locator('[type=range]').fill('1.5');
  const zoom = await proof();
  await dialog.locator('canvas').press('ArrowLeft');
  ok(await proof() !== zoom, 'teclado desloca a arte');
  await dialog.locator('.acts button').first().tap();
  ok(!await saved() && await js(id => V.player.current === id, before), 'cancelar não muda o CD nem troca o som');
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
  // As setas passam os CDs de qualquer lugar da Coleção, sem levar a música para a frente ou para trás.
  await js(() => { V.player.pause(); document.activeElement.blur(); });
  const at = await js(() => V.player.time());
  await p.keyboard.press('ArrowRight');
  ok(await title() !== album, 'teclado');
  await btn('open').press('ArrowLeft');
  ok(await title() === album && await js(at => V.player.time() === at, at), 'volta pelo teclado, sem mexer na música');
  const bad = [];
  for (const [width, height] of [[320, 568], [360, 727], [390, 805], [600, 340], [740, 360], [800, 1280], [1280, 720]]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(60);
    for (const [part, go] of [['.cd-actions', () => {}], ['.cd-heading', () => tap('open')], ['.cd-leaf footer', () => tap('lyrics')]]) {
      await go();
      const out = await js(part => [...document.querySelectorAll(part + ' button, .fx-top button, #fx-play, #fx-next')].filter(b => {
        const r = b.getBoundingClientRect();
        return r.width && (r.top < -1 || r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || !b.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2)));
      }).map(b => b.id || b.outerHTML.slice(0, 90)), part);
      if (out.length) bad.push(`${width}×${height} ${part}: ${out.join(' ')}`);
    }
    await shut();
    if (await js(() => { const h = document.querySelector('.cd-name h2'); return h.firstChild.offsetHeight > h.clientHeight + 1; })) bad.push(`${width}×${height}: o nome cortado`);
  }
  ok(!bad.length, bad.join(' | '));
  await js(() => V.player.play());
});
const sortBy = async name => {
  await open('album');
  await finder.locator('[data-sort]').tap();
  await p.locator('.menu button').filter({ hasText: name }).tap();
  await p.waitForTimeout(100);
};
const close = async () => { await finder.locator('.cd-dismiss').tap(); await gone(); };
await step('ordenar por artista reúne os álbuns por ano e preserva a caixa e a faixa', async () => {
  await p.setViewportSize({ width: 390, height: 805 });
  const id = await js(() => V.player.current);
  await sortBy('Artista e ano');
  ok(await finder.locator('h3').first().textContent() === 'Ana Lume', 'primeiro artista');
  ok((await list.allTextContents()).slice(0,2).join('/') === 'Noite na Cidade/Janela Aberta', 'ordem dos discos de Ana');
  ok(await finder.locator('[aria-current] b').textContent() === album, 'caixa marcada');
  ok(await finder.locator('[data-sort]').getAttribute('aria-label') === 'Ordenar (Artista e ano)', 'o botão diz a ordem de agora');
  await field.fill('não existe');
  await finder.locator('[role=status]').waitFor();
  await field.fill('ceu 2022');
  await until(() => document.querySelector('.cd-find .fx-card b')?.textContent === 'Órbita Baixa' && document.querySelector('.cd-find h3').textContent === 'CDs', null, 'busca sem acento pelo artista e pelo ano: o CD antes das músicas dele');
  await list.first().tap();
  await gone();
  ok(await title() === 'Órbita Baixa' && await js(prev => V.player.current === prev, id), 'escolher um CD só o traz para o meio');
  await choose('album', album);
  ok(await title() === album, 'mudou de caixa');
});
await step('um artista na estante, acesso às letras, troca de música e volta ao lugar de leitura', async () => {
  await open('artist');
  ok(await finder.locator('[data-sort]').isHidden(), 'artistas vêm sempre de A a Z');
  ok((await finder.locator('.fx-card', { hasText: 'Ana Lume' }).textContent()).includes('2 CDs'), 'total de CDs');
  await field.fill('ana lume');
  await until(() => document.querySelector('.cd-find .fx-card b')?.textContent === 'Ana Lume', null, 'o artista em primeiro');
  await field.press('Enter');
  await gone();
  ok(await chip.textContent() === 'Ana Lume' && await chip.getAttribute('aria-label') === 'Ana Lume: voltar a todos os CDs', 'o filtro ligado diz o que o toque faz');
  ok(await title() === album && await js(() => V.fluxo.encarte.selected().artist === 'Ana Lume'), 'o CD que toca é desse artista: começa nele');
  await btn('open').press('ArrowLeft');
  ok(await title() === 'Noite na Cidade' && await p.locator('.cd-case').count() === 2, 'só os CDs desse artista na estante');
  await tap('open');
  await tap('lyrics');
  ok(await btn('lyrics').getAttribute('aria-pressed') === 'true', 'aba Letras');
  await tap('tracks');
  ok(await p.locator('.cd-row').count() === 2, 'aba Faixas');
  await p.locator('.cd-now').tap();
  await p.waitForSelector('#fx-deck > .fx-cd');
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
  await shut();
  ok(await title() === 'Noite na Cidade' && await chip.textContent() === 'Ana Lume', 'volta às capas com filtro');
  await chip.tap();
  await p.waitForTimeout(150);
  ok(await chip.isHidden() && await title() === 'Noite na Cidade' && await js(() => document.activeElement.dataset.book === 'load'), 'todos os CDs de novo, no mesmo');
  // O nome do artista, em Tocando, leva ao mesmo lugar.
  await g.album(album, 0);
  await g.playing('Manhã de Domingo');
  await p.locator('#fx-visual').tap();
  await p.locator('#fx-sub a').first().tap();
  ok(await chip.textContent() === 'Ana Lume' && await title() === album, 'o artista da música que toca');
  await chip.tap();
});
await step('em Procurar, a ordem por ano e outros critérios não mudam o CD selecionado', async () => {
  const selected = await title();
  await sortBy('Ano mais novo');
  ok(await finder.locator('h3').first().textContent() === '2025' && await list.first().textContent() === album, 'ano decrescente');
  await close();
  for (const name of ['Mais tocados', 'Adicionados recentemente', 'Ouvidos por último', 'Título de A a Z', 'Artista e ano']) {
    await sortBy(name);
    await close();
    ok(await title() === selected, name);
  }
});
await step('na estante, a ordem troca num toque e começa do primeiro CD dela, sem mexer na música nem no filtro', async () => {
  const sorter = p.locator('#cd-sort');
  const pick = async name => {
    await sorter.tap();
    await p.locator('#layer .menu button').filter({ hasText: name }).tap();
    await p.waitForTimeout(100);
  };
  // Os CDs montados, da esquerda para a direita, com o do meio entre colchetes.
  const row = () => js(() => [...document.querySelectorAll('.cd-case')].sort((a, b) => a.dataset.offset - b.dataset.offset)
    .map(b => b.getAttribute('aria-label').replace(/^(?:Ouvir |Ver no aparelho: )(.*)$/, '[$1]').replace(/^Ver /, '')).join('/'));
  await g.album(album, 0);
  await g.playing('Manhã de Domingo');
  const at = await js(() => [V.player.current, V.player.time()]);
  await sorter.tap();
  const items = await p.locator('#layer .menu button').evaluateAll(l => l.map(b => (b.getAttribute('aria-checked') === 'true' ? '✓ ' : '') + b.textContent.trim()));
  ok(items.join('/') === 'Título de A a Z/✓ Artista e ano/Ano mais novo/Ouvidos por último/Mais tocados/Adicionados recentemente', 'as mesmas de Procurar: ' + items.join('/'));
  await p.keyboard.press('Escape');
  for (const [key, name, want] of [
    ['title', 'Título de A a Z', '[Café Lunar]/Janela Aberta/Maré Mansa'],
    ['year', 'Ano mais novo', '[Janela Aberta]/Maré Mansa/Noite na Cidade'],
    ['artist', 'Artista e ano', '[Noite na Cidade]/Janela Aberta/Órbita Baixa']
  ]) {
    await pick(name);
    ok(await row() === want && want.startsWith('[' + await title() + ']'), `${name}: ${await row()}`);
    ok(await sorter.getAttribute('aria-label') === `Ordenar (${name})` && await js(() => document.activeElement.id === 'cd-sort'), 'o botão diz a ordem de agora e fica com o foco: ' + await sorter.getAttribute('aria-label'));
    ok(await js(async () => (await V.store.kv('sorts', {})).cdAlbums) === key, name + ' não ficou guardada');
  }
  ok(await js(([id, t]) => V.player.current === id && V.player.isPlaying() && V.player.time() > t, at), 'a música mudou');
  await choose('artist', 'Ana Lume');
  await pick('Ano mais novo');
  ok(await row() === '[Janela Aberta]/Noite na Cidade' && await chip.textContent() === 'Ana Lume', 'só os CDs do artista, na ordem nova: ' + await row());
  await pick('Artista e ano');
  await choose('artist', 'Quarteto Lunar');
  ok(await title() === 'Café Lunar' && await sorter.isHidden(), 'com um CD só, não há o que ordenar');
  await chip.tap();
  // Curtidas e Mix do dia não entram na ordem: ela começa na primeira playlist da pessoa.
  const extra = await js(() => V.lib.createPlaylist('A primeira', [...V.lib.tracks.keys()].slice(0, 2)).id);
  await choose('playlist', 'A primeira');
  await pick('Mais faixas');
  ok(await row() === `Mix do dia/[${name}]/A primeira`, 'playlists pelo tamanho: ' + await row());
  await pick('Nome de A a Z');
  ok(await row() === `Mix do dia/[A primeira]/${name}`, 'playlists pelo nome: ' + await row());
  await js(id => V.lib.deletePlaylist(id), extra);
  await until(() => document.querySelector('#cd-sort').hidden, null, 'com uma playlist só, o botão sair');
  await chip.tap();
  // Só na estante; e num celular estreito com o timer contando, só em Procurar.
  const on = [];
  for (const [where, go, leave] of [
    ['encarte', () => tap('open'), shut],
    ['A seguir', () => p.keyboard.press('q'), () => g.back()],
    ['Tocando', () => p.locator('#fx-visual').tap(), () => p.locator('#fx-books').tap()]
  ]) {
    if (!await sorter.isVisible()) on.push('some na estante, antes de ' + where);
    await go();
    await p.waitForTimeout(150);
    if (await sorter.isVisible()) on.push('aparece em ' + where);
    await leave();
  }
  await js(() => V.player.sleepIn(45));
  for (const [width, want] of [[360, true], [340, false]]) {
    await p.setViewportSize({ width, height: 805 });
    if (await sorter.isVisible() !== want) on.push(`com o timer, a ${width} px: ${!want}`);
  }
  await js(() => V.player.sleepIn(0));
  await p.setViewportSize({ width: 390, height: 805 });
  ok(!on.length, on.join(' | '));
});
await step('playlists têm sua própria ordem, busca por nome e não mudam a sequência das faixas', async () => {
  const extra = await js(() => {
    const missing = Array.from({ length: 12 }, (_, i) => 'ausente-' + i);
    return V.lib.createPlaylist('A seleção', [...V.lib.tracks.keys()].slice(0, 2).concat(missing)).id;
  });
  const ids = await js(id => V.lib.playlists.get(id).ids.join(','), pl);
  await open('playlist');
  const own = async () => (await list.allTextContents()).slice(2).join('/');
  ok(await own() === 'A seleção/' + name, 'ordem inicial por nome: ' + await own());
  await finder.locator('[data-sort]').tap();
  await p.locator('.menu button').filter({ hasText: 'Mais faixas' }).tap();
  ok(await own() === name + '/A seleção', 'mais faixas primeiro: ' + await own());
  await field.fill('selecao');
  await until(() => document.querySelectorAll('.cd-find .fx-card').length === 1, null, 'busca por nome');
  ok((await finder.locator('.fx-card').textContent()).includes('2 faixas'), 'só conta as músicas presentes');
  await list.first().tap();
  await gone();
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
  await open('playlist');
  ok(await list.count() === 50, 'primeiro lote');
  await p.locator('.cd-results').evaluate(el => { el.scrollTop = el.scrollHeight; });
  await until(() => document.querySelectorAll('.cd-find .fx-card').length === 67, null, 'carregar o restante: Nova playlist, Mix do dia, a de antes e as 64');
  await field.fill('disco');
  await until(() => document.querySelector('.cd-more')?.textContent === 'Ver mais 60', null, 'quatro de cada tipo, até a pessoa pedir mais');
  await finder.locator('.cd-more').tap();
  ok(await list.count() === 54 && await js(() => document.activeElement.dataset.i === '4'), 'mais 50, com o foco na primeira delas');
  await field.fill('Disco 64');
  await until(() => document.querySelectorAll('.cd-find .fx-card').length === 1, null, 'a busca só encontrou as linhas já montadas');
  await list.first().tap();
  await gone();
  ok(await title() === 'Disco 64', 'o CD achado: ' + await title());
  ok(await btn('add').textContent() === 'Adicionar músicas', 'uma playlist vazia convida a pôr músicas');
  await js(() => { for (let i = 1; i <= 64; i++) V.lib.playlists.delete('teste-' + i); });
  await choose('playlist', 'uma playlist');
});
await step('uma playlist comprida abre na faixa que toca, e refeita continua no mesmo ponto', async () => {
  const id = await js(() => {
    const base = V.lib.tracks.get(V.player.current);
    const ids = Array.from({ length: 180 }, (_, i) => 'longa-' + i);
    ids.forEach((id, i) => V.lib.tracks.set(id, { ...base, id, title: 'Faixa longa ' + (i + 1) }));
    V.lib.playlists.set('longa', { id: 'longa', name: 'Longa', ids, updated: 0, created: 0 });
    Object.assign(window, { was: V.player.current });
    V.player.current = 'longa-120';
    return 'longa';
  });
  try {
    await js(id => V.fluxo.encarte.pick('playlist:' + id), id);
    const row = () => js(() => {
      const box = document.querySelector('#cd-print'), el = box.querySelector('.cd-row[aria-current]');
      return { pos: el?.dataset.pos, seen: !!el && el.offsetTop >= box.scrollTop && el.offsetTop + el.offsetHeight <= box.scrollTop + box.clientHeight, top: Math.round(box.scrollTop) };
    });
    const first = await row();
    ok(first.pos === '120' && first.seen, 'a faixa que toca ficou fora da vista: ' + JSON.stringify(first));
    await js(() => { document.querySelector('#cd-print').scrollTop = 5000; });
    await js(() => V.emit('art'));
    await p.waitForTimeout(500);
    ok((await row()).top === 5000, 'a lista voltou para trás: ' + JSON.stringify(await row()));
  } finally {
    await js(() => {
      V.player.current = window.was;
      V.lib.playlists.delete('longa');
      for (let i = 0; i < 180; i++) V.lib.tracks.delete('longa-' + i);
      V.emit('playlists');
    });
    await p.waitForTimeout(400);
  }
});
await step('uma playlist excluída não deixa o encarte antigo na tela', async () => {
  await choose('playlist', 'uma playlist');
  await tap('open');
  await js(id => V.lib.deletePlaylist(id), pl);
  await until(() => !document.querySelector('.cd-leaf') && document.querySelector('.cd-name h2'), null, 'o encarte sair com a playlist');
  ok(await title() === 'Mix do dia' && await p.locator('#fx-places').isVisible(), 'sem playlists da pessoa, fica o Mix do dia: ' + await title());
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
await step('personalizar e restaurar mantém a capa e não abre a rede no editor', async () => {
  await js(() => { V.fluxo.show(false); V.ui.go('ajustes'); });
  await p.click('.set-list [data-id=art]');
  await p.waitForSelector('#cd-set');
  const initial = await js(async () => {
    const a = [...V.lib.albums.values()].find(a => a.title === 'Janela Aberta');
    const data = V.rotulo.edition(a, false);
    return V.u.hashId((await V.rotulo.render(data)).toDataURL());
  });
  const open = async () => {
    await js(() => {
      const a = [...V.lib.albums.values()].find(a => a.title === 'Janela Aberta');
      void V.rotulo.edit(V.rotulo.edition(a, false));
    });
    await dialog.waitFor();
  };
  await open();
  ok(!await dialog.locator('[data-cd=web]').count(), 'a busca só deve estar nos Ajustes');
  const extra = () => dialog.locator('[data-cd=cover]:visible, [data-cd=reset]:visible').allTextContents();
  ok(!(await extra()).length, 'nada mudou ainda, e não há foto do disco: ' + await extra());
  await dialog.locator('.primary').tap();
  await dialog.waitFor({ state: 'hidden' });
  await p.waitForTimeout(150);
  ok(!await saved(), 'salvar sem mudar nada não vira uma escolha da pessoa');
  await open();
  await dialog.locator('input[type=file]').setInputFiles({ name: 'disco.jpg', mimeType: 'image/jpeg', buffer: art });
  await until(() => !document.querySelector('.cd-editor [type=checkbox]').checked, null, 'foto sem título');
  ok((await extra()).join() === 'Restaurar', 'depois de escolher: ' + await extra());
  await dialog.locator('.primary').tap();
  await until(async k => (await V.store.kv(k))?.image?.size > 0, key, 'gravar a imagem neste aparelho');
  await open();
  ok(!await dialog.locator('[type=checkbox]').isChecked(), 'reabre a cópia local');
  await dialog.locator('[data-cd=reset]').tap();
  await until(() => document.querySelector('.cd-editor [type=checkbox]').checked, null, 'restaurar arte da capa');
  await dialog.locator('.primary').tap();
  await until(async k => !await V.store.kv(k), key, 'apagar a escolha');
  ok(await js(async hash => {
    const a = [...V.lib.albums.values()].find(a => a.title === 'Janela Aberta');
    return V.u.hashId((await V.rotulo.render(V.rotulo.edition(a, false))).toDataURL()) === hash;
  }, initial), 'a capa original continua igual');
});
// A foto de um disco fora do centro, sobre fundo claro, como as que as pessoas mandam para o acervo.
const scan = Buffer.from(await js(async () => {
  const c = document.createElement('canvas');
  c.width = 900;
  c.height = 800;
  const g = c.getContext('2d');
  const ring = (r, color) => { g.fillStyle = color; g.beginPath(); g.arc(380, 420, r, 0, 2 * Math.PI); g.fill(); };
  g.fillStyle = '#f1f0ec';
  g.fillRect(0, 0, 900, 800);
  ring(330, '#0d6f73');
  g.fillStyle = '#e9c46a';
  g.font = '700 64px sans-serif';
  g.fillText('RÓTULO', 260, 250);
  ring(110, '#b9bcc0');
  ring(42, '#f1f0ec');
  return Array.from(new Uint8Array(await (await new Promise(done => c.toBlob(done, 'image/jpeg', .92))).arrayBuffer()));
}));
const MB = { GROUP: 'aaaaaaaa-abcd-1234-1234-123456789012', CD: '12345678-abcd-1234-1234-123456789012' };
await step('Ajustes insiste quando o serviço está cheio, acha a edição em CD e guarda a foto para uso sem rede', async () => {
  const calls = [];
  const route = /^https:\/\/(musicbrainz\.org|coverartarchive\.org|archive\.org)\//;
  const uuid = n => String(n).repeat(8) + '-1111-1111-1111-111111111111';
  const mock = async r => {
    const url = new URL(r.request().url());
    calls.push(url);
    const headers = { 'access-control-allow-origin': '*' };
    if (url.pathname === '/ws/2/release-group') {
      // O MusicBrainz recusa pedidos de todo mundo quando está cheio. A Trilha espera e pede de novo.
      if (calls.length <= 3) return r.fulfill({ status: 503, headers, json: { error: 'busy' } });
      const group = { title: 'Janela Aberta', 'primary-type': 'Album', 'first-release-date': '2025-03-01', 'artist-credit': [{ name: 'Ana Lume' }] };
      return r.fulfill({ headers, json: { count: 4, 'release-groups': [
        { ...group, id: 'id/inválido' }, { ...group, id: uuid(2), title: 'Outro' },
        { ...group, id: uuid(3), 'artist-credit': [{ name: 'Outra' }] }, { ...group, id: MB.GROUP }
      ] } });
    }
    if (url.pathname === '/ws/2/release') {
      const cd = { title: 'Janela Aberta', status: 'Official', media: [{ format: 'CD', 'track-count': 3 }], 'cover-art-archive': { count: 9, front: true, back: true } };
      return r.fulfill({ headers, json: { releases: [
        { ...cd, id: uuid(4), media: [{ format: 'Vinyl', 'track-count': 3 }] },
        { ...cd, id: uuid(5), 'cover-art-archive': { count: 2, front: true, back: true } },
        { ...cd, id: MB.CD }
      ] } });
    }
    if (url.pathname.endsWith(MB.CD)) return r.fulfill({ headers, json: { images: [
      { id: 1, approved: true, types: ['Front'], front: true },
      { id: 2, approved: true, types: ['Medium'], image: 'https://invalid.example/' },
      { id: 3, approved: false, types: ['Medium'] }
    ] } });
    return r.fulfill({ headers, contentType: 'image/jpeg', body: scan });
  };
  await p.route(route, mock);
  const toggle = p.locator('#cd-set [data-act=toggle-cd-art]');
  try {
    const target = await js(async () => {
      const a = [...V.lib.albums.values()].find(a => a.title === 'Janela Aberta');
      const t = V.lib.tracks.get(a.tracks[0]);
      t.src = 'blob';
      t.discPicture = false;
      const other = [...V.lib.albums.values()].find(a => a.title === 'Café Lunar');
      Object.assign(V.lib.tracks.get(other.tracks[0]), {src: 'blob', discPicture: true});
      V.u.sleep = ms => new Promise(done => setTimeout(done, ms / 20)); // as esperas entre pedidos, encurtadas
      const c = await V.rotulo.render(V.rotulo.edition(a, false));
      return { id: a.id, initial: V.u.hashId(c.toDataURL()) };
    });
    const hash = () => js(async id => V.u.hashId((await V.rotulo.render(V.rotulo.edition(V.lib.albums.get(id), false))).toDataURL()), target.id);
    ok(!calls.length && await toggle.getAttribute('aria-checked') === 'false', 'busca desligada por padrão');
    await toggle.tap();
    await until(() => V.rotulo.web.on && !V.rotulo.web.running && V.rotulo.web.found === 1, null, 'guardar o rótulo');
    const paths = calls.map(url => url.pathname);
    ok(calls.length === 7 && paths.slice(0, 4).every(x => x === '/ws/2/release-group') && calls[3].searchParams.get('query').includes('artist:"Ana Lume"') &&
      calls[4].searchParams.get('release-group') === MB.GROUP && paths[5] === '/release/' + MB.CD && paths[6].endsWith('/2-1200.jpg'),
      'pula exemplos, mídia com rótulo, edição sem fotos, capa e outro artista: ' + paths.join(' '));
    ok((await p.locator('#cd-status').textContent()).startsWith('1 rótulo encontrado em 2 álbuns.'), await p.locator('#cd-status').textContent());
    const downloaded = await hash();
    ok(downloaded !== target.initial && await js(async () => (await V.store.kv('settings')).webCD), 'aplica o rótulo e grava a preferência');
    // A borda do disco da foto cai na borda do CD: não sobra uma meia-lua do fundo claro em lado nenhum.
    const edge = await js(async id => {
      const c = await V.rotulo.render(V.rotulo.edition(V.lib.albums.get(id), false));
      const g = c.getContext('2d');
      return Array.from({ length: 24 }, (_, i) => {
        const a = i * Math.PI / 12, r = c.width * .455;
        return Array.from(g.getImageData(Math.round(c.width / 2 + r * Math.cos(a)), Math.round(c.width / 2 + r * Math.sin(a)), 1, 1).data);
      });
    }, target.id);
    ok(edge.every(([r, gr, b, al]) => r < 90 && gr > 70 && b > 70 && al > 200), 'a foto ficou fora do lugar: ' + JSON.stringify(edge.filter(x => x[0] >= 90)));
    // Quem preferir a capa troca no editor, e Restaurar traz a foto de volta.
    const edit = async act => {
      await js(id => void V.rotulo.edit(V.rotulo.edition(V.lib.albums.get(id), false)), target.id);
      await dialog.waitFor();
      // Um lugar só para os dois botões: um toque duplo não pode desfazer a troca, e o foco continua ali.
      const visible = () => dialog.locator('[data-cd=cover]:visible, [data-cd=reset]:visible').evaluateAll(list => list.map(b => b.dataset.cd).join());
      ok(await visible() === act, 'antes de trocar: ' + await visible());
      const button = dialog.locator(`[data-cd=${act}]`);
      await (act === 'cover' ? button.dblclick({ delay: 20 }) : button.press('Enter'));
      await until(act => document.querySelector('.cd-tip').textContent.startsWith(act === 'cover' ? 'Arraste a imagem' : 'Foto do disco'), act, 'trocar a arte: ' + act);
      await p.waitForTimeout(250);
      ok(await visible() === (act === 'cover' ? 'reset' : 'cover'), 'depois de trocar: ' + await visible());
      ok(await js(() => document.activeElement.dataset.cd) === await visible(), 'o foco se perdeu com o botão');
      await dialog.locator('.primary').tap();
      await until(async ([k, act]) => !!(await V.store.kv(k, null))?.cover === (act === 'cover'), [key, act], 'gravar a escolha');
    };
    await edit('cover');
    ok(await hash() === target.initial, 'usar a capa no lugar da foto');
    await edit('reset');
    ok(await hash() === downloaded, 'restaurar a foto do disco');
    await toggle.tap();
    await until(() => !V.rotulo.web.on, null, 'desligar');
    ok(await hash() === target.initial, 'desligar volta à arte da capa');
    await toggle.tap();
    await until(() => V.rotulo.web.on && !V.rotulo.web.running, null, 'reativar');
    ok(await hash() === downloaded && calls.length === 7, 'reutiliza a cópia local');
    await toggle.tap();
  } finally {
    await p.unroute(route, mock);
  }
});
await step('a busca desligada e ligada no meio não conta a mesma foto duas vezes', async () => {
  // Uma foto guardada até a 1.9.23 (sem v) é conferida de novo. A conferência demora, e a pessoa mexe no botão.
  await js(async () => {
    const k = 'cd-web:' + [...V.lib.albums.values()].find(a => a.title === 'Janela Aberta').id;
    const { v, ...old } = await V.store.kv(k);
    await V.store.put('kv', { k, v: old });
    const real = V.lib.decodeImage;
    const slow = new Promise(done => { window.__go = () => { V.lib.decodeImage = real; done(); }; });
    V.lib.decodeImage = async (...x) => { await slow; return real(...x); };
  });
  const toggle = p.locator('#cd-set [data-act=toggle-cd-art]');
  try {
    for (let i = 0; i < 3; i++) {
      await toggle.tap();
      await p.waitForTimeout(500); // o bastante para chegar à conferência, que está parada
    }
    ok(await js(() => V.rotulo.web.running && V.rotulo.web.total === 2 && !V.rotulo.web.found), 'a conferência devia estar no meio');
  } finally {
    await js(() => window.__go());
  }
  await until(() => V.rotulo.web.on && !V.rotulo.web.running, null, 'a busca acabar');
  ok((await p.locator('#cd-status').textContent()).startsWith('1 rótulo encontrado em 2 álbuns.'), await p.locator('#cd-status').textContent());
  await toggle.tap();
});
await step('desligar durante a busca cancela a resposta e mantém os rótulos locais', async () => {
  const id = await js(() => {
    const a = [...V.lib.albums.values()].find(a => a.title === 'Órbita Baixa');
    Object.assign(V.lib.tracks.get(a.tracks[0]), { src: 'blob', discPicture: false });
    return a.id;
  });
  const toggle = p.locator('#cd-set [data-act=toggle-cd-art]');
  let respond;
  const started = new Promise(resolve => {
    const pending = new Promise(done => { respond = done; });
    void p.route('https://musicbrainz.org/**', async r => {
      resolve();
      await pending;
      await r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { 'release-groups': [] } }).catch(() => {});
    }, { times: 1 });
  });
  await toggle.tap();
  await Promise.race([started, p.waitForTimeout(3000)]);
  ok(await js(() => V.rotulo.web.running), 'aguarda o servidor');
  await toggle.tap();
  await until(() => !V.rotulo.web.on && !V.rotulo.web.running, null, 'cancelar a busca');
  respond();
  await p.waitForTimeout(200);
  ok(!await js(id => V.rotulo.web.cached(id), id), 'não gravou resposta tardia');
});
await g.close();
await t.done();
