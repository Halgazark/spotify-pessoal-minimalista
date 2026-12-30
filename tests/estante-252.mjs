import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { start, PC, PHONE, ok } = await import(pathToFileURL(resolve('tests/navegador.mjs')).href);
const suite = await start();
const filtro = process.argv.slice(2);
async function check(id, titulo, fn, opts={}){
 if(filtro.length && !filtro.includes(id))return;
 const g=await suite.open(id,{...suite.devices[PHONE],viewport:{width:390,height:844},...opts});
 await g.step(titulo,async()=>{
  await g.js(async()=>{
    if(location.hostname!=='127.0.0.1')throw Error('Uso somente local');
    const {lib:L, player:P, fluxo:F,ui:U}=V;
    const el=s=>document.querySelector(s), espera=ms=>new Promise(r=>setTimeout(r,ms));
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
    const importar=async(n=1,ini=1)=>{
      const arquivos=Array.from({length:n},(_,i)=>{
        const k=ini+i, s=String(k).padStart(2,'0');
        return wav('pasta/'+s+'.wav',k,20,{IART:'Artista',IPRD:'Album '+s,INAM:'Musica '+s});
      });
      await L.importEntries(arquivos);await espera(600);
    };
    const colecao=()=>{U.settings.visual='encarte';F.show(true,{instant:true})};
    const atual=()=>({titulo:el('#cd-body .cd-name h2')?.innerText??null,vazio:el('.cd-empty h2')?.innerText??null,albuns:L.albums.size,indice:el('#cd-body [data-offset="0"]')?.dataset.at??null,animando:el('#cd-body').classList.contains('gliding')});
    Object.assign(window,{L,P,F,U,el,espera,wav,importar,colecao,atual});
    await L.clearAll();await espera(350)
  });
  console.log(id,await g.js(()=>V.versao));
  const r=await fn(g);console.log(id+' '+JSON.stringify(r));ok(r.ok,'Revisar '+id);
 });
 await g.close();
}
for (const arrastar of [true,false])await check(arrastar?'A':'AC','Importar o primeiro álbum após um gesto na estante vazia',async g=>{
 await g.js(()=>colecao());
 await g.p.waitForTimeout(300);
 if(arrastar)await g.swipe(305,240,85,240,{steps:10,hold:150});
 return g.js(async()=>{
  const antes=atual(); await importar(3); const depois=atual();F.show(false);F.show(true,{instant:true});await espera(300);
  return {antes,depois,reaberta:atual(),ok:depois.albuns===3&&!!depois.titulo}
 });
});
await check('B','Não aplicar uma busca do trilho anterior ao novo destino da coleção',async g=>g.js(async()=>{
 await importar(26);colecao();await espera(300);
 const r=el('#cd-rail input'),ir=n=>{r.value=n;r.dispatchEvent(new Event('input',{bubbles:true}))};
 const p1=L.createPlaylist('Favoritas',[...L.tracks.keys()].slice(0,3));const p2=L.createPlaylist('Trabalho',[...L.tracks.keys()].slice(3,6));await espera(500);
 ir(10);ir(21);
 F.encarte.pick('playlist:'+p1.id,false);
 const pedido=atual();await espera(1400);
 const fim=atual();return {pedido,fim,ok:fim.titulo===pedido.titulo}
}));
await check('C','Após selecionar o fim do trilho e mudar a ordem, manter o primeiro álbum',async g=>g.js(async()=>{
 await importar(26);colecao();await espera(300);
 const r=el('#cd-rail input'),ir=n=>{r.value=n;r.dispatchEvent(new Event('input',{bubbles:true}))};
 ir(10);ir(21);
 el('#cd-sort').click();[...document.querySelectorAll('.menu button')].find(b=>b.textContent.includes('Mais tocados')).click();
 const pedido=atual();await espera(1400);
 const fim=atual();return {pedido,fim,ok:fim.titulo===pedido.titulo}
}));
await check('D','A luz fica parada em repouso e acompanha a caixa ao arrastar',async g=>{
 await g.js(async()=>{await importar(5);colecao();await espera(600)});
 const amostra=()=>g.js(()=>{
   const box=el('#cd-body [data-offset="0"]'),b=box.getBoundingClientRect(),alvo=box.querySelector('.cd-glare canvas')||box.querySelector('.cd-glare');
   return {centro:+(b.left+b.width/2).toFixed(2),luz:alvo?(parseFloat(getComputedStyle(alvo).translate)||0):null,animacoes:alvo?.getAnimations().map(a=>a.animationName)||[]}
 });
 const inicio=await amostra();await g.p.waitForTimeout(1900);
 const parado=await amostra();
 let arrasto;
 await g.swipe(258,245,189,245,{steps:10,hold:150,during:async()=>{arrasto=await amostra()}});
 await g.p.waitForTimeout(1300);
 const fim=await amostra();
 return {inicio,parado,arrasto,fim,ok:inicio.luz===parado.luz&&arrasto.centro<parado.centro-5&&arrasto.luz<0};
});
await check('E','A última seleção da régua deve prevalecer após a animação',async g=>g.js(async()=>{
 await importar(26);colecao();await espera(450);
 const r=el('#cd-rail input'),ir=n=>{r.value=n;r.dispatchEvent(new Event('input',{bubbles:true}))};
 ir(8);ir(12);ir(25);
 await espera(1400);
 const fim=atual();return {fim,ok:fim.indice==='25'}
}));
await check('F','Ao voltar à coleção, o disco continua no aparelho',async g=>g.js(async()=>{
 await importar(3);colecao();await espera(300);
 el('#cd-caption .primary').click();await espera(2400);
 if(!P.isPlaying())throw Error('Pré-condição de áudio');
 const antes=P.current;
 el('#fx-books').click();
 const cena=!!el('.cd-scene');await espera(1350);
 const cd=el('#fx-deck > .fx-cd');
 const dados={cena,mesma:antes===P.current,reproduzindo:P.isPlaying(),player:cd.offsetWidth,gira:cd.querySelector('.cd-rotor').getAnimations().some(a=>a.id==='giro'&&a.playState==='running')};
 return {...dados,ok:!cena&&dados.reproduzindo&&dados.mesma&&dados.player>0&&dados.gira};
}));
await suite.done();
