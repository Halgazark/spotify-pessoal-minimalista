// Teste de estresse da Trilha: cliques, toques e teclas ao acaso (com semente), à procura de
// erros na página e de estados impossíveis.
//
// Uso:
//   node tests/estresse.mjs [ações] [semente] [cenários]
//
//   ações    quantas ações em cada cenário (padrão 400)
//   semente  número da sequência aleatória (padrão 1). A mesma semente repete as mesmas ações,
//            então um erro achado aqui pode ser reproduzido (com a página ocupada, a ordem do que
//            acontece por dentro pode variar um pouco).
//   cenários separados por vírgula (padrão todos): computador, celular, media, estranho, celular-estranho
//
// Cenários, ao mesmo tempo: computador 1440×900 (escuro, com mudanças de largura), celular 390×844 com toque
// e tela média 860 px (claro), cada um com os álbuns de exemplo; e, desde a 1.7.1, um computador e um celular
// com uma biblioteca estranha: nomes enormes, vazios, em árabe, com HTML e emojis, álbuns de mesmo nome,
// arquivos soltos, e músicas de 1 a 3 s, que passam sozinhas para a próxima o tempo todo.
//
// Além de cliques, toques e teclas: botão direito, Ctrl e Shift + clique, arrastar, segurar o dedo, deslizar e
// o Voltar do Android. Desde a 1.8, quatro dos cinco já começam com curvas no equalizador (a tela média, sem
// nenhuma), e, com uma janela aberta, a maioria dos cliques é nela, e os campos dela recebem textos ao acaso.
//
// Falha se aparecer erro no console, erro não tratado ou um estado impossível: música atual,
// fila ou contexto com música que não existe mais, dois menus abertos, a tela "Algo deu errado", um texto
// como "undefined" ou "NaN" na tela, algo que passa da largura da janela, um menu ou diálogo fora dela, o
// foco fora do diálogo aberto, uma curva experimentada que continua tocando sem nada na tela para salvá-la, o
// som parado com a música andando; ou se, no fim, o que está gravado não for o que a tela mostrava.
// Precisa do Playwright com Chromium, como o tests/e2e.mjs.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startServer } from './servidor.mjs';
import { strange, curves } from './estranha.mjs';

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

