//   node fotos.mjs <pasta da versão> <nome> <saida>
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { open, PHONE, PC, pw, HERE } from './comum.mjs';
const [root, name, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const alb = (p, t) => p.evaluate((t) => 'album:' + [...V.lib.albums.values()].find((a) => a.title === t).id, t);
async function toca(p, t, i, s) {
  const id = await alb(p, t);
  await p.evaluate(async ([id, i]) => { V.ui.settings.visual = 'tocando'; V.fluxo.show(true, { instant: true }); await V.ui.playCtx(id, { index: i }); }, [id, i]);
  await p.waitForFunction(() => V.player.isPlaying(), null, { timeout: 20000 });
  await p.evaluate((s) => V.player.seek(s), s);
  await p.waitForTimeout(1900);
}
const shot = (p, n) => p.screenshot({ path: `${out}/${name}-${n}.jpg`, type: 'jpeg', quality: 88 });
const box = (p) => p.evaluate(() => {
  const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map((x) => Math.round(x)); };
  const m = document.querySelector('#cd-matrix');
  return { tela: [innerWidth, innerHeight], disco: r('#fx-deck > .fx-cd'), visor: r('#fx-visor'), tampa: r('.cd-glass'), titulo: r('#fx-title'), sub: r('#fx-sub'), verso: r('#fx-lyr'), barra: r('#fx-seek'), tocar: r('#fx-play'), fileira: m && [m.scrollWidth, m.clientWidth, m.children.length, getComputedStyle(m.firstElementChild || m).fontSize] };
});
const sizes = [['cel360', PHONE(360, 780)], ['cel390', PHONE(390, 844)], ['cel412', PHONE(412, 915)], ['deitado', PHONE(844, 390)], ['tablet', PHONE(800, 1280)], ['pc1440', PC(1440, 860)], ['pc1280', PC(1280, 720)]];
for (const [label, opts] of sizes) for (const tema of ['dark', 'light']) {
  if (tema === 'light' && !['cel390', 'pc1440'].includes(label)) continue;
  try {
    const { p, end } = await open(root, opts, { tema });
    const k = `${label}-${tema === 'dark' ? 'escuro' : 'claro'}`;
    await toca(p, 'Pequenas Órbitas', 2, 87);
    console.log('MEDIDA', name, k, JSON.stringify(await box(p)));
    await shot(p, `${k}-1tocando`);
    if (['cel390', 'pc1440'].includes(label)) {
      await p.evaluate(() => V.player.pause()); await p.waitForTimeout(1500);
      await shot(p, `${k}-2pausa`);
      await toca(p, 'Domingo sem Fim', 14, 65);
      await shot(p, `${k}-3cd24`);
      await toca(p, 'Doze Janelas', 9, 40); await shot(p, `${k}-3cd14`); await toca(p, 'Quase Verão', 1, 30); await p.evaluate(() => V.player.pause()); await p.waitForTimeout(1500); await shot(p, `${k}-4verde`);
      await toca(p, 'Quase Verão', 5, 262); await p.waitForFunction(() => V.player.over, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1600); await shot(p, `${k}-5fim`);
      await p.evaluate(() => { V.ui.settings.visual = 'encarte'; }); await p.locator('#fx-books').click(); await p.waitForTimeout(1500); await shot(p, `${k}-6colecao`);
    }
    await end();
  } catch (e) { console.log('FALHA', name, label, tema, e.message.split('\n')[0]); }
}
if (name === 'v26') {
  const srv = http.createServer((q, r) => { const f = path.join(HERE, 'previa', decodeURIComponent(q.url.split('?')[0].slice(1)) || 'index.html'); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp' }[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(0);
  await new Promise((ok) => srv.once('listening', ok));
  const b = await pw.chromium.launch(); const c = await b.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 2, colorScheme: 'dark' });
  const p = await c.newPage(); p.on('pageerror', (e) => console.log('ERRO previa', e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/index.html`); await p.waitForTimeout(800);
  const s = (n) => p.screenshot({ path: `${out}/previa-${n}.jpg`, type: 'jpeg', quality: 90 });
  await p.evaluate(() => palco.tocando(2, 87, true)); await p.waitForTimeout(1500); await s('1tocando');
  await p.evaluate(() => { palco.zera(0); palco.tocando(2, 87, false); }); await p.waitForTimeout(300); await s('2pausa');
  await p.evaluate(() => { palco.zera(4); palco.tocando(1, 30, false); }); await p.waitForTimeout(300); await s('4verde');
  await p.evaluate(() => { palco.zera(0); void palco.ouvir(); });
  for (const [ms, n] of [[1150, 'a'], [100, 'b'], [100, 'c'], [500, 'd'], [600, 'e']]) { await p.waitForTimeout(ms); await s('6ouvir-' + n); }
  await b.close(); srv.close();
}
process.exit(0);
