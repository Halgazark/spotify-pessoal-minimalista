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
for(const [w,h] of [[390,844],[1360,820]]){
 await check('G'+w,'A luz cobre toda a área da tampa até a troca para o fundo estático',async g=>{
 const val=await g.js(async()=>{
   await importar(4);colecao();await espera(700);
   const next=el('#cd-body [data-offset="1"]');
   const avalia=(a)=>{
     const c=a.querySelector('.cd-glare canvas'),q=c.parentElement,
     css=getComputedStyle(c),s=getComputedStyle(q),dx=parseFloat(css.translate)||0;
     const n=Number.parseFloat;
     const raiz=n(s.width),largura=n(css.width);
     const coberto=n(css.left)+dx*largura/100;
     return {largura:+raiz.toFixed(2),fundo:s.backgroundColor,luz:css.visibility,deslocamento:dx,descoberto:+Math.max(0,coberto).toFixed(2)};
   };
   const antes=avalia(next);
   next.click();
   const anima=document.getAnimations().filter(a=>a.id==='estante');if(!anima.length)throw Error('Sem animação');
   const frames=[];
   for(const ms of [0,10,20,40,60,80,100,125,165,250]){
     for(const a of anima){a.pause();a.currentTime=ms}
     const leitura=avalia(next),box=next.getBoundingClientRect(),e=document.elementFromPoint(box.left+4,box.top+box.height/2);
     frames.push({ms,...leitura,visivel:next.contains(e),esquerda:+box.x.toFixed(1)});
   }
   for(const a of anima)a.play();
   const maior=Math.max(...frames.filter(f=>f.visivel&&f.luz==='visible'&&f.fundo==='rgba(0, 0, 0, 0)').map(v=>v.descoberto),0);
   return {antes,maior,frames,ok:maior<1};
 });
 return val;
 },{viewport:{width:w,height:h},isMobile:w<500,hasTouch:w<500});
}
await suite.done();
