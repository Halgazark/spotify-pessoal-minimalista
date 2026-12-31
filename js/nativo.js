/* Trilha · nativo.js
 * A ponte com o app do Android que toca a música ele mesmo (android/player). Nele, a página roda num WebView, e
 * o WebView não conta ao Android o que está tocando. Este arquivo conta: o app mostra a notificação, com o símbolo
 * da Trilha (e não o do Chrome), e devolve os botões do fone, da tela bloqueada e da notificação.
 *
 * O app expõe window.trilhaApp só para o endereço do site (Ponte.java). Fora dele, V.nativo.on é false e nada
 * daqui liga: no navegador e no app antigo (que abre o Chrome), a Trilha segue como sempre.
 *
 * Mensagens, em JSON, com o tipo em t:
 *   para o app     faixa {titulo, artista, album, capa}   a música que entrou (capa: JPEG em base64, ou '')
 *                  estado {tocando, pos, dur, vel, espera?}        tocou, pausou, pulou
 *                  nada                                   não há música carregada
 *                  cor {fundo, escuro}                    a cor das barras do Android
 *                  qr {n, w, h, luz}                      um quadro da câmera, em tons de cinza (base64)
 *                  salvar {nome, tipo, texto}             um arquivo para a pessoa guardar
 *                  compartilhar {titulo, texto}           a lista de apps do Android (ponte 2.1 em diante)
 *                  recebendo {ativo, envia?, n?, total?}  músicas passando, nos dois sentidos (ponte 2.2 em diante; quem
 *                                                         envia e quantas já foram, só a partir da 2.5: antes, sobra)
 *                  sair                                   Voltar, sem nada para fechar
 *   para a página  acao {acao, tempo}                     play, pause, nexttrack, previoustrack, seekto e foco (ponte 2.3)
 *                  voltar                                 o Voltar do Android
 *                  qr {n, texto}                          o que estava escrito no código, ou ''
 *                  salvo {sim}
 */
