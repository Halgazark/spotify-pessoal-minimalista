// Site e relay Nostr mínimo dos testes de ponta a ponta (tests/aparelhos.mjs e tests/rede.mjs): um
// servidor só, numa porta, que entrega os arquivos do app e é o relay (NIP-01, NIP-42) sobre um
// WebSocket escrito aqui (RFC 6455, só o necessário).
//
// startServer({ root, phone, host, port, verify, board }) → { server, relay, port, BIG, board }
//   root    pasta do app; host/port onde ouvir (padrão 127.0.0.1, porta livre);
//   phone   pasta do app para o celular (o agente diz Android), quando ele usa outra versão;
//   verify  (pub, id, sig) → bool, para conferir as assinaturas BIP-340 (sem ela, aceita todas);
//   board   true: um quadro de recados em /ctl?k=… (GET lê, POST grava), para processos se coordenarem.
// relay: conexões, eventos recebidos e guardados, contadores (badId, badSig, auths) e os controles
// down (fora do ar) e lose ({ computador: n, celular: n } perde os próximos n avisos com SDP daquele
// aparelho; os perdidos vão para lost). Cada conexão é marcada pelo agente: Android = celular.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export async function startServer({ root, phone = '', host = '127.0.0.1', port = 0, verify = null, board: useBoard = false } = {}) {
  const board = useBoard ? new Map() : null;
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
  const server = http.createServer((req, res) => {
    if (board && req.url.startsWith('/ctl')) {
      const k = new URL(req.url, 'http://x').searchParams.get('k');
      if (req.method === 'POST') {
        let d = '';
        req.on('data', (c) => (d += c));
        req.on('end', () => (board.set(k, d), res.end('ok')));
        return;
      }
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(board.has(k) ? board.get(k) : '');
    }
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (rel === '/__iframe.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      return res.end('<!DOCTYPE html><title>moldura</title><iframe src="/index.html#ajustes" style="width:1100px;height:760px;border:0"></iframe>');
    }
    const base = phone && /Android/.test(req.headers['user-agent'] || '') ? phone : root;
    const file = path.join(base, rel.endsWith('/') ? rel + 'index.html' : rel);
    if (!file.startsWith(base) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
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
  // Tamanho do conteúdo cifrado acima do qual um aviso tem SDP. Oferta e resposta com um candidato de
  // rede só (um contêiner com uma interface) dão uns 680 caracteres, e cada candidato a mais soma; oi
  // (mesmo com um nome de aparelho comprido), pausa e tchau ficam abaixo de 250. Com 700, uma resposta
  // pequena passava por aviso comum, e o teste das ofertas perdidas falhava às vezes.
  const BIG = 450;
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
      if (verify && !verify(ev.pubkey, ev.id, ev.sig)) return relay.badSig++, send(c, ['OK', ev.id, false, 'invalid: sig']);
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
      if (ev && ev.kind === 22242 && ch === c.challenge && eventId(ev) === ev.id && (!verify || verify(ev.pubkey, ev.id, ev.sig))) relay.auths++;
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
  await new Promise((r) => server.listen(port, host, r));
  return { server, relay, port: server.address().port, BIG, board };
}
