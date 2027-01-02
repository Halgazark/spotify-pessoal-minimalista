# AGENTS.md: guia para IAs que forem trabalhar na Trilha

Leia este arquivo inteiro antes de mudar qualquer coisa: é a fonte de verdade sobre regras, estrutura e convenções. Se a sua ferramenta cortou o texto no meio, leia o resto direto do disco. Os outros documentos:

| Documento | Para quê |
| --- | --- |
| [`COMECE-AQUI.md`](COMECE-AQUI.md) | A porta de entrada: onde mexer para cada tipo de mudança, que teste rodar, como entregar e o que nunca fazer |
| [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) | Como cada parte funciona por dentro. Leia a seção da parte que vai mudar |
| [`docs/DESIGN.md`](docs/DESIGN.md) | Cores, medidas, componentes e o tom do texto. Leia antes de mudar algo visual |
| [`docs/HISTORICO.md`](docs/HISTORICO.md) | O que cada versão mudou e por quê. Procure nele o nome da parte que vai mudar: as decisões estão lá |
| [`docs/REFERENCIAS.md`](docs/REFERENCIAS.md) | Os projetos e as páginas que serviram de inspiração ou de prova |
| [`README.md`](README.md) | O manual de quem usa |
| [`android/LEIA-ME.md`](android/LEIA-ME.md) | Os dois apps para Android |

## Resumo

1. **O que é:** um player de música pessoal que roda no navegador. A pessoa adiciona os próprios MP3/FLAC/M4A/OGG/Opus/WAV e ouve por álbuns, artistas, playlists e busca.
2. **Como é feito:** HTML, CSS e JavaScript puros, **sem build, sem dependências e sem servidor**. Abre direto do `index.html` (inclusive por `file://`). Num endereço `https` (GitHub Pages, por exemplo), vira app instalável (PWA) no celular e no computador, que abre sem internet: `manifest.json`, `sw.js` e `js/pwa.js`.
3. **Onde ficam os dados**. O IndexedDB `vitrola` guarda metadados, capas, rótulos, letras, playlists e, no modo cópia, o áudio. A pessoa pode exportar trechos. As três buscas na internet e a conexão entre aparelhos têm controles separados, todos opcionais. A regra 9 detalha o que cada recurso envia.
   - O app se chamava **Vitrola** até a versão 1.2 e virou **Trilha** na 1.3 (a primeira publicação da 1.3, por algumas horas, se chamou **Onda**). Os nomes internos `vitrola` ficaram de propósito: o banco IndexedDB, a chave `localStorage` `vitrola:player`, o cache do service worker e o id `vitrola-musica` do seletor de pasta. **Não troque:** a pessoa perderia a biblioteca, o estado do player ou a pasta lembrada. Backups com `app: 'vitrola'` ou `'onda'` continuam aceitos.
4. **Como o código se fala:** cada arquivo de `js/` pendura um módulo em `window.V` (`V.u`, `V.nativo`, `V.store`, `V.tags`, `V.lib`, `V.repetidas`, `V.art`, `V.letras`, `V.retro`, `V.qr`, `V.nostr`, `V.rede`, `V.sync`, `V.player`, `V.emenda`, `V.verso`, `V.curvas`, `V.som`, `V.eq`, `V.demo`, `V.ordem`, `V.ui`, `V.views`, `V.montar`, `V.disco`, `V.rotulo`, `V.rotulo.web`, `V.cd`, `V.passagens`, `V.ruidos`, `V.viagem`, `V.fluxo`, `V.plat`, `V.trecho`, `V.pwa`, `V.devices`, `V.copia`, `V.eqTela`; `js/rio.js` e `js/encarte.js` completam `V.fluxo`). Os módulos conversam por eventos (`V.on` / `V.emit`).
5. **Duas interfaces (versão 1.4):** a **Clássica** (barra lateral, telas, player embaixo) e o **Modo CD** (`js/fluxo.js`, `js/disco.js`, `js/rotulo.js`, `js/rotulo-web.js`, `js/cd.js`, `js/passagens.js`, `js/ruidos.js`, `js/rio.js` e `js/encarte.js`), em tela cheia por cima dela. A pessoa escolhe em Ajustes, pela tecla V, pelo botão de CD ou, no Modo CD, pelo fim do ⋯.
6. **Aparelhos conectados (versão 1.5):** o celular (Android) com as mesmas músicas do computador, pareado por QR code, e as mesmas curtidas, playlists, contagens, tocadas recentemente, Retrospectiva e, na 1.8, curvas do equalizador nos dois. Motor em `js/sync.js`, telas em `js/aparelhos.js`. Seção "Aparelhos conectados (versão 1.5)", em `docs/HISTORICO.md`. Na 1.6: o celular lê o código pela própria Trilha ("Ler código") e, quando a conexão direta não abre, a tela diz por quê e o que fazer (o caso comum, um roteador sem multicast, se resolve com a permissão da câmera).
7. **Apps para Android (APK):** são dois, em `android/`. O de `android/app` (versão 1.6, APK 1.0.1) não tem código: abre o site num Trusted Web Activity do Chrome (biblioteca androidbrowserhelper do Google) e divide a biblioteca com ele. O de `android/player` (versão 1.7.1; no código, 2.8.7, `versionCode` 6; o instalador que a pessoa tem é o 2.0, `versionCode` 5) abre o mesmo site num WebView e toca a música ele mesmo, para o Android mostrar o símbolo da Trilha, e não o do Chrome; a biblioteca dele é outra. Os dois se atualizam com o site. **O nome do APK é o da Trilha com que ele saiu,** e não uma conta à parte: em dezembro de 2026 houve um 2.1, um 2.2 e um 2.3 antes do 2.0. Quem decide se ele entra por cima é o `versionCode`, que só cresce, e quem diz o que ele sabe fazer é o número da ponte (`PONTE`, em `android/player/build.gradle.kts`; no código, 2.5; no 2.0, 2.2). **O app nunca pede o som ao Android** (`requestAudioFocus`): o WebView já pede, os dois disputariam, e a música pararia logo depois de começar. Foi o defeito do 2.3. Seções "App para Android (APK, versão 1.6)" e "Versão 1.7.1", em `docs/HISTORICO.md`, e `android/LEIA-ME.md`.
8. **Uma Trilha por vez em cada aparelho (versão 1.6.1):** as cópias abertas no mesmo navegador dividem o armazenamento e o id de aparelho conectado. No Android, contam o APK, o app instalado pelo Chrome e as abas; no computador, a janela do app e as abas. Só uma cópia fica ativa (`js/copias.js`, `V.copia`). As outras mostram um aviso com "Usar aqui", não gravam nada e não falam com a rede. Antes, as duas respondiam ao outro aparelho, e a conexão direta caía. Seção "Uma Trilha por vez (versão 1.6.1)", em `docs/HISTORICO.md`.
9. **A permissão de rede local do Android (versão 1.6.2):** desde o Android 17, um app só fala com os aparelhos do mesmo Wi-Fi se a pessoa permitir "Dispositivos por perto". A Trilha roda no Chrome, então quem precisa da permissão é o Chrome. Sem ela, a conexão direta não abre, e nem o navegador nem o Android avisam. `js/rede.js` (`V.rede`) descobre se a permissão falta e a pede (botão "Permitir no Android"), e `js/aparelhos.js` explica nos dois aparelhos. Seção "Permissão de rede local do Android (versão 1.6.2)", em `docs/HISTORICO.md`.
10. **Versão 1.7:** uma tela para montar playlists (`js/montar.js`), com sugestões da própria biblioteca, seleção de várias músicas e arrastar até a barra lateral; a letra inteira e o descanso do Modo CD (o rio de cartões daquela versão saiu na 2.0); o aleatório que só liga o modo; o Início refeito; o Voltar do Android; as capas que sumiam ao receber músicas; e a conexão direta que tenta de novo sozinha.
11. **Versão 1.7.1:** uma busca por defeitos no app inteiro, com um teste para cada correção; a prova, medida, de que o som sai igual ao do arquivo; e o segundo app para Android.
12. **Versão 1.7.2:** o que acontece com a biblioteca quando o aparelho fica sem espaço.
13. **Versão 1.8:** o equalizador. As curvas e as regras ficam num texto só, o mesmo que a pessoa cola e exporta, e a curva troca sozinha a cada música. O texto e as regras em `js/curvas.js`, o som em `js/som.js`, o estado em `js/equalizador.js` e as telas em `js/equalizador-tela.js`.
14. **Versão 1.8.1:** outra busca por defeitos no app inteiro, com um teste para cada um dos 31 corrigidos. Os que mais importam: no celular, rolar a tela com o dedo em cima de um controle mudava o valor dele, e tocar no nome do artista numa lista não tocava a música; Enter ao colar o link de conexão a cancelava; e, ao limpar a biblioteca no meio de um envio, algumas músicas voltavam.
15. **Versão 1.9:** a busca de letras na internet (`js/letras.js`, `V.letras`), no LRCLIB, opcional e desligada no começo: ligada, preenche as letras que faltam na coleção inteira e as guarda no aparelho. E o volume em "Tocando agora", no computador.
16. **Versão 1.9.1:** o equalizador conta também as curvas próprias, e uma limpeza das telas: um nome por tela, menus sem o que já está à vista, a ordem das listas num botão só no celular, a seta de voltar que sempre leva a algum lugar e Ajustes mais curto.
17. **Versão 1.9.2:** a barra do player sem o botão de tela cheia (a capa faz o mesmo) e sem nada por cima do tempo da música, e os gêneros em cartões neutros, com a mesma cor em todos os lugares.
18. **Versão 1.9.3:** a letra que acompanha a música à vista em todas as telas, nas duas interfaces, **sempre embaixo da capa e do nome da música, nunca ao lado**, e sem nunca mudar a capa de tamanho; e mais uma busca por defeitos e problemas de uso na Clássica e no Modo CD. A letra é toda de `js/verso.js` (`V.verso`).
19. **Versão 1.9.4** mostra apenas o verso atual junto da capa. Pelo menu da música, `js/trecho.js` prepara um cartão ou um vídeo com áudio e letra no próprio aparelho.
20. **Versão 1.9.5** mantém a seleção de até cinco versos seguidos no cartão e no vídeo. Com letra sincronizada, a própria seleção determina o recorte do áudio e as legendas.
21. **Versão 1.9.6** dá até meio segundo de margem para o canto terminar. O ajuste **Final** muda só o fim do áudio. Os controles livres de início e fim continuam reservados para a letra sem marcações. Antes de fechar a gravação, mantenha a entrada ativa com silêncio para completar o último pacote de áudio.
22. **Versão 1.9.7** solicita o download do vídeo ao tocar em Compartilhar e guarda uma cópia local em Meus vídeos. Gerar a prévia não baixa nem arquiva. Em Tocando agora, parte do espaço que sobrava abaixo do verso aumenta a capa e o restante se divide entre as margens. A entrega de cada versão inclui o ZIP completo, mesmo com publicação direta.
23. **Versão 1.9.8 e APK 2.2** mantêm o anúncio de presença e as novas tentativas com a página oculta. O serviço de recebimento do Android só acompanha uma transferência real e tem prazo para desligar. Preserve a compatibilidade com as versões anteriores e o comando **Parar**. A distribuição independente usa outro pacote, chave separada e biblioteca própria. Veja `android/LEIA-ME.md`.
24. **Versão 1.9.9:** o celular procura na rede de casa o computador que esconde o endereço (`seek`, em `js/sync.js`; `docs/ARQUITETURA.md`, 16.14): a conexão direta abre sem depender da câmera, do microfone nem de o Wi-Fi entregar multicast ao celular. Quando não abre, a tela diz se a Trilha do celular está fora da tela, se os dois estão em roteadores diferentes, e tem um botão com os passos, "O que fazer". Ao mexer na conexão, rode `conexao` e, no Linux, `tests/rede.mjs` nas duas ordens.
25. **Versão 1.9.10:** fecha os vãos em volta da letra **sem tirar o lugar dos versos compridos**: duas linhas no computador e três no celular, na medida de 3.323 versos de verdade (`docs/DESIGN.md`, "Onde fica"). O verso curto fica no meio desse lugar, e só o que nenhum verso usa vai para a capa ou se divide entre as partes. Ao mexer nessas medidas, rode `node tests/verso.mjs vazios`: ele aponta um vão e também um lugar pequeno demais. **Compartilhar trecho** saiu do ⋯ e virou um botão na cor de destaque, nas duas interfaces.
26. **Versão 1.9.11:** o **aleatório** ganhou regras claras, decididas pela pessoa (`docs/ARQUITETURA.md`, 5.1): um sorteio puro, cada música uma vez só, e no fim ele para. Não mude nenhuma sem ela pedir; `node tests/ordem.mjs aleatorio` confere todas. **"A seguir"** se arruma com o mouse, o dedo e o teclado, nas duas interfaces (`js/ordem.js`), o ▶ do que está tocando é ⏸, a playlist que toca acompanha as mudanças nela, a busca encontra playlists, e a **onda do Modo CD** ficava guardada no aparelho, com a da próxima música já pronta (até a 2.1).
27. **Versão 1.9.12:** a música **não para mais em silêncio** com a janela minimizada ou a tela apagada (`docs/ARQUITETURA.md`, 5.6). O player sabe se era para haver som (`wants`): quando não há, ele resolve sozinho (passa pelo que não abre, religa a saída de som no mesmo ponto) ou para e deixa o motivo na tela, à espera da pessoa. No celular, `js/emenda.js` segura a notificação do sistema entre uma música e outra. Ao mexer em `js/player.js`, `js/som.js` ou `js/emenda.js`, rode `node tests/segundo-plano.mjs`: é o único teste com a página escondida de verdade (o Playwright sempre finge que ela está à vista).
28. **Versão 1.9.13:** a **mesma música em mais de um arquivo** aparece uma vez só (`js/repetidas.js`; `docs/ARQUITETURA.md`, 4.4 e 16.15). As cópias idênticas saem sozinhas, depois de comparadas inteiras; as outras ficam escondidas até a pessoa apagar. `L.tracks` tem só as que aparecem: um id que vem de fora (histórico, diário, outro aparelho, backup) passa por `L.find` ou `L.shown`. No **equalizador**, comparar com e sem a curva no mesmo volume, a mesma curva num álbum ou numa playlist, arrastar no desenho e pedir curvas a uma IA. E o **timer** para parar de tocar (`P.sleepIn`).
29. **Versão 1.9.14** acrescenta a visualização simples da Clássica. Em Tocando agora, tocar na capa alterna os detalhes. O estado `simple` de `npGo` mantém a capa, o título, o artista, o verso sincronizado, a barra e os três controles principais. Dura até voltar à tela completa ou fechar Tocando agora.
30. **Só a faixa atual no aparelho**. Em Tocando, deixe o CD sozinho, sem miniaturas, nomes ou atalhos das faixas vizinhas, inclusive ao arrastar. Mantenha os botões Anterior e Próxima, os gestos e a fila A seguir. A coleção continua com as caixas lado a lado. Confira com `fluxo:disco` e `fluxo:uso`.
31. **Preferência permanente para o Modo CD**. A pessoa quer uma experiência próxima de manusear um CD físico, com caixa de acrílico, encarte, teclas, visor, centro transparente e reflexos. A impressão deve representar a edição e se ajustar ao disco automaticamente. Preserve as fotos de rótulos, use a arte da própria capa quando necessário e dispense a marca da Trilha no disco. Evite vinil, desenhos sorteados e capas simplesmente recortadas em círculo.
32. **Modo CD 1.9.23**. A busca opcional de fotos de CDs fica em Ajustes, junto das buscas de letras e capas. Preserve a prioridade da escolha local e da foto da mídia embutida na música. **Personalizar CD** ajusta só o rótulo. A caixa e o aparelho compartilham a mesma impressão. Gire a tinta em velocidade de leitura com desfoque angular e mantenha o fundo fixo. A luz não gira com a tinta: desde a 2.4, a pedido da pessoa, ela balança devagar por cima dela (item 48). O giro lento causou enjoo e a exposição de uma volta inteira pareceu parada. Na pausa o rótulo volta a ficar legível. Respeite movimento reduzido. Folhear os CDs não interfere no áudio. Preserve as chaves `fluxo` e `trilha:fluxo`. O gerador opcional `tools/cd.mjs` cria `css/cd.webp` com Node e FFmpeg quando o material muda.
33. **Versão 1.9.18 e APK 2.3** abrem o Modo CD na coleção de CDs. `js/encarte.js` separa a caixa escolhida da faixa que toca. Mantenha a experiência de CD, sem vinil. Depois de uma ligação, quem devolve a música é o sistema: no iPhone, a página retoma quando o `navigator.audioSession` avisa (`P.interrupted`); no Android, o navegador e o WebView pausam e voltam sozinhos, e a página só anota (`away`, 2.0.1). **Não mande `espera` ao app nem peça o som por ele.** A pausa, o timer, o fone desconectado e a perda permanente cancelam a volta. Rode `encarte`, `fluxo`, `interrupcao` e `segundo-plano`.
34. **Versão 1.9.24:** a busca de rótulos de CD não para mais em "Serviço ocupado". O MusicBrainz anda sempre cheio e recusa a maior parte dos pedidos, de todo mundo: a Trilha insiste no mesmo pedido, procura até 8 álbuns numa busca só e, quando para, continua de onde estava (`docs/ARQUITETURA.md`, 15.6, "Busca opcional"). **Não volte a desistir na primeira recusa, nem a recomeçar a fila.** `js/disco.js` acha o CD dentro da foto: a borda dele cai na borda do disco da Trilha, e o furo, no eixo. No encarte, a letra impressa acompanha a música, sem puxar quem lê outro trecho. Ao mexer nisso, rode `rotulos.test`, `disco.test` e `encarte`.
35. **Versão 2.0:** o Modo CD foi redesenhado porque a pessoa o achou "com muita informação". **Uma fileira em cima, o objeto no meio, um bloco só embaixo**, em todas as telas dele, e cada função num lugar só (`docs/DESIGN.md`, "Modo CD"; a tabela de para onde foi cada coisa está em `docs/HISTORICO.md`). **Não ponha mais um botão à vista** sem antes procurar o lugar dele no 🔍 **Procurar** (achar e ordenar CDs, artistas, playlists e músicas) ou no ⋯ (o que se faz com o que está na tela). A caixa e o disco têm um tamanho só por janela. Ao mexer nisso, rode `encarte`, `fluxo`, `ordem`, `verso`, `timer`, `situacoes` e `e2e`.
36. **Versão 2.0.1:** as correções de uma revisão feita por outra IA sobre a 1.9.24, cada uma conferida antes e com uma etapa de teste que falha na 2.0. O que mudou, o que ficou de fora e por quê está em `docs/HISTORICO.md`. Dela ficaram três regras: **o que acompanha a música na tela usa `u.pacer`**, que só acorda quando algo muda (e na hora, com o evento `time`), e não um laço a cada quadro; **nada que se toca ou se lê fica embaixo do entalhe ou das barras do sistema**, nos quatro lados (`env(safe-area-inset-*)`; confira com `node tests/situacoes.mjs entalhe`); e **um aparelho cheio avisa** (`store-full`), em vez de perder em silêncio o que a pessoa fez. **Mexeu em sombra, fundo ou camada? Olhe a foto da tela** (`tests/fotos.mjs`) e rode `node tests/situacoes.mjs pintado`: uma sombra por cima de um botão não muda nenhuma medida dele, e quase saiu assim nesta versão.
37. **Versão 2.0.2:** a ordem da Coleção voltou a ficar à vista, num botão ao lado do 🔍 (`#cd-sort`). A 2.0 a tinha guardado dentro de Procurar, e a pessoa não a achou mais: "Sinto falta da possibilidade de ordenar minha coleção". É a exceção ao item 35, e só na Coleção: **não a esconda de novo.** Escolher ali leva ao primeiro CD da ordem nova; em Procurar, a estante fica no CD em que estava. Com o timer ligado, não cabe mais nada no alto num celular. Ao mexer nisso, rode `encarte` e `fluxo:telas`.
38. **Versão 2.0.3 (tablet):** num tablet Android grande, o Chrome abre os sites no modo computador e **diz que é um Linux**. Por isso, **quem precisa saber se é Android usa `u.ANDROID`, e quem escreve um texto sobre este aparelho usa `u.kind()`** (`'celular'`, `'tablet'` ou `'computador'`), e nunca o `userAgent` direto nem a palavra "celular" solta. O botão que mostra o código tem um nome só, "Conectar outro aparelho", com ou sem aparelho conectado: as instruções do outro aparelho falam dele. Mexeu numa tela? Olhe também os tamanhos de tablet (`node tests/fotos.mjs <pasta> 800x1280t 1280x800t 980x1568t 960x600t`) e rode `node tests/situacoes.mjs tablet`. E **nada que aparece sozinho (um aviso, o progresso de um envio) fica na frente de um controle**: um "Desfazer" dura 8 segundos, e num tablet em pé cobria os cinco botões de tocar. Um menu, que a pessoa abriu, passa por cima do aviso. Confira com `node tests/situacoes.mjs avisos`.
39. **Versão 2.0.4:** uma revisão do que mudou da 2.0 à 2.0.3. **Num arquivo com ID3 na frente, o áudio começa depois dele** (`off`), seja qual for o formato: quem lê M4A, Ogg ou WAV recebe `off`, como o FLAC e o MP3. **Com mais de um ID3, cada um é lido à parte** e vale o primeiro; dos outros vem só o que falta nele. E no Modo CD, **a volta de Tocando ao encarte ou à estante (`offReturn`) sobrevive a "A seguir"**, e `select()` apaga a marca de que o encarte veio de Tocando (`from`). Ao mexer em `js/tags.js`, rode a parte byte a byte de `tags.test` também sem os arquivos de áudio: `node tests/tags.test.mjs <pasta com um expected.json vazio>`.
40. **Versão 2.1 (o movimento do Modo CD):** a pessoa pediu um estudo de melhorias de animação e interface, viu uma prévia de cada uma e escolheu as 13. **Toda passagem tem volta, e a volta é o caminho da ida ao contrário** (`js/passagens.js`), menos a caixa que se abre (item 48). **A tela muda primeiro, de uma vez, e o movimento vem por cima**: nenhum estado espera uma animação, e um toque no meio dela vale na tela nova. **A caixa anda o mesmo que o dedo**, e quem põe cada uma no lugar parada é o CSS, com as mesmas contas do gesto (`--n1`, `--n2`, `--way` no CSS, `pose()` no gesto): mudou uma pose, mude nos dois. O trilho e a capa ao lado do nome do álbum são exceções, escolhidas por ela, à regra de não pôr mais nada à vista (item 35): o trilho só aparece ao passar os CDs. Ao mexer nisso, rode `passagens`, `encarte` e `fluxo`.
41. **Versão 2.1.1.** A barra segmentada do Modo CD (`#fx-seek`) usa o relógio do player. Os segmentos são só o desenho. O arrasto é contínuo e tem 44 px de altura. Com o CD visível, o tempo decorrido ou restante fica no visor. Com a letra inteira, o tempo decorrido reaparece à esquerda da barra. O mini player usa o mesmo controle como um traço fino. Confira com `fluxo:barra`, `fluxo:uso`, `verso`, `passagens` e `e2e`.
42. **Versão 2.1.2.** A abertura só libera o app depois de ler o banco e restaurar o player. Ao reler uma pasta, compare as ausências com o conjunto anterior à importação e descarte confirmações de leituras antigas. Na restauração, só conte o que ficou gravado. As falhas de leitura do diário precisam chegar à tela e à exportação. Para um teste no computador, use `python3 tools/empacotar.py --teste` e confira o `index.html` extraído.
43. **Versão 2.2.** `UI.cdPage` guarda o histórico da Clássica enquanto o Modo CD usa as páginas de `V.views`. Para abrir uma página completa, use `UI.go(v, { page: true })`. A navegação pelo disco continua usando os encartes. Ao acrescentar uma seção principal, inclua o destino em `destinations()` de `js/fluxo.js` e em `tests/modo-cd.mjs`.
44. **Versão 2.2.1.** Em Letras, `F.reading` reserva a linha do mini player para o encarte. Fora da aba, a legenda segue as preferências de quem ouve. A troca de discos só anima com Tocando à vista. Os dois botões de compartilhar usam só o símbolo e conservam o nome acessível. A transferência aparece no cabeçalho ou no ⋯ dos players. Reserve `#task` para a importação local.
45. **Versão 2.2.2.** Prepara a Trilha para celulares de outras pessoas. No Android, `L.canLink()` é falso e “Adicionar pasta” copia: não volte a vincular pastas lá, mesmo com o seletor que o Chrome ganhou. `job.unsaved` conta as músicas que o navegador não guardou; a falta de espaço continua em `job.quota`. No iPhone, `V.pwa.homeFirst()` põe a instalação antes das primeiras músicas: um botão novo que traga músicas para a aba precisa passar por ele, sem nenhuma espera entre o toque e a escolha dos arquivos. Confira com `library.test`, `situacoes:android,iphone,disco`, `conexao` e `e2e`.
46. **Versão 2.2.3.** A Trilha tem duas edições com o mesmo código: a do dono, no endereço de sempre, e a dos amigos, em `https://ouvir-trilha.github.io/app/`, com uma página de entrada em `/` (`amigos/`). Só o `index.html` muda de uma para a outra, e é de lá que saem `V.site` e `V.amigos` (`docs/ARQUITETURA.md`, 13.8). **Não escreva o endereço do site em outro arquivo.** **O site dos amigos só recebe uma versão depois que a pessoa a aprova.** Lá, as imagens do Deezer aparecem sem ficar guardadas (`V.art.keeps`). E as janelas que conectam aparelhos avisam que as bibliotecas se misturam, nas duas edições. Mexeu em `amigos/`, em `tools/empacotar.py`, no `<head>` do `index.html` ou no que depende da edição? Rode `amigos`.
47. **Versão 2.3.** A pessoa viu um estudo com 16 ideias, uma prévia de cada, e escolheu oito (`docs/HISTORICO.md`). As regras do item 40 valem para todas: a tela troca primeiro, e nenhum estado, foco ou Voltar espera uma animação acabar.
   - **No Modo CD:** a caixa abre, com a tampa e o berço, e o disco sai dela (`unbox`, em `js/encarte.js`); ao tirar outro CD da caixa, o aparelho lê o disco antes de tocar, e um toque em qualquer lugar pula a espera (`P.waiting`); no fim de um CD, o disco freia, e a última faixa continua na tela até alguém tocar de novo ou sair dali (`P.over`); e o miolo do disco é transparente.
   - **Os sons do aparelho** (`js/ruidos.js`) têm chave em Ajustes, e ela **vem desligada: não a ligue por conta própria** antes de a pessoa ouvir num celular de verdade que eles não param, não abaixam nem mudam a música (`docs/ARQUITETURA.md`, 15.12). **Um som do aparelho nunca toca com a música tocando.** Som novo passa por `can()`, que é quem garante isso. **Passar os CDs na Coleção não faz som, e os outros são baixos (2.8.2):** a pessoa ouviu no celular, achou os primeiros desnecessários e os outros "muito altos". O volume de todos é `ALL`, e `MIX` os deixa parelhos.
   - **Na Clássica:** a capa viaja do cartão até o alto da tela dele, e do mini player até Tocando agora (`js/viagem.js`); cartões e linhas respondem ao dedo (`.press`); e a capa menor no celular deixa mais músicas à vista.
   - Ao mexer nisso, rode `ouvir-cd`, `passagens`, `encarte`, `fluxo`, `segundo-plano` e `navegar:viagens`.
