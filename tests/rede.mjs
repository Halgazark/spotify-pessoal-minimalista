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
// O outro problema: o Android 17 só deixa um app falar com a rede local com a permissão "Dispositivos
// por perto", e o navegador também é um app (js/rede.js e docs/ARQUITETURA.md, 16.12).
//
// Uso (como root; precisa de iproute2, iptables e ebtables):
//   node tests/rede.mjs <pasta_fixtures> [pasta_capturas] [cenário]
// Com a pasta de capturas, cada aparelho guarda uma imagem da tela a cada aviso novo e tudo o que
// aconteceu, com a hora (<cenário>-pc.txt e <cenário>-cel.txt). Com um cenário
// (os nomes estão na lista abaixo), roda só ele; com vários, separados por vírgula, só esses.
// ORDEM=computador ou ORDEM=celular fixa quem abre a conexão direta (o aparelho de id menor); sem ela, cada
// cenário sorteia, e o resultado diz quem foi.
// FALANTE=1 mostra ao vivo o que cada aparelho escreve, com os pedidos que falharam.
// Sem root ou sem as ferramentas, diz por que pulou e sai com 0.
//
// Cenários (cada um na sua rede, seis por vez):
//   livre             mesmo Wi-Fi, multicast passando: as 21 músicas chegam;
//   sem-multicast     roteador que não repassa multicast: a conexão não abre; o celular explica e mostra
//                     "Permitir a câmera", o computador manda tocar nele; com a permissão, a Trilha tenta
//                     de novo sozinha e as músicas chegam;
//   dois-roteadores   o celular num segundo roteador da casa, com a câmera já permitida: o computador não
//                     alcança o endereço dele, e ele só vê um nome .local, que não passa de um roteador
//                     para o outro. O computador oferece "Permitir a câmera", e as músicas chegam;
//   roteadores        o mesmo, com os dois endereços à mostra e o firewall do computador recusando quem ele não
//                     chamou, como o do Windows: não abre, e os dois dizem que as redes são diferentes;
//   mao-unica         o celular não ouve o que vai para todos (multicast e broadcast), o computador não tem
//                     câmera nem microfone para mostrar o endereço, e o firewall dele está ligado: o celular
//                     procura o computador na rede, os dois aprendem o caminho, e as músicas chegam sem
//                     ninguém tocar em nada;
//   procura           nada do computador entra no celular antes de o celular falar com ele, e o endereço do
//                     computador está longe (o número 250): a procura chega até lá, e o computador, que
//                     sozinho desistiria em 15 s, espera por ela;
//   cabo              o Wi-Fi isola os dois, mas há um cabo do celular ao computador (ancoragem USB), com o
//                     celular no 4G: as músicas vêm pelo cabo;
//   hotspot           o celular larga o Wi-Fi que isola e entra no hotspot do computador, que não mostra o endereço dele: as
//                     músicas vêm por ali, sem passar pelo roteador da casa;
//   volta             a rede segura tudo e depois volta: sem ninguém tocar em nada, a Trilha tenta de novo
//                     em poucos segundos e as músicas chegam;
//   isolado           isolamento de clientes (rede de convidados), com a câmera já permitida no celular: a
//                     pessoa permite também no computador, não adianta, e os dois dizem por quê;
//   android17         celular com Android 17 sem a permissão, na tela Início: um aviso oferece
//                     "Permitir", o computador aponta para o celular, e as músicas chegam em seguida;
//   android17-conecta um tablet no modo computador, que não diz a versão do Android, lê o código do computador: os
//                     avisos do Android vêm sozinhos, e as músicas chegam sem ninguém procurar o motivo;
//   android17-mudo    um navegador que não pergunta o motivo ao sistema: tudo fica à espera, e a Trilha diz nos dois
//                     que pode faltar a permissão (até a 2.8.12, dizia "liberada" e culpava o Wi-Fi);
//   android17-recusa  o mesmo em Ajustes, com o botão "Permitir no Android"; a pessoa recusa, lê o
//                     caminho pelas configurações do celular e permite por lá: a Trilha percebe sozinha.
//
// Por dentro: este arquivo é o maestro e também cada aparelho (--aparelho pc|cel, rodando dentro da
// rede dele com `ip netns exec`). O site e o relay (tests/servidor.mjs) ficam na rede principal, e
// cada aparelho os vê em 127.0.0.1 (contexto seguro) por um encaminhamento local.
// O Android 17 é imitado com iptables na rede do celular: conexões para os endereços da rede em que ele está são
// recusadas na hora e pacotes UDP são barrados (o envio dá erro, como lá). Os das outras faixas ficam sem resposta, como
// num Android 17 de verdade (docs/ARQUITETURA.md, 16.12): até a 2.8.12, este teste recusava todos, e por isso não pegou o
// defeito do relato de 2 de janeiro de 2027. O site e o relay fazem as vezes da internet e continuam passando. O pedido que
// faria o Chrome perguntar é visto pelo teste, que responde como a pessoa e tira o bloqueio.

import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startServer } from './servidor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SELF = fileURLToPath(import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

if (process.argv[2] === '--aparelho') await device(process.argv.slice(3));
else await conductor(process.argv[2], process.argv[3], process.argv[4]);

