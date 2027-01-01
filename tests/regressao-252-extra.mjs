/* Trilha 2.5.2 | Segunda auditoria funcional | 29/12/2026
 Na raiz do projeto, com Node, Playwright e Chromium disponíveis:
 node tests/regressao-252-extra.mjs
 Filtros de exemplo: N01 N16 N22 C11. Uma letra final escolhe uma variante.
 O perfil de cada caso é temporário, em servidor de teste local. O teste pode limpar
 dados desse perfil, abrir uma segunda aba ou simular falhas. Não usa o site publicado.
 Os cenários N verificam o comportamento desejado e falham antes das correções.
 Os cenários C são controles. Um erro de pré-condição não confirma um problema.
 Os pares são fictícios. O motor de sincronização, a persistência e a interface são do projeto.
*/
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { start, PC, ok } = await import(pathToFileURL(resolve('tests/navegador.mjs')).href);
const filtro = new Set(process.argv.slice(2).map((x) => x.toUpperCase()));
const suite = await start();
let total = 0;

async function caso(n, nome, teste) {
  if (filtro.size && !filtro.has(n) && !filtro.has(n.slice(0, 3))) return;
  total++;
  const g = await suite.open(
    n,
    { ...PC, serviceWorkers: ['N29', 'C11'].includes(n) ? 'allow' : 'block', reducedMotion: 'reduce' },
    n === 'N29' ? prepararCache : undefined,
  );
  try {
    await g.step(nome, async () => {
      await g.js(async () => {
        if (location.hostname !== '127.0.0.1') throw Error('Este teste só roda no servidor local.');
        const { lib: L, ui: U, player: P, store: S } = V;
        const espera = (ms) => new Promise((r) => setTimeout(r, ms));
        const el = (s) => document.querySelector(s);
        const aguarda = async (f) => {
          for (let i = 0; i < 210; i++) {
            if (f()) return;
            await espera(50);
          }
          throw Error('Pré-condição não atendida. ' + f.toString());
        };
        // PCM mono silencioso. O primeiro valor diferencia arquivos do mesmo tamanho.
        function wav(path, valor, segundos = 12, info = {}) {
          const itens = Object.entries(info).map(([k, v]) => [k, v + '\0']);
          const tam = itens.reduce((n, [, v]) => n + 8 + v.length + (v.length % 2), 4);
          const pcm = 16000 * segundos;
          const buf = new ArrayBuffer(44 + pcm + 8 + tam);
          const d = new DataView(buf);
          const ascii = (i, s) => [...s].forEach((c, j) => d.setUint8(i + j, c.charCodeAt(0)));
          const i16 = (i, n) => d.setInt16(i, n, true);
          const i32 = (i, n) => d.setInt32(i, n, true);
          ascii(0, 'RIFF');
          i32(4, buf.byteLength - 8);
          ascii(8, 'WAVEfmt ');
          i32(16, 16);
          i16(20, 1);
          i16(22, 1);
          i32(24, 8000);
          i32(28, 16000);
          i16(32, 2);
          i16(34, 16);
          ascii(36, 'data');
          i32(40, pcm);
          i16(44, valor);
          let p = 44 + pcm;
          ascii(p, 'LIST');
          i32(p + 4, tam);
          ascii(p + 8, 'INFO');
          p += 12;
          for (const [k, v] of itens) {
            ascii(p, k);
            i32(p + 4, v.length);
            ascii(p + 8, v);
            p += 8 + v.length + (v.length % 2);
          }
          return {
            path,
            file: new File([buf], path.split('/').pop(), { type: 'audio/wav', lastModified: 1000 + valor }),
          };
        }
        const marca = async (f) => new DataView(await f.slice(44, 46).arrayBuffer()).getInt16(0, true);
        const ids = () => [...L.tracks.keys()];
        const base = async () => {
          await L.importEntries(['A', 'B', 'C', 'D', 'E', 'F'].map((s, i) => wav(s + '.wav', 20 + i)));
          await espera(350);
          return ids().sort((a, b) => L.find(a).title.localeCompare(L.find(b).title));
        };
        const R = V.retro,
          T = V.sync._t;
        const nomes = (lista) => lista.map((id) => L.find(id)?.title || '?').join('');
        const fila = () => {
          const u = P.upcoming(Infinity);
          return nomes([...u.queue, ...u.next]);
        };
        const abrir = async (lista, i = 0, src = null, op = {}) => {
          P.playContext(lista, i, src, op);
          await aguarda(() => P.isPlaying());
          P.pause();
          await espera(120);
        };
        const par = { id: 'dispositivo-teste', ack: 0, got: 0, rule: 'todas' };
        const externo = async (p, nome, ls, ts = Date.now() + 1000) =>
          T.mergeState(par, {
            seq: 1,
            pls: [
              {
                id: p.id,
                created: p.created,
                updated: ts,
                name: nome,
                items: ls.map((id) => [id, T.tkey(L.find(id))]),
              },
            ],
          });
        const gate = () => {
          let abrir;
          const pausa = new Promise((r) => (abrir = r));
          return { pausa, abrir };
        };
        const desfazer = () =>
          [...document.querySelectorAll('#toasts button')]
            .find((b) => b.innerText.trim() === 'Desfazer')
            .click();
        const simular = async (id, dur = 8, src = null) => {
          R.start(id, dur, L.countPlay(id, src));
          R.end();
          await espera(15);
        };
        Object.assign(window, {
          L,
          U,
          P,
          S,
          espera,
          el,
          aguarda,
          wav,
          marca,
          ids,
          base,
          R,
          T,
          nomes,
          fila,
          abrir,
          par,
          externo,
          gate,
          desfazer,
          simular,
        });
        await L.clearAll();
        await espera(250);
      });
      let timer;
      let r;
      try {
        r = await Promise.race([
          teste(g),
          new Promise(
            (_, reject) =>
              (timer = setTimeout(
                () => reject(new Error('Tempo esgotado. Verifique as pré-condições.')),
                25000,
              )),
          ),
        ]);
      } finally {
        clearTimeout(timer);
      }
      console.log('  ' + n + '  ' + JSON.stringify(r.dados));
      ok(r.certo, 'Revisar ' + n + ' | ' + JSON.stringify(r.dados));
    });
  } finally {
    await g.close();
  }
}
const naPagina = (fn) => (g) => g.js(fn);

