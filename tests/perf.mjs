// Medição de desempenho com uma biblioteca sintética grande (sem navegador).
// Uso: node tests/perf.mjs [número de músicas, padrão 20000]
// Mostra quanto tempo levam as contas que rodam a cada mudança na biblioteca, na busca,
// nas ordenações e na Retrospectiva. Serve para comparar antes e depois de mexer nessas partes.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const N = Math.max(100, parseInt(process.argv[2], 10) || 20000);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
for (const f of ['js/util.js', 'js/store.js', 'js/library.js', 'js/repetidas.js', 'js/retro.js']) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
const { lib: L, retro: R, store, u } = globalThis.V;
const clearSongs = () => [L.tracks, L.spare, L.twin, L.was, L.homes].forEach((m) => m.clear()); // com as cópias e os ids de antes (repetidas.js)
await store.init(); // em memória

/* ---------- biblioteca sintética (sempre a mesma: gerador com semente) ---------- */
const rnd = u.rng(42);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const W = ['Amor', 'Canção', 'Céu', 'Mar', 'Noite', 'Saudade', 'Coração', 'Estrela', 'Água', 'Lua', 'Sol', 'Vento', 'Rio', 'Cidade', 'Tempo', 'Fogo', 'Sertão', 'Avião', 'Manhã', 'Coração', 'São Paulo', 'Brasil', 'Inverno', 'Verão', 'Caminho'];
const G = ['MPB', 'Samba', 'Bossa Nova', 'Rock', 'Jazz', 'Forró', 'Eletrônica', 'Pop', 'Clássica', 'Hip-Hop', 'Rock; Indie', 'Reggae'];
const words = (n) => Array.from({ length: n }, () => pick(W)).join(' ');
const nArtists = Math.max(10, Math.round(N / 40));
const artists = Array.from({ length: nArtists }, (_, i) => `${words(2)} ${i}`);
const tracks = [];
let n = 0;
while (n < N) {
  const ar = pick(artists);
  const album = `${words(2)} ${n}`;
  const year = 1960 + Math.floor(rnd() * 66);
  const genre = pick(G);
  const size = 8 + Math.floor(rnd() * 6);
  for (let k = 1; k <= size && n < N; k++, n++) {
    // Parcerias como chegam dos arquivos: "A feat. B", "A; B" (baixadores) e "A, B" (regra 4).
    const r = rnd();
    const raw = r < 0.08 ? `${ar} feat. ${pick(artists)}` : r < 0.14 ? `${ar}; ${pick(artists)}` : r < 0.2 ? `${ar}, ${pick(artists)}` : ar;
    const title = `${words(1 + Math.floor(rnd() * 3))} ${k}`;
    tracks.push({
      id: 't' + n, src: 'blob', path: `Música/${ar}/${album}/${String(k).padStart(2, '0')} ${title}.flac`, name: `${k} ${title}.flac`,
      size: 2e7 + n, mtime: 1, added: 1e12 + n * 1000, title, artists: L.creditsOf([raw], title), albumArtist: ar, album, year, track: k, trackTotal: size,
      disc: 1, discTotal: 1, genre, compilation: false, duration: 120 + Math.floor(rnd() * 300), codec: 'FLAC', sampleRate: 44100, bits: 16,
      channels: 2, bitrate: 900000, lossless: true, cover: 'c' + (n % 2000), lyr: 0, plays: Math.floor(rnd() * 20), lastPlayed: 0, liked: rnd() < 0.05 ? 1 : 0,
    });
  }
}

/* ---------- medição ---------- */
const rows = [];
function time(label, fn, runs = 5) {
  const ms = [];
  let out;
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    out = fn();
    ms.push(performance.now() - t0);
  }
  ms.sort((a, b) => a - b);
  rows.push([label, ms[Math.floor(ms.length / 2)]]);
  return out;
}

// Os índices são refeitos a cada mudança na biblioteca (e a cada 2 s durante uma importação).
const quarter = Math.round(N / 4);
clearSongs();
for (const t of tracks.slice(0, quarter)) L.tracks.set(t.id, t);
time(`refazer os índices de ${u.num(quarter)} músicas (L.rebuild)`, () => L.rebuild());
for (const t of tracks) L.tracks.set(t.id, t);
time(`refazer os índices de ${u.num(N)} músicas (L.rebuild)`, () => L.rebuild());
const ids = [...L.tracks.keys()];
time('ordenar todas por artista (tela Músicas)', () => L.sorted(ids, 'artist'));
time('ordenar todas por título', () => L.sorted(ids, 'title'));
time('números da biblioteca (L.stats)', () => L.stats());
const broad = time('buscar "a" (quase tudo bate)', () => L.search('a'));
const mid = time('buscar "amor"', () => L.search('amor'));
time('buscar "sao paulo 1"', () => L.search('sao paulo 1'));
time('mix do dia', () => L.dailyMix());

// Retrospectiva: um diário de 2 anos com N/2 audições.
const now = new Date(2026, 11, 19, 15).getTime();
const log = [];
for (let i = 0; i < N / 2; i++) {
  const t = tracks[Math.floor(rnd() * tracks.length)];
  log.push({ id: t.id, at: now - Math.floor(rnd() * 730 * 864e5), s: 30 + Math.floor(rnd() * 200), ti: t.title, ar: L.splitArtists(t), al: t.album });
}
log.sort((a, b) => a.at - b.at);
time(`retrospectiva do ano (${u.num(log.length)} audições no diário)`, () => R.summarize(log, '2026', now));
time('retrospectiva de sempre', () => R.summarize(log, 'all', now));
time('retrospectiva dos últimos 30 dias', () => R.summarize(log, '30d', now));

const w = Math.max(...rows.map((r) => r[0].length));
console.log(`Trilha · desempenho com ${u.num(N)} músicas (mediana de 5 execuções)\n`);
for (const [label, ms] of rows) console.log(`${label.padEnd(w)}  ${ms.toFixed(1).padStart(8)} ms`);
console.log(`\nresultados: "a" → ${u.num(broad.tracks.length)} músicas, "amor" → ${u.num(mid.tracks.length)}`);
