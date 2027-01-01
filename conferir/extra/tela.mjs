// O que a tela mostra de verdade, em tempo real: algum pedaço some num quadro e volta no seguinte? (Nos filmes quadro a quadro, o
// gravador perde um pedaço da barra e dos botões, nas duas versões.)
import { start, PHONE } from './navegador.mjs';
const t = await start();
const g = await t.open('celular', { ...t.devices[PHONE], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const lab = await t.open('conta', { viewport: { width: 400, height: 400 } });
const { p, js } = g;
const cdp = await p.context().newCDPSession(p);
let frames = [];
cdp.on('Page.screencastFrame', (f) => { frames.push(f.data); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
await js(() => { V.ui.settings.visual = 'encarte'; V.fluxo.show(true); });
await p.waitForTimeout(1200);
const CDS = await js(() => [...V.lib.albums.values()].filter((a) => !a.loose).map((a) => a.id).slice(0, 5));
const rec = async (nome, act, ms) => {
  frames = [];
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
  await p.waitForTimeout(150);
  await act();
  await p.waitForTimeout(ms);
  await cdp.send('Page.stopScreencast');
  const r = await lab.js(async (list) => {
    const W = 96, H = 208, c = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true }), all = [];
    for (const d of list) { const b = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + d)).blob()); c.drawImage(b, 0, 0, W, H); const x = c.getImageData(0, 0, W, H).data, m = new Float32Array(12 * 26); for (let y = 0; y < H; y++) for (let k = 0; k < W; k++) { const i = (y * W + k) * 4; m[(y >> 3) * 12 + (k >> 3)] += (x[i] + x[i + 1] + x[i + 2]) / 192; } all.push(m); }
    const hits = [];
    for (let f = 1; f < all.length - 1; f++) { const bad = []; for (let j = 0; j < 312; j++) if (Math.abs(all[f][j] - all[f - 1][j]) > 5 && Math.abs(all[f][j] - all[f + 1][j]) > 5 && Math.abs(all[f + 1][j] - all[f - 1][j]) < 1.5) bad.push(j); if (bad.length >= 3) hits.push(`q${f}:${bad.length}@${Math.min(...bad.map((j) => j % 12)) * 8},${Math.floor(bad[0] / 12) * 8}-${Math.max(...bad.map((j) => j % 12)) * 8 + 8},${Math.floor(bad.at(-1) / 12) * 8 + 8}`); }
    return { quadros: all.length, hits };
  }, frames);
  console.log('TELA ' + nome + ' ' + r.quadros + ' quadros: ' + (r.hits.join(' ') || 'nada some'));
};
for (const k of [1, 2, 3]) {
  await js((id) => { V.fluxo.visual('encarte'); V.fluxo.encarte.pick('album:' + id, false); }, CDS[k]);
  await p.waitForTimeout(700);
  await rec('ouvir ' + k, () => p.locator('.cd-actions [data-book=load]').tap(), 2200);
  await p.waitForTimeout(1500);
}
await js((ids) => V.player.playContext([...ids, ...ids].map((id) => V.lib.albums.get(id).tracks[0]), 0, { type: 'search', id: 'x', name: 'Mistura' }), CDS);
await p.waitForTimeout(1500);
for (const k of [1, 2]) await rec('três próximas ' + k, async () => { for (let i = 0; i < 3; i++) { await js(() => V.player.next()); await p.waitForTimeout(140); } }, 1800);
await rec('a seguir', () => js(() => V.fluxo.ahead()), 900);
await rec('de volta', () => js(() => V.fluxo.rio.back()), 900);
await g.close(); await lab.close(); await t.done();
