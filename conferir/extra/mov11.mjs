// O movimento do Modo CD sem trancos, pulos nem cortes (2.8.10): o que acontece quando um gesto vem no meio de outro, e o que se apaga
// quando uma tela dá lugar a outra. Os tempos são parados num instante certo, e as peças, medidas ali: numa máquina lenta ou rápida, o
// resultado é o mesmo. O que cada passagem faz quando ninguém a interrompe está em passagens.mjs.
//
//   node tests/movimento.mjs                um minuto
import { start, ok, PHONE } from './navegador.mjs';
const t = await start();
const g = await t.open('celular', { ...t.devices[PHONE], viewport: { width: 390, height: 844 } });
const { p, js, step, until, touch } = g;
const wait = (ms) => p.waitForTimeout(ms);
await js(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const MOVES = /^(passagem|resto|eco|flip)$/;
  // As cópias da tela que sai ficam à parte da página (passagens.js, veil).
  const veiled = () => [...document.querySelectorAll('.fx-veil, .cd-ghost')].map((el) => el.veiled).filter(Boolean);
  const live = () => [...document.getAnimations(), ...veiled().flatMap((el) => el.getAnimations({ subtree: true }))].filter((a) => MOVES.test(a.id) && a.playState !== 'idle');
  const box = (el) => { const r = el?.getBoundingClientRect(); return r && { x: r.x + r.width / 2, y: r.y + r.height / 2, left: r.left, top: r.top, w: r.width, h: r.height }; };
  const css = (el) => (el ? getComputedStyle(el) : {});
  const T = (window.T = {
    $, live, box, css, veiled,
    flap: () => $('.cd-flap') || veiled().map((el) => $('.cd-flap', el)).find(Boolean),
    echo: (s) => T.$(s, T.$('.fx-veil')?.veiled || document.createElement('i')),
    // Para tudo no instante ms da passagem que acabou de começar.
    // Uma peça que a tela refez, ou uma animação que já passou do fim sem guardar o último quadro, some de document.getAnimations():
    // held guarda as que foram paradas, para nenhuma ficar parada para sempre.
    at: (ms) => { for (const a of (T.held = new Set([...(T.held || []), ...live()].filter((a) => a.playState !== 'idle')))) a.pause(), (a.currentTime = ms); },
    go: () => { for (const a of new Set([...(T.held || []), ...live()])) if (a.playState === 'paused') a.play(); T.held = null; },
    // O quanto se vê de uma peça, com o que está em volta dela.
    seen: (el) => { let o = el ? 1 : 0; for (let x = el; x; x = x.parentElement || x.getRootNode().host) { const s = getComputedStyle(x); if (s.display === 'none') return 0; o *= +s.opacity; } return el && getComputedStyle(el).visibility === 'hidden' ? 0 : o; },
    id: (title) => [...V.lib.albums.values()].find((a) => a.title === title).id,
    tracks: (title) => [...V.lib.albums.values()].find((a) => a.title === title).tracks,
    press: (s) => $(s).dispatchEvent(new PointerEvent('click', { bubbles: true, cancelable: true, detail: 1, pointerType: 'touch' })),
  });
});
const COPIES = '.cd-ghost, .cd-double, .cd-flap, .cd-scene, .cd-tray, .fx-slab[inert], .fx-flying, .fx-veil, .cd-dim';
const still = async () => {
  await until((s) => !T.live().length && !document.querySelector(s), COPIES, '').catch(() => {});
  const left = await js((s) => [...T.live().map((a) => [a.id, a.playState, a.effect.target.className].join(' ')), ...[...document.querySelectorAll(s)].map((el) => 'cópia ' + el.className)], COPIES);
  ok(!left.length, 'sobrou na tela: ' + left.join(', '));
};
const near = (a, b, d) => !!a && !!b && Math.abs(a.x - b.x) <= d && Math.abs(a.y - b.y) <= d;
const say = (x) => JSON.stringify(x);

await js(() => { V.ui.settings.visual = 'tocando'; V.fluxo.show(true); });
const CDS = await js(() => [...V.lib.albums.values()].filter((a) => !a.loose).map((a) => a.title).slice(0, 4));
// Uma lista em que cada música é de um CD.
const mixed = async () => {
  await js((list) => (V.fluxo.visual('tocando'), V.player.playContext([...list, ...list].map((x) => T.tracks(x)[0]), 0, { type: 'search', id: 'x', name: 'Mistura' })), CDS);
  await g.playing();
  await wait(700);
  await still();
};

