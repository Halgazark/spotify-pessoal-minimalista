/*
 * Outro som precisa da saída: uma ligação, um vídeo, a voz do mapa. Uso: node tests/interrupcao.mjs
 *
 * No Android (Chrome e app), quem pausa a música é o navegador, e é ele que a faz tocar de novo no fim. Aqui, os dois
 * gestos dele são imitados chamando pause() e play() direto no <audio>, sem passar pelo player. No iPhone, o navegador só
 * avisa (navigator.audioSession). O outro lado da ponte do app está em PlayerTest.java, e o teste com um Android de
 * verdade, em android/LEIA-ME.md ("Como verificar interrupções de áudio").
 */
import { start, ok, PHONE } from './navegador.mjs';
const t = await start();
for (const eq of [false, true]) {
  const g = await t.open(eq ? 'com curva' : 'direto', { ...t.devices[PHONE], userAgent: t.devices[PHONE].userAgent + ' TrilhaAndroid/2.3' }, (ctx) => ctx.addInitScript(() => {
    window.estados = [];
    window.trilhaApp = { postMessage(s) {
      const m = JSON.parse(s);
      if (m.t === 'estado') estados.push(m);
    } };
    window.ultimo = () => estados[estados.length - 1];
    window.acao = (acao) => trilhaApp.onmessage({ data: JSON.stringify({ t: 'acao', acao }) });
    window.sistema = (gesto) => HTMLMediaElement.prototype[gesto].call(V.player.audio);
  }));
  const { js, until, step } = g;
  const quieta = () => until(() => !V.player.isPlaying() && !ultimo().tocando, null, 'a pausa chegar à notificação', 4000);
  if (eq) await js(() => V.eq.commit(V.curvas.lines('curva leve = +1 0 0 0 0 0 0 0 0 +1\n* | * | leve'), 'arquivo'));
  await g.album('Janela Aberta', 0);
  await g.playing();
  await until(() => window.ultimo()?.tocando && V.player.time() > 0.1, null, 'notificação');
  await step('uma ligação pausa, e a música volta sozinha do mesmo ponto', async () => {
    ok(await js((eq) => V.som.routed() === eq, eq), 'caminho do som');
    const at = await js(() => (V.player.seek(7), sistema('pause'), V.player.time()));
    await quieta();
    ok(await js((at) => !V.player.isOn() && Math.abs(V.player.time() - at) < 0.1, at), 'pausada no ponto');
    // Abrir a janela no meio da ligação não disputa o som.
    await js(() => dispatchEvent(new Event('focus')));
    await g.p.waitForTimeout(300);
    ok(await js(() => !V.player.isPlaying()), 'voltou antes da hora');
    await js(() => sistema('play'));
    await until((at) => V.player.time() > at + 0.15 && V.player.isOn() && ultimo().tocando && (!V.som.routed() || V.som.context().state === 'running'), at, 'voltou com som');
    ok(await js((at) => V.player.time() < at + 2, at), 'saltou');
  });
  for (const quem of ['o fone que saiu', 'o timer', 'a tecla de pausar']) await step(quem + ' durante a ligação: a música não volta', async () => {
    await js(() => sistema('pause'));
    await quieta();
    await js((quem) => (quem === 'o timer' ? V.player.sleepIn(0.002) : quem === 'o fone que saiu' ? acao('pause') : V.player.pause()), quem);
    await g.p.waitForTimeout(quem === 'o timer' ? 500 : 60);
    await js(() => void sistema('play'));
    await g.p.waitForTimeout(400);
    ok(await js(() => !V.player.isOn() && V.player.audio.paused && !ultimo().tocando), 'voltou sem ninguém querer');
    await js(() => V.player.play()); // e o botão continua valendo
    await g.playing();
    await until(() => ultimo().tocando, null, 'a notificação');
  });
  await step('tocar durante a ligação e ser pausada de novo: a volta continua valendo', async () => {
    await js(() => sistema('pause'));
    await quieta();
    await js(() => (V.player.pause(), V.player.play()));
    await g.playing();
    await js(() => sistema('pause'));
    await quieta();
    await js(() => void sistema('play'));
    await g.playing();
  });
  // O APK 2.3 pede o som ao Android quando a página manda "espera", e o pedido dele tira o som do próprio WebView.
  await step('a página nunca faz o app pedir o som', async () => {
    ok(await js(() => estados.length > 5 && estados.every((e) => !('espera' in e))), 'mandou “espera”');
  });
  await g.close();
}
const g = await t.open('navegador', PHONE, ctx => ctx.addInitScript(() => {
  Object.defineProperty(navigator, 'audioSession', { value: new EventTarget() });
  window.aviso = state => {
    navigator.audioSession.state = state;
    navigator.audioSession.dispatchEvent(new Event('statechange'));
  };
}));
await g.step('o iPhone confirma a interrupção e a volta. Só abrir a janela não dá play', async () => {
  await g.album('Janela Aberta', 0);
  await g.playing();
  await g.js(() => { aviso('interrupted'); window.dispatchEvent(new Event('focus')); });
  ok(await g.js(() => !V.player.isPlaying() && V.player.isOn()), 'voltou cedo, ou esqueceu que ia voltar');
  await g.js(() => aviso('active'));
  await g.playing();
  await g.js(() => { V.player.pause(); aviso('interrupted'); aviso('active'); });
  ok(await g.js(() => !V.player.isOn()), 'pausa manual');
});
await g.step('no iPhone, a pausa dele pode chegar antes do aviso', async () => {
  await g.js(() => V.player.play());
  await g.playing();
  await g.js(() => V.player.audio.pause());
  await g.p.waitForTimeout(90);
  await g.js(() => aviso('interrupted'));
  ok(await g.js(() => V.player.interrupted), 'não reconheceu a pausa');
  await g.js(() => V.player.toggle()); // a pessoa desiste no botão
  await g.js(() => aviso('active'));
  ok(await g.js(() => !V.player.isOn()), 'voltou depois de a pessoa desistir');
});
await g.close();
await t.done();
