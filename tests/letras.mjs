// A busca de letras na internet (js/letras.js) e o volume da tela "Tocando agora", num Chromium de verdade: no
// computador, no celular simulado e dentro de uma página que embute a Trilha. Quem responde é o LRCLIB de mentira
// de tests/lrclib.mjs, com letras inventadas; nenhum teste fala com o serviço de verdade.
//
//   node tests/letras.mjs
//   node tests/letras.mjs celular      só alguns grupos (computador, falhas, volume, celular, dentro)
//   CAPTURAS=pasta node tests/letras.mjs

import { start, ok, PC, PHONE } from './navegador.mjs';
import { lrclib, lrc, verse } from './lrclib.mjs';

const t = await start({ expected: /Failed to load resource/ }); // os 404 e as quedas que o teste provoca
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} (devia ser ${JSON.stringify(b)})`);

const WHO = 'Trio Garoa';
const records = () => [
  { id: 11, trackName: 'Manhã', artistName: WHO, albumName: 'Céu', duration: 60, lines: 12 },
  { id: 12, trackName: 'Manhã', artistName: WHO, albumName: 'Céu (Edição Especial)', duration: 75, lines: 9 },
  { id: 13, trackName: 'Manhã (Ao Vivo)', artistName: WHO, albumName: 'No Cais', duration: 92, text: 'Só o texto\nda versão ao vivo' },
  { id: 21, trackName: 'Vento Norte', artistName: WHO, albumName: 'Céu', duration: 45, text: 'Primeiro verso do vento\nSegundo verso do vento' },
  { id: 41, trackName: 'Areia', artistName: WHO, albumName: 'Céu', duration: 30, instrumental: true },
  { id: 51, trackName: 'Outro Nome', artistName: 'Garoa Trio', albumName: 'Céu', duration: 40, lines: 7 },
  { id: 61, trackName: 'Só Texto', artistName: 'Ana Lume', albumName: 'Mar', duration: 50, lines: 10 },
  { id: 71, trackName: 'Com Tempos', artistName: 'Ana Lume', albumName: 'Mar', duration: 50, lines: 10 },
];
// Seis músicas de verdade (WAV curtos e mudos), importadas como arquivos, com dois .lrc ao lado.
const SONGS = [
  [`${WHO}/Céu/01 Manhã.wav`, 60],
  [`${WHO}/Céu/02 Vento Norte.wav`, 45],
  [`${WHO}/Céu/03 Sem Registro.wav`, 40],
  [`${WHO}/Céu/04 Areia.wav`, 30],
  ['Ana Lume/Mar/01 Com Tempos.wav', 50, lrc('o arquivo', 8)],
  ['Ana Lume/Mar/02 Só Texto.wav', 50, 'O texto que veio no arquivo\nem duas linhas'],
];
async function fill(g, list = SONGS) {
  await g.js(async (songs) => {
    const wav = (s) => {
      const n = s * 3000;
      const b = new DataView(new ArrayBuffer(44 + n));
      const w = (at, x) => [...x].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
      w(0, 'RIFF'), b.setUint32(4, 36 + n, true), w(8, 'WAVEfmt '), b.setUint32(16, 16, true), b.setUint16(20, 1, true), b.setUint16(22, 1, true);
      b.setUint32(24, 3000, true), b.setUint32(28, 3000, true), b.setUint16(32, 1, true), b.setUint16(34, 8, true), w(36, 'data'), b.setUint32(40, n, true);
      new Uint8Array(b.buffer, 44).fill(128);
      return b.buffer;
    };
    const list = songs.flatMap(([path, s, lyr]) => {
      const name = path.split('/').pop();
      const out = [{ path, file: new File([wav(s)], name, { type: 'audio/wav' }) }];
      if (lyr) out.push({ path: path.replace('.wav', '.lrc'), file: new File([lyr], name.replace('.wav', '.lrc')) });
      return out;
    });
    await V.ui.importFlow(list);
  }, list);
  await g.until(() => [...V.lib.tracks.values()].filter((x) => x.src === 'blob').length === 6, null, 'as músicas entrarem', 20000);
}
const play = async (g, title) => {
  await g.js((title) => V.player.playContext([[...V.lib.tracks.values()].find((x) => x.title === title && x.src === 'blob').id], 0, null), title);
  await g.playing(title);
};
const track = (g, title) => g.js((title) => { const x = [...V.lib.tracks.values()].find((x) => x.title === title && x.src === 'blob'); return { lyr: x.lyr, k: x.lyrWeb ? x.lyrWeb.k : '', ref: (x.lyrWeb && x.lyrWeb.ref) || 0 }; }, title);
const panel = (g) => g.js(() => document.querySelector('#np-panel').innerText.trim());
const has = (g, text, msg) => g.until((x) => document.querySelector('#np-panel').innerText.includes(x), text, msg || `o painel mostrar “${text}”`);
const act = (g, name, where = '#np-panel') => (g.touches ? g.p.tap(`${where} [data-act="${name}"]`) : g.p.click(`${where} [data-act="${name}"]`));
const hits = (g) => g.js(() => [...document.querySelectorAll('.lyr-hit')].map((x) => [x.querySelector('b').textContent, x.querySelector('.t').textContent, x.querySelector('.how').textContent]));
const idle = (g) => g.until(() => !V.letras.running, null, 'a busca da biblioteca terminar', 30000);
const reload = async (g) => {
  await g.p.waitForTimeout(400);
  await g.p.reload();
  await g.p.waitForSelector('html.ready', { timeout: 30000 });
};
const fits = (g) =>
  g.js(async () => {
    await Promise.all(document.getAnimations().filter((a) => a.effect.getComputedTiming().endTime < 2000).map((a) => a.finished.catch(() => {}))); // a janela abre crescendo
    const out = [];
    const d = document.documentElement;
    if (d.scrollWidth > innerWidth) out.push(`a página ficou com ${d.scrollWidth} px de largura`);
    for (const el of document.querySelectorAll('#np-panel button, .dlg button, .dlg input, .lyr-hit > *')) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      if (r.left < 0 || r.right > innerWidth + 0.5) out.push(`${el.textContent.trim().slice(0, 30) || el.id} sai da tela (${Math.round(r.left)} a ${Math.round(r.right)})`);
      if (el.tagName === 'BUTTON' && matchMedia('(pointer: coarse)').matches && r.height < 43.5) out.push(`${el.textContent.trim().slice(0, 30)}: ${Math.round(r.height)} px de altura`);
    }
    return out;
  });

/* =================== computador: ligar, acompanhar, trocar, voltar =================== */
async function computador() {
  const fake = lrclib(records());
  const g = await t.open('computador', PC, fake.on);
  await fill(g);

  await g.step('com a busca desligada, o painel explica e oferece; nada sai do aparelho', async () => {
    await play(g, 'Manhã');
    await g.js(() => V.ui.openNp('lyrics'));
    await has(g, 'Buscar letras na internet');
    const text = await panel(g);
    ok(/LRCLIB/.test(text) && /só o nome da música, o do artista e a duração/.test(text), 'devia dizer de onde vêm e o que vai para a internet: ' + text);
    await g.p.waitForTimeout(900);
    eq(fake.calls, [], 'pedidos antes de ligar');
    await g.shot('1 oferta');
  });

  await g.step('um clique liga: a letra chega, acompanha a música e diz de onde veio', async () => {
    await act(g, 'lyr-on');
    await has(g, verse('Manhã', 0));
    ok(await g.js(() => document.querySelector('#np').contains(document.activeElement)), 'o foco devia ficar na tela “Tocando agora”');
    eq(await g.js(() => document.querySelectorAll('#np-panel .ln').length), 12, 'versos');
    for (const [at, i] of [[13, 2], [41, 8], [1, 0]]) {
      await g.js((at) => V.player.seek(at), at);
      await g.until((x) => document.querySelector('#np-panel .ln.on')?.textContent === x, verse('Manhã', i), `a linha dos ${at} s acender`);
    }
    await g.p.locator('#np-panel .ln').nth(5).click();
    await g.until(() => Math.abs(V.player.time() - 25) < 1.5, null, 'o clique num verso levar a música até ele');
    ok(/Letra do LRCLIB/.test(await panel(g)), 'faltou dizer de onde veio');
    await g.shot('2 letra');
  });

  await g.step('vão só título, artista e duração; sem cookie, sem a página de origem e sem nome do app', async () => {
    await idle(g);
    eq(fake.calls[0], `get|Manhã|${WHO}|60`, 'primeiro pedido, o da música que está tocando');
    ok(fake.calls.every((c) => /^(get\|[^|]+\|[^|]+\|\d+|search\|[^|]+\|[^|]+)$/.test(c)), 'pedido com algo a mais: ' + fake.calls.join('  '));
    ok(!fake.calls.some((c) => /Com Tempos/.test(c)), 'a música que já tem letra com os tempos foi procurada');
    ok(!fake.calls.some((c) => /Janela Aberta|Bicicleta/.test(c)), 'músicas de exemplo foram procuradas');
    for (const h of fake.headers) {
      const odd = Object.entries(h).filter(([k, v]) => ['referer', 'cookie', 'authorization'].includes(k) || /trilha|spotify/i.test(k + v));
      ok(!odd.length, 'cabeçalho a mais: ' + JSON.stringify(odd));
    }
  });

  await g.step('a biblioteca inteira: cada música ficou com o que o LRCLIB tem, e as letras dos arquivos continuam', async () => {
    eq(await track(g, 'Manhã'), { lyr: 2, k: 'auto', ref: 11 }, 'Manhã');
    eq(await track(g, 'Vento Norte'), { lyr: 1, k: 'auto', ref: 21 }, 'Vento Norte, só o texto');
    eq(await track(g, 'Sem Registro'), { lyr: 0, k: 'none', ref: 0 }, 'Sem Registro');
    eq(await track(g, 'Areia'), { lyr: 0, k: 'inst', ref: 0 }, 'Areia, instrumental');
    eq(await track(g, 'Com Tempos'), { lyr: 2, k: '', ref: 0 }, 'Com Tempos: a do arquivo não é tocada');
    eq(await track(g, 'Só Texto'), { lyr: 2, k: 'auto', ref: 61 }, 'Só Texto: o texto deu lugar à que acompanha');
    await play(g, 'Com Tempos');
    await has(g, verse('o arquivo', 0));
    ok(!/LRCLIB/.test(await panel(g)), 'a letra do arquivo não é do LRCLIB');
    await play(g, 'Vento Norte');
    await has(g, 'Segundo verso do vento');
    await play(g, 'Areia');
    await has(g, 'Instrumental');
  });

  await g.step('sem internet e depois de recarregar, a letra continua no aparelho', async () => {
    fake.mode = 'rede';
    await reload(g);
    await play(g, 'Manhã');
    await g.js(() => V.ui.openNp('lyrics'));
    await has(g, verse('Manhã', 11));
    await g.js(() => V.player.seek(31));
    await g.until((x) => document.querySelector('#np-panel .ln.on')?.textContent === x, verse('Manhã', 6), 'a letra acompanhar sem internet');
    ok(await g.js(() => V.letras.on), 'a escolha de ligar não foi guardada');
    fake.mode = 'ok';
  });

  await g.step('não encontrada: “Procurar com outro nome”, escolher na lista, e a escolha fica', async () => {
    await play(g, 'Sem Registro');
    await has(g, 'Letra não encontrada');
    await act(g, 'lyr-pick');
    await g.until(() => /Nenhuma letra com esse nome/.test(document.querySelector('#lyr-hits')?.textContent), null, 'a primeira busca não achar nada');
    eq(await g.js(() => document.querySelector('#lyr-q').value), `${WHO} Sem Registro`, 'a busca sugerida');
    ok(await g.js(() => document.activeElement.id === 'lyr-q'), 'no computador o foco começa no campo');
    await g.p.fill('#lyr-q', 'garoa outro nome');
    await g.p.keyboard.press('Enter');
    await g.until(() => document.querySelector('.lyr-hit'), null, 'a lista aparecer');
    eq(await hits(g), [['Outro Nome', '0:40', 'Acompanha']], 'a lista');
    await g.shot('3 outro nome');
    await g.p.click('.lyr-hit');
    await has(g, verse('Outro Nome', 0));
    await g.toast('Letra guardada');
    eq(await track(g, 'Sem Registro'), { lyr: 2, k: 'mine', ref: 51 }, 'a escolha');
    await g.js(() => V.letras.run(true));
    await idle(g);
    eq(await track(g, 'Sem Registro'), { lyr: 2, k: 'mine', ref: 51 }, '“Procurar de novo” não mexe na escolha');
  });

  await g.step('trocar: a lista mostra a atual, a duração e quais acompanham', async () => {
    await play(g, 'Manhã');
    await has(g, 'Letra do LRCLIB');
    await act(g, 'lyr-pick');
    await g.until(() => document.querySelectorAll('.lyr-hit').length === 3, null, 'as três letras');
    eq(await hits(g), [['Manhã', '1:00', 'Atual'], ['Manhã', '1:15', 'Acompanha'], ['Manhã (Ao Vivo)', '1:32', 'Só o texto']], 'a lista, a de mesma duração antes');
    eq(await g.js(() => [...document.querySelectorAll('.lyr-hit .same')].map((x) => x.textContent)), ['1:00'], 'a duração igual em destaque');
    eq(await fits(g), [], 'a janela');
    await g.shot('4 trocar');
    await g.p.locator('.lyr-hit').nth(2).click();
    await has(g, 'da versão ao vivo');
    await g.toast('Letra trocada');
    eq(await track(g, 'Manhã'), { lyr: 1, k: 'mine', ref: 13 }, 'a troca');
  });

  await g.step('pelo menu ⋯: tirar a letra, e abrir um .lrc antigo, com acentos do Windows', async () => {
    await g.p.click('#np [data-act="np-menu"]');
    await g.menu('Trocar letra…');
    await g.p.click('.dlg .btn:has-text("Tirar a letra")');
    await has(g, 'Você tirou a letra desta música');
    eq(await track(g, 'Manhã'), { lyr: 0, k: 'off', ref: 0 }, 'sem letra');
    await g.p.click('#np [data-act="np-menu"]');
    await g.menu('Buscar letra…');
    const [chooser] = await Promise.all([g.p.waitForEvent('filechooser'), g.p.click('.dlg .btn:has-text("Abrir arquivo .lrc")')]);
    await chooser.setFiles({ name: 'letra.lrc', mimeType: 'text/plain', buffer: Buffer.from('[00:01.00]Coração\n[00:03.00]Manhã\n[00:09.00]Não é só', 'latin1') });
    await has(g, 'Coração');
    ok(!/LRCLIB/.test(await panel(g)), 'a do arquivo escolhido não é do LRCLIB');
    eq(await track(g, 'Manhã'), { lyr: 2, k: 'mine', ref: 0 }, 'a do arquivo escolhido');
  });

  await g.step('a música que veio com texto: voltar para a letra do arquivo', async () => {
    await play(g, 'Só Texto');
    await has(g, verse('Só Texto', 0));
    await act(g, 'lyr-pick');
    await g.p.click('.dlg .btn:has-text("Usar a do arquivo")');
    await has(g, 'O texto que veio no arquivo');
    eq(await track(g, 'Só Texto'), { lyr: 1, k: 'own', ref: 0 }, 'a do arquivo');
    await g.js(() => V.letras.run(true));
    await idle(g);
    eq((await track(g, 'Só Texto')).k, 'own', 'a busca não troca de novo');
  });

  await g.step('Ajustes: o resumo, “Procurar de novo”, desligar e ligar', async () => {
    await g.js(() => (V.ui.closeNp(), V.ui.go('ajustes')));
    await g.p.click('.set-list [data-id=lyr]');
    await g.p.waitForSelector('#lyr-set');
    const status = () => g.js(() => document.querySelector('#lyr-status').textContent);
    ok(/3 músicas com letra que acompanha, 2 só com o texto, 1 sem letra\./.test(await status()), 'resumo: ' + (await status()));
    await g.js(() => document.querySelector('#lyr-set').scrollIntoView({ block: 'center' }));
    await g.shot('5 ajustes');
    const n = fake.calls.length;
    await g.p.click('#lyr-again');
    await idle(g);
    ok(fake.calls.length > n, '“Procurar de novo” não procurou');
    ok(fake.calls.slice(n).every((c) => /Vento Norte|Areia/.test(c)), 'só as que não têm letra que acompanhe: ' + fake.calls.slice(n).join('  '));
    await g.p.click('#lyr-set [data-act="toggle-lyr"]');
    await g.until(() => /^Desligado/.test(document.querySelector('#lyr-status').textContent) && document.querySelector('#lyr-again').hidden, null, 'desligar');
    ok(await g.js(() => document.activeElement.getAttribute('role') === 'switch'), 'o foco devia continuar no botão');
    await reload(g);
    eq(await g.js(() => [V.letras.on, V.ui.settings.webLyr]), [false, false], 'desligada depois de recarregar');
    const m = fake.calls.length;
    await play(g, 'Areia');
    await g.p.waitForTimeout(900);
    eq(fake.calls.length, m, 'pedidos com a busca desligada');
  });
  await g.close();
}

/* =================== quando a busca não anda: sem internet, serviço fora do ar, trocas no meio =================== */
async function falhas() {
  const fake = lrclib(records());
  fake.mode = 'fora';
  const g = await t.open('falhas', PC, fake.on);
  await fill(g);

  await g.step('o serviço fora do ar: o painel diz, nada fica marcado como sem letra, e “Tentar agora” resolve', async () => {
    await play(g, 'Manhã');
    await g.js(() => V.ui.openNp('lyrics'));
    await act(g, 'lyr-on');
    await has(g, 'A busca não respondeu');
    await idle(g);
    ok(await g.js(() => [...V.lib.tracks.values()].every((x) => !x.lyrWeb)), 'alguma música ficou marcada');
    ok(fake.calls.length <= 5, `insistiu demais: ${fake.calls.length} pedidos`);
    fake.mode = 'ok';
    await act(g, 'lyr-retry');
    await has(g, verse('Manhã', 0));
    await g.until(() => V.letras.total === 4 || !V.letras.running, null, 'a biblioteca continuar');
    await idle(g);
    eq(await track(g, 'Vento Norte'), { lyr: 1, k: 'auto', ref: 21 }, 'a busca da biblioteca continuou sozinha');
  });

  await g.step('sem internet: o painel diz, e a letra chega quando a conexão volta', async () => {
    await g.js(async () => {
      const x = [...V.lib.tracks.values()].find((x) => x.title === 'Só Texto');
      await V.lib.setLyrics(x.id, 'own');
      Object.assign(x, { lyr: 0 });
      delete x.lyrWeb;
      await V.store.del('lyrics', x.id);
    });
    fake.mode = 'rede';
    await g.p.context().setOffline(true);
    await play(g, 'Só Texto');
    await has(g, 'Sem internet');
    fake.mode = 'ok';
    await g.p.context().setOffline(false);
    await has(g, verse('Só Texto', 0), 'a letra chegar com a conexão');
  });

  await g.step('trocar de música com a resposta a caminho: cada letra fica com a sua', async () => {
    await g.js(async () => {
      for (const x of V.lib.tracks.values()) {
        if (x.src !== 'blob' || !['Manhã', 'Vento Norte'].includes(x.title)) continue;
        await V.store.del('lyrics', x.id);
        x.lyr = 0;
        delete x.lyrWeb;
      }
      const send = V.letras.send;
      V.letras.send = async (url) => (await new Promise((r) => setTimeout(r, /Manh/.test(url) ? 1500 : 100)), send(url));
    });
    await play(g, 'Manhã');
    await has(g, 'Buscando a letra…');
    await g.p.waitForTimeout(700);
    await play(g, 'Vento Norte');
    await has(g, 'Primeiro verso do vento');
    await g.until(() => [...V.lib.tracks.values()].some((x) => x.title === 'Manhã' && x.lyr === 2), null, 'a de “Manhã” chegar');
    ok(/Primeiro verso do vento/.test(await panel(g)), 'a letra de “Manhã” apareceu na música errada');
  });

  await g.step('a lista de letras sem resposta diz o que houve, e a busca seguinte funciona', async () => {
    fake.mode = 'fora';
    await g.p.click('#np [data-act="np-menu"]');
    await g.menu('Trocar letra…');
    await g.until(() => /não respondeu/.test(document.querySelector('#lyr-hits')?.textContent), null, 'o aviso');
    fake.mode = 'ok';
    await g.p.click('.dlg .pick-q .btn');
    await g.until(() => document.querySelector('.lyr-hit'), null, 'a lista');
    await g.p.keyboard.press('Escape');
    await g.until(() => !document.querySelector('.dlg'), null, 'Esc fechar a janela');
    ok(await g.js(() => !document.querySelector('#np').hidden), 'Esc fechou também a tela “Tocando agora”');
  });

  await g.step('reler o arquivo não perde a letra escolhida nem a que a busca achou', async () => {
    await g.js(async () => {
      const x = [...V.lib.tracks.values()].find((x) => x.title === 'Vento Norte');
      await V.lib.setLyrics(x.id, 'mine', 'A que eu escolhi', 99);
    });
    // o mesmo caminho com outra data: é lido de novo
    await fill(g);
    eq(await track(g, 'Vento Norte'), { lyr: 1, k: 'mine', ref: 99 }, 'a escolhida');
    eq(await track(g, 'Manhã'), { lyr: 2, k: 'auto', ref: 11 }, 'a que a busca achou');
    eq(await track(g, 'Com Tempos'), { lyr: 2, k: '', ref: 0 }, 'a do arquivo');
  });

  await g.step('no lugar do arquivo, outra gravação: a letra antiga sai, e não passa por “a do arquivo”', async () => {
    await fill(g, [[`${WHO}/Céu/01 Manhã.wav`, 90]]); // era de 60 s
    await g.js(() => V.letras.run());
    await idle(g);
    eq(await track(g, 'Manhã'), { lyr: 1, k: 'auto', ref: 12 }, 'só o texto: nenhuma tem 90 s');
    eq(await g.js(async () => (await V.lib.lyricsOf([...V.lib.tracks.values()].find((x) => x.title === 'Manhã' && x.src === 'blob'))).own), '', 'a letra que teria vindo no arquivo');
  });
  await g.close();
}

/* =================== volume em "Tocando agora" =================== */
async function volume() {
  const fake = lrclib(records());
  const g = await t.open('volume', PC, fake.on);

  await g.step('músicas de exemplo: sem oferta e sem busca, e o menu delas não fala de letra', async () => {
    await g.js(() => V.letras.setOn(true));
    await g.album('Janela Aberta', 2);
    await g.playing('Bicicleta');
    await g.js(() => V.ui.openNp('lyrics'));
    await has(g, 'Sem letra');
    ok(!(await g.js(() => document.querySelector('#np-panel button'))), 'não devia haver botão');
    await g.p.click('#np [data-act="np-menu"]');
    ok(!/letra/i.test(await g.js(() => document.querySelector('.menu').textContent)), 'o menu fala de letra');
    await g.js(() => V.ui.closeMenu());
    await g.p.waitForTimeout(700);
    eq(fake.calls, [], 'pedidos por músicas de exemplo');
  });

  await g.step('a barra muda o volume, e a da tela de baixo acompanha', async () => {
    const r = await g.p.locator('#np-vol').boundingBox();
    await g.p.mouse.click(r.x + r.width * 0.3, r.y + r.height / 2);
    const v = await g.js(() => V.player.volume);
    ok(Math.abs(v - 0.3) < 0.05, 'volume em ' + v);
    eq(await g.js(() => ['vol', 'np-vol', 'fx-vol'].map((id) => +document.getElementById(id).value)), Array(3).fill(Math.round(v * 100)), 'as três barras');
    await g.p.keyboard.press('ArrowRight');
    ok((await g.js(() => V.player.volume)) > v, 'a seta do teclado devia aumentar');
  });

  await g.step('silenciar e voltar, pelo botão e pela tecla M', async () => {
    await g.p.click('#np-mute');
    eq(await g.js(() => [V.player.muted, +document.querySelector('#np-vol').value, document.querySelector('#np-mute').getAttribute('aria-label')]), [true, 0, 'Ativar som'], 'silenciado');
    await g.p.click('#np-mute');
    ok(await g.js(() => !V.player.muted && document.querySelector('#np-vol').value > 25), 'devia voltar ao volume de antes');
    await g.js(() => document.activeElement.blur());
    await g.p.keyboard.press('m');
    ok(await g.js(() => V.player.muted), 'M devia silenciar');
    await g.p.keyboard.press('m');
  });

  await g.step('em toda altura de janela, a capa e todos os botões cabem sem rolar e sem um cobrir o outro', async () => {
    await g.p.click('#tab-cover');
    const bad = [];
    for (const [width, height] of [[1246, 970], [1246, 700], [1360, 600], [1000, 640], [1018, 760], [1920, 1040], [2560, 1300], [900, 700], [780, 620]]) {
      await g.p.setViewportSize({ width, height });
      await g.p.waitForTimeout(250);
      bad.push(...(await g.js(() => {
        const out = [];
        const all = ['.np-art', '.np-head', '.np-prog', '.np-btns', '.np-loud', '#np-none', '.np .seg', '.np-from', '.np-acts'].map((s) => ({ s, r: document.querySelector(s).getBoundingClientRect() }));
        for (const { s, r } of all) if (r.width < 20 || r.height < 10 || r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push(`${innerWidth}×${innerHeight}: ${s} fora da tela (${Math.round(r.top)} a ${Math.round(r.bottom)})`);
        const cross = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1.5;
        all.forEach((a, i) => all.slice(i + 1).forEach((b) => cross(a.r, b.r) && out.push(`${innerWidth}×${innerHeight}: ${b.s} cobre ${a.s}`)));
        return out;
      })));
    }
    ok(!bad.length, bad.join(' | '));
  });
  await g.close();
}

/* =================== celular: o painel, a janela e o Fluxo =================== */
async function celular() {
  const fake = lrclib(records());
  const g = await t.open('celular', PHONE, fake.on);
  await fill(g);

  await g.step('sem controle de volume na tela: quem manda são as teclas do aparelho', async () => {
    await play(g, 'Manhã');
    await g.js(() => V.ui.openNp('lyrics'));
    ok(await g.js(() => !document.querySelector('.np-loud').offsetParent), 'o volume aparece no celular');
  });

  await g.step('o painel e os botões cabem na tela, com altura para o dedo', async () => {
    await has(g, 'Buscar letras na internet');
    eq(await fits(g), [], 'a oferta');
    await g.shot('celular 1 oferta');
    await act(g, 'lyr-on');
    await has(g, verse('Manhã', 0));
    await g.js(() => document.querySelector('.lyr-src').scrollIntoView({ block: 'center' }));
    eq(await fits(g), [], 'com a letra');
  });

  await g.step('trocar: a janela cabe, o teclado não abre sozinho e o Voltar fecha só ela', async () => {
    await act(g, 'lyr-pick');
    await g.until(() => document.querySelectorAll('.lyr-hit').length === 3, null, 'as três letras');
    eq(await fits(g), [], 'a janela');
    ok(await g.js(() => document.activeElement.tagName !== 'INPUT'), 'o foco no campo abriria o teclado por cima da lista');
    await g.shot('celular 2 trocar');
    await g.back();
    ok(await g.js(() => !document.querySelector('.dlg') && !document.querySelector('#np').hidden), 'o Voltar devia fechar só a janela');
  });

  await g.step('Modo CD: “Procurar letra” explica, liga a busca e a letra aparece ali', async () => {
    await idle(g);
    await g.js(async () => {
      V.letras.setOn(false);
      const x = [...V.lib.tracks.values()].find((x) => x.title === 'Manhã');
      await V.store.del('lyrics', x.id);
      x.lyr = 0;
      delete x.lyrWeb;
      V.emit('lyrics', x.id);
      V.ui.closeNp();
      V.fluxo.show(true);
    });
    await g.p.tap('#fx-visual'); // em Tocando, o convite fica no lugar do verso
    await g.until(() => !document.querySelector('#fx-none').hidden && document.querySelector('#fx-lyr').hidden, null, 'o convite, sem letra ainda');
    await g.p.tap('#fx-none');
    await g.until(() => /LRCLIB/.test(document.querySelector('.dlg')?.textContent), null, 'a explicação');
    eq(await fits(g), [], 'a explicação');
    await g.p.tap('.dlg .btn.primary');
    await g.until(() => V.fluxo.state().lyrics, null, 'a letra aparecer');
    await g.js(() => V.player.seek(21));
    await g.until((x) => document.querySelector('#fx-lyr .v-now').textContent === x, verse('Manhã', 4), 'o verso do momento');
    await g.shot('celular 3 modo cd');
  });

  await g.step('Modo CD, sem letra no LRCLIB: o convite abre a procura com outro nome', async () => {
    await play(g, 'Sem Registro');
    await g.until(() => [...V.lib.tracks.values()].some((x) => x.title === 'Sem Registro' && x.lyrWeb), null, 'a procura terminar');
    await g.until(() => !document.querySelector('#fx-none').hidden, null, 'o convite');
    await g.p.tap('#fx-none');
    await g.until(() => document.querySelector('#lyr-q'), null, 'a janela');
    await g.p.fill('#lyr-q', 'outro nome');
    await g.p.tap('.dlg .pick-q .btn');
    await g.until(() => document.querySelector('.lyr-hit'), null, 'a lista');
    await g.p.tap('.lyr-hit');
    await g.until(() => V.fluxo.state().lyrics, null, 'a letra escolhida aparecer');
  });
  await g.close();
}

/* =================== dentro de outra página (como no Claude): sem pedidos à internet =================== */
async function dentro() {
  const fake = lrclib(records());
  const g = await t.open('dentro de outra página', { viewport: { width: 1180, height: 820 } }, fake.on);
  await g.step('não oferece a busca, explica em Ajustes, e o arquivo .lrc continua valendo', async () => {
    await g.p.goto(`http://127.0.0.1:${t.port}/__iframe.html`);
    const f = await (await g.p.waitForSelector('iframe')).contentFrame();
    await f.waitForSelector('html.ready', { timeout: 30000 });
    await f.click('.set-list [data-id=lyr]');
    await f.waitForSelector('#lyr-set');
    const s = await f.evaluate(() => [V.letras.available, !!document.querySelector('#lyr-set [data-act="toggle-lyr"]'), document.querySelector('#lyr-set').textContent]);
    ok(!s[0] && !s[1] && /use o site ou o app instalado/.test(s[2]), 'Ajustes: ' + JSON.stringify(s));
    await fill({ js: (a, b) => f.evaluate(a, b), until: (fn, arg, msg, timeout) => f.waitForFunction(fn, arg, { timeout }) });
    await f.evaluate(() => {
      V.player.playContext([[...V.lib.tracks.values()].find((x) => x.title === 'Manhã' && x.src !== 'demo').id], 0, null);
      V.ui.openNp('lyrics');
    });
    await f.waitForFunction(() => /Sem letra/.test(document.querySelector('#np-panel').innerText));
    ok(!(await f.evaluate(() => document.querySelector('#np-panel button'))), 'o painel oferece uma busca que não funciona ali');
    await f.click('#np [data-act="np-menu"]');
    await f.locator('.menu button', { hasText: 'Buscar letra…' }).click();
    await f.waitForSelector('.dlg');
    ok(!(await f.$('#lyr-q')), 'o campo de busca não devia aparecer');
    const [chooser] = await Promise.all([g.p.waitForEvent('filechooser'), f.click('.dlg .btn:has-text("Abrir arquivo .lrc")')]);
    await chooser.setFiles({ name: 'x.lrc', mimeType: 'text/plain', buffer: Buffer.from(lrc('Manhã', 5)) });
    await f.waitForFunction((x) => document.querySelector('#np-panel').innerText.includes(x), verse('Manhã', 0));
    eq(fake.calls, [], 'pedidos à internet');
  });
  await g.close();
}

const GROUPS = { computador, falhas, volume, celular, dentro };
const want = process.argv.slice(2).filter((x) => GROUPS[x]);
const list = want.length ? want : Object.keys(GROUPS);
// Dois grupos por vez: cada um tem o próprio perfil.
const next = async () => {
  for (let x; (x = list.shift()); ) await GROUPS[x]();
};
await Promise.all([next(), next()]);
await t.done();
