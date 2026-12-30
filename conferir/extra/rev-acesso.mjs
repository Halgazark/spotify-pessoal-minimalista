// Acessibilidade: as regras do axe em cada tela, nos dois temas. Só observa.
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { start, PC, PHONE } from './navegador.mjs';
spawnSync('npm', ['install', '--prefix', '/tmp/axe', 'axe-core'], { encoding: 'utf8' });
const axe = fs.readFileSync('/tmp/axe/node_modules/axe-core/axe.min.js', 'utf8');
const t = await start({ expected: /./ });
const visto = new Map();
for (const [nome, base] of [['computador', PC], ['celular', t.devices[PHONE]]]) for (const colorScheme of ['dark', 'light']) {
  const g = await t.open(nome + ' ' + colorScheme, { ...base, colorScheme });
  await g.js(async () => { const ids = [...V.lib.tracks.keys()]; V.lib.createPlaylist('Domingo', ids.slice(0, 4)); V.lib.toggleLike(ids[0]); V.fluxo.show(false, { instant: true }); V.player.playContext(ids, 0, null); await V.u.sleep(1500); V.player.pause(); });
  await g.js(axe);
  const roda = async (tela) => {
    const r = await g.js(async () => { const x = await axe.run(document, { resultTypes: ['violations'], runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }); return x.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, ex: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.any[0]?.message || n.all[0]?.message || n.none[0]?.message || '').slice(0, 160)) })); }).catch((e) => [{ id: 'ERRO', ex: [e.message.slice(0, 200)] }]);
    for (const v of r) for (const ex of v.ex) { const k = v.id + ' | ' + ex; visto.has(k) ? visto.get(k).add(`${nome} ${colorScheme} ${tela}`) : visto.set(k, new Set([`${nome} ${colorScheme} ${tela}`])); }
  };
  for (const v of ['inicio', 'busca', 'albuns', 'artistas', 'musicas', 'curtidas', 'playlists', 'retrospectiva', 'equalizador', 'biblioteca', 'ajustes', ...['sync', 'ui', 'play', 'lyr', 'art'].map((id) => ({ v: 'ajustes', id }))]) { await g.js((v) => V.ui.go(v), v); await g.p.waitForTimeout(500); await roda(typeof v === 'string' ? v : 'ajustes/' + v.id); }
  await g.js(() => V.ui.openNp()); await g.p.waitForTimeout(700); await roda('tocando agora'); await g.js(() => V.ui.closeNp()); await g.p.waitForTimeout(500);
  await g.js(async () => { V.ui.settings.visual = 'encarte'; V.fluxo.show(true, { instant: true }); V.fluxo.visual('encarte'); await V.u.sleep(900); }); await roda('Coleção');
  await g.js(async () => { V.fluxo.visual('tocando'); await V.u.sleep(1200); }); await roda('Tocando');
  await g.close();
}
for (const [k, s] of visto) console.log(k, '←', [...s].slice(0, 4).join(', '), s.size > 4 ? `e mais ${s.size - 4}` : '');
process.exit(0);
