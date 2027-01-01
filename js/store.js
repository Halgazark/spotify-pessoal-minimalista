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
 *   lyrics    { id, text, own? } own: a letra do arquivo, quando text veio da internet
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
  // Já houve uma biblioteca neste navegador? Quem diz é a cópia do estado do player no localStorage (player.js).
  const known = () => {
    try {
      return !!localStorage.getItem('vitrola:player');
    } catch {
      return false;
    }
  };

  // Uma tentativa de abrir o banco. Resolve com ele, com null (o navegador recusou) ou com undefined, se
  // nada respondeu em ms.
  function open(ms) {
    return new Promise((resolve) => {
      let done = false;
      const end = (d) => {
        if (done) return void (d && d.close());
        done = true;
        clearTimeout(timer);
        if (d) d.onversionchange = () => d.close();
        resolve(d);
      };
      const timer = setTimeout(end, ms);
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
  // Num navegador que não deixa guardar nada (modo privado, página sem armazenamento), a recusa vem na hora, e a
  // Trilha funciona em memória. Num aparelho ocupado, a resposta demora, e um erro pode ser passageiro: com uma
  // biblioteca já guardada aqui, espera bem mais e tenta de novo. Abrir em memória pareceria que ela sumiu.
  const PATIENCE = 45000;
  const SEM = 'trilha:sem-biblioteca'; // sessionStorage: a pessoa escolheu abrir em memória (app.js)
  const unavailable = (cause) => Object.assign(new Error('A sua biblioteca não respondeu agora. Ela continua guardada neste aparelho. Feche as outras janelas da Trilha e tente de novo.'), { code: 'biblioteca', cause });
  async function connect() {
    const had = known();
    try {
      if (sessionStorage.getItem(SEM)) return null;
    } catch {}
    for (const wait of had ? [0, 700, 2500] : [0]) {
      if (wait) await new Promise((r) => setTimeout(r, wait));
      const d = await open(had ? PATIENCE : 8000);
      if (d) return d;
      if (d === undefined) break; // nem respondeu: insistir só dobraria a espera
    }
    if (had) throw unavailable();
    return null;
  }

  // Uma cópia da Trilha sem a vez (copias.js) não grava: a biblioteca dela na memória pode estar velha,
  // e o que ela gravasse desfaria o que a cópia com a vez mudou. force: o recado que ela deixa para
  // depois de recarregar (pwa.js, músicas abertas pelo sistema).
  const muted = () => !!(V.copia && V.copia.mute);
  // O navegador pode fechar a conexão com o banco por conta própria (quando ele refaz o armazenamento, por
  // exemplo). Aí nada mais seria lido nem gravado até recarregar a página: abre outra, uma vez só para todos.
  let again = null;
  const reopen = () =>
    (again =
      again ||
      open(PATIENCE).then((d) => {
        again = null;
        if (d) db = d;
        return !!d;
      }));
  // Executa fn(objectStore) numa transação e resolve com o resultado do último pedido.
  function run(store, mode, fn, force, retried) {
    if (mode === 'readwrite' && !force && muted()) return Promise.resolve();
    const done = new Promise((resolve, reject) => {
      let t;
      try {
        t = db.transaction(store, mode);
      } catch (e) {
        if (retried || !e || e.name !== 'InvalidStateError') return reject(e);
        return void reopen().then((ok) => (ok ? run(store, mode, fn, force, true).then(resolve, reject) : reject(e)));
      }
      let out;
      let req;
      try {
        req = fn(Array.isArray(store) ? t : t.objectStore(store));
      } catch (e) {
        // Uma exceção síncrona (por exemplo, ao copiar um objeto) também desfaz os pedidos anteriores.
        t.abort();
        return reject(e);
      }
      if (req) req.onsuccess = () => (out = req.result);
      t.oncomplete = () => resolve(out);
      // O erro vem no pedido: o da transação só é preenchido depois, quando ela é cancelada.
      // O AbortError dos demais pedidos não pode esconder a causa original (por exemplo, disco cheio).
      let cause;
      t.onerror = (e) => { cause ||= e.target?.error; };
      t.onabort = () => reject(t.error || cause || new Error('Transação cancelada'));
    });
    // Quem grava uma curtida ou uma playlist não espera a resposta: sem este aviso, um aparelho cheio perderia tudo calado.
    // O áudio que não coube tem o aviso dele, no fim da importação.
    if (mode === 'readwrite' && (Array.isArray(store) ? !store.includes('media') : store !== 'media')) done.catch((e) => S.isFull(e) && V.emit('store-full'));
    return done;
  }

  const S = {
    atomicMedia: true,
    persistent: false,
    // Abrir em memória, mesmo com uma biblioteca guardada que não respondeu: vale até fechar a aba.
    skip() {
      try {
        sessionStorage.setItem(SEM, '1');
      } catch {}
    },
    async init() {
      db = typeof indexedDB === 'undefined' ? null : await connect();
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
    put(store, value, force, ficha) {
      // Não deixe um áudio atualizado com os dados antigos se a segunda escrita falhar.
      if (store === 'media' && ficha) {
        if (muted() || !ficha.valid()) return Promise.resolve(false);
        const t = ficha.prepare();
        if (!db) {
          mem.media.set(t.id, value);
          mem.tracks.set(t.id, t);
          if (ficha.lyric) mem.lyrics.set(t.id, ficha.lyric);
          else if (ficha.lyric === null) mem.lyrics.delete(t.id);
          return Promise.resolve(true);
        }
        return run(['media', 'tracks', 'lyrics'], 'readwrite', (tx) => {
          if (!ficha.valid()) throw new Error('Leitura substituída');
          tx.objectStore('media').put(value);
          tx.objectStore('tracks').put(ficha.prepare());
          if (ficha.lyric) tx.objectStore('lyrics').put(ficha.lyric);
          else if (ficha.lyric === null) tx.objectStore('lyrics').delete(t.id);
        }).then(() => true);
      }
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
    // As fichas, o áudio e a letra saem juntos, ou nada sai: uma ficha sem o áudio voltaria como uma música que não toca.
    delSongs(ids) {
      if (!ids.length) return Promise.resolve();
      const names = ['tracks', 'media', 'lyrics'];
      if (!db) return Promise.resolve(names.forEach((n) => ids.forEach((id) => mem[n].delete(id))));
      return run(names, 'readwrite', (tx) => {
        for (const n of names) for (const id of ids) tx.objectStore(n).delete(id);
      });
    },
    clear(store, others, prefixes) {
      if (others) {
        const names = [store, ...others];
        const prefs = [{ k: 'history', v: [] }, { k: 'repetidas', v: {} }, { k: 'demoDone', v: true }];
        if (muted()) return Promise.reject(new Error('Janela inativa'));
        if (!db) {
          for (const name of names) mem[name].clear();
          for (const key of mem.kv.keys()) if (prefixes.some((k) => key.startsWith(k))) mem.kv.delete(key);
          for (const row of prefs) mem.kv.set(row.k, row);
          return Promise.resolve();
        }
        return run([...names, 'kv'], 'readwrite', (tx) => {
          for (const name of names) tx.objectStore(name).clear();
          const kv = tx.objectStore('kv');
          for (const k of prefixes) kv.delete(IDBKeyRange.bound(k, k + '\uffff'));
          for (const row of prefs) kv.put(row);
        });
      }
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
    delRange(store, lo, hi, tracks) {
      // O diário, o histórico recente e as contagens formam uma única alteração.
      if (tracks) {
        if (muted()) return Promise.reject(new Error('Janela inativa'));
        if (!db) {
          for (const t of tracks) mem.tracks.set(t.id, t);
          mem.kv.set('history', { k: 'history', v: [] });
        } else return run(['tracks', 'kv'], 'readwrite', (tx) => {
          const songs = tx.objectStore('tracks');
          for (const t of tracks) songs.put(t);
          const kv = tx.objectStore('kv');
          kv.put({ k: 'history', v: [] });
          kv.delete(IDBKeyRange.bound(lo, hi));
        });
      }
      if (!db) {
        for (const k of [...mem[store].keys()]) if (k >= lo && k <= hi) mem[store].delete(k);
        return Promise.resolve();
      }
      return run(store, 'readwrite', (s) => s.delete(IDBKeyRange.bound(lo, hi)));
    },
    unavailable,
    // Na abertura é preciso distinguir uma chave que ainda não existe de uma leitura que falhou.
    async kv(k, fallback, required = false) {
      try {
        const r = await S.get('kv', k);
        return r ? r.v : fallback;
      } catch (e) {
        if (required) throw unavailable(e);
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
    // Quantos bytes ainda cabem, ou null quando o navegador não conta. Desde a versão 133, o Chrome e o Edge
    // respondem sempre "o que já usa + 10 GB" (ou o tamanho do disco, em GB inteiros), haja o que houver no
    // aparelho, para um site não reconhecer a pessoa por isso: esse número não serve. Sem ele, quem grava
    // muito precisa estar pronto para o erro de falta de espaço (V.store.isFull).
    async free() {
      const e = await S.estimate();
      if (!e || !e.quota) return null;
      const left = Math.max(0, e.quota - (e.usage || 0));
      return left % 1024 ** 3 === 0 ? null : left;
    },
    // Falta de espaço vem de dois jeitos: a cota do site (QuotaExceededError) ou o disco que encheu de verdade antes dela,
    // por fotos e outros apps. Aí o Chromium responde "DataError: Failed to write blobs (IO Error)".
    isFull: (err) => !!err && (/quota/i.test(String(err.name)) || (err.name === 'DataError' && /write blobs/i.test(String(err.message)))),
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