const teste = (n, titulo, fn) => caso(n, titulo, naPagina(fn));
const recarregar = async (g) => {
  await g.p.reload();
  await g.p.waitForSelector('html.ready');
  await g.p.waitForTimeout(250);
};
async function prepararCache(contexto) {
  const p = await contexto.newPage();
  await p.goto('http://127.0.0.1:' + suite.port + '/manifest.json');
  await p.evaluate(async () => {
    for (const k of ['trilha-academica-documentos', 'agenda-documentos'])
      await (await caches.open(k)).put('documento.txt', new Response('Exemplo descartável'));
    if ((await caches.keys()).length !== 2) throw Error('O teste exige dois caches sintéticos');
  });
  await p.close();
}

await teste(
  'N01A',
  'A cópia local não pode sumir ao desvincular uma pasta de conteúdo diferente',
  async () => {
    const raiz = await navigator.storage.getDirectory(),
      dir = await raiz.getDirectoryHandle('Colecao', { create: true });
    const f = await dir.getFileHandle('01.wav', { create: true }),
      w = await f.createWritable();
    await w.write(wav('01.wav', 4, 9, { INAM: 'Outra' }).file);
    await w.close();
    await L.importEntries([wav('Colecao/01.wav', 1, 18, { INAM: 'Minha' })]);
    L.toggleLike(ids()[0], true);
    const antes = [...L.tracks.values()].map((t) => [t.title, t.src, !!t.liked]);
    window.showDirectoryPicker = async () => dir;
    const r = await L.pickRoot();
    const job = await L.scanRoot(r);
    const juntas = [...L.tracks.values()].map((t) => [t.title, t.src, !!t.liked]);
    await L.unlinkRoot(r.id);
    const final = [...L.tracks.values()].map((t) => t.title);
    return {
      certo: final.includes('Minha'),
      dados: { antes, juntas, final, erros: job.failed, gravados: (await S.all('media')).length },
    };
  },
);

await teste(
  'N01B',
  'As duas faixas que só diferem pela caixa do nome devem coexistir em uma pasta compatível',
  async () => {
    const raiz = await navigator.storage.getDirectory(),
      dir = await raiz.getDirectoryHandle('Colecao', { create: true });
    for (const [nome, n] of [
      ['SOL.wav', 2],
      ['sol.wav', 3],
    ]) {
      const f = await dir.getFileHandle(nome, { create: true }),
        w = await f.createWritable();
      await w.write(wav(nome, n, n + 8, { INAM: n === 2 ? 'Luz' : 'Mar' }).file);
      await w.close();
    }
    window.showDirectoryPicker = async () => dir;
    const r = await L.pickRoot();
    const job = await L.scanRoot(r);
    const arquivos = [];
    for await (const k of dir.keys()) arquivos.push(k);
    if (arquivos.length !== 2) throw Error('O sistema não distingue maiúsculas neste volume.');
    const faixas = [...L.tracks.values()].map((t) => t.title);
    return { certo: arquivos.length === faixas.length, dados: { arquivos, faixas, erros: job.failed } };
  },
);

await teste('N02', 'Sincronização de arquivos distintos com mesmo tamanho e nome', async () => {
  const a = wav('Acervo1/01.wav', 1, 11, { INAM: 'Sol' });
  const b = wav('Acervo2/01.wav', 2, 11, { INAM: 'Mar' });
  await L.importEntries([a]);
  await L.checkFiles(); // 2.8.6: até a conferência daqui terminar, um arquivo de mesmo tamanho espera (tests/sync.test.mjs)
  const t = L.find(ids()[0]);
  const at = Date.now();
  const remoto = {
    id: L.trackId(b.path, b.file.size, true),
    path: b.path,
    size: b.file.size,
    name: '01.wav',
  };
  const chave = T.tkey(remoto);
  await T.mergeState(par, {
    seq: 1,
    likes: [[remoto.id, chave, at, at]],
    listens: [[remoto.id, chave, at, 7, 'Mar', ['Outro'], 'Outro álbum']],
  });
  const r = await S.get('tracks', t.id);
  const plano = T.wanted(
    { files: [], man: [[remoto.id, chave, b.file.size, null]], up: new Set(), peerLikes: new Set() },
    'tudo',
  );

  return {
    certo: !r.liked && !r.plays && plano.list.length === 1,
    dados: {
      transferenciasPlanejadas: plano.list.length,
      idsDistintos: t.id !== remoto.id,
      chave,
      local: r.title,
      recebeuCurtida: !!r.liked,
      plays: r.plays,
    },
  };
});

await caso('N03', 'O modo temporário não deve invalidar a cópia permanente anterior', async (g) => {
  const dados = await g.js(async () => {
    const a = wav('Pasta/Um.wav', 1, 13);
    await L.importEntries([a]);
    const id = ids()[0];
    const b = {
      path: a.path,
      file: new File([a.file], a.file.name, { type: 'audio/wav', lastModified: 7000 }),
    };
    await L.importEntries([b], { mode: 'session' });
    return { fonte: L.find(id).src, armazenados: (await S.all('media')).length };
  });
  await recarregar(g);
  Object.assign(
    dados,
    await g.js(async () => {
      const t = [...V.lib.tracks.values()][0];
      return {
        disponivel: V.lib.available(t),
        bytes: (await V.store.get('media', t.id))?.blob?.size,
        abre: await V.lib.getFile(t).then(
          () => true,
          (e) => e.code,
        ),
      };
    }),
  );
  return { certo: dados.disponivel && dados.abre === true, dados };
});

await teste(
  'N04A',
  'A importação mais recente deve prevalecer se outra leitura terminar depois',
  async () => {
    const inicio = gate(),
      retorno = gate(),
      ler = V.tags.parse;
    V.tags.parse = async (f) => {
      if (f.lastModified === 1001) {
        inicio.abrir();
        await retorno.pausa;
      }
      return ler(f);
    };
    // A mesma música, com o arquivo mudado (desde a 2.8.8, outra música no mesmo endereço é outra).
    const nome = { INAM: 'Farol', IART: 'Autor', IPRD: 'Disco' };
    const a = L.importEntries([wav('Colecao/A.wav', 1, 12, { ...nome, IGNR: 'Antes' })]);
    await inicio.pausa;
    const b = L.importEntries([wav('Colecao/A.wav', 2, 15, { ...nome, IGNR: 'Depois' })]);
    await espera(50);
    retorno.abrir();
    const r = await a;
    await b;
    const nova = ids().length;
    V.tags.parse = ler;
    const final = (await S.get('tracks', ids()[0])).genre;
    const audio = await marca(await L.getFile(L.find(ids()[0])));
    return {
      certo: final === 'Depois' && audio === 2 && nova === 1,
      dados: { nova, antigaCancelada: r.cancel, final, audio },
    };
  },
);

