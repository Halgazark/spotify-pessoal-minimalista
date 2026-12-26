// Testes das contas do Fluxo (js/fluxo.js) e da letra que acompanha a música (js/verso.js), sem navegador: a onda, o
// verso de cada instante e as cores.
// Uso: node tests/fluxo.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
for (const f of ['js/util.js', 'js/verso.js', 'js/pulso.js', 'js/fluxo.js']) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
const F = globalThis.V.fluxo;
const { lineAt } = globalThis.V.verso;

let fails = 0;
let checks = 0;
const eq = (got, want, label) => {
  checks++;
  const g = JSON.stringify(got);
  const w = JSON.stringify(want);
  if (g !== w) {
    fails++;
    console.log(`✗ ${label}\n    obtido:   ${g}\n    esperado: ${w}`);
  }
};
const ok = (cond, label) => eq(!!cond, true, label);
const round = (a, d = 3) => [...a].map((x) => +x.toFixed(d));

/* ---------- sem DOM ---------- */
eq(F.on, false, 'carrega no Node sem montar a tela');
eq(typeof F.show, 'undefined', 'sem document, a parte da tela não é montada');

/* ---------- peaks: envelope de volume ---------- */
{
  // 1 s a 8 kHz: metade em silêncio, metade com uma senoide de amplitude 0,5.
  const n = 8000;
  const ch = new Float32Array(n);
  for (let i = n / 2; i < n; i++) ch[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / 8000);
  const p = F.peaks([ch], 8);
  eq(p.length, 8, 'peaks devolve n pontos');
  eq(round(p.slice(0, 4)), [0, 0, 0, 0], 'trechos em silêncio valem 0');
  ok(p.slice(4).every((v) => v > 0.97 && v <= 1), 'trechos com som, normalizados perto de 1');
  eq(Math.max(...p), 1, 'o trecho mais alto vale 1');
  // RMS e não pico: um estalo isolado não vira o trecho mais alto.
  const ch2 = new Float32Array(8000);
  for (let i = 0; i < 4000; i++) ch2[i] = 0.3 * Math.sin(i / 3);
  ch2[6000] = 1;
  const p2 = F.peaks([ch2], 4);
  ok(p2[0] === 1 && p2[3] < 0.3, 'RMS: o estalo solto pesa pouco perto de um trecho com som contínuo');
  // Dois canais: conta os dois.
  const l = new Float32Array(1000).fill(0.2);
  const r = new Float32Array(1000).fill(0.6);
  const p3 = F.peaks([l, new Float32Array(1000)], 2);
  const p4 = F.peaks([l, r], 2);
  eq(round(p3), [1, 1], 'nível constante dá 1 em todos os trechos');
  eq(round(p4), [1, 1], 'dois canais: nível constante continua 1');
  eq(round(F.peaks([], 4)), [0, 0, 0, 0], 'sem canais: tudo 0, sem erro');
  eq(round(F.peaks([new Float32Array(0)], 3)), [0, 0, 0], 'áudio vazio: tudo 0, sem erro');
  eq(round(F.peaks([Float32Array.from([0, 1, 0])], 6)), [0, 0, 1, 1, 0, 0], 'áudio mais curto que n: cada ponto lê ao menos uma amostra');
  // Guardada no aparelho, um byte por ponto, a onda volta igual (a diferença não chega a um pixel).
  const kept = F.unpack(F.pack(p));
  eq([F.pack(p).constructor.name, kept.length, Math.max(...kept)], ['Uint8Array', 8, 1], 'pack: um byte por ponto');
  ok(p.every((v, i) => Math.abs(v - kept[i]) <= 1 / 510 + 1e-6), 'unpack devolve a mesma onda');
  // Música longa a 44,1 kHz: lê por amostragem (rápido) e continua certo.
  const big = new Float32Array(44100 * 600);
  for (let i = big.length / 2; i < big.length; i++) big[i] = i % 2 ? 0.4 : -0.4;
  const t0 = performance.now();
  const p5 = F.peaks([big, big]);
  const ms = performance.now() - t0;
  eq(p5.length, F.N, `onda padrão com ${F.N} pontos`);
  ok(p5[0] === 0 && p5[F.N - 1] === 1, '10 min a 44,1 kHz: primeira metade em silêncio, segunda cheia');
  ok(ms < 400, `10 min de áudio em ${ms.toFixed(0)} ms (amostragem)`);
}

