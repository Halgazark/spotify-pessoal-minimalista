/* Trilha · ruidos.js
 * Os sons do aparelho, no Modo CD (versão 2.3): a trava da caixa, o disco que solta e assenta, o motor e a lente enquanto ele é
 * lido, as teclas e o freio. São feitos na hora, com Web Audio, sem nenhum arquivo de som: cada batida é a soma de poucos modos
 * de vibração (o plástico) com um estalo de ruído (o contato). Na Coleção, passar os CDs não faz som (2.8.2).
 *
 * Quem manda é a música. Só há som com ela parada: pausada, no fim do CD, ou à espera da leitura do disco. Se ela começa, o que
 * ainda soava se cala. O AudioContext é um só e não é o do equalizador (som.js): abre com a música já parada, num toque, e
 * dorme 1 s depois do último som. A chave fica em Ajustes e vem desligada; assim, ele nem chega a existir.
 */
(() => {
  const V = window.V;
  const P = V.player;
  const audio = P.audio;
  const { u } = V;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const LEAD = 70; // ms entre a tecla e a música
  const OPEN = 120; // ms que a tecla espera a saída de som abrir. Mais que isso, a música começa sem ela

  // O volume, em dB (2.8.2). ALL vale para todos: para deixá-los mais altos ou mais baixos, mude só ele. MIX segura os que
  // saltavam sobre os outros. Quem os mede é tests/ouvir-cd.mjs, com o peso que o ouvido dá a cada frequência.
  const ALL = -10;
  const MIX = { abre: -4, solta: 0, assenta: -6, tampa: 0, giro: -5, laser: 0, tecla: 0, freia: -3 };

  /* ---------- como cada um soa ---------- */
  // out: por onde sai. Serve também num OfflineAudioContext (os testes). Cada som começa daqui a wait segundos e devolve em
  // quantos segundos, a contar de agora, ele acaba.
  function kit(ctx, out) {
    const hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    let all = null; // o caminho dos sons de agora
    let bus = null; // e o do som que está sendo feito, no volume dele
    const fresh = () => {
      all = ctx.createGain();
      all.connect(out);
    };
    fresh();
    const at = (wait) => ctx.currentTime + 0.012 + wait;
    const vary = (x) => x * (0.96 + Math.random() * 0.08); // nenhuma batida sai igual à outra

    function shape(g, t, peak, rise, fall) {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + rise);
      g.gain.exponentialRampToValueAtTime(peak / 1000, t + rise + fall);
      g.gain.setValueAtTime(0, t + rise + fall + 0.002);
    }
    // Um modo do plástico: um tom que morre depressa.
    function ring(t, hz, peak, fall, to = 0) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(vary(hz), t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + fall);
      shape(g, t, peak, 0.0008, fall);
      o.connect(g).connect(bus);
      o.start(t);
      o.stop(t + fall + 0.02);
    }
    // Um estalo ou um sopro: ruído com filtro.
    function puff(t, secs, peak, { hz, to = 0, q = 1, rise = 0.001 }) {
      const s = ctx.createBufferSource();
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      s.buffer = hiss;
      f.type = 'bandpass';
      f.Q.value = q;
      f.frequency.setValueAtTime(vary(hz), t);
      if (to) f.frequency.exponentialRampToValueAtTime(to, t + secs);
      shape(g, t, peak, rise, secs);
      s.connect(f).connect(g).connect(bus);
      s.start(t, Math.random());
      s.stop(t + rise + secs + 0.02);
    }
    function hum(t, secs, tones, from, to, reach) {
      const f = ctx.createBiquadFilter();
      const g = ctx.createGain();
      f.type = 'lowpass';
      for (const k of tones) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(from * k, t);
        o.frequency.exponentialRampToValueAtTime(to * k, t + reach);
        o.connect(f);
        o.start(t);
        o.stop(t + secs + 0.02);
      }
      f.connect(g).connect(bus);
      return { tone: f.frequency, level: g.gain };
    }
    const CASE = [[1180, 0.2, 0.04], [2140, 0.16, 0.028], [3380, 0.11, 0.018], [5240, 0.06, 0.01]]; // o acrílico
    const HUB = [[760, 0.2, 0.03], [1890, 0.14, 0.02], [3920, 0.1, 0.012]]; // os dentes do meio
    const hit = (t, k, modes, hz) => {
      puff(t, 0.009, 0.55 * k, { hz, q: 0.7 });
      for (const [f, peak, fall] of modes) ring(t, f, peak * k, fall);
    };

    const kit = {
      // As travas da caixa soltam, quase juntas, a dobradiça range de leve, e a tampa chega ao fim.
      abre(wait) {
        const t = at(wait);
        hit(t, 0.48, CASE, 3600);
        hit(t + 0.019, 0.3, CASE, 4300);
        for (let i = 0; i < 9; i++) puff(t + 0.07 + i * 0.027 + Math.random() * 0.008, 0.016, 0.03 + 0.014 * Math.random(), { hz: 1500 + i * 90, q: 5 });
        hit(t + 0.36, 0.18, CASE, 2400);
        return wait + 0.43;
      },
      // Os dentes do meio soltam o disco, que balança um instante.
      solta(wait) {
        const t = at(wait);
        hit(t, 0.24, HUB, 2700);
        ring(t + 0.012, 232, 0.06, 0.085, 178);
        ring(t + 0.012, 2360, 0.013, 0.11);
        return wait + 0.14;
      },
      // O disco encaixa no eixo: dois cliques curtos e o peso dele.
      assenta(wait) {
        const t = at(wait);
        hit(t, 0.4, HUB, 2500);
        hit(t + 0.031, 0.6, HUB, 3100);
        ring(t + 0.031, 152, 0.24, 0.075, 96);
        ring(t + 0.035, 1420, 0.028, 0.13);
        return wait + 0.18;
      },
      // O fecho da tampa do aparelho. O ressalto da trava vem logo depois do contato.
      tampa(wait) {
        const t = at(wait);
        ring(t, 270, .048, .048, 186);
        hit(t + .008, .19, CASE, 1900);
        hit(t + .024, .30, HUB, 3650);
        return wait + .11;
      },
      // O motor leva o disco à velocidade de leitura e some antes da primeira nota.
      giro(wait, secs = 1) {
        const t = at(wait);
        const { tone, level } = hum(t, secs, [1, 2.01], 52, 248, secs * 0.62);
        tone.setValueAtTime(300, t);
        tone.exponentialRampToValueAtTime(1100, t + secs * 0.7);
        level.setValueAtTime(0, t);
        level.linearRampToValueAtTime(0.045, t + secs * 0.35);
        level.linearRampToValueAtTime(0.026, t + secs * 0.7);
        level.linearRampToValueAtTime(0, t + secs);
        puff(t + 0.05, secs * 0.5, 0.11, { hz: 480, to: 1900, q: 0.8, rise: secs * 0.4 });
        return wait + secs + 0.02;
      },
      // A lente procura o foco, e o carrinho dela anda.
      laser(wait, n = 5) {
        const t = at(wait);
        for (let i = 0; i < n; i++) {
          puff(t + i * 0.034, 0.02, 0.34, { hz: 1250 + 210 * (i % 3), q: 7 });
          ring(t + i * 0.034, 415 + 38 * (i % 2), 0.09, 0.018);
        }
        return wait + n * 0.034 + 0.01;
      },
      // Desce e volta, tudo antes da música.
      tecla(wait) {
        const t = at(wait);
        puff(t, 0.007, 0.18, { hz: 1900, q: 0.8 });
        ring(t, 330, 0.09, 0.022);
        puff(t + 0.045, 0.006, 0.07, { hz: 2900, q: 0.8 });
        return wait + 0.065;
      },
      freia(wait, secs = 0.7) {
        const t = at(wait);
        const { tone, level } = hum(t, secs, [1], 232, 40, secs);
        tone.setValueAtTime(700, t);
        level.setValueAtTime(0, t);
        level.linearRampToValueAtTime(0.06, t + 0.05);
        level.linearRampToValueAtTime(0, t + secs);
        puff(t, secs * 0.8, 0.035, { hz: 1500, to: 420, q: 0.9, rise: 0.05 });
        return wait + secs + 0.02;
      },
    };
    for (const [name, make] of Object.entries(kit)) {
      kit[name] = (...how) => {
        bus = ctx.createGain();
        bus.gain.value = 10 ** ((MIX[name] + ALL) / 20);
        bus.connect(all);
        return make(...how);
      };
    }
    return {
      ...kit,
      // Cala o que soa e o que ainda ia soar, sem estalo. Os próximos saem por outro caminho.
      cut() {
        const old = all;
        const t = ctx.currentTime;
        fresh();
        old.gain.setValueAtTime(1, t);
        old.gain.linearRampToValueAtTime(0, t + 0.008);
        setTimeout(() => old.disconnect(), 40);
      },
    };
  }

  /* ---------- quando ---------- */
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let out = null;
  let sounds = null;
  let end = 0; // quando o último som acaba, no relógio do contexto
  let restT = 0;
  let asleep = true;

  // Com a música tocando ou para começar, nunca. O volume é o dela: mudo é mudo aqui também.
  const loud = () => (audio.muted ? 0 : P.level(V.lib.tracks.get(P.current)));
  const can = () => {
    const { ui, fluxo } = V;
    return !!AC && ui.settings.ruidos === true && fluxo.on && !ui.cdPage && !document.hidden && !still.matches && (!P.isOn() || P.waiting) && loud() > 0;
  };

  function sleep() {
    clearTimeout(restT);
    restT = setTimeout(() => {
      asleep = true;
      ctx.suspend().catch(() => {});
    }, Math.max(0, end - ctx.currentTime) * 1000 + 1000);
  }
  // Abre a saída de som. O navegador só deixa num toque da pessoa, ou depois de um.
  function wake() {
    if (!ctx) {
      try {
        ctx = new AC();
        out = ctx.createGain();
        out.connect(ctx.destination);
        sounds = kit(ctx, out);
        end = 0;
      } catch {
        ctx = null;
        return Promise.resolve(false);
      }
    }
    sleep();
    if (!asleep && ctx.state === 'running') return Promise.resolve(true);
    asleep = false;
    return Promise.race([ctx.resume().then(() => true), u.sleep(OPEN).then(() => false)]).catch(() => false);
  }
  // how: quanto dura (giro, freia) ou quantos passos (laser).
  function play(name, wait = 0, how) {
    if (!can()) return;
    void wake();
    if (!ctx) return;
    out.gain.value = loud();
    end = Math.max(end, ctx.currentTime + 0.012 + sounds[name](wait, how));
    sleep();
  }
  function hush() {
    if (!ctx || ctx.currentTime >= end) return;
    end = 0;
    sounds.cut();
  }
  // A música começou: daqui em diante é só ela.
  audio.addEventListener('play', () => P.isOn() && !P.waiting && hush());
  document.addEventListener('visibilitychange', () => document.hidden && hush());

  // Uma tecla do aparelho (app.js, encarte.js), e go é o que ela faz. Com a música parada, a tecla vem um pouco antes dela. Ao
  // pausar, a música cala primeiro, e depois vêm a tecla e o freio do disco.
  async function key(el, go) {
    if (!el.closest('#fx') || V.ui.settings.ruidos !== true) return go();
    if (can()) {
      P.unlock(); // ainda dentro do toque
      if (await wake()) {
        play('tecla');
        await u.sleep(LEAD);
      }
      return go();
    }
    const on = P.isPlaying();
    go();
    if (!on || P.isOn() || P.over) return; // continua tocando, em outra faixa; ou acabou o CD, que tem os sons dele
    play('tecla', 0.03);
    play('freia', 0.08, 0.6);
  }
  // Abrir a saída leva alguns centésimos de segundo: começa quando o dedo encosta, para o som sair quando ele solta.
  document.getElementById('fx').addEventListener('pointerdown', (e) => {
    if (e.target.closest('.fx-ctl, [data-book="box"], [data-book="load"], [data-book="listen"]') && can()) void wake();
  }, { passive: true });

  // A chave, em Ajustes. Desligar fecha a saída de vez.
  function setOn(on) {
    V.ui.settings.ruidos = !!on;
    V.ui.saveSettings();
    if (on || !ctx) return;
    clearTimeout(restT);
    ctx.close().catch(() => {});
    ctx = null;
    asleep = true;
  }

  V.ruidos = { play, key, hush, setOn, kit };
})();
