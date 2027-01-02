/* Trilha · rede.js
 * A permissão que este aparelho precisa para falar com os outros do mesmo Wi-Fi (V.rede).
 *
 * Android 17: um app só troca dados com a rede local com a permissão "Dispositivos por perto", e isso
 * vale para o navegador (vale quando ele mira o Android 17, como o Chrome 159). Sem ela, a conexão
 * direta não abre e ninguém avisa: o WebRTC não pede a permissão, os dois aparelhos ficam tentando sem
 * resposta, e parece defeito do Wi-Fi. O app da Trilha (APK) não muda isso: ele abre o site no Chrome,
 * e a permissão que vale é a do Chrome. Fontes em docs/REFERENCIAS.md; por dentro em
 * docs/ARQUITETURA.md, 16.12.
 *
 *   check()   descobre se ela falta, sem mostrar aviso nenhum. Quem tenta é o service worker (sw.js):
 *             um pedido sem página não tem onde mostrar a pergunta, e o Chrome só o recusa.
 *             O Android só segura o pedido, e ele acabaria em "tempo esgotado"; quem descobre o motivo é
 *             o Chrome, que pergunta ao sistema, e nem todo navegador faz isso na hora. Por isso só vale
 *             'ok' com prova: o roteador respondeu, ou uma conexão direta abriu. Até a 2.8.12, um pedido
 *             que ficava esperando valia 'ok', e um tablet com a permissão negada se dizia liberado.
 *   ask()     pede: um pedido feito pela página faz o Chrome perguntar "Conectar a dispositivos por
 *             perto?" e, em seguida, o próprio Android. Com a permissão dada, nada aparece.
 *   offer()   o mesmo, sem botão, quando a pessoa acabou de conectar um aparelho.
 *   works()   uma conexão direta abriu: não falta nada.
 *   unsure()  pode faltar: um Android que exige, ou que não diz a versão, e nenhuma prova.
 *   report()  o que contar ao outro aparelho: 'falta', 'ok', 'talvez' (pode faltar) ou ''.
 *
 * state  'falta' (o Android não deixa), 'ok' (deixa) ou '' (não se aplica, ou não deu para saber).
 * ms     em quanto tempo a última conferência foi recusada ("Copiar detalhes"): o Android recusa em
 *        poucos milissegundos, antes de o pedido sair; um roteador que recusa demora a ida e a volta.
 * site   a permissão "Rede local" que o navegador dá a este site: granted, denied, prompt ou ''.
 * Evento 'rede': state ou site mudou.
 */
