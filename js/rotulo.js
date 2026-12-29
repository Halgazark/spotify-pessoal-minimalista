/* Trilha · rotulo.js
 * Uma única impressão local para a caixa, o aparelho e a prévia. A capa original
 * permanece intacta. Só as escolhas explícitas da pessoa vão para o banco.
 */
(() => {
  const V = window.V;
  const { u, lib: L, store, ui: UI } = V;
  const cache = new Map();
  const keyOf = data => 'cd-print:' + data.type + ':' + data.id;
  const defaults = () => ({ zoom: 1, x: .5, y: .30, text: true, image: null });
  // Tamanho da impressão: o do disco na tela, em pontos de verdade, para dar para ler o rótulo na pausa.
  const side = () => u.clamp(Math.round(Math.min(innerWidth, innerHeight) * devicePixelRatio), 768, 1080);

  // Nas importações novas há um indicador por faixa. Para bibliotecas antigas ou recebidas,
  // confira só a primeira faixa disponível, sem varrer o álbum a cada passagem pela estante.
  const checked = new WeakMap();
  function discTrack(ids) {
    let first;
    for (const id of ids) {
      const t = L.tracks.get(id);
      if (!t || t.src === 'demo') continue;
      if (t.discPicture) return id;
      if (t.discPicture == null && !first) first = id;
    }
    return first;
  }
  function edition(a, playlist) {
    const available = id => !!id && L.covers.has(id);
    const covers = playlist ? L.playlistCovers(a).filter(available) : [a.cover, a.cover0].filter(available).slice(0, 1);
    const ids = playlist ? L.playlistTracks(a) : a.tracks;
    return {
      type: playlist ? 'playlist' : 'album', id: a.id, title: playlist ? a.name : a.title,
      artist: playlist ? 'PLAYLIST' : a.artist, year: playlist ? '' : a.year, count: ids.length,
      discTrack: playlist ? null : discTrack(ids), covers, lines: covers.length ? [] : ids.slice(0, 4).map(id => L.tracks.get(id)?.title || '')
    };
  }
  function playing(t) {
    if (!t) return null;
    const p = V.player;
    const src = !p.fromQueue && p.ctx?.src;
    const pl = src && (src.type === 'playlist' ? L.playlists.get(src.id) : ['liked', 'mix'].includes(src.type) && UI.mixtape(src.type));
    if (pl) return edition(pl, true);
    const album = L.albums.get(L.albumOf.get(t.id));
    if (album && !album.loose) return edition(album, false);
    const cover = [L.coverOf(t), t.cover].find(id => L.covers.has(id));
    return { type: 'track', id: t.id, title: t.album || t.title, artist: L.artistName(t), year: t.year,
      count: 1, discTrack: discTrack([t.id]), covers: cover ? [cover] : [], lines: [] };
  }

  async function original(id) {
    const t = id && L.tracks.get(id);
    if (!t || checked.get(t) === false) return null;
    try {
      const file = await L.getFile(t, false);
      const { discPicture } = await V.tags.parse(file);
      const image = discPicture && await L.decodeImage(new Blob([discPicture.data], { type: discPicture.mime }));
      checked.set(t, !!image);
      return image;
    } catch {
      return null; // arquivo desconectado ou sem permissão
    }
  }

  async function hasOriginal(data) {
    const t = data.discTrack && L.tracks.get(data.discTrack);
    if (!t) return false;
    if (t.discPicture || checked.has(t)) return t.discPicture || checked.get(t);
    const image = await original(t.id);
    image?.close?.();
    return !!image;
  }

  // O disco dentro da foto (disco.js). null: não dá para ver um, e a foto cobre o CD inteiro. A conta leva algumas
  // dezenas de milissegundos: com key, a resposta fica guardada.
  const discs = new Map();
  function discIn(image, key) {
    if (key && discs.has(key)) return discs.get(key);
    const k = Math.min(1, 240 / Math.max(image.width, image.height));
    const c = canvas(1);
    c.width = Math.max(1, Math.round(image.width * k));
    c.height = Math.max(1, Math.round(image.height * k));
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high';
    g.drawImage(image, 0, 0, c.width, c.height);
    const found = V.disco.find(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
    if (key) discs.set(key, found);
    return found;
  }

  // Só imagens locais chegam ao canvas, inclusive a cópia escolhida na busca. settings.cover: a pessoa preferiu a capa
  // do álbum à foto do disco.
  async function pictures(data, settings) {
    const chosen = settings?.image && await L.decodeImage(settings.image);
    const embedded = !chosen && !settings?.cover && await original(data.discTrack);
    const web = V.rotulo.web;
    const online = !chosen && !embedded && !settings && web.on && data.type === 'album' && await web.cached(data.id);
    const scan = chosen || embedded || (online?.image && await L.decodeImage(online.image));
    if (scan) {
      // Uma escolha já salva fica como a pessoa deixou. A foto que chegou sozinha entra com o disco no lugar.
      const opt = settings ? { ...settings } : { ...defaults(), text: false, y: .5, image: online?.image || null,
        disc: online?.disc || discIn(scan, embedded ? 'arquivo:' + data.discTrack : 'web:' + data.id) };
      return { images: [scan], opt, info: analyze(scan),
        scan: embedded ? 'Foto do disco gravada na música.' : online ? 'Foto do disco do Cover Art Archive.' : '' };
    }
    const images = (await Promise.all(data.covers.map(id => {
      const rec = L.covers.get(id);
      return rec && L.decodeImage(rec.full || rec.thumb);
    }))).filter(Boolean);
    const first = images[0];
    const info = first ? analyze(first) : { bright: true, color: [0, 0, 0] };
    const opt = settings?.zoom && !settings.image ? { ...settings } :
      images.length === 1 ? compose(info.points, first.width, first.height) : defaults();
    if (settings?.cover) opt.cover = true;
    return { images, opt, info };
  }
  const release = images => images.forEach(img => img.close?.());
  function canvas(size) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  }

  // Os deslocamentos são frações da margem que sobra, independentes do tamanho da tela.
  function position(w, h, area, opt) {
    const k = Math.max(area.w / w, area.h / h) * opt.zoom;
    const dx = w * k - area.w, dy = h * k - area.h;
    return { x: area.x - dx * opt.x, y: area.y - dy * opt.y, w: w * k, h: h * k, dx, dy };
  }
  // A foto de um disco: a borda dele cai na borda do CD, e o furo, no eixo. Os deslocamentos partem do meio.
  function fit(w, h, opt) {
    const { x, y, r } = opt.disc;
    const k = 500 / (r * w) * opt.zoom;
    const span = 400 * opt.zoom;
    return { x: 500 - x * w * k - span * (opt.x - .5), y: 500 - y * h * k - span * (opt.y - .5), w: w * k, h: h * k, dx: span, dy: span };
  }
  // Mapa de detalhe em baixa resolução. Contornos, contraste com o papel e diferenças
  // de cor contam mais que fundos lisos. A análise não adivinha o tema da fotografia.
  function analyze(image) {
    const n = 40;
    const g = canvas(n).getContext('2d', { willReadFrequently: true });
    g.drawImage(image, 0, 0, n, n);
    const rgb = g.getImageData(0, 0, n, n).data;
    const avg = [0, 0, 0], points = [];
    let light = 0;
    for (let i = 0; i < rgb.length; i += 4) {
      for (let c = 0; c < 3; c++) avg[c] += rgb[i + c] / (n * n);
      light += (.213 * rgb[i] + .715 * rgb[i + 1] + .072 * rgb[i + 2]) / (n * n);
    }
    for (let y = 1; y < n - 1; y++) {
      for (let x = 1; x < n - 1; x++) {
        const i = (y * n + x) * 4;
        let edge = 0, contrast = 0;
        for (let c = 0; c < 3; c++) {
          edge += Math.abs(rgb[i + c + 4] - rgb[i + c - 4]) + Math.abs(rgb[i + c + n * 4] - rgb[i + c - n * 4]);
          contrast += Math.abs(rgb[i + c] - avg[c]);
        }
        const u = (x + .5) / n, v = (y + .5) / n;
        const weight = (Math.sqrt(edge) + .04 * contrast) * (1 - 1.7 * ((u - .5) ** 2 + (v - .48) ** 2));
        points.push({ u, v, weight });
      }
    }
    return { points, bright: light > 149, color: u.dominantColor(image) || avg };
  }
  // Compare enquadramentos na área que de fato recebe tinta. O centro, a borda e a área
  // que vai receber as letras não dão pontos. Em empate, preserve mais da capa.
  // Os pontos vêm de uma grade: a posição de cada coluna e de cada linha é calculada uma vez por enquadramento, e uma linha
  // inteira fora da tinta é pulada. O resultado é o mesmo de percorrer ponto por ponto.
  function compose(points, width, height) {
    const best = defaults();
    const area = field(1, true);
    const turn = points.findIndex(pt => pt.v !== points[0].v);
    const cols = turn < 0 ? points.length : turn, rows = points.length / cols;
    const us = Array.from({ length: cols }, (_, i) => points[i].u), vs = Array.from({ length: rows }, (_, j) => points[j * cols].v);
    const weights = Float64Array.from(points, pt => pt.weight);
    const dx2 = new Float64Array(cols);
    let score = -Infinity;
    for (const zoom of [1, 1.08, 1.18, 1.3]) {
      for (const x of [.5, .25, .75, 0, 1]) {
        for (let k = 0; k <= 10; k++) {
          const y = k / 10;
          const box = position(width, height, area, { zoom, x, y });
          for (let i = 0; i < cols; i++) dx2[i] = (box.x + us[i] * box.w - 500) ** 2;
          let total = 0;
          for (let j = 0, n = 0; j < rows; j++, n += cols) {
            const py = box.y + vs[j] * box.h, room = 702 - py;
            if (room <= 0) break;
            const dy2 = (py - 500) ** 2;
            const tilt = 1 + .21 * Math.max(0, 1 - Math.abs(py - 256) / 248);
            for (let i = 0; i < cols; i++) {
              const r2 = dx2[i] + dy2;
              if (r2 <= 36481 || r2 >= 196249) continue; // dentro de 191 ou fora de 443: não recebe tinta
              const r = Math.sqrt(r2);
              total += weights[n + i] * u.clamp(Math.min(443 - r, r - 191, room) / 42, 0, 1) * tilt;
            }
          }
          total *= 1 - .32 * (zoom - 1) - .06 * Math.abs(.5 - x) - .05 * Math.abs(.42 - y);
          if (total > score) {
            score = total;
            Object.assign(best, { x, y, zoom });
          }
        }
      }
    }
    return score > 0 ? best : defaults();
  }
  function field(count, text) {
    return text ? { x: 56, y: 56, w: 888 / count, h: 666 } : { x: 31, y: 31, w: 938 / count, h: 938 };
  }
  function font(g, size, weight) {
    g.font = weight + ' ' + size + 'px Figtree, sans-serif';
  }
  function line(g, text, y, width, size, weight = 800) {
    font(g, size, weight);
    const length = g.measureText(text).width;
    if (length > width) font(g, Math.max(24, size * width / length), weight);
    const letters = Array.from(text);
    if (g.measureText(text).width > width) {
      let n = Math.min(letters.length, 80);
      while (n && g.measureText(letters.slice(0, n).join('') + '…').width > width) n--;
      text = letters.slice(0, n).join('') + '…';
    }
    g.fillText(text, 500, y);
  }
  // Quebra o título num espaço perto do meio. O centro de encaixe fica livre.
  function titleLines(title) {
    const t = title.trim().replace(/\s+/g, ' ');
    const middle = Math.floor(t.length / 2);
    const left = t.lastIndexOf(' ', middle), right = t.indexOf(' ', middle);
    const split = left < 0 || (right >= 0 && right - middle < middle - left) ? right : left;
    return split < 0 ? [t] : [t.slice(0, split), t.slice(split + 1)];
  }
  function imprint(g, data, hasImage, { color, bright }) {
    const [h, s] = u.rgbToHsl(...color);
    const tone = l => 'rgb(' + u.hslToRgb(h, Math.min(.52, s), l).join(',') + ')';
    const ink = tone(.10), paper = tone(.965);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (!hasImage) {
      g.fillStyle = ink;
      line(g, data.artist.toUpperCase(), 182, 504, 53);
      if (data.lines.length) {
        data.lines.forEach((name, i) => {
          const x = i % 2 ? 813 : 187, y = i < 2 ? 446 : 544;
          g.save();
          g.translate(x - 500, 0);
          line(g, String(i + 1).padStart(2, '0') + '  ' + name, y, 198, 24, 650);
          g.restore();
        });
      }
    }
    // A tinta acompanha a capa até a área do título. A gravação na borda superior fica livre do visor.
    if (hasImage) {
      const shade = g.createLinearGradient(0, 526, 0, 722);
      const rgb = u.hslToRgb(h, Math.min(.5, s), bright ? .94 : .10).join(',');
      shade.addColorStop(0, 'rgba(' + rgb + ',0)');
      shade.addColorStop(.56, 'rgba(' + rgb + ',.24)');
      shade.addColorStop(1, 'rgb(' + rgb + ')');
      g.fillStyle = shade;
      g.fillRect(0, 526, 1000, 474);
    }
    g.fillStyle = bright ? ink : paper;
    font(g, 56, 800);
    const split = g.measureText(data.title).width > 680 ? titleLines(data.title) : [data.title];
    if (split.length === 1) line(g, split[0], 751, 658, 73);
    else {
      line(g, split[0], 722, 690, 49);
      line(g, split[1], 776, 588, 49);
    }
    if (hasImage) {
      g.letterSpacing = '3px';
      line(g, data.artist.toUpperCase(), 834, 482, 31, 700);
      g.letterSpacing = '0px';
    }
    return ink;
  }
  function engrave(g, data, ink) {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = ink;
    const details = [data.year, u.plural(data.count, 'faixa', 'faixas')].filter(Boolean).join('   •   ').toUpperCase();
    font(g, 20, 750);
    const letters = Array.from(details), width = c => g.measureText(c).width + 4;
    let x = -letters.reduce((sum, c) => sum + width(c), 0) / 2;
    for (const c of letters) {
      g.save();
      g.translate(500, 500);
      g.rotate((x + width(c) / 2) / 458);
      g.fillText(c, 0, -458);
      g.restore();
      x += width(c);
    }
  }
  function print(c, data, images, opt, info) {
    const g = c.getContext('2d');
    g.save();
    g.scale(c.width / 1000, c.width / 1000);
    g.clearRect(0, 0, 1000, 1000);
    g.imageSmoothingQuality = 'high';
    const text = opt.text || !images.length;
    // Na foto de um disco, a impressão vai da borda até onde ela começa de verdade, em volta do furo.
    const disc = !text && images.length === 1 && opt.disc;
    const hole = disc ? 500 * (disc.hub || .22) : 184;
    g.save();
    g.beginPath();
    g.arc(500, 500, disc ? 487 : text ? 444 : 469, 0, 2 * Math.PI);
    g.moveTo(500 + hole, 500);
    g.arc(500, 500, hole, 0, 2 * Math.PI);
    g.clip('evenodd');
    const area = disc ? { x: 0, y: 0, w: 1000, h: 1000 } : field(Math.max(1, images.length), text);
    let bounds;
    for (const image of images) {
      const r = disc ? fit(image.width, image.height, opt) : position(image.width, image.height, area, opt);
      g.save();
      g.beginPath();
      g.rect(area.x, area.y, area.w, area.h);
      g.clip();
      g.globalAlpha = .93;
      g.drawImage(image, r.x, r.y, r.w, r.h);
      g.restore();
      area.x += area.w;
      bounds = r;
    }
    const ink = text && imprint(g, data, !!images.length, info);
    g.restore();
    if (text) engrave(g, data, ink);
    g.restore();
    return bounds;
  }

  function render(data) {
    const key = JSON.stringify(data);
    if (cache.has(key)) return cache.get(key);
    const work = (async () => {
      const settings = await store.kv(keyOf(data), null);
      const { images, opt, info } = await pictures(data, settings);
      try {
        const c = canvas(side());
        c.textContent = data.title + ' — ' + data.artist;
        await document.fonts.ready;
        await u.breathe();
        print(c, data, images, opt, info);
        return c;
      } finally {
        release(images);
      }
    })();
    if (cache.size >= 6) cache.delete(cache.keys().next().value);
    work.catch(() => { if (cache.get(key) === work) cache.delete(key); });
    cache.set(key, work);
    return work;
  }
  async function sleeve(el, a, playlist) {
    const job = render(edition(a, playlist));
    el._print = job;
    const source = await job;
    if (el._print !== job || !el.isConnected) return;
    el._print = null;
    const c = canvas(384);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(source, 0, 0, c.width, c.height);
    el.replaceChildren(c);
  }
  V.on('library', () => (cache.clear(), discs.clear()));

  async function edit(data) {
    if (!data) return;
    const k = keyOf(data);
    const settings = await store.kv(k, null);
    let { images, opt, info, scan } = await pictures(data, settings);
    let own = !!settings; // o CD está como a pessoa deixou, e não como nasceu
    let bounds, busy = false, closed = false;
    const result = await UI.dialog({
      title: 'Personalizar CD', cls: 'cd-editor', focus: '.cd-proof',
      body: `<p class="cd-ed-title">${u.esc(data.title)}</p>
        <canvas class="cd-proof" width="640" height="640" tabindex="0" role="img"
          aria-label="Prévia do CD. Use as setas para mover a imagem."></canvas>
        <p class="cd-tip" role="status"></p>
        <label class="cd-scale">Zoom <input type="range" min="1" max="3" step=".01" aria-label="Zoom da imagem"></label>
        <label class="cd-caption-opt"><input type="checkbox"> Imprimir título e artista</label>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden>
        <div class="cd-ed-tools"><button class="btn" type="button" data-cd="image">${u.icon('image')}Escolher imagem</button>
        <button type="button" data-cd="cover" hidden>Usar a capa</button>
        <button type="button" data-cd="reset" hidden>Restaurar</button></div>`,
      actions: [{ label: 'Cancelar', value: false }, { label: 'Salvar', primary: true, value: true }],
      onOpen(box) {
        const el = sel => box.querySelector(sel);
        const c = el('.cd-proof'), zoom = el('[type=range]'), text = el('[type=checkbox]');
        const file = el('[type=file]'), tip = el('.cd-tip');
        const redraw = () => { bounds = print(c, data, images, opt, info); };
        // Um lugar só para os dois: a foto como chegou dá para trocar pela capa, e o que a pessoa mudou, para restaurar.
        function tools() {
          el('[data-cd=cover]').hidden = own || !scan || !data.covers.length;
          el('[data-cd=reset]').hidden = !own;
        }
        const touched = () => { own = true; tools(); redraw(); };
        function show() {
          zoom.min = opt.disc ? .8 : 1; // a foto de um disco também pode ficar um pouco menor
          zoom.value = opt.zoom;
          text.checked = opt.text || !images.length;
          zoom.disabled = text.disabled = !images.length;
          el('.cd-scale').hidden = el('.cd-caption-opt').hidden = !images.length;
          tools();
          tip.textContent = scan || (!images.length ? 'Escolha uma imagem para este CD.' : opt.image && opt.disc
            ? 'O disco da foto já está no lugar. Arraste para ajustar.' : 'Arraste a imagem para ajustar o enquadramento.');
          redraw();
        }
        const move = (dx, dy) => {
          if (!bounds || busy) return;
          if (bounds.dx > .01) opt.x = u.clamp(opt.x - dx / bounds.dx, 0, 1);
          if (bounds.dy > .01) opt.y = u.clamp(opt.y - dy / bounds.dy, 0, 1);
          touched();
        };
        let drag;
        c.onpointerdown = e => {
          if (!e.isPrimary || e.button !== 0) return;
          drag = e;
          c.setPointerCapture(e.pointerId);
        };
        c.onpointermove = e => {
          if (drag?.pointerId !== e.pointerId) return;
          const scale = 1000 / c.clientWidth;
          move((e.clientX - drag.clientX) * scale, (e.clientY - drag.clientY) * scale);
          drag = e;
        };
        c.onlostpointercapture = () => { drag = null; };
        c.onkeydown = e => {
          const dir = { ArrowUp: [0,-1], ArrowDown: [0,1], ArrowLeft: [-1,0], ArrowRight: [1,0] }[e.key];
          if (!dir) return;
          e.preventDefault();
          e.stopPropagation();
          move(dir[0] * 24, dir[1] * 24);
        };
        zoom.oninput = () => { opt.zoom = +zoom.value; touched(); };
        text.onchange = () => { opt.text = text.checked; touched(); };
        // blob: a imagem escolhida. cover: a capa do álbum no lugar da foto do disco. Sem nenhum dos dois, volta ao começo.
        async function choose(blob, cover) {
          if (busy) return;
          busy = true;
          const from = document.activeElement;
          const controls = [zoom, text, ...box.querySelectorAll('[data-cd]'), el('.primary')];
          controls.forEach(b => { b.disabled = true; });
          let source;
          try {
            let next = defaults();
            if (blob) {
              source = await L.decodeImage(blob);
              if (!source) throw Error();
              next.image = await L.scaled(source, 1080);
              if (!next.image) throw Error();
              next.text = false;
              next.y = .5;
              const disc = discIn(source);
              if (disc?.sure) next.disc = disc; // é a foto de um disco: já entra encaixada
            }
            const loaded = await pictures(data, blob ? next : cover ? { cover } : null);
            if (closed) return release(loaded.images);
            if (blob && !loaded.opt.image) {
              release(loaded.images);
              throw Error();
            }
            release(images);
            ({ images, opt, info, scan } = loaded);
            own = !!(blob || cover);
            show();
          } catch {
            tip.textContent = 'Não foi possível abrir a imagem. Tente outra.';
          } finally {
            source?.close?.();
            busy = false;
            controls.forEach(b => { b.disabled = false; });
            zoom.disabled = text.disabled = !images.length;
            if (from.dataset.cd) (from.hidden ? el('.cd-ed-tools button + button:not([hidden])') || el('[data-cd=image]') : from).focus();
          }
        }
        el('[data-cd=image]').onclick = () => file.click();
        file.onchange = () => {
          const blob = file.files[0];
          if (blob) void choose(blob);
          file.value = '';
        };
        // O segundo toque de um toque duplo cairia no botão que acabou de entrar no lugar, desfazendo a troca.
        el('[data-cd=cover]').onclick = e => { if (e.detail < 2) void choose(null, true); };
        el('[data-cd=reset]').onclick = e => { if (e.detail < 2) void choose(null); };
        show();
      }
    });
    closed = true;
    release(images);
    if (!result || busy || (!own && !settings)) return;
    try {
      if (own) await store.put('kv', { k, v: opt });
      else await store.del('kv', k);
      updated(k);
      UI.toast(own ? 'Arte do CD salva neste aparelho.' : 'Arte original restaurada.');
    } catch {
      UI.toast('Não foi possível salvar a arte do CD. Confira o espaço disponível.');
    }
  }
  function updated(key) {
    if (key) {
      discs.delete('web:' + key.split(':')[2]);
      for (const id of cache.keys()) if (keyOf(JSON.parse(id)) === key) cache.delete(id);
    } else cache.clear();
    V.emit('cd-print', key);
  }
  V.rotulo = { updated, hasOriginal, edition, playing, render, sleeve, edit, keyOf, position, fit, discIn, titleLines, compose };
})();
