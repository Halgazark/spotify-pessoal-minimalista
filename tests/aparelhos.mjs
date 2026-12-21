// Teste de ponta a ponta dos aparelhos conectados (sync.js, nostr.js, qr.js e aparelhos.js): dois
// navegadores de verdade (Chromium, via Playwright), um no papel do computador e outro no de um
// celular Android, e um relay Nostr mínimo, local, no lugar dos relays públicos.
//
// Uso:
//   node tests/aparelhos.mjs <pasta_fixtures> [pasta_capturas]
//   ORDEM=computador node tests/aparelhos.mjs <pasta_fixtures>   (ou ORDEM=celular)
//
//   pasta_fixtures  saída de `python3 tests/make_fixtures.py <pasta>` (as músicas do computador).
//   pasta_capturas  onde salvar capturas de tela das etapas (e de cada etapa que falhar).
//   ORDEM           qual dos dois abre a conexão direta (o de id menor). Sem ela, os ids são
//                   sorteados, como no app; o resumo do fim diz qual abriu.
//
// Confere: o QR code e o link de pareamento (e os erros: código estragado, link aberto no próprio
// computador); a pergunta de quais músicas trazer; a transferência com "Parar" e "Sincronizar
// agora" nos dois aparelhos (um deles é sempre o que não abre a conexão direta); músicas, capas,
// letras, curtidas, playlists, contagens e Retrospectiva iguais nos dois; mudanças nos dois
// sentidos pelo relay, inclusive com um dos aparelhos fechado e com o relay fora do ar por uns
// segundos (e a reconexão na hora quando a tela acende); oferta e resposta perdidas no relay;
// remoção; "Receber de novo" no meio de um envio; apagar histórico; desconectar. E, do lado do
// relay: assinaturas BIP-340 válidas, ids certos, a resposta ao AUTH (NIP-42) e só texto cifrado
// (nenhum nome de música).
//
// O relay e o site rodam num servidor só, numa porta livre. O Chromium sobe com WebRTC liberado para
// endereços locais (no contêiner não há mDNS) e sem exigir clique para tocar.

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = process.argv[2] ? path.resolve(process.argv[2]) : null;
const SHOTS = process.argv[3] ? path.resolve(process.argv[3]) : null;
if (!FIX || !fs.existsSync(path.join(FIX, 'biblioteca'))) {
  console.error('Uso: node tests/aparelhos.mjs <pasta_fixtures> [pasta_capturas]\n(a pasta vem de: python3 tests/make_fixtures.py <pasta>)');
  process.exit(2);
}
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const ORDEM = process.env.ORDEM || '';
if (!['', 'computador', 'celular'].includes(ORDEM)) {
  console.error('ORDEM deve ser "computador" ou "celular" (quem abre a conexão direta).');
  process.exit(2);
}