(() => {
  const V = window.V;
  const NEED = 17; // a versão do Android que passou a exigir a permissão
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  const uad = nav.userAgentData;
  const ua = nav.userAgent || '';

  const N = { android: false, ver: 0, os: '', browser: '', state: '', site: '', ms: -1, asked: false, asking: false };
  V.rede = N;

  N.android = V.u.ANDROID || !!(uad && uad.platform === 'Android');
  const names = uad && Array.isArray(uad.brands) ? uad.brands.map((b) => b.brand) : [];
  const known = [['Microsoft Edge', 'Edge'], ['Samsung Internet', 'Samsung Internet'], ['Brave', 'Brave'], ['Opera', 'Opera'], ['Google Chrome', 'Chrome']].find(([brand]) => names.includes(brand));
  N.browser = known ? known[1] : /Firefox\//.test(ua) ? 'Firefox' : '';
  // A versão de verdade do sistema: o texto do Chrome diz "Android 10" e "Windows 10" para todos. O
  // Firefox não tem userAgentData, e nele o texto traz a versão (menos quando é 10, que pode ser fixo). Num
  // tablet no modo computador (util.js), a página não sabe a versão: ela fica em 0 até o service worker dizer
  // (check), porque esse modo vale para a aba, e não para ele.
  const version = (async () => {
    const m = /Android (\d+)/.exec(ua);
    if (N.android) N.ver = m && +m[1] > 10 ? +m[1] : 0;
    try {
      const v = parseInt((await uad.getHighEntropyValues(['platformVersion'])).platformVersion, 10) || 0;
      if (N.android) N.ver = v || N.ver;
      else if (uad.platform === 'Windows' && v) N.os = v >= 13 ? 'Windows 11' : 'Windows 10';
    } catch {}
    if (N.android) N.os = N.ver ? 'Android ' + N.ver : 'Android';
  })();

  // Este aparelho pode precisar da permissão: Android 17 ou mais novo, ou uma versão que não deu para saber.
  // O app que toca a música (nativo.js) é feito para o Android 16, e a exigência só vale para quem é feito para o 17.
  const free = V.nativo.on;
  if (free) N.state = 'ok';
  const gated = () => N.android && !free && (!N.ver || N.ver >= NEED);
  // Nenhuma prova de que a permissão está lá, num Android que exige ou que não diz a versão.
  N.unsure = () => N.state === '' && gated() && netType() !== 'cellular';
  N.report = () => N.state || (N.unsure() ? 'talvez' : '');

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const netType = () => (nav.connection && nav.connection.type) || '';
  function set(st) {
    if (N.state === st) return;
    const was = N.state;
    N.state = st;
    V.emit('rede', { was, now: st });
  }

  let proven = false; // uma conexão direta já abriu nesta página, na rede de agora
  N.works = () => {
    proven = true;
    if (N.android) set('ok');
  };

  // O endereço deste aparelho no Wi-Fi: a conferência e o pedido precisam dele, porque o Android só segura os endereços da
  // rede em que o aparelho está. No Android, o navegador o mostra sem permissão nenhuma a uma conexão WebRTC, também sem
  // conectar com ninguém. Não sai daqui. saw: o que a conexão de verdade já viu (sync.js).
  const HOME = /^(10\.\d+|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d+\.\d+$/;
  let me = '';
  let refused = ''; // o endereço que este aparelho tinha quando a falta foi vista
  N.saw = (addr) => {
    if (HOME.test(addr)) me = addr;
  };
  function locate() {
    if (me || typeof RTCPeerConnection !== 'function') return me;
    return new Promise((resolve) => {
      let pc = null;
      const end = () => {
        clearTimeout(t);
        try {
          pc.close();
        } catch {}
        resolve(me);
      };
      const t = setTimeout(end, 1500);
      try {
        pc = new RTCPeerConnection({ iceServers: [] });
        pc.onicecandidate = (e) => {
          const c = e.candidate;
          if (!c) return end();
          const p = String(c.candidate).split(/\s+/);
          // A operadora e as VPNs usam as mesmas faixas: o custo as entrega (atHome, em sync.js). Sem a câmera permitida, o
          // Chrome do Android dá 999, "não sei", ao endereço por onde o aparelho sai para a internet.
          const cost = +p[p.indexOf('network-cost') + 1] || 0;
          if (p.includes('host') && HOME.test(p[4]) && cost % 10 !== 1 && !(cost >= 100 && cost < 990)) {
            N.saw(p[4]);
            end();
          }
        };
        pc.createDataChannel('x');
        pc.setLocalDescription().catch(end);
      } catch {
        end();
      }
    });
  }
  // Um endereço da rede daqui em que quase nunca há um aparelho. O hotspot de um iPhone só tem 16.
  const spare = () => (/^172\.20\.10\./.test(me) ? '172.20.10.14' : me.replace(/\.\d+$/, '.250'));

  // Pergunta ao service worker: 'falta', 'ok' ou '' (sem service worker, ou um de antes da 2.8.13, que dizia 'ok' a todos).
  // Na primeira abertura depois de uma atualização, quem recebe a pergunta ainda é o service worker
  // antigo, que não conhece a mensagem: quando o novo assume (resend), a pergunta vai de novo, para ele.
  let resend = null;
  async function probe() {
    if (netType() === 'cellular') return ''; // no 4G não há rede local
    let sw = null;
    try {
      const c = nav.serviceWorker;
      sw = c && (c.controller || ((await c.getRegistration()) || {}).active);
    } catch {}
    if (!sw) return '';
    await locate();
    return new Promise((resolve) => {
      const end = (r) => {
        clearTimeout(t);
        resend = null;
        N.ms = r && r.ms >= 0 ? r.ms : -1;
        // A versão do Android, que a página de um tablet no modo computador não sabe (2.8.13).
        if (r && r.ver > 0 && N.android && !N.ver) {
          N.ver = r.ver;
          N.os = 'Android ' + r.ver;
        }
        if (!r || r.v !== 2 || !gated()) return resolve('');
        // Faltava, e a mesma rede deixou de recusar: a permissão chegou, mesmo que ninguém tenha respondido.
        if (r.mute && N.state === 'falta' && me === refused) return resolve('ok');
        if (r.st === 'falta') refused = me;
        resolve(r.st === 'falta' || r.st === 'ok' ? r.st : '');
      };
      const t = setTimeout(end, 12000, null);
      const send = (to) => {
        const ch = new MessageChannel();
        ch.port1.onmessage = (e) => (ch.port1.close(), end(e.data));
        to.postMessage({ t: 'rede-local', me }, [ch.port2]);
      };
      resend = () => nav.serviceWorker.controller && send(nav.serviceWorker.controller);
      send(sw);
    });
  }
  let wanted = false; // alguém já quis saber: há um aparelho conectado
  let running = null;
  N.check = () => {
    wanted = true;
    if (!running)
      running = (async () => {
        await version;
        if (!proven && gated() && !(V.copia && V.copia.dormant)) {
          const st = await probe();
          if (!proven) set(st);
        }
        return N.state;
      })().finally(() => (running = null));
    return running;
  };

  // Pede a permissão e devolve como ficou. O pedido da página fica parado enquanto a pessoa responde aos
  // avisos, e termina se ela recusa ou se o navegador não pergunta nada; se ela aceita, ou se já tinha aceitado,
  // fica esperando a resposta que não vem. Por isso confere de tempos em tempos.
  let waiting = null;
  async function request() {
    await version;
    if (!gated() || (await N.check()) === 'ok' || !gated()) return N.state;
    const ac = new AbortController();
    const t0 = Date.now();
    let over = false;
    await locate();
    fetch(`https://${me ? spare() : '192.168.1.250'}/`, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: ac.signal })
      .catch(() => {})
      .then(() => (over = true));
    while (!over && Date.now() - t0 < 60000) {
      await wait(700);
      const st = await N.check();
      // Sem prova de nada: dá tempo aos avisos (com um deles na tela, a página perde o foco), segue e tenta.
      if (st === 'ok' || (st === '' && Date.now() - t0 > 15000 && document.hasFocus())) break;
    }
    ac.abort();
    N.asked = true;
    return N.check();
  }
  N.ask = () => {
    N.asking = true;
    if (!waiting)
      waiting = request().finally(() => {
        waiting = null;
        N.asking = false;
        if (N.state === 'falta' || N.unsure()) follow();
      });
    return waiting;
  };
  // A pessoa acabou de conectar um aparelho aqui: se a permissão falta, o navegador pergunta já, antes de a
  // primeira tentativa falhar. Se ela está dada, o pedido não mostra nada. Uma vez por abertura da Trilha.
  let offered = false;
  N.offer = async () => {
    if (offered || N.asked || N.asking) return;
    offered = true;
    await N.check();
    if (N.report() === 'falta' || N.report() === 'talvez') return N.ask();
  };
  // Ainda falta: a pessoa pode aceitar um aviso que continuou na tela. Confere por mais 2 minutos.
  async function follow() {
    const until = Date.now() + 120000;
    while (!proven && N.report() !== 'ok' && gated() && !waiting && Date.now() < until) {
      await wait(N.state === 'falta' ? 3000 : 8000);
      if (document.visibilityState === 'visible') await N.check();
    }
  }

  // Voltou das configurações do celular ou o service worker novo assumiu: confere de novo.
  const again = () => wanted && !proven && N.state !== 'ok' && N.check();
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && again());
  try {
    if (nav.serviceWorker && nav.serviceWorker.addEventListener) nav.serviceWorker.addEventListener('controllerchange', () => (resend ? resend() : again()));
  } catch {} // numa moldura isolada, até perguntar pelo service worker é um erro
  // Trocou de rede (4G para Wi-Fi, por exemplo): o que se sabia era da outra. O evento também vem quando
  // só a velocidade muda.
  let type = netType();
  if (nav.connection && nav.connection.addEventListener)
    nav.connection.addEventListener('change', () => {
      if (netType() === type) return;
      type = netType();
      proven = false;
      me = '';
      setTimeout(() => wanted && N.check(), 1500);
    });

  // A permissão "Rede local" do navegador para este site. Hoje o Chrome não a exige da conexão direta,
  // mas já tem isso pronto e desligado. Só o nome 'local-network': em versões antigas do Chrome,
  // perguntar por 'local-network-access' derrubava a página.
  if (nav.permissions && nav.permissions.query)
    nav.permissions
      .query({ name: 'local-network' })
      .then((st) => {
        const read = () => ((N.site = st.state), V.emit('rede', { was: N.state, now: N.state }));
        N.site = st.state;
        st.addEventListener('change', read);
      })
      .catch(() => {});
})();
