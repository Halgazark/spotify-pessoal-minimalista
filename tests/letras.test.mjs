// Testes da busca de letras (js/letras.js) e da letra guardada em cada música (library.js), sem navegador e sem
// internet: quem responde é o LRCLIB de mentira de tests/lrclib.mjs.
// Uso: node tests/letras.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lrclib, lrc } from './lrclib.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
for (const f of ['js/util.js', 'js/store.js', 'js/library.js', 'js/repetidas.js', 'js/artwork.js', 'js/letras.js']) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
const { lib: L, letras: A, store, u } = globalThis.V;
const clearSongs = () => [L.tracks, L.spare, L.twin, L.was, L.homes].forEach((m) => m.clear()); // com as cópias e os ids de antes (repetidas.js)
await store.init(); // sem IndexedDB no Node: tudo em memória
let slept = [];
u.sleep = (ms) => (slept.push(ms), new Promise((ok) => setImmediate(ok)));
globalThis.V.ui = { settings: {}, saveSettings() {}, toast() {} };
globalThis.V.player = { current: null };
A.available = true; // no Node não há página

let fails = 0;
let checks = 0;
const eq = (got, want, label) => {
  checks++;
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g !== w) {
    fails++;
    console.log(`✗ ${label}\n    obtido:   ${g}\n    esperado: ${w}`);
  }
};

/* ---------- o título sem o que não muda a letra ---------- */
for (const [title, base, full, ver] of [
  ['Sol', 'Sol', 'Sol', ''],
  ['Sol (feat. Lua)', 'Sol', 'Sol', ''],
  ['Sol [ft. Lua & Mar]', 'Sol', 'Sol', ''],
  ['Sol feat. Lua', 'Sol', 'Sol', ''],
  ['Sol (com Lua)', 'Sol', 'Sol', ''],
  ['Sol (part. Lua)', 'Sol', 'Sol', ''],
  ['Sol (Part. 2)', 'Sol', 'Sol (Part. 2)', ''], // a parte 2 é outra música
  ['Sol (Part II)', 'Sol', 'Sol (Part II)', ''],
  ['Sol - Remastered 2011', 'Sol', 'Sol', ''],
  ['Sol (2011 Remaster)', 'Sol', 'Sol', ''],
  ['Sol - Remasterizado', 'Sol', 'Sol', ''],
  ['Sol (Clipe Oficial) [HD]', 'Sol', 'Sol', ''],
  ['Sol (Deluxe Edition) (Bonus Track)', 'Sol', 'Sol', ''],
  ['Sol - Radio Edit', 'Sol', 'Sol', ''],
  ['Sol (Ao Vivo)', 'Sol', 'Sol (Ao Vivo)', 'vivo'],
  ['Sol - Ao Vivo em Lisboa', 'Sol', 'Sol - Ao Vivo em Lisboa', 'vivo'],
  ['Sol (Live) [feat. Lua] - 2011 Remaster', 'Sol', 'Sol (Live)', 'vivo'],
  ['Sol (Versão Acústica)', 'Sol', 'Sol (Versão Acústica)', 'acustica'],
  ['Sol (Mar Remix)', 'Sol', 'Sol (Mar Remix)', 'remix'],
  ['Live and Let Go', 'Live and Let Go', 'Live and Let Go', ''], // "live" no nome da música não é versão
  ['(Eu Não Vou) Embora', 'Embora', '(Eu Não Vou) Embora', ''],
  ['[Intro]', '[Intro]', '[Intro]', ''],
  ['Trio Garoa - Sol', 'Sol', 'Sol', ''], // o artista repetido no título
  ['Uh-Oh', 'Uh-Oh', 'Uh-Oh', ''],
  ['S.O.L.', 'S.O.L.', 'S.O.L.', ''],
  ['?', '?', '?', ''],
  ['', '', '', ''],
]) {
  const r = A.split(title, 'Trio Garoa');
  eq([r.base, r.full, r.ver], [base, full, ver], `split “${title}”`);
}

/* ---------- o artista ---------- */
for (const [credit, who, want] of [
  ['Lua', 'Lua', true],
  ['LÚA', 'lua', true],
  ['Lua feat. Sol', 'Lua', true],
  ['Sol, Lua', 'Lua', true],
  ['Sol & Lua', 'Lua', true],
  ['Sol; Lua', 'Lua', true],
  ['Lua Nova', 'Lua', false],
  ['Queen Latifa', 'Queen', false],
  ['Jorge e Mateus', 'Jorge & Mateus', true],
  ['Jorge, Mateus', 'Jorge & Mateus', true],
  ['Jorge', 'Jorge & Mateus', false],
  ['A$AP Rocha', 'ASAP Rocha', true],
  ['', 'Lua', false],
]) eq(A.sameArtist(credit, who), want, `sameArtist “${credit}” × “${who}”`);

