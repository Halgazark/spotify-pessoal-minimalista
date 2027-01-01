// Testes das funções puras da biblioteca (sem navegador).
// Uso: node tests/library.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
for (const f of ['js/util.js', 'js/store.js', 'js/tags.js', 'js/library.js', 'js/repetidas.js', 'js/retro.js']) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
const L = globalThis.V.lib;
const clearSongs = () => [L.tracks, L.spare, L.twin, L.was, L.homes].forEach((m) => m.clear()); // com as cópias e os ids de antes (repetidas.js)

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
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

/* fromPath */
const P = (p) => L.fromPath(p);
eq(pick(P('biblioteca/Artista Teste/Álbum Sem Tags (2003)/03 - Faixa Três.mp3'), ['title', 'track', 'album', 'year', 'artistDir']),
  { title: 'Faixa Três', track: 3, album: 'Álbum Sem Tags', year: 2003, artistDir: 'Artista Teste' }, 'fixture 6');
eq(pick(P('Música/Maré Alta/2021 - Faróis/CD2/1-04 Farol Norte.flac'), ['title', 'track', 'disc', 'album', 'year', 'artistDir']),
  { title: 'Farol Norte', track: 4, disc: 2, album: 'Faróis', year: 2021, artistDir: 'Maré Alta' }, 'pasta de disco + ano na frente');
eq(pick(P('Downloads/Ana Lume - Janela Aberta.mp3'), ['title', 'track', 'album', 'fileArtist']),
  { title: 'Janela Aberta', track: 0, album: '', fileArtist: 'Ana Lume' }, 'artista - título em pasta genérica');
eq(pick(P('Trio Maresia - Maré Mansa [2024]/02. Ondas.ogg'), ['title', 'track', 'album', 'year', 'artistDir']),
  { title: 'Ondas', track: 2, album: 'Maré Mansa', year: 2024, artistDir: 'Trio Maresia' }, 'pasta "Artista - Álbum [ano]"');
eq(pick(P('01_abertura.mp3'), ['title', 'track']), { title: 'abertura', track: 1 }, 'sublinhados');
eq(pick(P('Rock/Banda/Álbum/Banda - 07 - Nome.mp3'), ['title', 'track', 'fileArtist', 'album', 'artistDir']),
  { title: 'Nome', track: 7, fileArtist: 'Banda', album: 'Álbum', artistDir: 'Banda' }, 'artista - nº - título');
eq(pick(P('2001 Uma Odisseia.mp3'), ['title', 'track']), { title: '2001 Uma Odisseia', track: 0 }, 'número de 4 dígitos não é faixa');
// Pasta "X - Y": o lado do artista sai das tags do arquivo, do nome do arquivo ou da pasta de cima.
const PT = (p, tags = []) => {
  const pi = L.fromPath(p, tags);
  return { title: L.fileTitle(pi, tags), artist: tags[0] || pi.artistDir || pi.fileArtist, album: pi.album };
};
const jade = { title: 'Terra, Vento & Calmaria', artist: 'Yelva', album: 'Jade' };
eq(PT('Música/Jade - Yelva/Yelva - Terra, Vento & Calmaria.mp3'), jade, 'pasta "Álbum - Artista", artista no nome do arquivo');
eq(PT('Música/Jade - Yelva/Jade - Yelva/Yelva - Terra, Vento & Calmaria.mp3'), jade, 'pasta repetida (.zip extraído numa pasta de mesmo nome)');
eq(PT('Jade - Yelva/Jade - Yelva/Yelva - Terra, Vento & Calmaria.mp3'), jade, 'pasta repetida na raiz');
eq(PT('Minhas Coisas/Jade - Yelva/Yelva - Terra, Vento & Calmaria.mp3'), jade, 'o nome do arquivo vale mais que a pasta de cima');
eq(PT('Música/Jade - Yelva/01 - Yelva - Terra, Vento & Calmaria.mp3'), jade, '"01 - Artista - Título": o artista sai do título');
eq(PT('Música/Yelva/Yelva - Jade/01 Terra, Vento & Calmaria.mp3'), jade, 'pasta de cima com o nome do artista: "Artista/Artista - Álbum"');
eq(PT('Música/Yelva/Jade - Yelva/03. Terra, Vento & Calmaria.mp3'), jade, 'pasta de cima com o nome do artista: "Artista/Álbum - Artista"');
eq(PT('Música/Jade - Yelva/03 Terra, Vento & Calmaria.mp3', ['Yelva']), jade, 'artista das tags sem tag de álbum');
eq(PT('Música/Jade - Yelva/03 Terra, Vento & Calmaria.mp3'), { title: 'Terra, Vento & Calmaria', artist: 'Jade', album: 'Yelva' }, 'sem pista nenhuma: "Artista - Álbum"');
eq(PT('Música/Maré Alta/Maré Alta/01 Farol.mp3'), { title: 'Farol', artist: 'Maré Alta', album: 'Maré Alta' }, 'álbum com o nome do artista ("Artista/Artista") continua assim');
eq(PT('Pink Floyd/Live - 1994/Pink Floyd - Comfortably Numb.mp3'), { title: 'Comfortably Numb', artist: 'Pink Floyd', album: 'Live - 1994' }, 'pasta "X - Y" sem o artista: o nome inteiro é o álbum');
eq(PT('Música/Banda/Álbum/05 - Intro - Reprise.mp3'), { title: 'Intro - Reprise', artist: 'Banda', album: 'Álbum' }, '"01 - X - Y" com X diferente do artista: título inteiro');
eq(PT('Música/Banda/Álbum/05 - Banda - Reprise.mp3'), { title: 'Reprise', artist: 'Banda', album: 'Álbum' }, '"01 - Artista - Título" em "Artista/Álbum"');
// Música lida antes da 1.3.1 (regras antigas): L.load refaz o que veio do caminho, sem reler o arquivo.
const velha = (p, tags = {}) => {
  const o = L.fromPath(p, null, true);
  const a = tags.artists ? L.splitNames(tags.artists) : [];
  const title = tags.title || L.fileTitle(o, a) || 'Sem título';
  return { path: p, title, artists: L.creditsOf(a.length ? a : o.artistDir || o.fileArtist, title), album: tags.album || o.album, albumArtist: '', genre: tags.genre || '', year: o.year, track: tags.track || o.track, disc: o.disc };
};
const RP = (t) => [L.repath(t), pick(t, ['title', 'artists', 'album'])];
const yelva = { title: 'Terra, Vento & Calmaria', artists: ['Yelva'], album: 'Jade' };
eq(RP(velha('Música/Jade - Yelva/Jade - Yelva/Yelva - Terra, Vento & Calmaria.mp3')), [true, yelva], 'carga: a música da captura (artista e álbum "Jade - Yelva") se arruma');
eq(RP(velha('Música/Jade - Yelva/Yelva - Terra, Vento & Calmaria (feat. Ana).mp3')), [true, { title: 'Terra, Vento & Calmaria (feat. Ana)', artists: ['Yelva', 'Ana'], album: 'Jade' }], 'carga: participação no título continua');
eq(RP(velha('Música/Jade - Yelva/03 Terra.mp3', { artists: 'Yelva' })), [true, { title: 'Terra', artists: ['Yelva'], album: 'Jade' }], 'carga: artista das tags e álbum da pasta');
eq(RP(velha('Música/Jade - Yelva/03 Terra.mp3', { artists: 'Yelva', album: 'Jade (Deluxe)', title: 'Terra (Ao Vivo)' })), [false, { title: 'Terra (Ao Vivo)', artists: ['Yelva'], album: 'Jade (Deluxe)' }], 'carga: o que veio das tags fica');
eq(RP(velha('Música/Yelva - Jade/Yelva - Terra.mp3')), [false, { title: 'Terra', artists: ['Yelva'], album: 'Jade' }], 'carga: "Artista - Álbum" já certa não muda');
eq(RP(velha('Música/Banda/Álbum/03 Faixa.mp3', { artists: 'Banda' })), [false, { title: 'Faixa', artists: ['Banda'], album: 'Álbum' }], 'carga: caminho sem "X - Y" não muda');
eq(RP(velha('Música/Jade - Yelva/01 - Yelva - Terra.mp3')), [true, { title: 'Terra', artists: ['Yelva'], album: 'Jade' }], 'carga: sem tags, numa pasta só, o nome do arquivo decide');
eq(RP(velha('Música/Jade - Yelva/Yelva - Terra.mp3', { title: 'Terra' })), [false, { title: 'Terra', artists: ['Jade'], album: 'Yelva' }], 'carga: com outras tags, um artista igual ao das regras antigas pode ser tag: fica');
eq(RP(velha('Música/Jade - Yelva/Jade - Yelva/Yelva - Terra.mp3', { genre: 'Pop' })), [true, { title: 'Terra', artists: ['Yelva'], album: 'Jade' }], 'carga: "Jade - Yelva" inteiro não é tag de artista, mesmo com outras tags');
const t2 = velha('Música/Jade - Yelva/Jade - Yelva/Yelva - Terra.mp3');
L.repath(t2);
eq(L.repath(t2), false, 'carga: rodar de novo não muda nada');

