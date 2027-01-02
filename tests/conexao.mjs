// Teste das telas da conexão direta que não abriu (js/aparelhos.js): em Ajustes → Seus aparelhos, o motivo, os
// botões que aparecem, a janela "O que fazer" e o texto de "Copiar detalhes", em cada situação.
//
//   node tests/conexao.mjs
//
// Aqui a falha é de mentira: V.sync.list devolve o que uma conexão de verdade deixaria. Quem confere a conexão de
// verdade, entre duas redes, é o tests/rede.mjs. Confere:
//   - um computador sem câmera nem microfone (não há permissão para pedir): o motivo, "O que fazer" com os passos que
//     valem para ele e, ao ligar um fone com microfone, o botão "Permitir o microfone", mesmo sem o navegador avisar;
//   - um computador com a câmera bloqueada: o passo diz para liberar;
//   - a Trilha fora da tela no celular; os dois em roteadores diferentes; o relatório copiado;
//   - no celular: os passos vistos de lá, e a janela, mais alta que a tela, aberta no começo;
//   - a permissão "Dispositivos por perto" que falta ou pode faltar, também num tablet que não diz a versão do Android (o
//     relato de 2 de janeiro de 2027): o que o computador diz, o que o tablet diz antes e depois de pedir, e os passos.

import { start, ok, PC, PHONE } from './navegador.mjs';

const t = await start();

// As permissões como uma pessoa as teria (sem tela, o Chromium diz "denied" para todas) e os aparelhos de som e imagem
// que o computador tem. window.__liga(tipo) liga um, como quem encaixa um fone; com calado, o navegador não avisa a página.
const gear = (state) => (ctx) =>
  ctx.addInitScript((state) => {
    const have = [];
    const query = navigator.permissions.query.bind(navigator.permissions);
    navigator.permissions.query = async (what) => (state[what.name] ? Object.assign(new EventTarget(), { state: state[what.name] }) : query(what));
    window.__olhou = 0; // quantas vezes a Trilha conferiu os aparelhos de som e imagem
    navigator.mediaDevices.enumerateDevices = async () => (window.__olhou++, have.map((kind) => ({ kind, deviceId: '', groupId: '', label: '' })));
    window.__liga = (kind, calado) => (have.push(kind), calado || navigator.mediaDevices.dispatchEvent(new Event('devicechange')));
  }, state);

// Um par já conectado antes, com a última falha dada em net; o resto (more) por cima do que a lista diz.
const fail = (g, peer, net = {}, more = {}) =>
  g.js(async ({ peer, net, more }) => {
    const S = V.sync;
    await S.start();
    if (!S.pairs.length) {
      const k = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
      await S._t.addPair(S._t.cleanPair({ id: 'par1', k, peer: { id: 'ffff000011112222', name: peer }, rule: 'tudo', created: Date.now(), synced: Date.now() - 3600000 }));
      window.__lista = S.list;
      S.syncNow = (id) => (window.__pediu = id);
    }
    const base = { mine: ['mdns', 'stun'], peer: ['ip', 'stun'], up: false, gotPeer: true, same: true, ice: 'disconnected', myNet: '', peerNet: 'wifi', peerVer: '1.9.9', tries: { out: 241, back: 0, seen: 0, lan: 1 }, sought: 0, apart: null, held: false, lan: '', peerLan: '', site: 'granted' };
    S.list = () => window.__lista().map((p) => ({ ...p, online: true, relays: 3, seen: Date.now(), front: true, show: '', ...more, fail: { at: Date.now(), why: 'sem conexão direta', net: { ...base, ...net } } }));
    V.ui.go('ajustes', { force: true });
    V.ui.openSetting('sync');
    await new Promise((r) => setTimeout(r, 150));
  }, { peer, net, more });
const row = (g) =>
  g.js(() => {
    const r = document.querySelector('.dev');
    return { status: r.querySelector('[data-dev-st]').textContent, warn: r.querySelector('[data-dev-w]').textContent, buttons: [...r.querySelectorAll('[data-dev-f] button')].map((b) => b.textContent.trim()) };
  });
