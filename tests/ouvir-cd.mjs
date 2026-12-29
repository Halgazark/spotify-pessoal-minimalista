// Um CD no aparelho do Modo CD, do começo ao fim (2.3). Ele é lido antes de tocar: o que se vê e se ouve entre Ouvir e a
// primeira nota, tudo o que pula essa espera, e quem não espera (js/player.js, stay e hurry; js/fluxo.js, F.seat e F.skip). E,
// no fim, o disco freia, e o aparelho diz que ele acabou (P.over).
//
//   node tests/ouvir-cd.mjs                 tudo (um minuto e meio)
//   node tests/ouvir-cd.mjs leitura         ou fim
import { start, ok, PHONE } from './navegador.mjs';
const t = await start();
const FIRST = { Um: 'Tom 1', Dois: 'Tom 4' };

// Três playlists, que na estante são três CDs, com músicas de 8 segundos que abrem na hora. Da terceira falta o primeiro arquivo.
const songs = async () => {
  const wav = (hz) => {
    const [rate, len] = [8000, 64000];
    const d = new DataView(new ArrayBuffer(44 + len * 2));
    const w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); d.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
    d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, len * 2, true);
    for (let i = 0; i < len; i++) d.setInt16(44 + i * 2, Math.sin((i / rate) * hz * 6.2832) * 8000, true);
    return d.buffer;
  };
  const dt = new DataTransfer();
  for (let i = 1; i <= 9; i++) dt.items.add(new File([wav(200 + i * 30)], `0${i} Tom ${i}.wav`, { type: 'audio/wav' }));
  await V.lib.importEntries(V.lib.fromFileList(dt.files));
  const ids = [...V.lib.tracks.values()].filter((t) => t.src !== 'demo').sort((a, b) => (a.path < b.path ? -1 : 1)).map((t) => t.id);
  window.cds = {};
  for (const [name, from] of [['Um', 0], ['Dois', 3], ['Três', 6]]) {
    const pl = await V.lib.createPlaylist('Disco ' + name, ids.slice(from, from + 3));
    cds[name] = 'playlist:' + (pl.id || pl);
  }
  await V.store.del('media', ids[6]);
  const [P, F] = [V.player, V.fluxo];
  const $ = (s) => document.querySelector(s);
  window.song = () => /Tom \d/.exec(V.lib.tracks.get(P.current)?.title)?.[0];
  window.visor = () => ($('#fx-visor').classList.contains('saying') ? $('#fx-say').textContent : $('#fx-track-number').textContent);
  // Do toque em Ouvir em diante, um registro por quadro em que algo mudou.
  window.film = () => {
    window.log = [];
    const at = performance.now();
    const my = (window.take = {});
    (function look() {
      if (take !== my) return;
      const now = { waiting: P.waiting, silent: P.audio.paused, scene: !!$('.cd-scene'), spin: !!$('.fx-cd .cd-rotor').style.transform, visor: visor(), button: $('#fx-play').getAttribute('aria-label'), pulse: $('#fx').classList.contains('loading'), song: song() };
      const last = log.at(-1);
      if (!last || JSON.stringify({ ...last, ms: 0, time: 0 }) !== JSON.stringify({ ...now, ms: 0, time: 0 })) log.push({ ...now, ms: Math.round(performance.now() - at), time: +P.time().toFixed(2) });
      requestAnimationFrame(look);
    })();
  };
  document.addEventListener('click', (e) => e.target.closest('.cd-actions [data-book=load]') && film(), true);
  window.READ = F.READ;
};

