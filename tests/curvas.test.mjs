// Testes do texto das curvas do equalizador (js/curvas.js), sem navegador: ler, escolher, colar, excluir,
// exportar, a conta dos filtros e a junção entre aparelhos. Todos os nomes são inventados.
// Uso: node tests/curvas.test.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
vm.runInThisContext(fs.readFileSync(path.join(root, 'js/curvas.js'), 'utf8'), { filename: 'js/curvas.js' });
const C = globalThis.V.curvas;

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
const wrong = (fn) => {
  try {
    fn();
    return null;
  } catch (e) {
    return e.code === 'curvas' ? e.message : 'ERRO INESPERADO ' + e.stack;
  }
};
// A curva que uma música recebe, como texto.
const curve = (lines, artist, title) => {
  const d = C.parse(lines);
  const r = C.pick(d.rules, artist, title);
  return !r ? '-' : r.curve === 'plano' ? 'plano' : d.info.get(r.curve).own ? C.fmtGains(d.curves.get(r.curve)) : r.curve;
};
const L = (s) => C.lines(s);
const Z = '0 0 0 0 0 0 0 0 0 0';

/* ---------- um arquivo como os de verdade ---------- */
const FILE = `# As minhas curvas
#   curva nome = 10 valores
curva rock = -4 -1 +1 0 +1 +1 0 -1 -3 +1
curva voz = 0 0 -1 0 +1 +2 +2 +1 0 0

# ===== Playlist Garoa =====
Trio Garoa | * | rock
Trio Garoa | Chuva | voz
# esta é mais grave
Trio Garoa | Manhã de Sol | -7 -2 +1 0 0 0 0 0 0 0

# ===== Playlist Maré =====
Maré Alta ; Ana Lume | Farol | voz
Maré Alta | * | plano
`;
const F = L(FILE);
const d = C.parse(F);
eq([...d.curves.keys()], ['rock', 'voz', 'linha-10-manha-de-sol'], 'curvas com nome e a escrita na regra');
eq(d.curves.get('rock'), [-4, -1, 1, 0, 1, 1, 0, -1, -3, 1], 'os 10 valores');
eq(d.errors, [], 'sem erros');
eq(d.rules.map((r) => [r.line, r.artists, r.title, r.curve, r.block]), [
  [7, ['Trio Garoa'], '', 'rock', 'Playlist Garoa'],
  [8, ['Trio Garoa'], 'Chuva', 'voz', 'Playlist Garoa'],
  [10, ['Trio Garoa'], 'Manhã de Sol', 'linha-10-manha-de-sol', 'Playlist Garoa'],
  [13, ['Maré Alta', 'Ana Lume'], 'Farol', 'voz', 'Playlist Maré'],
  [14, ['Maré Alta'], '', 'plano', 'Playlist Maré'],
], 'as regras, com o bloco de cada uma');
eq(d.info.get('linha-10-manha-de-sol'), { line: 10, own: true, label: 'Manhã de Sol · Trio Garoa', block: 'Playlist Garoa' }, 'nome para mostrar da curva escrita na regra');
eq(C.text(F), FILE, 'texto → linhas → texto não muda nada');
eq(L('\ufeffa\r\nb\rc\n'), ['a', 'b', 'c'], 'BOM e fins de linha do Windows');
eq(L('a\n\n'), ['a', ''], 'só a última quebra de linha sai');

/* ---------- valores ---------- */
eq(C.parse(L('curva a = −4 –1 +1 0 +1 +1 0 -1 —3 +1')).curves.get('a'), [-4, -1, 1, 0, 1, 1, 0, -1, -3, 1], 'traço no lugar do sinal de menos');
eq(C.parse(L('Curva  A  = 1,5 -1.5 .5 0 0 0 0 0 0 +15')).curves.get('a'), [1.5, -1.5, 0.5, 0, 0, 0, 0, 0, 0, 15], 'vírgula decimal, + e maiúsculas');
eq(L('Banda – Solo | Fim – Parte 2 | −1 0 0 0 0 0 0 0 0 0'), ['Banda – Solo | Fim – Parte 2 | -1 0 0 0 0 0 0 0 0 0'], 'o traço do artista e da música fica');
const errs = (s) => C.parse(L(s)).errors.map((e) => [e.line, e.msg]);
eq(errs('curva a = 1 2 3'), [[1, 'tem 3 valores, precisa de 10']], 'faltam valores');
eq(errs('curva a = 1 2 3 4 5 6 7 8 9 x'), [[1, 'algum valor não é número']], 'valor que não é número');
eq(errs('curva a = 1 2 3 4 5 6 7 8 9 15.5'), [[1, 'valor fora de -15 a +15']], 'valor grande demais');
eq(errs(`curva rock pesado = ${Z}`), [[1, "nome de curva 'rock pesado' inválido (use letras sem acento, números e hífen)"]], 'nome com espaço');
eq(errs('curva a 1 2 3'), [[1, "falta o '=' na curva"]], 'sem o sinal de igual');
eq(errs(`curva plano = ${Z}`), [[1, "'plano' já é a música sem equalização; use outro nome"]], 'plano é reservado');
eq(errs('Banda | Música'), [[1, "a regra precisa de 3 partes separadas por | (ou comece com 'curva ')"]], 'regra pela metade');
eq(errs('Banda | | rock\n ; | * | plano'), [[1, 'parte vazia'], [2, 'parte vazia']], 'partes vazias');
eq(errs(`# nota\n\nBanda | * | sumiu\ncurva a = ${Z}\ncurva A = ${Z}`), [[3, "a curva 'sumiu' não existe (crie uma linha 'curva sumiu = …')"], [5, "curva 'a' repetida (vale esta, a de baixo)"]], 'curva que falta e curva repetida, na ordem das linhas');
eq(C.parse(L('Banda | * | sumiu')).rules.length, 0, 'uma regra com curva que não existe não vale');
eq(C.fmtGains([-0.2, 0.25, 1, -3.5, 15, 0, 0, 0, 0, -15]), '0 +0.5 +1 -3.5 +15 0 0 0 0 -15', 'valores escritos de 0,5 em 0,5');
eq([C.slug('Rock Pesadão!'), C.slug('  ÁGUA & Sal  '), C.slug('***'), C.slug('a'.repeat(60)).length], ['rock-pesadao', 'agua-sal', '', 41], 'nome aceito a partir do que a pessoa escreve');

