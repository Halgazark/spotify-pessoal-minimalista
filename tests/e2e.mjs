// Teste de ponta a ponta da Trilha num Chromium de verdade (via Playwright).
//
// Uso:
//   node tests/e2e.mjs [pasta_fixtures] [pasta_capturas]
//
//   pasta_fixtures  saída de `python3 tests/make_fixtures.py <pasta>`. Sem ela, o teste pula
//                   a importação de arquivos e o modo "pasta vinculada".
//   pasta_capturas  onde salvar capturas de tela de cada tela (e de cada etapa que falhar).
//
// Precisa do Playwright com Chromium: `npm i -D playwright && npx playwright install chromium`
// (ou aponte a variável de ambiente PLAYWRIGHT para um pacote já instalado).
// O teste sobe sozinho um servidor estático na pasta do projeto, numa porta livre.

import http from 'node:http';
import zlib from 'node:zlib';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { fingers } from './navegador.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = process.argv[2] ? path.resolve(process.argv[2]) : null;
const SHOTS = process.argv[3] ? path.resolve(process.argv[3]) : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'trilha-e2e-'));

/* ---------- Playwright ---------- */
const require = createRequire(import.meta.url);
let pw = null;
for (const id of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright']) {
  if (!id) continue;
  try {
    pw = require(id);
    break;
  } catch {}
}
if (!pw) {
  console.error('Playwright não encontrado. Instale com: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

/* ---------- servidor estático ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
// Rotas só do teste: um texto que muda a cada pedido (para ver se o service worker respondeu com a
// rede ou com a cópia guardada, e quanto ele espera um servidor lento), uma página que põe o app
// num iframe, onde o service worker não deve ligar, e o app numa subpasta, /__redir/, de um servidor
// que troca /index.html por / com um redirecionamento (como o Cloudflare Pages).
const TESTE = { n: 0, lento: 0 };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (rel === '/__teste.txt') {
    const n = ++TESTE.n;
    return setTimeout(() => {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
      res.end(String(n));
    }, TESTE.lento);
  }
  if (rel === '/__iframe.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end('<!DOCTYPE html><title>moldura</title><iframe src="/index.html" style="width:1100px;height:760px;border:0"></iframe>');
  }
  if (rel === '/__redir/index.html') {
    res.writeHead(308, { location: '/__redir/' });
    return res.end();
  }
  const file = path.join(ROOT, rel === '/' || rel === '/__redir/' ? 'index.html' : rel.replace(/^\/__redir\//, '/'));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    return res.end('404');
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL_APP = `http://127.0.0.1:${server.address().port}/index.html`;

/* ---------- mini harness ---------- */
// Sem locale UTF-8 (comum em contêineres), o Chromium não lê arquivos com acentos no caminho.
const utf8 = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || '') ? {} : { LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' };
const browser = await pw.chromium.launch({ env: { ...process.env, ...utf8 } });
let page = null;
let passed = 0;
const failed = [];
const errors = [];
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (e) {
    failed.push(name);
    console.log('  ✗ ' + name + '\n      ' + String((e && e.message) || e).split('\n')[0]);
    if (SHOTS && page) await page.screenshot({ path: path.join(SHOTS, 'falha-' + slug(name) + '.png') }).catch(() => {});
  }
}
const shot = async (name) => SHOTS && page.screenshot({ path: path.join(SHOTS, name + '.png') });
const until = (fn, arg, timeout = 10000) => page.waitForFunction(fn, arg, { timeout, polling: 100 });
const js = (fn, arg) => page.evaluate(fn, arg);
const blur = () => js(() => document.activeElement && document.activeElement.blur());
const nowTitle = () => js(() => (V.lib.tracks.get(V.player.current) || {}).title);
// Um álbum numa prateleira do Início. O que tocou há pouco aparece em duas: vale a primeira.
const homeCard = (name) => page.locator('.home .card', { hasText: name }).first();
const menuClick = (label) => page.locator('#layer .menu button', { hasText: label }).first().click();
const toastHas = (text) => until((t) => [...document.querySelectorAll('#toasts .toast')].some((x) => x.textContent.includes(t)), text, 8000);
// O prazo é longo por causa das músicas de exemplo, compostas na hora (COMPOSE, em navegador.mjs).
const playingTitle = (title, timeout = 60000) =>
  until((t) => V.player.current && V.lib.tracks.get(V.player.current).title === t && V.player.isPlaying() && V.player.audio.currentTime > 0.15, title, timeout);
// Duplo clique numa linha da lista, na coluna da duração (fora de links e botões).
async function dblRow(row) {
  const box = await row.boundingBox();
  await row.dblclick({ position: { x: box.width - 76, y: box.height / 2 } });
}

// Diário de escuta de mentira para as músicas de exemplo: o ano passado, este ano e os últimos 10 dias
// (com uma sequência de dias seguidos e uma música repetida 4 vezes no mesmo dia).
const seedListens = () =>
  js(() => {
    const ids = [...V.lib.tracks.keys()].sort();
    const now = Date.now();
    const y = new Date(now).getFullYear();
    let r = 7;
    const rnd = () => ((r = (r * 16807) % 2147483647), r / 2147483647);
    const list = [];
    for (let i = 0; i < 200; i++) {
      const year = i < 60 ? y - 1 : y;
      const days = i < 60 ? 365 : Math.max(1, Math.floor((now - new Date(y, 0, 1)) / 864e5));
      let at = new Date(year, 0, 1 + Math.floor(rnd() * days), 7 + Math.floor(rnd() * 16), Math.floor(rnd() * 60)).getTime();
      if (at >= now) at = new Date(y, 0, 1).getTime() + Math.floor(rnd() * (now - new Date(y, 0, 1))); // nos primeiros dias do ano
      if (at < now) list.push({ id: ids[Math.floor(rnd() * rnd() * ids.length)], at, s: 60 + Math.floor(rnd() * 180) });
    }
    for (let k = 0; k < 10; k++) for (let j = 0; j < 2; j++) list.push({ id: ids[(k + j * 5) % ids.length], at: now - k * 864e5 - (j + 1) * 3600e3, s: 150 });
    for (let j = 0; j < 4; j++) list.push({ id: ids[3], at: now - 2 * 864e5 - (j + 3) * 3600e3 - 60e3, s: 200 });
    return V.retro.importData(list);
  });
// O que a tela deveria mostrar, calculado pelas mesmas contas do app.
const retroNow = () =>
  js(() => {
    const sel = document.querySelector('[data-act="retro-period"][aria-pressed="true"]').dataset.id;
    const s = V.retro.summarize(V.retro.log, sel);
    return { sel, plays: s.plays, top: s.top.map((x) => x.title), playable: s.top.filter((x) => x.id).map((x) => x.title), artists: s.topArtists.length, facts: [s.streak, s.repeat, s.discovery, s.peakDay, s.genre].filter(Boolean).length, tl: s.timeline.length };
  });

// Pasta vinculada de mentira: o OPFS faz o papel da pasta do computador, e o seletor de pastas
// devolve "Minha Música" (vai como script de inicialização da página).
const folderPicker = () => {
  window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Minha Música', { create: true });
};
// Copia os arquivos de teste para a pasta de mentira.
async function fillFolder() {
  await js(() => {
    const i = document.createElement('input');
    i.type = 'file';
    i.id = 'tmp-in';
    i.webkitdirectory = true;
    document.body.append(i);
  });
  await page.setInputFiles('#tmp-in', path.join(FIX, 'biblioteca'));
  await js(async () => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('Minha Música', { create: true });
    for (const f of document.querySelector('#tmp-in').files) {
      const parts = f.webkitRelativePath.split('/').slice(1);
      let dir = root;
      for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
      const w = await (await dir.getFileHandle(parts[parts.length - 1], { create: true })).createWritable();
      await w.write(f);
      await w.close();
    }
    document.querySelector('#tmp-in').remove();
  });
}
// Deixa a leitura de tags lenta, para dar tempo de mexer na biblioteca no meio de uma importação.
const slowTags = (ms) =>
  js((ms) => {
    const parse = V.tags.parse;
    V.tags.parse = async (f) => (await new Promise((r) => setTimeout(r, ms)), parse(f));
  }, ms);
const plOrder = (name) => js((n) => [...V.lib.playlists.values()].find((p) => p.name === n).ids.slice(), name);

async function open(opts = {}, init) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', deviceScaleFactor: 1, acceptDownloads: true, ...opts });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  if (opts.hasTouch) fingers(p);
  p.on('console', (m) => {
    if (m.type() !== 'error') return;
    errors.push(`[console] ${m.text()}`);
  });
  p.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  await p.goto(URL_APP);
  await p.waitForSelector('html.ready', { timeout: 20000 });
  page = p;
  return p;
}

/* =================== computador, tema escuro =================== */
console.log('\nComputador (1440×900, escuro)');
const main = await open();

await step('abre sem erros com 6 álbuns de exemplo', async () => {
  const s = await js(() => ({ t: V.lib.tracks.size, a: V.lib.albums.size, r: V.lib.artists.size, h: location.hash }));
  ok(s.t === 15 && s.a === 6 && s.r === 5, `esperava 15 músicas, 6 álbuns e 5 artistas; veio ${s.t}/${s.a}/${s.r}`);
  ok(s.h === '#inicio', 'endereço devia ser #inicio, veio ' + s.h);
});

await step('início tem atalhos e prateleiras', async () => {
  const starts = await page.locator('.start:visible').allInnerTexts();
  ok(starts.join() === 'Mix do dia,Tocar tudo no aleatório', 'atalhos no alto: ' + starts.join());
  for (const h of ['Novos na coleção', 'Seus artistas']) ok(await page.locator('#view h2', { hasText: h }).count(), 'faltou a prateleira ' + h);
  await shot('01-inicio-escuro');
});

await step('toca um álbum pelo botão que aparece na capa', async () => {
  const card = homeCard('Janela Aberta');
  await card.hover();
  await card.locator('.fab').click();
  await playingTitle('Manhã de Domingo');
  ok((await page.textContent('#bar-title')) === 'Manhã de Domingo', 'a barra do player não mostrou a música');
  ok((await page.getAttribute('#b-play', 'aria-label')) === 'Pausar', 'o botão não virou "Pausar"');
});

await step('próxima e anterior', async () => {
  await page.click('#b-next');
  await playingTitle('Café na Varanda');
  await page.click('#b-prev');
  await playingTitle('Manhã de Domingo');
});

await step('espaço pausa e as setas avançam 5 s', async () => {
  await blur();
  await page.keyboard.press('Space');
  await until(() => !V.player.isPlaying());
  const t0 = await js(() => V.player.time());
  await page.keyboard.press('ArrowRight');
  const t1 = await js(() => V.player.time());
  ok(t1 - t0 > 4.5 && t1 - t0 < 5.5, `avançou ${(t1 - t0).toFixed(2)} s`);
  await page.keyboard.press('Space');
  await until(() => V.player.isPlaying());
});

await step('aleatório e repetir', async () => {
  await page.click('#b-shuffle');
  ok((await page.getAttribute('#b-shuffle', 'aria-pressed')) === 'true', 'aleatório não ligou');
  await page.click('#b-shuffle');
  ok((await page.getAttribute('#b-shuffle', 'aria-pressed')) === 'false', 'aleatório não desligou');
  for (const want of ['Repetir: tudo', 'Repetir: esta música', 'Repetir: desligado']) {
    await page.click('#b-repeat');
    ok((await page.getAttribute('#b-repeat', 'aria-label')) === want, 'esperava ' + want);
  }
});

