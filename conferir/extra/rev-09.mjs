// O item 09 da revisão de fora: mudar a ordem da playlist que toca não muda "A seguir".
import { start, PC, PHONE } from './navegador.mjs';
const t = await start({ expected: /./ });
for (const [label, opts] of [['computador', PC], ['celular', PHONE]]) {
  const g = await t.open(label, opts);
  console.log(label, await g.js(async () => {
    const ids = [...V.lib.tracks.keys()].slice(0, 4);
    const pl = V.lib.createPlaylist('Quatro', ids);
    V.player.setShuffle(false);
    V.ui.playCtx('playlist:' + pl.id);
    await V.u.sleep(300);
    V.lib.movePlaylistItem(pl.id, 3, 1);
    await V.u.sleep(300);
    const n = (x) => 'ABCD'[ids.indexOf(x)];
    return JSON.stringify({ playlist: V.lib.playlists.get(pl.id).ids.map(n).join(''), aSeguir: V.player.upcoming(Infinity).next.map(n).join('') });
  }));
  await g.close();
}
process.exit(0);
