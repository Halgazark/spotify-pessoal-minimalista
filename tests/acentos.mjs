// Nenhum título corta o acento de uma maiúscula, a cedilha nem a ponta de uma letra (2.8.1). Mede a tinta de cada letra, pela
// fonte, contra a caixa do título e contra tudo em volta que corta o que passa.
//
//   node tests/acentos.mjs                  (meio minuto)
import { start, ok, PC, PHONE } from './navegador.mjs';
const t = await start();
const NAMES = {
  curto: 'Último Ônibus', médio: 'Ângela Êxito Índio Órgão Çá', comprido: 'À Força Às Três Últimas Órbitas É Só Ãhn Õpa Ímpar Çeja jogging, por Äquator e Ünico Ångström',
  palavra: 'Ágora', seguidas: 'ÁÀÂÃÄÅ ÉÊËÍÎ ÓÔÕÖ ÚÛÜ ÇÑ gjpqy', duas: 'Jogging pelo Quarteirão À Última Çanção',
};
// Quanto falta de cada letra de el, em px, de cada lado. As linhas que o próprio título esconde (reticências) não contam.
const cuts = (sel) => {
  const el = [...document.querySelectorAll(sel)].find((e) => e.getClientRects().length && getComputedStyle(e).visibility === 'visible');
  if (!el) return null;
  const cs = getComputedStyle(el), pen = document.createElement('canvas').getContext('2d');
  // A fonte é medida grande, e reduzida: no tamanho do título, a conta sairia em pontos inteiros.
  pen.font = `${cs.fontWeight} 1000px ${cs.fontFamily}`;
  const k = parseFloat(cs.fontSize) / 1000, base = Math.round(pen.measureText('H').fontBoundingBoxDescent * k);
  const own = el.getBoundingClientRect(), pad = parseFloat(cs.paddingBottom), fs = parseFloat(cs.fontSize);
  const boxes = [];
  for (let e = el; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).display !== 'contents' && getComputedStyle(e).overflowY !== 'visible' && !/scroll|auto/.test(getComputedStyle(e).overflowY)) {
    const b = e.getBoundingClientRect(), m = getComputedStyle(e).overflowY === 'clip' ? parseFloat(getComputedStyle(e).overflowClipMargin) || 0 : 0;
    boxes.push([(e.id || String(e.className).split(' ')[0]), b.top - m, b.bottom + m, b.left - m, b.right + m]);
  }
  const worst = {};
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) for (let i = 0; i < walk.currentNode.data.length; i++) {
    const c = walk.currentNode.data[i];
    if (!c.trim()) continue;
    const r = document.createRange();
    r.setStart(walk.currentNode, i); r.setEnd(walk.currentNode, i + 1);
    const b = r.getBoundingClientRect();
    if (!b.width || b.bottom - base > own.bottom - pad + 1 || b.left > own.right - 1 || (cs.whiteSpace === 'nowrap' && b.right > own.right)) continue;
    const m = pen.measureText(c), y = b.bottom - base;
    for (const [name, top, bottom, left, right] of boxes) {
      const over = { cima: top - (y - m.actualBoundingBoxAscent * k), baixo: y + m.actualBoundingBoxDescent * k - bottom, esquerda: left - (b.left - m.actualBoundingBoxLeft * k), direita: b.left + m.actualBoundingBoxRight * k - right };
      for (const side in over) if (over[side] > .5 && over[side] > (worst[side]?.[2] ?? 0)) worst[side] = [name, c, +over[side].toFixed(1)];
    }
  }
  return { fs: +fs.toFixed(1), h: Math.round(own.height), worst };
};
const SIZES = { celular: PHONE, 'celular pequeno': { ...t.devices[PHONE], viewport: { width: 360, height: 640 } }, deitado: { ...t.devices[PHONE], viewport: { width: 844, height: 390 } }, computador: PC, 'computador baixo': { ...PC, viewport: { width: 1280, height: 620 } } };
await Promise.all(Object.entries(SIZES).map(async ([size, opts]) => {
  const g = await t.open(size, opts);
  const { js, p, step } = g;
  await js(() => {
    const L = V.lib, all = [...L.albums.values()].filter((a) => !a.loose);
    const lyr = (a) => a.tracks.some((id) => L.tracks.get(id).lyrics || L.tracks.get(id).hasLyrics || L.tracks.get(id).lrc);
    window.discs = { com: all.find((a) => a.title === 'Janela Aberta'), sem: all.find((a) => a.title === 'Noite na Cidade') };
    for (const k in discs) discs[k] = { ids: [...discs[k].tracks] };
    window.dub = async (k, name) => {
      const d = discs[k];
      for (const id of d.ids) { const x = L.tracks.get(id); x.album = name; }
      L.tracks.get(d.ids[0]).title = name;
      L.changed();
      const album = L.albums.get(L.albumOf.get(d.ids[0]));
      V.player.setVolume(0);
      await V.player.playContext(album.tracks, album.tracks.indexOf(d.ids[0]), { type: 'album', id: album.id, name });
      V.player.pause();
      return album.id;
    };
  });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  for (const [kind, name] of Object.entries(NAMES)) await step(`nome ${kind}: nenhuma letra cortada em nenhum título`, async () => {
    const bad = [];
    const see = async (where, sel) => {
      const c = await js(cuts, sel);
      if (process.env.MEDIR) console.log('MEDIDA', size, kind, where, JSON.stringify(c));
      if (!c) bad.push(where + ': o título não está na tela');
      else if (Object.keys(c.worst).length) bad.push(`${where} ${c.fs}px ${Object.entries(c.worst).map(([k, v]) => `${k} ${v[1]} ${v[2]} (${v[0]})`).join(', ')}`);
    };
    for (const k of ['sem', 'com']) {
      const id = await js(([k, name]) => window.dub(k, name), [k, name]);
      await js(() => { V.fluxo.show(true, { instant: true }); V.fluxo.visual('tocando'); });
      await p.waitForTimeout(260);
      await see(`Tocando ${k} letra`, '#fx-title');
      if (k === 'com') continue;
      await js(() => V.fluxo.ahead(true));
      await p.waitForTimeout(200);
      await see('A seguir', '#fx-title');
      await js(() => V.fluxo.back());
      await js((id) => { V.fluxo.visual('encarte'); V.fluxo.encarte.pick('album:' + id, false); }, id);
      await p.waitForTimeout(260);
      await see('estante', '.cd-name h2');
      await see('mini player do Modo CD', '#fx-title');
      await js(() => document.querySelector('#cd-caption [data-book="open"]')?.click());
      await p.waitForTimeout(260);
      await see('encarte', '.cd-heading h2');
      await js((id) => { V.fluxo.show(false); V.ui.go({ v: 'album', id }); }, id);
      await p.waitForTimeout(200);
      await see('página do álbum', '.hero h1');
      await see('mini player', '#bar-title');
      await js(() => V.ui.openNp());
      await p.waitForTimeout(260);
      await see('Tocando agora', '.np-head h2');
      await js(() => V.ui.closeNp());
    }
    ok(!bad.length, bad.join(' | '));
  });
  await g.close();
}));
await t.done();
