// As mudanças da 2.8.5 na tela: na Clássica, um álbum começa pela primeira música também com o aleatório ligado, e a segunda
// pasta adicionada espera a primeira. A regra da fila das importações está em tests/library.test.mjs, e a troca de versão com a
// internet lenta, em tests/atualizacao.mjs.
//
//   node tests/revisao-285.mjs              uns 20 segundos
import { start, ok, PC, PHONE } from './navegador.mjs';
const t = await start();

// Músicas curtas no lugar das de exemplo.
const load = async (list) => {
  const wav = (hz) => {
    const [rate, len] = [8000, 32000];
    const d = new DataView(new ArrayBuffer(44 + len * 2));
    const w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); d.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, len * 2, true);
    for (let i = 0; i < len; i++) d.setInt16(44 + i * 2, Math.sin((i / rate) * hz * 6.2832) * 6000, true);
    return d.buffer;
  };
  window.arquivo = (name, i) => new File([wav(200 + i * 7)], name, { type: 'audio/wav', lastModified: 1700000000000 + i });
  await V.lib.importEntries(list.map((path, i) => ({ path, file: arquivo(path.split('/').pop(), i) })));
  window.id = (n) => [...V.lib.tracks.values()].find((x) => x.title === n).id;
  window.nome = (x) => V.lib.tracks.get(x)?.title;
  window.cd = (n) => 'album:' + [...V.lib.albums.values()].find((a) => a.title === n).id;
  // O que toca agora e o que vem depois, pelo nome.
  window.vem = () => { const { queue, next } = V.player.upcoming(Infinity); return [V.player.current, ...queue, ...next].map(nome).join(' '); };
};
// Um álbum de 12 e outro de 3: sair sempre a primeira num sorteio de 12, dez vezes seguidas, seria uma chance em 60 bilhões.
const LIB = [...Array.from({ length: 12 }, (_, i) => `Zeca/Alfa (2001)/${String(i + 1).padStart(2, '0')} A${i + 1}.wav`), 'Ana/Beta (1999)/01 B1.wav', 'Ana/Beta (1999)/02 B2.wav', 'Ana/Beta (1999)/03 B3.wav'];
const screen = async (label, opts) => {
  const g = await t.open(label, opts);
  await g.js(load, LIB);
  ok((await g.js(() => V.lib.tracks.size)) === 15, 'deviam ser 15 músicas');
  await g.js(() => { V.fluxo.show(false, { instant: true }); V.player.setShuffle(true); });
  return g;
};
const press = (g, sel) => (g.touches ? g.p.locator(sel).first().tap() : g.p.locator(sel).first().click());
const firsts = (g, how) => g.js(async (how) => {
  const out = [];
  for (let i = 0; i < 10; i++) {
    if (how === 'playlist') V.ui.playCtx('playlist:' + window.lista);
    else V.ui.playCtx(cd('Alfa'), how === 'sorteio' ? { shuffle: true } : {});
    const { next } = V.player.upcoming(Infinity);
    out.push({ first: nome(V.player.current), rest: next.map(nome) });
    await V.u.sleep(40);
  }
  return out;
}, how);

for (const [label, opts] of [['computador', PC], ['celular', PHONE]]) {
  const g = await screen(label, opts);
  await g.step('aleatório ligado: o botão de tocar do álbum começa pela primeira música, e as outras vêm sorteadas', async () => {
    await g.js(() => { V.player.pause(); V.ui.go({ v: 'album', id: cd('Alfa').slice(6) }, { page: true }); });
    await press(g, '#view [data-act="play"]');
    await g.playing('A1');
    const all = await firsts(g, 'tocar');
    ok(all.every((x) => x.first === 'A1'), 'começou por: ' + all.map((x) => x.first));
    ok(all.every((x) => x.rest.length === 11 && new Set(x.rest).size === 11), 'as outras 11 deviam vir, uma vez cada');
    ok(new Set(all.map((x) => x.rest.join())).size > 5, 'as outras deviam vir sorteadas');
  });
  await g.step('"Tocar no aleatório" sorteia também a primeira, e uma playlist continua como era', async () => {
    await g.js(() => (window.lista = V.lib.createPlaylist('Mistura', [...V.lib.tracks.keys()]).id));
    for (const how of ['sorteio', 'playlist']) {
      const all = await firsts(g, how);
      ok(new Set(all.map((x) => x.first)).size > 2, `${how}: começou sempre por ${all.map((x) => x.first)}`);
    }
  });
  await g.step('tocar uma música do meio do álbum começa por ela', async () => {
    const r = await g.js(async () => { V.ui.playCtx(cd('Alfa'), { index: 6 }); await V.u.sleep(100); return [nome(V.player.current), V.player.upcoming(Infinity).next.length]; });
    ok(r.join() === 'A7,11', r.join());
  });
  await g.step('o álbum tocou inteiro: Tocar de novo recomeça pela primeira; com "Repetir tudo", a volta é outro sorteio', async () => {
    const end = (repeat) => g.js(async (repeat) => {
      const seen = [];
      while (V.player.repeat !== repeat) V.player.cycleRepeat();
      // A volta sorteia uma das duas que não acabaram de tocar: 24 vezes a B1 seriam uma chance em 16 milhões (em 8, uma em 256).
      for (let i = 0; i < (repeat === 'all' ? 24 : 8); i++) {
        V.ui.playCtx(cd('Beta'));
        await V.u.sleep(60);
        for (let k = 0; k < 3; k++) await V.player.next(false);
        await V.u.sleep(60);
        seen.push(nome(V.player.current));
      }
      return seen;
    }, repeat);
    const off = await end('off');
    ok(off.every((x) => x === 'B1'), 'sem repetir: ' + off);
    const all = await end('all');
    ok(new Set(all).size > 1, 'repetindo tudo: ' + all);
  });
  await g.close();
}