await step('volume e mudo', async () => {
  await page.click('#b-mute');
  ok(await js(() => V.player.audio.muted), 'não silenciou');
  await page.click('#b-mute');
  ok(!(await js(() => V.player.audio.muted)), 'o som não voltou');
  await js(() => {
    const v = document.querySelector('#vol');
    v.value = 40;
    v.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const v = await js(() => [V.player.volume, V.player.audio.volume]);
  ok(Math.abs(v[0] - 0.4) < 0.001 && Math.abs(v[1] - 0.16) < 0.001, 'volume ' + v.join(' / '));
});

await step('a fila lateral mostra o que vem depois', async () => {
  await page.click('#b-queue');
  await page.waitForSelector('#queue:not([hidden])');
  const txt = await page.textContent('#queue-b');
  ok(txt.includes('Tocando agora') && txt.includes('A seguir de') && txt.includes('Café na Varanda'), 'a fila não mostrou tudo');
});

await step('abre o álbum e põe uma música na fila pelo menu ⋯', async () => {
  await homeCard('Janela Aberta').locator('.c-t').click();
  await page.waitForSelector('.hero h1:text-is("Janela Aberta")');
  ok((await page.locator('#tracklist .tr').count()) === 3, 'esperava 3 faixas');
  const row = page.locator('#tracklist .tr', { hasText: 'Bicicleta' });
  await row.hover();
  await row.locator('.mo').click();
  await menuClick('Adicionar à fila');
  await until(() => V.player.queue.length === 1);
  const txt = await page.textContent('#queue-b');
  ok(txt.includes('A seguir na fila') && txt.includes('Bicicleta'), 'a fila lateral não mostrou a música');
  await shot('02-album-com-fila');
});

await step('a próxima vem da fila', async () => {
  await page.click('#b-next');
  await playingTitle('Bicicleta');
  ok(await js(() => V.player.fromQueue && V.player.queue.length === 0), 'devia estar tocando da fila');
  await page.click('#b-queue');
  await until(() => document.querySelector('#queue').hidden);
});

await step('curte uma música e ela aparece em Curtidas', async () => {
  const row = page.locator('#tracklist .tr', { hasText: 'Manhã de Domingo' });
  await row.hover();
  await row.locator('.like').click();
  await toastHas('Adicionada às Curtidas');
  await page.click('.side [data-nav="curtidas"]');
  await page.waitForSelector('#tracklist .tr');
  ok((await page.locator('#tracklist .tr').count()) === 1, 'Curtidas devia ter 1 música');
  ok((await js(() => location.hash)) === '#curtidas', 'endereço devia ser #curtidas');
});

await step('cria uma playlist pelo menu da música', async () => {
  await page.click('#back');
  await page.waitForSelector('.hero h1:text-is("Janela Aberta")');
  const row = page.locator('#tracklist .tr', { hasText: 'Café na Varanda' });
  await row.hover();
  await row.locator('.mo').click();
  await menuClick('Adicionar à playlist');
  await menuClick('Nova playlist');
  await page.fill('#dlg-input', 'Para o domingo');
  await page.keyboard.press('Enter');
  await until(() => [...V.lib.playlists.values()].some((p) => p.name === 'Para o domingo' && p.ids.length === 1));
  await page.waitForSelector('#side-pls a:has-text("Para o domingo")');
});

await step('adiciona o álbum inteiro à playlist, sem repetir', async () => {
  await page.click('.actions [data-act="ctx-menu"]');
  await menuClick('Adicionar à playlist');
  await menuClick('Para o domingo');
  await toastHas('2 músicas adicionadas');
  ok((await js(() => [...V.lib.playlists.values()][0].ids.length)) === 3, 'a playlist devia ter 3 músicas');
});

await step('reordena com Alt+↓ e remove com desfazer', async () => {
  await page.click('#side-pls a:has-text("Para o domingo")');
  await page.waitForSelector('.hero h1:text-is("Para o domingo")');
  const before = await js(() => [...V.lib.playlists.values()][0].ids.slice());
  await page.locator('#tracklist .tr').first().click({ position: { x: 300, y: 14 } });
  await page.keyboard.press('Alt+ArrowDown');
  await until((b) => {
    const p = [...V.lib.playlists.values()][0];
    return p.ids[0] === b[1] && p.ids[1] === b[0];
  }, before);
  const moved = await js(() => [...V.lib.playlists.values()][0].ids.slice());
  await page.waitForTimeout(400);
  const row = page.locator('#tracklist .tr').first();
  await row.hover();
  await row.locator('.mo').click();
  await menuClick('Remover desta playlist');
  await until(() => [...V.lib.playlists.values()][0].ids.length === 2);
  await page.locator('#toasts .toast button', { hasText: 'Desfazer' }).click();
  await until((m) => JSON.stringify([...V.lib.playlists.values()][0].ids) === JSON.stringify(m), moved);
});

await step('renomeia a playlist', async () => {
  await page.click('.actions [data-act="ctx-menu"]');
  await menuClick('Renomear');
  await page.fill('#dlg-input', 'Domingo');
  await page.click('.dlg .btn.primary');
  await page.waitForSelector('.hero h1:text-is("Domingo")');
  await page.waitForSelector('#side-pls a:has-text("Domingo")');
  await shot('03-playlist');
});

await step('cria (pela tela de montar, só com o nome) e exclui uma playlist vazia', async () => {
  await page.click('.side [data-act="new-playlist"]');
  await page.fill('#mt-name', 'Temporária');
  await page.click('[data-mt="done"]');
  await page.waitForSelector('.hero h1:text-is("Temporária")');
  await page.click('#view .empty [data-act="ctx-menu"]'); // vazia, a tela tem só "Adicionar músicas" e o ⋯
  await menuClick('Excluir playlist');
  await page.click('.dlg .btn.danger');
  await until(() => ![...V.lib.playlists.values()].some((p) => p.name === 'Temporária') && V.ui.route.v === 'playlists');
});

await step('a busca ignora acentos', async () => {
  await page.click('#q');
  await page.keyboard.type('manha');
  await until(() => (document.querySelector('#results .best') || { textContent: '' }).textContent.includes('Manhã de Domingo'), null, 5000);
  ok((await js(() => location.hash)) === '#busca', 'endereço devia ser #busca');
  await page.fill('#q', 'ana lume');
  await until(() => (document.querySelector('#results .best') || { textContent: '' }).textContent.includes('Artista'));
  await shot('04-busca');
  await page.fill('#q', '');
  await page.waitForSelector('#results .genre');
  ok((await page.locator('#results .genre').count()) === 7, 'esperava 5 gêneros e 2 décadas');
});

await step('tela de gênero', async () => {
  await page.locator('#results .genre', { hasText: 'Pop' }).click();
  await page.waitForSelector('.hero h1:text-is("Pop")');
  ok((await page.locator('#tracklist .tr').count()) === 5, 'Pop devia ter 5 músicas');
  ok(await page.locator('#view h2', { hasText: 'Álbuns' }).count(), 'faltou a prateleira de álbuns');
});

await step('artista com dois álbuns', async () => {
  await page.click('.side [data-nav="artistas"]');
  await page.locator('#view .card', { hasText: 'Ana Lume' }).locator('.c-link').click();
  await page.waitForSelector('.hero h1:text-is("Ana Lume")');
  ok((await page.locator('#tracklist .tr').count()) === 5, 'devia listar 5 músicas');
  const albums = page.locator('#view section', { has: page.locator('h2', { hasText: 'Álbuns' }) }).locator('.card');
  ok((await albums.count()) === 2, 'devia ter 2 álbuns');
  await shot('05-artista');
});

await step('tocando agora com letra sincronizada', async () => {
  await page.locator('#view .card', { hasText: 'Janela Aberta' }).locator('.c-link').click();
  await page.waitForSelector('.hero h1:text-is("Janela Aberta")');
  await dblRow(page.locator('#tracklist .tr', { hasText: 'Manhã de Domingo' }));
  await playingTitle('Manhã de Domingo');
  await blur();
  await page.keyboard.press('f');
  await page.waitForSelector('#np:not([hidden])');
  await page.waitForSelector('#np-verso .v-now');
  await js(() => V.player.seek(8.5));
  await until(() => (document.querySelector('#np-verso .v-now') || { textContent: '' }).textContent.startsWith('O café'), null, 5000);
  ok(await js(() => document.querySelector('#np-verso').textContent === V.verso.lines[V.verso.i].s), 'só o verso atual na capa');
  await page.click('#np-verso');
  ok((await page.locator('#np-panel .ln').count()) === 8, 'esperava 8 versos');
  await page.locator('#np-panel .ln').nth(4).click();
  await until(() => V.player.time() >= 22.7 && V.player.time() < 26, null, 5000);
  await page.waitForTimeout(700);
  await shot('06-tocando-agora');
});

await step('abas do tocando agora', async () => {
  await page.click('#tab-queue');
  ok((await page.textContent('#np-panel')).includes('A seguir de'), 'aba "A seguir" vazia');
  await page.click('#tab-info');
  ok((await page.textContent('#np-panel')).includes('Formato'), 'aba "Detalhes" vazia');
  await page.click('#tab-lyrics');
  await page.waitForSelector('#np-panel .ln');
  await page.keyboard.press('Escape');
  ok(await js(() => !document.querySelector('#np').hidden && document.querySelector('#tab-cover').getAttribute('aria-selected') === 'true'), 'Esc devia primeiro voltar para a capa');
  await page.keyboard.press('Escape');
  await until(() => document.querySelector('#np').hidden);
});

await step('ajustes: números, espaço usado e chaves', async () => {
  await page.click('.side [data-nav="ajustes"]');
  await page.click('.set-list [data-id=library]');
  await page.waitForSelector('.lib-sum');
  const st = await page.textContent('.lib-sum');
  ok(/15\s*músicas/.test(st) && /6\s*álbuns/.test(st) && /5\s*artistas/.test(st), 'estatísticas: ' + st);
  // Sem o medidor "de X disponíveis": desde a versão 133, o Chromium responde sempre "o que já usa + 10 GB".
  await until(() => /\d.* usados pela Trilha neste aparelho/.test(document.querySelector('#storage').textContent) && !document.querySelector('#storage .meter'));
  await page.click('.set-list [data-id=ui]');
  const sw = page.locator('[data-act="toggle-dyn"]');
  await sw.click();
  ok((await sw.getAttribute('aria-checked')) === 'false' && !(await js(() => document.documentElement.classList.contains('dyn'))), 'a cor da capa não desligou');
  await sw.click();
  ok((await sw.getAttribute('aria-checked')) === 'true' && (await js(() => document.documentElement.classList.contains('dyn'))), 'a cor da capa não religou');
  await shot('07-ajustes');
});

await step('? abre os atalhos e Esc fecha', async () => {
  await blur();
  await page.keyboard.press('Shift+Slash');
  await page.waitForSelector('.scrim .dlg');
  await page.keyboard.press('Escape');
  await until(() => !document.querySelector('.scrim'));
});

await step('Alt+← e Alt+→ navegam entre telas', async () => {
  await page.keyboard.press('Alt+ArrowLeft');
  await until(() => V.ui.route.v !== 'ajustes');
  await page.keyboard.press('Alt+ArrowRight');
  await until(() => V.ui.route.v === 'ajustes');
});

const backupFile = path.join(TMP, 'backup.json');
await step('exporta o backup em JSON', async () => {
  await page.click('.set-list [data-id=backup]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-btn')]);
  await dl.saveAs(backupFile);
  const b = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
  ok(b.app === 'trilha' && b.playlists.length === 1 && b.tracks.filter((t) => t.liked).length === 1, 'conteúdo do backup inesperado');
});

await step('restaura o backup numa biblioteca nova', async () => {
  const p2 = await open();
  await p2.setInputFiles('#in-backup', backupFile);
  await toastHas('Backup restaurado');
  const s = await js(() => ({ pls: [...V.lib.playlists.values()].map((p) => [p.name, p.ids.length]), liked: [...V.lib.tracks.values()].filter((t) => t.liked).length }));
  ok(JSON.stringify(s) === JSON.stringify({ pls: [['Domingo', 3]], liked: 1 }), 'restaurou ' + JSON.stringify(s));
  await p2.context().close();
  page = main;
});

/* =================== arquivos reais =================== */
if (FIX) {
  console.log('\nImportação dos arquivos de teste (MP3, FLAC, OGG, Opus, M4A, WAV)');

  await step('importa a pasta e tira os exemplos', async () => {
    await page.click('.side [data-nav="inicio"]');
    await page.setInputFiles('#in-folder', path.join(FIX, 'biblioteca'));
    await until(() => !V.lib.importing && V.lib.tracks.size === 21 && ![...V.lib.tracks.values()].some((t) => t.src === 'demo'), null, 60000);
    await toastHas('21 músicas adicionadas');
    ok(await js(() => [...V.lib.tracks.values()].every((t) => t.src === 'blob')), 'as músicas deviam ser cópias no navegador');
    await page.waitForTimeout(1800);
    await shot('08-inicio-importado');
  });

  await step('títulos maliciosos aparecem como texto, sem executar', async () => {
    ok((await js(() => window.__xss)) === undefined, 'um script do arquivo executou!');
    await page.click('.side [data-nav="albuns"]');
    await page.waitForSelector('#view .card');
    ok((await page.locator('#view .card .c-t', { hasText: '<b>negrito?</b>' }).count()) === 1, 'o título do álbum devia aparecer como texto');
    await page.fill('#q', 'onerror');
    await until(() => (document.querySelector('#results .best') || { textContent: '' }).textContent.includes('onerror'), null, 5000);
    ok((await page.locator('#results img[src="x"]').count()) === 0, 'uma <img> do título foi injetada');
    await page.click('.side [data-nav="artistas"]');
    await page.waitForSelector('#view .card');
    ok((await js(() => window.__xss)) === undefined, 'um script do arquivo executou!');
    await page.fill('#q', '');
  });

  await step('álbuns agrupados mesmo com tags incompletas', async () => {
    const r = await js(() => {
      const by = (title) => [...V.lib.albums.values()].filter((a) => a.title === title).map((a) => [a.artist, a.tracks.length, a.year]);
      return {
        n: [...V.lib.albums.values()].filter((a) => !a.loose).length,
        farois: by('Faróis'), cafe: by('Café Duplo'), alta: by('Alta Definição'), antigo: by('Antigo'), fita: by('Gravações'), ruido: by('Ruído'),
      };
    });
    const want = {
      n: 9,
      farois: [['Maré Alta', 2, 2021]], cafe: [['Trio Garoa', 3, 2012]], alta: [['Coral de Vidro', 3, 2019]],
      antigo: [['Estúdio Quintal', 3, 1994]], fita: [['Fita Cassete', 3, 2010]], ruido: [['Capas Grandes', 3, 0]],
    };
    ok(JSON.stringify(r) === JSON.stringify(want), 'obtido ' + JSON.stringify(r));
  });

  await step('a imagem do tipo 6 vai para o CD sem substituir a capa frontal', async () => {
    const info = await js(async () => {
      const a = [...V.lib.albums.values()].find(a => a.title === 'Faróis');
      const data = V.rotulo.edition(a, false);
      const t = V.lib.tracks.get(data.discTrack);
      const art = await V.rotulo.render(data);
      const cover = await V.rotulo.render({ ...data, discTrack: null });
      return { labelled: t?.discPicture, different: art.toDataURL() !== cover.toDataURL(),
        clear: !art.getContext('2d').getImageData(384, 384, 1, 1).data[3] };
    });
    ok(info.labelled && info.different && info.clear, 'duas imagens independentes e eixo livre');
  });

  await step('arquivo sem tags usa o caminho e a capa da pasta', async () => {
    const t = await js(() => {
      const t = [...V.lib.tracks.values()].find((x) => x.path.endsWith('03 - Faixa Três.mp3'));
      return t && [t.title, t.track, t.artists, t.album, t.year, !!t.cover];
    });
    ok(JSON.stringify(t) === JSON.stringify(['Faixa Três', 3, ['Artista Teste'], 'Álbum Sem Tags', 2003, true]), 'obtido ' + JSON.stringify(t));
  });

  for (const [title, codec] of [['Abertura', 'FLAC 24-bit'], ['Canção do Mar', 'MP3'], ['Vento Sul', 'Vorbis'], ['Maresia', 'Opus'], ['Expresso', 'AAC'], ['Ensaio Geral', 'WAV']]) {
    await step(`toca ${codec} importado (${title})`, async () => {
      await js((t) => {
        const tr = [...V.lib.tracks.values()].find((x) => x.title === t);
        V.player.playContext([tr.id], 0, null);
      }, title);
      await playingTitle(title, 15000);
    });
  }

  await step('ALAC: toca se o navegador souber, senão avisa', async () => {
    const r = await js(() => {
      const t = [...V.lib.tracks.values()].find((x) => x.codec === 'ALAC');
      return { can: document.createElement('audio').canPlayType('audio/mp4; codecs="alac"') !== '', playable: V.lib.playable(t) };
    });
    ok(r.can === r.playable, 'detecção de formato inconsistente');
    await page.click('.side [data-nav="albuns"]');
    await page.locator('#view .card', { hasText: 'Café Duplo' }).locator('.c-link').click();
    await page.waitForSelector('.hero h1:text-is("Café Duplo")');
    const flag = await page.locator('#tracklist .tr', { hasText: 'Sem Perdas' }).locator('.flag').count();
    ok(r.playable ? flag === 0 : flag === 1, 'aviso de formato errado');
    console.log(`      (este Chromium ${r.playable ? 'toca' : 'não toca'} ALAC)`);
  });

  await step('letra embutida no MP3 (USLT) aparece sincronizada', async () => {
    await js(() => {
      const tr = [...V.lib.tracks.values()].find((x) => x.title === 'Canção do Mar');
      V.player.playContext([tr.id], 0, null);
    });
    await playingTitle('Canção do Mar');
    await page.click('#bar .ib[data-act="open-lyrics"]');
    await page.waitForSelector('#np-panel .ln');
    ok((await page.locator('#np-panel .ln').count()) >= 3, 'poucos versos');
    await shot('09-tocando-agora-importado');
    await page.click('#np [data-act="close-np"]');
  });

  await step('recarregar mantém biblioteca, playlists e a música atual', async () => {
    await page.waitForTimeout(800);
    const before = await js(() => ({ n: V.lib.tracks.size, cur: V.player.current, pls: V.lib.playlists.size }));
    await page.reload();
    await page.waitForSelector('html.ready', { timeout: 20000 });
    const after = await js(() => ({ n: V.lib.tracks.size, cur: V.player.current, pls: V.lib.playlists.size }));
    ok(JSON.stringify(after) === JSON.stringify(before), `antes ${JSON.stringify(before)}, depois ${JSON.stringify(after)}`);
    ok((await page.textContent('#bar-title')) === 'Canção do Mar', 'a barra não voltou com a música');
    await page.click('#b-play');
    await playingTitle('Canção do Mar');
  });

  await step('remove um álbum da biblioteca', async () => {
    await page.click('.side [data-nav="albuns"]');
    await page.locator('#view .card', { hasText: 'Ruído' }).click({ button: 'right' });
    await menuClick('Remover álbum da biblioteca');
    await page.click('.dlg .btn.danger');
    await until(() => V.lib.tracks.size === 18);
    await toastHas('3 músicas removidas');
  });

  /* ---------- modo vinculado (File System Access), simulado com o OPFS ---------- */
  await step('pasta vinculada: lê sem copiar, relê e desvincula', async () => {
    await open({}, folderPicker);
    ok(await js(() => V.lib.canLink()), 'canLink() devia ser verdadeiro');
    await fillFolder();
    await page.click('#add-btn');
    await menuClick('Adicionar pasta');
    await until(() => !V.lib.importing && V.lib.tracks.size === 21 && [...V.lib.tracks.values()].every((t) => t.src === 'handle'), null, 60000);
    await js(() => {
      const tr = [...V.lib.tracks.values()].find((x) => x.title === 'Abertura');
      V.player.playContext([tr.id], 0, null);
    });
    await playingTitle('Abertura');
    await js(async () => {
      const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('Minha Música');
      await (await root.getDirectoryHandle('Capas Grandes')).removeEntry('Ruído', { recursive: true });
    });
    await page.click('.side [data-nav="ajustes"]');
    await page.click('.set-list [data-id=library]');
    await page.click('[data-act="rescan"]');
    await until(() => V.lib.tracks.size === 18, null, 30000);
    await toastHas('3 removidas');
    await page.click('[data-act="unlink"]');
    await page.click('.dlg .btn.danger');
    await until(() => V.lib.tracks.size === 0 && V.lib.roots.size === 0);
    await page.context().close();
    page = main;
  });
}
await main.context().close();