/* ---------- uma resposta serve? ---------- */
let n = 0;
const T = (o) => {
  const t = { id: 't' + ++n, src: 'blob', artists: ['Lua'], album: 'Céu', albumArtist: '', title: 'Sol', duration: 200, lyr: 0, plays: 0, liked: 0, ...o };
  L.tracks.set(t.id, t);
  L.rebuild();
  return t;
};
const R = (o) => ({ id: 7, trackName: 'Sol', artistName: 'Lua', albumName: 'Céu', duration: 200, instrumental: false, plainLyrics: 'um\ndois', syncedLyrics: lrc('Sol', 8), ...o });
{
  const t = T({});
  const short = (c) => c && [c.lyr, c.ref, c.album, c.gap];
  eq(short(A.judge(R({}), t)), [2, 7, true, 0], 'judge: a mesma música, com os tempos');
  eq(short(A.judge(R({ duration: 203, albumName: 'Outro' }), t)), [2, 7, false, 3], 'judge: 3 s de diferença ainda acompanha');
  eq([short(A.judge(R({ duration: 204 }), t)), A.judge(R({ duration: 204 }), t).text], [[1, 7, true, 4], 'um\ndois'], 'judge: com outra duração, só o texto');
  eq(A.judge(R({ duration: 204, plainLyrics: null }), t).text, lrc('Sol', 8).replace(/^\[[^\]]*\] /gm, ''), 'judge: sem o texto à parte, ele sai dos tempos');
  eq(A.judge(R({ trackName: 'Sol (Ao Vivo)' }), t), null, 'judge: ao vivo não serve para a de estúdio');
  eq(short(A.judge(R({ trackName: 'Sol (Ao Vivo)' }), { ...t, title: 'Sol - Live at Lisboa' })), [2, 7, true, 0], 'judge: ao vivo com ao vivo');
  eq(A.judge(R({ trackName: 'Lua Cheia' }), t), null, 'judge: outro título');
  eq(A.judge(R({ artistName: 'Marte' }), t), null, 'judge: outro artista');
  eq(short(A.judge(R({ trackName: 'Sol (Parte 2)' }), t)), [2, 7, true, 0], 'judge: mesma duração, parênteses a mais no título');
  eq(A.judge(R({ trackName: 'Sol (Parte 2)', duration: 260 }), t), null, 'judge: “Parte 2” com outra duração é outra música');
  eq(short(A.judge(R({ syncedLyrics: null }), t)), [1, 7, true, 0], 'judge: só o texto');
  eq(short(A.judge(R({ syncedLyrics: '[00:01.00] um' }), t)), [1, 7, true, 0], 'judge: menos de 3 versos com tempo não acompanha');
  eq(short(A.judge(R({ syncedLyrics: lrc('Sol', 60) }), t)), [1, 7, true, 0], 'judge: tempos que passam do fim da música não servem');
  eq(short(A.judge(R({ syncedLyrics: null, plainLyrics: null, instrumental: true }), t)), [0, 7, true, 0], 'judge: instrumental');
  eq(A.judge(R({ syncedLyrics: null, plainLyrics: null }), t), null, 'judge: registro sem letra');
  eq(short(A.judge(R({ duration: null }), t)), [1, 7, true, null], 'judge: registro sem duração dá só o texto');
  for (const x of [null, 5, 'x', {}, { trackName: 5, artistName: {} }]) eq(A.judge(x, t), null, 'judge: resposta estranha ' + JSON.stringify(x));
}

