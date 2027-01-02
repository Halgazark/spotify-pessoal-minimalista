// Roda vários testes com um comando só e diz, no fim, o que passou, o que falhou e o que não pôde rodar.
//
//   node tests/todos.mjs                    os que não precisam de navegador (segundos)
//   node tests/todos.mjs tela               os de tela, no Chromium
//   node tests/todos.mjs tudo               todos (uns 12 minutos com 4 núcleos)
//   node tests/todos.mjs verso fluxo:uso    só estes; depois dos dois-pontos, os grupos do teste, com vírgulas
//
// JUNTOS=2 muda quantos rodam ao mesmo tempo (padrão: 3 num computador de 4 núcleos). Os arquivos de áudio de teste
// saem de make_fixtures.py na primeira vez e ficam em FIXTURES (padrão: trilha-fixtures, na pasta temporária do sistema).
// O que cada teste escreveu fica em trilha-testes, ao lado dela. Sai com 1 se algo falhou e com 2 se algo não rodou.
// O tests/rede.mjs (Linux, como root) e o tests/perf.mjs (mede tempos) rodam à parte.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const TESTS = path.dirname(fileURLToPath(import.meta.url));
const FIX = path.resolve(process.env.FIXTURES || path.join(os.tmpdir(), 'trilha-fixtures'));
const LOGS = path.join(os.tmpdir(), 'trilha-testes');
const AUDIO = new Set(['tags.test', 'e2e', 'aparelhos', 'envio', 'imagens']); // recebem a pasta dos arquivos de áudio
const NODE = ['permissao.test', 'sync.test', 'library.test', 'repetidas.test', 'artwork.test', 'letras.test', 'retro.test', 'tags.test', 'curvas.test', 'fluxo.test', 'disco.test', 'rotulos.test', 'qr.test'];
// Os mais demorados primeiro, para nenhum ficar sozinho no fim.
const TELA = ['aparelhos', 'e2e', 'situacoes', 'fluxo', 'estresse:300,41', 'envio', 'ordem', 'segundo-plano', 'duas-copias', 'playlists', 'imagens', 'equalizador', 'letras', 'navegar', 'verso', 'repetidas', 'timer', 'encarte', 'modo-cd', 'ouvir-cd', 'passagens', 'movimento', 'interrupcao', 'inicio', 'nativo', 'conexao', 'atualizacao', 'amigos', 'novidades-26', 'avancar', 'acentos', 'revisao-283', 'revisao-285', 'revisao-288', 'conferencia', 'caixa', 'revisao-2812'];

const nameOf = (item) => item.split(':')[0];
const asked = process.argv.slice(2);
const sets = { node: NODE, tela: TELA, tudo: [...TELA, ...NODE] };
const list = [...new Set((asked.length ? asked : ['node']).flatMap((a) => sets[a] || [a.replace(/^tests\/|\.mjs(?=:|$)/g, '')]))];
const known = sets.tudo.map(nameOf);
const wrong = list.filter((x) => !known.includes(nameOf(x)));
if (wrong.length) {
  console.error(`Não conheço: ${wrong.join(', ')}.\nUse tudo, tela, node ou: ${known.join(', ')}.`);
  process.exit(2);
}

// Os arquivos de áudio: feitos uma vez, só se algum teste da lista precisar.
let noAudio = '';
const expected = path.join(FIX, 'expected.json');
if (list.some((x) => AUDIO.has(nameOf(x))) && (!fs.existsSync(expected) || !fs.readFileSync(expected, 'utf8').includes('"discPicture"'))) {
  console.log(`Fazendo os arquivos de áudio de teste em ${FIX}…`);
  const make = (py) => spawnSync(py, [path.join(TESTS, 'make_fixtures.py'), FIX], { encoding: 'utf8' });
  let r = make('python3');
  if (r.error) r = make('python');
  if (r.status !== 0) noAudio = `sem os arquivos de áudio (precisa de ffmpeg e de "pip install mutagen pillow"): ${String(r.stderr || r.error || '').trim().split('\n').pop()}`;
}

fs.mkdirSync(LOGS, { recursive: true });
if (process.env.CANAL_SIMULADO === '1') console.log('Canal simulado em aparelhos, duas-copias, imagens, nativo e envio. Esta rodada não verifica o transporte WebRTC.');
const start = Date.now();
const secs = (t) => `${Math.round((Date.now() - t) / 1000)} s`;
const done = [];

function run(item) {
  const [name, more = ''] = item.split(':');
  const args = [...(AUDIO.has(name) ? [FIX] : []), ...more.split(',').filter(Boolean)];
  const log = path.join(LOGS, item.replace(/[^\w.-]+/g, '-') + '.txt');
  const say = (code, t, last, extra = []) => {
    const mark = code === 0 ? '✓' : code === 2 ? '–' : '✗';
    console.log(`${mark} ${name.padEnd(15)} ${t.padStart(6)}  ${code === 2 ? 'não rodou: ' : ''}${last}`);
    for (const l of extra) console.log(`    ${l}`);
    done.push({ item, code });
  };
  if (noAudio && AUDIO.has(name)) return say(2, '', noAudio);
  return new Promise((ok) => {
    const t0 = Date.now();
    const out = fs.openSync(log, 'w');
    const p = spawn(process.execPath, [path.join(TESTS, name + '.mjs'), ...args], { cwd: path.dirname(TESTS), env: { ...process.env, FIXTURES: FIX }, stdio: ['ignore', out, out] });
    const limit = setTimeout(() => p.kill(), 15 * 60000); // nenhum passa disso; um que travou não segura os outros
    p.on('close', (code) => {
      clearTimeout(limit);
      fs.closeSync(out);
      const lines = fs.readFileSync(log, 'utf8').trim().split('\n');
      const bad = code === 0 || code === 2 ? [] : [...lines.filter((l) => l.includes('✗')).slice(0, 6), `tudo o que ele escreveu: ${log}`];
      say(code, secs(t0), (lines.pop() || '').trim().slice(0, 160), bad.map((l) => l.trim().slice(0, 300)));
      ok();
    });
  });
}

const cores = os.cpus().length;
const together = Math.max(1, parseInt(process.env.JUNTOS, 10) || Math.min(6, Math.floor(cores * 0.75)));
console.log(list.length === 1 ? '1 teste' : `${list.length} testes, ${Math.min(together, list.length)} ao mesmo tempo`);
const line = [...list];
await Promise.all(Array.from({ length: together }, async () => {
  while (line.length) await run(line.shift());
}));

const failed = done.filter((d) => d.code !== 0 && d.code !== 2).map((d) => d.item);
const skipped = done.filter((d) => d.code === 2).map((d) => d.item);
console.log(`\n${done.length - failed.length - skipped.length} de ${done.length} passaram, em ${secs(start)}.`);
if (failed.length) console.log(`Falharam: ${failed.join(', ')}. Para ver um de novo, sozinho: node tests/todos.mjs ${failed[0]}`);
if (skipped.length) console.log(`Não rodaram: ${skipped.join(', ')}.`);
process.exit(failed.length ? 1 : skipped.length ? 2 : 0);