await teste('N04B', 'Remover faixa durante a releitura impede seu reaparecimento', async () => {
  const l = await base();
  const inicio = gate(),
    retorno = gate(),
    ler = V.tags.parse;
  V.tags.parse = async (f) => {
    inicio.abrir();
    await retorno.pausa;
    return ler(f);
  };
  const job = L.importEntries([wav('A.wav', 3)]);
  await inicio.pausa;
  await L.removeTracks([l[0]]);
  const removida = !L.find(l[0]);
  retorno.abrir();
  await job;
  V.tags.parse = ler;
  const reapareceu = !!(await S.get('tracks', l[0]));
  return { certo: !reapareceu, dados: { removida, reapareceu } };
});

await teste('N05', 'Releitura de uma pasta mantém a curtida dada durante a gravação de mídia', async () => {
  const path = 'Pasta/Faixa.wav';
  const nome = { INAM: 'Farol', IART: 'Autor', IPRD: 'Disco' }; // a mesma música, com o arquivo mudado (2.8.8)
  await L.importEntries([wav(path, 1, 12, nome)]);
  const id = ids()[0];
  const inicio = gate(),
    retorno = gate(),
    put = S.put;
  S.put = async (k, x, ...args) => {
    if (k === 'media') {
      inicio.abrir();
      await retorno.pausa;
    }
    return put(k, x, ...args);
  };
  const pedido = L.importEntries([wav(path, 2, 12, nome)]);
  await inicio.pausa;
  L.toggleLike(id, true);
  await espera(200);
  const durante = !!(await S.get('tracks', id)).liked;
  retorno.abrir();
  await pedido;
  S.put = put;
  const depois = !!(await S.get('tracks', id)).liked;
  return { certo: durante && depois, dados: { durante, depois } };
});

await caso('N06', 'Uma falha ao gravar metadados não deixa o novo áudio com os dados antigos', async (g) => {
  const dados = await g.js(async () => {
    const path = 'Pasta/A.wav';
    // A mesma música, noutra gravação: a segunda toma o lugar da primeira.
    const nome = { INAM: 'Farol', IART: 'Autor', IPRD: 'Disco' };
    await L.importEntries([wav(path, 1, 12, { ...nome, IGNR: 'Primeira' })]);
    const put = IDBObjectStore.prototype.put;
    let abortou = false;
    IDBObjectStore.prototype.put = function (...args) {
      if (this.name === 'tracks' && this.transaction.objectStoreNames.contains('media')) {
        abortou = true;
        throw new DOMException('Interrupção', 'AbortError');
      }
      return put.apply(this, args);
    };
    let r;
    try {
      r = await L.importEntries([wav(path, 2, 9, { ...nome, IGNR: 'Segunda' })]);
    } finally {
      IDBObjectStore.prototype.put = put;
    }
    if (!abortou) throw Error('O teste não alcançou a transação conjunta de áudio e ficha');
    return { erros: r.failed, naoSalvas: r.unsaved, atualizadas: r.updated };
  });
  await recarregar(g);
  Object.assign(
    dados,
    await g.js(async () => {
      const t = [...V.lib.tracks.values()][0];
      const f = await V.lib.getFile(t);
      return { titulo: t.genre, ficha: t.size, arquivo: f.size };
    }),
  );
  return {
    certo: dados.ficha === dados.arquivo && dados.erros + dados.naoSalvas > 0 && dados.titulo === 'Primeira',
    dados,
  };
});

await teste('N07', 'Fechar o editor deve manter o novo nome vindo do outro aparelho', async () => {
  const l = await base(),
    pl = L.createPlaylist('Manhã', l.slice(0, 3));
  const aberto = V.montar.open(pl.id, 'list');
  await aguarda(() => el('#mt-name'));
  await espera(260);
  await externo(pl, 'Noite', pl.ids);
  await espera(300);
  const recebido = L.playlists.get(pl.id).name,
    campo = el('#mt-name').value;
  el('[data-mt="done"]').click();
  await aberto;
  await espera(200);
  const salvo = (await S.get('playlists', pl.id)).name;
  return { certo: recebido === 'Noite' && salvo === 'Noite', dados: { recebido, campo, salvo } };
});

await teste('N08', 'Desfazer no editor preserva inclusão recebida durante a edição', async () => {
  const l = await base(),
    pl = L.createPlaylist('Teste', l.slice(0, 3));
  const aberto = V.montar.open(pl.id, 'list');
  await aguarda(() => el('#mt-b [data-mt=drop]'));
  await espera(300);
  el('#mt-b [data-mt=drop]').click();
  await espera(200);
  const atual = () => L.playlists.get(pl.id).ids;
  const local = nomes(atual());
  await externo(pl, pl.name, [...atual(), l[3]]);
  await espera(200);
  const recebido = nomes(atual());
  el('[data-mt=undo]').click();
  await espera(200);
  el('[data-mt=done]').click();
  await aberto;
  await espera(200);
  const depois = nomes((await S.get('playlists', pl.id)).ids);
  return { certo: depois.includes('D'), dados: { local, recebido, depois } };
});

await teste('N09', 'Desfazer uma remoção não desfaz o rearranjo posterior', async () => {
  const l = await base(),
    p = L.createPlaylist('Teste', l.slice(0, 4));
  U.go({ v: 'playlist', id: p.id });
  await espera(150);
  U.removeMany(p.id, [l[1]]);
  L.movePlaylistItem(p.id, 2, 1);
  const agora = nomes(p.ids);
  desfazer();
  await espera(250);
  const depois = nomes(p.ids);
  return { certo: depois.replace('B', '') === agora && depois.includes('B'), dados: { agora, depois } };
});

