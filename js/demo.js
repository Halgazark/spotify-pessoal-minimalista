/* Trilha · demo.js
 * Biblioteca de exemplo para o primeiro uso: 6 álbuns fictícios com capas
 * desenhadas em canvas e músicas sintetizadas na hora (OfflineAudioContext → WAV).
 * Nada é baixado: o áudio nasce quando a música toca. Tudo fica marcado como exemplo
 * e sai sozinho quando a pessoa adiciona as próprias músicas.
 */
(() => {
  const V = window.V;
  const { u, store } = V;
  const L = V.lib;

  // Artistas e álbuns inventados para o exemplo.
  const ALBUMS = [
    {
      artist: 'Trio Maresia', album: 'Maré Mansa', year: 2024, genre: 'Lo-fi', palette: ['#0f4c5c', '#2a9d8f', '#e9f5f2', '#f4a261'], art: 'waves',
      tracks: [['Ondas Lentas', 70, 0], ['Farol Distante', 76, 5], ['Areia Morna', 66, 3]],
    },
    {
      artist: 'Ana Lume', album: 'Janela Aberta', year: 2025, genre: 'Pop', palette: ['#ff7a59', '#ffd166', '#fff4e6', '#7a2e3a'], art: 'sun',
      tracks: [['Manhã de Domingo', 96, 2], ['Café na Varanda', 88, 7], ['Bicicleta', 104, 9]],
    },
    {
      artist: 'Céu de Abril', album: 'Órbita Baixa', year: 2022, genre: 'Eletrônica', palette: ['#1b1f3b', '#5b5fc7', '#c9cbff', '#ff5d73'], art: 'orbit',
      tracks: [['Satélite', 112, 4], ['Gravidade Zero', 120, 10]],
    },
    {
      artist: 'Quarteto Lunar', album: 'Café Lunar', year: 2019, genre: 'Jazz', palette: ['#23243a', '#f2e9e4', '#c9ada7', '#e09f3e'], art: 'moon',
      tracks: [['Fase Crescente', 78, 16], ['Xícara Azul', 72, 18], ['Madrugada', 64, 20]],
    },
    {
      artist: 'Rio Fundo', album: 'Serra ao Longe', year: 2021, genre: 'Folk', palette: ['#264653', '#e9c46a', '#f4a261', '#fefae0'], art: 'hills',
      tracks: [['Estrada de Terra', 86, 22], ['Fogueira', 80, 24]],
    },
    {
      artist: 'Ana Lume', album: 'Noite na Cidade', year: 2023, genre: 'Pop', palette: ['#14213d', '#fca311', '#e5e5e5', '#ef476f'], art: 'city',
      tracks: [['Luzes da Avenida', 92, 12], ['Último Ônibus', 84, 14]],
    },
  ];

  // Letra de exemplo (original), sincronizada com "Manhã de Domingo".
  const LYRICS = {
    'Manhã de Domingo': `[00:02.80]Abre a janela, deixa o sol entrar
[00:07.80]O café já passou, o dia vai devagar
[00:12.80]Ninguém tem pressa, o relógio dormiu
[00:17.80]E a cidade inteira ainda nem sorriu
[00:22.80]Manhã de domingo, fica mais um pouco
[00:27.80]Uma música tocando, o resto é bem pouco
[00:32.80]Manhã de domingo, a semana que espere
[00:37.80]Quem escolhe a música é quem decide o que quer`,
  };

  /* ---------- capas ---------- */
  function drawCover(a, size = 720) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const [p0, p1, p2, p3] = a.palette;
    const s = size;
    if (a.art === 'waves') {
      const sky = g.createLinearGradient(0, 0, 0, s);
      sky.addColorStop(0, p2);
      sky.addColorStop(1, '#bfe3dc');
      g.fillStyle = sky;
      g.fillRect(0, 0, s, s);
      g.fillStyle = p3;
      g.beginPath();
      g.arc(s * 0.68, s * 0.34, s * 0.13, 0, Math.PI * 2);
      g.fill();
      for (let i = 0; i < 6; i++) {
        const y = s * (0.5 + i * 0.09);
        g.fillStyle = i % 2 ? p1 : p0;
        g.globalAlpha = 0.55 + i * 0.08;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= s; x += s / 40) g.lineTo(x, y + Math.sin(x / s * Math.PI * 3 + i) * s * 0.025);
        g.lineTo(s, s);
        g.lineTo(0, s);
        g.fill();
      }
      g.globalAlpha = 1;
    } else if (a.art === 'sun') {
      g.fillStyle = p2;
      g.fillRect(0, 0, s, s);
      g.fillStyle = p1;
      g.beginPath();
      g.arc(s * 0.5, s * 0.58, s * 0.3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = p0;
      g.beginPath();
      g.arc(s * 0.5, s * 0.58, s * 0.2, 0, Math.PI * 2);
      g.fill();
      // moldura de janela
      g.strokeStyle = p3;
      g.lineWidth = s * 0.035;
      g.strokeRect(s * 0.16, s * 0.16, s * 0.68, s * 0.68);
      g.beginPath();
      g.moveTo(s * 0.5, s * 0.16);
      g.lineTo(s * 0.5, s * 0.84);
      g.moveTo(s * 0.16, s * 0.5);
      g.lineTo(s * 0.84, s * 0.5);
      g.stroke();
    } else if (a.art === 'moon') {
      g.fillStyle = p0;
      g.fillRect(0, 0, s, s);
      const rnd = u.rng(7);
      g.fillStyle = p1;
      for (let i = 0; i < 40; i++) {
        g.globalAlpha = 0.25 + rnd() * 0.6;
        g.beginPath();
        g.arc(rnd() * s, rnd() * s * 0.6, s * (0.002 + rnd() * 0.004), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      g.fillStyle = p3;
      g.beginPath();
      g.arc(s * 0.5, s * 0.42, s * 0.24, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = p0;
      g.beginPath();
      g.arc(s * 0.6, s * 0.36, s * 0.22, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = p2;
      g.fillRect(0, s * 0.78, s, s * 0.22);
      g.fillStyle = p1;
      g.fillRect(s * 0.12, s * 0.78, s * 0.76, s * 0.012);
    } else if (a.art === 'hills') {
      const sky = g.createLinearGradient(0, 0, 0, s);
      sky.addColorStop(0, p3);
      sky.addColorStop(1, p1);
      g.fillStyle = sky;
      g.fillRect(0, 0, s, s);
      g.fillStyle = p2;
      g.beginPath();
      g.arc(s * 0.3, s * 0.42, s * 0.11, 0, Math.PI * 2);
      g.fill();
      const layers = [[0.55, p2, 0.5], [0.65, '#2a9d8f', 0.8], [0.75, p0, 1]];
      for (const [y, col, alpha] of layers) {
        g.fillStyle = col;
        g.globalAlpha = alpha;
        g.beginPath();
        g.moveTo(0, s);
        for (let x = 0; x <= s; x += s / 30) g.lineTo(x, s * y - Math.sin((x / s) * Math.PI * 1.6 + y * 9) * s * 0.07);
        g.lineTo(s, s);
        g.fill();
      }
      g.globalAlpha = 1;
    } else if (a.art === 'city') {
      const sky = g.createLinearGradient(0, 0, 0, s);
      sky.addColorStop(0, p0);
      sky.addColorStop(1, '#2b3a67');
      g.fillStyle = sky;
      g.fillRect(0, 0, s, s);
      g.fillStyle = p2;
      g.beginPath();
      g.arc(s * 0.76, s * 0.22, s * 0.07, 0, Math.PI * 2);
      g.fill();
      const rnd = u.rng(3);
      let x = 0;
      while (x < s) {
        const w = s * (0.08 + rnd() * 0.1);
        const h = s * (0.25 + rnd() * 0.4);
        g.fillStyle = '#0b1226';
        g.fillRect(x, s - h, w - s * 0.01, h);
        for (let wy = s - h + s * 0.03; wy < s - s * 0.04; wy += s * 0.045)
          for (let wx = x + s * 0.015; wx < x + w - s * 0.03; wx += s * 0.03) {
            if (rnd() < 0.45) continue;
            g.fillStyle = rnd() < 0.85 ? p1 : p3;
            g.fillRect(wx, wy, s * 0.012, s * 0.018);
          }
        x += w;
      }
    } else {
      const bg = g.createRadialGradient(s * 0.3, s * 0.3, 0, s * 0.5, s * 0.5, s * 0.75);
      bg.addColorStop(0, '#2b3170');
      bg.addColorStop(1, p0);
      g.fillStyle = bg;
      g.fillRect(0, 0, s, s);
      const rnd = u.rng(42);
      g.fillStyle = p2;
      for (let i = 0; i < 90; i++) {
        g.globalAlpha = 0.3 + rnd() * 0.7;
        g.fillRect(rnd() * s, rnd() * s, s * 0.004, s * 0.004);
      }
      g.globalAlpha = 1;
      g.strokeStyle = p2;
      g.lineWidth = s * 0.006;
      g.beginPath();
      g.ellipse(s * 0.5, s * 0.55, s * 0.36, s * 0.12, -0.35, 0, Math.PI * 2);
      g.stroke();
      g.fillStyle = p1;
      g.beginPath();
      g.arc(s * 0.5, s * 0.55, s * 0.17, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = p3;
      g.beginPath();
      g.arc(s * 0.79, s * 0.43, s * 0.035, 0, Math.PI * 2);
      g.fill();
    }
    return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
  }

  /* ---------- síntese ---------- */
  // Progressões em semitons a partir da tônica, com a qualidade de cada acorde.
  const MAJ7 = [0, 4, 7, 11];
  const MIN7 = [0, 3, 7, 10];
  const DOM7 = [0, 4, 7, 10];
  const KEYS = [
    { scale: [0, 2, 4, 7, 9], q: { 0: MAJ7, 2: MIN7, 4: MIN7, 5: MAJ7, 7: DOM7, 9: MIN7 }, progs: [[0, 7, 9, 5], [0, 9, 5, 7], [9, 5, 0, 7], [0, 5, 2, 7]] },
    { scale: [0, 3, 5, 7, 10], q: { 0: MIN7, 3: MAJ7, 5: MIN7, 7: MIN7, 8: MAJ7, 10: DOM7 }, progs: [[0, 8, 3, 10], [0, 5, 8, 7], [0, 10, 8, 10]] },
  ];
  const midi = (n) => 440 * 2 ** ((n - 69) / 12);

  // Gera uma faixa curta (≈ 40 s) a partir de uma semente.
  async function synth(seed, bpm) {
    const rate = 44100;
    const beat = 60 / bpm;
    const bars = Math.max(8, Math.round(40 / (beat * 4)));
    const dur = bars * beat * 4 + 2.5;
    const ctx = new OfflineAudioContext(2, Math.ceil(dur * rate), rate);
    const rnd = u.rng(seed * 7919 + 13);
    const root = 50 + Math.floor(rnd() * 7);
    const key = KEYS[rnd() < 0.45 ? 1 : 0];
    const scale = key.scale;
    const prog = key.progs[Math.floor(rnd() * key.progs.length)];
    const chordOf = (deg) => key.q[deg].map((x) => root + deg + x - (deg >= 7 ? 12 : 0));

    const master = ctx.createGain();
    master.gain.value = 0.7;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.connect(master);

    const env = (gainNode, t, a, d, peak) => {
      gainNode.gain.setValueAtTime(0, t);
      gainNode.gain.linearRampToValueAtTime(peak, t + a);
      gainNode.gain.exponentialRampToValueAtTime(0.0008, t + a + d);
    };
    const tone = (type, f, t, len, peak, pan = 0, out = lp) => {
      const o = ctx.createOscillator();
      const gn = ctx.createGain();
      const p = ctx.createStereoPanner();
      o.type = type;
      o.frequency.value = f;
      p.pan.value = pan;
      env(gn, t, Math.min(0.02, len / 4), len, peak);
      o.connect(gn).connect(p).connect(out);
      o.start(t);
      o.stop(t + len + 0.1);
    };
    const noise = ctx.createBuffer(1, rate, rate);
    const nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = rnd() * 2 - 1;
    const hat = (t, peak) => {
      const s = ctx.createBufferSource();
      s.buffer = noise;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 7000;
      const gn = ctx.createGain();
      env(gn, t, 0.002, 0.05, peak);
      s.connect(f).connect(gn).connect(master);
      s.start(t, rnd() * 0.5, 0.1);
    };
    const kick = (t) => {
      const o = ctx.createOscillator();
      const gn = ctx.createGain();
      o.frequency.setValueAtTime(120, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
      env(gn, t, 0.004, 0.32, 0.9);
      o.connect(gn).connect(master);
      o.start(t);
      o.stop(t + 0.4);
    };

    const intro = 1;
    for (let bar = 0; bar < bars; bar++) {
      const t0 = 0.3 + bar * beat * 4;
      const chord = chordOf(prog[bar % prog.length]);
      // acordes suaves
      chord.forEach((n, i) => {
        tone('triangle', midi(n), t0, beat * 4 - 0.05, 0.05, (i - 1.5) * 0.3);
        tone('sine', midi(n) * 1.003, t0, beat * 4 - 0.05, 0.03, (1.5 - i) * 0.3);
      });
      if (bar < intro) continue;
      // baixo
      tone('sine', midi(chord[0] - 12), t0, beat * 1.8, 0.32);
      tone('sine', midi(chord[0] - 12), t0 + beat * 2, beat * 1.8, 0.26);
      // bateria
      for (let b = 0; b < 4; b++) {
        const t = t0 + b * beat;
        if (b % 2 === 0) kick(t);
        hat(t + beat / 2, 0.12);
        if (b % 2 === 1) hat(t, 0.2);
      }
      // melodia pentatônica
      if (bar >= intro + 1 && bar < bars - 1) {
        for (let k = 0; k < 8; k++) {
          if (rnd() < 0.38) continue;
          const deg = scale[Math.floor(rnd() * scale.length)] + (rnd() < 0.3 ? 12 : 0);
          tone('square', midi(root + 12 + deg), t0 + (k * beat) / 2, beat * (rnd() < 0.3 ? 1 : 0.45), 0.035, rnd() * 0.6 - 0.3);
        }
      }
    }
    master.gain.setValueAtTime(0.7, dur - 2.6);
    master.gain.linearRampToValueAtTime(0, dur - 0.2);
    return wav(await ctx.startRendering());
  }

  function wav(buf) {
    const ch = buf.numberOfChannels;
    const n = buf.length;
    const out = new DataView(new ArrayBuffer(44 + n * ch * 2));
    const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
    out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true);
    out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * ch * 2, true);
    const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
    let o = 44;
    for (let i = 0; i < n; i++)
      for (let c = 0; c < ch; c++, o += 2) out.setInt16(o, Math.max(-1, Math.min(1, data[c][i])) * 0x7fff, true);
    return new Blob([out.buffer], { type: 'audio/wav' });
  }

  // Guarda só a última, para não acumular memória, e faz no máximo duas ao mesmo tempo: pulando várias em seguida, as que
  // ainda esperavam a vez nem começam (dezenas de uma vez derrubavam a página).
  const lanes = [Promise.resolve(), Promise.resolve()];
  let turn = 0;
  let last = null;
  function render(t) {
    if (!last || last.id !== t.id) {
      const me = (last = { id: t.id });
      const k = (turn = 1 - turn);
      me.song = lanes[k].then(() => {
        if (me === last) return synth(t.seed, t.bpm);
        throw new DOMException('A música foi pulada.', 'AbortError');
      });
      lanes[k] = me.song.catch(() => me === last && (last = null));
    }
    return last.song;
  }

  /* ---------- instalação ---------- */
  async function install() {
    const now = Date.now();
    let n = 0;
    const tracks = [];
    for (const [ai, a] of ALBUMS.entries()) {
      const blob = await drawCover(a);
      const bytes = blob ? new Uint8Array(await blob.arrayBuffer()) : null;
      const cover = bytes ? await L.coverFromBytes(bytes, 'image/png') : null;
      for (const [i, [title, bpm, seed]] of a.tracks.entries()) {
        n++;
        const bars = Math.max(8, Math.round(40 / ((60 / bpm) * 4)));
        tracks.push({
          id: 'demo-' + n, src: 'demo', seed: seed + ai * 11 + 1, bpm,
          path: `Exemplos/${a.artist}/${a.album}/${i + 1} ${title}.wav`, name: `${i + 1} ${title}.wav`,
          size: 0, mtime: 0, added: now - (ALBUMS.length - ai) * 6e4 - i,
          title, artists: [a.artist], albumArtist: a.artist, album: a.album, year: a.year,
          track: i + 1, trackTotal: a.tracks.length, disc: 1, discTotal: 1, genre: a.genre, compilation: false,
          duration: bars * (60 / bpm) * 4 + 2.5, codec: 'WAV', sampleRate: 44100, bits: 16, channels: 2, bitrate: 1411200, lossless: true,
          rgTrack: null, rgAlbum: null, cover, lyr: LYRICS[title] ? 2 : 0, plays: 0, lastPlayed: 0, liked: 0,
        });
        if (LYRICS[title]) await store.put('lyrics', { id: 'demo-' + n, text: LYRICS[title] }).catch(() => {});
      }
    }
    for (const t of tracks) L.tracks.set(t.id, t);
    await store.putMany('tracks', tracks).catch(() => {});
    await store.setKv('demoDone', true);
    L.changed();
    return tracks.length;
  }

  V.demo = { install, render, ALBUMS };
})();