async function leitura() {
const g = await t.open('leitura', { ...t.devices[PHONE], viewport: { width: 390, height: 844 } });
const { p, js, step, until } = g;
const wait = (ms) => p.waitForTimeout(ms);
await js(songs);
const cd = (name) => js((n) => (V.fluxo.visual('encarte'), V.fluxo.encarte.pick(cds[n], false)), name);
const slow = (on = true) => js((on) => (V.fluxo.READ = on ? 30000 : READ), on); // uma leitura que só acaba se algo a pular
const still = () => until(() => !document.querySelector('.cd-scene, .cd-double') && !document.getAnimations().some((a) => a.id === 'passagem'), null, 'a passagem acabar');
// Põe no aparelho, com o dedo, um CD que não está nele. on: até que ponto ir antes de devolver. Devolve a primeira música dele.
async function put(on = 'scene', name = null) {
  name ||= await js(() => (cds.Um === 'playlist:' + V.player.ctx.src.id ? 'Dois' : 'Um'));
  await cd(name);
  await wait(350);
  await p.locator('.cd-actions [data-book=load]').tap();
  await until(() => V.player.waiting && !!document.querySelector('.cd-scene'), null, 'a cena da caixa, com a música à espera');
  if (on === 'read') await until(() => V.player.waiting && visor() === 'Lendo', null, 'o visor dizer LENDO');
  return FIRST[name];
}
const plays = (title, what, from = 0) => until(([title, from]) => V.player.isPlaying() && !V.player.waiting && song() === title && V.player.time() < from + 2, [title, from], 'a música entrar: ' + what, 4000);
const hide = (on) => js((on) => {
  for (const [k, v] of [['hidden', on], ['visibilityState', on ? 'hidden' : 'visible']]) Object.defineProperty(document, k, { configurable: true, get: () => v });
  document.dispatchEvent(new Event('visibilitychange'));
}, on);

await js(() => { V.ui.settings.visual = 'encarte'; V.fluxo.show(true); V.ui.playCtx(cds.Um); });
await plays('Tom 1', 'a primeira de todas');

await step('outro CD: a música de antes cala no toque, o disco assenta, o visor lê e conta, e a música sai do começo', async () => {
  await plays(await put(), 'depois da leitura');
  await wait(300);
  const log = await js(() => ((window.take = null), window.log));
  const say = 'registro: ' + JSON.stringify(log.map((x) => [x.ms, x.visor, x.waiting, x.silent, x.scene, x.spin, x.button]));
  const read = log.filter((x) => x.waiting);
  const start = log.find((x) => !x.silent && x.song === 'Tom 4');
  ok(read.length > 3 && read.every((x) => x.silent && x.button === 'Tocar' && x.pulse && x.song === 'Tom 4'), 'na espera, silêncio e o botão ▶ pulsando. ' + say);
  const words = read.map((x) => x.visor).filter((x, i, a) => x !== a[i - 1]);
  ok(words.join('|').endsWith(' |Lendo|03 faixas 0:24'), 'o visor, na ordem: ' + words.join('|') + '. ' + say);
  ok(read.filter((x) => x.scene).every((x) => !x.spin) && read.some((x) => !x.scene && x.spin), 'o disco só gira depois de assentar, e antes da música. ' + say);
  ok(start && start.ms > 2150 && start.ms < 4200 && start.time < .35, 'a hora e o ponto em que a música entrou. ' + say);
  ok(log.at(-1).visor === 'Faixa 01 / 03' && log.at(-1).button === 'Pausar' && !log.at(-1).pulse, 'no fim, a faixa e o ⏸. ' + say);
  ok(log.filter((x) => x.ms > start.ms).every((x) => x.spin), 'o disco não para entre a leitura e a música. ' + say);
});

await step('um toque em qualquer lugar pula: a música na hora, a cena no fim, e mais nada acontece', async () => {
  await slow();
  for (const [at, what, sel] of [['scene', 'o nome da música', '#fx-title'], ['scene', 'o disco', '.fx-cd'], ['read', 'o disco assentado', '.fx-cd'], ['read', 'o visor', '#fx-visor'], ['read', 'o ▶', '#fx-play'], ['read', 'a barra', '#fx-seek']]) {
    const first = await put(at);
    const r = await p.locator(sel).boundingBox();
    await p.touchscreen.tap(sel === '#fx-seek' ? r.x + 2 : r.x + r.width / 2, r.y + r.height * (sel === '.fx-cd' ? .3 : .5));
    await plays(first, what);
    const s = await js(() => ({ scene: !!document.querySelector('.cd-scene'), left: !!V.ui.settings.left, idle: V.fluxo.state().idle, visor: visor(), whole: V.fluxo.state().whole, visual: V.fluxo.state().visual }));
    if (sel !== '#fx-seek') ok(!s.scene, what + ': a cena continuou');
    ok(!s.left && !s.idle && !s.whole && s.visual === 'tocando' && s.visor === 'Faixa 01 / 03', what + ': ' + JSON.stringify(s));
    await still();
  }
});

await step('um botão faz o que ele faz, e a música entra junto. O segundo toque de um toque duplo não pula nada', async () => {
  let first = await put('read');
  await p.locator('#fx-title').dispatchEvent('click', { detail: 2, bubbles: true });
  await wait(150);
  ok(await js(() => V.player.waiting && V.player.audio.paused), 'o toque duplo em Ouvir pulou a leitura');
  const was = await js(() => !!V.lib.tracks.get(V.player.current).liked);
  await p.locator('#fx-like').tap();
  await plays(first, 'Curtir');
  ok(await js(() => !!V.lib.tracks.get(V.player.current).liked) === !was, 'Curtir não curtiu');
  first = await put('read');
  await p.locator('#fx-menu').tap();
  await plays(first, 'o ⋯');
  ok(await p.locator('#layer .menu').isVisible(), 'o menu não abriu');
  await js(() => V.ui.closeMenu());
});

await step('pausar deixa o CD pronto no começo; próxima, anterior e um ponto da barra tocam já', async () => {
  let first = await put('read');
  await js(() => V.player.pause());
  await until(() => !V.player.waiting && !V.player.loading && !V.player.isOn() && visor() === 'Faixa 01 / 03', null, 'o CD pausado');
  await wait(400);
  ok(await js((first) => V.player.audio.paused && V.player.isLoaded() && V.player.time() === 0 && song() === first && !document.querySelector('.fx-cd .cd-rotor').style.transform, first), 'pausada, a música entrou ou o disco girou');
  await p.locator('#fx-play').tap();
  await plays(first, '▶ depois da pausa');
  first = await put('read');
  await p.locator('#fx-next').tap();
  await plays(first.replace(/\d/, (n) => +n + 1), 'próxima');
  first = await put();
  await js(() => V.player.prev());
  await plays(first, 'anterior, na primeira faixa');
  await still();
  ok(await js(() => visor()) === 'Faixa 01 / 03', 'o visor ficou apagado depois de a cena acabar');
  first = await put('read');
  await js(() => V.player.seek(5));
  await until((first) => V.player.isPlaying() && V.player.time() >= 5 && song() === first, first, 'a música sair do ponto pedido', 4000);
});

await step('sair de Tocando, ou apagar a tela, põe a música na hora', async () => {
  for (const [what, act, end] of [
    ['Voltar', () => g.back(), () => V.fluxo.state().visual === 'encarte'],
    ['A seguir', () => p.keyboard.press('q'), () => V.fluxo.open],
    ['a Clássica', () => js(() => V.fluxo.show(false)), () => !V.fluxo.on],
    ['Navegar', () => js(() => V.ui.go('ajustes', { page: true })), () => !!V.ui.cdPage],
    ['a tela apagada', () => hide(true), () => true],
  ]) {
    const first = await put('read');
    await act();
    await plays(first, what);
    ok(await js(end), what + ' não fez o que faz');
    await hide(false);
    await js(() => { if (V.ui.cdPage) V.ui.closeCdPage(); if (V.fluxo.open) V.fluxo.back(); V.fluxo.show(true); });
  }
});

await step('outro CD no meio da leitura: só ele toca, uma vez, e a leitura do primeiro não volta', async () => {
  await slow(false);
  if (await js(() => cds.Dois === 'playlist:' + V.player.ctx.src.id)) await js(() => V.ui.playCtx(cds.Um));
  await put('read', 'Dois');
  await js(() => {
    window.starts = [];
    V.player.audio.addEventListener('playing', () => starts.push(song()));
  });
  await put('scene', 'Um');
  await plays('Tom 1', 'o segundo CD');
  await wait(2600);
  const s = await js(() => ({ starts, visor: visor(), waiting: V.player.waiting, song: song() }));
  ok(s.starts.join() === 'Tom 4,Tom 1' && s.visor === 'Faixa 01 / 03' && !s.waiting && s.song === 'Tom 1', JSON.stringify(s));
});

await step('não esperam: o CD que já está no aparelho, a faixa do encarte, a Clássica, o teclado e quem reduz o movimento', async () => {
  const now = async (what, title, act, from = 0) => {
    await js(() => (window.waited = 0));
    await act();
    await until((title) => V.player.isPlaying() && song() === title, title, 'tocar: ' + what, 4000);
    ok(!await js(() => waited), what + ' esperou');
    ok(await js((from) => V.player.time() >= from, from), what + ': voltou ao começo');
    await still();
  };
  await js(() => (V.on('state', () => V.player.waiting && window.waited++), V.player.seek(3), V.player.pause()));
  await cd('Um');
  await wait(350);
  await now('o mesmo CD, pausado', 'Tom 1', () => p.locator('.cd-actions [data-book=load]').tap(), 3);
  await cd('Dois');
  await p.locator('.cd-actions [data-book=open]').tap();
  await now('a faixa do encarte', 'Tom 5', () => p.locator('.cd-row[data-pos="1"]').tap());
  await now('a Clássica', 'Tom 1', () => js(() => V.ui.playCtx(cds.Um)));
  await g.back();
  await cd('Dois');
  await wait(350);
  await now('o teclado', 'Tom 4', async () => { await p.locator('.cd-actions [data-book=load]').focus(); await p.keyboard.press('Enter'); });
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await cd('Um');
  await wait(200);
  await now('movimento reduzido', 'Tom 1', () => p.locator('.cd-actions [data-book=load]').tap());
  await p.emulateMedia({ reducedMotion: 'no-preference' });
});

await step('um arquivo que falta não prende a leitura: a próxima que abre entra, e o visor volta à faixa', async () => {
  await slow();
  await cd('Três');
  await wait(350);
  await p.locator('.cd-actions [data-book=load]').tap();
  await plays('Tom 8', 'a segunda do CD');
  ok(await js(() => log.some((x) => x.waiting)), 'o CD nem chegou a esperar');
  await still();
  ok(await js(() => visor()) === 'Faixa 02 / 03' && !await js(() => V.player.waiting), 'o visor: ' + await js(() => visor()));
  await slow(false);
});

await step('a contagem de quanto se ouviu só começa com a música', async () => {
  await js(() => {
    window.counted = null;
    const start = V.retro.start;
    V.retro.start = (id, s, at) => ((window.counted = { s, late: performance.now() - window.began }), start(id, s, at));
    V.player.audio.addEventListener('playing', () => ((window.began = performance.now()), (V.player.audio.playbackRate = 3)));
  });
  await put();
  await until(() => !!window.counted, null, 'a audição contar', 12000);
  const c = await js(() => window.counted);
  await js(() => (V.player.audio.playbackRate = 1));
  ok(c.s >= 4 && c.s < 6.5 && c.late > 1100, JSON.stringify(c));
});
await g.close();
}

