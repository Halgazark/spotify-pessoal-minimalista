// Refaz as imagens da página de entrada dos amigos (amigos/img) a partir do próprio app, com as músicas de exemplo:
// o celular em "Tocando agora", o computador no Início e a caixa de um CD aberta no Modo CD, no claro e no escuro, e o cartão que o
// WhatsApp mostra junto do link. Rode de novo quando uma dessas telas mudar de cara, e olhe o resultado antes de guardar.
//
//   node tools/telas.mjs
//
// Precisa do Playwright com Chromium, como os testes: a base é a mesma (tests/navegador.mjs), então nada sai para a internet.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start } from '../tests/navegador.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'amigos', 'img');
fs.mkdirSync(OUT, { recursive: true });
const t = await start();

// Uma página do app: hour muda a saudação do Início, e o aviso das músicas de exemplo sai da foto.
const app = (label, opts, hour) =>
  t.open(label, opts, async (ctx) => {
    await ctx.addInitScript((h) => {
      Date.prototype.getHours = () => h;
      addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: '.note.acc{display:none!important}' })));
    }, hour);
  });
const calm = (g, ms) => g.js(() => document.activeElement?.blur()).then(() => g.p.waitForTimeout(ms));
// A música da letra de exemplo, no primeiro verso.
async function sing(g) {
  await g.album('Janela Aberta', 0);
  await g.playing('Manhã de Domingo');
  await g.js(() => V.player.seek(3.4));
}
// O Modo CD com a caixa aberta: a passagem da estante para o aparelho (unbox, em js/encarte.js), parada com a tampa virada e o
// disco já solto do berço. ms: antes de a tampa voltar (SHUT). A caixa só abre para um CD que não está no aparelho.
async function unbox(g, ms = 440) {
  await g.album('Maré Mansa', 0);
  await g.playing('Ondas Lentas');
  await g.js(() => (V.fluxo.show(true), V.fluxo.visual('encarte')));
  await g.js(() => V.fluxo.encarte.pick('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Janela Aberta').id, false));
  await calm(g, 1800);
  await g.js((at) => {
    document.querySelector('#fx [title="Ouvir este CD"]').click();
    for (const a of document.getAnimations()) if (a.id === 'passagem') (a.pause(), (a.currentTime = at));
  }, ms);
  await g.playing('Manhã de Domingo');
  await g.js(() => V.player.seek(3.4)); // no primeiro verso
  await calm(g, 700);
}
// WebP pelo próprio Chromium: as fotos do Playwright só saem em PNG ou JPEG.
async function webp(g, name, clip) {
  const png = (await g.p.screenshot({ clip })).toString('base64');
  const url = await g.js(async (src) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + src;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    c.getContext('2d').drawImage(img, 0, 0);
    return c.toDataURL('image/webp', 0.84);
  }, png);
  const data = Buffer.from(url.split(',')[1], 'base64');
  fs.writeFileSync(path.join(OUT, name + '.webp'), data);
  console.log(`amigos/img/${name}.webp: ${Math.round(data.length / 1024)} KB`);
}

const PHONE = { ...t.devices['Galaxy S24'], viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2 };
async function scheme(colorScheme, end, hour) {
  const phone = await app('celular', { ...PHONE, colorScheme }, hour);
  await sing(phone);
  await phone.js(() => V.ui.openNp());
  await calm(phone, 1000);
  await webp(phone, 'celular' + end);
  await phone.js(() => V.ui.closeNp());
  await unbox(phone);
  await webp(phone, 'cd-celular' + end);
  await phone.close();

  const pc = await app('computador', { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, colorScheme }, hour);
  await sing(pc);
  await pc.js(() => V.ui.go('inicio'));
  await calm(pc, 800);
  await webp(pc, 'computador' + end);
  await pc.p.setViewportSize({ width: 1280, height: 720 });
  await unbox(pc);
  await webp(pc, 'cd' + end);
  await pc.close();
}
await Promise.all([scheme('light', '', 9), scheme('dark', '-escuro', 21)]);

// O cartão do link (og:image), nas medidas que o WhatsApp e os outros pedem. Fora do app, para o código dele não rodar aqui.
const card = await t.open('cartão', { viewport: { width: 1200, height: 630 }, colorScheme: 'light' });
await card.p.goto(`http://127.0.0.1:${t.port}/fonts/OFL.txt`);
await card.p.setContent(`<!DOCTYPE html><meta charset="utf-8"><style>
  @font-face { font-family: Figtree; font-weight: 400 800; src: url(/fonts/figtree-latin.woff2) }
  body { margin: 0; height: 630px; overflow: hidden; position: relative; background: #fff; color: #141416; font: 800 62px/1.08 Figtree; letter-spacing: -.03em }
  div { position: absolute; left: 88px; top: 50%; translate: 0 -50%; width: 600px; text-wrap: balance }
  p { display: flex; align-items: center; gap: 20px; margin: 0 0 44px; font-size: 48px }
  p img { width: 76px }
  .cel { position: absolute; left: 760px; top: 64px; width: 328px; border: 12px solid #141416; border-radius: 56px; box-shadow: 0 30px 80px rgb(0 0 0 / 26%) }
</style><div><p><img src="/icons/icon.svg">Trilha</p>Ouça os seus MP3 e FLAC no celular e no computador</div><img class="cel" src="/amigos/img/celular.webp">`);
await card.js(() => Promise.all([document.fonts.load('800 62px Figtree'), ...[...document.images].map((i) => i.decode())]));
await card.p.screenshot({ path: path.join(OUT, 'cartao.jpg'), quality: 88 });
console.log(`amigos/img/cartao.jpg: ${Math.round(fs.statSync(path.join(OUT, 'cartao.jpg')).size / 1024)} KB`);
await card.close();
await t.done();
