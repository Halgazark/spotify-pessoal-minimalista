// Testes da busca de fotos de discos (js/rotulo-web.js), sem navegador e sem internet: quem responde são um MusicBrainz e
// um Cover Art Archive de mentira, com nomes inventados, que recusam pedidos como os de verdade.
// Uso: node tests/rotulos.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
const load = (f) => vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
for (const f of ['js/util.js', 'js/store.js', 'js/library.js', 'js/repetidas.js', 'js/artwork.js', 'js/letras.js']) load(f);
const V = globalThis.V;
const { lib: L, store, u } = V;
await store.init(); // sem IndexedDB no Node: tudo em memória
let slept = [];
u.sleep = (ms) => (slept.push(ms), new Promise((done) => setImmediate(done)));
const tela = { 'cd-status': { setAttribute() {}, textContent: '' }, 'cd-again': { hidden: false, textContent: '' } };
globalThis.document = { getElementById: (id) => tela[id] || null };
let depois = []; // o que a busca marcou para daqui a minutos
const timer = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...a) => (ms >= 60000 ? (depois.push({ fn, ms }), 0) : timer(fn, ms, ...a));
const online = (on) => Object.defineProperty(globalThis.navigator, 'onLine', { value: on, configurable: true });
online(true);
V.ui = { settings: {}, saveSettings() {}, toast() {} };
V.player = { current: null };
V.fluxo = { encarte: null };
V.art.available = true;
let updated = [];
V.rotulo = {
  edition: (a) => ({ type: 'album', id: a.id, discTrack: a.tracks[0] }),
  keyOf: (d) => 'cd-print:album:' + d.id,
  hasOriginal: async () => false,
  // A imagem de mentira é um texto: "disco 12" tem um CD à vista, "miolo 12" não.
  discIn: (img) => (img.text.startsWith('disco') ? { x: 0.5, y: 0.5, r: 0.48, hub: 0.3, sure: true } : null),
  updated: (k) => updated.push(k || '*'),
};
L.decodeImage = async (blob) => ({ text: await blob.text() });
L.scaled = async (img) => new Blob([img.text], { type: 'image/jpeg' });
load('js/rotulo-web.js');
const web = V.rotulo.web;

let fails = 0;
let checks = 0;
const eq = (got, want, label) => {
  checks++;
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g !== w) fails++, console.log(`✗ ${label}\n    obtido:   ${g}\n    esperado: ${w}`);
};
const ok = (cond, label) => eq(!!cond, true, label);

/* ---------- o título sem o que fala da edição ---------- */
for (const [title, want] of [
  ['Céu', 'Céu'],
  ['Céu (Deluxe Edition)', 'Céu'],
  ['Céu [Remasterizado]', 'Céu'],
  ['Céu (2011 Remastered Version)', 'Céu'],
  ['Céu - Edição de 20 anos', 'Céu'],
  ['Céu: Expanded Edition', 'Céu'],
  ['Céu (Trilha Sonora Original)', 'Céu'],
  ['Céu - Single', 'Céu'],
  ['Céu - EP', 'Céu'],
  ['Céu EP', 'Céu'],
  ['Céu (Disc 2)', 'Céu'],
  ['Céu [Explicit] (Bonus Track Version)', 'Céu'],
  ['Céu (feat. Ana Lume)', 'Céu'],
  ['Céu (Ao Vivo)', 'Céu (Ao Vivo)'], // é outro disco
  ['Céu (Live Deluxe Edition)', 'Céu (Live Deluxe Edition)'],
  ["Céu (Ana's Version)", "Céu (Ana's Version)"], // uma regravação também
  ['Céu - Volume 2', 'Céu - Volume 2'],
  ['Céu: Mar', 'Céu: Mar'],
  ['Mar - Céu - Remaster', 'Mar - Céu'],
  ['(Deluxe)', '(Deluxe)'], // sobrar nada não vale
  ['÷ (Deluxe)', '÷'],
  ['Céu Deluxe Edition', 'Céu'], // sem parênteses
  ['CÉU. COLLECTORS EDITION.', 'CÉU'],
  ['Céu Edição Especial', 'Céu'],
  ['Céu 25th Anniversary Edition', 'Céu'],
  ['Céu (Super Deluxe Edition) [2019 Remix & Remaster]', 'Céu'],
  ['Céu (2022 Mix)', 'Céu'],
  ['Céu (Remixes)', 'Céu (Remixes)'],
  ['Primeira Edição', 'Primeira Edição'],
]) eq(web.strip(title), want, `strip: ${title}`);