/* ---------- o app e o relay de mentira ---------- */
const { server, port } = await startServer({ root: ROOT });
const URL_APP = `http://127.0.0.1:${port}/index.html`;
const utf8 = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || '') ? {} : { LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' };
const browser = await pw.chromium.launch({ env: { ...process.env, ...utf8 }, args: ['--autoplay-policy=no-user-gesture-required'] });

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

const KEYS = ['Space', 'ArrowLeft', 'ArrowRight', 'Shift+ArrowLeft', 'Shift+ArrowRight', 'Shift+ArrowUp', 'Shift+ArrowDown', 'm', 's', 'r', 'l', 'q', 'f', '/', 'Escape', 'Escape', 'Alt+ArrowLeft', 'Alt+ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'Enter', 'Home', 'End', 'PageDown', 'PageUp', 'Tab', 'Tab', 'Shift+Tab', 'Shift+F10', 'Delete', 'Backspace', 'Alt+ArrowDown', 'Alt+ArrowUp', '?', 'Control+k', 'v', 'v', 'e', 'e'];
const ROUTES = ['inicio', 'busca', 'retrospectiva', 'biblioteca', 'albuns', 'artistas', 'musicas', 'curtidas', 'playlists', 'ajustes', 'equalizador', 'equalizador'];
const WORDS = ['a', 'ana', 'café', 'cancao', 'zzz', '<b>x</b>', 'lua', ' ', 'Ó', 'Domingo'];
// Nos campos das janelas: nomes (de playlist e de curva) e textos do equalizador, bons e ruins.
const TEXTS = [
  'Rock', 'Calma demais', 'plano', '', ' ', '!!!', 'nome '.repeat(12), '<img src=x>',
  'curva rock = +4 +3 +1 0 -1 0 +1 +2 +3 +3\nAna Lume | * | rock\nCéu de Abril; Ana Lume | Domingo | -2 0 0 0 +1 +1 0 0 -1 0',
  '# ===== Para dormir =====\ncurva calma = 0 0 0 0 0 -1 -2 -3 -4 -4\nCéu de Abril | * | calma\n# fim',
  'excluir curva rock', 'excluir Ana Lume | *\nexcluir curva rock', 'curva rock = 0 0 0 0 0 0 0 0 0 0',
  'curva torta = 1 2 3', 'Ana Lume | Domingo', 'Ana Lume | Domingo | nao-existe', 'um texto qualquer, sem nada de curva',
];

// Escolhe, dentro da página, um elemento clicável visível e devolve o ponto central dele.
function candidate(r) {
  const sel = 'button, a[data-go], a[href^="#"], [data-act], .tr, .card, .chip, .r-song, [role="img"][tabindex], [role="slider"], input[type=range], .range';
  // Com uma janela ou um menu aberto, quase tudo é nele: fora dali, um clique só fecharia.
  const top = [...document.querySelectorAll('#layer .menu, #layer .dlg')].pop();
  const inside = top && r < 0.8;
  if (top) r = inside ? r / 0.8 : (r - 0.8) / 0.2;
  const els = [...(inside ? top : document).querySelectorAll(sel)].filter((el) => {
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

// O que está gravado é o que a tela mostra? '' se sim.
async function saved() {
  await new Promise((r) => setTimeout(r, 1500));
  const L = V.lib;
  const S = V.store;
  if (L.importing) return '';
  const rows = new Map((await S.all('tracks')).map((t) => [t.id, t]));
  for (const t of L.tracks.values()) {
    if (t.src === 'session') continue;
    const r = rows.get(t.id);
    if (!r) return `“${t.title}” não está gravada`;
    if (!!r.liked !== !!t.liked || (r.plays || 0) !== (t.plays || 0)) return `“${t.title}”: a curtida ou a contagem gravada é outra`;
    rows.delete(t.id);
  }
  for (const id of L.spare.keys()) if (!rows.delete(id)) return 'uma cópia escondida não está gravada'; // a mesma música em outro arquivo (repetidas.js)
  if (rows.size) return `${rows.size} músicas gravadas que não estão na biblioteca`;
  const pls = new Map((await S.all('playlists')).map((p) => [p.id, p]));
  for (const p of L.playlists.values()) {
    const r = pls.get(p.id);
    if (!r || r.name !== p.name || r.ids.join() !== p.ids.join()) return `a playlist “${p.name.slice(0, 40)}” gravada é outra`;
    pls.delete(p.id);
  }
  if (pls.size) return `${pls.size} playlists gravadas que não estão na biblioteca`;
  const mode = await S.kv('eq:modo', { on: true, pct: 100 });
  if ((await S.kv('eq:texto', '')) !== V.eq.text()) return 'o texto gravado das curvas é outro';
  return mode.on === V.eq.on && mode.pct === V.eq.pct ? '' : 'o equalizador gravado está noutro estado';
}

// Estados que nunca deveriam acontecer. deep: também os que custam mais para ver.
function invariants(deep) {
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
  const page = !!V.ui.cdPage;
  if (page !== fx.inert || page !== document.documentElement.classList.contains('cd-page') || (page && !V.fluxo.on)) out.push('a página do Modo CD e o disco discordam sobre quem está na frente');
  if (app.inert !== ((V.fluxo.on && !page) || !np.hidden)) out.push(app.inert ? 'a Clássica ficou inerte sem nada na frente' : 'a Clássica responde por baixo do Fluxo ou da tela cheia');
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
  if (P.audio.volume < 0 || P.audio.volume > 1) out.push('volume fora de 0 a 1');
  if (P.ctx && !(P.ctx.pos >= -1 && P.ctx.pos < P.ctx.ids.length)) out.push('a posição está fora da lista');
  // Equalizador: a curva em uso é a que as regras mandam, e uma experimentada só toca com algo na tela para salvá-la.
  const E = V.eq;
  const t = L.tracks.get(P.current) || null;
  if (E.now && (E.now.track || null) !== t && !(t && E.now.track && E.now.track.id === t.id)) out.push('o equalizador está noutra música');
  else if (E.now && E.now.name !== E.of(t).name) out.push(`o equalizador usa “${E.now.name}”, e a música pede “${E.of(t).name}”`);
  if (E.trying && !document.querySelector('.dlg.ez-ed, .ez-use.on')) out.push('uma curva experimentada continua tocando sem nada na tela para salvá-la');
  if (E.data.errors.some((e) => !e.dup)) out.push('o app gravou um texto de curvas com erro: ' + E.data.errors[0].msg);
  if (E.data.rules.some((r) => r.curve !== V.curvas.FLAT && !E.data.curves.has(r.curve))) out.push('uma regra usa uma curva que não existe');
  const F = V.fluxo;
  const vis = (el) => !!el && !el.closest('[hidden]') && el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  if (P.ctx) {
    const c = P.ctx;
    if (c.order.length !== c.ids.length || new Set(c.order).size !== c.ids.length || c.order.some((i) => !(i >= 0 && i < c.ids.length))) out.push(`a ordem não é a da lista: ${c.order.length} de ${c.ids.length}`);
    if (c.pos >= 0 && P.current && !P.over && !P.fromQueue && c.ids[c.order[c.pos]] !== P.current) out.push(`a posição aponta para outra música: ${L.tracks.get(c.ids[c.order[c.pos]])?.title} e toca ${L.tracks.get(P.current)?.title}`);
  }
  for (const s of ['#b-play', '#fx-play', '#np-play', '#b-play-m']) {
    const el = document.querySelector(s);
    if (vis(el) && !P.waiting && (el.getAttribute('aria-label') === 'Pausar') !== P.isOn()) out.push(`${s} diz ${el.getAttribute('aria-label')} e o player está ${P.isOn() ? 'tocando' : 'parado'}`);
  }
  const cur = L.tracks.get(P.current);
  if (cur) for (const s of ['#bar-title', '#np-title', '#fx-title']) {
    const el = document.querySelector(s);
    if (vis(el) && !document.querySelector('.cd-scene, .cd-double, .air') && el.textContent.trim() !== String(cur.title).trim() && el.textContent.trim().slice(0, 30) !== String(cur.title).trim().slice(0, 30)) out.push(`${s} mostra “${el.textContent.slice(0, 40)}” e a música é “${String(cur.title).slice(0, 40)}”`);
  }
  if (P.isPlaying() && !cur) out.push('toca sem música atual');
  if (F.on && !V.ui.cdPage) {
    const st = F.state();
    if (document.querySelector('#fx-cards').hidden && (st.visual === 'encarte') === document.querySelector('#fx-book').hidden) out.push(`a Coleção ${st.visual === 'encarte' ? 'devia aparecer e está escondida' : 'aparece fora da vez'}`);
    for (const el of document.querySelectorAll('#fx .ib, #fx button, #fx h2, #fx .fx-by, #fx .fx-pill')) {
      if (!vis(el) || el.closest('#cd-body, .fx-cards, .rolo') || el.classList.contains('sr') || el.closest('.sr')) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 2 && r.height > 2 && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < -1)) { out.push(`no Modo CD, ${el.id || el.className} passa da tela: ${[r.left, r.top, r.right, r.bottom].map(Math.round)} em ${innerWidth}×${innerHeight} · “${el.textContent.trim().slice(0, 50)}” (${el.textContent.trim().length}) len=${el.dataset.len} fonte=${getComputedStyle(el).fontSize} linhas=${getComputedStyle(el).webkitLineClamp} fx=${document.querySelector('#fx').className} anim=${document.getAnimations().length}`); break; }
    }
    if (document.querySelectorAll('.cd-scene').length > 1) out.push('duas cenas da caixa ao mesmo tempo');
  }
  if (!deep) return out;
  const again = V.curvas.parse(E.lines);
  if (again.rules.length !== E.data.rules.length || [...again.curves].join() !== [...E.data.curves].join()) out.push('as curvas da memória não são as do texto');
  if (!P.audio.paused && V.som.routed() && V.som.context().state !== 'running') out.push('a música anda, e o som está parado');
  const text = document.body.innerText;
  const odd = text.match(/.{0,40}(\bundefined\b|\bNaN\b|\[object |\bnull\b).{0,40}/);
  if (odd) out.push('texto estranho na tela: ' + odd[0].replace(/\s+/g, ' '));
  const root = document.documentElement;
  if (root.scrollWidth > innerWidth + 1) out.push(`a página passa da largura (${root.scrollWidth} de ${innerWidth})`);
  const main = document.querySelector('#main');
  if (main && !main.closest('[inert]') && main.scrollWidth > main.clientWidth + 1) {
    const lim = main.getBoundingClientRect().left + main.clientWidth;
    const who = [...main.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > lim + 1).slice(-2).map((e) => `${e.tagName.toLowerCase()}.${String(e.className.baseVal ?? e.className).trim().replace(/\s+/g, '.')}`);
    // Nenhuma caixa passa: é um texto que sai da caixa dele (uma palavra enorme, que não quebra).
    const words = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    while (!who.length && words.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(words.currentNode);
      const e = words.currentNode.parentElement;
      if (range.getBoundingClientRect().right > lim + 1 && getComputedStyle(e).overflowX === 'visible') who.push(`o texto “${words.currentNode.data.trim().slice(0, 20)}” de ${e.tagName.toLowerCase()}.${e.className} em .${e.parentElement.className}`);
    }
    out.push(`a tela passa da largura (${main.scrollWidth} de ${main.clientWidth}) em ${location.hash}: ${who.join(', ')}`);
  }
  for (const el of document.querySelectorAll('#layer .menu, #layer .dlg')) {
    if (el.getAnimations({ subtree: false }).some((a) => a.playState === 'running')) continue;
    const r = el.getBoundingClientRect();
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || !r.width) out.push(`${el.classList[0] === 'menu' ? 'um menu' : 'um diálogo'} abriu invisível: ${el.textContent.trim().slice(0, 40)}`);
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`${el.classList[0] === 'menu' ? 'um menu' : 'um diálogo'} passa da tela: ${[r.left, r.top, r.right, r.bottom].map(Math.round)} em ${innerWidth}×${innerHeight}`);
  }
  const dlgs = document.querySelectorAll('#layer .dlg');
  const dlg = dlgs[dlgs.length - 1];
  if (dlg && !document.querySelector('#layer .menu') && !dlg.contains(document.activeElement)) out.push(`o foco saiu do diálogo aberto (${(dlg.querySelector('h2') || dlg).textContent.trim().slice(0, 40)}): ${document.activeElement.id || document.activeElement.className || document.activeElement.tagName}`);
  return out;
}

async function scenario(name, opts, mobile, odd, plain, cd) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark', deviceScaleFactor: 1, acceptDownloads: true, ...opts });
  // Sem seletor de pastas nativo (abriria uma janela do sistema); o app cai no <input>.
  await ctx.addInitScript((relay) => {
    delete window.showDirectoryPicker;
    window.__trilhaSync = { relays: [relay], ice: [] }; // o acaso também abre "Conectar outro aparelho"
  }, `ws://127.0.0.1:${port}/relay`);
  // Nada sai daqui: a busca de capas (um script do Deezer) recebe sempre uma lista vazia.
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.fulfill({ contentType: 'text/javascript', body: `${new URL(route.request().url()).searchParams.get('callback') || 'void '}({"data":[]})` }));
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
  if (odd) await page.evaluate(strange);
  if (!plain) await page.evaluate(curves);
  if (cd) await page.evaluate(async () => {
    V.ui.settings.layout = 'fluxo'; V.ui.settings.visual = 'encarte'; V.ui.saveSettings(); V.ruidos.setOn(true); V.fluxo.show(true, { instant: true }); V.fluxo.visual('encarte');
  });
  if (name.includes('vazi')) await page.evaluate(() => V.lib.removeTracks([...V.lib.tracks.keys()]));
  const rnd = rng(SEED * 7919 + name.length);
  const pickOf = (list) => list[Math.floor(rnd() * list.length)];
  const wait = (ms) => page.waitForTimeout(ms);
  const cdp = mobile ? await ctx.newCDPSession(page) : null;
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  for (let i = 0; i < N; i++) {
    const r = rnd();
    let act = '';
    try {
      if (r < 0.12) {
        // Gestos: o que não é um clique simples.
        const c = await page.evaluate(candidate, rnd());
        const to = { x: Math.round(rnd() * 1000), y: Math.round(rnd() * 1000) };
        if (!c) continue;
        const kind = mobile ? pickOf(['segura', 'desliza', 'desliza', 'Voltar', 'Voltar']) : pickOf(['botão direito em', 'botão direito em', 'Ctrl + clique em', 'Shift + clique em', 'arrasta', 'arrasta']);
        act = `${kind} ${kind === 'Voltar' ? '' : c.what}`;
        log.push(act);
        const vp = page.viewportSize();
        const x1 = Math.min(vp.width - 3, Math.round((to.x / 1000) * vp.width) + 1);
        const y1 = Math.min(vp.height - 3, Math.round((to.y / 1000) * vp.height) + 1);
        if (kind === 'segura') {
          await touch('touchStart', c.x, c.y);
          await wait(650);
          await touch('touchEnd');
        } else if (kind === 'desliza') {
          await touch('touchStart', c.x, c.y);
          for (let k = 1; k <= 6; k++) await touch('touchMove', c.x + ((x1 - c.x) * k) / 6, c.y + ((y1 - c.y) * k) / 6), await wait(12);
          await touch('touchEnd');
        } else if (kind === 'Voltar') {
          // No Chromium daqui, quem faz o papel do Voltar é o Esc, sem a página ver a tecla (navegador.mjs).
          await page.evaluate(() => addEventListener('keydown', (e) => e.key === 'Escape' && e.stopImmediatePropagation(), { capture: true, once: true }));
          await page.keyboard.press('Escape');
        } else if (kind === 'arrasta') {
          await page.mouse.move(c.x, c.y);
          await page.mouse.down();
          await page.mouse.move(x1, y1, { steps: 6 });
          await wait(40);
          await page.mouse.up();
        } else if (kind.startsWith('botão')) await page.mouse.click(c.x, c.y, { button: 'right' });
        else await page.mouse.click(c.x, c.y, { modifiers: [kind.startsWith('Ctrl') ? 'Control' : 'Shift'] });
      } else if (r < 0.55) {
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
        const field = page.locator('#layer > :last-child .dlg :is(input:not([type=range], [type=file]), textarea):not([readonly]):visible').first();
        if (await field.count()) {
          const s = pickOf(TEXTS);
          act = 'escreve ' + JSON.stringify(s.slice(0, 40));
          log.push(act);
          await field.fill(s, { timeout: 4000 }); // cinco cenários ao mesmo tempo: a página pode demorar a responder
          await page.waitForTimeout(60);
          continue;
        }
        const w = pickOf(WORDS);
        act = 'busca ' + JSON.stringify(w);
        log.push(act);
        await page.evaluate(() => (location.hash = 'busca'));
        await page.waitForTimeout(80);
        const box = page.locator('#q');
        // fill() escreveria até por baixo de uma janela aberta, onde ninguém alcança.
        if ((await box.isVisible().catch(() => false)) && !(await page.evaluate(() => !!document.querySelector('#layer .dlg')))) await box.fill(w);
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
        // Com o Fluxo na tela inteira, o navegador recusa mudar o tamanho da janela.
        await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
        await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 3000 });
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
    const deep = i % 4 === 3;
    let bad = await page.evaluate(invariants, deep).catch(() => []);
    // Pode ter pego a tela no meio de uma mudança (a música apagada sai do player um instante depois): só vale se durar.
    if (bad.length) {
      await page.waitForTimeout(700);
      bad = await page.evaluate(invariants, deep).catch(() => []);
    }
    for (const b of bad) note('estado', b);
    if (problems.length > 20) break;
  }
  const n = log.length;
  const lost = await page.evaluate(saved).catch((e) => 'não deu para conferir: ' + String(e.message || e).split('\n')[0]);
  if (lost) note('gravação', lost);
  await ctx.close();
  return { name, n, problems };
}

