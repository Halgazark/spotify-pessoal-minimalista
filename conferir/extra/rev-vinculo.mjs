// O navegador dos testes fecha sozinho ao ler do banco o vínculo de um arquivo? Página em branco, sem nada da Trilha.
import http from 'node:http';
import { createRequire } from 'node:module';
const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT);
const s = http.createServer((q, r) => r.setHeader('content-type', 'text/html').end('<title>x</title>')).listen(0);
await new Promise((r) => s.once('listening', r));
const url = `http://127.0.0.1:${s.address().port}/`;
for (const channel of ['chrome', 'msedge']) for (const what of ['arquivo', 'pasta']) {
  const b = await pw.chromium.launch({ channel }).catch((e) => (console.log('RESULTADO vinculo ' + channel + ': não abriu, ' + e.message.split('\n')[0]), null)); if (!b) continue; console.log(channel, b.version());
  let gone = false; b.on('disconnected', () => (gone = true));
  const p = await (await b.newContext()).newPage(); await p.goto(url);
  const r = await Promise.race([p.evaluate(async (what) => {
    const top = await navigator.storage.getDirectory(); const dir = await top.getDirectoryHandle('d', { create: true });
    const f = await dir.getFileHandle('a.wav', { create: true }); const w = await f.createWritable(); await w.write(new Uint8Array(9000)); await w.close();
    const db = await new Promise((ok, no) => { const q = indexedDB.open('x', 1); q.onupgradeneeded = () => q.result.createObjectStore('s', { keyPath: 'id' }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
    const run = (m, fn) => new Promise((ok, no) => { const t = db.transaction('s', m); const q = fn(t.objectStore('s')); t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); });
    await run('readwrite', (o) => o.put({ id: 1, handle: what === 'pasta' ? dir : f }));
    const back = (await run('readonly', (o) => o.get(1))).handle;
    return what === 'pasta' ? 'leu a pasta ' + back.name : 'leu ' + (await back.getFile()).size;
  }, what).catch((e) => 'ERRO ' + e.message.split('\n')[0]), new Promise((ok) => setTimeout(ok, 15000, 'sem resposta em 15 s'))]);
  console.log(`RESULTADO vinculo ${channel || 'sem janela'} ${what}: ${r}${gone ? ' (o navegador fechou)' : ''}`);
  await b.close().catch(() => {});
}
s.close(); process.exit(0);
