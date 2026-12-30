/* Trilha · sw.js
 * Service worker do app instalável. Só é registrado quando a Trilha é servida por https (ou em
 * localhost): nunca como arquivo local (file://) nem dentro do artefato do Claude (iframe).
 *
 * Rede primeiro, cópia guardada como reserva:
 *   - com internet, cada arquivo do app vem do servidor, então uma versão nova aparece na hora; a
 *     cópia guardada só muda inteira, quando o index.html muda (renew);
 *   - sem internet, com o servidor mudo por mais de 4 s ou respondendo com erro, entra a cópia guardada;
 *   - uma página nunca mistura versões: veja pages, abaixo;
 *   - ao instalar, guarda logo todos os arquivos de SHELL, para o app abrir sem internet mesmo
 *     antes de passar por todas as telas.
 * As músicas nunca passam por aqui: ficam no IndexedDB do navegador ou nas pastas do aparelho.
 *
 * Também responde a js/rede.js se este navegador consegue falar com os aparelhos do mesmo Wi-Fi
 * (o Android 17 exige uma permissão para isso). Veja lanState, no fim.
 * Arquivo novo no app? Ponha também em SHELL (o teste de ponta a ponta confere a lista).
 */
const CACHE = 'vitrola'; // nome antigo do app; trocar só faria o aparelho baixar tudo de novo
const WAIT = 4000;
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
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      // Só as cópias da Trilha: no GitHub Pages, todos os sites de uma pessoa dividem o mesmo endereço, e estas vêm juntas.
      .then((keys) => Promise.all(keys.filter((k) => /^(?:vitrola|trilha)-v?\d+(?:\.\d+){0,2}$/.test(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Uma página, uma versão. O servidor de um lado e a cópia guardada do outro poderiam juntar na mesma tela o
// index.html de uma versão com scripts da anterior, e nada garante que os dois se entendam. Quem decide é o
// index.html de cada página aberta:
//   'copia'  ele saiu da cópia guardada: os outros arquivos do app saem dela também;
//   'nova'   ele veio do servidor e mudou: os outros esperam o servidor, porque a cópia deles é da versão
//            anterior, e a cópia inteira é trocada de uma vez (renew).
// O index.html leva o número da versão: numa versão nova, ele sempre muda.
const pages = new Map(); // id da página aberta → 'copia' ou 'nova'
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
  if (from === 'copia') return e.respondWith(saved(req).then((hit) => (hit ? asks(hit) : ask(req))));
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
          return caches.open(CACHE).then((c) => c.put(req, copy));
        })
        .catch(() => {})
    );
  const out = from === 'nova' ? net : answer(req, net, WAIT);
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

async function saved(req) {
  const nav = req.mode === 'navigate';
  // Sem internet, qualquer página do app abre o index.html guardado. O endereço da pasta também: a cópia com o
  // nome index.html é a que é trocada junto com o resto.
  const cache = await caches.open(CACHE);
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
  const old = saved(e.request);
  const was = old.then((r) => r && r.clone().text());
  // O texto do index.html, se a resposta é mesmo ele (um redirecionamento, por exemplo, segue como veio).
  const body = (res) => (res.status === 200 && res.type === 'basic' ? res.clone().text() : null);
  const fresh = net.then(async (res) => {
    if (!good(res)) throw new Error('resposta ' + res.status); // a página de erro do servidor não toma o lugar do app
    const [a, b] = await Promise.all([was, body(res)]);
    return { res, nova: b !== null && a !== b }; // sem cópia nenhuma (alguém a apagou), também: renew a refaz
  });
  const complete = fresh.then((x) => x.nova && renew()).then(() => true, () => false);
  e.waitUntil(complete);
  let timer;
  const slow = new Promise((ok) => (timer = setTimeout(ok, WAIT)));
  const got = await Promise.race([fresh.catch(() => null), slow]);
  clearTimeout(timer);
  if (got && !got.nova) return mark(id, ''), got.res;
  if (got) {
    // Só entrega o HTML novo quando addAll confirmou o pacote inteiro. Se um
    // único arquivo falhar, a mesma navegação usa a última cópia completa.
    const timeout = new Promise((ok) => (timer = setTimeout(() => ok(false), WAIT * 5)));
    const ready = await Promise.race([complete, timeout]);
    clearTimeout(timer);
    if (ready) {
      const installed = await saved(e.request);
      if (installed) return mark(id, 'copia'), installed;
    }
  }
  const copy = await old;
  if (copy) return mark(id, 'copia'), copy;
  if (got) mark(id, 'nova');
  return net.catch(() => Response.error()); // sem cópia: a resposta do servidor, mesmo de erro
}
// Troca a cópia guardada pela versão nova: tudo ou nada (addAll só grava depois que todos chegaram). O SHELL daqui ainda é
// o da versão anterior: um arquivo que só a nova tem entra na cópia quando o sw.js novo se instala (install).
let renewing = null;
const renew = () =>
  (renewing =
    renewing ||
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL.map((url) => new Request(url, { cache: 'no-cache' }))))
      .finally(() => (renewing = null)));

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
// Tenta uns endereços de rede de casa em que quase nunca há um aparelho. Sem a permissão "Dispositivos
// por perto", o Android 17 recusa a conexão na hora; com ela, o pedido fica esperando uma resposta que
// não vem. Daqui de dentro o Chrome não tem página onde perguntar nada: só recusa, em silêncio (a
// pergunta aparece quando quem pede é a página, em V.rede.ask).
// A resposta, { st, ms }:
//   'ok'     algum endereço respondeu, ou ainda esperava resposta depois de PATIENCE;
//   'falta'  todos recusados na hora, duas vezes, com a internet funcionando (em ms milissegundos);
//   ''       sem internet, não dá para saber.
// Um roteador que recuse na hora endereços que não conhece poderia parecer a falta da permissão. Por
// isso a lista passa pelas faixas mais comuns, e a página manda o começo do endereço dela quando sabe
// (near): num endereço vazio da própria rede, ninguém recusa, e a espera passa de PATIENCE.
const DOORS = ['192.168.0', '192.168.1', '192.168.3', '192.168.15', '192.168.18', '192.168.68', '192.168.100', '10.0.0', '172.16.255'].map((net) => net + '.250');
const PATIENCE = 1500;

self.addEventListener('message', (e) => {
  if (!e.data || e.data.t !== 'rede-local' || !e.ports[0]) return;
  e.waitUntil(
    lanState(e.data.near).then(
      (r) => e.ports[0].postMessage(r),
      () => e.ports[0].postMessage({ st: '' })
    )
  );
});

async function lanState(near) {
  const hosts = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(near || '') ? [near + '.250', near + '.251', ...DOORS] : DOORS;
  if (navigator.onLine === false) return { st: '' };
  if (await lets(hosts)) return { st: 'ok' };
  try {
    await fetch('manifest.json', { cache: 'no-store' });
  } catch {
    return { st: '' };
  }
  const t0 = performance.now();
  return (await lets(hosts)) ? { st: 'ok' } : { st: 'falta', ms: Math.round(performance.now() - t0) };
}

// Falso só quando todos os pedidos foram recusados antes de PATIENCE.
function lets(hosts) {
  const ac = new AbortController();
  return new Promise((done) => {
    let left = hosts.length;
    const timer = setTimeout(done, PATIENCE, true);
    for (const h of hosts)
      fetch(`https://${h}/`, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: ac.signal }).then(
        () => done(true),
        () => --left || (clearTimeout(timer), done(false))
      );
  }).finally(() => ac.abort());
}
