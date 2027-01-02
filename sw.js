/* Trilha · sw.js
 * Service worker do app instalável. Só é registrado quando a Trilha é servida por https (ou em
 * localhost): nunca como arquivo local (file://) nem dentro do artefato do Claude (iframe).
 *
 * Rede primeiro, cópia guardada como reserva:
 *   - com internet, cada arquivo do app vem do servidor, então uma versão nova aparece na hora; a
 *     cópia guardada só muda inteira, quando o index.html muda (renew);
 *   - sem internet, com o servidor mudo por mais de 4 s ou respondendo com erro, entra a cópia guardada;
 *   - com a internet lenta, uma versão nova que não chega inteira nesses 4 s continua chegando sozinha: a página abre com a
 *     de antes, e a nova vale na abertura seguinte (2.8.5);
 *   - uma página nunca mistura versões: veja pages, abaixo;
 *   - ao instalar, guarda logo todos os arquivos de SHELL, para o app abrir sem internet mesmo
 *     antes de passar por todas as telas.
 * As músicas nunca passam por aqui: ficam no IndexedDB do navegador ou nas pastas do aparelho.
 *
 * Também responde a js/rede.js se este navegador consegue falar com os aparelhos do mesmo Wi-Fi
 * (o Android 17 exige uma permissão para isso). Veja lanState, no fim.
 * Arquivo novo no app? Ponha também em SHELL (o teste de ponta a ponta confere a lista).
 */
