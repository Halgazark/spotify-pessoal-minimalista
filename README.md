# Trilha

Player de música pessoal que roda no navegador. Você adiciona os seus arquivos (MP3, FLAC, M4A, OGG, Opus, WAV) e ouve por álbuns, artistas, playlists e busca, com a cara de um app de streaming. A diferença: é a **sua** coleção, sem servidor e sem conta, guardada nos seus aparelhos.

- **Sem instalação e sem build:** é HTML, CSS e JavaScript puros. Abra o `index.html` e pronto.
- **App de celular e de computador:** publicado num endereço `https` (o GitHub Pages é grátis), vira um app instalável no Android, no iPhone e no Windows, com ícone próprio, janela só sua e funcionando sem internet. Veja [Instalar no celular e no Windows](#instalar-no-celular-e-no-windows). No Android, também há APKs, um deles com a própria Trilha tocando a música: veja [App para Android (APK)](#app-para-android-apk).
- **Local de verdade:** metadados, capas, playlists e (no modo cópia) o áudio ficam no IndexedDB do navegador. Até a fonte (Figtree) vem junto. Só três coisas usam a internet, e as três só ligam quando você pede: a busca de letras, que manda só o nome da música, o do artista e a duração; a de fotos e capas, que manda só nomes de artistas, álbuns e músicas; e a conexão entre os seus aparelhos, cifrada de ponta a ponta.
- **O som do arquivo, sem perda:** a Trilha entrega ao aparelho o arquivo original, sem converter nem mexer no som, também depois de passar de um aparelho para o outro. Veja [Qualidade do som](#qualidade-do-som).
- **Equalizador que troca sozinho (1.8):** dê uma curva de som a cada música ou a todas de um artista, e a Trilha troca de uma para outra enquanto toca. Aceita as curvas prontas em texto: cole tudo de uma vez, e ela mostra o que vai mudar antes de aplicar. Veja [Equalizador](#equalizador).
- **Interface limpa:** tema claro e escuro automáticos, capas grandes, destaque que ganha a cor da capa que está tocando e layout próprio para computador, tela média e celular.
- **Duas interfaces:** a **Clássica**, com a barra lateral, as telas da biblioteca e o player embaixo, e o **Fluxo**, em tela cheia: o fundo ganha as cores da capa e se move devagar, a onda da própria música é a barra de progresso, a letra vira o destaque, a capa se arrasta para trocar de música e o que ouvir em seguida fica logo embaixo. Troque em Ajustes ou pela tecla V.
- **Playlists fáceis de montar (1.7):** uma tela só, com de onde tirar as músicas de um lado e a playlist do outro, sugestões da sua própria biblioteca que combinam com o que você já pôs e um trecho para ouvir antes de escolher. Também dá para selecionar várias músicas de uma vez ou arrastá-las para a barra lateral. Veja [Montar playlists](#montar-playlists).
- **Letras que acompanham a música (1.9, opcional):** ligue uma vez, e a Trilha busca no LRCLIB, um acervo aberto, as letras que faltam na sua coleção. Elas ficam guardadas no aparelho, seguem a música verso por verso e aparecem mesmo sem internet. Veja [Letras da internet](#letras-da-internet).
- **Fotos e capas da internet (opcional):** fotos para os artistas e capas para os álbuns que não têm, buscadas no Deezer e guardadas no aparelho, para aparecer mesmo sem internet. No menu de cada artista ou álbum dá para escolher outra imagem, ou uma do aparelho.
- **Celular e computador com as mesmas músicas (1.5):** conecte o celular lendo, pela própria Trilha, um QR code na tela do computador. As músicas passam direto de um para o outro pelo Wi-Fi e ficam guardadas no celular, para tocar sem internet. Curtidas, playlists, contagens de plays, tocadas recentemente e a Retrospectiva ficam iguais nos dois, sozinhas, mesmo que um deles esteja desligado na hora. Desde a 1.6, quando as músicas não passam, a Trilha diz por quê e o que fazer; no caso mais comum (um roteador que não deixa os aparelhos se acharem), um toque em **Permitir a câmera** resolve. Desde a 1.7, ela tenta de novo sozinha. Veja [como conectar](#celular-e-computador-com-as-mesmas-músicas).
- **Artistas como no Spotify:** "A; B", "A feat. B" e participações no título viram artistas separados, cada um com página; duplas como "Jorge & Mateus" ficam inteiras.
- **Retrospectiva particular:** a trilha sonora do seu ano, que dá o nome ao app. É como as retrospectivas de fim de ano dos serviços de streaming, só que a qualquer hora e para qualquer período, calculada no seu aparelho.

**Abrir o app:** [halgazark.github.io/spotify-pessoal-minimalista](https://halgazark.github.io/spotify-pessoal-minimalista/). Abra no celular ou no computador e instale (veja [como](#instalar-no-celular-e-no-windows)).

> Para outra IA continuar este projeto: leia primeiro o [`AGENTS.md`](AGENTS.md).

---

## O que ele faz

| Área | Recursos |
| --- | --- |
| Biblioteca | Álbuns, artistas (cada artista de uma música separado, com "Aparece em" para participações), músicas, gêneros, décadas, curtidas, playlists |
| Importação | Pasta inteira ou arquivos soltos, arrastar e soltar, leitura das tags (ID3, Vorbis, MP4, RIFF), capa embutida ou `cover.jpg`/`folder.jpg` da pasta, letras embutidas ou `.lrc` ao lado |
| Sem tags? | Título, faixa, disco, álbum, ano e artista tirados do caminho (`Artista/Álbum (2003)/CD2/03 - Título.mp3`), inclusive pastas "Artista - Álbum" e "Álbum - Artista" |
| Reprodução | Fila "a seguir", aleatório, repetir (tudo/uma), retomar de onde parou, ReplayGain opcional, teclas de mídia e tela de bloqueio (Media Session). Uma música conta como ouvida depois de 30 s (ou metade, se for curta); recarregar a página no meio dela não conta de novo |
| Playlists | Uma tela para montar, com sugestões, busca, álbuns e artistas inteiros, um trecho de cada música e "Desfazer"; seleção de várias músicas; arrastar até uma playlist da barra lateral; ordenar, embaralhar, duplicar; salvar a fila como playlist; sugestões embaixo de cada playlist |
| Tocando agora | Tela cheia com capa grande, letra sincronizada (clique num verso para pular), fila e detalhes do arquivo; no computador, também o volume |
| Letras | As que vêm no arquivo ou num `.lrc` ao lado e, se você ligar, as do LRCLIB para as que faltam, guardadas no aparelho. "Trocar letra…", no menu da música que está tocando, mostra outras opções, abre um `.lrc` do aparelho ou tira a letra |
| Fluxo | A outra interface, em tela cheia: campo de cor tirado da capa, que acompanha o volume da música; a onda da música como barra de progresso (clique, arraste ou setas); título que entra palavra por palavra; a capa que se arrasta para trocar de música; a letra sincronizada em destaque, ou inteira, e um verso leva a música até ele; embaixo, as abas A seguir, Mix do dia, Recentes, Álbuns, Artistas, Playlists, Curtidas e Buscar, que tocam e abrem álbuns, artistas e playlists sem sair do Fluxo. Parado, some tudo menos a música |
| Equalizador | 10 faixas, de 31 Hz a 16 kHz, de −15 a +15 dB. Curvas com nome e regras por música ou por artista, que trocam a curva sozinhas; intensidade; editor em que se ouve enquanto ajusta; colar, copiar, compartilhar e salvar em texto; cópia antes de cada mudança. Sem curva, a música toca como está no arquivo |
| Fotos e capas | Busca opcional no Deezer: foto para cada artista e capa para os álbuns sem capa nos arquivos, guardadas no aparelho. "Trocar foto…" e "Trocar capa…", no menu, mostram outras opções da busca ou aceitam uma imagem do aparelho. A busca só preenche o que falta: nunca troca uma imagem que você escolheu nem a capa que veio no arquivo |
| Aparelhos | O celular (ou outro computador) conectado por QR code: as músicas passam direto pelo Wi-Fi e ficam guardadas nele; curtidas, playlists, contagens de plays, tocadas recentemente, Retrospectiva, curvas do equalizador e imagens escolhidas iguais nos dois, também quando um deles está fechado. Pergunta quais músicas trazer (todas, ou só as curtidas e as das playlists), mostra o andamento e dá para parar e continuar |
| Início | Saudação, com "Mix do dia" (muda a cada dia) e "Tocar tudo no aleatório" ao lado; "Continue ouvindo", com o que você ouviu por último; novos na coleção, mais tocados, redescubra, seus artistas |
| Retrospectiva | Tempo ouvindo, músicas, artistas e álbuns mais tocados, horário e dia da semana preferidos, linha do tempo e destaques (maior sequência de dias, dia recorde, a música repetida no mesmo dia, a descoberta do período, seu gênero). Por ano, últimos 30 dias ou desde o começo. As mais ouvidas tocam com um clique ou viram a playlist "Trilha sonora de 2026" (ou do período escolhido). Gráficos com dica pelo mouse, toque e teclado, e versão em tabela |
| Busca | Ignora acentos ("cancao" acha "Canção"), melhor resultado, músicas, artistas e álbuns |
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
| **Android** | Chrome | Abra o endereço e toque em **⋮ → Instalar app** (ou em **Ajustes → Aplicativo → Instalar**, dentro da Trilha). O ícone aparece na tela inicial. |
| **iPhone e iPad** | Safari | Toque em **Compartilhar → Adicionar à Tela de Início**. |
| **Windows** | Edge ou Chrome | Clique no ícone de instalar na barra de endereço (ou em **Ajustes → Aplicativo → Instalar**). No Edge, também em **… → Aplicativos → Instalar este site como um aplicativo**. A Trilha entra no menu Iniciar e pode ser fixada na barra de tarefas. |
| macOS e Linux | Chrome ou Edge (no Mac, também Safari: **Arquivo → Adicionar ao Dock**) | Igual ao Windows. |

**3. Usar no dia a dia**

- **Adicionar músicas:**
  - no computador (Chrome ou Edge), **Adicionar pasta** vincula a pasta: as músicas ficam onde estão e o navegador pede para confirmar o acesso a cada sessão;
  - no celular, **Escolher arquivos** copia as músicas para o app.
- **Abrir pelo Windows:** clique com o botão direito numa música → **Abrir com → Trilha**. Na primeira vez, o navegador pede permissão. A música entra na biblioteca (copiada) e começa a tocar, na janela que já estiver aberta.
- **Atalhos do ícone:** com o botão direito no ícone da barra de tarefas (ou tocando e segurando no Android), há atalhos para Retrospectiva, Buscar e Curtidas.
- **Voltar, no Android** (1.7): o botão ou o gesto de voltar fecha o que está aberto por cima (um menu, a letra, o Fluxo) e, sem nada aberto, volta uma tela. Só sai da Trilha quando não há mais para onde voltar.
- **Sem internet:** depois da primeira abertura, o app abre e toca sem internet.
- **Atualizar:** quando sai uma versão nova, o app a pega na próxima vez que abrir com internet. Não precisa reinstalar. A versão aparece em **Ajustes → Sobre**. Vindo da 1.7 ou de antes, é na segunda vez: abra, feche e abra de novo (e o GitHub Pages pode levar uns 10 minutos para entregar os arquivos novos).
- **Nome e ícone novos no Windows** (como na troca de Vitrola para Trilha): o navegador pede a sua confirmação. A janela da Trilha mostra **Atualização de aplicativo disponível** no canto de cima; clique, confira o nome e o ícone novos e aceite. Até lá, o menu Iniciar e a barra de tarefas mostram os antigos. Não desinstale para trocar o nome: a desinstalação pode apagar a biblioteca e o histórico.
- **Desinstalar:** no Windows, clique com o botão direito na Trilha do menu Iniciar → **Desinstalar**; no Android, toque e segure o ícone → **Desinstalar**. O navegador pode perguntar se apaga também os dados (biblioteca e histórico).

**Cuidados**

- **iPhone e iPad:** aberto pela Tela de Início, o iOS pode pausar a música quando a tela bloqueia ou quando você muda de app. É uma limitação antiga do iOS com apps da web ([WebKit, bug 198277](https://bugs.webkit.org/show_bug.cgi?id=198277)). Para ouvir com a tela bloqueada, use a Trilha numa aba do Safari: lá a música continua, com os controles na tela de bloqueio. Só que o Safari pode apagar os dados de um site que fica 7 dias de uso do Safari sem ser aberto ([Apple Developer Forums](https://developer.apple.com/forums/thread/710157)); o app da Tela de Início conta os dias à parte. Se for usar pelo Safari, abra a Trilha por lá pelo menos uma vez por semana e mantenha um backup.
- **Cada endereço tem a própria biblioteca.** As cópias da Trilha abertas como arquivo, como artefato do Claude e no seu endereço `https` não enxergam as músicas umas das outras. Para conectar o celular ao computador, use a Trilha pelo site nos dois. Para levar curtidas, playlists e histórico: **Ajustes → Exportar backup** no antigo e **Restaurar backup** no novo; depois adicione as músicas de novo, e elas são reconhecidas pelo caminho e pelo tamanho do arquivo. No computador e no Android, o app instalado e a aba do navegador no mesmo endereço dividem a biblioteca; no iPhone, o app da Tela de Início tem a dele.
- **Firefox no computador** não instala apps da web: use o Chrome ou o Edge.
- **No Android, o `trilha.apk`** (seção seguinte) divide a biblioteca com o Chrome: ele, o app instalado pelo Chrome e a aba do Chrome no endereço do site têm as mesmas músicas. O `trilha-2.1.apk` tem a dele.
- **Alternativa no computador:** aberta como artefato no app do Claude para computador, a Trilha também oferece **Ajustes → Aplicativo → Instalar como app** (com controles na barra de menus). Esse app tem a biblioteca separada da do navegador.

### App para Android (APK)

Para quem prefere um app de verdade no Android, num arquivo `.apk`, há dois. Os dois abrem o site em tela cheia, sem as abas e a barra do navegador, e se atualizam sozinhos junto com ele. A diferença é quem toca a música:

| | `trilha.apk` (1.0.1) | `trilha-2.1.apk` (2.0 na 1.7.1; 2.1 na 1.8) |
| --- | --- | --- |
| Quem toca | O Chrome | O próprio app |
| Símbolo na barra de cima e na notificação | O do Chrome | **O da Trilha** |
| Músicas, curtidas e histórico | Os mesmos da Trilha no Chrome do celular | Separados: conecte ao computador e receba as músicas nele |
| Ícone | Onda branca no coral | Onda coral no fundo escuro |
| Precisa de | Android 7 e o Chrome | Android 8 |
| Testado | Em uso num celular com Android 17 | Num Android 17 simulado, ainda não num celular de verdade |

**Por que o símbolo do Chrome aparece no primeiro:** o Android mostra o símbolo do app que toca o som, e quem toca é o Chrome, com o símbolo dele escrito no próprio código. Nem o site nem o APK conseguem trocar. O Google começou a mudar isso em dezembro de 2026 ([o código](https://github.com/chromium/chromium/commit/15798ff4119e138f5a36b3420c310d136ab5b0ce)), sem data para chegar aos celulares. Quem preferir esperar pode ficar com o primeiro.

**Trocar o 1.0.1 pelo 2.1, sem perder nada**

1. Confira se a Trilha do computador está na 1.8 ou mais nova (**Ajustes → Sobre**) e se o celular tem espaço para uma segunda cópia das músicas: até o passo 5, elas ficam nos dois apps.
2. Instale o `trilha-2.1.apk` (abaixo). Ele entra ao lado do antigo, que continua funcionando. Os dois têm o mesmo nome, e o ícone diz qual é qual: no novo, a onda é coral num fundo escuro; no antigo, branca no coral. Se o seu celular pinta todos os ícones de uma cor só, o novo é o que abre com as músicas de exemplo e, depois, o que mostra o símbolo da Trilha, e não o do Chrome, quando toca.
3. No computador, **Ajustes → Seus aparelhos → Conectar outro aparelho** mostra o código. No app novo, **Ajustes → Seus aparelhos → Ler código**. Leia por dentro do app novo: pela câmera do celular, o link pode abrir a Trilha antiga.
4. Deixe os dois abertos, no mesmo Wi-Fi, até as músicas passarem. Curtidas, playlists, contagens, as curvas do equalizador e a Retrospectiva vêm junto.
5. Com tudo no app novo, abra a Trilha **antiga** (a do símbolo do Chrome) uma última vez, com a do computador aberta, por um minuto: as últimas curtidas e escutas dela passam. Depois libere o espaço das músicas repetidas: nela mesma, **Ajustes → Limpar biblioteca**. Isso apaga só a cópia dela e a desconecta; o computador e o app novo não perdem nada. Depois, pode desinstalar a antiga: é a que ficou sem as suas músicas. Abra antes para ter certeza.

**Do 2.0 para o 2.1:** quem já usa o 2.0 não precisa trocar: o equalizador funciona nele, porque vem com o site. O 2.1 só acrescenta o botão **Compartilhar** das curvas, que abre a lista de apps do Android. Ele entra por cima do 2.0, sem desinstalar nada e sem perder as músicas.

**Sobre o `trilha.apk`**

- Tem **as mesmas músicas** da Trilha que você já usa no Chrome do celular: ele e o app instalado pelo Chrome dividem a biblioteca.
- Precisa do **Chrome** no celular, que vem em quase todo Android. Sem ele, o app avisa "App indisponível".
- Tem atalhos no ícone (tocar e segurar): Retrospectiva, Buscar e Curtidas. O app também mostra um quarto, **Site Settings** (em inglês: vem da biblioteca do Google), que abre no Chrome as permissões e os dados do site. **Não apague os dados do site ali:** isso apaga a biblioteca.

**O APK 1.0 não abria:** ele fechava ao abrir, sem mostrar nada (faltava uma tela no app). O 1.0.1 corrige. Para trocar, instale o 1.0.1 por cima do 1.0, como na primeira vez, sem desinstalar nada. As músicas ficam no Chrome e continuam lá.

**Instalar**

1. Passe o `.apk` para o celular: pelo WhatsApp (mandando para você mesmo), pelo Google Drive, por e-mail ou por cabo USB.
2. Toque no arquivo. Na primeira vez, o Android pede para deixar aquele app (Arquivos, Drive, WhatsApp...) instalar apps. Toque em **Configurações**, ative **Permitir desta fonte** e volte.
3. Toque em **Instalar**. Se o Play Protect disser que não conhece o app, escolha instalar mesmo assim (o texto muda de um celular para outro).
4. Abra a **Trilha** pelo ícone novo. Se for o `trilha.apk` e o app do Chrome também estiver instalado, os dois ícones abrem a mesma Trilha, com as mesmas músicas. Só uma delas funciona por vez: veja [Uma Trilha por vez em cada aparelho](#uma-trilha-por-vez-em-cada-aparelho).

**Sem barra de endereço** (só o `trilha.apk`; o 2.1 não tem barra)**:** o site confirma que o app é dele pelo arquivo `https://halgazark.github.io/.well-known/assetlinks.json`, do repositório [Halgazark.github.io](https://github.com/Halgazark/Halgazark.github.io). Com isso, o Chrome abre o app em tela cheia. Se algum dia aparecer uma barra com o endereço em cima, a confirmação falhou. Os motivos possíveis:

- o arquivo saiu do ar;
- o APK foi assinado com outra chave;
- o Chrome ainda não conferiu de novo. Neste caso, feche o app, tirando-o da lista de apps recentes, e abra de novo.

Detalhes em [`android/LEIA-ME.md`](android/LEIA-ME.md).

**Instalar APK sem cadastro:** desde 30 de setembro de 2026, no Brasil, o Google exige desenvolvedor verificado para os apps instalados pelas lojas participantes, como a Google Play, a Galaxy Store e a Xiaomi GetApps ([Android Developers](https://developer.android.com/developer-verification)). Em dezembro de 2026, um APK feito pela própria pessoa instalou sem cadastro num Android no Brasil. Se o Android barrar a instalação, o Google descreve dois caminhos para os apps de quem não se cadastrou ([blog do Android](https://android-developers.googleblog.com/2026/06/android-developer-verification.html)):

- o "fluxo avançado": nas configurações, libera a instalação de apps de desenvolvedores não verificados, por 7 dias ou para sempre, depois de uma espera de 24 horas na primeira vez ([Android Authority](https://www.androidauthority.com/how-to-bypass-android-developer-verification-sideloading-rules-3718002/));
- a instalação pelo cabo, com o `adb install trilha.apk`, que não passa por essa espera.

O Google planeja estender a verificação para o mundo todo em 2027.

**Atualizar o APK:** quase nunca é preciso. Para instalar uma versão nova do mesmo app, abra o arquivo como na primeira vez: ele entra por cima do antigo, sem desinstalar nada. Um APK novo precisa ser assinado com a mesma chave (`trilha.jks`), senão o Android não o instala por cima do antigo. A chave e a senha ficam fora do repositório. Como gerar: [`android/LEIA-ME.md`](android/LEIA-ME.md).

**Para um amigo testar**

- **No Android:** mande o `trilha-2.1.apk` ou o `trilha.apk` (instalação acima). Também serve o endereço do site, para instalar pelo Chrome (**⋮ → Instalar app**).
- **No computador (Windows):** mande o endereço [halgazark.github.io/spotify-pessoal-minimalista](https://halgazark.github.io/spotify-pessoal-minimalista/). Ele abre no Edge ou no Chrome e clica no ícone de instalar da barra de endereço. A Trilha entra no menu Iniciar como um app.
- **A Trilha dele começa vazia**, só com os álbuns de exemplo. As músicas, as curtidas e o histórico dele ficam nos aparelhos dele, e os seus nos seus. Para o celular e o computador dele terem as mesmas músicas, ele conecta os dois em **Ajustes → Seus aparelhos**, como você fez.
- **No iPhone,** o APK não serve. Pelo Safari, **Compartilhar → Adicionar à Tela de Início** instala o app da web, com os cuidados da seção anterior.

### Adicionar músicas

Use o botão **Adicionar** (pasta ou arquivos) ou arraste arquivos e pastas para a janela. A Trilha guarda o áudio de um de três jeitos, escolhidos sozinhos:

| Modo | Quando | O que acontece |
| --- | --- | --- |
| **Pasta vinculada** | Chrome ou Edge, com a Trilha aberta como página principal (arquivo local ou servidor) | O app guarda só o "endereço" da pasta e lê os arquivos onde estão. Não ocupa espaço. O navegador pede para confirmar o acesso a cada sessão. Em Ajustes dá para "Ler de novo" (pega músicas novas e tira as apagadas; se sumirem muitas de uma vez, pergunta antes) ou desvincular. |
| **Cópia na Trilha** | Demais casos (inclusive dentro de um artefato) | Os arquivos são copiados para o IndexedDB e ficam disponíveis sempre, mesmo sem a pasta. |
| **Só nesta sessão** | Quando não cabe no espaço livre ou a pessoa escolhe | Nada é copiado. Na próxima visita as músicas aparecem como indisponíveis até a pasta ser adicionada de novo. Curtidas, playlists e contagens continuam guardadas. |

Se a importação passar de 2 GB, ou do espaço livre, o app pergunta qual modo usar.

### Qualidade do som

A Trilha não tira qualidade de nada. Ela guarda o arquivo como ele é, byte por byte (também quando passa do computador para o celular), e o entrega ao tocador do próprio aparelho, sem conversão no caminho. A única coisa que muda o som é o [equalizador](#equalizador), se você usar um.

- **Volume:** o que muda o som é só o volume. No computador, com o volume da Trilha em 100%, sai o som do arquivo; abaixo disso, ela abaixa. Até a 1.7, o volume começava em 80%, que tirava 3,9 dB; a 1.7.1 começa em 100%, e quem nunca tinha mexido nele passa para 100% sozinho, com um aviso. No celular, quem manda é o botão de volume do aparelho, e a Trilha toca sempre a 100%.
- **Com o equalizador:** a música com curva muda como a curva manda, e fica um pouco mais baixa, para não distorcer. Uma música sem curva, ou com a curva plana, sai igual à do arquivo, número por número. A única diferença é que, com alguma curva em uso, tudo passa pelo tocador da página, que trabalha na taxa da placa de som, como em qualquer site.
- **Normalizar volume** (Ajustes → Reprodução) começa desligado. Ligado, ele abaixa as músicas gravadas mais alto, pelas tags ReplayGain dos arquivos.
- **O que foi medido** (na 1.7.1, no Chromium, gravando o que sai da placa de som): um FLAC de 24 bits e 48 kHz sai idêntico; um de 16 bits e 44,1 kHz, numa placa de 44,1 kHz, com uma diferença menor que um degrau de 16 bits. Os detalhes estão no `AGENTS.md`, seção "Versão 1.7.1".
- **O que fica fora do alcance da Trilha:** a taxa da placa de som (em 48 kHz, o navegador converte as músicas de 44,1 kHz, como faz com qualquer site), os efeitos de som do sistema ou do celular e o Bluetooth, que comprime o áudio de novo. Para ouvir um FLAC por inteiro, use fone com fio ou uma caixa ligada por cabo.

### Montar playlists

**Nova playlist** (na barra lateral, em **Playlists** ou pela tecla **N**) abre a tela de montar. Ela também abre dentro do Fluxo.

- **De onde tirar:** as abas Sugestões, Recentes, Novas, Curtidas, Álbuns e Artistas, ou a busca. O **+** põe a música na playlist; num álbum ou artista, põe todas. Tocar nele de novo tira.
- **Sugestões:** saem da sua própria biblioteca, sem internet: músicas dos mesmos artistas, gêneros e épocas das que já estão lá, as que você costuma ouvir junto com elas e o que combina com o nome da playlist ("Anos 90", "Samba"). Elas mudam conforme você escolhe.
- **Ouvir antes:** tocar na capa (ou, no computador, clicar nela) toca um trecho. A música que estava tocando pausa e volta depois.
- **Ordem:** arraste a música pela alça, com o mouse ou o dedo, ou use Alt + ↑ ↓.
- **Desfazer:** cada passo tem volta. Tudo é salvo na hora; fechar sem escolher nada não cria uma playlist vazia.

Para mudar uma playlist que já existe, abra-a e use **Adicionar músicas** ou o lápis (**Editar playlist**: nome, ordem e o que sai). Embaixo dela há sugestões, com um **+** ao lado de cada uma.

Outros jeitos de pôr músicas numa playlist:

- **Várias de uma vez:** no computador, Ctrl ou Shift + clique; no celular, **Selecionar**, no menu **⋯** de uma música. A barra que aparece tem **Adicionar à playlist**.
- **Arrastar** (computador): leve uma música, as selecionadas, um álbum ou um artista até uma playlist da barra lateral, até **Nova playlist** ou até a fila.
- **A música que está tocando:** o **+** ao lado do coração, no player e no Fluxo, ou a tecla **A**.
- **A fila:** com ela aberta, **Salvar como playlist**.

No menu **Adicionar à playlist**, um ✓ marca as que já têm a música; escolher uma delas tira de lá. O menu **⋯** de uma playlist também embaralha, duplica e ordena.

### Clássica ou Fluxo

A Trilha tem duas interfaces para ouvir, e dá para trocar a qualquer hora:

- **Clássica:** a barra lateral com a sua coleção, as telas da biblioteca e o player embaixo.
- **Fluxo:** tela cheia, para deixar tocando.
  - O fundo é um campo de cor tirado da capa, que se move devagar e acompanha o volume da música.
  - A barra de progresso é a onda da própria música: clique ou arraste em qualquer ponto, ou use as setas com ela selecionada.
  - Arraste a capa para o lado, com o mouse ou o dedo, para trocar de música: a próxima já aparece por baixo.
  - Com letra sincronizada, a linha cantada vira o destaque. O botão "Letra" esconde a letra; tocar nela abre a letra inteira, e tocar num verso leva a música até ele. Enquanto você lê, a tela não apaga.
  - Embaixo, as abas A seguir, Mix do dia, Recentes, Álbuns, Artistas, Playlists, Curtidas e Buscar tocam sem sair do Fluxo. O **⌃** no canto (no celular, puxar para cima) abre a lista toda; ali, tocar num álbum, artista ou playlist mostra as músicas dele. O botão direito (ou a tecla de menu) num cartão abre o menu dele.
  - Sem ninguém mexer por alguns segundos, ficam só a capa, o título, a letra e a onda. Tocar na capa faz o mesmo na hora. No computador, **F** ocupa a tela inteira.

Para trocar, use **Ajustes → Interface**, a tecla **V**, o botão de onda no player (no celular, no Tocando agora) ou o botão **Clássica** no canto do Fluxo. A escolha vale também para as próximas vezes que você abrir o app. **Esc** (no Android, o Voltar) fecha uma coisa por vez: a letra inteira, o álbum aberto, a lista e, por último, o Fluxo, sem mudar a escolha. "Mostrar tudo" e Ajustes levam à Clássica.

A onda é lida do próprio arquivo, só da música que está tocando e só com o Fluxo aberto. Até ela ficar pronta aparece uma ondulação regular, que não finge ser a música. A ondulação também fica quando o arquivo é grande demais para ler rápido: músicas de mais de 12 minutos (6 no celular).

### Equalizador

Cada música com o som que combina com ela, sem mexer em nada enquanto ouve. Você cria as curvas (ou cola as que já tem), diz em quais músicas ou artistas cada uma toca, e a Trilha troca sozinha a cada música. Uma música sem curva toca como está no arquivo.

**Onde fica:** no computador, **Equalizador**, na barra lateral, ou o botão de três controles do player. No celular, **Ajustes → Equalizador**. Com uma música tocando, a etiqueta com o nome da curva, em "Tocando agora" e no Fluxo, abre a curva dela. No menu **⋯** de uma música ou de um artista, **Equalização…**.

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

**Criar e ajustar:** o editor tem um controle para cada faixa, com **−** e **+** (segure para repetir). O som muda na hora na música que está tocando, e nada fica salvo até você tocar em **Salvar**.

**Intensidade:** suaviza ou exagera todas as curvas de uma vez, só neste aparelho. **E** liga e desliga o equalizador, para comparar.

**Voltar atrás:** depois de cada mudança aparece **Desfazer**, e a Trilha guarda as 10 últimas versões em **Arquivo → Restaurar cópia anterior**. Excluir sempre pergunta antes.

**Levar para outro lugar:** em **Arquivo**, **Copiar**, **Compartilhar** (onde o aparelho oferece) e **Salvar arquivo** dão o texto inteiro, no mesmo formato. Entre os [aparelhos conectados](#celular-e-computador-com-as-mesmas-músicas), as curvas passam sozinhas, e o backup também as leva.

### Letras da internet

A Trilha mostra a letra que vem no arquivo ou num `.lrc` com o mesmo nome, na mesma pasta. Desde a 1.9, ela também pode buscar as que faltam no [LRCLIB](https://lrclib.net), um acervo aberto e gratuito de letras com os tempos de cada verso.

- **Ligar:** abra **Tocando agora → Letra** numa música sem letra e escolha **Buscar letras na internet**, ou ligue em **Ajustes → Letras**. No Fluxo, é o botão **Letra**. Começa desligado.
- **O que acontece:** a Trilha procura primeiro a letra da música que está tocando e depois passa pela coleção inteira, uma música por vez, sem atrapalhar o que você ouve. **Ajustes → Letras** mostra quantas já têm letra.
- **O que sai do aparelho:** só o nome da música, o do artista e a duração. Nenhum arquivo, nenhuma conta.
- **Sem internet:** a letra achada fica guardada no aparelho e aparece sempre.
- **Como confere:** o título e o artista têm de ser os mesmos, na mesma versão (ao vivo, acústica, remix...). A letra só acompanha a música quando a duração também bate, com até 3 segundos de diferença; com outra duração, entra só o texto. O que não achou é procurado de novo depois de 30 dias, ou na hora em **Procurar de novo**.
- **Trocar:** **Trocar**, embaixo da letra, ou **Trocar letra…**, no menu ⋯ da música que está tocando, mostra outras letras (com a duração de cada uma), abre um arquivo `.lrc` do aparelho, volta para a letra do arquivo ou tira a letra. A sua escolha não é trocada pela busca.
- **O que já existe fica:** uma letra com os tempos que veio no arquivo nunca é trocada sozinha. A que veio só com o texto dá lugar a uma que acompanha, e o texto do arquivo continua guardado, para voltar quando quiser.
- **Com o celular conectado:** as músicas novas chegam nele já com a letra. As que ele já tinha, ele mesmo busca. Uma letra trocada à mão num aparelho não muda no outro.
- **Dentro do Claude** (aberta como artefato), o navegador bloqueia a busca: ficam as letras dos arquivos e a opção de abrir um `.lrc`.

### Fotos e capas da internet

Sem foto, cada artista aparece com a capa de um álbum dele. A Trilha pode buscar no Deezer fotos para os artistas e capas para os álbuns que não têm capa nos arquivos:

- **Ligar:** pelo aviso da tela Artistas ("Buscar fotos") ou em **Ajustes → Fotos e capas**. Começa desligado.
- **O que sai do aparelho:** só os nomes de artistas, álbuns e músicas usados na busca. Nenhum arquivo, nenhum áudio, nenhuma conta.
- **Como confere:** para cada artista, a Trilha procura no Deezer uma música ou um álbum dele com o mesmo nome de artista. O nome sozinho só vale quando há um único artista com ele, de pelo menos 4 letras. Para um álbum, título e artista têm de bater; se vários álbuns do artista tiverem título parecido, vale o que tem uma música sua. O que não achou é procurado de novo depois de 30 dias, ou na hora em **Procurar de novo**.
- **Trocar:** no menu de um artista ou de um álbum (botão ⋯ ou botão direito), **Trocar foto…** ou **Trocar capa…** mostra outras opções da busca, aceita uma imagem do aparelho e tem a volta ao padrão. A sua escolha vale mais que a busca automática e continua valendo com a busca desligada.
- **O que já existe fica:** a busca nunca troca a capa que veio no arquivo nem uma imagem que você escolheu, nem neste aparelho nem no outro. Até a 1.6.2, havia dois defeitos nisso entre aparelhos conectados: uma foto achada pela busca podia tomar o lugar de uma escolhida à mão no outro, e capas dos arquivos podiam sumir de um aparelho que recebia músicas. A 1.7 corrige os dois, e as capas que sumiram voltam sozinhas quando os dois aparelhos se conectam com ela.
- **Sem internet:** as imagens da internet que aparecem na tela (as que você escolheu e as que a busca achou) são baixadas e guardadas no aparelho. Depois disso, aparecem sem internet. Até a cópia ficar pronta, a imagem vem da internet; sem conexão, a tela volta para a capa dos arquivos.
- **Dentro do Claude** (aberta como artefato), o navegador bloqueia imagens de fora: a busca some, e fica a troca por uma imagem do aparelho.

A FAQ de desenvolvedores do Deezer diz que as imagens não podem ser guardadas: "No, images are not allowed to be stored for legal reasons" ([Deezer FAQs For Developers](https://support.deezer.com/hc/en-gb/articles/360011538897-Deezer-FAQs-For-Developers)). A Trilha guarda uma cópia mesmo assim porque é um app pessoal e o dono pediu, para usar sem internet. Se for usar a Trilha de outro jeito, reveja essa decisão (`docs/ARQUITETURA.md`, seção 14).

### Celular e computador com as mesmas músicas

Conectados, o celular e o computador têm as mesmas músicas e as mesmas curtidas, playlists, contagens de plays, tocadas recentemente, Retrospectiva e curvas do equalizador, como num serviço de streaming. Feito para o Android, com o Chrome (os testes usam um Android simulado no Chromium); no iPhone deve funcionar pelo Safari, mas não foi testado.

**Antes:** abra a Trilha pelo site nos dois aparelhos, [halgazark.github.io/spotify-pessoal-minimalista](https://halgazark.github.io/spotify-pessoal-minimalista/) (ou pelo app instalado desse endereço). No computador, as músicas precisam estar na Trilha desse endereço: se você usava a Trilha pelo arquivo `index.html` ou dentro do Claude, adicione a pasta de novo pelo site (e, para levar curtidas e histórico, use o backup).

**Conectar (uma vez só):**

1. No computador, vá em **Ajustes → Seus aparelhos → Conectar um celular**. Aparece um QR code.
2. No celular, abra a Trilha (o app ou o site) em **Ajustes → Seus aparelhos** e toque em **Ler código**. Na primeira vez, o Chrome pede a câmera: toque em **Permitir**. Aponte para o código, e os dois se conectam. Ler pela Trilha, e não pela câmera do celular, também ajuda a conexão direta (veja "Se conectou, mas as músicas não passam", abaixo). Sem câmera, **Colar o link** aceita o link que o computador copia em **Copiar link**.
   - Ainda sem a Trilha no celular? Aponte a câmera do celular para o código e toque no link que aparecer. A Trilha abre no Chrome e pergunta **Conectar aparelhos?**: toque em **Conectar**.
3. O celular pergunta **Quais músicas trazer?**: todas, ou só as curtidas e as das playlists. Ele mostra quantas são, o tamanho e o espaço livre.
4. No Android 17 ou mais novo, a Trilha avisa que falta uma permissão: toque em **Permitir** e aceite os avisos do Chrome e do Android. Sem ela, as músicas não passam (veja abaixo).
5. Deixe a Trilha aberta e na frente nos dois enquanto as músicas passam, de preferência no mesmo Wi-Fi. O andamento aparece no canto da tela (em Ajustes, no cartão do aparelho), e a tela do celular fica acesa enquanto recebe. **Parar**, ao lado dele, interrompe o envio.
6. Depois, instale o app no celular (**⋮ → Instalar app**): no Android, o app instalado e a aba do Chrome no mesmo endereço dividem as músicas.

**No dia a dia:**

- Curtidas, playlists, escutas, as curvas do equalizador (os dois aparelhos na 1.8) e as fotos e capas que você escolher passam sozinhas, nos dois sentidos: em segundos com os dois abertos, ou guardadas (cifradas) até o outro abrir a Trilha.
- Músicas novas no computador vêm para o celular na próxima vez que os dois estiverem abertos ao mesmo tempo. As que não couberem no espaço livre ficam de fora, com aviso. No 4G ou 5G as músicas esperam um Wi-Fi; o resto passa.
- Apagar uma música no computador apaga a cópia do celular. Apagar a cópia no celular não mexe no computador, e ela não volta sozinha: **Receber de novo**, em Ajustes, traz de volta.
- **Apagar histórico de escuta** num deles apaga nos dois.
- Em **Ajustes → Seus aparelhos**: o estado de cada aparelho ("Aberto agora", "Visto há 5 min", "Recebendo 8 de 21 músicas"), **Trazer músicas de lá** (todas, curtidas e playlists ou nenhuma), **Sincronizar agora** (compara tudo e continua um envio parado) e **Desconectar** (os dois param de se acertar; as músicas que já passaram ficam).
- Também funciona entre dois computadores, ou com um tablet: **Conectar outro aparelho**.

**Se conectou, mas as músicas não passam:**

Conectar (o QR code) e passar as músicas usam caminhos diferentes. Curtidas, playlists e escutas vão pelos servidores de conexão, cifradas; as músicas vão direto de um aparelho para o outro, e é essa conexão direta que às vezes não abre. Desde a 1.7, com a Trilha aberta e na frente nos dois, ela tenta de novo sozinha: depois de 5, 15, 30 e 60 segundos e, daí em diante, a cada 2 minutos. Enquanto não dá, **Ajustes → Seus aparelhos** diz por quê, nos dois aparelhos:

- **"Falta uma permissão: sem ela, o Android não deixa o Chrome falar com o computador"** (Android 17 ou mais novo; desde a 1.6.2): toque em **Permitir no Android** e aceite os avisos. Podem ser dois ou três seguidos, do Chrome e do Android. As músicas vêm em seguida. Desde o Android 17, um app só fala com os outros aparelhos do mesmo Wi-Fi com a permissão **Dispositivos por perto**. A Trilha roda no Chrome, então é o **Chrome**, e não a Trilha, que precisa dela. (O `trilha-2.0.apk` não precisa: ele fala com a rede por conta própria.)
  - **Recusou, ou o aviso não aparece?** No celular, abra **Configurações → Apps → Chrome → Permissões → Dispositivos por perto**, escolha **Permitir** e volte para a Trilha.
  - **Já estava permitida?** Negue, permita de novo e reabra a Trilha. Há relatos em que só isso resolveu.
  - **No computador**, a mensagem é "Falta uma permissão no Celular Android": o botão fica no celular.
- **"O Wi-Fi não deixou os dois aparelhos se acharem"**: um caso comum, mesmo com os dois no mesmo Wi-Fi. Toque em **Permitir a câmera** no celular e depois em **Permitir** no aviso do Chrome; a Trilha tenta de novo sozinha. O que acontece: para proteger a sua privacidade, o Chrome esconde o endereço do aparelho no Wi-Fi (algo como 192.168.0.12) atrás de um nome que só funciona se o roteador repassar um tipo de mensagem entre os aparelhos (multicast), e muitos roteadores não repassam. Com a permissão da câmera, o Chrome passa a usar o endereço de verdade (ele faz isso com qualquer site que tenha a câmera ou o microfone), e o outro aparelho acha o celular. A câmera só liga para ler códigos, e nada é gravado. Se você tocou em **Ler código** para conectar e permitiu a câmera, isso já está feito. Negou a câmera antes? Libere no Chrome, em **⋮ → Configurações → Configurações do site → Câmera**, e toque em **Sincronizar agora**.
- **"Os dois parecem estar em redes diferentes"**: um está no 4G ou 5G, ou em outro Wi-Fi. Ponha os dois no mesmo Wi-Fi e toque em **Sincronizar agora**.
- **"O Celular Android não respondeu pelo Wi-Fi"** (ou o computador): confira se os dois estão no mesmo Wi-Fi, com o mesmo nome. Se a tela oferecer **Permitir a câmera** (num computador sem câmera, **Permitir o microfone**), aceite: só com essa permissão o navegador mostra o endereço daquele aparelho na rede, e os dois ganham outro caminho para se achar. É o que resolve quando cada um está num roteador da casa, por exemplo o computador no cabo do modem da operadora e o celular no Wi-Fi de um segundo roteador (conferido num laboratório, com Linux; no Windows, o firewall ainda pode atrapalhar). Nada é filmado nem gravado. Se não resolver, a rede separa os aparelhos de propósito: redes de visitantes, de hotel e de algumas empresas, e roteadores com o "isolamento de clientes" (às vezes chamado de "AP isolation") ligado, fazem isso. Uma VPN ligada num dos dois também separa. Use a rede principal, com os dois no mesmo roteador e sem VPN, ou desligue o isolamento nas configurações do roteador. No Android 17 ou mais novo, confira também a permissão do item acima.
- **"Os dois aparelhos chegaram a se conectar, mas a conexão caiu antes de começar"** (desde a 1.6.1): a rede deixou os dois se acharem, mas a conexão caiu antes de as músicas começarem a passar, por exemplo porque a tela do celular apagou ou outro app ficou na frente. Deixe a Trilha aberta e na frente nos dois e toque em **Sincronizar agora**.
- **Copiar detalhes** copia um resumo do que aconteceu (a versão da Trilha nos dois, os tipos de endereço de cada lado, se a conexão chegou a abrir, o estado final, o tipo de rede, o sistema, a permissão do Android e as tentativas de cada lado, o navegador; nenhum endereço de verdade), para mandar a quem estiver ajudando, uma pessoa ou outra IA. O estado final "disconnected" sozinho não quer dizer que a conexão abriu: o Chrome diz isso também quando os dois nunca se acharam. Quem diz é a linha "chegou a conectar".
- As músicas só passam com os dois abertos. No Android, com a tela apagada ou com outro app na frente, o Chrome pode pausar a Trilha: deixe-a na frente até terminar.
- O link do QR code conecta um aparelho só e para de valer quando você fecha a janela do código. Enquanto ele está na tela, não o compartilhe.

**Passar as músicas sem a conexão direta:**

Se ela não abrir de jeito nenhum (num Wi-Fi que separa os aparelhos, por exemplo), leve os arquivos por outro caminho. O resto continua igual nos dois.

1. Copie as músicas do computador para o celular, pelo cabo USB ou pelo Google Drive.
2. No celular, abra a Trilha em **Biblioteca → Adicionar → Escolher arquivos…** e escolha as músicas. Para marcar todas, segure o dedo numa delas e procure **Selecionar tudo** no menu **⋮**. A Trilha guarda uma cópia.
3. Para levar também as curtidas, playlists, contagens e a Retrospectiva que já existem: no computador, **Ajustes → Exportar backup**; mande o arquivo para o celular e, nele, **Ajustes → Restaurar backup**.

A Trilha reconhece os arquivos iguais pelo nome e pelo tamanho: não troque o nome deles no caminho. Daí em diante, com os aparelhos conectados, curtidas, playlists e escutas novas passam sozinhas. Se a conexão direta abrir um dia, nada vem em dobro.

### Uma Trilha por vez em cada aparelho

Desde a 1.6.1, só uma Trilha funciona por vez em cada aparelho. Contam como duas:

- no celular, o `trilha.apk` e a Trilha aberta no Chrome (numa aba ou pelo app instalado pelo Chrome);
- no computador, a janela do app instalado e uma aba do navegador com o mesmo endereço.

Elas dividem as mesmas músicas, curtidas e histórico, e uma desfaria o que a outra muda. Para o outro aparelho, as duas são o mesmo aparelho: antes da 1.6.1, as duas respondiam ao mesmo convite, e a conexão direta caía antes de abrir. O `trilha-2.0.apk` tem as músicas dele e conta como outro aparelho: pode ficar aberto junto.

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
| `YUNG LIXO; Biffe; Hakuro` | três artistas: YUNG LIXO, Biffe e Hakuro |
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
| `Jean - Yebba/Yebba - Título.mp3` | Título | Yebba | Jean |
| `Jean - Yebba/Jean - Yebba/01 - Yebba - Título.mp3` | Título | Yebba | Jean |
| `Yebba/Jean - Yebba/03 Título.mp3` | Título | Yebba | Jean |

Numa pasta "X - Y", o artista é o lado que aparece nas tags do arquivo, no nome do arquivo ("Yebba - Título") ou na pasta de cima. Sem nenhuma dessas pistas, vale "Artista - Álbum". Uma pasta repetida dentro dela mesma, como sai ao extrair um `.zip` numa pasta de mesmo nome, conta uma vez. Pastas de nome genérico ("Música", "Downloads", "Álbuns"...) não contam como artista nem como álbum.

As músicas lidas por versões anteriores à 1.3.1 se arrumam sozinhas ao abrir, sem ler os arquivos de novo: mudam só o título, o artista e o álbum que tinham vindo do caminho. O que veio das tags continua como está.

### Atalhos de teclado

| Tecla | Ação |
| --- | --- |
| Espaço | Tocar ou pausar |
| ← → | Voltar ou avançar 5 segundos |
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
| F | Tocando agora em tela cheia (no Fluxo, ocupar a tela inteira) |
| V | Trocar entre a interface Clássica e o Fluxo |
| / ou Ctrl + K | Buscar |
| Alt + ← → | Voltar ou avançar entre telas |
| ↑ ↓ e Enter | Escolher e tocar numa lista |
| Ctrl ou Shift + clique | Selecionar várias músicas |
| Shift + ↑ ↓ ou Ctrl + A | Selecionar várias (ou todas) numa lista |
| Shift + F10 | Menu da música em foco, ou das selecionadas |
| Alt + ↑ ↓ | Mudar a ordem numa playlist (Delete tira dela) |
| Esc | Fechar o que está por cima: menus, painéis, a letra, a tela cheia e o Fluxo |
| ? | Ver todos os atalhos |

No Fluxo e na tela cheia, Q vai para a aba "A seguir". No Fluxo, ← → andam entre as abas e entre os cartões, ↓ e ↑ passam das abas para os cartões e de volta (↓ num álbum abre as músicas dele), e na onda ← → voltam ou avançam 5 segundos (Page Up e Page Down, 30).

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
- **Fotos e capas** (opcional, começa desligado): com a busca ligada, a Trilha manda ao Deezer só nomes (artista, álbum, título de música) e baixa as imagens que aparecem na tela. Os pedidos saem de uma moldura isolada (um `iframe` com `sandbox`), sem acesso à biblioteca, e só entram endereços de imagem do próprio Deezer. As cópias ficam no mesmo banco das capas.
- **Letras** (opcional, começa desligado): com a busca ligada, a Trilha manda ao LRCLIB o nome da música, o do artista e a duração, e recebe a letra. O pedido vai sem cookies e sem nada que identifique você ou o app; o servidor vê o endereço IP e o endereço do site, como em qualquer site. Sem ligar, só saem os pedidos que você mesmo fizer em "Buscar letra…" ou "Trocar letra…". As letras ficam no banco do aparelho.
- **Aparelhos conectados** (só liga quando você conecta um aparelho):
  - as músicas vão direto de um aparelho para o outro (WebRTC, que o navegador sempre cifra) e não passam por servidor nenhum;
  - para os dois se acharem, e para guardar as mudanças enquanto um deles está fechado, a Trilha usa servidores públicos e gratuitos da rede Nostr (`relay.damus.io`, `nos.lol`, `relay.primal.net` e `nostr.mom`). O que vai para lá é cifrado (AES-GCM) com uma chave que só os seus aparelhos têm: os servidores veem uma chave pública aleatória, a hora e o tamanho dos recados e o endereço IP, nunca nomes de músicas, playlists ou aparelhos;
  - para achar o caminho da conexão direta, o navegador consulta servidores STUN do Google e da Cloudflare, que veem o endereço IP, como em qualquer chamada de vídeo pelo navegador;
  - a câmera, só se você permitir, liga na janela **Ler código**, para ler o QR code, e, por um instante, em **Permitir a câmera** (ou o microfone, em **Permitir o microfone**); nada é gravado nem enviado. Com essa permissão, o navegador deixa a Trilha mandar ao outro aparelho o endereço deste no Wi-Fi (por exemplo, 192.168.0.12), dentro do convite cifrado da conexão direta;
  - no Android 17 ou mais novo, a Trilha confere se o sistema deixa o navegador falar com a rede do Wi-Fi: tenta abrir uma conexão com alguns endereços vazios da rede de casa. Nenhum dado vai junto, e isso não sai para a internet.
- O app instalado guarda uma cópia dos **arquivos do próprio app** (código, fonte e ícones) para abrir sem internet. As músicas não passam por essa cópia.
- **Com o disco quase cheio** (menos de 2 GB livres), o navegador pode apagar os dados dos sites que não pediram proteção. A Trilha pede a cada abertura, e o Chrome e o Edge aceitam quando ela está instalada como app; o `trilha-2.1.apk` protege a biblioteca dele sozinho, no Android 14 ou mais novo. **Ajustes → Sua biblioteca** diz se ela está protegida.
- Em **Ajustes** você vê o espaço usado e pode exportar um backup, restaurar um backup, desvincular pastas, apagar só o histórico de escuta (o diário da Retrospectiva) ou limpar tudo.
- A Retrospectiva é calculada aqui mesmo, a partir de um diário de escuta guardado no navegador: música, momento e quanto tempo foi ouvido. Nada sai dos seus aparelhos.
- O backup em JSON não leva o áudio. Ao restaurar, as músicas são reconhecidas pelo id, pelo caminho e tamanho do arquivo ou, em outro aparelho, pelo nome e tamanho.
- Títulos e nomes vindos dos arquivos são sempre tratados como texto (escapados). Um título como `<script>` aparece escrito, sem executar.

## Estrutura do projeto

```
README.md           este arquivo
AGENTS.md           guia para IAs: regras, mapa dos arquivos, modelo de dados, eventos, receitas
index.html          casca estática: barra lateral, topo, área principal, fila, player, tela "tocando agora", Fluxo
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
js/artwork.js       fotos e capas pela internet (V.art): busca no Deezer, escolha, cópia no aparelho
js/letras.js        letras pela internet (V.letras): busca no LRCLIB, escolha, o painel sem letra
js/retro.js         Retrospectiva (V.retro): diário de escuta, períodos e as contas do resumo
js/qr.js            gerador de QR code (V.qr), código próprio, sem dependências
js/nostr.js         cliente mínimo da rede Nostr (V.nostr): chaves e assinaturas BIP-340, eventos, relays
js/rede.js          permissão de rede local do Android 17 (V.rede): descobre se falta e pede
js/sync.js          aparelhos conectados (V.sync): pareamento, recados cifrados, conexão direta, junção
js/player.js        player (V.player): um <audio>, contexto, fila, modos, Media Session, estado salvo
js/curvas.js        equalizador (V.curvas): o formato de texto, as regras e as contas, sem tela e sem som
js/som.js           equalizador (V.som): o caminho do som (10 filtros, ganho de entrada, limitador)
js/equalizador.js   equalizador (V.eq): a curva de cada música, o que fica gravado, as cópias anteriores
js/demo.js          álbuns de exemplo (V.demo): capas em canvas e áudio sintetizado
js/ui.js            peças de interface (V.ui): navegação, lista virtual, menus, diálogos, barra, fila
js/views.js         as telas (V.views): início, busca, álbuns, artista, playlists, Retrospectiva, ajustes...
js/montar.js        a tela de montar uma playlist (V.montar) e as sugestões embaixo de cada uma
js/fluxo.js         a interface Fluxo (V.fluxo): campo de cor, capa, onda da música, letra, descanso
js/rio.js           o rio do Fluxo: o que ouvir em seguida, em abas, e os álbuns abertos dentro dele
js/platform.js      integração opcional com a plataforma de artefatos do Claude (V.plat)
js/pwa.js           app instalável (V.pwa): registra o sw.js, botão "Instalar", "Abrir com" e atalhos do ícone
js/aparelhos.js     telas dos aparelhos conectados (V.devices): Ajustes → Seus aparelhos, QR code, avisos
js/copias.js        uma Trilha por vez em cada aparelho (V.copia): a trava entre as cópias abertas
js/equalizador-tela.js  as telas do equalizador (V.eqTela): página, janela de uma música, editor, colar
js/app.js           inicialização, cliques, atalhos de teclado, arrastar e soltar
android/            os dois apps para Android (APK): app/ abre o site pelo Chrome, player/ toca a música ele mesmo;
                    como gerar, testar e assinar em android/LEIA-ME.md
tests/              testes (veja abaixo)
tools/empacotar.py  gera o pacote para compartilhar (veja "Compartilhar com outra IA")
tools/icones.mjs    gera os ícones de icons/ a partir de um desenho só (precisa do Playwright)
docs/               ARQUITETURA.md (como funciona), DESIGN.md (visual e texto), REFERENCIAS.md (pesquisa)
dist/               pacote gerado pelo tools/empacotar.py (não edite; fica fora do git)
```

## Testes

```bash
node tests/library.test.mjs
```

```bash
node tests/retro.test.mjs
```

```bash
node tests/artwork.test.mjs
```

```bash
node tests/letras.test.mjs
```

```bash
node tests/fluxo.test.mjs
```

```bash
node tests/qr.test.mjs
```

```bash
node tests/sync.test.mjs
```

```bash
node tests/permissao.test.mjs
```

```bash
node tests/curvas.test.mjs
```

O primeiro confere funções puras da biblioteca: leitura do caminho (inclusive as pastas "Álbum - Artista"), LRC, qualidade, agrupamento de álbuns, separação de artistas, coletâneas, uma biblioteca enorme sem tags, a correção das músicas lidas antes da 1.3.1, as sugestões e as mudanças de ordem numa playlist e a limpeza das capas (127 verificações). O segundo confere a Retrospectiva: diário de escuta, períodos, as contas do resumo, backup (inclusive os feitos com os nomes antigos e o restaurado em outro aparelho) e as corridas entre carregar, apagar e ouvir (62 verificações). O terceiro confere a busca de fotos e capas com respostas do Deezer simuladas: como ele confere o artista e o álbum, a fila de pedidos, as escolhas, as cópias no aparelho e o backup (86 verificações). O quarto confere a busca de letras com um LRCLIB de mentira: como compara título, versão, artista e duração, o que pede, os erros e o que fica guardado (123 verificações). O quinto confere as contas do Fluxo: a onda tirada do áudio, a ondulação regular, a linha da letra no tempo certo e as cores do fundo (42 verificações). O sexto confere o gerador de QR code contra códigos de referência (32 verificações). O sétimo simula dois aparelhos e confere a sincronização: cifra e chaves, as assinaturas contra os vetores oficiais do BIP-340, as operações, a primeira conexão, os recados, a junção do estado completo, o repasse com três aparelhos, desconectar e conectar de novo, qual imagem vale entre dois aparelhos, as curvas do equalizador e as letras (134 verificações). O oitavo confere a permissão de rede local do Android 17: como a Trilha descobre que ela falta e como a pede (51 verificações, uns 7 s). O nono confere o texto do equalizador: ler, escrever, colar, excluir, escolher a regra de cada música, os nomes esquisitos e a junção entre aparelhos (204 verificações). Precisam só do Node 18+ (o do QR code, do Node 20+).

```bash
python3 tests/make_fixtures.py /tmp/fixtures
```

```bash
node tests/tags.test.mjs /tmp/fixtures
```

O primeiro comando gera 21 arquivos de áudio de teste; o segundo confere o leitor de tags contra eles e contra arquivos montados no próprio teste (o campo `ARTISTS` e os acentos de tags que dizem uma codificação e usam outra; 206 verificações). Precisa de `ffmpeg`, `mutagen` e `pillow` (`pip install mutagen pillow`) e do Node 20 ou mais novo.

```bash
node tests/e2e.mjs /tmp/fixtures /tmp/capturas
```

Teste de ponta a ponta num Chromium de verdade (107 etapas): tocar, fila, curtidas, playlists, busca, letra, backup, importação dos arquivos de teste, recarregar no meio da música, pasta vinculada, Retrospectiva com um ano de escuta, celular, tema claro, tela média, teclado, as correções da revisão e os artistas separados (com o submenu "Ir para o artista" e a biblioteca antiga se arrumando ao abrir, inclusive uma música numa pasta "Álbum - Artista" repetida). Testa as fotos e capas com o Deezer simulado (ligar pelo aviso, trocar pelo menu, a cópia que aparece sem internet e depois de recarregar, a volta para a capa dos arquivos e a Trilha dentro de outra página) e o Fluxo (escolha em Ajustes, recarregar a página, a onda tirada do arquivo, letra, teclado, busca, fila, Esc, V, o botão Clássica, celular, uma tela baixa sem nada sobreposto e a fila aberta numa tela média, que o Fluxo e a tela cheia cobrem). Também testa o app instalável: o Chrome o considera instalável; ele abre sem internet (inclusive numa subpasta de um servidor que troca `/index.html` por `/`), pega a versão nova do servidor, recebe músicas pelo "Abrir com" e os atalhos do ícone, explica a instalação no iPhone, reconhece quando está aberto como app e não liga o service worker como arquivo local ou dentro de um iframe. Precisa do Playwright (`npm i -D playwright && npx playwright install chromium`). As capturas de tela vão para a segunda pasta.

```bash
node tests/playlists.mjs
```

```bash
node tests/fluxo.mjs
```

```bash
node tests/inicio.mjs
```

```bash
node tests/imagens.mjs /tmp/fixtures
```

```bash
node tests/letras.mjs
```

Os testes da 1.7 e o das letras (1.9), no computador e num celular Android emulado ao mesmo tempo (toques de verdade e o botão Voltar). O primeiro monta playlists de todos os jeitos (18 etapas). O segundo usa o Fluxo inteiro (23 etapas) e depois o abre em muitas formas de tela, à procura de algo sobreposto, cortado ou fora (8 etapas). O terceiro confere o Início: o que cada cartão diz, nenhuma capa cortada em nenhuma largura e a saudação que troca de um dia para o outro (14 etapas). O quarto conecta dois aparelhos com um Deezer de mentira, que dá imagens diferentes a cada um, e confere que a busca nunca troca uma imagem que já existia (11 etapas; com o código da 1.6.2, 4 delas falham). O quinto liga a busca de letras com um LRCLIB de mentira e confere o que sai do aparelho, a letra que acompanha a música, sem internet, a troca à mão, as falhas do serviço e o volume em "Tocando agora" (26 etapas).

```bash
node tests/navegar.mjs
```

As telas e o caminho entre elas, desde a 1.9.1 (17 etapas): cada tela com um título só, a seta de voltar do celular, a ordem das listas, a Biblioteca, o campo de busca, os menus, que não repetem o que já está à vista, a barra do player em todas as larguras e os cartões de gênero.

```bash
node tests/equalizador.mjs
```

O equalizador no computador e num celular Android emulado (31 etapas): colar as curvas e ver o resumo, a conta das curvas com nome e das próprias, a curva que troca junto com a música, o som que sai do app, medido de verdade, escolher para uma música ou para o artista, o editor (mouse, dedo e teclado), renomear, excluir, desfazer, as cópias anteriores, editar o arquivo, copiar, compartilhar e salvar, o backup e o que fica gravado.

```bash
node tests/situacoes.mjs
```

```bash
node tests/envio.mjs /tmp/fixtures
```

```bash
node tests/atualizacao.mjs
```

```bash
node tests/nativo.mjs
```

Os testes da 1.7.1 em diante. O primeiro cria situações ruins e confere cantos da interface (85 etapas): o banco de dados que demora, não abre ou apaga devagar, a pasta que volta vazia, o disco cheio, o volume, o foco do teclado, o dedo que rola por cima de um controle, o alto contraste do Windows, o celular deitado e, com uma biblioteca de nomes enormes, estranhos ou em outros alfabetos, todas as telas, menus e janelas em seis tamanhos, sem nada fora da tela, transbordando ou invisível. O segundo envia músicas entre dois aparelhos e confere que cada uma chega igual ao arquivo do disco, também quando um arquivo some ou o celular enche no meio, e que limpar a biblioteca ou desconectar no meio funciona (18 etapas). O terceiro faz o que o GitHub Pages faz quando sai uma versão nova, com a rede boa, lenta, caindo e sem internet, e confere que nenhuma página mistura versões (5 etapas). O quarto confere a conversa da página com o app do Android que toca a música (16 etapas).

```bash
node tests/aparelhos.mjs /tmp/fixtures /tmp/capturas-aparelhos
```

Os aparelhos conectados de ponta a ponta (32 etapas), com dois navegadores de verdade, um no papel do computador e outro no de um celular Android, e um servidor Nostr mínimo, local, no lugar dos públicos (`tests/servidor.mjs`). Confere o QR code e o link (e os avisos de código estragado e de link aberto no próprio computador), a pergunta de quais músicas trazer, o envio com **Parar** e **Sincronizar agora** nos dois aparelhos, as mesmas músicas, capas, letras, curtidas, playlists, contagens, curvas e Retrospectiva nos dois, as mudanças nos dois sentidos (com um deles fechado e com o servidor fora do ar por uns segundos), a conexão que abre mesmo quando o servidor perde a oferta e a resposta, apagar músicas e o histórico, **Receber de novo** no meio de um envio, desconectar, conectar de novo pelo **Ler código** (com uma câmera simulada) e **Colar o link** e, do lado do servidor, que só passou texto cifrado, com assinaturas válidas. Qual dos dois abre a conexão direta é sorteado; para fixar, rode com `ORDEM=computador` ou `ORDEM=celular` antes do comando.

```bash
node tests/duas-copias.mjs
```

A Trilha aberta duas vezes no mesmo aparelho (10 etapas; também aceita `ORDEM=computador` ou `ORDEM=celular`). Confere a trava da 1.6.1: a cópia nova assume e a outra para (aviso, sem conexão com os servidores, sem gravar); com o celular e depois com o computador aberto duas vezes, cada **Sincronizar agora** do outro aparelho sincroniza (antes da 1.6.1, com o computador aberto duas vezes, as 4 rodadas falhavam); fechar a cópia parada não desfaz o player da ativa; fechar a ativa devolve a vez à parada, que recarrega; com a ativa tocando, a nova espera e assume quando a música para; **Usar aqui**; a parada que volta à frente assume; e o motivo em **Copiar detalhes** ("caiu" só quando a conexão chegou a abrir).

```bash
sudo node tests/rede.mjs /tmp/fixtures
```

A conexão direta numa rede de verdade (7 cenários, ao mesmo tempo; só no Linux, como root, com `iproute2`, `iptables` e `ebtables`; sem isso, ele avisa e pula). Cada navegador fica numa rede isolada do Linux (network namespace), as duas ligadas por uma ponte, como dois aparelhos no mesmo Wi-Fi, e com o esconderijo de endereços do Chrome (mDNS) ligado, como no celular. Confere que as músicas passam no Wi-Fi comum; que, num roteador que não repassa multicast, a conexão direta não abre, o celular explica e mostra **Permitir a câmera**, o computador diz para tocar no celular e, com a permissão, as músicas passam; que, com cada aparelho num roteador, a permissão dada no computador abre o caminho; que, quando a rede para e volta, a Trilha tenta de novo sozinha; e que, com o isolamento de clientes ligado, os dois dizem o que pode ser. Confere também um celular com Android 17 sem a permissão **Dispositivos por perto** (imitado): a Trilha explica nos dois, pede, e as músicas chegam quando a pessoa permite, pelo aviso ou pelas configurações do celular. Foi ele que mostrou, na 1.6.1, que o Chromium diz "disconnected" mesmo quando os aparelhos nunca se acharam (cerca de 15 s depois de começar a tentar): só "connected" prova que a rede deixou.

```bash
node tests/estresse.mjs 400 1
```

Teste de estresse: centenas de cliques, toques, gestos, teclas, rolagens e buscas aleatórios (mas repetíveis pela semente, o segundo número), em cinco cenários ao mesmo tempo: computador, celular e tela média clara, e os dois primeiros também com a biblioteca de nomes estranhos. Quatro deles já começam com curvas no equalizador, e os campos das janelas recebem textos ao acaso. Falha se aparecer erro no console, algo fora da tela, uma janela invisível ou sem o foco, se o player apontar para uma música que não existe mais, se uma curva experimentada continuar tocando sem nada na tela para salvá-la, se o Fluxo e a Clássica ficarem num estado impossível ou se o que está gravado não for o que a tela mostra. Foi ele que achou o erro da lista ao rolar a busca até o fim, corrigido na 1.2, as janelas invisíveis no celular, corrigidas na 1.7.1, e os nomes sem espaços que alargavam a tela, corrigidos na 1.8.

```bash
node tests/perf.mjs
```

Mede o tempo das partes pesadas com 20 mil músicas sintéticas (ou o número que você passar): refazer os índices, ordenar, buscar e calcular a Retrospectiva. Serve para conferir se uma mudança deixou o app mais lento.

## Compartilhar com outra IA

Gere o pacote (precisa só do Python 3.8 ou mais novo):

```bash
python3 tools/empacotar.py
```

Ele cria dois arquivos em `dist/`:

- `trilha-1.9.2.zip`: o projeto inteiro (código, documentação, testes, fontes, ícones e o projeto dos APKs), para quem aceita `.zip`;
- `trilha-1.9.2-para-ia.md`: a documentação e todo o código num arquivo de texto só, para IAs que não aceitam `.zip` (as imagens e as fontes ficam só no `.zip`). O script mostra o tamanho em tokens (hoje, por volta de 740 mil). Se a IA tiver um limite menor, mande o `AGENTS.md` e só os arquivos da parte que vai mudar.

O número da versão sai de `js/util.js`.

Os APKs (`trilha.apk` e `trilha-2.1.apk`) não vão no pacote: são gerados à parte (`android/LEIA-ME.md`). A chave de assinatura (`trilha.jks`, `keystore.properties`) nunca vai: o script a deixa de fora.

Comece a conversa com algo como:

> Esta é a Trilha, um player de música local em HTML/CSS/JS puros (até a versão 1.2, chamada Vitrola). Leia `AGENTS.md` (regras, mapa dos arquivos, modelo de dados, eventos) e depois `docs/ARQUITETURA.md`. Rode `node tests/library.test.mjs` antes e depois de mudar algo.

## Créditos

Ideias de interface e de organização vieram de projetos abertos como Navidrome, Swing Music, Koel, Feishin, Museeks, Dopamine, Auxio e Diffuse. A lista completa está em [`docs/REFERENCIAS.md`](docs/REFERENCIAS.md). Todo o código da Trilha é original; nada foi copiado desses projetos.
