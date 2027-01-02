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
  return { ask, asked, on, nav: ctx.navigator };
}
// A rede em que o aparelho está é 192.168.7.x, e ele é o 23. O Android 17 sem a permissão recusa na hora os endereços dela, e
// só os dela: os das outras faixas ficam sem resposta, com ou sem a permissão (medido num Android 17 com o Chrome 149).
const ME = { t: 'rede-local', me: '192.168.7.23' };
const inside = (h) => h.startsWith('192.168.7.');
const denied = (h, n, signal) => (inside(h) ? refused() : hang(signal));
// Com a permissão: o roteador recusa (ou atende), e não há mais ninguém. O sistema procura um endereço vazio por uns 2,3 s, e
// todos os pedidos que esperam por ele terminam juntos: um pedido novo ao mesmo endereço pega a procura no meio (também medido).
const allowed = (search = {}) => (h, n, signal) => {
  if (h === '192.168.7.1') return refused();
  const now = Date.now();
  if (!(search[h] > now)) search[h] = now + 2300;
  return new Promise((_, no) => {
    const t = setTimeout(no, search[h] - now, new TypeError('Failed to fetch'));
    signal.addEventListener('abort', () => (clearTimeout(t), no(new Error('AbortError'))));
  });
};
const swTests = [
  async () => {
    const w = worker(denied);
    const t0 = Date.now();
    const r = await w.ask(ME);
    eq([r.v, r.st], [2, 'falta'], 'sw: a rede daqui recusada na hora: falta a permissão');
    eq(r.ms >= 0 && r.ms < 200, true, 'sw: diz em quanto tempo foi recusada');
    eq(Date.now() - t0 < 1000, true, 'sw: recusa na hora, resposta na hora');
    eq(w.asked.filter((h) => h === 'site').length, 1, 'sw: antes de dizer que falta, confere a internet');
    eq(w.asked.filter((h) => h === '192.168.7.1').length, 2, 'sw: e tenta de novo');
    eq([w.asked.filter((h) => h !== 'site' && !inside(h)), w.asked.includes('192.168.7.23')], [[], false], 'sw: só bate na rede daqui, e nunca no próprio aparelho');
  },
  async () => {
    const w = worker(allowed());
    eq((await w.ask(ME)).st, 'ok', 'sw: o roteador recusa e um vizinho espera: a rede respondeu, liberada');
    eq(w.asked.includes('site'), false, 'sw: liberada, não precisa conferir a internet');
    eq([(await w.ask(ME)).st, (await w.ask(ME)).st], ['ok', 'ok'], 'sw: e diz o mesmo nas conferências seguintes');
  },
  async () => {
    const slow = worker((h, n, signal) => (h === '192.168.7.19' && n === 1 ? hang(signal) : refused()));
    eq((await slow.ask(ME)).st, '', 'sw: sem a permissão, uma recusa que demorou não vale por liberada');
  },
  async () => {
    const w = worker((h, n, signal) => hang(signal));
    const t0 = Date.now();
    const r = await w.ask(ME);
    eq([r.st, r.mute], ['', true], 'sw: ninguém responde e ninguém recusa: esperar não prova nada');
    eq(Date.now() - t0 < 2500, true, 'sw: e não demora mais que 1,5 s');
  },
  async () => {
    const w = worker(denied);
    eq([(await w.ask({ t: 'rede-local' })).st, w.asked], ['', []], 'sw: sem o endereço daqui, não pede nada nem chuta');
    for (const me of ['exemplo.com/?', '192.168.7', '1.2.3.4.5']) eq([(await w.ask({ t: 'rede-local', me })).st, w.asked], ['', []], `sw: “${me}” não é um endereço`);
  },
  async () => eq((await worker(denied, { site: refused }).ask(ME)).st, '', 'sw: sem internet de verdade: não dá para saber'),
  async () => {
    const w = worker(denied, { onLine: false });
    eq((await w.ask(ME)).st, '', 'sw: aparelho sem rede: não dá para saber');
    eq(w.asked, [], 'sw: aparelho sem rede: não pede nada');
  },
  async () => {
    const t0 = Date.now();
    eq((await worker((h, n, signal) => (h === '192.168.7.1' ? Promise.resolve({ type: 'opaque' }) : hang(signal))).ask(ME)).st, 'ok', 'sw: alguém respondeu: liberada');
    eq(Date.now() - t0 < 1000, true, 'sw: alguém respondeu: nem espera');
  },
  async () => eq((await worker((h, n, signal) => (n === 1 ? refused() : hang(signal))).ask(ME)).st, '', 'sw: tudo recusado só na primeira vez (a rede acordando): não dá para saber'),
  async () => eq((await worker((h, n, signal) => (n === 1 || h === '192.168.7.1' ? refused() : hang(signal))).ask(ME)).st, '', 'sw: a permissão chegou no meio: ainda não diz nada'),
  async () => {
    const w = worker(denied);
    await w.ask({ t: 'rede-local', me: '172.20.10.5' });
    eq([...new Set(w.asked)].sort().filter((h) => !/^172\.20\.10\.([1-9]|1[0-4])$/.test(h)), [], 'sw: no hotspot de um iPhone (16 endereços), não sai dele');
    const x = worker(denied);
    await x.ask({ t: 'rede-local', me: '192.168.43.1' });
    eq([x.asked.includes('192.168.43.1'), x.asked.length > 0], [false, true], 'sw: o aparelho que faz o hotspot não bate em si mesmo');
  },
  async () => {
    const w = worker(denied);
    w.nav.userAgentData = { getHighEntropyValues: async () => ({ platform: 'Android', platformVersion: '17.0.0' }) };
    eq((await w.ask(ME)).ver, 17, 'sw: diz a versão do Android');
    w.nav.userAgentData = { getHighEntropyValues: async () => ({ platform: 'Linux', platformVersion: '6.5' }) };
    eq((await w.ask(ME)).ver, 0, 'sw: a versão de outro sistema não é a do Android');
  },
  async () => {
    const w = worker(denied);
    eq(await w.ask({ t: 'outra coisa' }), 'ignorado', 'sw: outra mensagem é ignorada');
    eq(w.asked, [], 'sw: outra mensagem não pede nada');
  },
];

