// Teste das fotos e capas entre dois aparelhos (library.js, artwork.js, sync.js): a mesma imagem nos dois,
// e a busca na internet nunca toma o lugar de uma imagem que já existia.
//
// Uso: node tests/imagens.mjs <pasta_fixtures> [vazio|cheio]
//   pasta_fixtures  saída de `python3 tests/make_fixtures.py <pasta>` (as músicas do computador)
//   vazio           o celular não tem nada e recebe do computador as músicas e as imagens
//   cheio           o celular já tinha as mesmas músicas, e a busca dele rodou depois da do computador
//   Sem o segundo argumento, um caso depois do outro. CAPTURAS=pasta guarda as fotos das telas.
//
// Um Deezer de mentira dá a cada aparelho imagens diferentes para o mesmo nome: assim se vê de quem é
// cada uma. No computador, quatro são escolhidas à mão: uma da internet e três de um arquivo de imagem.

import { canalSimulado } from './canal-simulado.mjs';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { start, ok, PC, PHONE } from './navegador.mjs';

const FIX = process.argv[2] ? path.resolve(process.argv[2]) : null;
const SO = process.argv[3] || '';
if (!FIX || !fs.existsSync(path.join(FIX, 'biblioteca')) || !['', 'vazio', 'cheio'].includes(SO)) {
  console.error('Uso: node tests/imagens.mjs <pasta_fixtures> [vazio|cheio]\n(a pasta vem de: python3 tests/make_fixtures.py <pasta>)');
  process.exit(2);
}
const N = 21; // músicas da pasta de teste

/* ---------- Deezer de mentira ---------- */
const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function png(size, rgb) {
  const chunk = (type, data) => {
    const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    let c = 0xffffffff;
    for (const x of td) c = CRC[(c ^ x) & 255] ^ (c >>> 8);
    const n = Buffer.alloc(8);
    n.writeUInt32BE(data.length, 0);
    n.writeUInt32BE((c ^ 0xffffffff) >>> 0, 4);
    return Buffer.concat([n.subarray(0, 4), td, n.subarray(4)]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head[8] = 8;
  head[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: size }, () => rgb).flat())]);
  const all = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(all)), chunk('IEND', Buffer.alloc(0))]);
}
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const url = (kind, n, size) => `https://e-cdns-images.dzcdn.net/images/${kind}/${n.toString(16).padStart(32, '0')}/${size}x${size}-000000-80-0-0.jpg`;
// base: a que se soma ao número de cada nome (a imagem de cada aparelho); miss: o que este Deezer não tem.
function deezer(ctx, names, base, miss = []) {
  const ids = new Map();
  const idOf = (k) => base + (ids.get(k) || (ids.set(k, 100 + ids.size), ids.get(k)));
  const artist = (name) => ((id) => ({ id, name, type: 'artist', nb_fan: 1000, picture_big: url('artist', id, 500), picture_xl: url('artist', id, 1000) }))(idOf('r:' + name));
  const album = (title, ar) => ((id) => ({ id, title, type: 'album', record_type: 'album', cover_big: url('cover', id, 500), cover_xl: url('cover', id, 1000), artist: ar }))(idOf('a:' + title));
  const answer = (x) => {
    const q = plain(x.searchParams.get('q') || '');
    const has = (s) => !miss.includes(s) && plain(s) && q.startsWith(plain(s));
    const name = names.artists.filter(has).sort((a, b) => b.length - a.length)[0];
    if (!name) return { data: [] };
    if (x.pathname === '/search/artist') return { data: [artist(name)] };
    const title = x.pathname === '/search/album' && names.albums.find((t) => !miss.includes(t) && plain(t) && q.endsWith(plain(t)));
    return { data: title ? [album(title, artist(name))] : [] };
  };
  return Promise.all([
    ctx.route('https://api.deezer.com/**', (route) => {
      const x = new URL(route.request().url());
      return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: `${x.searchParams.get('callback')}(${JSON.stringify(answer(x))})` });
    }),
    ctx.route(/^https:\/\/[^/]+\.dzcdn\.net\//, (route) => {
      const id = parseInt(route.request().url().match(/\/([0-9a-f]{32})\//)[1], 16);
      return route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: png(8, [id >> 8, id & 255, 128].map((c) => c & 255)) });
    }),
  ]);
}