/* ---------- que curva vale ---------- */
eq(curve(F, 'Trio Garoa', 'Qualquer Uma'), 'rock', '* vale para todas do artista');
eq(curve(F, 'TRIO GAROA', 'chuva'), 'voz', 'a música escrita vale mais que *, mesmo embaixo');
eq(curve(F, 'trio garôa', 'CHÚVA'), 'voz', 'maiúsculas e acentos não importam');
eq(curve(F, 'Trio Garoa', 'Manhã de Sol'), '-7 -2 +1 0 0 0 0 0 0 0', 'curva escrita na própria regra');
eq(curve(F, 'Maré Alta', 'Outra'), 'plano', 'plano: sem equalização, de propósito');
eq(curve(F, 'Solo', 'Chuva'), '-', 'sem regra, sem equalização');
eq(curve(F, 'Ana Lume', 'Farol'), 'voz', 'vários artistas com ; (basta um bater)');
eq(curve(F, 'Ana Lume', 'Outra'), '-', 'a regra de uma música não vale para o resto da artista');
eq(curve(F, 'Banda X, Trio Garoa', 'Outra'), 'rock', 'parceria: o texto do crédito é separado');
eq(curve(F, ['Banda X', 'Trio Garoa'], 'Outra'), 'rock', 'parceria: lista de nomes');
eq(curve(F, 'Trio', 'Outra'), '-', 'um pedaço do nome não bate');
const two = L(`curva a = 1 0 0 0 0 0 0 0 0 0\ncurva b = 2 0 0 0 0 0 0 0 0 0\nUm | * | a\nDois | * | b\nDois | Junto | b\nUm | Junto | a`);
eq([curve(two, 'Um, Dois', 'X'), curve(two, 'Dois, Um', 'X'), curve(two, ['Um', 'Dois'], 'Junto')], ['a', 'a', 'b'], 'se duas servem, vale a de cima');

const S = L('curva so = 2 0 0 0 0 0 0 0 0 0\ncurva tudo = 1 0 0 0 0 0 0 0 0 0\nBanda Lume | * | tudo\nBanda Lume | Lua | so');
for (const v of ['Lua (with Fulano)', 'Lua [with Fulano]', 'Lua - Single Version', 'Lua (Radio Version)', 'Lua - Mono', 'Lua (Versão Acústica)', 'Lua - Edit', 'Lua (feat. Fulano) - 2011 Remaster',
  'Lua (Bonus Track)', 'Lua - Remastered 2011', 'Lua - Radio Edit', 'Lua - Live at Garoa', 'Lua - Ao Vivo', 'Lua (Ao Vivo)', 'Lua - Acoustic Version', 'Lua - Versão Acústica', 'Lua - 2009 Digital Remaster',
  'Lua - feat. Fulano', 'Lua - Live Session', 'Lua - Live', 'Lua - Live 2010', 'Lua - Ao Vivo Em São Paulo', 'Lua [Explicit]', 'LUA (Stereo)', 'Lua (feat.Fulano)', 'Lua ft. Fulano'.replace(' ft.', ' - ft.')])
  eq(curve(S, 'Banda Lume', v), 'so', `é a mesma música: ${v}`);
for (const v of ['Lua (Remix)', 'Lua - Remix', 'Lua (Deluxe)', 'Lua - Deluxe Edition', 'Luar', 'Lua - With You', 'Lua - Stereo Love', 'Lua - Version Control', 'Lua - Edit Your Life', 'Lua - Demolição', 'Lua - Live Forever', 'Lua (Versãozinha)', 'A Lua'])
  eq(curve(S, 'Banda Lume', v), 'tudo', `vai para a do artista: ${v}`);
const parts = L('curva a = 1 0 0 0 0 0 0 0 0 0\ncurva b = 2 0 0 0 0 0 0 0 0 0\nBanda | Noite - Chegada | a\nBanda | Noite - Partida | b');
eq([curve(parts, 'Banda', 'Noite - Chegada'), curve(parts, 'Banda', 'Noite - Partida'), curve(parts, 'Banda', 'Noite - Ensaio'), curve(parts, 'Banda', 'Noite - Partida (Ao Vivo)')], ['a', 'b', '-', 'b'], 'o que vem depois do hífen faz parte do título');
eq(curve(L('Banda | Noite (Ao Vivo) | plano\nBanda | Noite (Acústico) | plano'), 'Banda', 'Noite'), '-', 'só versões diferentes entre si: não escolhe uma por acaso');
eq(curve(L(`curva a = 1 0 0 0 0 0 0 0 0 0\nBanda | Noite (Ao Vivo) | a`), 'Banda', 'Noite'), 'a', 'uma versão só: vale para a música');
const uni = L('curva a = 1 0 0 0 0 0 0 0 0 0\n花火クラブ | 夜の道 | a\nВечер | * | a\n!!! | * | a\nMar, Rio e Cia | * | a\nBanda | ??? | a');
eq([curve(uni, '花火クラブ', '夜の道'), curve(uni, 'ВЕЧЕР', 'x'), curve(uni, '!!!', 'x'), curve(uni, '???', 'x'), curve(uni, 'Mar, Rio e Cia', 'x'), curve(uni, 'Mar', 'x'), curve(uni, 'Banda', '???'), curve(uni, 'Banda', '!!!')],
  ['a', 'a', 'a', '-', 'a', '-', 'a', '-'], 'outros alfabetos, nomes só com sinais e nome com vírgula');
eq(C.credits('Mar, Rio; Sol'), ['Mar', 'Rio', 'Sol', 'Mar, Rio; Sol'], 'crédito em texto: cada nome e o texto inteiro');
eq(C.credits(['Mar, Rio', ' Sol ', '', 'Sol']), ['Mar, Rio', 'Sol'], 'crédito em lista: os nomes como vieram');

