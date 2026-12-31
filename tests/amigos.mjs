// Teste do site dos amigos, montado por tools/empacotar.py --site: a página de entrada na raiz e o app em app/.
//
//   node tests/amigos.mjs [pacote] [pagina] [app]
//
//   - pacote  o app vai igual ao do projeto, byte por byte, e só o index.html muda (endereço, edição e cartão do link);
//             tudo o que a página pede existe, e nada aponta para o site do dono;
//   - pagina  de 320 a 1920 px, no claro e no escuro, sem rolagem para o lado; os passos do aparelho que abriu e a troca
//             entre eles; o aviso no navegador de dentro de outro app; nada pedido fora do site;
//   - app     abrir pela página; o endereço certo nos textos e no convite; o aviso de não misturar bibliotecas; as imagens do
//             Deezer (de mentira) mostradas sem cópia no aparelho; instalar e abrir sem internet; e a edição do dono como era.
// Precisa do Python 3, que monta o site em dist/site.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { start, ok, PC, PHONE } from './navegador.mjs';
import { startServer } from './servidor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = path.join(ROOT, 'dist', 'site');
const ADDRESS = 'https://ouvir-trilha.github.io/';
const OWNER = 'https://halgazark.github.io/spotify-pessoal-minimalista/';
const only = process.argv.slice(2);
const wants = (name) => !only.length || only.includes(name);

const python = (...args) => {
  const r = spawnSync('python3', args, { encoding: 'utf8' });
  return r.error ? spawnSync('python', args, { encoding: 'utf8' }) : r;
};
const build = python(path.join(ROOT, 'tools', 'empacotar.py'), '--site', '--teste');
if (build.error) {
  console.error('Precisa do Python 3 para montar o site.');
  process.exit(2);
}
if (build.status !== 0) {
  console.error('O site não foi montado:\n' + build.stdout + build.stderr);
  process.exit(1);
}

const t = await start({ root: SITE, home: '/app/' });
const HOST = `http://127.0.0.1:${t.port}`;
const files = (dir, base = '') => fs.readdirSync(path.join(dir, base), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(dir, base + f.name + '/') : [base + f.name]));
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const canonical = (html) => [...html.matchAll(/<link rel="canonical" href="([^"]+)">/g)].map((m) => m[1]).join(' ');