/* =================== retrospectiva =================== */
console.log('\nRetrospectiva (1440×900, escuro)');
const retroPage = await open();
const YEAR = new Date().getFullYear();

await step('retrospectiva começa vazia e convida a tocar', async () => {
  await page.click('.side [data-nav="retrospectiva"]');
  await page.waitForSelector('#retro-body .empty h2:has-text("começa agora")');
  ok((await js(() => location.hash)) === '#retrospectiva', 'endereço devia ser #retrospectiva');
  ok((await page.locator('.side [data-nav="retrospectiva"].on[aria-current="page"]').count()) === 1, 'o item do menu não acendeu');
  await shot('30-retrospectiva-vazia');
});

await step('uma música ouvida entra no diário', async () => {
  await page.click('#retro-body .empty [data-act="play"]');
  await until(() => V.player.isPlaying() && V.player.audio.currentTime > 0.1, null, 15000);
  await js(() => (V.player.audio.playbackRate = 4)); // conta em 1/4 do tempo: a regra soma o tempo tocado
  await until(() => V.lib.history.length >= 1, null, 30000);
  await js(() => {
    V.player.audio.playbackRate = 1;
    if (V.player.isPlaying()) V.player.toggle();
  });
  await page.click('.side [data-nav="inicio"]');
  await page.waitForSelector('.shelf-s h2:text-is("Continue ouvindo")');
  ok(await js((y) => document.querySelector('.start[data-go="retrospectiva"]').dataset.id === String(y), YEAR), 'o atalho da Retrospectiva (que aparece no celular) devia abrir o ano');
  await page.click('.side [data-nav="retrospectiva"]');
  await page.waitForSelector('.r-stats');
  const first = await page.textContent('.r-stats .stat');
  ok(/^1\s*música tocada$/.test(first.trim()), 'primeiro número: ' + first);
  ok((await page.locator('.r-song').count()) === 1, 'devia haver uma música no ranking');
});

await step('recarregar no meio da música não conta de novo; voltar ao começo conta', async () => {
  const before = await js(() => ({ id: V.player.current, at: V.lib.history[0].at, n: V.lib.history.length }));
  await page.reload(); // ao sair, o estado salvo leva a audição que já contou
  await page.waitForSelector('html.ready', { timeout: 20000 });
  ok((await js(() => V.player.current)) === before.id, 'a música atual não voltou');
  await js(() => V.player.seek(1.5)); // volta um pouco: passa de novo pelo ponto em que contaria
  await page.click('#b-play');
  await until(() => V.player.isPlaying() && V.player.audio.currentTime > 1.6, null, 15000);
  await js(() => (V.player.audio.playbackRate = 4));
  await until(() => V.retro.live() && V.retro.live().s >= 46, null, 30000);
  const mid = await js(() => ({ n: V.lib.history.length, at: V.retro.live().at, plays: V.lib.tracks.get(V.player.current).plays }));
  ok(mid.n === before.n && mid.at === before.at && mid.plays === 1, 'contou de novo depois de recarregar: ' + JSON.stringify(mid));
  await page.click('#b-prev'); // com a música andando, "anterior" volta ao começo: uma audição nova
  await until((n) => V.lib.history.length === n, before.n + 1, 30000);
  await js(() => {
    V.player.audio.playbackRate = 1;
    if (V.player.isPlaying()) V.player.toggle();
  });
  const end = await js(() => ({ plays: V.lib.tracks.get(V.player.current).plays, recs: (V.retro.log || []).filter((e) => e.id === V.player.current).length }));
  ok(end.plays === 2, 'voltar ao começo devia contar de novo: ' + JSON.stringify(end));
});

await step('com um ano de músicas: números, ranking, destaques e gráficos', async () => {
  const added = await seedListens();
  ok(added > 150, 'o diário de teste não entrou: ' + added);
  await js(() => V.ui.refresh());
  await page.waitForSelector('.r-hero');
  // Em janeiro, o ano tem um mês só, e a linha do tempo não aparece: vale o ano que acabou.
  const january = new Date().getMonth() === 0;
  if (january) await page.click(`[data-act="retro-period"][data-id="${YEAR - 1}"]`);
  const chips = await page.locator('[data-act="retro-period"]').allTextContents();
  ok(JSON.stringify(chips) === JSON.stringify([String(YEAR), String(YEAR - 1), 'Últimos 30 dias', 'Sempre']), 'períodos: ' + chips.join(', '));
  const e = await retroNow();
  ok(e.sel === String(january ? YEAR - 1 : YEAR), 'período inicial: ' + e.sel);
  const kicker = await page.textContent('.r-kicker');
  ok(kicker === `Em ${e.sel} você ouviu`, 'chamada: ' + kicker);
  const big = (await page.textContent('.r-stats .stat b')).replace(/\D/g, '');
  ok(+big === e.plays, `músicas tocadas: tela ${big}, contas ${e.plays}`);
  const titles = await page.locator('.r-song .tn').allTextContents();
  ok(titles.length === Math.min(10, e.top.length) && titles[0] === e.top[0], 'ranking: ' + titles.slice(0, 3).join(' / '));
  ok((await page.locator('.r-ar').count()) === Math.min(5, e.artists), 'artistas no gráfico de barras');
  const facts = await page.locator('.r-fact').count();
  ok(facts === Math.min(4, e.facts) && facts >= 2, 'destaques: ' + facts);
  const cols = await page.$$eval('.viz', (fs) => fs.map((f) => f.querySelectorAll('.viz-col').length));
  ok(JSON.stringify(cols) === JSON.stringify([24, 7, e.tl]), 'colunas por gráfico: ' + cols);
  ok((await page.locator('.viz-col.pk').count()) === 3 && (await page.locator('.viz-val').count()) === 3, 'só o pico de cada gráfico leva número');
  await shot('31-retrospectiva');
  await page.locator('.r-when').scrollIntoViewIfNeeded();
  await shot('32-retrospectiva-graficos');
});

await step('gráficos: dica no mouse e no teclado, sem mexer na música', async () => {
  await page.hover('.viz[data-k="hours"] .viz-col.pk');
  const tip = page.locator('.viz[data-k="hours"] .viz-tip');
  await tip.waitFor({ state: 'visible' });
  ok(/músicas?/.test(await tip.textContent()), 'dica: ' + (await tip.textContent()));
  await page.mouse.move(5, 5);
  await tip.waitFor({ state: 'hidden' });
  const t0 = await js(() => V.player.time());
  await page.focus('.viz[data-k="week"] .viz-col[tabindex="0"]');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  const f = await js(() => {
    const a = document.activeElement;
    return { i: [...a.parentNode.children].indexOf(a), tip: a.dataset.tip, shown: a.closest('.viz-area').querySelector('.viz-tip').textContent, tab: a.tabIndex };
  });
  ok(f.i === 1 && f.tab === 0 && f.shown.startsWith(f.tip), 'foco ou dica pelo teclado: ' + JSON.stringify(f));
  ok(Math.abs((await js(() => V.player.time())) - t0) < 0.5, 'as setas no gráfico não podem avançar a música');
  await page.keyboard.press('End');
  ok((await js(() => document.activeElement.getAttribute('aria-label'))).startsWith('Domingo'), 'End devia ir para domingo');
  await blur();
});

await step('gráfico vira tabela e volta', async () => {
  const btn = page.locator('.viz[data-k="hours"] [data-act="viz-table"]');
  await btn.click();
  ok((await btn.getAttribute('aria-pressed')) === 'true' && (await btn.getAttribute('aria-label')) === 'Ver como gráfico', 'botão da tabela');
  ok(await page.locator('.viz[data-k="hours"] .viz-tw').isVisible(), 'a tabela não apareceu');
  ok(!(await page.locator('.viz[data-k="hours"] .viz-plot').isVisible()), 'o gráfico devia sumir');
  ok((await page.locator('.viz[data-k="hours"] tbody tr').count()) === 24, 'a tabela devia ter 24 horas');
  await btn.click();
  ok(await page.locator('.viz[data-k="hours"] .viz-plot').isVisible(), 'o gráfico não voltou');
});

await step('troca de período: ano passado, 30 dias e sempre', async () => {
  await page.click(`[data-act="retro-period"][data-id="${YEAR - 1}"]`);
  await until((y) => document.querySelector('.r-kicker').textContent === `Em ${y} você ouviu`, YEAR - 1);
  ok((await page.textContent('#retro-live')) === `Mostrando ${YEAR - 1}`, 'aviso para leitor de tela');
  await page.click('[data-act="retro-period"][data-id="30d"]');
  await until(() => document.querySelector('.r-kicker').textContent === 'Nos últimos 30 dias você ouviu');
  ok((await page.locator('.viz[data-k="timeline"] .viz-col').count()) === 30, 'linha do tempo de 30 dias');
  await page.click('[data-act="retro-period"][data-id="all"]');
  await until((y) => document.querySelector('.r-kicker').textContent === `Desde ${y} você ouviu`, YEAR - 1);
  ok((await page.locator('.viz[data-k="timeline"] .viz-col').count()) === 2, 'linha do tempo por ano');
  await page.click(`[data-act="retro-period"][data-id="${YEAR}"]`);
  await until((y) => document.querySelector('.r-kicker').textContent === `Em ${y} você ouviu`, YEAR);
});

await step('toca as mais ouvidas e salva como playlist', async () => {
  const e = await retroNow();
  await page.click('.r-hero [data-act="play"]');
  await playingTitle(e.playable[0]);
  ok((await js(() => V.player.ctx.src.name)) === `Trilha sonora de ${YEAR}`, 'origem da reprodução');
  await page.locator('button.r-song').nth(2).click();
  await playingTitle(e.playable[2]);
  await js(() => V.player.isPlaying() && V.player.toggle());
  await page.click('[data-act="retro-save"]');
  await toastHas(`Playlist “Trilha sonora de ${YEAR}” criada`);
  const pl = await js((y) => [...V.lib.playlists.values()].find((p) => p.name === `Trilha sonora de ${y}`), YEAR);
  ok(pl && pl.ids.length === new Set(e.playable).size, 'playlist salva: ' + (pl && pl.ids.length));
});

const retroBackup = path.join(TMP, 'backup-retro.json');
await step('o backup leva o histórico de escuta', async () => {
  await page.click('.side [data-nav="ajustes"]');
  await page.click('.set-list [data-id=backup]');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-btn')]);
  await dl.saveAs(retroBackup);
  const b = JSON.parse(fs.readFileSync(retroBackup, 'utf8'));
  const n = await js(() => V.retro.log.length);
  ok(b.version === 2 && Array.isArray(b.listens) && b.listens.length === n, `listens no backup: ${b.listens && b.listens.length} de ${n}`);
  const p2 = await open();
  await p2.setInputFiles('#in-backup', retroBackup);
  await toastHas('Backup restaurado');
  const m = await js(() => V.retro.load().then((l) => l.length));
  ok(m === n, `restaurou ${m} de ${n} registros`);
  await p2.context().close();
  page = retroPage;
});

await step('apaga o histórico de escuta pelos ajustes', async () => {
  await page.click('.set-list [data-id=backup]');
  await page.click('[data-act="clear-listening"]');
  await page.click('.scrim .btn.danger');
  await toastHas('Histórico de escuta apagado');
  const s = await js(() => ({ log: V.retro.log.length, hist: V.lib.history.length, plays: [...V.lib.tracks.values()].reduce((n, t) => n + (t.plays || 0), 0) }));
  ok(s.log === 0 && s.hist === 0 && s.plays === 0, 'sobrou histórico: ' + JSON.stringify(s));
  await page.click('.side [data-nav="inicio"]');
  await page.waitForSelector('.starts');
  ok((await page.locator('.start[data-go="retrospectiva"]').count()) === 0, 'o atalho da Retrospectiva devia sumir');
  ok((await page.locator('.shelf-s h2:text-is("Continue ouvindo")').count()) === 0, 'sem histórico, não há o que continuar ouvindo');
  await page.click('.side [data-nav="retrospectiva"]');
  await page.waitForSelector('#retro-body .empty h2:has-text("começa agora")');
});
await retroPage.context().close();

/* =================== celular =================== */
console.log('\nCelular (390×844, toque)');
await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

await step('layout de celular: abas embaixo, sem barra lateral', async () => {
  ok(await page.locator('.tabs').isVisible(), 'as abas não aparecem');
  ok(!(await page.locator('.side').isVisible()), 'a barra lateral devia sumir');
  ok(await page.locator('#b-play-m').isVisible(), 'o botão do mini player não aparece');
  await shot('10-celular-inicio');
});

await step('um toque na música já toca', async () => {
  await homeCard('Maré Mansa').locator('.c-t').tap();
  await page.waitForSelector('.hero h1:text-is("Maré Mansa")');
  await page.locator('#tracklist .tr').first().tap({ position: { x: 60, y: 16 } });
  await playingTitle('Ondas Lentas');
  ok((await page.textContent('#bar-title')) === 'Ondas Lentas', 'o mini player não mostrou a música');
  await shot('11-celular-album');
});

