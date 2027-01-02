// Laboratório: o que o Chrome de um Android 17 faz sem a permissão "Dispositivos por perto". Só neste ramo.
//   node lab/permissao.mjs <estados separados por vírgula>   (permitida, nova, negada, fixa)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const estados = (process.argv[2] || 'permitida,nova,negada,fixa').split(',');
const root = path.resolve(import.meta.dirname, '..');
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT + '/index.mjs').href);
const { startServer } = await import(pathToFileURL(root + '/tests/servidor.mjs').href);
const PORT = 8099, PKG = 'com.android.chrome', PERM = 'android.permission.ACCESS_LOCAL_NETWORK';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)} s]`, ...a);
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', timeout: 60000 }); return (r.stdout || '') + (r.stderr || ''); };
const sh = (c) => adb('shell', c).trim();
fs.mkdirSync('/tmp/fotos', { recursive: true });
const foto = (n) => fs.writeFileSync(`/tmp/fotos/${n}.png`, spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26 }).stdout);
const tela = () => { sh('uiautomator dump /sdcard/u.xml'); const x = sh('cat /sdcard/u.xml'); return [...x.matchAll(/<node [^>]*>/g)].map((m) => m[0]).map((n) => ({ t: (n.match(/ text="([^"]*)"/) || [])[1] || (n.match(/content-desc="([^"]*)"/) || [])[1], pkg: (n.match(/package="([^"]*)"/) || [])[1], b: (n.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/) || []).slice(1).map(Number), click: /clickable="true"/.test(n) })).filter((n) => n.t); };

const site = '/tmp/site';
fs.rmSync(site, { recursive: true, force: true });
fs.cpSync(fs.realpathSync(process.env.SITE || root), site, { recursive: true, filter: (f) => !/\/(\.git|android|lab|node_modules|docs)(\/|$)/.test(f) });
const idx = fs.readFileSync(site + '/index.html', 'utf8');
fs.writeFileSync(site + '/index.html', idx.replace(/<script/, `<script>window.__trilhaSync={relays:['ws://'+location.host+'/relay'],ice:[]};</script>\n<script`));
// O service worker também mede cada endereço à parte.
fs.appendFileSync(site + '/sw.js', `
self.addEventListener('message', (e) => { if (e.data && e.data.t === 'medir') e.waitUntil(Promise.all(e.data.urls.map(async (u) => { const t = performance.now(); let r; try { const ac = new AbortController(); const x = setTimeout(() => ac.abort(), e.data.ms); const q = await fetch(u, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: ac.signal }); clearTimeout(x); r = 'respondeu ' + q.type; } catch (q) { r = q.name + ': ' + q.message; } return [u, Math.round(performance.now() - t), r]; })).then((r) => e.ports[0].postMessage(r))); });`);
{ const w = fs.readFileSync(site + '/sw.js', 'utf8'); const x = w.replace("(m[2] === '1' ? [] : [1])", '[2]').replace("(m[2] === '1' ? [] : [`${m[1]}.1`])", '[`${m[1]}.2`]'); fs.writeFileSync(site + '/sw.js', x); log('sw.js:', x !== w ? 'o de agora, com o roteador em .2' : w.includes('v: 2') ? 'NÃO TROCOU O ROTEADOR' : 'o de antes'); }
// O que o tablet manda a 10.0.2.2 sai em 127.0.0.1 na máquina de fora: daqui vai para o endereço em que o Chromium do computador ouve.
const MEU = spawnSync('bash', ['-c', "ip -4 route get 1.1.1.1 | grep -oP 'src \\K\\S+'"], { encoding: 'utf8' }).stdout.trim();
log('computador em', MEU, spawnSync('sudo', ['iptables', '-t', 'nat', '-I', 'OUTPUT', '-d', '127.0.0.1', '-p', 'udp', '--dport', '1024:65535', '-j', 'DNAT', '--to-destination', MEU], { encoding: 'utf8' }).stderr);
const srv = await startServer({ root: site, port: PORT, host: '0.0.0.0', board: true });

const dir = '/tmp/musicas/Artista/Album';
fs.mkdirSync(dir, { recursive: true });
for (let i = 1; i <= 6; i++) { const n = 16000 * 3, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let k = 0; k < n; k++) b.writeInt16LE(Math.round((Math.random() * 2 - 1) * 3000), 44 + k * 2); fs.writeFileSync(`${dir}/0${i} - Faixa ${i}.wav`, b); }

const br = await chromium.launch({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns'] });
async function pc() {
  const ctx = await br.newContext();
  // Na rede do emulador, a máquina de fora é 10.0.2.2, e o que chega nela sai em 127.0.0.1. O convite do computador mostra
  // só esse endereço: para o Android, ele é um vizinho do mesmo Wi-Fi.
  await ctx.addInitScript(() => {
    const d = Object.getOwnPropertyDescriptor(RTCPeerConnection.prototype, 'localDescription');
    Object.defineProperty(RTCPeerConnection.prototype, 'localDescription', { get() { const x = d.get.call(this); return x && { type: x.type, sdp: x.sdp.split('\r\n').filter((l) => !/^a=candidate/.test(l) || / udp /i.test(l) && / (?!127\.)\d+\.\d+\.\d+\.\d+ \d+ typ host/.test(l)).map((l) => l.replace(/ (\d+\.\d+\.\d+\.\d+) (\d+) typ host/, ' 10.0.2.2 $2 typ host')).join('\r\n') }; } });
  });
  const p = await ctx.newPage();
  await p.goto(`http://127.0.0.1:${PORT}/`);
  await p.waitForFunction(() => window.V && V.sync && V.lib && V.store, null, { timeout: 60000 });
  await p.waitForTimeout(1500);
  await p.setInputFiles('#in-folder', '/tmp/musicas');
  await p.waitForFunction(() => !V.lib.importing && V.lib.tracks.size >= 6, null, { timeout: 60000 });
  return p;
}