/* ---------- escolher pela tela ---------- */
let x = C.choose(F, 'Trio Garoa', 'Outra Faixa', 'voz', false);
eq(x.slice(5, 9), ['# ===== Escolhas feitas no painel (valem antes das de baixo) =====', 'Trio Garoa | Outra Faixa | voz', '', '# ===== Playlist Garoa ====='], 'a seção das escolhas nasce antes dos blocos');
eq(curve(x, 'Trio Garoa', 'Outra Faixa (Ao Vivo)'), 'voz', 'a escolha vale, também na versão ao vivo');
eq(F.length, 14, 'a lista recebida não muda');
x = C.choose(x, 'trio garoa', 'OUTRA faixa', 'plano', false);
eq(x.filter((l) => /outra faixa/i.test(l)), ['trio garoa | OUTRA faixa | plano'], 'escolher de novo troca a mesma linha');
x = C.choose(x, 'Trio Garoa', '', 'voz', true);
eq([curve(x, 'Trio Garoa', 'Nova'), curve(x, 'Trio Garoa', 'Chuva')], ['voz', 'voz'], 'todas deste artista: passa na frente da regra do bloco');
x = C.choose(F, 'Solo', 'Uma', 'linha-10-manha-de-sol', false);
eq(curve(x, 'Solo', 'Uma'), '-7 -2 +1 0 0 0 0 0 0 0', 'usar a curva de outra regra leva os valores dela, e não o número da linha');
const top = L(`curva a = 1 0 0 0 0 0 0 0 0 0\nBanda | * | a\nBanda ; Outra | Lua | a`);
eq([curve(C.choose(top, 'Banda', '', 'plano', true), 'Banda', 'x'), curve(C.choose(top, 'Banda', 'Lua', 'plano', false), 'Banda', 'Lua')], ['plano', 'plano'], 'a escolha vale mesmo com regras soltas antes dos blocos');
const duo = C.choose(L(`${C.MARK} (x) =====\nUm | * | plano`), 'Dois', 'Junto', 'plano', true, ['Um', 'Dois']);
eq(duo[1], 'Dois | * | plano', 'na parceria, a escolha mais nova vale na música que estava na tela');
eq(C.choose([], '#1 da Rua', '*', 'plano', false).filter(Boolean), ['# ===== Escolhas feitas no painel (valem antes das de baixo) =====', '1 da Rua | ＊ | plano'], 'nome que começa com # e música chamada *');
eq(curve(C.choose([], '#1 da Rua', '*', 'plano', false), '#1 da Rua', '*'), 'plano', '  e a escolha vale');
eq(C.choose([], 'A|B;C', 'D|E', 'plano', false).filter((l) => l.includes(' | ')), ['A B,C | D E | plano'], 'os sinais do formato saem dos nomes');
{
  // Nomes que, escritos como estão, virariam comentário, pedido de exclusão ou outra coluna.
  const names = ['#', '# Banda', 'excluir', 'Excluir Tudo', 'curva x = 1', '=====', '???', 'A | B', 'plano'];
  const odd = names.filter((a) => ['|x|', '*', '#', '???', 'curva x = 1'].some((t) => {
    const lines = C.choose(F, a, t, 'voz', false);
    const back = C.paste([], C.exportText(lines, 'teste')).lines;
    return C.parse(lines).errors.some((e) => !e.dup) || curve(lines, a, t) !== 'voz' || curve(back, a, t) !== 'voz' || curve(lines, a, 'Outra') === 'voz';
  }));
  eq(odd, [], 'nomes esquisitos: a escolha vale, e o texto exportado entra de volta');
  const hand = C.lines('Excluir Tudo | * | -1 0 0 0 0 0 0 0 0 0'); // escrito à mão, no arquivo inteiro
  eq([curve(C.paste([], C.exportText(hand, 'x')).lines, 'Excluir Tudo', 'x') !== null, C.bring([], C.stamp(new Map(), hand, 5, 'a')).changed], [true, true], '  também o que foi escrito à mão, ao exportar e ao ir para outro aparelho');
}
eq([wrong(() => C.choose(F, '', 'x', 'voz')), wrong(() => C.choose(F, 'x', '', 'voz')), wrong(() => C.choose(F, 'x', 'x', 'sumiu'))], ['falta o nome do artista', 'falta o nome da música', "a curva 'sumiu' não existe"], 'recusas da escolha');

x = C.choose(L('Solo | * | plano\ncurva a = 1 0 0 0 0 0 0 0 0 0'), 'Solo', '*', 'a', false);
eq([curve(x, 'Solo', '*'), curve(x, 'Solo', 'Outra')], ['a', 'plano'], 'a música chamada * não é "todas do artista": a regra dele continua');

/* ---------- a mesma curva para várias músicas ---------- */
{
  const s = (artist, title, ...more) => ({ artist, title, who: [artist, ...more, [artist, ...more].join(', ')] });
  const list = [s('Trio Garoa', 'Chuva'), s('Trio Garoa', 'Neblina'), s('Solo', 'Uma'), s('Banda Nova', 'Farol', 'Ana Lume'), s('Trio Garoa', 'Chuva')];
  const of = (lines) => list.map((m) => curve(lines, m.who, m.title));
  let y = C.chooseMany(F, list, 'rock', 'Playlist Garoa');
  eq(of(y), ['rock', 'rock', 'rock', 'rock', 'rock'], 'uma lista: todas ficam com a curva, também a que perderia para a regra de outro artista');
  eq(y.slice(5, 13), ['# ===== Playlist Garoa =====', 'Trio Garoa | * | rock', 'Trio Garoa | Chuva | rock', '# esta é mais grave', F[9], 'Trio Garoa | Neblina | rock', 'Solo | Uma | rock', 'Banda Nova | Farol | rock'], '  quem já tinha regra troca no lugar; as novas entram no bloco da lista');
  y = C.chooseMany(F, list, 'rock', 'Playlist Nova');
  eq([of(y), y.slice(12, 14), y.slice(-3)], [['rock', 'rock', 'rock', 'rock', 'rock'], ['Banda Nova | Farol | rock', 'Maré Alta ; Ana Lume | Farol | voz'], ['# ===== Playlist Nova =====', 'Trio Garoa | Neblina | rock', 'Solo | Uma | rock']], '  num bloco novo, no fim, a que perderia vai para antes da outra');
  eq([curve(y, 'Maré Alta', 'Farol'), curve(y, 'Trio Garoa', 'Manhã de Sol'), F.length], ['voz', '-7 -2 +1 0 0 0 0 0 0 0', 14], '  as outras músicas continuam como estavam, e a lista recebida não muda');
  eq(C.chooseMany(y, list, 'rock', 'Playlist Nova'), y, '  escolher de novo não muda nada');
  y = C.chooseMany(L('curva a = 1 0 0 0 0 0 0 0 0 0\n# ===== Playlist Sol (3 faixas) =====\nSolo | Uma | plano'), [s('Solo', 'Duas')], 'a', 'Playlist Sol');
  eq(y.slice(1), ['# ===== Playlist Sol (3 faixas) =====', 'Solo | Uma | plano', 'Solo | Duas | a'], 'o bloco "Playlist Sol (3 faixas)" é o mesmo que "Playlist Sol"');
  eq(C.chooseMany([...y], [s('Solo', 'Três')], 'a', C.PANEL).slice(1, 3), ['# ===== Escolhas feitas no painel (valem antes das de baixo) =====', 'Solo | Três | a'], 'as músicas marcadas vão para a seção das escolhas');
  y = C.chooseMany(F, list, 'plano', 'Playlist Garoa');
  eq([of(y), y.some((l) => l.startsWith('Solo'))], [['plano', 'plano', '-', 'plano', 'plano'], false], 'sem equalização: quem não tinha regra nenhuma continua sem');
  y = C.chooseMany(F, [s('Solo', 'Uma')], 'linha-10-manha-de-sol', 'Álbum = Dois =');
  eq([curve(y, 'Solo', 'Uma'), y.some((l) => l === '# ===== Álbum - Dois - =====')], ['-7 -2 +1 0 0 0 0 0 0 0', true], 'uma curva própria leva os valores; o nome do álbum não estraga o título do bloco');
  // Uma curva cujo nome são só números: na regra, "90" é a curva, e não um valor que ficou sozinho.
  const n90 = L('curva 90 = +6 0 0 0 0 0 0 0 0 0\nTrio Garoa | * | 90\nAna Lume | * | 1,5 2 0 0 0 0 0 0 0 0');
  eq([C.parse(n90).errors, curve(n90, 'Trio Garoa', 'Chuva'), curve(n90, 'Ana Lume', 'Mar')], [[], '90', '+1.5 +2 0 0 0 0 0 0 0 0'], 'curva "90": a regra acha a curva');
  ok(C.parse(L('Bruno Sol | * | +3')).errors.length === 1, 'um valor sozinho, com sinal, continua sendo um erro');
  // Mesmo título e mesmo artista, com convidados diferentes: a regra é uma só, e tem que valer para as duas.
  const twins = [s('Um', 'Lua'), s('Um', 'Lua', 'Dois')];
  y = C.chooseMany(L('curva a = 1 0 0 0 0 0 0 0 0 0\nDois | Lua | plano'), twins, 'a', 'Curtidas');
  eq(twins.map((m) => curve(y, m.who, m.title)), ['a', 'a'], 'duas músicas de mesmo nome e artista, uma com convidado');
  y = C.dropMany(C.chooseMany(F, list, 'voz', 'Playlist Garoa'), list);
  eq([of(y), y.some((l) => l.includes('Chuva')), C.parse(y).errors], [['rock', 'rock', '-', '-', 'rock'], false, []], 'tirar a curva das músicas de uma lista: vale de novo a do artista');
  eq(wrong(() => C.chooseMany(F, list, 'sumiu', 'x')), "a curva 'sumiu' não existe", 'curva que não existe');
}

