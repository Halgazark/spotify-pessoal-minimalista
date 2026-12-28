// Testes da busca de fotos e capas (js/artwork.js) e das imagens escolhidas (library.js), sem
// navegador e sem internet: as respostas do Deezer são simuladas em fake() abaixo.
// Uso: node tests/artwork.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
for (const f of ['js/util.js', 'js/store.js', 'js/library.js', 'js/repetidas.js', 'js/artwork.js', 'js/retro.js']) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
const { lib: L, art: A, store, u } = globalThis.V;
await store.init(); // sem IndexedDB no Node: tudo em memória
u.sleep = () => Promise.resolve(); // sem esperar o espaço entre pedidos nem as novas tentativas
globalThis.V.ui = { settings: {} };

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

/* ---------- respostas simuladas do Deezer ---------- */
const hex = (n) => n.toString(16).padStart(32, '0');
const pic = (kind, n) => `https://e-cdns-images.dzcdn.net/images/${kind}/${hex(n)}/500x500-000000-80-0-0.jpg`;
const picXL = (kind, n) => `https://e-cdns-images.dzcdn.net/images/${kind}/${hex(n)}/1000x1000-000000-80-0-0.jpg`;
const NO_PIC = 'https://e-cdns-images.dzcdn.net/images/artist//500x500-000000-80-0-0.jpg'; // artista sem foto
const artist = (id, name, photo = true) => ({ id, name, type: 'artist', nb_fan: id * 10, picture_big: photo ? pic('artist', id) : NO_PIC, picture_xl: photo ? picXL('artist', id) : NO_PIC.replace('500x500', '1000x1000') });
const album = (id, title, ar) => ({ id, title, type: 'album', record_type: 'album', cover_big: pic('cover', id), cover_xl: picXL('cover', id), artist: ar });
const track = (id, title, ar, al) => ({ id, title, type: 'track', artist: ar, album: al });

const YELVA = artist(100, 'YELVA');
const YUGO = artist(200, 'YUGO LAMA');
const RESP = {
  'search|Yelva terra vento calmaria': { data: [track(11, 'Terra, Vento & Calmaria', YELVA, album(500, 'Jade', YELVA))] },
  'search|YUGO LAMA boa hora': { data: [track(21, 'Boa Hora (feat. Masoro, Birel & Hamiro)', YUGO, album(510, 'Fita', YUGO))] },
  'search|Birel boa hora': { data: [track(21, 'Boa Hora (feat. Masoro, Birel & Hamiro)', YUGO, album(510, 'Fita', YUGO))] },
  'search|Masoro boa hora': { data: [track(21, 'Boa Hora (feat. Masoro, Birel & Hamiro)', YUGO, album(510, 'Fita', YUGO))] },
  'track/21|': { id: 21, contributors: [YUGO, artist(201, 'Masoro'), artist(202, 'Birel'), artist(203, 'Hamiro', false)] },
  'search/album|Carpinteiro duna': { data: [album(300, 'Duna', artist(301, 'Carpinteiro'))] },
  'search/artist|Ako Pinho': { data: [artist(400, 'Ako Pinho'), artist(401, 'Ako Pinho Trio')] },
  'search/artist|Duplo': { data: [artist(410, 'Duplo'), artist(411, 'DUPLO')] },
  'search|Sem Foto nada': { data: [track(31, 'Nada', artist(420, 'Sem Foto', false))] },
  'search/album|Yelva jade': { data: [album(500, 'Jade', YELVA)] },
  'search|A$AP Rocky praise the lord': { data: [track(41, 'Praise The Lord (Da Shine)', artist(430, 'A$AP Rocky'), album(601, 'TESTING', artist(430, 'A$AP Rocky')))] },
};
let calls = [];
let mode = 'ok'; // 'ok', 'limite', 'rede' ou uma função(chave) que pode devolver a resposta
const keyOf = (url) => {
  const x = new URL(url);
  return x.pathname.slice(1) + '|' + (x.searchParams.get('q') || '');
};
A.send = async (url) => {
  const k = keyOf(url);
  calls.push(k);
  if (!url.startsWith('https://api.deezer.com/')) throw new Error('api');
  if (mode === 'limite') return { error: { type: 'Exception', message: 'Quota limit exceeded', code: 4 } };
  if (mode === 'rede') throw new Error('rede');
  if (typeof mode === 'function') {
    const r = mode(k);
    if (r !== undefined) return r;
  }
  return RESP[k] || { data: [] };
};