async function fim() {
const g = await t.open('fim', { ...t.devices[PHONE], viewport: { width: 390, height: 844 } });
const { p, js, step, until } = g;
const wait = (ms) => p.waitForTimeout(ms);
await js(songs);
const LINE = 'O CD terminou. Tocar de novo';
const now = () => js(async () => {
  const $ = (s) => document.querySelector(s);
  const none = $('#fx-none');
  for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); // a barra e o relógio andam no próximo quadro
  return { song: song(), title: /Tom \d/.exec($('#fx-title').textContent)?.[0], on: V.player.isOn(), over: V.player.over, at: +V.player.time().toFixed(1), visor: visor(), clock: $('.cd-clock').textContent,
    line: none.offsetWidth && getComputedStyle(none).opacity > .9 && none.matches('.over') ? none.textContent : '', said: $('#fx-live').textContent, bar: +$('#fx-seek').style.getPropertyValue('--at'), spin: !!$('.fx-cd .cd-rotor').style.transform,
    toast: [...document.querySelectorAll('#toasts .toast')].map((x) => x.textContent).join() };
});
// Toca a última faixa de um CD até o fim. ctx: outro contexto.
const last = async (name = 'Um', { by = 'end' } = {}) => {
  await js((name) => V.ui.playCtx(cds[name], { index: 2 }), name);
  await js(() => document.querySelector('#toasts').replaceChildren());
  const title = name === 'Um' ? 'Tom 3' : 'Tom 6';
  await until((t) => V.player.isPlaying() && song() === t && V.player.isLoaded(), title, 'a última faixa tocar');
  await js((by) => (by === 'end' ? V.player.seek(7) : V.player.next()), by);
  await until(() => !V.player.isOn(), null, 'a lista acabar', 4000);
  return title;
};
const plays = (title, what) => until((title) => V.player.isPlaying() && song() === title && !V.player.over && V.player.time() < 3, title, 'tocar: ' + what, 4000);
await js(() => { V.ui.settings.visual = 'tocando'; V.fluxo.show(true); });

