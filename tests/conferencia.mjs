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
await t.done();