/* ---------- Playwright ---------- */
const require = createRequire(import.meta.url);
let pw = null;
for (const id of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright']) {
  if (!id) continue;
  try {
    pw = require(id);
    break;
  } catch {}
}
if (!pw) {
  console.error('Playwright não encontrado. Instale com: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}

/* ---------- BIP-340 (só para conferir as assinaturas que chegam ao relay) ---------- */
const FP = 2n ** 256n - 2n ** 32n - 977n;
const FN = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const GP = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n, 1n];
const md = (a, m = FP) => ((a % m) + m) % m;
function powm(b, e, m) {
  let r = 1n;
  b = md(b, m);
  for (; e > 0n; e >>= 1n) {
    if (e & 1n) r = (r * b) % m;
    b = (b * b) % m;
  }
  return r;
}
function invm(a, m = FP) {
  let [x0, x1, r0, r1] = [0n, 1n, m, md(a, m)];
  while (r1) {
    const q = r0 / r1;
    [x0, x1] = [x1, x0 - q * x1];
    [r0, r1] = [r1, r0 - q * r1];
  }
  return md(x0, m);
}
// Pontos em coordenadas jacobianas [X, Y, Z]; Z = 0 é o infinito.
function jdbl([X, Y, Z]) {
  if (!Z || !Y) return [0n, 1n, 0n];
  const S = md(4n * X * Y * Y);
  const M = md(3n * X * X);
  const X3 = md(M * M - 2n * S);
  return [X3, md(M * (S - X3) - 8n * Y ** 4n), md(2n * Y * Z)];
}
function jadd(p, q) {
  if (!p[2]) return q;
  if (!q[2]) return p;
  const [X1, Y1, Z1] = p;
  const [X2, Y2, Z2] = q;
  const U1 = md(X1 * Z2 * Z2);
  const U2 = md(X2 * Z1 * Z1);
  const S1 = md(Y1 * Z2 ** 3n);
  const S2 = md(Y2 * Z1 ** 3n);
  if (U1 === U2) return S1 === S2 ? jdbl(p) : [0n, 1n, 0n];
  const H = md(U2 - U1);
  const R = md(S2 - S1);
  const X3 = md(R * R - H ** 3n - 2n * U1 * H * H);
  return [X3, md(R * (U1 * H * H - X3) - S1 * H ** 3n), md(H * Z1 * Z2)];
}
function jmul(p, k) {
  let acc = [0n, 1n, 0n];
  for (; k > 0n; k >>= 1n) {
    if (k & 1n) acc = jadd(acc, p);
    p = jdbl(p);
  }
  return acc;
}
const sha256 = (...parts) => crypto.createHash('sha256').update(Buffer.concat(parts)).digest();
const tagged = (tag, msg) => {
  const t = sha256(Buffer.from(tag));
  return sha256(t, t, msg);
};
function verify(pubHex, msgHex, sigHex) {
  try {
    const px = BigInt('0x' + pubHex);
    if (px >= FP) return false;
    const y2 = md(px ** 3n + 7n);
    let y = powm(y2, (FP + 1n) / 4n, FP);
    if (md(y * y) !== y2) return false;
    if (y & 1n) y = FP - y;
    const r = BigInt('0x' + sigHex.slice(0, 64));
    const s = BigInt('0x' + sigHex.slice(64, 128));
    if (r >= FP || s >= FN) return false;
    const e = md(BigInt('0x' + tagged('BIP0340/challenge', Buffer.concat([Buffer.from(sigHex.slice(0, 64), 'hex'), Buffer.from(pubHex, 'hex'), Buffer.from(msgHex, 'hex')])).toString('hex')), FN);
    const R = jadd(jmul(GP, s), jmul([px, FP - y, 1n], e));
    if (!R[2]) return false;
    const zi = invm(R[2]);
    const x = md(R[0] * zi * zi);
    const yy = md(R[1] * zi * zi * zi);
    return !(yy & 1n) && x === r;
  } catch {
    return false;
  }
}
// Vetores de teste da BIP-340 (0 e 1): a conferência do relay confere a si mesma antes.
if (
  !verify('f9308a019258c31049344f85f89d5229b531c845836f99b08601f113bce036f9', '0'.repeat(64), 'e907831f80848d1069a5371b402410364bdf1c5f8307b0084c55f1ce2dca821525f66a4a85ea8b71e482a74f382d2ce5ebeee8fdb2172f477df4900d310536c0') ||
  !verify('dff1d77f2a671c5f36183726db2341be58feae1da2deced843240f7b502ba659', '243f6a8885a308d313198a2e03707344a4093822299f31d0082efa98ec4e6c89', '6896bd60eeae296db48a229ff71dfe071bde413e6d43f917dc8dcf8c78de33418906d11ac976abccb20b091292bff4ea897efcb639ea871cfa95f6de339e4b0a')
) {
  console.error('A conferência de assinaturas do teste está errada (vetores da BIP-340).');
  process.exit(2);
}

/* ---------- site e relay ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (rel === '/__iframe.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return res.end('<!DOCTYPE html><title>moldura</title><iframe src="/index.html#ajustes" style="width:1100px;height:760px;border:0"></iframe>');
  }
  const file = path.join(ROOT, rel === '/' ? 'index.html' : rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    return res.end('404');
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});

// Relay Nostr mínimo (NIP-01, NIP-42) sobre um WebSocket escrito aqui (RFC 6455, só o necessário).
// lose: { computador: n, celular: n } perde os próximos n avisos grandes (oferta ou resposta, os
// únicos com SDP) daquele aparelho, como quando o outro está sem conexão com o relay.
const relay = { conns: new Set(), stored: [], events: [], badId: 0, badSig: 0, auths: 0, down: false, lose: {}, lost: [] };
const BIG = 700; // tamanho do conteúdo cifrado acima do qual um aviso tem SDP (oi, pausa e tchau ficam bem abaixo)
const eventId = (ev) => crypto.createHash('sha256').update(JSON.stringify([0, ev.pubkey, ev.created_at, ev.kind, ev.tags, ev.content])).digest('hex');
const dTag = (ev) => (ev.tags.find((t) => t[0] === 'd') || [])[1] || '';
function frame(op, data) {
  const head = data.length < 126 ? Buffer.from([0x80 | op, data.length]) : data.length < 65536 ? Buffer.from([0x80 | op, 126, data.length >> 8, data.length & 255]) : Buffer.concat([Buffer.from([0x80 | op, 127]), (() => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(data.length)); return b; })()]);
  return Buffer.concat([head, data]);
}
const send = (c, msg) => c.socket.writable && c.socket.write(frame(1, Buffer.from(JSON.stringify(msg))));
function matches(f, ev) {
  if (f.ids && !f.ids.includes(ev.id)) return false;
  if (f.kinds && !f.kinds.includes(ev.kind)) return false;
  if (f.authors && !f.authors.includes(ev.pubkey)) return false;
  if (f.since && ev.created_at < f.since) return false;
  if (f.until && ev.created_at > f.until) return false;
  for (const k of Object.keys(f)) if (k[0] === '#' && !ev.tags.some((t) => t[0] === k.slice(1) && f[k].includes(t[1]))) return false;
  return true;
}
function onMessage(c, text) {
  let msg;
  try {
    msg = JSON.parse(text);
  } catch {
    return;
  }
  if (!Array.isArray(msg)) return;
  if (msg[0] === 'EVENT') {
    const ev = msg[1];
    if (!ev || eventId(ev) !== ev.id) return relay.badId++, send(c, ['OK', ev && ev.id, false, 'invalid: id']);
    if (!verify(ev.pubkey, ev.id, ev.sig)) return relay.badSig++, send(c, ['OK', ev.id, false, 'invalid: sig']);
    relay.events.push(ev);
    if (ev.kind < 20000 || ev.kind >= 30000) {
      // Endereçável (30000–39999): fica só o mais novo de cada chave + tipo + etiqueta d.
      const i = ev.kind >= 30000 ? relay.stored.findIndex((x) => x.kind === ev.kind && x.pubkey === ev.pubkey && dTag(x) === dTag(ev)) : -1;
      if (i >= 0 && relay.stored[i].created_at >= ev.created_at) return send(c, ['OK', ev.id, true, 'duplicate: older']);
      if (i >= 0) relay.stored.splice(i, 1);
      relay.stored.push(ev);
    }
    send(c, ['OK', ev.id, true, '']);
    if (ev.kind === 21088 && ev.content.length > BIG && relay.lose[c.who] > 0) return relay.lose[c.who]--, relay.lost.push(c.who);
    for (const o of relay.conns) for (const [sid, filters] of o.subs) if (filters.some((f) => matches(f, ev))) send(o, ['EVENT', sid, ev]);
  } else if (msg[0] === 'REQ') {
    const [, sid, ...filters] = msg;
    c.subs.set(sid, filters);
    for (const ev of relay.stored) if (filters.some((f) => matches(f, ev))) send(c, ['EVENT', sid, ev]);
    send(c, ['EOSE', sid]);
  } else if (msg[0] === 'CLOSE') c.subs.delete(msg[1]);
  else if (msg[0] === 'AUTH') {
    const ev = msg[1];
    const ch = ev && (ev.tags.find((t) => t[0] === 'challenge') || [])[1];
    if (ev && ev.kind === 22242 && ch === c.challenge && eventId(ev) === ev.id && verify(ev.pubkey, ev.id, ev.sig)) relay.auths++;
  }
}
server.on('upgrade', (req, socket) => {
  if (relay.down || !/^\/relay/.test(req.url)) return socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n');
  const accept = crypto.createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  const who = /Android/.test(req.headers['user-agent'] || '') ? 'celular' : 'computador';
  const c = { socket, who, subs: new Map(), buf: Buffer.alloc(0), parts: [], challenge: crypto.randomBytes(8).toString('hex') };
  relay.conns.add(c);
  socket.on('close', () => relay.conns.delete(c));
  socket.on('error', () => {});
  socket.on('data', (d) => {
    c.buf = Buffer.concat([c.buf, d]);
    for (;;) {
      const b = c.buf;
      if (b.length < 2) return;
      const fin = b[0] & 0x80;
      const op = b[0] & 0x0f;
      let len = b[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (b.length < 4) return;
        len = b.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (b.length < 10) return;
        len = Number(b.readBigUInt64BE(2));
        off = 10;
      }
      const masked = b[1] & 0x80;
      if (b.length < off + (masked ? 4 : 0) + len) return;
      const mask = masked ? b.subarray(off, off + 4) : null;
      off += masked ? 4 : 0;
      const data = Buffer.from(b.subarray(off, off + len));
      if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      c.buf = b.subarray(off + len);
      if (op === 8) return socket.end(frame(8, Buffer.alloc(0)));
      if (op === 9) socket.write(frame(10, data));
      else if (op <= 2) {
        c.parts.push(data);
        if (fin) {
          const text = Buffer.concat(c.parts).toString('utf8');
          c.parts = [];
          onMessage(c, text);
        }
      }
    }
  });
  send(c, ['AUTH', c.challenge]);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const PORT = server.address().port;
const URL_APP = `http://127.0.0.1:${PORT}/index.html`;
const CFG = { relays: [`ws://127.0.0.1:${PORT}/relay`], ice: [] };

/* ---------- navegadores ---------- */
const utf8 = /utf-?8/i.test(process.env.LC_ALL || process.env.LANG || '') ? {} : { LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' };
const browser = await pw.chromium.launch({
  env: { ...process.env, ...utf8 },
  args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection', '--autoplay-policy=no-user-gesture-required'],
});
const errors = [];
let outage = false; // relay fora do ar de propósito: o navegador registra as tentativas de conexão
const watch = (p, who) => {
  p.on('console', (m) => m.type() === 'error' && !(outage && /^WebSocket connection to 'ws:\/\/127\.0\.0\.1:\d+\/relay' failed/.test(m.text())) && errors.push(`[${who}] ${m.text()}`));
  p.on('pageerror', (e) => errors.push(`[${who}] ${e.message}`));
};
const setCfg = (cfg) => {
  window.__trilhaSync = cfg;
};
const pcCtx = await browser.newContext({ viewport: { width: 1280, height: 860 }, colorScheme: 'dark', deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'] });
await pcCtx.addInitScript(setCfg, CFG);
const celCtx = await browser.newContext({ ...pw.devices['Galaxy S24'], colorScheme: 'light' });
await celCtx.addInitScript(setCfg, CFG);
async function openPage(ctx, who, url = URL_APP) {
  const p = await ctx.newPage();
  watch(p, who);
  await p.goto(url);
  await p.waitForSelector('html.ready', { timeout: 20000 });
  return p;
}

/* ---------- mini harness ---------- */
let passed = 0;
const failed = [];
let pc = null;
let cel = null;
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
function ok(cond, msg) {
  if (!cond) throw new Error(msg);
}
async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (e) {
    failed.push(name);
    console.log('  ✗ ' + name + '\n      ' + String((e && e.message) || e).split('\n')[0]);
    // O estado da sincronização nos dois, para entender a falha sem rodar de novo.
    for (const [p, who] of [[pc, 'computador'], [cel, 'celular']]) {
      if (!p || p.isClosed()) continue;
      const st = await p.evaluate(() => JSON.stringify(V.sync.list().map((x) => ({ ...x, stats: undefined })))).catch(() => '?');
      console.log(`      ${who}: ${st.slice(0, 600)}`);
    }
    if (SHOTS) {
      for (const [p, who] of [[pc, 'computador'], [cel, 'celular']]) if (p && !p.isClosed()) await p.screenshot({ path: path.join(SHOTS, `falha-${slug(name)}-${who}.png`) }).catch(() => {});
    }
  }
}
const shot = async (p, name) => {
  if (!SHOTS || !p) return;
  await sleep(450); // o fim das animações de entrada (diálogo, aviso)
  await p.screenshot({ path: path.join(SHOTS, name + '.png') });
};
const until = (p, fn, arg, timeout = 15000) => p.waitForFunction(fn, arg, { timeout, polling: 100 });
const js = (p, fn, arg) => p.evaluate(fn, arg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const toastHas = (p, text, timeout = 15000) => until(p, (t) => [...document.querySelectorAll('#toasts .toast')].some((x) => (t.startsWith('/') ? new RegExp(t.slice(1, -1)) : null)?.test(x.textContent) ?? x.textContent.includes(t)), text, timeout);
async function waitNode(fn, timeout, msg) {
  const t0 = Date.now();
  while (!fn()) {
    if (Date.now() - t0 > timeout) throw new Error(msg);
    await sleep(100);
  }
}
// Uma escuta de verdade: toca a música 4× mais rápido até contar (5 s de música) e pausa.
async function listen(p, id) {
  const n = await js(p, () => V.lib.history.length);
  await js(p, (id) => V.player.playContext([id], 0, { type: 'songs', id: 'songs', name: 'Músicas' }), id);
  await until(p, () => V.player.isPlaying() && V.player.audio.currentTime > 0.05, null, 15000);
  await js(p, () => (V.player.audio.playbackRate = 4));
  await until(p, (n) => V.lib.history.length > n, n, 20000);
  await js(p, () => {
    V.player.audio.playbackRate = 1;
    if (V.player.isPlaying()) V.player.toggle();
  });
}
const copies = (p) => js(p, () => [...V.lib.tracks.values()].filter((t) => t.from).length);
// Com ORDEM, troca o id deste aparelho antes de conectar: quem tem o id menor abre a conexão direta.
async function forceOrder(p, who) {
  if (!ORDEM) return;
  const id = (ORDEM === who ? '0000' : 'ffff') + crypto.randomBytes(6).toString('hex');
  await js(p, async (id) => {
    await V.sync.start();
    const me = { ...V.sync.me, id };
    await V.store.setKv('sync:me', me);
    V.sync._t.setMe(me);
  }, id);
}
let opener = ''; // quem abriu a conexão direta (o de id menor)
const pairId = (p) => js(p, () => V.sync.pairs[0] && V.sync.pairs[0].id);
// O que os dois aparelhos devem ter igual.
const snap = (p) =>
  js(p, async () => {
    const tracks = [...V.lib.tracks.values()].filter((t) => t.src !== 'demo').sort((a, b) => (a.id < b.id ? -1 : 1));
    const log = await V.retro.load();
    return {
      ids: tracks.map((t) => t.id).join(','),
      titles: tracks.map((t) => t.title).join('|'),
      albums: tracks.map((t) => t.album + '/' + t.artists.join('+')).join('|'),
      liked: tracks.filter((t) => t.liked).map((t) => t.id).join(','),
      plays: tracks.map((t) => t.plays || 0).join(','),
      covers: tracks.map((t) => (t.cover ? (V.lib.covers.has(t.cover) ? 'ok' : 'falta') : '-')).join(','),
      lyr: tracks.map((t) => t.lyr || 0).join(','),
      pls: [...V.lib.playlists.values()].map((x) => x.name + ':' + x.ids.join('+')).sort().join('|'),
      log: log.map((e) => e.at + ':' + e.id).sort().join(','),
      hist: V.lib.history.map((h) => h.at + ':' + h.id).sort().join(','),
    };
  });

console.log('\nComputador (1280×860, escuro) e celular Android (Galaxy S24, claro)');
const ids = {}; // músicas usadas nas etapas, pelo título
let link = '';
let plId = '';

await step('dentro de uma moldura (como no artefato do Claude), a seção explica onde funciona', async () => {
  const p = await pcCtx.newPage();
  watch(p, 'moldura');
  await p.goto(`http://127.0.0.1:${PORT}/__iframe.html`);
  const f = p.frameLocator('iframe');
  await f.locator('#sync-set').waitFor({ timeout: 20000 });
  const text = await f.locator('#sync-set').textContent();
  ok(/Dentro do Claude/.test(text) && (await f.locator('#sync-set [data-act="sync-invite"]').count()) === 0, text);
  await p.close();
});

await step('computador: importa a pasta de teste (21 músicas copiadas)', async () => {
  pc = await openPage(pcCtx, 'computador');
  await forceOrder(pc, 'computador');
  await pc.setInputFiles('#in-folder', path.join(FIX, 'biblioteca'));
  await until(pc, () => !V.lib.importing && [...V.lib.tracks.values()].filter((t) => t.src === 'blob').length === 21 && ![...V.lib.tracks.values()].some((t) => t.src === 'demo'), null, 90000);
  Object.assign(
    ids,
    await js(pc, () => {
      const by = (title) => [...V.lib.tracks.values()].find((t) => t.title === title).id;
      return { mar: by('Canção do Mar'), noite: by('夜の海'), abertura: by('Abertura'), segunda: by('Segunda'), expresso: by('Expresso'), coado: by('Coado'), ensaio: by('Ensaio Geral'), take: by('Take Dois'), vento: by('Vento Sul'), antiga: by('Tag Antiga'), xss: by('<img src=x onerror="window.__xss=1">'), ruido: by('Ruído MP3') };
    })
  );
});

await step('computador: curtidas, uma playlist, escutas e contagens antigas antes de conectar', async () => {
  plId = await js(pc, (ids) => {
    V.lib.toggleLike(ids.mar);
    V.lib.toggleLike(ids.xss);
    const t = V.lib.tracks.get(ids.antiga);
    t.plays = 5; // tocada 5 vezes antes do diário de escuta existir
    V.lib.saveTrack(t);
    return V.lib.createPlaylist('Viagem', [ids.abertura, ids.segunda, ids.mar]).id;
  }, ids);
  await listen(pc, ids.mar);
  await listen(pc, ids.expresso);
  await listen(pc, ids.ruido);
  const s = await js(pc, (ids) => ({ h: V.lib.history.length, p: V.lib.tracks.get(ids.mar).plays }), ids);
  ok(s.h === 3 && s.p === 1, JSON.stringify(s));
});

await step('computador: Ajustes → Seus aparelhos → “Conectar um celular” mostra o QR code do link', async () => {
  await js(pc, () => V.ui.go('ajustes'));
  const sec = await pc.textContent('#sync-set');
  ok(/Tenha no celular as mesmas músicas daqui/.test(sec), sec);
  await pc.click('#sync-set [data-act="sync-invite"]');
  await pc.waitForSelector('.dlg .pair-qr svg', { timeout: 10000 });
  await until(pc, () => /Esperando o celular/.test(document.querySelector('.dlg .pair-st').textContent), null, 10000);
  await pc.click('.dlg [data-copy]');
  link = await js(pc, () => navigator.clipboard.readText());
  ok(new RegExp(`^http://127\\.0\\.0\\.1:${PORT}/#parear=[A-Za-z0-9_-]{22}$`).test(link), 'link: ' + link);
  // O navegador reescreve o SVG ao montar (aspas, tags vazias): compara montado com montado.
  const same = await js(pc, (url) => {
    const box = document.createElement('div');
    box.innerHTML = V.qr.svg(url, { ecl: 'M', border: 4, label: 'Código QR para conectar o celular' });
    return document.querySelector('.dlg .pair-qr').innerHTML === box.innerHTML;
  }, link);
  ok(same, 'o QR na tela não é o do link copiado');
  await toastHas(pc, 'Link copiado');
  await shot(pc, 'computador-qr');
  if (SHOTS) await pc.locator('.dlg .pair-qr').screenshot({ path: path.join(SHOTS, 'qr-code.png') });
});

await step('o link aberto no próprio computador (outra aba) explica que é para o celular', async () => {
  const tab = await openPage(pcCtx, 'computador, outra aba', link);
  await tab.waitForSelector('.dlg h2:has-text("Conectar aparelhos?")', { timeout: 10000 });
  ok(!/parear/.test(await js(tab, () => location.hash)), 'o código ficou no endereço da aba');
  await tab.click('.dlg .btn.primary');
  await tab.waitForSelector('.dlg h2:has-text("Não deu para conectar")', { timeout: 20000 });
  const text = await tab.textContent('.dlg');
  ok(/próprio aparelho que mostra o código/.test(text), text);
  await tab.close();
  ok(/Esperando o celular/.test(await pc.textContent('.dlg .pair-st')), 'o código do computador parou de valer');
});

await step('celular: código estragado no link dá um aviso claro', async () => {
  cel = await openPage(celCtx, 'celular', URL_APP + '#parear=abc');
  await forceOrder(cel, 'celular');
  await cel.waitForSelector('.dlg h2:has-text("Conectar aparelhos?")', { timeout: 10000 });
  await cel.click('.dlg .btn.primary');
  await cel.waitForSelector('.dlg h2:has-text("Não deu para conectar")', { timeout: 10000 });
  ok(/Este código não funciona/.test(await cel.textContent('.dlg')), 'aviso');
  await cel.click('.dlg .btn.primary');
});

await step('celular: abre o link do QR; o código sai do endereço e a Trilha pergunta antes de conectar', async () => {
  await cel.goto(link);
  await cel.waitForSelector('html.ready', { timeout: 20000 });
  ok(!/parear/.test(await js(cel, () => location.href)), 'o código ficou no endereço');
  await cel.waitForSelector('.dlg h2:has-text("Conectar aparelhos?")', { timeout: 10000 });
  await shot(cel, 'celular-confirmar');
  await cel.click('.dlg .btn.primary');
});

await step('os dois se conectam: avisos, o QR fecha e cada um vê o outro em Ajustes', async () => {
  await toastHas(pc, 'Conectado com o Celular Android', 30000);
  await toastHas(cel, 'Conectado com o Computador Linux', 30000);
  await until(pc, () => !document.querySelector('.dlg .pair-qr'), null, 5000);
  await until(cel, () => V.ui.route.v === 'ajustes' && document.querySelector('#sync-set .dev b'), null, 5000);
  ok((await cel.textContent('#sync-set .dev b')) === 'Computador Linux', 'nome no celular');
  await until(pc, () => document.querySelector('#sync-set .dev b') && document.querySelector('#sync-set .dev b').textContent === 'Celular Android', null, 5000);
  ok((await pairId(pc)) === (await pairId(cel)), 'os dois guardaram pares diferentes');
  opener = (await js(pc, () => V.sync.me.id)) < (await js(cel, () => V.sync.me.id)) ? 'computador' : 'celular';
  ok(!ORDEM || opener === ORDEM, `ORDEM=${ORDEM}, mas quem abre a conexão é o ${opener}`);
});

await step('celular: pergunta quais músicas trazer, com quantas são e o tamanho', async () => {
  await cel.waitForSelector('.dlg h2:has-text("Quais músicas trazer?")', { timeout: 30000 });
  const text = await cel.textContent('.dlg');
  ok(/O Computador Linux tem 21 músicas que não estão aqui/.test(text), text);
  ok((await cel.locator('.dlg [data-choice="curtidas"]').count()) === 1, 'sem a opção “Só as curtidas e as das playlists”');
  ok(/4 músicas/.test(await cel.textContent('.dlg [data-choice="curtidas"]')), 'curtidas + playlist deviam ser 4');
  await shot(cel, 'celular-pergunta');
  // O envio fica devagar (um arquivo a cada 350 ms), para dar tempo de ver o andamento e de parar.
  await js(pc, () => {
    const get = V.lib.getFile;
    window.__getFile = get;
    V.lib.getFile = async (t, ask) => (await new Promise((r) => setTimeout(r, 350)), get(t, ask));
  });
  await cel.click('.dlg [data-choice="tudo"]');
});

await step('andamento: no canto e em Ajustes, no celular (recebendo) e no computador (enviando)', async () => {
  await until(cel, () => !document.querySelector('#task').hidden && /Recebendo do Computador Linux/.test(document.querySelector('#task-title').textContent), null, 20000);
  await until(pc, () => !document.querySelector('#task').hidden && /Enviando para o Celular Android/.test(document.querySelector('#task-title').textContent), null, 20000);
  await until(cel, () => /Recebendo \d+ de 21 músicas/.test(document.querySelector('#sync-set [data-dev-st]').textContent) && !document.querySelector('#sync-set [data-dev-m]').hidden, null, 10000);
  await shot(cel, 'celular-recebendo');
  await shot(pc, 'computador-enviando');
});

await step('“Parar” no celular interrompe o envio, e ele não recomeça sozinho', async () => {
  await until(cel, () => V.sync.list()[0].session && V.sync.list()[0].session.recv.n >= 3, null, 30000);
  await cel.click('#task [data-act="sync-stop"]');
  await toastHas(cel, 'Envio parado');
  const n = await copies(cel);
  ok(n >= 3 && n < 21, 'recebidas: ' + n);
  await until(pc, () => !V.sync.list()[0].session && document.querySelector('#task').hidden, null, 10000);
  // O computador fica sabendo que foi uma pausa lá, não uma falha.
  await toastHas(pc, 'O envio foi pausado no Celular Android', 10000);
  await sleep(4000);
  const after = await js(cel, () => ({ n: [...V.lib.tracks.values()].filter((t) => t.from).length, s: !!V.sync.list()[0].session, st: document.querySelector('#sync-set [data-dev-st]').textContent, task: document.querySelector('#task').hidden }));
  ok(after.n === n && !after.s && after.task, 'recomeçou sozinho: ' + JSON.stringify(after));
  ok(/Pausado aqui/.test(after.st), after.st);
  const st = await pc.textContent('#sync-set [data-dev-st]');
  ok(/Pausado no Celular Android/.test(st), 'computador: ' + st);
  await shot(cel, 'celular-pausado');
});

await step('“Sincronizar agora” no celular continua de onde parou, na hora', async () => {
  const before = await copies(cel);
  await cel.click('#sync-set [data-act="sync-now"]');
  await until(cel, (b) => [...V.lib.tracks.values()].filter((t) => t.from).length >= b + 3, before, 20000);
  ok(!(await js(pc, () => V.sync.list()[0].held)), 'o computador continuou achando que o celular estava pausado');
});

await step('“Parar” no computador pausa o envio; o celular avisa que pausou lá e não insiste', async () => {
  await pc.click('#task [data-act="sync-stop"]');
  await toastHas(pc, 'Envio parado');
  await toastHas(cel, 'O envio foi pausado no Computador Linux', 10000);
  await until(cel, () => !V.sync.list()[0].session && document.querySelector('#task').hidden, null, 10000);
  const n = await copies(cel);
  ok(n < 21, 'o envio terminou antes de parar');
  await sleep(4000);
  const after = await js(cel, () => ({ n: [...V.lib.tracks.values()].filter((t) => t.from).length, s: !!V.sync.list()[0].session, st: document.querySelector('#sync-set [data-dev-st]').textContent }));
  ok(after.n === n && !after.s && !(await js(pc, () => !!V.sync.list()[0].session)), 'recomeçou sozinho: ' + JSON.stringify(after));
  ok(/Pausado no Computador Linux/.test(after.st), 'celular: ' + after.st);
  const st = await pc.textContent('#sync-set [data-dev-st]');
  ok(/Pausado aqui/.test(st), 'computador: ' + st);
  await shot(pc, 'computador-pausado');
});

await step('“Sincronizar agora” no computador continua e termina (21 músicas)', async () => {
  const before = await copies(cel);
  await pc.click('#sync-set [data-act="sync-now"]');
  await toastHas(cel, `/${21 - before} músicas recebidas do Computador Linux/`, 30000);
  await toastHas(pc, 'músicas enviadas para o Celular Android', 10000);
  ok((await copies(cel)) === 21, 'faltaram músicas');
  await until(cel, () => document.querySelector('#task').hidden && !V.sync.list()[0].session, null, 10000);
  await js(pc, () => (V.lib.getFile = window.__getFile));
  // As linhas dos aparelhos em Ajustes acompanham o fim: sem "Recebendo", sem barra, sem "Pausado",
  // com as 21.
  const row = () =>
    js(cel, () => ({
      st: document.querySelector('#sync-set [data-dev-st]').textContent,
      n: document.querySelector('#sync-set [data-dev-n]').textContent,
      bar: !document.querySelector('#sync-set [data-dev-m]').hidden,
      bodies: document.querySelectorAll('#sync-body').length,
      vis: document.visibilityState,
      list: JSON.stringify({ ...V.sync.list()[0], stats: undefined }),
    }));
  const t0 = Date.now();
  let r = await row();
  while (Date.now() - t0 < 5000 && (/Recebendo|Pausado/.test(r.st) || r.bar || !/^21 músicas vieram de lá$/.test(r.n))) {
    await sleep(200);
    r = await row();
  }
  ok(!/Recebendo|Pausado/.test(r.st) && /sincronizado/.test(r.st) && !r.bar && /^21 músicas vieram de lá$/.test(r.n), 'a linha do aparelho ficou parada: ' + JSON.stringify(r));
  // No computador, a conexão fecha um instante depois (o "bye"): espera a linha assentar.
  const pcRow = () => document.querySelector('#sync-set [data-dev-st]').textContent;
  await until(pc, () => !V.sync.list()[0].session && /sincronizado/.test(document.querySelector('#sync-set [data-dev-st]').textContent), null, 10000).catch(() => {});
  const st = await js(pc, pcRow);
  ok(/sincronizado/.test(st) && !/Pausado|Sincronizando|Enviando/.test(st), 'computador: ' + st);
});

await step('celular: as mesmas músicas, capas, letras, curtidas, playlist, contagens e Retrospectiva', async () => {
  const a = await snap(pc);
  const b = await snap(cel);
  for (const k of Object.keys(a)) ok(a[k] === b[k], `${k} diferente:\n computador: ${a[k].slice(0, 300)}\n celular:    ${b[k].slice(0, 300)}`);
  const plays = await js(cel, (id) => V.lib.tracks.get(id).plays, ids.antiga);
  ok(plays === 5, 'as 5 vezes de antes do diário não vieram: ' + plays);
  ok(!(await js(cel, () => [...V.lib.tracks.values()].some((t) => t.src === 'demo'))), 'as músicas de exemplo continuaram');
  ok(!(await js(cel, () => window.__xss)), 'o título com HTML virou código');
  await shot(cel, 'celular-pronto');
});

await step('celular: toca uma música recebida', async () => {
  await js(cel, (id) => V.player.playContext([id], 0, { type: 'songs', id: 'songs', name: 'Músicas' }), ids.noite);
  await until(cel, () => V.player.isPlaying() && V.player.audio.currentTime > 0.3, null, 15000);
  await js(cel, () => V.player.isPlaying() && V.player.toggle());
});

await step('curtida no celular chega ao computador pelo relay, sem conexão direta', async () => {
  ok(!(await js(cel, () => !!V.sync.list()[0].session)), 'havia uma conexão direta aberta');
  await js(cel, (id) => V.lib.toggleLike(id), ids.coado);
  await until(pc, (id) => !!V.lib.tracks.get(id).liked, ids.coado, 40000);
  ok(!(await js(pc, () => !!V.sync.list()[0].session)), 'veio por conexão direta, não pelo relay');
});

await step('escuta no celular soma no computador: contagem, tocadas recentemente e Retrospectiva', async () => {
  const before = await js(pc, (id) => V.lib.tracks.get(id).plays || 0, ids.vento);
  await js(pc, () => V.retro.load());
  await listen(cel, ids.vento);
  const at = await js(cel, () => V.lib.history[0].at);
  await until(pc, ([id, n, at]) => (V.lib.tracks.get(id).plays || 0) === n + 1 && (V.retro.log || []).some((e) => e.at === at && e.id === id) && V.lib.history.some((h) => h.at === at && h.id === id), [ids.vento, before, at], 40000);
});

await step('playlist editada no computador muda no celular', async () => {
  await js(pc, ([pid, id]) => V.lib.addToPlaylist(pid, [id]), [plId, ids.take]);
  await until(cel, ([pid, id]) => V.lib.playlists.get(pid) && V.lib.playlists.get(pid).ids.includes(id), [plId, ids.take], 40000);
});

await step('com o celular fechado, o computador muda; ao abrir, o celular recebe o recado guardado no relay', async () => {
  await cel.close();
  const t0 = Math.floor(Date.now() / 1000);
  const n0 = relay.events.filter((e) => e.kind === 30078).length;
  await js(pc, ([id, pid]) => {
    V.lib.toggleLike(id);
    V.lib.deletePlaylist(pid);
  }, [ids.ensaio, plId]);
  await waitNode(() => relay.events.filter((e) => e.kind === 30078).length > n0 && relay.events.some((e) => e.kind === 30078 && e.created_at >= t0), 40000, 'o computador não publicou o recado');
  cel = await openPage(celCtx, 'celular');
  await until(cel, ([id, pid]) => !!V.lib.tracks.get(id).liked && !V.lib.playlists.has(pid), [ids.ensaio, plId], 30000);
});

await step('relay fora do ar por uns segundos: os dois reconectam e a mudança chega', async () => {
  outage = true;
  relay.down = true;
  for (const c of relay.conns) c.socket.destroy();
  await until(cel, () => V.sync.list()[0] && V.sync.list()[0].relays === 0, null, 10000);
  await js(cel, (id) => V.lib.toggleLike(id), ids.segunda);
  await sleep(3000);
  relay.down = false;
  await sleep(300); // tentativa que estava no meio do caminho termina (recusada)
  // O celular "acende a tela": reconecta na hora, sem a espera crescente entre tentativas. O
  // computador fica com a espera normal.
  const t0 = Date.now();
  await js(cel, () => document.dispatchEvent(new Event('visibilitychange')));
  await until(cel, () => V.sync.list()[0].relays > 0, null, 5000);
  ok(Date.now() - t0 < 2000, `o celular levou ${Date.now() - t0} ms para reconectar`);
  await until(pc, (id) => !!V.lib.tracks.get(id).liked, ids.segunda, 60000);
  outage = false;
});

await step('oferta e resposta perdidas no relay: a conexão direta abre assim mesmo', async () => {
  // Os avisos pelo relay não ficam guardados: o relay perde a primeira oferta e a primeira resposta.
  // A oferta vai de novo a cada 4 s, e a mesma oferta faz o outro repetir a resposta.
  await until(cel, () => !V.sync.list()[0].session, null, 30000);
  await until(pc, () => !V.sync.list()[0].session, null, 30000);
  const other = opener === 'computador' ? 'celular' : 'computador';
  relay.lose = { [opener]: 1, [other]: 1 };
  relay.lost = [];
  const big = () => relay.events.filter((e) => e.kind === 21088 && e.content.length > BIG).length;
  const n0 = big();
  const t0 = Date.now();
  await js(cel, () => V.sync.syncNow(V.sync.pairs[0].id));
  await until(cel, (t0) => V.sync.list()[0].synced > t0 && !V.sync.list()[0].session, t0, 30000);
  const secs = (Date.now() - t0) / 1000;
  ok(relay.lost.length === 2 && relay.lost.includes(opener) && relay.lost.includes(other), 'o relay não perdeu a oferta e a resposta: ' + relay.lost.join(', '));
  ok(big() - n0 >= 4, `só ${big() - n0} avisos com SDP (oferta e resposta perdidas, e as duas de novo)`);
  ok(secs < 20, `a conexão levou ${secs.toFixed(1)} s`);
  await until(pc, (t0) => V.sync.list()[0].synced > t0, t0, 5000);
  for (const [p, who] of [[pc, 'computador'], [cel, 'celular']]) {
    const f = await js(p, () => V.sync.list()[0].fail);
    ok(!f, `${who}: falha ${JSON.stringify(f)}`);
  }
  relay.lose = {};
});

await step('música apagada no computador sai do celular', async () => {
  await js(pc, (id) => V.lib.removeTracks([id]), ids.take);
  await until(cel, (id) => !V.lib.tracks.has(id), ids.take, 40000);
});

await step('cópia apagada no celular continua no computador e não volta; “Receber de novo” traz, mesmo no meio de um envio', async () => {
  await js(cel, (id) => V.lib.removeTracks([id]), ids.abertura);
  await js(cel, () => V.ui.go('ajustes'));
  await until(cel, () => /1 música apagada aqui/.test(document.querySelector('#sync-set').textContent), null, 5000);
  const t1 = Date.now();
  await js(cel, () => V.sync.syncNow(V.sync.pairs[0].id)); // uma comparação completa não traz de volta
  await until(cel, (t1) => V.sync.list()[0].synced > t1 && !V.sync.list()[0].session, t1, 30000);
  ok(!(await js(cel, (id) => V.lib.tracks.has(id), ids.abertura)), 'a cópia apagada voltou');
  ok(await js(pc, (id) => V.lib.tracks.has(id), ids.abertura), 'sumiu do computador');
  // Uma música nova no computador vem devagar e, no meio do envio, "Receber de novo". O plano daquela
  // conexão já estava feito: a cópia apagada tem de vir na seguinte.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trilha-nova-'));
  const nova = path.join(dir, 'Faixa Nova.mp3');
  fs.copyFileSync(path.join(FIX, 'biblioteca', 'Maré Alta', 'Faróis (2021)', '02 Canção do Mar.mp3'), nova);
  try {
    await js(pc, () => {
      const get = V.lib.getFile;
      window.__getFile = get;
      V.lib.getFile = async (t, ask) => (await new Promise((r) => setTimeout(r, 2500)), get(t, ask));
    });
    const known = await js(pc, () => [...V.lib.tracks.keys()]);
    await pc.setInputFiles('#in-files', nova);
    await until(pc, (n) => !V.lib.importing && V.lib.tracks.size === n + 1, known.length, 30000);
    const novaId = await js(pc, (known) => [...V.lib.tracks.keys()].find((id) => !known.includes(id)), known);
    await js(cel, () => V.sync.syncNow(V.sync.pairs[0].id));
    await until(cel, () => V.sync.list()[0].session && V.sync.list()[0].session.recv.total === 1, null, 20000);
    await cel.click('#sync-set [data-act="sync-forget"]');
    await until(cel, (id) => V.lib.tracks.has(id), ids.abertura, 40000);
    ok(await js(cel, (id) => V.lib.tracks.has(id), novaId), 'a música nova não veio');
  } finally {
    await js(pc, () => window.__getFile && (V.lib.getFile = window.__getFile)).catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

await step('apagar o histórico no computador apaga no celular também', async () => {
  await js(cel, () => V.retro.load());
  await js(pc, () => V.lib.clearListening());
  await until(cel, () => (V.retro.log || []).length === 0 && V.lib.history.length === 0 && [...V.lib.tracks.values()].every((t) => !t.plays), null, 40000);
});

await step('“Desconectar” no celular desconecta os dois; as músicas ficam', async () => {
  const n = await copies(cel);
  await cel.click('#sync-set [data-act="sync-unpair"]');
  await cel.click('.dlg .btn.danger');
  await toastHas(cel, 'Computador Linux desconectado');
  await until(pc, () => V.sync.pairs.length === 0 && document.querySelector('#sync-set [data-act="sync-invite"].primary'), null, 20000);
  ok((await copies(cel)) === n, 'as músicas recebidas sumiram');
  await shot(cel, 'celular-desconectado');
});

await step('o relay só viu texto cifrado, com assinaturas e ids certos, e o AUTH respondido', async () => {
  const words = ['Canção do Mar', 'Viagem', 'Expresso', 'Celular Android', 'Computador Linux', 'Maré Alta', 'parear'];
  const leaked = relay.events.filter((e) => words.some((w) => e.content.includes(w) || JSON.stringify(e.tags).includes(w)));
  ok(!leaked.length, 'texto aberto no relay: ' + JSON.stringify(leaked[0] || null).slice(0, 200));
  ok(relay.badId === 0 && relay.badSig === 0, `ids errados: ${relay.badId}, assinaturas erradas: ${relay.badSig}`);
  ok(relay.events.some((e) => e.kind === 30078) && relay.events.some((e) => e.kind === 21088), 'faltou um dos tipos de evento');
  ok(relay.stored.every((e) => e.kind === 30078), 'o relay guardou um aviso efêmero');
  ok(relay.auths > 0, 'ninguém respondeu ao AUTH');
});

await step('sem erros no console dos aparelhos', async () => {
  ok(!errors.length, errors.slice(0, 5).join('\n'));
});

console.log(`\n${failed.length ? '✗' : '✓'} ${passed}/${passed + failed.length} etapas · relay: ${relay.events.length} eventos (${relay.events.filter((e) => e.kind === 30078).length} recados), ${relay.auths} AUTH · quem abriu a conexão direta: ${opener || '?'}${ORDEM ? ' (ORDEM)' : ' (sorteado)'}`);
await browser.close();
server.close();
process.exit(failed.length ? 1 : 0);
