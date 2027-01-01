// As correções da 2.8.8 na tela: um toque em Próxima anda uma música, e, quando a lista passa por cima de alguma, a tela diz
// qual e por quê; duas pastas de mesmo nome não se misturam; e mais nove erros de uma revisão da 2.8.4. O que não precisa de
// tela está em tests/library.test.mjs, sync.test.mjs e retro.test.mjs.
//
//   node tests/revisao-288.mjs              uns 3 minutos; dois aparelhos, com a conexão direta de verdade
//   node tests/revisao-288.mjs pulos|itens|dois
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { start, ok, PC, PHONE } from './navegador.mjs';
const part = process.argv[2] || '';
const t = await start({ args: ['--disable-features=WebRtcHideLocalIpsWithMdns', '--allow-loopback-in-peer-connection'], expected: /Failed to load resource|interrompid/ });

// Um WAV com etiquetas. hz muda o som; cut guarda só o começo do arquivo.
function wav(hz, secs, tags = {}, cut = 0) {
  const len = Math.round(8000 * secs);
  const parts = Object.entries(tags).map(([k, v]) => {
    const b = Buffer.from(v + '\0');
    const o = Buffer.alloc(8 + b.length + (b.length & 1));
    o.write(k, 0, 'latin1'), o.writeUInt32LE(b.length, 4), b.copy(o, 8);
    return o;
  });
  const list = Buffer.concat([Buffer.from('LIST\0\0\0\0INFO', 'latin1'), ...parts]);
  list.writeUInt32LE(list.length - 8, 4);
  const head = Buffer.alloc(36);
  head.write('RIFF', 0), head.write('WAVEfmt ', 8);
  [[16, 16], [24, 8000], [28, 16000]].forEach(([o, n]) => head.writeUInt32LE(n, o));
  [[20, 1], [22, 1], [32, 2], [34, 16]].forEach(([o, n]) => head.writeUInt16LE(n, o));
  const data = Buffer.alloc(8 + len * 2);
  data.write('data', 0), data.writeUInt32LE(len * 2, 4);
  for (let i = 0; i < len; i++) data.writeInt16LE(Math.round(Math.sin((i / 8000) * hz * 6.2832 + (i % hz) / 50) * 6000), 8 + i * 2);
  const all = Buffer.concat([head, list, data]);
  all.writeUInt32LE(all.length - 8, 4);
  return cut ? all.subarray(0, cut) : all;
}
// Uma música: caminho, título, e o que mais as etiquetas dizem.
let hz = 200;
const song = (file, title, album, track, { artist = 'Zeca', secs = 4, cut = 0 } = {}) => ({ path: file, b: wav((hz += 7), secs, { INAM: title, IART: artist, IPRD: album, ITRK: String(track) }, cut).toString('base64') });
const two = (n) => String(n).padStart(2, '0');
const ALFA = Array.from({ length: 12 }, (_, i) => song(`Zeca/Alfa/${two(i + 1)}.wav`, 'A' + (i + 1), 'Alfa', i + 1, { secs: 6 }));
const press = (g, sel) => (g.touches ? g.p.locator(sel).first().tap() : g.p.locator(sel).first().click());
const open = async (label, opts, songs, before) => {
  const g = await t.open(label, opts, before);
  g.add = (list) => g.js(async (list) => {
    window.file = (x) => new File([Uint8Array.from(atob(x.b), (c) => c.charCodeAt(0))], x.path.split('/').pop(), { type: 'audio/wav', lastModified: 1700000000000 });
    const job = await V.lib.importEntries(list.map((x) => ({ path: x.path, file: file(x) })));
    await V.lib.checkFiles();
    return job.added;
  }, list);
  // O que os testes usam na página. Chamado de novo depois de recarregar.
  g.help = () => g.js(() => {
    window.nome = (id) => V.lib.any(id)?.title;
    window.acha = (n) => [...V.lib.tracks.values(), ...V.lib.spare.values()].find((x) => x.title === n);
    window.disco = (n) => [...V.lib.albums.values()].find((a) => a.title === n).id;
    window.passou = [];
    V.on('track', (x) => x && passou.push(x.title));
    window.toca = async () => { for (let i = 0; i < 400 && !(V.player.isPlaying() && V.player.time() > 0.05); i++) await V.u.sleep(20); return nome(V.player.current); };
    window.avisos = () => [...document.querySelectorAll('#toasts .toast')].map((x) => x.textContent.replace(/\s+/g, ' ').trim());
    window.limpa = () => { passou.length = 0; document.querySelectorAll('#toasts .toast').forEach((x) => x.remove()); };
  });
  g.again = async () => {
    await g.p.reload();
    await g.p.waitForSelector('html.ready', { timeout: 20000 });
    await g.help();
  };
  if (songs) await g.add(songs);
  await g.help();
  return g;
};
// No celular, a Clássica tem a Próxima em "Tocando agora".
const nextOf = (g, mode) => (mode === 'cd' ? '#fx-next' : g.touches ? '#np [data-act="next"]' : '#b-next');
const view = (g, mode) => g.js(async ([cd, phone]) => {
  if (cd) V.ui.settings.visual = 'tocando';
  V.fluxo.show(cd, { instant: true });
  if (cd) V.fluxo.visual('tocando');
  else if (phone) V.ui.openNp();
  await V.u.sleep(500);
}, [mode === 'cd', g.touches]);
// Um toque em Próxima, e o que aconteceu: as músicas que passaram pela tela e os avisos.
const next = async (g, mode, wait = 1500) => {
  await g.js(() => limpa());
  await press(g, nextOf(g, mode));
  await g.p.waitForTimeout(wait);
  return g.js(() => ({ now: nome(V.player.current), passou: [...passou], avisos: avisos() }));
};
const play = (g, album, index = 0) => g.js(async ([a, i]) => { V.ui.playCtx('album:' + disco(a), i == null ? {} : { index: i }); return toca(); }, [album, index]);