48. **Versão 2.4 (leveza e luz).** A pessoa pediu para otimizar o app, que travava na estante ao mudar de CD, e que o reflexo dos CDs se movesse. Quer as animações "muito bonitas, fluidas e otimizadas". Vale daqui em diante:
   - **O que muda a cada quadro é só `transform`, `translate`, `rotate`, `scale` ou `opacity`, numa peça que já é uma camada.** Nada de variável herdada, `@property`, `filter`, `-webkit-box-reflect` ou cor em transição numa peça grande. O fundo troca de cor em duas camadas que se cruzam.
   - **Trabalho pesado espera a tela parar** e vai em pedaços (`ripen` e `print`, em `js/encarte.js`; `V.cd.prepare`; `u.breathe`).
   - **O CD que toca fica no aparelho**, em pausa também: voltar à Coleção leva o disco, girando, até o mini player, e a caixa só abre para pôr outro CD (`put`). Não o devolva à caixa.
   - **A luz se move, e a tinta não gira com ela:** no plástico da caixa (`.cd-glare`), só quando a caixa anda, e no disco (`.cd-light`), enquanto ele toca, devagar e pouco. Com movimento reduzido, fica parada.
   - **A luz é de verdade e discreta (2.5).** A pessoa pediu: "O efeito precisa ser muito bonito, realista e reagir de forma correta" e "precisa ser sutil, nada extravagante". A força da 2.5 ficou fraca no celular ("Quero mais forte"), e a 2.5.1 quase a dobrou. Ela pediu para verificar também o realismo: a tampa é uma peça só, então a luz atravessa a lombada e a capa, e a tinta do disco parado segura a cor do metal. Na caixa, é o reflexo de uma janela, com o caminho que ele faria num plástico plano: vai para o mesmo lado da caixa, à frente dela, e sai pela borda. No disco, os leques apontam para a mesma luz. Antes de mudar um reflexo, pense em onde está a luz e em como a peça vira.
   - **Luz nenhuma se mexe do nada (2.4.1).** Na 2.4, a da caixa do meio ia e voltava com a estante parada, e a pessoa reclamou: "O brilho do cd agora ta mexendo sozinho loucamente". Antes de publicar um movimento que se repete, olhe a tela parada por um minuto, e não só um vídeo curto.
   - Ao mexer nisso, rode `passagens`, `encarte`, `fluxo:disco`, `ouvir-cd` e `modo-cd`, e olhe a animação em velocidade normal, não só os quadros.
49. **Versão 2.5.2**. Ao alterar a biblioteca, mantenha juntos o áudio, a ficha e a atualização da letra durante a importação. Uma coincidência de nome ou de tamanho não confirma o conteúdo. A restauração e a sincronização devem respeitar as diferenças de gravação, inclusive em playlists e no diário.
50. **Versão 2.6**. Preserve a diferença entre olhar outra caixa na Coleção e pôr outro CD no aparelho. No Modo CD, **Anterior** volta uma faixa com um toque. A regra dos três segundos continua para o botão da Clássica. A tampa fica fora do rotor e o visor continua sendo um botão. Confira `tests/novidades-26.mjs` e `tests/ouvir-cd.mjs`.
51. **Versão 2.7**. O visor e a tampa foram refeitos pelo desenho da prévia do estudo. O visor mede-se por `--v` e nunca cobre o nome do artista no disco nem muda de tamanho: o que ele diz ao ler um CD usa os mesmos segmentos (`say(kind)`), sem texto por cima. A tampa é só de `lid` (`js/fluxo.js`): parada, sem animação nem estilo, e o disco só gira com ela fechada. O reflexo dela é o das caixas da Coleção: se mudar um, mude o outro. Confira `fluxo:telas ouvir-cd passagens novidades-26`.
52. **Versão 2.8**. Um comando anda uma música só: a pessoa reclamou que "às vezes avança várias". Todo jeito novo de avançar passa por `P.next()` ou `P.prev()` uma vez por gesto, entra em `tests/avancar.mjs` e responde também a três toques seguidos com três músicas. No mini player e no disco, um arrasto só vale para a música em que começou. Em Ajustes, cada parte é uma página (`{ v: 'ajustes', id }`): para levar alguém a um controle, use `V.ui.openSetting(id)`, com o id da seção sem o `-set`. Uma parte nova entra em `PARTS` e em `PAGE` (`js/views.js`). **Ouvir** um CD começa da primeira música também com o aleatório ligado (`first`, em `playContext`); quem quer sorteio usa **Tocar no aleatório**. E, sem o aleatório, **Próxima** segue o CD que está no aparelho, também com a coleção inteira na lista (`row`, `lineUp` e `arrange`, em `js/player.js`). Confira `avancar novidades-26 navegar e2e ouvir-cd`. Um título com `overflow: hidden` e linha abaixo de 1,25 precisa da folga dos acentos, `padding` descontado em `margin` (2.8.1): a pessoa escreve em português, e o Ú saía cortado. Confira `acentos`.
53. **Versão 2.8.3**. Entre dois aparelhos, a cópia que veio de um deles é a mesma música que o arquivo de lá, mesmo quando ele muda (`copyOf`, em `js/sync.js`): nunca a trate como outra só porque o resumo do conteúdo é diferente. No Modo CD, só a coleção inteira (a origem `songs`) toca um CD de cada vez: o que a pessoa escolheu música por música vai com a origem `null`, na ordem dela. Confira `tests/sync.test.mjs` e `tests/revisao-283.mjs`.
54. **Idioma**. Toda a interface, os comentários e os documentos estão em português do Brasil.

54. **Versão 2.8.4**. Com o Android fora da tela, os novos lotes pedem uma faixa ou quatro capas por vez. A espera maior só vale para um canal aberto com músicas em trânsito. Confira o caso do Chrome sem ponte e os do APK em `tests/envio.mjs segundo-plano`. O backup em JSON não leva o áudio. Preserve as duas bibliotecas ao orientar a mudança para o APK.

55. **Versão 2.8.5**. Um álbum começa pela primeira música também na Clássica (`UI.playCtx`, `first`). Uma importação por vez: a nova espera (`turns`, em `js/library.js`), e só a mesma pasta lida de novo toma o lugar da que está em andamento. O `sw.js` tem dois lugares para a cópia do app (`SLOTS`), e a versão nova **nunca** é gravada no que está em uso: é isso que deixa abrir a de antes, inteira, enquanto a nova chega. Confira `tests/library.test.mjs`, `tests/revisao-285.mjs` e `tests/atualizacao.mjs`.

56. **Versão 2.8.6**. Um arquivo novo entra sem ser lido inteiro, com `late: 1` e sem `signature`; `checkFiles` (`js/library.js`) lê depois, um de cada vez. **A sincronização não fala de uma música com `late`**: não a oferece, não manda a curtida nem a escuta dela, e não baixa do outro aparelho uma do mesmo tamanho. Quando a conferência termina (`checked`), os dois comparam tudo. Quem usar `signature` precisa saber o que fazer sem ela: esperar por `L.checkFirst(ids, ms)` ou deixar para depois. As músicas de antes da 2.5.2, sem `signature` e sem `late`, continuam como estão: conferi-las só de um lado faria o outro baixar tudo de novo. Confira `tests/sync.test.mjs` (também com `CELULAR=` a versão de antes), `tests/library.test.mjs` e `tests/conferencia.mjs`.

57. **Versão 2.8.7**. As músicas passam nos dois sentidos com a Trilha fora da tela, onde o sistema deixa (`docs/ARQUITETURA.md`, 16.6). No Chrome do Android, só com uma música tocando: o som é o que dá a ele o serviço em primeiro plano. **Não toque áudio mudo ou baixinho para segurar a página:** áudio mudo não conta, e qualquer som tomaria a vez do app que a pessoa está ouvindo. No app de `android/player`, quem segura é `RecebendoService` e `Pagina`, da ponte 2.5 em diante (`V.nativo.keeps`). Fora da tela, o Android não deixa **ligar** o serviço, só mantê-lo: não o solte entre uma conexão e outra (`startGrace`, em `endSession`). Confira `tests/envio.mjs`.

58. **Versão 2.8.8**. **"Tocar no aleatório" vale só para aquela lista** (`P.lent`, `js/player.js`): o botão do aleatório é que vale para tudo. Passe `shuffle` a `playContext` só quando a pessoa pediu o sorteio, e nunca `shuffle: P.shuffle`, que pareceria um pedido. **Quando um toque passa por cima de uma música, a tela diz qual,** todas as vezes (`over`, `news`). **Um endereço não é uma música:** o navegador só conta à página o nome da pasta escolhida, e a "CD1" de um álbum chega igual à de outro. Antes de gravar um arquivo numa ficha que já existe, `take` pergunta a `V.repetidas.follows` se ainda é a mesma música; na dúvida, são duas. **Uma remoção só vale quando o banco a fez:** `store.delSongs` apaga a ficha, o áudio e a letra juntos, e o que ele recusar fica anotado e termina na abertura seguinte (`apagar`, `retro:apagar`). **`saveFile` num navegador é um download pedido, e não salvo** (`V.plat.sure()`). Confira `tests/revisao-288.mjs`, `tests/library.test.mjs`, `tests/sync.test.mjs` e `tests/retro.test.mjs`.

59. **Versão 2.8.9**. A fila segue a ordem da playlist que toca, quando a pessoa a muda (`reorder`, `js/player.js`; as regras estão em `docs/ARQUITETURA.md`, 5.1). Não vale para o aleatório nem para uma lista arrumada à mão em "A seguir". Confira `node tests/ordem.mjs reordenar`.

60. **Versão 2.8.10 (nenhum corte).** A pessoa pediu para conferir de novo todas as animações do Modo CD. **Nada some nem pula num quadro só**, nem quando um gesto vem no meio de outro: o que já andava parte de onde está, e o que sai se apaga. Uma passagem nova chama `X.begin()`, e as cópias da de antes acabam sozinhas; quem retoma a mesma no sentido contrário usa `{ hard: true }` e `X.seek`. Ao trocar de tela por um caminho novo, passe por `F.flip`: é ele que apaga a de antes (`X.echo`). Uma cópia com partes que a tela também tem vai por `X.veil`, à parte da página, e os ids não se repetem. Confira `movimento`, `passagens`, `encarte`, `verso` e `ouvir-cd`, e olhe a animação **interrompida**, não só a inteira.
61. **Versão 2.8.11 (os caminhos até a Coleção).** O que troca de uma vez os CDs da estante ou o encarte à vista (o artista, a volta a todos, a ordem, Procurar, o álbum da música que toca) passa por `renew(mudança)`, em `encarte.js`, e não por `select` ou `F.visual` direto. Ele apaga o de antes, traz o novo e deixa quieto o que continua no lugar; de outra tela, entrega a mudança a `F.flip`. Ao criar um caminho novo para a Coleção, filme-o **de cada tela de onde ele pode partir**: a 2.8.10 conferiu o nome do álbum e deixou passar o do artista. Confira `movimento`, `passagens`, `modo-cd`, `encarte` e `fluxo`.
62. **Versão 2.8.12 (a caixa toca).** A pessoa pediu que um toque na caixa do CD, na Coleção, o pusesse para tocar ou levasse a **Tocando**, e não abrisse o encarte: a caixa do meio faz o mesmo que **Ouvir** (`tapBox`, em `encarte.js`), e o encarte é só do botão **Encarte**. Não ponha de volta o encarte na caixa. **O segundo de dois toques rápidos não age na tela que o primeiro abriu** (`stray`, em `ui.js`): um botão que se redesenha ao ser tocado precisa de `data-act`, `data-go`, `data-book`, `data-mt` ou `aria-label`, para continuar a receber os toques seguidos. **`whole`, em `fluxo.js`, diz que a pessoa abriu a letra inteira; se ela está à vista, quem diz é `sung()`:** numa música sem letra, é o disco que está. Confira `caixa`, `revisao-2812`, `encarte`, `fluxo`, `ouvir-cd` e `avancar`.
63. **Versão 2.8.13 (a permissão do tablet).** O tablet da pessoa não recebia músicas, a permissão "Dispositivos por perto" estava negada, e a Trilha dizia "liberada". **O Android só barra os endereços da rede em que o aparelho está:** a conferência (`lanState`, em `sw.js`) e o pedido (`V.rede.ask`) usam a rede daqui, que a página descobre (`locate`), e nunca faixas de outras casas. **`ok` precisa de prova;** um pedido à espera não é uma. Sem prova, `report()` diz `talvez`, e as telas dizem "Pode faltar". Num tablet no modo computador, só o service worker sabe a versão do Android. Um teste que imita o sistema precisa barrar só o que ele barra: o `tests/rede.mjs` barrava tudo, e por isso o defeito passou da 1.6.2 à 2.8.12. Confira `permissao.test`, `conexao` e, no Linux, `tests/rede.mjs`.

## Regras de ouro

1. **Sem build e sem dependências.** Nada de npm, bundler, framework ou `import`/`export` no app: módulos ES não carregam por `file://`. Cada arquivo de `js/` é uma função autoexecutável no formato `(() => { const V = window.V; ... V.algo = {...}; })();`.
2. **Ordem de carregamento** (no fim do `index.html`): `util → nativo → store → tags → library → repetidas → artwork → letras → retro → qr → nostr → rede → sync → player → emenda → verso → curvas → som → equalizador → demo → ordem → ui → views → montar → disco → rotulo → rotulo-web → cd → passagens → ruidos → viagem → fluxo → rio → encarte → platform → trecho → pwa → aparelhos → copias → equalizador-tela → app`. No topo de um arquivo (na hora em que ele carrega) só se pode usar os módulos que vieram antes. Dentro de funções chamadas depois do boot, qualquer módulo pode ser usado.
3. **Escape de HTML.** Todo texto que vem de arquivo ou da pessoa (título, artista, álbum, nome de arquivo, nome de playlist, letra) passa por `u.esc()` antes de entrar em `innerHTML`, ou vai por `textContent`. O teste de ponta a ponta importa um arquivo com título `<img src=x onerror=...>` e falha se ele executar.
4. **Sem `alert`, `confirm` e `prompt`** (a plataforma de artefatos bloqueia). Use `UI.dialog`, `UI.confirmDlg`, `UI.promptDlg` e `UI.toast`.
5. **Texto da interface em pt-BR**, direto e simples, sem jargão técnico (veja "Tom do texto" em `docs/DESIGN.md`).
6. **Acessibilidade não é opcional:**
   - alvos de toque de pelo menos 44 px;
   - foco visível;
   - `aria-label` em todo botão que só tem ícone. Num botão com texto à vista, o nome repete esse texto ("30 min" dentro de "Vai parar de tocar em 30 min"): quem comanda por voz diz o que lê;
   - um texto que rola por dentro recebe o foco: `tabindex="0"`, `role="region"` e `aria-label`;
   - `role="switch"` com `aria-checked` nas chaves liga/desliga;
   - tudo precisa funcionar pelo teclado;
   - respeite `prefers-reduced-motion`;
   - o alto contraste do Windows apaga fundos e sombras: o que é desenhado só com eles (uma barra, uma chave, um "escolhido") entra no bloco `forced-colors`, no fim de `css/app.css`.
7. **Cores só por tokens CSS** (`--bg`, `--ink`, `--accent`...), definidos com `light-dark()` em `css/app.css`. Não crie cor solta. Não use nada que lembre a marca de um serviço real (nome, logo, o verde do Spotify).
8. **Navegação só com âncoras simples.** As únicas URLs com `#` são as telas de primeiro nível: `#inicio`, `#busca`, `#retrospectiva`, `#biblioteca`, `#albuns`, `#artistas`, `#musicas`, `#curtidas`, `#playlists`, `#equalizador`, `#ajustes`.
   - Telas de detalhe (álbum, artista, playlist, gênero, década, mix) **não** ganham âncora própria: ficam no histórico interno `UI.hist`.
   - Numa tela de detalhe, a âncora é a da seção dela (um álbum: `#albuns`). Quem sabe é `UI.hashName()`, e o ouvinte de `hashchange` só navega quando a âncora é outra. Não compare com "a última que o app escreveu": o aviso chega atrasado, e dois Voltar seguidos paravam na tela errada (até a 1.6.2).
   - Motivo: a plataforma de artefatos só aceita `#nome` simples.
9. **Local-first e sem rede.** Fora as quatro exceções abaixo, nenhuma requisição leva dados da biblioteca, e o app não pede nada de fora para funcionar: a fonte Figtree está em `fonts/` (licença SIL OFL, em `fonts/OFL.txt`). Não acrescente CDN, fonte ou script de outro endereço: além da privacidade, o app instalado precisa abrir sem internet.
   - **A primeira exceção é a busca de fotos e capas** (`js/artwork.js`, versão 1.4): opcional e desligada no começo. Ela manda ao Deezer só nomes (artista, álbum, título de música), de dentro de um `iframe` com `sandbox="allow-scripts"` (outra origem, sem acesso ao IndexedDB nem ao DOM do app), e só aceita endereços de imagem do servidor de imagens do Deezer (`L.webOk`). Detalhes em "Fotos e capas da internet (versão 1.4)", em `docs/HISTORICO.md`.
   - **A segunda exceção são os aparelhos conectados** (`js/sync.js` e `js/nostr.js`, versão 1.5), que só usam a rede quando a pessoa conecta um aparelho (o QR code) e enquanto houver um conectado. As músicas vão direto de um aparelho ao outro (WebRTC). Curtidas, playlists, escutas, as curvas do equalizador (1.8) e os convites da conexão passam por relays públicos da rede Nostr, sempre cifrados com AES-GCM pela chave do par (`seal`): nenhum nome de música, playlist, curva ou aparelho sai em texto aberto. O teste `tests/aparelhos.mjs` confere isso no relay. Os servidores STUN (Google e Cloudflare) só ajudam a achar o caminho da conexão direta. A câmera (1.6) só liga no celular, no leitor de código e, por um instante, no botão "Permitir a câmera": nenhuma imagem é gravada ou enviada; com a permissão, o Chrome põe o endereço do celular no Wi-Fi nos candidatos da conexão direta, que vão cifrados só para o outro aparelho do par. Detalhes em "Aparelhos conectados (versão 1.5)", em `docs/HISTORICO.md`.
   - **A conferência da permissão de rede local** (`js/rede.js` e `sw.js`, versão 1.6.2) faz parte dessa segunda exceção: com um aparelho conectado, num Android que pode exigir a permissão, o `sw.js` tenta abrir uma conexão com o roteador e com até 7 endereços vizinhos, na rede em que o aparelho está (até a 2.8.12, com 9 endereços de outras faixas). Nenhum dado vai junto, e nada disso sai para a internet.
   - **A terceira exceção é a busca de letras** (`js/letras.js`, versão 1.9): opcional e desligada no começo. Ela manda ao LRCLIB só o título, o artista principal e a duração, por `fetch`, sem cookies, sem referrer e sem cabeçalho a mais: nada diz que é a Trilha nem quem é a pessoa. Não acrescente identificação ao pedido. Detalhes em "Versão 1.9", em `docs/HISTORICO.md`.
   - **A quarta exceção é a busca de rótulos de CD** (`js/rotulo-web.js`, versão 1.9.22, refeita na 1.9.24). Só ligue por escolha em Ajustes. O MusicBrainz recebe os nomes do álbum e do artista, de até 8 álbuns por busca, e depois só ids. O Cover Art Archive recebe ids validados de edição e imagem, com fotos servidas pelo Internet Archive; se a resposta não chega por ele, os mesmos arquivos são pedidos direto ao Internet Archive (`archive.org`), também só com ids. Use HTTPS sem cookies e sem referência, um pedido ao MusicBrainz por vez, com pelo menos 1,1 s entre eles. Só aceite o tipo Medium aprovado de edição oficial em CD, e só a foto em que `js/disco.js` vê o CD inteiro. Os testes usam respostas simuladas.
   - Não acrescente outra fonte de imagens, de letras ou de dados, nem outro servidor, sem a pessoa pedir.
10. **Código original.** Os projetos de `docs/REFERENCIAS.md` foram só inspiração, e vários são GPL ou AGPL: **não copie código deles**.
11. **Testes passando antes e depois.** Mudou leitura de caminho, LRC ou agrupamento de álbuns? Acrescente um caso em `tests/library.test.mjs`. Mudou quais músicas são a mesma, ou o que passa de uma cópia para a outra? Um caso em `tests/repetidas.test.mjs` e, se passa pelos aparelhos, em `tests/sync.test.mjs`. Mudou o leitor de tags? Acrescente um arquivo em `tests/make_fixtures.py`. Mudou o texto das curvas ou a escolha da curva de uma música? Acrescente um caso em `tests/curvas.test.mjs`. Mudou qualquer tela? `node tests/situacoes.mjs telas` passa por todas, com nomes difíceis e em seis tamanhos, e acusa também o texto que passa da borda. Mudou algo em volta da capa ou da letra? `node tests/verso.mjs tamanhos` mede a capa com todas as músicas e todos os versos, em 13 janelas, e confere que a letra fica embaixo dela. **Mudou o que um aparelho diz ao outro?** Os aparelhos de uma pessoa nunca se atualizam na mesma hora: rode `tests/aparelhos.mjs` também com a versão publicada num deles (`CELULAR=` e depois `COMPUTADOR=`) e, no Linux, `tests/rede.mjs`, que fica fora da bateria. **Nenhum teste fala com servidores de fora:** a conexão entre aparelhos usa o relay de `tests/servidor.mjs`, e o Deezer, o LRCLIB, o MusicBrainz e o Cover Art Archive são simulados (`tests/navegador.mjs` bloqueia esses serviços em toda página que abre; quem precisa deles põe a própria resposta por cima). **Nenhuma letra de verdade** entra no código, nos testes ou nos documentos: elas têm dono.
12. **Chromium em contêiner precisa de locale UTF-8** (`LANG=C.UTF-8`). Sem isso, arquivos com acento no caminho chegam com tamanho 0. O `tests/e2e.mjs` já cuida disso, e o app recusa arquivos de 0 byte com erro.
13. **Bibliotecas grandes (20 mil músicas ou mais) precisam continuar leves.** Meça com `node tests/perf.mjs` antes e depois de mexer em `L.rebuild`, na busca, nas ordenações ou nas contas da Retrospectiva.
    - Nunca chame `toLocaleString` com opções (nem crie `Intl.*`) em código que roda uma vez por música: crie o formatador uma vez só, fora da função. Um único `toLocaleString` em `quality()` custava mais que todo o resto de `L.rebuild`.
    - Os campos de texto de uma música (título, artistas, álbum, gênero, ano, nome do arquivo) **nunca mudam no lugar**: reler o arquivo cria outro objeto. O texto da busca fica guardado por objeto (`WeakMap` em `library.js`) e depende disso.
    - `u.norm` guarda os textos curtos já convertidos. Use-o à vontade.
    - Durante uma importação, os índices são refeitos no máximo a cada 2 s, e a tela só se redesenha quando a pessoa para de rolar ou digitar.
14. **Contagem de plays e diário de escuta andam juntos.** Uma música conta uma vez por audição (regra em `player.js`). Recarregar a página no meio dela continua a mesma audição; voltar ao começo ou repetir abre uma audição nova. Detalhes em `docs/ARQUITETURA.md`, seção 5.5.
15. **App instalável: rede primeiro, e uma página nunca mistura versões.** O `sw.js` responde com a rede e usa a cópia guardada se a rede falhar ou se a página, com a versão nova inteira quando há uma, não chegar em 4 s.
    - Não troque por "cache primeiro": a versão nova deixaria de aparecer sozinha.
    - **Uma página, uma versão** (1.7.1). O GitHub Pages deixa o navegador guardar cada arquivo por 10 minutos, e até a 1.7 a página logo depois de uma versão nova misturava o `index.html` novo com scripts antigos. Agora os pedidos vão com `cache: 'no-cache'` (`ask`); quando o texto do `index.html` muda, o `sw.js` baixa o app inteiro, tudo ou nada (`renew`), e a página fica marcada com o lugar de onde saiu (`pages`), para todos os arquivos dela virem de lá.
    - **Dois lugares para a cópia** (2.8.5): `vitrola` e `vitrola-2`. A versão nova entra no que não está em uso, e só passa a valer com a marca `copia-inteira`, posta por último. Não grave por cima do que está em uso, nem apague os dois ao limpar: uma página aberta pode estar saindo dele. Se ela não chega em 4 s, abre a de antes, e a nova continua chegando (`waitUntil`) para a abertura seguinte.
    - **A cópia guardada só muda inteira** (2.0.1). Um arquivo do app que chega da rede serve a página, mas não entra sozinho na cópia: só na instalação ou em `renew`. Uma página de erro do servidor não toma o lugar do app (`good`). E o `sw.js` **nunca passa adiante o pedido da página** (`fetch(req)`): faz um novo, com o mesmo endereço (`ask`), senão o Chrome devolve a página que tinha guardada. E a limpeza só apaga as cópias da própria Trilha: no GitHub Pages, todos os sites de uma pessoa dividem o mesmo endereço.
    - **O número da versão está em dois lugares:** `V.versao` (`js/util.js`) e `<meta name="versao">` (`index.html`). Troque os dois a cada versão: sem mudar o `index.html`, o `sw.js` não percebe a versão nova. O `tests/atualizacao.mjs` e o `tools/empacotar.py` recusam números diferentes.
    - **Arquivo novo no app** (script, folha de estilo, ícone, fonte) entra na lista `SHELL` do `sw.js`, e script novo também no `index.html`. O teste de ponta a ponta confere `SHELL` contra as pastas.
    - O service worker só é registrado em `https` ou `localhost`, na janela principal e fora da plataforma do Claude (`js/pwa.js`). Por `file://` e dentro do artefato, nada disso liga.
    - Numa navegação, a cópia guardada sai por `saved()`, que tira a marca de redirecionamento. Servidores como o Cloudflare Pages trocam `/index.html` por `/`, e o navegador não abre uma página com uma resposta redirecionada. Não devolva `caches.match(...)` direto numa navegação.
    - O `sw.js` também responde à pergunta `rede-local` de `js/rede.js` (1.6.2). Os pedidos dessa conferência saem do próprio service worker e não passam pelo `fetch` dele.
    - Não use `<link rel="preload">` para a fonte: por `file://` o navegador bloqueia esse pedido e o console mostra erro (o `@font-face` sozinho funciona).