/* ---------- os pedidos ---------- */
const fake = lrclib([
  { trackName: 'Sol', artistName: 'Lua', albumName: 'Céu', duration: 200, lines: 8 },
  { trackName: 'Maré', artistName: 'Lua', albumName: 'Mar', duration: 181, text: 'só o texto' },
  { trackName: 'Maré', artistName: 'Lua', albumName: 'Mar (Deluxe)', duration: 183, lines: 9 },
  { trackName: 'Maré', artistName: 'Lua', albumName: 'Outro', duration: 180, lines: 5, id: 77 },
  { trackName: 'Vento', artistName: 'Sol, Lua', albumName: 'Dueto', duration: 150, lines: 4 },
  { trackName: 'Areia', artistName: 'Lua', albumName: 'Céu', duration: 90, instrumental: true },
  { trackName: 'Chuva (Ao Vivo)', artistName: 'Lua', albumName: 'Ao Vivo', duration: 240, lines: 6 },
  { trackName: "D'água", artistName: 'Lua', albumName: 'Céu', duration: 120, lines: 6 },
]);
const reply = async (url) => {
  const r = fake(url);
  if (!r) throw new TypeError('Failed to fetch');
  return new Response(r.status === 204 ? null : r.body, { status: r.status, headers: r.headers });
};
let opts = [];
globalThis.fetch = (url, o) => (opts.push(o), reply(url));
const asked = async (fn) => {
  fake.calls.length = 0;
  const r = await fn();
  return [r, [...fake.calls]];
};
{
  const [c, calls] = await asked(() => A.find(T({})));
  eq([c.lyr, calls], [2, ['get|Sol|Lua|200']], 'find: achou com os tempos, um pedido só; vão só título, artista e duração');
  const [d, calls2] = await asked(() => A.find(T({ title: 'Maré (feat. Mar)', album: 'Mar', duration: 181.4 })));
  eq([d.lyr, d.ref, calls2], [2, 1002, ['get|Maré|Lua|181', 'search|Maré|Lua']], 'find: a primeira só tinha o texto; na lista, a que acompanha, do mesmo álbum antes');
  const [e] = await asked(() => A.find(T({ title: 'Maré', album: '', duration: 180.6 })));
  eq(e.ref, 77, 'find: sem álbum para comparar, a de duração mais parecida');
  const [f, calls3] = await asked(() => A.find(T({ title: 'Vento', duration: 151 })));
  eq([f.lyr, calls3.length], [2, 2], 'find: dueto creditado de outro jeito');
  eq((await A.find(T({ title: 'Areia', duration: 90 }))).lyr, 0, 'find: instrumental');
  eq(await A.find(T({ title: 'Chuva', duration: 240 })), null, 'find: só existe ao vivo');
  eq((await A.find(T({ title: 'Chuva (Live)', duration: 239 }))).lyr, 2, 'find: ao vivo com outro nome');
  eq((await A.find(T({ title: 'D’Água', duration: 120 }))).lyr, 2, 'find: apóstrofo e acento de outro jeito');
  eq(await A.find(T({ title: 'Não Existe' })), null, 'find: não tem');
  const [g, calls4] = await asked(() => A.find(T({ artists: [] })));
  eq([g, calls4], [null, []], 'find: sem artista não pergunta nada');
  const [h, calls5] = await asked(() => A.find(T({ duration: 0 })));
  eq([h.lyr, calls5], [1, ['search|Sol|Lua']], 'find: sem duração, só o texto');
  eq([...new Set(opts.map((o) => JSON.stringify([o.credentials, o.referrerPolicy, o.headers || null])))], ['["omit","no-referrer",null]'], 'os pedidos vão sem cookies, sem página de origem e sem cabeçalho nenhum');
}
{
  const why = (fn) => fn().then((r) => ['ok', r], (e) => [e.message, e.wait || 0]);
  const at = 'https://lrclib.net/api/get?track_name=x&artist_name=y';
  eq(await why(() => A.send(at)), ['ok', null], 'send: 404 do LRCLIB é “não tem”');
  fake.mode = () => ({ status: 404, body: '<html>não achei a página</html>', headers: {} });
  eq(await why(() => A.send(at)), ['fora', 0], 'send: 404 de outra coisa não é “não tem”');
  fake.mode = () => ({ status: 200, body: '<html>entre no Wi-Fi do hotel</html>', headers: {} });
  eq(await why(() => A.send(at)), ['fora', 0], 'send: página no lugar da resposta');
  fake.mode = 'fora';
  eq(await why(() => A.send(at)), ['fora', 0], 'send: erro do servidor');
  fake.mode = 'rede';
  eq(await why(() => A.send(at)), ['rede', 0], 'send: sem internet');
  fake.mode = 'limite';
  eq(await why(() => A.send(at)), ['limite', 1], 'send: o servidor pediu 1 segundo');
  slept = [];
  fake.calls.length = 0;
  eq([await why(() => A.get('get', { track_name: 'Sol', artist_name: 'Lua' })), fake.calls.length, slept], [['fora', 0], 3, [1000, 2000]], 'get: cheio três vezes, espera entre elas e desiste');
  let k = 0;
  fake.mode = () => (++k < 3 ? fake.answer(503, {}, { 'retry-after': '2' }) : 'ok');
  slept = [];
  eq([(await A.get('get', { track_name: 'Sol', artist_name: 'Lua' })).trackName, slept], ['Sol', [2000, 4000]], 'get: na terceira o servidor respondeu');
  fake.mode = 'ok';
}

