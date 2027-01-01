/* Trilha · platform.js
 * Integração com a plataforma de artefatos do Claude, quando existe (window.claude):
 *   downloads  salvar o backup em JSON (fora dela: <a download>)
 *   desktop    instalar como app, ícone próprio e controles na barra de menus
 *   claude:export  entrega a lista inteira (não só as linhas desenhadas) ao exportar a página
 *   claude.hot     guarda a tela atual quando a página recarrega numa nova versão
 * Sem a plataforma (arquivo local, outro servidor), tudo isto some sem quebrar nada.
 */
(() => {
  const V = window.V;
  const { u } = V;
  const { $, icon } = u;
  const L = V.lib;
  const P = V.player;
  const UI = V.ui;
  const C = window.claude && typeof window.claude.use === 'function' ? window.claude : null;
  const plat = { downloads: undefined, desktop: undefined, hotData: null };

  /* ---------- downloads ---------- */
  if (C) C.use('downloads').then((d) => (plat.downloads = d), () => (plat.downloads = null));
  const localDate = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  // 'saved' quer dizer salvo mesmo? Só no app e no Claude. Num navegador, é um download pedido.
  const sure = () => !!(V.nativo.on || C);
  async function saveFile(filename, data, type = 'application/json') {
    if (V.nativo.on) return (await V.nativo.save(filename, type, data)) ? 'saved' : 'declined';
    if (!C) {
      const url = URL.createObjectURL(new Blob([data], { type }));
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return 'saved';
    }
    if (!plat.downloads) return 'unavailable';
    try {
      await plat.downloads.save({ filename, data });
      return 'saved';
    } catch (e) {
      return (e && e.code) || 'unavailable';
    }
  }
  async function exportBackup() {
    let json, r;
    try {
      json = await L.exportBackup();
      r = await saveFile(`trilha-backup-${localDate()}.json`, json);
    } catch {
      return UI.toast('Não consegui criar o backup completo. Abra a Trilha de novo e tente outra vez.', { ms: 8000 });
    }
    if (r === 'saved') {
      // O navegador não conta à página se o download aconteceu: ele pode ter sido recusado ou cancelado (2.8.8).
      UI.settings[sure() ? 'backupAt' : 'backupAsked'] = Date.now();
      UI.saveSettings();
      if (UI.route?.v === 'ajustes') UI.refresh();
      return sure() ? UI.toast('Backup salvo') : UI.toast('Backup pedido ao navegador. Confira se ele apareceu nos downloads.', { ms: 8000 });
    }
    if (r === 'declined') return UI.toast('Download cancelado');
    if (r === 'rate_limited') return UI.toast('Já há um download esperando confirmação');
    // Sem downloads neste lugar: oferece copiar o texto.
    UI.dialog({
      title: 'Copiar backup',
      body: `<p>Aqui não dá para baixar arquivos. Copie o backup e cole num arquivo de texto chamado <b>trilha-backup.json</b>.</p>`,
      actions: [{ label: 'Fechar', value: null }, { label: 'Copiar', primary: true, value: 'copy' }],
    }).then(async (v) => {
      if (v !== 'copy') return;
      try {
        await navigator.clipboard.writeText(json);
        UI.toast('Backup copiado');
      } catch {
        UI.toast('O navegador não deixou copiar');
      }
    });
  }
  $('#in-backup').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const r = await L.importBackup(await f.text());
      if (r.arts && V.art) V.art.keepAll(); // baixa as fotos e capas do backup para este aparelho
      if (r.partial) return UI.toast('Parte do backup ficou de fora. Confira o espaço livre e tente restaurar de novo.', { ms: 9000 });
      UI.toast(`Backup restaurado: ${u.plural(r.matched, 'música reconhecida', 'músicas reconhecidas')} de ${u.num(r.total)}, ${u.plural(r.lists, 'playlist', 'playlists')}${r.eq ? ' e as curvas do equalizador' : r.eq === null ? '. Não deu para guardar as curvas do equalizador' : ''}`, { ms: 6000 });
    } catch (err) {
      UI.toast(err && err.message ? err.message : 'Não consegui ler este arquivo.', { ms: 5000 });
    }
  });

  /* ---------- exportar a página (Markdown) ---------- */
  addEventListener('claude:export', (e) => {
    const out = UI.exportFn && UI.exportFn();
    if (out && out.rows && out.rows.length && e.detail && e.detail.setRows) e.detail.setRows(out.sel, out.rows);
  });

  /* ---------- recarga a cada nova versão ---------- */
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) {
    try {
      hot.snapshot(() => ({ route: UI.route ? { v: UI.route.v, id: UI.route.id ?? null } : null, q: UI.q || '', np: !$('#np').hidden, fx: !!(V.fluxo && V.fluxo.on) }));
    } catch {}
  }
  if (hot && hot.ready) {
    try {
      hot.ready((d) => {
        plat.hotData = d || null;
        if (plat.booted) applyHot();
      });
    } catch {}
  }
  function applyHot() {
    const d = plat.hotData;
    plat.hotData = null;
    if (!d || !d.route || UI.touched) return;
    if (d.q) UI.q = d.q;
    $('#q').value = UI.q;
    UI.go({ v: d.route.v, id: d.route.id ?? undefined }, { replace: true, silent: true });
    if (typeof d.fx === 'boolean' && V.fluxo.on !== d.fx) V.fluxo.show(d.fx, { instant: true, restore: false });
    if (d.np) UI.openNp();
  }

  /* ---------- app de desktop ---------- */
  // Ícone do Dock: o mesmo de icons/icon.svg (a onda branca sobre o coral, tools/icones.mjs).
  const WAVE = 'M120 256C166 176 210 176 256 256S346 336 392 256';
  function drawIcon(size = 256) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const k = size / 512;
    g.fillStyle = '#f2555a';
    g.beginPath();
    g.roundRect ? g.roundRect(0, 0, size, size, 112 * k) : g.rect(0, 0, size, size);
    g.fill();
    g.scale(k, k);
    g.strokeStyle = '#fff';
    g.lineWidth = 44;
    g.lineCap = 'round';
    g.stroke(new Path2D(WAVE));
    return c.toDataURL('image/png');
  }
  // Barra de menus: só a onda, em preto (o sistema pinta conforme o tema).
  function trayIcon() {
    const c = document.createElement('canvas');
    c.width = c.height = 36;
    const g = c.getContext('2d');
    g.strokeStyle = '#000';
    g.lineWidth = 3.2;
    g.lineCap = 'round';
    g.stroke(new Path2D('M4.5 18C9 10 13.5 10 18 18s9 8 13.5 0'));
    return c.toDataURL('image/png');
  }
  const trayItems = () => {
    const t = L.tracks.get(P.current);
    return [
      { label: t ? `${t.title} — ${L.artistName(t)}`.slice(0, 80) : 'Nada tocando', enabled: false },
      { type: 'separator' },
      { label: P.isOn() ? 'Pausar' : 'Tocar', click: () => P.toggle() },
      { label: 'Próxima', click: () => P.next() },
      { label: 'Anterior', click: () => P.prev() },
      { type: 'separator' },
      { label: 'Mostrar a Trilha', click: () => plat.desktop.window.show().catch(() => {}) },
    ];
  };
  let trayOn = false;
  async function setTray() {
    const d = plat.desktop;
    const t = L.tracks.get(P.current);
    await d.tray.set({ icon: trayIcon(), toolTip: t ? `${t.title} — ${L.artistName(t)}`.slice(0, 100) : 'Trilha', menu: trayItems() });
    trayOn = true;
  }
  const updateTray = u.throttle(() => trayOn && setTray().catch(() => (trayOn = false)), 800);
  V.on('track', updateTray);
  V.on('state', updateTray);

  async function paintDesk(el) {
    const d = plat.desktop;
    const sec = el && el.querySelector('#desk-set');
    if (!sec || !d) return;
    const body = sec.querySelector('#desk-body');
    if (d.tray) {
      const st = await d.permissions.state('menu-bar').catch(() => 'unavailable');
      if (st === 'unavailable') return;
      sec.hidden = false;
      body.innerHTML = `<div class="set-row"><div><b>Controles na barra de menus</b><p class="d">Mostra a música atual com tocar, pausar e pular, mesmo com a janela escondida.</p></div><button class="sw" role="switch" data-act="tray-toggle" aria-checked="${trayOn}" aria-label="Controles na barra de menus"></button></div>${st === 'denied' ? `<p class="muted">O acesso foi negado. <button class="link" data-act="desk-perms">Abrir permissões</button></p>` : ''}`;
      return;
    }
    const state = d.install ? await d.install.state().catch(() => 'unavailable') : 'unavailable';
    if (state === 'available' || (state === 'installed' && d.install.open)) {
      sec.hidden = false;
      body.innerHTML = `<div class="set-row"><div><b>${state === 'installed' ? 'A Trilha já está instalada' : 'Instalar como app'}</b><p class="d">Uma janela só para a música, com ícone próprio e controles na barra de menus. A biblioteca do app é guardada separadamente da do navegador.</p></div><button class="btn primary" data-act="${state === 'installed' ? 'open-app' : 'install-app'}">${icon('computer')}${state === 'installed' ? 'Abrir o app' : 'Instalar'}</button></div>`;
    }
  }
  V.on('settings-mounted', paintDesk);

  async function initDesktop() {
    if (!C) return;
    const d = await C.use('desktop').catch(() => null);
    plat.desktop = d;
    if (!d) return;
    if (d.app && d.app.dock) d.app.dock.setIcon(drawIcon()).catch(() => {});
    if (d.tray && (await V.store.kv('tray', false))) {
      const st = await d.permissions.state('menu-bar').catch(() => 'unavailable');
      if (st === 'granted') setTray().catch(() => {});
    }
    if (UI.route && UI.route.v === 'ajustes') paintDesk($('#view'));
  }
  async function trayToggle(el) {
    const d = plat.desktop;
    if (!d || !d.tray) return;
    if (trayOn) {
      await d.tray.remove().catch(() => {});
      trayOn = false;
      V.store.setKv('tray', false);
    } else {
      try {
        await setTray();
        V.store.setKv('tray', true);
      } catch (e) {
        UI.toast('Não foi possível pôr a Trilha na barra de menus.');
      }
    }
    el.setAttribute('aria-checked', String(trayOn));
  }
  async function install(open) {
    const d = plat.desktop;
    if (!d || !d.install) return;
    const r = await (open ? d.install.open() : d.install.request()).catch(() => 'failed');
    if (r === 'failed' || r === 'unavailable') UI.toast('Não foi possível ' + (open ? 'abrir' : 'instalar') + ' o app agora.');
  }

  Object.assign(plat, {
    saveFile, sure, exportBackup, initDesktop, trayToggle, install, applyHot,
    perms: () => plat.desktop && plat.desktop.permissions.manage().catch(() => {}),
  });
  V.plat = plat;
})();