/* parseLRC */
const lrc = L.parseLRC('[ar:X]\n[offset:+500]\n[00:01.00]um\n[00:03.50][00:10.00]dois\n[00:05,25]três');
eq(lrc && lrc.map((l) => [+l.t.toFixed(2), l.s]), [[0.5, 'um'], [3, 'dois'], [4.75, 'três'], [9.5, 'dois']], 'LRC com offset e marcas múltiplas');
eq(L.parseLRC('só texto\nsem marcas'), null, 'texto simples não é LRC');
const linhas = (x) => x && x.map((l) => [+l.t.toFixed(2), l.s]);
eq(linhas(L.parseLRC('[00:01.00]<00:01.00>Pa<00:01.40>la<00:01.80>vra <00:02.00>por palavra\n[00:04.00]dois\n[00:06.00]três')), [[1, 'Palavra por palavra'], [4, 'dois'], [6, 'três']], 'LRC com o tempo de cada palavra: sem as marcas no verso');
eq(linhas(L.parseLRC('[00:01]um\r[00:03]dois\r[00:05]três')), [[1, 'um'], [3, 'dois'], [5, 'três']], 'LRC com quebras de linha só por CR');
eq(linhas(L.parseLRC('[00:01:50]um\n[00:03:00]dois\n[00:05:25]três')), [[1.5, 'um'], [3, 'dois'], [5.25, 'três']], 'LRC com dois-pontos antes dos centésimos');
eq(linhas(L.parseLRC('[00:01.00]um\n[00:01.00]one\n[00:03.00]dois\n[00:03.00]two\n[00:05.00]três')), [[1, 'um\none'], [3, 'dois\ntwo'], [5, 'três']], 'LRC com a tradução no mesmo tempo: um verso só, em duas linhas');
eq(L.parseLRC('[00:00.00]um\n[00:00.00]dois\n[00:00.00]três\n[00:00.00]quatro'), null, 'LRC com todos os tempos iguais: não dá para acompanhar');
{
  // Uma letra que não dá para acompanhar aparece como texto, sem as marcas de tempo.
  const { get } = V.store;
  const texto = { a: '[00:00.00]um\n[00:00.00]dois', b: '[00:01.00]um\n[00:02.00]dois\n[00:03.00]três', c: 'um [verso] só' };
  V.store.get = (s, id) => Promise.resolve(texto[id] ? { id, text: texto[id] } : undefined);
  const letra = async (id) => { const r = await L.lyricsOf({ id, lyr: 1 }); return r && [r.synced ? r.synced.length : null, r.text]; };
  eq(await letra('a'), [null, 'um\ndois'], 'letra sem tempos úteis: só o texto');
  eq(await letra('b'), [3, texto.b], 'letra com tempos: três versos, e o texto como veio');
  eq(await letra('c'), [null, 'um [verso] só'], 'colchetes que não são tempo ficam');
  eq(await letra('nada'), null, 'sem letra guardada');
  V.store.get = get;
}

/* quality */
eq(L.quality({ codec: 'FLAC', lossless: true, bits: 24, sampleRate: 96000 }), 'FLAC · 24-bit/96 kHz', 'qualidade FLAC');
eq(L.quality({ codec: 'FLAC', lossless: true, bits: 16, sampleRate: 44100 }), 'FLAC · 16-bit/44,1 kHz', 'qualidade 44,1');
eq(L.quality({ codec: 'MP3', bitrate: 320000 }), 'MP3 · 320 kbps', 'qualidade MP3');

/* índices */
let n = 0;
const T = (o) => {
  const t = { id: 't' + ++n, src: 'blob', title: 'Faixa ' + n, artists: [], album: '', albumArtist: '', year: 0, track: n, disc: 0, genre: '', path: '', duration: 100, plays: 0, added: n, ...o };
  t.artists = L.creditsOf(t.artists, t.title); // como na importação e na carga
  L.tracks.set(t.id, t);
  return t;
};
// Álbum com convidados em cada faixa, sem albumArtist: deve virar um álbum só, da Maré Alta.
T({ artists: ['Maré Alta'], album: 'Faróis', path: 'M/Maré Alta/Faróis/01.mp3', year: 2021, genre: 'MPB' });
T({ artists: ['Maré Alta feat. Ana Lume'], album: 'Faróis', path: 'M/Maré Alta/Faróis/02.mp3', year: 2021, genre: 'MPB' });
T({ artists: ['Maré Alta', 'Convidada'], album: 'Faróis', path: 'M/Maré Alta/Faróis/CD2/03.mp3', disc: 2, year: 2021, genre: 'MPB; Pop' });
// Coletânea marcada
T({ artists: ['Um'], album: 'Verão', compilation: true, path: 'M/Verão/01.mp3', year: 1995, genre: 'Pop' });
T({ artists: ['Dois'], album: 'Verão', compilation: true, path: 'M/Verão/02.mp3', year: 1995, genre: 'pop' });
// Mesmo nome de álbum, artistas diferentes, arquivos avulsos (sem pasta)
T({ artists: ['Banda A'], album: 'Ao Vivo', path: 'a.mp3' });
T({ artists: ['Banda B'], album: 'Ao Vivo', path: 'b.mp3' });
// Sem álbum
T({ artists: ['Solo'], path: 'x.mp3', title: 'Avulsa' });
L.rebuild();

const albums = [...L.albums.values()];
const byTitle = (t) => albums.filter((a) => a.title === t);
eq(byTitle('Faróis').length, 1, 'Faróis agrupado (convidados + CD2)');
eq(byTitle('Faróis')[0] && byTitle('Faróis')[0].artist, 'Maré Alta', 'artista do álbum por maioria');
eq(byTitle('Faróis')[0] && byTitle('Faróis')[0].discs, 2, 'dois discos');
eq(byTitle('Verão')[0] && byTitle('Verão')[0].artist, 'Vários artistas', 'coletânea');
eq(byTitle('Ao Vivo').length, 2, 'álbuns homônimos de artistas diferentes separados');
eq(byTitle('Faixas avulsas').length, 1, 'faixa sem álbum vira "Faixas avulsas"');
const ana = [...L.artists.values()].find((r) => r.name === 'Ana Lume');
eq(ana && ana.tracks.length, 1, 'artista convidado (feat.) indexado');
eq(ana && ana.appears.length, 1, 'convidado aparece em "Aparece em"');
const mare = [...L.artists.values()].find((r) => r.name === 'Maré Alta');
eq(mare && [mare.albums.length, mare.tracks.length], [1, 3], 'Maré Alta: 1 álbum, 3 faixas');
eq([...L.genres.values()].map((g) => [g.name, g.tracks.length]).sort(), [['MPB', 3], ['Pop', 3]].sort(), 'gêneros (separados por ;, sem diferenciar maiúsculas)');
eq([...L.decades.values()].map((d) => d.name).sort(), ['Anos 2020', 'Anos 90'].sort(), 'décadas');

/* busca */
const r = L.search('mare');
eq(r.top && r.top.type, 'artist', 'busca sem acento acha o artista primeiro');
eq(r.tracks.length, 3, 'busca: músicas da Maré Alta');
eq(L.search('faixa 7').tracks.length, 1, 'busca com dois termos');
eq(L.search('  '), null, 'busca vazia');
{
  const p = L.createPlaylist('Serão na Maré', []);
  eq([L.search('serao').playlists, L.search('serao').top.type], [[p.id], 'playlist'], 'busca acha a playlist pelo nome, sem acento');
  eq([L.search('mare').playlists, L.search('mare').top.type], [[p.id], 'artist'], 'o artista de nome mais parecido continua em primeiro');
  L.deletePlaylist(p.id);
}

/* ordenação */
eq(L.sorted(['t2', 't1', 't3'], 'artist'), ['t1', 't2', 't3'], 'ordenar por artista/álbum/disco/faixa');

/* agrupamento de álbuns em casos difíceis */
// "Artista do álbum" marcado só em parte das faixas da mesma pasta: continua um álbum só.
T({ artists: ['Trio Garoa'], albumArtist: 'Trio Garoa', album: 'Café Duplo', path: 'M/Trio Garoa/Café Duplo/01.m4a' });
T({ artists: ['Trio Garoa'], albumArtist: 'Trio Garoa', album: 'Café Duplo', path: 'M/Trio Garoa/Café Duplo/02.m4a' });
T({ artists: ['Trio Garoa'], album: 'Café Duplo', path: 'M/Trio Garoa/Café Duplo/03.m4a' });
// Pasta "plana" com dois álbuns homônimos, todos com artista do álbum: separa.
for (const b of ['Banda X', 'Banda Y']) for (let i = 1; i <= 2; i++) T({ artists: [b], albumArtist: b, album: 'Greatest Hits', path: `Downloads/${b} ${i}.mp3` });
// Pasta "plana" sem artista do álbum, 2 artistas com 3 faixas cada: separa.
for (const b of ['Grupo P', 'Grupo Q']) for (let i = 1; i <= 3; i++) T({ artists: [b], album: 'Ao Vivo em Casa', path: `Soltas/${b} ${i}.mp3` });
// Coletânea sem marcação numa pasta só (5 artistas, 1 faixa cada): um álbum, "Vários artistas".
for (const a of ['A1', 'A2', 'A3', 'A4', 'A5']) T({ artists: [a], album: 'Sucessos do Rádio', path: `M/Sucessos do Rádio/${a}.mp3` });
L.rebuild();
const albums2 = [...L.albums.values()];
const byTitle2 = (t) => albums2.filter((a) => a.title === t);
eq(byTitle2('Café Duplo').map((a) => [a.artist, a.tracks.length]), [['Trio Garoa', 3]], 'artista do álbum parcial não divide o álbum');
eq(byTitle2('Greatest Hits').map((a) => a.artist).sort(), ['Banda X', 'Banda Y'], 'homônimos na mesma pasta com artista do álbum: separados');
eq(byTitle2('Ao Vivo em Casa').map((a) => a.artist).sort(), ['Grupo P', 'Grupo Q'], 'homônimos na mesma pasta sem artista do álbum: separados');
eq(byTitle2('Sucessos do Rádio').map((a) => [a.artist, a.tracks.length]), [['Vários artistas', 5]], 'coletânea sem marcação: um álbum');
eq(byTitle2('Faróis').length, 1, 'Faróis continua um álbum só');

