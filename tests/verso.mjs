// A letra que acompanha a música e a capa que não muda de tamanho (1.9.3), na Clássica e no Fluxo, com músicas fictícias.
//
//   node tests/verso.mjs
//   node tests/verso.mjs celular fluxo    só alguns grupos (tamanhos, vazios, telas, computador, celular, simples, fluxo, trechos)
//
// O que ele guarda: em qualquer janela, a capa e o botão de tocar ficam no mesmo lugar e do mesmo tamanho com versos
// curtos, compridos, letra sem tempos ou nenhuma letra; não sobra um vão em volta da letra, e o verso comprido continua com
// o lugar dele (1.9.10); o verso cantado está sempre à vista, uma vez só, inteiro, sem nada por cima e embaixo da capa e do
// nome da música (nunca ao lado), em todas as telas; a letra anda com o arrasto da barra, mesmo com a música pausada; tocar
// num verso leva a música até ele, e a barra de espaço continua a pausar; os atalhos valem depois de um clique na barra ou
// no volume; no celular, Voltar fecha uma coisa de cada vez, e puxar a tela para baixo fecha "Tocando agora"; uma letra que
// chega depois aparece na hora; o relógio da música não redesenha a tela sem parar; e compartilhar um trecho tem um botão à
// vista, com a cor de destaque, nas duas interfaces (1.9.10).

import { readFile } from 'node:fs/promises';
import { start, ok, PC, PHONE } from './navegador.mjs';

const t = await start();

/* ---------- as músicas: 4 minutos cada, com um verso a cada 4 s, a partir de 4 s ---------- */
const FIRST = 4;
const STEP = 4;
const ORDER = ['mista', 'longa', 'sem', 'texto'];
const songs = (g) =>
  g.js(async () => {
    const L = V.lib;
    const [rate, secs] = [8000, 240];
    const v = new DataView(new ArrayBuffer(44 + rate * secs));
    const w = (o, x) => [...x].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
    w(0, 'RIFF');
    v.setUint32(4, 36 + rate * secs, true);
    w(8, 'WAVEfmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, rate, true);
    v.setUint32(28, rate, true);
    v.setUint16(32, 1, true);
    v.setUint16(34, 8, true);
    w(36, 'data');
    v.setUint32(40, rate * secs, true);
    new Uint8Array(v.buffer, 44).fill(128);
    const blob = new Blob([v.buffer], { type: 'audio/wav' });
    // Capas de três formatos: quadrada, deitada e em pé.
    const cover = async (width, height, color) => {
      const c = Object.assign(document.createElement('canvas'), { width, height });
      const x = c.getContext('2d');
      x.fillStyle = color;
      x.fillRect(0, 0, width, height);
      const b = await new Promise((f) => c.toBlob(f, 'image/png'));
      return L.coverFromBytes(new Uint8Array(await b.arrayBuffer()), 'image/png');
    };
    const lrc = (all) => all.map((s, i) => `[00:${String(4 + i * 4).padStart(2, '0')}.00]${s}`).join('\n');
    const mista = ['Oi', 'A rua acende devagar e a janela guarda o último pedaço de sol', 'Eu volto', 'Conto os passos até a esquina, conto os carros, conto as horas que faltam para você chegar em casa outra vez', '', 'Meia-noite', 'E a cidade inteira cabe dentro desta canção', 'Fica', 'Se a chuva vier, a gente dança no meio da sala com as luzes apagadas', 'Lá', 'Todo caminho que eu conheço passa perto da tua porta', 'Oh, oh, oh'];
    const longa = Array.from({ length: 12 }, (_, i) => `Verso ${i + 1} bem comprido, desses que a música fala depressa e que ocupam muitas linhas da tela, sem parar para respirar nem uma vez até o fim`);
    const texto = Array.from({ length: 30 }, (_, i) => `Linha ${i + 1} de uma letra sem tempos`).join('\n');
    for (const [id, title, artist, text, art] of [
      ['mista', 'Janela Acesa', 'Trio Garoa', lrc(mista), await cover(600, 600, '#b5532a')],
      ['longa', 'Uma Canção de Título Bem Comprido (Ao Vivo no Teatro do Litoral)', 'Banda Norte', lrc(longa), await cover(800, 300, '#2a6fb5')],
      ['sem', 'Sem Palavras', 'Maré Alta', '', await cover(300, 800, '#2ab56f')],
      ['texto', 'Só o Texto', 'Céu de Abril', texto, null],
    ]) {
      L.tracks.set(id, { id, src: 'blob', path: `Música/${title}.wav`, name: `${title}.wav`, title, artists: [artist], albumArtist: artist, album: 'Disco ' + title.slice(0, 9), year: 2020, track: 1, duration: secs, size: 1e6, cover: art, added: Date.now(), plays: 0, lyr: !text ? 0 : text[0] === '[' ? 2 : 1, genre: 'MPB' });
      await V.store.put('media', { id, blob });
      if (text) await V.store.put('lyrics', { id, text });
    }
    L.changed();
    V.player.volume = 0;
  });
// Põe a música num segundo, pausada ou tocando, com a letra dela já lida e o verso já nele. Com o computador ocupado, o verso
// demora a acompanhar. Se ele nunca chegar, quem acusa é a etapa.
async function put(g, id, at, playing = false) {
  await g.js(([id, order]) => V.player.current === id || V.player.playContext(order, order.indexOf(id), { type: 'playlist', id: 'x', name: 'Domingo' }), [id, ORDER]);
  await g.until((id) => V.player.current === id && V.verso.id === id && V.player.duration() > 0, id, `“${id}” abrir`, 15000);
  await g.js(([at, playing]) => (playing ? V.player.play() : V.player.pause(), V.player.seek(at)), [at, playing]);
  await g.until((i) => !V.verso.lines || V.verso.i === Math.max(-1, Math.min(i, V.verso.lines.length - 1)), verseAt(at), 'o verso acompanhar', 2000).catch(() => {});
}
const verseAt = (sec) => Math.floor((sec + 0.15 - FIRST) / STEP);
const mode = (g, m) => g.js((m) => (V.ui.closeNp(), V.ui.settings.visual = 'tocando', V.fluxo.show(m === 'fluxo', { instant: true }), m === 'agora' && V.ui.openNp()), m);

/* ---------- o que está na tela ---------- */
// O que há de errado com o verso cantado: '' se ele está à vista uma vez só, inteiro, sem nada por cima e embaixo da capa
// e do nome da música.
const wrong = (g) =>
  g.js(() => {
    const W = V.verso;
    if (!W.lines || W.i < 0) return 'a música não está num verso';
    const root = document.querySelector(V.fluxo.on ? '#fx' : document.querySelector('#np').hidden ? '#app' : '#np');
    const want = W.lines[W.i].s || '♪';
    const all = [...root.querySelectorAll('.ln.on, .v-now')].filter((x) => x.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) && x.offsetWidth);
    if (all.length !== 1) return `o verso aparece ${all.length} vezes`;
    const x = all[0];
    const caption = x.closest('.verso');
    if (caption && caption.textContent !== want) return 'a legenda mostra mais de um verso';
    if (root.querySelector('.np-art, #fx-deck')?.offsetWidth && !caption) return 'há uma lista de versos junto da capa';
    if (x.textContent !== want) return `mostra “${x.textContent}” em vez de “${want}”`;
    const b = x.getBoundingClientRect();
    const c = x.closest('.rolo, .verso').getBoundingClientRect();
    const line = !!x.closest('.one'); // numa linha só, o que não cabe corre para o lado
    if (c.top < 0 || c.bottom > innerHeight + 0.5 || c.left < -1 || c.right > innerWidth + 1) return 'a letra passa da tela';
    if (b.top < c.top - 1 || b.bottom > c.bottom + 1) return `cortado: ${Math.round(b.top - c.top)} px em cima, ${Math.round(c.bottom - b.bottom)} px embaixo`;
    if (!line && x.scrollWidth > x.clientWidth + 1) return 'mais largo do que a caixa';
    const at = document.elementFromPoint(line ? c.left + c.width / 2 : b.left + Math.min(20, b.width / 2), (b.top + b.bottom) / 2);
    if (!at || !(x.contains(at) || at.contains(x))) return 'debaixo de ' + (at ? at.id || at.className || at.tagName : 'nada');
    for (const sel of { app: ['#bar-art', '#bar-title', '#bar-sub'], np: ['.np-art', '#np-title', '#np-artist'], fx: ['#fx-deck', '#fx-title', '#fx-sub'] }[root.id]) {
      const r = root.querySelector(sel).getBoundingClientRect();
      if (r.width && b.top < r.bottom - 1) return `devia ficar embaixo de ${sel}, e começa ${Math.round(r.bottom - b.top)} px antes do fim dele`;
    }
    return parseFloat(getComputedStyle(x).fontSize) < 14 ? 'letra pequena demais: ' + getComputedStyle(x).fontSize : '';
  });
const rect = (g, sel) =>
  g.js((sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    return [r.left, r.top, r.width, r.height].map(Math.round).join();
  }, sel);
const np = (g) =>
  g.js(() => {
    const el = document.querySelector('#np');
    return { open: !el.hidden, panel: el.classList.contains('panel'), tab: [...el.querySelectorAll('[role="tab"][aria-selected="true"]')].map((x) => x.textContent).join() };
  });

// Dos controles de cada seletor que estão inteiros à vista, os que respondem ao dedo em menos de 44 px de altura (um nome no
// meio de um texto, entre dois botões: 32 px). Medido na tela, a partir do centro: conta também a área que passa do desenho.
const small = (g, ...sels) =>
  g.js((sels) => {
    const bad = [];
    for (const sel of sels) {
      let n = 0;
      for (const x of document.querySelectorAll(sel)) {
        const r = x.getBoundingClientRect();
        const [cx, cy] = [r.left + r.width / 2, (r.top + r.bottom) / 2];
        const own = (y) => ((e) => !!e && (x === e || x.contains(e)))(document.elementFromPoint(cx, y));
        const box = x.closest('.rolo')?.getBoundingClientRect();
        if (!own(cy) || (box && (r.bottom > box.bottom || r.top < box.top))) continue;
        let [up, down] = [0, 0];
        while (up < 30 && own(cy - up - 1)) up++;
        while (down < 30 && own(cy + down + 1)) down++;
        n++;
        if (up + down + 1 < (x.matches('a') ? 32 : 43)) bad.push(`${sel} “${x.textContent.trim().slice(0, 16) || x.id}”: ${up + down + 1} px`);
      }
      if (!n) bad.push(sel + ' não está à vista');
    }
    return bad;
  }, sels);

