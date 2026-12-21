// Teste de estresse da Trilha: cliques, toques e teclas ao acaso (com semente), à procura de
// erros na página e de estados impossíveis.
//
// Uso:
//   node tests/estresse.mjs [ações] [semente]
//
//   ações    quantas ações em cada cenário (padrão 400)
//   semente  número da sequência aleatória (padrão 1). A mesma semente repete as mesmas ações,
//            então um erro achado aqui pode ser reproduzido.
//
// Cenários: computador 1440×900 (escuro, com mudanças de largura), celular 390×844 com toque
// e tela média 860 px (claro). Cada um começa com os álbuns de exemplo.
//
// Falha se aparecer erro no console, erro não tratado ou um estado impossível: música atual,
// fila ou contexto com música que não existe mais, dois menus abertos ou a tela "Algo deu errado".
// Precisa do Playwright com Chromium, como o tests/e2e.mjs.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const N = Math.max(1, parseInt(process.argv[2], 10) || 400);
const SEED = parseInt(process.argv[3], 10) || 1;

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
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.join(ROOT, rel === '/' ? 'index.html' : rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    return res.end('404');
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL_APP = `http://127.0.0.1:${server.address().port}/index.html`;
const utf8 = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || '') ? {} : { LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' };
const browser = await pw.chromium.launch({ env: { ...process.env, ...utf8 } });

/* ---------- acaso com semente (mulberry32) ---------- */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KEYS = ['Space', 'ArrowLeft', 'ArrowRight', 'Shift+ArrowLeft', 'Shift+ArrowRight', 'Shift+ArrowUp', 'Shift+ArrowDown', 'm', 's', 'r', 'l', 'q', 'f', '/', 'Escape', 'Escape', 'Alt+ArrowLeft', 'Alt+ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'Enter', 'Home', 'End', 'PageDown', 'PageUp', 'Tab', 'Tab', 'Shift+Tab', 'Shift+F10', 'Delete', 'Backspace', 'Alt+ArrowDown', 'Alt+ArrowUp', '?', 'Control+k', 'v', 'v'];
const ROUTES = ['inicio', 'busca', 'retrospectiva', 'biblioteca', 'albuns', 'artistas', 'musicas', 'curtidas', 'playlists', 'ajustes'];
const WORDS = ['a', 'ana', 'café', 'cancao', 'zzz', '<b>x</b>', 'lua', ' ', 'Ó', 'Domingo'];

// Escolhe, dentro da página, um elemento clicável visível e devolve o ponto central dele.
function candidate(r) {
  const sel = 'button, a[data-go], a[href^="#"], [data-act], .tr, .tile, .card, .chip, .r-song, [role="img"][tabindex], [role="slider"], input[type=range], .range';
  const els = [...document.querySelectorAll(sel)].filter((el) => {
    if (el.closest('[hidden], [inert]') || el.disabled) return false;
    const b = el.getBoundingClientRect();
    if (b.width < 2 || b.height < 2 || b.bottom < 1 || b.right < 1 || b.top > innerHeight - 1 || b.left > innerWidth - 1) return false;
    const st = getComputedStyle(el);
    return st.visibility !== 'hidden' && st.pointerEvents !== 'none';
  });
  if (!els.length) return null;
  const el = els[Math.floor(r * els.length)];
  const b = el.getBoundingClientRect();
  const x = Math.min(innerWidth - 2, Math.max(1, b.left + b.width / 2));
  const y = Math.min(innerHeight - 2, Math.max(1, b.top + b.height / 2));
  const txt = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
  const what = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.dataset.act ? `[${el.dataset.act}]` : '') + (el.dataset.go ? `[go=${el.dataset.go}]` : '') + (txt ? ` "${txt}"` : '');
  return { x, y, what };
}

// Estados que nunca deveriam acontecer.
function invariants() {
  const out = [];
  const L = V.lib;
  const P = V.player;
  if (P.current && !L.tracks.has(P.current)) out.push('a música atual não existe mais na biblioteca');
  if (P.queue.some((id) => !L.tracks.has(id))) out.push('a fila tem música que não existe mais');
  if (P.ctx && P.ctx.ids.some((id) => !L.tracks.has(id))) out.push('o contexto tem música que não existe mais');
  if (document.querySelectorAll('#layer .menu').length > 1) out.push('dois menus abertos');
  if (/Algo deu errado/.test((document.querySelector('#view') || {}).textContent || '')) out.push('tela "Algo deu errado"');
  if (!Number.isFinite(P.audio.volume)) out.push('volume inválido');
  // Fluxo (fluxo.js): na frente, com a Clássica inerte por baixo; escondido, a Clássica volta a responder.
  const fx = document.querySelector('#fx');
  const np = document.querySelector('#np');
  const app = document.querySelector('#app');
  if (fx && V.fluxo.on === fx.hidden) out.push('o Fluxo diz uma coisa e a tela mostra outra');
  if (V.fluxo.on && !np.hidden) out.push('Fluxo e tela cheia abertos juntos');
  if (app.inert !== (V.fluxo.on || !np.hidden)) out.push(app.inert ? 'a Clássica ficou inerte sem nada na frente' : 'a Clássica responde por baixo do Fluxo ou da tela cheia');
  // Até 1199px a fila flutua sobre a tela; o Fluxo e a tela cheia têm de cobri-la. Como elementFromPoint
  // pula o que está inerte, o teste tira o inert por um instante para ver a ordem de pintura.
  const q = document.querySelector('#queue');
  if ((V.fluxo.on || !np.hidden) && !q.hidden) {
    const r = q.getBoundingClientRect();
    const was = app.inert;
    app.inert = false;
    const top = r.width && r.height ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
    app.inert = was;
    if (top && q.contains(top)) out.push('a fila aparece por cima do Fluxo ou da tela cheia');
  }
  return out;
}

async function scenario(name, opts, mobile) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', deviceScaleFactor: 1, acceptDownloads: true, ...opts });
  // Sem seletor de pastas nativo (abriria uma janela do sistema); o app cai no <input>.
  await ctx.addInitScript(() => {
    delete window.showDirectoryPicker;
  });
  const page = await ctx.newPage();
  const problems = [];
  const log = [];
  const note = (kind, msg) => problems.push({ at: log.length, kind, msg, before: log.slice(-8) });
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    note('console', m.text());
  });
  page.on('pageerror', (e) => note('erro', (e.stack || e.message || String(e)).split('\n').slice(0, 3).join(' | ')));
  page.on('filechooser', (fc) => fc.setFiles([]).catch(() => {}));
  await page.goto(URL_APP);
  await page.waitForSelector('html.ready', { timeout: 20000 });
  const rnd = rng(SEED * 7919 + name.length);
  const pickOf = (list) => list[Math.floor(rnd() * list.length)];
  for (let i = 0; i < N; i++) {
    const r = rnd();
    let act = '';
    try {
      if (r < 0.55) {
        const c = await page.evaluate(candidate, rnd());
        if (!c) continue;
        act = (mobile ? 'toca ' : 'clica ') + c.what;
        log.push(act);
        if (mobile) await page.touchscreen.tap(c.x, c.y);
        else if (rnd() < 0.08) await page.mouse.dblclick(c.x, c.y);
        else await page.mouse.click(c.x, c.y);
      } else if (r < 0.8) {
        const k = pickOf(KEYS);
        act = 'tecla ' + k;
        log.push(act);
        await page.keyboard.press(k);
      } else if (r < 0.86) {
        const to = pickOf(ROUTES);
        act = 'vai para #' + to;
        log.push(act);
        await page.evaluate((to) => (location.hash = to), to);
      } else if (r < 0.91) {
        const w = pickOf(WORDS);
        act = 'busca ' + JSON.stringify(w);
        log.push(act);
        await page.evaluate(() => (location.hash = 'busca'));
        await page.waitForTimeout(80);
        const box = page.locator('#q');
        if (await box.isVisible().catch(() => false)) await box.fill(w);
      } else if (r < 0.96) {
        act = 'rola a tela';
        log.push(act);
        await page.evaluate((d) => document.querySelector('#main, main') && (document.querySelector('#main, main').scrollTop += d), Math.round((rnd() - 0.3) * 2000));
      } else if (r < 0.985 || mobile) {
        act = 'espera';
        log.push(act);
        await page.waitForTimeout(400);
      } else if (r < 0.993) {
        const w = pickOf([860, 1100, 1440]);
        act = 'largura ' + w;
        log.push(act);
        await page.setViewportSize({ width: w, height: 900 });
      } else {
        act = 'recarrega';
        log.push(act);
        await page.reload();
        await page.waitForSelector('html.ready', { timeout: 20000 });
      }
    } catch (e) {
      // Um clique que não deu (elemento sumiu, página recarregando) não é erro do app.
      if (!/Target closed|detached|navigat|Execution context/i.test(String(e))) note('teste', `${act}: ${String(e.message || e).split('\n')[0]}`);
    }
    await page.waitForTimeout(90);
    const bad = await page.evaluate(invariants).catch(() => []);
    for (const b of bad) note('estado', b);
    if (problems.length > 20) break;
  }
  const n = log.length;
  await ctx.close();
  return { name, n, problems };
}

const results = [];
console.log(`Estresse: ${N} ações por cenário, semente ${SEED}`);
results.push(await scenario('computador', {}, false));
results.push(await scenario('celular', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, true));
results.push(await scenario('tela média clara', { viewport: { width: 860, height: 760 }, colorScheme: 'light' }, false));
await browser.close();
server.close();

let fails = 0;
for (const r of results) {
  const uniq = new Map();
  for (const p of r.problems) if (!uniq.has(p.kind + p.msg)) uniq.set(p.kind + p.msg, p);
  fails += uniq.size;
  console.log(`\n${uniq.size ? '✗' : '✓'} ${r.name}: ${r.n} ações${uniq.size ? `, ${uniq.size} problema(s)` : ''}`);
  for (const p of uniq.values()) {
    console.log(`  [${p.kind}] depois da ação ${p.at}: ${p.msg}`);
    if (p.before.length) console.log('    últimas ações: ' + p.before.join(' → '));
  }
}
console.log(`\n${fails ? '✗' : '✓'} estresse ${fails ? `com ${fails} problema(s)` : 'sem problemas'} (semente ${SEED})`);
process.exit(fails ? 1 : 0);
