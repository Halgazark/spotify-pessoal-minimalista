/* Vitrola · platform.js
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
  const { $, esc, icon } = u;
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
  async function saveFile(filename, data) {
    if (!C) {
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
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
    const json = await L.exportBackup();
    const r = await saveFile(`vitrola-backup-${localDate()}.json`, json);
    if (r === 'saved') return UI.toast('Backup salvo');
    if (r === 'declined') return UI.toast('Download cancelado');
    if (r === 'rate_limited') return UI.toast('Já há um download esperando confirmação');
    // Sem downloads neste lugar: oferece copiar o texto.
    UI.dialog({
      title: 'Copiar backup',
      body: `<p>Aqui não dá para baixar arquivos. Copie o backup e cole num arquivo de texto chamado <b>vitrola-backup.json</b>.</p>`,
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
      UI.toast(`Backup restaurado: ${u.plural(r.matched, 'música reconhecida', 'músicas reconhecidas')} de ${u.num(r.total)}, ${u.plural(r.lists, 'playlist', 'playlists')}`, { ms: 6000 });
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
      hot.snapshot(() => ({ route: UI.route ? { v: UI.route.v, id: UI.route.id ?? null } : null, q: UI.q || '', np: !$('#np').hidden }));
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
    if (d.np) UI.openNp();
  }

  /* ---------- app de desktop ---------- */
  function drawIcon(size = 256) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const s = size;
    const r = s * 0.22;
    g.fillStyle = '#141416';
    g.beginPath();
    g.roundRect ? g.roundRect(0, 0, s, s, r) : g.rect(0, 0, s, s);
    g.fill();
    const cx = s / 2;
    const R = s * 0.4;
    g.fillStyle = '#1d1d21';
    g.beginPath();
    g.arc(cx, cx, R, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.07)';
    g.lineWidth = s * 0.006;
    for (let k = R * 0.42; k < R; k += s * 0.022) {
      g.beginPath();
      g.arc(cx, cx, k, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = '#f2555a';
    g.beginPath();
    g.arc(cx, cx, R * 0.36, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#141416';
    g.beginPath();
    g.arc(cx, cx, R * 0.06, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.22)';
    g.lineWidth = s * 0.03;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(cx, cx, R * 0.78, -2.3, -1.6);
    g.stroke();
    return c.toDataURL('image/png');
  }
  function trayIcon() {
    const c = document.createElement('canvas');
    c.width = c.height = 36;
    const g = c.getContext('2d');
    g.strokeStyle = '#000';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(18, 18, 14, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#000';
    g.beginPath();
    g.arc(18, 18, 5, 0, Math.PI * 2);
    g.fill();
    return c.toDataURL('image/png');
  }
  const trayItems = () => {
    const t = L.tracks.get(P.current);
    return [
      { label: t ? `${t.title} — ${L.artistName(t)}`.slice(0, 80) : 'Nada tocando', enabled: false },
      { type: 'separator' },
      { label: P.isPlaying() ? 'Pausar' : 'Tocar', click: () => P.toggle() },
      { label: 'Próxima', click: () => P.next() },
      { label: 'Anterior', click: () => P.prev() },
      { type: 'separator' },
      { label: 'Mostrar o Vitrola', click: () => plat.desktop.window.show().catch(() => {}) },
    ];
  };
  let trayOn = false;
  async function setTray() {
    const d = plat.desktop;
    const t = L.tracks.get(P.current);
    await d.tray.set({ icon: trayIcon(), toolTip: t ? `${t.title} — ${L.artistName(t)}`.slice(0, 100) : 'Vitrola', menu: trayItems() });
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
      body.innerHTML = `<div class="set-row"><div><b>${state === 'installed' ? 'O Vitrola já está instalado' : 'Instalar como app'}</b><p class="d">Uma janela só para a música, com ícone próprio e controles na barra de menus. A biblioteca do app é guardada separadamente da do navegador.</p></div><button class="btn primary" data-act="${state === 'installed' ? 'open-app' : 'install-app'}">${icon('computer')}${state === 'installed' ? 'Abrir o app' : 'Instalar'}</button></div>`;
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
        UI.toast('Não foi possível pôr o Vitrola na barra de menus.');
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
    saveFile, exportBackup, initDesktop, trayToggle, install, applyHot,
    perms: () => plat.desktop && plat.desktop.permissions.manage().catch(() => {}),
  });
  V.plat = plat;
})();
