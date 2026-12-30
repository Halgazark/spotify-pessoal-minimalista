// Modo CD, num celular lento: o que cada gesto anda. Só conta; não diz certo nem errado.
import fs from 'node:fs';
import { start, PHONE } from './navegador.mjs';
const src = fs.readFileSync(new URL('./avancar.mjs', import.meta.url), 'utf8');
const songs = src.slice(src.indexOf('const songs = async'), src.indexOf('async function group'));
const mod = await import('data:text/javascript,' + encodeURIComponent(songs.replace(/^const (songs|media)/gm, 'export const $1')));
const t = await start({ args: ['--autoplay-policy=document-user-activation-required'] });
const g = await t.open('cel', PHONE, (c) => c.addInitScript(mod.media));
const { js, p } = g; const wait = (ms) => p.waitForTimeout(ms);
await js(mod.songs);
await js(async () => { for (const [n, a] of [['A', 0], ['B', 3], ['C', 6], ['D', 9]]) await V.lib.createPlaylist('Disco ' + n, ids.slice(a, a + 3)); V.ui.settings.visual = 'tocando'; V.fluxo.show(true, { instant: true }); V.fluxo.visual('tocando'); });
await p.tap('#fx-next').catch(() => {}); await wait(500);
const cdp = await p.context().newCDPSession(p);
const box = await p.locator('#fx-deck').boundingBox(); const [L, R, Y] = [box.x + 30, box.x + box.width - 30, box.y + box.height * .4];
const got = () => js(() => JSON.stringify({ passou: moves, agora: at(), toca: V.player.isOn(), aviso: [...document.querySelectorAll('.toast')].map((x) => x.textContent).join(' / ') }));
const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 1]) => ({ x, y, id })) });
const zero = (n, o) => js(([n, o]) => zero(n, o), [n, o]);
const flick = (o) => g.swipe(R, Y, R - box.width * .6, Y, { steps: 4, ...o });
const S = {
  'três toques em Próxima': async () => { for (let i = 0; i < 3; i++) await p.tap('#fx-next'); },
  'um toque': () => p.tap('#fx-next'),
  'um arrasto': () => flick({ steps: 10 }), 'um peteleco': () => flick({}),
  'peteleco de 26 px': () => g.swipe(R, Y, R - 26, Y, { steps: 2 }),
  'vai e volta sem soltar': async () => { await T('touchStart', [[R, Y]]); for (const x of [R - 60, R - 140, R - 60, R + 5]) (await T('touchMove', [[x, Y]]), await wait(16)); await T('touchEnd', []); },
  'segundo dedo durante o arrasto': async () => { await T('touchStart', [[R, Y]]); for (const x of [R - 40, R - 100]) (await T('touchMove', [[x, Y]]), await wait(16)); await T('touchStart', [[R - 100, Y], [L, Y + 60, 2]]); await T('touchMove', [[R - 180, Y], [L - 5, Y + 60, 2]]); await T('touchEnd', [[L - 5, Y + 60, 2]]); await wait(30); await T('touchEnd', []); },
  'dois petelecos seguidos': async () => { await flick({}); await flick({}); },
  'toque durante a troca do disco': async () => { await flick({}); await wait(150); await p.tap('#fx-next'); },
  'a música acaba com o dedo no disco': async () => { await js(() => { const P = V.player; P.seek(P.duration() - .5); }); await T('touchStart', [[R, Y]]); for (let i = 1; i <= 12; i++) (await T('touchMove', [[R - i * 15, Y]]), await wait(80)); await T('touchEnd', []); },
  'toque em Próxima no fim da música': async () => { await js(async () => { const P = V.player; P.seek(P.duration() - .4); await new Promise((ok) => P.audio.addEventListener('ended', ok, { once: true })); }); await p.tap('#fx-next'); },
  'arrasto na barra até o fim': async () => { const b = await p.locator('#fx-seek').boundingBox(); await g.swipe(b.x + 80, b.y + b.height / 2, b.x + b.width - 2, b.y + b.height / 2, { steps: 8, hold: 1500 }); },
  'segurar Próxima': async () => { const b = await p.locator('#fx-next').boundingBox(); await T('touchStart', [[b.x + 20, b.y + 20]]); await wait(1200); await T('touchEnd', []); },
};
const report = async (k, n = 2, o) => { await zero(n, o); await S[k](); await wait(1100); console.log('  ' + k + ' ← ' + n + ': ' + await got()); };
for (const [title, rate, setup] of [['celular normal', 1, () => 0], ['celular 6× mais lento', 6, () => 0], ['com os sons do aparelho', 1, () => V.ruidos.setOn(true)]]) {
  await cdp.send('Emulation.setCPUThrottlingRate', { rate }); await js(setup); console.log('— ' + title);
  for (const k of Object.keys(S)) await report(k).catch((e) => console.log('  ' + k + ': FALHA ' + e.message.split('\n')[0]));
}
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
// Um CD de três faixas (como a pessoa põe um): tocar pela Coleção, avançar durante a leitura, e no fim dele.
for (const [name, act] of [['Próxima durante a leitura', async () => { await wait(1500); await p.tap('#fx-next'); }], ['três vezes durante a leitura', async () => { await wait(1500); for (let i = 0; i < 3; i++) await p.tap('#fx-next'); }], ['peteleco durante a leitura', async () => { await wait(1500); await flick({}); }], ['pausado, com sons: três toques', async () => { await wait(3500); await p.tap('#fx-play'); await wait(300); for (let i = 0; i < 3; i++) await p.tap('#fx-next'); }]]) {
  await js(() => { V.player.pause(); V.fluxo.visual('encarte'); V.fluxo.encarte.reveal?.([...V.lib.playlists.values()].find((x) => x.name === 'Disco B')); }); await wait(500);
  await js(() => { moves.length = 0; const pl = [...V.lib.playlists.values()].find((x) => x.name === 'Disco B'); V.fluxo.visual('tocando'); V.ui.playCtx('playlist:' + pl.id, { wait: 2600 }); });
  await act(); await wait(1500); console.log('  CD B, ' + name + ': ' + await got());
}
await t.done();