/* ---------- gravar uma curva ---------- */
x = C.save(F, 'Nova-1', [1, 2, 3, 0, 0, 0, 0, 0, -0.25, -15], true);
eq([x.name, x.lines[6]], ['nova-1', 'curva nova-1 = +1 +2 +3 0 0 0 0 0 0 -15'], 'curva nova na seção das escolhas');
eq(C.save(F, 'rock', C.BANDS.map(() => 1)).lines[2], 'curva rock = +1 +1 +1 +1 +1 +1 +1 +1 +1 +1', 'curva que existe: troca a linha dela');
eq(C.save(F, 'linha-10-manha-de-sol', C.BANDS.map(() => 0)).lines[9], `Trio Garoa | Manhã de Sol | ${Z}`, 'curva escrita na regra: troca os valores da regra');
eq([wrong(() => C.save(F, 'rock', C.BANDS.map(() => 1), true)), wrong(() => C.save(F, 'Rock Pesado', C.BANDS.map(() => 1), true)), wrong(() => C.save(F, 'x', [1, 2])), wrong(() => C.save(F, 'x', C.BANDS.map(() => 16), true)), wrong(() => C.save(F, 'x', C.BANDS.map(() => 1)))],
  ["já existe uma curva chamada 'rock'", 'nome inválido: use letras sem acento, números e hífen', 'a curva precisa de 10 valores', 'use valores entre -15 e +15', "não achei a curva 'x'"], 'recusas ao gravar');

/* ---------- excluir ---------- */
let plan = C.dropCurve(F, 'voz');
eq([plan.uses, [...plan.at]], [['Trio Garoa · Chuva', 'Maré Alta ; Ana Lume · Farol'], [3, 7, 12]], 'excluir uma curva diz que regras saem junto');
x = C.drop(F, plan);
eq([C.parse(x).errors, C.count(x)], [[], { curves: 1, own: 1, rules: 3 }], 'saíram a curva e as regras dela, sem deixar erro');
plan = C.dropCurve(F, 'linha-10-manha-de-sol');
eq([plan.own, plan.label, [...plan.at]], [true, 'Manhã de Sol · Trio Garoa', [9]], 'excluir uma curva escrita na regra tira a regra');
eq(C.dropRule(F, 14, 'Maré Alta | * | plano').label, 'Maré Alta · todas as músicas', 'excluir uma regra pela linha');
eq([wrong(() => C.dropRule(F, 14, 'outra coisa')), wrong(() => C.dropRule(F, 6, F[5])), wrong(() => C.dropRule(F, 99, ''))], ['as curvas mudaram; confira a lista e tente de novo', 'essa linha não é uma regra', 'as curvas mudaram; confira a lista e tente de novo'], 'não apaga outra linha no lugar');
const added = C.paste(F, '# ===== Teste =====\nCurva teste-x = -3 0 +1 0 +1 +1 0 -1 -3 +1\nSolo | * | teste-x\n');
eq(C.text(C.drop(added.lines, C.dropCurve(added.lines, 'teste-x'))), FILE, 'excluir o que foi colado volta ao arquivo de antes, sem o título vazio');

