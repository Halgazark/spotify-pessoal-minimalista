// O equalizador, num Chromium de verdade: no computador (mouse e teclado) e num Android emulado (toques de
// verdade e o botão Voltar), ao mesmo tempo.
//
// Uso: node tests/equalizador.mjs      (CAPTURAS=pasta guarda fotos; precisa do Playwright, como o e2e.mjs)
//
// As músicas do teste são tons puros, criados na hora (uma tem dois tons): o volume que sai do app em cada frequência é medido e
// tem que ser o da conta (V.curvas.response). Confere as telas (js/equalizador-tela.js), o que é gravado
// (js/equalizador.js) e o som (js/som.js); o texto das curvas tem o teste dele (tests/curvas.test.mjs).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start, ok, PC, PHONE } from './navegador.mjs';

/* ---------- as músicas: um tom de volume conhecido (amplitude 0,25) por arquivo ---------- */
const RATE = 48000;
function wav(file, hz, secs, tags) {
  const frames = Object.entries(tags).map(([id, text]) => {
    const b = Buffer.from('\x03' + text, 'utf8');
    const head = Buffer.alloc(10);
    head.write(id, 0, 'latin1');
    head.writeUInt32BE(b.length, 4);
    return Buffer.concat([head, b]);
  });
  const size = frames.reduce((n, f) => n + f.length, 0);
  let tag = Buffer.concat([Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, (size >> 21) & 127, (size >> 14) & 127, (size >> 7) & 127, size & 127]), ...frames]);
  if (tag.length % 2) tag = Buffer.concat([tag, Buffer.alloc(1)]);
  const data = Buffer.alloc(secs * RATE * 4);
  for (let i = 0; i < secs * RATE; i++) {
    const v = Math.round((0.25 / hz.length) * 32767 * hz.reduce((sum, f) => sum + Math.sin((2 * Math.PI * f * i) / RATE), 0));
    data.writeInt16LE(v, i * 4);
    data.writeInt16LE(v, i * 4 + 2);
  }
  const chunk = (id, body) => {
    const h = Buffer.alloc(8);
    h.write(id, 0, 'latin1');
    h.writeUInt32LE(body.length, 4);
    return Buffer.concat([h, body]);
  };
  const fmt = Buffer.alloc(16);
  fmt.writeUInt16LE(1, 0);
  fmt.writeUInt16LE(2, 2);
  fmt.writeUInt32LE(RATE, 4);
  fmt.writeUInt32LE(RATE * 4, 8);
  fmt.writeUInt16LE(4, 12);
  fmt.writeUInt16LE(16, 14);
  fs.writeFileSync(file, chunk('RIFF', Buffer.concat([Buffer.from('WAVE'), chunk('fmt ', fmt), chunk('data', data), chunk('id3 ', tag)])));
}
const SONGS = [
  ['Garoa Fina', 'Trio Garoa', 62],
  ['Garoa Fina - Ao Vivo', 'Trio Garoa', 62],
  ['Maré Cheia', 'Maré Alta;Trio Garoa', 8000],
  ['Sem Regra', 'Banda Lume', 1000],
];
const HZ = Object.fromEntries(SONGS.map(([t, , f]) => [t, f]));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trilha-eq-'));
process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
SONGS.forEach(([title, artist, hz], i) => wav(path.join(dir, `${i + 1} ${title}.wav`), [hz], 45, { TIT2: title, TPE1: artist, TALB: 'Tons', TPE2: 'Trio Garoa', TRCK: String(i + 1) }));
// Um grave e um médio juntos, para comparar com e sem a curva.
const DUO = path.join(os.tmpdir(), path.basename(dir) + '-Dois Tons.wav');
process.on('exit', () => fs.rmSync(DUO, { force: true }));
wav(DUO, [62, 1000], 45, { TIT2: 'Dois Tons', TPE1: 'Banda Lume', TALB: 'Par', TRCK: '1' });

const TEXT = `# Curvas do teste
curva grave = +9 +7 +4 0 -2 -2 0 0 0 0
curva brilho = -3 -2 0 0 0 0 +2 +4 +6 +6
curva leve = +1 0 0 0 0 0 0 0 0 +1
Trio Garoa | Garoa Fina | grave
Maré Alta | * | brilho

# ===== De outra pessoa =====
Banda Que Não Existe | * | leve
`;

const t = await start();

/* ---------- o que os dois grupos usam ---------- */
async function open(label, dev, setup) {
  const g = await t.open(label, dev, async (ctx) => {
    await ctx.addInitScript(() => {
      // O que vai para o alto-falante passa também por um medidor.
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (to, ...rest) {
        if (to instanceof AudioDestinationNode && to.context instanceof AudioContext) connect.call(this, (window.__meter = new AnalyserNode(to.context, { fftSize: 16384, smoothingTimeConstant: 0 })));
        return connect.call(this, to, ...rest);
      };
      // Quantos dB o tom de frequência f está acima (ou abaixo) do que está no arquivo.
      window.__db = (f) => {
        const b = new Float32Array(16384);
        window.__meter.getFloatTimeDomainData(b);
        const w = (2 * Math.PI * f) / window.__meter.context.sampleRate;
        let re = 0;
        let im = 0;
        let sum = 0;
        for (let i = 0; i < b.length; i++) {
          const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / b.length);
          re += b[i] * h * Math.cos(w * i);
          im += b[i] * h * Math.sin(w * i);
          sum += h;
        }
        return 20 * Math.log10((2 * Math.hypot(re, im)) / sum / 0.25);
      };
    });
    if (setup) await setup(ctx);
  });
  const { p, js, until } = g;
  await p.setInputFiles('#in-files', fs.readdirSync(dir).map((f) => path.join(dir, f)));
  await until(() => [...V.lib.tracks.values()].filter((x) => x.album === 'Tons').length === 4 && !V.lib.importing, null, 'importar as músicas do teste', 20000);
  const id = (title) => js((title) => [...V.lib.tracks.values()].find((x) => x.title === title).id, title);
  const play = async (title) => {
    await js((title) => V.ui.playCtx('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Tons').id, { index: ['Garoa Fina', 'Garoa Fina - Ao Vivo', 'Maré Cheia', 'Sem Regra'].indexOf(title) }), title);
    await g.playing(title);
  };
  // O som que sai é o que a curva manda? want: a curva que devia estar tocando (null: o som do arquivo).
  const hears = async (want, why) => {
    const read = () =>
      js(
        ([hz, want]) => {
          const f = hz[V.lib.tracks.get(V.player.current).title];
          const g = want && V.curvas.scale(want, V.eq.pct);
          return { must: g ? V.curvas.response(g, f) + V.curvas.preamp(g) : 0, is: V.som.routed() ? window.__db(f) : 0 };
        },
        [HZ, want],
      );
    let r;
    for (let i = 0; i < 40; i++) {
      await p.waitForTimeout(100);
      r = await read();
      if (Math.abs(r.is - r.must) < 0.3) return;
    }
    throw new Error(`${why}: saiu ${r.is.toFixed(2)} dB, e devia ser ${r.must.toFixed(2)} dB`);
  };
  const text = () => js(() => V.eq.text());
  const gains = (name) => js((n) => V.eq.data.curves.get(n), name);
  const page = (tab) => js((tab) => (V.ui.go('inicio'), V.ui.go({ v: 'equalizador', tab })), tab);
  const dialogs = () => js(() => document.querySelectorAll('.dlg').length);
  const closed = (sel) => until((s) => !document.querySelector(s), sel, 'fechar ' + sel);
  // De onde vem a curva, ou que ela está fora (só uma das duas frases aparece; a outra guarda o lugar).
  const from = (at = '') => js((q) => (document.querySelector(q + ' .ez-from span:not(.off)') || document.querySelector(q + ' .ez-from')).textContent, at);
  return { ...g, id, play, hears, text, gains, page, dialogs, closed, from };
}
const CURVES = { grave: [9, 7, 4, 0, -2, -2, 0, 0, 0, 0], brilho: [-3, -2, 0, 0, 0, 0, 2, 4, 6, 6], leve: [1, 0, 0, 0, 0, 0, 0, 0, 0, 1] };

