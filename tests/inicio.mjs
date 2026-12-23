// O Início (saudação, atalhos e prateleiras), no computador e no celular, com uma coleção montada aqui:
// 16 álbuns de 9 artistas, 4 playlists e uma escuta de cada tipo.
//
//   node tests/inicio.mjs
//
// O que ele guarda: cada cartão de "Continue ouvindo" diz o que é; no computador, nenhuma prateleira corta
// uma capa, em nenhuma largura de janela; as setas andam uma página exata e apagam no fim; a prateleira fica
// onde estava quando a tela é refeita ou quando a pessoa abre um álbum e volta; no celular, um título só e os
// atalhos dois a dois, sem buraco.

import { start, ok, PHONE } from './navegador.mjs';

const t = await start();

const seed = async () => {
  const L = V.lib;
  await L.removeDemo();
  const ALB = [['Farol de Dentro (Edição com Faixas Bônus)', 'Contraluz', 14], ['Prumo', 'Régua Norte', 10], ['Sete', 'Casa de Barro', 14], ['Janela de Abril', 'Ieda Luz', 11], ['Asfalto', 'Motor Sul', 9], ['Mil e Um Passos', 'Contraluz', 14], ['Amanhecer Cedo', 'Contraluz', 12], ['Travessia Curta', 'Contraluz', 12], ['Retratos do Interior', 'Quarteto Serrano', 13], ['Noites Elétricas', 'Néon', 8], ['Mar Aberto', 'Ieda Luz', 10], ['Cartas que Não Enviei', 'Ieda Luz', 12], ['Concreto', 'Motor Sul', 11], ['Sala de Espera', 'Os Ausentes', 10], ['Ao Vivo no Teatro Municipal (Deluxe)', 'Os Ausentes', 18], ['Voo Noturno', 'Néon', 9]];
  const now = Date.now();
  const by = [];
  for (const [i, [album, artist, n]] of ALB.entries()) {
    const c = Object.assign(document.createElement('canvas'), { width: 60, height: 60 });
    const g = c.getContext('2d');
    g.fillStyle = `hsl(${i * 47} 55% 45%)`;
    g.fillRect(0, 0, 60, 60);
    const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
    const cover = await L.coverFromBytes(new Uint8Array(await b.arrayBuffer()), 'image/jpeg');
    const ids = Array.from({ length: n }, (_, k) => `tini${i}x${k + 1}`);
    for (const [k, id] of ids.entries()) L.tracks.set(id, { id, src: 'blob', path: `Música/${artist}/${album}/${k + 1}.flac`, name: `${k + 1}.flac`, title: `Faixa ${k + 1} de ${album}`, artists: [artist], albumArtist: artist, album, year: 2000 + i, track: k + 1, trackTotal: n, disc: 1, discTotal: 1, genre: i % 2 ? 'Rock' : 'Jazz', codec: 'FLAC', duration: 200 + k, size: 2e7 + k, mtime: now, added: now - (ALB.length - i) * 36e5, plays: i < 7 ? 7 - i : 0, lastPlayed: 0, liked: 0, likedAt: 0, lyr: 0, cover });
    by.push(ids);
  }
  L.changed();
  const pa = L.createPlaylist('Para correr', [...by[0].slice(0, 6), ...by[5].slice(0, 6), ...by[6].slice(0, 6), ...by[7].slice(0, 5)]);
  const pb = L.createPlaylist('Para estudar à noite sem distração', [...by[1].slice(0, 5), ...by[9]]);
  L.createPlaylist('Treino', by[4].slice(0, 9));
  L.createPlaylist('Domingo', by[3].slice(0, 4));
  for (const i of [0, 2, 3, 4]) for (const id of by[i].slice(0, 3)) L.toggleLike(id);
  const alb = (i) => L.albumOf.get(by[i][0]);
  const who = (name) => [...L.artists.values()].find((r) => r.name === name).id;
  const heard = [['playlist', pa.id, by[0][0]], ['album', alb(0), by[0][1]], ['album', alb(1), by[1][0]], ['artist', who('Néon'), by[9][0]], ['liked', 'liked', by[4][0]], ['mix', 'mix', by[12][2]], ['playlist', pb.id, by[1][3]], ['genre', [...L.genres.values()].find((x) => x.name === 'Rock').id, by[3][0]], ['decade', 2010, by[13][1]], ['album', alb(8), by[8][0]], ['album', alb(13), by[13][1]], ['album', alb(2), by[2][0]]];
  L.history = heard.map(([type, id, tid], i) => ({ id: tid, at: now - i * 45 * 6e4, src: { type, id, name: '' } }));
  L.changed();
  V.ui.go('inicio', { force: true });
};
const shelf = (name) => `.shelf-s:has(h2:text-is("${name}"))`;
// As capas à vista numa prateleira: índice da primeira, quantas, e quanto cada ponta passa da seção (0 = inteira).
const seen = (name) => {
  const s = [...document.querySelectorAll('.shelf-s')].find((x) => x.querySelector('h2').textContent === name);
  const box = s.getBoundingClientRect();
  const all = [...s.querySelectorAll('.card .art')].map((a) => a.getBoundingClientRect());
  const vis = all.filter((r) => r.right > box.left + 2 && r.left < box.right - 2);
  return { first: all.indexOf(vis[0]), n: vis.length, total: all.length, left: Math.abs(vis[0].left - box.left), right: Math.abs(vis[vis.length - 1].right - box.right), w: vis[0].width };
};
const arrows = (name) => {
  const s = [...document.querySelectorAll('.shelf-s')].find((x) => x.querySelector('h2').textContent === name);
  const b = [...s.querySelectorAll('[data-dir]')];
  return b[0].offsetParent ? b.map((x) => x.getAttribute('aria-disabled') === 'true' ? 'apagada' : 'acesa').join(' ') : 'sem setas';
};