/* ---------- colar ---------- */
eq([added.changed, added.total, added.list.map((i) => i.op + ' ' + i.text)], [true, '1 curva nova, 1 música ou artista novo', ['nova Curva nova: teste-x', 'nova Nova: Solo · todas as músicas → teste-x']], 'resumo do que vai mudar');
eq(added.lines.slice(-4), ['', '# ===== Teste =====', 'curva teste-x = -3 0 +1 0 +1 +1 0 -1 -3 +1', 'Solo | * | teste-x'], 'bloco novo no fim, com o título dele');
eq([C.paste(added.lines, C.text(added.lines)).changed, C.paste(added.lines, C.text(added.lines)).total], [false, '9 linhas já estavam iguais'], 'colar o que já está lá não muda nada');
x = C.paste(F, 'curva rock = 0 0 0 0 0 0 0 0 0 1\ntrio garoa | chuva | rock\nTrio Garoa | Manhã de Sol | -7 -2 +1 0 0 0 0 0 0 +2');
eq([x.lines[2], x.lines[7], x.lines[9], x.lines.length], ['curva rock = 0 0 0 0 0 0 0 0 0 +1', 'trio garoa | chuva | rock', 'Trio Garoa | Manhã de Sol | -7 -2 +1 0 0 0 0 0 0 +2', F.length], 'troca o que já existe no lugar');
eq(x.total, '1 curva atualizada, 2 músicas ou artistas trocados', '  e conta');
eq(x.list.map((i) => i.text).slice(1), ['Trocada: trio garoa · chuva → rock', 'Trocada: Trio Garoa · Manhã de Sol → valores próprios'], '  e diz o que troca');
x = C.paste(F, '```\n# == Playlist Garoa ==\nTrio Garoa | Neblina | voz\n```');
eq(x.lines.slice(5, 11), ['# ===== Playlist Garoa =====', 'Trio Garoa | * | rock', 'Trio Garoa | Chuva | voz', '# esta é mais grave', F[9], 'Trio Garoa | Neblina | voz'], 'um bloco de mesmo título recebe as linhas novas');
x = C.paste(F, '# ===== Playlist Garoa =====\nBanda Nova | * | voz');
eq([x.lines.slice(-2), curve(x.lines, 'Banda Nova, Maré Alta', 'x'), curve(x.lines, 'Banda Nova', 'x')], [['# ===== Playlist Garoa =====', 'Banda Nova | * | voz'], 'plano', 'voz'], 'mas uma regra nova não passa na frente das que já estavam lá');
x = C.paste(L('Um ; Dois | Lua | plano\nUm | * | plano'), 'curva a = 1 0 0 0 0 0 0 0 0 0\nDois | Lua | a');
eq([curve(x.lines, 'Dois', 'Lua'), curve(x.lines, 'Um', 'Lua')], ['a', 'plano'], 'regra nova que perderia para uma de cima entra antes dela');
x = C.paste([], FILE);
eq([C.count(x.lines), x.lines.filter((l) => l.startsWith('# ===== '))], [{ curves: 2, own: 1, rules: 5 }, ['# ===== Playlist Garoa =====', '# ===== Playlist Maré =====']], 'colar o arquivo todo num vazio: os blocos continuam');
for (const [a, t] of [['Trio Garoa', 'x'], ['Trio Garoa', 'Chuva - Ao Vivo'], ['Trio Garoa', 'Manhã de Sol'], ['Ana Lume', 'Farol'], ['Maré Alta', 'x'], ['Ninguém', 'x']]) eq(curve(x.lines, a, t), curve(F, a, t), `  e a curva é a mesma: ${a} · ${t}`);
eq(x.lines.some((l) => l.includes('mais grave')), false, 'os comentários do texto colado não vêm');
const panelText = `${C.MARK} (valem antes das de baixo) =====\nSolo | Uma | plano\n\n# ===== Lista =====\nSolo | * | plano`;
eq(C.paste(F, panelText).lines.slice(5, 7), ['# ===== Escolhas feitas no painel (valem antes das de baixo) =====', 'Solo | Uma | plano'], 'as escolhas de outro arquivo vão para a seção das escolhas daqui');
eq(C.paste([], 'Solo | * | plano', new Date(2026, 0, 5)).lines, ['# ===== Colado em 05/01/2026 =====', 'Solo | * | plano'], 'sem título: o bloco leva o dia');
eq(C.paste([], 'Solo\u00a0|\u00a0*\u00a0| −1\u00a00 0 0 0 0 0 0 0 0').lines.pop(), 'Solo | * | -1 0 0 0 0 0 0 0 0 0', 'espaços que não quebram e traços, como saem de uma página');

const bad = (t, f = F) => wrong(() => C.paste(f, t));
eq(bad('  \n '), 'cole o texto das equalizações na caixa', 'nada colado');
eq(bad('oi, tudo bem? | nada'), "o texto tem erro, e nada foi salvo: linha 1: a regra precisa de 3 partes separadas por | (ou comece com 'curva ')", 'texto que não é do formato');
eq(bad('# só um comentário'), 'não achei nenhuma equalização no texto colado', 'só comentários');
eq(bad('Solo | * | rock\nSolo | A | sumiu\ncurva b = 1'), "o texto tem erro, e nada foi salvo: linha 2: a curva 'sumiu' não existe (crie uma linha 'curva sumiu = …'); linha 3: tem 1 valores, precisa de 10", 'qualquer erro: nada é salvo, e as linhas são as do texto colado');
eq(bad(Array(6).fill('x').join('\n')).split('; ').length, 4, 'no máximo quatro erros na mensagem');
ok(bad(Array(6).fill('x').join('\n')).endsWith('e mais 2'), '  e quantos faltaram');

/* ---------- pedir a uma IA, e colar a resposta ---------- */
{
  const ask = C.request({ songs: [{ artist: 'Solo', title: 'Uma' }, { artist: 'Solo;Dueto', title: 'Outra | B' }, { artist: 'Solo', title: 'Uma' }, { artist: '', title: 'x' }], lines: F, gear: ' caixa  de som ', title: 'Playlist = Sol' });
  eq(L(ask).slice(-3), ['A lista:', 'Solo | Uma', 'Solo,Dueto | Outra B'], 'o pedido termina com a lista, sem repetir, com os nomes como entram numa regra');
  ok(ask.includes('Eu escuto em: caixa de som.') && ask.includes('# ===== Playlist - Sol =====') && ask.includes('curva rock = -4 -1 +1 0 +1 +1 0 -1 -3 +1\ncurva voz ='), 'o pedido diz o fone, o bloco e as curvas que já existem');
  ok(!C.request({ songs: [], title: 'x' }).includes('escuto') && !C.request({ songs: [], title: 'x' }).includes('já tenho'), 'sem fone e sem curvas, nem fala deles');
  const back = `Claro! Aqui estão:\n\n\`\`\`text\n# ===== Playlist Sol =====\ncurva leve = 0 0 0 0 0 0 +1 +1 +1 0\nSolo | Uma | leve\nSolo,Dueto | Outra B | plano\n\`\`\`\n\nQuer que eu ajuste | mude alguma?`;
  x = C.paste([], back);
  eq([x.total, curve(x.lines, ['Solo;Dueto'], 'Outra | B'), x.lines[0]], ['1 curva nova, 2 músicas ou artistas novos', 'plano', '# ===== Playlist Sol ====='], 'a resposta com conversa em volta: vale o que está no bloco de código');
  eq(bad(back.replace('Uma | leve', 'Uma | leva')), "o texto tem erro, e nada foi salvo: linha 6: a curva 'leva' não existe (crie uma linha 'curva leva = …')", '  e o número da linha é o do texto colado');
  eq(C.paste([], 'Solo | * | plano\n\`\`\`').total, '1 música ou artista novo', 'copiado pela metade: um \`\`\` sozinho não esconde nada');
  eq(C.paste([], 'Solo | * | plano\n\`\`\`\noi\n\`\`\`'.replace('\noi', '')).total, '1 música ou artista novo', 'um bloco de código vazio também não');
  eq(bad(ask), 'este é o pedido, e não a resposta: cole-o numa IA e copie o que ela escrever', 'colar o próprio pedido: diz o que faltou');
}

