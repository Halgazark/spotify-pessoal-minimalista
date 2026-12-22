// Teste de rede (opcional; Linux, como root): a conexão direta entre dois aparelhos de verdade, cada
// um na sua rede. Dois Chromium, cada um num network namespace ligado a uma ponte, como um celular e um
// computador no mesmo Wi-Fi, com o mDNS do navegador ligado (no teste dos aparelhos ele fica
// desligado e o WebRTC usa os endereços de verdade, o que esconde o problema abaixo).
//
// O problema: o navegador esconde o endereço do aparelho no Wi-Fi atrás de um nome .local (mDNS), e o
// outro aparelho só acha esse nome por multicast. Muitos roteadores não repassam multicast entre os
// aparelhos; aí a conexão direta não abre, mesmo no mesmo Wi-Fi. Com a permissão de câmera (a do "Ler
// código"), o Chrome mostra o endereço de verdade e a conexão abre. Ver docs/ARQUITETURA.md, 16.11.
//
// Uso (como root; precisa de iproute2, iptables e ebtables):
//   node tests/rede.mjs <pasta_fixtures> [pasta_capturas]
// Com a pasta de capturas, cada aparelho guarda uma imagem da tela a cada aviso novo.
// Sem root ou sem as ferramentas, diz por que pulou e sai com 0.
//
// Cenários:
//   1. mesmo Wi-Fi, multicast passando: as 21 músicas chegam;
//   2. roteador que não repassa multicast: a conexão não abre; o celular explica e mostra
//      "Permitir a câmera", o computador manda tocar nele; com a permissão, a Trilha tenta de novo
//      sozinha e as músicas chegam;
//   3. isolamento de clientes (rede de convidados), com a câmera já permitida: a conexão não abre e os
//      dois dizem que o Wi-Fi não deixa os aparelhos conversarem entre si.
//
// Por dentro: este arquivo é o maestro e também cada aparelho (--aparelho pc|cel, rodando dentro da
// rede dele com `ip netns exec`). O site e o relay (tests/servidor.mjs) ficam na rede principal, e
// cada aparelho os vê em 127.0.0.1 (contexto seguro) por um encaminhamento local.

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startServer } from './servidor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SELF = fileURLToPath(import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (process.argv[2] === '--aparelho') await device(process.argv.slice(3));
else await conductor(process.argv[2], process.argv[3]);