/* ---------- um toque em Próxima anda uma música ---------- */
if (!part || part === 'pulos') for (const [label, opts] of [['computador', PC], ['celular', PHONE]]) for (const mode of ['classica', 'cd']) {
  const g = await open(`${label}, ${mode === 'cd' ? 'Modo CD' : 'Clássica'}`, opts, [
    ...ALFA,
    ...[1, 2, 3, 4, 5].map((i) => song(`Zeca/Curtas/${i}.wav`, 'C' + i, 'Curtas', i, { secs: 6, cut: i === 2 ? 400 : i === 3 ? 300 : 0 })),
  ]);
  await play(g, 'Alfa');
  await view(g, mode);

  await g.step('"Tocar tudo no aleatório" vale só para aquela lista: o CD posto depois anda na ordem', async () => {
    await g.js(async () => { V.player.setShuffle(false); V.ui.playCtx('songs', { shuffle: true }); await toca(); });
    ok(await g.js(() => V.player.shuffle), 'o aleatório devia estar ligado nessa lista');
    await next(g, mode, 700);
    await g.js(async () => { V.ui.playCtx('album:' + disco('Alfa')); await toca(); });
    const seen = [await g.js(() => nome(V.player.current))];
    for (let i = 0; i < 4; i++) seen.push((await next(g, mode, 700)).now);
    ok(seen.join(' ') === 'A1 A2 A3 A4 A5', 'andou: ' + seen.join(' '));
    ok(!(await g.js(() => V.player.shuffle)), 'o aleatório continuou ligado');
  });
  await g.step('o botão do aleatório continua valendo para tudo, até a pessoa desligar', async () => {
    await g.js(async () => { V.player.setShuffle(false); V.ui.playCtx('album:' + disco('Curtas')); await toca(); });
    await press(g, mode === 'cd' ? '#fx-shuffle' : g.touches ? '#np-shuffle' : '#b-shuffle');
    ok(await g.js(() => V.player.shuffle), 'o botão devia ter ligado');
    await g.js(async () => { V.ui.playCtx('album:' + disco('Alfa')); await toca(); });
    ok(await g.js(() => V.player.shuffle), 'o CD seguinte desligou o aleatório que a pessoa ligou');
    await g.js(() => V.player.setShuffle(false));
  });
  await g.step('dois arquivos cortados logo no começo: a lista passa por eles, e a tela diz quais', async () => {
    await play(g, 'Curtas');
    const r = await next(g, mode, 3000);
    ok(r.now === 'C4', 'devia parar na C4: ' + JSON.stringify(r));
    ok(r.avisos.some((x) => /2 músicas foram puladas/.test(x) && /cortad/.test(x)), 'sem aviso: ' + JSON.stringify(r));
  });
  await g.step('a leitura do arquivo falha uma vez: tenta de novo, e não pula', async () => {
    await play(g, 'Alfa');
    await g.js(() => { const real = V.lib.getFile; let n = 0; V.lib.getFile = async (...x) => { if (!n++) throw Object.assign(new Error('interrompida'), { code: 'read' }); return real(...x); }; window.volta = () => (V.lib.getFile = real); });
    const r = await next(g, mode, 2500);
    await g.js(() => volta());
    ok(r.now === 'A2', 'devia ser a A2: ' + JSON.stringify(r));
  });
  await g.step('três que este navegador não toca: o aviso vem em todos os toques, e não só no primeiro', async () => {
    await g.js(() => { const real = V.lib.playable; for (const n of ['A2', 'A3', 'A4']) acha(n).codec = 'XYZ'; V.lib.playable = (x) => x.codec !== 'XYZ' && real(x); window.volta = () => { V.lib.playable = real; for (const n of ['A2', 'A3', 'A4']) acha(n).codec = 'WAV'; }; });
    for (const vez of ['primeira', 'segunda']) {
      await play(g, 'Alfa');
      const r = await next(g, mode);
      ok(r.now === 'A5' && r.avisos.some((x) => /3 músicas foram puladas/.test(x)), `${vez} vez: ${JSON.stringify(r)}`);
    }
    await g.js(() => volta());
  });
  await g.step('com a tela travada, o segundo toque de quem não viu o primeiro valer não anda outra', async () => {
    const taps = (busy) => g.js(async ([sel, busy]) => {
      const b = [...document.querySelectorAll(sel)].find((x) => x.offsetParent);
      const click = () => new MouseEvent('click', { bubbles: true, cancelable: true });
      const one = click();
      for (const end = performance.now() + 200; performance.now() < end; );
      const other = click();
      for (const end = performance.now() + busy; performance.now() < end; );
      b.dispatchEvent(one);
      b.dispatchEvent(other);
      await V.u.sleep(900);
      return nome(V.player.current);
    }, [nextOf(g, mode), busy]);
    await play(g, 'Alfa');
    const a = await taps(900);
    await play(g, 'Alfa');
    const b = await taps(0);
    ok(a === 'A2', 'travada, parou na ' + a);
    ok(b === 'A3', 'com a tela respondendo, dois toques são duas: ' + b);
  });
  await g.step('o aleatório que ficou ligado de uma versão anterior sai na primeira lista nova, com aviso, e dá para ligar de novo', async () => {
    await g.js(async () => {
      V.player.setShuffle(true);
      V.ui.playCtx('songs');
      await toca();
      V.player.pause();
      await V.u.sleep(700);
    });
    // Como a 2.8.7 guardava, sem dizer de onde veio: mudado com a Trilha fechada.
    await g.p.goto(`http://127.0.0.1:${t.port}/manifest.json`);
    await g.js(async () => {
      const m = JSON.parse(localStorage.getItem('vitrola:player'));
      delete m.lent;
      localStorage.setItem('vitrola:player', JSON.stringify(m));
      const db = await new Promise((k) => { const q = indexedDB.open('vitrola'); q.onsuccess = () => k(q.result); });
      await new Promise((k) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put({ k: 'player', v: m }); tx.oncomplete = k; });
      db.close();
    });
    await g.p.goBack();
    await g.p.waitForSelector('html.ready', { timeout: 20000 });
    await g.help();
    await view(g, mode);
    ok(await g.js(() => V.player.shuffle), 'o aleatório devia ter voltado ligado');
    await g.js(async () => { limpa(); V.ui.playCtx('album:' + disco('Alfa')); await toca(); });
    const r = await g.js(() => [V.player.shuffle, avisos()]);
    ok(r[0] === false && r[1].some((x) => /aleatório valia só/.test(x)), JSON.stringify(r));
    await press(g, '#toasts .toast button');
    ok(await g.js(() => V.player.shuffle), '“Ligar” devia ligar de novo');
    await g.js(async () => { V.ui.playCtx('album:' + disco('Curtas')); await toca(); });
    ok(await g.js(() => V.player.shuffle), 'e agora ele fica, até desligar');
    await g.js(() => (V.player.setShuffle(false), V.player.pause()));
  });
  await g.close();
}