/* artistas: o mesmo critério do Spotify (cada artista é um nome à parte; o nome fica inteiro) */
// Regra 1: separadores de lista
eq(L.splitNames('YUGO LAMA; Birel; Hamiro'), ['YUGO LAMA', 'Birel', 'Hamiro'], 'separa por ";"');
eq(L.splitNames(['Tomás Franco;YELVA', 'Outro']), ['Tomás Franco', 'YELVA', 'Outro'], '";" sem espaço, numa lista');
eq(L.splitNames('Banda A / Banda B'), ['Banda A', 'Banda B'], 'separa " / "');
eq(L.splitNames('Lil Nas X/Billy Ray Cyrus'), ['Lil Nas X', 'Billy Ray Cyrus'], 'separa "/" (ID3v2.3)');
eq(L.splitNames('AC/DC'), ['AC/DC'], '"/" entre partes curtas faz parte do nome');
eq(L.splitNames('米津玄師；菅田将暉'), ['米津玄師', '菅田将暉'], 'ponto e vírgula japonês; nomes em japonês');
eq(L.splitNames('A\u0000B'), ['A', 'B'], 'separador nulo (valores múltiplos)');
eq(L.splitNames(['Maré Alta; mare alta', 'MARÉ ALTA']), ['Maré Alta'], 'repetido com outra grafia some');
eq(L.splitNames(['', null, ' ; ', undefined]), [], 'vazios');
eq(L.splitNames(undefined), [], 'sem lista');
// Regra 2: participação no campo de artista
eq(L.splitNames('Ana Lume feat. Maré Alta'), ['Ana Lume', 'Maré Alta'], '"feat." separa');
eq(L.splitNames('MC Um ft. MC Dois; MC Três'), ['MC Um', 'MC Dois', 'MC Três'], '"ft." e ";" juntos');
eq(L.splitNames('Banda (feat. Convidada)'), ['Banda', 'Convidada'], 'participação entre parênteses');
eq(L.splitNames('Dupla part. Cantor'), ['Dupla', 'Cantor'], '"part." separa');
// Nomes inteiros, como no Spotify
eq(L.splitNames('Earth, Wind & Fire'), ['Earth, Wind & Fire'], 'vírgula e "&" ficam no nome');
eq(L.splitNames('Jorge & Mateus'), ['Jorge & Mateus'], 'dupla com "&" fica inteira');
// Regra 3: participação no título
eq(L.creditsOf(['Banda'], 'Música (feat. Convidada)'), ['Banda', 'Convidada'], 'participação no título');
eq(L.creditsOf(['Banda'], 'Música [ft. Convidada; Outro]'), ['Banda', 'Convidada', 'Outro'], 'participação no título, com colchetes e lista');
eq(L.creditsOf(['Banda'], 'Música feat. Convidada'), ['Banda', 'Convidada'], 'participação no fim do título, sem parênteses');
eq(L.creditsOf(['Banda', 'Convidada'], 'Música (feat. Convidada)'), ['Banda', 'Convidada'], 'participação no título que já está no artista');
eq(L.creditsOf(['Banda'], 'Sinfonia (Part. 2)'), ['Banda'], '"(Part. 2)" não é artista');
eq(L.creditsOf(['Banda'], 'The Feat of Clay'), ['Banda'], '"Feat" no meio do título não é participação');

const S = T;
// Baixador que repete os artistas de cada faixa no artista do álbum: um álbum só, de YUGO LAMA.
S({ artists: 'YUGO LAMA; Birel; Hamiro', albumArtist: 'YUGO LAMA; Birel; Hamiro', album: 'Fita Nova', path: 'M/YUGO LAMA/Fita Nova/01.mp3' });
S({ artists: 'YUGO LAMA; Hamiro', albumArtist: 'YUGO LAMA; Hamiro', album: 'Fita Nova', path: 'M/YUGO LAMA/Fita Nova/02.mp3' });
S({ artists: 'YUGO LAMA', albumArtist: 'YUGO LAMA', album: 'Fita Nova', path: 'M/YUGO LAMA/Fita Nova/03.mp3' });
// Álbum de dois artistas ("A; B" em todas as faixas), em arquivos soltos: um álbum, dos dois.
S({ artists: 'Tomás Franco; YELVA', albumArtist: 'Tomás Franco; YELVA', album: 'Dueto', path: 'dueto1.mp3' });
S({ artists: 'Tomás Franco;YELVA', albumArtist: 'Tomás Franco;YELVA', album: 'Dueto', path: 'dueto2.mp3' });
S({ artists: 'Tomás Franco', album: 'Solo', path: 'M/Tomás Franco/Solo/01.mp3' });
L.rebuild();
const albums3 = [...L.albums.values()];
const al3 = (t) => albums3.filter((a) => a.title === t).map((a) => [a.artist, a.artists, a.tracks.length]);
const ar3 = (n) => [...L.artists.values()].find((r) => r.name === n);
eq(al3('Fita Nova'), [['YUGO LAMA', ['YUGO LAMA'], 3]], 'artista do álbum repetindo os da faixa: um álbum, do nome em comum');
eq(al3('Dueto'), [['Tomás Franco, YELVA', ['Tomás Franco', 'YELVA'], 2]], 'álbum de dois artistas');
eq([...L.artists.values()].filter((r) => /[;,]/.test(r.name)).map((r) => r.name), [], 'nenhum artista com ";" ou "," no nome');
eq(ar3('YUGO LAMA') && [ar3('YUGO LAMA').albums.length, ar3('YUGO LAMA').tracks.length], [1, 3], 'YUGO LAMA: 1 álbum, 3 músicas');
eq(ar3('Hamiro') && [ar3('Hamiro').albums.length, ar3('Hamiro').appears.length, ar3('Hamiro').tracks.length], [0, 1, 2], 'Hamiro aparece em Fita Nova');
eq(ar3('Tomás Franco') && [ar3('Tomás Franco').albums.length, ar3('Tomás Franco').tracks.length], [2, 3], 'Tomás Franco: Dueto e Solo, 3 músicas');
eq(ar3('YELVA') && [ar3('YELVA').albums.length, ar3('YELVA').tracks.length], [1, 2], 'YELVA: o Dueto conta como álbum dela');
// Uma faixa com artista do álbum errado (e outra sem) não muda o álbum: vale o mais frequente.
S({ artists: 'Coral', albumArtist: 'Coral', album: 'Vozes', path: 'M/Coral/Vozes/01.mp3' });
S({ artists: 'Coral', albumArtist: 'Coral', album: 'Vozes', path: 'M/Coral/Vozes/02.mp3' });
S({ artists: 'Coral', albumArtist: 'Outro Nome', album: 'Vozes', path: 'M/Coral/Vozes/03.mp3' });
S({ artists: 'Coral', album: 'Vozes', path: 'M/Coral/Vozes/04.mp3' });
// Todas marcadas, com primeiros nomes diferentes na mesma pasta: continuam dois álbuns.
S({ artists: 'Banda Um', albumArtist: 'Banda Um', album: 'Hits', path: 'Soltas2/um.mp3' });
S({ artists: 'Banda Dois', albumArtist: 'Banda Dois; Convidado', album: 'Hits', path: 'Soltas2/dois.mp3' });
L.rebuild();
const al4 = (t) => [...L.albums.values()].filter((a) => a.title === t).map((a) => [a.artist, a.tracks.length]).sort();
eq(al4('Vozes'), [['Coral', 4]], 'sem nome em comum, vale o artista do álbum mais frequente');
eq(al4('Hits'), [['Banda Dois, Convidado', 1], ['Banda Um', 1]], 'artistas do álbum diferentes na mesma pasta continuam separados');

// Regra 4: ",", "&", " e ", " x ", "+" só separam quando cada parte aparece sozinha na biblioteca.
S({ artists: 'Jorge & Mateus', album: 'Ao Vivo em Goiânia', path: 'M/Jorge & Mateus/Ao Vivo/01.mp3' });
S({ artists: 'Jorge', album: 'Outro', path: 'M/Jorge/Outro/01.mp3' }); // "Mateus" não existe sozinho
S({ artists: 'Banda Um, Banda Dois', title: 'Parceria', album: 'Hits', path: 'Soltas2/parceria.mp3' });
S({ artists: 'Tyler, The Creator', album: 'Flores', path: 'M/Tyler/Flores/01.mp3' });
S({ artists: 'Kali Uchis', album: 'Isolação', path: 'M/Kali/Isolação/01.mp3' });
S({ artists: 'Tyler, The Creator, Kali Uchis', title: 'Juntos', album: 'Flores', path: 'M/Tyler/Flores/02.mp3' });
S({ artists: 'Earth, Wind & Fire', album: 'Setembro', path: 'M/EWF/Setembro/01.mp3' });
S({ artists: 'Banda Um x Banda Dois + Kali Uchis', title: 'Trio', path: 'trio.mp3' });
S({ artists: 'Banda Um', albumArtist: 'Banda Um & Banda Dois', album: 'Encontro', path: 'M/Encontro/01.mp3' });
L.rebuild();
const credit = (title) => L.artistsOf([...L.tracks.values()].find((t) => t.title === title));
const names4 = () => [...L.artists.values()].map((r) => r.name);
eq(names4().includes('Jorge & Mateus') && !names4().includes('Mateus'), true, 'dupla com "&" fica inteira quando uma parte não existe sozinha');
eq(credit('Parceria'), ['Banda Um', 'Banda Dois'], '"A, B" vira A e B quando os dois existem sozinhos');
eq(credit('Juntos'), ['Tyler, The Creator', 'Kali Uchis'], 'nome com vírgula dentro de uma lista');
eq(names4().includes('Earth, Wind & Fire'), true, 'nome com vírgula e "&" fica inteiro');
eq(credit('Trio'), ['Banda Um', 'Banda Dois', 'Kali Uchis'], '" x " e "+" separam quando cada parte existe');
eq(L.artistName([...L.tracks.values()].find((t) => t.title === 'Parceria')), 'Banda Um, Banda Dois', 'exibição "A, B", como no Spotify');
eq([...L.albums.values()].filter((a) => a.title === 'Encontro').map((a) => [a.artist, a.artists]), [['Banda Um, Banda Dois', ['Banda Um', 'Banda Dois']]], 'artista do álbum "A & B" vira os dois quando existem');
eq(L.search('kali').artists.length, 1, 'busca acha o artista separado');
// Participações de três nomes no título, com "(feat. Birel & Hamiro)" em outra música: os três
// separados, sem "Birel & Hamiro" como artista nem repetido nos créditos.
S({ artists: 'YUGO LAMA; Birel; Hamiro', title: 'Fio Solto (feat. Birel & Hamiro)', album: 'Fita Dois', path: 'M/YUGO LAMA/Fita Dois/01.mp3' });
S({ artists: 'YUGO LAMA; Masoro; Birel; Hamiro', title: 'Boa Hora (feat. Masoro, Birel & Hamiro)', album: 'Fita Dois', path: 'M/YUGO LAMA/Fita Dois/02.mp3' });
S({ artists: 'YUGO LAMA/D$ Lumi/Birel/Hamiro', title: 'Prefiro Dormir (feat. D$ Lumi, Birel & Hamiro)', album: 'Fita Dois', path: 'M/YUGO LAMA/Fita Dois/03.mp3' });
L.rebuild();
eq(credit('Boa Hora (feat. Masoro, Birel & Hamiro)'), ['YUGO LAMA', 'Masoro', 'Birel', 'Hamiro'], 'participação de três nomes, dois deles juntos no título de outra música');
eq(credit('Prefiro Dormir (feat. D$ Lumi, Birel & Hamiro)'), ['YUGO LAMA', 'D$ Lumi', 'Birel', 'Hamiro'], 'idem, com "/" entre os artistas');
eq(credit('Fio Solto (feat. Birel & Hamiro)'), ['YUGO LAMA', 'Birel', 'Hamiro'], 'participação de dois nomes no título');
eq(names4().filter((n) => /birel|hamiro/i.test(n)).sort(), ['Birel', 'Hamiro'], 'nenhum artista "Birel & Hamiro" nem "Masoro, Birel & Hamiro"');
eq([names4().includes('Jorge & Mateus'), credit('Juntos')], [true, ['Tyler, The Creator', 'Kali Uchis']], 'nomes inteiros continuam inteiros');

