// A ponte com o app do Android que toca a música ele mesmo (js/nativo.js e android/player): a página de verdade num
// Chromium com tela de celular, e um app de mentira no lugar de window.trilhaApp, que guarda o que a página manda e
// responde como a Ponte.java. O outro lado, o app, tem os testes dele (android/player/src/test).
//
//   node tests/nativo.mjs
//
// Confere: num navegador comum nada muda; a notificação recebe o nome e a capa de uma vez só, sem uma "pausa" entre
// as músicas; os botões dela mandam na página, e pausar responde na hora; sem música, ela sai; o Voltar do Android
// fecha o que está por cima, volta uma tela e só então sai; o QR lido pelo app conecta com o computador; o backup e as
// curvas do equalizador vão pelo app; as barras do Android seguem o tema; e os atalhos e links abrem com o app já aberto.
//
// CAPTURAS=pasta guarda uma foto de cada etapa que falhar.

import { start, ok, PC, PHONE, COMPOSE } from './navegador.mjs';

import { canalSimulado } from './canal-simulado.mjs';
const canal = process.env.CANAL_SIMULADO === '1' && canalSimulado();
const t = await start({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
const local = async (ctx) => {
  if (canal) await canal(ctx);
  await ctx.addInitScript((port) => (window.__trilhaSync = { relays: [`ws://127.0.0.1:${port}/relay`], ice: [] }), t.port);
};
const app = async (ctx) => {
  await local(ctx);
  await ctx.addInitScript(() => {
    const A = (window.__app = { got: [], qr: '', salva: true });
    A.of = (t) => A.got.filter((m) => m.t === t);
    A.last = (t) => A.of(t).at(-1);
    A.say = (m) => window.trilhaApp.onmessage({ data: JSON.stringify(m) });
    window.trilhaApp = {
      postMessage(s) {
        const m = JSON.parse(s);
        m.at = performance.now();
        A.got.push(m);
        if (m.t === 'qr') setTimeout(() => A.say({ t: 'qr', n: m.n, texto: A.qr }), 20);
        if (m.t === 'salvar') setTimeout(() => A.say({ t: 'salvo', sim: A.salva }), 20);
      },
    };
  });
};

/* ---------- num navegador comum, nada muda ---------- */
const nav = await t.open('navegador', PHONE);
await nav.step('sem o app, a ponte não liga', async () => {
  const r = await nav.js(() => ({ on: V.nativo.on, ms: Object.prototype.toString.call(navigator.mediaSession), meta: /native code/.test(String(MediaMetadata)), pasta: typeof window.showDirectoryPicker, nome: V.sync.me.name }));
  ok(r.on === false && r.ms === '[object MediaSession]' && r.meta && !/app/.test(r.nome), JSON.stringify(r));
});
await nav.close();

/* ---------- dentro do app ---------- */
const inApp = (version) => ({ ...t.devices[PHONE], userAgent: `${t.devices[PHONE].userAgent} TrilhaAndroid/${version}` });
const g = await t.open('app', inApp('2.0'), app);
// Um segundo de silêncio: a música que o computador tem para mandar.
const wav = () => {
  const n = 8000;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(n, 24);
  b.writeUInt32LE(n * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  return b;
};
const say = (m) => g.js((m) => window.__app.say(m), m);
const back = async () => {
  const n = await g.js(() => window.__app.of('sair').length);
  await say({ t: 'voltar' });
  await g.p.waitForTimeout(450);
  return (await g.js(() => window.__app.of('sair').length)) > n; // true: a página pediu para sair
};

await g.step('sabe onde está: é um celular com o app, sem as perguntas do Chrome', async () => {
  const r = await g.js(() => ({ on: V.nativo.on, nome: V.sync.me.name, instalada: V.pwa.standalone(), rede: V.rede.state, pasta: V.lib.canLink() }));
  ok(r.on && r.nome === 'Celular (app)' && r.instalada && r.rede === 'ok' && !r.pasta, JSON.stringify(r));
});
await g.step('as barras do Android ficam da cor da tela', async () => {
  const cor = () => g.js(() => window.__app.last('cor'));
  const a = await cor();
  ok(a && a.escuro === true && a.fundo === '#0b0b0c', 'no escuro: ' + JSON.stringify(a));
  await g.p.emulateMedia({ colorScheme: 'light' });
  await g.until(() => window.__app.last('cor').escuro === false, null, 'mudar para o claro');
  const fundo = await g.js(() => getComputedStyle(document.body).backgroundColor);
  const c = await cor();
  ok(`rgb(${[1, 3, 5].map((i) => parseInt(c.fundo.slice(i, i + 2), 16)).join(', ')})` === fundo, `${c.fundo} e ${fundo}`);
  await g.p.emulateMedia({ colorScheme: 'dark' });
});
await g.step('conta ao app o que toca, com o nome e a capa de uma vez só', async () => {
  const album = await g.js(() => [...V.lib.albums.values()].find((a) => a.tracks.length >= 3).title);
  await g.album(album, 0);
  await g.playing();
  await g.until(() => window.__app.last('estado')?.tocando && window.__app.last('estado').dur > 0, null, 'contar que toca');
  const r = await g.js(() => {
    const A = window.__app;
    const tr = V.lib.tracks.get(V.player.current);
    return { faixas: A.of('faixa').map((f) => ({ ...f, capa: f.capa.slice(0, 4), n: f.capa.length })), titulo: tr.title, artista: V.lib.artistName(tr), album: tr.album, ordem: A.got.filter((m) => m.t === 'faixa' || m.t === 'estado').map((m) => m.t)[0] };
  });
  ok(r.faixas.length === 1, `${r.faixas.length} avisos para uma música: a notificação pisca`);
  const f = r.faixas[0];
  ok(f.titulo === r.titulo && f.artista === r.artista && f.album === r.album, JSON.stringify(r));
  ok(f.capa === '/9j/' && f.n > 1000, 'a capa não foi, ou não é um JPEG');
  ok(r.ordem === 'faixa', 'o estado chegou antes do nome');
});
await g.step('de uma música para a outra, não há uma "pausa" no meio', async () => {
  const antes = await g.js(() => ((window.__n = window.__app.got.length), V.player.current));
  await g.js(() => V.player.seek(V.player.duration() - 0.6)); // chega ao fim sozinha
  await g.until((id) => V.player.current !== id && V.player.isPlaying(), antes, 'passar para a próxima', COMPOSE);
  await g.p.waitForTimeout(900);
  const r = await g.js(() => window.__app.got.slice(window.__n).filter((m) => m.t === 'estado' || m.t === 'faixa').map((m) => (m.t === 'faixa' ? 'faixa' : m.tocando)));
  ok(!r.includes(false), 'a notificação piscou "pausada": ' + JSON.stringify(r));
  ok(r.filter((x) => x === 'faixa').length === 1, JSON.stringify(r));
});
await g.step('os botões da notificação e do fone mandam na página', async () => {
  const resp = await g.js(async () => {
    const A = window.__app;
    const at = performance.now();
    A.say({ t: 'acao', acao: 'pause', tempo: 0 });
    while (A.last('estado').tocando && performance.now() - at < 2000) await new Promise((r) => setTimeout(r, 5));
    return { ms: performance.now() - at, tocando: V.player.isPlaying() };
  });
  ok(!resp.tocando && resp.ms < 200, 'pausar demorou para aparecer: ' + JSON.stringify(resp));
  await say({ t: 'acao', acao: 'play', tempo: 0 });
  await g.until(() => V.player.isPlaying() && window.__app.last('estado').tocando, null, 'tocar de novo');
  await say({ t: 'acao', acao: 'seekto', tempo: 12 });
  await g.until(() => Math.abs(window.__app.last('estado').pos - 12) < 1.5 && Math.abs(V.player.time() - 12) < 2, null, 'pular para 12 s');
  const id = await g.js(() => V.player.current);
  await say({ t: 'acao', acao: 'nexttrack', tempo: 0 });
  await g.until((id) => V.player.current !== id && V.player.isPlaying(), id, 'ir para a próxima', COMPOSE);
  await say({ t: 'acao', acao: 'previoustrack', tempo: 0 });
  await g.until((id) => V.player.current === id && V.player.isPlaying(), id, 'voltar para a anterior', COMPOSE);
});
await g.step('uma capa trocada vai para a notificação; a mesma capa, não', async () => {
  await g.p.waitForTimeout(500);
  const n = await g.js(() => {
    const n = window.__app.of('faixa').length;
    for (let i = 0; i < 5; i++) V.emit('art'); // outras fotos chegando
    return n;
  });
  await g.p.waitForTimeout(500);
  ok((await g.js(() => window.__app.of('faixa').length)) === n, 'a mesma capa foi de novo');
  await g.js(async () => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    c.getContext('2d').fillRect(0, 0, 64, 64);
    const url = URL.createObjectURL(await new Promise((r) => c.toBlob(r, 'image/jpeg')));
    const m = navigator.mediaSession.metadata;
    navigator.mediaSession.metadata = new MediaMetadata({ title: m.title, artist: m.artist, album: m.album, artwork: [{ src: url }] });
  });
  await g.until((n) => window.__app.of('faixa').length === n + 1, n, 'mandar a capa nova');
  ok(await g.js(() => window.__app.last('faixa').capa.startsWith('/9j/')), 'sem a capa nova');
});

await g.step('o Voltar fecha um menu, um diálogo e a tela cheia do player, uma coisa por vez', async () => {
  await g.js(() => V.ui.go('curtidas'));
  await g.js(() => V.ui.go('ajustes'));
  await g.js(() => V.ui.openNp());
  await g.p.waitForTimeout(450);
  await g.js(() => void V.ui.dialog({ title: 'Um diálogo', body: '<p>oi</p>', actions: [{ label: 'Fechar' }] }));
  await g.p.waitForTimeout(250);
  const vis = () => g.js(() => ({ dlg: !!document.querySelector('#layer .dlg'), np: !document.getElementById('np').hidden, v: V.ui.route.v }));
  const a = await vis();
  ok(a.dlg && a.np, 'não abriu: ' + JSON.stringify(a));
  ok(!(await back()), 'pediu para sair com um diálogo aberto');
  const b = await vis();
  ok(!b.dlg && b.np, 'o diálogo não fechou, ou o player foi junto: ' + JSON.stringify(b));
  ok(!(await back()), 'pediu para sair com o player aberto');
  const c = await vis();
  ok(!c.np && c.v === 'ajustes', JSON.stringify(c));
  await g.js(() => V.ui.menu(document.querySelector('#view .set-go'), [{ label: 'Um', run() {} }, { label: 'Dois', run() {} }], 'Menu'));
  await g.p.waitForTimeout(250);
  ok(await g.js(() => !!document.querySelector('#layer .menu')), 'o menu não abriu');
  ok(!(await back()) && !(await g.js(() => !!document.querySelector('#layer .menu'))), 'o menu não fechou');
});
await g.step('sem nada por cima, o Voltar volta as telas e só então sai, sem parar a música', async () => {
  ok(!(await back()) && (await g.js(() => V.ui.route.v)) === 'curtidas', 'não voltou para Curtidas');
  let n = 0;
  while (!(await back()) && n < 6) n++;
  ok(n < 6, 'nunca pediu para sair');
  ok(await g.js(() => V.player.isPlaying()), 'a música parou');
});

await g.step('um atalho do ícone abre a tela pedida com o app já aberto', async () => {
  const base = `http://127.0.0.1:${t.port}/index.html`;
  await g.js((u) => V.nativo.open(u), base + '#retrospectiva');
  await g.until(() => V.ui.route.v === 'retrospectiva', null, 'abrir a Retrospectiva');
  await g.js((u) => V.nativo.open(u), base + '#curtidas');
  await g.until(() => V.ui.route.v === 'curtidas', null, 'abrir Curtidas');
});
await g.step('o backup é guardado pelo Android', async () => {
  const pede = () => g.js(() => V.plat.exportBackup());
  await pede();
  await g.toast('Backup salvo');
  const m = await g.js(() => window.__app.last('salvar'));
  ok(/^trilha-backup-\d{4}-\d\d-\d\d\.json$/.test(m.nome) && m.tipo === 'application/json' && JSON.parse(m.texto), JSON.stringify({ ...m, texto: 0 }));
  await g.js(() => (window.__app.salva = false));
  await pede();
  await g.toast('Download cancelado');
});

/* ---------- as curvas do equalizador, para outro app ---------- */
const CURVES = 'curva grave = +6 +4 +2 0 0 0 0 0 0 0\nMaré Alta | * | grave';
const file = async (g) => {
  await g.js((x) => V.eq.commit(V.curvas.lines(x), 'colar'), CURVES);
  await g.js(() => V.ui.go('equalizador'));
  await g.p.click('#ez-t-arquivo');
};
await g.step('o app 2.0 não sabe compartilhar um texto: o botão não aparece, e salvar vai pelo Android', async () => {
  await file(g);
  ok(!(await g.p.locator('[data-key="share"]').count()) && !(await g.js(() => 'share' in navigator)), 'o botão Compartilhar apareceu');
  await g.js(() => (window.__app.salva = true));
  await g.p.click('[data-key="save"]');
  await g.toast('Arquivo salvo');
  const m = await g.js(() => window.__app.last('salvar'));
  ok(/^trilha-equalizacoes-\d{4}-\d\d-\d\d\.txt$/.test(m.nome) && m.tipo === 'text/plain' && m.texto.includes('Maré Alta | * | grave'), JSON.stringify(m));
  await g.js(() => V.ui.go('inicio'));
});
const novo = await t.open('app 2.1', inApp('2.1'), app);
await novo.step('Compartilhar abre a lista de apps do Android, com o texto das curvas', async () => {
  await file(novo);
  // Com o terceiro botão a linha quebra: eles começam junto do texto, como nas outras linhas.
  const [text, button] = await novo.js(() => {
    const b = document.querySelector('[data-key="copy"]');
    return [b.closest('.set-row').firstElementChild, b].map((e) => Math.round(e.getBoundingClientRect().left));
  });
  ok(text === button, `os botões não acompanham o texto: ${button}, e o texto em ${text}`);
  await novo.p.click('[data-key="share"]');
  await novo.until(() => window.__app.of('compartilhar').length === 1, null, 'pedir a lista de apps');
  const m = await novo.js(() => window.__app.last('compartilhar'));
  ok(m.titulo === 'Equalizações da Trilha' && m.texto.includes('curva grave = +6 +4 +2 0') && m.texto.includes('Maré Alta | * | grave'), JSON.stringify(m));
  // Um texto que não cabe numa mensagem do Android não vai: seria o fim do app.
  const r = await novo.js(() => navigator.share({ title: 'x', text: 'y'.repeat(200001) }).then(() => 'foi', (e) => e.name));
  ok(r === 'DataError' && (await novo.js(() => window.__app.of('compartilhar').length)) === 1, 'texto grande demais: ' + r);
});
await novo.step('o serviço de recebimento só está disponível a partir do 2.2', async () => {
  for (const tela of [g, novo]) ok(await tela.js(() => !V.nativo.receiving), 'o app antigo recebeu uma função nova');
});
await novo.close();
// O número da ponte escrito na página, sem marca nenhuma no nome do navegador (o APK da Trilha 2.0).
const escrita = await t.open('app 2.0 novo', t.devices[PHONE], async (ctx) => {
  await ctx.addInitScript(() => (window.trilhaPonte = '2.2'));
  await app(ctx);
});
await escrita.step('o que o app sabe fazer vem escrito na página, e não no nome do navegador', async () => {
  const r = await escrita.js(() => ({ recebe: typeof V.nativo.receiving, envia: typeof navigator.share, ua: navigator.userAgent }));
  ok(r.recebe === 'function' && r.envia === 'function' && !/trilha/i.test(r.ua), JSON.stringify(r));
});
await escrita.close();
// A ponte 2.5 (o APK da Trilha 2.8.7) não deixa a página congelar com músicas passando. A tela só promete isso nela.
for (const [ponte, segura] of [['2.2', false], ['2.5', true]]) {
  const fora = await t.open(`ponte ${ponte}`, t.devices[PHONE], async (ctx) => {
    await ctx.addInitScript((n) => (window.trilhaPonte = n), ponte);
    await app(ctx);
  });
  await fora.step(segura ? 'sair da tela no meio de uma transferência: pode' : 'sair da tela no meio de uma transferência: só com uma música tocando', async () => {
    ok((await fora.js(() => !!V.nativo.keeps)) === segura, 'V.nativo.keeps');
    await fora.js(() => V.nativo.receiving(true, { envia: true, n: 3, total: 20 }));
    const m = await fora.js(() => window.__app.last('recebendo'));
    ok(m.ativo === true && m.envia === true && m.n === 3 && m.total === 20, JSON.stringify(m));
    await fora.js(() => {
      const p = { id: 'x', name: 'Computador', session: { recv: { n: 3, total: 20, bytes: 3, totalBytes: 20 }, sent: { n: 0, total: 0, bytes: 0, totalBytes: 0 } } };
      V.sync.list = () => [p];
      V.sync.ui.progress();
    });
    await fora.until(() => !document.getElementById('sync-progress').hidden, null, 'a porcentagem aparecer');
    await fora.p.click('#sync-progress');
    const texto = await fora.until(() => document.querySelector('.sync-detail .pair-note')?.textContent, null, 'abrir a transferência').then(() => fora.js(() => document.querySelector('.sync-detail .pair-note').textContent));
    ok(segura ? /^Você pode mudar de app/.test(texto) : /deixe uma música tocando/.test(texto), texto);
  });
  await fora.close();
}

/* ---------- o QR do computador, lido pelo app ---------- */
const pc = await t.open('computador', PC, local);
await g.step('o QR lido pela câmera conecta com o computador e pergunta o que trazer', async () => {
  await pc.p.setInputFiles('#in-files', [{ name: 'Uma música.wav', mimeType: 'audio/wav', buffer: wav() }]);
  await pc.until(() => !V.lib.importing && [...V.lib.tracks.values()].some((x) => x.src === 'blob'), null, 'importar no computador');
  const url = await pc.js(async () => (window.__inv = await V.sync.invite()).url);
  await g.js(() => (window.__app.qr = 'https://exemplo.com/outro-codigo'));
  await g.js(() => void V.devices.scan());
  await g.until(() => /não é da Trilha/.test(document.querySelector('.pair-st')?.textContent || ''), null, 'avisar que o código é outro', 12000);
  const q = await g.js(() => {
    const m = window.__app.last('qr');
    return { w: m.w, h: m.h, bytes: atob(m.luz).length };
  });
  ok(q.bytes === q.w * q.h && Math.max(q.w, q.h) <= 800, 'o quadro chegou errado: ' + JSON.stringify(q));
  await g.js((u) => (window.__app.qr = u), url);
  await g.until(() => /Quais músicas trazer/.test(document.getElementById('layer').textContent), null, 'perguntar quais músicas trazer', 25000);
  ok(await g.js(() => V.sync.list().length === 1), 'não conectou');
});
await pc.step('o computador mostra qual das Trilhas do celular é', async () => {
  await pc.until(() => V.sync.list().some((p) => p.name === 'Celular (app)'), null, 'mostrar “Celular (app)”', 15000);
});
await pc.close();

await g.step('se a lista continua, a notificação passa à próxima música pausada', async () => {
  await g.js(() => V.ui.closeDialogs());
  const [a, b] = await g.js(() => {
    const P = V.player;
    const ids = [P.current, [...V.lib.tracks.keys()].find((id) => id !== P.current)];
    P.clearQueue();
    P.playContext(ids, 0);
    return ids;
  });
  await g.playing();
  await g.js((id) => V.lib.removeTracks([id]), a);
  await g.until((id) => V.player.current === id && !V.player.isPlaying() &&
    window.__app.last('faixa')?.titulo === V.lib.tracks.get(id).title && !window.__app.last('estado')?.tocando,
    b, 'mostrar a próxima música pausada', COMPOSE);
});
await g.step('sem música carregada, a notificação sai', async () => {
  const antes = await g.js(() => window.__app.of('nada').length);
  await g.js(() => V.lib.removeTracks([V.player.current]));
  await g.until((n) => !V.player.current && window.__app.of('nada').length > n, antes, 'avisar que não há música');
  await g.p.waitForTimeout(800);
  const r = await g.js(() => window.__app.got.slice(window.__app.got.findLastIndex((m) => m.t === 'nada') + 1).filter((m) => m.t === 'estado' || m.t === 'faixa'));
  ok(!r.length, 'depois do "nada" ainda chegou ' + JSON.stringify(r.map((m) => m.t)));
});

await t.done();