/* =================== a capa não muda de tamanho =================== */
async function tamanhos() {
  const group = async (label, opts, sizes) => {
    const g = await t.open(label, { ...opts, reducedMotion: 'reduce' });
    await songs(g);
    await g.step(`${sizes.length} janelas, na Clássica e no Fluxo: a capa e os botões não saem do lugar, e o verso fica inteiro embaixo dela`, async () => {
      const bad = [];
      for (const [width, height] of sizes) {
        await g.p.setViewportSize({ width, height });
        for (const [m, art, play] of [['agora', '.np-art', '#np-play'], ['fluxo', '#fx-deck', '#fx-play']]) {
          await mode(g, m);
          const boxes = new Map();
          for (const [id, at] of [['mista', 1], ['mista', 8.5], ['mista', 16.5], ['longa', 12.5], ['sem', 5], ['texto', 5]]) {
            await put(g, id, at);
            await g.p.waitForTimeout(90);
            const r = `${await rect(g, art)} e ${await rect(g, play)}`;
            boxes.set(r, `${id} em ${at} s`);
            const w = ['mista', 'longa'].includes(id) && at > FIRST ? await wrong(g) : '';
            if (w) bad.push(`${width}×${height} ${m}, ${id} em ${at} s: ${w}`);
          }
          if (boxes.size > 1) bad.push(`${width}×${height} ${m}: a capa e o botão de tocar mudam: ${[...boxes].map(([r, q]) => `${r} (${q})`).join(' → ')}`);
        }
      }
      ok(!bad.length, bad.join(' | '));
    });
    await g.close();
  };
  await Promise.all([
    group('janelas do computador', { viewport: { width: 1246, height: 1015 } }, [[1246, 1015], [1247, 872], [1360, 720], [1920, 1080], [1000, 650], [800, 600], [800, 450]]),
    group('celulares e tablet', t.devices[PHONE], [[360, 740], [412, 915], [360, 600], [320, 568], [780, 360], [640, 320], [820, 1180]]),
  ]);
}

/* =================== o espaço em volta da letra =================== */
// Junto da capa: quanto sobra acima do verso, até o nome do artista, e abaixo, até a barra; em quantas linhas ele
// está; e se cabe no tamanho cheio, sem diminuir a letra nem virar a linha que corre.
const around = (g) =>
  g.js(() => {
    const [sub, bar, box] = (V.fluxo.on ? ['#fx-sub', '#fx-seek', '#fx-lyr'] : ['#np-artist', '#np-seek', '#np-verso']).map((s) => document.querySelector(s));
    const v = box.querySelector('.v-now');
    const [s, b, r] = [sub, bar, v].map((e) => e.getBoundingClientRect());
    const size = (e) => parseFloat(getComputedStyle(e).fontSize);
    return {
      above: Math.round(r.top - (s.top + s.bottom + size(sub)) / 2), // pelo meio: no celular, o nome tem uma margem só para o dedo
      below: Math.round((V.fluxo.on ? b.top : (b.top + b.bottom) / 2 - 2) - r.bottom),
      lines: Math.round(r.height / parseFloat(getComputedStyle(v).lineHeight)),
      full: size(v) === size(box) && !box.classList.contains('one'),
    };
  });
// Na letra inteira: quanto sobra do nome do artista (no Modo CD, na fileira do alto) até o primeiro verso e do último até a barra; a que altura da
// caixa está o cantado, de 0 a 1; e quanto do degradê há em cada ponta.
const whole = (g) =>
  g.js(() => {
    const [sub, bar, box] = (V.fluxo.on ? ['#fx-by', '#fx-seek', '#fx-all'] : ['#np-artist', '#np-seek', '#np-panel']).map((s) => document.querySelector(s));
    const all = [...box.querySelectorAll('.ln')];
    const [s, b, c, one, end, on] = [sub, bar, box, all[0], all.at(-1), box.querySelector('.ln.on')].map((e) => e.getBoundingClientRect());
    return {
      top: Math.round(one.top - (s.top + s.bottom + parseFloat(getComputedStyle(sub).fontSize)) / 2),
      end: Math.round((V.fluxo.on ? b.top : (b.top + b.bottom) / 2 - 2) - end.bottom),
      at: +((on.top - c.top) / c.height).toFixed(2),
      fade: ['--fade-top', '--fade-end'].map((n) => +getComputedStyle(box).getPropertyValue(n)).join(),
    };
  });

async function vazios() {
  const group = async (label, opts, sizes) => {
    const g = await t.open(label, { ...opts, reducedMotion: 'reduce' });
    const { p, js, step } = g;
    await songs(g);
    // Cada janela, nas duas interfaces, na ordem: `look` devolve o que há de errado.
    const each = async (open, look) => {
      const bad = [];
      for (const m of ['agora', 'fluxo']) {
        await mode(g, m);
        await js(open, m);
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height });
          const w = await look(m);
          if (w) bad.push(`${width}×${height} ${m}: ${w}`);
        }
      }
      ok(!bad.length, bad.join(' | '));
    };
    const settle = () => p.waitForTimeout(90);

    await step('um verso curto fica no meio do lugar dele, perto do nome da música e da barra', () =>
      each(() => {}, async (m) => {
        await put(g, 'mista', 4.5); // “Oi”
        await settle();
        const a = await around(g);
        return a.lines === 1 && a.below <= (m === 'fluxo' ? 50 : 75) && Math.abs(a.above - a.below) <= 15 ? '' : JSON.stringify(a);
      }));

    await step('o lugar do verso comprido continua guardado: um de 68 letras, maior que 98% dos de verdade, fica no tamanho cheio', () =>
      each(() => {}, async () => {
        await put(g, 'mista', 36.5); // “Se a chuva vier, a gente dança no meio da sala com as luzes apagadas”
        await settle();
        const a = await around(g);
        return (await wrong(g)) || (a.full && a.below > 0 ? '' : JSON.stringify(a));
      }));

    await step('a letra inteira começa logo embaixo do nome e termina logo acima da barra; no meio, o verso cantado fica no alto', () =>
      each((m) => (m === 'fluxo' ? V.fluxo.setWhole(true) : V.ui.openNp('lyrics')), async () => {
        const bad = [];
        for (const [at, fine] of [
          [4.5, (a) => a.top <= 30 && a.fade.startsWith('0,')],
          [24.5, (a) => a.at < 0.45],
          [48.5, (a) => a.end > 0 && a.end <= 45 && a.fade.endsWith(',0')],
        ]) {
          await put(g, 'longa', at);
          // A letra rola até o verso no quadro seguinte. Com o computador ocupado, ele demora.
          let w = 'x';
          for (let i = 0; w && i < 10; i++) {
            await settle();
            const a = await whole(g);
            w = (await wrong(g)) || (fine(a) ? '' : JSON.stringify(a));
          }
          if (w) bad.push(`em ${at} s: ${w}`);
        }
        return bad.join('; ');
      }));

    await step('com ou sem a etiqueta da qualidade do som, a barra e os botões ficam no mesmo lugar', async () => {
      await mode(g, 'agora');
      await p.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
      await put(g, 'mista', 4.5);
      const at = async (more) => {
        const tag = await js((more) => (Object.assign(V.lib.tracks.get('mista'), more), V.ui.paintTrack(), document.querySelector('#np-q').offsetHeight), more);
        return [tag > 0, [await rect(g, '#np-seek'), await rect(g, '#np-play')].join(' e ')];
      };
      const [none, some] = [await at({}), await at({ codec: 'FLAC', bits: 24, rate: 96000 })];
      ok(!none[0] && some[0] && none[1] === some[1], `sem a etiqueta (${none}); com ela (${some})`);
    });
    await g.close();
  };
  await Promise.all([
    group('vazios no computador', { viewport: { width: 1247, height: 872 } }, [[1247, 872], [1246, 1015], [1360, 720], [1920, 1080], [1000, 650], [1080, 1920]]),
    group('vazios no celular', t.devices[PHONE], [[412, 915], [390, 844], [360, 740], [320, 568], [820, 1180]]),
  ]);
}