const help = async (g) => {
  await g.p.click('[data-act="sync-help"]');
  await g.until(() => document.querySelector('.dlg .pair-steps'), null, 'a janela “O que fazer”');
  return g.js(() => ({ title: document.querySelector('.dlg h2').textContent, steps: [...document.querySelectorAll('.dlg .pair-steps li')].map((x) => x.textContent) }));
};
const shut = (g) => g.js(() => V.ui.closeDialogs());
const copied = (g) =>
  g.js(async () => {
    let got = '';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x) => void (got = x) } });
    await V.devices.copyDetails('par1');
    return got;
  });
const same = (got, want, msg) => ok(JSON.stringify(got) === JSON.stringify(want), `${msg}: ${JSON.stringify(got)}`);

const pc = async () => {
  const g = await t.open('computador sem câmera', PC, gear({ camera: 'prompt', microphone: 'prompt' }));
  await g.step('o celular não respondeu: o motivo em uma frase, “O que fazer” e “Copiar detalhes”', async () => {
    await fail(g, 'Celular Android');
    const r = await row(g);
    same(r.warn, 'O Celular Android não respondeu pelo Wi-Fi. Deixe a Trilha aberta na tela dele e confira se os dois estão no mesmo Wi-Fi, com o mesmo nome. A Trilha continua tentando sozinha.', 'motivo');
    same(r.buttons, ['O que fazer', 'Copiar detalhes'], 'botões');
    ok(/^Aberto agora · /.test(r.status), 'estado: ' + r.status);
    await g.shot('conexao computador');
  });
  await g.step('“O que fazer”: os passos deste par, e “Tentar agora” tenta', async () => {
    const h = await help(g);
    same(h.title, 'Para o Celular Android se conectar', 'título');
    ok(h.steps.length === 5, 'passos: ' + h.steps.join(' | '));
    for (const [i, re] of [/Celular Android e deixe na tela/, /mesmo roteador/, /Desligue e ligue o Wi-Fi do Celular Android/, /endereço deste computador.*fone com microfone.*“Permitir o microfone”.*Configurações do site → Câmera/, /cabo USB.*ancoragem.*dados móveis/].entries()) ok(re.test(h.steps[i]), `passo ${i + 1}: ${h.steps[i]}`);
    await g.shot('conexao o que fazer');
    await g.p.click('.dlg .btn.primary');
    await g.toast('Sincronizando com o Celular Android');
    same(await g.js(() => [window.__pediu, !!document.querySelector('.dlg')]), ['par1', false], 'pediu e fechou');
  });
  await g.step('um fone com microfone ligado agora: aparece “Permitir o microfone”', async () => {
    await g.js(() => window.__liga('audioinput'));
    await g.until(() => document.querySelector('.dev [data-act="sync-camera"]'), null, 'o botão da permissão');
    const r = await row(g);
    same(r.buttons, ['Permitir o microfone', 'O que fazer', 'Copiar detalhes'], 'botões');
    ok(/não respondeu pelo Wi-Fi\. Toque em “Permitir o microfone”.*endereço deste computador/.test(r.warn), r.warn);
    const h = await help(g);
    ok(/Toque em “Permitir o microfone”/.test(h.steps[3]), 'passo 4: ' + h.steps[3]);
    await shut(g);
  });
  await g.step('a Trilha fora da tela no celular: o estado e o motivo dizem isso, e não culpam o Wi-Fi', async () => {
    await fail(g, 'Celular Android', {}, { front: false });
    const r = await row(g);
    ok(/^Aberto em segundo plano · /.test(r.status), 'estado: ' + r.status);
    ok(/^A Trilha está fora da tela no Celular Android.*Abra a Trilha nele e deixe na tela/.test(r.warn), r.warn);
    await fail(g, 'Celular Android', { same: false }, { front: false });
    ok(/redes diferentes/.test((await row(g)).warn), 'com o celular em outra rede, o motivo é a rede: ' + (await row(g)).warn);
  });
  await g.step('cada um num roteador da casa: o motivo diz isso', async () => {
    await fail(g, 'Celular Android', { mine: ['ip', 'stun'], apart: true });
    const r = await row(g);
    ok(/redes diferentes dentro de casa/.test(r.warn), r.warn);
    same(r.buttons, ['O que fazer', 'Copiar detalhes'], 'botões');
  });
  await g.step('“Copiar detalhes”: o que falta saber para achar a causa, e nenhum endereço', async () => {
    await fail(g, 'Celular Android', { apart: null }, { front: false, last: { ice: 'checking', held: false, sought: 253, tries: { out: 150, back: 0, seen: 0, lan: 0 } }, via: { at: Date.now(), mine: 'host', peer: 'host', ip: 4, fails: 2, sought: true } });
    const d = await copied(g);
    for (const re of [/motivo provável: isolado/, /câmera: prompt \(não tem\) · microfone: prompt · /, /na tela agora: não$/m, /^Mesma rede de casa: não deu para saber · endereços procurados na rede: 0 daqui, 253 de lá$/m, /daqui host, de lá host · IPv4 · achado na procura · depois de 2 falhas$/m, /^Tentativas de lá: 150 enviadas/m]) ok(re.test(d), `${re}\n${d}`);
    ok(!/\d+\.\d+\.\d+\.\d+/.test(d.replace(/^Navegador:.*$/m, '')), 'um endereço no texto: ' + d);
    await fail(g, 'Celular Android', { apart: true }, { front: null });
    ok(/na tela agora: não informado$/m.test(await copied(g)) && /^Mesma rede de casa: não · /m.test(await copied(g)), await copied(g));
  });
  const TAB = 'Tablet Android';
  const net = { mine: ['ip', 'stun'], apart: false };
  await g.step('um tablet de antes da 2.8.13, sem a versão do Android: o “liberada” dele não tem prova, e a tela lembra da permissão', async () => {
    await fail(g, 'Celular Android', { ...net, peerLan: 'ok', peerVer: '2.8.12' }, { name: TAB, os: 'Android', lan: 'ok' });
    ok(/não respondeu pelo Wi-Fi.* No Tablet Android, confira também se o navegador tem a permissão “Dispositivos por perto”/.test((await row(g)).warn), (await row(g)).warn);
    ok(/· Android · rede: wifi · rede local: liberada, sem prova ·/.test(await copied(g)), await copied(g));
    const h = await help(g);
    ok(/Nas configurações do Tablet Android, permita “Dispositivos por perto” ao navegador\..*Permissões.*negue e permita de novo.*Android 17/.test(h.steps[1]), 'passo 2: ' + h.steps.join(' | '));
    await shut(g);
    await fail(g, 'Celular Android', { ...net, peerLan: 'ok', peerVer: '2.8.13' }, { name: TAB, os: 'Android', lan: 'ok' });
    ok(!/Dispositivos por perto/.test((await row(g)).warn + (await help(g)).steps.join()) && /rede local: liberada ·/.test(await copied(g)), 'da 2.8.13 em diante, o “liberada” tem prova');
    await shut(g);
  });
  await g.step('pode faltar a permissão no tablet: o computador diz onde tocar; se uma conexão já abriu, o motivo é outro', async () => {
    await fail(g, 'Celular Android', { ...net, peerLan: 'talvez', peerVer: '2.8.13' }, { name: TAB, os: 'Android 17', lan: 'talvez' });
    const r = await row(g);
    ok(/^Pode faltar uma permissão no Tablet Android: .* Nele, abra a Trilha em Ajustes → Seus aparelhos e toque em “Permitir no Android”\.$/.test(r.warn), r.warn);
    same(r.buttons, ['O que fazer', 'Copiar detalhes'], 'botões');
    ok(/motivo provável: android-la/.test(await copied(g)) && /rede local: pode faltar a permissão do Android \(não deu para conferir\)/.test(await copied(g)), await copied(g));
    await fail(g, 'Celular Android', { ...net, peerLan: 'talvez', peerVer: '2.8.13' }, { name: TAB, os: 'Android 17', lan: 'ok' });
    ok(/não respondeu pelo Wi-Fi/.test((await row(g)).warn), 'não sabia e agora sabe que está lá: não é a permissão, e ela não “faltava”: ' + (await row(g)).warn);
    await fail(g, 'Celular Android', { ...net, peerLan: 'falta', peerVer: '2.8.13' }, { name: TAB, os: 'Android 17', lan: 'ok' });
    ok(/^Faltava uma permissão do Android, que agora está liberada/.test((await row(g)).warn), (await row(g)).warn);
    await fail(g, 'Celular Android', { ...net, peerLan: 'talvez', peerVer: '2.8.13' }, { name: TAB, os: 'Android 17', lan: 'talvez', via: { at: Date.now(), mine: 'host', peer: 'host', ip: 4, fails: 0, sought: false } });
    ok(/^O Tablet Android não respondeu pelo Wi-Fi.* confira também/.test((await row(g)).warn), 'já tinha aberto antes: ' + (await row(g)).warn);
  });
  await g.close();
};