async function computador() {
  const g = await t.open('computador', { viewport: { width: 1290, height: 860 } });
  const { p, js, until, step } = g;
  await js(seed);
  await p.waitForSelector(shelf('Continue ouvindo'));

  await step('cada cartão de "Continue ouvindo" diz o que é', async () => {
    const got = await js(() => [...document.querySelectorAll('.shelf-s')][0].innerText && [...document.querySelectorAll('.shelf-s')[0].querySelectorAll('.card')].map((c) => `${c.querySelector('.c-t').textContent} | ${c.querySelector('.c-s').textContent}`));
    const want = ['Para correr | Playlist · 23 músicas', 'Farol de Dentro (Edição com Faixas Bônus) | Álbum · Contraluz', 'Prumo | Álbum · Régua Norte', 'Néon | Artista', 'Curtidas | 12 músicas', /^Mix do dia \| \d+ músicas$/, 'Para estudar à noite sem distração | Playlist · 13 músicas', /^Rock \| Gênero · \d+ músicas$/, /^Anos 2010 \| Década · \d+ músicas$/, 'Retratos do Interior | Álbum · Quarteto Serrano', 'Sala de Espera | Álbum · Os Ausentes', 'Sete | Álbum · Casa de Barro'];
    ok(got.length === want.length && want.every((w, i) => (w.test ? w.test(got[i]) : w === got[i])), 'cartões: ' + JSON.stringify(got));
    ok(await js(() => ['Curtidas', 'Mix do dia'].every((n) => [...document.querySelectorAll('.src-art')].some((a) => a.closest('.card').querySelector('.c-t').textContent === n && a.querySelectorAll('.mosaic img').length === 4))), 'Curtidas e Mix do dia deviam mostrar as capas das músicas deles');
  });

  await step('no alto, só os atalhos que não estão na barra lateral', async () => {
    const got = await js(() => [...document.querySelectorAll('.start')].filter((b) => b.offsetParent).map((b) => b.innerText.trim()));
    ok(got.join() === 'Mix do dia,Tocar tudo no aleatório', 'atalhos: ' + got.join());
    ok((await js(() => document.querySelector('#view h1').textContent)).match(/^(Bom dia|Boa tarde|Boa noite)$/), 'saudação');
  });

  await step('nenhuma capa cortada, em nenhuma largura de janela', async () => {
    const bad = [];
    for (let w = 760; w <= 2000; w += 20) {
      await p.setViewportSize({ width: w, height: 860 });
      await js(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      for (const name of ['Continue ouvindo', 'Novos na coleção', 'Seus artistas']) {
        const s = await js(seen, name);
        if (s.left > 1 || (s.n < s.total && s.right > 1) || s.w < 140 || s.w > 230) bad.push(`${name} a ${w} px: ${JSON.stringify(s)}`);
      }
    }
    await p.setViewportSize({ width: 1290, height: 860 });
    ok(!bad.length, bad.slice(0, 3).join(' · '));
  });

  await step('as setas andam uma página inteira e apagam nas pontas', async () => {
    const name = 'Continue ouvindo';
    const { n, total } = await js(seen, name);
    ok(n === 5 && total === 12, `cabem ${n} de ${total}`);
    ok((await js(arrows, name)) === 'apagada acesa', 'no começo: ' + (await js(arrows, name)));
    const next = p.locator(`${shelf(name)} [data-dir="1"]`);
    for (const first of [5, 7]) {
      await next.click();
      await until(([fn, name, first]) => { const s = new Function('return ' + fn)()(name); return s.first === first && s.left < 1 && s.right < 1; }, [String(seen), name, first], `a prateleira parar na capa ${first + 1}`);
    }
    await until(([fn, name]) => new Function('return ' + fn)()(name) === 'acesa apagada', [String(arrows), name], 'a seta da direita apagar no fim');
    ok(await js(() => document.activeElement.dataset.dir === '1'), 'a seta apagada devia continuar com o foco');
    // A janela muda e a prateleira continua certa: no fim de uma larga, a estreita ainda tem para onde ir.
    await p.setViewportSize({ width: 800, height: 860 });
    await until(([fn, name]) => new Function('return ' + fn)()(name).startsWith('acesa'), [String(arrows), name], 'as setas depois de estreitar a janela');
    await p.setViewportSize({ width: 1290, height: 860 });
  });

  await step('a prateleira fica no lugar quando a tela é refeita', async () => {
    const name = 'Novos na coleção';
    await p.locator(`${shelf(name)} [data-dir="1"]`).click();
    await until(([fn, name]) => { const s = new Function('return ' + fn)()(name); return s.first === 5 && s.left < 1; }, [String(seen), name], 'a segunda página');
    await js(() => { V.lib.changed(); V.ui.refresh(); });
    const s = await js(seen, name);
    ok(s.first === 5 && s.left < 1, 'depois de refazer a tela: ' + JSON.stringify(s));
    ok(await js(() => { const b = document.activeElement; return b.dataset.dir === '1' && b.closest('section').querySelector('h2').textContent === 'Novos na coleção'; }), 'o foco devia ficar na seta da mesma prateleira');
    await until(([fn, name]) => new Function('return ' + fn)()(name) === 'acesa acesa', [String(arrows), name], 'as duas setas acesas no meio');
  });

  await step('abrir um álbum e voltar: a tela e a prateleira estão onde estavam', async () => {
    const name = 'Novos na coleção';
    await p.locator(`${shelf(name)} .card .c-t`).nth(6).click();
    await p.waitForSelector('.hero');
    ok((await js(arrows, 'Mais de Néon')) === 'sem setas', 'uma prateleira que cabe inteira não tem setas');
    await p.click('#back');
    await p.waitForSelector(shelf(name));
    const s = await js(seen, name);
    ok(s.first === 5 && s.left < 1, 'depois de voltar: ' + JSON.stringify(s));
  });

  await step('pelo teclado: as setas passam de cartão em cartão, sempre com a capa inteira', async () => {
    const name = 'Seus artistas';
    await p.locator(`${shelf(name)} .card .c-t`).first().focus();
    for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowRight');
    await p.waitForTimeout(300);
    const r = await js(() => { const c = document.activeElement.closest('.card'); const s = c.closest('.shelf-s').getBoundingClientRect(); const a = c.querySelector('.art').getBoundingClientRect(); return { i: [...c.parentElement.children].indexOf(c), left: a.left - s.left, right: s.right - a.right }; });
    ok(r.i === 6 && r.left > -1 && r.right > -1, JSON.stringify(r));
  });
  await g.close();
}

async function celular() {
  const g = await t.open('celular', PHONE);
  const { p, js, until, step } = g;
  await js(seed);
  await p.waitForSelector(shelf('Continue ouvindo'));

  await step('um título só: a saudação fica na barra do alto', async () => {
    const r = await js(() => ({ top: document.querySelector('#top-title').textContent, h1: document.querySelector('#view h1').getBoundingClientRect().width, text: document.querySelector('#view h1').textContent }));
    ok(/^(Bom dia|Boa tarde|Boa noite)$/.test(r.top) && r.top === r.text && r.h1 <= 1, JSON.stringify(r));
  });

  const starts = () => js(() => [...document.querySelectorAll('.start')].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return { text: b.innerText.trim(), x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), cut: b.scrollWidth > b.clientWidth }; }));
  await step('os atalhos dois a dois, do mesmo tamanho e sem buraco', async () => {
    for (const w of [320, 360, 412]) {
      await p.setViewportSize({ width: w, height: 780 });
      const b = await starts();
      ok(b.map((x) => x.text).join() === 'Curtidas,Mix do dia,Tocar tudo,Retrospectiva', 'atalhos: ' + JSON.stringify(b));
      ok(b[0].y === b[1].y && b[2].y === b[3].y && b[0].x === b[2].x && b[1].x === b[3].x && b.every((x) => x.w === b[0].w && x.h >= 44 && !x.cut), `a ${w} px: ` + JSON.stringify(b));
      ok(b[0].x === w - b[1].x - b[1].w, `as margens dos dois lados a ${w} px: ` + JSON.stringify(b));
      ok(await js(() => [document.scrollingElement, document.querySelector('#main')].every((e) => e.scrollWidth <= e.clientWidth)), `a tela rola de lado a ${w} px`);
    }
    // Sem curtidas sobram três: o último ocupa a linha inteira.
    await js(() => { for (const x of [...V.lib.tracks.values()]) if (x.liked) V.lib.toggleLike(x.id); V.ui.refresh(); });
    const b = await starts();
    ok(b.length === 3 && b[2].x === b[0].x && b[2].w === b[1].x + b[1].w - b[0].x, 'com três: ' + JSON.stringify(b));
  });

  await step('a prateleira vai de uma borda à outra da tela e mostra que há mais', async () => {
    const r = await js(() => { const s = document.querySelector('.shelf'); const b = s.getBoundingClientRect(); const c = [...s.querySelectorAll('.card .art')].map((x) => x.getBoundingClientRect()); return { left: b.left, right: innerWidth - b.right, first: c[0].left, title: document.querySelector('.shelf-s h2').getBoundingClientRect().left, cut: c.filter((x) => x.left < innerWidth && x.right > innerWidth).length }; });
    ok(r.left === 0 && r.right === 0 && Math.abs(r.first - r.title) < 1 && r.cut === 1, JSON.stringify(r));
  });

  await step('com o dedo: a prateleira para com uma capa alinhada ao título', async () => {
    const y = await js(() => { const r = document.querySelector('.shelf .art').getBoundingClientRect(); return r.top + r.height / 2; });
    await g.swipe(330, y, 60, y, { hold: 120 });
    await until(() => { const s = document.querySelector('.shelf'); const x = document.querySelector('.shelf-s h2').getBoundingClientRect().left; return s.scrollLeft > 50 && [...s.querySelectorAll('.card .art')].some((a) => Math.abs(a.getBoundingClientRect().left - x) < 1.5); }, null, 'a prateleira parar alinhada');
  });

  await step('tocar num cartão abre, e o Voltar do Android traz a tela onde estava', async () => {
    const at = await js(() => document.querySelector('.shelf').scrollLeft);
    const card = await js(() => { const c = [...document.querySelectorAll('.shelf .card')].find((x) => x.getBoundingClientRect().left > 0); const r = c.getBoundingClientRect(); return { name: c.querySelector('.c-t').textContent, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await p.touchscreen.tap(card.x, card.y);
    await until((n) => document.querySelector('.hero h1')?.textContent === n, card.name, 'abrir ' + card.name);
    await g.back();
    await p.waitForSelector(shelf('Continue ouvindo'));
    ok(Math.abs((await js(() => document.querySelector('.shelf').scrollLeft)) - at) < 2, 'a prateleira devia estar em ' + at);
  });
  await g.close();
}

// A Trilha aberta de um dia para o outro, no computador que ninguém desliga.
async function noite() {
  const g = await t.open('de um dia para o outro', { viewport: { width: 1290, height: 860 }, timezoneId: 'America/Sao_Paulo' }, (ctx) => ctx.clock.install({ time: new Date('2026-12-23T23:50:00-03:00') }));
  const { p, js, step } = g;
  await js(seed);
  await p.clock.runFor(1500);
  const title = () => js(() => document.querySelector('#view h1').textContent);
  const shown = () => js(() => [...document.querySelectorAll('#view .tr .tn')].slice(0, 6).map((x) => x.firstChild.textContent.trim()));
  const mix = () => js(() => V.lib.dailyMix().slice(0, 6).map((id) => V.lib.tracks.get(id).title));

  await step('no Início, o "Boa noite" vira "Bom dia" sozinho', async () => {
    ok((await title()) === 'Boa noite', 'às 23h50: ' + (await title()));
    await p.clock.fastForward('08:30:00');
    await p.clock.runFor(2000);
    ok((await title()) === 'Bom dia', 'às 8h20 do dia seguinte: ' + (await title()));
  });

  await step('o Mix do dia aberto troca para o do dia novo, e só quando o dia muda', async () => {
    await js(() => V.ui.go('mix'));
    await p.clock.runFor(800);
    const was = await shown();
    ok(was.length === 6 && was.join() === (await mix()).join(), 'o mix na tela: ' + was.join());
    await js(() => (window.__tela = document.querySelector('#view').firstElementChild));
    await p.clock.runFor('02:00');
    ok(await js(() => window.__tela === document.querySelector('#view').firstElementChild), 'no mesmo dia, a tela se refez à toa');
    await p.clock.fastForward('24:00:00');
    await p.clock.runFor(2000);
    const now = await shown();
    ok(now.join() === (await mix()).join() && now.join() !== was.join(), 'no dia seguinte continuava o mix de ontem: ' + now.join());
  });
  await g.close();
}

await Promise.all([computador(), celular(), noite()]);
await t.done();
