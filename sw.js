/* Trilha · sw.js
 * Service worker do app instalável. Só é registrado quando a Trilha é servida por https (ou em
 * localhost): nunca como arquivo local (file://) nem dentro do artefato do Claude (iframe).
 *
 * Rede primeiro, cópia guardada como reserva:
 *   - com internet, cada arquivo do app vem do servidor e a cópia guardada é renovada, então uma
 *     versão nova aparece na hora, sem número de versão para lembrar de trocar;
 *   - sem internet, ou com o servidor mudo por mais de 4 s, entra a cópia guardada;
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
  "js/util.js",
  "js/store.js",
  "js/tags.js",
  "js/library.js",
  "js/artwork.js",
  "js/retro.js",
  "js/qr.js",
  "js/nostr.js",
  "js/rede.js",
  "js/sync.js",
  "js/player.js",
  "js/demo.js",
  "js/ui.js",
  "js/views.js",
  "js/montar.js",
  "js/fluxo.js",
  "js/rio.js",
  "js/platform.js",
  "js/pwa.js",
  "js/aparelhos.js",
  "js/copias.js",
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
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;
  if (new URL(req.url).origin !== self.location.origin) return;
  const net = fetch(req);
  // A cópia sai antes de a página ler a resposta (os .then rodam na ordem em que foram presos).
  e.waitUntil(
    net
      .then((res) => {
        if (res.status !== 200 || res.type !== 'basic') return;
        const copy = res.clone();
        return caches.open(CACHE).then((c) => c.put(req, copy));
      })
      .catch(() => {})
  );
  e.respondWith(answer(req, net));
});

async function saved(req) {
  const nav = req.mode === 'navigate';
  // Sem internet, qualquer página do app abre o index.html guardado.
  const hit = (await caches.match(req, { ignoreSearch: true })) || (nav ? await caches.match('index.html') : undefined);
  // Alguns servidores trocam /index.html por / com um redirecionamento (o Cloudflare Pages faz isso).
  // A cópia guardada fica marcada como "redirecionada", e o navegador recusa uma resposta assim ao
  // abrir uma página: sem internet, o app não abriria. Por isso ela sai como uma resposta nova.
  return nav && hit && hit.redirected ? new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers: hit.headers }) : hit;
}

async function answer(req, net) {
  let timer;
  const slow = new Promise((ok) => (timer = setTimeout(ok, WAIT))).then(() => saved(req)).then((hit) => hit || net);
  try {
    return await Promise.race([net, slow]);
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
