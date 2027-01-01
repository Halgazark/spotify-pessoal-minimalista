// O que está tocando e o que vem a seguir (1.9.11), num Chromium de verdade. "A seguir" se arruma (js/ordem.js): as
// contas do player com operações ao acaso contra um modelo, e a lista de verdade com o mouse, o teclado e o dedo, na
// fila da Clássica (ao lado e em "Tocando agora") e no Modo CD. O botão de tocar vira o de pausar no que está
// tocando, a playlist que toca acompanha o que se põe e tira dela, e a busca encontra playlists. E o aleatório: cada música
// toca uma vez só, e no fim ele para.
//
//   node tests/ordem.mjs
//   node tests/ordem.mjs contas classica    só alguns grupos (contas, classica, rio, celular, tocando, aleatorio, remocao, reordenar)
//   CAPTURAS=pasta node tests/ordem.mjs     guarda uma foto de cada etapa que falhar

import { start, ok, PC, PHONE, COMPOSE } from './navegador.mjs';

const t = await start();
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} (devia ser ${JSON.stringify(b)})`);
// Os nomes do que vem a seguir, com * nas que estão na fila.
const ahead = (g) =>
  g.js(() => {
    const { queue, next } = V.player.upcoming(Infinity);
    const name = (id) => V.lib.tracks.get(id).title;
    return [...queue.map((id) => '*' + name(id)), ...next.map(name)];
  });
// Toca todas as músicas de exemplo, em ordem, com q delas também na fila, e pausa: a lista fica parada.
async function set(g, q = 0) {
  await g.js((q) => {
    const P = V.player;
    if (P.shuffle) P.setShuffle(false);
    P.clearQueue();
    const ids = V.lib.sorted([...V.lib.tracks.keys()], 'title');
    P.playContext(ids, 0, { type: 'songs', id: 'songs', name: 'Músicas' });
    P.addToQueue(ids.slice(-q || ids.length));
  }, q);
  await g.playing();
  await g.js(() => V.player.pause());
  await g.p.waitForTimeout(150);
  return ahead(g);
}
const moved = (list, from, to) => {
  const l = [...list];
  l.splice(to, 0, l.splice(from, 1)[0]);
  return l;
};
const plain = (l) => l.map((x) => x.replace('*', ''));
const mid = async (g, sel) => {
  const r = await g.p.locator(sel).boundingBox();
  return [r.x + r.width / 2, r.y + r.height / 2];
};
// Puxa com o mouse, do meio de a até o meio de b (de mouse, a linha inteira serve; aqui, pela capa).
async function pull(g, a, b, before) {
  const [x0, y0] = await mid(g, `${a} .cover`);
  const [x1, y1] = await mid(g, `${b} .cover`);
  await g.p.mouse.move(x0, y0);
  await g.p.mouse.down();
  await g.p.mouse.move(x0 + 3, y0 + 8);
  await g.p.mouse.move(x1, y1, { steps: 8 });
  await g.p.waitForTimeout(60);
  if (before) await before();
  await g.p.mouse.up();
  await g.p.waitForTimeout(260);
}

/* =================== as contas =================== */
async function contas() {
  const g = await t.open('contas', PC);
  const { js, step, p } = g;
  await step('4 000 operações ao acaso: a lista é sempre a que devia, e o contexto fica inteiro', async () => {
    const bad = await js(() => {
      const P = V.player;
      const all = [...V.lib.tracks.keys()];
      let s = 11;
      const rnd = (n) => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) >> 9) % n;
      const some = () => Array.from({ length: 1 + rnd(3) }, () => all[rnd(all.length)]);
      const fresh = () => {
        const ids = Array.from({ length: 1 + rnd(14) }, () => all[rnd(all.length)]); // com repetidas, como numa playlist
        const pos = rnd(ids.length);
        P.ctx = { ids, order: [...ids.keys()], pos, src: { type: 'songs' }, past: [] };
        P.queue = [];
        P.shuffle = false;
        return { queue: [], rest: ids.slice(pos + 1), now: ids[pos], out: new Set() };
      };
      let m = fresh();
      const sorted = (l) => [...l].sort().join();
      for (let i = 0; i < 4000; i++) {
        const n = m.queue.length;
        // A ordem completa preserva o lugar de quem foi posto na fila. Se sair da fila
        // antes de tocar, volta a aparecer ali. Só a projeção visível recebe comandos.
        const visible = () => m.rest.map((id, j) => j).filter((j) => !P.shuffle || !m.queue.includes(m.rest[j]));
        const indices = visible();
        const total = n + indices.length;
        const op = rnd(12);
        let what = '';
        if (op === 0 && !rnd(4)) (m = fresh()), (what = 'outra lista');
        else if (op === 1) {
          const ids = some();
          P.addToQueue(ids), m.queue.push(...ids), (what = 'adicionar à fila');
        } else if (op === 2) {
          const ids = some();
          P.playNext(ids), m.queue.unshift(...ids), (what = 'tocar a seguir');
        } else if (op === 3 && !rnd(6)) P.clearQueue(), (m.queue = []), (what = 'limpar');
        else if (op === 4 && !rnd(3)) {
          // O aleatório refaz o resto: uma vez cada música do contexto, menos a atual e as tiradas à mão.
          const want = [...new Set(P.ctx.ids)].filter((id) => id !== m.now && !m.out.has(id));
          P.setShuffle(!P.shuffle);
          const rest = P.ctx.order.slice(P.ctx.pos + 1).map((j) => P.ctx.ids[j]);
          if (P.shuffle && sorted(rest) !== sorted(want)) return `${i}: o aleatório perdeu ou repetiu alguma`;
          m.rest = rest;
          what = 'aleatório';
        } else if (op <= 6 && total) {
          const k = rnd(total);
          P.removeAhead(k);
          k < n ? m.queue.splice(k, 1) : m.out.add(m.rest.splice(indices[k - n], 1)[0]);
          what = `tirar ${k} de ${total}`;
        } else {
          const [a, b] = [rnd(total + 2) - 1, rnd(total + 2) - 1]; // também fora da lista: não pode fazer nada
          P.moveAhead(a, b);
          what = `mover ${a} para ${b} (fila ${n}, total ${total})`;
          if (a !== b && a >= 0 && b >= 0 && a < total && b < total) {
            if (a < n && b < n) m.queue.splice(b, 0, m.queue.splice(a, 1)[0]);
            else if (a >= n && b >= n) m.rest.splice(indices[b - n], 0, m.rest.splice(indices[a - n], 1)[0]);
            else if (a >= n) m.queue.splice(b, 0, m.rest.splice(indices[a - n], 1)[0]);
            else {
              const id = m.queue.splice(a, 1)[0];
              const at = indices[b - n] + 1;
              const old = P.shuffle ? m.rest.indexOf(id) : -1;
              if (old >= 0) m.rest.splice(old, 1);
              m.rest.splice(at - (old >= 0 && old < at), 0, id);
            }
          }
        }
        const up = P.upcoming(Infinity);
        const c = P.ctx;
        if (up.queue.join() !== m.queue.join() || up.next.join() !== visible().map((j) => m.rest[j]).join()) return `${i}, ${what}: a lista saiu diferente`;
        if (c.ids.length !== c.order.length || sorted(c.order) !== sorted([...c.ids.keys()]) || c.ids[c.order[c.pos]] !== m.now) return `${i}, ${what}: o contexto ficou torto`;
      }
      return '';
    });
    ok(!bad, bad);
  });
  await step('a ordem arrumada, e o que saiu dela, continuam assim depois de recarregar', async () => {
    const was = await set(g, 3);
    await js(() => (V.player.moveAhead(8, 1), V.player.moveAhead(0, 9), V.player.removeAhead(12), V.player.moveAhead(5, 11)));
    const now = await ahead(g);
    ok(now.length === was.length - 1, 'devia ter saído uma');
    await js(() => V.player.flush());
    await p.reload();
    await p.waitForSelector('html.ready', { timeout: 30000 });
    eq(await ahead(g), now, 'a lista depois de recarregar');
  });
  await g.close();
}

/* =================== a fila da Clássica, no computador =================== */
async function classica() {
  const g = await t.open('clássica', { viewport: { width: 1360, height: 1000 } });
  const { js, step, p, until } = g;
  const Q = (n) => `#queue-b [data-n="${n}"]`;
  const song = () => js(() => V.player.current);
  let list;
  await step('arrastar com o mouse muda a ordem; a música que toca continua, e um clique ainda toca', async () => {
    list = await set(g, 2);
    await js(() => V.ui.toggleQueue(true));
    await p.waitForSelector(Q(5));
    const now = await song();
    await pull(g, Q(5), Q(3), async () => {
      const y = await js(() => [3, 4].map((n) => document.querySelector(`#queue-b [data-n="${n}"]`).style.transform));
      ok(y.every((v) => /translate\(0px, \d/.test(v)), 'as de baixo deviam abrir lugar: ' + y);
    });
    eq(await ahead(g), (list = moved(list, 5, 3)), 'subir duas linhas');
    await pull(g, Q(2), Q(6));
    eq(await ahead(g), (list = moved(list, 2, 6)), 'descer quatro linhas');
    ok((await song()) === now && !(await js(() => V.player.isOn())), 'arrastar não devia tocar nada');
    eq(await js(() => document.querySelectorAll('#queue-b .lift, #queue-b [style*="transform"]').length + '|' + document.querySelector('#queue-b').className), '0|queue-b', 'restos do arrasto');
    await p.mouse.click(...(await mid(g, `${Q(4)} .cover`)));
    await until((x) => V.lib.tracks.get(V.player.current).title === x, plain(list)[4], 'o clique tocar a música da linha');
  });
  await step('entre a fila e o resto: a que sobe passa a ser da fila, e a que desce sai dela', async () => {
    list = await set(g, 2);
    await pull(g, Q(4), Q(0));
    eq(await ahead(g), ['*' + list[4], ...moved(list, 4, 0).slice(1)], 'subir até a fila');
    list = await ahead(g);
    await pull(g, Q(1), Q(5));
    eq(await ahead(g), moved(list, 1, 5).map((x) => (x === list[1] ? x.slice(1) : x)), 'descer da fila');
  });
  await step('Esc no meio do arrasto põe a música de volta; soltar no mesmo lugar não muda nada', async () => {
    list = await set(g);
    await pull(g, Q(2), Q(7), () => p.keyboard.press('Escape'));
    eq(await ahead(g), list, 'depois do Esc');
    ok(!(await js(() => document.querySelector('#queue').hidden)), 'o Esc era só do arrasto');
    await pull(g, Q(3), Q(3));
    eq(await ahead(g), list, 'solta no mesmo lugar');
  });
  await step('a música acaba no meio do arrasto: quem se move é a mesma música, e não a que ficou no lugar dela', async () => {
    list = await set(g);
    await pull(g, Q(6), Q(3), () => js(() => void V.player.next()));
    eq(await ahead(g), moved(list.slice(1), 5, 2), 'a lista andou uma');
    await js(() => V.player.pause());
  });
  await step('teclado: setas andam, Alt + ↑ ↓ mudam a ordem com o foco junto, Delete tira', async () => {
    list = await set(g, 2);
    await p.focus('#queue-b [data-act="q-clear"]');
    await p.keyboard.press('Tab');
    const at = () => js(() => [document.activeElement.dataset.act, +document.activeElement.dataset.i, document.activeElement.textContent]);
    await p.keyboard.press('Home');
    eq(await at(), ['q-play', 0, plain(list)[0]], 'o Tab entra na lista, e Home leva à primeira');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowDown');
    await p.keyboard.press('ArrowDown');
    eq(await at(), ['q-play', 3, list[3]], 'três setas para baixo');
    const x = list[3];
    await p.keyboard.press('Alt+ArrowDown');
    await p.keyboard.press('Alt+ArrowDown');
    eq([await ahead(g), await at()], [moved(list, 3, 5), ['q-play', 5, x]], 'Alt + ↓ duas vezes');
    for (let i = 0; i < 4; i++) await p.keyboard.press('Alt+ArrowUp');
    eq([(await ahead(g))[1], await at()], ['*' + x, ['q-play', 1, x]], 'Alt + ↑ até a fila');
    await p.keyboard.press('Delete');
    list = await ahead(g);
    eq([list.includes('*' + x), (await at())[1]], [false, 1], 'Delete');
    await p.keyboard.press('End');
    await p.keyboard.press('Delete');
    eq((await at())[1], list.length - 2, 'tirar a última deixa o foco na que virou última');
  });
  await step('o foco do teclado segue a música quando a lista anda', async () => {
    list = await set(g);
    await p.focus('#queue-b [data-act="q-save"]');
    await p.keyboard.press('Tab');
    await p.keyboard.press('Tab');
    await p.keyboard.press('Home');
    for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowDown');
    ok((await js(() => document.activeElement.textContent)) === list[4], 'o foco devia estar na quinta');
    await js(() => void V.player.next());
    await until((x) => V.lib.tracks.get(V.player.current).title === x, list[0], 'a próxima');
    eq(await js(() => [document.activeElement.textContent, +document.activeElement.dataset.i]), [list[4], 3], 'depois de a lista andar');
    await js(() => V.player.pause());
  });
  await step('o ⋯ de uma música do resto: tocar dali, passar para a frente e tirar; na fila, quem tira é o ✕', async () => {
    list = await set(g, 1);
    const open = async (n) => {
      await p.hover(Q(n));
      await p.click(`${Q(n)} .x`);
    };
    const items = () => js(() => [...document.querySelectorAll('#layer .menu button span:first-of-type')].map((x) => x.textContent));
    await open(4);
    ok((await items()).includes('Tirar de “A seguir”') && !(await items()).includes('Adicionar à fila'), 'itens do menu: ' + (await items()));
    await g.menu('Tirar de “A seguir”');
    list.splice(4, 1);
    eq(await ahead(g), list, 'tirar pelo menu');
    await open(3);
    await g.menu('Tocar a seguir');
    eq(plain(await ahead(g)), plain(moved(list, 3, 0)), 'tocar a seguir');
    list = await ahead(g);
    // Com o menu aberto, a música acaba: a escolha vale para a mesma música.
    await open(5);
    await js(() => void V.player.next());
    await g.menu('Tirar de “A seguir”');
    eq(await ahead(g), list.slice(1).filter((x) => x !== list[5]), 'a lista andou com o menu aberto');
    await js(() => V.player.pause());
    await p.mouse.click(...(await mid(g, `${Q(0)} .cover`)), { button: 'right' });
    ok(!(await items()).some((x) => /^Tirar|Tocar a seguir/.test(x)), 'na primeira da fila: ' + (await items()));
    await p.keyboard.press('Escape');
    await open(0);
    eq((await ahead(g)).filter((x) => x[0] === '*').length, list.filter((x) => x[0] === '*').length - 2, 'o ✕ tira da fila');
  });
  await step('“Limpar fila” tem volta', async () => {
    list = await set(g, 4);
    await p.click('#queue-b [data-act="q-clear"]');
    ok(!(await ahead(g)).some((x) => x[0] === '*'), 'a fila devia ficar vazia');
    await p.locator('#toasts .toast button', { hasText: 'Desfazer' }).last().click();
    eq(await ahead(g), list, 'Desfazer');
  });
  await step('em “Tocando agora”, a aba A seguir é a mesma lista', async () => {
    list = await set(g, 2);
    await js(() => (V.ui.toggleQueue(false), V.ui.openNp('queue')));
    await p.waitForTimeout(350);
    await pull(g, '#np-panel [data-n="4"]', '#np-panel [data-n="1"]');
    eq(plain(await ahead(g)), plain(moved(list, 4, 1)), 'arrastar no painel');
    await js(() => V.ui.closeNp());
  });
  await g.close();
}

