// Testes do gerador de QR code (js/qr.js), sem navegador.
// Uso: node tests/qr.test.mjs
//
// As matrizes de referência foram feitas por outro gerador, o segno 1.6.6 (Python), com
// make_qr(texto, error, mode='byte', mask, encoding='utf-8', boost_error=False). Um detalhe do
// segno foi corrigido antes, para seguir a norma: ele põe 8 bits zero a mais quando os dados já
// terminam num byte (a norma só completa até o fim do byte). Fora isso, em 448 combinações
// (versões 1 a 40, níveis L, M, Q e H, as 8 máscaras, texto com acentos) as duas matrizes saíram
// iguais módulo a módulo, e os QR codes com a máscara automática foram lidos pelo leitor zxing-cpp.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(root, 'js/qr.js'), 'utf8'), { filename: 'js/qr.js' });
const Q = globalThis.V.qr;

let fails = 0;
let checks = 0;
const eq = (got, want, label) => {
  checks++;
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g !== w) {
    fails++;
    console.log(`✗ ${label}\n    obtido:   ${g.slice(0, 400)}\n    esperado: ${w.slice(0, 400)}`);
  }
};
const hexRows = (q) => {
  const out = [];
  for (let r = 0; r < q.size; r++) {
    let bits = '';
    for (let c = 0; c < q.size; c++) bits += q.get(r, c) ? '1' : '0';
    bits += '0'.repeat((4 - (bits.length % 4)) % 4);
    let hex = '';
    for (let i = 0; i < bits.length; i += 4) hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
    out.push(hex);
  }
  return out;
};

