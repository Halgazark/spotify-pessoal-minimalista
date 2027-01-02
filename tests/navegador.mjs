// Base dos testes de tela (tests/playlists.mjs, fluxo.mjs e imagens.mjs): acha o Playwright, entrega o app
// (servidor.mjs), abre o Chromium e conta as etapas.
//
//   const t = await start();
//   const g = await t.open('computador', { viewport: { width: 1360, height: 820 } });
//   await g.step('o que se espera', async () => ok(await g.js(() => …), 'o que deu errado'));
//   await t.done(); // mostra o resultado e sai com 1 se algo falhou ou se houve erro no console
//
// Cada open() é um perfil novo, com as músicas de exemplo; dois grupos podem correr ao mesmo tempo.
// start({ args }) passa opções ao Chromium; start({ expected: /…/ }) deixa passar os erros de console que o
// teste provoca de propósito; start({ root, home }) entrega outra pasta e abre o app noutro lugar dela
// (tests/amigos.mjs); t.port é a porta do site e do relay de mentira, e t.devices, os
// aparelhos do Playwright. O terceiro argumento de open(label, opts, before) recebe o contexto antes de a
// página abrir (rotas, scripts).
// CAPTURAS=pasta guarda as fotos pedidas com g.shot(nome) e uma de cada etapa que falhar.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startServer } from './servidor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.env.CAPTURAS ? path.resolve(process.env.CAPTURAS) : null;

export function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}
export const PC = { viewport: { width: 1360, height: 820 } };
export const PHONE = 'Galaxy S24'; // um Android do Playwright: toque, e o botão Voltar pelo CloseWatcher
// O prazo para uma música de exemplo tocar. Elas são compostas na hora: uns 4 segundos com o computador
// livre, e até 40 com vários testes juntos. Um arquivo de verdade abre em uns 15 ms, então demora aqui não é do app.
export const COMPOSE = 60000;

// Uma pessoa não toca em dois botões diferentes, no mesmo lugar da tela, com menos de um terço de segundo entre eles: o segundo toque
// de dois tão juntos é do primeiro botão, e a Trilha o deixa de lado (stray, em ui.js). O robô toca mais depressa do que isso, e aqui
// ele espera. Toques seguidos no mesmo botão continuam no ritmo do teste.
export function fingers(p) {
  const last = { who: '', x: -99, y: -99, at: 0 };
  const pace = async (who, x, y) => {
    const left = 400 - (Date.now() - last.at);
    if (left > 0 && who !== last.who && Math.hypot(x - last.x, y - last.y) < 40) await p.waitForTimeout(left);
    Object.assign(last, { who, x, y });
  };
  const done = () => void (last.at = Date.now());
  const screen = p.touchscreen.tap.bind(p.touchscreen);
  p.touchscreen.tap = async (x, y) => {
    await pace(`${x} ${y}`, x, y);
    await screen(x, y);
    done();
  };
  const Locator = Object.getPrototypeOf(p.locator('html'));
  if (!Locator.fingers) {
    const { tap } = Locator;
    Locator.fingers = new WeakMap(); // de cada página, o dedo dela
    Locator.tap = async function (o) {
      const finger = Locator.fingers.get(this.page());
      const r = finger && (await this.boundingBox().catch(() => null));
      if (r) await finger.pace(String(this), r.x + r.width / 2, r.y + r.height / 2);
      await tap.call(this, o);
      finger?.done();
    };
  }
  Locator.fingers.set(p, { pace, done });
}