await step('tocando agora em tela cheia', async () => {
  await page.locator('#bar-title').tap();
  await page.waitForSelector('#np:not([hidden])');
  await page.waitForTimeout(500);
  await shot('12-celular-tocando-agora');
  await page.locator('#np [data-act="close-np"]').tap();
  await until(() => document.querySelector('#np').hidden);
});

await step('busca no celular', async () => {
  await page.locator('.tabs [data-nav="busca"]').tap();
  await page.waitForSelector('#q2');
  await page.locator('#q2').fill('lume');
  await until(() => (document.querySelector('#results .best') || { textContent: '' }).textContent.includes('Lume'), null, 5000);
  await shot('13-celular-busca');
});

await step('biblioteca no celular', async () => {
  await page.locator('.tabs [data-nav="biblioteca"]').tap();
  await page.waitForSelector('.lib-list');
  await shot('14-celular-biblioteca');
});

await step('retrospectiva no celular: aba acesa e dica que fica com o toque', async () => {
  await seedListens();
  await page.locator('.lib .start', { hasText: 'Retrospectiva' }).tap();
  await page.waitForSelector('.r-hero');
  ok((await page.locator('.tabs [data-nav="biblioteca"].on').count()) === 1, 'a aba Biblioteca devia ficar acesa');
  ok((await page.$$eval('.r-stats .stat', (s) => new Set(s.map((x) => x.getBoundingClientRect().left)).size)) === 2, 'os números deviam ficar em 2 colunas');
  await shot('15-celular-retrospectiva');
  const col = page.locator('.viz[data-k="week"] .viz-col').nth(2);
  await col.scrollIntoViewIfNeeded();
  await col.tap();
  const tip = page.locator('.viz[data-k="week"] .viz-tip');
  await page.waitForTimeout(400);
  ok(await tip.isVisible(), 'a dica devia continuar depois do toque');
  await page.locator('.viz[data-k="week"] .viz-cap').tap();
  await tip.waitFor({ state: 'hidden' });
});
await page.context().close();

/* =================== tema claro e tela média =================== */
console.log('\nTema claro e tela média');
await open({ colorScheme: 'light' });
await step('tema claro', async () => {
  await shot('20-claro-inicio');
  await homeCard('Órbita Baixa').locator('.c-t').click();
  await page.waitForSelector('.hero h1:text-is("Órbita Baixa")');
  await page.click('.actions [data-act="play"]');
  await playingTitle('Satélite');
  await page.waitForTimeout(300);
  await shot('21-claro-album');
  await blur();
  await page.keyboard.press('f');
  await page.waitForSelector('#np:not([hidden])');
  await page.waitForTimeout(500);
  await shot('22-claro-tocando-agora');
  await page.keyboard.press('Escape');
  await seedListens();
  await page.click('.side [data-nav="retrospectiva"]');
  await page.waitForSelector('.r-hero');
  await shot('25-claro-retrospectiva');
});
await page.context().close();

await open({ viewport: { width: 860, height: 760 }, colorScheme: 'light' });
await step('barra lateral só com ícones (860 px)', async () => {
  ok(!(await page.locator('.side .label').first().isVisible()), 'os rótulos da barra lateral deviam sumir');
  await shot('23-claro-860');
  await page.click('.side [data-nav="musicas"]');
  await page.waitForSelector('#tracklist .tr');
  await shot('24-claro-860-musicas');
});
await page.context().close();

/* =================== correções da segunda revisão =================== */
console.log('\nCorreções da revisão (teclado, listas, player, importação)');
await open();

await step('Shift+F10 abre o menu da música com o foco dentro dele', async () => {
  await homeCard('Janela Aberta').locator('.c-t').click();
  await page.waitForSelector('.hero h1:text-is("Janela Aberta")');
  await page.locator('#tracklist .tr').nth(1).focus();
  await page.keyboard.press('Shift+F10');
  await page.waitForSelector('#layer .menu');
  ok(await js(() => !!document.activeElement.closest('#layer .menu')), 'o foco ficou fora do menu');
  const a = await js(() => document.activeElement.textContent.trim());
  await page.keyboard.press('ArrowDown');
  const b = await js(() => document.activeElement.textContent.trim());
  ok(a && b && a !== b, `a seta não andou no menu (${a} → ${b})`);
  await page.keyboard.press('Escape');
  await until(() => !document.querySelector('#layer .menu'));
});

await step('Home e PageUp num álbum de dois discos vão para a primeira música', async () => {
  await js(() => {
    const ts = [...V.lib.tracks.values()].filter((t) => t.album === 'Janela Aberta').sort((a, b) => a.track - b.track);
    ts.forEach((t, i) => (t.disc = i < 2 ? 1 : 2));
    V.lib.changed();
  });
  await page.waitForSelector('#tracklist .disc-h');
  for (const key of ['Home', 'PageUp']) {
    await page.locator('#tracklist .tr').last().focus();
    await page.keyboard.press(key);
    const k = await js(() => document.activeElement.matches('#tracklist .tr') && document.activeElement.dataset.k);
    ok(k === '1', `${key} deixou o foco em ${k}`);
  }
});

await step('Alt+↓ três vezes seguidas leva a música três posições abaixo', async () => {
  const ids = await js(() => {
    const ids = [...V.lib.albums.values()].flatMap((a) => a.tracks).slice(0, 5);
    V.lib.createPlaylist('Ordem', ids);
    return ids;
  });
  await page.click('#side-pls a:has-text("Ordem")');
  await page.waitForSelector('.hero h1:text-is("Ordem")');
  await page.locator('#tracklist .tr').first().click({ position: { x: 300, y: 14 } });
  for (let i = 0; i < 3; i++) await page.keyboard.press('Alt+ArrowDown');
  const want = [ids[1], ids[2], ids[3], ids[0], ids[4]];
  await until((w) => JSON.stringify([...V.lib.playlists.values()].find((p) => p.name === 'Ordem').ids) === w, JSON.stringify(want), 5000);
  ok(await js((id) => document.activeElement.dataset.id === id, ids[0]), 'o foco não acompanhou a música');
});

await step('Delete numa música da playlist deixa o foco na seguinte', async () => {
  const before = await plOrder('Ordem');
  await page.keyboard.press('Delete');
  await until(() => [...V.lib.playlists.values()].find((p) => p.name === 'Ordem').ids.length === 4);
  ok(await js((id) => document.activeElement.matches('#tracklist .tr') && document.activeElement.dataset.id === id, before[4]), 'o foco não foi para a música seguinte');
  await page.keyboard.press('Delete');
  await until(() => [...V.lib.playlists.values()].find((p) => p.name === 'Ordem').ids.length === 3);
});

await step('Tab chega às playlists da barra lateral e Enter abre a playlist', async () => {
  await page.click('.side [data-nav="inicio"]');
  await page.waitForSelector('.starts');
  await page.locator('.side a.side-h').focus();
  let inPls = false;
  for (let i = 0; i < 8 && !inPls; i++) {
    await page.keyboard.press('Tab');
    inPls = await js(() => !!document.activeElement.closest('#side-pls'));
  }
  ok(inPls, 'o Tab não chegou às playlists da barra lateral');
  await page.keyboard.press('Enter');
  await until(() => V.ui.route.v === 'playlist');
});

await step('Enter no artista da barra do player abre o artista', async () => {
  await js(() => {
    const t = [...V.lib.tracks.values()].find((x) => x.title === 'Bicicleta');
    V.player.playContext([t.id], 0, null);
  });
  await playingTitle('Bicicleta');
  await page.locator('#bar-sub a[data-go="artista"]').first().focus();
  await page.keyboard.press('Enter');
  await until(() => V.ui.route.v === 'artista');
});

await step('dois Voltar seguidos param na tela certa; mudar o endereço à mão ainda abre a tela', async () => {
  const s = await js(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const ar = [...V.lib.artists.values()][0].key;
    const out = [];
    for (const r of ['inicio', { v: 'artista', id: ar }, 'ajustes', { v: 'album', id: [...V.lib.albums.keys()][0] }]) (V.ui.go(r), await wait(60));
    V.ui.step(-1);
    V.ui.step(-1); // o aviso da primeira troca de endereço ainda não chegou
    await wait(300);
    out.push(V.ui.route.v, location.hash);
    V.ui.go({ v: 'album', id: [...V.lib.albums.keys()][0] });
    V.ui.go({ v: 'artista', id: ar });
    await wait(300);
    out.push(V.ui.route.v, location.hash);
    location.hash = '#albuns';
    await wait(300);
    out.push(V.ui.route.v);
    return out.join(' ');
  });
  ok(s === 'artista #artistas artista #artistas albuns', 'telas: ' + s);
});

await step('ReplayGain ilegível não quebra o volume', async () => {
  const v = await js(() => {
    const t = V.lib.tracks.get(V.player.current);
    t.rgTrack = NaN;
    t.rgAlbum = 'n/a';
    V.player.setRG(true);
    V.player.setVolume(0.5);
    const out = V.player.audio.volume;
    V.player.setRG(false);
    return out;
  });
  ok(Math.abs(v - 0.25) < 0.001, 'volume ' + v);
});

await step('o aleatório de uma tela só liga o modo; ▶ começa por qualquer uma, e a música escolhida toca ela mesma', async () => {
  const was = await js(() => {
    V.player.pause();
    V.player.setShuffle(false);
    V.ui.go({ v: 'playlist', id: V.lib.createPlaylist('Todas', [...V.lib.tracks.keys()]).id });
    return V.player.current;
  });
  await page.waitForSelector('.hero h1:text-is("Todas")');
  await page.click('#view .actions [data-act="shuffle-toggle"]');
  await page.waitForTimeout(600);
  const s = await js(() => ({ on: V.player.isPlaying(), cur: V.player.current, sh: V.player.shuffle, all: [...document.querySelectorAll('[data-act="shuffle-toggle"], #b-shuffle')].every((b) => b.getAttribute('aria-pressed') === 'true') }));
  ok(!s.on && s.cur === was && s.sh && s.all, 'ligar o aleatório não devia tocar nada, e todos os botões dele deviam acender: ' + JSON.stringify(s));
  // O botão da lista que toca pausa: para começar de novo, ela deixa de ser a que toca.
  const start = async () => {
    await js(() => ((V.player.ctx.src = null), V.emit('state')));
    await page.click('#view .actions [data-act="play"]');
  };
  const first = new Set();
  for (let i = 0; i < 12; i++) {
    await start();
    first.add(await js(() => V.player.current));
  }
  ok(first.size > 1, 'com o aleatório ligado, tocar começou 12 vezes pela mesma música');
  const row = page.locator('#tracklist .tr').nth(3);
  const id = await js(() => V.lib.playlistTracks(V.lib.playlists.get(V.ui.route.id))[3]);
  await dblRow(row);
  await until((id) => V.player.current === id, id);
  await page.click('#view .actions [data-act="shuffle-toggle"]');
  await start();
  ok(await js(() => !V.player.shuffle && V.player.current === V.lib.playlistTracks(V.lib.playlists.get(V.ui.route.id))[0]), 'desligado, devia começar pela primeira');
  await js(() => V.lib.deletePlaylist(V.ui.route.id));
});

await step('uma lista que não toca não troca o que está tocando', async () => {
  const r = await js(() => {
    const before = JSON.stringify(V.player.ctx.ids);
    const cur = V.player.current;
    const al = [...V.lib.albums.values()].find((a) => a.title === 'Órbita Baixa');
    for (const t of al.tracks.map((id) => V.lib.tracks.get(id))) {
      t.src = 'session';
      V.lib.session.delete(t.id);
    }
    V.player.playContext(al.tracks.slice(), 0, { type: 'album', id: al.id, name: al.title });
    return { ctx: JSON.stringify(V.player.ctx.ids) === before, cur: V.player.current === cur };
  });
  ok(r.ctx && r.cur, 'mudou o contexto ou a música: ' + JSON.stringify(r));
});

await step('lista desatualizada: o clique toca a música clicada', async () => {
  const want = await js(async () => {
    const al = [...V.lib.albums.values()].find((a) => a.title === 'Café Lunar');
    const ids = al.tracks.slice();
    await V.lib.removeTracks([ids[0]]); // a lista na tela ainda não se redesenhou
    V.player.playContext(ids, 1, { type: 'album', id: al.id, name: al.title });
    return ids[1];
  });
  await until((id) => V.player.current === id, want);
});

await step('remover a música enquanto ela carrega não deixa ela tocar', async () => {
  const r = await js(async () => {
    const get = V.lib.getFile;
    V.lib.getFile = async (...a) => (await new Promise((res) => setTimeout(res, 500)), get(...a));
    const t = [...V.lib.tracks.values()].find((x) => x.album === 'Maré Mansa');
    V.player.playContext([t.id], 0, null);
    await V.lib.removeTracks([t.id]);
    await new Promise((res) => setTimeout(res, 1500));
    V.lib.getFile = get;
    return { cur: V.player.current, playing: V.player.isPlaying(), loading: !!V.player.loading };
  });
  ok(r.cur == null && !r.playing && !r.loading, JSON.stringify(r));
});

await step('rolar a busca até o fim não quebra a lista de cima', async () => {
  // A lista "Músicas" (5 linhas) fica mais de 10 linhas acima da tela quando a página desce até o fim.
  await page.setViewportSize({ width: 1440, height: 520 });
  await page.fill('#q', 'a');
  await page.waitForSelector('#s-songs .tr');
  await page.waitForSelector('#s-more', { state: 'attached' });
  const before = errors.length;
  await js(() => (document.querySelector('#main').scrollTop = 1e6));
  await page.waitForSelector('#s-more .tr'); // as linhas de baixo só existem depois de rolar (lista virtual)
  await page.waitForTimeout(400);
  const far = await js(() => {
    const l = document.querySelector('#s-songs')._list;
    const r = l.body.getBoundingClientRect();
    return (document.querySelector('#main').getBoundingClientRect().top - r.top) / 56 - 10 > l.items.length;
  });
  ok(far, 'a página de busca não ficou longa o bastante para o teste');
  ok(errors.length === before, errors.slice(before).join(' | '));
  await js(() => (document.querySelector('#main').scrollTop = 0));
  await until(() => document.querySelectorAll('#s-songs .tr').length === 5, null, 5000);
  await page.fill('#q', '');
  await page.setViewportSize({ width: 1440, height: 900 });
});
await page.context().close();