16. **A chave de assinatura dos APKs nunca entra no repositório nem no pacote.** `trilha.jks` e `android/keystore.properties` ficam com a pessoa; o `.gitignore` e o `tools/empacotar.py` os deixam de fora. É a mesma chave nos dois apps. Sem ela, um APK novo não instala por cima do antigo. O repositório é público.
17. **Nenhum APK sai sem os testes dele** (`cd android && ./gradlew testDebugUnitTest`, que roda os dos dois apps: `android/LEIA-ME.md`, "Testar"). O APK 1.0 compilava, passava no `apksigner` e no `aapt2` e mesmo assim fechava ao abrir: faltava no manifesto uma tela que a biblioteca liga. Toda tela que a biblioteca liga ou abre precisa estar declarada no manifesto.
18. **Uma cópia parada não grava nem fala com a rede** (versão 1.6.1, `js/copias.js`).
    - Com `V.copia.mute`, `V.store` recusa as gravações (`readwrite`) e `P.flush` sai sem gravar.
    - Gravação nova vai por `V.store`. Se precisar de `localStorage` ou de outro armazenamento, confira `V.copia.mute` antes.
    - Algo novo que fala com a rede, toca som ou segura um recurso do aparelho precisa parar em `lost()`, como já param `V.sync.sleep()`, a pausa do player (com ela, o caminho do equalizador dorme em 4 s) e `V.art.on = false`.
    - Nos testes, páginas no mesmo contexto do Playwright dividem o armazenamento: a página nova assume e a anterior para. Veja `tests/duas-copias.mjs` e o passo "Modo CD: aberto numa janela nova" do `tests/e2e.mjs`.

## Mapa dos arquivos

| Arquivo | Expõe | Responsabilidade | Funções principais |
| --- | --- | --- | --- |
| `index.html` | | Casca estática: barra lateral, topo, `#view`, fila, barra do player, abas do celular, tela "tocando agora" (`#np`), o Modo CD (`#fx`), `#task`, `#toasts`, `#layer`, `#drop` e os `<input type=file>` escondidos. No `<head>`: a versão, o endereço do site (`canonical`, 2.2.3), manifesto do app, ícones, `theme-color` claro e escuro e as metas do iPhone | Manifesto da plataforma em `#claude-artifacts-manifest` |
| `manifest.json` | | Manifesto do app instalável: nome, ícones (normal e *maskable*), cores, atalhos do ícone (Retrospectiva, Buscar, Curtidas), `file_handlers` (abre MP3, FLAC, M4A, AAC, OGG, Opus e WAV pelo sistema) e `launch_handler` `focus-existing` (uma janela só, um player só). Sem `id` de propósito: a identidade do app é o `start_url` | |
| `sw.js` | | Service worker: na instalação guarda os arquivos de `SHELL`; depois responde rede primeiro, com a cópia de reserva (nas navegações, sem a marca de redirecionamento), e cuida de cada página ter uma versão só (1.7.1). A pedido de `js/rede.js`, confere em silêncio se o sistema deixa este navegador falar com a rede local (1.6.2) | `SHELL`, `WAIT` (4 s), `ask`, `open`, `answer`, `renew`, `refresh`, `current`, `SLOTS`, `STAMP`, `pages`, `asks`, `saved`; `lanState`, `knock`, `androidVersion`, `PATIENCE` (1,5 s) |
| `css/app.css` | | Todo o visual: tokens, layout, componentes, quebras de tela. No topo, o `@font-face` da Figtree | |
| `fonts/` | | Figtree variável em dois recortes woff2: `latin` e `latin-ext`. O `@font-face` declara os pesos de 400 a 800; os arquivos vão de 300 a 900, se um dia precisar (amplie a faixa no CSS). Licença em `OFL.txt` | |
| `icons/` | | Ícones do app: `icon.svg` e `favicon-32.png` (aba), `icon-192/512.png` (normal), `maskable-192/512.png` (com fundo, para recorte do Android), `apple-touch-icon.png` (iPhone). Desenho em `docs/DESIGN.md`, "Ícone do app" | |
| `js/util.js` | `V.u`, `V.on`, `V.emit`, `V.versao`, `V.site`, `V.amigos` | DOM, escape, formatação, hashes, aleatoriedade com semente, cores, ícones SVG e o barramento de eventos. `V.versao` é o número da versão (também no `<meta name="versao">` do `index.html`). `V.site` é o endereço do site desta edição, e `V.amigos` diz se é a dos amigos: os dois vêm do `<head>` (2.2.3) | `$`, `$$`, `esc`, `fmtTime`, `fmtBytes`, `plural`, `norm` (sem acento e minúsculo), `cmp`, `hashId`, `hashBytes`, `debounce`, `throttle`, `rng`, `shuffle`, `daySeed`, `dominantColor`, `accentFrom`, `readText(arquivo)` (um texto em UTF-8, UTF-16 ou Windows-1252, 1.9), `icon(nome)`, `ANDROID` (também o tablet que se diz um Linux) e `kind()` (`'celular'`, `'tablet'` ou `'computador'`, para os textos), 2.0.3, `pacer(desenha)` (o que acompanha a música sem desenhar a cada quadro: `run`, `later(ms)`, `stop`, 2.0.1), `glide()` (`'smooth'`, ou `'auto'` com movimento reduzido) |
| `js/nativo.js` | `V.nativo` | A ponte com o app para Android que toca a música ele mesmo (1.7.1, `android/player`). Só liga quando existe `window.trilhaApp`. Imita a parte da Media Session que o WebView não tem, conta ao app o que toca, recebe os botões da notificação e do fone, o Voltar e o QR lido pelo app, guarda arquivos pelo Android e, no app 2.1 em diante, imita o `navigator.share`, que o WebView não tem | `on`, `save(nome, tipo, texto)`, `open`; as mensagens estão no topo do arquivo |
| `js/store.js` | `V.store` | IndexedDB com reserva em memória. Quem já tem biblioteca espera um banco lento (até 45 s) e tenta 3 vezes antes de desistir, com uma tela que explica (1.7.1); um banco fechado pelo navegador no meio do uso é reaberto. Com `V.copia.mute` (cópia parada), recusa as gravações, menos as com `force` | `init`, `all`, `get`, `put`, `putMany`, `del`, `delMany`, `clear`, `range(store, de, até)`, `delRange`, `kv(k, padrão)`, `setKv`, `estimate`, `free` (espaço livre, ou `null` quando o navegador não diz a verdade), `isFull(erro)` (a cota do site ou o disco cheio de verdade: são dois erros), `skip` (abre sem a biblioteca, só por agora), `persist`, `persisted`, `persistent` |
| `js/tags.js` | `V.tags` | Leitor de tags e duração sem dependências (ID3, Vorbis, MP4, RIFF). Com o campo `ARTISTS` (um valor por artista), ele substitui `ARTIST` | `parse(blob) → Meta`, `genreName`, `GENRES` |
| `js/library.js` | `V.lib` | Importação, capas, letras, separação de artistas (o critério do Spotify), índices (álbuns, artistas, gêneros, décadas), busca, curtidas, plays, playlists, pastas vinculadas, backup | `splitNames`, `creditsOf`, `creditNames`, `artistsOf`, `artistName`, `importEntries`, `classify`, `fromFileList`, `fromDrop`, `pickRoot`, `scanRoot(root, ask)` (`ask`: a pergunta quando some quase tudo da pasta), `unlinkRoot`, `rebuild`, `changed`, `search`, `dailyMix`, `rediscover`, `recentSources`, `suggest` (sugestões para uma playlist), `getFile`, `lyricsOf`, `setLyrics` (a única porta para gravar uma letra que não veio do arquivo, 1.9), `cleanLyrWeb`, `toggleLike`, `countPlay`, `createPlaylist`, `addToPlaylist`, `removeFromPlaylist`, `movePlaylistItems`, `setPlaylistIds`..., `held` e `sweepCovers` (limpeza de capas); com uma música em mais de um arquivo (1.9.13), `find(id)` (a música que aparece, dado o id de qualquer arquivo dela), `shown(id)` (o id dela), `any(id)` (o arquivo, apareça ou não), `album(id)`, `copies()`, `twinsOf(id)`, `dropCopies(ids)`, `setApart(id, sim)`; `exportBackup`, `importBackup`, `load`, `clearListening`, `clearAll` |
| `js/repetidas.js` | `V.repetidas` | A mesma música em mais de um arquivo (1.9.13): as regras (quais são a mesma, qual aparece), sem tela e sem banco, e a limpeza das cópias idênticas, conferidas byte a byte. Quem as aplica é `library.js` (`fold`), a cada `rebuild()` | `find(músicas, de saída)` → `Map` (cópia → a que aparece), `like(a, b)`, `same`, `grade(música)` (a qualidade num número), `equal(arquivo, arquivo)`, `clean()`, `start` (chamado no boot), `home` |
| `js/artwork.js` | `V.art` | Fotos de artistas e capas de álbuns pela internet (Deezer), opcional: busca automática, escolha manual ("Trocar foto…", "Trocar capa…"), imagem deste aparelho e as cópias guardadas no aparelho. Os pedidos saem de um `iframe` isolado, em JSONP | `init`, `start`, `setOn`, `run`, `offer`, `statusText`, `pick`, `keep`, `keepAll`, `findArtist`, `findAlbum`, `get`, `fetchBytes`, `available`, `keeps` (guarda cópias? na edição dos amigos, não), `on` |
| `js/letras.js` | `V.letras` | Letras pela internet (LRCLIB), opcional (1.9): a busca da biblioteca inteira, a escolha manual ("Buscar letra…", "Trocar letra…"), abrir um `.lrc`, o que o painel "Letra" diz numa música sem letra e o andamento em Ajustes | `init`, `start`, `setOn`, `run(de novo)`, `retry`, `look(música)`, `find`, `judge`, `split`, `sameArtist`, `needs`, `todo`, `stateOf`, `statusText`, `emptyHTML`, `sourceHTML`, `ask`, `pick`, `send` (os testes trocam), `available`, `on` |
| `js/retro.js` | `V.retro` | Diário de escuta (um registro por música ouvida, no store `kv`) e as contas da Retrospectiva, puras e testadas | `start`, `progress`, `end`, `flush`, `live`, `resume`, `load`, `clear`, `forget`, `exportData`, `importData`, `periods`, `defaultPeriod`, `bounds`, `topName`, `summarize` |
| `js/qr.js` | `V.qr` | Gerador de QR code, código próprio (ISO/IEC 18004): modo byte (UTF-8), níveis L, M, Q e H, versões 1 a 40, máscara escolhida pela pontuação da norma. Desenha em SVG, preto no branco, com `role="img"` e rótulo | `svg(texto, { ecl, border, label })`, `matrix(texto, { ecl, mask, version })` → `{ size, version, ecl, mask, get(linha, coluna) }` |
| `js/nostr.js` | `V.nostr` | Cliente mínimo da rede Nostr: chaves secp256k1 e assinaturas Schnorr (BIP-340) em `BigInt`, eventos (NIP-01), resposta ao `AUTH` (NIP-42) e um conjunto de relays com reconexão, fila de eventos e confirmação (`OK`) | `keys(semente)` → `{ sk, pub }`, `sign(sk, mensagem)`, `event(chaves, tipo, etiquetas, texto, criado)`, `pool(urls, { key, onEvent, onStatus, onEose })` → `{ sub, unsub, publish, wake, close, open }` |
| `js/rede.js` | `V.rede` | A permissão "Dispositivos por perto" do Android 17 (1.6.2): descobre se falta, sem mostrar aviso (pelo `sw.js`), e pede. Também sabe o sistema, o navegador e a permissão "Rede local" que o navegador dá ao site | `check()`, `ask()`, `offer()` (o mesmo, sem botão, ao conectar um aparelho), `works()` (uma conexão direta abriu), `saw(endereço)`, `report()` (`'falta'`, `'ok'`, `'talvez'` ou `''`), `unsure()`; estado em `state` (`'falta'`, `'ok'` ou `''`), `site`, `ms`, `os`, `ver`, `browser`, `android`, `asked`, `asking` |
| `js/sync.js` | `V.sync` | Aparelhos conectados, sem DOM: pareamento pelo link do QR, diário de saída de operações, recados cifrados nos relays, presença, conexão direta (WebRTC) com o estado completo e as músicas, junção das duas bibliotecas | `start`, `invite(onState)`, `join(código, onState, { signal, wait })`, `list`, `syncNow(id, fresh)` (com `fresh`, larga uma tentativa que ainda não abriu e recomeça), `sleep` (cópia parada: fecha as conexões e não abre mais), `shows()` (o navegador daqui mostrou o endereço na última tentativa? 1.9.9), `stop`, `setRule`, `unpair`, `reset` ("Limpar tudo": desconecta todos e espera o que estava sendo gravado), `excluded`, `forgetExcluded`, `receiving`, `ui` (ganchos das telas), `_t` (só para os testes) |
| `js/player.js` | `V.player` | Um único `<audio>`, que recebe o arquivo original. Sem curva no equalizador, não há nenhum efeito no caminho; com alguma, o som passa por `som.js` (1.8). Cuida de contexto, fila manual, aleatório, repetir, volume (100% desde a 1.7.1; no celular, quem manda é o botão do aparelho), ReplayGain, contagem de plays (e o diário), a próxima aberta antes da hora, o que fazer quando uma música não abre ou o som para (1.9.12), o timer para parar de tocar (1.9.13), a espera pela leitura do disco e o fim de um CD, no Modo CD (2.3), Media Session, estado salvo (com a audição em andamento; numa cópia parada, não grava) | `flush`, `playContext` (com `wait`, a música espera esses milissegundos, 2.3), `next`, `prev(mesmo depois de 3 s)`, `peek(dir)`, `toggle`, `seek`, `addToQueue`, `playNext`, `upcoming` ("A seguir": a fila e o resto), `playAhead(n)`, `removeAhead(n)`, `moveAhead(de, para)` (1.9.11), `setShuffle`, `cycleRepeat`, `sleepIn(minutos)` (ou `'end'`, no fim da música, ou `0`, não para mais; o estado está em `nap`), `setVolume`, `level(música)` (o ganho que vai para o `<audio>`), `setRG`, `restore`, `retry`, `time`, `duration`, `isPlaying`, `isOn` (o que o botão mostra: a pessoa quer que toque, mesmo com a música ainda abrindo), `isBusy` (era para haver som, também no instante entre duas músicas); do Modo CD (2.3): `waiting` (à espera da leitura do disco), `over` (a lista acabou, e a tela mostra o fim dela), `ending(src)` (quem diz se a tela mostra é `fluxo.js`), `rewind` (sair do fim) |
| `js/emenda.js` | `V.emenda` | Só no Chrome do Android (1.9.12): um segundo `<audio>`, com silêncio, segura a notificação do sistema na passagem de uma música para outra. Sem ela, o Chrome não pode tocar com a tela apagada | `hold`, `drop`, `needed` |
| `js/verso.js` | `V.verso` | A letra que acompanha a música, em qualquer tela (1.9.3). Só aqui se sabe qual é a letra da música atual e que verso está sendo cantado, e só aqui ela é desenhada, de dois jeitos: o **rolo** (a letra inteira, que anda sozinha) e a **legenda** (só o verso de agora), sempre em caixas de tamanho fixo, embaixo da capa e do nome da música. Também não deixa a tela apagar com a letra aberta | `rolo(caixa, { on, none, end, lit })`, `legenda(elemento, { on, text })`, `watch({ paint, sync, lit })` (só o aviso, para o encarte do Modo CD, que desenha a letra no papel), `tick(t)` (quem chama é o laço da interface que está na frente), `at(t)`, `has()`, `paint()`, `awake()`, `lineAt`; estado em `id`, `lines`, `text`, `i`, `lit` |
| `js/curvas.js` | `V.curvas` | O equalizador como texto, sem tela, sem som e sem banco (1.8): ler as curvas e as regras, escolher a de cada música, colar, excluir, renomear, exportar, a conta do som (a resposta dos 10 filtros e o quanto baixar antes) e a junção com outro aparelho. Nenhuma função muda a lista de linhas que recebe | `parse(linhas)` → `{ curves, rules, info, errors }`, `pick(regras, artistas, título)`, `paste(linhas, texto)` → `{ lines, changed, list, total }`, `choose`, `chooseMany` e `dropMany` (uma lista de músicas, 1.9.13), `request` (o pedido a uma IA), `loud` (quanto a curva muda o volume que se ouve), `save`, `rename`, `repoint`, `dropCurve`, `dropRule`, `drop`, `exportText`, `response`, `preamp`, `scale`, `items`, `stamp`, `join`, `bring` |
| `js/som.js` | `V.som` | O caminho do som com curva (Web Audio, 1.8): dois ramos, um que não muda nada e outro com volume de entrada, 10 filtros e limitador. Só existe quando alguma curva está em uso. Religa sozinho quando a saída de som falha (1.9.12) | `use` (há curva a usar), `wake` (dentro do toque da pessoa), `ready`, `set(valores, rápido, comparar)` (`comparar`: ouvir sem a curva, no mesmo volume, 1.9.13), `start`, `chain(contexto)` (o mesmo caminho num `OfflineAudioContext`, para medir), `routed`, `context` |
| `js/equalizador.js` | `V.eq` | O estado do equalizador (1.8): o texto gravado, a curva da música atual, ligar e desligar, a intensidade, a prévia do editor, as cópias anteriores | `load`, `commit(linhas, motivo)` (a única porta para mudar o texto), `of(música)`, `ofArtist(nome)`, `usage()`, `attempt(valores)`, `compare(sem)` (ouvir sem a curva, 1.9.13), `setOn`, `setPct`, `swap`, `restore`, `text`; estado em `lines`, `data`, `now`, `trying`, `bare`, `copies` |
| `js/demo.js` | `V.demo` | 6 álbuns de exemplo fictícios: capas desenhadas em canvas e áudio sintetizado na hora, no máximo dois ao mesmo tempo; letra sincronizada em "Manhã de Domingo" | `install`, `render`, `ALBUMS` |
| `js/ordem.js` | `V.ordem` | "A seguir" que se arruma (1.9.11), igual na fila da Clássica e na lista do Modo CD: arrastar com o mouse ou pela alça com o dedo, Alt + ↑ ↓ e Delete. Quem desenha a lista põe `data-n` em cada linha e a liga uma vez | `bind(caixa, { on, paint, focus, has })`, `move(de, para)`, `remove(n)`, `where(id, n)` (onde ela está agora), `busy()` (não redesenhe) |
| `js/ui.js` | `V.ui` (`UI`) | Navegação e histórico, o Voltar do Android, lista virtual de músicas (`VList`), seleção de várias, arrastar, cartões e prateleiras, menus, diálogos, toasts, barra do player, fila, tela "tocando agora", cor dinâmica, fluxo de importação, erros de reprodução, a resposta ao dedo (`.press`, 2.3) | `go` (com `from`, o que a pessoa tocou: é dali que a capa sai), `step`, `hashName`, `onBack`, `goBack`, `render`, `refresh`, `resolve`, `playCtx`, `ctxOn(ctx)` (é o que está tocando?), `playBtn` (o ▶ que vira ⏸), `mountList`, `sel`, `selIds`, `shelf`, `sourceCard`, `menu`, `trackMenu`, `aheadMenu(botão, n)` (uma música de "A seguir"), `napMenu` (o timer), `ctxMenu`, `playlistSub`, `newPlaylist`, `addTo`, `dialog`, `confirmDlg`, `promptDlg`, `closeDialogs`, `leaveTo(rota)` (o botão de um aviso que leva a outra tela: fecha as janelas antes), `toast`, `details`, `applyAccent`, `openNp(aba)`, `npGo(aba)`, `npUp`, `closeNp(já saiu da vista)`, `paintVerso`, `importFlow`, `addFolder` |
| `js/views.js` | `V.views` | As telas. Cada uma é `views.nome = (route) => ({ title, html, mount(el) })` | `inicio`, `busca`, `retrospectiva`, `biblioteca`, `albuns`, `album`, `artistas`, `artista`, `musicas`, `curtidas`, `playlists`, `playlist`, `genero`, `decada`, `mix`, `ajustes`; também define `UI.setSort`, `UI.sortItems` (as ordens de uma lista, para o menu), `UI.setQuery`, `UI.KEYS`, `UI.keysHTML`, `UI.retroPeriod`, `UI.retroSave`, `UI.retroIds`, `UI.vizTable`, `UI.repeated` (a janela "Músicas repetidas", 1.9.13) |
| `js/montar.js` | `V.montar` | A tela de montar uma playlist (1.7), um diálogo que abre também por cima do Modo CD: nome, de onde tirar músicas (sugestões, recentes, novas, curtidas, álbuns, artistas, busca), a ordem, ouvir um trecho e desfazer. Também desenha as sugestões da tela de uma playlist | `open(pid, aba)`, `sugHTML(playlist, rota)`, `hear`, `hearStop` |
| `js/disco.js` | `V.disco` | Acha o CD numa foto (1.9.24): o centro, a borda e onde a impressão começa, em volta do furo. Só faz contas com os pixels, sem tela e sem rede | `find(rgba, largura, altura)` → `{ x, y, r, hub, sure }` ou `null` |
| `js/rotulo.js` | `V.rotulo` | Seleção da imagem, composição, encaixe da foto do disco, prévia e editor do CD | `edition`, `playing`, `compose`, `discIn`, `fit`, `render`, `sleeve`, `edit` |
| `js/rotulo-web.js` | `V.rotulo.web` | Busca opcional em Ajustes e fotos da mídia guardadas no aparelho | `start`, `run`, `again`, `setOn`, `cached`, `statusText`, `againText`; contas, com teste no Node: `strip`, `about`, `choose`, `rank`, `photos` |
| `js/cd.js` | `V.cd` | O disco do aparelho: exposição angular, velocidade e frenagem. Na velocidade de leitura, quem gira é o navegador (2.4) | `label(t, { changed, keep, proof })` (devolve a promessa da impressão, se o disco é outro), `same(t)`, `frame`, `freeze`; `prepare(edição)` (deixa pronto o que um disco precisa para girar), `exposure`, `rate`, `motor` |
| `js/passagens.js` | `V.passagens` | O que se move entre uma tela e outra do Modo CD (2.1): cópias do que sai, animadas por cima da tela nova, que já está pronta. Arquitetura, 15.11 | `stage(à vista)` (um palco: `begin`, `stop`, `hurry`, `seek`, `busy`, `after`, `later`, `move`, `fade`, `end`, `prop`), e o do Modo CD já pronto, com os mesmos nomes; `rect`, `onto`, `at`, `copy`, `disc`, `spots` e `ride` (o disco, o nome e os botões entre a bandeja e o mini player), `card`, `settle`, `tap` (o toque leve no celular) |
| `js/ruidos.js` | `V.ruidos` | Os sons do aparelho, no Modo CD (2.3): a caixa, o disco, a lente, as teclas e o freio, feitos na hora com Web Audio, num contexto que não é o do equalizador, e só com a música parada. A chave vem desligada. Arquitetura, 15.12 | `play(nome, espera, quanto)`, `key(botão, ação)` (uma tecla: o som e o que ela faz, na ordem certa), `hush` (cala já), `setOn`, `kit(contexto, saída)` (os sons num contexto qualquer, para medir) |
| `js/viagem.js` | `V.viagem` | A capa que viaja entre as telas da Clássica (2.3): do cartão até o alto do álbum, do mini player até "Tocando agora", e de volta. Usa um palco de `passagens.js`. Arquitetura, 6.7 | `leave(rota, { from, back, ahead })` (antes da troca; devolve o que chamar depois dela), `rise(mostra)`, `sink(esconde)`, `stop`, `busy` |
| `js/fluxo.js` | `V.fluxo` | O Modo CD, a interface alternativa em tela cheia: a fileira do alto, o ⋯, a tela Tocando (o disco que se arrasta para trocar de música, título, o lugar da letra, a barra segmentada que acompanha o tempo da faixa), o mini player, o descanso e a tela inteira. As contas não usam o DOM e têm teste no Node | `show(on, { instant, restore })`, `setLayout(v, { tell })`, `visual('encarte' ou 'tocando')`, `goTo(rota)`, `back()`, `menu(botão)` (o ⋯), `setWhole(on)` (a letra inteira), `paintLyr()`, `wide(elemento, texto)` (a largura de um nome, para o CSS), `refocus(...seletores)`, `screen()`, `sleep()`, `flip(mudança, partes)`, `seat(o disco está a caminho)`, `skip()` (não esperar mais a leitura, nem mostrar o fim), `READ`, `relabel()`, `state()`, `on`; contas: `progress`, `fieldColors`, `titleSize` |
| `js/encarte.js` | `V.fluxo.encarte` | A Coleção: a estante, a luz na caixa, a caixa que abre (`put` e `unbox`, 2.3), o encarte (as faixas e as letras impressas, que acompanham a música) e a janela Procurar | `show`, `pick(ctx, inside)` (leva a um CD, com o encarte aberto ou não), `find(texto)` (Procurar), `menu(botão, mais)`, `enter()` e `leave()` (ir a Tocando e voltar à Coleção, com o disco), `tempos` (os da caixa que abre), `back`, `reset`, `clearReturn`, `selected()`; `open`: a Coleção está na tela com algum CD (um encarte aberto é a classe `inside` de `#fx`) |
| `js/rio.js` | (em `V.fluxo`) | "A seguir" no Modo CD: a lista do que vem depois, que se arruma (`ordem.js`), e os gestos que a abrem e fecham. O nome vem do desenho de antes da 2.0 | `ahead(foco)` (abre), `open`, `rio` (`rise`, `back`, `items`, `reset`, `state`) |
| `js/platform.js` | `V.plat` | Integração opcional com a plataforma de artefatos do Claude (`window.claude`): downloads, app de desktop, exportar, recarga a quente | `exportBackup`, `saveFile`, `initDesktop`, `trayToggle`, `install`, `applyHot` |
| `js/trecho.js` | `V.trecho` | Diálogo comum à Clássica e ao Modo CD. Compartilha só a seleção. Canvas para o cartão, Web Audio e MediaRecorder para o vídeo. Download e cópias locais em Meus vídeos. Veja a seção 22 da arquitetura | `open(t)`, `videos()` |
| `js/pwa.js` | `V.pwa` | App instalável: registra o `sw.js`, preenche "Ajustes → Aplicativo e sobre" (botão Instalar, caminho no iPhone, "você está no app"), ensina a instalar antes das primeiras músicas no iPhone (2.2.2) e recebe músicas e atalhos vindos do sistema (`launchQueue`). Numa cópia parada, guarda os arquivos em `kv` `abrir`, assume e os abre depois de recarregar | `start` (chamado no boot), `install`, `openFiles(files)`, `launch(params)`, `usable`, `standalone()`, `ios`, `homeFirst()` (é hora de explicar?), `askHome()` (a janela; devolve se é para adicionar na aba) |
| `js/aparelhos.js` | `V.devices` | As telas dos aparelhos conectados: Ajustes → Seus aparelhos (lista, estado, regra, botões), o diálogo do QR code, o link `#parear=` (o segredo sai do endereço na hora), a confirmação, "Quais músicas trazer?", o andamento no topo (`#sync-progress`) ou no ⋯ dos players e os avisos. Preenche os ganchos `V.sync.ui` | `start` (chamado no boot), `section`, `invite`, `join`, `scan`, `allowLan`, `allowCamera`, `help(id)` ("O que fazer", 1.9.9), `copyDetails`, `syncNow`, `unpair`, `setRule`, `stop`, `progress`, `progressItems`, `forget`, `removeNote`, `paired`, `pairing` (convite ou entrada em andamento), `hasCode` (link `#parear=` lido) |
| `js/copias.js` | `V.copia` | Uma Trilha ativa por aparelho (1.6.1): a trava `trilha:ativa` (Web Locks), o canal `trilha:copias` (BroadcastChannel) para perguntar o que a outra cópia faz, o aviso ("A Trilha já está aberta em outra janela" ou "foi aberta", com "Usar aqui") e a parada (`lost`), que pausa, grava o player, fecha os diálogos, chama `V.sync.sleep()`, cancela a importação, desliga a busca de imagens, limpa a Media Session e bloqueia as gravações. Não liga dentro de iframe nem sem Web Locks | `claim` (no começo do boot), `take(antes)`, `active`, `dormant`, `guarded`, `mute` |
| `js/equalizador-tela.js` | `V.eqTela` | As telas do equalizador (1.8): a página (Agora, Curvas e Arquivo), a janela de uma música, de um artista ou de uma lista, o editor, colar com o resumo, pedir a uma IA, as cópias. Um clique chega por `data-act="eq"` e o que fazer vem em `data-key` (mapa `ACTS`) | `act`, `open('t:' + id`, `'a:' + nome` ou `'l:' + lista)`, `edit`, `paste`, `toggle`, `paint`, `sayOf(música)`, `link()` |
| `js/app.js` | | Boot, cliques (`data-go` e `data-act` → mapa `ACT`), atalhos de teclado, arrastar e soltar. Publica `UI.TOP` (as telas de primeiro nível) | `boot`, `ACT`, `grant` |
| `tests/library.test.mjs` | | Funções puras: caminho, LRC, qualidade, agrupamento de álbuns, separação de artistas e coletâneas | |
| `tests/repetidas.test.mjs` | | As músicas repetidas sem navegador (1.9.13): quais são a mesma, qual aparece, o que passa de uma para a outra, importar, tirar, apagar, reabrir e o backup | |
| `tests/retro.test.mjs` | | Diário e contas da Retrospectiva: totais, rankings, destaques, fusos e horário de verão, backup (também restaurado em outro aparelho), apagar e as corridas entre leitura, gravação e retomada | |
| `tests/artwork.test.mjs` | | Fotos e capas com respostas do Deezer simuladas: como confere artista e álbum, fila de pedidos, escolhas, cópias no aparelho (fila, falhas, pausa) e backup | |
| `tests/letras.test.mjs` | | A busca de letras sem navegador, com respostas prontas: título e versão, artista, duração, o que pede, os erros, o que fica guardado e o que nunca é trocado | |
| `tests/letras.mjs` | | As letras no navegador, num computador e num Android emulado (1.9): ligar, ver a letra chegar e acompanhar, sem internet, trocar, `.lrc`, Ajustes, Modo CD, falhas, e o volume em "Tocando agora" | Grupos: `computador`, `falhas`, `volume`, `celular`, `dentro` |
| `tests/verso.mjs` | | A letra que acompanha, sempre embaixo da capa, e a capa que não muda de tamanho (1.9.3), nas duas interfaces, no computador e no celular; os espaços em volta da letra (1.9.10), a visualização simples (1.9.14), os atalhos, os gestos, o compartilhamento e os vídeos locais | Grupos: `tamanhos`, `vazios`, `telas`, `computador`, `celular`, `simples`, `fluxo`, `trechos` |
| `tests/lrclib.mjs` | | O LRCLIB de mentira dos testes, com a mesma forma das respostas do de verdade, e versos inventados | `lrclib(registros)`, `lrc`, `verse` |
| `tests/fluxo.test.mjs` | | As contas do Modo CD: posição da faixa (`progress`), exposição do CD, encaixe da foto do disco (`fit`), linha da letra (`lineAt`, de `js/verso.js`), cores do fundo e tamanho do título | |
| `tests/disco.test.mjs` | | `js/disco.js` com discos desenhados no próprio teste: fundo claro e escuro, fora do centro, cortados, com desenhos, na bandeja; e fotos que não são de um disco | |
| `tests/rotulos.test.mjs` | | A busca de rótulos de CD sem navegador, com um MusicBrainz e um Cover Art Archive de mentira que recusam pedidos como os de verdade: nomes, grupo, edições, fotos, insistência, paradas, o que fica guardado | |
| `tests/qr.test.mjs` | | O gerador de QR code: matrizes iguais, módulo a módulo, às de outro gerador (segno, em Python), capacidades, alinhamento, Reed-Solomon e o SVG | |
| `tests/sync.test.mjs` | | A sincronização sem navegador: dois (e três) aparelhos simulados em contextos `vm` separados, trocando operações e o estado completo | |
| `tests/permissao.test.mjs` | | A permissão de rede local do Android, sem navegador: a conferência do `sw.js` com respostas, esperas e recusas simuladas, e o `V.rede` | |
| `tests/aparelhos.mjs` | | Ponta a ponta dos aparelhos conectados: dois Chromium (computador e celular Android, com câmera e leitor de QR simulados) e o relay de `tests/servidor.mjs`. Cada um pode usar uma versão diferente da Trilha (`CELULAR`, `COMPUTADOR`) | |
| `tests/conexao.mjs` | | O que Ajustes diz quando a conexão direta não abre (1.9.9): o texto, os botões, "O que fazer" e "Copiar detalhes", com a falha simulada; e o fone ligado que o navegador não anunciou (2.2.2) | |
| `tests/duas-copias.mjs` | | A Trilha aberta duas vezes no mesmo aparelho (1.6.1): a trava, o aviso, quem assume e quando, a cópia parada que não grava, a sincronização com um dos aparelhos aberto duas vezes e o motivo em "Copiar detalhes" | |
| `tests/servidor.mjs` | | O site e um relay Nostr mínimo (NIP-01, NIP-42) num servidor só, para os testes dos aparelhos; confere ids e, se pedido, as assinaturas; `/ctl` é um quadro de recados entre processos | `startServer` |
| `tests/rede.mjs` | | Opcional (Linux, root): a conexão direta numa rede de verdade, com dois Chromium em network namespaces numa ponte e o mDNS do Chrome ligado: Wi-Fi comum, roteador sem multicast, celular que não ouve o que vai para todos, o computador procurado na rede, cabo USB, dois roteadores, hotspot do computador, rede que volta, isolamento de clientes e o Android 17 sem a permissão de rede local (imitado com `iptables`) | |
| `tests/perf.mjs` | | Mede o desempenho com uma biblioteca sintética (padrão: 20 mil músicas) | |
| `tests/make_fixtures.py` | | Gera 21 arquivos de áudio de teste e `expected.json` | |
| `tests/tags.test.mjs` | | Confere `V.tags.parse` contra os arquivos gerados, e o campo `ARTISTS` em MP3, FLAC e M4A montados byte a byte | |
| `tests/e2e.mjs` | | Ponta a ponta no Chromium via Playwright | |
| `tests/amigos.mjs` | | O site dos amigos (2.2.3), montado na hora: o que muda do projeto para ele, a página de entrada em 11 larguras e em vários navegadores, o app que vai com ela e a edição do dono como era | Grupos: `pacote`, `pagina`, `app` |
| `tests/navegador.mjs` | | A base dos testes de tela abaixo: acha o Playwright, entrega o app, abre um computador e um Android emulado (toques de verdade e o botão Voltar), prende a conexão entre aparelhos ao relay local, bloqueia o Deezer e o LRCLIB e conta as etapas. O `tap` do Playwright espera 0,4 s antes de tocar em **outro** botão no mesmo ponto da tela, como uma pessoa (2.8.12); dois toques de propósito são com `g.touch` | `start`, `ok`, `PC`, `PHONE`, `fingers(página)` (o ritmo do dedo, para quem não usa `start`), `COMPOSE` (o prazo para uma música de exemplo tocar: elas são compostas na hora, em até 40 segundos com vários testes juntos) |
| `tests/playlists.mjs` | | Criar e montar playlists: a tela de montar, a seleção, arrastar, o menu com ✓, as sugestões, a fila que vira playlist | |
| `tests/fluxo.mjs` | | O Modo CD no navegador, o disco e a troca de faixas, o CD que se arrasta, a barra segmentada, "A seguir", a letra inteira, o descanso, o Voltar, e 10 estados em muitas formas de tela | |
| `tests/modo-cd.mjs` | | Navegação pelas páginas, volta ao CD e troca de interface. Inclui faixas sem álbum. | |
| `tests/ouvir-cd.mjs` | | Ouvir um CD do começo ao fim, no Modo CD (2.3): o aparelho que lê antes de tocar, o fim do CD e os sons, com o relógio e as saídas de som vigiados | Grupos: `leitura`, `fim`, `sons` |
| `tests/avancar.mjs` | | Um comando anda uma música só (2.8): cada botão, tecla e gesto que avança ou volta, um de cada vez e três seguidos, com a música ainda abrindo, no instante em que a de antes acaba e com um arquivo que falha. E pôr um CD para tocar, que começa sempre da primeira música, e **Próxima** depois de desligar o aleatório, que segue o CD | Grupos: `computador`, `celular`, `ouvir`, `seguir` |
| `tests/acentos.mjs` | | Nenhum título corta o acento de uma maiúscula, a cedilha nem a ponta de uma letra (2.8.1), em seis nomes, em todos os lugares e em cinco formas de tela | |
| `tests/revisao-283.mjs` | | O que a revisão da 2.8.2 achou na tela (2.8.3): a fila montada antes de tocar qualquer coisa, o **Ouvir** de um CD que não toca neste navegador, a ordem de uma seleção e do "Abrir com" no Modo CD, e as músicas de exemplo que voltam | |
| `tests/revisao-285.mjs` | | As mudanças da 2.8.5 na tela: tocar um álbum na Clássica com o aleatório ligado, e a segunda pasta que espera a primeira | |
| `tests/revisao-288.mjs` | | Um toque em **Próxima** anda uma música, e a tela diz quando passou por cima de alguma (2.8.8), nas duas interfaces e nos dois tamanhos de tela; e dez itens de uma revisão da 2.8.4, com falhas do banco provocadas e, em dois deles, dois aparelhos conectados de verdade | Grupos: `pulos`, `itens`, `dois` |
| `tests/caixa.mjs` | | O toque na caixa do CD, na Coleção (2.8.12): tocar, ir para Tocando sem recomeçar, dois toques, playlists, Curtidas e a playlist vazia, a estante andando, o arrasto que não toca, o botão **Encarte** em toda tela, o teclado | |
| `tests/revisao-2812.mjs` | | O que a busca por erros da 2.8.12 achou, nas duas interfaces: o segundo de dois toques, a letra inteira com uma música sem letra, a playlist vazia, o atalho do ícone com uma janela aberta e o foco do teclado | |
| `tests/conferencia.mjs` | | A conferência dos arquivos depois da importação (2.8.6), com dois aparelhos conectados de verdade: a Trilha que fecha no meio, a curtida e a playlist feitas antes, e o mesmo arquivo nos dois, a pergunta “Quais músicas trazer?” de quem conecta no meio dela, e o serviço do app de Android que dura até a última música (2.8.7) | |
| `tests/imagens.mjs` | | Fotos e capas entre dois aparelhos: a mesma imagem nos dois, e a busca que nunca troca uma que já existia | |
| `tests/inicio.mjs` | | O Início: o que cada cartão diz, nenhuma capa cortada em nenhuma largura, as setas, a prateleira que fica no lugar e a Trilha aberta de um dia para o outro (o relógio é simulado) | |
| `tests/navegar.mjs` | | As telas e o caminho entre elas (1.9.1): um título por tela, a seta de voltar do celular, a ordem das listas, a Biblioteca, o campo de busca e os menus sem repetição. E (1.9.2) a barra do player em todas as larguras e os cartões de gênero. E (2.3) as músicas à vista num álbum, a resposta ao dedo e a capa que viaja | Grupos: `computador`, `celular`, `viagens` |
| `tests/movimento.mjs` | | O movimento do Modo CD sem trancos, pulos nem cortes (2.8.10): gestos no meio de outros, o que se apaga ao trocar de tela, a página que vira e a partida do disco, medidos em instantes certos | |
| `tests/ordem.mjs` | | "A seguir" e o aleatório (1.9.11): as contas, a fila da Clássica, a do Modo CD, o celular, o ▶ que vira ⏸, a playlist que acompanha as mudanças e as regras do sorteio | Grupos: `contas`, `classica`, `rio`, `celular`, `tocando`, `remocao`, `aleatorio`, `reordenar` (2.8.9) |
| `tests/segundo-plano.mjs` | | A música com o app fora da vista (1.9.12), num Chromium com a página **escondida de verdade**: arquivos que sumiram, pasta sem permissão, a saída de som que falha, o fim da lista, e, no celular, a sessão de mídia que não pode cair na troca | Grupos: `computador`, `celular`, ou um pedaço do nome de uma etapa |
| `tests/repetidas.mjs` | | As músicas repetidas na tela (1.9.13): de onde elas vêm, a limpeza, a janela, "Separar", "Apagar as cópias", uma pasta vinculada e o celular | Grupos: `computador`, `pasta`, `celular` |
| `tests/timer.mjs` | | O timer para parar de tocar (1.9.13): onde ele aparece, o som que some, desistir, "No fim desta música", a janela escondida e os celulares pequenos | |
| `tests/situacoes.mjs` | | Situações ruins e cantos da interface (1.7.1 em diante): banco lento ou que não abre, pasta que volta vazia, disco cheio e a proteção dos dados, volume, foco do teclado, dedo na tela, alto contraste; e, com nomes difíceis, todas as telas, menus e janelas em seis tamanhos, o celular deitado e a letra que acompanha; e, na 2.0.1, os avisos com botão, o aparelho cheio, o entalhe e o que a foto da tela mostra; e, na 2.0.3, o tablet | Grupos: `computador`, `pasta`, `android`, `iphone`, `volume`, `disco`, `dedo`, `abertura`, `abrir`, `deitado`, `tablet`, `entalhe`, `pintado`, `contraste`, `avisos`, `telas` |
| `tests/envio.mjs` | | O envio entre aparelhos (1.7.1, 1.7.2 e 1.8.1): as músicas chegam iguais, byte por byte; o arquivo que sumiu lá e volta; o celular que enche no meio, pela cota e pelo disco; limpar a biblioteca ou desconectar no meio; e a Trilha fora da tela, nos dois sentidos (2.8.7) | |
| `tests/atualizacao.mjs` | | A troca de versão do app instalado (1.7.1), com a rede boa, lenta ou caindo e sem internet: uma página nunca mistura versões. Confere também o número da versão | |
| `tests/canal-simulado.mjs` | | Canal ordenado entre dois contextos do Playwright para induzir uma queda durante o recebimento. Só para testes, sem UDP | |
| `tests/nativo.mjs` | | A ponte com o app para Android (`js/nativo.js`), com um app de mentira no lugar dele | |
| `tests/estranha.mjs` | | Uma biblioteca com tudo o que costuma quebrar uma tela: nomes enormes, vazios, em árabe e hebraico, com HTML e emojis. E curvas e regras no mesmo estilo, para qualquer biblioteca. Usada por `situacoes.mjs` e `estresse.mjs` | `strange`, `curves` |
| `tests/curvas.test.mjs` | | O texto do equalizador, sem navegador (1.8): ler, escolher a curva de cada música, colar, excluir, renomear, exportar, a conta do som e a junção entre aparelhos | |
| `tests/equalizador.mjs` | | O equalizador num computador e num Android emulado (1.8): as telas, o que fica gravado e o som que sai, medido de verdade | |
| `tests/estresse.mjs` | | Estresse: centenas de ações ao acaso, repetíveis pela semente, em cinco cenários ao mesmo tempo: computador, celular, tela média clara, e um computador e um celular com a biblioteca estranha; todos com curvas no equalizador, menos a tela média. Cliques, toques, teclas, botão direito, arrastar, segurar, deslizar e o Voltar. Falha com erro no console, estado impossível, tela mais larga que a janela, janela invisível ou sem o foco, uma curva experimentada que ficou tocando, ou se o que ficou gravado não for o que a tela mostrava | |
| `tests/fotos.mjs` | | Não é um teste: fotografa as 26 telas principais, com as músicas de exemplo, para quem mudou o visual ver o resultado (1.9.3) | `node tests/fotos.mjs <pasta> [claro] [1000x650] [780x360t] [so:agora,fluxo]` |
| `tests/todos.mjs` | | Roda vários testes com um comando só e diz o que passou, o que falhou e o que não pôde rodar (1.9.3) | `node tests/todos.mjs`, `tela`, `tudo` ou nomes (`verso fluxo:uso`) |
| `tools/empacotar.py` | | Ferramenta de entrega, fora do app: gera `dist/trilha-<versão>.zip` (o projeto inteiro) e `dist/trilha-<versão>-para-ia.md` (a documentação e o app num arquivo de texto); com `--site`, também o site dos amigos. Veja "Entregar uma versão" | |
| `amigos/` | | A página de entrada do site dos amigos (2.2.3): `index.html` (com o CSS e o script dentro), `img/` (as telas e o cartão do link) e `LEIA-ME.md`, que vira o `README.md` do repositório de lá. O endereço dos amigos mora no `<head>` dela. Não faz parte do app | |
| `tools/telas.mjs` | | Ferramenta, fora do app: fotografa a Trilha com os álbuns de exemplo e grava `amigos/img/` (2.2.3). Precisa do Playwright | |
| `COMECE-AQUI.md`, `CLAUDE.md` | | A porta de entrada para quem vai ajudar no projeto, pessoa ou IA (1.9.3). O `CLAUDE.md` só aponta para ela | |
| `android/` | | Os dois apps para Android (APK), num projeto Gradle só: `app` (abre o site no Chrome) e `player` (toca a música ele mesmo). Como gerar, assinar, testar e conferir: `android/LEIA-ME.md` | |
| `android/app/src/test/` | | O teste da abertura, no Robolectric: o ícone, um atalho e o celular sem Chrome, no Android 10, 14 e 17, com um Chrome de mentira e a regra do Android para telas não declaradas | `./gradlew testDebugUnitTest` |
| `android/app/src/main/AndroidManifest.xml` | | Tudo o que o primeiro app faz, em `meta-data` da `LauncherActivity`: endereço, Chrome fixo, cores das barras, abertura, atalhos e links do site | |
| `android/player/src/main/java/` | | O segundo app (1.7.1): `TelaActivity` (o WebView com o site, a câmera, os arquivos, o Voltar, as barras), `TocandoService` (o serviço em primeiro plano com a notificação e a sessão de mídia), `Ponte` (as mensagens com `js/nativo.js`, só para o endereço do site), `Leitor` (o QR, com o ZXing), `Midia` (o que está tocando), `Cofre` e `Preparo` (a proteção da biblioteca com o celular quase cheio, 1.7.2) | |
| `android/player/src/test/` | | Os testes dele, no Robolectric: 25 casos no Android 8, 10, 14 e 16 | `./gradlew :player:testDebugUnitTest` |
| `android/assetlinks.json` | | A confirmação do site (Digital Asset Links). A cópia no ar fica em `https://halgazark.github.io/.well-known/assetlinks.json`, no repositório `Halgazark/Halgazark.github.io`. Sem ela, o app abre com uma barra de endereço em cima | |
| `tools/icones.mjs` | | Ferramenta, fora do app: gera `icons/icon.svg` e os PNG a partir de um desenho só (a onda branca sobre o coral). Precisa do Playwright. Veja `docs/DESIGN.md`, "Ícone do app" | |