// Cópias no aparelho: o download e a gravação da imagem também são simulados (no Node não há
// fetch para o Deezer nem canvas). Cada endereço dá bytes diferentes, e a "imagem" guardada tem a cor
// [7, 8, 9].
let fetched = [];
let fetchMode = 'ok'; // 'ok', 'falha' ou uma função(endereço) que pode devolver a resposta
const bytesOf = (url) => new TextEncoder().encode('imagem:' + url);
const copyId = (url) => 'c' + u.hashBytes(bytesOf(url));
A.fetchBytes = async (url) => {
  fetched.push(url);
  await new Promise((ok) => setTimeout(ok, 1));
  if (fetchMode === 'falha') throw new Error('rede');
  if (typeof fetchMode === 'function') {
    const r = await fetchMode(url);
    if (r !== undefined) return r;
  }
  return { data: bytesOf(url), type: 'image/jpeg' };
};
L.coverFromBytes = async (data) => {
  if (!data || !data.length) return null; // imagem que não abre
  const id = 'c' + u.hashBytes(data);
  if (!L.covers.has(id)) L.covers.set(id, { id, color: [7, 8, 9] });
  await store.put('covers', L.covers.get(id));
  return id;
};
// Espera a busca e as cópias terminarem.
const settle = async () => {
  for (let i = 0; i < 500 && (A.saving || A.running); i++) await new Promise((ok) => setTimeout(ok, 2));
};

/* ---------- biblioteca de teste ---------- */
let n = 0;
const T = (o) => {
  const t = { id: 't' + ++n, src: 'blob', artists: [], album: '', albumArtist: '', year: 0, track: 0, disc: 0, genre: '', duration: 200, plays: 0, added: 1, cover: null, ...o };
  t.artists = L.creditsOf(t.artists, t.title); // como na importação e na carga
  L.tracks.set(t.id, t);
  return t;
};
L.covers.set('c1', { id: 'c1', color: [10, 20, 30] });
L.covers.set('c2', { id: 'c2', color: [40, 50, 60] });
const tYelva = T({ title: 'Terra, Vento & Calmaria', artists: ['Yelva'], album: 'Jade', path: 'M/Yelva/Jade/01.mp3' });
const tBack = T({ title: 'Boa Hora (feat. Masoro, Birel & Hamiro)', artists: ['YUGO LAMA'], album: 'Fita', path: 'M/YUGO LAMA/Fita/01.mp3', cover: 'c1', plays: 9 });
// Músicas próprias de cada participante: com elas, "Masoro, Birel & Hamiro" vira três artistas.
T({ title: 'Sozinho', artists: ['Birel'], path: 'M/Birel/Sozinho.mp3' });
T({ title: 'Noite', artists: ['Hamiro'], path: 'M/Hamiro/Noite.mp3' });
T({ title: 'Massa', artists: ['Masoro'], path: 'M/Masoro/Massa.mp3' });
T({ title: 'Faroeste', artists: ['Carpinteiro'], album: 'Duna', path: 'M/Carpinteiro/Duna/01.mp3', cover: 'c2' });
T({ title: 'Gato', artists: ['Ako Pinho'], path: 'M/Ako Pinho/Gato.mp3' });
T({ title: 'Era', artists: ['EV'], album: 'Western', path: 'M/EV/Western/01.mp3' });
T({ title: 'Um', artists: ['Duplo'], path: 'M/Duplo/Um.mp3' });
T({ title: 'Nada', artists: ['Sem Foto'], path: 'M/Sem Foto/Nada.mp3' });
T({ title: 'Praise the Lord (Da Shine)', artists: ['A$AP Rocky'], album: 'Testing', path: 'M/A$AP Rocky/Testing/01.mp3' });
T({ title: 'Faixa 1', artists: ['Fulano'], album: 'Sucessos', albumArtist: 'Various Artists', path: 'M/Sucessos/01.mp3' });
T({ title: 'Faixa 2', artists: ['Beltrano'], album: 'Sucessos', albumArtist: 'Various Artists', path: 'M/Sucessos/02.mp3' });
T({ title: 'Manhã de Domingo', artists: ['Maré Alta'], album: 'Exemplo', path: 'Exemplos/01.mp3', src: 'demo' });
L.rebuild();
const ar = (name) => [...L.artists.values()].find((r) => r.name === name);
const al = (title) => [...L.albums.values()].find((a) => a.title === title);

/* ---------- comparar nomes e títulos ---------- */
eq([A.nameKey('A$AP Rocky'), A.nameKey('ASAP Rocky'), A.nameKey('Beyoncé'), A.nameKey('YUGO  LAMA'), A.nameKey('EV')], ['asaprocky', 'asaprocky', 'beyonce', 'yugolama', 'ev'], 'nameKey: sem acento, maiúscula, espaço e símbolo; cifrão vale "s"');
eq(A.bare('Boa Hora (feat. Masoro, Birel & Hamiro)'), 'boa hora', 'bare: tira o que vem entre parênteses');
eq(A.bare('Song - Remastered 2011'), 'song', 'bare: tira " - versão"');
eq(A.bare('Título feat. Fulano'), 'titulo', 'bare: tira "feat." sem parênteses');
eq(A.bare('(Intro)'), 'intro', 'bare: título todo entre parênteses fica');
eq(A.sameTitle('Terra, Vento & Calmaria', 'Terra Vento & Calmaria'), true, 'sameTitle: pontuação não conta');
eq(A.sameTitle('Varanda', 'Varanda (Deluxe Edition)'), true, 'sameTitle: edição especial é o mesmo título');
eq(A.sameTitle('Love', 'Lovely'), false, 'sameTitle: título curto precisa ser igual');
eq(A.sameTitle('Saudade', 'Saudades do Mar'), true, 'sameTitle: começo igual com 6+ letras vale');
eq(A.sameTitle('', 'Algo'), false, 'sameTitle: título vazio nunca é igual');

