/* Trilha · pwa.js
 * App instalável (PWA), quando a Trilha é servida por https: celular (Android e iPhone) e
 * computador (Windows, macOS, Linux).
 *   - registra o service worker (sw.js), que guarda os arquivos do app para abrir sem internet;
 *   - mostra em Ajustes → Aplicativo e sobre como instalar: botão "Instalar" (Chrome e Edge) ou o
 *     caminho no Safari do iPhone, com os avisos sobre a biblioteca à parte e a tela bloqueada;
 *   - no iPhone, ensina a instalar antes de adicionar as primeiras músicas (askHome);
 *   - recebe as músicas abertas pelo sistema ("Abrir com → Trilha" no Windows e no macOS) e os
 *     atalhos do ícone (Retrospectiva, Buscar, Curtidas), com a janela que já estiver aberta.
 * Como arquivo local (file://) ou dentro do artefato do Claude (iframe), nada disto liga.
 */
(() => {
  const V = window.V;
  const { u } = V;
  const { esc, icon } = u;
  const L = V.lib;
  const P = V.player;
  const UI = V.ui;

  const framed = (() => {
    try {
      return window.top !== window;
    } catch {
      return true;
    }
  })();
  const secure = location.protocol === 'https:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const usable = secure && !framed && !window.claude;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const NAME = /iPhone|iPod/.test(navigator.userAgent) ? 'iPhone' : 'iPad';
  const touch = matchMedia('(pointer: coarse)').matches;
  // Só os modos de janela de app instalado: "fullscreen" também vale para F11 e para a tela cheia do
  // navegador, numa aba comum.
  const standalone = () => V.nativo.on || navigator.standalone === true || matchMedia('(display-mode: standalone), (display-mode: window-controls-overlay)').matches;
  const pwa = { reg: null, prompt: null, installed: false };

  /* ---------- service worker ---------- */
  if (usable && 'serviceWorker' in navigator) {
    // Depois da carga, para não disputar a rede com a abertura do app.
    addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then(
        (r) => (pwa.reg = r),
        (e) => console.warn('Trilha: service worker não registrado', e)
      );
    });
  }

  /* ---------- instalar ---------- */
  addEventListener('beforeinstallprompt', (e) => {
    // O navegador mostraria a barra dele agora; o convite fica guardado para o botão de Ajustes.
    e.preventDefault();
    pwa.prompt = e;
    paint();
  });
  addEventListener('appinstalled', () => {
    pwa.prompt = null;
    pwa.installed = true;
    UI.toast(touch ? 'Trilha instalada: abra pelo ícone na tela inicial.' : 'Trilha instalada: abra pelo menu Iniciar ou pelo ícone na área de trabalho.', { ms: 6000 });
    paint();
  });
  async function install() {
    const e = pwa.prompt;
    if (!e) return;
    pwa.prompt = null;
    try {
      await e.prompt();
      await e.userChoice;
    } catch {}
    paint();
  }

  const row = (title, text, btn = '') => `<div class="set-row"><div><b>${esc(title)}</b><p class="d">${text}</p></div>${btn}</div>`;
  function content() {
    if (!usable) return '';
    if (standalone())
      return row(
        'Você está no app instalado',
        `Abre mesmo sem internet. ${'launchQueue' in window && !touch ? 'Para tocar uma música do computador, clique nela com o botão direito e escolha <b>Abrir com → Trilha</b>.' : 'As músicas ficam guardadas neste aparelho.'}`
      );
    if (pwa.installed) return row('Trilha instalada', touch ? 'Abra pelo ícone na tela inicial.' : 'Abra pelo menu Iniciar ou pelo ícone na área de trabalho.');
    if (pwa.prompt)
      return row(
        'Instalar a Trilha',
        `Vira um app com ícone próprio e janela só para a música, que abre mesmo sem internet.${touch ? '' : ' No computador, dá para abrir músicas direto pelo “Abrir com”.'}`,
        `<button class="btn primary" data-act="pwa-install">${icon(touch ? 'download' : 'computer')}Instalar</button>`
      );
    if (ios)
      return row(
        'Pôr na Tela de Início',
        `No Safari, toque em <b>Compartilhar</b> (em alguns aparelhos, ele fica no menu ao lado do endereço) e depois em <b>Adicionar à Tela de Início</b>. O app instalado tem outra biblioteca e não vê as músicas adicionadas nesta aba. Aberto por lá, o ${NAME} pode pausar a música quando a tela bloqueia; no Safari, ela continua tocando.`
      );
    return '';
  }
  function paint(el = document) {
    const sec = el.querySelector && el.querySelector('#desk-set');
    const body = sec && sec.querySelector('#pwa-body');
    if (!body) return;
    body.innerHTML = content();
    const desk = sec.querySelector('#desk-body');
    sec.hidden = !(body.innerHTML || (desk && desk.innerHTML.trim()));
  }
  V.on('settings-mounted', paint);

  /* ---------- iPhone e iPad: instalar antes de adicionar ---------- */
  // Lá, o app da Tela de Início guarda tudo à parte da aba do navegador: quem adiciona na aba e instala depois encontra a
  // biblioteca vazia. Por isso a Trilha explica antes das primeiras músicas; com alguma aqui, a pessoa já escolheu a aba.
  let here = false; // “Adicionar aqui”, nesta visita
  const homeFirst = () => usable && ios && !standalone() && !here && ![...L.tracks.values()].some((t) => t.src !== 'demo');
  // Diz se é para adicionar aqui mesmo. A resposta chega ainda dentro do toque no botão: fora dele, o Safari não abriria a
  // escolha dos arquivos.
  async function askHome() {
    const answer = await UI.dialog({
      title: 'Instale a Trilha antes de adicionar músicas',
      body: `<p>No ${NAME}, o app da Tela de Início não vê as músicas adicionadas nesta aba.</p>
        <ol class="pair-steps">
          <li>Toque em <b>Compartilhar</b>, o quadrado com uma seta para cima, à vista ou no menu ao lado do endereço.</li>
          <li>Escolha <b>Adicionar à Tela de Início</b>.</li>
          <li>Abra a Trilha pelo ícone e adicione as músicas lá.</li>
        </ol>
        <p class="pair-note">Se preferir usar pelo navegador, adicione aqui. Em alguns aparelhos, só nele a música continua com a tela bloqueada.</p>`,
      actions: [
        { label: 'Adicionar aqui', value: 'aqui' },
        { label: 'Vou instalar', value: 'instalar', primary: true },
      ],
    });
    return (here = answer === 'aqui');
  }

  /* ---------- músicas e atalhos vindos do sistema ---------- */
  // Abre as músicas como "Escolher arquivos" (guarda uma cópia) e toca na ordem em que vieram.
  async function openFiles(files) {
    const entries = L.fromFileList(files);
    const { audio } = L.classify(entries);
    const job = await UI.importFlow(entries, { now: true });
    if (!job || job.cancel) return;
    // Dois arquivos na mesma abertura podem ter o mesmo nome e tamanho.
    const ids = [...new Set(audio.map((e) => job.accepted.get(e)).filter(Boolean).map((id) => L.shown(id)))].filter((id) => L.tracks.has(id));
    if (ids.length) P.playContext(ids, 0, null); // não é a coleção inteira, que o Modo CD toca um CD de cada vez
  }
  async function onLaunch(params) {
    if (params.files && params.files.length) {
      const files = [];
      for (const h of params.files) {
        try {
          if (h.kind === 'file') files.push(await h.getFile());
        } catch {}
      }
      const missing = params.files.length - files.length;
      if (missing) UI.toast(files.length ? 'Alguns arquivos não abriram. Selecione de novo os que faltaram.' : 'Não consegui abrir os arquivos. Selecione as músicas de novo.');
      if (!files.length) return;
      // Esta janela estava parada (outra cópia da Trilha tinha a vez, copias.js): toma a vez e abre as
      // músicas depois de recarregar, guardadas até lá.
      if (V.copia && V.copia.dormant) return V.copia.take(() => V.store.put('kv', { k: 'abrir', v: files }, true));
      await openFiles(files);
      return;
    }
    // Atalho do ícone com a janela já aberta: a janela só ganha o foco, então a tela muda aqui.
    if (params.targetURL) {
      const { hash } = new URL(params.targetURL);
      if (/^#parear=/.test(hash)) {
        // O link do QR: quem cuida dele é aparelhos.js. Ao abrir a Trilha por ele, o endereço já trouxe o mesmo código.
        if (!V.devices.hasCode() && !V.devices.joining()) location.hash = hash;
        return;
      }
      const v = hash.slice(1);
      if (UI.TOP.includes(v)) {
        UI.closeDialogs(); // com uma janela aberta, a tela pedida apareceria por baixo dela (2.8.12)
        UI.closeNp();
        UI.go(v, { page: true });
      }
    }
  }
  // Chamado pelo app.js depois de abrir a biblioteca: o que chegou antes espera na fila do navegador.
  async function start() {
    if (!usable) return;
    if ('launchQueue' in window) window.launchQueue.setConsumer((p) => onLaunch(p).catch((e) => console.warn('Trilha: abrir arquivos', e)));
    // Músicas que o sistema mandou enquanto esta janela estava parada (onLaunch, acima).
    const left = await V.store.kv('abrir', null);
    if (!Array.isArray(left)) return;
    await V.store.del('kv', 'abrir');
    if (left.length) openFiles(left).catch((e) => console.warn('Trilha: abrir arquivos', e));
  }

  Object.assign(pwa, { start, install, openFiles, launch: onLaunch, usable, standalone, ios, homeFirst, askHome });
  V.pwa = pwa;
})();
