// O básico no Firefox e no WebKit (o motor do Safari): só observa erros. node tests/rev-outros.mjs firefox
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const which = process.argv[2] || 'firefox';
console.log(spawnSync('npx', ['--prefix', '/tmp/pw', 'playwright', 'install', '--with-deps', which], { encoding: 'utf8' }).status);
// Sem placa de som, o Firefox não toca nada: uma saída de mentira, do PulseAudio.
if (which !== 'webkit') { console.log(spawnSync('sudo apt-get install -y -q pulseaudio pulseaudio-utils >/dev/null 2>&1; pulseaudio --start --exit-idle-time=-1; sleep 1; pactl load-module module-null-sink sink_name=nulo; pactl set-default-sink nulo; pactl info | grep -i sink', { shell: true, encoding: 'utf8' }).stdout); }
const src = fs.readFileSync(new URL('./navegador.mjs', import.meta.url), 'utf8');
fs.writeFileSync(new URL('./rev-nav2.mjs', import.meta.url), src.replace('pw.chromium.launch({', `pw.${which}.launch({`).replace("args: ['--autoplay-policy=no-user-gesture-required', ...args]", which === 'firefox' ? "firefoxUserPrefs: { 'media.autoplay.default': 0, 'media.autoplay.blocking_policy': 0 }" : '').replace("serviceWorkers: 'block', ", ''));
const { start, PC } = await import('./rev-nav2.mjs');
const casos = fs.readFileSync(new URL('./rev-casos.mjs', import.meta.url), 'utf8');
const load = new Function('return ' + casos.slice(casos.indexOf('const load = ') + 13, casos.indexOf('const LIB = ')).trim().replace(/;$/, ''))();
const LIB = ['Zeca/Alfa (2001)/01 Um.wav', 'Zeca/Alfa (2001)/02 Dois.wav', 'Zeca/Alfa (2001)/03 Três.wav', 'Ana/Beta (1999)/01 Quatro.wav', 'Ana/Beta (1999)/02 Cinco.wav', 'Ana/Beta (1999)/03 Seis.wav'];
const t = await start({ expected: /./ });
{ // O controle: uma página em branco, sem a Trilha.
  const g = await t.open('controle', PC);
  await g.p.goto('about:blank');
  for (const web of [false, true]) console.log('controle', web ? 'com AudioContext' : 'só <audio>', await g.js(async (web) => {
    const len = 32000, d = new DataView(new ArrayBuffer(44 + len * 2)); const w = (o, s) => [...s].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); d.setUint32(4, 36 + len * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 16000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, len * 2, true);
    const a = new Audio(URL.createObjectURL(new Blob([d.buffer], { type: 'audio/wav' })));
    if (web) { const c = new AudioContext(); c.createMediaElementSource(a).connect(c.destination); c.resume(); }
    const r = await Promise.race([a.play().then(() => 'tocou', (e) => e.name + ' ' + e.message), new Promise((f) => setTimeout(f, 4000, 'play() não respondeu'))]);
    await new Promise((f) => setTimeout(f, 1200)); return r + ', em ' + a.currentTime.toFixed(2) + ' s';
  }, web).catch((e) => e.message.split('\n')[0]));
  await g.close();
}
for (const [nome, opts] of [['computador', PC], ['celular', { viewport: { width: 390, height: 844 }, hasTouch: true }]]) {
  const g = await t.open(which + ' ' + nome, opts);
  const S = async (n, fn) => g.step(n, fn);
  await S('importar', async () => { await g.js(load, LIB); const n = await g.js(() => V.lib.tracks.size); if (n !== 6) throw Error('músicas: ' + n); });
  await S('todas as telas da Clássica', async () => {
    const r = await g.js(async () => { V.fluxo.show(false, { instant: true }); const out = []; for (const v of ['inicio', 'busca', 'albuns', 'artistas', 'musicas', 'curtidas', 'playlists', 'retrospectiva', 'equalizador', 'ajustes', 'mix', 'biblioteca']) { V.ui.go(v); await V.u.sleep(200); const m = document.querySelector('#main'); const tx = document.querySelector('#view').innerText; if (/undefined|NaN|Algo deu errado/.test(tx) || m.scrollWidth > m.clientWidth + 1 || tx.length < 10) out.push([v, m.scrollWidth, m.clientWidth, tx.slice(0, 80)]); } return out; });
    if (r.length) throw Error(JSON.stringify(r));
  });
  await S('tocar, avançar, voltar, pausar', async () => {
    await g.js(async () => { const a = [...V.lib.albums.values()].find((x) => x.title === 'Alfa'); V.ui.playCtx('album:' + a.id); });
    await g.until(() => V.player.isPlaying() && V.player.time() > .3, null, 'tocar', 15000);
    await g.js(() => V.player.next()); await g.until(() => nome(V.player.current) === 'Dois' && V.player.time() > .2, null, 'a segunda', 15000);
    await g.js(() => V.player.pause()); await g.p.waitForTimeout(200);
    if (await g.js(() => V.player.isPlaying())) throw Error('não pausou');
  });
  await S('Modo CD: abrir, escolher um CD, Ouvir', async () => {
    await g.js(async () => { V.ui.settings.visual = 'encarte'; V.fluxo.show(true, { instant: true }); V.fluxo.visual('encarte'); await V.u.sleep(500); V.fluxo.encarte.pick('album:' + [...V.lib.albums.values()].find((x) => x.title === 'Beta').id, false); await V.u.sleep(700); });
    await g.p.locator('.cd-actions [data-book=load]').click();
    await g.until(() => V.player.isPlaying() && nome(V.player.current) === 'Quatro' && V.player.time() > .3 && V.fluxo.state().visual === 'tocando', null, 'tocar o CD', 20000);
    await g.js(() => V.player.next()); await g.until(() => nome(V.player.current) === 'Cinco' && document.querySelector('#fx-title').textContent.trim() === 'Cinco', null, 'a segunda do CD', 15000);
  });
  await S('equalizador: uma curva', async () => { await g.js(async () => { await V.eq.commit(V.curvas.lines('curva a = 3 3 0 0 0 0 0 0 2 2\nAna | * | a'), 'colar'); await V.u.sleep(900); }); await g.until(() => !V.player.audio.paused, null, 'seguir tocando com a curva'); });
  await S('recarregar mantém tudo', async () => {
    await g.js(async () => { V.lib.createPlaylist('P', [...V.lib.tracks.keys()].slice(0, 2)); V.lib.toggleLike([...V.lib.tracks.keys()][0]); await V.u.sleep(800); });
    await g.p.reload(); await g.p.waitForSelector('html.ready', { timeout: 20000 });
    const r = await g.js(async () => { await V.u.sleep(400); return [V.lib.tracks.size, V.lib.playlists.size, [...V.lib.tracks.values()].filter((x) => x.liked).length, V.store.persistent]; });
    if (r.join() !== '6,1,1,true') throw Error(r.join());
  });
  await g.close();
}
await t.done();