/* ---------- o álbum daqui e o grupo de lá ---------- */
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let nid = 0;
// Um álbum daqui, como library.js entrega.
const album = (title, artist, { year = 0, count = 12, first = 1, artists = [artist] } = {}) => {
  const id = 'a' + ++nid;
  const tracks = Array.from({ length: count }, (_, i) => `${id}-${i}`);
  tracks.forEach((t, i) => L.tracks.set(t, { id: t, title: 'Faixa ' + (i + 1), track: first + i, src: 'blob', discPicture: false }));
  return { id, title, artist, artists, year, tracks, plays: 0, added: 0 };
};
const group = (n, title, artist, more = {}) => ({ id: uuid(n), title, 'primary-type': 'Album', 'first-release-date': '2001-05-02', count: 3,
  'artist-credit': [].concat(artist).map((name) => ({ name, artist: { id: uuid(900), name } })), releases: [{ title, status: 'Official' }], ...more });
const pick = (a, ...list) => web.choose(web.about(a), list)?.id.slice(-2).replace(/^0/, '') || null;

eq(pick(album('Céu', 'Trio Garoa'), group(1, 'Céu', 'Outro Trio'), group(2, 'Céu', 'Trio Garoa')), '2', 'o mesmo título de outro artista não serve');
eq(pick(album('Céu', 'Trio Garoa'), group(1, 'Céu Aberto', 'Trio Garoa')), null, 'um título parecido também não');
eq(pick(album('CEU!', 'trio garôa'), group(1, 'Céu', 'Trio Garoa')), '1', 'acento, maiúscula e pontuação não contam');
eq(pick(album('Céu (Deluxe)', 'Trio Garoa'), group(1, 'Céu', 'Trio Garoa')), '1', 'a edição especial está no grupo do álbum');
eq(pick(album("Céu (Ana's Version)", 'Ana Lume'), group(1, 'Céu', 'Ana Lume'), group(2, "Céu (Ana’s Version)", 'Ana Lume')), '2', 'a regravação é outro grupo');
eq(pick(album("Céu (Ana's Version)", 'Ana Lume'), group(1, 'Céu', 'Ana Lume')), null, 'e, sem o grupo dela, não vale o do original');
eq(pick(album('Céu. EDIÇÃO DE COLECIONADOR.', 'Trio Garoa'), group(1, 'Céu', 'Trio Garoa', { releases: [{ title: 'Céu. Edição de Colecionador.', status: 'Official' }] })), '1', 'o título de uma das edições também vale');
eq(pick(album('Céu', 'Ana Lume'), group(1, 'Céu & Mar', 'Ana Lume', { releases: [{ title: 'Céu', status: 'Official' }] }), group(2, 'Céu', 'Ana Lume')), '2', 'mas o do grupo vem antes');
eq(pick(album('Céu 25 (Deluxe)', 'Trio Garoa'), group(1, 'Céu', 'Trio Garoa', { releases: [{ title: 'Céu', status: 'Official' }, { title: 'Céu 25', status: 'Official' }] })), '1', 'e a edição de aniversário que mudou de nome');
eq(pick(album('Céu', 'Garoa'), group(1, 'Céu', 'Trio Garoa', { 'artist-credit': [{ name: 'Trio Garoa', artist: { id: uuid(900), name: 'Trio Garoa', aliases: [{ name: 'Garoa' }] } }] })), '1', 'outro nome do mesmo artista');
eq(pick(album('Céu', 'Ana Lume'), group(1, 'Céu', ['Ana Lume', 'Bruno Sol'])), '1', 'um disco a dois, com um dos nomes');
eq(pick(album('Céu', 'Ana Lume & Bruno Sol', { artists: ['Ana Lume', 'Bruno Sol'] }), group(1, 'Céu', 'Bruno Sol & Ana Lume')), '1', 'os nomes em outra ordem');
eq(pick(album('Céu - Single', 'Trio Garoa', { count: 1 }), group(1, 'Céu', 'Trio Garoa'), group(2, 'Céu', 'Trio Garoa', { 'primary-type': 'Single' })), '2', 'um single é o single, e não o álbum de mesmo nome');
eq(pick(album('Céu', 'Trio Garoa'), group(1, 'Céu', 'Trio Garoa', { 'primary-type': 'Single' }), group(2, 'Céu', 'Trio Garoa')), '2', 'um álbum inteiro não é o single');
eq(pick(album('Céu', 'Trio Garoa'), group(1, 'Céu', 'Trio Garoa', { 'primary-type': 'Single' })), null, 'nem quando só existe o single');
eq(pick(album('Céu', 'Trio Garoa', { count: 1, first: 9 }), group(1, 'Céu', 'Trio Garoa', { 'primary-type': 'Single' }), group(2, 'Céu', 'Trio Garoa')), '2', 'uma música só, mas a nona: é do álbum');
const same = [group(1, 'Trio Garoa', 'Trio Garoa', { 'first-release-date': '1994' }), group(2, 'Trio Garoa', 'Trio Garoa', { 'first-release-date': '2001' }), group(3, 'Trio Garoa', 'Trio Garoa', { 'first-release-date': '2008', count: 40 })];
eq(pick(album('Trio Garoa', 'Trio Garoa', { year: 2001 }), ...same), '2', 'vários discos com o nome da banda: decide o ano');
eq(pick(album('Trio Garoa', 'Trio Garoa', { year: 1995 }), ...same), '1', 'um ano de diferença ainda vale');
eq(pick(album('Trio Garoa', 'Trio Garoa'), ...same), null, 'sem o ano, nenhum: um CD sem foto é melhor do que o errado');
eq(web.choose(web.about(album('Trio Garoa', 'Trio Garoa', { year: 2015 })), same), { id: uuid(3), exact: true }, 'ano de reedição: o mais editado, e só com o mesmo número de músicas');
const va = (n, title, more) => group(n, title, 'Various Artists', { 'artist-credit': [{ name: 'Various Artists', artist: { id: '89ad4ac3-39f7-470e-963a-56509c546377', name: 'Various Artists' } }], ...more });
const mix = album('Verão na Serra', 'Vários artistas', { year: 2001, artists: [] });
eq(web.choose(web.about(mix), [group(1, 'Verão na Serra', 'Trio Garoa'), va(2, 'Verão na Serra')]), { id: uuid(2), exact: false }, 'coletânea: só a de vários artistas');
eq(web.choose(web.about({ ...mix, year: 2019 }), [va(2, 'Verão na Serra')]), { id: uuid(2), exact: true }, 'coletânea de outro ano: só com o mesmo número de músicas');
eq(web.choose(web.about(mix), [{ ...va(2, 'Verão na Serra'), id: '../../x' }, null, {}].filter(Boolean)), null, 'um id estranho nunca entra num endereço');

