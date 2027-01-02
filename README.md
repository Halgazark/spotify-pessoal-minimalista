# Trilha

Player de música pessoal que roda no navegador. Você adiciona os seus arquivos (MP3, FLAC, M4A, OGG, Opus, WAV) e ouve por álbuns, artistas, playlists e busca, com a cara de um app de streaming. A diferença: é a **sua** coleção, sem servidor e sem conta, guardada nos seus aparelhos.

- **Sem instalação e sem build:** é HTML, CSS e JavaScript puros. Abra o `index.html` e pronto.
- **App de celular e de computador:** publicado num endereço `https` (o GitHub Pages é grátis), vira um app instalável no Android, no iPhone e no Windows, com ícone próprio, janela só sua e funcionando sem internet. Veja [Instalar no celular e no Windows](#instalar-no-celular-e-no-windows). No Android, também há APKs, um deles com a própria Trilha tocando a música: veja [App para Android (APK)](#app-para-android-apk).
- **Biblioteca local**. Os dados e as músicas copiadas ficam no navegador. Até a fonte Figtree vem junto. Você escolhe se quer conectar aparelhos e se quer buscar letras, fotos e capas ou rótulos de CD na internet. Cada busca tem uma chave própria em Ajustes.
- **O som do arquivo, sem perda:** a Trilha entrega ao aparelho o arquivo original, sem converter nem mexer no som, também depois de passar de um aparelho para o outro. Veja [Qualidade do som](#qualidade-do-som).
- **Equalizador que troca sozinho (1.8):** dê uma curva de som a cada música ou a todas de um artista, e a Trilha troca de uma para outra enquanto toca. Aceita as curvas prontas em texto: cole tudo de uma vez, e ela mostra o que vai mudar antes de aplicar. Veja [Equalizador](#equalizador).
- **Interface limpa:** tema claro e escuro automáticos, capas grandes, destaque que ganha a cor da capa que está tocando e layout próprio para computador, tela média e celular.
- **Duas interfaces**. Na **Clássica**, a biblioteca e o player ficam juntos. O **Modo CD** traz caixas de álbuns e playlists, encartes com letras e um aparelho com disco, visor e teclas.
- **Playlists fáceis de montar (1.7):** uma tela só, com de onde tirar as músicas de um lado e a playlist do outro, sugestões da sua própria biblioteca que combinam com o que você já pôs e um trecho para ouvir antes de escolher. Também dá para selecionar várias músicas de uma vez ou arrastá-las para a barra lateral. Veja [Montar playlists](#montar-playlists).
- **Letras que acompanham a música (1.9, opcional):** ligue uma vez, e a Trilha busca no LRCLIB, um acervo aberto, as letras que faltam na sua coleção. Elas ficam guardadas no aparelho, seguem a música verso por verso, em qualquer tela, e aparecem mesmo sem internet. Veja [Letras da internet](#letras-da-internet).
- **Fotos e capas da internet (opcional):** fotos para os artistas e capas para os álbuns que não têm, buscadas no Deezer e guardadas no aparelho, para aparecer mesmo sem internet. No menu de cada artista ou álbum dá para escolher outra imagem, ou uma do aparelho.
- **Celular e computador com as mesmas músicas (1.5):** conecte o celular lendo, pela própria Trilha, um QR code na tela do computador. As músicas passam direto de um para o outro pelo Wi-Fi e ficam guardadas no celular, para tocar sem internet. Curtidas, playlists, contagens de plays, tocadas recentemente e a Retrospectiva ficam iguais nos dois, sozinhas, mesmo que um deles esteja desligado na hora. Desde a 1.6, quando as músicas não passam, a Trilha diz por quê e o que fazer; no caso mais comum (um roteador que não deixa os aparelhos se acharem), um toque em **Permitir a câmera** resolve. Desde a 1.7, ela tenta de novo sozinha. Veja [como conectar](#celular-e-computador-com-as-mesmas-músicas).
- **Artistas como no Spotify:** "A; B", "A feat. B" e participações no título viram artistas separados, cada um com página; duplas como "Jorge & Mateus" ficam inteiras.
- **Retrospectiva particular:** a trilha sonora do seu ano, que dá o nome ao app. É como as retrospectivas de fim de ano dos serviços de streaming, só que a qualquer hora e para qualquer período, calculada no seu aparelho.

**Abrir o app:** [halgazark.github.io/spotify-pessoal-minimalista](https://halgazark.github.io/spotify-pessoal-minimalista/). Abra no celular ou no computador e instale (veja [como](#instalar-no-celular-e-no-windows)).

**Mandar para um amigo:** [ouvir-trilha.github.io](https://ouvir-trilha.github.io/). É a mesma Trilha, com uma página que explica como instalar (veja [Para um amigo](#para-um-amigo)).

> **Quer pedir uma mudança a uma IA, ou é a IA que vai fazê-la?** Comece pelo [`COMECE-AQUI.md`](COMECE-AQUI.md).

---

**Atualização para a [2.8.13](docs/HISTORICO.md#versão-2813)**

Num celular ou tablet com Android 17, as músicas não passam se o Chrome não tiver a permissão **Dispositivos por perto**. A Trilha devia avisar e não avisava: dizia que a permissão estava liberada e culpava o Wi-Fi. Agora ela percebe a falta também num tablet, pede a permissão logo depois de ler o código e diz, nos dois aparelhos, onde tocar. Se não der para ter certeza, ela diz que **pode faltar**, e a permissão aparece antes do roteador em **O que fazer**.

**Na [2.8.12](docs/HISTORICO.md#versão-2812)**

Na Coleção do Modo CD, **tocar na caixa do CD faz o mesmo que Ouvir**: ele toca da primeira música e a tela vai para **Tocando**. Se já é o que está no aparelho, ela só vai para lá, sem recomeçar. O encarte abre no botão **Encarte**. Dois toques rápidos num álbum, ou no verso da letra, não agem mais na tela que se abriu com o primeiro: antes, podiam trocar a música ou levá-la para outro ponto. E, com a letra inteira aberta, uma música sem letra volta a mostrar o disco girando.

**Na [2.8.11](docs/HISTORICO.md#versão-2811)**

Tocar no nome do artista, no Modo CD, já não corta a tela: o disco desce girando até o mini player, e os CDs dele chegam. Dentro da Coleção, ver só um artista, voltar a todos, mudar a ordem ou escolher um CD em Procurar também têm passagem: os CDs de antes se apagam, os novos chegam, e o que continua no meio não se mexe.

**Na [2.8.10](docs/HISTORICO.md#versão-2810)**

As animações do Modo CD ficaram contínuas também quando você toca depressa. Três toques seguidos em **Próxima** passam os discos um atrás do outro, sem que um deles apareça do nada no meio. O disco começa a girar sem tranco. O verso que sobe para a letra inteira pousa no lugar certo. As páginas do encarte viram como papel. E a tela que sai se apaga em vez de sumir num corte, também ao sair do Modo CD.

**Na [2.8.9](docs/HISTORICO.md#versão-289)**

Mudar a ordem da playlist que está tocando muda também o que vem a seguir: toca o que a playlist mostra embaixo da música atual.

**Na [2.8.8](docs/HISTORICO.md#versão-288)**

Um toque em **Próxima** anda uma música. **Tocar no aleatório** agora vale só para a lista em que você tocou: o CD que vem depois segue a ordem dele. Para ouvir tudo sorteado, ligue o botão do aleatório, que continua valendo até você desligar. Quando a Trilha passa por cima de uma música que não abre, ela diz qual e por quê. Duas pastas com o mesmo nome, como "CD1" de dois álbuns, não se misturam mais. E mais nove correções.

**Na [2.8.7](docs/HISTORICO.md#versão-287)**

Para as músicas continuarem passando com a Trilha fora da tela do celular, deixe uma tocando nela. Vale para mandar e para receber, com outro app na frente ou a tela apagada. No computador, a janela pode ficar minimizada. Veja [Com a Trilha fora da tela](#com-a-trilha-fora-da-tela).

**Na [2.8.6](docs/HISTORICO.md#versão-286)**

Pastas grandes entram muito mais rápido: as músicas aparecem e tocam logo, e a conferência de cada arquivo inteiro fica para depois, em segundo plano. Com um aparelho conectado, cada música nova passa para ele quando a conferência dela termina.

**Na [2.8.5](docs/HISTORICO.md#versão-285)**

Na Clássica, tocar um álbum começa sempre pela primeira música. Adicionar outra pasta não interrompe mais a que está entrando: ela espera a vez. E, com a internet lenta, a Trilha abre em até 4 segundos com a versão que já está no aparelho; a nova termina de chegar sozinha e vale na vez seguinte.

**Na [2.8.4](docs/HISTORICO.md#versão-284)**

Com o celular Android em segundo plano, a Trilha pede uma música por vez e dá mais tempo para o celular responder. Se o Chrome suspender a página, volte à Trilha para continuar. Em **Ajustes → Seus aparelhos**, veja como mudar para o APK mantendo a biblioteca do navegador.

**Na [2.8.3](docs/HISTORICO.md#versão-283)**

Corrige o que uma revisão do app inteiro encontrou. O principal: uma música corrigida no computador aparecia duas vezes no celular e podia sumir de uma playlist. Agora a versão corrigida entra no lugar da antiga. Atualize os dois aparelhos.

**Na [2.8.2](docs/HISTORICO.md#versão-282)**

Os sons do aparelho ficaram bem mais baixos, e passar os CDs na Coleção não faz mais som.

**Na [2.8.1](docs/HISTORICO.md#versão-281)**

Os títulos mostram inteiro o acento das maiúsculas, como em “Último” e “Órbita”.

**Na [2.8](docs/HISTORICO.md#versão-28)**

No **Modo CD**, **Ouvir** começa o CD da primeira música, também com o aleatório ligado, e **Próxima** segue o CD que está no aparelho depois que você desliga o aleatório. Uma música que este navegador não toca avisa quando fica para trás. Cada toque em **Próxima** ou **Anterior** anda uma música só. Antes, uma tecla segurada, um fone que manda o comando duas vezes, um toque bem na hora em que a música acabava ou um arquivo que falhava ao abrir podiam andar várias. No celular, a capa e o nome do player pequeno acompanham o dedo, e a próxima música entra junto. **Ajustes** virou uma lista de nove partes, e cada uma abre numa página própria (no computador, ao lado da lista).

**Na [2.7](docs/HISTORICO.md#versão-27)**

No **Modo CD**, o visor e a tampa do aparelho foram refeitos. O visor fica embaixo do disco, sem cobrir o nome do artista, com números maiores e até 15 faixas. A tampa espera o disco em pé, desce quando ele assenta e abre quando você o arrasta para trocar de CD. **Anterior** volta uma faixa com um toque, mesmo com a música já adiantada.

Abra a Trilha com internet no mesmo endereço e navegador em que guarda suas músicas. Se a atualização for interrompida, você pode continuar na versão anterior ou ver um aviso para recarregar. Nesse caso, recarregue quando a conexão voltar. Apagar os dados do site apaga também a biblioteca local.

Desde a 2.5.2, ao importar, a Trilha confere o conteúdo dos arquivos para distinguir gravações com o mesmo nome e tamanho. Desde a 2.8.6, isso acontece depois que as músicas entram, uma de cada vez, e continua de onde parou se você fechar a Trilha. Em **Ajustes → Seus aparelhos**, a linha do outro aparelho diz quantas faltam. Para que os dois aparelhos usem essa conferência, atualize ambos. Os arquivos antigos continuam na biblioteca. A verificação também ajuda na restauração de backups feitos a partir da 2.5.2.

## O que ele faz

| Área | Recursos |
| --- | --- |
| Biblioteca | Álbuns, artistas (cada artista de uma música separado, com "Aparece em" para participações), músicas, gêneros, décadas, curtidas, playlists |
| Importação | Pasta inteira ou arquivos soltos, arrastar e soltar, leitura das tags (ID3, Vorbis, MP4, RIFF), capa embutida ou `cover.jpg`/`folder.jpg` da pasta, letras embutidas ou `.lrc` ao lado |
| Músicas repetidas | A mesma música em mais de um arquivo aparece uma vez só, com a melhor qualidade. Uma cópia idêntica sai sozinha; as outras ficam em Ajustes, para você apagar quando quiser |
| Sem tags? | Título, faixa, disco, álbum, ano e artista tirados do caminho (`Artista/Álbum (2003)/CD2/03 - Título.mp3`), inclusive pastas "Artista - Álbum" e "Álbum - Artista" |
| Reprodução | "A seguir", que se arruma (mudar a ordem, tirar, desfazer); aleatório em que cada música toca uma vez só; repetir (tudo/uma), timer para parar de tocar, retomar de onde parou, ReplayGain opcional, teclas de mídia e tela de bloqueio (Media Session). Uma música conta como ouvida depois de 30 s (ou metade, se for curta); recarregar a página no meio dela não conta de novo |
| Playlists | Uma tela para montar, com sugestões, busca, álbuns e artistas inteiros, um trecho de cada música e "Desfazer"; seleção de várias músicas; arrastar até uma playlist da barra lateral; ordenar, embaralhar, duplicar; salvar a fila como playlist; sugestões embaixo de cada playlist |
| Tocando agora | Tela cheia com a capa grande e, embaixo dela e do nome da música, só o verso atual (toque para abrir a letra inteira); em abas, a letra inteira, a fila e os detalhes do arquivo; no computador, também o volume. No celular, puxe para baixo para fechar |
| Compartilhar trecho | Um botão em destaque em "Tocando agora" e no Modo CD: escolha até cinco versos para criar um cartão ou um vídeo com a capa, o áudio e a letra. Tudo no aparelho |
| Letras | Se a música tem letra que acompanha, o verso aparece embaixo da capa e do nome da música. Com a letra inteira aberta, ele fica destacado na própria letra. Valem as que vêm no arquivo ou num `.lrc` ao lado e, se você ligar, as do LRCLIB para as que faltam, guardadas no aparelho. "Trocar letra…", no menu da música que está tocando, mostra outras opções, abre um `.lrc` do aparelho ou tira a letra |
| Modo CD | Folheie as caixas dos seus CDs, abra o encarte com as faixas e as letras ou ponha um deles para tocar: a caixa abre, e o disco vai para o aparelho e gira. Uma barra segmentada mostra o progresso da faixa |
| Equalizador | 10 faixas, de 31 Hz a 16 kHz, de −15 a +15 dB. Curvas com nome e regras por música ou por artista, que trocam a curva sozinhas; a mesma curva num álbum ou numa playlist inteira; comparar com e sem a curva, no mesmo volume; intensidade; editor em que se ouve enquanto ajusta; um pedido pronto para uma IA sugerir as curvas; colar, copiar, compartilhar e salvar em texto; cópia antes de cada mudança. Sem curva, a música toca como está no arquivo |
| Fotos e capas | Busca opcional no Deezer: foto para cada artista e capa para os álbuns sem capa nos arquivos, guardadas no aparelho. "Trocar foto…" e "Trocar capa…", no menu, mostram outras opções da busca ou aceitam uma imagem do aparelho. A busca só preenche o que falta: nunca troca uma imagem que você escolheu nem a capa que veio no arquivo |
| Aparelhos | O celular (ou outro computador) conectado por QR code: as músicas passam direto pelo Wi-Fi e ficam guardadas nele; curtidas, playlists, contagens de plays, tocadas recentemente, Retrospectiva, curvas do equalizador e imagens escolhidas iguais nos dois, também quando um deles está fechado. Pergunta quais músicas trazer (todas, ou só as curtidas e as das playlists), mostra o andamento e dá para parar e continuar |
| Início | Saudação, com "Mix do dia" (muda a cada dia) e "Tocar tudo no aleatório" ao lado; "Continue ouvindo", com o que você ouviu por último; novos na coleção, mais tocados, redescubra, seus artistas |
| Retrospectiva | Tempo ouvindo, músicas, artistas e álbuns mais tocados, horário e dia da semana preferidos, linha do tempo e destaques (maior sequência de dias, dia recorde, a música repetida no mesmo dia, a descoberta do período, seu gênero). Por ano, últimos 30 dias ou desde o começo. As mais ouvidas tocam com um clique ou viram a playlist "Trilha sonora de 2026" (ou do período escolhido). Gráficos com dica pelo mouse, toque e teclado, e versão em tabela |
| Busca | Ignora acentos ("cancao" acha "Canção"), melhor resultado, músicas, playlists, artistas e álbuns |
| Backup | Exporta e restaura curtidas, playlists, contagem de plays, histórico, o diário da Retrospectiva, as curvas do equalizador e as fotos e capas escolhidas da internet em JSON (sem o áudio e sem as imagens) |
| Desempenho | Feito para coleções grandes: com 20 mil músicas, abre em menos de 1 s, cada tela desenha em menos de um décimo de segundo e a busca responde enquanto você digita |
| Acessibilidade | Tudo funciona pelo teclado, alvos de toque de 44 px, rótulos para leitores de tela, respeita "reduzir movimento" |

Na primeira visita aparecem **6 álbuns de exemplo** com capas desenhadas e músicas sintetizadas no próprio aparelho (nada é baixado). Eles saem sozinhos quando você adiciona suas músicas. Com a biblioteca vazia, **Ver músicas de exemplo** traz de volta.

## Como usar

### Abrir

Escolha uma destas formas:

1. **Direto do arquivo:** dê dois cliques no `index.html`.
2. **Servidor local** (opcional):
   ```bash
   python3 -m http.server 8000
   ```
   Depois abra `http://localhost:8000`.
3. **Publicado como artefato do Claude:** a mesma pasta, sem nenhuma mudança.
4. **Como app instalado** no celular ou no computador: veja a seção abaixo.

Testado no Chrome/Chromium (computador e celular emulado). Firefox e Safari recentes devem funcionar, só sem o modo "pasta vinculada", mas não foram testados.

### Instalar no celular e no Windows

A Trilha é um app da web instalável (PWA): o mesmo código vira app no Android, no iPhone, no Windows, no macOS e no Linux, sem loja de aplicativos. Para isso, o app precisa estar num endereço `https`. Depois de instalado, abre sem internet.

**1. Pôr a Trilha num endereço (uma vez só)**

- **GitHub Pages (recomendado, grátis e permanente):**
  1. Crie uma conta em [github.com](https://github.com) e um repositório novo, por exemplo `trilha`.
  2. Em "Add file → Upload files", envie o **conteúdo** da pasta `trilha` (o `index.html` precisa ficar na raiz do repositório, junto com `manifest.json`, `sw.js` e as pastas `css`, `js`, `fonts` e `icons`).
  3. Em "Settings → Pages", escolha "Deploy from a branch", a branch `main` e a pasta `/ (root)`.
  4. Em um ou dois minutos, o app fica em `https://<seu-usuário>.github.io/trilha/`.
- **Netlify Drop (mais rápido, mas temporário sem conta):** arraste a pasta `trilha` para [app.netlify.com/drop](https://app.netlify.com/drop). Sem conta, o site fica protegido por senha e expira em pouco tempo; crie uma conta grátis e reivindique o site para mantê-lo.

O app só guarda o código nesse endereço. As músicas, as curtidas e o histórico continuam só no seu aparelho.

**2. Instalar**

| Aparelho | Navegador | Como instalar |
| --- | --- | --- |
| **Android** | Chrome | Abra o endereço e toque em **⋮ → Instalar app** (ou em **Ajustes → Aplicativo e sobre → Instalar**, dentro da Trilha). O ícone aparece na tela inicial. |
| **iPhone e iPad** | Safari | Toque em **Compartilhar → Adicionar à Tela de Início** antes de adicionar músicas: o app instalado tem uma biblioteca só dele, separada da aba do Safari. Se o botão Compartilhar não estiver à vista, ele fica no menu ao lado do endereço. |
| **Windows** | Edge ou Chrome | Clique no ícone de instalar na barra de endereço (ou em **Ajustes → Aplicativo e sobre → Instalar**). No Edge, também em **… → Aplicativos → Instalar este site como um aplicativo**. A Trilha entra no menu Iniciar e pode ser fixada na barra de tarefas. |
| macOS e Linux | Chrome ou Edge (no Mac, também Safari: **Arquivo → Adicionar ao Dock**) | Igual ao Windows. |

**3. Usar no dia a dia**

- **Adicionar músicas:**
  - no computador (Chrome ou Edge), **Adicionar pasta** vincula a pasta: as músicas ficam onde estão e o navegador pede para confirmar o acesso a cada sessão;
  - no celular e no tablet, **Adicionar pasta** e **Escolher arquivos** copiam as músicas para o app (2.2.2). No Android, o Chrome pergunta se pode fazer o “upload” dos arquivos da pasta: confirme, porque a cópia fica no próprio aparelho e nada vai para a internet;
  - numa aba privada ou anônima, nada fica guardado. A Trilha avisa quando o navegador recusa uma música.
- **Abrir pelo Windows:** clique com o botão direito numa música → **Abrir com → Trilha**. Na primeira vez, o navegador pede permissão. A música entra na biblioteca (copiada) e começa a tocar, na janela que já estiver aberta.
- **Atalhos do ícone:** com o botão direito no ícone da barra de tarefas (ou tocando e segurando no Android), há atalhos para Retrospectiva, Buscar e Curtidas.
- **Voltar, no Android** (1.7): o botão ou o gesto de voltar fecha o que está aberto por cima (um menu, a letra, o Modo CD) e, sem nada aberto, volta uma tela. Só sai da Trilha quando não há mais para onde voltar.
- **Sem internet:** depois da primeira abertura, o app abre e toca sem internet.
- **Atualizar:** quando sai uma versão nova, o app a pega na próxima vez que abrir com internet. Não precisa reinstalar. A versão aparece em **Ajustes → Aplicativo e sobre**. Vindo da 1.7 ou de antes, é na segunda vez: abra, feche e abra de novo (e o GitHub Pages pode levar uns 10 minutos para entregar os arquivos novos).
- **Nome e ícone novos no Windows** (como na troca de Vitrola para Trilha): o navegador pede a sua confirmação. A janela da Trilha mostra **Atualização de aplicativo disponível** no canto de cima; clique, confira o nome e o ícone novos e aceite. Até lá, o menu Iniciar e a barra de tarefas mostram os antigos. Não desinstale para trocar o nome: a desinstalação pode apagar a biblioteca e o histórico.
- **Desinstalar:** no Windows, clique com o botão direito na Trilha do menu Iniciar → **Desinstalar**; no Android, toque e segure o ícone → **Desinstalar**. O navegador pode perguntar se apaga também os dados (biblioteca e histórico).

**Cuidados**

- **iPhone e iPad:** escolha entre o app da Tela de Início e a aba do Safari antes de adicionar músicas, porque um não vê a biblioteca do outro. A Trilha explica isso na primeira vez (2.2.2). Aberto pela Tela de Início, o iOS pode pausar a música quando a tela bloqueia ou quando você muda de app: o defeito antigo foi corrigido no iOS 15.4 ([WebKit, bug 198277](https://bugs.webkit.org/show_bug.cgi?id=198277)), mas há quem conte que, no iOS 26, a música seguinte não começa com a tela bloqueada ([MacRumors](https://forums.macrumors.com/threads/ios-26-audio-issues-in-web-apps.2466839)). Se acontecer com você, use a Trilha numa aba do Safari: lá a música continua, com os controles na tela de bloqueio. Só que o Safari pode apagar os dados de um site que fica 7 dias de uso do Safari sem ser aberto ([Apple Developer Forums](https://developer.apple.com/forums/thread/710157)); o app da Tela de Início conta os dias à parte. Se for usar pelo Safari, abra a Trilha por lá pelo menos uma vez por semana e mantenha um backup.
- **Cada endereço tem a própria biblioteca.** As cópias da Trilha abertas como arquivo, como artefato do Claude e no seu endereço `https` não enxergam as músicas umas das outras. Para conectar o celular ao computador, use a Trilha pelo site nos dois. Para levar curtidas, playlists e histórico, use **Ajustes → Backup e dados → Exportar backup** no antigo. No novo, **primeiro adicione as músicas** e só então use **Restaurar backup**. Confira o total de faixas reconhecidas. No computador e no Android, o app instalado e a aba do navegador no mesmo endereço dividem a biblioteca; no iPhone, o app da Tela de Início tem a dele.
- **Firefox no computador** não instala apps da web: use o Chrome ou o Edge.
- **No Android, o `trilha.apk`** (seção seguinte) divide a biblioteca com o Chrome: ele, o app instalado pelo Chrome e a aba do Chrome no endereço do site têm as mesmas músicas. O `trilha-2.0-android.apk` tem a própria biblioteca.
- **Alternativa no computador:** aberta como artefato no app do Claude para computador, a Trilha também oferece **Ajustes → Aplicativo e sobre → Instalar como app** (com controles na barra de menus). Esse app tem a biblioteca separada da do navegador.

### App para Android (APK)

**Instale o `trilha-2.0-android.apk`.** Ele é um app de verdade: toca a música ele mesmo, mostra o símbolo da Trilha e volta a tocar depois de uma ligação. Precisa do Android 8 ou mais novo. Se você já tem uma Trilha no celular, veja antes o que acontece com ela:

| O que está no celular | Ao instalar o `trilha-2.0-android.apk` |
| --- | --- |
| O app 2.0 ou 2.1 de 23 de dezembro (onda coral no fundo escuro, com o nome "Trilha") | Entra **por cima**. As músicas, as curtidas e as curvas continuam lá |
| A edição independente 2.2 ou 2.3 (o nome do app traz o número) | Entra **ao lado**, com biblioteca própria. Ela tem outra chave de assinatura, e o Android não põe um no lugar do outro. A 2.3 tem um defeito: a música pode parar logo depois de começar. Passe para este |
| O `trilha.apk` 1.0.1 (onda branca no coral), que abre o Chrome | Entra **ao lado**, com biblioteca própria |

**Por que 2.0, se já havia um 2.1:** o app passou a levar o número da Trilha com que saiu. O nome parece voltar, mas o Android não compara nomes: compara um número interno, que subiu de 2 para 5. Para ele, este é o mais novo.

**No tablet Android,** o instalador é o mesmo, e o app se ajeita ao tamanho da tela, em pé ou deitado. A música não para quando você gira o tablet. O tablet é mais um aparelho, com a própria cópia das músicas: conecte-o ao computador como fez com o celular (abaixo).

**Para trazer as músicas**

1. Abra a **Trilha** com internet. Atualize o Android System WebView pela Play Store se o app pedir.
2. No computador com as músicas, abra **Ajustes → Seus aparelhos → Conectar outro aparelho**. No celular ou tablet, toque em **Ajustes → Seus aparelhos → Ler código** e leia o QR. Gere outro código para cada aparelho.
3. Escolha quais músicas trazer e aguarde o início da transferência. Permita as notificações se quiser ver **Recebendo músicas**. Para trocar de app no meio, deixe uma música tocando (veja [Com a Trilha fora da tela](#com-a-trilha-fora-da-tela)). Mantenha a Trilha do computador aberta e os dois no mesmo Wi-Fi.
4. Para interromper, use **Parar** em **Ajustes → Seus aparelhos**. Se o Android encerrar a Trilha, abra-a de novo. As músicas salvas continuam na biblioteca. Se necessário, toque em **Sincronizar agora**. Uma música interrompida pode recomeçar do início.

**Os dois apps.** Os dois abrem o site em tela cheia, sem as abas e a barra do navegador, e se atualizam sozinhos junto com ele. A diferença é quem toca a música:

| | `trilha.apk` (1.0.1) | `trilha-2.0-android.apk` (site 2.0 ou mais novo) |
| --- | --- | --- |
| Quem toca | O Chrome | O próprio app |
| Símbolo na barra de cima e na notificação | O do Chrome | **O da Trilha** |
| Músicas, curtidas e histórico | Os mesmos da Trilha no Chrome do celular | Separados: conecte ao computador e receba as músicas nele |
| Ícone | Onda branca no coral | Onda coral no fundo escuro |
| Precisa de | Android 7 e o Chrome | Android 8 |
| Testado | Em uso num celular com Android 17 | Num Android 17 simulado, em formato de celular (com ligações e a tela apagada) e de tablet; ainda não num aparelho de verdade |

**Por que o símbolo do Chrome aparece no primeiro:** o Android mostra o símbolo do app que toca o som, e quem toca é o Chrome, com o símbolo dele escrito no próprio código. Nem o site nem o APK conseguem trocar. O Google começou a mudar isso em dezembro de 2026 ([o código](https://github.com/chromium/chromium/commit/15798ff4119e138f5a36b3420c310d136ab5b0ce)), sem data para chegar aos celulares. Quem preferir esperar pode ficar com o primeiro.

**Para passar do Chrome, do app instalado pelo navegador ou de outra edição para o APK**

No celular atual, use **Ajustes → Backup e dados → Exportar backup**. O JSON guarda playlists, curtidas, histórico e curvas. O áudio fica fora do arquivo. Antes de mudar, deixe a Trilha na tela, sincronize com o computador e confira se as músicas exclusivas do celular chegaram lá. No computador, em **Ajustes → Seus aparelhos**, escolha trazer todas as músicas do celular. Se faltar alguma, mantenha a cópia original até resolver.

1. Confira se o celular tem espaço para uma segunda cópia das músicas: até o passo 5, elas ficam nos dois apps.
2. Instale o `trilha-2.0-android.apk` (abaixo). O antigo continua funcionando. O ícone diz qual é qual: no novo, a onda é coral num fundo escuro; no `trilha.apk`, branca no coral. O da edição independente é igual ao do novo, e o que muda é o nome, com o número.
3. No computador, **Ajustes → Seus aparelhos → Conectar outro aparelho** mostra o código. No app novo, **Ajustes → Seus aparelhos → Ler código**. Leia por dentro do app novo: pela câmera do celular, o link pode abrir a Trilha antiga.
4. Deixe os dois abertos, no mesmo Wi-Fi, até as músicas passarem. Curtidas, playlists, contagens, as curvas do equalizador e a Retrospectiva vêm junto.
5. Confira o total de músicas, as curtidas e as playlists. Desligue a internet e toque no app novo algumas faixas, incluindo as que antes só existiam no celular. Mantenha o app antigo e os dados do Chrome até confirmar que está tudo lá. Você pode usar o novo sem apagar o antigo.

**Sobre o `trilha.apk`**

- Tem **as mesmas músicas** da Trilha que você já usa no Chrome do celular: ele e o app instalado pelo Chrome dividem a biblioteca.
- Precisa do **Chrome** no celular, que vem em quase todo Android. Sem ele, o app avisa "App indisponível".
- Tem atalhos no ícone (tocar e segurar): Retrospectiva, Buscar e Curtidas. O app também mostra um quarto, **Site Settings** (em inglês: vem da biblioteca do Google), que abre no Chrome as permissões e os dados do site. **Não apague os dados do site ali:** isso apaga a biblioteca.

**O APK 1.0 não abria:** ele fechava ao abrir, sem mostrar nada (faltava uma tela no app). O 1.0.1 corrige. Para trocar, instale o 1.0.1 por cima do 1.0, como na primeira vez, sem desinstalar nada. As músicas ficam no Chrome e continuam lá.

**Instalar**

1. Passe o `.apk` para o celular: pelo WhatsApp (mandando para você mesmo), pelo Google Drive, por e-mail ou por cabo USB.
2. Toque no arquivo. Na primeira vez, o Android pede para deixar aquele app (Arquivos, Drive, WhatsApp...) instalar apps. Toque em **Configurações**, ative **Permitir desta fonte** e volte.
3. Confira o nome do app e a origem do arquivo antes de tocar em **Instalar**. Depois, você pode desativar a permissão de instalar apps dessa fonte.
4. Abra a **Trilha** pelo ícone novo. Se for o `trilha.apk` e o app do Chrome também estiver instalado, os dois ícones abrem a mesma Trilha, com as mesmas músicas. Só uma delas funciona por vez: veja [Uma Trilha por vez em cada aparelho](#uma-trilha-por-vez-em-cada-aparelho).

**Sem barra de endereço** (só o `trilha.apk`; o outro app não tem barra)**:** o site confirma que o app é dele pelo arquivo `https://halgazark.github.io/.well-known/assetlinks.json`, do repositório [Halgazark.github.io](https://github.com/Halgazark/Halgazark.github.io). Com isso, o Chrome abre o app em tela cheia. Se algum dia aparecer uma barra com o endereço em cima, a confirmação falhou. Os motivos possíveis:

- o arquivo saiu do ar;
- o APK foi assinado com outra chave;
- o Chrome ainda não conferiu de novo. Neste caso, feche o app, tirando-o da lista de apps recentes, e abra de novo.

Detalhes em [`android/LEIA-ME.md`](android/LEIA-ME.md).

**Instalar APK sem cadastro:** desde 30 de setembro de 2026, no Brasil, o Google exige desenvolvedor verificado para os apps instalados pelas lojas participantes, como a Google Play, a Galaxy Store e a Xiaomi GetApps ([Android Developers](https://developer.android.com/developer-verification)). Em dezembro de 2026, um APK feito pela própria pessoa instalou sem cadastro num Android no Brasil. Se o Android barrar a instalação, o Google descreve dois caminhos para os apps de quem não se cadastrou ([blog do Android](https://android-developers.googleblog.com/2026/06/android-developer-verification.html)):

- o "fluxo avançado": nas configurações, libera a instalação de apps de desenvolvedores não verificados, por 7 dias ou para sempre, depois de uma espera de 24 horas na primeira vez ([Android Authority](https://www.androidauthority.com/how-to-bypass-android-developer-verification-sideloading-rules-3718002/));
- a instalação pelo cabo, com o `adb install trilha.apk`, que não passa por essa espera.

O Google planeja estender a verificação para o mundo todo em 2027.

**Atualizar o APK:** quase nunca é preciso. Para instalar uma versão nova do mesmo app, abra o arquivo como na primeira vez: ele entra por cima do antigo, sem desinstalar nada. Um APK novo precisa ser assinado com a mesma chave (`trilha.jks`), senão o Android não o instala por cima do antigo. A chave e a senha ficam fora do repositório. Como gerar: [`android/LEIA-ME.md`](android/LEIA-ME.md).

### Para um amigo

**Mande o link:** [ouvir-trilha.github.io](https://ouvir-trilha.github.io/). A página diz o que a Trilha é, que ela não vem com músicas e como instalar em cada aparelho.

- **É outra edição, com outra biblioteca.** O app é o mesmo. A diferença é que, lá, as fotos e capas do Deezer aparecem só com internet, sem ficar guardadas (veja [por quê](#fotos-e-capas-da-internet)).
- **Continue no seu endereço.** Quem já usa a Trilha em `halgazark.github.io` tem a biblioteca lá. No endereço dos amigos, ela abriria só com os álbuns de exemplo.
- **Cada versão só chega aos amigos depois de aprovada.** O site deles é outro repositório, e publicar neste projeto não muda nada lá.
- **Mantenha o backup e o código de conexão em particular.** O backup traz o histórico de escuta e os nomes dos arquivos. **Ajustes → Seus aparelhos** é só para aparelhos da mesma pessoa: conectar mistura as curtidas, as playlists e as estatísticas dos dois, e desconectar depois não separa.

**Sem internet, ou para testar uma versão antes de ela ir ao ar,** envie o `trilha-<versão>-teste.zip`, que `python3 tools/empacotar.py --teste` cria em `dist/`. Quem receber extrai a pasta inteira e abre o `index.html` no Chrome ou no Edge do computador. O [roteiro de cinco minutos](docs/TESTE.txt) vai junto como `LEIA-ME.txt`. O que ficar nessa Trilha não aparece na do site.

### Adicionar músicas

Use o botão **Adicionar** (pasta ou arquivos) ou arraste arquivos e pastas para a janela. A Trilha guarda o áudio de um de três jeitos, escolhidos sozinhos:

| Modo | Quando | O que acontece |
| --- | --- | --- |
| **Pasta vinculada** | Chrome ou Edge no computador, com a Trilha aberta como página principal (arquivo local ou servidor) | O app guarda só o "endereço" da pasta e lê os arquivos onde estão. Não ocupa espaço. O navegador pede para confirmar o acesso a cada sessão. Em Ajustes dá para "Ler de novo" (pega músicas novas e tira as apagadas; se sumirem muitas de uma vez, pergunta antes) ou desvincular. |
| **Cópia na Trilha** | Demais casos (inclusive no celular e dentro de um artefato) | Os arquivos são copiados para o IndexedDB e ficam disponíveis sempre, mesmo sem a pasta. |
| **Só nesta sessão** | Quando não cabe no espaço livre, a pessoa escolhe ou o navegador recusa guardar (numa aba privada, por exemplo; um aviso conta quantas) | Nada é copiado. Na próxima visita as músicas aparecem como indisponíveis até a pasta ser adicionada de novo. Curtidas, playlists e contagens continuam guardadas. |

Se a importação passar de 2 GB, ou do espaço livre, o app pergunta qual modo usar.

**Várias pastas, uma depois da outra** (2.8.5): pode adicionar a segunda sem esperar a primeira. Ela espera a vez, e a caixa do andamento diz quantas faltam. **Parar** vale para a que está entrando, e a próxima começa. As músicas abertas pelo sistema ("Abrir com") passam na frente e tocam na hora.

### Músicas repetidas

A mesma música em mais de um arquivo (uma pasta adicionada duas vezes, um MP3 e um FLAC, uma cópia "(1)") aparece uma vez só (1.9.13). Fica à vista a de melhor qualidade, com a curtida, as contagens de plays, a letra e o lugar nas playlists de todas.

- **Cópias idênticas:** a Trilha compara os dois arquivos do começo ao fim e apaga um sozinha. Um aviso diz quanto espaço voltou.
- **Arquivos diferentes** da mesma música: nada é apagado sozinho. Em **Ajustes → Sua biblioteca → Músicas repetidas**, veja qual aparece e qual está escondida, e use **Apagar as cópias** quando quiser.
- **Não são a mesma?** Ali mesmo, **Separar** faz as duas aparecerem. **Juntar de novo** desfaz.
- **Numa pasta vinculada,** a Trilha só lê: esconde a repetida e não apaga nada do seu computador.
- Faixas de artistas diferentes, sem nenhum intérprete em comum nos créditos, ficam separadas mesmo que os dois arquivos tenham o mesmo tamanho. A correção evita novas misturas. Confira suas curtidas e playlists se as faixas já estavam agrupadas antes da 1.9.15.
- **Dois álbuns com o mesmo nome** só viram um quando pelo menos metade das músicas está nos dois.

### Qualidade do som

A Trilha não tira qualidade de nada. Ela guarda o arquivo como ele é, byte por byte (também quando passa do computador para o celular), e o entrega ao tocador do próprio aparelho, sem conversão no caminho. A única coisa que muda o som é o [equalizador](#equalizador), se você usar um.

- **Volume:** o que muda o som é só o volume. No computador, com o volume da Trilha em 100%, sai o som do arquivo; abaixo disso, ela abaixa. Até a 1.7, o volume começava em 80%, que tirava 3,9 dB; a 1.7.1 começa em 100%, e quem nunca tinha mexido nele passa para 100% sozinho, com um aviso. No celular, quem manda é o botão de volume do aparelho, e a Trilha toca sempre a 100%.
- **Com o equalizador:** a música com curva muda como a curva manda, e fica um pouco mais baixa, para não distorcer. Uma música sem curva, ou com a curva plana, sai igual à do arquivo, número por número. A única diferença é que, com alguma curva em uso, tudo passa pelo tocador da página, que trabalha na taxa da placa de som, como em qualquer site.
- **Normalizar volume** (Ajustes → Reprodução) começa desligado. Ligado, ele abaixa as músicas gravadas mais alto, pelas tags ReplayGain dos arquivos.
- **O que foi medido** (na 1.7.1, no Chromium, gravando o que sai da placa de som): um FLAC de 24 bits e 48 kHz sai idêntico; um de 16 bits e 44,1 kHz, numa placa de 44,1 kHz, com uma diferença menor que um degrau de 16 bits. Os detalhes estão em `docs/HISTORICO.md`, seção "Versão 1.7.1".
- **O que fica fora do alcance da Trilha:** a taxa da placa de som (em 48 kHz, o navegador converte as músicas de 44,1 kHz, como faz com qualquer site), os efeitos de som do sistema ou do celular e o Bluetooth, que comprime o áudio de novo. Para ouvir um FLAC por inteiro, use fone com fio ou uma caixa ligada por cabo.

### Montar playlists

**Nova playlist** (na barra lateral, em **Playlists** ou pela tecla **N**) abre a tela de montar. Ela também abre dentro do Modo CD.

- **De onde tirar:** as abas Sugestões, Recentes, Novas, Curtidas, Álbuns e Artistas, ou a busca. O **+** põe a música na playlist; num álbum ou artista, põe todas. Tocar nele de novo tira.
- **Sugestões:** saem da sua própria biblioteca, sem internet: músicas dos mesmos artistas, gêneros e épocas das que já estão lá, as que você costuma ouvir junto com elas e o que combina com o nome da playlist ("Anos 90", "Samba"). Elas mudam conforme você escolhe.
- **Ouvir antes:** tocar na capa (ou, no computador, clicar nela) toca um trecho. A música que estava tocando pausa e volta depois.
- **Ordem:** arraste a música pela alça, com o mouse ou o dedo, ou use Alt + ↑ ↓.
- **Desfazer:** cada passo tem volta. Tudo é salvo na hora; fechar sem escolher nada não cria uma playlist vazia.

Para mudar uma playlist que já existe, abra-a e use **Adicionar músicas** ou o lápis (**Editar playlist**: nome, ordem e o que sai). Embaixo dela há sugestões, com um **+** ao lado de cada uma.

Outros jeitos de pôr músicas numa playlist:

- **Várias de uma vez:** no computador, Ctrl ou Shift + clique; no celular, **Selecionar**, no menu **⋯** de uma música. A barra que aparece tem **Adicionar à playlist**.
- **Arrastar** (computador): leve uma música, as selecionadas, um álbum ou um artista até uma playlist da barra lateral, até **Nova playlist** ou até a fila.
- **A música que está tocando:** use **+** em **Tocando agora**, a opção do menu **⋯** ou a tecla **A**. O **+** também fica na barra quando há espaço no computador.
- **A fila:** com ela aberta, **Salvar como playlist**.

Pôr ou tirar músicas de uma playlist enquanto ela toca muda também o que vem a seguir (1.9.11).

No menu **Adicionar à playlist**, um ✓ marca as que já têm a música; escolher uma delas tira de lá. O menu **⋯** de uma playlist também embaralha, duplica e ordena.

### O que vem a seguir e o aleatório

**A seguir** mostra a fila, com o que você escolheu, e depois dela o resto do álbum, da playlist ou da lista de onde a música veio. Abra pelo botão da fila, pela tecla **Q**, pela aba em **Tocando agora** ou no Modo CD. Desde a 1.9.11, dá para arrumar ali mesmo, nas duas interfaces:

- **Mudar a ordem:** arraste a música com o mouse, ou pela alça **≡** com o dedo. No teclado, Alt + ↑ ↓.
- **Tirar:** o **×** das que estão na fila; nas outras, **Tirar de “A seguir”**, no menu **⋯**. No teclado, Delete. **Limpar fila** tem **Desfazer**.
- Nada disso muda a playlist ou o álbum.
- **O contrário muda** (2.8.9): arrume a playlist que está tocando, e o que vem a seguir acompanha. No aleatório, não. E se você já arrumou **A seguir** à mão, vale a sua ordem, até tocar a playlist de novo.

**O aleatório** é um sorteio puro: qualquer ordem pode sair. Só um álbum é diferente (2.8.5): o botão de tocar dele começa pela primeira música, e as outras vêm sorteadas.

- **Cada música toca uma vez só.** Se você ligar no meio da lista, só vêm as que ainda não tocaram.
- **Quando todas tocaram, ele para.** Com **Repetir tudo** ligado, recomeça noutra ordem.
- **Escolher uma música** não recomeça o sorteio: ela toca na hora, e as que faltavam ainda vêm.
- **O botão** só liga e desliga o modo, que vale para tudo o que você puser para tocar, até desligar.
- **Tocar no aleatório,** no menu **⋯**, e **Tocar tudo no aleatório,** no Início, já começam a tocar, com a primeira também sorteada. Valem só para aquela lista (2.8.8): a próxima que você puser toca na ordem.

**Parar de tocar daqui a pouco** (1.9.13), para dormir ouvindo: no menu **⋯** da música que está tocando, **Parar de tocar…** e escolha 15, 30 ou 45 minutos, 1 hora ou **No fim desta música**. No computador, o botão direito na música da barra abre esse menu. Enquanto conta, uma lua com o tempo que falta aparece no player (no celular, em **Tocando agora** e no Modo CD): toque nela para mudar ou desistir. O som vai sumindo nos últimos segundos, sem mexer no volume que você escolheu.

**Com a janela minimizada ou a tela apagada,** a lista segue sozinha (1.9.12):

- **Uma música que não abre fica para trás,** e a Trilha conta quando você voltar: um arquivo que mudou de lugar, uma pasta que perdeu a permissão, um HD desligado.
- **Se o som some por um instante** (um fone que desliga, o Windows que troca de saída), a mesma música volta sozinha, do mesmo ponto.
- **Quando ela para, a tela diz por quê,** com o botão para seguir. Também quando a lista só terminou. Com um CD em **Tocando**, no Modo CD, quem mostra o fim é o próprio aparelho.

### Quando outro app usa o som

No app do Android (`trilha-2.0-android.apk`), a música pausa quando o telefone toca e volta sozinha, do mesmo ponto, quando a ligação acaba, também com a tela apagada. Um aviso rápido só baixa o volume por um instante.

Se outro aplicativo tomar o som de vez, use **Tocar** para voltar. Quem escolhe é o outro app: até um vídeo curto pode fazer isso. No navegador, a volta automática depende dos avisos de áudio disponíveis. Só acender a tela ou reabrir a Trilha não dá início à reprodução.

### Clássica ou Modo CD

A Trilha tem duas interfaces para ouvir, e dá para trocar a qualquer hora:

- **Clássica:** a barra lateral com a sua coleção, as telas da biblioteca e o player embaixo.
  - No celular, arraste o título ou a capa do mini player para a esquerda para avançar e para a direita para voltar. A próxima música vem junto com o dedo. Para desistir, volte antes de soltar. Um toque continua abrindo **Tocando agora**.
  - Em **Tocando agora → Capa**, toque na imagem para ver só a capa, o título, o artista, o verso atual, a barra de progresso e os botões **Anterior**, **Tocar/Pausar** e **Próxima**. A barra continua funcionando e você pode tocar no verso para abrir a letra inteira.
  - A visualização simples continua ao trocar de música. Para ver os detalhes de novo, toque na capa ou use **Voltar** ou **Esc**. Ao fechar e abrir **Tocando agora**, a tela começa completa.
- **Modo CD**. Abra pelo botão de CD no player, inclusive no celular. No alto, **Coleção** e **Tocando** alternam entre as caixas e o disco. A lupa abre **Procurar**. O botão de ordenar aparece na Coleção.
  - **⋯ → Navegar** abre Início, Gêneros e décadas, Biblioteca, Retrospectiva, Equalizador, Ajustes e as listas de músicas, curtidas, álbuns, artistas e playlists. Em **Ajustes**, você também encontra **Seus aparelhos** e **Backup e dados**.
  - **Voltar** recua uma tela. Para voltar direto ao disco, use **Voltar ao CD** no alto da página (no celular, o ícone de CD). A música continua tocando. Tocar no título no player dessa página abre **Tocando**.
  - **⋯ → Adicionar músicas** permite escolher uma pasta ou arquivos, mesmo com a coleção cheia.
  - **Coleção:** deslize as caixas, que andam junto com o dedo (um peteleco passa várias), use a roda do mouse ou as teclas ← →. Com 24 CDs ou mais, aparece enquanto você passa por eles um trilho com a letra (ou o ano): arraste-o para ir direto até lá. **Ouvir**, ou um toque na caixa do meio, põe o CD para tocar (2.8.12); se ele já é o do aparelho, a tela só vai para **Tocando**. **Encarte** abre as páginas dele. Passar os CDs não interrompe a música, e um toque com eles ainda andando só os para.
  - **Pôr um CD para tocar** (2.3): a caixa abre, o disco solta do berço e vai para o aparelho, que o lê antes da primeira nota: o visor mostra **LENDO** e quantas faixas e minutos ele tem. Leva uns 2,5 segundos. **Um toque em qualquer lugar pula a espera.** O CD que já estava no aparelho continua na hora, e uma faixa escolhida no encarte também toca na hora.
  - Se você só passar por outras caixas na coleção, o CD atual continua no mesmo ponto da reprodução. Depois de pôr outro CD no aparelho, escolher o primeiro de novo com **Ouvir** começa pela faixa 1, com o aleatório desligado. Para entrar direto em outra faixa, toque nela no encarte.
  - **O CD que toca fica no aparelho** (2.4). De volta à Coleção, ele continua girando no player pequeno, embaixo. Toque nele para voltar a **Tocando**. Só outro CD o tira dali.
  - **A ordem dos CDs** muda no botão da seta com linhas, ao lado da lupa: por título, por artista e ano, pelo ano (o mais novo primeiro), os ouvidos por último, os mais tocados ou os adicionados recentemente. A estante vai para o primeiro CD da ordem nova. **Artista e ano** junta os CDs de cada artista, do mais antigo ao mais novo. As playlists têm a própria ordem. A escolha fica guardada, e as faixas de cada CD continuam na ordem delas.
  - **Procurar** aceita buscas sem acentos. Com o campo vazio, escolha **Álbuns**, **Artistas**, **Playlists** ou **Músicas**. A última aba mostra todas as faixas em ordem de título, inclusive as que não têm álbum. Em Álbuns e Playlists, use o botão de ordenar para mudar a ordem da estante.
  - Escolher um CD em Procurar leva até ele, sem trocar a música. Escolher um artista deixa só os CDs dele na estante. Uma playlist abre a estante das playlists, que começa com **Curtidas** e **Mix do dia**. A etiqueta embaixo do alto diz o que a estante mostra, e o **×** dela traz todos os CDs de volta.
  - **Encarte:** em **Faixas**, escolha uma música para ouvir. Uma lista comprida já abre na faixa que está tocando. Em **Letras**, deslize para folhear. O mini player fica compacto e deixa mais espaço para a leitura. Na página da música que toca, o verso cantado fica marcado e a página anda com ele. O verso volta ao mini player em **Faixas**, na estante e em **A seguir**. Role para ler outro trecho e ela espera por você. Toque num verso para ir até ele. A seta do alto, **Voltar** ou **Esc** devolvem à estante, ou a **Tocando**, se foi de lá que você abriu.
  - **Tocando:** o CD acelera e a tinta se mistura durante o giro. A luz passeia devagar por cima dele (2.4). Ao pausar, o disco freia até o título ficar de pé. Para deixar o rótulo e a luz parados também durante a música, ative a opção de reduzir movimento do aparelho.
  - **O visor e a tampa** (2.7). A tampa transparente fica em pé enquanto o disco chega, fecha quando ele assenta e abre quando você o arrasta para trocar de CD. O visor mostra a faixa, o tempo e os números do disco: os das faixas que passaram se apagam, e o da atual fica aceso. Na pausa, o tempo pisca, exceto com movimento reduzido. Toque no visor para alternar entre o tempo decorrido e o restante.
  - Deslize o CD para a esquerda para avançar ou para a direita para voltar. A faixa muda quando você solta o disco. Para desistir, volte ao centro antes de soltar. **Anterior** e **Próxima** fazem o mesmo. Um toque em **Anterior** volta uma faixa mesmo depois de três segundos. Na primeira, volta ao início. Para reiniciar qualquer faixa, toque no começo da barra. Quando a próxima música é de outro CD, um disco sai e o outro entra, e o visor mostra **LENDO** e o total de faixas dele.
  - **Quando o CD acaba** (2.3), o disco freia, e **Tocar de novo** aparece no lugar do verso. Tocar e **Próxima** recomeçam o CD, **Anterior** volta à última faixa, e sair de Tocando o deixa pronto, no começo.
  - **Os sons do aparelho** (2.3): em **Ajustes → Interface e Modo CD → Sons do aparelho**, a caixa, o disco, as teclas e o freio ganham som, no volume da música e só quando ela está parada. Vêm desligados. Num celular, confira se a música continua igual com eles: se ela pausar ou mudar de volume, desligue a chave.
  - **O visor** mostra a faixa e o tempo que passou. Toque nele para ver o tempo que falta.
  - Embaixo do disco ficam o título, o artista (toque para ver os CDs dele), o álbum (toque para abrir o encarte) e o verso de agora. Toque no verso para abrir a letra inteira. Ali, clicar num verso leva a música até ele, e a tela não apaga enquanto você lê. **Esconder a letra** fica no **⋯**.
  - **A barra de progresso** tem segmentos na cor do visor. Toque ou arraste até o trecho que deseja ouvir. O ponto escolhido pode ficar entre dois segmentos. No computador, passe o mouse para ver o tempo e, se houver letra sincronizada, o verso daquele ponto. A duração fica à direita. Ao abrir a letra inteira, o tempo decorrido aparece à esquerda.
  - **A seguir** é o botão da lista, à direita dos de tocar, ou a tecla **Q**. No celular, puxar os botões para cima também abre. O **⋯** de lá guarda a fila como playlist ou a limpa.
  - Fora de Tocando, um player pequeno fica embaixo, com o verso que está sendo cantado. Toque na capa ou no nome da música para voltar ao disco.
  - Em **Tocando**, toque no centro para ocultar os detalhes ou para trazê-los de volta. O descanso também começa sozinho após alguns segundos de reprodução. Enquanto você folheia a coleção, os controles continuam à vista.
  - **A impressão do CD** usa a foto do rótulo gravada no arquivo, quando disponível. Se não houver foto, a Trilha ajusta a arte da capa ao disco, deixando o centro livre. Para playlists, combina até quatro capas. Sem imagens, imprime os dados da coleção.
  - Para procurar fotos de CDs físicos, ative **Ajustes → Fotos e rótulos de CD → Buscar rótulos de CD na internet**, abaixo de **Fotos e capas**. A busca é automática e começa pelo disco que está à vista ou tocando. A foto entra encaixada, com a borda e o furo no lugar. O serviço de busca, gratuito, anda cheio e recusa muitos pedidos: a Trilha insiste até conseguir, mostra quantos álbuns já viu e, se precisar parar, continua sozinha de onde estava. Uma coleção grande leva alguns minutos, e você pode ouvir música enquanto isso. **Procurar de novo** repete a busca dos que faltam. Se não houver uma foto compatível, a arte feita com a capa continua no lugar. Um álbum pode ter várias edições com impressões diferentes.
  - Para mudar só um disco, use **⋯ → Personalizar CD**. Arraste a imagem ou use as setas do teclado, ajuste o zoom e marque se quer o título e o artista. **Escolher imagem** aceita uma foto do seu CD, já encaixa o disco no lugar e começa com o texto desligado. **Usar a capa** troca a foto do disco pela arte feita com a capa do álbum. **Salvar** mantém a escolha neste aparelho. **Restaurar → Salvar** devolve o ajuste automático. A capa do álbum permanece intacta.

Para voltar à **Clássica**, toque no ícone de painel quando estiver visível ou escolha **⋯ → Interface Clássica**. No computador, **V** alterna nos dois sentidos. A música, a fila e o volume continuam os mesmos. Ao alternar na mesma sessão, a Clássica conserva o histórico e a busca, e a Coleção lembra o disco e o encarte que você consultava.

Os botões de troca e a tecla **V** também definem a interface que abre com a Trilha, em **Ajustes → Interface e Modo CD**. **Esc** e **Voltar** no Android fecham uma camada por vez e preservam essa preferência.

### Equalizador

Cada música com o som que combina com ela, sem mexer em nada enquanto ouve. Você cria as curvas (ou cola as que já tem), diz em quais músicas ou artistas cada uma toca, e a Trilha troca sozinha a cada música. Uma música sem curva toca como está no arquivo.

**Onde fica:** no computador, **Equalizador**, na barra lateral, ou o botão de três controles do player. No celular, **Ajustes → Equalizador**. Com uma música tocando, a etiqueta com o nome da curva, em "Tocando agora" e no Modo CD, abre a curva dela. No menu **⋯** de uma música, de um artista, de um álbum, de uma playlist ou de um gênero, **Equalização…**.

**Colar as curvas que você já tem**

1. Abra **Equalizador** e toque em **Colar equalizações**.
2. Toque em **Colar do que copiei** (ou cole na caixa, ou abra o arquivo `.txt`).
3. A Trilha mostra o que entra, o que muda e o que sai. **Aplicar** grava; até lá, nada mudou.

O que já existe é trocado, e o resto se junta. O que você não colou continua como estava.

**O texto**

```
curva rock = +4 +3 +1 0 -1 0 +1 +2 +3 +3
Trio Garoa | Garoa Fina | rock
Maré Alta | * | rock
Trio Garoa; Maré Alta | Duas Marés | -2 0 0 0 +1 +1 0 0 -1 0
Banda Lume | Voz e Violão | plano

# ===== Para dormir =====
curva calma = 0 0 0 0 0 -1 -2 -3 -4 -4
Ana Lume | * | calma

excluir curva antiga
excluir Trio Garoa | Outra Música
```

- Uma **curva** tem 10 valores, do som mais grave ao mais agudo (31, 62, 125, 250 e 500 Hz, 1, 2, 4, 8 e 16 kHz), de −15 a +15.
- Uma **regra** é `Artista | Música | curva`. `*` no lugar da música vale para todas do artista. No lugar da curva dá para escrever os 10 valores, ou `plano`, para deixar sem equalização. Os valores escritos na regra são uma **curva própria** daquela música: na aba **Curvas**, ela é contada ao lado das que têm nome, e um toque na conta mostra só elas.
- A curva da música vale mais que a do artista. Se duas servem, vale a de cima. Sem regra, a música toca sem equalização.
- Vários artistas vão separados por `;`, e basta um deles bater. Maiúsculas e acentos não fazem diferença.
- Versões como (feat. …), Ao Vivo, Single e Radio Version, Edit, Mono, Bonus Track, Explicit e Live Session usam a curva da música. Remix e Deluxe usam a do artista.
- Linhas com `#` são comentários, e `# ===== Título =====` abre um bloco.
- `excluir` só funciona num texto colado. Uma curva que alguma regra ainda usa não é excluída: a Trilha diz quais são.

**Escolher para uma música:** com ela tocando, toque numa curva para ouvir. Ela só fica salva quando você disser onde usar: **Só esta música** ou **Todas deste artista**.

**Escolher para muitas de uma vez** (1.9.13): **Equalização…**, no menu **⋯** de um álbum, de uma playlist, de um gênero, das Curtidas ou das músicas selecionadas. A janela mostra o que já toca ali e pergunta se a curva vale para todas ou só para as que ainda não têm uma. Uma música que entrar depois na playlist não ganha a curva sozinha.

**Criar e ajustar:** o editor tem um controle para cada faixa, com **−** e **+** (segure para repetir). Também dá para arrastar os pontos do desenho. O som muda na hora na música que está tocando, e nada fica salvo até você tocar em **Salvar**.

**Comparar** (1.9.13): com uma música que tem curva tocando, **Com a curva** e **Sem a curva** trocam o som na hora. As duas tocam no mesmo volume, para a mais alta não parecer melhor só por ser mais alta. Ao trocar de música, a curva volta sozinha.

**Pedir curvas a uma IA** (1.9.13): em **Equalizador → Arquivo**, ou em **Pedir a uma IA**, na janela **Equalização…** de um álbum ou de uma playlist, a Trilha escreve o pedido, com as músicas, o seu fone e o formato certo.

1. Escreva o fone ou a caixa de som que você usa (opcional) e toque em **Copiar o pedido**.
2. Cole na IA que preferir e copie a resposta inteira.
3. Volte e toque em **Colar a resposta**. A Trilha mostra o que muda antes de aplicar.

A Trilha não manda nada a ninguém: quem leva o texto é você. As curvas que uma IA escreve são sugestões, um bom ponto de partida para ajustar de ouvido.

**Intensidade:** suaviza ou exagera todas as curvas de uma vez, só neste aparelho. **E** liga e desliga o equalizador inteiro.

**Voltar atrás:** depois de cada mudança aparece **Desfazer**, e a Trilha guarda as 10 últimas versões em **Arquivo → Restaurar cópia anterior**. Excluir sempre pergunta antes.

**Levar para outro lugar:** em **Arquivo**, **Copiar**, **Compartilhar** (onde o aparelho oferece) e **Salvar arquivo** dão o texto inteiro, no mesmo formato. Entre os [aparelhos conectados](#celular-e-computador-com-as-mesmas-músicas), as curvas passam sozinhas, e o backup também as leva.

### Letras da internet

A Trilha mostra a letra que vem no arquivo ou num `.lrc` com o mesmo nome, na mesma pasta. Desde a 1.9, ela também pode buscar as que faltam no [LRCLIB](https://lrclib.net), um acervo aberto e gratuito de letras com os tempos de cada verso.

- Em **Tocando agora** e no **Modo CD**, só o verso atual aparece embaixo do nome. No computador, a aba **Capa** aproveita a altura disponível para ampliar a capa e aproximar a barra do verso. Os botões ficam na parte de baixo. O tamanho da capa e a posição dos botões se mantêm ao trocar de música. Se a letra não tem tempos, aparece a primeira linha, exceto na visualização simples da Clássica, que só mostra versos sincronizados. Toque no texto para abrir a letra inteira. Na Clássica, a aba **Letra** faz o mesmo. Nas demais telas, desligue o verso do player em **Ajustes → Letras → Letra no player**.
- **Ligar a busca:** numa música sem letra, abra **Tocando agora** e escolha **Buscar letras na internet**, ou ligue em **Ajustes → Letras**. No Modo CD, o convite fica no lugar do verso. Começa desligado.
- **O que acontece:** a Trilha procura primeiro a letra da música que está tocando e depois passa pela coleção inteira, uma música por vez, sem atrapalhar o que você ouve. **Ajustes → Letras** mostra quantas já têm letra.
- **O que sai do aparelho:** só o nome da música, o do artista e a duração. Nenhum arquivo, nenhuma conta.
- **Sem internet:** a letra achada fica guardada no aparelho e aparece sempre.
- **Como confere:** o título e o artista têm de ser os mesmos, na mesma versão (ao vivo, acústica, remix...). A letra só acompanha a música quando a duração também bate, com até 3 segundos de diferença; com outra duração, entra só o texto. O que não achou é procurado de novo depois de 30 dias, ou na hora em **Procurar de novo**.
- **Trocar:** **Trocar**, embaixo da letra, ou **Trocar letra…**, no menu ⋯ da música que está tocando, mostra outras letras (com a duração de cada uma), abre um arquivo `.lrc` do aparelho, volta para a letra do arquivo ou tira a letra. A sua escolha não é trocada pela busca.
- **O que já existe fica:** uma letra com os tempos que veio no arquivo nunca é trocada sozinha. A que veio só com o texto dá lugar a uma que acompanha, e o texto do arquivo continua guardado, para voltar quando quiser.
- **Com o celular conectado:** as músicas novas chegam nele já com a letra. As que ele já tinha, ele mesmo busca. Uma letra trocada à mão num aparelho não muda no outro.
- **Dentro do Claude** (aberta como artefato), o navegador bloqueia a busca: ficam as letras dos arquivos e a opção de abrir um `.lrc`.

### Compartilhar um trecho (1.9.7)

Toque no ícone colorido de compartilhar. Ele fica no alto à direita em **Tocando agora** e junto dos controles de **Tocando** no **Modo CD**. Escolha **Cartão** ou **Vídeo com áudio**.

O verso atual já vem marcado quando a letra é sincronizada. Toque nos versos vizinhos para juntar até cinco versos seguidos. Toque numa ponta para encurtar a seleção ou num verso distante para recomeçar. A seleção continua a mesma quando você troca de aba.

- No **Cartão**, copie o texto ou salve a imagem em PNG.
- Em **Vídeo com áudio**, a Trilha começa no primeiro verso marcado e deixa até meio segundo a mais para o fim do canto. Em passagens rápidas, a margem começa em zero. Toque em **Gerar vídeo** e mantenha a tela aberta até a prévia aparecer.

Ouça o final na prévia. Se faltar o fim da palavra, toque em **+** ao lado de **Final**. Se já der para ouvir o próximo verso, toque em **−**. Cada toque ajusta 0,25 segundo, até o limite disponível. Gere o vídeo novamente para ouvir o resultado. A legenda continua no último verso escolhido.

A margem vai de zero a três segundos, respeitando o fim da música e o limite de 30 segundos de áudio. Se não houver espaço, o ajuste fica oculto. Se a seleção passar de 30 segundos, escolha menos versos. Se um verso sozinho passar do limite, a Trilha avisa e usa os primeiros 30 segundos dele.

Sem tempos na letra, os versos escolhidos ficam fixos e você ajusta **Início** e **Fim**. Se a música não tiver letra, digite os versos só para esse vídeo.

O cartão e o vídeo incluem título, artista e a capa disponível no aparelho. Sem capa local, aparece a onda da Trilha. O vídeo usa o áudio do arquivo original. Quem recebe consegue abrir o arquivo sem instalar a Trilha.

**Gerar vídeo** só prepara a prévia. No primeiro toque em **Compartilhar**, a Trilha pede ao navegador que baixe o vídeo e abre a lista de aplicativos. Mesmo que você cancele a escolha do aplicativo, o pedido de download já foi feito. Enviar de novo sem fechar essa prévia evita downloads repetidos. Isso vale só para vídeos.

Para salvar sem enviar, toque em **Baixar vídeo**. Use esse botão também se o navegador bloquear o download ou se não aparecer **Compartilhar**. Confira a pasta **Downloads** ou o local que você escolheu. O navegador define o formato, MP4 ou WebM, e pode pedir confirmação.

**Para ver o vídeo depois**, abra **⋯ → Meus vídeos** na música atual ou **Ajustes → Sua biblioteca → Meus vídeos**. Toque num trecho para assistir, baixar outra vez ou compartilhar. A Trilha guarda uma cópia local ao compartilhar ou baixar, se houver espaço. A lixeira remove só a cópia da Trilha. O arquivo baixado e a música original continuam no aparelho.

Se o navegador não conseguir gravar, tente outro navegador atualizado. No app do Android, toque em **Salvar página**, abra o HTML salvo no navegador e use o botão de baixar. Também é possível enviar o texto do cartão.

### Fotos e capas da internet

Sem foto, cada artista aparece com a capa de um álbum dele. A Trilha pode buscar no Deezer fotos para os artistas e capas para os álbuns que não têm capa nos arquivos:

- **Ligar:** pelo aviso da tela Artistas ("Buscar fotos") ou em **Ajustes → Fotos e rótulos de CD**. Começa desligado.
- **O que sai do aparelho:** só os nomes de artistas, álbuns e músicas usados na busca. Nenhum arquivo, nenhum áudio, nenhuma conta.
- **Como confere:** para cada artista, a Trilha procura no Deezer uma música ou um álbum dele com o mesmo nome de artista. O nome sozinho só vale quando há um único artista com ele, de pelo menos 4 letras. Para um álbum, título e artista têm de bater; se vários álbuns do artista tiverem título parecido, vale o que tem uma música sua. O que não achou é procurado de novo depois de 30 dias, ou na hora em **Procurar de novo**.
- **Trocar:** no menu de um artista ou de um álbum (botão ⋯ ou botão direito), **Trocar foto…** ou **Trocar capa…** mostra outras opções da busca, aceita uma imagem do aparelho e tem a volta ao padrão. A sua escolha vale mais que a busca automática e continua valendo com a busca desligada.
- **O que já existe fica:** a busca nunca troca a capa que veio no arquivo nem uma imagem que você escolheu, nem neste aparelho nem no outro. Até a 1.6.2, havia dois defeitos nisso entre aparelhos conectados: uma foto achada pela busca podia tomar o lugar de uma escolhida à mão no outro, e capas dos arquivos podiam sumir de um aparelho que recebia músicas. A 1.7 corrige os dois, e as capas que sumiram voltam sozinhas quando os dois aparelhos se conectam com ela.
- **Sem internet:** as imagens da internet que aparecem na tela (as que você escolheu e as que a busca achou) são baixadas e guardadas no aparelho. Depois disso, aparecem sem internet. Até a cópia ficar pronta, a imagem vem da internet; sem conexão, a tela volta para a capa dos arquivos.
- **Dentro do Claude** (aberta como artefato), o navegador bloqueia imagens de fora: a busca some, e fica a troca por uma imagem do aparelho.

A FAQ de desenvolvedores do Deezer diz que as imagens não podem ser guardadas: "No, images are not allowed to be stored for legal reasons" ([Deezer FAQs For Developers](https://support.deezer.com/hc/en-gb/articles/360011538897-Deezer-FAQs-For-Developers)). A Trilha guarda uma cópia mesmo assim porque é um app pessoal e o dono pediu, para usar sem internet. **Na edição dos amigos, ela não guarda:** as imagens aparecem direto do Deezer, só com internet (`docs/ARQUITETURA.md`, 14.4).

### Celular e computador com as mesmas músicas

Conectados, o celular e o computador têm as mesmas músicas e as mesmas curtidas, playlists, contagens de plays, tocadas recentemente, Retrospectiva e curvas do equalizador, como num serviço de streaming. Feito para o Android, com o Chrome (os testes usam um Android simulado no Chromium); no iPhone deve funcionar pelo Safari, mas não foi testado.

**Antes:** abra a Trilha pelo site nos dois aparelhos, [halgazark.github.io/spotify-pessoal-minimalista](https://halgazark.github.io/spotify-pessoal-minimalista/) (ou pelo app instalado desse endereço). No computador, as músicas precisam estar na Trilha desse endereço: se você usava a Trilha pelo arquivo `index.html` ou dentro do Claude, adicione a pasta de novo pelo site (e, para levar curtidas e histórico, use o backup).

**Conectar (uma vez só):**

1. No computador, vá em **Ajustes → Seus aparelhos → Conectar outro aparelho**. Aparece um QR code. (Num tablet, os passos são os mesmos do celular.)
2. No celular, abra a Trilha (o app ou o site) em **Ajustes → Seus aparelhos** e toque em **Ler código**. Na primeira vez, o Chrome pede a câmera: toque em **Permitir**. Aponte para o código, e os dois se conectam. Ler pela Trilha, e não pela câmera do celular, também ajuda a conexão direta (veja "Se conectou, mas as músicas não passam", abaixo). Sem câmera, **Colar o link** aceita o link que o computador copia em **Copiar link**.
   - Ainda sem a Trilha no celular? Aponte a câmera do celular para o código e toque no link que aparecer. A Trilha abre no Chrome e pergunta **Conectar aparelhos?**: toque em **Conectar**.
3. O celular pergunta **Quais músicas trazer?**: todas, ou só as curtidas e as das playlists. Ele mostra quantas são, o tamanho e o espaço livre.
4. No Android 17 ou mais novo, o Chrome e o Android podem perguntar se a Trilha pode se conectar a dispositivos por perto: aceite (desde a 2.8.13, a pergunta vem logo depois de ler o código). Sem ela, as músicas não passam (veja abaixo).
5. Deixe a Trilha aberta nos dois, de preferência no mesmo Wi-Fi. A tela do celular fica acesa enquanto a Trilha está visível e as músicas passam. Para usar outro app no meio, veja [Com a Trilha fora da tela](#com-a-trilha-fora-da-tela).
   - Toque na **seta com a porcentagem** no alto para ver quantas músicas já passaram e o tamanho transferido. **Fechar** mantém a transferência. **Parar** interrompe o envio.
   - Em **Tocando agora** e no **Modo CD**, um anel em volta do **⋯** mostra o progresso. Abra o menu e toque em **Recebendo músicas** ou **Enviando músicas** para ver os detalhes.
   - Em **Ajustes → Seus aparelhos**, cada aparelho tem sua própria barra de progresso e o botão **Parar**.
6. Depois, instale o app no celular (**⋮ → Instalar app**): no Android, o app instalado e a aba do Chrome no mesmo endereço dividem as músicas.

**No dia a dia:**

- Curtidas, playlists, escutas, as curvas do equalizador (os dois aparelhos na 1.8) e as fotos e capas que você escolher passam sozinhas, nos dois sentidos: em segundos com os dois abertos, ou guardadas (cifradas) até o outro abrir a Trilha.
- Músicas novas no computador vêm para o celular na próxima vez que os dois estiverem abertos ao mesmo tempo. As que não couberem no espaço livre ficam de fora, com aviso. No 4G ou 5G as músicas esperam um Wi-Fi; o resto passa.
- Remover uma música no computador também remove do celular a cópia recebida dele. Se você também importou o arquivo para guardar no celular, essa cópia fica. Para garantir a proteção de uma cópia importada no mesmo caminho antes da 1.9.15, adicione o original de novo no celular atualizado antes de remover no computador.
- Se um arquivo mudou de nome ou pasta no computador, a Trilha confere se o conteúdo é igual. Quando não consegue confirmar, pode transferir a música de novo. Atualize os dois aparelhos.
- Apagar a cópia no celular não mexe no computador. Para recuperá-la do computador, use **Receber de novo** em Ajustes.
- **Apagar histórico de escuta** num deles apaga nos dois.
- Em **Ajustes → Seus aparelhos**: o estado de cada aparelho ("Aberto agora", "Visto há 5 min", "Recebendo 8 de 21 músicas"), **Trazer músicas de lá** (todas, curtidas e playlists ou nenhuma), **Sincronizar agora** (compara tudo e continua um envio parado) e **Desconectar** (os dois param de se acertar; as músicas que já passaram ficam).
- Também funciona com vários aparelhos (um celular e um tablet, por exemplo) e entre dois computadores. **Conectar outro aparelho** mostra um código novo para cada um.

#### Com a Trilha fora da tela

As músicas continuam passando com outro app na frente, ou com a tela apagada, quando o sistema deixa. Vale nos dois sentidos, mandando ou recebendo:

| Onde a Trilha está | Com outro app na frente ou a tela apagada |
| --- | --- |
| Computador, com a janela minimizada ou coberta | Continua |
| Celular Android: o `trilha.apk`, o app instalado pelo Chrome ou a aba do Chrome | **Continua enquanto uma música toca na Trilha.** Sem música, para uns 20 segundos depois |
| O app `trilha-2.0-android.apk` | **Continua enquanto uma música toca na Trilha.** Sem música, para em 1 minuto ou menos |
| O mesmo app, da versão 2.8.7 em diante | Continua sempre, com o aviso **Recebendo músicas** ou **Enviando músicas** e a contagem |
| iPhone e iPad | Deixe a Trilha na tela |

Quando para, nada se perde: volte à Trilha, e ela continua de onde estava. Só a música que ficou pela metade começa de novo.

Fechar a Trilha nos recentes, forçar a parada, ficar sem Wi-Fi por mais de alguns minutos ou a economia de bateria do celular ainda podem parar a transferência.

**Se conectou, mas as músicas não passam:**

Conectar (o QR code) e passar as músicas usam caminhos diferentes. Curtidas, playlists e escutas vão pelos servidores de conexão, cifradas; as músicas vão direto de um aparelho para o outro, e é essa conexão direta que às vezes não abre. Desde a 1.7, com a Trilha aberta e na frente nos dois, ela tenta de novo sozinha: depois de 5, 15, 30 e 60 segundos e, daí em diante, a cada 2 minutos. Enquanto não dá, **Ajustes → Seus aparelhos** diz por quê, nos dois aparelhos, com o botão que resolve ou, em **O que fazer** (1.9.9), os passos:

- **"Falta uma permissão: sem ela, o Android não deixa o Chrome falar com o computador"** (Android 17 ou mais novo; desde a 1.6.2): toque em **Permitir no Android** e aceite os avisos. Podem ser dois ou três seguidos, do Chrome e do Android. As músicas vêm em seguida. Desde o Android 17, um app só fala com os outros aparelhos do mesmo Wi-Fi com a permissão **Dispositivos por perto**. A Trilha roda no Chrome, então é o **Chrome**, e não a Trilha, que precisa dela. (O `trilha-2.0.apk` não precisa: ele fala com a rede por conta própria.)
  - **Recusou, ou o aviso não aparece?** No celular, abra **Configurações → Apps → Chrome → Permissões → Dispositivos por perto**, escolha **Permitir** e volte para a Trilha.
  - **Já estava permitida?** Negue, permita de novo e reabra a Trilha. Há relatos em que só isso resolveu.
  - **No computador**, a mensagem é "Falta uma permissão no Celular Android": o botão fica no celular.
  - **"Pode faltar uma permissão"** (2.8.13): a Trilha não conseguiu conferir. O caminho é o mesmo; se a permissão já estiver lá, siga os passos de **O que fazer**.
- **"O Wi-Fi não deixou os dois aparelhos se acharem"**: um caso comum, mesmo com os dois no mesmo Wi-Fi. Toque em **Permitir a câmera** no celular e depois em **Permitir** no aviso do Chrome; a Trilha tenta de novo sozinha. O que acontece: para proteger a sua privacidade, o Chrome esconde o endereço do aparelho no Wi-Fi (algo como 192.168.0.12) atrás de um nome que só funciona se o roteador repassar um tipo de mensagem entre os aparelhos (multicast), e muitos roteadores não repassam. Com a permissão da câmera, o Chrome passa a usar o endereço de verdade (ele faz isso com qualquer site que tenha a câmera ou o microfone), e o outro aparelho acha o celular. A câmera só liga para ler códigos, e nada é gravado. Se você tocou em **Ler código** para conectar e permitiu a câmera, isso já está feito. Negou a câmera antes? Libere no Chrome, em **⋮ → Configurações → Configurações do site → Câmera**, e toque em **Sincronizar agora**.
- **"Os dois parecem estar em redes diferentes"**: um está no 4G ou 5G, ou em outro Wi-Fi. Ponha os dois no mesmo Wi-Fi e toque em **Sincronizar agora**.
- **"O Celular Android não respondeu pelo Wi-Fi"** (ou o computador): toque em **O que fazer**, ao lado do aviso. Os passos, do mais simples ao que não depende do roteador:
  1. **Abra a Trilha no celular e deixe na tela.** Com a tela apagada ou outro app na frente, ele pode segurar a conexão.
  2. **Num Android 17, confira a permissão Dispositivos por perto do Chrome,** como acima. Este passo só aparece quando ela falta ou pode faltar (2.8.13).
  3. **Confira se os dois estão no mesmo roteador,** pelo Wi-Fi ou pelo cabo. Redes de visitantes, de hotel e de algumas empresas, e roteadores com o "isolamento de clientes" (às vezes "AP isolation") ligado, separam os aparelhos de propósito. Uma VPN ligada num dos dois também.
  4. **Desligue e ligue o Wi-Fi do celular.** Às vezes ele deixa de ouvir os outros aparelhos da rede.
  5. **Deixe o navegador mostrar o endereço do computador** aos seus aparelhos: ele só faz isso com a permissão da câmera ou do microfone. Se a tela oferecer **Permitir a câmera** ou **Permitir o microfone**, aceite. Num computador sem os dois, ligue um fone com microfone e o botão aparece; sem um fone, permita a câmera nas configurações do site, no navegador. Nada é filmado nem gravado.
  6. **Se nada resolver, use um cabo USB.** Ligue o celular ao computador e, nas configurações do celular, procure por "ancoragem" (ou "tethering") e ligue a opção USB. Os dois passam a se falar pelo cabo. Deixe o Wi-Fi do celular ligado, para não gastar os dados móveis.

  Desde a 1.9.9, o celular também procura o computador sozinho na rede de casa quando o navegador do computador esconde o endereço dele. Leva até uns 20 segundos e não pede permissão nenhuma. A Trilha precisa estar na 1.9.9 nos dois aparelhos.
- **"A Trilha está fora da tela no Celular Android"** (desde a 1.9.9): ela está aberta lá, com outro app na frente ou com a tela apagada. Abra a Trilha nele e deixe na tela: a conexão recomeça sozinha.
- **"Os dois parecem estar em redes diferentes dentro de casa"** (desde a 1.9.9): cada um está num roteador, ou num repetidor com rede própria, ou um dos dois está com uma VPN ligada. Ligue os dois no mesmo Wi-Fi, com o mesmo nome.
- **"Os dois aparelhos chegaram a se conectar, mas a conexão caiu antes de começar"** (desde a 1.6.1): a rede deixou os dois se acharem, mas a conexão caiu antes de as músicas começarem a passar, por exemplo porque a tela do celular apagou ou outro app ficou na frente. Deixe a Trilha aberta e na frente nos dois e toque em **Sincronizar agora**.
- **Copiar detalhes** copia um resumo do que aconteceu (a versão da Trilha nos dois, os tipos de endereço de cada lado, se a conexão chegou a abrir, o estado final, o tipo de rede, o sistema, a permissão do Android, se a Trilha do outro está na tela, as tentativas de cada lado, o navegador; nenhum endereço de verdade), para mandar a quem estiver ajudando, uma pessoa ou outra IA. O estado final "disconnected" sozinho não quer dizer que a conexão abriu: o Chrome diz isso também quando os dois nunca se acharam. Quem diz é a linha "chegou a conectar".
- Se as músicas param quando a Trilha sai da tela do celular, veja [Com a Trilha fora da tela](#com-a-trilha-fora-da-tela).
- O link do QR code conecta um aparelho só e para de valer quando você fecha a janela do código. Enquanto ele está na tela, não o compartilhe.

**Passar as músicas sem a conexão direta:**

Se ela não abrir de jeito nenhum (num Wi-Fi que separa os aparelhos, por exemplo), leve os arquivos por outro caminho. O resto continua igual nos dois.

1. Copie as músicas do computador para o celular, pelo cabo USB ou pelo Google Drive.
2. No celular, abra a Trilha em **Biblioteca → Adicionar → Escolher arquivos…** e escolha as músicas. Para marcar todas, segure o dedo numa delas e procure **Selecionar tudo** no menu **⋮**. A Trilha guarda uma cópia.
3. Para levar também as curtidas, playlists, contagens e a Retrospectiva que já existem: no computador, **Ajustes → Backup e dados → Exportar backup**; confira se ele apareceu nos downloads e mande o arquivo para o celular e, nele, **Ajustes → Backup e dados → Restaurar backup**.

A Trilha reconhece os arquivos iguais pelo nome e pelo tamanho: não troque o nome deles no caminho. Daí em diante, com os aparelhos conectados, curtidas, playlists e escutas novas passam sozinhas. Se a conexão direta abrir um dia, nada vem em dobro.

### Uma Trilha por vez em cada aparelho

Desde a 1.6.1, só uma Trilha funciona por vez em cada aparelho. Contam como duas:

- no celular, o `trilha.apk` e a Trilha aberta no Chrome (numa aba ou pelo app instalado pelo Chrome);
- no computador, a janela do app instalado e uma aba do navegador com o mesmo endereço.

Elas dividem as mesmas músicas, curtidas e histórico, e uma desfaria o que a outra muda. Para o outro aparelho, as duas são o mesmo aparelho: antes da 1.6.1, as duas respondiam ao mesmo convite, e a conexão direta caía antes de abrir. O `trilha-2.0-android.apk` tem as músicas dele e conta como outro aparelho: pode ficar aberto junto.

- **Abrir a Trilha de novo:** a nova assume, e a outra mostra **A Trilha foi aberta em outra janela**, com o botão **Usar aqui**. A que espera não grava nada.
- **Se a outra estiver ocupada** (tocando, sincronizando, adicionando músicas ou conectando um aparelho), a nova espera e diz o que a outra está fazendo. **Usar aqui** assume mesmo assim, e o que a outra fazia para. A nova assume sozinha quando a outra termina ou fecha.
- **Fechar a que está em uso** devolve a vez à outra, que recarrega.
- **Voltar para a que espera** (trocar de janela ou de app) faz ela assumir, se a outra não estiver ocupada.
- **Arquivos abertos com a Trilha** (**Abrir com**, no computador) fazem a janela que os recebeu assumir, e as músicas entram nela.

Dentro do Claude (artefato) e em navegadores sem essa trava (a Web Locks API), cada cópia funciona sozinha, como antes.

### Como os artistas são separados

Como no Spotify, cada artista de uma música (principal ou participação) aparece separado, com página própria, e o nome fica do jeito que o artista usa:

| No arquivo | Na Trilha |
| --- | --- |
| `YUGO LAMA; Birel; Hamiro` | três artistas: YUGO LAMA, Birel e Hamiro |
| `Artista A / Artista B` | dois artistas (mas `AC/DC` continua inteiro) |
| `Artista A feat. Artista B`, `ft.`, `featuring`, `part.` | dois artistas |
| Título `Música (feat. Artista B)` | Artista B também ganha a música (o título fica como está) |
| `Jorge & Mateus`, `Earth, Wind & Fire` | um artista só |
| `Ana, Bia` ou `Ana & Bia` | dois artistas **se** Ana e Bia também aparecem sozinhas em outras músicas; senão, um só |
| Título `Música (feat. Ana, Bia & Caio)` | Ana, Bia e Caio também ganham a música, cada um uma vez, pela regra da linha de cima |
| Campo `ARTISTS` (gravado pelo MusicBrainz Picard e outros) | os artistas listados nele, um por valor |
| Artista do álbum `Various Artists`, `VA`, `Vários artistas` | coletânea: o álbum mostra "Vários artistas" e ninguém ganha página com esse nome |

Quem só participa de uma música aparece na tela Artistas e tem o álbum em "Aparece em". Com mais de um artista, "Ir para o artista" (no menu da música) mostra a lista deles.

Não precisa adicionar as músicas de novo: a biblioteca que já existia se arruma sozinha ao abrir. A exceção é o campo `ARTISTS`, que só é lido quando a música entra ou quando o arquivo muda (arquivos que não mudaram não são lidos de novo).

### Arquivos sem tags

Sem tags, título, artista, álbum, ano, disco e faixa saem do caminho do arquivo:

| Caminho | Título | Artista | Álbum |
| --- | --- | --- | --- |
| `Artista/Álbum (2003)/CD2/03 - Título.mp3` | Título | Artista | Álbum (ano 2003, disco 2, faixa 3) |
| `Artista - Álbum/01 Título.mp3` | Título | Artista | Álbum |
| `Jade - Yelva/Yelva - Título.mp3` | Título | Yelva | Jade |
| `Jade - Yelva/Jade - Yelva/01 - Yelva - Título.mp3` | Título | Yelva | Jade |
| `Yelva/Jade - Yelva/03 Título.mp3` | Título | Yelva | Jade |

Numa pasta "X - Y", o artista é o lado que aparece nas tags do arquivo, no nome do arquivo ("Yelva - Título") ou na pasta de cima. Sem nenhuma dessas pistas, vale "Artista - Álbum". Uma pasta repetida dentro dela mesma, como sai ao extrair um `.zip` numa pasta de mesmo nome, conta uma vez. Pastas de nome genérico ("Música", "Downloads", "Álbuns"...) não contam como artista nem como álbum.

As músicas lidas por versões anteriores à 1.3.1 se arrumam sozinhas ao abrir, sem ler os arquivos de novo: mudam só o título, o artista e o álbum que tinham vindo do caminho. O que veio das tags continua como está.

### Atalhos de teclado

| Tecla | Ação |
| --- | --- |
| Espaço | Tocar ou pausar |
| ← → | Voltar ou avançar 5 segundos (na Coleção do Modo CD, passar os CDs) |
| Shift + ← → | Música anterior ou próxima |
| Shift + ↑ ↓ | Volume (no computador) |
| M | Silenciar |
| S | Ligar ou desligar o aleatório (não começa a tocar) |
| R | Repetir: tudo, uma, desligado |
| L | Curtir a música que está tocando |
| A | Pôr a música que está tocando numa playlist |
| N | Nova playlist |
| E | Ligar ou desligar o equalizador |
| Q | Mostrar ou esconder a fila |
| F | Tocando agora em tela cheia (no Modo CD, ocupar a tela inteira) |
| V | Trocar entre a interface Clássica e o Modo CD |
| / ou Ctrl + K | Buscar |
| Alt + ← → | Voltar ou avançar entre telas |
| ↑ ↓ e Enter | Escolher e tocar numa lista |
| Ctrl ou Shift + clique | Selecionar várias músicas |
| Shift + ↑ ↓ ou Ctrl + A | Selecionar várias (ou todas) numa lista |
| Shift + F10 ou botão direito | Menu da música em foco, ou das selecionadas |
| Alt + ↑ ↓ | Mudar a ordem numa playlist ou no que vem a seguir |
| Delete | Tirar da playlist ou do que vem a seguir |
| Esc | Fechar o que está por cima: menus, painéis, a letra, a tela cheia e o Modo CD |
| ? | Ver todos os atalhos |

No Modo CD e na tela cheia, Q leva a "A seguir". No Modo CD, / abre **Procurar**: ali, ↑ ↓ escolhem um resultado, e Enter abre o primeiro. Com a barra de progresso selecionada, ← → voltam ou avançam 5 segundos (Page Up e Page Down, 30). Numa fileira de abas, como a de **Tocando agora**, ← → trocam de aba quando se chega a ela pelo teclado.

## Formatos

O app pergunta ao navegador (`canPlayType`) se ele toca cada formato; o que não toca aparece marcado na lista, em vez de falhar em silêncio.

| Formato | Tags lidas | Toca em |
| --- | --- | --- |
| MP3 | ID3v1, ID3v2.2, 2.3 e 2.4 (UTF-16, dessincronização, capa APIC, letra USLT, ReplayGain) | Todos os navegadores |
| FLAC | Vorbis comments, capa PICTURE, ID3 colado na frente; 16 ou 24 bits | Chrome, Edge, Firefox, Safari |
| OGG Vorbis, Opus, OGG FLAC | Vorbis comments, capa METADATA_BLOCK_PICTURE | Chrome, Edge, Firefox; no Safari depende da versão |
| M4A / MP4 (AAC, ALAC) | Átomos iTunes (`©nam`, `aART`, `covr`...), com `moov` no começo ou no fim | AAC em todos; **ALAC só no Safari** (nos outros aparece o aviso "não toca aqui") |
| WAV | LIST INFO e chunk `id3 ` | Todos |

## Privacidade e armazenamento

- Tudo fica no banco IndexedDB `vitrola` deste navegador, neste endereço (o banco manteve o nome antigo do app, para ninguém perder a biblioteca na troca de nome). Outro navegador ou outro endereço tem a própria biblioteca (veja "Cuidados", acima).
- **Compartilhar trecho** prepara o cartão ou vídeo no próprio aparelho. Só o arquivo ou texto escolhido vai para o destino que você indicar. A Trilha não publica o trecho na internet.
- **Meus vídeos** fica neste navegador e neste aparelho. Os vídeos ficam fora da sincronização e do backup em JSON. Limpar a biblioteca mantém os vídeos, mas apagar os dados do site pode removê-los. Guarde também o arquivo baixado.
- **Rótulos de CD** começa desligado. Ao ativar, os nomes do artista e do álbum vão para o MusicBrainz. O Cover Art Archive e o Internet Archive, que guarda as fotos dele, recebem só identificadores das edições e das fotos. O ano e o número de faixas ajudam a escolher entre edições no próprio aparelho. A busca dispensa envio de música, capa ou letra. Desligar interrompe a busca e oculta as fotos automáticas, guardadas para uso sem internet. As personalizações e as fotos ficam fora do backup em JSON e da sincronização. Limpar a biblioteca remove ambas.
- **Fotos e capas** (opcional, começa desligado): com a busca ligada, a Trilha manda ao Deezer só nomes (artista, álbum, título de música) e baixa as imagens que aparecem na tela. Os pedidos saem de uma moldura isolada (um `iframe` com `sandbox`), sem acesso à biblioteca, e só entram endereços de imagem do próprio Deezer. As cópias ficam no mesmo banco das capas.
- **Letras** (opcional, começa desligado): com a busca ligada, a Trilha manda ao LRCLIB o nome da música, o do artista e a duração, e recebe a letra. O pedido vai sem cookies e sem nada que identifique você ou o app; o servidor vê o endereço IP e o endereço do site, como em qualquer site. Sem ligar, só saem os pedidos que você mesmo fizer em "Buscar letra…" ou "Trocar letra…". As letras ficam no banco do aparelho.
- **Aparelhos conectados** (só liga quando você conecta um aparelho):
  - as músicas vão direto de um aparelho para o outro (WebRTC, que o navegador sempre cifra) e não passam por servidor nenhum;
  - para os dois se acharem, e para guardar as mudanças enquanto um deles está fechado, a Trilha usa servidores públicos e gratuitos da rede Nostr (`relay.damus.io`, `nos.lol`, `relay.primal.net` e `nostr.mom`). O que vai para lá é cifrado (AES-GCM) com uma chave que só os seus aparelhos têm: os servidores veem uma chave pública aleatória, a hora e o tamanho dos recados e o endereço IP, nunca nomes de músicas, playlists ou aparelhos;
  - conecte só aparelhos seus: as bibliotecas dos dois se juntam, e desconectar depois não separa;
  - para achar o caminho da conexão direta, o navegador consulta servidores STUN do Google e da Cloudflare, que veem o endereço IP, como em qualquer chamada de vídeo pelo navegador;
  - a câmera, só se você permitir, liga na janela **Ler código**, para ler o QR code, e, por um instante, em **Permitir a câmera** (ou o microfone, em **Permitir o microfone**); nada é gravado nem enviado. Com essa permissão, o navegador deixa a Trilha mandar ao outro aparelho o endereço deste no Wi-Fi (por exemplo, 192.168.0.12), dentro do convite cifrado da conexão direta;
  - no Android 17 ou mais novo, a Trilha confere se o sistema deixa o navegador falar com a rede do Wi-Fi: tenta abrir uma conexão com alguns endereços vazios da rede de casa. Nenhum dado vai junto, e isso não sai para a internet.
- O app instalado guarda uma cópia dos **arquivos do próprio app** (código, fonte e ícones) para abrir sem internet. As músicas não passam por essa cópia.
- **Com o disco quase cheio** (menos de 2 GB livres), o navegador pode apagar os dados dos sites que não pediram proteção. A Trilha pede a cada abertura, e o Chrome e o Edge aceitam quando ela está instalada como app; o `trilha-2.0-android.apk` protege a biblioteca dele sozinho, no Android 14 ou mais novo. **Ajustes → Sua biblioteca** diz se ela está protegida.
- Em **Ajustes** você vê o espaço usado e pode exportar um backup, restaurar um backup, desvincular pastas, apagar só o histórico de escuta (o diário da Retrospectiva) ou limpar tudo.
- A Retrospectiva é calculada aqui mesmo, a partir de um diário de escuta guardado no navegador: música, momento e quanto tempo foi ouvido. Nada sai dos seus aparelhos.
- O backup em JSON não leva o áudio. Adicione os arquivos antes de restaurar o backup. Na restauração, as músicas são reconhecidas pelo id, pelo caminho e tamanho do arquivo ou, em outro aparelho, pelo nome e tamanho.
- Se a biblioteca não abrir, use **Tentar de novo**. A opção **Abrir sem ela, só por agora** mantém o teste em memória até fechar a aba. Evite limpar os dados do navegador para resolver um erro de abertura.
- Se só parte do backup couber, libere espaço e tente restaurar de novo. As contagens usam o maior valor entre o backup e a biblioteca, e o diário ignora audições repetidas. Playlists restauradas com o mesmo identificador substituem as que estavam aqui.
- Títulos e nomes vindos dos arquivos são sempre tratados como texto (escapados). Um título como `<script>` aparece escrito, sem executar.

## Estrutura do projeto

```
README.md           este arquivo
COMECE-AQUI.md      para pedir uma mudança a uma IA e pô-la no ar; e, para a IA, por onde começar
AGENTS.md           guia para IAs: regras, mapa dos arquivos, modelo de dados, eventos, receitas, testes
CLAUDE.md           só aponta para os dois de cima
index.html          casca estática: barra lateral, topo, área principal, fila, player, tela "tocando agora", Modo CD
manifest.json       manifesto do app instalável: nome, ícones, cores, atalhos, arquivos de áudio que ele abre
sw.js               service worker: guarda os arquivos do app para abrir sem internet (rede primeiro)
css/app.css         todo o visual (tokens de cor, layout, componentes, quebras de tela)
fonts/              a fonte Figtree (woff2) e a licença dela (OFL.txt)
icons/              ícones do app: SVG, 192 e 512 px (normal e "maskable"), Apple e favicon
js/util.js          utilidades (V.u), ícones SVG e o barramento de eventos V.on / V.emit
js/nativo.js        a ponte com o app do Android que toca a música (V.nativo); no navegador, não faz nada
js/store.js         IndexedDB (V.store), com reserva em memória
js/tags.js          leitor de tags e duração (V.tags): MP3, FLAC, OGG/Opus, MP4/M4A, WAV
js/library.js       biblioteca (V.lib): importação, índices, busca, curtidas, playlists, backup
js/repetidas.js     músicas repetidas (V.repetidas): quais são a mesma, qual aparece, a limpeza das idênticas
js/artwork.js       fotos e capas pela internet (V.art): busca no Deezer, escolha, cópia no aparelho
js/letras.js        letras pela internet (V.letras): busca no LRCLIB, escolha, o painel sem letra
js/retro.js         Retrospectiva (V.retro): diário de escuta, períodos e as contas do resumo
js/qr.js            gerador de QR code (V.qr), código próprio, sem dependências
js/nostr.js         cliente mínimo da rede Nostr (V.nostr): chaves e assinaturas BIP-340, eventos, relays
js/rede.js          permissão de rede local do Android 17 (V.rede): descobre se falta e pede
js/sync.js          aparelhos conectados (V.sync): pareamento, recados cifrados, conexão direta, junção
js/player.js        player (V.player): um <audio>, contexto, fila, modos, Media Session, estado salvo
js/emenda.js        a passagem de uma música para outra com a tela do celular apagada (V.emenda)
js/trecho.js        compartilhar cartão ou vídeo com áudio e versos, baixar e abrir Meus vídeos (V.trecho)
js/verso.js         a letra que acompanha a música (V.verso), em todas as telas
js/curvas.js        equalizador (V.curvas): o formato de texto, as regras e as contas, sem tela e sem som
js/som.js           equalizador (V.som): o caminho do som (10 filtros, ganho de entrada, limitador)
js/equalizador.js   equalizador (V.eq): a curva de cada música, o que fica gravado, as cópias anteriores
js/demo.js          álbuns de exemplo (V.demo): capas em canvas e áudio sintetizado
js/ordem.js         arrumar "A seguir" (V.ordem): arrastar, tirar e as teclas, nas duas interfaces
js/ui.js            peças de interface (V.ui): navegação, lista virtual, menus, diálogos, barra, fila
js/views.js         as telas (V.views): início, busca, álbuns, artista, playlists, Retrospectiva, ajustes...
js/montar.js        a tela de montar uma playlist (V.montar) e as sugestões embaixo de cada uma
js/disco.js         acha o CD numa foto (V.disco): o centro, a borda e onde a impressão começa
js/rotulo.js        arte do CD, enquadramento automático e editor local
js/rotulo-web.js    busca opcional de fotos da mídia no MusicBrainz e no Cover Art Archive
js/cd.js            material, alta rotação e frenagem do CD
js/encarte.js       a Coleção do Modo CD: a estante, as páginas do encarte e a janela Procurar
css/cd.webp         a superfície prateada do CD, gerada com tools/cd.mjs
js/passagens.js     o movimento entre as telas do Modo CD (V.passagens): a capa que abre, o disco que sai e volta
js/ruidos.js        os sons do aparelho no Modo CD (V.ruidos), feitos na hora e só com a música parada
js/viagem.js        a capa que viaja entre as telas da Clássica (V.viagem)
js/fluxo.js         a interface Modo CD (V.fluxo): Tocando, com o disco, a barra segmentada e a letra; o ⋯ e o descanso
js/rio.js           "A seguir" no Modo CD
js/platform.js      integração opcional com a plataforma de artefatos do Claude (V.plat)
js/pwa.js           app instalável (V.pwa): registra o sw.js, botão "Instalar", "Abrir com" e atalhos do ícone
js/aparelhos.js     telas dos aparelhos conectados (V.devices): Ajustes → Seus aparelhos, QR code, avisos
js/copias.js        uma Trilha por vez em cada aparelho (V.copia): a trava entre as cópias abertas
js/equalizador-tela.js  as telas do equalizador (V.eqTela): página, janela de uma música, editor, colar
js/app.js           inicialização, cliques, atalhos de teclado, arrastar e soltar
android/            os dois apps para Android (APK): app/ abre o site pelo Chrome, player/ toca a música ele mesmo;
                    como gerar, testar e assinar em android/LEIA-ME.md
amigos/             a página de entrada do site dos amigos; não faz parte do app
tests/              testes (veja abaixo); tests/fotos.mjs fotografa as telas
tools/empacotar.py  gera o pacote para compartilhar (veja "Compartilhar com outra IA")
tools/telas.mjs     fotografa a Trilha para a página de entrada dos amigos (precisa do Playwright)
tools/icones.mjs    gera os ícones de icons/ a partir de um desenho só (precisa do Playwright)
docs/               ARQUITETURA.md (como funciona), DESIGN.md (visual e texto), HISTORICO.md (o que cada versão
                    mudou e por quê), REFERENCIAS.md (pesquisa)
dist/               pacote gerado pelo tools/empacotar.py (não edite; fica fora do git)
```

## Testes

```bash
node tests/todos.mjs
```

Roda em segundos os testes que não precisam de navegador. `node tests/todos.mjs tudo` roda todos (uns 12 minutos), e `node tests/todos.mjs verso fluxo`, só os que você disser. Precisa do Node 20 ou mais novo; os de tela, do Playwright com o Chromium; os que importam áudio, de `ffmpeg` e de `pip install mutagen pillow`. O que falta no computador aparece como "não rodou".

O que cada teste cobre, e quando rodar cada um, está no [`AGENTS.md`](AGENTS.md), em "Testes". Nenhum deles fala com servidores de fora.

## Compartilhar com outra IA

**Envie o `trilha-<versão>.zip` mais recente.** Ele inclui a documentação completa, o código editável do app e dos dois projetos Android, os testes, as ferramentas, as fontes e os ícones. Em [`COMECE-AQUI.md`](COMECE-AQUI.md) há um pedido pronto para colar e instruções para testar e publicar.

Para editar e publicar diretamente no [GitHub](https://github.com/Halgazark/spotify-pessoal-minimalista), a IA precisa de acesso de escrita ao repositório. Peça que ela confira primeiro a versão da `main` e entregue um novo ZIP completo ao terminar, mesmo que já tenha publicado.

Se a IA só aceitar texto, envie o `trilha-<versão>-para-ia.md`. Se o tamanho ultrapassar o limite da ferramenta, comece pelo `COMECE-AQUI.md`, pelo `AGENTS.md` e pelos arquivos que ela vai alterar.

Para gerar os pacotes depois de uma mudança, use Python 3.8 ou mais recente.

```bash
python3 tools/empacotar.py
```

Com `--desde <um .zip anterior>`, ele separa também um `trilha-<versão>-mudou.zip`, só com os arquivos novos e alterados. Com `--site`, monta também o site dos amigos, em `dist/site/`. O número da versão sai de `js/util.js`.

Os APKs (`trilha.apk` e `trilha-2.0-android.apk`) não vão no pacote: são gerados à parte (`android/LEIA-ME.md`). A chave de assinatura (`trilha.jks`, `keystore.properties`) nunca vai: o script a deixa de fora.

## Créditos

Ideias de interface e de organização vieram de projetos abertos como Navidrome, Swing Music, Koel, Feishin, Museeks, Dopamine, Auxio e Diffuse. A lista completa está em [`docs/REFERENCIAS.md`](docs/REFERENCIAS.md). Todo o código da Trilha é original; nada foi copiado desses projetos.