const blocked = async () => {
  const g = await t.open('computador com a câmera bloqueada', { ...PC, colorScheme: 'light' }, gear({ camera: 'denied', microphone: 'prompt' }));
  await g.step('sem o que pedir, o passo diz para liberar a câmera', async () => {
    await fail(g, 'Celular Android');
    same((await row(g)).buttons, ['O que fazer', 'Copiar detalhes'], 'botões');
    const h = await help(g);
    ok(/Libere a câmera para a Trilha nas configurações do navegador \(Configurações do site → Câmera\)/.test(h.steps[3]), 'passo 4: ' + h.steps[3]);
    await shut(g);
  });
  await g.close();
};

// Nem todo fone faz o navegador avisar a página. Com Ajustes na tela, a Trilha confere de 30 em 30 segundos (aqui, 100 vezes
// mais depressa).
const calado = async () => {
  const g = await t.open('fone sem aviso', PC, async (ctx) => {
    await gear({ camera: 'prompt', microphone: 'prompt' })(ctx);
    await ctx.addInitScript(() => {
      const every = window.setInterval;
      window.setInterval = (f, ms, ...a) => every(f, ms === 30000 ? 300 : ms, ...a);
    });
  });
  await g.step('um fone ligado sem o navegador avisar: “Permitir o microfone” aparece sozinho', async () => {
    await fail(g, 'Celular Android');
    same((await row(g)).buttons, ['O que fazer', 'Copiar detalhes'], 'botões, sem o fone');
    await g.js(() => window.__liga('audioinput', true));
    await g.until(() => document.querySelector('.dev [data-act="sync-camera"]'), null, 'o botão da permissão', 3000);
    same((await row(g)).buttons, ['Permitir o microfone', 'O que fazer', 'Copiar detalhes'], 'botões');
  });
  await g.close();

  const h = await t.open('sem fone', PC, async (ctx) => {
    await gear({ camera: 'prompt', microphone: 'prompt' })(ctx);
    await ctx.addInitScript(() => {
      const every = window.setInterval;
      window.setInterval = (f, ms, ...a) => every(f, ms === 30000 ? 100 : ms, ...a);
    });
  });
  await h.step('a conferência só corre com Ajustes na tela, e também dentro do Modo CD', async () => {
    const more = () => h.js(async () => {
      const n = window.__olhou;
      await new Promise((r) => setTimeout(r, 700));
      return window.__olhou > n;
    });
    await fail(h, 'Celular Android');
    ok(await more(), 'com Ajustes na tela, devia conferir');
    await h.js(() => V.ui.go('inicio', { force: true }));
    ok(!(await more()), 'no Início, não há botão para mostrar');
    await h.js(() => (V.fluxo.show(true, { instant: true }), V.ui.go('ajustes')));
    await h.js(() => V.ui.openSetting('sync'));
    await h.until(() => V.ui.cdPage && document.querySelector('.dev'), null, 'Ajustes dentro do Modo CD');
    ok(await more(), 'com Ajustes aberto pelo Modo CD, devia conferir');
  });
  await h.close();
};