/* ---------- as edições, das que mais prometem para as que menos ---------- */
const edition = (n, more = {}) => ({ id: uuid(n), title: 'Céu', date: '2001', media: [{ format: 'CD', 'track-count': 12 }], 'cover-art-archive': { count: 6, front: true, back: true, darkened: false }, ...more });
const art = (count, more = {}) => ({ 'cover-art-archive': { count, front: count > 0, back: count > 1, darkened: false, ...more } });
const media = (...f) => ({ media: f.map((format) => ({ format, 'track-count': 12 })) });
const ceu = web.about(album('Céu', 'Trio Garoa', { year: 2001 }));
const order = (d, exact, ...list) => web.rank(list, d, exact).map((id) => +id.slice(-3));
eq(order(ceu, false, edition(1, art(0)), edition(2, art(1)), edition(3, art(2)), edition(4)), [4], 'só com a frente e o verso não há foto do disco: nem pergunta');
eq(order(ceu, false, edition(1, art(3)), edition(2, art(9))), [2, 1], 'primeiro a que tem mais fotos');
eq(order(ceu, false, edition(1, { ...art(9), date: '2015', title: 'Céu (Deluxe)', media: [{ format: 'CD', 'track-count': 20 }] }), edition(2, art(5))), [2, 1], 'entre as que têm fotos, a mais parecida com a da pessoa');
eq(order(ceu, false, edition(1, media('12" Vinyl')), edition(2, media('Digital Media')), edition(3, media('CD', '12" Vinyl')), edition(4, media('Cassette')), edition(5, media('8cm CD')), edition(6, media(null)), edition(7, { media: [] })), [], 'vinil, fita, arquivo e mini-CD não servem');
eq(order(ceu, false, edition(1, media('CD', 'DVD-Video')), edition(2, media('SHM-CD')), edition(3, media('Hybrid SACD (CD layer)')), edition(4, media('CD-R')), edition(5, media('DVD', 'CD'))), [2, 3, 1, 4], 'as variantes do CD, sim; o CD gravado por último');
eq(order(ceu, false, edition(1, art(9, { darkened: true })), edition(2), { id: 'x/../y', ...art(9) }), [2], 'fotos retiradas e ids estranhos ficam de fora');
eq(order(ceu, true, edition(1, { media: [{ format: 'CD', 'track-count': 10 }] }), edition(2)), [2], 'na dúvida, só com o mesmo número de músicas');
eq(web.rank(Array.from({ length: 30 }, (_, i) => edition(i + 1)), ceu, false).length, 6, 'seis edições, no máximo');
eq(web.rank(undefined, ceu, false), [], 'resposta sem a lista');

