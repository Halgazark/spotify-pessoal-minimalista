/* Trilha · store.js
 * Persistência local em IndexedDB (banco "vitrola", versão 1). O banco guarda o nome antigo do app
 * de propósito: trocar o nome dele deixaria a biblioteca de quem já usa para trás.
 * Se o navegador não deixar gravar (modo privado, frame sem armazenamento),
 * tudo funciona em memória e a biblioteca dura só até fechar a página.
 *
 * Stores (chave "id", exceto kv que usa "k"):
 *   tracks    metadados de cada música
 *   media     { id, blob } (cópia) ou { id, handle } (arquivo vinculado)
 *   covers    { id, thumb: Blob, full: Blob|null, color: [r,g,b] }
 *   lyrics    { id, text }
 *   playlists { id, name, ids[], created, updated }
 *   roots     { id, name, handle, added } pastas vinculadas
 *   kv        { k, v } ajustes, estado do player, histórico e o diário de escuta
 *             (chaves "play:<momento>:<id>", veja retro.js)
 */
(() => {
  const V = window.V;
  const STORES = ['tracks', 'media', 'covers', 'lyrics', 'playlists', 'roots', 'kv'];
  const mem = Object.fromEntries(STORES.map((s) => [s, new Map()]));
  const keyOf = (store, v) => (store === 'kv' ? v.k : v.id);
  let db = null;

  function open() {
    return new Promise((resolve) => {
      let done = false;
      const end = (d) => {
        if (done) return d && d.close();
        done = true;
        resolve(d);
      };
      setTimeout(() => end(null), 5000);
      try {
        const req = indexedDB.open('vitrola', 1);
        req.onupgradeneeded = () => {
          const d = req.result;
          for (const s of STORES) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s, { keyPath: s === 'kv' ? 'k' : 'id' });
        };
        req.onsuccess = () => end(req.result);
        req.onerror = () => end(null);
        req.onblocked = () => end(null);
      } catch {
        end(null);
      }
    });
  }

  // Uma cópia da Trilha sem a vez (copias.js) não grava: a biblioteca dela na memória pode estar velha,
  // e o que ela gravasse desfaria o que a cópia com a vez mudou. force: o recado que ela deixa para
  // depois de recarregar (pwa.js, músicas abertas pelo sistema).
  const muted = () => !!(V.copia && V.copia.mute);
  // Executa fn(objectStore) numa transação e resolve com o resultado do último pedido.
  function run(store, mode, fn, force) {
    if (mode === 'readwrite' && !force && muted()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      let t;
      try {
        t = db.transaction(store, mode);
      } catch (e) {
        return reject(e);
      }
      let out;
      const req = fn(t.objectStore(store));
      if (req) req.onsuccess = () => (out = req.result);
      t.oncomplete = () => resolve(out);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error || new Error('Transação cancelada'));
    });
  }

  const S = {
    persistent: false,
    async init() {
      db = typeof indexedDB === 'undefined' ? null : await open();
      if (db) db.onversionchange = () => db.close();
      S.persistent = !!db;
      return S.persistent;
    },
    all(store) {
      if (!db) return Promise.resolve([...mem[store].values()]);
      return run(store, 'readonly', (s) => s.getAll());
    },
    get(store, key) {
      if (!db) return Promise.resolve(mem[store].get(key));
      return run(store, 'readonly', (s) => s.get(key));
    },
    put(store, value, force) {
      if (!db) return Promise.resolve(void mem[store].set(keyOf(store, value), value));
      return run(store, 'readwrite', (s) => s.put(value), force);
    },
    putMany(store, values) {
      if (!values.length) return Promise.resolve();
      if (!db) return Promise.resolve(values.forEach((v) => mem[store].set(keyOf(store, v), v)));
      return run(store, 'readwrite', (s) => {
        let last;
        for (const v of values) last = s.put(v);
        return last;
      });
    },
    del(store, key) {
      if (!db) return Promise.resolve(void mem[store].delete(key));
      return run(store, 'readwrite', (s) => s.delete(key));
    },
    delMany(store, keys) {
      if (!keys.length) return Promise.resolve();
      if (!db) return Promise.resolve(keys.forEach((k) => mem[store].delete(k)));
      return run(store, 'readwrite', (s) => {
        let last;
        for (const k of keys) last = s.delete(k);
        return last;
      });
    },
    clear(store) {
      if (!db) return Promise.resolve(void mem[store].clear());
      return run(store, 'readwrite', (s) => s.clear());
    },
    // Valores com chave entre lo e hi (inclusive), em ordem de chave. Usado pelo diário de escuta.
    range(store, lo, hi) {
      if (!db) {
        const keys = [...mem[store].keys()].filter((k) => k >= lo && k <= hi).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
        return Promise.resolve(keys.map((k) => mem[store].get(k)));
      }
      return run(store, 'readonly', (s) => s.getAll(IDBKeyRange.bound(lo, hi)));
    },
    delRange(store, lo, hi) {
      if (!db) {
        for (const k of [...mem[store].keys()]) if (k >= lo && k <= hi) mem[store].delete(k);
        return Promise.resolve();
      }
      return run(store, 'readwrite', (s) => s.delete(IDBKeyRange.bound(lo, hi)));
    },
    async kv(k, fallback) {
      try {
        const r = await S.get('kv', k);
        return r ? r.v : fallback;
      } catch {
        return fallback;
      }
    },
    setKv(k, v) {
      return S.put('kv', { k, v }).catch(() => {});
    },
    async estimate() {
      try {
        return await navigator.storage.estimate();
      } catch {
        return null;
      }
    },
    // Pede ao navegador para não apagar os dados quando faltar espaço.
    async persist() {
      try {
        if (await navigator.storage.persisted()) return true;
        return await navigator.storage.persist();
      } catch {
        return false;
      }
    },
    async persisted() {
      try {
        return await navigator.storage.persisted();
      } catch {
        return false;
      }
    },
  };

  V.store = S;
})();