## Modelo de dados

### Música (`track`)

Guardada no store `tracks` e mantida em `L.tracks` (um `Map` de id para track). Com a mesma música em mais de um arquivo, `L.tracks` tem só a que aparece, e as outras ficam em `L.spare` (1.9.13). **Um id guardado antes, ou que vem de fora, pode ser de uma cópia:** use `L.find(id)`.

| Campo | Tipo | Observação |
| --- | --- | --- |
| `id` | string | `'t' + hashId(...)`. Dentro de pasta: `'p:' + caminho em minúsculas`. Arquivo solto: `'f:' + caminho + '\|' + tamanho`. Se duas origens diferentes disputarem o id, preserve o anterior e use um alternativo para a outra gravação. |
| `signature` | string opcional | Resumo do arquivo em blocos, calculado por `fileKeyOf` a partir da 2.5.2. Arquivos de bibliotecas anteriores podem vir sem ele. |
| `late` | 1 ou ausente | O arquivo entrou e ainda não foi lido inteiro (2.8.6): a `signature` vem depois (`checkFiles`). Uma versão até a 2.8.5 ignora o campo |
| `path`, `name` | string | Caminho relativo (`Pasta/Álbum/01 - Faixa.flac`) e nome do arquivo |
| `size`, `mtime` | number | Tamanho e data do arquivo. Se os dois não mudarem, a reimportação **não relê as tags** |
| `added` | number | Quando entrou na biblioteca (ms) |
| `title`, `artists[]`, `albumArtist`, `album`, `year`, `track`, `trackTotal`, `disc`, `discTotal`, `genre`, `compilation` | | Das tags. Sem tags, vêm do caminho (`fromPath`). `artists[]` já vem separado pelas regras 1 a 3 de "Artistas" (abaixo), na importação e de novo em `L.load()`. Para exibir e agrupar, use `L.artistsOf(t)`, nunca `t.artists` direto |
| `duration` | number | Segundos |
| `codec`, `sampleRate`, `bits`, `channels`, `bitrate`, `lossless` | | Qualidade técnica. `quality(t)` monta "FLAC · 24-bit/96 kHz" |
| `rgTrack`, `rgAlbum` | number ou undefined | ReplayGain em dB |
| `cover` | string ou null | Id da capa (`'c' + hashBytes`), no store `covers`. Faixas com a mesma imagem dividem o registro |
| `lyr` | 0, 1 ou 2 | 0 sem letra, 1 letra simples, 2 letra sincronizada (LRC). O texto fica no store `lyrics` |
| `lyrWeb` | `{ k, at, d?, ref? }` ou nada | O que a busca de letras sabe da música (1.9). `k`: `'auto'` (a busca achou), `'mine'` (a pessoa escolheu), `'own'` (ela preferiu a do arquivo), `'off'` (ela tirou), `'none'` (o LRCLIB não tem) ou `'inst'` (é instrumental). `at`, quando; `d`, a duração que a música tinha na procura; `ref`, o registro no LRCLIB. A busca nunca mexe numa música com `mine`, `own` ou `off`. Só `L.setLyrics` e `fileLyrics` escrevem aqui |
| `plays`, `lastPlayed` | number | Uma música conta como ouvida depois de min(30 s, max(5 s, metade da duração)) |
| `liked` | number | 0 ou o momento da curtida (ordena as Curtidas) |
| `likedAt` | number | Quando a curtida mudou pela última vez (curtir ou descurtir). Sempre cresce, mesmo no mesmo milissegundo. A sincronização fica com a mudança de `likedAt` maior |
| `from` | string | Só nas cópias recebidas de outro aparelho (versão 1.5): o id do par de onde veio. Apagar a música lá apaga a cópia aqui; apagar a cópia aqui não mexe lá |
| `old`, `as`, `own` | | Só nas cópias recebidas (1.9.13). `old`: o arquivo não existe mais no outro aparelho (o id do que tomou o lugar, ou `1`). `as`: o id que ele tem lá agora, se mudou de nome. `own`: a pessoa também tinha posto a música aqui; apagar lá não a leva |
| `solo` | 1 | A pessoa disse, em "Músicas repetidas", que esta não é cópia de outra (1.9.13) |
| `src` | string | Onde está o áudio: `'blob'` (cópia no IndexedDB), `'handle'` (pasta vinculada), `'session'` (só na memória desta aba) ou `'demo'` (sintetizado) |
| `rootId` | string | Só com `src: 'handle'`: a pasta vinculada de origem |
| `seed`, `bpm` | number | Só nas músicas de exemplo |

### Índices em memória (`V.lib`)

`L.rebuild()` recalcula tudo a partir de `L.tracks`. Chame `L.changed()` depois de mudar tracks: ele reconstrói, incrementa `L.ver` e emite `library` (agrupado em 60 ms).