async function pacote() {
  const g = await t.open('pacote', PC);
  const page = read(SITE, 'index.html');
  await g.step('o app vai igual, byte por byte, e só o index.html muda', async () => {
    const app = files(SITE, 'app/').map((f) => f.slice(4));
    const other = app.filter((f) => !fs.readFileSync(path.join(SITE, 'app', f)).equals(fs.readFileSync(path.join(ROOT, f))));
    ok(other.join() === 'index.html', 'diferentes: ' + other.join(', '));
    const shell = [...read(ROOT, 'sw.js').match(/const SHELL = \[([^\]]+)\]/)[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    ok(shell.every((f) => app.includes(f)), 'faltam arquivos do app: ' + shell.filter((f) => !app.includes(f)).join(', '));
    const [mine, theirs] = [read(ROOT, 'index.html'), read(SITE, 'app/index.html')].map((s) => s.split('\n'));
    const added = theirs.filter((l) => !mine.includes(l));
    ok(mine.filter((l) => !theirs.includes(l)).length === 1, 'só o endereço sai do index.html');
    ok(added.every((l) => /^<(link rel="canonical"|meta (name="(edicao|description|twitter:card)"|property="og:))/.test(l)), 'linha estranha: ' + added.join('\n'));
  });
  await g.step('o .zip de teste, que também vai para amigos, leva a mesma edição', async () => {
    const version = read(ROOT, 'index.html').match(/<meta name="versao" content="([^"]+)">/)[1];
    const zip = python('-c', 'import sys, zipfile\nz = zipfile.ZipFile(sys.argv[1])\nsys.stdout.buffer.write(z.read("Trilha/index.html") + z.read("Trilha/LEIA-ME.txt"))', path.join(ROOT, 'dist', `trilha-${version}-teste.zip`));
    ok(zip.stdout === read(SITE, 'app/index.html') + read(ROOT, 'docs/TESTE.txt'), zip.stderr || 'o index.html ou o guia dele é outro');
  });
  await g.step('cada página diz o próprio endereço, e nada aponta para o site do dono', async () => {
    ok(canonical(page) === ADDRESS && canonical(read(SITE, 'app/index.html')) === ADDRESS + 'app/', canonical(page) + ' | ' + canonical(read(SITE, 'app/index.html')));
    ok(canonical(read(ROOT, 'index.html')) === OWNER, 'o endereço do dono mudou: ' + canonical(read(ROOT, 'index.html')));
    const bad = files(SITE).filter((f) => /\.(html|js|css|json|md|svg|txt)$/.test(f) && /halgazark|spotify-pessoal/i.test(read(SITE, f)));
    ok(!bad.length, 'citam o site do dono: ' + bad.join(', '));
  });
  await g.step('o que a página pede existe, e o cartão do link está no lugar', async () => {
    const refs = [...page.matchAll(/(?:href|src|srcset)="([^"]+)"|url\(([^)"]+)\)/g)].map((m) => m[1] || m[2]).filter((r) => !r.startsWith('#'));
    const local = refs.filter((r) => !/^https?:/.test(r));
    const missing = local.filter((r) => !fs.existsSync(path.join(SITE, r.endsWith('/') ? r + 'index.html' : r)));
    ok(local.length > 15 && !missing.length, 'não existem: ' + missing.join(', '));
    ok(refs.filter((r) => /^https?:/.test(r)).every((r) => r === ADDRESS), 'endereço de fora: ' + refs.filter((r) => /^https?:/.test(r)).join(', '));
    const card = page.match(/og:image" content="([^"]+)"/)[1];
    const size = fs.statSync(path.join(SITE, card.replace(ADDRESS, ''))).size;
    ok(card.startsWith(ADDRESS) && size < 600 * 1024, `cartão: ${card}, ${size} bytes`); // o limite do WhatsApp
    for (const f of ['index.html', 'app/index.html']) {
      const html = read(SITE, f);
      const miss = ['title', 'description', 'url', 'image'].filter((k) => !new RegExp(`<meta property="og:${k}" content="[^"]+">`).test(html));
      ok(!miss.length && html.includes(`<meta property="og:url" content="${canonical(html)}">`), `${f}: falta no cartão: ${miss.join(', ') || 'o endereço certo'}`);
    }
    ok(fs.existsSync(path.join(SITE, '.nojekyll')) && fs.existsSync(path.join(SITE, 'app/fonts/OFL.txt')), 'faltam o .nojekyll ou a licença da fonte');
  });
  await g.step('sem script, os passos dos três aparelhos ficam à vista', async () => {
    const tags = [...page.matchAll(/<div data-passos="(\w+)"([^>]*)>/g)];
    ok(tags.map((m) => m[1]).join() === 'iphone,android,computador' && tags.every((m) => !m[2]), 'passos: ' + tags.map((m) => m[0]).join(' '));
    ok(/id="seg"[^>]* hidden>/.test(page) && /id="aviso" hidden>/.test(page), 'os botões e o aviso só aparecem com script');
  });
  await g.close();
}

/* ---------- a página de entrada ---------- */
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15';
const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const state = (g) =>
  g.js(() => ({
    steps: [...document.querySelectorAll('[data-passos]')].filter((x) => x.offsetHeight).map((x) => x.dataset.passos).join(),
    on: [...document.querySelectorAll('#seg [aria-pressed="true"]')].map((x) => x.dataset.de).join(),
    note: document.getElementById('aviso').offsetHeight ? document.getElementById('aviso').textContent : '',
  }));
// Abre a página como outro navegador se apresentaria.
async function as(g, userAgent, { platform = '', touches = 0, more = null } = {}) {
  const cdp = await g.p.context().newCDPSession(g.p);
  await cdp.send('Emulation.setUserAgentOverride', { userAgent, platform });
  if (touches) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: touches });
  if (more) await g.p.addInitScript(more);
  await g.p.goto(HOST + '/');
  const s = await state(g);
  await cdp.detach();
  return s;
}

