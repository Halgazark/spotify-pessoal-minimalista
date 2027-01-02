# Arquitetura da Trilha

Este documento explica como as peças funcionam por dentro. As regras do projeto, o modelo de dados completo e a tabela de eventos estão no [`AGENTS.md`](../AGENTS.md). Leia-o primeiro.

> O app se chamava **Vitrola** até a versão 1.2 (e **Onda** na primeira publicação da 1.3, por algumas horas). Alguns nomes internos continuam `vitrola` de propósito, porque trocá-los apagaria a biblioteca de quem já usa: o banco IndexedDB `vitrola`, a chave `localStorage['vitrola:player']`, o cache `vitrola` do service worker e o id `vitrola-musica` do seletor de pasta (o Chrome lembra a última pasta por ele). Backups antigos, com `app: 'vitrola'` ou `'onda'`, continuam aceitos.

## Princípios

- **Uma página, nenhum servidor.** Tudo roda no navegador. O `index.html` funciona por `file://`, por um servidor estático qualquer ou publicado como artefato do Claude, sem mudar nada. Num endereço `https`, o mesmo código vira um app instalável que abre sem internet (seção 13).
- **Sem build.** Scripts clássicos carregados em ordem, cada um pendurando um módulo em `window.V`. Nada de módulos ES (não carregam por `file://`) e nada de dependências.
- **Local-first.** O IndexedDB é a fonte da verdade. A memória (`V.lib`) é um espelho reconstruído a cada mudança. As saídas para a internet são três, e todas começam desligadas: a busca de fotos e capas (seção 14), a conexão entre os aparelhos da pessoa, cifrada de ponta a ponta (seção 16), e a busca de letras (seção 20).
- **Um único `<audio>`.** Toda a reprodução passa por ele. Os arquivos viram `blob:` URLs na hora de tocar. Só com uma curva do equalizador em uso o som dele passa por mais alguma coisa (seção 19).
- **Texto, não marcação.** As telas são montadas com template strings e `innerHTML`, e todo dado vindo de arquivo passa por `esc()`.

## Camadas

```
index.html  (casca estática)          css/app.css  (todo o visual)
     │
app.js ─────────── boot, cliques (data-go / data-act), teclado, arrastar e soltar
     │
copias.js                             uma Trilha ativa por aparelho: trava, aviso, parada (18)
fluxo.js ── encarte.js ── rio.js      Modo CD: a interface alternativa, por cima da Clássica · a coleção de CDs · "A seguir"
     ├── ruidos.js                    os sons do aparelho, no Modo CD (15.12)
     └── passagens.js ── viagem.js    o movimento entre as telas: as do Modo CD (15.11) · a capa que viaja, na Clássica (6.7)
montar.js                             montar uma playlist: um diálogo, que abre na Clássica e no Modo CD
aparelhos.js ── qr.js                 Seus aparelhos: QR code, lista, "Quais músicas trazer?"
equalizador-tela.js                   equalizador: a página, a janela de uma música, o editor, colar (19)
     │
views.js ── ui.js ── platform.js      telas · peças de interface · integração opcional
     │        │       pwa.js ── sw.js   app instalável: instalar, "Abrir com", sem internet
     │        │
     ├──── verso.js                   a letra que acompanha a música, em todas as telas (21)
     │        │
     │    player.js ──────────────┐   um <audio>, contexto, fila, estado salvo
     │        ├── emenda.js       │   a passagem entre duas músicas com a tela do celular apagada (5.6)
     │        │                   │
     ├──── equalizador.js         │   a curva de cada música, o que fica gravado (19)
     │        ├── som.js          │   o caminho do som com curva (Web Audio)
     │        └── curvas.js       │   o texto das curvas e as regras, só contas
     │        │                   │
     ├──── sync.js ── nostr.js    │   aparelhos conectados: recados cifrados e WebRTC
     │        │                   │
     ├──── retro.js               │   diário de escuta e contas da Retrospectiva
     │        │                   │
     ├──── artwork.js             │   fotos e capas da internet (opcional, num iframe isolado)
     │        │                   │
     ├──── letras.js              │   letras da internet (opcional, 20)
     │        │                   │
     └──── library.js ── tags.js  │   importação, índices, busca · leitor de tags
              │     ├── repetidas.js  a mesma música em mais de um arquivo (4.4)
              │     └── demo.js   │   álbuns de exemplo (canvas + áudio sintetizado)
              │                   │
           store.js ──────────────┘   IndexedDB (ou memória)
              │
           util.js                    V.u (utilidades, ícones) e V.on / V.emit
```

As camadas de baixo não conhecem as de cima. `library.js`, `player.js`, `equalizador.js` e `sync.js` nunca tocam no DOM das telas. Elas avisam por eventos (`library`, `track`, `state`...) e `ui.js` redesenha. A exceção é o `<audio>`, que `player.js` cria e controla.

## 1. Boot

Enquanto os scripts carregam e o boot roda, `#view` mostra o logo da onda pulsando devagar (`.booting`, no próprio `index.html`). O primeiro `render` o substitui.

`app.js` → `boot()`:

1. `V.copia.claim()` (seção 18): com outra cópia da Trilha aberta e ocupada no mesmo navegador, espera a vez aqui, antes de ler qualquer coisa. Sem a trava (dentro de um iframe ou sem Web Locks), segue na hora.
2. `V.store.init()` abre o banco `vitrola` (versão 1).
   - Num navegador que não deixa guardar nada (modo privado, página sem armazenamento), a recusa vem na hora: a Trilha usa `Map`s em memória, e `V.store.persistent` fica `false`.
   - **Quem já tem biblioteca** (há um `vitrola:player` no `localStorage`) não cai na memória por um banco lento (1.7.1): a espera vai a 45 s, com até 3 tentativas, e a tela explica a demora. Se nem assim abrir, aparece "A biblioteca não abriu", com "Tentar de novo" e "Abrir sem ela, só por agora" (`V.store.skip()`). Até a 1.7, passados 5 s, a Trilha abria vazia, como se a biblioteca tivesse sumido, e ainda gravava por cima do estado do player.
   - Se o navegador fechar o banco no meio do uso (falta de memória, limpeza), a próxima leitura ou gravação abre outro.
3. Lê os ajustes (`settings`: cor dinâmica, busca de fotos e capas, busca de letras, letra no player, interface; e `sorts`) do store `kv`.
4. `L.load()` carrega tracks, capas, playlists, pastas vinculadas e histórico, e chama `rebuild()`. Na primeira abertura da 1.3.1, também refaz o que tinha vindo do caminho nas músicas lidas antes (seção 4.3). Logo depois, `V.art.init()` diz se as fotos e capas achadas pela busca valem (só com ela ligada), antes da primeira tela (seção 14).
5. Se a biblioteca está vazia e `demoDone` não existe, `V.demo.install()` cria os 6 álbuns de exemplo.
6. `V.eq.load()` lê as curvas do equalizador (seção 19) e, depois dele, `P.restore()` devolve o player ao estado salvo (música, posição, fila, modos, volume), sem tocar. Nesta ordem, a música restaurada já aparece com a curva dela.
7. Pinta a barra do player e a lista de playlists da barra lateral.
8. `UI.go(âncora da URL ou 'inicio')`. Com a interface Modo CD escolhida, o Modo CD abre na frente, a não ser que a âncora peça uma tela; ao recarregar a página, vale o que estava aberto nesta aba (seção 15).
9. `V.plat.applyHot()` restaura a tela depois de uma recarga a quente da plataforma. `V.plat.initDesktop()` prepara o app de desktop, se existir. `V.pwa.start()` passa a receber as músicas e os atalhos mandados pelo sistema (seção 13.5) e abre os arquivos que uma cópia parada deixou em `kv` `abrir` ao assumir (seção 18.7). `V.art.start()` marca para 3 s depois a busca de fotos e capas, se ligada, e as cópias que faltam (seção 14). `V.repetidas.start()` marca para 4 s depois a conferência das cópias idênticas (seção 4.4). `V.devices.start()` liga a conexão com os aparelhos pareados e, se a página abriu pelo link do QR (`#parear=`), pergunta e conecta (seção 16). O service worker é registrado à parte, no `load` da página.
10. Com músicas que não sejam os exemplos, pede armazenamento persistente (1.7.2), menos no Firefox, que perguntaria à pessoa a cada abertura. O navegador só atende um app instalado ou um site muito usado: por isso o pedido se repete até dar certo. Sem ele, com menos de 2 GB livres no disco (10%, num disco pequeno), o Chromium apaga os dados da Trilha para liberar espaço.
11. Se não há armazenamento, um toast avisa. Por fim, a classe `ready` entra no `<html>`; o teste de ponta a ponta espera por ela antes de começar.

A partir da 2.1.2, `readLibrary()` mantém os controles de navegação, importação e reprodução inativos durante a abertura. As leituras essenciais usam `store.kv(chave, padrão, true)` ou propagam a falha do IndexedDB. Uma chave ausente ainda recebe o padrão. Se uma leitura falhar, o app oferece repetir ou abrir em memória. Só uma leitura completa de `L.load()` libera a limpeza das capas. Os outros erros de abertura mostram “Recarregar”.

## 2. Importação

### 2.1 De onde vêm os arquivos

Todas as fontes produzem a mesma lista de **entradas**: `{ path, file }` ou `{ path, handle }`.

| Fonte | Função | Observação |
| --- | --- | --- |
| Botão "Adicionar pasta" com File System Access | `L.pickRoot()` e `L.scanRoot(root)` | Só Chrome/Edge de computador, na página principal (`L.canLink()`). Lê a pasta recursivamente com `walk()`. Uma pasta de dentro que o sistema não abre fica de fora, e a leitura segue |
| Botão "Adicionar pasta" sem File System Access, e sempre no Android (2.2.2) | `<input webkitdirectory>` → `L.fromFileList` | `path` vem de `webkitRelativePath` |
| Botão "Escolher arquivos" | `<input multiple>` → `L.fromFileList` | `path` é só o nome do arquivo |
| Arrastar e soltar | `L.fromDrop(dataTransfer)` | Percorre pastas com `webkitGetAsEntry` |

**No Android, a pasta é copiada (2.2.2).** O Chrome de lá tem o seletor de pastas desde a versão 132, e até a 2.2.1 a Trilha vinculava a pasta: as músicas dependiam dela e de uma permissão. Com o `<input webkitdirectory>`, o Chrome pergunta se pode fazer o “upload” dos arquivos, com o Cancelar em destaque. `addFolder` avisa antes que nada sai do aparelho (toast com a chave `pasta`), e o aviso some quando a pessoa responde (`change` ou `cancel`).

**No iPhone e no iPad**, os dois botões podem perguntar antes de abrir a escolha dos arquivos (`V.pwa.homeFirst()`, 13.6).

`L.classify(entries)` separa a lista em três grupos e ignora arquivos ocultos (`.algo`, `._algo`) e tudo o que está numa pasta oculta (`.algo/`, 2.2.2: o `<input webkitdirectory>` entrega essas pastas junto, e `walk()` já as pulava):
- `audio`: as músicas;
- `images`: imagens agrupadas por pasta;
- `lrcs`: letras indexadas por pasta e nome do arquivo.

### 2.2 Escolha do modo (`UI.importFlow`)

| Situação | Modo |
| --- | --- |
| Sem IndexedDB | `session` |
| Cabe com folga (menos de 2 GB e menos de 90% do espaço livre, `V.store.free()`) | `copy` |
| Não cabe ou é muito grande | Pergunta: "Guardar uma cópia" (desabilitado se não cabe) ou "Usar só nesta sessão" |
| Pasta vinculada | `link`, decidido por `addFolder` antes de chegar aqui |

### 2.3 `L.importEntries(entries, { mode, rootId })`

1. Cria o `job` (`{ total, done, added, updated, twins, better, same, failed, cancel, quota, unsaved, mode, rootId }`) e, quando chega a vez dele, o guarda em `L.importing`. **Uma por vez** (2.8.5; antes, a nova cancelava a anterior): `turns` tem as importações na ordem, e cada uma espera as de antes terminarem (`over`). Duas exceções: a mesma pasta vinculada, ou uma lista com todos os endereços da anterior, toma o lugar dela, que para; e as músicas abertas pelo sistema (`now`) passam na frente, com a que está em andamento parada (`hold`) até elas entrarem. `L.queued` diz quantas esperam. "Parar" cancela só a de `L.importing`, desvincular uma pasta para só as dela, e "Limpar tudo" (`L.clearAll`) cancela todas (`cancelImports`) e espera as músicas que já estavam sendo lidas, para nada voltar depois de limpar. A limpeza também espera `V.sync.reset`. Na 2.5.2, uma transação apaga os dados da biblioteca e as chaves correspondentes em `kv`. Só depois do sucesso a biblioteca sai da memória. As edições que chegam durante a transação esperam e conferem se a ficha ainda existe. Menos no modo `session`, pede armazenamento persistente (`V.store.persist()`; até a 1.7.1, só no modo `copy`: quem vinculava uma pasta ficava sem proteção).
2. Três *workers* em paralelo tiram arquivos da fila. Para cada arquivo:
   1. Arquivo com 0 byte vira erro ("vazio ou ilegível").
   2. Calcula o id (veja "Música" no AGENTS.md). Arquivos avulsos e caminhos de raízes diferentes podem colidir. `fileKeyOf` calcula, quando há Web Crypto, um resumo SHA-256 de cada bloco de 4 MiB e outro da sequência dos resumos. A releitura de um vínculo no mesmo caminho, raiz, tamanho e data pode aproveitar o resumo existente. **Um arquivo novo não é lido inteiro na importação** (2.8.6): entra sem o resumo, com `late: 1`, e é conferido depois (2.6). Se já há uma música com aquele id, o resumo é calculado na hora, porque é ele que diz se é a mesma. Uma capa ou letra externa pode exigir nova leitura mesmo sem mudança no áudio. `job.accepted` liga a entrada ao id efetivo.
   3. `V.tags.parse(file)` lê as tags. `L.fromPath(path, artistas das tags)` completa o que faltar a partir do caminho, como em `Artista/Álbum (2003)/CD2/03 - Título.flac`, e `L.fileTitle` escolhe o título pelo nome do arquivo quando falta a tag (seção 4.3). Os artistas passam por `creditsOf(artistas, título)` (regras 1 a 3 da seção 4.1) e ficam já separados em `artists[]`.
   4. **Capa:** a imagem embutida tem prioridade. Sem ela, usa a imagem da pasta, procurada nesta ordem:
      - nome `cover`, `folder`, `front`, `album`, `capa`...;
      - qualquer nome com "cover", "front", "capa" ou "folder";
      - a única imagem da pasta.

      Numa pasta de disco (`DISC_DIR`: "CD1", "Disco 2"…) sem imagem nenhuma, vale a da pasta do álbum (2.0.1).

      `coverFromBytes` gera uma miniatura de 360 px, uma versão de 960 px (se a original for maior que 480 px) e a cor dominante. Faixas com a mesma imagem dividem o registro, cuja chave é o hash dos bytes.

      **Limpeza das capas** (`gcCovers(cand)`): ao remover músicas ou trocar uma imagem, apaga, das capas indicadas (`cand`), as que ninguém usa mais. Só as indicadas: uma capa sem música pode estar esperando a dela, porque as que vêm de outro aparelho chegam antes das músicas. Até a 1.6.2, a limpeza varria todas, e quem recebia músicas ficava sem as capas dos arquivos (16.6). Uma indicada também fica quando:
      - uma importação em andamento já a entregou a uma música que ainda está sendo lida (`claimed`, até a última importação terminar). A capa é dividida pelo hash: remover um álbum no meio da importação de uma cópia dele apagaria a capa da cópia;
      - ela é de uma música que ainda vem de outro aparelho (`L.held`).

      Os endereços (`blob:`) das que saíram são soltos só um minuto depois (`dropUrls`, 1.8.1): a tela ainda as mostra até se refazer, e uma que não tivesse carregado apareceria em branco.

      As sobras de uma importação ou de um envio interrompido saem com `sweepCovers()`, que `sync.js` chama uma vez, ao abrir, e só quando não há nada para receber. Se alguma leitura do banco falhou ao abrir, ela não apaga nada: sem a lista inteira de músicas, uma capa em uso pareceria sobra.
   5. **Letra:** a embutida (USLT, `LYRICS`, `©lyr`) ou um `.lrc` com o mesmo nome ao lado. O `.lrc` vence se for sincronizado ou se não houver letra embutida, e é lido com `u.readText` (UTF-8, UTF-16 ou, sem nenhum dos dois, Windows-1252, 1.9). `lyr` fica 2 para sincronizada e 1 para texto simples. Quem grava é `fileLyrics`, que numa releitura não perde a letra escolhida pela pessoa nem a achada na internet (20.4). `L.parseLRC` aceita as variações que aparecem por aí (1.9.3): várias marcas por linha, `[offset:]`, `[mm:ss:xx]` com dois-pontos, marcas por palavra (`<mm:ss.xx>`, que saem), e o verso com a tradução no mesmo instante, que viram um verso de duas linhas. Com menos de 3 tempos diferentes, não dá para acompanhar: vira texto, sem as marcas.
   6. **O mesmo arquivo de novo** (1.9.13): se um idêntico já está guardado na Trilha (mesmo tamanho, mesma música e, byte a byte, o mesmo conteúdo), este não entra. Só aproveita a capa ou a letra que faltava, e `job.same` lembra qual é o de cá. Dois do mesmo tamanho na mesma leva esperam um pelo outro (`lined`).
   7. Guarda o áudio conforme o modo:
      - `copy` → `media: { id, blob }`;
      - `link` → `media: { id, handle }`;
      - `session` → `L.session`, só em memória.

      Ao gravar mídia, `store.put` inclui `media`, `tracks` e a mudança em `lyrics` na mesma transação. A importação confere se a faixa ainda existe e se o trabalho continua válido. Em caso de falha numa substituição, preserva a cópia anterior. Uma cópia nova que não coube pode ficar em `session`. Por falta de espaço, `job.quota` liga o aviso. Por outro motivo (2.2.2), ela conta em `job.unsaved`, como as que não entraram em `tracks`, e o aviso diz quantas só tocam até a Trilha fechar e o que fazer. É o caso das abas privadas do Safari: o banco abre e guarda os textos, mas recusa os arquivos ([WebKit, bug 156347](https://bugs.webkit.org/show_bug.cgi?id=156347)).
3. A cada 30 músicas, grava em `tracks` as fichas pendentes e as edições feitas durante a espera (só as que ainda estão em `L.tracks`: uma música removida enquanto esperava o lote não volta ao banco). Os índices (`L.changed()`) são refeitos no máximo a cada 2 s, e sempre no fim: numa biblioteca grande, refazer a cada lote tomava a maior parte do tempo. A tela se redesenha 1,5 s depois de cada mudança, mas espera a pessoa parar de rolar, tocar ou digitar, e o foco volta para o mesmo controle.
4. No fim:
   - se havia exemplos e entrou alguma música real, os exemplos saem (`removeDemo`);
   - o `job` recebe `finished: true` e `import` é emitido uma última vez;
   - das que entraram, as que já eram da biblioteca em outro arquivo contam à parte (seção 4.4): `twins`, e `better` se o arquivo novo é o de melhor qualidade;
   - `UI.afterImport` mostra o resumo ("12 músicas adicionadas · 2 com erro").

### 2.4 Pasta vinculada

1. `pickRoot()` abre o seletor nativo. Se for a mesma pasta de antes (`isSameEntry`), reaproveita o registro. Senão, grava um novo em `roots`.
   - **Duas pastas com o mesmo nome** (2.0.1), como a "Música" do computador e a do HD: a segunda ganha um número ("Música (2)"). O endereço das músicas começa pelo nome da pasta (`root.name`), e o id vem do endereço: iguais, as duas dividiriam as mesmas músicas.
2. `scanRoot(root, ask)` lê a pasta e chama `importEntries(..., { mode: 'link' })`. Depois, remove da biblioteca as músicas daquela pasta que não existem mais (`job.removed`).
   - Na 2.1.2, a base de comparação é a coleção que a pasta tinha antes da leitura. Arquivos novos não reduzem a proporção de ausentes. Uma nova leitura invalida uma confirmação pendente da anterior para a mesma pasta. O `WeakMap` de leituras usa o próprio objeto de `L.roots`.
   - O vínculo só entra em memória após a gravação. Se a referência de um arquivo falhar, a leitura conta um erro e preserva o registro anterior. Uma nova escolha do mesmo arquivo só para a sessão mantém a pasta vinculada e permite abrir o arquivo escolhido enquanto a aba está aberta.
   - **Uma pasta de dentro que não abriu** (`job.unread`, 2.0.1), por falta de permissão ou por ser do sistema: as músicas dela ficam como estavam, e o resumo diz quantas foram.
   - **Se sumiu tudo, ou 20 músicas ou mais que são mais da metade** (1.7.1), quase sempre é outra coisa: a nuvem ainda não baixou nada, o disco era outro. A Trilha pergunta antes (`UI.askGone`, "Tirar as músicas que sumiram?"). Sem ninguém para responder, na leitura sozinha ao abrir, as músicas ficam (`job.kept`). Tirar tudo levaria junto as curtidas, as contagens e as cópias no celular.
   - **Um arquivo que só mudou de nome ou de pasta** (1.9.13) entrou com o endereço novo na mesma leitura: a música dele não sumiu, então não conta, e tudo que era dela passa para ele (seção 4.4).
3. **Permissão:** o navegador esquece a permissão de leitura entre sessões. Na hora de tocar, `L.getFile(t, ask)` consulta `queryPermission`, e só pede (`requestPermission`) dentro de um clique.
   - Se a permissão falta na música que a pessoa escolheu, `player.js` espera nela e emite `play-error` com `code: 'permission'`. Na lista que anda sozinha, as músicas dessa pasta ficam para trás (1.9.12, seção 5.6).
   - Nos dois casos, `ui.js` mostra um toast com o botão "Permitir".
   - Ajustes mostra "permitir acesso" ao lado de cada pasta sem permissão.
4. `unlinkRoot(id)` tira a pasta, para a leitura dela que estiver em andamento (para não pôr músicas de volta), tira as músicas e apaga o registro. Os arquivos no disco nunca são tocados.
5. **No Android** (2.2.2), nenhuma pasta nova é vinculada, e as vinculadas até a 2.2.1 continuam sendo lidas, com a permissão. Quando a pessoa adiciona a mesma pasta de novo, o id de cada música é o mesmo (vem do endereço e do tamanho), e ela vira cópia com a curtida, as contagens e as playlists. “Ler de novo” não volta atrás (`kept`), e a pasta que ficou sem nenhuma música vinculada sai de `roots` (`freed`): sem isso, a Trilha pediria a permissão dela a cada abertura, à toa.

### 2.5 Um endereço, duas músicas (2.8.8)

O navegador só conta à página o que há da pasta escolhida para dentro. A `CD1` de um álbum e a de outro chegam as duas como `CD1/01.wav`. Até a 2.8.7, a segunda tomava o lugar da primeira: a ficha, com a curtida, as contagens e as playlists, ficava, e o áudio, o título e o artista mudavam. Agora `take` decide de quem é o arquivo:

- **`seats`** guarda todas as músicas de cada endereço. Com mais de uma, vale a de mesmo resumo (`signature`) ou, numa pasta vinculada, a que não mudou.
- **O mesmo conteúdo** é a mesma música.
- **Outro conteúdo:** `V.repetidas.follows` diz se ainda é ela, corrigida ou numa cópia melhor. É, se as etiquetas ou os nomes das pastas dizem que são a mesma (`like`, ou artista, álbum, número e título iguais, com qualquer duração) ou se o som é o mesmo (`sameSound`: pedaços do meio de um arquivo aparecem no outro, todos com o mesmo desvio, porque trocar o nome ou a capa empurra o som sem mexer nele). Na dúvida, são duas.
- **Numa pasta vinculada,** o endereço é um só no disco. Outra música no lugar entra sem herdar nada, e a de antes conta como sumida da pasta (`ousted`).
- **A segunda música** ganha um id que vem do conteúdo (`separate(true)`).
- Duas importações seguidas de pastas com o mesmo nome também não se confundem: a lista de uma é comparada com a da outra pelo endereço, pelo tamanho e pela data.
- **Na sincronização,** uma música daqui ainda por conferir (`late`) pode ser outra, com o mesmo endereço e o mesmo id da que o outro aparelho tem. Até a conferência, o que ele diz vai para um id à parte (`localId`), e `meet` acerta depois.

**O que a 2.8.7 já juntou não dá para separar sozinho:** o áudio da primeira só existe na pasta de origem. Adicionar essa pasta de novo traz a música que sumiu, sem a curtida, que ficou com a outra.

### 2.6 A conferência dos arquivos, depois de entrarem (2.8.6)

O resumo do conteúdo (`fileKeyOf`) lê o arquivo inteiro. Desde a 2.5.2, isso acontecia na importação e era quase todo o tempo dela: em 12 arquivos de 30 MB, 363 MB lidos, contra 3 MB para as etiquetas. Agora a música entra com `late: 1`, aparece e toca, e o resumo vem depois.

- **`checkFiles()`** lê um arquivo de cada vez, sem temporizadores (uma aba escondida os atrasa até um minuto), e troca `late` por `signature`, na ficha e no banco. Começa 1,5 s depois de a última importação da fila terminar e 4 s depois de abrir. Fechar a Trilha no meio não perde nada: `late` está no banco. Para durante uma importação e numa cópia parada da Trilha.
- **Um arquivo que não abre agora** (pasta sem permissão, HD desligado) fica em `shut` e não segura os outros. Vale tentar de novo depois de uma importação, de uma permissão ou de abrir a Trilha.
- **`checkFirst(ids, ms)`** passa esses na frente e espera por até `ms`. Usam: o recado para o outro aparelho, o estado completo e a restauração de um backup, que só espera pelas linhas que, sem o resumo, ninguém reconheceria.
- Emite `checked` a cada 3 s e, no fim, com `{ last: true }`. `L.late` conta as que faltam, sem as de `shut`.
- **Para a sincronização, uma música com `late` ainda está entrando:** `tkey` devolve vazio, `offered` é falso (fora do manifesto e do `libHash`), e o estado completo não leva a curtida, a escuta nem a playlist que tem uma delas. A mudança feita nela entra no registro sem chave; ao mandar o recado, `keyed` põe a chave, se ela já existe, ou manda a operação vazia (`x`). `wanted` não pede do outro uma música do mesmo tamanho que uma por conferir: pode ser o mesmo arquivo. No `checked` final, todos os pares ganham `need`, e a comparação completa leva o que esperou (`s.again`: também quando a conversa em andamento já tinha mandado o estado).
- **Quem adiciona e já conecta:** ao responder ao `hello`, as 40 primeiras são conferidas antes (até 5 s), e o cabeçalho do `man` leva `soon` (`{ n, bytes, fn, fb }`: quantas ainda faltam conferir, o tamanho, e quantas são curtidas ou de playlists) e `lib`, o `libHash` da lista mandada. O outro conta com elas em “Quais músicas trazer?”: sem isso, a lista chegava vazia, e a regra virava “tudo” sem ninguém escolher. Se é ele quem ainda confere as dele, e tudo o que há lá pode ser igual, a pergunta fica para depois. Uma versão até a 2.8.5 ignora os dois campos.
- **Quando a mudança do outro chega antes** da conferência daqui, a playlist e o diário guardam o id de lá, sem música. Na comparação seguinte, `meet` descobre de qual música daqui ele é e troca (`learn`).
- **As de antes da 2.5.2** não têm resumo nem `late`, e continuam assim: os dois aparelhos se entendem pela chave `faixa:`, e conferir só um dos lados faria o outro baixar tudo de novo.
- **Voltar a uma versão até a 2.8.5** é seguro: ela ignora `late` e trata a música como uma de antes da 2.5.2.

## 3. Leitor de tags (`js/tags.js`)

- **Leitura parcial:** lê só os trechos necessários com `Blob.slice`: os primeiros 256 KB, depois o que cada formato pedir (o átomo `moov` no fim de um M4A, o último pacote Ogg para a duração...). FLAC de centenas de MB são lidos em milissegundos.
- **Detecção pelo conteúdo, não pela extensão:**
  1. ID3v2 na frente → processa e pula. Pode haver mais de um (um programa pôs o dele sem tirar o de antes) e zeros a mais depois dele: passa por até quatro. Vale o primeiro, o último a ser escrito, e dos outros vem só o que falta nele (2.0.1);
  2. depois `fLaC`, `OggS`, `ftyp` (MP4) ou `RIFF....WAVE`;
  3. o resto é tratado como MPEG (MP3).
- **Duração:**
  - MP3: cabeçalho Xing/Info/VBRI ou estimativa por taxa constante;
  - FLAC: STREAMINFO;
  - Ogg: granule position do último pacote (Opus descontando o pre-skip);
  - MP4: `mvhd`. A taxa de amostras do M4A tem 16 bits na faixa: a partir de 88,2 kHz ela não cabe, e a de verdade vem do relógio da faixa (`mdhd`). No ALAC, os bits vêm do bloco dele (2.0.1);
  - WAV: tamanho do `data` dividido pela taxa de bytes.
- **Texto:** textos ID3 declarados como Latin-1 (e os do ID3v1, que não declaram nada) que na verdade são UTF-8 válido são lidos como UTF-8, um caso comum em arquivos antigos (`utf8OrLatin1`). Até a 1.7, isso falhava, e os acentos saíam trocados ("CoraÃ§Ã£o"); quem já tem músicas assim precisa removê-las e adicioná-las de novo. Também lê UTF-16 com e sem BOM e a dessincronização do ID3v2.4.
- **Robustez:** qualquer exceção vira `meta.error`, e o arquivo entra com o que deu para ler. O caminho completa o resto.
- **Artistas:** `ARTIST` (`TPE1` no ID3, `©ART` no MP4) costuma juntar todos num texto só ("A & B", "A feat. B"). Se o arquivo tiver o campo `ARTISTS`, com um valor por artista (gravado pelo MusicBrainz Picard, beets e outros: `TXXX:ARTISTS` no ID3, `ARTISTS` nos comentários Vorbis, `----:com.apple.iTunes:ARTISTS` no MP4), ele substitui `ARTIST`. No ID3v2.4 os valores vêm separados pelo caractere nulo; no 2.3, por "/" num texto só, que `library.js` separa depois. O teste `tags.test.mjs` monta esses arquivos byte a byte.
- A saída (`Meta`) está documentada no comentário do topo do arquivo.

## 4. Índices (`L.rebuild`)

Recalcula tudo a partir de `L.tracks` sempre que algo muda (`L.changed()`):

- **Álbuns** (`albumKeys`): agrupa por nome do álbum + pasta (sem a subpasta de disco). Só separa quando as tags mostram álbuns diferentes; os critérios estão no AGENTS.md.
  - Músicas sem álbum viram "Faixas avulsas" do artista (`loose: true`). Esse álbum não aparece na grade de álbuns nem na busca.
  - O ano e a capa do álbum são o valor mais comum entre as faixas. O artista do álbum está em 4.2.
  - A qualidade só aparece se for igual em todas as faixas.
- **Artistas:** cada nome de `L.artistsOf(t)` (seção 4.1) é um artista, com página própria.
  - Os álbuns do artista são aqueles em que ele é um dos artistas do álbum.
  - "Aparece em" reúne os álbuns de outros em que ele tem faixas (participações incluídas).
  - O nome exibido é a grafia mais comum.
- **Gêneros:** uma tag com `;` gera vários gêneros. **Décadas:** só anos entre 1900 e 2100.
- **Texto de busca:** `norm()` (minúsculas, sem acentos) de título, artistas, álbum, artista do álbum, gênero, ano e nome do arquivo.

### 4.1 Separar artistas: o mesmo critério do Spotify

No Spotify, cada artista de uma faixa (principal ou participação) é listado à parte, e o nome do artista fica inteiro do jeito que ele usa, "&" incluído (fontes em `docs/REFERENCIAS.md`). Os arquivos guardam tudo num campo só, então `library.js` refaz a separação em quatro regras:

1. **Separadores de lista:** `;` (e o `；` de largura cheia), o caractere nulo dos valores múltiplos e `/`. A barra não separa quando todas as partes têm até 3 letras ("AC/DC").
2. **Participação no campo de artista:** "A feat. B", "feat", "ft.", "featuring" e "part.", também entre parênteses ("A (feat. B)").
3. **Participação no título:** "Música (feat. B)", "[ft. B]" e "Música feat. B" no fim creditam B. O título continua como veio. "(Part. 2)" e "(Part. II)" não são artistas.
4. **",", "&", " e ", " and ", " x " e "+"** só separam quando **cada parte** é um nome que aparece inteiro em outra música ou artista do álbum da biblioteca. "Jorge & Mateus" fica inteiro (não existe "Mateus" sozinho); "A, B" vira A e B se a biblioteca tem os dois; "Tyler, The Creator, Kali Uchis" vira "Tyler, The Creator" e "Kali Uchis". `segment` acha a divisão com menos partes, todas conhecidas, por programação dinâmica; o nome inteiro não conta como parte dele mesmo.

**Onde cada regra roda:**
- 1 a 3 dependem só da música: `creditsOf` roda na importação e em `L.load()` (que também arruma as bibliotecas gravadas antes da 1.3, sem precisar importar de novo) e o resultado fica em `t.artists`.
- 4 depende da biblioteca inteira: `rebuild()` refaz `known` (todos os nomes de `t.artists` e dos artistas do álbum), limpa os caches e grava em `L.credits` (id → nomes) só as músicas que mudam.
- Antes de calcular os créditos, `known` perde os nomes compostos de outros nomes conhecidos. Sem isso, "(feat. Birel & Hamiro)" no título de uma música punha "Birel & Hamiro" em `known`, e "Masoro, Birel & Hamiro", no título de outra, virava Masoro e "Birel & Hamiro" (a divisão em menos partes), que aparecia repetido nos créditos e ganhava página na tela Artistas. Uma passada basta: as partes de um composto são mais curtas e também se dividem em nomes que ficam. Depois dela, o cache `parts` é limpo.
- `L.artistsOf(t)` devolve `L.credits.get(id)` ou `t.artists`. É o que a interface, a busca de artistas, o player (Media Session) e a Retrospectiva usam. A exibição junta os nomes com ", ", e cada nome é um link para a página do artista. Quando há mais de um, "Ir para o artista" no menu abre um submenu com cada um.

### 4.2 Artista do álbum

- **Com a tag "artista do álbum":** os nomes passam pelas mesmas regras (`albumNames`). Se as faixas têm valores diferentes, valem os nomes **em comum** a todas: baixadores que repetem ali os artistas de cada faixa ("A; B" numa, "A; C" na outra) ficam com A. Sem nome em comum, vale o valor mais frequente. O álbum aparece na página de cada um desses nomes (`a.artists`), e `a.artist` é o texto exibido ("A, B").
- **"Various Artists", "VA", "Various", "Vários artistas", "Diversos"...** (`isVarious`) querem dizer coletânea: o álbum mostra "Vários artistas" e ninguém ganha página com esse nome. No agrupamento, essas variações contam como o mesmo valor, para "VA" numa faixa e "Various Artists" na outra não partirem o álbum.
- **Sem a tag:** o artista principal mais comum. Vira "Vários artistas" se o disco estiver marcado como coletânea ou se, com 3 ou mais faixas, nenhum artista tiver metade delas.

**Custo:** com 20 mil músicas, de 90 a 140 ms no Node (a máquina de testes varia uns 30% de uma rodada para outra). A separação de artistas da 1.3 custa uns 20 ms (o conjunto de nomes conhecidos e a regra 4, com cache por nome); a limpeza dos nomes compostos da 1.3.1, uns 5 ms; as fotos e capas escolhidas da 1.4 (`applyArt`, no fim do `rebuild`), menos de 3 ms, mesmo com uma imagem da internet em cada álbum e artista. Os cuidados que mantêm esse número (meça com `node tests/perf.mjs`):
- o texto de busca de cada música fica guardado por objeto (`WeakMap`), porque os campos de texto de uma música nunca mudam no lugar;
- `u.norm` guarda os textos curtos já convertidos (nomes de artista, álbum e gênero se repetem muito);
- `quality()` usa um `Intl.NumberFormat` criado uma vez só. Criar um por música custava 65% do tempo.
- a regra 4 dos artistas guarda o resultado por nome (`parts`) e o dos artistas do álbum por texto (`albumCache`), até o próximo `rebuild()`; a maioria dos nomes não tem ",", "&" nem " e " e sai na primeira comparação.

### 4.3 Arquivos sem tags: o caminho (`fromPath`)

`L.fromPath(path, artists)` devolve `{ title, fullTitle, track, disc, year, album, artistDir, fileArtist }`; `artists` são os artistas das tags do próprio arquivo, usados só como pista. Na importação, cada campo vale o da tag e, sem ela, o do caminho; o título sem tag sai de `L.fileTitle(pi, artists)`.

1. **Disco:** uma pasta `CD2`, `Disco 2` ou `Vol. 2` vira o disco e sai do caminho; "1-04 Título" também dá disco e faixa.
2. **Faixa e artista no nome do arquivo:** "03 - Título", "Artista - Título", "Artista - 07 - Título". Em "01 - Fulano - Título", Fulano só vira o artista do arquivo (e sai do título) se for o artista da pasta ou um das tags; senão o título fica inteiro.
3. **Título:** `fileTitle` tira o "Artista - " da frente quando ele é o artista (o primeiro das tags ou o da pasta) ou quando não há outro artista. Se for outro nome, o título fica inteiro ("Música - Ao Vivo" não perde nada).
4. **Pasta do álbum** (a última, se o nome não for genérico): o ano sai de "Álbum (2003)", "Álbum [2003]" ou "2003 - Álbum".
5. **Pasta "X - Y"**: o lado do artista é o que está nas tags do arquivo, o do nome do arquivo ou o da pasta de cima, nessa ordem; o outro lado é o álbum. Sem pista, "X - Y" é "Artista - Álbum" quando não há pasta de artista acima; com uma, ela é o artista e o nome inteiro é o álbum. Antes disso, "X - Y/X - Y/" (um `.zip` extraído numa pasta de mesmo nome) conta uma vez. "Artista/Artista/" sem traço não muda: é o álbum com o nome do artista.
6. **Pasta de cima** (a penúltima, se não for genérica): o artista, quando a pasta do álbum não decidiu.

**Músicas lidas com as regras de antes (até a 1.3).** Arquivo que não mudou não é relido (seção 2.3), então a correção das regras não chegaria às músicas que já estavam na biblioteca. `L.load()` confere `kv.pathRules`: abaixo de `PATH_RULES` (2), passa cada música por `repath(t)` antes do `rebuild()`, sem ler arquivo nenhum:

- calcula o resultado das regras de antes (`fromPath(path, null, true)`; o terceiro parâmetro desliga as regras novas) e o das novas;
- os artistas vieram do caminho quando são iguais ao que as regras de antes dariam (`creditsOf(artistDir || fileArtist, título)`);
- nas regras novas, os artistas da música servem de pista, como as tags numa importação, menos quando nada na música indica tags (`bare`: título, artistas e álbum iguais ao que o caminho dava, sem gênero, artista do álbum nem totais, e faixa, disco e ano iguais aos do caminho). Uma música com alguma tag mas sem a de artista pode ficar como estava, porque o artista igual ao das regras de antes pode ter vindo de uma tag;
- muda o título se ele é igual ao que as regras de antes dariam; o álbum, idem; os artistas, só se vieram do caminho. O que veio das tags fica;
- grava as músicas alteradas e, só depois, `pathRules = 2`. Se a gravação falhar, a conta roda de novo na próxima abertura; rodar duas vezes não muda mais nada.

A conta não lê arquivos e não depende de permissão, então vale para os três modos (cópia, pasta vinculada e sessão). Uma tag idêntica ao que as regras de antes tirariam do caminho é tratada como vinda do caminho; se o arquivo mudar e for relido, a tag volta a valer. Custo: uns 75 ms com 20 mil músicas cheias de " - ", uma vez só.

### 4.4 A mesma música em mais de um arquivo (`js/repetidas.js`, 1.9.13)

O id de uma música sai do endereço do arquivo. O mesmo álbum adicionado por outro caminho, com arquivos renomeados ou em dois formatos, dá ids diferentes, e até a 1.9.12 aparecia em dobro.

**Onde cada uma fica.** `L.tracks` tem só as que aparecem, uma de cada. As cópias ficam em `L.spare`, com `L.twin` dizendo de quem são. Quase todo o código só conhece `L.tracks` e não precisa saber disso. Quem recebe um id de fora (o histórico, o diário, um recado do outro aparelho, um backup, um endereço guardado) usa `L.find(id)`, `L.shown(id)` ou, para um álbum, `L.album(id)`.

**Quais são a mesma** (`same`): o mesmo título (sem acento, pontuação e participação), o mesmo álbum, a mesma faixa e disco, um artista em comum quando há créditos nos dois arquivos, e a duração parecida. Desde a 1.9.15, o tamanho igual nunca anula um conflito de artistas. Quanto menos as etiquetas provam, mais a duração precisa bater: 1 s sem álbum ou com um título como "Faixa 1"; 2 s sem o número da faixa; com tudo batendo, 3% entre pastas (e pelo menos 3 s) e 10% na mesma pasta (e pelo menos 10 s). **Em pastas diferentes** (`find`), dois álbuns só viram um quando pelo menos metade das músicas do menor está nos dois e os anos não se contradizem. Um título repetido mais de 64 vezes não prova nada: aí só se comparam arquivos do mesmo tamanho.

**Qual aparece** (`order`), nesta ordem: a que dá para tocar agora (o arquivo está à mão, e o navegador toca o formato); a que ainda existe no outro aparelho (sem `old`, 16.15); a de melhor qualidade (`grade`: sem perda antes de tudo, depois a taxa); a guardada na Trilha, que não depende da pasta; a que veio do outro aparelho; a da pasta mais completa. O resto só desempata, igual em qualquer aparelho.

**A cada `rebuild()`:**

1. `fold` refaz `L.twin` e move as músicas entre `L.tracks` e `L.spare`.
2. `pass` leva o que era da cópia para a que aparece: curtida, plays, "tocada por último", quando entrou, capa e letra. A cópia fica zerada, então repetir a conta não soma duas vezes. `repoint` troca os ids nas playlists e no histórico, sem mudar a data das playlists: não foi a pessoa que mexeu. As funções que gravam uma playlist (`setPlaylistIds`, `addToPlaylist`, `createPlaylist`) também traduzem o que recebem (`once`): um "Desfazer" pode ter guardado o id de um arquivo que virou cópia, e a música sumiria da lista.
3. `unite` junta num só os álbuns das cópias em pastas diferentes, com a chave da pasta que tem mais músicas à vista. `L.joined` lembra para onde foi o id do outro (uma página aberta, a capa escolhida).
4. O evento `gemeas` avisa o player, que troca os ids da fila, da lista e da música que toca (`relink`), sem parar o som.

**Quando um arquivo sai** (`dropCopies`, `removeTracks(ids, true)`), a música continua com o outro. `L.was` guarda o id que saiu, e `L.homes`, as duas pastas que eram um álbum só: sem isso, apagar as cópias separaria o álbum de novo. Os dois ficam em `kv` `repetidas`. Remover uma música da biblioteca (`removeTracks(ids)`) leva todos os arquivos dela.

**A limpeza** (`clean`), 4 s depois de a biblioteca mudar, e só sem importação, recebimento ou outra cópia da Trilha na vez: compara, em blocos de 1 MB, os arquivos guardados na Trilha que têm o mesmo tamanho e apaga o que for idêntico a outro que fica. Os de uma pasta vinculada não são lidos nem apagados. O evento `repetidas` conta o que saiu.

**Se o arquivo que aparece não abre,** `open` (player) tenta os outros da mesma música.

**Na tela:** Ajustes, "Músicas repetidas" (`UI.repeated`), a linha "Também em" nos detalhes e um aviso, uma vez só (`settings.repeated`). "Separar" põe `solo` na cópia: a regra não a junta mais.

**Custo:** nenhum que dê para medir com 20 mil músicas sem repetidas; com metade dos arquivos repetidos, o `rebuild()` leva 200 ms, em vez de uns 110.

## 5. Reprodução (`js/player.js`)

### 5.1 Contexto e fila
- **Contexto:** `P.ctx = { ids[], order[], pos, src, past[] }`.
  - `playContext(ids, index, src, { shuffle, wait })` começa tudo. `index` é a música escolhida na lista. Sem uma (`null`: o botão de tocar de um álbum), começa pela primeira ou, com o aleatório ligado, por qualquer uma. Com `first`, sempre pela primeira.
  - `order` é a ordem de execução, em índices de `ids`: sempre uma permutação da lista.
  - `src` diz de onde veio (álbum, playlist...). Vai para o histórico e para o "Tocando de..." da tela cheia.
  - `past` (1.9.11) são os ids do que já tocou nesta volta da lista, da mais antiga para a mais nova. Conta também o que tocou pela fila e, no começo, o que a pessoa tirou de "A seguir". Fica vazio em `playContext` e quando a lista acaba.
- **Aleatório** (`P.shuffle`) é um modo só, como o repetir. Todo botão com o ícone dele tem `data-act="shuffle-toggle"` (player, telas de álbum, artista e playlist, Modo CD): liga e desliga o modo, mostra o mesmo estado em todos e nunca começa a tocar. Até a 1.6.2, o das telas tocava na hora. Só começa a tocar o que diz "Tocar" no nome: "Tocar tudo no aleatório" (Início) e "Tocar no aleatório" (menu ⋯), que ligam o modo e tocam.
- **O aleatório de um "Tocar no aleatório" é emprestado** (`P.lent`, 2.8.8): vale para aquela lista e sai quando outra começa. Antes ele ficava ligado para tudo, também depois de fechar a Trilha: o CD posto em seguida começava pela faixa 1, e Próxima ia para a 6, como se um toque andasse várias. O botão do aleatório (`setShuffle`) põe `lent` em 0 e vale até a pessoa desligar. Escolher outra música da mesma lista (`again`: o mesmo `src`) não o desliga. O estado salvo até a 2.8.7 não diz como ele foi ligado (`lent: 2`): sai na primeira lista nova, com um aviso que oferece **Ligar**.
- **As regras do aleatório** (1.9.11, decididas pela pessoa que usa o app):
  - **Um sorteio puro** (`deal`): toda ordem tem a mesma chance. Ele não separa músicas do mesmo artista nem deixa para depois o que tocou ontem.
  - **Cada música toca uma vez só** até a lista acabar. Vale também quando ele é ligado no meio, quando a música já tocou pela fila e quando ela está duas vezes na playlist: `deal` põe antes de `pos` tudo o que está em `past`, e as repetidas.
  - **Quando todas tocaram, ele para,** com outra ordem pronta para o próximo play. Com "Repetir tudo", recomeça sozinho nessa outra ordem, que nunca começa pela música que acabou de tocar.
  - **Escolher uma música** na mesma lista, ou em "A seguir", não recomeça o sorteio (`choose`): ela toca na hora, as que tocaram não voltam, e as que faltavam continuam vindo, na ordem em que estavam. Outra lista, ou "Tocar no aleatório", é um sorteio novo.
  - **"Anterior"** vai para a que tocou antes (`behind`), mesmo que ele tenha sido ligado depois dela. Desligado, a lista segue na ordem dela, a partir da música atual.
- **Fila manual ("A seguir"):** `P.queue[]`.
  - `next()` sempre tira da fila primeiro; nesse caso `P.fromQueue = true`.
  - `prev()`, depois de uma música da fila, volta para a música do contexto.
  - No Modo CD, `prev()` usa a faixa anterior mesmo depois de 3 segundos. A regra de reiniciar a música depois de 3 segundos vale para a Clássica, exceto no gesto do mini player (`prev(true)`). Sem faixa anterior, volta ao começo. Depois do fim do CD (`P.over`), deixa no início a última música, em pausa.
  - **Um comando anda uma música só** (2.8). Uma tecla segurada vale uma vez (`app.js`, setas e Enter). O mesmo comando da tela bloqueada, do fone ou do teclado de mídia repetido em menos de 110 ms é um eco, e não outro toque (`pressed`). Quem pede a próxima até 0,4 s depois de a música acabar sozinha queria sair da que acabou (`passed`), e um arrasto começado nela também não anda a seguinte (`slide.track`, em `fluxo.js`). Um arquivo que falha ao abrir ganha outra tentativa antes de ficar para trás (`broke`). As que este navegador não toca continuam sendo saltadas, e a pessoa fica sabendo: uma vez de cada, quando a lista anda sozinha, e sempre, quando foi um toque (`over`, 2.8.8).
  - **Quando um toque anda mais de uma** (2.8.8). Um arquivo cortado acaba assim que começa, sem erro nenhum: `finished` o conta como pulado (`empty`), e a tela diz. Uma leitura que falha ganha outra chance depois de 400 ms (`twice`) antes de a lista passar adiante. Com a tela travada, os toques esperam na fila do navegador e chegam juntos: `next` e `prev` recebem a hora do toque (`event.timeStamp`), e um que esperou mais de 400 ms e foi dado antes de a troca anterior acontecer não vale (`stuck`).
  - **Pôr um CD para tocar começa da primeira música** (2.8): **Ouvir**, no Modo CD, passa `first` a `playContext`. Com o aleatório ligado, a primeira da ordem do CD entra e só as outras vêm sorteadas. Se este navegador não toca a primeira, começa pela seguinte, com o aviso, e o encarte diz qual é (`.cd-row.off`). Desde a 2.8.5, o botão de tocar de um **álbum** na Clássica faz o mesmo (`UI.playCtx` passa `first`), e o álbum que tocou inteiro fica pronto para recomeçar pela primeira (`round`). "Tocar no aleatório", as playlists, os artistas e as listas sorteiam também a primeira.
  - **Próxima segue o CD que está no aparelho** (2.8). Desligar o aleatório no Modo CD, com a coleção inteira, um artista, um gênero ou uma busca tocando, devolvia a ordem da lista, em que a música seguinte pode ser de outro CD. Agora `lineUp` junta as faixas de cada CD, na ordem do disco e da faixa, e os CDs ficam na ordem em que aparecem na lista (`row`). Depois da última faixa, vem o CD seguinte da lista. A lista **Músicas** toca assim sempre que o Modo CD está aberto (`arrange`, chamado por `F.show`) e volta à ordem dela na Clássica. O que a pessoa arrumou em "A seguir" não muda. Um álbum, uma playlist, Curtidas e Mix do dia já são CDs, e continuam na ordem deles.
  - `peek(1)` e `peek(-1)` dizem qual seria a próxima ou a anterior, sem mudar nada.
- **"A seguir" é uma lista só** (1.9.11): a fila e, depois dela, o resto do contexto. `upcoming()` devolve as duas partes; `playAhead(n)`, `removeAhead(n)` e `moveAhead(de, para)` mexem nela pelo lugar (0 é a próxima). Tocar uma mais à frente pula as de antes; no aleatório, só ela passa na frente. Uma música do resto que sobe até a fila vira da fila, e continua nela se a pessoa tocar outro álbum; uma da fila que desce entra no resto. A playlist ou o álbum de onde elas vieram não muda. As telas estão em 6.6.
- **A playlist que toca acompanha as mudanças nela** (1.9.11): o ouvinte de `playlists` compara com a de antes (`inList`). O que entrou no fim dela vai para o fim; no meio (ao desfazer uma retirada, por exemplo), para depois da que vem antes; no aleatório, para um lugar sorteado. O que saiu dela sai também daqui. A que está tocando vai até o fim e sai em seguida (`ctx.bye`, 2.8.8): com "Repetir tudo", ela voltava na volta seguinte.
- **A ordem da playlist que toca também vale** (2.8.9, escolha da pessoa; `reorder` e `settle`). O que vem a seguir é o que está abaixo da música que toca, como a playlist mostra:
  - uma música **arrastada** vale pelo lugar novo: para baixo da que toca, vem (de novo, se já tocou); para cima, não vem mais. Quais foram arrastadas sai da comparação das duas ordens (`inPlace`: a maior sequência que continua em ordem). Assim, desfazer e o que chega do outro aparelho seguem a mesma regra;
  - quando quem muda de lugar é **a que toca**, ou mais de um terço da playlist (ordenar, embaralhar), o que faltava ouvir continua vindo, na ordem nova, e o que já passou não volta. A volta seguinte, com "Repetir tudo", é a playlist como está (`ctx.turn`);
  - **não muda** o sorteio do aleatório, uma seleção da pessoa (`ctx.own`), a fila, nem uma lista arrumada à mão em "A seguir". Tirar uma música de "A seguir" não conta como arrumar;
  - `ctx.ids` fica sempre na ordem da playlist, também com o aleatório ligado: é ela que vale ao desligá-lo, e é dela o número da faixa no Modo CD.
- **Fim do contexto:**
  - repetir tudo: recomeça (no aleatório, com uma ordem nova que não repete a última música logo de cara);
  - sem repetir: volta à primeira música (no aleatório, a primeira de outra ordem), pausado, e emite `play-end`. Um álbum volta à primeira do disco (2.8.5). A tela diz que a lista terminou (1.9.12): vista de longe, ela é igual a uma que parou sozinha;
  - com o fim à vista no aparelho do Modo CD (2.3; quem responde é `P.ending(src)`, de `fluxo.js`): a última música continua no lugar, parada no fim, e `P.over` fica `true`. A volta seguinte só é montada (`round`) ao tocar de novo, ou por `rewind()`, quando a tela sai de cena. `P.time()` devolve a duração, `next()` recomeça a lista, e `seek()` volta na última música. Veja 15.7.
- **Indisponíveis:** músicas que não tocam (codec não suportado, sessão perdida) são puladas automaticamente (`findFrom`), e também as que acabaram de falhar (5.6).

### 5.2 Carregar (`load(id, autoplay, { at, ask, picked, back, again, wait })`)
`at` é o ponto de onde começar; `ask`, a pessoa está mexendo; `picked`, ela escolheu esta música; `back`, ela pediu a anterior; `again`, a mesma audição continua; `wait`, quantos milissegundos esperar antes de ela entrar. Sem nada, é a lista passando sozinha.

1. Um `token` crescente descarta carregamentos antigos quando a pessoa pula rápido.
2. `L.getFile(t)` devolve um `Blob`, conforme `t.src`:
   - `demo`: sintetiza;
   - `session`: pega da memória;
   - `blob`: lê do IndexedDB;
   - `handle`: confere a permissão e lê o arquivo.

   `open` lê também os primeiros 64 KB: acorda um disco parado e descobre o que não abre. Quando é a lista que anda sozinha, a espera tem fim (25 s, `slow`), e nada pede permissão.
3. Cria o `blob:` URL (o anterior é revogado), aplica o volume e, depois do `loadedmetadata`, posiciona no ponto pedido (`P.pendingTime`: o `at`, ou o que a pessoa escolheu na barra enquanto a música abria). Com alguma curva do equalizador em uso, `V.som.ready()` vem antes (até meio segundo, só na primeira música), e `V.eq.swap()` troca a curva junto com o arquivo (19.6).
4. **Erros:** o código (`session`, `codec`, `missing`, `permission`, `read`, `slow`, `error`) decide o que fazer, na seção 5.6. Até a 1.9.11, a lista parava depois de 3 falhas seguidas, e numa música sem permissão.
5. **Safari:** no primeiro clique, `unlock()` toca um WAV silencioso para liberar o áudio.
6. **Pausar enquanto abre** (1.7.1): a música termina de carregar e fica pronta, mas não começa (`wants` é `false`). Antes, a pausa se perdia, e ela tocava assim mesmo. Tocar de novo antes de ela abrir só volta a querer o som (1.9.3).
7. **A música que já está no `<audio>`** não é buscada de novo (`reused`, 1.9.3): próxima e anterior em seguida, ou tocar a mesma outra vez, só voltam ao ponto pedido. Se o arquivo mudou desde que foi aberto, o erro do `<audio>` faz buscar de novo.
8. **A espera** (`wait`, 2.3): só o Modo CD a pede, para o aparelho ler o disco (15.7). `stay(ms)` cala na hora o que tocava, segura a notificação do Android (`V.emenda.hold`) e devolve uma promessa. `load` abre o arquivo nesse meio-tempo e só espera por ela antes do `play()`; `P.waiting` é a hora em que ela acaba, ou 0 se ninguém espera. `hurry()` a encerra antes: tocar, pausar, mexer no ponto, trocar de música, esconder a página ou um erro. Ela nunca passa do tempo pedido, e a audição (5.5) só começa com o som.

**Entre uma música e outra,** o `<audio>` ainda é o da de antes. Por isso (1.9.3):
- `loadedId` é a música que está no `<audio>`; `P.current`, a escolhida. O `ended` e o `error` da de antes não valem mais: quem manda é a que está abrindo;
- `placed` diz que o `<audio>` já está no ponto pedido. Antes disso, `P.time()` devolve `P.pendingTime`, e não o 0 que o `<audio>` marca;
- `P.isPlaying()` é o que está soando agora. **`P.isOn()`** é o que a pessoa pediu: tocando, ou abrindo para tocar. Os botões de tocar e pausar e o teclado usam `isOn()`, e por isso o botão não pisca de uma música para outra. A trava entre cópias usa **`P.isBusy()`** (1.9.12): era para haver som, também no instante em que uma música acabou e a outra ainda não começou.

**O som é o do arquivo.** O `<audio>` recebe o `Blob` original: a importação copia os bytes, a conexão entre aparelhos manda os mesmos bytes, e, sem equalizador, não há Web Audio nem conversão no caminho. A única coisa que muda o som é `audio.volume`. O que foi medido está em `docs/HISTORICO.md`, seção "Versão 1.7.1". Com uma curva em uso (1.8), o som passa pelo `som.js`, onde uma música sem curva continua saindo igual (19.5).

### 5.3 Detalhes
- **A próxima, antes da hora** (`prepare`): com menos de 30 s para acabar, abre a próxima música e lê o começo dela. Se não abre, já procura a seguinte: quando a atual acaba, a que vai tocar está pronta.
- **Volume:** curva quadrática (`volume²`), que soa mais natural. `P.level(música)` junta o volume e o ReplayGain, e vale também para o trecho ouvido em "Montar playlist".
  - O padrão é 100% desde a 1.7.1. Até a 1.7 era 0,8, ou seja, 0,64 de ganho: 3,9 dB a menos que o arquivo. Quem nunca mexeu no volume passa para 100% uma vez (o estado sem `v: 2`), com um aviso no computador.
  - **No celular** (`KEYS`: sem mouse), não há controle de volume na tela, então a Trilha toca sempre a 100% e quem manda é o botão do aparelho. A classe `keys-vol` no `<html>` esconde os controles, também os do Modo CD.
- **ReplayGain** (opcional, em Ajustes): usa o ganho do álbum quando o contexto é um álbum e o da faixa nos outros casos. Só reduz o volume (no máximo 1), para não distorcer.
- **Contagem de plays:** soma só o tempo realmente ouvido, ignorando saltos. Conta ao chegar em min(30 s, max(5 s, metade da duração)). `L.countPlay` grava `plays`, `lastPlayed` e uma entrada no histórico (na hora), e `V.retro.start` abre o registro do diário. Veja 5.5.
- **Media Session** (no app `android/player`, `js/nativo.js` faz o papel dela: seção 17.7)**:** título, artista, álbum e capa na tela de bloqueio. Teclas de mídia para tocar, pausar, anterior, próxima e buscar posição. A posição é atualizada no máximo uma vez por segundo.
- **Duração real:** se a duração do `<audio>` diferir mais de 1,5 s da lida nas tags, a do `<audio>` vence e é gravada.

### 5.4 Estado salvo
| Quando | O quê | Onde |
| --- | --- | --- |
| 500 ms depois de qualquer mudança | contexto, fila, música, modos, volume, posição e a audição em andamento (`snapshot()`) | `kv.player` |
| A cada 5 s tocando, e ao pausar | `{ id, t }` | `kv.pos` |
| Quando uma música conta | a entrada do histórico recente | `kv.history` |
| A cada 15 s tocando, ao pausar e ao sair | os segundos ouvidos da audição em andamento | `kv` `play:*` |
| Ao esconder ou fechar a página | tudo acima | `kv.player`, `kv.pos` e o espelho `localStorage['vitrola:player']` |

Com um CD no fim (`P.over`, 2.3), o que se grava é a volta seguinte, do começo (`place` e `spot`): o fim é só da tela, e ao reabrir a Trilha a lista está pronta para tocar outra vez.

Enquanto `P.restore()` ainda lê a fila e a posição, `persistNow()` e `flush()` não gravam o estado inicial vazio, mesmo em `pagehide`. O silêncio de desbloqueio do áudio, sem id de música, não conta como faixa carregada nem em reprodução.

O espelho existe porque a gravação no IndexedDB pode não terminar quando a página fecha. `P.restore()` usa a cópia com o `at` mais recente e não toca nada sozinho: a pessoa aperta o play e continua de onde parou. O contexto leva `past` junto, para o aleatório não repetir depois de recarregar; num estado gravado antes da 1.9.11, vale o que estava antes de `pos` na ordem.

Quando músicas são removidas, o ouvinte de `library` tira do contexto e da fila o que sumiu. Se a música atual foi removida, o player esvazia o `<audio>` (`removeAttribute('src')` e `load()`) para a barra não ficar com o tempo antigo, e a que viria a seguir entra na tela, pausada (2.0.1): primeiro as da fila, depois a lista.

### 5.5 Audições e o diário de escuta (`js/retro.js`)

Uma **audição** começa quando uma música é carregada. Ela conta uma vez só, pela regra de 5.3, e vira um registro no diário:

```
chave  play:<momento em ms, 13 dígitos>:<id>     (a ordem das chaves é a ordem no tempo)
valor  { id, at, s, ti, ar, al }
```

- `at` é o mesmo momento de `track.lastPlayed` e da entrada do histórico.
- `s` são os segundos ouvidos de fato. Cresce enquanto a música toca e vai para o banco a cada 15 s, ao pausar e ao sair.
- `ti`, `ar` e `al` (título, artistas, álbum) guardam a música daquele momento, para a Retrospectiva continuar certa se ela sair da biblioteca.

**Quando começa uma audição nova da mesma música:** ao repetir uma (cada volta), e ao voltar ao começo (`seek` para antes de 1 s, como o "anterior" com a música andando) depois de ela já ter contado. Voltar só um trecho não abre audição nova: os segundos continuam somando.

**Recarregar a página no meio da música** não conta de novo:
1. o estado salvo leva `heard = { id, at, s }`, a audição que já contou;
2. `P.restore()` guarda isso como audição a retomar;
3. o primeiro `load()` dessa mesma música a partir da posição salva continua a audição (`V.retro.resume`): o player não chama `countPlay` e os segundos continuam somando no mesmo registro;
4. começar do zero ou tocar outra música descarta a retomada. Se o arquivo não carregar (permissão da pasta), a nova tentativa ainda retoma;
5. apagar o histórico de escuta (evento `listens-cleared`) também descarta, para a audição apagada não voltar.

**Leitura** (`V.retro.load()`): o diário só é lido quando alguém precisa dele (Retrospectiva, backup) e depois fica em `R.log`, em ordem de tempo.
- Na primeira leitura de todas (`retroSeeded`), o diário começa pelo histórico recente da 1.0, com `s` = duração (até 20 min).
- As audições que aconteceram nesta página antes da leitura entram como objetos vivos, com o maior `s` entre o da memória e o do banco, e não são semeadas de novo.
- `forget(ids)` (os exemplos, quando saem) confere de novo depois de uma leitura que tenha começado no meio do caminho.
- `clear()` apaga a faixa `play:*` inteira.

### 5.6 Com o app fora da vista (1.9.12)

**Quando outro som precisa da saída** (uma ligação, um vídeo, a voz do mapa). A Trilha não disputa nem adivinha: abrir a janela ou acender a tela não diz nada sobre quem está usando o som. Quem pausa e volta depende do aparelho.
- **No Android, é o navegador** (ou o WebView do app, 17.7). Ele pausa o `<audio>` quando a ligação chega e o toca de novo quando ela acaba. O player vê uma pausa que ninguém pediu e anota em `away`: `'volta'`. Uma pausa de propósito nesse meio-tempo (o timer, o fone que saiu do lugar) troca para `'fica'`, e o `play` que o navegador mandar no fim é desfeito.
- **No iPhone, o navegador só avisa** (`navigator.audioSession`, estados `interrupted` e `active`), e quem para e volta é a Trilha: `interrupt()` liga `P.interrupted`, `wants` fica falso (a recuperação de falhas não disputa o som) e `isOn()` continua verdadeiro, para o botão permitir cancelar a volta. A pausa do elemento pode chegar até 600 ms antes do aviso. Pausar, o fim do timer, outra música e a remoção da que toca desfazem a intenção.
- **Nos outros,** a pausa fica, e a pessoa toca de novo quando quiser.
- O equalizador suspende as tentativas de religar a saída enquanto o contexto está interrompido. A cópia da Trilha que perde a vez também pausa.
- **Não volte a mandar `espera` ao app** (`js/nativo.js`), nem a pedir o som por ele: é o que fazia o APK 2.3 calar a música (2.0.1).

Com a janela minimizada ou a tela apagada, ninguém vê um aviso nem escolhe outra música. A regra é uma só: **a música nunca para em silêncio.** `wants` diz se era para haver som (a pessoa ou a lista mandou tocar, e ninguém pausou). Se era e não há, o player resolve sozinho ou para e deixa o motivo na tela.

**Uma música que não abre** (`failed`):
1. Se foi a pessoa que a escolheu, e falta a permissão da pasta, espera por ela (`play-error`, "Permitir").
2. Nos outros casos, `search` abre as seguintes, uma a uma, em silêncio e sem mostrá-las, até achar uma que toque. Não há limite de músicas, só de tempo (90 s). As que ficaram para trás vão num aviso só (`play-skip`), quando a próxima toca.
3. Três da mesma pasta que sumiram (ou duas que nem respondem) fazem conferir a pasta (`L.rootOpens`): se ela não está lá, como num HD desligado, a pasta inteira fica para trás, sem procurar arquivo por arquivo. Sem permissão, também.
4. Se nada mais abre, `stop` para na primeira que falhou e diz por quê (`play-stop`). Tocar tenta de novo.
5. O que falhou fica marcado (`bad`, `shut`) só até uma música tocar ou a pessoa mexer no player: um arquivo que voltou merece outra chance. Oito seguidas que abrem e não tocam também param a lista.

**A música que para no meio** (`broke`):
- **A saída de som** (o erro `AUDIO_RENDERER_ERROR` do Chrome, ou o tempo parado com o arquivo pronto): um fone que desliga, o Windows que troca de saída, o driver que soluça. É sempre a mesma música, do mesmo ponto, com esperas de 0,3 a 10 s; depois de 25 s sem voltar, para com "Continuar". Até a 1.9.11, cada falha pulava uma música, e a lista acabava em segundos.
- **Com o equalizador em uso**, quem falha é o contexto do Web Audio, e o `<audio>` continua "tocando" sem andar. O Chrome não responde a um `resume()` sozinho depois da falha: `lift`, em `som.js`, chama `suspend()` antes (medido no Edge 159). Até a 1.9.11, a música ficava congelada para sempre.
- **O arquivo:** uma nova tentativa, do mesmo ponto (ele pode ter mudado desde que foi aberto), e então a próxima.
- **A vigia:** a cada 5 s, se era para haver som e o tempo não anda há 15 s (30 s sem dados), trata como falha, seja qual for o motivo. O silêncio da leitura de um CD (15.7) não conta.
- **Pausada,** nenhuma falha faz nada tocar: o arquivo abre de novo no próximo play.

**O sistema não deixou começar** (`held`: `play()` recusado, ou uma pausa que ninguém pediu nos 2 primeiros segundos de uma música que a lista pôs): no computador, mais uma tentativa; no celular, onde quem está com o som é uma ligação ou outro app, para e avisa. Uma pausa do sistema no meio da música é só uma pausa.

**No Android, a notificação** (`js/emenda.js`): o Chrome só toca fora da tela enquanto existe a notificação de mídia, e ela existe enquanto há um `<audio>` tocando. Entre uma música e outra o do player fica um instante sem nada: o Chrome tira a notificação, e escondido não pode pôr outra (o Android não deixa um app fora da tela começar um serviço, e desde o 17 [nem tocar sem um](https://developer.android.com/about/versions/17/changes/bg-audio)). Um segundo `<audio>`, com 10 s de silêncio que se repetem, toca dos últimos 3 s de uma música até a seguinte passar de 1 s. O som da música não passa por ele. No app `android/player`, quem segura a notificação é o próprio app, e a emenda não liga.

**Os avisos** (`ui.js`) contam o tempo só com a janela à vista: o que surgiu com ela minimizada espera a pessoa voltar. O que explica uma parada (`keep`) não dá lugar a outro, e some quando a música volta a tocar.

**O que não é a causa:** as "guias em suspensão" do Edge. Medido no Edge 159, o app minimizado só dorme em silêncio, nunca entre duas músicas.

### 5.7 Parar de tocar daqui a pouco (`P.nap`, 1.9.13)

- `P.sleepIn(min)` marca a hora: `P.nap = { at, min }`. `P.sleepIn('end')` espera o fim da música que estiver tocando (`{ end: true }`), e `P.sleepIn(0)` desiste. Vale até fechar a Trilha: não é gravado.
- **Pela hora,** o som vai sumindo nos últimos 12 s (`dim`, multiplicado ao volume em `applyVolume`; o volume escolhido, o que está na tela, não muda). Depois, `rest` pausa, e o volume só volta 250 ms depois, para não haver um estalo alto no fim.
- **Com a janela escondida,** o navegador atrasa os relógios para uma vez por minuto. A própria música andando (`timeupdate`) também confere a hora.
- **No fim da música,** a seguinte já fica na tela, pausada. Vale também com "repetir uma" e na última da lista. Pular de música não desliga o timer.
- **Já pausada** quando a hora chega, o timer só sai, sem aviso.
- **Os eventos:** `nap` (a conta mudou: a cada minuto) e `play-nap` (foi ele que parou a música). O primeiro repinta tudo que tem a classe `nap`; o segundo mostra o aviso, com "Continuar".

## 6. Interface (`js/ui.js` e `js/views.js`)

### 6.1 Telas e navegação
- **Telas:** cada uma é uma função `views.nome(route) → { title, html, mount(el) }`. Com `bar`, a barra do alto do celular mostra esse texto no lugar de `title` (o Início põe a saudação).
  - `UI.render()` destrói as listas da tela anterior, injeta o `html` em `#view` e chama `mount`.
  - Depois restaura a rolagem, acende o item do menu, sincroniza a âncora e põe o foco no `<h1>` (para leitores de tela).
- **Histórico:** `UI.hist` com `UI.hi` (posição atual). Os botões ← → do topo e Alt + ← → percorrem o histórico interno. Cada rota guarda onde a tela estava (`route.scroll`) e onde estava cada prateleira (`route.shelves`, pelo título): voltar devolve as duas coisas.
  - **Voltar no celular** (1.9.1): as quatro abas (`ROOT`) não têm a seta. As outras telas têm sempre, mesmo sem uma tela anterior (aberta por um atalho, ou ao reabrir o app): sem histórico, `UI.step(-1)` troca a tela pela aba de que ela faz parte (`upper()`, pelo mapa `TAB`), sem empilhar.
- **Um título por tela** (1.9.1): cada tela tem um `<h1>` e só um, dentro de `#view`. O nome na barra do alto (`#top-title`, só no celular) é um `<p aria-hidden>`: o mesmo texto, para os olhos. Numa tela com `.hero`, `seeHero()` põe `.on-hero` na barra enquanto o `<h1>` do cabeçalho está à vista (um `IntersectionObserver`), e a barra esconde o nome e toma a cor do cabeçalho.
- **Campo de busca do computador** (1.9.1): um clique em `#q`, ou Ctrl + K, já abre a tela Buscar (`silent`: o foco fica no campo). Por isso a barra lateral não tem mais "Buscar". "Suas playlists" é o link para todas as playlists; no trilho de ícones (760 a 999 px), onde o título não cabe, aparece o ícone (`.nav a.rail`).
- **Âncora:** mostra só a seção de primeiro nível, via `location.replace`, para não sujar o histórico do navegador. `UI.hashName()` diz a âncora que a tela atual pede: a dela ou, num detalhe, a da seção (um álbum: `#albuns`). O ouvinte de `hashchange` só navega quando a âncora é diferente dessa (a pessoa mudou o endereço, ou veio de um atalho). O aviso chega depois da troca: até a 1.6.2, o app lembrava só da última troca feita por ele, e dois Voltar seguidos podiam parar na lista da seção, em vez da tela certa.
- **Cliques:** um único ouvinte em `document` resolve `[data-go]` (navegar) e `[data-act]` (ação do mapa `ACT` em `app.js`). O botão direito usa `[data-menu]`.
- **Voltar do Android** (`UI.onBack(fechar)`, 1.7): o botão ou o gesto fecha o que está por cima (menu, diálogo, seleção, letra, "A seguir" e o encarte do Modo CD, o Modo CD, tela cheia, fila) e, sem nada por cima, volta uma tela. É o `CloseWatcher` do Chrome (126 em diante), um de cada vez, com a pilha guardada em `ui.js`. Quem abre algo por cima chama `onBack` e guarda a função devolvida, que tira da pilha e precisa ser chamada ao fechar por qualquer outro caminho. Sem nada para fechar nem tela para voltar, não há watcher, e Voltar sai do app. Antes, Voltar fechava a Trilha inteira. Só no Android (`u.ANDROID`): no computador, o `CloseWatcher` responde ao Esc, que o app já trata.
- **Que aparelho é este** (`js/util.js`, 2.0.3). `u.ANDROID` vale para o texto do navegador com "Android" e também para "X11; Linux" numa tela de toque: num tablet, o Chrome, o Samsung Internet e o Firefox costumam abrir os sites no modo computador e se apresentam assim. O ponteiro principal decide (`pointer: coarse`): num tablet, o Chrome responde "toque" mesmo com um teclado e um trackpad ligados, e num computador com Linux, "mouse". Dependem dele o Voltar (acima), a notificação que segura a troca de música (5.6), a permissão de rede local (16.12) e o nome do aparelho (`deviceName`, em `sync.js`, dado uma vez só, na primeira abertura). `u.kind()` diz como chamar o aparelho nos textos: `'computador'`, ou, no toque, `'tablet'` a partir de 600 px no menor lado da tela, a medida com que o próprio Android separa os dois, e `'celular'` abaixo.
- **Atualização:** os eventos da biblioteca redesenham a tela atual (`UI.refresh`) sem tirar nada do lugar: a rolagem, cada prateleira e o foco, que volta ao mesmo elemento contando as repetições (o mesmo álbum pode estar em duas prateleiras). O redesenho é agrupado em 250 ms (1,5 s com músicas chegando aos montes) e espera o dedo sair da tela (`finger`), o arrasto do mouse terminar ou a capa que viaja chegar (6.7): trocar o que está embaixo interromperia o gesto. Curtir ou trocar de música só atualiza as linhas visíveis.
  - **A tela do equalizador não é refeita** (1.8.1): nela, os mesmos eventos chamam `V.eqTela.paint()` (`renew`), que troca só as partes que mudaram. Refeita inteira, a cada música que chegasse o cursor da busca iria para o começo, e o controle sairia da mão no meio de um arrasto.
  - **De um dia para o outro** (`newDay`, 1.8.1): com a Trilha aberta, o Início e o Mix do dia se redesenham quando a saudação ou o dia muda. Confere a cada minuto e quando a tela volta a ser vista.
- **O dedo num controle deslizante** (`slide`, em `ui.js`, 1.8.1): o Chromium muda o valor de um `<input type="range">` assim que o dedo encosta, antes de saber se é um arrasto ou uma rolagem da tela. Um ouvinte de `input` na captura guarda esse primeiro valor e devolve o de antes; ele só vale se o dedo levantar ali mesmo (um toque naquele ponto). Num arrasto de lado, valem os valores seguintes; se a tela rolar (`pointercancel`), nada muda. Vale para todos os controles da página, sem código em cada um.
- **A resposta ao dedo** (`pressOn`, em `ui.js`, 2.3): com o dedo parado há 60 ms num cartão ou numa linha (`.card`, `.best`, `.genre`, `.lib-item`, `.tr`), o elemento ganha `.press`, antes de a outra tela aparecer. Um toque mais curto acende ao soltar, por 110 ms (`SEEN`), para dar tempo de ver. Quem encosta para rolar, ou para parar uma rolagem, não vê nada acender, e os botões de dentro (⋯, tocar) já respondem por si.
- **O segundo de dois toques rápidos** (`stray`, em `ui.js`, 2.8.12) é do botão em que o primeiro caiu. Se o primeiro trocou a tela, o segundo cairia no que apareceu embaixo do dedo: num cartão de álbum, tocava uma música da página dele ou ia à do artista; no verso do Modo CD, levava a música para outro ponto; num item de menu, agia no que estava por baixo. Um ouvinte na captura da janela guarda o último clique e deixa o seguinte de lado, com o `dblclick` dele, quando os quatro valem: veio em até 0,35 s (no dedo) ou é o segundo de um duplo clique; caiu a menos de 24 px; o que estava ali já não está; e o que está tem outro nome. O nome é a ação (`data-act` e `data-key`, `data-go` e `data-id`, `data-book`, `data-mt`) ou o `aria-label`, e por isso Próxima, o ✕ da fila, o + das sugestões e duas setas de voltar seguidas continuam a receber todos os toques. Com o dedo, o nome do artista numa linha de música conta como a linha inteira, porque é ela que toca ali. Um botão novo que se redesenha ao ser tocado precisa de um desses. O disco de Tocando, que age no `pointerdown`, pergunta a `UI.stray(e)`.
- **Uma linha de música, com o dedo**, toca em qualquer ponto fora dos botões (1.8.1): o clique num nome de artista só segue o link com o mouse, ou quando vem de um leitor de tela (`detail` 0).
- **O mini player** (celular, 2.6 e 2.8). `.bar-title::after` cobre a barra e o toque abre "Tocando agora". Curtir, a troca de interface e o controle de reprodução ficam por cima. `#bar-add` fica oculto. No arrasto de lado, quem anda é uma peça só, `#bar-song` (a capa e o nome), com `translate`, ponto a ponto com o dedo; `.bar-lane` a esmaece antes dos botões, que ficam parados. A vizinha é uma cópia presa a ela (`ghost`), 20 px ao lado, que ninguém lê nem toca. Troca com 28% do caminho ou com um gesto de mais de 0,45 px/ms, as medidas do disco no Modo CD. Ao trocar, a peça de verdade passa para o lugar da vizinha, a que saiu vira a cópia, e o resto do caminho leva de 190 a 340 ms, conforme a pressa do dedo (`land`). No fim da fila (`P.peek` nulo), ela só cede até 14%. Cancelar, mudar de faixa antes de soltar ou rolar na vertical não navega. Com movimento reduzido, nada anda, e o gesto continua valendo. No computador, `.bar-lane` e `.bar-song` são `display: contents`.
- **Ajustes** (`views.ajustes`, 2.8). Um índice de nove linhas, com o estado de cada uma (`PARTS`), e cada parte numa página: a rota é `{ v: 'ajustes', id }`. No celular é uma coisa de cada vez: a lista ou a parte, com a seta de voltar (`inner` e `upper`, em `ui.js`), e Voltar devolve o foco e a rolagem à mesma linha. Onde cabem (`sideBySide`: fora do celular, com 640 px ou mais no `#main`), as duas ficam lado a lado, **Sua biblioteca** já vem aberta, e trocar de parte (`UI.setPart`) não enche o Voltar de telas; se a largura muda, um `ResizeObserver` redesenha. As seções guardam o id de sempre (`#lyr-set`, `#cd-set`…), e `PAGE` diz em que página cada uma mora. **Para levar alguém a uma delas, `UI.openSetting('cd')`**, de qualquer tela e do Modo CD. Só a parte aberta está no DOM. `paintParts` refaz os estados quando uma chave ou os aparelhos mudam. O equalizador continua com página própria; a linha dele só aparece no celular, porque no computador ele está na barra lateral.

### 6.2 Lista virtual (`VList`)
- Cada linha tem 56 px. Só as visíveis (mais 10 acima e 10 abaixo) existem no DOM, posicionadas com `transform`. Redesenha na rolagem do `#main` e quando o tamanho muda.
- `range()` devolve sempre um intervalo dentro da lista (0 ≤ início ≤ fim ≤ total). Com a lista inteira acima da tela (a lista "Músicas" da busca, ou as populares do artista, com a página rolada até o fim), o intervalo fica vazio; antes da 1.2 ele passava do fim da lista e cada rolagem dava erro.
- **Teclado:** ↑ ↓ Home End PageUp PageDown para mover o foco e Enter para tocar.
  - Menu da música, ou das selecionadas: Shift + F10 ou a tecla de menu.
  - Seleção: Shift + ↑ ↓, Ctrl + A e Ctrl + espaço.
  - Em playlists: Delete tira a música (ou as selecionadas) e Alt + ↑ ↓ reordena.
- **Tocar uma linha:** clique duplo, ou toque no celular.
- **O ▶ do que está tocando é ⏸** (1.9.11): no botão grande de uma tela, no de um cartão, no da linha da música e no do encarte do Modo CD. `UI.ctxOn(ctx)` diz se é dali que a música vem, `UI.playBtn` desenha o botão com a cara certa (`data-face`), e `paintPlays()` troca a cara dos que estão na tela quando a música ou o estado muda.
- **Várias de uma vez** (`UI.sel`, 1.7): no computador, Ctrl ou Shift + clique; no celular, "Selecionar" no menu ⋯ e, daí em diante (`sel.mode`), um toque marca e desmarca. Com duas ou mais, a barra `#selbar` traz o que fazer com elas. `UI.selIds()` devolve os ids na ordem da tela, e a seleção acaba ao trocar de tela (`selPrune`). Marcar uma linha só muda a classe dela (`paintSel`): trocar a linha no primeiro clique engoliria o duplo.
- **Arrastar** (só com mouse, `UI.FINE`): uma música, a seleção, um álbum, um artista ou uma playlist vão para uma playlist da barra lateral, para "Nova playlist" (que só aparece ali durante o arrasto) ou para a fila aberta. Dentro de uma playlist, mudam a ordem. No toque, um elemento `draggable` disputaria o toque longo com o menu: lá, a ordem muda na tela de montar (7.2).
- **Exportar:** `UI.exportFn` entrega todas as linhas (não só as desenhadas) quando a plataforma exporta a página.

### 6.3 Tocando agora
- `#np` é um diálogo modal (`aria-modal`). Ao abrir, o resto do app fica `inert` e o foco vai para dentro; ao fechar, volta ao botão que abriu. A capa vai do mini player até a daqui e volta (6.7).
- Não abre com o Modo CD na frente, e abrir o Modo CD fecha a tela cheia (seção 15). A fila flutuante das telas médias fica por baixo dela.
- **Uma coluna só, em qualquer janela** (1.9.3): a capa, o nome, a letra, o tempo e os botões. A letra fica sempre embaixo do nome. `--np-art` (a capa) e `--np-lyr` (o lugar da letra) saem só do tamanho da janela, e o lugar fica guardado também sem letra: de uma música para outra, nada muda de tamanho nem de lugar. O lugar da letra tem duas linhas no computador e três no celular, e o verso curto fica no meio dele (1.9.10). `--np-in` acrescenta a mesma margem acima e abaixo do conjunto (1.9.7), e `--np-inset` põe também ali o que sobra quando é a largura que limita a capa. No celular alto, o que sobra se divide entre as partes (`--air`). O limite horizontal depende das margens e da largura mínima do painel lateral. Medidas em `docs/DESIGN.md`.
- **O alto da tela:** de um lado, fechar e de onde vem a música; do outro, compartilhar um trecho (`#np-share`, 1.9.10, seção 22), o Modo CD e o ⋯. No computador e com o celular deitado, as abas ficam no meio; deitado e com menos de 620 px de largura, logo depois do botão de fechar.
- A tela abre sempre na aba **Capa**, com o foco no botão de tocar. `npGo(aba)` troca de aba. Esc (`UI.npUp`) e Voltar desfazem uma coisa por vez: primeiro voltam para a capa, depois fecham. No celular, puxar a tela para baixo também fecha (o começo do gesto não pode ser numa faixa, numa letra que rola nem num painel). A tecla Q mostra a aba A seguir.
- Quatro abas:
  - **Capa:** a capa e, embaixo do nome, apenas o verso atual (`#np-verso`). Um toque no verso abre a letra inteira. Sem letra, `#np-none` diz o motivo em poucas palavras (`V.letras.whyNot`), e clicar leva à aba Letra;
  - **Letra:** a letra inteira, no lugar da capa (`#np-panel`, um rolo; seção 21). Sem letra, o painel diz por quê e oferece a busca (`V.letras.emptyHTML`, 20.5);
  - **A seguir** e **Detalhes:** a partir de 1000 px de largura (`npWide`), abrem ao lado da coluna (`.beside`). A coluna mantém o tamanho e só se desloca para a esquerda quando necessário para acomodar o painel. Abaixo disso, no lugar da capa (`.panel`), com uma linha do verso embaixo.
- **Visualização simples (1.9.14)**. O botão `.np-art` alterna entre `npGo('simple')` e `npGo('cover')`. O estado `simple` usa a aba Capa, a mesma pilha de Voltar e os mesmos elementos de reprodução e de letra. `paintNp()` atualiza `aria-pressed` e alterna a classe `.simple` em `#np`. A troca de música conserva a escolha. `closeNp()` volta para `cover`. Tocar no verso abre Letra, de onde Voltar leva à capa completa. Sem tempos, `text()` devolve falso nessa visualização e o CSS esconde o aviso de letra ausente.
- **Volume** (1.9, só no computador): `#np-mute` e `#np-vol`, no canto de baixo à direita. A tela cheia cobre a barra do player, onde fica o outro. `UI.paintVolume` pinta os três (barra, tela cheia e Modo CD).
- **Celular deitado** (altura até 480 px, 1.7.1): a capa de um lado, o nome, a barra e os botões do outro; embaixo dos dois, de ponta a ponta, o verso. As abas ficam no alto, e nada rola (1.9.3).
- **O laço que anda com a música** (`u.pacer`, 2.0.1) atualiza o tempo e a letra (`V.verso.tick`), e só escreve na página o que mudou. Depois de desenhar, descansa `W.due(100)`: 100 ms, ou menos, se um verso acende antes. O relógio, a barrinha e o verso mudam poucas vezes por segundo, e acordar a cada quadro dobrava o gasto do processador. O evento `time` o acorda na hora, porque a música pode ter pulado de ponto. Pausado, nada roda. O Modo CD usa outro igual, e só o disco girando e um arrasto pedem todos os quadros.
- **Arrastar a barra de tempo** (1.8.1): o ponto escolhido é da música em que o arrasto começou (`bar.track`). Se ela acabar com a barra ainda na mão, soltar não mexe na que entrou. Um toque que o sistema toma no meio (gesto de voltar, ligação) termina o arrasto sem mudar nada, e a barra volta a andar. A barra do Modo CD faz igual.

### 6.3.1 O verso no player

`#bar-verso`, uma legenda de uma linha embaixo da capa, do nome e dos botões da barra do player, em todas as telas da Clássica (1.9.3). `UI.paintVerso()` liga a classe `sing` no `<html>`, que dá à barra a altura a mais (`--bar-h`): no computador, em todas as músicas, se a biblioteca tem alguma letra que acompanhe, para os botões não saírem do lugar; no celular, só nas músicas com verso. A chave é `UI.settings.verso` (Ajustes → Letras → "Letra no player").

### 6.3.2 O teclado

O ouvinte geral fica em `js/app.js`. Desde a 1.9.3:

- **Espaço** toca e pausa. Só aperta o botão que tem o foco se a pessoa chegou a ele pelo teclado (`viaKeys`: a última coisa usada quando o foco chegou ali). Depois de um clique em "próxima", espaço pausa, e não pula outra.
- **Numa faixa** (a barra da música, o volume), as setas, Home, End e PageUp/PageDown são dela; as outras teclas continuam sendo atalhos.
- **Segurar uma tecla** não repete a ação (`e.repeat`), a não ser as setas.

### 6.4 Cor dinâmica
`UI.applyAccent(track)` pega a cor dominante da capa (calculada na importação) e gera duas variações com contraste suficiente, uma para o tema claro e outra para o escuro (`u.accentFrom`). Elas entram em `--dyn-l` / `--dyn-d` com a classe `dyn` no `<html>`. Sem capa, ou com a opção desligada em Ajustes, volta ao coral. Veja `docs/DESIGN.md`.

### 6.5 Diálogos, menus e toasts
- **`UI.dialog`:** monta o diálogo em `#layer` com fundo escurecido, prende o foco dentro (a caixa tem `tabindex="-1"`, para um clique no texto não tirá-lo de lá), fecha com Esc e devolve uma `Promise` com o valor do botão escolhido. Ao fechar, o foco volta para quem abriu: se foi um item de menu, para o botão que abriu o menu; se a tela foi refeita nesse meio-tempo, para o mesmo botão na tela nova (`holdFocus`). Um atalho do Android que pede outra tela fecha os diálogos abertos antes de trocar. `confirmDlg` e `promptDlg` são atalhos. `cls` dá uma classe à caixa (um diálogo com desenho próprio), `focus` escolhe quem recebe o foco, e `onEsc` devolve `true` quando o Esc (ou o Voltar do Android) já fez alguma coisa lá dentro e o diálogo continua aberto. `hold` (1.8) é chamado quando a pessoa vai sair por Esc, Voltar ou um toque fora: se devolver uma função, o diálogo fica, e ela pergunta o que fazer com o que não foi salvo. Um toque fora só vale quando o clique termina (1.8), e não no `pointerdown`: se a janela sumisse já no começo dele, no celular o clique cairia no que está por trás, e no computador o `mousedown` seguinte tiraria o foco do lugar. Ele também precisa começar fora: apertar dentro e soltar fora (selecionando um texto) não fecha. Uma janela aberta por cima de outra devolve o foco à de baixo, e o Tab nunca passa dela para a página. Clicar num aviso (`#toasts`) não tira o foco de onde ele estava. **Enter num campo que fecha a janela** precisa de `preventDefault()` (1.8.1): ao fechar, o foco volta na hora para quem a abriu, e o resto da mesma tecla apertaria esse botão. Também não vale com `e.isComposing` (acentos e teclados que montam a palavra).
- **`UI.menu`:** posiciona-se junto ao elemento que o abriu ou ao ponto do clique, sempre à vista (também com o botão rolado para fora da tela, pelo teclado). Tem navegação por setas, submenus (Adicionar à playlist; Ir para o artista, quando a música ou o álbum tem mais de um) e fecha com Esc, com Tab (o foco volta para quem o abriu e segue dali) ou com um clique fora. Com o mouse, esse clique também vale para o que foi clicado; com o dedo, ele só fecha (1.8): o menu cobre quase toda a tela do celular, e quem toca fora quer sair dele. Um item com `on` (`true` ou `false`) liga e desliga, com um ✓; com `icon: ''`, ele não tem ícone (a lista de ordens). **O menu ⋯ de uma música** (`UI.trackMenu`) não repete o que está à vista (1.9.1): o da música que está tocando, no player, não traz tocar, fila, playlist, curtir nem, em "Tocando agora", os detalhes, que são uma aba; e o de uma linha não oferece ir para o álbum ou o artista da própria página. "Adicionar à playlist" (`UI.playlistSub`) marca assim as que já têm a música, e escolher uma marcada tira de lá.
- **`UI.toast(texto, { key, action, run, ms })`:** no máximo 2 ao mesmo tempo, com ação opcional ("Permitir", "Desfazer"). Com `key`, um aviso novo do mesmo assunto toma o lugar do anterior (`playlist`, `fila`, `curtir`, `aleatorio`, `repetir`): numa série de ações parecidas só o último interessa, e a pilha cobriria os botões da lista. O tempo só conta com a janela à vista, e `keep` não deixa outro aviso tomar o lugar (1.9.12, seção 5.6). Os avisos ficam por cima das janelas: um botão que leva a outra tela usa `UI.leaveTo(rota)` (1.9.13), que fecha as janelas antes. Uma delas com algo por salvar pergunta, e a tela não muda. O lugar deles é todo do `css/app.css`, e a regra é não ficar na frente de um controle: com uma janela aberta (`.scrim`), no topo; com o Modo CD aberto, também, e com o rio dele aberto, embaixo; em "Tocando agora" (2.0.3), presos à beirada de baixo da capa ou, com uma aba no lugar dela, do painel, por uma âncora do CSS (`anchor-name: --np-say`). Num navegador sem âncoras (Chrome antes do 125, Safari antes do 26, Firefox antes do 147), ficam logo abaixo da fileira de cima. Um menu abre por cima deles, onde quer que estejam (2.0.3). `node tests/situacoes.mjs avisos` confere, em onze formas de tela, que nenhum botão deixa de receber o toque.

### 6.6 "A seguir" que se arruma (`js/ordem.js`, 1.9.11)

O mesmo código serve à fila da Clássica (ao lado e em "Tocando agora") e à lista "A seguir" do Modo CD. Cada linha tem `data-n`, o lugar da música em "A seguir" (0 é a próxima), e quem desenha a lista chama uma vez `V.ordem.bind(caixa, { on, paint, focus, has })`.

- **Mudar o lugar:** com o mouse, de qualquer ponto da linha; com o dedo, pela alça (`.grip`), porque o resto da linha rola a lista; com o teclado, Alt + ↑ ↓. A lista rola sozinha perto da borda. Esc, ou um toque que o sistema toma, desfaz o arrasto.
- **Tirar:** o × das que estão na fila, "Tirar de A seguir" no menu ⋯ das outras, ou Delete. "Limpar fila" tem "Desfazer".
- **Enquanto uma música está levantada** (`busy()`), ninguém redesenha a lista. Se a música que tocava acabar no meio do arrasto, os lugares descontam a que saiu; se a lista mudou de outro jeito, nada muda de lugar.
- **O foco** acompanha a música quando a mudança veio do teclado. Com o mouse ou o dedo, não.
- **O menu ⋯** (`UI.aheadMenu`) guarda qual é a música, e não só o lugar: `V.ordem.where(id, n)` acha onde ela está agora, se a lista andou com o menu aberto.

### 6.7 A capa que viaja (`js/viagem.js`, 2.3)

Do cartão até o alto da tela dele, do mini player até "Tocando agora", e de volta pelo mesmo caminho. As peças do movimento são as de `passagens.js` (15.11), num palco só da Clássica. A regra é a do Modo CD: **a tela troca primeiro, já na rolagem e com o foco dela, e o movimento vem por cima**.

- **Entre duas telas** (`leave`, que `go` e `step` chamam antes da troca). Ela procura a capa de onde se sai: a do cartão que a pessoa tocou (`from`, o elemento com `data-go`), a do cabeçalho, ao voltar (`back`), ou a do cartão da tela a que o Avançar leva (`ahead`). Sem uma dessas, devolve uma função vazia, e a troca é seca: é o caso de um menu, de uma aba e de um link no meio do texto.
- **A tela de antes não é copiada: sai do lugar.** `lift` tira de `#view` só as partes que se veem, prende cada uma onde estava e as põe numa camada por cima (`.air`, com `.was` dentro), sem toque, sem leitura e sem os ids: a tela nova pode ter uma parte com o mesmo nome. De uma grade com mais de 60 cartões, vão só as fileiras à vista. Levar a página inteira atrasava a tela nova numa coleção grande.
- **A função que `leave` devolve** roda com a tela nova pronta. A de antes some em 0,28 s, e uma cópia da capa vai de um lugar ao outro em 0,4 s (`fly`; 0,38 s na volta). A imagem do destino entra por cima dela assim que abre, e a troca de uma pela outra não se vê. A capa de verdade só aparece no fim. Os cantos ficam do mesmo tamanho durante o caminho.
- **Sem a capa à vista nas duas pontas** (30% dela, pelo menos), as telas só se misturam.
- **O que acaba com a viagem na hora:** rolar a tela nova, redesenhá-la (`refresh`) ou ir a outra. O redesenho que vem sozinho espera por ela (`V.viagem.busy`).
- **"Tocando agora"** (`rise` e `sink`): a capa leva 0,42 s, e a tela sobe 60 px por baixo dela, em 0,32 s. Ao fechar, `#np` já está fechado para o resto do app (`hidden`, o foco devolvido, `#app` solto): só continua à vista, inerte, enquanto desce (`.np.leaving`). Puxada com o dedo, ou coberta pelo Modo CD, a tela fecha sem a viagem (`closeNp(true)`).
- **Quanto custa.** Numa coleção de 606 álbuns, com o processador quatro vezes mais lento, o primeiro quadro da tela nova sai em 97 ms ao abrir um álbum (eram 78) e em 406 ms ao voltar (eram 420). Com movimento reduzido, ou a página escondida, nada disso corre.

## 7. Telas e seleções

| Tela | Conteúdo |
| --- | --- |
| Início | Saudação pela hora e os atalhos, em botões sem capa: Mix do dia (a partir de 12 músicas) e "Tocar tudo no aleatório"; no celular, também Curtidas e Retrospectiva, que no computador já estão na barra lateral. Depois, uma prateleira por tipo de coisa: Continue ouvindo (o que foi ouvido por último, cada cartão dizendo o que é), Novos na coleção, Mais tocados, Redescubra (a partir de 12 álbuns) e Seus artistas |
| Busca | Sem texto: "Navegue por gênero" e "Por década", em cartões com a conta de músicas (`genreTile`). A cor de um gênero ou de uma década é sempre `u.hueOf(nome)`, aqui, na página dele (`groupView`), e em "Continue ouvindo" (`UI.sourceCard`). Com texto: Melhor resultado, Músicas, Artistas e Álbuns |
| Biblioteca (celular) | Cinco botões com a conta de cada um (Curtidas, Álbuns, Artistas, Músicas) e Retrospectiva, e a lista "Suas playlists", que começa por "Nova playlist" |
| Álbuns / Artistas / Músicas | Grade ou lista com ordenação lembrada (`kv.sorts`). As ordens ficam em `SORTS` (`views.js`); no computador são chips lado a lado, no celular um botão que abre um menu (`UI.sortItems`) |
| Álbum, Artista, Playlist, Gênero, Década, Mix | Telas de detalhe com cabeçalho tingido pela capa. A de playlist tem também "Adicionar músicas" e "Editar playlist" (7.2) e, embaixo, as sugestões (7.3) |
| Retrospectiva | Escolha do período, tempo ouvido, números, mais ouvidas, artistas, destaques, álbuns favoritos e gráficos. Veja 7.1 |
| Equalizador (1.8) | Agora (a música atual, a curva dela, trocar, intensidade, últimas músicas), Curvas (busca, cartões das com nome ou das próprias, e onde cada uma toca) e Arquivo (colar, levar, editar, cópias, apagar). Sem nenhuma curva, um convite para colar ou criar. Veja a seção 19 |
| Ajustes | Nove linhas com o estado: Sua biblioteca (os números, o espaço usado, as músicas repetidas e as pastas vinculadas), Seus aparelhos, Equalizador (só no celular), Interface e Modo CD (a interface que abre, a cor da capa no destaque e os sons do aparelho), Reprodução (normalizar volume), Letras (a letra no player, a busca na internet e quantas músicas já têm letra), Fotos e rótulos de CD, Backup e dados (exportar, restaurar, as músicas de exemplo, o histórico de escuta e a biblioteca) e Aplicativo e sobre (instalar, só onde dá; "Ver atalhos", escondido no celular; a versão). No computador, a parte abre ao lado da lista |

- **`L.recentSources(n)`:** percorre o histórico e devolve as últimas origens distintas que ainda existem (álbum, artista, playlist, curtidas, mix...). `UI.sourceCard` desenha cada uma, com o tipo embaixo do nome ("Playlist · 23 músicas", "Álbum · Ana Lume").
- **Prateleiras** (`UI.shelf(título, cartões, "Mostrar tudo", classe)`): no computador, cabe sempre um número inteiro de capas, e as setas andam uma página exata, apagam nas pontas e somem quando cabe tudo; no celular, rolam com o dedo, de uma borda à outra da tela. Medidas em `docs/DESIGN.md`.
- **`L.dailyMix()`:** até 40 músicas sorteadas, no máximo 3 por artista. Muda uma vez por dia e é o mesmo o dia todo: cada música tira um número a partir do id dela e do dia (`drawn`, com `u.daySeed`), e a ordem é a dos números (2.0.1). Embaralhar a lista não servia: a ordem dela muda ao recarregar, e uma música nova mudaria o sorteio inteiro.
- **`L.rediscover()`:** álbuns não ouvidos nos últimos 30 dias, sorteados do mesmo jeito.

### 7.1 Retrospectiva

`V.retro.summarize(log, período)` faz todas as contas. É uma função pura, testada em `tests/retro.test.mjs`; `views.retrospectiva` só desenha.

- **Períodos** (`periods`, `bounds`): cada ano com músicas (o mais recente primeiro), `30d` (hoje e os 29 dias antes) e `all` (só com mais de um ano). O padrão é o ano corrente; em janeiro, o ano que acabou, se ele tiver músicas. Os dias usam o calendário local, imune ao horário de verão (`dayNum`).
- **Mesma música:** mesmo título e mesmo artista principal contam juntos, mesmo em arquivos diferentes (o mesmo título num disco ao vivo, por exemplo).
- **Artistas:** os mesmos nomes da biblioteca (`L.artistsOf`, seção 4.1). Quem saiu da biblioteca aparece com o nome guardado no registro (`ar`); registros de antes da 1.3 com "A; B" num nome só são separados com as mesmas regras.
- **Destaques:** maior sequência de dias seguidos (2 ou mais), música repetida no mesmo dia (3 ou mais vezes), descoberta (o artista mais ouvido do período, com 3 ou mais músicas, que nunca tinha tocado antes dele), o dia com mais músicas, e o gênero mais ouvido (só se pelo menos metade das músicas, e no mínimo 5, tiver gênero).
- **Mais ouvidas** (`retro:<período>`): a lista que toca e que vira playlist é a desenhada na tela (`UI.retroIds`). Assim cada linha toca a música que aparece nela, mesmo que o ranking tenha mudado depois (músicas tocando com a tela aberta).
- **Custo:** com 10 mil audições, uns 40 ms por período.

### 7.2 Montar uma playlist (`js/montar.js`, 1.7)

`V.montar.open(pid, aba)` abre a tela de montar: sem `pid`, uma playlist nova; `aba` é `'add'` (pôr músicas) ou `'list'` (ordem e o que sai). É um `UI.dialog` com desenho próprio, e não uma tela, para abrir também por cima do Modo CD. No computador, as duas partes ficam lado a lado; no celular, são duas abas.

- **Grava na hora.** Toda mudança passa por `change(fn)`: na primeira, a playlist é criada; antes de cada uma, a lista de antes vai para "Desfazer" (as 100 últimas; Ctrl + Z também serve). Fechar no meio não perde nada, e fechar sem ter escolhido nada não deixa uma playlist vazia para trás.
- **De onde tirar:** Sugestões, Recentes, Novas, Curtidas, Álbuns, Artistas e a busca (`L.search`). Tocar numa música põe ou tira; tocar num álbum ou artista abre as músicas dele, e o + leva todas.
- **Listas** (`Rows`): uma lista virtual própria, de linhas de 60 px dentro de um elemento que rola. Ao redesenhar, troca só as linhas que mudaram, para a capa não piscar e o foco não sair do lugar. `lift` leva uma linha pela alça, com o dedo ou o mouse: as outras abrem espaço e, perto da borda, a lista rola. Pelo teclado: setas, Enter, Delete, Alt + ↑ ↓ e espaço (ouvir um trecho).
- **As sugestões seguem a playlist:** depois de cada mudança, `tune` refaz só as que ainda não apareceram. As já vistas ficam onde estão, para nada fugir do dedo.
- **"Ouvir um trecho"** (`hear`): um `<audio>` à parte, a partir de 30% da música. O que tocava pausa e volta no fim; a fila não muda, e o trecho não conta como escuta.
- **Ao terminar**, uma playlist nova abre na tela dela ou, com o Modo CD na frente, no encarte dela (`V.fluxo.encarte.pick`).
- **Mudança vinda de fora** (outro aparelho, com a tela aberta): os eventos `playlists` e `library` redesenham; se a playlist foi excluída lá, a tela fecha. Uma música que sai da biblioteca, ou vira cópia de outra (4.4), sai também das sugestões e do álbum aberto; antes da 1.9.13, ficava uma linha vazia no lugar dela.

`UI.newPlaylist(ids, nome)` só abre esta tela quando não há músicas escolhidas. Com elas (o menu "Adicionar à playlist", um arrasto, "Salvar como playlist" na fila), falta só o nome, e um `promptDlg` basta. Toda mudança numa playlist feita fora daqui mostra um aviso com "Desfazer" (`addTo`, `removeMany`, `sortPlaylist`), que devolve o que saiu sem perder o que mudou depois (`putBack`).

### 7.3 Sugestões (`L.suggest(ids, { name, limit, skip, pid, seed })`)

Músicas da própria biblioteca que combinam com as de uma playlist. Sem internet e sem modelo: contas sobre o que está no aparelho. A nota de cada música soma:

| Parte | Peso |
| --- | --- |
| Artista em comum | até 3 (3 × raiz da fração da playlist com aquele artista) |
| Gênero em comum | até 2 (a mesma conta) |
| Década em comum | até 0,8 |
| Ouvida perto (até 3 posições e 40 min no histórico) ou junto em outra playlist | até 3 |
| O nome da playlist (`nameHint`: "Anos 90", um ano, um gênero, um artista daqui, uma palavra dos títulos) | até 4 com ela vazia, menos conforme cresce |
| Curtida, mais ouvida, recém-chegada, sorteio com semente | desempate (até 1,8 no total) |

- Quem tem algo a ver com a playlist vem antes de qualquer outra. Cada música escolhida desconta as seguintes do mesmo artista e do mesmo álbum, para não virar uma fileira só.
- Com a playlist vazia e um nome sem pista, vêm as mais ouvidas e as curtidas.
- A mesma semente (`seed`; o padrão é a do dia) dá as mesmas sugestões. "Mostrar outras" troca a semente e pula as já vistas (`skip`).
- Na tela da playlist (`V.montar.sugHTML`), as sugestões ficam na rota (`route.sug`): redesenhar a tela mostra as mesmas, e só as que entraram na playlist dão lugar a outras.
- **Custo:** uns 20 ms com 20 mil músicas.

## 8. Busca

`L.search(q)` devolve músicas, álbuns, artistas e, desde a 1.9.11, playlists (pelo nome):
1. Separa a busca em palavras normalizadas (sem acento, minúsculas). Uma música entra se o texto dela contém **todas** as palavras.
2. Ordena por quão bem o título casa: igual, começa com, contém. Desempata pelo número de plays. A nota de cada resultado é calculada uma vez só, antes de ordenar (com 20 mil músicas, buscar "a" leva uns 60 ms).
3. O "Melhor resultado" compara o primeiro artista, o primeiro álbum e a primeira música, com uma pequena vantagem para artista e depois álbum.

A busca roda enquanto a pessoa digita (120 ms depois da última tecla), sem servidor, percorrendo `L.text` inteiro. Quando a biblioteca muda, os resultados se refazem na hora; durante uma importação, só quando a pessoa para de interagir.

## 9. Backup

- Desde a 2.1.2, uma falha ao ler o diário cancela a exportação. A próxima tentativa volta ao banco. A restauração valida o formato das coleções de músicas e playlists antes das gravações, ignora contagens inválidas e só soma arquivos com ids distintos. Primeiro grava o lote de músicas e só então atualiza os objetos em memória. As demais partes são independentes. O campo `partial` sinaliza erro ao gravar playlists, diário, histórico ou imagens. As curvas mantêm o aviso próprio em `eq === null`.
- **`L.exportBackup()`:** JSON `{ app: 'trilha', version: 2, exported, tracks[], playlists[], history[], listens[], art[], eq }` (até a 1.2, `app: 'vitrola'`; na primeira publicação da 1.3, `'onda'`; os três são aceitos na volta). `tracks` leva id, caminho, tamanho, duração, `signature` quando disponível, título, artista, álbum, plays, `lastPlayed` e curtida, sem áudio. `listens` é o diário de escuta inteiro (a versão 1.0 lê o arquivo e ignora o campo). `art` (1.4) leva as fotos e capas da internet, só os endereços, e as voltas ao padrão; imagens escolhidas do computador ficam de fora, como o áudio. `eq` (1.8) é o texto das curvas do equalizador, inteiro; versões anteriores ignoram o campo.
- **`L.importBackup(text)`:** procura primeiro o resumo de conteúdo sem ambiguidade. Também procura pelo id, por caminho + tamanho ou, desde a 1.6.2, por nome do arquivo + tamanho, se só uma música daqui os tiver. Desde a 2.5.2, resumos divergentes impedem a associação. Quando falta um resumo, a conferência usa também os dados disponíveis, como título e duração. Em caso de conflito, o diário e a playlist guardam uma referência pendente para não apontar para outra música. A curtida e a playlist que voltam ficam com a data mais nova de todas (`likedAt`, `updated`; 1.9.10), mesmo que a última mudança tenha vindo de um aparelho com o relógio adiantado: senão, a sincronização desfaria o que o backup trouxe.
  - **Plays:** fica o maior valor entre o backup e a biblioteca.
  - **Curtidas:** só são acrescentadas, nunca removidas.
  - **Playlists:** entram com os ids traduzidos. Uma playlist com o mesmo id é substituída.
  - **Diário de escuta:** os registros novos entram, com os ids traduzidos; os repetidos ficam de fora. Um backup da 1.0, sem `listens`, usa o `history` como começo do diário.
  - **Fotos e capas:** uma escolha feita neste aparelho pela pessoa vale mais. As do backup entram sem a cópia guardada; depois de restaurar, `V.art.keepAll()` baixa as cópias para este aparelho.
  - **Curvas do equalizador** (`V.eq.restore`): num aparelho sem curvas, entra o texto inteiro; com curvas, junta como um texto colado (19.4): troca o que tem o mesmo nome e acrescenta o resto. Se não der para gravar, o resto do backup vale, e o aviso diz.
  - **Histórico:** só é restaurado se o atual estiver vazio, e **depois** do diário. Ao contrário, a primeira leitura do diário começaria pelo histórico restaurado (sem o tempo ouvido) e os registros exatos do backup ficariam de fora como repetidos.
- O arquivo é salvo por `V.plat.saveFile`. Num navegador, ele é um download pedido, e a página não fica sabendo se aconteceu (2.8.8): `V.plat.sure()` diz se "salvo" é certeza (o app de Android e o Claude). Sem ela, a tela pede para conferir nos downloads, e Ajustes mostra "Último backup pedido em" (`backupAsked`, e não `backupAt`). Se o lugar onde o app está aberto não permitir downloads, o app oferece copiar o texto.

## 10. Exemplos (`js/demo.js`)

- **Seis álbuns fictícios**, com artistas e músicas inventados.
- **Capas:** desenhadas em canvas (ondas, sol, órbita, lua, colinas, cidade) a partir de uma paleta de cada álbum.
- **Áudio:** sintetizado na hora com `OfflineAudioContext` a partir da semente e do BPM da faixa, e entregue como WAV. São no máximo duas ao mesmo tempo (1.9.11): pulando várias em seguida, as que ainda esperavam a vez nem começam. Antes, dezenas de "próxima" sem pausa derrubavam a página por falta de memória.
- **Letra:** "Manhã de Domingo" tem letra sincronizada original, para demonstrar a função.
- **Ciclo de vida:**
  - instalados só na primeira visita (`kv.demoDone`);
  - saem sozinhos quando entra a primeira música real;
  - voltam com "Ver músicas de exemplo", na tela da biblioteca vazia.

## 11. Plataforma (`js/platform.js`)

Tudo depende de `window.claude`. Fora da plataforma, cada recurso some sem erro. A tabela de recursos está no AGENTS.md. Detalhes:

- **Instalar como app** (app do Claude para computador): só aparece se `desktop.install.state()` disser `available` ou `installed`. Esse app tem a própria biblioteca, separada da do navegador. Não confundir com o app instalável da seção 13, que não depende do Claude.
- **Barra de menus:** precisa da permissão `menu-bar`, declarada no manifesto `<script type="application/json" id="claude-artifacts-manifest">` do `index.html`. O menu mostra a música atual com tocar, pausar, anterior, próxima e "Mostrar a Trilha". É atualizado no máximo a cada 800 ms. O ícone do Dock (`drawIcon`) e o da barra de menus (`trayIcon`) são desenhados em canvas com a onda do logo.
- **Recarga a quente:** quando a plataforma troca a versão da página, `hot.snapshot` guarda `{ route, q, np, fx }` (`fx`: o Modo CD estava aberto) e `hot.ready` devolve. Só é aplicado se a pessoa ainda não clicou em nada (`UI.touched`).

## 12. Segurança e privacidade

- Não há telemetria, e a fonte vem junto, em `fonts/`. O service worker só guarda e serve os arquivos do próprio app; as músicas e as imagens da internet nunca passam por ele. A pessoa escolhe quais recursos podem usar a rede.
  - a busca de letras, desligada até a pessoa ligar: saem só o título, o artista principal e a duração da música (seção 20);
  - a busca de fotos e capas, desligada até a pessoa ligar: saem só nomes de artistas, álbuns e músicas (seção 14);
  - a busca de rótulos de CD envia artista e álbum ao MusicBrainz e identificadores ao Cover Art Archive, com imagens servidas pelo Internet Archive, a quem os mesmos arquivos são pedidos se o Cover Art Archive não responder (seção 15). Começa desligada.
  - a conexão entre os aparelhos dela (seção 16): as músicas vão direto de um aparelho ao outro (WebRTC, cifrado pelo próprio navegador com DTLS), e os recados e convites passam pelos relays Nostr cifrados com AES-GCM, pela chave do par. Os relays veem só uma chave pública aleatória, a hora, o tamanho e o IP; os servidores STUN, o IP. Na rede de casa, num Android que pode exigir a permissão de rede local, a Trilha também tenta abrir conexões com alguns endereços vazios, só para saber se o sistema deixa (16.12): nenhum dado vai junto.
- **Scripts de fora:** a resposta JSONP do Deezer roda num iframe `sandbox="allow-scripts"`, sem `allow-same-origin`, longe do IndexedDB e do DOM do app; só os dados voltam, por `postMessage`, e cada campo é conferido. Endereço de imagem só entra se passar em `L.webOk`.
- **Texto dos arquivos:** sempre escapado (`esc`). Os nomes de playlist, as curvas e as regras também. O teste de ponta a ponta cobre um título com `<img onerror>`.
- **Capas:** viram `blob:` URLs de imagens redimensionadas em canvas; o arquivo original nunca é inserido como HTML. As cópias das imagens da internet seguem o mesmo caminho, depois de conferidos os primeiros bytes (JPEG, PNG ou WebP, até 8 MB).
- **Backup:** importado com validação de formato (`app` igual a `'trilha'`, `'onda'` ou `'vitrola'`) e conversão de tipos.
- **Pasta vinculada:** só pede leitura (`mode: 'read'`). O app nunca escreve nos arquivos.
- **O que chega de outro aparelho:** tudo passa por conferência antes de entrar (`cleanOp`, `cleanPl`, `cleanSrc`, `cleanEq`, `takeTrack`, `takeCover`): ids no formato do app, textos cortados, números finitos, imagens só JPEG, PNG ou WebP, e a música só entra com o tamanho exato. Um recado só é aceito se abrir com a chave do par e vier do aparelho pareado.

## 13. App instalável (`manifest.json`, `sw.js`, `js/pwa.js`)

Versão 1.2. O mesmo código vira app no Android, no iPhone, no Windows, no macOS e no Linux, sem loja e sem código nativo. O passo a passo para a pessoa está no README ("Instalar no celular e no Windows").

### 13.1 Quando liga

`js/pwa.js` calcula `V.pwa.usable`: verdadeiro só com `https` (ou `localhost` e `127.0.0.1`), na janela principal (fora de iframe) e sem `window.claude`. Por `file://` e dentro do artefato do Claude, nada desta seção acontece: sem service worker, sem seção na tela de Ajustes, sem `launchQueue`. O teste de ponta a ponta confere os dois casos.

### 13.2 Service worker (`sw.js`): rede primeiro, uma versão por página

- **Registro:** `navigator.serviceWorker.register('sw.js')` no `load` da página, para não disputar a rede com a abertura. O escopo é a pasta do app, por isso tudo funciona numa subpasta (`usuario.github.io/trilha/`).
- **Instalação:** guarda no cache `vitrola` (o nome antigo, mantido) todos os arquivos de `SHELL`, pedidos com `cache: 'reload'` (sem passar pelo cache HTTP), e chama `skipWaiting`. A ativação apaga os caches antigos da Trilha (nomes que começam com `vitrola` ou `trilha`, e só eles: no GitHub Pages, todos os sites de uma pessoa dividem o mesmo endereço e os mesmos caches) e chama `clients.claim`, então a página já fica controlada na primeira visita.
- **Cada pedido** `GET` do mesmo endereço (sem `Range`):
  1. vai para a rede com `cache: 'no-cache'` (`ask`): o navegador confere com o servidor em vez de usar o que guardou por conta própria. É sempre um pedido novo, com o mesmo endereço (`fetch(req.url, …)`), e nunca o da página (2.0.1): com o service worker dormindo, o Chrome adianta a abertura da página pelo cache dele e, a quem usa o pedido original, entrega essa resposta sem consultar o servidor. Quem abria o app logo depois de uma versão nova recebia o `index.html` anterior com os scripts novos. Uma resposta 200 renova a cópia guardada, menos a de um arquivo do app: esses só entram todos juntos, na instalação ou em `renew` (2.0.1). O navegador pode encerrar o service worker no meio e esquecer de onde vinha cada página, e um de cada vez misturaria versões;
  2. se a rede falhar, responder com erro ou não responder em `WAIT` (4 s), entra a cópia guardada;
  3. navegação sem cópia própria recebe o `index.html` guardado (sem internet, `./#retrospectiva` também abre).
- **Uma versão por página** (1.7.1). O GitHub Pages manda `Cache-Control: max-age=600`: por 10 minutos, o navegador pode usar cada arquivo sem perguntar. Até a 1.7, logo depois de uma versão nova, a página abria com o `index.html` novo e os scripts antigos, ou o contrário, e podia quebrar até a próxima abertura. Agora, a cada navegação (`open`):
  1. o `sw.js` compara o texto do `index.html` que veio da rede com o guardado. Igual: segue o caminho normal;
  2. se os textos diferem, `renew` baixa os arquivos de `SHELL`, com os scripts do `index.html` novo, em uma operação `addAll`. A página espera o que resta dos 4 s (até a 2.8.4, esperava até 20 s). Com sucesso, usa o pacote atualizado. Se faltar um arquivo, ou se ele não chegar a tempo, usa a cópia completa anterior. Na primeira transição de uma versão antiga, `boot` verifica a versão e os módulos necessários antes de abrir o banco e oferece recarregar em caso de incompatibilidade.
  3. sem resposta em 4 s, a página abre com a cópia guardada e fica marcada com o lugar dela: todos os arquivos dela vêm de lá, mesmo que a rede volte no meio. Uma página de erro do servidor vale como falta de resposta: ela não abre no lugar do app nem entra na cópia (2.0.1). Se alguém apagou a cópia, a abertura seguinte a refaz.
  - **Dois lugares** (2.8.5): `vitrola` e `vitrola-2` (`SLOTS`). `refresh` grava a versão nova sempre no que não está em uso, e só depois de todos os arquivos põe nele a marca `copia-inteira`, com um número maior que o do outro (`STAMP`). `current` escolhe o de número maior; um `vitrola` sem marca é o da 2.8.4 ou de antes. Assim, a versão nova que não chegou em 4 s continua chegando depois de a página abrir (`waitUntil`), sem tocar nos arquivos da página, e vale na abertura seguinte. Antes da marca, `refresh` confere que o `index.html` do servidor ainda é o mesmo e que o número dele é o do `js/util.js`: se outra versão saiu no meio, a cópia é descartada. Uma trava (`trilha-copia`) impede o `sw.js` em uso e um novo, que se instala, de gravarem ao mesmo tempo.
  - **Sem versão nova,** um arquivo do app que demora mais de 0,7 s (`QUICK`) sai da cópia: é o mesmo.
  - **Voltar a uma versão até a 2.8.4** é seguro: o `sw.js` de lá apaga `vitrola-2` ao assumir e enche `vitrola`.
  - As respostas entregues saem com `cache-control: no-cache` e sem `etag` nem `last-modified` (`asks`): assim a aba pergunta de novo ao recarregar, em vez de usar o que ficou na memória dela.
  - **Por isso o `<meta name="versao">` do `index.html` muda a cada versão:** sem diferença no texto, não há versão nova. O `tests/atualizacao.mjs` confere.
  - Vindo da 1.7 ou de antes, a primeira abertura ainda é a antiga (o `sw.js` de lá decide), e a segunda já é a 1.7.1.
- **Por que rede primeiro:** com internet, a versão nova aparece sozinha na próxima abertura. Sem internet, o app abre com os arquivos da última visita.
- **Pedidos de fora** (outro endereço) e o que não é `GET` passam direto, sem cópia.
- **Servidor que troca `/index.html` por `/`** (o Cloudflare Pages, por exemplo, troca `/about/index.html` por `/about/`): a primeira visita não passa pelo service worker, então o endereço do app ainda não tem cópia própria. Sem internet, entra a cópia do `index.html`, que veio de um redirecionamento e fica marcada assim no cache. O navegador recusa uma resposta redirecionada ao abrir uma página, e o app não abria (`net::ERR_FAILED`). Por isso `saved()` entrega essas cópias, nas navegações, como uma resposta nova com o mesmo conteúdo. O teste de ponta a ponta simula esse servidor, com o app numa subpasta (`/__redir/`).
- **A pergunta `rede-local`** (1.6.2): a página manda `{ t: 'rede-local', me }` (o endereço dela na rede, desde a 2.8.13) com uma porta de `MessageChannel`, e o `sw.js` responde por ela se o sistema deixa falar com a rede local (`lanState`, 16.12). Um service worker mais antigo não conhece a mensagem e não responde: quando o novo assume (`controllerchange`), a página pergunta de novo.
- **Lista `SHELL`:** todo arquivo do app. O teste de ponta a ponta compara a lista com `index.html`, `manifest.json`, `css/`, `js/`, `fonts/` e `icons/` e falha se faltar ou sobrar algo.

### 13.3 Manifesto (`manifest.json`)

- `start_url` e `scope` são `./`: valem para qualquer pasta onde o app estiver.
- **Sem `id`:** um `id` relativo seria resolvido contra a origem (`https://usuario.github.io/`), que é dividida por todos os sites do GitHub Pages da pessoa. Sem ele, a identidade do app é o próprio `start_url`, com a pasta.
- `display: standalone`, `background_color` e `theme_color` `#0b0b0c` (o fundo escuro, para a tela de abertura do Android não piscar em branco no tema escuro). No `index.html`, duas metas `theme-color` (clara `#ffffff` e escura `#0b0b0c`, por `prefers-color-scheme`) pintam a barra de título no Windows e a barra de status no Android.
- **Ícones:** 192 e 512 px em duas versões. `any` é o quadrado coral de cantos arredondados com a onda; `maskable` é coral até a borda, com a onda dentro da zona segura (o Android recorta em círculo ou "squircle"). Todos saem de `tools/icones.mjs`.
- **Atalhos** (`shortcuts`): Retrospectiva, Buscar e Curtidas, com endereços `./#tela`.
- **Abrir arquivos** (`file_handlers`): `.mp3`, `.flac`, `.m4a`, `.m4b`, `.aac`, `.ogg`, `.oga`, `.opus`, `.wav`, `.wave` e `.weba`. Ficam de fora `.mp4` e `.webm`, que costumam ser vídeo.
- `launch_handler: { client_mode: 'focus-existing' }`: com o app aberto, abrir uma música ou um atalho reaproveita a janela (senão haveria dois players tocando juntos). O que chega vai para o `launchQueue`.

### 13.4 Instalar (Ajustes → Aplicativo e sobre)

A seção `#desk-set` tem dois corpos: `#desk-body` (app do Claude, `platform.js`) e `#pwa-body` (`pwa.js`). Ela só aparece se um dos dois tiver conteúdo. `pwa.js` pinta `#pwa-body` no `settings-mounted` e de novo quando o estado muda:

| Situação | O que aparece |
| --- | --- |
| Rodando como app (`V.pwa.standalone()`, veja 13.7) | "Você está no app instalado", e no computador como usar o "Abrir com" |
| O navegador mandou `beforeinstallprompt` | "Instalar a Trilha" com o botão Instalar (`data-act="pwa-install"`). O evento é guardado com `preventDefault()` e o botão chama `prompt()` |
| Acabou de instalar (`appinstalled`) | Toast e "Trilha instalada" |
| iPhone ou iPad, no Safari | O caminho "Compartilhar → Adicionar à Tela de Início", a biblioteca à parte (2.2.2) e o aviso da tela bloqueada |
| Outros (Firefox de computador, já instalado, convite ainda não chegou) | Nada |

O Chrome só manda o `beforeinstallprompt` depois de algum uso da página; o menu do navegador oferece "Instalar" de qualquer jeito.

### 13.5 Músicas e atalhos vindos do sistema

- `V.pwa.start()` é chamado no fim do boot, com a biblioteca já aberta, e registra o consumidor do `launchQueue`. O que o sistema mandou antes disso espera na fila do navegador.
- **Arquivos** ("Abrir com → Trilha", ou arrastar para o ícone): `openFiles` passa os `File` por `UI.importFlow`, igual a "Escolher arquivos" (modo cópia, ou a pergunta se não couber), e toca as músicas na ordem em que vieram, com o contexto `songs`. Se a música já estava na biblioteca, só toca.
- **Atalho do ícone** com a janela já aberta: chega um `targetURL` com `#tela`; se for uma tela de `UI.TOP`, `UI.go` muda para ela. Com o app fechado, a janela já abre no endereço do atalho.
- **Link do QR** (`#parear=`) com a janela já aberta (2.0.1): também chega em `targetURL`, e vai para o endereço, de onde `aparelhos.js` o tira. Ao abrir o app pelo link, o mesmo código vem duas vezes, na página e na fila: `V.devices.hasCode()` e `V.devices.joining()` evitam perguntar de novo.
- **Tocar sem clique:** o Chrome deixa um app instalado tocar sozinho. Se o navegador recusar (`NotAllowedError`), a música fica carregada e pausada, sem erro.

### 13.6 Uma biblioteca por endereço

O IndexedDB é por origem. O app no endereço `https` não vê a biblioteca do artefato nem a do `file://`. No computador e no Android, o app instalado e a aba do navegador no mesmo endereço dividem a biblioteca; no iPhone, o app da Tela de Início tem a dele, e o app de `android/player` também (17.7). Para mudar de endereço: backup (curtidas, playlists, contagens e diário) e adicionar as músicas de novo, que são reconhecidas pelo caminho e pelo tamanho.

**No iPhone e no iPad, instalar vem antes de adicionar (2.2.2).** Quem adiciona na aba do Safari e instala depois encontra o app vazio. `V.pwa.homeFirst()` diz se é hora de explicar: iOS, numa aba do navegador e sem nenhuma música da pessoa (as de exemplo não contam). Aí, “Adicionar pasta” e “Escolher arquivos” abrem `V.pwa.askHome()`, com os três passos e dois botões:

- **“Vou instalar”** fecha a janela, e nada mais;
- **“Adicionar aqui”** abre a escolha dos arquivos. A pergunta não volta: nesta visita, pela resposta (`here`); depois, porque já há músicas na aba.

O Safari só abre a escolha dos arquivos dentro do toque da pessoa. A resposta do diálogo chega numa microtarefa desse mesmo toque: não ponha nenhuma espera entre ela e o `click()` do `<input>`.

Os aparelhos conectados seguem a mesma ideia (16.10). Pelo link do QR, “Conectar aparelhos?” avisa que as músicas ficariam só na aba. No app instalado, “Ler código” manda colar o link: nenhum link abre o app da Tela de Início, e o da câmera iria para o Safari, com a outra biblioteca.

### 13.7 Limites

- **iPhone e iPad:** aberto pela Tela de Início, o iOS pode pausar a música quando a tela bloqueia ou quando a pessoa troca de app; numa aba do Safari, a música continua. O defeito antigo do WebKit (bug 198277) foi corrigido no iOS 15.4, mas há relatos, no iOS 26, de a música seguinte não começar com a tela bloqueada (`docs/REFERENCIAS.md`). Nada disso foi conferido num iPhone de verdade. Ajustes e a janela que ensina a instalar avisam. Em troca, o Safari pode apagar os dados (IndexedDB incluído) de um site que passa 7 dias de uso do Safari sem ser aberto, e o app da Tela de Início conta os dias à parte. O app pede armazenamento persistente (`navigator.storage.persist()`) ao copiar músicas, mas o navegador decide se concede.
- **"Rodando como app"** (`V.pwa.standalone()`): só `display-mode: standalone` ou `window-controls-overlay`, ou `navigator.standalone` no iPhone. `fullscreen` fica de fora porque também vale para F11 numa aba comum.
- **"Abrir com" e atalhos do ícone:** Chrome e Edge de computador. No Android, o app abre pelo ícone, e as músicas entram por "Escolher arquivos".
- **Firefox de computador:** não instala apps da web.
- **Pasta vinculada no celular:** não há. O iPhone não tem o seletor de pastas do Chrome, e no Android a Trilha não o usa (2.1): as músicas são copiadas para o app.

### 13.8 Duas edições: a do dono e a dos amigos (2.2.3)

O mesmo app fica em dois endereços, cada um com a própria biblioteca (13.6):

| Edição | Endereço | De onde sai |
| --- | --- | --- |
| do dono | `https://halgazark.github.io/spotify-pessoal-minimalista/` | a `main` deste projeto, em uns 2 minutos |
| dos amigos | `https://ouvir-trilha.github.io/app/`, com a página de entrada em `/` | `tools/empacotar.py --site`, para o repositório `ouvir-trilha/ouvir-trilha.github.io`, só depois que a pessoa aprova |

- **Só o `index.html` é diferente.** `site_dos_amigos()`, em `tools/empacotar.py`, troca o `<link rel="canonical">` pelo endereço de lá e põe, na mesma altura, `<meta name="edicao" content="amigos">` e as metas do cartão do link, copiadas da página de entrada. Os outros arquivos vão iguais, byte por byte, e o grupo `pacote` de `tests/amigos.mjs` confere.
- **`js/util.js` lê os dois:** `V.site` (o endereço, com a barra no fim) e `V.amigos`. Não escreva o endereço em outro arquivo, nem o tire de `location`: por `file://`, dentro do artefato e num servidor local, a página não está no site, e os textos mandam justamente para ele.
- **Quem usa `V.site`:** os textos de `js/aparelhos.js` que mandam abrir pelo site, o link do convite de quem não está num endereço `https` (`CFG.site`, em `js/sync.js`) e a linha de ajuda do Sobre.
- **Quem usa `V.amigos`:** `V.art.keeps` (14.4) e a linha de ajuda em Ajustes → Aplicativo e sobre, que leva à página de entrada.
- **A página de entrada** (`amigos/index.html`) é um arquivo só, com o CSS e o script dentro, e não carrega nada do app além da fonte, dos ícones e do manifesto, que ela busca em `app/`. Com o manifesto, quem instala a partir dela ganha o ícone que abre em `/app/`.
- **O service worker só cuida de `/app/`.** Sem internet, o app instalado abre, e a página de entrada não.
- **As telas da página saem do próprio app,** com os álbuns de exemplo: `node tools/telas.mjs` refaz `amigos/img/`. Mudou o visual do app? Rode de novo.

## 14. Fotos e capas da internet (`js/artwork.js`)

Versão 1.4. Sem foto, cada artista aparece com a capa de um álbum dele. A busca, opcional, traz fotos de artistas e capas para álbuns sem capa nos arquivos. Resumo e regras em `docs/HISTORICO.md` ("Fotos e capas da internet"); fontes e limites em `docs/REFERENCIAS.md`.

### 14.1 Pedidos à API do Deezer
- **JSONP num iframe isolado.** A API não manda `Access-Control-Allow-Origin` (conferido em 21 de dezembro de 2026), então o navegador não deixa ler a resposta de um `fetch`, e ela vem como script (`&output=jsonp&callback=...`). Um iframe `sandbox="allow-scripts"` (sem `allow-same-origin`, com `srcdoc`) carrega esse script e devolve os dados por `postMessage`. O app só aceita mensagens desse iframe, com o número do pedido, e confere cada campo que usa.
- **Ritmo:** uma fila com um pedido a cada 250 ms (`GAP`) e no máximo 10 s cada um (`WAIT`). Pedidos da pessoa (o diálogo "Trocar foto…") passam na frente dos da busca automática. As respostas ficam guardadas na sessão, por endereço (até 400).
- **Erros:** código 800 é "nada encontrado"; código 4 é o limite de pedidos: espera 6 s e 12 s, e na terceira vez para a rodada (`'limite'`). Um pedido sem resposta também para: `'rede'` sem internet, `'fora'` com ela ligada. Nos três casos, tenta de novo em 2 minutos (`PAUSE`), e nos dois últimos também no evento `online`. Até a 1.9.12, qualquer pedido sem resposta contava como falta de internet e esperava só o `online`, que não vem se ela nunca caiu: a busca parava até o app abrir de novo.
- **Desligar no meio:** os pedidos da busca automática que ainda não saíram são cancelados, e a rodada para no pedido seguinte.
- **Músicas adicionadas no meio de uma rodada:** outra começa quando ela termina, só com o que falta (`late`, 1.9.13).

### 14.2 Busca automática (`run`)
- **Artistas sem foto** (só os que têm pelo menos uma música de verdade, não os exemplos): primeiro uma música do artista no Deezer cujo artista, ou um dos créditos da música, tenha o mesmo nome; depois um álbum com o mesmo nome de artista; até 4 pedidos de créditos por artista (`LIMIT`). Sem nenhuma confirmação, aceita o nome sozinho só se houver um único artista com ele e ele tiver pelo menos 4 letras.
- **Álbuns sem capa nos arquivos:** título e artista iguais (comparados sem acentos, maiúsculas e sufixos como "(Deluxe)"; um título que começa pelo outro também vale, com pelo menos 6 letras). Com um resultado só, é ele. Com vários (no Deezer, os discos "Tim Maia" de 1970 a 1973 aparecem como "Tim Maia 1973", "Tim Maia 1970"...), vale o álbum de uma música da pessoa, buscada pelo título; sem ela, o de título igual, e só então o primeiro.
- **Não achou:** grava `{ none: 1 }` e só procura de novo depois de 30 dias (`AGAIN`) ou em "Procurar de novo".
- **Progresso:** `#art-status` em Ajustes mostra "Procurando: N de M…" e o resultado.

### 14.3 Escolhas (`L.art`, em `js/library.js`)
- Cada escolha fica no `kv`, em `arte:r:<chave do artista>` ou `arte:a:<id do álbum>`, e passa por `L.cleanArt` ao entrar e ao carregar (formato no AGENTS.md, "Modelo de dados").
- `by: 'manual'` (escolha da pessoa) vale mais que tudo e continua valendo com a busca desligada. `by: 'auto'` só preenche o que falta e só aparece com a busca ligada (`L.artAuto`).
- **A busca nunca troca uma imagem que já existe.** Ela só procura para artistas sem foto e para álbuns sem capa nos arquivos (`todo`, em `artwork.js`), e "Procurar de novo" só repete os que ela não tinha achado.
- **Entre dois aparelhos** (`beats`, em `sync.js`, 1.7): a escolha da pessoa vence a da busca, seja qual for a mais nova, e a da busca vence o "não achou". Entre duas escolhas da pessoa, a mais nova. Entre duas achadas pela busca, a mais **antiga** (no empate, o endereço decide): quem chegou primeiro fica, nos dois aparelhos. Até a 1.6.2, valia só a mais nova: uma foto achada depois, pela busca do outro aparelho, tomava o lugar da que a pessoa tinha escolhido ou da que já aparecia.
- `L.applyArt()` põe as escolhas sobre os índices, no fim de cada `rebuild()` e a cada escolha:
  - álbum: `cover` é a capa escolhida pela pessoa, senão a dos arquivos (`cover0`), senão a achada na internet; `coverSet` diz se a pessoa escolheu;
  - artista: `cover` é a foto, senão a capa do álbum mais recente dele (`first`); `photo` diz se há foto; `cover0` é a reserva para quando a imagem da internet não carrega.
- Ids de capa que começam com `w` são imagens da internet ainda sem cópia no aparelho (`L.web`); para elas, `L.coverURL` devolve o endereço.

### 14.4 Cópias no aparelho (`keep`, `keepAll`)
- **Decisão:** a FAQ de desenvolvedores do Deezer diz que as imagens não podem ser guardadas. A primeira versão da busca seguia isso. A pessoa pediu para usar as imagens sem internet, e como o app é pessoal, a Trilha guarda uma cópia das escolhidas e das achadas pela busca. As cópias já guardadas saem com "Voltar ao padrão" ou ao apagar a biblioteca.
- **Na edição dos amigos (2.2.3), nenhuma cópia.** O motivo de guardar era o app ser pessoal, e lá ele não é. `V.art.keeps` fica `false`, `keep` sai sem baixar nada, e a imagem aparece pelo endereço do Deezer, só com internet. Os textos de Ajustes e de "Trocar foto…" acompanham. Entre aparelhos, as imagens da internet já passavam só como endereço (`applyArt`, em `sync.js`).
- **Download:** `fetch(endereço, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' })`, com tempo máximo. Funciona porque o servidor de imagens (`cdn-images.dzcdn.net`) responde com `Access-Control-Allow-Origin: *` (conferido em 21 de dezembro de 2026). Se isso mudar, as cópias falham e as imagens continuam aparecendo pelo endereço. Os primeiros bytes têm de ser de JPEG, PNG ou WebP, com até 8 MB. Álbum: a imagem de 1000 px; artista: a de 500 px.
- **Guardar:** `L.keepArt` → `L.coverFromBytes`, o mesmo caminho das capas dos arquivos (redimensiona em canvas para 360 e 960 px, tira a cor dominante e grava no store `covers`); o id da cópia vai para o campo `cover` da escolha.
- **Quando:** logo depois de uma escolha, 3 s depois de abrir o app, no evento `online` e em "Procurar de novo". Duas por vez (`KEEP_MAX`); três falhas seguidas pausam até a próxima dessas ocasiões.
- **Na tela:** com a cópia, a capa é um `blob:` como as outras. Sem ela, `UI.cover` usa o endereço, com `referrerpolicy="no-referrer"` e `data-fb` (a capa dos arquivos); um ouvinte de `error` troca para `data-fb` e, sem ela, para o desenho de capa vazia.

### 14.5 Dentro do artefato
`V.art.available` fica `false` dentro de um iframe ou com `window.claude`: o navegador do artefato bloqueia scripts e imagens de fora. A seção de Ajustes e o aviso da tela Artistas somem; "Trocar foto…" e "Trocar capa…" explicam o motivo e oferecem só uma imagem deste aparelho e, se houver escolha, a volta ao padrão.

## 15. Modo CD (`js/fluxo.js`, `js/encarte.js`, `js/rio.js`, `js/cd.js`, `js/passagens.js`, `js/ruidos.js`)

A interface alternativa abre em tela cheia sobre a Clássica. São dois lugares, **Coleção** (`encarte.js`) e **Tocando** (`fluxo.js`), e o que se abre dentro deles: um encarte, a letra inteira, "A seguir" (`rio.js`) e a janela Procurar. O desenho está em `docs/DESIGN.md`, e os motivos dele, na versão 2.0 de `docs/HISTORICO.md`.

### 15.1 Camadas e estados
- `#fx` (`z-index` 44) cobre a tela inteira, e `#app` fica `inert`. Menus, diálogos e avisos ficam em `#layer` e `#toasts`, fora do `#app`, e aparecem por cima. A tela cheia (`#np`, 40) e o Modo CD nunca ficam abertos juntos. A fila flutuante das telas médias (30) fica por baixo dos dois.
- **Uma grade só**, com os mesmos elementos em todas as telas. O que muda são as classes de `#fx`, e o CSS mostra, esconde e põe cada peça no lugar:

| Classe | O que está na tela |
| --- | --- |
| `folio` | a Coleção (com ou sem um encarte aberto). O aparelho vira o mini player, com o disco dentro |
| `inside` | um encarte aberto. É por ela que um teste sabe disso: `F.encarte.open` só diz que a Coleção está na tela com algum CD |
| `reading` | aba Letras do encarte. O mini player cede a linha do verso ao papel |
| `open` | "A seguir". Também com o mini player |
| `with-lyr` | há letra embaixo do título, em Tocando |
| `lyr-all` | a letra inteira |
| `quiet` | nada tocando |
| `idle` | descanso: os controles saíram de cena |
| `instant` | abriu junto com o app, sem a entrada |

- `V.fluxo.show(on, { instant, restore })` só mostra ou esconde. Ao esconder, devolve o foco a quem abriu (se ainda estiver na tela) ou ao botão de tocar.
- `V.fluxo.setLayout('fluxo' | 'classica')` grava `UI.settings.layout` e mostra ou esconde.
- `F.show` grava `sessionStorage['trilha:fluxo']` (`'1'` ou `'0'`). No boot, com a escolha `fluxo`, o Modo CD abre se a aba já estava com ele aberto, ou, na primeira carga da aba, se a âncora for vazia ou `#inicio`.
- **Destinos do CD.** Nos links do disco, `F.goTo` abre os encartes de álbuns, playlists, Curtidas e Mix do dia. Um artista filtra a estante. Na ausência de álbuns, a busca abre com o nome do artista. `UI.go` encaminha os outros destinos para as páginas compartilhadas.
- **Páginas compartilhadas (2.2).** Em **⋯ → Navegar**, `UI.go(v, { page: true })` abre diretamente a tela completa. `beginCdPage` guarda rota, histórico, índice, busca e rolagens da Clássica em `UI.cdPage`. A classe `cd-page` dá espaço a `#app` sem abas nem barra lateral. Ele deixa de ser inerte e `#fx` passa a ser inerte e invisível, ainda montado. `F.on` continua verdadeiro. `F.suspend` interrompe o desenho do disco e a barra assume o relógio do player.
- **Retorno.** Os links da página usam uma pilha própria sem alterar o endereço da Clássica. `UI.step(-1)` na primeira página e o botão **Voltar ao CD** chamam `UI.closeCdPage`. Ela devolve a pilha anterior, o foco e o relógio ao disco. O botão do Android e Esc respeitam menus, diálogos e seleções antes da página. O título do player abre Tocando e o botão de fila abre A seguir. A troca explícita de interface conserva a seleção e a página do encarte na sessão. Ao reabrir, `collect` valida o CD na biblioteca atual.
- **Voltar uma camada por vez** (`F.back()`: a seta do alto, Esc e o Voltar do Android): a letra inteira, "A seguir", o encarte. O encarte volta à estante, ou a Tocando, se foi de lá que ele abriu (`from`). De Tocando, depois de **Ouvir** ou de um toque no mini player, volta à Coleção (`offReturn`).
- `F.sleep()`: outra cópia da Trilha tomou a vez (seção 18). Interrompe o temporizador de descanso e libera a tela acesa.
- `V.fluxo.state()` → `{ on, visual, lyrics, whole, idle, awake, cards, open }`, para os testes.

### 15.2 A fileira do alto e o ⋯
- **Navegação.** `#fx-books` abre Coleção e `#fx-visual` abre Tocando. `F.visual('encarte' | 'tocando')` fecha o que está aberto por cima, marca a opção com `aria-pressed` e a guarda em `settings.visual`, gravada como `cd:encarte` ou `cd:tocando`. A inicialização lê `cd:pulso`, das versões 1.9.18 e 1.9.19, como `tocando`. A interface continua com a chave `fluxo` para preservar as escolhas existentes. Dentro de alguma coisa, `#fx-back` toma o lugar das duas abas; num encarte, com `#cd-pages` (Faixas e Letras) ao lado.
- **A ordem** (`#cd-sort`, 2.0.2) só está no alto da Coleção: o CSS a esconde fora de `folio` e com `inside` ou `open`. Com o timer contando, as três peças da direita não cabem ao lado das abas num celular estreito: até 399 px, abas e botões se juntam; abaixo de 360 px, a ordem sai do alto. `tests/fluxo.mjs` (`telas`) confere a fileira com o timer e com um nome de artista comprido.
- **O ⋯** começa com **Interface Clássica**, **Navegar** e **Adicionar músicas**. `F.encarte.menu`, `UI.trackMenu` e `F.rio.items` acrescentam as ações do CD, da faixa e da fila, respectivamente. O botão direto `#fx-classic` aparece quando há espaço. No celular, `.cd-mobile` abre o CD pelo mini player.
- **A troca de interface** mantém o mesmo lugar no menu mesmo quando há um atalho à vista. Adicionar à playlist aparece no menu da faixa apenas onde o botão + não cabe.

### 15.3 A Coleção (`js/encarte.js`)
- **O que é um CD.** `shelfOf('album')` são os álbuns que não são faixas avulsas. `shelfOf('playlist')` são as playlists, com as Curtidas e o Mix do dia na frente (`UI.mixtape`), quando têm alguma música. A ordem é uma cópia: `UI.setSort` salva `sorts.cdAlbums` e `sorts.cdPlaylists`, e mudar os CDs de lugar nunca reordena as faixas. `Artista e ano` usa o crédito do álbum, depois o ano crescente, com os desconhecidos no fim de cada artista. A contagem usa `L.playlistTracks`, para excluir arquivos que ainda não chegaram.
- **Trocar a ordem** (`sortMenu`, o mesmo menu no alto da estante e em Procurar, que desde a 2.1 não refaz o encarte aberto; `sortName` põe a ordem de agora no nome do botão). Na estante, `select(kind, null)` começa do primeiro CD da ordem nova: para `collect`, `null` é o primeiro que não seja Curtidas nem Mix do dia, que ficam antes dele e fora da ordem. Em Procurar, a lista recomeça, e a estante continua no CD em que estava. `collect` esconde o botão com menos de dois CDs para ordenar.
- **O lugar na estante.** `kind`, `only`, `index` e `page` (−1 na estante, 0 nas faixas, de 1 em diante nas letras). `last` guarda pelo id o CD de cada tipo, para a volta. A primeira entrada procura o CD que está tocando; depois disso, mudar de música não troca o CD nem o encarte em leitura.
- **O filtro** (`only`) aceita cada nome de `a.artists` ou o crédito `a.artist`. É temporário: acompanha a troca de interface na mesma sessão e sai quando perde o último resultado, ao escolher um CD de outro artista ou tocando na etiqueta `#cd-only` (`everything()`), que só aparece quando a estante não mostra todos os CDs. No meio do alto, `--beside` é o espaço que ela deixa de cada lado para as abas e os botões, maior com o timer ligado: o nome é cortado antes (2.0.2).
- **Só cinco caixas montadas** (`shelf`). Ao andar, os vizinhos passam ao centro sem ser refeitos, e o que vem depois só é preparado com ela parada (`ripen`, abaixo). Cada caixa é achada pelo CD dela (`data-cd`): quando a coleção muda por fora (uma capa que chega, músicas novas), ela continua no lugar, até na mão de quem a puxa, e só a capa troca (`dress`), já aberta, para não piscar (2.0.1). Uma caixa que acaba de chegar entra com a capa pintada (`loading="eager"` e `decoding="sync"`, 2.0.3): aberta sem pressa, como nas listas, ela ficava preta por até um segundo ao abrir a Coleção. Com ela parada, `open` já abre as capas dos próximos: a troca no meio do movimento não espera a imagem. A roda do mouse junta os passos pequenos de um touchpad até 90 px. O peteleco usa a velocidade do fim do gesto: acima de 0,35 px/ms, de um a seis CDs, contados do CD em que o gesto começou.
- **A estante anda** (2.1). `pos` é o ponto da estante no meio da tela, em CDs e com frações; `goal`, o CD aonde ela vai; `index`, o CD em destaque. O dedo leva `pos` direto (`grab` e o `pointermove`): uma caixa de lado é um CD, e depois da última há resistência. Solta, `glide(n, v)` a leva até `goal` com uma mola sem rebote, que começa com a velocidade do dedo ou, no meio de outro caminho, com a que ela já tinha. `follow` põe em destaque o CD mais perto; a menos de um e meio do fim, já o último, para uma tecla ou um toque valerem na hora.
  - **As poses são do CSS.** Cada caixa sai de três variáveis: `--n1` (0 a 1, do meio até o lado), `--n2` (dali para trás) e `--way` (o lado). Parada, elas vêm de `data-offset`. Andando (`#cd-body.gliding`), `lift()` lê uma vez as medidas do CSS (`--x1`, `--r1`, `--x2`, `--r2`, `--deep`), e `place()` faz as mesmas contas. No fim, `halt()` tira tudo, e nada se mexe porque os valores são iguais: mudou uma conta num lugar, mude no outro.
  - **Solta, a estante anda sem a página** (`travel`, 2.4). A mola tem fórmula: o caminho inteiro é calculado quando o dedo sai (`trip`), e cada peça recebe os quadros dela de uma vez (`cast`, animações com o id `estante`). Quem as move é o navegador, mesmo com a página ocupada em montar o próximo CD. A página só acorda quando um CD passa pelo meio (`turns`: troca o destaque, a ordem das caixas e a cor da camada apagada do fundo) e no fim (`halt`). Quem precisa saber onde ela está no meio do caminho pergunta a `here()`; quem a segura chama `drop()`. Uma caixa que chega no meio entra no mesmo relógio (`trip.start`).
  - **Na mão, só `transform`, `translate` e `opacity`** (`pose`, 2.4), escritos direto em peças que já são camadas: a caixa, a luz (`.cd-glare`), o véu (`.cd-shade`) e as duas cores do fundo (`.fx-glow`). Até a 2.3, cada quadro mudava variáveis herdadas, e a cor do fundo era uma variável de `#fx`: o navegador recalculava o estilo de tudo e pintava a tela inteira. **Não ponha numa variável do CSS o que muda a cada quadro.**
  - **A cor do fundo passa com o dedo** (`glow`, 2.4): uma camada para os lugares pares da estante e outra para os ímpares, com a opacidade do quanto falta para cada CD. Cada uma só troca de cor apagada.
  - **O que vem depois espera ela parar** (`ripen`, 2.4): 0,26 s depois, `print` desenha o rótulo do disco guardado (`V.rotulo.sleeve`) e o que ele precisa para girar (`V.cd.prepare`), em pedaços (`u.breathe`), e `open` abre as capas dos próximos. Quem encosta em **Ouvir** antes disso começa ali mesmo.
  - **De longe** (o trilho, um peteleco forte), as caixas entram com a capa pequena (`rush`), e as grandes esperam a estante parar. A mais de sete CDs, ela parte de perto do destino.
  - Se a coleção muda por fora com a estante em movimento, `shift` soma a diferença: o CD continua onde está, também na mão da pessoa.
  - Com movimento reduzido, ou com a página escondida, `glide` vai direto.
- **O trilho** (`#cd-rail`, 2.1) existe com 24 CDs ou mais (`MANY`). `wake` o mostra por 2,4 s, `notch` põe a letra ou o ano e o lugar, e `fit` põe `.tight` em `#fx-book` quando ele encostaria na etiqueta ou nos botões.
- **O nome inteiro** (`fit`). `F.wide(el, texto)` mede a largura do nome e a entrega ao CSS em `--w`, em vezes o corpo da letra. O CSS escolhe o maior corpo com que ele cabe na altura fixa, em uma, duas, três ou quatro linhas. Se uma palavra comprida ainda o fizer passar, `--fit` o diminui mais um pouco.
- **Ouvir** (`insert(e)`): toca o CD ou, se já é ele, continua de onde estava; vai para Tocando; e deixa Voltar levar de volta à estante. Se o CD já está no aparelho (`mine`), a tela só vai até ele (`enter`, 15.11). Se não, a caixa abre (`put`), e a música espera o disco assentar e ser lido (15.7).
- **O disco é um só** (2.4). Enquanto há um no aparelho, tocando ou em pausa, ele fica lá, e a caixa dele, na estante, está vazia: na Coleção e em "A seguir", é o mesmo elemento (`.fx-cd`) que gira no mini player. Quem o tira é outro CD. Até a 2.3, voltar à Coleção o guardava na caixa com a música ainda tocando, e a pessoa pediu que não: não devolva essa passagem.
- **A luz na caixa** (`.cd-glare`, 2.4; refeita na 2.5) é o reflexo de uma janela na tampa. A tampa é um espelho plano: quando ela vira um ângulo, o reflexo vira o dobro. Por isso ele vai para o mesmo lado da caixa, umas quatro tampas por CD, e com ela a um quarto do caminho já saiu pela borda. `lift` tira essa medida (`lens.slip`) da perspectiva da estante, e `place` dá o lugar do reflexo para cada lugar da caixa, no dedo ou sozinha: não há atraso nem inércia, porque a luz não tem peso. Com o dedo, a estante tem uma folga de 1,5 px (`drag.held`): sem ela, o tremor de um dedo parado faria a luz tremer quatro vezes mais.
  - **O desenho** (`pane`) é uma faixa de 5,04 tampas de largura, com margem de 0,12 em cada lado para o fim do movimento, feita uma vez, ponto a ponto, e copiada para cada caixa: a janela, com a borda nítida e a luz quase igual por dentro, que cai para baixo, e o quarto escuro em volta, que tira 7,5% da capa. É esse véu que deixa ver a luz numa capa branca. A faixa desliza por trás de um recorte do tamanho da tampa, só com `translate`. A tampa é a caixa toda, também a lombada (2.5.1): cortada na capa, a luz parecia impressa nela.
  - **Só tem a faixa quem vê a janela:** a caixa do meio e, andando, as que passam por ele (`lit`). O recorte numa caixa virada custa uma superfície a mais por quadro; em todas, a página gastava o dobro do tempo juntando camadas. As outras ficam só com o véu.
  - Na 2.4, a luz ia e voltava com a estante parada, e a pessoa reclamou (2.4.1): não ponha de volta uma luz que anda sem nada que a mova.
- **A caixa fica fechada na estante** (2.3). Até a 2.2.3, a ponta do disco saía dela, e puxá-la para a direita punha o CD para tocar. Isso saiu com a caixa que abre, e fazia parte da mudança que a pessoa escolheu: não o devolva. **Um toque na caixa do meio toca** (`tapBox`, 2.8.12, pedido dela): é o mesmo `insert` de **Ouvir**, e o encarte é só do botão dele. Com a estante ainda andando, o toque a para naquela caixa. As vizinhas (`data-book="choose"`) continuam só a vir para o meio; a do meio é `box`, e `mark` diz nela, para o leitor de tela, se o CD toca, se já está no aparelho ou se falta pôr músicas. O disco continua na caixa, escondido, já com o rótulo pronto para a cena.
- **Escolher de fora** (`F.encarte.pick(ctx, inside = true)`): leva a um CD (`'album:<id>'`, `'playlist:<id>'`, `'liked'` ou `'mix'`), com o encarte já aberto ou não. É por aqui que passam os links, o menu e uma playlist que acabou de nascer.

### 15.4 Procurar (`find`, em `js/encarte.js`)
- A aba Músicas consulta todos os IDs com `L.sorted` por título. A lista monta grupos de 50 e toca com a origem `songs`. A busca digitada continua usando a origem `search`. Uma coleção só com faixas avulsas oferece **Ver músicas** diretamente.
- `UI.dialog` com a classe `.cd-find`. Abre pelo 🔍, por / e por Ctrl + K, e por um artista sem CD. Com o campo vazio, `all()` mostra a coleção inteira, na ordem da estante, com as abas e a ordem; digitando, `search(q)` junta CDs, músicas (`L.search`), artistas e playlists. Cada palavra normalizada por `u.norm` precisa aparecer nos dados do CD.
- **Quem vem em cima.** O tipo do melhor resultado de `L.search` abre a lista, e é o que o Enter escolhe. Uma música achada só pelo artista, pelo álbum ou pelo ano ("ana 2025") fica depois do CD.
- **Cada resultado sabe o que faz** (`run`): um CD vai para o centro da estante (`pick(ctx, false)`), um artista a filtra e uma música toca, com os resultados como lista. As linhas são montadas de 50 em 50, conforme a rolagem; digitando, até quatro de cada tipo e "Ver mais".
- No celular, o foco começa no botão de fechar, para o teclado não subir sozinho, e a janela acompanha o `visualViewport` (`--vh`).

### 15.5 O encarte

- **Leitura (2.2.1).** Depois de validar a página, `draw` informa a `F.reading` se Letras está à vista. Na mudança de aba, só a legenda do mini player precisa de nova pintura. A classe `reading` zera `--sing` e desativa `#fx-verso` inclusive ao folhear outra faixa. `show(false)` limpa a classe ao sair da Coleção. A fila e o retorno ao encarte usam a página que ficou guardada.
- `turn(página)` vai a uma página e `booklet` a desenha. A consulta a `L.lyricsOf` confere a geração (`request`) antes de preencher o papel. Folhear não muda `P.ctx`: só a ação de ouvir pede a `UI.playCtx` a ordem real de reprodução. O índice é montado de 60 em 60 faixas e já abre na que toca. Quando a biblioteca muda, a página só é refeita (`refresh`) se algo do que ela mostra mudou (`printed`, 2.0.1), e `reading` devolve o ponto em que a pessoa estava. A busca da letra na internet continua opcional.
- **A letra impressa** (1.9.24). Quem sabe o verso cantado é `V.verso`; o encarte só pede para ser avisado, com `V.verso.watch({ paint, sync, lit })`. `sheet()` diz se a página aberta é a da música que toca e se a letra tem os tempos. Se for, `ink()` marca o verso com `.now` e rola o papel para ele ficar a um terço da altura. A página não anda enquanto a pessoa rola (4 s, `hold`), seleciona o texto ou lê um trecho longe do verso cantado. Tocar num verso (`data-book="verse"`) leva a música até ele. Com o mouse, arrastar sobre a letra seleciona o texto e não vira a página. Com a letra à vista, a tela não apaga.

### 15.6 O disco e a impressão
- **Material**. `tools/cd.mjs` gera `css/cd.webp` com Node e FFmpeg. A textura local, incluída em `SHELL`, dá a base ao CD na caixa, na prévia e no aparelho, também quando ele está no mini player. Do furo até a pista espelhada, a própria imagem é transparente (2.3), com o anel de empilhar e um risco de luz: por ali se vê o berço da caixa ou o eixo da bandeja, de 15 mm em 120. O eixo tem três presilhas claras, as mesmas da bandeja vazia (`.fx-art::after`), que viram um anel quando o disco gira (`.cd-optic::after`). Na Coleção, o disco só se vê quando a caixa abre: `gloss`, em `encarte.js`, abre a imagem junto com o rótulo do CD do meio, porque na primeira vez o brilho chegava depois do disco.
- **Fontes da impressão**. `V.rotulo.edition` e `playing` distinguem álbum, playlist e faixa solta. `js/tags.js` separa a foto da mídia, tipo 6 em APIC/PIC e PICTURE, da capa frontal, tipo 3. A faixa armazena o indicador booleano `discPicture`. Só se lê a imagem de um arquivo por álbum, sem solicitar permissões. Em bibliotecas anteriores e faixas recebidas sem indicador, tenta-se a primeira faixa sem informação. A escolha manual tem prioridade sobre a foto embutida, seguida da foto da busca opcional e da arte feita com a capa. Quem prefere a capa à foto do disco usa **Usar a capa**, no editor (`cover: true`). A playlist usa até quatro imagens locais. Sem imagem, a Trilha usa os metadados.
- **Enquadramento**. Com uma capa, `analyze` mede contraste de cor, luz e contornos em 40 × 40 amostras. `compose` compara até 220 enquadramentos e penaliza detalhes no centro, na borda ou embaixo das letras. Sem reconhecimento de rostos, o enquadramento pode precisar de ajuste. `print` recorta com dois círculos concêntricos e escreve com `fillText`. O título pode ocupar duas linhas. A tinta acompanha a cor da capa. Fotos da mídia entram encaixadas (abaixo) e sem texto por cima. A matriz tem o tamanho do disco na tela, em pontos de verdade, de 768 a 1080 (`side()`), e alimenta a caixa, com 384 × 384, e a bandeja. O cache em memória guarda até seis impressões.
- **A foto do disco no lugar** (`js/disco.js`, 1.9.24). As fotos trazem fundo em volta e quase nunca estão centradas: o fundo aparecia na borda do CD da Trilha, e o furo ficava fora do eixo. `V.disco.find` recebe os pixels de uma cópia de até 240 px e devolve o centro, o raio e onde a impressão começa em volta do furo (`hub`). Primeiro, uma procura grossa por todos os círculos grandes com o centro perto do meio, na metade do tamanho. Depois, em cada um de 120 raios, o ponto em que a cor mais muda perto da borda, e o círculo que passa por eles (mínimos quadrados, sem os pontos que fogem). Entre dois círculos nítidos com o mesmo centro, vale o de fora. Uma foto só do miolo, ou em que a borda não dá a volta, devolve `null`. `fit()`, em `js/rotulo.js`, põe essa borda na borda do CD. `sure` diz se a borda é nítida o bastante para encaixar também uma imagem que a pessoa escolheu. A conta leva algumas dezenas de milissegundos no computador e uns 250 ms com o processador quatro vezes mais lento, como num celular simples: o resultado fica guardado, em `discs` ou junto da foto, em `cd-web`.
- **Edição**. **Personalizar CD**, no ⋯ da Coleção, atua sobre o CD em destaque; no de Tocando, sobre a edição que toca. `cd-print:<tipo>:<id>` em `kv` guarda zoom, posição normalizada, opção de texto e eventual imagem local com até 1080 px. Cancelar descarta a prévia. Restaurar e salvar apaga a preferência, e salvar sem ter mudado nada não grava. **Usar a capa** e **Restaurar** dividem o mesmo lugar: o primeiro aparece quando o CD está com a foto do disco como ela chegou, e o segundo, quando a pessoa mudou alguma coisa. O evento `cd-print` atualiza as superfícies afetadas sem mudar o áudio.
- **Busca opcional** (`js/rotulo-web.js`, refeita na 1.9.24). `settings.webCD` começa desligado. A fila tem os álbuns reais que não têm foto no arquivo nem escolha da pessoa, dos mais ouvidos para os menos. O CD à vista na coleção passa na frente, e depois o que toca.
  1. **O grupo.** `locate` faz uma busca só para até 8 álbuns (`release-group`), com os nomes entre aspas. `choose` exige o mesmo título e o mesmo artista. `strip` tira do título o que fala da edição ("Deluxe Edition", "2011 Remaster", "Disc 2") e deixa o que muda o álbum ("Ao Vivo", "Taylor's Version"). Se sobra mais de um, decide o ano; sem ele, nenhum: um CD sem foto é melhor do que o CD errado. Nas coletâneas, o artista é o "Various Artists" do MusicBrainz.
  2. **As edições.** `find` pede de uma vez todas as oficiais do grupo, com a quantidade de fotos de cada uma. `rank` fica com até 6 que saíram em CD e têm fotos além da frente e do verso: nas outras, a do disco nunca aparece. Vêm primeiro as que têm mais fotos, o mesmo número de músicas, o mesmo título e o mesmo ano.
  3. **A foto.** `photos` lê a lista do Cover Art Archive e só aceita imagens aprovadas do tipo `Medium`, fora frente, verso, matriz e outras mídias da caixa. Um exemplar de biblioteca, com adesivo, ou o disco 2 no lugar do 1 (`weak`) só entram se nenhuma edição tiver coisa melhor. Pede 1200 px, com alternativa de 500 px, e só guarda a foto em que `js/disco.js` vê o CD inteiro.
  - **O serviço cheio.** O MusicBrainz responde 503 à maior parte dos pedidos, de todo mundo: o limite é do servidor inteiro, e não de quem pede. Medido em 27 de dezembro de 2026, passavam uns 15 a 20 de cada 100 pedidos de busca e 56 de cada 100 listas de edições. As recusas são avulsas, então `ask` insiste no mesmo pedido, um por vez, com 1,1 s entre eles e cada vez com mais calma, até 5 s. Só depois de 40 recusas seguidas a busca faz uma pausa, de 2 minutos na primeira vez e até 16. Ela volta sozinha, com a fila de onde estava.
  - **O que falha não segura o resto.** Um álbum sem resposta do arquivo de fotos vai para o fim da fila (`late`), e com três falhas fica para a próxima abertura. Com três álbuns seguidos sem resposta, é o arquivo que está fora, e a busca faz a pausa. O caminho normal, `coverartarchive.org`, leva ao Internet Archive; se a resposta não chega por ele, `archive` pede os mesmos arquivos em `archive.org/cors/mbid-<edição>/`.
  - **O que fica guardado.** `cd-web:<id>` tem a cópia, o lugar do disco nela, o id da edição e a data, ou a ausência, que vale por 30 dias. Falhas de conexão não contam como ausência. O que versões até a 1.9.23 gravaram (sem `v: 2`) é conferido: a foto continua se tiver um disco à vista, e a ausência é procurada de novo.
  - **Em Ajustes**, `statusText` mostra quantos álbuns já foram vistos e quantos rótulos apareceram. Parada, a busca diz por quê, quantos faltam e que continua sozinha. O botão é **Tentar agora** numa pausa, e **Procurar de novo** quando ela terminou (só ele revisita as ausências).
  - **Privacidade.** Os URLs HTTPS usam apenas ids validados, fora os nomes da primeira busca. Os pedidos omitem cookies e referência. Desligar aborta os pedidos e as esperas, mantém o cache local e oculta as fotos automáticas. Limpar a biblioteca remove as duas famílias de chaves. Nenhuma segue para a sincronização ou o backup JSON.
- **Alta rotação**. `expose` parte de uma cópia da impressão com 384 × 384 (a impressão inteira pesaria no celular) e trabalha em pedaços, para a tela andar no meio. O resultado fica guardado com a impressão (`WeakMap`): o CD que a estante preparou (`V.cd.prepare`) começa a girar sem conta nenhuma (2.4). `V.cd.exposure` calcula a média da tinta por raio, ponderada pela opacidade, em `.cd-trace`. A textura móvel `.cd-arc` soma 51 amostras distribuídas em 116°. `balance` limita a variação de luminosidade de cada arco em torno da média daquele raio. Um identificador por solicitação descarta resultados atrasados. Se o navegador bloquear a leitura do canvas, o rótulo permanece nítido e parado.

### 15.7 Tocando
- **Faixa atual**. O palco contém só o CD atual, o visor e os dados da faixa. `number()` atualiza a numeração no desenho e nos eventos `queue` e `mode`.
- **O visor** (`#fx-visor`, um botão desde a 2.1) troca o tempo que passou pelo que falta, e a escolha fica em `settings.left`. `say(kind)` troca o que ele diz, nos mesmos segmentos e sem mudar de tamanho (`.saying`, `data-say`): `off`, apagado, enquanto o disco vem; `le`, "Lendo"; e `total`, as faixas e os minutos do disco (`total()`, por 1,1 s). Vazio, a faixa e o tempo.
- **Os sete segmentos** (2.7). `digits` monta os algarismos uma vez e, depois, só troca a classe dos traços que acendem ou apagam; os apagados ficam à vista a 7,5%. `;` é o `:` apagado. O nome acessível do botão continua com a faixa e o tempo por extenso. `calendar` escreve até 15 faixas, na ordem do encarte (num disco maior, 11 em volta da atual), e no aleatório usa `ctx.past`.
- **A medida do visor** (2.7) sai de `--v`, um ponto do desenho dele, que só depende da janela. `--tuck` é o quanto ele cobre da borda de baixo do disco, e `--hang`, o resto, sai do espaço do disco (`--room`) e entra no vão até o título. `fluxo:telas` confere que ele não cobre o nome do artista no disco, não encosta no texto e que tudo cabe nele. Com o celular deitado ou muito baixo (até 640 px), a fileira das faixas não aparece.
- **A tampa** (`.cd-glass`, `lid`, 2.7) está na bandeja, fora do rotor, e só se move com `transform`. `stand` a deixa em pé, sem movimento, enquanto o disco vem da caixa; `shut(espera, então)` a fecha em 250 ms, com um quique de 1,7°, e chama `então` quando ela encosta: é aí que o disco começa a girar (`seating`). `open` a abre para a troca. No dedo, `lift` abre conforme o disco sai (só se o próximo é outro CD), e `nudge` a leva junto quando ele só cede. Um movimento novo começa do ângulo em que o anterior estava. Parada, ela não tem animação nem estilo. O `<i>` de dentro é o reflexo: a metade de cima é a janela das caixas da Coleção, e a de baixo, o clarão do acrílico em pé. Com movimento reduzido, a tampa está sempre fechada.
- **A troca do disco** (`exchange`, 2.1). Desde a 2.2.1, `paint({ opening: true })` mostra diretamente o disco atual ao voltar da Clássica. Sair para a Coleção no meio da troca encerra a animação pendente. Quando a música nova é de outro disco (`cd.same`) e Tocando está à vista, uma cópia do de antes sai pelo lado e o novo entra pelo outro quando a impressão dele fica pronta (`cd.label` devolve essa promessa) ou, no máximo, em 0,6 s. O lado vem do dedo ou do sentido da lista. Ele só gira depois de assentar (`seating`). `prime` deixa pronta, 2,5 s depois, a impressão do próximo disco. No mini player, só a impressão muda, quando a nova está pronta (`keep`); ao abrir o app, a capa pequena faz as vezes dela (`proof`).
- **A leitura** (2.3). Quando a pessoa tira da caixa um CD que não está no aparelho, `insert` pede a música com `wait` (`SCENE + F.LID + 2 * F.READ`, 2,56 s; 5.2). O som de antes cala no toque. A caixa abre e o disco assenta, com o visor apagado; a tampa desce (`F.LID`, 0,34 s, 2.7), e só então ele gira (`reading`), e o visor diz "Lendo" e, 0,62 s adiante, as faixas e os minutos (`F.seat`). A música entra do começo. Enquanto isso, o botão de tocar é um ▶ que pulsa, porque é isso que ele faz ali: põe a música na hora.
  - **Não esperam:** o CD que já está no aparelho, uma faixa escolhida no encarte ou em Procurar, a Clássica, o teclado (`e.detail` 0), o movimento reduzido e a página escondida.
  - **Um toque em qualquer lugar pula,** e não faz mais nada (um ouvinte de clique na captura). Num botão, ele faz o que o botão faz, e a música entra junto. O segundo toque de um toque duplo em **Ouvir** não conta. Sair de Tocando, abrir "A seguir" ou a letra inteira também pulam (`F.skip`).
- **O fim do CD** (2.3). `P.ending` diz se a tela mostra o fim desta lista: Tocando à vista, sem a letra inteira nem uma página por cima, e a lista é um álbum, uma playlist, as Curtidas ou o Mix do dia. Então o player para na última música (`P.over`, 5.1), e `finish()` faz o resto: o disco freia como numa pausa; 0,76 s depois, o tempo de ele parar, o visor passa a dizer quantas faixas e minutos o CD tem; `#fx-none` diz "O CD terminou. **Tocar de novo**" no lugar do verso; e `#fx-live` conta a quem não vê a tela.
  - ▶, ⏭ e **Tocar de novo** começam outra volta. ⏮ e a barra voltam na última faixa. Sair de Tocando deixa a primeira pronta, pausada.
  - Em qualquer outro lugar, a lista volta ao começo e o aviso de `play-end` diz que ela acabou, como antes.
- **Reprodução**. O laço do player chama `cd.frame` com o instante do quadro, `P.isPlaying()` e o tempo real da música. `startOf` soma as durações anteriores no disco, na ordem original. `rate` simula leitura a 1,22 m/s e aproxima o raio pelo tempo gravado, entre 25 e 58 mm em 74 minutos. `motor` integra o ângulo na partida e na escuta. Na pausa, a frenagem termina na próxima posição de leitura alcançável no mesmo sentido. A transformação afeta apenas `.cd-rotor`. O visor, a média radial e a bandeja ficam fixos. `freeze` interrompe o giro quando o CD está oculto, ao sair do modo ou com movimento reduzido. O motor visual não altera o áudio.
- **O giro constante é do navegador** (2.4). Só a partida e a frenagem são desenhadas quadro a quadro. Na velocidade de leitura, `frame` entrega o ângulo e a velocidade a uma animação sem fim (`giro`), muda o ritmo dela conforme a leitura chega à borda e devolve `false`: a página só acorda para o relógio e o verso, umas dez vezes por segundo, e o disco não engasga quando ela está ocupada. Ao pausar, o motor retoma daquele ponto (`from`). `rotor.style.transform` fica preenchido do começo ao fim: é por ele que um teste sabe que o disco gira.
- **A luz do disco** (`.cd-light`, 2.4) fica por cima da tinta: dois pares de leques, nos ângulos dos que o metal já traz em `cd.webp`. Num CD de verdade, eles apontam para o reflexo da lâmpada e não giram com ele. Enquanto ele toca, os dois e o metal balançam juntos 7° para cada lado, em 9 s (`cd-sway`), só com `transform`: até a 2.4.1, eram três peças fora de passo, como se houvesse três luzes. Quando o disco sai do lugar, no dedo ou numa passagem, o conjunto vira (`rotate`) para continuar apontando para a lâmpada: `V.passagens.lean(x, y)` dá o ângulo, com ela acima e um pouco à esquerda da bandeja. No mini player, ele fica virado 21°.
- **Cores:** `fieldColors(cor da capa)` gera as três cores do campo. `tint` as escreve na camada do fundo que está apagada (`.fx-field > b`), que acende por cima da outra em 1 s. Até a 2.3, eram variáveis de `#fx` com transição (`@property`): por 1,2 s a cada música, o estilo de tudo era refeito e a tela inteira, pintada, a cada quadro.
- **Título:** `titleSize` escolhe o tamanho pelo comprimento; cada palavra entra com um atraso de 60 ms, só com a classe `new`, que `paint` põe por 1,7 s quando a música muda (2.1). `F.wide` mede a largura dele, como no nome do CD (15.3); daí sai `--one`, o corpo com que ele cabe numa linha.
- **Arrastar o CD** desloca apenas o disco: um pouco, numa faixa do mesmo CD; junto com o dedo, se a música daquele lado é de outro (2.1). `P.peek(dir)` indica se existe destino na fila, sem revelar o título ou a capa. No limite da fila o movimento encontra resistência. Ao soltar depois de um deslocamento de 28% da largura ou um gesto rápido, a Trilha confere a fila novamente e chama `P.next()` ou `P.prev(true)`. O CD volta ao centro.
- **O palco é uma coluna no meio** (1.9.3): o disco, o título, o artista, a letra e a barra. `--art` (o disco) sai só da janela, com ou sem letra: é o que sobra da altura (`--room`) depois da barra (`--seek`), do texto (`--text`: o título, o artista e `--lines` linhas do verso) e do resto (`--rest`). `--up` é o disco que sobe até o alto, entre as abas e os botões; `--down`, o que fica embaixo deles; vale o maior, e `--drop` diz quanto ele desce (1.9.10). **Esses nomes são do `.fx`:** não os registre nem use em outro lugar. Só com o celular deitado o título e os botões vão para o lado do disco; a letra continua embaixo.
- **Letra** (`paintLyr`, seção 21): `#fx-lyr` mostra o verso atual embaixo do artista; no mini player, `#fx-verso`, numa linha. Tocar em qualquer um dos dois abre a letra inteira. "Esconder a letra", no ⋯, vale até o app fechar. Numa música sem letra, `#fx-none` toma o lugar do verso e leva à busca (`V.letras.ask`, 20.5); sem música, ele leva à Coleção ou a adicionar músicas.
- **Letra inteira** (`F.setWhole`): `#fx-all` toma o lugar do disco (`.lyr-all`), e o nome da música e do artista sobem para a fileira do alto. A seta, Esc e Voltar fecham.
  - **Uma música sem letra** (2.8.12) devolve a tela de baixo, e `whole` diz só que a pessoa a tinha aberta: quem pergunta se ela está **à vista** usa `sung()` (a classe `lyr-all`). Até a 2.8.11, o disco voltava parado, sem a troca de CD nem o fim dele. Em Tocando, a letra volta com a próxima que tiver; na Coleção, não, porque a pessoa já pode estar num encarte.
- **Descanso** (classe `idle`, 1.7): em Tocando, com a música andando e ninguém mexendo por 5 s (10 s no toque), ou com um toque no disco, saem a fileira do alto e os botões, e ficam o disco, o título, a letra e a barra; no toque, também os três botões do meio. É só `opacity`: nada muda de lugar nem de tamanho (1.9.3). Mexer o mouse, uma tecla ou um toque traz de volta. O toque que acorda não aperta o que estava escondido; usar o que ficou à vista não acorda. Não descansa na Coleção, com "A seguir", um diálogo ou um menu abertos, nem sozinho com a música pausada.
- **Mudanças grandes** (`F.flip(mudança, partes)`): mede antes e depois e anima a diferença só com `transform` (440 ms), sem refazer o layout a cada quadro. Se a mudança leva do mini player a Tocando, ou o contrário, quem anda é o próprio disco, com o nome e os botões (`ride`, 15.11). Com `prefers-reduced-motion`, troca direto.
- **Quem estava num controle que saiu da tela** continua no que ficou no lugar dele: `F.refocus(...seletores)` põe o foco no primeiro que estiver à vista.
- **Tela inteira de verdade** (`F.screen`, 1.7, só no computador): F ou o ⋯; sair do Modo CD sai dela.
- **Teclado do celular:** `fit()` acompanha o `visualViewport`, para nada ficar embaixo do teclado.

### 15.8 A barra segmentada (2.1.1)

- **Uma posição para duas apresentações.** Em `js/fluxo.js`, `u.pacer` usa `P.time()` e `P.duration()` ou, no arrasto, a posição provisória. `progress` limita a fração ao intervalo de 0 a 1 e devolve zero sem duração válida. A propriedade CSS `--at` de `#fx-seek` só muda quando o desenho avança pelo menos uma das 4.096 divisões. A busca usa a fração original. `.fx-segments` aplica uma máscara fixa ao preenchimento em `scaleX`. O traço do mini player usa a mesma fração.
- **Relógios.** O botão `#fx-visor` continua na bandeja e conserva `settings.left`. Ao abrir a letra inteira, `.lyr-all` revela `#fx-cur` à esquerda de `#fx-eq`. A duração em `#fx-dur` e o valor acessível da barra acompanham a faixa. No alto contraste, o fundo e o preenchimento usam as cores do sistema.
- **Compatibilidade.** A posição independe da decodificação do arquivo. O Modo CD deixou de preparar ou gravar ondas para a faixa atual e a seguinte. Nenhuma migração é necessária. Registros antigos `onda:<id>` em `kv` continuam saindo com a faixa ou com a biblioteca. A preparação do rótulo seguinte em `prime` permanece independente.
- **Passar o mouse** mostra o tempo daquele ponto e o verso cantado ali. **Arrastando,** a dica diz só o tempo: a letra, embaixo do título, já acompanha o dedo (1.9.3).
- **No toque**, o arrasto só vale de lado (1.8.1): se o dedo sair para cima ou para baixo antes disso (`dragAt`), a música fica onde está.
- **No mini player,** `.fx-seek` é uma linha fina, que o CSS enche com `--at`. Com o mouse, ela também leva a música a outro ponto. Com o dedo, só mostra (`pointer-events: none` com `hover: none`): o alvo dela tiraria a metade de baixo do verso, e um toque nele pularia a música.

### 15.9 "A seguir" (`js/rio.js`)
- O nome do arquivo é do desenho antigo: até a 1.9.24, uma fileira de cartões com oito abas corria embaixo do disco. Desde a 2.0, ele só tem a lista do que vem depois, e o resto foi para a Coleção e para Procurar.
- `F.ahead(foco)` abre (o botão `#fx-queue`, a tecla Q, e puxar 40 px para cima os botões de Tocando); `F.rio.back()` fecha (a seta, Esc, Voltar, e puxar 70 px para baixo no começo da lista). Ela toma o lugar da tela em que a pessoa estava, e fechar a devolve.
- A lista vem inteira de `P.upcoming(Infinity)`: primeiro a fila (`own` linhas, com ×), depois o resto do CD ou da lista (com ⋯). As linhas são montadas de 40 em 40 (`grow`). Arrumar é com `js/ordem.js` (6.6). `render()` refaz sem perder a rolagem nem o foco, e espera uma música levantada pousar.
- `F.rio` → `{ rise(on), back, items, reset, state }`. `#fx-from` diz de que CD ou lista a música veio e leva ao encarte dele.

### 15.10 Teclado
- O ouvinte geral (`app.js`) trata V (trocar e gravar), Esc (uma camada por vez), Q ("A seguir"), F (tela inteira), / e Ctrl + K (Procurar), A (pôr a música numa playlist). Nas páginas de Navegar, Alt + setas percorre o histórico dessas páginas e os atalhos de busca abrem o campo da página.
- **← →** passam os CDs na Coleção e viram as páginas do encarte, onde quer que esteja o foco, menos num campo, num controle deslizante ou com um menu ou diálogo aberto. Nas outras telas, avançam e voltam 5 segundos.
- Com a barra (`role="slider"`) selecionada, as setas mudam a posição em 5 s e PageUp/PageDown em 30 s. Home vai para o começo e End para o último meio segundo.
- "A seguir" e os resultados de Procurar andam com ↑ ↓; na lista, também Home e End, e Tab chega ao botão do canto da linha. Em Procurar, Enter escolhe o primeiro resultado; antes, a lista é refeita: digitando depressa, a da tela ainda é a da busca anterior.

### 15.11 As passagens (`js/passagens.js`, 2.1)
- **A tela troca primeiro, e o movimento vem por cima.** Quem chama mede de onde as peças saem, muda a tela de uma vez (classes, `hidden`, foco, Voltar) e só então anima, com `transform` e `opacity`, o caminho até o lugar em que cada peça já está. Por isso um toque no meio da passagem vale na tela nova, e nenhum estado depende de a animação acabar.
- **Um palco** (`stage(à vista)`, 2.3) guarda o que corre nele, as peças de cena e o que desfazer no fim. O do Modo CD está em `passagens.js`, e as funções dele saem direto em `V.passagens`; a Clássica tem o dela (6.7). O que começa num não encerra o que está no outro.
- **As peças:** `begin()` encerra a passagem de antes, sem corte (abaixo), e diz se esta pode correr (não com movimento reduzido, com a página escondida ou com o Modo CD fechado); `move(el, quadros, ms, { back, curve, delay })` anima, e `back` faz o mesmo caminho ao contrário, com a curva espelhada; `prop(el, casa)` põe uma cópia em cena, fora do toque, do foco e da leitura; `copy(el)` clona também o desenho dos `canvas`; `disc()` é uma cópia do disco como está, no meio de uma volta; `end(depois)` limpa tudo quando a última animação acaba; `after(fn)`, o que desfazer mesmo se outra passagem cortar esta; `later(fn, ms)`, um instante no meio dela, que não acontece se ela acabar antes; `busy()`, se há algo correndo.
- **Quem usa cada uma:** `encarte.js`, a capa que abre e fecha o encarte (`opening`, `closing`, `fold`), a caixa de onde o disco sai (`put`, `unbox`) e a estante que sai e chega (`gone`, `arrive`); `F.flip`, o aparelho que vira mini player e volta (`ride`); `setWhole`, o verso que sobe até a letra inteira (`sing`); e `exchange`, a troca de disco.
- **O aparelho e o mini player** (`ride`, 2.4). O disco, o nome e os botões estão nos dois lugares e são os mesmos elementos. `spots()` mede onde estão, antes e depois de a tela trocar, e `ride` os leva de um lugar ao outro em 0,5 s, sem cópia: o disco não para de girar. Ele vai num arco (`arc`), com a escala em proporção constante; do nome, quem casa é a primeira palavra, porque o resto se arruma de outro jeito em cada tela. A bandeja vazia (`.cd-tray`) e o cartão do mini player (`.fx-slab`) se apagam numa cópia. As medidas vêm antes de `begin()`: mudar de ideia no meio do caminho parte de onde o disco está. O visor e a tampa só aparecem com o disco quase na bandeja (2.8.10): antes, ele subia por baixo dos dois. Uma tela que muda sem passagem (`F.visual`) encerra a que corria.
- **A caixa que abre** (`put` e `unbox`, em `encarte.js`, 2.3) é a única passagem só de ida: quem volta é o disco, para o mini player. A da estante está fechada; `openable` monta por cima dela uma de três partes: a base com o berço, o disco deitado nele e a tampa, com a capa e a luz por fora e o encarte por dentro (o título e até 16 faixas). Em 0,98 s (`SCENE`): a tampa vira 152° pela lombada, em 0,44 s; aos 0,28 s (`LOOSE`), com ela já aberta, o disco solta do berço e vai para a bandeja num arco só, sem parar no meio; aos 0,5 s (`SHUT`), a caixa fecha e vai embora por baixo dele. O CD que estava no aparelho sai com o cartão do mini player. Os tempos ficam em `V.fluxo.encarte.tempos`, para os testes.
  - `--far` é a distância de quem olha. Com as abas logo acima, ela aumenta, para a tampa, em pé no meio da volta, não chegar até lá. O caminho do disco também para nas bordas da tela.
  - O disco é um só: ou está deitado na caixa, ou é o que voa. Quem voa é o de verdade, com o rótulo já pronto na caixa por cima, até o dele aparecer.
  - Passar os CDs, com o dedo, a roda ou as setas, ou trocar de estante encerra a cena.
  - O reflexo da caixa na mesa é um pedaço da própria capa, virado (`.cd-mirror`, 2.4). Até a 2.3 era `-webkit-box-reflect`, um filtro que o navegador refazia a cada quadro e que, no motor do Safari, saía sem transparência, por cima do nome e dos botões: não o devolva.
- **Uma passagem no meio de outra** (2.8.10). Até a 2.8.9, a de antes acabava na hora, e o que estava no ar sumia ou pulava. Agora:
  - **as cópias** da de antes seguem o caminho delas e se apagam em 0,15 s (`stop(true)`, o que `begin` faz). As que estavam na bandeja, que muda de lugar com a tela, ficam soltas no ponto em que estavam (`loose`);
  - **a troca de discos** (`exchange`) continua a de antes: o disco que ainda saía vai até o fim (`away`), o que entrava sai do ponto em que está, e o que nem apareceu não aparece. Se quem volta é o que ainda saía, ele volta dali;
  - **o encarte** aberto e fechado depressa recomeça no mesmo ponto do caminho, no outro sentido (`folded`, `when`, `seek`), e o verso que voava, de onde estava (`mid`, em `setWhole`);
  - **um toque para pular** a caixa que se abre corre o que falta em 0,22 s (`hurry`);
  - **o dedo no disco** que ainda chega conta como gesto, mas não o move nem fecha a tampa nele (`slide.held`).
- **A tela de antes se apaga** (`echo` e `away`, 2.8.10). O que não anda de uma tela para a outra sumia num quadro: a estante, o encarte, a lista, a letra, o visor e os controles. `F.flip` tira uma cópia da tela inteira antes da mudança, sem o que anda, e a apaga por cima da nova em 0,18 s. O que estava no meio de um movimento sai como estava. Mudanças dentro de outra (`flipping`) são uma só. `F.show(false)` faz o mesmo com a tela toda, em 0,28 s, por cima da Clássica, que já responde.
- **Trocar o que a Coleção mostra** (`renew`, em `encarte.js`, 2.8.11). Ver só um artista, voltar a todos, mudar a ordem, escolher um CD em Procurar e abrir o álbum da música que toca trocavam a estante num quadro. `renew(mudança)` tira a cópia da tela (`echo`, só com a parte da Coleção), faz a mudança e anima a diferença: o de antes se apaga em 0,18 s, a estante chega como ao vir de Tocando (`arrive`), e a cor do fundo passa de uma à outra em 0,32 s (`.cd-dim`, uma cópia de `.fx-glow`). Se o CD do meio é o mesmo, ele, o nome e as caixas que não mudaram de lugar ficam, e só as outras chegam; no celular, a etiqueta do artista empurra a estante 13 px, e ela desliza. Com a Coleção fora da tela, quem leva é `F.flip`, que também chama `arrive`.
- **Nenhum id se repete** (`veil`, 2.8.10). Uma cópia com partes que a tela nova também tem fica num shadow root fechado, com o mesmo CSS (montado uma vez, com o Modo CD já aberto). Ele só é montado com a cópia já na página (`hang`, que `prop` e `away` chamam): antes disso, o WebKit a mede sem o CSS até o quadro seguinte. Num navegador sem isso, ou com o app aberto de um arquivo, não há cópia da tela inteira: ela some como antes.
- **Virar a página** (`leafing`, 2.8.10). A folha de antes vira pela lombada, e a seguinte já está embaixo; para trás, a anterior volta por cima, em 0,42 s. Quem volta é uma cópia: a página de verdade já está no lugar, sem aparecer, e um segundo toque nos botões dela vale. Puxada com o dedo, ela vira de onde ele a deixou (`tug`). Com duas páginas, o encarte inteiro desliza até o lugar novo (`along`), porque a altura dele muda com o mini player.
- **O verso voa com a letra parada** (`V.verso.still`, 2.8.10): se ela passasse ao seguinte no meio do caminho, ele pousaria na linha errada. As legendas são registradas antes da letra inteira (`W.legenda`, `W.rolo`): a que ainda ocupava o lugar dela fazia o verso subir 160 px a mais e pular de volta.
- `tap(ms)` é o toque leve no celular: 8 ms para o CD que passa pelo meio da estante e para o disco que solta, 10 para a caixa que abre, 20 para o disco que assenta. Só quando foi o dedo que moveu a peça, nunca numa música que muda sozinha.

### 15.12 Os sons do aparelho (`js/ruidos.js`, 2.3)

A trava da caixa, o disco que solta e assenta, o motor, a lente, as teclas e o freio. São feitos na hora (`kit`), sem nenhum arquivo: cada batida é a soma de poucos tons que morrem depressa, o plástico, com um estalo de ruído, o contato.

- **Quem manda é a música.** `can()` é a única porta: a chave ligada (`settings.ruidos`), o Modo CD na frente e sem uma página por cima, a Trilha à vista, sem movimento reduzido, com volume, e **a música parada**: pausada, no fim do CD ou à espera da leitura. Quando ela começa, `hush` cala em 8 ms o que ainda soava. O volume dos sons é o dela.
- **Um contexto à parte.** O do equalizador (19.6) fica como está. Os sons têm um `AudioContext` próprio, que abre com a música já parada, dorme 1 s depois do último som e fecha ao desligar a chave. Com ela desligada, ele nem chega a existir.
- **As teclas** (`key(botão, ação)`: tocar, próxima e anterior passam por ela, em `app.js`). Com a música parada, o som vem 70 ms antes dela (`LEAD`). Se a saída de som não abre em 120 ms (`OPEN`), a música começa sem ele. Ao pausar, a música cala primeiro, e depois vêm a tecla e o freio. A saída já começa a abrir quando o dedo encosta na tecla.
- **Quando cada um toca:** `abre` e `solta`, com a caixa (`unbox`); `assenta`, quando o disco chega (`put`); `giro` e `laser`, na leitura (`F.seat`), e o giro dura o que falta para a primeira nota menos 0,2 s: se a cena atrasa num celular ocupado, ele é mais curto, e o que já não cabe não soa; `freia` e `laser`, no fim do CD (`finish`). Passar os CDs na Coleção não faz som: até a 2.8.1, as caixas se encostavam, e a pessoa pediu para tirar. Os da caixa contam do primeiro quadro da cena (`X.later`), que num celular ocupado demora.
- **O volume** (2.8.2) está no alto do arquivo: `ALL`, o de todos, e `MIX`, o que segura os que saltavam. Nos 100 ms mais fortes, com o peso K (o do ouvido, ITU-R BS.1770), `assenta` fica em -43, `giro`, `freia` e `abre` em -45, `tampa` em -46, `solta` e `laser` em -47 e `tecla` em -50. Uma música fica entre -12 e -25. Até a 2.8.1, iam de -27 a -40. Sem o limitador de antes: tão baixos, nem todos juntos estouram, e ele deixava o primeiro som mais fraco que os outros.

**A chave vem desligada** porque o maior risco não se resolve daqui: num Android, a página passa a ter duas saídas de som, e a segunda pode pausar a música, mudar o volume dela ou tirá-la da notificação. A especificação da Audio Session dá a um `AudioContext` o tipo "ambient", que se mistura aos outros sons, mas há um relato de um WebView do Android que tomou o som para si (`docs/REFERENCIAS.md`). **Para provar, num celular de verdade,** com a Trilha no Chrome e depois no app para Android:

1. ligue **Ajustes → Interface e Modo CD → Sons do aparelho**, ponha uma música para tocar e bloqueie a tela: anote o volume e o que a notificação mostra;
2. no Modo CD, ponha outro CD para tocar, pelo alto-falante e com um fone Bluetooth. Os sons acabam antes da primeira nota, e a música sai no volume de sempre;
3. pause e toque várias vezes, depressa e devagar. Ela volta sempre do mesmo ponto;
4. durante os sons e depois deles, a notificação e a tela bloqueada continuam com a música e com os botões;
5. repita com uma curva do equalizador em uso.

Se algo disso falhar, os sons saem do app: o estudo de que a mudança veio já dizia para deixá-los de fora se atrapalhassem. Se tudo passar, quem decide se a chave passa a vir ligada é a pessoa.

## 16. Aparelhos conectados (`js/sync.js`, `js/nostr.js`, `js/qr.js`, `js/aparelhos.js`)

Versão 1.5 (com a 1.6: o leitor de código no celular e a conexão direta em roteadores sem multicast, seção 16.11; e a 1.7: as novas tentativas sozinhas e o caminho entre dois roteadores da casa, 16.13). O celular com as mesmas músicas do computador e, nos dois, as mesmas curtidas, playlists, contagens, tocadas recentemente e Retrospectiva. Resumo, regras e limites em `docs/HISTORICO.md` ("Aparelhos conectados"); visual em `docs/DESIGN.md`; fontes em `docs/REFERENCIAS.md`.

### 16.1 Três caminhos

```
            relays Nostr (públicos, 4 ao mesmo tempo)
     ┌──────────────────────────────────────────────────┐
     │ 30078 (guardado): recado com o diário de saída     │  curtidas, escutas, playlists, curvas…
     │ 21088 (efêmero): hi, hold, offer, answer, bye      │  presença e convites da conexão
     └───────────▲──────────────────────────▲───────────┘
                 │ AES-GCM (chave do par)    │
          computador ◄═══════ WebRTC ═══════► celular      músicas, capas, letras e o estado completo
                        (STUN: Google, Cloudflare)
```

- **Recados** (`publishBox` / `onBox`): cada aparelho tem um evento substituível por par (tipo 30078, etiqueta `d` própria). O relay guarda só o último, e o outro aparelho o lê quando abrir, mesmo dias depois.
- **Avisos ao vivo** (`sendLive` / `onLive`): eventos efêmeros (21088), entregues a quem está conectado ao relay naquele momento e não guardados.
- **Conexão direta** (a sessão): um `RTCPeerConnection` com um canal de dados `trilha` (ordenado). Só existe com os dois abertos.

### 16.2 Cifra e chaves

- `seal(chave, objeto, ad)` → base64(iv de 12 bytes ‖ AES-GCM(1 byte de formato ‖ JSON)). O formato 1 é JSON comprimido (`deflate-raw`, quando passa de 200 bytes e o navegador tem `CompressionStream`); 0 é JSON puro. `ad` (dados associados) é o tipo: `'box'`, `'live'` ou `'parear'`. `open` devolve `null` para qualquer coisa que não abra.
- Pareamento: `q` (16 bytes, no QR) → `inviteChannel(q)`: chaves Nostr de `SHA-256('trilha:parear:' ‖ q)` e AES de `SHA-256('trilha:parear:aes:' ‖ q)`.
- Par: `k2 = SHA-256('trilha:par:' ‖ q ‖ nC ‖ nP)`, guardado em `sync:pares` (base64url). `pairKeys(k2)` dá as chaves Nostr (`'trilha:nostr:'`), a AES (`'trilha:aes:'`), o id do par (`'trilha:id:'`, 16 hexadecimais) e `d(aparelho)` (`'trilha:d:'` ‖ id do aparelho, 32 hexadecimais).
- Os dois aparelhos assinam os eventos com a mesma chave Nostr do par: para o relay, os recados dos dois são do mesmo autor. Cada aparelho pede ao relay só o recado com o `d` do outro.

### 16.3 Pareamento

```
computador (invite)                                       celular (join)
  q = 16 bytes aleatórios; QR do link #parear=q
  escuta o canal do convite (21088) ────────────────────── abre o link, tira #parear= do endereço,
                                                           pergunta "Conectar aparelhos?"
                                   ◄── join {id, name, nP} (a cada 3 s, até 2 min)
  aceita o primeiro nP; nC = 16 bytes;
  grava o par (regra 'tudo')
  welcome {id, name, nC} ──────────────────────────────►
                                                           k2 = SHA-256(q ‖ nC ‖ nP); grava o par
                                   ◄── ok (duas vezes)
  fecha o QR ("Pronto: conectado…")                        Ajustes → Seus aparelhos
```

- Mesmo aparelho (o `join` vem de `S.me.id`): o computador responde `self`, e o celular mostra o erro `self`.
- Erros de `join` (`err.code`): `invalido` (código estragado), `self`, `rede` (nenhum relay respondeu em 2 minutos), `tempo` (relays ligados, mas o computador não respondeu) e `cancelado`.
- `invite().cancel()` (o diálogo do QR fechou): o código para de valer; um par aceito que nunca deu sinal é desfeito.
- **Não há volta.** `mergeState` (16.7) junta as duas bibliotecas na primeira conexão, e `unpair` só para as trocas seguintes. Com o aparelho de outra pessoa, as curtidas, playlists e estatísticas dos dois ficam misturadas. Desde a 2.2.3, o convite e "Conectar aparelhos?" avisam (`MIX`, em `js/aparelhos.js`).
- `addPair`: se o mesmo aparelho já era um par (ou foi um par desfeito, em `sync:antigos`), as cópias que vieram dele passam para o par novo.

### 16.4 Diário de saída e recados

- **Operações** (`note`): `l { id, key, at, s, ti, ar, al, src }`, `lk { id, key, v, t }`, `pl { p: { id, name, created, updated, items: [[id, key]] } }`, `pd { id, t }`, `art { kind, key, v, t }`, `rm { ids: [[id, key]], t }`, `z { t }` e, na 1.8, `eq { i: [[chave, item]] }` (19.8). `key` é a `tkey` da música, para o outro achar o arquivo igual com outro id. A partir da 2.5.2, `bytes:` identifica o resumo do conteúdo. Para arquivos sem resumo, `faixa:` considera tamanho, nome, título, artistas, álbum e duração. A busca por outra chave exige uma correspondência única. Se o mesmo id apontar para dois resumos diferentes, `localId` separa os arquivos e `as` guarda o id que o par conhece. **Menos entre uma cópia e o arquivo de onde ela veio** (2.8.3): aí o resumo diferente quer dizer que o arquivo foi corrigido ou trocado lá, e a música continua uma só (`copyOf`). Quem recebeu a cópia avisa de qual par ela é, para o dono do arquivo a reconhecer pelo id: `f` em `l` e `lk`, o terceiro campo de cada item de `pl` e, no estado completo, o último campo de cada curtida, escuta e entrada do histórico. São campos a mais: uma versão anterior os ignora. Na conexão direta, `wanted` pede de novo a cópia que ficou velha (`stale`), junto das favoritas, e `swap` põe a nova no lugar dela, com a curtida, a contagem e a letra escolhida ali; o áudio, a ficha e a letra são gravados juntos, ou nada muda.
- `addLog` numera (`seq`), grava em `sync:o:<seq com 12 dígitos>` e agenda um recado para cada par. Acima de 5 mil operações, as mais antigas saem, e o par que ainda não as tinha fica com `pair.hole`: até onde faltou.
- **Playlist montada música por música** (1.7): cada `pl` leva a playlist inteira. As versões anteriores dela que ainda não saíram num recado viram `{ k: 'x' }` (nada a fazer, no mesmo lugar da numeração), para não encher o recado de cópias. A 1.6.2 ignora um tipo que não conhece.
- **Imagens:** só as escolhidas à mão viram operações. As achadas pela busca vão no estado completo, na conexão direta.
- **Recado** (`publishBox`): `{ v: 1, from, name, at, ack, from0, upto, seq, ops: [[seq, op]], lib, need, eq }`.
  - `from0..upto`: a faixa de operações que o recado cobre (`makeBox`), de `max(ack, hole) + 1` em diante. As que já saíram do registro ele confirmou, vieram dele mesmo (`skip`) ou caíram no buraco, e só nesse último caso `from0` passa do que ele tem. Antes da 2.0.1, a primeira que restava no registro fazia o papel, e com três aparelhos um deles pedia a comparação completa sem precisar. Um par numa versão anterior entende este recado: para ele, `from0` depois do que recebeu sempre quis dizer que falta algo.
  - `ack`: até onde este aparelho já aplicou as do par (`pair.got`).
  - `lib`: `libHash` das músicas que este aparelho oferece ao par (quantas e um hash dos ids). Diferente do `syncedLib` guardado lá, o outro aparelho sabe que há músicas novas.
  - `eq: 1` (1.8): este lado entende as curvas do equalizador. O `hi` leva o mesmo aviso.
  - Até 36 KB comprimido: senão, metade das operações, até caber. Uma mudança que sozinha já passa disso (uma playlist com milhares de músicas) vira buraco e espera a conexão direta, sem segurar as que vieram depois (2.0.1).
  - `created_at`: `max(agora, último + 1)`. Os relays guardam o evento de `created_at` maior; com dois recados no mesmo segundo, o segundo se perderia.
- **Ritmo** (`schedule(par, espera)`): nunca menos de 15 s depois do último recado. Nenhum relay aceitou: tenta de novo em 30 s. `pagehide` e página escondida: publica na hora, se há algo a mandar (`dirty`).
- **Receber** (`onBox`, uma de cada vez por par, em `rt.chain`): abre com a chave do par; ignora recado de outro aparelho ou mais velho que o último (`boxAt`); `ack` maior → `prune`; `from0 > got + 1` → `need` (faltou algo: na próxima conexão direta, compara tudo); aplica as operações acima de `got`; `finish`; confirma (agenda um recado em 10 s).

### 16.5 Avisos ao vivo e presença

- `hi { want, lib, re, go, name, net }`: ao ligar o primeiro relay, ao voltar para a página e a cada 2 minutos enquanto a página está ativa, mesmo oculta (1.9.8). Quem recebe um `hi` sem `re` responde com outro (`re: 1`), para os dois saberem que o outro está aberto (`rt.online`; "aberto agora" = sinal há menos de 3 minutos). `go: 1`: a pessoa pediu lá algo que precisa da conexão direta ("Sincronizar agora", "Receber de novo" ou outra escolha em "Trazer músicas de lá": `nudge`); quem recebe tenta na hora, mesmo logo depois de uma falha (`maybeSession(rt, want, asked)`).
- **Para explicar uma falha**, o `hi` leva também `ver` (a versão da Trilha, 1.6.1) e, desde a 1.6.2, `os` (o sistema, como "Android 17"), `lan` (a permissão de rede local daqui, `V.rede.report()`) e `last` (como a última conexão que não abriu terminou deste lado, até 15 minutos depois: o estado do ICE, as tentativas e quantos endereços procurou (`sought`, 1.9.9), sem endereço nenhum). Quem recebe confere cada campo (`cleanLast`). Vai um `hi` também quando a permissão muda (evento `rede`) e depois de uma sessão que não abriu.
- `fim: <sid>` (1.7): a tentativa que acabou de falhar lá. Quem ainda espera por ela larga também, com `'sem conexão direta'`. Sem isso, um dos dois só descobria até 35 s depois, e as novas tentativas se desencontravam.
- `show` (1.7): `'camera'`, `'microphone'` ou `''`, a permissão que falta para o navegador de lá mostrar o endereço dele na rede (`S.ui.canShow`, 16.11). Quando deixa de faltar, a falha guardada aqui já não explica nada e é esquecida, a não ser que o endereço de lá já aparecesse nela (1.9.9).
- `on` (1.9.9): `1` com a Trilha à vista lá, `0` fora da tela (outro app na frente, a tela apagada). Vai em todo `hi`, e um a mais sai na hora em que ela deixa a tela; a volta já manda o dela. Fica em `rt.peerOn` (`null` com uma versão anterior), e as telas leem em `S.list()`, no `front`: dizem "Aberto em segundo plano" e, numa falha, pedem para abrir a Trilha lá, em vez de culpar o Wi-Fi.
- `seek { to, sid }` (1.9.9): quem procura o outro na rede de casa (16.14) avisa que a tentativa `sid` vai demorar, e o outro espera por ela (`hunt`).
- `novo: 1` (1.6.2): a tentativa que estava em andamento foi abandonada lá. Quem recebe larga a dele, se ainda não abriu e se o aviso não é mais velho que a oferta dela, e as duas recomeçam (16.12).
- `net` (1.6): o tipo de rede deste aparelho (`navigator.connection.type`: `wifi`, `cellular`…; vazio onde o navegador não diz), guardado lá em `rt.peerNet` para explicar uma falha da conexão direta (16.11).
- `hold`: o outro tocou em "Parar". Encerra a sessão, se ainda houver, e não insiste por 30 minutos, a não ser que o outro peça (`want`). Não é falha: zera as esperas (`renew`, 16.6) e apaga um `lastFail` recente, porque a conexão direta costuma fechar ("canal fechado") antes de o aviso chegar.
- Ordem pelo `at` (relógio de quem mandou): um `hi` com `want` ou uma oferta mais novos que o último `hold` (`holdAt`) tiram a pausa (`heldAt = 0`); uma oferta mais velha é ignorada; um `hold` mais velho que o último pedido de lá (`wantAt`) chegou atrasado por outro relay e é ignorado.
- `offer { to, sid, sdp }` e `answer { to, sid, sdp }`: SDP com todos os candidatos de rede, depois de até 3 s juntando (`gathered`); sem envio aos poucos (trickle).
- **Avisos perdidos:** o relay só repassa um aviso ao vivo a quem está conectado naquela hora; nada fica guardado. Quem abre a conexão manda a oferta de novo a cada 4 s enquanto a resposta não chega (`signalingState === 'have-local-offer'`; a sessão desiste em 30 s). Quem responde guarda a resposta (`s.reply`) e a repete quando a mesma oferta (`sid`) chega de novo. Uma oferta com `sid` de uma conexão que já terminou aqui (`rt.ended`, as 20 últimas) ou com `at` mais velho que o da última aceita (`rt.offerAt`) é cópia atrasada: não abre nada, senão abriria uma conexão que ninguém espera e terminaria em falha.
- **Reconexão:** cada relay reconecta sozinho, com espera crescente (2 s, 4 s, 8 s… até 1 minuto). Ela só volta ao começo depois de uma conexão que durou 30 s (`since`, 2.0.1): um relay que aceita e derruba em seguida não é procurado a cada 2 segundos. A volta à tela (`visibilitychange`), a restauração da página (`pageshow` após `pagehide` ou `resume`) e a volta da internet (`online`) chamam `pool.wake()`: os relays fora do ar reconectam na hora, e a contagem das tentativas recomeça.
- `bye`: ao fechar a página; com `unpair: 1`, o outro desfaz o par também e conta à pessoa (`S.ui.left`: "O … se desconectou").
- **Desfazer o par** (`unpair`, 1.8.1): primeiro ele sai do ar aqui (`detach`: `rt.off`, a sessão acaba, e nada do que ainda vier dele entra) e some da tela e do banco. A despedida vai por último, e ninguém espera por ela: sem internet, ela leva 5 s para desistir. Até a 1.8, vinha antes de tudo: a tela ficava 5 s parada, e as músicas continuavam chegando enquanto isso. "Limpar tudo" usa o mesmo caminho para todos os pares (`S.reset`) e só segue quando o que já estava sendo gravado terminou; antes, as que chegavam durante a limpeza voltavam para a biblioteca limpa.
- Todo aviso leva `from`, `at` e um número aleatório `n`: fora de 5 minutos do relógio daqui, ou repetido, é ignorado.

### 16.6 A sessão (conexão direta)

`maybeSession(rt, peerWants, asked)` decide:

1. Precisa de relays ligados, do outro aberto agora e de nenhuma sessão em andamento.
2. Alguém quer (`wants`): `need`, `more`, músicas novas lá (`peerLib ≠ syncedLib`, com regra diferente de `'nada'`), uma imagem esperando a capa (`pendArt`), ou o outro pediu (`peerWants`, `peerNeed`). "Sincronizar agora" (`pair.manual`) vale como pedido e passa por cima das esperas.
3. Esperas: "Parar" aqui (`rt.paused`, até recarregar ou "Sincronizar agora"); "Parar" lá (30 minutos, até o outro pedir de novo); uma falha recente (`failWait`, abaixo), a não ser que a pessoa tenha pedido, aqui ou lá: `nudge` manda `go`, que vira `asked` lá.
4. O aparelho de id menor faz a oferta (`startSession`); o outro manda um `hi` com `want` e espera.

**Depois de uma falha** (`later`, 1.7), a Trilha tenta de novo sozinha, inclusive fora da tela desde a 1.9.8, em 5, 15, 30, 60 e, daí em diante, 120 s (`AGAIN`). Se alguma música passou, a contagem volta ao começo. Se o outro nem respondeu ao convite (`rt.absent`), ele deve ter saído: em vez de insistir, espera o próximo `hi` dele, que tenta na hora. `renew` esquece as falhas de antes quando a situação mudou: a pessoa pediu, o relay ou a página voltou, o outro reapareceu, uma sessão terminou. Até a 1.6.2, a espera era sempre de 60 s, e ninguém tentava de novo sozinho: a tentativa seguinte só vinha com um aviso do outro aparelho.

**A transferência fora da tela (1.9.8, e nos dois sentidos desde a 2.8.7)**. Quando o plano contém músicas, `plan` marca `pair.more` até concluir e pede proteção de armazenamento sem esperar a decisão do navegador. Ao reabrir, `wanted` volta a comparar os arquivos. A retomada é por música inteira. O arquivo incompleto volta a ser pedido. A conexão ainda depende dos dois aparelhos abertos. Uma pausa manual, a perda da vez para outra janela e a desconexão continuam valendo.

`updateReceiving` considera todos os pares e os dois sentidos (`downloading`, `uploading`). Só pede `wakeLock('screen')` com a página visível: quem recebe sempre, e quem manda se for celular ou tablet. Se a resposta chega depois que a última transferência terminou ou a janela sumiu, libera a tela. Com a ponte 2.2, avisa o serviço do Android também em segundo plano, com o sentido, quantas já foram e o total (só a 2.5 usa). Cada bloco mandado ou recebido, de música ou de capa, renova o serviço (`stillGoing`, no máximo a cada 20 s). Fora da tela, ele vale também enquanto os dois se conectam e comparam as listas (`meeting`): trocar de app logo depois de abrir não para o que ainda nem começou. Se a conexão cai no meio, `startGrace` o renova a cada minuto por até 10 minutos (`LULL`), o tempo das novas tentativas. O mesmo vale entre duas conversas, quando um dos dois ainda confere músicas novas (`moreSoon`, por até 3 minutos; 2.8.6). **Fora da tela, o Android só deixa manter o serviço, e não ligá-lo de novo:** por isso uma conexão trocada por outra não o solta, e a espera só acaba (`settled`) quando há músicas passando ou quando os dois planos dizem que não falta nenhuma. No 4G, em que as músicas esperam, ela continua; quando `connection.type` muda de volta, `reconnect` tenta na hora. Parar ou desconectar cancela essa espera.

**Android em segundo plano (2.8.4)**. Quando a página está oculta no Android, `next` pede uma faixa ou quatro capas por lote. O lote em curso termina normalmente. `progress` poupa os redesenhos de cada bloco e a volta à tela atualiza o andamento. O Chrome é congelado fora da tela, inclusive quando a Trilha está instalada (abaixo). Em Seus aparelhos, o navegador do Android na edição pessoal explica como passar pelo computador sem apagar a biblioteca de origem.

**O que para uma transferência fora da tela** (medido em 31 de dezembro de 2026, num Android 16 simulado e num Windows de verdade; `docs/HISTORICO.md`, 2.8.7):

| Onde | Sem música tocando | Com uma música da Trilha tocando |
| --- | --- | --- |
| Computador, janela minimizada | Não parou em 8 min, mandando e recebendo ao mesmo tempo | O mesmo |
| Chrome do Android (site, app instalado, APK 1.0.1) | Parou em 15 a 20 s, nos dois sentidos. O app inteiro congelou aos 47 s | Não parou em 5 e 6 min, nos dois sentidos, nem com a tela apagada |
| APK 2.0 (ponte 2.2) | Recebendo, a página congelou em 1 min no WebView 149 e em 5 no 133, com o serviço ligado; mandando, sem serviço até a 2.8.6, parou em 15 s | Não parou em 5 min |
| APK da ponte 2.5 | Não parou em 8 min recebendo nem em 6 min mandando, com outro app na frente, a tela apagada e a soneca profunda do Android | O mesmo |

Os 15 a 20 segundos são o corte da internet de um app fora da tela (Android 15 em diante); o congelamento é o dos apps em cache. Um serviço em primeiro plano escapa dos dois. O minuto da página é do Chromium (5 minutos nas versões até a 138). A volta à tela retoma a transferência em todos os casos.

Mensagens no canal (texto JSON; arquivos em binário):

| Mensagem | Quem manda | O que faz |
| --- | --- | --- |
| `hello { v, id, name, seq, lib }` | quem abriu a conexão, ao abrir o canal; o outro, ao receber o dele | confere o aparelho; quem recebe manda `state` e `man` |
| `big { kind, size, meta }` + pedaços | quem tem o dado | `kind`: `state` (`buildState`, comprimido), `man` (`manifest`: `[id, tkey, tamanho, capa]`), `cover` (miniatura + grande) ou `track` (o arquivo, com `rec`, `lyr`, `mime`, `bytes`) |
| `plan { n, bytes }` | quem vai receber | quantas músicas vai pedir: a barra de quem envia e o pedido de permissão das pastas |
| `covers { ids }` / `nocover { id }` | quem recebe / quem envia | capas que faltam, 40 por vez |
| `get { ids }` / `miss { id, why }` | quem recebe / quem envia | músicas, 3 por vez; `why`: `perm` (pasta sem permissão) ou `gone` |
| `wait` | quem está perguntando | a pessoa ainda escolhe "Quais músicas trazer?": não deixa a sessão expirar |
| `done { got }` | os dois | terminou de pedir; `got` confirma as operações |
| `bye` | quem viu os dois `done` | fecha |

- **Quem recebe a conexão só fala depois de ouvir** (1.6.2). No lado que recebe, o Chromium anuncia o canal como aberto (`SetStateToOpenWithoutEvent` e o evento `open`, em `rtc_peer_connection.cc`) sem conferir se a camada de baixo já pode mandar. Uma mensagem mandada nesse instante é recusada pelo WebRTC (`SctpDataChannel::SendImpl`: `state_ != kOpen`) e some, sem exceção na página. Até a 1.6.1, os dois mandavam o `hello` no `open`. Quando o de quem recebeu a conexão se perdia, o outro nunca mandava o estado, e os dois esperavam os 60 s sem nada no canal: "parou de responder" de um lado, "canal fechado" do outro, e mais 60 s até a tentativa seguinte. No laboratório, aconteceu em 2 de cerca de 420 sincronizações; depende de qual parte do navegador chega primeiro. Se algo chegou do outro lado, o canal daqui já manda: por isso a ordem.
- **Envio** (`pump`): um item por vez da fila `outQ`; pedaços de 64 KB lidos com `blob.slice`; acima de 4 MB no buffer do canal, espera `bufferedamountlow` (1 MB).
- **Tempo:** sem nada no canal por 60 s (30 s antes de abrir), a sessão acaba, salvo durante o recebimento em segundo plano. Nesse caso, `idleLimit` dá 180 s tanto ao destinatário oculto quanto ao remetente que recebeu o aviso `on: 0`. Ao voltar, `allowResume` dá até 15 s para os blocos pendentes, uma vez por intervalo sem dados. Na falha, a sessão acaba e o outro lado fica sabendo na hora (`fim`, 16.5). `connectionState === 'failed'` também acaba, a não ser durante uma procura (`s.net.hunt`, 16.14), quando a primeira verificação do outro que chegar ainda acorda a conexão. O motivo (`lost()`) depende de o canal ter aberto alguma vez (`s.net.opened`): "parou de responder" se abriu, "sem conexão direta" se nunca abriu. Antes da 1.6, quem abre a conexão dizia sempre "parou de responder", porque cria o canal antes de ele abrir.
- **Plano** (`plan`): espera o estado e o manifesto. Sem regra: se não há nada a trazer, a regra vira `'tudo'` sem perguntar; senão, `S.ui.ask` (só uma pergunta por par). Depois: `wanted(regra)` (sem o que está aqui pelo id ou pela `tkey` e sem `sync:excl`, menos os arquivos melhores que os daqui, 16.15; as curtidas lá e as das playlists vêm primeiro) → nada no 4G/5G, a não ser que os dois tenham se achado pelo roteador ou pelo cabo do próprio celular, sem passar pela operadora (`s.net.near`, 1.9.9) → só o que cabe em 95% do espaço livre (`V.store.free()`, que devolve `null` quando o navegador não diz a verdade: desde o Chrome 133, ele responde sempre "o usado mais 10 GB") → `navigator.storage.persist()` e Wake Lock.
- **Capas** (`plan`, 1.7): chegam todas antes das músicas. Até a música delas chegar, ninguém as usa: ficam em `s.held` (`L.held`), e nenhuma limpeza leva (2.3). O plano pede também as que faltam para músicas que já estão aqui (`s.fix`). `pair.bare` guarda quantas músicas vindas do par ficaram sem a capa na última comparação completa (o outro também não tem). Ao abrir, se há mais do que isso, `need` pede uma comparação inteira. É assim que as capas perdidas até a 1.6.2 voltam sozinhas: um par antigo começa com `bare = -1` e compara tudo uma vez.
- **Receber uma música** (`takeTrack`): `rec.id` no formato `t…`; ainda não existe aqui; tamanho igual a `bytes`; os campos de texto e número da música, um por um (`STR`, `NUM`), artistas refeitos com `L.creditsOf`; grava `media`, `lyrics` (se houver) e `tracks`; se a letra ou a música não couber, o áudio sai também. O que a busca de letras sabe da música (`lyrWeb`, 1.9) vem junto, se combinar com a letra que veio: assim o outro aparelho não a procura de novo. Os índices são refeitos no máximo a cada 2,5 s durante a recepção; as telas se redesenham com calma, como numa importação (`V.sync.receiving`).
- **Fim** (`endSession(s, ok, why)`): completa (`ok`, `myDone`, sem 4G, sem falta de espaço, de permissão ou de arquivo) → `syncedLib = hello.lib` e `more = false` (a não ser que um pedido tenha chegado no meio: `stale`). Terminou mas faltou algo → `more = true`. Terminou → `renew`. Falhou → `later` (a espera e a nova tentativa) e `lastFail { at, why, net }` (a tela mostra; `net` = `netSummary(s)` quando o canal nunca abriu, 16.11). O `sid` vai para `rt.ended`. "Parar" aqui ou lá (`parado`, `pausado lá`), convite trocado (`trocada`) e par desfeito (`fechado`) não são falhas. `path` guarda em `pair.via` como a última conexão abriu (o tipo de endereço de cada lado, quantas falhas vieram antes e se foi numa procura), para "Copiar detalhes". O navegador demora a contar qual par de endereços venceu, e uma comparação sem músicas novas acaba em 1 s: desde a 1.9.9, `path` pergunta até saber. Guarda também o endereço do outro na rede de casa em `pair.spot`, só neste aparelho: é o primeiro que a tentativa seguinte experimenta (16.14). Sempre agenda um recado (a confirmação) e chama `S.ui.done`; com o canal fechado no meio (`canal fechado`), espera 2 s antes: se o `hold` do outro chegou, a tela recebe `pausado lá`.
- **O que falha sem travar o resto** (1.7.1):
  - **Um arquivo ilegível** (movido, trocado, com defeito) é lido no começo e no fim antes de ser anunciado (`readable`) e vira um `miss`. Se falhar no meio de um envio, a sessão acaba, o arquivo entra em `broken`, e na conexão seguinte só ele fica de fora. Antes, um arquivo assim derrubava todas as conexões, e nenhuma música depois dele passava.
  - **O aparelho encheu** (`noRoom`): `V.store.isFull` reconhece a cota do site (`QuotaExceededError`) e, desde a 1.7.2, o disco cheio de verdade (`DataError`, "Failed to write blobs"), que é o caso comum num celular. As músicas que faltam não são pedidas, nem agora nem nas conexões seguintes (`rt.packed`), até a pessoa pedir ou abrir a Trilha de novo. Antes, a mesma música era baixada e perdida a cada tentativa.
  - **Nada mudou lá** (`rt.tried`): depois de uma sessão a que faltou algo sem remédio, o próximo `hi` com a mesma biblioteca não abre outra. Antes, a conversa inteira se repetia a cada 2 minutos.
- **Pedido no meio** (`wantMore`): "Receber de novo", outra regra em "Trazer músicas de lá" e a curtida ou a playlist com uma música que não está aqui (com a regra "curtidas"; a playlist, desde a 2.8.8) ligam `more`. Se a sessão em andamento já fez o plano, ela fica `stale`: completa, não apaga `more`, e outra sessão começa 1 s depois com o pedido novo.

### 16.7 Junção (`mergeState`, `applyOp`)

`mergeState(par, estado)`, na ordem:

1. As operações do par que ainda não tinham chegado (`ops`): remoções, "apagar histórico" e escolhas de imagem não estão no resto do estado.
2. `zera` maior → `clearUpTo`: o diário perde tudo até ali (`R.dropUpTo`; se o banco recusar, `retro:apagar` faz a abertura seguinte terminar, 2.8.8), o player esquece a audição que retomaria, e plays e "tocada por último" são refeitos a partir do que sobrou. Logo depois, `applyFiles` aprende quais ids de lá são da mesma música (16.15): o resto do estado fala das músicas por eles.
3. Tocadas recentemente (`hist`), unidas pelo momento e pela música.
4. O diário inteiro (`listens`) → `applyListens`: `R.upsert` diz o que é novo e o que cresceu; cada escuta nova soma um play.
5. Curtidas (`likedAt` maior), playlists apagadas (`pd`), playlists (`updated` maior), imagens (`beats`, 14.3). Uma escolha cuja imagem ainda não está aqui espera a capa em `pendArt`, e só entra se ainda valer quando a capa chegar.
6. Busca de fotos e capas, ou a de letras (1.9), ligada lá e nunca respondida aqui → liga aqui.
7. As curvas do equalizador (`eq`), juntadas de uma vez no fim (`mergeEq`, 19.8).
8. `finish`: grava as tocadas recentemente (até 300), refaz os índices, avisa as telas (`playlists`, `like`, `synced`) e repassa aos outros pares o que mudou (`forward`).

As mudanças vindas do par passam por `quiet()`: os eventos que elas disparam (`like`, `playlists`, `art-set`, `removed`) não viram operações de novo.

### 16.8 Relays (`js/nostr.js`)

- **Assinatura:** BIP-340 (Schnorr na secp256k1), com `BigInt` e coordenadas jacobianas; hashes marcados (`BIP0340/aux`, `/nonce`, `/challenge`) pelo `crypto.subtle`. A chave secreta vem de 32 bytes de semente (refaz o hash se cair fora de 1..n−1).
- **Evento:** `id = SHA-256(JSON.stringify([0, pubkey, created_at, kind, tags, content]))` (NIP-01).
- **`pool(urls, { key, onEvent, onStatus, onEose })`:**
  - uma conexão WebSocket por relay; reconecta com espera crescente (2 s, 4 s… até 60 s, mais até 1 s ao acaso);
  - `sub(id, filtros)` pede os eventos a todos os relays; na reconexão, pede de novo com `since` = o último evento visto menos 2 minutos;
  - eventos repetidos (o mesmo id de relays diferentes) chegam uma vez só (os últimos 2 mil ids);
  - `publish(evento, prazo)` resolve com `{ ok, oks, fails }` quando um relay aceita (`OK` verdadeiro), todos respondem ou o prazo acaba. Relay fora do ar: até 50 eventos esperam a reconexão; os efêmeros valem por 1 minuto;
  - `AUTH` (NIP-42): responde ao desafio com um evento 22242 assinado pela chave do par; um pedido de eventos (`REQ`) recusado com `auth-required` é refeito 1,5 s depois.

### 16.9 QR code (`js/qr.js`)

- Modo byte (UTF-8), versões 1 a 40, níveis L, M, Q e H. A menor versão em que o texto cabe; Reed-Solomon em GF(256) com o polinômio 0x11D; blocos intercalados; formato e versão por BCH.
- Máscara: as 8 são testadas e fica a de menor pontuação pelas quatro regras de penalidade da norma.
- `svg`: um caminho só, um retângulo por sequência de módulos escuros, margem de 4 módulos, fundo branco nos dois temas. O link de pareamento (`https://…/#parear=` + 22 caracteres) dá a versão 6, nível M: 49 módulos com a margem, desenhados com 5 px cada (`--qr`).

### 16.10 Telas (`js/aparelhos.js`)

- **Ajustes → Seus aparelhos** (`section`):
  - sem par: no computador, a explicação e "Conectar outro aparelho"; no celular, a nota "Comece pelo computador" e "Mostrar código daqui". O botão tem esse nome com ou sem aparelho conectado (2.0.3): a nota do outro aparelho manda tocar nele, e até a 2.0.1 ele se chamava "Conectar um celular" só na primeira vez;
  - no celular e no tablet (`coarse`: tela de toque), o botão principal é "Ler código" (`scan`), com "Mostrar código daqui" ao lado; a nota sem par diz para começar pelo computador e tocar em "Ler código";
  - com par: um cartão por aparelho (`row`), com o estado (`statusText`: esperando a escolha, recebendo, enviando, conectando direto, pausado aqui ou lá, aberto agora ou em segundo plano, servidores sem resposta, visto há…, mais "sincronizado há…"), quantas músicas vieram de lá (`fromText`), os avisos (`warnText`: sem conexão direta, com o motivo de `failText`, 16.11; 4G, espaço, permissão), os botões que resolvem a falha (`fixHtml`: "Permitir no Android", "Permitir a câmera" ou "Permitir o microfone", "O que fazer" e "Copiar detalhes", em `[data-dev-f]`), "Trazer músicas de lá" (Todas, Curtidas e playlists, Nenhuma), "Sincronizar agora", que vira "Parar" enquanto as músicas passam (`goAct`, 1.7), e "Desconectar"; embaixo, "Conectar outro aparelho";
  - "Receber de novo", quando há cópias apagadas aqui.
- **"O que fazer"** (`help`, `helpSteps`, 1.9.9), com os motivos `isolado`, `nomes` e `roteadores`: um diálogo com até cinco passos, só os que valem para aquele par e naquele aparelho, do mais simples ao que não depende do roteador. A Trilha na tela do celular; os dois no mesmo roteador, sem rede de convidados nem VPN; desligar e ligar o Wi-Fi do celular; deixar o navegador mostrar o endereço do computador (o botão, um fone com microfone ou a permissão dada à mão, 16.11); e o cabo USB, com a ancoragem ligada. "Tentar agora" chama `syncNow`.
- **Redesenho** (`repaint`, só com Ajustes aberto): o motor avisa por `sync` (agrupado em 80 ms) e pelo gancho `progress` (no máximo 4 vezes por segundo, `tick`); também a cada 30 s ("visto há 5 min") e quando a internet cai ou volta. A seção só é refeita quando muda a estrutura (`sig`: os pares, a disponibilidade, as cópias apagadas), devolvendo o foco ao mesmo botão; o resto (estado, barra, regra) muda no lugar, e os botões da falha só quando muda o que eles oferecem (`fixKey`).
- **Andamento entre aparelhos (2.2.1).** `S.ui.progress` agrupa as atualizações em no máximo quatro por segundo. `paintTransfer` mantém o mesmo par enquanto estiver ativo. A porcentagem vem dos bytes ou, sem esse total, da contagem de faixas. `#sync-progress` fica no cabeçalho, oculto em Ajustes. Nos dois players a classe `transferring` desenha o anel no ⋯ e `progressItems()` acrescenta a opção no menu. `progress()` abre um `UI.dialog` que acompanha o par até o fim. Fechar devolve o foco. Parar verifica o ID antes de chamar `stop`. As importações locais continuam com `#task` e `cancel-import`.
- **Enquanto tenta de novo** (1.7), o cartão continua mostrando o motivo e os botões da última falha: as tentativas vêm uma atrás da outra, e o que fazer não pode sumir a cada uma.
- **Diálogos:** o do QR (`invite`: "Conectar outro aparelho"), com "Copiar link" e o estado ("Esperando o outro aparelho…", "Aparelho encontrado…", "Os servidores de conexão não respondem…" depois de 8 s sem nenhum relay); "Ler código" (`scan`, abaixo); "Conectar aparelhos?" e "Conectando…" (`join`; `join(código, true)`, vindo do leitor, não pergunta: a pessoa acabou de apontar a câmera para o código; numa aba do iPhone ainda sem músicas, avisa que elas ficariam só ali, 13.6); "Quais músicas trazer?" (`askRule`); os erros do `join` (`JOIN_ERR`); "Detalhes da conexão" (`copyDetails`, quando a área de transferência não aceita).
- **Ler código** (`scan`, 1.6): o vídeo da câmera traseira (`getUserMedia({ video: { facingMode: 'environment' } })`) num quadrado (`.scan`, com a moldura `.scan-frame`) e o leitor de QR do próprio navegador (`BarcodeDetector`, formato `qr_code`; o Chrome do Android tem), procurando a cada 180 ms. `codeOf(texto)` aceita o link com `#parear=` (20 a 30 caracteres base64url) ou o código sozinho (22); outro QR mostra "Esse código não é da Trilha…" e continua procurando. Sem câmera, sem leitor ou com a câmera negada, o diálogo explica e abre "Colar o link" (`.scan-paste`). Sem leitor, o texto sugere também o app da câmera, menos no app instalado do iPhone (13.6). Fechar o diálogo desliga a câmera (`track.stop()`). Ligar a câmera também grava `perm.camera = 'granted'`: é a mesma permissão que resolve a conexão direta (16.11).
- **Falta a permissão do Android** (1.6.2): o cartão mostra o estado normal ("Aberto agora") e o motivo, mesmo com uma tentativa em andamento, que não vai dar. Fora de Ajustes, `offerLan` mostra uma vez por abertura o aviso "Para trocar músicas com o …, falta uma permissão do Android.", com o botão "Permitir", por 20 s.
- **Avisos ao terminar** (`S.ui.done`): quem tocou em "Parar" ou desconectou (`parado`, `fechado`) não lê nada; até a 1.8, quem desconectava no meio lia "O envio parou em… Ele continua quando os dois estiverem abertos", nos dois aparelhos. Uma falha de "Sincronizar agora" com motivo conhecido (`netWhy`) diz "Veja em Ajustes → Seus aparelhos o que fazer."
- **Ganchos em outras telas:** a confirmação de "Remover da biblioteca" diz o que acontece nos aparelhos (`removeNote`); "Apagar histórico de escuta" e "Limpar a biblioteca" avisam que valem para os aparelhos conectados (`app.js`); Início e Retrospectiva se refazem no evento `synced`.

### 16.11 Conexão direta no mesmo Wi-Fi: nomes `.local`, multicast e a câmera (1.6)

**O problema** (relato da pessoa: "consegui conectar, só não sincronizou", com os dois no mesmo Wi-Fi). (A 1.9.9 deu outra saída, sem permissão nenhuma: o celular procura o computador, 16.14.) O pareamento e os recados passam pelos relays; as músicas precisam da conexão direta (WebRTC), que só usa STUN, sem TURN. Para achar um caminho, cada lado põe na oferta ou na resposta os seus candidatos de rede:

- `host`: o endereço do aparelho na rede local. Desde 2019, o Chrome não põe o endereço de verdade: põe um nome aleatório terminado em `.local` (mDNS), que só ele responde, por multicast (UDP 5353, 224.0.0.251), a quem perguntar na mesma rede ([aviso no discuss-webrtc](https://groups.google.com/g/discuss-webrtc/c/6stQXi72BEU); a proposta no IETF, [draft-ietf-mmusic-mdns-ice-candidates](https://datatracker.ietf.org/doc/draft-ietf-mmusic-mdns-ice-candidates/), expirou em 2022 sem virar norma);
- `srflx` (STUN): o endereço público, o mesmo para os dois aparelhos atrás do mesmo roteador. Ligar um ao outro por ele exige que o roteador faça "NAT loopback" (hairpin), e muitos não fazem.

Muitos roteadores não repassam multicast entre os aparelhos do Wi-Fi (ou entre o Wi-Fi e o cabo), e o Windows pode bloquear o mDNS numa rede marcada como pública. Aí nenhum dos dois acha o nome `.local` do outro, o endereço público não serve, e a conexão direta não abre, mesmo com os dois na mesma rede. Antes da 1.6, a tela dizia só "Da última vez, não deu para conectar direto" (e, em quem abre a conexão, "parou de responder").

**A saída:** com permissão de câmera ou microfone, o Chrome deixa de esconder os endereços. Conferido no laboratório abaixo, com o Chromium 158: depois da permissão, um `RTCPeerConnection` novo põe o endereço de verdade. Numa busca, trechos da conversa do aviso no discuss-webrtc dizem o mesmo (o raciocínio: um site com essa permissão já tem a confiança da pessoa) e trazem uma resposta do lado do Chrome que desaconselha pedir a permissão só para conseguir os endereços; a página em si não abriu daqui, então trate isso como indício, não como citação. A Trilha pede mesmo assim, por três motivos: a câmera tem uso de verdade no app (o leitor de código, que já pede a permissão no caso comum); o botão diz para que serve a permissão antes de a pessoa aceitar; e o endereço só vai para o outro aparelho da mesma pessoa, dentro do convite cifrado com a chave do par, nunca para um servidor. Se um dia o Chrome deixar de fazer isso, a tela continua explicando o motivo, e o botão deixa de resolver. Basta um lado: com o endereço de verdade do celular na oferta ou na resposta, o computador manda as verificações de conectividade (STUN) para ele, o celular responde e aprende o endereço do computador como candidato "peer-reflexive". Cada sessão cria um `RTCPeerConnection` novo, que confere a permissão ao começar: a primeira tentativa depois da permissão já usa o endereço. A câmera faz sentido na Trilha (o leitor de código); o microfone só é pedido num computador sem câmera.

**Vale a permissão, não o aparelho** (conferido em 25 de dezembro de 2026, no Chromium 158 de uma máquina sem câmera e sem microfone): a permissão dada à mão, nas configurações do site, já faz o navegador mostrar o endereço. Um computador sem nenhum dos dois não tem o que pedir na tela (`canShow` devolve `''`, porque `getUserMedia` falharia sem perguntar nada), mas tem essa saída, e ela está em "O que fazer".

**No Android, o endereço do Wi-Fi aparece sempre**, sem permissão nenhuma. O Chromium do Android não tem quem responda pelos nomes `.local` (`enable_mdns`, em `net/features.gni`, na versão 160), então não esconde o endereço da rede que está em uso. O lado que se esconde é o computador. No laboratório, o "celular" é um Chromium do Linux, que esconde: por isso os cenários dão a ele a câmera.

Reproduzido e conferido em `tests/rede.mjs`: dois Chromium, cada um num network namespace do Linux, ligados por uma ponte, com o mDNS do Chrome ligado. Com o UDP 5353 bloqueado, a conexão não abre; com a câmera permitida no celular, as 21 músicas passam em uns 2 s; com o isolamento de clientes (a ponte não deixa os dois se falarem), nada passa, e a tela diz isso.

**Diagnóstico** (`js/sync.js`, "conexão direta (WebRTC)"):

- `candKind(linha)` classifica uma linha `candidate`: `mdns` (host com nome `.local`; guarda a porta, que o nome não esconde), `ip` (host com o endereço de verdade; guarda o custo da rede), `stun` (srflx; guarda o IPv4 público e o endereço de onde ele saiu, se vier), `prflx` ou `relay`. `noteCands(s, sdp, meu)` lê os da oferta ou resposta (`icecandidate` para os daqui; a SDP de lá ao chegar, com `s.net.gotPeer = true`).
- `s.net = { mine, peer, myPub, peerPub, ice, up, opened, gotPeer, tries }`: os tipos de cada lado, os IPs públicos (só para comparar; não saem do aparelho), o último `iceConnectionState`, se ele chegou a `connected` ou `completed` (`up`, desde a 1.6.1), se o canal abriu e as tentativas contadas pelo navegador (`tries`, 16.12). Desde a 1.9.9, também o que a procura usa: `home`, `base`, `peerHome`, `doors`, `bare`, `sought` e `hunt` (16.14), e como a conexão abriu, `via` e `near` (16.6).
- `netSummary(s)` → `{ mine, peer, same, ice, up, gotPeer, myNet, peerNet, peerVer, tries, held, lan, peerLan, site }` (os cinco últimos na 16.12): `same` diz se os IPs públicos são iguais (`null` sem STUN dos dois lados); `myNet` e `peerNet` são `navigator.connection.type` daqui e de lá (o `net` do `hi`); `peerVer` é a versão da Trilha de lá (o `ver` do `hi`, desde a 1.6.1; vazio antes). Desde a 1.9.9, também `sought` (quantos endereços foram procurados) e `apart` (os dois mostraram o endereço, e nenhum dos daqui está na mesma rede que um dos de lá; `null` quando não dá para saber). O navegador não conta o tamanho da rede. `lan` trata como uma só as quatro partes das redes mesh mais comuns (Deco, 192.168.68 a 71; eero, 192.168.4 a 7), e em `10.x` e `172.x`, que em empresas e escolas costumam ser maiores, só afirma que são redes diferentes quando o segundo número também muda. Vai em `lastFail.net` e no resultado da sessão (`res.net`) só quando o canal nunca abriu.

**`disconnected` não prova que a conexão abriu** (1.6.1). No `tests/rede.mjs`, com o isolamento de clientes, o Chromium 158 do lado que tinha o endereço de verdade do outro passou de `checking` a `disconnected` em uns 15 s, sem nunca chegar a `connected`, e a conexão de fato nunca abriu (a ponte descarta tudo entre os dois). A norma prevê isso: no [WebRTC do W3C](https://w3c.github.io/webrtc-pc/#rtcicetransportstate), `disconnected` também quer dizer que o transporte verificou todos os pares de candidatos sem achar conexão, mas ainda espera mais candidatos do outro lado. A Trilha manda todos os candidatos de uma vez na oferta e na resposta e nunca avisa que acabaram, então o navegador fica em `disconnected`, e não em `failed`. O que vale: só `connected` ou `completed` (`up`) prova que a rede deixou os dois se acharem. A 1.6.1 chegou a tratar `disconnected` como prova, e o `tests/rede.mjs` pegou o erro antes da entrega.

**Motivo e texto** (`js/aparelhos.js`): `netWhy(falha)` devolve, nesta ordem:

| Motivo | Quando | O que a tela diz (`failText`) |
| --- | --- | --- |
| `''` | não é "sem conexão direta", não há `net` ou a SDP de lá nunca chegou (`gotPeer` falso: o outro não respondeu) | o texto antigo: "Da última vez, não deu para conectar direto…" |
| `caiu` | `up`: a conexão chegou a `connected` e caiu antes de o canal abrir (1.6.1) | os dois chegaram a se conectar, mas a conexão caiu antes de começar; deixar a Trilha aberta e na frente nos dois e tocar em "Sincronizar agora" |
| `redes` | IPs públicos diferentes (`same === false`) ou um dos dois no 4G/5G | os dois parecem estar em redes diferentes; ponha os dois no mesmo Wi-Fi |
| `android`, `android-la` | falta a permissão de rede local do Android, aqui ou lá (1.6.2) | 16.12 |
| `navegador` | o navegador daqui segurou a conexão (1.6.2) | 16.12 |
| `roteadores` | os dois mostraram o endereço, e as redes não são a mesma (`apart`, 1.9.9) | os dois parecem estar em redes diferentes dentro de casa (um segundo roteador, um repetidor com rede própria, uma VPN); ligar os dois no mesmo Wi-Fi |
| `isolado` | um dos lados mandou o endereço de verdade (`ip`) e mesmo assim nada | o outro não respondeu pelo Wi-Fi. Depois, conforme o caso: o botão que mostra o endereço daqui; o que tocar no outro aparelho; ou, sem mais o que permitir, deixar a Trilha na tela do celular, conferir se o Wi-Fi é o mesmo e "A Trilha continua tentando sozinha". As causas da rede ficam em "O que fazer" (16.10). Com um Android 17 no par, ou de versão desconhecida, e sem prova de que ele tem a permissão "Dispositivos por perto", conferir também |
| `nomes` | só nomes `.local`, e a procura também não achou | o botão que mostra o endereço daqui; permissão negada: liberar nas configurações do site; o que tocar no outro aparelho; senão, conferir o Wi-Fi |

**Com a Trilha do outro celular fora da tela** (`away`: `front === false`, 1.9.9), os textos de `isolado`, de `nomes` e o antigo dão lugar a um só: "A Trilha está fora da tela no X, e assim ele pode segurar a conexão. Abra a Trilha nele e deixe na tela: a conexão recomeça sozinha." Um celular com a tela apagada ou com outro app na frente ainda manda o `hi`, e o computador culpava o Wi-Fi.

**Quem mostra o endereço** (`canShow`, `showFix`, 1.7). `canShow()` diz a permissão que ainda dá para pedir aqui: `'camera'`, `'microphone'` (um computador sem câmera; `enumerateDevices` conta os aparelhos sem pedir nada) ou `''` (já mostra, foi negada ou não há nenhum dos dois). "Já mostra" vem da permissão ou, desde a 1.9.9, do que o navegador fez na última tentativa (`S.shows()`): no Android, ele mostra sem permissão. O outro lado sabe da dele pelo `show` do `hi`. A tela oferece o botão ao lado cujo endereço estava escondido na última falha: em `isolado`, sempre; em `nomes`, primeiro ao celular, e ao computador só quando o outro não tem o que permitir. Um `hi` sem `show` é de uma versão anterior à 1.7: aí vale o nome do aparelho (`isPhone`).

**Consertar:**

- "Permitir a câmera" ou "Permitir o microfone" (`allowCamera(id)`): `getUserMedia`, desliga na hora e tenta de novo (`retry(id)`: `S.syncNow`, no máximo uma vez a cada 5 s por par, com o aviso "Tentando conectar direto com o … de novo…"). A câmera ocupada por outro programa não atrapalha: o que vale é a permissão. Negada: o texto passa a mandar liberar nas configurações do site.
- `navigator.permissions.query` acompanha as duas permissões (`perm`): ao virar `granted` por qualquer caminho (o botão, o leitor de código, as configurações do site), `retryAfterCamera()` tenta de novo com os pares cujo motivo é `nomes` ou `isolado`. `S.syncNow` manda `go` ao outro, que tenta na hora mesmo logo depois da falha.
- "Ler código" no celular já pede a câmera: no caso mais comum, o problema some antes da primeira sincronização.
- "Copiar detalhes" (`copyDetails(id)`): a versão da Trilha daqui e de lá ("anterior à 1.6.1" quando o outro não diz), data, resultado, motivo, rede, câmera, app instalado, tipos de endereço de cada lado, se a resposta chegou, se a conexão chegou a abrir ("chegou a conectar": sim, não ou "não deu para saber"), se os IPs públicos são iguais, o estado ICE e o navegador (`userAgent`). Desde a 1.6.2, também o sistema e a permissão de rede local dos dois e as tentativas de cada lado (16.12). Desde a 1.7, quantas falhas seguidas houve e como foi a última conexão que abriu (`via`, 16.6). Desde a 1.9.9, se há câmera e microfone, se a Trilha do outro está na tela, se os dois estão na mesma rede de casa e quantos endereços cada um procurou. Nenhum endereço: dá para mandar a quem estiver ajudando.

**Limites:**

- Dois computadores que escondem o endereço, num roteador sem multicast: nenhum sabe em que rede está, e a procura (16.14) não tem por onde começar. Um deles precisa mostrar o dele: com o botão ou, sem câmera nem microfone, com a permissão dada à mão.
- Se a pessoa escolher "Só desta vez" no aviso de permissão, ela vale até fechar a Trilha; na próxima falha, o botão volta.
- Isolamento de clientes e redes diferentes continuam sem conexão direta: só um servidor TURN resolveria, e a Trilha não usa servidor de terceiros para passar as músicas.

### 16.12 A permissão de rede local do Android 17 (1.6.2)

**O problema.** Com a 1.6.1 nos dois aparelhos, a conexão direta da pessoa continuou sem abrir, com o motivo `isolado`. O Android 17 passou a exigir a permissão "Dispositivos por perto" (`ACCESS_LOCAL_NETWORK`) dos apps feitos para ele, e o navegador é um app como os outros. Sem ela, o sistema segura:

- o UDP e o TCP com qualquer endereço da rede local, de ida e de volta;
- a busca dos nomes `.local`.

O resto da internet funciona: por isso os recados e as curtidas passavam. O WebRTC não pede a permissão e não diz que ela faltou, então os dois lados tentam sem resposta até o ICE chegar a `disconnected`, como num roteador com isolamento de clientes. Basta faltar num dos dois.

**O que cada Chromium faz.** Lido no código, em 22 de dezembro de 2026. São os valores de fábrica do código aberto: o Chrome entregue pode mudar algum deles à distância.

| Chromium | `targetSdk` | Declara a permissão no manifesto | O Android 17 exige? |
| --- | --- | --- | --- |
| 145 a 153 | 36 | não | não |
| 154 | 36 | sim | não |
| 155 e 156 | 37 | sim | sim |
| 157 e 158 | 36 | sim | não |
| 159 | 37 | sim | sim |

- **TCP:** a conexão bloqueada acabaria em "tempo esgotado". O Chrome pergunta o motivo ao sistema (`android_getnetworkblockedreason`, em `net/android/network_library.cc`) e termina na hora, com `ERR_LOCAL_NETWORK_PERMISSION_MISSING` (`net/socket/socket_posix.cc`).
- **Quem fez o pedido decide o resto** (`StoragePartitionImpl::OnPlatformLocalNetworkPermissionRequired`): sem página (um service worker), a resposta é "não", na hora e sem aviso; com página, o Chrome mostra o aviso dele e chama o do Android.
- **WebRTC:** o UDP bloqueado fecha o socket daquela conexão, em silêncio. Permitir depois não a conserta: é preciso outra.
- **A permissão "Rede local" do site** (Local Network Access, desde o Chrome 142) é outra coisa. Vale para `fetch` a endereços da rede local. Para o WebRTC, a verificação existe no código (`kLocalNetworkAccessChecksWebRTC`) e vem desligada. No service worker, ela só acontece depois que a conexão abre.

**O Android só barra a rede em que o aparelho está** (medido em 2 de janeiro de 2027, num Android 17 emulado, com o Chrome 149 e a permissão negada pelo `appops`). O aparelho é o 10.0.2.16:

| Endereço pedido pelo service worker | Com a permissão | Sem a permissão |
| --- | --- | --- |
| 10.0.2.2, o roteador | recusado por ele, em 25 a 760 ms | `ERR_LOCAL_NETWORK_PERMISSION_MISSING`, em 15 a 58 ms |
| 10.0.2.250 e 10.0.2.251, sem ninguém | `ERR_ADDRESS_UNREACHABLE`, em 2,3 a 3,3 s | `ERR_LOCAL_NETWORK_PERMISSION_MISSING`, em 14 a 53 ms |
| 192.168.0.250, 192.168.1.250, 192.168.15.250, 10.0.0.250, 172.16.255.250 | sem resposta (mais de 9 s) | **sem resposta (mais de 9 s)** |

As faixas de outras casas saem pelo roteador, como a internet, e o sistema não as conta como rede local. Da 1.6.2 à 2.8.12, a conferência pedia nove endereços dessas faixas e dizia `ok` se algum ainda esperasse depois de 1,5 s: **num Android 17 de verdade, dizia `ok` sempre**. E `ask()` pedia 192.168.254.254, que também não é barrado, então o botão não fazia o Chrome perguntar. O `tests/rede.mjs` não pegou nenhum dos dois porque recusava todas as faixas.

**A conferência** (`lanState`, no `sw.js`; `V.rede.check()`, em `js/rede.js`), desde a 2.8.13:

1. A página descobre o endereço daqui (`locate`): uma `RTCPeerConnection` de descarte, sem servidor e sem falar com ninguém. No Android, ela o mostra sem permissão nenhuma. Serve também o que a conexão de verdade já viu (`saw`). Um endereço da operadora ou de uma VPN não conta: o custo que o Chromium escreve no candidato os entrega, como em `atHome` (16.14). Sem a câmera permitida, o Chrome do Android escreve 999, "não sei", no do Wi-Fi.
2. `knock(hosts)` pede `https://<endereço>/` ao roteador (`.1`) e a vizinhos do mesmo bloco de 16 endereços, que são da rede também num hotspot pequeno (o de um iPhone), e espera até 1,5 s (`PATIENCE`).
3. **Algum atendeu:** `ok`.
4. **Todos recusados:** confere a internet, com um pedido do `manifest.json` ao próprio site (sem internet, `''`), e bate de novo. Recusados outra vez: `falta`, com o tempo da recusa em `ms`. Com a permissão, um endereço sem ninguém não recusa: espera uns 3 segundos.
5. **Uns recusaram e outros esperam, nas duas vezes:** `ok`. Sem a permissão, todos terminam iguais; se um é diferente, foi a rede que respondeu. Na segunda vez, batem nos que recusaram e em **outros** vizinhos: o sistema procura um endereço vazio por uns 2,3 s, um pedido novo pega essa procura no meio, e os da primeira vez pareceriam recusar.
6. **Ninguém atendeu nem recusou:** `''`, com `mute`. Esperar não prova nada, a não ser que a falta tenha sido vista antes, com este mesmo endereço: se a rede deixou de recusar, a permissão chegou, e o estado vira `ok`.

`V.rede.check()` só pergunta num Android 17 ou mais novo, ou de versão que o navegador não diz (`gated`), fora do 4G, numa cópia ativa e enquanto nenhuma conexão direta abriu nesta rede (`proven`). Quem a chama: `S.start` (com um aparelho conectado), `addPair`, o fim de uma sessão que não abriu, a volta à página e a troca de rede.

**A versão do Android** vem de `navigator.userAgentData.getHighEntropyValues(['platformVersion'])`, porque o texto do Chrome diz "Android 10" em todos os aparelhos; no Firefox, vem do texto. Num tablet no modo computador, a página diz "Linux", sem versão (2.0.3). **O service worker não está nesse modo**, que é da aba, e sabe a versão: desde a 2.8.13, ele a devolve na conferência (`ver`). A resposta leva `v: 2`; a de um service worker de antes não leva, e o `ok` dele não vale.

**Sem prova** (`unsure`), `report()` diz `talvez` ao outro aparelho. Até a 2.8.12, um tablet sem versão dizia `ok`.

**O pedido** (`V.rede.ask()`): a página pede um endereço da rede daqui em que quase nunca há um aparelho (`spare`: o `.250`). O Chrome mostra os avisos (o dele para os "dispositivos por perto" e o do Android), e a Trilha confere a cada 0,7 s, por até 60 s:

- **permitiu:** `state` vira `ok`, e a conexão direta recomeça;
- **recusou, ou o navegador não perguntou:** o pedido termina, `asked` fica ligado e o texto passa a ensinar o caminho pelas configurações do celular. A Trilha confere a cada 3 s por mais 2 minutos (`follow`; a cada 8 s, sem prova), e sempre que a pessoa volta para ela;
- **já estava permitida:** nada aparece na tela. Por isso `offer()` pede sem botão quando a pessoa acaba de conectar um aparelho pelo código (`allowNow`, em `aparelhos.js`): quem não tem a permissão vê os avisos ali, antes de a primeira tentativa falhar.

**Recomeçar.** Quando `state` passa de `falta` a `ok`, `js/aparelhos.js` chama `S.syncNow(id, true)`:

1. a sessão daqui que ainda não abriu termina com `'trocada'`, que não é falha e não mostra aviso;
2. o `hi` sai com `go: 1` e `novo: 1`; o outro larga a dele, também com `'trocada'`, e tenta na hora;
3. uma sessão nova cria outro `RTCPeerConnection`, já com a permissão.

**As tentativas** (`count(s)`): enquanto a conexão não abre, a Trilha soma os pares de candidatos do `getStats()`: `out` (verificações enviadas), `back` (respondidas), `seen` (recebidas do outro) e `lan` (com quantos endereços do Wi-Fi do outro o navegador tentou). O navegador apaga pares velhos: fica o maior valor visto. `held` é verdadeiro quando o outro mostrou o endereço dele e o navegador daqui nem tentou.

**Motivos** (`netWhy` para a última falha; `whyNow` para o que vale agora):

| Motivo | Quando | O que a tela diz |
| --- | --- | --- |
| `android` | `V.rede.state` é `falta`; ou não deu para conferir (`talvez`), a rede parecia boa e nenhuma conexão direta tinha aberto neste aparelho | "Falta uma permissão: sem ela, o Android não deixa o Chrome falar com o … pelo Wi-Fi", com o botão "Permitir no Android" |
| `android-la` | o mesmo no outro aparelho (`lan` do `hi`), se nunca abriu uma conexão com ele | "Falta uma permissão no …", e onde tocar nele |
| `liberada` | a última falha foi por falta da permissão (`falta`, e não `talvez`), que já chegou | tocar em "Sincronizar agora" |
| `navegador` | `held` e a permissão "Rede local" do site não está dada | permitir no aviso do navegador, ou "Rede local" nas configurações do site |

Com `talvez`, o texto diz "Pode faltar", o estado continua "Conectando direto…" (`blocked` é só para a falta certa) e **O que fazer** fica à mão, com a permissão antes do roteador. Depois do pedido, o texto do próprio aparelho passa a ensinar o caminho pelas configurações. O `ok` de um Android sem versão e de antes da 2.8.13 não tem prova (`doubt`): o computador lembra da permissão mesmo assim.

`whyNow` mostra a falta da permissão sem esperar uma tentativa falhar, enquanto a conexão com aquele aparelho nunca abriu, ou abriu e depois falhou. `redes` e `caiu` vêm antes.

**Reproduzido** no `tests/rede.mjs`: com o UDP e o TCP da rede local barrados na rede do celular, a 1.6.1 mostrava a tela e o relatório que a pessoa mandou. Com a 1.6.2, o aviso aparece, e as músicas chegam segundos depois de permitir. Mas o teste barrava também as faixas de outras casas, e o Android não.

**Visto num Android 17 emulado** (2 de janeiro de 2027: um tablet no modo computador, Chrome 149, permissão negada pelo `appops`, o computador como vizinho da mesma rede):

| | 2.8.12 | 2.8.13 |
| --- | --- | --- |
| A conferência | `ok` em 1,5 s | `falta` em 0,1 s |
| O relatório do computador sobre o tablet | "Android · rede: wifi · rede local: liberada", 240 tentativas sem resposta: o do relato da pessoa | "Android 17 · rede: wifi · rede local: falta a permissão do Android" |
| O que as telas dizem | o Wi-Fi, ou dois roteadores | a permissão, e onde tocar, antes de a primeira tentativa falhar |
| Com a permissão dada | `ok`, sem prova | `ok`, pelo roteador |
| Depois de permitir nas configurações | as músicas vêm com **Sincronizar agora** | vêm sozinhas, em 1,6 s |

**Limites:**

- O emulador não mostra os avisos do Chrome e do Android: o Chrome dele é feito para o Android 16, e o sistema considera a permissão dada. Que o pedido da página faz o Chrome 159 perguntar foi lido no código, e não visto.
- Um roteador que recuse na hora, em nome deles, os endereços sem ninguém da própria rede passaria por falta da permissão. A conexão direta é tentada mesmo assim, e se abrir (`V.rede.works()`) o estado vira `ok`.
- Um navegador que não pergunte ao sistema o motivo do bloqueio deixa os pedidos esperando: a Trilha não sabe, e diz que pode faltar a permissão.
- Numa rede sem um endereço de casa (`10.x`, `172.16` a `172.31` e `192.168.x`), ou em que o roteador não responde nem recusa, também não há prova.
- Num Android antigo (16 ou antes), nada disso roda: a permissão não é exigida.
- Os números da tabela são do Chromium. Num Android 17 com outro navegador, a conferência pode não provar nada, e a Trilha diz `talvez` ao outro lado, a não ser que uma conexão direta já tenha aberto.

### 16.13 Dois roteadores em casa e as novas tentativas (1.7)

**O relato** (22 de dezembro de 2026, com a 1.6.2 nos dois e a permissão "Dispositivos por perto" dada). A conexão direta não abria (`isolado`). O computador mandou 148 verificações e recebeu nenhuma resposta; o celular mandou 182, também sem resposta, e tentou **zero** endereços do Wi-Fi do computador. O computador oferecia só um nome `.local`, e o celular, o endereço de verdade (a câmera já estava permitida nele, pelo leitor de código). Minutos depois, sem nada mudar no app, as músicas começaram a passar.

**A leitura.** O computador sabia o endereço do celular e não o alcançava; o celular não sabia o do computador. É o retrato de uma casa em que os dois estão em redes diferentes: o computador no roteador da operadora e o celular num segundo roteador, ligado ao primeiro (ou num repetidor que cria a rede dele). Quem está atrás do segundo alcança o primeiro; o contrário, não. O nome `.local` não atravessa um roteador. Se o computador também mostrar o endereço dele, o celular o alcança, e a conexão abre. É por isso que a 1.7 oferece a permissão ao lado que esconde o endereço, mesmo que o outro já mostre. **Isto é uma hipótese:** explica os números do relato, mas a pessoa não confirmou que tem dois roteadores. Um bloqueio passageiro no roteador ou no sistema daria números parecidos.

**Reproduzido** no cenário `dois-roteadores` do `tests/rede.mjs`: o celular numa rede própria (192.168.50.x), atrás de um NAT ligado à rede do computador, com a câmera permitida só no celular. As verificações dos dois lados saem como no relato (0 pelo Wi-Fi no celular), a tela do computador oferece a permissão, e as músicas passam segundos depois de ela ser dada.

**Insistir sozinha.** O que resolveu no dia do relato foi tentar de novo. Desde a 1.7, a Trilha faz isso por conta própria (16.6), e os dois aparelhos desistem e recomeçam juntos (`fim`, 16.5). No cenário `volta`, a rede para de repassar entre os aparelhos e depois volta: a conexão abre sem ninguém tocar em nada.

**Desde a 1.9.9**, com os dois endereços à mostra e as redes diferentes, a tela diz isso (`roteadores`, 16.11). E há outra leitura para os números do relato, que explica melhor por que a conexão voltou sozinha: 16.14.

**Limites:**

- Provado só no laboratório, com Linux e sem firewall. No Windows, o firewall pode descartar o primeiro pacote que vem de uma rede que ele não conhece. Neste caso, a saída é pôr os dois no mesmo roteador.
- Com o isolamento de clientes ligado ou uma VPN que não deixa passar a rede local, mostrar os endereços não resolve. Só um servidor TURN resolveria (16.11).

### 16.14 Procurar o computador na rede de casa (1.9.9)

**O relato** (24 de dezembro de 2026, com a 1.9.8 nos dois). No computador, o cartão do celular dizia "sincronizado hoje às 20:20" e, logo depois, "não respondeu pelo Wi-Fi", com as causas da rede e só um botão, "Copiar detalhes". Não havia nada que a pessoa pudesse permitir ali: ou o computador não tem câmera nem microfone, ou os dois foram negados.

**A leitura.** O computador conhece o endereço do celular, porque no Android ele sempre aparece (16.11). O celular recebe só um nome `.local` do computador. Então tudo depende de o computador alcançar o celular, e antes do primeiro pacote ele precisa perguntar à rede inteira quem tem aquele endereço (ARP, por broadcast). Se o Wi-Fi deixa de entregar ao celular o que vai para todos, ele não ouve essa pergunta nem a busca do nome `.local` (multicast), e os dois caminhos se fecham juntos. O que vai de um para um continua chegando, e a internet funciona. Isso explica uma conexão que abre num dia e não abre no outro sem nada mudar no app. **É uma hipótese:** combina com os números dos dois relatos (16.13) e foi reproduzida no laboratório (cenário `mao-unica`), mas ninguém mediu a rede da pessoa.

**A saída: o celular vai atrás do computador.** O caminho contrário não depende de o celular ouvir o que vai para todos: a pergunta sai dele, e a resposta volta só para ele. Falta o endereço do computador, mas o celular sabe quase tudo:

- **a porta:** o nome `.local` esconde o endereço, não a porta. `noteCands` guarda em `s.net.doors` as portas UDP do convite (fora as de IPv6, que a prioridade do candidato denuncia);
- **a rede:** os candidatos do próprio celular dizem em que rede de casa ele está (`s.net.home`; `base`, a que leva à internet).

`seek(s)` roda nos dois lados, assim que o convite ou a resposta do outro chega, e só segue se o outro escondeu o endereço (`bare` falso):

1. tenta na hora o último endereço em que o outro foi visto (`pair.spot`);
2. espera 1 s (`LOOK`): o caminho normal costuma abrir antes disso;
3. avisa o outro (`seek`, 16.5) e tenta a porta em cada endereço da rede daqui, do número mais próximo para o mais distante (`around`), como se fossem candidatos dele (`addIceCandidate`), 16 por segundo (`PACE`);
4. para quando a conexão abre. Acabada a lista, espera 3 s pelas últimas respostas, e a tentativa termina como `'sem conexão direta'`.

**Só o aparelho certo responde.** Cada tentativa é uma verificação do ICE (STUN) assinada com a senha da conexão, que veio no convite cifrado. Quem não conhece a senha não responde, e o navegador descarta o que não vier assinado. Para os outros aparelhos da casa, é um pacote perdido numa porta fechada.

**O outro lado espera** (`hunt`). Um computador cujo único candidato é o endereço do celular chega a `failed` em uns 15 s, antes de a procura chegar aos números distantes, e a Trilha encerrava ali. Com o aviso `seek`, ela deixa a conexão em pé: a primeira verificação que chega do celular a acorda, mesmo em `failed` (visto no cenário `procura`). O limite de 30 s sem abrir continua valendo, contado de novo a partir do aviso. Com um computador ainda na 1.9.8, a procura para quando ele desiste, depois de uns 220 dos 253 endereços.

**O ritmo é o do navegador.** Medido no Chromium 158: uma verificação nova a cada 62,5 ms, com 1 ou com 253 candidatos na fila. O endereço de número 201 sai aos 13 s, e o de número 250, aos 16 s. Um par sem resposta expira 15 s depois da primeira verificação. Pôr mais candidatos por segundo não adianta.

**O que a procura nunca faz:**

- **sair da rede de casa:** só entram endereços de `10.x`, `172.16` a `172.31` e `192.168.x`, e só os que diferem do daqui no último número (e, nas faixas das redes mesh, as outras três partes, `lan`). As redes da operadora e das VPNs usam as mesmas faixas e ficam de fora pelo custo que o Chromium escreve em cada candidato (`atHome`);
- **procurar com os dois em lugares diferentes:** se as saídas para a internet não são a mesma (`sameExit`), a rede daqui pode ser a do trabalho. Nem começa;
- **insistir:** com mais de uma rede (o Wi-Fi e um cabo USB, por exemplo), ou numa rede mesh de quatro partes, é uma por tentativa, a daqui primeiro. Procuram as três primeiras tentativas depois de um sucesso (`SEEKS`) e, daí em diante, uma em cada cinco. As outras só tentam `pair.spot`;
- **contar endereços:** `sought` é um número. O único endereço guardado é o `pair.spot`, neste aparelho. Ele não vai no backup nem para o outro.

**No laboratório** (`tests/rede.mjs`, nas duas ordens):

| Cenário | O que a rede faz | Resultado |
| --- | --- | --- |
| `mao-unica` | o celular não ouve broadcast nem multicast; o computador não tem câmera nem microfone, e tem um firewall | as músicas chegam em 5 s, sem ninguém tocar em nada |
| `procura` | o mesmo, e nada do computador entra no celular antes de o celular falar com ele; o computador está no número 250 | 20 s, na primeira tentativa |
| `cabo` | o Wi-Fi isola os dois, o celular está no 4G e ligado ao computador por USB, com a ancoragem | as músicas vêm pelo cabo |
| `roteadores` | cada um num roteador, os dois endereços à mostra | não abre, e os dois dizem o motivo |

No `mao-unica`, o celular nem chega ao endereço certo: ao perguntar por qualquer um, a pergunta dele, que o computador ouve, já ensina ao computador como falar com ele. As verificações do computador, que vinham se perdendo, passam a chegar.

**Limites:**

- Os testes não usam um celular nem um roteador de verdade. Nos aparelhos da pessoa, com a versão nova nos dois, as músicas passaram a chegar (confirmado por ela em 25 de dezembro de 2026); não se sabe se foi a procura que abriu a conexão.
- Uma rede maior que 254 endereços, fora das faixas da Deco e da eero, só é procurada na parte do próprio celular.
- Não atravessa um segundo roteador nem o isolamento de clientes. Aí valem os passos de "O que fazer": o mesmo roteador ou o cabo USB.
- Um computador que se esconde não sabe em que rede está e não procura ninguém. Dois assim não se acham (16.11).
- Se um dia o Chrome exigir a permissão "Rede local" também do WebRTC (`kLocalNetworkAccessChecksWebRTC`, desligada na versão 160), a primeira tentativa a um endereço da rede fará o navegador perguntar. O texto do motivo `navegador` (16.12) já explica esse aviso.

### 16.15 A mesma música em arquivos diferentes nos dois aparelhos (1.9.13 e 1.9.15)

Cada aparelho esconde as repetidas dele (seção 4.4), mas os ids saem do endereço do arquivo: um arquivo que mudou de nome no computador chegava ao celular como outra música, e o de antes ficava lá para sempre.

- **O estado leva `files`** (`filesOut`): para cada música com mais de um arquivo, agora ou antes, `[id, tamanho, endereço, ids das cópias, ids dos arquivos que já saíram, as cópias tão boas quanto a que aparece, resumo opcional do áudio]`. Uma versão anterior ignora o campo.
- **A remoção de um arquivo** (operação `rm`) diz também qual ficou no lugar: `[id, tkey, id que ficou, tkey dele, endereço]`. Só `[id, tkey]` quer dizer que a música saiu mesmo.
- **`applyFiles`** faz os ids de lá valerem pela música daqui (`learn`, que usa `L.was`). Curtidas, escutas e playlists que chegam com um id antigo acham a música, e as escutas que estavam no diário sem dono voltam a contar.
- **Mudança de nome**. O recado `rm` permite continuar usando o áudio anterior enquanto se espera a confirmação na conexão direta. Quando há ids antigos, `filesOut(pair)` pode acrescentar o SHA-256 do arquivo oferecido, calculado no aparelho por Web Crypto. Para limitar leitura e memória, cada chamada de `fileDigestReader()` lê até 32 MiB por faixa e 64 MiB no total. O resumo só circula entre os aparelhos na conexão direta.
- **`adopt`** só reaproveita um arquivo com o mesmo tamanho e o mesmo resumo de conteúdo. A cópia recebe o novo endereço e o id remoto em `as`. Se faltar a confirmação, inclusive ao falar com uma versão antiga, a substituição segue o plano de transferência. Em `wanted`, o nome e o tamanho iguais não barram uma substituição marcada em `s.up`. A gravação da música nova precede a limpeza da antiga.
- **`settle`**, com a lista completa do par na mão, marca com `old` a cópia cujo arquivo não existe mais lá e devolve os ids que vale buscar mesmo com a música aqui (`s.up`): os de um arquivo melhor, ou que tomou o lugar do daqui. A marcada continua tocando até a nova chegar; depois a limpeza a tira.
- **`own`** protege o arquivo que a pessoa importou para guardar no aparelho, mesmo no caminho rápido de mesmo id e data. `copiesFrom` ignora essas cópias, `settle` retira a marca `old` e `clean` respeita a posse até nos registros antigos com as duas marcas. Para liberar uma cópia própria idêntica, a limpeza compara os bytes e grava a posse na cópia recebida que vai ficar.
- **Uma música apagada de propósito** no celular (`sync:excl`) não volta por causa de um id novo: a conferência olha todos os ids que ela já teve.

`tests/sync.test.mjs` cobre os casos, um a um.

## 17. Apps para Android (`android/`, 1.6 e 1.7.1)

São dois. As seções 17.1 a 17.6 são do primeiro, `android/app`; a 17.7, do segundo, `android/player`.

O primeiro é um Trusted Web Activity (TWA): um app Android que abre um site em tela cheia no Chrome, sem a barra do navegador, quando o site confirma que o app é dele. O app não tem código, só o manifesto, os recursos e a biblioteca androidbrowserhelper 2.8.0 do Google; o único código Java do projeto é o teste da abertura (17.5). Como gerar, assinar, testar e conferir: `android/LEIA-ME.md`.

### 17.1 Abrir

1. O ícone abre a `LauncherActivity` da biblioteca, com o tema transparente `Theme.Translucent.NoTitleBar`.
2. Ela lê os `meta-data` do manifesto (`LauncherActivityMetadata.parse`):
   - o endereço (`DEFAULT_URL`);
   - o navegador (`LAUNCHING_BROWSER`, `com.android.chrome`);
   - as cores das barras, no tema claro e no escuro;
   - a abertura.
3. Mostra a abertura, o ícone no fundo do tema, e grava a imagem em `files/twa_splash/`. O Chrome a lê pelo `FileProvider` (`${applicationId}.arquivos`, `res/xml/arquivos.xml`).
4. Liga-se ao serviço de Custom Tabs do Chrome e manda o pedido de TWA com o endereço, as cores e a imagem. O Chrome mostra a mesma abertura até o site desenhar e a tira em 300 ms.
5. O Chrome confere a confirmação (Digital Asset Links):
   - o `asset_statements` do APK aponta para `https://halgazark.github.io`;
   - o site precisa apontar de volta, em `/.well-known/assetlinks.json`, para o pacote `io.github.halgazark.trilha` e a impressão digital SHA-256 do certificado. O arquivo fica no repositório `Halgazark/Halgazark.github.io`, o site de usuário do GitHub Pages, que serve a raiz do domínio. O da Trilha só serve a pasta `/spotify-pessoal-minimalista/`.

   Com a confirmação, a página abre em tela cheia. Sem ela, abre com a barra do Custom Tab em cima: o endereço e um X. A API do Digital Asset Links (`assetlinks:check`) respondeu `"linked": true` em 22 de dezembro de 2026.
6. Ainda dentro do `onCreate`, logo depois de pedir a ligação ao Chrome, o `launchTwa` chama `ManageDataLauncherActivity.addSiteSettingsShortcut` (a partir do Android 7.1): liga a `ManageDataLauncherActivity` (`setComponentEnabledSetting`) e põe no ícone o atalho dinâmico "Site Settings" (nome em inglês, escrito na biblioteca), que abre as configurações do site no Chrome. Com um Chrome que não abre essas configurações (sem a categoria `androidx.browser.trusted.category.LaunchSiteSettings`), a mesma chamada desliga a tela e tira o atalho.
   - O manifesto precisa declarar essa tela. Para uma tela não declarada, o `PackageManagerService` lança `IllegalArgumentException` ("Component class ... does not exist in ..."), a exceção sai do `onCreate` e o app fecha antes de desenhar qualquer coisa. Foi o erro do APK 1.0; o 1.0.1 a declara.
   - Ela não é o `android:manageSpaceActivity` do app, de propósito: assim "Limpar armazenamento", nas configurações do Android, apaga só os dados do APK, e não leva a pessoa à tela de dados do site.
7. Sem o Chrome, ou com ele desativado, a biblioteca não liga e mostra o diálogo "App indisponível: Este app está indisponível porque Chrome está bloqueado" (`getBlockedDialogFallbackStrategy`, com o nome de `LAUNCHING_BROWSER_NAME`). É o que ela faz quando há um navegador fixado. Sem `LAUNCHING_BROWSER`, ela escolheria o navegador padrão do celular, se ele abrisse TWAs, e só depois o Chrome.

### 17.2 A biblioteca é a do Chrome

O TWA roda no perfil do Chrome. O IndexedDB, o Cache Storage, o service worker e as permissões do site para `https://halgazark.github.io` (a da câmera, por exemplo) são os do Chrome. Este APK não tem o `DelegationService`, que passaria ao app as notificações e a localização. O APK, o app instalado pelo Chrome (WebAPK) e a aba do Chrome dividem tudo. Por isso:

- passar do app do Chrome para o APK não pede nada: as músicas, as curtidas e o histórico já estão lá;
- os aparelhos conectados (`sync:pares`) são os mesmos: um celular conectado pelo Chrome já está conectado no APK;
- apagar os dados do site no Chrome apaga a biblioteca dos três.

### 17.3 Atalhos

`res/xml/atalhos.xml` tem três atalhos. O `android:data` de cada um é o endereço com `#retrospectiva`, `#busca` ou `#curtidas`, as rotas do app. Eles apontam para a `ShortcutTrampolineActivity` (exportada, `taskAffinity=""`, `Theme.NoDisplay`):

- **Com uma tarefa do app aberta** (`findRunningTwaTaskId`), ela abre o TWA com o mesmo id de sessão, e o Chrome leva o endereço para a janela aberta. Como só muda o `#`, a navegação deve ser no mesmo documento, sem recarregar, e a música continua. Isso não foi conferido num aparelho.
- **Sem tarefa aberta, num celular,** ela mesma pede o TWA ao Chrome no endereço, com o contexto do app e `FLAG_ACTIVITY_NEW_TASK`, sem a abertura. A `ColdShortcutActivity` (uma `LauncherActivity`) só entra no Chrome OS (ARC) e em aparelhos com `android.hardware.type.pc`. O teste da abertura confere esse caminho com o atalho "Buscar".
- **Sem o Chrome,** o atalho não faz nada: a trampolim só registra um aviso no log e sai, sem o diálogo "App indisponível" do ícone.

O motivo: o Android junta `FLAG_ACTIVITY_NEW_TASK` e `FLAG_ACTIVITY_CLEAR_TASK` ao intent de um atalho estático. Apontado direto para a `LauncherActivity`, o atalho limparia a tarefa e recomeçaria o app.

A trampolim só aceita endereços `https` da origem do `DEFAULT_URL` (`Utils.isTrustedOrigin`) e usa o mesmo navegador fixado.

O quarto atalho, "Site Settings", é dinâmico: a biblioteca o põe a cada abertura pelo ícone (17.1, passo 6) e o tira se o Chrome não abrir as configurações do site.

### 17.4 Ícone e cores

- **Ícone adaptável** (`mipmap-anydpi-v26/ic_launcher.xml`): fundo `@color/coral` e a onda em `drawable/ic_launcher_foreground.xml`, um vetor, também usado como `monochrome` (os ícones temáticos do Android 13).
  - A onda tem o tamanho da do maskable do site: o quadro de 512 do desenho ocupa os 108 dp do ícone, a onda fica a 80% em volta do centro, e o traço tem 7,425 dp.
  - É assim que o Android usa o maskable no app instalado pelo Chrome, e os dois ícones saem iguais. A conferência lado a lado está em `android/LEIA-ME.md`.
  - No Android 7, o ícone é o PNG de `icons/icon-512.png` (`mipmap-*dpi`).
- **Abertura** (`drawable/abertura.xml`): o `icons/icon.svg` (quadrado de cantos arredondados, raio de 112 em 512) a 128 dp, sobre `@color/fundo`, que é claro ou escuro conforme o `values-night`.
- **Barras do sistema:** `STATUS_BAR_COLOR` e `NAVIGATION_BAR_COLOR` brancas, e as `_DARK` em `#0b0b0c`, o `--bg` de cada tema do site. Elas seguem o tema do celular, não o escolhido em Ajustes da Trilha: o app não tem como saber qual é.
- **Atalhos:** os desenhos de `js/util.js` (`stats`, `search`, `heart`) a 1,6 vez, em coral sobre branco, num ícone adaptável. No Android 7.1, só o desenho.

### 17.5 Compilação

- Gradle 9.9.4 (o wrapper confere a soma SHA-256), plugin do Android 9.5.3, `compileSdk` e `targetSdk` 37, `minSdk` 24 (o mínimo da biblioteca).
- `release` com R8 (`isMinifyEnabled`, `isShrinkResources`), que tira o que não é usado da biblioteca e das dependências dela (appcompat, androidx.core, guava, browser). O APK fica com uns 250 KB. As classes citadas no manifesto mantêm o nome, e as outras são renomeadas. Isso importa: a biblioteca monta o nome das telas a partir da classe (`new ComponentName(context, ManageDataLauncherActivity.class)`), e ele precisa bater com o do manifesto.
- Assinatura pelo `keystore.properties`, fora do git, no esquema v2 (com `minSdk` 24, o v1 não faz falta).
- **Teste da abertura** (`app/src/test/java/io/github/halgazark/trilha/`, `./gradlew testDebugUnitTest`): o Robolectric 4.18.1 roda a biblioteca de verdade com o manifesto e os recursos finais do app, no Android 10, 14 e 17.
  - `ChromeFalso` é um `CustomTabsService` ligado no lugar do Chrome: aceita a sessão e a imagem da abertura.
  - `PacotesComoNoAndroid` estende o PackageManager do Robolectric com a regra do `PackageManagerService` para telas não declaradas, que o Robolectric não tem. Sem ela, o teste não pegaria o erro do 1.0.
  - `@GraphicsMode(NATIVE)` desenha a abertura de verdade, e o teste confere os pixels do PNG.
  - Três casos: o ícone (abertura, imagem, pedido de TWA com o endereço, atalho "Site Settings"), o atalho "Buscar" com o app fechado, e o celular sem Chrome (o diálogo "App indisponível", em português).
- Depois do teste, a conferência do APK de release:
  - `apksigner verify`;
  - `aapt2 dump badging` e `aapt2 dump xmltree` (o manifesto final e os atalhos);
  - no `mapping.txt` do R8, os nomes das telas do manifesto, que precisam ficar iguais.

  Ver `android/LEIA-ME.md`, "Testar a abertura" e "O que foi conferido".

### 17.6 O que o APK não faz

- Não abre sem o Chrome e não usa WebView.
- Não recebe músicas pelo "Abrir com" do Android. A biblioteca tem o caminho (`FILE_HANDLING_ACTION_URL`, que entrega os arquivos ao `launchQueue` do site, já tratado por `js/pwa.js`), mas ele precisaria de um filtro de intent para áudio e de um teste num aparelho. Fica como ideia.
- Não tem notificações nem cobrança: não há `DelegationService`.
- Não pede a permissão de rede local do Android 17. Quem fala com a rede é o Chrome: declarar `ACCESS_LOCAL_NETWORK` aqui não mudaria nada (16.12).
- Não mostra o símbolo da Trilha na barra de cima enquanto a música toca: quem toca é o Chrome. Para isso existe o outro app (17.7).
- O teste da abertura vai até o pedido ao Chrome. O 1.0 fechou ao abrir no celular da pessoa (17.1, passo 6); o 1.0.1 está em uso nele, com Android 17.

### 17.7 O app que toca a música (`android/player`, 1.7.1)

O Android põe na barra de cima e na notificação de mídia o símbolo do app que toca o som. No TWA, é o Chrome, e o símbolo está escrito no código dele. Neste segundo app, a página roda num WebView, e quem toca é o próprio app.

```
página (js/player.js) ── navigator.mediaSession ──▶ js/nativo.js ── trilhaApp ──▶ Ponte ──▶ Midia (MediaSession)
        ▲                                                │                                       │
        └──────────── play, pause, próxima… ◀────────────┴──────────── acao ◀──── TocandoService (notificação)
```

- **Quem pede o som ao Android é o WebView, e só ele.** Ele pede quando o `<audio>` começa (`AudioFocusDelegate`, do Chromium), abaixa o volume num aviso curto, pausa o `<audio>` quando uma ligação chega e o toca de novo quando ela acaba. A página vê uma pausa e uma volta que ninguém pediu. Se outro player toma o som de vez, a pausa fica.
  - **O app não pode pedir também.** O Android trata os dois pedidos como de donos diferentes: cada um tira o som do outro. O APK 2.3 (só na edição independente) pedia, e a música parava em menos de um segundo; o registro do Android (`dumpsys audio`) mostrou os dois perdendo o som um para o outro. Os testes não viram, porque nem o Robolectric nem o Chromium do computador têm esse pedaço do WebView. O 2.0 tirou o pedido.
  - Os sites de 1.9.18 a 2.0 ligam a parte deles disso (`espera`, `interromper`, `devolver`…) quando a ponte é 2.3 ou maior. Por isso a do APK 2.0 é 2.2, e a seguinte é a 2.5.
- **O número da ponte** (`BuildConfig.PONTE`, no código 2.5; no APK 2.0, 2.2) diz o que o app sabe fazer: 2.1, Compartilhar; 2.2, o serviço de recebimento; 2.5, a página que não congela enquanto músicas passam (`V.nativo.keeps`) e o aviso com o sentido e a contagem. O app o escreve na página antes dos scripts dela (`window.trilhaPonte`, `addDocumentStartJavaScript`), e `js/nativo.js` só usa o que ele cobre. Até o APK 2.3, o número era a versão do app e ia no nome do navegador (`TrilhaAndroid/2.3`), que segue junto em todo pedido à internet, inclusive aos serviços de letras e fotos. O app novo só usa esse caminho num WebView que não deixa escrever na página, e a página lê os dois. O nome do APK não entra nessa conta: hoje ele é o da Trilha com que saiu.
- **Uma mensagem estragada** (uma cor ou um base64 que não existe) é ignorada, em vez de fechar o app (`Ponte.onPostMessage`).
- **`js/nativo.js`** só liga quando existe `window.trilhaApp`, que o app põe apenas no endereço da Trilha (`WebViewCompat.addWebMessageListener`, com a origem). O WebView não tem `navigator.mediaSession`: o arquivo põe um no lugar, com `metadata`, `playbackState`, `setPositionState` e `setActionHandler`, e o `player.js` não sabe a diferença.
- **A capa vai pronta** (JPEG de até 512 px, em base64), porque o app não abre endereços `blob:`. O nome só sai junto com ela, para a notificação não piscar entre as músicas.
- **Pausar responde na hora:** o app já mostra a pausa antes de a página confirmar.
- **O QR:** o WebView não tem leitor (o `BarcodeDetector` dele depende dos serviços do Google). A página manda quadros em tons de cinza, um por vez, e o app devolve o texto lido pelo ZXing.
- **O Voltar** pergunta à página (`UI.goBack`): fecha o que está por cima, volta uma tela, e só sem nada disso o app sai da frente, com a música tocando.
- **As barras do Android** seguem o tema da Trilha (mensagem `cor`), e não o do celular.
- **Músicas entre aparelhos** (ponte 2.2, site 1.9.8; nos dois sentidos desde o site 2.8.7). `js/nativo.js` só envia `recebendo {ativo, envia, n, total}` ao app compatível, e o 2.0 lê só o `ativo`. `TelaActivity` aciona `RecebendoService`, serviço Android de tipo `dataSync` com aviso próprio e trava temporária do processador. Não depende da sessão de mídia. A página sinaliza o início, a retomada e o progresso no máximo uma vez a cada 20 segundos para os blocos de dados. Após 120 segundos sem renovação, o serviço encerra. Recarregar, perder o renderizador, remover a tarefa e o limite do Android também encerram o serviço. Os arquivos e o canal continuam no WebView.
- **A página não fica sabendo que saiu da tela enquanto músicas passam** (`Pagina.java`, ponte 2.5). O serviço segura o app, mas não a página: o Chromium congela uma página escondida e sem som em 5 minutos, ou em 1 nas versões novas (`page_scheduler_impl.cc`), e não abre exceção para o WebRTC. `segura(true)` faz o `onWindowVisibilityChanged` do WebView repetir VISIBLE; ao terminar, a página recebe o estado de verdade. O Android pode encerrar o serviço por conta própria (o prazo, ou as 6 horas por dia de `dataSync`): `acabou` avisa a janela, que solta a página. Para o outro aparelho, a Trilha conta como aberta na tela durante esse tempo.
- **Parar um serviço que ainda está a caminho** derruba o app: o Android exige que todo serviço pedido com `startForegroundService` chegue ao primeiro plano, e pará-lo antes disso é uma exceção no processo inteiro. `RecebendoService` e `TocandoService` marcam o pedido (`pedido`, `aCaminho`) e, se a página desistir nesse intervalo de milésimos de segundo, saem sozinhos em `onStartCommand`, já no primeiro plano.
- **Uma ligação longa** mantém o app em primeiro plano por até 3 horas; numa pausa comum são 10 minutos. Quem diz que há uma ligação é o modo de áudio do Android (`AudioManager.getMode()`), que não pede permissão: passados os 10 minutos, o serviço olha a cada 30 segundos se ela acabou. Fora do primeiro plano, o Android não deixaria a música voltar sozinha. O aviso de fone retirado também continua valendo enquanto isso: quem tira o fone no meio da ligação não quer a música no alto-falante.
- **Compartilhar** (ponte 2.1, 1.8): o WebView não tem `navigator.share`. Da ponte 2.1 em diante, a página põe um que manda `compartilhar { titulo, texto }`; o app abre a lista de apps do Android (`ACTION_SEND`). No primeiro app (23 de dezembro de 2026), o botão não aparece, e Copiar e Salvar continuam. Acima de 200 mil letras, recusa (o Android não passa um texto desse tamanho entre apps), e a tela copia o texto no lugar.
- **Biblioteca à parte:** o armazenamento é o do WebView deste app. Para a sincronização, é outro aparelho ("Celular (app)"), e ele pode ficar no mesmo celular que o primeiro.
- **Rede local:** o app é feito para a API 36, e a permissão "Dispositivos por perto" só vale para quem é feito para a 37. Por isso `V.rede` não confere nada aqui.
- **Certificados:** o WebView confere o endereço `https` com a lista do próprio Android. A do GitHub Pages está nela.
- **A biblioteca com o celular quase cheio** (`Cofre.java` e `Preparo.java`, 1.7.2). O WebView nega `navigator.storage.persist()` a qualquer página, e com menos de 2 GB livres ele apaga os dados sem essa marca: a primeira ronda é 5 minutos depois de abrir. O app põe a marca ele mesmo:
  - **Onde:** no registro que o WebView guarda dentro do app (`app_webview/Default/WebStorage/QuotaManager`, um SQLite), `persistent = 1` na linha dos dados da Trilha. A ronda só escolhe entre as linhas com 0. No Chrome, o pedido aceito vira uma permissão, que a mesma ronda respeita; a coluna é o que a Storage Buckets API liga (`bucket.persist()`), e não depende da permissão que o WebView nega.
  - **Quando:** a cada abertura, antes de criar o WebView, que só lê o registro depois. Com o WebView aberto, o app não mexe nele.
  - **Na primeira abertura** o registro ainda não existe. O `Preparo`, um serviço num processo à parte (`:preparo`), abre um WebView sem tela no endereço da Trilha, com uma página de uma linha que não vem da rede, guarda e apaga um banco vazio e termina. Aí o app marca e abre a janela. Em até 12 s: passado isso, abre sem a marca, e ela entra na abertura seguinte. Um processo à parte porque o WebView não fecha: só acaba com o processo.
  - **Se não der certo** (um WebView futuro com outro registro, ou o Android 13 e os anteriores, cujo SQLite não lê o de hoje), nada quebra: o app abre do mesmo jeito, o registro fica como estava, e Ajustes diz que os dados podem ser apagados.
  - **A tela Ajustes sabe:** com a marca, a página recebe um `navigator.storage.persisted()` que responde `true` (`Ponte.PROTEGIDO`). O do WebView sempre diz que não.

Compilação, testes e o que foi conferido: `android/LEIA-ME.md`.

## 18. Uma Trilha por vez em cada aparelho (`js/copias.js`, 1.6.1)

### 18.1 O problema

Cópias da Trilha abertas no mesmo navegador (o mesmo perfil) dividem o IndexedDB e o `localStorage`. No Android, o APK abre o site no Chrome: ele, o app instalado pelo Chrome e as abas são o mesmo site no mesmo perfil. No computador, a janela do app instalado e as abas também.

Para a conexão entre aparelhos, isso quer dizer o mesmo id (`sync:me`) e os mesmos pares: as duas cópias recebem os avisos do outro aparelho, e as duas respondem. O resultado era a sessão de um lado trocada no meio (`trocada`): a conexão caía antes de o canal abrir, com a falha "sem conexão direta" e o estado final `disconnected`. Reproduzido em `tests/duas-copias.mjs`: antes da 1.6.1, com o computador aberto duas vezes, as 4 rodadas falhavam. As duas cópias também gravavam o estado do player e as mudanças da biblioteca, uma por cima da outra.

### 18.2 A trava e o canal

- **Trava:** `navigator.locks.request('trilha:ativa', …)` (Web Locks API). Quem segura a trava é a cópia ativa. O pedido devolve uma promessa que não termina: a trava só sai quando a página fecha, quando outra cópia a toma (`steal`) ou quando um pedido velho a solta (ficha, abaixo).
- **Canal:** `BroadcastChannel('trilha:copias')`. A cópia nova pergunta `{ t: 'quem', id }`, e só quem segura a trava responde: `{ t: 'eu', id, from, busy, dormant }`.
  - `busy` diz o que ela está fazendo: `tocando` (`P.isBusy()`: também entre uma música e outra, desde a 1.9.12), `sincronizando` (alguma sessão em `S.list()`), `importando` (`V.lib.importing` ou `V.lib.queued`) ou `conectando` (`V.devices.pairing()`).
  - Uma parada que voltou a segurar a trava (18.5) responde `dormant: true`, com `busy` vazio.
  - Sem resposta em 700 ms, a outra conta como livre.
- **Ficha (`token`):** cada pedido da trava ganha um número. Um pedido que ganha a trava com uma ficha velha (outro pedido veio depois) solta a trava na hora.

### 18.3 Abrir (`claim`, no começo do boot)

1. Pede a trava com `ifAvailable`. Ganhou: é a ativa, desliga `mute`, e o boot segue.
2. Senão, entra na fila da trava (um pedido comum, com `AbortController`) e pergunta pelo canal:
   - a outra livre (sem resposta, parada ou sem fazer nada) e esta página à vista, ou a outra parada: toma a trava com `steal` e segue;
   - a outra ocupada: mostra o aviso "A Trilha já está aberta em outra janela", com o que a outra faz. Pergunta de novo a cada 3 s e assume sozinha, se estiver à vista, quando a mesma cópia ficar livre. Se uma terceira ficar com a vez no meio, espera a pessoa escolher.
3. "Usar aqui" toma a trava na hora (`take`).
4. Ganhou a trava pela fila (a outra fechou): o boot segue.

Web Locks recusado (`SecurityError`, numa origem opaca): sem trava, como antes da 1.6.1.

### 18.4 Parar (`lost`)

Quando outra cópia toma a trava, o pedido desta termina com erro, e `lost()` faz, nesta ordem:

1. `active = false` e `dormant = true`;
2. pausa o player;
3. grava o estado do player (`P.flush`), se o boot já terminou;
4. fecha os diálogos (`UI.closeDialogs`), o que para um convite ou uma entrada pelo link;
5. `V.sync.sleep()`: fecha os relays e as conexões diretas e não abre mais;
6. cancela a importação, com as que esperam a vez;
7. desliga a busca de fotos e capas (`V.art.on = false`);
8. limpa a Media Session (ações, metadados e estado);
9. liga `mute`;
10. mostra "A Trilha foi aberta em outra janela";
11. entra na fila da trava.

A parada não recarrega nem fecha: a página fica como estava, inerte, por baixo do aviso.

### 18.5 Voltar

- **A ativa fecha:** a parada ganha a trava pela fila e recarrega 2 s depois, para ler o que a outra gravou. Nesse intervalo, ela responde `dormant: true`: se a ativa só estava recarregando (F5), ela toma a trava na hora, e a parada não recarrega.
- **"Usar aqui" na parada:** toma a trava e recarrega.
- **A parada volta à frente** (`visibilitychange` para `visible`): pergunta pelo canal e, se a outra não estiver ocupada, assume e recarrega; ocupada, mostra o aviso com o que ela faz.

### 18.6 Gravações (`mute`)

`mute` começa ligado onde a trava funciona e só desliga quando a cópia ganha a trava sem estar parada. Com ele:

- `V.store` não grava (`readwrite`), a não ser com `force`;
- `P.flush` sai sem gravar no `localStorage` nem no `kv`.

Isso vale já no carregamento: o `flush` do player escuta `pagehide` e `visibilitychange` desde que o script carrega, antes do boot. Sem o `mute`, uma cópia esperando a vez gravaria o player vazio por cima do da ativa. A única gravação com `force` é a dos arquivos do "Abrir com" (18.7).

### 18.7 Casos especiais

- **"Abrir com" numa parada** (`pwa.js`, `onLaunch`): `V.copia.take(antes)`, e `antes` grava os arquivos em `kv` `abrir` (com `force`). A cópia toma a trava e recarrega; no boot, `V.pwa.start()` lê `abrir`, apaga e abre os arquivos.
- **Link `#parear=` numa parada** (`aparelhos.js`, `hashchange`): `V.copia.take()` antes de ler o código; a cópia recarrega, e o boot lê o link.
- **Link aberto no próprio aparelho que mostra o código** (uma aba nova no computador): a aba nova espera, porque a outra está `conectando`. Com `V.devices.hasCode()`, o aviso diz: "Este link é do próprio aparelho que mostra o código. Leia o código com a câmera do celular, ou abra o link no outro aparelho." Antes da 1.6.1, a aba abria e o computador respondia "self" ao convite.

### 18.8 O aviso

`.copia` é um diálogo de tela cheia (`role="dialog"`, `aria-modal`, título e descrição ligados), com o logo, o título, o porquê, o que a outra faz e o botão "Usar aqui". Enquanto ele aparece:

- os outros filhos do `body` ficam `inert` (o valor anterior é guardado e volta depois);
- teclas, colar e arrastar são barrados na captura;
- o foco fica preso no botão.

Visual em `docs/DESIGN.md`.

### 18.9 Limites

- Vale só dentro de um navegador (perfil). O Chrome e o Edge no mesmo computador têm bibliotecas separadas e contam como dois aparelhos para a conexão.
- Dentro de um iframe (o artefato) e sem `navigator.locks`, não há trava: cada cópia funciona sozinha.
- A parada que assume recarrega a página, em cerca de 1 s.
- Nos testes, o Chromium sem janela dá `visibilityState === 'visible'` em todas as páginas. O passo da parada que volta à frente troca `visibilityState` na página.

## 19. Equalizador (`js/curvas.js`, `js/som.js`, `js/equalizador.js`, `js/equalizador-tela.js`, 1.8)

Cada música toca com a curva dela, e a curva troca sozinha. Tudo sai de um texto só: as telas são outro jeito de escrever nele.

| Arquivo | Cuida de | Não sabe de |
| --- | --- | --- |
| `curvas.js` | o texto, as regras e as contas | tela, som, banco, biblioteca |
| `som.js` | o caminho do som | regras e nomes: recebe 10 valores |
| `equalizador.js` | o que está gravado e a curva da música atual | tela |
| `equalizador-tela.js` | a página, a janela, o editor e o que aparece no player | formato do texto: usa as funções de `curvas.js` |

### 19.1 O texto

```
# comentário
curva rock = +4 +3 +1 0 -1 0 +1 +2 +3 +3
Trio Garoa | Garoa Fina | rock
Maré Alta | * | rock
Trio Garoa; Maré Alta | Duas Marés | -2 0 0 0 +1 +1 0 0 -1 0
Banda Lume | Voz e Violão | plano

# ===== Para dormir =====
curva calma = 0 0 0 0 0 -1 -2 -3 -4 -4
```

- **Curva:** `curva nome = ` e 10 valores separados por espaço, de −15 a +15, na ordem 31, 62, 125, 250 e 500 Hz, 1, 2, 4, 8 e 16 kHz. Aceita meio (`+1.5` ou `+1,5`) e o traço de editor de texto no lugar do menos. Um nome tem letras sem acento, números, hífen e `_`; maiúsculas não contam. As telas criam nomes de até 41 letras (`slug`), e a leitura aceita maiores. Um nome pode ser só números ("90", "2000"): na regra, um número sozinho é um nome, e os 10 valores de uma curva própria são reconhecidos por serem vários, ou por terem sinal, vírgula ou ponto (`isVals`, 2.0.1).
- **Regra:** `Artista | Música | curva`. `*` no lugar da música vale para todas do artista. No lugar da curva, os 10 valores (uma "curva própria", sem nome) ou `plano`, que é a música sem equalização.
- **Bloco:** `# ===== Título =====` vale até o próximo. Qualquer outra linha com `#` é comentário.
- **`# ===== Escolhas feitas no painel (valem antes das de baixo) =====`** é a seção em que as escolhas das telas entram, antes dos outros blocos. O título é o do programa de onde o formato veio, para um arquivo colado de lá para cá, ou ao contrário, continuar com as escolhas no lugar. Na tela, aparece como "Escolhas feitas aqui".
- **Só num texto colado:** `excluir curva nome` e `excluir Artista | Música`.
- **Linha com erro** não atrapalha as outras: `parse` devolve `{ curves, rules, info, errors }`, e `errors` diz a linha e o motivo. Ela continua no texto, e a aba Arquivo avisa.
- **Repetidas:** de duas curvas com o mesmo nome, vale a de baixo; de duas regras iguais, a de cima.

### 19.2 Qual curva vale (`V.curvas.pick`)

Dadas as regras, os artistas e o título, na ordem:

1. **O artista:** a regra serve se um dos nomes dela for um dos da música. Os da música vêm da biblioteca (`L.artistsOf`, com participações), mais o texto inteiro do crédito. Maiúsculas, acentos e pontuação não contam (`key`).
2. **O título inteiro igual** ganha de tudo.
3. **O título sem a versão** (`songKey`): saem do fim (feat. …), Ao Vivo, Live, Live Session, Remastered, Acoustic, Radio Edit, Demo, Version, Edit, Mono, Stereo, Bonus Track e Explicit, entre parênteses, colchetes ou depois de " - ". Remix e Deluxe não saem, de propósito: não são a mesma gravação. Se só servirem regras de versões diferentes entre si, não dá para saber qual, e vale a do artista.
4. **A do artista** (`*`). Entre várias que servem, em qualquer passo, vale a de cima.
5. **Nenhuma:** a música toca sem equalização.

`E.of(música)` devolve `{ rule, kind, name, label, gains }`, com `kind` `'song'` ou `'artist'`: é o que diz na tela se a curva é da música ou do artista. As regras ficam separadas por artista (`byName`), para uma biblioteca grande não reler a lista inteira a cada música.

### 19.3 Gravar (`V.eq.commit(linhas, motivo)`)

1. Se o texto não mudou, sai com `false`.
2. Guarda uma cópia do texto de antes, com a hora e o motivo. Ficam as 10 últimas. Ao abrir, uma cópia estragada é deixada de fora, para não travar a lista das outras.
3. Usa o texto novo na hora: relê, troca a curva da música que toca e avisa as telas (`eq`).
4. Grava `eq:copias`, `eq:texto` e `eq:quando` numa transação só. Se falhar (sem espaço, por exemplo), tudo volta ao que era, e a tela diz.
5. Emite `eq-texto`: a sincronização escuta.

"Desfazer", no aviso, grava o texto de antes, se nada mais mudou nesse meio-tempo.

### 19.4 Colar (`V.curvas.paste`)

- Com qualquer erro no texto colado, nada muda, e a mensagem diz a linha. As regras coladas podem usar curvas que já existem aqui.
- **O que já existe é trocado no lugar:** a curva de mesmo nome; a regra dos mesmos artistas (em qualquer ordem) e da mesma música.
- **O que é novo entra no bloco de mesmo título**, ou num novo, no fim. Uma regra nova que perderia para uma de cima (a mesma música, com um artista em comum) entra antes dela: quem cola espera que ela valha. Se entrar nos blocos mudasse qual regra vale para uma parceria, tudo vai para o fim, na ordem do texto colado.
- **`excluir` vem por último**, depois de juntar. Uma curva que alguma regra ainda usa não sai, e nada é gravado.
- Devolve as linhas novas e a lista do que muda. A tela mostra o resumo, e só "Aplicar" chama o `commit`.
- **A resposta de uma IA** costuma vir com conversa em volta de um bloco de código (```` ``` ````): aí vale só o que está dentro (`answer`, 1.9.13), e os erros continuam com o número da linha colada. Um ```` ``` ```` sozinho, de quem copiou só um pedaço, não esconde nada. Colar o próprio pedido (19.7) dá um aviso.

**Exportar** (`exportText`) dá só o que vale, com os blocos e sem comentários. Colado num aparelho vazio, escolhe a mesma curva para cada música.

### 19.5 O som (`js/som.js`)

```
<audio> ─┬─ atraso ─────────────────────────────────────────────── direto ────┬─ saída
         └─ volume de entrada ─ 10 filtros ─ limitador ─ acerto ─── filtrado ─┘
```

- **Direto:** as músicas sem curva. Um atraso de um número inteiro de amostras, e nada mais: sai igual, número por número.
- **Volume de entrada** (`preamp`): desce o tanto que a curva sobe no ponto mais alto, em passos de meio. Sem isso, uma música alta passaria do máximo e distorceria.
- **10 filtros** (`BiquadFilterNode`, `peaking`, Q 1,41), um por faixa. `V.curvas.response` faz a mesma conta do navegador, em 48 kHz: é ela que desenha a curva e que o teste compara com o som.
- **Limitador** (`DynamicsCompressorNode`: −0,5 dB, joelho 0, razão 10, ataque de 1 ms, volta de 60 ms) para o que sobrar. Ele tem duas manias, e as duas são tratadas: adianta a análise em 6 ms (daí o atraso no outro ramo, para os dois ficarem juntos e a troca não soar oca) e soma um ganho fixo (daí o "acerto").
- **Trocar de curva:** 30 ms para o volume e 30 ms para os filtros. O volume que desce vai na frente; o que sobe, depois. **Ligar e desligar:** 40 ms de um ramo para o outro. Nada estala nem passa do volume de antes.
- **O limitador começa abaixado** e leva uns 100 ms para soltar. Um som constante de −160 dB o acorda antes de a música chegar: em silêncio, o navegador nem o põe para trabalhar.
- **A intensidade** multiplica os 10 valores (`scale`). 0 é o mesmo que desligar.
- **Comparar** (1.9.13; `V.eq.compare`, o terceiro valor de `set`): "Sem a curva" passa para o ramo direto, com os filtros prontos para a volta, **no volume que a música tem com a curva**. Sem isso, a mais alta das duas sempre pareceria a melhor. A conta (`V.curvas.loud`) é a média do que a curva faz em cada terço de oitava, pesada pela energia da música ali e pelo ouvido (a curva K da norma BS.1770). A energia vem de um analisador que só escuta (`hear`, algumas vezes por segundo, com uma curva em uso); antes de ele ouvir alguma coisa, vale a de uma música comum, que pode errar até 3 dB. Volta sozinho à curva ao mudar de música, de tela ou de curva.

As medidas estão em `docs/HISTORICO.md`, "Versão 1.8".

### 19.6 Quando o caminho existe

`createMediaElementSource` não tem volta: depois dele, o `<audio>` só sai pelo Web Audio, até recarregar. Por isso ele só acontece com alguma curva em uso (`V.som.use`: ligado, intensidade acima de 0 e uma regra com curva que não seja plana, ou uma curva sendo experimentada).

1. **`wake()`**, dentro do toque que começa a música: cria o contexto e o põe para andar. Os navegadores só deixam depois de um gesto.
2. **`ready()`**, antes de a música ganhar o arquivo: espera o contexto andar e o limitador soltar, até meio segundo, e passa o `<audio>` para cá. Se não der tempo, a música começa sem a curva, e ela entra depois (`watch`).
3. **`V.eq.swap()`**, junto com o arquivo: a curva da música nova. O evento `track` vem antes, com o nome dela na tela, e ali só muda o que se mostra: até o arquivo chegar, quem toca é a anterior.
4. **Pausada por 4 s**, o contexto dorme (`suspend`), para não gastar bateria nem segurar a saída de som. O play acorda.
5. **`watch()`** insiste quando o navegador para o contexto sozinho (uma ligação, a troca do fone), e **`guard()`** olha a cada 5 s se o relógio dele anda: com o `<audio>` passando por ali, uma parada deixaria a música muda sem pausar. Depois de uma falha na saída de som, é preciso um `suspend()` antes do `resume()` (`lift`, 1.9.12, seção 5.6).

Os sons do aparelho (15.12) não passam por aqui: têm um contexto só deles.

### 19.7 Telas (`js/equalizador-tela.js`)

- **A página** (`#equalizador`) tem três partes: `tab` na rota diz qual, e `q` guarda a busca. **A janela** "Equalização" é a mesma escolha para uma música ou um artista, de qualquer lugar: menus, a etiqueta de "Tocando agora" (`#np-eq`) e do Modo CD (`#fx-eq`), o botão da barra (`#b-eq`).
- **O alvo** é `'t:' + id` da música, `'a:' + nome` do artista ou, desde a 1.9.13, `'l:' + lista` (`'l:album:<id>'`, `'l:playlist:<id>'`, `'l:genre:<chave>'`, `'l:liked'` ou `'l:sel'`, as músicas marcadas).
- **Uma lista** (`group`) não tem regra dela. A janela diz o que já toca ali ("9 com rock, 3 sem curva"), e "Todas as 12 músicas" grava uma regra para cada (`V.curvas.chooseMany`), como se a pessoa escolhesse uma por uma, num bloco com o nome da lista. "Só as 3 sem curva" não mexe nas outras. "Tirar a curva" (`dropMany`) tira as regras de música, e as do artista voltam a valer. Uma música que entrar depois na playlist não ganha a curva: a janela avisa.
- **Tocar numa curva não grava** (`pick`): ela soa na música que toca (`V.eq.attempt`) e espera a pessoa dizer onde usar. Sair da tela, fechar a janela ou trocar de música larga a curva experimentada.
- **Pintar por pedaços** (`paint`, `put`): cada parte só é trocada quando o HTML dela muda, e o foco volta ao mesmo botão. Assim, a música que troca não interrompe quem está mexendo. A página inteira só é montada ao entrar nela (6.1).
- **As curvas próprias** (1.9.1; `ownRules`, na aba Curvas) são os valores escritos na regra de uma música. Por não terem nome, até a 1.9 elas só apareciam em "Onde cada curva toca", e a conta do alto dizia menos do que a pessoa tinha. Agora o título diz quantas há de cada tipo, e `data-key="kind"` troca os cartões (`UI.route.own`). A regra de um artista com valores próprios também conta. A busca por "própria" continua achando as regras delas. `V.curvas.count` devolve `{ curves, own, rules }`, e é dele que sai a frase da aba Arquivo e das cópias; em Ajustes, a soma das duas.
- **Os números embaixo do desenho** (`columns`): um valor de cinco letras ("+14,5") leva a classe `l`, que no celular o deixa um pouco menor. Dois vizinhos assim não cabiam nas colunas, e com a intensidade abaixo de 100% isso é comum.
- **O editor** (`edit`) trabalha numa cópia (`ed.gains`) e chama `attempt` a cada passo. Segurar − ou + repete. Sair com mudanças pergunta (`hold`, em `UI.dialog`). Se a curva mudou por fora com ele aberto (outro aparelho), não passa por cima: oferece salvar com outro nome.
- **O desenho do editor** (`bindGraph`, 1.9.13) se arrasta: cada coluna é uma faixa, e o ponto anda junto com o mouse ou o dedo. Um arrasto é um passo só para desfazer; Esc, ou um gesto que o sistema toma, devolve a curva de antes. A escala não encolhe com um ponto na mão. Numa janela baixa de celular, o desenho é só desenho, e o dedo rola a tela. Quem usa teclado ou leitor de tela tem os controles logo embaixo.
- **Pedir a uma IA** (`askAI`, 1.9.13): `V.curvas.request` escreve o pedido, com até 150 músicas (as sem curva, ou todas; as mais ouvidas primeiro), o fone (`kv` `eq:fone`), as curvas que já existem e o formato. A pessoa copia, leva à IA que preferir e cola a resposta, que passa pelo resumo de sempre. O app não fala com nenhuma IA.
- **No celular**, o editor ocupa a tela inteira e acompanha a parte que sobra do teclado (`visualViewport`, `--vh`).

### 19.8 Entre aparelhos

O texto inteiro não serve para juntar: com os dois lados mudando, um apagaria o outro. Cada curva com nome e cada regra é um **item**, com a hora da última mudança e em que aparelho foi (`sync:eq`).

- **`stamp`** compara o texto com os itens de antes: o que mudou ganha a hora de agora (sempre maior que a da versão trocada, mesmo com o outro relógio adiantado), e o que sumiu fica marcado como apagado.
- **`join`** junta dois conjuntos: em cada item, a mudança mais nova. Uma regra cuja curva foi apagada sai. A ordem das trocas não importa: todos chegam ao mesmo resultado.
- **`bring`** leva o resultado ao texto daqui com o mesmo `paste`: a ordem, os comentários e os blocos daqui ficam.
- **Pelo caminho:** operação `eq { i: [[chave, item]] }`, em pedaços de até 6 mil letras, com as curvas antes das regras que as usam e as apagadas depois. O estado completo leva todos os itens. O que chega é conferido (`cleanEq`): a chave precisa sair da própria linha.
- **Versões diferentes:** quem entende curvas diz `eq: 1` no recado e no `hi`. Um par numa versão anterior confirma a operação sem usá-la, e ela sairia do diário: por isso nada vai até ele dizer que entende. Aí vão todas, uma vez (`shareEq`, `pair.eq`).
- **Sem espaço para gravar** (1.8.1): o recado já conta como recebido e não vem de novo, então o par fica marcado (`pair.need`), e a próxima conexão compara tudo. Se foi a própria comparação completa que não coube, não: ela se repetiria inteira a cada "estou aqui".
- **Antes de receber**, fica uma cópia. O que chega sozinho dentro de uma hora vale uma cópia só, para não empurrar as da pessoa para fora.
- Ligado, desligado e intensidade não passam.

### 19.9 Limites

- Safari e Firefox não foram testados. Sem Web Audio, a música toca, e a curva não.
- O desenho é o de 48 kHz. Noutras taxas da placa de som, os agudos saem um pouco diferentes dele: em 44,1 kHz, até 0,5 dB numa curva comum e 2,1 dB com +15 em todas as faixas.
- O equalizador é da Trilha: não muda o som de outros apps nem o do sistema.

## 20. Letras da internet (`js/letras.js`, 1.9)

A busca, opcional e desligada no começo, preenche as letras que faltam. A fonte é o [LRCLIB](https://lrclib.net), um acervo aberto, sem conta nem chave, feito para players. Fontes e limites em `docs/REFERENCIAS.md`.

### 20.1 Pedidos

- **`fetch` direto:** o LRCLIB manda `Access-Control-Allow-Origin: *`, então não precisa do iframe das capas (14.1). Os pedidos vão com `credentials: 'omit'` e `referrerPolicy: 'no-referrer'`, e sem cabeçalho nenhum a mais. O navegador acrescenta sozinho o `Origin` (o endereço do site). O servidor do LRCLIB anota o nome do programa, se ele vier num cabeçalho (`Lrclib-Client`); a Trilha não manda, de propósito.
- **Só saem** o título, o artista principal e a duração em segundos. O álbum não vai: não faz falta.
- **`/api/get`** (título, artista e duração): uma resposta curta, com o registro mais antigo que tem o mesmo título e o mesmo artista e até 2 s de diferença. **`/api/search`** (título e artista, ou `q`, no diálogo): até 20 registros.
- **`send(url)`** devolve os dados, ou `null` quando o LRCLIB não tem. Um 404 só vale como "não tem" se vier em JSON com `name`: a página de erro de um proxy ou a de entrada de um Wi-Fi não pode marcar a biblioteca inteira como sem letra. Os outros erros são `'rede'` (sem resposta), `'fora'` (resposta estranha ou erro do servidor) e `'limite'` (429 ou 503). No `'limite'`, `get` espera o que o servidor pediu (`Retry-After`), tenta três vezes e desiste com `'fora'`.
- **Os testes** trocam `V.letras.send` ou respondem por `https://lrclib.net/**` (`tests/lrclib.mjs`). Nenhum fala com o serviço de verdade.

### 20.2 Qual letra serve (`split`, `judge`, `find`)

- **`split(título, artista)`** separa o que muda a letra do que não muda. "Sol (feat. Lua) [Ao Vivo] - 2011 Remaster" vira `{ base: 'Sol', full: 'Sol [Ao Vivo]', ver: 'vivo' }`. `VERSIONS` são as versões com outra letra ou outros tempos (ao vivo, acústica, remix, demo, instrumental, karaokê, acelerada, lenta, reprise); `NOISE`, o que se joga fora (participações, remasterização, edição do disco, "clipe oficial", ano). "(Part. 2)" fica: é outra música.
- **`judge(registro, música)`** exige o mesmo título (`base`), a mesma versão e o mesmo artista principal (`sameArtist`: "Lua", "Sol feat. Lua" e "Sol, Lua" servem para Lua; "Lua e Sol" e "Lua & Sol" são a mesma dupla). Devolve `lyr` 2 (com os tempos), 1 (só o texto) ou 0 (instrumental).
  - **Os tempos só valem** com a duração a até 3 s da do arquivo (`NEAR`) e com o último verso antes do fim da música. Fora disso, entra só o texto.
  - **Com outra duração,** o título tem de ser igual por inteiro (`full`): "Sol (Parte 2)" não pode dar o texto de "Sol".
- **`find(música)`** pergunta primeiro ao `/api/get`. Se a resposta tem os tempos, acabou. Senão (não achou, só o texto, ou um crédito escrito de outro jeito), pede a lista ao `/api/search` e fica com a melhor: com tempos, depois do mesmo álbum, depois a de duração mais parecida.

### 20.3 Busca da biblioteca (`run`, `look`)

- **Ordem:** a música que está tocando, as mais ouvidas, as curtidas e o resto. Uma de cada vez, com 250 ms entre elas (`GAP`). A música que começa a tocar no meio da busca passa na frente (`playing`, meio segundo depois do evento `track`, para quem pula várias seguidas não gerar um pedido para cada uma).
- **Quem é procurada** (`needs`): as que não têm letra ou têm só o texto. Não entram os exemplos, as que já acompanham, as que a pessoa decidiu (`mine`, `own`, `off`) e as procuradas há menos de 30 dias (`AGAIN`), a não ser que a duração tenha mudado: a das tags pode estar errada, e o player a corrige ao tocar.
- **Quando:** ao ligar, 5 s depois de abrir o app, 9 s depois de a biblioteca mudar e quando a internet volta (`online`). Se a biblioteca mudar no meio de uma busca, outra começa quando ela termina, só com o que chegou (`late`, 1.9.13): até a 1.9.12, essas músicas esperavam o app abrir de novo.
- **Quando não dá:** sem resposta, a busca para na primeira música; com três respostas estranhas seguidas, também. Nada fica marcado, e ela tenta de novo em 2 minutos (`PAUSE`). Se a letra não couber no aparelho, para e diz por quê, até a pessoa pedir ou abrir o app de novo.
- **Uma cópia parada** (18) não busca.
- **Evento `lyrics`** (id da música): a procura começou ou terminou, ou a letra mudou. Se for a da música atual, `verso.js` lê a letra de novo e avisa as telas com o evento `letra` (seção 21).

### 20.4 O que fica guardado (`L.setLyrics`, `fileLyrics`, em `js/library.js`)

- **No store `lyrics`:** `{ id, text, own? }`. `own` é o texto que veio no arquivo, guardado quando outra letra toma o lugar dele.
- **Na música:** `lyr` (0, 1 ou 2) e `lyrWeb` `{ k, at, d, ref }`: o que se sabe, quando, a duração que a música tinha na procura e o número do registro no LRCLIB.

| `k` | Significa | A busca mexe? |
| --- | --- | --- |
| (sem `lyrWeb`) | nunca foi procurada | sim, se `lyr` for menor que 2 |
| `auto` | a busca achou | só se veio sem os tempos, depois de 30 dias |
| `none` | o LRCLIB não tem (ou não tem uma melhor que o texto do arquivo) | depois de 30 dias |
| `inst` | é instrumental, segundo o LRCLIB | depois de 30 dias |
| `mine` | a pessoa escolheu, na lista ou num `.lrc` | nunca |
| `own` | a pessoa preferiu a do arquivo | nunca |
| `off` | a pessoa tirou a letra | nunca |

- **Reler o arquivo** (`fileLyrics`: a pasta adicionada de novo, um arquivo editado): `mine` e `off` ficam; `auto` fica se a música é a mesma e o arquivo não traz uma letra com os tempos. O texto do arquivo vai para `own`. Fora disso, vale o arquivo: sem letra nele, a que estava guardada sai, para não passar por "a do arquivo".
- **A música pode sair no meio:** `setLyrics` confere de novo, depois de cada espera do banco, se ela continua na biblioteca. Gravada depois de apagada, ela voltaria ao reabrir, sem o arquivo.
- **Entre aparelhos:** uma música nova leva a letra e o `lyrWeb` (16.6). As que o outro já tem ele mesmo busca, e uma letra trocada à mão não passa. O backup não leva letras.

### 20.5 Telas

- **Painel "Letra" sem letra** (`emptyHTML`), pelo estado da música (`stateOf`):

| Estado | O que diz | Botão |
| --- | --- | --- |
| `oferta` (busca desligada) | Sem letra; o que a Trilha pode fazer e o que vai para a internet | Buscar letras na internet |
| `busca` | Buscando a letra… | |
| `rede` | Sem internet | |
| `fora` | A busca não respondeu | Tentar agora |
| `disco` | Falta espaço | Tentar de novo |
| `nada` | Letra não encontrada | Procurar com outro nome |
| `inst` | Instrumental | Procurar com outro nome |
| `off` | Você tirou a letra desta música | Buscar letra |
| `''` (exemplos, artefato) | De onde vêm as letras dos arquivos | |

- **Diálogo** (`pick`): "Trocar", embaixo da letra; "Trocar letra…" ou "Buscar letra…", no ⋯ da música que está tocando. A lista vem com as que acompanham na frente e, entre elas, a de duração mais parecida; a duração igual à do arquivo fica em destaque. Também abre um `.lrc`, volta à do arquivo (`own`) e tira a letra. Funciona com a busca desligada: é um pedido da pessoa.
- **Modo CD:** o botão "Letra" aparece também sem letra. Com a busca desligada, pergunta se quer ligar; senão, abre o diálogo.
- **Embaixo do nome da música,** em "Tocando agora" (1.9.3): o mesmo motivo, em poucas palavras (`whyNot`): "Buscar letras na internet", "Letra não encontrada", "Instrumental". Clicar abre o painel.
- **Ajustes → Letras:** a chave da busca, a chave "Letra no player" (6.3.1), o andamento (`#lyr-status`; o leitor de tela só lê o fim, não cada número) e "Procurar de novo", que aparece quando falta alguma letra.

### 20.6 Dentro do artefato

`V.letras.available` é o mesmo `V.art.available` (14.5): `false` dentro de um iframe ou com `window.claude`, onde o navegador bloqueia os pedidos. Nada é oferecido, Ajustes explica, e o diálogo só abre um `.lrc`.

### 20.7 Limites

- As letras são escritas pela comunidade do LRCLIB: uma ou outra vem com erro ou fora do tempo. O caminho é "Trocar". Ainda não dá para adiantar ou atrasar uma letra.
- Uma versão com a mesma duração e outra gravação pode vir com os tempos um pouco fora.

## 21. A letra na tela (`js/verso.js`, 1.9.3)

Tudo o que é da letra que acompanha a música mora aqui: que letra é a da música atual, que verso está sendo cantado e como ela se desenha. As telas só dizem **onde** e **quando** querem a letra. Até a 1.9.2, `ui.js` e `fluxo.js` liam a letra e procuravam a linha cada um por conta própria, e as duas telas discordavam.

`verso.js` é carregado depois de `player.js` e antes de `ui.js` e `fluxo.js`. Sem `document` (no Node), só exporta as contas.

### 21.1 O que ele sabe

| Em `V.verso` | O que é |
| --- | --- |
| `id` | A música desta letra. Entre uma música e outra, ainda é a de antes: a tela não pisca vazia |
| `lines` | Os versos, `[{ t, s }]`, ou `null` se a letra não tem os tempos. `s` pode ter duas linhas (o verso e a tradução) |
| `text` | A letra sem os tempos |
| `i` | O verso que está sendo cantado; −1 antes do primeiro |
| `has()` | A música atual tem letra, de um jeito ou de outro |
| `at(t)`, `lineAt(linhas, t)` | O verso no instante `t`. `at` acende 0,15 s antes, que é como o ouvido espera |
| `lit` | A tela do aparelho está presa acesa por causa da letra |
| `watch({ paint, sync, lit })` | Para quem desenha a letra do próprio jeito (o encarte do Modo CD, 15.5): avisa quando a letra chega ou muda e a cada verso novo, e pergunta se a tela deve ficar acesa |

**Quando ela é lida:** no `track`; no `lyrics` da música atual; e no `library`, se o que se sabe da letra da música atual mudou (pasta relida, outro aparelho). Depois de ler, emite **`letra`** (id), e cada tela arruma o que está em volta: `paintVerso` em `ui.js`, `paintLyr` em `fluxo.js`.

**O relógio é de quem está na frente:** o laço de `ui.js` ou o de `fluxo.js` chama `tick()`, que só redesenha quando o verso muda. No meio de um arrasto, chamam `tick(t)` com o ponto em que o dedo está; por isso a letra acompanha a barra também com a música pausada.

### 21.2 O rolo: `V.verso.rolo(caixa, { on, none, end, lit })`

A letra inteira, que anda sozinha.

- `on()`: a caixa está à vista e, agora, é da letra (em "Tocando agora", o mesmo `#np-panel` serve à fila e aos detalhes). `none(música)` e `end(música)`: o HTML para quando não há letra e o que vem depois do último verso. `lit()`: com ela aberta, a tela não apaga.
- **Cada verso é um botão** (`.ln`) que leva a música até ele. Só um entra no Tab; ↑ e ↓ andam entre eles.
- **Rolar com o dedo, a roda ou o teclado** pausa o acompanhamento por 4 s.
- **Onde o verso cantado fica** (`center`): numa caixa baixa, até uns 260 px, no alto; numa alta, a um terço dela. Quando a caixa muda de tamanho, ele volta ao lugar. Nos últimos versos, a letra já está inteira na tela: ela para, e a marca desce (1.9.10). Não há um espaço em branco depois do fim.
- **As pontas** (`edges`, 1.9.10): `--fade-top` e `--fade-end`, de 0 a 1, dizem quanto da letra está escondido de cada lado (64 px já valem 1), e o degradê tem esse tamanho. No começo e no fim, não há degradê: a letra encosta no nome e na barra. São registradas com `@property`, sem herança.
- **O tamanho da letra** é do CSS: `--ln`, limitado pela altura da caixa (`min(--ln, max(17px, 13.5cqh))`).

### 21.3 A legenda: `V.verso.legenda(elemento, { on, text })`

A legenda tem só o verso atual (`.v-now`). É um botão que abre a letra inteira.

- **A caixa tem altura fixa, no CSS:** duas linhas no computador e três no celular. O verso fica no meio dela (`justify-content: safe center`; 1.9.10). O comprido diminui até 14 px; se nem assim couber, vira uma linha só.
- **Uma linha só** (a classe `one`, no HTML, ou uma caixa em que não cabem duas): o verso que passa da largura corre para o lado enquanto é cantado, com a duração do próprio verso, e para quando a música pausa.
- Na troca de verso, `write()` informa se sobram pelo menos 0,6 em abaixo do texto centralizado. Se a subida cortaria o texto, a entrada anima só a opacidade. A preferência por movimento reduzido desliga ambas as animações.
- `text()` determina se aparece a primeira linha quando a letra não tem tempos.

### 21.4 Onde cada uma está

| Elemento | Tela | Tipo |
| --- | --- | --- |
| `#np-verso` | Embaixo do nome ou, com fila ou detalhes no lugar da capa, embaixo do painel | legenda |
| `#np-panel` | "Tocando agora", aba Letra | rolo |
| `#bar-verso` | O player, em todas as outras telas | legenda, uma linha |
| `#fx-all` | Modo CD, letra inteira no lugar do CD | rolo |
| `#fx-lyr` | Modo CD, embaixo do artista | legenda |
| `#fx-verso` | O mini player do Modo CD (estante, Faixas e "A seguir") | legenda, uma linha |

**Para pôr a letra em mais um lugar:** uma caixa de tamanho fixo no HTML e no CSS, uma chamada de `rolo` ou de `legenda`, e o grupo certo em `tests/verso.mjs`. O passo a passo está nas receitas do `AGENTS.md`.

### 21.5 Regras

- **Embaixo da capa e do nome, nunca ao lado.** Foi a pessoa que pediu.
- **A letra nunca empurra nada.** A caixa tem tamanho fixo, que sai da janela; o texto é que se ajeita dentro dela. `tests/verso.mjs tamanhos` confere em 13 tamanhos de janela, com versos de uma palavra a várias linhas.
- **Um botão da letra não tem `aria-label`:** o nome dele, para o leitor de tela, é o próprio verso.
- **A tela acesa** (`awake`, com `navigator.wakeLock`): só com a música tocando, a página à vista e uma letra aberta de um jeito que peça isso (`lit`). No player, não.

## 22. Compartilhar trecho (`js/trecho.js`)

`#np-share` ("Tocando agora") e `#fx-share` (Modo CD) chamam `V.trecho.open(t)` pela ação `share-clip`, de `js/app.js` (1.9.10; antes, era um item do ⋯). Os dois mostram só o ícone com o nome acessível “Compartilhar trecho”. `UI.paintTrack` esconde os dois quando não há música. **Meus vídeos** continua no ⋯ e em Ajustes. O diálogo guarda título, artista, capa local e letra para a faixa escolhida. A reprodução pode continuar. O recorte usa `V.verso.lineAt` com o relógio do próprio áudio, sem alterar o verso do player.

- O cartão e o vídeo usam os mesmos índices de início e fim na lista de versos com texto. A seleção aceita até cinco versos vizinhos. `canvas.toBlob` produz o PNG do cartão.
- Na letra sincronizada, `cutFromLyrics()` recupera as marcas originais e conserva as pausas entre os versos selecionados. O áudio começa na primeira marca escolhida. A referência para o fim é a marca seguinte à última, mesmo que ela esteja vazia, ou o fim da faixa. O relógio da gravação consulta apenas essas legendas, sem a antecipação de 150 ms da tela do player. Um verso pode durar menos de um segundo.
- A margem automática é de até 0,5 s. Fica em zero se o último verso selecionado ou o seguinte durar menos de um segundo. Se a primeira marca após a seleção for uma pausa, a margem automática cabe na pausa. A pessoa pode mudar a margem em passos de 0,25 s entre zero e 3 s, dentro da faixa e dos 30 s. A lista de legendas continua restrita à seleção.
- Acima de 30 segundos a pessoa precisa reduzir a seleção. Se um verso sozinho exceder esse limite, o vídeo usa os primeiros 30 segundos e a janela avisa. Sem letra sincronizada, o texto fica fixo e o intervalo pode ser ajustado entre 1 e 30 segundos.
- `V.player.currentFile()` dá a mesma referência usada pelo player. Se a música ainda não abriu, `L.getFile` lê o arquivo da biblioteca quando a pessoa pede o vídeo. `decodeAudioData` precisa abrir a faixa toda em memória. Por isso o limite é de 64 MiB e 8 minutos em celular ou aparelho de pouca memória, 128 MiB e 15 minutos nos demais. `AudioBufferSourceNode.start` recorta o áudio na origem. Uma fonte constante de valor zero mantém a entrada ativa por 120 ms após a última amostra, no mesmo relógio do áudio. Isso permite ao gravador completar o último pacote antes de parar. O arquivo pode incluir uma pequena fração de segundo de silêncio no fim. Não há microfone, câmera ou captura de tela.
- `MediaRecorder` escolhe um formato compatível entre MP4 e WebM. O vídeo com os versos já desenhados pode ser visto antes de enviar. Abrir a prévia pausa a música. Ao parar, ela volta se ainda for a mesma. Mudar os versos ou o intervalo descarta apenas a prévia atual. Cancelar, ocultar a página ou fechar o diálogo interrompe a gravação. Num navegador que não grava vídeo (`movieType` vazio), o diálogo oferece só o cartão, sem os botões de formato (2.0.1).
- `ready` monta o `File` em memória. `actions` solicita o download do vídeo por `V.plat.saveFile` e chama `navigator.share` no mesmo toque em **Compartilhar** quando `canShare` aceita o arquivo. Nenhuma espera pelo banco ou pelo download pode consumir a ativação do toque antes de abrir o seletor. Cancelar o seletor não desfaz o pedido de download. O navegador pode pedir confirmação ou bloquear a gravação sem informar o resultado.
- O primeiro download solicitado vale para a prévia aberta. Um reenvio usa o mesmo arquivo. **Baixar vídeo** permite repetir o download manualmente. Compartilhar o texto ou o cartão não baixa nada. Os APKs 2.0 e 2.1 recebem uma página HTML local com o arquivo em base64 e um botão de download. O compartilhamento de texto continua disponível no 2.1.

### Meus vídeos (1.9.7)

Ao compartilhar ou baixar um vídeo, `remember` usa `V.store.putMany` para gravar duas chaves em uma transação no `kv` de `vitrola`. `video:info:<id>` guarda o título, artista, intervalo, nome do arquivo, tamanho, data e identificador. `video:arquivo:<id>` guarda o próprio `File`. O identificador começa pelo instante em milissegundos. A mesma prévia reaproveita a promessa da gravação. Se a gravação falhar, o download continua disponível e uma nova tentativa manual pode repetir a gravação.

`V.trecho.videos()` busca só o intervalo das chaves `video:info:` e o percorre em ordem inversa. `watch` lê o vídeo escolhido sob demanda. A reprodução independe do arquivo musical original. Fechar a janela libera a URL temporária do vídeo. A exclusão confirmada remove o par de chaves com `delMany`. Os arquivos do sistema ficam intactos. As cópias são locais, independentes do backup em JSON, da sincronização e da limpeza da biblioteca. Apagar os dados do site pode removê-las.
