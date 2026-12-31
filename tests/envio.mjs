// O envio de músicas do computador para o celular (1.7.1, 1.7.2 e 1.8.1): a qualidade do som, um arquivo que não abre, o
// celular cheio e quem limpa a biblioteca ou desconecta no meio. Dois navegadores de verdade, com o relay local de tests/servidor.mjs.
//
//   python3 tests/make_fixtures.py /tmp/trilha-fixtures    (uma vez; precisa do ffmpeg)
//   FIXTURES=/tmp/trilha-fixtures node tests/envio.mjs
//   FIXTURES=/tmp/trilha-fixtures node tests/envio.mjs segundo-plano   (segundo plano no Chrome e no APK, sem UDP)
//   CAPTURAS=pasta …   guarda fotos das telas
//
// A sincronização inteira (curtidas, playlists, escutas, "Parar", relays que caem) fica em aparelhos.mjs.

import { canalSimulado } from './canal-simulado.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { start, ok, PC, PHONE } from './navegador.mjs';

const FIX = path.join(process.env.FIXTURES || '/tmp/trilha-fixtures', 'biblioteca');
if (!fs.existsSync(FIX)) {
  console.error(`Faltam os arquivos de teste. Gere com: python3 tests/make_fixtures.py ${path.dirname(FIX)}`);
  process.exit(2);
}
const disk = fs.readdirSync(FIX, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && /\.(mp3|flac|m4a|og[ga]|opus|wav)$/i.test(f.name));
const N = disk.length;
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)} (devia ser ${JSON.stringify(b)})`);

const t = await start({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'] });
const CFG = { relays: [`ws://127.0.0.1:${t.port}/relay`], ice: [] };

// Um computador com a pasta de teste e um celular vazio, ainda sem conexão entre eles.
async function pair(label, { onPc, onPhone, before, canal } = {}) {
  if (!canal && process.env.CANAL_SIMULADO === '1') canal = canalSimulado();
  const set = (init, before) => async (ctx) => {
    if (canal) await canal(ctx);
    if (before) await before(ctx);
    await ctx.addInitScript((c) => (window.__trilhaSync = c), CFG);
    if (init) await ctx.addInitScript(init);
  };
  const [pc, cel] = await Promise.all([t.open(`${label}, computador`, PC, set(onPc)), t.open(`${label}, celular`, { ...t.devices[PHONE] }, set(onPhone, before))]);
  await pc.p.setInputFiles('#in-folder', FIX);
  await pc.until((n) => !V.lib.importing && [...V.lib.tracks.values()].filter((x) => x.src === 'blob').length === n, N, `importar ${N} músicas`, 60000);
  const join = async () => {
    await cel.js(() => (V.sync.ui.ask = async () => 'tudo')); // "Quais músicas trazer?": tudo
    const code = await pc.js(async () => (window.__invite = await V.sync.invite()).url.split('#parear=')[1]);
    await cel.js((c) => V.sync.join(c).then(() => 1), code);
  };
  return { pc, cel, join, close: () => Promise.all([pc.close(), cel.close()]) };
}
const got = (g) => g.js(() => [...V.lib.tracks.values()].filter((x) => x.from).length);
const arrive = (g, n, ms = 40000) => g.until((n) => [...V.lib.tracks.values()].filter((x) => x.from).length === n && !V.sync.list()[0].session, n, `chegarem ${n} músicas`, ms).catch(async (e) => ok(false, `${e.message}; chegaram ${await got(g)}`));
const toasts = (g) => g.js(() => [...document.querySelectorAll('#toasts .toast')].map((x) => x.textContent));
const status = async (g) => {
  await g.js(() => V.ui.go('ajustes'));
  await g.js(() => V.ui.openSetting('sync'));
  await g.p.waitForSelector('.dev-t');
  await g.p.waitForTimeout(300);
  return g.js(() => document.querySelector('.dev-t').textContent.replace(/\s+/g, ' '));
};