/* =================== "A seguir" no Modo CD, no computador =================== */
async function rio() {
  const g = await t.open('modo cd', { viewport: { width: 1360, height: 820 } });
  const { js, step, p, until } = g;
  const C = (n) => `#fx-cards [data-n="${n}"]`;
  let list;
  await step('a linha puxada muda de lugar, sem tocar nada; um clique nela toca', async () => {
    list = await set(g, 1);
    await js(() => { V.ui.settings.visual = 'tocando'; V.fluxo.show(true); V.fluxo.ahead(); });
    await p.waitForTimeout(500);
    ok(await p.locator(C(3)).isVisible(), 'a lista devia estar à vista');
    list = await ahead(g); // no Modo CD, a coleção inteira toca CD por CD (2.8)
    const now = await js(() => V.player.current);
    await pull(g, C(3), C(1));
    eq(await ahead(g), (list = moved(list, 3, 1)), 'subir duas');
    await pull(g, C(1), C(4));
    eq(await ahead(g), (list = moved(list, 1, 4)), 'descer três');
    ok((await js(() => V.player.current)) === now, 'arrastar não devia tocar nada');
    await p.click(`${C(2)} .cover`);
    await until((x) => V.lib.tracks.get(V.player.current).title === x, list[2], 'o clique tocar a linha');
    await js(() => V.player.pause());
  });
  await step('teclado: ↑ ↓, Home e End andam pela lista; Alt + ↑ ↓ e Delete arrumam, com o foco na mesma música', async () => {
    list = await set(g, 1);
    await p.waitForTimeout(150);
    await js(() => V.fluxo.ahead(true));
    for (const k of ['End', 'Home', 'ArrowDown', 'ArrowDown']) await p.keyboard.press(k);
    const at = () => js(() => [document.activeElement.querySelector('b').textContent, +document.activeElement.closest('.fx-cell').dataset.n]);
    const x = list[2];
    eq(await at(), [x, 2], 'a terceira linha');
    await p.keyboard.press('Alt+ArrowDown');
    eq([await ahead(g), await at()], [moved(list, 2, 3), [x, 3]], 'Alt + ↓');
    await p.keyboard.press('Delete');
    eq([(await ahead(g)).includes(x), (await at())[1]], [false, 3], 'Delete');
  });
  await g.close();
}