const phone = async () => {
  const g = await t.open('celular', PHONE, gear({ camera: 'prompt', microphone: 'prompt' }));
  await g.step('o computador não respondeu: os passos vistos do celular, com a janela aberta no começo', async () => {
    await fail(g, 'Computador Windows', { mine: ['ip', 'stun'], peer: ['mdns', 'stun'], sought: 253 });
    const r = await row(g);
    ok(/^O Computador Windows não respondeu pelo Wi-Fi\. Deixe a Trilha aberta na tela dos dois/.test(r.warn), r.warn);
    same(r.buttons, ['O que fazer', 'Copiar detalhes'], 'botões');
    const h = await help(g);
    ok(h.steps.length === 5 && /esta tela acesa/.test(h.steps[0]) && /deste aparelho/.test(h.steps[2]) && /No Computador Windows, abra Ajustes/.test(h.steps[3]) && /Ligue este aparelho ao computador/.test(h.steps[4]), 'passos: ' + h.steps.join(' | '));
    const box = await g.js(() => ((b) => [b.scrollTop, b.scrollHeight > b.clientHeight, document.querySelector('.dlg h2').getBoundingClientRect().top > 0, b.contains(document.activeElement)])(document.querySelector('.dlg')));
    same(box, [0, true, true, true], 'a janela, mais alta que a tela, no começo e com o foco dentro');
    await g.shot('conexao celular');
    await shut(g);
  });
  await g.step('o computador tem uma permissão para dar: o passo diz qual', async () => {
    await fail(g, 'Computador Windows', { mine: ['ip'], peer: ['mdns'] }, { show: 'camera' });
    const r = await row(g);
    ok(/Abra a Trilha nele, em Ajustes → Seus aparelhos, e toque em “Permitir a câmera”/.test(r.warn), r.warn);
    ok(/No Computador Windows, toque em “Permitir a câmera”/.test((await help(g)).steps[3]), 'passo 4');
    await shut(g);
  });
  await g.close();
};