/* ---------- js/rede.js ---------- */
const CHROME = { platform: 'Android', brands: [{ brand: 'Not_A Brand' }, { brand: 'Chromium' }, { brand: 'Google Chrome' }] };
// sw(vez, mensagem): o que o service worker responde; page(signal): o pedido feito pela página.
function phone({ ver = '17.0.0', uad = CHROME, ua = 'Mozilla/5.0 (Linux; Android 10; K) Chrome/159.0.0.0 Mobile', sw = null, page = (signal) => hang(signal), type = 'wifi', site = '', touch = false, addrs = ['192.168.7.23'], focus = () => true } = {}) {
  const log = { sw: [], page: 0, aborted: 0, events: [], pcs: 0, closed: 0 };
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
            if (r) port.postMessage(typeof r === 'object' ? { v: 2, ...r } : r);
          },
        },
        addEventListener: (t, fn) => hear.sw.push(fn),
      },
      permissions: site ? { query: async ({ name }) => (name === 'local-network' ? { state: site, addEventListener: (t, fn) => change.push(fn) } : Promise.reject(new TypeError(name))) } : undefined,
    },
    document: { visibilityState: 'visible', addEventListener() {}, createElement: () => ({}), hasFocus: () => focus() },
    // Uma conexão de descarte: o navegador do Android mostra o endereço da rede (e, no 4G, o da operadora, com custo alto).
    RTCPeerConnection: class {
      constructor() {
        log.pcs++;
      }
      createDataChannel() {}
      close() {
        this.over = true;
        log.closed++;
      }
      async setLocalDescription() {
        for (const a of [...addrs, null]) await 0, this.over || this.onicecandidate({ candidate: a && { candidate: /\s/.test(a) ? a : `candidate:1 1 udp 2122260223 ${a} 40000 typ host generation 0 network-id 1 network-cost 10` } });
      }
    },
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
    const d = phone({ uad: null, ua: 'Mozilla/5.0 (Android 17; Mobile; rv:150.0) Gecko/150.0 Firefox/150.0', sw: () => ({ st: '' }) });
    eq([await d.N.check(), d.N.report(), d.N.unsure()], ['', 'talvez', true], 'um navegador que só fica esperando: pode faltar, e diz isso ao outro aparelho');
  },
  async () => {
    // O Chrome de um tablet abre os sites no modo computador: diz que é um Linux, sem versão. Quem o entrega é o toque.
    const linux = { uad: { ...CHROME, platform: 'Linux' }, ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36', ver: '', sw: () => ({ st: 'falta' }) };
    const a = phone({ ...linux, touch: true });
    eq([await a.N.check(), a.N.os, a.N.browser, a.log.sw.length], ['falta', 'Android', 'Chrome', 1], 'tablet no modo computador: confere a permissão');
    const b = phone(linux);
    eq([await b.N.check(), b.N.os, b.log.sw.length, b.log.pcs], ['', '', 0, 0], 'computador com Linux e mouse: nada a conferir');
    // O relato de 2 de janeiro de 2027: a versão não aparecia, e a conferência não provava nada.
    const c = phone({ ...linux, touch: true, sw: () => ({ st: '' }) });
    eq([await c.N.check(), c.N.report()], ['', 'talvez'], 'tablet sem versão e sem prova: pode faltar, e não “liberada”');
    const d = phone({ ...linux, touch: true, sw: () => ({ st: 'falta', ver: 17 }) });
    eq([await d.N.check(), d.N.ver, d.N.os], ['falta', 17, 'Android 17'], 'o service worker sabe a versão que a página não sabe');
    const e = phone({ ...linux, touch: true, sw: () => ({ st: 'falta', ver: 16 }) });
    eq([await e.N.check(), e.N.os, e.N.report()], ['', 'Android 16', ''], 'e um Android 16 não precisa da permissão, diga a conferência o que disser');
  },
  async () => {
    const { N } = phone({ page: refused });
    eq([await N.check(), N.report(), N.unsure()], ['', 'talvez', true], 'sem service worker: não dá para conferir, mas o Android 17 pode exigir');
    eq([await N.ask(), N.asked, N.report()], ['', true, 'talvez'], 'pedir uma vez não prova nada: continua sem saber');
    N.works();
    eq([N.unsure(), N.report()], [false, 'ok'], 'uma conexão direta abriu: a permissão está lá');
  },
  async () => {
    const { N } = phone({ sw: () => 'falta' });
    eq(await N.check(), '', 'resposta num formato que não é o dela: não dá para saber');
    const old = phone({ sw: () => ({ v: 0, st: 'ok' }) });
    eq([await old.N.check(), old.N.report()], ['', 'talvez'], 'o service worker de antes da 2.8.13 dizia “ok” a todos: não conta');
  },
  async () => {
    // A pessoa aceita os avisos: o pedido da página fica parado, e a terceira conferência já passa.
    const { N, log } = phone({ sw: (n) => ({ st: n < 4 ? 'falta' : 'ok' }) });
    const going = N.ask();
    eq(N.asking, true, 'pedindo');
    eq(N.ask() === going, true, 'pedir de novo no meio espera o mesmo pedido');
    eq([await going, N.asking, N.asked], ['ok', false, true], 'aceitou');
    eq([log.page, log.aborted, log.url], [1, 1, 'https://192.168.7.250/'], 'um pedido só, a um endereço da rede daqui (os de outra rede o Android não segura, e o Chrome não perguntaria nada), cancelado no fim');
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
    // Num Wi-Fi em que o roteador não responde, a permissão chega e tudo fica à espera.
    const { N, log } = phone({ sw: (n) => (n < 2 ? { st: 'falta' } : { st: '', mute: true }) });
    eq([await N.check(), await N.check(), log.events], ['falta', 'ok', ['->falta', 'falta>ok']], 'faltava, e a mesma rede deixou de recusar: a permissão chegou');
    const other = phone({ sw: (n) => (n < 2 ? { st: 'falta' } : { st: '', mute: true }) });
    await other.N.check();
    other.N.saw('192.168.0.9');
    eq(await other.N.check(), '', 'em outra rede, não prova nada');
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
    eq([log.sw[0], log.pcs], [{ t: 'rede-local', me: '192.168.7.23' }, 0], 'a conexão já mostrou o endereço do Wi-Fi; os outros não contam');
  },
  async () => {
    const mobile = 'candidate:1 1 udp 2122260223 10.33.1.9 40000 typ host generation 0 network-id 2 network-cost 900';
    const vpn = 'candidate:1 1 udp 2122260223 10.8.0.2 40000 typ host generation 0 network-id 3 network-cost 11';
    const a = phone({ addrs: ['b7d1.local', mobile, vpn, '192.168.7.23'], sw: () => ({ st: 'ok' }) });
    await a.N.check();
    await a.N.check();
    eq([a.log.sw[0].me, a.log.pcs, a.log.closed], ['192.168.7.23', 1, 1], 'descobre o endereço do Wi-Fi sozinha, uma vez, e não confunde com o da operadora nem com o de uma VPN');
    const any = phone({ addrs: ['candidate:1 1 udp 2113937151 192.168.7.23 40000 typ host generation 0 network-cost 999'], sw: () => ({ st: 'ok' }) });
    await any.N.check();
    eq(any.log.sw[0].me, '192.168.7.23', 'sem a câmera, o Chrome do Android não diz de que rede é o endereço (999): serve');
    const b = phone({ addrs: ['201.10.1.2'], sw: () => ({ st: '' }) });
    eq([await b.N.check(), b.log.sw[0].me], ['', ''], 'sem um endereço de rede de casa: não dá para saber');
  },
  async () => {
    // Acabou de conectar um aparelho (offer): pergunta sem botão, uma vez, e só se falta ou pode faltar.
    const a = phone({ sw: (n) => ({ st: n < 4 ? 'falta' : 'ok' }) });
    eq([await a.N.offer(), a.log.page], ['ok', 1], 'faltava: pede já');
    eq([await a.N.offer(), a.log.page], [undefined, 1], 'uma vez só');
    const b = phone({ sw: () => ({ st: 'ok' }) });
    eq([await b.N.offer(), b.log.page], [undefined, 0], 'liberada: não pede nada');
    const c = phone({ ver: '16.0.0', sw: () => ({ st: 'falta' }) });
    eq([await c.N.offer(), c.log.page, c.log.pcs], [undefined, 0, 0], 'Android 16: não pede nada');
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

await Promise.all([...swTests, ...pageTests].map((t) => t().catch((e) => (fails++, checks++, console.log(`✗ ${e.message}`)))));
console.log(`${fails ? '✗' : '✓'} ${checks - fails}/${checks} verificações da permissão de rede local`);
process.exit(fails ? 1 : 0);
