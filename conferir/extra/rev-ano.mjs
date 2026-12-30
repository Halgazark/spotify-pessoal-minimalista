// A virada do ano: a Retrospectiva e o Início com o relógio em 31/12, 1/1, 31/1 e 1/2. Só observa.
import { start, PC, PHONE } from './navegador.mjs';
const t = await start();
for (const [quando, iso] of [['31/12/2026 23h50', '2026-12-31T23:50:00'], ['1/1/2027 0h10', '2027-01-01T00:10:00'], ['31/1/2027', '2027-01-31T12:00:00'], ['1/2/2027 sem nada ouvido no ano', '2027-02-01T12:00:00'], ['29/2/2028', '2028-02-29T12:00:00']]) {
  const g = await t.open(quando, quando.startsWith('1/1') ? PHONE : PC, async (c) => {
    await c.clock.install({ time: new Date(iso + '-03:00') });
  }).catch((e) => (console.log(quando, 'não abriu', e.message.split('\n')[0]), null));
  if (!g) continue;
  const r = await g.js(async () => {
    const L = V.lib, ids = [...L.tracks.keys()];
    const day = 864e5, now = Date.now();
    const recs = [];
    for (let i = 0; i < 90; i++) { const x = L.tracks.get(ids[(i * 7) % ids.length]); recs.push({ id: x.id, at: now - (i + 1) * 4.1 * day, s: 200, ti: x.title, ar: L.splitArtists(x), al: x.album }); }
    await V.retro.upsert(recs).catch((e) => e.message);
    const out = {};
    V.fluxo.show(false, { instant: true });
    for (const v of ['retrospectiva', 'inicio']) { V.ui.go(v); for (let i = 0; i < 30; i++) await Promise.resolve(); out[v] = document.querySelector('#view').innerText.replace(/\s+/g, ' ').slice(0, 700); }
    const log = await V.retro.load();
    out.periodo = V.retro.defaultPeriod(log); out.periodos = V.retro.periods(log);
    out.contas = V.retro.periods(log).map((p) => { const s = V.retro.summarize(log, p.id); return [p.id, s.plays, s.timeline.length, s.timeline.reduce((a, x) => a + x.plays, 0)]; });
    return out;
  }).catch((e) => e.message);
  console.log('== ' + quando + ': ' + JSON.stringify(r).slice(0, 2600));
  await g.close();
}
await t.done();