/* ---------- Pulso: três regiões, sem tocar o áudio ---------- */
{
  const { bands, level, spring, angle } = V.pulso;
  const rate = 8000;
  const ch = Float32Array.from({ length: 4 * rate }, (_, i) =>
    .5 * Math.sin(2 * Math.PI * [65, 600, 3100, 0][Math.floor(i / rate)] * i / rate));
  const p = bands([ch], rate);
  eq([p.constructor.name, p.length], ['Uint8Array', 300], 'Pulso guarda 75 bytes por segundo');
  for (const i of [0, 1, 2]) {
    const values = [0, 1, 2].map(b => level(p, i + .7, b));
    ok(values[i] > .95 && values.every((v, k) => k === i || v < .65), 'predomina a faixa ' + i);
  }
  eq([0, 1, 2].map(b => level(p, 3.8, b)), [0, 0, 0], 'silêncio apaga as três bandas');
  eq(bands([ch, ch.map(v => -v)], rate), p, 'estéreo em oposição de fase preserva a energia');
  eq(bands([], rate).length, 0, 'sem canais');
  eq(level(null, 1, 0), 0, 'sem análise, sem batidas inventadas');
  eq(level(p, -1, 0), level(p, 0, 0), 'antes do início');
  eq(level(p, 8, 2), 0, 'depois do fim');
  ok(bands([ch.subarray(0, 1)], rate).length === 3, 'trecho menor que a janela');
  const rise = Uint8Array.of(0, 0, 0, 255, 0, 0);
  eq(+level(rise, .04, 0).toFixed(3), .5, 'no encontro entre as janelas, a resposta é simétrica');
  const ramp = Uint8Array.from([0, 0, 0, 255, 255, 255, 0, 0, 0].flatMap(v => [v, 0, 0]));
  const samples = Array.from({ length: 360 }, (_, i) => level(ramp, i / 1000, 0));
  ok(samples.every(v => v >= 0 && v <= 1), 'nenhuma energia negativa ou acima do máximo');
  ok(samples[170] > .75 && samples[350] < .03, 'uma batida curta continua nítida e volta ao repouso');
  const bend = samples.slice(2).map((v, i) => Math.abs(v - 2 * samples[i + 1] + samples[i]));
  ok(Math.max(...bend) < .00025, 'a passagem entre janelas não quebra a velocidade da resposta');
  const opened = (fps) => {
    const move = spring(12);
    return Array.from({ length: fps / 3 }, () => move(1, 1 / fps)).pop();
  };
  ok(Math.abs(opened(30) - opened(120)) < 1e-6 && Math.abs(opened(60) - opened(90)) < 1e-6,
    'a abertura leva o mesmo tempo com intervalos diferentes entre quadros');
  const move = spring(12);
  const start = move(1, .05);
  const reverse = move(0, .001);
  ok(reverse > start && reverse - start < .01, 'inverter o gesto mantém a velocidade e freia aos poucos');
  for (let i = 0; i < 90; i++) move(0, 1 / 60);
  eq(move(0, .016), 0, 'a animação termina, sem prender o laço de desenho na pausa');
  eq(move(1, .016, true), 1, 'movimento reduzido salta à posição final');
  eq([angle(350, 10), angle(10, 350)], [20, -20], 'tons próximos atravessam o vermelho pelo caminho mais curto');
  const hue = spring(10, true);
  hue(350, 0, true);
  ok(Math.abs(angle(hue(10, .05), 350)) < 3, 'trocar de música não corta a cor de uma vez');
}

/* ---------- calmWave: a ondulação regular ---------- */
{
  const c = F.calmWave(240);
  eq(c.length, 240, 'calmWave devolve n pontos');
  ok([...c].every((v) => v >= 0.22 && v <= 0.46), 'ondulação baixa e estreita (0,22 a 0,46): não parece música');
  eq(round(F.calmWave(50)), round(F.calmWave(50)), 'sempre igual (não depende da música)');
}