/* ---------- a foto do disco entre as da edição ---------- */
const img = (id, types, more = {}) => ({ id, types, approved: true, front: false, back: false, comment: '', image: 'http://exemplo.invalid/' + id, ...more });
const which = (d, ...list) => web.photos(list, d).map((x) => x.id + (x.weak ? '?' : '')).join();
eq(which(ceu, img(1, ['Front'], { front: true }), img(2, ['Booklet']), img(3, ['Medium'])), '3', 'só a da mídia');
eq(which(ceu, img(1, ['Medium'], { approved: false }), img(2, ['Medium'], { front: true }), img('3/../4', ['Medium'])), '', 'nem a não aprovada, nem a que também é a frente, nem um id estranho');
eq(which(ceu, img(1, ['Medium', 'Matrix/Runout']), img(2, ['Medium'], { comment: 'Disc 1 matrix' }), img(3, ['Medium'], { comment: 'DVD' }), img(4, ['Medium'], { comment: 'back of CD' }), img(5, ['Medium'])), '5', 'nem o miolo, nem o verso, nem o DVD');
eq(which(ceu, img(1, ['Medium', 'Tray']), img(2, ['Medium'], { comment: 'CD 2' }), img(3, ['Medium'], { comment: 'CD 1' })), '3,1,2?', 'o disco 1 solto primeiro, depois na bandeja, e o 2 só na falta de outro');
eq(which(ceu, img(1, ['Medium'], { comment: 'With library sticker' }), img(2, ['Medium'])), '2,1?', 'o exemplar com adesivo de biblioteca também');
eq(which(web.about(album('Céu (Disc 2)', 'Trio Garoa')), img(1, ['Medium'], { comment: 'Disc 1' }), img(2, ['Medium'], { comment: 'Disc 2' })), '2,1?', 'o álbum que é o disco 2 pede o rótulo do disco 2');
eq(web.photos(undefined, ceu), [], 'resposta sem fotos');

