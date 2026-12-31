/* Trilha · copias.js
 * Uma Trilha ativa por aparelho. As cópias abertas no mesmo navegador dividem o armazenamento, mas cada
 * uma tem a biblioteca na memória. No celular: o app da Trilha (o APK abre o site no Chrome), o app
 * instalado pelo Chrome e uma aba do Chrome. No computador: a janela do app instalado e uma aba. Duas
 * ativas ao mesmo tempo desfaziam as mudanças uma da outra (a que grava por último ganha) e, na conexão
 * direta, respondiam juntas ao mesmo convite: a conexão caía antes de abrir (tests/duas-copias.mjs).
 *
 * A vez é um Web Lock (navigator.locks) do endereço. Só a cópia com a vez toca, grava, sincroniza,
 * importa e busca capas; as outras ficam paradas, com um aviso na frente.
 *   - Ao abrir: com a vez livre, pega. Com outra cópia ativa, pergunta a ela (BroadcastChannel) se
 *     está ocupada: tocando, sincronizando, importando ou conectando um aparelho. Parada, ou sem
 *     resposta (uma cópia congelada pelo sistema), toma a vez. Ocupada, mostra o aviso com "Usar
 *     aqui", toma sozinha quando ela parar e espera na fila: se a outra fechar, a vez vem sozinha.
 *     Tomar a vez sozinha só acontece com esta cópia à vista.
 *   - A cópia que perde a vez pausa a música, grava o ponto dela, cancela um pareamento no meio,
 *     desliga a sincronização, a importação e a busca de capas, tira os controles da tela de bloqueio,
 *     para de gravar (C.mute: store.js e player.js conferem) e mostra o aviso. Ela espera na fila e
 *     recarrega quando a vez voltar (a outra fechou), para ler o que a outra gravou.
 *   - Uma cópia parada que volta à tela toma a vez sozinha se a ativa estiver parada, e recarrega.
 *     Duas janelas à vista lado a lado não trocam a vez sozinhas.
 * Dentro de uma moldura (o artefato do Claude) e sem Web Locks (navegador antigo, file://), segue como
 * antes, sem trava.
 */