/* =================== a música que chega é a mesma, byte por byte =================== */
async function qualidade() {
  const { pc, cel, join, close } = await pair('qualidade');
  await cel.step(`as ${N} músicas chegam iguais aos arquivos do disco, byte por byte: nada é convertido nem comprimido`, async () => {
    await join();
    await arrive(cel, N);
    const sums = (g) =>
      g.js(async () => {
        const out = [];
        for (const x of V.lib.tracks.values()) {
          if (x.src !== 'blob') continue;
          const d = await crypto.subtle.digest('SHA-256', await (await V.lib.getFile(x, false)).arrayBuffer());
          out.push([...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''));
        }
        return out.sort();
      });
    const want = disk.map((f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(f.parentPath || f.path, f.name))).digest('hex')).sort();
    eq(await sums(pc), want, 'computador × disco');
    eq(await sums(cel), want, 'celular × disco');
  });
  await cel.step('o arquivo vai direto para o <audio>, no volume máximo e sem efeito no caminho', async () => {
    await cel.js(() => {
      // Qualquer conta feita no som passaria pelo Web Audio: ninguém pode ligar o player a ele.
      window.__audio = 0;
      const make = AudioContext.prototype.createMediaElementSource;
      AudioContext.prototype.createMediaElementSource = function (...a) {
        window.__audio++;
        return make.apply(this, a);
      };
      // A ordem de chegada varia. O primeiro arquivo pode ser ALAC, que o Chromium não toca.
      const x = [...V.lib.tracks.values()].find((y) => y.from && y.codec === 'MP3');
      void V.player.playContext([x.id], 0, null);
    });
    await cel.playing(null);
    const r = await cel.js(async () => {
      const a = V.player.audio;
      const x = V.lib.tracks.get(V.player.current);
      const sha = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].join();
      return { volume: a.volume, mudo: a.muted, velocidade: a.playbackRate, efeito: window.__audio, mesmo: (await sha(await (await fetch(a.currentSrc)).blob())) === (await sha(await V.lib.getFile(x, false))) };
    });
    eq(r, { volume: 1, mudo: false, velocidade: 1, efeito: 0, mesmo: true }, 'o que toca');
  });
  // Quem troca de app no celular limpa o antigo para liberar o espaço: o computador não pode perder nada com isso.
  await cel.step('“Limpar biblioteca” no celular desconecta os dois e não tira nada do computador', async () => {
    const tem = (g) => g.js(async () => ({ músicas: [...V.lib.tracks.values()].filter((x) => x.src === 'blob').length, curtidas: [...V.lib.tracks.values()].filter((x) => x.liked).length, playlists: [...V.lib.playlists.values()].map((p) => `${p.name} ${p.ids.length}`), tocadas: [...V.lib.tracks.values()].reduce((n, x) => n + (x.plays || 0), 0), diário: (await V.store.all('kv')).filter((x) => x.k.startsWith('play:')).length }));
    await pc.js(() => {
      const ids = [...V.lib.tracks.values()].filter((x) => x.src === 'blob').map((x) => x.id);
      for (const id of ids.slice(0, 3)) V.lib.toggleLike(id, true);
      const p = V.lib.createPlaylist('Do computador', ids.slice(0, 5));
      V.lib.countPlay(ids[0]);
      return p && p.id;
    });
    await cel.until(() => [...V.lib.playlists.values()].some((p) => p.name === 'Do computador' && p.ids.length === 5) && [...V.lib.tracks.values()].filter((x) => x.liked).length === 3, null, 'o celular receber as curtidas e a playlist', 20000);
    const antes = await tem(pc);
    await cel.js(() => void V.ui.go('ajustes'));
    await cel.p.click('.set-list [data-id=backup]');
    await cel.p.locator('[data-act="clear-all"]').click();
    await cel.p.locator('#layer .dlg button', { hasText: 'Limpar tudo' }).click();
    await cel.toast('Biblioteca limpa');
    await pc.until(() => V.sync.list().length === 0, null, 'o computador saber que o celular saiu', 20000);
    await pc.p.waitForTimeout(3000);
    eq(await tem(pc), antes, 'no computador');
    ok(antes.músicas === N && antes.curtidas === 3 && antes.playlists.includes('Do computador 5'), JSON.stringify(antes));
    const resto = await cel.js(async () => ({ músicas: V.lib.tracks.size, áudios: (await V.store.all('media')).length, playlists: V.lib.playlists.size, pares: V.sync.list().length }));
    eq(resto, { músicas: 0, áudios: 0, playlists: 0, pares: 0 }, 'no celular');
  });
  await close();
}