/* ---------- a revisão da 2.8.4 ---------- */
if (!part || part === 'itens') for (const [label, opts] of [['computador', { ...PC, acceptDownloads: false }], ['celular', { ...t.devices[PHONE], acceptDownloads: false }]]) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trilha-288-'));
  const pasta = (de, x) => { const p = path.join(dir, de, 'CD1'); fs.mkdirSync(p, { recursive: true }); fs.writeFileSync(path.join(p, '01.wav'), Buffer.from(x.b, 'base64')); return p; };
  const g = await open(label, opts, null);
  const { js, step, until, p } = g;
  // A pasta escolhida pelo campo de verdade: o navegador só conta à página "CD1/01.wav".
  const escolhe = (pasta) => p.setInputFiles('#in-folder', pasta);
  await step('01: duas pastas CD1 com músicas diferentes ficam as duas, cada uma com o que é dela', async () => {
    await js(() => V.lib.removeDemo?.());
    await escolhe(pasta('A', song('01.wav', 'Sol', 'Dia', 1, { artist: 'Ana', secs: 4 })));
    await until(() => acha('Sol'), null, 'a Sol entrar');
    await js(async () => { await V.lib.checkFiles(); const id = acha('Sol').id; V.lib.toggleLike(id); V.lib.countPlay(id, null); window.lista = V.lib.createPlaylist('Minha', [id]).id; limpa(); });
    await escolhe(pasta('B', song('01.wav', 'Lua', 'Noite', 1, { artist: 'Beto', secs: 7 })));
    await until(() => acha('Lua'), null, 'a Lua entrar');
    await g.toast('1 música adicionada');
    const see = (lista) => js(async (lista) => {
      const um = async (n) => { const x = acha(n); return x ? [n, x.liked > 0, x.plays, Math.round((await V.lib.getFile(x)).size / 16000)].join() : n + ' sumiu'; };
      return [await um('Sol'), await um('Lua'), V.lib.playlists.get(lista).ids.map(nome).join()].join(' | ');
    }, lista);
    const lista = await js(() => window.lista);
    const want = 'Sol,true,1,4 | Lua,false,0,7 | Sol';
    ok((await see(lista)) === want, 'ficou: ' + (await see(lista)));
    await js(() => V.lib.checkFiles());
    await p.waitForTimeout(500);
    await g.again();
    ok((await see(lista)) === want, 'depois de reabrir: ' + (await see(lista)));
    // A primeira pasta de novo: é a Sol, e continua sendo.
    await js(() => limpa());
    await escolhe(path.join(dir, 'A', 'CD1'));
    await g.toast('1 já estava na biblioteca');
    ok((await see(lista)) === want && (await js(() => V.lib.tracks.size)) === 2, 'adicionando a primeira de novo: ' + (await see(lista)));
  });
  await step('02: o navegador recusa o download do backup, e a Trilha não diz que salvou', async () => {
    await js(() => { V.ui.go({ v: 'ajustes', id: 'backup' }); limpa(); });
    await p.waitForSelector('#export-btn');
    const got = p.waitForEvent('download', { timeout: 8000 }).then((d) => d.failure(), () => 'nenhum');
    await press(g, '#export-btn');
    await until(() => avisos().some((x) => /[Bb]ackup/.test(x)), null, 'o aviso do backup');
    const says = await js(() => avisos());
    ok(!says.some((x) => /salvo/.test(x)) && says.some((x) => /pedido ao navegador/.test(x)), JSON.stringify([await got, says]));
    await p.waitForTimeout(300);
    await g.again();
    await js(() => V.ui.go({ v: 'ajustes' }));
    await until(() => /Último backup/.test(document.querySelector('#view').textContent), null, 'a data em Ajustes');
    const text = await js(() => document.querySelector('#view').textContent.match(/Último backup[^.]*?\d{4}/)?.[0]);
    ok(/^Último backup pedido em /.test(text), 'em Ajustes: ' + text);
  });
  const novas = (n) => Array.from({ length: n }, (_, i) => song(`Lia/Rio/${two(i + 1)}.wav`, 'R' + (i + 1), 'Rio', i + 1, { artist: 'Lia', secs: 3 }));
  await step('05: a música tirada da playlist enquanto toca não volta com "Repetir tudo"', async () => {
    await g.add(novas(3));
    await js(async () => {
      V.player.setShuffle(false);
      const pl = V.lib.createPlaylist('Três', ['R1', 'R2', 'R3'].map((n) => acha(n).id));
      V.ui.playCtx('playlist:' + pl.id);
      await toca();
      while (V.player.repeat !== 'all') V.player.cycleRepeat();
      V.lib.removeFromPlaylist(pl.id, 0);
      limpa();
    });
    await until(() => passou.length >= 4, null, 'duas voltas', 30000);
    const r = await js(() => { V.player.pause(); while (V.player.repeat !== 'off') V.player.cycleRepeat(); return passou.slice(0, 4).join(); });
    ok(r === 'R2,R3,R2,R3', 'tocou: ' + r);
  });
  await step('06: as músicas marcadas uma a uma guardam a ordem ao desligar o aleatório no Modo CD', async () => {
    await g.add([song('U/Um/1.wav', 'Cacto', 'Um', 1), song('U/Um/2.wav', 'Abril', 'Um', 2), song('U/Dois/1.wav', 'Barco', 'Dois', 1), song('U/Dois/2.wav', 'Dedo', 'Dois', 2)]);
    await js(() => { V.ui.settings.sorts.musicas = 'title'; V.ui.go({ v: 'musicas' }); });
    await p.waitForSelector('.tl .tr');
    const row = (n) => p.locator('.tl .tr', { hasText: n }).first();
    const tap = (l) => (g.touches ? l.tap() : l.click());
    await tap(row('Abril').locator('.mo'));
    await g.menu('Selecionar');
    for (const n of ['Barco', 'Cacto']) await (g.touches ? row(n).tap() : row(n).click({ position: { x: 200, y: 12 }, modifiers: ['Control'] }));
    ok((await js(() => V.ui.selIds().map(nome).join())) === 'Abril,Barco,Cacto', 'marcadas: ' + (await js(() => V.ui.selIds().map(nome).join())));
    await press(g, '[data-act="sel-menu"]');
    await g.menu('Tocar');
    await until(() => V.player.current && nome(V.player.current) === 'Abril', null, 'a Abril tocar');
    for (const cd of [true, false]) {
      const r = await js(async (cd) => {
        V.fluxo.show(cd, { instant: true });
        await V.u.sleep(200);
        V.player.setShuffle(true), V.player.setShuffle(false);
        return [V.player.current, ...V.player.upcoming(Infinity).next].map(nome).join();
      }, cd);
      ok(r === 'Abril,Barco,Cacto', (cd ? 'no Modo CD: ' : 'na Clássica: ') + r);
    }
    await js(() => V.player.pause());
  });
  for (const loja of ['tracks', 'media']) await step(`07: o banco falha ao apagar ${loja === 'tracks' ? 'a ficha' : 'o áudio'} de uma música: nada volta pela metade`, async () => {
    const n = loja === 'tracks' ? 'R1' : 'R2';
    await js((n) => { window.alvo = acha(n).id; sessionStorage.setItem('alvo', window.alvo); }, n);
    await js((loja) => {
      const real = IDBObjectStore.prototype.delete;
      IDBObjectStore.prototype.delete = function (k) {
        if (this.name === loja) { const tx = this.transaction; const r = real.call(this, k); tx.abort(); return r; }
        return real.call(this, k);
      };
      limpa();
      void V.ui.removeTracksAsk([window.alvo]);
    }, loja);
    await p.waitForSelector('.dlg');
    await press(g, '.dlg .btn.danger, .dlg button:has-text("Remover")');
    await until(() => avisos().some((x) => /removida|Não consegui/.test(x)), null, 'o aviso');
    const says = await js(() => avisos().join());
    await p.waitForTimeout(600);
    await g.again();
    const r = await js(async () => {
      const id = sessionStorage.getItem('alvo');
      await V.u.sleep(400);
      return [!!V.lib.any(id), !!(await V.store.get('tracks', id)), !!(await V.store.get('media', id))].join();
    });
    ok(r === 'false,false,false', `a tela disse “${says}”; na biblioteca, ficha, áudio: ${r}`);
  });
  await step('08: o banco falha na limpeza do histórico que veio do outro aparelho: a escuta não volta', async () => {
    await js(async () => {
      const x = acha('R3');
      V.retro.start(x.id, 3, Date.now() - 5000);
      V.retro.flush?.();
      await V.retro.load();
      await V.u.sleep(200);
      const real = IDBObjectStore.prototype.delete;
      IDBObjectStore.prototype.delete = function (k) {
        if (this.name === 'kv' && k instanceof IDBKeyRange) { const r = real.call(this, k); this.transaction.abort(); return r; }
        return real.call(this, k);
      };
      window.antes = V.retro.log.length;
      await V.retro.dropUpTo(Date.now());
      await V.u.sleep(300);
    });
    ok((await js(() => window.antes)) > 0, 'devia haver uma escuta');
    await g.again();
    const r = await js(async () => (await V.retro.load()).length);
    ok(r === 0, 'voltaram ao diário: ' + r);
  });
  await step('11: o texto da Retrospectiva diz também o mínimo de 5 segundos', async () => {
    await js(async () => { V.retro.start(acha('R3').id, 3, Date.now()); await V.u.sleep(100); V.ui.go({ v: 'retrospectiva' }); });
    await until(() => /conta como ouvida/.test(document.querySelector('#view').textContent), null, 'o texto');
    const s = await js(() => document.querySelector('#view .r-foot').textContent);
    ok(/menos de 5 segundos/.test(s), s);
  });
  await g.close();

  const nova = await open(label + ', perfil novo', opts, null);
  await nova.step('10: com a fila cheia e nada tocando ainda, dá para salvar como playlist', async () => {
    await nova.js(() => { V.ui.queueMany([...V.lib.tracks.keys()].slice(0, 3)); V.ui.toggleQueue(true); });
    await nova.until(() => V.player.queue.length === 3, null, 'as três na fila');
    ok(await nova.js(() => !V.player.current), 'nada devia estar tocando');
    await press(nova, '#queue [data-act="q-save"]');
    await nova.p.waitForSelector('.dlg input');
    await nova.p.fill('.dlg input', 'Da fila');
    await nova.p.keyboard.press('Enter');
    await nova.until(() => [...V.lib.playlists.values()].some((x) => x.name === 'Da fila' && x.ids.length === 3), null, 'a playlist com as três');
  });
  await nova.close();
  fs.rmSync(dir, { recursive: true, force: true });
}

