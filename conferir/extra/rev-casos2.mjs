// Segunda leva de casos da revisão: só observa. node tests/rev-casos2.mjs [grupo]
import fs from 'node:fs';
const src = fs.readFileSync(new URL('./navegador.mjs', import.meta.url), 'utf8');
fs.writeFileSync(new URL('./rev-nav.mjs', import.meta.url), src.replace('chromium.launch({', "chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'],"));
const { start, PC, PHONE } = await import('./rev-nav.mjs');
const casos = fs.readFileSync(new URL('./rev-casos.mjs', import.meta.url), 'utf8');
const load = new Function('return ' + casos.slice(casos.indexOf('const load = ') + 13, casos.indexOf('const LIB = ')).trim().replace(/;$/, ''))();
const only = process.argv[2] || '';
const t = await start({ expected: /ERR_FILE_NOT_FOUND|Failed to load/ });
const say = (k, x) => console.log(`  ${k}: ${typeof x === 'string' ? x : JSON.stringify(x)}`);
const G = {};
// A altura de cada parte de Ajustes nas duas formas, na largura em que a barra de rolagem decide qual delas cabe.
G.laco2 = async () => {
  const g = await t.open('laço', { viewport: { width: 880, height: 3000 } });
  await g.js(async () => {
    V.ui.settings.layout = 'classica'; V.fluxo.show(false, { instant: true });
    const real = V.ui.refresh; window.voltas = 0;
    V.ui.refresh = (...x) => (window.voltas++, real(...x));
    V.ui.go('ajustes'); await V.u.sleep(400);
  });
  const lado = await g.js(() => innerWidth - document.querySelector('#main').offsetWidth);
  const partes = await g.js(() => [...document.querySelectorAll('.set-list [data-id]')].map((x) => x.dataset.id));
  say('coluna do lado', lado); say('partes', partes);
  const med = (id, w) => (async () => {
    await g.p.setViewportSize({ width: w + lado, height: 3000 });
    return g.js(async (id) => { V.ui.go({ v: 'ajustes', id }, { replace: true }); await V.u.sleep(250); const v = document.querySelector('#view'); return { w: document.querySelector('#main').clientWidth, h: Math.ceil(v.getBoundingClientRect().height), duas: !!document.querySelector('.set-two .set-list') && getComputedStyle(document.querySelector('.set-list')).display !== 'none' && !!document.querySelector('.set-part')?.offsetWidth && document.querySelector('.set-list').offsetWidth > 0 }; }, id);
  })();
  for (const id of ['', ...partes]) {
    const larga = await med(id, 645), estreita = await med(id, 630);
    const risco = larga.h > estreita.h;
    let voltas = null;
    if (risco) {
      const H = Math.round((larga.h + estreita.h) / 2);
      const fora = await g.js(() => innerHeight - document.querySelector('#main').clientHeight);
      await g.p.setViewportSize({ width: 645 + lado, height: H + fora });
      await g.p.waitForTimeout(500);
      voltas = await g.js(async () => { window.voltas = 0; await V.u.sleep(1000); return window.voltas; });
    }
    say(id || '(índice)', { larga, estreita, risco, 'redesenhos em 1 s na altura do meio': voltas });
  }
};
// Títulos compridos no Modo CD: cabem na tela, sem passar por cima dos botões?
G.titulos = async () => {
  const T = ['Um', 'Domingo', 'Symphony No. 9 in D Minor, Op. 125 “Choral”: IV. Finale: Presto – Allegro assai', 'Concerto para piano e orquestra nº 21 em dó maior, K. 467: II. Andante', 'Uma frase bem comprida que não acaba '.repeat(7).trim(), 'Umapalavrasemespaçonenhum'.repeat(12), 'Pneumonoultramicroscopicossilicovulcanoconiótico', 'أغنية طويلة', '🎵👩‍👩‍👧‍👦🎶', 'Z̸a̷l̶g̵o̴ t̷e̸x̶t̴', ' ', 'A', 'WWWWWWWWWWWW', 'Não quero mais (ao vivo em São Paulo) [remasterizado 2009] (feat. Alguém e Outro Alguém)'];
  for (const [w, h] of [[320, 568], [360, 640], [360, 700], [390, 844], [412, 915], [844, 390], [667, 375], [768, 1024], [1024, 768], [1360, 820], [1920, 1080], [1280, 600]]) {
    const g = await t.open(`títulos ${w}×${h}`, { ...(w < 900 ? t.devices[PHONE] : {}), viewport: { width: w, height: h } });
    await g.js(load, ['Zeca/Alfa (2001)/01 Um.wav', 'Zeca/Alfa (2001)/02 Dois.wav']);
    const r = await g.js(async (T) => {
      const L = V.lib, P = V.player;
      V.ui.settings.visual = 'tocando'; V.fluxo.show(true, { instant: true }); V.fluxo.visual('tocando');
      const tr = [...L.tracks.values()][0];
      const out = [];
      for (const by of ['Zeca', 'Um artista de nome bem comprido, Outro Artista & Mais Um Convidado Especial']) for (const title of T) {
        tr.title = title; tr.artists = [by]; tr.album = by.length > 9 ? 'Um álbum de nome bem comprido, com subtítulo e tudo (edição de aniversário)' : 'Alfa';
        L.changed(); P.playContext([tr.id], 0, null); await V.u.sleep(60); P.pause();
        V.fluxo.show(false, { instant: true }); V.fluxo.show(true, { instant: true }); await V.u.sleep(200);
        const box = (s) => { const e = document.querySelector(s); if (!e || !e.checkVisibility()) return null; const b = e.getBoundingClientRect(); return b.width && b.height ? { s, l: b.left, t: b.top, r: b.right, b: b.bottom } : null; };
        const all = ['#fx-title', '#fx-by', '#fx-sub', '#fx-visor', '#fx-seek', '.fx-main', '.fx-save', '.fx-top', '#fx-none', '.fx-times'].map(box).filter(Boolean);
        const bad = [];
        for (const a of all) if (a.l < -1 || a.t < -1 || a.r > innerWidth + 1 || a.b > innerHeight + 1) bad.push(`${a.s} fora: ${[a.l, a.t, a.r, a.b].map(Math.round)}`);
        const ti = all.find((x) => x.s === '#fx-title');
        for (const s of ['#fx-by', '#fx-visor', '#fx-seek', '.fx-main', '.fx-top', '#fx-none', '.fx-times']) { const b = all.find((x) => x.s === s); if (ti && b && ti.l < b.r - 1 && b.l < ti.r - 1 && ti.t < b.b - 6 && b.t < ti.b - 6) bad.push(`título sobre ${s}: ${[ti.t, ti.b, b.t, b.b].map(Math.round)}`); }
        if (bad.length) out.push([title.slice(0, 24), by.length > 9 ? 'longos' : '', ...bad]);
      }
      return out;
    }, T);
    say(`${w}×${h}`, r.length ? r : 'todos cabem');
    await g.close();
  }
};
G.leitura = async () => {
  for (const [nome, opts] of [['celular', PHONE], ['celular pequeno', { ...t.devices[PHONE], viewport: { width: 320, height: 568 } }], ['deitado', { ...t.devices[PHONE], viewport: { width: 844, height: 390 } }], ['computador', PC]]) {
    const g = await t.open('leitura ' + nome, opts);
    await g.js(load, [...Array.from({ length: 3 }, (_, i) => `Ana/Beta (1999)/0${i + 1} B${i}.wav`), ...Array.from({ length: 130 }, (_, i) => `Vários/Caixa grande (2010)/${String(i + 1).padStart(3, '0')} Faixa ${i + 1}.wav`)]);
    await g.js(async () => {
      for (const t of V.lib.tracks.values()) if (t.album === 'Caixa grande') t.duration = 300 + (t.track % 5);
      V.lib.changed(); const al = (n) => 'album:' + [...V.lib.albums.values()].find((a) => a.title === n).id;
      V.ui.settings.visual = 'encarte'; V.fluxo.show(true, { instant: true }); V.fluxo.READ = 1200;
      V.ui.playCtx(al('Beta')); await V.u.sleep(500); V.fluxo.visual('encarte'); V.fluxo.encarte.pick(al('Caixa grande'), false); await V.u.sleep(900);
      window.visto = [];
      (function look() {
        const v = document.querySelector('#fx-visor'), box = v.getBoundingClientRect();
        const [a, b] = ['.cd-index', '.cd-time'].map((q) => document.querySelector(q).getBoundingClientRect());
        const x = [v.dataset.say || '', document.querySelector('#cd-digits').dataset.value, document.querySelector('#cd-what').textContent, document.querySelector('#cd-dial').dataset.value, 'vão ' + Math.round(b.left - a.right), 'folgas ' + Math.round(a.left - box.left) + '/' + Math.round(box.right - b.right)].join(' | ');
        if (visto.at(-1) !== x) visto.push(x);
        requestAnimationFrame(look);
      })();
    });
    const b = g.p.locator('.cd-actions [data-book=load]');
    await (g.touches ? b.tap() : b.click());
    await g.p.waitForTimeout(5000);
    say(nome, await g.js(() => visto));
    await g.close();
  }
};
// Abrir arquivos pelo sistema, com as etiquetas de dois CDs, no Modo CD.
G.abrir2 = async () => {
  const g = await t.open('abrir com', PC);
  await g.js(load, ['Zeca/Alfa (2001)/01 Um.wav']);
  say('abriu Alfa 2, Beta 1, Alfa 1', await g.js(async () => {
    V.fluxo.show(true, { instant: true });
    const real = V.tags.parse;
    const tag = { 'x1.wav': ['Alfa', 2, 'Dois'], 'x2.wav': ['Beta', 1, 'Quatro'], 'x3.wav': ['Alfa', 1, 'Zero'] };
    V.tags.parse = async (f) => { const m = await real(f); const x = tag[f.name]; return x ? { ...m, album: x[0], track: x[1], title: x[2], artists: ['Ana'] } : m; };
    await V.pwa.launch({ files: ['x1.wav', 'x2.wav', 'x3.wav'].map((n, i) => ({ kind: 'file', getFile: async () => arquivo(n, 60 + i) })) });
    await V.u.sleep(900);
    return agora();
  }));
};
for (const [k, fn] of Object.entries(G)) if (!only || only.split(',').includes(k)) { console.log('== ' + k); await fn().catch((e) => say('PAROU', String(e.message || e).split('\n').slice(0, 3).join(' '))); }
await t.done();