// Dois lugares para a cópia (2.8.5): a versão nova chega num enquanto a de antes, no outro, abre as páginas. Vale o que tem o
// STAMP maior, que só entra depois que todos os arquivos chegaram. O primeiro tem o nome antigo do app. Até a 2.8.4 só ele
// existia, sem STAMP, e quem volta a uma versão dessas apaga o segundo ao ativar.
const CACHE = 'vitrola';
const SLOTS = [CACHE, 'vitrola-2'];
const STAMP = 'copia-inteira';
const WAIT = 4000; // quanto a abertura espera pelo servidor, contando a versão nova inteira
const QUICK = 700; // e quanto cada arquivo espera, quando a página já é a da cópia
const SHELL = [
  "index.html",
  "manifest.json",
  "css/app.css",
  "css/cd.webp",
  "js/util.js",
  "js/nativo.js",
  "js/store.js",
  "js/tags.js",
  "js/library.js",
  "js/repetidas.js",
  "js/artwork.js",
  "js/letras.js",
  "js/retro.js",
  "js/qr.js",
  "js/nostr.js",
  "js/rede.js",
  "js/sync.js",
  "js/player.js",
  "js/emenda.js",
  "js/verso.js",
  "js/curvas.js",
  "js/som.js",
  "js/equalizador.js",
  "js/demo.js",
  "js/ordem.js",
  "js/ui.js",
  "js/views.js",
  "js/montar.js",
  "js/disco.js",
  "js/rotulo.js",
  "js/rotulo-web.js",
  "js/cd.js",
  "js/passagens.js",
  "js/ruidos.js",
  "js/viagem.js",
  "js/fluxo.js",
  "js/rio.js",
  "js/encarte.js",
  "js/platform.js",
  "js/trecho.js",
  "js/pwa.js",
  "js/aparelhos.js",
  "js/copias.js",
  "js/equalizador-tela.js",
  "js/app.js",
  "fonts/figtree-latin.woff2",
  "fonts/figtree-latin-ext.woff2",
  "icons/icon.svg",
  "icons/favicon-32.png",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-192.png",
  "icons/maskable-512.png"
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    refresh('reload')
      // Quem assume responde também pela página que está abrindo agora, e não sabe de que cópia ela veio: dá tempo a ela.
      .then(() => self.registration.active && new Promise((ok) => setTimeout(ok, 5000)))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      // Só as cópias da Trilha: no GitHub Pages, todos os sites de uma pessoa dividem o mesmo endereço, e estas vêm juntas.
      .then((keys) => Promise.all(keys.filter((k) => /^(?:vitrola|trilha)-v?\d+(?:\.\d+){0,2}$/.test(k) && !SLOTS.includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Uma página, uma versão. O servidor de um lado e a cópia guardada do outro poderiam juntar na mesma tela o
// index.html de uma versão com scripts da anterior, e nada garante que os dois se entendam. Quem decide é o
// index.html de cada página aberta:
//   um dos SLOTS  ele saiu dessa cópia guardada: os outros arquivos do app saem dela também, mesmo que a outra já seja a
//                 mais nova;
//   'igual'       ele veio do servidor e é o mesmo da cópia: os outros também são, e um que demora sai dela;
//   'nova'        ele veio do servidor, mudou, e não há cópia nenhuma: os outros esperam o servidor.
// O index.html leva o número da versão: numa versão nova, ele sempre muda.
const pages = new Map(); // id da página aberta → um dos SLOTS, 'igual' ou 'nova'
function mark(id, how) {
  if (!id) return;
  pages.delete(id);
  if (how) pages.set(id, how);
  if (pages.size > 20) pages.delete(pages.keys().next().value);
}
const ROOT = new URL('./', self.location).href;
// Um arquivo do app (de SHELL)? A pasta do app é o próprio index.html.
function isApp(url) {
  const u = url.split(/[?#]/)[0];
  return u.startsWith(ROOT) && SHELL.includes(u.slice(ROOT.length) || 'index.html');
}
// Sempre conferindo com o servidor: o cache do próprio navegador guarda os arquivos do GitHub Pages por 10
// minutos, e logo depois de uma versão nova ele entregaria os da anterior.
// Um pedido novo, com o mesmo endereço, e não o da página: com o service worker dormindo, o Chrome adianta a abertura da
// página pelo cache dele e, a quem passa adiante o pedido original, entrega essa resposta sem consultar o servidor.
const ask = (req) => fetch(req.url, { cache: req.cache === 'no-store' ? 'no-store' : 'no-cache', redirect: req.redirect, credentials: req.credentials });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  const app = isApp(req.url);
  if (app && req.mode === 'navigate') return e.respondWith(open(e, ask(req)));
  const from = app ? pages.get(e.clientId) : '';
  if (SLOTS.includes(from)) return e.respondWith(saved(req, from).then((hit) => (hit ? asks(hit) : ask(req))));
  const net = ask(req);
  // Os arquivos do app só entram na cópia todos juntos, na instalação ou em renew. Um de cada vez misturaria versões: o
  // navegador pode encerrar o service worker, e com ele a marca de cada página (pages).
  // A cópia sai antes de a página ler a resposta (os .then rodam na ordem em que foram presos).
  if (!app)
    e.waitUntil(
      net
        .then((res) => {
          if (res.status !== 200 || res.type !== 'basic') return;
          const copy = res.clone();
          return current().then((at) => caches.open(at.name)).then((c) => c.put(req, copy));
        })
        .catch(() => {})
    );
  const out = from === 'nova' ? net : answer(req, net, from === 'igual' ? QUICK : WAIT);
  e.respondWith(app ? out.then(asks) : out);
});
// A aba também guarda na memória os arquivos que a página acabou de usar e, ao recarregar, nem perguntaria
// aqui: pelo cabeçalho do servidor, eles valem 10 minutos. Com este, ela pergunta sempre. Sem os outros quatro,
// ela pede o arquivo inteiro (quem confere com o servidor é ask) e não estranha o tamanho já descompactado.
function asks(res) {
  if (res.status !== 200) return res;
  const h = new Headers(res.headers);
  h.set('cache-control', 'no-cache');
  for (const k of ['etag', 'last-modified', 'content-encoding', 'content-length']) h.delete(k);
  return new Response(res.body, { status: 200, statusText: res.statusText, headers: h });
}

// A cópia que vale: o lugar dela e o STAMP. Sem STAMP, é a de uma versão até a 2.8.4 (0) ou não há nenhuma (-1).
async function current() {
  let at = { name: CACHE, n: -1 };
  for (const name of SLOTS) {
    if (!(await caches.has(name))) continue;
    const c = await caches.open(name);
    const stamp = await c.match(STAMP);
    const n = stamp ? +(await stamp.text()) : name === CACHE && (await c.match('index.html')) ? 0 : -1;
    if (n > at.n) at = { name, n };
  }
  return at;
}
async function saved(req, slot) {
  const nav = req.mode === 'navigate';
  // Sem internet, qualquer página do app abre o index.html guardado. O endereço da pasta também: a cópia com o
  // nome index.html é a que é trocada junto com o resto.
  const cache = await caches.open(slot || (await current()).name);
  const hit = (nav && isApp(req.url) ? undefined : await cache.match(req, { ignoreSearch: true })) || (nav ? await cache.match('index.html') : undefined);
  // Alguns servidores trocam /index.html por / com um redirecionamento (o Cloudflare Pages faz isso).
  // A cópia guardada fica marcada como "redirecionada", e o navegador recusa uma resposta assim ao
  // abrir uma página: sem internet, o app não abriria. Por isso ela sai como uma resposta nova.
  return nav && hit && hit.redirected ? new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers: hit.headers }) : hit;
}

// Uma resposta que serve: a que deu certo, ou um redirecionamento ao abrir uma página (quem o segue é o navegador).
const good = (r) => r.ok || r.type === 'opaqueredirect';

// Abre o app: o index.html do servidor ou, sem internet, com ele mudo por mais de WAIT ou com erro, a cópia guardada.
async function open(e, net) {
  const id = e.resultingClientId;
  const at = await current();
  const old = saved(e.request, at.name);
  const was = old.then((r) => r && r.clone().text());
  // O texto do index.html, se a resposta é mesmo ele (um redirecionamento, por exemplo, segue como veio).
  const body = (res) => (res.status === 200 && res.type === 'basic' ? res.clone().text() : null);
  const fresh = net.then(async (res) => {
    if (!good(res)) throw new Error('resposta ' + res.status); // a página de erro do servidor não toma o lugar do app
    const [a, b] = await Promise.all([was, body(res)]);
    return { res, nova: b !== null && a !== b }; // sem cópia nenhuma (alguém a apagou), também: renew a refaz
  });
  // Continua depois de a página abrir: a versão nova que não chegou a tempo fica pronta para a abertura seguinte.
  const complete = fresh.then((x) => x.nova && renew()).then(() => true, () => false);
  e.waitUntil(complete);
  let timer;
  const late = new Promise((ok) => (timer = setTimeout(ok, WAIT, null)));
  try {
    const got = await Promise.race([fresh.catch(() => null), late]);
    if (got && !got.nova) return mark(id, 'igual'), got.res;
    // Só entrega o HTML novo com o pacote inteiro guardado. Se um único arquivo falhar, ou não chegar a tempo, a mesma
    // navegação usa a última cópia completa.
    if (got && (await Promise.race([complete, late]))) {
      const now = await current();
      const installed = now.n > at.n && (await saved(e.request, now.name));
      if (installed) return mark(id, now.name), installed;
    }
    const copy = await old;
    if (copy) return mark(id, at.name), copy;
    if (got) mark(id, 'nova');
    return await net.catch(() => Response.error()); // sem cópia: a resposta do servidor, mesmo de erro
  } finally {
    clearTimeout(timer);
  }
}
// Põe a versão do servidor no lugar que não está em uso: tudo ou nada (addAll só grava depois que todos chegaram, e o STAMP
// vem por último). Um de cada vez, também entre este service worker e um novo que se instala. Se a cópia já é a do servidor,
// só entra nela o que falta. Os scripts vêm também do index.html que chegou: o SHELL daqui pode ser o da versão anterior.
const lock = (fn) => (navigator.locks ? navigator.locks.request('trilha-copia', fn) : fn());
const refresh = (how) =>
  lock(async () => {
    const server = async () => {
      const r = await fetch(new Request('index.html', { cache: 'no-cache' }));
      if (!r.ok) throw new Error('resposta ' + r.status);
      return r.text();
    };
    const text = async (c, f) => (await (await c.match(f))?.text()) ?? '';
    const [at, html] = await Promise.all([current(), server()]);
    const files = [...new Set([...SHELL, ...[...html.matchAll(/<script[^>]* src="(js\/[\w.-]+)"/g)].map((m) => m[1])])];
    const get = (c, list) => c.addAll(list.map((url) => new Request(url, { cache: how })));
    if (at.n >= 0) {
      const c = await caches.open(at.name);
      if ((await text(c, 'index.html')) === html) {
        const has = await Promise.all(files.map((url) => c.match(url)));
        return get(c, files.filter((_, i) => !has[i]));
      }
    }
    const to = at.n < 0 ? CACHE : SLOTS.find((name) => name !== at.name);
    await caches.delete(to);
    const c = await caches.open(to);
    await get(c, files);
    // Saiu outra versão no meio? Então os arquivos podem ser das duas, e a cópia não serve: fica para a próxima abertura.
    const [page, util] = [await text(c, 'index.html'), await text(c, 'js/util.js')];
    const [x, y] = [/<meta name="versao" content="([^"]+)"/.exec(page), /V\.versao = '([^']+)'/.exec(util)];
    if (!x || !y || x[1] !== y[1] || page !== html || page !== (await server())) throw new Error('a versão mudou enquanto chegava');
    await c.put(STAMP, new Response(String(at.n + 1)));
  });
let renewing = null;
const renew = () => (renewing = renewing || refresh('no-cache').finally(() => (renewing = null)));

async function answer(req, net, wait) {
  let timer;
  const slow = new Promise((ok) => (timer = setTimeout(ok, wait))).then(() => saved(req)).then((hit) => hit || net);
  // Erro do servidor: a cópia guardada, se houver; senão, a própria resposta.
  const fine = net.then((r) => (good(r) ? r : saved(req).then((hit) => hit || r)));
  try {
    return await Promise.race([fine, slow]);
  } catch {
    return (await saved(req)) || Response.error();
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- a rede local está liberada? (js/rede.js) ---------- */
// Sem a permissão "Dispositivos por perto", o Android 17 não deixa o navegador falar com os endereços da rede em que o
// aparelho está, e só com esses: os de outras faixas saem pelo roteador, como os da internet, e ficam sem resposta com ou
// sem a permissão (medido num Android 17, docs/ARQUITETURA.md, 16.12). Por isso a página diz qual é o endereço daqui (me),
// e a conferência bate no roteador (.1) e em alguns vizinhos. Daqui de dentro o Chrome não tem página onde perguntar
// nada: só recusa, em silêncio (a pergunta aparece quando quem pede é a página, em V.rede.ask).
// A resposta, { v, st, ms, mute, ver }:
//   'falta'  todos recusados na hora, duas vezes, com a internet funcionando (em ms milissegundos). Com a permissão, um
//            endereço sem ninguém deixa o pedido esperando uns 3 segundos;
//   'ok'     alguém atendeu; ou, duas vezes, um recusou na hora (o roteador, quase sempre) e outro ficou à espera. Sem a
//            permissão, todos terminam iguais: se um é diferente, foi a rede que respondeu. Na segunda vez, os vizinhos
//            são outros: o sistema ainda procura os da primeira, e desiste deles no meio da segunda;
//   ''       não dá para saber: sem internet, sem o endereço daqui, ou ninguém atendeu nem recusou. Esperar não prova
//            nada: um navegador que não pergunta o motivo ao sistema também fica esperando. Com mute, foi isso que
//            aconteceu: para quem acabou de ver a falta nesta mesma rede, é sinal de que a permissão chegou.
// ver: a versão do Android, quando o navegador a diz aqui. v: distingue esta conferência da de antes da 2.8.13, que batia
// em outras redes e dizia 'ok' a todo mundo.
const PATIENCE = 1500;

self.addEventListener('message', (e) => {
  if (!e.data || e.data.t !== 'rede-local' || !e.ports[0]) return;
  e.waitUntil(Promise.all([lanState(e.data.me).catch(() => ({ st: '' })), androidVersion()]).then(([r, ver]) => e.ports[0].postMessage({ v: 2, ...r, ver })));
});

// Num tablet no modo computador, a página não sabe a versão do Android. Esse modo vale para a aba, e não para cá.
async function androidVersion() {
  try {
    const d = await navigator.userAgentData.getHighEntropyValues(['platformVersion']);
    return d.platform === 'Android' ? parseInt(d.platformVersion, 10) || 0 : 0;
  } catch {
    return 0;
  }
}

async function lanState(me) {
  const m = /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.(\d{1,3})$/.exec(me || '');
  if (!m || navigator.onLine === false) return { st: '' };
  // Os vizinhos são do mesmo bloco de 16 endereços: dentro da rede também quando ela é pequena (o hotspot de um iPhone).
  const near = (from) => Array.from({ length: 8 }, (_, i) => +m[2] ^ (from + i)).filter((n) => n !== +m[2] && n > 1 && n < 255).map((n) => `${m[1]}.${n}`);
  const hosts = [...(m[2] === '1' ? [] : [`${m[1]}.1`]), ...near(0)];
  const first = await knock(hosts);
  if (first === 'ok') return { st: 'ok' };
  if (!first.length) return { st: '', mute: true };
  if (first.length < hosts.length) {
    const others = near(8).filter((h) => !first.includes(h));
    const again = await knock([...first, ...others]);
    return { st: again === 'ok' || (first.some((h) => again.includes(h)) && others.some((h) => !again.includes(h))) ? 'ok' : '' };
  }
  try {
    await fetch('manifest.json', { cache: 'no-store' });
  } catch {
    return { st: '' };
  }
  const t0 = performance.now();
  const again = await knock(hosts);
  if (again === 'ok') return { st: 'ok' };
  return again.length === hosts.length ? { st: 'falta', ms: Math.round(performance.now() - t0) } : { st: '' };
}

// Bate em cada endereço: 'ok' se alguém atendeu; senão, os que recusaram antes de PATIENCE.
function knock(hosts) {
  const ac = new AbortController();
  const no = [];
  return new Promise((done) => {
    const timer = setTimeout(() => done([...no]), PATIENCE);
    const end = (r) => (clearTimeout(timer), done(r));
    for (const h of hosts)
      fetch(`https://${h}/`, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: ac.signal }).then(
        () => end('ok'),
        () => no.push(h) === hosts.length && end([...no])
      );
  }).finally(() => ac.abort());
}