/* =================== a letra em todas as telas da Clássica =================== */
async function telas() {
  // off, none, sing: a altura do player com "Letra no player" desligada, numa música sem letra e numa com letra.
  const group = async (label, opts, { off, none, sing }) => {
    const g = await t.open(label, { ...opts, reducedMotion: 'reduce' });
    const { p, js, step, until } = g;
    await songs(g);
    const barH = () => js(() => document.querySelector('#bar').offsetHeight);

    await step('em cada tela do app, o verso cantado aparece no player, embaixo da capa, e nada fica escondido atrás dele', async () => {
      await js(() => (V.lib.createPlaylist('Domingo', ['mista', 'longa']), V.lib.toggleLike('mista', true)));
      await put(g, 'mista', 8.5);
      const routes = await js(() => {
        const first = (m) => [...m.keys()][0];
        const L = V.lib;
        return [...['inicio', 'busca', 'biblioteca', 'albuns', 'artistas', 'musicas', 'curtidas', 'playlists', 'retrospectiva', 'equalizador', 'ajustes'].map((v) => ({ v })), { v: 'album', id: first(L.albums) }, { v: 'artista', id: first(L.artists) }, { v: 'playlist', id: first(L.playlists) }, { v: 'genero', id: first(L.genres) }];
      });
      const bad = [];
      for (const r of routes) {
        await js((r) => V.ui.go(r), r);
        await p.waitForTimeout(60);
        const w = await wrong(g);
        if (w) bad.push(`${r.v}: ${w}`);
        const over = await js(() => {
          const m = document.querySelector('#main');
          m.scrollTop = 1e9;
          const last = Math.max(...[...document.querySelectorAll('#view button, #view a, #view p, #view summary')].filter((x) => x.offsetHeight).map((x) => x.getBoundingClientRect().bottom));
          return Math.round(last - document.querySelector('#bar').getBoundingClientRect().top);
        });
        if (over > 0) bad.push(`${r.v}: o fim da tela fica ${over} px atrás do player`);
      }
      ok(!bad.length, bad.join(' | '));
    });

    await step(g.touches ? 'sem letra para acompanhar, o player do celular fica mais baixo' : 'sem letra para acompanhar, os botões do player ficam no mesmo lugar', async () => {
      const seen = async (id) => {
        await put(g, id, 8.5);
        return [await barH(), await p.locator('#bar-verso').isVisible(), await rect(g, g.touches ? '#b-play-m' : '#bar [data-act="next"]')];
      };
      const [h, on, at] = await seen('mista');
      ok(h === sing && on, `com letra: ${h} px`);
      for (const id of ['sem', 'texto']) {
        const [h1, on1, at1] = await seen(id);
        ok(h1 === none && !on1, `“${id}”: o player com ${h1} px`);
        ok(g.touches || at1 === at, `“${id}”: o botão Próxima foi de ${at} para ${at1}`);
      }
      await put(g, 'mista', 8.5);
    });

    await step('“Letra no player”, em Ajustes, tira o verso do player, e a escolha fica', async () => {
      await js(() => V.ui.go('ajustes'));
      await p.click('.set-list [data-id=lyr]');
      const sw = p.locator('#view [data-act="toggle-verso"]');
      await sw[g.touches ? 'tap' : 'click']();
      await until(() => document.querySelector('#bar-verso').hidden, null, 'o verso sair');
      ok((await barH()) === off, 'o player devia voltar a ' + off + ' px');
      await p.waitForTimeout(500);
      await p.reload();
      await p.waitForSelector('html.ready', { timeout: 30000 });
      await until(() => V.verso.id === 'mista' && V.verso.lines, null, 'a letra voltar');
      ok(!(await p.locator('#bar-verso').isVisible()) && (await barH()) === off, 'depois de recarregar, a escolha se perdeu');
      await js(() => V.ui.go('ajustes'));
      await p.click('.set-list [data-id=lyr]');
      await sw[g.touches ? 'tap' : 'click']();
      await until(() => !document.querySelector('#bar-verso').hidden, null, 'o verso voltar');
    });

    await step('o verso é um botão com o nome do próprio verso, e abre a letra inteira', async () => {
      await js(() => V.ui.go('musicas'));
      await put(g, 'mista', 12.5);
      const b = p.getByRole('button', { name: 'Eu volto', exact: true });
      ok((await b.count()) === 1, 'o leitor de tela devia ouvir o verso');
      const at = await b.boundingBox();
      if (g.touches) await p.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2);
      else await p.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      await until(() => !document.querySelector('#np').hidden && document.querySelector('#np-panel .ln.on')?.textContent === 'Eu volto', null, 'a letra inteira');
      await p.waitForTimeout(60);
      ok((await wrong(g)) === '', await wrong(g));
    });
    await g.close();
  };
  await Promise.all([group('telas no computador', PC, { off: 88, none: 116, sing: 116 }), group('telas no celular', t.devices[PHONE], { off: 64, none: 64, sing: 96 })]);
}