await step('no fim, o disco freia, o visor conta o que ele tem e fica assim, e tocar de novo está no lugar do verso', async () => {
  await last();
  let s = await now();
  ok(s.over && s.song === 'Tom 3' && s.title === 'Tom 3' && s.line === LINE && s.said === 'O CD terminou.' && !s.toast, 'na hora: ' + JSON.stringify(s));
  ok(s.visor === 'Faixa 03 / 03' && s.clock === '00:08' && s.bar === 1, 'o visor e a barra no fim da faixa, enquanto ele freia: ' + JSON.stringify(s));
  await until(() => visor() === '03 faixas 0:24' && !document.querySelector('.fx-cd .cd-rotor').style.transform, null, 'o visor contar, com o disco parado', 1800);
  await wait(2200);
  s = await now();
  ok(s.visor === '03 faixas 0:24' && s.title === 'Tom 3' && s.line === LINE && !s.toast && !s.on, 'e fica assim: ' + JSON.stringify(s));
  // O que está à vista vale para o que está na tela: Curtir é da última.
  await p.locator('#fx-like').tap();
  ok(await js(() => [...V.lib.tracks.values()].filter((t) => t.liked && /Tom/.test(t.title)).map((t) => /Tom \d/.exec(t.title)[0]).join()) === 'Tom 3', 'curtiu outra música');
  const r = await p.locator('#fx-none').boundingBox();
  ok(r.height >= 44, 'o alvo do dedo: ' + JSON.stringify(r));
  await p.locator('#fx-none').tap();
  await plays('Tom 1', 'Tocar de novo');
  s = await now();
  ok(s.title === 'Tom 1' && !s.line && !s.said && s.visor === 'Faixa 01 / 03', 'de novo no começo: ' + JSON.stringify(s));
});