await teste('N10A', 'Dois pares enviam a mesma audição sem duplicar as contagens', async () => {
  const [id] = await base();
  await R.load();
  const et = Date.now() - 60000;
  const st = { seq: 1, listens: [[id, T.tkey(L.find(id)), et, 8, 'A', ['Autor'], 'Disco']] };
  await Promise.all([T.mergeState({ ...par, id: 'um' }, st), T.mergeState({ ...par, id: 'dois' }, st)]);
  const diario = (await R.load()).length,
    banco = (await S.range('kv', 'play:', 'play:\uffff')).length;
  const plays = (await S.get('tracks', id)).plays;
  return { certo: diario === 1 && banco === 1 && plays === 1, dados: { diario, banco, plays } };
});

await teste('N10B', 'Após duas restaurações simultâneas o diário não duplica registros', async () => {
  const [id] = await base();
  await simular(id);
  const b = await L.exportBackup();
  await L.clearListening();
  await Promise.all([L.importBackup(b), L.importBackup(b)]);
  const diario = (await R.load()).length,
    banco = (await S.range('kv', 'play:', 'play:\uffff')).length;
  return { certo: diario === 1 && banco === 1, dados: { diario, banco } };
});

await teste(
  'N11',
  'Falha no diário online não incrementa duas vezes ao repetir a sincronização',
  async () => {
    const [id] = await base();
    await R.load();
    const at = Date.now() - 60000;
    const st = { seq: 1, listens: [[id, T.tkey(L.find(id)), at, 8, 'A', ['Autor'], 'Disco']] };
    const put = S.putMany;
    S.putMany = async (k, x) => {
      if (k === 'kv' && x[0]?.k?.startsWith('play:')) throw new DOMException('Teste', 'AbortError');
      return put(k, x);
    };
    await T.mergeState(par, st);
    S.putMany = put;
    const primeiro = (await S.get('tracks', id)).plays;
    R._reset();
    await R.load();
    await T.mergeState(par, st);
    const final = (await S.get('tracks', id)).plays,
      diario = (await R.load()).length;
    return { certo: final === 1 && diario === 1, dados: { primeiro, final, diario } };
  },
);

await teste('N12', 'Restaurar o mesmo backup após mover o arquivo não deve contar duas vezes', async () => {
  const a = wav('Antes/A.wav', 2);
  await L.importEntries([a]);
  await simular(ids()[0]);
  const b = await L.exportBackup();
  await L.removeTracks(ids());
  await L.importEntries([{ ...a, path: 'Depois/A.wav' }]);
  const r = await L.importBackup(b);
  const contagem = L.find(ids()[0]).plays,
    diario = (await R.load()).length;
  return { certo: diario === 1 && contagem === 1, dados: { associadas: r.matched, diario, contagem } };
});

await caso('N13', 'Uma falha ao apagar o diário deve ser informada e permitir nova tentativa', async (g) => {
  const dados = await g.js(async () => {
    const [id] = await base();
    await simular(id);
    await R.load();
    const apagar = S.delRange;
    S.delRange = async (k, l, h) => {
      if (l === 'play:') throw new DOMException('Teste', 'AbortError');
      return apagar(k, l, h);
    };
    U.go('ajustes');
    U.openSetting?.('erase');
    await aguarda(() => el('[data-act=clear-listening]'));
    el('[data-act=clear-listening]').click();
    const botao = () =>
      [...document.querySelectorAll('.dlg button')].find((b) => b.textContent.includes('Apagar histórico'));
    await aguarda(botao);
    botao().click();
    await espera(650);
    S.delRange = apagar;
    return { aviso: el('#toasts').innerText, memoria: (await R.load()).length };
  });
  await recarregar(g);
  dados.armazenadas = await g.js(async () => (await V.retro.load()).length);
  return { certo: !dados.armazenadas || !dados.aviso.includes('Histórico de escuta apagado'), dados };
});

await teste(
  'N14',
  'Apagar o histórico e adicionar uma audição ao mesmo tempo mantém as três contagens coerentes',
  async () => {
    const [id] = await base();
    await simular(id);
    await R.load();
    const put = S.setKv,
      a = gate(),
      b = gate();
    S.setKv = async (k, v) => {
      const r = await put(k, v);
      if (k === 'history' && !v.length) {
        a.abrir();
        await b.pausa;
      }
      return r;
    };
    const limpar = L.clearListening();
    await a.pausa;
    await simular(id);
    b.abrir();
    await limpar;
    S.setKv = put;
    const diario = (await R.load()).length,
      historico = (await S.kv('history')).length,
      plays = (await S.get('tracks', id)).plays;
    return { certo: diario === historico && plays === historico, dados: { diario, historico, plays } };
  },
);

await teste('N15', 'Retrospectiva respeita o limite de 100% por gênero', async () => {
  await L.importEntries([wav('Teste.wav', 1, 12, { IGNR: 'Rock; rock; ROCK' })]);
  for (let i = 0; i < 5; i++) await simular(ids()[0]);
  const resumo = R.summarize(await R.load(), 'all');
  U.go('retrospectiva');
  await espera(450);
  const percentual = el('#view').innerText.match(/\d+% das músicas tocadas/)?.[0];
  return {
    certo: resumo.genre?.share === 1,
    dados: { audicoes: resumo.plays, genero: resumo.genre, percentual },
  };
});

await caso('N16A', 'Quando outra aba assume a reprodução, a prévia em andamento deve parar', async (g) => {
  await g.js(async () => {
    const l = await base(),
      pl = L.createPlaylist('Teste', [l[0]]);
    await abrir(l);
    U.go({ v: 'playlist', id: pl.id });
    await espera(250);
    el('.mt-sug [data-mt=hear]').click();
    await aguarda(() => V.montar.hear.live && !V.montar.hear.audio.paused);
  });
  const outra = await g.p.context().newPage();
  await outra.goto(g.p.url());
  await outra.bringToFront();
  await outra.waitForSelector('html.ready', { timeout: 4000 });
  await outra.evaluate(() => V.player.play());
  await outra.waitForFunction(() => V.player.isPlaying(), null, { timeout: 4000 });
  const dados = await g.js(async () => {
    const a = V.montar.hear.audio,
      inicio = a.currentTime;
    await espera(500);
    return {
      antigaInativa: V.copia.dormant,
      mudo: V.copia.mute,
      continua: !a.paused && a.currentTime > inicio,
      tempoInicial: inicio,
      tempoFinal: a.currentTime,
    };
  });
  dados.novaTocando = await outra.evaluate(() => V.player.isPlaying());
  return { certo: !dados.continua && dados.antigaInativa, dados };
});

