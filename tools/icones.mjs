// Gera os ícones do app (icons/icon.svg e icons/*.png) a partir de um desenho só: uma onda branca
// sobre o coral da Trilha. O logo da barra lateral (.logo em css/app.css) usa a mesma onda.
//
// Uso: node tools/icones.mjs
// Precisa do Playwright com Chromium, como os testes (ou a variável PLAYWRIGHT apontando para ele).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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

const CORAL = '#f2555a'; // o coral do tema escuro (--coral em css/app.css)
// Um período de onda, centrado no quadro de 512 (o mesmo caminho do logo no CSS).
const WAVE = 'M120 256C166 176 210 176 256 256S346 336 392 256';

// full: fundo até a borda (os ícones "maskable" e o da Apple são recortados pelo sistema).
// scale: tamanho da onda (no maskable ela fica dentro do círculo seguro, 80% do quadro).
// width: espessura do traço (mais grossa no ícone de 32 px, para continuar legível).
const svg = ({ full = false, scale = 1, width = 44 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="${full ? 0 : 112}" fill="${CORAL}"/>
  <path d="${WAVE}" transform="translate(256 256) scale(${scale}) translate(-256 -256)" fill="none" stroke="#fff" stroke-width="${width}" stroke-linecap="round"/>
</svg>
`;

const OUT = [
  ['icon-192.png', 192, {}],
  ['icon-512.png', 512, {}],
  ['favicon-32.png', 32, { width: 64 }],
  ['maskable-192.png', 192, { full: true, scale: 0.8 }],
  ['maskable-512.png', 512, { full: true, scale: 0.8 }],
  ['apple-touch-icon.png', 180, { full: true, scale: 0.9 }],
];

fs.writeFileSync(path.join(ROOT, 'icons', 'icon.svg'), svg());
console.log('icons/icon.svg');
const browser = await pw.chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const [name, size, o] of OUT) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg(o)}`);
  await page.screenshot({ path: path.join(ROOT, 'icons', name), omitBackground: true });
  console.log('icons/' + name);
}
await browser.close();
