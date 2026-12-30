// Testes das músicas repetidas (js/repetidas.js e a parte delas em js/library.js), sem navegador: quais são a mesma, qual
// arquivo aparece, o que passa de um para o outro, os álbuns que se juntam e a limpeza das cópias idênticas.
// Uso: node tests/repetidas.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
globalThis.CustomEvent ||= class extends Event {
  constructor(type, o) {
    super(type);
    this.detail = o && o.detail;
  }
};
for (const f of ['js/util.js', 'js/store.js', 'js/tags.js', 'js/library.js', 'js/repetidas.js', 'js/retro.js']) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
const V = globalThis.V;
const { lib: L, repetidas: R, store } = V;

let fails = 0;
let checks = 0;
const eq = (got, want, label) => {
  checks++;
  const [g, w] = [JSON.stringify(got), JSON.stringify(want)];
  if (g === w) return;
  fails++;
  console.log(`✗ ${label}\n    obtido:   ${g && g.slice(0, 600)}\n    esperado: ${w && w.slice(0, 600)}`);
};
const flush = () => new Promise((r) => setTimeout(r, 20));

let serial = 0;
const song = (file, o = {}) => {
  const n = ++serial;
  return {
    id: 't' + n.toString(36), src: 'blob', path: file, name: file.split('/').pop(), size: 1000 + n, mtime: 1, added: n, title: 'Aurora', artists: ['Vento Norte'], albumArtist: '', album: 'Dia Claro', year: 0, track: 1, trackTotal: 0,
    disc: 0, discTotal: 0, genre: '', compilation: false, duration: 200, codec: 'MP3', sampleRate: 44100, bits: 0, channels: 2, bitrate: 320000, lossless: false, cover: null, lyr: 0, plays: 0, lastPlayed: 0, liked: 0, ...o,
  };
};
const FLAC = { codec: 'FLAC', lossless: true, bits: 16, bitrate: 0 };
const clear = () => {
  for (const m of [L.tracks, L.spare, L.twin, L.was, L.homes, L.joined, L.playlists, L.roots, L.art.a, L.art.r]) m.clear();
  L.history = [];
};
const put = (...list) => {
  for (const t of list.flat()) L.tracks.set(t.id, t);
  L.rebuild();
};
const names = (ids) => [...ids].map((id) => L.any(id).name);
const albums = () => [...L.albums.values()].map((a) => [a.title, a.tracks.length]);
await store.init();

/* ---------- quais são a mesma ---------- */
{
  const A = 'Vento Norte/Dia Claro/01 Aurora.mp3';
  const B = 'Vento Norte/Dia Claro/Vento Norte - Aurora.mp3';
  const C = 'Baixados/Dia Claro/01 Aurora.mp3';
  const cases = [
    ['o mesmo, com outro nome na mesma pasta', [A], [B], true],
    ['o mesmo, em outra pasta', [A], [C], true],
    ['MP3 e FLAC', [A], [B, FLAC], true],
    ['acento, maiúscula e pontuação do título', [A, { title: 'Manhã… Clara!' }], [B, { title: 'manha clara' }], true],
    ['a participação escrita só em um', [A, { title: 'Aurora (feat. Lia Mar)' }], [B, { title: 'Aurora' }], true],
    ['a participação sem parênteses', [A, { title: 'Aurora feat. Lia Mar' }], [B, { title: 'Aurora (part. Lia Mar)' }], true],
    ['"(Part. 2)" é do título', [A, { title: 'Aurora (Part. 2)', track: 0 }], [B, { title: 'Aurora', track: 0 }], false],
    ['"(Part. II)" também', [A, { title: 'Aurora (Part. II)', track: 0 }], [B, { title: 'Aurora', track: 0 }], false],
    ['ao vivo é outra música', [A, { title: 'Aurora (Ao Vivo)' }], [B, { title: 'Aurora' }], false],
    ['remix é outra música', [A, { title: 'Aurora (Remix)' }], [B, { title: 'Aurora' }], false],
    ['outro número de faixa', [A, { track: 1 }], [B, { track: 9 }], false],
    ['outro disco', [A, { disc: 1 }], [B, { disc: 2 }], false],
    ['disco 1 e sem disco', [A, { disc: 1 }], [B, { disc: 0 }], true],
    ['outro artista, no mesmo álbum', [A], [B, { artists: ['Lia Mar'] }], false],
    ['mesmo tamanho com artistas incompatíveis', [A, { size: 150 }], [B, { size: 150, artists: ['Lia Mar'] }], false],
    ['um dos artistas em comum', [A, { artists: ['Vento Norte', 'Lia Mar'] }], [B, { artists: ['lia mar'] }], true],
    ['sem artista em um deles, no mesmo álbum', [A], [B, { artists: [] }], true],
    ['mesma pasta: durações medidas de jeitos diferentes', [A, { duration: 200 }], [B, { duration: 215 }], true],
    ['mesma pasta: durações longe demais', [A, { duration: 200 }], [B, { duration: 240 }], false],
    ['outra pasta: até 3%', [A, { duration: 200 }], [C, { duration: 205 }], true],
    ['outra pasta: mais que isso', [A, { duration: 200 }], [C, { duration: 212 }], false],
    ['sem o número em um deles: até 2 s', [A, { duration: 200 }], [B, { duration: 201.5, track: 0 }], true],
    ['sem o número em um deles: 3 s é outra', [A, { duration: 200 }], [B, { duration: 203, track: 0 }], false],
    ['título que não diz nada: até 1 s', [A, { title: 'Faixa 1', duration: 200 }], [B, { title: 'Faixa 1', duration: 203 }], false],
    ['sem duração, com álbum e número', [A, { duration: 0 }], [B], true],
    ['sem duração e sem número, de tamanhos diferentes', [A, { duration: 0, track: 0 }], [B, { track: 0 }], false],
    ['outro álbum', [A], [B, { album: 'Noite Escura' }], false],
    ['sem álbum: mesmo artista e mesmo tempo', ['a.mp3', { album: '', track: 0 }], ['b.mp3', { album: '', track: 0, duration: 200.4 }], true],
    ['sem álbum: outro tempo', ['a.mp3', { album: '', track: 0 }], ['b.mp3', { album: '', track: 0, duration: 202 }], false],
    ['sem álbum e sem artista', ['a.mp3', { album: '', track: 0, artists: [] }], ['b.mp3', { album: '', track: 0, artists: [] }], false],
    ['sem álbum e sem artista, do mesmo tamanho', ['a.mp3', { album: '', track: 0, artists: [], size: 7 }], ['b.mp3', { album: '', track: 0, artists: [], size: 7 }], true],
    ['a pessoa separou', [A, { solo: 1 }], [B], false],
  ];
  for (const [label, a, b, want] of cases) {
    const [x, y] = [song(...a), song(...b)];
    eq([R.like(x, y), R.like(y, x)], [want, want], `iguais? ${label}`);
  }
}