/* ---------- a busca inteira, com um serviço que recusa ---------- */
let world; // os álbuns de lá: título → { artist, photos: 'disco' | 'miolo' | '', down }
let calls = [];
let refuse = () => 0; // (url) → código de erro ou 0
const reply = (status, body, type = 'application/json') => ({ ok: status === 200, status, headers: { get: () => null }, json: async () => body, blob: async () => new Blob([body], { type }) });
globalThis.fetch = async (href, opts) => {
  await new Promise((done) => setImmediate(done));
  if (opts.signal.aborted) throw new Error('AbortError');
  const url = new URL(href);
  calls.push(url);
  if (opts.credentials !== 'omit' || opts.referrerPolicy !== 'no-referrer') throw new Error('pedido com rastro');
  const bad = refuse(url);
  if (bad === 'caiu') throw new TypeError('Failed to fetch');
  if (bad) return reply(bad, {});
  const all = Object.entries(world).map(([title, w], i) => ({ title, n: i + 1, ...w }));
  const at = (id) => all.find((w) => uuid(w.n) === id);
  if (url.pathname === '/ws/2/release-group') {
    const q = url.searchParams.get('query');
    const list = all.filter((w) => q.includes(`releasegroup:"${w.title}"`)).map((w) => group(w.n, w.title, w.artist || 'Trio Garoa'));
    return reply(200, { count: list.length, 'release-groups': list });
  }
  if (url.pathname === '/ws/2/release') {
    const w = at(url.searchParams.get('release-group'));
    return reply(200, { releases: [edition(w.n, { title: w.title, ...art(1) }), edition(w.n + 500, { title: w.title, ...art(w.photos == null ? 1 : 5) })] });
  }
  const w = at(uuid(+/(\d{12})/.exec(url.pathname)[1] % 500));
  if (w.down) throw new TypeError('Failed to fetch');
  if (/\.jpg$/.test(url.pathname)) return reply(200, `${w.photos} ${w.n}`, 'image/jpeg');
  return reply(200, { images: [img(1, ['Front'], { front: true }), ...(w.photos ? [img(70 + w.n, ['Medium'])] : [])] });
};
const mbCalls = () => calls.filter((c) => c.hostname === 'musicbrainz.org');
const archiveCalls = () => calls.filter((c) => c.hostname !== 'musicbrainz.org');
// Recomeça com estes álbuns nas duas pontas. here: títulos daqui.
async function fresh(there, here = Object.keys(there)) {
  web.setOn(false);
  world = there;
  refuse = () => 0;
  online(true);
  await store.clear('kv');
  L.tracks.clear();
  L.albums = new Map(here.map((x) => (typeof x === 'string' ? album(x, 'Trio Garoa', { year: 2001 }) : x)).map((a) => [a.id, a]));
  [calls, slept, depois, updated] = [[], [], [], []];
  V.player.current = null;
  web.on = true;
}
const saved = async () => {
  const out = {};
  for (const a of L.albums.values()) {
    const w = await web.cached(a.id);
    out[a.title] = w ? (w.image ? await w.image.text() : 'não há') : '?';
  }
  return out;
};
const ten = Object.fromEntries('Céu,Mar,Sol,Lua,Chuva,Vento,Areia,Farol,Serra,Rio'.split(',').map((t) => [t, { photos: 'disco' }]));