await caso('N16B', 'Aba desativada não volta a tocar após o encerramento do editor', async (g) => {
  await g.js(async () => {
    const l = await base(),
      pl = L.createPlaylist('Teste', [l[0]]);
    P.playContext(l, 0);
    await aguarda(() => P.isPlaying());
    void V.montar.open(pl.id);
    await aguarda(() => el('#mt-a [data-mt=hear]'));
    el('#mt-a [data-mt=hear]').click();
    await aguarda(() => V.montar.hear.live && !V.montar.hear.audio.paused);
  });
  const outra = await g.p.context().newPage();
  await outra.goto(g.p.url());
  await outra.bringToFront();
  await outra.waitForSelector('html.ready', { timeout: 4000 });
  await outra.evaluate(() => V.player.play());
  await outra.waitForFunction(() => V.player.isPlaying(), null, { timeout: 4000 });
  const dados = await g.js(async () => {
    const t = P.time();
    await espera(600);
    return {
      perdeuVez: V.copia.dormant,
      playerAntigo: P.isPlaying(),
      avancou: P.time() > t,
      previa: V.montar.hear.live,
    };
  });
  dados.playerNovo = await outra.evaluate(() => V.player.isPlaying());
  return { certo: !dados.playerAntigo && !dados.previa, dados };
});

await teste('N17A', 'O timer impede que a música retome depois de uma prévia', async () => {
  const l = await base(),
    pl = L.createPlaylist('Lista', [l[0]]);
  U.go({ v: 'playlist', id: pl.id });
  P.playContext(l, 0);
  await aguarda(() => P.isPlaying());
  P.sleepIn(0.025);
  el('.mt-sug [data-mt=hear]').click();
  await aguarda(() => V.montar.hear.live && !V.montar.hear.audio.paused);
  await aguarda(() => !P.nap);
  await espera(300);
  const previaContinua = !V.montar.hear.audio.paused;
  el('.mt-sug [data-mt=hear].on')?.click();
  await espera(500);
  const retomou = P.isPlaying();
  P.pause();
  return { certo: !retomou && !previaContinua, dados: { previaContinua, retomou } };
});

await teste('N17B', 'A prévia não religa o player se a música foi pausada durante a espera', async () => {
  const l = await base(),
    pl = L.createPlaylist('Lista', [l[0]]);
  U.go({ v: 'playlist', id: pl.id });
  P.playContext(l, 0);
  await aguarda(() => P.isPlaying());
  const abrir = L.getFile,
    retorno = gate();
  L.getFile = async (t, ...opt) => {
    await retorno.pausa;
    return abrir(t, ...opt);
  };
  el('.mt-sug [data-mt=hear]').click();
  await espera(250);
  P.pause();
  await espera(100);
  const pausada = !P.isPlaying();
  retorno.abrir();
  await aguarda(() => V.montar.hear.live && !V.montar.hear.audio.paused);
  el('.mt-sug [data-mt=hear].on').click();
  await espera(600);
  L.getFile = abrir;
  const voltou = P.isPlaying();
  P.pause();
  return { certo: pausada && !voltou, dados: { pausada, voltou } };
});

await caso('N18A', 'Silenciar a Trilha enquanto se ouve uma sugestão', async (g) => {
  await g.js(async () => {
    const l = await base(),
      pl = L.createPlaylist('Lista', [l[0]]);
    U.go({ v: 'playlist', id: pl.id });
    await aguarda(() => el('.mt-sug [data-mt=hear]'));
    el('.mt-sug [data-mt=hear]').click();
    await aguarda(() => V.montar.hear.live && !V.montar.hear.audio.paused);
  });
  await g.p.locator('#b-mute').click({ timeout: 2500 });
  const dados = await g.js(async () => {
    await espera(240);
    const a = V.montar.hear.audio;
    return { mudo: P.muted, previaMuda: a.muted, volume: a.volume, andando: !a.paused, tempo: a.currentTime };
  });
  return { certo: dados.mudo && (!dados.andando || dados.previaMuda || !dados.volume), dados };
});

await teste('N18B', 'Prévia silenciada volta a ter volume quando o controle é reativado', async () => {
  const l = await base(),
    pl = L.createPlaylist('Teste', [l[0]]);
  U.go({ v: 'playlist', id: pl.id });
  P.setVolume(0);
  el('.mt-sug [data-mt=hear]').click();
  await aguarda(() => V.montar.hear.live);
  P.setVolume(1);
  await espera(200);
  const a = V.montar.hear.audio;
  return { certo: a.volume === P.audio.volume, dados: { previa: a.volume, player: P.audio.volume } };
});

await teste('N19', 'Fila em andamento conserva a próxima ao apagar a faixa de origem', async () => {
  const l = await base();
  await abrir(l.slice(0, 3));
  P.addToQueue([l[3]]);
  P.next();
  await aguarda(() => P.current === l[3] && P.isPlaying());
  P.pause();
  const antes = fila();
  await L.removeTracks([l[0]]);
  await espera(200);
  const depois = fila();
  P.next();
  await aguarda(() => P.isPlaying());
  P.pause();
  const proxima = nomes([P.current]);
  return { certo: depois === antes && proxima === 'B', dados: { antes, depois, proxima } };
});

await teste(
  'N20',
  'Ao escolher uma faixa da lista, as anteriores devem ser puladas em ordem normal',
  async () => {
    const l = await base();
    await abrir(l.slice(0, 3));
    P.playNext(l.slice(3));
    const antes = fila();
    P.playAhead(4);
    await aguarda(() => P.isPlaying());
    P.pause();
    const tocou = nomes([P.current]),
      depois = fila();
    return { certo: tocou === 'C' && !depois, dados: { antes, tocou, depois } };
  },
);

await teste('N21', 'A fila no aleatório só deve exibir as ocorrências que serão tocadas', async () => {
  const l = await base();
  await abrir(l.slice(0, 3), 0, null, { shuffle: true });
  const antes = fila();
  P.playNext([l[1]]);
  const naFila = fila();
  P.next();
  await aguarda(() => P.isPlaying());
  P.pause();
  const depois = fila();
  U.toggleQueue(true);
  return { certo: naFila === 'B' + depois, dados: { antes, naFila, depois } };
});