/* ---------- maestro ---------- */
async function conductor(fixArg, shotsArg) {
  const FIX = fixArg ? path.resolve(fixArg) : null;
  const SHOTS = shotsArg ? path.resolve(shotsArg) : '';
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  if (!FIX || !fs.existsSync(path.join(FIX, 'biblioteca'))) {
    console.error('Uso: node tests/rede.mjs <pasta_fixtures> [pasta_capturas]\n(a pasta vem de: python3 tests/make_fixtures.py <pasta>)');
    process.exit(2);
  }
  const missing = ['ip', 'iptables', 'ebtables'].filter((t) => {
    try {
      execFileSync('sh', ['-c', `command -v ${t}`], { stdio: 'ignore' });
      return false;
    } catch {
      return true;
    }
  });
  if (process.platform !== 'linux' || process.getuid() !== 0 || missing.length) {
    console.log(`Teste de rede pulado: precisa de Linux, root e ${missing.length ? 'das ferramentas ' + missing.join(', ') : 'iproute2, iptables e ebtables'}.`);
    process.exit(0);
  }
  const sh = (...a) => execFileSync(a[0], a.slice(1), { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  const quiet = (...a) => {
    try {
      sh(...a);
    } catch {}
  };
  // Rede: a ponte trbr0 (10.78.0.1, onde ficam o site e o relay) e dois aparelhos, cada um na sua.
  const NS = { cel: 'trilha-cel', pc: 'trilha-pc' };
  const VETH = { cel: 'trv-cel', pc: 'trv-pc' };
  const IP = { cel: '10.78.0.2', pc: '10.78.0.3' };
  function down() {
    for (const n of Object.values(NS)) quiet('ip', 'netns', 'del', n);
    quiet('ip', 'link', 'del', 'trbr0');
    quiet('ebtables', '-D', 'FORWARD', '-i', VETH.cel, '-o', VETH.pc, '-j', 'DROP');
    quiet('ebtables', '-D', 'FORWARD', '-i', VETH.pc, '-o', VETH.cel, '-j', 'DROP');
  }
  function up() {
    down();
    sh('ip', 'link', 'add', 'trbr0', 'type', 'bridge');
    sh('ip', 'addr', 'add', '10.78.0.1/24', 'dev', 'trbr0');
    sh('ip', 'link', 'set', 'trbr0', 'up');
    for (const who of ['cel', 'pc']) {
      const ns = NS[who];
      sh('ip', 'netns', 'add', ns);
      sh('ip', 'link', 'add', VETH[who], 'type', 'veth', 'peer', 'name', 'trp-' + who);
      sh('ip', 'link', 'set', 'trp-' + who, 'netns', ns);
      sh('ip', 'link', 'set', VETH[who], 'master', 'trbr0');
      sh('ip', 'link', 'set', VETH[who], 'up');
      sh('ip', 'netns', 'exec', ns, 'ip', 'link', 'set', 'lo', 'up');
      sh('ip', 'netns', 'exec', ns, 'ip', 'link', 'set', 'trp-' + who, 'name', 'eth0');
      sh('ip', 'netns', 'exec', ns, 'ip', 'addr', 'add', IP[who] + '/24', 'dev', 'eth0');
      sh('ip', 'netns', 'exec', ns, 'ip', 'link', 'set', 'eth0', 'up');
      sh('ip', 'netns', 'exec', ns, 'ip', 'route', 'add', 'default', 'via', '10.78.0.1');
    }
  }
  function setNet(kind) {
    for (const ns of Object.values(NS)) quiet('ip', 'netns', 'exec', ns, 'iptables', '-F');
    quiet('ebtables', '-D', 'FORWARD', '-i', VETH.cel, '-o', VETH.pc, '-j', 'DROP');
    quiet('ebtables', '-D', 'FORWARD', '-i', VETH.pc, '-o', VETH.cel, '-j', 'DROP');
    if (kind === 'sem-multicast')
      for (const ns of Object.values(NS))
        for (const chain of ['INPUT', 'OUTPUT']) sh('ip', 'netns', 'exec', ns, 'iptables', '-A', chain, '-p', 'udp', '--dport', '5353', '-j', 'DROP');
    if (kind === 'isolado') {
      sh('ebtables', '-A', 'FORWARD', '-i', VETH.cel, '-o', VETH.pc, '-j', 'DROP');
      sh('ebtables', '-A', 'FORWARD', '-i', VETH.pc, '-o', VETH.cel, '-j', 'DROP');
    }
  }
  process.on('exit', down);
  process.on('SIGINT', () => process.exit(130));
  up();

  let passed = 0;
  const failed = [];
  const env = { ...process.env };
  for (const k of ['HTTPS_PROXY', 'HTTP_PROXY', 'https_proxy', 'http_proxy', 'ALL_PROXY', 'all_proxy', 'NO_PROXY', 'no_proxy', 'GLOBAL_AGENT_HTTP_PROXY']) delete env[k];
  // Um cenário: rede, os dois aparelhos (opções de cada um) e o que conferir no fim.
  async function scenario(name, kind, opts, check, limit) {
    const shot = SHOTS ? ['fotos=' + path.join(SHOTS, kind)] : [];
    setNet(kind);
    const { server, port, board } = await startServer({ root: ROOT, host: '0.0.0.0', board: true });
    const base = `http://10.78.0.1:${port}`;
    const logs = { pc: [], cel: [] };
    const kids = ['pc', 'cel'].map((who) => {
      const k = spawn('ip', ['netns', 'exec', NS[who], process.execPath, SELF, '--aparelho', who, base, FIX, String(limit), ...(opts[who] || []), ...shot], { env, stdio: ['ignore', 'pipe', 'pipe'] });
      for (const s of [k.stdout, k.stderr]) s.on('data', (d) => logs[who].push(String(d)));
      return new Promise((r) => k.on('exit', r));
    });
    await Promise.all(kids);
    server.close();
    const get = (k) => board.get(k) || '';
    try {
      check({ telas: { cel: get('telas-cel'), pc: get('telas-pc') }, recebidas: +get('recebidas') || 0, tempo: +get('tempo') || 0 });
      passed++;
      console.log(`  ✓ ${name}${get('tempo') ? ` (${(+get('tempo') / 1000).toFixed(1)} s)` : ''}`);
    } catch (e) {
      failed.push(name);
      console.log(`  ✗ ${name}\n      ${e.message}`);
      for (const who of ['cel', 'pc']) console.log(`      [${who}] ${logs[who].join('').split('\n').filter(Boolean).slice(-8).join('\n      ')}`);
    }
  }
  const ok = (cond, msg) => {
    if (!cond) throw new Error(msg);
  };
  console.log('\nRede: celular e computador, cada um na sua rede, numa ponte (como no mesmo Wi-Fi)');
  await scenario('mesmo Wi-Fi com multicast: a conexão direta abre e as 21 músicas chegam', 'livre', {}, (r) => ok(r.recebidas === 21, `recebidas: ${r.recebidas}`), 60);
  await scenario(
    'roteador sem multicast: não abre; o celular explica e pede a câmera, o computador manda tocar nele; com a permissão, as músicas chegam',
    'sem-multicast',
    { cel: ['consertar'] },
    (r) => {
      ok(/não deixou os dois aparelhos se acharem/.test(r.telas.cel) && /botões: Permitir a câmera/.test(r.telas.cel), 'celular: ' + r.telas.cel.slice(-400));
      ok(/No Celular Android, abra a Trilha em Ajustes → Seus aparelhos e toque em “Permitir a câmera”/.test(r.telas.pc), 'computador: ' + r.telas.pc.slice(-400));
      ok(r.recebidas === 21, `recebidas depois da permissão: ${r.recebidas}`);
    },
    120
  );
  await scenario(
    'isolamento de clientes (câmera já permitida): não abre, e os dois dizem que o Wi-Fi não deixa os aparelhos conversarem',
    'isolado',
    { cel: ['camera'] },
    (r) => {
      ok(r.recebidas === 0, `recebidas: ${r.recebidas}`);
      ok(/não deixa os aparelhos conversarem entre si/.test(r.telas.cel), 'celular: ' + r.telas.cel.slice(-400));
      ok(/não deixa os aparelhos conversarem entre si/.test(r.telas.pc), 'computador: ' + r.telas.pc.slice(-400));
      ok(!/Permitir a câmera/.test(r.telas.cel.split('\n').pop()), 'pediu a câmera, que já estava permitida');
    },
    75
  );
  console.log(`\n${failed.length ? '✗' : '✓'} ${passed}/${passed + failed.length} cenários de rede`);
  process.exit(failed.length ? 1 : 0);
}

/* ---------- um aparelho, dentro da rede dele ---------- */
async function device([role, BASE, FIX, limitS, ...opts]) {
  const require = createRequire(import.meta.url);
  let pw = null;
  for (const id of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright']) {
    if (!id) continue;
    try {
      pw = require(id);
      break;
    } catch {}
  }
  const LIMIT = (+limitS || 60) * 1000;
  const t0 = Date.now();
  const say = (...a) => console.log(`[${role} ${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
  const ctl = async (k, v) => {
    for (let i = 0; ; i++) {
      try {
        return v == null ? await (await fetch(`${BASE}/ctl?k=${k}`)).text() : await fetch(`${BASE}/ctl?k=${k}`, { method: 'POST', body: String(v) });
      } catch (e) {
        if (i > 20) throw e;
        await sleep(300);
      }
    }
  };
  // Contexto seguro: o site e o relay em 127.0.0.1, encaminhados para a rede principal.
  const U = new URL(BASE);
  const fwd = net.createServer((c) => {
    const s = net.connect(+U.port, U.hostname);
    c.pipe(s);
    s.pipe(c);
    c.on('error', () => s.destroy());
    s.on('error', () => c.destroy());
  });
  await new Promise((r) => fwd.listen(+U.port, '127.0.0.1', r));
  const LOCAL = `http://127.0.0.1:${U.port}`;
  const browser = await pw.chromium.launch({
    env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' }, // nomes de arquivo com acento
    args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream'],
  });
  const ctx = await browser.newContext({ ...(role === 'cel' ? pw.devices['Galaxy S24'] : { viewport: { width: 1280, height: 860 } }), permissions: opts.includes('camera') ? ['camera'] : [] });
  await ctx.addInitScript((cfg) => (window.__trilhaSync = cfg), { relays: [LOCAL.replace(/^http/, 'ws') + '/relay'], ice: [] });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => say('erro na página:', e.message));
  await page.goto(LOCAL + '/index.html');
  await page.waitForSelector('html.ready', { timeout: 30000 });
  if (role === 'pc') {
    await page.setInputFiles('#in-folder', path.join(FIX, 'biblioteca'));
    await page.waitForFunction(() => !V.lib.importing && [...V.lib.tracks.values()].filter((t) => t.src === 'blob').length >= 21, null, { timeout: 90000 });
    await ctl('url', await page.evaluate(async () => (window.__inv = await V.sync.invite(() => {})).url));
  } else {
    await page.evaluate(() => (V.sync.ui.ask = async () => 'tudo'));
    let url = '';
    while (!url) (url = await ctl('url')) || (await sleep(300));
    await page.evaluate((c) => V.sync.join(c), url.split('#parear=')[1]);
  }
  await page.evaluate(() => V.ui.go('ajustes'));
  const screen = () =>
    page.evaluate(() => {
      const r = document.querySelector('.dev');
      if (!r) return '';
      const w = r.querySelector('[data-dev-w]').textContent;
      const b = [...r.querySelectorAll('[data-dev-f] button')].map((x) => x.textContent.trim());
      return (w ? 'aviso: ' + w : 'sem aviso') + (b.length ? ' · botões: ' + b.join(', ') : '');
    });
  let seen = '';
  let fixed = false;
  const fotos = (opts.find((o) => o.startsWith('fotos=')) || '').slice(6);
  let nShot = 0;
  const tStart = Date.now();
  while (Date.now() - t0 < LIMIT) {
    const sc = await screen();
    if (sc && sc !== seen.split('\n').pop()) {
      seen += (seen ? '\n' : '') + sc;
      await ctl('telas-' + role, seen);
      say(sc);
      if (fotos && /^aviso/.test(sc)) {
        await page.evaluate(() => document.querySelector('.dev')?.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `${fotos}-${role}-${++nShot}.png` }).catch(() => {});
      }
    }
    if (role === 'cel') {
      if (opts.includes('consertar') && !fixed && /Permitir a câmera/.test(sc)) {
        // A pessoa olha as duas telas e toca no botão do celular. Os dois desistem com 1 ou 2 s de
        // diferença: espera o aviso do computador aparecer (até 15 s) antes da permissão.
        const t1 = Date.now();
        while (!/Permitir a câmera/.test(await ctl('telas-pc')) && Date.now() - t1 < 15000) await sleep(400);
        // Toca em "Permitir a câmera" e em "Permitir" no aviso do navegador. Aqui a permissão vem
        // primeiro: o aviso de permissão mudada já faz a Trilha tentar de novo (e o botão some).
        fixed = true;
        await ctx.grantPermissions(['camera']);
        await page.evaluate(() => document.querySelector('[data-act="sync-camera"]')?.click());
      }
      const n = await page.evaluate(() => [...V.lib.tracks.values()].filter((t) => t.from).length);
      if (n >= 21) {
        await ctl('recebidas', n);
        await ctl('tempo', Date.now() - tStart);
        await ctl('parar', 1);
        break;
      }
    } else if (await ctl('parar')) break;
    await sleep(700);
  }
  if (role === 'cel' && !(await ctl('parar'))) {
    await ctl('recebidas', await page.evaluate(() => [...V.lib.tracks.values()].filter((t) => t.from).length));
    await ctl('parar', 1);
  }
  await browser.close();
  fwd.close();
  process.exit(0);
}