/* ---------- a letra guardada ---------- */
const lyrics = async (t) => {
  const r = await L.lyricsOf(t);
  return r && [r.text, !!r.synced, r.own];
};
{
  const t = T({ title: 'Guardada', lyr: 1 });
  await store.put('lyrics', { id: t.id, text: 'a do arquivo' });
  await L.setLyrics(t.id, 'none');
  eq([await lyrics(t), t.lyr, t.lyrWeb.k], [['a do arquivo', false, ''], 1, 'none'], 'setLyrics none: a letra fica como está');
  await L.setLyrics(t.id, 'auto', lrc('x', 4), 9);
  eq([await lyrics(t), t.lyr, t.lyrWeb.k, t.lyrWeb.ref, t.lyrWeb.d], [[lrc('x', 4), true, 'a do arquivo'], 2, 'auto', 9, 200], 'setLyrics auto: troca, e a do arquivo fica guardada');
  await L.setLyrics(t.id, 'mine', 'outra, só texto', 10);
  eq([await lyrics(t), t.lyr, t.lyrWeb.k], [['outra, só texto', false, 'a do arquivo'], 1, 'mine'], 'setLyrics mine: outra troca não perde a do arquivo');
  await L.setLyrics(t.id, 'off');
  eq([await lyrics(t), t.lyr, t.lyrWeb.k], [['', false, 'a do arquivo'], 0, 'off'], 'setLyrics off: sem letra, e a do arquivo continua guardada');
  await L.setLyrics(t.id, 'own');
  eq([await lyrics(t), t.lyr, t.lyrWeb.k], [['a do arquivo', false, ''], 1, 'own'], 'setLyrics own: voltou a do arquivo');
  await L.setLyrics(t.id, 'mine', lrc('y', 3), 11);
  eq((await lyrics(t))[2], 'a do arquivo', 'setLyrics: depois de voltar, trocar de novo guarda a do arquivo outra vez');
  const s = T({ title: 'Sem nada' });
  await L.setLyrics(s.id, 'auto', lrc('z', 3), 12);
  eq((await lyrics(s))[2], '', 'setLyrics: sem letra no arquivo não há o que guardar');
  await L.setLyrics(s.id, 'mine', lrc('w', 3), 13);
  eq((await lyrics(s))[2], '', 'setLyrics: a da internet não vira “do arquivo”');
  eq(await L.setLyrics('não existe', 'auto', 'x'), false, 'setLyrics: música que saiu da biblioteca');
  const put = store.put;
  store.put = (st, v) => (st === 'lyrics' ? Promise.reject(new Error('cheio')) : put(st, v));
  const u1 = T({ title: 'Disco cheio' });
  eq([await L.setLyrics(u1.id, 'auto', lrc('x', 3), 5), u1.lyr, u1.lyrWeb], [false, 0, undefined], 'setLyrics: disco cheio não deixa a música dizendo que tem letra');
  store.put = put;
  const clean = (w) => L.cleanLyrWeb(w);
  eq(clean({ k: 'auto', at: 5, d: 10.4, ref: 3, x: 1 }), { k: 'auto', at: 5, d: 10, ref: 3 }, 'cleanLyrWeb: só os campos conhecidos');
  eq([clean(null), clean({ k: 'nova', at: 1 }), clean({ k: 'auto' }), clean('x')], [null, null, null, null], 'cleanLyrWeb: recusa o que não conhece');
}