/* coletânea marcada só pelo artista do álbum ("Various Artists", "VA"...), sem a tag de coletânea */
clearSongs();
S({ artists: 'Cantora Um', albumArtist: 'Various Artists', album: 'Verão', path: 'M/Verão/01.mp3' });
S({ artists: 'Cantor Dois', albumArtist: 'VA', album: 'Verão', path: 'M/Verão/02.mp3' });
S({ artists: 'Banda Três', albumArtist: 'Vários Artistas', album: 'Verão', path: 'M/Verão/03.mp3' });
S({ artists: 'Cantora Um', albumArtist: 'Various', album: 'Avulsa', path: 'avulsa.mp3' });
S({ artists: 'Cantor Dois', albumArtist: 'Vanessa', album: 'Nome Parecido', path: 'M/Nome/01.mp3' });
L.rebuild();
const verao = [...L.albums.values()].filter((a) => a.title === 'Verão');
eq(verao.map((a) => [a.artist, a.artists, a.tracks.length]), [['Vários artistas', [], 3]], 'coletânea por "Various Artists"/"VA"/"Vários Artistas" é um álbum só, de vários artistas');
eq([...L.albums.values()].find((a) => a.title === 'Avulsa').artist, 'Vários artistas', '"Various" também conta');
eq(names4().filter((n) => /^v(a|ari|ári)/i.test(n)).sort(), ['Vanessa'], 'nenhum artista chamado "Various Artists", "VA" ou "Vários Artistas"');
eq([...L.albums.values()].find((a) => a.title === 'Nome Parecido').artists, ['Vanessa'], 'nome que só começa parecido continua artista');

/* montar playlists: mover várias de uma vez, trocar a lista inteira e as sugestões */
clearSongs();
for (let a = 0; a < 6; a++)
  for (let i = 0; i < 8; i++)
    S({ id: `a${a}m${i}`, title: `Música ${a}-${i}`, artists: `Artista ${a}`, album: `Disco ${a}`, genre: a < 3 ? 'Samba' : 'Rock', year: a < 3 ? 1985 : 2015, track: i + 1, path: `P/Artista ${a}/Disco ${a}/${i}.mp3` });
L.rebuild();
let avisos = 0;
globalThis.V.on('playlists', () => avisos++);
const pl = L.createPlaylist('Teste', ['a0m0', 'a0m1', 'a0m2', 'a0m3', 'a0m4']);
avisos = 0;
L.movePlaylistItems(pl.id, ['a0m3', 'a0m1'], 0);
eq([pl.ids, avisos], [['a0m1', 'a0m3', 'a0m0', 'a0m2', 'a0m4'], 1], 'mover duas para o começo: entram juntas, na ordem em que estavam, com um aviso só');
L.movePlaylistItems(pl.id, ['a0m1', 'a0m3'], 5);
eq(pl.ids, ['a0m0', 'a0m2', 'a0m4', 'a0m1', 'a0m3'], 'mover duas para o fim');
avisos = 0;
L.movePlaylistItems(pl.id, ['a0m2', 'a0m4'], 2);
L.movePlaylistItems(pl.id, ['não existe'], 0);
eq([pl.ids, avisos], [['a0m0', 'a0m2', 'a0m4', 'a0m1', 'a0m3'], 0], 'soltar onde já estavam (ou o que não está na playlist) não muda nem grava');
L.movePlaylistItems(pl.id, ['a0m0', 'a0m4'], 4);
eq(pl.ids, ['a0m2', 'a0m1', 'a0m0', 'a0m4', 'a0m3'], 'a posição vale para a lista de antes de mover');
L.setPlaylistIds(pl.id, ['a0m1', 'a0m0', 'a0m1']);
eq(pl.ids, ['a0m1', 'a0m0'], 'trocar a lista inteira, sem repetir música');
const sug = (ids, o) => L.suggest(ids, { seed: 7, limit: 12, ...o });
const artistaDe = (id) => id.slice(0, 2);
const base = ['a0m0', 'a0m1', 'a0m2'];
const s1 = sug(base);
eq([s1.length, new Set(s1).size, s1.some((id) => base.includes(id))], [12, 12, false], 'sugestões: a quantidade pedida, sem repetir e sem as que já estão');
eq(s1, sug(base), 'a mesma semente dá as mesmas sugestões');
eq(s1.every((id) => ['a0', 'a1', 'a2'].includes(artistaDe(id))), true, 'primeiro as que têm a ver (mesmo artista, gênero ou década)');
eq(s1.filter((id) => artistaDe(id) === 'a0').length < s1.length, true, 'sem uma fileira de um artista só');
eq(sug(base, { skip: s1 }).some((id) => s1.includes(id)), false, 'as dispensadas não voltam');
eq(sug(base, { limit: 100 }).length, 45, 'quando faltam músicas parecidas, as outras completam');
eq([sug([], { name: 'Rock de sábado' }), sug([], { name: 'Anos 80' })].map((l) => new Set(l.map((id) => L.tracks.get(id).genre)).size === 1 && L.tracks.get(l[0]).genre), ['Rock', 'Samba'], 'vazia, o nome dá a pista: gênero e década');
eq(sug([], { name: 'Artista 4' }).slice(0, 8).every((id) => artistaDe(id) === 'a4'), true, 'e o nome de um artista');
eq(sug([], { name: '' }).length, 12, 'vazia e sem nome: vêm as que a pessoa mais ouve, sem erro');
const juntas = L.createPlaylist('Outra', ['a0m0', 'a5m7']);
eq(sug(base).includes('a5m7'), true, 'o que anda junto em outra playlist entra, mesmo de outro gênero');
eq(sug(['a0m0'], { pid: juntas.id }).includes('a5m7'), false, 'a própria playlist não conta como pista');
L.tracks.get('a1m0').src = 'session'; // arquivo que não está mais aqui
eq(sug(base, { limit: 100 }).includes('a1m0'), false, 'música que não toca agora não é sugerida');
for (const p of [...L.playlists.keys()]) L.deletePlaylist(p);

/* limpeza de capas: só a que saiu, nunca as que esperam a música delas (a capa chega antes, de outro aparelho) */
clearSongs();
L.covers.clear();
for (const id of ['cusada', 'cdela', 'cespera', 'csegura', 'cescolha']) L.covers.set(id, { id });
S({ id: 'um', title: 'Um', artists: 'A', album: 'X', path: 'X/1.mp3', cover: 'cusada' });
S({ id: 'dois', title: 'Dois', artists: 'A', album: 'Y', path: 'Y/1.mp3', cover: 'cdela' });
S({ id: 'tres', title: 'Três', artists: 'A', album: 'Z', path: 'Z/1.mp3', cover: 'csegura' });
L.rebuild();
const segura = new Set(['csegura']);
L.held.add(segura);
await L.removeTracks(['dois', 'tres']);
eq([...L.covers.keys()], ['cusada', 'cespera', 'csegura', 'cescolha'], 'remover músicas só leva as capas delas; a que espera a música (cespera) e a segurada por sync.js (csegura) ficam');
await L.setArt('r', 'a', { cover: 'cescolha', by: 'manual', src: 'arquivo', at: 1000 });
await L.setArt('r', 'a', { off: 1, at: 2000 });
eq([...L.covers.keys()], ['cusada', 'cespera', 'csegura'], 'trocar uma foto só leva a imagem que saiu');
L.held.delete(segura);
await L.setArt('r', 'a', null);
/* ao abrir: as que sobraram sem música saem (sync.js chama quando não há nada para receber), mas nunca se
   alguma leitura do banco falhou, porque aí uma capa em uso pareceria sobra */
{
  const { all, range } = V.store;
  const banco = { tracks: [{ id: 'um', title: 'Um', artists: ['A'], album: 'X', path: 'X/1.mp3', cover: 'cusada', src: 'blob' }], covers: ['cusada', 'cfoto', 'csobra'].map((id) => ({ id })) };
  const arte = [{ k: 'arte:r:a', v: { cover: 'cfoto', by: 'manual', src: 'arquivo', at: 1000 } }];
  let quebra = '';
  V.store.all = (s) => (s === quebra ? Promise.reject(new Error('banco')) : Promise.resolve(structuredClone(banco[s] || [])));
  V.store.range = (s) => (quebra === 'kv' ? Promise.reject(new Error('banco')) : Promise.resolve(s === 'kv' ? structuredClone(arte) : []));
  const abre = async (q) => {
    quebra = q;
    for (const m of [L.covers, L.art.r, L.art.a]) m.clear();
    clearSongs();
    const result = await L.load().then(() => 'abriu', (e) => e.code);
    await L.sweepCovers();
    return [result, [...L.covers.keys()]];
  };
  eq(await abre(''), ['abriu', ['cusada', 'cfoto']], 'ao abrir, só a capa que sobrou sem música sai');
  const antes = (await all('covers')).map((c) => c.id);
  for (const s of ['tracks', 'covers', 'playlists', 'roots', 'kv']) {
    eq(await abre(s), ['biblioteca', []], 'falha em ' + s + ': não começa com dados incompletos');
    eq((await all('covers')).map((c) => c.id), antes, 'falha em ' + s + ': a limpeza não apaga uma capa do banco');
  }
  Object.assign(V.store, { all, range });
  for (const m of [L.covers, L.art.r, L.art.a]) m.clear();
  clearSongs();
}