/* ---------- matrizes de referência (segno) ---------- */
const REF = [
  {
    text: "HELLO WORLD",
    ecl: 'L', mask: 0, version: 1,
    rows: [
      'fe5bf8', '827208', 'badae8', 'ba52e8',
      'ba2ae8', '820a08', 'feabf8', '00d800',
      'eff620', '982310', '7eadf8', 'e16090',
      'dbafa0', '009430', 'feb1b8', '829908',
      'ba92a0', 'ba53b0', 'ba8aa8', '829090',
      'fe9b38',
    ],
  },
  {
    text: "Ação, coração e pão — Trilha ♪",
    ecl: 'Q', mask: 4, version: 4,
    rows: [
      'fe4e31bf8', '82402d208', 'baca622e8', 'ba52472e8',
      'baa9132e8', '82feefa08', 'feaaaabf8', '006539000',
      '4a8c62da0', '4517e4430', 'a39f269b8', '5c1181260',
      '0e4594b98', '31c2f9d38', 'f3fd0b9f8', '2511410f0',
      '7ea8dcab8', '59a1ad470', '034e2b220', 'a4802e438',
      '179218b20', 'e083d1538', '0736531d0', '281d9d7f8',
      'ebc36ffe8', '0088458b0', 'fe33e0ab0', '8243228f8',
      'ba9072f98', 'ba28fd2f0', 'ba4108ac0', '82d125e40',
      'fe695de08',
    ],
  },
  {
    text: "https://halgazark.github.io/spotify-pessoal-minimalista/#parear=Zm9vYmFyYmF6cXV4MTIzNA",
    ecl: 'M', mask: 2, version: 6,
    rows: [
      'fe750a2dbf8', '8267aa1ca08', 'baf810b62e8', 'bab8a7802e8',
      'bac59d6f2e8', '8292ea5aa08', 'feaaaaaabf8', '008da602000',
      'be00e3fd3e0', '757c794ffa0', '1b228cf8a80', '7d69af31ec0',
      '0ae54375968', 'ad04e8985f8', '265f3466d60', '6d8cbe8a350',
      'a3b5922e560', '98d0dd61b98', 'be47c4fa8d0', 'a17b7f58c88',
      'a63584aa8a8', '6c32fb09fd8', 'e77d4c1a400', 'b0952e21858',
      'd693dbf4100', '65eefbab3d0', '733e221ad00', 'c12e05ab8d0',
      'a7b6dbfd460', 'dd518056d88', 'bf15cf996e0', 'ad582731ec8',
      '83ddeff1ff0', '00ab900c8f8', 'fe4c2215ae0', '829d1827880',
      'babaa788fb8', 'baf15daed20', 'bacd4ed87c0', '8278441aed0',
      'feacf3f51e0',
    ],
  },
  {
    text: "Trilha: músicas, curtidas e playlists iguais no computador e no celular. Trilha: músicas, curtidas e playlists iguais no computador e no celular. abcd",
    ecl: 'M', mask: 6, version: 8,
    rows: [
      'febdd2bba8bf8', '82a58699aba08', 'baada807e1ae8', 'ba208afbc92e8',
      'baba4ff3dc2e8', '8243662c86208', 'feaaaaaaaabf8', '0005ee2b50000',
      '9fba1feb3b4b8', '94665c2e6be80', 'c2b6ed94b8c88', '6df7a703a0ef8',
      'fe03748ee83d8', 'e43f6fa75b350', 'd7e7cc794f5b8', 'c8f2ca2464068',
      '6fd366a4cdbe8', 'd8ef60db7db20', 'da5aa2cccd1c8', '900f9c2965b50',
      '8ac0659e6fa58', '04a0bafeb7680', '3fc10fe5fcf88', 'd8a3a623e08f0',
      '0a9206baeead8', '98e8ee3a5b8e0', '3facebe0d7fe8', '189aed0321070',
      'f30f4433af078', '3849909364c28', '537a30b89d228', '85ac9a8d711c8',
      '761c6f0c180c0', 'ac5b9bf2ff880', 'f3d28af4ad788', 'b42957a3a1468',
      '7b15740ee9f50', 'd48399e75a4d0', '466538994fa18', '71d83302231e8',
      'e22817e78dfa8', '00e9162264880', 'fed58ea4c5ae8', '82caf23a468c8',
      'baa63fec3bfd8', 'bad8d85b7e418', 'ba425cb4b1390', '825ca5c6a1078',
      'fea7a3cfce608',
    ],
  },
  {
    text: "0123456789abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyz0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKL",
    ecl: 'L', mask: 3, version: 11,
    rows: [
      'fee5456484205bf8', '824f01adaca39a08', 'ba88a7cce92afae8', 'ba91f9183e23aae8',
      'ba9d7f5fc38472e8', '8219f1e8d33ca208', 'feaaaaaaaaaaabf8', '004fe218ced0a000',
      'f2b0638f83a634e8', '55ca239e5df4c2f0', '6bf47a01e12f03d0', '3577d2fcfd1bbce0',
      'dbd4ed4479319968', 'dd703e095ed5f128', '6202c25013e07270', 'a0c250f6229e5c98',
      '4e9c506de10e6bb0', '4c957625f4cf1da8', 'ae77f58b37967df8', 'ed87bb7138f4a650',
      'f6f24fdbb5c23048', '091612f489f09750', 'bf3c5189e5e7d3d0', '6519433dfe0b8ca0',
      '3b91a55028568c20', '8c3116289709f588', '2387386a57f4f660', '94e1186690ad7788',
      '4fb9c4efe61a6fa8', 'f8d0e168f19f1898', '8aae835afe56aaf8', 'f8a85ab89bd7e8d0',
      '7fef8c1fb5d36f80', '68b1456c08e8c540', '97d169a96d7bd060', '1c8a85ec0e2f9278',
      '6f65f90f9c109ab8', '88eb7f5ccf0ca588', 'eefd7b2dc73d2400', 'b50d919773fd45d0',
      '7f30b8a0175e6660', 'd4959553b8cb0c28', 'e3ffb57caa5a3e68', 'ec1e4c3fabc0dbc0',
      '837f1e8c36a56a80', '756957b80d30c270', '4652f1e8a53b04e0', '0178d7962d0c9678',
      '7a9f7ddf1c01f9f0', '9855ed5aca9ce5d8', '3fea2f4ccba13c30', 'e9d2e4f161994900',
      'f25294bfa73b6fe0', '00c9a438e8ced8b8', 'fe3fb4eaca93faa8', '82489a18a884e898',
      'ba4413afe7c37fd0', 'baa27b8e84eccac8', 'baa341dcb03781f0', '82e8c9059d1fa560',
      'fee2a8411f55fdf8',
    ],
  },
];
for (const c of REF) {
  const q = Q.matrix(c.text, { ecl: c.ecl, mask: c.mask });
  eq([q.version, q.mask, q.ecl], [c.version, c.mask, c.ecl], `versão e máscara: ${c.text.slice(0, 30)}`);
  eq(hexRows(q), c.rows, `matriz igual à de referência (versão ${c.version}, nível ${c.ecl}, máscara ${c.mask})`);
}

