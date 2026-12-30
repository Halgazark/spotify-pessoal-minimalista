// A música com o app fora da vista (1.9.12): a janela minimizada no computador e a tela apagada no celular.
//
//   node tests/segundo-plano.mjs                 tudo (um minuto)
//   node tests/segundo-plano.mjs computador      ou celular
//   NAVEGADOR=/caminho/do/msedge node tests/segundo-plano.mjs    em outro navegador da família do Chrome
//
// O Playwright finge que toda página está à vista. Aqui o Chromium é o dele, mas falado direto, e a página fica escondida
// de verdade (document.hidden), como com a janela minimizada. O que se confere:
//   computador  a lista nunca para em silêncio: o que não abre fica para trás, a saída de som que falha volta do mesmo
//               ponto e, quando não há mesmo o que tocar, o motivo está na tela esperando a pessoa;
//   celular     a sessão de mídia do Chromium (no Android, a notificação que deixa o app tocar com a tela apagada) não
//               some em nenhuma troca de música, lida em chrome://media-internals.
// Cada etapa abre um navegador só dela, com músicas de poucos segundos feitas na hora.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { startServer } from './servidor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let exe = process.env.NAVEGADOR;
for (const id of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright']) {
  try {
    if (!exe && id) exe = require(id).chromium.executablePath();
  } catch {}
}
if (!exe || !fs.existsSync(exe)) {
  console.error('Playwright não encontrado. Instale com: npm i -D playwright && npx playwright install chromium');
  process.exit(2);
}
const { server, port } = await startServer({ root: ROOT });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