/* ---------- qual delas aparece ---------- */
{
  const best = (label, list, want, leaving) => {
    const ts = list.map(([p, o]) => song(p, o));
    for (const order of [ts, [...ts].reverse()]) {
      const twin = R.find(order, new Set((leaving || []).map((i) => ts[i].id)));
      const left = ts.filter((t) => !twin.has(t.id));
      eq([left.length, left[0].name, [...new Set(twin.values())]], [1, want, [left[0].id]], `aparece: ${label}`);
    }
  };
  const at = (name, o) => ['Dia Claro/' + name, o];
  best('FLAC antes de MP3', [at('a.mp3', { bitrate: 320000 }), at('b.flac', FLAC)], 'b.flac');
  best('24 bits antes de 16', [at('a.flac', { ...FLAC, bits: 24, sampleRate: 96000 }), at('b.flac', FLAC)], 'a.flac');
  best('320 antes de 128 kbps', [at('a.mp3', { bitrate: 128000 }), at('b.mp3', { bitrate: 320000 })], 'b.mp3');
  best('Opus de 128 kbps antes de MP3 de 160', [at('a.opus', { codec: 'Opus', bitrate: 128000 }), at('b.mp3', { bitrate: 160000 })], 'a.opus');
  best('taxas quase iguais: a guardada na Trilha', [at('a.mp3', { bitrate: 256000, src: 'handle', rootId: 'd1' }), at('b.mp3', { bitrate: 254000 })], 'b.mp3');
  best('a que toca agora antes da melhor', [at('a.flac', { ...FLAC, src: 'session' }), at('b.mp3', {})], 'b.mp3');
  best('a que ainda existe no outro aparelho', [at('a.flac', { ...FLAC, from: 'p', old: 1 }), at('b.mp3', { from: 'p' })], 'b.mp3');
  best('iguais em tudo: a do outro aparelho', [at('a.mp3', {}), at('b.mp3', { from: 'p' })], 'b.mp3');
  best('a que está de saída só se não houver outra', [at('a.flac', FLAC), at('b.mp3', { bitrate: 128000 })], 'b.mp3', [0]);
  best('três arquivos da mesma música', [at('a.mp3', { bitrate: 128000 }), at('b.mp3', { bitrate: 192000 }), at('c.flac', FLAC)], 'c.flac');
  // Só desempate: qualquer ordem, qualquer aparelho, o mesmo resultado.
  const x = [song('Dia Claro/a.mp3', { size: 9 }), song('Dia Claro/b.mp3', { size: 9 })];
  eq([...R.find(x)], [...R.find([...x].reverse())], 'aparece: iguais em tudo, a escolha não depende da ordem');
}