/* ---------- o que cada aparelho mostra ---------- */
// { nome: id da capa } de tudo o que não é exemplo; "falta" quando a imagem não está no aparelho.
const shown = (g) =>
  g.js(() => {
    const L = V.lib;
    const mine = (x) => x.tracks.some((id) => L.tracks.get(id).src !== 'demo');
    const id = (x) => (!x.cover ? null : L.covers.has(x.cover) ? x.cover : 'falta ' + x.cover);
    return Object.fromEntries([
      ...[...L.albums.values()].filter((a) => !a.loose && mine(a)).map((a) => [`álbum ${a.title}`, id(a)]),
      ...[...L.artists.values()].filter(mine).map((r) => [`artista ${r.name}`, id(r)]),
    ]);
  });
const diff = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).map((k) => `${k}: ${a[k]} × ${b[k]}`).join('; ');
const same = (got, want, who) => ok(!diff(got, want), `${who}, obtido × esperado: ${diff(got, want)}`);
// Terminou de verdade: nada procurando nem baixando, e toda imagem que aparece já tem cópia no aparelho.
const idle = (g) =>
  g.until(
    () => !V.art.running && !V.art.saving && ![...V.lib.albums.values(), ...V.lib.artists.values()].some((x) => x.cover && !V.lib.covers.has(x.cover)),
    null,
    'a busca e as cópias das imagens terminarem',
    20000
  );
// Liga a busca pela chave de Ajustes, como a pessoa faz, e espera achar tudo.
async function search(g) {
  await g.js(() => V.ui.go('ajustes'));
  await g.p.click('.set-list [data-id=art]');
  await g.p.click('#art-set [data-act="toggle-art"]');
  await g.until(() => V.art.on && !V.art.running && !V.art.saving && !V.art.todo().rs.length && !V.art.todo().as.length, null, 'a busca passar por todos', 30000);
}
const songs = (g) => g.until((n) => !V.lib.importing && [...V.lib.tracks.values()].filter((t) => t.src === 'blob').length === n, N, `as ${N} músicas`, 60000);
// Uma imagem escolhida à mão, de um arquivo (um quadrado de uma cor) ou da internet, como em "Trocar foto…".
const choose = (g, kind, key, { color, web }) =>
  g.js(
    async ([kind, key, color, web]) => {
      const at = Date.now();
      if (web) return V.lib.setArt(kind, key, { s: web[0], b: web[1], by: 'manual', how: 'escolha', at }).then(() => V.art.keepAll(true));
      const c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 });
      const x = c.getContext('2d');
      x.fillStyle = color;
      x.fillRect(0, 0, 32, 32);
      const file = await new Promise((r) => c.toBlob(r, 'image/png'));
      await V.lib.setArt(kind, key, { cover: await V.lib.coverFromBytes(new Uint8Array(await file.arrayBuffer()), 'image/png'), by: 'manual', src: 'arquivo', at });
    },
    [kind, key, color, web]
  );