/* =================== um arquivo que o computador não consegue ler =================== */
async function ilegivel() {
  const { pc, cel, join, close } = await pair('arquivo com defeito', {
    onPc: () => {
      // window.__bad: a música cujo arquivo dá erro da metade em diante (disco com defeito, nuvem que caiu).
      addEventListener('DOMContentLoaded', () =>
        setTimeout(() => {
          const get = V.lib.getFile;
          V.lib.getFile = async (x, ...r) => {
            const f = await get(x, ...r);
            if (window.__bad !== x.id) return f;
            return { size: f.size, type: f.type, name: f.name, slice: (a, b) => ({ arrayBuffer: () => (a >= f.size / 2 ? Promise.reject(new DOMException('The requested file could not be read', 'NotReadableError')) : f.slice(a, b).arrayBuffer()) }) };
          };
        })
      );
    },
  });
  await cel.step(`um arquivo não abre no computador: as outras ${N - 1} músicas chegam do mesmo jeito`, async () => {
    await pc.js(() => (window.__bad = [...V.lib.tracks.values()].filter((x) => x.src === 'blob').sort((a, b) => b.size - a.size)[0].id));
    await join();
    await arrive(cel, N - 1);
  });
  await cel.step('a tela diz que uma música não veio, por quê, e a Trilha não repete a conversa à toa', async () => {
    const text = await status(cel);
    ok(/1 música não veio: no .+, o arquivo dela não abre\./.test(text), text);
    await cel.shot('arquivo que não abre');
    const n = await cel.js(() => {
      window.__sessions = 0;
      const make = window.RTCPeerConnection;
      window.RTCPeerConnection = class extends make {
        constructor(...a) {
          super(...a);
          window.__sessions++;
        }
      };
      return 0;
    });
    await pc.js(() => document.dispatchEvent(new Event('visibilitychange'))); // "estou aqui", como ao voltar para a janela
    await cel.p.waitForTimeout(4000);
    eq(await cel.js(() => window.__sessions), n, 'conversas novas');
  });
  await cel.step('o arquivo volta: “Sincronizar agora” traz a música que faltava', async () => {
    await pc.js(() => (window.__bad = null));
    await cel.js(() => V.sync.syncNow(V.sync.list()[0].id));
    await arrive(cel, N);
    ok(!/não veio/.test(await status(cel)), 'a tela ainda diz que falta uma');
  });
  await close();
}

/* =================== o celular enche no meio =================== */
// Três jeitos de encher. 'cota': o limite do site, imposto pelo navegador de verdade; cabe só uma parte das músicas.
// Ele entra antes de a Trilha abrir (depois disso o Chromium só confere o espaço de vez em quando) e vale enquanto a
// aba vazia existir. 'disco': o celular encheu antes da cota, com fotos e outros apps. Aí o erro é outro, imitado como
// foi medido num disco de 260 MB quase cheio: o pedido dá certo, e a transação é cancelada no fim (docs/HISTORICO.md, 1.7.2).
// 'letra': o disco enche entre o áudio e a letra da mesma música.
async function cheio(jeito) {
  const total = disk.reduce((a, f) => a + fs.statSync(path.join(f.parentPath || f.path, f.name)).size, 0);
  let quota;
  const { cel, join, close } = await pair(`celular cheio (${jeito})`, {
    before: async (ctx) => {
      if (jeito !== 'cota') return ctx.addInitScript((c) => (window.__cabem = c), jeito === 'disco' ? { media: 6 } : { lyrics: 0 });
      const cdp = await ctx.newCDPSession(await ctx.newPage());
      quota = (size) => cdp.send('Storage.overrideQuotaForOrigin', { origin: `http://127.0.0.1:${t.port}`, ...(size ? { quotaSize: size } : {}) });
      await quota(Math.round(total * 0.6));
    },
    onPhone: () => {
      // Como o Chrome e o Edge desde a versão 133: sempre "o que já usa + 10 GB".
      const real = StorageManager.prototype.estimate;
      StorageManager.prototype.estimate = async function () {
        const e = await real.call(this);
        return { ...e, usage: e.usage, quota: e.usage + 10 * 2 ** 30 };
      };
      // Quantas vezes se tentou guardar uma música.
      window.__puts = 0;
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...a) {
        const r = put.apply(this, a);
        const room = window.__cabem || {}; // quantas gravações ainda cabem em cada lugar
        if (this.name === 'media') window.__puts++;
        if (!(this.name in room) || room[this.name]-- > 0) return r;
        r.addEventListener('success', () => {
          Object.defineProperty(this.transaction, 'error', { value: new DOMException('Failed to write blobs (IO Error)', 'DataError') });
          this.transaction.abort();
        });
        return r;
      };
    },
  });
  let kept = 0;
  await cel.step('o celular enche no meio do envio: as músicas que couberam ficam, e um aviso diz o que fazer', async () => {
    await join();
    await cel.until(() => /não (coube|couberam)/.test(document.querySelector('#toasts').textContent), null, 'o aviso de falta de espaço', 40000);
    await cel.until(() => !V.sync.list()[0].session, null, 'a conversa terminar', 15000);
    kept = await got(cel);
    ok((kept > 0 || jeito === 'letra') && kept < N, `ficaram ${kept} de ${N}`);
    const text = (await toasts(cel)).join(' | ');
    ok(new RegExp(`${N - kept} música(s)? não (coube|couberam)`).test(text) && /Libere espaço e toque em “Sincronizar agora”/.test(text), text);
    ok(/Libere espaço e toque em “Sincronizar agora”/.test(await status(cel)), 'Ajustes não diz o que fazer');
    await cel.shot(`celular cheio (${jeito})`);
  });
  await cel.step('depois disso, nenhuma música é baixada de novo só para se perder', async () => {
    const n = await cel.js(() => window.__puts);
    await cel.p.waitForTimeout(12000); // antes da 1.7.1, uma nova tentativa a cada 8 s, sem parar
    eq([await cel.js(() => window.__puts), await got(cel)], [n, kept], 'tentativas e músicas');
    const loose = await cel.js(async () => (await V.store.all('media')).filter((m) => !V.lib.tracks.has(m.id)).length);
    eq(loose, 0, 'áudios sem música, ocupando espaço');
  });
  await cel.step('liberado o espaço, “Sincronizar agora” traz o resto', async () => {
    if (quota) await quota(0);
    else await cel.js(() => (window.__cabem = {}));
    await cel.p.locator('#sync-set button', { hasText: 'Sincronizar agora' }).click();
    await arrive(cel, N);
  });
  await close();
}