if (FIX) {
  await step('música removida durante a importação não volta ao recarregar', async () => {
    await open();
    await slowTags(150);
    await page.setInputFiles('#in-folder', path.join(FIX, 'biblioteca'));
    await until(() => [...V.lib.tracks.values()].filter((t) => t.src === 'blob').length >= 3, null, 30000);
    const gone = await js(async () => {
      const ids = [...V.lib.tracks.values()].filter((t) => t.src === 'blob').map((t) => t.id);
      await V.lib.removeTracks(ids);
      return ids;
    });
    await until(() => !V.lib.importing, null, 60000);
    await page.reload();
    await page.waitForSelector('html.ready', { timeout: 20000 });
    const back = await js((g) => g.filter((id) => V.lib.tracks.has(id)).length, gone);
    ok(back === 0, `${back} de ${gone.length} músicas removidas voltaram`);
    await page.context().close();
  });

  await step('desvincular a pasta durante a leitura não deixa músicas para trás', async () => {
    await open({}, folderPicker);
    await fillFolder();
    await slowTags(150);
    await page.click('#add-btn');
    await menuClick('Adicionar pasta');
    await until(() => [...V.lib.tracks.values()].some((t) => t.src === 'handle'), null, 30000);
    await js(() => V.lib.unlinkRoot([...V.lib.roots.keys()][0]));
    await until(() => !V.lib.importing, null, 30000);
    await page.waitForTimeout(500);
    const left = await js(() => ({ handle: [...V.lib.tracks.values()].filter((t) => t.src === 'handle').length, roots: V.lib.roots.size }));
    ok(left.handle === 0 && left.roots === 0, 'sobrou ' + JSON.stringify(left));
    await page.reload();
    await page.waitForSelector('html.ready', { timeout: 20000 });
    ok((await js(() => [...V.lib.tracks.values()].filter((t) => t.src === 'handle').length)) === 0, 'músicas da pasta voltaram ao recarregar');
    await page.context().close();
  });
}

/* =================== app instalável (PWA) =================== */
console.log('\nApp instalável (celular e computador)');
const SHELL = JSON.parse(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').match(/const SHELL = (\[[\s\S]*?\]);/)[1]);
const BASE = URL_APP.replace(/index\.html$/, '');
const watch = (p) => {
  p.on('console', (m) => m.type() === 'error' && errors.push(`[console] ${m.text()}`));
  p.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  return p;
};

await step('a lista de arquivos do service worker tem todos os arquivos do app', async () => {
  const disco = ['index.html', 'manifest.json'];
  for (const dir of ['css', 'js', 'fonts', 'icons']) for (const f of fs.readdirSync(path.join(ROOT, dir))) if (!f.endsWith('.txt')) disco.push(`${dir}/${f}`);
  const falta = disco.filter((f) => !SHELL.includes(f));
  const sobra = SHELL.filter((f) => !fs.existsSync(path.join(ROOT, f)));
  ok(!falta.length && !sobra.length, `faltam em SHELL: ${falta.join(', ') || '-'}; não existem: ${sobra.join(', ') || '-'}`);
  const scripts = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].map((m) => m[1]);
  ok(scripts.length > 10 && scripts.every((x) => SHELL.includes(x)), 'há script do index.html fora de SHELL');
});

// Perfil de verdade (não anônimo): é nele que o Chrome avalia se o app pode ser instalado.
let pctx = null;
await step('o Chrome considera o app instalável (manifesto e ícones sem erros)', async () => {
  pctx = await pw.chromium.launchPersistentContext(fs.mkdtempSync(path.join(TMP, 'perfil-')), { viewport: { width: 1280, height: 800 }, colorScheme: 'dark', env: { ...process.env, ...utf8 } });
  page = watch(pctx.pages()[0] || (await pctx.newPage()));
  await page.goto(URL_APP);
  await page.waitForSelector('html.ready', { timeout: 20000 });
  await until(() => !!navigator.serviceWorker.controller, null, 15000);
  const cdp = await pctx.newCDPSession(page);
  const inst = await cdp.send('Page.getInstallabilityErrors');
  ok(!inst.installabilityErrors.length, 'erros de instalação: ' + JSON.stringify(inst.installabilityErrors));
  const man = await cdp.send('Page.getAppManifest');
  ok(!man.errors.length, 'erros no manifesto: ' + JSON.stringify(man.errors));
  const m = JSON.parse(man.data);
  ok(m.name === 'Trilha' && m.short_name === 'Trilha' && m.display === 'standalone' && m.start_url === './' && m.scope === './', 'nome, modo de janela ou endereços do manifesto');
  ok(m.file_handlers && m.file_handlers[0].accept['audio/flac'] && m.launch_handler.client_mode === 'focus-existing', 'abrir arquivos ou janela única fora do manifesto');
  ok(['any', 'maskable'].every((k) => ['192x192', '512x512'].every((sz) => m.icons.some((i) => i.purpose === k && i.sizes === sz))), 'faltam ícones 192 e 512 (normal e maskable)');
  const ruins = await js(async (icons) => {
    const out = [];
    for (const i of icons) {
      const r = await fetch(i.src);
      const b = r.ok ? await createImageBitmap(await r.blob()) : null;
      if (!b || `${b.width}x${b.height}` !== i.sizes) out.push(i.src);
    }
    return out;
  }, [...m.icons, ...m.shortcuts.flatMap((x) => x.icons || [])]);
  ok(!ruins.length, 'ícones que não abrem ou com tamanho errado: ' + ruins.join(', '));
});

await step('o service worker guarda todos os arquivos do app', async () => {
  const keys = await js(async () => (await (await caches.open('vitrola')).keys()).map((r) => new URL(r.url).pathname.slice(1)));
  const falta = SHELL.filter((f) => !keys.includes(f));
  ok(!falta.length, 'fora do cache: ' + falta.join(', '));
});

await step('sem internet o app abre, com a biblioteca, a fonte e os atalhos', async () => {
  await pctx.setOffline(true);
  try {
    await page.reload();
    await page.waitForSelector('html.ready', { timeout: 20000 });
    ok((await js(() => V.lib.tracks.size)) === 15, 'a biblioteca não abriu sem internet');
    ok(await js(async () => (await document.fonts.load('700 16px Figtree')).length > 0), 'a fonte não carregou sem internet');
    await page.goto(BASE + '#retrospectiva');
    await page.waitForSelector('html.ready', { timeout: 20000 });
    ok((await js(() => V.ui.route.v)) === 'retrospectiva', 'o atalho da Retrospectiva não abriu sem internet');
  } finally {
    await pctx.setOffline(false);
  }
});

await step('com internet vale a versão do servidor; sem resposta em 4 s, entra a cópia guardada', async () => {
  const get = () => js(async () => (await fetch('__teste.txt')).text());
  const a = await get();
  const b = await get();
  ok(+b === +a + 1, `a segunda leitura devia vir do servidor (${a} → ${b})`);
  await pctx.setOffline(true);
  const c = await get().finally(() => pctx.setOffline(false));
  ok(c === b, `sem internet devia vir a última cópia (${b}), veio ${c}`);
  TESTE.lento = 6000;
  const t0 = Date.now();
  const d = await get().finally(() => (TESTE.lento = 0));
  const ms = Date.now() - t0;
  ok(d === b && ms >= 3500 && ms < 5800, `servidor lento: veio ${d} em ${ms} ms`);
});

await step('numa subpasta de um servidor que troca /index.html por /, o app abre sem internet depois da primeira visita', async () => {
  // A primeira visita não passa pelo service worker; sem internet, a página sai da cópia do
  // index.html, que veio de um redirecionamento. O navegador recusa uma resposta assim ao abrir uma
  // página, e o app não abria (net::ERR_FAILED).
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const p = watch(await ctx.newPage());
    await p.goto(BASE + '__redir/');
    await p.waitForSelector('html.ready', { timeout: 20000 });
    await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 15000 });
    const copia = await p.evaluate(async () => {
      const r = await caches.match('index.html');
      return r ? r.redirected : 'sem cópia';
    });
    ok(copia === true, `o servidor do teste devia redirecionar o index.html (cópia: ${copia})`);
    await ctx.setOffline(true);
    const q = watch(await ctx.newPage());
    await q.goto(BASE + '__redir/');
    await q.waitForSelector('html.ready', { timeout: 20000 });
    ok((await q.evaluate(() => V.lib.tracks.size)) === 15, 'a biblioteca de exemplo não abriu sem internet');
  } finally {
    await ctx.close();
  }
});

await step('convite de instalação: Ajustes mostra o botão, que chama o navegador', async () => {
  // O Chrome só manda o convite de verdade depois de algum uso da página; aqui ele é simulado.
  await js(() => V.ui.openSetting('desk'));
  await page.waitForSelector('#pwa-body', { state: 'attached' });
  await js(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = async () => (window.__pediu = true);
    e.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
    dispatchEvent(e);
  });
  await page.click('.set-list [data-id=about]');
  await page.click('#desk-set [data-act="pwa-install"]');
  await until(() => window.__pediu === true, null, 3000);
  await js(() => dispatchEvent(new Event('appinstalled')));
  await toastHas('Trilha instalada');
  ok((await page.locator('#pwa-body').innerText()).includes('Trilha instalada'), 'Ajustes não mostrou que o app foi instalado');
});

await step('atalho do ícone com a janela já aberta muda de tela', async () => {
  await js(() => V.ui.go('inicio'));
  await js(() => V.pwa.launch({ targetURL: location.origin + '/#curtidas' }));
  await until(() => V.ui.route.v === 'curtidas', null, 3000);
});

await step('músicas abertas pelo sistema ("Abrir com → Trilha") entram na biblioteca e tocam em ordem', async () => {
  const r = await js(async () => {
    // WAV mínimo (silêncio), com o nome que o sistema mandaria
    const wav = (secs) => {
      const rate = 8000;
      const n = secs * rate;
      const v = new DataView(new ArrayBuffer(44 + n * 2));
      const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
      v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
      return v.buffer;
    };
    const files = ['Primeira Aberta.wav', 'Segunda Aberta.wav'].map((name, i) => new File([wav(2 + i)], name, { type: 'audio/wav', lastModified: 1700000000000 + i }));
    await V.pwa.launch({ files: files.map((f) => ({ kind: 'file', getFile: async () => f })) });
    const t = V.lib.tracks.get(V.player.current);
    return { title: t && t.title, src: t && t.src, ctx: V.player.ctx ? V.player.ctx.ids.map((id) => V.lib.tracks.get(id).title) : null };
  });
  ok(r.title === 'Primeira Aberta' && r.src === 'blob', 'tocando: ' + JSON.stringify(r));
  ok(JSON.stringify(r.ctx) === '["Primeira Aberta","Segunda Aberta"]', 'ordem: ' + JSON.stringify(r.ctx));
  await page.reload();
  await page.waitForSelector('html.ready', { timeout: 20000 });
  ok((await js(() => [...V.lib.tracks.values()].filter((t) => /Aberta$/.test(t.title) && t.src === 'blob').length)) === 2, 'as músicas abertas não ficaram guardadas');
});
if (pctx) await pctx.close();

await step('no iPhone, Ajustes explica como pôr na Tela de Início', async () => {
  await open({ ...pw.devices['iPhone 13'], colorScheme: 'light' });
  await js(() => V.ui.go('ajustes'));
  await page.click('.set-list [data-id=about]');
  await page.waitForSelector('#desk-set:not([hidden]) #pwa-body');
  const t = await page.locator('#pwa-body').innerText();
  ok(t.includes('Adicionar à Tela de Início') && t.includes('tela bloqueia') && t.includes('não vê as músicas adicionadas nesta aba'), t);
  await shot('26-iphone-ajustes-app');
  await page.context().close();
});

await step('no app instalado, Ajustes diz que você está nele; a tela cheia comum não conta', async () => {
  // A janela de app instalado é simulada pelo display-mode; F11 numa aba comum vira "fullscreen".
  // (texto, e não função: o script de início roda na página, sem acesso às variáveis daqui)
  const modo = (m) => ({
    content: `(() => {
      const mm = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q.includes('display-mode: ${m}') ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q));
    })();`,
  });
  await open({}, modo('standalone'));
  await js(() => V.ui.go('ajustes'));
  await page.click('.set-list [data-id=about]');
  await page.waitForSelector('#desk-set:not([hidden]) #pwa-body');
  const t = await page.locator('#pwa-body').innerText();
  ok(t.includes('Você está no app instalado') && t.includes('Abrir com'), t);
  await page.context().close();
  await open({}, modo('fullscreen'));
  await js(() => V.ui.openSetting('desk'));
  await page.waitForSelector('#pwa-body', { state: 'attached' });
  await page.waitForTimeout(300);
  ok(!(await page.locator('#pwa-body').innerText()).includes('Você está no app'), 'tela cheia numa aba comum foi tratada como app instalado');
  await page.context().close();
});

await step('como arquivo local ou dentro de um iframe, o service worker não liga', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  page = watch(await ctx.newPage());
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForSelector('html.ready', { timeout: 20000 });
  const local = await js(async () => ({ usable: V.pwa.usable, regs: await navigator.serviceWorker?.getRegistrations().then((r) => r.length, () => 0) }));
  ok(!local.usable && !local.regs, 'arquivo local: ' + JSON.stringify(local));
  await page.goto(BASE + '__iframe.html');
  const frame = await (await page.waitForSelector('iframe')).contentFrame();
  await frame.waitForSelector('html.ready', { timeout: 20000 });
  await page.waitForTimeout(1500);
  const dentro = await frame.evaluate(async () => ({ usable: V.pwa.usable, regs: (await navigator.serviceWorker.getRegistrations()).length }));
  ok(!dentro.usable && !dentro.regs, 'iframe: ' + JSON.stringify(dentro));
  await ctx.close();
});

/* =================== vários artistas num campo só =================== */
console.log('\nVários artistas num campo só ("A; B")');
// WAV de silêncio com uma tag ID3v2.3 dentro (chunk "id3 "), em texto ISO-8859-1.
function wavID3(frames) {
  const rate = 8000;
  const n = rate;
  const fr = Buffer.concat(
    Object.entries(frames).map(([id, text]) => {
      const data = Buffer.concat([Buffer.from([0]), Buffer.from(text, 'latin1')]);
      const h = Buffer.alloc(10);
      h.write(id, 0, 'latin1');
      h.writeUInt32BE(data.length, 4);
      return Buffer.concat([h, data]);
    })
  );
  const head = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, (fr.length >> 21) & 0x7f, (fr.length >> 14) & 0x7f, (fr.length >> 7) & 0x7f, fr.length & 0x7f]);
  const tag = Buffer.concat([head, fr, Buffer.alloc((head.length + fr.length) & 1)]);
  const chunk = (id, body, size = body.length) => {
    const h = Buffer.alloc(8);
    h.write(id, 0, 'latin1');
    h.writeUInt32LE(size, 4);
    return Buffer.concat([h, body]);
  };
  const fmt = Buffer.alloc(16);
  fmt.writeUInt16LE(1, 0); fmt.writeUInt16LE(1, 2); fmt.writeUInt32LE(rate, 4); fmt.writeUInt32LE(rate * 2, 8); fmt.writeUInt16LE(2, 12); fmt.writeUInt16LE(16, 14);
  const body = Buffer.concat([Buffer.from('WAVE', 'latin1'), chunk('fmt ', fmt), chunk('data', Buffer.alloc(n * 2)), chunk('id3 ', tag)]);
  return chunk('RIFF', body);
}

