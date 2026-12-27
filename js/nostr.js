/* Trilha · nostr.js
 * O mínimo da rede Nostr (NIP-01) para os aparelhos conectados conversarem sem servidor próprio:
 * assinatura Schnorr na curva secp256k1 (BIP-340), eventos e uma conexão com vários servidores
 * públicos (relays) ao mesmo tempo. Código próprio, sem dependências.
 *
 * Quem usa é sync.js. O conteúdo dos eventos já chega aqui cifrado (AES-GCM, com a chave do par de
 * aparelhos): os relays só veem a chave pública do par, a hora, o tipo e o tamanho das mensagens.
 *
 * As contas usam BigInt e o SHA-256 do navegador (crypto.subtle, só em páginas seguras: https ou
 * localhost). Assinar um evento leva poucos milissegundos.
 */
(function () {
  'use strict';
  const V = window.V;

  /* ---------- secp256k1 ---------- */
  const P = 2n ** 256n - 2n ** 32n - 977n;
  const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
  const G = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n, 1n];
  const ZERO = [0n, 1n, 0n]; // ponto no infinito (Z = 0)
  const mod = (a, m = P) => {
    const r = a % m;
    return r >= 0n ? r : r + m;
  };
  // Inverso modular pelo algoritmo de Euclides estendido.
  function inv(a, m = P) {
    let [x0, x1, r0, r1] = [0n, 1n, m, mod(a, m)];
    while (r1) {
      const q = r0 / r1;
      [x0, x1] = [x1, x0 - q * x1];
      [r0, r1] = [r1, r0 - q * r1];
    }
    return mod(x0, m);
  }
  // Pontos em coordenadas jacobianas [X, Y, Z] (x = X/Z², y = Y/Z³); a curva é y² = x³ + 7.
  function dbl(p) {
    const [X, Y, Z] = p;
    if (!Z || !Y) return ZERO;
    const A = mod(X * X);
    const B = mod(Y * Y);
    const C = mod(B * B);
    const D = mod(2n * (mod((X + B) * (X + B)) - A - C));
    const E = mod(3n * A);
    const X3 = mod(E * E - 2n * D);
    return [X3, mod(E * (D - X3) - 8n * C), mod(2n * Y * Z)];
  }
  function add(p, q) {
    if (!p[2]) return q;
    if (!q[2]) return p;
    const [X1, Y1, Z1] = p;
    const [X2, Y2, Z2] = q;
    const Z1Z1 = mod(Z1 * Z1);
    const Z2Z2 = mod(Z2 * Z2);
    const U1 = mod(X1 * Z2Z2);
    const U2 = mod(X2 * Z1Z1);
    const S1 = mod(Y1 * Z2 * Z2Z2);
    const S2 = mod(Y2 * Z1 * Z1Z1);
    const H = mod(U2 - U1);
    const r = mod(2n * (S2 - S1));
    if (!H) return r ? ZERO : dbl(p);
    const I = mod(4n * H * H);
    const J = mod(H * I);
    const W = mod(U1 * I);
    const X3 = mod(r * r - J - 2n * W);
    return [X3, mod(r * (W - X3) - 2n * S1 * J), mod((mod((Z1 + Z2) * (Z1 + Z2)) - Z1Z1 - Z2Z2) * H)];
  }
  // k·G, em coordenadas comuns [x, y].
  function mulG(k) {
    let acc = ZERO;
    let q = G;
    while (k > 0n) {
      if (k & 1n) acc = add(acc, q);
      q = dbl(q);
      k >>= 1n;
    }
    const zi = inv(acc[2]);
    const z2 = mod(zi * zi);
    return [mod(acc[0] * z2), mod(acc[1] * z2 * zi)];
  }

  /* ---------- bytes ---------- */
  const enc = new TextEncoder();
  const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  const unhex = (h) => Uint8Array.from(String(h).match(/[0-9a-f]{2}/gi) || [], (x) => parseInt(x, 16));
  const toBig = (b) => (b.length ? BigInt('0x' + hex(b)) : 0n);
  const be32 = (n) => unhex(n.toString(16).padStart(64, '0'));
  function concat(parts) {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let i = 0;
    for (const p of parts) out.set(p, i), (i += p.length);
    return out;
  }
  const sha256 = async (...parts) => new Uint8Array(await crypto.subtle.digest('SHA-256', concat(parts)));
  const tags = new Map();
  // Hash com etiqueta do BIP-340: SHA256(SHA256(etiqueta) || SHA256(etiqueta) || dados).
  async function tagged(tag, ...parts) {
    if (!tags.has(tag)) tags.set(tag, await sha256(enc.encode(tag)));
    const t = tags.get(tag);
    return sha256(t, t, ...parts);
  }

  /* ---------- chaves e assinatura (BIP-340) ---------- */
  // Chave secreta válida (entre 1 e n-1) a partir de 32 bytes quaisquer: refaz o hash se cair fora.
  async function secretFrom(bytes) {
    let b = Uint8Array.from(bytes);
    for (;;) {
      const d = toBig(b);
      if (d > 0n && d < N) return b;
      b = await sha256(b);
    }
  }
  // Chave pública "só x" (32 bytes, em hexadecimal), como o Nostr usa.
  const publicKey = (sk) => hex(be32(mulG(toBig(sk))[0]));

  async function sign(sk, msg, aux = crypto.getRandomValues(new Uint8Array(32))) {
    const d0 = toBig(sk);
    if (d0 <= 0n || d0 >= N) throw new Error('chave secreta inválida');
    const [px, py] = mulG(d0);
    const d = py & 1n ? N - d0 : d0;
    const a = await tagged('BIP0340/aux', aux);
    const t = be32(d).map((x, i) => x ^ a[i]);
    const k0 = mod(toBig(await tagged('BIP0340/nonce', t, be32(px), msg)), N);
    if (!k0) throw new Error('nonce inválido');
    const [rx, ry] = mulG(k0);
    const k = ry & 1n ? N - k0 : k0;
    const e = mod(toBig(await tagged('BIP0340/challenge', be32(rx), be32(px), msg)), N);
    return concat([be32(rx), be32(mod(k + e * d, N))]);
  }

  // Evento assinado (NIP-01). JSON.stringify escapa o texto do jeito que a especificação pede para
  // o que a Trilha manda (base64, números e etiquetas em ASCII).
  async function event(key, kind, tagList, content, createdAt = Math.floor(Date.now() / 1000)) {
    const id = await sha256(enc.encode(JSON.stringify([0, key.pub, createdAt, kind, tagList, content])));
    return { id: hex(id), pubkey: key.pub, created_at: createdAt, kind, tags: tagList, content, sig: hex(await sign(key.sk, id)) };
  }
  // Par de chaves a partir de 32 bytes de semente (a mesma semente dá sempre as mesmas chaves).
  async function keys(seed) {
    const sk = await secretFrom(seed);
    return { sk, pub: publicKey(sk) };
  }

  /* ---------- relays ---------- */
  /* Conexão com vários relays ao mesmo tempo. Cada assinatura (REQ) vai para todos; eventos repetidos
   * (o mesmo id vindo de mais de um relay) chegam uma vez só. Reconecta sozinho, com espera crescente,
   * e refaz as assinaturas com since = o último evento visto (menos uma folga).
   *   const pool = V.nostr.pool(urls, { key, onEvent(ev, subId), onStatus(info) });
   *   pool.sub('id', [filtros]); pool.unsub('id'); await pool.publish(ev); pool.wake(); pool.close();
   * key: as chaves usadas para responder ao AUTH (NIP-42), quando um relay pede. */
  function pool(urls, opts = {}) {
    const subs = new Map(); // id → { filters, last }
    const seen = new Set();
    const seenOrder = [];
    const waiting = new Map(); // id do evento → { resolve, oks, fails, timer }
    const relays = urls.map((url) => ({ url, ws: null, open: false, tries: 0, timer: 0, queue: [], authed: false }));
    let closed = false;

    const status = () => opts.onStatus && opts.onStatus({ open: relays.filter((r) => r.open).length, total: relays.length });
    const mark = (id) => {
      if (seen.has(id)) return false;
      seen.add(id);
      seenOrder.push(id);
      if (seenOrder.length > 2000) seen.delete(seenOrder.shift());
      return true;
    };
    function send(r, msg) {
      const s = JSON.stringify(msg);
      if (r.open && r.ws && r.ws.readyState === 1) return r.ws.send(s);
      // Relay fora do ar: só eventos esperam a reconexão (REQ e CLOSE são refeitos lá, e um AUTH
      // responde ao desafio daquela conexão). No máximo 50; os efêmeros valem por 1 minuto.
      if (msg[0] !== 'EVENT') return;
      r.queue.push({ s, at: Date.now(), eph: msg[1].kind >= 20000 && msg[1].kind < 30000 });
      if (r.queue.length > 50) r.queue.shift();
    }
    function req(r, id) {
      const s = subs.get(id);
      if (!s) return;
      // Na reconexão, pede só o que pode ter perdido (com 2 minutos de folga para relógios diferentes).
      const filters = s.filters.map((f) => (s.last && f.since !== undefined ? { ...f, since: Math.max(f.since, s.last - 120) } : f));
      send(r, ['REQ', id, ...filters]);
    }
    function connect(r) {
      if (closed) return;
      let ws;
      try {
        ws = new WebSocket(r.url);
      } catch {
        return retry(r);
      }
      r.ws = ws;
      ws.onopen = () => {
        r.open = true;
        r.since = Date.now(); // a espera só volta ao começo depois de a conexão durar (onclose)
        for (const id of subs.keys()) req(r, id);
        for (const q of r.queue.splice(0)) if (!q.eph || Date.now() - q.at < 60000) ws.send(q.s);
        status();
      };
      ws.onmessage = (m) => {
        let msg;
        try {
          msg = JSON.parse(m.data);
        } catch {
          return;
        }
        if (!Array.isArray(msg)) return;
        const [type, a, b, c] = msg;
        if (type === 'EVENT' && b && typeof b.id === 'string') {
          const s = subs.get(a);
          if (s && b.created_at > (s.last || 0)) s.last = b.created_at;
          if (s && mark(b.id) && opts.onEvent) opts.onEvent(b, a, r.url);
        } else if (type === 'OK') {
          const w = waiting.get(a);
          if (!w) return;
          if (b) w.oks.push(r.url);
          else w.fails.push(r.url + ': ' + c);
          if (w.oks.length || w.oks.length + w.fails.length >= relays.length) finish(a);
        } else if (type === 'EOSE') {
          if (opts.onEose) opts.onEose(a, r.url);
        } else if (type === 'AUTH' && typeof a === 'string' && opts.key) {
          // NIP-42: alguns relays só entregam ou aceitam certos eventos depois do AUTH.
          event(opts.key, 22242, [['relay', r.url], ['challenge', a]], '')
            .then((ev) => {
              r.authed = true;
              send(r, ['AUTH', ev]);
            })
            .catch(() => {});
        } else if (type === 'CLOSED' && typeof b === 'string' && /^auth-required/.test(b) && subs.has(a)) {
          setTimeout(() => r.open && req(r, a), 1500); // tenta de novo depois do AUTH
        }
      };
      ws.onclose = () => {
        const was = r.open;
        if (r.since && Date.now() - r.since > 30000) r.tries = 0;
        r.since = 0;
        r.open = false;
        r.ws = null;
        if (was) status();
        retry(r);
      };
      ws.onerror = () => {};
    }
    function retry(r) {
      if (closed) return;
      clearTimeout(r.timer);
      const wait = Math.min(60000, 2000 * 2 ** Math.min(r.tries++, 5));
      r.timer = setTimeout(() => connect(r), wait + Math.random() * 1000);
    }
    function finish(id) {
      const w = waiting.get(id);
      if (!w) return;
      waiting.delete(id);
      clearTimeout(w.timer);
      w.resolve({ ok: w.oks.length > 0, oks: w.oks, fails: w.fails });
    }
    relays.forEach(connect);

    return {
      relays,
      get open() {
        return relays.filter((r) => r.open).length;
      },
      sub(id, filters) {
        subs.set(id, { filters, last: 0 });
        for (const r of relays) if (r.open) req(r, id);
      },
      unsub(id) {
        if (!subs.delete(id)) return;
        for (const r of relays) if (r.open) send(r, ['CLOSE', id]);
      },
      // Reconecta agora os relays fora do ar (a tela acendeu, a internet voltou), sem a espera crescente.
      wake() {
        if (closed) return;
        for (const r of relays) {
          if (r.ws) continue; // aberto ou conectando
          clearTimeout(r.timer);
          r.tries = 0;
          connect(r);
        }
      },
      // Resolve com { ok, oks, fails } quando um relay aceita, todos respondem ou o tempo acaba.
      publish(ev, timeout = 8000) {
        mark(ev.id); // o próprio evento, se voltar pela assinatura, não conta como novo
        return new Promise((resolve) => {
          waiting.set(ev.id, { resolve, oks: [], fails: [], timer: setTimeout(() => finish(ev.id), timeout) });
          for (const r of relays) send(r, ['EVENT', ev]);
        });
      },
      close() {
        closed = true;
        for (const r of relays) {
          clearTimeout(r.timer);
          if (r.ws)
            try {
              r.ws.close();
            } catch {}
          r.open = false;
        }
        for (const id of [...waiting.keys()]) finish(id);
      },
    };
  }

  V.nostr = { keys, publicKey, sign, event, pool, hex, unhex, sha256 };
})();
