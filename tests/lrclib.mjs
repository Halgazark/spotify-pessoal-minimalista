// LRCLIB de mentira, para os testes da busca de letras (js/letras.js): nenhum teste fala com o serviço de
// verdade. As letras são inventadas. Responde como o servidor dele (https://github.com/tranxuanthang/lrclib):
//   /api/get     o primeiro registro com o mesmo título e artista (sem acento, maiúscula nem pontuação) e duração
//                com até 2 s de diferença; sem nenhum, 404 com o nome do erro;
//   /api/search  até 20 registros: o título como frase e o artista com todas as palavras, em qualquer ordem; ou
//                q, com cada palavra no título, no artista ou no álbum.
//
//   const fake = lrclib([{ trackName: 'Sol', artistName: 'Lua', albumName: 'Céu', duration: 180, lines: 6 }]);
//   fake(url) → { status, body, headers }; fake.calls guarda os pedidos ('get|Sol|Lua|180', 'search|Sol|Lua').
//   fake.mode = 'ok', 'limite' (503 com Retry-After), 'fora' (erro 500), 'rede' (não responde) ou uma função.
//   await fake.on(ctx) atende os pedidos de uma página do Playwright.
//
// Num registro: lines (quantos versos com tempo, um a cada 5 s), text (letra sem tempos), synced (o texto LRC
// inteiro) ou instrumental: true.

const plain = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f'’]/g, '')
    .toLowerCase()
    .replace(/[`~!@#$%^&*()_|+\-=?;:",.<>{}[\]\\/\s]+/g, ' ')
    .trim();
export const verse = (title, i) => `Verso ${i + 1} de ${title}`;
export const lrc = (title, n, step = 5) =>
  Array.from({ length: n }, (_, i) => `[${String(Math.floor((i * step) / 60)).padStart(2, '0')}:${String((i * step) % 60).padStart(2, '0')}.00] ${verse(title, i)}`).join('\n');

export function lrclib(records) {
  const db = records.map((r, i) => {
    const syncedLyrics = r.synced || (r.lines ? lrc(r.trackName, r.lines) : null);
    const plainLyrics = r.text || (syncedLyrics ? syncedLyrics.replace(/^\[[^\]]*\] ?/gm, '') : null);
    return { id: r.id || 1000 + i, name: r.trackName, trackName: r.trackName, artistName: r.artistName, albumName: r.albumName || '', duration: r.duration, instrumental: !!r.instrumental, plainLyrics, syncedLyrics };
  });
  const answer = (status, body, headers = {}) => ({ status, body: JSON.stringify(body), headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-expose-headers': 'retry-after', ...headers } });
  const missing = answer(404, { message: 'Failed to find specified track', name: 'TrackNotFound', statusCode: 404 });
  function reply(url) {
    const x = new URL(url);
    const p = x.searchParams;
    const title = plain(p.get('track_name') || '');
    const artist = plain(p.get('artist_name') || '');
    if (x.pathname === '/api/get') {
      if (!title || !artist) return answer(400, { message: 'missing field', name: 'ValidationError', statusCode: 400 });
      const d = p.has('duration') ? +p.get('duration') : null;
      const hit = db.find((r) => plain(r.trackName) === title && plain(r.artistName) === artist && (d === null || Math.abs(r.duration - d) <= 2));
      return hit ? answer(200, hit) : missing;
    }
    if (x.pathname !== '/api/search') return missing;
    const has = (text, words) => words.every((w) => text.split(' ').includes(w));
    const q = p.has('q') ? plain(p.get('q')).split(' ') : null;
    return answer(200, db.filter((r) => (q ? has(plain(`${r.trackName} ${r.artistName} ${r.albumName}`), q) : ` ${plain(r.trackName)} `.includes(` ${title} `) && has(plain(r.artistName), artist.split(' ')))).slice(0, 20));
  }
  function fake(url) {
    const x = new URL(url);
    if (x.origin !== 'https://lrclib.net') throw new Error('pedido para outro lugar: ' + url);
    fake.calls.push([x.pathname.slice(5), ...['q', 'track_name', 'artist_name', 'album_name', 'duration'].filter((k) => x.searchParams.has(k)).map((k) => x.searchParams.get(k))].join('|'));
    const mode = typeof fake.mode === 'function' ? fake.mode(url) || 'ok' : fake.mode;
    if (typeof mode === 'object') return mode;
    if (mode === 'limite') return answer(503, { message: 'The server is busy', name: 'ServerOverloaded', statusCode: 503 }, { 'retry-after': '1' });
    if (mode === 'fora') return { status: 500, body: 'erro', headers: { 'access-control-allow-origin': '*' } };
    if (mode === 'rede') return null;
    return reply(url);
  }
  Object.assign(fake, {
    calls: [],
    headers: [], // os cabeçalhos de cada pedido da página
    mode: 'ok',
    db,
    answer,
    on: (ctx) =>
      ctx.route('https://lrclib.net/**', async (route) => {
        fake.headers.push(await route.request().allHeaders());
        const r = fake(route.request().url());
        await (r ? route.fulfill(r) : route.abort('internetdisconnected')).catch(() => {}); // a página pode ter fechado
      }),
  });
  return fake;
}
