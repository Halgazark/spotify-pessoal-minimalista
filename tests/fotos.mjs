// Fotografa as telas principais, com as músicas de exemplo, para quem mudou o visual ver o resultado.
//
//   node tests/fotos.mjs /tmp/fotos                      um computador (1360×820) e um celular, no tema escuro
//   node tests/fotos.mjs /tmp/fotos claro                no tema claro
//   node tests/fotos.mjs /tmp/fotos 1000x650 780x360t    outras janelas; com um t no fim, tela de toque
//   node tests/fotos.mjs /tmp/fotos so:agora,cd          só as telas cujo nome começa assim
//
// Não é um teste: as fotos são para olhar. Mesmo assim, acusa uma tela que não abriu e qualquer erro no console.

import path from 'node:path';

const [dir, ...more] = process.argv.slice(2);
if (!dir) {
  console.error('Diga a pasta das fotos: node tests/fotos.mjs /tmp/fotos');
  process.exit(2);
}
process.env.CAPTURAS = path.resolve(dir); // antes de carregar navegador.mjs, que lê a pasta ao começar
const { start, PC, PHONE } = await import('./navegador.mjs');

const theme = { colorScheme: more.includes('claro') ? 'light' : 'dark' };
const only = (more.find((x) => x.startsWith('so:')) || 'so:').slice(3).split(',').filter(Boolean);
const sizes = more.map((x) => /^(\d+)x(\d+)(t?)$/.exec(x)).filter(Boolean);

const LYRICS = 0; // "Manhã de Domingo", o exemplo com letra que acompanha
const NONE = 2; // "Bicicleta", sem letra
const SCREENS = [
  ['inicio', LYRICS, () => V.ui.go('inicio')],
  ['busca', LYRICS, () => (V.ui.go('busca'), V.ui.setQuery('noite'))],
  ['biblioteca', LYRICS, () => V.ui.go('biblioteca')],
  ['albuns', LYRICS, () => V.ui.go('albuns')],
  ['album', LYRICS, () => V.ui.go({ v: 'album', id: V.lib.albumOf.get(V.player.current) })],
  ['artista', LYRICS, () => V.ui.go({ v: 'artista', id: V.ui.artistId('Ana Lume') })],
  ['musicas', LYRICS, () => V.ui.go('musicas')],
  ['playlist', LYRICS, () => V.ui.go({ v: 'playlist', id: [...V.lib.playlists.keys()][0] })],
  ['montar playlist', LYRICS, () => void V.montar.open()],
  ['retrospectiva', LYRICS, () => V.ui.go('retrospectiva')],
  ['equalizador', LYRICS, () => V.ui.go({ v: 'equalizador', tab: 'curvas' })],
  ['ajustes', LYRICS, () => V.ui.go('ajustes')],
  ['agora capa', LYRICS, () => V.ui.openNp('cover')],
  ['agora letra', LYRICS, () => V.ui.openNp('lyrics')],
  ['agora a seguir', LYRICS, () => V.ui.openNp('queue')],
  ['agora detalhes', LYRICS, () => V.ui.openNp('info')],
  ['agora menu', LYRICS, () => (V.ui.openNp('cover'), document.querySelector('#np [data-act="np-menu"]').click())],
  ['cd coleção', LYRICS, () => (V.fluxo.show(true, { instant: true }), V.fluxo.visual('encarte'))],
  ['cd encarte', LYRICS, () => (V.fluxo.show(true, { instant: true }), V.fluxo.encarte.pick('album:' + V.lib.albumOf.get(V.player.current)))],
  ['cd encarte, letra', LYRICS, () => (V.fluxo.show(true, { instant: true }), V.fluxo.encarte.pick('album:' + V.lib.albumOf.get(V.player.current)), document.querySelector('#cd-pages [data-book="lyrics"]').click())],
  ['cd procurar', LYRICS, () => (V.fluxo.show(true, { instant: true }), V.fluxo.encarte.find())],
  ['cd tocando', LYRICS, () => (V.fluxo.show(true, { instant: true }), V.fluxo.visual('tocando'))],
  ['cd letra inteira', LYRICS, () => (V.fluxo.show(true, { instant: true }), V.fluxo.visual('tocando'), V.fluxo.setWhole(true))],
  ['cd a seguir', LYRICS, () => (V.fluxo.show(true, { instant: true }), V.fluxo.visual('tocando'), V.fluxo.ahead())],
  ['agora capa, sem letra', NONE, () => V.ui.openNp('cover')],
  ['cd tocando, sem letra', NONE, () => (V.fluxo.show(true, { instant: true }), V.fluxo.visual('tocando'))],
].filter(([name]) => !only.length || only.some((x) => name.startsWith(x)));

const t = await start();
const windows = sizes.length
  ? sizes.map(([name, w, h, touch]) => [name, { viewport: { width: +w, height: +h }, ...(touch ? { hasTouch: true, isMobile: true } : {}) }])
  : [['computador', PC], ['celular', { ...t.devices[PHONE], deviceScaleFactor: 2 }]];

await Promise.all(
  windows.map(async ([label, opts]) => {
    const g = await t.open(label, { ...opts, ...theme });
    await g.js(() => (V.lib.createPlaylist('Correr de manhã', [...V.lib.tracks.keys()].slice(0, 9)), V.player.setVolume(0)));
    let song = -1;
    for (const [i, [name, which, show]] of SCREENS.entries()) {
      await g.step(name, async () => {
        await g.js(() => (V.ui.closeDialogs(), V.ui.closeMenu(), V.ui.closeNp(), V.fluxo.setWhole(false), V.fluxo.rio.rise(false), V.fluxo.show(false, { instant: true })));
        if (which !== song) {
          await g.album('Janela Aberta', which);
          await g.playing(which === LYRICS ? 'Manhã de Domingo' : 'Bicicleta');
          await g.js(() => (V.player.pause(), V.player.seek(12)));
          song = which;
        }
        await g.js(show);
        await g.p.waitForTimeout(900); // as transições acabam
        await g.shot(`${label} ${String(i + 1).padStart(2, '0')} ${name}`);
      });
    }
    await g.close();
  })
);
console.log(`\nFotos em ${process.env.CAPTURAS}`);
await t.done();