/* =================== celular =================== */
async function celular() {
  const g = await t.open('celular', PHONE);
  const { js, step, p, until, touch, swipe } = g;
  let list;
  // Leva o dedo da alça da linha a até o meio da linha b.
  const drag = async (a, b, o) => {
    const [x, y0] = await mid(g, `${a} .grip`);
    const [, y1] = await mid(g, b);
    await swipe(x, y0, x, y1, { steps: 12, hold: 60, ...o });
    await p.waitForTimeout(260);
  };
  const top = (sel) => js((s) => document.querySelector(s).scrollTop, sel);
  for (const [where, box, show] of [
    ['em “Tocando agora”', '#np-panel', () => js(() => V.ui.openNp('queue'))],
    ['no Modo CD', '#fx-cards', () => js(() => (V.ui.closeNp(), V.fluxo.show(true), V.fluxo.ahead()))],
  ]) {
    const R = (n) => `${box} [data-n="${n}"]`;
    await step(`${where}, a alça ≡ muda a ordem com o dedo, e puxar o resto da linha rola a lista`, async () => {
      list = await set(g, 2);
      await show();
      await p.waitForTimeout(700);
      list = await ahead(g); // no Modo CD, a coleção inteira toca CD por CD (2.8)
      await drag(R(2), R(1));
      eq(plain(await ahead(g)), plain(moved(list, 2, 1)), 'subir uma');
      list = await ahead(g);
      await drag(R(0), R(2));
      eq(plain(await ahead(g)), plain(moved(list, 0, 2)), 'descer duas');
      list = await ahead(g);
      ok(await js(() => !document.querySelector('.moving, .lift') && !V.player.isOn()), 'restos do arrasto, ou uma música que começou');
      const r = await p.locator(R(2)).boundingBox();
      await swipe(r.x + 120, r.y + 20, r.x + 124, r.y - 180, { steps: 10, hold: 80 });
      await p.waitForTimeout(300);
      ok((await top(box)) > 60, 'a lista devia ter rolado');
      eq(await ahead(g), list, 'rolar não muda a ordem');
    });
    await step(`${where}, levar a música até a borda rola a lista`, async () => {
      await js((s) => (document.querySelector(s).scrollTop = 0), box);
      const b = await p.locator(box).boundingBox();
      const [x, y] = await mid(g, `${R(1)} .grip`);
      await touch('touchStart', x, y);
      for (let i = 1; i <= 10; i++) {
        await touch('touchMove', x, y + ((b.y + b.height - 6 - y) * i) / 10);
        await p.waitForTimeout(14);
      }
      await until((s) => document.querySelector(s).scrollTop > 220, box, 'a lista rolar com o dedo parado na borda');
      await touch('touchEnd');
      await p.waitForTimeout(260);
      const now = plain(await ahead(g));
      const it = plain(list)[1]; // a mesma música pode estar também mais adiante, na lista
      const to = [now.lastIndexOf(it), now.indexOf(it)].find((k) => String(plain(moved(list, 1, k))) === String(now)) ?? now.indexOf(it);
      ok(to > 5, `a música devia ter descido bastante: ficou em ${to}`);
      eq(now, plain(moved(list, 1, to)), 'só ela muda de lugar');
    });
    await step(`${where}, o sistema toma o toque no meio: nada muda; e o ✕ e o ⋯ estão à vista`, async () => {
      list = await set(g, 2);
      await js((s) => (document.querySelector(s).scrollTop = 0), box);
      const [x, y] = await mid(g, `${R(2)} .grip`);
      await touch('touchStart', x, y);
      for (let i = 1; i <= 6; i++) await touch('touchMove', x, y - i * 15);
      await touch('touchCancel');
      await p.waitForTimeout(260);
      eq(await ahead(g), list, 'depois do cancelamento');
      ok(await js(() => !document.querySelector('.moving, .lift')), 'a linha devia ter pousado');
      const side = (n) => `${R(n)} :is(.x, .fx-side)`;
      for (const n of [0, 2]) {
        const r = await js((s) => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return { op: +getComputedStyle(e.parentElement).opacity, w: b.width, h: b.height, hit: e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)) }; }, side(n));
        ok(r.op === 1 && r.w >= 44 && r.h >= 44 && r.hit, `o botão da linha ${n}: ${JSON.stringify(r)}`);
      }
      await p.locator(side(0)).tap();
      await until((n) => V.player.queue.length === n, 1, 'o ✕ tirar da fila');
      await p.waitForTimeout(150);
      await p.locator(side(3)).tap();
      await g.menu('Tirar de “A seguir”');
      list.splice(0, 1);
      list.splice(3, 1);
      eq(await ahead(g), list, 'tirar pelo ⋯');
    });
  }
  await step('no Modo CD, puxar a alça da primeira música para baixo não fecha a lista', async () => {
    list = await set(g);
    await js(() => (document.querySelector('#fx-cards').scrollTop = 0));
    await drag('#fx-cards [data-n="0"]', '#fx-cards [data-n="3"]');
    ok(await js(() => V.fluxo.state().open), 'a lista fechou');
    eq(await ahead(g), moved(list, 0, 3), 'descer três');
  });
  await g.close();
}