| Índice | Conteúdo |
| --- | --- |
| `L.albums` | id → `{ id: 'a'+hash, key, title, loose, tracks[], artist, artists[], year, cover, cover0, coverSet, added, duration, plays, lastPlayed, discs, quality, demo }`. `cover0` é a capa dos arquivos; `cover` é a que aparece (a escolhida pela pessoa, senão a dos arquivos, senão a achada na internet), e `coverSet` diz que a pessoa escolheu. `artist` é o texto exibido ("A, B" ou "Vários artistas"); `artists[]` são os nomes com página (vazio numa coletânea). `loose: true` é o álbum "Faixas avulsas" de um artista |
| `L.artists` | id → `{ id: 'r'+hash, key, name, albums[], appears[], tracks[], plays, cover, cover0, photo, first }`. `appears` são álbuns de outros em que o artista participa. `cover` é a foto (da internet ou do computador), senão a capa do álbum mais recente (`first`); `photo` diz se há foto; `cover0` é a reserva sem internet |
| `L.art` | `{ r: Map, a: Map }`: as imagens escolhidas (veja a chave `kv` `arte:*`, abaixo), por chave do artista (`r.key`) e por id do álbum. Escreva só por `L.setArt(kind, chave, valor)` e `L.keepArt` |
| `L.web` | id `'w…'` → `{ s, b }`: endereços das imagens da internet que aparecem sem cópia guardada. `L.coverURL` devolve o endereço para esses ids. Refeito em `L.applyArt()` |
| `L.artAuto` | `true` com a busca automática ligada: só então as imagens achadas sozinhas aparecem (as escolhidas pela pessoa aparecem sempre) |
| `L.genres` | chave normalizada → `{ id, name, tracks[] }`. Vários gêneros numa tag são separados por `;` |
| `L.decades` | 1990 → `{ id: 1990, name: 'Anos 90', tracks[] }` |
| `L.albumOf` | id da música → id do álbum |
| `L.credits` | id da música → nomes, só para as músicas que a regra 4 de "Artistas" muda. Refeito em cada `rebuild()`. Leia por `L.artistsOf(t)` |
| `L.text` | id da música → texto normalizado para a busca |
| `L.spare`, `L.twin` | As cópias escondidas (id → track) e de quem cada uma é (id da cópia → id da que aparece). Refeitos por `rebuild()` (1.9.13) |
| `L.was`, `L.homes` | Ids de arquivos que já saíram → id do que ficou no lugar; e pares de pastas que são um álbum só. Guardados em `kv` `repetidas` |
| `L.joined` | Id de um álbum que se juntou a outro → id desse outro. Leia por `L.album(id)` |
| `L.covers`, `L.playlists`, `L.roots` | Espelhos dos stores de mesmo nome |
| `L.session` | id → `File`, para músicas `'session'` |
| `L.history` | `[{ id, at, src }]`, no máximo 300, mais recente primeiro |
| `L.importing` | O trabalho de importação em andamento, ou `null` |

**Agrupamento de álbuns** (`albumKeys` em `library.js`): mesmo nome de álbum **e** mesma pasta, ignorando pastas de disco (`CD2`, `Disco 1`...). Ele só separa um álbum quando as tags mostram que são álbuns diferentes:
- todas as faixas têm "artista do álbum" e há mais de um valor; ou
- a pasta tem 2 ou 3 artistas com pelo menos 3 faixas cada.

O artista do álbum vem da tag "artista do álbum", separada pelas mesmas regras dos artistas. Se as faixas têm valores diferentes, valem os nomes em comum a todas (baixadores que repetem ali os artistas de cada faixa não partem o álbum). "Various Artists", "VA", "Various", "Vários artistas" e parecidos querem dizer coletânea: o álbum mostra "Vários artistas" e ninguém ganha página com esse nome. Sem a tag, vale o artista principal mais comum, ou "Vários artistas" se o disco for coletânea ou se nenhum artista tiver metade das faixas. Os casos difíceis estão em `tests/library.test.mjs`.

### Artistas: o mesmo critério do Spotify

A pessoa pediu que os artistas fossem separados "com o mesmo critério do Spotify": cada artista de uma música, principal ou participação, é um nome à parte, com página própria, e o nome fica inteiro do jeito que o artista usa ("Jorge & Mateus", "Earth, Wind & Fire"). Fontes em `docs/REFERENCIAS.md`. O código está em `library.js`, bloco "artistas: o mesmo critério do Spotify":

1. `;` (e `；`), o caractere nulo e `/` separam. A barra não separa quando todas as partes têm até 3 letras ("AC/DC").
2. "feat.", "feat", "ft.", "featuring" e "part." no campo de artista separam, também entre parênteses.
3. "(feat. B)", "[ft. B]" e "feat. B" no fim do título creditam B; o título não muda. "(Part. 2)" e "(Part. II)" não contam.
4. ",", "&", " e ", " and ", " x " e "+" só separam quando **cada parte** existe inteira em outra música ou artista do álbum da biblioteca.

- 1 a 3 rodam em `creditsOf(artistas, título)` na importação e em `L.load()` e ficam em `t.artists`. Por rodar na carga, bibliotecas gravadas antes da 1.3 ("A; B" num nome só) se arrumam ao abrir, sem importar de novo.
- 4 depende da biblioteca inteira: `rebuild()` refaz o conjunto de nomes conhecidos e grava em `L.credits` só as músicas que mudam. Antes da conta, saem do conjunto os nomes compostos de outros nomes conhecidos: "(feat. Birel & Hamiro)" no título de uma música põe "Birel & Hamiro" na lista dela, e com ele "Masoro, Birel & Hamiro" virava Masoro e "Birel & Hamiro" (a divisão em menos partes) em vez dos três. Uma passada basta: as partes de um composto também se dividem em nomes que ficam.
- **Use sempre `L.artistsOf(t)`** (nomes) ou `L.artistName(t)` (texto "A, B"). `L.primary(t)` é o primeiro nome; `L.splitArtists` ficou como sinônimo de `artistsOf`.
- O campo de tag `ARTISTS` (um valor por artista, do MusicBrainz Picard e outros) substitui `ARTIST` em `tags.js`. Ele só vale para músicas lidas a partir da 1.3: arquivos já importados e não modificados não são relidos, e não houve troca de versão do track para forçar a releitura (numa pasta vinculada, isso releria a coleção inteira na abertura seguinte, sem ganho para quem não usa esse campo).
- Na interface, cada nome é um link; "Ir para o artista" abre um submenu quando há mais de um. A página de quem só participa mostra o álbum em "Aparece em".
- Mexeu nas regras? Acrescente casos em `tests/library.test.mjs` (blocos "regras 1 e 2", "participação no título", "regra 4" e "coletânea") e rode `node tests/perf.mjs`.

### Arquivos sem tags: o caminho

`L.fromPath(caminho, artistasDasTags)` tira do caminho o que falta nas tags, e `L.fileTitle(pi, artistasDasTags)` escolhe o título pelo nome do arquivo. As regras, todas em `library.js`:

- Pasta de disco (`CD2`, `Disco 2`, `Vol. 2`) vira o número do disco e sai do caminho. Pastas de nome genérico (`GENERIC`: "Música", "Downloads", "Álbuns"...) não contam como artista nem como álbum.
- Nome do arquivo: "1-04 Título" (disco e faixa), "03 - Título", "Artista - Título" e "Artista - 07 - Título". Em "01 - Fulano - Título", Fulano só sai do título se for o artista (o da pasta ou um das tags); senão o título fica inteiro ("05 - Intro - Reprise").
- Ano no nome da pasta do álbum: "Álbum (2003)", "Álbum [2003]" e "2003 - Álbum".
- Pasta "X - Y": o artista é o lado que está nas tags do arquivo, o do nome do arquivo ou o da pasta de cima, nessa ordem ("Jade - Yelva/Yelva - Música.mp3" → Yelva, álbum Jade). Sem pista, vale "Artista - Álbum" quando não há pasta de artista acima; com uma, ela é o artista e o nome inteiro é o álbum ("Pink Floyd/Live - 1994").
- "X - Y/X - Y/" (um `.zip` extraído numa pasta de mesmo nome) conta uma vez. "Artista/Artista/", sem traço, continua artista e álbum: é o álbum com o nome do artista.

**Biblioteca gravada com as regras antigas (correção da 1.3.1).** Arquivos que não mudaram não são relidos, então `L.load()` refaz uma vez, sem ler os arquivos, o que as regras novas mudam (`repath`). Para cada música, compara o que as regras de antes tiravam do caminho (`fromPath(caminho, null, true)`: o terceiro parâmetro, `v1`, desliga as regras novas) com o que as novas tiram. Muda só o campo igual ao que as regras de antes dariam, ou seja, que veio do caminho; os artistas só mudam se nenhum deles veio das tags. Os artistas da música servem de pista para o lado do artista numa pasta "X - Y", como as tags numa importação, menos quando nada na música indica tags (título, artistas e álbum iguais ao que o caminho dava, sem gênero, artista do álbum nem totais, e faixa, disco e ano iguais aos do caminho). Por isso, uma música com alguma tag mas sem a de artista pode ficar como estava: não dá para saber se o artista igual ao das regras de antes veio de uma tag. As músicas alteradas são gravadas e só depois a chave `kv` `pathRules` recebe `PATH_RULES` (hoje 2); com ela gravada, a conta não roda mais. Numa biblioteca de 20 mil músicas com muitos " - " nos nomes, a conta leva uns 75 ms, uma vez só.

Limite conhecido: uma tag idêntica ao que as regras de antes tirariam do caminho (um álbum marcado "Jade - Yelva" dentro da pasta "Jade - Yelva") é tratada como vinda do caminho. Se o arquivo mudar e for relido, a tag volta a valer.

Mexeu nessas regras de novo? A comparação precisa do resultado da versão anterior: troque o `v1` por um número de versão, suba `PATH_RULES` e acrescente casos ao bloco "fromPath" de `tests/library.test.mjs` (inclusive os de carga, com `L.repath`).

### IndexedDB (`vitrola`, versão 1)

| Store | Chave | Valor |
| --- | --- | --- |
| `tracks` | `id` | A música (acima) |
| `media` | `id` | `{ id, blob }` (cópia) ou `{ id, handle }` (`FileSystemFileHandle`) |
| `covers` | `id` | `{ id, thumb: Blob 360 px, full: Blob 960 px ou null, color: [r, g, b] }`. Também guarda as cópias das imagens da internet e as imagens escolhidas do computador (`L.coverFromBytes`) |
| `lyrics` | `id` | `{ id, text, own? }`: a letra que aparece (LRC ou texto simples) e, quando outra tomou o lugar dela, a que veio no arquivo (`own`, 1.9) |
| `playlists` | `id` | `{ id, name, ids[], created, updated }`. A ordem de `ids` é a ordem da playlist; repetições são permitidas |
| `roots` | `id` | `{ id, name, handle, added }`: pastas vinculadas |
| `kv` | `k` | `{ k, v }`: chaves na tabela abaixo |

Num navegador que não deixa guardar nada (modo privado, frame sem armazenamento), `store.js` usa `Map`s em memória e `V.store.persistent` fica `false`. A interface avisa que a biblioteca dura só até fechar a página. Quem já tem uma biblioteca neste aparelho não cai aí por um banco lento: a Trilha espera, tenta de novo e, sem resposta, mostra "A biblioteca não abriu" (1.7.1).

| Chave `kv` | Valor |
| --- | --- |
| `settings` | `{ dynColor, webArt, webCD, webLyr, layout, visual, verso, repeated, left }`: destaque com a cor da capa; busca de fotos e capas (`true`, `false` ou ausente, enquanto a pessoa não decidiu: aí a tela Artistas oferece a busca); busca de letras (1.9, os mesmos três valores); a interface que abre com o app (`'classica'` ou `'fluxo'`), o visual do Modo CD (`cd:encarte` ou `cd:tocando`), o verso no player; `repeated`, a pessoa já soube que há repetidas escondidas (1.9.13); e `left`, o visor do Modo CD mostra o tempo que falta (2.1) |
| `cd-print:<tipo>:<id>` | Ajuste local do rótulo de álbum, playlist ou faixa solta: `{ zoom, x, y, text, image, disc?, cover? }`. `image` é a imagem própria; `disc`, onde está o CD nela, se for a foto de um; `cover`, a pessoa preferiu a capa à foto do disco |
| `cd-web:<id>` | Foto do CD encontrada para o álbum: `{ image, disc, release, at, v: 2 }`. Com `image: null`, não existe foto, e isso vale por 30 dias. Sem `v`, foi gravado até a 1.9.23 e é conferido de novo. A chave `settings.webCD` controla a busca e o uso das fotos automáticas |
| `sorts` | `{ albuns, artistas, musicas, cdAlbums, cdPlaylists }` guarda a ordem por tela e por coleção no aparelho. O filtro de artista do Modo CD fica só na memória |
| `player` | `{ v, ctx, queue, fromQueue, current, shuffle, lent, repeat, volume, muted, rg, pos, heard, at }`. `ctx = { ids, order, pos, src, past, own?, bye?, turn? }`; `past` (1.9.11) é o que já tocou nesta volta; `own` (2.8.8), uma seleção da pessoa, na ordem dela; `bye` (2.8.8), a música que toca e já saiu da playlist; `turn` (2.8.9), a playlist mudou de ordem, e a volta seguinte é na ordem nova. `lent` (2.8.8): `1` se o aleatório veio de "Tocar no aleatório" e vale só para esta lista, `2` se foi ligado até a 2.8.7, que não dizia como. `v: 2` desde a 1.7.1: sem ele, um volume de 0,8 é o padrão antigo e passa para 1. `heard = { id, at, s }` é a audição da música atual que já contou: ao recarregar, ela continua em vez de contar de novo |
| `pos` | `{ id, t }`: posição na música atual, gravada a cada 5 s |
| `history` | `[{ id, at, src }]`, gravado na hora a cada música que conta |
| `video:info:<id>` | `{ id, at, name, size, title, artist, span }` para listar os vídeos deste aparelho sem abrir os arquivos. O id começa pela data em milissegundos |
| `video:arquivo:<id>` | `File` do trecho. Grave e apague junto com `video:info:<id>` na mesma transação. As duas chaves ficam fora do backup, da sincronização e de Limpar biblioteca |
| `play:<momento>:<id>` | Um registro do diário de escuta: `{ id, at, s, ti, ar, al }` (momento em ms com 13 dígitos, para a ordem das chaves ser a do tempo). Veja `js/retro.js` |
| `retro:apagar` | Até que momento o diário ainda tem que ser apagado, quando o banco recusou (2.8.8). Sai quando termina |
| `apagar` | Ids das músicas removidas que o banco ainda não apagou (2.8.8): não aparecem, e saem na abertura seguinte |
| `retroSeeded` | `true` depois que o diário começou pelo histórico recente da 1.0 (acontece uma vez só) |
| `demoDone` | `true` depois que os exemplos foram instalados uma vez (não voltam sozinhos) |
| `pathRules` | Versão das regras de caminho (`PATH_RULES`, hoje 2) com que as músicas gravadas já foram conferidas. Abaixo dela, `L.load()` refaz uma vez o que tinha vindo do caminho (seção "Arquivos sem tags: o caminho") |
| `tray` | Se os controles na barra de menus estão ligados (app de desktop) |
| `onda:<id>` | Cache até a 2.1. A partir da 2.1.1, só é removido ao excluir a faixa ou limpar a biblioteca. |
| `repetidas` | `{ f: [[id que saiu, id que ficou], …], a: [[pasta, pasta], …] }` (1.9.13): `L.was` e `L.homes`. Fora do backup |
| `eq:texto` | As curvas e as regras do equalizador (1.8), no texto da pessoa, com comentários e blocos |
| `eq:modo` | `{ on, pct }`: equalizador ligado e intensidade (0 a 150). É de cada aparelho: não passa para o outro nem entra no backup |
| `eq:copias` | `[{ at, why, text }]`: como o texto era antes de cada mudança, as 10 últimas, a mais recente primeiro. O que chega sozinho do outro aparelho dentro de uma hora vale uma cópia só |
| `eq:quando` | Quando `eq:texto` mudou pela última vez (ms) |
| `eq:fone` | O fone ou a caixa de som que a pessoa escreveu em "Pedir curvas a uma IA" (1.9.13). Só neste aparelho |
| `sync:me` | `{ id, name }`: este aparelho para os pares (id aleatório de 16 hexadecimais; nome como "Celular Android") |
| `sync:pares` | Os pares: `[{ id, k, peer: { id, name }, rule, created, seen, synced, syncedLib, peerLib, need, more, ack, got, boxAt, lastCreated, stats, sent, bare, via, spot, eq }]`. `k` é o segredo do par (base64url): quem lê o banco consegue falar como este aparelho com o par. `bare` (1.7): músicas vindas de lá que ficaram sem a capa na última comparação completa. `via` (1.7): como a última conexão direta abriu, só os tipos de endereço. `spot` (1.9.9): o último endereço do outro na rede de casa, para tentar primeiro; só neste aparelho, fora do backup e dos avisos. `eq` (1.8): já recebeu todas as curvas daqui; depois disso, vai só o que muda |
| `sync:seq`, `sync:o:<número>` | O número da última operação daqui e o diário de saída: `{ seq, op, skip? }`, cada operação até todos os pares confirmarem (no máximo 5 mil) |
| `sync:excl` | Ids das cópias apagadas aqui, que não voltam sozinhas ("Receber de novo" esvazia) |
| `sync:pd` | Playlists apagadas: `{ id: momento }` (a remoção vence edições mais antigas, vindas de qualquer aparelho) |
| `sync:zera` | Momento do último "apagar histórico de escuta", daqui ou de um par: escutas até ele não voltam |
| `sync:antigos` | Pares desconectados: `{ id do par: id do aparelho }`, os 20 mais recentes. Conectar de novo o mesmo aparelho devolve a ele as cópias que vieram dele |
| `sync:eq` | `[[chave, { on, t, by, line, block }], …]`: cada curva e cada regra com a hora da última mudança (1.8), também as apagadas (`on: false`), para não voltarem do outro aparelho. Existe a partir da primeira conexão com outro aparelho |
| `arte:r:<chave do artista>`, `arte:a:<id do álbum>` | Uma imagem escolhida (`js/library.js`, bloco "imagens escolhidas"). Imagem da internet: `{ s, b, by, src: 'deezer', ref, name, how, at, cover? }`, com os endereços de 500 e 1000 px e, depois de baixada, `cover`, o id da cópia no store `covers`. Imagem do computador: `{ cover, by: 'manual', src: 'arquivo', at }`. Volta ao padrão: `{ off: 1, by: 'manual', at }`. A busca não achou: `{ none: 1, by: 'auto', at }` (procura de novo depois de 30 dias). `by: 'manual'` é escolha da pessoa e vale mais que tudo; `'auto'` só preenche o que falta. Entre dois aparelhos, veja "Imagens" nas regras da junção. Todo valor passa por `L.cleanArt` |

**sessionStorage `trilha:fluxo`** (versão 1.4): `'1'` ou `'0'`, se o Modo CD estava aberto nesta aba. Ao recarregar a página (F5), o boot abre o Modo CD de novo se ele estava aberto (e a escolha em Ajustes continua sendo o Modo CD). Numa janela nova, sem o valor, vale a escolha: o Modo CD abre se a âncora for vazia ou `#inicio`.

**localStorage `vitrola:player`** (nome antigo, mantido): cópia do estado do player gravada ao esconder ou fechar a página (`pagehide`, `visibilitychange`). O IndexedDB pode não terminar de gravar nesse momento. Na volta, `P.restore()` usa a cópia mais nova pelo campo `at`.

## Eventos (`V.on(nome, fn)` / `V.emit(nome, dados)`)

| Evento | Dados | Emitido por | Ouvido por |
| --- | --- | --- | --- |
| `library` | | `library.js` (`changed`, agrupado em 60 ms) | `ui.js` (redesenha a tela), `player.js` (some a música atual se foi removida), `equalizador.js` (a música pode ter mudado de nome ou de artista) e `equalizador-tela.js`, `fluxo.js`, `encarte.js`, `rio.js` e `montar.js` (se redesenham), `artwork.js` e `letras.js` (procuram o que falta), `sync.js` (conta ao outro que há músicas novas) |
| `gemeas` | `Map` (id de uma cópia → id da que aparece), só as que mudaram | `library.js` (`rebuild`, `removeTracks`; na hora, sem agrupar) | `player.js` (troca os ids da fila, da lista e da música que toca, sem parar o som) |
| `repetidas` | `{ n, bytes }`: quantas cópias idênticas foram apagadas (pode ser 0) | `repetidas.js` (a limpeza terminou) | `views.js` (os avisos e a tela de Ajustes) |
| `import` | `job` = `{ total, done, added, updated, twins, better, same, failed, removed?, unread?, cancel, quota, unsaved, mode, rootId, finished? }` (`unread`: as pastas de dentro que o sistema não deixou abrir, 2.0.1; `unsaved`: quantas o navegador não guardou, sem ser por falta de espaço, 2.2.2) | `library.js` (`importEntries`) | `ui.js` (barra de progresso `#task`) |
| `checked` | `{ last? }`: alguns arquivos novos foram conferidos (2.8.6); `last` quando a conferência parou | `library.js` (`checkFiles`) | `sync.js` |
| `like` | `id` | `library.js` (`toggleLike`), `sync.js` (curtida vinda de outro aparelho) | `ui.js`, `encarte.js` (o CD das Curtidas), `sync.js` (vira operação) |
| `playlists` | `{ id, del? }` ou nada | `library.js` (qualquer mudança em playlist), `sync.js` | `ui.js` (barra lateral e telas de playlist), `player.js` (a playlist que toca acompanha a mudança), `montar.js`, `fluxo.js`, `encarte.js`, `sync.js` (vira operação) |
| `removed` | tracks removidas | `library.js` (`removeTracks` e `dropCopies`, antes de apagar) | `sync.js` (operação `rm`, com o arquivo que ficou no lugar, se ficou algum; ou a cópia entra em `sync:excl`), `fluxo.js` (remove os registros antigos de onda dessas faixas) |
| `listen` | registro do diário `{ id, at, s, ti, ar, al }` | `retro.js` (ao contar e, se o tempo ouvido cresceu 5 s ou mais, ao terminar) | `sync.js` (operação `l`), `equalizador-tela.js` (as últimas músicas ouvidas) |
| `art-set` | `{ kind, key, v, old }` | `library.js` (`setArt`) | `sync.js` (operação `art`, só escolhas da pessoa) |
| `listens-cleared` | nada, ou até que momento o diário foi apagado | `retro.js` (`clear` e `dropUpTo`) | `player.js` (esquece a audição que retomaria) |
| `shuffle-off` | | `player.js` (o aleatório ligado até a 2.8.7 saiu na primeira lista nova) | `ui.js` (o aviso, com "Ligar") |
| `listening-cleared` | momento | `library.js` (`clearListening`) | `sync.js` (operação `z`) |
| `backup-restored` | | `library.js` (`importBackup`) | `sync.js` (compara tudo na próxima conexão) |
| `sync` | | `sync.js` (estado de um par mudou, agrupado em 80 ms) | `aparelhos.js` (redesenha a seção) |
| `synced` | `{ pair }` | `sync.js` (chegou algo de outro aparelho: músicas, curtidas, playlists, escutas) | `aparelhos.js` (redesenha Início e Retrospectiva) |
| `rede` | `{ was, now }`: o `V.rede.state` de antes e o de agora | `rede.js` (mudou o estado, ou a permissão "Rede local" do site) | `sync.js` (conta ao outro aparelho, no `hi`), `aparelhos.js` (redesenha, oferece a permissão e tenta de novo quando ela chega) |
| `lyrics` | id da música | `letras.js` (a procura começou ou acabou, ou a letra mudou) | `verso.js` (lê a letra de novo) e `fluxo.js` (o lugar do verso), se for a música atual, e `encarte.js`, se for a da página aberta |
| `letra` | id da música | `verso.js` (a letra da música atual chegou, mudou ou sumiu) | `ui.js` (o lugar do verso: classe `sing`) e `fluxo.js` |
| `track` | track ou `null` | `player.js` (ao carregar e ao restaurar) | `equalizador.js` (a curva da música; vem antes de todos) e `equalizador-tela.js`, `trecho.js` (pausa a prévia), `ui.js` (barra, cartões, fila), `verso.js` (lê a letra dela), `fluxo.js`, `encarte.js` e `rio.js`, `letras.js` (procura a letra dela antes das outras), `platform.js` (bandeja) |
| `state` | | `player.js` (tocar, pausar, carregando) | `ui.js`, `verso.js` (o verso que corre para o lado e a tela acesa), `platform.js`, `trecho.js` (pausa a prévia), `equalizador-tela.js` (o editor) |
| `time` | | `player.js` (`seek`, `timeupdate`) | `ui.js` e `fluxo.js` (acordam o que acompanha a música: ela pode ter pulado de ponto) |
| `store-full` | | `store.js` (uma gravação não coube no aparelho, 2.0.1) | `ui.js` (o aviso, no máximo a cada 30 min) |
| `volume` | | `player.js` | `ui.js` |
| `queue` | | `player.js` (fila ou contexto mudou) | `ui.js`, `rio.js`, `fluxo.js` (o número da faixa e a preparação do próximo rótulo) |
| `mode` | | `player.js` (aleatório ou repetir) | `ui.js` (o mesmo estado em todos os botões), `rio.js`, `fluxo.js` |
| `play-error` | `{ track, code }`, com `code` = `permission`, `session`, `codec`, `missing`, `read` (está lá e não abre), `slow` ou `error` | `player.js`, `ui.js` | `ui.js` (toast com a ação certa). É a música que a pessoa escolheu |
| `play-skip` | `{ list: [{ track, code, all }] }`; `all`: a pasta inteira dela ficou para trás | `player.js` (uma música começou, e outras não abriram antes dela, 1.9.12) | `ui.js` (um aviso só, que soma com o anterior se ele ainda está na tela) |
| `play-stop` | `{ track, code, list }`, com os códigos de `play-error` e mais `sound` (a saída de som não volta) e `held` (o sistema não deixou começar) | `player.js` (parou de vez, 1.9.12) | `ui.js` (o motivo e o botão para seguir) |
| `play-end` | `{ src, shuffle }` | `player.js` (uma lista de mais de uma música acabou, sem repetir, 1.9.12) | `ui.js` ("“Nome” terminou.", com "Tocar de novo"), a não ser que o aparelho do Modo CD já mostre o fim (`P.over`, 2.3) |
| `nap` | | `player.js` (o timer mudou, ou passou mais um minuto, 1.9.13) | `ui.js` (o que tem a classe `nap`) |
| `play-nap` | `{ min }` (ou `{}`, no fim da música) | `player.js` (o timer parou a música) | `ui.js` (o aviso, com "Continuar") |
| `permission` | | `ui.js` (acesso à pasta concedido pelo toast), `aparelhos.js` (o mesmo, pedido pelo outro aparelho) | ninguém por enquanto (gancho livre) |
| `view` | route | `ui.js` (`render`) | `fluxo.js` (marca a interface escolhida nos botões de Ajustes), `equalizador-tela.js` (sair da página larga a curva que era só experimentada) |
| `art` | | `library.js` (`setArt`, agrupado em 120 ms; `importBackup`), `artwork.js` (`setOn`) | `ui.js` (redesenha a tela e a barra), `player.js` (capa da notificação do sistema), `fluxo.js` (palco), `encarte.js` (caixas), `rio.js` (a lista) |
| `art-progress` | `V.art` | `artwork.js` (andamento da busca automática) | ninguém por enquanto (o texto de Ajustes, `#art-status`, é trocado direto) |
| `fluxo` | `true` ou `false` | `fluxo.js` (`F.show`) | ninguém por enquanto (gancho livre) |
| `eq` | | `equalizador.js` (`apply`: mudou o texto, o liga e desliga, a intensidade ou a prévia) | `equalizador-tela.js` (redesenha a página, a janela, o botão do player e as etiquetas) |
| `eq-texto` | o motivo (`'colar'`, `'curva'`, `'escolha'`, `'excluir'`, `'arquivo'`, `'copia'`, `'desfazer'`, `'backup'` ou `'aparelho'`) | `equalizador.js` (`commit`, depois de gravar ou de desistir) | `sync.js` (vira operação `eq`, menos o que veio de outro aparelho) |
| `settings-mounted` | elemento da tela | `views.js` (Ajustes) | `platform.js` (app de desktop do Claude) e `pwa.js` (app instalável), os dois na seção `#desk-set` |
| `listens-cleared` | | `retro.js` (`clear`) | `player.js` (esquece a audição que retomaria depois de recarregar) |

