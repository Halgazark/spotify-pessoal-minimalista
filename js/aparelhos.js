/* Trilha · aparelhos.js
 * As telas dos aparelhos conectados (o motor fica em sync.js):
 *   - Ajustes → Seus aparelhos: "Conectar outro aparelho" (QR code), a lista dos aparelhos pareados com
 *     o estado de cada um, o que trazer de lá, "Sincronizar agora" ("Parar", enquanto as músicas
 *     passam) e "Desconectar";
 *   - o link do QR (#parear=…): o segredo sai do endereço na hora, a Trilha pergunta e conecta;
 *   - "Ler código" (celular): a câmera da própria Trilha lê o QR, ou a pessoa cola o link;
 *   - a pergunta "Quais músicas trazer?", o progresso no alto da tela (em Ajustes ele já
 *     está na linha do aparelho) e os avisos;
 *   - quando a conexão direta não abre: o motivo provável, o botão que resolve ("Permitir no Android",
 *     "Permitir a câmera") e os passos, do mais simples ao que sempre serve ("O que fazer"). A Trilha
 *     continua tentando sozinha (sync.js).
 * Fora de uma página https (ou dentro do artefato do Claude), a seção explica onde funciona.
 */
(() => {
  const V = window.V;
  const { u } = V;
  const { esc, icon } = u;
  const L = V.lib;
  const UI = V.ui;
  const S = V.sync;
  const N = V.rede;

  const SITE = `<a href="${esc(V.site)}" target="_blank" rel="noopener">${esc(V.site.replace(/^https?:\/\/|\/$/g, ''))}</a>`;
  const coarse = matchMedia('(pointer: coarse)'); // celular ou tablet
  const RULES = [
    ['tudo', 'Todas'],
    ['curtidas', 'Curtidas e playlists'],
    ['nada', 'Nenhuma'],
  ];
  const WHY = {
    artefato: `Dentro do Claude, a Trilha não conecta aparelhos. Abra pelo site, ${SITE}, e adicione suas músicas lá.`,
    inseguro: `Para conectar aparelhos, abra a Trilha por um endereço seguro (https), como o do site: ${SITE}.`,
    navegador: 'Este navegador não tem o que a conexão entre aparelhos precisa. Use o Chrome, o Edge, o Firefox ou o Safari atualizados.',
  };
  // Conectar junta tudo dos dois lados (mergeState, em sync.js), e nada volta atrás: unpair só para as trocas seguintes.
  const MIX = 'as curtidas, playlists e estatísticas dos dois se misturam, e desconectar depois não separa.';
  const isPhone = (name) => /celular|tablet|iphone|ipad/i.test(name || '');

  /* ---------- o endereço deste aparelho no Wi-Fi ---------- */
  // Os navegadores escondem o endereço do aparelho no Wi-Fi atrás de um nome (mDNS), que o outro
  // aparelho precisa achar por multicast. Muitos roteadores não repassam multicast, e o nome não passa de
  // um roteador da casa para o outro: aí a conexão direta não abre. Com a permissão de câmera (a mesma de
  // ler o código) ou de microfone, o Chrome mostra o endereço de verdade, e o outro aparelho acha este.
  // Num computador sem câmera, serve o microfone. No Android, o Chrome já mostra o endereço sem nada disso, e o
  // celular procura o computador que esconde o dele (seek, em sync.js). Ver docs/ARQUITETURA.md, 16.11 e 16.14.
  const media = navigator.mediaDevices;
  const hasCam = () => !!(media && media.getUserMedia);
  const perm = { camera: 'prompt', microphone: 'prompt' }; // granted | denied | prompt
  const gear = { camera: true, microphone: false }; // o que este aparelho tem (look)
  // Onde a pessoa libera o que bloqueou.
  const where = (what) => (V.nativo.on ? `nas configurações do ${u.kind()} (Apps → Trilha → Permissões → ${what})` : `nas configurações do navegador (Configurações do site → ${what})`);
  const ASK = {
    camera: { label: 'Permitir a câmera', icon: 'camera', want: { video: true }, no: `A câmera ficou bloqueada. Dá para liberar ${where('Câmera')}.`, off: 'Não deu para usar a câmera agora.' },
    microphone: { label: 'Permitir o microfone', icon: 'mic', want: { audio: true }, no: `O microfone ficou bloqueado. Dá para liberar ${where('Microfone')}.`, off: 'Não deu para usar o microfone agora.' },
  };
  const askNote = (name) => (name === 'microphone' ? 'O microfone liga por um instante, e nada é gravado.' : coarse.matches ? 'A câmera só serve para ler códigos.' : 'A câmera acende por um instante, e nada é gravado.');
  const permOf = (name) => (navigator.permissions && navigator.permissions.query ? navigator.permissions.query({ name }) : Promise.reject(new Error('sem permissions.query')));
  for (const name of Object.keys(perm))
    permOf(name)
      .then((st) => {
        perm[name] = st.state;
        st.addEventListener('change', () => {
          perm[name] = st.state;
          repaint();
          if (st.state === 'granted') retryAfterCamera();
        });
        repaint();
      })
      .catch(() => {});
  let looked = false;
  async function look() {
    looked = true;
    try {
      const list = await media.enumerateDevices();
      gear.camera = coarse.matches || list.some((d) => d.kind === 'videoinput');
      gear.microphone = list.some((d) => d.kind === 'audioinput');
      repaint();
    } catch {}
  }
  if (media && media.addEventListener) media.addEventListener('devicechange', () => looked && look());
  // A permissão que falta pedir para o navegador mostrar o endereço daqui: 'camera' ou 'microphone'; ''
  // quando ele já mostra, quando a pessoa negou ou sem nenhum dos dois. O outro aparelho fica sabendo (o
  // show do "estou aqui", sync.js), para dizer o que tocar neste.
  function canShow() {
    if (!hasCam() || S.shows() || perm.camera === 'granted' || perm.microphone === 'granted') return '';
    if (!looked) look();
    const name = gear.camera ? 'camera' : gear.microphone ? 'microphone' : '';
    return name && perm[name] !== 'denied' ? name : '';
  }
  S.ui.canShow = canShow;
  // Motivo provável de "sem conexão direta", pelos endereços que cada lado ofereceu:
  //   caiu     os dois chegaram a se conectar (o navegador disse "connected") e a conexão caiu antes
  //            de o canal abrir: a rede deixou. Só "connected" prova isso: o Chromium também diz
  //            "disconnected" quando nunca conectou (cerca de 15 s depois de começar a tentar). Antes
  //            da 1.6.1, a Trilha aberta duas vezes no mesmo aparelho fazia a conexão cair (copias.js);
  //   redes    saídas diferentes para a internet (um no 4G ou em outro Wi-Fi);
  //   android  falta a permissão "Dispositivos por perto" do Android 17 (js/rede.js) neste aparelho, e
  //            android-la, no outro. O sistema segura tudo e parece defeito do Wi-Fi: vem antes dos
  //            próximos. 'talvez' (não deu para conferir) só conta quando a rede parecia boa e nenhuma conexão
  //            direta tinha aberto antes: se já abriu, a permissão estava lá;
  //   navegador    o navegador daqui nem tentou o endereço que o outro mostrou (permissão "Rede local");
  //   roteadores   os dois mostraram o endereço, e cada um está numa rede de casa diferente;
  //   isolado  havia endereço do Wi-Fi à mostra e mesmo assim não abriu (o celular dormindo, o roteador que
  //            não deixa os aparelhos se falarem, rede de convidados, dois roteadores);
  //   nomes    só nomes .local: o roteador não repassou o multicast que acha os nomes;
  //   ''       sem dados (o convite nem chegou ao outro lado) ou outra causa.
  function wifiWhy(n) {
    if (n.held && n.site && n.site !== 'granted') return 'navegador';
    if (n.apart) return 'roteadores';
    if (n.mine.includes('ip') || n.peer.includes('ip')) return 'isolado';
    if (n.mine.includes('mdns') || n.peer.includes('mdns')) return 'nomes';
    return '';
  }
  function netWhy(f, p) {
    const n = f && f.why === 'sem conexão direta' && f.net;
    if (!n || !n.gotPeer) return '';
    if (n.up) return 'caiu';
    if (n.same === false || n.myNet === 'cellular' || n.peerNet === 'cellular') return 'redes';
    const wifi = wifiWhy(n);
    if (n.lan === 'falta' || (n.lan === 'talvez' && wifi && !everHere())) return 'android';
    if (n.peerLan === 'falta' || (n.peerLan === 'talvez' && wifi && !(p && p.via))) return 'android-la';
    return wifi;
  }
  // Uma conexão direta já abriu neste aparelho, com qualquer par.
  const everHere = () => S.ready && S.list().some((x) => x.via);
  // O motivo de agora. A permissão que falta aparece sem esperar uma falha, enquanto a conexão direta
  // com o par nunca abriu (ou abriu e depois falhou), e deixa de valer assim que chega.
  function whyNow(p) {
    const w = netWhy(p.fail, p);
    if (w === 'caiu' || w === 'redes') return w;
    if (p.fail || !p.synced) {
      if (N.state === 'falta') return 'android';
      if (p.lan === 'falta') return 'android-la';
    }
    if ((w === 'android' && N.report() !== 'talvez') || (w === 'android-la' && p.lan !== 'talvez')) {
      // Faltava mesmo e chegou, ou só não se sabia: aí o motivo é outro.
      const [was, now] = w === 'android' ? [p.fail.net.lan, N.state] : [p.fail.net.peerLan, p.lan];
      return was === 'falta' && now === 'ok' ? 'liberada' : wifiWhy(p.fail.net);
    }
    return w;
  }
  // Falta a permissão do Android, aqui ou lá. Aparece também enquanto a Trilha tenta conectar (trying),
  // que não vai dar. Se só pode faltar ("talvez"), a tentativa aparece como qualquer outra.
  const blocked = (p) => ((w) => (w === 'android' && N.state === 'falta') || (w === 'android-la' && p.lan === 'falta'))(whyNow(p));
  const trying = (p) => !!p.session && p.session.phase === 'conectando';
  // O outro é um celular com a Trilha aberta, mas fora da tela (outro app na frente, tela apagada). Ele ainda
  // avisa que está ali, e pode não responder à conexão direta: aí a culpa quase nunca é do Wi-Fi.
  const away = (p) => p.online && p.front === false && isPhone(p.name);
  // Mostrar o endereço deste aparelho pode resolver? Só se ele foi escondido na última tentativa. Com
  // "nomes", basta um dos dois mostrar, e o celular vem primeiro (ele já usa a câmera para ler o código, e
  // não tem um firewall que segure a resposta). Com "isolado", o outro já mostrou o dele e não adiantou: o
  // caminho pode estar aberto só no outro sentido (dois roteadores em casa). Devolve o que pedir, ou ''.
  const hides = (p) => !!(p.fail && p.fail.net) && !p.fail.net.mine.includes('ip');
  function showFix(p) {
    const why = whyNow(p);
    return hides(p) && (why === 'isolado' || (why === 'nomes' && (coarse.matches || p.show === ''))) ? canShow() : '';
  }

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
    if (v && !(trying(p) && blocked(p))) {
      if (v.asking) return 'Esperando você escolher o que trazer';
      if (receiving(v)) return `Recebendo ${u.num(v.recv.n)} de ${songs(v.recv.total)} · ${u.fmtBytes(v.recv.bytes)} de ${u.fmtBytes(v.recv.totalBytes)}`;
      if (sending(v)) return `Enviando ${u.num(v.sent.n)} de ${songs(v.sent.total)}`;
      return v.phase === 'conectando' ? 'Conectando direto…' : 'Sincronizando…';
    }
    const parts = [];
    if (p.paused) parts.push('Pausado aqui até você tocar em “Sincronizar agora”');
    else if (p.held) parts.push(`Pausado no ${p.name}`);
    else if (p.online) parts.push(away(p) ? 'Aberto em segundo plano' : 'Aberto agora');
    else if (!p.relays) parts.push(serversText(p));
    else parts.push(p.seen ? `Visto ${ago(p.seen)}` : 'Ainda não apareceu');
    if (p.synced) parts.push(`sincronizado ${ago(p.synced)}`);
    if (L.late) parts.push(`conferindo ${u.plural(L.late, 'música nova', 'músicas novas')} antes de enviar`);
    return parts.join(' · ');
  }
  function fromText(p) {
    let n = 0;
    for (const t of L.tracks.values()) if (t.from === p.id) n++;
    return n ? `${u.plural(n, 'música veio', 'músicas vieram')} de lá` : '';
  }
  // O outro é um Android que pode precisar da permissão (17 ou mais novo, ou de versão desconhecida), e nada prova que ela
  // está lá. Antes da 2.8.13, um tablet no modo computador dizia 'ok' sem prova: dele, o 'ok' não conta.
  const before13 = (ver) => ((a) => a[0] < 2 || (a[0] === 2 && (a[1] < 8 || (a[1] === 8 && a[2] < 13))))(String(ver || '0.0.0').split('.').map(Number));
  const doubt = (p) => /^Android($| (1[7-9]|[2-9]\d))/.test(p.os || '') && (p.lan !== 'ok' || (p.os === 'Android' && before13(p.fail && p.fail.net && p.fail.net.peerVer)));
  function failText(p) {
    const why = whyNow(p);
    const here = `deste ${u.kind()}`;
    const app = N.browser || 'navegador';
    const fix = showFix(p);
    if (why === 'android') {
      if (N.asking) return N.state === 'falta' ? `Aceite os avisos do ${app} e do Android. As músicas vêm em seguida.` : `Se o ${app} ou o Android perguntar, aceite. As músicas vêm em seguida.`;
      const path = `Nas configurações do ${u.kind()}, abra Apps → ${N.browser || 'o seu navegador'} → Permissões → Dispositivos por perto e escolha Permitir (a permissão é do ${app}, não da Trilha).`;
      if (N.asked && N.state === 'falta') return `O Android ainda não deixa o ${app} falar com o ${p.name}. ${path} Se já estiver permitida, negue e permita de novo. Depois, volte para cá.`;
      if (N.asked) return `O ${p.name} ainda não respondeu pelo Wi-Fi. ${path} Se ela já estiver permitida, ou se não houver essa opção, toque em “O que fazer”.`;
      return `${N.state === 'falta' ? 'Falta' : 'Pode faltar'} uma permissão: sem ela, o Android não deixa o ${app} falar com o ${p.name} pelo Wi-Fi. Toque em “Permitir no Android” e aceite os avisos. As músicas vêm em seguida.`;
    }
    if (why === 'android-la') return `${p.lan === 'talvez' ? 'Pode faltar' : 'Falta'} uma permissão no ${p.name}: sem ela, o Android não deixa os dois conversarem pelo Wi-Fi. Nele, abra a Trilha em Ajustes → Seus aparelhos e toque em “Permitir no Android”.`;
    if (why === 'liberada') return 'Faltava uma permissão do Android, que agora está liberada. Toque em “Sincronizar agora”.';
    if (why === 'navegador') return `O navegador segurou a conexão com o ${p.name}: ele pergunta antes de deixar um site falar com os outros aparelhos da rede. Toque em “Sincronizar agora” e, no aviso dele, em “Permitir”. Se o aviso não aparecer, libere “Rede local” nas configurações do site.`;
    if (why === 'redes') return 'Não deu para conectar direto: os dois parecem estar em redes diferentes (um no 4G, ou em outro Wi-Fi). Coloque os dois no mesmo Wi-Fi e toque em “Sincronizar agora”.';
    if (why === 'caiu') return 'Os dois aparelhos chegaram a se conectar, mas a conexão caiu antes de começar. Deixe a Trilha aberta e na frente nos dois e toque em “Sincronizar agora”.';
    if (why === 'roteadores') return 'Os dois parecem estar em redes diferentes dentro de casa: um segundo roteador, um repetidor com rede própria ou uma VPN ligada. Ligue os dois no mesmo Wi-Fi, com o mesmo nome, e toque em “Sincronizar agora”.';
    if (away(p) && ['isolado', 'nomes', ''].includes(why)) return `A Trilha está fora da tela no ${p.name}, e assim ele pode segurar a conexão. Abra a Trilha nele e deixe na tela: a conexão recomeça sozinha.`;
    if (why === 'isolado') {
      // Num Android que exige a permissão, a falta dela vem primeiro, a não ser que já se saiba que ela
      // está lá (rede.js).
      const unsure = N.android ? N.report() === 'talvez' : doubt(p);
      const also = unsure ? (N.android ? ` Nas configurações do ${u.kind()}, confira também se o ${app} tem a permissão “Dispositivos por perto”.` : ` No ${p.name}, confira também se o navegador tem a permissão “Dispositivos por perto”.`) : '';
      const start = `O ${p.name} não respondeu pelo Wi-Fi.`;
      if (fix) return `${start} Toque em “${ASK[fix].label}”: só com essa permissão o navegador mostra o endereço ${here} aos seus aparelhos, e os dois ganham outro caminho para se achar. ${askNote(fix)}${also}`;
      if (p.show) return `${start} Abra a Trilha nele, em Ajustes → Seus aparelhos, e toque em “${ASK[p.show].label}”: com essa permissão, os dois ganham outro caminho para se achar.${also}`;
      return `${start} Deixe a Trilha aberta na tela ${isPhone(p.name) ? 'dele' : 'dos dois'} e confira se os dois estão no mesmo Wi-Fi, com o mesmo nome.${also} A Trilha continua tentando sozinha.`;
    }
    if (why === 'nomes') {
      if (fix) return `O Wi-Fi não deixou os dois aparelhos se acharem. Toque em “${ASK[fix].label}”: com essa permissão, o navegador deixa a Trilha usar o endereço ${here} no Wi-Fi, e o ${p.name} consegue achá-lo. ${askNote(fix)}`;
      if (coarse.matches && perm.camera === 'denied') return `O Wi-Fi não deixou os dois aparelhos se acharem. Libere a câmera para a Trilha ${where('Câmera')} e toque em “Sincronizar agora”: com essa permissão, o outro aparelho acha este.`;
      if (p.show || (p.show == null && isPhone(p.name))) return `O Wi-Fi não deixou os dois aparelhos se acharem. No ${p.name}, abra a Trilha em Ajustes → Seus aparelhos e toque em “${ASK[p.show || 'camera'].label}”: com essa permissão, os dois se acham.`;
      return 'O Wi-Fi não deixou os dois aparelhos se acharem. Confira se os dois estão no mesmo Wi-Fi.';
    }
    return 'Da última vez, não deu para conectar direto. Os dois precisam estar abertos e no mesmo Wi-Fi.';
  }
  // Músicas que o outro aparelho tem na lista, mas cujo arquivo ele não consegue mais abrir (saiu do lugar, foi
  // apagado, está com defeito). Elas vêm quando o arquivo voltar.
  const goneText = (name, n) => `${u.plural(n, 'música não veio', 'músicas não vieram')}: no ${name}, ${n === 1 ? 'o arquivo dela não abre' : 'os arquivos delas não abrem'}.`;
  function warnText(p) {
    if (p.session && !trying(p)) return '';
    // Enquanto tenta de novo, o que fazer continua na tela: as tentativas vêm sozinhas, uma atrás da outra.
    if (blocked(p) || (p.fail && p.fail.why === 'sem conexão direta')) return failText(p);
    if (p.session) return '';
    const st = p.stats;
    if (!st) return '';
    const out = [];
    if (st.cellular) out.push(`As músicas esperam o ${u.kind()} estar num Wi-Fi.`);
    if (st.full) out.push(`${u.plural(st.full, 'música não coube', 'músicas não couberam')} no espaço livre deste aparelho. Libere espaço e toque em “Sincronizar agora”.`);
    if (st.perm) out.push(`${u.plural(st.perm, 'música esperando', 'músicas esperando')} a permissão da pasta no ${p.name}.`);
    if (st.gone > 0) out.push(goneText(p.name, st.gone));
    return out.join(' ');
  }

  /* ---------- Ajustes → Seus aparelhos ---------- */
  // Botões que resolvem a última falha da conexão direta (vazio quando não há o que fazer).
  function fixKey(p) {
    if (p.session && !trying(p)) return '';
    const lan = whyNow(p) === 'android' ? (N.asking ? 'A' : 'a') : '';
    if (!p.fail || p.fail.why !== 'sem conexão direta') return lan;
    const show = showFix(p);
    return lan + (show === 'camera' ? 'c' : show ? 'm' : '') + (['isolado', 'nomes', 'roteadores'].includes(whyNow(p)) || (/^android/.test(whyNow(p)) && !blocked(p)) ? 'q' : '') + (p.fail.net ? 'd' : '');
  }
  function fixHtml(p) {
    const k = fixKey(p);
    if (!k) return '';
    const id = esc(p.id);
    let h = '';
    if (k[0] === 'a') h += `<button class="btn sm primary" data-act="sync-lan" data-id="${id}">${icon('phone')}Permitir no Android</button>`;
    if (k[0] === 'A') h += `<button class="btn sm primary" disabled>${icon('phone')}Esperando a permissão…</button>`;
    const show = k.includes('c') ? ASK.camera : k.includes('m') ? ASK.microphone : null;
    if (show) h += `<button class="btn sm primary" data-act="sync-camera" data-id="${id}">${icon(show.icon)}${show.label}</button>`;
    if (k.includes('q')) h += `<button class="btn sm" data-act="sync-help" data-id="${id}">${icon('info')}O que fazer</button>`;
    if (k.includes('d')) h += `<button class="btn sm ghost" data-act="sync-details" data-id="${id}">${icon('copy')}Copiar detalhes</button>`;
    return h;
  }
  // O botão principal: "Parar" enquanto as músicas passam, e "Sincronizar agora" no resto do tempo.
  const goAct = (p) => (receiving(p.session) || sending(p.session) ? 'sync-stop' : 'sync-now');
  const goHtml = (act) => (act === 'sync-stop' ? `${icon('x')}Parar` : `${icon('refresh')}Sincronizar agora`);
  function row(p) {
    const id = esc(p.id);
    const f = frac(p.session);
    return `<div class="dev" data-dev="${id}">${icon(isPhone(p.name) ? 'phone' : 'computer')}
      <div class="dev-t"><b>${esc(p.name)}</b><p class="muted" data-dev-st>${esc(statusText(p))}</p><p class="muted" data-dev-n>${esc(fromText(p))}</p><div class="meter" data-dev-m role="progressbar" aria-label="Progresso" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${f == null ? 0 : Math.round(f * 100)}"${f == null ? ' hidden' : ''}><i style="width:${f == null ? 0 : (f * 100).toFixed(1)}%"></i></div><p class="dev-warn" data-dev-w>${esc(warnText(p))}</p><div class="dev-fix" data-dev-f data-k="${fixKey(p)}">${fixHtml(p)}</div></div>
      <div class="dev-acts"><button class="btn sm" data-dev-go data-act="${goAct(p)}" data-id="${id}">${goHtml(goAct(p))}</button><button class="btn sm ghost danger" data-act="sync-unpair" data-id="${id}">Desconectar</button></div>
      <div class="dev-rule" role="group" aria-label="Músicas que vêm do ${esc(p.name)}"><span>Trazer músicas de lá</span>${RULES.map(([v, label]) => `<button class="chip" data-act="sync-rule" data-id="${id}" data-val="${v}" aria-pressed="${p.rule === v}">${label}</button>`).join('')}</div>
    </div>`;
  }
  function body() {
    if (!S.available) return `<p class="muted">${WHY[S.why] || WHY.navegador}</p>`;
    const list = S.ready ? S.list() : [];
    const phone = coarse.matches;
    let h = '';
    if (!list.length) {
      h += `<p class="muted sync-intro">${phone ? `Tenha neste ${u.kind()} as mesmas músicas do seu computador` : 'Tenha no celular e no tablet as mesmas músicas daqui'}, com as mesmas curtidas, playlists, curvas do equalizador, contagens de plays e Retrospectiva.</p>`;
      h += phone
        ? `<div class="note">${icon('computer')}<p><strong>Comece pelo computador</strong>Abra a Trilha nele pelo site, vá em Ajustes → Seus aparelhos e toque em “Conectar outro aparelho”. Depois, toque em “Ler código” aqui e aponte para o código.</p></div><div class="row sync-more"><button class="btn primary" data-act="sync-scan">${icon('scan')}Ler código</button><button class="btn" data-act="sync-invite">${icon('phone')}Mostrar código daqui</button></div>`
        : `<div class="row"><button class="btn primary" data-act="sync-invite">${icon('phone')}Conectar outro aparelho</button></div>`;
    } else {
      h += `<div class="devs">${list.map(row).join('')}</div><div class="row sync-more">${phone ? `<button class="btn" data-act="sync-scan">${icon('scan')}Ler código</button><button class="btn" data-act="sync-invite">${icon('phone')}Mostrar código daqui</button>` : `<button class="btn" data-act="sync-invite">${icon('plus')}Conectar outro aparelho</button>`}</div>`;
    }
    const ex = S.ready ? S.excluded() : 0;
    if (ex) h += `<div class="set-row"><div><b>${u.plural(ex, 'música apagada aqui', 'músicas apagadas aqui')}</b><p class="d">Vieram de outro aparelho e você apagou daqui, então não voltam sozinhas.</p></div><button class="btn" data-act="sync-forget">Receber de novo</button></div>`;
    h += `<p class="muted sync-how">As músicas vão direto de um aparelho para o outro, com os dois abertos, de preferência no mesmo Wi-Fi. Curtidas, playlists, curvas do equalizador e escutas passam cifradas por servidores públicos da rede Nostr, que não conseguem ler nada: assim chegam mesmo que o outro aparelho esteja desligado.</p>`;
    if (list.length && u.ANDROID && !V.nativo?.receiving && !V.amigos) {
      h += `<details class="sync-how ez-how"><summary>Mudar para o APK Android${icon('right')}</summary>
        <p>Para passar músicas em segundo plano, não é preciso mudar: deixe uma tocando aqui. O app com a onda coral no fundo escuro faz isso também sem música, da versão 2.8.7 dele em diante. Ele usa uma biblioteca separada: mantenha a Trilha do navegador e confira se há espaço para outra cópia.</p>
        <ol><li>Em Backup e dados, exporte o backup. Ele guarda playlists e histórico, sem o áudio.</li>
        <li>Sincronize com o computador e confira nele as músicas que só estavam aqui. Espere essa etapa terminar com a Trilha na tela.</li>
        <li>Instale o APK original mais novo que você tiver. O nome do arquivo termina em <b>-android.apk</b>. No computador, vá a Seus aparelhos e toque em Conectar outro aparelho.</li>
        <li>No app novo, abra Seus aparelhos, toque em Ler código e escolha todas as músicas.</li></ol>
        <p>Confira as playlists e teste as músicas sem internet no app novo. Preserve os dados do navegador até ter certeza de que está tudo lá.</p></details>`;
    }
    return h;
  }
  // O que muda a estrutura da seção (o resto se atualiza no lugar, sem tirar o foco de ninguém).
  const sig = () => [S.available, S.ready, coarse.matches, S.ready ? S.excluded() : 0, ...S.pairs.map((p) => p.id + ':' + p.peer.name)].join('|');
  const section = () => `<div id="sync-body" data-sig="${esc(sig())}">${body()}</div>`;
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
      const fx = r.querySelector('[data-dev-f]');
      const k = fixKey(p);
      if (fx.dataset.k !== k) (fx.innerHTML = fixHtml(p)), (fx.dataset.k = k);
      const go = r.querySelector('[data-dev-go]');
      if (go.dataset.act !== goAct(p)) (go.dataset.act = goAct(p)), (go.innerHTML = goHtml(goAct(p)));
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
  // Ajustes está na tela, e nada por cima dele: é onde aparece o botão "Permitir o microfone".
  const rowSeen = () => !!UI.route && UI.route.v === 'ajustes' && !!document.getElementById('sync-set') && !document.getElementById('app').inert;
  setInterval(() => {
    repaint(); // "visto há 5 min"
    if (looked && !gear.camera && !gear.microphone && rowSeen()) look(); // um fone ligado sem o navegador avisar
  }, 30000);
  addEventListener('online', repaint);
  addEventListener('offline', repaint);

  /* ---------- andamento da transferência ---------- */
  // Na navegação, seta e porcentagem no cabeçalho. Nos players, o anel do ⋯ não ocupa um botão a mais.
  // O painel com os números só abre a pedido. A importação local continua com seu próprio #task.
  let transfer = null;
  let detail = null;
  function paintTransfer(p) {
    if (!p && !transfer) return;
    const button = document.getElementById('sync-progress');
    const menus = document.querySelectorAll('#fx-menu, #np [data-act="np-menu"]');
    button.hidden = !p;
    if (detail && detail.id !== p?.id) detail.close();
    transfer = p;
    if (!p) {
      button.removeAttribute('title');
      for (const m of menus) {
        m.classList.remove('transferring');
        m.style.removeProperty('--progress');
        m.removeAttribute('aria-description');
      }
      return;
    }
    const v = p.session;
    const down = receiving(v);
    const part = down ? v.recv : v.sent;
    again(part);
    const value = Math.floor(u.clamp(frac(v), 0, 1) * 100);
    const percent = value + '%';
    const title = down ? 'Recebendo do ' + p.name : 'Enviando para o ' + p.name;
    const label = title + ' · ' + percent;
    if (button.title !== label) {
      button.title = label;
      button.setAttribute('aria-label', label + '. Ver transferência');
      button.classList.toggle('sending', !down);
      setText(button.querySelector('span'), percent);
      for (const m of menus) {
        m.classList.add('transferring');
        m.style.setProperty('--progress', percent);
        m.setAttribute('aria-description', label);
      }
    }
    if (detail && detail.id === p.id) {
      const { box } = detail;
      const bytes = part.totalBytes ? ' · ' + u.fmtBytes(part.bytes) + ' de ' + u.fmtBytes(part.totalBytes) : '';
      setText(box.querySelector('h2'), title);
      setText(box.querySelector('p'), u.num(part.n) + ' de ' + songs(part.total) + bytes);
      const bar = box.querySelector('.meter');
      bar.firstElementChild.style.width = percent;
      bar.setAttribute('aria-valuenow', String(value));
    }
  }
  // Sair da tela com músicas passando. No computador, elas seguem com a janela minimizada. No Android, o Chrome perde a internet
  // uns 20 segundos depois de sair da tela e é congelado, a não ser que esteja tocando (docs/ARQUITETURA.md, 16.6).
  function awayText() {
    if (!u.ANDROID) return 'Deixe a Trilha aberta nos dois aparelhos.';
    if (V.nativo?.keeps) return 'Você pode mudar de app ou apagar a tela: as músicas continuam passando.';
    return 'Para mudar de app ou apagar a tela, deixe uma música tocando aqui. Sem ela, o Android para a transferência logo depois, e ela continua quando você voltar.';
  }
  // O Android parou a transferência com a Trilha fora da tela: quando ela continua, na volta, um aviso diz como evitar isso. Uma
  // vez por abertura. O relógio parado é o sinal: com som, ou no app novo, ele não para.
  const STOPPED = 90000;
  let clock = 0, left = false, seen = 0, stalled = false, back = 0, mark = null, told = false;
  const beat = () => {
    stalled ||= Date.now() - seen > STOPPED;
    seen = Date.now();
  };
  document.addEventListener('visibilitychange', () => {
    if (!u.ANDROID || V.nativo?.keeps || told) return;
    clearInterval(clock);
    if (document.hidden) {
      left = !!transfer;
      stalled = false;
      seen = Date.now();
      if (left) clock = setInterval(beat, 5000);
    } else if (left) {
      beat();
      back = stalled ? Date.now() : 0;
      mark = null;
    }
  });
  function again(part) {
    if (!back || told || document.hidden) return;
    if (Date.now() - back > 180000) return void (back = 0);
    const now = part.total + ' ' + part.bytes;
    if (mark == null) mark = now;
    if (mark === now) return; // ainda não passou nada desde a volta
    told = true;
    UI.toast('A transferência parou com a Trilha fora da tela e já continuou. Com uma música tocando, ela não para.', { ms: 9000 });
  }
  async function progress() {
    if (!transfer) return UI.toast('A transferência já terminou.');
    const { id } = transfer;
    const result = await UI.dialog({
      title: 'Transferência de músicas', cls: 'sync-detail',
      body: `<p></p><div class="meter" role="progressbar" aria-label="Progresso"><i></i></div><p class="pair-note">${awayText()}</p>`,
      actions: [{ label: 'Parar', value: 'stop' }, { label: 'Fechar', primary: true }],
      onOpen(box, close) {
        detail = { id, box, close };
        paintTransfer(transfer);
      },
    });
    detail = null;
    if (result === 'stop' && transfer?.id === id) stop(id);
  }
  function progressItems() {
    if (!transfer) return [];
    const down = receiving(transfer.session);
    return [{ label: down ? 'Recebendo músicas' : 'Enviando músicas', icon: down ? 'download' : 'upload', run: progress }];
  }
  // Mantém o aparelho escolhido até o fim. A lista completa fica em Ajustes.
  const tick = u.throttle(() => {
    const active = S.list().filter(p => frac(p.session) != null);
    paintTransfer(active.find(p => p.id === transfer?.id) || active[0]);
    repaint();
  }, 250);
  S.ui.progress = tick;

  /* ---------- avisos do motor ---------- */
  const manual = new Set(); // pares em que a pessoa tocou "Sincronizar agora": avisa o resultado
  S.ui.paired = (pair) => UI.toast(`Conectado com o ${pair.peer.name}`, { ms: 5000 });
  S.ui.done = (pair, r) => {
    if (transfer?.id === pair.id) paintTransfer(null);
    tick();
    const name = pair.peer.name;
    const asked = manual.delete(pair.id);
    if (r.ok) {
      const gone = r.recv.miss - r.recv.perm;
      const bits = [];
      if (r.recv.n) bits.push(`${u.plural(r.recv.n, 'música recebida', 'músicas recebidas')} do ${name}`);
      if (r.sent.n) bits.push(`${u.plural(r.sent.n, 'música enviada', 'músicas enviadas')} para o ${name}`);
      if (bits.length) UI.toast(bits.join(' · '), { ms: 6000 });
      if (r.result.full) UI.toast(`Falta espaço neste aparelho: ${u.plural(r.result.full, 'música não coube', 'músicas não couberam')}. Libere espaço e toque em “Sincronizar agora”, em Ajustes.`, { ms: 9000 });
      else if (asked && gone > 0) UI.toast(goneText(name, gone), { ms: 8000 });
      else if (asked && r.result.soon) UI.toast(`O ${name} ainda está conferindo ${u.plural(r.result.soon, 'música nova', 'músicas novas')}. O que faltar aqui vem em seguida.`, { ms: 7000 });
      else if (asked && r.result.mine) UI.toast(`A Trilha ainda está conferindo ${u.plural(r.result.mine, 'música nova', 'músicas novas')} daqui. O que faltar no ${name} vai em seguida.`, { ms: 7000 });
      else if (asked) UI.toast(`Tudo sincronizado com o ${name}`);
      if (r.result.cellular) UI.toast(`No 4G ou 5G as músicas não vêm: elas chegam quando o ${u.kind()} estiver num Wi-Fi.`, { ms: 7000 });
      if (r.recv.perm) UI.toast(`${u.plural(r.recv.perm, 'música ficou', 'músicas ficaram')} para depois: no ${name}, toque em “Permitir” para a Trilha ler a pasta.`, { ms: 9000 });
      return;
    }
    if (r.why === 'parado' || r.why === 'fechado') return; // desconectou: quem fez isso sabe, e o outro lado lê o aviso de baixo
    if (r.why === 'sem espaço') return UI.toast(`Falta espaço neste aparelho para sincronizar com o ${name}. Libere espaço e toque em “Sincronizar agora”, em Ajustes.`, { ms: 9000 });
    if (r.why === 'arquivo ilegível') return UI.toast(`Não consegui ler ${r.result.bad ? `o arquivo de “${r.result.bad}”` : 'uma das imagens'}: ele pode ter mudado de lugar ou estar com defeito. O envio continua com o resto.`, { ms: 8000 });
    if (r.why === 'trocada') return void (asked && manual.add(pair.id)); // outra tentativa já começou: o resultado vem dela
    if (r.why === 'pausado lá') return UI.toast(`O envio foi pausado no ${name}. Ele continua quando a Trilha abrir de novo lá, ou com “Sincronizar agora” nele.`, { ms: 7000 });
    if (r.recv.total && r.recv.n + r.recv.miss < r.recv.total) return UI.toast(`O envio parou em ${u.num(r.recv.n)} de ${songs(r.recv.total)}. Ele continua quando os dois estiverem abertos.`, { ms: 7000 });
    if (r.sent.total && r.sent.n < r.sent.total) return UI.toast(`O envio para o ${name} parou em ${u.num(r.sent.n)} de ${songs(r.sent.total)}. Ele continua quando os dois estiverem abertos.`, { ms: 7000 });
    if (asked) UI.toast(r.why === 'sem conexão direta' ? `Não deu para conectar direto com o ${name}. ${netWhy(r) || N.state === 'falta' ? 'Veja em Ajustes → Seus aparelhos o que fazer.' : 'Confira se os dois estão abertos e no mesmo Wi-Fi.'}` : `Não deu para sincronizar com o ${name} agora.`, { ms: 7000 });
  };
  S.ui.left = (pair) => UI.toast(`O ${pair.peer.name} se desconectou. As músicas que já passaram continuam aqui.`, { ms: 7000 });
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
  // soon: destas, quantas o outro aparelho ainda está conferindo. Uma ou outra pode já estar aqui: por isso o "até".
  async function askRule(pair, { all, favs, soon = 0, free, from }) {
    const fits = (b) => free == null || b <= free * 0.95;
    const cell = navigator.connection && navigator.connection.type === 'cellular';
    const have = all.n - soon;
    const opt = (val, ic, title, n, bytes) =>
      `<button class="choice" data-choice="${val}">${icon(ic)}<div><b>${title}</b><span>${soon ? 'Até ' : ''}${songs(n)}, ${u.fmtBytes(bytes)}.${fits(bytes) ? '' : ' Não cabem todas: vêm as que couberem.'}</span></div></button>`;
    const v = await UI.dialog({
      title: 'Quais músicas trazer?',
      body: `<p>O ${esc(from)} ${have ? `tem ${songs(have)} que não ${have === 1 ? 'está' : 'estão'} aqui${soon ? ' e ' : '.'}` : ''}${soon ? `ainda está conferindo ${!have ? u.plural(soon, 'música nova', 'músicas novas') : soon === 1 ? 'mais uma' : `outras ${u.num(soon)}`}, que ${soon === 1 ? 'pode vir' : 'podem vir'} em seguida.` : ''}${free != null ? ` Este aparelho tem cerca de ${u.fmtBytes(free)} livres para a Trilha.` : ''}</p>
        ${opt('tudo', 'download', 'Todas as músicas', all.n, all.bytes)}
        ${favs.n && favs.n < all.n ? opt('curtidas', 'heart', 'Só as curtidas e as das playlists', favs.n, favs.bytes) : ''}
        <p class="pair-note">${cell ? `O ${u.kind()} está no 4G ou 5G agora: as músicas começam a vir quando ele estiver num Wi-Fi. ` : ''}Curtidas, playlists, curvas do equalizador e estatísticas ficam iguais nos dois de qualquer jeito. Dá para mudar depois em Ajustes → Seus aparelhos.</p>`,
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
      if (found) return say('Aparelho encontrado. Terminando a conexão…');
      if (!inv) return say('Preparando o código…');
      if ((!net || !net.open) && Date.now() - t0 > 8000) return say('Os servidores de conexão não respondem. Confira a internet deste aparelho.'); // nenhum chegou a ligar
      say('Esperando o outro aparelho…');
    };
    const timer = setInterval(status, 2000);
    UI.dialog({
      title: 'Conectar outro aparelho',
      wide: true,
      body: `<div class="pair"><div class="pair-qr"><span class="pair-ph" aria-hidden="true"></span></div><div>
        <ol class="pair-steps">
          <li>${coarse.matches ? 'No outro aparelho, abra a Trilha' : 'No celular ou tablet, abra a Trilha (o app ou o site)'} em Ajustes → Seus aparelhos e toque em “Ler código”.</li>
          <li>Aponte para este código. Sem a Trilha nele ainda? Use a câmera dele e toque no link que aparecer.</li>
          <li>Deixe a Trilha aberta nos dois enquanto as músicas passam, no mesmo Wi-Fi.</li>
        </ol>
        <p class="pair-note">Conecte só aparelhos seus: com o de outra pessoa, ${MIX}</p>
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
            UI.toast('Link copiado. Abra no outro aparelho.');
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
    const svg = V.qr.svg(inv.url, { ecl: 'M', border: 4, label: 'Código QR para conectar o outro aparelho' });
    const qr = box.querySelector('.pair-qr');
    qr.style.setProperty('--qr', +(/viewBox="0 0 (\d+)/.exec(svg) || [0, 49])[1]); // módulos inteiros: 5 px cada
    qr.innerHTML = svg;
    const copy = box.querySelector('[data-copy]');
    copy.disabled = false;
    if (!box.contains(document.activeElement)) copy.focus({ preventScroll: true });
    status();
  }

  /* ---------- ler o código pela própria Trilha (celular e tablet) ---------- */
  // A câmera da Trilha lê o QR (BarcodeDetector, que o Chrome do Android tem), e a conexão fica no
  // app em que a pessoa está, e não no navegador que a câmera do celular escolher para o link. Sem
  // câmera ou sem leitor: colar o link (o computador tem "Copiar link").
  const codeOf = (text) => {
    const m = /#parear=([A-Za-z0-9_-]{20,30})/.exec(String(text || '')) || /^\s*([A-Za-z0-9_-]{22})\s*$/.exec(String(text || ''));
    return m ? m[1] : null;
  };
  async function qrReader() {
    try {
      if (!('BarcodeDetector' in window)) return null;
      // Sem os serviços do Google no celular, a pergunta pode ficar sem resposta.
      const formats = await Promise.race([BarcodeDetector.getSupportedFormats(), new Promise((r) => setTimeout(r, 3000, []))]);
      return formats.includes('qr_code') ? new BarcodeDetector({ formats: ['qr_code'] }) : null;
    } catch {
      return null;
    }
  }
  let scanning = false;
  async function scan() {
    if (scanning) return;
    if (!S.available) return join('');
    scanning = true;
    let stream = null;
    let timer = 0;
    let over = false;
    const stop = () => {
      over = true;
      clearTimeout(timer);
      if (stream) for (const t of stream.getTracks()) t.stop();
      stream = null;
    };
    const code = await UI.dialog({
      title: 'Ler código',
      body: `<div class="scan"><video playsinline muted></video><span class="scan-frame" aria-hidden="true"></span></div>
        <p class="pair-st" aria-live="polite">Abrindo a câmera…</p>
        <p class="muted scan-help">No seu computador, abra a Trilha em Ajustes → Seus aparelhos → “Conectar outro aparelho” e aponte para o código que aparecer.</p>
        <div class="scan-paste" hidden><input class="field" aria-label="Link do código" placeholder="Cole aqui o link do código" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn primary" data-paste>Conectar</button></div>
        <button class="btn sm ghost" data-show-paste>${icon('link')}Colar o link</button>`,
      actions: [{ label: 'Fechar', value: null }],
      onOpen: async (box, done) => {
        const say = (text) => setText(box.querySelector('.pair-st'), text);
        const paste = box.querySelector('.scan-paste');
        const input = paste.querySelector('input');
        const show = box.querySelector('[data-show-paste]');
        const showPaste = (why) => {
          if (why) say(why);
          const had = document.activeElement === show;
          paste.hidden = false;
          show.hidden = true;
          if (had) (coarse.matches ? box : input).focus(); // o botão some com o foco; no celular, o campo abriria o teclado sozinho
        };
        const tryPaste = () => {
          const c = codeOf(input.value);
          if (c) done(c);
          else say('Este link não é um código da Trilha. No computador, toque em “Copiar link” e cole aqui.');
        };
        const send = `No computador, toque em “Copiar link”, mande para este ${u.kind()} (pelo WhatsApp, por exemplo) e cole aqui.`;
        show.addEventListener('click', () => {
          showPaste(send);
          input.focus();
        });
        paste.querySelector('[data-paste]').addEventListener('click', tryPaste);
        input.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter' || e.isComposing) return;
          e.preventDefault(); // a janela fecha: a mesma tecla acionaria o botão que recebe o foco de volta
          tryPaste();
        });
        if (!hasCam()) return showPaste('Este navegador não abre a câmera aqui. Cole o link do código.');
        const video = box.querySelector('video');
        try {
          stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        } catch (e) {
          const name = e && e.name;
          box.querySelector('.scan').hidden = true;
          return showPaste(
            name === 'NotAllowedError'
              ? `A câmera está bloqueada para a Trilha. Libere ${where('Câmera')}, ou cole o link do código.`
              : name === 'NotFoundError' || name === 'OverconstrainedError'
                ? 'Não achei uma câmera neste aparelho. Cole o link do código.'
                : 'Não deu para abrir a câmera. Cole o link do código.'
          );
        }
        if (over) return stop();
        perm.camera = 'granted';
        video.srcObject = stream;
        video.play().catch(() => {});
        const det = await qrReader();
        if (!det) {
          stop();
          box.querySelector('.scan').hidden = true;
          // No app instalado do iPhone, o app da câmera não serve: o link abriria no navegador, que tem outra biblioteca.
          const app = V.pwa.ios && V.pwa.standalone();
          box.querySelector('.scan-help').hidden = app; // “aponte para o código”
          return showPaste(app ? `Aqui a Trilha não lê códigos pela câmera. ${send}` : `Este navegador não lê códigos pela câmera. Use o app da câmera do ${u.kind()} e toque no link, ou cole o link aqui.`);
        }
        say('Aponte para o código que aparece no computador.');
        let other = 0;
        const tick = async () => {
          if (over) return;
          try {
            if (video.readyState >= 2) {
              for (const r of await det.detect(video)) {
                const c = codeOf(r.rawValue);
                if (c) return done(c);
                if (Date.now() - other > 3000) (other = Date.now()), say('Este código não é da Trilha. Aponte para o código que aparece no computador.');
              }
            }
          } catch {}
          timer = setTimeout(tick, 180);
        };
        tick();
      },
    });
    stop();
    scanning = false;
    if (code) join(code, true);
  }

  /* ---------- quando a conexão direta não abre ---------- */
  // "Permitir no Android": o Chrome e o Android perguntam (V.rede.ask). A Trilha tenta de novo sozinha
  // assim que a permissão chega, por aqui ou pelas configurações do celular (evento 'rede', abaixo).
  async function askLan() {
    const going = N.ask();
    repaint();
    const st = await going;
    repaint();
    return st;
  }
  // Acabou de conectar um aparelho aqui: se falta a permissão, os avisos do navegador e do Android vêm já, em vez de a
  // primeira tentativa falhar em silêncio (V.rede.offer). Com a resposta, a tentativa que começou sem ela recomeça.
  async function allowNow() {
    const going = N.offer();
    await u.sleep(50);
    repaint();
    if ((await going) === undefined) return;
    repaint();
    for (const p of S.list()) if (trying(p) || (p.online && !p.synced && p.fail)) retry(p.id, true);
  }
  async function allowLan(id) {
    if (N.asking) return;
    const st = await askLan();
    if (st !== 'falta') return retry(id, true);
    // Em Ajustes, o caminho pelas configurações do Android já está na linha do aparelho.
    if (!UI.route || UI.route.v !== 'ajustes') UI.toast(`O Android ainda não deu a permissão. Em Ajustes → Seus aparelhos, veja como liberar pelas configurações do ${u.kind()}.`, { ms: 9000 });
  }
  let offered = false; // uma vez por abertura da Trilha
  function offerLan() {
    if (offered || N.asking || !S.ready || !(N.state === 'falta' || (N.unsure() && !N.asked))) return;
    const p = S.list().find((x) => x.online && whyNow(x) === 'android');
    if (!p) return;
    offered = true;
    if (rowSeen()) return; // o botão já está na tela
    UI.toast(`Para trocar músicas com o ${p.name}, ${N.state === 'falta' ? 'falta' : 'pode faltar'} uma permissão do Android.`, { action: 'Permitir', ms: 20000, run: () => allowLan(p.id) });
  }
  V.on('rede', ({ was, now }) => {
    repaint();
    offerLan();
    if (was === 'falta' && now === 'ok' && S.ready) for (const p of S.list()) if (p.online && (p.fail || !p.synced)) retry(p.id, true);
  });
  V.on('sync', offerLan);
  // "Permitir a câmera" (ou "o microfone"): pede a permissão, larga a câmera na hora e tenta de novo.
  async function allowCamera(id) {
    if (!hasCam()) return;
    const name = canShow() || 'camera';
    try {
      const st = await media.getUserMedia(ASK[name].want);
      for (const t of st.getTracks()) t.stop();
      perm[name] = 'granted';
    } catch (e) {
      // Só a permissão interessa: ela pode ter chegado mesmo com a câmera em uso por outro programa ou
      // desligada no Windows.
      perm[name] = await permOf(name).then((st) => st.state, () => (e && e.name === 'NotAllowedError' ? 'denied' : 'prompt'));
      if (perm[name] !== 'granted') {
        repaint();
        return UI.toast(perm[name] === 'denied' ? ASK[name].no : ASK[name].off, { ms: 7000 });
      }
    }
    retry(id, true);
  }
  const retried = new Map(); // par → quando tentou de novo (o botão e o aviso da permissão chegam juntos)
  // Uma permissão que faltava chegou: tenta de novo, já sem o aviso da falha de antes.
  // fresh: também larga uma tentativa que ainda não abriu (começou sem a permissão).
  function retry(id, fresh) {
    const p = S.list().find((x) => x.id === id);
    if (!p || (p.session && !(fresh && trying(p))) || Date.now() - (retried.get(id) || 0) < 5000) return repaint();
    retried.set(id, Date.now());
    S.syncNow(id, fresh, true);
    manual.add(id);
    UI.toast(`Tentando conectar direto com o ${p.name} de novo…`);
  }
  // A permissão chegou por outro caminho (ler o código, as configurações do site): tenta de novo os pares
  // em que o endereço escondido pode ter atrapalhado.
  function retryAfterCamera() {
    if (!S.ready) return;
    for (const p of S.list()) if (hides(p) && ['nomes', 'isolado'].includes(whyNow(p))) retry(p.id, true);
  }
  // "O que fazer": os passos que valem para este par, do mais simples ao que não depende do roteador.
  function helpSteps(p) {
    const n = (p.fail && p.fail.net) || { mine: [], peer: [] };
    const here = coarse.matches;
    const there = isPhone(p.name);
    const steps = [];
    if (there) steps.push([`Abra a Trilha no ${p.name} e deixe na tela.`, 'Com a tela apagada ou outro app na frente, ele pode segurar a conexão.']);
    else steps.push([`Deixe a Trilha aberta no ${p.name}${here ? ' e esta tela acesa' : ' e aqui'}.`, '']);
    // A permissão do Android vem antes do roteador: sem ela, a rede não tem culpa nenhuma, e parece que tem.
    if (N.android ? N.report() === 'falta' || N.report() === 'talvez' : doubt(p))
      steps.push([
        `${N.android ? `Nas configurações deste ${u.kind()}` : `Nas configurações do ${p.name}`}, permita “Dispositivos por perto” ao navegador.`,
        `Fica em Apps → ${N.android && N.browser ? N.browser : 'o navegador em que você abre a Trilha'} → Permissões. Se já estiver permitida, negue e permita de novo. Essa opção existe desde o Android 17.`,
      ]);
    steps.push(['Ligue os dois no mesmo roteador,', 'pelo Wi-Fi ou pelo cabo. Rede de convidados não serve, e uma VPN ligada atrapalha.']);
    if (here || there) steps.push([`Desligue e ligue o Wi-Fi ${there ? `do ${p.name}` : 'deste aparelho'}.`, 'Às vezes ele deixa de ouvir os outros aparelhos da rede.']);
    // Um computador que esconde o endereço e não tem como pedir a permissão: sem câmera nem microfone, ou negada.
    const hidden = (kinds) => kinds.includes('mdns') && !kinds.includes('ip');
    if (hidden(n.mine) && !here) {
      const ask = canShow();
      const no = perm.camera === 'denied' ? ['a câmera', 'Câmera'] : ['o microfone', 'Microfone'];
      steps.push([
        'Deixe o navegador mostrar o endereço deste computador aos seus aparelhos.',
        ask ? `Toque em “${ASK[ask].label}”, em Ajustes → Seus aparelhos.` : perm.camera === 'denied' || perm.microphone === 'denied' ? `Libere ${no[0]} para a Trilha ${where(no[1])}.` : `Ligue um fone com microfone e toque em “Permitir o microfone”, que aparece em Ajustes → Seus aparelhos. Sem um fone, permita a câmera para a Trilha ${where('Câmera')}.`,
      ]);
    } else if (hidden(n.peer) && !there)
      steps.push(p.show ? [`No ${p.name}, toque em “${ASK[p.show].label}”,`, 'em Ajustes → Seus aparelhos. Com essa permissão, este aparelho consegue achá-lo.'] : [`No ${p.name}, abra Ajustes → Seus aparelhos`, 'e veja se há uma permissão para dar ou um botão “O que fazer”.']);
    if (here !== there) steps.push(['Se nada disso resolver, use um cabo USB.', `Ligue ${there ? `o ${p.name}` : 'este aparelho'} ao computador e, nas configurações dele, procure por “ancoragem” (ou “tethering”) e ligue a opção USB. Os dois passam a se falar pelo cabo. Deixe o Wi-Fi ligado, para não gastar os dados móveis.`]);
    return steps;
  }
  async function help(id) {
    const p = S.list().find((x) => x.id === id);
    if (!p) return;
    if (looked) look(); // um fone ligado agora há pouco
    const v = await UI.dialog({
      title: `Para o ${p.name} se conectar`,
      body: `<ol class="pair-steps">${helpSteps(p).map(([b, t]) => `<li><b>${esc(b)}</b> ${esc(t)}</li>`).join('')}</ol><p class="pair-note">Enquanto isso, curtidas, playlists e escutas continuam passando pela internet.</p>`,
      actions: [{ label: 'Fechar', value: '' }, { label: 'Tentar agora', primary: true, value: 'ja' }],
    });
    if (v === 'ja') syncNow(id);
  }
  // "Copiar detalhes": o que cada lado ofereceu, sem endereço nenhum (para mandar a quem ajuda).
  async function copyDetails(id) {
    const p = S.list().find((x) => x.id === id);
    const f = p && p.fail;
    if (!f) return;
    const n = f.net || {};
    const yes = (v) => (v === true ? 'sim' : v === false ? 'não' : 'não deu para saber');
    const kinds = (a) => (a && a.length ? a.join(', ') : 'nenhum');
    const lan = (st) => ({ falta: 'falta a permissão do Android', ok: 'liberada', talvez: 'pode faltar a permissão do Android (não deu para conferir)' })[st] || 'não se aplica';
    const there = p.lan || n.peerLan; // de um tablet de antes da 2.8.13, no modo computador, o "liberada" não tinha prova
    const via = p.via && `${new Date(p.via.at).toLocaleString('pt-BR')} · daqui ${p.via.mine}, de lá ${p.via.peer}${p.via.ip ? ` · IPv${p.via.ip}` : ''}${p.via.sought ? ' · achado na procura' : ''}${p.via.fails ? ` · depois de ${u.plural(p.via.fails, 'falha', 'falhas')}` : ''}`;
    const tries = (t) => (t ? `${t.out} enviadas, ${t.back} respondidas, ${t.seen} recebidas, ${t.lan} pelo Wi-Fi` : 'não informadas');
    const media1 = (name) => `${perm[name]}${looked && !gear[name] ? ' (não tem)' : ''}`;
    const text = [
      `Trilha ${V.versao} · conexão direta com o ${p.name} · ${new Date(f.at).toLocaleString('pt-BR')}`,
      `Resultado: ${f.why}${netWhy(f, p) ? ` (motivo provável: ${netWhy(f, p)})` : ''}`,
      `Falhas seguidas: ${p.fails} · última conexão que abriu: ${via || 'nenhuma ainda'}`,
      `Este aparelho: ${S.me ? S.me.name : '?'}${N.os ? ` · ${N.os}` : ''} · rede: ${n.myNet || 'não informada'} · rede local: ${lan(n.lan)}${n.lan === 'falta' && N.ms >= 0 ? ` (recusada em ${N.ms} ms)` : ''}, no navegador ${n.site || 'não informada'} · câmera: ${media1('camera')} · microfone: ${media1('microphone')} · instalado: ${V.nativo.on ? 'app do Android' : matchMedia('(display-mode: standalone)').matches ? 'sim' : 'não'}`,
      `O outro: Trilha ${n.peerVer || 'anterior à 1.6.1'}${p.os ? ` · ${p.os}` : ''} · rede: ${n.peerNet || 'não informada'} · rede local: ${there === 'ok' && doubt(p) ? 'liberada, sem prova' : lan(there)} · na tela agora: ${p.front == null ? 'não informado' : yes(p.front)}`,
      `Endereços daqui: ${kinds(n.mine)} · de lá: ${kinds(n.peer)}`,
      `Convite chegou ao outro lado: ${yes(n.gotPeer)} · chegou a conectar: ${yes(n.up)} · mesma saída para a internet: ${yes(n.same)} · estado final: ${n.ice || '?'}`,
      `Mesma rede de casa: ${yes(n.apart == null ? null : !n.apart)} · endereços procurados na rede: ${n.sought || 0} daqui, ${(p.last && p.last.sought) || 0} de lá`,
      `Tentativas daqui: ${tries(n.tries)}`,
      `Tentativas de lá: ${p.last ? `${tries(p.last.tries)} · estado final: ${p.last.ice || '?'}` : 'não informadas'}`,
      `Navegador: ${navigator.userAgent}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      UI.toast('Detalhes copiados. Cole na conversa com quem está ajudando.');
    } catch {
      UI.dialog({ title: 'Detalhes da conexão', body: `<pre class="dev-details">${esc(text)}</pre>`, actions: [{ label: 'Fechar', primary: true }] });
    }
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
    // Link do QR aberto nesta cópia parada (outra cópia da Trilha tem a vez, copias.js): toma a vez e
    // recarrega com o código ainda no endereço; ao abrir de novo, ele sai como sempre.
    if (V.copia && V.copia.dormant && /^#parear=/.test(location.hash)) return void V.copia.take();
    const code = takeCode();
    if (code == null) return;
    if (booted) join(code);
    else pending = code;
  });
  const JOIN_ERR = {
    invalido: 'Este código não funciona. No computador, toque em “Conectar outro aparelho” de novo e leia o código novo.',
    self: 'Este link é do próprio aparelho que mostra o código. Leia o código com o outro aparelho, ou abra o link nele.',
    rede: 'Não consegui falar com os servidores de conexão. Confira a internet deste aparelho e leia o código de novo.',
    tempo: 'O outro aparelho não respondeu. Confira se o código ainda aparece na tela dele e leia de novo.',
  };
  // direct: a pessoa leu o código pela Trilha (já decidiu conectar; não pergunta de novo).
  async function join(code, direct) {
    if (joining) return;
    if (!S.available)
      return UI.dialog({ title: 'Não dá para conectar aqui', body: `<p>${WHY[S.why] || WHY.navegador}</p>`, actions: [{ label: 'Fechar', primary: true }] });
    joining = true;
    try {
      const go = direct || await UI.dialog({
        title: 'Conectar aparelhos?',
        body: `<p>Este link conecta este aparelho ao que mostrou o código, como o seu computador. Conectados, os dois passam a ter as mesmas curtidas, playlists, curvas do equalizador e estatísticas, e você escolhe quais músicas trazer de lá.</p><p>Se o outro aparelho for de outra pessoa, cancele: ${MIX}</p>${V.pwa.homeFirst() ? '<p>Por este link, as músicas vão ficar só nesta aba do navegador. Para usar a Trilha pela Tela de Início, instale antes (veja como em Ajustes → Aplicativo e sobre) e conecte por lá.</p>' : ''}`,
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
        allowNow();
      } catch (e) {
        close('fim');
        if (e && e.code === 'cancelado') return;
        await UI.dialog({ title: 'Não deu para conectar', body: `<p>${esc(JOIN_ERR[e && e.code] || 'Algo deu errado. Leia o código de novo.')}</p>`, actions: [{ label: 'Fechar', primary: true }] });
      }
    } finally {
      joining = false;
    }
  }
  // Depois de conectar: Seus aparelhos à vista (é onde aparece o andamento).
  const showSection = () => UI.openSetting('sync');

  /* ---------- ações (app.js liga os botões) ---------- */
  async function syncNow(id) {
    let p = S.list().find((x) => x.id === id);
    if (!p) return;
    // Sem a permissão do Android, a tentativa só gastaria tempo: pede antes. Sem ela, tenta mesmo assim
    // (a conferência pode errar, js/rede.js).
    if (p.online && !N.asking && (!p.session || trying(p)) && whyNow(p) === 'android' && N.state === 'falta') {
      if ((await askLan()) === 'ok') return retry(id, true);
      if (!(p = S.list().find((x) => x.id === id))) return;
    }
    if (p.session) return UI.toast(trying(p) ? `A Trilha já está tentando conectar com o ${p.name}.` : 'A sincronização já está em andamento.');
    const lacks = p.online && whyNow(p) === 'android-la';
    S.syncNow(id);
    if (p.online) {
      manual.add(id);
      if (!lacks && away(p)) return UI.toast(`Sincronizando com o ${p.name}… A Trilha está fora da tela nele: se demorar, abra-a lá.`, { ms: 7000 });
      UI.toast(lacks ? `Falta uma permissão no ${p.name}. Nele, abra a Trilha em Ajustes → Seus aparelhos e toque em “Permitir no Android”.` : `Sincronizando com o ${p.name}…`, lacks ? { ms: 8000 } : undefined);
    } else UI.toast(`O ${p.name} não está aberto agora. As mudanças ficam guardadas e chegam lá quando ele abrir a Trilha.`, { ms: 6000 });
  }
  async function unpair(id) {
    const p = S.pairs.find((x) => x.id === id);
    if (!p) return;
    const name = p.peer.name;
    if (!(await UI.confirmDlg(`Desconectar o ${name}?`, 'Os dois param de acertar curtidas, playlists, curvas do equalizador e escutas entre si. As músicas que já passaram continuam nos dois aparelhos.', 'Desconectar', true))) return;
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
    if (transfer?.id === id) paintTransfer(null);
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

  V.devices = { start, section, invite, join, scan, allowLan, allowCamera, help, copyDetails, syncNow, unpair, setRule, stop, progress, progressItems, forget, removeNote, paired: () => (S.ready ? S.pairs.length : 0), pairing: () => inviting || joining, joining: () => joining, hasCode: () => pending != null };
})();