/* DevTools do celular, com os eventos */
const cdp = async (url) => {
  const ws = new WebSocket(url);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('ws')); setTimeout(() => j(new Error('ws tempo')), 15000); });
  let n = 0; const esp = new Map(), ev = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { esp.get(m.id)?.(m); esp.delete(m.id); } else ev.push(m); };
  const send = (method, params = {}, ms = 60000) => new Promise((r, j) => { const id = ++n; esp.set(id, (m) => (m.error ? j(new Error(JSON.stringify(m.error))) : r(m.result))); ws.send(JSON.stringify({ id, method, params })); setTimeout(() => esp.delete(id) && j(new Error('sem resposta: ' + method)), ms); });
  const run = async (fn, arg, ms) => { const m = await send('Runtime.evaluate', { expression: `(${fn})(${JSON.stringify(arg ?? null)})`, awaitPromise: true, returnByValue: true, userGesture: true }, ms); if (m.exceptionDetails) throw new Error(JSON.stringify(m.exceptionDetails).slice(0, 500)); return m.result.value; };
  return { send, run, ev, close: () => ws.close() };
};
async function alvo(tipo, ms = 90000) {
  let visto = '';
  for (const fim = Date.now() + ms; Date.now() < fim; await sleep(1200)) {
    try {
      adb('forward', 'tcp:9333', 'localabstract:chrome_devtools_remote');
      const l = await (await fetch('http://127.0.0.1:9333/json', { signal: AbortSignal.timeout(8000) })).json();
      visto = JSON.stringify(l.map((x) => [x.type, x.url]));
      const p = l.find((x) => x.type === tipo && x.url.includes(`:${PORT}`));
      if (p) return cdp(p.webSocketDebuggerUrl);
    } catch (e) { visto = e.message; }
  }
  foto('sem-' + tipo);
  throw new Error(`celular: ${tipo} não apareceu: ${visto}`);
}