/* ---------- valores guardados (cleanArt) ---------- */
const S1 = pic('artist', 1);
eq(L.cleanArt({ s: 'https://evil.example/x.jpg' }), null, 'cleanArt: endereço fora do Deezer é recusado');
eq(L.cleanArt({ s: S1.replace('https:', 'http:') }), null, 'cleanArt: http é recusado');
eq(L.cleanArt({ s: S1.replace('.jpg', '"onerror=alert(1).jpg') }), null, 'cleanArt: aspas no endereço são recusadas');
eq(L.cleanArt({ s: NO_PIC }), null, 'cleanArt: endereço de artista sem foto é recusado');
const c1 = L.cleanArt({ s: S1, b: 'javascript:alert(1)', at: 5 });
eq([c1.s, c1.b, c1.by, c1.src, c1.at], [S1, S1, 'auto', 'deezer', 5], 'cleanArt: endereço grande ruim vira o pequeno; sem "by" é automático');
const c2 = L.cleanArt({ s: S1, b: picXL('artist', 1), by: 'manual', ref: 7, name: 'X', how: 'escolha', color: [1, 2, 3], at: 9, extra: 'fora' });
eq(c2, { s: S1, b: picXL('artist', 1), by: 'manual', src: 'deezer', at: 9, ref: 7, name: 'X', how: 'escolha' }, 'cleanArt: guarda só os campos conhecidos');
eq([L.cleanArt({ s: S1, cover: 'c1a2' }).cover, L.cleanArt({ s: S1, cover: '../x', ref: -1 }).cover, L.cleanArt({ s: S1, cover: '../x', ref: -1 }).ref], ['c1a2', undefined, undefined], 'cleanArt: imagem da internet guarda o id da cópia no aparelho; id estranho sai');
eq([L.cleanArt({ off: 1, at: 3 }), L.cleanArt({ none: 1, by: 'manual', at: 3 })], [{ off: 1, by: 'manual', at: 3 }, { none: 1, by: 'auto', at: 3 }], 'cleanArt: voltar ao padrão é da pessoa; "não achou" é automático');
eq([L.cleanArt({ cover: 'c1a2', at: 3 }), L.cleanArt({ cover: '../x' }), L.cleanArt('texto'), L.cleanArt(null)], [{ cover: 'c1a2', by: 'manual', src: 'arquivo', at: 3 }, null, null, null], 'cleanArt: capa do computador por id; o resto é recusado');

/* ---------- busca automática: artistas ---------- */
A.on = true; // os pedidos da busca automática só saem com ela ligada
const ctx = { credits: new Map() };
let r = await A.findArtist(ar('Yelva'), ctx);
eq([r.how, r.s, r.b, r.ref, r.name], ['musica', pic('artist', 100), picXL('artist', 100), 100, 'YELVA'], 'artista confirmado por uma música dele (maiúsculas não contam)');
calls = [];
r = await A.findArtist(ar('Birel'), ctx);
eq([r.how, r.ref], ['musica', 202], 'participação: confirmado pelos créditos da música');
eq(calls, ['search|Birel sozinho', 'search|Birel boa hora', 'track/21|'], 'participação: a música dele primeiro, depois a participação e os créditos');
calls = [];
r = await A.findArtist(ar('Masoro'), ctx);
eq([r.how, r.ref, calls.length], ['musica', 201, 0], 'participação: créditos já vistos não são pedidos de novo');
r = await A.findArtist(ar('Hamiro'), ctx);
eq([r, calls.length], [{ none: 1 }, 0], 'participação: artista sem foto no Deezer não tem foto');
calls = [];
r = await A.findArtist(ar('Carpinteiro'), ctx);
eq([r.how, r.ref, calls], ['album', 301, ['search|Carpinteiro faroeste', 'search/album|Carpinteiro duna']], 'sem música, confirmado por um álbum dele');
r = await A.findArtist(ar('Ako Pinho'), ctx);
eq([r.how, r.ref], ['nome', 400], 'só o nome: um único artista com o nome exato');
calls = [];
r = await A.findArtist(ar('EV'), ctx);
eq([r, calls.includes('search/artist|EV')], [{ none: 1 }, false], 'nome curto não é procurado sozinho (EV)');
r = await A.findArtist(ar('Duplo'), ctx);
eq(r, { none: 1 }, 'dois artistas com o mesmo nome: nenhum');
calls = [];
r = await A.findArtist(ar('Sem Foto'), ctx);
eq([r, calls], [{ none: 1 }, ['search|Sem Foto nada']], 'achou o artista sem foto: para ali');

