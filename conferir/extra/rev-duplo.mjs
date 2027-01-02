// O que o segundo de dois toques rápidos faz na tela que o primeiro abriu; e a letra inteira com uma música sem letra.
import { start, PC, PHONE } from './navegador.mjs';
const t = await start();
const out = (k, x) => console.log(k.padEnd(52), JSON.stringify(x));
for (const [label, opts] of [['celular', t.devices[PHONE]], ['computador', PC]]) {
  const g = await t.open(label, opts);
  const { p, js } = g;
  const wait = (ms) => p.waitForTimeout(ms);
  const twice = async (x, y, gap = 90) => {
    if (!g.touches) return p.mouse.dblclick(x, y, { delay: 20 });
    for (let i = 0; i < 2; i++) { await g.touch('touchStart', x, y); await g.touch('touchEnd', 0, 0); await wait(gap); }
  };
  const mid = async (sel, fx = .5, fy = .5) => { const r = await p.locator(sel).first().boundingBox(); return [r.x + r.width * fx, r.y + r.height * fy]; };
  await js(() => { window.log = []; addEventListener('click', (e) => log.push([e.detail, e.target.closest('button,a,[data-k]')?.outerHTML.replace(/<svg.*?<\/svg>/g, '').slice(0, 70)]), true);
    window.now = () => ({ toca: V.lib.tracks.get(V.player.current)?.title, t: +V.player.time().toFixed(1), rota: V.ui.route?.v, on: V.player.isOn() }); });
  await g.album('Maré Mansa', 0);
  await g.playing();
  // Clássica: cartões de álbum
  for (const at of [[.5, .5], [.5, .97]]) {
    await js(() => { V.ui.go('albuns'); log.length = 0; });
    await wait(500);
    const n = await js(() => document.querySelectorAll('#view .card').length);
    for (let i = 0; i < Math.min(n, 6); i++) {
      await js(() => { V.ui.go('albuns'); log.length = 0; });
      await wait(300);
      const r = await p.locator('#view .card .c-link').nth(i).boundingBox();
      if (!r || r.y > p.viewportSize().height - 160) continue;
      const was = await js(() => now());
      await twice(r.x + r.width / 2, r.y + r.height / 2);
      await wait(500);
      const is = await js(() => now());
      if (is.toca !== was.toca || is.on !== was.on || is.rota !== 'album') out(label + ' cartão ' + i, [was, is, await js(() => log)]);
    }
  }
  await js(() => { V.ui.go('inicio'); });
  await g.album('Maré Mansa', 0);
  await g.playing();
  // Modo CD
  await js(() => { V.ui.settings.visual = 'tocando'; V.fluxo.show(true); });
  await wait(700);
  const probe = async (name, sel, before) => {
    if (before) await js(before);
    await wait(900);
    await js(() => (log.length = 0));
    if (!await p.locator(sel).first().isVisible()) return out(label + ' ' + name, 'não está à vista');
    const was = await js(() => now());
    await twice(...await mid(sel));
    await wait(700);
    out(label + ' ' + name, [was, await js(() => now()), await js(() => V.fluxo.state()), await js(() => log)]);
    await js(() => { V.ui.closeMenu(); V.ui.closeDialogs(); for (let i = 0; i < 4; i++) V.fluxo.back(); });
  };
  await probe('A seguir', '#fx-queue', () => V.fluxo.visual('tocando'));
  await probe('Encarte', '.cd-actions [data-book=open]', () => V.fluxo.visual('encarte'));
  await probe('o nome no mini player', '.fx-stage', () => V.fluxo.visual('encarte'));
  await js(() => V.ui.playCtx('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Janela Aberta').id, { index: 0 }));
  await g.playing();
  await js(() => V.player.seek(6));
  await probe('o verso', '#fx-lyr', () => V.fluxo.visual('tocando'));
  // A letra inteira, e a música seguinte sem letra.
  await js(() => { V.fluxo.visual('tocando'); V.fluxo.setWhole(true); });
  await wait(600);
  await g.album('Maré Mansa', 0);
  await g.playing();
  await wait(2500);
  out(label + ' sem letra, o disco gira?', await js(() => ({ ...V.fluxo.state(), fx: document.querySelector('#fx').className, disco: !!document.querySelector('.fx-cd').offsetWidth, exposto: document.querySelector('.fx-cd').className, giro: getComputedStyle(document.querySelector('.cd-rotor')).transform, toca: V.player.isPlaying() })));
  await js(() => { V.fluxo.visual('tocando'); });
  await wait(1500);
  out(label + ' e depois de tocar em Tocando?', await js(() => ({ giro: getComputedStyle(document.querySelector('.cd-rotor')).transform })));
  // O mesmo, aberta da Coleção: a letra volta sozinha por cima dela?
  await g.album('Janela Aberta', 0);
  await g.playing();
  await js(() => { V.fluxo.visual('encarte'); V.fluxo.setWhole(true); });
  await wait(600);
  await g.album('Maré Mansa', 0);
  await g.playing();
  await wait(700);
  const a = await js(() => ({ ...V.fluxo.state(), colecao: !document.querySelector('#fx-book').hidden }));
  await g.album('Janela Aberta', 0);
  await g.playing();
  await wait(900);
  out(label + ' da Coleção: sem letra, e depois com', [a, await js(() => ({ ...V.fluxo.state(), colecao: !document.querySelector('#fx-book').hidden }))]);
  await g.close();
}
await t.done();
