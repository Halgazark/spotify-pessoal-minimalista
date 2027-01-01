// Testes da sincronização entre aparelhos (js/sync.js), sem navegador: dois aparelhos simulados
// (computador e celular), cada um com a sua biblioteca, diário e banco em memória, trocando o estado
// completo e as operações como fariam pela rede.
// Uso: node tests/sync.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

process.env.TZ = 'America/Sao_Paulo';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = ['js/util.js', 'js/store.js', 'js/library.js', 'js/repetidas.js', 'js/retro.js', 'js/nostr.js', 'js/rede.js', 'js/sync.js', 'js/curvas.js', 'js/equalizador.js'];
// CELULAR ou COMPUTADOR=pasta: esse aparelho roda a versão que está nela, para conferir uma versão nova com a de antes.
const from = (name) => process.env[name.toUpperCase()] || root;

let fails = 0;
let checks = 0;
const eq = (got, want, label) => {
  checks++;
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g !== w) {
    fails++;
    console.log(`✗ ${label}\n    obtido:   ${g && g.slice(0, 500)}\n    esperado: ${w && w.slice(0, 500)}`);
  }
};

// Um aparelho: um contexto separado, com as mesmas peças do navegador que os módulos usam. more: outros módulos.
async function device(name, more = []) {
  const ctx = {
    console, setTimeout, clearTimeout, setInterval, clearInterval, TextEncoder, TextDecoder, Blob, Response, CompressionStream, DecompressionStream, EventTarget, CustomEvent, btoa, atob, URL, structuredClone,
    crypto: globalThis.crypto,
    navigator: { userAgent: name },
    location: { protocol: 'https:', origin: 'https://trilha.test', pathname: '/' },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const [f, src] of [...FILES, ...more].map((f) => [f, fs.readFileSync(path.join(from(name), f), 'utf8')])) {
    if (f === 'js/curvas.js') Object.assign(ctx.V, { player: { current: null }, som: { use: false, set() {}, start() {} } }); // o equalizador, sem som
    vm.runInContext(src, ctx, { filename: f });
  }
  const V = ctx.V;
  await V.store.init();
  V.sync._t.setMe({ id: { computador: 'aaaa000000000001', celular: 'bbbb000000000002' }[name] || 'cccc000000000003', name });
  V.sync._t.ready = true;
  return V;
}
const T = (V, o) => {
  const L = V.lib;
  const t = { src: 'blob', artists: [], album: '', albumArtist: '', year: 0, track: 0, disc: 0, genre: '', duration: 200, plays: 0, lastPlayed: 0, liked: 0, added: 1, cover: null, lyr: 0, ...o };
  t.name = t.name || t.path.split('/').pop();
  t.artists = L.creditsOf(t.artists, t.title);
  L.tracks.set(t.id, t);
  V.store.put('tracks', t);
  return t;
};
const pairOf = (id, peer) => ({ id, k: 'x', peer: { id: peer, name: peer }, rule: 'tudo', created: 1, seen: 0, synced: 0, syncedLib: '', peerLib: '', need: true, more: false, ack: 0, got: 0, boxAt: 0 });
// Recebe as operações que o outro aparelho ainda não confirmou (como no recado pelos relays).
async function deliver(from, to, toPair, fromPair) {
  const ops = from.sync._t.log.filter((e) => e.seq > fromPair.ack && e.skip !== fromPair.id).map((e) => [e.seq, e.op]);
  const fx = to.sync._t.newFx();
  await to.sync._t.applyOps(toPair, ops, fx);
  await to.sync._t.finish(toPair, fx);
  fromPair.ack = toPair.got; // confirmação
  return ops.length;
}
const flush = () => new Promise((r) => setTimeout(r, 30));
const day = (d, h = 12) => new Date(2026, 11, d, h).getTime();

/* ---------- cifra e chaves ---------- */
{
  const V = await device('computador');
  const S = V.sync._t;
  const k2 = crypto.getRandomValues(new Uint8Array(32));
  const a = await S.pairKeys(k2);
  const b = await S.pairKeys(Uint8Array.from(k2));
  eq([a.keys.pub, a.id, await a.d('x')], [b.keys.pub, b.id, await b.d('x')], 'mesmo segredo, mesmas chaves (os dois lados derivam igual)');
  const c = await S.pairKeys(crypto.getRandomValues(new Uint8Array(32)));
  eq(a.keys.pub !== c.keys.pub && a.id !== c.id, true, 'segredo diferente, chaves diferentes');
  eq((await a.d('aparelho-1')) !== (await a.d('aparelho-2')), true, 'etiqueta d diferente por aparelho');
  const big = { ops: Array.from({ length: 300 }, (_, i) => ({ k: 'l', id: 't' + i, ti: 'Música ' + i, ar: ['Artista'], at: 1e12 + i })) };
  const box = await S.seal(a.aes, big, 'box');
  eq(await S.open(a.aes, box, 'box'), big, 'cifra e decifra (comprimido)');
  eq(box.length < JSON.stringify(big).length / 3, true, 'recado comprimido antes de cifrar');
  eq(await S.open(a.aes, box, 'live'), null, 'recado de um tipo não abre como outro');
  eq(await S.open(c.aes, box, 'box'), null, 'outra chave não abre');
  const bad = box.slice(0, 40) + (box[40] === 'A' ? 'B' : 'A') + box.slice(41);
  eq(await S.open(a.aes, bad, 'box'), null, 'recado alterado não abre');
  eq(await S.open(a.aes, await S.seal(a.aes, { t: 'hi' }, 'live'), 'live'), { t: 'hi' }, 'recado curto (sem compressão)');
  const q = crypto.getRandomValues(new Uint8Array(16));
  eq([...S.unb64url(S.b64url(q))], [...q], 'base64url do código do QR');
  eq(/^[A-Za-z0-9_-]{22}$/.test(S.b64url(q)), true, 'código do QR com 22 caracteres seguros para link');
  const st = await S.pack({ a: 'x'.repeat(5000) });
  eq(await S.unpack(st.bytes, st.z), { a: 'x'.repeat(5000) }, 'estado empacotado e desempacotado');
}

/* ---------- assinatura (BIP-340) e eventos (NIP-01) ---------- */
{
  const V = await device('computador');
  const N = V.nostr;
  // Os 8 vetores de assinatura do BIP-340 (os que têm chave secreta), copiados de
  // https://github.com/bitcoin/bips/blob/master/bip-0340/test-vectors.csv
  // [número, chave secreta, chave pública, aux_rand, mensagem, assinatura]
  const VEC = [
    [0, '0000000000000000000000000000000000000000000000000000000000000003', 'F9308A019258C31049344F85F89D5229B531C845836F99B08601F113BCE036F9', '0000000000000000000000000000000000000000000000000000000000000000', '0000000000000000000000000000000000000000000000000000000000000000', 'E907831F80848D1069A5371B402410364BDF1C5F8307B0084C55F1CE2DCA821525F66A4A85EA8B71E482A74F382D2CE5EBEEE8FDB2172F477DF4900D310536C0'],
    [1, 'B7E151628AED2A6ABF7158809CF4F3C762E7160F38B4DA56A784D9045190CFEF', 'DFF1D77F2A671C5F36183726DB2341BE58FEAE1DA2DECED843240F7B502BA659', '0000000000000000000000000000000000000000000000000000000000000001', '243F6A8885A308D313198A2E03707344A4093822299F31D0082EFA98EC4E6C89', '6896BD60EEAE296DB48A229FF71DFE071BDE413E6D43F917DC8DCF8C78DE33418906D11AC976ABCCB20B091292BFF4EA897EFCB639EA871CFA95F6DE339E4B0A'],
    [2, 'C90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B14E5C9', 'DD308AFEC5777E13121FA72B9CC1B7CC0139715309B086C960E18FD969774EB8', 'C87AA53824B4D7AE2EB035A2B5BBBCCC080E76CDC6D1692C4B0B62D798E6D906', '7E2D58D8B3BCDF1ABADEC7829054F90DDA9805AAB56C77333024B9D0A508B75C', '5831AAEED7B44BB74E5EAB94BA9D4294C49BCF2A60728D8B4C200F50DD313C1BAB745879A5AD954A72C45A91C3A51D3C7ADEA98D82F8481E0E1E03674A6F3FB7'],
    [3, '0B432B2677937381AEF05BB02A66ECD012773062CF3FA2549E44F58ED2401710', '25D1DFF95105F5253C4022F628A996AD3A0D95FBF21D468A1B33F8C160D8F517', 'FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF', 'FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF', '7EB0509757E246F19449885651611CB965ECC1A187DD51B64FDA1EDC9637D5EC97582B9CB13DB3933705B32BA982AF5AF25FD78881EBB32771FC5922EFC66EA3'],
    [15, '0340034003400340034003400340034003400340034003400340034003400340', '778CAA53B4393AC467774D09497A87224BF9FAB6F6E68B23086497324D6FD117', '0000000000000000000000000000000000000000000000000000000000000000', '', '71535DB165ECD9FBBC046E5FFAEA61186BB6AD436732FCCC25291A55895464CF6069CE26BF03466228F19A3A62DB8A649F2D560FAC652827D1AF0574E427AB63'],
    [16, '0340034003400340034003400340034003400340034003400340034003400340', '778CAA53B4393AC467774D09497A87224BF9FAB6F6E68B23086497324D6FD117', '0000000000000000000000000000000000000000000000000000000000000000', '11', '08A20A0AFEF64124649232E0693C583AB1B9934AE63B4C3511F3AE1134C6A303EA3173BFEA6683BD101FA5AA5DBC1996FE7CACFC5A577D33EC14564CEC2BACBF'],
    [17, '0340034003400340034003400340034003400340034003400340034003400340', '778CAA53B4393AC467774D09497A87224BF9FAB6F6E68B23086497324D6FD117', '0000000000000000000000000000000000000000000000000000000000000000', '0102030405060708090A0B0C0D0E0F1011', '5130F39A4059B43BC7CAC09A19ECE52B5D8699D1A71E3C52DA9AFDB6B50AC370C4A482B77BF960F8681540E25B6771ECE1E5A37FD80E5A51897C5566A97EA5A5'],
    [18, '0340034003400340034003400340034003400340034003400340034003400340', '778CAA53B4393AC467774D09497A87224BF9FAB6F6E68B23086497324D6FD117', '0000000000000000000000000000000000000000000000000000000000000000', '99'.repeat(100), '403B12B0D8555A344175EA7EC746566303321E5DBFA8BE6F091635163ECA79A8585ED3E3170807E7C03B720FC54C7B23897FCBA0E9D0B4A06894CFD249F22367'],
  ];
  for (const [i, sk, pk, aux, msg, sig] of VEC) {
    const got = [N.publicKey(N.unhex(sk)), N.hex(await N.sign(N.unhex(sk), N.unhex(msg), N.unhex(aux)))];
    eq(got, [pk.toLowerCase(), sig.toLowerCase()], `BIP-340, vetor ${i}: chave pública e assinatura`);
  }
  const key = await N.keys(new Uint8Array(32).fill(7));
  eq((await N.keys(new Uint8Array(32).fill(7))).pub, key.pub, 'a mesma semente dá as mesmas chaves');
  const tags = [['d', 'abc']];
  const ev = await N.event(key, 30078, tags, 'texto cifrado', 1700000000);
  const id = createHash('sha256').update(JSON.stringify([0, key.pub, 1700000000, 30078, tags, 'texto cifrado'])).digest('hex');
  eq([ev.id, ev.pubkey, ev.created_at, ev.kind, /^[0-9a-f]{128}$/.test(ev.sig)], [id, key.pub, 1700000000, 30078, true], 'evento (NIP-01): id = SHA-256 da serialização, assinatura de 64 bytes');
}

/* ---------- operações locais ---------- */
const pc = await device('computador');
const cel = await device('celular');
const PC = pc.sync._t;
const CEL = cel.sync._t;
const pPC = pairOf('par1', 'bbbb000000000002'); // o par visto do computador
const pCEL = pairOf('par1', 'aaaa000000000001'); // o par visto do celular
pCEL.rule = undefined;
PC.setPairs([pPC]);
CEL.setPairs([pCEL]);
// Sem pares, nada vira operação.
{
  const V = await device('computador');
  T(V, { id: 'tz', title: 'Zero', path: 'z.mp3', size: 10 });
  V.lib.toggleLike('tz');
  eq(V.sync._t.log.length, 0, 'sem aparelho conectado, curtir não gera operação');
}

const Lp = pc.lib;
T(pc, { id: 't1', title: 'Manhã', artists: ['Maré Alta'], album: 'Faróis', path: 'Música/Maré Alta/Faróis/01 Manhã.mp3', size: 1001, plays: 5, lastPlayed: day(10), cover: 'c1' });
T(pc, { id: 't2', title: 'Farol', artists: ['Maré Alta'], album: 'Faróis', path: 'Música/Maré Alta/Faróis/02 Farol.flac', size: 2002, plays: 1, lastPlayed: day(11) });
T(pc, { id: 't3', title: 'Chuva', artists: ['Trio Garoa'], album: 'Café', path: 'Música/Trio Garoa/Café/01 Chuva.mp3', size: 3003, liked: day(1), likedAt: day(1) });
T(pc, { id: 't4', title: 'Vinheta', artists: ['Banda'], path: 'Música/Banda/vinheta.mp3', size: 404, src: 'handle', rootId: 'r1' });
T(pc, { id: 'demo-1', title: 'Exemplo', artists: ['Demo'], path: 'demo/1.mp3', size: 5, src: 'demo' });
Lp.rebuild();
// Diário do computador: 3 das 5 escutas de t1 e a de t2 estão no diário (2 são de antes dele).
await pc.retro.importData([
  { id: 't1', at: day(8), s: 200, ti: 'Manhã', ar: ['Maré Alta'], al: 'Faróis' },
  { id: 't1', at: day(9), s: 180, ti: 'Manhã', ar: ['Maré Alta'], al: 'Faróis' },
  { id: 't1', at: day(10), s: 200, ti: 'Manhã', ar: ['Maré Alta'], al: 'Faróis' },
  { id: 't2', at: day(11), s: 100, ti: 'Farol', ar: ['Maré Alta'], al: 'Faróis' },
]);
Lp.history = [
  { id: 't2', at: day(11), src: { type: 'album', id: 'a1', name: 'Faróis' } },
  { id: 't1', at: day(10), src: null },
];
const pl = Lp.createPlaylist('Para correr', ['t1', 't3']);
eq(PC.log.map((e) => e.op.k), ['pl'], 'criar playlist vira operação');
Lp.toggleLike('t2');
const lk = PC.log[PC.log.length - 1].op;
eq([lk.k, lk.id, lk.key, lk.v > 0, lk.t > 0], ['lk', 't2', PC.tkey(Lp.any('t2')), true, true], 'curtir vira operação com a chave do arquivo');
Lp.toggleLike('demo-1');
eq(PC.log.length, 2, 'curtir um exemplo não vai para o outro aparelho');
Lp.toggleLike('demo-1');