/* ---------- busca automática: álbuns ---------- */
r = await A.findAlbum(al('Jade'));
eq([r.how, r.ref, r.s], ['album', 500, pic('cover', 500)], 'álbum: título e artista iguais');
calls = [];
r = await A.findAlbum(al('Testing'));
eq([r.how, r.ref, calls], ['musica', 601, ['search/album|A$AP Rocky testing', 'search|A$AP Rocky praise the lord']], 'álbum: pelo álbum de uma música dele');
calls = [];
r = await A.findAlbum(al('Sucessos'));
eq([r, calls.length], [{ none: 1 }, 0], 'coletânea: só pela escolha manual');
// Vários álbuns com o título parecido (no Deezer, os discos "Tim Maia" de 1970 a 1973 se chamam "Tim Maia 1973",
// "Tim Maia 1970"...): vale o álbum de uma música nossa; sem ela, o de título igual. Um álbum avulso, fora
// da biblioteca, para não mudar as contas da rodada completa abaixo.
const TM = artist(700, 'Tim Maia');
RESP['search/album|Tim Maia tim maia'] = { data: [album(703, 'Tim Maia 1973', TM), album(701, 'Tim Maia 1970', TM), album(702, 'Tim Maia', TM)] };
RESP['search|Tim Maia azul da cor do mar'] = { data: [track(71, 'Azul Da Cor Do Mar', TM, album(701, 'Tim Maia 1970', TM))] };
const tTM = T({ title: 'Azul da Cor do Mar', artists: ['Tim Maia'], album: 'Tim Maia', path: 'M/Tim Maia/Tim Maia/01.mp3' });
const alTM = { title: 'Tim Maia', artists: ['Tim Maia'], tracks: [tTM.id] };
A.forget();
calls = [];
r = await A.findAlbum(alTM);
eq([r.how, r.ref, calls], ['musica', 701, ['search/album|Tim Maia tim maia', 'search|Tim Maia azul da cor do mar']], 'álbum: com vários títulos parecidos, vale o álbum da música');
delete RESP['search|Tim Maia azul da cor do mar'];
A.forget();
r = await A.findAlbum(alTM);
eq([r.how, r.ref], ['album', 702], 'álbum: com vários títulos parecidos e sem a música, vale o de título igual');
RESP['search/album|Tim Maia tim maia'] = { data: [album(703, 'Tim Maia 1973', TM)] };
A.forget();
calls = [];
r = await A.findAlbum(alTM);
eq([r.how, r.ref, calls], ['album', 703, ['search/album|Tim Maia tim maia']], 'álbum: um resultado parecido só vale sem perguntar mais nada');
delete RESP['search/album|Tim Maia tim maia'];
L.tracks.delete(tTM.id);
A.forget();

/* ---------- o que mostrar (applyArt) ---------- */
const W1 = { s: pic('cover', 1), b: picXL('cover', 1) };
const fita = al('Fita');
const back = () => L.coverOf(tBack);
eq([fita.cover0, fita.cover, back()], ['c1', 'c1', 'c1'], 'álbum com capa nos arquivos');
await L.setArt('a', fita.id, { ...W1, by: 'auto', at: 1 });
L.artAuto = true;
L.applyArt();
eq([fita.cover, fita.coverSet, back()], ['c1', false, 'c1'], 'capa automática não passa por cima da capa dos arquivos');
await L.setArt('a', fita.id, { ...W1, by: 'manual', at: 2 });
const wid = fita.cover;
eq([wid[0], fita.coverSet, back(), L.coverURL(wid), L.coverURL(wid, true)], ['w', true, wid, W1.s, W1.b], 'capa escolhida pela pessoa vale para o álbum e as músicas');
await L.setArt('a', fita.id, { off: 1 });
eq([fita.cover, back()], ['c1', 'c1'], 'voltar ao padrão: a capa dos arquivos');
const jade = al('Jade');
await L.setArt('a', jade.id, { ...W1, by: 'auto', at: 3 });
L.artAuto = false;
L.applyArt();
eq([jade.cover, L.coverOf(tYelva)], [null, null], 'capa automática some com a busca desligada');
L.artAuto = true;
L.applyArt();
eq([jade.cover && jade.cover[0], L.coverOf(tYelva) === jade.cover], ['w', true], 'álbum sem capa nos arquivos ganha a da internet');
const carpinteiro = ar('Carpinteiro');
eq([carpinteiro.photo, carpinteiro.cover, carpinteiro.cover0], [false, 'c2', 'c2'], 'artista sem foto usa a capa do álbum dele');
await L.setArt('r', carpinteiro.key, { s: pic('artist', 301), by: 'auto', at: 4 });
eq([carpinteiro.photo, carpinteiro.cover[0], carpinteiro.cover0], [true, 'w', 'c2'], 'artista com foto (a capa fica de reserva)');
L.artAuto = false;
L.applyArt();
eq([carpinteiro.photo, carpinteiro.cover], [false, 'c2'], 'foto automática some com a busca desligada');
await L.setArt('r', carpinteiro.key, { s: pic('artist', 301), by: 'manual', at: 5 });
eq(carpinteiro.photo, true, 'foto escolhida pela pessoa aparece mesmo com a busca desligada');
eq((await store.get('kv', 'arte:r:' + carpinteiro.key)).v.by, 'manual', 'a escolha fica gravada');
await L.setArt('r', carpinteiro.key, null);
eq([carpinteiro.photo, await store.get('kv', 'arte:r:' + carpinteiro.key)], [false, undefined], 'apagar a escolha apaga a gravação');
L.covers.set('c9', { id: 'c9', color: [0, 0, 0] });
await L.setArt('r', carpinteiro.key, { cover: 'c9', by: 'manual' });
eq([carpinteiro.photo, carpinteiro.cover], [true, 'c9'], 'foto escolhida do computador');
L.artAuto = true;