/* ---------- excluir pelo texto colado ---------- */
x = C.paste(F, 'excluir TRIO GAROA | chuva');
eq([x.list, x.total, curve(x.lines, 'Trio Garoa', 'Chuva')], [[{ op: 'sai', text: 'Excluída: TRIO GAROA · chuva' }], '1 música ou artista excluído', 'rock'], 'excluir uma regra: volta a valer a do artista');
eq(bad('excluir curva voz'), "nada foi salvo: a curva 'voz' ainda é usada por Trio Garoa · Chuva; Maré Alta ; Ana Lume · Farol (exclua essas regras ou troque a curva delas no mesmo texto)", 'curva em uso não sai');
x = C.paste(F, 'Excluir Trio Garoa | Chuva\nexcluir Ana Lume;Maré Alta | Farol\nEXCLUIR CURVA Voz');
eq([x.total, C.parse(x.lines).errors, C.parse(x.lines).curves.has('voz')], ['1 curva excluída, 2 músicas ou artistas excluídos', [], false], 'com as regras dela no mesmo texto, sai (os artistas em qualquer ordem)');
x = C.paste(F, 'Trio Garoa | * | voz\nexcluir curva rock');
eq([x.changed, curve(x.lines, 'Trio Garoa', 'x')], [true, 'voz'], 'trocar a curva da regra no mesmo texto libera a exclusão');
x = C.paste(F, 'excluir curva sumiu\nexcluir Ninguém | *');
eq([x.changed, x.list.map((i) => i.text), C.text(x.lines) === FILE], [false, ['Não existe, nada a excluir: Ninguém · todas as músicas', 'Não existe, nada a excluir: curva sumiu'], true], 'excluir o que não existe só avisa');
eq(bad(`curva n = ${Z}\nexcluir curva n`), "o texto tem erro, e nada foi salvo: o texto cria e exclui a curva 'n'", 'criar e excluir a mesma curva');
eq(bad('Trio Garoa | * | plano\nexcluir trio garoa | *'), 'o texto tem erro, e nada foi salvo: o texto troca e exclui a mesma regra: trio garoa · todas as músicas', 'trocar e excluir a mesma regra');
eq(bad('excluir Trio Garoa | * | plano'), 'o texto tem erro, e nada foi salvo: linha 1: para excluir uma regra, escreva: excluir Artista | Música (ou * no lugar da música)', 'excluir com três partes');
eq(bad('excluir curva plano'), "o texto tem erro, e nada foi salvo: linha 1: 'plano' é a música sem equalização e não pode ser excluída", 'plano não sai');
eq(bad('excluir tudo'), 'o texto tem erro, e nada foi salvo: linha 1: escreva: excluir curva nome, ou excluir Artista | Música', 'exclusão pela metade');
x = C.paste(F, 'excluir Trio Garoa | *\nexcluir Trio Garoa | Chuva\nexcluir Trio Garoa | Manhã de Sol');
eq(x.lines.some((l) => l.includes('Playlist Garoa')), true, 'um bloco com um comentário não está vazio: o título fica');
x = C.paste(F, 'excluir Maré Alta | *\nexcluir Maré Alta;Ana Lume | Farol');
eq([x.lines.some((l) => l.includes('Playlist Maré')), x.lines[x.lines.length - 1]], [false, F[9]], 'o título do bloco que ficou vazio sai');

/* ---------- trocar a curva de uma regra e o nome de uma curva ---------- */
x = C.repoint(F, 8, F[7], 'plano');
eq([x[7], x.length, F[7]], ['Trio Garoa | Chuva | plano', F.length, 'Trio Garoa | Chuva | voz'], 'trocar a curva de uma regra: na linha dela, sem mexer no texto que veio');
eq(C.repoint(F, 7, F[6], ' VOZ ')[6], 'Trio Garoa | * | voz', 'o * continua *');
eq(C.repoint(F, 8, F[7], 'linha-10-manha-de-sol')[7], 'Trio Garoa | Chuva | -7 -2 +1 0 0 0 0 0 0 0', 'curva escrita noutra regra: vão os valores, e não o nome que muda com a linha');
eq(
  [wrong(() => C.repoint(F, 8, 'outro texto', 'voz')), wrong(() => C.repoint(F, 3, F[2], 'voz')), wrong(() => C.repoint(F, 8, F[7], 'sumiu')), wrong(() => C.repoint(F, 99, '', 'voz'))],
  ['as curvas mudaram; confira a lista e tente de novo', 'essa linha não é uma regra', "a curva 'sumiu' não existe", 'as curvas mudaram; confira a lista e tente de novo'],
  'trocar a curva: a linha mudou, não é regra, a curva não existe',
);
x = C.rename(F, 'voz', 'voz-2');
eq([x[3], x[7], x[12]], ['curva voz-2 = 0 0 -1 0 +1 +2 +2 +1 0 0', 'Trio Garoa | Chuva | voz-2', 'Maré Alta ; Ana Lume | Farol | voz-2'], 'mudar o nome: na linha da curva e nas regras que a usam');
eq([x.filter((l, i) => l !== F[i]).length, C.parse(x).errors, C.rename(x, 'voz-2', 'voz').join('\n') === F.join('\n')], [3, [], true], 'mudar o nome: só essas linhas mudam, e dá para voltar');
x = C.rename(L('curva um = 1 1 1 1 1 1 1 1 1 1\ncurva um = 2 2 2 2 2 2 2 2 2 2\nSolo | um | um\nTrio | * | dois\n# um'), 'um', 'novo');
eq(x, ['curva novo = 1 1 1 1 1 1 1 1 1 1', 'curva novo = 2 2 2 2 2 2 2 2 2 2', 'Solo | um | novo', 'Trio | * | dois', '# um'], 'mudar o nome: curva escrita duas vezes; o resto do texto não muda');
eq(
  [wrong(() => C.rename(F, 'voz', 'rock')), wrong(() => C.rename(F, 'voz', 'plano')), wrong(() => C.rename(F, 'voz', 'Voz Nova')), wrong(() => C.rename(F, 'sumiu', 'x')), wrong(() => C.rename(F, 'linha-10-manha-de-sol', 'x'))],
  ["já existe uma curva chamada 'rock'", "já existe uma curva chamada 'plano'", 'nome inválido: use letras sem acento, números e hífen', "não achei a curva 'sumiu'", "não achei a curva 'linha-10-manha-de-sol'"],
  'mudar o nome: o que não dá',
);

