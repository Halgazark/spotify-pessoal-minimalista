/* Trilha · aparelhos.js
 * As telas dos aparelhos conectados (o motor fica em sync.js):
 *   - Ajustes → Seus aparelhos: "Conectar um celular" (QR code), a lista dos aparelhos pareados com
 *     o estado de cada um, o que trazer de lá, "Sincronizar agora" e "Desconectar";
 *   - o link do QR (#parear=…): o segredo sai do endereço na hora, a Trilha pergunta e conecta;
 *   - a pergunta "Quais músicas trazer?", o progresso no canto (como numa importação) e os avisos.
 * Fora de uma página https (ou dentro do artefato do Claude), a seção explica onde funciona.
 */
(() => {
  const V = window.V;
  const { u } = V;
  const { esc, icon } = u;
  const L = V.lib;
  const UI = V.ui;
  const S = V.sync;

  const SITE = 'https://halgazark.github.io/spotify-pessoal-minimalista/';
  const coarse = matchMedia('(pointer: coarse)'); // celular ou tablet
  const RULES = [
    ['tudo', 'Todas'],
    ['curtidas', 'Curtidas e playlists'],
    ['nada', 'Nenhuma'],
  ];
  const WHY = {
    artefato: `Dentro do Claude, a Trilha não conecta aparelhos. Abra pelo site, <a href="${SITE}" target="_blank" rel="noopener">halgazark.github.io/spotify-pessoal-minimalista</a>, e adicione suas músicas lá.`,
    inseguro: `Para conectar aparelhos, abra a Trilha por um endereço seguro (https), como o do site: <a href="${SITE}" target="_blank" rel="noopener">halgazark.github.io/spotify-pessoal-minimalista</a>.`,
    navegador: 'Este navegador não tem o que a conexão entre aparelhos precisa. Use o Chrome, o Edge, o Firefox ou o Safari atualizados.',
  };
  const isPhone = (name) => /celular|tablet|iphone|ipad/i.test(name || '');

  /* ---------- textos ---------- */
  const hm = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  function ago(t) {
    const d = Date.now() - t;
    if (d < 60000) return 'agora há pouco';
    if (d < 3600000) return `há ${Math.floor(d / 60000)} min`;
    const day = new Date(t);
    const now = new Date();
    if (day.toDateString() === now.toDateString()) return `hoje às ${hm(day)}`;
    now.setDate(now.getDate() - 1);
    if (day.toDateString() === now.toDateString()) return `ontem às ${hm(day)}`;
    return `em ${day.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}`;
  }
  const songs = (n) => u.plural(n, 'música', 'músicas');
  // Em andamento: recebendo (até terminar o que pediu) ou enviando (até mandar o que o outro pediu).
  const receiving = (v) => !!v && v.recv.total > 0 && !v.myDone;
  const sending = (v) => !!v && v.sent.total > 0 && v.sent.n < v.sent.total;
  function frac(v) {
    if (receiving(v)) return v.recv.totalBytes ? v.recv.bytes / v.recv.totalBytes : v.recv.n / v.recv.total;
    if (sending(v)) return v.sent.totalBytes ? v.sent.bytes / v.sent.totalBytes : v.sent.n / v.sent.total;
    return null;
  }
  // Desde quando cada par está sem nenhum servidor ligado (para não dizer "Ligando…" para sempre).
  const offSince = new Map();
  function serversText(p) {
    if (navigator.onLine === false) return 'Sem internet';
    if (!offSince.has(p.id)) offSince.set(p.id, Date.now());
    return Date.now() - offSince.get(p.id) > 15000 ? 'Os servidores de conexão não respondem' : 'Ligando aos servidores…';
  }
  function statusText(p) {
    if (p.relays) offSince.delete(p.id);
    const v = p.session;
    if (v) {
      if (v.asking) return 'Esperando você escolher o que trazer';
      if (receiving(v)) return `Recebendo ${u.num(v.recv.n)} de ${songs(v.recv.total)} · ${u.fmtBytes(v.recv.bytes)} de ${u.fmtBytes(v.recv.totalBytes)}`;
      if (sending(v)) return `Enviando ${u.num(v.sent.n)} de ${songs(v.sent.total)}`;
      return v.phase === 'conectando' ? 'Conectando direto…' : 'Sincronizando…';
    }
    const parts = [];
    if (p.paused) parts.push('Pausado aqui até você tocar em “Sincronizar agora”');
    else if (p.held) parts.push(`Pausado no ${p.name}`);
    else if (p.online) parts.push('Aberto agora');
    else if (!p.relays) parts.push(serversText(p));
    else parts.push(p.seen ? `Visto ${ago(p.seen)}` : 'Ainda não apareceu');
    if (p.synced) parts.push(`sincronizado ${ago(p.synced)}`);
    return parts.join(' · ');
  }
  function fromText(p) {
    let n = 0;
    for (const t of L.tracks.values()) if (t.from === p.id) n++;
    return n ? `${u.plural(n, 'música veio', 'músicas vieram')} de lá` : '';
  }
  function warnText(p) {
    if (p.session) return '';
    if (p.fail && p.fail.why === 'sem conexão direta') return 'Da última vez, não deu para conectar direto. Os dois precisam estar abertos, de preferência no mesmo Wi-Fi.';
    const st = p.stats;
    if (!st) return '';
    const out = [];
    if (st.cellular) out.push('As músicas esperam o celular estar num Wi-Fi.');
    if (st.full) out.push(`${u.plural(st.full, 'música não coube', 'músicas não couberam')} no espaço livre deste aparelho.`);
    if (st.perm) out.push(`${u.plural(st.perm, 'música esperando', 'músicas esperando')} a permissão da pasta no ${p.name}.`);
    return out.join(' ');
  }

  /* ---------- Ajustes → Seus aparelhos ---------- */
  function row(p) {
    const id = esc(p.id);
    const f = frac(p.session);
    return `<div class="dev" data-dev="${id}">${icon(isPhone(p.name) ? 'phone' : 'computer')}
      <div class="dev-t"><b>${esc(p.name)}</b><p class="muted" data-dev-st>${esc(statusText(p))}</p><p class="muted" data-dev-n>${esc(fromText(p))}</p><div class="meter" data-dev-m role="progressbar" aria-label="Progresso" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${f == null ? 0 : Math.round(f * 100)}"${f == null ? ' hidden' : ''}><i style="width:${f == null ? 0 : (f * 100).toFixed(1)}%"></i></div><p class="dev-warn" data-dev-w>${esc(warnText(p))}</p></div>
      <div class="dev-acts"><button class="btn sm" data-act="sync-now" data-id="${id}">${icon('refresh')}Sincronizar agora</button><button class="btn sm ghost danger" data-act="sync-unpair" data-id="${id}">Desconectar</button></div>
      <div class="dev-rule" role="group" aria-label="Músicas que vêm do ${esc(p.name)}"><span>Trazer músicas de lá</span>${RULES.map(([v, label]) => `<button class="chip" data-act="sync-rule" data-id="${id}" data-val="${v}" aria-pressed="${p.rule === v}">${label}</button>`).join('')}</div>
    </div>`;
  }
  function body() {
    if (!S.available) return `<p class="muted">${WHY[S.why] || WHY.navegador}</p>`;
    const list = S.ready ? S.list() : [];
    const phone = coarse.matches;
    let h = '';
    if (!list.length) {
      h += `<p class="muted sync-intro">${phone ? 'Tenha neste celular as mesmas músicas do seu computador' : 'Tenha no celular as mesmas músicas daqui'}, com as mesmas curtidas, playlists, contagens de plays e Retrospectiva.</p>`;
      h += phone
        ? `<div class="note">${icon('computer')}<p><strong>Comece pelo computador</strong>Abra a Trilha nele pelo site, vá em Ajustes → Seus aparelhos e toque em “Conectar um celular”. Depois, aponte a câmera deste celular para o código.</p></div><div class="row sync-more"><button class="btn" data-act="sync-invite">${icon('phone')}Mostrar código daqui</button></div>`
        : `<div class="row"><button class="btn primary" data-act="sync-invite">${icon('phone')}Conectar um celular</button></div>`;
    } else {
      h += `<div class="devs">${list.map(row).join('')}</div><div class="row sync-more"><button class="btn" data-act="sync-invite">${icon('plus')}Conectar outro aparelho</button></div>`;
    }
    const ex = S.ready ? S.excluded() : 0;
    if (ex) h += `<div class="set-row"><div><b>${u.plural(ex, 'música apagada aqui', 'músicas apagadas aqui')}</b><p class="d">Vieram de outro aparelho e você apagou daqui, então não voltam sozinhas.</p></div><button class="btn" data-act="sync-forget">Receber de novo</button></div>`;
    h += `<p class="muted sync-how">As músicas vão direto de um aparelho para o outro, com os dois abertos, de preferência no mesmo Wi-Fi. Curtidas, playlists e escutas passam cifradas por servidores públicos da rede Nostr, que não conseguem ler nada: assim chegam mesmo que o outro aparelho esteja desligado.</p>`;
    return h;
  }
  // O que muda a estrutura da seção (o resto se atualiza no lugar, sem tirar o foco de ninguém).
  const sig = () => [S.available, S.ready, coarse.matches, S.ready ? S.excluded() : 0, ...S.pairs.map((p) => p.id + ':' + p.peer.name)].join('|');
  const section = () => `<section id="sync-set"><h2>Seus aparelhos</h2><div id="sync-body" data-sig="${esc(sig())}">${body()}</div></section>`;
  const setText = (el, text) => el && el.textContent !== text && (el.textContent = text);
  function repaint() {
    const el = document.getElementById('sync-body');
    if (!el) return;
    const s = sig();
    if (el.dataset.sig !== s) {
      const a = document.activeElement;
      const key = a && el.contains(a) && a.dataset.act ? `[data-act="${a.dataset.act}"]${a.dataset.id ? `[data-id="${CSS.escape(a.dataset.id)}"]` : ''}${a.dataset.val ? `[data-val="${a.dataset.val}"]` : ''}` : null;
      el.innerHTML = body();
      el.dataset.sig = s;
      const b = key && el.querySelector(key);
      if (b) b.focus({ preventScroll: true });
      return;
    }
    if (!S.ready) return;
    for (const p of S.list()) {
      const r = el.querySelector(`[data-dev="${CSS.escape(p.id)}"]`);
      if (!r) continue;
      setText(r.querySelector('[data-dev-st]'), statusText(p));
      setText(r.querySelector('[data-dev-n]'), fromText(p));
      setText(r.querySelector('[data-dev-w]'), warnText(p));
      const f = frac(p.session);
      const m = r.querySelector('[data-dev-m]');
      m.hidden = f == null;
      if (f != null) {
        m.firstElementChild.style.width = (f * 100).toFixed(1) + '%';
        m.setAttribute('aria-valuenow', String(Math.round(f * 100)));
      }
      for (const c of r.querySelectorAll('[data-act="sync-rule"]')) c.setAttribute('aria-pressed', String(c.dataset.val === p.rule));
    }
  }
  V.on('sync', repaint);
  setInterval(repaint, 30000); // "visto há 5 min"
  addEventListener('online', repaint);
  addEventListener('offline', repaint);

  /* ---------- progresso no canto ---------- */
  let taskFor = null; // par cujo envio aparece no canto (#task)
  function paintTask(p) {
    if (L.importing) return; // a importação usa o mesmo canto
    const v = p.session;
    if (receiving(v)) UI.showTask(`Recebendo do ${p.name}`, `${u.num(v.recv.n)} de ${songs(v.recv.total)} · ${u.fmtBytes(v.recv.bytes)} de ${u.fmtBytes(v.recv.totalBytes)}`, frac(v), 'sync-stop', p.id);
    else if (sending(v)) UI.showTask(`Enviando para o ${p.name}`, `${u.num(v.sent.n)} de ${songs(v.sent.total)} · deixe a Trilha aberta`, frac(v), 'sync-stop', p.id);
    else return hideTask(p.id);
    taskFor = p.id;
  }
  function hideTask(id) {
    if (taskFor !== id) return;
    taskFor = null;
    if (!L.importing) UI.hideTask();
  }
  // Chamado a cada pedaço de arquivo: a tela se atualiza no máximo 4 vezes por segundo.
  const tick = u.throttle(() => {
    for (const p of S.list()) p.session ? paintTask(p) : hideTask(p.id);
    repaint();
  }, 250);
  S.ui.progress = tick;

  /* ---------- avisos do motor ---------- */
  const manual = new Set(); // pares em que a pessoa tocou "Sincronizar agora": avisa o resultado
  S.ui.paired = (pair) => UI.toast(`Conectado com o ${pair.peer.name}`, { ms: 5000 });
  S.ui.done = (pair, r) => {
    hideTask(pair.id);
    tick();
    const name = pair.peer.name;
    const asked = manual.delete(pair.id);
    if (r.ok) {
      const bits = [];
      if (r.recv.n) bits.push(`${u.plural(r.recv.n, 'música recebida', 'músicas recebidas')} do ${name}`);
      if (r.sent.n) bits.push(`${u.plural(r.sent.n, 'música enviada', 'músicas enviadas')} para o ${name}`);
      if (r.result.full) bits.push(`${u.plural(r.result.full, 'não coube', 'não couberam')} no espaço livre`);
      if (bits.length) UI.toast(bits.join(' · '), { ms: 6000 });
      else if (asked) UI.toast(`Tudo sincronizado com o ${name}`);
      if (r.result.cellular) UI.toast('No 4G ou 5G as músicas não vêm: elas chegam quando o celular estiver num Wi-Fi.', { ms: 7000 });
      if (r.recv.perm) UI.toast(`${u.plural(r.recv.perm, 'música ficou', 'músicas ficaram')} para depois: no ${name}, toque em “Permitir” para a Trilha ler a pasta.`, { ms: 9000 });
      return;
    }
    if (r.why === 'parado') return;
    if (r.why === 'pausado lá') return UI.toast(`O envio foi pausado no ${name}. Ele continua quando a Trilha abrir de novo lá, ou com “Sincronizar agora” nele.`, { ms: 7000 });
    if (r.recv.total && r.recv.n + r.recv.miss < r.recv.total) return UI.toast(`O envio parou em ${u.num(r.recv.n)} de ${songs(r.recv.total)}. Ele continua quando os dois estiverem abertos.`, { ms: 7000 });
    if (r.sent.total && r.sent.n < r.sent.total) return UI.toast(`O envio para o ${name} parou em ${u.num(r.sent.n)} de ${songs(r.sent.total)}. Ele continua quando os dois estiverem abertos.`, { ms: 7000 });
    if (asked) UI.toast(r.why === 'sem conexão direta' ? `Não deu para conectar direto com o ${name}. Confira se os dois estão abertos e no mesmo Wi-Fi.` : `Não deu para sincronizar com o ${name} agora.`, { ms: 7000 });
  };
  // O outro aparelho pediu músicas de uma pasta vinculada sem permissão nesta sessão do navegador.
  S.ui.needPerm = (pair) =>
    UI.toast(`O ${pair.peer.name} pediu músicas das suas pastas: permita o acesso para enviar.`, {
      action: 'Permitir',
      ms: 20000,
      run: async () => {
        let ok = 0;
        for (const r of await L.needsPermission()) if ((await L.rootPermission(r.id, true)) === 'granted') ok++;
        if (!ok) return;
        V.emit('permission');
        UI.refresh();
        S.syncNow(pair.id);
      },
    });
  // Primeira conexão de quem recebe: quais músicas trazer. Uma pergunta por par de cada vez.
  const asks = new Map();
  S.ui.ask = (pair, info) => {
    if (!asks.has(pair.id)) asks.set(pair.id, askRule(pair, info).finally(() => asks.delete(pair.id)));
    return asks.get(pair.id);
  };
  async function askRule(pair, { all, favs, free, from }) {
    const fits = (b) => free == null || b <= free * 0.95;
    const cell = navigator.connection && navigator.connection.type === 'cellular';
    const opt = (val, ic, title, n, bytes) =>
      `<button class="choice" data-choice="${val}">${icon(ic)}<div><b>${title}</b><span>${songs(n)}, ${u.fmtBytes(bytes)}.${fits(bytes) ? '' : ' Não cabem todas: vêm as que couberem.'}</span></div></button>`;
    const v = await UI.dialog({
      title: 'Quais músicas trazer?',
      body: `<p>O ${esc(from)} tem ${songs(all.n)} que não ${all.n === 1 ? 'está' : 'estão'} aqui.${free != null ? ` Este aparelho tem cerca de ${u.fmtBytes(free)} livres para a Trilha.` : ''}</p>
        ${opt('tudo', 'download', 'Todas as músicas', all.n, all.bytes)}
        ${favs.n && favs.n < all.n ? opt('curtidas', 'heart', 'Só as curtidas e as das playlists', favs.n, favs.bytes) : ''}
        <p class="pair-note">${cell ? 'O celular está no 4G ou 5G agora: as músicas começam a vir quando ele estiver num Wi-Fi. ' : ''}Curtidas, playlists e estatísticas ficam iguais nos dois de qualquer jeito. Dá para mudar depois em Ajustes → Seus aparelhos.</p>`,
      actions: [{ label: 'Agora não', value: 'nada' }],
    });
    const rule = v === 'tudo' || v === 'curtidas' ? v : 'nada';
    if (rule === 'nada') UI.toast('Tudo bem. Para trazer músicas depois, vá em Ajustes → Seus aparelhos.', { ms: 6000 });
    return rule;
  }

  /* ---------- conectar: o QR code ---------- */
  let inviting = false;
  async function invite() {
    if (!S.available || inviting) return;
    inviting = true;
    const phone = coarse.matches;
    const other = phone ? 'o outro aparelho' : 'o celular';
    let box = null;
    let close = () => {};
    let inv = null;
    let over = false;
    let found = false;
    let paired = null;
    let net = null;
    const t0 = Date.now();
    const say = (text) => setText(box && box.querySelector('.pair-st'), text);
    const status = () => {
      if (paired) return say(`Pronto: conectado com o ${paired.peer.name}.`);
      if (found) return say(`${phone ? 'Aparelho' : 'Celular'} encontrado. Terminando a conexão…`);
      if (!inv) return say('Preparando o código…');
      if ((!net || !net.open) && Date.now() - t0 > 8000) return say('Os servidores de conexão não respondem. Confira a internet deste aparelho.'); // nenhum chegou a ligar
      say(`Esperando ${other}…`);
    };
    const timer = setInterval(status, 2000);
    UI.dialog({
      title: phone ? 'Conectar outro aparelho' : 'Conectar um celular',
      wide: true,
      body: `<div class="pair"><div class="pair-qr"><span class="pair-ph" aria-hidden="true"></span></div><div>
        <ol class="pair-steps">
          <li>${phone ? 'No outro aparelho, abra a câmera e aponte para este código.' : 'No celular, abra a câmera e aponte para o código.'}</li>
          <li>Toque no link que aparecer. A Trilha abre no navegador e pede para confirmar.</li>
          <li>Deixe a Trilha aberta nos dois enquanto as músicas passam, de preferência no mesmo Wi-Fi.</li>
        </ol>
        <p class="pair-st" aria-live="polite">Preparando o código…</p>
        <button class="btn sm" data-copy disabled>${icon('link')}Copiar link</button></div></div>`,
      actions: [{ label: 'Fechar', value: null }],
      onOpen: (b, done) => {
        box = b;
        close = done;
        b.querySelector('[data-copy]').addEventListener('click', async () => {
          if (!inv) return;
          try {
            await navigator.clipboard.writeText(inv.url);
            UI.toast(`Link copiado. Abra no ${phone ? 'outro aparelho' : 'celular'}.`);
          } catch {
            UI.toast('O navegador não deixou copiar');
          }
        });
      },
    }).then(() => {
      over = true;
      inviting = false;
      clearInterval(timer);
      if (inv) inv.cancel(); // fechou antes de terminar: o código para de valer
    });
    try {
      inv = await S.invite((st, info) => {
        if (over) return;
        if (st === 'rede') net = info;
        else if (st === 'conectado') found = true;
        else if (st === 'pronto') (paired = info), setTimeout(() => close('ok'), 1500);
        status();
      });
    } catch (e) {
      console.warn('Trilha: convite', e);
      close(null);
      return UI.toast('Não deu para criar o código agora. Tente de novo.');
    }
    if (over) return inv.cancel();
    const svg = V.qr.svg(inv.url, { ecl: 'M', border: 4, label: `Código QR para conectar ${other}` });
    const qr = box.querySelector('.pair-qr');
    qr.style.setProperty('--qr', +(/viewBox="0 0 (\d+)/.exec(svg) || [0, 49])[1]); // módulos inteiros: 5 px cada
    qr.innerHTML = svg;
    const copy = box.querySelector('[data-copy]');
    copy.disabled = false;
    if (!box.contains(document.activeElement)) copy.focus({ preventScroll: true });
    status();
  }

  /* ---------- entrar pelo link do QR ---------- */
  // O segredo sai do endereço logo ao abrir: não fica no histórico nem vai junto se a pessoa
  // copiar o endereço depois.
  let booted = false;
  let joining = false;
  function takeCode() {
    const m = /^#parear=(.*)$/.exec(location.hash);
    if (!m) return null;
    const keep = UI.route && UI.TOP && UI.TOP.includes(UI.route.v) ? '#' + UI.route.v : '';
    try {
      history.replaceState(history.state, '', location.pathname + location.search + keep);
    } catch {}
    return m[1];
  }
  let pending = takeCode();
  addEventListener('hashchange', () => {
    const code = takeCode();
    if (code == null) return;
    if (booted) join(code);
    else pending = code;
  });
  const JOIN_ERR = {
    invalido: 'Este código não funciona. No computador, toque em “Conectar um celular” de novo e leia o código novo.',
    self: 'Este link é do próprio aparelho que mostra o código. Leia o código com a câmera do celular, ou abra o link no outro aparelho.',
    rede: 'Não consegui falar com os servidores de conexão. Confira a internet deste aparelho e leia o código de novo.',
    tempo: 'O outro aparelho não respondeu. Confira se o código ainda aparece na tela dele e leia de novo.',
  };
  async function join(code) {
    if (joining) return;
    if (!S.available)
      return UI.dialog({ title: 'Não dá para conectar aqui', body: `<p>${WHY[S.why] || WHY.navegador}</p>`, actions: [{ label: 'Fechar', primary: true }] });
    joining = true;
    try {
      const go = await UI.dialog({
        title: 'Conectar aparelhos?',
        body: '<p>Este link conecta este aparelho ao que mostrou o código, como o seu computador. Conectados, os dois passam a ter as mesmas curtidas, playlists e estatísticas, e você escolhe quais músicas trazer de lá.</p>',
        actions: [
          { label: 'Cancelar', value: false },
          { label: 'Conectar', primary: true, value: true },
        ],
      });
      if (!go) return;
      const ac = new AbortController();
      let close = () => {};
      let st = null;
      UI.dialog({
        title: 'Conectando…',
        body: '<p class="pair-st" aria-live="polite">Ligando aos servidores de conexão…</p>',
        actions: [{ label: 'Cancelar', value: null }],
        onOpen: (box, done) => {
          close = done;
          st = box.querySelector('.pair-st');
        },
      }).then((v) => v !== 'fim' && ac.abort());
      try {
        await S.join(code, (state) => state === 'procurando' && setText(st, 'Procurando o outro aparelho…'), { signal: ac.signal });
        close('fim');
        showSection();
      } catch (e) {
        close('fim');
        if (e && e.code === 'cancelado') return;
        await UI.dialog({ title: 'Não deu para conectar', body: `<p>${esc(JOIN_ERR[e && e.code] || 'Algo deu errado. Leia o código de novo.')}</p>`, actions: [{ label: 'Fechar', primary: true }] });
      }
    } finally {
      joining = false;
    }
  }
  // Depois de conectar: Ajustes, com a seção à vista (é onde aparece o andamento).
  function showSection() {
    if (V.fluxo && V.fluxo.on) V.fluxo.show(false);
    if (!UI.route || UI.route.v !== 'ajustes') UI.go('ajustes');
    requestAnimationFrame(() => {
      const el = document.getElementById('sync-set');
      if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }

  /* ---------- ações (app.js liga os botões) ---------- */
  function syncNow(id) {
    const p = S.list().find((x) => x.id === id);
    if (!p) return;
    if (p.session) return UI.toast('A sincronização já está em andamento.');
    S.syncNow(id);
    if (p.online) {
      manual.add(id);
      UI.toast(`Sincronizando com o ${p.name}…`);
    } else UI.toast(`O ${p.name} não está aberto agora. As mudanças ficam guardadas e chegam lá quando ele abrir a Trilha.`, { ms: 6000 });
  }
  async function unpair(id) {
    const p = S.pairs.find((x) => x.id === id);
    if (!p) return;
    const name = p.peer.name;
    if (!(await UI.confirmDlg(`Desconectar o ${name}?`, 'Os dois param de acertar curtidas, playlists e escutas entre si. As músicas que já passaram continuam nos dois aparelhos.', 'Desconectar', true))) return;
    await S.unpair(id);
    UI.toast(`${name} desconectado`);
  }
  function setRule(id, rule) {
    const p = S.list().find((x) => x.id === id);
    if (!p || p.rule === rule) return;
    S.setRule(id, rule);
    repaint();
    if (rule !== 'nada') UI.toast(p.online ? `Trazendo as músicas do ${p.name}…` : `As músicas vêm quando o ${p.name} estiver aberto.`, { ms: 5000 });
  }
  function stop(id) {
    S.stop(id);
    hideTask(id);
    UI.toast('Envio parado. Ele continua quando você abrir a Trilha de novo, ou com “Sincronizar agora” em Ajustes.', { ms: 6000 });
  }
  function forget() {
    S.forgetExcluded();
    UI.toast('As músicas apagadas voltam na próxima sincronização.');
  }
  // Para a confirmação de "Remover da biblioteca" (ui.js).
  function removeNote(ids) {
    if (!S.ready || !S.pairs.length) return '';
    const ts = ids.map((id) => L.tracks.get(id)).filter((t) => t && t.src !== 'demo' && t.src !== 'session');
    const copies = ts.filter((t) => t.from);
    if (!ts.length) return '';
    if (copies.length === ts.length) {
      const p = S.pairs.find((x) => x.id === copies[0].from);
      const where = p ? `no ${p.peer.name}` : 'no outro aparelho';
      return copies.length > 1 ? `As músicas continuam ${where} e não voltam para cá sozinhas.` : `A música continua ${where} e não volta para cá sozinha.`;
    }
    return 'Nos aparelhos conectados, as cópias que foram daqui também saem.';
  }

  // app.js chama ao terminar de abrir a biblioteca.
  async function start() {
    booted = true;
    if (S.available) await S.start().catch((e) => console.warn('Trilha: aparelhos', e));
    repaint();
    if (pending != null) {
      const code = pending;
      pending = null;
      join(code);
    }
  }
  // Escutas e tocadas recentemente que vieram de outro aparelho: Início e Retrospectiva mostram.
  V.on('synced', () => UI.route && ['inicio', 'retrospectiva'].includes(UI.route.v) && UI.refreshSoon());

  V.devices = { start, section, invite, join, syncNow, unpair, setRule, stop, forget, removeNote, paired: () => (S.ready ? S.pairs.length : 0) };
})();
