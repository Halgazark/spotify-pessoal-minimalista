/* Trilha · trecho.js
 * Cartão e vídeo com os versos escolhidos. Na letra sincronizada, as marcas dos versos recortam o áudio. A seleção pertence à música
 * que abriu a janela. Trocar de faixa não troca o conteúdo que vai sair. Nada é enviado por conta própria.
 */
(() => {
  const V = window.V;
  const { $, $$, esc, icon, fmtTime, clamp } = V.u;
  const L = V.lib;
  const P = V.player;
  const UI = V.ui;
  const MAX = 30; // segundos
  const LIMIT = 5; // versos seguidos
  const TAIL = .5; // margem para o fim do canto, em segundos
  const STEP = .25;
  const SIZE = 1080;
  const seconds = (x) => +x.toFixed(3);
  const clock = (x) => {
    const ms = Math.round(x * 1000) % 1000;
    return fmtTime(seconds(x)) + (ms ? ',' + String(ms).padStart(3, '0').replace(/0+$/, '') : '');
  };

  // Só capas salvas aqui. Uma imagem de fora tornaria impossível exportar o desenho em alguns navegadores.
  async function image(t) {
    const cover = L.coverOf(t);
    const url = L.coverURL(cover && cover.startsWith('w') ? t.cover : cover);
    if (!url || !url.startsWith('blob:')) return null;
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
      return img;
    } catch {
      return null;
    }
  }

  // A prévia é o mesmo desenho que sai no arquivo. O texto quebra por palavra e, se preciso, por letra.
  function artwork(canvas, title, artist, img) {
    const c = canvas.getContext('2d', { alpha: false });
    const css = getComputedStyle(canvas);
    const font = (size, weight = 800) => (c.font = `${weight} ${size}px ${css.fontFamily}`);
    const fits = (s, w) => c.measureText(s).width <= w;
    function name(s, size, weight, y) {
      font(size, weight);
      let short = s.slice(0, 120);
      while (short && !fits(short + (short === s ? '' : '…'), 710)) short = short.slice(0, -1);
      c.fillText(short + (short === s ? '' : '…'), 294, y);
    }
    function wrap(text, size) {
      font(size);
      const out = [];
      for (const part of text.split('\n')) {
        let row = '';
        for (const word of part.trim().split(/\s+/)) {
          if (row && !fits(row + ' ' + word, 920)) {
            out.push(row);
            row = '';
          }
          if (!fits(word, 920)) {
            for (const ch of word) {
              if (!fits(row + ch, 920)) {
                out.push(row);
                row = '';
              }
              row += ch;
            }
          } else row += (row ? ' ' : '') + word;
        }
        if (row) out.push(row);
      }
      return out;
    }
    function wave(x, y, k) {
      c.save();
      c.translate(x, y);
      c.scale(k, k);
      c.strokeStyle = css.color;
      c.lineWidth = 2.4;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(0, 0);
      c.bezierCurveTo(6, -11, 9, 11, 16, 0);
      c.stroke();
      c.restore();
    }
    // O fundo, a capa e os créditos são iguais em todos os quadros.
    const grad = c.createLinearGradient(0, 0, SIZE * .6, SIZE);
    grad.addColorStop(0, css.backgroundColor);
    grad.addColorStop(1, css.borderBottomColor);
    c.fillStyle = grad;
    c.fillRect(0, 0, SIZE, SIZE);
    c.save();
    c.beginPath();
    if (c.roundRect) c.roundRect(76, 76, 180, 180, 22);
    else c.rect(76, 76, 180, 180);
    c.clip();
    c.fillStyle = css.borderTopColor;
    c.fillRect(76, 76, 180, 180);
    if (img) {
      const side = Math.min(img.width, img.height);
      c.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 76, 76, 180, 180);
    } else wave(118, 166, 6);
    c.restore();
    c.fillStyle = css.color;
    name(title, 52, 800, 158);
    c.globalAlpha = .8;
    name(artist, 42, 600, 216);
    c.globalAlpha = 1;
    wave(80, 974, 4);
    font(46);
    c.fillText('Trilha', 166, 989);
    const base = document.createElement('canvas');
    base.width = base.height = SIZE;
    base.getContext('2d').drawImage(canvas, 0, 0);
    let last;
    const frame = (text, time, progress) => {
      if (last !== text) {
        if (text.length > 1200) return false;
        let size = 88;
        let rows = wrap(text, size);
        while (rows.length * size * 1.16 > 560 && size > 32) rows = wrap(text, size -= 4);
        if (rows.length * size * 1.16 > 560) return false;
        c.drawImage(base, 0, 0);
        c.textAlign = 'left';
        c.textBaseline = 'middle';
        rows.forEach((s, i) => c.fillText(s, 76, 565 + (i - (rows.length - 1) / 2) * size * 1.16));
        c.textBaseline = 'alphabetic';
        last = text;
      }
      c.drawImage(base, 0, 860, SIZE, 220, 0, 860, SIZE, 220);
      c.globalAlpha = .24;
      c.fillRect(76, 886, 928, 5);
      c.globalAlpha = 1;
      if (progress != null) c.fillRect(76, 886, 928 * progress, 5);
      c.textAlign = 'right';
      font(40, 700);
      c.fillText(time, 1004, 989);
      return true;
    };
    return frame;
  }

  const movieType = () => {
    if (!window.MediaRecorder || !window.AudioContext || !HTMLCanvasElement.prototype.captureStream) return '';
    const types = ['video/mp4;codecs=avc1.42E028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'];
    return types.find((type) => MediaRecorder.isTypeSupported(type));
  };

  // O áudio vai só para a gravação, sem passar pelos alto-falantes, pela fila ou pela contagem de escutas.
  // O relógio do áudio escolhe o verso de cada quadro. O corte termina no próprio nó de áudio.
  async function record(t, loaded, canvas, start, end, draw, signal) {
    const type = movieType();
    if (!type) throw Error('Este navegador não grava vídeos. Tente o Chrome ou o Safari atualizado.');
    if (!loaded && t.src === 'demo') throw Error('Toque a música de exemplo antes de recortar o áudio.');
    const low = UI.mobile.matches || navigator.deviceMemory < 4;
    // No celular, abra o contexto no próprio toque. Tanto a pasta quanto o áudio podem exigir esse gesto.
    const ctx = new AudioContext();
    let stream, timer;
    try {
      const [file] = await Promise.all([loaded || L.getFile(t, true).catch(() => null), ctx.resume()]);
      signal.throwIfAborted();
      if (!file) throw Error('Não foi possível abrir a música. Confira a permissão da pasta.');
      if (file.size > (low ? 64 : 128) * 1048576 || t.duration > (low ? 480 : 900))
        throw Error('A música é grande demais para preparar o vídeo neste aparelho.');
      const bytes = await file.arrayBuffer();
      signal.throwIfAborted();
      const buffer = await ctx.decodeAudioData(bytes).catch(() => null);
      signal.throwIfAborted();
      if (!buffer || buffer.duration <= start) throw Error('Este navegador não conseguiu ler o áudio desse trecho.');
      const length = Math.min(end, buffer.duration) - start;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const dest = ctx.createMediaStreamDestination();
      source.connect(dest);
      draw(0);
      stream = canvas.captureStream(15);
      stream.addTrack(dest.stream.getAudioTracks()[0]);
      const writer = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2400000, audioBitsPerSecond: 128000 });
      const chunks = [];
      await new Promise((resolve, reject) => {
        const stop = () => {
          clearInterval(timer);
          if (writer.state !== 'inactive') writer.stop();
        };
        signal.addEventListener('abort', stop, { once: true });
        writer.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        writer.onerror = () => reject(Error('O navegador interrompeu a gravação. Tente um trecho menor.'));
        writer.onstop = resolve;
        // O gravador só entrega pacotes completos. Mantenha a entrada ativa com silêncio
        // por mais dois pacotes de Opus (60 ms cada), sem ler nada além do recorte.
        const silence = ctx.createConstantSource();
        silence.offset.value = 0;
        silence.connect(dest);
        silence.onended = stop;
        writer.start();
        const began = ctx.currentTime;
        source.start(began, start, length);
        silence.start(began + length);
        silence.stop(began + length + .12);
        timer = setInterval(() => {
          try {
            draw(Math.min(length, ctx.currentTime - began));
          } catch (e) {
            reject(e);
            stop();
          }
        }, 60);
      });
      signal.throwIfAborted();
      if (!chunks.length) throw Error('O vídeo ficou vazio. Tente outro trecho.');
      return new Blob(chunks, { type: type.split(';')[0] });
    } finally {
      clearInterval(timer);
      if (stream) for (const track of stream.getTracks()) track.stop();
      if (ctx.state !== 'closed') await ctx.close();
    }
  }

  // A ponte dos APKs 2.0 e 2.1 só grava texto. Uma página local leva o próprio trecho e um link para
  // salvá-lo no navegador. O arquivo de música e o caminho dele nunca entram na página.
  function savePage(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const src = reader.result;
      const media = file.type === 'image/png' ? `<img alt="Cartão com letra" src="${src}">` : `<video controls playsinline src="${src}"></video>`;
      const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Trecho · Trilha</title>
        <style>body{font:18px system-ui;text-align:center;color-scheme:light dark;background:Canvas;color:CanvasText}img,video{display:block;width:min(100%,72vh);margin:1em auto}a{display:inline-block;padding:1em}</style>
        ${media}<a download="${esc(file.name)}" id="salvar">Salvar ${file.type.split('/')[1].toUpperCase()}</a>
        <script>document.getElementById('salvar').href=document.querySelector('video,img').src<\/script></html>`;
      V.plat.saveFile('trilha-trecho.html', html, 'text/html');
    };
    reader.onerror = () => UI.toast('Não foi possível salvar o trecho.');
    reader.readAsDataURL(file);
  }

  // Uma prévia por vez. Pausar ou fechar a prévia devolve a música que ela pausou, se continua sendo a mesma.
  let preview = null;
  V.on('state', () => preview && P.isPlaying() && preview.pause());
  V.on('track', () => preview && preview.pause());

  async function open(t) {
    if (!t || P.current !== t.id) return;
    const loaded = P.currentFile?.();
    const position = Math.max(0, P.time());
    const current = V.verso.id === t.id && V.verso.lines?.[V.verso.i];
    const duration = seconds(P.duration() || t.duration || 0);
    const lyr = V.verso.id === t.id ? { synced: V.verso.lines, text: V.verso.text } : await L.lyricsOf(t);
    const timed = lyr?.synced?.some((l) => l.s.trim()) ? lyr.synced : null;
    const lines = (timed || String(lyr?.text || '').split(/\r?\n/).map((s) => ({ s }))).filter((l) => l.s.trim());
    const title = t.title || t.name || 'Sem título';
    const artist = L.artistName(t);
    const native = V.nativo.on;
    const has = !!lines.length;
    const canClip = isFinite(duration) && (timed ? duration > 0 : duration >= 1);
    let video = !has;
    let first = timed ? Math.max(0, V.verso.lineAt(lines, current?.t ?? position)) : 0;
    let last = first;
    let start = 0, end = 0;
    let tail = null; // volta ao ajuste automático ao mudar os versos
    let cues = null; // só as marcas entre os versos escolhidos, incluindo pausas instrumentais
    let frame, box, file, controller, url, playing, returnTo;
    let serial = 0;
    const find = (s) => $(s, box);
    const at = (time) => cues[V.verso.lineAt(cues, time)]?.s || '♪';
    const selection = () => has ? lines.slice(first, last + 1).map((l) => l.s).join('\n') : find('.tr-note').value.trim();
    const quote = () => `${selection()}\n\n${title} — ${artist}${timed ? ' · ' + fmtTime(lines[first].t) : ''}`;
    const announce = (s) => (find('.tr-msg').textContent = s);
    const label = (s) => (find('.tr-make').innerHTML = icon('play') + esc(s));
    const playerStop = () => {
      const player = find('video');
      player.pause();
      if (preview === player) preview = null;
      if (playing && returnTo === P.current && !P.isPlaying()) P.play();
      playing = false;
    };
    function clear() {
      serial++;
      file = null;
      if (url) {
        playerStop();
        find('video').removeAttribute('src');
        URL.revokeObjectURL(url);
        url = null;
      }
      find('video').hidden = true;
      find('canvas').hidden = false;
      find('.tr-share').hidden = find('.tr-save').hidden = true;
      find('.tr-make').hidden = !video || !canClip || !frame || (!has && !selection());
      find('.tr-copy').hidden = video;
      announce('');
    }
    function ready(blob) {
      if (!blob || !blob.size) return announce('Não foi possível preparar o arquivo.');
      const ext = blob.type.split('/')[1];
      const name = title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').trim().slice(0, 64) || 'Trilha';
      file = new File([blob], `${name} - trecho.${ext}`, { type: blob.type });
      let direct = false;
      try {
        direct = !native && !!navigator.share && !!navigator.canShare?.({ files: [file] });
      } catch {}
      const share = find('.tr-share');
      share.hidden = !direct && (video || !navigator.share);
      share.dataset.text = direct ? '' : '1';
      share.textContent = direct ? 'Compartilhar' : 'Enviar texto';
      const save = find('.tr-save');
      save.hidden = false;
      save.classList.toggle('primary', share.hidden);
      save.textContent = native ? 'Salvar página' : 'Salvar ' + (ext === 'webm' ? 'WebM' : ext.toUpperCase());
      if (native) announce('Abra a página salva no navegador para baixar o ' + ext.toUpperCase() + '.');
      if (video) {
        find('.tr-make').hidden = true;
        find('canvas').hidden = true;
        const player = find('video');
        player.src = url = URL.createObjectURL(file);
        player.hidden = false;
      }
    }
    // A marca seguinte indica quando entra a próxima linha, não quando termina a voz.
    // O áudio pode ir um pouco além da marca. A legenda fica no último verso escolhido.
    function cutFromLyrics() {
      const from = timed.indexOf(lines[first]);
      const until = timed.indexOf(lines[last]) + 1;
      cues = timed.slice(from, until);
      start = cues[0].t;
      end = Math.min(timed[until]?.t ?? duration, duration);
      const tooLong = seconds(end - start) > MAX;
      if (tooLong && first === last) end = start + MAX;
      const valid = lines[last].t < end;
      const room = clamp(seconds(Math.min(duration, start + MAX) - end), 0, 3);
      // Em passagens rápidas a margem pode trazer uma palavra inteira do próximo verso.
      if (tail == null) {
        const nextSpan = seconds((timed[until + 1]?.t ?? duration) - end);
        const quick = seconds(end - lines[last].t) < 1 || (timed[until]?.s && nextSpan < 1);
        tail = quick ? 0 : Math.min(TAIL, nextSpan);
      }
      tail = clamp(seconds(tail), 0, room);
      end = seconds(end + tail);
      find('.tr-final').hidden = !valid || !room;
      find('.tr-final b').textContent = 'Final +' + String(tail).replace('.', ',') + ' s';
      find('.tr-less').disabled = !tail;
      find('.tr-more').disabled = tail >= room;
      find('.tr-cut output').textContent = valid ? clock(start) + ' – ' + clock(end) : '';
      if (!valid || (tooLong && first !== last)) {
        find('.tr-make').hidden = true;
        if (!draw()) frame('♪', '', null);
        announce(valid ? 'A seleção passa de 30 segundos. Escolha menos versos.' : 'Os tempos desses versos estão fora da música. Escolha outro trecho.');
        return false;
      }
      if (tooLong) announce('O vídeo inclui os primeiros 30 segundos deste verso.');
      return true;
    }
    function draw(dt = 0) {
      const time = video ? start + dt : lines[first]?.t;
      const text = video && timed ? at(time) : selection() || '♪';
      const stamp = time == null ? '' : video ? fmtTime(time) : clock(time);
      if (!dt) find('canvas').setAttribute('aria-label', [title, artist, text, stamp].join(' · '));
      return frame(text, stamp, video && end > start ? dt / (end - start) : null);
    }
    function paint() {
      clear();
      if (controller || !frame) return;
      if (video && !canClip) return announce('Abra uma música com duração conhecida para recortar o áudio.');
      if (video && timed && !cutFromLyrics()) return;
      if (!draw()) {
        frame('♪', '', null);
        find('.tr-make').hidden = true;
        return announce('O texto não cabe. Escolha um trecho menor.');
      }
      if (video) return label(`Gerar vídeo de ${String(seconds(end - start)).replace('.', ',')} s`);
      const my = serial;
      find('canvas').toBlob((blob) => {
        if (my === serial && box.isConnected) ready(blob);
      }, 'image/png');
    }
    function range() {
      const slider = (sel, min, max, val) => {
        const x = find(sel);
        x.step = '0.001';
        x.min = seconds(min);
        x.max = seconds(max);
        x.value = val;
        x.style.setProperty('--p', (100 * (val - min)) / (max - min || 1) + '%');
        x.setAttribute('aria-valuetext', clock(val));
        x.previousElementSibling.textContent = clock(val);
      };
      slider('.tr-start', 0, duration - 1, start);
      slider('.tr-end', start + 1, Math.min(duration, start + MAX), end);
      paint();
    }
    function choose() {
      for (const b of $$('.tr-lines button', box)) {
        const i = +b.dataset.line;
        b.setAttribute('aria-pressed', String(first <= i && i <= last));
        b.tabIndex = i === first ? 0 : -1;
      }
      find('.tr-count').textContent = `${last - first + 1} / ${LIMIT}`;
      paint();
    }
    // Sem tempos na letra, a pessoa escolhe o intervalo de áudio na mão.
    function mode(toVideo) {
      video = toVideo;
      find('.tr-card').setAttribute('aria-pressed', String(!video));
      find('.tr-clip').setAttribute('aria-pressed', String(video));
      find('.tr-choose').hidden = !has;
      find('.tr-cut').hidden = !video || !timed || !canClip;
      find('.tr-times').hidden = !video || !!timed || !canClip;
      find('.tr-fixed').hidden = !video || !!timed || !has;
      find('.tr-none').hidden = !video || has;
      if (video && canClip && !timed) {
        start = clamp(Math.floor(position), 0, duration - 1);
        end = Math.min(duration, start + 15);
        range();
      } else paint();
      if (!find('.tr-choose').hidden) {
        const list = find('.tr-lines');
        const b = list.children[first];
        list.scrollTop = b.offsetTop - (list.clientHeight - b.offsetHeight) / 2;
      }
    }
    const abort = () => controller?.abort();
    const onHide = () => document.hidden && abort();
    async function make() {
      if (controller) return abort();
      if (!video || !frame || !canClip || document.hidden || find('.tr-make').hidden) return;
      controller = new AbortController();
      const { signal } = controller;
      const lock = (on) => {
        for (const el of $$('.tr-modes button, .tr-lines button, .tr-final button, input, textarea', box)) el.disabled = on;
      };
      lock(true);
      label('Cancelar');
      announce('Preparando o áudio…');
      let blob;
      let message = '';
      try {
        let second = -1;
        blob = await record(t, loaded, find('canvas'), start, end, (dt) => {
          if (!draw(dt)) throw Error('Um verso não cabe no vídeo. Escolha outro trecho.');
          if (Math.floor(dt) !== second) {
            second = Math.floor(dt);
            announce(`Mantenha a tela aberta · ${second} de ${Math.ceil(seconds(end - start))} s`);
          }
        }, signal);
      } catch (e) {
        message = signal.aborted ? 'Gravação cancelada.' : e instanceof DOMException ? 'Não foi possível gravar neste navegador.' : e.message;
      } finally {
        controller = null;
        lock(false);
      }
      if (!box.isConnected) return;
      paint();
      if (blob && !signal.aborted) ready(blob);
      else announce(message);
    }
    async function share() {
      const text = !!find('.tr-share').dataset.text;
      if (!file) return;
      try {
        await navigator.share(text ? { title, text: quote() } : { files: [file] });
      } catch (e) {
        if (e.name !== 'AbortError') announce('Não foi possível compartilhar. Use o botão de salvar.');
      }
    }
    async function copy() {
      const text = quote();
      try {
        await navigator.clipboard.writeText(text);
        announce('Trecho copiado.');
      } catch {
        UI.dialog({ title: 'Selecione e copie', body: `<textarea class="field" rows="5" readonly aria-label="Trecho">${esc(text)}</textarea>`,
          actions: [{ label: 'Fechar' }], onOpen: (dlg) => $('textarea', dlg).select() });
      }
    }
    await UI.dialog({
      title: 'Compartilhar trecho',
      cls: 'trecho',
      focus: has ? '.tr-card' : '.tr-close',
      body: `<button class="ib tr-close" aria-label="Fechar" data-choice="fechar">${icon('x')}</button>
        <div class="seg tr-modes" role="group" aria-label="Formato" ${has ? '' : 'hidden'}>
          <button class="tr-card">Cartão</button><button class="tr-clip">Vídeo com áudio</button>
        </div>
        <div class="tr-main">
          <div class="tr-art"><canvas width="${SIZE}" height="${SIZE}" role="img"></canvas><video controls playsinline hidden aria-label="Ouvir e ver o trecho"></video></div>
          <div class="tr-controls">
            <div class="tr-choose" hidden>
              <div class="tr-help"><span>Até ${LIMIT} versos seguidos</span><b class="tr-count" aria-live="polite"></b></div>
              <div class="tr-lines" role="group" aria-label="Escolher versos">${lines.map((l, i) => `<button data-line="${i}">${icon('check')}<span>${esc(l.s)}</span></button>`).join('')}</div>
              <div class="tr-cut" hidden>
                <span>${icon('clock')}<output aria-label="Intervalo do vídeo"></output></span>
                <div class="tr-final" role="group" aria-label="Ajustar o final do canto" hidden>
                  <button class="ib tr-less" aria-label="Diminuir a margem final em 0,25 segundo">${icon('minus')}</button>
                  <b></b>
                  <button class="ib tr-more" aria-label="Aumentar a margem final em 0,25 segundo">${icon('plus')}</button>
                </div>
              </div>
              <p class="tr-fixed" hidden>Sem tempos na letra, os versos ficam fixos.</p>
            </div>
            <label class="tr-none" hidden>Sem letra na música. Digite os versos para o vídeo.<textarea class="field tr-note" maxlength="320" aria-label="Versos para o vídeo"></textarea></label>
            <div class="tr-times" hidden>
              <p>Escolha até ${MAX} segundos.</p>
              <label>Início <b></b><input type="range" class="range tr-start" aria-label="Início"></label>
              <label>Fim <b></b><input type="range" class="range tr-end" aria-label="Fim"></label>
            </div>
          </div>
        </div>
        <p class="tr-msg" role="status"></p>
        <div class="tr-actions">
          <button class="btn tr-copy" hidden>Copiar texto</button>
          <button class="btn tr-save" hidden></button>
          <button class="btn primary tr-share" hidden></button>
          <button class="btn primary tr-make" hidden></button>
        </div>`,
      onOpen(el) {
        box = el;
        const canvas = find('canvas');
        canvas.style.setProperty('--tint', UI.tintOf(L.coverOf(t), t.album || title));
        const player = find('video');
        player.addEventListener('play', () => {
          preview = player;
          playing = P.isPlaying();
          returnTo = P.current;
          if (playing) P.pause();
          player.volume = P.level(t);
          player.muted = P.audio.muted;
        });
        player.addEventListener('pause', () => preview === player && playerStop());
        find('.tr-card').onclick = () => video && mode(false);
        find('.tr-clip').onclick = () => !video && mode(true);
        find('.tr-lines').onclick = (e) => {
          const b = e.target.closest('button');
          if (!b) return;
          const i = +b.dataset.line;
          if ((i === first - 1 || i === last + 1) && last - first + 1 === LIMIT)
            return announce('Você já marcou cinco versos. Desmarque o primeiro ou o último para escolher outro.');
          if (i === first && first < last) first++;
          else if (i === last && first < last) last--;
          else if (i === first - 1) first = i;
          else if (i === last + 1) last = i;
          else first = last = i;
          tail = null;
          choose();
        };
        find('.tr-less').onclick = () => { tail -= STEP; paint(); };
        find('.tr-more').onclick = () => { tail += STEP; paint(); };
        find('.tr-lines').onkeydown = (e) => {
          const b = e.target.closest('button');
          if (!b || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
          e.preventDefault();
          const list = b.parentNode;
          const next = { ArrowUp: b.previousElementSibling, ArrowDown: b.nextElementSibling, Home: list.firstElementChild, End: list.lastElementChild }[e.key];
          if (!next) return;
          list.querySelector('[tabindex="0"]').tabIndex = -1;
          next.tabIndex = 0;
          next.focus();
        };
        find('.tr-note').oninput = paint;
        // O teclado permite acertar o segundo. Os tempos da letra preservam os milissegundos originais.
        for (const slider of $$('.tr-times input', box)) {
          slider.onkeydown = (e) => {
            if (!/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
            e.preventDefault();
            const dir = /Left|Down/.test(e.key) ? -1 : 1;
            slider.value = +slider.value + dir * (e.shiftKey ? .1 : 1);
            slider.dispatchEvent(new Event('input'));
          };
        }
        find('.tr-start').oninput = (e) => {
          const span = end - start;
          start = Math.min(Math.round(+e.target.value * 10) / 10, duration - 1);
          end = Math.min(duration, start + span);
          range();
        };
        find('.tr-end').oninput = (e) => {
          end = clamp(Math.round(+e.target.value * 10) / 10, start + 1, Math.min(duration, start + MAX));
          range();
        };
        find('.tr-make').onclick = make;
        find('.tr-copy').onclick = copy;
        find('.tr-share').onclick = share;
        find('.tr-save').onclick = async () => {
          if (!file) return;
          if (native) return savePage(file);
          const r = await V.plat.saveFile(file.name, file, file.type);
          if (r !== 'saved') announce('Não foi possível salvar neste navegador.');
        };
        document.addEventListener('visibilitychange', onHide);
        choose();
        mode(video);
        Promise.all([image(t), document.fonts.ready]).then(([img]) => {
          if (!box.isConnected) return;
          frame = artwork(canvas, title, artist, img);
          paint();
        });
      },
    });
    abort();
    document.removeEventListener('visibilitychange', onHide);
    clear();
  }
  V.trecho = { open };
})();
