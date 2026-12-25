/* Trilha · emenda.js
 * A troca de música com a tela do celular apagada.
 *
 * No Android, o Chrome só pode tocar fora da tela enquanto a notificação de mídia existe, e ela existe enquanto há um
 * <audio> tocando. Entre uma música e a seguinte o do player fica um instante sem nada: o Chrome tira a notificação, e
 * escondido ele não consegue pôr outra (desde o Android 17, nem tocar sem ela). A lista parava ali, às vezes.
 *
 * Aqui um segundo <audio>, com silêncio de verdade, segura a notificação só durante a passagem: entra quando faltam três
 * segundos e sai assim que a música seguinte já está tocando. O som da música não passa por ele, nem muda.
 * No computador e no app que toca a música ele mesmo (nativo.js) não existe esse problema, e nada disto acontece.
 */
(() => {
  const V = window.V;
  const { u } = V;
  const P = V.player;
  const audio = P.audio;
  const ANDROID = /Android/i.test(navigator.userAgent) && /Chrom/i.test(navigator.userAgent);
  const LEFT = 3; // segundos antes do fim
  let el = null;
  let offT = 0;

  // Dez segundos de silêncio, que se repetem: para o Chrome, um som com menos de cinco não merece notificação.
  function make() {
    const [rate, n] = [8000, 80000];
    const b = new DataView(new ArrayBuffer(44 + n * 2));
    const w = (o, s) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
    w(0, 'RIFF');
    b.setUint32(4, 36 + n * 2, true);
    w(8, 'WAVEfmt ');
    b.setUint32(16, 16, true);
    b.setUint16(20, 1, true);
    b.setUint16(22, 1, true);
    b.setUint32(24, rate, true);
    b.setUint32(28, rate * 2, true);
    b.setUint16(32, 2, true);
    b.setUint16(34, 16, true);
    w(36, 'data');
    b.setUint32(40, n * 2, true);
    const a = document.createElement('audio');
    a.loop = true;
    a.src = URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' }));
    return a;
  }

  // Começa a segurar. Quem espera segue assim que o silêncio toca ou, se ele demorar, em 300 ms.
  function hold() {
    clearTimeout(offT);
    offT = 0;
    if (!ANDROID || V.nativo.on) return Promise.resolve();
    el = el || make();
    if (!el.paused) return Promise.resolve();
    return Promise.race([el.play(), u.sleep(300)]).catch(() => {});
  }
  function drop() {
    clearTimeout(offT);
    offT = 0;
    if (el && !el.paused) el.pause();
  }

  audio.addEventListener('timeupdate', () => {
    if (!ANDROID || audio.paused) return;
    const left = audio.duration - audio.currentTime;
    if (left < LEFT) hold();
    else if (audio.currentTime > 1) drop();
  });
  // Acabou a lista, ou alguém pausou: solta. A espera é a da troca, que também passa por um instante sem música.
  V.on('state', () => {
    if (P.isOn()) {
      clearTimeout(offT);
      offT = 0;
    } else if (el && !el.paused && !offT) offT = setTimeout(drop, 800);
  });

  // needed: a música vai trocar com a tela apagada ou o app escondido (com ele à vista, a notificação volta sozinha).
  V.emenda = { hold, drop, needed: () => ANDROID && !V.nativo.on && document.hidden };
})();