Os ganchos das telas para o motor dos aparelhos não são eventos: `aparelhos.js` preenche `V.sync.ui` com `ask(par, resumo)` (devolve a regra `'tudo'`, `'curtidas'` ou `'nada'`), `progress(par, sessão)`, `done(par, resultado)`, `paired(par, papel)`, `left(par)` (o outro aparelho desconectou este) e `needPerm(par)`.

## Rotas e contextos tocáveis

- **Rota:** `{ v: 'album', id: 'a12ab' }`. `UI.go(rota)` navega, `UI.step(-1 | 1)` volta ou avança, `UI.refresh()` redesenha mantendo a rolagem, as prateleiras e o foco. Com o Modo CD na frente, `UI.go` para um álbum, artista ou playlist abre dentro dele.
- **O equalizador** guarda dois campos a mais na rota: `tab` (`'agora'`, `'curvas'` ou `'arquivo'`) e `q` (a busca das curvas). Assim, voltar para a página cai na mesma parte.
- **Links no HTML:** `data-go="album" data-id="..."`. O clique é tratado em `app.js`.
- **Contexto tocável:** uma string `tipo:id` que `UI.resolve(ctx)` transforma em `{ ids[], src }`. Tipos:
  - `album:<id>`
  - `artist:<id>` (as 10 mais ouvidas primeiro)
  - `playlist:<id>`
  - `liked`
  - `mix`
  - `genre:<chave>`
  - `decade:<ano>`
  - `songs`
  - `search`
  - `retro:<período>` (as mais ouvidas de `2026`, `30d` ou `all`, na ordem desenhada na tela: `UI.retroIds`)
- **Tocar:** `UI.playCtx(ctx, { shuffle, index })` toca um contexto. Sem `index`, começa pela primeira ou, com o aleatório ligado, por qualquer uma, menos num álbum, que começa sempre pela primeira (2.8.5). Com `shuffle: true` ("Tocar no aleatório"), o sorteio é inteiro e vale só para essa lista (2.8.8). Num contexto que já está tocando, o botão `data-act="play"` pausa (1.9.11, `UI.ctxOn`). Um botão com o ícone do aleatório nunca toca: `data-act="shuffle-toggle"` só troca o modo. O `src` vai para o histórico e aparece como "Tocando de..." na tela cheia.

## Fluxos principais (resumo)

Os detalhes estão em `docs/ARQUITETURA.md`.

1. **Boot** (`app.js`):
   1. `V.copia.claim()`: espera a vez, se outra cópia da Trilha estiver aberta e ocupada no mesmo aparelho (sem a trava, segue na hora);
   2. `store.init()`. Se o banco de quem já tem biblioteca não abre, mostra "A biblioteca não abriu" e para aqui, até a pessoa tentar de novo ou abrir sem ela (1.7.1);
   3. lê `settings` e `sorts`;
   4. `L.load()`;
   5. instala os exemplos se a biblioteca está vazia e `demoDone` não existe;
   6. `V.eq.load()` e `P.restore()`, nesta ordem: a música restaurada já aparece com a curva dela;
   7. pinta a barra;
   8. `UI.go(âncora ou 'inicio')`;
   9. `V.plat.applyHot()` e `initDesktop()`;
   10. `V.pwa.start()`: passa a receber as músicas e os atalhos que o sistema mandar (app instalado) e abre os arquivos deixados em `kv` `abrir` por uma cópia que assumiu;
   11. `V.repetidas.start()`: 4 s depois, confere as cópias idênticas e apaga as que sobram.
2. **Importar.** A entrada pode ser o botão (`<input webkitdirectory>` ou `showDirectoryPicker`) ou arrastar e soltar (`L.fromDrop`). Depois:
   1. `UI.importFlow` escolhe o modo (`copy`, ou `session` se não couber);
   2. `L.importEntries` lê as tags, a capa (embutida ou `cover.jpg` da pasta) e a letra (embutida ou `.lrc`);
   3. grava em lotes, chama `changed()` e emite `import`;
   4. os exemplos saem sozinhos quando entra a primeira música real.
3. **Pasta vinculada** (Chrome/Edge, fora de iframe):
   1. `L.pickRoot()` guarda o handle da pasta;
   2. `L.scanRoot(root, ask)` lê a pasta e importa no modo `link` (`src: 'handle'`);
   3. o que sumiu da pasta é removido. Se sumiu tudo, ou 20 músicas ou mais que são mais da metade, a Trilha pergunta antes (`UI.askGone`); sem ninguém para responder, nada sai (1.7.1).
4. **Tocar:**
   1. `P.playContext(ids, índice, src)` monta a ordem (aleatória ou não; as regras estão em `docs/ARQUITETURA.md`, 5.1);
   2. `load(id)` pede o arquivo a `L.getFile(t)`, que sintetiza o exemplo ou, se foi a pessoa que mexeu, pode pedir permissão à pasta;
   3. cria um `blob:` URL e toca (com `wait`, só depois de o aparelho do Modo CD ler o disco, 2.3). Com alguma curva em uso, `V.som.ready()` põe antes o `<audio>` no caminho do equalizador, e `V.eq.swap()` troca a curva junto com o arquivo (1.8);
   4. com menos de 30 s para o fim, abre a próxima (`prepare`) e lê o começo dela: a que não abre fica para trás antes da hora;
   5. se uma música falha, `failed` procura a próxima que abre, em silêncio e sem limite; se nenhuma abre, `stop` para na primeira que falhou, com o motivo na tela (`docs/ARQUITETURA.md`, 5.6).
5. **Busca:** `L.search(q)` compara o texto normalizado de cada música (sem acento). Devolve `{ q, top, tracks[], albums[], artists[], playlists[] }`, com ids nas listas e `top = { type, item }` para o "Melhor resultado".
6. **Contar e lembrar uma música:**
   1. a música conta depois de min(30 s, max(5 s, metade da duração)) de escuta de verdade;
   2. `L.countPlay` soma o play, põe no histórico recente e devolve o momento;
   3. `V.retro.start` cria o registro do diário com esse mesmo momento; `progress` atualiza os segundos ouvidos (gravados a cada 15 s, ao pausar e ao sair).
7. **Retrospectiva** (`#retrospectiva`): `V.retro.load()` lê o diário na primeira vez que alguém precisa dele; `summarize(log, período)` faz todas as contas; `views.retrospectiva` só desenha.

## Receitas

### Adicionar uma tela
1. Em `js/views.js`, escreva `views.minhaTela = (r) => ({ title: 'Minha tela', html: '<div class="view">...</div>', mount(el) { /* eventos, listas */ } })`.
2. Para listas de músicas, use `UI.mountList(elemento, { ids, src, numbers: 'index' })`. A lista é virtual e aguenta dezenas de milhares de linhas.
3. Se for tela de primeiro nível:
   - acrescente o nome em `TOP` (existe em `js/ui.js` **e** em `js/app.js`);
   - crie o link no `index.html` com `data-go` e `data-nav`;
   - no celular só há 4 abas: diga em `TAB` (`js/ui.js`) qual delas acende. É também para onde a seta de voltar leva quando não há tela anterior.

   Se for tela de detalhe: acrescente em `SECTION` (`ui.js`) qual item do menu deve ficar aceso.
4. **Um `<h1>` por tela, dentro do `html` dela**, com `pageH(título, contagem, botões)` ou `hero(...)`. No celular, o `title` já aparece na barra do alto: `pageH` esconde o `<h1>` ali, e o `hero` esconde o da barra. Numa tela sem nenhum dos dois, `<h1 class="sr">`. Acrescente-a em `routes`, de `tests/navegar.mjs`.
5. Link para ela: `<button class="c-link" data-go="minhaTela" data-id="...">`. Não use `href="#..."` em links internos: só as telas de primeiro nível têm âncora.
6. **A capa que viaja** (2.3) vem de graça: se o link está num `.card`, `.best` ou `.lib-item` com `.art`, e a tela nova começa com `hero(...)`, a capa vai de um ao outro e volta. Fora disso, a troca é seca. Por 0,4 s a tela que sai continua na página, sem os ids: procure as partes de uma tela a partir de `#view`.

### Adicionar uma ação de clique
1. Em `js/app.js`, acrescente uma entrada no mapa `ACT`: `'minha-acao': (el, evento) => { ... }`.
2. No HTML: `<button class="ib" data-act="minha-acao" data-id="..." aria-label="...">`. Os parâmetros vão em atributos `data-*`.

Não adicione `addEventListener` por botão: um único ouvinte de clique em `document` despacha tudo.

### Abrir algo por cima da tela
1. Um diálogo sai de `UI.dialog` e já fecha com Esc, com um toque fora e com o Voltar do Android. O foco vai para o primeiro campo ou botão à vista. Se o botão que está com o foco for sumir, passe o foco adiante antes.
2. Uma camada própria (como a letra inteira do Modo CD) chama `const solta = UI.onBack(fechar)` ao abrir e `solta()` quando fecha por outro caminho. Sem isso, o Voltar do Android sai da Trilha.
3. Escolha o `z-index` na tabela "Camadas" de `docs/DESIGN.md`.
4. Confira no celular que a janela aparece. As classes que escondem algo por tamanho de tela têm nome próprio (`.t-wide`, `.t-slim`): na 1.7, `.wide { display: none }` escondia também as janelas `.dlg.wide`, e três delas abriam invisíveis no celular. Janela nova entra na lista do grupo `telas` de `tests/situacoes.mjs`.

5. Se um Enter dentro de um campo fecha a janela: `if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault();` antes de fechar. Sem isso, o resto da mesma tecla aperta o botão que recebe o foco de volta (1.8.1).

### Pôr algo que se arrasta
1. Um `<input type="range">` já vem com a regra do dedo (`slide`, em `ui.js`): rolar a tela a partir dele não muda nada. Um controle próprio, como a barra do Modo CD, precisa decidir pela direção: só vale depois que o dedo andar de lado.
2. Trate `pointercancel`: o sistema pode tomar o toque no meio (gesto de voltar, ligação), e o controle não pode ficar preso.
3. O que se arrasta pertence à música, ou à tela, em que o arrasto começou. Guarde qual era e confira ao soltar: ela pode ter acabado nesse meio-tempo.
4. Uma tela que se redesenha sozinha não pode trocar o elemento que está na mão da pessoa.

### Mostrar a letra em mais um lugar

1. No `index.html`, a caixa: `<div class="rolo">` para a letra inteira, ou `<button class="verso">` para o verso de agora (com a classe `one`, uma linha só).
2. No CSS, embaixo da capa e do nome da música, com a altura tirada da janela, nunca do texto. A letra não empurra nada.
3. No JS, uma chamada só: `V.verso.rolo(caixa, { on: () => … })` ou `V.verso.legenda(botão, { on: () => … })`. `on` diz se a caixa está à vista e quer a letra agora; quando a resposta mudar, chame `V.verso.paint()`.
4. Acrescente a tela à conferência de `tests/verso.mjs` (`wrong`), que aponta o verso repetido, cortado, coberto ou fora do lugar.

### Mostrar um aviso
`UI.toast('Texto', { key, action, run, ms })`. Dê a mesma `key` aos avisos do mesmo assunto: o novo toma o lugar do anterior, em vez de empilhar e cobrir os botões. O que muda uma playlist ou a fila oferece "Desfazer", que devolve só o que saiu, sem apagar o que mudou depois. O aviso fica por cima das janelas: se o botão dele leva a outra tela, use `UI.leaveTo(rota)`, e não `UI.go` (1.9.13).

### Adicionar uma prateleira
`UI.shelf('Título', cartões, 'rota do "Mostrar tudo"')`, com cartões de `UI.albumCard`, `UI.artistCard`, `UI.playlistCard` ou `UI.sourceCard` (que diz o tipo embaixo do nome). Uma prateleira tem um tipo de coisa só, a não ser que o título diga a mistura ("Continue ouvindo").

### Adicionar um ajuste
1. Valor padrão em `UI.settings` (`js/ui.js`).
2. Leitura no `boot()` e gravação em `saveSettings()` (`js/app.js`, também em `UI.saveSettings`). Hoje `saveSettings` grava `dynColor`, `webArt`, `webCD`, `webLyr`, `layout`, `visual`, `verso`, `repeated`, `left` e `ruidos`: inclua o campo novo.
3. Linha na tela `views.ajustes` com `.set-row` e uma chave `<button class="sw" role="switch" data-act="toggle-x" aria-checked="...">`.
4. A ação em `ACT` inverte o valor, grava e atualiza `aria-checked`.

### Usar um id guardado antes
Um id de música que ficou guardado, ou que chega de fora, pode ser de uma cópia que está escondida ou de um arquivo que já saiu. Use `L.find(id)` (a música que aparece, ou nada) ou `L.shown(id)` (o id dela). `L.tracks.get(id)` só serve para ids que acabaram de sair da biblioteca: uma linha da lista, `P.current`, `L.playlists`. Um dado novo de cada música (como `plays`) também precisa passar da cópia para a que aparece: `pass`, em `js/library.js`.

### Ler um campo novo das tags
1. `js/tags.js`: leia o campo em cada formato relevante e inclua no objeto `Meta`. Atualize o comentário do topo.
2. `js/library.js`, `importEntries`: copie o campo para o objeto `t`.
3. Mostre onde fizer sentido, por exemplo em `UI.details` (`js/ui.js`).
4. Teste: gere o campo em `tests/make_fixtures.py`, ponha o valor esperado em `expected.json` (o script faz isso) e o nome em `FIELDS` de `tests/tags.test.mjs`.
5. Arquivos já importados e não modificados não são relidos (mesmo `size` e `mtime`). Para preencher o campo nos antigos:
   - crie um número de versão no track (por exemplo `t.v = 2`);
   - acrescente `&& old.v === 2` à condição `same` em `importEntries`;
   - a pessoa então adiciona a pasta de novo.

### Adicionar um atalho de teclado
1. `js/app.js`: um `case` no `switch` do `keydown`. Ele já ignora teclas digitadas em campos de texto.
2. `js/views.js`: uma linha em `KEYS`, que alimenta o diálogo da tecla "?" (e do botão "Ver atalhos", em Ajustes).
3. `README.md`: a tabela de atalhos.

### Mexer no equalizador
1. **No texto ou nas regras:** só em `js/curvas.js`, com um caso em `tests/curvas.test.mjs`. O que já está gravado, o que a pessoa tem guardado em arquivo e o que o outro programa dela exporta precisam continuar valendo: não mude o que uma linha quer dizer. Formato por extenso em `docs/ARQUITETURA.md`, seção 19.
2. **Para mudar as curvas** de dentro do app, faça as linhas novas com uma função de `V.curvas` e grave com `await V.eq.commit(linhas, motivo)`. Nunca escreva `eq:texto` direto: a cópia de antes, a música que toca, as telas e o outro aparelho dependem do `commit`. Um motivo novo ganha um nome na lista de cópias (`WHY`, em `equalizador-tela.js`).
3. **Botão novo nas telas:** `data-act="eq" data-key="minha-acao"` e uma entrada em `ACTS` (`equalizador-tela.js`). A tela se redesenha sozinha com `paint()`, por pedaços, sem perder o foco nem o que a pessoa está arrastando. Não chame `UI.refresh()` nela.
4. **No som** (`js/som.js`): o ramo "direto" não pode mudar uma amostra sequer, e uma troca não pode estalar nem passar do volume de antes. `tests/equalizador.mjs` mede o som que sai do app; `V.som.chain` roda também num `OfflineAudioContext`, para medir à parte.
5. **Entre aparelhos:** cada curva e cada regra é um item com hora (`stamp`, `join`, `bring`). Os dois lados precisam chegar ao mesmo texto fazendo a mesma conta, também com um deles numa versão anterior: casos em `tests/sync.test.mjs`.
6. **Na tela:** nada de "dB", "ganho", "banda" ou "limitador". Os nomes que a pessoa vê estão em `docs/DESIGN.md`, "Equalizador".

## Testes

Vários de uma vez (1.9.3):

```bash
node tests/todos.mjs                    # os que não precisam de navegador: segundos
node tests/todos.mjs verso fluxo:uso    # só estes; depois dos dois-pontos, os grupos do teste
node tests/todos.mjs tudo               # todos, menos rede.mjs e perf.mjs
```

Ele faz os arquivos de áudio de teste na primeira vez, roda alguns ao mesmo tempo (`JUNTOS=2` muda quantos) e diz, no fim, o que falhou e onde ler. Precisa do Node 20 ou mais novo; os de tela, do Playwright com o Chromium, instalado **fora** do projeto (a variável `PLAYWRIGHT` aponta para o pacote); os que importam áudio, de `ffmpeg` e de `pip install mutagen pillow`. O que falta aparece como "não rodou", e o resto continua. **Num computador ocupado, um teste de tela pode falhar por demora:** rode-o de novo, sozinho, antes de procurar o defeito.

Se o ambiente não permitir a conexão WebRTC, `CANAL_SIMULADO=1 node tests/todos.mjs tudo` usa um canal local em `aparelhos`, `duas-copias`, `imagens`, `nativo` e `envio`. O pareamento, o relay de teste e os dados passam pelo código da Trilha. Para validar a conexão entre dispositivos, rode também sem a variável e confira em dois aparelhos reais. A parte de celular de `segundo-plano` precisa de um Chromium completo com `chrome://media-internals`.

Cada um, e o que ele cobre:

```bash
node tests/library.test.mjs
```

Precisa do Node 18 ou mais novo. Resultado atual: 188 de 188. Desde a 1.7, também: as sugestões (`L.suggest`), as mudanças de ordem numa playlist e a limpeza das capas. Desde a 1.9.3, as variações do `.lrc`: marcas por palavra, dois-pontos no lugar do ponto, o verso e a tradução no mesmo instante. Desde a 2.0.1, a pasta de dentro que não abre, duas pastas vinculadas com o mesmo nome, a capa da pasta nos álbuns de vários discos e o backup que não é da Trilha. Desde a 2.2.2, as músicas que o navegador não guarda (`job.unsaved`), as pastas ocultas e a pasta que no Android não é vinculada.

```bash
node tests/repetidas.test.mjs
```

As músicas repetidas (1.9.13), sem navegador: quais são a mesma (título, faixa, artista, duração, álbuns de mesmo nome em pastas diferentes) e quais não são, qual aparece, o que passa de uma para a outra (curtida, plays, letra, capa, playlists, histórico), o player que troca o id sem parar, importar de novo, uma pasta em que os arquivos mudaram de nome, tirar, apagar as cópias, "Separar", uma playlist gravada com o id de antes, reabrir e o backup. São 116 verificações.

```bash
node tests/retro.test.mjs
```

Diário de escuta e contas da Retrospectiva, sem navegador (Node 18 ou mais novo), e o backup, inclusive restaurado em outro aparelho com os mesmos arquivos fora das pastas. Resultado atual: 64 de 64.

```bash
node tests/artwork.test.mjs
```

Fotos e capas, sem rede e sem navegador, com respostas do Deezer simuladas: a conferência de artistas e álbuns, a regra do nome sozinho, os valores guardados (`L.cleanArt`, que só aceita endereços do Deezer), o que aparece na tela, as cópias no aparelho, os erros (limite de pedidos, sem internet, sem resposta, resposta estranha), a busca desligada, o que chega no meio dela, a edição dos amigos sem cópias (2.2.3) e o backup. Resultado atual: 94 de 94.

```bash
node tests/letras.test.mjs
```

A busca de letras (1.9), sem rede e sem navegador, com o LRCLIB de mentira de `tests/lrclib.mjs`: separar o título do que não muda a letra, a versão (ao vivo, acústica, remix...), o artista entre vários, a duração, o que vai no pedido, a ordem da busca, os erros (sem internet, limite de pedidos, resposta estranha, disco cheio), o que fica guardado, o que a busca nunca troca, o que chega no meio dela e a releitura do arquivo. Resultado atual: 126 de 126.

```bash
node tests/fluxo.test.mjs
```

As 76 verificações do Modo CD em Node abrangem o progresso, a letra, as cores, o título, a serigrafia, o encaixe da foto do disco, as médias da tinta por raio, a velocidade de leitura e a frenagem em diferentes cadências de tela.

```bash
node tests/disco.test.mjs
node tests/rotulos.test.mjs
```

Os rótulos de CD (1.9.24), sem rede e sem navegador. `disco.test`, 24 verificações: o CD achado em fotos desenhadas ali mesmo, ponto por ponto, e as que não são de um disco inteiro, recusadas. `rotulos.test`, 100 verificações, com serviços de mentira e nomes inventados: o título sem o que fala da edição, o grupo certo entre vários parecidos (na dúvida, nenhum), as edições que mais prometem, as fotos que não servem, o serviço que recusa seis de cada sete pedidos, o que não atende nunca, a foto que não chega, desligar no meio de uma espera, o que as versões anteriores deixaram gravado, a ordem da fila, sem internet e sem espaço.

```bash
node tests/qr.test.mjs
```

O gerador de QR code: matrizes iguais às de referência (feitas pelo segno, em Python, em várias versões, níveis e máscaras), capacidade de cada versão, padrões de alinhamento, o exemplo de Reed-Solomon da norma, a escolha da versão (inclusive com acentos) e o SVG. Resultado atual: 32 verificações (Node 20 ou mais novo).

```bash
node tests/curvas.test.mjs
```

O texto do equalizador (1.8), sem navegador e sem som: ler curvas, regras, blocos e comentários, com os erros que cada linha pode ter; qual curva vale para cada música (música antes de `*`, a de cima, vários artistas, acentos, versões, Remix e Deluxe); colar com o resumo, trocar o igual e juntar o resto; excluir, e a recusa de excluir uma curva em uso; renomear; exportar e ler de volta; a resposta dos filtros e o quanto baixar antes; e a junção entre aparelhos, com um relógio adiantado e, ao acaso, três aparelhos que mudam coisas e se encontram em qualquer ordem. Desde a 1.9.13, também: a mesma curva para várias músicas, o pedido a uma IA e a resposta com conversa em volta, e quanto uma curva muda o volume; e, desde a 2.0.1, a curva com nome só de números. Resultado atual: 232 verificações.

```bash
node tests/sync.test.mjs
```

A sincronização sem navegador: cifra e chaves do par, as assinaturas de `js/nostr.js` contra os 8 vetores de assinatura do BIP-340 e o id dos eventos (NIP-01), operações locais, a primeira conexão (estado completo), os recados, a junção que conserta diferenças, o repasse com três aparelhos, desconectar e conectar de novo, o par guardado e, desde a 1.7, qual imagem vale entre dois aparelhos, as capas que não podem sumir e a playlist montada música por música; e, desde a 1.8, as curvas do equalizador (a mudança mais nova vence, o apagado não volta, três aparelhos, recados perdidos ou tortos, um aparelho sem espaço, um par numa versão anterior); e, desde a 1.9, as letras (a música nova chega com a dela, e ligar a busca num aparelho liga no outro); e, desde a 1.9.9, a procura pelo outro na rede (que redes valem, em que ordem os endereços são tentados, o que cada candidato conta); e, desde a 1.9.13, as músicas repetidas nos dois lados (um arquivo que muda de nome, some, volta ou é trocado por um melhor, com recados perdidos); e, desde a 2.0.1, a playlist enorme, dividida em recados que cabem, e o que falta a um terceiro aparelho. São 216 verificações.

```bash
node tests/permissao.test.mjs
```

A permissão de rede local do Android (1.6.2), sem navegador e em uns 7 s (as esperas são de verdade):
- a conferência do `sw.js`, com uma rede que recusa na hora só os endereços dela, como o Android 17, com o roteador que responde, com tudo mudo, com e sem internet, num hotspot pequeno, e a versão do Android que ele conta;
- o `V.rede`: a versão do Android e o navegador (também no Firefox), quando não precisa conferir, o endereço daqui (e não o da operadora), o tablet sem versão, o `ok` sem prova de um service worker antigo, o pedido ao conectar um aparelho, o pedido aceito, recusado e aceito depois, a troca do 4G pelo Wi-Fi, o service worker antigo que não conhece a pergunta e a cópia parada, que não fala com a rede.

Resultado atual: 76 verificações.

```bash
python3 tests/make_fixtures.py /tmp/fixtures
```

```bash
node tests/tags.test.mjs /tmp/fixtures
```

Precisa de `ffmpeg`, `pip install mutagen pillow` e Node 20 ou mais novo. Resultado atual: 21 arquivos e mais os montados no próprio teste (o campo `ARTISTS`; acentos gravados numa codificação e declarados em outra; dois ID3 no mesmo MP3; M4A de 88,2 e 96 kHz e ALAC com vários artistas e gêneros), 221 verificações.

```bash
node tests/e2e.mjs /tmp/fixtures /tmp/capturas
```

