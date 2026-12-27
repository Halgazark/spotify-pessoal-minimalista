// Testes da permissão de rede local do Android 17, sem navegador: a conferência silenciosa do service
// worker (lanState, em sw.js) e o módulo js/rede.js (V.rede), com o navegador simulado.
// Uso: node tests/permissao.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
let fails = 0;
let checks = 0;
const eq = (got, want, label) => {
  checks++;
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g !== w) {
    fails++;
    console.log(`✗ ${label}\n    obtido:   ${g}\n    esperado: ${w}`);
  }
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Um pedido que espera para sempre (ninguém responde) até ser cancelado.
const hang = (signal, onAbort = () => {}) =>
  new Promise((_, no) => signal && signal.addEventListener('abort', () => (onAbort(), no(new Error('AbortError')))));
const refused = () => Promise.reject(new TypeError('Failed to fetch'));

/* ---------- sw.js: lanState ---------- */
// net(host, vez) diz o que acontece com um pedido a um endereço da rede local; site(), com o do próprio site.
function worker(net, { onLine = true, site = async () => ({ ok: true }) } = {}) {
  const asked = [];
  const on = {};
  const ctx = {
    console, setTimeout, clearTimeout, AbortController, performance, URL, Request: class {}, Response: class {}, caches: {},
    navigator: { onLine },
    fetch: (url, o = {}) => {
      if (!/^https:\/\//.test(url)) return asked.push('site'), site();
      const host = new URL(url).hostname;
      asked.push(host);
      return net(host, asked.filter((h) => h === host).length, o.signal);
    },
  };
  ctx.self = { addEventListener: (t, fn) => (on[t] = fn), location: new URL('https://trilha.test/sw.js') };
  vm.createContext(ctx);
  vm.runInContext(read('sw.js'), ctx, { filename: 'sw.js' });
  const ask = (data = { t: 'rede-local' }) =>
    new Promise((resolve) => {
      const waits = [];
      on.message({ data, ports: [{ postMessage: resolve }], waitUntil: (p) => waits.push(p) });
      if (!waits.length) resolve('ignorado');
    });
  return { ask, asked, on };
}
const swTests = [
  async () => {
    const w = worker((h, n, signal) => hang(signal));
    const t0 = Date.now();
    eq((await w.ask()).st, 'ok', 'sw: ninguém responde e ninguém recusa: liberada');
    eq(Date.now() - t0 >= 1400 && Date.now() - t0 < 2500, true, 'sw: espera 1,5 s antes de dizer que está liberada');
    eq(w.asked.includes('site'), false, 'sw: liberada, não precisa conferir a internet');
  },
  async () => {
    const w = worker(refused);
    const t0 = Date.now();
    const r = await w.ask();
    eq(r.st, 'falta', 'sw: tudo recusado na hora: falta a permissão');
    eq(r.ms >= 0 && r.ms < 200, true, 'sw: diz em quanto tempo foi recusada');
    eq(Date.now() - t0 < 1000, true, 'sw: recusa na hora, resposta na hora');
    eq(w.asked.filter((h) => h === 'site').length, 1, 'sw: antes de dizer que falta, confere a internet');
    eq(w.asked.filter((h) => h === '192.168.0.250').length, 2, 'sw: e tenta de novo');
  },
  async () => eq((await worker(refused, { site: refused }).ask()).st, '', 'sw: sem internet de verdade: não dá para saber'),
  async () => {
    const w = worker(refused, { onLine: false });
    eq((await w.ask()).st, '', 'sw: aparelho sem rede: não dá para saber');
    eq(w.asked, [], 'sw: aparelho sem rede: não pede nada');
  },
  async () => eq((await worker((h, n, signal) => (h === '10.0.0.250' ? hang(signal) : refused())).ask()).st, 'ok', 'sw: um só à espera basta (o roteador recusou os outros)'),
  async () => {
    const t0 = Date.now();
    eq((await worker((h, n, signal) => (h === '192.168.1.250' ? Promise.resolve({ type: 'opaque' }) : hang(signal))).ask()).st, 'ok', 'sw: alguém respondeu: liberada');
    eq(Date.now() - t0 < 1000, true, 'sw: alguém respondeu: nem espera');
  },
  async () => eq((await worker((h, n, signal) => (n === 1 ? refused() : hang(signal))).ask()).st, 'ok', 'sw: recusado só na primeira vez (a rede acordando): liberada'),
  async () => {
    const w = worker(refused);
    await w.ask({ t: 'rede-local', near: '192.168.7' });
    eq(w.asked.includes('192.168.7.250') && w.asked.includes('192.168.0.250'), true, 'sw: usa também a rede do próprio aparelho');
    const x = worker(refused);
    await x.ask({ t: 'rede-local', near: 'exemplo.com/?' });
    eq(x.asked.some((h) => /exemplo/.test(h)), false, 'sw: um endereço que não é de rede é ignorado');
  },
  async () => {
    const w = worker(refused);
    eq(await w.ask({ t: 'outra coisa' }), 'ignorado', 'sw: outra mensagem é ignorada');
    eq(w.asked, [], 'sw: outra mensagem não pede nada');
  },
];

/* ---------- js/rede.js ---------- */
const CHROME = { platform: 'Android', brands: [{ brand: 'Not_A Brand' }, { brand: 'Chromium' }, { brand: 'Google Chrome' }] };
// sw(vez, mensagem): o que o service worker responde; page(signal): o pedido feito pela página.
function phone({ ver = '17.0.0', uad = CHROME, ua = 'Mozilla/5.0 (Linux; Android 10; K) Chrome/159.0.0.0 Mobile', sw = null, page = (signal) => hang(signal), type = 'wifi', site = '', touch = false } = {}) {
  const log = { sw: [], page: 0, aborted: 0, events: [] };
  const change = [];
  const hear = { conn: [], sw: [] };
  const ctx = {
    console, setTimeout, clearTimeout, AbortController, MessageChannel, EventTarget, CustomEvent,
    matchMedia: (q) => ({ matches: touch && /coarse/.test(q) }),
    navigator: {
      userAgent: ua,
      userAgentData: uad && { ...uad, getHighEntropyValues: async () => ({ platformVersion: ver }) },
      connection: { type, addEventListener: (t, fn) => hear.conn.push(fn) },
      serviceWorker: sw && {
        controller: {
          postMessage: (m, [port]) => {
            log.sw.push(m);
            const r = sw(log.sw.length, m);
            if (r) port.postMessage(r);
          },
        },
        addEventListener: (t, fn) => hear.sw.push(fn),
      },
      permissions: site ? { query: async ({ name }) => (name === 'local-network' ? { state: site, addEventListener: (t, fn) => change.push(fn) } : Promise.reject(new TypeError(name))) } : undefined,
    },
    document: { visibilityState: 'visible', addEventListener() {}, createElement: () => ({}) },
    fetch: (url, o) => {
      log.page++;
      log.url = url;
      o.signal.addEventListener('abort', () => log.aborted++);
      return page(o.signal);
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['js/util.js', 'js/rede.js']) vm.runInContext(read(f), ctx, { filename: f });
  const V = ctx.V;
  V.on('rede', (e) => log.events.push(`${e.was || '-'}>${e.now || '-'}`));
  return { V, N: V.rede, log, ctx, hear, nav: ctx.navigator };
}
const pageTests = [
  async () => {
    const { N, log } = phone({ uad: { platform: 'Windows', brands: [{ brand: 'Microsoft Edge' }] }, ua: 'Mozilla/5.0 (Windows NT 10.0) Edg/159', ver: '15.0.0', sw: () => ({ st: 'falta' }) });
    eq([await N.check(), N.os, N.browser, N.report(), log.sw.length], ['', 'Windows 11', 'Edge', '', 0], 'computador: nada a conferir, e sabe que é o Windows 11');
    N.works();
    eq(N.state, '', 'computador: a conexão abrir não muda nada');
    const w10 = phone({ uad: { platform: 'Windows', brands: [] }, ua: 'Windows', ver: '10.0.0' });
    await w10.N.check();
    eq([w10.N.os, w10.N.browser], ['Windows 10', ''], 'computador: Windows 10, navegador que não se apresenta');
  },
  async () => {
    const { N, log } = phone({ ver: '16.0.0', sw: () => ({ st: 'falta' }) });
    eq([await N.check(), N.os, N.report(), log.sw.length], ['', 'Android 16', '', 0], 'Android 16: não precisa da permissão');
  },
  async () => {
    const { N, log } = phone({ sw: () => ({ st: 'falta', ms: 4 }) });
    eq([await N.check(), N.os, N.browser, N.report(), N.ms], ['falta', 'Android 17', 'Chrome', 'falta', 4], 'Android 17 sem a permissão');
    eq(log.events, ['->falta'], 'Android 17: avisa a tela uma vez');
    await N.check();
    eq([log.sw.length, log.events.length, log.page], [2, 1, 0], 'conferir de novo não repete o aviso nem faz a página pedir nada');
  },
  async () => {
    const { N } = phone({ sw: () => ({ st: 'ok' }) });
    eq([await N.check(), N.report()], ['ok', 'ok'], 'Android 17 com a permissão');
  },
  async () => {
    const fire = (v) => phone({ uad: null, ua: `Mozilla/5.0 (Android ${v}; Mobile; rv:150.0) Gecko/150.0 Firefox/150.0`, sw: () => ({ st: 'falta' }) });
    const a = fire(17);
    eq([await a.N.check(), a.N.browser, a.N.os], ['falta', 'Firefox', 'Android 17'], 'Firefox: a versão vem do texto do navegador');
    const b = fire(14);
    eq([await b.N.check(), b.N.os, b.log.sw.length], ['', 'Android 14', 0], 'Firefox no Android 14: não precisa da permissão');
    const c = fire(10);
    eq([await c.N.check(), c.N.os, c.log.sw.length], ['falta', 'Android', 1], 'Android de versão desconhecida (10 pode ser um número fixo): confere também');
  },
  async () => {
    // O Chrome de um tablet abre os sites no modo computador: diz que é um Linux, sem versão. Quem o entrega é o toque.
    const linux = { uad: { ...CHROME, platform: 'Linux' }, ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36', ver: '', sw: () => ({ st: 'falta' }) };
    const a = phone({ ...linux, touch: true });
    eq([await a.N.check(), a.N.os, a.N.browser, a.log.sw.length], ['falta', 'Android', 'Chrome', 1], 'tablet no modo computador: confere a permissão');
    const b = phone(linux);
    eq([await b.N.check(), b.N.os, b.log.sw.length], ['', '', 0], 'computador com Linux e mouse: nada a conferir');
  },
  async () => {
    const { N } = phone({ page: refused });
    eq([await N.check(), N.report(), N.suspect()], ['', 'talvez', true], 'sem service worker: não dá para conferir, mas o Android 17 pode exigir');
    eq([await N.ask(), N.asked, N.report()], ['', true, ''], 'depois de pedir uma vez, deixa de suspeitar');
  },
  async () => {
    const { N } = phone({ sw: () => 'falta' });
    eq(await N.check(), '', 'resposta num formato que não é o dela: não dá para saber');
  },
  async () => {
    // A pessoa aceita os avisos: o pedido da página fica parado, e a terceira conferência já passa.
    const { N, log } = phone({ sw: (n) => ({ st: n < 4 ? 'falta' : 'ok' }) });
    const going = N.ask();
    eq(N.asking, true, 'pedindo');
    eq(N.ask() === going, true, 'pedir de novo no meio espera o mesmo pedido');
    eq([await going, N.asking, N.asked], ['ok', false, true], 'aceitou');
    eq([log.page, log.aborted, /^https:\/\/192\.168\./.test(log.url)], [1, 1, true], 'um pedido só, a um endereço de rede local, cancelado no fim');
    eq(log.events, ['->falta', 'falta>ok'], 'a tela fica sabendo na hora');
  },
  async () => {
    // Recusou (ou o navegador nem perguntou), e aceitou depois um aviso que ficou na tela.
    const { N, log } = phone({ page: refused, sw: (n) => ({ st: n < 4 ? 'falta' : 'ok' }) });
    eq([await N.ask(), N.asked, N.asking], ['falta', true, false], 'recusou');
    await sleep(6500); // confere a cada 3 s
    eq([N.state, log.events.at(-1)], ['ok', 'falta>ok'], 'aceitou depois: a Trilha percebe sozinha');
  },
  async () => {
    const { N, log } = phone({ sw: () => ({ st: 'ok' }) });
    eq([await N.ask(), log.page], ['ok', 0], 'com a permissão, não pede nada');
  },
  async () => {
    const { N, log } = phone({ sw: () => ({ st: 'falta' }) });
    await N.check();
    N.works();
    eq([N.state, await N.check(), log.sw.length], ['ok', 'ok', 1], 'a conexão direta abriu: não falta nada, e não confere mais');
  },
  async () => {
    const { N, log, hear, nav } = phone({ type: 'cellular', sw: () => ({ st: 'falta' }) });
    eq([await N.check(), log.sw.length], ['', 0], 'no 4G, não há rede local para conferir');
    hear.conn[0]();
    nav.connection.type = 'wifi';
    hear.conn[0]();
    hear.conn[0]();
    await sleep(1700);
    eq([N.state, log.sw.length], ['falta', 1], 'chegou no Wi-Fi: confere, uma vez só (o evento também vem quando a velocidade muda)');
    N.works();
    nav.connection.type = 'cellular';
    hear.conn[0]();
    nav.connection.type = 'wifi';
    hear.conn[0]();
    await sleep(1700);
    eq(N.state, 'falta', 'outra rede: o que se sabia da anterior não vale mais');
  },
  async () => {
    // Primeira abertura depois da atualização: o service worker de antes não responde, e o novo assume.
    const { N, log, hear } = phone({ sw: (n) => (n === 1 ? null : { st: 'falta' }) });
    const going = N.check();
    await sleep(20);
    eq([N.state, log.sw.length], ['', 1], 'o service worker antigo não conhece a pergunta');
    hear.sw[0]();
    eq([await going, log.sw.length], ['falta', 2], 'o novo assumiu: pergunta a ele, sem esperar o antigo');
  },
  async () => {
    const { N, log } = phone({ sw: () => ({ st: 'ok' }) });
    for (const a of ['192.168.7.23', '201.10.1.2', 'fe80::1', 'abc.local', '172.40.0.1']) N.saw(a);
    await N.check();
    eq(log.sw[0], { t: 'rede-local', near: '192.168.7' }, 'o endereço do Wi-Fi ajuda a conferir; os outros não contam');
  },
  async () => {
    const { N, V, log } = phone({ sw: () => ({ st: 'falta' }) });
    V.copia = { dormant: true };
    eq([await N.check(), log.sw.length], ['', 0], 'uma cópia parada da Trilha não fala com a rede');
  },
  async () => {
    const { N, log } = phone({ site: 'prompt', sw: () => ({ st: 'ok' }) });
    await sleep(5);
    eq(N.site, 'prompt', 'a permissão "Rede local" do navegador');
    eq(log.events, [], 'ler a permissão não avisa ninguém');
  },
];

await Promise.all([...swTests, ...pageTests].map((t) => t()));
console.log(`${fails ? '✗' : '✓'} ${checks - fails}/${checks} verificações da permissão de rede local`);
process.exit(fails ? 1 : 0);
