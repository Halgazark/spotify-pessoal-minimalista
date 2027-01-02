// Aperta cada botão de cada tela, um por vez, e conta o que ficou estranho: erros, textos quebrados, nomes que faltam, foco perdido,
// a página andando de lado, peças que sobraram.
import { start, PC, PHONE } from './navegador.mjs';
const t = await start({ expected: /./ });
const OUT = (label, k, x) => console.log(`${label} | ${k} | ${typeof x === 'string' ? x : JSON.stringify(x)}`);
const ROUTES = ['ajustes/library', 'ajustes/sync', 'ajustes/ui', 'ajustes/play', 'ajustes/lyr', 'ajustes/art', 'ajustes/backup', 'ajustes/about', 'equalizador/agora', 'equalizador/curvas', 'equalizador/arquivo'];
const OLD = ['inicio', 'busca', 'biblioteca', 'musicas', 'curtidas', 'albuns', 'artistas', 'playlists', 'generos', 'retrospectiva', 'equalizador', 'ajustes', 'album', 'artista', 'playlist', 'genero', 'decada', 'mix'];
const SKIP = /Apagar|Limpar biblioteca|Remover exemplos|Interface Clássica|Clássica|^Modo CD|Equalizador$|Compartilhar|Salvar arquivo|Apagar tudo|Recarregar|Atualizar agora|Sair da tela inteira|Tela inteira|Baixar|Exportar|Salvar backup|Restaurar|Escolher arquivo|Adicionar pasta|arquivos…|Adicionar à Tela|Instalar|câmera/i;
async function group(label, opts) {
  const g = await t.open(label, opts);
  const { p, js } = g;
  const wait = (ms) => p.waitForTimeout(ms);
  const errs = [];
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 300)));
  p.on('pageerror', (e) => errs.push('ERRO ' + e.message + ' ' + String(e.stack).split('\n')[1]));
  await js(() => {
    window.pressable = (root) => [...(root || document).querySelectorAll('button, a[data-go], [role="link"], [role="button"], summary')].filter((b) => {
      if (b.disabled || b.closest('[inert]') || !b.offsetParent) return false;
      const r = b.getBoundingClientRect();
      return r.width > 1 && r.height > 1;
    });
    window.nameOf = (b) => (b.getAttribute('aria-label') || (b.getAttribute('aria-labelledby') ? document.getElementById(b.getAttribute('aria-labelledby'))?.textContent : '') || b.textContent || b.title || '').replace(/\s+/g, ' ').trim();
    window.odd = () => {
      const out = [];
      const de = document.documentElement;
      if (de.scrollWidth > innerWidth + 1) out.push('a página anda de lado: ' + de.scrollWidth + ' em ' + innerWidth);
      const m = document.querySelector('#main');
      if (m && m.scrollWidth > m.clientWidth + 1 && getComputedStyle(m).overflowX !== 'hidden') out.push('#main anda de lado: ' + m.scrollWidth + ' em ' + m.clientWidth);
      const ids = {};
      for (const e of document.querySelectorAll('[id]')) if (!e.closest('svg')) ids[e.id] = (ids[e.id] || 0) + 1;
      for (const k in ids) if (ids[k] > 1) out.push('id repetido: ' + k);
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode()); ) if (/\bundefined\b|\bNaN\b|\[object |\bnull\b/.test(n.data) && !n.parentElement.closest('script, style')) out.push('texto: ' + n.data.trim().slice(0, 80));
      for (const e of document.querySelectorAll('[aria-label], [title]')) for (const a of ['aria-label', 'title']) if (/undefined|NaN|\[object |null/.test(e.getAttribute(a) || '')) out.push(a + ': ' + e.getAttribute(a).slice(0, 80));
      for (const b of pressable()) if (!nameOf(b) && !b.closest('[aria-hidden="true"]')) out.push('sem nome: ' + b.outerHTML.replace(/<svg.*/s, '').slice(0, 100));
      for (const l of document.querySelectorAll('[aria-labelledby], [aria-describedby], [aria-controls]')) for (const a of ['aria-labelledby', 'aria-describedby', 'aria-controls']) for (const id of (l.getAttribute(a) || '').split(/\s+/).filter(Boolean)) if (!document.getElementById(id)) out.push(`${a} aponta para ${id}, que não existe`);
      return [...new Set(out)];
    };
    window.lay = () => ({ menus: document.querySelectorAll('.menu').length, scrims: document.querySelectorAll('.scrim').length, inerte: document.querySelector('#app').inert, np: !document.querySelector('#np').hidden, fx: V.fluxo.on });
  });
  await g.album('Maré Mansa', 0);
  await g.playing();
  const ids = await js(() => {
    const L = V.lib, a = [...L.albums.values()].find((x) => x.title === 'Maré Mansa');
    for (const k of [...L.tracks.keys()].slice(0, 4)) L.toggleLike(k);
    const pl = L.createPlaylist('Uma playlist de nome bem comprido para ver se ela cabe na tela', [...L.tracks.keys()].slice(0, 6));
    L.createPlaylist('Vazia', []);
    return { album: a.id, artista: [...L.artists.values()][0].id, playlist: pl.id, genero: [...(L.genres?.values?.() || [])][0]?.id, decada: [...(L.decades?.values?.() || [])][0]?.id };
  });
  const clean = async (route, cd) => js(async ([route, cd, id]) => {
    V.ui.closeMenu();
    V.ui.closeDialogs();
    await V.u.sleep(0);
    V.ui.closeDialogs();
    if (V.ui.sel?.mode || V.ui.sel?.ids.size) V.ui.selClear();
    V.ui.toggleQueue(false);
    if (!document.querySelector('#np').hidden) V.ui.closeNp(true);
    if (cd) { if (!V.fluxo.on) V.fluxo.show(true, { instant: true }); if (V.ui.cdPage) V.ui.closeCdPage(); for (let i = 0; i < 5; i++) V.fluxo.back(); V.fluxo.visual(cd === 'tocando' ? 'tocando' : 'encarte'); if (cd === 'fila') V.fluxo.ahead(true); if (cd === 'encarte') document.querySelector('.cd-actions [data-book="open"]')?.click(); }
    else { if (V.fluxo.on) V.fluxo.show(false); const [v, part] = route.split('/'); V.ui.go('inicio', { replace: true }); V.ui.go(v === 'equalizador' ? { v, tab: part } : { v, id: part }, { replace: true, force: true }); }
    document.querySelector('#toasts').replaceChildren();
    await V.u.sleep(cd ? 420 : 160);
  }, [route, cd, ids[route]]);
  const seen = new Set();
  const note = (where, list) => { for (const x of list) { const k = where.split(' > ')[0] + x; if (!seen.has(k)) seen.add(k), OUT(label, where, x); } };
  const crawl = async (name, route, cd, limit = 70) => {
    await clean(route, cd);
    note(name, await js(() => odd()));
    const names = await js((cd) => pressable(cd ? document.querySelector('#fx') : document.querySelector('#view')).map(nameOf), cd);
    const done = new Set();
    for (let i = 0, n = 0; i < names.length && n < limit; i++) {
      const kind = names[i].replace(/\d+|“.*”/g, '#').split(' ').slice(0, 3).join(' ');
      if (done.has(kind + (n > 25 ? '' : names[i])) || SKIP.test(names[i])) continue;
      done.add(kind + (n > 25 ? '' : names[i]));
      n++;
      errs.length = 0;
      await clean(route, cd);
      const was = await js(([cd, i, want]) => {
        const b = pressable(cd ? document.querySelector('#fx') : document.querySelector('#view')).filter((b) => nameOf(b) === want)[0];
        if (!b) return null;
        b.scrollIntoView({ block: 'center' });
        const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
        const top = document.elementFromPoint(x, y);
        const hit = b.contains(top) || top?.contains(b) || top?.closest('button,a,[role=link]') === b;
        b.focus({ preventScroll: true });
        b.click();
        return { hit: hit || (top ? top.outerHTML.slice(0, 90) : 'nada'), act: b.dataset.act || b.dataset.go || b.dataset.book || b.id };
      }, [cd, i, names[i]]);
      if (!was) continue;
      await wait(cd ? 420 : 200);
      const where = `${name} > ${names[i].slice(0, 50)} (${was.act})`;
      if (was.hit !== true) note(where, ['coberto por ' + was.hit]);
      note(where, await js(() => odd()));
      const l = await js(() => ({ ...lay(), foco: document.activeElement === document.body || !document.activeElement }));
      if (l.foco) note(where, ['o foco se perdeu (' + was.act + ')']);
      if (l.menus > 1 || (!l.fx && !l.np && l.inerte && !l.scrims)) note(where, ['camadas: ' + JSON.stringify(l)]);
      if (l.scrims) {
        const d = await js(() => { const d = [...document.querySelectorAll('.scrim .dlg')].pop(), r = d.getBoundingClientRect(); return { t: d.querySelector('h2')?.textContent, b: pressable(d).map(nameOf).slice(0, 25), out: r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1, side: d.scrollWidth > d.clientWidth + 1 }; });
        console.log(label, where, 'janela:', JSON.stringify(d).slice(0, 500));
        if (d.out || d.side) note(where, ['a janela passa da tela ou anda de lado']);
        await p.keyboard.press('Escape');
        await wait(200);
        const a = await js(() => ({ ...lay(), foco: document.activeElement === document.body || !document.activeElement }));
        if (a.scrims) note(where, ['Esc não fechou a janela']);
        else if (a.foco) note(where, ['depois de Esc, o foco se perdeu']);
      }
      if (errs.length) for (const e of new Set(errs)) OUT(label, where, e);
      // O que abriu: os itens do menu (sem apertar) e, numa janela, cada botão que não é de sair.
      if (l.menus && n < 40) {
        const items = await js(() => [...document.querySelectorAll('.menu button')].map(nameOf));
        if (items.length !== new Set(items).size) note(where, ['itens repetidos no menu: ' + items.join(', ')]);
      }
    }
  };
  await js(async () => { await V.eq.commit(['curva rock = +4 +3 +1 0 -1 0 +1 +2 +3 +3', 'curva calma = 0 0 0 0 0 -1 -2 -3 -4 -4', 'Trio Maresia | * | rock', 'Ana Lume | Manhã de Domingo | -2 0 0 0 +1 +1 0 0 -1 0'], 'teste'); });
  for (const r of ROUTES) if (!['album', 'artista', 'playlist', 'genero', 'decada'].includes(r) || ids[r]) await crawl(r, r, '').catch((e) => OUT(label, r, 'PAROU ' + e.message.split('\n')[0]));
  await g.close();
}
await Promise.all([group('celular', t.devices[PHONE]), group('computador', PC)]);
await t.done();