/* ---------- rodada completa (run) ---------- */
for (const k of ['r', 'a']) for (const key of [...L.art[k].keys()]) await L.setArt(k, key, null);
A.available = true;
A.init(true);
calls = [];
mode = 'ok';
await A.run(true); // "Procurar de novo" esquece as respostas guardadas: os pedidos saem de novo
const got = (name) => {
  const e = L.art.r.get(ar(name).key);
  return e ? (e.s ? e.how : e.none ? 'none' : '?') : null;
};
eq(['Yelva', 'YUGO LAMA', 'Birel', 'Masoro', 'Hamiro', 'Carpinteiro', 'Ako Pinho', 'EV', 'Duplo', 'Sem Foto', 'A$AP Rocky', 'Fulano', 'Maré Alta'].map(got), ['musica', 'musica', 'musica', 'musica', 'none', 'album', 'nome', 'none', 'none', 'none', 'musica', 'none', null], 'rodada: cada artista com foto ou marcado; exemplo fica de fora');
eq([L.art.a.get(al('Jade').id).how, L.art.a.get(al('Testing').id).how, L.art.a.has(al('Fita').id), L.art.a.has(al('Sucessos').id), L.art.a.has(al('Exemplo').id)], ['album', 'musica', false, true, false], 'rodada: só álbuns sem capa nos arquivos (a coletânea fica marcada)');
eq([A.running, A.done === A.total, A.found, A.error], [false, true, 9, ''], 'rodada: terminou, com 9 imagens achadas (7 fotos e 2 capas)');
eq(calls.filter((k) => k === 'track/21|').length, 1, 'rodada: os créditos de uma música são pedidos uma vez só');
calls = [];
await A.run();
eq(calls.length, 0, 'segunda rodada: nada a procurar, nenhum pedido');
await A.run(true);
eq(calls.length > 0 && !calls.some((k) => k.startsWith('search|Yelva')), true, '"Procurar de novo": pergunta de novo só o que não foi achado');
const keep = L.art.r.get(ar('Yelva').key);
await L.setArt('r', ar('Yelva').key, { s: pic('artist', 999), by: 'manual', at: 6 });
await L.setArt('r', ar('EV').key, null);
await A.run();
eq([L.art.r.get(ar('Yelva').key).s, got('EV')], [pic('artist', 999), 'none'], 'a busca nunca troca a escolha da pessoa');
await L.setArt('r', ar('Yelva').key, keep);