Precisa do Playwright com Chromium. São 108 etapas. A abertura por `file://` depende das permissões do navegador. O teste sobe um servidor próprio numa porta livre e cobre:
- computador, tema escuro: tocar, fila, curtir, playlists, busca, letra, backup;
- importação dos arquivos de teste;
- recarregar a página e continuar de onde parou;
- remover álbum;
- pasta vinculada (simulada com OPFS);
- Retrospectiva: vazia, primeira música contada, recarregar no meio da música sem contar de novo, um ano de dados, gráficos (mouse, teclado e tabela), períodos, tocar e salvar as mais ouvidas, backup e apagar o histórico;
- celular 390×844;
- tema claro em 1440 px e 860 px;
- correções da 1.2: foco e teclado nas listas e no menu, playlists, ReplayGain ilegível, listas que não tocam ou desatualizadas, remover a música que carrega, importação e pasta desvinculada no meio, e a lista da busca rolada até o fim;
- artistas separados como no Spotify ("A; B", "A / B", participação no título, "&" de dupla inteiro), o submenu "Ir para o artista", a biblioteca de antes da 1.3 se arrumando ao abrir (e, desde a 1.3.1, a música lida numa pasta "Álbum - Artista" repetida) e o foco sem contorno no título ao trocar de tela pelo teclado;
- app instalável: a lista `SHELL` contra as pastas, o Chrome considera o app instalável (manifesto e ícones), tudo guardado, abre sem internet (também numa subpasta de um servidor que troca `/index.html` por `/`), rede primeiro com espera de 4 s, convite de instalação, atalhos do ícone, "Abrir com", texto do iPhone, texto dentro do app instalado (a tela cheia comum não conta) e nenhum service worker por `file://` ou dentro de iframe;
- fotos e capas (1.4), com o Deezer simulado (o Playwright responde aos pedidos da API e das imagens): o aviso da tela Artistas liga a busca; "Trocar foto…" escolhe uma opção, que continua valendo com a busca desligada; as cópias guardadas aparecem sem internet, também depois de recarregar; sem a imagem, a tela volta para a capa dos arquivos; dentro de um iframe, a busca some;
- Modo CD (refeito na 2.0): escolher em Ajustes, abrir na Coleção e continuar aberto ao recarregar; achar um CD em Procurar e ouvi-lo, com a barra segmentada e a letra sincronizada; a posição na barra (teclado, clique e dica); Procurar só pelo teclado; pôr uma faixa na fila pelo encarte, e a tecla Q; Esc, uma camada por vez, "Interface Clássica" no ⋯ e a tecla V; o nome do artista, que filtra a estante; janela nova e atalho para uma tela (com a trava da 1.6.1: a janela nova assume, a primeira mostra o aviso, e a vez volta quando a nova fecha); tela baixa no tema claro, sem nada sobreposto; a fila aberta numa tela média, coberta pelo Modo CD e pela tela cheia; e o celular.

Sem a pasta de fixtures, ele pula a importação. Se ele não achar o Playwright, aponte a variável `PLAYWRIGHT` para o pacote.

Depois de mudar algo visual, olhe as capturas da segunda pasta, ou só as telas que mudou, em qualquer tamanho de janela e nos dois temas:

```bash
node tests/fotos.mjs /tmp/fotos                       # um computador e um celular, no escuro
node tests/fotos.mjs /tmp/fotos claro 1246x1015 so:agora,fluxo
```

```bash
node tests/playlists.mjs
node tests/fluxo.mjs            # ou "disco", "barra", "uso" (computador e celular) e "telas" (formas de tela), separados
node tests/modo-cd.mjs          # páginas compartilhadas, troca e faixas avulsas
node tests/ouvir-cd.mjs         # ou só alguns grupos: leitura, fim, sons
node tests/movimento.mjs
node tests/ordem.mjs            # ou só alguns grupos: contas, classica, rio, celular, tocando, remocao, aleatorio, reordenar
node tests/segundo-plano.mjs    # ou "computador" e "celular", separados
node tests/repetidas.mjs        # ou só alguns grupos: computador, pasta, celular
node tests/timer.mjs
node tests/inicio.mjs
node tests/navegar.mjs          # ou só alguns grupos: computador, celular, viagens
node tests/letras.mjs           # ou só alguns grupos: computador, falhas, volume, celular, dentro
node tests/verso.mjs            # ou só alguns grupos: tamanhos, vazios, telas, computador, celular, simples, fluxo, trechos
node tests/imagens.mjs /tmp/fixtures        # ou "vazio" e "cheio" no fim, separados
```

Os testes de tela, todos sobre `tests/navegador.mjs`: um computador (mouse e teclado) e um Android emulado ("Galaxy S24": toques de verdade e o botão Voltar), ao mesmo tempo. `CAPTURAS=pasta` guarda uma foto de cada etapa que falhar. Resultado atual, sem erros no console:
- `ordem.mjs`, 57 etapas (1.9.11 e 2.8.9): 4.000 mudanças ao acaso em "A seguir", comparadas com um modelo simples; arrastar com o mouse e com o dedo, Alt + ↑ ↓, Delete, os menus e "Desfazer", na Clássica e no Modo CD; a música que acaba no meio do arrasto; o ▶ que vira ⏸; a playlist que toca e muda, também de ordem (`reordenar`); e o aleatório: ligado no meio, até o fim, o sorteio (as 24 ordens possíveis saem com a mesma frequência), "anterior", escolher uma música, repetir tudo, recarregar, e 3.000 ações ao acaso sem nenhuma música repetida ou perdida; e, na 2.0.1, a música que toca tirada da biblioteca (`remocao`): a seguinte fica no lugar dela, pausada;
- `segundo-plano.mjs`, 20 etapas (1.9.12), com um navegador para cada uma: 16 no computador, com a janela minimizada (o CD que ainda ia ser lido e toca na hora, 2.3; quatro arquivos seguidos que sumiram, uma pasta sem permissão, tudo o que falta sem abrir, o fim do aleatório, um arquivo que nunca responde, a saída de som que falha e volta ou não volta, com e sem equalizador, um travamento sem erro nenhum), e 4 num Android simulado, onde a sessão de mídia, lida em `chrome://media-internals`, não pode cair em nenhuma troca. Não usa `navegador.mjs`: fala direto com o Chromium do Playwright, porque ele sempre finge que a página está à vista. `NAVEGADOR=/caminho/do/msedge` roda no Edge;
- `repetidas.mjs`, 16 etapas, incluindo artistas diferentes em arquivos do mesmo tamanho, o mesmo álbum adicionado de cinco jeitos, a mensagem de quem adiciona, as cópias idênticas que saem sozinhas, uma que vira cópia no meio da música, Ajustes, "Separar" e "Juntar de novo", "Apagar as cópias", os detalhes, reabrir, uma pasta vinculada (nada é apagado, um arquivo que muda de nome, o que não abre) e o celular;
- `timer.mjs`, 11 etapas (1.9.13): onde o timer aparece, o som que some no fim com o volume escolhido no lugar, "Continuar", desistir, a janela escondida (com os relógios atrasados), "No fim desta música" (também quando o navegador não avisa o fim) e os celulares de 360 e 320 px;
- `playlists.mjs`, 20 etapas: montar uma playlist (sugestões, busca, álbum inteiro, ouvir um trecho, mudar a ordem com o mouse, o dedo e o teclado, desfazer, fechar sem escolher nada, uma música que sai da biblioteca com a tela aberta), selecionar várias, arrastar até a barra lateral, o menu com ✓, as sugestões na tela da playlist, a fila que vira playlist e o Voltar;
- `movimento.mjs`, 13 etapas (2.8.10 e 2.8.11). Para o tempo num instante certo de cada passagem e mede as peças ali: próximas seguidas, voltar atrás no meio da troca, o dedo no disco que ainda chega, o verso que pousa na linha dele, a tela de antes que se apaga em oito mudanças, os caminhos até a Coleção e a troca dos CDs dentro dela, o encarte aberto e fechado depressa, a página que vira, a luz do disco, pular e voltar no meio de **Ouvir**, sair do Modo CD e a preferência por movimento reduzido;
- `passagens.mjs`, 12 etapas. Confere os movimentos do Modo CD, com o disco que toca indo do aparelho ao mini player e voltando, a caixa que abre quadro a quadro (a tampa sobre as abas, o disco dentro da tela, em várias janelas), a estante que anda sem a página e para na mão, a troca de discos só em Tocando e a preferência por movimento reduzido.
- `ouvir-cd.mjs`, 28 etapas (2.3). A **leitura** (10): a música de antes cala no toque, a nova sai do começo depois de o disco assentar e ser lido, e o que pula a espera (um toque, um botão, sair, apagar a tela) ou não a tem (o mesmo CD, uma faixa do encarte, a Clássica, o teclado, movimento reduzido); e uma leitura longa, em que a vigia do player não toma o silêncio por uma falha do som. O **fim** (7): o disco freia, "Tocar de novo", ▶, ⏭, ⏮ e a barra, o aviso de sempre fora dali, o aleatório e a Trilha reaberta. Os **sons** (11): o volume de cada um, medido num `OfflineAudioContext` com o peso que o ouvido dá a cada frequência (com `MEDIR=1`, mostra os números); nenhum ao passar os CDs na Coleção (2.8.2); nenhum contexto com a chave desligada; e, com ela ligada, um registro de tudo o que toca, contra o relógio da música, para provar que nenhum som passa por cima dela, com e sem o equalizador.
- `avancar.mjs`, 26 etapas (2.8): em cada jeito de mudar de música (botões, setas, teclas de mídia, arrastar o disco e o mini player), um comando anda uma e três andam três; e a tecla segurada, o fone que repete, a música que acaba na hora do toque e o arquivo que falha uma vez. E **Ouvir**, que começa o CD da primeira música com o aleatório desligado e ligado, e diz quando ela não toca neste navegador. E **Próxima** e **Anterior**, pelo botão e pela tela bloqueada, que seguem o CD do aparelho depois de desligar o aleatório;
- `caixa.mjs`, 18 etapas (2.8.12): o toque na caixa do CD toca da primeira música e vai para Tocando; a do CD que já toca, ou está em pausa, só vai para lá; dois toques valem por um; playlists, Curtidas e a playlist vazia; a estante ainda andando, o arrasto curto e o longo, a caixa vizinha; o botão **Encarte** à vista em sete formas de tela; o teclado e o movimento reduzido;
- `revisao-2812.mjs`, 18 etapas (2.8.12): cada uma nasceu de um defeito da 2.8.11, menos a que confere que um botão que continua no lugar recebe todos os toques;
- `acentos.mjs`, 30 etapas (2.8.1): a tinta de cada letra, medida pela fonte, contra a caixa do título e tudo em volta que corta;
- `revisao-283.mjs`, 8 etapas (2.8.3): **Tocar** começa pela fila que a pessoa montou; **Ouvir** num CD que não toca diz por quê e não mexe no que toca, no computador e no celular; uma seleção de **Músicas** e o "Abrir com" seguem a ordem escolhida no Modo CD;
- `encarte.mjs`, 31 etapas (refeito na 2.0): a Coleção só com o que importa, a caixa e os botões no mesmo lugar em todo CD, passar os CDs (setas, peteleco, a caixa vizinha) sem mexer no som, o encarte sem repetir o verso no mini player, a letra impressa que acompanha a música e não puxa quem lê outro trecho, a playlist comprida que abre na faixa que toca, Curtidas e Mix do dia, o ⋯ do CD, Ouvir, a volta para Tocando e para a estante, Procurar, a ordem da estante, ali e no botão do alto (2.0.2), os CDs de um artista, a lista grande em partes, a biblioteca que muda, a capa que chega enquanto se puxa um CD (2.0.1), o editor do rótulo e a busca de rótulos com o serviço cheio;
- `interrupcao.mjs`, 14 etapas (refeito na 2.0.1): a ligação que pausa e devolve a música do mesmo ponto, o que cancela a volta (o fone que saiu, o timer, a tecla de pausar), a página que nunca faz o app pedir o som, o iPhone e o volume com e sem equalizador;
- `fluxo.mjs`, 46 etapas (refeito na 2.0): 12 de uso no computador e 10 no celular (`uso`: o que está à vista e o que está no ⋯, "A seguir", o teclado, a roda do mouse, arrastar o disco e a barra, um segundo dedo, o mini player, a letra inteira, o descanso, a tela inteira, a biblioteca que esvazia, o Voltar, uma camada por vez); 5 da barra (`barra`, 2.1.1, incluindo o teclado, o visor, o alto contraste e o cache antigo); 4 do disco e das estampas (`disco`); e 15 de telas (`telas`: 18 formas de tela em 10 estados cada, sem nada sobreposto, cortado ou fora, e a caixa e o disco no mesmo lugar em todos os que os mostram, com e sem letra; Procurar e a biblioteca vazia em todas elas; o timer correndo; "reduzir movimento"; letra sem os tempos);
- `modo-cd.mjs`, 16 etapas. Confere as onze seções em duas larguras, o caminho de volta pelo botão e pelo teclado, o player, a fila, o encarte, a busca e uma biblioteca sem álbuns.
- `inicio.mjs`, 14 etapas: com uma coleção montada no teste, o que cada cartão diz, os atalhos, nenhuma capa cortada de 760 a 2000 px, as setas, a prateleira que fica no lugar, o toque e o Voltar; e, com o relógio do Playwright (`ctx.clock`), a saudação e o Mix do dia que trocam sozinhos de um dia para o outro;
- `navegar.mjs`, 27 etapas (1.9.1, 1.9.2 e 2.3): em cada tela, um `<h1>` só e o nome uma vez só à vista; a seta de voltar numa tela aberta direto; a ordem das listas em botões (computador) e num menu (celular); a Biblioteca com a conta de cada parte; o clique no campo de busca; "Suas playlists"; "Ver atalhos"; e os menus, que não repetem o que está à vista; e, na 1.9.2, a capa do player que abre "Tocando agora", os botões da barra sem passar por cima do tempo da música em 18 larguras, de 760 a 1920 px, e os gêneros em cartões neutros, com a conta e a mesma cor em Buscar, na página e no Início; e, na 2.0.1, as setas do teclado nas abas e o texto das perguntas para o leitor de tela; e, na 2.3, quantas músicas se veem ao abrir um álbum, o cartão e a linha que respondem ao dedo (e não a quem só rola a tela), e a capa que viaja (`viagens`), parada no começo e no fim de cada caminho para medir onde ela está: de cada tipo de cartão, no celular e no computador, na ida e na volta, com o toque no meio, a rolagem, uma coleção de 600 álbuns e o movimento reduzido;
- `letras.mjs`, 26 etapas (1.9), com o LRCLIB de mentira: ligar pelo painel "Letra" e ver a letra chegar e acompanhar; o que sai do aparelho, pedido por pedido (só título, artista e duração; sem cookie, sem referrer, sem nome do app); a coleção inteira; sem internet, depois de recarregar; não encontrada, trocar, tirar, abrir um `.lrc` antigo, voltar para a do arquivo; Ajustes; o serviço fora do ar, sem internet e a resposta que chega depois de trocar de música; o arquivo lido de novo, ou trocado por outra gravação; o Modo CD; o celular; dentro de um iframe; e o volume em "Tocando agora", em nove tamanhos de janela, sem um botão cobrir o outro;
- `verso.mjs`, 64 etapas (1.9.14), incluindo a visualização simples da Clássica, o botão de compartilhar só com o ícone, o nome acessível e 44 px para o toque, cartão, vídeo, corte pelos versos, ajuste do final, duração do áudio decodificado, cancelamento, download ao compartilhar, falta de espaço, reabertura e exclusão de vídeos e página local do Android. Também confere a caixa da capa medida com todas as músicas e todos os versos, nas duas interfaces e em 14 janelas (tem de ser sempre a mesma, com o verso inteiro à vista, embaixo da capa e do nome da música, e o botão de tocar no mesmo lugar); os vãos, em 11 janelas (`vazios`, 1.9.10): o verso curto no meio do lugar dele, o de 68 letras inteiro e do tamanho cheio, a letra inteira do nome até a barra, e a barra no mesmo lugar com ou sem a etiqueta da qualidade; o verso em todas as telas da Clássica, sem nada escondido atrás do player; as abas, o clique num verso, o arrasto com a música pausada, a letra que chega depois; os atalhos do teclado depois de um clique do mouse; puxar "Tocando agora" para baixo; e, no Modo CD, a letra andando embaixo da capa, a letra inteira, o descanso que não move nada e o verso com "A seguir" aberta; e, na 2.0.1, a tela que descansa entre uma mudança e outra sem atrasar o verso, e o navegador que não grava vídeo;
- `imagens.mjs`, 13 etapas: 6 com o celular vazio e 7 com o celular que já tinha as músicas. Um Deezer de mentira dá a cada aparelho imagens diferentes para o mesmo nome, para se ver de quem é cada uma. A última de cada parte (1.9.13) confere que "Trocar foto…" abre no celular sem o teclado por cima das imagens.

```bash
node tests/equalizador.mjs
```

O equalizador no navegador (1.8), num computador e num Android emulado ao mesmo tempo. Resultado atual: 39 etapas, sem erros no console. O som é medido de verdade: as músicas do teste são tons puros criados na hora, e o volume que sai do app em cada frequência tem que ser o da conta (`V.curvas.response`). Cobre colar com o resumo e os erros, a curva que troca junto com a música, a música sem curva que sai igual, escolher para a música ou para o artista, o editor (mouse, dedo, teclado, segurar − e +, sair sem salvar), renomear, excluir uma curva em uso, Desfazer, as cópias, editar o arquivo inteiro, Copiar, Compartilhar e Salvar, a intensidade, o liga e desliga, o backup e o que continua gravado depois de recarregar. Desde a 1.8.1, também: músicas chegando com a tela em uso, rolar com o dedo em cima de um controle, o editor aberto com a música pausada, um arquivo que começa com linha em branco e uma cópia estragada na lista. Desde a 1.9.13: comparar com e sem a curva (o som igual ao do arquivo, no mesmo volume, e os botões que não andam), arrastar no desenho com o mouse e com o dedo, a curva de um álbum e das músicas marcadas, e o pedido a uma IA.

```bash
node tests/situacoes.mjs                    # ou só alguns grupos: node tests/situacoes.mjs deitado telas
FIXTURES=/tmp/fixtures node tests/envio.mjs
FIXTURES=/tmp/fixtures node tests/envio.mjs segundo-plano
node tests/atualizacao.mjs
node tests/nativo.mjs
# Casos da auditoria da 2.5.2, à parte da bateria geral, na raiz do projeto
node tests/regressao-252.mjs
node tests/regressao-252-extra.mjs
node tests/estante-252.mjs
node tests/luz-252.mjs
```

Os testes da 1.7.1 e da 1.7.2, com o que as versões seguintes acrescentaram. Cada etapa nasceu de um defeito que existia na versão anterior (as de `nativo.mjs`, da ponte nova). Resultado atual, sem erros no console:
- `situacoes.mjs`, 141 etapas, em dezesseis grupos: o banco que demora, não abre ou apaga devagar, a pasta que volta vazia, o disco que enche no meio da importação e o pedido de proteção dos dados, o volume (e o do celular), uma música que ainda abre (pausar, trocar duas vezes seguidas, escolher o ponto), o foco do teclado em menus, janelas e no Voltar, o toque fora de uma janela ou de um menu, a fila de 3.000 músicas, o backup, o dedo que fica na tela, que rola por cima da barra de tempo ou que perde o toque no meio, o mini player, "Tocando agora" com o celular deitado, a letra que acompanha, o alto contraste (pelas cores de uma foto de cada controle), e o grupo `telas`: com a biblioteca de `estranha.mjs`, todas as telas (o equalizador nas três partes, com curvas e regras de nome enorme), a barra, a fila, o Modo CD, os menus e 24 janelas em 1440, 860, 360, 320 e 280 px de largura e num celular deitado, sem nada fora da tela, transbordando, cortado sem "…", por cima de outro texto, invisível ou sem o foco. Na 2.0.1 entraram `avisos` (o tempo de um aviso com botão e o aparelho que encheu; desde a 2.0.3, também o que um aviso ou o progresso da importação cobriria em "Tocando agora", em menus e em janelas. Na 2.2.1, também a transferência pelo ⋯ nos dois players), `entalhe` (nada embaixo do entalhe nem das barras do sistema, em quatro formas de tela) e `pintado`: a foto da tela tem de mostrar cada ícone e cada texto à vista, porque uma sombra por cima deles escapa de todas as outras medidas. Na 2.0.3, `tablet`: um tablet que se apresenta como um Linux, o Voltar, os textos, o nome da música no player, a barra lateral numa janela baixa e o encarte em pé e deitado; e, em `pintado`, as capas do Modo CD, que entram já pintadas ao abrir a Coleção (quadro a quadro, com as animações ligadas). Na 2.2.2, `android` (a pasta que entra como cópia, o aviso do “upload”, e uma pasta vinculada antes que vira cópia aos poucos), `iphone` (instalar antes de adicionar, “Adicionar aqui”, o código do computador, o app instalado e o iPad) e, em `disco`, a aba privada que recusa os arquivos;
- `envio.mjs`, 26 etapas, com dois aparelhos: cada música chega igual ao arquivo do disco, byte por byte, e vai direto para o `<audio>`; "Limpar biblioteca" no celular não tira nada do computador; um arquivo que sumiu lá não trava os outros, e volta quando ele volta; o celular que enche no meio (pela cota do site, pelo disco, ou entre o áudio e a letra) guarda o que coube, avisa, não baixa de novo à toa e não deixa áudio sem dono; "Limpar tudo" no meio de um envio não deixa nada voltar, nem ao reabrir; "Desconectar" no meio não promete que o envio continua e, sem internet, vale na hora. Com a Trilha fora da tela (1.9.8 a 2.8.7): receber e mandar com a conexão caindo no meio, a oferta nova que chega antes de o celular perceber a queda, a passagem pelo 4G, "Parar" durante a espera, e o aviso na volta ao Chrome;
- `atualizacao.mjs`, 14 etapas: um servidor que responde como o GitHub Pages publica uma versão nova com a rede boa, lenta, caindo no meio e sem internet, e cada página aberta tem o `index.html` e os scripts da mesma versão. Com o `sw.js` da 1.7, elas falham. Na 2.0.1, também: o app fechado, com o service worker dormindo; o servidor que responde com erro; um arquivo a mais na versão nova; a cópia de outro site no mesmo endereço; e o service worker encerrado no meio da troca. Na 2.8.5: a versão nova que demora mais de 4 s, a internet que cai antes ou depois de ela chegar e outra versão que sai no meio;
- `nativo.mjs`, 21 etapas: a ponte com o app para Android, com um app de mentira que guarda o que a página manda e responde como a `Ponte.java`; também sem o Compartilhar, como no primeiro app, e com o número da ponte escrito na página, como no da Trilha 2.0.

```bash
node tests/aparelhos.mjs /tmp/fixtures /tmp/capturas-aparelhos
ORDEM=computador node tests/aparelhos.mjs /tmp/fixtures   # ou ORDEM=celular
CELULAR=/tmp/anterior node tests/aparelhos.mjs /tmp/fixtures   # ou COMPUTADOR=: aquele aparelho usa a Trilha dessa pasta
```

Os aparelhos conectados de ponta a ponta, com dois Chromium (computador 1280×860 escuro e celular Android "Galaxy S24" claro) e um relay Nostr mínimo (`tests/servidor.mjs`: WebSocket, NIP-01, NIP-42 e conferência das assinaturas BIP-340, que antes confere a si mesma com os vetores da norma). O Chromium sobe com WebRTC liberado para endereços locais (sem os nomes `.local`: isso fica para o `tests/rede.mjs`) e com uma câmera falsa; no celular, um `BarcodeDetector` simulado devolve o que estiver em `window.__qr` (o Chromium do Linux não tem leitor de QR). Quem abre a conexão direta é o aparelho de id menor, e os ids são sorteados: `ORDEM` fixa qual dos dois abre, e o resumo do fim diz qual abriu. Ao mexer na conexão direta, rode com as duas ordens. Resultado atual: 33 etapas nas duas ordens, sem erros no console.

**Uma versão em cada aparelho** (2.0.1). A pasta de `CELULAR` ou `COMPUTADOR` é o projeto na versão publicada: `git worktree add /tmp/anterior <commit>`, ou o ZIP dela aberto numa pasta. O teste confere, a cada etapa, que cada um continua na sua. Só pode falhar a etapa de algo que a versão antiga não fazia. Resultado atual, com a 2.0: 33 de 33 com o computador antigo e 32 de 33 com o celular antigo, que ainda não faz a pergunta do link do QR com a janela já aberta.

Cobre:
- dentro de um iframe, a seção explica que não funciona;
- o QR code na tela é o do link copiado; um código estragado dá aviso claro; o link aberto no próprio computador, numa outra aba, espera com o aviso das cópias (a outra está conectando), que explica que o link é para o outro aparelho, e o código do computador continua valendo;
- o código sai do endereço do celular, a Trilha pergunta antes de conectar, os dois se veem em Ajustes;
- "Quais músicas trazer?" com os números certos; o andamento nos dois, a navegação, os detalhes e o foco durante uma transferência; "Parar" e "Sincronizar agora" no celular e depois no computador (assim, em toda execução, um deles é o que não abre a conexão direta): interrompe, o outro avisa que pausou lá, não recomeça sozinho, continua na hora e de onde parou, e o "Pausado no …" some;
- músicas, capas, letras, curtidas, playlist, contagens (inclusive as de antes do diário) e Retrospectiva iguais; a música recebida toca;
- as curvas do equalizador nos dois, com o que cada um mudou, e sem texto aberto no relay (1.8);
- a Trilha que sai da tela no celular: o computador passa a dizer "Aberto em segundo plano", e volta a "Aberto agora" com ela (1.9.9);
- curtida, escuta e playlist nos dois sentidos pelo relay; com o celular fechado, o recado espera no relay; relay fora do ar por uns segundos (o celular "acende a tela" e reconecta na hora; o computador espera a próxima tentativa);
- o relay perde a primeira oferta e a primeira resposta (o relay do teste descarta, por aparelho, os avisos com SDP): a conexão direta abre assim mesmo, em menos de 20 s, sem falha registrada;
- em todas as sessões, o que o lado que recebe a conexão mandar antes de ouvir o outro se perde e vira erro no console (`surdo`): é o que o Chromium faz de vez em quando (1.6.2). Com o código da 1.6.1, só 9 das 30 etapas de então passavam;
- música apagada no computador sai do celular; cópia apagada no celular não volta, e "Receber de novo" traz, mesmo tocado no meio de um envio (o plano daquela conexão já estava feito);
- apagar o histórico vale para os dois; "Desconectar" desconecta os dois e as músicas ficam;
- "Ler código" no celular: a câmera liga, um QR que não é da Trilha dá aviso e o leitor continua; o QR do computador conecta sem a pergunta "Conectar aparelhos?" e a câmera desliga ao fechar; "Colar o link" recusa um link que não é de código, e Enter depois de colar começa a conexão, sem cancelá-la;
- o relay só viu texto cifrado (nenhum título, playlist ou nome de aparelho), com ids e assinaturas certos e o `AUTH` respondido.

