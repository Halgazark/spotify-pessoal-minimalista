/* Trilha · app.js
 * Inicialização, cliques (data-go / data-act), atalhos de teclado e arrastar e soltar.
 */
(() => {
  const V = window.V;
  const { u } = V;
  const { $, icon } = u;
  const L = V.lib;
  const P = V.player;
  const UI = V.ui;
  const TOP = ['inicio', 'busca', 'retrospectiva', 'biblioteca', 'albuns', 'artistas', 'musicas', 'curtidas', 'playlists', 'equalizador', 'ajustes'];
  UI.TOP = TOP;
  // A mensagem de espera e os botões de recuperação ficam no main. Até a biblioteca
  // chegar, as outras partes da janela não podem navegar, importar nem gravar.
  const controls = document.querySelectorAll('#app > :not(#main)');
  for (const el of controls) el.inert = true;

  /* ---------- ações ---------- */
  const listOf = (el) => {
    const l = el.closest('.tl');
    const r = el.closest('[data-k]');
    return l && l._list && r ? { list: l._list, k: +r.dataset.k, id: r.dataset.id } : null;
  };
  // webArt, webCD e webLyr: a busca de fotos, rótulos e letras, ligada (true), recusada (false) ou ainda sem
  // resposta (undefined). layout: a interface que abre com o app, 'classica' ou 'fluxo' (fluxo.js). repeated: a pessoa já
  // soube que há músicas repetidas escondidas. left: o visor do Modo CD mostra o tempo que falta. ruidos: os sons do aparelho.
  // backupAt: quando saiu o último backup (ms); backupAsked: quando o último foi pedido ao navegador, que não diz se baixou.
  const saveSettings = () => {
    const { dynColor, webArt, webCD, webLyr, layout, visual, verso, repeated, left, ruidos, backupAt, backupAsked } = UI.settings;
    return V.store.setKv('settings', { dynColor, webArt, webCD, webLyr, layout, visual: 'cd:' + visual, verso, repeated, left, ruidos, backupAt, backupAsked });
  };
  UI.saveSettings = saveSettings;
  // O aviso da busca de fotos some na hora (a tela redesenha) e o foco, que estava no botão dele,
  // vai para o título.
  function artAnswered() {
    UI.refresh();
    const h = document.querySelector('#view h1');
    if (h) {
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
    }
  }
  function focusSearch() {
    if (V.fluxo.on && !UI.cdPage) return V.fluxo.encarte.find();
    if (UI.mobile.matches) {
      UI.focusSearch = true;
      if (UI.route.v === 'busca') $('#q2') && $('#q2').focus();
      else UI.go('busca');
    } else {
      if (UI.route.v !== 'busca') UI.go('busca', { silent: true });
      $('#q').focus();
      $('#q').select();
    }
  }
  function showKeys() {
    UI.dialog({ title: 'Atalhos de teclado', wide: true, body: UI.keysHTML(), actions: [{ label: 'Fechar', primary: true }] });
  }
  async function grant() {
    // Primeiro todos os pedidos (ainda perto do clique), depois as leituras, uma pasta de cada vez.
    const ok = [];
    for (const r of await L.needsPermission()) if ((await L.rootPermission(r.id, true)) === 'granted') ok.push(r);
    if (ok.length) {
      UI.toast('Acesso liberado');
      if (P.current && !P.isLoaded()) P.retry();
    }
    UI.refresh();
    for (const r of ok) {
      const job = await L.scanRoot(r, UI.askGone).catch(() => null);
      if (job && job.failed) UI.toast(`“${r.name}” · ${u.plural(job.failed, 'arquivo com erro', 'arquivos com erro')}. Tente “Ler de novo” em Ajustes.`, { ms: 7000 });
      if (job && job.cancel) break; // "Parar" vale para as que faltam
    }
  }

  const ACT = {
    // data-i: a música escolhida (na Retrospectiva). Sem ele, quem decide por onde começar é o player.
    play: (el) => (el.dataset.face && UI.ctxOn(el.dataset.ctx) ? P.toggle() : UI.playCtx(el.dataset.ctx, { index: el.dataset.i ? +el.dataset.i : null })),
    'shuffle-all': () => UI.playCtx('songs', { shuffle: true }),
    'play-track': (el) => {
      const ids = UI.searchIds && UI.searchIds.includes(el.dataset.id) ? UI.searchIds : [el.dataset.id];
      P.playContext(ids, ids.indexOf(el.dataset.id), UI.resolve('search').src);
    },
    'row-play': (el) => {
      const h = listOf(el);
      if (h) h.id === P.current ? P.toggle() : h.list.play(h.k); // na que está tocando, é o botão de pausar
    },
    'row-menu': (el) => {
      const h = listOf(el);
      if (h) UI.rowMenu(el, h.id, h.list, h.k);
    },
    like: (el) => UI.like(el.dataset.id),
    'like-current': () => P.current && UI.like(P.current),
    'ctx-menu': (el) => UI.ctxMenu(el, el.dataset.ctx),
    // No Modo CD, são as teclas do aparelho (ruidos.js).
    toggle: (el) => V.ruidos.key(el, () => P.toggle()),
    next: (el, e) => V.ruidos.key(el, () => P.next(true, false, e.timeStamp)),
    prev: (el, e) => V.ruidos.key(el, () => P.prev(false, e.timeStamp)),
    // Só liga e desliga o modo: quem começa a tocar é o botão de tocar.
    'shuffle-toggle': () => P.setShuffle(!P.shuffle),
    'repeat-cycle': () => P.cycleRepeat(),
    mute: () => P.toggleMute(),
    'toggle-queue': () => UI.toggleQueue(),
    'open-np': () => UI.openNp(),
    'open-lyrics': () => UI.openNp('lyrics'),
    'close-np': () => UI.closeNp(),
    'np-tab': (el, e) => {
      UI.npGo(el.dataset.tab);
      if (!e.detail && el.dataset.tab === 'lyrics' && !el.closest('.seg')) ($('#np-panel .ln[tabindex="0"]') || $('#tab-lyrics')).focus({ preventScroll: true });
    },
    'np-menu': (el) => P.current && UI.trackMenu(el, P.current, null, 0, { first: V.devices.progressItems() }),
    'fx-menu': (el) => V.fluxo.menu(el),
    // Interface: Modo CD (fluxo.js) ou Clássica. A escolha fica guardada para a próxima vez.
    'cd-return': () => UI.closeCdPage(),
    fluxo: () => V.fluxo.setLayout('fluxo'),
    layout: (el) => V.fluxo.setLayout(el.dataset.val),
    'details-current': () => P.current && UI.details(L.tracks.get(P.current)),
    'q-play': (el) => P.playAhead(+el.dataset.i),
    'q-remove': (el) => V.ordem.remove(+el.dataset.i),
    'q-menu': (el) => UI.aheadMenu(el, +el.dataset.i),
    'q-clear': () => UI.clearQueue(),
    'q-save': () => UI.saveQueue(),
    'add-current': (el) => UI.addCurrent(el),
    nap: (el) => UI.napMenu(el),
    // Várias músicas selecionadas (a barra #selbar).
    'sel-add': (el) => UI.menu(el, UI.playlistSub(UI.selIds(), UI.selClear)(), 'Adicionar à playlist'),
    'sel-queue': () => (UI.queueMany(UI.selIds()), UI.selClear()),
    'sel-remove': () => {
      const pl = UI.route.v === 'playlist' && UI.route.id;
      if (pl) UI.removeMany(pl, UI.selIds());
    },
    'sel-menu': (el) => UI.selMenu(el),
    'sel-clear': () => UI.selClear(),
    'add-menu': (el) =>
      UI.menu(el, UI.addItems(), 'Adicionar músicas'),
    'add-folder': () => UI.addFolder(),
    'add-files': () => UI.addFiles(),
    'new-playlist': () => UI.newPlaylist(),
    'pl-add': (el) => V.montar.open(el.dataset.id),
    'pl-edit': (el) => V.montar.open(el.dataset.id, 'list'),
    sort: (el) => UI.setSort(el.dataset.key, el.dataset.val),
    keys: showKeys,
    'sort-menu': (el) => UI.menu(el, UI.sortItems(el.dataset.key), 'Ordenar'),
    shelf: (el) => {
      const sh = el.closest('section').querySelector('.shelf');
      if (!sh) return;
      const css = getComputedStyle(sh);
      const page = sh.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) + parseFloat(css.columnGap); // as capas que cabem, inteiras
      sh.scrollBy({ left: +el.dataset.dir * page, behavior: u.glide() });
    },
    'artist-all': () => {
      UI.route.all = !UI.route.all;
      UI.refresh();
    },
    grant,
    rescan: async (el) => {
      const r = L.roots.get(el.dataset.id);
      if (!r) return;
      if ((await L.rootPermission(r.id, true)) !== 'granted') return UI.toast('Sem permissão para ler a pasta.');
      UI.startTask('Lendo a pasta', `“${r.name}”`, `A pasta “${r.name}”`, r.id);
      const job = await L.scanRoot(r, UI.askGone).catch(() => null);
      UI.hideTask();
      UI.toast(job ? `“${r.name}” lida de novo: ${u.plural(job.added, 'nova', 'novas')}${job.removed ? `, ${u.plural(job.removed, 'removida', 'removidas')}` : ''}${job.kept ? `, ${u.plural(job.kept, 'ausente continua', 'ausentes continuam')} na biblioteca` : ''}${job.unread ? `, ${UI.unread(job.unread)}` : ''}${job.failed ? `, ${u.plural(job.failed, 'arquivo com erro', 'arquivos com erro')}` : ''}` : 'Não consegui ler a pasta.');
    },
    unlink: async (el) => {
      const r = L.roots.get(el.dataset.id);
      if (!r) return;
      if (!(await UI.confirmDlg('Desvincular pasta?', `As músicas de “${r.name}” saem da biblioteca. Os arquivos continuam na pasta.`, 'Desvincular', true))) return;
      await L.unlinkRoot(r.id);
      UI.toast('Pasta desvinculada');
      UI.refresh();
    },
    'toggle-rg': (el) => {
      P.setRG(!P.rg);
      el.setAttribute('aria-checked', String(P.rg));
    },
    'toggle-dyn': (el) => {
      UI.settings.dynColor = !UI.settings.dynColor;
      saveSettings();
      UI.applyAccent(L.tracks.get(P.current));
      el.setAttribute('aria-checked', String(UI.settings.dynColor));
    },
    'toggle-ruidos': (el) => {
      V.ruidos.setOn(!UI.settings.ruidos);
      el.setAttribute('aria-checked', String(UI.settings.ruidos));
    },
    'toggle-verso': (el) => {
      UI.settings.verso = !UI.settings.verso;
      saveSettings();
      UI.paintVerso();
      V.verso.paint();
      el.setAttribute('aria-checked', String(UI.settings.verso));
    },
    // Fotos e capas pela internet (artwork.js). setOn avisa a tela ('art'), que se redesenha.
    'toggle-art': (el) => {
      UI.settings.webArt = !V.art.on;
      saveSettings();
      V.art.setOn(UI.settings.webArt);
      el.setAttribute('aria-checked', String(V.art.on));
    },
    'art-yes': () => {
      UI.settings.webArt = true;
      saveSettings();
      V.art.setOn(true);
      artAnswered();
      UI.toast('Buscando fotos e capas. Elas aparecem aos poucos.');
    },
    'art-no': () => {
      UI.settings.webArt = false;
      saveSettings();
      artAnswered();
      UI.toast('Tudo bem. Dá para ligar depois em Ajustes, em “Fotos e rótulos de CD”.', { ms: 5000 });
    },
    'art-again': () => {
      if (V.art.running) return UI.toast('A busca já está em andamento.');
      V.art.run(true);
    },
    'toggle-cd-art': (el) => {
      V.rotulo.web.setOn(!V.rotulo.web.on);
      el.setAttribute('aria-checked', String(V.rotulo.web.on));
    },
    'cd-again': () => V.rotulo.web.again(),
    // Letras pela internet (letras.js): ligar no painel "Letra" ou em Ajustes, e procurar a da música que toca.
    'lyr-on': () => {
      V.letras.setOn(true);
      const panel = $('#np-panel');
      if (panel.offsetParent) panel.focus({ preventScroll: true }); // o botão que tinha o foco sumiu
    },
    'lyr-retry': () => V.letras.retry(),
    'lyr-pick': () => P.current && V.letras.pick(P.current),
    'toggle-lyr': (el) => {
      V.letras.setOn(!V.letras.on);
      el.setAttribute('aria-checked', String(V.letras.on));
      UI.refresh();
    },
    'lyr-again': () => (V.letras.running ? UI.toast('A busca já está em andamento.') : V.letras.run(true)),
    'share-clip': () => V.trecho.open(L.tracks.get(P.current)),
    'my-videos': () => V.trecho.videos(),
    export: () => V.plat.exportBackup(),
    'import-backup': () => $('#in-backup').click(),
    repeated: () => UI.repeated(),
    'remove-demo': async () => {
      const n = await L.removeDemo();
      UI.toast(u.plural(n, 'exemplo removido', 'exemplos removidos'));
    },
    'restore-demo': async () => {
      const at = UI.route?.v;
      await V.demo.install();
      UI.toast('Músicas de exemplo de volta');
      if (UI.route?.v === at) UI.go('inicio'); // demora um pouco: quem já foi para outra tela fica nela
    },
    'retro-period': (el) => UI.retroPeriod(el.dataset.id),
    'retro-save': () => UI.retroSave(),
    'viz-table': (el) => UI.vizTable(el),
    'clear-listening': async () => {
      const where = V.devices.paired() ? ', aqui e nos aparelhos conectados' : '';
      if (!(await UI.confirmDlg('Apagar o histórico de escuta?', `A retrospectiva, as contagens de plays e as tocadas recentemente voltam a zero${where}. Suas músicas, curtidas e playlists continuam. Não dá para desfazer.`, 'Apagar histórico', true))) return;
      try {
        await L.clearListening();
      } catch {
        return UI.toast('Não consegui apagar o histórico. Tente de novo.');
      }
      UI.toast('Histórico de escuta apagado');
    },
    'clear-all': async () => {
      const devs = V.devices.paired() ? ' Os aparelhos conectados são desconectados e ficam com o que já receberam.' : '';
      if (!(await UI.confirmDlg('Limpar a biblioteca?', `Apaga músicas, capas, playlists, curtidas e histórico guardados neste aparelho.${devs} Os arquivos originais e os vídeos guardados continuam. Não dá para desfazer.`, 'Limpar tudo', true))) return;
      P.pause();
      try {
        await L.clearAll();
      } catch {
        return UI.toast('Não consegui limpar a biblioteca. Confira as músicas e tente de novo.');
      }
      UI.toast('Biblioteca limpa');
      UI.go('inicio', { replace: true, force: true });
    },
    'cancel-import': () => L.importing && (L.importing.cancel = true),
    'tray-toggle': (el) => V.plat.trayToggle(el),
    'install-app': () => V.plat.install(false),
    'open-app': () => V.plat.install(true),
    'desk-perms': () => V.plat.perms(),
    'pwa-install': () => V.pwa.install(),
    // Equalizador (equalizador-tela.js): o que fazer vem em data-key, e com o quê, em data-val.
    eq: (el) => V.eqTela.act(el),
    // Aparelhos conectados (aparelhos.js).
    'sync-invite': () => V.devices.invite(),
    'sync-scan': () => V.devices.scan(),
    'sync-lan': (el) => V.devices.allowLan(el.dataset.id),
    'sync-camera': (el) => V.devices.allowCamera(el.dataset.id),
    'sync-help': (el) => V.devices.help(el.dataset.id),
    'sync-details': (el) => V.devices.copyDetails(el.dataset.id),
    'sync-now': (el) => V.devices.syncNow(el.dataset.id),
    'sync-unpair': (el) => V.devices.unpair(el.dataset.id),
    'sync-rule': (el) => V.devices.setRule(el.dataset.id, el.dataset.val),
    'sync-forget': () => V.devices.forget(),
    'sync-progress': () => V.devices.progress(),
    'sync-stop': (el) => V.devices.stop(el.dataset.id),
  };

  // Enter segurado num botão clica nele sem parar: Próxima e Anterior andam uma música só.
  document.addEventListener('keydown', (e) => e.repeat && e.key === 'Enter' && e.target.closest?.('[data-act="next"], [data-act="prev"]') && e.preventDefault(), true);
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act],[data-go]');
    if (!el || el.disabled) return;
    if (el.dataset.go) {
      e.preventDefault();
      UI.touched = true;
      if (el.closest('.set-list') && el.dataset.id && UI.setPart(el.dataset.id)) return;
      return UI.go({ v: el.dataset.go, id: el.dataset.id }, { from: el });
    }
    const fn = ACT[el.dataset.act];
    if (fn) {
      e.preventDefault();
      UI.touched = true;
      fn(el, e);
    }
  });
  document.addEventListener('contextmenu', (e) => {
    if (UI.FINE && P.current && e.target.closest('.bar-now')) return e.preventDefault(), UI.trackMenu({ x: e.clientX, y: e.clientY }, P.current); // a música que toca, na barra
    const m = e.target.closest('[data-menu]');
    if (!m || !m.dataset.menu || e.target.closest('.tl')) return;
    e.preventDefault();
    UI.ctxMenu({ x: e.clientX, y: e.clientY }, m.dataset.menu);
  });
  $('#back').addEventListener('click', () => UI.step(-1));
  $('#fwd').addEventListener('click', () => UI.step(1));
  const q = $('#q');
  q.addEventListener('input', () => UI.setQuery(q.value));
  // Um clique no campo já mostra os gêneros e as décadas, ou o que a busca tinha achado.
  q.addEventListener('click', () => UI.route.v !== 'busca' && UI.go('busca', { silent: true }));
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && UI.route.v !== 'busca') UI.setQuery(q.value);
    if (e.key === 'Escape' && q.value) (e.preventDefault(), e.stopPropagation(), UI.setQuery(''));
  });
  addEventListener('hashchange', () => {
    // O aviso chega depois da troca. Com duas telas abertas quase juntas (dois Voltar seguidos), o primeiro
    // já encontra o endereço da segunda: por isso vale comparar com o que a tela atual pede, e não lembrar
    // qual foi a última troca feita pelo próprio app.
    const h = location.hash.slice(1);
    if (!V.plat.booted || !TOP.includes(h) || (UI.route && h === UI.hashName())) return;
    UI.closeDialogs(); // um atalho do Android ("Curtidas"), com uma janela aberta: a tela pedida apareceria por baixo dela
    UI.go(h);
  });

  /* ---------- teclado ---------- */
  // Espaço num botão: quem chegou a ele pelo teclado aperta o botão; quem clicou nele com o mouse quer pausar, e não pular
  // mais uma música ou descurtir. Vale a última coisa usada quando o foco chegou ali.
  let keys = true;
  let viaKeys = true;
  document.addEventListener('pointerdown', () => (keys = viaKeys = false), true);
  document.addEventListener('keydown', () => (keys = true), true);
  document.addEventListener('focusin', () => (viaKeys = keys), true);
  document.addEventListener('keydown', (e) => {
    if (!V.plat.booted || e.defaultPrevented) return;
    const t = e.target;
    const k = e.key;
    if (k === 'Escape') {
      if (document.querySelector('.menu, .scrim')) return;
      const shut = UI.cdPage ? UI.goBack : V.fluxo.on ? () => V.fluxo.back() || V.fluxo.show(false) : !$('#np').hidden ? UI.npUp : !$('#selbar').hidden ? UI.selClear : !$('#queue').hidden ? () => UI.toggleQueue(false) : null;
      if (!shut) return;
      e.preventDefault(); // no Android, o Esc de um teclado também vale como Voltar: aqui já foi tratado
      shut();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k.toLowerCase() === 'k') {
      e.preventDefault();
      if (!document.querySelector('.scrim')) focusSearch(); // com uma janela aberta, a busca está por baixo dela
      return;
    }
    // <a data-go> sem href (artistas na barra e no tocando agora, playlists da barra lateral): o
    // navegador não transforma o Enter em clique nesses links, então o clique vem daqui.
    if (k === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && t.matches && t.matches('a[data-go]:not([href])')) return e.preventDefault(), t.click();
    // Abas (Tocando agora, equalizador, montar playlist): com o foco do teclado numa delas, as setas vão para a vizinha. Quem
    // clicou na aba com o mouse continua a mexer na música com elas.
    const tab = viaKeys && t.closest && t.closest('[role="tab"]');
    if (tab && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && /^(Arrow(Left|Right)|Home|End)$/.test(k)) {
      const all = [...tab.parentElement.querySelectorAll('[role="tab"]')];
      const at = all.indexOf(tab) + (k === 'ArrowRight') - (k === 'ArrowLeft');
      const to = k === 'Home' ? all[0] : k === 'End' ? all[all.length - 1] : all[(at + all.length) % all.length];
      e.preventDefault();
      to.click();
      return to.focus();
    }
    if (u.isTyping(t) || document.querySelector('.scrim')) return;
    if (e.altKey && (k === 'ArrowLeft' || k === 'ArrowRight')) return V.fluxo.on && !UI.cdPage ? undefined : (e.preventDefault(), UI.step(k === 'ArrowLeft' ? -1 : 1));
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const shelf = t.closest && t.closest('.shelf');
    if (shelf && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      const cards = [...shelf.children];
      const i = cards.findIndex((c) => c.contains(t));
      const n = cards[i + (k === 'ArrowLeft' ? -1 : 1)];
      if (n) {
        e.preventDefault();
        n.querySelector('.c-link').focus({ preventScroll: true });
        n.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
      return;
    }
    // Num controle deslizante (a barra da música, o volume), as setas são dele, e o resto continua valendo: quem clica na
    // barra e aperta espaço quer pausar.
    const own = t.closest && t.closest('.menu, input, select, textarea');
    if (own && !(own.type === 'range' && !/^(Arrow|Page|Home|End)/.test(k))) return;
    if (k === ' ') {
      if (viaKeys && t.closest('button, a, summary, [role="switch"], [role="tab"]')) return;
      e.preventDefault();
      document.addEventListener('keyup', (x) => x.preventDefault(), { capture: true, once: true }); // há navegador que clica ao soltar
      if (!e.repeat) P.toggle();
      return;
    }
    if (e.repeat && !k.startsWith('Arrow')) return; // segurar F ou V não fica abrindo e fechando
    switch (k) {
      case 'ArrowLeft':
      case 'ArrowRight':
        e.preventDefault();
        if (e.shiftKey) e.repeat || (k === 'ArrowLeft' ? P.prev() : P.next()); // segurada, anda uma só
        else P.seek(P.time() + (k === 'ArrowLeft' ? -5 : 5));
        break;
      case 'ArrowUp':
      case 'ArrowDown':
        if (!e.shiftKey) return;
        e.preventDefault();
        P.setVolume((P.muted ? 0 : P.volume) + (k === 'ArrowUp' ? 0.05 : -0.05));
        break;
      default:
        switch (k.toLowerCase()) {
          case 'm': P.toggleMute(); break;
          case 's': P.setShuffle(!P.shuffle); UI.toast(P.shuffle ? 'Aleatório ligado' : 'Aleatório desligado', { key: 'aleatorio' }); break;
          case 'r': P.cycleRepeat(); UI.toast({ off: 'Repetir desligado', all: 'Repetindo tudo', one: 'Repetindo esta música' }[P.repeat], { key: 'repetir' }); break;
          case 'l': if (P.current) UI.like(P.current); break;
          case 'a': {
            // O menu abre junto do + da música que toca: o da tela que está na frente.
            const b = (V.fluxo.on && !UI.cdPage ? ['#fx-add', '#fx-menu'] : [$('#np').hidden ? '#bar-add' : '#np-add', '#bar-title', '#bar']).map((s) => $(s)).find((x) => x && x.offsetParent);
            e.preventDefault();
            UI.addCurrent(b || { x: innerWidth / 2, y: innerHeight / 2 });
            break;
          }
          case 'n': e.preventDefault(); UI.newPlaylist(); break;
          case 'e': V.eqTela.toggle(); break;
          case 'q':
            // Com o Modo CD ou a tela cheia na frente, a fila aparece dentro deles (o painel da Clássica fica por baixo).
            if (V.fluxo.on && !UI.cdPage) V.fluxo.ahead(true);
            else if (!$('#np').hidden) UI.openNp('queue'), $('#tab-queue').focus();
            else UI.toggleQueue();
            break;
          case 'f': V.fluxo.on ? V.fluxo.screen() : $('#np').hidden ? UI.openNp() : UI.closeNp(); break;
          case 'v': V.fluxo.setLayout(V.fluxo.on ? 'classica' : 'fluxo'); break;
          case '/': e.preventDefault(); focusSearch(); break;
          case '?': showKeys(); break;
          default: return;
        }
    }
  });

  /* ---------- arrastar e soltar arquivos ---------- */
  let depth = 0;
  const hasFiles = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', (e) => {
    if (!V.plat.booted || !hasFiles(e)) return;
    depth++;
    $('#drop').hidden = false;
  });
  addEventListener('dragover', (e) => {
    if (hasFiles(e)) e.preventDefault();
  });
  addEventListener('dragleave', (e) => {
    if (!hasFiles(e)) return;
    if (--depth <= 0) {
      depth = 0;
      $('#drop').hidden = true;
    }
  });
  addEventListener('drop', async (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    $('#drop').hidden = true;
    if (!V.plat.booted || V.copia?.mute) return;
    const entries = await L.fromDrop(e.dataTransfer);
    UI.importFlow(entries);
  });

  /* ---------- início ---------- */
  async function readLibrary() {
    const settings = await V.store.kv('settings', {}, true) || {};
    UI.settings.dynColor = settings.dynColor !== false;
    for (const k of ['webArt', 'webCD', 'webLyr']) UI.settings[k] = typeof settings[k] === 'boolean' ? settings[k] : undefined;
    UI.settings.layout = settings.layout === 'fluxo' ? 'fluxo' : 'classica';
    // As preferências antigas entram na coleção. Só os estilos escolhidos a partir dos CDs são gravados com cd:.
    UI.settings.visual = ['cd:tocando', 'cd:pulso'].includes(settings.visual) ? 'tocando' : 'encarte';
    UI.settings.verso = settings.verso !== false;
    UI.settings.repeated = settings.repeated === true;
    UI.settings.left = settings.left === true;
    UI.settings.ruidos = settings.ruidos === true;
    for (const k of ['backupAt', 'backupAsked']) UI.settings[k] = settings[k] > 0 ? settings[k] : undefined;
    UI.settings.sorts = (await V.store.kv('sorts', {}, true)) || {};
    await L.load();
    V.art.init(UI.settings.webArt === true); // antes da primeira tela: as fotos achadas só valem com a busca ligada
    V.letras.init(UI.settings.webLyr === true);
    V.rotulo.web.on = V.art.available && UI.settings.webCD === true;
    if (!L.tracks.size && !(await V.store.kv('demoDone', false, true))) await V.demo.install().catch((e) => console.warn('Trilha: exemplos', e));
    await V.eq.load(); // antes do player: a música restaurada já aparece com a curva dela
    await P.restore();
  }
  async function boot() {
    // Na primeira visita depois de uma atualização, quem entrega a página ainda
    // pode ser o serviço antigo. Não abra o banco com módulos incompatíveis.
    if (V.versao !== $('meta[name="versao"]').content || !V.store.atomicMedia || !L.undoPlaylist ||
        !V.fluxo?.relabel || !V.passagens?.spots || !V.cd?.prepare || !UI.stray)
      throw Object.assign(new Error('A atualização chegou incompleta. Confira a conexão e recarregue. Suas músicas continuam guardadas.'), { code: 'atualizacao' });
    // Uma Trilha ativa por aparelho (copias.js): com outra cópia aberta e ocupada, espera aqui, antes de
    // ler a biblioteca, até a pessoa escolher "Usar aqui" ou a outra parar.
    if (V.copia) await V.copia.claim();
    // Num aparelho ocupado, o banco pode demorar vários segundos: o logo sozinho pareceria travado.
    const slow = setTimeout(() => {
      const b = $('#view .booting');
      if (b) b.insertAdjacentHTML('beforeend', '<p>Abrindo a sua biblioteca. Este aparelho está demorando mais que o normal…</p>');
    }, 3500);
    try {
      await V.store.init();
      await readLibrary();
    } finally {
      clearTimeout(slow);
    }
    for (const el of controls) el.inert = false;
    UI.paintSidePlaylists();
    UI.paintTrack(L.tracks.get(P.current) || null);
    UI.paintState();
    UI.paintMode();
    UI.paintVolume();
    const h = location.hash.slice(1);
    UI.go(TOP.includes(h) ? h : 'inicio', { replace: true, silent: true, force: true });
    // Fluxo escolhido em Ajustes abre na frente; um atalho para uma tela (#busca, #curtidas) abre a tela.
    // Ao recarregar a página, vale o que estava aberto nesta aba (fluxo.js guarda no sessionStorage).
    let fxWas = null;
    try {
      fxWas = sessionStorage.getItem('trilha:fluxo');
    } catch {}
    if (UI.settings.layout === 'fluxo' && (fxWas ? fxWas === '1' : !h || h === 'inicio')) V.fluxo.show(true, { instant: true });
    V.plat.booted = true;
    V.plat.applyHot();
    V.plat.initDesktop();
    V.pwa.start();
    V.art.start();
    V.letras.start();
    V.rotulo.web.start();
    V.repetidas.start(); // confere as cópias idênticas, com calma, e apaga as que sobram
    setTimeout(L.checkFiles, 4000); // os arquivos que entraram e ainda não foram conferidos (library.js)
    V.devices.start(); // aparelhos conectados; e o link do QR, se a Trilha abriu por ele
    // Com o disco quase cheio, o navegador apaga os dados de quem não pediu proteção, e só atende ao pedido de um app
    // instalado ou de um site muito usado: a Trilha pede a cada abertura, até conseguir. Com uma pasta vinculada, são as
    // playlists, as curtidas, as capas e o histórico. O Firefox pergunta à pessoa: lá, só ao adicionar músicas.
    if (!/Firefox/.test(navigator.userAgent) && [...L.tracks.values()].some((t) => t.src !== 'demo')) V.store.persist();
    if (P.raised) UI.toast('O volume da Trilha foi de 80% para 100%: agora o som sai igual ao do arquivo.', { ms: 8000 });
    if (!V.store.persistent) UI.toast('Este navegador não deixa guardar dados aqui: a biblioteca dura até fechar a página.', { ms: 7000 });
    document.documentElement.classList.add('ready');
  }
  boot().catch((e) => {
    if (e?.code !== 'atualizacao') console.error(e);
    const lib = !!e && e.code === 'biblioteca';
    $('#view').innerHTML = `<div class="view"><div class="empty">${icon('info')}<h2>${lib ? 'A biblioteca não abriu' : 'Algo deu errado ao abrir a Trilha'}</h2><p>${u.esc(e && e.message ? e.message : String(e))}</p><button class="btn${lib ? ' primary' : ''}" id="reload">${lib ? 'Tentar de novo' : 'Recarregar'}</button>${lib ? '<button class="link" id="skip">Abrir sem ela, só por agora</button>' : ''}</div></div>`;
    const b = $('#reload');
    if (b) b.addEventListener('click', () => location.reload());
    const s = $('#skip');
    if (s) s.addEventListener('click', () => (V.store.skip(), location.reload()));
  });
})();