await step('quando a última tem letra, o nome não sai do lugar: a linha do fim ocupa o do verso', async () => {
  const at = () => js(() => ['#fx-title', '#fx-sub', '#fx-seek', '.fx-cd'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); }).join(' / '));
  await js(async () => {
    const t = [...V.lib.tracks.values()].find((t) => /Tom 3$/.test(t.title));
    await V.lib.setLyrics(t.id, 'mine', '[00:01]Um verso que passa\n[00:04]E um verso comprido o bastante para precisar de duas linhas no celular');
    V.ui.playCtx(cds.Um, { index: 2 });
  });
  await until(() => V.player.isPlaying() && !!document.querySelector('#fx-lyr')?.offsetWidth, null, 'o verso na tela');
  for (const [width, height] of [[390, 844], [320, 568], [740, 360]]) {
    await p.setViewportSize({ width, height });
    await js(() => (V.player.seek(6.5), V.player.play())); // voltar um pouco e tocar: ainda é a última
    await until(() => V.player.isPlaying() && !!document.querySelector('#fx-lyr').offsetWidth, null, 'o verso de novo na tela');
    await wait(150);
    const was = await at();
    await until(() => V.player.over && !!document.querySelector('#fx-none').offsetWidth && !document.querySelector('#fx-lyr').offsetWidth, null, 'a linha do fim');
    ok(await at() === was, `${width} × ${height}: ${was} virou ${await at()}`);
  }
  await p.setViewportSize({ width: 390, height: 844 });
});