/* =================== computador =================== */
async function computador() {
  const g = await t.open('computador', { viewport: { width: 1246, height: 1015 } });
  const { p, js, step, until } = g;
  await songs(g);
  const playing = () => js(() => V.player.isPlaying());

  await step('“Tocando agora” abre na capa, no meio da tela; o nome, a letra e a barra têm a largura dela', async () => {
    await put(g, 'mista', 16.5);
    await p.click('.bar-art');
    await p.waitForTimeout(500);
    const s = await np(g);
    ok(s.open && !s.panel && s.tab === 'Capa', 'devia abrir na capa: ' + JSON.stringify(s));
    ok(!(await wrong(g)), await wrong(g));
    const side = await js(() => ['.np-art', '.np-head', '#np-verso', '.np-prog'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)].join(); }));
    ok(new Set(side).size === 1, 'capa, nome, letra e barra: ' + side.join(' / '));
    const [l, r] = side[0].split(',').map(Number);
    ok(Math.abs(l + r - 1246) <= 2, 'a coluna devia ficar no meio: ' + side[0]);
  });

  await step('a capa cresce e o conjunto fica centralizado entre as abas e a base', async () => {
    const size = p.viewportSize();
    try {
      for (const [width, height] of [[1366, 970], [1920, 1080], [1360, 720]]) {
        await p.setViewportSize({ width, height });
        await put(g, 'mista', 12.5);
        const layout = () => js(async () => {
          await Promise.allSettled(document.querySelector('#np-verso .v-now').getAnimations().map((a) => a.finished));
          const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
          const art = rect('.np-art'), seek = rect('#np-seek'), play = rect('#np-play'), tabs = rect('.np .seg');
          return { art: art.width, top: art.top - tabs.bottom, gap: seek.top - rect('#np-verso .v-now').bottom, bar: seek.top, base: innerHeight - play.bottom };
        });
        await until(() => document.querySelector('#np-verso .v-now').textContent === 'Eu volto', null, 'o verso curto');
        const short = await layout();
        ok(short.art >= height * .42 && short.gap > 0 && short.gap < 85, 'lugar sem uso em ' + width + '×' + height + ': ' + JSON.stringify(short));
        ok(short.base >= 30 && short.base <= 80 && Math.abs(short.top - short.base) < 15, 'margens em cima e embaixo: ' + JSON.stringify(short));
        if (height === 970) ok(short.art >= 500 && short.art <= 530 && short.base >= 50, 'o ganho de espaço deve ser dividido entre capa e margens');
        await put(g, 'mista', 16.5);
        await until(() => document.querySelector('#np-verso .v-now').textContent.startsWith('Conto os passos'), null, 'o verso longo');
        const long = await layout();
        ok(long.gap >= 0 && long.bar === short.bar && long.art === short.art && long.base === short.base, 'o verso longo mexeu no player ou cobriu a barra em ' + width + '×' + height + ': ' + JSON.stringify({ short, long }));
        ok(!(await wrong(g)), await wrong(g));
      }
    } finally {
      await p.setViewportSize(size);
    }
  });

  await step('a fila e os detalhes abrem ao lado, sem mexer na capa nem na letra; “Letra” abre a letra inteira; Esc volta', async () => {
    const all = () => Promise.all(['.np-art', '.np-head', '#np-verso', '#np-play'].map((s) => rect(g, s)));
    const was = (await all()).join(' / ');
    for (const tab of ['queue', 'info']) {
      await p.click('#tab-' + tab);
      await p.waitForTimeout(400);
      const w = await wrong(g);
      ok(!w, `aba ${tab}: ${w}`);
      ok((await all()).join(' / ') === was, `aba ${tab}: a coluna se mexeu: ${was} → ${(await all()).join(' / ')}`);
      const [art, side] = await js(() => ['.np-art', '#np-panel'].map((s) => document.querySelector(s).getBoundingClientRect().toJSON()));
      ok(side.left >= art.right && side.width > 250 && side.right <= 1246, `aba ${tab}: o painel devia ficar ao lado: ${JSON.stringify(side)}`);
    }
    await p.click('#tab-lyrics');
    await p.waitForTimeout(500);
    let s = await np(g);
    ok(s.panel && s.tab === 'Letra' && !(await p.locator('.np-art').isVisible()), 'a letra inteira: ' + JSON.stringify(s));
    ok(!(await wrong(g)), 'letra inteira: ' + (await wrong(g)));
    await p.keyboard.press('Escape');
    s = await np(g);
    ok(s.open && s.tab === 'Capa' && (await all()).join(' / ') === was, 'Esc devia voltar para a capa, no mesmo lugar: ' + JSON.stringify(s));
    await p.keyboard.press('Escape');
    ok(!(await np(g)).open, 'o segundo Esc devia fechar a tela');
    await mode(g, 'agora');
  });

  await step('clicar num verso leva a música até ele, e a barra de espaço continua a pausar', async () => {
    await put(g, 'mista', 5, true);
    await p.click('#np-verso');
    await p.locator('#np-panel .ln').nth(6).click();
    await until(() => document.querySelector('#np-panel .ln.on')?.dataset.i === '6', null, 'o verso clicado acender', 3000);
    ok(Math.abs((await js(() => V.player.time())) - (FIRST + 6 * STEP)) < 2, 'a música devia ir para o verso');
    await p.keyboard.press('Space');
    await until(() => !V.player.isPlaying(), null, 'a barra de espaço pausar', 2000);
  });

  await step('pelo teclado: Tab chega ao verso de agora, as setas andam, Enter leva a música', async () => {
    await put(g, 'mista', 8.5);
    await p.click('#tab-cover');
    await until(() => document.querySelector('#np-verso').textContent.startsWith('A rua'), null, 'o verso acender');
    await p.locator('#np-add').focus();
    await p.keyboard.press('Tab');
    ok(await js(() => document.activeElement.id === 'np-verso'), 'Tab devia chegar à legenda');
    await p.keyboard.press('Enter');
    const on = () => js(() => document.activeElement.dataset.i);
    ok((await on()) === '1', 'o foco devia chegar ao verso cantado: ' + (await on()));
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowDown');
    ok((await on()) === '3', 'duas setas para baixo: ' + (await on()));
    await p.keyboard.press('Enter');
    await until(() => document.querySelector('#np-panel .ln.on')?.dataset.i === '3', null, 'Enter levar a música até o verso');
  });

  await step('com a música pausada, a letra acompanha o arrasto da barra, em “Tocando agora” e no player', async () => {
    const drag = async (sel, seen) => {
      const b = await p.locator(sel).boundingBox();
      const y = b.y + b.height / 2;
      await p.mouse.move(b.x + b.width * 0.05, y);
      await p.mouse.down();
      for (const f of [0.08, 0.12, 0.17]) await p.mouse.move(b.x + b.width * f, y);
      await p.waitForTimeout(120);
      const want = verseAt((await js((s) => +document.querySelector(s).value, sel)) * 0.24);
      const got = await js((s) => V.verso.lines.findIndex((l) => (l.s || '♪') === document.querySelector(s).textContent), seen);
      await p.mouse.up();
      ok(want > 6 && got === want, `${sel}: no meio do arrasto, devia mostrar o verso ${want}, e mostra o ${got}`);
      ok(verseAt(await js(() => V.player.time())) === want, 'solta, a música devia ficar onde o dedo parou');
    };
    await put(g, 'mista', 5);
    await p.click('#tab-cover');
    await drag('#np-seek', '#np-verso .v-now');
    await js(() => V.ui.closeNp());
    await put(g, 'mista', 5);
    await drag('#seek', '#bar-verso .v-now');
  });

  await step('depois de um clique na barra da música ou no volume, espaço, L e F continuam a valer', async () => {
    await put(g, 'mista', 5, true);
    for (const sel of ['#seek', '#vol']) {
      const b = await p.locator(sel).boundingBox();
      await p.mouse.click(b.x + b.width * 0.3, b.y + b.height / 2);
      ok(await js((s) => document.activeElement.matches(s), sel), 'o foco devia estar em ' + sel);
      ok(await playing(), 'devia estar tocando');
      await p.keyboard.press('Space');
      ok(!(await playing()), `espaço depois de clicar em ${sel} devia pausar`);
      await p.keyboard.press('Space');
      await until(() => V.player.isPlaying(), null, 'voltar a tocar');
    }
    // As setas continuam sendo do controle que está com o foco.
    const [vol, at] = await js(() => [V.player.volume, V.player.time()]);
    await p.keyboard.press('ArrowRight');
    ok((await js(() => V.player.volume)) > vol && Math.abs((await js(() => V.player.time())) - at) < 2, 'no volume, a seta devia mudar o volume, e não a música');
    await js(() => (V.player.volume = 0));
    await p.keyboard.press('f');
    await until(() => !document.querySelector('#np').hidden, null, 'F abrir “Tocando agora”');
  });

  await step('espaço: depois do mouse, pausa; no botão a que se chegou pelo teclado, aperta o botão', async () => {
    const at = () => js(() => V.player.current);
    const toggles = async (what) => {
      const [id, was] = [await at(), await playing()];
      await p.keyboard.press('Space');
      ok((await at()) === id && (await playing()) === !was, `${what}: espaço devia só ${was ? 'pausar' : 'tocar'}`);
    };
    await js(() => V.ui.closeNp());
    await put(g, 'mista', 5, true);
    await p.click('#bar [data-act="next"]');
    await until(() => V.player.current === 'longa' && V.player.isPlaying() && !V.player.loading, null, 'a próxima tocar');
    await toggles('depois de clicar em “Próxima”');
    await toggles('de novo');
    await p.click('#bar-like');
    ok(await js(() => V.lib.tracks.get('longa').liked > 0), 'devia curtir');
    await toggles('depois de curtir');
    ok(await js(() => V.lib.tracks.get('longa').liked > 0), 'espaço não devia descurtir');
    await p.keyboard.press('l');
    await toggles('depois de um clique e de outro atalho');
    // Aberta pela tecla F, a tela também pausa com espaço, em vez de fechar.
    await p.keyboard.press('f');
    await until(() => !document.querySelector('#np').hidden, null, 'F abrir a tela');
    await toggles('com “Tocando agora” aberto por F');
    ok((await np(g)).open, 'espaço não devia fechar a tela');
    // Pelo teclado, espaço aperta o botão em que a pessoa está.
    await p.keyboard.press('Tab');
    ok(await js(() => document.activeElement.dataset.act === 'next'), 'Tab devia ir para “Próxima”');
    await p.keyboard.press('Space');
    await until(() => V.player.current === 'sem', null, 'espaço em “Próxima”, pelo teclado, ir à próxima', 3000);
    await p.keyboard.press('Escape');
  });

  await step('segurar uma tecla de atalho não repete a ação', async () => {
    await put(g, 'mista', 5, true);
    await js(() => document.activeElement.blur());
    for (let i = 0; i < 4; i++) await p.keyboard.down('Space');
    await p.keyboard.up('Space');
    ok(!(await playing()), 'espaço segurado devia pausar uma vez só');
    for (let i = 0; i < 4; i++) await p.keyboard.down('f');
    await p.keyboard.up('f');
    ok((await np(g)).open, 'F segurado devia abrir a tela uma vez só');
  });

  await step('rolar a letra segura o acompanhamento, e uma capa nova não a redesenha', async () => {
    await put(g, 'mista', 5, true);
    await p.waitForTimeout(500);
    await p.click('#np-verso');
    const b = await p.locator('#np-panel').boundingBox();
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await p.mouse.wheel(0, 260);
    await p.waitForTimeout(350);
    const look = () => js(() => Math.round(document.querySelector('#np-panel').scrollTop));
    const was = await look();
    ok(was > 100, 'a roda devia rolar a letra: ' + was);
    await js(() => {
      window.__ln = document.querySelector('#np-panel .ln');
      V.emit('art');
      V.lib.changed();
      V.player.seek(V.player.time() + 4);
    });
    await p.waitForTimeout(400);
    ok(Math.abs((await look()) - was) < 3 && (await js(() => window.__ln.isConnected)), `a letra devia ficar onde a pessoa a deixou: ${was} → ${await look()}`);
  });

  await step('o relógio só escreve o que mudou: tocando, a página não é redesenhada a cada quadro', async () => {
    await put(g, 'mista', 60, true);
    await p.waitForTimeout(400); // o salto até ali troca o verso aceso: não conta
    const count = () =>
      js(async () => {
        let n = 0;
        const o = new MutationObserver((l) => (n += l.length));
        o.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
        await new Promise((r) => setTimeout(r, 1500));
        o.disconnect();
        return n;
      });
    const open = await count();
    await js(() => V.ui.closeNp());
    await p.waitForTimeout(400);
    const bar = await count();
    ok(open < 60 && bar < 60, `mudanças na página em 1,5 s: ${open} com “Tocando agora” aberto, ${bar} com ele fechado`);
  });

  await step('tocando, a tela descansa entre uma mudança e outra; mesmo assim, o verso acende na hora dele e acompanha um salto na hora', async () => {
    // Em 4,4 s (um verso ou dois): quantos quadros a página pediu, e por quanto tempo seguido mostrou um verso que não era o de
    // agora. Depois, pausada e tocando: quantos quadros ela leva para mostrar o verso de um salto.
    const watch = (sel) =>
      js(async (sel) => {
        const real = window.requestAnimationFrame;
        const W = V.verso;
        const right = () => document.querySelector(sel).textContent === (W.lines[W.at(V.player.time())]?.s || '♪');
        const frame = () => new Promise((r) => real.call(window, r));
        const out = { asked: 0, late: 0, turns: 0, jumps: [] };
        window.requestAnimationFrame = (f) => (out.asked++, real.call(window, f));
        let [i, since] = [W.i, 0];
        for (const end = performance.now() + 4400; performance.now() < end; ) {
          const now = await frame();
          if (W.i !== i) (out.turns++, (i = W.i));
          since = right() ? 0 : since || now;
          if (since) out.late = Math.max(out.late, Math.round(now - since));
        }
        window.requestAnimationFrame = real;
        for (const play of [true, false]) {
          if (!play) V.player.pause();
          for (const to of [33, 9.5, 41]) {
            V.player.seek(to);
            let n = 0;
            do await frame();
            while (++n < 30 && !right());
            out.jumps.push(n);
            await new Promise((r) => setTimeout(r, 130)); // o próximo salto cai no meio do descanso
          }
        }
        return out;
      }, sel);
    for (const [name, view, sel] of [['“Tocando agora”', 'agora', '#np-verso .v-now'], ['a barra', 'barra', '#bar-verso .v-now'], ['o disco girando', 'fluxo', '#fx-lyr .v-now'], ['a Coleção do Modo CD', '', '#fx-verso .v-now']]) {
      if (view) await mode(g, view);
      else await js(() => V.fluxo.visual('encarte'));
      await put(g, 'mista', 20.5, true);
      await until(() => V.player.isPlaying(), null, 'tocar');
      await p.waitForTimeout(1200); // o disco chegou à velocidade dele, e a tela assentou
      const s = await watch(sel);
      const at = `${name}: ${JSON.stringify(s)}`;
      ok(s.turns, 'nenhum verso mudou. ' + at);
      ok(s.asked < 110 || view === 'fluxo', 'a tela trabalha a cada quadro sem precisar. ' + at); // o disco gira a cada quadro
      ok(s.late < 120, 'o verso acendeu atrasado. ' + at);
      ok(Math.max(...s.jumps) <= 3, 'o verso não acompanhou o salto na hora. ' + at);
    }
    await mode(g, 'barra');
  });

  await step('uma letra que chega depois (pasta relida, outro aparelho) aparece na hora; e some quando sai', async () => {
    await put(g, 'sem', 9, true);
    ok(!(await p.locator('#bar-verso').isVisible()), 'ainda sem letra');
    await js(async () => {
      await V.store.put('lyrics', { id: 'sem', text: '[00:04.00]Chegou\n[00:08.00]A letra nova\n[03:00.00]Fim' });
      V.lib.tracks.get('sem').lyr = 2;
      V.lib.changed();
    });
    await until(() => document.querySelector('#bar-verso .v-now').textContent === 'A letra nova', null, 'o verso aparecer', 3000);
    ok(!(await wrong(g)), await wrong(g));
    await js(() => ((V.lib.tracks.get('sem').lyr = 0), V.lib.changed()));
    await until(() => document.querySelector('#bar-verso').hidden, null, 'o verso sair', 3000);
  });
  await g.close();
}