await step('artistas separados como no Spotify ("A; B", "A / B", participação no título; "&" de dupla fica)', async () => {
  await open();
  const f = (name, title, artist, album, track) => ({ name, mimeType: 'audio/wav', buffer: wavID3({ TIT2: title, TPE1: artist, TPE2: artist, TALB: album, TRCK: String(track) }) });
  // Arquivos soltos, sem pasta; o "artista do álbum" repete os artistas de cada faixa, como fazem
  // alguns baixadores de música.
  await page.setInputFiles('#in-files', [
    f('Junto.wav', 'Junto', 'Banda Nova; Convidado X', 'Disco Novo', 1),
    f('Sozinha.wav', 'Sozinha', 'Banda Nova', 'Disco Novo', 2),
    f('Trio.wav', 'Trio', 'Banda Nova;Convidada Y; Convidado X', 'Disco Novo', 3),
    f('Dueto.wav', 'Dueto', 'Dupla A / Dupla B', 'Encontro', 1),
    f('Visita.wav', 'Visita (feat. Convidada Y)', 'Banda Nova', 'Disco Novo', 4),
    f('Nos.wav', 'Nós', 'Ana & Bia', 'Só Nós', 1),
  ]);
  const titles = ['Junto', 'Sozinha', 'Trio', 'Dueto', 'Visita (feat. Convidada Y)', 'Nós'];
  await until((all) => !V.lib.importing && all.every((t) => [...V.lib.tracks.values()].some((x) => x.title === t)), titles, 20000);
  const r = await js(() => {
    const al = (t) => [...V.lib.albums.values()].filter((a) => a.title === t).map((a) => [a.artist, a.tracks.length]);
    const ar = (n) => {
      const x = [...V.lib.artists.values()].find((y) => y.name === n);
      return x ? [x.albums.length, x.tracks.length] : null;
    };
    return {
      disco: al('Disco Novo'), encontro: al('Encontro'),
      juntos: [...V.lib.artists.values()].map((x) => x.name).filter((n) => /;|\s\/\s/.test(n)),
      banda: ar('Banda Nova'), x: ar('Convidado X'), y: ar('Convidada Y'), a: ar('Dupla A'), b: ar('Dupla B'), duo: ar('Ana & Bia'),
      junto: [...V.lib.tracks.values()].find((t) => t.title === 'Junto').artists,
    };
  });
  const want = { disco: [['Banda Nova', 4]], encontro: [['Dupla A, Dupla B', 1]], juntos: [], banda: [1, 4], x: [0, 2], y: [0, 2], a: [1, 1], b: [1, 1], duo: [1, 1], junto: ['Banda Nova', 'Convidado X'] };
  ok(JSON.stringify(r) === JSON.stringify(want), 'obtido ' + JSON.stringify(r));
  // Na tela: nenhum cartão de artista com ";", e cada nome do álbum leva ao seu artista.
  await page.click('.side [data-nav="artistas"]');
  await page.waitForSelector('#view .card');
  ok((await page.locator('#view .card .c-t', { hasText: ';' }).count()) === 0, 'cartão de artista com ";"');
  await page.click('.side [data-nav="albuns"]');
  await page.locator('#view .card', { hasText: 'Encontro' }).locator('.c-link').first().click();
  await page.waitForSelector('.hero h1:text-is("Encontro")');
  const nomes = await page.locator('.hero .meta button[data-go="artista"]').allInnerTexts();
  ok(nomes.join('|') === 'Dupla A|Dupla B', 'nomes do álbum: ' + nomes.join('|'));
  await page.locator('.hero .meta button', { hasText: 'Dupla B' }).click();
  await page.waitForSelector('.hero h1:text-is("Dupla B")');
  ok((await page.locator('#view .card', { hasText: 'Encontro' }).count()) === 1, 'o álbum devia aparecer na página de Dupla B');
  await shot('27-artistas-separados');
});

await step('música com vários artistas: "Ir para o artista" abre a lista deles; com um só, vai direto', async () => {
  await page.click('.side [data-nav="albuns"]');
  await page.locator('#view .card', { hasText: 'Disco Novo' }).locator('.c-link').first().click();
  await page.waitForSelector('.hero h1:text-is("Disco Novo")');
  const menuDe = async (title) => {
    const row = page.locator('#tracklist .tr', { hasText: title });
    await row.hover();
    await row.locator('.mo').click();
    await menuClick('Ir para o artista');
  };
  await menuDe('Junto');
  const nomes = (await page.locator('#layer .menu button').allInnerTexts()).map((x) => x.trim());
  ok(nomes.join('|') === 'Voltar|Banda Nova|Convidado X', 'submenu: ' + nomes.join('|'));
  await menuClick('Convidado X');
  await page.waitForSelector('.hero h1:text-is("Convidado X")');
  await page.click('#back');
  await page.waitForSelector('.hero h1:text-is("Disco Novo")');
  await menuDe('Sozinha');
  await page.waitForSelector('.hero h1:text-is("Banda Nova")');
  ok(!(await page.locator('#layer .menu').count()), 'o menu devia fechar');
});

await step('biblioteca guardada antes da correção ("A; B" num nome só) se arruma ao abrir', async () => {
  await js(async () => {
    const t = [...V.lib.tracks.values()].find((x) => x.title === 'Sozinha');
    await V.store.put('tracks', { ...t, artists: ['Banda Nova; Convidada Y; Outra Pessoa'] });
  });
  await page.reload();
  await page.waitForSelector('html.ready', { timeout: 20000 });
  const r = await js(() => ({
    artists: [...V.lib.tracks.values()].find((x) => x.title === 'Sozinha').artists,
    juntos: [...V.lib.artists.values()].map((x) => x.name).filter((n) => n.includes(';')),
    outra: [...V.lib.artists.values()].some((x) => x.name === 'Outra Pessoa'),
  }));
  ok(JSON.stringify(r) === JSON.stringify({ artists: ['Banda Nova', 'Convidada Y', 'Outra Pessoa'], juntos: [], outra: true }), 'obtido ' + JSON.stringify(r));
});

await step('música lida antes da 1.3.1 numa pasta "Álbum - Artista" repetida se arruma ao abrir', async () => {
  await js(async () => {
    const t = [...V.lib.tracks.values()].find((x) => x.title === 'Sozinha');
    const path = 'Música/Jade - Yelva/Jade - Yelva/Yelva - Terra, Vento & Calmaria.mp3';
    await V.store.put('tracks', { ...t, id: 't-yelva-velha', path, name: path.split('/').pop(), title: 'Yelva - Terra, Vento & Calmaria', artists: ['Jade - Yelva'], album: 'Jade - Yelva', albumArtist: '' });
    await V.store.del('kv', 'pathRules');
  });
  await page.reload();
  await page.waitForSelector('html.ready', { timeout: 20000 });
  for (let i = 0; i < 50 && (await js(() => V.store.kv('pathRules', 0))) !== 2; i++) await page.waitForTimeout(100);
  const r = await js(async () => {
    const t = V.lib.tracks.get('t-yelva-velha');
    const db = await V.store.get('tracks', 't-yelva-velha');
    return { mem: [t.title, t.artists, t.album], db: [db.title, db.artists, db.album], marca: await V.store.kv('pathRules', 0), velho: [...V.lib.artists.values()].some((a) => /jade/i.test(a.name)) };
  });
  const certo = ['Terra, Vento & Calmaria', ['Yelva'], 'Jade'];
  ok(JSON.stringify(r) === JSON.stringify({ mem: certo, db: certo, marca: 2, velho: false }), 'obtido ' + JSON.stringify(r));
});

await step('trocar de tela pelo teclado põe o foco no título, sem contorno nele', async () => {
  await page.keyboard.press('Tab');
  await page.focus('.side [data-nav="albuns"]');
  await page.keyboard.press('Enter');
  await until(() => document.activeElement && document.activeElement.matches('#view h1'), null, 5000);
  const r = await js(() => {
    const h = document.activeElement;
    return { visivel: h.matches(':focus-visible'), contorno: getComputedStyle(h).outlineStyle };
  });
  ok(r.contorno === 'none', 'o título ficou com contorno: ' + JSON.stringify(r));
  await page.context().close();
});