/* ---------- primeira conexão: estado completo ---------- */
const stPC = await PC.buildState(pPC);
eq(stPC.listens.length, 4, 'estado leva o diário inteiro');
eq(stPC.likes.map((x) => x[0]).sort(), ['t2', 't3'], 'estado leva as curtidas (sem exemplos)');
eq(stPC.ops.length, 2, 'estado leva as operações ainda não confirmadas');
await CEL.mergeState(pCEL, stPC);
eq(cel.retro.log.length, 4, 'celular recebe o diário do computador');
eq(cel.lib.history.map((h) => h.id), ['t2', 't1'], 'celular recebe as tocadas recentemente');
eq(cel.lib.history[0].src, { type: 'album', id: 'a1', name: 'Faróis' }, 'com o contexto de onde tocou');
eq([...cel.lib.playlists.values()].map((p) => [p.id, p.name, p.ids, p.updated]), [[pl.id, 'Para correr', ['t1', 't3'], pl.updated]], 'celular recebe a playlist com a mesma data de mudança');
eq(pCEL.got, PC.seq, 'operações do estado contam como recebidas');
// Manifesto: só as músicas daqui (cópia ou pasta), sem exemplos.
const man = PC.manifest(pPC);
eq(man.map((x) => x[0]).sort(), ['t1', 't2', 't3', 't4'], 'manifesto oferece cópias e pastas vinculadas, sem exemplos');
// O que o celular quer, por regra.
const sess = { man, files: [], up: new Set(), peerLikes: new Set(stPC.likes.filter((x) => x[2]).map((x) => x[0])) };
eq(CEL.wanted(sess, 'curtidas').list.map((x) => x.id).sort(), ['t1', 't2', 't3'], 'regra "curtidas": curtidas e playlists');
eq(CEL.wanted(sess, 'tudo').list.length, 4, 'regra "tudo": todas');
eq(CEL.wanted(sess, 'nada').list.length, 0, 'regra "nada": nenhuma');
eq(CEL.wanted(sess, 'tudo').all, { n: 4, bytes: 1001 + 2002 + 3003 + 404 }, 'resumo com quantidade e tamanho');

// Músicas chegando: plays = os de antes do diário + as escutas do diário (já juntado).
const fakeS = { pair: pCEL, recv: { n: 0, miss: 0, bytes: 0 }, result: {}, counts: null, countsN: -1 };
const send = async (t) => {
  const { src, rootId, from, plays, lastPlayed, ...rec } = t;
  const n = pc.retro.log.filter((e) => e.id === t.id).length;
  rec.extra = Math.max(0, plays - n);
  rec.lastPlayed = lastPlayed;
  const bytes = new Uint8Array(t.size);
  await CEL.takeTrack(fakeS, { rec, lyr: t.id === 't1' ? '[00:01.00]Bom dia\n[00:05.00]Sol\n[00:09.00]Mar' : null, mime: 'audio/mpeg', bytes: t.size }, [bytes.buffer], t.size);
};
for (const id of ['t1', 't2', 't3', 't4']) await send(Lp.tracks.get(id));
const Lc = cel.lib;
eq(['t1', 't2', 't3', 't4'].map((id) => Lc.tracks.get(id).plays), [5, 1, 0, 0], 'plays iguais aos do computador (com as escutas de antes do diário)');
eq(['t1', 't2', 't3', 't4'].map((id) => [Lc.tracks.get(id).src, Lc.tracks.get(id).from]), [['blob', 'par1'], ['blob', 'par1'], ['blob', 'par1'], ['blob', 'par1']], 'cópias guardadas no celular, marcadas com o par de origem');
eq([Lc.tracks.get('t2').liked > 0, Lc.tracks.get('t3').liked], [true, day(1)], 'curtidas vêm junto');
eq(Lc.tracks.get('t1').lyr, 2, 'letra sincronizada vem junto');
eq((await cel.store.get('media', 't1')).blob.size, 1001, 'áudio guardado inteiro');
eq('rootId' in Lc.tracks.get('t4'), false, 'cópia não leva a pasta vinculada do computador');
await CEL.takeTrack(fakeS, { rec: { id: 't9', size: 10, title: 'X' }, mime: 'audio/mpeg', bytes: 10 }, [new Uint8Array(4).buffer], 4);
eq(Lc.tracks.has('t9'), false, 'música incompleta não entra');
Lc.rebuild();

/* ---------- depois: recados pelos relays ---------- */
// Celular ouve t3 (cópia): conta lá e aqui.
const before = PC.seq;
const atC = Lc.countPlay('t3', { type: 'liked', id: 'liked', name: 'Curtidas' });
cel.retro.start('t3', 40, atC);
eq(CEL.log.map((e) => e.op.k), ['l'], 'escuta no celular vira operação');
cel.retro.progress(150);
cel.retro.end();
eq(CEL.log.map((e) => e.op.k), ['l', 'l'], 'fim da escuta manda o tempo ouvido de verdade');
await deliver(cel, pc, pPC, pCEL);
eq(Lp.tracks.get('t3').plays, 1, 'computador soma o play da escuta do celular');
eq(pc.retro.log.find((e) => e.at === atC).s, 150, 'com o maior tempo ouvido');
eq(Lp.history[0].id === 't3' && Lp.history[0].src.type === 'liked', true, 'e entra nas tocadas recentemente do computador');
await deliver(cel, pc, pPC, pCEL);
eq(Lp.tracks.get('t3').plays, 1, 'receber de novo não soma de novo');
eq(PC.seq, before, 'aplicar o que veio do celular não vira operação do computador');
// Computador ouve t1: o celular soma.
const atP = Lp.countPlay('t1', null);
pc.retro.start('t1', 60, atP);
pc.retro.end();
await deliver(pc, cel, pCEL, pPC);
eq([Lp.tracks.get('t1').plays, Lc.tracks.get('t1').plays], [6, 6], 'plays iguais nos dois depois de ouvir no computador');
eq(pc.retro.log.length, cel.retro.log.length, 'diários do mesmo tamanho');
// Curtidas: a mudança mais recente vale, nos dois sentidos.
Lc.toggleLike('t1');
await flush();
Lp.toggleLike('t1');
await deliver(cel, pc, pPC, pCEL);
await deliver(pc, cel, pCEL, pPC);
eq([!!Lp.tracks.get('t1').liked, !!Lc.tracks.get('t1').liked], [true, true], 'curtida mais recente vence nos dois');
Lp.toggleLike('t3');
await deliver(pc, cel, pCEL, pPC);
eq([!!Lp.tracks.get('t3').liked, !!Lc.tracks.get('t3').liked], [false, false], 'descurtir também vai');
// Playlists: mudança no celular vai para o computador; apagar vale nos dois.
Lc.addToPlaylist(pl.id, ['t4']);
Lc.renamePlaylist(pl.id, 'Corrida');
await deliver(cel, pc, pPC, pCEL);
eq([Lp.playlists.get(pl.id).name, Lp.playlists.get(pl.id).ids], ['Corrida', ['t1', 't3', 't4']], 'playlist editada no celular aparece no computador');
const p2 = Lp.createPlaylist('Noite', ['t2']);
await deliver(pc, cel, pCEL, pPC);
eq(Lc.playlists.get(p2.id).ids, ['t2'], 'playlist nova do computador aparece no celular');
Lc.deletePlaylist(p2.id);
await deliver(cel, pc, pPC, pCEL);
eq(Lp.playlists.has(p2.id), false, 'apagar no celular apaga no computador');
const stale = { k: 'pl', p: { id: p2.id, name: 'Noite', created: 1, updated: p2.updated, items: [['t2', null]] } };
const fx = PC.newFx();
const tmp = { ...pPC }; // operação de mentira num par descartável (não mexe na contagem do par de verdade)
await PC.applyOps(tmp, [[tmp.got + 1, stale]], fx);
await PC.finish(tmp, fx);
eq(Lp.playlists.has(p2.id), false, 'mudança mais antiga que a exclusão não ressuscita a playlist');
// Remoções: só as cópias que vieram do par saem.
T(cel, { id: 'tc', title: 'Do celular', path: 'Music/do-celular.mp3', size: 77 });
Lc.rebuild();
await Lp.removeTracks(['t4']);
eq(PC.log[PC.log.length - 1].op.k, 'rm', 'remover música do computador vira operação');
await deliver(pc, cel, pCEL, pPC);
eq([Lc.tracks.has('t4'), Lc.tracks.has('tc')], [false, true], 'celular apaga a cópia; as músicas dele ficam');
await Lc.removeTracks(['t2']);
eq([CEL.excl.has('t2'), CEL.log[CEL.log.length - 1].op.k !== 'rm'], [true, true], 'apagar uma cópia no celular não apaga no computador (só não vem de novo)');
await deliver(cel, pc, pPC, pCEL);
eq(Lp.tracks.has('t2'), true, 'música continua no computador');
eq(CEL.wanted({ man: PC.manifest(pPC), peerLikes: new Set(), files: [], up: new Set() }, 'tudo').list.map((x) => x.id), ['t1', 't3'].filter((id) => !Lc.tracks.has(id)), 'cópia apagada não é pedida de novo');
// Mesma música importada nos dois (ids diferentes): acha pela chave do arquivo.
T(pc, { id: 'tx1', title: 'Igual', path: 'Música/Igual.mp3', size: 999 });
T(cel, { id: 'tx2', title: 'Igual', path: 'Download/Igual.mp3', size: 999 });
Lp.rebuild();
Lc.rebuild();
const atX = Lc.countPlay('tx2', null);
cel.retro.start('tx2', 30, atX);
await deliver(cel, pc, pPC, pCEL);
eq([Lp.tracks.get('tx1').plays, pc.retro.log.some((e) => e.at === atX && e.id === 'tx1')], [1, true], 'escuta de arquivo igual conta na música daqui');
eq(CEL.wanted({ man: PC.manifest(pPC), peerLikes: new Set(), files: [], up: new Set() }, 'tudo').list.some((x) => x.id === 'tx1'), false, 'arquivo que o celular já tem não é pedido');
// Mesmo nome e tamanho não bastam para arquivos e metadados diferentes.
eq(CEL.mapId('tx3', '999:igual.mp3'), 'tx3', 'uma chave antiga ambígua não confunde arquivos');
eq(CEL.mapId('tx3', PC.tkey({ ...Lp.any('tx1'), title: 'Outra' })), 'tx3', 'outro título não recebe as curtidas da primeira faixa');
eq(CEL.wanted({ man: [['tx3', '999:igual.mp3', 999, null]], peerLikes: new Set(), files: [], up: new Set() }, 'tudo').list.length, 1, 'pedir os bytes quando há apenas coincidência de nome e tamanho');
{
  const other = await device('outro');
  const X = other.sync._t;
  const local = T(other, { id: 'tx4', size: 4, path: 'Tema.mp3', title: 'Primeira', signature: 'a'.repeat(64) });
  const remote = { ...local, title: 'Segunda', signature: 'b'.repeat(64), liked: 123 };
  other.lib.rebuild();
  const key = PC.tkey(remote);
  const id = X.mapId(local.id, key);
  eq([key, id === local.id], ['bytes:' + 'b'.repeat(64), false], 'o mesmo id com bytes diferentes não herda a curtida');
  const offer = { man: [[remote.id, key, 4]], files: [], up: new Set(), peerLikes: new Set([remote.id]) };
  eq(X.wanted(offer, 'curtidas').list.map(x => x.id), [remote.id], 'pede o arquivo pelo id do outro aparelho');
  await X.takeTrack({ ...fakeS, recv: { n: 0, miss: 0, bytes: 0 }, counts: null }, { rec: remote, bytes: 4 }, [new Uint8Array(4).buffer], 4);
  eq([other.lib.any(id)?.title, local.liked, X.mapId(local.id, key), X.wanted(offer, 'tudo').all.n],
    ['Segunda', 0, id, 0], 'a cópia fica separada, é encontrada na próxima vez e não é pedida de novo');
}
// Apagar histórico: vale nos dois.
await Lc.clearListening();
eq(CEL.log[CEL.log.length - 1].op.k, 'z', 'apagar histórico vira operação');
await deliver(cel, pc, pPC, pCEL);
eq([pc.retro.log.length, Lp.history.length, Lp.tracks.get('t1').plays], [0, 0, 0], 'computador apaga o histórico também');
const old = { k: 'l', id: 't1', key: null, at: day(9), s: 100, ti: 'Manhã', ar: ['Maré Alta'], al: 'Faróis' };
const fx2 = PC.newFx();
const tmp2 = { ...pPC };
await PC.applyOps(tmp2, [[tmp2.got + 1, old]], fx2);
await PC.finish(tmp2, fx2);
eq(pc.retro.log.length, 0, 'escuta de antes do "apagar" não volta');