/* ---------- o navegador, falado direto ---------- */
async function browser(args) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trilha-plano-'));
  // Nada sai do computador: só o servidor daqui tem endereço.
  const p = spawn(exe, ['--headless=new', '--no-sandbox', '--remote-debugging-pipe', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--proxy-server=direct://', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',
    '--window-size=1100,900', ...args, 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
  const gone = new Promise((done) => p.once('exit', done));
  const [out, back] = [p.stdio[3], p.stdio[4]];
  out.on('error', () => {});
  const wait = new Map();
  const errors = [];
  let n = 0;
  let rest = Buffer.alloc(0);
  back.on('data', (d) => {
    rest = Buffer.concat([rest, d]);
    for (let i; (i = rest.indexOf(0)) >= 0; rest = rest.subarray(i + 1)) {
      const m = JSON.parse(rest.subarray(0, i).toString());
      if (m.method === 'Runtime.exceptionThrown') errors.push((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
      const w = m.id && wait.get(m.id);
      if (!w) continue;
      wait.delete(m.id);
      if (m.error) w[1](new Error(`${w[2]}: ${m.error.message}`));
      else w[0](m.result);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((yes, no) => {
      wait.set(++n, [yes, no, method]);
      out.write(JSON.stringify({ id: n, method, params, sessionId }) + '\0');
    });
  async function page(targetId) {
    if (!targetId) ({ targetId } = await send('Target.createTarget', { url: 'about:blank' }));
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const s = (m, a) => send(m, a, sessionId);
    await s('Runtime.enable');
    await s('Page.enable');
    // userGesture: como se a pessoa tivesse clicado (sem isso, o navegador não deixa a primeira música começar).
    const js = async (fn, arg) => {
      const r = await s('Runtime.evaluate', { expression: `(${fn})(${JSON.stringify(arg) ?? ''})`, awaitPromise: true, returnByValue: true, userGesture: true });
      if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text);
      return r.result.value;
    };
    const until = async (fn, arg, what, ms = 15000) => {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        if (await js(fn, arg)) return;
        await sleep(60);
      }
      throw new Error('não aconteceu a tempo: ' + what + (await js(() => (window.now ? '. ' + JSON.stringify(now()) : ''))));
    };
    return {
      s, js, until,
      go: (url) => s('Page.navigate', { url }),
      front: () => send('Target.activateTarget', { targetId }),
      window: async (windowState) => send('Browser.setWindowBounds', { windowId: (await send('Browser.getWindowForTarget', { targetId })).windowId, bounds: { windowState } }),
    };
  }
  const first = (await send('Target.getTargets')).targetInfos.find((t) => t.type === 'page');
  return {
    page, errors,
    // O Chromium pode aceitar comandos antes de anunciar a primeira aba. Nesse caso page() cria uma.
    main: await page(first?.targetId),
    close: async () => {
      send('Browser.close').catch(() => {});
      // Morto na hora, o navegador deixa processos que ainda gravam no perfil enquanto ele é apagado. Ele sai sozinho.
      await Promise.race([gone, sleep(5000)]);
      p.kill('SIGKILL');
      // Cada volta lê a pasta de novo: maxRetries só repete o rmdir, sem ver o arquivo que chegou depois da lista.
      for (let k = 0; k < 10; k++) {
        try {
          fs.rmSync(dir, { recursive: true, force: true });
          return;
        } catch {
          await sleep(200);
        }
      }
    },
  };
}

// A Trilha aberta, com n músicas de secs segundos na playlist "Teste". Na página: ids, plid, heard (as que tocaram, na
// ordem, de 1 em diante), now() e notes() (os avisos na tela).
async function app({ phone = false, n = 6, secs = 3, early = null } = {}) {
  const UA = 'Mozilla/5.0 (Linux; Android 17; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36';
  const b = await browser(phone ? ['--user-agent=' + UA] : []);
  const g = b.main;
  if (early) await g.s('Page.addScriptToEvaluateOnNewDocument', { source: `(${early})()` });
  await g.go(`http://127.0.0.1:${port}/`);
  await g.until(() => !!window.V && document.documentElement.classList.contains('ready'), null, 'a Trilha abrir');
  await g.js(async ({ n, secs }) => {
    const wav = (hz) => {
      const [rate, len] = [22050, Math.round(22050 * secs)];
      const d = new DataView(new ArrayBuffer(44 + len * 2));
      const w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
      w(0, 'RIFF'); d.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
      d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, len * 2, true);
      for (let i = 0; i < len; i++) d.setInt16(44 + i * 2, Math.sin((i / rate) * hz * 6.2832) * 8000, true);
      return d.buffer;
    };
    const dt = new DataTransfer();
    for (let i = 1; i <= n; i++) dt.items.add(new File([wav(200 + i * 40)], `0${i} Tom ${i}.wav`, { type: 'audio/wav' }));
    await V.lib.importEntries(V.lib.fromFileList(dt.files));
    window.ids = [...V.lib.tracks.values()].filter((t) => t.src !== 'demo').sort((a, b) => (a.path < b.path ? -1 : 1)).map((t) => t.id);
    const pl = await V.lib.createPlaylist('Teste', ids);
    window.plid = pl.id || pl;
    window.heard = [];
    const a = V.player.audio;
    a.addEventListener('timeupdate', () => {
      const k = ids.indexOf(V.player.current) + 1;
      if (a.currentTime > 0.3 && V.player.isPlaying() && heard.at(-1) !== k) heard.push(k);
    });
    window.notes = () => [...document.querySelectorAll('.toast')].map((x) => x.textContent);
    window.press = (label) => [...document.querySelectorAll('.toast button')].find((x) => x.textContent === label).click();
    window.now = () => ({ n: ids.indexOf(V.player.current) + 1, at: +V.player.time().toFixed(2), playing: V.player.isPlaying(), heard, notes: notes(), hidden: document.hidden });
    window.play = (k) => void V.player.playContext(ids, k - 1, { type: 'playlist', id: plid, name: 'Teste' });
    // Uma falha do <audio> como o navegador a conta.
    window.fault = (code, message = '') => {
      Object.defineProperty(a, 'error', { configurable: true, get: () => ({ code, message }) });
      a.dispatchEvent(new Event('error'));
      delete a.error;
    };
  }, { n, secs });
  // Toca a música k e minimiza a janela.
  g.start = async (k = 1, hide = true) => {
    await g.js((k) => play(k), k);
    await g.until((k) => heard.includes(k), k, 'a música começar');
    if (!hide) return;
    await g.window('minimized');
    await hidden(g);
  };
  return Object.assign(g, { b });
}

/* ---------- as etapas ---------- */
const PC = [];
const PHONE = [];
const pc = (name, opts, fn) => PC.push(['computador', name, opts, fn]);
const phone = (name, opts, fn) => PHONE.push(['celular', name, opts, fn]);
const RENDERER = 'PipelineStatus::AUDIO_RENDERER_ERROR: audio render error';
const lost = (g, list) => g.js(async (list) => void (await Promise.all(list.map((k) => V.store.del('media', ids[k - 1])))), list);

pc('quatro arquivos seguidos que sumiram: a lista passa por eles e segue, e o aviso espera a pessoa voltar', { n: 8 }, async (g) => {
  await lost(g, [2, 3, 4, 5]);
  await g.start();
  await g.until(() => heard.includes(8), null, 'a lista chegar à última');
  const s = await g.js(() => now());
  ok(s.heard.join() === '1,6,7,8' && s.notes.join() === '4 músicas foram puladas: não encontrei os arquivos.', JSON.stringify(s));
  await sleep(2500); // desde que o aviso surgiu, mais do que ele dura
  await g.window('normal');
  await sleep(1500);
  ok((await g.js(() => notes())).length > 0, 'o aviso não esperou a pessoa voltar');
  await g.until(() => !notes().some((x) => /puladas/.test(x)), null, 'o aviso sair, com a janela à vista', 9000);
});

pc('uma música sem permissão no meio da lista fica para trás, e o aviso tem “Permitir”', { n: 4 }, async (g) => {
  await g.js(() => {
    const get = V.lib.getFile;
    V.lib.getFile = async (t, ask) => {
      if (t.id === ids[1]) throw Object.assign(new Error('sem permissão'), { code: 'permission' });
      return get(t, ask);
    };
  });
  await g.start();
  await g.until(() => heard.includes(4), null, 'a lista chegar à última');
  const s = await g.js(() => now());
  ok(s.heard.join() === '1,3,4' && /falta permitir o acesso\.Permitir$/.test(s.notes.join()), JSON.stringify(s));
});

pc('“próxima” no teclado, com a janela minimizada, não espera por um pedido de permissão que ninguém vê', { n: 3, secs: 6 }, async (g) => {
  await g.js(() => {
    const get = V.lib.getFile;
    const no = () => Promise.reject(Object.assign(new Error('sem permissão'), { code: 'permission' }));
    V.lib.getFile = (t, ask) => (t.id !== ids[1] ? get(t, ask) : ask ? new Promise(() => {}) : no());
  });
  await g.start();
  await g.js(() => void V.player.next());
  await g.until(() => heard.includes(3), null, 'a terceira tocar', 5000);
});

pc('daqui em diante nada abre: para na primeira, com o motivo na tela, e “Permitir” continua dali', { n: 5, secs: 2 }, async (g) => {
  await g.js(() => {
    const get = V.lib.getFile;
    window.shut = true;
    V.lib.getFile = async (t, ask) => {
      if (shut && ids.indexOf(t.id) > 1) throw Object.assign(new Error('sem permissão'), { code: 'permission' });
      return get(t, ask);
    };
    V.lib.rootPermission = async () => ((window.shut = false), 'granted');
  });
  await g.start();
  await g.until(() => notes().length, null, 'o aviso');
  await sleep(700);
  let s = await g.js(() => now());
  ok(s.n === 3 && !s.playing && s.heard.join() === '1,2' && /^Permita o acesso à pasta para tocar\.Permitir$/.test(s.notes.join()), JSON.stringify(s));
  await g.window('normal');
  await g.js(() => press('Permitir'));
  await g.until(() => heard.includes(5), null, 'a lista seguir dali');
  s = await g.js(() => now());
  ok(s.heard.join() === '1,2,3,4,5' && !s.notes.length, JSON.stringify(s));
});

pc('todos os arquivos que faltam sumiram: a que falhou fica na tela, e tocar tenta de novo', { n: 5 }, async (g) => {
  await lost(g, [2, 3, 4, 5]);
  await g.start();
  await g.until(() => notes().length, null, 'o aviso');
  const s = await g.js(() => now());
  ok(s.n === 2 && !s.playing && /^Parei em “.*Tom 2”: daqui em diante não encontrei os arquivos\.Tentar de novo$/.test(s.notes.join()), JSON.stringify(s));
  await g.js(() => press('Tentar de novo'));
  await g.until(() => /^Parei em/.test(notes().join()), null, 'a nova tentativa');
});

pc('o aleatório que já tocou tudo diz isso na tela, e “Tocar de novo” começa outra volta', { n: 3, secs: 2 }, async (g) => {
  await g.js(() => V.player.setShuffle(true));
  await g.start();
  await g.until(() => notes().length, null, 'o aviso do fim');
  const s = await g.js(() => now());
  ok(s.heard.length === 3 && new Set(s.heard).size === 3 && !s.playing && s.notes.join() === 'Todas as músicas de “Teste” já tocaram.Tocar de novo', JSON.stringify(s));
  await g.js(() => ((heard.length = 0), press('Tocar de novo')));
  await g.until(() => new Set(heard).size === 3, null, 'a outra volta inteira');
});

pc('um arquivo que nunca responde não segura a lista', { n: 4 }, async (g) => {
  await g.js(() => {
    const [get, wait] = [V.lib.getFile, V.u.sleep];
    V.u.sleep = (ms) => wait(ms > 5000 ? ms / 10 : ms); // a espera de 25 segundos em 2,5
    V.lib.getFile = (t, ask) => (t.id === ids[1] ? new Promise(() => {}) : get(t, ask));
  });
  await g.start();
  await g.until(() => heard.includes(4), null, 'a lista chegar à última');
  const s = await g.js(() => now());
  ok(s.heard.join() === '1,3,4' && /demorou demais para abrir/.test(s.notes.join()), JSON.stringify(s));
});

pc('entre uma música e outra, a Trilha responde às outras cópias que está tocando', { n: 3 }, async (g) => {
  await g.js(() => {
    const get = V.lib.getFile;
    V.lib.getFile = async (t, ask) => (await new Promise((r) => setTimeout(r, 4000)), get(t, ask)); // a próxima ainda abre
    window.said = [];
    const bc = new BroadcastChannel('trilha:copias');
    bc.onmessage = (e) => e.data.t === 'eu' && said.push(e.data.busy);
    V.player.audio.addEventListener('ended', () => [0, 100, 300].forEach((ms) => setTimeout(() => bc.postMessage({ t: 'quem', id: 'x' + ms }), ms)));
  });
  await g.start();
  await g.until(() => said.length > 2, null, 'as respostas');
  const said = await g.js(() => said);
  ok(said.join() === 'tocando,tocando,tocando', 'respondeu: ' + JSON.stringify(said));
});

pc('a saída de som falha por um instante: a mesma música volta, do mesmo ponto', { n: 2, secs: 8 }, async (g) => {
  await g.start();
  await g.until(() => V.player.time() > 2, null, 'os dois segundos');
  const at = await g.js((m) => (fault(3, m), V.player.time()), RENDERER);
  await g.until((at) => V.player.isPlaying() && V.player.time() > at + 1, at, 'a música voltar', 5000);
  const s = await g.js(() => now());
  ok(s.n === 1 && at > 2 && s.at < at + 2.5 && !s.notes.length, JSON.stringify([at, s]));
});

pc('a saída de som não volta: a música para ali, a tela diz por quê e “Continuar” segue do ponto', { n: 2, secs: 8 }, async (g) => {
  await g.start();
  await g.until(() => V.player.time() > 2, null, 'os dois segundos');
  await g.js((m) => {
    const wait = window.setTimeout;
    window.setTimeout = (f, ms, ...a) => wait(f, ms >= 1000 ? ms / 10 : ms, ...a); // as esperas em um décimo do tempo
    window.broken = true;
    V.player.audio.addEventListener('playing', () => broken && fault(3, m));
    fault(3, m);
  }, RENDERER);
  await g.until(() => notes().length, null, 'o aviso');
  let s = await g.js(() => now());
  ok(s.n === 1 && !s.playing && s.at > 2 && s.at < 3 && s.notes.join() === 'A música parou: a saída de som não respondeu.Continuar', JSON.stringify(s));
  await g.js(() => ((window.broken = false), press('Continuar')));
  await g.until((at) => V.player.isPlaying() && V.player.time() > at + 0.5, s.at, 'a música continuar');
  s = await g.js(() => now());
  ok(s.n === 1 && !s.notes.length, JSON.stringify(s));
});

pc('pausada, uma falha na saída de som não faz nada tocar', { n: 3, secs: 8 }, async (g) => {
  await g.start();
  await g.until(() => V.player.time() > 1, null, 'um segundo');
  await g.js(() => V.player.pause());
  await sleep(200);
  const at = await g.js((m) => (fault(3, m), V.player.time()), RENDERER);
  await sleep(1500);
  const s = await g.js(() => now());
  ok(s.n === 1 && !s.playing && Math.abs(s.at - at) < 0.1 && at > 1, JSON.stringify([at, s]));
  await g.js(() => V.player.play());
  await g.until((at) => V.player.isPlaying() && V.player.time() > at + 0.3, at, 'a música seguir do ponto');
});

pc('um arquivo com defeito no meio ganha uma nova tentativa, e depois a lista segue', { n: 3, secs: 6 }, async (g) => {
  await g.start();
  await g.until(() => V.player.time() > 1, null, 'um segundo');
  await g.js(() => {
    window.opens = window.blinks = 0;
    V.player.audio.addEventListener('playing', () => V.player.current === ids[0] && ++opens && fault(3, 'PIPELINE_ERROR_DECODE'));
    V.on('state', () => V.player.isOn() || blinks++);
    fault(3, 'PIPELINE_ERROR_DECODE');
  });
  await g.until(() => heard.includes(2), null, 'a segunda tocar', 6000);
  const s = await g.js(() => ({ ...now(), opens, blinks }));
  ok(s.opens === 1 && /^“.*Tom 1” foi pulada: o arquivo não abriu\.$/.test(s.notes.join()), JSON.stringify(s));
  ok(!s.blinks, 'o botão virou ▶ no meio da procura');
});

pc('sem nenhuma música, apertar play não deixa a Trilha dizendo às outras cópias que toca', { n: 0 }, async (g) => {
  await g.js(async () => {
    await V.lib.clearAll();
    V.player.play();
  });
  await sleep(500);
  const s = await g.js(() => ({ busy: V.player.isBusy(), current: V.player.current }));
  ok(!s.busy && !s.current, JSON.stringify(s));
});

const curve = (g) => g.js(async () => {
  await V.eq.commit(['curva teste = 3 2 0 0 0 0 0 0 1 2', ...ids.map((id) => `* | ${V.lib.tracks.get(id).title} | teste`)], 'colar');
});
pc('com o equalizador, a saída de som que falha não deixa a música congelada', { n: 2, secs: 8 }, async (g) => {
  await curve(g);
  await g.start();
  await g.until(() => V.som.routed() && V.player.time() > 1, null, 'o som passar pelo equalizador');
  const at = await g.js(async () => {
    // Como no Chrome: depois da falha, o resume() só responde se vier um suspend() antes.
    const c = V.som.context();
    const [resume, suspend] = [c.resume.bind(c), c.suspend.bind(c)];
    let armed = false;
    c.resume = () => (armed ? resume() : new Promise(() => {}));
    c.suspend = () => ((armed = true), suspend());
    await suspend();
    c.dispatchEvent(new Event('error'));
    return V.player.audio.currentTime;
  });
  await g.until((at) => V.som.context().state === 'running' && V.player.audio.currentTime > at + 0.5, at, 'o som voltar', 4000);
  ok((await g.js(() => now())).n === 1, 'devia ser a mesma música');
});

// Um travamento sem erro nenhum: era para haver som, e o tempo não anda.
const fast = () => {
  const every = window.setInterval;
  window.setInterval = (f, ms, ...a) => every(f, ms === 5000 ? 500 : ms, ...a); // a vigia, dez vezes mais depressa
};
pc('a música que trava sem erro nenhum não fica muda para sempre: a tela diz o que houve', { n: 2, secs: 8, early: fast }, async (g) => {
  await curve(g);
  await g.start();
  await g.until(() => V.som.routed() && V.player.time() > 1, null, 'o som passar pelo equalizador');
  await g.js(async () => {
    const wait = window.setTimeout;
    window.setTimeout = (f, ms, ...a) => wait(f, ms >= 1000 ? ms / 10 : ms, ...a);
    const c = V.som.context();
    const suspend = c.suspend.bind(c);
    c.resume = c.suspend = () => new Promise(() => {});
    await suspend();
  });
  await g.until(() => /a saída de som não respondeu/.test(notes().join()), null, 'o aviso', 25000);
  const s = await g.js(() => now());
  ok(s.n === 1 && !s.playing && s.at > 0.9, JSON.stringify(s));
});

// Escondida de verdade. Numa máquina lenta, o Chromium avisa a página um instante depois de trocar de aba.
function hidden(g) {
  return g.until(() => document.hidden, null, 'a página ficar escondida', 5000);
}

// Celular: o que o Chromium conta da sessão de mídia, com a Trilha atrás de outra aba.
async function session(g) {
  const q = await g.b.page();
  await q.go('chrome://media-internals/');
  await q.until(() => typeof media !== 'undefined' && !!media.onReceiveAudioFocusState, null, 'a página de detalhes do Chromium');
  await q.js(() => {
    window.log = [];
    const was = media.onReceiveAudioFocusState;
    media.onReceiveAudioFocusState = (d) => {
      const s = (d.sessions || []).map((x) => (/Playing/.test(x.state) ? 'tocando' : 'pausada')).join('+') || 'nenhuma';
      if (log.at(-1) !== s) log.push(s);
      was(d);
    };
  });
  await g.front();
  return {
    // O que a sessão foi desde que a música k começou, com a página escondida.
    async from(k) {
      await sleep(200);
      await g.js((k) => play(k), k);
      await g.until((k) => heard.includes(k), k, 'a música começar');
      await q.front();
      await hidden(g);
    },
    hide: () => q.front(),
    states: () => q.js(() => log.join(' → ')),
    clear: () => q.js(() => void log.splice(0, log.length - 1)), // fica só como ela está agora
  };
}
const stays = async (g, s, done, what) => {
  await s.clear();
  await g.until(done, null, what, 12000);
  await sleep(300);
  const seen = await s.states();
  ok(seen === 'tocando', `a sessão de mídia caiu na troca: ${seen}. ${JSON.stringify(await g.js(() => now()))}`);
};

phone('a troca sozinha, com a tela apagada, não derruba a sessão de mídia', { phone: true, n: 3, secs: 6 }, async (g) => {
  const s = await session(g);
  await s.from(1);
  await stays(g, s, () => heard.includes(2) && V.player.time() > 1.5, 'a segunda tocar');
});
phone('nem repetir uma, nem a volta de “repetir tudo”', { phone: true, n: 2, secs: 6 }, async (g) => {
  const s = await session(g);
  await g.js(() => V.player.cycleRepeat());
  await s.from(2);
  await stays(g, s, () => heard.includes(1) && V.player.time() > 1.5, 'a lista voltar ao começo');
  await g.js(() => {
    V.player.cycleRepeat();
    window.laps = 0;
    V.player.audio.addEventListener('ended', () => laps++);
  });
  await stays(g, s, () => laps > 0 && V.player.time() > 1.5, 'a mesma música recomeçar');
  ok((await g.js(() => now())).n === 1, 'devia repetir a mesma');
});
phone('nem “próxima” na notificação, com um arquivo que demora a abrir', { phone: true, n: 3, secs: 6 }, async (g) => {
  const s = await session(g);
  await g.js(() => {
    const get = V.lib.getFile;
    V.lib.getFile = async (t, ask) => (t.id === ids[1] && (await new Promise((r) => setTimeout(r, 700))), get(t, ask));
  });
  await s.from(1);
  await s.clear();
  await g.js(() => void V.player.next());
  await stays(g, s, () => heard.includes(2) && V.player.time() > 1.2, 'a segunda tocar');
});
// Todo <audio> que já tocou: o do player e o do silêncio.
const spy = () => {
  const play = HTMLMediaElement.prototype.play;
  const all = new Set();
  HTMLMediaElement.prototype.play = function () {
    all.add(this);
    return play.call(this);
  };
  window.sounding = () => [...all].filter((x) => !x.paused).length;
};
phone('nem o aparelho do Modo CD, que lê o disco antes de tocar, com a tela apagada no meio da leitura', { phone: true, n: 4, secs: 8, early: spy }, async (g) => {
  const s = await session(g);
  await g.js(async () => {
    const pl = await V.lib.createPlaylist('Outro', ids.slice(2));
    window.outro = 'playlist:' + (pl.id || pl);
    V.ui.settings.visual = 'encarte';
    V.fluxo.show(true);
    play(1);
  });
  await g.until(() => heard.includes(1), null, 'a música começar');
  await g.js(() => V.fluxo.encarte.pick(outro, false));
  await sleep(400);
  await s.clear();
  await g.js(() => document.querySelector('.cd-actions [data-book=load]').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
  await sleep(900);
  ok(await g.js(() => V.player.waiting && V.player.audio.paused && sounding() === 1), 'na leitura, só o silêncio devia tocar: ' + JSON.stringify(await g.js(() => now())));
  await s.hide();
  await stays(g, s, () => heard.includes(3) && V.player.time() > 1.5, 'o outro CD tocar');
  ok((await g.js(() => sounding())) === 1, 'com a música tocando, o silêncio continuou');
});
phone('pausar e o fim da lista param também o silêncio da passagem', { phone: true, n: 2, secs: 6, early: spy }, async (g) => {
  const s = await session(g);
  await s.from(2);
  ok((await g.js(() => sounding())) === 1, 'no meio da música só ela devia tocar');
  await g.until(() => V.player.time() > 3.6 && sounding() === 2, null, 'o silêncio entrar nos últimos três segundos', 5000);
  await g.js(() => V.player.pause());
  ok((await g.js(() => sounding())) === 0, 'pausada, alguma coisa seguia tocando: a notificação diria que toca');
  await g.js(() => V.player.play());
  await g.until(() => !V.player.isOn() && notes().length, null, 'a lista acabar');
  await g.until(() => sounding() === 0, null, 'o silêncio parar com o fim da lista', 1500);
});

/* ---------- rodar ---------- */
const asked = process.argv.slice(2);
const list = [...PC, ...PHONE].filter(([who, name]) => !asked.length || asked.some((a) => who === a || name.includes(a)));
if (!list.length) {
  console.error('Não conheço esse grupo. Use computador, celular ou um pedaço do nome de uma etapa.');
  process.exit(2);
}
let passed = 0;
const failed = [];
const jobs = list.slice();
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let job; (job = jobs.shift()); ) {
      const [who, name, opts, fn] = job;
      const t0 = Date.now();
      let g = null;
      try {
        g = await app(opts);
        await fn(g);
        ok(!g.b.errors.length, 'erro na página: ' + g.b.errors[0]);
        passed++;
        console.log(`  ✓ ${who}: ${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
      } catch (e) {
        failed.push(name);
        console.log(`  ✗ ${who}: ${name}\n      ${e.message}`);
      }
      if (g) await g.b.close();
    }
  })
);
server.close();
console.log(`\n${failed.length ? '✗' : '✓'} ${passed}/${list.length} etapas`);
process.exit(failed.length ? 1 : 0);