await caso('N22', 'Mix não toca uma lista diferente da que está à vista ao virar o dia', async (g) => {
  const relogio = g.p.clock;
  await relogio.setFixedTime(new Date(2026, 11, 28, 23, 59));
  await g.js(async () => {
    await L.importEntries(
      [...'ABCDEFGHIJKLMNOPQR'].map((x, i) => wav(x + '.wav', 10 + i, 8, { IART: 'Autor ' + x, INAM: x })),
    );
    U.go('mix');
    await espera(250);
    window.visivel = nomes([...U.lists][0].ids);
  });
  await relogio.setFixedTime(new Date(2026, 11, 29, 0, 1));
  return g.js(async () => {
    const agora = nomes([...U.lists][0].ids),
      sorteio = nomes(L.dailyMix());
    el('#view [data-act=play][data-ctx=mix]').click();
    await aguarda(() => P.isPlaying());
    P.pause();
    const reproduzido = nomes(P.ctx.ids);
    return { certo: agora === reproduzido, dados: { visivel, agora, sorteio, reproduzido } };
  });
});

await caso('N23A', 'Digitar e mudar a aba em Procurar mantém o foco no diálogo', async (g) => {
  const p = g.p;
  await p.setViewportSize({ width: 860, height: 680 });
  await g.js(async () => {
    await base();
    V.fluxo.show(true, { instant: true });
    el('#fx-search').click();
  });
  const campo = p.locator('.cd-find input');
  await campo.fill('e');
  await p.locator('.cd-find [data-tab=artist]').click({ timeout: 700 });
  await p.waitForTimeout(260);
  const dados = await g.js(() => ({
    ativo: document.activeElement.tagName,
    dentro: el('.cd-find')?.contains(document.activeElement),
    valor: el('.cd-find input')?.value,
  }));
  return { certo: dados.dentro && dados.valor === 'e', dados };
});

await caso('N23B', 'Procurar e selecionar com as setas deve usar os resultados atuais', async (g) => {
  const p = g.p;
  await g.js(async () => {
    await L.importEntries(
      [...'ABC'].map((x, i) =>
        wav(x + '.wav', i + 1, 12, { INAM: 'Nome ' + x, IPRD: 'Disco ' + x, IART: 'Autor ' + x }),
      ),
    );
    V.fluxo.show(true, { instant: true });
    el('#fx-search').click();
  });
  await p.locator('.cd-find input').fill('Nome C');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(500);
  const dados = await g.js(() => ({
    tocou: P.current && L.find(P.current)?.title,
    aberta: !!el('.cd-find'),
    tela: el('#fx')?.innerText?.slice(0, 70),
  }));
  return { certo: dados.tocou === 'Nome C', dados };
});

await caso('N23C', 'Pesquisar no CD e mover o foco não deve deixar as setas sem destino', async (g) => {
  await g.js(async () => {
    await base();
    V.fluxo.show(true, { instant: true });
    el('#fx-search').click();
    el('.cd-find [data-tab=track]').click();
  });
  await g.p.locator('.cd-find input').fill('E');
  await g.p.keyboard.press('ArrowDown');
  await g.p.waitForTimeout(350);
  const dados = await g.js(() => ({
    ativo: document.activeElement.tagName,
    dentro: el('.cd-find')?.contains(document.activeElement),
    primeira: el('.cd-results .fx-card')?.innerText,
  }));
  return { certo: dados.dentro, dados };
});

await caso('N24', 'Uma busca rápida no editor não adiciona uma sugestão anterior', async (g) => {
  const p = g.p;
  const alvo = await g.js(async () => {
    const l = await base();
    const pl = L.createPlaylist('Lista', [l[0]]);
    window.pid = pl.id;
    void V.montar.open(pid);
    await aguarda(() => el('#mt-a .mt-r'));
    return L.find(el('#mt-a .mt-r').dataset.id).title === 'F' ? 'E' : 'F';
  });
  await p.locator('#mt-q').fill(alvo);
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('Enter');
  await p.waitForTimeout(460);
  const dados = await g.js(() => ({
    playlist: nomes(L.playlists.get(pid).ids),
    texto: el('#mt-q').value,
    primeiro: el('#mt-a .mt-r')?.innerText.slice(0, 22),
  }));
  return { certo: dados.playlist === 'A' + alvo, dados };
});

await teste('N25A', 'Vários gêneros de um campo ID3v2.4 devem aparecer na biblioteca', async () => {
  const tag = (texto) => {
    const bytes = [3, ...new TextEncoder().encode(texto)];
    const quadro = [84, 67, 79, 78, 0, 0, 0, bytes.length, 0, 0, ...bytes];
    return new Uint8Array([73, 68, 51, 4, 0, 0, 0, 0, 0, quadro.length, ...quadro]);
  };
  const entrada = (n, s) => {
    const a = wav(n + '.wav', n);
    a.file = new File([tag(s), a.file], n + '.wav', { type: 'audio/wav' });
    return a;
  };
  const a = entrada(1, 'Rock\0Jazz'),
    b = entrada(2, 'Rock; Jazz');
  const metadados = (await V.tags.parse(a.file)).genre;
  await L.importEntries([a, b]);
  const n = L.genres.get('jazz')?.tracks.length;
  return { certo: n === 2, dados: { metadados, jazz: n, rock: L.genres.get('rock')?.tracks.length } };
});

await teste('N25B', 'Dois valores no campo de intérpretes do M4A devem ser lidos por inteiro', async () => {
  const raw = (x) => new TextEncoder().encode(x),
    four = (x) => new Uint8Array([0, 0, x >> 8, x & 255]);
  const cat = (...xs) => new Uint8Array(xs.flatMap((a) => [...a]));
  const box = (k, ...args) => {
    const body = cat(...args);
    return cat(
      four(body.length + 8),
      Uint8Array.from(k, (s) => s.charCodeAt(0)),
      body,
    );
  };
  const data = (s) => box('data', four(1), four(0), raw(s));
  const tags = box(
    'ilst',
    box('©nam', data('Um')),
    box('©ART', data('Norte'), data('Sul')),
    box('©gen', data('Rock'), data('Jazz')),
  );
  const a = new Blob([
    box('ftyp', raw('M4A '), four(0), raw('isom')),
    box('moov', box('udta', box('meta', four(0), tags))),
  ]);
  const t = await V.tags.parse(a);
  return {
    certo: t.artists.includes('Sul') && t.artists.includes('Norte'),
    dados: { artistas: t.artists, genero: t.genre, titulo: t.title },
  };
});

