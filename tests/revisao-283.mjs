// O que a revisão da 2.8.2 achou na tela (2.8.3): a fila que a pessoa montou antes de tocar qualquer coisa, o Ouvir de um CD
// que este navegador não toca, e as músicas escolhidas uma a uma (seleção, "Abrir com"), que tocam na ordem escolhida também
// no Modo CD. A parte da sincronização está em tests/sync.test.mjs.
//
//   node tests/revisao-283.mjs              uns 20 segundos
import { start, ok, PC, PHONE } from './navegador.mjs';
const t = await start();

// Duas pastas com três músicas curtas cada, no lugar das de exemplo.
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
const LIB = ['Zeca/Alfa (2001)/01 Um.wav', 'Zeca/Alfa (2001)/02 Dois.wav', 'Zeca/Alfa (2001)/03 Três.wav', 'Ana/Beta (1999)/01 Quatro.wav', 'Ana/Beta (1999)/02 Cinco.wav', 'Ana/Beta (1999)/03 Seis.wav'];
const screen = async (label, opts) => {
  const g = await t.open(label, opts);
  await g.js(load, LIB);
  ok((await g.js(() => V.lib.tracks.size)) === 6, 'deviam ser 6 músicas');
  return g;
};
const press = (g, sel) => (g.touches ? g.p.locator(sel).first().tap() : g.p.locator(sel).first().click());

{
  const g = await screen('nada tocou ainda', PC);
  await g.step('Tocar começa pela fila que a pessoa montou, e a biblioteca não entra na frente', async () => {
    await g.js(() => { V.fluxo.show(false, { instant: true }); V.player.addToQueue([id('Cinco'), id('Dois')]); });
    await press(g, '#b-play');
    await g.playing('Cinco');
    ok((await g.js(() => vem())) === 'Cinco Dois', 'a fila devia seguir com Dois: ' + (await g.js(() => vem())));
  });
  await g.close();
}

for (const [label, opts] of [['computador', PC], ['celular', PHONE]]) {
  const g = await screen(label, opts);
  await g.step('Ouvir num CD que este navegador não toca: diz por quê, e o que tocava continua na tela e no som', async () => {
    await g.js(async () => {
      for (const x of V.lib.tracks.values()) if (x.album === 'Alfa') x.codec = 'ALAC';
      V.lib.changed();
      V.ui.settings.visual = 'encarte';
      V.fluxo.show(true, { instant: true });
      V.ui.playCtx(cd('Beta'));
    });
    await g.playing('Quatro');
    await g.js(async () => { V.fluxo.visual('encarte'); V.fluxo.encarte.pick(cd('Alfa'), false); await V.u.sleep(900); });
    await press(g, '.cd-actions [data-book=load]');
    await g.until(() => [...document.querySelectorAll('#toasts .toast')].some((x) => /ALAC/.test(x.textContent)), null, 'o aviso com o motivo');
    for (let i = 0; i < 8; i++) {
      const r = await g.js(() => ({ visual: V.fluxo.state().visual, scene: !!document.querySelector('.cd-scene'), song: nome(V.player.current), on: V.player.isOn() }));
      ok(r.visual === 'encarte' && !r.scene, `nada devia sair do lugar: ${JSON.stringify(r)}`);
      ok(['Quatro', 'Cinco'].includes(r.song) && r.on, `Beta devia continuar tocando: ${JSON.stringify(r)}`);
      await g.p.waitForTimeout(200);
    }
  });
  await g.step('e o CD do lado, que toca, continua entrando no aparelho', async () => {
    await g.js(async () => { V.player.pause(); for (const x of V.lib.tracks.values()) x.codec = 'WAV'; V.lib.changed(); await V.u.sleep(300); });
    await press(g, '.cd-actions [data-book=load]');
    await g.until(() => V.fluxo.state().visual === 'tocando' && nome(V.player.current) === 'Um' && V.player.isPlaying(), null, 'Alfa devia tocar, do começo', 20000);
  });
  await g.close();
}

{
  const g = await screen('escolhidas uma a uma', PC);
  await g.step('"Abrir com" no Modo CD toca todas, na ordem em que vieram', async () => {
    const r = await g.js(async () => {
      V.fluxo.show(true, { instant: true });
      const real = V.tags.parse; // com etiqueta, como os arquivos de verdade: do mesmo CD, a 2 antes da 1
      const tag = { 'x1.wav': ['Gama', 2, 'Primeira'], 'x2.wav': ['Delta', 1, 'Segunda'], 'x3.wav': ['Gama', 1, 'Terceira'] };
      V.tags.parse = async (f) => { const m = await real(f); const x = tag[f.name]; return x ? { ...m, album: x[0], track: x[1], title: x[2], artists: ['Ana'] } : m; };
      await V.pwa.launch({ files: Object.keys(tag).map((n, i) => ({ kind: 'file', getFile: async () => arquivo(n, 60 + i) })) });
      V.tags.parse = real;
      return vem();
    });
    ok(r === 'Primeira Segunda Terceira', 'devia tocar na ordem aberta: ' + r);
  });
  await g.step('Tocar umas escolhidas em Músicas, por cima do Modo CD, segue a ordem da tela', async () => {
    await g.js(async () => {
      V.ui.settings.sorts.musicas = 'title';
      V.fluxo.show(true, { instant: true });
      V.ui.go({ v: 'musicas' }, { page: true });
      await V.u.sleep(700);
    });
    for (const n of ['Cinco', 'Dois', 'Quatro']) await g.p.locator(`#view .tr[data-id="${await g.js((n) => id(n), n)}"]`).first().click({ modifiers: ['Control'], position: { x: 8, y: 8 } });
    await g.p.locator('#selbar [data-act="sel-menu"]').click();
    await g.menu('Tocar');
    await g.playing('Cinco');
    const r = await g.js(() => vem());
    ok(r === 'Cinco Dois Quatro', 'devia tocar na ordem da tela: ' + r);
  });
  await g.close();
}

{
  const g = await screen('exemplos', PC);
  await g.step('as músicas de exemplo voltam sem tirar da tela quem já foi para outra', async () => {
    await g.js(async () => {
      V.fluxo.show(false, { instant: true });
      const real = V.demo.install;
      V.demo.install = async () => { await V.u.sleep(500); return real(); };
      const b = document.body.appendChild(document.createElement('button'));
      b.dataset.act = 'restore-demo'; b.id = 'volta'; b.textContent = 'Ver';
      V.ui.go('inicio');
    });
    await g.js(() => (document.querySelector('#volta').click(), V.ui.go('playlists')));
    await g.toast('Músicas de exemplo de volta');
    ok((await g.js(() => V.ui.route.v)) === 'playlists', 'devia continuar em Playlists');
  });
  await g.close();
}
await t.done();