async function pagina(label, opts) {
  const g = await t.open(label, opts);
  const out = [];
  g.p.on('request', (r) => !r.url().startsWith(HOST) && !/^(data|blob):/.test(r.url()) && out.push(r.url()));
  await g.p.goto(HOST + '/');
  await g.step('de 320 a 1920 px, nada passa da largura, e as imagens abrem', async () => {
    for (const width of [320, 360, 390, 599, 600, 759, 760, 959, 960, 1280, 1920]) {
      await g.p.setViewportSize({ width, height: 800 });
      const r = await g.js(async () => {
        for (const i of document.images) i.loading = 'eager';
        const seen = [...document.images].filter((i) => i.offsetWidth);
        const broken = [];
        // Mudar a largura troca o arquivo de uma imagem, e o decode() do anterior é recusado: vale a segunda tentativa, já carregada.
        const loaded = async (i) => { for (let k = 0; k < 60 && !(i.complete && i.currentSrc); k++) await new Promise((r) => setTimeout(r, 50)); return i.decode(); };
        for (const i of seen) await i.decode().catch(() => loaded(i)).catch(() => broken.push(i.currentSrc || i.outerHTML.slice(0, 80)));
        const wide = document.documentElement.scrollWidth - innerWidth;
        // O texto e os botões inteiros na tela: a tela do computador, no alto, passa da borda de propósito.
        const cut = [...document.querySelectorAll('h1, h2, h3, p, b, a, button, figcaption')].filter((x) => x.offsetWidth && !x.closest('.escolha .como h3') && (x.getBoundingClientRect().right > innerWidth + 0.5 || x.getBoundingClientRect().left < -0.5)).map((x) => x.textContent.slice(0, 30));
        const small = [...document.querySelectorAll('a, button')].filter((x) => x.offsetWidth && x.offsetHeight < 44).map((x) => x.textContent);
        return { broken, wide, cut, small, seen: seen.length };
      });
      ok(r.wide <= 0 && !r.cut.length, `${width} px: passa ${r.wide} px; cortados: ${r.cut.join(' | ')}`);
      ok(!r.broken.length && r.seen >= 4, `${width} px: imagens: ${r.seen}, com defeito: ${r.broken.join(', ')}`);
      ok(!r.small.length, `${width} px: baixo demais para o dedo: ${r.small.join(' | ')}`);
      await g.shot(`${label} ${width}`);
    }
  });
  await g.step('nenhum pedido sai do site', async () => ok(!out.length, out.join(' ')));
  return g;
}