(() => {
  const V = window.V;
  const { esc, ANDROID, kind } = V.u;
  const LOCK = 'trilha:ativa';
  const forever = () => new Promise(() => {});

  let framed = true;
  try {
    framed = window.self !== window.top;
  } catch {}
  const can = !framed && typeof navigator !== 'undefined' && !!(navigator.locks && navigator.locks.request);
  const bc = can && typeof BroadcastChannel === 'function' ? new BroadcastChannel('trilha:copias') : null;

  // active: esta cópia tem a vez. dormant: perdeu a vez depois de abrir (fica assim até recarregar).
  // guarded: a trava está valendo. mute: não grava nada (store.js e player.js conferem); começa
  // ligado onde a trava pode valer, até a vez chegar, para uma cópia fechada antes de abrir não gravar
  // um estado vazio por cima do da outra.
  const C = { active: false, dormant: false, guarded: false, mute: can };
  V.copia = C;

  const me = Math.random().toString(36).slice(2); // esta cópia, nas respostas
  let token = 0; // o pedido da vez que vale; um mais novo deixa os anteriores sem efeito
  let ac = null; // o pedido na fila (AbortController), esperando a outra cópia fechar
  let waiter = null; // o claim() do boot esperando a vez (a biblioteca ainda não carregou)
  let taking = false;
  let back = 0; // a vez voltou para esta cópia parada: o recarregar marcado
  let box = null;
  let shown = '';
  const wasInert = new Map();

  // Pede a vez. Resolve com true quando a tem; com false se outra cópia a tem e o pedido é
  // ifAvailable. Com a vez, ela fica com esta cópia até a página fechar ou outra tomar (lost()).
  function hold(opts) {
    const my = ++token;
    return new Promise((resolve, reject) => {
      let got = false;
      let req;
      try {
        req = navigator.locks.request(LOCK, opts, (lock) => {
          if (!lock) return void resolve(false);
          if (my !== token) return; // um pedido mais novo tomou o lugar deste: solta na hora
          got = true;
          C.active = true;
          if (!C.dormant) C.mute = false; // a parada continua sem gravar até recarregar
          resolve(true);
          return forever();
        });
      } catch (e) {
        return reject(e);
      }
      req.catch((e) => (got ? my === token && lost() : reject(e)));
    });
  }
  // Espera na fila: a vez chega quando a outra cópia fechar.
  function queue() {
    if (ac || !can) return;
    const my = (ac = new AbortController());
    hold({ signal: my.signal }).then(
      () => {
        if (ac === my) ac = null;
        if (!C.dormant) return resume();
        // Parada: a outra fechou, ou está recarregando para usar a vez (aí pede de novo em menos de
        // 2 s, e esta responde que está parada). Ninguém pediu: recarrega para usar.
        clearTimeout(back);
        back = setTimeout(() => C.active && location.reload(), 2000);
      },
      () => ac === my && (ac = null)
    );
  }

  // O que a cópia ativa está fazendo que pararia se outra tomasse a vez ('' = nada).
  function busyNow() {
    const P = V.player;
    const S = V.sync;
    try {
      if (P && P.isBusy && P.isBusy()) return 'tocando'; // também no instante entre uma música e outra
      if (S && S.ready && S.list().some((p) => p.session)) return 'sincronizando';
      if (V.lib && (V.lib.importing || V.lib.queued)) return 'importando';
      if (V.devices && V.devices.pairing && V.devices.pairing()) return 'conectando';
    } catch {}
    return '';
  }
  if (bc)
    bc.addEventListener('message', (e) => {
      const m = e.data;
      if (m && m.t === 'quem' && C.active) bc.postMessage({ t: 'eu', id: m.id, from: me, busy: C.dormant ? '' : busyNow(), dormant: C.dormant });
    });
  // Pergunta à cópia com a vez o que ela faz: { from, busy, dormant } ou null (não respondeu em 700 ms).
  function ask() {
    if (!bc) return Promise.resolve(null);
    return new Promise((resolve) => {
      const id = Math.random().toString(36).slice(2);
      const done = (m) => {
        clearTimeout(t);
        bc.removeEventListener('message', on);
        resolve(m);
      };
      const on = (e) => e.data && e.data.t === 'eu' && e.data.id === id && done(e.data);
      const t = setTimeout(() => done(null), 700);
      bc.addEventListener('message', on);
      bc.postMessage({ t: 'quem', id });
    });
  }
  const seen = () => document.visibilityState === 'visible';

  // No boot, antes de ler a biblioteca. Resolve quando esta cópia tem a vez.
  async function claim() {
    if (!can) return;
    try {
      if (await hold({ ifAvailable: true })) return void (C.guarded = true);
    } catch {
      C.mute = false; // Web Locks recusado (origem opaca): sem trava
      return;
    }
    C.guarded = true;
    await new Promise((resolve) => {
      waiter = resolve;
      queue();
      // Parada, sem resposta ou parada também (dormant), toma; ocupada, mostra o aviso e pergunta de
      // novo a cada 3 s. Toma sozinha só à vista, e só quando a mesma cópia parar: se outra abrir no
      // meio e ficar com a vez, espera a pessoa escolher.
      let first = null;
      const tick = async () => {
        if (!waiter) return;
        const o = await ask();
        if (!waiter) return;
        const free = !o || o.dormant || (!o.busy && (first === null || o.from === first));
        if (free && (seen() || (o && o.dormant))) return void take();
        if (o && first === null) first = o.from;
        show(o ? o.busy : '', 'abrindo');
        setTimeout(tick, 3000);
      };
      tick();
    });
  }
  // A vez chegou para o claim() que esperava: segue abrindo.
  function resume() {
    if (!waiter) return;
    const w = waiter;
    waiter = null;
    hide();
    w();
  }

  // "Usar aqui", a volta à tela com a outra parada, ou o sistema abrindo músicas ou um link nesta
  // cópia parada: toma a vez. Um pedido de cada vez. Na parada, recarrega para ler o que a outra
  // gravou; before() grava antes o que precisa chegar à página nova (pwa.js).
  async function take(before) {
    if (taking) return;
    taking = true;
    try {
      if (!C.active) {
        if (ac) (ac.abort(), (ac = null));
        await hold({ steal: true });
      }
      if (C.dormant) {
        clearTimeout(back);
        if (before) await Promise.resolve().then(before).catch(() => {});
        return void location.reload();
      }
    } catch {
      return;
    } finally {
      taking = false;
    }
    resume();
  }

  // Outra cópia tomou a vez.
  function lost() {
    C.active = false;
    if (C.dormant) return void queue(); // já estava parada (segurava a vez por um instante): volta para a fila
    C.dormant = true;
    V.montar?.hearStop(true);
    const P = V.player;
    try {
      if (P && P.isOn && P.isOn()) P.pause(); // vale também para a que ainda está abrindo
    } catch {}
    // Antes de parar de gravar: o ponto da música e a escuta em andamento (só depois de abrir; antes,
    // o player ainda não tem o estado guardado).
    try {
      if (P && P.flush && document.documentElement.classList.contains('ready')) P.flush();
    } catch {}
    try {
      if (V.ui && V.ui.closeDialogs) V.ui.closeDialogs(); // fechar o diálogo cancela um pareamento no meio
    } catch {}
    try {
      if (V.sync && V.sync.sleep) V.sync.sleep();
    } catch {}
    try {
      if (V.lib && V.lib.cancelImports) V.lib.cancelImports();
    } catch {}
    try {
      if (V.art) (V.art.on = false), (V.art.available = false);
    } catch {}
    try {
      const ms = navigator.mediaSession;
      if (ms) {
        for (const k of ['play', 'pause', 'stop', 'previoustrack', 'nexttrack', 'seekto', 'seekbackward', 'seekforward'])
          try {
            ms.setActionHandler(k, null);
          } catch {}
        ms.metadata = null;
        ms.playbackState = 'none';
      }
    } catch {}
    try {
      if (V.fluxo && V.fluxo.sleep) V.fluxo.sleep(); // solta a tela, que ficava acesa com a letra aberta
    } catch {}
    C.mute = true;
    show('', 'perdeu');
    queue();
  }

  document.addEventListener('visibilitychange', async () => {
    if (!seen() || !C.guarded || C.active || taking) return;
    const o = await ask();
    if (C.active || taking || !seen()) return;
    if (!o || !o.busy) take();
    else show(o.busy, C.dormant ? 'perdeu' : 'abrindo');
  });

  /* ---------- o aviso ---------- */
  const WHAT = {
    tocando: 'Ela está tocando música agora. Se você usar aqui, a música de lá para.',
    sincronizando: 'Ela está sincronizando com outro aparelho agora. Se você usar aqui, isso para lá e recomeça aqui.',
    importando: 'Ela está adicionando músicas agora. Se você usar aqui, isso para no meio.',
    conectando: 'Ela está conectando um aparelho agora. Se você usar aqui, a conexão de lá para.',
  };
  const SELF = 'Este link é do próprio aparelho que mostra o código. Leia o código com o outro aparelho, ou abra o link nele.';
  const phone = ANDROID || /iPhone|iPad/i.test(navigator.userAgent);
  function show(what, mode) {
    // O link do QR aberto no aparelho que mostra o código (V.devices guardou o código ao carregar).
    const self = what === 'conectando' && V.devices && V.devices.hasCode && V.devices.hasCode();
    const key = mode + ':' + what + (self ? ':self' : '');
    if (box && !box.hidden && shown === key) return;
    shown = key;
    if (!box) {
      box = document.createElement('div');
      box.className = 'copia';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-labelledby', 'copia-t');
      box.setAttribute('aria-describedby', 'copia-d');
      box.addEventListener('click', (e) => e.target.closest('[data-copia="usar"]') && take());
      document.body.appendChild(box);
    }
    const title = mode === 'perdeu' ? 'A Trilha foi aberta em outra janela' : 'A Trilha já está aberta em outra janela';
    const where = phone ? `No ${kind()}, o app da Trilha e a Trilha aberta no Chrome contam como duas.` : 'A janela do app instalado e uma aba do navegador contam como duas.';
    const note = self ? SELF : WHAT[what];
    box.innerHTML = `<div class="copia-box">
      <span class="logo" aria-hidden="true"></span>
      <h2 id="copia-t">${esc(title)}</h2>
      <p id="copia-d">Só uma Trilha funciona por vez em cada aparelho, para uma não desfazer o que a outra muda. ${esc(where)}</p>
      ${note ? `<p class="copia-what">${esc(note)}</p>` : ''}
      <button class="btn primary" data-copia="usar">Usar aqui</button>
    </div>`;
    if (!wasInert.size)
      for (const el of document.body.children)
        if (el !== box) {
          wasInert.set(el, el.inert);
          el.inert = true;
        }
    box.hidden = false;
    box.querySelector('button').focus();
  }
  function hide() {
    if (!box) return;
    box.hidden = true;
    shown = '';
    for (const [el, was] of wasInert) el.inert = was;
    wasInert.clear();
  }
  // Com o aviso na frente, teclas, arrastar e colar não chegam ao app (o espaço tocaria a música, um
  // arquivo solto importaria), e o foco não sai dele. O botão continua funcionando: Enter e espaço
  // agem por padrão do navegador, que isto não impede.
  const up = () => box && !box.hidden;
  for (const type of ['keydown', 'keyup', 'dragenter', 'dragover', 'drop', 'paste'])
    addEventListener(
      type,
      (e) => {
        if (!up()) return;
        e.stopImmediatePropagation();
        if (type === 'dragover' || type === 'drop') e.preventDefault(); // sem isso, o navegador abriria o arquivo
      },
      true
    );
  addEventListener('focusin', (e) => up() && !box.contains(e.target) && box.querySelector('button').focus(), true);

  C.claim = claim;
  C.take = take;
})();
