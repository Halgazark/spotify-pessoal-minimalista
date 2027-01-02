/* Trilha · encarte.js
 * A Coleção do Modo CD: a estante, com um CD em destaque; o encarte de cada um, com as faixas e as letras; e a janela
 * Procurar, o caminho único para achar um CD, um artista, uma playlist ou uma música.
 * Escolher um CD, virar uma página ou procurar não mexe no som.
 * page = -1 na estante, 0 nas faixas e 1 em diante nas letras, na ordem impressa.
 */
(() => {
  const V = window.V;
  const { u, lib: L, ui: UI, fluxo: F, player: P, passagens: X, ruidos: R } = V;
  const { $, esc, icon } = u;
  const fx = $('#fx');
  const book = $('#fx-book');
  const body = $('#cd-body');
  const chip = $('#cd-only');
  const sorter = $('#cd-sort');
  const pages = $('#cd-pages');
  const rail = $('#cd-rail');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let kind = 'album'; // a estante: os álbuns ou as playlists
  let only = ''; // só os CDs deste artista (o nome, por u.norm)
  let items = [];
  let index = 0;
  let initial = false; // primeira caixa mostrada antes de tocar algo, ainda sem uma escolha
  let page = -1;
  let current = null; // o CD em destaque, independente da música que toca
  let from = false; // o encarte foi aberto em Tocando: Voltar devolve para lá
  let off = null; // o Voltar que fecha o encarte
  let offReturn = null; // e o que sai de Tocando para o encarte de onde se veio
  let request = 0;
  const last = {};
  const label = a => a.title || a.name;
  const ctxOf = a => a.ctx || kind + ':' + a.id;
  const btn = (act, ic, name, disabled = false) => `<button type="button" class="ib" data-book="${act}" title="${esc(name)}" aria-label="${esc(name)}"${disabled ? ' disabled' : ''}>${icon(ic)}</button>`;
  const artOf = (a, full = false) => a.tracks
    ? UI.cover(a.cover, { full, hue: u.hueOf(a.title), fb: a.cover0 })
    : UI.mosaic(L.playlistCovers(a), u.hueOf(a.name), full);
  // A cor de cada CD, guardada até a coleção mudar (collect).
  const tints = new Map();
  function tintOf(a) {
    if (!tints.has(a)) tints.set(a, F.fieldColors(L.coverColor(a.tracks ? a.cover : L.playlistCovers(a)[0]), label(a))[0]);
    return tints.get(a);
  }
  const focus = act => fx.querySelector(`[data-book="${act}"]:not(:disabled, .cd-ghost *)`)?.focus({ preventScroll: true });
  const middle = sel => body.querySelector('[data-offset="0"] ' + sel); // uma peça da caixa em destaque

  /* ---------- a estante ---------- */
  // Mudar os CDs de lugar nunca reordena as faixas.
  const orders = {
    album: [
      ['title', 'Título de A a Z', (a, b) => u.cmp(a.title, b.title)],
      ['artist', 'Artista e ano', (a, b) => u.cmp(a.artist, b.artist) || (a.year || Infinity) - (b.year || Infinity)],
      ['year', 'Ano mais novo', (a, b) => (b.year || 0) - (a.year || 0)],
      ['recent', 'Ouvidos por último', (a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0)],
      ['plays', 'Mais tocados', (a, b) => b.plays - a.plays || b.lastPlayed - a.lastPlayed],
      ['added', 'Adicionados recentemente', (a, b) => b.added - a.added]
    ],
    playlist: [
      ['title', 'Nome de A a Z', (a, b) => u.cmp(a.name, b.name)],
      ['updated', 'Alteradas recentemente', (a, b) => b.updated - a.updated],
      ['created', 'Criadas recentemente', (a, b) => b.created - a.created],
      ['size', 'Mais faixas', (a, b, sizes) => sizes.get(b) - sizes.get(a)]
    ]
  };
  const SORT = { album: 'cdAlbums', playlist: 'cdPlaylists' };
  const order = k => orders[k].find(o => o[0] === UI.settings.sorts[SORT[k]]) || orders[k][0];
  // O botão da ordem, igual no alto da estante e em Procurar: o nome dele diz a de agora, e o menu troca.
  const sortName = (b, k) => b.setAttribute('aria-label', b.title = 'Ordenar (' + order(k)[1] + ')');
  const sortMenu = (b, k, then) => UI.menu(b, [{ head: 'Ordenar por' }, ...orders[k].map(([key, name]) => ({
    label: name, icon: '', on: key === order(k)[0], run() {
      UI.setSort(SORT[k], key);
      then();
    }
  }))], 'Ordenar');
  const artists = a => a.artists?.length ? a.artists : [a.artist];
  const hasArtist = a => artists(a).some(name => u.norm(name) === only);
  const albums = () => [...L.albums.values()].filter(a => !a.loose);
  // Tudo o que é um CD, em ordem. Curtidas e Mix do dia vêm antes das playlists da pessoa.
  function shelfOf(k) {
    const list = k === 'album' ? albums() : [...L.playlists.values()];
    const [key, , compare] = order(k);
    // Uma playlist pode guardar músicas que ainda não chegaram a este aparelho. Conte uma vez por lista.
    const sizes = key === 'size' && new Map(list.map(a => [a, L.playlistTracks(a).length]));
    list.sort((a, b) => compare(a, b, sizes) || u.cmp(label(a), label(b)) || u.cmp(a.artist, b.artist));
    return k === 'album' ? list : [...['liked', 'mix'].map(UI.mixtape).filter(a => a.ids.length), ...list];
  }
  // id null: o primeiro da ordem. Curtidas e Mix do dia, que não entram nela, ficam antes dele.
  function collect(id, quiet) {
    clearTimeout(rest);
    rest = 0;
    far = -1;
    if (!Number.isFinite(index)) index = pos = goal = 0;
    items = shelfOf(kind);
    tints.clear();
    if (kind === 'album' && only) {
      const subset = items.filter(hasArtist);
      if (subset.length) items = subset;
      else only = '';
    }
    // Um álbum que se juntou a outro (as mesmas músicas em duas pastas) mudou de id: o encarte continua nele.
    if (kind === 'album' && id) id = L.album(id)?.id ?? id;
    const spot = items.findIndex(a => id === null ? !a.ctx : a.id === id);
    if (spot < 0) (page = -1), (from = false);
    const was = index;
    index = spot >= 0 ? spot : Math.min(index, Math.max(0, items.length - 1));
    shift(index - was); // com a estante em movimento, ou na mão da pessoa, o CD continua onde está
    sorter.hidden = items.filter(a => !a.ctx).length < 2; // com um CD só, não há o que ordenar
    sortName(sorter, kind);
    draw(0, quiet);
  }
  function select(type, id = last[type]) {
    X.stop();
    initial = false;
    kind = type;
    index = 0;
    page = -1;
    from = false; // outra estante: o encarte que se abrir nela volta para ela (pick, que vem de Tocando, põe de novo)
    halt();
    collect(id);
    pos = goal = index;
    glow();
  }
  // Todos os CDs, sem o artista nem as playlists.
  function everything() {
    const id = kind === 'album' ? last.album : undefined;
    renew(() => {
      only = '';
      select('album', id || last.album);
    });
    focus('load');
  }
  // A estante só com os CDs de um artista. false: não há nenhum em nome dele.
  function byArtist(name, id) {
    const key = u.norm(name);
    if (!albums().some(a => artists(a).some(n => u.norm(n) === key))) return false;
    renew(() => {
      only = key;
      select('album', id);
      F.visual('encarte');
    });
    return true;
  }
  function show(on) {
    if (on === !book.hidden) return;
    if (!on) {
      const top = $('#cd-print', body)?.scrollTop;
      reading = top ? { id: current?.ids[page - 1], top } : null;
    }
    book.hidden = !on;
    fx.classList.toggle('folio', on);
    if (!on) {
      halt();
      fx.classList.remove('inside', 'reading');
      if (off) off = void off();
      request++;
      return;
    }
    const src = !P.fromQueue && P.ctx?.src;
    if (current && !(initial && P.current)) {
      collect(last[kind]);
      reading = null;
      return;
    }
    const pl = src && (['liked', 'mix'].includes(src.type) ? src.type : src.type === 'playlist' && L.playlists.has(src.id) && src.id);
    if (pl || (!albums().length && L.playlists.size)) select('playlist', pl || undefined);
    else select('album', L.albumOf.get(P.current));
    initial = !P.current;
  }
  function clearReturn() {
    if (offReturn) offReturn = void offReturn();
  }
  function watchBack() {
    if (page >= 0 && !off) off = UI.onBack(() => {
      off = null;
      back();
    });
    if (page < 0 && off) off = void off();
  }
  // Voltar, Esc e a seta do alto: de Tocando para o encarte de onde se veio, e do encarte para a estante (ou para Tocando,
  // se foi de lá que ele abriu).
  function back() {
    if (offReturn) {
      leave();
      focus(page < 0 ? 'box' : page ? 'lyrics' : 'tracks');
      return true;
    }
    if (book.hidden || page < 0) return false;
    if (from) {
      page = -1;
      from = false;
      enter();
      F.refocus('#fx-play');
    } else turn(-1);
    return true;
  }
  // Leva a um CD: por um link, pelo menu ou por uma playlist que acabou de nascer. inside: já com o encarte aberto.
  function pick(ctx, inside = true) {
    const [type, ...rest] = ctx.split(':');
    const list = ['liked', 'mix'].includes(type);
    const item = type === 'album' ? L.album(rest.join(':')) : list ? UI.mixtape(type) : type === 'playlist' && L.playlists.get(rest.join(':'));
    if (!item || item.loose || (list && !item.ids.length)) return false;
    const playing = UI.settings.visual === 'tocando';
    const go = () => {
      clearReturn();
      F.visual('encarte');
      if (type === 'album' && only && !hasArtist(item)) only = '';
      select(type === 'album' ? type : 'playlist', item.id);
      from = inside && playing;
      if (inside) turn(0, true);
    };
    UI.closeDialogs();
    renew(go);
    return true;
  }
  // false abre a página compartilhada com histórico próprio.
  F.goTo = ({ v, id }) => {
    if (!F.on) return false;
    if (v === 'album' || v === 'playlist') return pick(v + ':' + id);
    if (v === 'curtidas' || v === 'mix') return pick(v === 'mix' ? v : 'liked');
    if (v !== 'artista' || !L.artists.has(id)) return false;
    const { name } = L.artists.get(id);
    UI.closeDialogs();
    clearReturn();
    if (byArtist(name, L.albumOf.get(P.current))) focus('box'); // o link que tinha o foco ficou em Tocando
    else find(name); // não tem CD em nome dele: as músicas aparecem na janela
    return true;
  };

  // O brilho do disco (cd.webp) só se vê quando a caixa abre, e na primeira vez chegava atrasado: abre junto com o rótulo.
  let shine = null;
  function gloss() {
    if (shine) return;
    shine = new Image();
    shine.src = getComputedStyle($('.cd-optic')).backgroundImage.slice(5, -2); // url("...")
    shine.decode().catch(() => {});
  }
  // quiet: a coleção mudou por fora (uma capa que chegou, músicas novas), e ninguém pediu para ver outra coisa.
  function draw(dir = 0, quiet = false) {
    watchBack();
    const a = items[index];
    fx.classList.toggle('inside', !book.hidden && !!a && page >= 0);
    const who = kind === 'playlist' ? 'Playlists' : only && a && artists(a).find(name => u.norm(name) === only);
    // Sem nenhum álbum, as playlists são a coleção inteira: o × levaria a uma estante vazia, sem caminho de volta.
    chip.hidden = !who || page >= 0 || !a || (kind === 'playlist' && !albums().length);
    if (!chip.hidden) {
      chip.innerHTML = '<span>' + esc(who) + '</span>' + icon('x');
      chip.setAttribute('aria-label', who + ': voltar a todos os CDs');
      chip.title = 'Voltar a todos os CDs';
    }
    if (!a) {
      glow();
      request++;
      current = null;
      page = -1;
      rail.hidden = true;
      F.reading(false);
      const none = !L.tracks.size;
      body.innerHTML = `<div class="cd-empty">${icon('album')}<h2>${none ? 'Sua coleção começa aqui' : 'Músicas sem álbum'}</h2>
        <p>${none ? 'Adicione as suas músicas, e cada álbum vira um CD.' : 'Ouça todas as faixas, mesmo sem um CD na coleção.'}</p>
        <button type="button" class="btn primary" ${none ? 'data-act="add-menu" aria-haspopup="menu"' : 'data-book="songs"'}>${none ? 'Adicionar músicas' : 'Ver músicas'}</button></div>`;
      return;
    }
    last[kind] = a.id;
    const ids = a.tracks || L.playlistTracks(a);
    const title = label(a);
    const sub = a.tracks ? [a.artist, a.year].filter(Boolean).join(' · ') : u.plural(ids.length, 'faixa', 'faixas');
    current = { a, title, sub, ids, ctx: ctxOf(a) };
    if (page > ids.length) page = 0;
    F.reading(!book.hidden && page > 0);
    rail.hidden = page >= 0 || items.length < MANY;
    if (page === -1) shelf(dir);
    else booklet(dir, quiet);
    if (!moving()) glow();
    mark();
    V.verso.awake();
  }

  // As capas já abertas, prontas para entrar numa caixa sem a tela esperar por elas. A estante parada abre as dos próximos CDs.
  const opened = new Map(); // o HTML da capa → { box, wait, done }
  function open(art) {
    let it = opened.get(art);
    if (it) return it;
    const box = document.createElement('div');
    box.innerHTML = art;
    const images = [...box.querySelectorAll('img')];
    for (const img of images) (img.loading = 'eager'), (img.decoding = 'sync'); // fora da página, a preguiçosa nunca abriria
    opened.set(art, it = { box, done: !images.length, wait: Promise.all(images.map(img => img.decode())).then(() => void (it.done = true)) });
    it.wait.catch(() => opened.delete(art));
    if (opened.size > 16) opened.delete(opened.keys().next().value);
    return it;
  }
  // A capa de uma caixa: a grande, perto do centro, e a pequena nas pontas. A que entra no lugar de outra já vem aberta,
  // sem piscar.
  function dress(b, a, near) {
    const small = artOf(a), big = artOf(a, true);
    const put = (el, art) => el.replaceChildren(...open(art).box.cloneNode(true).childNodes);
    if (b.small !== small) put(b.mirror, b.small = small);
    const art = near || b.art === big ? big : small;
    if (b.art === art) return;
    const was = b.art;
    b.art = art;
    const it = open(art);
    // Uma caixa que acabou de chegar já entra com a capa: esperar por ela a deixava preta por um instante.
    if (!was || it.done) return put(b.plastic, art);
    it.wait.then(
      () => b.art === art && put(b.plastic, art),
      () => b.art === art && (b.plastic.innerHTML = art) // na página, a que não abre dá lugar à outra (app.js)
    );
  }
  // Só os cinco CDs mais próximos ficam montados. Os vizinhos passam ao centro sem piscar, e quando a coleção muda por fora
  // cada um continua onde está, até na mão de quem o puxa.
  function shelf(dir) {
    request++;
    const { title, sub, ids } = current;
    if (!$('#cd-stack', body)) {
      body.innerHTML = `<div class="cd-space"><div id="cd-stack"></div></div>
        <div id="cd-caption"><div class="cd-name" aria-live="polite"><h2><span></span></h2><p></p></div>
        <div class="cd-actions"><button type="button" class="btn primary" data-book="load"></button><button type="button" class="btn" data-book="open">Encarte</button></div></div>`;
    }
    const stack = $('#cd-stack', body);
    const old = new Map([...stack.children].map(b => [b.dataset.cd, b]));
    for (let d = -2; d <= 2; d++) {
      const k = index + d;
      const a = items[k];
      if (!a) continue;
      const cd = kind + ':' + a.id;
      let b = old.get(cd);
      if (b) old.delete(cd);
      else {
        b = document.createElement('button');
        b.type = 'button';
        b.className = 'cd-case';
        b.dataset.cd = cd;
        // O reflexo na mesa, a caixa com a capa, a luz que corre no plástico e o véu que escurece as vizinhas.
        b.innerHTML = '<span class="cd-face" aria-hidden="true"></span><span class="cd-mirror" aria-hidden="true"></span><span class="cd-plastic"></span><span class="cd-glare"></span><span class="cd-shade"></span>';
        [b.face, b.mirror, b.plastic, , b.shade] = b.children;
        b.children[3].append(b.glare = pane());
        stack.append(b);
      }
      dress(b, a, Math.abs(d) < 2 && !rush);
      const tint = tintOf(a);
      if (b.tint !== tint) b.shade.style.setProperty('--tint', b.tint = tint);
      if (!dir) delete b.face.dataset.done; // o rótulo pode ser outro agora
      b.dataset.at = k;
      b.dataset.book = d ? 'choose' : 'box';
      b.dataset.offset = d;
      b.tabIndex = d ? -1 : 0;
      if (d) b.setAttribute('aria-label', 'Ver ' + label(a)); // o da caixa do meio diz se ela já toca (mark)
    }
    for (const b of old.values()) b.remove();
    if (trip) for (const b of stack.children) cast(b);
    else if (moving()) pose();
    else ripen(dir ? 260 : 120);
    notch();
    const name = $('#cd-caption h2', body);
    const under = $('#cd-caption p', body);
    if (name.title !== title) name.firstChild.textContent = name.title = title; // o mesmo nome não é lido de novo em voz alta
    if (under.textContent !== sub) under.textContent = sub;
    fit();
    const main = $('#cd-caption .primary', body);
    main.dataset.book = ids.length ? 'load' : 'add';
    if (ids.length) return;
    main.innerHTML = icon('plus') + 'Adicionar músicas';
    delete main.dataset.on;
  }
  // Com a estante parada, o que vem depois já vai ficando pronto, sem disputar os quadros com o movimento: o rótulo do disco
  // guardado, que só se vê quando a caixa abre (openable), o que ele precisa para girar e as capas dos próximos CDs.
  let calm = 0;
  function ripen(ms) {
    clearTimeout(calm);
    calm = setTimeout(async () => {
      if (book.hidden || UI.cdPage || page >= 0 || moving() || !current) return;
      const { a } = current;
      await print();
      if (current?.a !== a || moving()) return;
      for (const [d, full] of [[2, true], [-2, true], [3, false], [-3, false]]) if (items[index + d]) open(artOf(items[index + d], full));
    }, ms);
  }
  async function print() {
    const face = center()?.face;
    if (!face || face.dataset.done) return;
    face.dataset.done = 1;
    gloss();
    const { a } = current;
    await V.rotulo.sleeve(face, a, !a.tracks).catch(() => {});
    if (!moving()) await V.cd.prepare(V.rotulo.edition(a, !a.tracks)).catch(() => {});
  }
  // O nome inteiro, no maior corpo com que ele cabe no lugar dele. A conta é do CSS, pela largura do nome; se uma palavra
  // comprida ainda o fizer passar da altura, ele diminui mais um pouco.
  function fit() {
    const name = $('#cd-caption h2', body);
    if (!name) return;
    F.wide(name, name.textContent);
    name.style.setProperty('--fit', 1);
    const s = getComputedStyle(name);
    const room = () => name.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom); // sem a folga dos acentos
    for (let k = .92; k > .6 && name.firstChild.offsetHeight > room() + 1; k -= .08) name.style.setProperty('--fit', k);
    if (rail.hidden) return;
    book.classList.remove('tight');
    const r = X.rect(rail);
    const over = el => { const o = X.rect(el); return !!o.width && o.top < r.bottom && o.bottom > r.top && o.left < r.right && o.right > r.left; };
    book.classList.toggle('tight', r.width < 160 || over(chip) || over($('.cd-actions', body)));
  }
  window.addEventListener('resize', u.debounce(fit, 120));
  document.fonts.addEventListener('loadingdone', fit);

  /* ---------- a estante anda ---------- */
  // pos é o ponto da estante que está no meio da tela, em CDs, com as frações: 3,5 é entre o quarto e o quinto. O dedo o leva
  // direto. Solto, uma mola sem rebote, que começa com a velocidade do dedo, o leva até goal. index, o CD em destaque, é o mais
  // perto dele. Parada, quem põe cada caixa no lugar é só o CSS, pelas mesmas contas (app.css, .cd-case).
  let pos = 0, goal = 0, speed = 0;
  let trip = null; // o caminho da mola, já calculado inteiro (travel)
  let rush = false; // passando depressa por muitos: as capas grandes esperam a estante parar
  let touched = false; // foi com o dedo: cada CD que passa pelo meio dá um toque leve no celular
  const moving = () => body.classList.contains('gliding');
  const within = n => u.clamp(n, 0, Math.max(0, items.length - 1));
  const cases = () => $('#cd-stack', body)?.children || [];
  // Os lugares da estante, do CSS (--deep, --x1 e os outros), lidos uma vez quando ela começa a andar. Dali em diante só mudam
  // transform e opacity, em peças que já são camadas: a tela não é pintada de novo.
  let lens;
  function lift() {
    const css = getComputedStyle(body);
    lens = Object.fromEntries(['deep', 'x1', 'r1', 'x2', 'r2'].map(k => [k, parseFloat(css.getPropertyValue('--' + k))]));
    // O quanto a janela refletida anda ao começar a virar, em tampas por CD: duas vezes o giro da caixa, visto de --deep, menos o que
    // a caixa mesma andou.
    const lid = (center()?.offsetWidth || 300) * .89;
    lens.slip = lens.r1 * Math.PI / 90 * lens.deep / lid - lens.x1 / 89;
    body.classList.add('gliding');
  }
  // Uma caixa a d CDs do meio: o lugar dela, o véu e a luz do plástico. O reflexo vai para o mesmo lado que a caixa, e bem mais
  // depressa: com ela a um quarto do caminho, a janela já saiu da tampa. Dali até o lado, só há o quarto escuro, e a conta encurta.
  // lit: se a janela ainda aparece nela.
  function place(d) {
    const { deep, x1, r1, x2, r2 } = lens;
    const m = Math.abs(d), way = d < 0 ? -1 : 1;
    const n1 = Math.min(1, m), n2 = u.clamp(m - 1, 0, 1.3);
    const slid = way * lens.slip * n1 / (1 + (lens.slip / REACH - 1) * n1);
    return {
      lit: slid > -.68 && slid < REACH,
      box: { transform: `perspective(${deep}px) translateX(${(way * (x1 * n1 + (x2 - x1) * n2)).toFixed(3)}%) rotateY(${(-way * (r1 * n1 + (r2 - r1) * n2)).toFixed(3)}deg) scale(${(1 - .22 * n1 - .19 * n2).toFixed(4)})` },
      shade: { opacity: (.45 * n1 + .29 * n2).toFixed(3) },
      glare: { translate: (slid / SPAN * 100).toFixed(3) + '%' }
    };
  }
  // Entre dois CDs não há um nome só: o de um sai e o do outro entra.
  const name = (at, k) => ({ opacity: u.clamp(1 - Math.abs(at - k) * 2.3, 0, 1).toFixed(3) });
  // A cor do fundo é a do CD do meio e, entre dois, um pouco de cada um. São duas camadas, uma para os lugares pares da estante e
  // outra para os ímpares: cada uma só troca de cor apagada.
  const glows = [...$('.fx-glow').children];
  const near = (at, side) => Math.floor(at) + (Math.abs(Math.floor(at)) % 2 === side ? 0 : 1); // o lugar que a camada mostra
  const lit = (at, side) => ({ opacity: items[near(at, side)] || !items.length ? (1 - Math.abs(near(at, side) - at)).toFixed(3) : 0 }); // sem nenhum CD, a cor é a de destaque
  function hue(at = pos) {
    glows.forEach((el, side) => {
      const a = items[near(at, side)], tint = a ? tintOf(a) : '';
      if (el.tint !== tint && lit(at, side).opacity > 0) el.style.setProperty('--tint', el.tint = tint);
    });
  }
  function glow() {
    hue();
    glows.forEach((el, side) => Object.assign(el.style, lit(pos, side)));
  }
  // A mais perto do meio fica por cima.
  function pile() {
    const top = Math.round(pos);
    for (const b of cases()) b.style.zIndex = 20 - 2 * Math.abs(b.dataset.at - top);
  }
  // Na mão da pessoa, cada peça vai para o lugar dela a cada quadro. A que não saiu do lugar não é tocada.
  function pose() {
    for (const b of cases()) {
      const p = place(b.dataset.at - pos);
      if (b.was?.lit !== p.lit) b.classList.toggle('lit', p.lit);
      for (const part of ['box', 'shade', 'glare']) for (const k in p[part]) if (b.was?.[part][k] !== p[part][k]) (part === 'box' ? b : b[part]).style[k] = p[part][k];
      b.was = p;
    }
    pile();
    const it = $('.cd-name', body);
    if (it) Object.assign(it.style, name(pos, index));
    glow();
  }
  // A janela refletida na tampa, desenhada uma vez, ponto a ponto. As medidas são em capas: x de -SPAN/2 a SPAN/2, com a
  // capa de uma caixa parada no meio, de -.5 a .5, e a lombada antes dela. A borda é um pouco curva, porque plástico nenhum é bem
  // plano, e um pouco suave, porque quem olha a caixa vê a janela, que está longe, fora de foco. Para dentro, a luz é quase igual, como
  // o céu numa janela; para baixo, ela cai. Fora dela, o quarto escurece um pouco a capa: é o que se vê numa capa branca.
  const REACH = 1.9; // com a caixa de lado, a janela está a tantas tampas dali
  // Mais 0,12 capa de cada lado, para a lombada não ficar descoberta no extremo.
  const SPAN = 2 * REACH + 1.24;
  let room;
  function pane() {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 140;
    const g = c.getContext('2d');
    if (!room) {
      const w = c.width, h = c.height, step = (a, b, x) => (x = u.clamp((x - a) / (b - a), 0, 1), x * x * (3 - 2 * x));
      room = g.createImageData(w, h);
      for (let j = 0, i = 0; j < h; j++) {
        const y = (j + .5) / h, low = 1 - .7 * y ** 1.2;
        const edge = .05 - .404 * y + .012 * Math.sin(Math.PI * y), soft = .012 + .01 * y;
        for (let k = 0; k < w; k++, i += 4) {
          const x = ((k + .5) / w - .5) * SPAN, s = (edge - x) * .927; // o quanto para dentro da janela
          const seen = step(-soft, soft, s) * (1 - step(.6, .95, s));
          const light = .3 * low * seen * (.5 + .5 * Math.exp(-Math.max(s, 0) / .5));
          const dark = .075 * (1 - seen * (.4 + .6 * low)) * (1 - light), a = light + dark;
          room.data[i] = (244 * light + 10 * dark) / a;
          room.data[i + 1] = (249 * light + 16 * dark) / a;
          room.data[i + 2] = (255 * light + 28 * dark) / a;
          room.data[i + 3] = a * 255 + .5;
        }
      }
    }
    g.putImageData(room, 0, 0);
    return c;
  }
  // Tira o que pose escreveu: vale o CSS.
  function bare() {
    for (const b of cases()) {
      b.was = null;
      b.removeAttribute('style');
      b.classList.remove('lit');
      b.shade.style.opacity = b.glare.style.translate = '';
    }
    $('.cd-name', body)?.removeAttribute('style');
  }
  // Solta, o caminho já é conhecido: é calculado de uma vez, e cada peça recebe o seu inteiro (cast). Quem as move é o navegador,
  // que não espera pela página: montar o próximo CD não segura a estante. A página só acorda quando um CD passa pelo meio.
  const SPRING = 13;
  function travel(v) {
    const a = pos - goal, b = v + SPRING * a;
    const it = trip = { end: goal, start: null, runs: [], path: [], times: [] };
    it.at = s => {
      const x = a + b * s, e = Math.exp(-SPRING * s);
      return [it.end + x * e, (b - SPRING * x) * e];
    };
    const turns = []; // quando a caixa do meio muda, ou a cor de uma das camadas do fundo
    for (let k = 0, s = 0, half = Math.floor(pos * 2); ; k++, s = k / 120) {
      const [x, w] = it.at(s);
      const over = k > 1 && Math.abs(it.end - x) < .002 && Math.abs(w) < .03 || s > 3;
      if (half !== (half = Math.floor(x * 2)) && !over) turns.push(s);
      // Um ponto por quadro no começo, quando ela muda mais de velocidade, e um a cada dois depois.
      if (over || k % (s < .25 ? 2 : 4) === 0) it.times.push(s), it.path.push(over ? it.end : x);
      if (over) break;
    }
    it.s = it.times[it.times.length - 1];
    const named = (at, left = it.end - at) => Math.abs(left) < 1.5 ? it.end : within(Math.round(at) + Math.sign(left));
    follow();
    hue(it.at(1 / 60)[0]);
    bare();
    for (const box of cases()) cast(box);
    pile();
    const title = $('.cd-name', body);
    if (title) run(title, at => name(at, named(at)));
    glows.forEach((el, side) => {
      run(el, at => lit(at, side));
      Object.assign(el.style, lit(it.end, side));
    });
    const lead = it.runs[it.runs.length - 1];
    lead.finished.then(() => trip === it && halt(), () => {});
    // O relógio do caminho é o da tela: começa no primeiro quadro que ela mostrar.
    lead.ready.then(() => {
      if (trip !== it) return;
      it.start = lead.startTime ?? performance.now() - lead.currentTime;
      for (const r of it.runs) if (r.startTime !== it.start) r.startTime = it.start;
      for (const s of turns) setTimeout(() => trip === it && ([pos, speed] = it.at(s), follow()), it.start + s * 1000 - performance.now());
    }, () => {});
  }
  function run(el, look) {
    const a = el.animate(trip.path.map((at, i) => ({ ...look(at, i), offset: trip.times[i] / trip.s })), { duration: trip.s * 1000, id: 'estante' });
    if (trip.start != null) a.startTime = trip.start;
    trip.runs.push(a);
  }
  function cast(b) {
    if (b.trip === trip) return;
    b.trip = trip;
    const looks = trip.path.map(at => place(b.dataset.at - at));
    run(b, (at, i) => looks[i].box);
    run(b.shade, (at, i) => looks[i].shade);
    // Nas que não veem a janela em nenhum ponto do caminho, a luz nem existe: são menos camadas para o navegador juntar.
    const lit = looks.some(l => l.lit);
    b.classList.toggle('lit', lit);
    if (lit) run(b.glare, (at, i) => looks[i].glare);
  }
  // Onde a estante está neste instante do caminho.
  function here() {
    if (!trip) return;
    const s = trip.start == null ? 0 : u.clamp((performance.now() - trip.start) / 1000, 0, trip.s);
    [pos, speed] = trip.at(s);
  }
  function drop() {
    const it = trip;
    trip = null;
    for (const a of it?.runs || []) a.cancel();
  }
  // Para onde está: o CSS assume, com tudo no mesmo ponto.
  function halt() {
    drop();
    speed = 0;
    pos = goal = index;
    touched = false;
    if (!moving()) return;
    body.classList.remove('gliding');
    bare();
    glow();
    if (rush) (rush = false), page < 0 && current && shelf(0);
    else ripen(260);
  }
  // A lista mudou por fora: o mesmo CD, noutra posição dela.
  function shift(n) {
    here();
    pos += n;
    goal = within(goal + n);
    if (drag) drag.base += n;
    if (trip && (trip.end += n) !== goal) queueMicrotask(() => trip && glide(goal)); // o CD aonde ela ia já não existe
  }
  // Põe em destaque o CD que está no meio ou, a menos de dois do fim do caminho, o último: o nome não corre atrás da caixa.
  function follow() {
    const left = goal - pos;
    const to = drag ? within(Math.round(pos)) : Math.abs(left) < 1.5 ? goal : within(Math.round(pos) + Math.sign(left));
    if (to !== index) {
      initial = false;
      const dir = Math.sign(to - index);
      index = to;
      draw(dir);
      if (touched) X.tap(8);
    }
    if (!trip) return pose();
    pile();
    hue();
  }
  // Vai até o CD n, saindo com v CDs por segundo ou, no meio de um caminho, com a velocidade que ela já tem. De muito longe, já
  // parte de perto dele.
  function glide(n, v) {
    if (page >= 0 || book.hidden || !items.length) return;
    X.stop(true);
    here();
    goal = within(n);
    if (goal !== index) initial = false;
    if (still.matches || document.hidden) {
      const dir = Math.sign(goal - index);
      index = goal;
      halt();
      if (dir) draw(dir);
      return wake();
    }
    if (goal === pos && !moving()) return;
    drop();
    if (Math.abs(goal - pos) > 7) pos = goal - 7 * Math.sign(goal - pos);
    rush = rush || Math.abs(goal - pos) > 3;
    if (!moving()) lift();
    wake();
    travel(v ?? speed);
  }
  // Passa n CDs, a partir de onde a estante já ia.
  function spin(n) {
    const to = within(goal + Math.trunc(n));
    if (to !== goal) glide(to);
  }

  /* ---------- o trilho ---------- */
  // Numa coleção grande, passar os CDs mostra embaixo da caixa um trilho que leva direto a uma letra (ou a um ano). Some
  // sozinho, e só aparece onde cabe sem encostar nos botões.
  const MANY = 24;
  const range = rail.firstElementChild;
  let asleep = 0;
  function wake() {
    if (rail.hidden) return;
    rail.classList.add('on');
    clearTimeout(asleep);
    asleep = setTimeout(() => rail.classList.remove('on'), 2400);
  }
  function notch() {
    const a = items[index];
    range.max = Math.max(1, items.length - 1);
    range.value = index;
    range.setAttribute('aria-valuetext', label(a));
    rail.style.setProperty('--k', (index / range.max).toFixed(4));
    const key = order(kind)[0];
    const by = key === 'artist' ? a.artist : key === 'title' ? label(a) : '';
    const letter = u.norm(by || '').charAt(0).toUpperCase();
    rail.lastElementChild.textContent = key === 'year' ? a.year || '' : /[A-Z]/.test(letter) ? letter : by ? '#' : '';
  }
  // O dedo no trilho muda de lugar a cada quadro, e cada lugar novo é um caminho novo. Um a cada 60 ms basta: a estante já vai na
  // velocidade do anterior.
  let far = -1, rest = 0;
  function reach() {
    rest = 0;
    if (far < 0) return;
    // Atrás do dedo, a estante nunca fica a mais de três CDs dele.
    here();
    drop();
    pos = u.clamp(pos, far - 3, far + 3);
    touched = !UI.FINE;
    rush = true;
    glide(far, speed);
    far = -1;
    rest = setTimeout(reach, 60);
  }
  range.addEventListener('input', () => {
    far = +range.value;
    if (!rest) reach();
  });
  range.addEventListener('focus', wake);

  /* ---------- o encarte ---------- */
  let printed = {}; // o que a página aberta mostra
  function booklet(dir, quiet) {
    const { a, ids, title, sub, ctx } = current;
    const kept = reading;
    reading = null;
    const about = id => { const t = L.tracks.get(id); return t && [id, t.title, L.artistName(t), t.duration]; };
    const track = L.tracks.get(ids[page - 1]);
    const look = JSON.stringify([ctx, page, title, sub, artOf(a, true), track ? [about(track.id), ids.length] : ids.map(about)]);
    // Nada do que está à vista mudou. Um arquivo relido é outro objeto: a letra dele pode ser outra.
    if (quiet && look === printed.look && track === printed.track && $('.cd-spread', body)) return;
    printed = { look, track };
    request++;
    const [tracks, lyrics] = pages.children;
    tracks.setAttribute('aria-pressed', String(page === 0));
    lyrics.setAttribute('aria-pressed', String(page > 0));
    lyrics.disabled = !ids.length;
    const name = track ? track.title : title;
    const by = track ? L.artistName(track) : sub;
    body.innerHTML = `<div class="cd-spread" style="--disc-tint:${tintOf(a)}">
      <div class="cd-left" aria-hidden="true"><div class="cd-art">${artOf(a, true)}</div></div>
      <section class="cd-leaf" aria-label="Encarte de ${esc(title)}">
        <div class="cd-heading"><div class="cd-stamp">${artOf(a)}</div>
          <div><h2 title="${esc(name)}"${name.length > 40 ? ' class="long"' : ''}>${esc(name)}</h2><p>${esc(by)}</p></div>
          ${track ? btn('song', 'play', 'Tocar ' + name) : ids.length ? UI.playBtn('play', ctx, title, 'type="button" data-book="listen"') : ''}</div>
        <div id="cd-print" tabindex="0" role="region" aria-label="${track ? 'Letra' : 'Lista de faixas'}"></div>
        ${track ? `<footer>${btn('earlier', 'left', page > 1 ? 'Letra anterior' : 'Voltar às faixas')}<span>${page} de ${ids.length}</span>${btn('later', 'right', 'Próxima letra', page >= ids.length)}</footer>` : ''}
      </section></div>`;
    const box = $('#cd-print', body);
    if (track) printLyrics(track, box, request, kept?.id === track.id ? kept.top : 0);
    else if (!ids.length) box.innerHTML = '<button type="button" class="btn" data-book="add">Adicionar músicas</button>';
    else {
      let n = 0;
      const more = () => {
        const end = Math.min(n + 60, ids.length);
        let html = '';
        while (n < end) {
          const i = n++;
          const t = L.tracks.get(ids[i]);
          if (!t) continue;
          // A que este navegador não toca diz isso no lugar do artista: a lista passa por cima dela (2.8).
          const no = !L.playable(t) ? `${t.codec} não toca aqui` : !L.available(t) ? 'indisponível' : '';
          html += `<button type="button" data-book="row" data-pos="${i}" class="cd-row${no ? ' off' : ''}"><span>${i + 1}</span>
            <div><b>${esc(t.title)}</b>${no || !a.tracks || L.artistName(t) !== a.artist ? '<p>' + esc(no || L.artistName(t)) + '</p>' : ''}</div>
            <time>${t.duration ? u.fmtTime(t.duration) : ''}</time></button>`;
        }
        box.insertAdjacentHTML('beforeend', html);
      };
      more();
      // Numa lista comprida, o encarte já abre na faixa que toca. Refeita, a página continua onde a pessoa estava.
      const at = dir ? ids.indexOf(P.current) : -1;
      const top = kept && !kept.id ? kept.top : 0;
      while (n < ids.length && (n <= at || box.scrollHeight - box.clientHeight < top)) more();
      const row = box.querySelector(`[data-pos="${at}"]`);
      if (top) box.scrollTop = top;
      else if (row && row.offsetTop + row.offsetHeight > box.clientHeight) box.scrollTop = row.offsetTop - box.clientHeight * .3;
      box.onscroll = () => {
        if (n < ids.length && box.scrollTop + box.clientHeight >= box.scrollHeight - 180) {
          more();
          mark();
        }
      };
    }
  }

  let reading = null; // a página e o ponto em que a pessoa lia, quando o encarte é refeito
  async function printLyrics(track, box, my, top) {
    const data = await L.lyricsOf(track);
    if (my !== request || !box.isConnected) return;
    const words = data?.synced ? data.synced.map(line => line.s).join('\n').trim() : data?.text;
    const p = document.createElement('p');
    p.className = 'cd-words';
    if (words && data.synced) p.innerHTML = data.synced.map((line, i) => `<span data-book="verse" data-at="${i}">${esc(line.s)}</span>`).join('\n');
    else p.textContent = words || 'Esta faixa ainda não tem letra.';
    box.replaceChildren(p);
    if (!words && V.letras.stateOf(track)) box.insertAdjacentHTML('beforeend', '<button type="button" class="btn" data-book="get">Procurar letra</button>');
    const own = () => { hold = performance.now() + 4000; };
    for (const name of ['wheel', 'touchmove']) box.addEventListener(name, own, { passive: true });
    box.addEventListener('keydown', e => { if (/^(?:Arrow(?:Up|Down)|Page(?:Up|Down)|Home|End)$/.test(e.key)) own(); });
    hold = 0;
    if (top) box.scrollTop = top;
    ink(top ? 'stay' : 'jump');
    V.verso.awake();
  }

  // A letra impressa acompanha a música, como nas outras telas. O verso cantado fica marcado e o papel anda com ele.
  // Quem rola para ler outro trecho, ou seleciona o texto, continua ali. Tocar num verso leva a música até ele.
  let hold = 0;
  function sheet() {
    const p = !book.hidden && page > 0 && $('.cd-words', body);
    const { id, lines } = V.verso;
    return p && lines && id === P.current && id === current?.ids[page - 1] && lines.length === p.children.length ? p : null;
  }
  function ink(how) {
    const paper = !UI.cdPage && !book.hidden && page > 0 && $('.cd-words', body);
    if (!paper) return;
    const p = sheet();
    const was = $('.now', paper);
    const verse = p?.children[V.verso.i];
    paper.classList.toggle('live', !!p);
    if (was !== verse) {
      was?.classList.remove('now');
      verse?.classList.add('now');
    }
    const jump = how === 'jump';
    if (!p || how === 'stay' || (was === verse && !jump) || performance.now() < hold || !getSelection().isCollapsed) return;
    const box = paper.parentNode, h = box.clientHeight;
    if (!jump && was && (was.offsetTop > box.scrollTop + h || was.offsetTop + was.offsetHeight < box.scrollTop)) return;
    const to = verse ? verse.offsetTop - Math.max(12, Math.min(h * .34, h - verse.offsetHeight - 40)) : 0;
    box.scrollTo({ top: Math.max(0, to), behavior: jump || still.matches ? 'auto' : 'smooth' });
  }
  function singFrom(i) {
    if (!sheet() || !getSelection().isCollapsed) return;
    hold = 0;
    const { t } = V.verso.lines[i];
    P.seek(t);
    V.verso.tick(t);
  }
  V.verso.watch({ paint: () => ink(), sync: () => ink(), lit: () => !UI.cdPage && !!sheet() });
  const loaded = () => !P.fromQueue && UI.ctxOn(current.ctx);
  function mark() {
    if (book.hidden || !current) return;
    if (page < 0) {
      const on = loaded() && P.isOn();
      center()?.setAttribute('aria-label', current.ids.length ? (on ? 'Ver no aparelho: ' : 'Ouvir ') + current.title : 'Adicionar músicas a ' + current.title);
      const b = $('#cd-caption [data-book="load"]', body);
      if (!b) return;
      if (b.dataset.on === String(on)) return;
      b.dataset.on = on;
      b.innerHTML = on ? UI.eq(true) + 'Tocando' : icon('play') + 'Ouvir';
      b.title = on ? 'Ver o CD no aparelho' : 'Ouvir este CD';
      return;
    }
    const active = current.ids.indexOf(P.current);
    const row = book.querySelector('.cd-row[aria-current]');
    if (row && +row.dataset.pos !== active) row.removeAttribute('aria-current');
    book.querySelector(`.cd-row[data-pos="${active}"]`)?.setAttribute('aria-current', 'true');
    const song = book.querySelector('[data-book="song"]');
    if (song) {
      const on = page === active + 1 && P.isOn() && UI.ctxOn(current.ctx);
      song.innerHTML = icon(on ? 'pause' : 'play');
      song.title = (on ? 'Pausar ' : 'Tocar ') + L.tracks.get(current.ids[page - 1])?.title;
      song.setAttribute('aria-label', song.title);
    }
  }
  // plain: sem a capa se abrindo, quando a caixa nem chegou a aparecer.
  function turn(to, plain = false) {
    initial = false;
    if (!current || to < -1 || to > current.ids.length || to === page) return;
    halt();
    const dir = Math.sign(to - page);
    const cover = plain ? null : to < 0 ? closing() : page < 0 ? opening() : leafing(dir);
    page = to;
    if (to < 0) from = false;
    draw(cover && to < 0 ? 0 : dir);
    cover?.();
    focus(page < 0 ? 'open' : page ? 'lyrics' : 'tracks');
  }
  const step = dir => page < 0 ? spin(dir) : turn(page + dir);

  // Abrir: a capa sai da caixa, cresce até o tamanho do papel e vira, como a primeira página dele. Fechar é o mesmo caminho,
  // ao contrário. Quem está no meio é o papel de verdade; a capa que vira e a tela que sai são cópias.
  const ART = ':is(.cover, .mosaic)';
  // Uma cópia do que estava no meio da tela, à parte da página (X.veil): a tela nova tem as mesmas partes.
  function film(nodes) {
    const inner = document.createElement('div');
    inner.className = 'cd-ghost whole';
    inner.append(...nodes);
    const el = X.veil(document.createElement('div'), inner);
    el.className = 'cd-ghost';
    return el;
  }
  // home: o lugar que elas ocupavam, se ele mudou com a tela (em Letras, o papel é mais alto).
  function ghost(nodes, z, home = X.rect(body)) {
    const el = film(nodes);
    el.style.zIndex = z;
    X.prop(X.at(el, home, book), book);
    return el.veiled;
  }
  // Abrir e fechar depressa: o encarte volta do ponto em que estava (0 na caixa, 1 aberto), sem recomeçar da ponta (2.8.10).
  let folds = null; // a capa que vira
  const folded = () => (X.going(folds) ? folds.effect.getComputedTiming().progress : null);
  function opening() {
    const at = folded();
    if (!X.begin({ hard: at != null })) return null;
    const c = X.rect(middle('.cd-plastic > ' + ART));
    const shelf = [...body.childNodes];
    return () => {
      const old = ghost(shelf, -1);
      fold(c, body.firstElementChild, old.querySelector('[data-offset="0"]'), old.querySelectorAll('#cd-caption, .cd-case:not([data-offset="0"])'), false, at);
    };
  }
  function closing() {
    const at = folded();
    if (!X.begin({ hard: at != null })) return null;
    const paper = body.firstElementChild, home = X.rect(body);
    const top = $('#cd-print', body).scrollTop;
    return () => {
      const c = X.rect(middle('.cd-plastic > ' + ART));
      ghost([paper], 4, home);
      $('#cd-print', paper).scrollTop = top; // sair do lugar rola o papel de volta para o começo
      fold(c, paper, $('[data-offset="0"]', body), body.querySelectorAll('#cd-caption, .cd-case:not([data-offset="0"])'), true, at);
    };
  }
  // Virar a página: a folha de antes vira pela lombada, e a seguinte já está embaixo dela. Para trás, é a anterior que volta por
  // cima. Até a 2.8.9, a de antes sumia num corte.
  let tug = 0; // o quanto o dedo tinha puxado a folha
  function leafing(dir) {
    const paper = body.firstElementChild, home = X.rect(body), pull = tug;
    const top = $('#cd-print', body)?.scrollTop || 0;
    tug = 0;
    if (!$('.cd-leaf', paper) || !X.begin()) return null;
    const was = X.rect(paper), puts = new DOMMatrix(getComputedStyle(paper).transform).e; // o que o dedo puxou ainda conta nele
    return () => {
      const MS = 420, o = { curve: X.EVEN };
      const open = body.firstElementChild, now = $('.cd-leaf', open), old = $('.cd-leaf', paper);
      ghost([paper], dir > 0 ? 4 : -1, home);
      $('.cd-left', paper).style.visibility = 'hidden';
      $('#cd-print', paper).scrollTop = top;
      const far = 'perspective(4200px) ';
      const over = [{ transform: far + 'rotateY(0deg)', opacity: 1 }, { transform: far + 'rotateY(-84deg)', opacity: 1, offset: .94 }, { transform: far + 'rotateY(-90deg)', opacity: 0 }];
      // Com duas páginas, a da esquerda fica: o encarte inteiro desliza de onde estava até o lugar novo, e a folha vira com ele.
      const is = X.rect(open), dx = was.left - puts - is.left, dy = was.top - is.top;
      const wide = !!$('.cd-left', open).offsetWidth;
      const along = (el, x, y, x1, y1) => wide && (pull || dx || dy) && X.move(el, [{ translate: `${x}px ${y}px` }, { translate: `${x1}px ${y1}px` }], 300);
      along(open, dx + pull, dy, 0, 0);
      along(paper, pull, 0, -dx, -dy);
      if (dir > 0) {
        X.move(old, over, MS, o);
        if (pull && !wide) X.move(paper, [{ translate: pull + 'px 0' }, { translate: pull + 'px 0' }], MS);
        X.move(now, [{ opacity: pull && !wide ? 0 : .8 }, { opacity: 1 }], pull && !wide ? 200 : 300);
      } else {
        // Quem vira é uma cópia. A página de verdade já está no lugar, sem aparecer, e um segundo toque nos botões dela vale.
        const leaf = X.copy(open), flat = $('#cd-print', body), print = $('#cd-print', leaf);
        ghost([leaf], 4);
        $('.cd-left', leaf).style.visibility = 'hidden';
        along(leaf, dx + pull, dy, 0, 0);
        print.scrollTop = flat.scrollTop;
        // A letra pode chegar depois da página.
        const late = new MutationObserver(() => {
          print.replaceChildren(...[...flat.childNodes].map((el) => el.cloneNode(true)));
          print.scrollTop = flat.scrollTop;
        });
        late.observe(flat, { childList: true, subtree: true, attributes: true });
        X.after(() => late.disconnect());
        X.move($('.cd-leaf', leaf), over.map(({ transform, opacity }, i) => ({ transform, opacity, offset: [1, .06, 0][i] })).reverse(), MS, o);
        X.move(now, [{ opacity: 0 }, { opacity: 0 }], MS);
        X.move(old, [{ opacity: 1 }, { opacity: .8, offset: .9 }, { opacity: 0 }], MS, o);
        if (pull && !wide) X.move(paper, [{ translate: pull + 'px 0' }, { translate: '0px 0' }], 240);
      }
      X.end();
    };
  }
  // c: o lugar da capa na caixa. at: de onde ele volta, se abrir e fechar foram seguidos.
  function fold(c, paper, box, rest, back, at) {
    const MS = 480, o = { back, curve: X.EVEN };
    const leaf = $('.cd-leaf', paper), left = $('.cd-left', paper);
    const p = X.rect(leaf);
    if (!c.width || !p.width) return X.stop();
    if (left.offsetWidth) {
      // Duas páginas: a capa pousa na da esquerda, e a da direita se abre pela lombada.
      const a = X.rect($(ART, left)), s = X.rect(paper);
      const k = c.width / a.width;
      X.move(paper, [{ transform: `translate(${c.left - s.left - (a.left - s.left) * k}px,${c.top - s.top - (a.top - s.top) * k}px) scale(${k})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0', offset: .62 }, { transform: 'none', transformOrigin: '0 0' }], MS, o);
      folds = X.move(left, [{ opacity: 0 }, { opacity: 1, offset: .14 }, { opacity: 1 }], MS, o); // a margem do papel não aparece de uma vez
      X.move(leaf, [{ transform: 'perspective(3200px) rotateY(-90deg)', opacity: 0 }, { transform: 'perspective(3200px) rotateY(-90deg)', opacity: 1, offset: .3 }, { transform: 'perspective(3200px) rotateY(0deg)', opacity: 1 }], MS, o);
    } else {
      X.move(leaf, [{ transform: `translate(${c.left - p.left}px,${c.top - p.top}px) scale(${c.width / p.width},${c.height / p.height})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0', offset: .5 }, { transform: 'none', transformOrigin: '0 0' }], MS, o);
      for (const el of leaf.children) X.move(el, [{ opacity: 0 }, { opacity: 0, offset: .3 }, { opacity: 1, offset: .7 }, { opacity: 1 }], MS, o);
      const flap = document.createElement('div');
      flap.className = 'cd-flap';
      flap.append(X.copy($(ART, left)));
      Object.assign(flap.style, { left: leaf.offsetLeft + 'px', top: leaf.offsetTop + 'px', width: p.width + 'px', height: p.width + 'px' });
      X.prop(flap, paper);
      const far = 'perspective(4200px) '; // de longe, para a capa não crescer por cima das abas ao virar
      const [x, y] = [c.left - p.left, c.top + c.height / 2 - p.top - p.width / 2];
      folds = X.move(flap, [
        { transform: far + `translate(${x}px,${y}px) scale(${c.width / p.width}) rotateY(0deg)`, opacity: 1 },
        { transform: far + 'translate(0px,0px) scale(1) rotateY(-16deg)', opacity: 1, offset: .5 },
        { transform: far + 'translate(0px,0px) scale(1) rotateY(-84deg)', opacity: 1, offset: .94 },
        { transform: far + 'translate(0px,0px) scale(1) rotateY(-90deg)', opacity: 0 }
      ], MS, o);
    }
    X.move(box, [{ opacity: 1 }, { opacity: 0 }], 180, { back, delay: back ? 260 : 60 });
    for (const el of rest) X.move(el, [{ opacity: 1 }, { opacity: 0 }], 160, { back, delay: back ? 200 : 0 });
    if (at != null) X.seek(MS * X.when(X.EVEN, back ? 1 - at : at));
    X.end();
  }

  /* ---------- do encarte para o aparelho ---------- */
  // O mini player leva a Tocando, e Voltar devolve o lugar de onde se veio, sem escolher outra faixa.
  function openDeck() {
    // Com "A seguir" aberta por cima, a estante ou o encarte estão escondidos, mas é para eles que o Voltar leva. Também quando
    // já se tinha vindo de um deles: F.visual tira essa volta, e ela é posta de novo aqui.
    const were = !book.hidden || !!offReturn || UI.settings.visual === 'encarte';
    enter();
    if (were) clearReturn(), (offReturn = UI.onBack(back)); // uma volta só, mesmo se F.visual não tirou a anterior
    F.refocus('#fx-play');
  }
  // Vale a linha inteira, e não só o botão: enquanto ela desliza para o lugar, o nome da música passa por cima dele.
  document.getElementById('fx-stage').addEventListener('click', (e) => {
    if (!fx.matches('.folio, .open')) return;
    e.stopPropagation();
    openDeck();
  }, true);

  // O CD em destaque é o que está no aparelho.
  const mine = () => {
    const t = !book.hidden && page < 0 && current && L.tracks.get(P.current);
    return !!t && V.rotulo.keyOf(V.rotulo.playing(t)) === V.rotulo.keyOf(V.rotulo.edition(current.a, !current.a.tracks));
  };
  const center = () => $('[data-offset="0"]', body);
  // O disco é um só. Enquanto houver um no aparelho, tocando ou em pausa, é ele que aparece na bandeja ou, girando, no mini
  // player, e ir de uma tela à outra só o leva de um lugar ao outro (F.flip). A caixa dele está vazia. Quem abre a caixa é o CD que
  // entra no aparelho (insert).
  function enter() {
    halt();
    const home = X.rect(body);
    const old = !book.hidden && !still.matches && gone(true);
    F.flip(() => F.visual('tocando'), undefined, old ? ', #fx-book' : '');
    if (old && X.busy()) X.move(X.prop(X.at(old, home), fx, book), [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.94)' }], 240);
  }
  function leave() {
    const go = () => F.visual('encarte');
    if (book.hidden) F.flip(go);
    else go();
  }
  // Uma mudança que troca de uma vez o que a Coleção mostra: os CDs de um artista, a volta a todos, a ordem, um CD achado em Procurar
  // ou o álbum da música que toca. O de antes se apaga por cima do novo, que chega (2.8.11). O CD que continua no meio não sai dele, e
  // só os outros mudam em volta. De outra tela, quem leva é F.flip.
  function renew(go) {
    if (book.hidden || !F.on || UI.cdPage) return F.flip(go);
    const was = current?.ctx, before = page, tag = chip.hidden ? '' : chip.textContent;
    const places = new Map([...cases()].map(b => [b, b.dataset.offset]));
    const spot = el => el && X.rect(el);
    const box = spot(center()), name = spot($('#cd-caption', body));
    const old = X.echo({ but: '.fx-top, .fx-slab, .fx-stage, #fx-verso, .fx-seek, .fx-times, .fx-ctl' });
    const dim = old && X.veil(document.createElement('div'), X.copy(ground));
    if (!old || !X.begin()) return go();
    go();
    // As caixas que continuam já estão no lugar novo: o CSS as levaria até ele.
    for (const a of body.getAnimations({ subtree: true })) if (a.transitionProperty) a.finish();
    const same = !!was && current?.ctx === was && page === before;
    if (same && page >= 0) return;
    const mid = center(), stay = same ? [...cases()].filter(b => b.dataset.offset === places.get(b)) : [];
    if (same) {
      for (const s of ['#cd-caption', ...stay.map(b => `[data-offset="${b.dataset.offset}"]`)]) $(s, old.el).style.visibility = 'hidden';
      // A etiqueta do artista empurra a estante um pouco para baixo.
      const slide = (el, a, b) => {
        const x = a.left + a.width / 2 - b.left - b.width / 2, y = a.top + a.height / 2 - b.top - b.height / 2;
        if (Math.abs(x) + Math.abs(y) > .5) X.move(el, [{ translate: `${x}px ${y}px`, scale: a.width / b.width }, { translate: '0 0', scale: 1 }], 320);
      };
      const [stack, caption] = [$('#cd-stack', body), $('#cd-caption', body)];
      slide(stack, box, X.rect(mid));
      slide(caption, name, X.rect(caption));
    } else {
      dim.className = 'cd-dim';
      X.move(X.prop(dim, fx, ground.nextSibling), [{ opacity: 1 }, { opacity: 0 }], 320);
      X.fade(ground, 320);
    }
    arrive(same && stay, chip.textContent !== tag);
    X.away(old, 180);
    X.end();
  }
  const ground = $('.fx-glow');
  // Uma cópia do que está na Coleção, para sair de cena. all: com a caixa do meio.
  function gone(all) {
    const box = center();
    const top = $('#cd-print', body)?.scrollTop;
    const el = film([...body.children].map((x) => X.copy(x))), old = el.veiled;
    if (box) el.style.setProperty('--size', box.offsetHeight + 'px');
    for (const x of old.querySelectorAll('[inert]')) x.remove(); // a capa que ainda virava
    if (top) requestAnimationFrame(() => { const p = $('#cd-print', old); if (p) p.scrollTop = top; });
    if (!all) $('[data-offset="0"]', old).remove();
    return el;
  }
  // A estante chega: a caixa do meio vem de trás, e as vizinhas, dos lados. Um encarte só sobe para o lugar dele.
  // stay: as caixas que já estavam no lugar delas, com a do meio. Só as outras chegam.
  // label: a etiqueta do artista, também.
  function arrive(stay = null, label = true) {
    const stack = $('#cd-stack', body);
    if (label && !chip.hidden) X.fade(chip, 220, { delay: 60 });
    const up = (el, ms, delay) => X.move(el, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], ms, { delay });
    if (!stack) return void up(body, 340, 60);
    if (!stay) X.fade(stack, 220, { delay: 30 });
    for (const b of stack.children) {
      if (stay && stay.includes(b)) continue;
      const d = +b.dataset.offset;
      X.move(b, [{ translate: `${d * 18}% 0`, scale: .9 }, { translate: '0% 0', scale: 1 }], 480, { delay: 30 + 30 * Math.abs(d) });
      if (stay) X.fade(b, 220, { delay: 30 });
    }
    if (!stay) up($('#cd-caption', body), 340, 180);
  }

  /* Pôr um CD: a caixa abre, com a tampa virando para a esquerda pela lombada. O disco solta do berço e vai para a bandeja num arco
     só, enquanto a caixa fecha e sai por baixo dele. É tudo cena, por cima da tela que já é a outra. Os tempos, em ms: */
  const SCENE = 980;
  const LOOSE = 280; // o disco solta. Até aqui, ele está entre a base e a tampa
  const SHUT = 500; // a tampa volta, e a caixa vai saindo
  const LID = -152; // graus
  // A caixa de verdade está fechada, e o disco dela não se vê. Esta tem as partes: a base com o berço, o disco deitado nele e a
  // tampa, com a capa e a luz por fora e o encarte por dentro.
  function openable(box) {
    const el = document.createElement('div');
    el.className = 'cd-scene';
    el.style.setProperty('--size', box.offsetHeight + 'px');
    const rows = current.ids.slice(0, 16).map((id, i) => `${i + 1}. ${esc(L.tracks.get(id)?.title || '')}`);
    el.innerHTML = `<div class="cd-base"></div><div class="cd-lid"><div class="cd-inlay"><p><b>${esc(current.title)}</b>${rows.join('<br>')}</p></div></div>`;
    const [base, lid] = el.children;
    const face = X.copy(box.face), front = X.copy(box.plastic);
    base.before(X.copy(box.mirror));
    base.after(face);
    front.append(X.copy(box.glare.parentNode));
    lid.prepend(front);
    // O rótulo ainda não estava pronto: entra assim que ficar.
    if (!$('canvas', face)) void V.rotulo.sleeve(face, current.a, !current.a.tracks);
    return el;
  }
  // box: a caixa aberta, já no lugar da fechada. disc: o disco que voa, já no lugar dele na bandeja. Devolve o lugar que a caixa
  // ocupa enquanto se abre.
  function unbox(box, disc) {
    const [mirror, , face, lid] = box.children;
    const c = X.rect(box), d = X.rect(face), b = X.rect(disc), edge = X.rect(fx);
    // Com a tampa para fora, a caixa vai um pouco para a direita, até onde a tela deixa.
    const side = Math.min(c.width * .16, Math.max(0, edge.right - c.right - 8));
    // Em pé no meio da volta, a tampa vem na direção de quem olha e cresce. Se as abas estão logo acima, a cena é vista de mais
    // longe, para ela não chegar até lá.
    const tabs = X.rect($('#fx-places'));
    const room = tabs.right > c.left - c.width * .2 ? Math.max(4, c.top - tabs.bottom) : Infinity;
    box.style.setProperty('--far', Math.max(4.42, 1.08 * (1 + c.height / (2 * room))) * c.height + 'px');

    const turn = (deg) => ({ transform: `rotateY(${deg}deg)` });
    const slide = (x, opacity = 1) => ({ transform: `translateX(${x}px)`, opacity });
    X.move(lid, [turn(0), turn(LID)], 440, { curve: [.35, 0, .25, 1] });
    X.move(lid, [turn(LID), turn(0)], 360, { curve: X.EVEN, delay: SHUT, fill: 'forwards' });
    // A janela sai pela direita assim que a tampa vira 12 graus, e volta quando faltam 12 para fechar.
    const gone = { translate: (REACH / SPAN * 100).toFixed(3) + '%' }, here = { translate: '0%' };
    X.move($('.cd-glare canvas', lid), [here, { ...gone, offset: .08 }, gone], 440, { curve: [.35, 0, .25, 1] });
    X.move($('.cd-glare canvas', lid), [gone, { ...gone, offset: .92 }, here], 360, { curve: X.EVEN, delay: SHUT, fill: 'forwards' });
    X.move(mirror, [{ opacity: 1 }, { opacity: 0 }], 160);
    X.move(box, [slide(0), slide(side)], 440, { curve: [.35, 0, .25, 1] });
    X.move(box, [slide(side), { ...slide(-.8 * c.width), offset: .7 }, slide(-1.25 * c.width, 0)], SCENE - SHUT, { curve: [.5, 0, .6, .8], delay: SHUT, fill: 'forwards' });

    // O disco é um só: ou está deitado na caixa, ou é o que voa. Sobe do berço, passa um pouco mais perto de quem olha, sem sair
    // pelas bordas da tela, e pousa.
    const hide = (el, from, ms) => X.move(el, [{ opacity: 0 }, { opacity: 0 }], ms, { delay: from, fill: from ? 'forwards' : 'backwards' });
    hide(disc, 0, LOOSE);
    hide(face, LOOSE, SCENE - LOOSE);
    const x = d.left + d.width / 2 + side - b.left - b.width / 2;
    const y = d.top + d.height / 2 - b.top - b.height / 2;
    const k = d.width / b.width, high = Math.min(y, 0) - .3 * c.height;
    const turns = []; // a luz no disco, conforme o lugar dele
    const path = Array.from({ length: 25 }, (_, i) => {
      const t = i / 24, rest = 1 - t;
      const now = k ** rest * (1 + .07 * Math.sin(Math.PI * t)), half = now * b.width / 2 + 2;
      const at = i ? Math.min(rest * rest * x + t * rest * x, edge.right - b.left - b.width / 2 - half) : x;
      const up = i ? Math.max(rest * rest * y + 2 * t * rest * high, edge.top - b.top - b.height / 2 + half) : y;
      turns.push({ rotate: X.lean(at, up) + 'deg' });
      return { transform: i < 24 ? `translate(${at}px,${up}px) scale(${now})` : 'none' };
    });
    X.move(disc, path, SCENE - LOOSE, { curve: [.45, 0, .25, 1], delay: LOOSE });
    X.move($('.cd-light', disc), turns, SCENE - LOOSE, { curve: [.45, 0, .25, 1], delay: LOOSE });
    X.move($('.cd-light', disc), [{ opacity: 0 }, {}], 200, { delay: LOOSE }); // deitado na caixa, ele não tinha luz: ela vem enquanto ele sobe
    return { left: c.left, right: c.right + side, top: c.top, bottom: c.bottom };
  }
  // from: onde a caixa e o mini player estavam na hora do toque. A primeira música da estante faz surgir o mini player e empurra a
  // caixa para cima.
  function put({ byHand, from: { c, home, was } }) {
    const go = () => F.visual('tocando');
    if (!X.begin()) return go();
    const scene = openable(center());
    const old = gone(false);
    const cd = was.cd.width && X.disc(); // o CD que sai do aparelho
    go();
    F.relabel(); // no mini player, ele ficaria à vista até a impressão do outro estar pronta
    const disc = $('.fx-cd');
    if (!c.width || !disc.offsetWidth) return;
    // Entre a bandeja e o disco dela: a caixa sai por cima de uma e por baixo do outro.
    const deck = disc.parentNode;
    X.prop(X.at(old, home, deck), deck, disc);
    X.prop(X.at(scene, c, deck), deck, disc);
    if (cd) X.card(was, cd);
    F.seat(true);
    X.after(() => F.seat(false));
    // O rótulo já desenhado na caixa cobre o do aparelho enquanto o dele fica pronto.
    const print = $('.cd-face', scene).firstChild && X.copy($('.cd-face', scene));
    if (print) {
      print.className = 'cd-double';
      X.prop(print, disc, $('.cd-light', disc));
      X.move(print, [{ opacity: 1 }, { opacity: 1, offset: .8 }, { opacity: 0 }], SCENE);
    }
    const place = unbox(scene, disc);
    X.move(old, [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.96)' }], 240);
    X.settle(280, SHUT + 60, place);
    if (byHand) X.tap(10), X.later(() => X.tap(8), LOOSE);
    X.later(() => R.play('abre'), 0);
    X.later(() => R.play('solta'), LOOSE);
    X.end(() => {
      if (byHand) X.tap(20);
      R.play('assenta');
    });
  }
  // Ouvir. Se é o CD que já está no aparelho, conserva a posição e só vai até ele. O de outro sai da caixa, e a música espera ele
  // assentar, a tampa fechar e o aparelho o ler, a não ser pelo teclado ou sem animação.
  function insert(e) {
    halt();
    const inside = mine();
    const from = { c: X.rect(center()), home: X.rect(body), was: X.spots() };
    if (!loaded()) UI.playCtx(current.ctx, { first: true, wait: !e.detail || inside || still.matches ? 0 : SCENE + F.LID + 2 * F.READ });
    else if (!P.isOn()) P.play();
    if (!loaded()) return; // nada neste CD toca aqui: o aviso diz por quê, e o disco que está no aparelho continua
    if (inside) enter();
    else put({ byHand: e.pointerType === 'touch', from });
    if (!$('.cd-scene', fx)) F.skip();
    offReturn = UI.onBack(back);
    $('#fx-play').focus({ preventScroll: true });
  }
  // Um toque na caixa do meio é o mesmo que Ouvir (2.8.12, pedido da pessoa). Até a 2.8.11, abria o encarte, que agora é só do botão
  // dele. Com a estante ainda andando, o toque a para nesta caixa: a pessoa não pôs para tocar um CD que só passava por ali.
  function tapBox(e, at) {
    here();
    if (moving() && (goal !== at || Math.abs(goal - pos) > .15)) return glide(at);
    return current.ids.length ? insert(e) : V.montar.open(current.a.id);
  }
  function play(k) {
    if (current.ids[k] === P.current && UI.ctxOn(current.ctx)) P.toggle();
    else UI.playCtx(current.ctx, { index: k });
    mark();
  }
  // O ⋯ da Coleção é o do CD em destaque. more: o que toda tela do Modo CD tem no fim do menu.
  function menu(el, mode = [], more = []) {
    const { a, ctx } = current;
    UI.ctxMenu(el, ctx, own => {
      const list = own.slice(1); // "Tocar" já está à vista
      const end = list.findIndex(it => it.danger);
      const custom = { label: 'Personalizar CD', icon: 'edit', run: () => void V.rotulo.edit(V.rotulo.edition(a, !a.tracks)) };
      list.splice(end < 0 ? list.length : end - 1, 0, custom, ...(more.length ? ['-', ...more] : []));
      return mode.length ? [...mode, '-', ...list] : list;
    });
  }

  /* ---------- Procurar ---------- */
  // Com o campo vazio, a coleção inteira, na ordem da estante. Digitando, o que combinar: CDs, artistas, playlists e
  // músicas. Escolher um CD o traz para o centro da estante; escolher uma música toca.
  const TABS = [['album', 'Álbuns'], ['artist', 'Artistas'], ['playlist', 'Playlists'], ['track', 'Músicas']];
  const FEW = 4; // de cada tipo, até a pessoa pedir mais
  function find(text = '', tab = kind) {
    if (!F.on || document.querySelector('.scrim')) return;
    const say = 'CD, artista, playlist ou música';
    let groups = []; // [{ name, rows, row, n }]: rows, quantas linhas são; row(k) monta uma; n, quantas já estão na tela
    let asked = null; // o texto do que está na tela
    const got = []; // o que cada linha desenhada faz
    void UI.dialog({
      title: 'Procurar', cls: 'cd-find', focus: UI.FINE ? 'input' : '.cd-dismiss',
      body: `<div class="cd-fh"><label class="cd-fq">${icon('search')}<input type="search" autocomplete="off" enterkeyhint="search" aria-label="Procurar ${say}" placeholder="${UI.FINE ? say : 'Buscar na coleção'}"></label>
        <button type="button" class="ib cd-dismiss" data-choice="" aria-label="Fechar" title="Fechar (Esc)">${icon('x')}</button></div>
        <div class="cd-ft"><div class="fx-tabs" role="group" aria-label="O que mostrar">${TABS.map(([key, name]) => `<button type="button" data-tab="${key}">${name}</button>`).join('')}</div>
        <button type="button" class="ib" data-sort aria-haspopup="menu">${icon('sort')}</button></div>
        <div class="cd-results" role="region" tabindex="-1" aria-label="Resultados"></div>`,
      onOpen(box, done) {
        const field = $('input', box);
        const list = $('.cd-results', box);
        const sort = $('[data-sort]', box);
        const go = fn => () => (done(null), fn());
        const cd = (a, k) => ({
          art: artOf(a), name: label(a), ctx: a.ctx || k + ':' + a.id, on: !book.hidden && current?.a.id === a.id,
          info: k === 'album' ? [a.artist, a.year].filter(Boolean).join(' · ') : u.plural(L.playlistTracks(a).length, 'faixa', 'faixas'),
          head: !asked && k === 'album' && { artist: a.artist, year: a.year || 'Sem ano' }[order(k)[0]],
          run: go(() => (pick(a.ctx || k + ':' + a.id, false), focus('load')))
        });
        const artist = r => ({
          art: UI.cover(r.cover, { cls: 'round', hue: u.hueOf(r.name), fb: r.cover0 }), name: r.name, info: r.info, ctx: r.id && 'artist:' + r.id,
          run: go(() => F.goTo({ v: 'artista', id: r.id }))
        });
        const song = (id, k, ids, q) => {
          const t = L.tracks.get(id);
          return { art: UI.cover(L.coverOf(t), { hue: u.hueOf(t.album), fb: t.cover }), name: t.title, info: [L.artistName(t), t.album].filter(Boolean).join(' · '), tid: id,
            run: go(() => P.playContext(ids, k, !q ? { type: 'songs', id: 'songs', name: 'Músicas' } : { type: 'search', id: q, name: '“' + q + '”' })) };
        };
        const counts = new Map(); // quantos CDs cada artista tem
        for (const a of albums()) for (const key of new Set(artists(a).map(u.norm))) counts.set(key, (counts.get(key) || 0) + 1);
        const count = r => counts.get(u.norm(r.name)) || 0;
        const withInfo = r => ({ ...r, info: count(r) ? u.plural(count(r), 'CD', 'CDs') : u.plural(r.tracks.length, 'música', 'músicas') });
        const fresh = { art: `<span class="fx-tile">${icon('plus')}</span>`, name: 'Nova playlist', run: go(() => UI.newPlaylist()) };

        const all = () => {
          if (tab === 'artist') {
            const who = [...L.artists.values()].filter(count).sort((a, b) => u.cmp(a.name, b.name));
            return { rows: who.length, row: k => artist(withInfo(who[k])), empty: 'Nenhum artista com CD ainda.' };
          }
          if (tab === 'track') {
            const ids = L.sorted([...L.tracks.keys()], 'title');
            return { rows: ids.length, row: k => song(ids[k], k, ids), empty: 'Nenhuma música ainda.' };
          }
          const these = shelfOf(tab);
          if (tab === 'playlist') return { rows: these.length + 1, row: k => k ? cd(these[k - 1], tab) : fresh };
          return { rows: these.length, row: k => cd(these[k], tab), empty: 'Nenhum CD ainda.' };
        };
        function search(q) {
          const words = u.norm(q).split(/\s+/).filter(Boolean);
          const r = L.search(q);
          const hits = shelfOf('album').filter(a => words.every(w => u.norm(a.title + ' ' + artists(a).join(' ') + ' ' + a.artist + ' ' + (a.year || '')).includes(w)));
          const rank = new Map(r.albums.map((id, i) => [id, i])); // o título que começa igual vem antes
          hits.sort((a, b) => (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9));
          const lists = shelfOf('playlist').filter(p => words.every(w => u.norm(p.name).includes(w)));
          const found = [
            { type: 'album', name: 'CDs', rows: hits.length, row: k => cd(hits[k], 'album') },
            { type: 'track', name: 'Músicas', rows: r.tracks.length, row: k => song(r.tracks[k], k, r.tracks, q) },
            { type: 'artist', name: 'Artistas', rows: r.artists.length, row: k => artist(withInfo(L.artists.get(r.artists[k]))) },
            { type: 'playlist', name: 'Playlists', rows: lists.length, row: k => cd(lists[k], 'playlist') }
          ].filter(g => g.rows);
          // O tipo do melhor resultado vem primeiro: é o que o Enter escolhe. Uma música achada pelo artista ou pelo ano, e
          // não pelo próprio nome ("ana 2025"), fica depois do CD.
          const best = r.top?.type === 'track' && hits.length && !words.every(w => u.norm(L.tracks.get(r.tracks[0]).title).includes(w)) ? 'album' : r.top?.type;
          return found.sort((a, b) => (b.type === best) - (a.type === best));
        }
        function rowsOf(g, to) {
          let html = '';
          for (to = Math.min(to, g.rows); g.n < to; g.n++) {
            const it = g.row(g.n);
            if (it.head && it.head !== g.head) html += '<h3>' + esc(it.head) + '</h3>';
            g.head = it.head;
            const i = got.push(it) - 1;
            html += `<div class="fx-cell"><button type="button" class="fx-card" data-i="${i}"${it.ctx ? ` data-menu="${esc(it.ctx)}"` : ''}${it.on ? ' aria-current="true"' : ''}>${it.art}<span class="fx-ct"><b>${esc(it.name)}</b>${it.info ? '<span>' + esc(it.info) + '</span>' : ''}</span></button>${it.tid ? `<button type="button" class="ib fx-side" data-more="${i}" aria-haspopup="menu" aria-label="Mais opções de ${esc(it.name)}">${icon('more')}</button>` : ''}</div>`;
          }
          return html;
        }
        function paint() {
          const q = asked = field.value.trim();
          box.classList.toggle('typing', !!q);
          for (const b of box.querySelectorAll('[data-tab]')) b.setAttribute('aria-pressed', String(b.dataset.tab === tab));
          sort.hidden = tab === 'artist' || tab === 'track';
          if (!sort.hidden) sortName(sort, tab);
          got.length = 0;
          groups = (q ? search(q) : [all()]).map(g => ({ ...g, n: 0 }));
          list.innerHTML = groups.map((g, i) => {
            const rows = rowsOf(g, q && g.rows > FEW + 1 ? FEW : 50);
            return `<section${q ? ` aria-label="${g.name}"` : ''}>${q ? '<h3>' + g.name + '</h3>' : ''}${rows}${q && g.n < g.rows ? `<button type="button" class="cd-more" data-group="${i}">Ver mais ${u.num(g.rows - g.n)}</button>` : ''}</section>`;
          }).join('');
          if (!got.length) list.innerHTML = `<p role="status">${q ? 'Nada encontrado para “' + esc(q) + '”.' : groups[0].empty}</p>`;
          list.scrollTop = 0;
        }
        // Na coleção inteira, cada parte é montada quando a rolagem chega perto dela.
        list.addEventListener('scroll', () => {
          const [g] = groups;
          if (box.classList.contains('typing') || !g || g.n >= g.rows || list.scrollHeight - list.scrollTop - list.clientHeight > 400) return;
          list.firstElementChild.insertAdjacentHTML('beforeend', rowsOf(g, g.n + 50));
        }, { passive: true });
        const soon = u.debounce(() => field.value.trim() !== asked && paint(), 120);
        field.addEventListener('input', soon);
        box.addEventListener('click', e => {
          const b = e.target.closest('button');
          if (!b || b.dataset.choice !== undefined) return;
          if (b.dataset.tab) {
            tab = b.dataset.tab;
            paint();
            // A consulta ainda pode estar nos 120 ms de espera. Com texto, as abas se escondem.
            (asked ? field : b).focus({ preventScroll: true });
            return;
          }
          // A lista recomeça na ordem nova, e a estante, atrás dela, continua no mesmo CD.
          if (b === sort) return sortMenu(sort, tab, () => {
            if (kind === tab && !book.hidden) collect(last[kind], page >= 0); // e o encarte aberto, na página e no ponto em que estava
            paint();
          });
          if (b.dataset.group) {
            const g = groups[+b.dataset.group];
            const at = got.length;
            b.insertAdjacentHTML('beforebegin', rowsOf(g, g.n + 50));
            if (g.n >= g.rows) b.remove();
            else b.textContent = 'Ver mais ' + u.num(g.rows - g.n);
            return list.querySelector(`[data-i="${at}"]`).focus({ preventScroll: true });
          }
          if (b.dataset.more) return UI.trackMenu(b, got[+b.dataset.more].tid);
          if (b.dataset.i) got[+b.dataset.i].run();
        });
        list.addEventListener('contextmenu', e => {
          const it = got[e.target.closest('.fx-card')?.dataset.i];
          if (!it?.tid) return; // o dos CDs, dos artistas e das playlists já é do app.js (data-menu)
          e.preventDefault();
          UI.trackMenu({ x: e.clientX, y: e.clientY }, it.tid);
        });
        box.addEventListener('keydown', e => {
          if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
          if (e.target === field && e.key === 'ArrowDown' && field.value.trim() !== asked) paint();
          const rows = [...list.querySelectorAll('.fx-card, .cd-more')];
          if (e.target === field && e.key === 'Enter') {
            e.preventDefault();
            if (field.value.trim() !== asked) paint(); // digitou e já apertou Enter
            if (asked) list.querySelector('.fx-card')?.click();
            return;
          }
          if (!['ArrowUp', 'ArrowDown'].includes(e.key)) return;
          const at = rows.indexOf(e.target.closest('.fx-cell')?.firstElementChild || e.target);
          if (at < 0 && (e.target !== field || e.key === 'ArrowUp')) return;
          e.preventDefault();
          const to = at + (e.key === 'ArrowDown' ? 1 : -1);
          if (to < 0) return field.focus({ preventScroll: true });
          rows[to]?.focus({ preventScroll: true });
          rows[to]?.scrollIntoView({ block: 'nearest' });
        });
        // O teclado do celular cobre a parte de baixo sem mudar o tamanho da página: a janela encolhe para o que sobra.
        const vv = window.visualViewport;
        const room = () => box.isConnected ? box.style.setProperty('--vh', vv.height + 'px') : vv.removeEventListener('resize', room);
        vv?.addEventListener('resize', room);
        field.value = text;
        paint();
        list.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
      }
    });
  }

  /* ---------- cliques, teclas e gestos ---------- */
  fx.addEventListener('click', e => {
    const b = e.target.closest('[data-book]');
    if (!b || b.disabled) return;
    switch (b.dataset.book) {
      case 'find': return find();
      case 'songs': return find('', 'track');
      case 'sort': return sortMenu(b, kind, () => renew(() => select(kind, null))); // a estante recomeça do primeiro CD da ordem nova
      case 'all': return everything();
      case 'choose': return glide(+b.dataset.at);
      case 'box': return tapBox(e, +b.dataset.at);
      case 'open': case 'tracks': return turn(0);
      case 'lyrics': if (page > 0) return; return turn(Math.max(0, current.ids.indexOf(P.current)) + 1);
      case 'earlier': case 'later': return turn(page + (b.dataset.book === 'earlier' ? -1 : 1));
      case 'load': return insert(e);
      case 'listen': return void R.key(b, () => UI.ctxOn(current.ctx) ? P.toggle() : UI.playCtx(current.ctx, { first: true }));
      case 'row': return play(+b.dataset.pos);
      case 'song': return play(page - 1);
      case 'verse': return singFrom(+b.dataset.at);
      case 'get': return V.letras.ask(current.ids[page - 1]);
      case 'add': return V.montar.open(current.a.id);
    }
  });
  // O menu da faixa, pelo botão direito, por um toque longo ou pela tecla de menu.
  body.addEventListener('contextmenu', e => {
    const row = e.target.closest('.cd-row');
    const id = row ? current.ids[+row.dataset.pos] : e.target.closest('[data-offset="0"]') && 'cd';
    if (!id) return;
    e.preventDefault();
    const spot = e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : row || $('#fx-menu');
    if (row) UI.trackMenu(spot, id);
    else menu(spot);
  });
  // As setas passam os CDs e viram as páginas, onde quer que esteja o foco. Num controle que anda com elas, são dele.
  document.addEventListener('keydown', e => {
    if (UI.cdPage || book.hidden || e.defaultPrevented || e.altKey || e.ctrlKey || e.shiftKey || e.metaKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    if (document.querySelector('.menu, .scrim') || u.isTyping(e.target) || e.target.closest?.('input, [role="slider"]')) return;
    e.preventDefault();
    step(e.key === 'ArrowLeft' ? -1 : 1);
  });
  // A roda do mouse passa os CDs: um a cada volta dela, por menores que sejam os passos de um touchpad.
  let wheel = 0, wheelAt = 0;
  body.addEventListener('wheel', e => {
    if (page >= 0 || !current || e.ctrlKey) return;
    e.preventDefault();
    const now = performance.now();
    if (now - wheelAt > 250) wheel = 0;
    wheelAt = now;
    wheel += (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 33 : 1);
    const n = Math.trunc(wheel / 90);
    if (!n) return;
    wheel -= n * 90;
    spin(u.clamp(n, -3, 3));
  }, { passive: false });

  // Rolagem vertical livre no papel. Um arrasto lateral captura o dedo só depois de decidir a direção.
  let drag = null;
  body.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || !items.length) return;
    // Com o mouse, arrastar sobre a letra seleciona o texto. As setas e as teclas viram a página.
    if (e.pointerType === 'mouse' && e.target.closest('.cd-words')) return;
    if (e.target.closest('[data-book="load"]')) void print(); // o dedo já está em Ouvir: o disco da caixa que vai abrir
    drag = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false, hist: [], skip: 0, base: 0, unit: 1 };
  });
  body.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    if (book.hidden || !items.length || (page < 0 && !center())) return void (drag = null);
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return void (drag = null);
      if (Math.abs(dx) < 10) return;
      body.setPointerCapture(e.pointerId);
      drag.on = true;
      body.classList.add('dragging');
      if (page < 0) grab(dx, e.pointerType !== 'mouse');
    }
    drag.hist.push([e.timeStamp, dx]);
    if (drag.hist.length > 5) drag.hist.shift();
    if (still.matches) return;
    if (page >= 0) body.style.setProperty('--pull', u.clamp(dx * .6, -160, 160) + 'px');
    else {
      // A caixa anda o mesmo que o dedo, com uma folga de 1,5 px: um dedo parado treme, e o reflexo andaria quatro vezes isso.
      // Depois da última, a estante resiste.
      const play = touched ? 1.5 : 0;
      drag.held = u.clamp(drag.held, dx - play, dx + play);
      const to = drag.base - (drag.held - drag.skip) / drag.unit, end = items.length - 1;
      pos = to < 0 ? to * .3 : to > end ? end + (to - end) * .3 : to;
      wake();
      follow();
    }
  });
  // O dedo segura a estante onde ela está, também no meio de um movimento.
  function grab(dx, touch) {
    const box = center();
    if (still.matches || !box) return;
    X.stop(true); // a caixa que ainda se fechava é uma cópia, parada no meio da tela
    here();
    drop();
    speed = 0;
    touched = touch;
    drag.skip = drag.held = dx;
    drag.base = pos;
    lift();
    pose();
    drag.unit = box.offsetWidth * lens.x1 / 100;
  }
  function release(e) {
    // Ao capturar no corpo, o botão que estava debaixo do dedo perde sua captura implícita.
    if (e.type === 'lostpointercapture' && e.target !== body) return;
    if (!drag || drag.id !== e.pointerId) return;
    const { hist, on, base, skip, unit } = drag;
    const dx = e.clientX - drag.x;
    const ok = on && e.type === 'pointerup';
    const move = ok && Math.abs(dx) > Math.min(60, body.clientWidth * .14);
    drag = null;
    body.classList.remove('dragging');
    tug = parseFloat(body.style.getPropertyValue('--pull')) || 0;
    body.style.removeProperty('--pull');
    if (!on) return;
    const held = page < 0 && moving(); // a estante estava na mão, e volta ao CD mais perto se o gesto não passou nenhum
    if (!ok) return void (held && glide(Math.round(base)));
    // Um peteleco passa mais de um CD: quanto mais rápido, mais longe.
    const [[t0, d0], [t1, d1]] = [hist[0], hist[hist.length - 1]];
    const v = t1 > t0 && e.timeStamp - t1 < 90 ? (d1 - d0) / (t1 - t0) : 0; // px por ms, no fim do gesto
    const flick = Math.abs(v) > .35 && Math.sign(v) === Math.sign(dx) && Math.abs(dx) > 24;
    const dir = dx < 0 ? 1 : -1;
    if (page >= 0) {
      if (move || flick) turn(page + dir);
      tug = 0;
      return;
    }
    const far = Math.max(move ? 1 : 0, flick ? u.clamp(Math.floor(Math.abs(v) * 1.6), 1, 6) : 0, held ? Math.round(Math.abs(dx - skip) / unit) : 0);
    if (held) glide(Math.round(base) + dir * far, -v * 1000 / unit);
    else spin(dir * far);
  }
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) body.addEventListener(name, release);

  /* ---------- eventos ---------- */
  const refresh = u.debounce(() => {
    if (book.hidden) return;
    const top = $('#cd-print', body)?.scrollTop;
    const a = document.activeElement;
    const action = book.contains(a) && a.dataset.book;
    const pos = a.dataset.pos;
    reading = top ? { id: current?.ids[page - 1], top } : null;
    collect(last[kind], true);
    reading = null;
    if (a.isConnected) return;
    if (action === 'row') book.querySelector(`[data-pos="${pos}"]`)?.focus({ preventScroll: true });
    else if (action) focus(action);
  }, 180);
  for (const name of ['library', 'playlists', 'art']) V.on(name, refresh);
  V.on('like', () => current?.a.id === 'liked' && refresh());
  V.on('cd-print', key => {
    for (const face of body.querySelectorAll('.cd-face')) delete face.dataset.done; // o de um vizinho é refeito quando ele chegar ao centro
    if (!key || (current && key === V.rotulo.keyOf(V.rotulo.edition(current.a, !current.a.tracks)))) refresh();
  });
  V.on('lyrics', id => {
    if (page < 1 || id !== current?.ids[page - 1]) return;
    printed = {};
    refresh();
  });
  for (const name of ['track', 'state']) V.on(name, mark);
  F.encarte = { show, back, pick, enter, leave, arrive, clearReturn, find, menu, tempos: { SCENE, LOOSE, SHUT }, get open() { return !book.hidden && !!current; }, selected: () => !book.hidden && current ? V.rotulo.edition(current.a, !current.a.tracks) : null };
})();