async function aparelhos() {
  const phone = await pagina('celular', PHONE);
  await phone.step('abre nos passos do aparelho, e os outros ficam a um toque', async () => {
    let s = await as(phone, ANDROID);
    ok(s.steps === 'android' && s.on === 'android' && !s.note, JSON.stringify(s));
    await phone.p.tap('#seg [data-de="iphone"]');
    s = await state(phone);
    ok(s.steps === 'iphone' && s.on === 'iphone', 'depois do toque: ' + JSON.stringify(s));
    s = await as(phone, IPHONE, { platform: 'iPhone' });
    ok(s.steps === 'iphone' && !s.note, 'Safari do iPhone: ' + JSON.stringify(s));
    s = await as(phone, LINUX, { platform: 'Linux x86_64' }); // um tablet Android no modo computador
    ok(s.steps === 'android' && !s.note, 'tablet Android: ' + JSON.stringify(s));
  });
  await phone.step('no navegador de dentro de outro app, diz onde abrir', async () => {
    for (const [ua, where] of [
      [IPHONE.replace('Version/18.5 ', '').replace(' Safari/604.1', '') + ' Instagram 400.0.0.0.0 (iPhone16,1; iOS 18_5; pt_BR)', 'Safari'],
      [IPHONE.replace('Version/18.5 ', '').replace(' Safari/604.1', ''), 'Safari'], // um app qualquer com o WebKit dele
      [ANDROID.replace('Pixel 9)', 'Pixel 9; wv)'), 'Chrome'],
      [ANDROID + ' [FBAN/EMA;FBLC/pt_BR;FBAV/400.0]', 'Chrome'],
    ]) {
      const s = await as(phone, ua);
      ok(s.note.includes(`abra ouvir-trilha.github.io no ${where}`), `${ua}\n      ${JSON.stringify(s)}`);
    }
    const s = await as(phone, IPHONE.replace('Version/18.5 ', '').replace(' Safari/604.1', ''), { more: () => Object.defineProperty(navigator, 'standalone', { value: true }) });
    ok(!s.note, 'aberta pela Tela de Início não é outro app: ' + JSON.stringify(s));
  });
  await phone.close();

  const pc = await pagina('computador', { ...PC, colorScheme: 'light' });
  await pc.step('abre nos passos do computador; um iPad, que se apresenta como Mac, nos do iPhone', async () => {
    let s = await as(pc, WINDOWS, { platform: 'Win32' });
    ok(s.steps === 'computador' && !s.note, 'Windows: ' + JSON.stringify(s));
    s = await as(pc, LINUX, { platform: 'Linux x86_64' });
    ok(s.steps === 'computador', 'Linux com mouse: ' + JSON.stringify(s));
    s = await as(pc, MAC, { platform: 'MacIntel' });
    ok(s.steps === 'computador', 'Mac: ' + JSON.stringify(s));
    s = await as(pc, MAC, { platform: 'MacIntel', touches: 5 });
    ok(s.steps === 'iphone' && !s.note, 'iPad: ' + JSON.stringify(s));
  });
  await pc.close();
}

/* ---------- o app que vai com ela ---------- */
// Um Deezer de mentira: todo artista tem foto, e todo álbum, capa.
const hash = (n) => n.toString(16).padStart(32, '0');
const dz = (kind, n, px) => `https://cdn-images.dzcdn.net/images/${kind}/${hash(n)}/${px}x${px}-000000-80-0-0.jpg`;
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkmOH3HwAEcwJ1fQb8ZQAAAABJRU5ErkJggg==', 'base64');
async function deezer(ctx, log) {
  await ctx.route('https://api.deezer.com/**', (route) => {
    const url = new URL(route.request().url());
    const name = 'Maré Alta';
    const artist = { id: 7, name, type: 'artist', nb_fan: 10, picture_big: dz('artist', 7, 500), picture_xl: dz('artist', 7, 1000) };
    const album = { id: 9, title: 'Outro Mar', type: 'album', record_type: 'album', cover_big: dz('cover', 9, 500), cover_xl: dz('cover', 9, 1000), artist };
    const data = url.pathname === '/search/artist' ? [artist] : url.pathname === '/search/album' ? [album] : [{ id: 1, type: 'track', title: 'Farol', artist, album }];
    route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: `${url.searchParams.get('callback')}(${JSON.stringify({ data })})` });
  });
  await ctx.route(/^https:\/\/[^/]+\.dzcdn\.net\//, (route) => {
    log.push(route.request().resourceType());
    route.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PIXEL });
  });
}
// Uma música da pessoa, sem capa no arquivo.
const addSong = (g) =>
  g.js(async () => {
    V.lib.tracks.set('farol', { id: 'farol', src: 'blob', path: 'Maré Alta/Outro Mar/Farol.mp3', name: 'Farol.mp3', title: 'Farol', artists: ['Maré Alta'], albumArtist: 'Maré Alta', album: 'Outro Mar', year: 2020, track: 1, duration: 60, size: 1e6, cover: null, added: Date.now(), plays: 0, lyr: 0, genre: '' });
    V.lib.changed();
  });
const text = (g, sel) => g.js((s) => document.querySelector(s).textContent.replace(/\s+/g, ' ').trim(), sel);
const settings = (g) => g.js(() => V.ui.go('ajustes', { force: true })).then(() => g.until(() => document.querySelector('.set-list'), null, 'a tela de Ajustes'));