/* ---------- estado completo conserta diferenças ---------- */
// Simula um recado perdido: o computador ouve, mas o celular não recebe a operação.
// (Um instante depois do "apagar": escuta no mesmo milissegundo do apagar conta como apagada.)
await new Promise((r) => setTimeout(r, 5));
const atL = Lp.countPlay('t1', null);
pc.retro.start('t1', 50, atL);
pc.retro.end();
Lp.toggleLike('t3');
pPC.ack = PC.seq; // o computador acha que o celular confirmou (perdeu-se no caminho)
pCEL.got = PC.seq;
await CEL.mergeState(pCEL, await PC.buildState(pPC));
eq([Lc.tracks.get('t1').plays, cel.retro.log.length, !!Lc.tracks.get('t3').liked], [Lp.tracks.get('t1').plays, pc.retro.log.length, true], 'conexão direta deixa os dois iguais de novo');
await CEL.mergeState(pCEL, await PC.buildState(pPC));
eq(Lc.tracks.get('t1').plays, Lp.tracks.get('t1').plays, 'comparar de novo não soma de novo');
await PC.mergeState(pPC, await CEL.buildState(pCEL));
eq([pc.retro.log.length, cel.retro.log.length], [cel.retro.log.length, pc.retro.log.length], 'e no sentido contrário também');

/* ---------- repasse com três aparelhos e limpeza do diário de saída ---------- */
{
  const hub = await device('computador');
  const H = hub.sync._t;
  const a = pairOf('pA', 'cccc');
  const b = pairOf('pB', 'dddd');
  H.setPairs([a, b]);
  T(hub, { id: 'th', title: 'Hub', path: 'h.mp3', size: 1 });
  const fx3 = H.newFx();
  await H.applyOps(a, [[1, { k: 'lk', id: 'th', key: '1:h.mp3', v: 123, t: Date.now() }]], fx3);
  await H.finish(a, fx3);
  eq(H.log.map((e) => [e.op.k, e.skip]), [['lk', 'pA']], 'mudança vinda de um aparelho é repassada aos outros (não volta para ele)');
  hub.lib.toggleLike('th');
  eq(H.log.length, 2, 'mudança local entra no diário de saída');
  b.ack = 1;
  a.ack = 0;
  H.setPairs([a, b]);
  // prune roda quando chega uma confirmação: simula
  a.ack = 2;
  b.ack = 2;
  hub.lib.toggleLike('th');
  eq(H.log.length >= 1, true, 'diário de saída guarda o que ainda não foi confirmado');
}

/* ---------- os recados: o que falta, e só o que falta, pede para comparar tudo ---------- */
{
  const pc = await device('computador');
  const cel = await device('celular');
  const P = pc.sync._t;
  const C = cel.sync._t;
  const { aes } = await P.pairKeys(crypto.getRandomValues(new Uint8Array(32)));
  const a = pairOf('pA', 'bbbb000000000002'); // no computador, o celular
  const b = pairOf('pA', 'aaaa000000000001'); // no celular, o computador
  const outro = pairOf('pB', 'eeee000000000005');
  a.need = b.need = outro.need = false;
  P.setPairs([a, outro]);
  C.setPairs([b]);
  for (const V of [pc, cel]) for (const id of ['r1', 'r2']) T(V, { id, title: 'Recado ' + id, path: id + '.mp3', size: 5 });
  // Um recado inteiro, do computador ao celular, e a confirmação que volta.
  let clock = Date.now();
  const mail = async (confirma = true) => {
    const { content } = await P.makeBox(a, aes);
    const body = await P.open(aes, content, 'box');
    await C.onBox({ pair: b, aes, off: false }, { content });
    b.boxAt = 0; // vários recados no mesmo milissegundo
    if (confirma) await P.onBox({ pair: a, aes, off: false }, { content: await P.seal(aes, { v: 1, from: 'bbbb000000000002', at: ++clock, ack: b.got, from0: 1, upto: 0, seq: 0, ops: [] }, 'box') });
    return { body, bytes: content.length * 0.75 };
  };
  // Três aparelhos: o que veio do celular não volta para ele, e sai do registro quando o outro confirma.
  for (let i = 1; i <= 3; i++) {
    const fx = P.newFx();
    await P.applyOps(a, [[i, { k: 'lk', id: 'r1', key: '5:r1.mp3', v: i % 2 ? i : 0, t: clock + i }]], fx);
    await P.finish(a, fx);
  }
  eq(P.log.map((e) => e.skip), ['pA', 'pA', 'pA'], 'três mudanças do celular, só para o outro aparelho');
  await P.onBox({ pair: outro, aes, off: false }, { content: await P.seal(aes, { v: 1, from: 'eeee000000000005', at: clock, ack: 3, from0: 1, upto: 0, seq: 0, ops: [] }, 'box') });
  eq(P.log.length, 0, 'e saem do registro quando ele confirma');
  pc.lib.toggleLike('r2');
  await mail();
  pc.lib.toggleLike('r2');
  await mail();
  eq([b.need, a.ack, b.got], [false, P.seq, P.seq], 'com três aparelhos, o que era de um dos dois não conta como falta');

  // Uma playlist que não cabe num recado não segura o que veio depois.
  const ids = Array.from({ length: 6000 }, (_, i) => crypto.getRandomValues(new Uint32Array(3)).join('') + i);
  for (const [i, id] of ids.entries()) T(pc, { id, title: 'Faixa ' + id, path: `Coleção/${id}.mp3`, size: 1000 + i });
  const enorme = pc.lib.createPlaylist('Enorme', ids);
  pc.lib.toggleLike('r1', true);
  const antes = cel.lib.tracks.get('r1').liked;
  const { body, bytes } = await mail();
  eq([bytes < 37 * 1024, body.ops.map((o) => o[1].k)], [true, ['lk']], 'a playlist enorme fica fora do recado, e a curtida vai');
  eq([!!antes, !!cel.lib.tracks.get('r1').liked, b.need, a.ack], [false, true, true, P.seq], 'a curtida chega, e o celular sabe que falta algo');
  eq(cel.lib.playlists.has(enorme.id), false, 'a playlist espera a conexão direta');
  await C.mergeState(b, await P.buildState(a));
  eq(cel.lib.playlists.get(enorme.id)?.name, 'Enorme', 'e chega por ela');

  // Um aparelho sumido há muito tempo: o registro enche, as mudanças mais antigas saem, e ele percebe.
  b.need = false;
  a.ack = b.got = P.seq;
  const from = P.seq;
  for (let i = 0; i < 5003; i++) pc.lib.toggleLike(i % 2 ? 'r1' : 'r2');
  eq([P.log.length, a.hole], [5000, from + 3], 'o registro guarda as 5 mil mais novas');
  await mail();
  eq(b.need, true, 'quem perdeu mudanças compara tudo na próxima conexão');
}