async function computador() {
  const g = await open('computador', PC);
  const { p, js, until, step, toast, hears, text } = g;
  const tile = (name) => p.locator(`.ez-tile[data-val="${name}"]`);
  const band = (i) => p.locator(`.ez-b[data-b="${i}"]`);

  await step('sem curvas, a tela convida a colar ou criar, e o som não passa pelo equalizador', async () => {
    await p.click('.side [data-nav="equalizador"]');
    await p.waitForSelector('#ez[data-none] [data-key="paste"]');
    await g.play('Garoa Fina');
    ok(!(await js(() => V.som.routed())), 'sem curvas, o som devia ir direto');
    ok(await p.locator('#np-eq').isHidden(), 'a etiqueta de "Tocando agora" devia estar escondida');
  });

  await step('colar: um texto com erro diz a linha; um certo mostra o que muda antes de aplicar', async () => {
    await p.click('#ez [data-key="paste"]');
    ok(await js(() => document.activeElement.matches('.ez-paste textarea')), 'no computador, a caixa devia vir com o foco');
    await p.fill('.ez-paste textarea', 'curva torta = 1 2 3');
    await p.click('.ez-paste [data-e="check"]');
    ok(/Linha 1/i.test(await p.textContent('.ez-err')), 'aviso: ' + (await p.textContent('.ez-err')));
    await p.fill('.ez-paste textarea', TEXT);
    await p.click('.ez-paste [data-e="check"]');
    const sum = await p.textContent('.ez-sum');
    ok(sum.includes('3 curvas novas') && sum.includes('3 músicas ou artistas novos'), 'resumo: ' + sum);
    ok((await p.locator('.ez-diff li').count()) === 6, 'a lista devia ter 6 itens');
    ok((await js(() => V.eq.lines.length)) === 0, 'conferir não podia gravar nada');
    await p.click('.ez-paste [data-e="apply"]');
    await toast('3 curvas novas');
    await p.waitForSelector('#ez [role="tablist"]');
    ok((await text()).includes('# ===== De outra pessoa ====='), 'o bloco devia vir junto');
  });

  await step('cada música toca com a curva dela, e quem não tem regra toca como no arquivo', async () => {
    await hears(CURVES.grave, 'a música que já tocava');
    ok((await p.textContent('#ez-now .ez-nm b')) === 'grave' && (await g.from()).includes('Escolhida para esta música'), 'a tela devia dizer de onde vem a curva');
    ok((await p.getAttribute('#b-eq', 'aria-label')) === 'Equalização: grave', 'o botão da barra: ' + (await p.getAttribute('#b-eq', 'aria-label')));
    await p.click('#b-next');
    await g.playing('Garoa Fina - Ao Vivo');
    await hears(CURVES.grave, 'a versão ao vivo usa a curva da música');
    await p.click('#b-next');
    await g.playing('Maré Cheia');
    await hears(CURVES.brilho, 'a curva do artista');
    ok((await g.from()).includes('Escolhida para todas de Maré Alta'), 'de onde vem: ' + (await g.from()));
    await p.click('#b-next');
    await g.playing('Sem Regra');
    await hears(null, 'sem regra');
    ok((await g.from()) === 'Nenhuma curva escolhida para esta música', 'sem regra: ' + (await g.from()));
  });

  await step('a tecla E desliga e liga; a intensidade suaviza e exagera', async () => {
    await g.play('Garoa Fina');
    await p.locator('#ez h1').click();
    await p.keyboard.press('e');
    await toast('Equalizador desligado');
    await hears(null, 'desligado');
    ok(await p.locator('.ez-off [data-key="on"]').isVisible(), 'a tela devia oferecer ligar');
    await p.keyboard.press('e');
    await toast('Equalizador ligado: grave');
    await hears(CURVES.grave, 'ligado de novo');
    for (const pct of ['50', '150', '100']) {
      await p.fill('#ez-pct', pct);
      await until((x) => V.eq.pct === +x && document.querySelector('#ez-pct-n').textContent === x + '%', pct, 'a intensidade ' + pct);
      await hears(CURVES.grave, `com ${pct}%`);
    }
    await p.click('[data-key="pct"][data-val="-5"]');
    ok((await js(() => V.eq.pct)) === 95, 'o − devia tirar 5');
    await p.click('[data-key="pct"][data-val="5"]');
  });

  await step('tocar numa curva deixa ouvir sem salvar; sair da tela volta à de antes', async () => {
    const before = await text();
    await tile('brilho').click();
    await hears(CURVES.brilho, 'a curva tocada');
    ok((await g.from()).startsWith('Ouvindo, sem salvar ainda'), 'o aviso: ' + (await g.from()));
    ok((await text()) === before, 'ainda não podia gravar');
    ok(await js(() => document.activeElement.dataset.val === 'brilho'), 'o foco devia ficar na curva tocada');
    await tile('grave').click();
    await hears(CURVES.grave, 'tocar na que já vale desfaz a escolha');
    ok(!(await p.locator('.ez-use.on').count()), 'nada para salvar');
    await tile('leve').click();
    await js(() => V.ui.go('inicio'));
    await hears(CURVES.grave, 'depois de sair da tela');
    ok((await text()) === before, 'sair não podia gravar');
  });

  await step('“Só esta música” e “Todas deste artista” gravam a escolha, e Desfazer volta atrás', async () => {
    await g.page('agora');
    const before = await text();
    await tile('leve').click();
    await p.click('.ez-use [data-key="song"]');
    await toast('“Garoa Fina” usa “leve”');
    ok((await text()).includes('Trio Garoa | Garoa Fina | leve'), 'a regra devia ser trocada na linha dela');
    await hears(CURVES.leve, 'a curva escolhida');
    await p.click('#toasts .toast .link, #toasts .toast button:has-text("Desfazer")');
    await toast('Desfeito');
    ok((await text()) === before, 'Desfazer devia voltar ao texto de antes');
    await hears(CURVES.grave, 'depois de desfazer');
    // com uma curva só da música, a do artista não muda o que toca agora: a tela avisa
    await tile('brilho').click();
    await p.click('.ez-use [data-key="all"]');
    await toast('Todas de Trio Garoa usam “brilho”. Esta música continua com a curva dela.');
    await hears(CURVES.grave, 'a da música vale mais que a do artista');
    ok((await p.textContent('#ez-pick .ez-foot')).includes('Voltar para a do artista: brilho'), 'o rodapé: ' + (await p.textContent('#ez-pick .ez-foot')));
    await p.click('#ez-pick [data-key="unrule"]');
    await hears(CURVES.brilho, 'sem a regra da música, vale a do artista');
    ok(await p.locator('.ez-use [data-key="all"][aria-pressed="true"]').count(), 'a opção que vale devia vir marcada');
    await js((x) => V.eq.commit(V.curvas.lines(x), 'arquivo'), before);
  });

  await step('música de dois artistas: pergunta em qual deles usar', async () => {
    await g.play('Maré Cheia');
    await tile('grave').click();
    ok((await p.textContent('.ez-use [data-key="all"]')).trim() === 'Todas de um artista…', 'o botão: ' + (await p.textContent('.ez-use [data-key="all"]')));
    await p.click('.ez-use [data-key="all"]');
    await g.menu('Trio Garoa');
    await toast('Todas de Trio Garoa usam “grave”');
    ok((await text()).includes('Trio Garoa | * | grave'), 'a regra do segundo artista:\n' + (await text()));
    await js((x) => V.eq.commit(V.curvas.lines(x), 'arquivo'), TEXT);
  });

  await step('editor: arrastar, − e +, segurar, teclado, desfazer e zerar, ouvindo a cada passo', async () => {
    await g.play('Garoa Fina');
    await p.click('#ez-now [data-key="edit"]');
    await p.waitForSelector('.dlg.ez-ed');
    ok(await p.locator('[data-e="save"]').isDisabled(), 'sem mudança, nada para salvar');
    ok((await p.getAttribute('[data-e="hear"]', 'aria-checked')) === 'true', 'com música tocando, devia vir ouvindo');
    await band(1).locator('[data-e="less"]').click();
    ok((await band(1).locator('output').textContent()) === '+6,5', 'o − tira meio: ' + (await band(1).locator('output').textContent()));
    await hears([9, 6.5, 4, 0, -2, -2, 0, 0, 0, 0], 'o ajuste, na hora');
    // arrastar o controle em pé: de baixo para cima aumenta
    const box = await band(1).locator('input').boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height * 0.3);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height * 0.8, { steps: 6 });
    await p.mouse.up();
    const low = await js(() => +document.querySelector('.ez-b[data-b="1"] input').value);
    ok(low < -5 && low > -13, 'arrastado para baixo: ' + low);
    await p.click('[data-e="undo"]');
    ok((await band(1).locator('output').textContent()) === '+6,5', 'Desfazer volta o arrasto inteiro de uma vez');
    // segurar o + repete até soltar
    const plus = await band(9).locator('[data-e="more"]').boundingBox();
    await p.mouse.move(plus.x + plus.width / 2, plus.y + plus.height / 2);
    await p.mouse.down();
    await p.waitForTimeout(1100);
    await p.mouse.up();
    const held = await js(() => +document.querySelector('.ez-b[data-b="9"] input').value);
    await p.waitForTimeout(250);
    ok(held >= 2 && held === (await js(() => +document.querySelector('.ez-b[data-b="9"] input').value)), 'segurar o +: ' + held);
    // teclado
    await band(5).locator('input').focus();
    for (const [key, want] of [['ArrowUp', -1.5], ['ArrowLeft', -2], ['PageUp', 1], ['Home', -15], ['End', 15], ['0', 0]]) {
      await p.keyboard.press(key);
      const v = await js(() => +document.querySelector('.ez-b[data-b="5"] input').value);
      ok(v === want, `tecla ${key}: ${v}, e devia ser ${want}`);
    }
    ok(await band(5).locator('input').evaluate((el) => el.getAttribute('aria-valuetext') === '0' && document.getElementById(el.getAttribute('aria-labelledby')).textContent === '1 kHz'), 'o controle devia dizer a faixa e o valor');
    await p.click('[data-e="zero"]');
    ok(await js(() => [...document.querySelectorAll('.ez-b input')].every((x) => +x.value === 0)), 'Zerar');
    await hears([0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'tudo no zero');
    await p.keyboard.press('Control+z');
    ok((await js(() => +document.querySelector('.ez-b[data-b="0"] input').value)) === 9, 'Ctrl+Z desfaz o Zerar');
  });

  await step('editor aberto com a música pausada: o som volta ao da música, e não fica no da curva que se experimentava', async () => {
    const saved = await js(() => [...document.querySelectorAll('.ez-b input')].map((x) => +x.value));
    await js(() => V.ui.closeDialogs());
    ok(saved.length === 10, 'o editor da etapa anterior devia estar aberto');
    await p.click('#b-play');
    await until(() => !V.player.isPlaying(), null, 'pausar');
    await js(() => void V.eqTela.open('t:' + V.player.current));
    await p.click('.ez-win .ez-tile[data-val="brilho"]');
    ok(await js(() => !!V.eq.trying), 'tocar numa curva devia experimentá-la');
    await p.click('.ez-win [data-key="new"]');
    await p.waitForSelector('.dlg.ez-ed');
    const r = await js(() => ({ hear: document.querySelector('[data-e="hear"]').getAttribute('aria-checked'), trying: V.eq.trying }));
    ok(r.hear === 'false' && !r.trying, 'com “Ouvir” desligado, a curva experimentada continuava valendo: ' + JSON.stringify(r));
    // Ao voltar para a janela, a escolha que estava pendente continua lá.
    await p.click('[data-e="close"]');
    await g.closed('.ez-ed');
    ok(await js(() => !!V.eq.trying && document.querySelector('.ez-win .ez-tile[data-val="brilho"]').getAttribute('aria-pressed') === 'true'), 'a escolha da janela devia voltar');
    await js(() => V.ui.closeDialogs());
    await p.click('#b-play');
    await g.playing('Garoa Fina');
    await p.click('#ez-now [data-key="edit"]');
    await p.waitForSelector('.dlg.ez-ed');
    ok((await p.getByRole('banner').count()) === 1, 'para um leitor de tela, o alto do editor parecia o alto da página');
    await band(1).locator('[data-e="less"]').click(); // com uma mudança, para a próxima etapa
  });

  await step('editor: sair com mudanças pergunta; Descartar devolve o som', async () => {
    await p.keyboard.press('Escape');
    await p.waitForSelector('text=Salvar as mudanças?');
    await p.keyboard.press('Escape');
    ok((await g.dialogs()) === 1, 'Esc na pergunta volta ao editor');
    await p.mouse.click(8, 400); // fora da janela
    await p.waitForSelector('text=Salvar as mudanças?');
    await p.click('.dlg >> text=Continuar editando');
    ok((await g.dialogs()) === 1, 'Continuar editando volta ao editor');
    await p.click('[data-e="close"]');
    await p.click('.dlg >> text=Descartar');
    await g.closed('.ez-ed');
    ok(JSON.stringify(await g.gains('grave')) === JSON.stringify(CURVES.grave), 'descartar não podia mudar a curva');
    await hears(CURVES.grave, 'depois de descartar');
    ok(await js(() => document.activeElement.dataset.key === 'edit'), 'o foco devia voltar para o botão do editor');
  });

  await step('editor: salvar muda a curva em todas as músicas que a usam', async () => {
    await p.click('#ez-now [data-key="edit"]');
    await band(0).locator('[data-e="less"]').click();
    await p.click('[data-e="save"]');
    await toast('Curva “grave” salva');
    await g.closed('.ez-ed');
    ok((await text()).includes('curva grave = +8.5 +7 +4 0 -2 -2 0 0 0 0'), 'o texto:\n' + (await text()));
    await hears([8.5, 7, 4, 0, -2, -2, 0, 0, 0, 0], 'a curva salva');
  });

  await step('curva nova: o nome vira simples, não repete, e já sai valendo onde a pessoa disse', async () => {
    await g.play('Sem Regra');
    await p.click('.ez-tile[data-key="new"]');
    await p.waitForSelector('.dlg.ez-ed');
    await band(5).locator('input').focus();
    await p.keyboard.press('PageUp');
    await p.click('[data-e="save"]');
    await p.fill('#ez-name', 'Grave');
    ok((await p.textContent('#ez-name-h')).includes('Já existe uma curva chamada “grave”'), 'nome repetido: ' + (await p.textContent('#ez-name-h')));
    ok(await p.locator('.ez-ask .btn.primary').isDisabled(), 'nome repetido não podia salvar');
    await p.fill('#ez-name', 'Voz da Manhã!');
    ok((await p.textContent('#ez-name-h')) === 'Vai se chamar voz-da-manha.', 'o nome final: ' + (await p.textContent('#ez-name-h')));
    ok((await p.textContent('.ez-places [aria-pressed="true"]')) === 'Só em “Sem Regra”', 'o lugar sugerido: ' + (await p.textContent('.ez-places [aria-pressed="true"]')));
    await p.click('.ez-places >> text=Em todas de Banda Lume');
    await p.click('.ez-ask .btn.primary');
    await toast('Curva “voz-da-manha” criada, em todas de Banda Lume');
    await g.closed('.dlg');
    ok((await text()).includes('Banda Lume | * | voz-da-manha'), 'a regra:\n' + (await text()));
    await hears([0, 0, 0, 0, 0, 3, 0, 0, 0, 0], 'a curva nova');
  });

  await step('a curva mudou por fora com o editor aberto: não passa por cima, oferece salvar como nova', async () => {
    await js(() => void V.eqTela.edit({ name: 'leve' }));
    await band(0).locator('[data-e="more"]').click();
    await js(() => V.eq.commit(V.eq.lines.map((l) => (l.startsWith('curva leve') ? 'curva leve = 0 0 0 0 0 0 0 0 0 +2' : l)), 'aparelho'));
    await p.click('[data-e="save"]');
    await p.waitForSelector('.ez-ask');
    ok((await text()).includes('curva leve = 0 0 0 0 0 0 0 0 0 +2'), 'a mudança de fora devia continuar');
    await p.fill('#ez-name', 'leve-2');
    ok((await p.textContent('.ez-places [aria-pressed="true"]')) === 'Em nenhuma por enquanto', 'cópia de uma curva: por padrão, só cria');
    await p.keyboard.press('Enter');
    await toast('Curva “leve-2” criada');
    await g.closed('.dlg');
    ok((await text()).includes('curva leve-2 = +1.5 0 0 0 0 0 0 0 0 +1'), 'a curva nova:\n' + (await text()));
  });

  await step('aba Curvas: busca, mudar o nome, trocar a curva de uma regra e excluir', async () => {
    await p.click('#ez-t-curvas');
    ok((await p.locator('.ez-card').count()) === 5 && (await p.locator('#ez-rules .ez-row').count()) === 4, 'curvas e regras na tela');
    await p.fill('#ez-q', 'maré');
    await until(() => document.querySelectorAll('#ez-rules .ez-row').length === 1 && !document.querySelector('.ez-card'), null, 'a busca achar só a regra de Maré Alta');
    await p.fill('#ez-q', '');
    await until(() => document.querySelectorAll('.ez-card').length === 5, null, 'limpar a busca');
    // mudar o nome leva as regras junto
    await p.click('[data-key="curve"][data-val="brilho"]');
    await g.menu('Mudar o nome');
    await p.fill('#ez-name', 'cintilante');
    await p.keyboard.press('Enter');
    await toast('agora se chama “cintilante”');
    ok((await text()).includes('Maré Alta | * | cintilante') && !(await text()).includes('brilho'), 'o nome novo, na curva e na regra:\n' + (await text()));
    // trocar a curva de uma regra, no submenu
    await p.locator('#ez-rules .ez-row', { hasText: 'Maré Alta' }).click();
    await g.menu('Trocar a curva');
    await g.menu('leve-2');
    await toast('Todas de Maré Alta: “leve-2”');
    ok((await text()).includes('Maré Alta | * | leve-2'), 'a regra trocada');
    // excluir uma curva em uso diz o que sai junto
    await p.click('[data-key="curve"][data-val="grave"]');
    await g.menu('Excluir');
    ok((await p.textContent('.dlg')).includes('Esta regra usa a curva e também sai') && (await p.textContent('.ez-uses')).includes('Garoa Fina'), 'a pergunta: ' + (await p.textContent('.dlg')));
    await p.click('.dlg >> text=Cancelar');
    ok((await text()).includes('curva grave'), 'cancelar não podia excluir');
    await p.click('[data-key="curve"][data-val="grave"]');
    await g.menu('Excluir');
    await p.click('.dlg .btn.danger');
    await toast('Curva “grave” excluída');
    ok(!(await text()).includes('grave'), 'a curva e a regra saem juntas:\n' + (await text()));
    await p.locator('#ez-rules .ez-row', { hasText: 'Banda Lume' }).click();
    await g.menu('Excluir');
    await p.click('.dlg .btn.danger');
    await toast('Regra excluída');
    ok(!(await text()).includes('Banda Lume') && (await text()).includes('voz-da-manha'), 'só a regra sai:\n' + (await text()));
  });

  await step('aba Curvas: as próprias (os valores escritos na regra de uma música) são contadas, e um toque mostra só elas', async () => {
    const own = ['curva calma = 0 0 0 0 0 -1 -2 -3 -4 -4', 'curva rock = +4 +3 +1 0 -1 0 +1 +2 +3 +3', 'Trio Garoa | Garoa Fina | -1 0 0 0 0 0 0 0 0 +1', 'Maré Alta | * | +2 0 0 0 0 0 0 0 0 -1', 'Banda Lume | Voz | calma'];
    await js((x) => V.eq.commit(V.curvas.lines(x), 'arquivo'), own.join('\n'));
    await p.click('#ez-t-curvas');
    const head = () => js(() => document.querySelector('#ez-cards .ez-h').innerText.replace(/\s+/g, ' ').trim());
    const cards = () => js(() => [...document.querySelectorAll('.ez-card')].map((c) => c.querySelector('b').textContent + ' / ' + c.querySelector('b + span').textContent).join(' | '));
    ok((await head()) === 'Curvas com nome 2 2 curvas próprias', 'a conta: ' + (await head()));
    // A busca por "própria" acha as regras delas, sem trocar de lista.
    await p.fill('#ez-q', 'própria');
    await until(() => document.querySelectorAll('#ez-rules .ez-row').length === 2, null, 'a busca por “própria” achar as duas regras');
    await p.fill('#ez-q', '');
    await until(() => document.querySelectorAll('.ez-card').length === 2, null, 'limpar a busca');
    await p.click('[data-key="kind"]');
    ok((await head()) === 'Curvas próprias 2 2 curvas com nome' && (await cards()) === 'Garoa Fina / Trio Garoa | Maré Alta / todas as músicas', (await head()) + ' → ' + (await cards()));
    ok(!(await p.locator('#ez-rules .ez-row').count()) && (await js(() => document.activeElement.dataset.key === 'kind')), 'só elas na tela, e o foco no mesmo botão');
    await p.fill('#ez-q', 'mare');
    await until(() => document.querySelectorAll('.ez-card').length === 1, null, 'a busca procurar nelas');
    ok((await head()).startsWith('Curvas próprias 1 de 2'), 'a conta da busca: ' + (await head()));
    await p.fill('#ez-q', 'xyz');
    await until(() => /Nada encontrado para “xyz”/.test(document.querySelector('#ez-cards').textContent), null, 'dizer que não achou');
    await p.fill('#ez-q', '');
    // O cartão edita a curva daquela música; a última que sai devolve a lista das com nome.
    await p.locator('.ez-card .ez-go').first().click();
    await p.waitForSelector('.ez-ed');
    ok((await p.textContent('.ez-ed')).includes('Garoa Fina'), 'o editor da curva de Garoa Fina');
    await p.keyboard.press('Escape');
    await g.closed('.dlg');
    await js((x) => V.eq.commit(V.curvas.lines(x), 'arquivo'), [...own.slice(0, 2), own[4]].join('\n'));
    await until(() => document.querySelector('#ez-cards .ez-h').innerText.replace(/\s+/g, ' ').trim() === 'Curvas com nome 2', null, 'sem próprias, voltar às com nome');
    await js((x) => V.eq.commit(V.curvas.lines(x), 'arquivo'), own.join('\n'));
    await p.click('#ez-t-arquivo');
    ok((await p.textContent('#ez-file')).includes('2 curvas com nome, 2 próprias e 3 regras'), 'a conta na aba Arquivo');
  });

  await step('músicas chegando com a tela aberta: a busca, a ajuda e o controle na mão continuam como estavam', async () => {
    await js((x) => V.eq.commit(V.curvas.lines(x), 'arquivo'), TEXT);
    // O que chega sozinho (uma música de outro aparelho, uma capa) avisa as telas, que se redesenham um instante depois.
    const arrives = async (what) => (await js((what) => V.emit(what), what), await p.waitForTimeout(450));
    await p.click('#ez-t-curvas');
    await p.click('#ez-q');
    await p.keyboard.type('ga');
    await arrives('library');
    await p.keyboard.type('roa');
    ok((await p.inputValue('#ez-q')) === 'garoa', 'o cursor saiu do lugar no meio da busca: ' + (await p.inputValue('#ez-q')));
    await p.fill('#ez-q', '');
    await p.click('#ez-t-arquivo');
    await p.click('#ez-file summary');
    await arrives('library');
    ok(await js(() => document.querySelector('#ez-file details').open), 'a ajuda se fechou sozinha');
    await p.click('#ez-file summary');
    await p.click('#ez-t-agora');
    await js(() => document.querySelectorAll('#toasts .toast').forEach((x) => x.remove())); // um aviso ficaria por cima do controle
    await p.locator('#ez-pct').scrollIntoViewIfNeeded();
    await p.waitForTimeout(250);
    const r = await p.locator('#ez-pct').boundingBox();
    const y = r.y + r.height / 2;
    for (const what of ['library', 'art']) {
      await js(() => V.eq.setPct(100));
      await p.mouse.move(r.x + r.width * 0.66, y);
      await p.mouse.down();
      await p.mouse.move(r.x + r.width * 0.5, y, { steps: 4 });
      await arrives(what);
      await p.mouse.move(r.x + r.width * 0.2, y, { steps: 6 });
      await p.mouse.up();
      const pct = await js(() => V.eq.pct);
      ok(pct > 20 && pct < 40, `a intensidade soltou da mão no meio do arrasto (${what}): ${pct}%`);
    }
    await js(() => V.eq.setPct(100));
  });

  await step('aba Arquivo: Espaço em “Como escrever o texto” abre a ajuda, e não mexe na música', async () => {
    await p.click('#ez-t-arquivo');
    // Pelo teclado: só o foco que chega com Tab faz do Espaço o "apertar" (depois do mouse, ele pausa a música).
    for (let i = 0; i < 40 && !(await js(() => document.activeElement.matches('#ez-file summary'))); i++) await p.keyboard.press('Tab');
    const on = await js(() => V.player.isPlaying());
    for (const open of [true, false]) {
      await p.keyboard.press(' ');
      await p.waitForTimeout(150);
      const now = await js(() => ({ open: document.querySelector('#ez-file details').open, on: V.player.isPlaying() }));
      ok(now.open === open && now.on === on, `Espaço: ${JSON.stringify(now)}, e devia ser ${JSON.stringify({ open, on })}`);
    }
  });

  await step('aba Arquivo: o texto exportado, colado num aparelho vazio, dá as mesmas curvas', async () => {
    await js((x) => V.eq.commit(V.curvas.lines(x), 'arquivo'), TEXT);
    await p.click('#ez-t-arquivo');
    const [file] = await Promise.all([p.waitForEvent('download'), p.click('[data-key="save"]')]);
    ok(/^trilha-equalizacoes-\d{4}-\d\d-\d\d\.txt$/.test(file.suggestedFilename()), 'o nome do arquivo: ' + file.suggestedFilename());
    const out = fs.readFileSync(await file.path(), 'utf8');
    const same = await js((out) => {
      const say = (lines) => [...V.lib.tracks.values()].map((t) => JSON.stringify((V.curvas.pick(V.curvas.parse(lines).rules, V.eq.namesOf(t), t.title) || {}).curve)).join();
      return say(V.curvas.paste([], out).lines) === say(V.eq.lines);
    }, out);
    ok(same && out.includes('Maré Alta | * | brilho'), 'o arquivo:\n' + out);
    await toast('Download pedido ao navegador');
  });

  await step('o backup da Trilha leva as curvas e, restaurado, junta com as que já existem', async () => {
    const [file] = await Promise.all([p.waitForEvent('download'), js(() => void V.plat.exportBackup())]);
    const json = JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
    ok(json.eq === TEXT, 'as curvas no backup: ' + JSON.stringify(json.eq));
    const back = async (eq) => {
      await p.setInputFiles('#in-backup', { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...json, eq })) });
      await toast('Backup restaurado');
      const said = await p.locator('#toasts .toast', { hasText: 'Backup restaurado' }).last().textContent();
      await js(() => document.querySelectorAll('#toasts .toast').forEach((x) => x.remove()));
      return said;
    };
    ok(!/curvas/.test(await back(json.eq)), 'igual ao que já está: nada a contar');
    ok(!/curvas/.test(await back(undefined)) && !/curvas/.test(await back({ x: 1 })), 'um backup de antes, sem curvas, ou estragado, não mexe nelas');
    await js(() => V.eq.commit(V.curvas.lines('curva grave = +1 0 0 0 0 0 0 0 0 0\nBanda Lume | * | grave'), 'arquivo'));
    ok(/ e as curvas do equalizador/.test(await back(json.eq)), 'devia contar que vieram');
    const now = await js(() => ({ g: V.eq.data.curves.get('grave')[0], r: V.eq.data.rules.length }));
    ok(now.g === 9 && now.r === 4, 'vale o do backup, e a regra que só existe aqui fica: ' + JSON.stringify(now));
    await js((x) => V.eq.commit(V.curvas.lines(x), 'arquivo'), TEXT);
  });

  await step('um arquivo que começa com uma linha em branco abre inteiro, e fechar sem mexer não pergunta nada', async () => {
    const was = await text();
    await js((x) => V.eq.commit(V.curvas.lines('\n\n' + x), 'arquivo'), was);
    await p.click('[data-key="file"]');
    await p.waitForSelector('.ez-text textarea');
    ok((await p.inputValue('.ez-text textarea')) === (await text()), 'o texto na caixa não é o do arquivo: ' + JSON.stringify((await p.inputValue('.ez-text textarea')).slice(0, 30)));
    await p.keyboard.press('Escape');
    await g.closed('.dlg');
    await js((x) => V.eq.commit(V.curvas.lines(x), 'arquivo'), was);
  });

  await step('editar o arquivo inteiro: com erro não salva e leva até a linha', async () => {
    await p.click('[data-key="file"]');
    await p.fill('.ez-text textarea', TEXT.replace('Maré Alta | * | brilho', 'Maré Alta | * | curva-que-nao-ha'));
    await p.click('.ez-text [data-e="save"]');
    await p.click('.ez-errs .link');
    ok((await js(() => { const a = document.querySelector('.ez-text textarea'); return a.value.slice(a.selectionStart, a.selectionEnd); })) === 'Maré Alta | * | curva-que-nao-ha', 'devia selecionar a linha com problema');
    await p.keyboard.press('Escape');
    await p.click('.dlg >> text=Continuar editando');
    await p.fill('.ez-text textarea', TEXT + 'Banda Lume | * | -1 -1 -1 0 0 0 0 0 0 0\n');
    await p.click('.ez-text [data-e="save"]');
    await toast('Download pedido ao navegador');
    await g.closed('.dlg');
    ok((await js(() => V.eq.data.rules.length)) === 4, 'a regra escrita à mão devia valer');
  });

  await step('restaurar uma cópia anterior e apagar todas', async () => {
    await p.click('[data-key="copies"]');
    ok((await p.locator('.dlg .choice').count()) === 10, 'as 10 últimas cópias');
    await p.locator('.dlg .choice').first().click();
    ok((await p.inputValue('.dlg textarea')) === TEXT.trimEnd() + '\n' || (await p.inputValue('.dlg textarea')) === TEXT, 'o texto da cópia:\n' + (await p.inputValue('.dlg textarea')));
    await p.click('.dlg .btn.primary');
    await toast('Cópia restaurada');
    ok((await js(() => V.eq.data.rules.length)) === 3, 'as regras de antes');
    await p.click('[data-key="wipe"]');
    await p.click('.dlg .btn.danger');
    await toast('Todas as curvas foram apagadas');
    await p.waitForSelector('#ez[data-none]');
    await p.click('#toasts .toast button:has-text("Desfazer")');
    await p.waitForSelector('#ez [role="tablist"]');
    ok((await text()).includes('curva grave'), 'Desfazer devolve tudo');
  });

  await step('menu da música, do artista e detalhes; recarregar guarda tudo', async () => {
    await g.play('Garoa Fina');
    await js(() => V.ui.go({ v: 'album', id: [...V.lib.albums.values()].find((a) => a.title === 'Tons').id }));
    await p.locator('#tracklist .tr, .tl .tr').nth(3).click({ button: 'right' });
    await g.menu('Equalização…');
    await p.waitForSelector('.ez-win');
    ok((await p.textContent('.ez-win .ez-who b')) === 'Sem Regra', 'a janela é da música do menu, não da que toca');
    await p.click('.ez-win .ez-tile[data-val="brilho"]');
    ok(!(await js(() => V.eq.trying)), 'a música que toca é outra: nada para ouvir');
    await p.click('.ez-win [data-key="song"]');
    await toast('“Sem Regra” usa “brilho”');
    await g.closed('.dlg');
    await hears(CURVES.grave, 'a música que toca continua com a dela');
    await p.locator('#tracklist .tr, .tl .tr').nth(0).click({ button: 'right' });
    await g.menu('Detalhes do arquivo');
    ok((await p.textContent('.dlg')).includes('grave (escolhida para esta música)'), 'os detalhes dizem a curva: ' + (await p.textContent('.dlg')));
    await p.keyboard.press('Escape');
    await js(() => V.ui.go({ v: 'artista', id: V.lib.tracks.get(V.player.current).artistIds?.[0] || [...V.lib.artists.values()].find((a) => a.name === 'Trio Garoa').id }));
    await js(() => void V.eqTela.open('a:Trio Garoa'));
    await p.waitForSelector('.ez-win');
    ok(!(await p.locator('.ez-win [data-key="song"]').count()), 'num artista não há “Só esta música”');
    await p.click('.ez-win .ez-tile[data-val="leve"]');
    await p.click('.ez-win [data-key="all"]');
    await toast('Todas de Trio Garoa usam “leve”');
    await g.closed('.dlg');
    await js(() => void V.eqTela.open('a:Trio Garoa'));
    await p.click('.ez-win [data-key="page"]');
    await p.waitForSelector('#ez');
    await js(() => V.eq.setPct(80));
    const before = await text();
    await p.waitForTimeout(500);
    await js(() => V.player.flush());
    await p.reload();
    await p.waitForSelector('html.ready');
    ok((await text()) === before && (await js(() => V.eq.pct === 80 && V.eq.on)), 'as curvas e a intensidade depois de recarregar');
    await p.click('#b-play');
    await g.playing('Garoa Fina');
    await hears(CURVES.grave, 'a primeira música depois de recarregar');
  });

  await step('uma cópia estragada na lista não impede de restaurar as outras', async () => {
    const good = await js(async () => {
      const list = await V.store.kv('eq:copias', []);
      await V.store.setKv('eq:copias', [null, { at: 1 }, ...list, 'x']);
      return list.length;
    });
    ok(good > 0, 'devia haver cópias guardadas');
    await p.reload();
    await p.waitForSelector('html.ready');
    await g.page('arquivo');
    await p.click('[data-key="copies"]');
    await p.waitForSelector('.dlg .choice', { timeout: 3000 });
    ok((await p.locator('.dlg .choice').count()) === good, `as ${good} cópias boas: ` + (await p.locator('.dlg .choice').count()));
    await p.keyboard.press('Escape');
  });
}