/* =================== sair no meio do envio =================== */
async function noMeio() {
  // Guarda tudo o que os avisos disseram, até os que já sumiram da tela.
  const spy = () => {
    window.__avisos = [];
    const see = (l) => l.forEach((m) => m.addedNodes.forEach((n) => window.__avisos.push(n.textContent)));
    addEventListener('DOMContentLoaded', () => new MutationObserver(see).observe(document.querySelector('#toasts'), { childList: true }));
  };
  const { pc, cel, join, close } = await pair('sair no meio', { onPc: spy, onPhone: spy });
  const said = (g) => g.js(() => window.__avisos.splice(0).filter((x) => !/^Conectado com|adicionadas$|do Computador Linux$/.test(x)));
  const begin = async () => {
    await cel.js(() => {
      // O celular grava devagar: dá tempo de sair com músicas ainda chegando.
      const put = V.store.put;
      V.store.put = async (s, v) => (s === 'media' && (await new Promise((r) => setTimeout(r, 120))), put(s, v));
      V.ui.go('ajustes');
    });
    await join();
    await cel.until(() => [...V.lib.tracks.values()].filter((x) => x.from).length >= 4, null, 'as músicas começarem a chegar', 40000);
  };
  const press = async (act, name) => {
    await cel.js(id => V.ui.openSetting(id), act === 'clear-all' ? 'erase' : 'sync');
    await cel.p.locator(`[data-act="${act}"]`).click();
    await cel.p.locator('#layer .dlg button', { hasText: name }).click();
  };
  await cel.step('“Limpar tudo” enquanto as músicas chegam: nenhuma volta para a biblioteca, nem ao reabrir', async () => {
    await begin();
    await press('clear-all', 'Limpar tudo');
    await cel.toast('Biblioteca limpa');
    await pc.until(() => V.sync.list().length === 0, null, 'o computador saber que o celular saiu', 20000);
    await cel.p.waitForTimeout(1500);
    const left = () => cel.js(async () => ({ músicas: V.lib.tracks.size, gravadas: (await V.store.all('tracks')).length, áudios: (await V.store.all('media')).length, pares: V.sync.list().length }));
    const zero = { músicas: 0, gravadas: 0, áudios: 0, pares: 0 };
    eq(await left(), zero, 'depois de limpar');
    eq([await said(cel), await said(pc)], [['Biblioteca limpa'], ['O Celular Android se desconectou. As músicas que já passaram continuam aqui.']], 'os avisos, no celular e no computador');
    await cel.p.reload();
    await cel.until(() => window.V && V.sync && V.sync.ready && document.querySelector('#view').children.length, null, 'reabrir', 15000);
    eq(await left(), zero, 'ao reabrir');
  });
  await cel.step('“Desconectar” enquanto as músicas chegam: nenhum dos dois diz que o envio continua depois', async () => {
    await begin();
    await said(cel);
    await press('sync-unpair', 'Desconectar');
    await pc.until(() => V.sync.list().length === 0, null, 'o computador saber que o celular saiu', 20000);
    await cel.p.waitForTimeout(2500); // o “parou em…” de uma conexão que caiu espera 2 s
    eq([await said(cel), await said(pc)], [['Computador Linux desconectado'], ['O Celular Android se desconectou. As músicas que já passaram continuam aqui.']], 'os avisos, no celular e no computador');
    ok((await got(cel)) >= 4, 'as que já tinham chegado sumiram');
  });
  await cel.step('“Desconectar” sem internet: o aparelho sai da lista na hora', async () => {
    await join();
    await arrive(cel, N);
    await cel.p.context().setOffline(true);
    await said(cel);
    await press('sync-unpair', 'Desconectar');
    await cel.until(() => !V.sync.list().length && !document.querySelector('[data-act="sync-unpair"]'), null, 'o aparelho sair da lista', 1500);
    await cel.toast('Computador Linux desconectado', 1500);
    eq(await cel.js(async () => V.store.kv('sync:pares', [])), [], 'os pares gravados');
  });
  await close();
}