await teste(
  'N26',
  'Ler formatos locais de legenda com quebras de linha CR e CRLF dá o mesmo resultado',
  async () => {
    const t = ['[00:01.00]Um', '[00:02.00]Dois', '[00:03.00]Três'];
    const simples = L.parseLRC(t.join('\r')).map((l) => l.s),
      duplas = L.parseLRC(t.join('\r\n')).map((l) => l.s);
    return { certo: simples.join() === duplas.join(), dados: { simples, duplas } };
  },
);

await caso('N27', 'Nova versão idêntica a outra deve liberar a cópia redundante', async (g) => {
  const dados = await g.js(async () => {
    const a = wav('Disco/A.wav', 3, 11, { INAM: 'Igual', IART: 'Autor' }),
      b = wav('Disco/B.wav', 2, 11, { INAM: 'Igual', IART: 'Autor' });
    await L.importEntries([a, b]);
    const inicio = L.spare.size;
    await V.repetidas.clean();
    const c = { path: b.path, file: new File([a.file], 'B.wav', { lastModified: 1001, type: 'audio/wav' }) };
    await L.importEntries([c]);
    const fotos = await S.all('media');
    const iguais = fotos.length === 2 && (await V.repetidas.equal(fotos[0].blob, fotos[1].blob));
    await V.repetidas.clean();
    return { inicio, iguais, restam: L.spare.size, bytes: L.stats().spare };
  });
  await recarregar(g);
  dados.aposReabrir = await g.js(async () => {
    await V.repetidas.clean();
    return V.lib.spare.size;
  });
  return { certo: dados.restam === 0, dados };
});

await teste(
  'N28',
  'Duas gravações simultâneas rejeitadas devem preservar o estado inicial das curvas',
  async () => {
    const C = V.curvas,
      E = V.eq,
      textoInicial = E.text();
    const curva = (n) => C.lines('curva ' + n + ' = ' + C.fmtGains(C.BANDS.map(() => 2)));
    const put = S.putMany;
    S.putMany = async (k, x) => {
      if (k === 'kv' && x.some((r) => r.k === 'eq:texto'))
        throw new DOMException('Interrupção', 'AbortError');
      return put(k, x);
    };
    const tentativas = await Promise.allSettled([
      E.commit(curva('teste-a'), 'colar'),
      E.commit(curva('teste-b'), 'colar'),
    ]);
    S.putMany = put;
    const depois = E.text(),
      gravado = await S.kv('eq:texto', '');
    return {
      certo: depois === textoInicial,
      dados: { tentativas: tentativas.map((x) => x.status), antes: textoInicial, depois, gravado },
    };
  },
);

await teste('N29', 'Preservar o cache de um projeto distinto hospedado na mesma origem', async () => {
  await navigator.serviceWorker.ready;
  await aguarda(() => navigator.serviceWorker.controller);
  await espera(300);
  const depois = await caches.keys();
  const exemplo = 'trilha-academica-documentos',
    controle = 'agenda-documentos';
  return {
    certo: depois.includes(exemplo) && depois.includes(controle),
    dados: { antes: [exemplo, controle], depois },
  };
});

await caso('N30', 'O navegador avisa quando nenhum arquivo enviado em Abrir com pode ser lido', async (g) => {
  const dados = await g.js(async () => {
    await base();
    U.go('inicio');
    await espera(400);
    const antes = el('#toasts').innerText;
    await V.pwa.launch({
      files: [
        {
          kind: 'file',
          getFile: async () => {
            throw new DOMException('O arquivo mudou de lugar', 'NotFoundError');
          },
        },
      ],
    });
    await espera(500);
    return {
      antes,
      depois: el('#toasts').innerText,
      dialogo: el('.dlg')?.innerText || '',
      tocando: P.isPlaying(),
    };
  });
  return { certo: dados.depois !== dados.antes || !!dados.dialogo, dados };
});

await teste('C01', 'Fila vazia de contexto continua executável após o fim da primeira faixa', async () => {
  const l = await base();
  P.addToQueue([l[2], l[3]]);
  P.playAhead(0);
  await aguarda(() => P.isPlaying());
  const tocou = nomes([P.current]);
  P.next();
  await aguarda(() => P.isPlaying());
  const segunda = nomes([P.current]);
  P.seek(11.5);
  await espera(1450);
  return {
    certo: !P.isOn() && !P.isBusy(),
    dados: { tocou, segunda, ligado: P.isOn(), ocupado: P.isBusy(), t: P.time() },
  };
});

await teste('C02', 'O nome de um álbum com dois-pontos pode ser encontrado', async () => {
  const a = wav('a.wav', 1, 10, { IART: 'Teste', INAM: 'Um', IPRD: 'Dia: Noite' });
  await L.importEntries([a]);
  const r = L.search('Noite');
  return {
    certo: r.tracks.length === 1 && r.albums.length === 1,
    dados: { faixas: r.tracks.length, albuns: r.albums.length },
  };
});

await caso('C03', 'O foco não se perde ao filtrar sugestões sem resultados', async (g) => {
  const p = g.p;
  await p.setViewportSize({ width: 390, height: 844 });
  await g.js(async () => {
    await base();
    void V.montar.open();
    await aguarda(() => el('#mt-a .mt-r'));
  });
  await p.locator('#mt-q').fill('!!!');
  await p.keyboard.press('ArrowDown');
  await p.waitForTimeout(400);
  const dados = await g.js(() => ({
    ativo: document.activeElement.tagName,
    dentro: el('.montar')?.contains(document.activeElement),
    mostra: el('#mt-a').innerText.slice(0, 50),
  }));
  return { certo: dados.dentro, dados };
});

await teste(
  'C04',
  'Excluir uma sugestão enquanto toca uma prévia devolve a reprodução principal',
  async () => {
    const l = await base();
    const p = L.createPlaylist('Teste', l.slice(0, 1));
    U.go({ v: 'playlist', id: p.id });
    P.playContext(l, 0);
    await aguarda(() => P.isPlaying());
    const h = el('.mt-sug [data-mt=hear]');
    h.click();
    await aguarda(() => V.montar.hear.live);
    const n = V.montar.hear.id;
    await L.removeTracks([n]);
    await espera(700);
    return {
      certo: P.isPlaying() && !V.montar.hear.live,
      dados: { tocando: P.isPlaying(), trecho: V.montar.hear.live },
    };
  },
);