/* ---------- a busca da biblioteca ---------- */
const DAY = 864e5;
{
  clearSongs();
  const t = T({});
  const ns = (o, force) => A.needs({ ...t, ...o }, force);
  const ago = (k, days, o = {}) => ({ lyrWeb: { k, at: Date.now() - days * DAY, d: 200 }, ...o });
  eq([ns({}), ns({ lyr: 1 }), ns({ lyr: 2 }), ns({ src: 'demo' })], [true, true, false, false], 'needs: falta letra, só o texto, já acompanha, exemplo');
  eq([ns(ago('none', 1)), ns(ago('none', 31)), ns(ago('none', 1), true), ns(ago('inst', 1)), ns(ago('auto', 2, { lyr: 1 }))], [false, true, true, false, false], 'needs: o que não achou só depois de 30 dias, ou na hora com “Procurar de novo”');
  eq(['mine', 'own', 'off'].map((k) => ns(ago(k, 400), true)), [false, false, false], 'needs: escolha da pessoa nunca é tocada');
  eq([ns(ago('none', 1, { duration: 230 })), ns(ago('none', 1, { duration: 202 }))], [true, false], 'needs: a duração foi corrigida ao tocar');
}
{
  clearSongs();
  A.on = true;
  const [a, b, c, d, e, f] = [
    T({ title: 'Não Existe', plays: 9 }),
    T({}),
    T({ title: 'Maré', duration: 181, lyr: 1 }),
    T({ title: 'Areia', duration: 90 }),
    T({ title: 'De Exemplo', src: 'demo' }),
    T({ title: 'Vento', duration: 151, lyr: 2 }),
  ];
  await store.put('lyrics', { id: c.id, text: 'texto do arquivo' });
  V.player.current = d.id;
  const told = [];
  V.on('lyrics', (id) => told.push(id));
  const [, calls] = await asked(() => A.run());
  eq(calls[0], 'get|Areia|Lua|90', 'run: a que está tocando vai na frente');
  eq(calls.filter((x) => x.startsWith('get')), ['get|Areia|Lua|90', 'get|Não Existe|Lua|200', 'get|Sol|Lua|200', 'get|Maré|Lua|181'], 'run: depois as mais ouvidas; exemplo e a que já acompanha não são procuradas');
  eq([a, b, c, d, e, f].map((t) => [t.lyr, t.lyrWeb ? t.lyrWeb.k : '']), [[0, 'none'], [2, 'auto'], [2, 'auto'], [0, 'inst'], [0, ''], [2, '']], 'run: o que ficou em cada música');
  eq((await lyrics(c))[2], 'texto do arquivo', 'run: o texto do arquivo fica guardado quando chega uma que acompanha');
  eq([A.running, A.done, A.total, A.error], [false, 4, 4, ''], 'run: terminou');
  eq(told.filter((x) => x === b.id).length, 2, 'cada música avisa a tela ao começar a procura e ao terminar');
  eq(A.statusText(), '3 músicas com letra que acompanha, 2 sem letra.', 'o que Ajustes mostra no fim');
  eq((await asked(() => A.run()))[1], [], 'run: nada para procurar de novo no mesmo dia');
  eq((await asked(() => A.run(true)))[1].length, 4, '“Procurar de novo”: só as que não têm letra que acompanhe');
  eq(await A.stateOf(a), 'nada', 'stateOf: não achou');
  eq([A.stateOf(d), A.stateOf(e), A.stateOf(null)], ['inst', '', ''], 'stateOf: instrumental, exemplo, nada tocando');
}
{
  // a pessoa escolhe outra letra enquanto a busca espera a resposta
  clearSongs();
  const t = T({});
  let go;
  A.send = (url) => new Promise((ok) => (go = () => ok(fake(url) && JSON.parse(fake(url).body))));
  const p = A.look(t);
  eq([A.stateOf(t), A.look(t) === p], ['busca', true], 'look: uma procura de cada vez para a mesma música');
  await L.setLyrics(t.id, 'mine', 'a escolhida', 3);
  go();
  await p;
  eq((await lyrics(t))[0], 'a escolhida', 'look: a escolha feita no meio da busca vale mais');
  // desligada no meio
  clearSongs();
  const s = T({ title: 'Não Existe' });
  const q = A.look(s);
  A.on = false;
  go();
  eq([await q.catch((e) => e.message), s.lyrWeb, A.stateOf(s)], ['parado', undefined, 'oferta'], 'look: desligar no meio não faz o segundo pedido nem marca “não tem”');
  A.on = true;
  A.send = undefined;
}
{
  // O serviço fora do ar não marca a biblioteca como sem letra. O módulo é lido de novo para começar do zero.
  vm.runInThisContext(fs.readFileSync(path.join(root, 'js/letras.js'), 'utf8'), { filename: 'js/letras.js' });
  const B = globalThis.V.letras;
  B.available = B.on = true;
  clearSongs();
  const ts = Array.from({ length: 6 }, (_, i) => T({ title: 'Faixa ' + i }));
  fake.mode = 'fora';
  let [, calls] = await asked(() => B.run());
  eq([calls.length, B.error, B.running, ts.filter((t) => t.lyrWeb).length], [3, 'fora', false, 0], 'run: três respostas estranhas seguidas param a busca, sem marcar nada');
  eq([B.stateOf(ts[0]), B.stateOf(ts[5]), /não respondeu/.test(B.statusText())], ['fora', 'busca', true], 'as que falharam dizem que a busca não respondeu');
  fake.mode = 'rede';
  [, calls] = await asked(() => B.run());
  eq([calls.length, B.error], [1, 'fora'], 'run: sem resposta nenhuma, para na primeira');
  fake.mode = 'ok';
  await B.run();
  eq([B.error, ts.filter((t) => t.lyrWeb && t.lyrWeb.k === 'none').length], ['', 6], 'run: quando o serviço volta, continua de onde parou');
}