/* =================== celular =================== */
async function celular() {
  const g = await t.open('celular', { ...t.devices[PHONE], viewport: { width: 360, height: 740 } });
  const { p, js, step, until, swipe } = g;
  await songs(g);
  const open = async (tab) => {
    await js((tab) => V.ui.openNp(tab), tab);
    await p.waitForTimeout(400);
  };
  const tap = async (sel) => {
    await p.locator(sel).tap();
    await p.waitForTimeout(450);
  };

  await step('“Tocando agora” abre na capa, com o verso; o verso está à vista em cada aba, e “Capa” volta', async () => {
    await put(g, 'mista', 16.5);
    await open();
    let s = await np(g);
    ok(s.open && !s.panel && s.tab === 'Capa', 'devia abrir na capa: ' + JSON.stringify(s));
    const art = await rect(g, '.np-art');
    ok(!(await wrong(g)), 'na capa: ' + (await wrong(g)));
    for (const [id, name] of [['lyrics', 'Letra'], ['queue', 'A seguir'], ['info', 'Detalhes']]) {
      await tap('#tab-' + id);
      s = await np(g);
      const w = await wrong(g);
      ok(s.panel && s.tab === name && !w, `aba ${name}: ${w || JSON.stringify(s)}`);
    }
    await tap('#tab-cover');
    s = await np(g);
    ok(!s.panel && s.tab === 'Capa' && (await rect(g, '.np-art')) === art, 'a capa devia voltar para o mesmo lugar');
  });

  await step('Voltar fecha uma coisa de cada vez: a letra, depois “Tocando agora”', async () => {
    await tap('#np-verso');
    let s = await np(g);
    ok(s.panel && s.tab === 'Letra', 'tocar no verso devia abrir a letra inteira: ' + JSON.stringify(s));
    await g.back();
    s = await np(g);
    ok(s.open && !s.panel, 'o primeiro Voltar devia mostrar a capa: ' + JSON.stringify(s));
    await g.back();
    s = await np(g);
    ok(!s.open && (await js(() => location.hash.length < 2 || V.ui.route.v === 'inicio')), 'o segundo devia fechar a tela: ' + JSON.stringify(s));
  });

  await step('puxar a tela para baixo fecha; pouco, para cima, na barra da música ou na letra, não', async () => {
    const still = async (what) => {
      await p.waitForTimeout(350);
      const s = await js(() => [document.querySelector('#np').hidden, document.querySelector('#np').style.transform]);
      ok(!s[0] && !s[1], `${what}: ${JSON.stringify(s)}`);
    };
    await open();
    let half = '';
    await swipe(180, 200, 180, 300, { hold: 120, during: async () => (half = await js(() => document.querySelector('#np').style.transform)) });
    ok(half === 'translateY(100px)', 'a tela devia acompanhar o dedo: ' + half);
    await still('puxada só um pouco, devia voltar');
    await swipe(180, 400, 180, 200);
    await still('para cima, devia ficar');
    const b = await p.locator('#np-seek').boundingBox();
    await swipe(b.x + 60, b.y + b.height / 2, b.x + 80, b.y + 130);
    await still('começando na barra da música, devia ficar');
    await tap('#tab-lyrics');
    await js(() => (document.querySelector('#np-panel').scrollTop = 400));
    await swipe(180, 260, 180, 460);
    await still('na letra, o dedo rola a letra');
    await swipe(180, 90, 180, 420, { hold: 120 });
    await until(() => document.querySelector('#np').hidden && !document.querySelector('#app').inert, null, 'puxada pelo alto, a tela fechar');
    await open();
    ok(!(await np(g)).panel, 'aberta de novo, devia começar na capa');
    await swipe(180, 200, 184, 290, { steps: 4, pace: 20 });
    await until(() => document.querySelector('#np').hidden, null, 'um peteleco para baixo fechar');
    ok(await js(() => document.querySelector('#np').style.transform === ''), 'a tela devia voltar para o lugar dela');
  });

  await step('com o dedo, o verso e o que está em volta dele têm 44 px de altura', async () => {
    await put(g, 'mista', 16.5);
    await js(() => V.ui.closeNp());
    let bad = await small(g, '#bar-verso');
    await open('lyrics');
    bad = bad.concat(await small(g, '#np-panel .ln', '#np-artist a'));
    await tap('#tab-queue');
    bad = bad.concat(await small(g, '#np-verso', '#np .seg button'));
    await tap('#tab-cover');
    bad = bad.concat(await small(g, '#np-verso', '#np-artist a'));
    await js(() => V.ui.closeNp());
    ok(!bad.length, bad.join(' | '));
  });

  await step('puxar a página para baixo não recarrega o app', async () => {
    ok(await js(() => getComputedStyle(document.documentElement).overscrollBehaviorY === 'none'), 'o Chrome do Android recarregaria o app, e a música pararia');
  });

  await step('músicas selecionadas e avisos ficam acima do player, mesmo mais alto', async () => {
    await put(g, 'mista', 8.5);
    await js(() => V.ui.go('musicas'));
    await p.locator('#view .tr').nth(1).locator('button').last().tap();
    await p.locator('#layer .menu button', { hasText: 'Selecionar' }).tap();
    await until(() => !document.querySelector('#selbar').hidden, null, 'a barra de seleção');
    await js(() => V.ui.toast('Um aviso'));
    await p.waitForTimeout(400);
    const y = await js(() => ['#toasts .toast', '#selbar', '#bar'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)]; }));
    ok(y[0][1] <= y[1][0] && y[1][1] <= y[2][0], 'aviso, seleção e player: ' + JSON.stringify(y));
  });
  await g.close();
}

/* =================== Modo CD =================== */
async function fluxo() {
  const pc = async () => {
    const g = await t.open('Modo CD no computador', { viewport: { width: 1246, height: 1015 } });
    const { p, js, step, until } = g;
    await songs(g);
    const parts = async () => (await Promise.all(['#fx-deck', '#fx-title', '#fx-seek'].map((s) => rect(g, s)))).join(' / ');

    await step('a letra anda embaixo da capa e do título, tudo no meio da tela', async () => {
      await put(g, 'mista', 16.5, true);
      await mode(g, 'fluxo');
      await p.waitForTimeout(900);
      const w = await wrong(g);
      ok(!w, w);
      ok(!(await p.locator('#fx-all').isVisible()), 'a lista só abre ao pedir a letra inteira');
      const x = await js(() => ['#fx-deck', '#fx-title', '#fx-sub', '#fx-lyr .v-now'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return Math.round(r.left + r.width / 2); }));
      ok(x.every((v) => Math.abs(v - 623) <= 1), 'o meio da capa, do título, do artista e do verso: ' + x);
    });

    await step('um clique no verso põe a letra inteira no lugar do disco; Esc e a seta voltam, com o disco onde estava', async () => {
      const was = await parts();
      for (const shut of [() => p.keyboard.press('Escape'), () => p.click('#fx-back')]) {
        await p.click('#fx-lyr');
        ok(await p.locator('#fx-all .ln').count() === 12, 'os doze versos deviam estar ali');
        await p.waitForTimeout(700);
        const w = await wrong(g);
        ok((await js(() => V.fluxo.state().whole)) && !(await p.locator('#fx-deck').isVisible()) && !w, 'a letra inteira: ' + w);
        await shut();
        await p.waitForTimeout(700);
        const s = await js(() => V.fluxo.state());
        ok(s.on && !s.whole && s.lyrics && (await parts()) === was, `devia voltar como estava: ${JSON.stringify(s)}, ${was} → ${await parts()}`);
      }
    });

    await step('sem ninguém mexer, os controles somem, e a capa, o título e a barra não saem do lugar', async () => {
      const was = await parts();
      await until(() => V.fluxo.state().idle, null, 'os controles saírem', 9000);
      await p.waitForTimeout(500);
      ok((await parts()) === was, `a tela se mexeu: ${was} → ${await parts()}`);
      await p.mouse.move(600, 500);
      await p.mouse.move(640, 520);
      await until(() => !V.fluxo.state().idle, null, 'os controles voltarem');
      ok((await parts()) === was, 'na volta também não devia se mexer');
    });

    await step('pausada, a letra acompanha o arrasto da barra; com o mouse em cima, a dica traz o verso daquele ponto', async () => {
      await put(g, 'mista', 5);
      const b = await p.locator('#fx-seek').boundingBox();
      const y = b.y + b.height / 2;
      const tip = () => js(() => { const x = document.querySelector('#fx-tip'); return x.hidden ? null : [x.textContent, x.dataset.line]; });
      await p.mouse.move(b.x + b.width * 0.12, y);
      await p.waitForTimeout(80);
      ok((await tip())?.[1] === 'E a cidade inteira cabe dentro desta canção', 'a dica: ' + JSON.stringify(await tip()));
      await p.mouse.down();
      for (const f of [0.14, 0.16, 0.18]) await p.mouse.move(b.x + b.width * f, y);
      await p.waitForTimeout(150);
      const [seen, tipNow] = [await js(() => V.verso.lines.findIndex((l) => l.s === document.querySelector('#fx-lyr .v-now').textContent)), await tip()];
      await p.mouse.up();
      ok(+seen === verseAt(0.18 * 240), 'no meio do arrasto, o verso devia ser o daquele ponto: ' + seen);
      ok(tipNow && !tipNow[1], 'no arrasto, a letra já mostra o verso: a dica devia ter só o tempo: ' + JSON.stringify(tipNow));
    });

    await step('com “A seguir” aberta, o verso continua à vista', async () => {
      await js(() => V.fluxo.rio.rise(true));
      await p.waitForTimeout(700);
      const w = await wrong(g);
      ok(!w, w);
      await js(() => V.fluxo.rio.rise(false));
      await p.waitForTimeout(600);
    });

    await step('uma letra que chega depois aparece sem trocar de música', async () => {
      await put(g, 'sem', 9);
      ok(!(await js(() => V.fluxo.state().lyrics)), 'ainda sem letra');
      const art = await rect(g, '#fx-deck');
      await js(async () => {
        await V.store.put('lyrics', { id: 'sem', text: '[00:04.00]Chegou\n[00:08.00]A letra nova\n[03:00.00]Fim' });
        V.lib.tracks.get('sem').lyr = 2;
        V.lib.changed();
      });
      await until(() => V.fluxo.state().lyrics && document.querySelector('#fx-lyr .v-now')?.textContent === 'A letra nova', null, 'a letra aparecer', 3000);
      ok((await rect(g, '#fx-deck')) === art, 'a capa devia ficar no mesmo lugar');
    });
    await g.close();
  };

  const phone = async () => {
    const g = await t.open('Modo CD no celular', { ...t.devices[PHONE], viewport: { width: 360, height: 740 } });
    const { p, js, step, until } = g;
    await songs(g);

    await step('o verso fica embaixo do título; tocar nele abre a letra inteira, e Voltar fecha só ela', async () => {
      await put(g, 'mista', 16.5);
      await js(() => V.fluxo.setLayout('fluxo'));
      await p.locator('#fx-visual').tap(); // dos encartes ao CD, onde a capa fica sobre o verso
      await p.waitForTimeout(900);
      let w = await wrong(g);
      ok(!w, 'embaixo do título: ' + w);
      await p.locator('#fx-lyr').tap();
      await until(() => V.fluxo.state().whole, null, 'a letra inteira');
      await p.waitForTimeout(700);
      w = await wrong(g);
      ok(!w, 'na letra inteira: ' + w);
      await g.back();
      const s = await js(() => V.fluxo.state());
      ok(s.on && !s.whole && s.lyrics, 'Voltar devia fechar só a letra: ' + JSON.stringify(s));
    });

    await step('com “A seguir” aberta, uma linha com o verso', async () => {
      await js(() => V.fluxo.rio.rise(true));
      await p.waitForTimeout(700);
      const w = await wrong(g);
      ok(!w, w);
      await js(() => V.fluxo.rio.rise(false));
    });

    await step('com o dedo, os versos, as abas do alto e o nome do artista têm 44 px de altura', async () => {
      await put(g, 'mista', 16.5);
      await p.waitForTimeout(500);
      let bad = await small(g, '#fx-lyr', '#fx-sub a', '#fx-places button', '.fx-acts button:not([hidden])', '#fx-queue');
      await js(() => V.fluxo.setWhole(true));
      await p.waitForTimeout(700);
      bad = bad.concat(await small(g, '#fx-all .ln', '#fx-back'));
      await js(() => (V.fluxo.setWhole(false), V.fluxo.rio.rise(true)));
      await p.waitForTimeout(700);
      bad = bad.concat(await small(g, '#fx-verso', '#fx-back', '.fx-card', '.fx-side'));
      await js(() => V.fluxo.rio.rise(false));
      await p.waitForTimeout(500);
      ok(!bad.length, bad.join(' | '));
    });

    await step('uma letra sem tempos mostra o começo do texto, e abre inteira', async () => {
      await put(g, 'texto', 5);
      await p.waitForTimeout(500);
      ok(await js(() => { const x = document.querySelector('#fx-lyr'); return !x.hidden && x.textContent.startsWith('Linha 1 de'); }), 'o começo da letra devia estar à vista');
      await p.locator('#fx-lyr').tap();
      await until(() => V.fluxo.state().whole && /Linha 30/.test(document.querySelector('#fx-all .plain')?.textContent), null, 'o texto inteiro');
      ok(await js(() => { const x = document.querySelector('#fx-all'); return x.scrollHeight > x.clientHeight + 100; }), 'o texto comprido devia rolar');
      await g.back();
    });
    await g.close();
  };
  await Promise.all([pc(), phone()]);
}