// 1. O serviço recusa seis em cada sete pedidos, como nos dias cheios: mais devagar, mas acha tudo.
await fresh(ten);
let k = 0;
refuse = (url) => (url.hostname === 'musicbrainz.org' && ++k % 7 ? 503 : 0);
await web.run();
eq([web.found, web.done, web.total, web.error, web.running], [10, 10, 10, '', false], 'serviço cheio: insiste até achar os dez');
eq((await saved()).Rio, 'disco 10', 'cada álbum com a foto dele');
eq(mbCalls().filter((c) => c.pathname.endsWith('release-group')).length, 2 * 7, 'duas buscas bastam para dez álbuns (oito numa só), com as recusas');
ok(slept.every((ms) => ms <= 5000) && Math.max(...slept) > 1700, 'a espera cresce a cada recusa, sem passar de 5 segundos');
ok(archiveCalls().every((c) => c.protocol === 'https:' && c.hostname === 'coverartarchive.org' && /^\/release\/[0-9a-f-]{36}(\/\d+-1200\.jpg)?$/.test(c.pathname)), 'os endereços das fotos são montados só com ids');
eq(tela['cd-status'].textContent, '10 rótulos encontrados em 10 álbuns. Os outros CDs mantêm a arte do arquivo ou da capa.', 'o resumo no fim');
eq(updated.filter((x) => x.startsWith('cd-print:')).length, 10, 'cada CD é redesenhado quando a foto chega');

// 2. O serviço não atende nunca: a busca para com calma, diz isso, e continua de onde estava.
await fresh(ten);
k = 0;
refuse = (url) => (url.hostname === 'musicbrainz.org' && ++k > 4 ? 503 : 0); // a busca e três listas passam
await web.run();
eq([web.found, web.done, web.error], [3, 3, 'cheio'], 'parou no quarto álbum, com três prontos');
eq(k - 4, 40, 'quarenta tentativas do mesmo pedido, e não mais');
eq(tela['cd-status'].textContent, 'O MusicBrainz está cheio agora. A busca continua sozinha daqui a alguns minutos, de onde parou. Faltam 7 álbuns.', 'a mensagem diz que ela continua sozinha');
eq([tela['cd-again'].hidden, tela['cd-again'].textContent], [false, 'Tentar agora'], 'e o botão deixa tentar já');
eq(depois.map((x) => x.ms), [120000], 'marcou a volta para daqui a 2 minutos');
calls = [];
refuse = () => 0;
await depois.pop().fn();
for (let n = 0; web.running && n < 2000; n++) await new Promise((done) => setImmediate(done));
eq([web.found, web.done, web.error], [10, 10, ''], 'voltou sozinha e terminou');
eq(mbCalls().filter((c) => c.searchParams.get('release-group')).length, 7, 'sem perguntar de novo pelos três que já tinha');

// 3. A foto de um álbum não vem: os outros não esperam por ela, e ela não vira "não existe".
await fresh({ ...ten, Céu: { photos: 'disco', down: true } });
await web.run();
eq([web.found, web.done, web.error], [9, 9, 'fotos'], 'os outros nove foram achados');
eq((await saved()).Céu, '?', 'o que falhou não fica marcado como inexistente');
ok(archiveCalls().some((c) => c.hostname === 'archive.org' && c.pathname.startsWith('/cors/mbid-')), 'antes de desistir, tenta direto no Internet Archive');
world.Céu.down = false;
await web.again();
eq([web.found, web.error, (await saved()).Céu], [10, '', 'disco 1'], 'e entra quando o arquivo de fotos volta');

// 4. O arquivo de fotos inteiro caiu: três álbuns bastam para saber.
await fresh(Object.fromEntries(Object.keys(ten).map((t) => [t, { photos: 'disco', down: true }])));
await web.run();
eq([web.found, web.error], [0, 'fotos'], 'para e avisa');
eq(mbCalls().filter((c) => c.searchParams.get('release-group')).length, 3, 'sem insistir nos dez');

// Um álbum que falhou e saiu da biblioteca não deixa a busca esperando por ele.
world.Mar.down = false;
L.albums = new Map([...L.albums].filter(([, a]) => a.title === 'Mar'));
web.error = '';
await web.run();
eq([web.found, web.total, web.error], [1, 1, ''], 'os que saíram da biblioteca não contam mais');

// 5. Desligar no meio de uma espera vale na hora.
await fresh(ten);
refuse = () => 503;
let going = web.run();
await new Promise((done) => timer(done, 20));
web.setOn(false);
const until = calls.length;
await going;
await new Promise((done) => timer(done, 20));
eq([calls.length - until, web.running, Object.values(await saved()).every((x) => x === '?')], [0, false, true], 'nenhum pedido depois de desligar, e nada foi gravado');

