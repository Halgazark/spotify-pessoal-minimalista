# Comece aqui

A Trilha é um player de música pessoal: toca os arquivos da própria pessoa, no computador e no celular, com a cara de um app de streaming. É feita em HTML, CSS e JavaScript puros, sem servidor e sem nada para instalar.

- **O app:** <https://halgazark.github.io/spotify-pessoal-minimalista/>
- **Para mandar aos amigos:** <https://ouvir-trilha.github.io/>
- **O projeto:** <https://github.com/Halgazark/spotify-pessoal-minimalista>

Este guia tem duas partes: [para você](#para-você), que quer pedir uma mudança, e [para a IA](#para-a-ia), que vai fazer a mudança.

---

## Para você

A versão [**2.8.13**](docs/HISTORICO.md#versão-2813) conserta o aviso da permissão **Dispositivos por perto** do Android 17: a Trilha dizia que ela estava liberada quando não estava, e um tablet não recebia músicas sem ninguém saber por quê.

A versão [**2.8.12**](docs/HISTORICO.md#versão-2812) faz o toque na caixa do CD, na Coleção do Modo CD, tocar o CD, e corrige o que uma busca por erros encontrou: dois toques rápidos que agiam na tela seguinte e o disco parado depois de uma música sem letra, entre outros.

As versões [**2.8.10**](docs/HISTORICO.md#versão-2810) e [**2.8.11**](docs/HISTORICO.md#versão-2811) tiram os trancos, os pulos e os cortes que restavam nas animações do Modo CD, sem mudar o jeito delas.

A versão [**2.8.9**](docs/HISTORICO.md#versão-289) faz o que vem a seguir acompanhar a ordem da playlist que está tocando, quando ela muda.

A versão [**2.8.8**](docs/HISTORICO.md#versão-288) faz um toque em **Próxima** andar uma música: **Tocar no aleatório** passa a valer só para aquela lista, e a tela diz quando uma música ficou para trás e por quê. Também separa duas pastas de mesmo nome e corrige mais nove erros de uma revisão feita por outra IA.

A versão [**2.8.7**](docs/HISTORICO.md#versão-287) mantém a transferência de músicas com a Trilha fora da tela, nos dois sentidos: no celular, enquanto uma música toca nela. Um app de Android novo, que não precisa da música, está pronto no código e falta assinar (`android/LEIA-ME.md`).

A versão [**2.8.6**](docs/HISTORICO.md#versão-286) faz as pastas grandes entrarem muito mais rápido: a conferência de cada arquivo inteiro fica para depois, em segundo plano.

A versão [**2.8.5**](docs/HISTORICO.md#versão-285) começa cada álbum da Clássica pela primeira música, faz a segunda pasta esperar a primeira terminar e, com a internet lenta, abre logo a versão que está no aparelho: a nova vale na abertura seguinte.

A versão [**2.8.4**](docs/HISTORICO.md#versão-284) reduz o uso de memória ao receber músicas em segundo plano no Android e espera mais pelo celular. No navegador do Android, **Ajustes → Seus aparelhos → Mudar para o APK Android** explica como manter as duas bibliotecas durante a troca.

A versão [**2.8.3**](docs/HISTORICO.md#versão-283) corrige o que uma revisão do app inteiro encontrou: o principal é a música corrigida no computador, que aparecia duas vezes no celular e podia sumir de uma playlist. A 2.8.2 deixa os sons do aparelho bem mais baixos e tira os de passar os CDs na Coleção. A 2.8.1 mostra inteiro o acento das maiúsculas nos títulos. A [versão **2.8**](docs/HISTORICO.md#versão-28) faz cada toque andar uma música só, começa cada CD pela primeira música, faz **Próxima** seguir o CD que está no aparelho, traz a próxima junto com o dedo no player pequeno do celular e põe cada parte de **Ajustes** numa página própria. Abra o mesmo endereço com internet e confira o número em **Ajustes → Aplicativo e sobre**.

A [versão **2.7**](docs/HISTORICO.md#versão-27) refaz o visor e a tampa do **Modo CD**: números maiores, até 15 faixas à vista, e uma tampa que espera o disco em pé, desce sobre ele e abre quando você o arrasta.

A [versão **2.6**](docs/HISTORICO.md#versão-26) traz um visor de sete segmentos e uma tampa transparente ao Modo CD. **Anterior** volta uma faixa com um toque. No celular, passe o dedo na capa ou no título do mini player da Clássica para trocar de música. **Ajustes** mostra um resumo por seção.

A [versão **2.5.2**](docs/HISTORICO.md#versão-252) protege as músicas na importação e na restauração, corrige a fila no aleatório e mantém o que você digitou na busca do Modo CD. Abra a Trilha com internet para atualizar. Se aparecer um aviso de atualização incompleta, volte à internet e toque em **Recarregar**. Mantenha os dados do site para preservar a biblioteca.

A [versão **2.5.1**](docs/HISTORICO.md#versão-251) deixa a luz dos CDs mais forte, na caixa e no disco.

A [versão **2.5**](docs/HISTORICO.md#versão-25) refaz a luz dos CDs. O brilho na caixa agora é o reflexo de uma janela: vai junto com a caixa quando você passa um CD, sai pela borda e para com ela. No disco que toca, as cores apontam para uma luz só e se movem menos.

A [versão **2.4.1**](docs/HISTORICO.md#versão-241) acalma o reflexo das caixas na estante: ele só anda quando a caixa anda, com o dedo ou girando até o lugar dela.

A [versão **2.4**](docs/HISTORICO.md#versão-24) deixa a Trilha mais leve, principalmente ao passar os CDs na estante. O reflexo agora se move: a luz corre no plástico das caixas e balança no disco que toca. E o CD que está tocando fica no aparelho: de volta à **Coleção**, ele desce girando até o player pequeno, em vez de voltar para a caixa.

A [versão **2.3**](docs/HISTORICO.md#versão-23) traz oito mudanças de um estudo. No **Modo CD**, a caixa abre e o disco sai dela; o aparelho lê o disco por uns 2 segundos antes de tocar, e um toque em qualquer lugar pula; no fim de um CD, o disco freia e **Tocar de novo** aparece no lugar do verso; o miolo do disco é transparente. Na **Clássica**, a capa viaja do cartão até o álbum e do player até **Tocando agora**, os cartões e as músicas respondem ao dedo na hora, e um álbum aberto no celular mostra mais músicas. Os **sons do aparelho** têm uma chave em **Ajustes → Interface e Modo CD**, desligada até você ouvir, no seu celular, que eles não mexem na música.

A [versão **2.2.3**](docs/HISTORICO.md#versão-223) dá aos amigos um endereço só deles, **ouvir-trilha.github.io**, com uma página que explica o que a Trilha é e como instalar. O seu endereço continua o mesmo, com a sua biblioteca. Lá, as fotos e capas do Deezer aparecem sem ficar guardadas no aparelho. E, nas duas, a Trilha avisa, antes de conectar, que as bibliotecas de dois aparelhos se misturam.

A [versão **2.2.2**](docs/HISTORICO.md#versão-222) prepara a Trilha para celulares de outras pessoas. No Android, **Adicionar pasta** copia as músicas, e elas tocam sem depender da pasta. No iPhone, a Trilha ensina a instalar antes de adicionar as primeiras músicas. Quando o navegador não consegue guardar uma música, um aviso conta. E saiu um erro que aparecia depois de uma falha na conexão entre aparelhos.

Na [versão 2.2.1](docs/HISTORICO.md#versão-221), **Letras** usa o espaço do verso do mini player para mostrar mais do encarte. O botão de compartilhar mostra só o ícone nas duas interfaces. Durante uma transferência de músicas, toque na porcentagem no alto ou abra o **⋯** com o anel de progresso para consultar os detalhes e parar o envio.

A [versão **2.2**](docs/HISTORICO.md#versão-22) permite usar a Trilha inteira pelo **Modo CD**. Abra pelo botão de CD do player ou em **Ajustes → Interface e Modo CD**. A tecla **V** alterna as interfaces no computador.

- **Coleção:** deslize as caixas. **Ouvir** põe o CD para tocar, e **Encarte** abre as faixas e as letras. O botão da seta com linhas, no alto, muda a ordem dos CDs.
- **🔍 Procurar** abre a coleção. A aba **Músicas** inclui as faixas sem álbum mesmo com o campo vazio.
- **⋯ → Navegar** dá acesso às páginas completas. **Voltar** recua uma tela. O botão de CD no alto retorna ao disco, à fila ou ao encarte. O mesmo menu ⋯ traz **Interface Clássica**, **Adicionar músicas** e as ações do disco, da fila ou da faixa.
- **Tocando:** o disco, a letra e os botões. Toque no verso para ver a letra inteira. **A seguir** é o botão da lista.

A **2.0.1** corrige o que uma revisão do app inteiro encontrou: gasta menos bateria com a música tocando, avisa quando o aparelho enche e acerta vários detalhes ([a lista](docs/HISTORICO.md#versão-201)). A **2.0.2** põe de volta à vista, no alto da Coleção, a escolha da ordem dos CDs ([o que mudou](docs/HISTORICO.md#versão-202)). A **2.0.3** arruma a Trilha no **tablet**, em pé e deitado, e o instalador do Android serve para ele também ([o que mudou](docs/HISTORICO.md#versão-203)). A **2.0.4** corrige oito defeitos pequenos achados numa revisão: músicas M4A, Opus e WAV que apareciam com 0:00, o Voltar do Modo CD e um aviso errado ao tirar uma música ([o que mudou](docs/HISTORICO.md#versão-204)). A **2.1** dá movimento ao **Modo CD**: a caixa anda junto com o dedo, a capa se abre como a primeira página do encarte, o disco sai da caixa e volta para ela, e um disco sai para o outro entrar ([o que mudou](docs/HISTORICO.md#versão-21)).

A [versão 2.1.2](docs/HISTORICO.md#versão-212) protege a fila durante a abertura, confere o que sumiu de uma pasta antes de remover músicas e avisa quando só parte de um backup foi restaurada.

**Para os amigos**, mande o link [ouvir-trilha.github.io](https://ouvir-trilha.github.io/). Cada pessoa usa as próprias músicas. Guarde seu backup e seu código de conexão para você. Uma versão nova só chega a eles depois que você aprova: publicar no seu endereço não muda o deles. Para testar no computador uma versão que ainda não foi ao ar, há o `trilha-<versão>-teste.zip`, com um [roteiro](docs/TESTE.txt): é extrair tudo e abrir o `index.html` no Chrome ou no Edge.

Na [versão 2.1.1](docs/HISTORICO.md#versão-211), a barra do **Modo CD** tem segmentos na cor do visor. Toque ou arraste para escolher um trecho. O visor alterna entre o tempo que passou e o que falta. Ao abrir a letra inteira, os dois lados da barra mostram o tempo decorrido e a duração.

As fotos dos discos de verdade são opcionais, em **Ajustes → Fotos e rótulos de CD**. O [README](README.md#clássica-ou-modo-cd) explica tudo, e o [histórico](docs/HISTORICO.md#versão-20) mostra para onde foi cada botão da versão anterior.

O instalador do Android é entregue à parte: `trilha-2.0-android.apk`, também com o número 2.0. Ele entra por cima do app 2.0 ou 2.1 de dezembro, sem perder nada. Quem usa a edição independente (2.2 ou 2.3) ou o app que abre o Chrome fica com os dois, um ao lado do outro: veja [App para Android](README.md#app-para-android-apk). A independente 2.3 tem um defeito que pode parar a música logo depois de começar: passe para este. Não desinstale a Trilha antiga antes de a nova ter tudo.

### 1. Mande o projeto para a IA

**Envie o `trilha-<versão>.zip` mais recente.** Ele contém a documentação completa, o código que a IA pode editar, os testes e as ferramentas. Você não precisa separar os arquivos. A biblioteca pessoal e as chaves de assinatura ficam fora do pacote.

Se quiser que a IA altere o projeto diretamente no GitHub, conecte o repositório à ferramenta com permissão de escrita. O ZIP permite editar uma cópia do app. Para publicar no site, a mudança precisa chegar à `main`. Se mais alguém colaborou desde o último ZIP, peça à IA que confira a versão atual do repositório antes de editar.

| Se a IA… | Mande |
| --- | --- |
| trabalha ligada ao GitHub | o endereço do projeto, acima, e o ZIP para referência. Use a versão mais recente do repositório como base |
| aceita anexar um `.zip` | o `trilha-<versão>.zip`, com tudo |
| só aceita texto | o `trilha-<versão>-para-ia.md`. Se for grande demais para ela, mande este guia, o `AGENTS.md` e os arquivos que ela pedir |

### 2. Cole o pedido

> Este é o projeto da Trilha, o meu player de música. Leia primeiro o `COMECE-AQUI.md`, a parte "Para a IA", e depois o `AGENTS.md` inteiro. Faça a mudança direto nos arquivos do projeto, seguindo as regras de lá, e rode os testes da parte que mudou.
>
> No fim, me entregue o `trilha-<versão>-mudou.zip` (só os arquivos que mudaram) e o `trilha-<versão>.zip` (o projeto inteiro), e me diga em poucas linhas o que mudou, o que você testou e o que não deu para testar.
>
> O que eu quero: …

Se a IA estiver ligada ao GitHub e você quiser publicar, acrescente ao pedido *“Grave a mudança no projeto, confira se a versão nova entrou no ar e me envie também o ZIP completo atualizado.”*

### 3. Experimente antes de pôr no ar

Extraia o `.zip` do projeto inteiro e dê dois cliques no `index.html`. A Trilha abre no navegador com músicas de exemplo, **separada da sua**: pode mexer à vontade, que a sua biblioteca não é tocada.

### 4. Ponha no ar

Se a IA gravou a mudança na parte principal do GitHub (`main`), ela já está no ar: vá para o passo 5 da lista. Se ela entregou o `.zip`:

1. Na Trilha, faça uma cópia do que é seu: **Ajustes → Backup e dados → Exportar backup**.
2. Extraia o `trilha-<versão>-mudou.zip` numa pasta.
3. Abra a [página de envio do projeto](https://github.com/Halgazark/spotify-pessoal-minimalista/upload/main), com a sua conta do GitHub, e arraste para lá **tudo o que está dentro da pasta** (as pastas `js`, `css` e as outras, e os arquivos soltos). Na lista que aparece, os nomes têm de vir com a pasta na frente, como `js/player.js`.
4. Clique em **Commit changes**.
5. Espere uns 2 minutos, feche a Trilha e abra de novo com internet, no computador e no celular. Não precisa reinstalar nada. O número da versão aparece em **Ajustes → Aplicativo e sobre**.

Isso atualiza o seu endereço. **O dos amigos é outro repositório,** e só muda quando você pede: *“Aprovei a versão tal. Ponha no site dos amigos.”* O caminho está no `AGENTS.md`, em "Entregar uma versão".

### Se algo der errado

- **Suas músicas, playlists e curtidas ficam nos seus aparelhos,** não no projeto. Pôr uma versão no ar não apaga nada; o backup é para o caso de a versão nova ter um defeito.
- **Para voltar à versão de antes,** repita os passos 3 a 5 com estas partes do `.zip` anterior: `index.html`, `sw.js`, `manifest.json` e as pastas `css` e `js`. Guarde sempre o último `.zip` que funcionou. Uma IA ligada ao GitHub faz o mesmo com o pedido "desfaça a última mudança".
- **Nunca mande para uma IA** senhas nem a chave do app para Android (`trilha.jks` e `keystore.properties`). Elas não estão no pacote, e nenhuma mudança no app precisa delas.

---

## Para a IA

O app que você vai mudar está em uso todos os dias, num computador com Windows e num celular Android. A biblioteca da pessoa (músicas, playlists, curtidas, histórico) vive no navegador dela, sem cópia em servidor nenhum: **um defeito no banco de dados não tem volta.**

Escreva para a pessoa em português, com palavras simples: o que mudou, o que fazer agora e o que ficou sem testar.

### Leia, nesta ordem

1. Esta parte.
2. **`AGENTS.md`, inteiro:** as regras de ouro, o mapa dos arquivos, o modelo de dados, os eventos, as receitas e os testes. É longo; se a sua ferramenta cortou o texto, leia o resto do disco.
3. Na tabela abaixo, o que ler sobre a parte que vai mudar.
4. **`docs/HISTORICO.md`:** procure nele o nome dessa parte, sobretudo em "Decisões que não devem mudar sem motivo". O que parece estranho no código costuma ter o motivo escrito ali.

### Veja o app funcionando

Não há build. Abra o `index.html` no navegador, ou sirva a pasta:

```bash
python3 -m http.server 8000
```

Sem uma tela, use as fotos: um computador e um celular, com as músicas de exemplo, nas 26 telas principais. `claro` troca o tema, `1000x650` ou `780x360t` (toque) escolhe a janela, e `so:agora,fluxo`, as telas.

```bash
node tests/fotos.mjs /tmp/fotos
```

### Onde mexer

As seções são de `docs/ARQUITETURA.md`, e os nomes da última coluna vão depois de `node tests/todos.mjs`.

| Para mudar | Leia | Mexa em | Teste com |
| --- | --- | --- | --- |
| Cores, tamanhos, espaços | `docs/DESIGN.md` | `css/app.css` | `situacoes:telas,contraste navegar verso` e as fotos |
| As telas da Clássica: Início, Buscar, Biblioteca, álbum, artista, Ajustes | 6 e 7 | `js/views.js` | `navegar inicio situacoes e2e` |
| "Tocando agora", o player embaixo, a fila, menus e janelas | 6.3 e 6.5 | `js/ui.js`, `index.html` | `verso situacoes navegar` |
| A capa que viaja de uma tela para outra e a resposta ao dedo, na Clássica | 6.1 e 6.7 | `js/viagem.js`, `js/ui.js`, `css/app.css` | `navegar:viagens,celular` |
| Compartilhar trechos, baixar e abrir Meus vídeos | 22 | `js/trecho.js` | `verso:trechos` |
| A letra na tela | 21 e 15.5 | `js/verso.js`, `js/fluxo.js`, `js/encarte.js` | `verso letras encarte` |
| O espaço em volta da letra e o tamanho da capa | 6.3, 15.2 e "Letra" em `docs/DESIGN.md` | `css/app.css` | `verso:tamanhos,vazios fluxo:telas` |
| A busca de letras na internet | 20 | `js/letras.js` | `letras.test letras` |
| O Modo CD | 15 | `js/encarte.js` (ordem, filtro, lista, caixas e páginas), `js/rotulo.js` (arte e editor), `js/disco.js` (acha o CD numa foto), `js/rotulo-web.js` (busca opcional em Ajustes), `js/cd.js` (alta rotação), `css/cd.webp` e `tools/cd.mjs` (material do disco), `js/fluxo.js` (aparelho), `js/rio.js` (listas), `js/passagens.js` (o movimento entre as telas), `js/ruidos.js` (os sons do aparelho) | `fluxo.test disco.test rotulos.test passagens ouvir-cd encarte fluxo verso:fluxo` |
| Retomar depois de outra fonte de som | 5.6 e 17.7 | `js/player.js`, `js/nativo.js`, `js/som.js`, `android/player` | `interrupcao nativo segundo-plano equalizador timer` e os testes de `android/player` |
| Tocar, aleatório, repetir, volume | 5 | `js/player.js` | `ordem segundo-plano situacoes:volume,abrir verso e2e` |
| A música com o app minimizado ou a tela apagada, e o que fazer quando uma não abre | 5.6 | `js/player.js`, `js/emenda.js`, `js/som.js`, `js/ui.js` | `segundo-plano ordem situacoes:abrir duas-copias` |
| "A seguir": a fila e a ordem do que vem | 5.1 e 6.6 | `js/player.js`, `js/ordem.js`, `js/ui.js`, `js/rio.js` | `ordem fluxo:uso` |
| Importar, tags, álbuns, artistas | 2, 3 e 4 | `js/library.js`, `js/tags.js` | `library.test tags.test e2e` |
| Músicas repetidas: quais são a mesma, qual aparece, o que é apagado | 4.4 e 16.15 | `js/repetidas.js`, `js/library.js`, `js/sync.js` | `repetidas.test repetidas sync.test library.test` |
| O timer para parar de tocar | 5.7 | `js/player.js`, `js/ui.js` | `timer` |
| Montar playlists, sugestões | 7.2 e 7.3 | `js/montar.js`, `js/library.js` | `playlists library.test` |
| Equalizador | 19 | `js/curvas.js` (o texto), `js/som.js`, `js/equalizador.js`, `js/equalizador-tela.js` | `curvas.test equalizador` |
| Retrospectiva | 5.5 e 7.1 | `js/retro.js`, `js/views.js` | `retro.test e2e` |
| Fotos e capas da internet | 14 | `js/artwork.js` | `artwork.test imagens` |
| Aparelhos conectados | 16 | `js/sync.js`, `js/aparelhos.js`, `js/nostr.js`, `js/rede.js`, `js/qr.js` | `sync.test permissao.test qr.test conexao aparelhos envio duas-copias situacoes:avisos` e, no Linux, `sudo node tests/rede.mjs`. Se mudou o que um diz ao outro, `aparelhos` também com a versão publicada num deles (`CELULAR=`, `COMPUTADOR=`) |
| App instalado, atualização, atalhos | 13 e 18 | `sw.js`, `js/pwa.js`, `js/copias.js`, `manifest.json` | `atualizacao duas-copias e2e` |
| O site dos amigos: a página de entrada e o que muda no app deles | 13.8, e "Página de entrada" em `docs/DESIGN.md` | `amigos/`, `tools/empacotar.py`, `V.amigos` em `js/` | `amigos` |
| Os apps para Android | `android/LEIA-ME.md` | `android/` | os comandos de lá |

As receitas passo a passo (uma tela nova, um ajuste, um atalho, uma camada por cima da tela, a letra em mais um lugar) estão no `AGENTS.md`.

### Teste

```bash
node tests/todos.mjs                         # os que não precisam de navegador: segundos
node tests/todos.mjs verso situacoes:telas   # os da tabela
node tests/todos.mjs tudo                    # todos, antes de uma mudança grande ir para o ar
```

Precisa do Node 20 ou mais novo. Os de tela usam o Playwright, que fica **fora** da pasta do projeto:

```bash
npm install --prefix /tmp/pw playwright
```

```bash
npx --prefix /tmp/pw playwright install chromium
```

```bash
export PLAYWRIGHT=/tmp/pw/node_modules/playwright
```

Os que importam áudio pedem também `ffmpeg` e `pip install mutagen pillow`. Se você só lê e escreve texto, sem rodar nada, diga isso na entrega e liste o que a pessoa deve conferir à mão.

### Antes de entregar

1. Os testes da parte que mudou passam, e um defeito corrigido ganhou um teste que falhava antes.
2. Você olhou as telas que mudou: no computador e no celular, no claro e no escuro, com um título comprido.
3. **O número da versão mudou nos dois lugares:** `V.versao`, em `js/util.js`, e `<meta name="versao">`, no `index.html`. É por ele que o app instalado percebe a versão nova e a baixa inteira. Sem isso, uma conexão lenta pode juntar arquivos velhos e novos na mesma página.
4. Um arquivo novo do app está no `index.html` e na lista `SHELL` do `sw.js`.
5. A documentação acompanha: uma seção nova no fim de `docs/HISTORICO.md`; o mapa, os eventos e o que mais mudou no `AGENTS.md`; o `README.md`, se a pessoa vê a diferença.
6. O pacote sai com:
   ```bash
   python3 tools/empacotar.py --desde <o .zip que você recebeu>
   ```
   Ele cria em `dist/` o projeto inteiro e o `-mudou.zip`, só com os arquivos que mudaram, e avisa se você esqueceu o número da versão. **Entregue sempre o ZIP completo, mesmo que já tenha alterado o projeto diretamente no GitHub.** Inclua o `-mudou.zip` quando houver uma versão anterior para comparação. Confira se o pacote completo abre e se traz a documentação atualizada e os arquivos que você editou.
7. Ligada ao GitHub: a mensagem do commit em português, e **o que entra na `main` vai para o ar em uns 2 minutos**, nos aparelhos da pessoa. Na dúvida, abra um pull request.

### O que já foi decidido

A pessoa pediu cada uma destas coisas, ou recusou o contrário. Não mude sem ela pedir:

- **A letra fica sempre embaixo da capa e do nome da música,** nunca ao lado, nas duas interfaces. Com a capa, só o verso atual. Um toque nele abre a letra inteira. A aba Letras do encarte tem um mini player compacto, sem repetir o verso.
- **O download automático do vídeo acontece ao tocar em Compartilhar.** Gerar a prévia, assistir ou mudar a seleção não deve iniciar downloads. A pessoa pode baixar de novo em **Meus vídeos**.
- **A capa tem sempre o mesmo tamanho na mesma janela,** com ou sem letra. Na aba Capa do computador, divida a altura disponível entre uma capa maior e as margens do conjunto. A barra fica perto do verso e os botões permanecem na parte de baixo. Nenhum botão sai do lugar de uma música para outra.
- **Minimalismo:** um caminho à vista para cada coisa, telas arrumadas, nada repetido, texto simples. Tudo em português do Brasil.
- **O botão de aleatório só liga o modo:** ele não começa a tocar por conta própria.
- **O aleatório é um sorteio puro, em que cada música toca uma vez só.** No fim, ele para; com "Repetir tudo", recomeça noutra ordem. Escolher uma música não recomeça o sorteio. As regras inteiras estão em `docs/ARQUITETURA.md`, 5.1.
- **Pôr um CD ou um álbum para tocar começa pela primeira música,** no Modo CD (2.8) e na Clássica (2.8.5), também com o aleatório ligado. **Tocar no aleatório** continua sorteando todas.
- **A Trilha só diz que a permissão de rede local está liberada com prova** (2.8.13): a rede respondeu, ou uma conexão direta abriu. Sem prova, ela diz que **pode faltar**.
- **Um toque na caixa do CD, na Coleção, toca o CD** ou, se já é o do aparelho, leva a **Tocando** (2.8.12). O encarte só abre no botão **Encarte**.
- **A busca de fotos, capas e letras só preenche o que falta:** nunca troca o que veio no arquivo nem o que a pessoa escolheu. E só liga quando ela pede.
- **Uma música em mais de um arquivo aparece uma vez só,** com a melhor qualidade. Duas cópias **idênticas**, conferidas byte a byte: a Trilha apaga uma sozinha. Arquivos **diferentes** da mesma música: só a pessoa apaga. Nada é apagado numa pasta vinculada.
- **Os artistas são separados como no Spotify,** mas o app não usa a marca, o logo nem o verde dele, e não fala de vinil.
- **O computador e o celular ficam iguais** pela conexão direta entre eles. Nada de Google Drive.
- **O endereço de cada edição não muda:** a biblioteca fica presa a ele. A pessoa usa o de sempre, e os amigos, o deles.
- **O site dos amigos só recebe uma versão que a pessoa viu e aprovou.** O que entra na `main` não vai para lá sozinho.
- **Na edição dos amigos, as imagens do Deezer não ficam guardadas** no aparelho, porque o Deezer não permite. Na da pessoa, ficam: ela pediu.

### Nunca

- **Trocar o nome do banco `vitrola`,** apagar os stores dele ou mudar o que há neles sem uma migração com teste: apagaria a biblioteca da pessoa. Os nomes internos `vitrola` ficaram de propósito.
- **Acrescentar rede:** outro servidor, conta, estatística de uso, CDN ou fonte de fora. As quatro exceções que existem estão na regra 9 do `AGENTS.md`.
- **Pôr no projeto algo da pessoa:** nome, e-mail, títulos da coleção dela, fotos da tela. O repositório é público. Nos testes e nos documentos, use nomes inventados e versos inventados (letra de verdade tem dono).
- **Copiar código de outros projetos.** Vários dos que serviram de inspiração são GPL ou AGPL.
- **Acrescentar build, npm ou framework** ao app.
- **Pedir ou gravar a chave de assinatura do APK,** ou qualquer senha.
- **Fazer um teste falar com serviços de verdade** (Deezer, LRCLIB, relays). Há versões de mentira deles em `tests/`.

### Onde o projeto está

- **A versão atual** está em `js/util.js`, e o que ela trouxe, no fim de `docs/HISTORICO.md`.
- **O que nunca foi testado:** um celular e um Windows de verdade (só emulados, no Chromium), iPhone, Firefox e Safari. A importação da 2.2.2 e os movimentos da 2.3 passaram também no WebKitGTK, que usa o mesmo motor do Safari, no Linux. O resto está em "Limitações conhecidas", no `AGENTS.md`.
- **Ideias guardadas:** o fim do `AGENTS.md`. Pergunte antes de começar uma.
