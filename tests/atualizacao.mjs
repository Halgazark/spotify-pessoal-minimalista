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
  const s = { version: 'A', slow: () => 0, cut: () => false, asked: [] };
  const server = http.createServer(async (q, r) => {
    let rel = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return r.writeHead(404), r.end();
    const v = s.version;
    let body = fs.readFileSync(file);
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
      if (r.js.length !== SCRIPTS) throw new Error(`${r.js.length} scripts rodaram, de ${SCRIPTS}`);
      return [...new Set([r.page, ...r.js])].sort().join('+');
    };
    const is = (got, want, when) => {
      if (got !== want) throw new Error(`${when}: a página abriu com a versão ${got} (devia ser ${want})`);
    };
    await fn({ s, load, is });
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
  scenario('três scripts demoram 6 s: a página espera por eles, em vez de usar os da versão anterior', async ({ s, load, is }) => {
    s.slow = (f) => (/\/(ui|views|sync)\.js$/.test(f) ? 6000 : 0);
    is(await load(), 'B', 'com a rede lenta');
  }),
  scenario('o servidor demora a responder à página: abre a versão guardada, inteira, e a nova entra na vez seguinte', async ({ s, load, is }) => {
    s.slow = (f) => (f === '/index.html' ? 6000 : 0);
    is(await load(), 'A', 'com o servidor mudo');
    s.slow = () => 0;
    is(await load(), 'B', 'na vez seguinte');
  }),
  scenario('a rede cai no meio da versão nova: sem internet, continua abrindo a anterior, inteira', async ({ s, load, is }) => {
    s.cut = (f) => /\/(views|rio)\.js$/.test(f);
    await load().catch(() => {}); // aqui não há como abrir a nova inteira
    is(await load({ offline: true }), 'A', 'sem internet');
    s.cut = () => false;
    is(await load(), 'B', 'com a rede de volta');
    is(await load({ offline: true }), 'B', 'sem internet, depois');
  }),
]);
await browser.close();
console.log(`\n${failed.length ? '✗' : '✓'} ${passed}/${passed + failed.length} etapas`);
process.exit(failed.length ? 1 : 0);
