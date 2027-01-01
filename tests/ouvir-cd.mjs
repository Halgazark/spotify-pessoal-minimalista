// Um CD no aparelho do Modo CD, do começo ao fim (2.3). Ele é lido antes de tocar: o que se vê e se ouve entre Ouvir e a
// primeira nota, tudo o que pula essa espera, e quem não espera (js/player.js, stay e hurry; js/fluxo.js, F.seat e F.skip). No
// fim, o disco freia, e o aparelho diz que ele acabou (P.over). E os sons do aparelho (js/ruidos.js), que são medidos na saída
// de verdade: nunca por cima da música.
//
//   node tests/ouvir-cd.mjs                 tudo (um minuto e meio)
//   node tests/ouvir-cd.mjs leitura         ou fim, ou sons
import { start, ok, PC, PHONE } from './navegador.mjs';
// A regra de verdade dos navegadores: som, só depois de um toque.
const t = await start({ args: ['--autoplay-policy=document-user-activation-required'] });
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
  const seg = (s) => $(s).dataset.value;
  window.visor = () => ({ off: ' ', le: 'Lendo', total: `${seg('#cd-digits')} ${$('#cd-what').textContent.toLowerCase()} ${seg('#cd-dial')}` })[$('#fx-visor').dataset.say] ?? $('#fx-track-number').textContent;
  // Em pé, a tampa mostra menos de um décimo da altura dela.
  window.tampa = () => { const m = getComputedStyle($('.cd-glass')).transform; return m === 'none' ? 0 : Math.round(Math.acos(Math.min(1, new DOMMatrix(m).m22)) * 180 / Math.PI); };
  // Do toque em Ouvir em diante, um registro por quadro em que algo mudou.
  window.film = () => {
    window.log = [];
    const at = performance.now();
    const my = (window.take = {});
    (function look() {
      if (take !== my) return;
      const now = { lid: tampa() > 60 ? 'em pé' : tampa() > 4 ? 'descendo' : 'fechada', waiting: P.waiting, silent: P.audio.paused, scene: !!$('.cd-scene'), spin: !!$('#fx-deck > .fx-cd .cd-rotor').style.transform, visor: visor(), button: $('#fx-play').getAttribute('aria-label'), pulse: $('#fx').classList.contains('loading'), song: song() };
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
  for (let tries = 1; ; tries++) {
    const title = await put();
    await plays(title, 'depois da leitura');
    await wait(300);
    const log = await js(() => ((window.take = null), window.log));
    const say = 'registro: ' + JSON.stringify(log.map((x) => [x.ms, x.visor, x.lid, x.waiting, x.silent, x.scene, x.spin, x.button]));
    const read = log.filter((x) => x.waiting);
    const start = log.find((x) => !x.silent && x.song === title);
    ok(read.length && read.every((x) => x.silent && x.button === 'Tocar' && x.pulse && x.song === title), 'na espera, silêncio e o botão ▶ pulsando. ' + say);
    ok(start && start.ms > 2480 && start.ms < 4600 && start.time < .35, 'a hora e o ponto em que a música entrou. ' + say);
    ok(log.at(-1).visor === 'Faixa 01 / 03' && log.at(-1).button === 'Pausar' && !log.at(-1).pulse, 'no fim, a faixa e o ⏸. ' + say);
    ok(log.filter((x) => x.ms > start.ms).every((x) => x.spin), 'o disco não para entre a leitura e a música. ' + say);
    // Com o computador ocupado, a cena, de 1 s, demora, e a leitura não chega ao fim antes da música. Vale um outro CD.
    if (tries < 5 && !(read.find((x) => !x.scene)?.ms < 1400)) continue;
    ok(read.some((x) => x.scene && x.lid === 'em pé') && read.some((x) => !x.scene && x.lid === 'descendo'), 'a tampa espera o disco em pé e desce depois que ele assenta. ' + say);
    ok(log.every((x) => !x.spin || x.lid === 'fechada') && start.lid === 'fechada', 'o disco só gira com a tampa fechada. ' + say);
    const words = read.map((x) => x.visor).filter((x, i, a) => x !== a[i - 1]);
    ok(words.join('|').endsWith(' |Lendo|03 faixas 00:24'), 'o visor, na ordem: ' + words.join('|') + '. ' + say);
    ok(read.filter((x) => x.scene).every((x) => !x.spin) && read.some((x) => !x.scene && x.spin), 'o disco só gira depois de assentar, e antes da música. ' + say);
    return;
  }
});
await step('olhar outro CD conserva o ponto atual e tocar outro CD reinicia a escolha anterior', async () => {
  await js(() => V.ui.playCtx(cds.Um, { index: 1 }));
  await plays('Tom 2', 'segunda do primeiro CD');
  await js(() => { V.player.pause(); V.player.seek(4); });
  await cd('Dois');
  await wait(350);
  ok(await js(() => song() === 'Tom 2' && V.player.time() === 4), 'navegar pela estante mudou a faixa');
  await cd('Um');
  await wait(350);
  await p.locator('.cd-actions [data-book=load]').tap();
  await until(() => V.player.isPlaying() && song() === 'Tom 2' && V.player.time() >= 4, null, 'continuar o CD no aparelho');
  await still();
  for (const name of ['Dois', 'Um']) {
    const first = await put('read', name);
    await p.locator('#fx-title').tap();
    await plays(first, 'recomeçar ao pôr ' + name);
    await still();
  }
});
await step('um toque em qualquer lugar pula: a música na hora, a cena no fim, e mais nada acontece', async () => {
  await slow();
  for (const [at, what, sel] of [['scene', 'o nome da música', '#fx-title'], ['scene', 'o disco', '#fx-deck > .fx-cd'], ['read', 'o disco assentado', '#fx-deck > .fx-cd'], ['read', 'o visor', '#fx-visor'], ['read', 'o ▶', '#fx-play'], ['read', 'a barra', '#fx-seek']]) {
    const first = await put(at);
    const r = await p.locator(sel).boundingBox();
    await p.touchscreen.tap(sel === '#fx-seek' ? r.x + 2 : r.x + r.width / 2, r.y + r.height * (sel === '#fx-deck > .fx-cd' ? .3 : .5));
    await plays(first, what);
    const s = await js(() => ({ scene: !!document.querySelector('.cd-scene'), left: !!V.ui.settings.left, idle: V.fluxo.state().idle, visor: visor(), whole: V.fluxo.state().whole, visual: V.fluxo.state().visual }));
    // O que falta da cena corre em 0,2 s, sem sumir num corte (2.8.10).
    if (sel !== '#fx-seek') await until(() => !document.querySelector('.cd-scene'), null, what + ': a cena acabar logo', 1200);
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
  await until(() => !document.querySelector('#fx-deck > .fx-cd .cd-rotor').style.transform, null, 'o disco parar', 1500); // ele já girava, e freia
  await wait(400);
  ok(await js((first) => V.player.audio.paused && V.player.isLoaded() && V.player.time() === 0 && song() === first && !document.querySelector('#fx-deck > .fx-cd .cd-rotor').style.transform, first), 'pausada, a música entrou ou o disco girou');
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
    V.player.audio.addEventListener('play', () => starts.push(song())); // e não 'playing': esse se repete se a máquina engasga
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

// A vigia do player procura, a cada 5 s, uma música que devia andar e não anda. Aqui ela olha mais depressa, e a leitura é longa.
const w = await t.open('leitura longa', { ...t.devices[PHONE], viewport: { width: 390, height: 844 } }, (ctx) => ctx.addInitScript(() => {
  const every = window.setInterval;
  window.setInterval = (f, ms, ...a) => every(f, ms === 5000 ? 400 : ms, ...a);
}));
await w.js(songs);
await w.step('o silêncio da leitura não é tomado por uma falha do som', async () => {
  await w.js(() => { V.fluxo.READ = 1500; V.ui.settings.visual = 'encarte'; V.fluxo.show(true); V.fluxo.encarte.pick(cds.Dois, false); });
  await w.p.waitForTimeout(350);
  await w.p.locator('.cd-actions [data-book=load]').tap();
  await w.until(() => (window.start = log.find((x, i) => !x.waiting && log[i - 1]?.waiting)), null, 'a leitura acabar');
  ok(await w.js(() => start.ms > 3900 && V.player.isOn() && song() === 'Tom 4'), 'a música entrou antes da hora, em ms: ' + await w.js(() => start.ms));
});
await w.close();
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
    line: none.offsetWidth && getComputedStyle(none).opacity > .9 && none.matches('.over') ? none.textContent : '', said: $('#fx-live').textContent, bar: +$('#fx-seek').style.getPropertyValue('--at'), spin: !!$('#fx-deck > .fx-cd .cd-rotor').style.transform,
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
  await until(() => visor() === '03 faixas 00:24' && !document.querySelector('#fx-deck > .fx-cd .cd-rotor').style.transform, null, 'o visor contar, com o disco parado', 1800);
  await wait(2200);
  s = await now();
  ok(s.visor === '03 faixas 00:24' && s.title === 'Tom 3' && s.line === LINE && !s.toast && !s.on, 'e fica assim: ' + JSON.stringify(s));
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
  const at = () => js(() => ['#fx-title', '#fx-sub', '#fx-seek', '#fx-deck > .fx-cd'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round).join(); }).join(' / '));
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

// Um ouvido na saída dos sons do aparelho: cada trecho de 2,7 ms que saiu, com a hora (no relógio do contexto) e o pico. E o que
// aconteceu com o <audio> da música, na mesma régua.
const ear = (ctx) => ctx.addInitScript(() => {
  const AC = window.AudioContext;
  const code = URL.createObjectURL(new Blob([`registerProcessor('ouvido', class extends AudioWorkletProcessor {
    process([[d]]) { if (d) { let p = 0; for (const v of d) p = Math.max(p, Math.abs(v)); if (p > 1.2e-4) this.port.postMessage([currentTime, p]); } return true; }
  })`], { type: 'text/javascript' }));
  Object.assign(window, { outs: [], heard: [], music: [], states: [] });
  window.AudioContext = class extends AC {
    constructor(o) {
      super(o);
      if (o?.latencyHint === 'playback') return; // o do equalizador
      outs.push(this);
      this.own = true;
      this.alone = V.player.audio.paused;
      this.ready = this.audioWorklet.addModule(code);
      this.addEventListener('statechange', () => states.push([this.state, V.player.isPlaying(), Math.round(performance.now())]));
    }
  };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...more) {
    const { context: c } = this;
    if (c.own && to === c.destination) c.ready.then(() => {
      const el = new AudioWorkletNode(c, 'ouvido', { channelCount: 1, channelCountMode: 'explicit' });
      el.port.onmessage = ({ data: [at, peak] }) => heard.push({ at, peak });
      connect.call(this, el);
    });
    return connect.call(this, to, ...more);
  };
  document.addEventListener('DOMContentLoaded', () => {
    for (const type of ['play', 'pause', 'ended', 'volumechange']) V.player.audio.addEventListener(type, () => music.push({ type, at: outs[0]?.currentTime ?? 0, ms: Math.round(performance.now()) }));
  });
});

async function sons() {
const g = await t.open('sons', { ...t.devices[PHONE], viewport: { width: 390, height: 844 } }, ear);
const { p, js, step, until } = g;
const wait = (ms) => p.waitForTimeout(ms);
await js(songs);
const cd = (name) => js((n) => (V.fluxo.visual('encarte'), V.fluxo.encarte.pick(cds[n], false)), name);
const on = (yes) => js((yes) => V.ruidos.setOn(yes), yes);
const clear = () => js(() => (heard.length = music.length = states.length = 0));
const load = async (name) => {
  await cd(name);
  await wait(350);
  await clear();
  await p.locator('.cd-actions [data-book=load]').tap();
};
const plays = (title, what) => until((title) => V.player.isPlaying() && !V.player.waiting && song() === title, title, 'a música entrar: ' + what, 5000);
const asleep = () => until(() => !outs[0] || outs.at(-1).state !== 'running', null, 'a saída dormir', 4000);
// Os sons, juntos em trechos separados por mais de 30 ms de silêncio: [começo, fim, pico], em ms desde o primeiro.
const takes = () => js(() => {
  const out = [];
  for (const { at, peak } of heard) {
    const last = out.at(-1);
    if (last && at - last[1] < .03) (last[1] = at), (last[2] = Math.max(last[2], peak));
    else out.push([at, at, peak]);
  }
  const [t0] = out[0] || [0];
  return out.map(([a, b, peak]) => [Math.round((a - t0) * 1000), Math.round((b - t0) * 1000), +peak.toFixed(3)]);
});
// Nada pode soar entre a música começar e parar. O que soava some em menos de 30 ms.
const over = () => js(() => heard.filter((h) => {
  const past = music.filter((m) => /play|pause|ended/.test(m.type) && m.at < h.at - .03);
  return past.at(-1)?.type === 'play';
}).length);
const seat = () => js(() => { V.ui.settings.visual = 'encarte'; V.fluxo.show(true); });

await step('os sons são baixos, bem abaixo da música, e nenhum salta: medidos com o peso que o ouvido dá', async () => {
  // O ruído de cada um é sorteado: vale o do meio, de nove, logo no primeiro instante da saída, que é quando a primeira tecla soa.
  // pico, em dB; ouvido e celular: os 100 ms mais fortes, com o peso K (ITU-R BS.1770), e só acima de 500 Hz, que é o que sai do
  // alto-falante de um celular. Uma música sai a uns -12 nessa régua.
  const r = await js(async () => {
    const R = 48000;
    const once = async (list, from) => {
      const ctx = new OfflineAudioContext(3, R * 2.2, R);
      const src = ctx.createGain(), three = ctx.createChannelMerger(3);
      const filter = (type, hz, q, gain = 0) => {
        const f = ctx.createBiquadFilter();
        f.type = type;
        [f.frequency.value, f.Q.value, f.gain.value] = [hz, q, gain];
        return f;
      };
      three.connect(ctx.destination);
      src.connect(three, 0, 0);
      const k = src.connect(filter('highshelf', 1500, 0, 4)).connect(filter('highpass', 38, -6));
      k.connect(three, 0, 1);
      k.connect(filter('highpass', 500, -5.3)).connect(filter('highpass', 500, 2.3)).connect(three, 0, 2);
      const kit = V.ruidos.kit(ctx, src);
      const ends = Math.max(...list.map(([name, how]) => kit[name](from, how)));
      const b = await ctx.startRendering();
      const [d, ear, phone] = [0, 1, 2].map((i) => b.getChannelData(i));
      let [peak, last] = [0, 0];
      d.forEach((v, i) => { v = Math.abs(v); peak = Math.max(peak, v); if (v > 2e-5) last = i / R; });
      const loud = (x) => { const n = R / 10; let [sum, top] = [0, 0]; for (let i = 0; i < x.length; i++) { sum += x[i] ** 2 - (i < n ? 0 : x[i - n] ** 2); top = Math.max(top, sum / n); } return 10 * Math.log10(top) - .7; };
      return { peak: 20 * Math.log10(peak), ear: loud(ear), phone: loud(phone), last: last - from, ends: ends + .012 - from };
    };
    const render = async (list) => {
      const all = await Promise.all([...Array(9).keys()].map((i) => once(list, i * .00137)));
      const mid = (k) => +all.map((x) => x[k]).sort((a, b) => a - b)[4].toFixed(1);
      return { peak: mid('peak'), ear: mid('ear'), phone: mid('phone'), top: +Math.max(...all.map((x) => x.peak)).toFixed(1), last: +Math.max(...all.map((x) => x.last)).toFixed(3), ends: +all[0].ends.toFixed(3) };
    };
    const all = [['abre'], ['solta'], ['assenta'], ['tampa'], ['giro', 1], ['laser', 5], ['tecla'], ['freia', .7]];
    const out = {};
    for (const one of all) out[one[0]] = await render([one]);
    out.todos = await render(all);
    return out;
  });
  const { todos, ...each } = r;
  if (process.env.MEDIR) console.log(JSON.stringify(r, null, 1));
  const want = { abre: -45.4, solta: -47.3, assenta: -43.1, tampa: -46, giro: -44.5, laser: -47, tecla: -50.4, freia: -44.8 };
  for (const [name, ear] of Object.entries(want)) ok(Math.abs(each[name].ear - ear) < 2 && each[name].last <= each[name].ends && each[name].last > .03, name + ': ' + JSON.stringify(each[name]));
  for (const k of ['ear', 'phone']) {
    const list = Object.values(each).map((x) => x[k]).sort((a, b) => b - a);
    ok(list[0] < -42 && list[0] - list[4] < 6, 'um som salta sobre os outros, ' + k + ': ' + JSON.stringify(each)); // na 2.8.1, 9 e 7
  }
  ok(Math.max(...Object.values(each).map((x) => x.peak)) < -20 && todos.top < -12, 'picos: ' + JSON.stringify(r));
  ok(each.tecla.last <= .075, 'a tecla acaba antes de a música entrar: ' + each.tecla.last);
});

await step('vêm desligados, e assim nenhuma saída de som se abre. A chave fica em Ajustes, e a escolha, guardada', async () => {
  await seat();
  await js(() => V.ui.playCtx(cds.Um));
  await plays('Tom 1', 'a primeira de todas');
  await load('Dois');
  await plays('Tom 4', 'outro CD');
  await p.locator('#fx-play').tap();
  await until(() => !V.player.isOn(), null, 'pausar na hora', 60);
  await cd('Dois');
  await wait(350);
  await g.swipe(290, 245, 65, 245, { steps: 10, hold: 40 });
  await until(() => /Disco Três/.test(document.querySelector('.cd-name').textContent), null, 'a estante andar');
  ok(await js(() => outs.length) === 0, 'uma saída de som se abriu');
  await js(() => V.ui.go('ajustes', { page: true }));
  await p.click('.set-list [data-id=ui]');
  const sw = p.locator('#view [data-act="toggle-ruidos"]');
  await wait(600); // um toque logo depois de um arrasto, o Chrome às vezes entrega sem o clique
  ok(await sw.getAttribute('role') === 'switch' && await sw.getAttribute('aria-checked') === 'false' && await sw.getAttribute('aria-label') === 'Sons do aparelho', 'a chave não veio desligada');
  await sw.tap();
  ok(await sw.getAttribute('aria-checked') === 'true', 'a chave não ligou');
  await until(async () => (await V.store.kv('settings')).ruidos === true, null, 'a escolha ficar guardada');
  await wait(200);
  ok(await js(() => outs.length) === 0, 'ligar a chave já abriu a saída');
  await js(() => V.ui.closeCdPage());
});

await step('pôr um CD: a caixa, o disco e a leitura soam no silêncio, e a música entra depois do último', async () => {
  await js(() => V.ui.playCtx(cds.Um));
  await plays('Tom 1', 'a de antes');
  let spun = 0;
  // Na primeira vez, a saída ainda está sendo criada. Nas duas últimas, o disco assenta atrasado, como num celular ocupado.
  for (const [name, first, late = 0] of [['Dois', 'Tom 4'], ['Um', 'Tom 1'], ['Dois', 'Tom 4', 300], ['Um', 'Tom 1', 900]]) {
    // left: quanto falta para a música quando o disco assenta, em ms.
    await js((late) => { const { seat } = V.fluxo; V.fluxo.seat = (on) => (on ? seat(on) : setTimeout(() => ((V.fluxo.seat = seat), (window.left = Math.round(V.player.waiting - performance.now())), seat(on)), late)); }, late);
    await load(name);
    await plays(first, name);
    await wait(500);
    const s = await takes();
    const m = await js(() => music.map((m) => m.type).join());
    const left = await js(() => window.left);
    const say = name + ', faltando ' + left + ' ms: ' + JSON.stringify([s, m]);
    ok(m === 'pause,play', 'a música parou no toque e entrou uma vez. ' + say);
    ok(await over() === 0, 'um som por cima da música. ' + say);
    const gap = await js(() => Math.round((music.at(-1).at - heard.at(-1).at) * 1000));
    ok(gap > 20, 'entre o último som e a música, ms: ' + gap + '. ' + say);
    // O motor e a lente, se ainda couberem: um trecho só, que acaba perto da música.
    const [on, off] = s.at(-1);
    // Ele só gira com a tampa fechada, 0,34 s depois de assentar (2.7).
    if (left > 890) ok(on > (name === 'Um' ? 950 : 0) && on < 2340 && off < 2640 && off - on > 150 && gap < 400, 'o eixo e o motor. ' + say), spun++;
    if (left < 790) ok(off - on < 150, 'o motor sem ter tempo. ' + say);
    if (name === 'Dois' || late) { await asleep(); continue; }
    const has = (a, b) => s.some(([x, y]) => x < b && y > a);
    ok(has(0, 100) && has(330, 560), 'a trava e o disco solto. ' + say);
    ok(Math.max(...s.map((x) => x[2])) < .1, 'alto demais. ' + say);
  }
  ok(spun > 0, 'o motor nunca teve tempo');
  ok(await js(() => outs.length === 1 && outs[0].alone), 'uma saída só, aberta com a música parada');
});

await step('com a música tocando, nada soa, nem a saída abre: as teclas, a estante e o mesmo CD', async () => {
  await js(() => V.ui.playCtx(cds.Um));
  await plays('Tom 1', 'a de antes');
  await asleep();
  await clear();
  await p.locator('#fx-next').tap();
  await plays('Tom 2', '⏭');
  await p.locator('#fx-prev').tap();
  await plays('Tom 1', '⏮');
  await cd('Dois');
  await wait(300);
  await g.swipe(290, 245, 65, 245, { steps: 10, hold: 40 });
  await wait(400);
  await cd('Um');
  await wait(300);
  await p.locator('.cd-actions [data-book=load]').tap();
  await wait(1300);
  const s = await js(() => ({ heard: heard.length, states, on: V.player.isPlaying(), volume: V.player.audio.volume }));
  ok(!s.heard && !s.states.length && s.on && s.volume === 1, JSON.stringify(s));
});

await step('ao pausar, a música cala e depois vem a tecla; ao tocar, a tecla vem antes. O botão obedece na hora', async () => {
  await clear();
  await p.locator('#fx-play').tap();
  await until(() => !V.player.isOn() && document.querySelector('#fx-play').getAttribute('aria-label') === 'Tocar', null, 'pausar', 100);
  await wait(950);
  let s = await takes();
  ok(s.length && s.at(-1)[1] > 400 && s.at(-1)[1] < 800, 'a tecla e o freio: ' + JSON.stringify(s));
  ok(await js(() => music.map((m) => m.type).join()) === 'pause', 'a música: ' + JSON.stringify(await js(() => music)));
  await clear();
  await p.locator('#fx-play').tap();
  await until(() => V.player.isPlaying(), null, 'tocar', 500);
  await wait(300);
  s = await takes();
  const gap = await js(() => Math.round((music.find((m) => m.type === 'play').at - heard[0].at) * 1000));
  ok(s.length && s.at(-1)[1] < 80 && gap >= 45 && gap < 200 && await over() === 0, 'a tecla antes da música, ms: ' + JSON.stringify([gap, s]));
  // Dois toques seguidos no ▶ são tocar e pausar, como sempre.
  await js(() => V.player.pause());
  await js(() => { const b = document.querySelector('#fx-play'); b.click(); b.click(); });
  await wait(400);
  ok(!await js(() => V.player.isOn()), 'dois toques seguidos deixaram a música tocando');
  // Com a música pausada, a tecla de próxima também soa, e ela entra em seguida.
  await clear();
  await p.locator('#fx-next').tap();
  await plays('Tom 2', '⏭ na pausa');
  await wait(300);
  ok((await takes()).length && await over() === 0, '⏭ na pausa: ' + JSON.stringify(await takes()));
});

await step('um toque que pula a leitura cala o que ainda soava', async () => {
  await load('Dois');
  await until(() => V.player.waiting && visor() === 'Lendo', null, 'o visor dizer LENDO');
  await wait(250);
  const r = await p.locator('#fx-deck > .fx-cd').boundingBox();
  await p.touchscreen.tap(r.x + r.width / 2, r.y + r.height * .3);
  await plays('Tom 4', 'pular');
  await wait(1300);
  ok(await js(() => heard.length) > 0 && await over() === 0, 'o motor continuou por cima da música: ' + JSON.stringify(await takes()));
});

await step('no fim do CD, o freio e a lente. A saída dorme 1 s depois do último som, e é sempre a mesma', async () => {
  await js(() => V.ui.playCtx(cds.Dois, { index: 2 }));
  await plays('Tom 6', 'a última');
  await asleep();
  await clear();
  await js(() => V.player.seek(7.2));
  await until(() => V.player.over, null, 'o CD acabar', 4000);
  const at = await js(() => performance.now());
  await wait(1100);
  const s = await takes();
  ok(s.length && s.at(-1)[1] > 650 && s.at(-1)[1] < 900 && await over() === 0, 'o freio e a lente: ' + JSON.stringify(s));
  await asleep();
  const [state] = await js(() => states.filter(([x]) => x === 'suspended'));
  ok(state[2] - at > 1400 && state[2] - at < 2600, 'a saída dormiu em ms: ' + (state[2] - at));
  ok(await js(() => outs.length) === 1, 'saídas abertas: ' + await js(() => outs.length));
});

await step('na Coleção, passar os CDs não faz som, nem com a música parada: no dedo, num arremesso e pelo teclado', async () => {
  await js(() => V.player.pause());
  await cd('Dois');
  await wait(400);
  await asleep();
  await clear();
  const name = () => js(() => document.querySelector('.cd-name h2').textContent);
  const names = [await name()];
  for (const go of [() => g.swipe(290, 245, 65, 245, { steps: 12, hold: 40 }), () => g.swipe(100, 245, 340, 245, { steps: 4 }), () => p.keyboard.press('ArrowRight')]) {
    await go();
    await wait(700);
    names.push(await name());
  }
  ok(names.every((n, i) => !i || n !== names[i - 1]), 'a estante não andou: ' + names.join());
  const s = await js(() => [heard.length, states.length]);
  ok(!s[0] && !s[1], 'passar os CDs fez som, ou abriu a saída: ' + JSON.stringify(s));
  // E pôr outro CD continua soando.
  await load('Um');
  await plays('Tom 1', 'pôr o CD');
  ok(await js(() => heard.length) > 3, 'pôr um CD ficou mudo');
  ok(await over() === 0, 'um som por cima da música');
});

await step('fora do Modo CD, com uma tela por cima, o app escondido ou o movimento reduzido, silêncio', async () => {
  const none = async (what, before, after) => {
    await js(() => V.player.pause());
    await asleep();
    await before();
    await clear();
    await js(() => { V.ruidos.play('assenta'); V.ruidos.play('tecla'); });
    await wait(200);
    ok(await js(() => !heard.length && !states.length), what + ' fez som');
    await after();
  };
  const hide = (on) => js((on) => {
    for (const [k, v] of [['hidden', on], ['visibilityState', on ? 'hidden' : 'visible']]) Object.defineProperty(document, k, { configurable: true, get: () => v });
    document.dispatchEvent(new Event('visibilitychange'));
  }, on);
  await none('a Clássica', () => js(() => V.fluxo.show(false)), () => js(() => V.fluxo.show(true)));
  await none('Navegar', () => js(() => V.ui.go('ajustes', { page: true })), () => js(() => V.ui.closeCdPage()));
  await none('o app escondido', () => hide(true), () => hide(false));
  await none('o movimento reduzido', () => p.emulateMedia({ reducedMotion: 'reduce' }), () => p.emulateMedia({ reducedMotion: 'no-preference' }));
  await on(false);
  ok(await js(() => outs[0].state) === 'closed', 'desligar não fechou a saída');
  await none('a chave desligada', () => {}, () => on(true));
});

await step('com o equalizador ligado, a música não percebe os sons', async () => {
  await js(() => V.eq.commit(V.curvas.lines('curva grave = +9 +7 +4 0 -2 -2 0 0 0 0\n* | * | grave'), 'arquivo'));
  await js(() => (V.fluxo.visual('tocando'), V.ui.playCtx(cds.Um)));
  await plays('Tom 1', 'com a curva');
  for (let i = 0; i < 2; i++) {
    await p.locator('#fx-play').tap();
    await wait(900);
    const at = await js(() => V.player.time());
    await p.locator('#fx-play').tap();
    await until((at) => V.player.time() > at + .4, at, 'a música andar depois da pausa', 3000);
  }
  const s = await js(() => ({ routed: V.som.routed(), eq: V.som.context()?.state, volume: V.player.audio.volume, rate: V.player.audio.playbackRate, odd: music.filter((m) => m.type === 'volumechange').length, over: V.player.isPlaying() }));
  ok(s.routed && s.eq === 'running' && s.volume === 1 && s.rate === 1 && !s.odd && s.over, JSON.stringify(s));
  ok(await over() === 0, 'um som por cima da música');
});
await g.close();

const pc = await t.open('sons no computador', PC, ear);
await pc.js(songs);
await pc.step('o volume é o da Trilha, mudo é mudo, e o teclado: Espaço não é uma tecla do aparelho, Enter no ▶ é', async () => {
  const { p, js, until } = pc;
  await js(() => { V.ruidos.setOn(true); V.ui.settings.visual = 'tocando'; V.fluxo.show(true); V.ui.playCtx(cds.Um); });
  await until(() => V.player.isPlaying(), null, 'tocar');
  await js(() => V.player.pause());
  const peak = async (name) => {
    await js((name) => { heard.length = 0; V.ruidos.play(name); }, name);
    await p.waitForTimeout(350);
    return js(() => heard.reduce((m, h) => Math.max(m, h.peak), 0));
  };
  await peak('assenta');
  const full = await peak('assenta');
  await js(() => V.player.setVolume(.5));
  const half = await peak('assenta');
  await js(() => V.player.toggleMute());
  const mute = await peak('assenta');
  await js(() => (V.player.toggleMute(), V.player.setVolume(1)));
  ok(full > .02 && full < .1 && half / full > .15 && half / full < .4 && mute === 0, JSON.stringify([full, half, mute]));
  await js(() => { heard.length = 0; document.activeElement.blur(); });
  await p.keyboard.press('Space');
  await until(() => V.player.isPlaying(), null, 'Espaço tocar');
  await p.keyboard.press('Space');
  await until(() => !V.player.isOn(), null, 'Espaço pausar');
  await p.waitForTimeout(300);
  ok(await js(() => heard.length) === 0, 'Espaço fez som');
  await p.locator('#fx-play').focus();
  await p.keyboard.press('Enter');
  await until(() => V.player.isPlaying(), null, 'Enter tocar', 1000);
  ok(await js(() => heard.length > 0 && document.activeElement.id) === 'fx-play', 'Enter no ▶');
});
await pc.close();
}

const groups = { leitura, fim, sons };
const asked = process.argv.slice(2).filter((a) => groups[a]);
await Promise.all((asked.length ? asked : Object.keys(groups)).map((k) => groups[k]()));
await t.done();
