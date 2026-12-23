// Uma biblioteca com tudo o que costuma quebrar uma tela: nomes enormes, vazios, em árabe e hebraico, com HTML e
// emojis, álbuns de mesmo nome, arquivos soltos. Entra pela importação de verdade, como arquivos (WAV de 1 a 3 s),
// e as músicas de exemplo saem, menos um álbum.
//
//   await page.evaluate(strange)   a função roda dentro da página; usada por estresse.mjs e situacoes.mjs
export async function strange() {
  const wav = (s) => {
    const n = Math.round(s * 8000);
    const b = new DataView(new ArrayBuffer(44 + n * 2));
    const w = (at, t) => [...t].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
    w(0, 'RIFF'), b.setUint32(4, 36 + n * 2, true), w(8, 'WAVEfmt '), b.setUint32(16, 16, true), b.setUint16(20, 1, true), b.setUint16(22, 1, true);
    b.setUint32(24, 8000, true), b.setUint32(28, 16000, true), b.setUint16(32, 2, true), b.setUint16(34, 16, true), w(36, 'data'), b.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) b.setInt16(44 + i * 2, Math.sin(i / 6) * 3000, true);
    return b.buffer;
  };
  const long = 'Umapalavrasemespaçonenhum'.repeat(12);
  const titles = ['Normal', ' ', '<b>negrito</b> & "aspas" \'simples\'', long, 'Uma frase bem comprida que não acaba '.repeat(7).trim(), 'أغنية طويلة', 'שיר', '🎵👩‍👩‍👧‍👦🎶', 'Z̸a̷l̶g̵o̸', '夜の海', '\u200b', '100%25 %E0', '1999', '- - -', '...', '(ao vivo) [remaster 2009]', 'a_b_c', '$& $1 \\n'];
  const folders = ['Artista/Álbum (2003)', 'Artista/Greatest Hits', 'Outro Artista/Greatest Hits', 'A, B & C/Greatest Hits', `${long.slice(0, 200)}/${long.slice(0, 200)}`, 'Tyler, the Creator/IGOR/CD1', 'Tyler, the Creator/IGOR/CD2', '<i>x</i>/"><u>y', 'فنان/ألبوم', 'Vários Artistas/Coletânea', '🎤/🎧 (0000)', ''];
  const list = [];
  for (let i = 0; i < 66; i++) {
    const name = `${i % 3 ? String((i % 20) + 1).padStart(2, '0') + ' - ' : ''}${titles[i % titles.length]}${i % 7 === 0 ? ' feat. Convidada, Outra & Mais Uma' : ''}.wav`;
    const f = new File([wav(1 + (i % 5) / 2)], name, { type: 'audio/wav' });
    list.push({ path: (folders[i % folders.length] ? folders[i % folders.length] + '/' : '') + name, file: f });
  }
  await V.ui.importFlow(list);
  V.lib.removeTracks([...V.lib.tracks.values()].filter((t) => t.src === 'demo' && t.album !== 'Janela Aberta').map((t) => t.id));
  const ids = [...V.lib.tracks.keys()];
  V.lib.createPlaylist(long, ids.slice(0, 30));
  V.lib.createPlaylist('<img src=x onerror=alert(1)>', ids.slice(5, 9));
  V.lib.createPlaylist('أغاني', [ids[3], ids[3], ids[4]]);
  for (let i = 0; i < 40; i++) V.lib.countPlay(ids[(i * i) % ids.length]);
  for (let i = 0; i < ids.length; i += 4) V.lib.toggleLike(ids[i], true);
}