// 6. O que as versões anteriores deixaram: "não existe" é procurado de novo, e a foto do miolo sai.
await fresh({ Céu: { photos: 'disco' }, Mar: {}, Sol: { photos: 'disco' } });
const [ceuId, marId, solId] = [...L.albums.keys()];
await store.put('kv', { k: 'cd-web:' + ceuId, v: { image: null, at: Date.now() } });
await store.put('kv', { k: 'cd-web:' + marId, v: { image: new Blob(['miolo 9'], { type: 'image/jpeg' }), release: uuid(9), at: Date.now() } });
await store.put('kv', { k: 'cd-web:' + solId, v: { image: new Blob(['disco 9'], { type: 'image/jpeg' }), release: uuid(9), at: Date.now() } });
await web.run();
eq(await saved(), { Céu: 'disco 1', Mar: 'não há', Sol: 'disco 9' }, 'acha o que tinha dado por perdido, tira o miolo e mantém a foto boa');
ok(updated.includes('cd-print:album:' + marId), 'o CD que perdeu a foto também é redesenhado');

// 7. O que não existe fica marcado, até a pessoa pedir de novo.
await fresh({ Céu: {}, Mar: { photos: 'miolo' } }, ['Céu', 'Mar', 'Só Aqui']);
await web.run();
eq([await saved(), web.found, web.error], [{ Céu: 'não há', Mar: 'não há', 'Só Aqui': 'não há' }, 0, ''], 'sem foto, só com o miolo, ou álbum que não está lá');
eq(tela['cd-again'].textContent, 'Procurar de novo', 'o botão, com a busca terminada');
calls = [];
await web.run();
eq(calls.length, 0, 'abrir a Trilha de novo não pergunta outra vez');
world.Céu.photos = 'disco';
await web.again();
eq((await saved()).Céu, 'disco 1', '"Procurar de novo" pergunta');

// 8. A ordem: o CD que toca, depois os mais ouvidos.
await fresh(ten);
[...L.albums.values()].forEach((a) => (a.plays = { Rio: 9, Lua: 5 }[a.title] || 0));
L.albumOf.clear();
L.albumOf.set('tocando', [...L.albums.values()].find((a) => a.title === 'Farol').id);
V.player.current = 'tocando';
await web.run();
eq(updated.slice(0, 3).map((x) => L.albums.get(x.split(':')[2]).title), ['Farol', 'Rio', 'Lua'], 'o que toca, e depois os mais ouvidos');

// 9. Um nome que o serviço não entende não para os outros.
await fresh(ten, [...Object.keys(ten), 'Quebra']);
refuse = (url) => ((url.searchParams.get('query') || '').includes('Quebra') ? 400 : 0);
await web.run();
eq([web.found, web.error, (await saved()).Quebra], [10, '', 'não há'], 'os dez foram achados do mesmo jeito');

// 10. Sem internet, a espera é pela conexão. Sem espaço, a busca para e diz por quê.
await fresh(ten);
refuse = () => 'caiu';
online(false);
await web.run();
eq([web.error, calls.length, tela['cd-status'].textContent], ['rede', 1, 'Sem internet agora. A busca continua quando a conexão voltar. Faltam 10 álbuns.'], 'sem internet, não insiste');
await fresh(ten);
const put = store.put;
store.put = async () => { throw Object.assign(new Error('cheio'), { name: 'QuotaExceededError' }); };
await web.run();
store.put = put;
eq([web.error, tela['cd-status'].textContent, tela['cd-again'].textContent, depois.length], ['disco', 'A busca parou: não há espaço no aparelho para guardar os rótulos.', 'Procurar de novo', 0], 'sem espaço, espera a pessoa');

console.log(fails ? `✗ ${fails} de ${checks} falharam` : `✓ ${checks} verificações da busca de rótulos passaram`);
process.exit(fails ? 1 : 0);