{
  const g = await screen('duas pastas', PC);
  const box = () => g.js(() => (document.querySelector('#task').hidden ? '' : document.querySelector('#task').textContent.replace(/\s+/g, ' ')));
  await g.js(() => {
    window.portao = () => { let abre; const p = new Promise((r) => (abre = r)); return { p, abre }; };
    // Cada arquivo da pasta só é lido depois que o teste abre o portão dela.
    window.pasta = (album, n, base, g) => Array.from({ length: n }, (_, i) => ({ path: `Eva/${album}/${String(i + 1).padStart(2, '0')} ${album}${i + 1}.wav`, handle: { kind: 'file', getFile: async () => (await g.p, arquivo(`${album}${i + 1}.wav`, base + i)) } }));
    window.tem = (album) => [...V.lib.tracks.values()].filter((x) => x.album === album).length;
  });
  await g.step('a segunda pasta espera, a tela diz, e as duas entram inteiras', async () => {
    await g.js(() => { window.g1 = portao(); window.g2 = portao(); window.um = V.ui.importFlow(pasta('Norte', 5, 40, g1)); });
    await g.until(() => V.lib.importing?.total === 5, null, 'a primeira começar');
    await g.js(() => (window.dois = V.ui.importFlow(pasta('Sul', 4, 60, g2)), 0));
    await g.toast('As 4 músicas entram quando a leitura de agora terminar.');
    ok(/0 de 5 · mais 1 na espera/.test(await box()), await box());
    await g.shot('na espera');
    await g.js(async () => (g1.abre(), await um));
    await g.until(() => V.lib.importing?.total === 4 && /de 4/.test(document.querySelector('#task').textContent), null, 'a segunda começar');
    ok((await g.js(() => tem('Norte'))) === 5, 'a primeira devia ter entrado inteira');
    await g.js(async () => (g2.abre(), await dois));
    ok((await g.js(() => [tem('Norte'), tem('Sul')].join())) === '5,4', 'as duas deviam estar na biblioteca');
    ok(!(await box()), 'a caixa devia ter saído: ' + (await box()));
  });
  await g.step('Parar vale para a que está na tela, e a que esperava começa', async () => {
    await g.js(() => { window.g1 = portao(); window.g2 = portao(); window.um = V.ui.importFlow(pasta('Leste', 9, 80, g1)); });
    await g.until(() => V.lib.importing?.total === 9, null, 'a primeira começar');
    await g.js(() => (window.dois = V.ui.importFlow(pasta('Oeste', 2, 100, g2)), 0));
    await g.until(() => V.lib.queued === 1, null, 'a segunda esperar');
    await g.p.click('#task [data-act="cancel-import"]');
    await g.js(async () => (g1.abre(), g2.abre(), await um, await dois));
    ok((await g.js(() => tem('Oeste'))) === 2, 'a segunda devia ter entrado');
    ok((await g.js(() => tem('Leste'))) < 9, 'a primeira devia ter parado');
    ok(!(await box()), 'a caixa devia ter saído');
  });
  await g.step('"Abrir com" no meio de uma pasta toca na hora, e a pasta continua depois', async () => {
    await g.js(() => { window.g1 = portao(); window.um = V.ui.importFlow(pasta('Duna', 6, 120, g1)); });
    await g.until(() => V.lib.importing?.total === 6, null, 'a pasta começar');
    await g.js(() => V.pwa.launch({ files: [{ kind: 'file', getFile: async () => arquivo('Agora.wav', 150) }] }));
    await g.playing('Agora');
    ok(/de 6/.test(await box()) || (await g.js(() => V.lib.importing?.total)) === 6, 'a pasta devia continuar: ' + (await box()));
    await g.js(async () => (g1.abre(), await um));
    ok((await g.js(() => tem('Duna'))) === 6, 'a pasta devia ter entrado inteira');
  });
  await g.close();
}
await t.done();