/* ---------- cópias no aparelho ---------- */
A.keepAll(); // a foto devolvida acima perdeu a cópia (saiu quando a escolha mudou): baixa de novo
await settle();
const webArt = () => ['r', 'a'].flatMap((k) => [...L.art[k].values()].filter((e) => e.s));
eq([webArt().length, webArt().every(L.artSaved)], [9, true], 'cópias: cada foto e capa achada é baixada e guardada no aparelho');
const cart = ar('Carpinteiro');
const cartE = () => L.art.r.get(cart.key);
eq([cart.photo, cart.cover, cart.cover === cartE().cover, cart.cover0, L.coverColor(cart.cover)], [true, copyId(pic('artist', 301)), true, 'c2', [7, 8, 9]], 'cópias: a tela usa a cópia (com a cor dela) no lugar do endereço; a capa do álbum fica de reserva');
eq([fetched.includes(pic('artist', 202)), fetched.includes(picXL('cover', 500)), fetched.includes(pic('cover', 500))], [true, true, false], 'cópias: artista baixa a imagem de 500 px; álbum, a de 1000 px');
eq(L.coverOf(tYelva), L.art.a.get(al('Jade').id).cover, 'cópias: a música sem capa no arquivo usa a cópia da capa do álbum');
fetched = [];
A.keepAll();
await settle();
eq(fetched, [], 'cópias: o que já tem cópia não é baixado de novo');
eq((await store.get('kv', 'arte:r:' + cart.key)).v.cover, cart.cover, 'cópias: o id da cópia fica gravado com a escolha');
// A escolha muda enquanto a imagem baixa: a cópia velha fica sem dona e sai.
const P1 = pic('artist', 901);
const P2 = pic('artist', 902);
fetchMode = async (url) => {
  if (url === P1) await L.setArt('r', cart.key, { s: P2, by: 'manual', at: 11 });
};
await L.setArt('r', cart.key, { s: P1, by: 'manual', at: 10 });
A.keep('r', cart.key);
await settle();
eq([cartE().s, cartE().cover, L.covers.has(copyId(P1)), L.covers.has(copyId(pic('artist', 301)))], [P2, undefined, false, false], 'cópias: a escolha mudou no meio do download; a cópia que chegou atrasada e a anterior saem');
fetchMode = 'ok';
A.keep('r', cart.key);
await settle();
eq([cartE().cover, cart.cover], [copyId(P2), copyId(P2)], 'cópias: a escolha nova é guardada');
// Falhas: três seguidas pausam as cópias; "de novo" (internet de volta, "Procurar de novo") retoma.
// Com duas baixando ao mesmo tempo, a quarta já saiu quando a terceira falha: das seis, saem quatro.
const failing = ['Birel', 'Masoro', 'Ako Pinho', 'A$AP Rocky', 'Hamiro', 'Sem Foto'].map(ar);
for (const [i, x] of failing.entries()) await L.setArt('r', x.key, { s: pic('artist', 950 + i), by: 'manual', at: 12 });
fetchMode = 'falha';
fetched = [];
A.keepAll();
await settle();
eq([fetched.length, failing.every((x) => x.cover[0] === 'w'), A.statusText().includes('6 ainda estão só na internet: não deu para guardar agora')], [4, true, true], 'cópias: três falhas seguidas pausam o resto; a tela continua com o endereço e o status explica');
fetched = [];
A.keepAll();
await settle();
eq(fetched.length, 0, 'cópias: pausadas, nada é baixado até a internet voltar');
// Uma escolha da pessoa tira a pausa e baixa a imagem escolhida; o resto espera a próxima ocasião.
fetchMode = 'ok';
await L.setArt('r', failing[0].key, { s: pic('artist', 990), by: 'manual', at: 12 });
A.keep('r', failing[0].key, true);
await settle();
eq([fetched, L.artSaved(L.art.r.get(failing[0].key)), failing.slice(1).some((x) => L.artSaved(L.art.r.get(x.key)))], [[pic('artist', 990)], true, false], 'cópias: escolher uma imagem tira a pausa e baixa só a escolhida');
fetched = [];
A.keepAll(true);
await settle();
eq([fetched.length, failing.every((x) => L.artSaved(L.art.r.get(x.key))), A.statusText().endsWith('Todas guardadas no aparelho: aparecem mesmo sem internet.')], [5, true, true], 'cópias: com a internet de volta, baixa tudo o que faltava');
// Imagem que não abre conta como falha, sem pausar com uma só.
fetchMode = (url) => (url === pic('artist', 950) ? { data: new Uint8Array(0), type: 'image/jpeg' } : undefined);
await L.setArt('r', failing[0].key, { s: pic('artist', 960), by: 'manual', at: 13 });
fetchMode = (url) => (url === pic('artist', 960) ? { data: new Uint8Array(0), type: 'image/jpeg' } : undefined);
A.keepAll();
await settle();
eq([L.artSaved(L.art.r.get(failing[0].key)), A.statusText().includes('1 ainda está só na internet: fica guardada no aparelho assim que der')], [false, true], 'cópias: imagem que não abre fica pelo endereço, e o status conta');
fetched = [];
A.keepAll();
await settle();
eq(fetched, [], 'cópias: a imagem que falhou não é pedida de novo na mesma sessão');
fetchMode = 'ok';
await L.setArt('r', failing[0].key, { s: pic('artist', 961), by: 'auto', at: 13 });
A.keep('r', failing[0].key);
await settle();
eq([fetched, L.artSaved(L.art.r.get(failing[0].key))], [[pic('artist', 961)], true], 'cópias: outra imagem para o mesmo artista não fica presa à falha da anterior');
// Achada sozinha com a busca desligada não aparece, então não é baixada.
await L.setArt('r', ar('Duplo').key, { s: pic('artist', 970), by: 'auto', at: 14 });
L.artAuto = false;
fetched = [];
A.keepAll();
await settle();
eq(fetched, [], 'cópias: imagem achada sozinha com a busca desligada não é baixada');
L.artAuto = true;
await L.setArt('r', ar('Duplo').key, null);
// Na edição dos amigos (V.amigos), a imagem aparece pelo endereço e nenhuma cópia é feita, nem quando a pessoa escolhe.
eq(A.keeps, true, 'cópias: fora da edição dos amigos, as imagens são guardadas');
A.keeps = false;
await L.setArt('r', ar('Duplo').key, { s: pic('artist', 971), by: 'manual', at: 15 });
fetched = [];
A.keep('r', ar('Duplo').key, true);
A.keepAll(true);
await settle();
eq([fetched, A.saving, L.artSaved(L.art.r.get(ar('Duplo').key)), ar('Duplo').photo, L.coverURL(ar('Duplo').cover)], [[], 0, false, true, pic('artist', 971)], 'amigos: a escolha aparece pelo endereço, sem baixar nem guardar cópia');
eq(/guardada|aparelho/.test(A.statusText()), false, 'amigos: o resumo não fala de cópias no aparelho: ' + A.statusText());
A.keeps = true;
await L.setArt('r', ar('Duplo').key, null);
for (const x of failing) await L.setArt('r', x.key, null);

