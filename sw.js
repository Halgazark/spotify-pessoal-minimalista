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
  "js/sync.js",
  "js/player.js",
  "js/demo.js",
  "js/ui.js",
  "js/views.js",
  "js/fluxo.js",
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