async function celular() {
  const g = await open('celular', PHONE, (ctx) => ctx.grantPermissions(['clipboard-read', 'clipboard-write']));
  const { p, js, until, step, toast, hears, text, back } = g;
  // O meio do elemento está mesmo à vista e sem nada por cima?
  const seen = (sel) => js((s) => { const el = document.querySelector(s); const r = el.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!at && el.contains(at) && r.bottom <= innerHeight + 1; }, sel);

  await step('em Ajustes, o caminho para o equalizador; colar com um toque o que foi copiado', async () => {
    await g.play('Garoa Fina');
    await p.locator('.nav-b [data-nav="ajustes"], #nav-b [data-nav="ajustes"], [data-nav="ajustes"]:visible').first().tap();
    await p.locator('.ez-link').tap();
    await p.waitForSelector('#ez[data-none]');
    await js((x) => navigator.clipboard.writeText(x), TEXT);
    await p.locator('#ez [data-key="paste"]').tap();
    ok(await js(() => document.activeElement.dataset.e === 'clip'), 'no celular, o teclado não podia abrir sozinho');
    await p.locator('[data-e="clip"]').tap();
    await p.waitForSelector('.ez-diff li');
    await p.locator('[data-e="apply"]').tap();
    await toast('3 curvas novas');
    await hears(CURVES.grave, 'a música que toca');
  });

  await step('em "Tocando agora", a etiqueta mostra a curva e abre a janela, com os botões sempre à vista', async () => {
    await js(() => V.ui.openNp());
    await p.waitForTimeout(400);
    ok((await p.textContent('#np-eq')).trim() === 'grave', 'a etiqueta: ' + (await p.textContent('#np-eq')));
    await p.locator('#np-eq').tap();
    await p.waitForSelector('.ez-win');
    await p.waitForTimeout(300);
    await p.locator('.ez-win .ez-tile[data-val="brilho"]').tap();
    await hears(CURVES.brilho, 'a curva tocada');
    ok((await seen('.ez-win [data-key="song"]')) && (await seen('.ez-win [data-key="all"]')), 'os botões de salvar deviam estar à vista');
    ok((await p.textContent('#np-eq')).trim() === 'Experimentando', 'a etiqueta enquanto experimenta: ' + (await p.textContent('#np-eq')));
    await back();
    await g.closed('.ez-win');
    await hears(CURVES.grave, 'Voltar sem salvar');
    ok(await js(() => document.documentElement.classList.contains('np-open') || !document.querySelector('#np').hidden), '“Tocando agora” devia continuar aberto');
    await p.locator('#np-eq').tap();
    await p.locator('.ez-win .ez-tile[data-val="leve"]').tap();
    await p.locator('.ez-win [data-key="song"]').tap();
    await toast('“Garoa Fina” usa “leve”');
    await g.closed('.ez-win'); // escolher onde usar é o fim da tarefa
    await hears(CURVES.leve, 'depois de salvar');
  });

  await step('a janela acompanha a música; com uma escolha pendente, fica na de antes', async () => {
    await p.locator('#np-eq').tap();
    await p.waitForSelector('.ez-win');
    await js(() => V.player.next());
    await g.playing('Garoa Fina - Ao Vivo');
    await until(() => document.querySelector('.ez-win .ez-who b').textContent === 'Garoa Fina - Ao Vivo', null, 'a janela mostrar a música nova');
    await p.locator('.ez-win .ez-tile[data-val="brilho"]').tap();
    await js(() => V.player.next());
    await g.playing('Maré Cheia');
    ok((await p.textContent('.ez-win .ez-who b')) === 'Garoa Fina - Ao Vivo', 'a escolha era para a música de antes');
    await hears(CURVES.brilho, 'a que entrou toca com a curva dela');
    await p.locator('.ez-win [data-key="song"]').tap();
    await g.closed('.ez-win');
    ok((await text()).includes('Garoa Fina - Ao Vivo | brilho'), 'a versão ganha uma regra só dela:\n' + (await text()));
    await js(() => V.ui.closeNp());
  });

  await step('na janela, música de dois artistas: o menu abre por cima e a janela fecha ao escolher', async () => {
    await js(() => void V.eqTela.open('t:' + V.player.current, true));
    await p.waitForSelector('.ez-win');
    await p.waitForTimeout(300);
    await p.locator('.ez-win .ez-tile[data-val="leve"]').tap();
    await p.locator('.ez-win [data-key="all"]').tap();
    await p.waitForSelector('#layer .menu');
    const inFront = await js(() => [...document.querySelectorAll('#layer .menu button')].every((b) => { const r = b.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && b.contains(e); }));
    ok(inFront, 'o menu devia ficar por cima da janela');
    await back();
    ok((await js(() => !document.querySelector('.menu'))) && (await g.dialogs()) === 1, 'Voltar fecha só o menu');
    await p.locator('.ez-win [data-key="all"]').tap();
    await p.locator('#layer .menu button', { hasText: 'Maré Alta' }).tap();
    await g.closed('.ez-win');
    await toast('Todas de Maré Alta usam “leve”');
    await hears(CURVES.leve, 'a curva do artista escolhido');
    await p.locator('#toasts .toast button', { hasText: 'Desfazer' }).tap();
    await toast('Desfeito');
  });

  await step('editor na tela inteira: arrastar com o dedo, e o Voltar pergunta antes de perder', async () => {
    await js(() => V.ui.go('equalizador'));
    await p.locator('#ez-now [data-key="edit"]').tap();
    await p.waitForSelector('.dlg.ez-ed');
    await p.waitForTimeout(300);
    const full = await js(() => { const r = document.querySelector('.ez-ed').getBoundingClientRect(); return r.left === 0 && Math.round(r.width) === innerWidth && Math.round(r.height) === innerHeight; });
    ok(full, 'o editor devia ocupar a tela inteira');
    const r = await p.locator('.ez-b[data-b="8"] input').boundingBox();
    const v0 = await js(() => +document.querySelector('.ez-b[data-b="8"] input').value);
    const x = r.x + 10 + ((v0 + 15) / 30) * (r.width - 20);
    await g.swipe(x, r.y + r.height / 2, x - r.width * 0.3, r.y + r.height / 2);
    const v1 = await js(() => +document.querySelector('.ez-b[data-b="8"] input').value);
    ok(v1 < v0 - 4, `arrastar para a esquerda diminui: ${v0} → ${v1}`);
    await back();
    await p.waitForSelector('text=Salvar as mudanças?');
    await back();
    ok((await g.dialogs()) === 1, 'Voltar na pergunta continua no editor');
    await back();
    await p.locator('.dlg >> text=Descartar').tap();
    await g.closed('.dlg');
    ok(await js(() => V.ui.route.v === 'equalizador'), 'o Voltar não podia sair da tela');
  });

  await step('rolar a tela com o dedo em cima de um controle não muda a intensidade nem a curva; de lado, muda', async () => {
    // O dedo encosta no controle e vai para cima: é para rolar a tela.
    const push = async (sel) => {
      const el = p.locator(sel);
      await el.scrollIntoViewIfNeeded();
      await p.waitForTimeout(250);
      const r = await el.boundingBox();
      await g.swipe(r.x + r.width * 0.25, r.y + r.height / 2, r.x + r.width * 0.25 + 5, r.y + r.height / 2 - 170, { steps: 12 });
      await p.waitForTimeout(400);
    };
    await js(() => V.ui.go('equalizador'));
    await js(() => V.eq.setPct(100));
    await p.waitForTimeout(300);
    const top = () => js(() => document.querySelector('#main').scrollTop);
    const was = await top();
    await push('#ez-pct');
    ok((await top()) > was + 20 || (await js(() => { const m = document.querySelector('#main'); return m.scrollTop + m.clientHeight >= m.scrollHeight - 1; })), 'a página devia ter rolado');
    ok((await js(() => V.eq.pct)) === 100, `rolar mudou a intensidade para ${await js(() => V.eq.pct)}%`);
    await p.locator('#ez-pct').scrollIntoViewIfNeeded();
    await p.waitForTimeout(250);
    const r = await p.locator('#ez-pct').boundingBox();
    await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
    await p.waitForTimeout(150);
    const tap = await js(() => V.eq.pct);
    ok(tap >= 65 && tap <= 85, `um toque no meio devia escolher aquele ponto: ${tap}%`);
    await g.swipe(r.x + r.width / 2, r.y + r.height / 2, r.x + r.width * 0.25, r.y + r.height / 2, { hold: 60 });
    const side = await js(() => V.eq.pct);
    ok(side >= 25 && side <= 50, `arrastar de lado devia mudar: ${side}%`);
    await js(() => V.eq.setPct(100));
    await js(() => void V.eqTela.edit({ name: 'grave' }));
    await p.waitForSelector('.dlg.ez-ed');
    await p.waitForTimeout(300);
    const all = () => js(() => [...document.querySelectorAll('.ez-b input')].map((x) => +x.value));
    const gains = await all();
    for (const i of [0, 3, 6]) await push(`.ez-b[data-b="${i}"] input`);
    ok(JSON.stringify(await all()) === JSON.stringify(gains) && (await p.locator('[data-e="undo"]').isDisabled()), `rolar mudou a curva: ${await all()} (era ${gains})`);
    await js(() => V.ui.closeDialogs());
    await g.closed('.dlg');
  });

  await step('no Modo CD, a etiqueta abre a mesma janela por cima', async () => {
    await until(() => !document.querySelector('#toasts .toast'), null, 'os avisos saírem', 12000);
    await js(() => (V.fluxo.show(true, { instant: true }), V.fluxo.visual('tocando')));
    await p.waitForTimeout(500);
    ok((await p.textContent('#fx-eq')).trim() === 'brilho', 'a etiqueta de Tocando: ' + (await p.textContent('#fx-eq')));
    await p.locator('#fx-eq').tap();
    await p.waitForSelector('.ez-win');
    await p.waitForTimeout(300);
    ok(await seen('.ez-win [data-key="close"]'), 'a janela devia ficar por cima do Modo CD');
    await back();
    await g.closed('.ez-win');
    ok(await js(() => V.fluxo.on && !document.querySelector('#fx').hidden), 'o Modo CD devia continuar aberto');
  });
}