/* =================== fotos e capas (Deezer simulado) =================== */
console.log('\nFotos e capas (Deezer simulado)');
// PNG de uma cor só: as imagens simuladas do Deezer e a imagem "do computador".
function png(w, h, [r, g, b]) {
  const T = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const x of buf) c = T[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // 8 bits por canal
  ihdr[9] = 2; // RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => [r, g, b]).flat())]);
  const raw = Buffer.concat(Array.from({ length: h }, () => row));
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
// Respostas no formato do Deezer. O app pede por JSONP (&output=jsonp&callback=...), de dentro de
// um iframe isolado; o Playwright responde a esses pedidos também.
const hex32 = (n) => n.toString(16).padStart(32, '0');
const dz = (kind, n, size) => `https://e-cdns-images.dzcdn.net/images/${kind}/${hex32(n)}/${size}x${size}-000000-80-0-0.jpg`;
const dzArtist = (id, name) => ({ id, name, type: 'artist', nb_fan: id * 1000, picture_big: dz('artist', id, 500), picture_xl: dz('artist', id, 1000) });
const dzAlbum = (id, title, ar) => ({ id, title, type: 'album', record_type: 'album', cover_big: dz('cover', id, 500), cover_xl: dz('cover', id, 1000), artist: ar });
function dzAnswer(url) {
  const x = new URL(url);
  const p = x.pathname.slice(1);
  const q = x.searchParams.get('q') || '';
  const yelva = dzArtist(100, 'YELVA');
  if (p === 'search' && /^Yelva brilho$/i.test(q)) return { data: [{ type: 'track', id: 11, title: 'Brilho', artist: yelva, album: dzAlbum(500, 'Jade', yelva) }] };
  if (p === 'search/album' && /^Yelva jade$/i.test(q)) return { data: [dzAlbum(500, 'Jade', yelva)] };
  if (p === 'search/artist') return { data: [dzArtist(700, 'Opção Um'), dzArtist(701, 'Opção Dois')] };
  return { data: [] };
}
async function fakeDeezer(ctx, images = true) {
  const log = { api: [], img: 0, imgs: [] };
  await ctx.route('https://api.deezer.com/**', (route) => {
    const url = route.request().url();
    log.api.push(url);
    const cb = new URL(url).searchParams.get('callback') || 'cb';
    return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: `${cb}(${JSON.stringify(dzAnswer(url))})` });
  });
  await ctx.route(/^https:\/\/[^/]+\.dzcdn\.net\//, (route) => {
    log.img++;
    log.imgs.push(route.request().url());
    // Com CORS, como o servidor de imagens do Deezer: o app baixa a imagem e guarda uma cópia. Cada
    // imagem tem uma cor (a foto de Yelva, id 100, é [40, 120, 200]): imagens iguais dariam uma cópia só.
    const id = parseInt((route.request().url().match(/\/images\/\w+\/([0-9a-f]{32})\//) || [])[1] || '0', 16);
    const cor = id === 100 ? [40, 120, 200] : [(id * 53) % 256, (id * 97) % 256, (id * 29) % 256];
    return images ? route.fulfill({ status: 200, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: png(8, 8, cor) }) : route.abort();
  });
  return log;
}
const artLib = (f) => [f('Brilho.wav', 'Brilho', 'Yelva', 'Jade', 1), f('Faroeste.wav', 'Faroeste', 'Carpinteiro', 'Duna', 1)];
const wavFile = (name, title, artist, album, track) => ({ name, mimeType: 'audio/wav', buffer: wavID3({ TIT2: title, TPE1: artist, TALB: album, TRCK: String(track) }) });
const cardImg = (name) => js((n) => {
  const c = [...document.querySelectorAll('#view .card')].find((x) => x.querySelector('.c-t').textContent === n);
  const i = c && c.querySelector('.cover');
  return i ? (i.tagName === 'IMG' ? i.getAttribute('src') : 'ph') : null;
}, name);
// Espera o cartão mostrar a cópia guardada no aparelho da imagem escolhida (kind 'r' ou 'a', chave).
const showsCopy = (name, kind, key, ms = 10000) =>
  until(([n, k, key]) => {
    const e = V.lib.art[k].get(key === null ? [...V.lib.albums.values()].find((a) => a.title === n).id : key);
    const c = [...document.querySelectorAll('#view .card')].find((x) => x.querySelector('.c-t').textContent === n);
    const i = c && c.querySelector('img.cover');
    return !!(e && e.cover && V.lib.covers.has(e.cover) && i && i.getAttribute('src') === V.lib.coverURL(e.cover));
  }, [name, kind, key], ms);
let dzLog = null;

await step('fotos e capas: o aviso em Artistas liga a busca, e as fotos e capas aparecem', async () => {
  await open();
  dzLog = await fakeDeezer(page.context());
  await page.click('.side [data-nav="artistas"]');
  await page.waitForSelector('#view .card');
  ok(!(await page.locator('#art-offer').count()), 'só com os exemplos não devia oferecer a busca');
  await page.setInputFiles('#in-files', artLib(wavFile));
  await until(() => !V.lib.importing && ['Brilho', 'Faroeste'].every((t) => [...V.lib.tracks.values()].some((x) => x.title === t)), null, 20000);
  await page.waitForSelector('#art-offer');
  ok(!dzLog.api.length, 'pediu ao Deezer antes de a pessoa ligar');
  await shot('28-fotos-aviso');
  await page.click('#art-offer [data-act="art-yes"]');
  await toastHas('Buscando fotos');
  await until(() => !document.querySelector('#art-offer') && document.activeElement && document.activeElement.matches('#view h1'), null, 5000);
  await until(() => !V.art.running && V.lib.art.r.size >= 2, null, 20000);
  await showsCopy('Yelva', 'r', 'yelva');
  const r = await js(async () => ({
    settings: await V.store.kv('settings', {}),
    yelva: V.lib.art.r.get('yelva'),
    carpinteiro: V.lib.art.r.get('carpinteiro'),
    jade: V.lib.art.a.get([...V.lib.albums.values()].find((a) => a.title === 'Jade').id),
    demo: [...V.lib.art.r.keys()].filter((k) => !['yelva', 'carpinteiro'].includes(k)),
  }));
  ok(r.settings.webArt === true, 'a escolha não foi gravada: ' + JSON.stringify(r.settings));
  ok(r.yelva && r.yelva.how === 'musica' && r.yelva.by === 'auto' && r.yelva.ref === 100, 'Yelva: ' + JSON.stringify(r.yelva));
  ok(r.carpinteiro && r.carpinteiro.none, 'Carpinteiro devia ficar sem foto: ' + JSON.stringify(r.carpinteiro));
  ok(r.jade && r.jade.how === 'album' && r.jade.ref === 500, 'capa de Jade: ' + JSON.stringify(r.jade));
  // A foto é baixada (a de 500 px) e guardada no aparelho, com a cor dela para o fundo da página.
  const copia = await js(async () => {
    const e = V.lib.art.r.get('yelva');
    return { cor: V.lib.coverColor(e.cover), banco: !!(await V.store.get('covers', e.cover)), gravada: (await V.store.get('kv', 'arte:r:yelva')).v.cover === e.cover };
  });
  ok(JSON.stringify(copia) === JSON.stringify({ cor: [40, 120, 200], banco: true, gravada: true }), 'cópia da foto: ' + JSON.stringify(copia));
  ok(dzLog.imgs.includes(dz('artist', 100, 500)), 'a foto do artista devia ser baixada na versão de 500 px');
  ok(!r.demo.length, 'procurou artistas de exemplo: ' + r.demo.join(', '));
  ok(dzLog.api.every((u) => u.startsWith('https://api.deezer.com/') && u.includes('output=jsonp')), 'pedido estranho: ' + dzLog.api.join(' '));
  await page.click('.side [data-nav="albuns"]');
  await page.waitForSelector('#view .card');
  await showsCopy('Jade', 'a', null);
  ok(dzLog.imgs.includes(dz('cover', 500, 1000)), 'a capa do álbum devia ser baixada na versão de 1000 px');
  await page.click('.side [data-nav="artistas"]');
  await page.waitForSelector('#view .card');
  await shot('29-fotos-artistas');
});

await step('fotos e capas: "Trocar foto…" busca, escolhe, e a escolha fica mesmo com a busca desligada', async () => {
  await page.locator('#view .card', { hasText: 'Carpinteiro' }).locator('.c-t').click({ button: 'right' });
  await menuClick('Trocar foto…');
  await page.waitForSelector('.dlg .pick');
  ok((await page.locator('.dlg #pick-q').inputValue()) === 'Carpinteiro', 'a busca devia começar pelo nome do artista');
  ok((await page.locator('.dlg .pick').count()) === 2, 'esperava 2 resultados');
  await shot('30-fotos-escolha');
  await page.locator('.dlg .pick', { hasText: 'Opção Dois' }).click();
  await toastHas('Foto trocada');
  const e = await js(() => V.lib.art.r.get('carpinteiro'));
  ok(e && e.by === 'manual' && e.ref === 701 && e.how === 'escolha', 'escolha: ' + JSON.stringify(e));
  await showsCopy('Carpinteiro', 'r', 'carpinteiro');
  const escolhida = await js(() => V.lib.art.r.get('carpinteiro').cover);
  // Desligar a busca tira a foto achada sozinha (Yelva) e deixa a escolhida (Carpinteiro).
  await page.click('.side [data-nav="ajustes"]');
  await page.click('.set-list [data-id=art]');
  await page.waitForSelector('#art-set [data-act="toggle-art"][aria-checked="true"]');
  await page.click('#art-set [data-act="toggle-art"]');
  await page.waitForSelector('#art-set [data-act="toggle-art"][aria-checked="false"]');
  ok((await js(() => document.activeElement && document.activeElement.dataset.act)) === 'toggle-art', 'o foco devia ficar na chave');
  ok((await js(async () => (await V.store.kv('settings', {})).webArt)) === false, 'desligar não foi gravado');
  await page.click('.side [data-nav="artistas"]');
  await page.waitForSelector('#view .card');
  ok((await cardImg('Carpinteiro')) === (await js((id) => V.lib.coverURL(id), escolhida)), 'a foto escolhida sumiu');
  const yelva = await cardImg('Yelva');
  ok(yelva === 'ph', 'a foto automática (e a capa automática do álbum dela) devia sumir: ' + yelva);
  ok(!(await page.locator('#art-offer').count()), 'quem já respondeu não vê o aviso de novo');
  // Voltar ao padrão: a capa do álbum.
  await page.locator('#view .card', { hasText: 'Carpinteiro' }).locator('.c-t').click({ button: 'right' });
  await menuClick('Trocar foto…');
  await page.locator('.dlg .acts button', { hasText: 'Usar a capa do álbum' }).click();
  await toastHas('Voltou a capa do álbum');
  ok((await js(() => V.lib.art.r.get('carpinteiro').off)) === 1, 'devia ficar marcado como padrão');
  const sobrou = await js(async (id) => !!(await V.store.get('covers', id)) || V.lib.covers.has(id), escolhida);
  ok(!sobrou, 'a cópia da foto que saiu devia ser apagada do aparelho');
  await page.click('.side [data-nav="ajustes"]');
  await page.click('.set-list [data-id=art]');
  await page.click('#art-set [data-act="toggle-art"]');
  await page.waitForSelector('#art-set [data-act="toggle-art"][aria-checked="true"]');
});

await step('fotos e capas: guardadas no aparelho, aparecem sem internet, mesmo depois de recarregar', async () => {
  // A busca foi religada no fim da etapa anterior: espera isso ficar gravado (senão, depois de
  // recarregar, ela volta desligada e as imagens achadas sozinhas não aparecem, como deve ser).
  for (let i = 0; i < 50 && !(await js(async () => (await V.store.kv('settings', {})).webArt === true)); i++) await page.waitForTimeout(100);
  const antes = dzLog.img;
  await page.reload();
  await page.waitForSelector('html.ready', { timeout: 20000 });
  await page.click('.side [data-nav="artistas"]');
  await page.waitForSelector('#view .card');
  await page.waitForTimeout(3500); // a rodada que começa 3 s depois de abrir: nada a buscar nem a baixar
  const r = await js(async () => {
    const e = V.lib.art.r.get('yelva');
    const j = V.lib.art.a.get([...V.lib.albums.values()].find((a) => a.title === 'Jade').id);
    return { e: !!e.cover, j: !!j.cover, banco: !!(await V.store.get('covers', e.cover)) && !!(await V.store.get('covers', j.cover)), url: V.lib.coverURL(e.cover), fila: V.art.saving };
  });
  ok(r.e && r.j && r.banco && r.fila === 0, 'cópias depois de recarregar: ' + JSON.stringify(r));
  ok(dzLog.img === antes, `depois de recarregar, pediu ${dzLog.img - antes} imagens ao Deezer`);
  await page.context().setOffline(true);
  await js(() => V.ui.refresh());
  const diag = await js(() => {
    const y = [...V.lib.artists.values()].find((x) => x.name === 'Yelva');
    const e = V.lib.art.r.get('yelva');
    return { busca: V.art.on, rcover: y && y.cover, cover: e && e.cover, has: !!(e && V.lib.covers.has(e.cover)), online: navigator.onLine };
  });
  ok((await cardImg('Yelva')) === r.url, 'sem internet, a foto guardada devia aparecer: ' + (await cardImg('Yelva')) + ' ' + r.url + ' ' + JSON.stringify(diag));
  await page.click('.side [data-nav="albuns"]');
  await page.waitForSelector('#view .card');
  await showsCopy('Jade', 'a', null, 3000);
  await page.click('.side [data-nav="ajustes"]');
  await page.click('.set-list [data-id=art]');
  const st = await page.locator('#art-status').innerText();
  ok(st.includes('Todas guardadas no aparelho: aparecem mesmo sem internet.'), 'status: ' + st);
  await page.context().setOffline(false);
});

await step('fotos e capas: sem a imagem da internet, a tela volta para a capa dos arquivos', async () => {
  const backup = await js(() => V.lib.exportBackup());
  await page.context().close();
  // Página própria: aqui as imagens falham de propósito, e o navegador avisa no console.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: 'dark' });
  page = await ctx.newPage();
  const fora = [];
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && fora.push(m.text()));
  page.on('pageerror', (e) => fora.push(e.message));
  await fakeDeezer(ctx, false);
  await page.goto(URL_APP);
  await page.waitForSelector('html.ready', { timeout: 20000 });
  await page.setInputFiles('#in-files', artLib(wavFile));
  await until(() => !V.lib.importing && [...V.lib.tracks.values()].some((x) => x.title === 'Faroeste'), null, 20000);
  await js((text) => V.lib.importBackup(text), backup);
  await js(async () => {
    V.ui.settings.webArt = true;
    V.art.setOn(true);
  });
  await page.click('.side [data-nav="artistas"]');
  await page.waitForSelector('#view .card');
  await until(() => [...V.lib.artists.values()].some((r) => r.name === 'Yelva' && r.photo), null, 10000);
  await until(() => ![...document.querySelectorAll('#view img.cover')].some((i) => i.src.includes('dzcdn')), null, 8000);
  ok((await cardImg('Yelva')) === 'ph', 'Yelva devia mostrar o desenho de capa vazia: ' + (await cardImg('Yelva')));
  await ctx.setOffline(true);
  await js(() => V.ui.refresh());
  const sem = await js(() => [...document.querySelectorAll('img')].filter((i) => /dzcdn/.test(i.getAttribute('src') || '')).length);
  ok(sem === 0, `sem internet, ${sem} imagens ainda apontam para a internet`);
  ok(!fora.length, 'erros: ' + fora.join(' | '));
  await ctx.close();
});

await step('fotos e capas: dentro de outra página (como no Claude), a busca some e sobra a imagem do computador', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  page = watch(await ctx.newPage());
  const log = await fakeDeezer(ctx);
  await page.goto(BASE + '__iframe.html');
  const frame = await (await page.waitForSelector('iframe')).contentFrame();
  await frame.waitForSelector('html.ready', { timeout: 20000 });
  await frame.click('.side [data-nav="ajustes"]');
  await frame.click('.set-list [data-id=art]');
  await frame.waitForSelector('#art-set');
  const r = await frame.evaluate(() => ({ available: V.art.available, sw: !!document.querySelector('[data-act="toggle-art"]'), text: document.querySelector('#art-status').textContent }));
  ok(!r.available && !r.sw && r.text.includes('outra página'), 'Ajustes: ' + JSON.stringify(r));
  await frame.click('.side [data-nav="artistas"]');
  const name = await frame.locator('#view .card .c-t').first().innerText();
  await frame.locator('#view .card').first().locator('.c-t').click({ button: 'right' });
  await frame.locator('#layer .menu button', { hasText: 'Trocar foto…' }).click();
  await frame.waitForSelector('.dlg');
  ok(!(await frame.locator('.dlg #pick-q').count()), 'não devia mostrar a busca');
  const chooser = page.waitForEvent('filechooser');
  await frame.locator('.dlg .acts button', { hasText: 'Escolher deste aparelho' }).click();
  await (await chooser).setFiles({ name: 'foto.png', mimeType: 'image/png', buffer: png(64, 64, [200, 60, 90]) });
  await frame.waitForFunction(() => [...document.querySelectorAll('#toasts .toast')].some((x) => x.textContent.includes('Foto trocada')), null, { timeout: 8000 });
  const e = await frame.evaluate(() => [...V.lib.art.r.values()].find((v) => v.cover));
  ok(e && e.by === 'manual' && e.src === 'arquivo', 'escolha do computador: ' + JSON.stringify(e));
  await frame.waitForFunction((n) => {
    const r = [...V.lib.artists.values()].find((x) => x.name === n);
    const v = r && V.lib.art.r.get(r.key);
    const c = [...document.querySelectorAll('#view .card')].find((x) => x.querySelector('.c-t').textContent === n);
    const i = c && c.querySelector('img.cover');
    return v && v.cover && r.cover === v.cover && i && i.getAttribute('src') === V.lib.coverURL(v.cover);
  }, name, { timeout: 5000 });
  ok(!log.api.length && !log.img, 'dentro de outra página não devia pedir nada ao Deezer');
  await ctx.close();
});

/* =================== Modo CD, a interface alternativa =================== */
console.log('\nModo CD (a interface alternativa)');
await open({ viewport: { width: 1440, height: 960 } });
const fxState = () => js(() => V.fluxo.state());
const savedLayout = () => js(async () => (await V.store.kv('settings', {})).layout);
// A Coleção, o encarte e o Procurar ficam em tests/encarte.mjs; Tocando, "A seguir", a letra inteira, o descanso e as
// formas de tela, em tests/fluxo.mjs.

await step('Modo CD: escolhido em Ajustes, abre na frente e continua aberto ao recarregar a página', async () => {
  await page.click('.side [data-nav="ajustes"]');
  await page.click('.set-list [data-id=ui]');
  await page.waitForSelector('#ui-set');
  ok((await page.getAttribute('#ui-set [data-val="classica"]', 'aria-pressed')) === 'true', 'a Clássica devia vir marcada');
  await page.click('#ui-set [data-val="fluxo"]');
  await page.waitForSelector('#fx:not([hidden])');
  const s = await js(() => ({ inert: document.querySelector('#app').inert, focus: document.activeElement.id, title: document.querySelector('#fx-title').textContent, pressed: document.querySelector('#ui-set [data-val="fluxo"]').getAttribute('aria-pressed') }));
  ok(s.inert && s.focus === 'fx-books' && s.pressed === 'true', 'ao abrir: ' + JSON.stringify(s));
  ok(s.title === 'Nada tocando', 'título: ' + s.title);
  const st = await fxState();
  ok(st.visual === 'encarte' && !st.open && (await page.locator('.cd-case').count()) > 2, 'devia abrir na Coleção, com os CDs: ' + JSON.stringify(st));
  ok((await savedLayout()) === 'fluxo', 'a escolha não ficou guardada');
  await page.waitForTimeout(800);
  await shot('fx-01-nada-tocando');
  await page.reload();
  await page.waitForSelector('html.ready', { timeout: 20000 });
  ok(await js(() => V.fluxo.on && !document.querySelector('#fx').hidden && location.hash === '#ajustes'), 'depois de recarregar, o Modo CD devia continuar aberto');
});