/* ---------- maestro ---------- */
async function conductor(fixArg, shotsArg, only) {
  const FIX = fixArg ? path.resolve(fixArg) : null;
  const SHOTS = shotsArg ? path.resolve(shotsArg) : '';
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
  if (!FIX || !fs.existsSync(path.join(FIX, 'biblioteca'))) {
    console.error('Uso: node tests/rede.mjs <pasta_fixtures> [pasta_capturas] [cenário]\n(a pasta vem de: python3 tests/make_fixtures.py <pasta>)');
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
  // A rede de um cenário: a ponte trbr<n> (10.78.<n>.1, onde ficam o site e o relay) e os dois aparelhos.
  function wifi(n, kind) {
    const br = 'trbr' + n;
    const site = `10.78.${n}.1`;
    const ns = { cel: 'trilha-cel' + n, pc: 'trilha-pc' + n, rot: 'trilha-rot' + n };
    const veth = { cel: 'trv-cel' + n, pc: 'trv-pc' + n };
    const ip = { cel: `10.78.${n}.2`, pc: `10.78.${n}.${kind === 'procura' ? 250 : 3}` }; // 250: longe do celular, quase no fim da procura
    const inside = (who, ...a) => sh('ip', 'netns', 'exec', ns[who], ...a);
    const apart = (op) => {
      for (const [x, y] of [['cel', 'pc'], ['pc', 'cel']]) (op === '-A' ? sh : quiet)('ebtables', op, 'FORWARD', '-i', veth[x], '-o', veth[y], '-j', 'DROP');
    };
    // O celular não recebe o que vai para todos (multicast e broadcast): nem o nome .local do computador, nem o
    // "quem tem este endereço?" (ARP) que o computador precisa fazer antes de falar com ele. O resto passa.
    const deaf = (op) => (op === '-A' ? sh : quiet)('ebtables', op, 'FORWARD', '-i', veth.pc, '-o', veth.cel, '-d', 'Multicast', '-j', 'DROP');
    const LOCAL = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'];
    // No celular, quase todo endereço de rede de casa não tem ninguém: a conexão fica sem resposta.
    function nobody() {
      inside('cel', 'iptables', '-F');
      inside('cel', 'iptables', '-A', 'OUTPUT', '-d', `10.78.${n}.0/24`, '-j', 'ACCEPT');
      for (const range of LOCAL) inside('cel', 'iptables', '-A', 'OUTPUT', '-p', 'tcp', '-d', range, '-j', 'DROP');
    }
    return {
      site,
      ns,
      down() {
        for (const x of Object.values(ns)) quiet('ip', 'netns', 'del', x);
        for (const x of [...Object.values(veth), br]) quiet('ip', 'link', 'del', x);
        apart('-D');
        deaf('-D');
      },
      up() {
        this.down();
        sh('ip', 'link', 'add', br, 'type', 'bridge');
        sh('ip', 'addr', 'add', site + '/24', 'dev', br);
        sh('ip', 'link', 'set', br, 'up');
        for (const who of ['cel', 'pc']) {
          const peer = `trp-${who}${n}`;
          sh('ip', 'netns', 'add', ns[who]);
          sh('ip', 'link', 'add', veth[who], 'type', 'veth', 'peer', 'name', peer);
          sh('ip', 'link', 'set', peer, 'netns', ns[who]);
          sh('ip', 'link', 'set', veth[who], 'master', br);
          sh('ip', 'link', 'set', veth[who], 'up');
          inside(who, 'ip', 'link', 'set', 'lo', 'up');
          inside(who, 'ip', 'link', 'set', peer, 'name', 'eth0');
          inside(who, 'ip', 'addr', 'add', ip[who] + '/24', 'dev', 'eth0');
          inside(who, 'ip', 'link', 'set', 'eth0', 'up');
          inside(who, 'ip', 'route', 'add', 'default', 'via', site);
        }
        if (/roteadores$/.test(kind)) {
          // Um segundo roteador entre o celular e a ponte, com a rede dele (192.168.50.x) e o NAT de sempre:
          // de dentro para fora passa; de fora, ninguém alcança o celular.
          const peer = 'trp-lan' + n;
          sh('ip', 'netns', 'add', ns.rot);
          sh('ip', 'netns', 'exec', ns.cel, 'ip', 'link', 'set', 'eth0', 'down');
          inside('cel', 'ip', 'addr', 'flush', 'dev', 'eth0');
          inside('cel', 'ip', 'link', 'set', 'eth0', 'name', 'wan');
          inside('cel', 'ip', 'link', 'set', 'wan', 'netns', ns.rot);
          inside('rot', 'ip', 'link', 'set', 'lo', 'up');
          inside('rot', 'ip', 'addr', 'add', ip.cel + '/24', 'dev', 'wan');
          inside('rot', 'ip', 'link', 'set', 'wan', 'up');
          inside('rot', 'ip', 'route', 'add', 'default', 'via', site);
          inside('rot', 'ip', 'link', 'add', 'lan', 'type', 'veth', 'peer', 'name', peer);
          inside('rot', 'ip', 'link', 'set', peer, 'netns', ns.cel);
          inside('rot', 'ip', 'addr', 'add', '192.168.50.1/24', 'dev', 'lan');
          inside('rot', 'ip', 'link', 'set', 'lan', 'up');
          inside('rot', 'sh', '-c', 'echo 1 > /proc/sys/net/ipv4/ip_forward');
          inside('rot', 'iptables', '-t', 'nat', '-A', 'POSTROUTING', '-o', 'wan', '-j', 'MASQUERADE');
          inside('cel', 'ip', 'link', 'set', peer, 'name', 'eth0');
          inside('cel', 'ip', 'addr', 'add', '192.168.50.2/24', 'dev', 'eth0');
          inside('cel', 'ip', 'link', 'set', 'eth0', 'up');
          inside('cel', 'ip', 'route', 'add', 'default', 'via', '192.168.50.1');
        }
        nobody();
        if (kind === 'sem-multicast') for (const who of ['cel', 'pc']) for (const chain of ['INPUT', 'OUTPUT']) inside(who, 'iptables', '-I', chain, '-p', 'udp', '--dport', '5353', '-j', 'DROP');
        if (['isolado', 'volta', 'cabo'].includes(kind)) apart('-A');
        if (kind === 'mao-unica') deaf('-A');
        // Um firewall como o do Windows: entra a resposta a quem o aparelho chamou; o resto, não.
        const wall = (who) => {
          inside(who, 'iptables', '-A', 'INPUT', '-i', 'eth0', '-m', 'conntrack', '--ctstate', 'ESTABLISHED,RELATED', '-j', 'ACCEPT');
          inside(who, 'iptables', '-A', 'INPUT', '-i', 'eth0', '-p', 'udp', '-j', 'DROP');
        };
        if (['mao-unica', 'procura', 'roteadores'].includes(kind)) wall('pc');
        if (kind === 'procura') wall('cel');
        if (kind === 'cabo') {
          inside('cel', 'ip', 'link', 'add', 'rndis0', 'type', 'veth', 'peer', 'name', 'usb0', 'netns', ns.pc);
          for (const [who, dev, num] of [['cel', 'rndis0', 129], ['pc', 'usb0', 20]]) {
            inside(who, 'ip', 'addr', 'add', `192.168.42.${num}/24`, 'dev', dev);
            inside(who, 'ip', 'link', 'set', dev, 'up');
          }
        }
        if (kind === 'hotspot') {
          // O hotspot do Windows: o computador é o 192.168.137.1, reparte a internet dele e faz o NAT.
          inside('cel', 'ip', 'link', 'set', 'eth0', 'down');
          inside('cel', 'ip', 'link', 'add', 'wlan0', 'type', 'veth', 'peer', 'name', 'hot0', 'netns', ns.pc);
          for (const [who, dev, num] of [['cel', 'wlan0', 73], ['pc', 'hot0', 1]]) {
            inside(who, 'ip', 'addr', 'add', `192.168.137.${num}/24`, 'dev', dev);
            inside(who, 'ip', 'link', 'set', dev, 'up');
          }
          inside('cel', 'ip', 'route', 'add', 'default', 'via', '192.168.137.1');
          inside('cel', 'iptables', '-F');
          inside('pc', 'sh', '-c', 'echo 1 > /proc/sys/net/ipv4/ip_forward');
          inside('pc', 'iptables', '-t', 'nat', '-A', 'POSTROUTING', '-o', 'eth0', '-j', 'MASQUERADE');
        }
        if (/^android17/.test(kind)) {
          inside('cel', 'iptables', '-F');
          for (const [chain, side] of [['OUTPUT', '-d'], ['INPUT', '-s']]) {
            // Só o site e o relay: a porta 443 do roteador, que a conferência tenta, é da rede de casa.
            inside('cel', 'iptables', '-A', chain, side, site, '-p', 'tcp', '-m', 'tcp', chain === 'OUTPUT' ? '--dport' : '--sport', '1024:65535', '-j', 'ACCEPT');
            for (const range of [`10.78.${n}.0/24`, '224.0.0.0/4']) {
              inside('cel', 'iptables', '-A', chain, '-p', 'udp', side, range, '-j', 'DROP');
              if (chain === 'OUTPUT') inside('cel', 'iptables', '-A', chain, '-p', 'tcp', side, range, '-j', kind === 'android17-mudo' ? 'DROP' : 'REJECT');
            }
            if (chain === 'OUTPUT') for (const range of LOCAL) inside('cel', 'iptables', '-A', chain, '-p', 'tcp', side, range, '-j', 'DROP');
          }
        }
      },
      allow: nobody, // a permissão "Dispositivos por perto" chegou
      open: () => apart('-D'), // a rede deixou de separar os dois
    };
  }
  const nets = [];
  process.on('exit', () => nets.forEach((w) => w.down()));
  process.on('SIGINT', () => process.exit(130));

  let passed = 0;
  const failed = [];
  const env = { ...process.env };
  for (const k of ['HTTPS_PROXY', 'HTTP_PROXY', 'https_proxy', 'http_proxy', 'ALL_PROXY', 'all_proxy', 'NO_PROXY', 'no_proxy', 'GLOBAL_AGENT_HTTP_PROXY']) delete env[k];
  // Um cenário: rede, os dois aparelhos (opções de cada um) e o que conferir no fim.
  let free = 6; // cenários ao mesmo tempo: cada um são dois navegadores
  const line = [];
  async function scenario(name, kind, opts, check, limit) {
    if (only && !only.split(',').includes(kind)) return;
    if (free) free--;
    else await new Promise((r) => line.push(r));
    await run(name, kind, opts, check, limit);
    if (line.length) line.shift()();
    else free++;
  }
  async function run(name, kind, opts, check, limit) {
    const shot = SHOTS ? ['fotos=' + path.join(SHOTS, kind)] : [];
    const w = wifi(nets.length, kind);
    nets.push(w);
    w.up();
    // O Linux leva um ou dois segundos para confirmar os endereços IPv6 novos, e aí o Chromium derruba o que estava carregando
    // (ERR_NETWORK_CHANGED): a Trilha ficava sem parte dos scripts. Espera a rede assentar.
    for (let i = 0; i < 60 && ['cel', 'pc'].some((who) => sh('ip', 'netns', 'exec', w.ns[who], 'ip', '-6', 'addr', 'show', 'tentative')); i++) await sleep(100);
    const { server, port, board } = await startServer({ root: ROOT, host: '0.0.0.0', board: true });
    const base = `http://${w.site}:${port}`;
    const first = process.env.ORDEM === 'computador' ? 'pc' : process.env.ORDEM === 'celular' ? 'cel' : Math.random() < 0.5 ? 'pc' : 'cel';
    const logs = { pc: [], cel: [] };
    const procs = [];
    const kids = ['pc', 'cel'].map((who) => {
      const k = spawn('ip', ['netns', 'exec', w.ns[who], process.execPath, SELF, '--aparelho', who, base, FIX, String(limit), ...(opts[who] || []), who === first ? 'abre' : 'espera', ...shot], { env, stdio: ['ignore', 'pipe', 'pipe'] });
      for (const s of [k.stdout, k.stderr]) s.on('data', (d) => (logs[who].push(String(d)), process.env.FALANTE && process.stdout.write(`${kind} ${d}`)));
      procs.push(k);
      // Se um aparelho termina com erro, o outro esperaria por ele para sempre.
      return new Promise((r) => k.on('exit', (code) => (code && setTimeout(() => procs.forEach((x) => x.kill()), 5000), r())));
    });
    // O celular avisa quando a pessoa permite: o sistema deixa de barrar.
    const watch = setInterval(() => {
      if (board.get('permitir')) clearInterval(watch), w.allow();
      if (board.get('abrir')) clearInterval(watch), w.open(); // a rede volta (cenário volta)
    }, 100);
    await Promise.all(kids);
    if (SHOTS) for (const who of ['pc', 'cel']) fs.writeFileSync(path.join(SHOTS, `${kind}-${who}.txt`), logs[who].join(''));
    clearInterval(watch);
    server.close();
    const get = (k) => board.get(k) || '';
    try {
      check({ telas: { cel: get('telas-cel'), pc: get('telas-pc') }, detalhes: { cel: get('detalhes-cel'), pc: get('detalhes-pc') }, recebidas: +get('recebidas') || 0, tempo: +get('tempo') || 0, via: get('via'), spot: get('spot'), capas: get('capas'), desistiu: { cel: +get('desistiu-cel'), pc: +get('desistiu-pc') } });
      passed++;
      console.log(`  ✓ ${name} (${get('tempo') ? `${(+get('tempo') / 1000).toFixed(1)} s; ` : ''}abriu: ${first === 'pc' ? 'computador' : 'celular'})`);
    } catch (e) {
      failed.push(name);
      console.log(`  ✗ ${name} (abre: ${first === 'pc' ? 'computador' : 'celular'})\n      ${e.message}`);
      for (const who of ['cel', 'pc']) console.log(`      [${who}] ${logs[who].join('').split('\n').filter(Boolean).filter((l, i, all) => i >= all.length - 8 || l.includes('não abriu')).join('\n      ')}`);
    }
  }
  const ok = (cond, msg) => {
    if (!cond) throw new Error(msg);
  };
  console.log('\nRede: celular e computador, cada um na sua rede, numa ponte (como no mesmo Wi-Fi)');
  const last = (telas) => telas.split('\n').pop();
  await Promise.all([
    scenario(
      'mesmo Wi-Fi com multicast: a conexão direta abre e as 21 músicas chegam, com as capas',
      'livre',
      {},
      (r) => {
        ok(r.recebidas === 21, `recebidas: ${r.recebidas}`);
        ok(r.capas === '14 de 14', `músicas com a imagem da capa: ${r.capas}`);
      },
      60
    ),
    scenario(
      'roteador sem multicast: não abre; o celular explica e pede a câmera, o computador manda tocar nele; com a permissão, as músicas chegam',
      'sem-multicast',
      { cel: ['consertar'] },
      (r) => {
        ok(/não deixou os dois aparelhos se acharem/.test(r.telas.cel) && /botões: Permitir a câmera/.test(r.telas.cel), 'celular: ' + r.telas.cel.slice(-400));
        ok(/No Celular Android, abra a Trilha em Ajustes → Seus aparelhos e toque em “Permitir a câmera”/.test(r.telas.pc), 'computador: ' + r.telas.pc.slice(-400));
        ok(r.recebidas === 21, `recebidas depois da permissão: ${r.recebidas}`);
      },
      120
    ),
    scenario(
      'dois roteadores em casa: o computador não alcança o celular; ele oferece “Permitir a câmera”, o celular manda tocar nele, e as músicas chegam',
      'dois-roteadores',
      { cel: ['camera'], pc: ['consertar'] },
      (r) => {
        ok(/aviso: O Celular Android não respondeu pelo Wi-Fi\. Toque em “Permitir a câmera”.* · botões: Permitir a câmera, O que fazer, Copiar detalhes/.test(r.telas.pc), 'computador: ' + r.telas.pc.slice(-600));
        ok(/aviso: O Computador Linux não respondeu pelo Wi-Fi\. Abra a Trilha nele, em Ajustes → Seus aparelhos, e toque em “Permitir a câmera”.* · botões: O que fazer, Copiar detalhes/.test(r.telas.cel), 'celular: ' + r.telas.cel.slice(-600));
        // O retrato do relatório de 22 de dezembro de 2026: o computador tenta o endereço do celular e nada
        // chega lá; o celular nem tem um endereço para tentar.
        const d = r.detalhes.pc;
        ok(/motivo provável: isolado/.test(d) && /Endereços daqui: mdns · de lá: ip$/m.test(d), 'detalhes: ' + d);
        ok(/^Tentativas daqui: [1-9]\d* enviadas, 0 respondidas, 0 recebidas, 1 pelo Wi-Fi$/m.test(d), 'detalhes: ' + d);
        // O celular procurou o computador na rede dele inteira, que é outra: não havia ninguém ali.
        ok(/^Tentativas daqui: \d+ enviadas, 0 respondidas, 0 recebidas, 0 pelo Wi-Fi$/m.test(r.detalhes.cel) && /endereços procurados na rede: 253 daqui, 0 de lá$/m.test(r.detalhes.cel), 'detalhes do celular: ' + r.detalhes.cel);
        // Quem desiste avisa o outro: os dois explicam juntos, e um sabe quanto o outro tentou.
        ok(Math.abs(r.desistiu.pc - r.desistiu.cel) < 4000, `desistiram com ${r.desistiu.cel - r.desistiu.pc} ms de diferença`);
        ok(/^Tentativas de lá: [1-9]\d* enviadas, 0 respondidas, 0 recebidas, 1 pelo Wi-Fi/m.test(r.detalhes.cel), 'detalhes do celular: ' + r.detalhes.cel);
        ok(r.recebidas === 21, `recebidas depois da permissão: ${r.recebidas}`);
      },
      90
    ),
    scenario(
      'o celular não ouve o que vai para todos, e o computador não tem câmera nem microfone para mostrar o endereço: as músicas chegam, sem ninguém tocar em nada',
      'mao-unica',
      { cel: ['camera'], pc: ['sem-camera'] },
      (r) => {
        ok(r.recebidas === 21, `recebidas: ${r.recebidas} · computador: ${r.telas.pc.slice(-500)}`);
        ok(!/aviso: /.test(r.telas.pc + r.telas.cel), 'avisou de uma falha: ' + (r.telas.pc + r.telas.cel).slice(-500)); // na primeira tentativa
      },
      75
    ),
    scenario(
      'nada do computador entra no celular antes de o celular falar com ele, e o endereço do computador está longe: a procura chega até lá, na primeira tentativa',
      'procura',
      { cel: ['camera'], pc: ['sem-camera'] },
      (r) => {
        ok(r.recebidas === 21, `recebidas: ${r.recebidas} · computador: ${r.telas.pc.slice(-500)}`);
        ok(!/aviso: /.test(r.telas.pc + r.telas.cel), 'avisou de uma falha: ' + (r.telas.pc + r.telas.cel).slice(-500));
        ok(/^via: host → host, achado na procura/.test(r.via), 'por onde abriu: ' + r.via);
        ok(/^10\.78\.\d+\.250$/.test(r.spot), 'endereço guardado para a próxima vez: ' + r.spot);
      },
      75
    ),
    scenario(
      'dois roteadores, com os dois endereços à mostra e o firewall do computador: não abre, e os dois dizem que as redes são diferentes',
      'roteadores',
      { cel: ['camera', 'explicar'], pc: ['camera'] },
      (r) => {
        ok(r.recebidas === 0, `recebidas: ${r.recebidas}`);
        for (const [quem, tela] of [['celular', r.telas.cel], ['computador', r.telas.pc]]) ok(/aviso: Os dois parecem estar em redes diferentes dentro de casa: .* · botões: O que fazer, Copiar detalhes$/.test(last(tela)), `${quem}: ${tela.slice(-700)}`);
        ok(/motivo provável: roteadores/.test(r.detalhes.pc) && /^Mesma rede de casa: não · endereços procurados na rede: 0 daqui, 0 de lá$/m.test(r.detalhes.pc), 'detalhes: ' + r.detalhes.pc);
      },
      75
    ),
    scenario(
      'o Wi-Fi isola os dois, e o celular está ligado ao computador por um cabo USB: as músicas vêm pelo cabo, mesmo com o celular no 4G',
      'cabo',
      { cel: ['camera', '4g'], pc: ['sem-camera'] },
      (r) => {
        ok(r.recebidas === 21, `recebidas: ${r.recebidas} · celular: ${r.telas.cel.slice(-500)}`);
        ok(/^via: host/.test(r.via), 'por onde abriu: ' + r.via);
      },
      75
    ),
    scenario(
      'o Wi-Fi isola os dois, e o celular entra no hotspot do computador: as músicas vêm por ali, sem ninguém tocar em nada',
      'hotspot',
      { cel: ['camera'], pc: ['sem-camera'] },
      (r) => {
        ok(r.recebidas === 21, `recebidas: ${r.recebidas} · celular: ${r.telas.cel.slice(-500)}`);
        ok(/^via: host/.test(r.via) || /^via: prflx/.test(r.via), 'por onde abriu: ' + r.via);
      },
      75
    ),
    scenario(
      'a rede volta sozinha: a Trilha tenta de novo em poucos segundos, sem ninguém tocar em nada',
      'volta',
      { cel: ['camera', 'esperar'], pc: ['camera'] },
      (r) => {
        ok(r.recebidas === 21, `recebidas: ${r.recebidas}`);
        ok(r.tempo > 0 && r.tempo < 20000, `demorou ${r.tempo} ms depois de a rede voltar`);
        ok(/^via: host/.test(r.via), 'por onde abriu: ' + r.via);
      },
      90
    ),
    scenario(
      'isolamento de clientes: a pessoa permite a câmera também no computador, não adianta, e os dois dizem por quê',
      'isolado',
      { cel: ['camera', 'explicar'], pc: ['consertar'] },
      (r) => {
        ok(r.recebidas === 0, `recebidas: ${r.recebidas}`);
        for (const [quem, tela] of [['celular', r.telas.cel], ['computador', r.telas.pc]]) ok(/não respondeu pelo Wi-Fi\. Deixe a Trilha aberta na tela .* no mesmo Wi-Fi, com o mesmo nome\. A Trilha continua tentando sozinha\. · botões: O que fazer, Copiar detalhes$/.test(last(tela)), `${quem}: ${tela.slice(-900)}`);
        ok(!/Permitir no Android|Dispositivos por perto/.test(r.telas.cel + r.telas.pc), 'falou da permissão do Android, que não falta');
        const d = r.detalhes.pc;
        ok(/motivo provável: isolado/.test(d) && /Endereços daqui: ip · de lá: ip$/m.test(d), 'detalhes: ' + d);
        ok(/^Tentativas daqui: [1-9]\d* enviadas, 0 respondidas, 0 recebidas, 1 pelo Wi-Fi$/m.test(d), 'detalhes: ' + d);
        ok(/^Falhas seguidas: [1-9]\d* · última conexão que abriu: nenhuma ainda$/m.test(d), 'detalhes: ' + d);
      },
      130
    ),
    scenario(
      'Android 17 sem a permissão, no Início: um aviso oferece “Permitir”, o computador aponta para o celular, e as músicas chegam em seguida',
      'android17',
      { cel: ['camera', 'android17', 'inicio'] },
      (r) => {
        ok(/toast: Para trocar músicas com o Computador \S+, falta uma permissão do Android\. · botões: Permitir$/m.test(r.telas.cel), 'celular: ' + r.telas.cel.slice(-600));
        ok(/Falta uma permissão no Celular Android: .* Nele, abra a Trilha em Ajustes → Seus aparelhos e toque em “Permitir no Android”/.test(r.telas.pc), 'computador: ' + r.telas.pc.slice(-600));
        ok(!/não deixa os aparelhos conversarem entre si/.test(r.telas.cel + r.telas.pc), 'culpou o Wi-Fi: ' + r.telas.pc.slice(-600));
        ok(r.recebidas === 21, `recebidas depois da permissão: ${r.recebidas}`);
      },
      90
    ),
    scenario(
      'Android 17 sem a permissão, em Ajustes: o botão pede; a pessoa recusa, permite pelas configurações do celular, e a Trilha continua sozinha',
      'android17-recusa',
      { cel: ['camera', 'android17', 'recusar'] },
      (r) => {
        ok(/aviso: Falta uma permissão: sem ela, o Android não deixa o \S+ falar com o Computador .* · botões: Permitir no Android/.test(r.telas.cel), 'antes: ' + r.telas.cel.slice(-900));
        ok(/aviso: Aceite os avisos do \S+ e do Android\..* · botões: Esperando a permissão…/.test(r.telas.cel), 'pedindo: ' + r.telas.cel.slice(-900));
        ok(/aviso: O Android ainda não deixa .* Apps → .* → Permissões → Dispositivos por perto e escolha Permitir .* · botões: Permitir no Android/.test(r.telas.cel), 'recusada: ' + r.telas.cel.slice(-900));
        ok(/Falta uma permissão no Celular Android/.test(r.telas.pc), 'computador: ' + r.telas.pc.slice(-600));
        ok(r.recebidas === 21, `recebidas depois da permissão: ${r.recebidas}`);
      },
      120
    ),
    scenario(
      'um tablet que não diz a versão do Android lê o código, sem a permissão: os avisos do Android vêm sozinhos, e as músicas chegam',
      'android17-conecta',
      { cel: ['camera', 'android17', 'tablet', 'codigo'] },
      (r) => {
        ok(r.recebidas === 21, `recebidas: ${r.recebidas} · tablet: ${r.telas.cel.slice(-600)}`);
        ok(r.tempo < 30000, `demorou ${r.tempo} ms`);
        ok(!/não respondeu pelo Wi-Fi/.test(r.telas.cel + r.telas.pc), 'culpou o Wi-Fi: ' + (r.telas.cel + r.telas.pc).slice(-600));
      },
      60
    ),
    scenario(
      'um navegador que não diz o motivo: os dois dizem que pode faltar a permissão, o botão pede, e as músicas chegam',
      'android17-mudo',
      { cel: ['camera', 'android17', 'tablet', 'mudo'] },
      (r) => {
        ok(/aviso: Pode faltar uma permissão: sem ela, o Android não deixa o \S+ falar com o Computador .* · botões: Permitir no Android, O que fazer, Copiar detalhes/.test(r.telas.cel), 'tablet: ' + r.telas.cel.slice(-900));
        ok(/Pode faltar uma permissão no Tablet Android: .* Nele, abra a Trilha em Ajustes → Seus aparelhos e toque em “Permitir no Android”/.test(r.telas.pc), 'computador: ' + r.telas.pc.slice(-900));
        ok(/motivo provável: android-la/.test(r.detalhes.pc) && /rede local: pode faltar a permissão do Android/.test(r.detalhes.pc) && !/rede local: liberada/.test(r.detalhes.pc), 'detalhes: ' + r.detalhes.pc);
        ok(r.recebidas === 21, `recebidas depois da permissão: ${r.recebidas}`);
      },
      110
    ),
  ]);
  if (only && !passed && !failed.length) (console.log(`Não há o cenário "${only}".`), failed.push(only));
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
    args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required', ...(opts.includes('sem-camera') ? [] : ['--use-fake-device-for-media-stream'])],
  });
  const phone = pw.devices['Galaxy S24'];
  if (opts.includes('android17')) phone.userAgent = phone.userAgent.replace(/Android \d+/, 'Android 17');
  // Um tablet no modo computador do Chrome: diz que é um Linux, sem a versão do Android. O toque o entrega.
  if (opts.includes('tablet')) Object.assign(phone, { userAgent: phone.userAgent.replace(/\(Linux; Android[^)]*\)/, '(X11; Linux x86_64)').replace(' Mobile', ''), viewport: { width: 1280, height: 800 }, screen: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const ctx = await browser.newContext({ ...(role === 'cel' ? phone : { viewport: { width: 1280, height: 860 } }), permissions: opts.includes('camera') ? ['camera'] : [] });
  await ctx.addInitScript((cfg) => (window.__trilhaSync = cfg), { relays: [LOCAL.replace(/^http/, 'ws') + '/relay'], ice: [] });
  // Sem tela, o Chromium diz "denied" para uma permissão em que ninguém mexeu. Para uma pessoa, seria "prompt".
  await ctx.addInitScript(() => {
    const query = navigator.permissions.query.bind(navigator.permissions);
    const real = Object.getOwnPropertyDescriptor(PermissionStatus.prototype, 'state').get;
    navigator.permissions.query = async (what) => {
      const st = await query(what);
      if (['camera', 'microphone'].includes(what.name)) Object.defineProperty(st, 'state', { get: () => (real.call(st) === 'granted' ? 'granted' : 'prompt') });
      return st;
    };
  });
  if (opts.includes('4g')) await ctx.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: Object.assign(new EventTarget(), { type: 'cellular' }) }));
  const page = await ctx.newPage();
  page.on('pageerror', (e) => say('erro na página:', e.message));
  if (process.env.FALANTE) page.on('requestfailed', (r) => say('pedido que falhou:', r.url(), r.failure()?.errorText)).on('console', (m) => say('página:', m.text()));
  // Os avisos do Chrome e do Android: aparecem quando a página pede algo a um endereço da rede em que o aparelho está.
  // Quem aceita não recebe resposta nenhuma (não há ninguém ali); quem recusa recebe um erro.
  await page.route(/^https:\/\/10\.78\./, async (route) => {
    say('aviso do Android na tela');
    await sleep(1500);
    if (opts.includes('recusar')) return route.abort('accessdenied');
    await ctl('permitir', 1);
  });
  say('abrindo a Trilha');
  await page.goto(LOCAL + '/index.html');
  say('página carregada');
  await page.waitForSelector('html.ready', { timeout: 30000 }).catch(async (e) => {
    // A Trilha não abriu: o que a página tinha até ali diz se foi a máquina, a rede do teste ou o app.
    const has = page.evaluate(async () => {
      const locks = await Promise.race([navigator.locks.query(), new Promise((r) => setTimeout(r, 1000, {}))]);
      const late = [...document.scripts].filter((x) => x.src && !performance.getEntriesByName(x.src).some((r) => r.responseEnd > 0)).map((x) => x.src.split('/').pop());
      return JSON.stringify({ classe: document.documentElement.className, estado: document.readyState, visivel: document.visibilityState, tela: document.querySelector('#view')?.innerText.slice(0, 160), ativa: V.copia?.active, banco: V.store?.persistent, travas: [(locks.held || []).length, (locks.pending || []).length], musicas: V.lib?.tracks?.size, app: V.plat?.booted, faltou: late });
    });
    say('a Trilha não abriu:', await Promise.race([has, sleep(5000).then(() => 'a página não responde')]).catch((x) => x.message), 'carga da máquina:', os.loadavg().map((x) => x.toFixed(1)).join(' '));
    throw e;
  });
  // Quem tem o id menor abre a conexão direta.
  await page.evaluate(async (id) => {
    await V.sync.start();
    const me = { ...V.sync.me, id };
    await V.store.setKv('sync:me', me);
    V.sync._t.setMe(me);
  }, (opts.includes('abre') ? '0000' : 'ffff') + Math.random().toString(16).slice(2).padEnd(12, '0').slice(0, 12));
  if (role === 'pc') {
    await page.setInputFiles('#in-folder', path.join(FIX, 'biblioteca'));
    await page.waitForFunction(() => !V.lib.importing && [...V.lib.tracks.values()].filter((t) => t.src === 'blob').length >= 21, null, { timeout: 90000 });
    await ctl('url', await page.evaluate(async () => (window.__inv = await V.sync.invite(() => {})).url));
  } else {
    await page.evaluate(() => (V.sync.ui.ask = async () => 'tudo'));
    let url = '';
    while (!url) (url = await ctl('url')) || (await sleep(300));
    // codigo: como quem lê o código pela Trilha (aparelhos.js); os outros cenários vão direto ao motor.
    await page.evaluate(([c, asPerson]) => (asPerson ? V.devices.join(c, true) : V.sync.join(c)), [url.split('#parear=')[1], opts.includes('codigo')]);
  }
  await page.evaluate((v) => V.ui.go(v), opts.includes('inicio') ? 'inicio' : 'ajustes');
  if (!opts.includes('inicio')) await page.click('.set-list [data-id=sync]');
  // O que a tela diz: a linha do outro aparelho em Ajustes ou, fora de lá, um aviso com botão.
  const screen = () =>
    page.evaluate(() => {
      const r = document.querySelector('.dev');
      const t = !r && document.querySelector('#toasts .toast:has(button)');
      if (t) return `toast: ${t.querySelector('span').textContent} · botões: ${t.querySelector('button').textContent}`;
      if (!r) return '';
      const w = r.querySelector('[data-dev-w]').textContent;
      const b = [...r.querySelectorAll('[data-dev-f] button')].map((x) => x.textContent.trim());
      return (w ? 'aviso: ' + w : 'sem aviso') + (b.length ? ' · botões: ' + b.join(', ') : '');
    });
  let seen = '';
  let told = 0; // a falha que os detalhes contam
  let fixed = false;
  const fotos = (opts.find((o) => o.startsWith('fotos=')) || '').slice(6);
  let nShot = 0;
  let tStart = Date.now();
  while (Date.now() - t0 < LIMIT) {
    const sc = await screen();
    if (sc && sc !== seen.split('\n').pop()) {
      seen += (seen ? '\n' : '') + sc;
      await ctl('telas-' + role, seen);
      say(sc);
      if (fotos && /^(aviso|toast)/.test(sc)) {
        await page.evaluate(() => document.querySelector('.dev')?.scrollIntoView({ block: 'center' }));
        await page.screenshot({ path: `${fotos}-${role}-${++nShot}.png` }).catch(() => {});
      }
    }
    // O texto de "Copiar detalhes" de cada falha, sem passar pela área de transferência.
    const failed = /Copiar detalhes/.test(sc) ? await page.evaluate(() => (V.sync.list()[0].fail || { at: 0 }).at) : 0;
    if (failed > told) {
      if (!told) await ctl('desistiu-' + role, failed);
      told = failed;
      const text = await page.evaluate(async () => {
        let got = '';
        navigator.clipboard.writeText = async (t) => void (got = t);
        await V.devices.copyDetails(V.sync.list()[0].id);
        return got;
      });
      await ctl('detalhes-' + role, text);
      say(text.replace(/\n/g, '\n      '));
    }
    if (opts.includes('consertar') && !fixed && /botões: Permitir a câmera/.test(sc)) {
      // A pessoa olha as duas telas e toca no botão. Os dois desistem com 1 ou 2 s de diferença: espera o
      // aviso do outro aparelho aparecer (até 15 s), com os detalhes anotados, antes da permissão.
      const t1 = Date.now();
      const other = role === 'cel' ? 'pc' : 'cel';
      while (!(/Permitir a câmera/.test(await ctl('telas-' + other)) && (await ctl('detalhes-' + other))) && Date.now() - t1 < 15000) await sleep(400);
      // Toca em "Permitir a câmera" e em "Permitir" no aviso do navegador. Aqui a permissão vem
      // primeiro: o aviso de permissão mudada já faz a Trilha tentar de novo (e o botão some).
      fixed = true;
      await ctx.grantPermissions(['camera']);
      await page.evaluate(() => document.querySelector('[data-act="sync-camera"]')?.click());
    }
    if (role === 'cel') {
      // A rede volta quando os dois já desistiram uma vez; daí em diante, ninguém toca em nada.
      if (opts.includes('esperar') && !fixed && (await ctl('detalhes-cel')) && (await ctl('detalhes-pc'))) {
        fixed = true;
        await ctl('abrir', 1);
        tStart = Date.now();
      }
      // A permissão do Android: a pessoa vê o que o computador diz e toca no botão (do aviso ou de
      // Ajustes). Se recusar, lê o que aparece e permite pelas configurações do celular.
      if (opts.includes('android17') && !opts.includes('codigo') && !fixed && /botões: Permitir/.test(sc)) {
        const t1 = Date.now();
        while (!(/Permitir no Android/.test(await ctl('telas-pc')) && (!opts.includes('mudo') || (await ctl('detalhes-pc')))) && Date.now() - t1 < 15000) await sleep(400);
        fixed = true;
        await page.click(opts.includes('inicio') ? '#toasts .toast button' : '[data-act="sync-lan"]');
        continue;
      }
      const why = /continua tentando sozinha|redes diferentes/;
      if (opts.includes('explicar') && why.test(sc) && why.test(await ctl('telas-pc'))) break; // os dois já desistiram e explicaram
      if (opts.includes('recusar') && /O Android ainda não deixa/.test(sc) && !(await ctl('permitir'))) await ctl('permitir', 1);
      const n = await page.evaluate(() => [...V.lib.tracks.values()].filter((t) => t.from).length);
      if (n >= 21) {
        await ctl('recebidas', n);
        await ctl('capas', await page.evaluate(() => {
          const a = [...V.lib.tracks.values()].filter((t) => t.from && t.cover);
          return `${a.filter((t) => V.lib.covers.has(t.cover)).length} de ${a.length}`;
        }));
        await ctl('tempo', Date.now() - tStart);
        await ctl('via', await page.evaluate(() => ((v) => (v ? `via: ${v.mine} → ${v.peer}${v.sought ? ', achado na procura' : ''}` : ''))(V.sync.list()[0].via)));
        await ctl('spot', await page.evaluate(() => V.sync.pairs[0].spot || 'nenhum'));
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