// O Chrome de um tablet no modo computador: diz que é um Linux, e a versão do Android não aparece.
const TABLET = { ...t.devices[PHONE], userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', viewport: { width: 1280, height: 800 }, screen: { width: 1280, height: 800 }, deviceScaleFactor: 1 };
const tablet = async () => {
  const g = await t.open('tablet no modo computador', TABLET, gear({ camera: 'prompt', microphone: 'prompt' }));
  const net = { mine: ['ip', 'stun'], peer: ['ip', 'stun'], apart: false, lan: 'talvez' };
  await g.step('sem saber a versão nem se a permissão está lá: diz que pode faltar e oferece o botão', async () => {
    await fail(g, 'Computador Windows', net);
    same(await g.js(async () => (await V.rede.check(), [V.u.kind(), V.rede.os, V.rede.report()])), ['tablet', 'Android', 'talvez'], 'o que a Trilha sabe');
    const r = await row(g);
    ok(/^Pode faltar uma permissão: sem ela, o Android não deixa o \S+ falar com o Computador Windows pelo Wi-Fi\. Toque em “Permitir no Android” e aceite os avisos\./.test(r.warn), r.warn);
    same(r.buttons, ['Permitir no Android', 'O que fazer', 'Copiar detalhes'], 'botões');
    await g.shot('conexao tablet');
  });
  await g.step('pediu, e não mudou nada: o caminho pelas configurações do tablet, e os passos', async () => {
    await g.js(() => (V.rede.asked = true));
    await fail(g, 'Computador Windows', net);
    const r = await row(g);
    ok(/^O Computador Windows ainda não respondeu pelo Wi-Fi\. Nas configurações do tablet, abra Apps → .* → Permissões → Dispositivos por perto e escolha Permitir .*toque em “O que fazer”\.$/.test(r.warn), r.warn);
    same(r.buttons, ['Permitir no Android', 'O que fazer', 'Copiar detalhes'], 'botões');
    ok(/^Nas configurações deste tablet, permita “Dispositivos por perto” ao navegador\./.test((await help(g)).steps[1]), 'passo 2');
    await g.shot('conexao tablet passos');
    await shut(g);
  });
  await g.step('uma conexão direta abriu: a permissão está lá, e ninguém fala mais dela', async () => {
    await g.js(() => V.rede.works());
    await fail(g, 'Computador Windows', { ...net, lan: 'ok' });
    ok(/não respondeu pelo Wi-Fi\. Deixe a Trilha aberta/.test((await row(g)).warn) && !/Dispositivos por perto/.test((await row(g)).warn + (await help(g)).steps.join()), (await row(g)).warn);
    await shut(g);
  });
  await g.close();
};

await Promise.all([pc(), calado(), blocked(), phone(), tablet()]);
await t.done();