/* ---------- um relay que aceita a conexão e a derruba em seguida ---------- */
{
  const waits = [];
  let opened = 0;
  let now = 1e12;
  let keep = 0; // quanto a conexão dura, em ms
  class Socket {
    constructor() {
      this.readyState = 0;
      setTimeout(() => {
        this.readyState = 1;
        opened++;
        this.onopen();
        now += keep;
        this.readyState = 3;
        this.onclose();
      });
    }
    send() {}
    close() {}
  }
  class Clock extends Date {
    static now() {
      return now;
    }
  }
  const ctx = { console, crypto: globalThis.crypto, TextEncoder, TextDecoder, EventTarget, CustomEvent, WebSocket: Socket, Date: Clock, clearTimeout, setTimeout: (fn, ms = 0) => (waits.push(ms), setTimeout(fn)) };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['js/util.js', 'js/nostr.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  const pool = ctx.V.nostr.pool(['wss://um.test'], {});
  while (opened < 5) await flush();
  const first = waits.slice(0, 5).map((ms) => Math.floor(ms / 1000));
  eq(first.every((s, i) => s >= 2 ** (i + 1) && s <= 2 ** (i + 1) + 1), true, 'cada tentativa espera mais que a anterior: ' + first);
  keep = 60000;
  const n = waits.length;
  while (waits.length < n + 3) await flush();
  pool.close();
  eq(waits.slice(n + 1, n + 3).every((ms) => ms < 3100), true, 'uma conexão que durou volta a ser refeita logo: ' + waits.slice(n, n + 3));
}

/* ---------- playlist montada música por música: um recado só ---------- */
{
  const pc = await device('computador');
  const cel = await device('celular');
  const P = pc.sync._t;
  const C = cel.sync._t;
  const a = pairOf('p1', 'bbbb000000000002');
  const b = pairOf('p1', 'aaaa000000000001');
  P.setPairs([a]);
  C.setPairs([b]);
  for (let i = 0; i < 5; i++) for (const V of [pc, cel]) T(V, { id: 'm' + i, title: 'M' + i, path: `m${i}.mp3`, size: 10 + i });
  const p = pc.lib.createPlaylist('Montada', []);
  const outra = pc.lib.createPlaylist('Outra', ['m0']);
  for (let i = 0; i < 5; i++) pc.lib.addToPlaylist(p.id, ['m' + i]);
  pc.lib.movePlaylistItems(p.id, ['m4', 'm3'], 0);
  const vivos = P.log.filter((e) => e.op.k === 'pl');
  eq(vivos.map((e) => e.op.p.name).sort(), ['Montada', 'Outra'], 'cada playlist leva um recado só, o mais novo');
  eq(P.log.map((e) => e.seq), P.log.map((_, i) => P.log[0].seq + i), 'os números dos recados continuam seguidos');
  eq(P.log.filter((e) => e.op.k !== 'pl').every((e) => JSON.stringify(e.op) === '{"k":"x"}'), true, 'os anteriores ficam vazios');
  await deliver(pc, cel, b, a);
  const names = [...cel.lib.playlists.values()].map((x) => [x.name, x.ids]).sort();
  eq(names, [['Montada', ['m3', 'm4', 'm0', 'm1', 'm2']], ['Outra', ['m0']]], 'e o outro aparelho recebe as playlists prontas');
  eq(a.ack, P.log[P.log.length - 1].seq, 'tudo confirmado, inclusive os vazios');
  eq(outra.ids, ['m0'], 'a outra playlist não muda');
}

/* ---------- fotos e capas: a mesma imagem nos dois, e a da busca nunca passa por cima da escolhida ---------- */
{
  const pc = await device('computador');
  const cel = await device('celular');
  const P = pc.sync._t;
  const C = cel.sync._t;
  const a = pairOf('p1', 'bbbb000000000002');
  const b = pairOf('p1', 'aaaa000000000001');
  P.setPairs([a]);
  C.setPairs([b]);
  const web = (n) => `https://e-cdns-images.dzcdn.net/images/artist/${String(n).padStart(32, '0')}/500x500-000000-80-0-0.jpg`;
  const achou = (n, at) => ({ s: web(n), by: 'auto', how: 'musica', at });
  const escolheu = (n, at) => ({ s: web(n), by: 'manual', how: 'escolha', at });
  const put = async (V, key, v) => V.lib.setArt('r', key, v);
  // [chave, no computador, no celular, a que deve ficar nos dois]
  const casos = [
    ['escolhida lá, busca mais nova aqui', escolheu(1, 1000), achou(2, 9000), 1],
    ['escolhida aqui, busca mais nova lá', achou(3, 9000), escolheu(4, 1000), 4],
    ['duas escolhidas: a mais nova', escolheu(5, 1000), escolheu(6, 2000), 6],
    ['duas da busca: a que já existia', achou(7, 1000), achou(8, 2000), 7],
    ['duas da busca, ao contrário', achou(9, 2000), achou(10, 1000), 10],
    ['achou lá, não achou aqui', achou(11, 1000), { none: 1, at: 9000 }, 11],
    ['só no computador', achou(12, 1000), null, 12],
    ['só no celular', null, achou(13, 1000), 13],
    ['voltou ao padrão lá, busca mais nova aqui', { off: 1, at: 1000 }, achou(14, 9000), 0],
  ];
  for (const [key, x, y] of casos) {
    if (x) await put(pc, key, x);
    if (y) await put(cel, key, y);
  }
  for (let i = 0; i < 2; i++) {
    await C.mergeState(b, await P.buildState(a));
    await P.mergeState(a, await C.buildState(b));
  }
  const qual = (V, key) => {
    const v = V.lib.art.r.get(key);
    return !v ? null : v.off ? 0 : v.none ? 'nada' : +v.s.match(/([0-9]{32})/)[1];
  };
  for (const [key, , , want] of casos) eq([qual(pc, key), qual(cel, key)], [want, want], 'imagem: ' + key);
  // Imagem escolhida de um arquivo do computador: chega ao celular depois, pela conexão direta. Enquanto
  // isso, a busca do celular acha outra; quando a do arquivo chega, vale ela.
  const capa = { id: 'cabc', thumb: new Blob([new Uint8Array(80)]), full: null, color: [1, 2, 3] };
  pc.lib.covers.set('cabc', capa);
  await put(pc, 'do arquivo', { cover: 'cabc', by: 'manual', src: 'arquivo', at: 1000 });
  b.need = false;
  await C.mergeState(b, await P.buildState(a));
  eq([cel.lib.art.r.has('do arquivo'), b.need], [false, true], 'imagem do computador: espera chegar, e o par continua pedindo');
  await put(cel, 'do arquivo', achou(15, 9000));
  await C.takeCover({ id: 'cabc', tn: 80, fn: 0, tt: 'image/jpeg' }, new Uint8Array(80));
  await C.flushPendArt();
  eq(cel.lib.art.r.get('do arquivo').cover, 'cabc', 'imagem do computador: quando chega, vale mais que a que a busca achou no meio');
}

/* ---------- desconectar e conectar de novo ---------- */
{
  const cel = await device('celular');
  const C = cel.sync._t;
  C.setPairs([pairOf('pVelho', 'aaaa000000000001')]);
  T(cel, { id: 'tc1', title: 'Cópia', path: 'c.mp3', size: 5, from: 'pVelho' });
  T(cel, { id: 'tc2', title: 'De outro', path: 'o.mp3', size: 6, from: 'pOutro' });
  await C.unpair('pVelho');
  eq([cel.sync.pairs.length, cel.lib.tracks.get('tc1').from], [0, 'pVelho'], 'desconectar tira o par e as cópias ficam no aparelho');
  await C.addPair(C.cleanPair(pairOf('pNovo', 'aaaa000000000001')));
  eq([cel.lib.tracks.get('tc1').from, cel.lib.tracks.get('tc2').from], ['pNovo', 'pOutro'], 'conectar de novo o mesmo aparelho devolve a ele as cópias que vieram dele');
  eq((await cel.store.get('tracks', 'tc1')).from, 'pNovo', 'e grava');
  await C.addPair(C.cleanPair(pairOf('pTerceiro', 'eeee000000000003')));
  eq(cel.lib.tracks.get('tc1').from, 'pNovo', 'outro aparelho não fica com as cópias');
}

/* ---------- a mesma música em mais de um arquivo (repetidas.js) ---------- */
// Dois aparelhos conectados. meet: uma conexão direta inteira, do computador para o celular (o estado, a lista do que há lá
// e as músicas que faltam). Devolve os ids das que vieram. antigo: o computador ainda não sabe das músicas repetidas.
async function duo() {
  const [pc, cel] = [await device('computador'), await device('celular')];
  const [a, b] = [pairOf('par1', 'bbbb000000000002'), pairOf('par1', 'aaaa000000000001')];
  const [P, C] = [pc.sync._t, cel.sync._t];
  P.setPairs([a]);
  C.setPairs([b]);
  // Uma conexão direta, como em js/sync.js: cada um manda o estado e a lista do que tem, junta o do outro e pede o que
  // falta. Só o celular recebe músicas, a não ser com { dois: true }. antigo: o computador ainda na 1.9.12.
  const sides = [{ V: pc, T: P, pair: a }, { V: cel, T: C, pair: b }];
  const meet = async ({ antigo = false, dois = false } = {}) => {
    for (const x of sides) (x.st = await x.T.buildState(x.pair)), (x.man = x.T.manifest(x.pair));
    if (antigo) delete sides[0].st.files;
    const lists = [];
    for (const [x, y] of [sides, [...sides].reverse()]) {
      await x.T.mergeState(x.pair, y.st);
      y.pair.ack = x.pair.got;
      const files = x.T.cleanFiles(y.st.files);
      const up = x.T.settle(x.pair, y.man, files);
      x.s = { pair: x.pair, man: y.man, files, up, peerLikes: new Set(), recv: { n: 0, miss: 0, bytes: 0 }, result: {}, counts: null, countsN: -1 };
    }
    for (const [x, y] of dois ? [sides, [...sides].reverse()] : [[...sides].reverse()]) {
      const list = x.T.wanted(x.s, 'tudo').list.map((t) => t.id);
      const diary = await y.V.retro.load();
      for (const id of list) {
        const { src, rootId, from, own, old, as, plays, ...rec } = y.V.lib.any(id);
        rec.extra = Math.max(0, plays - diary.filter((e) => y.V.lib.shown(e.id) === id).length);
        const media = await y.V.store.get('media', id);
        const data = media?.blob ? await media.blob.arrayBuffer() : new Uint8Array(rec.size).buffer;
        await x.T.takeTrack(x.s, { rec, mime: 'audio/mpeg', bytes: data.byteLength }, [data], data.byteLength);
      }
      x.V.lib.changed();
      lists.push(list);
    }
    return lists.pop();
  };
  // O que se vê num aparelho: título, plays, curtida.
  const see = (V) => [...V.lib.tracks.values()].map((t) => [t.title, t.plays, t.liked ? 1 : 0]).sort();
  return { pc, cel, P, C, a, b, meet, see, tell: () => deliver(pc, cel, b, a), back: () => deliver(cel, pc, a, b) };
}
const FLAC = { codec: 'FLAC', lossless: true, bits: 16, sampleRate: 44100 };
const MP3 = { codec: 'MP3', bitrate: 192000 };
const tune = (V, id, title, file, o) => T(V, { id, title, artists: ['Vento Norte'], album: 'Dia Claro', track: title.length, path: file, size: 1000, ...o });
// Uma escuta. Duas no mesmo milissegundo seriam a mesma: aqui os dois aparelhos ouvem um depois do outro.
const hear = async (V, id) => {
  await new Promise((r) => setTimeout(r, 2));
  V.retro.start(id, 60, V.lib.countPlay(id, null));
  V.retro.end();
};
{
  // O computador tem MP3 e FLAC de cada música: o celular recebe uma de cada, com os plays das duas.
  const d = await duo();
  tune(d.pc, 'tm1', 'Aurora', 'Dia Claro/1.mp3', { ...MP3, size: 100, plays: 3 });
  tune(d.pc, 'tf1', 'Aurora', 'Dia Claro/1.flac', { ...FLAC, size: 900, plays: 4 });
  tune(d.pc, 'tm2', 'Poente', 'Dia Claro/2.mp3', { ...MP3, size: 101 });
  tune(d.pc, 'tf2', 'Poente', 'Dia Claro/2.flac', { ...FLAC, size: 901, liked: 5, likedAt: 5 });
  d.pc.lib.rebuild();
  eq([(await d.meet()).sort(), d.see(d.cel)], [['tf1', 'tf2'], [['Aurora', 7, 0], ['Poente', 0, 1]]], 'repetidas: o celular recebe um arquivo de cada música, com os plays dos dois');
  // Um recado que fala da cópia vale para a música.
  const fx = d.C.newFx();
  await d.C.applyOps({ ...d.b }, [[d.b.got + 1, { k: 'lk', id: 'tm1', key: '100:1.mp3', v: 77, t: Date.now() }]], fx);
  await d.C.finish(d.b, fx);
  eq(d.see(d.cel)[0], ['Aurora', 7, 1], 'repetidas: um recado com o id da cópia chega à música');
  // A pessoa apaga as cópias no computador: nada muda no celular.
  eq([await d.pc.lib.dropCopies(['tm1', 'tm2']), await d.tell(), d.see(d.cel)], [2, 1, [['Aurora', 7, 1], ['Poente', 0, 1]]], 'repetidas: apagar as cópias no computador não tira música do celular');
  eq([await d.meet(), d.see(d.cel).length], [[], 2], 'repetidas: e a conexão seguinte não traz nada de novo');
}
{
  // O celular já tinha recebido as duas (até a 1.9.12). O computador apaga uma: a do celular sai também, com os plays guardados.
  const d = await duo();
  for (const V of [d.pc, d.cel]) {
    const from = V === d.cel ? { from: 'par1' } : {};
    tune(V, 'tm1', 'Aurora', 'Dia Claro/1.mp3', { ...MP3, size: 100, plays: 3, ...from });
    tune(V, 'tf1', 'Aurora', 'Dia Claro/1.flac', { ...FLAC, size: 900, plays: 4, ...from });
    V.lib.rebuild();
  }
  eq([await d.meet(), d.see(d.cel), d.cel.lib.spare.size], [[], [['Aurora', 7, 0]], 1], 'repetidas: as que o celular já tinha recebido em dobro viram uma');
  await d.pc.lib.dropCopies(['tm1']);
  await d.tell();
  eq([d.see(d.cel), d.cel.lib.spare.size, d.cel.lib.shown('tm1')], [[['Aurora', 7, 0]], 0, 'tf1'], 'repetidas: a cópia apagada no computador sai do celular, e a música fica');
  eq([[...d.C.excl], await d.meet()], [[], []], 'repetidas: sem marcar a música como recusada');
}
// A mesma faixa com outro conteúdo. Mesmo nome e tamanho não bastam para reaproveitar o áudio.
for (const lost of [false, true]) {
  const d = await duo();
  tune(d.pc, 'toriginal', 'Aurora', 'Dia Claro/01.mp3', { ...MP3, size: 100, plays: 2 });
  await d.meet();
  tune(d.pc, 'tnova', 'Aurora', 'Nova/Dia Claro/01.mp3', { ...MP3, size: 100 });
  const bytes = new Uint8Array(100);
  bytes[99] = 1;
  await d.pc.store.put('media', { id: 'tnova', blob: new Blob([bytes]) });
  d.pc.lib.rebuild();
  await d.pc.lib.removeTracks(['toriginal'], true);
  if (lost) d.a.ack = d.b.got = d.P.seq;
  else await d.tell();
  eq(d.cel.lib.any('toriginal').path, 'Dia Claro/01.mp3', 'o aviso sozinho preserva o arquivo antigo');
  eq(await d.meet(), ['tnova'], 'troca de mesmo tamanho, com ou sem aviso');
  const res = await d.cel.store.get('media', 'tnova');
  eq([res && new Uint8Array(await res.blob.arrayBuffer())[99], d.see(d.cel)], [1, [['Aurora', 2, 0]]], 'último byte recebido e contagem preservada');
  eq([(await d.cel.repetidas.clean()).n, await d.meet()], [1, []], 'a versão confirmada substitui a anterior uma vez');
}
for (const date of [1000, 2000]) {
  const d = await duo();
  const path = 'Dia Claro/01.mp3';
  const id = d.pc.lib.trackId(path, 100, true);
  tune(d.pc, id, 'Aurora', path, { ...MP3, size: 100, mtime: 1000 });
  await d.meet();
  const V = d.cel;
  V.tags = { parse: async () => ({ title: 'Aurora', album: 'Dia Claro', artists: ['Vento Norte'], track: 6, duration: 200, ...MP3 }) };
  const file = new File([new Uint8Array(100)], '01.mp3', { lastModified: date });
  const pl = V.lib.createPlaylist('Do celular', [id]);
  const job = await V.lib.importEntries([{ path, file }], { mode: 'copy' });
  await V.lib.load();
  await d.pc.lib.removeTracks([id]);
  await d.tell();
  await d.meet();
  eq([job.failed, !!V.lib.any(id), !!(await V.store.get('media', id)), V.lib.playlists.get(pl.id)?.ids], [0, true, true, [id]], 'a importação no mesmo caminho sobrevive ao reinício e à remoção no par');
}
for (const lost of [false, true]) {
  // O arquivo mudou de nome (e de id) no computador, com o recado entregue ou perdido: o celular não baixa de novo.
  const how = lost ? ' (o recado se perdeu)' : '';
  const d = await duo();
  tune(d.pc, 'tx1', 'Aurora', 'Dia Claro/1.mp3', { ...MP3, size: 100, plays: 2, src: 'handle', rootId: 'd1' });
  tune(d.pc, 'ty1', 'Poente', 'Dia Claro/2.mp3', { ...MP3, size: 101, src: 'handle', rootId: 'd1' });
  const pl = d.pc.lib.createPlaylist('Manhãs', ['tx1', 'ty1']);
  await d.meet();
  tune(d.pc, 'tx2', 'Aurora', 'Músicas/Dia Claro/01 Aurora.mp3', { ...MP3, size: 100, src: 'handle', rootId: 'd1' });
  await d.pc.store.put('media', { id: 'tx2', blob: new Blob([new Uint8Array(100)]) });
  d.pc.lib.rebuild();
  await d.pc.lib.removeTracks(['tx1'], true);
  eq([d.see(d.pc), d.pc.lib.playlists.get(pl.id).ids], [[['Aurora', 2, 0], ['Poente', 0, 0]], ['tx2', 'ty1']], 'renomear: no computador, a mesma música' + how);
  if (lost) d.a.ack = d.b.got = d.P.seq;
  else await d.tell();
  eq([await d.meet(), d.see(d.cel), [...d.cel.lib.tracks.keys()].sort()], [[], [['Aurora', 2, 0], ['Poente', 0, 0]], ['tx1', 'ty1']], 'renomear: no celular, o mesmo arquivo serve' + how);
  const t = d.cel.lib.tracks.get('tx1');
  eq([t.as, t.path, t.name, 'old' in t], ['tx2', 'Músicas/Dia Claro/01 Aurora.mp3', '01 Aurora.mp3', false], 'renomear: com o endereço novo' + how);
  // Ouvir e curtir, nos dois sentidos, com ids diferentes.
  await hear(d.pc, 'tx2');
  await d.tell();
  d.cel.lib.toggleLike('tx1');
  await hear(d.cel, 'tx1');
  await d.back();
  eq([d.see(d.pc)[0], d.see(d.cel)[0]], [['Aurora', 4, 1], ['Aurora', 4, 1]], 'renomear: escutas e curtidas continuam nos dois sentidos' + how);
  eq(d.cel.lib.playlists.get(pl.id).ids.map((id) => d.cel.lib.find(id) && d.cel.lib.find(id).title), ['Aurora', 'Poente'], 'renomear: a playlist também' + how);
  // De novo, e depois a música sai de vez do computador.
  tune(d.pc, 'tx3', 'Aurora', 'Músicas/Dia Claro/Aurora.mp3', { ...MP3, size: 100, src: 'handle', rootId: 'd1' });
  await d.pc.store.put('media', { id: 'tx3', blob: new Blob([new Uint8Array(100)]) });
  d.pc.lib.rebuild();
  await d.pc.lib.removeTracks(['tx2'], true);
  await d.tell();
  eq([await d.meet(), d.cel.lib.tracks.get('tx1').as], [[], 'tx3'], 'renomear: duas vezes' + how);
  await d.pc.lib.removeTracks(['tx3'], true);
  await d.tell();
  eq(d.see(d.cel).map((x) => x[0]), ['Poente'], 'renomear: quando ela sai do computador, a do celular sai também' + how);
}
for (const lost of [false, true]) {
  // O MP3 virou FLAC no computador: o do celular toca até o novo chegar, e só então sai.
  const how = lost ? ' (o recado se perdeu)' : '';
  const d = await duo();
  tune(d.pc, 'tm1', 'Aurora', 'Dia Claro/1.mp3', { ...MP3, size: 100, plays: 5 });
  d.pc.lib.rebuild();
  await hear(d.pc, 'tm1');
  await d.meet();
  await hear(d.cel, 'tm1');
  await d.back();
  tune(d.pc, 'tf1', 'Aurora', 'Dia Claro/1.flac', { ...FLAC, size: 900 });
  d.pc.lib.rebuild();
  await d.pc.lib.removeTracks(['tm1'], true);
  if (lost) d.a.ack = d.b.got = d.P.seq;
  else {
    await d.tell();
    eq([d.see(d.cel), d.cel.lib.tracks.get('tm1').old], [[['Aurora', 7, 0]], 'tf1'], 'trocar o arquivo: enquanto o novo não chega, a música continua tocando' + how);
  }
  eq([await d.meet(), [...d.cel.lib.tracks.keys()], [...d.cel.lib.spare.keys()], d.see(d.cel), d.see(d.pc)], [['tf1'], ['tf1'], ['tm1'], [['Aurora', 7, 0]], [['Aurora', 7, 0]]], 'trocar o arquivo: chega o novo, sem contar os plays duas vezes' + how);
  eq([(await d.cel.repetidas.clean()).n, d.cel.lib.spare.size, [...d.C.excl]], [1, 0, []], 'trocar o arquivo: o antigo sai sozinho, porque não existe mais lá' + how);
  eq([await d.meet(), d.see(d.cel)], [[], [['Aurora', 7, 0]]], 'trocar o arquivo: e não volta' + how);
}
{
  // A música que a pessoa apagou do celular não volta com outro arquivo.
  const d = await duo();
  tune(d.pc, 'tm1', 'Aurora', 'Dia Claro/1.mp3', { ...MP3, size: 100 });
  tune(d.pc, 'tm2', 'Poente', 'Dia Claro/2.mp3', { ...MP3, size: 101 });
  d.pc.lib.rebuild();
  await d.meet();
  await d.cel.lib.removeTracks(['tm1']);
  tune(d.pc, 'tf1', 'Aurora', 'Dia Claro/1.flac', { ...FLAC, size: 900 });
  d.pc.lib.rebuild();
  eq([await d.meet(), d.see(d.cel).length], [[], 1], 'apagada no celular: não volta com o arquivo novo');
  await d.pc.lib.dropCopies(['tm1']);
  eq([await d.meet(), d.see(d.cel).length], [[], 1], 'apagada no celular: nem quando o antigo sai do computador');
}
{
  // A pessoa também pôs a música no celular: tirar do computador não a leva.
  const d = await duo();
  for (const n of [1, 2]) tune(d.pc, 'tm' + n, ['Aurora', 'Poente'][n - 1], `Dia Claro/${n}.mp3`, { ...MP3, size: 99 + n });
  d.pc.lib.rebuild();
  await d.meet();
  d.cel.lib.tracks.get('tm1').own = 1; // adicionada aqui também, o mesmo arquivo (library.js, importação)
  tune(d.cel, 'tz2', 'Poente', 'Download/Dia Claro/2 Poente.mp3', { ...MP3, size: 300 }); // e esta, em outro arquivo
  d.cel.lib.rebuild();
  eq(d.see(d.cel).length, 2, 'também daqui: uma de cada');
  await d.pc.lib.removeTracks(['tm1', 'tm2']);
  await d.tell();
  eq([d.see(d.cel).map((x) => x[0]), d.cel.lib.any('tm2')], [['Aurora', 'Poente'], undefined], 'também daqui: sair do computador não leva as músicas da pessoa');
  // A do celular, com cópias, sai: no computador nada muda.
  await d.cel.lib.removeTracks(['tz2']);
  eq(d.C.log.filter((e) => e.op.k === 'rm').length, 1, 'também daqui: apagar uma música daqui avisa o outro');
}
{
  // Um computador que ainda não sabe das repetidas (até a 1.9.12) oferece as duas: o celular fica com uma à vista.
  const d = await duo();
  tune(d.pc, 'tm1', 'Aurora', 'Dia Claro/1.mp3', { ...MP3, size: 100, plays: 3 });
  tune(d.pc, 'tf1', 'Aurora', 'Dia Claro/1.flac', { ...FLAC, size: 900, plays: 4 });
  // sem rebuild: as duas aparecem lá
  eq([(await d.meet({ antigo: true })).length, d.see(d.cel), d.cel.lib.spare.size], [2, [['Aurora', 7, 0]], 1], 'computador antigo: chegam as duas, e aparece uma');
  eq([await d.meet({ antigo: true }), (await d.cel.repetidas.clean()).n], [[], 0], 'computador antigo: nada vem de novo, e a cópia fica, porque é outro arquivo');
  const fx = d.C.newFx();
  await d.C.applyOps(d.b, [[d.b.got + 1, { k: 'rm', ids: [['tf1', '900:1.flac']], t: Date.now() }]], fx);
  await d.C.finish(d.b, fx);
  eq([d.see(d.cel), [...d.cel.lib.tracks.keys()]], [[['Aurora', 7, 0]], ['tm1']], 'computador antigo: a que ele apaga sai, e a música continua na outra');
}
{
  // Os ids de antes da primeira conexão valem pela mesma música: ouvida, renomeada e ouvida de novo, são dois plays.
  const d = await duo();
  tune(d.pc, 'tm1', 'Aurora', 'Dia Claro/1.mp3', { ...MP3, size: 100 });
  d.pc.lib.rebuild();
  await hear(d.pc, 'tm1');
  tune(d.pc, 'tm2', 'Aurora', 'Outra/Dia Claro/01.mp3', { ...MP3, size: 100 });
  d.pc.lib.rebuild();
  await d.pc.lib.removeTracks(['tm1'], true);
  await hear(d.pc, 'tm2');
  eq([await d.meet(), d.see(d.cel)], [['tm2'], [['Aurora', 2, 0]]], 'primeira conexão: as escutas com o id antigo contam, uma vez cada');
  tune(d.pc, 'tf3', 'Aurora', 'Outra/Dia Claro/01.flac', { ...FLAC, size: 900 });
  d.pc.lib.rebuild();
  await hear(d.pc, 'tf3');
  eq([await d.meet(), d.see(d.cel), d.see(d.pc)], [['tf3'], [['Aurora', 3, 0]], [['Aurora', 3, 0]]], 'primeira conexão: e um arquivo melhor não conta tudo de novo');
}
{
  // O celular tem a música em um arquivo dele, ouvida e curtida antes de os dois se conhecerem.
  const d = await duo();
  tune(d.pc, 'tm1', 'Aurora', 'Dia Claro/1.mp3', { ...MP3, size: 100 });
  tune(d.cel, 'tz1', 'Aurora', 'Download/Dia Claro/Aurora.flac', { ...FLAC, size: 700 });
  for (const V of [d.pc, d.cel]) V.lib.rebuild();
  await hear(d.cel, 'tz1');
  d.cel.lib.toggleLike('tz1');
  await hear(d.pc, 'tm1');
  await d.meet();
  eq([d.see(d.cel), [...d.cel.lib.tracks.keys()]], [[['Aurora', 2, 1]], ['tz1']], 'arquivo do celular: a música é uma só, e continua no arquivo dele');
  eq([await d.meet(), d.see(d.pc)], [[], [['Aurora', 2, 1]]], 'arquivo do celular: o computador fica com os plays e a curtida');
  await hear(d.cel, 'tz1');
  await d.back();
  eq(d.see(d.pc), [['Aurora', 3, 1]], 'arquivo do celular: e os próximos recados chegam à música certa');
}
{
  // O MP3 virou FLAC e, antes de o FLAC chegar ao celular, a música saiu do computador: sai do celular também.
  const d = await duo();
  tune(d.pc, 'tm1', 'Aurora', 'Dia Claro/1.mp3', { ...MP3, size: 100 });
  tune(d.pc, 'tm2', 'Poente', 'Dia Claro/2.mp3', { ...MP3, size: 101 });
  d.pc.lib.rebuild();
  await d.meet();
  tune(d.pc, 'tf1', 'Aurora', 'Dia Claro/1.flac', { ...FLAC, size: 900 });
  d.pc.lib.rebuild();
  await d.pc.lib.dropCopies(['tm1']);
  await hear(d.pc, 'tf1');
  await d.tell();
  eq(d.see(d.cel)[0], ['Aurora', 1, 0], 'esperando o arquivo novo: o que se ouve lá já conta aqui');
  await d.pc.lib.removeTracks(['tf1'], true);
  await d.tell();
  eq(d.see(d.cel).map((x) => x[0]), ['Poente'], 'esperando o arquivo novo: se a música sai de lá, a daqui sai também');
}
{
  // O álbum foi copiado para outra pasta do computador: o que o celular já tem serve, e nada é baixado de novo.
  const d = await duo();
  for (const n of [1, 2, 3]) tune(d.pc, 'tm' + n, 'Faixa ' + 'ABC'[n - 1], `Dia Claro/${n}.mp3`, { ...MP3, track: n, size: 99 + n, mtime: 5, src: 'handle', rootId: 'd1' });
  d.pc.lib.rebuild();
  await d.meet();
  for (const n of [1, 2, 3, 4]) tune(d.pc, 'tn' + n, 'Faixa ' + 'ABCD'[n - 1], `Cópia/Dia Claro/${n}.mp3`, { ...MP3, track: n, size: 99 + n, mtime: 9, src: 'handle', rootId: 'd1' });
  d.pc.lib.rebuild();
  eq([...d.pc.lib.tracks.keys()].sort(), ['tn1', 'tn2', 'tn3', 'tn4'], 'pasta copiada: no computador aparece a mais completa');
  eq([await d.meet(), d.see(d.cel).length], [['tn4'], 4], 'pasta copiada: ao celular chega só a música que faltava');
  await hear(d.pc, 'tn1');
  await d.tell();
  eq(d.see(d.cel).find((x) => x[0] === 'Faixa A'), ['Faixa A', 1, 0], 'pasta copiada: e os plays continuam juntos');
}
{
  // Curtida num arquivo, descurtida no outro antes de os dois se juntarem: continua curtida, nos dois aparelhos.
  const d = await duo();
  tune(d.pc, 'tm1', 'Aurora', 'Dia Claro/1.mp3', { ...MP3, size: 100, liked: 0, likedAt: 9000 });
  tune(d.cel, 'tz1', 'Aurora', 'Download/Dia Claro/Aurora.flac', { ...FLAC, size: 700, liked: 5000, likedAt: 5000 });
  for (const V of [d.pc, d.cel]) V.lib.rebuild();
  await d.meet();
  await d.meet();
  eq([d.see(d.pc)[0][2], d.see(d.cel)[0][2]], [1, 1], 'curtida em um dos arquivos: igual nos dois aparelhos');
}

/* ---------- o arquivo de lá foi corrigido ou trocado (2.8.3) ---------- */
// Da 2.5.2 à 2.8.2, corrigir as etiquetas de uma música no computador punha uma segunda no celular. E, até os dois se conectarem
// direto, a do celular não era reconhecida: sumia da playlist no computador, e a escuta e a curtida se perdiam.
{
  const sign = (c) => c.repeat(64);
  const start = async () => {
    const d = await duo();
    T(d.pc, { id: 'tcerta1', title: 'Nome erado', artists: ['Vento'], album: 'Dia', track: 1, path: 'Dia/01.mp3', size: 1000, added: 7, signature: sign('a') });
    T(d.pc, { id: 'tcerta2', title: 'Outra', artists: ['Vento'], album: 'Dia', track: 2, path: 'Dia/02.mp3', size: 1200, signature: sign('c') });
    d.pc.lib.rebuild();
    await d.meet();
    const list = d.cel.lib.createPlaylist('Minha', ['tcerta1']);
    await d.back();
    d.fix = () => (d.pc.lib.tracks.set('tcerta1', { ...d.pc.lib.tracks.get('tcerta1'), title: 'Nome certo', signature: sign('b') }), d.pc.lib.changed());
    d.names = (V) => [...V.lib.playlists.values()][0].ids.map((id) => V.lib.tracks.get(id)?.title);
    return Object.assign(d, { list });
  };
  {
    const d = await start();
    await hear(d.cel, 'tcerta1');
    await d.back();
    d.fix();
    eq([await d.meet(), d.see(d.cel), d.names(d.cel)], [['tcerta1'], [['Nome certo', 1, 0], ['Outra', 0, 0]], ['Nome certo']], 'a corrigida entra no lugar, com a contagem e o lugar na playlist');
    const t = d.cel.lib.tracks.get('tcerta1');
    eq([t.from, t.signature, (await d.cel.store.get('tracks', 'tcerta1')).title, (await d.cel.store.get('media', 'tcerta1')).blob.size], ['par1', sign('b'), 'Nome certo', 1000], 'e fica guardada');
    eq([await d.meet(), d.see(d.pc)], [[], [['Nome certo', 1, 0], ['Outra', 0, 0]]], 'não vem de novo');
  }
  {
    // Entre a correção e a próxima conexão direta, o celular ainda tem a versão de antes.
    const d = await start();
    d.fix();
    await hear(d.cel, 'tcerta1');
    d.cel.lib.toggleLike('tcerta1');
    await flush();
    d.cel.lib.addToPlaylist(d.list.id, ['tcerta2']);
    await d.back();
    eq([d.names(d.pc), d.see(d.pc)], [['Nome certo', 'Outra'], [['Nome certo', 1, 1], ['Outra', 0, 0]]], 'a playlist, a escuta e a curtida do celular chegam à mesma música');
    d.pc.lib.toggleLike('tcerta1');
    await d.tell();
    eq(d.cel.lib.tracks.get('tcerta1').liked, 0, 'e a mudança do computador, à do celular');
    await d.meet();
    eq([d.see(d.cel), d.see(d.pc)], [[['Nome certo', 1, 0], ['Outra', 0, 0]], [['Nome certo', 1, 0], ['Outra', 0, 0]]], 'depois da conexão direta, os dois iguais');
  }
  {
    // A letra que a pessoa escolheu no celular continua; uma sem espaço deixa a versão de antes inteira.
    const d = await start();
    const mine = '[00:01.00]minha\n[00:05.00]letra\n[00:09.00]daqui';
    await d.cel.lib.setLyrics('tcerta1', 'mine', mine, 5);
    d.fix();
    const put = d.cel.store.put;
    d.cel.store.put = (st, ...x) => (st === 'media' ? Promise.reject(new Error('cheio')) : put(st, ...x));
    const err = await d.meet().catch((e) => e.message);
    d.cel.store.put = put;
    eq([err, d.see(d.cel), (await d.cel.store.get('tracks', 'tcerta1')).title], ['cheio', [['Nome erado', 0, 0], ['Outra', 0, 0]], 'Nome erado'], 'sem gravar, nada muda');
    await d.meet();
    const t = d.cel.lib.tracks.get('tcerta1');
    eq([t.title, t.lyr, t.lyrWeb.k, (await d.cel.store.get('lyrics', 'tcerta1')).text], ['Nome certo', 2, 'mine', mine], 'a letra escolhida no celular fica');
  }
  {
    // Quem já ficou com as duas: a de antes é trocada, as duas passam a ser iguais, e a limpeza das repetidas deixa uma.
    const d = await start();
    d.fix();
    T(d.cel, { ...d.pc.lib.tracks.get('tcerta1'), id: 'tdobro', as: 'tcerta1', from: 'par1' });
    d.cel.lib.rebuild();
    eq(d.see(d.cel).length, 3, 'antes: a música em dobro');
    await d.meet();
    eq([d.see(d.cel), d.names(d.cel)], [[['Nome certo', 0, 0], ['Outra', 0, 0]], ['Nome certo']], 'depois: uma só, na mesma playlist');
  }
  {
    // A que a pessoa também pôs no celular por conta própria não é trocada por causa do computador.
    const d = await start();
    d.cel.lib.tracks.get('tcerta1').own = 1;
    d.fix();
    await d.meet();
    eq(d.see(d.cel).map((x) => x[0]), ['Nome certo', 'Nome erado', 'Outra'], 'a própria fica, ao lado da do computador');
  }
}

/* ---------- um arquivo que entrou e ainda não foi conferido (2.8.6) ---------- */
// Os dois aparelhos têm o mesmo arquivo, cada um na sua pasta. O computador acaba de importar o dele, sem ler tudo (late).
{
  const audio = (n, size) => new Blob([Uint8Array.from({ length: size }, (_, i) => (i * 7 + n) % 251)]);
  const cenario = async () => {
    const [pc, cel] = [await device('computador'), await device('celular')];
    const [P, C] = [pc.sync._t, cel.sync._t];
    const a = pairOf('pL', 'bbbb000000000002');
    const b = pairOf('pL', 'aaaa000000000001');
    a.need = b.need = false;
    P.setPairs([a]);
    C.setPairs([b]);
    const entra = async (V, id, title, n, size, more = {}) => {
      const t = T(V, { id, title, artists: ['Lia'], album: 'Cais', size, mtime: 5, ...more });
      await V.store.put('media', { id, blob: audio(n, size) });
      return t;
    };
    await entra(pc, 'tp1', 'Um', 1, 9001, { path: 'Música/Lia/Cais/01 Um.mp3', late: 1 });
    await entra(pc, 'tp2', 'Dois', 2, 9002, { path: 'Música/Lia/Cais/02 Dois.mp3', late: 1 });
    await entra(cel, 'tc1', 'Um', 1, 9001, { path: 'Baixadas/um.mp3', signature: createHash('sha256').update(createHash('sha256').update(Buffer.from(await audio(1, 9001).arrayBuffer())).digest()).digest('hex') });
    pc.lib.rebuild(), cel.lib.rebuild();
    // Um encontro inteiro: o estado de cada um no outro. Devolve o que cada um pediria.
    const encontro = async () => {
      const [x, y] = [await P.buildState(a), await C.buildState(b)];
      const [mx, my] = [P.manifest(a), C.manifest(b)];
      await C.mergeState(b, JSON.parse(JSON.stringify(x)));
      await P.mergeState(a, JSON.parse(JSON.stringify(y)));
      const quer = (S, man, st) => S.wanted({ man, files: st.files, up: new Set(), peerLikes: new Set(), pair: S === P ? a : b, result: {} }, 'tudo').list.map((q) => q.id);
      return { pc: quer(P, my, y), cel: quer(C, mx, x) };
    };
    return { pc, cel, P, C, a, b, encontro };
  };
  const conta = (V, title) => { const t = [...V.lib.tracks.values()].find((x) => x.title === title); return [t.plays, t.liked > 0]; };
  const escuta = (V, id, at) => V.retro.importData([{ id, at, s: 200, ti: V.lib.any(id).title, ar: ['Lia'], al: 'Cais' }]).then(() => { const t = V.lib.any(id); t.plays++; t.lastPlayed = at; V.lib.history.unshift({ id, at, src: null }); V.emit('listen', { id, at, s: 200, ti: t.title, ar: ['Lia'], al: 'Cais' }); });

  // 1. O computador mexe na música antes da conferência.
  {
    const { pc, cel, P, C, a, b, encontro } = await cenario();
    eq(P.manifest(a), [], 'antes da conferência, a música não é oferecida');
    pc.lib.toggleLike('tp1');
    const mix = pc.lib.createPlaylist('Mistura', ['tp1', 'tp2']);
    await escuta(pc, 'tp1', day(20));
    eq(P.log.map((e) => [e.op.k, e.op.key ?? e.op.p.items.map((x) => x[1])]), [['lk', ''], ['pl', [null, null]], ['l', '']], 'as mudanças ficam no registro, sem a chave que ainda não se sabe');
    const { aes } = await P.pairKeys(crypto.getRandomValues(new Uint8Array(32)));
    const body = await P.open(aes, (await P.makeBox(a, aes)).content, 'box');
    eq(body.ops.map((x) => x[1].k), ['x', 'x', 'x'], 'se o recado sai antes, elas esperam');
    await C.onBox({ pair: b, aes, off: false }, { content: await C.seal(aes, body, 'box') });
    a.ack = b.got;
    eq([conta(cel, 'Um'), cel.lib.playlists.size], [[0, false], 0], 'e o celular ainda não sabe de nada');
    let done = 0;
    pc.on('checked', (x) => x.last && done++);
    await pc.lib.checkFiles();
    eq([pc.lib.late, done, a.need, [...pc.lib.tracks.values()].every((t) => /^[0-9a-f]{64}$/.test(t.signature) && !('late' in t))], [0, 1, true, true], 'conferidas, com aviso, e os dois vão comparar tudo');
    eq((await pc.store.get('tracks', 'tp1')).signature === pc.lib.any('tp1').signature, true, 'e fica no banco');
    const quer = await encontro();
    eq(conta(cel, 'Um'), [1, true], 'a curtida e a escuta chegam à música do celular');
    eq([quer.pc, quer.cel], [[], ['tp2']], 'ninguém baixa de novo a que já tem');
    eq(cel.lib.playlists.get(mix.id).ids, ['tc1', 'tp2'], 'e a playlist de lá aponta para ela');
    await encontro();
    eq([conta(pc, 'Um'), conta(cel, 'Um'), cel.retro.log.length, pc.retro.log.length, pc.lib.tracks.size], [[1, true], [1, true], 1, 1, 2], 'comparar de novo não dobra nada');
  }

  // 2. O celular mexe na dele enquanto o computador ainda não conferiu, e os dois se encontram no meio.
  {
    const { pc, cel, P, C, a, b, encontro } = await cenario();
    cel.lib.toggleLike('tc1');
    const mix = cel.lib.createPlaylist('Da rua', ['tc1']);
    await escuta(cel, 'tc1', day(21));
    await deliver(cel, pc, a, b);
    const antes = await encontro();
    eq([antes.pc, antes.cel], [[], []], 'no meio da conferência, nenhum baixa o que pode já ter');
    eq([conta(pc, 'Um'), pc.lib.playlists.get(mix.id).ids], [[0, false], ['tc1']], 'e o computador ainda não sabe de qual música é');
    await pc.lib.checkFiles();
    const depois = await encontro();
    eq([conta(pc, 'Um'), pc.lib.playlists.get(mix.id).ids, pc.lib.history.map((h) => h.id)], [[1, true], ['tp1'], ['tp1']], 'depois dela, a curtida, a escuta e a playlist são da música daqui');
    eq([depois.pc, depois.cel], [[], ['tp2']], 'e só passa a que falta');
    pc.lib.addToPlaylist(mix.id, ['tp2']);
    await encontro();
    eq([cel.lib.playlists.get(mix.id).ids, conta(cel, 'Um'), conta(pc, 'Um')], [['tc1', 'tp2'], [1, true], [1, true]], 'a playlist volta inteira, e nada dobra');
  }

  // 3. A Trilha fecha no meio da conferência: o que falta continua marcado no banco, e a conferência continua de onde parou.
  {
    const { pc, cel, P, C, a, b, encontro } = await cenario();
    cel.lib.toggleLike('tc1');
    await pc.lib.checkFiles();
    pc.lib.any('tp1').late = 1, delete pc.lib.any('tp1').signature; // como estava no banco quando fechou
    const quer = await encontro();
    eq([quer.pc, quer.cel, P.manifest(a).map((x) => x[0]), conta(pc, 'Um')], [[], ['tp2'], ['tp2'], [0, false]], 'com uma conferida e outra não, só a conferida passa');
    pc.lib.toggleLike('tp2');
    await pc.lib.checkFiles();
    const fim = await encontro();
    eq([fim.pc, fim.cel, conta(pc, 'Um'), conta(pc, 'Dois')], [[], ['tp2'], [0, true], [0, true]], 'na abertura seguinte, o resto');
    // Uma mudança numa por conferir faz a conferência passar por ela antes de o recado sair.
    pc.lib.any('tp1').late = 1, delete pc.lib.any('tp1').signature;
    pc.lib.toggleLike('tp1');
    await encontro();
    eq([pc.lib.any('tp1').late, conta(cel, 'Um')], [undefined, [0, false]], 'e ela chega já com a chave');
  }

  // 4. Um arquivo que não abre agora (pasta sem permissão, HD desligado) não trava os outros nem as mudanças deles.
  {
    const { pc, cel, P, C, a, b, encontro } = await cenario();
    await pc.store.del('media', 'tp1');
    pc.lib.toggleLike('tp1'), pc.lib.toggleLike('tp2');
    const mix = pc.lib.createPlaylist('Do HD', ['tp2', 'tp1']);
    await pc.lib.checkFiles();
    eq([pc.lib.any('tp1').late, pc.lib.any('tp2').late, pc.lib.late], [1, undefined, 0], 'o que não abriu fica para depois');
    eq([(await encontro()).cel, a.need, cel.lib.playlists.get(mix.id)?.ids], [['tp2'], true, ['tp2', 'tp1']], 'e o outro segue, com a playlist inteira');
  }

  // 5. Os dois têm o mesmo endereço ("CD1/01.mp3", de duas pastas CD1), que dá o mesmo id. No computador, ainda por conferir (2.8.8).
  for (const mesma of [false, true]) {
    const { pc, cel, C, a, b, encontro } = await cenario();
    for (const V of [pc, cel]) V.lib.tracks.clear();
    const poe = async (V, title, n, size, more) => {
      T(V, { id: 'tcd1', title, artists: ['Lia'], album: 'Cais', size, mtime: 5, path: 'CD1/01.mp3', ...more });
      await V.store.put('media', { id: 'tcd1', blob: audio(n, size) });
    };
    const chave = async (n, size) => createHash('sha256').update(createHash('sha256').update(Buffer.from(await audio(n, size).arrayBuffer())).digest()).digest('hex');
    await poe(pc, mesma ? 'Um' : 'Outra', mesma ? 1 : 8, mesma ? 9001 : 9500, { late: 1 });
    await poe(cel, 'Um', 1, 9001, { signature: await chave(1, 9001) });
    pc.lib.rebuild(), cel.lib.rebuild();
    cel.lib.toggleLike('tcd1');
    const mix = cel.lib.createPlaylist('Da rua', ['tcd1']);
    await escuta(cel, 'tcd1', day(22));
    await deliver(cel, pc, a, b);
    await encontro();
    eq([pc.lib.tracks.get('tcd1').plays, pc.lib.tracks.get('tcd1').liked > 0], [0, false], (mesma ? 'a mesma música' : 'outra música') + ' no mesmo endereço, por conferir: nada vai para ela antes de saber');
    await pc.lib.checkFiles();
    const quer = await encontro();
    await encontro();
    const t = pc.lib.tracks.get('tcd1');
    const ids = pc.lib.playlists.get(mix.id).ids;
    eq([t.plays, t.liked > 0, ids.map((id) => id === 'tcd1'), pc.retro.log.length, quer.pc.length], mesma ? [1, true, [true], 1, 0] : [0, false, [false], 1, 1], mesma ? 'conferida, é a mesma: a curtida, a escuta e a playlist chegam a ela, uma vez só' : 'conferida, é outra: nada é dela, e a do celular vem à parte');
    if (!mesma) eq([C.manifest(b).map((x) => x[0]), pc.retro.log[0].id === ids[0]], [['tcd1'], true], 'a escuta e a playlist esperam pela mesma música');
  }
}

/* ---------- uma playlist muda no outro aparelho, com a regra "só as curtidas e as das playlists" (2.8.8) ---------- */
{
  const [pc, cel] = [await device('computador'), await device('celular')];
  const [P, C] = [pc.sync._t, cel.sync._t];
  const [a, b] = [pairOf('pC', 'bbbb000000000002'), pairOf('pC', 'aaaa000000000001')];
  a.rule = b.rule = 'curtidas';
  a.need = b.need = false;
  P.setPairs([a]), C.setPairs([b]);
  const lista = async (k) => {
    for (const n of k) T(cel, { id: 'tx' + n, title: 'Faixa ' + n, path: `m/${n}.mp3`, size: 100 + n, signature: String(n).repeat(64) });
    cel.lib.rebuild();
  };
  await lista([1, 2, 3]);
  T(pc, { id: 'tx1', title: 'Faixa 1', path: 'm/1.mp3', size: 101, signature: '1'.repeat(64) });
  pc.lib.rebuild();
  const mix = cel.lib.createPlaylist('Viagem', ['tx1']);
  await deliver(cel, pc, a, b);
  eq([pc.lib.playlists.get(mix.id)?.ids, a.more], [['tx1'], false], 'a playlist só com o que já está aqui não pede nada');
  cel.lib.addToPlaylist(mix.id, ['tx2']);
  await deliver(cel, pc, a, b);
  eq([pc.lib.playlists.get(mix.id).ids, a.more], [['tx1', 'tx2'], true], 'uma música que não está aqui entrou nela: vale buscar já');
  a.more = false;
  for (const regra of ['tudo', 'nada']) {
    a.rule = regra;
    cel.lib.addToPlaylist(mix.id, ['tx3']);
    await deliver(cel, pc, a, b);
    eq(a.more, false, `com a regra ${regra}, a playlist não muda o que é buscado`);
    cel.lib.removeFromPlaylist(mix.id, [2]);
    await deliver(cel, pc, a, b);
  }
}

/* ---------- as curvas do equalizador ---------- */
{
  // O que vale num aparelho: cada curva e regra com o valor dela, sem depender da ordem no texto.
  const holds = (V) => JSON.stringify([...V.curvas.items(V.eq.lines)].map(([k, x]) => [k, V.curvas.itemValue(x.line)]).sort());
  const curve = (V, artist, title) => (V.curvas.pick(V.eq.data.rules, artist, title) || {}).curve || null;
  const paste = (V, s) => V.eq.commit(V.curvas.paste(V.eq.lines, s).lines, 'colar');
  // Dois aparelhos conectados: { a, b, pa (o par visto de a), pb, send(de, para) }.
  async function two(eqA = true, eqB = true) {
    const a = await device('computador');
    const b = await device('celular');
    const pa = { ...pairOf('par', 'bbbb000000000002'), eq: eqA };
    const pb = { ...pairOf('par', 'aaaa000000000001'), eq: eqB };
    a.sync._t.setPairs([pa]);
    b.sync._t.setPairs([pb]);
    const send = (from) => (from === a ? deliver(a, b, pb, pa) : deliver(b, a, pa, pb));
    return { a, b, pa, pb, send };
  }
  const ONE = 'curva grave = +6 +4 +2 0 0 0 0 0 0 0\ncurva voz = 0 0 -1 0 +1 +2 +2 +1 0 0\nTrio Garoa | * | grave\nTrio Garoa | Chuva | voz\n\n# ===== Playlist Maré =====\nMaré Alta | Farol | -1 0 0 0 0 0 0 0 0 +2';

  const { a, b, pa, pb, send } = await two();
  await paste(a, ONE);
  eq([a.sync._t.log.length, a.sync._t.log[0].op.i.length], [1, 5], 'curvas: colar um texto vira um recado com cada curva e cada regra');
  await send(a);
  eq([holds(b), b.eq.lines.includes('# ===== Playlist Maré ====='), b.eq.copies.length], [holds(a), true, 0], 'curvas: chegam ao outro aparelho, com os blocos');
  eq(b.sync._t.log.length, 0, 'curvas: o que chega não volta');
  await a.eq.commit(a.curvas.save(a.eq.lines, 'voz', [0, 0, 0, 0, 0, 0, 0, 0, 0, 3], false).lines, 'curva');
  eq(a.sync._t.log.slice(1).map((e) => e.op.i.map(([k]) => k)), [['c\u0001voz']], 'curvas: mudar uma manda só ela');
  await send(a);
  eq(b.eq.data.curves.get('voz')[9], 3, 'curvas: a mudança vale no outro');
  eq([b.eq.copies.length, b.eq.copies[0].why], [1, 'aparelho'], 'curvas: antes de receber, o outro guarda uma cópia');
  // excluir no celular leva junto as regras, nos dois
  await b.eq.commit(b.curvas.drop(b.eq.lines, b.curvas.dropCurve(b.eq.lines, 'voz')), 'excluir');
  await send(b);
  eq([a.eq.data.curves.has('voz'), curve(a, 'Trio Garoa', 'Chuva'), holds(a) === holds(b)], [false, 'grave', true], 'curvas: excluir num aparelho exclui no outro, com as regras que a usavam');
  // os dois mudam sem se falar: em cada curva e regra vale a mudança mais nova
  await a.eq.commit(a.curvas.choose(a.eq.lines, 'Trio Garoa', 'Chuva', 'plano', false), 'escolha');
  await flush();
  await b.eq.commit(b.curvas.choose(b.eq.lines, 'Trio Garoa', 'Chuva', 'grave', false), 'escolha');
  await b.eq.commit(b.curvas.save(b.eq.lines, 'leve', [1, 0, 0, 0, 0, 0, 0, 0, 0, 1], true).lines, 'curva');
  await send(a);
  await send(b);
  eq([curve(a, 'Trio Garoa', 'Chuva'), curve(b, 'Trio Garoa', 'Chuva'), a.eq.data.curves.has('leve'), holds(a) === holds(b)], ['grave', 'grave', true, true], 'curvas: mudanças feitas nos dois se juntam');
  // mudar o nome: a curva velha sai, a nova entra e as regras trocam, sem perder nenhuma pelo caminho
  await a.eq.commit(a.curvas.rename(a.eq.lines, 'grave', 'grave-2'), 'curva');
  await send(a);
  eq([curve(b, 'Trio Garoa', 'Outra'), curve(b, 'Trio Garoa', 'Chuva'), b.eq.data.curves.has('grave')], ['grave-2', 'grave-2', false], 'curvas: o nome novo chega na curva e nas regras');
  // a comparação completa conserta o que faltar, e não muda nada quando está tudo igual
  const ver = b.eq.ver;
  await b.sync._t.mergeState(pb, await a.sync._t.buildState(pa));
  eq([b.eq.ver, pb.need], [ver, true], 'curvas: comparar tudo com os dois iguais não mexe no texto');
  b.sync._t.reset();
  await b.eq.commit([], 'excluir');
  b.sync._t.reset();
  await b.sync._t.mergeState(pb, await a.sync._t.buildState(pa));
  eq(holds(b), holds(a), 'curvas: a comparação completa leva todas');

  // Um par da versão anterior confirma o recado sem usar. Quando ele atualiza, recebe todas de uma vez.
  {
    const { a, b, pa, pb, send } = await two(false, false);
    await paste(a, ONE);
    eq(a.sync._t.log.length, 0, 'curvas: enquanto ninguém do outro lado entende curvas, nada vai');
    await paste(b, 'curva samba = 1 0 0 0 0 0 0 0 0 1\nRoda Viva | * | samba');
    a.sync._t.shareEq(pa);
    a.sync._t.shareEq(pa);
    b.sync._t.shareEq(pb);
    eq([pa.eq, a.sync._t.log.length, b.sync._t.log.length], [true, 1, 1], 'curvas: quando ele passa a entender, vão todas, uma vez só');
    await send(a);
    await send(b);
    eq([holds(a) === holds(b), curve(a, 'Roda Viva', 'x'), curve(b, 'Trio Garoa', 'Chuva')], [true, 'samba', 'voz'], 'curvas: os dois ficam com as duas partes');
    eq(a.sync._t.cleanPair({ id: 'x', k: 'y', peer: { id: 'z' } }).eq, false, 'curvas: um par de antes ainda não recebeu nenhuma');
  }
  // Um texto grande vai em vários recados. Entregues um a um, cada um faz sentido com os anteriores.
  {
    const { a, b, pb } = await two();
    const big = Array.from({ length: 40 }, (_, i) => `curva c${i} = ${(i % 15) + 1} 0 0 0 0 0 0 0 0 0`).concat(Array.from({ length: 600 }, (_, i) => `Artista ${i} | Música número ${i} | c${i % 40}`)).join('\n');
    await paste(a, big);
    const each = async () => {
      for (const e of a.sync._t.log.filter((x) => x.seq > pb.got)) {
        const fx = b.sync._t.newFx();
        await b.sync._t.applyOps(pb, [[e.seq, e.op]], fx);
        await b.sync._t.finish(pb, fx);
      }
    };
    const sizes = a.sync._t.log.map((e) => JSON.stringify(e.op).length);
    eq([sizes.length > 5, Math.max(...sizes) < 6200], [true, true], 'curvas: um texto grande vai em recados pequenos');
    pb.need = false;
    await each();
    eq([holds(a) === holds(b), pb.need, b.eq.copies.length], [true, false, 1], 'curvas: recebidos um a um, dá o mesmo texto (e uma cópia só)');
    // todas as regras de c0…c19 passam para c20 e as curvas saem, na mesma mudança
    let lines = a.eq.lines.map((l) => (/\| c1?\d$/.test(l) ? l.replace(/\| c1?\d$/, '| c20') : l)).filter((l) => !/^curva c1?\d =/.test(l));
    await a.eq.commit(lines, 'arquivo');
    await each();
    eq([holds(a) === holds(b), b.eq.data.rules.length, b.eq.data.curves.size], [true, 600, 20], 'curvas: trocar e excluir em vários recados não perde nenhuma regra');
  }
  // Sem espaço para gravar no aparelho que recebe: fica como estava, e nada parece excluído por ele.
  {
    const { a, b, pa, pb, send } = await two();
    await paste(b, 'curva samba = 1 0 0 0 0 0 0 0 0 1');
    await send(b);
    await paste(a, ONE);
    const put = b.store.putMany;
    b.store.putMany = (s, v) => (v.some((x) => x.k === 'eq:texto') ? Promise.reject(new Error('cheio')) : put(s, v));
    const warn = console.warn;
    console.warn = () => {};
    pb.need = false;
    await send(a);
    console.warn = warn;
    b.store.putMany = put;
    eq([b.eq.data.curves.size, b.sync._t.log.length, b.eq.copies.length], [1, 1, 0], 'curvas: sem espaço, o texto fica como estava e nada mais é mandado');
    // O recado já conta como recebido e não vem de novo: sem pedir tudo, essas curvas não chegariam nunca.
    eq([pb.need, pa.ack], [true, 1], 'curvas: o que não coube fica pedido para a próxima conexão');
    await b.sync._t.mergeState(pb, await a.sync._t.buildState(pa));
    eq(holds(a), holds(b), 'curvas: na próxima comparação completa, elas chegam');
  }
  // Uma regra que chega sem a curva dela (um recado perdido no meio) espera, e pede a comparação completa.
  {
    const { a, b, pa, pb } = await two();
    await paste(a, ONE);
    const rows = a.sync._t.log[0].op.i;
    pb.need = false;
    const fx = b.sync._t.newFx();
    await b.sync._t.applyOps(pb, [[1, { k: 'eq', i: rows.filter(([k]) => k[0] === 'r') }]], fx);
    await b.sync._t.finish(pb, fx);
    eq([b.eq.data.rules.length, b.eq.data.errors.length, pb.need], [1, 0, true], 'curvas: regra sem a curva não entra, e o par pede tudo');
    await b.sync._t.mergeState(pb, await a.sync._t.buildState(pa));
    eq(holds(b), holds(a), 'curvas: com tudo, entram as duas');
    // lixo no recado não derruba nada
    const bad = b.sync._t.newFx();
    await b.sync._t.applyOps(pb, [[2, { k: 'eq', i: [null, ['x'], ['c\u0001z', { on: true, t: 5, line: 'curva outra = 1' }], ['c\u0001y', { on: true, t: -1, line: 'curva y = 1' }], ['r\u0001q', { on: true, t: 9, line: 'a | b\n | c' }]] }], [3, { k: 'eq' }], [4, { k: 'futuro', i: 1 }]], bad);
    eq([bad.eq.length, pb.got], [0, 4], 'curvas: o que vem torto é ignorado, e a conta segue');
  }
  // Três aparelhos: o do meio repassa, e a mudança para quando todos já têm.
  {
    const { a, b, pb } = await two();
    const c = await device('tablet');
    const pbc = { ...pairOf('par2', 'cccc000000000003'), eq: true };
    const pc2 = { ...pairOf('par2', 'bbbb000000000002'), eq: true };
    b.sync._t.setPairs([pb, pbc]);
    c.sync._t.setPairs([pc2]);
    await paste(a, ONE);
    await deliver(a, b, pb, a.sync.pairs[0]);
    eq(b.sync._t.log.map((e) => e.skip), ['par'], 'curvas: o aparelho do meio repassa, menos para quem mandou');
    await deliver(b, c, pc2, pbc);
    eq([holds(c), c.sync._t.log.length], [holds(a), 0], 'curvas: chegam ao terceiro aparelho');
  }
  // Desconectar esquece as horas: ao conectar de novo, os dois juntam o que têm, e nada some por causa de antes.
  {
    const { a, b, send } = await two();
    await paste(a, ONE);
    await send(a);
    await a.sync._t.unpair('par');
    eq([a.sync._t.eqs.size, await a.store.kv('sync:eq', null)], [0, null], 'curvas: sem ninguém conectado, não há horas guardadas');
    await a.eq.commit(a.curvas.drop(a.eq.lines, a.curvas.dropCurve(a.eq.lines, 'voz')), 'excluir');
    await a.sync._t.addPair(a.sync._t.cleanPair(pairOf('novo', 'bbbb000000000002')));
    await b.sync._t.addPair(b.sync._t.cleanPair(pairOf('novo', 'aaaa000000000001')));
    const [x, y] = [a.sync.pairs[0], b.sync.pairs[0]];
    await a.sync._t.mergeState(x, await b.sync._t.buildState(y));
    await b.sync._t.mergeState(y, await a.sync._t.buildState(x));
    eq([a.eq.data.curves.has('voz'), holds(a) === holds(b)], [true, true], 'curvas: conectar de novo junta as dos dois');
  }
}

/* ---------- letras da internet (letras.js) ---------- */
{
  const LRC = '[00:01.00]Um\n[00:05.00]Dois\n[00:09.00]Três';
  const load = async (name, webLyr) => {
    const V = await device(name, ['js/artwork.js', 'js/letras.js']);
    V.ui = { settings: { webLyr }, saveSettings() {} };
    Object.assign(V.letras, { available: true, send: async () => null }); // nenhum teste fala com o LRCLIB
    return V;
  };
  const a = await load('computador', true);
  const b = await load('celular');
  const [pa, pb] = [pairOf('par', 'bbbb000000000002'), pairOf('par', 'aaaa000000000001')];
  const ts = ['Achada', 'Sem Letra', 'Instrumental', 'Escolhida', 'Do Arquivo'].map((title, i) => T(a, { id: 'ty' + i, title, artists: ['Lua'], path: `m/${i}.mp3`, size: 4 }));
  await a.lib.setLyrics('ty0', 'auto', LRC, 77);
  await a.lib.setLyrics('ty1', 'none');
  await a.lib.setLyrics('ty2', 'inst');
  await a.lib.setLyrics('ty3', 'mine', 'só o texto', 78);
  Object.assign(ts[4], { lyr: 2 });
  await a.store.put('lyrics', { id: 'ty4', text: LRC });
  const st = await a.sync._t.buildState(pa);
  await b.sync._t.mergeState(pb, st);
  eq([b.letras.on, b.ui.settings.webLyr], [true, true], 'letras: ligadas num aparelho, ligam no outro que nunca respondeu');
  const no = await load('celular', false);
  await no.sync._t.mergeState(pb, st);
  eq([no.letras.on, no.ui.settings.webLyr], [false, false], 'letras: quem desligou continua desligado');
  const got = { pair: pb, recv: { n: 0, miss: 0, bytes: 0 }, result: {}, counts: null, countsN: -1 };
  const send = async (t, change = {}) => {
    const { src, rootId, from, plays, ...rec } = t;
    const r = await a.store.get('lyrics', t.id);
    await b.sync._t.takeTrack(got, { rec: { ...rec, extra: 0, ...change }, lyr: t.lyr && r ? r.text : null, mime: 'audio/mpeg', bytes: 4 }, [new Uint8Array(4).buffer], 4);
  };
  for (const t of ts) await send(t);
  eq(ts.map(({ id }) => b.lib.tracks.get(id)).map((t) => [t.lyr, t.lyrWeb ? [t.lyrWeb.k, t.lyrWeb.ref || 0] : null]), [[2, ['auto', 77]], [0, ['none', 0]], [0, ['inst', 0]], [1, ['mine', 78]], [2, null]], 'letras: a música chega com a letra e com o que a busca já sabe dela');
  eq(ts.map(({ id }) => b.letras.needs(b.lib.tracks.get(id))), [false, false, false, false, false], 'letras: o outro aparelho não procura tudo de novo');
  const strange = T(a, { id: 'ty9', title: 'Estranha', artists: ['Lua'], path: 'm/9.mp3', size: 4 });
  await send(strange, { lyrWeb: { k: 'auto', at: 5, ref: 1 } }); // diz que tem letra, e ela não veio
  eq([b.lib.tracks.get('ty9').lyr, b.lib.tracks.get('ty9').lyrWeb], [0, undefined], 'letras: um registro que não bate com a letra recebida não entra');
}

/* ---------- par guardado ---------- */
eq(PC.cleanPair({ id: 'x', k: 'y', peer: { id: 'z' }, rule: 'esquisita' }).rule, undefined, 'regra desconhecida vira "perguntar"');
eq(PC.cleanPair({ id: 'x' }), null, 'par sem chave é descartado');
const via = { at: 1766388060000, mine: 'host', peer: 'srflx', ip: 4, fails: 2 };
eq(PC.cleanPair({ id: 'x', k: 'y', peer: { id: 'z' }, via }).via, via, 'por onde a última conexão direta abriu fica guardado no par');
eq(['192.168.0.7', '10.1.2.3', '172.20.10.2', '172.40.0.1', '100.64.0.9', '8.8.8.8', 'fe80::1', undefined].map((spot) => PC.cleanPair({ id: 'x', k: 'y', peer: { id: 'z' }, spot }).spot), ['192.168.0.7', '10.1.2.3', '172.20.10.2', '', '', '', '', ''], 'o último endereço do outro só fica guardado quando é de uma rede de casa');

/* ---------- procurar o outro na rede de casa ---------- */
{
  const { candKind, noteCands, netSummary, around } = PC;
  // Linhas como as do Chromium 158 e do Firefox (endereços inventados).
  const MDNS4 = 'candidate:1 1 udp 2113937151 0a1b2c3d-1111-4222-8333-444455556666.local 56786 typ host generation 0 ufrag v/e6 network-cost 999';
  const MDNS6 = 'candidate:2 1 udp 2113939711 9a1b2c3d-1111-4222-8333-444455556666.local 56787 typ host generation 0 ufrag v/e6 network-cost 999';
  const TCP = 'candidate:3 1 tcp 1518280447 0a1b2c3d-1111-4222-8333-444455556666.local 9 typ host tcptype active generation 0 network-id 1';
  const FOX = 'candidate:0 1 UDP 2122252543 7a1b2c3d-1111-4222-8333-444455556666.local 40000 typ host';
  const host = (addr, cost) => `a=candidate:4 1 udp 2122260223 ${addr} 50000 typ host generation 0 ufrag KqhJ network-id 1${cost ? ' network-cost ' + cost : ''}`;
  const STUN = 'candidate:5 1 udp 1677729535 203.0.113.9 50001 typ srflx raddr 192.168.0.20 rport 50000 generation 0 network-cost 999';
  eq([MDNS4, MDNS6, TCP, FOX].map((l) => [candKind(l).kind, candKind(l).door]), [['mdns', 56786], ['mdns', 0], ['mdns', 0], ['mdns', 40000]], 'nome .local: conta a porta, menos quando a prioridade diz que é IPv6 ou é TCP');
  eq([host('192.168.0.20', 10), host('fd00::1', 0), STUN, 'candidate:6 1 udp 1 203.0.113.9 1 typ relay', 'oi'].map(candKind), [{ kind: 'ip', addr: '192.168.0.20', cost: 10 }, { kind: 'ip', addr: 'fd00::1', cost: 0 }, { kind: 'stun', pub: '203.0.113.9', base: '192.168.0.20' }, { kind: 'relay' }, null], 'endereço à mostra, público, repasse e linha estranha');
  const fresh = () => ({ mine: new Set(), peer: new Set(), myPub: new Set(), peerPub: new Set(), home: new Set(), peerHome: new Set(), base: '', doors: new Map(), bare: false, sought: new Set() });
  const sess = (mine, peer) => {
    const s = { net: fresh(), rt: {}, pair: {} };
    noteCands(s, mine.join('\r\n'), true);
    noteCands(s, peer.join('\r\n'), false);
    return s;
  };
  // O Wi-Fi tem custo 10, o cabo 0, e 50 ou 999 é "não sei" (o Android sem a câmera). A operadora e uma VPN (o custo
  // da rede dela mais 1) ficam fora.
  const s1 = sess([host('192.168.42.129', 0), host('192.168.0.20', 999), host('172.16.5.9', 50), host('10.33.1.7', 900), host('10.34.1.7', 250), host('10.8.0.2', 11), host('10.9.0.2', 1), host('169.254.3.4', 0), STUN], [MDNS4, MDNS6, TCP]);
  eq([[...s1.net.home], s1.net.base, [...s1.net.doors], s1.net.bare], [['192.168.42.129', '192.168.0.20', '172.16.5.9'], '192.168.0.20', [[56786, 2113937151]], false], 'endereços daqui que são da rede de casa, e a porta de quem se esconde');
  eq(pc.sync.shows(), true, 'o navegador daqui mostrou o endereço');
  eq(sess([MDNS4], [host('192.168.0.31', 999)]).net.bare, true, 'o outro mostra o endereço: não precisa procurar');
  eq(pc.sync.shows(), false, 'o navegador daqui escondeu o endereço');
  const near = around(s1.net, 0);
  eq([near.slice(0, 5), near.length, new Set(near).size, near.includes('192.168.0.20'), near.includes('192.168.0.254'), near.some((a) => /\.(0|255)$/.test(a))], [['192.168.0.21', '192.168.0.19', '192.168.0.22', '192.168.0.18', '192.168.0.23'], 253, 253, false, true, false], 'a procura começa na rede da internet, pelos números mais perto, e passa uma vez por cada um');
  eq([around(s1.net, 1)[0], around(s1.net, 2)[0], around(s1.net, 3)[0]], ['192.168.42.130', '172.16.5.10', '192.168.0.21'], 'com mais de uma rede, uma por tentativa');
  eq([around(fresh(), 0), around(sess([host('192.168.0.2')], []).net, 0).slice(0, 4)], [[], ['192.168.0.3', '192.168.0.1', '192.168.0.4', '192.168.0.5']], 'sem rede, nada a procurar; na beirada, só números que existem');
  // Os sistemas mesh mais comuns (Deco, eero) juntam quatro pedaços de 254 numa rede só.
  const mesh = (list, turns) => { const s = sess(list, []); return turns.map((t) => around(s.net, t)).map((l) => [l[0], l.length]); };
  eq(mesh([host('192.168.69.20')], [0, 1, 2, 3, 4, 5]), [['192.168.69.21', 253], ['192.168.68.20', 254], ['192.168.70.20', 254], ['192.168.71.20', 254], ['192.168.69.21', 253], ['192.168.68.20', 254]], 'numa rede mesh, um pedaço por tentativa, o daqui primeiro');
  eq(mesh([host('192.168.4.9'), host('192.168.42.129')], [0, 1, 2]), [['192.168.4.10', 253], ['192.168.42.130', 253], ['192.168.5.9', 254]], 'mesh e cabo: as redes daqui antes dos outros pedaços');
  const apart = (a, b) => netSummary(sess(a, b)).apart;
  eq([apart([host('192.168.0.20')], [host('192.168.0.31')]), apart([host('192.168.0.20')], [host('192.168.1.31')]), apart([host('192.168.0.20')], [host('192.168.1.31'), host('192.168.0.9')]), apart([MDNS4], [host('192.168.1.31')])], [false, true, false, null], 'dois roteadores: só quando os dois mostraram o endereço e nenhuma rede é a mesma');
  const duo = (a, b) => apart([host(a)], [host(b)]);
  eq([duo('192.168.68.20', '192.168.71.31'), duo('192.168.7.20', '192.168.4.31'), duo('192.168.8.20', '192.168.9.31'), duo('10.0.1.5', '10.0.7.9'), duo('172.16.1.2', '172.16.9.9'), duo('10.0.1.5', '10.1.1.9'), duo('192.168.0.5', '10.0.0.9')], [false, false, true, null, null, true, true], 'dois roteadores: uma rede mesh é uma só, e em 10.x e 172.x, na dúvida, a tela não afirma');
}

/* ---------- as que faltam conferir, contadas para a pergunta do outro aparelho (2.8.6) ---------- */
{
  const a = await device('computador');
  const { soon, cleanSoon, manifest } = a.sync._t;
  const pa = pairOf('par', 'bbbb000000000002');
  const add = (id, o) => T(a, { id, title: id, artists: ['Lua'], path: `m/${id}.mp3`, ...o });
  add('ts1', { size: 10, signature: 'a'.repeat(64) });
  add('ts2', { size: 20, late: 1 });
  add('ts3', { size: 30, late: 1, liked: 5 });
  add('ts4', { size: 40, late: 1 });
  add('ts5', { size: 50, late: 1, from: pa.id }); // veio dele
  add('ts6', { size: 60, late: 1, src: 'session' }); // não fica guardada aqui
  a.lib.rebuild();
  await a.lib.createPlaylist('Uma', ['ts4', 'ts1']);
  eq([soon(pa), manifest(pa).map((x) => x[0])], [{ n: 3, bytes: 90, fn: 2, fb: 70 }, ['ts1']], 'por conferir: quantas, o tamanho, e as curtidas e das playlists');
  const zero = { n: 0, bytes: 0, fn: 0, fb: 0 };
  eq([undefined, null, 'x', { n: -1, bytes: 9 }, { n: 'a' }, { n: 2, bytes: 9, fn: 5, fb: 50 }, { n: 2.5, bytes: 1e30 }].map(cleanSoon),
    [zero, zero, zero, zero, zero, { n: 2, bytes: 9, fn: 2, fb: 9 }, { n: 2, bytes: 0, fn: 0, fb: 0 }], 'o que o outro diz é conferido; uma versão antiga não diz nada');
}

console.log(fails ? `\n${fails} de ${checks} verificações falharam` : `sincronização: ${checks} verificações ok`);
process.exit(fails ? 1 : 0);