/* ---------- comparar, arrastar no desenho, uma lista inteira e o pedido a uma IA ---------- */
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), `${what}: ${JSON.stringify(a)}, e não ${JSON.stringify(b)}`);
// Quanto um ouvido percebe de cada tom, pela norma de volume (ponderação K da BS.1770, 48 kHz).
const weight = (f) => {
  const at = (b, a) => {
    const w = (2 * Math.PI * f) / 48000;
    const mag = (c) => Math.hypot(c[0] + c[1] * Math.cos(w) + c[2] * Math.cos(2 * w), c[1] * Math.sin(w) + c[2] * Math.sin(2 * w));
    return mag(b) / mag(a);
  };
  return at([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]) * at([1, -2, 1], [1, -1.99004745483398, 0.99007225036621]);
};
// O que sai em cada um dos dois tons, em dB, e o volume dos dois juntos.
const duo = async (g) => {
  const [low, mid] = await g.js(() => [window.__db(62), window.__db(1000)]);
  return { low, mid, all: 10 * Math.log10((10 ** (low / 20) * weight(62)) ** 2 + (10 ** (mid / 20) * weight(1000)) ** 2) };
};
const DUO_TEXT = TEXT + 'Banda Lume | Dois Tons | grave\n';
async function novo(label, dev, setup) {
  const g = await open(label, dev, setup);
  await g.p.setInputFiles('#in-files', [DUO]);
  await g.until(() => [...V.lib.tracks.values()].some((x) => x.title === 'Dois Tons') && !V.lib.importing, null, 'importar os dois tons');
  await g.js((x) => V.eq.commit(V.curvas.lines(x), 'colar'), DUO_TEXT);
  await g.js(() => V.ui.playCtx('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Par').id));
  await g.playing('Dois Tons');
  return g;
}

