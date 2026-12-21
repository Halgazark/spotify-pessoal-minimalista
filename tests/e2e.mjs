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
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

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
const menuClick = (label) => page.locator('#layer .menu button', { hasText: label }).first().click();
const toastHas = (text) => until((t) => [...document.querySelectorAll('#toasts .toast')].some((x) => x.textContent.includes(t)), text, 8000);
const playingTitle = (title, timeout = 20000) =>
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
      const at = new Date(year, 0, 1 + Math.floor(rnd() * days), 7 + Math.floor(rnd() * 16), Math.floor(rnd() * 60)).getTime();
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
  ok((await page.locator('.tiles .tile').count()) >= 6, 'poucos atalhos no início');
  for (const h of ['Novos na coleção', 'Seus artistas']) ok(await page.locator('#view h2', { hasText: h }).count(), 'faltou a prateleira ' + h);
  await shot('01-inicio-escuro');
});

await step('toca um álbum pelo botão do atalho', async () => {
  const tile = page.locator('.tiles .tile', { hasText: 'Janela Aberta' });
  await tile.hover();
  await tile.locator('.fab').click();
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
  await page.locator('.tiles .tile', { hasText: 'Janela Aberta' }).locator('.nm').click();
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

await step('cria e exclui uma playlist vazia', async () => {
  await page.click('.side [data-act="new-playlist"]');
  await page.fill('#dlg-input', 'Temporária');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.hero h1:text-is("Temporária")');
  await page.click('.actions [data-act="ctx-menu"]');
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
  await page.waitForSelector('#np-panel .lyrics p');
  ok((await page.locator('#np-panel .lyrics p').count()) === 8, 'esperava 8 versos');
  await js(() => V.player.seek(8.5));
  await until(() => (document.querySelector('#np-panel .lyrics p.on') || { textContent: '' }).textContent.startsWith('O café'), null, 5000);
  await page.locator('#np-panel .lyrics p').nth(4).click();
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
  await page.waitForSelector('#np-panel .lyrics p');
  await page.keyboard.press('Escape');
  await until(() => document.querySelector('#np').hidden);
});

await step('ajustes: números, espaço usado e chaves', async () => {
  await page.click('.side [data-nav="ajustes"]');
  await page.waitForSelector('.stats');
  const st = await page.textContent('.stats');
  ok(/15\s*músicas/.test(st) && /6\s*álbuns/.test(st) && /5\s*artistas/.test(st), 'estatísticas: ' + st);
  await page.waitForSelector('#storage .meter', { timeout: 8000 });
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
    await page.click('#bar [data-act="open-lyrics"]');
    await page.waitForSelector('#np-panel .lyrics p');
    ok((await page.locator('#np-panel .lyrics p').count()) >= 3, 'poucos versos');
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
  await page.waitForSelector(`.tiles .tile:has-text("Retrospectiva ${YEAR}")`);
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
  const chips = await page.locator('[data-act="retro-period"]').allTextContents();
  ok(JSON.stringify(chips) === JSON.stringify([String(YEAR), String(YEAR - 1), 'Últimos 30 dias', 'Sempre']), 'períodos: ' + chips.join(', '));
  const e = await retroNow();
  ok(e.sel === String(new Date().getMonth() === 0 ? YEAR - 1 : YEAR), 'período inicial: ' + e.sel);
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
  await page.click('[data-act="clear-listening"]');
  await page.click('.scrim .btn.danger');
  await toastHas('Histórico de escuta apagado');
  const s = await js(() => ({ log: V.retro.log.length, hist: V.lib.history.length, plays: [...V.lib.tracks.values()].reduce((n, t) => n + (t.plays || 0), 0) }));
  ok(s.log === 0 && s.hist === 0 && s.plays === 0, 'sobrou histórico: ' + JSON.stringify(s));
  await page.click('.side [data-nav="inicio"]');
  await page.waitForSelector('.tiles');
  ok((await page.locator('.tiles .tile:has-text("Retrospectiva")').count()) === 0, 'o atalho da retrospectiva devia sumir');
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
  await page.locator('.tiles .tile', { hasText: 'Maré Mansa' }).locator('.nm').tap();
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
  await page.locator('.lib-item .nm', { hasText: 'Retrospectiva' }).tap();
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
  await page.locator('.tiles .tile', { hasText: 'Órbita Baixa' }).locator('.nm').click();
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
  await page.locator('.tiles .tile', { hasText: 'Janela Aberta' }).locator('.nm').click();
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
  await page.waitForSelector('.tiles');
  await page.locator('.side [data-nav="playlists"]').focus();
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
  await js(() => V.ui.go('ajustes'));
  await page.waitForSelector('#pwa-body', { state: 'attached' });
  await js(() => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = async () => (window.__pediu = true);
    e.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
    dispatchEvent(e);
  });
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
  await page.waitForSelector('#desk-set:not([hidden]) #pwa-body');
  const t = await page.locator('#pwa-body').innerText();
  ok(t.includes('Adicionar à Tela de Início') && t.includes('tela bloqueia'), t);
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
  await page.waitForSelector('#desk-set:not([hidden]) #pwa-body');
  const t = await page.locator('#pwa-body').innerText();
  ok(t.includes('Você está no app instalado') && t.includes('Abrir com'), t);
  await page.context().close();
  await open({}, modo('fullscreen'));
  await js(() => V.ui.go('ajustes'));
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
    const path = 'Música/Jean - Yebba/Jean - Yebba/Yebba - Earth, Wind & California.mp3';
    await V.store.put('tracks', { ...t, id: 't-yebba-velha', path, name: path.split('/').pop(), title: 'Yebba - Earth, Wind & California', artists: ['Jean - Yebba'], album: 'Jean - Yebba', albumArtist: '' });
    await V.store.del('kv', 'pathRules');
  });
  await page.reload();
  await page.waitForSelector('html.ready', { timeout: 20000 });
  for (let i = 0; i < 50 && (await js(() => V.store.kv('pathRules', 0))) !== 2; i++) await page.waitForTimeout(100);
  const r = await js(async () => {
    const t = V.lib.tracks.get('t-yebba-velha');
    const db = await V.store.get('tracks', 't-yebba-velha');
    return { mem: [t.title, t.artists, t.album], db: [db.title, db.artists, db.album], marca: await V.store.kv('pathRules', 0), velho: [...V.lib.artists.values()].some((a) => /jean/i.test(a.name)) };
  });
  const certo = ['Earth, Wind & California', ['Yebba'], 'Jean'];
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

/* =================== resultado =================== */
await browser.close();
server.close();
fs.rmSync(TMP, { recursive: true, force: true });
if (errors.length) console.log('\nErros no console da página:\n  ' + [...new Set(errors)].join('\n  '));
console.log(`\n${failed.length || errors.length ? '✗' : '✓'} ${passed}/${passed + failed.length} etapas${errors.length ? `, ${errors.length} erros no console` : ''}`);
process.exit(failed.length || errors.length ? 1 : 0);