/* ---------- pastas diferentes: quando dois álbuns de mesmo nome são um só ---------- */
{
  const disc = (dir, titles, o = {}) => titles.map((title, i) => song(`${dir}/${String(i + 1).padStart(2, '0')} ${title}.mp3`, { title, track: i + 1, duration: 180 + 7 * i, ...o }));
  const ten = ['Um', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez'];
  const two = (label, a, b, tracks, sizes) => {
    clear();
    put(a, b);
    eq([L.tracks.size, albums().map((x) => x[1]).sort((p, q) => q - p)], [tracks, sizes], `pastas: ${label}`);
  };
  two('o álbum inteiro nas duas', disc('Vento Norte/Dia Claro', ten), disc('Baixados/Dia Claro', ten), 10, [10]);
  two('três faixas soltas do álbum', disc('Vento Norte/Dia Claro', ten), disc('Baixados/Dia Claro', ten.slice(0, 3)), 10, [10]);
  two('metade das faixas da menor em comum', disc('Vento Norte/Dia Claro', ten.slice(0, 6)), [...disc('Baixados/Dia Claro', ten.slice(0, 2)), song('Baixados/Dia Claro/x.mp3', { title: 'Extra', track: 11 }), song('Baixados/Dia Claro/y.mp3', { title: 'Outra', track: 12 })], 8, [8]);
  two('menos da metade: dois álbuns, nada some', disc('Vento Norte/Dia Claro', ten.slice(0, 6)), [...disc('Baixados/Dia Claro', ten.slice(0, 1)), song('Baixados/Dia Claro/x.mp3', { title: 'Extra', track: 11 }), song('Baixados/Dia Claro/y.mp3', { title: 'Outra', track: 12 })], 9, [6, 3]);
  two('anos que se contradizem: duas edições', disc('Vento Norte/Dia Claro', ten, { year: 1998 }), disc('Baixados/Dia Claro', ten, { year: 2015 }), 20, [10, 10]);
  two('o ano só em uma', disc('Vento Norte/Dia Claro', ten, { year: 1998 }), disc('Baixados/Dia Claro', ten), 10, [10]);
  two('"Grandes Sucessos" de dois artistas', disc('Vento Norte/Sucessos', ten, { album: 'Grandes Sucessos' }), disc('Lia Mar/Sucessos', ten, { album: 'Grandes Sucessos', artists: ['Lia Mar'] }), 20, [10, 10]);
  // As músicas que só uma das pastas tem entram no mesmo álbum, na ordem das faixas.
  clear();
  put(disc('Vento Norte/Dia Claro', ten.slice(0, 6)), disc('Baixados/Dia Claro', ten));
  eq([albums(), names([...L.albums.values()][0].tracks).map((n) => n.slice(0, 2))], [[['Dia Claro', 10]], ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10']], 'pastas: o álbum completo, em ordem, com as que só uma delas tem');
  // Sem álbum, a pasta não prova nada: só as da mesma pasta se juntam.
  clear();
  put(song('a/Aurora.mp3', { album: '', track: 0 }), song('b/Aurora.mp3', { album: '', track: 0 }));
  eq(L.tracks.size, 1, 'sem álbum: a mesma, em qualquer pasta');
}

/* ---------- o que passa para a que aparece ---------- */
{
  clear();
  const a = song('Dia Claro/a.mp3', { bitrate: 128000, plays: 3, lastPlayed: 50, liked: 40, likedAt: 40, added: 10, cover: 'c1' });
  const b = song('Dia Claro/b.flac', { ...FLAC, plays: 4, lastPlayed: 70, added: 90 });
  const c = song('Dia Claro/c.mp3', { title: 'Meio-dia', track: 2 });
  const pl = { id: 'p1', name: 'Manhãs', ids: [c.id, a.id, b.id, c.id], created: 1, updated: 5 };
  L.playlists.set(pl.id, pl);
  const p2 = { id: 'p2', name: 'Uma', ids: [a.id], created: 1, updated: 6 };
  L.playlists.set(p2.id, p2);
  L.history = [{ id: a.id, at: 50, src: null }, { id: c.id, at: 20, src: null }];
  let news = null;
  V.on('gemeas', (d) => (news = [...d]));
  put(a, b, c);
  const T = L.tracks.get(b.id);
  eq([L.tracks.size, L.spare.size, names(L.spare.keys())], [2, 1, ['a.mp3']], 'passa: uma aparece, a outra espera');
  eq([T.plays, T.lastPlayed, T.liked, T.likedAt, T.added, T.cover], [7, 70, 40, 40, 10, 'c1'], 'passa: plays somados, curtida, a última vez, a data em que chegou e a capa');
  eq([a.plays, a.liked, a.lastPlayed], [0, 0, 0], 'passa: a cópia fica zerada, para a conta não se repetir');
  eq([pl.ids, pl.updated, p2.ids, p2.updated], [[c.id, b.id, c.id], 5, [b.id], 6], 'passa: na playlist entra uma vez, no lugar dela; as repetições da pessoa e a data continuam');
  eq(L.history.map((h) => h.id), [b.id, c.id], 'passa: tocadas recentemente');
  eq(news, [[a.id, b.id]], 'passa: o player fica sabendo');
  eq([L.shown(a.id), L.find(a.id) === T, L.any(a.id) === a, L.twinsOf(b.id), L.twinsOf(a.id), [...L.copies()]], [b.id, true, true, [a.id], [b.id], [[b.id, [a.id]]]], 'passa: os dois ids falam da mesma música');
  eq([L.stats().tracks, L.stats().copies, L.stats().spare], [2, 1, a.size], 'passa: as contas de Ajustes');
  eq([L.search('aurora').tracks, L.sorted([a.id, b.id], 'title')], [[b.id], [b.id]], 'passa: a busca acha uma só');
  news = null;
  L.rebuild();
  L.rebuild();
  eq([T.plays, pl.ids.length, news], [7, 3, null], 'passa: refazer a conta não soma de novo nem avisa de novo');
  // Separar e juntar de novo.
  L.setApart(a.id, true);
  eq([L.tracks.size, L.spare.size, a.solo], [3, 0, 1], 'separar: as duas aparecem');
  L.rebuild();
  eq(L.tracks.size, 3, 'separar: continua assim');
  L.setApart(a.id, false);
  eq([L.tracks.size, L.spare.size, 'solo' in a, T.plays], [2, 1, false, 7], 'separar: e dá para voltar atrás');
  // A letra: a que a pessoa escolheu, ou a mais completa.
  clear();
  const m = song('Dia Claro/a.mp3', { bitrate: 128000, lyr: 2 });
  const n = song('Dia Claro/b.flac', { ...FLAC, lyr: 1 });
  await store.put('lyrics', { id: m.id, text: '[00:01.00]Um verso' });
  await store.put('lyrics', { id: n.id, text: 'Um verso' });
  put(m, n);
  await flush();
  eq([n.lyr, (await store.get('lyrics', n.id)).text], [2, '[00:01.00]Um verso'], 'passa: a letra que acompanha a música');
}

/* ---------- arquivos que saem ---------- */
{
  const three = () => {
    clear();
    const a = song('Dia Claro/a.flac', { ...FLAC, plays: 5, liked: 9 });
    const b = song('Dia Claro/b.mp3', { bitrate: 192000 });
    const c = song('Dia Claro/c.mp3', { title: 'Meio-dia', track: 2 });
    L.playlists.set('p1', { id: 'p1', name: 'Manhãs', ids: [a.id, c.id], created: 1, updated: 5 });
    put(a, b, c);
    return [a, b, c];
  };
  let out = [];
  V.on('removed', (l) => out.push(l.map((t) => t.name)));
  // O arquivo sumiu da pasta (ou do outro aparelho): a música continua no outro, com tudo dela.
  let [a, b, c] = three();
  await L.removeTracks([a.id], true);
  eq([[...L.tracks.keys()].sort(), L.spare.size, b.plays, b.liked, L.playlists.get('p1').ids], [[b.id, c.id], 0, 5, 9, [b.id, c.id]], 'some o arquivo que aparecia: a música continua no outro');
  eq([L.shown(a.id), L.was.get(a.id), out], [b.id, b.id, [['a.flac']]], 'o id antigo continua sendo dela');
  // Uma lista guardada antes (o "Desfazer" de um aviso, uma tela aberta) ainda traz o id de antes: entra a que aparece.
  const p1 = L.playlists.get('p1');
  L.setPlaylistIds('p1', [c.id, a.id]);
  eq(p1.ids, [c.id, b.id], 'desfazer com o id de antes: a música volta para a playlist');
  eq([L.addToPlaylist('p1', [a.id]), p1.ids], [0, [c.id, b.id]], 'pôr com o id de antes a que já está lá não repete');
  L.setPlaylistIds('p1', [c.id]);
  eq([L.addToPlaylist('p1', [a.id, b.id]), p1.ids], [1, [c.id, b.id]], 'os dois ids são uma música só');
  eq(L.createPlaylist('Noites', [a.id, c.id]).ids, [b.id, c.id], 'e numa playlist nova também');
  // As duas somem.
  [a, b, c] = three();
  await L.removeTracks([a.id, b.id], true);
  eq([[...L.tracks.keys()], L.spare.size], [[c.id], 0], 'somem os dois arquivos: a música sai');
  // A pessoa remove a música: saem todos os arquivos dela.
  [a, b, c] = three();
  out = [];
  await L.removeTracks([a.id]);
  eq([[...L.tracks.keys()], L.spare.size, out], [[c.id], 0, [['a.flac', 'b.mp3']]], 'a pessoa remove: os outros arquivos vão junto');
  // Só as cópias.
  [a, b, c] = three();
  await store.putMany('tracks', [a, b, c]);
  eq([await L.dropCopies([a.id, b.id, c.id]), L.tracks.size, L.spare.size, L.shown(b.id)], [1, 2, 0, a.id], 'apagar as cópias: só as escondidas, e a música fica');
  eq([!!(await store.get('tracks', b.id)), !!(await store.get('tracks', a.id))], [false, true], 'apagar as cópias: no banco também');
}

/* ---------- álbuns que se juntam ---------- */
{
  const disc = (dir, list, o = {}) => list.map(([title, track]) => song(`${dir}/${track} ${title}.mp3`, { title, track, ...o }));
  clear();
  const big = disc('Vento Norte/Dia Claro', [['Um', 1], ['Dois', 2], ['Três', 3]]);
  put(big);
  const idBig = [...L.albums.keys()][0];
  clear();
  const small = disc('Baixados/Dia Claro', [['Um', 1], ['Quatro', 4]], { bitrate: 128000 });
  put(small);
  const idSmall = [...L.albums.keys()][0];
  L.art.a.set(idSmall, { cover: 'c9', by: 'manual', src: 'arquivo', at: 5 });
  L.history = [{ id: small[1].id, at: 5, src: { type: 'album', id: idSmall, name: 'Dia Claro' } }];
  put(big);
  eq([albums(), idBig !== idSmall, [...L.albums.keys()]], [[['Dia Claro', 4]], true, [idBig]], 'juntar: um álbum, com o endereço da pasta que tem mais');
  eq([L.album(idSmall).id, L.album(idBig).id, L.album('a0')], [idBig, idBig, undefined], 'juntar: o endereço antigo abre o álbum certo');
  eq([L.art.a.get(idBig).cover, L.history[0].src.id], ['c9', idBig], 'juntar: a capa escolhida e as tocadas recentemente vão junto');
  // A cópia que mostrava que eram o mesmo álbum sai: ele continua um só, também depois de reabrir.
  eq(await L.dropCopies([small[0].id]), 1, 'juntar: a cópia sai');
  L.rebuild();
  eq([albums(), L.album(idSmall).id], [[['Dia Claro', 4]], idBig], 'juntar: sem a cópia, continua um álbum só');
  await flush();
  const kept = [...L.tracks.values()];
  clear();
  await store.clear('tracks');
  await store.putMany('tracks', kept);
  await store.clear('playlists');
  await L.load();
  eq([albums(), L.shown(small[0].id)], [[['Dia Claro', 4]], big[0].id], 'juntar: e ao abrir a Trilha de novo');
}

/* ---------- a limpeza: só as idênticas, byte a byte ---------- */
{
  await store.clear('tracks');
  clear();
  const bytes = (n, seed, at = -1) => {
    const b = new Uint8Array(n);
    for (let i = 0; i < n; i++) b[i] = (i * 31 + seed) & 255;
    if (at >= 0) b[at] ^= 1;
    return new Blob([b]);
  };
  const BIG = (1 << 20) * 2 + 7; // passa de dois blocos da leitura e não é múltiplo de 4
  eq([await R.equal(bytes(BIG, 1), bytes(BIG, 1)), await R.equal(bytes(BIG, 1), bytes(BIG, 1, BIG - 1)), await R.equal(bytes(BIG, 1), bytes(BIG, 1, 1 << 20)), await R.equal(bytes(BIG, 1), bytes(BIG + 1, 1)), await R.equal(bytes(0, 1), bytes(0, 1)), await R.equal(null, bytes(4, 1))], [true, false, false, false, false, false], 'limpeza: compara até o último byte');
  const add = async (file, blob, o = {}) => {
    const t = song(file, { size: blob.size, ...o });
    await store.put('media', { id: t.id, blob });
    L.tracks.set(t.id, t);
    return t;
  };
  const a = await add('Dia Claro/a.mp3', bytes(5000, 1), { plays: 2 });
  const b = await add('Dia Claro/b.mp3', bytes(5000, 1), { plays: 3 });
  const c = await add('Dia Claro/c.mp3', bytes(5000, 1, 4999)); // do mesmo tamanho, com um byte diferente
  const d = await add('Dia Claro/d.flac', bytes(9000, 2), FLAC);
  const e = await add('Dia Claro/e.mp3', bytes(5000, 1), { src: 'handle', rootId: 'd1' }); // na pasta vinculada: nunca é tocada
  L.rebuild();
  eq([L.tracks.size, L.spare.size, [...L.tracks.keys()]], [1, 4, [d.id]], 'limpeza: aparece a FLAC');
  const r = await R.clean();
  const left = [a, b].filter((t) => L.any(t.id));
  eq([r, left.length, !!L.any(c.id), !!L.any(d.id), !!L.any(e.id), d.plays], [{ n: 1, bytes: 5000 }, 1, true, true, true, 5], 'limpeza: das iguais fica uma; a diferente por um byte, a de outro formato e a da pasta ficam');
  const gone = [a, b].find((t) => !L.any(t.id));
  eq([!!(await store.get('media', gone.id)), !!(await store.get('media', left[0].id)), L.shown(gone.id)], [false, true, d.id], 'limpeza: o áudio dela sai do aparelho, e o id continua sendo da música');
  eq(await R.clean(), { n: 0, bytes: 0 }, 'limpeza: na segunda vez não há o que apagar');
  await store.put('media', { id: c.id, blob: bytes(5000, 1) });
  L.spare.set(c.id, { ...c });
  L.rebuild();
  eq(await R.clean(), { n: 1, bytes: 5000 }, 'reimportar no mesmo caminho e tamanho desfaz a comparação antiga');
  // A que toca não é apagada enquanto as duas não foram lidas; se uma sai no meio, nada acontece.
  clear();
  const x = await add('Dia Claro/x.mp3', bytes(3000, 4), { from: 'par1' });
  const y = await add('Dia Claro/y.mp3', bytes(3000, 4));
  L.rebuild();
  await R.clean();
  eq([[...L.tracks.keys()], L.spare.size, x.own], [[x.id], 0, 1], 'limpeza: entre a recebida e a daqui fica a recebida, marcada como daqui também');
  // A que não existe mais no outro aparelho sai quando a música já está aqui em outro arquivo.
  clear();
  const o = await add('Dia Claro/o.mp3', bytes(3100, 5), { from: 'par1', old: 1 });
  L.rebuild();
  eq([(await R.clean()).n, L.tracks.size], [0, 1], 'limpeza: sem outro arquivo, a antiga fica');
  const f = await add('Dia Claro/f.flac', bytes(8000, 6), { ...FLAC, from: 'par1' });
  L.rebuild();
  eq([(await R.clean()).n, [...L.tracks.keys()], L.spare.size, L.shown(o.id)], [1, [f.id], 0, f.id], 'limpeza: chegou o novo, a antiga sai');
  // Biblioteca da 1.9.13 que guardou as duas marcas juntas.
  clear();
  const mine = await add('Dia Claro/minha.mp3', bytes(3100, 5), { from: 'par1', old: 1, own: 1 });
  await add('Dia Claro/melhor.flac', bytes(8000, 6), FLAC);
  L.rebuild();
  eq([(await R.clean()).n, !!(await store.get('media', mine.id)), L.spare.has(mine.id)], [0, true, true], 'a cópia local continua guardada mesmo com a marca antiga');
  // Enquanto músicas entram, a limpeza espera.
  clear();
  await add('Dia Claro/1.mp3', bytes(3000, 7));
  await add('Dia Claro/2.mp3', bytes(3000, 7));
  L.rebuild();
  L.importing = {};
  eq((await R.clean()).n, 0, 'limpeza: espera a importação');
  L.importing = null;
  eq((await R.clean()).n, 1, 'limpeza: e vai depois dela');
}

/* ---------- adicionar de novo ---------- */
{
  await store.clear('tracks');
  await store.clear('media');
  clear();
  const enc = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
  const cat = (...p) => {
    const o = new Uint8Array(p.reduce((n, x) => n + x.length, 0));
    p.reduce((i, x) => (o.set(x, i), i + x.length), 0);
    return o;
  };
  const num = (n, le) => {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, n, le);
    return b;
  };
  const chunk = (id, d) => cat(enc(id), num(d.length, true), d, new Uint8Array(d.length % 2));
  // Um WAV com as tags ID3 num chunk "id3 ".
  const wav = (file, tags, { rate = 8000, extra = 0, secs = 3 } = {}) => {
    const body = cat(...Object.entries(tags).map(([k, v]) => ((v = cat(new Uint8Array([0]), enc(String(v)))), cat(enc(k), num(v.length), new Uint8Array(2), v))), new Uint8Array(extra));
    const n = body.length;
    const fmt = new Uint8Array(16);
    const d = new DataView(fmt.buffer);
    d.setUint16(0, 1, true), d.setUint16(2, 1, true), d.setUint32(4, rate, true), d.setUint32(8, rate, true), d.setUint16(12, 1, true), d.setUint16(14, 8, true);
    const id3 = cat(enc('ID3'), new Uint8Array([3, 0, 0, (n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127]), body);
    const b = cat(enc('WAVE'), chunk('fmt ', fmt), chunk('data', new Uint8Array(rate * secs).fill(128)), chunk('id3 ', id3));
    return { path: file, file: new File([enc('RIFF'), num(b.length, true), b], file.split('/').pop(), { lastModified: 1.7e12 }) };
  };
  const disc = (dir, name, o) => ['Aurora', 'Meio-dia'].map((t, i) => wav(`${dir}/${name(t, i)}.wav`, { TIT2: t, TPE1: 'Vento Norte', TALB: 'Dia Claro', TRCK: i + 1 }, o));
  const add = async (list) => {
    const j = await L.importEntries(list, { mode: 'copy' });
    return [j.added, j.updated, j.twins, j.better, j.failed, L.tracks.size, L.spare.size];
  };
  eq(await add(disc('Dia Claro', (t, i) => `${i + 1} ${t}`)), [2, 0, 0, 0, 0, 2, 0], 'adicionar: duas músicas');
  eq(await add(disc('Dia Claro', (t, i) => `${i + 1} ${t}`)), [0, 2, 0, 0, 0, 2, 0], 'adicionar de novo a mesma pasta: já estavam');
  eq(await add(disc('Dia Claro', (t) => t)), [0, 2, 0, 0, 0, 2, 0], 'adicionar os mesmos arquivos com outro nome: já estavam, e nada é guardado duas vezes');
  eq(await add(disc('Baixados', (t) => t)), [0, 2, 0, 0, 0, 2, 0], 'adicionar os mesmos arquivos de outra pasta: idem');
  eq((await store.all('media')).length, 2, 'adicionar: dois áudios guardados, e só dois');
  eq(await add(disc('Dia Claro', (t) => 'x ' + t, { rate: 4000 })), [0, 0, 2, 0, 0, 2, 2], 'adicionar uma versão pior: já estavam');
  // Duas leituras de arquivo podem terminar em qualquer ordem.
  L.toggleLike([...L.tracks.values()].find(t => t.name.includes('Aurora')).id);
  eq(await add(disc('Dia Claro', (t) => 'y ' + t, { rate: 16000 })), [0, 0, 0, 2, 0, 2, 4], 'adicionar uma versão melhor: ela toma o lugar');
  eq([[...L.tracks.values()].map((t) => [t.name, !!t.liked]).sort()], [[['y Aurora.wav', true], ['y Meio-dia.wav', false]]], 'adicionar uma versão melhor: com a curtida');
  // Duas vezes na mesma leva.
  await store.clear('tracks');
  await store.clear('media');
  clear();
  eq(await add([...disc('Dia Claro', (t) => t), ...disc('Baixados/Dia Claro', (t) => t)]), [2, 2, 0, 0, 0, 2, 0], 'adicionar o mesmo álbum duas vezes de uma vez só');
  // O mesmo áudio, agora com a letra ao lado.
  const lrc = { path: 'Baixados/Dia Claro/Aurora.lrc', file: new File(['[00:01.00]Um verso\n[00:02.00]Outro verso\n[00:02.50]Mais um'], 'Aurora.lrc') };
  await add([...disc('Baixados/Dia Claro/CD1', (t) => t), { ...lrc, path: 'Baixados/Dia Claro/CD1/Aurora.lrc' }]);
  const au = [...L.tracks.values()].find((t) => t.title === 'Aurora');
  eq([L.tracks.size, L.spare.size, au.lyr, ((await store.get('lyrics', au.id)) || {}).text], [2, 0, 2, '[00:01.00]Um verso\n[00:02.00]Outro verso\n[00:02.50]Mais um'], 'adicionar de novo com a letra ao lado: a música que já estava ganha a letra');
  // Um backup da 1.9.12, com os dois arquivos contados em separado.
  const [p, q] = [song('Dia Claro/a.mp3', { bitrate: 128000 }), song('Dia Claro/b.mp3')];
  clear();
  put(p, q);
  await L.importBackup(JSON.stringify({ app: 'trilha', tracks: [{ id: p.id, path: p.path, size: p.size, plays: 3 }, { id: q.id, path: q.path, size: q.size, plays: 4 }], playlists: [{ id: 'z', name: 'As duas', ids: [p.id, q.id] }], history: [] }));
  eq([q.plays, L.playlists.get('z').ids], [7, [q.id]], 'backup de antes: os plays se somam, e a playlist fica com uma');
}

/* ---------- ao acaso: nada se perde, e a ordem não importa ---------- */
{
  const rnd = V.u.rng(20261225);
  const of = (list) => list[Math.floor(rnd() * list.length)];
  const TITLES = ['Aurora', 'Aurora', 'Aurora (feat. Lia Mar)', 'Meio-dia', 'Aurora (Ao Vivo)', 'Faixa 1'];
  const DIRS = ['', 'Vento Norte/Dia Claro', 'Vento Norte/Dia Claro', 'Baixados/Dia Claro', 'Vento Norte/Dia Claro/CD1'];
  let bad = 0;
  let folded = 0;
  for (let round = 0; round < 500; round++) {
    const list = Array.from({ length: 2 + Math.floor(rnd() * 14) }, (_, i) => {
      const dir = of(DIRS);
      return song((dir ? dir + '/' : '') + i + '.mp3', {
        title: of(TITLES), track: of([0, 1, 1, 1, 2]), album: of(['Dia Claro', 'Dia Claro', 'Dia Claro', 'Dia Claro', '']), artists: of([['Vento Norte'], ['Vento Norte'], ['Vento Norte', 'Lia Mar'], ['Lia Mar'], []]), year: of([0, 0, 0, 2001, 2010]), duration: of([0, 180, 180.5, 182, 190]),
        size: of([500, 501, 502]), plays: Math.floor(rnd() * 5), liked: of([0, 0, 7]), disc: of([0, 0, 0, 1, 2]), from: of([undefined, undefined, 'par1']), solo: rnd() < 0.1 ? 1 : undefined, src: of(['blob', 'blob', 'handle']), ...(rnd() < 0.3 ? FLAC : {}),
      });
    });
    const copy = () => list.map((t) => ({ ...t }));
    const run = (ts) => {
      clear();
      L.playlists.set('p', { id: 'p', name: 'P', ids: ts.map((t) => t.id), created: 1, updated: 1 });
      put(ts);
      return ts;
    };
    const total = (f) => list.reduce((n, t) => n + f(t), 0);
    run(copy());
    const first = [...L.twin].sort().join();
    folded += L.spare.size;
    const up = [...L.tracks.values()];
    const ok = [
      L.tracks.size + L.spare.size === list.length && [...L.spare.keys()].every((id) => !L.tracks.has(id) && L.tracks.has(L.twin.get(id))),
      up.reduce((n, t) => n + t.plays, 0) === total((t) => t.plays),
      [...L.twin].every(([id, to]) => R.like(L.any(id), L.any(to)) || R.like(L.any(to), L.any(id)) || L.twinsOf(to).some((x) => x !== id && R.like(L.any(x), L.any(id)))),
      list.every((t) => !t.liked || L.find(t.id).liked),
      list.every((t) => !t.solo || L.tracks.has(t.id)),
      L.playlists.get('p').ids.length === L.tracks.size && new Set(L.playlists.get('p').ids).size === L.tracks.size,
      [...L.albums.values()].reduce((n, a) => n + a.tracks.length, 0) === L.tracks.size,
      [...L.tracks.keys()].every((id) => L.albums.has(L.albumOf.get(id))),
    ];
    L.rebuild();
    ok.push([...L.twin].sort().join() === first && [...L.tracks.values()].reduce((n, t) => n + t.plays, 0) === total((t) => t.plays));
    run(copy().reverse());
    ok.push([...L.twin].sort().join() === first);
    // Tirar arquivos um a um: a música só some com o último dela.
    const gone = list.filter(() => rnd() < 0.4).map((t) => t.id);
    const alive = new Set(list.filter((t) => !gone.includes(t.id)).map((t) => t.id));
    const played = [...L.tracks.values()].reduce((n, t) => n + (alive.has(t.id) || L.twinsOf(t.id).some((x) => alive.has(x)) ? t.plays : 0), 0);
    await L.removeTracks(gone, true);
    ok.push([...L.tracks.keys(), ...L.spare.keys()].every((id) => alive.has(id)) && L.tracks.size + L.spare.size === alive.size);
    const now = [...L.tracks.values()].reduce((n, t) => n + t.plays, 0);
    ok.push(now >= played && now <= total((t) => t.plays)); // uma de saída pode deixar os dela a uma parecida que fica
    const wrong = ok.findIndex((x) => !x);
    if (wrong >= 0 && ++bad <= 3) console.log(`    rodada ${round}, regra ${wrong}: ${JSON.stringify(list.map((t) => [t.id, t.title, t.track, t.album, t.artists, t.year, t.duration, t.size, t.path, t.disc, t.solo])).slice(0, 900)}`);
  }
  eq([bad, folded > 500], [0, true], `ao acaso: 500 bibliotecas, ${folded} cópias escondidas`);
}

/* ---------- grande: tudo em dobro ---------- */
{
  clear();
  const N = 20000;
  for (let i = 0; i < N; i++)
    for (const k of [0, 1]) {
      const al = Math.floor(i / 12);
      const t = song(`${k ? 'Baixados' : 'Música'}/Artista ${al % 900}/Álbum ${al}/${(i % 12) + 1} Música ${i}.mp3`, { title: 'Música ' + i, track: (i % 12) + 1, album: 'Álbum ' + al, artists: ['Artista ' + (al % 900)], bitrate: k ? 192000 : 320000, plays: 1 });
      L.tracks.set(t.id, t);
    }
  let t0 = performance.now();
  L.rebuild();
  const one = performance.now() - t0;
  t0 = performance.now();
  L.rebuild();
  const again = performance.now() - t0;
  eq([L.tracks.size, L.spare.size, L.albums.size, one < 4000, again < 2500], [N, N, Math.ceil(N / 12), true, true], `grande: 40 mil arquivos, 20 mil músicas (${Math.round(one)} ms, depois ${Math.round(again)} ms)`);
  if (process.argv.includes('--tempos')) console.log(`    40 mil arquivos em ${Math.round(one)} ms; de novo em ${Math.round(again)} ms`);
}

console.log(`${fails ? '✗' : '✓'} ${checks - fails}/${checks} verificações das músicas repetidas`);
process.exit(fails ? 1 : 0);