async function maisComputador() {
  const g = await novo('computador, mais', PC, (ctx) => ctx.grantPermissions(['clipboard-read', 'clipboard-write']));
  const { p, js, until, step, toast } = g;
  const bare = (on) => p.locator(`#ez-now [data-key="bare"][data-val="${on ? '1' : ''}"]`);
  const ab = () => js(() => V.eq.bare);

  await step('comparar: sem a curva, a música soa como no arquivo e no mesmo volume; os botões não andam', async () => {
    await g.page('agora');
    await until(() => !document.querySelector('#toasts .toast'), null, 'os avisos saírem', 12000); // um deles por cima do botão faria a página rolar
    await p.waitForTimeout(1200); // o volume é medido na própria música
    const com = await duo(g);
    const gap = await js(() => [62, 1000].map((hz) => V.curvas.response(V.eq.now.real, hz)).reduce((a, b) => a - b));
    ok(gap > 8 && Math.abs(com.low - com.mid - gap) < 0.4, `com a curva, o grave devia sobrar ${gap.toFixed(1)} dB: ${JSON.stringify(com)}`);
    const was = await bare(true).boundingBox();
    await bare(true).click();
    await p.waitForTimeout(700);
    const sem = await duo(g);
    ok(Math.abs(sem.low - sem.mid) < 0.3, `sem a curva, os dois tons deviam sair iguais: ${JSON.stringify(sem)}`);
    ok(Math.abs(sem.all - com.all) < 0.6, `o volume devia ser o mesmo: ${com.all.toFixed(2)} com, ${sem.all.toFixed(2)} sem`);
    eq([await g.from(), await bare(true).getAttribute('aria-pressed'), await bare(true).boundingBox()], ['Tocando sem a curva, no mesmo volume', 'true', was], 'a tela');
    eq(await p.getAttribute('#b-eq', 'aria-label'), 'Equalização: sem a curva, para comparar', 'o botão da barra');
    await bare(false).click();
    await p.waitForTimeout(700);
    const again = await duo(g);
    ok(Math.abs(again.low - com.low) < 0.3 && Math.abs(again.mid - com.mid) < 0.3, `de volta à curva: ${JSON.stringify([com, again])}`);
  });

  await step('comparar: volta sozinho à curva ao mudar de música, sair da tela ou mudar uma curva', async () => {
    await bare(true).click();
    await g.play('Garoa Fina');
    eq(await ab(), false, 'outra música');
    await bare(true).click();
    eq(await ab(), true, 'comparando');
    await js(() => V.ui.go('inicio'));
    eq(await ab(), false, 'saindo da tela');
    await g.page('agora');
    await bare(true).click();
    await p.locator('.ez-tile[data-val="brilho"]').click();
    eq(await ab(), false, 'experimentando outra');
    await bare(true).click();
    ok((await g.from()).startsWith('Tocando sem a curva'), 'dá para comparar também a que ainda não foi salva');
    await p.locator('.ez-tile[data-val="grave"]').click();
    await g.play('Sem Regra');
    eq(await p.locator('#ez-now .ez-ab').count(), 0, 'sem curva, não há o que comparar');
  });

  await step('editor: arrastar um ponto do desenho muda a faixa dele, e vale um passo para desfazer', async () => {
    await g.play('Garoa Fina');
    await js(() => void V.eqTela.edit({ name: 'grave' }));
    await p.waitForSelector('.dlg.ez-ed');
    await p.waitForTimeout(300);
    const vals = () => js(() => [...document.querySelectorAll('.ez-b input')].map((x) => +x.value));
    const box = await p.locator('.ez-eg').boundingBox();
    const at = (b) => box.x + ((b + 0.5) / 10) * box.width;
    const drag = async (b, dy) => {
      await p.mouse.move(at(b), box.y + box.height * 0.5);
      await p.mouse.down();
      await p.mouse.move(at(b), box.y + box.height * 0.5 + dy, { steps: 6 });
    };
    await drag(7, -box.height * 0.2);
    const say = await p.textContent('.ez-say');
    const v = await vals();
    ok(v[7] >= 3 && v[7] <= 8 && say.startsWith('4 kHz') && v.filter((x, i) => x !== CURVES.grave[i]).length === 1, `só a faixa 4 kHz devia subir: ${v} (${say})`);
    await p.mouse.up();
    eq([await p.locator('.ez-say').count(), await js(() => document.activeElement.closest('.ez-b')?.dataset.b)], [0, '7'], 'solto: sem a etiqueta, e com o foco no controle da faixa');
    await p.keyboard.press('ArrowUp');
    eq((await vals())[7], v[7] + 0.5, 'a seta continua de onde o ponto parou');
    await p.keyboard.press('Control+z');
    await p.keyboard.press('Control+z');
    eq([await vals(), await p.locator('[data-e="undo"]').isDisabled()], [CURVES.grave, true], 'o arrasto inteiro se desfaz de uma vez');
    // Esc com o ponto na mão só o devolve.
    await drag(2, box.height * 0.2);
    ok((await vals())[2] < 0, 'arrastado para baixo: ' + (await vals()));
    await p.keyboard.press('Escape');
    eq([await vals(), await p.locator('.dlg.ez-ed').count()], [CURVES.grave, 1], 'Esc no meio do arrasto');
    await p.mouse.move(at(2), box.y + 4);
    await p.mouse.up();
    eq([await vals(), await p.locator('[data-e="undo"]').isDisabled()], [CURVES.grave, true], 'e o resto do gesto não vale');
    await p.keyboard.press('Escape');
    await g.closed('.dlg');
  });

  await step('um álbum inteiro: a janela diz o que toca nele, e “Só as sem curva” não mexe nas outras', async () => {
    await js(() => V.ui.go({ v: 'album', id: [...V.lib.albums.values()].find((a) => a.title === 'Tons').id }));
    await p.locator('#view [data-act="ctx-menu"]').first().click();
    await g.menu('Equalização…');
    const win = p.locator('.ez-win');
    await win.waitFor();
    eq([await win.locator('.ez-who b').textContent(), await win.locator('.ez-who > div > span').textContent(), await g.from('.ez-win')], ['Tons', 'Álbum · 4 músicas', '2 com grave, 1 com brilho e 1 sem curva'], 'a janela do álbum');
    await win.locator('.ez-tile[data-val="leve"]').click();
    await win.locator('[data-key="rest"]').click();
    await toast('1 música: “leve”');
    await g.closed('.dlg');
    ok((await g.text()).includes('# ===== Álbum Tons =====') && (await g.text()).includes('Banda Lume | Sem Regra | leve'), await g.text());
    eq(await js(() => [...V.lib.tracks.values()].filter((x) => x.album === 'Tons').sort((a, b) => a.track - b.track).map((x) => V.eq.of(x).name)), ['grave', 'grave', 'brilho', 'leve'], 'cada uma com a sua');
  });

  await step('músicas marcadas: “Todas” vale para cada uma, Desfazer volta, e dá para tirar', async () => {
    const before = await g.text();
    await js(() => void V.eqTela.open('l:album:' + [...V.lib.albums.values()].find((a) => a.title === 'Tons').id));
    const win = p.locator('.ez-win');
    await win.locator('.ez-tile[data-val="brilho"]').click();
    await win.locator('[data-key="many"]').click();
    await toast('4 músicas: “brilho”');
    const names = () => js(() => [...V.lib.tracks.values()].filter((x) => x.album === 'Tons').sort((a, b) => a.track - b.track).map((x) => V.eq.of(x).name));
    eq(await names(), ['brilho', 'brilho', 'brilho', 'brilho'], 'todas');
    await p.locator('#toasts .toast').getByRole('button', { name: 'Desfazer' }).click();
    await toast('Desfeito');
    eq([await names(), (await g.text()) === before], [['grave', 'grave', 'brilho', 'leve'], true], 'desfeito');
    await js(() => void V.eqTela.open('l:album:' + [...V.lib.albums.values()].find((a) => a.title === 'Tons').id));
    await win.locator('[data-key="unrule"]').click();
    await toast('não têm mais uma curva só delas');
    eq(await names(), ['plano', 'plano', 'brilho', 'plano'], 'sobra a do artista');
    await js(() => V.ui.closeDialogs());
    await g.closed('.dlg');
  });

  await step('pedir a uma IA: o pedido leva as músicas e o fone, e a resposta colada vale na hora', async () => {
    await js(() => void V.eqTela.open('l:album:' + [...V.lib.albums.values()].find((a) => a.title === 'Tons').id));
    await p.locator('.ez-win [data-key="ai"]').click();
    const ai = p.locator('.dlg.ez-ai');
    await ai.waitFor();
    await ai.locator('input').fill('Fone de teste X1');
    await ai.locator('[data-e="copy"]').click();
    await toast('Pedido copiado');
    const ask = await js(() => navigator.clipboard.readText());
    ok(['Trio Garoa | Garoa Fina', 'Banda Lume | Sem Regra', 'Fone de teste X1', 'curva '].every((x) => ask.includes(x)) && !ask.includes('Maré Cheia'), 'o pedido, sem a que já tem curva:\n' + ask);
    await js(() => navigator.clipboard.writeText('Claro! Aqui estão:\n```\n# ===== Álbum Tons =====\ncurva calma = -2 -1 0 0 0 0 0 0 0 0\nTrio Garoa | Garoa Fina | calma\nBanda Lume | Sem Regra | calma\n```\nEspero que goste.'));
    await ai.locator('[data-e="answer"]').click();
    await p.waitForSelector('.ez-paste .ez-sum');
    ok((await p.textContent('.ez-sum')).includes('uma curva nova') || /1\s+curva nova/.test(await p.textContent('.ez-sum')), 'resumo: ' + (await p.textContent('.ez-sum')));
    await p.click('.ez-paste [data-e="apply"]');
    await g.closed('.ez-paste');
    await until(() => V.eq.now.name === 'calma', null, 'a música que toca usar a curva da resposta');
    ok(await js(() => V.ui.route.v === 'album'), 'quem pediu de um álbum continua nele');
    await js(() => V.ui.closeDialogs());
    eq(await js(() => V.store.kv('eq:fone', '')), 'Fone de teste X1', 'o fone fica lembrado');
  });
}