/* ---------- dois aparelhos ---------- */
if (!part || part === 'dois') {
  const LISTA = [song('Lia/Mar/01.wav', 'Onda', 'Mar', 1, { secs: 14 }), song('Lia/Mar/02.wav', 'Brisa', 'Mar', 2), song('Lia/Mar/03.wav', 'Concha', 'Mar', 3)];
  const pc = await open('computador', PC, LISTA);
  const cel = await open('celular', PHONE, LISTA.slice(0, 1));
  const quieto = (g) => g.until(() => V.sync.list()[0]?.synced > 0 && !V.sync.list()[0].session, null, 'a sincronização terminar', 60000);
  await cel.step('03: uma playlist feita no computador chega ao celular com a música, na regra "curtidas e playlists"', async () => {
    await cel.js(() => { V.lib.toggleLike(acha('Onda').id); V.sync.ui.ask = async () => 'curtidas'; });
    await pc.js(async () => { V.sync.ui.ask = async () => 'tudo'; window.convite = await V.sync.invite(); });
    await cel.js((q) => V.sync.join(q), await pc.js(() => convite.url.split('#parear=')[1]));
    await quieto(pc);
    await quieto(cel);
    await cel.p.waitForTimeout(3000);
    const antes = await cel.js(() => [V.sync.pairs[0].rule, V.lib.tracks.size].join());
    ok(antes === 'curtidas,1', 'antes: ' + antes);
    const id = await pc.js(() => V.lib.createPlaylist('Nova', [acha('Brisa').id]).id);
    await cel.until((id) => V.lib.playlists.has(id), id, 'a playlist chegar', 20000);
    await cel.until((id) => V.lib.playlists.get(id).ids.every((x) => V.lib.tracks.get(x)?.src === 'blob'), id, 'a música dela chegar em 35 segundos', 35000);
    ok((await cel.js(() => [!!acha('Brisa'), !!acha('Concha')].join())) === 'true,false', 'só ela devia ter vindo');
  });
  await cel.step('04: o histórico apagado no computador não volta ao retomar a música no celular', async () => {
    await cel.js(async () => { V.player.setShuffle(false); V.player.playContext([acha('Onda').id], 0, null); await toca(); });
    await cel.until(() => V.retro.log?.length === 1 || V.lib.history.length === 1, null, 'a escuta contar', 20000);
    await cel.p.waitForTimeout(600);
    await cel.js(() => V.player.pause());
    await cel.p.waitForTimeout(1000);
    await cel.again();
    await cel.js(() => V.retro.load());
    ok((await cel.js(() => V.retro.log.length)) === 1, 'devia haver uma escuta no celular');
    await pc.until(async () => (await V.retro.load()).length === 1, null, 'ela chegar ao computador', 40000);
    await pc.js(() => V.lib.clearListening());
    await cel.until(() => V.retro.log.length === 0, null, 'o celular ficar sem ela', 40000);
    await cel.p.waitForTimeout(1000);
    await cel.again();
    await cel.js(() => V.player.play());
    await cel.until(() => V.player.isPlaying(), null, 'a música continuar');
    await cel.p.waitForTimeout(2500);
    const r = await cel.js(async () => { V.player.pause(); await V.u.sleep(300); return (await V.retro.load()).map((e) => e.s); });
    ok(r.length === 0, 'a escuta apagada voltou, com ' + r + ' segundos');
  });
  await pc.close();
  await cel.close();
}
await t.done();
