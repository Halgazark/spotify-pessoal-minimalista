// O que a busca por erros da 2.8.12 achou. Cada etapa falha na 2.8.11.
//
//   node tests/revisao-2812.mjs         dois minutos; no celular e no computador
import { start, ok, PC, PHONE } from './navegador.mjs';
const t = await start();

async function group(label, opts) {
  const g = await t.open(label, opts);
  const { p, js, step, until } = g;
  const wait = (ms) => p.waitForTimeout(ms);
  const say = (x) => JSON.stringify(x);
  await js(() => {
    window.byName = (name) => [...V.lib.albums.values()].find((a) => a.title === name);
    window.now = () => ({ toca: V.lib.tracks.get(V.player.current)?.title, em: Math.round(V.player.time()), tela: V.ui.route.v, id: V.ui.route.id, ...V.fluxo.state() });
  });
  const see = () => js(() => now());
  // Dois toques (ou um duplo clique) num ponto, no ritmo de quem toca depressa.
  const twice = async (x, y, n = 2) => {
    if (!g.touches) return p.mouse.click(x, y, { clickCount: n, delay: 20 });
    for (let from = Date.now(), i = 0; i < n; i++) {
      // A hora que cada toque diz ter: numa máquina lenta, o ritmo é o mesmo.
      await g.touch('touchStart', x, y, from + i * 120);
      await g.touch('touchEnd', 0, 0, from + i * 120 + 30);
      await wait(90);
    }
  };
  const mid = async (sel, n = 0) => {
    const r = await p.locator(sel).nth(n).boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  const giro = () => js(() => new DOMMatrix(getComputedStyle(document.querySelector('.cd-rotor')).transform).b);
  const quiet = () => until(() => !document.getAnimations().some((a) => ['passagem', 'flip', 'tampa'].includes(a.id)), null, 'a passagem acabar');

  await g.album('Janela Aberta', 0);
  await g.playing('Manhã de Domingo');
  await js(() => {
    V.ui.settings.visual = 'tocando';
    V.fluxo.show(true, { instant: true });
  });
  await until(() => V.verso.has(), null, 'a letra da música');
  await step('dois toques depressa no verso abrem a letra inteira, sem levar a música para outro ponto', async () => {
    await until(() => document.querySelector('#fx-lyr').offsetParent && V.player.time() > 1, null, 'o verso embaixo do nome');
    await quiet();
    const was = await see();
    await twice(...(await mid('#fx-lyr')));
    await until(() => V.fluxo.state().whole, null, 'a letra inteira');
    await wait(600);
    const is = await see();
    ok(is.whole && is.em - was.em < 4, `estava em ${was.em} s e foi para ${is.em} s`);
  });
  await step('uma música sem letra no meio da letra inteira: o disco aparece e gira, e a letra volta com a próxima que tem', async () => {
    await js(() => V.fluxo.setWhole(true));
    await g.album('Maré Mansa', 0);
    await g.playing();
    await until(() => !V.fluxo.state().whole && document.querySelector('.fx-cd').offsetWidth > 0, null, 'o disco no lugar da letra');
    await wait(1200);
    const a = await giro();
    await wait(400);
    const b = await giro();
    ok(a !== b, 'o disco está parado, com a música tocando');
    // O próximo CD sem letra entra pelo lado, como em qualquer troca.
    const moved = await js(async () => {
      V.ui.playCtx('album:' + [...V.lib.albums.values()].find((a) => a.title === 'Café Lunar').id, { index: 0 });
      for (let i = 0; i < 90; i++) {
        if (document.querySelector('.fx-cd').getAnimations().some((a) => a.id === 'passagem')) return true;
        await new Promise(requestAnimationFrame);
      }
      return false;
    });
    ok(moved, 'o disco novo apareceu sem a troca');
    await g.playing();
    await g.album('Janela Aberta', 0);
    await until(() => V.fluxo.state().whole, null, 'a letra voltar com uma música que tem');
    await quiet();
    ok(await js(() => !document.querySelector('#fx-all').hidden && !!document.querySelector('#fx-all .ln')), 'a letra não está à vista');
    await js(() => V.fluxo.setWhole(false));
    await quiet();
    const r = await js(() => { const d = document.querySelector('.fx-cd'); return [getComputedStyle(d).transform, getComputedStyle(d).opacity, d.offsetWidth > 0]; });
    ok(r[0] === 'none' && r[1] === '1' && r[2], 'o disco ficou fora do lugar: ' + say(r));
    await g.playing();
    await wait(1200);
    const c = await giro();
    await wait(400);
    ok(c !== (await giro()), 'depois da letra, o disco ficou parado');
  });
  await step('o fim de um CD aparece no aparelho, mesmo se a letra inteira tinha ficado aberta antes', async () => {
    await js(() => V.fluxo.setWhole(true));
    await js(() => V.ui.playCtx('album:' + byName('Maré Mansa').id, { index: byName('Maré Mansa').tracks.length - 1 }));
    await g.playing();
    await until(() => !V.fluxo.state().whole, null, 'o disco no lugar da letra');
    await js(() => V.player.seek(V.player.duration() - 1));
    await until(() => !V.player.isOn(), null, 'o CD acabar', 15000);
    ok(await js(() => V.player.over && /O CD terminou/.test(document.querySelector('#fx-none').textContent)), 'o aparelho não diz que o CD terminou');
    await js(() => (V.fluxo.visual('encarte'), V.fluxo.visual('tocando')));
  });
  await step('aberta da Coleção, a letra não volta sozinha por cima dela depois de uma música sem letra', async () => {
    await g.album('Janela Aberta', 0);
    await g.playing();
    await js(() => (V.fluxo.visual('encarte'), V.fluxo.setWhole(true)));
    await until(() => V.fluxo.state().whole, null, 'a letra inteira');
    await g.album('Maré Mansa', 0);
    await until(() => !V.fluxo.state().whole && !document.querySelector('#fx-book').hidden, null, 'a Coleção de volta');
    await g.playing();
    await g.album('Janela Aberta', 0);
    await until(() => V.verso.has() && V.verso.id === V.player.current, null, 'a letra da música');
    await wait(500);
    const is = await see();
    ok(!is.whole && is.visual === 'encarte' && (await js(() => !document.querySelector('#fx-book').hidden)), say(is));
  });
  await js(() => V.fluxo.show(false));
  await step('na Clássica, dois toques depressa num álbum ou num artista abrem a página dele, sem tocar nem abrir outra coisa', async () => {
    await g.album('Maré Mansa', 1);
    await g.playing();
    const was = await js(() => V.player.current);
    const bad = [];
    for (const [list, page] of [['albuns', 'album'], ['artistas', 'artista']])
      for (let i = 0; i < 5; i++) {
        await js((list) => V.ui.go(list), list);
        await until((page) => document.querySelectorAll(`#view .card .c-link[data-go="${page}"]`).length > 4, page, 'os cartões');
        const id = await js((i) => {
          const b = document.querySelectorAll('#view .card .c-link')[i];
          b.scrollIntoView({ block: 'center', behavior: 'instant' });
          return b.dataset.id;
        }, i);
        await wait(300);
        await twice(...(await mid('#view .card .c-link', i)));
        await wait(500);
        const is = await js(() => ({ toca: V.player.current, tela: V.ui.route.v, id: V.ui.route.id }));
        if (is.toca !== was || is.tela !== page || is.id !== id) bad.push(`${page} ${i + 1}: ${is.toca !== was ? 'tocou outra música' : 'foi para ' + is.tela}`);
      }
    // Com o dedo, o nome do artista numa linha toca a música, e ele tem o mesmo nome do cartão: o pior ponto é aquele em que um
    // apareceria embaixo do outro.
    let met = 0;
    for (let i = 0; i < 5; i++) {
      await js(() => V.ui.go('artistas'));
      const { id } = await js((i) => ({ ...document.querySelectorAll('#view .card .c-link')[i].dataset }), i);
      await js((id) => V.ui.go({ v: 'artista', id }), id);
      await until(() => document.querySelector('#view .tr .ta a'), null, 'as músicas do artista');
      await wait(200);
      const names = await js((id) => [...document.querySelectorAll(`#view .tr .ta a[data-id="${id}"]`)].map((a) => a.getBoundingClientRect()).map((r) => [r.x + r.width / 2, r.y + r.height / 2]).filter(([x, y]) => document.elementFromPoint(x, y)?.closest('.ta')), id);
      await js(() => V.ui.go('artistas'));
      await wait(200);
      const at = await js(([id, names]) => {
        const main = document.querySelector('#main');
        for (let top = 0; top <= main.scrollHeight - main.clientHeight; top += 20) {
          main.scrollTop = top;
          const hit = names.find(([x, y]) => document.elementFromPoint(x, y)?.closest('.c-link')?.dataset.id === id);
          if (hit) return hit;
        }
        return null;
      }, [id, names]);
      if (!at) continue;
      met++;
      await wait(300);
      await twice(...at);
      await wait(500);
      const is = await js(() => ({ toca: V.player.current, tela: V.ui.route.v, id: V.ui.route.id }));
      if (is.toca !== was || is.tela !== 'artista' || is.id !== id) bad.push(`artista ${i + 1}, sobre o nome: ${is.toca !== was ? 'tocou outra música' : 'foi para ' + is.tela}`);
    }
    ok(met || !g.touches, 'nenhum cartão ficou sobre o nome do artista numa linha');
    ok(!bad.length, bad.join(', '));
  });
  await step('o botão que continua no lugar recebe todos os toques: próxima, voltar e tirar da fila', async () => {
    await js(() => (V.ui.go('inicio'), V.ui.go('albuns'), V.ui.go('artistas')));
    await g.album('Maré Mansa', 0);
    await g.playing();
    if (await p.locator('#b-next').isVisible()) {
      await twice(...(await mid('#b-next')));
      await until(() => V.player.ctx.pos === 2, null, 'dois toques em Próxima andarem duas músicas');
    }
    if (await p.locator('#back').isVisible()) {
      await twice(...(await mid('#back')));
      await until(() => V.ui.route.v === 'inicio', null, 'dois toques em voltar andarem duas telas');
    }
    await js(() => V.player.addToQueue([...V.lib.tracks.keys()].slice(0, 5)));
    await js(() => V.ui.toggleQueue(true));
    await until(() => document.querySelectorAll('#queue [data-act="q-remove"]').length === 5, null, 'a fila');
    await twice(...(await mid('#queue [data-act="q-remove"]')), 3);
    await until(() => V.player.queue.length === 2, null, 'três toques no ✕ tirarem três músicas');
    await js(() => (V.ui.toggleQueue(false), V.player.clearQueue()));
  });
  await step('pôr na fila uma playlist vazia diz que não há o que tocar', async () => {
    const id = await js(() => V.lib.createPlaylist('Sem nada', []).id);
    for (const item of ['Tocar a seguir', 'Adicionar à fila']) {
      await js((id) => (document.querySelector('#toasts').replaceChildren(), V.ui.ctxMenu({ x: 200, y: 200 }, 'playlist:' + id)), id);
      await g.menu(item);
      const text = await js(() => document.querySelector('#toasts').textContent);
      ok(text === 'Nada para tocar aqui.', `${item}: “${text}”`);
    }
  });
  await step('o atalho do ícone do app, com uma janela aberta, mostra a tela pedida, e não a deixa por baixo', async () => {
    await js(() => (V.ui.go('inicio'), void V.eqTela.open('l:songs')));
    await until(() => document.querySelector('.scrim'), null, 'a janela da equalização');
    await js(() => V.pwa.launch({ targetURL: location.origin + '/#curtidas' }));
    await until(() => V.ui.route.v === 'curtidas', null, 'a tela de Curtidas');
    await wait(200);
    ok(!(await p.locator('.scrim').count()), 'a janela continua por cima de Curtidas');
  });
  await step('pelo teclado, o foco não se perde: “Mostrar outras” e o + das sugestões, e o artista em Tocando', async () => {
    const where = () => js(() => { const a = document.activeElement; return a === document.body ? '' : a.dataset.mt || a.dataset.book || a.id || a.tagName; });
    await js(() => V.ui.go({ v: 'playlist', id: V.lib.createPlaylist('Com sugestões', [...V.lib.tracks.keys()].slice(0, 2)).id }));
    await until(() => document.querySelector('.mt-sug [data-mt="page-others"]'), null, 'as sugestões');
    await p.locator('.mt-sug [data-mt="page-others"]').focus();
    await p.keyboard.press('Enter');
    await wait(500);
    ok((await where()) === 'page-others', 'depois de “Mostrar outras”: ' + (await where()));
    await p.locator('.mt-sug [data-mt="add"]').first().focus();
    await p.keyboard.press('Enter');
    await until(() => [...V.lib.playlists.values()].find((x) => x.name === 'Com sugestões').ids.length === 3, null, 'a sugestão entrar');
    await wait(700);
    ok((await where()) === 'add', 'depois de pôr uma sugestão: ' + (await where()));
    await js(() => (V.fluxo.show(true, { instant: true }), V.fluxo.visual('tocando')));
    await quiet();
    if (!(await p.locator('#fx-sub [data-go="artista"]').first().isVisible())) return;
    await p.locator('#fx-sub [data-go="artista"]').first().focus();
    await p.keyboard.press('Enter');
    await until(() => V.fluxo.state().visual === 'encarte', null, 'os CDs do artista');
    await wait(300);
    ok((await where()) === 'box', 'depois do artista: ' + (await where()));
  });
  await g.close();
}

await Promise.all([group('celular', t.devices[PHONE]), group('computador', PC)]);
await t.done();
