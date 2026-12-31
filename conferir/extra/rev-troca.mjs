// A troca entre a versão no ar e a nova, com o sw.js de verdade de cada uma, na ida e na volta. node tests/rev-troca.mjs <sha da versão no ar>
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT);
const sha = process.argv[2];
fs.mkdirSync('/tmp/velha', { recursive: true });
console.log(spawnSync(`git fetch -q origin ${sha} && git archive ${sha} | tar -x -C /tmp/velha; grep -o 'name="versao" content="[^"]*"' /tmp/velha/index.html index.html`, { shell: true, encoding: 'utf8' }).stdout);
const DIR = { velha: '/tmp/velha', nova: process.cwd(), outra: process.cwd() };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
async function site(first) {
  const s = { v: first, slow: () => 0 };
  const server = http.createServer(async (q, r) => {
    let rel = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (rel === '/') rel = '/index.html';
    const v = s.v;
    const file = path.join(DIR[v], rel);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return r.writeHead(404), r.end();
    let body = fs.readFileSync(file);
    if (rel === '/index.html') body = Buffer.from(body.toString().replace('<html', `<html data-version="${v}"`));
    if (rel.startsWith('/js/')) body = Buffer.from(`${body}\n;(window.__v = window.__v || []).push('${v}');`);
    if (rel === '/sw.js' && v === 'outra') body = Buffer.from(body + '\n// outra');
    const ms = s.slow(rel);
    if (ms) await new Promise((k) => setTimeout(k, ms));
    const etag = `"${crypto.createHash('md5').update(body).digest('hex')}"`;
    const head = { 'content-type': TYPES[path.extname(rel)] || 'application/octet-stream', 'cache-control': 'max-age=600', etag };
    if (q.headers['if-none-match'] === etag) return r.writeHead(304, head), r.end();
    r.writeHead(200, head), r.end(body);
  });
  await new Promise((k) => server.listen(0, '127.0.0.1', k));
  return Object.assign(s, { url: `http://127.0.0.1:${server.address().port}/`, close: () => (server.closeAllConnections(), server.close()) });
}
const browser = await pw.chromium.launch();
let bad = 0;
async function scenario(name, first, fn) {
  const s = await site(first);
  const ctx = await browser.newContext();
  const log = [];
  try {
    let p = await ctx.newPage();
    const wrong = [];
    p.on('pageerror', (e) => wrong.push(e.message));
    const load = async ({ offline = false, again = false, go = false } = {}) => {
      await ctx.setOffline(offline);
      if (again) await p.close(), (p = await ctx.newPage());
      const t0 = Date.now();
      await (again || go ? p.goto(s.url) : p.reload());
      await p.waitForSelector('html.ready', { timeout: 40000 });
      const r = await p.evaluate(async () => ({ page: document.documentElement.dataset.version, js: window.__v, n: document.querySelectorAll('script[src]').length, caches: await Promise.all((await caches.keys()).map(async (k) => { const c = await caches.open(k); const x = await c.match('copia-inteira'); const h = await c.match('index.html'); return `${k}:${x ? await x.text() : '-'}:${h ? /data-version="(\w+)"/.exec(await h.text())?.[1] : 'vazia'}:${(await c.keys()).length}`; })) }));
      const got = [...new Set([r.page, ...r.js])].sort().join('+');
      log.push(`${offline ? 'sem internet ' : ''}${got} ${((Date.now() - t0) / 1000).toFixed(1)}s [${r.caches}]`);
      if (got.includes('+') || r.js.length < 40) throw new Error(`misturou ou faltou script: ${got}, ${r.js.length}`);
      return got;
    };
    const is = (a, b, w) => { if (a !== b) throw new Error(`${w}: ${a}, e não ${b}`); };
    const settle = (ms = 9000) => new Promise((k) => setTimeout(k, ms)); // o sw.js novo se instala e assume
    await load({ go: true });
    await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 });
    is(await load(), first, 'instalada');
    await fn({ s, load, is, settle });
    if (wrong.length) throw new Error('erro na página: ' + wrong[0]);
    console.log(`  ✓ ${name}`);
  } catch (e) {
    bad++;
    console.log(`  ✗ ${name}\n      ${String(e.message || e).split('\n')[0]}`);
  }
  console.log('      ' + log.join('\n      '));
  await ctx.close();
  s.close();
}
const slow = (ms) => (f) => (/\/(ui|views|sync)\.js$/.test(f) ? ms : 0);
await Promise.all([
  scenario('ida, com a rede boa', 'velha', async ({ s, load, is, settle }) => {
    s.v = 'nova';
    is(await load(), 'nova', 'a primeira abertura');
    await settle();
    is(await load({ offline: true }), 'nova', 'sem internet');
    is(await load({ again: true }), 'nova', 'de novo');
    s.v = 'outra';
    is(await load(), 'outra', 'a versão seguinte');
    await settle();
    is(await load({ offline: true }), 'outra', 'sem internet');
  }),
  scenario('ida, com a rede lenta', 'velha', async ({ s, load, is, settle }) => {
    s.v = 'nova'; s.slow = slow(9000);
    await load();
    await settle(20000);
    is(await load({ offline: true }), 'nova', 'sem internet, depois');
    s.v = 'outra';
    is(await load(), 'nova', 'outra versão, com a rede lenta');
    await settle(12000);
    is(await load({ again: true }), 'outra', 'na vez seguinte');
    is(await load({ offline: true }), 'outra', 'sem internet');
  }),
  scenario('ida sem internet logo depois da primeira abertura', 'velha', async ({ s, load, is }) => {
    s.v = 'nova';
    is(await load(), 'nova', 'a primeira abertura');
    is(await load({ offline: true }), 'nova', 'sem internet');
    is(await load(), 'nova', 'com internet');
  }),
  scenario('volta para a versão no ar, e ida de novo', 'nova', async ({ s, load, is, settle }) => {
    s.v = 'velha';
    is(await load(), 'velha', 'a volta');
    is(await load({ offline: true }), 'velha', 'sem internet, na hora');
    await load();
    await settle();
    is(await load({ offline: true }), 'velha', 'sem internet, com o sw.js da volta');
    is(await load({ again: true }), 'velha', 'com internet');
    s.v = 'outra';
    is(await load(), 'outra', 'a ida de novo');
    await settle();
    is(await load({ offline: true }), 'outra', 'sem internet');
    is(await load(), 'outra', 'com internet');
  }),
  scenario('volta com a rede lenta', 'nova', async ({ s, load, is, settle }) => {
    s.v = 'velha'; s.slow = slow(6000);
    is(await load(), 'nova', 'a primeira abertura');
    await settle(14000);
    is(await load(), 'velha', 'a seguinte');
    is(await load({ offline: true }), 'velha', 'sem internet');
    s.slow = () => 0;
    await load(); await settle();
    is(await load({ offline: true }), 'velha', 'sem internet, com o sw.js da volta');
  }),
]);
await browser.close();
console.log(bad ? `✗ ${bad} com problema` : '✓ todas');
process.exit(bad ? 1 : 0);