await step('o disco começa a girar no quadro seguinte ao do toque, devagar, e volta à tela já girando', async () => {
  const r = await js(() => {
    const el = document.createElement('div');
    el.className = 'fx-cd exposed';
    document.body.append(el);
    el.innerHTML = '<div class="cd-rotor"><div class="cd-arc"></div><div class="cd-ink"></div></div><div class="cd-trace"></div>';
    const cd = V.cd(el), rotor = el.firstChild, out = [];
    const deg = () => +(/rotate\(([\d.]+)turn/.exec(rotor.style.transform)?.[1] || 0) * 360;
    for (const now of [1000, 1016, 1032, 1048]) out.push([cd.frame(now, true, 0), Math.round(deg() * 10) / 10]);
    cd.freeze();
    cd.frame(5000, true, 0, true);
    const back = rotor.getAnimations().some((a) => a.id === 'giro');
    el.remove();
    return { out, back };
  });
  ok(r.out.every(([more]) => more) && r.out[1][1] > 0 && r.out[3][1] < 20, 'a partida: ' + say(r.out));
  ok(r.back, 'de volta à tela, ele partiu do zero');
});

await step('próximas seguidas de CDs diferentes: o disco que não chegou não aparece no meio, e o que saía continua de onde estava', async () => {
  await mixed();
  const s = await js(() => {
    V.player.next();
    T.at(200);
    const out = T.$('#fx-deck > .cd-double');
    const before = { leaving: T.box(out), real: T.seen(T.$('#fx-deck > .fx-cd')) };
    V.player.next();
    const all = [...document.querySelectorAll('#fx-deck > .cd-double')].filter((el) => T.seen(el) > .05);
    return { before, leaving: all.map(T.box), same: all[0] === out, real: T.seen(T.$('#fx-deck > .fx-cd')) };
  });
  ok(s.before.real < .05 && s.leaving.length === 1 && s.same && near(s.leaving[0], s.before.leaving, 3) && s.real < .05, say(s));
  // O terceiro chega no meio da entrada do segundo: este sai do ponto em que estava.
  const m = await js(async () => {
    T.go();
    const real = T.$('#fx-deck > .fx-cd');
    for (const end = performance.now() + 4000; T.seen(real) < .5 && performance.now() < end; ) await new Promise(requestAnimationFrame);
    for (const a of T.live()) a.pause();
    const was = T.box(real);
    V.player.next();
    const outs = [...document.querySelectorAll('#fx-deck > .cd-double')];
    return { was, now: T.box(outs.at(-1)), real: T.seen(real), home: T.box(T.$('#fx-deck')) };
  });
  ok(near(m.was, m.now, 4) && m.real < .05, 'o que entrava: ' + say(m));
  await js(() => T.go());
  await still();
  ok(await js(() => T.css(T.$('.fx-cd')).transform === 'none' && V.lib.tracks.get(V.player.current).id === V.player.ctx.ids[3]), 'no fim, o CD pedido por último, no lugar');
});

await step('voltar atrás no meio da troca: o disco que ainda saía volta do ponto em que estava', async () => {
  await mixed();
  const s = await js(async () => {
    V.player.next();
    T.at(240);
    const was = T.box(T.$('#fx-deck > .cd-double'));
    V.player.prev(true);
    const real = T.$('#fx-deck > .fx-cd');
    let now = null;
    for (const end = performance.now() + 4000; !now && performance.now() < end; await new Promise(requestAnimationFrame)) if (T.seen(real) > .05) now = T.box(real);
    return { was, now, home: T.box(T.$('#fx-deck')) };
  });
  // Do lado por que saía, e nunca do outro.
  ok(s.now && s.now.x < s.home.x + 2 && s.now.x > s.was.x - 40, say(s));
  await js(() => T.go());
  await still();
});

await step('o dedo que puxa o disco no meio de uma troca não fecha a tampa nele, e ele não pula ao soltar', async () => {
  await mixed();
  const c = await p.locator('#fx-deck').boundingBox();
  const [x, y] = [c.x + c.width * .6, c.y + c.height * .3];
  await js(() => (V.player.next(), T.at(0)));
  await touch('touchStart', x, y);
  for (const d of [20, 60, 120]) await touch('touchMove', x - d, y);
  const s = await js(() => ({ lid: new DOMMatrix(T.css(T.$('.cd-glass')).transform).m22, own: T.$('.fx-cd').style.transform }));
  ok(s.lid < .5 && !s.own, 'a tampa: ' + say(s));
  await touch('touchEnd');
  await js(() => T.go());
  await still();
});

await step('o verso pousa na linha dele, e a letra espera por ele no meio do voo', async () => {
  await js(() => V.fluxo.visual('tocando'));
  await g.album('Janela Aberta', 0);
  await g.playing('Manhã de Domingo');
  await until(() => V.fluxo.state().lyrics, null, 'a letra', 15000);
  const line = () => js(() => { const r = document.createRange(); r.selectNodeContents(T.$('#fx-all .ln.on')); return T.box(r); });
  for (const sec of [12, 21]) {
    await js((sec) => V.player.seek(sec), sec);
    await until(() => document.querySelector('#fx-lyr .v-now')?.textContent.length > 3, null, 'o verso');
    await js(() => (V.fluxo.setWhole(true), T.at(419.9)));
    await wait(120); // o tamanho da caixa da letra já foi visto por quem a observa
    const fly = await js(() => T.box(T.$('.fx-flying')));
    const to = await line();
    ok(fly && Math.abs(fly.top - to.top) < 4 && Math.abs(fly.left - to.left) < 4, `aos ${sec} s: ` + say({ fly, to }));
    await js(() => T.go());
    await still();
    await js(() => V.fluxo.setWhole(false));
    await still();
  }
  // Fechar no meio da subida: ele desce de onde estava.
  const s = await js(() => {
    V.fluxo.setWhole(true);
    T.at(200);
    const was = T.box(T.$('.fx-flying'));
    V.fluxo.setWhole(false);
    T.at(0);
    return { was, now: T.box(T.$('.fx-flying')), many: document.querySelectorAll('.fx-flying').length };
  });
  ok(near(s.was, s.now, 6) && s.many === 1, 'no meio do caminho: ' + say(s));
  await js(() => T.go());
  await still();
});

await step('o que a tela de antes mostrava se apaga, em vez de sumir num corte, sem deixar ids repetidos na página', async () => {
  const leave = (what, act, parts) => js(([act, parts]) => {
    new Function(act)();
    const seen = (at) => parts.map((s) => { T.at(at); return Math.round(T.seen(T.echo(s)) * 100) / 100; });
    const e = T.$('.fx-veil');
    const twice = [...document.querySelectorAll('[id]')].map((el) => el.id).filter((id, i, all) => all.indexOf(id) !== i);
    return { start: seen(0), middle: seen(90), one: document.querySelectorAll('.fx-veil').length, dead: !!e && e.inert && e.getAttribute('aria-hidden') === 'true' && T.css(e).pointerEvents === 'none', twice };
  }, [act, parts]).then(async (s) => {
    ok(s.one === 1 && s.dead && !s.twice.length && s.start.every((o) => o > .9) && s.middle.every((o) => o > .05 && o < .95), what + ': ' + say(s));
    await js(() => T.go());
    await still();
  });
  await js(() => V.fluxo.visual('tocando'));
  await still();
  await leave('de Tocando para "A seguir"', 'V.fluxo.ahead()', ['.cd-display', '.cd-glass', '#fx-seek', '#fx-sub']);
  await leave('de "A seguir" para Tocando', 'V.fluxo.rio.back()', ['#fx-cards .fx-card']);
  await leave('de Tocando para a Coleção', 'V.fluxo.encarte.leave()', ['.cd-display', '#fx-seek']);
  await leave('da Coleção para "A seguir"', 'V.fluxo.ahead()', ['#fx-book .cd-case']);
  await leave('de "A seguir" para a Coleção', 'V.fluxo.rio.back()', ['#fx-cards .fx-card']);
  await leave('da Coleção para a letra', 'V.fluxo.setWhole(true)', ['#fx-book .cd-case']);
  await leave('da letra para a Coleção', 'V.fluxo.setWhole(false)', ['#fx-all .ln']);
  await js(() => V.fluxo.visual('tocando'));
  await still();
  await leave('de Tocando para a letra', 'V.fluxo.setWhole(true)', ['.cd-display', '#fx-sub']);
  const s = await js(() => { const w = T.$('.fx-cd').offsetWidth; V.fluxo.ahead(); T.at(0); return { w, now: T.box(T.$('#fx-deck > .fx-cd')).w }; });
  ok(!s.w && s.now < 60, 'da letra para "A seguir", o disco aparece já no mini player: ' + say(s));
  await js(() => T.go());
  await still();
  await js(() => V.fluxo.rio.back());
  await still();
});

await step('o nome do artista, a aba e a volta a todos os CDs: o que estava à vista se apaga, a estante chega, e o CD que continua no meio não sai dele', async () => {
  const by = (name) => `V.fluxo.goTo({ v: 'artista', id: [...V.lib.artists.values()].find((a) => a.name === ${JSON.stringify(name)}).id })`;
  const two = await js(() => { // um artista com dois CDs, e um CD de outro
    const all = [...V.lib.albums.values()].filter((a) => !a.loose), n = (a) => all.filter((b) => b.artist === a.artist).length;
    const a = all.find((a) => n(a) > 1);
    return { name: a.artist, cd: a.title, other: all.find((b) => b.artist !== a.artist).title };
  });
  // De outra tela, pelo nome do artista e pela aba.
  for (const [what, from, act, part] of [
    ['de Tocando, pelo artista', 'V.fluxo.visual("tocando")', by(two.name), '.cd-display'],
    ['da letra, pelo artista', 'V.fluxo.visual("tocando"); V.fluxo.setWhole(true)', by(two.name), '#fx-all .ln'],
    ['de "A seguir", pela aba', 'V.fluxo.visual("tocando"); V.fluxo.ahead()', 'V.fluxo.encarte.leave()', '#fx-cards .fx-card']
  ]) {
    await js((from) => new Function(from)(), from);
    await still();
    const s = await js(([act, part]) => {
      new Function(act)();
      const seen = (at) => { T.at(at); return [T.seen(T.echo(part)), T.seen(T.$('#cd-stack .cd-case'))]; };
      return { start: seen(0), middle: seen(90), one: document.querySelectorAll('.fx-veil').length, shelf: !T.$('#fx-book').hidden };
    }, [act, part]);
    ok(s.shelf && s.one === 1 && s.start[0] > .9 && s.start[1] < .1 && s.middle[0] > .05 && s.middle[0] < .95 && s.middle[1] > .05, what + ': ' + say(s));
    await js(() => T.go());
    await still();
  }
  // Dentro da Coleção: outro CD no meio.
  await js(() => T.$('#cd-only').hidden || T.press('#cd-only'));
  await still();
  await js((id) => void V.ui.playCtx('album:' + id), await js((x) => T.id(x), two.cd));
  await g.playing();
  await js((id) => V.fluxo.encarte.pick('album:' + id, false), await js((x) => T.id(x), two.other));
  await still();
  const look = () => js(() => {
    const box = T.$('#cd-stack [data-offset="0"]');
    return { cd: box.getAttribute('aria-label'), box: T.box(box), seen: T.seen(box), n: document.querySelectorAll('#cd-stack .cd-case').length };
  });
  const a = await js((act) => { new Function(act)(); const at = (ms) => { T.at(ms); return [T.seen(T.echo('.cd-case')), T.seen(T.$('#cd-stack .cd-case')), T.seen(T.$('.cd-dim'))]; }; return [at(0), at(90), at(200)]; }, by(two.name));
  ok(a[0][0] > .9 && a[0][1] < .1 && a[0][2] > .9 && a[1].every((o) => o > .05 && o < .95) && a[2][1] > .7, 'a troca: ' + say(a));
  await js(() => T.go());
  await still();
  // O mesmo no meio: os outros chegam em volta, e a etiqueta que sai não faz a caixa pular.
  const was = await look();
  await js(() => (T.press('#cd-only'), T.at(0)));
  const now = await look(), side = await js(() => T.seen(T.$('#cd-stack .cd-case:not([data-offset="0"])')));
  ok(was.cd === now.cd && now.seen > .99 && near(was.box, now.box, 1.5) && Math.abs(was.box.w - now.box.w) < 1.5 && now.n > was.n && side < .1, 'a volta a todos: ' + say({ was, now, side }));
  await js(() => T.go());
  await still();
  // O CD que já está à vista não se mexe.
  const idle = await js(() => { V.fluxo.encarte.leave(); return T.live().length + document.querySelectorAll('.fx-veil').length; });
  ok(!idle, 'a aba da tela em que já se está: ' + idle);
  await js((list) => V.fluxo.encarte.pick('album:' + T.id(list[0]), false), CDS);
  await still();
});

await step('o disco que sobe não passa por baixo do visor nem da tampa', async () => {
  await js(() => V.fluxo.visual('encarte'));
  await wait(300);
  const s = await js(() => {
    V.fluxo.encarte.enter();
    const seen = (at) => { T.at(at); return ['.cd-display', '.cd-glass'].map((x) => +T.css(T.$('#fx-deck ' + x)).opacity); };
    return { early: seen(300), late: seen(560) };
  });
  ok(s.early.every((o) => o < .05) && s.late.every((o) => o > .95), say(s));
  await js(() => T.go());
  await still();
});

await step('o encarte que se abre e se fecha depressa volta do ponto em que estava', async () => {
  await js((list) => (V.fluxo.visual('encarte'), V.fluxo.encarte.pick('album:' + T.id(list[0]), false)), CDS);
  await wait(400);
  for (const [first, ms] of [['abrir', 180], ['abrir', 330], ['fechar', 200]]) {
    if (first === 'fechar') { await js(() => T.press('.cd-actions [data-book=open]')); await still(); }
    const s = await js(([first, ms]) => {
      const open = () => T.press('.cd-actions [data-book=open]'), shut = () => V.fluxo.back();
      (first === 'abrir' ? open : shut)();
      T.at(ms);
      const was = T.box(T.flap());
      for (const a of T.live()) a.play();
      (first === 'abrir' ? shut : open)();
      for (const a of T.live()) a.pause();
      return { was, now: T.box(T.flap()) };
    }, [first, ms]);
    ok(near(s.was, s.now, 6) && Math.abs(s.was.w - s.now.w) < 8, `${first}, aos ${ms} ms: ` + say(s));
    await js(() => T.go());
    await still();
    if (first === 'fechar') { await js(() => V.fluxo.back()); await still(); }
  }
});

await step('virar a página: a folha de antes vira pela lombada, a outra já está embaixo, e o mini player desliza', async () => {
  await js(() => T.press('.cd-actions [data-book=open]'));
  await still();
  const s = await js(() => {
    const was = { leaf: T.box(T.$('#cd-body .cd-leaf')), slab: T.box(T.$('.fx-slab')) };
    T.press('#cd-pages [data-book=lyrics]');
    T.at(0);
    const old = T.$('.cd-leaf', T.$('.cd-ghost').veiled);
    const start = { leaf: T.box(old), seen: T.seen(old), slab: T.box(T.$('.fx-slab')) };
    T.at(160);
    return { was, start, mid: { w: T.box(old)?.w, seen: T.seen(old), under: T.seen(T.$('#cd-body .cd-leaf')) } };
  });
  ok(near(s.was.leaf, s.start.leaf, 2) && s.start.seen > .95 && Math.abs(s.was.slab.top - s.start.slab.top) < 2, 'o começo: ' + say(s));
  ok(s.mid.w < s.was.leaf.w * .97 && s.mid.seen > .9 && s.mid.under > .7, 'no meio: ' + say(s.mid));
  await js(() => T.go());
  await still();
  // Para trás: quem volta por cima é uma cópia, e a página de verdade já responde embaixo dela.
  const back = (book) => js((book) => {
    T.press(`#cd-body [data-book=${book}], #cd-pages [data-book=${book}]`);
    T.at(30);
    const [old, now] = T.veiled().map((el) => T.$('.cd-leaf', el)), b = T.$('#cd-body [data-book=earlier]'), at = T.box(b);
    return { now: T.box(now)?.w, old: T.box(old)?.w, seen: T.seen(old), same: T.$('#cd-print', now)?.textContent === T.$('#cd-print').textContent, hit: !b || document.elementFromPoint(at.x, at.y)?.closest('button') === b };
  }, book);
  const turned = (b) => b.now < b.old * .3 && b.seen > .9 && b.same && b.hit;
  await js(() => T.press('#cd-body [data-book=later]'));
  await still();
  const c = await back('earlier');
  ok(turned(c), 'para trás, a anterior volta por cima: ' + say(c));
  await js(() => T.go());
  await still();
  const b = await back('tracks');
  ok(turned(b), 'de volta às faixas: ' + say(b));
  await js(() => T.go());
  await still();
  // Com duas páginas, a da esquerda não pula: o encarte desliza, também quando a altura dele muda com o mini player.
  await p.setViewportSize({ width: 1200, height: 900 });
  await wait(300);
  for (const book of ['lyrics', 'tracks']) {
    const d = await js((book) => {
      const left = () => T.box(T.$('#cd-body .cd-left')), was = left();
      T.press(`#cd-pages [data-book=${book}]`);
      T.at(0);
      const now = left();
      T.at(420);
      return { was, now, end: left() };
    }, book);
    ok(d.was.w > 100 && Math.abs(d.was.top - d.now.top) < 1.5 && Math.abs(d.was.left - d.now.left) < 1.5 && Math.abs(d.end.top - d.now.top) > 4, 'a página da esquerda: ' + say(d));
    await js(() => T.go());
    await still();
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await wait(300);
  await js(() => V.fluxo.back());
  await still();
});

await step('Ouvir: a luz do disco vem enquanto ele sobe; um toque apressa a cena sem cortar; voltar no meio dela também não corta', async () => {
  const put = async (k) => {
    await js((id) => (V.fluxo.visual('encarte'), V.fluxo.encarte.pick('album:' + id, false)), others[k]);
    await wait(400);
    await still();
    const s = await js(() => (T.press('.cd-actions [data-book=load]'), { scene: !!T.$('.cd-scene'), waiting: !!V.player.waiting }));
    ok(s.scene && s.waiting, 'a cena da caixa: ' + say(s));
  };
  // O CD que já está no aparelho não tem cena.
  const others = await js((list) => list.map(T.id).filter((id) => id !== V.lib.albumOf.get(V.player.current)), CDS);
  await put(0);
  const light = await js(() => { const at = (ms) => { T.at(ms); return +T.css(T.$('#fx-deck > .fx-cd .cd-light')).opacity; }; const r = { loose: at(285), mid: at(360), up: at(520) }; T.at(420); return r; });
  ok(light.loose < .15 && light.mid > light.loose && light.mid < light.up && light.up > .6, 'a luz: ' + say(light));
  const skip = await js(async () => {
    T.go();
    const was = T.box(T.$('#fx-deck > .fx-cd'));
    T.press('#fx-title');
    const s = { scene: !!T.$('.cd-scene'), was, now: T.box(T.$('#fx-deck > .fx-cd')), waiting: V.player.waiting };
    await Promise.all(T.live().map((a) => a.ready)); // só então a velocidade nova vale
    return { ...s, left: Math.max(...T.live().map((a) => (a.effect.getComputedTiming().endTime - a.currentTime) / a.playbackRate)) };
  });
  ok(skip.scene && !skip.waiting && near(skip.was, skip.now, 3) && skip.left < 260, 'o toque para pular: ' + say(skip));
  await still();
  await put(1);
  const back = await js(() => {
    T.at(430);
    const was = T.box(T.$('.cd-scene > .cd-base'));
    V.fluxo.back();
    const box = T.$('.cd-scene');
    return { was, now: T.box(T.$('.cd-scene > .cd-base')), seen: T.seen(box), loose: box?.parentNode === T.$('#fx') };
  });
  ok(back.loose && back.seen > .9 && near(back.was, back.now, 4), 'voltar: ' + say(back));
  await js(() => T.go());
  await still();
});

await step('sair do Modo CD se apaga, como entrar se acende, e a Clássica já responde', async () => {
  const s = await js(() => {
    V.fluxo.show(false);
    T.at(100);
    const e = T.$('.fx-veil')?.veiled;
    return { seen: T.seen(e), hidden: T.$('#fx').hidden, inert: T.$('#app').inert, top: !!document.elementFromPoint(195, 400)?.closest('#app') };
  });
  ok(s.seen > .05 && s.seen < .95 && s.hidden && !s.inert && s.top, say(s));
  await js(() => T.go());
  await still();
});

await step('com "reduzir movimento", nenhuma cópia e nenhum movimento', async () => {
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await js(() => V.fluxo.show(true));
  for (const act of ['V.fluxo.visual("encarte")', 'V.fluxo.ahead()', 'V.fluxo.rio.back()', 'T.press(".cd-actions [data-book=open]")', 'T.press("#cd-pages [data-book=lyrics]")', 'V.fluxo.back()', 'V.fluxo.setWhole(true)', 'V.fluxo.setWhole(false)', 'V.fluxo.show(false)']) {
    const n = await js((act) => (new Function(act)(), T.live().length + document.querySelectorAll('.fx-veil, .cd-ghost, .cd-double').length), act);
    ok(!n, act + ': ' + n);
  }
});
await g.close();
await t.done();
