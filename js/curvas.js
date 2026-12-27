/* Trilha · curvas.js
 * As curvas do equalizador como texto: ler, escolher a curva de cada música, colar, excluir, exportar e
 * juntar com outro aparelho. Só texto e contas: nada de tela, de som nem de banco (isso é de som.js e de
 * equalizador.js). Testes em tests/curvas.test.mjs.
 *
 * O formato (docs/ARQUITETURA.md, seção "Equalizador"):
 *   curva nome = -4 -1 +1 0 +1 +1 0 -1 -3 +1     10 valores em dB, de -15 a +15, do grave ao agudo
 *   Artista | Música | nome-ou-10-valores         * no lugar da música: todas do artista; vários artistas com ;
 *   # comentário                                  # ===== Título ===== abre um bloco (uma playlist, por exemplo)
 * e, só num texto colado:
 *   excluir curva nome
 *   excluir Artista | Música
 *
 * "lines" é sempre a lista de linhas do texto guardado. Nenhuma função daqui muda a lista que recebe.
 */
(() => {
  const V = (window.V = window.V || {});

  const BANDS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const FLAT = 'plano'; // a "curva" de quem não quer equalização
  const MAX = 15;
  // A seção em que ficam as escolhas feitas nas telas, antes dos blocos. O texto é o mesmo do programa de onde o
  // formato veio: um arquivo de lá colado aqui (ou o contrário) continua com as escolhas no lugar delas.
  const MARK = '# ===== Escolhas feitas no painel';
  const MARK_LINE = MARK + ' (valem antes das de baixo) =====';
  const PANEL = '\u0001'; // o "título" das linhas dessa seção

  const NAME = /^[a-z0-9][a-z0-9_-]*$/;
  const NEW_NAME = /^[a-z0-9][a-z0-9_-]{0,40}$/;
  const VALUES = /^[-+0-9.,\s]+$/;
  // Só números numa regra são os valores dela, a não ser que formem o nome de uma curva ("90", "2000"). Um número com
  // sinal, vírgula ou ponto não é nome, e continua valendo como um valor que ficou sozinho.
  const isVals = (x) => VALUES.test(x) && !NAME.test(String(x).trim());
  const BLOCK = /^# ===== \S.*$/;
  const TITLE = /^#\s*=+\s*(.*?)\s*=*\s*$/;
  const DROP = /^excluir\s+(.*)$/iu;
  const DROP_CURVE = /^curva\s+(.*)$/iu;

  // Erro de texto ou de escolha da pessoa: a mensagem vai para a tela como está.
  const oops = (msg) => Object.assign(new Error(msg), { code: 'curvas' });

  /* ---------- texto ---------- */
  const squash = (s) => String(s == null ? '' : s).trim().replace(/\s+/g, ' ');

  // Nome e valores com um traço no lugar do sinal de menos (− – —), como sai de muito editor de texto e de
  // conversa com IA: vira o menos comum. No nome do artista e da música, nada muda.
  const DASH = /[\u2010-\u2015\u2212\ufe63\uff0d]/g;
  function tidy(line) {
    if (!/[\u2010-\u2015\u2212\ufe63\uff0d]/.test(line) || /^\s*#/.test(line)) return line;
    const p = line.split('|');
    if (p.length === 1) return /^\s*(?:excluir\s+)?curva\s/i.test(line) ? line.replace(DASH, '-') : line;
    if (p.length !== 3) return line;
    return p[0] + '|' + p[1] + '|' + p[2].replace(DASH, '-');
  }
  function toLines(text) {
    const all = String(text == null ? '' : text).replace(/^\ufeff/, '').replace(/\r\n?|[\u2028\u2029]/g, '\n').split('\n');
    if (all[all.length - 1] === '') all.pop();
    return all.map(tidy);
  }
  const toText = (lines) => lines.map((l) => l + '\n').join('');

  // Letras e números, sem acento no alfabeto latino, sem maiúscula e sem pontuação.
  function norm(s) {
    return String(s == null ? '' : s)
      .normalize('NFKD')
      .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
      .normalize('NFC')
      .toLowerCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
      .trim();
  }
  // Um nome só com sinais ("!!!", "???") não tem letra nem número: compara os próprios sinais.
  const key = (s) => norm(s) || squash(String(s == null ? '' : s).normalize('NFKC')).toLowerCase();

  // O que é só outra versão da mesma música: (feat. X), [Remastered], " - Ao Vivo"… Remix e Deluxe não entram
  // aqui, de propósito: não são a mesma gravação, e ficam com a curva do artista.
  const END = '(?![\\p{L}\\p{N}_])'; // fim de palavra, também antes de letra com acento
  const VERSION =
    "feat\\.?|ft\\.?|featuring|ao vivo|live|(?:\\d{4}\\s+)?remaster(?:ed|izado|izada)?|acoustic|acústic[oa]|radio edit|demo|" +
    '(?:[a-z]+\\s+)?version|vers[aã]o|edit|mono|stereo|bonus track|explicit';
  // Depois de " - ", o resto inteiro tem que terminar numa destas (ou num ano): "Lua - Edit Your Life" é outra música.
  const WORD = '(?:remaster(?:ed|izado|izada)?|acoustic|acústic[oa]|demo|version|vers[aã]o(?:\\s+\\p{L}+)?|edit|mono|stereo|bonus track|explicit)';
  const AFTER =
    `\\s-\\s+(?:(?:feat\\.?|ft\\.?|featuring)${END}.*|` +
    'live(?:\\s+(?:at|in|from|on)\\s+.+|\\s+sessions?(?:\\s+.+)?|\\s+\\d{4})?|' +
    'ao vivo(?:\\s+(?:em|no|na|do|da)\\s+.+|\\s+\\d{4})?|' +
    `(?:[\\p{L}\\d'’.]+\\s+){0,3}${WORD}(?:\\s+(?:${WORD}|\\d{4}))*)`;
  // "(with X)" só vale entre parênteses ou colchetes: "Música - With You" é outro título.
  const SUFFIX = new RegExp(`\\s*(?:\\((?:with|${VERSION})${END}[^)]*\\)|\\[(?:with|${VERSION})${END}[^\\]]*\\]|${AFTER})\\s*$`, 'iu');

  function songKey(title) {
    let t = String(title == null ? '' : title);
    for (let m; (m = SUFFIX.exec(t)); ) t = t.slice(0, m.index);
    return (norm(t) || norm(title)).replace(/ /g, '');
  }

  // Os nomes de um crédito. Uma lista já traz cada artista separado; um texto vira cada nome dele e, por último,
  // o texto inteiro (há quem tenha vírgula no nome).
  function credits(artist) {
    const whole = Array.isArray(artist) ? '' : squash(artist);
    const list = whole ? [...whole.split(/,\s+|;/), whole] : Array.isArray(artist) ? artist : [];
    return [...new Set(list.map(squash).filter(Boolean))];
  }

  /* ---------- leitura ---------- */
  function readGains(text) {
    const t = text.trim();
    const g = (t ? t.split(/\s+/) : []).map((x) => {
      const n = x.replace(/,/g, '.').replace(/\+/g, '');
      if (!/^-?(?:\d+\.?\d*|\.\d+)$/.test(n)) throw oops('algum valor não é número');
      return +n || 0;
    });
    if (g.length !== BANDS.length) throw oops(`tem ${g.length} valores, precisa de ${BANDS.length}`);
    if (g.some((x) => Math.abs(x) > MAX)) throw oops(`valor fora de -${MAX} a +${MAX}`);
    return g;
  }
  const isCurve = (l) => /^curva\s/i.test(l) && !l.includes('|');
  const blockTitle = (l) => (l.startsWith(MARK) ? PANEL : squash(TITLE.exec(l)[1]));

  // { curves: Map nome → 10 valores, rules: [{ line, artists, names, title, song, full, curve, block }],
  //   info: Map nome → { line, own, label, block }, errors: [{ line, msg, dup }] }
  // own: os valores estão escritos na própria regra, e o nome da curva é inventado aqui (linha-12-…).
  // song null: todas do artista. dup: só um aviso, a leitura segue.
  function parse(lines) {
    const d = { curves: new Map(), rules: [], info: new Map(), errors: [] };
    let block = '';
    lines.forEach((raw, i) => {
      const line = i + 1;
      const bad = (msg, dup) => void d.errors.push({ line, msg, dup: !!dup });
      const l = raw.trim();
      if (BLOCK.test(raw)) block = blockTitle(raw);
      if (!l || l[0] === '#') return;
      if (isCurve(l)) {
        const eq = l.indexOf('=');
        if (eq < 0) return bad("falta o '=' na curva");
        const name = l.slice(6, eq).trim().toLowerCase();
        if (!NAME.test(name)) return bad(`nome de curva '${name}' inválido (use letras sem acento, números e hífen)`);
        if (name === FLAT) return bad(`'${FLAT}' já é a música sem equalização; use outro nome`);
        let g;
        try {
          g = readGains(l.slice(eq + 1));
        } catch (e) {
          return bad(e.message);
        }
        if (d.curves.has(name)) bad(`curva '${name}' repetida (vale esta, a de baixo)`, true);
        d.curves.set(name, g);
        d.info.set(name, { line, own: false, label: name, block });
        return;
      }
      const p = l.split('|').map((x) => x.trim());
      if (p.length !== 3) return bad("a regra precisa de 3 partes separadas por | (ou comece com 'curva ')");
      const artists = p[0].split(';').map((x) => x.trim()).filter(Boolean);
      if (!artists.length || !p[1] || !p[2]) return bad('parte vazia');
      const all = p[1] === '*';
      const r = { line, artists, names: artists.map(key), title: all ? '' : squash(p[1]), song: all ? null : songKey(p[1]), full: all ? null : key(p[1]), curve: '', block };
      if (isVals(p[2])) {
        let g;
        try {
          g = readGains(p[2]);
        } catch (e) {
          return bad(e.message);
        }
        const base = norm(all ? artists[0] : p[1]).replace(/[^a-z0-9]+/g, ' ').trim().replace(/ /g, '-');
        r.curve = `linha-${line}-${base}`.slice(0, 60);
        d.curves.set(r.curve, g);
        d.info.set(r.curve, { line, own: true, label: `${all ? 'Todas as músicas' : r.title} · ${squash(p[0])}`, block });
      } else r.curve = p[2].toLowerCase();
      d.rules.push(r);
    });
    d.rules = d.rules.filter((r) => {
      if (r.curve === FLAT || d.curves.has(r.curve)) return true;
      d.errors.push({ line: r.line, msg: `a curva '${r.curve}' não existe (crie uma linha 'curva ${r.curve} = …')` });
      return false;
    });
    d.errors.sort((a, b) => a.line - b.line);
    return d;
  }

  // A regra que vale para uma música, ou null (toca sem equalização). artist: o nome, ou uma lista de nomes.
  // Música escrita vale mais que *; se duas servem, vale a de cima. O título igual por inteiro vale antes do
  // título sem a versão; se só sobrarem versões diferentes entre si, não dá para saber qual: vai a do artista.
  function pick(rules, artist, title) {
    const names = new Set(credits(artist).map(key));
    const song = songKey(title);
    const full = key(title);
    let any = null;
    let near = null;
    let unsure = false;
    for (const r of rules) {
      if (!r.names.some((n) => n && names.has(n))) continue;
      if (r.song == null) any = any || r;
      else if (r.full === full) return r;
      else if (song && r.song === song) {
        if (!near) near = r;
        else if (near.full !== r.full) unsure = true;
      }
    }
    return near && !unsure ? near : any;
  }
  // O mesmo que pick, para muitas músicas: devolve (nomes, título) → a regra, olhando só as desses nomes.
  function finder(rules) {
    const by = new Map();
    for (const r of rules) for (const n of r.names) (by.get(n) || by.set(n, []).get(n)).push(r);
    return (artist, title) => {
      const found = new Set(credits(artist).flatMap((n) => by.get(key(n)) || []));
      return found.size ? pick([...found].sort((a, b) => a.line - b.line), artist, title) : null;
    };
  }

  /* ---------- escrever ---------- */
  const half = (g) => Math.round(g * 2) / 2 || 0;
  const fmt = (g) => ((g = half(g)) > 0 ? '+' + g : String(g));
  const fmtGains = (list) => list.map(fmt).join(' ');
  function check(list) {
    if (!Array.isArray(list) || list.length !== BANDS.length) throw oops(`a curva precisa de ${BANDS.length} valores`);
    if (!list.every((g) => typeof g === 'number' && Math.abs(g) <= MAX)) throw oops(`use valores entre -${MAX} e +${MAX}`);
    return list.map(half);
  }
  // Um nome que o formato aceita, a partir do que a pessoa escreveu: "Rock Pesadão!" → rock-pesadao
  const slug = (s) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 41).replace(/-+$/, '');
  const field = (s) => squash(String(s == null ? '' : s).replace(/[|;\r\n]+/g, ' '));
  // Colada, a linha de um artista chamado "Excluir…" seria um pedido para excluir. Os sinais não contam na
  // comparação dos nomes: um hífen depois dele resolve.
  const row = (artist, title, curve) => `${artist.replace(/^excluir(?=\s|$)/i, '$&-')} | ${title} | ${curve}`;
  // O nome do artista e o da música como entram numa regra. Uma linha com # no começo seria um comentário, e uma música
  // chamada * valeria por todas.
  const artistIn = (s) => field(String(s || '').replace(/;/g, ',')).replace(/^#+\s*(?=.)/, '').replace(/^#/, '＃');
  const titleIn = (s) => ((s = field(s)) === '*' ? '＊' : s);
  // O que se escreve numa regra para ela usar uma curva: o nome. De uma curva escrita noutra regra, os valores: o nome
  // dela muda com o número da linha.
  function useOf(lines, d, curve) {
    curve = String(curve || '').trim().toLowerCase();
    if (curve !== FLAT && !d.curves.has(curve)) throw oops(`a curva '${curve}' não existe`);
    const from = d.info.get(curve);
    return from && from.own ? lines[from.line - 1].split('|')[2].trim() : curve;
  }

  // [começo, fim) da seção das escolhas feitas nas telas; cria a seção se faltar (muda "lines").
  function panel(lines) {
    const at = lines.findIndex((l) => l.startsWith(MARK));
    if (at >= 0) {
      let end = at + 1;
      while (end < lines.length && !BLOCK.test(lines[end])) end++;
      while (end > at + 1 && !lines[end - 1].trim()) end--;
      return [at + 1, end];
    }
    const i = lines.findIndex((l) => BLOCK.test(l));
    const pos = i < 0 ? lines.length : i;
    const add = i < 0 && lines.length ? ['', MARK_LINE, ''] : [MARK_LINE, ''];
    lines.splice(pos, 0, ...add);
    const start = pos + add.length - 1;
    return [start, start];
  }

  // Grava uma curva: a de nome conhecido troca a linha dela; a escrita numa regra troca os valores da regra;
  // fresh (nova) entra na seção das escolhas. Devolve { lines, name }.
  function save(src, name, gains, fresh) {
    const lines = src.slice();
    const vals = fmtGains(check(gains));
    const d = parse(lines);
    name = String(name || '').trim().toLowerCase();
    if (fresh) {
      if (!NEW_NAME.test(name)) throw oops('nome inválido: use letras sem acento, números e hífen');
      if (d.curves.has(name) || name === FLAT) throw oops(`já existe uma curva chamada '${name}'`);
      lines.splice(panel(lines)[1], 0, `curva ${name} = ${vals}`);
      return { lines, name };
    }
    const at = d.info.get(name);
    if (!at) throw oops(`não achei a curva '${name}'`);
    if (at.own) {
      const p = lines[at.line - 1].split('|');
      lines[at.line - 1] = `${p[0]}|${p[1]}| ${vals}`;
    } else lines[at.line - 1] = `curva ${name} = ${vals}`;
    return { lines, name };
  }

  // Uma linha de regra → { names, song, id }. id é o mesmo para os mesmos artistas (em qualquer ordem) e música.
  function ruleKey(artists, title) {
    const names = [...new Set(artists.split(';').filter((a) => a.trim()).map(key))].sort();
    const song = title.trim() === '*' ? '*' : key(title).replace(/^\*$/, '＊'); // a música chamada "*" não é "todas do artista"
    return { names, song, id: `${names.join('\u0002')}\u0001${song}` };
  }
  function ruleOf(line) {
    if (/^\s*#/.test(line)) return null;
    const p = line.split('|');
    return p.length === 3 && p[0].trim() && p[1].trim() ? ruleKey(p[0], p[1]) : null;
  }
  // As duas podem servir para a mesma música: mesmo título e algum artista em comum.
  const clash = (a, b) => a.song === b.song && a.names.some((n) => b.names.includes(n));

  // "Só esta música" ou "Todas deste artista" (all): escreve a regra na seção das escolhas (ou troca a que já
  // está lá). Devolve as linhas novas. who: todos os nomes da música que a pessoa tinha na frente. A escolha dela
  // tem que valer: se uma regra de cima, de outro nome ou de fora da seção, passar na frente, a nova vai para
  // antes dessa.
  function choose(src, artist, title, curve, all, who = artist) {
    const lines = src.slice();
    artist = artistIn(artist);
    title = titleIn(title);
    if (!artist) throw oops('falta o nome do artista');
    if (!all && !title) throw oops('falta o nome da música');
    const text = row(artist, all ? '*' : title, useOf(lines, parse(lines), curve));
    const [a, b] = panel(lines);
    const id = ruleOf(text).id;
    let at = -1;
    for (let i = a; i < b && at < 0; i++) {
      const r = ruleOf(lines[i]);
      if (r && r.id === id) at = i;
    }
    if (at >= 0) lines[at] = text;
    else lines.splice((at = b), 0, text);
    const mine = new Set([...credits(who), artist].map(key));
    const won = parse(lines).rules.find((r) => (all ? r.song == null : r.full === key(title)) && r.names.some((n) => mine.has(n)));
    if (won && won.line - 1 < at) {
      lines.splice(at, 1);
      lines.splice(won.line - 1, 0, text);
    }
    return lines;
  }

  // O título do bloco das músicas de uma lista: o que já existe, se houver. "Playlist X (31 faixas)", como alguém pode ter
  // escrito, é o mesmo que "Playlist X".
  function blockIn(lines, block) {
    const plain = (s) => s.toLowerCase().replace(/\s*\(\d+ (?:faixas?|músicas?)\)$/, '');
    const name = block === PANEL ? PANEL : field(block).replace(/=/g, '-') || PANEL;
    return lines.filter((l) => BLOCK.test(l)).map(blockTitle).find((t) => plain(t) === plain(name)) || name;
  }

  // A mesma curva para várias músicas (um álbum, uma playlist): uma regra para cada, como se a pessoa escolhesse uma por
  // uma. songs: [{ artist, title, who }], com who como em choose. Quem já tem a sua troca de curva no lugar; as novas
  // entram no bloco de título "block". Com "plano", quem não tem regra nenhuma continua assim: já toca sem equalização.
  function chooseMany(src, songs, curve, block) {
    const d = parse(src);
    const to = useOf(src, d, curve);
    const find = finder(d.rules);
    const mine = new Map(); // id da regra → { text, songs: as músicas dela } (o mesmo título pode vir com outro convidado)
    for (const s of songs) {
      const who = s.who || s.artist;
      if (!artistIn(s.artist) || !titleIn(s.title) || (to === FLAT && !find(who, s.title))) continue;
      const text = row(artistIn(s.artist), titleIn(s.title), to);
      const { id } = ruleOf(text);
      (mine.get(id) || mine.set(id, { text, songs: [] }).get(id)).songs.push([who, s.title]);
    }
    const fresh = new Map(mine);
    let lines = src.map((l) => {
      const r = ruleOf(l);
      if (!r || !fresh.delete(r.id) || itemValue(l) === itemValue(row('a', 'a', to))) return l;
      const p = l.split('|');
      return `${p[0].trim()} | ${p[1].trim()} | ${to}`;
    });
    const title = blockIn(src, block);
    lines = place(lines, [...fresh.values()].map((x) => ({ text: x.text, title })));
    // Quem perderia para uma regra de cima, de outro artista da mesma música, vai para antes dela.
    const won = finder(parse(lines).rules);
    const at = new Map(); // id → o lugar da regra
    lines.forEach((l, i) => ruleOf(l) && !at.has(ruleOf(l).id) && at.set(ruleOf(l).id, i));
    const up = new Map(); // o lugar da que ganharia → as que passam para antes dela
    const out = new Set();
    for (const [id, x] of mine) {
      const over = x.songs.map((s) => won(...s)).filter((r) => r && itemValue(lines[r.line - 1]) !== itemValue(x.text)).map((r) => r.line - 1);
      if (!over.length) continue;
      const first = Math.min(...over);
      out.add(at.get(id));
      (up.get(first) || up.set(first, []).get(first)).push(lines[at.get(id)]);
    }
    return lines.flatMap((l, i) => [...(up.get(i) || []), ...(out.has(i) ? [] : [l])]);
  }
  // Tira as regras dessas músicas; as do artista (*) continuam. Uma música pode ter mais de uma: a de baixo valeria.
  function dropMany(src, songs) {
    for (let lines = src; ; ) {
      const find = finder(parse(lines).rules);
      const at = new Set(songs.map((s) => find(s.who || s.artist, s.title)).filter((r) => r && r.song != null).map((r) => r.line - 1));
      if (!at.size) return lines;
      lines = drop(lines, { at });
    }
  }

  /* ---------- excluir ---------- */
  // "Artista · música" de uma linha de regra, para mostrar.
  function ruleLabel(line) {
    const p = line.split('|');
    if (p.length !== 3) return line.trim();
    return `${squash(p[0])} · ${p[1].trim() === '*' ? 'todas as músicas' : squash(p[1])}`;
  }
  const curveName = (l) => (isCurve(l) && l.includes('=') ? l.slice(6, l.indexOf('=')).trim().toLowerCase() : null);

  // O que sai do texto, para perguntar antes: { own, label, uses: [regras que saem junto], at: Set de índices }
  function dropCurve(lines, name) {
    name = String(name || '').trim().toLowerCase();
    const d = parse(lines);
    const it = d.info.get(name);
    if (!it) throw oops(`não achei a curva '${name}'`);
    const plan = { own: it.own, label: it.label, uses: [], at: new Set() };
    if (it.own) {
      plan.at.add(it.line - 1);
      return plan;
    }
    lines.forEach((l, i) => curveName(l.trim()) === name && plan.at.add(i));
    for (const r of d.rules) {
      if (r.curve !== name) continue;
      plan.at.add(r.line - 1);
      plan.uses.push(ruleLabel(lines[r.line - 1]));
    }
    return plan;
  }
  // expected: o texto da linha que a tela mostrou. Se mudou nesse meio-tempo, não apaga outra no lugar.
  function dropRule(lines, line, expected) {
    const l = lines[line - 1];
    if (l === undefined || l.trim() !== String(expected || '').trim()) throw oops('as curvas mudaram; confira a lista e tente de novo');
    if (!ruleOf(l)) throw oops('essa linha não é uma regra');
    return { own: true, label: ruleLabel(l), uses: [], at: new Set([line - 1]) };
  }
  // Tira as linhas, e o título do bloco que ficar vazio por causa disso.
  function drop(lines, plan) {
    const out = new Set(plan.at);
    const heads = new Set();
    for (const i of plan.at)
      for (let k = i - 1; k >= 0; k--)
        if (BLOCK.test(lines[k])) {
          heads.add(k);
          break;
        }
    for (const k of heads) {
      if (lines[k].startsWith(MARK)) continue; // a seção das escolhas fica
      let end = k + 1;
      let empty = true;
      while (end < lines.length && !BLOCK.test(lines[end])) {
        if (!plan.at.has(end) && lines[end].trim()) {
          empty = false;
          break;
        }
        end++;
      }
      if (!empty) continue;
      for (let x = k; x < end; x++) out.add(x);
      // sem linhas em branco sobrando antes do bloco que saiu
      for (let a = k - 1; a >= 0 && !lines[a].trim() && (end >= lines.length || (a > 0 && !lines[a - 1].trim())); a--) out.add(a);
    }
    return lines.filter((_, i) => !out.has(i));
  }

  // Troca a curva de uma regra, na linha dela. expected: como em dropRule.
  function repoint(src, line, expected, curve) {
    dropRule(src, line, expected);
    const to = useOf(src, parse(src), curve);
    const lines = src.slice();
    const p = lines[line - 1].split('|');
    lines[line - 1] = `${p[0].trim()} | ${p[1].trim()} | ${to}`;
    return lines;
  }
  // Muda o nome de uma curva: na linha dela e nas regras que a usam.
  function rename(src, name, to) {
    const d = parse(src);
    const it = d.info.get(name);
    if (!it || it.own) throw oops(`não achei a curva '${name}'`);
    if (!NEW_NAME.test(to)) throw oops('nome inválido: use letras sem acento, números e hífen');
    if (to === FLAT || d.curves.has(to)) throw oops(`já existe uma curva chamada '${to}'`);
    const used = new Set(d.rules.filter((r) => r.curve === name).map((r) => r.line - 1));
    return src.map((l, i) => {
      if (curveName(l.trim()) === name) return `curva ${to} =${l.slice(l.indexOf('=') + 1)}`;
      const p = l.split('|');
      return used.has(i) ? `${p[0]}|${p[1]}| ${to}` : l;
    });
  }

  /* ---------- exportar ---------- */
  // Só o que vale (curvas e regras, na ordem, com os títulos dos blocos), sem comentários, linhas com erro nem
  // regras repetidas. Colado num arquivo vazio, escolhe a mesma curva para cada música.
  function exportText(lines, title) {
    const d = parse(lines);
    const curveAt = new Set();
    const ownVals = new Map();
    for (const [name, it] of d.info) {
      if (it.own) ownVals.set(name, fmtGains(d.curves.get(name)));
      else curveAt.add(it.line - 1);
    }
    const ruleAt = new Set();
    const seen = new Set();
    for (const r of d.rules) {
      const id = ruleOf(lines[r.line - 1]).id;
      if (!seen.has(id)) seen.add(id), ruleAt.add(r.line - 1);
    }
    const out = [`# ===== ${field(title).replace(/=/g, '-')} =====`];
    let head = null;
    lines.forEach((raw, i) => {
      const l = raw.trim().replace(/\u00a0/g, ' ');
      if (BLOCK.test(l)) return void (head = l);
      if (!curveAt.has(i) && !ruleAt.has(i)) return;
      if (head) out.push('', head), (head = null);
      if (curveAt.has(i)) return void out.push(l);
      const p = l.split('|').map((x) => x.trim());
      out.push(row(p[0], p[1], (!isVals(p[2]) && ownVals.get(p[2].toLowerCase())) || p[2]));
    });
    return toText(out);
  }
  // Quantas curvas com nome, quantas próprias (os valores escritos na regra de uma música) e quantas regras valem.
  function count(lines) {
    const d = parse(lines);
    const own = (name) => !!(d.info.get(name) || {}).own;
    return { curves: [...d.info.keys()].filter((n) => !own(n)).length, own: d.rules.filter((r) => own(r.curve)).length, rules: d.rules.length };
  }

  /* ---------- colar ---------- */
  const listed = (items, max = 4) => items.slice(0, max).join('; ') + (items.length > max ? ` e mais ${items.length - max}` : '');
  const day = (d) => [d.getDate(), d.getMonth() + 1, d.getFullYear()].map((n) => String(n).padStart(2, '0')).join('/');

  // Linhas novas no fim do texto, cada trecho com o título dele.
  function append(lines, fresh) {
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    let head = null;
    for (const x of fresh) {
      if (x.title !== head) lines.push(...(lines.length ? [''] : []), `# ===== ${(head = x.title)} =====`);
      lines.push(x.text);
    }
    return lines;
  }
  // Linhas novas nos blocos delas: o de mesmo título, se já existe, ou um novo no fim. As que vieram da seção
  // das escolhas de outro aparelho vão para a daqui.
  function place(lines, fresh) {
    for (const title of new Set(fresh.map((x) => x.title))) {
      const mine = fresh.filter((x) => x.title === title);
      let at = title === PANEL ? panel(lines)[1] : -1;
      const head = at < 0 ? lines.findIndex((l) => BLOCK.test(l) && blockTitle(l).toLowerCase() === title.toLowerCase()) : -1;
      if (head >= 0) {
        at = head + 1;
        while (at < lines.length && !BLOCK.test(lines[at])) at++;
        while (at > head + 1 && !lines[at - 1].trim()) at--;
      }
      if (at < 0) append(lines, mine);
      else lines.splice(at, 0, ...mine.map((x) => x.text));
    }
    return lines;
  }
  // A ordem em que as regras de uma mesma música (ou as de *) aparecem: é ela que decide qual vale.
  function ranking(keys) {
    const by = new Map();
    for (const k of keys) by.set(k.song, (by.get(k.song) || '') + k.id + '\u0003');
    return JSON.stringify([...by].sort((x, y) => (x[0] < y[0] ? -1 : 1)));
  }

  // A resposta de uma IA costuma vir com conversa em volta do bloco de código (```): vale só o que está dentro. O resto
  // vira linha vazia, para os erros continuarem com o número da linha colada.
  function answer(lines) {
    const fence = (l) => /^\s*(?:```|~~~)/.test(l);
    const bare = lines.map((l) => (fence(l) ? '' : l));
    let open = false;
    const inside = lines.map((l) => (fence(l) ? ((open = !open), '') : open ? l : ''));
    const some = inside.some((l) => l.includes('|') || isCurve(l.trim()) || DROP.test(l.trim()));
    return open || !some ? bare : inside; // um ``` sozinho: a pessoa copiou só um pedaço
  }

  /* Junta um texto colado ao guardado:
   *   - curva com nome que já existe: troca no lugar; regra do mesmo artista e música: troca no lugar;
   *   - regra nova que perderia para uma de cima (mesma música, algum artista em comum): entra logo antes dela;
   *   - o resto entra no bloco dela (veja place);
   *   - "excluir …": sai, depois de juntar. Uma curva só sai se nenhuma regra continuar usando.
   * Com qualquer erro, nada muda. Devolve { lines, changed, list: [{ op, text }], total }, com
   * op 'nova', 'troca', 'sai' ou 'nada' (pediu para excluir o que não existe). */
  function paste(src, text, now = new Date()) {
    if (!String(text == null ? '' : text).trim()) throw oops('cole o texto das equalizações na caixa');
    if (String(text).includes(REQUEST)) throw oops('este é o pedido, e não a resposta: cole-o numa IA e copie o que ela escrever');
    const got = answer(toLines(text)).map((l) => tidy(l.trim().replace(/\u00a0/g, ' ')));
    const n = got.length;

    // os "excluir" saem antes da leitura normal; as outras linhas continuam com o número delas
    const goneCurves = [];
    const goneRules = []; // { id, label }
    const errors = [];
    got.forEach((l, i) => {
      const m = DROP.exec(l);
      if (!m) return;
      got[i] = '';
      const bad = (msg) => errors.push({ line: i + 1, msg });
      const rest = m[1].trim();
      if (rest.includes('|')) {
        const p = rest.split('|').map((x) => x.trim());
        if (p.length !== 2 || !p[0] || !p[1]) return bad('para excluir uma regra, escreva: excluir Artista | Música (ou * no lugar da música)');
        const { id } = ruleKey(p[0], p[1]);
        if (!goneRules.some((x) => x.id === id)) goneRules.push({ id, label: ruleLabel(`${p[0]}|${p[1]}|`) });
        return;
      }
      const c = DROP_CURVE.exec(rest);
      if (!c) return bad('escreva: excluir curva nome, ou excluir Artista | Música');
      const name = c[1].trim().toLowerCase();
      if (name === FLAT) bad(`'${FLAT}' é a música sem equalização e não pode ser excluída`);
      else if (!NAME.test(name)) bad(`nome de curva '${name}' inválido`);
      else if (!goneCurves.includes(name)) goneCurves.push(name);
    });

    // o título de cada linha: o último antes dela; para as de antes do primeiro, o primeiro
    let first = '';
    let cur = '';
    const titles = got.map((l) => {
      const m = TITLE.exec(l);
      if (m && m[1]) cur = l.startsWith(MARK) ? PANEL : squash(m[1]);
      if (cur && cur !== PANEL && !first) first = cur;
      return cur;
    });
    const titleAt = (i) => titles[i] || first || `Colado em ${day(now)}`;

    // as regras coladas podem usar curvas que já existem aqui
    const old = parse(src);
    const here = new Set(got.map((l) => curveName(l)).filter(Boolean));
    const extra = [...old.info].filter(([name, it]) => !it.own && !here.has(name)).map(([name]) => `curva ${name} = ${fmtGains(old.curves.get(name))}`);
    const t = parse(got.concat(extra));
    const wrong = t.errors.filter((e) => e.line <= n && !e.dup).concat(errors).sort((a, b) => a.line - b.line);
    if (wrong.length) throw oops(`o texto tem erro, e nada foi salvo: ${listed(wrong.map((e) => `linha ${e.line}: ${e.msg}`))}`);

    const curves = [...t.info].filter(([, it]) => !it.own && it.line <= n).sort((a, b) => a[1].line - b[1].line);
    const rules = [];
    const seen = new Set();
    for (const r of t.rules) {
      const p = got[r.line - 1].split('|').map((x) => x.trim());
      const k = ruleKey(p[0], p[1]);
      if (seen.has(k.id)) continue; // repetida: vale a de cima
      seen.add(k.id);
      rules.push({ k, text: p.join(' | '), label: ruleLabel(got[r.line - 1]), to: p[2], line: r.line });
    }
    if (!curves.length && !rules.length && !goneCurves.length && !goneRules.length) throw oops('não achei nenhuma equalização no texto colado');
    const both = goneCurves.filter((c) => curves.some(([name]) => name === c)).map((c) => `o texto cria e exclui a curva '${c}'`);
    for (const g of goneRules) if (rules.some((r) => r.k.id === g.id)) both.push(`o texto troca e exclui a mesma regra: ${g.label}`);
    if (both.length) throw oops(`o texto tem erro, e nada foi salvo: ${listed(both)}`);

    let lines = src.slice();
    const list = [];
    const sum = { cn: 0, ct: 0, rn: 0, rt: 0, cx: 0, rx: 0, no: 0, eq: 0 };
    const fresh = [];
    const say = (op, k, msg) => (list.push({ op, text: msg }), sum[k]++);
    for (const [name, it] of curves) {
      const vals = fmtGains(t.curves.get(name));
      const text = `curva ${name} = ${vals}`;
      const was = old.info.get(name);
      if (!was || was.own) {
        fresh.push({ text, title: titleAt(it.line - 1) });
        say('nova', 'cn', `Curva nova: ${name}`);
      } else if (fmtGains(old.curves.get(name)) === vals) sum.eq++;
      else {
        lines[was.line - 1] = text;
        say('troca', 'ct', `Curva atualizada: ${name}`);
      }
    }
    const known = new Map(); // id → índice da primeira regra com ele
    const bySong = new Map(); // música → [{ i, k }]
    lines.forEach((l, i) => {
      const k = ruleOf(l);
      if (!k) return;
      if (!known.has(k.id)) known.set(k.id, i);
      if (!bySong.has(k.song)) bySong.set(k.song, []);
      bySong.get(k.song).push({ i, k });
    });
    const before = []; // regras que entram antes de outra
    for (const r of rules) {
      const desc = `${r.label} → ${isVals(r.to) ? 'valores próprios' : r.to.toLowerCase()}`;
      const i = known.get(r.k.id);
      if (i !== undefined) {
        if (squash(lines[i].split('|')[2]).toLowerCase() === squash(r.to).toLowerCase()) {
          sum.eq++;
          continue;
        }
        lines[i] = r.text;
        say('troca', 'rt', `Trocada: ${desc}`);
        continue;
      }
      const wall = (bySong.get(r.k.song) || []).find((x) => clash(x.k, r.k));
      if (wall) before.push({ i: wall.i, text: r.text });
      else fresh.push({ text: r.text, title: titleAt(r.line - 1), k: r.k });
      say('nova', 'rn', `Nova: ${desc}`);
    }
    before.sort((a, b) => b.i - a.i);
    for (const x of before) lines.splice(x.i, 0, x.text);
    if (fresh.length) {
      // Quando mais de uma regra serve (uma parceria de dois artistas com regra), vale a de cima: as novas têm que
      // ficar depois das que já estavam aqui e na ordem do texto colado. Se entrar nos blocos de mesmo título
      // mudaria isso, vai tudo para o fim.
      const next = place(lines.slice(), fresh);
      const keys = (ls) => ls.map(ruleOf).filter(Boolean);
      const same = ranking(keys(next)) === ranking([...keys(lines), ...fresh.flatMap((x) => x.k || [])]);
      lines = same ? next : append(lines, fresh.map((x) => (x.title === PANEL ? { ...x, title: first || `Colado em ${day(now)}` } : x)));
    }

    // excluir, depois de juntar: uma regra trocada no mesmo texto já aponta para a curva nova
    const at = new Set();
    for (const g of goneRules) {
      const hits = lines.flatMap((l, i) => ((ruleOf(l) || {}).id === g.id ? [i] : []));
      hits.forEach((i) => at.add(i));
      if (hits.length) say('sai', 'rx', `Excluída: ${g.label}`);
      else say('nada', 'no', `Não existe, nada a excluir: ${g.label}`);
    }
    if (goneCurves.length) {
      const left = lines.map((l, i) => (at.has(i) ? '' : l));
      const after = parse(left);
      const stuck = [];
      for (const name of goneCurves) {
        const it = after.info.get(name);
        if (!it || it.own) {
          say('nada', 'no', `Não existe, nada a excluir: curva ${name}`);
          continue;
        }
        const uses = after.rules.filter((r) => r.curve === name).map((r) => ruleLabel(left[r.line - 1]));
        if (uses.length) {
          stuck.push(`a curva '${name}' ainda é usada por ${listed(uses)} (exclua essas regras ou troque a curva delas no mesmo texto)`);
          continue;
        }
        left.forEach((l, i) => curveName(l.trim()) === name && at.add(i));
        say('sai', 'cx', `Excluída: curva ${name}`);
      }
      if (stuck.length) throw oops(`nada foi salvo: ${listed(stuck)}`);
    }
    if (at.size) lines = drop(lines, { at });

    const part = (k, one, many) => (sum[k] ? [`${sum[k]} ${sum[k] === 1 ? one : many}`] : []);
    const total = [
      ...part('cn', 'curva nova', 'curvas novas'),
      ...part('ct', 'curva atualizada', 'curvas atualizadas'),
      ...part('rn', 'música ou artista novo', 'músicas ou artistas novos'),
      ...part('rt', 'música ou artista trocado', 'músicas ou artistas trocados'),
      ...part('cx', 'curva excluída', 'curvas excluídas'),
      ...part('rx', 'música ou artista excluído', 'músicas ou artistas excluídos'),
      ...part('no', 'exclusão sem nada para excluir', 'exclusões sem nada para excluir'),
      ...part('eq', 'linha já estava igual', 'linhas já estavam iguais'),
    ].join(', ');
    return { lines, changed: list.some((x) => x.op !== 'nada'), list, total };
  }

  /* ---------- pedir a uma IA ---------- */
  // O texto que a pessoa leva a uma IA para ela criar as curvas de uma lista de músicas: a resposta, colada aqui, já entra
  // no formato. songs: [{ artist, title }]; gear: o fone ou a caixa de som; title: o bloco em que as regras vão entrar.
  const REQUEST = 'Crie curvas de equalização para as músicas da lista no fim desta mensagem.';
  function request({ songs, lines = [], gear = '', title }) {
    const d = parse(lines);
    const mine = [...d.info].filter(([, it]) => !it.own).map(([name]) => `curva ${name} = ${fmtGains(d.curves.get(name))}`);
    const list = [...new Set(songs.filter((s) => artistIn(s.artist) && titleIn(s.title)).map((s) => `${artistIn(s.artist)} | ${titleIn(s.title)}`))];
    return `${REQUEST}${squash(gear) ? ` Eu escuto em: ${squash(gear)}.` : ''}

Responda só com um bloco de código, sem nada antes nem depois, neste formato:

# ===== ${blockIn(lines, title)} =====
curva exemplo = +3 +2 +1 0 -1 0 0 +1 +2 +1
Nome do Artista | Nome da Música | exemplo
Outro Artista | Outra Música | ${FLAT}

As curvas:
- Uma linha para cada uma: "curva", o nome, "=" e 10 valores separados por espaço.
- Os valores são em dB, de -${MAX} a +${MAX}, para ${BANDS.slice(0, -1).join(', ')} e ${BANDS[BANDS.length - 1]} Hz, nesta ordem.
- O nome só tem letras minúsculas sem acento, números e hífen.
- Prefira curvas suaves, quase sempre entre -4 e +4, e poucas: músicas parecidas podem usar a mesma.

As músicas:
- Uma linha para cada música da lista: artista, título e o nome da curva, separados por |.
- Copie o artista e o título exatamente como estão na lista.
- Para uma música que já soa bem como é, escreva ${FLAT} no lugar do nome da curva.
${mine.length ? `\nAs curvas que eu já tenho. Se uma delas servir, use só o nome, sem escrever a curva de novo:\n${mine.join('\n')}\n` : ''}
A lista:
${list.join('\n')}
`;
  }

  /* ---------- a conta do som ---------- */
  // Quanto (em dB) um filtro "peaking" de centro fc e ganho g muda a frequência f. É a mesma fórmula do
  // BiquadFilterNode do navegador (Audio EQ Cookbook), que toca as curvas em som.js.
  const Q = 1.41;
  const RATE = 48000;
  function bell(f, fc, g) {
    const a = 10 ** (g / 40);
    const w0 = (2 * Math.PI * fc) / RATE;
    const al = Math.sin(w0) / (2 * Q);
    const [b0, b1, b2, a0, a2] = [1 + al * a, -2 * Math.cos(w0), 1 - al * a, 1 + al / a, 1 - al / a];
    const w = (2 * Math.PI * f) / RATE;
    const [c1, s1, c2, s2] = [Math.cos(w), -Math.sin(w), Math.cos(2 * w), -Math.sin(2 * w)];
    const nr = b0 + b1 * c1 + b2 * c2;
    const ni = b1 * s1 + b2 * s2;
    const dr = a0 + b1 * c1 + a2 * c2;
    const di = b1 * s1 + a2 * s2;
    return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di));
  }
  const response = (gains, f) => gains.reduce((s, g, i) => (g ? s + bell(f, BANDS[i], g) : s), 0);
  const isFlat = (gains) => !gains || !gains.some((g) => g);
  // Quanto o volume desce antes dos filtros para o maior reforço da curva não distorcer (passos de 0,5 dB).
  function preamp(gains) {
    if (isFlat(gains)) return 0;
    let top = -Infinity;
    for (let i = 0; i <= 400; i++) top = Math.max(top, response(gains, 20 * 1000 ** (i / 400)));
    return top <= 0 ? 0 : -Math.ceil(top * 2 - 1e-9) / 2;
  }
  // Quanto a curva deixa uma música mais alta (ou mais baixa) para quem ouve, em dB: a média do que ela faz em cada
  // terço de oitava, pesada por quanto som há ali e quanto o ouvido o percebe. É o que iguala o volume ao comparar com e
  // sem a curva (som.js): a mais alta das duas sempre pareceria melhor. parts: a energia da música em cada um de THIRDS;
  // sem ela, a de uma música comum (SONG, em dB, uma oitava por valor).
  const THIRDS = Array.from({ length: 28 }, (_, i) => 31.25 * 2 ** (i / 3)); // de 31 Hz a 16 kHz
  const SONG = [-8, 0, -0.5, -3.5, -5.5, -8, -11.5, -15, -19.5, -27];
  // O peso do ouvido: a curva K da norma ITU-R BS.1770, com que se mede o volume de um disco.
  const ear = (f) => ((f * f) / (f * f + 38 ** 2)) ** 2 * ((1 + 2.51 * (f / 1682) ** 4) / (1 + (f / 1682) ** 4));
  function loud(gains, parts) {
    if (isFlat(gains)) return 0;
    let all = 0;
    let sum = 0;
    THIRDS.forEach((f, i) => {
      const k = Math.floor(i / 3);
      const e = (parts ? parts[i] : 10 ** ((SONG[k] + ((SONG[k + 1] || 0) - SONG[k]) * (i / 3 - k)) / 10)) * ear(f);
      all += e;
      sum += e * 10 ** (response(gains, f) / 10);
    });
    return all ? 10 * Math.log10(sum / all) : 0;
  }
  // Intensidade: 100 é a curva como foi feita; 0 desliga; até 150 exagera.
  const scale = (gains, pct) => (pct === 100 ? gains : gains.map((g) => Math.round(g * pct) / 100 || 0));

  /* ---------- juntar com outro aparelho ---------- */
  // Cada curva com nome e cada regra é um item: { on: vale ou foi apagada, t: quando mudou (ms), by: em que
  // aparelho, line, block }. Em cada item vale a mudança mais recente. O apagado fica marcado, para não voltar.
  function itemKey(line) {
    const l = line.trim();
    const c = l[0] === '#' ? null : curveName(l);
    if (c) return 'c\u0001' + c;
    const r = ruleOf(line);
    return r ? 'r\u0001' + r.id : null;
  }
  // O que conta para dizer que o item mudou: os valores da curva, ou a curva da regra.
  function itemValue(line) {
    const l = line.trim();
    const raw = isCurve(l) ? l.slice(l.indexOf('=') + 1) : l.split('|')[2] || '';
    if (!isVals(raw)) return squash(raw).toLowerCase();
    try {
      return fmtGains(readGains(raw));
    } catch {
      return squash(raw);
    }
  }
  // Map chave → { line, block } do que vale no texto, na ordem dele. De uma regra repetida, só a primeira.
  function items(lines) {
    const d = parse(lines);
    const rows = [];
    for (const [name, it] of d.info) if (!it.own) rows.push([it.line, 'c\u0001' + name, `curva ${name} = ${fmtGains(d.curves.get(name))}`, it.block]);
    for (const r of d.rules) {
      const p = lines[r.line - 1].split('|');
      const it = d.info.get(r.curve);
      rows.push([r.line, 'r\u0001' + ruleKey(p[0], p[1]).id, row(squash(p[0]), squash(p[1]), it && it.own ? fmtGains(d.curves.get(r.curve)) : r.curve), r.block]);
    }
    const out = new Map();
    for (const [, k, line, block] of rows.sort((a, b) => a[0] - b[0])) if (!out.has(k)) out.set(k, { line, block });
    return out;
  }
  const newer = (a, b) => (a.t !== b.t ? (a.t > b.t ? a : b) : `${+a.on} ${a.by} ${a.line}` >= `${+b.on} ${b.by} ${b.line}` ? a : b);
  // Compara o texto com o estado de antes: o que mudou ganha a hora de agora. Uma mudança feita aqui é sempre
  // mais nova que a versão que ela trocou, mesmo com o relógio do outro aparelho adiantado.
  function stamp(state, lines, t, by) {
    const out = new Map(state);
    const now = items(lines);
    const after = (was) => (was && was.t >= t ? was.t + 1 : t);
    for (const [k, it] of now) {
      const was = state.get(k);
      if (!was || !was.on || itemValue(was.line) !== itemValue(it.line)) out.set(k, { on: true, t: after(was), by, ...it });
    }
    for (const [k, was] of state) if (was.on && !now.has(k)) out.set(k, { ...was, on: false, t: after(was), by });
    return out;
  }
  // Junta dois estados. Uma regra que usa uma curva apagada também sai: os dois lados fazem a mesma conta.
  function join(a, b) {
    const out = new Map(a);
    for (const [k, it] of b) out.set(k, out.has(k) ? newer(out.get(k), it) : it);
    for (const [k, r] of out) {
      if (k[0] !== 'r' || !r.on) continue;
      const c = out.get('c\u0001' + itemValue(r.line));
      if (c && !c.on) out.set(k, { ...r, on: false, t: Math.max(r.t, c.t) + 1 });
    }
    return out;
  }
  // Leva ao texto o que o estado juntado tem de diferente. Devolve { lines, changed, list, state }: list como em
  // paste; state é o juntado, sem o que não deu para trazer (uma regra cuja curva ainda não chegou). O que não está
  // no texto daqui não pode ficar no estado daqui: na próxima comparação, pareceria apagado pela pessoa.
  function bring(src, joined, now = new Date()) {
    let lines = src.slice();
    const state = new Map(joined);
    const list = [];
    const mine = items(src);
    const rows = [...joined].filter(([k, s]) => s.on && !(mine.has(k) && itemValue(mine.get(k).line) === itemValue(s.line)));
    const will = new Set([...rows, ...mine].map(([k]) => k).filter((k) => k[0] === 'c'));
    const want = [];
    let head = null;
    for (const [k, s] of [...rows.filter((x) => x[0][0] === 'c'), ...rows.filter((x) => x[0][0] === 'r')]) {
      const to = itemValue(s.line);
      if (k[0] === 'r' && to !== FLAT && !isVals(to) && !will.has('c\u0001' + to)) continue;
      const title = s.block === PANEL ? MARK_LINE : `# ===== ${field(s.block).replace(/^=+|=+$/g, '').trim() || 'Vindo do outro aparelho'} =====`;
      if (title !== head) want.push((head = title));
      want.push(s.line);
    }
    if (want.length) {
      const r = paste(lines, toText(want), now);
      lines = r.lines;
      list.push(...r.list);
    }
    for (const [k, it] of mine) {
      const s = joined.get(k);
      if (!s || s.on) continue;
      const at = new Set(lines.flatMap((l, i) => (itemKey(l) === k ? [i] : [])));
      if (!at.size) continue;
      const curve = k[0] === 'c';
      const plan = curve ? dropCurve(lines, k.slice(2)) : { at };
      list.push({ op: 'sai', text: `Excluída: ${curve ? 'curva ' + k.slice(2) : ruleLabel(it.line)}` });
      if (curve) list.push(...plan.uses.map((x) => ({ op: 'sai', text: `Excluída junto: ${x}` })));
      lines = drop(lines, plan);
    }
    const errors = (x) => parse(x).errors.filter((e) => !e.dup).length;
    if (errors(lines) > errors(src)) throw oops('as equalizações do outro aparelho deram erro aqui; nada mudou');
    const end = items(lines);
    for (const [k, s] of joined) if (s.on && !end.has(k)) state.delete(k);
    for (const [k, it] of end) {
      const s = state.get(k);
      if (!s || !s.on || itemValue(s.line) !== itemValue(it.line)) state.set(k, { on: true, t: s ? s.t : +now, by: s ? s.by : '', ...it });
    }
    return { lines, changed: toText(lines) !== toText(src), list, state };
  }

  V.curvas = {
    BANDS, FLAT, MAX, MARK, PANEL, lines: toLines, text: toText, norm, key, songKey, credits, parse, pick, fmt, fmtGains, check, slug,
    save, choose, chooseMany, dropMany, dropCurve, dropRule, drop, repoint, rename, ruleLabel, exportText, count, paste, request, response, preamp, loud,
    THIRDS, isFlat, scale,
    items, itemKey, itemValue, stamp, join, bring,
  };
})();
