// A troca de versão do app (1.7.1), num Chromium de verdade: depois de sair uma versão nova, uma página aberta
// tem o index.html e todos os scripts da mesma versão, com a rede boa, lenta ou caindo, e sem internet.
//
//   node tests/atualizacao.mjs
//
// O servidor daqui responde como o GitHub Pages (Cache-Control: max-age=600, com ETag) e finge duas versões, A e
// B: cada script anota de qual delas veio. Na 1.7, logo depois de uma versão nova, a página misturava o
// index.html novo com os 22 scripts da anterior.
//
// Confere também que o número da versão é o mesmo no js/util.js e no index.html: o service worker só percebe uma
// versão nova quando o index.html muda.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let pw = null;
for (const id of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright']) {
  try {
    if (id && (pw = require(id))) break;
  } catch {}
}
if (!pw) {
  console.error('Playwright não encontrado. Instale com: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const SCRIPTS = [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script[^>]*\bsrc="([^"]+)"/g)].length;

// Um site por cenário: cada um com a sua versão, a sua lentidão e as suas falhas.
async function site() {
  // fail: o código de erro com que o servidor responde (0: nenhum). extra: a versão B traz um script a mais. sw: a versão B
  // traz também um service worker novo.
  const s = { version: 'A', slow: () => 0, cut: () => false, fail: () => 0, extra: false, sw: false, asked: [] };
  const server = http.createServer(async (q, r) => {
    let rel = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (rel === '/') rel = '/index.html';
    if (s.fail(rel)) return r.writeHead(s.fail(rel), { 'content-type': 'text/html' }), r.end('<!doctype html><title>erro do servidor</title>');
    const file = path.join(ROOT, rel);
    const v = s.version;
    const added = v === 'B' && s.extra;
    if (!(added && rel === '/js/arquivo-novo.js') && (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile())) return r.writeHead(404), r.end();
    let body = rel === '/js/arquivo-novo.js' ? '' : fs.readFileSync(file);
    if (rel === '/index.html' && added) body = Buffer.from(body.toString().replace('</body>', '<script src="js/arquivo-novo.js"></script></body>'));
    if (rel === '/sw.js' && v === 'B' && s.sw) body = Buffer.from(body + '\n// versão B');
    if (rel === '/index.html') body = Buffer.from(body.toString().replace('<html', `<html data-version="${v}"`));
    if (rel.startsWith('/js/')) body = Buffer.from(`${body}\n;(window.__v = window.__v || []).push('${v}');`);
    s.asked.push(rel);
    if (s.cut(rel)) return q.socket.destroy();
    const ms = s.slow(rel);
    if (ms) await new Promise((k) => setTimeout(k, ms));
    const etag = `"${crypto.createHash('md5').update(body).digest('hex')}"`;
    const head = { 'content-type': TYPES[path.extname(rel)] || 'application/octet-stream', 'cache-control': 'max-age=600', etag };
    if (q.headers['if-none-match'] === etag) return r.writeHead(304, head), r.end();
    r.writeHead(200, head);
    r.end(body);
  });
  await new Promise((k) => server.listen(0, '127.0.0.1', k));
  return Object.assign(s, { url: `http://127.0.0.1:${server.address().port}/`, close: () => (server.closeAllConnections(), server.close()) });
}

const browser = await pw.chromium.launch();
let passed = 0;
const failed = [];
// Abre a versão A até ela estar toda guardada, publica a B e deixa o cenário recarregar como quiser.
async function scenario(name, fn) {
  const s = await site();
  const ctx = await browser.newContext();
  const at = Date.now();
  try {
    let p = await ctx.newPage();
    const wrong = [];
    p.on('pageerror', (e) => wrong.push(e.message));
    const ready = () => p.waitForSelector('html.ready', { timeout: 30000 });
    await p.goto(s.url);
    await ready();
    await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
    await p.reload();
    await ready();
    s.version = 'B';
    // Recarrega e devolve de que versão é a página ("A" ou "B"); "A+B" quando misturou.
    const load = async ({ offline = false, again = false } = {}) => {
      await ctx.setOffline(offline);
      if (again) await p.close(), (p = await ctx.newPage());
      await (again ? p.goto(s.url) : p.reload());
      await ready();
      const r = await p.evaluate(() => ({ page: document.documentElement.dataset.version, js: window.__v }));
      const all = SCRIPTS + (r.page === 'B' && s.extra ? 1 : 0);
      if (r.js.length !== all) throw new Error(`${r.js.length} scripts rodaram, de ${all}`);
      return [...new Set([r.page, ...r.js])].sort().join('+');
    };
    const is = (got, want, when) => {
      if (got !== want) throw new Error(`${when}: a página abriu com a versão ${got} (devia ser ${want})`);
    };
    await fn({ s, load, is, js: (f, a) => p.evaluate(f, a), stopWorker: async () => {
      const c = await ctx.newCDPSession(p);
      await c.send('ServiceWorker.enable');
      await c.send('ServiceWorker.stopAllWorkers');
      await c.detach();
    } });
    if (wrong.length) throw new Error('erro na página: ' + wrong[0]);
    passed++;
    console.log(`  ✓ ${name} (${((Date.now() - at) / 1000).toFixed(1)} s)`);
  } catch (e) {
    failed.push(name);
    console.log(`  ✗ ${name}\n      ${String((e && e.message) || e).split('\n')[0]}`);
  }
  await ctx.close();
  s.close();
}

// Rodam na página: a segunda cópia está inteira? (sw.js, STAMP)
const ready2 = async () => (await caches.has('vitrola-2')) && !!(await (await caches.open('vitrola-2')).match('copia-inteira'));
async function until(fn, what, ms = 25000) {
  for (const t0 = Date.now(); !(await fn()); await new Promise((k) => setTimeout(k, 100))) if (Date.now() - t0 > ms) throw new Error('não deu para esperar ' + what);
}

console.log('Troca de versão do app');
{
  const number = (file, re) => (re.exec(fs.readFileSync(path.join(ROOT, file), 'utf8')) || [])[1];
  const a = number('js/util.js', /V\.versao = '([^']+)'/);
  const b = number('index.html', /<meta name="versao" content="([^"]+)"/);
  const name = `o número da versão é o mesmo no js/util.js e no index.html (${a})`;
  if (a && a === b) passed++, console.log('  ✓ ' + name);
  else failed.push(name), console.log(`  ✗ ${name}\n      no index.html: ${b}`);
}
await Promise.all([
  scenario('recarregar logo depois de sair a versão nova: ela abre inteira, e a cópia para abrir sem internet também é ela', async ({ load, is }) => {
    is(await load(), 'B', 'recarregou');
    is(await load({ offline: true }), 'B', 'sem internet');
    is(await load({ again: true }), 'B', 'fechou e abriu');
  }),
  scenario('com o app fechado, o service worker dorme, e sai a versão nova: a primeira abertura já é ela, inteira', async ({ load, is, stopWorker }) => {
    // O navegador tem a página A no cache dele, com 10 minutos de validade: só o servidor sabe da B.
    await stopWorker();
    is(await load({ again: true }), 'B', 'abriu');
    is(await load({ offline: true }), 'B', 'sem internet');
  }),
  // Com a internet lenta, a versão nova não segura a abertura (2.8.5): ela continua chegando, e vale na vez seguinte.
  scenario('três scripts da versão nova demoram 9 s: em 4 s abre a versão guardada, inteira, e na vez seguinte a nova', async ({ s, load, is, js }) => {
    s.slow = (f) => (/\/(ui|views|sync)\.js$/.test(f) ? 9000 : 0);
    const t0 = Date.now();
    is(await load(), 'A', 'com a rede lenta');
    const ms = Date.now() - t0;
    if (ms < 3500 || ms > 8000) throw new Error(`abriu em ${ms} ms`);
    if ((await js(async () => (await caches.match('js/ui.js', { cacheName: 'vitrola' })).text())).endsWith("push('B');")) throw new Error('a versão nova entrou por cima da que está aberta');
    await until(() => js(ready2), 'a versão nova chegar inteira');
    const t1 = Date.now();
    is(await load(), 'B', 'na vez seguinte, ainda com a rede lenta');
    if (Date.now() - t1 > 5000) throw new Error(`a segunda abertura levou ${Date.now() - t1} ms`);
    is(await load({ offline: true }), 'B', 'sem internet');
  }),
  scenario('a mesma demora, e a internet cai depois de a versão nova chegar: sem internet já abre a nova', async ({ s, load, is, js }) => {
    s.slow = (f) => (/\/(ui|views|sync)\.js$/.test(f) ? 6000 : 0);
    is(await load(), 'A', 'com a rede lenta');
    await until(() => js(ready2), 'a versão nova chegar inteira');
    is(await load({ offline: true, again: true }), 'B', 'sem internet');
  }),
  scenario('a internet cai, ou o service worker para, antes de a versão nova chegar toda: continua a guardada, inteira', async ({ s, load, is, js, stopWorker }) => {
    // Bem mais que o tempo das quatro aberturas daqui: a nova não pode terminar de chegar no meio delas.
    s.slow = (f) => (/\/(ui|views|sync)\.js$/.test(f) ? 15000 : 0);
    is(await load(), 'A', 'com a rede lenta');
    is(await load({ offline: true }), 'A', 'sem internet, com a nova pela metade');
    is(await load({ again: true }), 'A', 'de novo com a rede lenta');
    await stopWorker();
    // O servidor recusa tudo, em vez de a rede desligada do Playwright: com ela, o Chromium de teste não acorda um service
    // worker parado, em versão nenhuma.
    s.cut = () => true;
    is(await load({ again: true }), 'A', 'com o service worker parado e o servidor fora');
    s.cut = () => false;
    is(await load({ again: true }), 'A', 'com o servidor de volta, ainda lento');
    await until(() => js(ready2), 'a versão nova chegar inteira');
    is(await load(), 'B', 'depois que ela chegou');
  }),
  scenario('sai outra versão enquanto a nova ainda chegava: a página nunca junta as duas', async ({ s, load, is, js }) => {
    s.slow = (f) => (/\/(ui|views|sync)\.js$/.test(f) ? 6000 : 0);
    is(await load(), 'A', 'com a rede lenta');
    s.version = 'C';
    await new Promise((k) => setTimeout(k, 4000));
    if (await js(ready2)) throw new Error('guardou como inteira uma cópia com arquivos das duas');
    is(await load(), 'A', 'com a segunda também lenta');
    await until(() => js(ready2), 'a última versão chegar inteira');
    is(await load(), 'C', 'na vez seguinte');
    is(await load({ offline: true }), 'C', 'sem internet');
  }),
  scenario('sem versão nova, scripts que demoram não seguram a abertura: são os mesmos da cópia', async ({ s, load, is }) => {
    s.version = 'A';
    s.slow = (f) => (f.startsWith('/js/') ? 5000 : 0);
    const t0 = Date.now();
    is(await load(), 'A', 'com os scripts lentos');
    if (Date.now() - t0 > 4000) throw new Error(`abriu em ${Date.now() - t0} ms`);
  }),
  scenario('o servidor demora a responder à página: abre a versão guardada, inteira, e a nova entra na vez seguinte', async ({ s, load, is }) => {
    s.slow = (f) => (f === '/index.html' ? 6000 : 0);
    is(await load(), 'A', 'com o servidor mudo');
    s.slow = () => 0;
    is(await load(), 'B', 'na vez seguinte');
  }),
  scenario('a rede cai no meio da versão nova: sem internet, continua abrindo a anterior, inteira', async ({ s, load, is }) => {
    s.cut = (f) => /\/(views|rio)\.js$/.test(f);
    is(await load(), 'A', 'já na primeira tentativa, com dois scripts indisponíveis');
    is(await load({ offline: true }), 'A', 'sem internet');
    s.cut = () => false;
    is(await load(), 'B', 'com a rede de volta');
    is(await load({ offline: true }), 'B', 'sem internet, depois');
  }),
  scenario('o servidor responde com erro (503, 404): abre a cópia guardada, e não a página de erro', async ({ s, load, is }) => {
    for (const code of [503, 404]) {
      s.fail = () => code;
      is(await load(), 'A', `com o erro ${code}`);
    }
    s.fail = (f) => f === '/js/fluxo.js' ? 503 : 0;
    is(await load(), 'A', 'falhou um script essencial durante a atualização');
    s.version = 'A';
    s.fail = (f) => (/\/(ui|views)\.js$/.test(f) ? 503 : 0);
    is(await load(), 'A', 'com erro só em dois scripts');
    s.version = 'B';
    s.fail = () => 0;
    is(await load(), 'B', 'com o servidor de volta');
  }),
  scenario('a versão nova traz um arquivo a mais: a cópia para abrir sem internet o leva também', async ({ s, load, is }) => {
    s.extra = true;
    is(await load(), 'B', 'recarregou');
    await new Promise((k) => setTimeout(k, 1500));
    is(await load({ offline: true }), 'B', 'sem internet');
  }),
  scenario('no mesmo endereço há outro site: a cópia dele fica, e a da Trilha, se alguém a apagar, volta sozinha', async ({ s, load, is, js }) => {
    await js(async () => (await caches.open('outro-site'), await caches.open('trilha-v1.0'), 0));
    s.sw = true;
    is(await load(), 'B', 'recarregou');
    let names = [];
    for (let i = 0; i < 150 && (!names.length || names.includes('trilha-v1.0')); i++) await new Promise((k) => setTimeout(k, 100)), (names = await js(() => caches.keys()));
    if (names.sort().join() !== 'outro-site,vitrola,vitrola-2') throw new Error('as cópias que ficaram: ' + names);
    await js(() => Promise.all(['vitrola', 'vitrola-2'].map((k) => caches.delete(k))));
    is(await load(), 'B', 'sem a cópia');
    for (let i = 0; i < 100 && !(await js(async () => !!(await caches.match('js/app.js')))); i++) await new Promise((k) => setTimeout(k, 100));
    is(await load({ offline: true }), 'B', 'sem internet, com a cópia refeita');
  }),
  scenario('o navegador encerra o service worker no meio da troca: um pedido avulso não mistura versões na cópia', async ({ s, load, is, js, stopWorker }) => {
    s.cut = (f) => f === '/icons/maskable-512.png'; // só a cópia pede este: ela não consegue ser trocada, e a página abre
    is(await load(), 'A', 'uma instalação incompleta preserva a versão inteira');
    await new Promise((k) => setTimeout(k, 1000));
    await stopWorker();
    await js(() => Promise.all(['js/util.js', 'js/ui.js', 'js/views.js'].map((f) => fetch(f).then((r) => r.text()))));
    await new Promise((k) => setTimeout(k, 500));
    is(await load({ offline: true }), 'A', 'sem internet');
  }),
]);
await browser.close();
console.log(`\n${failed.length ? '✗' : '✓'} ${passed}/${passed + failed.length} etapas`);
process.exit(failed.length ? 1 : 0);