/* ---------- erros ---------- */
// A.forget(): sem as respostas guardadas desta sessão, os pedidos saem de verdade.
await L.setArt('r', ar('EV').key, null);
await L.setArt('r', ar('Duplo').key, null);
mode = 'limite';
calls = [];
A.forget();
await A.run();
eq([A.error, got('EV'), got('Duplo'), calls.length], ['limite', null, null, 3], 'limite estourado: 3 tentativas, para e não marca nada');
A.setOn(false); // cancela a nova tentativa marcada para daqui a 2 minutos
A.init(true); // liga de novo sem começar uma rodada
{
  const online = (v) => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: v } });
  const timeout = globalThis.setTimeout;
  const later = []; // o que ficou marcado para daqui a um minuto ou mais
  globalThis.setTimeout = (fn, ms, ...a) => (ms >= 60000 ? (later.push(fn), 0) : timeout(fn, ms, ...a));
  mode = 'rede';
  online(false);
  A.forget();
  await A.run();
  eq([A.error, got('EV'), got('Duplo'), later.length], ['rede', null, null, 1], 'sem internet: para, não marca nada e tenta de novo depois');
  // Uma resposta que não chega, com a internet ligada: a busca parava até o app abrir de novo, dizendo "Sem internet".
  online(true);
  A.forget();
  await A.run();
  eq([A.error, /não respondeu/.test(A.statusText()), got('EV'), later.length], ['fora', true, null, 2], 'sem resposta, com a internet ligada: diz quem não respondeu e tenta de novo depois');
  mode = 'ok';
  await later.pop()();
  eq([A.error, got('EV'), got('Duplo')], ['', 'none', 'none'], 'a nova tentativa continua de onde parou');
  globalThis.setTimeout = timeout;
  await L.setArt('r', ar('EV').key, null);
  await L.setArt('r', ar('Duplo').key, null);
}
mode = (k) => (/^search(\/album)?\|EV /.test(k) ? 'texto estranho' : undefined);
A.forget();
await A.run();
eq([A.error, got('EV'), got('Duplo')], ['', null, 'none'], 'resposta estranha: pula só aquele artista');
await L.setArt('r', ar('Duplo').key, null);
mode = (k) => {
  A.setOn(false);
  return undefined;
};
calls = [];
A.forget();
await A.run();
eq([A.error, A.on, got('EV'), got('Duplo'), calls.length], ['', false, null, null, 1], 'desligar no meio para a rodada no pedido seguinte');
mode = 'ok';

/* ---------- com a busca desligada e ofertas ---------- */
A.setOn(true);
await new Promise((ok) => setTimeout(ok, 0));
while (A.running) await new Promise((ok) => setTimeout(ok, 5));
globalThis.V.ui.settings.webArt = undefined;
eq(A.offer(), true, 'oferece a busca enquanto há artista sem foto e a pessoa não respondeu');
globalThis.V.ui.settings.webArt = false;
eq(A.offer(), false, 'depois da resposta, não oferece mais');
A.available = false;
eq([A.offer(), A.statusText().includes('outra página')], [false, true], 'sem a busca (dentro de outra página): não oferece e explica');
A.available = true;
A.setOn(false);
eq([L.artAuto, ar('Yelva').photo], [false, false], 'desligada: as fotos automáticas somem');