/* =================== o que está tocando =================== */
async function tocando() {
  const g = await t.open('tocando', PC);
  const { js, step, p, until } = g;
  const shows = (sel, want) => until(([s, w]) => document.querySelector(s).dataset.face === w, [sel, want], `o botão virar ${want}`);
  const face = (sel) => js((s) => { const b = document.querySelector(s); return [b.dataset.face, b.getAttribute('aria-label')]; }, sel);
  const now = () => js(() => ({ id: V.player.current, at: V.player.time(), on: V.player.isOn() }));
  const album = (title) => js((t) => [...V.lib.albums.values()].find((a) => a.title === t).id, title);
  await step('na página do álbum que toca, o botão grande pausa e continua do mesmo ponto; na linha da música, também', async () => {
    const id = await album('Janela Aberta');
    await js((id) => V.ui.go({ v: 'album', id }), id);
    await p.waitForSelector('#view .actions .play');
    eq(await face('#view .actions .play'), ['play', 'Tocar'], 'antes de tocar');
    await p.click('#view .actions .play');
    await g.playing();
    eq(await face('#view .actions .play'), ['pause', 'Pausar'], 'tocando');
    await until(() => V.player.time() > 0.8, null, 'a música andar');
    await p.click('#view .actions .play');
    await shows('#view .actions .play', 'play');
    const a = await now();
    eq([await face('#view .actions .play'), a.on], [['play', 'Tocar'], false], 'pausada');
    await p.click('#view .actions .play');
    await until((at) => V.player.isPlaying() && V.player.time() > at + 0.2, a.at, 'continuar de onde parou');
    ok((await now()).id === a.id, 'continuar não devia trocar de música');
    const row = p.locator('#view .tr.on');
    await row.hover();
    ok((await row.locator('.pb').getAttribute('aria-label')).startsWith('Pausar '), 'a linha da música que toca devia dizer Pausar');
    await row.locator('.pb').click();
    await until(() => !V.player.isOn() && document.querySelector('#view .tr.on .pb').getAttribute('aria-label').startsWith('Tocar '), null, 'o botão da linha pausar');
  });
  await step('nos cartões, só o do que toca mostra a pausa; o de outro álbum troca de música', async () => {
    const [mine, other] = [await album('Janela Aberta'), await album('Maré Mansa')];
    await js(() => (V.player.play(), V.ui.go('albuns')));
    await g.playing();
    await until(() => document.querySelectorAll('#view .fab').length > 3, null, 'os cartões');
    const fab = (id) => `#view .fab[data-ctx="album:${id}"]`;
    eq(await js(() => [...document.querySelectorAll('#view .fab[data-face="pause"]')].map((b) => b.dataset.ctx)), ['album:' + mine], 'os que mostram a pausa');
    await p.locator(fab(mine)).locator('xpath=ancestor::div[contains(@class,"card")]').hover();
    await p.click(fab(mine));
    ok(!(await now()).on, 'devia pausar');
    await p.locator(fab(other)).locator('xpath=ancestor::div[contains(@class,"card")]').hover();
    await p.click(fab(other));
    await g.playing();
    eq([await face(fab(mine)), await face(fab(other))], [['play', 'Tocar Janela Aberta'], ['pause', 'Pausar Maré Mansa']], 'depois de trocar');
  });
  await step('no encarte do Modo CD, o ▶ do CD que toca também; o de outro CD troca de música', async () => {
    const [mine, other] = [await album('Maré Mansa'), await album('Janela Aberta')];
    const open = async (id) => {
      await js((id) => (V.fluxo.show(true), V.fluxo.encarte.pick('album:' + id)), id);
      await p.waitForSelector(`.cd-leaf .play[data-ctx="album:${id}"]`);
    };
    await open(mine);
    eq((await face('.cd-leaf .play'))[0], 'pause', 'o CD que toca');
    await p.click('.cd-leaf .play');
    await shows('.cd-leaf .play', 'play');
    const was = await now();
    ok(!was.on, 'o botão do encarte devia pausar');
    await p.click('.cd-leaf .play');
    await g.playing();
    eq([(await face('.cd-leaf .play'))[0], (await now()).id], ['pause', was.id], 'e continuar a mesma música');
    await open(other);
    eq((await face('.cd-leaf .play'))[0], 'play', 'o de outro CD');
    await p.click('.cd-leaf .play');
    await until((id) => V.player.isPlaying() && V.player.ctx.src.id === id, other, 'tocar o outro CD', COMPOSE);
    await js(() => V.fluxo.show(false));
  });
  await step('a playlist que toca acompanha o que se põe e se tira dela; o que saiu de "A seguir" à mão não volta', async () => {
    const ids = await js(() => {
      const ids = V.lib.sorted([...V.lib.tracks.keys()], 'title');
      window.__pl = V.lib.createPlaylist('Noite no Mirante', ids.slice(0, 5));
      V.ui.playCtx('playlist:' + window.__pl.id, { index: 0 });
      return ids;
    });
    await g.playing();
    await js(() => V.player.pause());
    const names = (list) => js((l) => l.map((id) => V.lib.tracks.get(id).title), list);
    eq(await ahead(g), await names(ids.slice(1, 5)), 'o começo');
    await js((id) => V.lib.addToPlaylist(window.__pl.id, [id]), ids[7]);
    eq(await ahead(g), await names([...ids.slice(1, 5), ids[7]]), 'a música nova entra no fim');
    await js(() => V.player.removeAhead(1));
    await js((id) => V.lib.addToPlaylist(window.__pl.id, [id]), ids[8]);
    eq(await ahead(g), await names([ids[1], ids[3], ids[4], ids[7], ids[8]]), 'a tirada de "A seguir" não volta');
    await js((id) => V.lib.removeFromPlaylist(window.__pl.id, window.__pl.ids.indexOf(id)), ids[3]);
    eq(await ahead(g), await names([ids[1], ids[4], ids[7], ids[8]]), 'a tirada da playlist sai');
    // Desfazer devolve cada uma ao lugar dela: a que ainda ia tocar, a que já tocou, e a que está tocando não vira duas.
    const undo = () => js(() => document.querySelector('.toast [data-act="toast"], .toast button').click());
    const drop = (list) => js((list) => V.ui.removeMany(window.__pl.id, list), list);
    await js(() => (V.player.next(), V.player.pause()));
    await drop([ids[0], ids[1], ids[4]]);
    eq(await ahead(g), await names([ids[7], ids[8]]), 'três a menos');
    await undo();
    eq([await ahead(g), await js(() => V.player.peek(-1))], [await names([ids[4], ids[7], ids[8]]), ids[0]], 'desfazer');
    await js(() => V.player.setShuffle(true));
    await js((id) => V.lib.addToPlaylist(window.__pl.id, [id]), ids[9]);
    ok((await ahead(g)).includes((await names([ids[9]]))[0]), 'com o aleatório, também entra');
    await js(() => V.player.setShuffle(false));
  });
  await step('a busca encontra playlists pelo nome, na Clássica e no Modo CD', async () => {
    await js(() => V.ui.setQuery('mirante'));
    await p.waitForSelector('#results .best');
    eq(await js(() => [document.querySelector('#results .best .nm').textContent, document.querySelector('#results .best .fab').dataset.ctx === 'playlist:' + window.__pl.id]), ['Noite no Mirante', true], 'o melhor resultado');
    await p.click('#results .best .nm');
    await until(() => V.ui.route.v === 'playlist' && V.ui.route.id === window.__pl.id, null, 'abrir a playlist');
    await js(() => (V.fluxo.show(true), V.fluxo.encarte.find()));
    await p.fill('.cd-find input', 'mirante');
    await until(() => [...document.querySelectorAll('.cd-find .fx-card b')].some((b) => b.textContent === 'Noite no Mirante'), null, 'aparecer em Procurar');
    await js(() => (V.ui.closeDialogs(), V.fluxo.show(false)));
  });
  await g.close();
}

