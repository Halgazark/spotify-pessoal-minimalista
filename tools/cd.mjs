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
      // Pista de identificação e janela do cubo, com furo de 15 mm em um CD de 120 mm.
      l = 120 + light * 1.65 + noise + 42 * cos(7 * a);
      if (r > .361) l = r > .364 ? 222 : 84;
      else if (r > .325) {
        if (sin(499 * a + sin(103 * a) * 4) > .2 && cos(8 * a) > -.12) l -= 64;
      } else if (r > .283) l += 47;
      else if (r > .273) l = (r > .279 ? 50 : 226) + light;
      else if (r > .125) {
        l = 49 + light * .37 + 13 * cos(3 * a - .6) + 15 * r + noise;
        l += 48 * gauss(sin(a + .5) * 6) + 17 * gauss(sin(a + .4) * 9);
        for (const rim of [.14, .187, .214, .263]) {
          l += 137 * gauss((r - rim) * 428) - 60 * gauss((r - rim - .004) * 388);
        }
      } else {
        l = 17 + noise - 52 * y;
        if (r > .119) l = 106 + light * 2;
        else if (r > .089 && cos(a * 3 - .4) > .85) l = 140 + light * 1.9 - 1200 * (r - .1);
        else if (r < .083) l = 26 + 14 * cos(a + 1.6) + noise + 7 * cos(8 * a) + 70 * gauss((r - .079) * 370);
      }
    }
    const index = (j * n + i) * 3;
    rgb[index] = max(0, min(255, l + red));
    rgb[index + 1] = max(0, min(255, l + green));
    rgb[index + 2] = max(0, min(255, l + blue));
  }
}
const out = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pixel_format', 'rgb24',
  '-video_size', n + 'x' + n, '-i', 'pipe:0', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '94',
  '-compression_level', '6', 'css/cd.webp'], { stdio: ['pipe', 'inherit', 'inherit'] });
out.stdin.end(rgb);
out.on('exit', status => { process.exitCode = status ?? 1; });