const t = await start({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
const CFG = { relays: [`ws://127.0.0.1:${t.port}/relay`], ice: [] };

async function caso(cheio) {
  const canal = process.env.CANAL_SIMULADO === '1' && canalSimulado();
  const label = cheio ? 'celular que já tinha as músicas' : 'celular vazio';
  console.log(`\nFotos e capas: ${label}`);
  const names = { artists: [], albums: [] }; // preenchidos quando a biblioteca existir
  const setCfg = (c) => (window.__trilhaSync = c);
  // Com o service worker de verdade: o jeito de o Playwright bloquear dá erro dentro do iframe isolado da busca.
  const pc = await t.open('computador', { ...PC, serviceWorkers: 'allow', permissions: ['clipboard-read', 'clipboard-write'] }, async (ctx) => {
    if (canal) await canal(ctx);
    await ctx.addInitScript(setCfg, CFG);
    await deezer(ctx, names, 0, ['Maré Alta']); // o Deezer do computador não acha um artista…
  });
  const cel = await t.open('celular', { ...t.devices[PHONE], serviceWorkers: 'allow' }, async (ctx) => {
    if (canal) await canal(ctx);
    await ctx.addInitScript(setCfg, CFG);
    await deezer(ctx, names, 5000, cheio ? ['Outro Mar'] : ['Outro Mar', 'Maré Alta']); // …e o do celular não acha outro
  });
  let want; // o que os dois devem mostrar no fim
  let picks;

  await pc.step('a busca só preenche o que falta: a capa dos arquivos continua', async () => {
    await pc.p.setInputFiles('#in-folder', path.join(FIX, 'biblioteca'));
    await songs(pc);
    Object.assign(names, await pc.js(() => ({ artists: [...V.lib.artists.values()].map((r) => r.name), albums: [...V.lib.albums.values()].filter((a) => !a.loose).map((a) => a.title) })));
    const files = await pc.js(() => Object.fromEntries([...V.lib.albums.values()].filter((a) => !a.loose && a.cover0).map((a) => [`álbum ${a.title}`, a.cover0])));
    ok(Object.keys(files).length >= 5, 'a pasta de teste devia ter pelo menos 5 álbuns com capa: ' + JSON.stringify(files));
    await search(pc);
    const now = await shown(pc);
    same(Object.fromEntries(Object.keys(files).map((k) => [k, now[k]])), files, 'álbuns com capa nos arquivos');
    ok(await pc.js(() => V.lib.art.r.get('mare alta').none === 1), 'este Deezer não devia achar Maré Alta');
  });

  await pc.step('quatro imagens escolhidas à mão', async () => {
    picks = await pc.js(() => {
      const by = (a, b) => (a.id < b.id ? -1 : 1);
      const al = [...V.lib.albums.values()].filter((a) => !a.loose).sort(by);
      const ar = [...V.lib.artists.values()].filter((r) => !['mare alta', 'outro mar'].includes(r.key)).sort(by);
      return { web: ar[0].key, foto: ar[1].key, com: al.find((a) => a.cover0).id, sem: al.find((a) => !a.cover0).id, dele: ar[2].key, nome: ar[2].name };
    });
    await choose(pc, 'r', picks.web, { web: [url('artist', 7, 500), url('artist', 7, 1000)] });
    await choose(pc, 'r', picks.foto, { color: '#c08' });
    await choose(pc, 'a', picks.com, { color: '#0c8' });
    await choose(pc, 'a', picks.sem, { color: '#08c' });
    await idle(pc);
    want = await shown(pc);
  });

  if (cheio)
    await cel.step('o celular já tinha as músicas; a busca dele acha outras imagens, e uma é escolhida nele', async () => {
      // A pasta entra pelo caminho de "Adicionar pasta" do computador: no celular, os arquivos chegam um a um,
      // mas aqui os dois precisam dos mesmos nomes de pasta para serem as mesmas músicas.
      await cel.js(() => {
        const i = Object.assign(document.createElement('input'), { type: 'file', id: 'pasta', webkitdirectory: true });
        i.addEventListener('change', () => V.lib.importEntries(V.lib.fromFileList(i.files), { mode: 'copy' }));
        document.body.append(i);
      });
      await cel.p.setInputFiles('#pasta', path.join(FIX, 'biblioteca'));
      await songs(cel);
      await search(cel);
      const own = await shown(cel);
      ok(own['artista ' + picks.nome] !== want['artista ' + picks.nome], 'os dois Deezers deviam dar imagens diferentes');
      await choose(cel, 'r', picks.dele, { color: '#880' });
      const now = await shown(cel);
      want['artista ' + picks.nome] = now['artista ' + picks.nome]; // escolhida à mão no celular: vale nos dois
      want['artista Maré Alta'] = now['artista Maré Alta']; // só o celular achou
    });

  await cel.step('conectados, os dois mostram a mesma imagem em tudo', async () => {
    await pc.js(() => V.ui.go('ajustes'));
    await pc.p.click('.set-list [data-id=sync]');
    await pc.p.click('#sync-set [data-act="sync-invite"]');
    await pc.p.waitForSelector('.dlg .pair-qr svg');
    await pc.p.click('.dlg [data-copy]');
    const link = await pc.js(() => navigator.clipboard.readText());
    await cel.p.goto('about:blank');
    await cel.p.goto(link);
    await cel.p.click('.dlg:has(h2:text("Conectar aparelhos?")) .btn.primary');
    if (!cheio) await cel.p.click('.dlg:has(h2:text("Quais músicas trazer?")) [data-choice="tudo"]', { timeout: 30000 });
    await songs(cel);
    for (const g of [cel, pc]) await g.until(() => V.sync.list().length && V.sync.list()[0].synced > 0 && !V.sync.list()[0].session && !V.sync.list()[0].need, null, 'a comparação terminar', 30000);
    await idle(cel);
    await idle(pc);
    same(await shown(cel), want, 'celular');
    same(await shown(pc), want, 'computador');
  });

  await cel.step('“Procurar de novo”, nos dois, não troca nenhuma imagem', async () => {
    for (const g of [cel, pc]) {
      await g.js(() => V.ui.go('ajustes'));
      await g.js(() => V.ui.openSetting('art'));
      ok(await g.js(() => V.art.on), 'a busca devia estar ligada nos dois (o computador já tinha respondido que sim)');
      await g.p.click('#art-set [data-act="art-again"]');
      await idle(g);
    }
    same(await shown(cel), want, 'celular');
    same(await shown(pc), want, 'computador');
  });

  await cel.step('na tela do celular, todo álbum e todo artista aparece com a imagem', async () => {
    for (const [tela, prefixo] of [['albuns', 'álbum '], ['artistas', 'artista ']]) {
      await cel.js((v) => V.ui.go(v), tela);
      const n = Object.keys(want).filter((k) => k.startsWith(prefixo) && want[k]).length;
      await cel.p.waitForSelector('#view .card');
      await cel.js(async () => {
        for (const c of document.querySelectorAll('#view .card')) c.scrollIntoView(), await new Promise((r) => setTimeout(r, 30));
      });
      await cel.until((n) => [...document.querySelectorAll('#view .card img.cover')].filter((i) => i.complete && i.naturalWidth > 0 && i.src.startsWith('blob:')).length === n, n, `${n} imagens carregadas em ${tela}`);
      await cel.js(() => document.querySelector('.view').scrollIntoView());
      await cel.shot(`${label} ${tela}`);
    }
  });

  await cel.step('“Trocar foto…” no celular mostra as imagens sem o teclado por cima, e o Voltar fecha só a janela', async () => {
    await cel.js((name) => V.ui.go({ v: 'artista', id: [...V.lib.artists.values()].find((r) => r.name === name).id }), picks.nome);
    await cel.p.tap('#view [data-act="ctx-menu"]');
    await cel.menu('Trocar foto…');
    await cel.p.waitForSelector('.dlg .pick');
    ok(await cel.js(() => document.activeElement.tagName !== 'INPUT' && !!document.activeElement.closest('.dlg')), 'o foco no campo abriria o teclado por cima das imagens');
    await cel.back();
    ok(await cel.js(() => !document.querySelector('.dlg') && V.ui.route.v === 'artista'), 'o Voltar devia fechar só a janela');
  });
  await pc.close();
  await cel.close();
}

if (SO !== 'cheio') await caso(false);
if (SO !== 'vazio') await caso(true);
await t.done();
