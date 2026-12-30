/* Trilha · equalizador.js
 * O equalizador deste aparelho: o texto das curvas guardado, a curva que cada música usa, o liga e desliga, a
 * intensidade, a prévia do editor e as cópias anteriores. O formato do texto e as contas são de curvas.js; o som,
 * de som.js; as telas, de equalizador-tela.js.
 *
 * Toda mudança no texto passa por V.eq.commit(linhas, motivo): guarda antes uma cópia do que havia, grava, aplica
 * na música que toca e avisa as telas (evento "eq"). Com o texto gravado, avisa os aparelhos conectados (evento
 * "eq-texto", ouvido por sync.js).
 */
(() => {
  const V = window.V;
  const { u, store } = V;
  const C = V.curvas;
  const L = V.lib;
  const P = V.player;
  const COPIES = 10;

  const E = {
    lines: [],
    data: C.parse([]),
    ver: 0, // sobe a cada texto novo: uma tela que ficou com o anterior percebe
    at: 0, // quando o texto mudou pela última vez
    on: true,
    pct: 100, // intensidade
    copies: [], // [{ at, why, text }], a mais recente primeiro
    trying: null, // os valores do editor, enquanto a prévia toca
    bare: false, // comparando: a música toca sem a curva, no mesmo volume
    now: null, // a música atual: { track, kind, rule, name, label, gains, real, pre }
  };

  /* ---------- a curva de cada música ---------- */
  // As regras de cada nome de artista, na ordem do texto: a maioria das músicas não tem nenhuma.
  let byName = new Map();
  function take(lines) {
    E.lines = lines;
    E.data = C.parse(lines);
    E.ver++;
    byName = new Map();
    for (const r of E.data.rules) for (const n of r.names) (byName.get(n) || byName.set(n, []).get(n)).push(r);
  }
  // Os mesmos artistas se repetem na biblioteca inteira.
  const memo = new Map();
  function keyOf(name) {
    let k = memo.get(name);
    if (k === undefined) {
      if (memo.size > 20000) memo.clear();
      memo.set(name, (k = C.key(name)));
    }
    return k;
  }
  // Os nomes por que uma música pode ser chamada numa regra: cada artista dela e o texto inteiro, como aparece.
  const namesOf = (t) => [...new Set([...L.artistsOf(t), L.artistName(t)])];
  const labelOf = (name) => {
    const it = E.data.info.get(name);
    return name === C.FLAT || !it ? 'Sem equalização' : it.own ? 'Curva própria' : name;
  };
  // kind: 'song' (a regra é da música), 'artist' (é de todas do artista) ou null (sem regra: sem equalização).
  function find(names, title) {
    const found = new Set(names.flatMap((n) => byName.get(keyOf(n)) || []));
    const rule = found.size ? C.pick([...found].sort((a, b) => a.line - b.line), names, title) : null;
    const name = rule ? rule.curve : C.FLAT;
    return { rule, kind: rule ? (rule.song == null ? 'artist' : 'song') : null, name, label: labelOf(name), gains: E.data.curves.get(name) || null };
  }
  const of = (t) => ({ track: t || null, ...(t ? find(namesOf(t), t.title) : find([], '')) });
  // A que vale para todas de um artista. Sem título, nenhuma regra de música serve.
  const ofArtist = (name) => find([name], '');
  // O que se ouve: a curva da música, ou a do editor, com a intensidade. real null: o som do arquivo, sem mudar nada.
  function decide(t) {
    const it = of(t);
    const gains = t ? E.trying || it.gains : null;
    const real = E.on && !C.isFlat(gains) ? C.scale(gains, E.pct) : null;
    return { ...it, real: C.isFlat(real) ? null : real, pre: C.preamp(real) };
  }
  // Quais músicas da biblioteca cada regra pega: Map linha → [ids]. Refeito quando as curvas ou a biblioteca mudam.
  let used = null;
  function usage() {
    const k = `${E.ver}:${L.ver}`;
    if (!used || used.k !== k) {
      const by = new Map();
      for (const t of L.tracks.values()) {
        const { rule } = of(t);
        if (rule) (by.get(rule.line) || by.set(rule.line, []).get(rule.line)).push(t.id);
      }
      used = { k, by };
    }
    return used.by;
  }

  /* ---------- aplicar ---------- */
  // Uma troca suave leva 60 ms: arrastando um controle, uma de cada vez.
  const sound = u.throttle(() => V.som.set(E.now && E.now.real, false, E.bare), 90);
  // Sem nenhuma curva para usar, o som nem passa pelo caminho do equalizador (som.js).
  const need = () => E.on && E.pct > 0 && (!!E.trying || E.data.rules.some((r) => !C.isFlat(E.data.curves.get(r.curve))));
  function apply() {
    E.now = decide(L.tracks.get(P.current));
    if (!E.now.real) E.bare = false; // sem curva, não há com o que comparar
    V.som.use = need();
    sound();
    V.som.start();
    V.emit('eq');
  }
  // A curva entra junto com o arquivo da música (player.js), e não quando o nome dela aparece na tela: até lá,
  // quem toca é a anterior.
  const swap = () => V.som.set(E.now && E.now.real, true);
  V.on('track', (t) => {
    E.trying = null; // a prévia é da música que tocava
    E.bare = false; // e a comparação também
    E.now = decide(t);
    V.som.use = need();
  });
  // Uma música lida de novo pode ter mudado de nome ou de artista.
  V.on('library', () => {
    const was = E.now;
    const now = of(L.tracks.get(P.current));
    if (was && was.track && now.track && (was.name !== now.name || was.kind !== now.kind)) apply();
  });

  /* ---------- guardar ---------- */
  const oops = (msg) => Object.assign(new Error(msg), { code: 'curvas' });
  // why: o que a pessoa fez, para a lista de cópias ('colar', 'curva', 'escolha', 'excluir', 'arquivo', 'copia',
  // 'desfazer', 'backup' ou 'aparelho'). Devolve false se o texto já era esse.
  let pending = Promise.resolve();
  function commit(lines, why) {
    const next = pending.then(() => writeLines(lines, why));
    pending = next.catch(() => {});
    return next;
  }
  async function writeLines(lines, why) {
    const before = { lines: E.lines, copies: E.copies, at: E.at, text: C.text(E.lines) };
    const text = C.text(lines);
    if (text === before.text) return false;
    // O que chega sozinho de outro aparelho, em seguida, vale uma cópia só: não empurra para fora as da pessoa.
    const last = E.copies[0];
    const same = why === 'aparelho' && last && last.why === why && Date.now() - last.at < 3600e3;
    if (before.text && !same) E.copies = [{ at: Date.now(), why, text: before.text }, ...E.copies].slice(0, COPIES);
    take(lines); // antes de gravar: outra mudança em seguida já parte desta
    E.at = Date.now();
    const ver = E.ver;
    E.bare = false; // o que acaba de mudar é para ser ouvido
    apply();
    try {
      await store.putMany('kv', [{ k: 'eq:copias', v: E.copies }, { k: 'eq:texto', v: text }, { k: 'eq:quando', v: E.at }]);
    } catch (e) {
      if (E.ver === ver) {
        E.copies = before.copies;
        E.at = before.at;
        take(before.lines);
        apply();
      }
      V.emit('eq-texto', why);
      throw oops(store.isFull(e) ? 'Não deu para gravar: este aparelho está sem espaço.' : 'Não deu para gravar neste aparelho. Tente de novo.');
    }
    V.emit('eq-texto', why);
    return true;
  }
  const saveMode = () => store.setKv('eq:modo', { on: E.on, pct: E.pct });
  function setOn(on) {
    E.on = !!on;
    saveMode();
    apply();
  }
  function setPct(pct) {
    E.pct = u.clamp(Math.round(pct / 5) * 5 || 0, 0, 150);
    E.bare = false;
    saveMode();
    apply();
  }
  // A curva do editor na música que toca, sem salvar; null volta para a dela.
  function attempt(gains) {
    if (!gains && !E.trying && !E.bare) return;
    E.trying = gains;
    E.bare = false; // um ajuste novo é para ser ouvido
    apply();
  }
  // Ouvir a música sem a curva dela (ou sem a do editor), no mesmo volume, para comparar; false volta para a curva.
  function compare(bare) {
    if (!!bare === E.bare) return;
    E.bare = !!bare;
    apply();
  }

  async function load() {
    const [text, mode, copies, at] = await Promise.all([store.kv('eq:texto', '', true), store.kv('eq:modo', null, true), store.kv('eq:copias', [], true), store.kv('eq:quando', 0, true)]);
    take(C.lines(typeof text === 'string' ? text : ''));
    E.copies = Array.isArray(copies) ? copies.filter((c) => c && typeof c.text === 'string') : [];
    E.at = +at || 0;
    if (mode) {
      E.on = mode.on !== false;
      E.pct = Number.isFinite(mode.pct) ? u.clamp(mode.pct, 0, 150) : 100;
    }
    V.som.use = need();
  }

  // Um backup restaurado: num aparelho sem curvas, o texto dele inteiro; senão, junta como um texto colado (de um
  // texto com erros, só o que vale). Devolve true se mudou algo.
  async function restore(text) {
    if (typeof text !== 'string' || !text.trim()) return false;
    const lines = C.lines(text);
    if (!E.lines.some((l) => l.trim())) return commit(lines, 'backup');
    return commit(C.paste(E.lines, C.parse(lines).errors.some((e) => !e.dup) ? C.exportText(lines, 'Do backup') : text).lines, 'backup');
  }

  V.eq = Object.assign(E, { of, ofArtist, namesOf, labelOf, usage, apply, swap, commit, setOn, setPct, attempt, compare, load, restore, text: () => C.text(E.lines), empty: () => !E.data.info.size && !E.data.rules.length });
})();