/* ---------- exportar ---------- */
let e = C.exportText(F, 'Equalizações = 23/12');
eq(L(e), ['# ===== Equalizações - 23/12 =====', F[2], F[3], '', F[5], F[6], F[7], F[9], '', F[11], F[12], F[13]], 'só o que vale, com os títulos dos blocos e sem comentários');
eq([C.paste([], e).total, C.paste(F, e).changed], ['2 curvas novas, 5 músicas ou artistas novos', false], 'colado num vazio volta igual; no mesmo arquivo não muda nada');
const messy = [...F, '', '# ===== Soltas =====', 'linha quebrada', 'curva dupla = 1 1 1 1 1 1 1 1 1 1', 'curva dupla = 2 2 2 2 2 2 2 2 2 2', 'Solo | * | dupla', 'SOLO | * | rock', 'Sem | * | sumiu', 'Copia | * | linha-10-manha-de-sol'];
e = C.exportText(messy, 'x');
eq(L(e).slice(-4), ['# ===== Soltas =====', 'curva dupla = 2 2 2 2 2 2 2 2 2 2', 'Solo | * | dupla', 'Copia | * | -7 -2 +1 0 0 0 0 0 0 0'], 'sem linhas com erro nem repetidas; a curva de outra linha vai com os valores');
eq(C.parse(L(e)).errors, [], 'o texto exportado não tem erro');
eq(C.count(messy), { curves: 3, own: 2, rules: 8 }, 'contagem');

/* ---------- a conta dos filtros ---------- */
const near = (a, b, label, tol = 1e-4) => ok(Math.abs(a - b) < tol, `${label}: ${a} ≈ ${b}`);
// Valores calculados pelo programa de onde o formato veio.
const ref = [
  [[-4, -1, 1, 0, 1, 1, 0, -1, -3, 1], -1.5, { 20: -1.577, 31: -4.1465, 125: 0.7228, 1000: 1.134, 3000: -0.7106, 16000: 0.787, 20000: 0.1093 }],
  [C.BANDS.map(() => 15), -24, { 20: 7.7549, 31: 19.3672, 125: 23.4424, 1000: 23.6086, 3000: 18.3371, 16000: 16.7801, 20000: 3.2235 }],
  [[6, 4, 2, 0, -2, -2, 0, 2, 4, 6], -7, { 20: 2.5861, 31: 6.8077, 125: 2.8623, 1000: -2.2402, 3000: 1.3396, 16000: 6.2952, 20000: 0.9964 }],
  [C.BANDS.map(() => -3), 0, { 20: -1.3858, 31: -3.6895, 125: -4.3368, 1000: -4.3596, 3000: -3.462, 16000: -3.2514, 20000: -0.503 }],
];
for (const [g, pre, at] of ref) {
  eq(C.preamp(g), pre, `volume que desce antes dos filtros: ${C.fmtGains(g)}`);
  for (const f in at) near(C.response(g, +f), at[f], `resposta em ${f} Hz`);
}
eq([C.preamp(C.BANDS.map(() => 0)), C.preamp(C.BANDS.map(() => -3)), C.preamp(null)], [0, 0, 0], 'curva plana ou que só corta não mexe no volume');
// Comparar com e sem a curva: quanto ela deixa a música mais alta (js/som.js iguala as duas).
{
  const only = (hz) => C.THIRDS.map((f) => (Math.abs(Math.log2(f / hz)) < 0.1 ? 1 : 0));
  const g = [6, 4, 2, 0, -2, -2, 0, 2, 4, 6];
  for (const hz of [62.5, 1000, 8000]) near(C.loud(g, only(hz)), C.response(g, hz), `uma música só de ${hz} Hz muda o tanto que a curva muda ali`, 0.02);
  eq([C.loud(C.BANDS.map(() => 0)), C.loud(null), C.loud(g, C.THIRDS.map(() => 0))], [0, 0, 0], 'curva plana, ou silêncio: nada a igualar');
  ok(C.loud([0, 0, 0, 0, 0, 0, 0, 0, 0, 6]) < 0.3 && C.loud([0, 6, 6, 0, 0, 0, 0, 0, 0, 0]) > 1.5, 'numa música comum, os graves pesam mais no volume que o último agudo');
}
eq([C.isFlat(C.BANDS.map(() => 0)), C.isFlat([0, 0.5]), C.isFlat(null)], [true, false, true], 'curva plana');
eq([C.scale([2, -3, 0.5], 150), C.scale([2, -3, 0.5], 50), C.scale([2, -3, 0.5], 0)], [[3, -4.5, 0.75], [1, -1.5, 0.25], [0, 0, 0]], 'intensidade');

