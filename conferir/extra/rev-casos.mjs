// Casos da revisão da 2.8.2: só observa e escreve o que viu. node tests/rev-casos.mjs [grupo]
import fs from 'node:fs';
const src = fs.readFileSync(new URL('./navegador.mjs', import.meta.url), 'utf8');
fs.writeFileSync(new URL('./rev-nav.mjs', import.meta.url), src.replace('chromium.launch({', "chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'],"));
const { start, PC, PHONE } = await import('./rev-nav.mjs');
const only = process.argv[2] || '';
const t = await start({ expected: /ERR_FILE_NOT_FOUND|Failed to load/ });
const say = (k, x) => console.log(`  ${k}: ${typeof x === 'string' ? x : JSON.stringify(x)}`);
const G = {};
// Músicas curtas, com o caminho que se quiser. secs muda só a duração escrita na ficha.
const load = async (list) => {
  const wav = (hz, secs = 4) => {
    const [rate, len] = [8000, 8000 * secs];
    const d = new DataView(new ArrayBuffer(44 + len * 2));
    const w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); d.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, len * 2, true);
    for (let i = 0; i < len; i++) d.setInt16(44 + i * 2, Math.sin((i / rate) * hz * 6.2832) * 6000, true);
    return d.buffer;
  };
  window.arquivo = (name, i = 0, secs) => new File([wav(200 + i * 7, secs)], name, { type: 'audio/wav', lastModified: 1700000000000 + i });
  const entries = list.map((path, i) => ({ path, file: arquivo(path.split('/').pop(), i) }));
  await V.lib.importEntries(entries);
  await V.lib.removeDemo?.();
  window.nome = (id) => V.lib.tracks.get(id)?.title ?? id;
  window.agora = () => ({ toca: nome(V.player.current), on: V.player.isOn(), fila: V.player.queue.map(nome), lista: V.player.ctx && V.player.ctx.order.map((i) => nome(V.player.ctx.ids[i])), pos: V.player.ctx?.pos, src: V.player.ctx?.src, avisos: [...document.querySelectorAll('.toast')].map((x) => x.textContent) });
};
const LIB = ['Zeca/Alfa (2001)/01 Um.wav', 'Zeca/Alfa (2001)/02 Dois.wav', 'Zeca/Alfa (2001)/03 Três.wav', 'Ana/Beta (1999)/01 Quatro.wav', 'Ana/Beta (1999)/02 Cinco.wav', 'Ana/Beta (1999)/03 Seis.wav'];