{
  // disco cheio: a letra achada não cabe, e a busca para em vez de pedir uma por uma
  const B = globalThis.V.letras;
  clearSongs();
  const [a, b] = [T({}), T({ title: 'Vento', duration: 150 })];
  const put = store.put;
  store.put = (st, v) => (st === 'lyrics' ? Promise.reject(new Error('cheio')) : put(st, v));
  const [, calls] = await asked(() => B.run());
  eq([calls.length, B.error, B.running, a.lyr, a.lyrWeb, B.stateOf(a)], [1, 'disco', false, 0, undefined, 'disco'], 'run: com o disco cheio, para na primeira e diz por quê');
  store.put = put;
  await B.run(true);
  eq([B.error, a.lyr, b.lyr], ['', 2, 2], 'run: com espaço de novo, “Procurar de novo” traz as letras');
}
{
  // a música sai da biblioteca enquanto a letra dela é gravada
  clearSongs();
  const t = T({ title: 'De Saída' });
  await store.put('tracks', t);
  const p = L.setLyrics(t.id, 'auto', 'uma letra', 5);
  L.tracks.delete(t.id);
  await store.del('tracks', t.id);
  eq([await p, (await store.get('tracks', t.id)) || null], [true, null], 'setLyrics: uma música que saiu no meio não volta para o banco');
}
{
  // Músicas adicionadas no meio da busca da biblioteca: ela terminava sem olhar para elas, que só eram procuradas quando
  // o app abria de novo. O módulo é lido outra vez, com o aviso da biblioteca chegando na hora.
  const { debounce } = u;
  const timeout = globalThis.setTimeout;
  u.debounce = (fn) => fn;
  vm.runInThisContext(fs.readFileSync(path.join(root, 'js/letras.js'), 'utf8'), { filename: 'js/letras.js' });
  u.debounce = debounce;
  const B = globalThis.V.letras;
  B.available = B.on = true;
  clearSongs();
  globalThis.addEventListener = () => {};
  globalThis.setTimeout = () => 0; // sem a busca que começa 5 s depois de abrir
  B.start();
  globalThis.setTimeout = timeout;
  const ts = [T({}), T({ title: 'Não Existe' })];
  const first = B.run();
  ts.push(T({ title: 'Vento', duration: 150 }));
  V.emit('library');
  eq([B.running, B.total], [true, 2], 'a busca começou só com as duas de antes');
  await first;
  for (let i = 0; i < 500 && B.running; i++) await new Promise((ok) => setImmediate(ok));
  eq(ts.map((t) => t.lyrWeb && t.lyrWeb.k), ['auto', 'none', 'auto'], 'run: a música que chega no meio da busca é procurada em seguida');
  eq([B.running, B.todo().length], [false, 0], 'run: e a busca termina');
}
{
  // arquivos de texto de programas antigos
  const read = (bytes) => u.readText(new Blob([new Uint8Array(bytes)]));
  eq(await read([0x5b, 0xc3, 0xa9]), '[é', 'readText: UTF-8');
  eq(await read([0xef, 0xbb, 0xbf, 0x61]), 'a', 'readText: UTF-8 com marca no começo');
  eq(await read([0x63, 0x61, 0x6e, 0xe7, 0xe3, 0x6f]), 'canção', 'readText: Windows-1252');
  eq(await read([0xff, 0xfe, 0xe9, 0x00, 0x21, 0x00]), 'é!', 'readText: UTF-16');
  eq(await read([0xfe, 0xff, 0x00, 0xe9, 0x00, 0x21]), 'é!', 'readText: UTF-16 com os bytes trocados');
}

console.log(`${fails ? '✗' : '✓'} ${checks - fails}/${checks} verificações`);
process.exit(fails ? 1 : 0);
