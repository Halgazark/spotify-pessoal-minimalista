// Testes do diário de escuta e das contas da Retrospectiva (sem navegador).
// Uso: node tests/retro.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Horários locais do Brasil (sem horário de verão desde 2019). Mais abaixo, um teste troca para Nova York.
process.env.TZ = 'America/Sao_Paulo';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
for (const f of ['js/util.js', 'js/store.js', 'js/library.js', 'js/repetidas.js', 'js/retro.js']) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
const { lib: L, retro: R, store } = globalThis.V;
await store.init(); // sem IndexedDB no Node: tudo em memória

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
const at = (y, m, d, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();

/* ---------- biblioteca de teste ---------- */
const T = (o) => {
  const t = { src: 'blob', artists: [], album: '', albumArtist: '', year: 0, track: 0, disc: 0, genre: '', duration: 200, plays: 0, added: 1, ...o };
  t.artists = L.creditsOf(t.artists, t.title); // como na importação e na carga
  return L.tracks.set(t.id, t);
};
T({ id: 't1', title: 'Manhã', artists: ['Maré Alta'], album: 'Faróis', path: 'M/Maré Alta/Faróis/01.mp3', genre: 'MPB', duration: 200, cover: 'c1' });
T({ id: 't2', title: 'Farol', artists: ['Maré Alta feat. Ana Lume'], album: 'Faróis', path: 'M/Maré Alta/Faróis/02.mp3', genre: 'MPB', duration: 180, cover: 'c1' });
T({ id: 't3', title: 'Manhã', artists: ['Maré Alta'], album: 'Ao Vivo', path: 'M/Maré Alta/Ao Vivo/05.mp3', genre: 'MPB', duration: 190 });
T({ id: 't4', title: 'Chuva', artists: ['Trio Garoa'], album: 'Café', path: 'M/Trio Garoa/Café/01.mp3', genre: 'Jazz', duration: 150 });
T({ id: 't5', title: 'Solta', artists: ['Solo'], path: 'x.mp3', duration: 120 });
L.rebuild();
const albumId = (title) => [...L.albums.values()].find((a) => a.title === title).id;

/* ---------- summarize ---------- */
const E = (id, when, s, snap = {}) => ({ id, at: when, s, ti: '', ar: [], al: '', ...snap });
const log = [
  E('t4', at(2025, 12, 30, 10), 150),
  E('t1', at(2026, 3, 10, 8), 200),
  E('t1', at(2026, 3, 10, 9), 200),
  E('t3', at(2026, 3, 10, 21), 190),
  E('t2', at(2026, 3, 11, 21, 30), 180),
  E('t4', at(2026, 3, 12, 22), 100),
  E('t2', at(2026, 3, 14, 23), 60),
  E('t5', at(2026, 7, 1, 12), 120),
  E('gone1', at(2026, 7, 1, 12, 5), 240, { ti: 'Velha', ar: ['Banda Antiga'], al: 'Antigo' }),
];
const now = at(2026, 12, 19, 15);
const s = R.summarize(log, '2026', now);
eq([s.plays, s.secs, s.songs, s.artists, s.days], [8, 1290, 5, 5, 5], 'totais do ano (sem o registro de 2025)');
eq(s.top.map((x) => [x.title, x.plays, x.id]), [['Manhã', 3, 't1'], ['Farol', 2, 't2'], ['Velha', 1, null], ['Solta', 1, 't5'], ['Chuva', 1, 't4']],
  'mais ouvidas: mesma música em dois álbuns conta junto; empate decidido pelo tempo; a que saiu fica sem id');
eq(s.top[0].cover, 'c1', 'capa da música mais ouvida');
eq(s.topArtists.map((x) => [x.name, x.plays, !!x.id]), [['Maré Alta', 5, true], ['Ana Lume', 2, true], ['Banda Antiga', 1, false], ['Solo', 1, true], ['Trio Garoa', 1, true]],
  'artistas: convidado (feat.) também conta; quem saiu da biblioteca usa o nome guardado');
eq(s.topAlbums.map((x) => [x.title, x.plays, x.id]), [['Faróis', 4, albumId('Faróis')], ['Antigo', 1, null], ['Ao Vivo', 1, albumId('Ao Vivo')], ['Café', 1, albumId('Café')]],
  'álbuns: sem "Faixas avulsas"; o álbum de uma música que saiu usa o nome guardado');
const hours = new Array(24).fill(0);
for (const h of [8, 9, 21, 21, 22, 23, 12, 12]) hours[h]++;
eq(s.hours, hours, 'músicas por hora');
eq(s.weekdays, [0, 0, 3, 3, 1, 0, 1], 'músicas por dia da semana (10/3/2026 é terça, 1/7/2026 é quarta)');
eq(s.timeline.map((x) => x.plays), [0, 0, 6, 0, 0, 0, 2, 0, 0, 0, 0, 0], 'linha do tempo por mês');
eq(s.timeline[2], { label: 'mar', plays: 6, secs: 930 }, 'mês de março');
eq(s.streak && [s.streak.len, s.streak.from === R.dayNum(at(2026, 3, 10)), s.streak.to === R.dayNum(at(2026, 3, 12))], [3, true, true], 'sequência de 3 dias');
eq(s.peakDay && [s.peakDay.plays, s.peakDay.day === R.dayNum(at(2026, 3, 10))], [3, true], 'dia com mais músicas');
eq(s.repeat && [s.repeat.title, s.repeat.n, s.repeat.day === R.dayNum(at(2026, 3, 10))], ['Manhã', 3, true], 'música repetida num dia só');

// Registros de antes da 1.2.1, de músicas que saíram: "A; B" guardado como um nome só.
const antigo = R.summarize([
  E('gone2', at(2026, 8, 1, 10), 200, { ti: 'Junto', ar: ['YUGO LAMA; Birel'], al: 'Fita' }),
  E('gone3', at(2026, 8, 1, 11), 200, { ti: 'Sozinho', ar: ['YUGO LAMA'], al: 'Fita' }),
], '2026', now);
eq(antigo.topArtists.map((x) => [x.name, x.plays]), [['YUGO LAMA', 2], ['Birel', 1]], 'diário antigo: nomes juntos com ";" contam separados');
eq(antigo.artists, 2, 'diário antigo: dois artistas, não três');
eq(antigo.top.map((x) => x.artist).sort(), ['YUGO LAMA', 'YUGO LAMA, Birel'], 'diário antigo: artistas da música separados por vírgula');
eq(antigo.topAlbums.map((x) => [x.title, x.plays]), [['Fita', 2]], 'diário antigo: o álbum conta junto pelo artista principal');
eq(s.discovery && [s.discovery.name, s.discovery.plays, s.discovery.first === at(2026, 3, 10, 8)], ['Maré Alta', 5, true], 'descoberta: artista que nunca tinha tocado antes do ano');
eq(s.genre && [s.genre.name, +s.genre.share.toFixed(3)], ['MPB', 0.833], 'gênero mais ouvido');

const s25 = R.summarize(log, '2025', now);
eq([s25.plays, s25.streak, s25.peakDay, s25.repeat, s25.discovery, s25.genre], [1, null, null, null, null, null], 'ano com uma música: sem destaques');
const all = R.summarize(log, 'all', now);
eq(all.timeline.map((x) => [x.label, x.plays]), [['2025', 1], ['2026', 8]], '"Sempre": linha do tempo por ano');
eq(all.discovery, null, '"Sempre" não tem descoberta');
eq(R.summarize([], '2026', now).plays, 0, 'diário vazio');

/* ---------- períodos ---------- */
eq(R.periods(log).map((p) => p.id), ['2026', '2025', '30d', 'all'], 'chips: anos, 30 dias e "Sempre"');
eq(R.periods(log.slice(1)).map((p) => p.id), ['2026', '30d'], 'um ano só: sem "Sempre"');
eq(R.defaultPeriod(log, now), '2026', 'padrão: o ano corrente');
eq(R.defaultPeriod(log, at(2027, 1, 5)), '2026', 'em janeiro: o ano que acabou');
eq(R.defaultPeriod(log, at(2026, 1, 5)), '2025', 'em janeiro de 2026: 2025');
eq(R.defaultPeriod(log.slice(0, 1), at(2026, 6, 1)), '2025', 'sem músicas no ano corrente: o último ano com músicas');
eq(R.defaultPeriod([], now), '2026', 'diário vazio: o ano corrente');
const b = R.bounds('2026', now);
eq([b.kind, b.from === at(2026, 1, 1, 0), b.to === at(2027, 1, 1, 0)], ['year', true, true], 'limites do ano');

/* ---------- últimos 30 dias atravessando o fim do horário de verão (Nova York, 1/11/2026) ---------- */
process.env.TZ = 'America/New_York';
const ny = (m, d, h, min = 0) => new Date(2026, m - 1, d, h, min).getTime();
const d30 = R.summarize([E('t1', ny(10, 16, 23, 59), 100), E('t1', ny(10, 17, 0, 30), 100), E('t2', ny(11, 1, 12), 100), E('t4', ny(11, 15, 23, 30), 100)], '30d', ny(11, 15, 15));
eq(d30.timeline.length, 30, '30 barras');
eq([d30.plays, d30.timeline[0].label, d30.timeline[0].plays, d30.timeline[15].label, d30.timeline[15].plays, d30.timeline[29].label, d30.timeline[29].plays],
  [3, '17/10', 1, '1/11', 1, '15/11', 1], 'dias certos mesmo com a mudança de horário (e 16/10 fica de fora)');
process.env.TZ = 'America/Sao_Paulo';

/* ---------- diário: gravar, ler, juntar backup, esquecer, apagar ---------- */
L.history = [{ id: 't1', at: at(2026, 5, 1, 10), src: null }];
const e1 = R.start('t4', 31, at(2026, 5, 2, 10));
R.progress(60);
R.progress(90);
R.progress(80); // o tempo nunca volta
R.end();
eq([e1.s, e1.ti, e1.ar, e1.al], [90, 'Chuva', ['Trio Garoa'], 'Café'], 'registro guarda título, artistas e álbum');
let got = await R.load();
eq(got.map((e) => [e.id, e.s]), [['t1', 200], ['t4', 90]], 'primeira leitura: histórico da 1.0 vira registro (tempo = duração)');
R._reset();
L.history.unshift({ id: 't2', at: at(2026, 5, 3, 10), src: null });
got = await R.load();
eq(got.map((e) => e.id), ['t1', 't4'], 'ao recarregar, lê o banco e não semeia de novo');
const e2 = R.start('t2', 40, at(2026, 5, 3, 10));
eq(got.length, 3, 'registro novo entra no diário em memória');
R._reset();
eq((await R.load()).map((e) => e.id), ['t1', 't4', 't2'], 'registro novo foi gravado no banco');

const map = new Map([['velho-t2', 't2']]);
const added = await R.importData(
  [
    { ...e2 }, // repetido: fica de fora
    { id: 'velho-t2', at: at(2026, 4, 1, 9), s: 170, ti: 'Farol', ar: ['Maré Alta', 'Ana Lume'], al: 'Faróis' },
    { id: 't5', at: at(2026, 4, 2, 9) }, // backup da 1.0: só id e momento
    { id: 'nao-existe', at: at(2026, 4, 3, 9) }, // sem título e fora da biblioteca: não dá para mostrar
    { id: 't1', at: 'ontem' },
    null,
  ],
  map
);
eq(added, 2, 'backup: entram só os registros novos e válidos');
eq(R.log.map((e) => [e.id, e.s]), [['t2', 170], ['t5', 120], ['t1', 200], ['t4', 90], ['t2', 40]], 'backup: id traduzido, duração como tempo e ordem por data');

T({ id: 'demo-1', src: 'demo', title: 'Exemplo', artists: ['Banda de Exemplo'], album: 'Exemplos', path: 'demo/1.wav', duration: 60 });
L.rebuild();
R.start('demo-1', 30, at(2026, 5, 4, 10));
R.end();
await L.removeDemo();
eq(R.log.some((e) => e.id === 'demo-1'), false, 'exemplos saem do diário junto com a biblioteca');
R._reset();
eq((await R.load()).some((e) => e.id === 'demo-1'), false, 'e saem do banco também');

const backup = JSON.parse(await L.exportBackup());
eq([backup.version, backup.listens.length, backup.listens[0].id], [2, 5, 't2'], 'o backup leva o diário');

// Um erro ao abrir o diário não é um diário vazio. A próxima tentativa deve reler o banco.
R._reset();
const read = store.range;
store.range = () => Promise.reject(new Error('falha de leitura'));
eq(await L.exportBackup().then(() => 'exportou', () => 'falhou'), 'falhou', 'não exportar um histórico incompleto');
store.range = read;
eq(JSON.parse(await L.exportBackup()).listens.length, 5, 'exportar de novo relê as cinco audições');

L.tracks.get('t1').plays = 4;
L.tracks.get('t1').lastPlayed = at(2026, 5, 1, 10);
await L.clearListening();
eq([R.log.length, L.history.length, L.tracks.get('t1').plays, L.tracks.get('t1').lastPlayed], [0, 0, 0, 0], 'apagar o histórico zera diário, recentes e contagens');
R._reset();
eq((await R.load()).length, 0, 'e o banco fica sem registros');
eq(L.tracks.size, 5, 'as músicas continuam na biblioteca');

/* ---------- corridas: leitura do diário com coisas acontecendo ---------- */
// Uma música conta enquanto o diário é lido pela primeira vez (com o histórico da 1.0 para semear).
await store.setKv('retroSeeded', false);
R._reset();
const tA = at(2026, 6, 1, 10);
L.history = [{ id: 't3', at: tA, src: null }]; // L.countPlay põe no histórico o mesmo momento
const reading = R.load(); // parou no primeiro await
const vivo = R.start('t3', 31, tA);
R.progress(45);
R.flush();
got = await reading;
eq(got.map((e) => [e.id, e.s]), [['t3', 45]], 'audição durante a primeira leitura: entra uma vez, com o tempo de verdade');
eq(got[0] === vivo, true, 'e em memória fica o objeto vivo, que continua crescendo');
R.end();
R._reset();
eq((await R.load()).map((e) => [e.id, e.s]), [['t3', 45]], 'o banco também fica com o tempo de verdade (não com a duração)');

// Tirar músicas do diário enquanto ele é lido (a leitura começa no meio do caminho).
R.start('t5', 60, at(2026, 6, 2, 10));
R.end();
R._reset();
const forgetting = R.forget(['t5']);
R.load();
await forgetting;
eq(R.log.map((e) => e.id), ['t3'], 'esquecer durante uma leitura: a música não volta para o diário');
R._reset();
eq((await R.load()).map((e) => e.id), ['t3'], 'nem para o banco');

// A página recarregou no meio de uma música que já tinha contado: a mesma audição continua.
const tC = at(2026, 6, 3, 10);
R.start('t1', 40, tC);
R.progress(70);
R.end();
R._reset();
eq(R.live(), null, 'depois de recarregar, nada em andamento');
const back = R.resume('t1', tC, 70);
eq([back && back.s, R.live() === back], [70, true], 'retomar devolve o registro, que passa a crescer');
R.progress(150);
R.end();
got = await R.load();
eq(got.filter((e) => e.id === 't1').map((e) => [e.at === tC, e.s]), [[true, 150]], 'retomar: um registro só, com o tempo somado');
eq(R.resume('t1', tC + 1, 10), null, 'retomar o que não está no diário (foi apagado) não cria registro');

// Backup numa instalação nova: o diário vem do backup, com o tempo exato, e não do histórico recente.
await L.clearListening();
await store.setKv('retroSeeded', false);
R._reset();
const tD = at(2026, 6, 4, 10);
// Backup do tempo em que o app se chamava Vitrola: continua valendo.
await L.importBackup(JSON.stringify({ app: 'vitrola', version: 2, tracks: [], playlists: [], history: [{ id: 't2', at: tD, src: null }], listens: [{ id: 't2', at: tD, s: 33, ti: 'Farol', ar: ['Maré Alta'], al: 'Faróis' }] }));
eq((await R.load()).map((e) => [e.id, e.s]), [['t2', 33]], 'restaurar numa instalação nova: tempo exato do backup');
eq(L.history.map((h) => h.id), ['t2'], 'e as tocadas recentemente voltam também');

// Backup da primeira publicação da 1.3, quando o app se chamou Onda: também vale. De outro app, não.
let recusa = null;
await L.importBackup(JSON.stringify({ app: 'onda', version: 2, tracks: [], playlists: [], history: [], listens: [] })).catch((e) => (recusa = e.message));
eq(recusa, null, 'backup com o nome Onda aceito');
await L.importBackup(JSON.stringify({ app: 'outro', version: 2, tracks: [] })).catch((e) => (recusa = e.message));
eq(recusa, 'Este arquivo não é um backup da Trilha.', 'arquivo de outro app recusado');
eq(R.topName('2026'), 'Trilha sonora de 2026', 'nome da seleção das mais ouvidas');

// Backup do computador num celular com os mesmos arquivos escolhidos sem pasta: acha pelo nome e tamanho.
T({ id: 'c1', title: 'Vento', artists: ['Solo'], path: '07 Vento.mp3', size: 700 });
T({ id: 'c2', title: 'Areia', artists: ['Solo'], path: 'A/01.mp3', size: 800 });
T({ id: 'c3', title: 'Areia de novo', artists: ['Solo'], path: 'B/01.mp3', size: 800 });
L.rebuild();
const tE = at(2026, 6, 5, 10);
const doPc = [
  { id: 'p1', path: 'Música/Solo/Praia/07 Vento.mp3', size: 700, plays: 9, lastPlayed: tE, liked: tE },
  { id: 'p2', path: 'Música/Solo/Praia/01.mp3', size: 800, plays: 5 },
  { id: 'p3', path: 'Música/Solo/Praia/08 Vento.mp3', size: 700, plays: 3 },
];
const lido = await L.importBackup(JSON.stringify({ app: 'trilha', version: 2, tracks: doPc, playlists: [{ id: 'pp', name: 'Praia', ids: ['p1'] }], history: [], listens: [{ id: 'p1', at: tE, s: 61, ti: 'Vento', ar: ['Solo'], al: 'Praia' }] }));
eq([lido.matched, L.tracks.get('c1').plays, L.tracks.get('c1').liked === tE, L.playlists.get('pp').ids], [1, 9, true, ['c1']], 'backup em outro aparelho: o mesmo arquivo, mesmo fora da pasta, recebe contagem, curtida e playlist');
eq((await R.load()).filter((e) => e.at === tE).map((e) => [e.id, e.s]), [['c1', 61]], 'e o diário dele também');
eq([L.tracks.get('c2').plays, L.tracks.get('c3').plays], [0, 0], 'duas músicas daqui com o mesmo nome de arquivo e tamanho: na dúvida, nenhuma recebe');

const a = { id: 'c1', at: tE, ti: 'Vento' };
await R.upsert([{ ...a, s: 107 }, { ...a, s: 83 }]);
R._reset();
eq((await R.load()).filter(e => e.at === tE).map(e => e.s), [107], 'dois tempos no mesmo lote preservam o maior também no banco');

/* O histórico apagado no outro aparelho, com o banco daqui falhando na hora (2.8.8). */
{
  await L.clearListening();
  R._reset();
  await R.load();
  const [t1, t2] = [at(2026, 7, 1, 9), at(2026, 7, 2, 9)];
  await R.upsert([{ id: 'c1', at: t1, s: 50, ti: 'Vento' }, { id: 'c1', at: t2, s: 60, ti: 'Vento' }]);
  const avisos = [];
  globalThis.V.on('listens-cleared', (t) => avisos.push(t));
  const real = store.delRange;
  store.delRange = () => Promise.reject(new Error('interrompida'));
  const left = await R.dropUpTo(t1 + 1);
  eq([left.map((e) => e.at), avisos], [[t2], [t1 + 1]], 'apagar até um momento: na hora, só o que é de antes, e o player fica sabendo');
  R._reset();
  eq((await R.load()).map((e) => e.at), [t2], 'com o banco recusando, na abertura seguinte o que foi apagado não volta');
  store.delRange = real;
  R._reset();
  await R.load();
  eq([(await store.range('kv', 'play:', 'play:\uffff')).length, await store.kv('retro:apagar', 0)], [1, 0], 'e sai do banco quando ele deixa');
  // Um backup restaurado depois, com escutas daquele tempo: elas ficam.
  store.delRange = () => Promise.reject(new Error('interrompida'));
  await R.dropUpTo(t1 + 1);
  store.delRange = real;
  await R.upsert([{ id: 'c1', at: t1, s: 50, ti: 'Vento' }]);
  R._reset();
  eq((await R.load()).map((e) => e.at), [t1, t2], 'o que um backup traz de volta depois continua');
}

console.log(`${fails ? '✗' : '✓'} ${checks - fails}/${checks} verificações da retrospectiva`);
process.exit(fails ? 1 : 0);