/* ---------- tabelas ---------- */
// Capacidade de dados (códigos de 8 bits) por versão e nível, conferida contra o segno.
const CAPS = {
  L: [19, 34, 55, 80, 108, 136, 156, 194, 232, 274, 324, 370, 428, 461, 523, 589, 647, 721, 795, 861, 932, 1006, 1094, 1174, 1276, 1370, 1468, 1531, 1631, 1735, 1843, 1955, 2071, 2191, 2306, 2434, 2566, 2702, 2812, 2956],
  M: [16, 28, 44, 64, 86, 108, 124, 154, 182, 216, 254, 290, 334, 365, 415, 453, 507, 563, 627, 669, 714, 782, 860, 914, 1000, 1062, 1128, 1193, 1267, 1373, 1455, 1541, 1631, 1725, 1812, 1914, 1992, 2102, 2216, 2334],
  Q: [13, 22, 34, 48, 62, 76, 88, 110, 132, 154, 180, 206, 244, 261, 295, 325, 367, 397, 445, 485, 512, 568, 614, 664, 718, 754, 808, 871, 911, 985, 1033, 1115, 1171, 1231, 1286, 1354, 1426, 1502, 1582, 1666],
  H: [9, 16, 26, 36, 46, 60, 66, 86, 100, 122, 140, 158, 180, 197, 223, 253, 283, 313, 341, 385, 406, 442, 464, 514, 538, 596, 628, 661, 701, 745, 793, 845, 901, 961, 986, 1054, 1096, 1142, 1222, 1276],
};
for (const ecl of ['L', 'M', 'Q', 'H']) eq(Array.from({ length: 40 }, (_, i) => Q.dataCodewords(i + 1, ecl)), CAPS[ecl], `capacidade de dados, nível ${ecl}`);
// Centros dos padrões de alinhamento (Anexo E da norma).
const ALIGN = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70], [6, 26, 50, 74], [6, 30, 54, 78], [6, 30, 56, 82], [6, 30, 58, 86], [6, 34, 62, 90], [6, 28, 50, 72, 94], [6, 26, 50, 74, 98], [6, 30, 54, 78, 102], [6, 28, 54, 80, 106], [6, 32, 58, 84, 110], [6, 30, 58, 86, 114], [6, 34, 62, 90, 118], [6, 26, 50, 74, 98, 122], [6, 30, 54, 78, 102, 126], [6, 26, 52, 78, 104, 130], [6, 30, 56, 82, 108, 134], [6, 34, 60, 86, 112, 138], [6, 30, 58, 86, 114, 142], [6, 34, 62, 90, 118, 146], [6, 30, 54, 78, 102, 126, 150], [6, 24, 50, 76, 102, 128, 154], [6, 28, 54, 80, 106, 132, 158], [6, 32, 58, 84, 110, 136, 162], [6, 26, 54, 82, 110, 138, 166], [6, 30, 58, 86, 114, 142, 170]];
eq(Array.from({ length: 40 }, (_, i) => Q.alignPos(i + 1)), ALIGN, 'padrões de alinhamento, versões 1 a 40');
// A fórmula dos módulos livres bate com a contagem na própria matriz.
const free = [];
for (let v = 1; v <= 40; v++) {
  let n = 0;
  for (const x of Q.base(v).fn) if (!x) n++;
  free.push(n - Q.rawModules(v));
}
eq(free, new Array(40).fill(0), 'módulos livres: fórmula = contagem');
// Exemplo da norma (Anexo I): dados de "01234567" na versão 1-M e os 10 códigos de correção.
eq(Q.ecc([0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11], 10), [0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55], 'Reed-Solomon: exemplo da norma');

