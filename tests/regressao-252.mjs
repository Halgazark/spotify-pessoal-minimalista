/*
 * Trilha 2.5.2 | Casos adicionais de regressão | 29/12/2026
 * Na raiz de uma cópia do projeto, execute node tests/regressao-252.mjs
 * Pré-requisitos do projeto: Node, Playwright e Chromium (tests/navegador.mjs).
 * Exemplo de filtro: node tests/regressao-252.mjs 01 03 09
 * Cada caso abre um perfil temporário no servidor local de testes, sem dados pessoais.
 * O resultado esperado é o comportamento corrigido. A versão auditada falha nestes casos.
 * Os casos 03 e 04 injetam erros de armazenamento. O 10 usa um backup com repetição.
 * Os testes usam a interface e também as funções que a alimentam.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { start, PC, ok } = await import(pathToFileURL(resolve('tests/navegador.mjs')).href);
const filtro = new Set(process.argv.slice(2).map(x => x.padStart(2, '0')));
const suite = await start();
let total = 0;

async function caso(n, nome, teste) {
  if (filtro.size && !filtro.has(n)) return;
  total++;
  const g = await suite.open(n, { ...PC, reducedMotion: 'reduce' });
  try {
    await g.step(nome, async () => {
      await g.js(async () => {
        if (location.hostname !== '127.0.0.1') throw Error('Este teste só roda no servidor local.');
        const { lib:L, ui:U, player:P, store:S } = V;
        const espera = ms => new Promise(r => setTimeout(r, ms));
        const el = s => document.querySelector(s);
        const aguarda = async f => {
          for(let i = 0; i < 120; i++) {
            if (f()) return;
            await espera(50);
          }
          throw Error('Pré-condição não atendida. ' + f.toString());
        };
        // PCM mono silencioso. O primeiro valor diferencia arquivos do mesmo tamanho.
        function wav(path, valor, segundos = 12, info = {}) {
          const itens = Object.entries(info).map(([k,v]) => [k, v + '\0']);
          const tam = itens.reduce((n,[,v]) => n + 8 + v.length + v.length % 2, 4);
          const pcm = 16000 * segundos;
          const buf = new ArrayBuffer(44 + pcm + 8 + tam);
          const d = new DataView(buf);
          const ascii = (i,s) => [...s].forEach((c,j) => d.setUint8(i+j,c.charCodeAt(0)));
          const i16 = (i,n) => d.setInt16(i,n,true);
          const i32 = (i,n) => d.setInt32(i,n,true);
          ascii(0,'RIFF'); i32(4,buf.byteLength-8); ascii(8,'WAVEfmt '); i32(16,16);
          i16(20,1); i16(22,1); i32(24,8000); i32(28,16000); i16(32,2); i16(34,16);
          ascii(36,'data'); i32(40,pcm); i16(44,valor);
          let p = 44+pcm;
          ascii(p,'LIST'); i32(p+4,tam); ascii(p+8,'INFO'); p+=12;
          for (const [k,v] of itens) {
            ascii(p,k); i32(p+4,v.length); ascii(p+8,v); p+=8 + v.length + v.length%2;
          }
          return {path,file:new File([buf],path.split('/').pop(),{type:'audio/wav',lastModified:1000+valor})};
        }
        const marca = async f => new DataView(await f.slice(44,46).arrayBuffer()).getInt16(0,true);
        const ids = () => [...L.tracks.keys()];
        const base = async () => {
          await L.importEntries(['A','B','C','D','E','F'].map((s,i)=>wav(s+'.wav',20+i)));
          await espera(350);
          return ids().sort((a,b)=>L.find(a).title.localeCompare(L.find(b).title));
        };
        Object.assign(window,{L,U,P,S,espera,el,aguarda,wav,marca,ids,base});
        await L.clearAll();
        await espera(250);
      });
      const r = await teste(g);
      console.log('  ' + n + '  ' + JSON.stringify(r.dados));
      ok(r.certo, 'Revisar ' + n + ' | ' + JSON.stringify(r.dados));
    });
  } finally { await g.close(); }
}
const naPagina = fn => g => g.js(fn);

await caso('01','Arquivos avulsos diferentes com nome e tamanho iguais',naPagina(async()=>{
  const a=wav('01.wav',1,12,{INAM:'Sol'}), b=wav('01.wav',2,12,{INAM:'Mar'});
  if(a.file.size!==b.file.size) throw Error('O teste requer tamanhos iguais');
  await L.importEntries([a]);
  const primeiro=ids()[0]; L.toggleLike(primeiro,true); const pl=L.createPlaylist('Teste',[primeiro]);
  const r=await L.importEntries([b]);
  const faixas=[...L.tracks.values()].map(t=>[t.title,!!t.liked]);
  const gravado=await marca(await L.getFile(L.find(primeiro)));
  const naPlaylist=L.playlists.get(pl.id)?.ids.map(id=>L.find(id)?.title);
  return {certo:gravado===1 && naPlaylist?.[0]==='Sol' && L.find(primeiro).liked && (faixas.length===2 || r.failed>0 || r.cancel),dados:{faixas,naPlaylist,gravado,bytes:a.file.size,erros:r.failed,atualizadas:r.updated}};
}));

await caso('02','Backup com o mesmo caminho e outra gravação',naPagina(async()=>{
  await L.importEntries([wav('Pasta/01.wav',1,17,{INAM:'Original'})]);
  L.toggleLike(ids()[0],true); L.countPlay(ids()[0],null);
  const pl=L.createPlaylist('Caminhos',ids());
  const b=await L.exportBackup(); await L.clearAll();
  await L.importEntries([wav('Pasta/01.wav',2,9,{INAM:'Outra faixa'})]);
  const r=await L.importBackup(b), t=L.find(ids()[0]);
  const wrong=L.playlists.get(pl.id).ids.some(id=>L.find(id)===t)||L.history.some(h=>L.find(h.id)===t);
  return {certo:!r.matched&&!t.liked&&!t.plays&&!wrong,dados:{associadas:r.matched,nome:t.title,curtida:!!t.liked,plays:t.plays}};
}));

await caso('03','Limpeza parcial não pode anunciar sucesso',async g=>{
  const dados=await g.js(async()=>{
    await base();
    const clear=S.clear;
    S.clear=async k=>{if(k==='tracks')throw new DOMException('Teste','AbortError');return clear(k)};
    U.go('ajustes'); U.openSetting?.('erase'); el('[data-act=clear-all]').click();
    const confirma=()=>[...document.querySelectorAll('.dlg button')].find(b=>b.textContent.includes('Limpar tudo'));
    await aguarda(confirma); confirma().click(); await espera(900); S.clear=clear;
    return {aviso:el('#toasts').innerText,faixas:(await S.all('tracks')).length,audios:(await S.all('media')).length};
  });
  await g.p.reload(); await g.p.waitForSelector('html.ready');
  dados.reabertas=await g.js(()=>V.lib.tracks.size);
  return {certo:!dados.reabertas || (dados.aviso.length>0&&!dados.aviso.includes('Biblioteca limpa')&&dados.audios===dados.faixas),dados};
});

await caso('04','Falha de gravação de playlist precisa ser informada',naPagina(async()=>{
  const lista=await base();
  const put=S.put;
  S.put=async(k,...args)=>{if(k==='playlists')throw new DOMException('Teste','AbortError');return put(k,...args)};
  const pl=L.createPlaylist('Falha intencional',lista);
  await espera(450); S.put=put;
  const memoria=L.playlists.has(pl.id), banco=!!await S.get('playlists',pl.id), aviso=el('#toasts').innerText;
  return {certo:banco||!!aviso||!memoria,dados:{memoria,banco,aviso}};
}));

await caso('05','Tocar novamente deve usar o áudio atualizado',naPagina(async()=>{
  const path='Disco/Original.wav';
  await L.importEntries([wav(path,12,15)]);
  const id=ids()[0]; P.playContext([id],0); await aguarda(()=>P.isPlaying()); P.pause();
  await L.importEntries([wav(path,13,9)]); await espera(300);
  const atual=ids()[0]; P.playContext([atual],0); await aguarda(()=>P.isPlaying()); await espera(100); P.pause();
  const salvo=await marca(await L.getFile(L.find(atual))), tocado=await marca(P.currentFile());
  return {certo:salvo===tocado,dados:{salvo,tocado,duracaoAudio:P.audio.duration,duracaoFicha:L.find(atual).duration}};
}));

await caso('06','Releitura deve encontrar letra e capa adicionadas depois',naPagina(async()=>{
  const a=wav('Pasta/Faixa.wav',1); await L.importEntries([a]);
  const c=document.createElement('canvas'); c.width=c.height=300;
  const img=await new Promise(r=>c.toBlob(r));
  const extras=[{path:'Pasta/Faixa.lrc',file:new File(['[00:01]Um\n[00:03]Dois\n[00:05]Três'],'Faixa.lrc')},
    {path:'Pasta/cover.png',file:new File([img],'cover.png',{type:'image/png'})}];
  const ler=async()=>{const t=L.find(ids()[0]);return {letra:!!(await L.lyricsOf(t))?.synced,capa:!!t.cover}};
  await L.importEntries([a,...extras]); const normal=await ler();
  const control={...a,file:new File([a.file],a.file.name,{type:a.file.type,lastModified:9000})};
  await L.importEntries([control,...extras]); const controle=await ler();
  if(!controle.letra||!controle.capa)throw Error('Controle inválido. Confira a capa e o LRC.');
  return {certo:normal.letra&&normal.capa,dados:{normal,controle}};
}));

await caso('07','Atualizar artista e álbum a cada audição',naPagina(async()=>{
  await L.importEntries(['A','B','C'].map((x,i)=>wav(x+'.wav',i+1,12,{IART:'Autor '+x,IPRD:'Disco '+x,INAM:'Faixa '+x})));
  await espera(350);
  for(const id of ids()){
    const at=L.countPlay(id,{type:'album',id:L.albumOf.get(id)}); V.retro.start(id,8,at);V.retro.end();
  }
  await espera(400); U.go('musicas'); U.go('inicio');
  const albuns=[...L.albums.values()].map(a=>a.plays), artistas=[...L.artists.values()].map(a=>a.plays);
  const diario=(await V.retro.load()).length, mostra=el('#view').innerText.includes('Mais tocados');
  L.rebuild();
  const controle={albuns:[...L.albums.values()].map(a=>a.plays),artistas:[...L.artists.values()].map(a=>a.plays)};
  return {certo:diario===3&&albuns.length===3&&artistas.length===3&&[...albuns,...artistas].every(x=>x===1),
    dados:{albuns,artistas,diario,mostra,controle}};
}));

await caso('08','Gêneros equivalentes na mesma tag devem contar uma vez',naPagina(async()=>{
  await L.importEntries([wav('Faixa.wav',1,12,{IGNR:'Rock; rock; ROCK'})]);
  const grupo=U.resolve('genre:rock');
  return {certo:grupo?.ids.length===1,dados:{noGrupo:grupo?.ids.length,naBiblioteca:L.tracks.size}};
}));

await caso('09','No aleatório, selecionar F não descarta D e E',naPagina(async()=>{
  const lista=await base(); P.playContext(lista.slice(0,3),0,null,{shuffle:true}); await aguarda(()=>P.isPlaying());
  P.addToQueue(lista.slice(3)); P.playAhead(2); await aguarda(()=>P.current===lista[5]&&P.isPlaying()); P.pause();
  const u=P.upcoming(); const depois=[...u.queue,...u.next].map(id=>L.find(id).title);
  return {certo:depois.includes('D')&&depois.includes('E'),dados:{escolhida:L.find(P.current).title,depois}};
}));

await caso('10','Desfazer deve restaurar uma playlist antiga com repetição',naPagina(async()=>{
  const lista=await base(),pl=L.createPlaylist('Antiga',lista.slice(0,4));
  const b=JSON.parse(await L.exportBackup()); b.playlists[0].ids.splice(2,0,lista[0]);
  await L.importBackup(JSON.stringify(b)); const ler=()=>L.playlists.get(pl.id).ids.map(id=>L.find(id).title).join('');
  const antes=ler(); U.sortPlaylist(pl.id,'title'); const ordenada=ler();
  const voltar=[...document.querySelectorAll('#toasts button')].find(b=>b.textContent.trim()==='Desfazer');
  if(!voltar)throw Error('Sem botão Desfazer');
  voltar.click();await espera(300); const depois=ler();
  return {certo:antes===depois,dados:{antes,ordenada,depois}};
}));

await caso('11','Busca aberta deve refletir a mudança de nome',naPagina(async()=>{
  const pl=L.createPlaylist('Particular',await base());U.setQuery('Particular');await espera(450);
  const nome=()=>el('#results .best .nm')?.innerText||'';
  const antes=nome(); L.renamePlaylist(pl.id,'Trabalho');await espera(800);
  return {certo:antes==='Particular'&&nome()!=='Particular',dados:{antes,depois:nome(),total:L.search(U.q).playlists.length}};
}));

await caso('12','A seguir deve exibir o nome atual da playlist',naPagina(async()=>{
  const lista=await base(),pl=L.createPlaylist('Nome inicial',lista);
  P.playContext(lista,0,{type:'playlist',id:pl.id,name:pl.name});
  await aguarda(()=>P.isPlaying());P.pause(); L.renamePlaylist(pl.id,'Novo nome');await espera(300);
  U.toggleQueue(true);await espera(250);
  const titulo=[...document.querySelectorAll('#queue-b .q-sec')].at(-1)?.innerText;
  return {certo:!!titulo?.includes('Novo nome'),dados:{titulo,atual:pl.name}};
}));

await caso('13','Atalho para a tela que está atrás de Tocando agora',naPagina(async()=>{
  const lista=await base();P.playContext(lista,0);await aguarda(()=>P.isPlaying());P.pause();
  U.go('curtidas'); U.openNp();await espera(300);
  await V.pwa.launch({targetURL:location.origin+'/#curtidas'});await espera(350);
  return {certo:el('#np').hidden&&U.route.v==='curtidas',dados:{destino:U.route.v,coberto:!el('#np').hidden}};
}));

await caso('14','Início deve acompanhar a primeira e a última curtida',naPagina(async()=>{
  const [id]=await base(); U.go('inicio',{force:true});
  const tile=()=>!!el('.starts [data-go=curtidas]');
  L.toggleLike(id,true); await espera(500);const primeira=tile(); U.refresh(); const controle=tile();
  L.toggleLike(id,false);await espera(500);const ultima=tile();
  return {certo:primeira&&controle&&!ultima,dados:{primeira,controle,ultima}};
}));

await caso('15','Intensidade do equalizador ao recarregar logo após o ajuste',async g=>{
  await g.js(async()=>{V.eq.setPct(50);await espera(500)});
  const antes=await g.js(async()=> (await S.kv('eq:modo'))?.pct);
  if(antes!==50)throw Error('A intensidade inicial não foi persistida.');
  await g.js(()=>V.eq.setPct(125));
  await g.p.reload();await g.p.waitForSelector('html.ready');
  const depois=await g.js(()=>V.eq.pct);
  return {certo:depois===125,dados:{antes,escolhida:125,depois}};
});
await caso('16','Mostrar outras deve incluir a alternativa ainda inédita',naPagina(async()=>{
  const entradas=[...'ABCDEFGH'].map((x,i)=>wav(x+'.wav',i+1,12,{IART:i===7?'Outro':'Mesmo',INAM:'Faixa '+x,IPRD:'Disco '+x}));
  await L.importEntries(entradas);await espera(350);
  const id=x=>[...L.tracks.values()].find(t=>t.title==='Faixa '+x).id;
  const pl=L.createPlaylist('Teste',[id('A')]); U.go({v:'playlist',id:pl.id});await espera(400);
  const ver=()=>[...document.querySelectorAll('.mt-sug .mt-r')].map(r=>L.find(r.dataset.id).title.slice(-1)).sort().join('');
  const antes=ver(); el('[data-mt="page-others"]').click();await espera(400);const depois=ver();
  return {certo:antes!==depois && new Set((antes+depois).split('')).size===7,dados:{antes,depois,disponiveis:L.tracks.size-1}};
}));

await caso('17','Fim de CD de uma faixa no Modo CD',naPagina(async()=>{
  await L.importEntries([wav('Unica.wav',1,5,{IART:'Teste',IPRD:'Disco solo',INAM:'Unica'})]);await espera(350);
  const album=[...L.albums.values()][0];U.settings.visual='tocando';V.fluxo.show(true,{instant:true});
  U.playCtx('album:'+album.id,{index:0});await aguarda(()=>P.isPlaying());
  if (!P.ending(P.ctx.src)) throw Error('A tela Tocando precisa estar à vista');
  P.seek(4); await aguarda(()=>!P.isOn());await espera(1000);
  const aviso=el('#fx-live').textContent;
  return {certo:P.over&&!!aviso,dados:{fim:P.over,aviso,tempo:P.time(),duracao:P.duration()}};
}));

if(!total)console.log('Informe números de 01 a 17 ou omita o filtro.');
await suite.done();
