// Peças comuns: o navegador e uma coleção com as capas inventadas da prévia. Nada sai para a internet.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright');
export async function serve(root) { const { startServer } = await import(pathToFileURL(path.resolve(root, 'tests/servidor.mjs'))); return startServer({ root: path.resolve(root) }); }
const CDS = [
  ['Pequenas Órbitas', 'Caio Beraldo', 2005, ['Luz Acesa', 'Avenida Vazia', 'Primeira Chuva', 'Varal', 'Estação Central', 'Bem Devagar', 'Corredor'], [267, 264, 261, 258, 255, 201, 188]],
  ['A Cidade Vista de Cima', 'Vento Norte', 2012, ['Longe Daqui', 'O Mesmo Sofá', 'Mil Quilômetros', 'Avenida Vazia', 'Relógio de Parede', 'Sem Sinal', 'Corredor', 'Nem Tão Cedo', 'Varal', 'Primeira Chuva'], [160, 170, 180, 190, 200, 210, 220, 230, 240, 250]],
  ['Doze Janelas', 'Lume & Sal', 2005, Array.from({ length: 14 }, (_, i) => 'Janela ' + (i + 1)), Array.from({ length: 14 }, (_, i) => 150 + i * 7)],
  ['Domingo sem Fim', 'Trio Quintal', 1998, Array.from({ length: 24 }, (_, i) => 'Hora ' + (i + 1)), Array.from({ length: 24 }, (_, i) => 120 + i * 5)],
  ['Quase Verão', 'Ruído Manso', 2019, ['Mil Quilômetros', 'Avenida Vazia', 'Bem Devagar', 'Estação Central', 'Primeira Chuva', 'Luz Acesa'], [189, 228, 267, 186, 225, 264]],
];
export async function seed(p) {
  const capas = CDS.map((_, i) => fs.readFileSync(path.join(HERE, 'previa', `capa${i}.webp`)).toString('base64'));
  await p.evaluate(async ([CDS, capas]) => {
    const L = V.lib; await L.removeDemo();
    const wav = (secs) => { const rate = 8000, len = rate * secs, b = new DataView(new ArrayBuffer(44 + len * 2)); const w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); b.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, rate, true); b.setUint32(28, rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); w(36, 'data'); b.setUint32(40, len * 2, true); return new Blob([b.buffer], { type: 'audio/wav' }); };
    const now = Date.now(), tracks = [], media = [];
    for (const [i, [al, by, year, names, secs]] of CDS.entries()) {
      const bytes = Uint8Array.from(atob(capas[i]), (c) => c.charCodeAt(0));
      const cover = await L.coverFromBytes(bytes, 'image/webp');
      names.forEach((title, k) => {
        const id = `c${i}x${k + 1}`;
        const t = { id, src: 'blob', path: `Música/${by}/${al}/${k + 1}.wav`, name: `${k + 1}.wav`, title, artists: [by], albumArtist: by, album: al, year, track: k + 1, trackTotal: names.length, disc: 1, discTotal: 1, genre: 'Rock', codec: 'WAV', duration: secs[k], size: 44 + 16000 * secs[k], mtime: now, added: now - i * 1e5, plays: 0, lastPlayed: 0, liked: 0, likedAt: 0, lyr: 0, cover };
        L.tracks.set(id, t); tracks.push(t); media.push({ id, blob: wav(secs[k]) });
      });
    }
    await V.store.putMany('tracks', tracks); await V.store.putMany('media', media); L.changed();
    await new Promise((r) => setTimeout(r, 300));
  }, [CDS, capas]);
}
export async function open(root, opts, { init, tema = 'dark', reduz } = {}) {
  const { server, port } = await serve(root);
  const browser = await pw.chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ serviceWorkers: 'block', colorScheme: tema, ...(reduz ? { reducedMotion: 'reduce' } : {}), ...opts });
  await ctx.route(/^https:\/\//, (r) => r.abort());
  await ctx.addInitScript(() => { window.__trilhaSync = { relays: [], ice: [] }; });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage();
  p.setDefaultTimeout(30000);
  p.on('pageerror', (e) => console.log('ERRO', e.message));
  p.on('console', (m) => m.type() === 'error' && !/ERR_FAILED|net::/.test(m.text()) && console.log('CONSOLE', m.text().slice(0, 200)));
  await p.goto(`http://127.0.0.1:${port}/index.html`);
  await p.waitForSelector('html.ready');
  await seed(p);
  return { p, ctx, browser, end: async () => { await browser.close(); server.close(); } };
}
export const PHONE = (w = 390, h = 844) => ({ ...pw.devices['Galaxy S24'], viewport: { width: w, height: h }, deviceScaleFactor: 2 });
export const PC = (w = 1440, h = 860) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