/* ---------- sample: o maior valor de um trecho ---------- */
{
  const d = Float32Array.from([0.1, 0.5, 0.2, 0.9, 0.3]);
  eq(+F.sample(d, 0, 0.4).toFixed(2), 0.5, 'sample: maior valor do começo');
  eq(+F.sample(d, 0.6, 0.8).toFixed(2), 0.9, 'sample: trecho do meio');
  eq(+F.sample(d, 0.99, 1).toFixed(2), 0.3, 'sample: último ponto');
  eq(+F.sample(d, -0.5, 0.01).toFixed(2), 0.1, 'sample: antes do começo vira o primeiro ponto');
  eq(+F.sample(d, 1.2, 1.5).toFixed(2), 0.3, 'sample: depois do fim vira o último ponto');
  eq(F.sample(new Float32Array(0), 0, 1), 0, 'sample de onda vazia: 0');
}

/* ---------- lineAt: a linha da letra no tempo ---------- */
{
  const L = [{ t: 2.8, s: 'a' }, { t: 7.8, s: 'b' }, { t: 12.8, s: 'c' }, { t: 12.8, s: 'c2' }, { t: 20, s: 'd' }];
  eq(lineAt(L, 0), -1, 'antes da primeira linha: -1');
  eq(lineAt(L, 2.8), 0, 'no tempo exato da linha: ela mesma');
  eq(lineAt(L, 7.79), 0, 'até a próxima começar: a anterior');
  eq(lineAt(L, 12.8), 3, 'duas linhas no mesmo tempo: a última delas');
  eq(lineAt(L, 999), 4, 'depois do fim: a última');
  eq(lineAt([], 5), -1, 'sem linhas: -1');
  eq(lineAt(null, 5), -1, 'sem letra: -1');
  // confere a busca binária contra a busca linear em tempos aleatórios
  const many = Array.from({ length: 300 }, (_, i) => ({ t: i * 1.7 + (i % 3) * 0.1 }));
  let bad = 0;
  for (let k = 0; k < 2000; k++) {
    const t = Math.random() * 520 - 5;
    let lin = -1;
    for (let i = 0; i < many.length && many[i].t <= t; i++) lin = i;
    if (lineAt(many, t) !== lin) bad++;
  }
  eq(bad, 0, 'busca binária igual à busca linear em 2000 tempos sorteados');
}

/* ---------- fieldColors: as cores do fundo ---------- */
{
  const hsl = (s) => s.match(/^hsl\((\d+) (\d+)% (\d+)%\)$/).slice(1).map(Number);
  const c = F.fieldColors([20, 80, 200], 'x');
  eq(c.length, 3, 'três cores');
  const [h1, s1, l1] = hsl(c[0]);
  ok(Math.abs(h1 - 220) <= 2, `a primeira é o tom da capa (azul ≈ 220): ${h1}`);
  ok(s1 >= 42 && s1 <= 80 && l1 >= 42 && l1 <= 60, 'saturação e luz dentro da faixa');
  eq([hsl(c[1])[0], hsl(c[2])[0]], [(h1 + 36) % 360, (h1 + 360 - 32) % 360], 'as outras duas são vizinhas no círculo das cores');
  ok(F.fieldColors([128, 128, 130], 'x').every((x) => hsl(x)[1] === 6), 'capa cinza dá fundo quase cinza');
  eq(F.fieldColors(null, 'Faróis'), F.fieldColors(null, 'Faróis'), 'sem cor de capa: o tom sai do nome, sempre o mesmo');
  ok(F.fieldColors(null, 'Faróis')[0] !== F.fieldColors(null, 'Outro')[0], 'nomes diferentes dão tons diferentes');
  ok(F.fieldColors([250, 10, 10], '').every((x) => /^hsl\(\d+ \d+% \d+%\)$/.test(x)), 'cores em CSS válido, mesmo perto do vermelho (tom 0/360)');
}

/* ---------- titleSize e blend ---------- */
eq([F.titleSize('Farol'), F.titleSize('Manhã de Domingo'), F.titleSize('Um título de tamanho médio aqui'), F.titleSize('Um título bem comprido, com muitas palavras e vírgulas')], ['s', 's', 'm', 'l'], 'tamanho do título pelo número de letras');
eq(round(F.blend(Float32Array.from([0, 1]), Float32Array.from([1, 0]), 0.25, new Float32Array(2))), [0.25, 0.75], 'blend mistura as duas ondas');

console.log(fails ? `\n✗ ${fails} de ${checks} verificações falharam` : `✓ fluxo: ${checks} verificações`);
process.exit(fails ? 1 : 0);