/* =================== o aleatório =================== */
// As regras (decididas com a pessoa que usa): um sorteio puro; cada música toca uma vez só, mesmo ligando no meio da lista;
// quando todas tocaram, para (com "repetir tudo", recomeça noutra ordem); escolher uma música não recomeça o sorteio.
async function aleatorio() {
  const g = await t.open('aleatório', PC);
  const { js, step, p, until } = g;
  const SRC = { type: 'songs', id: 'songs', name: 'Músicas' };
  // Nas contas, nenhum arquivo abre: a música de cada passo fica "abrindo", e o seguinte vem na hora.
  const still = (on) =>
    js((on) => {
      window.__file = window.__file || V.lib.getFile;
      V.lib.getFile = on ? () => new Promise(() => {}) : window.__file;
    }, on);
  // Começa a lista (os títulos das músicas de exemplo, em ordem).
  const begin = (opts = {}) =>
    js(({ n = 15, index = 0, shuffle = false, repeat = 'off', ids, src }) => {
      const P = V.player;
      P.setShuffle(false);
      P.clearQueue();
      while (P.repeat !== repeat) P.cycleRepeat();
      ids = ids || V.lib.sorted([...V.lib.tracks.keys()], 'title').slice(0, n);
      P.playContext(ids, index, src, { shuffle });
      return ids;
    }, { src: SRC, ...opts });
  const walk = (n) => js((n) => Array.from({ length: n }, () => (V.player.next(), V.player.current)), n);
  const back = () => js(() => (V.player.prev(true), V.player.current));
  const rest = () => js(() => V.player.upcoming(Infinity).next);
  const cur = () => js(() => V.player.current);
  const sorted = (l) => [...l].sort();

  await step('ligar no meio da lista: só vêm as que ainda não tocaram, e a que toca continua', async () => {
    const ids = await begin();
    await walk(6); // tocaram as 6 primeiras, e a sétima está tocando
    await g.playing();
    await until(() => V.player.time() > 0.3, null, 'a música andar');
    const at = await js(() => V.player.time());
    const orders = new Set();
    for (let i = 0; i < 12; i++) {
      await js(() => (V.player.setShuffle(false), V.player.setShuffle(true)));
      const next = await rest();
      eq(sorted(next), sorted(ids.slice(7)), 'as que vêm');
      orders.add(String(next));
    }
    ok(orders.size > 9, 'cada vez que liga, a ordem devia ser outra');
    ok((await cur()) === ids[6] && (await js((at) => V.player.isPlaying() && V.player.time() >= at, at)), 'a música que toca não devia parar nem recomeçar');
  });
  await step('quando todas tocaram, para sozinho, com outra ordem pronta para quando a pessoa der play', async () => {
    await begin({ n: 6, index: null, shuffle: true });
    const was = [await cur(), ...(await walk(5))];
    eq([new Set(was).size, (await rest()).length], [6, 0], 'as seis, uma vez cada');
    await g.playing();
    await js(() => V.player.seek(V.player.duration() - 0.6)); // a última acaba sozinha
    await until((id) => V.player.current !== id && !V.player.isOn(), was[5], 'parar no fim');
    await p.waitForTimeout(500);
    ok(!(await js(() => V.player.isOn() || V.player.time() > 0)), 'devia continuar parado, no começo da música');
    const now = [await cur(), ...(await rest())];
    eq(sorted(now), sorted(was), 'as mesmas seis esperando');
    // Escolher uma agora não gasta a que estava pronta, e que ainda não tocou.
    await js(() => V.player.playAhead(3));
    eq([await cur(), await rest()], [now[4], [...now.slice(0, 4), now[5]]], 'a escolhida, e as outras cinco ainda por vir');
  });
  await still(true);
  await step('é um sorteio puro: toda ordem tem a mesma chance, e toda música, a de ser a primeira', async () => {
    const got = await js((src) => {
      const P = V.player;
      const real = Math.random;
      Math.random = V.u.rng(5); // sempre os mesmos números: o resultado não muda de uma vez para outra
      const ids = [...V.lib.tracks.keys()].slice(0, 5);
      const orders = {};
      const first = {};
      for (let i = 0; i < 1200; i++) {
        P.setShuffle(false);
        P.ctx = { ids, order: [...ids.keys()], pos: 0, src, past: [] };
        P.setShuffle(true);
        const k = P.ctx.order.join('');
        orders[k] = (orders[k] || 0) + 1;
        if (i % 2) continue;
        P.playContext(ids, null, src, { shuffle: true });
        first[P.current] = (first[P.current] || 0) + 1;
      }
      Math.random = real;
      return { orders: Object.values(orders), first: Object.values(first) };
    }, SRC);
    // 24 ordens possíveis em 1 200 sorteios: 50 de cada; 5 músicas em 600: 120 de cada.
    ok(got.orders.length === 24 && got.orders.every((n) => n > 25 && n < 80), 'as ordens: ' + got.orders);
    ok(got.first.length === 5 && got.first.every((n) => n > 85 && n < 155), 'quem começa: ' + got.first);
  });
  await step('"anterior" volta pelas que tocaram, mesmo com o aleatório ligado no caminho, e "próxima" segue pela mesma ordem', async () => {
    const ids = await begin();
    await walk(4);
    await js(() => V.player.setShuffle(true));
    ok((await js(() => V.player.peek(-1))) === ids[3], 'a capa de antes devia ser a da que tocou antes');
    eq([await back(), await back(), await back()], [ids[3], ids[2], ids[1]], 'voltar três');
    eq(await walk(3), [ids[2], ids[3], ids[4]], 'e ir em frente de novo');
    const next = await rest();
    eq([await walk(3), await back(), await rest()], [next.slice(0, 3), next[1], next.slice(2)], 'seguir e voltar no aleatório');
    await begin({ index: null, shuffle: true });
    const first = await cur();
    ok((await js(() => V.player.peek(-1))) === null && (await back()) === first, 'na primeira do sorteio não há anterior');
  });
  await step('escolher uma música, na lista ou em "A seguir", não recomeça o sorteio: as que tocaram não voltam e nenhuma se perde', async () => {
    const ids = await begin({ n: 14, index: null, shuffle: true });
    const heard = [await cur(), ...(await walk(3))];
    const next = await rest();
    // Na lista: uma que ainda ia tocar, e depois uma que já tocou.
    const pick = (id) => js(([ids, id, src]) => V.player.playContext(ids, ids.indexOf(id), src), [ids, id, SRC]);
    await pick(next[5]);
    next.splice(5, 1);
    eq(await rest(), next, 'as que faltavam, na ordem em que estavam');
    await pick(heard[1]);
    eq([await cur(), await rest()], [heard[1], next], 'ouvir de novo uma que tocou não mexe nas outras');
    // Em "A seguir": as de antes dela continuam lá.
    await js(() => V.player.playAhead(4));
    eq([await cur(), await rest()], [next[4], next.filter((_, i) => i !== 4)], 'a escolhida em "A seguir"');
    next.splice(4, 1);
    // Voltar e escolher outra: a que tocava antes de voltar também não vem de novo.
    const was = await cur();
    await back();
    await js(() => V.player.playAhead(3)); // a 0 é a que tocava
    ok((await cur()) === next[2] && !(await rest()).includes(was), 'a de antes de voltar não devia vir de novo');
    next.splice(2, 1);
    // A lista ganhou uma música e perdeu outra: a nova entra no sorteio, e o resto continua como estava.
    const plus = await js((ids) => V.lib.sorted([...V.lib.tracks.keys()], 'title').find((id) => !ids.includes(id)), ids);
    const list = [...ids.filter((id) => id !== next[0]), plus];
    await js(([ids, id, src]) => V.player.playContext(ids, ids.indexOf(id), src), [list, next[1], SRC]);
    const got = await rest();
    eq([got.filter((id) => id !== plus), got.length], [next.slice(2), next.length - 1], 'a lista mudada');
    // Outra lista, ou a mesma pelo menu ("Tocar no aleatório"): sorteio novo, com todas.
    await js(([ids, src]) => V.player.playContext(ids, null, src, { shuffle: true }), [ids, SRC]);
    eq(sorted([await cur(), ...(await rest())]), sorted(ids), 'começar de novo traz todas');
  });
  await step('a mesma música duas vezes na playlist, ou também na fila, toca uma vez só', async () => {
    const all = await begin();
    const ids = [...all.slice(0, 5), ...all.slice(1, 3)]; // a segunda e a terceira aparecem de novo no fim
    await begin({ ids, index: null, shuffle: true });
    eq(sorted([await cur(), ...(await rest())]), sorted(all.slice(0, 5)), 'uma de cada');
    const next = await rest();
    await js((id) => V.player.addToQueue([id]), next[2]);
    eq([(await walk(1))[0], await rest()], [next[2], next.filter((id) => id !== next[2])], 'ao tocar pela fila, sai do resto');
    // Puxar da fila para o meio do resto uma que já ia tocar: ela só muda de lugar.
    const left = await rest();
    await js((id) => (V.player.addToQueue([id]), V.player.moveAhead(0, 1)), left[2]);
    eq(await rest(), [left[0], left[2], left[1]], 'não vira duas');
  });
  await step('repetir tudo: cada volta toca todas uma vez, noutra ordem, e não começa pela que acabou de tocar', async () => {
    const ids = await begin({ n: 5, index: null, shuffle: true, repeat: 'all' });
    let last = [await cur(), ...(await walk(4))];
    let same = 0;
    for (let i = 0; i < 60; i++) {
      const now = await walk(5);
      eq(sorted(now), sorted(ids), `volta ${i}`);
      ok(now[0] !== last[4], 'a que acabou de tocar não devia ser a primeira');
      same += String(now) === String(last);
      last = now;
    }
    ok(same < 6, 'a ordem devia mudar de uma volta para outra');
  });
  await step('ao acaso, 3 000 ações: nenhuma música volta sozinha antes de a volta acabar, e nenhuma fica sem tocar', async () => {
    // Os mesmos sorteios em toda execução: uma falha se repete, e dá para investigar.
    await js(() => ((window.__rnd = Math.random), (Math.random = V.u.rng(11))));
    const bad = await js((src) => {
      const P = V.player;
      while (P.repeat !== 'all') P.cycleRepeat();
      P.clearQueue();
      const ids = [...V.lib.tracks.keys()].slice(0, 12);
      let s = 3;
      const rnd = (n) => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) >> 9) % n;
      let played; // o que já tocou nesta volta
      let out; // o que a pessoa tirou de "A seguir"
      let redo; // as que "próxima" traz de novo depois de "anterior"
      const start = () => ((played = new Set([P.current])), (out = new Set()), (redo = []));
      P.playContext(ids, null, src, { shuffle: true });
      start();
      let turns = 0;
      for (let i = 0; i < 3000; i++) {
        const { queue, next } = P.upcoming(Infinity);
        const was = P.current;
        const op = rnd(20);
        let what = 'próxima';
        if (op < 10) {
          const end = !queue.length && !next.length;
          P.next();
          if (end) {
            const missing = ids.filter((id) => !played.has(id) && !out.has(id));
            if (missing.length) return `${i}: a volta acabou sem tocar ${missing}`;
            if (P.current === was) return `${i}: a volta nova começou pela que acabou`;
            turns++;
            start();
            // O que foi tirado de "A seguir" saiu desta lista: recomeçar por ela traz todas de volta.
            P.playContext(ids, null, src, { shuffle: true });
            start();
            continue;
          }
          if (!queue.length) {
            const again = redo.pop();
            if (again ? P.current !== again : played.has(P.current)) return `${i}: ${P.current} voltou sozinha`;
          } else if (P.current !== queue[0]) return `${i}: a fila devia vir antes`;
          else redo = redo.filter((id) => id !== P.current); // tocou pela fila: não vem de novo pelo resto
        } else if (op === 10) {
          what = 'anterior';
          const queued = P.fromQueue;
          P.prev(true);
          if (!queued && P.current !== was) redo.push(was);
          if (!played.has(P.current)) return `${i}: anterior trouxe ${P.current}, que não tinha tocado`;
        } else if (op <= 12) {
          what = 'ligar de novo';
          P.setShuffle(false), P.setShuffle(true);
          redo = [];
        } else if (op <= 14 && next.length) {
          what = 'escolher em A seguir';
          const k = rnd(next.length);
          P.playAhead(queue.length + k);
          if (P.current !== next[k]) return `${i}: devia tocar a escolhida`;
          redo = [];
        } else if (op <= 16) {
          what = 'escolher na lista';
          const k = rnd(ids.length);
          P.playContext(ids, k, src);
          if (P.current !== ids[k]) return `${i}: devia tocar a da lista`;
          redo = [];
        } else if (op === 17) {
          what = 'pôr na fila';
          P.addToQueue([ids[rnd(ids.length)]]);
        } else if (op === 18 && next.length && !rnd(3)) {
          what = 'tirar';
          const k = rnd(next.length);
          P.removeAhead(queue.length + k);
          out.add(next[k]);
          redo = redo.filter((id) => id !== next[k]);
        } else if (op === 19 && queue.length && next.length) {
          what = 'da fila para o resto';
          const id = queue[0];
          if (played.has(id) || out.has(id)) continue; // pedir de novo uma que tocou vale
          P.moveAhead(0, queue.length - 1 + rnd(next.length));
        }
        played.add(P.current);
        const now = P.upcoming(Infinity).next;
        const extra = now.filter((id) => played.has(id) && !redo.includes(id));
        if (extra.length) return `${i}, ${what}: ${extra} já tocou e está em "A seguir"`;
        if (new Set(now).size !== now.length) return `${i}, ${what}: repetida em "A seguir"`;
        const manual = P.upcoming(Infinity).queue;
        if (now.some((id) => manual.includes(id))) return i + ': duplicada na fila e no contexto';
        const lost = ids.filter((id) => !played.has(id) && !out.has(id) && !now.includes(id) && !manual.includes(id));
        if (lost.length) return `${i}, ${what}: ${lost} se perdeu`;
      }
      return turns > 20 ? '' : `só ${turns} voltas`;
    }, SRC);
    await js(() => (Math.random = window.__rnd));
    ok(!bad, bad);
  });
  await step('depois de recarregar, continua sabendo o que já tocou; o que a 1.9.10 guardou também serve', async () => {
    await begin({ index: null, shuffle: true });
    const heard = [await cur(), ...(await walk(3))];
    const next = await rest();
    const reload = async () => {
      await p.reload();
      await p.waitForSelector('html.ready', { timeout: 30000 });
      await still(true);
    };
    await js(() => V.player.flush());
    await reload();
    eq([await cur(), await rest()], [heard[3], next], 'a música e o que vem a seguir');
    await js(() => (V.player.setShuffle(false), V.player.setShuffle(true)));
    eq(sorted(await rest()), sorted(next), 'ligando de novo, as que tocaram não voltam');
    const order = await rest();
    await js(() => {
      V.player.flush();
      const s = JSON.parse(localStorage.getItem('vitrola:player'));
      delete s.ctx.past;
      s.at = Date.now() + 60000;
      const old = JSON.stringify(s);
      addEventListener('pagehide', () => localStorage.setItem('vitrola:player', old));
    });
    await reload();
    eq([await cur(), await rest()], [heard[3], order], 'com o estado da versão anterior');
    eq([await back(), await back(), await back()], [heard[2], heard[1], heard[0]], 'voltar pelas que tinham tocado');
  });
  await step('no Modo CD e na Clássica, o botão mostra o mesmo estado, e "A seguir" muda na hora', async () => {
    await begin();
    await walk(2);
    const shown = () => js(() => [...document.querySelectorAll('[data-act="shuffle-toggle"]')].map((b) => b.getAttribute('aria-pressed')));
    await js(() => (V.ui.settings.visual = 'tocando', V.fluxo.show(true)));
    await p.waitForTimeout(500);
    await p.click('#fx-shuffle');
    ok((await shown()).every((v) => v === 'true'), 'todos os botões deviam acender');
    await js(() => V.fluxo.ahead());
    // As cinco primeiras linhas são o que vem a seguir de verdade.
    const cards = (why) =>
      until(() => {
        const next = V.player.upcoming(5).next.map((id) => V.lib.tracks.get(id).title);
        return [...document.querySelectorAll('#fx-cards .fx-cell[data-n] b')].slice(0, 5).map((b) => b.textContent).join() === next.join();
      }, null, why);
    await cards('a lista mudar com ele ligado');
    await p.keyboard.press('s'); // com a lista aberta, o botão dele está em Tocando; a tecla vale em todo lugar
    ok((await shown()).every((v) => v === 'false'), 'todos os botões deviam apagar');
    await cards('a lista voltar à ordem do CD');
    await js(() => V.fluxo.show(false));
  });
  await g.close();
}