await teste('C05', 'Quatro dias com audições na virada do ano e escolha inicial de janeiro', async () => {
  const l = await base();
  const now = new Date(2026, 0, 2, 12).getTime();
  const log = [-3, -2, -1, 0].map((d) => ({ id: l[0], s: 10, at: new Date(2026, 0, 2 + d, 2).getTime() }));
  const r = R.summarize(log, '30d', now);
  return {
    certo:
      r.days === 4 && r.timeline.length === 30 && r.streak?.len === 4 && R.defaultPeriod(log, now) === '2025',
    dados: {
      dias: r.days,
      barras: r.timeline.length,
      seguidos: r.streak?.len,
      ano: R.defaultPeriod(log, now),
    },
  };
});

await teste(
  'C06',
  'Reimportar um arquivo como temporário não deve perder sua cópia ao recarregar',
  async () => {
    const a = wav('Pasta/A.wav', 1);
    await L.importEntries([a]);
    await L.importEntries([a], { mode: 'session' });
    const t = L.find(ids()[0]);
    return { certo: t.src === 'blob', dados: { fonte: t.src } };
  },
);

await teste('C07', 'Novo arquivo de texto após regravação não substitui preferência manual', async () => {
  const a = wav('Pasta/A.wav', 1);
  await L.importEntries([a]);
  const t = ids()[0];
  await L.setLyrics(t, 'mine', 'Texto manual');
  const b = wav('Pasta/A.wav', 2);
  await L.importEntries([b, { path: 'Pasta/A.lrc', file: new File(['Texto da pasta'], 'A.lrc') }]);
  const dados = await L.lyricsOf(L.find(t));
  return { certo: dados.text === 'Texto manual', dados };
});

await teste(
  'C08',
  'Ao apagar a faixa que toca sem fila manual, a próxima fica preparada em pausa',
  async () => {
    const l = await base();
    await abrir(l);
    await L.removeTracks([l[0]]);
    await espera(350);
    const dados = { preparada: nomes([P.current]), fila: fila(), pausa: !P.isPlaying() };
    return { certo: dados.preparada === 'B' && dados.pausa, dados };
  },
);

await caso(
  'C09',
  'Reabrir após apagar histórico durante uma reprodução não restaura a audição',
  async (g) => {
    const dados = await g.js(async () => {
      const l = await base();
      P.playContext(l, 0);
      await aguarda(() => R.live());
      P.pause();
      P.flush();
      await espera(240);
      await L.clearListening();
      return { antes: (await R.load()).length };
    });
    await recarregar(g);
    dados.depois = await g.js(async () => (await V.retro.load()).length);
    return { certo: dados.depois === 0, dados };
  },
);

await teste('C10', 'O teclado deve poder procurar por espaço vazio sem que a busca falhe', async () => {
  const a = await base();
  V.fluxo.show(true, { instant: true });
  el('#fx-search').click();
  await espera(120);
  const input = el('.cd-find input');
  input.value = '   ';
  input.dispatchEvent(new Event('input'));
  await espera(300);
  const dados = { aberto: !!el('.cd-find') };
  return { certo: dados.aberto, dados };
});

await caso('C11', 'O app continua abrindo e tocando em uma origem local desligada', async (g) => {
  const { startServer } = await import(pathToFileURL(resolve('tests/servidor.mjs')).href);
  const { server, port } = await startServer({ root: resolve('.') });
  const p = g.p;
  const url = 'http://127.0.0.1:' + port + '/index.html';
  try {
    const amostra = await g.js(async () => [
      ...new Uint8Array(await wav('teste.wav', 1, 3).file.arrayBuffer()),
    ]);
    await p.goto(url);
    await p.waitForSelector('html.ready');
    await p.evaluate(async (a) => {
      await V.lib.clearAll();
      await V.lib.importEntries([
        { path: 'teste.wav', file: new File([new Uint8Array(a)], 'teste.wav', { type: 'audio/wav' }) },
      ]);
      await navigator.serviceWorker.ready;
    }, amostra);
    await p.waitForFunction(() => !!navigator.serviceWorker.controller);
  } finally {
    server.close();
    server.closeAllConnections?.();
  }
  await recarregar(g);
  const dados = await g.js(async () => {
    const P = V.player;
    P.playContext([...V.lib.tracks.keys()], 0);
    await new Promise((r) => setTimeout(r, 600));
    return { faixas: V.lib.tracks.size, player: P.isPlaying() };
  });
  return { certo: dados.faixas === 1 && dados.player, dados };
});

await teste('C12', 'O mesmo registro recebido em sequência não aumenta duas vezes a contagem', async () => {
  const [id] = await base();
  await R.load();
  const at = Date.now() - 60000;
  const st = { seq: 1, listens: [[id, T.tkey(L.find(id)), at, 8, 'A', ['Autor'], 'Disco']] };
  await T.mergeState({ ...par, id: 'um' }, st);
  await T.mergeState({ ...par, id: 'dois' }, st);
  const diario = (await R.load()).length,
    banco = (await S.range('kv', 'play:', 'play:\uffff')).length,
    plays = (await S.get('tracks', id)).plays;
  return { certo: diario === 1 && banco === 1 && plays === 1, dados: { diario, banco, plays } };
});

await teste('C13', 'Uma edição durante a limpeza não recria dados sem áudio', async () => {
  const [id] = await base();
  const pl = L.createPlaylist('Teste', [id]);
  const clear = S.clear, a = gate(), b = gate();
  S.clear = async (...args) => {
    await clear(...args);
    a.abrir();
    await b.pausa;
  };
  try {
    const clean = L.clearAll();
    await a.pausa;
    L.toggleLike(id, true);
    L.addToPlaylist(pl.id, ids());
    b.abrir();
    await clean;
    await espera(60);
    const dados = await Promise.all(['tracks', 'media', 'playlists'].map(async k => (await S.all(k)).length));
    return { certo: dados.every(n => !n), dados };
  } finally {
    b.abrir();
    S.clear = clear;
  }
});

if (!total) throw Error('Nenhum caso selecionado. Use, por exemplo, N01 ou C01.');
await suite.done();