async function segundoPlano(parar) {
  const { cel, join, close } = await pair('segundo plano', {
    canal: canalSimulado(),
    onPhone: () => {
      Object.defineProperty(navigator, 'userAgent', { value: navigator.userAgent + ' TrilhaAndroid/2.2' });
      // Dispara o anúncio periódico à mão e conta os avisos que saem pelo WebSocket local.
      const intervalo = window.setInterval, mandar = WebSocket.prototype.send;
      window.setInterval = (fn, ms, ...args) => {
        if (ms === 120000) window.__pulso = fn;
        return intervalo(fn, ms, ...args);
      };
      window.__vivos = 0;
      WebSocket.prototype.send = function (s) {
        const m = JSON.parse(s);
        if (m[0] === 'EVENT' && m[1].kind === 21088) window.__vivos++;
        return mandar.call(this, s);
      };
      window.__sinais = [];
      window.trilhaApp = { postMessage: (s) => {
        const m = JSON.parse(s);
        if (m.t === 'recebendo') window.__sinais.push(m.ativo);
      } };
      Object.defineProperty(navigator.storage, 'persist', { value: () => new Promise(() => {}) });
    },
  });
  await cel.step(parar ? 'Parar durante a reconexão cancela a proteção e novas tentativas' : 'minimizar sem tocar música, perder a conexão e receber o restante sem voltar à tela', async () => {
    await cel.js(() => {
      const put = V.store.put;
      V.store.put = async (s, v) => {
        if (s === 'media') await new Promise((r) => setTimeout(r, 110));
        return put(s, v);
      };
    });
    await join();
    await cel.until(() => V.sync.receiving && V.sync.list()[0].session.recv.n >= 2, null, 'começar a receber', 20000);
    await cel.js(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
      Object.defineProperty(document, 'hidden', { value: true });
      document.dispatchEvent(new Event('visibilitychange'));
      for (const canal of window.__canais.values()) canal.close();
    });
    await cel.until(() => !!V.sync.list()[0].fail, null, 'registrar a queda');
    eq(await cel.js(() => window.__sinais.at(-1)), true, 'proteção durante a reconexão');
    if (parar) {
      await cel.js(() => {
        V.sync.stop(V.sync.list()[0].id);
        window.dispatchEvent(new Event('online'));
        document.dispatchEvent(new Event('resume'));
      });
      await cel.p.waitForTimeout(6000); // passou a primeira tentativa automática
      eq(await cel.js(() => [V.sync.list()[0].paused, V.sync.list()[0].session, window.__sinais.at(-1)]), [true, null, false], 'pausa preservada');
      ok((await got(cel)) < N, 'voltou a receber sem autorização');
      return;
    }
    await arrive(cel, N, 35000);
    eq(await cel.js(() => [document.hidden, V.sync.receiving, window.__sinais[0], window.__sinais.at(-1)]), [true, false, true, false], 'recebimento concluído fora da tela');
    eq(await cel.js(async () => (await V.store.all('media')).length), N, 'uma cópia de cada música no disco');
    const antes = await cel.js(() => {
      const n = window.__vivos;
      window.__pulso();
      return n;
    });
    await cel.until((n) => window.__vivos > n, antes, 'anunciar a presença mesmo fora da tela', 2000);
  });
  await close();
}