/* =================== a música que toca sai da biblioteca =================== */
async function remocao() {
  const g = await t.open('remocao', PC);
  const { js, step, until } = g;
  // Um álbum de verdade tocando (copiado, com faixas que podem ser removidas), a partir da faixa i, com q delas na fila.
  const play = async (i, { q = [], repeat = 'off' } = {}) => {
    await js(async ({ i, q, repeat }) => {
      const P = V.player;
      P.pause();
      P.clearQueue();
      if (P.shuffle) P.setShuffle(false);
      while (P.repeat !== repeat) P.cycleRepeat();
      await V.lib.removeTracks([...V.lib.tracks.values()].filter((x) => x.src === 'blob').map((x) => x.id));
      const wav = (n) => {
        const v = new DataView(new ArrayBuffer(44 + n));
        const w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
        w(0, 'RIFF'), v.setUint32(4, 36 + n, true), w(8, 'WAVE'), w(12, 'fmt ');
        v.setUint32(16, 16, true), v.setUint16(20, 1, true), v.setUint16(22, 1, true), v.setUint32(24, 8000, true);
        v.setUint32(28, 8000, true), v.setUint16(32, 1, true), v.setUint16(34, 8, true), w(36, 'data'), v.setUint32(40, n, true);
        return new Uint8Array(v.buffer).fill(128, 44);
      };
      await V.lib.importEntries(['Um', 'Dois', 'Três', 'Quatro'].map((x, k) => ({ path: `Trio Garoa/Orvalho/${k + 1} - ${x}.wav`, file: new File([wav(60000 + k * 900)], `${k + 1} - ${x}.wav`, { lastModified: 1 }) })), { mode: 'copy' });
      const ids = V.lib.sorted([...V.lib.tracks.values()].filter((x) => x.src === 'blob').map((x) => x.id), 'title').sort((a, b) => V.lib.tracks.get(a).track - V.lib.tracks.get(b).track);
      window.__ids = ids;
      void P.playContext(ids, i, null);
      if (q.length) P.addToQueue(q.map((k) => ids[k]));
    }, { i, q, repeat });
    await g.playing(['Um', 'Dois', 'Três', 'Quatro'][i]);
  };
  const drop = (...ks) => js((ks) => V.lib.removeTracks(ks.map((k) => window.__ids[k])), ks);
  const now = () => js(() => ({ na: (V.lib.tracks.get(V.player.current) || {}).title || null, tocando: V.player.isOn(), barra: document.querySelector('#bar-title').textContent.trim() }));
  const shows = async (title, why) => {
    await until((x) => V.player.isLoaded() && (V.lib.tracks.get(V.player.current) || {}).title === x && V.player.audio.readyState > 1, title, why);
    eq(await now(), { na: title, tocando: false, barra: title }, why);
    await js(() => V.player.play());
    await g.playing(title); // e o play toca essa mesma
  };
  await step('tirada da biblioteca, a que viria a seguir fica na tela, pausada: no meio e no começo do álbum', async () => {
    await play(1);
    await drop(1);
    await shows('Três', 'depois de tirar a segunda');
    await play(0);
    await drop(0);
    await shows('Dois', 'depois de tirar a primeira');
    await play(1);
    await drop(0, 1);
    await shows('Três', 'depois de tirar as duas primeiras');
  });
  await step('com uma música na fila, é ela que fica; e "repetir uma" não deixa a tela vazia', async () => {
    await play(0, { q: [3] });
    await drop(0);
    await shows('Quatro', 'a da fila');
    eq(plain(await ahead(g)), ['Dois', 'Três', 'Quatro'], 'e o que vem depois dela');
    await play(2, { repeat: 'one' });
    await drop(2);
    await shows('Quatro', 'repetindo uma');
  });
  await step('a última do álbum: a lista acabou, e fica pronta para recomeçar, pausada', async () => {
    await play(3);
    await js(() => {
      window.__fim = 0;
      if (!window.__fimOuve) (window.__fimOuve = true), V.on('play-end', () => window.__fim++);
    });
    await drop(3);
    await shows('Um', 'depois de tirar a última');
    // A pessoa tirou uma música: "Orvalho terminou", com "Tocar de novo", não é o que aconteceu (2.0.4).
    eq(await js(() => window.__fim), 0, 'sem o aviso de que o álbum terminou');
  });
  await step('sem nenhuma da lista, o player fica vazio, sem erro', async () => {
    await play(2);
    await drop(0, 1, 2, 3);
    await until(() => !V.player.current, null, 'o player esvaziar');
    eq((await now()).tocando, false, 'nada tocando');
  });
  await g.close();
}