log('android', sh('getprop ro.build.version.release'), 'sdk', sh('getprop ro.build.version.sdk_full'), '| tela', sh('wm size'), sh('wm density'));
log('chrome', sh(`dumpsys package ${PKG} | grep -E "versionName|targetSdk" | sort -u`).replace(/\s+/g, ' '), '| pede:', sh(`dumpsys package ${PKG} | grep -i -E "LOCAL_NETWORK|NEARBY"`).replace(/\s+/g, ' '));
log('compat', sh('dumpsys platform_compat | grep -i -E "LOCAL_NET"'));
if (process.env.FORCAR) for (const nome of ['RESTRICT_LOCAL_NETWORK', 'ENFORCE_LOCAL_NETWORK_PERMISSION']) log('forçar', nome, sh(`am compat enable ${nome} ${PKG}`));
log('redes', sh('ip -4 addr | grep inet'), '|', sh('dumpsys connectivity | grep -E "Active default network"'));
adb('reverse', `tcp:${PORT}`, `tcp:${PORT}`);
sh(`echo "chrome --disable-fre --no-first-run --no-default-browser-check ${process.env.LINHA || ''}" > /data/local/tmp/chrome-command-line`);
sh(`am set-debug-app --persistent ${PKG}`);

const IP = sh('ip -4 route show table all | grep default').match(/via (\S+)/)?.[1] || '10.0.2.2';
const URLS = [`https://${IP}/`, 'https://10.0.2.250/', 'https://10.0.2.251/', 'https://192.168.0.250/', 'https://192.168.1.250/', 'https://192.168.15.250/', 'https://10.0.0.250/', 'https://172.16.255.250/', 'https://192.0.2.1/'];
for (const estado of estados) {
  console.log(`\n================ ${estado} ================`);
  try {
    sh(`pm clear ${PKG}`);
    sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`);
    for (const q of [PERM, 'android.permission.NEARBY_WIFI_DEVICES']) {
      if (estado === 'permitida') log('grant', q, sh(`pm grant ${PKG} ${q}`) || 'ok');
      else log('revoke', sh(`pm revoke ${PKG} ${q}`).slice(0, 300) || 'ok');
      if (estado === 'negada') log('flag', sh(`pm set-permission-flags ${PKG} ${q} user-set`) || 'ok');
      if (estado === 'fixa') log('flag', sh(`pm set-permission-flags ${PKG} ${q} user-set user-fixed`) || 'ok');
    }
    // O Chrome desta imagem mira o Android 16, e o sistema não deixa tirar dele a permissão: quem barra é o appops do uid,
    // o mesmo que o Android muda quando a pessoa nega.
    log('appops', sh(`cmd appops set --uid ${PKG} ACCESS_LOCAL_NETWORK ${estado === 'permitida' ? 'allow' : 'ignore'}`) || 'ok', sh(`cmd appops get ${PKG} ACCESS_LOCAL_NETWORK`).replace(/\s+/g, ' '));
    log('bpf', sh('dumpsys connectivity trafficcontroller 2>/dev/null | grep -i -A6 "local.*net\\|lnp" | head -30'));
    log('permissão', sh(`dumpsys package ${PKG} | grep -i "LOCAL_NETWORK.*granted"`), '| appops', sh(`cmd appops get ${PKG} ACCESS_LOCAL_NETWORK`).replace(/\s+/g, ' '));
    sh(`am start -n ${PKG}/com.google.android.apps.chrome.Main -a android.intent.action.VIEW -d http://localhost:${PORT}/#ajustes`);
    let c = await alvo('page');
    for (let i = 0; i < 60 && !(await c.run(() => !!(window.V && V.sync && V.rede && V.sync.join)).catch(() => false)); i++) await sleep(1000);
    await c.run(() => navigator.serviceWorker.ready.then(() => 1));
    await sleep(2500);
    if (process.env.MODO === 'computador') {
      for (let k = 0; k < 3; k++) {
        const t = tela(); const m = t.find((n) => /More options|Customize and control|Update available/i.test(n.t) && n.click);
        if (!m) { log('sem menu', t.map((n) => n.t).join(' | ').slice(0, 500)); foto(`${estado}-sem-menu`); sh('input keyevent 4'); await sleep(1500); continue; }
        sh(`input tap ${(m.b[0] + m.b[2]) >> 1} ${(m.b[1] + m.b[3]) >> 1}`); await sleep(1500);
        let d; for (let q = 0; q < 4 && !(d = tela().find((n) => /^(Desktop|Request desktop) site/i.test(n.t))); q++) { const w = sh('wm size').match(/(\d+)x(\d+)/); sh(`input swipe ${m.b[0] - 100} ${Math.round(Math.min(w[1], w[2]) * 0.8)} ${m.b[0] - 100} ${Math.round(Math.min(w[1], w[2]) * 0.3)} 300`); await sleep(900); }
        log('menu:', d ? 'achou ' + d.t : tela().map((n) => n.t).join(' | ').slice(0, 700)); foto(`${estado}-menu`);
        if (d) { sh(`input tap ${(d.b[0] + d.b[2]) >> 1} ${(d.b[1] + d.b[3]) >> 1}`); await sleep(5000); break; }
        sh('input keyevent 4'); await sleep(1000);
      }
      c.close(); c = await alvo('page');
      for (let i = 0; i < 60 && !(await c.run(() => !!(window.V && V.sync && V.rede && V.sync.join)).catch(() => false)); i++) await sleep(1000);
      await sleep(2500);
    }
    log('navegador', JSON.stringify(await c.run(async () => ({ ua: navigator.userAgent, plat: navigator.userAgentData?.platform, mobile: navigator.userAgentData?.mobile, marcas: navigator.userAgentData?.brands, alta: await navigator.userAgentData?.getHighEntropyValues(['platformVersion', 'model', 'fullVersionList', 'formFactors']), android: V.u.ANDROID, kind: V.u.kind(), tela: [screen.width, screen.height], controla: !!navigator.serviceWorker.controller, rede: { ver: V.rede.ver, os: V.rede.os, browser: V.rede.browser, state: V.rede.state, site: V.rede.site } }))));
    log('endereços que o navegador mostra:', await c.run(() => new Promise((ok) => { const pc = new RTCPeerConnection(), l = []; pc.onicecandidate = (e) => (e.candidate ? l.push(e.candidate.candidate) : ok(l.join(' | '))); pc.createDataChannel('x'); pc.setLocalDescription(); setTimeout(ok, 4000, l.join(' | ') + ' (sem fim)'); })));
    // 1. a conferência do app, três vezes
    for (let i = 0; i < 3; i++) log('check', JSON.stringify(await c.run(async () => { const t = performance.now(); const st = await V.rede.check(); return { st, ms: V.rede.ms, levou: Math.round(performance.now() - t), conta: V.rede.report() }; })));
    // 2. cada endereço, pelo service worker, com o erro de verdade
    const s = await alvo('service_worker', 8000).catch((e) => (log(e.message), null));
    if (s) await s.send('Network.enable');
    if (s) log('o service worker se diz:', JSON.stringify(await s.run(async () => ({ ua: navigator.userAgent, plat: navigator.userAgentData?.platform, alta: await navigator.userAgentData?.getHighEntropyValues(['platformVersion']) })).catch((e) => e.message)));
    // duas batidas seguidas, como na conferência: na segunda, os mesmos vizinhos (A) e outros (B)
    if (s) for (const nome of ['A', 'B', 'B']) log('batidas', nome, await s.run(async (nome) => {
      const bate = async (hosts) => { const ac = new AbortController(), r = {}, t = performance.now(); for (const h of hosts) fetch(`https://10.0.2.${h}/`, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: ac.signal }).then(() => (r[h] = 'ok'), () => (r[h] = Math.round(performance.now() - t))); await new Promise((f) => setTimeout(f, 1500)); const q = JSON.stringify(r); ac.abort(); return q; };
      const um = [2, 17, 18, 19, 20, 21, 22, 23];
      return `${await bate(um)} depois ${await bate(nome === 'A' ? um : [2, 24, 25, 26, 27, 28, 29, 30, 31])}`;
    }, nome).catch((e) => e.message)), await sleep(4000);
    for (let i = 0; i < (process.env.MEDIR ? 2 : 0); i++) {
      const r = await c.run(async (a) => { const sw = (await navigator.serviceWorker.ready).active; const ch = new MessageChannel(); return new Promise((ok) => { ch.port1.onmessage = (e) => ok(e.data); sw.postMessage({ t: 'medir', ...a }, [ch.port2]); }); }, { urls: URLS, ms: 9000 }, 40000);
      log('service worker:\n' + r.map((x) => '   ' + x.join(' · ')).join('\n'));
    }
    if (s) {
      const req = new Map(s.ev.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => [e.params.requestId, [e.params.request.url, e.params.timestamp]]));
      log('erros do Chrome:\n' + s.ev.filter((e) => e.method === 'Network.loadingFailed').map((e) => `   ${(req.get(e.params.requestId) || ['?'])[0]} ${Math.round((e.params.timestamp - (req.get(e.params.requestId) || [0, 0])[1]) * 1000)} ms ${e.params.errorText} ${e.params.blockedReason || ''} ${JSON.stringify(e.params.corsErrorStatus || '')}`).join('\n'));
    }
    foto(`${estado}-1`);
    // 3. a conexão direta com o computador, e o que os dois dizem
    const p = await pc();
    await c.run(() => { V.sync.ui.ask = async () => 'tudo'; V.ui.openSetting('sync'); return 1; });
    await p.evaluate(() => V.ui.openSetting('sync'));
    const code = await p.evaluate(async () => { V.sync.ui.ask = async () => 'tudo'; return (window.__i = await V.sync.invite(() => {})).url.split('#parear=')[1]; });
    await c.run((x) => void V.devices.join(x, true), code);
    const ver = async (quem, q) => q(() => { const x = V.sync.list()[0]; const r = document.querySelector('.dev'); return JSON.stringify({ fase: x?.session?.phase, falha: x?.fail?.why, lan: x?.lan, rede: V.rede.state, recebidas: [...V.lib.tracks.values()].filter((t) => t.from).length, aviso: r?.querySelector('[data-dev-w]')?.textContent, botoes: [...(r?.querySelectorAll('[data-dev-f] button') || [])].map((b) => b.textContent.trim()) }); });
    let antes = '';
    const olhar = async () => { const a = await ver('cel', (f) => c.run(f)), b = await ver('pc', (f) => p.evaluate(f)); if (a + b !== antes) log('tablet', a, '\n         pc    ', b); antes = a + b; return JSON.parse(a); };
    for (const fim = Date.now() + 75000; Date.now() < fim; await sleep(1000)) { const o = await olhar(); if (!foto.ja && o.fase) foto(`${estado}-conectando`), (foto.ja = true); if (o.recebidas >= 6 || (o.falha && !o.fase)) break; }
    await sleep(3000); await olhar();
    const det = async () => { let g = ''; navigator.clipboard.writeText = async (t) => void (g = t); await V.devices.copyDetails(V.sync.list()[0].id); return g; };
    log('detalhes do pc:\n' + (await p.evaluate(det)));
    log('detalhes do tablet:\n' + (await c.run(det)));
    foto(`${estado}-2`);
    // 4. a pessoa permite, pelas configurações do tablet
    if (estado !== 'permitida') {
      const t = tela().filter((n) => n.pkg !== 'com.android.systemui' && !/^(Trilha|\s*)$/.test(n.t)).map((n) => n.t).join(' | ');
      log('na tela do tablet:', t.slice(0, 900));
      if (process.env.TOCAR) { log('toca em Permitir:', await c.run(() => { const b = document.querySelector('[data-act="sync-lan"]'); b?.click(); return !!b; })); for (let i = 0; i < 4; i++) { await sleep(2000); foto(`${estado}-toque-${i}`); await olhar(); } }
      sh(`cmd appops set --uid ${PKG} ACCESS_LOCAL_NETWORK allow`);
      const t1 = Date.now();
      log('---- permitida agora', sh(`cmd appops get ${PKG} ACCESS_LOCAL_NETWORK`).replace(/\s+/g, ' '));
      if (process.env.ANTES) { await sleep(3000); await c.run(() => V.devices.syncNow(V.sync.list()[0].id)); } // na versão de antes, a pessoa toca em Sincronizar agora
      let veio = 0;
      for (const fim = Date.now() + 60000; Date.now() < fim; await sleep(700)) { const o = await olhar(); if (o.recebidas >= 6) { veio = Date.now() - t1; break; } }
      log(veio ? `as músicas chegaram ${(veio / 1000).toFixed(1)} s depois` : 'as músicas NÃO chegaram em 60 s');
      foto(`${estado}-fim`);
    }
    await p.context().close();
    c.close(); s?.close();
  } catch (e) { log('ERRO', e.stack); foto(`${estado}-erro`); }
}
await br.close(); srv.server.close(); process.exit(0);