if (!process.argv.includes('segundo-plano')) {
  console.log('Envio entre aparelhos: qualidade, arquivo com defeito, falta de espaço e sair no meio');
  await Promise.all([qualidade(), ilegivel(), cheio('cota')]);
  await Promise.all([cheio('disco'), cheio('letra'), noMeio()]);
}
// No Android pelo navegador não há ponte com o serviço do APK. Segura a gravação de
// uma faixa e adianta só a verificação de inatividade, sem esperar 75 s de verdade.
async function navegadorOculto() {
  const observe = () => {
    const interval = window.setInterval;
    window.__checks = [];
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 5000) window.__checks.push(fn);
      return interval(fn, ms, ...args);
    };
  };
  const { pc, cel, join, close } = await pair('Chrome em segundo plano', { canal: canalSimulado(), onPc: observe, onPhone: observe });
  await cel.step('os dois fora da tela, gravação lenta no celular e a mesma conexão até a última música', async () => {
    await cel.js(() => {
      const put = V.store.put;
      V.store.put = async (...args) => {
        if (args[0] === 'media' && !window.__continue) await new Promise(r => window.__continue = r);
        return put(...args);
      };
    });
    await join();
    await cel.until(() => !!window.__continue && V.sync.receiving, null, 'começar a gravar', 15000);
    ok(await cel.js(() => V.u.ANDROID && !V.nativo.on), 'precisa ser o Android pelo navegador');
    await cel.js(() => {
      window.__lots = [];
      for (const c of window.__canais.values()) {
        const send = c.canal.send;
        c.canal.send = (d) => {
          const m = typeof d === 'string' && JSON.parse(d);
          if (m.t === 'get') window.__lots.push(m.ids.length);
          send(d);
        };
      }
    });
    for (const g of [cel, pc]) await g.js(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
      Object.defineProperty(document, 'hidden', { value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await pc.until(() => V.sync.list()[0].front === false, null, 'computador saber que o celular saiu da tela');
    for (const g of [pc, cel]) {
      const alive = await g.js(() => {
        const now = Date.now;
        try {
          Date.now = () => now() + 75000;
          for (const check of window.__checks) check();
        } finally { Date.now = now; }
        return !!window.__checks.length && !!V.sync.list()[0].session;
      });
      ok(alive, 'desistiu enquanto o celular gravava');
    }
    await cel.js(() => window.__continue());
    await arrive(cel, N);
    const r = await cel.js(async () => [document.hidden, window.__lots.length, Math.max(...window.__lots), (await V.store.all('media')).length]);
    eq(r, [true, N - 3, 1, N], 'um arquivo por vez após o primeiro lote, sem repetir ou perder músicas');
    ok(await pc.js(() => document.hidden && !V.sync.list()[0].fail), 'falha no computador');
  });
  await close();
}
// O celular que manda também precisa do serviço do APK (2.8.7): sem ele, o Android para o app, e o computador fica esperando.
// Aqui a Trilha do celular sai da tela com os dois ainda se achando, a conexão cai no meio, e o resto passa sem ninguém voltar.
async function enviaFora(parar) {
  const set = (init) => async (ctx) => {
    await canal(ctx);
    await ctx.addInitScript((c) => (window.__trilhaSync = c), CFG);
    if (init) await ctx.addInitScript(init);
  };
  const canal = canalSimulado();
  const ponte = () => {
    window.trilhaPonte = '2.5';
    window.__sinais = [];
    window.trilhaApp = { postMessage: (s) => {
      const m = JSON.parse(s);
      if (m.t === 'recebendo') window.__sinais.push(m);
    } };
    // A espera por uma reconexão renova o serviço de minuto em minuto: aqui, de 50 em 50 ms.
    const depois = window.setTimeout;
    window.setTimeout = (fn, ms, ...a) => depois(fn, ms === 60000 ? 50 : ms, ...a);
  };
  const [pc, cel] = await Promise.all([t.open('envio fora da tela, computador', PC, set()), t.open('envio fora da tela, celular', { ...t.devices[PHONE] }, set(ponte))]);
  await cel.p.setInputFiles('#in-files', disk.map((f) => path.join(f.parentPath || f.path, f.name)));
  await cel.until((n) => !V.lib.importing && [...V.lib.tracks.values()].filter((x) => x.src === 'blob').length === n, N, `importar ${N} músicas`, 60000);
  await cel.step(parar ? 'enviar: “Parar” no celular durante a reconexão solta o serviço do Android' : 'enviar com o celular fora da tela desde o começo: a conexão cai, e o computador recebe o resto', async () => {
    await pc.js(() => {
      const put = V.store.put;
      V.store.put = async (s, v, ...r) => {
        if (s === 'media') await new Promise((r) => setTimeout(r, 110));
        return put(s, v, ...r);
      };
      V.sync.ui.ask = async () => 'tudo';
    });
    const code = await cel.js(async () => (window.__invite = await V.sync.invite()).url.split('#parear=')[1]);
    const joined = pc.js((c) => V.sync.join(c).then(() => 1), code);
    await cel.until(() => !!V.sync.list()[0]?.session, null, 'os dois se acharem', 20000);
    await cel.js(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden' });
      Object.defineProperty(document, 'hidden', { value: true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    ok(await cel.js(() => window.__sinais.at(-1)?.ativo === true), 'o serviço não começou ao sair da tela');
    await joined;
    await pc.until(() => [...V.lib.tracks.values()].filter((x) => x.from).length >= 3, null, 'começar a chegar', 20000);
    await cel.js(() => { for (const c of window.__canais.values()) c.close(); });
    await cel.until(() => !!V.sync.list()[0].fail, null, 'registrar a queda');
    await cel.p.waitForTimeout(600);
    ok(await cel.js(() => window.__sinais.at(-1).ativo && window.__sinais.length > 5), 'a espera pela reconexão não renovou o serviço');
    if (parar) {
      await cel.js(() => V.sync.stop(V.sync.list()[0].id));
      const n = await cel.js(() => window.__sinais.length);
      await cel.p.waitForTimeout(6000);
      eq(await cel.js(() => [window.__sinais.at(-1).ativo, window.__sinais.length]), [false, n], 'o serviço depois de Parar');
      return;
    }
    await arrive(pc, N, 40000);
    await cel.until(() => window.__sinais.at(-1).ativo === false, null, 'soltar o serviço no fim', 5000);
    const r = await cel.js(() => ({ fora: document.hidden, envia: window.__sinais.some((m) => m.envia && m.total > 0 && m.n >= 0), recebe: window.__sinais.some((m) => m.envia === false), vaivem: window.__sinais.filter((m) => !m.ativo).length }));
    eq(r, { fora: true, envia: true, recebe: false, vaivem: 1 }, 'os avisos ao app');
    eq(await pc.js(async () => [(await V.store.all('media')).length, new Set([...V.lib.tracks.values()].filter((x) => x.from).map((x) => x.id)).size]), [N, N], 'uma cópia de cada no computador');
  });
  await Promise.all([pc.close(), cel.close()]);
}
// No Chrome do Android, a página congela fora da tela sem som. Na volta, quando as músicas voltam a passar, um aviso diz como
// evitar isso: uma vez só, e nunca no app que não congela nem numa saída curta.
async function voltaDoChrome() {
  for (const ponte of ['', '2.5']) {
    const { pc, cel, join, close } = await pair(`volta ${ponte ? 'do app' : 'do Chrome'}`, { canal: canalSimulado(), onPhone: ponte && `window.trilhaPonte = '2.5'; window.trilhaApp = { postMessage() {} };` });
    await cel.step(ponte ? 'no app que não congela, a volta não traz aviso' : 'a transferência parou fora da tela: o aviso só vem quando ela continua, e uma vez', async () => {
      await cel.js(() => {
        const put = V.store.put;
        V.store.put = async (...a) => {
          if (a[0] === 'media') while (!window.__solta) await new Promise((r) => setTimeout(r, 20));
          return put(...a);
        };
        let hide = false;
        Object.defineProperty(document, 'visibilityState', { get: () => (hide ? 'hidden' : 'visible') });
        Object.defineProperty(document, 'hidden', { get: () => hide });
        const now = Date.now;
        let extra = 0;
        Date.now = () => now() + extra;
        window.__fora = (ms) => {
          hide = true;
          document.dispatchEvent(new Event('visibilitychange'));
          extra += ms;
          hide = false;
          document.dispatchEvent(new Event('visibilitychange'));
        };
      });
      await join();
      await cel.until(() => V.sync.receiving && !document.getElementById('sync-progress').hidden, null, 'começar a receber', 15000);
      const avisos = () => cel.js(() => [...document.querySelectorAll('#toasts .toast')].filter((x) => x.textContent.includes('parou com a Trilha fora da tela')).length);
      await cel.js(() => window.__fora(10000));
      await cel.p.waitForTimeout(600);
      eq(await avisos(), 0, 'avisos depois de uma saída curta');
      await cel.js(() => window.__fora(100000));
      await cel.p.waitForTimeout(600);
      eq(await avisos(), 0, 'avisos antes de a transferência continuar');
      await cel.js(() => (window.__solta = true));
      if (!ponte) await cel.until(() => [...document.querySelectorAll('#toasts .toast')].some((x) => x.textContent.includes('parou com a Trilha fora da tela')), null, 'o aviso', 15000);
      await arrive(cel, N);
      eq(await avisos(), ponte ? 0 : 1, 'avisos no fim');
    });
    await close();
  }
}
// O app com a ponte 2.5 deixa a página "à vista" enquanto músicas passam. A rede cai, só o computador percebe, e a oferta nova
// dele chega com a conexão velha ainda de pé aqui: soltar o serviço nessa hora parava tudo, porque fora da tela o Android não
// deixa ligá-lo de novo.
async function trocada() {
  const canal = canalSimulado();
  const set = (init) => async (ctx) => {
    await canal(ctx);
    await ctx.addInitScript((c) => (window.__trilhaSync = c), CFG);
    if (init) await ctx.addInitScript(init);
  };
  const ponte = () => {
    window.trilhaPonte = '2.5';
    window.__sinais = [];
    window.trilhaApp = { postMessage: (s) => {
      const m = JSON.parse(s);
      if (m.t === 'recebendo') window.__sinais.push(m);
    } };
    // O plano do celular sai depois do plano do computador, que diz não querer nada: também aí o serviço tem que continuar.
    const livre = navigator.storage.estimate.bind(navigator.storage);
    navigator.storage.estimate = async () => (await new Promise((r) => setTimeout(r, 400)), livre());
    window.rede = Object.assign(new EventTarget(), { type: 'wifi' });
    Object.defineProperty(navigator, 'connection', { value: window.rede });
  };
  // Quem faz a oferta é o de id menor, e aqui tem que ser o computador.
  let pc, cel;
  for (;;) {
    [pc, cel] = await Promise.all([t.open('troca no meio, computador', PC, set()), t.open('troca no meio, celular', { ...t.devices[PHONE] }, set(ponte))]);
    const id = async (g) => (await g.until(() => V.sync.ready && V.sync.me, null, 'a sincronização começar'), g.js(() => V.sync.me.id));
    if ((await id(pc)) < (await id(cel))) break;
    await Promise.all([pc.close(), cel.close()]);
  }
  await pc.p.setInputFiles('#in-folder', FIX);
  await pc.until((n) => !V.lib.importing && [...V.lib.tracks.values()].filter((x) => x.src === 'blob').length === n, N, `importar ${N} músicas`, 60000);
  await cel.step('receber no app de Android: a conexão cai, só o computador percebe, o celular passa pelo 4G, e o serviço continua ligado até a última música', async () => {
    await cel.js(() => {
      const put = V.store.put;
      V.store.put = async (s, v, ...r) => {
        if (s === 'media') await new Promise((r) => setTimeout(r, 110));
        return put(s, v, ...r);
      };
      V.sync.ui.ask = async () => 'tudo';
    });
    const code = await pc.js(async () => (window.__invite = await V.sync.invite()).url.split('#parear=')[1]);
    await cel.js((c) => V.sync.join(c).then(() => 1), code);
    await cel.until(() => [...V.lib.tracks.values()].filter((x) => x.from).length >= 3, null, 'começar a chegar', 20000);
    await pc.js(() => { for (const c of [...window.__canais.values()]) (c.enviar = () => {}), c.close(); });
    ok(await cel.js(() => V.sync.list()[0].session?.recv.total > 0), 'o celular percebeu a queda: o teste não vale');
    // Sem o Wi-Fi, o celular passa pelo 4G: os dois conversam, mas as músicas esperam. O serviço também.
    await cel.js(() => (window.rede.type = 'cellular'));
    await cel.until(() => [...document.querySelectorAll('#toasts .toast')].some((x) => x.textContent.includes('No 4G ou 5G as músicas não vêm')), null, 'a conversa pelo 4G', 30000);
    await cel.p.waitForTimeout(1500);
    ok(await cel.js(() => window.__sinais.at(-1).ativo && window.__sinais.every((m) => m.ativo)), 'o serviço parou no 4G');
    await cel.js(() => ((window.rede.type = 'wifi'), window.rede.dispatchEvent(new Event('change'))));
    await arrive(cel, N, 40000);
    await cel.until(() => window.__sinais.at(-1).ativo === false, null, 'soltar o serviço no fim', 5000);
    eq(await cel.js(() => window.__sinais.filter((m) => !m.ativo).length), 1, 'quantas vezes o serviço foi desligado');
    eq(await cel.js(async () => [(await V.store.all('media')).length, new Set([...V.lib.tracks.values()].filter((x) => x.from).map((x) => x.id)).size]), [N, N], 'uma cópia de cada no celular');
  });
  await Promise.all([pc.close(), cel.close()]);
}
await enviaFora(false);
await enviaFora(true);
await trocada();
await voltaDoChrome();
await navegadorOculto();
await segundoPlano(false);
await segundoPlano(true);
await t.done();