/* =================== a playlist muda de ordem enquanto toca (2.8.9) =================== */
// O que vem a seguir é o que está abaixo da música que toca, na ordem nova. Quando quem muda de lugar é a própria música que toca, ou
// a playlist inteira é ordenada, o que faltava ouvir continua vindo. O aleatório e uma lista arrumada em "A seguir" não mudam.
async function reordenar() {
  for (const [label, opts] of [['playlist no computador', PC], ['playlist no celular', PHONE]]) {
    const g = await t.open(label, opts);
    const { js, step, p, until } = g;
    // Letras no lugar dos títulos. abre: com os arquivos de verdade; sem eles, cada passo vem na hora.
    const help = (abre) => js((abre) => {
      const P = V.player;
      const ids = V.lib.sorted([...V.lib.tracks.keys()], 'title').slice(0, 8);
      const L = 'ABCDEFGH';
      window.letra = (x) => L[ids.indexOf(x)] || '?';
      window.id = (x) => ids[L.indexOf(x)];
      if (!abre) V.lib.getFile = () => new Promise(() => {});
      // Uma playlist com essas letras, tocando a da posição k.
      window.toca = (letras, k, repeat = 'off') => {
        P.setShuffle(false);
        P.clearQueue();
        while (P.repeat !== repeat) P.cycleRepeat();
        for (const x of [...V.lib.playlists.values()]) if (x.name === 'Ordem') V.lib.deletePlaylist(x.id);
        window.pl = V.lib.createPlaylist('Ordem', [...letras].map(id));
        V.ui.playCtx('playlist:' + pl.id, { index: k });
      };
      window.leva = (x, para) => V.lib.movePlaylistItem(pl.id, pl.ids.indexOf(id(x)), para);
      window.poe = (letras) => V.lib.setPlaylistIds(pl.id, [...letras].map(id));
      window.ve = () => letra(P.current) + ' ' + P.upcoming(Infinity).next.map(letra).join('');
      window.lista = () => pl.ids.map(letra).join('');
    }, abre);
    await help(true);
    const see = async (want, msg) => eq(await js(() => ve()), want, msg);

    await step('arrastar uma música muda a próxima: toca a que a playlist mostra, também depois de recarregar', async () => {
      await js(() => toca('ABCD', 0));
      await g.playing();
      await js(() => leva('D', 1));
      await see('A DBC', 'o que vem');
      await js(() => V.player.pause());
      await p.waitForTimeout(700);
      const was = await js(() => V.player.upcoming(Infinity).next);
      await p.reload();
      await p.waitForSelector('html.ready', { timeout: 20000 });
      eq(await js(() => V.player.upcoming(Infinity).next), was, 'depois de recarregar');
      await js(() => V.player.next());
      await until((id) => V.player.current === id && V.player.isPlaying(), was[0], 'tocar a D', COMPOSE);
      await js(() => V.player.pause());
    });
    await help(false);
    await step('com o dedo ou o teclado, na tela da playlist', async () => {
      await js(() => (toca('ABCDE', 0), V.ui.go({ v: 'playlist', id: pl.id })));
      await p.waitForSelector('.hero h1:text-is("Ordem")');
      if (g.touches) {
        await p.locator('.pl-hint').tap();
        await p.waitForSelector('#mt-b .mt-grip');
        await p.waitForTimeout(400);
        const a = await p.locator('#mt-b .mt-grip').nth(1).boundingBox();
        await g.swipe(a.x + 16, a.y + 22, a.x + 16, a.y + 22 + 125, { steps: 12, hold: 120 });
        await until(() => lista() !== 'ABCDE', null, 'a B descer');
        const l = await js(() => lista());
        await see('A ' + l.slice(1), 'o que vem é o que a playlist mostra');
        await p.locator('[data-mt="close"]').tap();
      } else {
        await p.locator('.tl .tr').nth(3).click({ position: { x: 200, y: 12 } });
        await p.keyboard.press('Alt+ArrowUp');
        await until(() => lista() === 'ABDCE', null, 'a D subir uma');
        await see('A BDCE', 'o que vem');
      }
    });
    await step('uma arrastada vale pelo lugar novo: para cima da que toca, não vem mais; desfazer devolve', async () => {
      await js(() => (toca('ABCDE', 1), leva('D', 0)));
      await see('B CE', 'a D foi para cima');
      await js(() => poe('ABCDE'));
      await see('B CDE', 'de volta');
      await js(() => leva('A', 4));
      await see('B CDEA', 'a A foi para o fim: vem de novo');
    });
    await step('arrastar a que toca, ou ordenar a playlist, não perde nem repete nada; a volta seguinte é a playlist como está', async () => {
      await js(() => (toca('ABCDE', 1, 'all'), leva('B', 4)));
      await see('B CDE', 'a B foi para o fim');
      await js(() => (toca('ABCDE', 1, 'all'), leva('B', 4), leva('D', 0)));
      await see('B DCE', 'mexer nas que faltam, agora acima dela, não tira nenhuma');
      await js(() => (toca('ABCDE', 1, 'all'), leva('B', 4)));
      const walk = await js(() => Array.from({ length: 9 }, () => (V.player.next(), letra(V.player.current))).join(''));
      eq(walk, 'CDE' + 'ACDEB' + 'A', 'o resto, e depois a volta na ordem nova');
      await js(() => (toca('HCAGBFDE', 2), V.ui.sortPlaylist(pl.id, 'title')));
      eq(await js(() => lista()), 'ABCDEFGH', 'em ordem');
      await see('A BDEFG', 'tocando a A, com H e C já para trás');
      await js(() => document.querySelector('.toast [data-act="toast"], .toast button').click());
      await see('A GBFDE', 'desfazer');
    });
    await step('no fim da lista, sem repetir, ela fica pronta para recomeçar na ordem nova', async () => {
      await js(() => (toca('ABC', 0), V.player.next(), leva('B', 0), V.player.next(), void V.player.next(false)));
      await see('B AC', 'de volta ao começo');
    });
    await step('no aleatório, o sorteio não muda; desligado, a lista segue a ordem nova', async () => {
      await js(() => (toca('ABCDEFGH', 0), V.player.setShuffle(true)));
      const was = await js(() => ve());
      await js(() => poe('AHGFEDCB'));
      await see(was, 'o sorteio');
      await js(() => V.player.setShuffle(false));
      await see('A HGFEDCB', 'sem ele');
    });
    await step('uma lista arrumada em "A seguir", uma seleção e a fila ficam como a pessoa deixou', async () => {
      await js(() => (toca('ABCDE', 0), V.player.moveAhead(3, 0), leva('D', 1)));
      await see('A EBCD', 'arrumada à mão');
      await js(() => (toca('ABCDE', 0), V.player.removeAhead(1), leva('D', 1)));
      await see('A DBE', 'só com uma tirada, segue a playlist, e a tirada não volta');
      await js(() => (toca('ABCDE', 0), V.player.addToQueue([id('H')]), leva('D', 1)));
      eq(await js(() => V.player.queue.map(letra).join('') + ' ' + ve()), 'H A DBCE', 'a fila vem antes');
      await js(() => { toca('ABCDE', 0); V.player.playContext(['B', 'D', 'E'].map(id), 0, V.player.ctx.src, { own: true }); leva('E', 0); });
      await see('B DE', 'a seleção');
    });
    await step('pôr, tirar e mudar a ordem de uma vez só, como chega do outro aparelho', async () => {
      // js/sync.js troca a playlist inteira por outra e avisa sem dizer qual.
      await js(() => { toca('ABCDE', 1); V.lib.playlists.set(pl.id, { ...pl, ids: [...'AFBEDG'].map(id) }); V.emit('playlists'); });
      await see('B EDG', 'C saiu, G entrou no fim, e a F ficou para trás');
      await js(() => (toca('ABCDE', 1), V.lib.removeFromPlaylist(pl.id, 1), leva('E', 0)));
      await see('B ECD', 'a que toca já saiu da playlist: o que faltava vem na ordem nova');
    });
    await step('3 000 mudanças ao acaso: a lista fica inteira, e nada abaixo da que toca se perde', async () => {
      const bad = await js(() => {
        let r = 7;
        const rnd = (n) => ((r = (r * 16807) % 2147483647) % n);
        const P = V.player;
        for (let i = 0; i < 300; i++) {
          toca('ABCDEFGH'.slice(0, 2 + rnd(7)), 0);
          for (let k = 0; k < 10; k++) {
            const c = P.ctx, now = P.current;
            const before = P.upcoming(Infinity).next;
            const op = rnd(6);
            if (op < 4) V.lib.movePlaylistItem(pl.id, rnd(pl.ids.length), rnd(pl.ids.length));
            else if (op === 4) V.ui.sortPlaylist(pl.id, 'shuffle');
            else if (P.upcoming(Infinity).next.length) P.next();
            const next = P.upcoming(Infinity).next, at = (x) => pl.ids.indexOf(x);
            const o = P.ctx.order;
            if (new Set(o).size !== pl.ids.length || P.ctx.ids.join() !== pl.ids.join() || P.ctx.ids[o[P.ctx.pos]] !== P.current) return `${i}.${k}: a lista ficou torta`;
            if (op < 5 && P.current !== now) return `${i}.${k}: trocou de música`;
            if (next.some((x, j) => j && at(x) < at(next[j - 1]))) return `${i}.${k}: fora da ordem da playlist`;
            if (op < 5 && before.some((x) => !next.includes(x) && at(x) > at(now))) return `${i}.${k}: perdeu uma que está abaixo`;
          }
        }
        return '';
      });
      ok(!bad, bad);
    });
    await g.close();
  }
}

const groups = { contas, classica, rio, celular, tocando, aleatorio, remocao, reordenar };
const asked = process.argv.slice(2).filter((a) => groups[a]);
const run = asked.length ? asked : Object.keys(groups);
await Promise.all(run.map((k) => groups[k]()));
await t.done();
