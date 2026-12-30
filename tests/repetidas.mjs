// As músicas repetidas na tela (js/repetidas.js): de onde elas vêm, o que aparece, o que sai sozinho e o que a pessoa
// decide. As regras, sem navegador, estão em repetidas.test.mjs, e entre dois aparelhos, em sync.test.mjs.
//
//   node tests/repetidas.mjs [computador] [pasta] [celular]

import { start, ok, PC, PHONE } from './navegador.mjs';

const t = await start();
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)}, e não ${JSON.stringify(b)}`);
const T = ['Aurora', 'Meio-dia', 'Poente'];

/* O que as páginas usam: wav(endereço, dados, opções) faz um WAV com etiquetas (ID3), e disc(pasta, músicas, opções), um
 * álbum inteiro. rate muda a qualidade do arquivo (e o tamanho), e extra, só o tamanho. */
const kit = () => {
  const enc = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
  const cat = (...p) => new Uint8Array(p.flatMap((x) => [...x]));
  const num = (n, little) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n, little);
    return b;
  };
  const chunk = (id, d) => cat(enc(id), num(d.length, true), d, new Uint8Array(d.length % 2));
  window.wav = (path, tags, { secs = 4, extra = 0, rate = 8000, mtime = 1.7e12 } = {}) => {
    const body = cat(...Object.entries(tags).map(([k, v]) => cat(enc(k), num(String(v).length + 1), [0, 0, 0], enc(String(v)))));
    const n = body.length + extra;
    const tag = cat(enc('ID3'), [3, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127], body, new Uint8Array(extra));
    const f = new DataView(new ArrayBuffer(16));
    f.setUint16(0, 1, true), f.setUint16(2, 1, true), f.setUint32(4, rate, true), f.setUint32(8, rate, true), f.setUint16(12, 1, true), f.setUint16(14, 8, true);
    const all = cat(enc('WAVE'), chunk('fmt ', new Uint8Array(f.buffer)), chunk('data', new Uint8Array(rate * secs).fill(128)), chunk('id3 ', tag));
    return { path, file: new File([enc('RIFF'), num(all.length, true), all], path.split('/').pop(), { type: 'audio/wav', lastModified: mtime }) };
  };
  window.disc = (dir, names, { album = 'Dia Claro', artist = 'Vento Norte', name = (x, i) => `0${i + 1} - ${x}.wav`, ...o } = {}) =>
    names.map((x, i) => wav((dir ? dir + '/' : '') + name(x, i), { TIT2: x, TPE1: artist, TPE2: artist, TALB: album, TRCK: `${i + 1}/${names.length}` }, o));
  // O que uma pessoa vê: os álbuns com este nome, cada um com as músicas.
  window.seen = (title) => [...V.lib.albums.values()].filter((a) => a.title === title).map((a) => a.tracks.map((id) => V.lib.tracks.get(id).title));
  window.files = (title) => [...V.lib.tracks.values(), ...V.lib.spare.values()].filter((x) => x.album === title).length;
};
const add = (g, fn, arg) => g.js(`V.ui.importFlow((${fn.toString()})(${JSON.stringify(arg)})).then(() => 0)`);
// Como a biblioteca ficava até a 1.9.12: os arquivos idênticos entram também (hoje, quem adiciona nem os guarda de novo).
const old = (g, fn, arg) =>
  g.js(`(async () => {
    const { equal } = V.repetidas;
    V.repetidas.equal = async () => false;
    await V.lib.importEntries((${fn.toString()})(${JSON.stringify(arg)}), { mode: 'copy' });
    V.repetidas.equal = equal;
  })()`);
const dlg = '#layer .dlg.rep';

/* =================== no computador =================== */
async function computador() {
  const g = await t.open('computador', PC);
  await g.js(kit);

  await g.step('o mesmo álbum, adicionado de cinco jeitos, tem uma música de cada', async () => {
    const twice = async (album, one, two) => {
      await add(g, one, T);
      if (two) await add(g, two, T);
      eq(await g.js((a) => seen(a), album), [T], album);
    };
    await twice('Um', (T) => disc('Vento Norte/Um', T, { album: 'Um' }), (T) => disc('Vento Norte/Um', T, { album: 'Um' }));
    await twice('Dois', (T) => disc('Vento Norte/Dois', T, { album: 'Dois' }), (T) => disc('Vento Norte/Dois', T, { album: 'Dois', name: (x) => `Vento Norte - ${x}.wav` }));
    await twice('Três', (T) => [...disc('Vento Norte/Três', T, { album: 'Três' }), ...disc('Vento Norte/Três', T, { album: 'Três', rate: 11025, name: (x, i) => `${i + 1} ${x}.wav` })]);
    await twice('Quatro', (T) => disc('', T, { album: 'Quatro' }), (T) => disc('', T, { album: 'Quatro', extra: 400, mtime: 1.75e12 }));
    await twice('Cinco', (T) => disc('Vento Norte/Cinco', T, { album: 'Cinco' }), (T) => disc('Cinco', T, { album: 'Cinco' }));
    // O arquivo idêntico nem entra de novo. Os de Três têm outra qualidade, e os de Quatro, outra etiqueta: ficam guardados.
    eq(await g.js(() => ['Um', 'Dois', 'Três', 'Quatro', 'Cinco'].map(files)), [3, 3, 6, 6, 3], 'arquivos guardados de cada álbum');
  });

  await g.step('a mensagem de quem adiciona diz que elas já estavam', async () => {
    await add(g, (T) => disc('Outra/Um', T, { album: 'Um' }), T);
    await g.toast('3 já estavam na biblioteca');
    await add(g, (T) => disc('Vento Norte/Um', T, { album: 'Um', rate: 16000, name: (x) => x + ' (16).wav' }), T);
    await g.toast('3 já estavam, e estes arquivos são melhores');
    eq(await g.js(() => seen('Um')), [T], 'Um');
  });

  await g.step('as cópias idênticas que já estavam guardadas saem sozinhas, e a pessoa fica sabendo uma vez das outras', async () => {
    await old(g, (T) => [...disc('Vento Norte/Antigo', T, { album: 'Antigo' }), ...disc('Vento Norte/Antigo', T, { album: 'Antigo', name: (x, i) => `0${i + 1} - ${x} (1).wav` })], T);
    eq(await g.js(() => [seen('Antigo'), files('Antigo')]), [[T], 6], 'antes da limpeza');
    await g.until(() => [...document.querySelectorAll('#toasts .toast')].some((x) => /cópias idênticas foram apagadas: .* livres/.test(x.textContent)), null, 'o aviso das cópias apagadas', 20000);
    eq(await g.js(() => ['Um', 'Três', 'Antigo'].map(files)), [6, 6, 3], 'só saem as idênticas');
    eq(await g.js(async () => (await V.store.all('media')).filter((m) => m.blob).length), 27, 'arquivos no banco');
    await g.p.locator('#toasts .toast', { hasText: 'idênticas' }).getByRole('button', { name: 'Ver' }).click();
    await g.p.waitForSelector(dlg);
    eq(await g.p.locator(`${dlg} h3`).allTextContents(), ['Quatro · Vento Norte', 'Três · Vento Norte', 'Um · Vento Norte'], 'os álbuns da janela');
    eq(await g.p.locator(`${dlg} .set-row`).count(), 9, 'músicas da janela');
    await g.shot('janela das repetidas');
    await g.p.keyboard.press('Escape');
    await g.p.waitForSelector(dlg, { state: 'detached' });
  });

  await g.step('uma que vira cópia no meio da música continua tocando, com os plays e a curtida', async () => {
    await add(g, () => disc('Vento Norte/Seis', ['Longa', 'Outra'], { album: 'Seis', secs: 40 }));
    await g.album('Seis', 0);
    await g.playing('Longa');
    await g.js(() => (V.lib.toggleLike(V.player.current), V.player.seek(12)));
    const was = await g.js(() => ({ id: V.player.current, el: V.player.audio ? 1 : 0 }));
    await add(g, () => disc('Vento Norte/Seis', ['Longa', 'Outra'], { album: 'Seis', secs: 40, rate: 16000, name: (x) => x + ' melhor.wav' }));
    await g.until((id) => V.player.current !== id && V.lib.spare.has(id), was.id, 'o arquivo melhor aparecer no lugar');
    const now = await g.js(() => ({ on: V.player.isPlaying(), at: V.player.time(), t: V.lib.tracks.get(V.player.current), order: V.player.ctx.ids.map((id) => V.lib.tracks.has(id)) }));
    ok(now.on && now.at >= 11.5 && now.at < 25, `devia continuar de onde estava: ${JSON.stringify([now.on, now.at])}`);
    eq([now.t.title, now.t.sampleRate, !!now.t.liked, now.order], ['Longa', 16000, true, [true, true]], 'a música que toca');
    ok(await g.js(() => document.querySelector('#bar').textContent.includes('Longa')), 'o player devia continuar com o nome dela');
    await g.js(() => V.player.toggle());
  });

  await g.step('Ajustes mostra quantas são, e “Separar” e “Juntar de novo” valem na hora', async () => {
    await g.js(() => V.ui.go('ajustes'));
    await g.p.click('.set-list [data-id=library]');
    const row = g.p.locator('.set-row', { hasText: 'Músicas repetidas' });
    ok(/11\s+músicas\s+estão em mais de um arquivo/.test(await row.textContent()), await row.textContent());
    await row.getByRole('button', { name: 'Ver' }).click();
    await g.p.waitForSelector(dlg);
    await g.p.getByRole('button', { name: 'Separar Aurora' }).first().click();
    eq(await g.js(() => seen('Quatro')), [['Aurora', 'Aurora', 'Meio-dia', 'Poente']], 'separada, aparece como outra música');
    ok(/Um arquivo que você separou/.test(await g.p.textContent(dlg)), 'a janela devia dizer que uma está separada');
    await g.p.waitForTimeout(400);
    ok(await g.js(() => document.activeElement.closest('.dlg')), 'o foco devia ficar na janela');
    await g.p.getByRole('button', { name: 'Juntar de novo' }).click();
    eq([await g.js(() => seen('Quatro')), await g.p.locator(`${dlg} .set-row`).count()], [[T], 11], 'junta de novo');
  });

  await g.step('“Apagar as cópias” pergunta antes e deixa a música com o arquivo que aparece', async () => {
    await g.p.locator(`${dlg} .danger`).click();
    const q = g.p.locator('#layer .dlg', { hasText: 'Apagar 11 cópias?' });
    await q.waitFor();
    await q.getByRole('button', { name: 'Cancelar' }).click();
    await g.p.waitForSelector(dlg);
    eq(await g.js(() => V.lib.spare.size), 11, 'cancelar não apaga');
    await g.p.locator(`${dlg} .danger`).click();
    await q.getByRole('button', { name: 'Apagar' }).click();
    await g.toast('11 cópias apagadas');
    eq(await g.js(async () => [V.lib.spare.size, (await V.store.all('tracks')).length, V.lib.tracks.size, V.lib.tracks.get(V.player.current).title]), [0, 20, 20, 'Longa'], 'o que ficou');
    await g.until(() => !document.querySelector('#view').textContent.includes('Músicas repetidas'), null, 'a linha sair de Ajustes');
  });

  await g.step('os detalhes dizem em que outro arquivo a música está', async () => {
    await add(g, () => disc('Vento Norte/Sete', ['Nuvem'], { album: 'Sete' }));
    await add(g, () => disc('Vento Norte/Sete', ['Nuvem'], { album: 'Sete', rate: 16000, name: (x) => x + ' hq.wav' }));
    await g.js(() => V.ui.details([...V.lib.tracks.values()].find((x) => x.title === 'Nuvem')));
    const text = await g.p.textContent('#layer .dlg');
    ok(/Também em.*Sete\/01 - Nuvem\.wav/.test(text), text.slice(0, 400));
    await g.p.keyboard.press('Escape');
  });

  await g.step('depois de fechar e abrir, tudo continua junto, com a curtida e a contagem', async () => {
    const plays = await g.js(() => (V.lib.countPlay([...V.lib.tracks.values()].find((x) => x.title === 'Nuvem').id, null), 1));
    await g.p.waitForTimeout(300);
    await g.p.reload();
    await g.p.waitForSelector('html.ready');
    await g.js(kit);
    eq([await g.js(() => seen('Sete')), await g.js(() => V.lib.spare.size)], [[['Nuvem']], 1], 'Sete');
    eq(await g.js(() => ['Nuvem', 'Longa'].map((n) => [...V.lib.tracks.values()].find((x) => x.title === n)).map((x) => [x.plays, !!x.liked])), [[plays, false], [await g.js(() => [...V.lib.tracks.values()].find((x) => x.title === 'Longa').plays), true]], 'plays e curtida');
  });
  await g.step('mesmo álbum, título e tamanho com artistas diferentes preservam a curtida e a playlist', async () => {
    const r = await g.js(async () => {
      const L = V.lib;
      const [a, b] = ['Ana Sul', 'Bia Luz'].map((artist, i) => disc('Pasta ' + i, ['Luar'], { album: 'Seleção', artist, mtime: 1700000000000 + i * 1000 })[0]);
      await L.importEntries([a], { mode: 'copy' });
      const id = L.trackId(a.path, a.file.size, true);
      L.toggleLike(id, true);
      const pl = L.createPlaylist('Seleção local', [id]);
      await L.importEntries([b], { mode: 'copy' });
      return [a.file.size === b.file.size, [...L.tracks.values()].filter(t => t.title === 'Luar').length, !!L.tracks.get(id)?.liked, pl.ids[0] === id];
    });
    eq(r, [true, 2, true, true], 'artistas diferentes');
  });
  await g.close();
}

/* =================== uma pasta vinculada no computador =================== */
async function pasta() {
  const g = await t.open('pasta', PC);
  await g.js(kit);
  await g.js(async () => {
    const top = await (await navigator.storage.getDirectory()).getDirectoryHandle('Minhas músicas', { create: true });
    const dirOf = async (path) => {
      let d = top;
      for (const x of path.split('/').slice(0, -1)) d = await d.getDirectoryHandle(x, { create: true });
      return d;
    };
    window.disk = {
      top,
      put: async (list) => {
        for (const { path, file } of list) {
          const w = await (await (await dirOf(path)).getFileHandle(path.split('/').pop(), { create: true })).createWritable();
          await w.write(await file.arrayBuffer());
          await w.close();
        }
      },
      del: async (path) => (await dirOf(path)).removeEntry(path.split('/').pop()),
      list: async (d = top, at = '') => {
        const out = [];
        for await (const [n, h] of d.entries()) h.kind === 'file' ? out.push(at + n) : out.push(...(await disk.list(h, at + n + '/')));
        return out.sort();
      },
    };
    window.read = () => V.lib.scanRoot([...V.lib.roots.values()][0], async () => (window.asked = true));
  });

  await g.step('o álbum em duas subpastas aparece uma vez, e nada é apagado da pasta', async () => {
    await g.js(async (T) => {
      await disk.put([...disc('Vento Norte/Dia Claro', T, { secs: 30 }), ...disc('Baixadas/Dia Claro', T, { secs: 30, name: (x) => x + '.wav' })]);
      const root = { id: 'pteste', name: 'Minhas músicas', handle: disk.top, added: Date.now() };
      V.lib.roots.set(root.id, root);
      await V.store.put('roots', root);
      await read();
    }, T);
    eq([await g.js(() => seen('Dia Claro')), await g.js(() => files('Dia Claro'))], [[T], 6], 'Dia Claro');
    eq(await g.js(async () => [(await V.repetidas.clean()).n, (await disk.list()).length, V.lib.spare.size]), [0, 6, 3], 'a limpeza não mexe na pasta');
  });

  await g.step('a janela diz de que pasta é cada uma, e não oferece apagar', async () => {
    await g.js(() => void V.ui.repeated());
    await g.p.waitForSelector(dlg);
    eq([/Na pasta “Minhas músicas”/.test(await g.p.textContent(dlg)), await g.p.locator(`${dlg} .danger`).count()], [true, 0], 'janela');
    await g.p.keyboard.press('Escape');
  });

  await g.step('um arquivo que muda de nome continua sendo a mesma música', async () => {
    await g.js(async () => {
      const x = [...V.lib.tracks.values()].find((y) => y.title === 'Aurora');
      V.lib.toggleLike(x.id), V.lib.countPlay(x.id, null), V.lib.createPlaylist('Manhãs', [x.id]);
      for (const p of (await disk.list()).filter((y) => /Aurora/.test(y))) await disk.del(p);
      await disk.put(disc('Vento Norte/Dia Claro', ['Aurora'], { secs: 30, name: () => '1. Aurora (nova).wav' }));
      await read();
    });
    const r = await g.js(() => {
      const x = [...V.lib.tracks.values()].find((y) => y.title === 'Aurora');
      return [seen('Dia Claro'), x.path.split('/').pop(), !!x.liked, x.plays, V.lib.playlistTracks([...V.lib.playlists.values()].find((p) => p.name === 'Manhãs')).length, !!window.asked];
    });
    eq(r, [[T], '1. Aurora (nova).wav', true, 1, 1, false], 'depois de renomear');
  });

  await g.step('quando o arquivo que aparece não abre, toca o outro', async () => {
    const at = await g.js(() => {
      const x = [...V.lib.tracks.values()].find((y) => y.title === 'Poente');
      return x.path.replace(/^Minhas músicas\//, '');
    });
    await g.js((p) => disk.del(p), at);
    await g.album('Dia Claro', 2);
    await g.playing('Poente');
    ok(await g.js(() => ![...document.querySelectorAll('#toasts .toast')].some((x) => /não/.test(x.textContent))), 'sem aviso de erro');
    await g.js(() => V.player.toggle());
    await g.js(() => read());
    eq([await g.js(() => seen('Dia Claro')), await g.js(() => files('Dia Claro'))], [[T], 4], 'depois de ler a pasta de novo');
  });

  await g.step('o endereço de um álbum que se juntou a outro abre o que ficou', async () => {
    const [was, now] = await g.js(async () => {
      await disk.put(disc('A/Costa', ['Onda', 'Maré'], { album: 'Costa' }));
      await read();
      const a = [...V.lib.albums.values()].find((x) => x.title === 'Costa').id;
      await disk.put(disc('B/Costa', ['Onda', 'Maré', 'Areia'], { album: 'Costa' }));
      await read();
      return [a, [...V.lib.albums.values()].find((x) => x.title === 'Costa').id];
    });
    ok(was !== now, 'o álbum devia ter passado para a pasta com mais músicas');
    await g.js((id) => V.ui.go({ v: 'album', id }), was);
    await g.until(() => document.querySelectorAll('#view .tr').length === 3, null, 'a página do álbum com as três');
    await g.p.locator('#view [data-act="play"]').first().click();
    await g.playing('Onda');
    await g.until(() => /Pausar/.test(document.querySelector('#view [data-act="play"]').getAttribute('aria-label')), null, 'o botão do álbum virar pausa');
  });
  await g.close();
}

/* =================== no celular =================== */
async function celular() {
  const g = await t.open('celular', PHONE);
  await g.js(kit);

  await g.step('o álbum em dobro que já estava no aparelho passa a mostrar uma de cada', async () => {
    // Como a 1.9.12 deixava: os dois arquivos de cada música no banco, lado a lado.
    await old(g, (T) => [...disc('Vento Norte/Dia Claro', T), ...disc('Vento Norte/Dia Claro', T, { name: (x, i) => `0${i + 1} - ${x} (1).wav` })], T);
    await g.p.waitForTimeout(200);
    await g.p.reload();
    await g.p.waitForSelector('html.ready');
    await g.js(kit);
    await g.js(() => V.ui.go({ v: 'album', id: [...V.lib.albums.values()].find((a) => a.title === 'Dia Claro').id }));
    await g.until(() => document.querySelectorAll('#view .tr').length === 3, null, 'três linhas no álbum');
    await g.shot('album no celular');
    await g.toast('3 cópias idênticas foram apagadas');
    eq(await g.js(async () => [(await V.store.all('media')).filter((m) => m.blob).length, V.lib.copies().size]), [3, 0], 'só uma de cada no aparelho');
  });

  await g.step('a janela cabe na tela, e o Voltar fecha', async () => {
    await add(g, () => disc('Lia Mar/Costa', ['Um título bem comprido, que passa de uma linha na tela do celular'], { album: 'Costa', artist: 'Lia Mar' }));
    await add(g, () => disc('Lia Mar/Costa', ['Um título bem comprido, que passa de uma linha na tela do celular'], { album: 'Costa', artist: 'Lia Mar', rate: 16000, name: () => 'x.wav' }));
    await g.js(() => void V.ui.repeated());
    await g.p.waitForSelector(dlg);
    await g.p.waitForTimeout(350);
    const m = await g.js((q) => {
      const box = document.querySelector(q);
      const r = box.getBoundingClientRect();
      const b = box.querySelector('[data-apart]').getBoundingClientRect();
      return { wide: box.scrollWidth <= box.clientWidth, inside: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, h: b.height, apart: b.right <= r.right };
    }, dlg);
    ok(m.wide && m.inside && m.apart && m.h >= 36, JSON.stringify(m));
    await g.shot('janela no celular');
    await g.back();
    await g.p.waitForSelector(dlg, { state: 'detached' });
  });
  await g.close();
}

const groups = { computador, pasta, celular };
const want = process.argv.slice(2).filter((x) => groups[x]);
for (const k of want.length ? want : Object.keys(groups)) await groups[k]();
await t.done();