G.laco = async () => {
  const g = await t.open('laço', PC);
  await g.js(() => {
    V.ui.settings.layout = 'classica'; V.fluxo.show(false, { instant: true });
    const real = V.ui.refresh; window.voltas = 0;
    V.ui.refresh = (...x) => (window.voltas++, real(...x));
  });
  await g.js(() => V.ui.go('ajustes'));
  const ruins = [];
  let barra = 0;
  for (const height of [420, 520, 600, 700, 820]) for (let w = 764; w <= 960; w += 3) {
    await g.p.setViewportSize({ width: w, height });
    await g.p.waitForTimeout(60);
    const r = await g.js(async () => { window.voltas = 0; await V.u.sleep(260); const m = document.querySelector('#main'); return { voltas, main: m.clientWidth, barra: m.offsetWidth - m.clientWidth }; });
    barra = Math.max(barra, r.barra);
    if (r.voltas > 2) ruins.push([w, height, r.voltas, r.main]);
  }
  say('laço em Ajustes (largura, altura, redesenhos em 0,26 s, área)', { barra, ruins: ruins.slice(0, 40), total: ruins.length });
};
G.abrir = async () => {
  for (const cd of [false, true]) {
    const g = await t.open('abrir com ' + (cd ? 'no Modo CD' : 'na Clássica'), PC);
    await g.js(load, LIB);
    await g.js((cd) => V.fluxo.show(cd, { instant: true }), cd);
    const r = await g.js(async () => {
      const files = ['Ana/Beta (1999)/02 Cinco.wav'];
      const hs = [arquivo('Zebra.wav', 50), arquivo('Macaco.wav', 51), arquivo('Abelha.wav', 52)].map((f) => ({ kind: 'file', getFile: async () => f }));
      await V.pwa.launch({ files: hs });
      await V.u.sleep(900);
      return agora();
    });
    say('abriu Zebra, Macaco, Abelha ' + (cd ? '(Modo CD)' : '(Clássica)'), r);
    // De dois CDs, o segundo antes
    const r2 = await g.js(async () => {
      const L = V.lib;
      const pega = async (n) => { const t = [...L.tracks.values()].find((x) => x.title === n); return (await V.store.get('media', t.id)).blob; };
      const f = async (n, i) => new File([await pega(n)], n + '.wav', { type: 'audio/wav' });
      await V.pwa.launch({ files: [await f('Dois'), await f('Cinco'), await f('Um')].map((x) => ({ kind: 'file', getFile: async () => x })) });
      await V.u.sleep(900);
      return agora();
    });
    say('abriu Dois, Cinco, Um que já estavam', r2);
    await g.close();
  }
};
G.fila = async () => {
  const g = await t.open('fila sem nada tocando', PC);
  await g.js(load, LIB);
  const r = await g.js(async () => {
    const P = V.player, L = V.lib;
    const id = (n) => [...L.tracks.values()].find((x) => x.title === n).id;
    const antes = P.current;
    (P.enqueue || P.addToQueue || P.queueAdd).call(P, [id('Cinco'), id('Dois')]);
    const m = { antes, depois: nome(P.current), fila: P.queue.map(nome), on: P.isOn(), barra: document.querySelector('#bar-title').textContent };
    document.querySelector('#b-play').click();
    await V.u.sleep(900);
    return [m, agora()];
  });
  say('na Clássica, sem nada tocando, pôs Cinco e Dois na fila e apertou Tocar', r);
};
G.naotoca = async () => {
  for (const [nomeTela, opts] of [['computador', PC], ['celular', PHONE]]) {
    const g = await t.open('CD que não toca, ' + nomeTela, opts);
    await g.js(load, LIB);
    await g.js(async () => {
      for (const t of V.lib.tracks.values()) if (t.album === 'Alfa') t.codec = 'ALAC';
      V.lib.changed();
      V.ui.settings.visual = 'encarte';
      V.fluxo.show(true, { instant: true }); V.fluxo.visual('encarte');
      const al = (n) => 'album:' + [...V.lib.albums.values()].find((a) => a.title === n).id;
      window.alfa = al('Alfa'); window.beta = al('Beta');
      V.ui.playCtx(beta);
      await V.u.sleep(700);
      V.fluxo.visual('encarte'); V.fluxo.encarte.pick(alfa, false);
      await V.u.sleep(900);
    });
    const load1 = g.p.locator('.cd-actions [data-book=load]');
    say('botão', await load1.evaluate((b) => ({ texto: b.textContent.trim(), off: b.disabled, label: b.getAttribute('aria-label') })).catch((e) => e.message.split('\n')[0]));
    await load1.click({ timeout: 3000 }).catch((e) => say('clique', e.message.split('\n')[0]));
    for (const ms of [300, 1500, 1500]) {
      await g.p.waitForTimeout(ms);
      say('depois', await g.js(() => ({ ...agora(), tela: V.fluxo.state().visual, titulo: document.querySelector('#fx-title').textContent, visor: document.querySelector('#fx-visor').innerText.replace(/\s+/g, ' ').slice(0, 60), cena: !!document.querySelector('.cd-scene') })));
    }
    await g.shot('nao toca ' + nomeTela);
    await g.close();
  }
};
G.selecao = async () => {
  const g = await t.open('tocar uma seleção', PC);
  await g.js(load, LIB);
  const r = await g.js(async () => {
    V.fluxo.show(false, { instant: true });
    const P = V.player, L = V.lib;
    const id = (n) => [...L.tracks.values()].find((x) => x.title === n).id;
    const a = [...L.albums.values()].find((x) => x.title === 'Alfa');
    P.playContext([id('Um'), id('Três')], null, { type: 'album', id: a.id, name: 'Alfa' });
    await V.u.sleep(700);
    V.ui.go({ v: 'album', id: a.id });
    await V.u.sleep(300);
    const botao = document.querySelector('#view .play.big, #view .acts .play, #view [data-act="play-ctx"]');
    const antes = { botao: botao?.getAttribute('aria-label'), html: botao?.outerHTML.slice(0, 200) };
    P.next(); await V.u.sleep(500);
    return { antes, depois: agora() };
  });
  say('tocou só Um e Três do álbum Alfa', r);
};
G.visor = async () => {
  for (const [nomeTela, opts] of [['celular', PHONE], ['celular pequeno', { ...t.devices[PHONE], viewport: { width: 320, height: 568 } }], ['celular deitado', { ...t.devices[PHONE], viewport: { width: 844, height: 390 } }], ['computador', PC]]) {
    const g = await t.open('visor, ' + nomeTela, opts);
    await g.js(load, [...LIB, ...Array.from({ length: 130 }, (_, i) => `Vários/Caixa grande (2010)/${String(i + 1).padStart(3, '0')} Faixa ${i + 1}.wav`)]);
    const r = await g.js(async () => {
      const P = V.player, L = V.lib;
      for (const t of L.tracks.values()) if (t.album === 'Caixa grande') t.duration = 300 + (t.track % 5);
      const longa = [...L.tracks.values()].find((t) => t.title === 'Um'); longa.duration = 3930;
      L.changed();
      V.ui.settings.visual = 'tocando'; V.fluxo.show(true, { instant: true }); V.fluxo.visual('tocando');
      const med = () => {
        const box = document.querySelector('#fx-visor').getBoundingClientRect();
        const sai = [...document.querySelectorAll('#fx-visor *')].filter((e) => !e.closest('.sr') && e.checkVisibility()).filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < box.left - 1 || r.right > box.right + 1); }).map((e) => e.id || e.className.baseVal || e.className);
        const [a, b] = ['.cd-index', '.cd-time'].map((s) => document.querySelector(s).getBoundingClientRect());
        return { box: [Math.round(box.left), Math.round(box.right)], texto: ['#cd-digits', '#cd-dial'].map((s) => document.querySelector(s).dataset.value), sai, sobrepoe: a.right > b.left + 1, vao: Math.round(b.left - a.right) };
      };
      const out = {};
      const al = (n) => [...L.albums.values()].find((a) => a.title === n);
      V.ui.playCtx('album:' + al('Caixa grande').id, { index: 119 });
      await V.u.sleep(900);
      out.faixa120 = med();
      const real = P.duration, time = P.time;
      P.duration = () => 3930; P.time = () => 5;
      V.emit('time'); V.emit('state'); await V.u.sleep(400);
      out.longa = med();
      document.querySelector('#fx-visor').click(); await V.u.sleep(400);
      out.longaFalta = med();
      P.time = () => 3725; V.emit('time'); await V.u.sleep(300);
      out.longa1h = med();
      return out;
    });
    say('visor ' + nomeTela, r);
    await g.shot('visor ' + nomeTela);
    // o total do CD, na leitura
    const r2 = await g.js(async () => {
      const out = [];
      const L = V.lib;
      V.fluxo.READ = 1500;
      const al = [...L.albums.values()].find((a) => a.title === 'Caixa grande');
      V.ui.playCtx('album:' + [...L.albums.values()].find((a) => a.title === 'Beta').id); await V.u.sleep(600);
      V.fluxo.visual('encarte'); V.fluxo.encarte.pick('album:' + al.id, false); await V.u.sleep(700);
      document.querySelector('.cd-actions [data-book=load]').click();
      for (let i = 0; i < 40; i++) {
        await V.u.sleep(100);
        const box = document.querySelector('#fx-visor').getBoundingClientRect();
        const s = document.querySelector('#fx-visor').dataset.say;
        const [a, b] = ['.cd-index', '.cd-time'].map((q) => document.querySelector(q).getBoundingClientRect());
        const x = [s, document.querySelector('#cd-digits').dataset.value, document.querySelector('#cd-dial').dataset.value, Math.round(b.left - a.right), Math.round(box.right - b.right)].join(' | ');
        if (out.at(-1) !== x) out.push(x);
      }
      return out;
    });
    say('leitura (o que diz | nº | tempo | vão | folga à direita)', r2);
    await g.close();
  }
};
for (const [k, fn] of Object.entries(G)) if (!only || only.split(',').includes(k)) { console.log('== ' + k); await fn().catch((e) => say('PAROU', String(e.message || e).split('\n').slice(0, 3).join(' '))); }
await t.done();
