// Matriz prateada refletindo duas fontes de luz. Geração opcional, fora do player.
// Na raiz, com Node e FFmpeg com libwebp: node tools/cd.mjs
import { spawn } from 'node:child_process';
const n = 1280;
const rgb = Buffer.alloc(n * n * 3);
const { PI, exp, atan2, cos, sin, hypot, min, max } = Math;
const gauss = x => exp(-x * x);
let seed = 43;
const grain = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296 - .5);

for (let j = 0; j < n; j++) {
  for (let i = 0; i < n; i++) {
    const x = (2 * i + 1) / n - 1, y = (2 * j + 1) / n - 1;
    const r = hypot(x, y), a = atan2(y, x);
    const noise = grain() * 5;
    const b = a + .12 * x - .08 * y;
    const light = 26 * cos(b * 2 + 2) + 13 * cos(b * 4 + 2.1) - 10 * cos(b * 6)
      + 36 * gauss(sin(b - .85) * 7) + 39 * gauss(cos(b - .52) * 4);
    let l = 186 + light + noise + 2 * sin(300 * r) + 1.5 * cos(940 * r);
    let red = -3, green = 0, blue = 5;
    if (r >= .368 && r < .968) {
      // Difração. Cada fonte desenha dois leques de tons opostos no metal.
      for (let k = 0; k < 2; k++) {
        const angle = k ? .76 : -.37;
        const t = sin(a - angle + (.55 - r) * .13 + y * .04) / (.18 + r * .082);
        const strength = (k ? .34 : .82) * (.4 + .65 * r);
        const ray = (c, w) => strength * gauss((t - c) / w);
        const violet = ray(-.91, .32), cyan = ray(-.37, .36), lime = ray(.07, .38);
        const gold = ray(.42, .29), pink = ray(.9, .46);
        red += 31 * violet - 76 * cyan - 45 * lime + 67 * gold + 94 * pink;
        green += -58 * violet + 44 * cyan + 66 * lime + 32 * gold - 43 * pink;
        blue += 85 * violet + 90 * cyan - 15 * lime - 91 * gold - 25 * pink;
        l += 37 * ray(.9, .095) + 29 * ray(-.44, .07) - 12 * ray(1.35, .14);
      }
    } else if (r >= .968) {
      // Verniz e bisel do policarbonato.
      l = (r < .972 ? 102 : r < .977 ? 238 : r < .984 ? 161 : r < .988 ? 84 :
        r < .993 ? 215 : r < .997 ? 251 : 90) + light * .87 - y * 27;
    } else {
      // Policarbonato transparente do furo até a pista espelhada (2.3): um anel de empilhar, um risco de luz e nada mais. As
      // medidas são as de um CD de 120 mm: furo de 15 (r .125), anel de 34 (r .283) e a pista onde a impressão começa.
      const wedge = gauss(sin(a - .72) * 3.2) + .75 * gauss(sin(a + .92) * 4.5);
      if (r > .374) l = 118 + light * .5;                                       // onde a tinta começa
      else if (r > .322) {                                                       // pista espelhada, estreita e sem cromado
        l = 128 + light * .75 + 6 * cos(5 * a) + noise;
        if (r > .338 && r < .352 && sin(499 * a + sin(103 * a) * 4) > .35 && cos(a * 2.4 + 2.2) > .55) l -= 34;
        l += 46 * gauss((r - .325) * 300) - 40 * gauss((r - .371) * 300);
      } else if (r > .125) {                                                     // plástico: deixa ver a bandeja
        l = 74 + 58 * wedge + noise * .7;
        l += 86 * gauss((r - .283) * 260) - 46 * gauss((r - .291) * 260);        // anel de empilhar, 34 mm
        l += 52 * gauss((r - .135) * 260);                                       // borda do furo
      } else {                                                                   // eixo com três esferas
        l = 34 + 46 * (1 - r / .125) + light * .35 + noise * .6;
        const k = cos(a * 3 - .4);
        if (r > .07 && r < .11 && k > .9) l = 176 + 60 * gauss((r - .085) * 60);
        if (r > .118) l = 12;
        if (r < .034) l = 120 + 70 * gauss((r - .012) * 60);
      }
    }
    const index = (j * n + i) * 3;
    rgb[index] = max(0, min(255, l + red));
    rgb[index + 1] = max(0, min(255, l + green));
    rgb[index + 2] = max(0, min(255, l + blue));
  }
}
const out = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pixel_format', 'rgb24',
  '-video_size', n + 'x' + n, '-i', 'pipe:0', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '86',
  '-compression_level', '6', 'css/cd.webp'], { stdio: ['pipe', 'inherit', 'inherit'] });
out.stdin.end(rgb);
out.on('exit', status => { process.exitCode = status ?? 1; });
