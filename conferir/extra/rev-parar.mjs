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
setTimeout(() => (console.log('fim do tempo'), process.exit(3)), 400000);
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

const lim = (p, w, ms = 45000) => { const t = Date.now(); return Promise.race([p, new Promise((k, x) => setTimeout(() => x(new Error('travou em ' + w)), ms))]).then((r) => (console.log('     ', w, r ?? '', Date.now() - t, 'ms'), r)); };
const lento = (f) => (/\/(ui|views|sync)\.js$/.test(f) ? 9000 : 0);
console.log('node', process.version, 'casos');
// 'fora': o servidor recusa toda conexão, em vez de o Playwright desligar a rede. 'parado': nada estava chegando.
for (const caso of ['parado+offline', 'parado+fora', 'chegando+fora', 'chegando+espera+fora']) {
  await scenario(caso, async ({ s, load, is, js, stopWorker }) => {
    if (caso.startsWith('chegando')) { s.slow = lento; await lim(load(), 'abre lenta'); } else { await lim(load(), 'abre'); }
    await lim(stopWorker(), 'para o service worker');
    if (caso.includes('espera')) await new Promise((k) => setTimeout(k, 11000));
    if (caso.includes('fora')) s.cut = () => true;
    await lim(load({ offline: caso.includes('offline'), again: true }), 'sem internet');
    s.cut = () => false;
    await lim(load({ again: true }), 'com internet');
    if (caso.startsWith('chegando')) await lim(until(() => js(ready2), 'chegar inteira'), 'chegar inteira');
    await lim(load(), 'depois');
  });
}
await browser.close();
console.log(`\n${failed.length ? '✗' : '✓'} ${passed}/${passed + failed.length} etapas`);
process.exit(failed.length ? 1 : 0);