export async function start({ args = [], expected = null, root = ROOT, home = '/index.html' } = {}) {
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
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  const { server, port } = await startServer({ root });
  // Sem locale UTF-8 (comum em contêineres), o Chromium troca os acentos dos nomes de arquivo.
  const utf8 = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || '') ? {} : { LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' };
  const browser = await pw.chromium.launch({ env: { ...process.env, ...utf8 }, args: ['--autoplay-policy=no-user-gesture-required', ...args] });
  let passed = 0;
  const failed = [];
  const errors = [];
  const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70);

  async function open(label, opts = {}, before = null) {
    if (typeof opts === 'string') opts = pw.devices[opts];
    const ctx = await browser.newContext({ serviceWorkers: 'block', colorScheme: 'dark', ...opts });
    // A conexão entre aparelhos só fala com o relay de mentira daqui: um teste nunca toca nos servidores públicos.
    await ctx.addInitScript((relay) => (window.__trilhaSync = { relays: [relay], ice: [] }), `ws://127.0.0.1:${port}/relay`);
    // Nem nos serviços de imagens e de letras: quem testa uma busca põe a rota dela por cima, em before.
    await ctx.route(/^https:\/\/(?:musicbrainz\.org|coverartarchive\.org|(?:[^/]+\.)?archive\.org|lrclib\.net|api\.deezer\.com|[^/]+\.dzcdn\.net)\//, (route) => route.abort());
    if (before) await before(ctx);
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    if (opts.hasTouch) fingers(p);
    p.on('console', (m) => m.type() === 'error' && !(expected && expected.test(m.text())) && errors.push(`[${label}] ${m.text()}`));
    p.on('pageerror', (e) => errors.push(`[${label}] ${e.message}`));
    await p.goto(`http://127.0.0.1:${port}${home}`);
    await p.waitForSelector('html.ready', { timeout: 20000 });
    const js = (fn, arg) => p.evaluate(fn, arg);
    // Sempre com um motivo: a mensagem de tempo esgotado do Playwright não diz o que faltou. Uma função async (que lê o
    // banco, por exemplo) é chamada daqui até devolver algo: o waitForFunction toma a promessa dela por um "sim".
    const until = async (fn, arg, msg, timeout = 8000) => {
      const late = () => new Error('não aconteceu: ' + (msg || String(fn).slice(0, 140)));
      if (fn.constructor.name !== 'AsyncFunction') {
        return p.waitForFunction(fn, arg, { timeout, polling: 50 }).catch(() => {
          throw late();
        });
      }
      for (const end = Date.now() + timeout; !(await p.evaluate(fn, arg).catch(() => false)); await p.waitForTimeout(50)) if (Date.now() > end) throw late();
    };
    const shot = async (name) => SHOTS && p.screenshot({ path: path.join(SHOTS, slug(name) + '.png') });
    async function step(name, fn) {
      const at = Date.now();
      try {
        await fn();
        passed++;
        console.log(`  ✓ ${label}: ${name} (${((Date.now() - at) / 1000).toFixed(1)} s)`);
      } catch (e) {
        failed.push(`${label}: ${name}`);
        console.log(`  ✗ ${label}: ${name}\n      ${String((e && e.message) || e).split('\n')[0]}`);
        await shot('falha ' + label + ' ' + name)?.catch?.(() => {});
        // Uma janela, um menu ou o botão do mouse que ela deixou no meio não faz as próximas falharem também.
        await p.mouse.up().catch(() => {});
        await js(() => (V.ui.closeMenu(), V.ui.closeDialogs())).catch(() => {});
      }
    }
    // Dedo de verdade (protocolo do Chrome): os eventos de toque e de ponteiro saem como num celular. touchCancel: o
    // sistema tomou o gesto (o Voltar pela borda da tela, uma ligação).
    let cdp = null;
    const touch = async (type, x, y, at) => {
      if (!cdp) cdp = await ctx.newCDPSession(p);
      await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: /End|Cancel/.test(type) ? [] : [{ x, y, id: 1 }], ...(at && { timestamp: at / 1000 }) });
    };
    // hold: quanto fica parado antes de soltar (sem isso, o gesto termina com velocidade). pace: a hora que cada passo
    // diz ter, em ms desde o anterior, para um peteleco ter a mesma velocidade numa máquina lenta.
    async function swipe(x0, y0, x1, y1, { steps = 10, hold = 0, pace = 0, during } = {}) {
      const from = Date.now();
      const at = (i) => pace && from + i * pace;
      await touch('touchStart', x0, y0, at(0));
      for (let i = 1; i <= steps; i++) {
        await touch('touchMove', x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps, at(i));
        await p.waitForTimeout(14);
      }
      if (hold) await p.waitForTimeout(hold);
      if (during) await during();
      await touch('touchEnd', 0, 0, at(steps + 1));
    }
    // O botão Voltar do Android. No Chromium daqui, quem aciona o CloseWatcher é o Esc: a página não vê a
    // tecla, para conferir só o caminho do Voltar.
    async function back() {
      await js(() => addEventListener('keydown', (e) => e.key === 'Escape' && e.stopImmediatePropagation(), { capture: true, once: true }));
      await p.keyboard.press('Escape');
      await p.waitForTimeout(450);
    }
    return {
      p, js, until, step, shot, touch, swipe, back, close: () => ctx.close(),
      touches: !!opts.hasTouch, // celular: tocar (tap) em vez de clicar
      menu: (text) => p.locator('#layer .menu button', { hasText: text }).first().click(),
      toast: (text) => until((t) => [...document.querySelectorAll('#toasts .toast')].some((x) => x.textContent.includes(t)), text, `aviso “${text}”`),
      // As músicas de exemplo são sintetizadas na hora: a primeira pode levar alguns segundos.
      playing: (title) => until((t) => V.player.isPlaying() && (!t || V.lib.tracks.get(V.player.current).title === t), title || null, 'tocar ' + (title || 'alguma música'), COMPOSE),
      album: (title, index = null) => js(([t, index]) => V.ui.playCtx('album:' + [...V.lib.albums.values()].find((a) => a.title === t).id, { index }), [title, index]),
    };
  }

  async function done() {
    await browser.close();
    server.close();
    const odd = [...new Set(errors)];
    if (odd.length) console.log('\nErros no console da página:\n  ' + odd.join('\n  '));
    console.log(`\n${failed.length || odd.length ? '✗' : '✓'} ${passed}/${passed + failed.length} etapas${odd.length ? `, ${odd.length} erros no console` : ''}`);
    process.exit(failed.length || odd.length ? 1 : 0);
  }
  return { open, done, port, devices: pw.devices };
}