/* ---------- juntar com outro aparelho ---------- */
let clock = 1_700_000_000_000;
class Device {
  constructor(id, text) {
    this.id = id;
    this.lines = L(text);
    this.state = C.stamp(new Map(), this.lines, (clock += 60000), id);
  }
  set(lines) {
    this.lines = lines;
    this.state = C.stamp(this.state, lines, (clock += 60000), this.id);
  }
  paste(t) {
    this.set(C.paste(this.lines, t).lines);
  }
  // O estado passa pela rede como texto; o de cá recebe e junta.
  from(o) {
    const got = new Map(JSON.parse(JSON.stringify([...o.state])));
    const r = C.bring(this.lines, C.join(this.state, got), new Date(clock));
    this.lines = r.lines;
    this.state = r.state;
    this.last = r.list.map((i) => i.text);
    return r;
  }
  curve(a, t) {
    return curve(this.lines, a, t);
  }
}
const meet = (a, b) => (a.from(b), b.from(a), a.from(b));
const same = (a, b) => JSON.stringify([...C.items(a.lines)].map(([k, v]) => [k, C.itemValue(v.line)]).sort()) === JSON.stringify([...C.items(b.lines)].map(([k, v]) => [k, C.itemValue(v.line)]).sort());
{
  const a = new Device('a', FILE);
  const b = new Device('b', 'curva samba = 1 0 0 0 0 0 0 0 0 1\n\n# ===== Do celular =====\nRoda Viva | * | samba\n');
  meet(a, b);
  ok(same(a, b), 'primeira vez: os dois ficam com tudo');
  eq([a.curve('Roda Viva', 'x'), b.curve('Trio Garoa', 'Chuva'), b.curve('Trio Garoa', 'Manhã de Sol')], ['samba', 'voz', '-7 -2 +1 0 0 0 0 0 0 0'], '  e cada música tem a mesma curva nos dois');
  ok(b.lines.includes('# ===== Playlist Garoa =====') && b.lines.includes('# ===== Playlist Maré ====='), '  com os blocos de lá');
  eq([a.from(b).changed, b.from(a).changed], [false, false], '  juntar de novo não muda nada');
  a.set(C.drop(a.lines, C.dropCurve(a.lines, 'voz')));
  b.from(a);
  eq([b.last, b.curve('Trio Garoa', 'Chuva'), C.parse(b.lines).errors], [['Excluída: curva voz', 'Excluída junto: Trio Garoa · Chuva', 'Excluída junto: Maré Alta ; Ana Lume · Farol'], 'rock', []], 'curva excluída num aparelho sai do outro, com as regras dela');
  meet(a, b);
  ok(!C.parse(a.lines).curves.has('voz') && same(a, b), '  e não volta');
  b.paste('curva voz = 0 0 0 0 0 0 0 0 0 3\nSolo | * | voz');
  meet(a, b);
  eq(a.curve('Solo', 'x'), 'voz', 'feita de novo depois de excluída: vale');
}
{
  const a = new Device('a', FILE);
  const b = new Device('b', FILE);
  meet(a, b);
  a.paste('curva rock = -3 0 0 0 0 0 0 0 0 0');
  b.paste('curva rock = -5 0 0 0 0 0 0 0 0 0');
  meet(a, b);
  eq([a, b].map((x) => C.parse(x.lines).curves.get('rock')[0]), [-5, -5], 'a mesma curva mudada nos dois: vale a mudança mais nova');
  a.paste('Solo | Uma | rock');
  b.paste('Solo | Outra | voz');
  meet(b, a);
  eq([a.curve('Solo', 'Outra'), b.curve('Solo', 'Uma'), same(a, b)], ['voz', 'rock', true], 'mudanças em coisas diferentes: ficam as duas');
  // um exclui a curva; o outro, sem saber, faz uma regra com ela
  a.set(C.drop(a.lines, C.dropCurve(a.lines, 'voz')));
  b.paste('Banda Nova | * | voz');
  meet(a, b);
  meet(b, a);
  eq([C.parse(a.lines).errors, C.parse(b.lines).errors, a.curve('Banda Nova', 'x'), b.curve('Banda Nova', 'x'), same(a, b)], [[], [], '-', '-', true], 'regra nova com uma curva excluída no outro: sai, igual nos dois');
  // troca a curva de uma regra e exclui a antiga
  a.set(C.paste(a.lines, 'curva leve = 1 0 0 0 0 0 0 0 0 0\nTrio Garoa | * | leve\nSolo | Uma | leve\nexcluir curva rock').lines);
  b.from(a);
  eq([b.curve('Trio Garoa', 'x'), C.parse(b.lines).errors, b.last.filter((t) => /junto/.test(t))], ['leve', [], []], 'trocar a curva de uma regra e excluir a antiga chega inteiro ao outro');
  // relógio do outro adiantado: a mudança feita aqui, depois de ver a de lá, ainda vale
  clock += 86400000;
  b.paste('curva leve = 2 0 0 0 0 0 0 0 0 0');
  clock -= 86400000;
  a.from(b);
  a.paste('curva leve = 3 0 0 0 0 0 0 0 0 0');
  meet(b, a);
  eq(C.parse(b.lines).curves.get('leve')[0], 3, 'relógio adiantado no outro aparelho não prende a versão dele');
  // regra cuja curva ainda não chegou: espera, e não vira "excluída"
  const part = new Map(a.state);
  part.set('r\u0001x\u0001*', { on: true, t: clock + 1, by: 'b', line: 'X | * | futura', block: '' });
  const r = C.bring(a.lines, part, new Date(clock));
  eq([r.changed, r.state.has('r\u0001x\u0001*')], [false, false], 'regra sem a curva dela fica para quando a curva chegar');
}
{
  // Ao acaso: três aparelhos mudando coisas e se encontrando em qualquer ordem acabam iguais e sem erros.
  let seed = 11;
  const rnd = (n) => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  for (let round = 0; round < 60; round++) {
    const ds = ['a', 'b', 'c'].map((id) => new Device(id, rnd(2) ? FILE : ''));
    for (let i = 0; i < 25; i++) {
      const x = ds[rnd(3)];
      const act = rnd(6);
      const names = [...C.parse(x.lines).info].filter(([, it]) => !it.own).map(([n]) => n);
      const some = names.length ? names[rnd(names.length)] : 'plano';
      const who = ['Trio Garoa', 'Maré Alta', 'Solo', 'Banda'][rnd(4)];
      const song = ['*', 'Chuva', 'Farol', 'Lua'][rnd(4)];
      if (act === 0) x.paste(`curva ${['rock', 'voz', 'leve', 'samba'][rnd(4)]} = ${rnd(9)} 0 0 0 0 0 0 0 0 ${rnd(9)}`);
      else if (act === 1) x.paste(`# ===== Lista ${rnd(3)} =====\n${who} | ${song} | ${some}`);
      else if (act === 2 && names.length) x.set(C.drop(x.lines, C.dropCurve(x.lines, some)));
      else if (act === 3) x.set(C.choose(x.lines, who, song === '*' ? 'Chuva' : song, some, song === '*'));
      else if (act === 4) x.paste(`excluir ${who} | ${song}`);
      else x.from(ds[rnd(3)]);
    }
    for (let k = 0; k < 3; k++) for (const x of ds) for (const y of ds) if (x !== y) x.from(y);
    if (!same(ds[0], ds[1]) || !same(ds[1], ds[2])) eq([round, ds.map((x) => x.lines)], '', 'três aparelhos ao acaso acabam iguais');
    const er = ds.flatMap((x) => C.parse(x.lines).errors.filter((q) => !q.dup));
    if (er.length) eq([round, er], '', 'três aparelhos ao acaso: sem erros');
    for (const x of ds) if (x.from(ds[0]).changed) eq(round, '', 'três aparelhos ao acaso: estável');
  }
  ok(true, 'três aparelhos ao acaso, 60 vezes');
}

console.log(fails ? `${fails} falhas em ${checks} verificações` : `ok: ${checks} verificações`);
process.exit(fails ? 1 : 0);