/* =================== compartilhar trechos =================== */
async function trechos() {
  // O seletor de apps e a área de transferência ficam dentro do teste. A imagem e o vídeo são reais.
  const g = await t.open('trechos', { ...t.devices[PHONE], reducedMotion: 'reduce' }, (ctx) => ctx.addInitScript(() => {
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: (d) => !!d.files?.length });
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d) => { window.ativado = navigator.userActivation.isActive; window.saida = d; } });
    Object.defineProperty(navigator.clipboard, 'writeText', { value: async (s) => (window.copia = s) });
  }));
  const { p, js, step, until } = g;
  await songs(g);
  const open = async (id, view = 'agora') => {
    await put(g, id, 8.5);
    await mode(g, view);
    await p.locator(view === 'agora' ? '#np-share' : '#fx-share').tap();
    await p.waitForSelector('.trecho');
  };
  const close = async () => {
    await p.click('.tr-close');
    await p.waitForSelector('.trecho', { state: 'detached' });
  };
  const caption = () => p.locator('.tr-art canvas').getAttribute('aria-label');
  const input = (sel, n) => js(([sel, n]) => {
    const x = document.querySelector(sel);
    x.value = n;
    x.dispatchEvent(new Event('input'));
  }, [sel, n]);
  const downloads = [];
  p.on('download', (d) => downloads.push(d));
  const downloaded = async (d) => readFile(await d.path());
  await step('o botão fica à vista, com a cor de destaque, nas duas interfaces, no celular e no computador, e não se repete no ⋯', async () => {
    const pc = await t.open('trechos no computador', { ...PC, reducedMotion: 'reduce' });
    await songs(pc);
    for (const [who, where] of [[g, 'celular'], [pc, 'computador']])
      for (const [view, sel, more] of [['agora', '#np-share', '#np [data-act="np-menu"]'], ['fluxo', '#fx-share', '#fx-menu']])
        for (const id of ['mista', 'sem']) {
          await put(who, id, 8.5);
          await mode(who, view);
          const s = await who.js((sel) => {
            const b = document.querySelector(sel);
            const r = b.getBoundingClientRect();
            const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
            const probe = document.createElement('i');
            probe.style.color = 'var(--accent)';
            b.append(probe);
            const accent = getComputedStyle(probe).color;
            probe.remove();
            // O dedo acerta também um pouco fora do desenho: 44 px em cada sentido.
            const finger = [[0, 0], [-20, 0], [20, 0], [0, -20], [0, 20]].every(([dx, dy]) => b.contains(document.elementFromPoint(x + dx, y + dy)));
            return { finger, icon: !!b.querySelector('svg')?.getBoundingClientRect().width, accent: getComputedStyle(b).backgroundColor === accent, text: b.innerText.trim(), name: b.getAttribute('aria-label') };
          }, sel);
          const at = `${where}, ${view}, “${id}”: ${JSON.stringify(s)}`;
          ok(s.finger && s.accent && s.name === 'Compartilhar trecho', 'o botão devia estar à vista, inteiro e em destaque: ' + at);
          ok(s.icon && !s.text, 'só o símbolo, nas duas interfaces: ' + at);
          await who.p.click(more);
          const items = await who.p.locator('#layer .menu button').allInnerTexts();
          await who.p.keyboard.press('Escape');
          await who.p.waitForSelector('#layer .menu', { state: 'detached' });
          ok(!items.some((x) => /Compartilhar/.test(x)) && items.some((x) => /Meus vídeos/.test(x)), `${at}. O menu: ${items}`);
        }
    // Pelo teclado: abre, Esc fecha e o foco volta para o botão.
    await pc.p.focus('#fx-share');
    await pc.p.keyboard.press('Enter');
    await pc.p.waitForSelector('.trecho');
    await pc.p.keyboard.press('Escape');
    await pc.p.waitForSelector('.trecho', { state: 'detached' });
    ok((await pc.js(() => document.activeElement.id)) === 'fx-share', 'o foco devia voltar para o botão');
    const none = await pc.js(() => {
      V.ui.paintTrack(null);
      return ['#np-share', '#fx-share'].map((s) => document.querySelector(s).hidden).join();
    });
    ok(none === 'true,true', 'sem música, não há o que compartilhar: ' + none);
    await pc.close();
  });
  await step('Clássica abre no verso atual, escolhe só vizinhos e envia só o PNG ou o texto', async () => {
    await open('mista');
    await p.waitForSelector('.tr-save');
    ok((await caption()).includes('A rua') && !(await caption()).includes('Eu volto'), 'o cartão devia começar no verso atual');
    await p.locator('[data-line="2"]').tap();
    await p.click('.tr-copy');
    const text = await js(() => window.copia);
    ok(text.includes('sol\nEu volto') && text.includes('Janela Acesa — Trio Garoa · 0:08') && !text.includes('Conto os passos'), text);
    await p.click('.tr-share');
    const image = await js(async () => {
      const { files } = window.saida;
      const pic = await createImageBitmap(files[0]);
      return [Object.keys(window.saida).join(), files.length, files[0].type, pic.width, pic.height];
    });
    ok(image.join() === 'files,1,image/png,1080,1080', image.join());
    ok(!downloads.length, 'compartilhar o cartão não deve iniciar um download');
    await p.click('[data-line="7"]');
    ok((await p.textContent('.tr-count')) === '1 / 5', 'verso distante devia recomeçar a escolha');
    await g.shot('cartão');
    await p.click('[data-line="0"]');
    await p.focus('[data-line="0"]');
    for (let i = 0; i < 5; i++) {
      await p.keyboard.press('ArrowDown');
      await p.keyboard.press('Enter');
    }
    ok(await p.locator('.tr-lines [aria-pressed="true"]').count() === 5, 'o sexto verso não devia apagar a escolha');
    ok((await p.textContent('.tr-msg')).includes('cinco versos'), 'faltou explicar o limite');
    await close();
  });
  let original;
  const interval = () => p.textContent('.tr-cut output');
  await step('o vídeo usa a escolha do cartão e permite mudar os versos na própria aba', async () => {
    await open('mista');
    await p.click('[data-line="2"]');
    await p.click('.tr-clip');
    ok(await p.isVisible('.tr-lines') && !(await p.isVisible('.tr-times')), 'o vídeo sincronizado deve permitir escolher os versos sem arrastar os tempos');
    ok(await interval() === '0:08 – 0:16,5', 'a seleção do cartão deve incluir a margem para terminar o canto');
    await p.locator('.tr-more').tap();
    ok(await interval() === '0:08 – 0:16,75', 'só o fim deve mudar ao estender o canto');
    await p.click('.tr-card');
    await p.click('.tr-clip');
    ok(await interval() === '0:08 – 0:16,75', 'trocar de aba deve manter o ajuste');
    for (let i = 0; i < 3; i++) await p.click('.tr-less');
    ok(await interval() === '0:08 – 0:16' && await p.isDisabled('.tr-less'), 'é possível voltar à marca da letra');
    await p.click('[data-line="1"]');
    await p.click('[data-line="3"]');
    ok(await interval() === '0:12 – 0:20,5', 'o novo trecho deve acrescentar a margem à primeira marca vazia');
    await p.focus('.tr-more');
    for (let i = 0; i < 10; i++) await p.keyboard.press('Enter');
    ok(await interval() === '0:12 – 0:23' && await p.isDisabled('.tr-more'), 'a margem pelo teclado chega a três segundos');
    await p.click('.tr-card');
    ok((await caption()).includes('Eu volto') && (await caption()).includes('Conto') && !(await caption()).includes('A rua'), 'o cartão também deve preservar a escolha do vídeo');
    await close();
  });
  await step('Fluxo grava só os versos escolhidos, com áudio e legenda, e deixa ouvir sem mudar a fila', async () => {
    await js(() => V.store.put('lyrics', { id: 'longa', text: [
      '[00:07.210]Antes', '[00:08.250]Um passo', '[00:08.850]Outro passo', '[00:11.200]Depois',
      '[00:11.750]', '[00:16.000]Uma pausa longa', '[00:52.000]Longe', '[03:56.000]Fim',
    ].join('\n') }));
    await open('longa', 'fluxo');
    await p.click('.tr-clip');
    ok(await p.isVisible('.tr-lines'), 'faltou a seleção de versos');
    ok(await interval() === '0:08,25 – 0:08,85', 'um verso curto não pode avançar sobre o próximo');
    await p.locator('[data-line="2"]').tap();
    ok(await interval() === '0:08,25 – 0:11,2', 'não avançar automaticamente sobre o próximo verso muito curto');
    ok(await p.isVisible('.tr-more'), 'faltou ajustar o final');
    await p.click('.tr-more');
    ok(await interval() === '0:08,25 – 0:11,45', 'o ajuste deve manter as frações de segundo');
    ok((await caption()).includes('Um passo') && !(await caption()).includes('Outro passo'), 'o vídeo começa só no primeiro verso escolhido');
    const pos = await js(() => V.player.time());
    const queue = await js(() => JSON.stringify(V.player.queue));
    await js(() => {
      window.quadros = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        window.corte = args.slice(1);
        return start.apply(this, args);
      };
      const draw = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (s, ...rest) {
        if (this.canvas.closest('.tr-art')) window.quadros.push(s);
        return draw.call(this, s, ...rest);
      };
    });
    await p.click('.tr-make');
    ok(await p.isDisabled('.tr-more') && await p.isDisabled('.tr-less'), 'não mudar o final no meio da gravação');
    await until(() => !document.querySelector('.trecho video').hidden, null, 'a prévia do vídeo', 16000);
    ok(await js(() => window.quadros.includes('Outro passo') && !window.quadros.some((s) => ['Antes', 'Depois'].includes(s))), 'a legenda deve mudar com o áudio sem mostrar versos de fora');
    ok(await js(() => window.corte[0] === 8.25 && Math.abs(window.corte[1] - 3.2) < .0001), 'a origem do áudio deve receber o início e a duração exatos');
    await until(() => document.querySelector('.trecho video').videoWidth > 0, null, 'as medidas do vídeo');
    ok(!downloads.length, 'a prévia não deve baixar nada');
    ok(await js(async () => !(await V.store.range('kv', 'video:', 'video:\uffff')).length), 'a prévia não deve ir para Meus vídeos');
    const auto = p.waitForEvent('download', { timeout: 2500 }).catch(() => null);
    await p.locator('.tr-share').tap();
    const d = await auto;
    ok(d, 'Compartilhar devia iniciar o download do vídeo');
    original = await downloaded(d);
    ok(await js(() => window.ativado), 'o seletor de apps precisa do próprio toque');
    ok(original.equals(Buffer.from(await js(async () => Array.from(new Uint8Array(await window.saida.files[0].arrayBuffer()))))), 'o download e o vídeo enviado diferem');
    await p.click('.tr-share');
    const data = await js(async () => {
      const v = document.querySelector('.trecho video');
      const f = window.saida.files[0];
      const audio = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await f.arrayBuffer());
      return [v.videoWidth, v.videoHeight, f.type, f.size, window.saida.files.length, audio.duration];
    });
    ok(data[0] === 1080 && data[1] === 1080 && /^video\/(webm|mp4)$/.test(data[2]) && data[3] > 5000 && data[4] === 1, 'o arquivo ' + data);
    ok(data[5] >= 3.2 && data[5] < 3.6, 'a trilha de áudio exportada deve chegar ao último pacote, duração ' + data[5]);
    await js(() => document.querySelector('.trecho video').play());
    await until(() => document.querySelector('.trecho video').currentTime > .25, null, 'a prévia tocar');
    ok(await p.isVisible('.tr-more'), 'faltou ajustar o final');
    await p.click('.tr-more');
    ok(await interval() === '0:08,25 – 0:11,7' && !await p.isVisible('.tr-share') && await p.isVisible('.tr-make'), 'mudar o fim descarta o vídeo antigo');
    await p.click('[data-line="6"]');
    ok(await interval() === '3:56 – 4:00' && !await p.isVisible('.tr-final'), 'o último verso vai até o fim da música, sem ajuste além dele');
    await p.click('[data-line="5"]');
    ok(!await p.isVisible('.tr-make') && (await p.textContent('.tr-msg')).includes('30'), 'não cortar a seleção longa sem avisar');
    await p.click('[data-line="6"]');
    ok(await interval() === '0:52 – 1:22' && (await p.textContent('.tr-msg')).includes('primeiros 30'), 'um verso longo deve indicar o limite de 30 segundos');
    await p.click('.tr-make');
    await p.click('.tr-make');
    await until(() => /cancelada/.test(document.querySelector('.tr-msg').textContent), null, 'parar a gravação');
    ok(await js(([q, pos]) => JSON.stringify(V.player.queue) === q && !V.player.isPlaying() && Math.abs(V.player.time() - pos) < .1, [queue, pos]), 'o player devia ficar como estava');
    await close();
    ok(downloads.length === 1, 'não duplicar o download no reenvio nem baixar ao cancelar');
    await p.click('#fx-menu');
    await g.menu('Meus vídeos');
    await p.waitForSelector('.tv-open');
    ok(await p.locator('.tv-open').count() === 1, 'só o vídeo compartilhado deve estar na lista');
    await p.click('.tv-close');
  });
  await step('letra sem tempos, texto fixo no vídeo, salvar sem Web Share e sem perder a escolha ao trocar de música', async () => {
    await js(() => { delete navigator.share; delete navigator.canShare; });
    await open('texto');
    await p.click('[data-line="1"]');
    await p.click('.tr-clip');
    ok((await caption()).includes('Linha 2') && !(await caption()).includes('Linha 3'), 'só a escolha');
    ok(await p.isVisible('.tr-times') && !await p.isVisible('.tr-cut'), 'só sem marcações de tempo o corte é manual');
    await input('.tr-start', 11);
    ok(await p.inputValue('.tr-end') === '26', 'mudar o começo mantém a duração');
    await input('.tr-end', 100);
    ok(await p.inputValue('.tr-end') === '41', 'máximo de 30 s');
    await put(g, 'mista', 10);
    await p.click('.tr-card');
    ok((await caption()).includes('Só o Texto'), 'a janela trocou de música sozinha');
    const d = p.waitForEvent('download');
    await p.click('.tr-save');
    ok((await d).suggestedFilename().endsWith('.png'), 'salvar a imagem');
    await close();
  });
  await step('num navegador que não grava vídeo, só o cartão é oferecido, e a música sem letra explica por quê', async () => {
    const old = await t.open('trechos sem gravação', { ...t.devices[PHONE], reducedMotion: 'reduce' }, (ctx) => ctx.addInitScript(() => { delete window.MediaRecorder; }));
    await songs(old);
    await put(old, 'mista', 8.5);
    await mode(old, 'agora');
    await old.p.locator('#np-share').tap();
    await old.p.waitForSelector('.tr-save:visible, .tr-share:visible'); // o cartão
    ok(!(await old.p.locator('.tr-modes').isVisible()) && !(await old.p.locator('.tr-make').isVisible()), 'o vídeo não devia ser oferecido: ' + (await old.p.innerText('.trecho')));
    await old.p.click('.tr-close');
    await old.p.waitForSelector('.trecho', { state: 'detached' });
    await put(old, 'sem', 8.5);
    await old.p.locator('#np-share').tap();
    await old.p.waitForSelector('.trecho');
    ok(/não grava vídeos/.test(await old.p.textContent('.tr-msg')) && !(await old.p.locator('.tr-make').isVisible()) && !(await old.p.locator('.tr-none').isVisible()), 'sem letra: ' + (await old.p.innerText('.trecho')));
    await old.close();
  });
  await step('sem letra, inclui versos digitados só no trecho, sem interpretar HTML', async () => {
    await open('sem');
    ok(!(await p.isVisible('.tr-make')), 'o trecho precisa de versos');
    await p.fill('.tr-note', '<b>Trecho de teste</b>');
    await p.waitForSelector('.tr-make');
    ok((await caption()).includes('<b>Trecho de teste</b>') && !await p.locator('.tr-art b').count(), 'o verso digitado');
    await close();
    ok(await js(() => !V.verso.has()), 'a música devia continuar sem letra');
  });
  await step('o ajuste de final respeita o fim do áudio e o limite de 30 segundos', async () => {
    await js(() => V.lib.setLyrics('longa', 'mine', [
      '[00:08.000]Início', '[00:37.900]Perto do limite', '[03:57.000]Perto do fim', '[03:59.850]',
    ].join('\n')));
    await open('longa');
    await p.click('.tr-clip');
    ok(await interval() === '0:08 – 0:38' && await p.isDisabled('.tr-more'), 'a margem só pode usar o que resta dos 30 segundos');
    await p.click('[data-line="2"]');
    ok(await interval() === '3:57 – 4:00' && await p.isDisabled('.tr-more'), 'não pode ultrapassar o fim da faixa');
    await close();
  });
  await step('sem espaço em Meus vídeos, avisa e permite repetir um download recusado', async () => {
    await js(() => V.lib.setLyrics('mista', 'mine', '[00:01]Antes\n[00:08]Teste\n[00:09.2]Depois'));
    await open('mista');
    await p.click('.tr-clip');
    await p.click('.tr-make');
    await p.waitForSelector('.trecho video:visible');
    ok(!await p.isVisible('.tr-share'), 'não há seletor de apps neste navegador');
    await js(() => {
      window.guardar = V.store.putMany;
      window.baixar = V.plat.saveFile;
      V.plat.saveFile = async () => 'unavailable';
      V.store.putMany = async (table, rows) => {
        if (rows.some((r) => r.k?.startsWith('video:'))) throw new DOMException('Sem espaço', 'QuotaExceededError');
        return window.guardar(table, rows);
      };
    });
    try {
      await p.click('.tr-save');
      await p.locator('.tr-msg').filter({ hasText: 'Não foi possível baixar' }).waitFor();
      await js(() => { V.plat.saveFile = window.baixar; });
      const d = p.waitForEvent('download');
      await p.click('.tr-save');
      ok((await downloaded(await d)).length > 0, 'o download deve funcionar sem espaço no banco');
      const msg = await p.textContent('.tr-msg');
      ok(msg.includes('Download solicitado') && msg.includes('Não foi possível guardar'), 'o aviso deve distinguir o download da cópia local');
      ok(await js(async () => (await V.store.range('kv', 'video:', 'video:\uffff')).length === 2), 'o vídeo anterior deve continuar sozinho no banco');
    } finally {
      await js(() => { V.store.putMany = window.guardar; V.plat.saveFile = window.baixar; });
      await close();
    }
  });
  await step('no APK, a página salva contém o trecho e deixa baixar o cartão sem servidor', async () => {
    await js(() => {
      V.nativo.on = true;
      V.nativo.save = async (name, type, text) => {
        window.pagina = { name, type, text };
        return true;
      };
    });
    await open('mista');
    await p.click('.tr-save');
    await until(() => window.pagina, null, 'o pedido de salvar a página');
    const page = await js(() => window.pagina);
    ok(page.type === 'text/html' && !page.text.includes('Música/'), 'a página não deve levar caminhos locais');
    const local = await p.context().newPage();
    await local.setContent(page.text);
    ok(await local.evaluate(() => document.querySelector('img').naturalWidth === 1080 && document.querySelector('a').href.startsWith('data:image/png;')), 'não preparou o PNG para salvar');
    await local.close();
    await close();
  });
  await step('Meus vídeos conserva o arquivo após recarregar, deixa baixar e só exclui com confirmação', async () => {
    await p.reload();
    await p.waitForSelector('html.ready');
    await js(async () => {
      V.fluxo.show(false, { instant: true });
      V.player.pause();
      await V.lib.clearAll();
      V.ui.go('ajustes');
    });
    await p.click('.set-list [data-id=library]');
    ok(await p.locator('[data-act="my-videos"]').count() === 1, 'faltou Meus vídeos em Ajustes');
    const before = downloads.length;
    await p.click('[data-act="my-videos"]');
    await p.click('.tv-open');
    await until(() => document.querySelector('.tv-view video')?.videoWidth > 0, null, 'vídeo reaberto');
    ok(downloads.length === before, 'abrir a lista e assistir não deve baixar');
    const again = p.waitForEvent('download');
    await p.click('.tv-view .tr-save');
    ok(original.equals(await downloaded(await again)), 'baixar depois de reabrir precisa preservar o arquivo inteiro');
    await p.click('.tv-view .tr-close');
    await p.click('.tv-remove');
    await p.getByRole('button', { name: 'Cancelar', exact: true }).click();
    ok(await p.locator('.tv-open').count() === 1, 'cancelar deve manter o vídeo');
    await p.click('.tv-remove');
    await p.getByRole('button', { name: 'Excluir', exact: true }).click();
    await p.waitForSelector('.tv-empty:visible');
    ok((await js(() => V.store.range('kv', 'video:', 'video:\uffff'))).length === 0, 'sobrou um registro do vídeo');
    await p.click('.tv-close');
  });
  await g.close();
}