await step('⏭ depois da última também é o fim. ▶ e ⏭ recomeçam o CD; ⏮ e a barra voltam na última faixa', async () => {
  await last('Dois', { by: 'next' });
  let s = await now();
  ok(s.over && s.song === 'Tom 6' && s.line === LINE && s.bar === 1 && !s.toast, '⏭ na última: ' + JSON.stringify(s));
  await p.locator('#fx-play').tap();
  await plays('Tom 4', '▶');
  await last('Dois');
  await p.locator('#fx-next').tap();
  await plays('Tom 4', '⏭');
  await last('Dois');
  await p.locator('#fx-prev').tap();
  await until(() => !V.player.over && V.player.time() === 0 && song() === 'Tom 6', null, '⏮ voltar ao começo da última');
  s = await now();
  ok(!s.on && !s.line && s.visor === 'Faixa 03 / 03', '⏮: ' + JSON.stringify(s));
  await last('Dois');
  const r = await p.locator('#fx-seek').boundingBox();
  await p.touchscreen.tap(r.x + r.width * .5, r.y + r.height / 2);
  await until(() => !V.player.over && Math.abs(V.player.time() - 4) < .3 && song() === 'Tom 6', null, 'a barra ir ao meio da última');
  s = await now();
  ok(!s.on && !s.line && s.visor === 'Faixa 03 / 03' && s.clock === '00:04', 'a barra: ' + JSON.stringify(s));
  await js(() => (V.player.play(), V.player.seek(7)));
  await until(() => V.player.over && !V.player.isOn(), null, 'o CD acabar outra vez', 4000);
});

await step('sair de Tocando tira o fim da tela: a primeira fica pronta e pausada, sem aviso', async () => {
  for (const [what, act, back] of [
    ['a Coleção', () => p.locator('#fx-books').tap(), () => V.fluxo.visual('tocando')],
    ['A seguir', () => p.locator('#fx-queue').tap(), () => V.fluxo.back()],
    ['a Clássica', () => js(() => V.fluxo.show(false)), () => V.fluxo.show(true)],
    ['Navegar', () => js(() => V.ui.go('ajustes', { page: true })), () => V.ui.closeCdPage()],
  ]) {
    await last();
    await act();
    await until(() => !V.player.over && !V.player.loading && song() === 'Tom 1', null, what + ': a primeira ficar pronta');
    await wait(200);
    ok(await js(() => !V.player.isOn() && V.player.time() === 0 && !document.querySelector('#toasts .toast')), what + ': ' + JSON.stringify(await now()));
    await js(back);
    await wait(100);
    const s = await now();
    ok(s.title === 'Tom 1' && !s.line && s.visor === 'Faixa 01 / 03' && s.clock === '00:00', 'de volta de ' + what + ': ' + JSON.stringify(s));
  }
});

