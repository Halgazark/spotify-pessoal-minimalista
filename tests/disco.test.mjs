// Testes de js/disco.js, que acha o CD numa foto, sem navegador: discos desenhados aqui, ponto por ponto, com fundo claro
// e escuro, fora do centro, cortados na borda, com desenhos e na bandeja; e fotos que não são de um disco.
// Uso: node tests/disco.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(root, 'js/disco.js'), 'utf8'), { filename: 'js/disco.js' });
const { find } = globalThis.V.disco;

let fails = 0;
let checks = 0;
const ok = (cond, label, more = '') => {
  checks++;
  if (!cond) fails++, console.log(`✗ ${label}${more ? '\n    ' + more : ''}`);
};

// Um ruído que se repete igual a cada vez: o teste não depende do acaso.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
// Foto de w x h pontos: paint(x, y) devolve a cor. Cada ponto é a média de 9, como numa foto reduzida.
function photo(w, h, paint, noise = 3) {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sum = [0, 0, 0];
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) paint(x + (i + 0.5) / 3, y + (j + 0.5) / 3).forEach((v, k) => (sum[k] += v / 9));
      const n = noise * rnd();
      for (let k = 0; k < 3; k++) out[(y * w + x) * 4 + k] = sum[k] + n;
      out[(y * w + x) * 4 + 3] = 255;
    }
  }
  return out;
}
const plain = (c) => () => c;
// Um CD: fundo, face impressa a partir de hub, plástico transparente (o fundo mais claro ou mais escuro) e o furo.
const disc = ({ cx, cy, r, bg, face, hub = 0.36, clear = 0.8 }) => (x, y) => {
  const d = Math.hypot(x - cx, y - cy);
  if (d > r || d < r * 0.125) return bg(x, y);
  if (d < r * hub) return bg(x, y).map((v) => v * clear + 40 * (1 - clear));
  return face(x, y, d / r, Math.atan2(y - cy, x - cx));
};
const near = (got, want, tol) => got != null && Math.abs(got - want) <= tol;
function check(label, w, h, o, tol = 0.012) {
  const d = find(photo(w, h, disc(o)), w, h);
  ok(d && near(d.x, o.cx / w, tol) && near(d.y, o.cy / h, tol) && near(d.r, o.r / w, tol), label,
    `obtido: ${JSON.stringify(d)}, esperado: x ${(o.cx / w).toFixed(3)}, y ${(o.cy / h).toFixed(3)}, r ${(o.r / w).toFixed(3)}`);
  return d;
}

const white = plain([250, 250, 250]);
const black = plain([12, 12, 14]);
const red = () => [180, 30, 40];
const art = (x, y, d, a) => (Math.sin(a * 5) > 0 ? [230, 200, 40] : [40, 90, 160]).map((v) => v * (0.7 + 0.3 * Math.cos(d * 9))); // gomos de cores
const rings = (x, y, d) => (d > 0.66 && d < 0.72 ? [250, 250, 250] : d > 0.72 ? [30, 60, 120] : [200, 60, 30]); // um anel forte por dentro

/* ---------- onde está o disco ---------- */
let d = check('no meio, fundo branco', 240, 240, { cx: 120, cy: 120, r: 116, bg: white, face: red });
ok(d?.sure, 'a borda nítida na volta inteira dá certeza');
ok(near(d?.hub, 0.36, 0.03), 'onde a impressão começa', JSON.stringify(d));
check('fundo preto, fora do centro', 240, 240, { cx: 109, cy: 128, r: 101, bg: black, face: art });
d = check('encostado nas quatro bordas da foto', 240, 240, { cx: 120, cy: 120, r: 120, bg: white, face: red });
check('foto mais larga do que alta', 240, 196, { cx: 124, cy: 97, r: 92, bg: black, face: rings });
check('foto mais alta do que larga', 190, 240, { cx: 95, cy: 118, r: 90, bg: white, face: art });
check('um anel do desenho não passa pela borda', 240, 240, { cx: 118, cy: 122, r: 112, bg: white, face: rings });
d = check('impressão que chega perto do furo', 240, 240, { cx: 120, cy: 120, r: 114, bg: white, face: red, hub: 0.21 });
ok(near(d?.hub, 0.21, 0.03), 'miolo pequeno', JSON.stringify(d));
check('foto granulada', 240, 240, { cx: 116, cy: 121, r: 108, bg: black, face: rings, noise: 14 });
// Um lado do disco sai da foto: ainda dá para ver a volta dele.
check('um lado cortado', 240, 240, { cx: 104, cy: 120, r: 112, bg: white, face: red }, 0.02);
// Na bandeja, o rebaixo do plástico desenha outro círculo, mais fraco, em volta do disco.
{
  const o = { cx: 120, cy: 120, r: 96, bg: (x, y) => (Math.hypot(x - 120, y - 120) < 103 ? [34, 34, 36] : [52, 52, 55]), face: art };
  check('na bandeja, vale a borda do disco e não a do rebaixo', 240, 240, o);
}
// Clara sobre claro: a borda é fraca, mas contínua.
check('disco cinza-claro sobre branco', 240, 240, { cx: 121, cy: 118, r: 110, bg: white, face: () => [212, 212, 214] });

/* ---------- o que não é um disco ---------- */
const none = (label, w, h, paint, noise) => {
  const d = find(photo(w, h, paint, noise), w, h);
  ok(!d || !d.sure, label, JSON.stringify(d));
  return d;
};
ok(!none('capa com faixas', 240, 240, (x, y) => (Math.floor(y / 34) % 2 ? [240, 90, 30] : [20, 60, 90])), 'faixas não têm borda redonda');
ok(!none('foto lisa', 240, 240, (x, y) => [x / 2 + 40, y / 2 + 40, 120]), 'um degradê não tem borda');
ok(!none('capa com um quadro no meio', 240, 240, (x, y) => (Math.max(Math.abs(x - 120), Math.abs(y - 120)) < 88 ? [230, 220, 200] : [30, 30, 30])), 'um quadrado não é um disco');
none('círculo pequeno no desenho da capa', 240, 240, (x, y) => (Math.hypot(x - 120, y - 120) < 60 ? [240, 60, 60] : [250, 250, 250]));
// A ampliação do miolo: o plástico liso enche a foto, e a mudança forte só vem longe do centro.
{
  const close = (x, y) => {
    const r = Math.hypot(x - 120, y - 120) / 116;
    return r > 1 ? [235, 235, 235] : r > 0.62 ? [225, 225, 230] : r > 0.13 ? [58, 58, 60] : [66, 66, 68];
  };
  ok(find(photo(240, 240, close), 240, 240) == null, 'a ampliação do miolo do disco não serve de rótulo');
}
ok(find(new Uint8ClampedArray(40 * 40 * 4), 40, 40) == null, 'imagem pequena demais');
ok(find(new Uint8ClampedArray(240 * 240 * 4), 240, 240) == null, 'imagem de uma cor só');

console.log(fails ? `✗ ${fails} de ${checks} falharam` : `✓ ${checks} verificações do disco passaram`);
process.exit(fails ? 1 : 0);