async function app() {
  const g = await t.open('app', { ...PC, serviceWorkers: 'allow' });
  await g.step('“Abrir a Trilha” leva ao app dos amigos, e Sobre diz onde está a ajuda', async () => {
    await g.p.goto(HOST + '/');
    await g.p.click('.abre .btn.primary');
    await g.p.waitForSelector('html.ready');
    const v = await g.js(() => ({ path: location.pathname, amigos: V.amigos, site: V.site }));
    ok(v.path === '/app/' && v.amigos === true && v.site === ADDRESS + 'app/', JSON.stringify(v));
    await settings(g);
    await g.p.click('.set-list [data-id=about]');
    const link = await g.js(() => [...document.querySelectorAll('.credits a')].map((a) => [a.textContent, a.href])[0]);
    ok(link.join(' ') === `ouvir-trilha.github.io ${ADDRESS}`, 'ajuda: ' + link);
    await g.p.locator('.credits').scrollIntoViewIfNeeded();
    await g.shot('app sobre');
  });
  await g.step('o convite leva ao site dos amigos e avisa para conectar só aparelhos seus', async () => {
    await g.js(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (x) => void (window.__copiado = x) } }));
    await g.p.click('.set-list [data-id=sync]');
    await g.p.click('[data-act="sync-invite"]');
    await g.p.click('.dlg [data-copy]:not([disabled])');
    await g.until(() => window.__copiado, null, 'o link copiado');
    ok((await g.js(() => window.__copiado)).startsWith(HOST + '/app/#parear='), await g.js(() => window.__copiado));
    ok(/^Conecte só aparelhos seus: .*não separa\.$/.test(await text(g, '.dlg .pair-note')), await text(g, '.dlg .pair-note'));
    await g.shot('app convite');
    await g.js(() => V.ui.closeDialogs());
  });
  await g.step('quem abre o link de outra pessoa lê que as bibliotecas se misturam, antes de conectar', async () => {
    await g.js(() => (location.hash = '#parear=' + 'A'.repeat(22)));
    await g.p.waitForSelector('.dlg h2:has-text("Conectar aparelhos?")');
    ok(/for de outra pessoa, cancele: .*se misturam/.test(await text(g, '.dlg')), await text(g, '.dlg'));
    await g.shot('app pergunta');
    await g.p.click('.dlg button:has-text("Cancelar")');
  });
  await g.step('instala só em app/ e abre sem internet; a página de entrada fica de fora', async () => {
    const scope = await g.js(() => navigator.serviceWorker.ready.then((r) => r.scope));
    ok(scope === HOST + '/app/', scope);
    await g.until(async () => (await (await caches.open('vitrola')).keys()).length > 40, null, 'a cópia do app', 15000);
    await g.p.context().setOffline(true);
    await g.p.goto(HOST + '/app/');
    await g.p.waitForSelector('html.ready');
    ok(await g.js(() => V.amigos && V.lib.albums.size === 6), 'sem internet, abriu diferente');
    await g.p.context().setOffline(false);
    await g.p.goto(HOST + '/');
    ok(await g.js(() => !navigator.serviceWorker.controller), 'a página de entrada não devia depender da cópia do app');
  });
  await g.close();

  const log = [];
  // Com o service worker desligado, o Playwright mexe em todas as molduras, e a da busca, isolada, acusa um erro.
  const w = await t.open('imagens', { ...PC, serviceWorkers: 'allow' }, (ctx) => deezer(ctx, log));
  await w.step('a busca no Deezer mostra as imagens e não guarda nenhuma', async () => {
    await addSong(w);
    const before = await w.js(async () => (await V.store.all('covers')).length);
    await settings(w);
    await w.p.click('.set-list [data-id=art]');
    ok(/Elas só aparecem com internet\./.test(await text(w, '#art-set')) && !/guarda/.test(await text(w, '#art-set')), await text(w, '#art-set'));
    await w.p.click('[data-act="toggle-art"]');
    await w.until(() => !V.art.running && V.lib.art.r.size && V.lib.art.a.size, null, 'a busca terminar', 15000);
    await w.p.waitForTimeout(600); // o tempo de uma cópia, se ela fosse feita
    const s = await w.js(async () => ({ covers: (await V.store.all('covers')).length, art: ['r', 'a'].flatMap((k) => [...V.lib.art[k].values()]) }));
    ok(s.art.length === 2 && s.art.every((e) => e.s && !e.cover) && s.covers === before, JSON.stringify(s));
    ok((await text(w, '#art-status')) === 'Da internet: 1 foto de artista e 1 capa de álbum.', await text(w, '#art-status'));
    await w.shot('app fotos e capas');
  });
  await w.step('a imagem escolhida aparece pelo endereço do Deezer', async () => {
    await w.js(() => V.ui.go('artistas'));
    await w.p.waitForSelector('#view .card img.cover');
    const src = await w.js(() => [...document.querySelectorAll('#view .card')].find((c) => c.textContent.includes('Maré Alta')).querySelector('img.cover').src);
    ok(src === dz('artist', 7, 500), src);
    void w.js(() => V.art.pick('r', [...V.lib.artists.values()].find((r) => r.name === 'Maré Alta').id));
    await w.p.waitForSelector('.dlg .pick');
    ok((await text(w, '.dlg .src')) === 'Imagens do Deezer. A escolhida só aparece com internet.', await text(w, '.dlg .src'));
    await w.p.click('.dlg .pick');
    await w.toast('Foto trocada');
    await w.p.waitForTimeout(600);
    const e = await w.js(() => V.lib.art.r.get('mare alta'));
    ok(e.by === 'manual' && e.s && !e.cover, JSON.stringify(e));
    ok(log.length && log.every((x) => x === 'image'), 'imagens baixadas para guardar: ' + log.join());
  });
  await w.close();
}

