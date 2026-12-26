/* Trilha · som.js
 * O caminho do som com o equalizador (quem decide a curva de cada música é equalizador.js).
 *
 * Sem nenhuma curva para usar, nada disto existe: o <audio> do player toca direto, como sempre tocou. Com uma, o
 * som dele passa a sair por um AudioContext, e createMediaElementSource não tem volta: vale até recarregar.
 *
 *   música ─┬─ atraso ───────────────────────────────────────────── direto ────┬─ saída
 *           └─ volume de entrada ─ 10 filtros ─ limitador ─ acerto ─ filtrado ─┘
 *
 * - "direto" é o som do arquivo, sem mudar nada. É o que toca nas músicas sem curva: a curva plana desliga mesmo o
 *   efeito, porque até o limitador mexeria nos picos de uma música alta. Só ao comparar ("Sem a curva") ele toca mais
 *   baixo, no volume que a música tem com a curva.
 * - o volume de entrada desce o tanto que a curva sobe no ponto mais alto (V.curvas.preamp), para não distorcer.
 *   O limitador segura o que sobrar.
 * - o limitador do navegador adianta a análise em 6 ms e soma um ganho fixo: o "atraso" deixa os dois ramos
 *   juntos (sem isso, a troca de um para o outro soaria oca) e o "acerto" tira esse ganho.
 */
