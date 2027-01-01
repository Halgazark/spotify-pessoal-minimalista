/* Trilha · views.js
 * Cada tela é uma função route → { title, html, mount(el) }.
 * Todo texto vindo dos arquivos passa por esc() (ou textContent).
 */
(() => {
  const V = window.V;
  const { u } = V;
  const { $, esc, icon } = u;
  const L = V.lib;
  const P = V.player;
  const UI = V.ui;
  const views = {};

  /* ---------- ajudantes ---------- */
  const S = () => UI.settings.sorts;
  const setSort = (key, val) => {
    S()[key] = val;
    V.store.setKv('sorts', S());
    UI.refresh();
  };
  UI.setSort = setSort;
  // A ordem de cada lista, com a de costume primeiro. No computador, os botões ficam lado a lado (chips); no celular,
  // onde ocupariam duas linhas, um só mostra a ordem de agora e abre as outras num menu (sortBtn).
  const SORTS = {
    albuns: [['added', 'Recentes'], ['title', 'A–Z'], ['artist', 'Artista'], ['year', 'Ano'], ['plays', 'Mais tocados']],
    artistas: [['name', 'A–Z'], ['plays', 'Mais tocados'], ['tracks', 'Mais músicas']],
    musicas: [['artist', 'Artista'], ['title', 'Título'], ['album', 'Álbum'], ['added', 'Adicionadas'], ['plays', 'Mais tocadas'], ['duration', 'Duração']],
  };
  const sortOf = (key) => (SORTS[key].find(([v]) => v === S()[key]) || SORTS[key][0])[0];
  const chips = (key) =>
    `<div class="chips sorts" role="group" aria-label="Ordenar">${SORTS[key]
      .map(([v, label]) => `<button class="chip" data-act="sort" data-key="${key}" data-val="${v}" aria-pressed="${v === sortOf(key)}">${esc(label)}</button>`)
      .join('')}</div>`;
  const sortBtn = (key) => {
    const label = SORTS[key].find(([v]) => v === sortOf(key))[1];
    return `<button class="btn sm sort-b" data-act="sort-menu" data-key="${key}" aria-haspopup="menu" aria-label="Ordenar: ${esc(label)}">${icon('sort')}${esc(label)}</button>`;
  };
  UI.sortItems = (key) => SORTS[key].map(([v, label]) => ({ label, icon: '', on: v === sortOf(key), run: () => setSort(key, v) }));
  const dur = (ids) => u.fmtLong(ids.reduce((s, id) => s + ((L.tracks.get(id) || {}).duration || 0), 0));
  const actions = (ctx, extra = '') =>
    `<div class="actions">${UI.playBtn('play big accent', ctx)}<button class="ib mode" data-act="shuffle-toggle" aria-label="Aleatório" aria-pressed="${P.shuffle}" title="Aleatório (S)">${icon('shuffle')}</button>${extra}<button class="ib" data-act="ctx-menu" data-ctx="${esc(ctx)}" aria-label="Mais opções">${icon('more')}</button></div>`;
  const hero = (o) =>
    `<header class="hero${o.cls ? ' ' + o.cls : ''}" style="--tint:${o.tint}${o.hue != null ? `;--h:${o.hue}` : ''}"><div class="h-art">${o.art}</div><div class="h-txt"><p class="kind">${esc(o.kind)}</p><h1>${esc(o.title)}</h1><p class="meta">${o.meta}</p></div></header>`;
  const notFound = () => ({ title: 'Não encontrado', html: `<div class="view"><h1 class="sr">Não encontrado</h1><div class="empty">${icon('info')}<h2>Isto não está mais na biblioteca</h2><button class="btn" data-go="inicio">Ir para o início</button></div></div>` });
  // Quantos cartões a grade de cada rota já mostrou. Ao redesenhar a mesma tela (uma foto que chegou,
  // uma importação, voltar pelo histórico), a grade volta com todos eles: com só os 120 primeiros, a
  // rolagem guardada passaria do fim e a tela pularia para cima.
  const gridShown = new WeakMap();
  // Grade que desenha aos poucos (120 por vez) conforme a rolagem chega ao fim.
  function lazyGrid(items, fn, cls = '') {
    const route = UI.route;
    const start = Math.min(items.length, Math.max(120, (route && gridShown.get(route)) || 0));
    const first = items.slice(0, start).map(fn).join('');
    return {
      html: `<div class="grid ${cls}">${first}</div>${items.length > start ? '<div class="sentinel" aria-hidden="true" style="height:1px"></div>' : ''}`,
      mount(el) {
        const s = el.querySelector('.sentinel');
        if (!s) return;
        const grid = s.previousElementSibling;
        let n = start;
        const io = new IntersectionObserver(
          (es) => {
            if (!es.some((e) => e.isIntersecting)) return;
            grid.insertAdjacentHTML('beforeend', items.slice(n, n + 120).map(fn).join(''));
            n += 120;
            if (route) gridShown.set(route, n);
            if (n >= items.length) (io.disconnect(), s.remove());
          },
          { root: $('#main'), rootMargin: '600px' }
        );
        io.observe(s);
      },
    };
  }
  const albumSorts = {
    added: (a, b) => b.added - a.added,
    title: (a, b) => u.cmp(a.title, b.title),
    artist: (a, b) => u.cmp(a.artist, b.artist) || (a.year || 0) - (b.year || 0),
    year: (a, b) => (b.year || 0) - (a.year || 0) || u.cmp(a.title, b.title),
    plays: (a, b) => b.plays - a.plays || b.lastPlayed - a.lastPlayed,
  };
  const liveAlbums = () => [...L.albums.values()];

  /* ---------- tela vazia e avisos ---------- */
  const emptyLibrary = () => `<div class="view"><div class="empty big">
      <span class="logo" aria-hidden="true"></span>
      <h1>Sua biblioteca está vazia</h1>
      <p>Adicione a pasta onde ficam seus MP3, FLAC e outros arquivos de música. Tudo fica neste aparelho: nada é enviado para a internet.</p>
      <div class="row" style="justify-content:center"><button class="btn primary" data-act="add-folder">${icon('folder')}Adicionar pasta</button><button class="btn" data-act="add-files">${icon('file')}Escolher arquivos</button></div>
      <p class="hint">${UI.FINE ? 'Ou arraste arquivos e pastas para esta janela. ' : ''}<button class="link" data-act="restore-demo">Ver músicas de exemplo</button></p>
    </div></div>`;
  function notes() {
    const st = L.stats();
    let h = '';
    if ([...L.tracks.values()].some((t) => t.src === 'demo'))
      h += `<div class="note acc">${icon('wave')}<p><strong>Estas são músicas de exemplo</strong>Foram compostas aqui mesmo, no seu aparelho, para você ver como tudo funciona. Quando você adicionar as suas, elas saem sozinhas.</p><div class="row"><button class="btn primary" data-act="add-folder">${icon('folder')}Adicionar pasta</button><button class="btn" data-act="add-files">Arquivos</button></div></div>`;
    if (st.unavailable)
      h += `<div class="note">${icon('info')}<p><strong>${u.plural(st.unavailable, 'música indisponível', 'músicas indisponíveis')}</strong>Foram adicionadas só para uma sessão. Adicione a mesma pasta de novo para ouvir; curtidas e playlists continuam guardadas.</p><button class="btn" data-act="add-folder">Adicionar pasta</button></div>`;
    return h + '<div id="perm-note" hidden></div>';
  }
  function permNote(el) {
    const box = el.querySelector('#perm-note');
    if (!box || !L.roots.size) return;
    L.needsPermission().then((roots) => {
      if (!roots.length || !box.isConnected) return;
      box.hidden = false;
      box.className = 'note acc';
      box.innerHTML = `${icon('folder')}<p><strong>Permita o acesso ${roots.length > 1 ? 'às suas pastas' : `à pasta “${esc(roots[0].name)}”`}</strong>O navegador pede de novo a cada sessão para a Trilha ler os arquivos vinculados.</p><button class="btn primary" data-act="grant">Permitir acesso</button>`;
    });
  }

  /* ---------- início ---------- */
  // Cada linha tem um tipo de coisa e um título que diz qual. Os atalhos do alto são botões, sem capa: no
  // computador, só os que não estão na barra lateral; no celular, os quatro (.start.phone), dois a dois.
  views.inicio = () => {
    const st = L.stats();
    if (!st.tracks) return { title: 'Início', html: emptyLibrary() };
    const start = (attrs, ic, label, phone) => `<button class="btn start${phone ? ' phone' : ''}" ${attrs}>${icon(ic)}${label}</button>`;
    const starts = [
      [...L.tracks.values()].some((t) => t.liked) && start('data-go="curtidas"', 'heartf', 'Curtidas', true),
      st.tracks >= 12 && start('data-go="mix"', 'wave', 'Mix do dia'),
      start('data-act="shuffle-all" aria-label="Tocar tudo no aleatório"', 'shuffle', '<span>Tocar tudo<span class="t-wide"> no aleatório</span></span>'),
      (L.history.length || (R.log && R.log.length)) && start(`data-go="retrospectiva" data-id="${retroYear()}"`, 'stats', 'Retrospectiva', true),
    ].filter(Boolean);
    const recent = L.recentSources(12);
    const seen = new Set(recent.filter((s) => s.type === 'album').map((s) => s.id));
    const albums = liveAlbums().filter((a) => !a.loose);
    const added = albums.slice().sort(albumSorts.added).slice(0, 14);
    const most = albums.filter((a) => a.plays > 0).sort(albumSorts.plays).slice(0, 14);
    const redis = albums.length >= 12 ? L.rediscover(12).filter((id) => !seen.has(id)) : [];
    const artists = [...L.artists.values()].sort((a, b) => b.plays - a.plays || b.tracks.length - a.tracks.length).slice(0, 14);
    const html = `<div class="view home">
      ${notes()}
      <div class="home-h"><h1>${u.greeting()}</h1><div class="starts">${starts.join('')}</div></div>
      ${UI.shelf('Continue ouvindo', recent.map(UI.sourceCard), '', 'mixed')}
      ${albums.length > 3 || !recent.length ? UI.shelf('Novos na coleção', added.map(UI.albumCard), 'albuns') : ''}
      ${most.length >= 3 ? UI.shelf('Mais tocados', most.map(UI.albumCard)) : ''}
      ${redis.length >= 4 ? UI.shelf('Redescubra', redis.map((id) => UI.albumCard(L.albums.get(id)))) : ''}
      ${artists.length > 1 || !albums.length ? UI.shelf('Seus artistas', artists.map(UI.artistCard), 'artistas') : ''}
    </div>`;
    return { title: 'Início', bar: u.greeting(), html, mount: permNote };
  };

  /* ---------- busca ---------- */
  views.busca = () => ({
    title: 'Buscar',
    html: `<div class="view"><h1 class="sr">Buscar</h1><label class="search mobile-search">${icon('search')}<input id="q2" type="search" placeholder="O que você quer ouvir?" autocomplete="off" spellcheck="false" aria-label="Buscar na sua biblioteca" value="${esc(UI.q)}"></label><div id="results"></div></div>`,
    mount(el) {
      const q2 = el.querySelector('#q2');
      q2.addEventListener('input', () => UI.setQuery(q2.value));
      UI.renderResults();
      if (UI.mobile.matches && UI.focusSearch) {
        UI.focusSearch = false;
        q2.focus();
      }
    },
  });
  const genreTile = (g, kind) => `<button class="genre" style="--h:${u.hueOf(g.name)}" data-go="${kind}" data-id="${esc(g.id)}" aria-label="${esc(`${g.name}, ${u.plural(g.tracks.length, 'música', 'músicas')}`)}">${icon('wave')}<span>${esc(g.name)}</span><i>${u.num(g.tracks.length)}</i></button>`;
  UI.renderResults = () => {
    const box = $('#results');
    if (!box) return;
    for (const l of [...UI.lists]) if (box.contains(l.el)) l.destroy();
    UI.exportFn = null;
    const r = L.search(UI.q);
    UI.searchIds = r ? r.tracks : [];
    if (!r) {
      const genres = [...L.genres.values()].sort((a, b) => b.tracks.length - a.tracks.length).slice(0, 24);
      const decades = [...L.decades.values()].sort((a, b) => b.id - a.id);
      box.innerHTML = L.tracks.size
        ? `${genres.length ? `<section><div class="sec-h"><h2>Navegue por gênero</h2></div><div class="grid genres">${genres.map((g) => genreTile(g, 'genero')).join('')}</div></section>` : ''}
           ${decades.length ? `<section style="margin-top:28px"><div class="sec-h"><h2>Por década</h2></div><div class="grid genres">${decades.map((d) => genreTile(d, 'decada')).join('')}</div></section>` : ''}
           ${!genres.length && !decades.length ? `<div class="empty">${icon('search')}<h2>Busque por música, artista ou álbum</h2><p>A busca ignora acentos: “cancao” encontra “Canção”.</p></div>` : ''}`
        : `<div class="empty">${icon('search')}<h2>Nada para buscar ainda</h2><p>Adicione suas músicas primeiro.</p><button class="btn primary" data-act="add-folder">Adicionar pasta</button></div>`;
      return;
    }
    if (!r.tracks.length && !r.albums.length && !r.artists.length && !r.playlists.length) {
      box.innerHTML = `<div class="empty">${icon('search')}<h2>Nada encontrado para “${esc(UI.q)}”</h2><p>Confira a grafia ou tente menos palavras.</p></div>`;
      return;
    }
    let best = '';
    if (r.top) {
      const it = r.top.item;
      const [kind, title, sub, art, go, ctx] =
        r.top.type === 'artist'
          ? ['Artista', it.name, u.plural(it.tracks.length, 'música', 'músicas'), UI.cover(it.cover, { cls: 'round', hue: u.hueOf(it.name), fb: it.cover0 }), 'artista', 'artist:' + it.id]
          : r.top.type === 'album'
            ? ['Álbum', it.title, it.artist, UI.cover(it.cover, { hue: u.hueOf(it.title), fb: it.cover0 }), 'album', 'album:' + it.id]
            : r.top.type === 'playlist'
              ? ['Playlist', it.name, u.plural(L.playlistTracks(it).length, 'música', 'músicas'), UI.mosaic(L.playlistCovers(it), u.hueOf(it.name)), 'playlist', 'playlist:' + it.id]
              : ['Música', it.title, L.artistName(it), UI.cover(L.coverOf(it), { hue: u.hueOf(it.album), fb: it.cover }), null, null];
      best = `<div class="best"><div class="art">${art}</div><div><button class="nm c-link" ${go ? `data-go="${go}" data-id="${esc(it.id)}"` : `data-act="play-track" data-id="${esc(it.id)}"`}>${esc(title)}</button><p class="muted">${esc(kind)} · ${esc(sub)}</p></div>${ctx ? UI.playBtn('fab', ctx, title) : `<button class="fab" data-act="play-track" data-id="${esc(it.id)}" aria-label="Tocar ${esc(title)}">${icon('play')}</button>`}</div>`;
    }
    const albums = r.albums.slice(0, 12).map((id) => L.albums.get(id));
    const artists = r.artists.slice(0, 12).map((id) => L.artists.get(id));
    const playlists = r.playlists.slice(0, 12).map((id) => L.playlists.get(id));
    box.innerHTML = `${r.tracks.length || best ? `<div class="s-top">${best ? `<section><div class="sec-h"><h2>Melhor resultado</h2></div>${best}</section>` : ''}${r.tracks.length ? `<section><div class="sec-h"><h2>Músicas</h2>${r.tracks.length > 5 ? `<span class="muted">${u.num(r.tracks.length)}</span>` : ''}</div><div id="s-songs"></div></section>` : ''}</div>` : ''}
      ${playlists.length ? `<div style="margin-top:28px">${UI.shelf('Playlists', playlists.map(UI.playlistCard))}</div>` : ''}
      ${artists.length ? `<div style="margin-top:28px">${UI.shelf('Artistas', artists.map(UI.artistCard))}</div>` : ''}
      ${albums.length ? `<div style="margin-top:28px">${UI.shelf('Álbuns', albums.map(UI.albumCard))}</div>` : ''}
      ${r.tracks.length > 5 ? `<section style="margin-top:28px"><div class="sec-h"><h2>Mais músicas</h2></div><div id="s-more"></div></section>` : ''}`;
    const src = { type: 'search', id: UI.q, name: `“${UI.q}”` };
    const s1 = box.querySelector('#s-songs');
    if (s1) UI.mountList(s1, { ids: r.tracks, items: r.tracks.slice(0, 5).map((id, i) => ({ id, i })), src, thumbs: true, header: false, label: 'Músicas encontradas' });
    const s2 = box.querySelector('#s-more');
    if (s2) UI.mountList(s2, { ids: r.tracks, items: r.tracks.slice(5).map((id, k) => ({ id, i: k + 5 })), src, thumbs: true, album: true, label: 'Mais músicas encontradas' });
    UI.exportFn = () => ({ sel: '#results', rows: r.tracks.map((id) => L.tracks.get(id)).map((t) => ({ Título: t.title, Artista: L.artistName(t), Álbum: t.album || '', Duração: u.fmtTime(t.duration) })) });
  };
  const renderSoon = u.debounce(() => UI.renderResults(), 120);
  UI.setQuery = (q) => {
    UI.q = q;
    const top = $('#q');
    if (top.value !== q) top.value = q;
    if (!UI.route || UI.route.v !== 'busca') UI.go('busca', { silent: true });
    else renderSoon();
  };

  /* ---------- biblioteca (celular) ---------- */
  views.biblioteca = () => {
    const st = L.stats();
    // Os mesmos botões do alto do Início, com a conta de cada um. As playlists já aparecem embaixo, uma a uma.
    const item = (go, ic, name, n) => `<button class="btn start phone" data-go="${go}">${icon(ic)}<span>${name}</span>${n == null ? '' : `<i>${u.num(n)}</i>`}</button>`;
    const pls = [...L.playlists.values()].sort((a, b) => b.updated - a.updated);
    return {
      title: 'Biblioteca',
      html: `<div class="view"><h1 class="${UI.cdPage && !UI.mobile.matches ? '' : 'sr'}">Biblioteca</h1>
        <div class="starts lib">${item('curtidas', 'heartf', 'Curtidas', UI.likedIds().length)}${item('albuns', 'album', 'Álbuns', st.albums)}${item('artistas', 'artist', 'Artistas', st.artists)}${item('musicas', 'note', 'Músicas', st.tracks)}${item('retrospectiva', 'stats', 'Retrospectiva')}</div>
        <section><div class="sec-h"><h2>Suas playlists</h2></div><div class="lib-list"><div class="lib-item"><div class="art acc">${icon('plus')}</div><div><button class="nm c-link stretch" data-act="new-playlist">Nova playlist</button><p class="sb">Junte músicas do seu jeito</p></div></div>${pls.map((p) => `<div class="lib-item"><div class="art">${UI.mosaic(L.playlistCovers(p), u.hueOf(p.name))}</div><div><button class="nm c-link stretch" data-go="playlist" data-id="${esc(p.id)}">${esc(p.name)}</button><p class="sb">${esc(u.plural(L.playlistTracks(p).length, 'música', 'músicas'))}</p></div></div>`).join('')}</div></section>
      </div>`,
    };
  };

  /* ---------- álbuns ---------- */
  views.albuns = () => {
    const list = liveAlbums().filter((a) => !a.loose).sort(albumSorts[sortOf('albuns')]); // "Faixas avulsas" não são um álbum
    if (!list.length) {
      const text = L.tracks.size ? 'As suas músicas não dizem de que álbum são. Todas estão em Músicas.' : 'Adicione suas músicas e os álbuns aparecem aqui, com capa e tudo.';
      return { title: 'Álbuns', html: `<div class="view">${pageH('Álbuns', '')}${emptyBlock('album', 'Nenhum álbum ainda', text)}</div>` };
    }
    const g = lazyGrid(list, UI.albumCard);
    UI.exportFn = () => ({ sel: '#view', rows: list.map((a) => ({ Álbum: a.title, Artista: a.artist, Ano: a.year || '', Músicas: a.tracks.length, Duração: u.fmtLong(a.duration) })) });
    return {
      title: 'Álbuns',
      html: `<div class="view">${pageH('Álbuns', u.plural(list.length, 'álbum', 'álbuns'), sortBtn('albuns'))}${chips('albuns')}${g.html}</div>`,
      mount: g.mount,
    };
  };
  const pageH = (title, sub, right = '') => `<div class="page-h"><div><h1>${esc(title)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}</div>${right}</div>`;
  const emptyBlock = (ic, title, text, btn = true) => `<div class="empty">${icon(ic)}<h2>${esc(title)}</h2><p>${esc(text)}</p>${btn ? `<button class="btn primary" data-act="add-folder">Adicionar pasta</button>` : ''}</div>`;

  views.album = (r) => {
    const a = L.album(r.id);
    if (!a) return notFound();
    // Cada nome do álbum ("A, B") leva à página do artista; "Mais de" fica com o primeiro.
    const links = a.artists.map((n) => {
      const id = UI.artistId(n);
      return id ? `<button data-go="artista" data-id="${id}">${esc(n)}</button>` : `<span>${esc(n)}</span>`;
    });
    const arId = a.artists.length ? UI.artistId(a.artists[0]) : null;
    const items = [];
    let disc = null;
    a.tracks.forEach((id, i) => {
      const t = L.tracks.get(id);
      if (a.discs > 1 && (t.disc || 1) !== disc) items.push({ disc: (disc = t.disc || 1) });
      items.push({ id, i });
    });
    const others = arId ? L.artists.get(arId).albums.filter((x) => x !== a.id).map((x) => L.albums.get(x)) : [];
    const meta = [
      !links.length ? `<span>${esc(a.artist)}</span>` : links.length === 1 ? links[0] : `<span>${links.join(', ')}</span>`,
      a.year ? `<span>${a.year}</span>` : '',
      `<span>${u.plural(a.tracks.length, 'música', 'músicas')}, ${u.fmtLong(a.duration)}</span>`,
      a.quality ? `<span class="muted q">${esc(a.quality)}</span>` : '',
    ].filter(Boolean).join('');
    return {
      title: a.title,
      html: `<div class="view">${hero({ tint: UI.tintOf(a.cover, a.title), art: UI.cover(a.cover, { full: true, hue: u.hueOf(a.title), alt: `Capa de ${a.title}`, fb: a.cover0 }), kind: a.loose ? 'Faixas sem álbum' : 'Álbum', title: a.title, meta })}
        ${actions('album:' + a.id)}
        <div id="tracklist"></div>
        ${others.length ? UI.shelf(`Mais de ${L.artists.get(arId).name}`, others.map(UI.albumCard)) : ''}</div>`,
      mount(el) {
        const l = UI.mountList(el.querySelector('#tracklist'), { ids: a.tracks, items, src: { type: 'album', id: a.id, name: a.title }, numbers: 'track', label: `Músicas de ${a.title}` });
        UI.exportFn = () => ({ sel: '#tracklist', rows: l.exportRows() });
      },
    };
  };

  /* ---------- artistas ---------- */
  views.artistas = () => {
    const fns = { name: (a, b) => u.cmp(a.name, b.name), plays: (a, b) => b.plays - a.plays || u.cmp(a.name, b.name), tracks: (a, b) => b.tracks.length - a.tracks.length };
    const list = [...L.artists.values()].sort(fns[sortOf('artistas')]);
    if (!list.length) return { title: 'Artistas', html: `<div class="view">${pageH('Artistas', '')}${emptyBlock('artist', 'Nenhum artista ainda', 'Os artistas aparecem conforme você adiciona músicas.')}</div>` };
    const g = lazyGrid(list, UI.artistCard);
    UI.exportFn = () => ({ sel: '#view', rows: list.map((r) => ({ Artista: r.name, Álbuns: r.albums.length, Músicas: r.tracks.length, Plays: r.plays })) });
    // Enquanto a pessoa não decidiu, oferece a busca de fotos (artwork.js): sem foto, o artista mostra
    // a capa de um álbum dele.
    const offer = V.art.offer()
      ? `<div class="note acc" id="art-offer">${icon('image')}<p><strong>Quer fotos dos artistas?</strong>A Trilha busca no Deezer as fotos e as capas que faltam. Vão para a internet só os nomes de artistas, álbuns e músicas.</p><div class="row"><button class="btn primary" data-act="art-yes">Buscar fotos</button><button class="btn" data-act="art-no">Agora não</button></div></div>`
      : '';
    return {
      title: 'Artistas',
      html: `<div class="view">${pageH('Artistas', u.plural(list.length, 'artista', 'artistas'), sortBtn('artistas'))}${offer}${chips('artistas')}${g.html}</div>`,
      mount: g.mount,
    };
  };
  views.artista = (r) => {
    const ar = L.artists.get(r.id);
    if (!ar) return notFound();
    const ids = UI.artistTracks(ar);
    const expanded = !!r.all;
    const n = expanded ? ids.length : Math.min(5, ids.length);
    const albums = ar.albums.map((x) => L.albums.get(x));
    const appears = ar.appears.map((x) => L.albums.get(x)).filter(Boolean);
    const meta = [albums.length ? `<span>${u.plural(albums.length, 'álbum', 'álbuns')}</span>` : '', `<span>${u.plural(ar.tracks.length, 'música', 'músicas')}</span>`, ar.plays ? `<span class="muted">${u.plural(ar.plays, 'play', 'plays')}</span>` : ''].filter(Boolean).join('');
    return {
      title: ar.name,
      html: `<div class="view">${hero({ tint: UI.tintOf(ar.cover, ar.name), art: UI.cover(ar.cover, { cls: 'round', full: true, hue: u.hueOf(ar.name), fb: ar.cover0 }), kind: 'Artista', title: ar.name, meta })}
        ${actions('artist:' + ar.id)}
        <section><div class="sec-h"><h2>${ids.some((id) => L.tracks.get(id).plays) ? 'Populares' : 'Músicas'}</h2></div><div id="tracklist"></div>${ids.length > 5 ? `<button class="btn ghost sm" data-act="artist-all" style="margin-top:8px">${expanded ? 'Mostrar menos' : `Ver todas (${u.num(ids.length)})`}</button>` : ''}</section>
        ${albums.length ? `<section><div class="sec-h"><h2>Álbuns</h2></div><div class="grid">${albums.map(UI.albumCard).join('')}</div></section>` : ''}
        ${appears.length ? `<section><div class="sec-h"><h2>Aparece em</h2></div><div class="grid">${appears.map(UI.albumCard).join('')}</div></section>` : ''}</div>`,
      mount(el) {
        const l = UI.mountList(el.querySelector('#tracklist'), { ids, items: ids.slice(0, n).map((id, i) => ({ id, i })), src: { type: 'artist', id: ar.id, name: ar.name }, thumbs: true, album: true, header: false, label: `Músicas de ${ar.name}` });
        UI.exportFn = () => ({ sel: '#tracklist', rows: l.exportRows() });
      },
    };
  };

  /* ---------- músicas e curtidas ---------- */
  views.musicas = () => {
    const ids = L.sorted([...L.tracks.keys()], sortOf('musicas'));
    if (!ids.length) return { title: 'Músicas', html: `<div class="view">${pageH('Músicas', '')}${emptyBlock('note', 'Nenhuma música ainda', 'Adicione uma pasta, e as músicas dela aparecem aqui.')}</div>` };
    return {
      title: 'Músicas',
      html: `<div class="view">${pageH('Músicas', `${u.plural(ids.length, 'música', 'músicas')} · ${dur(ids)}`, sortBtn('musicas') + actions('songs'))}
        ${chips('musicas')}
        <div id="tracklist"></div></div>`,
      mount(el) {
        const l = UI.mountList(el.querySelector('#tracklist'), { ids, src: { type: 'songs', id: 'songs', name: 'Músicas' }, thumbs: true, album: true, label: 'Todas as músicas' });
        UI.exportFn = () => ({ sel: '#tracklist', rows: l.exportRows() });
      },
    };
  };
  views.curtidas = () => {
    const ids = UI.likedIds();
    const meta = `<span>${u.plural(ids.length, 'música', 'músicas')}${ids.length ? ', ' + dur(ids) : ''}</span>`;
    return {
      title: 'Curtidas',
      html: `<div class="view">${hero({ tint: 'var(--accent)', art: `<div class="liked-art">${icon('heartf')}</div>`, kind: 'Coleção', title: 'Curtidas', meta })}
        ${ids.length ? actions('liked') + '<div id="tracklist"></div>' : `<div class="empty">${icon('heart')}<h2>As músicas que você curtir aparecem aqui</h2><p>Toque no coração ao lado de qualquer música, ou aperte L enquanto ela toca.</p></div>`}</div>`,
      mount(el) {
        const box = el.querySelector('#tracklist');
        if (!box) return;
        const l = UI.mountList(box, { ids, src: { type: 'liked', id: 'liked', name: 'Curtidas' }, thumbs: true, album: true, label: 'Músicas curtidas' });
        UI.exportFn = () => ({ sel: '#tracklist', rows: l.exportRows() });
      },
    };
  };

  /* ---------- playlists ---------- */
  views.playlists = () => {
    const pls = [...L.playlists.values()].sort((a, b) => b.updated - a.updated);
    const liked = UI.likedIds();
    const likedCard = UI.card({ go: 'curtidas', title: 'Curtidas', sub: esc(u.plural(liked.length, 'música', 'músicas')), art: `<div class="liked-art">${icon('heartf')}</div>`, ctx: liked.length ? 'liked' : null });
    const newCard = `<div class="card new-card"><div class="art">${icon('plus')}</div><button class="c-link c-t" data-act="new-playlist">Nova playlist</button><p class="c-s">Junte músicas do seu jeito</p></div>`;
    return {
      title: 'Playlists',
      html: `<div class="view">${pageH('Playlists', u.plural(pls.length, 'playlist', 'playlists'))}<div class="grid">${likedCard}${pls.map(UI.playlistCard).join('')}${newCard}</div></div>`,
    };
  };
  views.playlist = (r) => {
    const p = L.playlists.get(r.id);
    if (!p) return notFound();
    const items = [];
    let i = 0;
    p.ids.forEach((id, pi) => L.tracks.has(id) && items.push({ id, i: i++, pi }));
    const ids = items.map((it) => it.id);
    const missing = p.ids.length - ids.length;
    const add = `<button class="btn" data-act="pl-add" data-id="${esc(p.id)}" aria-label="Adicionar músicas">${icon('plus')}<span class="t-wide">Adicionar músicas</span><span class="t-slim">Adicionar</span></button>`;
    const edit = ids.length > 1 ? `<button class="ib pl-ed" data-act="pl-edit" data-id="${esc(p.id)}" aria-label="Editar playlist" title="Editar: nome, ordem e o que sai">${icon('edit')}</button>` : '';
    // Arrastar a linha é do mouse; no toque, a ordem muda na tela de montar, pela alça de cada música.
    const hint = UI.FINE ? '<p class="hint pl-hint">Arraste para mudar a ordem. Com Ctrl ou Shift, um clique seleciona várias.</p>' : `<button class="btn sm pl-hint" data-act="pl-edit" data-id="${esc(p.id)}">${icon('grip')}Mudar a ordem</button>`;
    const meta = [`<span>${u.plural(ids.length, 'música', 'músicas')}${ids.length ? ', ' + dur(ids) : ''}</span>`, missing ? `<span class="muted">${u.plural(missing, 'indisponível', 'indisponíveis')}</span>` : ''].join('');
    return {
      title: p.name,
      html: `<div class="view">${hero({ tint: UI.tintOf(L.playlistCovers(p)[0], p.name), art: UI.mosaic(L.playlistCovers(p), u.hueOf(p.name)), kind: 'Playlist', title: p.name, meta })}
        ${ids.length ? actions('playlist:' + p.id, add + edit) + `<div id="tracklist"></div>${ids.length > 1 ? hint : ''}` : `<div class="empty">${icon('list')}<h2>Esta playlist está vazia</h2><p>Procure músicas, álbuns e artistas da sua biblioteca, ou comece pelas sugestões.</p><div class="row" style="justify-content:center"><button class="btn primary" data-act="pl-add" data-id="${esc(p.id)}">${icon('plus')}Adicionar músicas</button><button class="ib" data-act="ctx-menu" data-ctx="playlist:${esc(p.id)}" aria-label="Mais opções">${icon('more')}</button></div></div>`}
        ${V.montar.sugHTML(p, r)}</div>`,
      mount(el) {
        const box = el.querySelector('#tracklist');
        if (!box) return;
        const l = UI.mountList(box, { ids, items, src: { type: 'playlist', id: p.id, name: p.name }, thumbs: true, album: true, playlist: p.id, label: `Músicas de ${p.name}` });
        UI.exportFn = () => ({ sel: '#tracklist', rows: l.exportRows() });
      },
    };
  };

  /* ---------- gênero, década e mix ---------- */
  function groupView(kind, g, ctx, label) {
    const ids = L.sorted(g.tracks, 'artist');
    const albums = [...new Set(ids.map((id) => L.albumOf.get(id)))].map((id) => L.albums.get(id)).filter((a) => a && !a.loose);
    const hue = u.hueOf(g.name); // a mesma cor em Buscar e no Início
    return {
      title: g.name,
      html: `<div class="view">${hero({ cls: 'genre-h', hue, tint: `hsl(${hue} 50% 45%)`, art: `<div class="mix-art" style="--h:${hue}">${icon('note')}</div>`, kind: label, title: g.name, meta: `<span>${u.plural(ids.length, 'música', 'músicas')}, ${dur(ids)}</span>${albums.length ? `<span>${u.plural(albums.length, 'álbum', 'álbuns')}</span>` : ''}` })}
        ${actions(ctx)}
        ${albums.length > 1 ? UI.shelf('Álbuns', albums.slice(0, 20).map(UI.albumCard)) : ''}
        <div id="tracklist"></div></div>`,
      mount(el) {
        const l = UI.mountList(el.querySelector('#tracklist'), { ids, src: { type: kind === 'genero' ? 'genre' : 'decade', id: g.id, name: g.name }, thumbs: true, album: true, label: `Músicas de ${g.name}` });
        UI.exportFn = () => ({ sel: '#tracklist', rows: l.exportRows() });
      },
    };
  }
  views.genero = (r) => {
    const g = L.genres.get(r.id);
    return g ? groupView('genero', g, 'genre:' + g.id, 'Gênero') : notFound();
  };
  views.decada = (r) => {
    const d = L.decades.get(+r.id);
    return d ? groupView('decada', d, 'decade:' + d.id, 'Década') : notFound();
  };
  views.mix = () => {
    const ids = L.dailyMix();
    return {
      title: 'Mix do dia',
      html: `<div class="view">${hero({ tint: 'var(--accent)', art: `<div class="mix-art">${icon('wave')}</div>`, kind: 'Feito para hoje', title: 'Mix do dia', meta: `<span>${u.plural(ids.length, 'música', 'músicas')}, ${dur(ids)}</span><span class="muted">muda todo dia</span>` })}
        ${ids.length ? actions('mix') + '<div id="tracklist"></div>' : emptyBlock('wave', 'Ainda não há músicas suficientes', 'O mix aparece quando a biblioteca tem pelo menos algumas músicas.')}</div>`,
      mount(el) {
        const box = el.querySelector('#tracklist');
        if (!box) return;
        const l = UI.mountList(box, { ids, src: { type: 'mix', id: 'mix', name: 'Mix do dia' }, thumbs: true, album: true, label: 'Mix do dia' });
        UI.exportFn = () => ({ sel: '#tracklist', rows: l.exportRows() });
      },
    };
  };

  /* ---------- retrospectiva ---------- */
  // As contas ficam em retro.js (V.retro); aqui só o desenho. Os gráficos seguem docs/DESIGN.md:
  // colunas de no máximo 24 px, pico em --coral, o resto em --viz-soft, só o pico com número,
  // dica no mouse, no toque e no teclado, e uma tabela equivalente em cada gráfico.
  const R = V.retro;
  let retroSel = null; // período escolhido nesta sessão: '2026', '30d' ou 'all'
  let retroShown = null; // { id, ids }: a seleção "mais ouvidas" que está desenhada na tela
  const vizOn = new Set(); // gráficos que a pessoa preferiu ver como tabela
  const MONTH_L = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const WEEK = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
  const WEEK_S = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const WEEK_PL = ['aos domingos', 'às segundas-feiras', 'às terças-feiras', 'às quartas-feiras', 'às quintas-feiras', 'às sextas-feiras', 'aos sábados'];
  const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
  const bigNum = (n) => (n >= 10000 ? compact.format(n) : u.num(n));
  // Os dias vêm de R.dayNum (dias desde 1970 no calendário local): lidos em UTC, voltam à data certa.
  const dayDate = (d) => new Date(d * 864e5);
  const dayOf = (D) => (D.getUTCDate() === 1 ? '1º' : String(D.getUTCDate()));
  const dayText = (d, year) => {
    const D = dayDate(d);
    return `${dayOf(D)} de ${MONTH_L[D.getUTCMonth()]}${year ? ' de ' + D.getUTCFullYear() : ''}`;
  };
  function rangeText(a, b, year) {
    const A = dayDate(a);
    const B = dayDate(b);
    const sameY = A.getUTCFullYear() === B.getUTCFullYear();
    if (sameY && A.getUTCMonth() === B.getUTCMonth()) return `de ${dayOf(A)} a ${dayText(b, year)}`;
    return `de ${dayText(a, year || !sameY)} a ${dayText(b, year || !sameY)}`;
  }
  const hourPhrase = (h) => (h === 0 ? 'por volta da meia-noite' : h === 12 ? 'por volta do meio-dia' : h === 1 ? 'por volta da 1h' : `por volta das ${h}h`);
  // "37 h", "2 h 15 min" ou "45 min", com a leitura por extenso para leitores de tela.
  function bigTime(secs) {
    const mins = Math.max(1, Math.round(secs / 60));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    const sm = (x) => `<small>${x}</small>`;
    let vis;
    let said;
    if (h >= 10) {
      const H = Math.round(secs / 3600);
      vis = `${bigNum(H)}${sm(' h')}`;
      said = u.plural(H, 'hora', 'horas');
    } else if (h) {
      vis = `${h}${sm(' h')}${m ? ` ${m}${sm(' min')}` : ''}`;
      said = u.plural(h, 'hora', 'horas') + (m ? ' e ' + u.plural(m, 'minuto', 'minutos') : '');
    } else {
      vis = `${m}${sm(' min')}`;
      said = u.plural(m, 'minuto', 'minutos');
    }
    return `<span aria-hidden="true">${vis}</span><span class="sr">${said}</span>`;
  }
  // Topo do eixo: o dobro do menor passo "redondo" (1; 1,5; 2; 2,5; 3; 4; 5; 6; 7,5; 8 × 10ⁿ, sempre inteiro)
  // que cobre metade do máximo. As marcas ficam em 0, no passo e no topo (ex.: 0, 15, 30 para um pico de 25).
  function niceTop(max) {
    const half = Math.max(1, max / 2);
    const p = Math.pow(10, Math.floor(Math.log10(half)));
    for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10]) if (m * p >= half && Number.isInteger(m * p)) return m * p * 2;
    return 20 * p;
  }

  // Gráfico de colunas. o: { k, title, cap, vals[], labels[] (eixo; '' não mostra), names[] (nome completo),
  // subs[] (segunda linha da dica), head[] (cabeçalho da tabela), extra[] (colunas a mais), h3 (mostra o título) }
  function columns(o) {
    const n = o.vals.length;
    const max = Math.max(...o.vals);
    const top = niceTop(max);
    const pk = o.vals.indexOf(max);
    const asTable = vizOn.has(o.k);
    const pct = (v) => ((v / top) * 100).toFixed(2) + '%';
    const unit = (v) => u.plural(v, 'música', 'músicas');
    const cols = o.vals
      .map(
        (v, i) =>
          `<div class="viz-col${i === pk ? ' pk' : ''}" role="img" tabindex="${i === pk ? 0 : -1}" aria-label="${esc(`${o.names[i]}: ${unit(v)}`)}" data-tip="${esc(unit(v))}" data-sub="${esc(o.subs[i])}"><i style="height:${v ? `max(2px, ${pct(v)})` : '0'}"></i>${i === pk ? `<b class="viz-val" style="bottom:calc(${pct(v)} + 6px)">${u.num(v)}</b>` : ''}</div>`
      )
      .join('');
    const ticks = [0, top / 2, top].map((t, j) => `<span${j ? '' : ' class="base"'} style="bottom:${(t / top) * 100}%"><em>${u.num(t)}</em></span>`).join('');
    const rows = o.vals.map((v, i) => `<tr><th scope="row">${esc(o.names[i])}</th><td>${u.num(v)}</td>${(o.extra ? o.extra[i] : []).map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
    const label = asTable ? 'Ver como gráfico' : 'Ver como tabela';
    return `<figure class="viz" data-k="${esc(o.k)}">
      <figcaption class="viz-h"><div>${o.h3 ? `<h3>${esc(o.title)}</h3>` : ''}<p class="viz-cap">${esc(o.cap)}</p></div><button class="ib sm" data-act="viz-table" aria-pressed="${asTable}" aria-label="${label}" title="${label}">${icon(asTable ? 'stats' : 'list')}</button></figcaption>
      <div class="viz-plot"${asTable ? ' hidden' : ''}><div class="viz-area"><div class="viz-gl" aria-hidden="true">${ticks}</div><div class="viz-cols" role="group" aria-label="${esc(o.title)}" style="--n:${n}">${cols}</div><div class="viz-tip" hidden></div></div><div class="viz-x" aria-hidden="true" style="--n:${n}">${o.labels.map((l) => `<span>${esc(l)}</span>`).join('')}</div></div>
      <div class="viz-tw" role="region" tabindex="0" aria-label="${esc('Tabela: ' + o.title)}"${asTable ? '' : ' hidden'}><table class="viz-table"><thead><tr>${o.head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
    </figure>`;
  }
  // Dica de cada coluna: mouse (some ao sair), toque (fica até o próximo toque) e teclado (setas, Home, End).
  function mountViz(root) {
    for (const area of root.querySelectorAll('.viz-area')) {
      const tip = area.querySelector('.viz-tip');
      const box = area.querySelector('.viz-cols');
      const cols = [...box.children];
      let hot = null;
      const show = (c) => {
        if (hot) hot.classList.remove('hot');
        hot = c;
        c.classList.add('hot');
        const b = document.createElement('b');
        b.textContent = c.dataset.tip;
        const s = document.createElement('span');
        s.textContent = c.dataset.sub;
        tip.replaceChildren(b, s);
        tip.hidden = false;
        const w = tip.offsetWidth;
        const x = c.offsetLeft + c.offsetWidth / 2 - w / 2;
        tip.style.left = Math.round(Math.max(-30, Math.min(area.clientWidth - w + 4, x))) + 'px';
        tip.style.bottom = c.firstElementChild.offsetHeight + 12 + 'px';
      };
      const hide = () => {
        if (hot) hot.classList.remove('hot');
        hot = null;
        tip.hidden = true;
      };
      box.addEventListener('pointerover', (e) => {
        const c = e.target.closest('.viz-col');
        if (c && c !== hot) show(c);
      });
      box.addEventListener('pointerleave', (e) => e.pointerType === 'mouse' && hide());
      box.addEventListener('pointerdown', (e) => {
        const c = e.pointerType !== 'mouse' && e.target.closest('.viz-col');
        if (!c) return;
        show(c);
        setTimeout(() => document.addEventListener('pointerdown', (ev) => !box.contains(ev.target) && hide(), { capture: true, once: true }));
      });
      box.addEventListener('focusin', (e) => {
        const c = e.target.closest('.viz-col');
        if (c) show(c);
      });
      box.addEventListener('focusout', (e) => !box.contains(e.relatedTarget) && hide());
      box.addEventListener('keydown', (e) => {
        const i = cols.indexOf(document.activeElement);
        let j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: cols.length - 1 }[e.key];
        if (i < 0 || j == null) return;
        e.preventDefault(); // o atalho global de ← → (avançar a música) respeita isto
        j = Math.max(0, Math.min(cols.length - 1, j));
        cols[i].tabIndex = -1;
        cols[j].tabIndex = 0;
        cols[j].focus();
      });
    }
  }
  UI.vizTable = (btn) => {
    const f = btn.closest('.viz');
    const on = btn.getAttribute('aria-pressed') !== 'true';
    if (on) vizOn.add(f.dataset.k);
    else vizOn.delete(f.dataset.k);
    const label = on ? 'Ver como gráfico' : 'Ver como tabela';
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', label);
    btn.title = label;
    btn.innerHTML = icon(on ? 'stats' : 'list');
    f.querySelector('.viz-plot').hidden = on;
    f.querySelector('.viz-tw').hidden = !on;
  };

  function retroEmpty() {
    const st = L.stats();
    const btn = !st.tracks
      ? `<button class="btn primary" data-act="add-folder">${icon('folder')}Adicionar pasta</button>`
      : st.tracks >= 12
        ? `<button class="btn primary" data-act="play" data-ctx="mix">${icon('play')}Tocar o Mix do dia</button>`
        : `<button class="btn primary" data-act="shuffle-all">${icon('shuffle')}Tocar tudo no aleatório</button>`;
    return `<div class="empty">${icon('stats')}<h2>Sua retrospectiva começa agora</h2><p>Cada música que você ouvir entra aqui: as mais ouvidas, os artistas favoritos, os horários e as sequências de dias. As contas são feitas aqui, no seu aparelho.</p>${btn}</div>`;
  }
  function retroHTML(s) {
    const ctx = 'retro:' + s.id;
    const many = s.kind === 'all'; // vários anos: as datas levam o ano
    const playable = s.top.some((x) => x.id);
    const kicker = s.kind === 'days' ? 'Nos últimos 30 dias você ouviu' : many ? `Desde ${new Date(R.log[0].at).getFullYear()} você ouviu` : `Em ${s.year} você ouviu`;
    const days = s.secs / 86400;
    const line = s.secs >= 3600 ? `${u.num(Math.round(s.secs / 60))} minutos de música${days >= 1 ? `, o equivalente a ${days < 2 ? 'um dia inteiro' : `${Math.floor(days)} dias`} sem parar` : ''}.` : '';
    const hero = `<section class="r-hero" aria-label="Resumo"><p class="r-kicker">${esc(kicker)}</p><p class="r-big">${bigTime(s.secs)}</p>${line ? `<p class="r-line">${esc(line)}</p>` : ''}${
      playable ? `<div class="row"><button class="btn primary" data-act="play" data-ctx="${esc(ctx)}">${icon('play')}Tocar as mais ouvidas</button><button class="btn" data-act="retro-save">${icon('plus')}Salvar como playlist</button></div>` : ''
    }</section>`;
    const stats = `<div class="r-stats">${[
      [s.plays, 'música tocada', 'músicas tocadas'],
      [s.songs, 'música diferente', 'músicas diferentes'],
      [s.artists, 'artista', 'artistas'],
      [s.days, 'dia com música', 'dias com música'],
    ]
      .map(([n, one, many2]) => `<div class="stat"><b>${bigNum(n)}</b><span>${n === 1 ? one : many2}</span></div>`)
      .join('')}</div>`;

    // Mais ouvidas: cada linha toca a seleção a partir dela (data-i conta só as que ainda estão na biblioteca).
    let k = 0;
    const songs = s.top
      .slice(0, 10)
      .map((x, i) => {
        const times = u.plural(x.plays, 'vez', 'vezes');
        const inner = (n, sub) => `<span class="n">${n}</span><span class="art">${UI.cover(x.cover, { hue: u.hueOf(x.title), fb: x.fb })}</span><span class="tt"><span class="tn">${esc(x.title)}</span><span class="ta">${esc(sub)}</span></span><span class="pl">${times}</span>`;
        if (!x.id) return `<div class="r-song off">${inner(`<span class="num">${i + 1}</span>`, `${x.artist} · fora da biblioteca`)}</div>`;
        return `<button class="r-song" data-act="play" data-ctx="${esc(ctx)}" data-i="${k++}" aria-label="${esc(`${i + 1}º: ${x.title}, de ${x.artist}, ${times}. Tocar`)}">${inner(`<span class="num">${i + 1}</span>${icon('play')}`, x.artist)}</button>`;
      })
      .join('');

    const ars = s.topArtists.slice(0, 5);
    const arsHTML = ars
      .map((a) => {
        const inner = `<span class="nm">${esc(a.name)}</span><span class="r-bar" aria-hidden="true"><i style="--w:${(a.plays / ars[0].plays).toFixed(3)}"></i><em>${u.num(a.plays)}</em></span><span class="sr">${esc(u.plural(a.plays, 'música tocada', 'músicas tocadas'))}</span>`;
        return a.id ? `<button class="r-ar" data-go="artista" data-id="${esc(a.id)}">${inner}</button>` : `<div class="r-ar">${inner}</div>`;
      })
      .join('');

    const facts = [];
    if (s.streak) facts.push(['calendar', `${u.num(s.streak.len)} dias seguidos`, `Sua maior sequência com música, ${rangeText(s.streak.from, s.streak.to, many)}.`]);
    if (s.repeat) facts.push(['repeat', `${u.num(s.repeat.n)} vezes no mesmo dia`, `“${s.repeat.title}”, de ${s.repeat.artist}, em ${dayText(s.repeat.day, many)}.`]);
    if (s.discovery) {
      const when = s.kind === 'days' ? dayText(R.dayNum(s.discovery.first)) : MONTH_L[new Date(s.discovery.first).getMonth()];
      facts.push(['spark', `Descoberta: ${s.discovery.name}`, `Primeira vez em ${when}, com ${u.plural(s.discovery.plays, 'música tocada', 'músicas tocadas')} ${s.kind === 'days' ? 'nestes 30 dias' : 'em ' + s.year}.`]);
    }
    if (s.peakDay) facts.push(['stats', `${u.num(s.peakDay.plays)} músicas num dia só`, `${capFirst(WEEK[dayDate(s.peakDay.day).getUTCDay()])}, ${dayText(s.peakDay.day, many)}: o dia em que você mais ouviu.`]);
    if (s.genre) facts.push(['note', `Seu gênero: ${s.genre.name}`, `${Math.round(s.genre.share * 100)}% das músicas tocadas, entre as que informam o gênero.`]);
    const factsHTML = facts
      .slice(0, 4)
      .map(([ic, t, d]) => `<div class="r-fact">${icon(ic)}<div><b>${esc(t)}</b><p>${esc(d)}</p></div></div>`)
      .join('');

    const albums = s.topAlbums.filter((a) => a.id && L.albums.has(a.id));
    const albumsHTML =
      albums.length >= 2
        ? UI.shelf(
            'Álbuns favoritos',
            albums.map((a) => UI.card({ go: 'album', id: a.id, title: a.title, sub: `${esc(a.artist)}<br>${esc(u.plural(a.plays, 'música tocada', 'músicas tocadas'))}`, art: UI.cover(a.cover, { hue: u.hueOf(a.title), fb: a.fb }), ctx: 'album:' + a.id, menu: 'album:' + a.id }))
          )
        : '';

    let when = '';
    if (s.plays >= 5) {
      const hp = s.hours.indexOf(Math.max(...s.hours));
      const order = [1, 2, 3, 4, 5, 6, 0]; // a semana começa na segunda
      const wv = order.map((d) => s.weekdays[d]);
      const wp = order[wv.indexOf(Math.max(...wv))];
      when = `<section><div class="sec-h"><h2>Quando você ouve</h2></div><div class="r-when">${columns({
        k: 'hours',
        h3: true,
        title: 'Por hora do dia',
        cap: `Você ouve mais ${hourPhrase(hp)}`,
        vals: s.hours,
        labels: s.hours.map((_, h) => (h % 6 ? '' : h + 'h')),
        names: s.hours.map((_, h) => `${h}h`),
        subs: s.hours.map((_, h) => `das ${h}h às ${(h + 1) % 24}h`),
        head: ['Hora', 'Músicas'],
      })}${columns({
        k: 'week',
        h3: true,
        title: 'Por dia da semana',
        cap: `Você ouve mais ${WEEK_PL[wp]}`,
        vals: wv,
        labels: order.map((d) => WEEK_S[d]),
        names: order.map((d) => capFirst(WEEK[d])),
        subs: order.map((d) => capFirst(WEEK[d])),
        head: ['Dia', 'Músicas'],
      })}</div></section>`;
    }

    let timeline = '';
    if (s.timeline.filter((x) => x.plays).length > 1) {
      const tl = s.timeline;
      const n = tl.length;
      const isY = s.kind === 'year';
      const isD = s.kind === 'days';
      const vals = tl.map((x) => x.plays);
      const tp = vals.indexOf(Math.max(...vals));
      const d0 = R.dayNum(s.from);
      const names = tl.map((x, i) => (isY ? capFirst(MONTH_L[i]) : isD ? dayText(d0 + i) : x.label));
      const step = isD ? 7 : n > 12 ? Math.ceil(n / 8) : 1; // nos 30 dias, um rótulo por semana terminando hoje
      const title = isY ? 'Ao longo do ano' : isD ? 'Dia a dia' : 'Ano a ano';
      timeline = `<section><div class="sec-h"><h2>${title}</h2></div>${columns({
        k: 'timeline',
        title,
        cap: isY ? `O mês com mais música foi ${MONTH_L[tp]}` : isD ? `O dia com mais música foi ${names[tp]}` : `O ano com mais música foi ${tl[tp].label}`,
        vals,
        labels: tl.map((x, i) => ((n - 1 - i) % step ? '' : x.label)),
        names,
        subs: tl.map((x, i) => (x.plays ? `${names[i]} · ${u.fmtLong(x.secs)}` : names[i])),
        head: [isY ? 'Mês' : isD ? 'Dia' : 'Ano', 'Músicas', 'Tempo'],
        extra: tl.map((x) => [x.plays ? u.fmtLong(x.secs) : '—']),
      })}</section>`;
    }

    return `${hero}${stats}
      <div class="r-two">
        <section><div class="sec-h"><h2>Mais ouvidas</h2></div><div class="r-top">${songs}</div></section>
        <div class="r-col">
          ${ars.length ? `<section><div class="sec-h"><h2>Artistas favoritos</h2></div><p class="r-sub">Músicas tocadas de cada um</p><div class="r-ars">${arsHTML}</div></section>` : ''}
          ${facts.length ? `<section><div class="sec-h"><h2>Destaques</h2></div><div class="r-facts">${factsHTML}</div></section>` : ''}
        </div>
      </div>
      ${albumsHTML}${when}${timeline}
      <p class="r-foot">Uma música conta como ouvida depois de 30 segundos tocando, ou da metade, se ela tiver menos de um minuto. As de menos de 5 segundos não contam. Para apagar este histórico, vá em <button class="link" data-go="ajustes" data-id="backup">Ajustes</button>.</p>`;
  }
  function paintPeriod(box) {
    const main = box.querySelector('#retro-main');
    const s = R.summarize(R.log, retroSel);
    retroShown = { id: s.id, ids: s.top.map((x) => x.id).filter(Boolean) };
    main.innerHTML = s.plays
      ? retroHTML(s)
      : `<div class="empty">${icon('calendar')}<h2>${s.kind === 'days' ? 'Nenhuma música nos últimos 30 dias' : `Nenhuma música em ${esc(s.id)}`}</h2><p>Escolha outro período acima.</p></div>`;
    mountViz(main);
    UI.exportFn = s.top.length ? () => ({ sel: '#retro-main', rows: s.top.map((x, i) => ({ Posição: i + 1, Música: x.title, Artista: x.artist, Vezes: x.plays, Tempo: u.fmtLong(x.secs) })) }) : null;
  }
  function paintRetro(box) {
    const log = R.log || [];
    const ps = R.periods(log);
    if (!retroSel || !ps.some((p) => p.id === retroSel)) retroSel = R.defaultPeriod(log);
    if (!log.length) {
      box.innerHTML = retroEmpty();
      return;
    }
    box.innerHTML = `<div class="chips" role="group" aria-label="Período">${ps
      .map((p) => `<button class="chip" data-act="retro-period" data-id="${esc(p.id)}" aria-pressed="${p.id === retroSel}">${esc(p.label)}</button>`)
      .join('')}</div><div class="r-main" id="retro-main"></div><p class="sr" id="retro-live" aria-live="polite"></p>`;
    paintPeriod(box);
  }
  views.retrospectiva = (r) => {
    if (r.id) retroSel = String(r.id); // o atalho da tela inicial abre num ano
    return {
      title: 'Retrospectiva',
      html: `<div class="view">${pageH('Retrospectiva', 'Calculada aqui mesmo. Nada sai dos seus aparelhos.')}<div class="r-body" id="retro-body"><p class="muted r-wait" hidden>Calculando…</p></div></div>`,
      mount(el) {
        const box = el.querySelector('#retro-body');
        // Diário já lido: desenha na hora, para a rolagem voltar ao lugar certo ao redesenhar.
        if (R.log) return paintRetro(box);
        const wait = setTimeout(() => (box.firstElementChild.hidden = false), 300);
        R.load().then(
          () => { if (box.isConnected) paintRetro(box); },
          () => { if (box.isConnected) box.textContent = 'Não consegui ler o histórico. Abra a Retrospectiva de novo para tentar outra vez.'; }
        ).finally(() => clearTimeout(wait));
      },
    };
  };
  UI.retroPeriod = (id) => {
    const box = $('#retro-body');
    if (!box || !R.log) return;
    retroSel = id;
    if (UI.route && UI.route.v === 'retrospectiva') UI.route.id = id;
    for (const c of box.querySelectorAll('[data-act="retro-period"]')) c.setAttribute('aria-pressed', String(c.dataset.id === id));
    paintPeriod(box);
    const live = box.querySelector('#retro-live');
    if (live) live.textContent = id === '30d' ? 'Mostrando os últimos 30 dias' : id === 'all' ? 'Mostrando todo o histórico' : `Mostrando ${id}`;
  };
  // Ids da seleção "mais ouvidas" de um período, para UI.resolve('retro:<período>'). Se a tela
  // mostra esse período, valem os ids desenhados: cada linha toca a música que aparece nela,
  // mesmo que o ranking tenha mudado depois (músicas que tocaram enquanto a tela estava aberta).
  UI.retroIds = (id) => {
    if (retroShown && retroShown.id === id) return retroShown.ids.slice();
    return R.log ? R.summarize(R.log, id).top.map((x) => x.id).filter(Boolean) : null;
  };
  UI.retroSave = () => {
    const r = UI.resolve('retro:' + retroSel);
    if (!r || !r.ids.length) return UI.toast('Nada para salvar aqui.');
    const p = L.createPlaylist(r.src.name, r.ids);
    UI.toast(`Playlist “${p.name}” criada com ${u.plural(p.ids.length, 'música', 'músicas')}`, { action: 'Abrir', run: () => UI.leaveTo({ v: 'playlist', id: p.id }) });
  };
  // Ano do atalho da tela inicial (o mesmo que a Retrospectiva abre): em janeiro, o ano que acabou.
  function retroYear() {
    if (R.log && R.log.length) return R.defaultPeriod(R.log);
    const now = new Date();
    const y = now.getFullYear();
    if (now.getMonth() === 0 && L.history.some((h) => new Date(h.at).getFullYear() === y - 1)) return String(y - 1);
    const last = L.history.length ? new Date(L.history[0].at).getFullYear() : y;
    return String(last < y ? last : y);
  }

  /* ---------- ajustes ---------- */
  const KEYS = [
    ['Espaço', 'Tocar ou pausar'],
    ['← →', 'Voltar ou avançar 5 segundos (na Coleção do Modo CD, passar os CDs)'],
    ['Shift + ← →', 'Música anterior ou próxima'],
    ['Shift + ↑ ↓', 'Volume'],
    ['M', 'Silenciar'],
    ['S', 'Ligar ou desligar o aleatório'],
    ['R', 'Repetir: tudo, uma, desligado'],
    ['L', 'Curtir a música que está tocando'],
    ['A', 'Pôr a música que está tocando numa playlist'],
    ['N', 'Nova playlist'],
    ['E', 'Ligar ou desligar o equalizador'],
    ['Q', 'Mostrar ou esconder a fila (no Modo CD e na tela cheia, ir para A seguir)'],
    ['F', 'Tocando agora em tela cheia (no Modo CD, ocupar a tela inteira)'],
    ['V', 'Trocar entre a interface Clássica e o Modo CD'],
    ['/ ou Ctrl + K', 'Buscar'],
    ['Alt + ← →', 'Voltar ou avançar entre telas'],
    ['↑ ↓ e Enter', 'Escolher e tocar numa lista'],
    ['Ctrl ou Shift + clique', 'Selecionar várias músicas'],
    ['Shift + ↑ ↓ ou Ctrl + A', 'Selecionar várias (ou todas) numa lista'],
    ['Shift + F10', 'Menu da música em foco, ou das selecionadas'],
    ['Alt + ↑ ↓', 'Mudar a ordem numa playlist ou no que vem a seguir'],
    ['Delete', 'Tirar da playlist ou do que vem a seguir'],
    ['Esc', 'Fechar o que está por cima: menus, painéis, a letra, a tela cheia e o Modo CD'],
    ['?', 'Ver os atalhos'],
  ];
  UI.KEYS = KEYS;
  const keysHTML = () => `<div class="keys">${KEYS.map(([k, d]) => `<span>${k.split(' ou ').map((x) => x.split(' + ').map((y) => `<kbd>${esc(y)}</kbd>`).join(' + ')).join(' ou ')}</span><span>${esc(d)}</span>`).join('')}</div>`;
  UI.keysHTML = keysHTML;
  const sw = (act, on, label) => `<button class="sw" role="switch" data-act="${act}" aria-checked="${!!on}" aria-label="${esc(label)}"></button>`;
  // As duas interfaces (fluxo.js), cada uma com um desenho pequeno de como ela é.
  const layoutsHTML = () => {
    const on = UI.settings.layout === 'fluxo' ? 'fluxo' : 'classica';
    const opt = (val, name, text, pv) => `<button class="choice lay" data-act="layout" data-val="${val}" aria-pressed="${on === val}">${pv}<span class="lay-t"><b>${name}</b><span>${text}</span></span></button>`;
    return `<div class="lays" role="group" aria-label="Interface">${opt('classica', 'Clássica', 'Barra lateral com a sua coleção, as telas da biblioteca e o player embaixo.', '<span class="lay-pv cl" aria-hidden="true"><i></i><i></i><i></i><i></i></span>')}${opt('fluxo', 'Modo CD', 'Escolha um álbum ou uma playlist na Coleção, abra o encarte e acompanhe o CD em Tocando.', '<span class="lay-pv fl" aria-hidden="true"></span>')}</div>`;
  };
  const CREDITS = [
    ['Navidrome', 'https://github.com/navidrome/navidrome'],
    ['Koel', 'https://github.com/koel/koel'],
    ['Swing Music', 'https://github.com/swingmx/swingmusic'],
    ['Feishin', 'https://github.com/jeffvli/feishin'],
    ['Museeks', 'https://github.com/martpie/museeks'],
    ['Dopamine', 'https://github.com/digimezzo/dopamine'],
    ['Auxio', 'https://github.com/OxygenCobalt/Auxio'],
    ['Diffuse', 'https://github.com/icidasset/diffuse'],
  ];
  /* Um índice, e cada parte numa página dela (2.8). No celular, a lista ocupa a tela, um toque leva à parte, e Voltar traz de volta à
     mesma linha. Numa janela larga, as duas ficam lado a lado, e a primeira parte já vem aberta.
     A rota é { v: 'ajustes', id: a página }. As seções têm o id de sempre (#lyr-set), e PAGE diz em que página cada uma mora:
     para levar alguém a uma delas, UI.openSetting('lyr'). */
  const PAGE = { library: 'library', roots: 'library', sync: 'sync', ui: 'ui', play: 'play', lyr: 'lyr', art: 'art', cd: 'art', backup: 'backup', erase: 'backup', desk: 'about', keys: 'about', about: 'about' };
  UI.openSetting = (id) => {
    const under = V.fluxo?.on && !UI.cdPage; // no Modo CD, a tela da Clássica que está por baixo não conta
    const here = !under && UI.route?.v === 'ajustes';
    if (!PAGE[id]) return;
    if (!here || partOf(UI.route) !== PAGE[id]) UI.go({ v: 'ajustes', id: PAGE[id] }, { replace: here && sideBySide() });
    const el = document.getElementById(id + '-set');
    if (el?.previousElementSibling?.matches('section:not([hidden])')) el.scrollIntoView({ block: 'start' });
    else $('#main').scrollTop = 0;
  };
  // As duas lado a lado só onde cabem: com a fila aberta numa janela média, uma de cada vez, como no celular.
  const sideBySide = () => !UI.mobile.matches && $('#main').clientWidth >= 640;
  // A parte à vista: a da rota ou, ao lado do índice, a primeira.
  const partOf = (r) => (Object.values(PAGE).includes(r.id) ? r.id : sideBySide() ? 'library' : '');
  // Ao lado do índice, um toque nele só troca a parte, sem encher o Voltar de telas. Diz se foi o caso.
  UI.setPart = (id) => {
    if (UI.route?.v !== 'ajustes' || !sideBySide()) return false;
    if (partOf(UI.route) !== id) UI.go({ v: 'ajustes', id }, { replace: true, silent: true });
    $(`.set-list [data-id="${id}"]`)?.focus({ preventScroll: true });
    return true;
  };
  const ligada = (on) => (on ? 'ligada' : 'desligada');
  // Cada linha do índice: o ícone, o nome e o estado de agora.
  const PARTS = {
    library: ['library', 'Sua biblioteca', () => { const st = L.stats(); return st.tracks ? u.plural(st.tracks, 'música', 'músicas') + (st.bytes ? ', ' + u.fmtBytes(st.bytes) : '') : 'Nenhuma música ainda'; }],
    sync: ['phone', 'Seus aparelhos', () => (V.devices.paired() ? u.plural(V.devices.paired(), 'conectado', 'conectados') : 'Nenhum conectado')],
    ui: ['cd', 'Interface e Modo CD', () => (UI.settings.layout === 'fluxo' ? 'Abre no Modo CD' : 'Abre na Clássica')],
    play: ['play', 'Reprodução', () => (P.rg ? 'Volume normalizado' : 'Volume original')],
    lyr: ['mic', 'Letras', () => (V.letras.available ? 'Busca na internet ' + ligada(V.letras.on) : UI.settings.verso ? 'O verso aparece no player' : 'Só na tela da letra')],
    art: ['image', 'Fotos e rótulos de CD', () => {
      if (!V.art.available) return 'Só o que vem nos arquivos';
      const [a, b] = [V.art.on, V.rotulo.web.on];
      return a === b ? 'Buscas ' + ligada(a) + 's' : a ? 'Só a busca de fotos ligada' : 'Só a busca de rótulos ligada';
    }],
    backup: ['download', 'Backup e dados', () => { const { backupAt: made = 0, backupAsked: asked = 0 } = UI.settings; const at = Math.max(made, asked); return at ? (asked > made ? 'Último backup pedido em ' : 'Último backup em ') + new Date(at).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '') : 'Exportar, restaurar ou apagar'; }],
    about: ['info', 'Aplicativo e sobre', () => 'Trilha ' + V.versao],
  };
  const partRow = (id, on) => {
    const [glyph, title, state] = PARTS[id];
    return `<a class="lib-item set-go" href="#ajustes" data-go="ajustes" data-id="${id}"${on ? ' aria-current="page"' : ''}><span class="art acc">${icon(glyph)}</span><div><div class="nm">${title}</div><div class="sb">${esc(state())}</div></div>${icon('right')}</a>`;
  };
  // Os estados do índice acompanham as chaves e os aparelhos, sem redesenhar a tela.
  function paintParts() {
    for (const a of document.querySelectorAll('.set-list .set-go')) {
      const sb = $('.sb', a), text = PARTS[a.dataset.id][2]();
      if (sb.textContent !== text) sb.textContent = text;
    }
  }
  V.on('sync', paintParts);
  views.ajustes = (route = {}) => {
    const st = L.stats();
    const demo = [...L.tracks.values()].some((t) => t.src === 'demo');
    const roots = [...L.roots.values()];
    const linkText = L.canLink()
      ? '“Adicionar pasta” não copia nada: os arquivos continuam onde estão, e a Trilha só lê. O navegador confirma o acesso cada vez que ela abre.'
      : 'As músicas são copiadas para a Trilha e continuam aqui mesmo sem os arquivos originais.';
    const paired = V.devices ? V.devices.paired() : 0;
    const whole = (s) => s.replace(/ /g, '\u00a0'); // "31 h 17 min" não se divide entre duas linhas
    const row = (title, text, side) => `<div class="set-row"><div><b>${title}</b><p class="d">${text}</p></div>${side}</div>`;
    const twice = L.copies().size;
    const part = partOf(route), wide = sideBySide();
    const section = (id, title, body, attrs = '') => `<section id="${id}-set"${attrs}>${title ? `<h3>${title}</h3>` : ''}${body}</section>`;
    const pages = {
      library: () => section('library', '', `
        <p class="lib-sum">${st.tracks ? `${whole(u.plural(st.tracks, 'música', 'músicas'))} em ${whole(u.plural(st.albums, 'álbum', 'álbuns'))} de ${whole(u.plural(st.artists, 'artista', 'artistas'))}, ${whole(u.fmtLong(st.duration))} ao todo.` : 'Nenhuma música ainda.'}</p>
        <div id="storage"><p class="muted">Calculando o espaço usado…</p></div>
        <p class="hint" style="margin:6px 0 16px">${linkText}</p>
        <div class="row"><button class="btn" data-act="add-folder">${icon('folder')}Adicionar pasta</button><button class="btn" data-act="add-files">${icon('file')}Escolher arquivos</button><button class="btn" data-act="my-videos">${icon('folder')}Meus vídeos</button></div>
        ${twice || apart().length ? row('Músicas repetidas', `${twice ? `${whole(u.plural(twice, 'música está', 'músicas estão'))} em mais de um arquivo. Aparece uma de cada, a de melhor qualidade${st.spare ? `; as outras cópias ocupam ${whole(u.fmtBytes(st.spare))}` : ''}.` : 'Nenhuma escondida: você separou as que havia.'}`, '<button class="btn" data-act="repeated" aria-label="Ver as músicas repetidas">Ver</button>') : ''}`)
        + (roots.length ? section('roots', 'Pastas vinculadas', `<div class="roots">${roots.map((r) => `<div class="root">${icon('folder')}<div><b>${esc(r.name)}</b><p class="muted" data-perm="${esc(r.id)}">${u.plural([...L.tracks.values()].filter((t) => t.rootId === r.id).length, 'música', 'músicas')}</p></div><button class="btn sm" data-act="rescan" data-id="${esc(r.id)}">${icon('refresh')}Ler de novo</button><button class="btn sm ghost danger" data-act="unlink" data-id="${esc(r.id)}">Desvincular</button></div>`).join('')}</div>`) : ''),
      sync: () => (V.devices ? section('sync', '', V.devices.section()) : ''),
      ui: () => section('ui', '', `
        ${layoutsHTML()}
        <p class="hint lay-hint">${UI.mobile.matches ? 'O botão de CD no player e a opção “Interface Clássica” no menu ⋯ salvam sua escolha. Voltar só fecha a tela atual.' : 'A tecla V e os botões de troca salvam sua escolha. Esc só fecha a tela atual.'}</p>
        ${row('Cor da capa no destaque', 'Botões e barra de progresso ganham a cor do álbum que está tocando.', sw('toggle-dyn', UI.settings.dynColor, 'Cor da capa no destaque'))}
        ${row('Sons do aparelho', 'No Modo CD, a caixa, o disco e as teclas fazem o som deles, sempre com a música parada.', sw('toggle-ruidos', UI.settings.ruidos, 'Sons do aparelho'))}`),
      play: () => section('play', '', `
        ${row('Normalizar volume', 'Usa o ReplayGain gravado nos arquivos para as músicas tocarem num volume parecido.', sw('toggle-rg', P.rg, 'Normalizar volume'))}`),
      lyr: () => section('lyr', '', `
        ${row('Letra no player', 'O verso que está sendo cantado aparece no player, embaixo da capa e do nome da música, em todas as telas.', sw('toggle-verso', UI.settings.verso, 'Letra no player'))}
        ${V.letras.available ? `<div class="set-row"><div><b>Buscar letras na internet</b><p class="d">Procura no LRCLIB, um acervo aberto, as letras que faltam e guarda no aparelho: elas acompanham a música mesmo sem internet. ${V.letras.SENT}</p></div>${sw('toggle-lyr', V.letras.on, 'Buscar letras na internet')}</div>` : ''}
        <p class="muted lyr-state"><span id="lyr-status" aria-live="polite">${esc(V.letras.statusText())}</span> <button class="link" id="lyr-again" data-act="lyr-again"${V.letras.lacking() ? '' : ' hidden'}>Procurar de novo</button></p>`),
      art: () => section('art', 'Fotos e capas', `
        ${V.art.available ? row('Buscar fotos e capas na internet', `Procura no Deezer fotos dos artistas e as capas que faltam${V.art.keeps ? ', e guarda no aparelho: elas aparecem mesmo sem internet' : '. Elas só aparecem com internet'}. Vão para a internet só os nomes de artistas, álbuns e músicas.`, sw('toggle-art', V.art.on, 'Buscar fotos e capas na internet')) : ''}
        <p class="muted lyr-state"><span id="art-status" aria-live="polite">${esc(V.art.statusText())}</span>${V.art.available && V.art.on ? ' <button class="link" data-act="art-again">Procurar de novo</button>' : ''}</p>
        <p class="hint">Para trocar uma imagem, abra o menu do artista ou do álbum: “Trocar foto…” ou “Trocar capa…”.</p>`)
        + (V.art.available ? section('cd', 'Rótulos de CD', `
        ${row('Buscar rótulos de CD na internet', 'Procura fotos dos discos no Cover Art Archive e guarda neste aparelho. Só os nomes do álbum e do artista vão para o MusicBrainz. As suas escolhas e os rótulos dos arquivos têm prioridade.', sw('toggle-cd-art', V.rotulo.web.on, 'Buscar rótulos de CD na internet'))}
        <p class="muted lyr-state"><span id="cd-status" aria-live="polite">${esc(V.rotulo.web.statusText())}</span>
        <button class="link" id="cd-again" data-act="cd-again"${!V.rotulo.web.on || V.rotulo.web.running ? ' hidden' : ''}>${V.rotulo.web.againText()}</button></p>`) : ''),
      backup: () => section('backup', 'Backup', `
        <p class="muted" style="margin-bottom:14px">Guarda num arquivo as curtidas, as playlists, as curvas do equalizador e o histórico de escuta. O áudio fica de fora. No outro aparelho, adicione as músicas antes de restaurar o backup.</p>
        <div class="row"><button class="btn" data-act="export" id="export-btn">${icon('download')}Exportar backup</button><button class="btn" data-act="import-backup">${icon('upload')}Restaurar backup</button></div>`)
        + section('erase', 'Apagar dados', `
        ${demo ? row('Músicas de exemplo', 'Seis álbuns fictícios, compostos no próprio aparelho para testar o app.', '<button class="btn" data-act="remove-demo">Remover exemplos</button>') : ''}
        ${row('Histórico de escuta', `Sai a retrospectiva, as contagens de plays e as tocadas recentemente${paired ? ', aqui e nos aparelhos conectados' : ''}. Músicas, curtidas e playlists continuam.`, `<button class="btn danger" data-act="clear-listening">${icon('trash')}Apagar histórico</button>`)}
        ${row('Biblioteca', 'Saem músicas, capas, playlists, curtidas e histórico deste aparelho. Os arquivos originais, os vídeos guardados e as curvas do equalizador continuam.', `<button class="btn danger" data-act="clear-all">${icon('trash')}Limpar biblioteca</button>`)}`),
      about: () => section('desk', 'Aplicativo', '<div id="desk-body"></div><div id="pwa-body"></div>', ' hidden')
        + section('keys', 'Teclado', `
        ${row('Atalhos de teclado', 'Tocar, buscar, mudar o volume e mais. A tecla ? mostra a lista em qualquer tela.', '<button class="btn" data-act="keys">Ver atalhos</button>')}`, ' class="keys-sec"')
        + section('about', 'Sobre', `
        <p class="muted">Trilha ${V.versao}. Toca a sua coleção direto do aparelho, sem servidor e sem conta. Só usam a internet as buscas de letras, fotos e capas, se você ligar, e a conexão entre os seus aparelhos.</p>
        ${V.amigos ? `<p class="muted" style="margin-top:10px">Como instalar, o que ainda está em teste e o que fazer se algo der errado: <a href="${esc(new URL('../', V.site).href)}" target="_blank" rel="noopener">${esc(new URL(V.site).host)}</a>.</p>` : ''}
        <p class="muted" style="margin-top:10px">Inspirado em projetos abertos: ${CREDITS.map(([n, href]) => `<a href="${href}" target="_blank" rel="noopener">${esc(n)}</a>`).join(', ')}.</p>`, ' class="credits"'),
    };
    const title = part && PARTS[part][1];
    // Só um dos dois no celular. O equalizador tem uma página que não é daqui: na janela larga, ele já está na barra lateral.
    const list = part && !wide ? '' : `<nav class="set-list" aria-label="Partes de Ajustes">${Object.keys(PARTS).filter((id) => id !== 'sync' || V.devices).map((id) => partRow(id, id === part) + (id === 'sync' ? V.eqTela.link() : '')).join('')}</nav>`;
    return {
      title: part && !wide ? title : 'Ajustes',
      html: `<div class="view set">${pageH(part && !wide ? title : 'Ajustes', '')}
      <div class="set-two">${list}${part ? `<div class="set-part" data-part="${part}">${wide ? `<h2>${title}</h2>` : ''}${pages[part]()}</div>` : ''}</div></div>`,
      async mount(el) {
        // A janela mudou de largura, ou a fila abriu: as duas passam a caber, ou deixam de caber.
        const size = new ResizeObserver(() => (!size.at.isConnected ? size.disconnect() : sideBySide() !== wide && UI.refresh()));
        size.observe((size.at = $('.set-two', el)));
        if (wide) new MutationObserver(paintParts).observe($('.set-part', el), { subtree: true, attributes: true, attributeFilter: ['aria-checked', 'aria-pressed'] });
        V.emit('settings-mounted', el);
        if (part !== 'library') return;
        const est = await V.store.estimate();
        const free = await V.store.free(); // null: o navegador não diz quanto cabe (store.js)
        const persisted = await V.store.persisted();
        const box = el.querySelector('#storage');
        if (!box || !box.isConnected) return;
        if (!V.store.persistent) box.innerHTML = `<div class="note">${icon('info')}<p><strong>Este navegador não deixa guardar dados aqui</strong>A biblioteca funciona, mas dura só até fechar a página.</p></div>`;
        else if (est && est.quota) {
          const frac = (est.usage || 0) / est.quota;
          box.innerHTML = `<p class="muted">${whole(u.fmtBytes(est.usage || 0))} usados ${free == null ? 'pela Trilha neste aparelho' : `de ${whole(u.fmtBytes(est.quota))} disponíveis para a Trilha neste aparelho`}${st.bytes ? `, ${whole(u.fmtBytes(st.bytes))} em músicas copiadas` : ''}.</p>${free == null ? '' : `<div class="meter" role="img" aria-label="${Math.round(frac * 100)}% usado"><i style="width:${Math.max(0.5, frac * 100).toFixed(1)}%"></i></div>`}<p class="hint">${persisted ? `Armazenamento protegido: o ${V.nativo.on ? 'Android' : 'navegador'} não apaga estes dados para liberar espaço.` : `O ${V.nativo.on ? 'Android' : 'navegador'} pode apagar estes dados se o ${V.nativo.on ? u.kind() : 'disco'} ficar muito cheio. Faça um backup de vez em quando.`}</p>`;
        } else box.innerHTML = '';
        for (const p of el.querySelectorAll('[data-perm]')) {
          const state = await L.rootPermission(p.dataset.perm, false);
          if (state !== 'granted' && p.isConnected) p.insertAdjacentHTML('beforeend', ' · <button class="link" data-act="grant">permitir acesso</button>');
        }
      },
    };
  };

  /* ---------- músicas repetidas (repetidas.js) ---------- */
  // Quais estão em mais de um arquivo, qual deles aparece, e apagar os outros. As cópias idênticas nem chegam aqui: saem
  // sozinhas. As de uma pasta vinculada só aparecem, porque nela a Trilha não mexe.
  const apart = () => [...L.tracks.values()].filter((t) => t.solo);
  const fileText = (t) => [...L.quality(t).split(' · '), t.size ? u.fmtBytes(t.size) : ''].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join(' · ') || 'arquivo';
  const ours = () => [...L.spare.values()].filter((t) => t.src === 'blob');
  function repeatedHTML() {
    const all = L.copies();
    const MAX = 300;
    const ids = L.sorted([...all.keys()], 'artist');
    let last = null;
    const list = ids.slice(0, MAX).map((id) => {
      const t = L.tracks.get(id);
      const a = L.albums.get(L.albumOf.get(id));
      const head = a === last ? '' : `<h3>${esc(a && !a.loose ? `${a.title} · ${a.artist}` : L.artistName(t))}</h3>`;
      last = a;
      const others = all.get(id).map((x) => L.any(x)).map((x) => {
        const root = x.src === 'handle' && L.roots.get(x.rootId);
        return `<p class="d">${root ? `Na pasta “${esc(root.name)}”` : 'Escondido'}: ${fileText(x)}</p>`;
      });
      return `${head}<div class="set-row"><div><b>${esc(t.title)}</b><p class="d">Aparece: ${fileText(t)}</p>${others.join('')}</div><button class="btn sm" data-apart="${esc(id)}" aria-label="Separar ${esc(t.title)}">Separar</button></div>`;
    });
    const solo = apart().length;
    return `${ids.length ? `<p>A mesma música em arquivos diferentes. Aparece o de melhor qualidade, com as curtidas, as contagens e os lugares nas playlists dos outros. Se duas não forem a mesma, use “Separar”.</p>${list.join('')}${ids.length > MAX ? `<p>E mais ${u.num(ids.length - MAX)}.</p>` : ''}` : '<p>Nenhuma música repetida escondida.</p>'}
      ${solo ? `<p class="hint">${solo > 1 ? `${u.num(solo)} arquivos que você separou aparecem como outras músicas.` : 'Um arquivo que você separou aparece como outra música.'} <button class="link" data-join>Juntar de novo</button></p>` : ''}`;
  }
  async function repeated() {
    const mine = () => ours().reduce((n, t) => n + t.size, 0);
    const go = await UI.dialog({
      title: 'Músicas repetidas',
      wide: true,
      cls: 'rep',
      body: `<div class="rep-list">${repeatedHTML()}</div>`,
      actions: [...(ours().length ? [{ label: `Apagar as cópias · ${u.fmtBytes(mine())}`, value: 'drop', danger: true }] : []), { label: 'Fechar', value: null, primary: true }],
      onOpen: (box) => {
        const paint = () => {
          box.querySelector('.rep-list').innerHTML = repeatedHTML();
          const b = box.querySelector('.acts .danger');
          if (b) (b.hidden = !ours().length), (b.textContent = `Apagar as cópias · ${u.fmtBytes(mine())}`);
          box.focus({ preventScroll: true });
        };
        box.addEventListener('click', (e) => {
          const b = e.target.closest('[data-apart], [data-join]');
          if (!b) return;
          const id = b.dataset.apart;
          if (id) for (const x of L.twinsOf(id)) L.setApart(x, true);
          else for (const t of apart()) L.setApart(t.id, false);
          paint();
        });
      },
    });
    if (go !== 'drop') return;
    const list = ours();
    if (!list.length) return;
    const size = u.fmtBytes(list.reduce((n, t) => n + t.size, 0));
    const away = V.devices && V.devices.paired() && list.some((t) => !t.from) ? ' Nos aparelhos conectados, as cópias que foram daqui também saem.' : '';
    const ok = await UI.confirmDlg(list.length > 1 ? `Apagar ${u.num(list.length)} cópias?` : 'Apagar a cópia?', `${list.length > 1 ? 'Saem os arquivos escondidos' : 'Sai o arquivo escondido'} (${size}). As músicas continuam, com o arquivo que aparece.${away} Não dá para desfazer.`, 'Apagar', true);
    if (!ok) return repeated();
    const n = await L.dropCopies(list.map((t) => t.id));
    UI.toast(`${n === 1 ? 'Uma cópia apagada' : `${u.num(n)} cópias apagadas`}: ${size} livres.`, { key: 'repetidas' });
    if (UI.route && UI.route.v === 'ajustes') UI.refresh();
  }
  UI.repeated = repeated;
  // A limpeza terminou (repetidas.js). Na primeira vez em que sobram cópias escondidas, a pessoa fica sabendo delas.
  V.on('repetidas', ({ n, bytes }) => {
    const left = L.copies().size;
    const first = left && !UI.settings.repeated;
    if (first) (UI.settings.repeated = true), UI.saveSettings();
    const see = first ? { action: 'Ver', run: repeated } : {};
    if (n) UI.toast(`${n === 1 ? 'Uma cópia idêntica foi apagada' : `${u.num(n)} cópias idênticas foram apagadas`}: ${u.fmtBytes(bytes)} livres.`, { key: 'repetidas', ms: 8000, ...see });
    else if (first) UI.toast(`${left === 1 ? 'Uma música estava em mais de um arquivo' : `${u.num(left)} músicas estavam em mais de um arquivo`}. Agora aparece uma de cada.`, { key: 'repetidas', ms: 8000, ...see });
    if (n && UI.route && UI.route.v === 'ajustes') UI.refresh();
  });

  V.views = views;
})();