await step('fora de Tocando, ou sem ser um CD, o aviso de sempre', async () => {
  const told = async (what, text) => {
    await until(() => !!document.querySelector('#toasts .toast'), null, what + ': o aviso');
    const s = await now();
    ok(!s.over && !s.on && s.toast.startsWith(text), what + ': ' + JSON.stringify(s));
    await js(() => document.querySelector('#toasts').replaceChildren());
  };
  await js(() => V.fluxo.visual('encarte'));
  await last();
  await told('na Coleção', '“Disco Um” terminou.');
  await js(() => V.fluxo.show(false));
  await last();
  await told('na Clássica', '“Disco Um” terminou.');
  await js(() => { V.fluxo.show(true); V.fluxo.visual('tocando'); });
  await js(() => {
    const ids = [...V.lib.tracks.values()].filter((t) => /Tom [12]$/.test(t.title)).map((t) => t.id);
    V.player.playContext(ids, 1, { type: 'songs', id: 'songs', name: 'Músicas' });
  });
  await until(() => V.player.isPlaying() && song() === 'Tom 2', null, 'a última da lista tocar');
  await js(() => V.player.seek(7));
  await until(() => !V.player.isOn(), null, 'a lista acabar', 4000);
  await told('uma lista que não é um CD', 'Todas as suas músicas já tocaram.');
});

await step('no aleatório, tocar de novo é outra volta, que não começa pela que acabou. Tirar a última do CD não prende a tela', async () => {
  await js(() => V.player.setShuffle(true));
  await js(() => V.ui.playCtx(cds.Dois));
  await until(() => V.player.isPlaying(), null, 'tocar');
  for (let i = 0; i < 2; i++) await js(() => V.player.next());
  await until(() => V.player.isPlaying() && V.player.ctx.pos === 2, null, 'a terceira do sorteio');
  await js(() => V.player.seek(7));
  await until(() => V.player.over, null, 'o CD acabar', 4000);
  const was = await js(() => song());
  await js(() => V.player.play());
  await until(() => V.player.isPlaying() && !V.player.over, null, 'outra volta');
  const s = await js(() => ({ song: song(), pos: V.player.ctx.pos, left: V.player.upcoming().next.length }));
  ok(s.song !== was && s.pos === 0 && s.left === 2, JSON.stringify([was, s]));
  await js(() => V.player.setShuffle(false));
  await last();
  const id = await js(() => V.player.current);
  await js((id) => V.lib.removeTracks ? V.lib.removeTracks([id]) : V.lib.remove([id]), id);
  await until((id) => V.player.current !== id && !V.player.over && !V.player.loading, id, 'a que foi tirada sair do aparelho');
  const e = await now();
  ok(!e.on && !e.line && e.title === e.song && e.song, 'depois de tirar: ' + JSON.stringify(e));
});

await step('com o CD no fim, fechar e abrir a Trilha a encontra no começo dele', async () => {
  await last('Dois');
  await js(() => V.player.flush());
  await wait(300);
  await p.reload();
  await p.waitForSelector('html.ready', { timeout: 20000 });
  const s = await js(() => ({ song: V.lib.tracks.get(V.player.current)?.title, at: V.player.time(), over: V.player.over, on: V.player.isOn(), pos: V.player.ctx.pos }));
  ok(/Tom 4$/.test(s.song) && s.at === 0 && !s.over && !s.on && s.pos === 0, JSON.stringify(s));
});
await g.close();
}

const groups = { leitura, fim };
const asked = process.argv.slice(2).filter((a) => groups[a]);
await Promise.all((asked.length ? asked : Object.keys(groups)).map((k) => groups[k]()));
await t.done();