(() => {
  const V = window.V;
  const C = V.curvas;
  const audio = V.player.audio;
  const Q = 1.41;
  const LIMIT = { threshold: -0.5, knee: 0, ratio: 10, attack: 0.001, release: 0.06 };
  // O ganho que a norma manda o DynamicsCompressor somar: (1 / o que ele faz com um som no máximo) ^ 0,6.
  const MAKEUP = 0.6 * -LIMIT.threshold * (1 - 1 / LIMIT.ratio);
  const WAKE = 0.12; // o limitador começa abaixando tudo e leva uns 100 ms para soltar
  const db = (x) => 10 ** (x / 20);

  // Um valor que muda aos poucos. move(to, wait, secs): vai do valor de agora até "to", começando daqui a "wait"
  // segundos e levando "secs". O valor de agora sai desta conta: o Firefox não diz o de uma troca em andamento.
  function knob(ctx, param, v) {
    let a = v;
    let b = v;
    let t0 = 0;
    let t1 = 0;
    param.value = v;
    const now = () => {
      const t = ctx.currentTime;
      return t >= t1 ? b : t <= t0 ? a : a + ((b - a) * (t - t0)) / (t1 - t0);
    };
    const move = (to, wait = 0, secs = 0) => {
      a = now();
      b = to;
      t0 = ctx.currentTime + wait;
      t1 = t0 + secs;
      param.cancelScheduledValues(0);
      param.setValueAtTime(a, ctx.currentTime);
      if (wait) param.setValueAtTime(a, t0);
      if (secs) param.linearRampToValueAtTime(b, t1);
      else param.setValueAtTime(b, t0);
    };
    return { now, move };
  }

  // Monta os dois ramos num contexto (o de verdade ou um OfflineAudioContext, nos testes).
  // Devolve { input, output, set(gains, quick, bare), hear(), warm() }.
  function chain(ctx) {
    const rate = ctx.sampleRate;
    const input = ctx.createGain();
    const output = ctx.createGain();
    const dry = ctx.createGain();
    const wet = ctx.createGain();
    const pre = ctx.createGain();
    const post = ctx.createGain();
    post.gain.value = db(-MAKEUP);
    // Um número inteiro de amostras, igual à conta do limitador (que tem um máximo): os ramos coincidem.
    const ahead = ctx.createDelay(0.05);
    ahead.delayTime.value = Math.min(Math.floor(0.006 * rate + 1e-4), 1023) / rate;
    const bands = C.BANDS.map((f) => {
      const b = ctx.createBiquadFilter();
      b.type = 'peaking';
      b.frequency.value = Math.min(f, rate / 2);
      b.Q.value = Q;
      return b;
    });
    const limiter = ctx.createDynamicsCompressor();
    for (const k in LIMIT) limiter[k].value = LIMIT[k];
    const ear = ctx.createAnalyser(); // só escuta o que entra
    ear.fftSize = 16384;
    ear.smoothingTimeConstant = 0;
    input.connect(ahead).connect(dry).connect(output);
    [pre, ...bands, limiter, post, wet, output].reduce((a, b) => a.connect(b));

    const direct = knob(ctx, dry.gain, 1);
    const filtered = knob(ctx, wet.gain, 0);
    const volume = knob(ctx, pre.gain, 1);
    const tones = bands.map((b) => knob(ctx, b.gain, 0));
    let on = false; // o que se ouve é o ramo dos filtros
    let fed = false; // o som da música entra nele (ainda, logo depois de desligar)
    let plain = 1; // o volume do ramo direto, quando é ele que se ouve
    let parts = null; // a energia da música em cada terço de oitava, nos últimos segundos
    let off = 0;
    // Passa de um ramo para o outro.
    const pass = (to, wait, quick) => {
      const secs = quick ? 0.008 : 0.04;
      direct.move(to ? 0 : plain, wait, secs);
      filtered.move(to, wait, secs);
    };

    // A curva em uso, já com a intensidade; null ou plana = sem efeito. quick: a música está trocando, e não há
    // som passando para suavizar. bare: a pessoa compara, e ouve sem a curva, no volume que a música tem com ela. Os
    // filtros continuam prontos: a volta é na hora.
    function set(gains, quick, bare) {
      clearTimeout(off);
      if (quick) parts = null; // é outra música
      const was = plain;
      plain = bare && !C.isFlat(gains) ? db(C.preamp(gains) + C.loud(gains, parts)) : 1;
      if (C.isFlat(gains)) {
        if (on || was !== 1) pass(0, 0, quick);
        on = false;
        // Os filtros param de gastar bateria. O que ainda soava neles acaba sozinho, sem ninguém ouvir.
        off = setTimeout(() => {
          if (fed) input.disconnect(pre), input.disconnect(ear);
          fed = false;
        }, 300);
        return;
      }
      const vol = db(C.preamp(gains));
      if (quick || !fed) {
        volume.move(vol);
        tones.forEach((k, i) => k.move(gains[i]));
      } else {
        // De uma curva para outra, sem estalo. O volume que desce vai na frente dos filtros; o que sobe, depois: no
        // meio da troca, o som nunca fica mais alto do que deveria.
        const down = vol < volume.now();
        volume.move(vol, down ? 0 : 0.03, 0.03);
        tones.forEach((k, i) => k.move(gains[i], down ? 0.03 : 0, 0.03));
      }
      // O ramo que estava parado fica pronto, com o som já correndo nele, antes de ser ouvido.
      const wait = Math.max(quick ? 0.012 : fed ? 0 : 0.1, warmAt - ctx.currentTime);
      if (!fed) input.connect(pre), input.connect(ear);
      fed = true;
      if (bare ? on || was !== plain : !on) pass(bare ? 0 : 1, bare ? 0 : wait, quick);
      on = !bare;
    }

    // Chamada algumas vezes por segundo, com a música tocando e uma curva em uso: o som mais recente pesa mais. Com isto,
    // o volume de "Sem a curva" é o desta música: pelo de uma comum, a diferença chegaria a 3 dB.
    const bins = new Float32Array(ear.frequencyBinCount);
    function hear() {
      ear.getFloatFrequencyData(bins);
      const hz = rate / ear.fftSize;
      const now = C.THIRDS.map((f) => {
        let e = 0;
        for (let k = Math.ceil((f * 2 ** (-1 / 6)) / hz), end = Math.min(bins.length, (f * 2 ** (1 / 6)) / hz); k < end; k++) e += 10 ** (bins[k] / 10);
        return e;
      });
      if (now.some((e) => e > 1e-12)) parts = parts ? parts.map((e, i) => e * 0.97 + now[i]) : now;
    }

    // O limitador se solta antes de ser preciso, com um som fraco demais para existir (−160 dB): em silêncio, o
    // navegador nem o põe para trabalhar.
    const warmAt = ctx.currentTime + WAKE;
    const hum = ctx.createConstantSource();
    hum.offset.value = 1e-8;
    hum.connect(pre);
    hum.start();
    hum.stop(warmAt + 0.05);
    return { input, output, set, hear, warm: () => ctx.currentTime >= warmAt };
  }

  /* ---------- o contexto de verdade ---------- */
  const AC = window.AudioContext || window.webkitAudioContext;
  const S = {
    can: !!AC, // o navegador sabe fazer
    use: false, // há alguma curva a usar (equalizador.js): só com isto o som passa por aqui
    chain,
    Q,
    LIMIT,
  };
  let ctx = null;
  let graph = null;
  let source = null; // o <audio> já sai por aqui
  let gains = null;
  let bare = false;
  let sleepT = 0;
  let tries = 0;
  let broken = false; // a saída de som falhou (um fone que desligou, a troca de saída no Windows)
  let retryT = 0;
  let pulse = 0;
  let beat = -1;
  const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));

  function make() {
    try {
      ctx = new AC({ latencyHint: 'playback' });
      graph = chain(ctx);
      graph.output.connect(ctx.destination);
      graph.set(gains, true, bare);
      ctx.addEventListener('statechange', watch);
      ctx.addEventListener('error', () => {
        broken = true;
        watch();
      });
    } catch {
      S.can = false; // sem equalizador neste navegador, mas tocando
      ctx = graph = null;
    }
    try {
      // No iPhone, sem isto o som calaria com a tela apagada ou com a chave no silencioso.
      if (ctx && navigator.audioSession) navigator.audioSession.type = 'playback';
    } catch {}
  }

  // Dentro do toque que começa a música (player.js): os navegadores só deixam o contexto andar depois de um.
  function wake() {
    if (!S.can || (!S.use && !source)) return;
    if (!ctx) make();
    if (!ctx) return;
    if (ctx.state !== 'running') lift();
    clearTimeout(sleepT);
    if (audio.paused) sleep(); // se a música acabar não começando, volta a dormir
  }

  // Tem a vez antes de a música ganhar o arquivo: passa o <audio> para cá assim que o contexto anda. Se ele não
  // andar logo, a música começa sem a curva, e entra depois (watch): nunca deixa de tocar por causa disto.
  async function ready() {
    if (source || !S.use || !ctx) return !!source;
    const end = performance.now() + 500;
    while (performance.now() < end) {
      if (ctx.state === 'running' && graph.warm()) break;
      await waitMs(15);
    }
    return route();
  }

  function route() {
    if (source || !ctx || !S.use || ctx.state !== 'running') return !!source;
    try {
      source = ctx.createMediaElementSource(audio);
      source.connect(graph.input);
      if (!audio.paused) guard();
    } catch {
      S.can = !!source;
    }
    return !!source;
  }

  // Põe o contexto para andar. Depois de uma falha na saída de som, o Chrome não responde só ao resume(): precisa do
  // suspend() antes, mesmo já parado.
  function lift() {
    if (!broken) return void ctx.resume().catch(() => {});
    const go = () => audio.paused || ctx.resume();
    ctx.suspend().then(go, go).catch(() => {});
  }

  // O navegador pode parar o contexto sozinho (uma ligação, a troca do fone). Com o <audio> passando por ele, a
  // música ficaria muda e parada sem pausar: insiste até voltar.
  function watch() {
    clearTimeout(retryT);
    if (!ctx || ctx.state === 'closed') return;
    if (ctx.state === 'running') {
      // Só vale como de volta se ficar: sem saída nenhuma, ele anda e falha de novo em seguida.
      retryT = setTimeout(() => ((tries = 0), (broken = false)), 3000);
      return void (S.use && !source && !audio.paused && route());
    }
    if (audio.paused || ctx.state === 'interrupted' || V.player.interrupted) return;
    lift();
    retryT = setTimeout(watch, Math.min(8000, 250 * 2 ** tries++));
  }

  // A curva da música atual. quick: junto com o arquivo novo (player.js). plain: ouvir sem ela, para comparar.
  function set(g, quick, plain) {
    gains = g;
    bare = !!plain;
    if (graph) graph.set(g, quick, bare);
  }

  // Alguém ligou o equalizador ou fez a primeira curva com a música já tocando.
  function start() {
    if (!S.use || source || !S.can || audio.paused) return;
    wake();
    watch();
  }

  // Pausada, o contexto parado não gasta bateria nem segura a saída de som. O pequeno intervalo cobre a troca de
  // uma música para a outra.
  function sleep() {
    clearTimeout(sleepT);
    clearTimeout(retryT);
    clearInterval(pulse);
    if (ctx) sleepT = setTimeout(() => audio.paused && ctx.state === 'running' && ctx.suspend().catch(() => {}), 4000);
  }
  // Também há defeitos em que o contexto diz que anda, mas o relógio dele parou: reinicia.
  function guard() {
    clearInterval(pulse);
    beat = -1;
    pulse = setInterval(() => {
      if (ctx.state === 'running' && ctx.currentTime === beat) ctx.suspend().then(() => audio.paused || ctx.resume()).catch(() => {});
      beat = ctx.currentTime;
    }, 5000);
  }
  function playing() {
    wake();
    if (source) guard();
  }
  audio.addEventListener('play', playing);
  audio.addEventListener('playing', watch);
  audio.addEventListener('pause', sleep);
  audio.addEventListener('timeupdate', () => source && gains && !document.hidden && !audio.paused && graph.hear());

  V.som = Object.assign(S, { wake, ready, set, start, routed: () => !!source, context: () => ctx });
})();
