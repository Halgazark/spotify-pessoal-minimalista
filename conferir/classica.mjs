// A Clássica e Ajustes, na versão atual e na 2.5.1.   node classica.mjs <pasta> <nome> <saida>
import fs from 'node:fs';
import { open, PHONE, PC } from './comum.mjs';
const [root, name, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
for (const [label, opts] of [['cel390', PHONE(390, 844)], ['cel360', PHONE(360, 780)], ['pc1440', PC(1440, 860)]]) for (const tema of ['dark', 'light']) {
  if (tema === 'light' && label === 'cel360') continue;
  try {
    const { p, end } = await open(root, opts, { tema });
    const k = `${name}-c-${label}-${tema === 'dark' ? 'escuro' : 'claro'}`;
    const shot = (n, o = {}) => p.screenshot({ path: `${out}/${k}-${n}.jpg`, type: 'jpeg', quality: 86, ...o });
    await p.evaluate(async () => { V.fluxo.show(false); await V.ui.playCtx('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Domingo sem Fim').id, { index: 3 }); });
    await p.waitForTimeout(1500);
    await p.evaluate(() => { V.player.pause(); V.ui.go('inicio'); }); await p.waitForTimeout(900); await shot('inicio');
    await p.evaluate(() => V.ui.go('ajustes')); await p.waitForTimeout(1100); await shot('ajustes');
    const h = await p.evaluate(() => { const m = document.querySelector('#main'); return [m.scrollHeight, m.clientHeight, document.querySelectorAll('.set-index summary').length]; }); console.log('AJUSTES', k, JSON.stringify(h));
    const sum = p.locator('#ui-set summary'); if (await sum.count()) { await sum.click(); await p.waitForTimeout(400); await shot('ajustes-aberto'); await p.locator('#sync-set summary').click(); await p.waitForTimeout(400); await shot('ajustes-aberto2'); }
    else { await p.evaluate(() => document.querySelector('#ui-set').scrollIntoView()); await p.waitForTimeout(300); await shot('ajustes-aberto'); }
    await p.evaluate(() => V.ui.go('album', { id: [...V.lib.albums.values()].find((a) => a.title === 'Domingo sem Fim').id })).catch(() => {}); await p.waitForTimeout(900); await shot('album');
    const bar = await p.evaluate(() => { const r = (s) => { const e = document.querySelector(s); if (!e || !e.offsetParent) return null; const b = e.getBoundingClientRect(); return [b.x, b.y, b.width, b.height].map(Math.round); }; return { bar: r('#bar'), arte: r('.bar-art'), nome: r('#bar-title'), meta: r('.bar-meta'), curtir: r('#bar-like'), mais: r('#bar-add'), cd: r('.cd-mobile') }; }); console.log('BARRA', k, JSON.stringify(bar));
    if (label === 'cel390' && tema === 'dark') {
      // O dedo no mini player, passo a passo.
      const cdp = await p.context().newCDPSession(p); const y = bar.bar[1] + bar.bar[3] / 2;
      const t = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
      const clip = { x: 0, y: bar.bar[1] - 4, width: 390, height: bar.bar[3] + 8 }; let i = 0; const s = () => shot('mini' + String(i++).padStart(2, '0'), { clip });
      await s(); await t('touchStart', 220); for (const x of [200, 180, 150, 120, 95]) { await t('touchMove', x); await p.waitForTimeout(40); await s(); } await t('touchEnd'); await p.waitForTimeout(30); await s(); await p.waitForTimeout(40); await s(); await p.waitForTimeout(60); await s(); await p.waitForTimeout(500); await s();
      console.log('TOCANDO', name, await p.evaluate(() => document.querySelector('#bar-title').textContent));
      // Fim da fila: última música, arrastar para avançar.
      await p.evaluate(async () => { const a = [...V.lib.albums.values()].find((a) => a.title === 'Quase Verão'); await V.ui.playCtx('album:' + a.id, { index: 5 }); }); await p.waitForTimeout(900);
      await t('touchStart', 220); for (const x of [200, 160, 110, 80]) { await t('touchMove', x); await p.waitForTimeout(30); } await s(); await t('touchEnd'); await p.waitForTimeout(700); await s();
      console.log('FIM DA FILA', name, await p.evaluate(() => document.querySelector('#bar-title').textContent + ' tocando=' + V.player.isOn() + ' toast=' + [...document.querySelectorAll('.toast')].map((x) => x.textContent).join('|')));
    }
    await end();
  } catch (e) { console.log('FALHA', name, label, tema, e.message.split('\n')[0]); }
}
process.exit(0);