/* pastas vinculadas: duas de mesmo nome, uma pasta de dentro que não abre e a capa do álbum de vários discos */
{
  const wav = (n) => {
    const v = new DataView(new ArrayBuffer(44 + n));
    const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'), v.setUint32(4, 36 + n, true), w(8, 'WAVE'), w(12, 'fmt ');
    v.setUint32(16, 16, true), v.setUint16(20, 1, true), v.setUint16(22, 1, true), v.setUint32(24, 8000, true);
    v.setUint32(28, 8000, true), v.setUint16(32, 1, true), v.setUint16(34, 8, true), w(36, 'data'), v.setUint32(40, n, true);
    return new Uint8Array(v.buffer);
  };
  const arquivo = (name, bytes) => ({ kind: 'file', name, getFile: async () => new File([bytes], name, { lastModified: 1000 }) });
  const pasta = (name, kids) => {
    const h = { kind: 'directory', name, kids, fechada: false, isSameEntry: async (o) => o === h };
    h.entries = async function* () {
      if (h.fechada) throw new DOMException('Access denied', 'NotAllowedError');
      yield* kids.map((k) => [k.name, k]);
    };
    return h;
  };
  const vincula = async (h) => {
    globalThis.showDirectoryPicker = async () => h;
    const root = await L.pickRoot();
    return { root, job: await L.scanRoot(root) };
  };
  clearSongs();
  const a = await vincula(pasta('Música', [pasta('Faróis', [arquivo('01 - Norte.wav', wav(8000))])]));
  const [norte] = [...L.tracks.values()];
  L.toggleLike(norte.id);
  const b = await vincula(pasta('Música', [pasta('Faróis', [arquivo('01 - Norte.wav', wav(90000)), arquivo('02 - Sul.wav', wav(9500))])]));
  const de = (r) => [...L.tracks.values()].filter((t) => t.rootId === r.id).map((t) => [t.path, t.liked > 0]).sort();
  eq([a.root.name, b.root.name], ['Música', 'Música (2)'], 'a segunda pasta de mesmo nome ganha um número');
  eq([de(a.root), de(b.root)], [[['Música/Faróis/01 - Norte.wav', true]], [['Música (2)/Faróis/01 - Norte.wav', false], ['Música (2)/Faróis/02 - Sul.wav', false]]], 'e as músicas de uma não tomam o lugar das da outra');
  for (const x of [a, b]) await L.unlinkRoot(x.root.id);

  const dentro = pasta('Protegida', [arquivo('01 - Oeste.wav', wav(8100))]);
  const c = await vincula(pasta('Acervo', [dentro, pasta('Aberta', [arquivo('01 - Leste.wav', wav(8200)), arquivo('02 - Cais.wav', wav(8300))])]));
  eq([c.job.added, c.job.unread], [3, 0], 'todas as pastas de dentro abrem');
  dentro.fechada = true;
  c.root.handle.kids[1].kids.pop();
  const again = await L.scanRoot(c.root).catch((e) => ({ erro: e.message }));
  eq([again.erro, again.unread, again.removed, de(c.root).map(([p]) => p)], [undefined, 1, 1, ['Acervo/Aberta/01 - Leste.wav', 'Acervo/Protegida/01 - Oeste.wav']], 'uma pasta que não abre não para a leitura, e as músicas dela não contam como sumidas');
  c.root.handle.fechada = true;
  eq(await L.scanRoot(c.root).then(() => 'leu', (e) => e.name), 'NotAllowedError', 'a pasta inteira não abrir continua sendo um erro');
  await L.unlinkRoot(c.root.id);

  const pen = pasta('Cartão', [arquivo('01 - Farol.wav', wav(8200)), arquivo('02 - Pontal.wav', wav(8300))]);
  const { root: cartao } = await vincula(pen);
  const primeira = [...L.tracks.values()].find((x) => x.name === '01 - Farol.wav');
  L.toggleLike(primeira.id);
  pen.kids.splice(0, 2, arquivo('03 - Temporal.wav', wav(11200)));
  const perguntas = [];
  const res = await L.scanRoot(cartao, async ({ gone, total }) => (perguntas.push([gone, total]), false));
  eq([perguntas, res.kept, de(cartao).length, !!L.find(primeira.id)?.liked], [[[2, 2]], 2, 3, true], 'duas ausentes e uma nova: perguntar pelas duas de antes, mesmo com a pasta cheia de novidades');
  // Entre a pergunta e o clique em Tirar, uma leitura nova encontrou o cartão inteiro.
  const devolve = [arquivo('01 - Farol.wav', wav(8200)), arquivo('02 - Pontal.wav', wav(8300)), ...pen.kids];
  pen.kids.length = 0;
  await L.scanRoot(cartao, async () => {
    pen.kids.push(...devolve);
    await L.scanRoot(cartao);
    return true;
  });
  eq([de(cartao).length, !!L.find(primeira.id)?.liked], [3, true], 'uma confirmação antiga não apaga músicas que outra leitura já encontrou');
  await L.unlinkRoot(cartao.id);

  const gravar = V.store.put;
  let recusa = 'roots';
  V.store.put = (s, x) => s === recusa ? Promise.reject(new DOMException('sem espaço', 'QuotaExceededError')) : gravar(s, x);
  const f = pasta('Viagem', [arquivo('Praia.wav', wav(8400))]);
  const inicio = L.roots.size;
  globalThis.showDirectoryPicker = async () => f;
  eq([await L.pickRoot().then(() => 'vinculou', (e) => e.code), L.roots.size], ['pasta', inicio], 'se a pasta não couber no banco, não prometer vínculo');
  recusa = 'media';
  const vinculo = await vincula(f);
  eq([vinculo.job.failed, vinculo.job.added, de(vinculo.root).length], [1, 0, 0], 'um vínculo que não foi guardado não vira uma faixa sem áudio');
  V.store.put = gravar;
  for (const id of [...L.roots.keys()]) await L.unlinkRoot(id);


  const teste = arquivo('Nuvem.wav', wav(8100));
  const { root: casa } = await vincula(pasta('Casa', [teste]));
  const [musica] = L.tracks.values();
  L.toggleLike(musica.id, true);
  L.toggleLike(musica.id, false);
  const quando = musica.likedAt;
  casa.handle.kids[0] = arquivo('Nuvem.wav', wav(8400));
  await L.scanRoot(casa);
  eq(L.find(musica.id).likedAt, quando, 'ao reler o áudio modificado, não perder a data em que a curtida saiu');
  const avulso = await casa.handle.kids[0].getFile();
  await L.importEntries([{ path: 'Casa/Nuvem.wav', file: avulso }], { mode: 'session' });
  eq(await L.getFile(L.find(musica.id), false).then((f) => f === avulso, (e) => e.code), true, 'o arquivo escolhido abre agora mesmo sem a permissão da pasta');
  L.session.clear();
  const gravada = await V.store.get('tracks', musica.id);
  eq([gravada.src, gravada.rootId], ['handle', casa.id], 'abrir de novo só nesta sessão não desfaz um vínculo permanente');
  await L.unlinkRoot(casa.id);
  clearSongs();

  const imagem = Uint8Array.from({ length: 200 }, (_, i) => i);
  const capa = 'c' + globalThis.V.u.hashBytes(imagem);
  L.covers.set(capa, { id: capa }); // já guardada: sem navegador não há como diminuir a imagem
  const d = await vincula(pasta('Discos', [pasta('Maré Alta - Ao Vivo', [arquivo('cover.jpg', imagem), pasta('CD1', [arquivo('01 - Um.wav', wav(8400))]), pasta('CD 2', [arquivo('01 - Dois.wav', wav(8500))]), pasta('Extras', [arquivo('01 - Três.wav', wav(8600))])])]));
  eq([...L.tracks.values()].map((t) => [t.title, t.cover]).sort(), [['Dois', capa], ['Três', null], ['Um', capa]].sort(), 'a imagem da pasta do álbum vale para as pastas dos discos dele, e só para elas');
  await L.unlinkRoot(d.root.id);
  L.covers.clear();

  // O navegador que não guarda o áudio, sem ser por falta de espaço: as abas privadas do Safari não guardam arquivos (WebKit, bug 156347).
  clearSongs();
  L.session.clear();
  const [put, putMany] = [V.store.put, V.store.putMany];
  const nega = (loja, nome) => {
    const erro = () => Promise.reject(new DOMException('Error preparing Blob/File data to be stored in object store', nome));
    V.store.put = (s, x) => (s === loja ? erro() : put(s, x));
    V.store.putMany = (s, x) => (s === loja ? erro() : putMany(s, x));
  };
  const aceita = () => ([V.store.put, V.store.putMany] = [put, putMany]);
  const soltas = await Promise.all([['Cais.wav', 8700], ['Duna.wav', 8800], ['Foz.wav', 8900]].map(async ([n, x]) => ({ path: 'Soltas/' + n, file: await arquivo(n, wav(x)).getFile() })));
  const adiciona = async (list = soltas, mode = 'copy') => {
    const j = await L.importEntries(list, { mode });
    return [j.added, j.updated, j.failed, j.quota, j.unsaved, [...L.tracks.values()].map((t) => t.src).join()];
  };
  nega('media', 'UnknownError');
  eq(await adiciona(), [3, 0, 0, false, 3, 'session,session,session'], 'áudio recusado: entram só nesta sessão, e a conta diz quantas');
  eq(await adiciona(), [0, 3, 0, false, 3, 'session,session,session'], 'adicionadas de novo, e recusadas de novo: a conta continua dizendo');
  aceita();
  eq(await adiciona(), [0, 3, 0, false, 0, 'blob,blob,blob'], 'quando o navegador aceita, ficam guardadas');
  nega('media', 'UnknownError');
  eq(await adiciona(), [0, 3, 0, false, 0, 'blob,blob,blob'], 'as que já estavam guardadas não contam');
  clearSongs();
  eq(await adiciona(soltas, 'session'), [3, 0, 0, false, 0, 'session,session,session'], 'quem escolheu “só nesta sessão” não recebe o aviso');
  clearSongs();
  nega('media', 'QuotaExceededError');
  eq(await adiciona(), [3, 0, 0, true, 0, 'session,session,session'], 'a falta de espaço continua com o aviso dela');
  clearSongs();
  nega('tracks', 'UnknownError');
  eq(await adiciona(), [3, 0, 0, false, 3, 'blob,blob,blob'], 'o áudio ficou, e os dados da música não: na próxima abertura ela não estaria na lista');
  aceita();
  clearSongs();
  await vincula(pasta('Soltas', soltas.map((x) => ({ kind: 'file', name: x.file.name, getFile: async () => x.file }))));
  nega('media', 'UnknownError');
  eq(await adiciona(), [0, 3, 0, false, 0, 'handle,handle,handle'], 'as de uma pasta vinculada continuam vinculadas, e não contam');
  aceita();
  for (const id of [...L.roots.keys()]) await L.unlinkRoot(id);

  // Uma importação por vez (2.8.5): a segunda pasta espera, em vez de interromper a primeira.
  {
    clearSongs();
    const portao = () => {
      let abrir;
      const p = new Promise((ok) => (abrir = ok));
      return { p, abrir };
    };
    const presa = (name, bytes, g) => ({ kind: 'file', name, getFile: async () => (await g.p, new File([bytes], name, { lastModified: 1000 })) });
    const cheia = (nome, n, g, base) => pasta(nome, Array.from({ length: n }, (_, i) => presa(`${i + 1} - ${nome}.wav`, wav(base + i * 50), g)));
    const adiciona = async (h) => {
      globalThis.showDirectoryPicker = async () => h;
      const root = await L.pickRoot();
      return { root, job: L.scanRoot(root) };
    };
    const conta = () => [...L.tracks.values()].reduce((o, t) => ((o[t.album] = (o[t.album] || 0) + 1), o), {});
    const respira = () => new Promise((ok) => setTimeout(ok, 15));
    const [g1, g2] = [portao(), portao()];
    const um = await adiciona(cheia('Norte', 6, g1, 9000));
    await respira();
    const dois = await adiciona(cheia('Sul', 4, g2, 12000));
    await respira();
    eq([L.importing?.total, L.queued, L.tracks.size], [6, 1, 0], 'a segunda espera a vez');
    g1.abrir();
    const a = await um.job;
    await respira();
    eq([a.added, a.cancel, L.importing?.total, L.queued], [6, false, 4, 0], 'a primeira entra inteira, e a segunda começa');
    g2.abrir();
    const b = await dois.job;
    eq([b.added, b.cancel, L.importing, L.queued, Object.values(conta())], [4, false, null, 0, [6, 4]], 'e as duas ficam na biblioteca');

    // "Parar" vale para a que está na tela. A que esperava começa.
    const [g3, g4] = [portao(), portao()];
    const tres = await adiciona(cheia('Leste', 9, g3, 15000));
    await respira();
    const quatro = await adiciona(cheia('Oeste', 2, g4, 18000));
    await respira();
    L.importing.cancel = true;
    g3.abrir(), g4.abrir();
    eq([(await tres.job).cancel, (await quatro.job).added], [true, 2], 'parar a primeira não para a segunda');

    // Desvincular uma pasta que espera não mexe na que entra, e não fica esperando por ela.
    const g5 = portao();
    const cinco = await adiciona(cheia('Cais', 5, g5, 21000));
    await respira();
    const seis = await adiciona(cheia('Foz', 2, g5, 24000));
    await respira();
    await L.unlinkRoot(seis.root.id);
    eq([L.importing?.total, L.queued, (await seis.job).cancel], [5, 0, true], 'a que saiu nem começa');
    // Lida de novo, a mesma pasta não espera por ela mesma: vale a leitura nova.
    const denovo = L.scanRoot(cinco.root);
    g5.abrir();
    eq([(await cinco.job).cancel, (await denovo).cancel, conta().Cais ?? [...L.tracks.values()].filter((t) => t.rootId === cinco.root.id).length], [true, false, 5], 'a mesma pasta, lida de novo no meio');

    // As músicas abertas pelo sistema passam na frente, e a pasta continua depois delas.
    const g6 = portao();
    const sete = await adiciona(cheia('Duna', 7, g6, 27000));
    await respira();
    const ja = L.importEntries([{ path: 'Agora.wav', file: new File([wav(30000)], 'Agora.wav', { lastModified: 5 }) }], { now: true });
    eq((await ja).added, 1, 'a aberta agora não espera a pasta');
    eq([L.importing?.total, sete.root.id === L.importing?.rootId], [7, true], 'que continua na tela');
    g6.abrir();
    eq([(await sete.job).added, (await sete.job).cancel], [7, false], 'e entra inteira');

    // Limpar a biblioteca leva também a que esperava.
    const g8 = portao();
    const oito = await adiciona(cheia('Mirante', 4, g8, 33000));
    await respira();
    const nove = await adiciona(cheia('Ladeira', 4, g8, 36000));
    await respira();
    L.cancelImports();
    g8.abrir();
    eq([(await oito.job).cancel, (await nove.job).cancel, L.importing, L.queued], [true, true, null, 0], 'todas param');
    for (const id of [...L.roots.keys()]) await L.unlinkRoot(id);
    clearSongs();
  }

  // Duas pastas de mesmo nome (2.8.8): o navegador só conta à página o nome da pasta escolhida, e "CD1/01.wav" de um álbum chega
  // igual ao de outro. Uma música não toma o lugar, a curtida nem o áudio da outra.
  {
    clearSongs();
    L.session.clear();
    // Som de verdade (um ruído que se repete igual para a mesma semente), com etiquetas antes ou depois dele.
    const som = (seed, secs, tags, { fim = false, extra = 0, mexe = 0 } = {}) => {
      const enc = new TextEncoder();
      const len = Math.round(secs * 8000) * 2;
      const parts = Object.entries(tags || {}).map(([k, v]) => { const b = enc.encode(v + '\0'); const o = new Uint8Array(8 + b.length + (b.length & 1)); o.set(enc.encode(k)); new DataView(o.buffer).setUint32(4, b.length, true); o.set(b, 8); return o; });
      if (extra) { const o = new Uint8Array(8 + extra); o.set(enc.encode('ICMT')); new DataView(o.buffer).setUint32(4, extra, true); o.fill(65, 8); parts.push(o); }
      const info = parts.reduce((n, x) => n + x.length, 4);
      const list = new Uint8Array(8 + info);
      const w = (to, o, x) => to.set(enc.encode(x), o);
      w(list, 0, 'LIST'); new DataView(list.buffer).setUint32(4, info, true); w(list, 8, 'INFO');
      let at = 12; for (const x of parts) { list.set(x, at); at += x.length; }
      const data = new Uint8Array(8 + len), d = new DataView(data.buffer);
      w(data, 0, 'data'); d.setUint32(4, len, true);
      let r = seed * 7919 + 1;
      for (let i = 0; i < len; i += 2) { r = (Math.imul(r, 1103515245) + 12345) >>> 0; d.setInt16(8 + i, ((r >>> 16) & 0x3fff) - 8192 + mexe, true); }
      const head = new Uint8Array(36), h = new DataView(head.buffer);
      w(head, 0, 'RIFF'); h.setUint32(4, 28 + list.length + data.length, true); w(head, 8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
      h.setUint32(24, 8000, true); h.setUint32(28, 16000, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true);
      return new Blob(fim ? [head, data, list] : [head, list, data]);
    };
    const et = (INAM, IART, IPRD) => ({ INAM, IART, IPRD });
    const põe = (path, blob, mtime = 1000, mode = 'copy') => L.importEntries([{ path, file: new File([blob], path.split('/').pop(), { lastModified: mtime }) }], { mode });
    const todas = () => [...L.tracks.values(), ...L.spare.values()];
    const de = (title) => todas().find((t) => t.title === title);
    const audio = async (t) => L.getFile(t, false).then((f) => f.size);
    const sol = som(1, 4, et('Sol', 'Ana', 'Dia')), lua = som(2, 9, et('Lua', 'Beto', 'Noite'));
    await põe('CD1/01.wav', sol);
    const s0 = de('Sol');
    L.toggleLike(s0.id);
    L.countPlay(s0.id);
    const lista = L.createPlaylist('Dia e noite', [s0.id]);
    const j = await põe('CD1/01.wav', lua);
    eq([j.added, j.updated, todas().length], [1, 0, 2], 'a segunda CD1 é outra música');
    eq([await audio(de('Sol')), await audio(de('Lua'))], [sol.size, lua.size], 'cada uma com o áudio dela');
    eq([de('Sol').liked > 0, de('Sol').plays, de('Lua').liked, de('Lua').plays], [true, 1, 0, 0], 'a curtida e a contagem ficam com a primeira');
    eq(L.playlists.get(lista.id).ids.map((id) => L.find(id).title), ['Sol'], 'e o lugar na playlist');
    await L.checkFiles();
    for (const [b, t] of [[sol, 'Sol'], [lua, 'Lua'], [sol, 'Sol']]) {
      const k = await põe('CD1/01.wav', b, 2000);
      eq([k.added, k.updated, todas().length, k.accepted.values().next().value], [0, 1, 2, de(t).id], `adicionar de novo a pasta de ${t} acha a música dela`);
    }
    eq([de('Sol').liked > 0, de('Lua').liked], [true, 0], 'e nada muda de dono');

    // A mesma música, com as etiquetas corrigidas ou numa cópia melhor: continua uma só, com o que era dela.
    for (const [o, f, title] of [['o nome corrigido', som(1, 4, et('Sol Maior', 'Ana Lume', 'Dia Claro')), 'Sol Maior'], ['uma capa grande no fim', som(1, 4, et('Sol de Verão', 'Ana', 'Dia'), { fim: true, extra: 300000 }), 'Sol de Verão'],
      ['o mesmo nome em outro arquivo', som(77, 4.5, et('Sol de Verão', 'Ana', 'Dia')), 'Sol de Verão'], ['outra gravação dela, bem mais longa', som(78, 30, et('Sol de Verão', 'Ana', 'Dia')), 'Sol de Verão']]) {
      const k = await põe('CD1/01.wav', f, 3000);
      eq([k.added, k.updated, todas().length, de(title)?.id === s0.id, de(title)?.liked > 0, await audio(de(title))], [0, 1, 2, true, true, f.size], o);
    }
    // Corrigir a segunda também: o arquivo é comparado com todas as do mesmo endereço, e não só com a primeira.
    const l0 = de('Lua').id;
    L.toggleLike(l0);
    const k = await põe('CD1/01.wav', som(2, 9, et('Lua Cheia', 'Beto Sá', 'Noite')), 4000);
    eq([k.added, k.updated, todas().length, de('Lua Cheia')?.id === l0, de('Lua Cheia')?.liked > 0, de('Sol de Verão')?.id === s0.id], [0, 1, 2, true, true, true], 'a segunda música do endereço, corrigida');
    await L.removeTracks(todas().map((t) => t.id));

    // Sem etiquetas, com o mesmo nome e a mesma duração: nada diz que são a mesma, e as duas ficam guardadas.
    await põe('CD1/01.wav', som(3, 5));
    await põe('CD1/01.wav', som(4, 5));
    eq([todas().length, new Set(todas().map((t) => t.signature)).size], [2, 2], 'sem etiquetas, os dois áudios ficam');
    await põe('CD1/02 - Intro.wav', som(5, 6));
    await põe('CD1/02 - Intro.wav', som(6, 20));
    eq(todas().filter((t) => t.title === 'Intro').length, 2, 'nem com um nome que pode ser de qualquer disco');
    // As pastas dizem de quem é: o arquivo de dentro delas foi trocado por outra gravação.
    await põe('Música/Ana/Dia (2001)/03 Cais.wav', som(7, 6));
    L.toggleLike(de('Cais').id);
    await põe('Música/Ana/Dia (2001)/03 Cais.wav', som(8, 20));
    eq([todas().filter((t) => t.title === 'Cais').length, de('Cais').liked > 0, Math.round(de('Cais').duration)], [1, true, 20], 'com o artista e o álbum nas pastas, é ela');
    await L.removeTracks(todas().map((t) => t.id));

    // As duas adicionadas uma logo depois da outra: a segunda não toma o lugar da importação da primeira.
    const [p1, p2] = [põe('CD1/01.wav', sol), põe('CD1/01.wav', lua)];
    eq([(await p1).cancel, (await p1).added, (await p2).added, todas().length], [false, 1, 1, 2], 'duas pastas de mesmo nome em seguida');
    await L.removeTracks(todas().map((t) => t.id));

    // Só nesta sessão.
    await põe('CD1/01.wav', sol, 1000, 'session');
    L.toggleLike(de('Sol').id);
    await põe('CD1/01.wav', lua, 1000, 'session');
    eq([todas().length, de('Sol')?.liked > 0, de('Lua')?.liked, await audio(de('Sol'))], [2, true, 0, sol.size], 'na sessão, também');
    await L.removeTracks(todas().map((t) => t.id));
    L.session.clear();

    // Numa pasta vinculada o endereço é um só no disco: um arquivo trocado por outra música sai, e a nova entra sem herdar nada.
    const no = (name, blob, mtime) => ({ kind: 'file', name, f: new File([blob], name, { lastModified: mtime }), getFile() { return Promise.resolve(this.f); } });
    const troca = (h, blob, mtime) => (h.f = new File([blob], h.name, { lastModified: mtime }));
    const [a, b] = [no('01.wav', sol, 10), no('02.wav', lua, 10)];
    const h = pasta('Mix', [a, b]);
    h.queryPermission = async () => 'granted';
    const { root } = await vincula(h);
    await L.checkFiles();
    L.toggleLike(de('Sol').id);
    troca(a, som(1, 4, et('Sol Nascente', 'Ana', 'Dia')), 20);
    await L.scanRoot(root);
    eq([todas().length, de('Sol Nascente')?.liked > 0], [2, true], 'vinculada: a etiqueta corrigida continua a mesma música');
    const sol2 = a.f;
    troca(a, lua, 30), troca(b, sol2, 30);
    await L.scanRoot(root);
    eq([todas().length, de('Sol Nascente')?.path, de('Sol Nascente')?.liked > 0, de('Lua')?.path, de('Lua')?.liked], [2, 'Mix/02.wav', true, 'Mix/01.wav', 0], 'vinculada: os nomes trocados, a curtida segue a música');
    troca(a, som(9, 20, et('Maré', 'Caio', 'Praia')), 40);
    L.toggleLike(de('Lua').id);
    const t = await L.scanRoot(root, async () => false);
    eq([t.added, t.removed, de('Maré')?.liked, !!de('Lua')], [1, 1, 0, false], 'vinculada: outra música no lugar não herda a curtida');
    await L.checkFiles();
    eq([todas().length, (await L.scanRoot(root)).added, todas().length], [2, 0, 2], 'e ler de novo não muda nada');
    await L.unlinkRoot(root.id);
    clearSongs();
  }

  // Uma remoção que o banco não faz na hora (2.8.8): termina na abertura seguinte, e a música não volta pela metade.
  {
    clearSongs();
    const real = V.store.delSongs;
    const add = () => L.importEntries([{ path: 'X/01 - Fica.wav', file: new File([wav(8000)], '01 - Fica.wav', { lastModified: 1 }) }, { path: 'X/02 - Sai.wav', file: new File([wav(9000)], '02 - Sai.wav', { lastModified: 1 }) }]);
    const reabre = async () => { clearSongs(); await L.load(); return [...L.tracks.values()].filter((t) => t.path.startsWith('X/')).map((t) => t.title).sort().join(); };
    await add();
    const sai = [...L.tracks.values()].find((t) => t.title === 'Sai').id;
    let vezes = 0;
    V.store.delSongs = () => (vezes++, Promise.reject(new Error('interrompida')));
    eq([await L.removeTracks([sai]), vezes, !!(await V.store.get('tracks', sai)), !!(await V.store.get('media', sai))], [true, 2, true, true], 'o banco recusou duas vezes: a ficha e o áudio ficam, juntos, e anotados');
    eq(await reabre(), 'Fica', 'na abertura, ela não volta, mesmo com o banco ainda recusando');
    V.store.delSongs = real;
    eq([await reabre(), await V.store.get('tracks', sai), await V.store.get('media', sai), await V.store.kv('apagar', null)], ['Fica', undefined, undefined, null], 'e sai de vez quando ele deixa');
    await add();
    V.store.delSongs = () => Promise.reject(new Error('interrompida'));
    await L.removeTracks([sai]);
    await add();
    V.store.delSongs = real;
    eq(await reabre(), 'Fica,Sai', 'adicionada de novo depois disso, ela fica');
    const put = V.store.put;
    V.store.delSongs = V.store.put = () => Promise.reject(new Error('interrompida'));
    eq(await L.removeTracks([sai]), false, 'sem conseguir nem anotar, a tela fica sabendo');
    [V.store.delSongs, V.store.put] = [real, put];
    await L.removeTracks([...L.tracks.keys()]);
    clearSongs();
  }

  // A conferência dos arquivos depois da importação (2.8.6): entram sem ser lidos inteiros, e nada se perde no caminho.
  {
    clearSongs();
    let lidos = 0;
    // Conta o que é lido de cada arquivo, também das partes.
    const contado = (f) => new Proxy(f, { get: (o, k) => {
      if (k === 'arrayBuffer') return () => ((lidos += o.size), o.arrayBuffer());
      if (k === 'slice') return (...x) => contado(o.slice(...x));
      const v = Reflect.get(o, k, o);
      return typeof v === 'function' ? v.bind(o) : v;
    } });
    const grande = (n) => { const b = new Uint8Array(3e6 + 44); b.set(wav(3e6 + n * 2).subarray(0, 44)); b.fill(n + 1, 44); return b; };
    const nova = (name, bytes, mtime = 1000) => { const h = { kind: 'file', name, abre: true, file: new File([bytes], name, { lastModified: mtime }), getFile: async () => { if (!h.abre) throw new DOMException('sumiu', 'NotFoundError'); return contado(h.file); } }; return h; };
    const discos = [0, 1, 2, 3].map((n) => nova(`0${n + 1} - Praia ${n + 1}.wav`, grande(n)));
    const h = pasta('Praia', discos);
    h.queryPermission = async () => 'granted';
    const { root, job } = await vincula(h);
    const all = () => [...L.tracks.values()].filter((t) => t.rootId === root.id).sort((a, b) => (a.path < b.path ? -1 : 1));
    eq([job.added, all().map((t) => [t.late, t.signature]), L.late], [4, Array(4).fill([1, undefined]), 4], 'as novas entram sem o resumo do arquivo');
    eq(lidos < 4e6, true, `sem ler os 12 MB: ${lidos}`);
    eq((await V.store.get('tracks', all()[0].id)).late, 1, 'e a marca fica no banco, para continuar se a Trilha fechar');
    const id = all()[1].id;
    L.toggleLike(id);
    await L.scanRoot(root);
    eq([all().map((t) => t.late), L.find(id).liked > 0], [Array(4).fill(1), true], 'ler a pasta de novo não perde a marca');
    discos[3].abre = false;
    await L.checkFiles();
    eq([all().map((t) => [t.late, (t.signature || '').length]), L.late, L.find(id).liked > 0], [[[undefined, 64], [undefined, 64], [undefined, 64], [1, 0]], 0, true], 'depois, cada uma ganha o resumo; a que não abre espera');
    eq(new Set(all().slice(0, 3).map((t) => t.signature)).size, 3, 'um resumo para cada arquivo');
    const g = await V.store.get('tracks', id);
    eq([g.signature === L.find(id).signature, 'late' in g, g.liked > 0], [true, false, true], 'e isso fica no banco, com a curtida');
    await L.checkFiles(); // uma volta sem nada a fazer não pode travar as seguintes
    lidos = 0;
    discos[3].abre = true;
    await L.scanRoot(root);
    eq(lidos, 0, 'ler de novo uma pasta que não mudou não lê arquivo nenhum');
    // Um arquivo trocado é conferido na hora: a música já existia.
    const antes = L.find(id).signature;
    discos[1].file = new File([grande(9)], discos[1].name, { lastModified: 2000 });
    await L.scanRoot(root);
    eq([L.find(id).late, L.find(id).signature !== antes, L.find(id).liked > 0], [undefined, true, true], 'o arquivo trocado, na hora, com a mesma curtida');
    await L.checkFiles();
    eq(all().every((t) => t.signature && !t.late), true, 'e a que não abria é conferida quando a pasta é lida de novo');
    await L.unlinkRoot(root.id);

    // Um backup restaurado antes da conferência, com os arquivos em outra pasta e com outros nomes.
    clearSongs();
    const era = [0, 1].map((n) => ({ path: `Antiga/${n}.wav`, file: new File([grande(n)], `${n}.wav`, { lastModified: 1 }) }));
    await L.importEntries(era, { mode: 'copy' });
    await L.checkFiles();
    eq(L.late, 0, 'conferidas as duas');
    const velha = [...L.tracks.values()].find((t) => t.name === '0.wav');
    velha.plays = 7;
    L.toggleLike(velha.id);
    const lista = L.createPlaylist('Guardada', [velha.id]);
    const backup = await L.exportBackup();
    await L.deletePlaylist(lista.id);
    await L.removeTracks([...L.tracks.keys()]);
    clearSongs();
    await L.importEntries([0, 1].map((n) => ({ path: `Nova/Faixa ${n + 5}.wav`, file: new File([grande(n)], `Faixa ${n + 5}.wav`, { lastModified: 9 }) })), { mode: 'copy' });
    const r = await L.importBackup(backup);
    const agora = [...L.tracks.values()].find((t) => t.name === 'Faixa 5.wav');
    eq([r.matched, agora.plays, agora.liked > 0, L.playlists.get(lista.id).ids], [2, 7, true, [agora.id]], 'o backup acha as músicas que mudaram de nome e ainda não tinham sido conferidas');
    await L.deletePlaylist(lista.id);
    clearSongs();
  }

  // Num Android, “Adicionar pasta” copia: o Chrome de lá também tem o seletor de pastas do computador (desde a versão 132).
  eq(L.canLink(), true, 'no computador, a pasta é vinculada');
  V.u.ANDROID = true;
  eq(L.canLink(), false, 'no Android, é copiada');
  V.u.ANDROID = false;
  delete globalThis.showDirectoryPicker;

  // O <input> de pasta entrega também o que está em pastas ocultas (a lixeira de um gerenciador de arquivos, por exemplo).
  const nomes = ['Música/a.mp3', 'Música/.lixeira/b.mp3', 'Música/.c.mp3', 'Música/Disco/._d.mp3', '.guardadas/e.mp3', 'f.mp3'];
  eq(L.classify(nomes.map((path) => ({ path }))).audio.map((e) => e.path), ['Música/a.mp3', '.guardadas/e.mp3', 'f.mp3'], 'arquivos e pastas ocultas ficam de fora, menos a pasta que a pessoa escolheu');
}

/* o Mix do dia e o Redescubra são os mesmos o dia inteiro, mesmo que a biblioteca mude no meio */
{
  clearSongs();
  for (let i = 0; i < 400; i++) S({ id: 'mix' + i, title: `Canção ${i}`, artists: `Artista ${i % 90}`, album: `Disco ${i % 130}`, path: `Mix/Artista ${i % 90}/Disco ${i % 130}/${i}.mp3` });
  L.rebuild();
  const [mix, discos] = [L.dailyMix(), L.rediscover()];
  eq([mix.length, new Set(mix).size, discos.length], [40, 40, 10], 'Mix do dia com 40 músicas e Redescubra com 10 álbuns');
  const todas = [...L.tracks.values()];
  L.tracks.clear();
  for (const t of todas.reverse()) L.tracks.set(t.id, t); // recarregar a página muda a ordem da lista
  L.rebuild();
  eq([L.dailyMix(), L.rediscover()], [mix, discos], 'os mesmos depois de recarregar');
  const fora = todas.filter((t) => !mix.includes(t.id)).slice(0, 30);
  for (const t of fora) L.tracks.delete(t.id);
  L.tracks.delete(mix[5]);
  L.rebuild();
  const depois = L.dailyMix();
  eq([depois.length, mix.filter((id) => !depois.includes(id))], [40, [mix[5]]], 'uma música que sai da biblioteca só tira ela mesma do Mix');
  const [hoje, dia] = [mix.join(), globalThis.V.u.daySeed];
  const RealDate = Date;
  globalThis.Date = class extends RealDate { constructor(...x) { super(...(x.length ? x : [RealDate.now() + 864e5])); } };
  const amanha = L.dailyMix();
  globalThis.Date = RealDate;
  eq([amanha.join() === hoje, amanha.filter((id) => mix.includes(id)).length < 20, typeof dia], [false, true, 'function'], 'e no outro dia são outras');
}

/* um backup estragado, ou de outra versão, não derruba a restauração nem o Início */
{
  clearSongs();
  S({ id: 'boa', title: 'Boa', artists: 'Trio Garoa', album: 'Orvalho', path: 'B/boa.mp3', size: 10 });
  L.rebuild();
  const erro = (x) => L.importBackup(x).then((r) => r.matched ?? 'leu', (e) => e.message);
  for (const x of ['', 'isto não é um backup', '{"app":"trilha","tracks":[', '[]', '{"app":"trilha"}']) eq(await erro(x), 'Este arquivo não é um backup da Trilha.', `arquivo que não é um backup: ${x.slice(0, 24)}`);
  eq(await erro(JSON.stringify({ app: 'trilha', tracks: [null, 5, 'x', { id: 'boa', path: 'B/boa.mp3', size: 10, liked: 7 }] })), 1, 'linhas estragadas são puladas, e o resto volta');
  const boa = L.find('boa');
  boa.plays = 3;
  const entrada = (extra) => JSON.stringify({ app: 'trilha', tracks: [{ id: 'boa', plays: 20 }], ...extra });
  eq([await erro(entrada({ playlists: {} })), boa.plays], ['Este arquivo não é um backup da Trilha.', 3], 'se a lista de playlists está quebrada, recusar antes de mudar contagens');
  boa.plays = 3;
  await L.importBackup(entrada({ tracks: [{ id: 'boa', plays: 'inválido', lastPlayed: 'ontem' }] }));
  eq([boa.plays, boa.lastPlayed], [3, 0], 'uma contagem ou data inválida do backup não estraga os números da biblioteca');
  boa.plays = 3;
  await L.importBackup(entrada({ tracks: [{ id: 'boa', plays: 6 }, { id: 'boa', plays: 6 }] }));
  eq(boa.plays, 6, 'duas linhas para o mesmo arquivo no backup não contam duas vezes');
  const putMany = V.store.putMany;
  V.store.putMany = (s, rows) => s === 'tracks' ? Promise.reject(new Error('sem espaço')) : putMany(s, rows);
  eq([await erro(entrada({})), boa.plays], ['Não consegui guardar o backup. Confira o espaço livre e tente de novo.', 6], 'um erro ao guardar as contagens não muda a memória');
  V.store.putMany = putMany;
  const put = V.store.put;
  V.store.put = (s, x) => s === 'playlists' ? Promise.reject(new Error('sem espaço')) : put(s, x);
  const falhou = await L.importBackup(entrada({ playlists: [{ id: 'p-falha', name: 'Chuva', ids: ['boa'] }] }));
  V.store.put = put;
  eq([falhou.partial, falhou.lists, L.playlists.has('p-falha')], [true, 0, false], 'uma playlist que não coube não conta como restaurada');

  L.history.length = 0;
  L.history.push({ id: 'boa', at: 1, src: { type: 'constructor', id: 'x' } }, { id: 'boa', at: 2, src: { type: 'toString', id: 'x' } }, { id: 'boa', at: 3, src: { type: 'album', id: L.albumOf.get('boa') } });
  eq(L.recentSources().map((s) => s.type), ['album'], 'Ouvidos recentemente pula um tipo que não existe');
  L.history.length = 0;
}

/* cor de destaque: contraste em qualquer cor de capa, no claro e no escuro */
{
  const u = globalThis.V.u;
  // o texto sobre o destaque, e o destaque sobre cada fundo do app (docs/DESIGN.md)
  const fundos = [
    [false, [255, 255, 255], [[255, 255, 255], [245, 245, 246], [240, 240, 242]]],
    [true, [26, 10, 11], [[11, 11, 12], [17, 17, 19], [24, 24, 27], [30, 30, 34]]],
  ];
  let [texto, fundo, sem] = [99, 99, 0];
  for (let h = 0; h < 360; h += 2) for (const s of [0.16, 0.5, 1]) for (const l of [0.2, 0.5, 0.8])
    for (const [dark, on, bgs] of fundos) {
      const c = u.accentFrom(u.hslToRgb(h, s, l), dark);
      if (!c) { sem++; continue; }
      texto = Math.min(texto, u.contrast(c, on));
      for (const b of bgs) fundo = Math.min(fundo, u.contrast(c, b));
    }
  eq([texto >= 5, fundo >= 4.5, sem], [true, true, 0], `destaque: texto sobre ele ${texto.toFixed(2)}, ele sobre os fundos ${fundo.toFixed(2)}`);
  const css = fs.readFileSync(path.join(root, 'css/app.css'), 'utf8');
  const [, claro, escuro] = css.match(/--coral: light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)/);
  const cor = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  for (const [x, [, on, bgs]] of [[claro, fundos[0]], [escuro, fundos[1]]]) eq([u.contrast(cor(x), on) >= 5, bgs.every((b) => u.contrast(cor(x), b) >= 4.5)], [true, true], `o coral ${x} também`);
}

/* biblioteca enorme sem tags: um "Faixas avulsas" com mais de 120 mil músicas não pode estourar a pilha */
clearSongs();
for (let i = 0; i < 130000; i++) L.tracks.set('h' + i, { id: 'h' + i, src: 'blob', title: 'x', artists: [], album: '', path: `Música/${i}.mp3`, added: i + 1, lastPlayed: 0, duration: 1 });
let huge;
try {
  L.rebuild();
  huge = [...L.albums.values()].map((a) => [a.title, a.tracks.length, a.added]);
} catch (e) {
  huge = String(e);
}
eq(huge, [['Faixas avulsas', 130000, 130000]], 'Faixas avulsas com 130 mil músicas');

console.log(`${fails ? '✗' : '✓'} ${checks - fails}/${checks} verificações da biblioteca`);
process.exit(fails ? 1 : 0);