async function dono() {
  const mine = await startServer({ root: ROOT });
  const g = await t.open('edição do dono', PC);
  const inFrame = async (src) => {
    await g.js((src) => document.body.replaceChildren(Object.assign(document.createElement('iframe'), { src, width: 1000, height: 700 })), src);
    const f = await (await g.p.waitForSelector('iframe')).contentFrame();
    await f.click('.set-list [data-id=sync]');
    await f.waitForSelector('#sync-body a');
    return f.evaluate(() => [...document.querySelectorAll('#sync-body a')].map((a) => a.href + ' ' + a.textContent).join());
  };
  await g.step('dentro de outra página, cada edição manda para o próprio site', async () => {
    await g.p.goto(HOST + '/');
    const theirs = await inFrame('/app/#ajustes');
    ok(theirs === `${ADDRESS}app/ ouvir-trilha.github.io/app`, theirs);
    await g.p.goto(`http://127.0.0.1:${mine.port}/fonts/OFL.txt`);
    const own = await inFrame('/index.html#ajustes');
    ok(own === `${OWNER} ${OWNER.slice(8, -1)}`, own);
  });
  await g.step('a do dono continua como era: guarda as imagens e não mostra a ajuda dos amigos', async () => {
    await g.p.goto(`http://127.0.0.1:${mine.port}/index.html`);
    await g.p.waitForSelector('html.ready');
    await settings(g);
    await g.p.click('.set-list [data-id=art]');
    const v = await g.js(() => [V.amigos, V.site, V.art.keeps]);
    ok(v.join() === `false,${OWNER},true`, v.join());
    ok(/e guarda no aparelho: elas aparecem mesmo sem internet\./.test(await text(g, '#art-set')), await text(g, '#art-set'));
    await g.p.click('.set-list [data-id=about]');
    ok(!/ouvir-trilha/.test(await text(g, '.credits')), await text(g, '.credits'));
  });
  await g.close();
  mine.server.close();
}

await Promise.all([wants('pacote') && pacote(), wants('pagina') && aparelhos(), wants('app') && app(), wants('app') && dono()]);
await t.done();