await step('Modo CD: Procurar acha um CD, Ouvir o toca, com a barra segmentada e a letra sincronizada', async () => {
  await blur();
  await page.keyboard.press('/');
  await page.waitForSelector('.cd-find');
  await page.keyboard.type('janela');
  await until(() => document.querySelector('.cd-find .fx-card')?.textContent.includes('Janela Aberta'), null, 5000);
  await shot('fx-02-procurar');
  await page.keyboard.press('Enter');
  await until(() => !document.querySelector('.cd-find') && document.querySelector('.cd-name h2')?.textContent === 'Janela Aberta', null, 5000);
  ok(await js(() => document.activeElement.dataset.book === 'load' && !V.player.current), 'escolher o CD só o traz para o centro, com o foco em Ouvir');
  await page.keyboard.press('Enter');
  await playingTitle('Manhã de Domingo');
  await until(() => V.fluxo.state().visual === 'tocando' && document.querySelector('#fx-seek').getAttribute('aria-valuemax') > 0, null, 15000);
  const s = await js(() => ({ title: document.querySelector('#fx-title').dataset.text, words: document.querySelectorAll('#fx-title .w').length, sub: document.querySelector('#fx-sub').textContent, c1: document.querySelector('.fx-field .on').style.getPropertyValue('--c1') }));
  ok(s.title === 'Manhã de Domingo' && s.words === 3, 'título: ' + JSON.stringify(s));
  ok(s.sub.includes('Ana Lume') && s.sub.includes('Janela Aberta'), 'artista e álbum: ' + s.sub);
  ok(/^hsl\(/.test(s.c1), 'o fundo devia ganhar a cor da capa: ' + s.c1);
  await until(() => V.fluxo.state().lyrics, null, 5000);
  await js(() => V.player.seek(8.5));
  await until(() => (document.querySelector('#fx-lyr .v-now') || { textContent: '' }).textContent.startsWith('O café'), null, 5000);
  ok(await js(() => document.querySelector('#fx-lyr').textContent === V.verso.lines[V.verso.i].s), 'só o verso atual embaixo do disco');
  await page.click('#fx-like');
  await until(() => V.lib.tracks.get(V.player.current).liked > 0 && document.querySelector('#fx-like').getAttribute('aria-pressed') === 'true');
  await toastHas('Adicionada às Curtidas');
  // O aviso não cobre o título nem os botões de cima.
  const hit = await js(() => {
    const a = document.querySelector('#toasts .toast').getBoundingClientRect();
    return ['#fx-title', '#fx .fx-acts', '#fx-places'].filter((s) => {
      const b = document.querySelector(s).getBoundingClientRect();
      return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    });
  });
  ok(!hit.length, 'o aviso cobre ' + hit.join(', '));
  await page.click('#fx-like');
  await until(() => !V.lib.tracks.get(V.player.current).liked);
  await page.waitForTimeout(900);
  await shot('fx-03-tocando');
});

await step('Modo CD: a barra segmentada (teclado, clique e dica com o tempo)', async () => {
  await js(() => V.player.isPlaying() && V.player.toggle());
  await until(() => !V.player.isPlaying());
  await js(() => V.player.seek(10));
  await page.focus('#fx-seek');
  await page.keyboard.press('ArrowRight');
  let t = await js(() => V.player.time());
  ok(Math.abs(t - 15) < 0.6, `→ na barra devia ir para 15 s; foi para ${t.toFixed(2)}`);
  await page.keyboard.press('Home');
  t = await js(() => V.player.time());
  ok(t < 0.6, `Home devia voltar ao começo; ficou em ${t.toFixed(2)}`);
  const box = await page.locator('#fx-seek').boundingBox();
  const want = await js(() => V.u.fmtTime(0.25 * V.player.duration()));
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height / 2);
  await until(() => !document.querySelector('#fx-tip').hidden);
  ok((await page.textContent('#fx-tip')) === want, `a dica devia mostrar ${want}`);
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2);
  const r = await js(() => ({ t: V.player.time(), d: V.player.duration() }));
  ok(Math.abs(r.t - r.d / 2) < 0.8, `o clique no meio da barra devia ir para ${(r.d / 2).toFixed(1)} s; foi para ${r.t.toFixed(2)}`);
  await until(() => Math.abs(+document.querySelector('#fx-seek').getAttribute('aria-valuenow') - V.player.time()) <= 1);
  ok(await js(() => {
    const el = document.querySelector('#fx-seek .fx-segments');
    const fill = getComputedStyle(el, '::before');
    return el.offsetHeight === 5 && getComputedStyle(el).maskImage !== 'none' &&
      Math.abs(new DOMMatrix(fill.transform).a - 0.5) < 0.01;
  }), 'a barra deveria estar preenchida até o meio');
  await page.mouse.move(box.x + box.width / 2, box.y - 120);
  await until(() => document.querySelector('#fx-tip').hidden);
  await js(() => V.player.toggle());
  await until(() => V.player.isPlaying());
});

await step('Modo CD: uma música achada no Procurar toca, e as setas andam pelos resultados', async () => {
  await blur();
  await page.keyboard.press('/');
  await page.waitForSelector('.cd-find');
  await page.keyboard.type('bicicleta');
  await until(() => document.querySelector('.cd-find .fx-card')?.textContent.startsWith('Bicicleta'), null, 5000);
  await page.keyboard.press('ArrowDown');
  ok(await js(() => document.activeElement.matches('.cd-find .fx-card')), '↓ devia ir do campo ao primeiro resultado');
  await page.keyboard.press('ArrowUp');
  ok(await js(() => document.activeElement.matches('.cd-find input')), '↑ devia voltar ao campo');
  await page.keyboard.press('Enter');
  await playingTitle('Bicicleta');
  ok(await js(() => V.fluxo.on && !document.querySelector('.cd-find')), 'a janela devia fechar, e o Modo CD continuar');
});

await step('Modo CD: música posta na fila pelo menu aparece em "A seguir", com a marca; Q leva até lá', async () => {
  await page.click('#fx-books');
  await js(() => V.fluxo.encarte.pick('album:' + [...V.lib.albums.values()].find((a) => a.title !== V.lib.albums.get(V.lib.albumOf.get(V.player.current)).title && a.tracks.length > 2).id));
  await page.waitForSelector('.cd-row');
  const row = page.locator('.cd-row').nth(1);
  const label = await row.locator('b').textContent();
  await row.click({ button: 'right' });
  await menuClick('Adicionar à fila');
  await toastHas('Adicionada à fila');
  await blur();
  await page.keyboard.press('q');
  await until(() => V.fluxo.state().open && document.activeElement.matches('#fx-cards [data-n="0"] .fx-card'));
  const first = await js(() => {
    const c = document.querySelector('#fx-cards .fx-card');
    return { title: c.querySelector('b').textContent, tag: (c.querySelector('.fx-tag') || {}).textContent };
  });
  ok(first.title === label && first.tag === 'Na fila', `A seguir: ${JSON.stringify(first)}, e não ${label}`);
  // Uma camada por vez: a lista, o encarte de onde ela foi aberta, e a estante.
  await page.keyboard.press('Escape');
  await until(() => !V.fluxo.state().open && !!document.querySelector('#fx.inside'));
  await page.keyboard.press('Escape');
  await until(() => V.fluxo.on && !document.querySelector('.cd-row') && !!document.querySelector('.cd-name h2'));
});

await step('Modo CD: Esc esconde sem mudar a escolha; “Interface Clássica”, no ⋯, guarda e avisa como voltar; V volta', async () => {
  await blur();
  await page.keyboard.press('Escape');
  await until(() => document.querySelector('#fx').hidden);
  const s = await js(() => ({ on: V.fluxo.on, inert: document.querySelector('#app').inert, inApp: !!(document.activeElement && document.activeElement.closest('#app')) }));
  ok(!s.on && !s.inert && s.inApp, 'depois do Esc: ' + JSON.stringify(s));
  ok((await savedLayout()) === 'fluxo', 'o Esc não devia mudar a escolha');
  await blur();
  await page.keyboard.press('v');
  await page.waitForSelector('#fx:not([hidden])');
  await page.click('#fx-menu');
  await menuClick('Interface Clássica');
  await until(() => document.querySelector('#fx').hidden);
  await toastHas('pela tecla V');
  ok((await savedLayout()) === 'classica', 'a escolha no ⋯ devia ficar guardada');
  await page.reload();
  await page.waitForSelector('html.ready', { timeout: 20000 });
  ok(await js(() => !V.fluxo.on), 'com a Clássica escolhida, o Modo CD não devia abrir ao recarregar');
  await blur();
  await page.keyboard.press('v');
  await page.waitForSelector('#fx:not([hidden])');
  ok((await savedLayout()) === 'fluxo', 'a tecla V devia guardar o Modo CD');
});

await step('Modo CD: o nome do artista leva aos CDs dele, sem sair dali; escondido com Esc, o botão de CD do player o traz de volta', async () => {
  await page.click('#fx-visual');
  const name = await page.locator('#fx-sub a').first().textContent();
  await page.locator('#fx-sub a').first().click();
  await until(() => V.fluxo.on && V.fluxo.state().visual === 'encarte' && !document.querySelector('#cd-only').hidden);
  ok((await page.textContent('#cd-only')).includes(name), 'a etiqueta devia dizer de quem são os CDs: ' + (await page.textContent('#cd-only')));
  await blur();
  await page.keyboard.press('Escape');
  await until(() => !V.fluxo.on && document.querySelector('#fx').hidden);
  ok((await savedLayout()) === 'fluxo', 'esconder o Modo CD não devia mudar a escolha');
  await page.click('.bar-side .x-fx');
  await page.waitForSelector('#fx:not([hidden])');
});

await step('Modo CD: aberto numa janela nova, segue a escolha; um atalho para uma tela abre a tela (uma Trilha ativa por vez)', async () => {
  // Uma Trilha ativa por aparelho (copias.js): com esta parada, a janela nova assume, esta mostra o
  // aviso, e a vez volta para esta quando a nova fecha (ela recarrega).
  await js(() => V.player.isPlaying() && V.player.pause());
  const parada = () => until(() => V.copia.dormant && !!document.querySelector('.copia:not([hidden])'), null, 10000);
  const volta = async () => {
    const t0 = Date.now();
    for (;;) {
      try {
        if (await js(() => V.copia.active && !V.copia.dormant && document.documentElement.classList.contains('ready'))) return;
      } catch {} // recarregando
      ok(Date.now() - t0 < 20000, 'a vez não voltou para a primeira janela');
      await page.waitForTimeout(150);
    }
  };
  const p2 = watch(await page.context().newPage());
  await p2.goto(URL_APP);
  await p2.waitForSelector('html.ready', { timeout: 20000 });
  ok(await p2.evaluate(() => V.fluxo.on), 'numa janela nova, com o Modo CD escolhido, ele devia abrir');
  await parada();
  await p2.close();
  await volta();
  const p3 = watch(await page.context().newPage());
  await p3.goto(URL_APP + '#curtidas');
  await p3.waitForSelector('html.ready', { timeout: 20000 });
  ok(await p3.evaluate(() => !V.fluxo.on && V.ui.route.v === 'curtidas'), 'o atalho #curtidas devia abrir a tela Curtidas');
  await parada();
  await p3.close();
  await volta();
  ok(await js(() => V.fluxo.on && !document.querySelector('.copia:not([hidden])')), 'depois de a vez voltar, a primeira janela devia estar no Modo CD, sem o aviso');
});

// Até 1199px a fila flutua sobre a tela. O Modo CD e a tela cheia têm de cobri-la: antes, ela ficava por
// cima dos dois, à vista e sem responder (a Clássica fica inerte por baixo deles). Como elementFromPoint
// pula o que está inerte, o teste tira o inert por um instante para ver a ordem de pintura.
const topAtQueue = () =>
  js(() => {
    const q = document.querySelector('#queue');
    const app = document.querySelector('#app');
    const r = q.getBoundingClientRect();
    const was = app.inert;
    app.inert = false;
    const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    app.inert = was;
    return el.closest('#fx') ? 'Modo CD' : el.closest('#np') ? 'tela cheia' : el.closest('#queue') ? 'fila' : el.tagName;
  });

await step('Fila aberta numa tela média (1100×800): o Modo CD e a tela cheia ficam por cima dela, e Q na tela cheia mostra "A seguir"', async () => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await page.emulateMedia({ colorScheme: 'dark' });
  await js(() => V.fluxo.show(false));
  await js(() => document.activeElement && document.activeElement.blur());
  await page.keyboard.press('q');
  await until(() => !document.querySelector('#queue').hidden);
  let top = await topAtQueue();
  ok(top === 'fila', 'com a fila aberta na Clássica, quem aparece no meio dela é ' + top);
  await page.keyboard.press('v');
  await until(() => V.fluxo.on);
  await page.waitForTimeout(500);
  top = await topAtQueue();
  ok(top === 'Modo CD', 'com o Modo CD aberto, quem aparece no meio da fila é ' + top);
  await shot('fx-06-tela-media-com-fila');
  // Esc esconde o Modo CD; a fila continua aberta, responde e recebe o foco de volta.
  await page.keyboard.press('Escape');
  await until(() => !V.fluxo.on);
  ok(await js(() => !document.querySelector('#queue').hidden && !document.querySelector('#app').inert), 'a fila devia continuar aberta e respondendo');
  ok(await js(() => !!document.activeElement.closest('#queue')), 'o foco devia voltar para a fila');
  // F abre a tela cheia por cima da fila; Q, lá dentro, mostra a aba "A seguir".
  await page.keyboard.press('f');
  await until(() => !document.querySelector('#np').hidden);
  top = await topAtQueue();
  ok(top === 'tela cheia', 'com a tela cheia aberta, quem aparece no meio da fila é ' + top);
  await page.keyboard.press('q');
  await until(() => document.querySelector('#tab-queue').getAttribute('aria-selected') === 'true');
  ok(await js(() => document.activeElement.id === 'tab-queue' && /Tocando agora/.test(document.querySelector('#np-panel').textContent)), 'Q na tela cheia devia mostrar a aba "A seguir", com o foco nela');
  await page.keyboard.press('Escape'); // a aba
  await page.keyboard.press('Escape'); // a tela cheia
  await until(() => document.querySelector('#np').hidden);
  await page.keyboard.press('Escape');
  await until(() => document.querySelector('#queue').hidden);
});
await page.context().close();

console.log('\nModo CD no celular (390×844, toque)');
await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

await step('Modo CD no celular: o botão de CD do Tocando agora o abre, e o Procurar acha sem o teclado subir sozinho', async () => {
  await homeCard('Janela Aberta').locator('.c-t').tap();
  await page.waitForSelector('.hero h1:text-is("Janela Aberta")');
  await page.locator('#tracklist .tr').first().tap({ position: { x: 60, y: 16 } });
  await playingTitle('Manhã de Domingo');
  await page.locator('#bar-title').tap();
  await page.waitForSelector('#np:not([hidden])');
  await page.locator('#np [data-act="fluxo"]').tap();
  await page.waitForSelector('#fx:not([hidden])');
  ok(await js(() => document.querySelector('#np').hidden && document.querySelector('#app').inert), 'o Tocando agora devia fechar por baixo do Modo CD');
  await until(() => V.fluxo.state().lyrics && document.querySelector('#fx-seek').getAttribute('aria-valuemax') > 0, null, 15000);
  await page.waitForTimeout(900);
  await shot('fx-06-celular');
  await page.locator('#fx-search').tap();
  await page.waitForSelector('.cd-find');
  ok(await js(() => !document.activeElement.matches('input')), 'o teclado não devia subir sozinho');
  await page.locator('.cd-find input').fill('ana');
  await until(() => document.querySelectorAll('.cd-find .fx-card').length > 2, null, 5000);
  await shot('fx-07-celular-procurar');
  await page.locator('.cd-find .cd-dismiss').tap();
  await until(() => !document.querySelector('.cd-find'));
});

await step('Modo CD no celular: “Interface Clássica”, no ⋯, explica onde o Modo CD fica', async () => {
  await page.locator('#fx-menu').tap();
  await menuClick('Interface Clássica');
  await until(() => document.querySelector('#fx').hidden);
  await toastHas('botão de CD no player');
  ok((await savedLayout()) === 'classica', 'a escolha no ⋯ devia ficar guardada');
});
await page.context().close();

/* =================== resultado =================== */
await browser.close();
server.close();
fs.rmSync(TMP, { recursive: true, force: true });
if (errors.length) console.log('\nErros no console da página:\n  ' + [...new Set(errors)].join('\n  '));
console.log(`\n${failed.length || errors.length ? '✗' : '✓'} ${passed}/${passed + failed.length} etapas${errors.length ? `, ${errors.length} erros no console` : ''}`);
process.exit(failed.length || errors.length ? 1 : 0);