/* =================== menos detalhes em Tocando agora =================== */
async function simples() {
  const g = await t.open('capa simples', { ...t.devices[PHONE], viewport: { width: 390, height: 805 } });
  const { p, js, step, until } = g;
  const art = p.locator('.np-art');
  const simple = async () => (await art.getAttribute('aria-pressed')) === 'true';
  const extras = p.locator('#np :is(.np-top, .np-head .ib, .np-none, .np-times, .np-loud, .seg, .np-panel):visible');
  const layout = async () => (await Promise.all(['.np-art', '#np-seek', '#np-play'].map((sel) => rect(g, sel)))).join('/');
  await songs(g);
  await put(g, 'mista', 28.5);
  await mode(g, 'agora');
  await p.waitForTimeout(400);

  await step('um toque na capa deixa só capa, título, artista, verso, barra e três botões. Outro toque restaura a tela', async () => {
    const before = await layout();
    await art.tap();
    ok((await simple()) && !(await extras.count()), 'ficaram detalhes na tela');
    const buttons = await p.locator('.np-btns button:visible').evaluateAll((all) => all.map((b) => b.dataset.act));
    ok(buttons.join() === 'prev,toggle,next', 'botões à vista ' + buttons);
    ok((await p.locator('#np-art:visible, #np-title:visible, #np-artist:visible, #np-seek:visible').count()) === 4, 'faltou parte da música');
    ok(!(await wrong(g)), await wrong(g));
    await art.tap();
    ok(!(await simple()) && (await extras.count()) && (await layout()) === before, 'devia voltar à tela completa');
    ok(await js(() => !V.player.isPlaying() && Math.abs(V.player.time() - 28.5) < 0.1), 'mudou a reprodução ao tocar na capa');
  });

  await step('a barra e os três botões funcionam e trocar de faixa mantém a tela simples', async () => {
    await art.tap();
    await p.locator('#np-seek').tap();
    await until(() => Math.abs(V.player.time() - 120) < 2, null, 'a barra levar ao meio da música');
    await p.locator('#np-play').tap();
    await g.playing();
    await p.locator('#np-play').tap();
    await until(() => !V.player.isPlaying(), null, 'pausar');
    await p.locator('.np-btns [data-act="next"]').tap();
    await until(() => V.player.current === 'longa', null, 'ir para a próxima');
    await p.locator('.np-btns [data-act="prev"]').tap();
    await until(() => V.player.current === 'mista', null, 'voltar à anterior');
    ok((await simple()) && !(await extras.count()), 'saiu da tela simples');
  });

  await step('a capa e os controles ficam no lugar com verso curto, longo, sem tempos e sem letra', async () => {
    const before = await layout();
    for (const id of ['sem', 'texto', 'longa', 'mista']) {
      await put(g, id, 4.5);
      await p.waitForTimeout(100);
      ok((await layout()) === before && !(await extras.count()), 'algo mudou de lugar em ' + id);
      if (id === 'sem' || id === 'texto') ok(!(await p.locator('#np-verso').isVisible()), 'mostrou texto sem sincronização');
      else ok(!(await wrong(g)), await wrong(g));
    }
  });

  await step('do celular pequeno ao tablet e ao computador, o verso cabe e os controles respondem ao dedo', async () => {
    await put(g, 'mista', 28.5);
    for (const [width, height] of [[320, 568], [568, 320], [740, 360], [800, 1280], [1360, 820], [390, 805]]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(120);
      const bad = await small(g, '.np-art', '#np-seek', '#np-play', '.np-btns [data-act="prev"]', '.np-btns [data-act="next"]');
      const problem = await wrong(g);
      const fits = await js(() => {
        const box = document.querySelector('.np-body');
        return box.scrollHeight <= box.clientHeight + 1 && box.scrollWidth <= box.clientWidth + 1;
      });
      ok(fits && !problem && !bad.length && !(await extras.count()), width + '×' + height + ' ' + (problem || bad.join() || 'rolagem ou detalhes à vista'));
    }
  });

  await step('o verso abre a letra, Voltar devolve a capa completa e puxar a capa para baixo fecha', async () => {
    await p.locator('#np-verso').tap();
    ok((await np(g)).tab === 'Letra' && !(await simple()), 'o verso devia abrir a letra');
    await g.back();
    await art.tap();
    await g.back();
    ok((await np(g)).open && !(await simple()), 'Voltar devia mostrar a capa completa');
    await art.tap();
    await g.swipe(180, 150, 180, 460, { hold: 120 });
    await until(() => document.querySelector('#np').hidden, null, 'fechar puxando a capa');
    await js(() => V.ui.openNp());
    ok(!(await simple()) && (await extras.count()), 'reabriu sem os detalhes');
  });
  await g.close();

  const pc = await t.open('capa simples no computador', PC);
  await pc.step('o teclado alterna a capa sem perder o foco e Esc volta antes de fechar', async () => {
    await songs(pc);
    await put(pc, 'mista', 28.5);
    await mode(pc, 'agora');
    await pc.p.locator('.np-art').press('Enter');
    ok(await pc.js(() => document.activeElement.matches('#np.simple .np-art[aria-pressed="true"]')), 'o foco devia ficar na capa');
    await pc.p.keyboard.press('Escape');
    ok((await np(pc)).open && (await pc.p.locator('#tab-cover').isVisible()), 'Esc devia devolver os detalhes');
    await pc.p.keyboard.press('Escape');
    ok(!(await np(pc)).open, 'o segundo Esc devia fechar');
  });
  await pc.close();
}

const groups = { tamanhos, vazios, telas, computador, celular, simples, fluxo, trechos };
const want = process.argv.slice(2);
for (const n of want) ok(groups[n], `grupo desconhecido: ${n}`);
const chosen = (want.length ? want : Object.keys(groups)).map((n) => groups[n]);
// Dois de cada vez: os que medem o tempo não podem disputar o computador com todos.
await Promise.all([0, 1].map(async () => { for (let f; (f = chosen.shift()); ) await f(); }));
await t.done();