async function maisCelular() {
  const g = await novo('celular, mais', PHONE);
  const { p, js, step } = g;
  const vals = () => js(() => [...document.querySelectorAll('.ez-b input')].map((x) => +x.value));

  await step('editor: o dedo arrasta um ponto; se o sistema toma o gesto, a curva volta', async () => {
    await js(() => void V.eqTela.edit({ name: 'grave' }));
    await p.waitForSelector('.dlg.ez-ed');
    await p.waitForTimeout(350);
    const r = await p.locator('.ez-eg').boundingBox();
    const x = r.x + r.width * 0.85;
    const y = r.y + r.height * 0.5;
    await g.swipe(x, y, x + 3, y - r.height * 0.2, { hold: 80 });
    const v = await vals();
    ok(v[8] >= 3 && v[8] <= 8 && v.filter((n, i) => n !== CURVES.grave[i]).length === 1, 'só a faixa 8 kHz devia subir: ' + v);
    await g.touch('touchStart', x, y);
    for (let i = 1; i <= 5; i++) await g.touch('touchMove', x, y + (r.height * 0.3 * i) / 5);
    ok((await vals())[8] < v[8] - 2, 'com o dedo na tela: ' + (await vals()));
    await g.touch('touchCancel', x, y);
    await p.waitForTimeout(100);
    eq(await vals(), v, 'o gesto tomado pelo sistema não vale');
    await p.locator('[data-e="undo"]').tap();
    eq([await vals(), await p.locator('[data-e="undo"]').isDisabled()], [CURVES.grave, true], 'e o primeiro arrasto se desfaz de uma vez');
    await js(() => V.ui.closeDialogs());
    await g.closed('.dlg');
  });

  await step('a janela da música tem o comparar, e o pedido a uma IA cabe na tela', async () => {
    await js(() => void V.eqTela.open('t:' + V.player.current, true));
    await p.waitForSelector('.ez-win .ez-ab');
    await p.waitForTimeout(300);
    const h = await js(() => [...document.querySelectorAll('.ez-win .ez-ab button')].map((b) => b.getBoundingClientRect()).map((r) => r.height >= 36 && r.left >= 0 && r.right <= innerWidth));
    eq(h, [true, true], 'os dois botões');
    await p.locator('.ez-win [data-key="bare"][data-val="1"]').tap();
    eq([await js(() => V.eq.bare), await g.from('.ez-win')], [true, 'Tocando sem a curva, no mesmo volume'], 'comparando');
    await g.back();
    await g.closed('.ez-win');
    eq(await js(() => V.eq.bare), false, 'fechar a janela devolve a curva');
    await js(() => void V.eqTela.open('l:album:' + [...V.lib.albums.values()].find((a) => a.title === 'Tons').id));
    await p.locator('.ez-win [data-key="ai"]').tap();
    await p.waitForSelector('.dlg.ez-ai');
    await p.waitForTimeout(350);
    const fit = await js(() => {
      const box = document.querySelector('.dlg.ez-ai');
      const i = box.querySelector('input');
      const c = document.createElement('canvas').getContext('2d');
      const s = getComputedStyle(i);
      c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
      return { wide: box.scrollWidth <= box.clientWidth, hint: Math.round(c.measureText(i.placeholder).width), room: Math.round(i.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) };
    });
    ok(fit.wide && fit.hint <= fit.room, 'a dica do campo devia caber: ' + JSON.stringify(fit));
    await g.back();
    await g.closed('.dlg.ez-ai');
  });
}

await Promise.all([computador(), celular()]);
await Promise.all([maisComputador(), maisCelular()]);
await t.done();
