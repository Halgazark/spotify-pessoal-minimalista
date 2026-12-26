// A página real e as duas origens possíveis de avisos de som. O outro lado da ponte está em PlayerTest.java.
import { start, ok, PHONE } from './navegador.mjs';
const t = await start();
for (const eq of [false, true]) {
  const g = await t.open(eq ? 'com curva' : 'direto', { ...t.devices[PHONE], userAgent: t.devices[PHONE].userAgent + ' TrilhaAndroid/2.3' }, (ctx) => ctx.addInitScript(() => {
    window.trilhaApp = { postMessage(s) {
      const m = JSON.parse(s);
      if (m.t === 'estado') window.ultimo = m;
    } };
    window.acao = (acao) => trilhaApp.onmessage({ data: JSON.stringify({ t: 'acao', acao }) });
  }));
  const { js, until, step } = g;
  if (eq) await js(() => V.eq.commit(V.curvas.lines('curva leve = +1 0 0 0 0 0 0 0 0 +1\n* | * | leve'), 'arquivo'));
  await g.album('Janela Aberta', 0);
  await g.playing();
  await until(() => window.ultimo?.tocando && V.player.time() > 0.1, null, 'notificação');
  await step('aviso baixa o volume uma vez e devolve o valor anterior', async () => {
    ok(await js((eq) => V.som.routed() === eq, eq), 'caminho do som');
    ok(await js(() => {
      const p = V.player, v = p.audio.volume;
      acao('reduzir');
      acao('reduzir');
      const low = p.isPlaying() && Math.abs(p.audio.volume - v * 0.2) < 0.001;
      acao('devolver');
      return low && p.audio.volume === v;
    }), 'volume antes e depois');
  });
  await step('ligação segura o ponto e a saída volta a andar só ao receber o foco', async () => {
    const at = await js(() => {
      V.player.seek(7);
      acao('interromper');
      acao('interromper');
      return V.player.time();
    });
    await g.p.waitForTimeout(850);
    ok(await js(at => !V.player.isPlaying() && V.player.isOn() && ultimo.espera && !ultimo.tocando && Math.abs(V.player.time() - at) < .1, at), 'pausada no ponto');
    await js(() => acao('devolver'));
    await until(at => V.player.time() > at + .15 && ultimo.tocando && !ultimo.espera && (!V.som.routed() || V.som.context().state === 'running'), at, 'voltou com som');
    ok(await js(at => V.player.time() < at + 2, at), 'saltou');
  });
  await step('o WebView pode pausar antes de chegar o aviso', async () => {
    await js(() => V.player.audio.pause());
    await g.p.waitForTimeout(90);
    await js(() => acao('interromper'));
    ok(await js(() => ultimo.espera), 'não reconheceu a pausa externa');
    await js(() => acao('devolver'));
    await g.playing();
  });
  for (const stop of ['pause', 'perder', 'botão', 'timer']) await step(stop + ' cancela a volta, mesmo com aviso atrasado', async () => {
    await js(() => V.player.play());
    await g.playing();
    await js((stop) => {
      acao('interromper');
      if (stop === 'botão') V.player.toggle();
      else if (stop === 'timer') V.player.sleepIn(.002);
      else acao(stop);
    }, stop);
    await g.p.waitForTimeout(220);
    await js(() => acao('devolver'));
    ok(await js(() => !V.player.isOn() && !ultimo.tocando && !ultimo.espera), 'voltou sem permissão');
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
await g.step('o navegador confirma a interrupção e a volta. Só abrir a janela não dá play', async () => {
  await g.album('Janela Aberta', 0);
  await g.playing();
  await g.js(() => { aviso('interrupted'); window.dispatchEvent(new Event('focus')); });
  ok(await g.js(() => !V.player.isPlaying()), 'voltou cedo');
  await g.js(() => aviso('active'));
  await g.playing();
  await g.js(() => { V.player.pause(); aviso('interrupted'); aviso('active'); });
  ok(await g.js(() => !V.player.isOn()), 'pausa manual');
});
await g.close();
await t.done();
