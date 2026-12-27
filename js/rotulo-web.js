/* Trilha · rotulo-web.js
 * Busca opcional em Ajustes. Usa só os nomes do artista e do álbum no MusicBrainz.
 * Do Cover Art Archive só entram fotos da mídia de edições em CD. Nenhum áudio sai do aparelho.
 */
(() => {
  const V = window.V;
  const { u, ui: UI } = V;
  const mb = 'https://musicbrainz.org/ws/2/release';
  const archive = 'https://coverartarchive.org/release/';
  const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  let next = 0;

  async function request(url, signal, image = false) {
    const timer = new AbortController();
    const cancel = () => timer.abort();
    if (signal.aborted) throw Error();
    signal.addEventListener('abort', cancel, { once: true });
    const clock = setTimeout(cancel, 12000);
    try {
      const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: timer.signal });
      if (!image && r.status === 404 && url.startsWith(archive)) return { images: [] };
      if (!r.ok) throw Error([429, 503].includes(r.status) ? 'ocupado' : 'rede');
      if (!image) return await r.json();
      const max = 6 * 1024 * 1024;
      if (+r.headers.get('content-length') > max) throw Error();
      const blob = await r.blob();
      if (!/^image\/(jpeg|png|webp)$/i.test(blob.type) || !blob.size || blob.size > max) throw Error();
      return blob;
    } finally {
      clearTimeout(clock);
      signal.removeEventListener('abort', cancel);
    }
  }

  async function editions(name, artist, data, signal) {
    // Frases entre aspas. Aspas e barras da pessoa não mudam os filtros da consulta.
    const quote = s => '"' + s.replace(/["\\]/g, '\\$&') + '"';
    const query = 'release:' + quote(name) + (artist ? ' AND artist:' + quote(artist) : '') + ' AND format:CD';
    const url = mb + '?' + new URLSearchParams({ fmt: 'json', query, limit: '24' });
    let result;
    for (let attempt = 0; attempt < 2; attempt++) {
      const at = Math.max(Date.now(), next);
      next = at + 1100;
      if (at > Date.now()) await pause(at - Date.now());
      try {
        result = await request(url, signal);
        break;
      } catch (e) {
        if (signal.aborted || e.message !== 'ocupado' || attempt) throw e;
        await pause(1800);
      }
    }
    const rank = r => (data.year && parseInt(r.date, 10) === +data.year ? 2 : 0) +
      (r['track-count'] === data.count ? 1 : 0);
    return result.releases.filter(r => uuid.test(r.id) && r.media?.length &&
      r.media.every(m => m.format === 'CD')).sort((a, b) => rank(b) - rank(a));
  }

  async function photos(release, signal) {
    const base = archive + release.id;
    const { images } = await request(base, signal);
    // Monte endereços HTTPS apenas com identificadores. O índice também pode devolver links HTTP.
    return images.filter(x => x.approved && x.types?.includes('Medium') && !x.front && !x.back &&
      /^\d{1,18}$/.test(x.id)).map(x => ({
      url: base + '/' + x.id
    }));
  }

  const L = V.lib;
  const web = { on: false, running: false, found: 0, total: 0, done: 0, error: '' };
  const key = id => 'cd-web:' + id;
  const cached = id => V.store.kv(key(id), null);
  const norm = s => u.norm(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  function matches(r, data) {
    if (r.status !== 'Official' || !norm(data.title) || norm(r.title) !== norm(data.title)) return false;
    const credits = r['artist-credit'] || [];
    const names = credits.map(c => c.name || c.artist?.name);
    return norm(data.artist) && (norm(names.join(' ')) === norm(data.artist) ||
      norm(credits.map((c, i) => names[i] + (c.joinphrase || '')).join('')) === norm(data.artist));
  }

  // Um álbum por vez. Uma busca nunca aceita capa, contracapa, vinil ou outro artista.
  async function find(data, signal) {
    const list = await editions(data.title, data.artist, data, signal);
    let failed;
    for (const r of list.filter(r => matches(r, data)).slice(0, 5)) {
      if (signal.aborted) break;
      try {
        const [photo] = await photos(r, signal);
        if (!photo) continue;
        const blob = await request(photo.url + '-1200.jpg', signal, true)
          .catch(() => request(photo.url + '-500.jpg', signal, true));
        const img = await L.decodeImage(blob);
        if (!img) throw Error('imagem');
        try {
          const image = await L.scaled(img, 1080);
          if (image) return { image, release: r.id };
        } finally {
          img.close?.();
        }
      } catch (e) {
        if (e.message === 'ocupado' || signal.aborted) throw e;
        failed = e;
      }
    }
    if (failed) throw failed;
    return { image: null };
  }

  function statusText() {
    if (!web.on) return 'O Modo CD usa o rótulo do arquivo ou cria um com a capa do álbum.';
    const saved = u.plural(web.found, 'rótulo encontrado', 'rótulos encontrados');
    if (web.running) return 'Procurando rótulos… ' + web.done + ' de ' + web.total + '. ' + saved + '.';
    if (web.error) return web.error;
    if (!web.total) return 'Adicione seus álbuns para procurar rótulos de CD.';
    return saved + '. Os outros CDs mantêm a arte do arquivo ou da capa.';
  }
  function progress() {
    const status = document.getElementById('cd-status');
    if (!status) return;
    status.setAttribute('aria-live', web.running ? 'off' : 'polite');
    status.textContent = statusText();
    document.getElementById('cd-again').hidden = !web.on || web.running;
  }

  let controller, later = false, retry;
  const unavailable = () => V.copia?.dormant || !web.on;
  async function run(force = false) {
    if (unavailable() || web.running) return;
    clearTimeout(retry);
    later = false;
    const playing = L.albumOf.get(V.player.current);
    const albums = [...L.albums.values()].filter(a => !a.loose && a.title && a.title.length <= 200 && a.artist && a.artist.length <= 200 && a.artist !== L.UNKNOWN &&
      a.tracks.some(id => L.tracks.get(id)?.src !== 'demo'));
    const current = albums.findIndex(a => a.id === playing);
    if (current > 0) albums.unshift(...albums.splice(current, 1));
    controller = new AbortController();
    const { signal } = controller;
    Object.assign(web, { running: true, error: '', total: albums.length, done: 0, found: 0 });
    progress();
    try {
      for (const album of albums) {
        if (signal.aborted || unavailable()) return;
        const a = L.albums.get(album.id);
        if (!a) continue;
        const data = V.rotulo.edition(a, false);
        const manual = V.rotulo.keyOf(data);
        if (!L.tracks.get(data.discTrack)?.discPicture && !await V.store.kv(manual, null)) {
          const saved = await cached(a.id);
          if (signal.aborted || unavailable()) return;
          if (saved?.image) web.found++;
          else if ((!saved || force || Date.now() - saved.at > 30 * 86400000) && !await V.rotulo.hasOriginal(data)) {
            if (signal.aborted || unavailable()) return;
            const result = await find(data, signal);
            if (signal.aborted || unavailable()) return;
            if (!L.albums.has(a.id)) continue;
            try {
              await V.store.put('kv', { k: key(a.id), v: { ...result, at: Date.now() } });
            } catch { throw Error('disco'); }
            if (result.image && !signal.aborted) {
              web.found++;
              V.rotulo.updated(manual);
            }
          }
        }
        if (signal.aborted) return;
        web.done++;
        progress();
      }
    } catch (e) {
      if (signal.aborted) return;
      web.error = e.message === 'disco' ? 'Sem espaço para guardar o rótulo.' :
        e.message === 'ocupado' ? 'Serviço ocupado. A Trilha tenta de novo mais tarde.' :
        'A busca foi interrompida. Confira a conexão ou tente novamente mais tarde.';
      if (e.message !== 'disco') retry = setTimeout(() => run(), 10 * 60000);
    } finally {
      if (!signal.aborted) {
        web.running = false;
        progress();
        if (later && !web.error) void run();
      }
    }
  }
  function stop() {
    clearTimeout(retry);
    controller?.abort();
    web.running = false;
    later = false;
    progress();
  }
  function setOn(on) {
    web.on = on && V.art.available;
    UI.settings.webCD = web.on;
    UI.saveSettings();
    stop();
    V.rotulo.updated();
    if (web.on) void run();
  }
  function start() {
    const soon = u.debounce(() => {
      if (!web.on || L.importing) return;
      if (web.running) later = true;
      else void run();
    }, 4000);
    V.on('library', () => {
      if (L.tracks.size) return soon();
      Object.assign(web, { found: 0, total: 0, error: '' });
      stop();
    });
    addEventListener('online', () => { if (web.error) void run(); });
    soon();
  }
  V.rotulo.web = Object.assign(web, { start, setOn, run, statusText, cached });
})();
