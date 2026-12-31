// Os arquivos que entram são conferidos depois (2.8.6): a pasta grande entra sem ser lida inteira, e nada se perde nem dobra
// entre dois aparelhos enquanto a conferência não termina, nem se a Trilha fechar no meio dela.
//
//   node tests/conferencia.mjs              um minuto, com a conexão direta de verdade entre as duas páginas
import { start, ok, PC, PHONE } from './navegador.mjs';
const t = await start({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });

// Músicas de 1,6 MB. Com teste-segura, ninguém consegue ler um arquivo delas inteiro: a conferência fica parada no meio.
const prepare = (ctx) => ctx.addInitScript(() => {
  const real = Blob.prototype.arrayBuffer;
  Blob.prototype.arrayBuffer = async function () {
    if (this.size > 1e6) window.lidos = (window.lidos || 0) + 1;
    while (this.size > 1e6 && sessionStorage.getItem('teste-segura')) await new Promise((r) => setTimeout(r, 50));
    return real.call(this);
  };
  window.musica = (n, name) => {
    const [rate, len] = [44100, 800000];
    const d = new DataView(new ArrayBuffer(44 + len * 2));
    const w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); d.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, len * 2, true);
    for (let i = 0; i < len; i += 7) d.setInt16(44 + i * 2, Math.sin((i / rate) * (200 + n * 11) * 6.2832) * 6000, true);
    return new File([d.buffer], name, { type: 'audio/wav', lastModified: 1700000000000 + n });
  };
  window.nome = (id) => V.lib.find(id)?.title;
  window.acha = (n) => [...V.lib.tracks.values()].find((x) => x.title === n);
});
const pc = await t.open('computador', PC, prepare);
const cel = await t.open('celular', PHONE, prepare);
const LISTA = ['Um', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito'];
const quieto = (g) => g.until(() => V.sync.list()[0]?.synced > 0 && !V.sync.list()[0].session, null, 'a sincronização terminar', 60000);

await cel.step('tem três músicas dele, e os dois se conectam', async () => {
  await cel.js((L) => V.lib.importEntries(L.slice(0, 3).map((n, i) => ({ path: `Baixadas/${n}.wav`, file: musica(i, n + '.wav') }))), LISTA);
  await cel.js(async () => { await V.lib.checkFiles(); V.sync.ui.ask = async () => 'tudo'; });
  await pc.js(async () => { V.sync.ui.ask = async () => 'tudo'; window.convite = await V.sync.invite(); });
  const q = await pc.js(() => convite.url.split('#parear=')[1]);
  await cel.js((q) => V.sync.join(q), q);
  await quieto(pc);
  await quieto(cel);
  await pc.until((n) => V.lib.tracks.size === n && !V.lib.late, 3, 'as três do celular chegarem ao computador', 60000);
});

await pc.step('a pasta entra sem ser lida inteira; a curtida e a playlist feitas nela esperam a conferência', async () => {
  await pc.js(() => (sessionStorage.setItem('teste-segura', '1'), (window.lidos = 0)));
  const r = await pc.js(async (L) => {
    const job = await V.lib.importEntries(L.map((n, i) => ({ path: `Música/Lia/Cais/0${i + 1} ${n} do mar.wav`, file: musica(i + 20, `0${i + 1} ${n} do mar.wav`) })));
    return [job.added, V.lib.late, window.lidos];
  }, LISTA);
  ok(r.join() === '8,8,0', 'entraram, por conferir, lidas inteiras: ' + r);
  await pc.js(() => {
    const id = (n) => acha(n + ' do mar').id;
    V.lib.toggleLike(id('Dois'));
    window.lista = V.lib.createPlaylist('Do mar', [id('Dois'), id('Sete'), id('Um')]).id;
    sessionStorage.setItem('lista', window.lista);
  });
  await pc.p.waitForTimeout(6000);
  ok((await pc.js(() => V.lib.late)) === 8, 'a conferência devia estar parada no teste');
  ok((await cel.js(() => V.lib.tracks.size)) === 3, 'nada devia ter passado: ' + (await cel.js(() => V.lib.tracks.size)));
});

await pc.step('a Trilha fecha no meio e abre de novo: a conferência continua, e tudo chega uma vez só', async () => {
  await pc.p.reload();
  await pc.p.waitForSelector('html.ready', { timeout: 20000 });
  await pc.js(() => (V.sync.ui.ask = async () => 'tudo'));
  ok((await pc.js(() => V.lib.late)) === 8, 'as oito deviam continuar por conferir');
  await pc.js(() => sessionStorage.removeItem('teste-segura'));
  await pc.until(() => !V.lib.late, null, 'a conferência terminar', 20000);
  const lista = await pc.js(() => sessionStorage.getItem('lista'));
  await cel.until((id) => V.lib.tracks.size === 11 && V.lib.playlists.get(id)?.ids.every((x) => V.lib.tracks.has(x)), lista, 'as oito e a playlist chegarem ao celular', 90000);
  await quieto(cel);
  const r = await cel.js((id) => [V.lib.tracks.size, V.lib.spare.size, V.lib.playlists.get(id).ids.map(nome).join(), acha('Dois do mar').liked > 0, [...V.lib.tracks.values()].filter((x) => x.liked).length], lista);
  ok(r.join('|') === '11|0|Dois do mar,Sete do mar,Um do mar|true|1', 'no celular: ' + r.join('|'));
});

await cel.step('os mesmos arquivos entram também no celular: ninguém os baixa de novo, e a curtida de lá volta', async () => {
  await cel.js(() => sessionStorage.setItem('teste-segura', '1'));
  // As que o computador vai ter com outro nome: o celular tem as dele, por conferir.
  await cel.js((L) => V.lib.importEntries(L.slice(0, 4).map((n, i) => ({ path: `Festa/${n} da festa.wav`, file: musica(i + 40, `${n} da festa.wav`) }))), LISTA);
  await pc.js((L) => V.lib.importEntries(L.slice(0, 4).map((n, i) => ({ path: `Música/Festas/0${i + 1} ${n} na praia.wav`, file: musica(i + 40, `0${i + 1} ${n} na praia.wav`) }))), LISTA);
  await pc.js(() => { V.lib.toggleLike(acha('Um na praia').id); V.devices.syncNow(V.sync.pairs[0].id); });
  await pc.until(() => !V.lib.late, null, 'a conferência do computador', 20000);
  await cel.p.waitForTimeout(8000);
  const meio = await cel.js(() => V.lib.tracks.size);
  ok(meio === 15, 'no meio da conferência o celular não devia baixar as mesmas: ' + meio);
  await cel.js(() => sessionStorage.removeItem('teste-segura'));
  await cel.until(() => !V.lib.late, null, 'a conferência do celular', 20000);
  await cel.js(() => V.devices.syncNow(V.sync.pairs[0].id));
  await cel.until(() => acha('Um da festa')?.liked > 0, null, 'a curtida do computador valer na música daqui', 60000);
  await quieto(cel);
  await quieto(pc);
  const r = [await cel.js(() => [V.lib.tracks.size, V.lib.spare.size].join()), await pc.js(() => [V.lib.tracks.size, V.lib.spare.size].join())];
  ok(r.join('|') === '15,0|15,0', 'celular e computador: ' + r.join('|'));
});
await pc.close();
await cel.close();

// No app de Android, as músicas vêm em mais de uma conversa: as conferidas primeiro, as outras em seguida. Fora da tela, o Android
// só deixa manter o serviço que segura o app, e não ligá-lo de novo: ele tem que durar de uma conversa para a outra (2.8.7).
const casa = await t.open('computador com pasta nova', PC, prepare);
const app = await t.open('app de Android', PHONE, async (ctx) => {
  await prepare(ctx);
  await ctx.addInitScript(() => {
    window.trilhaPonte = '2.5';
    window.sinais = [];
    window.trilhaApp = { postMessage: (s) => { const m = JSON.parse(s); if (m.t === 'recebendo') window.sinais.push(m.ativo); } };
  });
});
await app.step('o serviço do app dura até a última música, também com o computador ainda conferindo as dele', async () => {
  const entra = (de, ate) => casa.js(([de, ate, L]) => V.lib.importEntries(L.slice(de, ate).map((n, i) => ({ path: `Música/${n} da serra.wav`, file: musica(de + i + 60, `${n} da serra.wav`) }))), [de, ate, LISTA]);
  await entra(0, 3);
  await casa.js(() => V.lib.checkFiles());
  await casa.until(() => !V.lib.late, null, 'as três primeiras conferidas', 20000);
  await casa.js(() => sessionStorage.setItem('teste-segura', '1'));
  await entra(3, 8);
  await app.js(() => (V.sync.ui.ask = async () => 'tudo'));
  const q = await casa.js(async () => (window.convite = await V.sync.invite()).url.split('#parear=')[1]);
  await app.js((q) => V.sync.join(q), q);
  await app.until(() => V.lib.tracks.size === 3 && !V.sync.list()[0].session, null, 'as três primeiras chegarem', 60000);
  ok(await app.js(() => window.sinais.at(-1) === true && !window.sinais.includes(false)), 'o serviço parou com cinco músicas por vir');
  await casa.js(() => sessionStorage.removeItem('teste-segura'));
  await app.until(() => V.lib.tracks.size === 8, null, 'as outras cinco chegarem', 90000);
  await app.until(() => window.sinais.at(-1) === false, null, 'o serviço parar no fim', 10000);
  ok((await app.js(() => window.sinais.filter((x) => !x).length)) === 1, 'o serviço foi desligado mais de uma vez');
});
await casa.close();
await app.close();

// Quem adiciona uma pasta grande e já conecta o celular: a pergunta "Quais músicas trazer?" conta também com as que faltam conferir.
// Sem isso, a lista chegava vazia, e ele passava a trazer tudo sem perguntar.
for (const [nome, prontas, frase, opcao] of [
  ['nenhuma conferida', 0, 'ainda está conferindo 5 músicas novas, que podem vir em seguida.', 'Até 5 músicas, '],
  ['duas já conferidas', 2, 'tem 2 músicas que não estão aqui e ainda está conferindo outras 5, que podem vir em seguida.', 'Até 7 músicas, '],
]) {
  const pc = await t.open('computador novo', PC, prepare);
  const cel = await t.open('celular novo', PHONE, prepare);
  await cel.step(`conecta no meio da conferência, com ${nome}: pergunta o que trazer, com o total certo, e tudo vem`, async () => {
    const add = (de, n) => pc.js(([L, de, n]) => V.lib.importEntries(L.slice(de, de + n).map((x, i) => ({ path: `Música/Rio/0${de + i + 1} ${x}.wav`, file: musica(de + i + 60, `0${de + i + 1} ${x}.wav`) }))), [LISTA, de, n]);
    if (prontas) await add(0, prontas);
    await pc.js(() => V.lib.checkFiles());
    await pc.js(() => sessionStorage.setItem('teste-segura', '1'));
    await add(prontas, 5);
    ok((await pc.js(() => V.lib.late)) === 5, 'cinco deviam estar por conferir');
    const q = await pc.js(async () => (await V.sync.invite()).url.split('#parear=')[1]);
    await cel.js((q) => V.sync.join(q), q);
    await cel.p.waitForSelector('.dlg h2:has-text("Quais músicas trazer?")', { timeout: 40000 });
    const r = await cel.js(() => { const d = document.querySelector('.dlg:has([data-choice])'); return [d.querySelector('p').textContent, d.querySelector('[data-choice="tudo"] span').textContent]; });
    ok(r[0].includes(frase) && r[1].startsWith(opcao), 'a pergunta: ' + r.join(' / '));
    await cel.p.click('.dlg [data-choice="tudo"]');
    await cel.until((n) => V.lib.tracks.size === (n || V.lib.tracks.size) && V.sync.list()[0].rule === 'tudo' && !V.sync.list()[0].session, prontas, 'vir o que já estava conferido', 60000);
    await pc.js(() => sessionStorage.removeItem('teste-segura'));
    await cel.until((n) => [...V.lib.tracks.values()].filter((x) => x.src !== 'demo').length === n, prontas + 5, 'vir o resto depois da conferência', 120000);
    ok((await cel.js(() => V.lib.spare.size)) === 0, 'nenhuma dobrada');
  });
  await pc.close();
  await cel.close();
}
await t.done();