```bash
sudo node tests/rede.mjs /tmp/fixtures
```

Opcional: a conexão direta numa rede de verdade. Só no Linux, como root, com `iproute2`, `iptables` e `ebtables`; sem isso, avisa e sai com 0. O mesmo arquivo é o maestro e cada aparelho (`--aparelho pc|cel`). Cada cenário tem a sua rede, e rodam seis por vez (uns 2 minutos no total):
- uma ponte (`trbr<n>`, 10.78.<n>.1, onde ficam o site e o relay) e dois network namespaces (`trilha-cel<n>` e `trilha-pc<n>`);
- um Chromium em cada um, com `ip netns exec`, sem proxy, com o mDNS do Chrome ligado (como no celular) e vendo o site em 127.0.0.1 por um encaminhamento local (contexto seguro);
- os dois conversam por `/ctl` (o link do convite, o que cada tela mostrou, quantas músicas chegaram).

Com uma pasta de capturas no segundo argumento, cada aparelho guarda uma imagem da tela a cada aviso novo e tudo o que aconteceu, com a hora. O terceiro argumento escolhe um cenário, ou vários separados por vírgula. `ORDEM=computador` ou `ORDEM=celular` fixa quem abre a conexão: rode com as duas. Resultado atual: 14 cenários, nas duas ordens:
- `livre`, mesmo Wi-Fi com multicast: as 21 músicas chegam (uns 4 s);
- `mao-unica` (1.9.9), o celular não ouve broadcast nem multicast, e o computador não tem câmera nem microfone e tem um firewall: as músicas chegam em 5 s, sem ninguém tocar em nada. Com a 1.9.8, a tela fica como na captura que a pessoa mandou, e nada passa;
- `procura` (1.9.9), o mesmo, com o celular também atrás de um firewall e o computador no endereço de número 250: a procura chega até lá na primeira tentativa (uns 20 s);
- `cabo` (1.9.9), o Wi-Fi isola os dois, e o celular, no 4G, está ligado ao computador por um cabo USB: as músicas vêm pelo cabo;
- `hotspot` (2.8.13), o Wi-Fi isola os dois, e o celular entra no hotspot do computador, que não tem câmera nem microfone: as músicas vêm por ali;
- `roteadores` (1.9.9), cada um num roteador da casa, com os dois endereços à mostra: não abre, e os dois dizem que as redes são diferentes;
- `sem-multicast`, roteador sem multicast (UDP 5353 bloqueado nos dois): a conexão não abre; o celular mostra "O Wi-Fi não deixou os dois aparelhos se acharem" com "Permitir a câmera" e "Copiar detalhes", o computador diz para tocar em "Permitir a câmera" no celular; com a permissão, a Trilha tenta de novo sozinha e as 21 músicas chegam;
- `dois-roteadores` (1.7), o celular num segundo roteador da casa, com a câmera já permitida: o computador não alcança o endereço dele, e ele só vê um nome `.local` do computador, que não passa de um roteador para o outro. Os números são os do relato da pessoa. O computador oferece "Permitir a câmera", e, com ela, as 21 músicas chegam; os dois desistem da tentativa perdida juntos;
- `volta` (1.7), a rede segura tudo e depois volta: sem ninguém tocar em nada, a Trilha tenta de novo em poucos segundos e as músicas chegam;
- `isolado`, isolamento de clientes (`ebtables` corta o caminho entre os dois na ponte), com a câmera já permitida no celular: a pessoa permite também no computador, não adianta, e os dois dizem por quê;
- `android17`, celular com Android 17 sem a permissão "Dispositivos por perto", na tela Início: um aviso oferece "Permitir", o computador aponta para o celular, e as 21 músicas chegam em seguida;
- `android17-recusa`, o mesmo em Ajustes, com o botão "Permitir no Android": a pessoa recusa, lê o caminho pelas configurações do celular e permite por lá; a Trilha percebe sozinha e traz as músicas;
- `android17-conecta` (2.8.13), um tablet no modo computador, sem a versão do Android, lê o código: os avisos do Android vêm sozinhos, e as músicas chegam;
- `android17-mudo` (2.8.13), um navegador que não diz o motivo e deixa tudo à espera: os dois dizem que pode faltar a permissão, o botão pede, e as músicas chegam.

**A imitação do Android 17** é feita com `iptables` na rede do celular: conexões TCP para os endereços da rede em que ele está são recusadas na hora, as de outras faixas ficam sem resposta, e UDP não entra nem sai (medido num Android 17 emulado, `docs/ARQUITETURA.md`, 16.12); o site e o relay fazem as vezes da internet e continuam passando. O pedido da página que faria o Chrome perguntar (`V.rede.ask`) é visto pelo teste (`page.route`), que responde como a pessoa e tira o bloqueio. O que isso não prova: os avisos de verdade do Chrome e do Android.

Ao mexer em `candKind`, `noteCands`, `seek`, `path`, `netSummary`, `netWhy`, `whyNow`, `V.rede`, `lanState` ou nos textos de falha, rode este também. Rode com a pasta inteira do projeto: sem o `manifest.json` ou os ícones, o service worker não instala, e os cenários do Android 17 falham. E nunca dois ao mesmo tempo: os nomes das redes são os mesmos. Ele apaga as pontes e os namespaces ao sair. Foi ele que mostrou, na 1.6.1, que o Chromium 158 diz `disconnected` sem nunca ter conectado: no isolamento, o lado que tinha o endereço do outro passou de `checking` a `disconnected` em uns 15 s. Por isso `netWhy` só diz `caiu` com `up`.

```bash
node tests/conexao.mjs
```

O que Ajustes diz quando a conexão direta não abre (1.9.9), em segundos: o par e a falha são de mentira, então não depende da rede nem de outro aparelho. Resultado atual: 16 etapas, num computador sem câmera nem microfone, num computador com a câmera negada, num celular e num tablet no modo computador (a permissão do Android que falta ou pode faltar, 2.8.13): o texto de cada motivo, a Trilha do outro fora da tela, os botões que aparecem e os que não, os passos de "O que fazer" que valem em cada caso (cabendo na tela, abrindo no começo), o fone ligado que faz surgir "Permitir o microfone" (desde a 2.2.2, também quando o navegador não avisa do fone, com a conferência que só corre com Ajustes na tela), e "Copiar detalhes" sem nenhum endereço.

```bash
node tests/amigos.mjs          # ou só alguns grupos: pacote, pagina, app
```

O site dos amigos (2.2.3), em uns 10 s. O teste monta o site com `tools/empacotar.py --site` (precisa do Python 3) e o abre. Resultado atual: 20 etapas, sem erros no console:
- `pacote`: o app vai igual, byte por byte, e só o `index.html` muda; o `.zip` de teste leva a mesma edição; cada página diz o próprio endereço, e nada cita o do dono; tudo o que a página pede existe; o cartão do link está completo; e, sem script, os passos dos três aparelhos ficam à vista;
- `pagina`: no celular escuro e no computador claro, de 320 a 1920 px, nada passa da largura, nada é baixo demais para o dedo, e nenhum pedido sai do site; os passos do aparelho certo no Android, no iPhone, no iPad (que se apresenta como Mac), num tablet Android (que se apresenta como Linux), no Windows, no Linux e no Mac; e o aviso nos navegadores de dentro de outros apps;
- `app`: a página leva ao app; o Sobre, o convite e os avisos de não misturar bibliotecas; o app instala só em `/app/` e abre sem internet; as imagens do Deezer (de mentira) aparecem, e nenhuma é guardada; e a edição do dono continua a guardar e a apontar para o próprio endereço.

O iPhone, o Instagram e os outros são imitados só pelo nome que o navegador dá de si mesmo.

```bash
node tests/duas-copias.mjs
```

A Trilha aberta duas vezes no mesmo aparelho (versão 1.6.1), com o relay de `tests/servidor.mjs` e dois contextos do Chromium (computador e celular), cada um com até duas páginas que dividem o armazenamento. `ORDEM` como no `tests/aparelhos.mjs`. Resultado atual: 10 etapas nas duas ordens, sem erros no console. Antes da trava, com o computador aberto duas vezes e `ORDEM=computador`, as 4 rodadas falhavam com "sem conexão direta" e estado final `disconnected`. Cobre:
- a cópia nova assume e a outra para: aviso, `mute`, nenhum relay, foco no botão "Usar aqui", o resto inerte;
- o celular e depois o computador abertos duas vezes: cada "Sincronizar agora" do outro aparelho sincroniza, e a cópia parada nunca abre sessão;
- fechar a cópia parada não desfaz o estado do player da ativa (`localStorage` e `kv`);
- fechar a ativa devolve a vez à parada, que recarrega com a música certa;
- com a ativa tocando, a nova espera com o aviso e assume sozinha quando a música para;
- "Usar aqui" na parada: ela recarrega e assume, a música da outra para e a Media Session fica vazia;
- a parada que volta à frente, com a outra sem fazer nada, assume;
- "Copiar detalhes": o relatório de 21 de dezembro de 2026 (sem `up`) dá `isolado` e "chegou a conectar: não deu para saber"; com `up: false`, `isolado`; com `up: true`, `caiu`. Desde a 1.6.2, também: com um Android 17 do outro lado, o texto de `isolado` lembra da permissão "Dispositivos por perto", e a falta dela lá dá `android-la`.

Nos testes, todas as páginas contam como à vista: o Chromium sem janela não esconde nenhuma. A etapa da parada que volta à frente troca `visibilityState` na página.

```bash
node tests/estresse.mjs 400 1
```

Estresse com 400 ações por cenário e semente 1 (troque os números para variar; o terceiro argumento escolhe os cenários, por nome). Na 1.7.1 ele foi refeito: cinco cenários ao mesmo tempo, os gestos do celular e do mouse, a biblioteca estranha e, a cada quatro ações, uma conferência da tela inteira. Na 1.8, quatro deles começam com curvas no equalizador, as janelas recebem a maioria dos cliques e textos ao acaso nos campos, e a curva em uso é comparada com a que as regras mandam. Resultado atual (1.8.1): sem problemas com as sementes 41, 43, 67, 71 e 73, com 300 ações em cada cenário (7.500 no total). Foi a 41 que mostrou, um pouco antes, as músicas removidas que continuavam na fila. Um estado ruim só conta se durar 0,7 s: a foto pode pegar a tela no meio de uma mudança. Ele também confere que o Modo CD e a tela cheia nunca ficam abertos juntos, que a Clássica só fica inerte com um deles na frente e que a fila nunca aparece por cima deles.

```bash
node tests/perf.mjs
```

Mede, com 20 mil músicas sintéticas (ou o número passado), quanto levam `L.rebuild`, as ordenações, a busca e as contas da Retrospectiva. Referência num contêiner Linux comum (versão 1.4; a mesma conta varia uns 30% de uma rodada para outra nessa máquina, então compare o antes e o depois rodando os dois alternados, várias vezes):
- refazer os índices: de 90 a 140 ms. A 1.3.1, medida junto e alternada com a 1.4, deu de 90 a 120 ms. A parte nova da 1.4 (`applyArt`, que põe as fotos e capas escolhidas sobre as dos arquivos) leva 0,2 ms sem escolhas e menos de 3 ms com uma imagem da internet em cada um dos 1.910 álbuns e 500 artistas;
- ordenar por artista: uns 40 ms;
- buscar "amor": uns 17 ms;
- Retrospectiva do ano, com 10 mil audições: uns 35 ms;
- a correção única de `L.load()` para bibliotecas gravadas antes da 1.3.1: uns 75 ms com 20 mil músicas cheias de " - " (`repath`, uma vez só).

No navegador, com 20 mil músicas, o app abre em menos de 1 s, e cada tela desenha em até uns 75 ms (1.7: Início 20 ms, Músicas 72 ms, uma playlist com sugestões 28 ms, abrir o Modo CD 13 ms).

## Entregar uma versão

**Sempre anexe o `trilha-<versão>.zip` completo na entrega à pessoa, inclusive quando a mudança já estiver publicada no GitHub.** O pacote deve permitir que outra IA leia toda a documentação e edite diretamente o app. Confira a integridade do ZIP, a presença de `COMECE-AQUI.md`, `AGENTS.md`, `README.md` e `docs/` e a correspondência do código com a versão entregue. O `-mudou.zip` e o texto `-para-ia.md` são complementos. Se trabalhar diretamente no repositório, confira se houve mudanças desde o pacote recebido e preserve o trabalho dos demais colaboradores.

1. **O número:** toda mudança no app ganha um número novo, em `V.versao` (`js/util.js`: aparece em "Sobre" e em "Copiar detalhes" e vai para o outro aparelho no `hi`) e no `<meta name="versao">` do `index.html` (é por ele que o `sw.js` percebe a versão nova). Só na documentação ou nos testes, não precisa.
2. **Os documentos:** uma seção no fim de `docs/HISTORICO.md` (o pedido, o que mudou e por quê, as decisões, como foi conferido e o que não foi), e o que mais a mudança tocar aqui, no `README.md` e nos outros.
3. **Os testes** passando: os da parte que mudou e `node tests/todos.mjs`; antes de uma mudança grande, `node tests/todos.mjs tudo`.
4. **O pacote:**
   ```bash
   python3 tools/empacotar.py
   ```
   Se os dois números não baterem, ele para. Em `dist/` saem:
   - o `trilha-<versão>.zip`, com o projeto inteiro;
   - com `--teste`, o `trilha-<versão>-teste.zip`, com a edição dos amigos (2.2.3), para eles abrirem no computador. O guia vem de `docs/TESTE.txt` e entra no pacote como `Trilha/LEIA-ME.txt`.
   - com `--site`, a pasta `site/` e o `trilha-<versão>-site.zip`: o site dos amigos, com a página de entrada na raiz e o app em `app/` (veja abaixo);
   - o `trilha-<versão>-para-ia.md`, com a documentação e o app num arquivo de texto, para IAs que não aceitam `.zip` (os testes e os apps para Android vão só no `.zip`);
   - com `--desde <um .zip anterior>`, também o `trilha-<versão>-mudou.zip`, só com os arquivos novos e alterados, cada um na sua pasta: é o que a pessoa arrasta para o GitHub quando a IA não tem acesso a ele.
5. **No ar:** o que entra na `main` é publicado pelo GitHub Pages em uns 2 minutos, e os aparelhos da pessoa pegam na próxima vez que abrirem a Trilha com internet. Confira no endereço do app que o `<meta name="versao">` já é o novo.

**O site dos amigos** (2.2.3) é outro repositório, `ouvir-trilha/ouvir-trilha.github.io`, público. Ele não acompanha a `main`: **cada versão só vai para lá depois que a pessoa a viu e aprovou.**

1. `python3 tools/empacotar.py --site` monta `dist/site/`.
2. O conteúdo dela (com o `.nojekyll`) substitui o do repositório, inteiro: um arquivo que saiu do projeto sai de lá também. O histórico do Git de lá fica.
3. Uns 10 minutos depois, confira o `<meta name="versao">` em `https://ouvir-trilha.github.io/app/`.

Não corrija nada direto lá: a mudança se perderia na versão seguinte. Nas mensagens dos commits, nada da pessoa: o repositório é público, e quem abre são os amigos dela. Para voltar atrás, ponha de novo o conteúdo da versão anterior: o `index.html` muda, e o app instalado troca sozinho.

A pasta `dist/` é gerada e fica fora do git (`.gitignore`): não edite nada nela. O script deixa de fora `dist/`, o que começa com ponto (menos o `.gitignore` e o `.nojekyll`), `__pycache__`, `node_modules`, as pastas `build` (as do Gradle) e a chave do APK (`*.jks`, `*.keystore`, `keystore.properties`, `local.properties`), além de APKs prontos.

**Os APKs** não mudam a cada versão da Trilha: os dois abrem o site. Só gere um novo se mudar algo em `android/` (nome, ícone, cores, atalhos, código, bibliotecas), com a mesma chave e um `versionCode` maior (`android/LEIA-ME.md`). Antes de entregá-lo, rode os testes dos dois apps; no de `android/app`, confira no `mapping.txt` que as telas do manifesto mantiveram o nome. Entregue os `.apk` à parte, fora do pacote. **O site sai antes do app:** o de `android/player` precisa de um site que já tenha o `js/nativo.js` (e o 2.1, para o Compartilhar das curvas, o da 1.8). Ao contrário, um site novo precisa funcionar com um app antigo: `js/nativo.js` lê o número da ponte e só usa o que ela tem. O app de hoje escreve esse número na página (`window.trilhaPonte`); os anteriores o punham no nome do navegador (`TrilhaAndroid/2.1`), e a página continua lendo os dois. O app de hoje exige o site 2.0, porque os anteriores não leem `trilhaPonte`. Mensagem nova na ponte: aumente `PONTE` (**a próxima é a 2.5**; 2.3 e 2.4 ligariam, nos sites de 1.9.18 a 2.0, o pedido de som que o 2.0 tirou) e confira o número em `js/nativo.js`. Os testes do app não têm um WebView de verdade: se a mudança mexer no som, toque música num emulador ou num celular antes de entregar (`android/LEIA-ME.md`, "Como verificar interrupções de áudio"). Não assine o pacote original com outra chave. A opção `-Pindependente=true` gera outro aplicativo e desativa o uso da assinatura original no módulo player.

## Integração com a plataforma de artefatos

Tudo em `js/platform.js`, e tudo opcional. Sem `window.claude` (arquivo local, outro servidor), cada recurso some sem erro.

| Recurso | Com a plataforma | Sem a plataforma |
| --- | --- | --- |
| Backup | `claude.use('downloads')` e `save({ filename, data })`; se não houver downloads, oferece copiar o texto | `<a download>` com um `Blob` |
| App de desktop | `claude.use('desktop')`: botão "Instalar como app", ícone do Dock desenhado em canvas e controles na barra de menus (permissão `menu-bar`, declarada no manifesto `#claude-artifacts-manifest` do `index.html`) | Seção escondida |
| Exportar a página | Ouve `claude:export` e entrega todas as linhas da lista atual, não só as desenhadas | Nada |
| Recarga a quente | `claude.hot.snapshot` / `ready` guardam a tela, a busca e se a tela cheia ou o Modo CD estava aberto | Nada |
| Fotos e capas da internet | A busca some: dentro do artefato o navegador bloqueia scripts e imagens de fora (`V.art.available` fica `false`, em `js/artwork.js`). Sobra a troca por uma imagem deste aparelho | Busca no Deezer, se a pessoa ligar |
| Letras da internet (1.9) | A busca some, pelo mesmo motivo (`V.letras.available`). Ficam as letras dos arquivos e "Abrir arquivo .lrc…" | Busca no LRCLIB, se a pessoa ligar |
| Compartilhar | `<claude-share>` no topo | O elemento fica vazio |

O app instalável (PWA) é outra coisa: fica em `js/pwa.js`, funciona fora do Claude e não liga dentro do artefato.

## Limitações conhecidas

- **ALAC** (M4A sem perdas) só toca no Safari. Nos outros navegadores a faixa aparece marcada como "não toca aqui".
- **Pasta vinculada** só no Chrome e no Edge de computador, com o app aberto como página principal. Dentro do artefato (iframe) e no Android (2.2.2), cai no modo cópia. No Android, o Chrome pergunta se pode fazer o “upload” dos arquivos; a Trilha avisa antes que nada sai do aparelho, mas não pode mudar a pergunta.
- **Navegadores testados:** só Chrome/Chromium (computador e celular emulado). No Firefox e no WebKit do Playwright, no Linux, passou o básico (2.8.3): importar, as telas da Clássica, tocar, **Ouvir** no Modo CD, uma curva e recarregar. O Safari e o iPhone de verdade não foram testados. No WebKitGTK 2.52.6, que usa o motor do Safari, no Linux, passaram a janela que ensina a instalar no iPhone e a importação, em aba comum e privada (2.2.2), e a caixa que abre, a leitura do CD e a capa que viaja, olhadas quadro a quadro (2.3).
- **A biblioteca é por endereço e por navegador:** `file://`, `localhost`, o artefato publicado e o endereço `https` do app instalável têm bibliotecas separadas. O backup em JSON leva curtidas, playlists, contagens e o diário de um para outro (sem o áudio). No computador e no Android, o app instalado divide a biblioteca com a aba do mesmo endereço, e no Android o APK de `android/app` também (ele abre o site no Chrome). O APK de `android/player` tem a dele, e conta como outro aparelho ("Celular (app)"). No iPhone, o app da Tela de Início tem a dele, e a Trilha ensina a instalar antes de adicionar músicas (2.2.2). Um link nunca abre esse app: o do QR abre no navegador.
- **iPhone e iPad:** aberto pela Tela de Início, o iOS pode pausar a música quando a tela bloqueia. O defeito antigo foi corrigido no iOS 15.4 ([WebKit, bug 198277](https://bugs.webkit.org/show_bug.cgi?id=198277)), mas há relatos no iOS 26 de a música seguinte não começar com a tela bloqueada (`docs/REFERENCIAS.md`). Numa aba do Safari, ela continua. Ajustes e a janela que ensina a instalar avisam. Falta conferir num iPhone de verdade.
- **"Abrir com" e atalhos do ícone** só existem no Chrome e no Edge de computador. O Firefox de computador não instala apps da web.
- **Músicas "só nesta sessão"** ficam indisponíveis depois de recarregar, até a pasta ser adicionada de novo.
- **Tags:** o app só lê; não edita as tags dos arquivos.
- **Transições:** sem transição sem pausa (gapless) nem crossfade, porque o player usa um único `<audio>`.
- **Fotos e capas da internet:** dependem do Deezer (API pública, sem chave e sem contrato). Na edição dos amigos, só aparecem com internet (2.2.3). As cópias dependem de o servidor de imagens permitir o download pelo navegador (CORS): hoje ele permite (conferido em 21 de dezembro de 2026, `docs/REFERENCIAS.md`); se mudar, as imagens continuam aparecendo pelo endereço, só que sem cópia. O Deezer não publica um limite de pedidos; a Trilha faz no máximo 4 por segundo. A regra prefere deixar um artista sem foto a mostrar a pessoa errada: nomes curtos ou muito comuns podem ficar sem foto (dá para escolher em "Trocar foto…").
- **Letras da internet (1.9):** dependem do LRCLIB (aberto, sem chave e sem contrato), e são escritas pela comunidade dele: uma ou outra vem com erro ou fora do tempo, e o que não está lá não aparece. A regra prefere não mostrar os tempos a mostrar tempos errados: com a duração mais de 3 s diferente, entra só o texto. Não dá para adiantar nem atrasar uma letra. Uma letra trocada à mão não passa para o outro aparelho, e o backup não leva letras.
- **Aparelhos conectados:** veja "Limites" na seção "Aparelhos conectados (versão 1.5)" e a seção "Permissão de rede local do Android (versão 1.6.2)", em `docs/HISTORICO.md`.
- **Uma Trilha por vez:** vale só dentro de um navegador (perfil). O Chrome e o Edge no mesmo computador já têm bibliotecas separadas e contam como aparelhos diferentes. Sem a Web Locks API e dentro do artefato, não há trava. A cópia parada que assume recarrega a página, em cerca de 1 s.
- **APK de `android/app`:** precisa do Chrome no celular, e é o Chrome que toca a música: o símbolo na barra de cima do Android é o dele (veja "Versão 1.7.1"). O teste da abertura vai até o pedido ao Chrome, num Android simulado; a 1.0.1 está em uso no celular da pessoa, com Android 17. Se o `assetlinks.json` sair da raiz do domínio (repositório `Halgazark.github.io`), volta a abrir com uma barra de endereço em cima. Veja a seção "App para Android (APK, versão 1.6)", em `docs/HISTORICO.md`.
- **APK de `android/player`:** a biblioteca é separada da do Chrome, então é preciso conectar com o computador e receber as músicas de novo. Foi testado num Android 17 emulado, e não num celular de verdade.
- **Sons do aparelho (2.3):** vêm desligados. Os testes provam que nenhum soa junto com a música e que o caminho dela não muda, mas num computador com o Chromium. Num Android, a página passa a ter duas saídas de som, e falta ouvir se abrir a segunda não pausa a música, não muda o volume dela nem a tira da notificação. O roteiro está em `docs/ARQUITETURA.md`, 15.12.
- **Equalizador (1.8):**
  - uma música com curva sai mais baixa do que sem ela, no tanto que a curva sobe: sem isso, os picos distorceriam. A tecla E, que desliga tudo, mostra a diferença de volume junto com a do som; "Com a curva" e "Sem a curva" tocam no mesmo volume (1.9.13);
  - depois que alguma curva entra em uso, o som passa pelo Web Audio até a página recarregar (`createMediaElementSource` não tem volta). Numa placa com outra taxa que não a do arquivo, quem converte passa a ser ele, e não o tocador; o navegador converteria de qualquer jeito;
  - o desenho e a conta das curvas são os de 48 kHz. Noutras taxas, os agudos saem um pouco diferentes do desenho: em 44,1 kHz, até 0,5 dB numa curva comum e 2,1 dB na mais extrema;
  - as curvas só passam entre dois aparelhos na 1.8 ou mais nova; o liga e desliga e a intensidade não passam;
  - no Safari não foi testado; no Firefox e no WebKit, só uma curva (2.8.3). No iPhone, não se sabe se a música com curva continua com a tela apagada.
- **Volume:** no celular, a Trilha não tem controle próprio e toca sempre a 100%; quem manda é o botão do aparelho. O caminho depois dela (o misturador do sistema, a conversão para a taxa da placa, o codec do Bluetooth, os efeitos do celular) está fora do alcance do app.
- **Diário de escuta:** cresce um registro por música ouvida (cerca de 150 bytes; 10 mil audições ocupam uns 1,5 MB) e não é podado sozinho. Dá para apagar em Ajustes.

## Ideias para depois

Outras opções de diferencial que estavam na mesa e não foram escolhidas. Pergunte antes de implementar qualquer uma:

1. **DJ com IA:** a pessoa descreve em linguagem natural ("algo calmo para cozinhar, sem vocal") e recebe uma playlist da própria coleção.
   - Mande para o modelo só metadados (título, artista, álbum, gênero, ano, BPM se houver), nunca o áudio.
   - Precisa de um caminho de reserva sem IA, por palavras-chave.
2. **Rádio infinita offline:** quando a fila acaba, continua sozinha com músicas parecidas, usando só sinais locais (artista, gênero, década, o que costuma tocar junto no histórico).