(() => {
  const V = window.V;
  const app = window.trilhaApp;
  // Já definido no util.js; de novo aqui porque, na primeira vez que esta versão abre, o util.js pode ser o da
  // anterior, ainda no cache.
  const N = (V.nativo = { on: !!app && typeof app.postMessage === 'function' });
  if (!N.on) return;
  const send = (m) => app.postMessage(JSON.stringify(m));
  const toB64 = (bytes) => {
    let s = '';
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768));
    return btoa(s);
  };

  /* ---------- a sessão de mídia ---------- */
  const handlers = {};
  let meta = null;
  let turn = 0;
  let said = { name: '', src: '' }; // o que a notificação já mostra
  let naming = false; // um nome novo a caminho: o estado vai depois dele
  // A capa vai pronta: o app não consegue abrir os endereços da página (blob:).
  async function cover(src) {
    if (!src) return '';
    try {
      const bmp = await createImageBitmap(await (await fetch(src)).blob());
      const k = Math.min(1, 512 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(bmp.width * k));
      c.height = Math.max(1, Math.round(bmp.height * k));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      bmp.close();
      return c.toDataURL('image/jpeg', 0.9).split(',')[1];
    } catch {
      return '';
    }
  }
  async function tellTrack(m) {
    const t = { t: 'faixa', titulo: m.title || '', artista: m.artist || '', album: m.album || '' };
    const name = JSON.stringify(t);
    const src = (m.artwork && m.artwork[0] && m.artwork[0].src) || '';
    const fresh = naming || name !== said.name;
    if (!fresh && src === said.src) return tellState({ force: true });
    said = { name, src };
    const n = ++turn;
    const coming = cover(src);
    if (fresh) {
      // O nome e a capa vão juntos, para a notificação mudar uma vez só. Uma capa demorada vai depois.
      naming = true;
      const quick = await Promise.race([coming, V.u.sleep(250).then(() => null)]);
      if (n !== turn) return;
      naming = false;
      send({ ...t, capa: quick || '' });
      tellState({ force: true });
      if (quick !== null) return;
    }
    const capa = await coming;
    if (n === turn) send({ ...t, capa });
  }
  // O relógio da notificação anda sozinho: conta de novo só quando toca, pausa, pula ou troca de música.
  let last = null;
  let gap = 0;
  function tellState({ force = false, now = false } = {}) {
    const P = V.player;
    if (!P || !meta || naming) return;
    let tocando = P.isPlaying();
    if (!tocando && !now && last && last.tocando) {
      // Entre uma música e a outra há um instante sem som: a pausa só vale se durar, e não vale enquanto a
      // próxima está abrindo.
      if (!gap) gap = setTimeout(() => ((gap = 0), tellState(P.loading ? {} : { force: true, now: true })), 600);
      tocando = true;
    } else {
      clearTimeout(gap);
      gap = 0;
    }
    // Nada de "espera" aqui: é por esse campo que o APK 2.3 passa a pedir o som ao Android, e o pedido dele tira o som do
    // próprio WebView (a música para menos de um segundo depois de começar). Quem pede é só o WebView, e basta.
    const e = { tocando, pos: P.time() || 0, dur: P.duration() || 0, vel: P.audio.playbackRate || 1 };
    const at = performance.now();
    const due = last && last.pos + (last.tocando ? ((at - last.at) / 1000) * last.vel : 0);
    if (!force && last && last.tocando === tocando && last.vel === e.vel && Math.abs(last.dur - e.dur) < 0.5 && Math.abs(due - e.pos) < 1) return;
    last = { ...e, at };
    send({ t: 'estado', ...e });
  }
  window.MediaMetadata = class {
    constructor(o = {}) {
      Object.assign(this, { title: '', artist: '', album: '', artwork: [] }, o);
    }
  };
  Object.defineProperty(navigator, 'mediaSession', {
    configurable: true,
    value: {
      playbackState: 'none',
      get metadata() {
        return meta;
      },
      set metadata(m) {
        meta = m;
        if (m) return void tellTrack(m);
        turn++;
        naming = false;
        said = { name: '', src: '' };
        last = null;
        clearTimeout(gap);
        gap = 0;
        send({ t: 'nada' });
      },
      setActionHandler(name, fn) {
        handlers[name] = fn;
      },
      setPositionState: () => tellState(),
    },
  });
  V.on('state', () => tellState());

  /* ---------- ler o QR pela câmera ---------- */
  // O leitor do navegador (BarcodeDetector) depende dos serviços do Google e, dentro de um app, pode até
  // derrubá-lo. Aqui quem lê é o app: a página manda o quadro da câmera e recebe o texto.
  let reading = null;
  const canvas = document.createElement('canvas');
  window.BarcodeDetector = class {
    static async getSupportedFormats() {
      return ['qr_code'];
    }
    detect(source) {
      const w0 = source.videoWidth || source.width;
      const h0 = source.videoHeight || source.height;
      if (!w0 || !h0) return Promise.resolve([]);
      const k = Math.min(1, 800 / Math.max(w0, h0));
      const w = (canvas.width = Math.round(w0 * k));
      const h = (canvas.height = Math.round(h0 * k));
      const g = canvas.getContext('2d', { willReadFrequently: true });
      g.drawImage(source, 0, 0, w, h);
      const px = g.getImageData(0, 0, w, h).data;
      const gray = new Uint8Array(w * h);
      for (let i = 0, p = 0; i < gray.length; i++, p += 4) gray[i] = (px[p] * 77 + px[p + 1] * 150 + px[p + 2] * 29) >> 8;
      return new Promise((resolve) => {
        const n = reading ? reading.n + 1 : 1;
        const t = setTimeout(() => resolve([]), 10000);
        reading = { n, done: (text) => (clearTimeout(t), resolve(text ? [{ rawValue: text, format: 'qr_code' }] : [])) };
        send({ t: 'qr', n, w, h, luz: toB64(gray) });
      });
    }
  };

  /* ---------- compartilhar ---------- */
  // O que o app instalado sabe fazer: o número da ponte, que ele escreve na página (trilhaPonte). Não é a versão do app.
  // Até o APK 2.3, os dois eram o mesmo e vinham no nome do navegador, que vai junto em todo pedido à internet.
  const [, big, small] = /^(\d+)\.(\d+)/.exec(window.trilhaPonte) || /TrilhaAndroid\/(\d+)\.(\d+)/.exec(navigator.userAgent) || [];
  // O WebView não tem navigator.share. O app sabe mandar um texto para outro a partir da ponte 2.1; num mais antigo o
  // botão Compartilhar não aparece, e Copiar e Salvar fazem o serviço.
  if (big > 2 || (big === '2' && small >= 2)) N.receiving = (ativo, how) => send({ t: 'recebendo', ativo, ...how });
  // A partir da ponte 2.5, a página não congela fora da tela enquanto músicas passam (Pagina.java). Antes, o serviço segurava o
  // app, mas não ela: a transferência parava em poucos minutos.
  N.keeps = big > 2 || (big === '2' && small >= 5);
  if (!navigator.share && (big > 2 || (big === '2' && small >= 1)))
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async ({ title = '', text = '' } = {}) => {
        // O Android passa o texto de um app para o outro numa mensagem só, que tem limite de tamanho.
        if (text.length > 200000) throw new DOMException('texto grande demais', 'DataError');
        send({ t: 'compartilhar', titulo: title, texto: text });
      },
    });

  /* ---------- pastas ---------- */
  // O WebView tem o nome, mas a permissão de uma pasta vinculada não dura de uma abertura para a outra. Sem ele,
  // a Trilha copia as músicas escolhidas, como em qualquer navegador sem pastas vinculadas.
  try {
    Object.defineProperty(window, 'showDirectoryPicker', { configurable: true, value: undefined });
  } catch {}

  /* ---------- o que o app manda ---------- */
  let saving = null;
  app.onmessage = (ev) => {
    let m;
    try {
      m = JSON.parse(ev.data);
    } catch {
      return;
    }
    if (m.t === 'acao') {
      const fn = handlers[m.acao];
      if (!fn) return;
      fn({ action: m.acao, seekTime: m.tempo });
      if (m.acao === 'pause') tellState({ force: true, now: true }); // o botão responde na hora
    } else if (m.t === 'voltar') {
      if (!(V.ui && V.ui.goBack())) send({ t: 'sair' });
    } else if (m.t === 'qr') {
      if (reading && reading.n === m.n) reading.done(m.texto);
    } else if (m.t === 'salvo') {
      if (saving) saving(!!m.sim);
      saving = null;
    }
  };
  // Pergunta onde guardar, pelo Android. true se guardou.
  N.save = (nome, tipo, texto) =>
    new Promise((resolve) => {
      if (saving) saving(false);
      saving = resolve;
      send({ t: 'salvar', nome, tipo, texto });
    });
  // Um atalho do ícone, ou um link da Trilha (o do QR), com o app já aberto. Chamado por TelaActivity.java.
  N.open = (url) => {
    const { hash } = new URL(url);
    if (/^#parear=/.test(hash)) location.hash = hash;
    else if (V.pwa) V.pwa.launch({ targetURL: url });
  };

  /* ---------- a cor das barras do Android ---------- */
  const bars = () => {
    const c = (getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [255, 255, 255]).slice(0, 3).map((x) => Math.round(+x));
    send({ t: 'cor', fundo: '#' + c.map((x) => x.toString(16).padStart(2, '0')).join(''), escuro: c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114 < 128 });
  };
  document.addEventListener('DOMContentLoaded', bars);
  addEventListener('load', bars);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => requestAnimationFrame(bars));
})();