/* ---------- escolha da versão ---------- */
// Modo byte: 4 bits de modo + 8 bits de tamanho (16 da versão 10 em diante) + 8 por byte.
eq(Q.matrix('x'.repeat(14), { ecl: 'M' }).version, 1, '14 bytes cabem na versão 1-M');
eq(Q.matrix('x'.repeat(15), { ecl: 'M' }).version, 2, '15 bytes vão para a versão 2-M');
eq(Q.matrix('x'.repeat(213), { ecl: 'M' }).version, 10, 'versão 10: tamanho com 16 bits');
eq(Q.matrix('ç'.repeat(7), { ecl: 'M' }).version, 1, 'acento conta 2 bytes (UTF-8): 14 bytes na versão 1');
eq(Q.matrix('ç'.repeat(8), { ecl: 'M' }).version, 2, '16 bytes em UTF-8 vão para a versão 2');
eq(Q.matrix('oi', { version: 5 }).version, 5, 'versão mínima pedida');
let threw = false;
try {
  Q.matrix('x'.repeat(2954), { ecl: 'L' });
} catch {
  threw = true;
}
eq(threw, true, 'texto maior que a versão 40 dá erro');
eq(Q.matrix('x'.repeat(2953), { ecl: 'L' }).version, 40, '2953 bytes cabem na versão 40-L');

/* ---------- máscara automática ---------- */
const url = 'https://halgazark.github.io/spotify-pessoal-minimalista/#parear=Zm9vYmFyYmF6cXV4MTIzNA';
const auto = Q.matrix(url);
eq([auto.version, auto.ecl], [6, 'M'], 'link de pareamento: versão 6, nível M');
eq(hexRows(Q.matrix(url, { mask: auto.mask })), hexRows(auto), 'a máscara escolhida é aplicada como as fixas');
eq(auto.mask >= 0 && auto.mask < 8, true, 'máscara automática entre 0 e 7');

/* ---------- SVG ---------- */
const svg = Q.svg('Trilha', { label: 'Código "de" <pareamento>' });
const n = Q.matrix('Trilha').size + 8;
eq(svg.includes(`viewBox="0 0 ${n} ${n}"`), true, 'SVG com a margem de 4 módulos');
eq(svg.includes('aria-label="Código &#34;de&#34; &#60;pareamento&#62;"'), true, 'rótulo do SVG escapado');
eq(/<path d="(M\d+ \d+h\d+v1h-\d+z)+" fill="#000"\/>/.test(svg), true, 'módulos escuros num caminho só');
// O caminho desenha exatamente os módulos escuros.
const q = Q.matrix('Trilha');
const drawn = new Set();
for (const m of svg.matchAll(/M(\d+) (\d+)h(\d+)/g)) for (let i = 0; i < +m[3]; i++) drawn.add(`${+m[2] - 4},${+m[1] - 4 + i}`);
let dark = 0;
let missing = 0;
for (let r = 0; r < q.size; r++) for (let c = 0; c < q.size; c++) if (q.get(r, c)) (dark++, drawn.has(`${r},${c}`) || missing++);
eq([drawn.size, missing], [dark, 0], 'SVG: um retângulo por sequência de módulos escuros');

console.log(fails ? `\n${fails} de ${checks} verificações falharam` : `qr: ${checks} verificações ok`);
process.exit(fails ? 1 : 0);