const results = [];
console.log(`Estresse: ${N} ações por cenário, semente ${SEED}`);
const PHONE = { ...pw.devices['Galaxy S24'], viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
const all = {
  computador: () => scenario('computador', {}, false),
  celular: () => scenario('celular', PHONE, true),
  media: () => scenario('tela média clara', { viewport: { width: 860, height: 760 }, colorScheme: 'light' }, false, false, true),
  estranho: () => scenario('computador com a biblioteca estranha', {}, false, true),
  'celular-estranho': () => scenario('celular com a biblioteca estranha', { ...PHONE, colorScheme: 'light', viewport: { width: 360, height: 700 } }, true, true),
};
Object.assign(all, {
  vazio: () => scenario('computador com a biblioteca vazia', {}, false, false, true),
  'vazio-celular': () => scenario('celular com a biblioteca vazia', PHONE, true, false, true),
  'cd-vazio': () => scenario('Modo CD no celular com a biblioteca vazia', PHONE, true, false, true, true),
  'cd-celular': () => scenario('Modo CD no celular', PHONE, true, false, false, true),
  'cd-computador': () => scenario('Modo CD no computador', {}, false, false, false, true),
  'cd-estranho': () => scenario('Modo CD num celular pequeno com a biblioteca estranha', { ...PHONE, viewport: { width: 320, height: 568 } }, true, true, false, true),
  'cd-deitado': () => scenario('Modo CD no celular deitado', { ...PHONE, viewport: { width: 844, height: 390 }, colorScheme: 'light' }, true, true, false, true),
  'cd-tablet': () => scenario('Modo CD no tablet', { ...PHONE, viewport: { width: 1024, height: 768 }, colorScheme: 'light' }, true, false, false, true),
});
const only = (process.argv[4] || Object.keys(all).join()).split(',');
results.push(...(await Promise.all(only.map((k) => all[k]()))));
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