/* ---------- backup e carga ---------- */
A.setOn(true);
while (A.running) await new Promise((ok) => setTimeout(ok, 5));
await L.setArt('a', al('Fita').id, { cover: 'c9', by: 'manual' });
await settle();
const backup = JSON.parse(await L.exportBackup());
eq([backup.art.length > 0, backup.art.every((x) => x.v.s || x.v.off), backup.art.some((x) => x.kind === 'a' && x.key === al('Fita').id), webArt().some(L.artSaved), backup.art.some((x) => 'cover' in x.v)], [true, true, false, true, false], 'backup: leva os endereços da internet, sem imagem do computador, sem cópia guardada nem "não achou"');
// Restaurar por cima: a mesma imagem mantém a cópia daqui; outra imagem tira a cópia velha.
const yk = ar('YUGO LAMA').key;
const bk = ar('Birel').key;
const yOld = L.art.r.get(yk).cover;
const bOld = L.art.r.get(bk).cover;
const over = await L.importBackup(JSON.stringify({ app: 'trilha', tracks: [], art: [{ kind: 'r', key: yk, v: { ...L.art.r.get(yk), cover: 'czz' } }, { kind: 'r', key: bk, v: { s: pic('artist', 980), by: 'auto', at: 15, cover: bOld } }] }));
eq([over.arts, L.art.r.get(yk).cover, L.art.r.get(bk).cover, L.covers.has(yOld), L.covers.has(bOld)], [2, yOld, undefined, true, false], 'restaurar: a mesma imagem mantém a cópia daqui; outra imagem tira a cópia velha e não aceita a cópia do outro aparelho');
A.keepAll();
await settle();
eq(L.art.r.get(bk).cover, copyId(pic('artist', 980)), 'restaurar: depois, a imagem nova é baixada para este aparelho');
const saved = { r: new Map(L.art.r), a: new Map(L.art.a) };
L.art.r.clear();
L.art.a.clear();
await L.setArt('r', ar('Yelva').key, { s: pic('artist', 777), by: 'manual', at: 7 });
const res = await L.importBackup(JSON.stringify({ ...backup, art: [...backup.art, { kind: 'r', key: 'x', v: { s: 'https://evil.example/a.jpg' } }, { kind: 'z', key: 'y', v: { off: 1 } }] }));
eq([L.art.r.get(ar('Yelva').key).s, res.arts, L.art.r.has('x')], [pic('artist', 777), backup.art.length - 1, false], 'restaurar: escolha feita aqui vale mais; endereço estranho é recusado');
A.keepAll();
await settle();
const cartCopy = L.art.r.get(cart.key).cover;
L.art.r.clear();
L.art.a.clear();
await L.load();
eq([L.art.r.size > 0, L.art.r.get(ar('Yelva').key).s, L.art.a.get(al('Fita').id).cover], [true, pic('artist', 777), 'c9'], 'carga: as escolhas voltam do banco');
eq([!!cartCopy, L.art.r.get(cart.key).cover, cart.cover], [true, cartCopy, cartCopy], 'carga: a cópia guardada volta com a escolha e é a que aparece');
for (const k of ['r', 'a']) for (const [key, v] of saved[k]) if (!L.art[k].has(key)) L.art[k].set(key, v);
await L.clearAll();
eq([L.art.r.size, L.art.a.size, (await store.range('kv', 'arte:', 'arte:\uffff')).length], [0, 0, 0], 'limpar biblioteca apaga as escolhas');
A.setOn(false);

/* ---------- músicas adicionadas no meio da busca ---------- */
// Ela terminava sem olhar para elas, e as fotos e capas só vinham quando o app abria de novo. O módulo é lido outra vez,
// com o aviso da biblioteca chegando na hora.
{
  const { debounce } = u;
  const timeout = globalThis.setTimeout;
  u.debounce = (fn) => fn;
  vm.runInThisContext(fs.readFileSync(path.join(root, 'js/artwork.js'), 'utf8'), { filename: 'js/artwork.js' });
  u.debounce = debounce;
  const B = globalThis.V.art;
  Object.assign(B, { available: true, send: A.send, fetchBytes: A.fetchBytes });
  B.init(true);
  globalThis.addEventListener = () => {};
  globalThis.setTimeout = () => 0; // sem a busca que começa 3 s depois de abrir
  B.start();
  globalThis.setTimeout = timeout;
  T({ title: 'Um', artists: ['Duplo'], path: 'M/Duplo/Um.mp3' });
  L.rebuild();
  const first = B.run();
  T({ title: 'Gato', artists: ['Ako Pinho'], path: 'M/Ako Pinho/Gato.mp3' });
  L.rebuild();
  V.emit('library');
  eq([B.running, B.total], [true, 1], 'a busca começou só com o artista de antes');
  await first;
  for (let i = 0; i < 500 && (B.running || B.saving); i++) await new Promise((ok) => setTimeout(ok, 2));
  eq(['Duplo', 'Ako Pinho'].map(got), ['none', 'nome'], 'run: o artista que chega no meio da busca é procurado em seguida');
  eq([B.running, B.todo().rs.length], [false, 0], 'run: e a busca termina');
  B.setOn(false);
}

console.log(fails ? `✗ ${fails} de ${checks} verificações falharam` : `✓ ${checks}/${checks} verificações das fotos e capas`);
process.exit(fails ? 1 : 0);
