# Apps para Android (APK)

São dois apps, e os dois abrem o mesmo site
([halgazark.github.io/spotify-pessoal-minimalista](https://halgazark.github.io/spotify-pessoal-minimalista/)) em
tela cheia. Nenhum traz uma cópia da Trilha: quando o site muda, eles mudam junto. A diferença é quem toca a música.

| | Trilha 1.0.1 (pasta `app/`) | Trilha 2.0 e 2.8.7 (pasta `player/`) |
| --- | --- | --- |
| Quem abre o site e toca | O Chrome, num *Trusted Web Activity* (TWA) | O próprio app, num WebView |
| Símbolo na barra de cima e na notificação | O do Chrome | **O da Trilha** |
| Onde ficam as músicas | No Chrome, junto com as do site | No app, à parte |
| Pacote | `io.github.halgazark.trilha` | `io.github.halgazark.trilha.player` |
| Ícone | Onda branca no coral | Onda coral no escuro |
| Android | 7 ou mais novo, com o Chrome | 8 ou mais novo, com o Android System WebView em dia |

**Num tablet, é o mesmo arquivo.** O app não prende a posição da tela nem exige câmera, e girar não recarrega a página nem
para a música (`configChanges`, no manifesto). O leiaute é o do site, que se ajeita ao tamanho da janela. O 1.0.1, que é uma
aba do Chrome, segue o Chrome: num tablet grande, ele abre os sites no modo computador e se apresenta como um Linux, e a
Trilha o reconhece mesmo assim desde a 2.0.3 (`u.ANDROID`, em `js/util.js`).

Podem ficar os dois no celular ao mesmo tempo. Um não vê as músicas do outro: quem troca do 1.0.1 para o 2.0 conecta
o app novo ao computador e recebe as músicas de novo.

Como instalar, e como mandar para outra pessoa: README, seção "App para Android (APK)". Os dois pacotes originais usam a mesma chave. A edição independente abaixo usa outra chave.

## O nome e os números do app (`player/`)

São três, e cada um responde a uma pergunta diferente:

| | Hoje | Para que serve | Quando muda |
| --- | --- | --- | --- |
| `versionName` | 2.8.7 | O que a pessoa lê. É o número da Trilha com que o app saiu | Num APK novo, passa a ser o da Trilha do dia |
| `versionCode` | 6 | O que o Android compara. Um número menor não entra por cima | Soma 1 a cada APK, sem exceção |
| `PONTE` | 2.5 | O que o app sabe fazer pela página, que o lê em `window.trilhaPonte` | Quando a ponte ganha uma mensagem. 2.3 e 2.4 ficam sem uso: querem dizer "este app pede o som ao Android" (abaixo) para os sites de 1.9.18 a 2.0 |

O APK 2.0 de 27 de dezembro de 2026 veio **depois** de um 2.1, um 2.2 e um 2.3. O nome voltou para acompanhar o da
Trilha, a pedido da pessoa; o `versionCode` continuou subindo, e é por isso que ele entra por cima do 2.1. Até o 2.3, o
nome do app servia também de número da ponte: separá-los deixou o nome livre.

O arquivo que se entregou em 27 de dezembro é o `trilha-2.0-android.apk`. O nome tem o "android" no fim porque já existia um
`trilha-2.0.apk`, o primeiro, de 23 de dezembro. O próximo é o `trilha-2.8.7-android.apk`.

**O 2.8.7 está pronto no código, e ainda não tem instalador** (31 de dezembro de 2026). Falta compilar com a chave original,
que não está no repositório ("Assinar", abaixo). Assinado com outra, ele não entra por cima do 2.0, e quem o instalar assim
fica sem poder receber os próximos.

## A edição independente (2.2 e 2.3)

Foi feita por outra IA, sem acesso à chave original, para instalar **ao lado** do app original: pacote
`io.github.halgazark.trilha.player.independente`, atalhos próprios, dados próprios e o número no nome do app. O que ela
trouxe (receber em segundo plano e voltar depois de uma interrupção) está no 2.0 original.

**O 2.3 dela tem um defeito:** o app e o WebView pedem o som ao Android ao mesmo tempo, um tira do outro, e a música pode
parar logo depois de começar. Foi visto no emulador (WebView 145) com o mesmo código, na primeira compilação do 2.0: ela
parou em menos de um segundo. Quem a usa deve passar para o 2.0 original, conectando os dois ao computador (README, "Para
trocar de um app que fica ao lado").

O código dela é este mesmo, com uma opção:

```bash
./gradlew -Pindependente=true :player:testDebugUnitTest :app:testDebugUnitTest :player:assembleRelease :app:assembleRelease
```

Com essa opção, o módulo `player` ignora a assinatura original. Assine o arquivo
`player/build/outputs/apk/release/player-release-unsigned.apk` fora do projeto, com `apksigner` e a chave **daquela**
edição: com outra, ele não entra por cima da que está instalada. A impressão SHA-256 do certificado público dela é
`c86a395604e0f7ec5732b9839e4d0747b0b10896a67ac8dbaf3e905ea6002536`. O ZIP não inclui chaves nem senhas.

## Como conferir num aparelho de verdade

O sistema pode negar a criação do serviço de recebimento depois que o app já saiu da tela: espere o envio começar antes
de trocar de aplicativo. A notificação é opcional no Android 13 ou mais novo.

### Como verificar interrupções de áudio

Quem cuida disso é o WebView, e não o app: ele pede o som ao Android, abaixa o volume num aviso curto, pausa numa ligação
e toca de novo quando ela acaba. O app só precisa continuar em primeiro plano enquanto isso (veja "Cuidados", abaixo).

1. Deixe a música tocar por um minuto, sem mexer em nada. Ela não pode parar sozinha.
2. Com a música no meio, ouça outro som breve. Confira se o volume normal volta. Faça o teste com uma curva do equalizador e sem ela.
3. Receba uma ligação e confira a pausa. Ao desligar, a faixa continua do ponto em que estava, também com a tela bloqueada.
4. Repita pausando pela notificação, tirando o fone e deixando o timer acabar, uma vez para cada caso. A música deve ficar parada.
5. Se outro player tomar o som de vez, use **Tocar** para voltar. Cada app escolhe como pede o som.

No emulador, a ligação é de mentira, mas o Android a trata como uma de verdade, e o registro diz quem pediu o som e quem o
perdeu. Só pode aparecer o `AudioFocusDelegate`, que é o do WebView:

```bash
adb emu gsm call 5551234
adb emu gsm cancel 5551234
adb shell "dumpsys audio | grep -iE 'requestAudioFocus|handleLoss|focus owner'"
```

O teste local `PlayerTest` simula o Android, e `tests/interrupcao.mjs` cobre a página no Chromium, imitando o que o WebView
faz. Nenhum dos dois tem um WebView de verdade: foi assim que o defeito do 2.3 passou. **Antes de entregar um APK que mexa
no som, faça os passos 1 e 3 num emulador ou num celular.**

### Como verificar a transferência no aparelho

1. Com o computador aberto, inicie uma transferência com várias músicas no Wi-Fi. Deixe o player pausado.
2. Permita notificações e confira o aviso **Recebendo músicas**, com a contagem. Vá à tela inicial, abra outro app, espere pelo menos 6 minutos e volte. Confira se a contagem avançou. Repita com a tela bloqueada, e com o celular mandando para o computador (**Enviando músicas**).
3. Interrompa o Wi-Fi brevemente. Quando a conexão voltar, as músicas já salvas devem ser preservadas. Um arquivo incompleto pode voltar ao início.
4. Experimente **Parar**. O aviso de recebimento deve sair ao encerrar a última transferência. O aviso de reprodução é independente.
5. O serviço não mantém um app encerrado à força, não impede todos os limites de bateria do fabricante e respeita a cota de tempo de `dataSync` do Android. Para retomar após encerramento, reabra o app com o computador conectado.

## O app que toca a música (`player/`)

**Por que existe.** O Android mostra, na barra de cima e na notificação de mídia, o símbolo do app que toca o som. No
TWA quem toca é o Chrome, e o símbolo dele está escrito no código do Chrome (`MediaSessionTabHelper.java`): nem o
site nem o APK conseguem trocar. O Google começou a mudar isso em 10 de dezembro de 2026
([o commit](https://github.com/chromium/chromium/commit/15798ff4119e138f5a36b3420c310d136ab5b0ce), parte 1), sem
data para chegar aos celulares. Neste app, quem toca é ele mesmo.

**Como funciona.** `TelaActivity` abre o site num WebView. O WebView toca o áudio, mas não conta ao Android o que está
tocando (não tem `navigator.mediaSession`). Quem conta é a página, por uma ponte:

- `js/nativo.js` (no site) põe um `navigator.mediaSession` próprio no lugar do que falta. O resto da Trilha não sabe
  que está num app. As mensagens, em JSON, estão no topo desse arquivo.
- `Ponte.java` recebe as mensagens pelo objeto `trilhaApp`, que o WebView só mostra ao endereço da Trilha
  (`addWebMessageListener`, com a origem certa). Nenhuma outra página o vê.
- `Midia.java` guarda o que está tocando numa `MediaSession` do Android: a tela bloqueada, o fone, o relógio e o carro
  leem dali, e os botões apertados voltam para a página.
- `TocandoService.java` é o serviço em primeiro plano que deixa a música seguir com o app fora da tela, com a
  notificação de mídia (`ic_trilha`, o símbolo). Pausada por 10 minutos, a notificação já pode ser dispensada. Durante uma
  ligação (o modo de áudio do Android diz que há uma), o app espera até 3 horas, porque só em primeiro plano a música pode
  voltar sozinha. Tirar o app da lista de recentes para a música.
- `Leitor.java` lê o QR code do computador ([ZXing](https://github.com/zxing/zxing) 3.5.3). A página manda os quadros
  da câmera em tons de cinza.
- `Cofre.java` protege a biblioteca quando o celular fica quase cheio. Com menos de 2 GB livres, o WebView apaga os
  dados dos sites que não têm uma marca, e ele nega essa marca a qualquer página. Antes de abrir o WebView, o app a põe
  no registro dele. Sem isso, a biblioteca inteira sumia 5 minutos depois de abrir.
- `Preparo.java` só roda na primeira abertura, num processo à parte: faz o WebView criar esse registro, para o `Cofre`
  marcá-lo antes de a Trilha guardar qualquer coisa. Os detalhes: `docs/ARQUITETURA.md`, 17.7.
  - Só a partir do Android 14: o SQLite do 13 e dos anteriores não lê o registro do WebView de hoje. Neles, o app
    funciona sem a marca, e Ajustes avisa que os dados podem ser apagados.

O que mais o app faz pela página: a cor das barras do Android, o Voltar (`V.ui.goBack`: fecha o que está por cima, volta
uma tela e só então sai, sem parar a música), escolher arquivos e pastas, guardar o backup (`ACTION_CREATE_DOCUMENT`),
a tela cheia, a permissão da câmera, pedida só na hora de ler o código, e, desde a 2.1, mandar um texto para outro app
(`compartilhar`, em `TelaActivity`: as curvas do equalizador).

**Cuidados para quem mexer:**

- **O app nunca pede o som ao Android** (`requestAudioFocus`). O WebView já pede, e cuida sozinho das ligações e dos avisos.
  Dois pedidos do mesmo app disputam: cada um tira o som do outro, e a música para logo depois de começar. O 2.3 fazia
  isso. Se um dia for preciso saber de uma interrupção, pergunte à página, que vê o `<audio>` pausar e voltar.
- **`com.google.android.gms.version` no manifesto.** Sem esse `meta-data`, o WebView **fecha o app** quando uma página
  pergunta pelos leitores de código (`BarcodeDetector.getSupportedFormats`). Aconteceu no emulador.
- **`targetSdk` 36, de propósito.** Um app feito para a 37 precisa pedir "Dispositivos por perto" para falar com o
  computador no Wi-Fi. Com a 36, não.
- **O serviço começa com o app na tela.** O Android 17 só deixa tocar fora da tela quem tem um serviço em primeiro
  plano, e ele precisa começar enquanto o app está à vista
  ([Android Developers](https://developer.android.com/about/versions/17/changes/bg-audio)).
- **As barras do Android** seguem o tema da Trilha, e não o do celular: a página manda a cor de fundo dela (mensagem
  `cor`), e o app escolhe os ícones claros ou escuros.
- **O site sai antes do app.** O app não traz cópia de nada: ele precisa de um site que já tenha o `js/nativo.js`
  (Trilha 1.7.1). Com um site mais antigo, a música tocaria sem notificação e pararia fora da tela.
- **A janela não é recriada** ao girar a tela, trocar o tema ou o tamanho da letra (`configChanges`): recriar pararia
  a música.
- **A página sabe com qual ponte está falando** pelo número que o app escreve nela antes de tudo
  (`window.trilhaPonte`, de `BuildConfig.PONTE`). Uma mensagem nova só pode sair quando o app a entende: o celular pode
  ficar anos com o app antigo e o site novo (`js/nativo.js`). Os apps até o 2.3 punham o número no nome do navegador
  (`TrilhaAndroid/2.3`), e a página ainda o lê ali. Não volte a esse caminho: o nome do navegador vai junto em todo pedido
  à internet, também aos serviços de letras e fotos.
- **Não pare um serviço que está a caminho.** Quem pede `startForegroundService` promete chegar ao primeiro plano, e um
  `stopService` antes disso derruba o app. Podia acontecer ao começar e parar de receber em milésimos de segundo. Os dois serviços
  marcam o pedido (`aCaminho`, `pedido`) e saem sozinhos em `onStartCommand`.
- **Uma mensagem que o app não entende é ignorada.** Uma cor ou um base64 estragado não pode fechar o app
  (`Ponte.onPostMessage`).
- **Nada de guardar o endereço do site no código.** Ele vem de `BuildConfig.ENDERECO` (`player/build.gradle.kts`).
- **O registro do WebView só com o WebView fechado.** O `Cofre` mexe nele antes de criar o primeiro, e nunca depois. Se
  o arquivo não for o esperado, ele não toca em nada: um registro estragado faria o WebView apagar **todos** os dados do
  app. Por isso também ele não usa a limpeza automática do Android para bancos com defeito.
- **Um WebView por vez.** Dois processos não podem abrir o WebView ao mesmo tempo: o do `Preparo` termina antes de a
  janela criar o dela.

### Testar

Os 31 testes (`player/src/test/`) rodam num Android simulado ([Robolectric](https://robolectric.org)), nas APIs 26, 29,
34 e 36 (124 ao todo), com uma página de mentira (`PaginaFalsa.java`) que manda as mesmas mensagens de `js/nativo.js`: a
notificação é a da Trilha, com o símbolo dela; os botões chegam à página; tirado dos recentes, tudo para; um botão que
sobrou de um app encerrado não mostra uma notificação vazia; links de fora não entram; a página fica entre as barras do
Android e acima do teclado; o código QR é lido com chuvisco de câmera; Compartilhar abre a lista de apps com o texto; e
o serviço das transferências termina ao parar, no limite do Android ou sem progresso, e a página volta a saber da janela; o aviso
diz se o celular recebe ou envia, e quantas já foram; numa ligação longa o app continua em
primeiro plano, mas não para sempre; o app nunca pede o som; tirar o fone para a música, também a que está parada por uma
ligação; e uma mensagem estragada não o fecha. A biblioteca ganha a marca do `Cofre` na primeira abertura e nas outras, sem que um registro estranho seja tocado.

```bash
cd android
ANDROID_HOME=/caminho/do/sdk ./gradlew :player:testDebugUnitTest
```

O outro lado da ponte tem o teste dele, no Chromium: `node tests/nativo.mjs`.

**No emulador**, com a página servida pelo computador (nada precisa ir ao ar para testar):

```bash
ANDROID_HOME=/caminho/do/sdk ./gradlew :player:assembleDebug -Pendereco=http://localhost:8099/
adb reverse tcp:8099 tcp:8099
adb install -r player/build/outputs/apk/debug/player-debug.apk
```

Sirva a pasta do projeto na porta 8099 (`tests/servidor.mjs`, `startServer({ root, port })`, que traz também um relay
para a sincronização). No APK de debug, a página aparece em `chrome://inspect`.

Uma máquina sem virtualização também roda o emulador, bem devagar: `ANDROID_I_WANT_MY_TCG=yes emulator -avd NOME
-accel off -gpu swiftshader_indirect -no-window`. As imagens `aosp_atd` são as mais leves, mas não têm a barra de cima
nem a tela inicial, e vêm com o desenho da tela desligado. Para ligar: `adb root`, `adb shell setprop
debug.hwui.drawing_enabled 1` e `adb shell "stop; start"`. Se o Android reiniciar sozinho no meio do uso (ele acha que
travou), `adb shell setprop ro.hw_timeout_multiplier 20`, também antes do `stop; start`. O que o app manda para a barra
e para a notificação aparece em `adb shell dumpsys notification --noredact` e `adb shell dumpsys media_session`. Um
`adb shell input tap` que demore a ser entregue vira toque longo, que não clica: repita.

O WebView 145 de uma dessas imagens (x86_64) fecha a página logo ao abrir (`Renderer process crash detected (code 5)`
no `logcat`): sem aceleração, o processador imitado erra a soma que o V8 confere ao ligar. É do emulador, e não da
página. A saída usada aqui foi uma cópia do `webview.apk` sem essa conferência, montada por cima da original com
`mount --bind`, só no emulador, e outro `stop; start`.

Num emulador assim, o `Preparo` leva bem mais que os 12 s que o app espera por ele. Compile com `-Pespera=240000` (em
milissegundos) para ver a primeira abertura como ela é num celular. A marca aparece no registro (com `adb root`):

```bash
adb shell "cp /data/data/io.github.halgazark.trilha.player/app_webview/Default/WebStorage/QuotaManager /data/local/tmp/q"
adb shell "sqlite3 /data/local/tmp/q 'SELECT storage_key, name, persistent FROM buckets'"
```

### O que foi conferido no emulador (Android 17, WebView 145)

- A notificação que o app entrega ao Android tem o símbolo da Trilha (`drawable/ic_trilha`), o nome, o artista, a capa
  e os botões, e a sessão de mídia é a do pacote da Trilha, não a do Chrome. É dela que saem o símbolo da barra de cima
  e o cartão da tela bloqueada. A imagem do emulador não tem a barra: o que foi conferido é o registro da notificação.
- A música segue com o app fora da tela e com a tela apagada, e passa para a próxima sozinha.
- Tocar, pausar, próxima e anterior pelos botões de mídia, com a tela apagada.
- O equalizador, com um medidor na saída do som: a curva certa em cada música, também com a tela apagada; copiar, colar
  e Compartilhar, que abre a lista de apps do Android.
- O 2.1 assinado, instalado por cima do 2.0: as curvas continuaram lá.
- A sincronização com um Chromium de computador: as 21 músicas de teste chegaram, iguais byte por byte.
- O leitor de QR, com o código torto e com pouco contraste.
- O Voltar, os atalhos do ícone e o link do código com o app já aberto, sem parar a música.
- A biblioteca continua lá depois de o app ser encerrado à força.
- O fundo que aparece atrás das barras do Android, na cor da Trilha, no tema claro e no escuro.
- A página abaixo da câmera frontal, com o recorte que o Android sabe imitar: `adb shell cmd overlay enable-exclusive
  --category com.android.internal.display.cutout.emulation.tall`.
- **O celular quase cheio** (470 MB livres de 5,9 GB), com 190 MB de músicas guardadas. Sem o `Cofre`, a primeira ronda
  do WebView, 5 minutos depois de abrir, apagou tudo. Com ele, as músicas ficaram, e só saiu um depósito de controle, sem
  a marca. Ajustes diz "Armazenamento protegido".
- Quatro músicas de 60 MB guardadas e lidas de volta, iguais, sem a memória crescer.
- A tela fica acesa enquanto chegam músicas e volta ao normal depois.
- O APK final, com a assinatura definitiva e o endereço de verdade (respondido por um servidor do computador, com um
  certificado de teste): na primeira abertura sem internet, mostra "Sem internet"; com ela de volta, "Tentar de novo"
  abre a Trilha; toca e mostra a notificação; encerrado à força, volta com a mesma música no mesmo ponto, e a
  biblioteca, que ficou sem a marca na primeira abertura (o emulador é lento demais para os 12 s), a recebe na segunda.

**No APK 2.0 (27 de dezembro de 2026)**, o instalador assinado, no mesmo Android 17 com o WebView 145:

- Instalado por cima do 2.1: a playlist, a curtida, as músicas e o resto do que estava guardado continuaram lá.
- A página recebe o número da ponte, e o nome do app não vai mais no nome do navegador.
- A música toca por 20 segundos sem ninguém mexer, passa para a próxima, e continua inteira depois de dez pausas seguidas.
  A primeira compilação do 2.0, que tinha herdado o pedido de som do 2.3, parou em 0,65 segundo: foi descartada.
- Uma ligação recusada, uma atendida e uma com o app fora da tela: a música pausa quando o telefone toca e volta sozinha no
  mesmo ponto quando a ligação acaba. O app continua em primeiro plano durante ela.
- Com a tela apagada, a música segue.
- Começar e parar de receber trinta vezes seguidas, com e sem música, e mensagens estragadas da página: o app não fecha,
  e nenhum serviço fica para trás.

**Não conferido:** um celular de verdade; o seletor de arquivos, o de pastas e o "Salvar como" do backup (o emulador
usado não tem o app Arquivos); a câmera de verdade; fones Bluetooth; e outro player tomando o som de vez.

## O app que abre o Chrome (`app/`)

- **Sem código no app.** O app é o manifesto (`app/src/main/AndroidManifest.xml`), os recursos
  (`app/src/main/res/`) e a biblioteca [androidbrowserhelper](https://github.com/GoogleChrome/android-browser-helper)
  do Google (licença Apache 2.0), versão 2.8.0. A `LauncherActivity` dela lê os `meta-data` do manifesto e abre o
  endereço no Chrome. O único código Java daqui é o teste da abertura (`app/src/test/`), que não entra no APK.
- **Sempre no Chrome** (`LAUNCHING_BROWSER` = `com.android.chrome`). Cada navegador guarda as músicas da Trilha à
  parte, e as do celular estão no Chrome. Sem esse meta-data, a biblioteca abriria no navegador padrão do celular
  (o Samsung Internet, por exemplo), com a biblioteca vazia. Sem o Chrome, ou com ele desativado, a biblioteca
  mostra "App indisponível" (texto dela, em português) em vez de abrir.
- **A tela de configurações do site é obrigatória.** A cada abertura, a `LauncherActivity` liga a
  `ManageDataLauncherActivity` da biblioteca (`setComponentEnabledSetting`) e põe no ícone o atalho dela, "Site
  Settings". O manifesto precisa declarar essa tela. Sem a declaração, o Android recusa ligar uma tela que o app não
  tem (`IllegalArgumentException: Component class ... does not exist in ...`), e o app fecha ao abrir, sem mostrar
  nada.
  - Foi o que aconteceu com o APK 1.0, no celular da pessoa, em 22 de dezembro de 2026. O 1.0.1 declara a tela, e o
    teste da abertura (abaixo) pega esse erro.
  - Antes de usar outra versão da biblioteca, confira se ela liga ou abre outras telas, e rode o teste.
  - A tela é declarada, mas **não** é o `android:manageSpaceActivity` do app. Assim, em Configurações do Android →
    Apps → Trilha → Armazenamento, "Limpar armazenamento" apaga só os dados do próprio APK (a imagem da abertura e
    as preferências da biblioteca). As músicas, que ficam no Chrome, continuam.
- **As mesmas músicas que o Chrome.** O TWA usa o armazenamento do Chrome para o endereço do site. O APK, o app
  instalado pelo Chrome e a aba do Chrome no mesmo endereço dividem a biblioteca.
  - **Cuidado:** apagar os dados do site no Chrome apaga a biblioteca dos três. O mesmo acontece se o Chrome
    oferecer apagar os dados do site (ele pode oferecer quando um app como este sai do celular) e a pessoa aceitar.
- **Atualiza sozinho.** O app abre o site, e o site se atualiza sozinho (o `sw.js` busca a rede primeiro). Só é
  preciso um APK novo para mudar o nome, o ícone, as cores, os atalhos ou a versão da biblioteca do Google.
- **Abertura:** enquanto o Chrome carrega, aparece o ícone do app (`res/drawable/abertura.xml`). O fundo segue o
  tema do celular: branco no claro, `#0b0b0c` no escuro (`res/values-night/colors.xml`). Some em 300 ms quando o
  site aparece. A imagem chega ao Chrome por um `FileProvider` (`res/xml/arquivos.xml`).
- **Barras do sistema:** na cor do fundo de cada tema do celular, como as do site.
- **Atalhos do ícone** (tocar e segurar): Retrospectiva, Buscar e Curtidas, os mesmos do `manifest.json` do site.
  - A biblioteca acrescenta um quarto, "Site Settings". O nome em inglês vem escrito no código dela, e o app não o
    troca. Ele abre as configurações do site no Chrome: as permissões, como a da câmera, e os dados. **Excluir os
    dados ali apaga a biblioteca** (o Chrome pede confirmação antes).
  - Eles passam pela `ShortcutTrampolineActivity` da biblioteca. Com o app aberto, o endereço vai para a mesma
    janela, e a música não para; com o app fechado, ele abre no endereço.
  - Um atalho que apontasse direto para a `LauncherActivity` recomeçaria o app, porque o Android limpa a tarefa ao
    abrir um atalho, e a música pararia.
- **Links do site:** links do site (`https://halgazark.github.io/spotify-pessoal-minimalista...`) podem abrir no
  app. No Android 12 ou mais novo, sem a confirmação do site (abaixo), isso só acontece se a pessoa ligar em
  Informações do app → Abrir por padrão.

## A barra com o endereço (Digital Asset Links)

O Chrome só abre o app em tela cheia, sem barra em cima, quando o site confirma que o app é dele. Sem essa
confirmação, tudo funciona, mas com uma barra no topo que mostra o endereço do site. **A confirmação está no ar
desde 22 de dezembro de 2026**, no repositório [Halgazark/Halgazark.github.io](https://github.com/Halgazark/Halgazark.github.io).

A confirmação é o arquivo [`assetlinks.json`](assetlinks.json): o nome de cada pacote e a impressão digital SHA-256
do certificado que assina os APKs. O app que toca a música também está nele: não tem barra de endereço, mas é a
confirmação que faz o Android abrir nele os links do site. O arquivo precisa estar neste endereço:

`https://halgazark.github.io/.well-known/assetlinks.json`

É a raiz do domínio, não a pasta do site. No GitHub Pages, isso pede o repositório `Halgazark.github.io`, o site de
usuário, que precisa ser público no plano grátis. Ele tem:

- `.well-known/assetlinks.json`, uma cópia de `android/assetlinks.json`. Se este mudar, copie de novo para lá;
- `.nojekyll`, vazio. Sem ele, o GitHub Pages esconde as pastas que começam com ponto;
- um `index.html` que leva para `/spotify-pessoal-minimalista/` (a raiz do domínio antes dava 404);
- um README que explica cada arquivo.

O site de usuário não muda o da Trilha: cada repositório de projeto continua na própria pasta.

O outro lado da confirmação está no APK: `asset_statements`, em `res/values/strings.xml`. O Chrome confere ao
abrir o app. Para conferir sem o celular, use a API do Digital Asset Links, que faz a mesma conta:

`https://digitalassetlinks.googleapis.com/v1/assetlinks:check?source.web.site=https://halgazark.github.io&relation=delegate_permission/common.handle_all_urls&target.android_app.package_name=io.github.halgazark.trilha&target.android_app.certificate.sha256_fingerprint=9D:8C:F5:9D:06:69:FD:A8:14:01:6D:65:52:53:12:E9:7F:DB:EC:48:19:8A:55:C9:91:C2:B0:6D:28:D9:F7:B9`

A resposta precisa ter `"linked": true`. Em 22 de dezembro de 2026, antes do repositório, ela dava o erro 404 do
`assetlinks.json`; minutos depois de ele ir ao ar, deu `"linked": true`. O arquivo sai com `content-type:
application/json`, sem redirecionamento, como o Android exige.

## Gerar o APK

Precisa de:

- o JDK 17 ou mais novo;
- o SDK do Android, com os pacotes `platforms;android-37.0` e `build-tools;37.0.0`. Instale-os pelo `sdkmanager`
  das [command-line tools](https://developer.android.com/studio#command-line-tools-only) e aceite as licenças com
  `sdkmanager --licenses`.

O Gradle vem pelo `gradlew`: a versão 9.9.4, conferida pela soma SHA-256 em `gradle/wrapper/gradle-wrapper.properties`.
O plugin do Android (9.5.3) e as bibliotecas vêm do Maven do Google (`dl.google.com`) e do Maven Central.

```bash
cd android
ANDROID_HOME=/caminho/do/sdk ./gradlew assembleRelease            # os dois
ANDROID_HOME=/caminho/do/sdk ./gradlew :player:assembleRelease    # só o que toca a música
```

Os APKs saem em `app/build/outputs/apk/release/app-release.apk` (uns 250 KB) e em
`player/build/outputs/apk/release/player-release.apk` (uns 100 KB): o R8 tira das bibliotecas o que os apps
não usam. Sem a chave (abaixo), saem `…-release-unsigned.apk`, que o Android não instala.

### Assinar

O `app/build.gradle.kts` e o `player/build.gradle.kts` leem a chave de `android/keystore.properties`:

```properties
storeFile=/caminho/trilha.jks
storePassword=a senha
keyAlias=trilha
keyPassword=a senha
```

Nem o `keystore.properties` nem o `trilha.jks` entram no repositório (`.gitignore`) ou no pacote para IAs
(`tools/empacotar.py`). Guarde os dois e a senha num lugar seguro, fora do repositório.

**A chave é para sempre.** O Android só instala um APK novo por cima do antigo se ele tiver a mesma assinatura.
Sem a chave, o app instalado não recebe um APK novo, e o `assetlinks.json` também teria que mudar. A chave atual:

- certificado `CN=Trilha`, RSA de 3072 bits, válido até 2076;
- SHA-256 `9D:8C:F5:9D:06:69:FD:A8:14:01:6D:65:52:53:12:E9:7F:DB:EC:48:19:8A:55:C9:91:C2:B0:6D:28:D9:F7:B9`.

Para conferir um APK:

```bash
$ANDROID_HOME/build-tools/37.0.0/apksigner verify --print-certs app/build/outputs/apk/release/app-release.apk
$ANDROID_HOME/build-tools/37.0.0/aapt2 dump badging app/build/outputs/apk/release/app-release.apk
```

### Versão

`versionName` e `versionCode` ficam no `build.gradle.kts` de cada app (no `player/`, também a `PONTE`: veja "O nome e os
números do app"). O nome é o do instalador: depois dele, o site continua se atualizando, e a versão que está no ar aparece
em Ajustes → Aplicativo e sobre. A cada APK novo, some 1 em `versionCode`: o Android recusa instalar por cima um número menor.

| App | Versão | O que mudou |
| --- | --- | --- |
| `app/` | 1.0 (`versionCode` 1) | A primeira. Fechava ao abrir: faltava a `ManageDataLauncherActivity` no manifesto |
| `app/` | 1.0.1 (`versionCode` 2) | Declara a `ManageDataLauncherActivity`. Mesma chave: instala por cima do 1.0 |
| `player/` | 2.0 (`versionCode` 1) | O app que toca a música ele mesmo. Outro pacote: instala ao lado, não por cima |
| `player/` | 2.1 (`versionCode` 2) | "Compartilhar", na aba Arquivo do equalizador (Trilha 1.8). Mesma chave: instala por cima do 2.0, sem perder nada |
| `player/` | 2.2 (`versionCode` 3) | Recebimento em segundo plano com o site 1.9.8. A edição independente tem outro pacote |
| `player/` | 2.3 (`versionCode` 4) | Pedia o som ao Android com o site 1.9.18, para voltar depois de uma ligação. Também só na edição independente. **Com defeito:** disputa o som com o WebView, e a música pode parar logo depois de começar |
| `player/` | 2.0 (`versionCode` 5) | O número passa a ser o da Trilha. Traz ao app original o recebimento em segundo plano. Quem pede o som é só o WebView: a música volta sozinha depois de uma ligação, também de uma longa. O nome do app sai dos pedidos à internet; começar e parar de receber depressa e uma mensagem estragada não fecham o app; "Tentar de novo" com mais contraste. Mesma chave: instala por cima do 2.0 e do 2.1 originais, sem perder nada. Precisa do site 2.0 Recebe em segundo plano só enquanto o Chromium não congela a página: 1 minuto no WebView de hoje, se nada estiver tocando |
| `player/` | **2.8.7** (`versionCode` 6) | Músicas passam nos dois sentidos com o app fora da tela, também sem música tocando: a página não congela (`Pagina.java`), e o aviso diz se o celular recebe ou envia, e quantas já foram. Precisa do site 2.8.7 para mandar em segundo plano. **Falta assinar** |

## Testar a abertura

O teste `app/src/test/java/io/github/halgazark/trilha/AberturaTest.java` abre o app num Android simulado
([Robolectric](https://robolectric.org) 4.18.1, licença MIT), com o manifesto e os recursos finais do app e um
Chrome de mentira (`ChromeFalso.java`). Roda no Android 10, 14 e 17 (APIs 29, 34 e 37):

- **o ícone:** a `LauncherActivity` desenha a abertura, entrega a imagem ao Chrome pelo `FileProvider`, pede ao
  Chrome o Trusted Web Activity com o endereço do site e sai. O teste confere o pedido, a imagem (um PNG com o
  quadrado coral, a onda branca e os cantos transparentes) e o atalho "Site Settings";
- **um atalho** ("Buscar", com o app fechado): abre o Chrome direto em `#busca`;
- **sem o Chrome:** o app mostra "Este app está indisponível porque Chrome está bloqueado" e espera, em vez de
  fechar.

`PacotesComoNoAndroid.java` dá ao PackageManager do Robolectric a regra do Android de verdade: ligar uma tela que o
app não declara lança `IllegalArgumentException`. Sem ela, o Robolectric aceitaria qualquer nome, e o teste não
pegaria o erro do 1.0. Com a declaração da `ManageDataLauncherActivity` retirada do manifesto, o teste do ícone
falha com a mesma mensagem que fechou o app no celular; com ela, os nove casos passam.

```bash
cd android
ANDROID_HOME=/caminho/do/sdk ./gradlew testDebugUnitTest
```

O AGP 9 só roda testes de unidade no debug, que tem o mesmo manifesto e os mesmos recursos do release. Na primeira
vez, o Gradle e o Robolectric baixam do Maven Central uns 650 MB (o Android de cada versão, de 110 a 240 MB, e
as bibliotecas gráficas). O Maven Central entrega esses arquivos grandes por `gcp.mirrors.maven.org`. Numa rede que bloqueia esse
endereço, use o espelho do Google, com um init script fora do repositório:

```groovy
// espelho-maven.gradle: ./gradlew --init-script /caminho/espelho-maven.gradle testDebugUnitTest
def ESPELHO = 'https://maven-central.storage-download.googleapis.com/maven2/'
settingsEvaluated { s ->
    s.dependencyResolutionManagement.repositories.withType(MavenArtifactRepository).configureEach { r ->
        if (r.url.toString().startsWith('https://repo.maven.apache.org/maven2')) r.url = ESPELHO
    }
}
allprojects {
    tasks.withType(Test).configureEach { systemProperty 'robolectric.dependency.repo.url', ESPELHO }
}
```

**O que o teste não cobre:** o Chrome de verdade, a confirmação do site e o R8, que só age no APK de release. Por
isso, depois de compilar, confira no `app/build/outputs/mapping/release/mapping.txt` que as telas do manifesto
mantiveram o nome (`com.google.androidbrowserhelper.trusted.LauncherActivity -> ...LauncherActivity`, e o mesmo
para `ManageDataLauncherActivity`, `FocusActivity`, `ShortcutTrampolineActivity` e `ColdShortcutActivity`).

## Permissão de rede local (Android 17)

O Android 17 só deixa um app falar com os outros aparelhos do Wi-Fi com a permissão "Dispositivos por perto". No
`app/`, quem abre as conexões da Trilha é o Chrome, então a permissão é a do **Chrome**: declarar
`ACCESS_LOCAL_NETWORK` naquele manifesto não mudaria nada, e nenhum APK novo é preciso. O site pede a permissão
quando ela falta (`js/rede.js`; `docs/ARQUITETURA.md`, 16.12).

No `player/`, quem abre as conexões é o próprio app. A exigência só vale para apps feitos para a API 37, e ele é feito
para a 36: a permissão não é pedida.

## O que foi conferido no `app/`

- O APK 1.0 fechou ao abrir no celular da pessoa (acima). Daí o teste da abertura, que passa nos nove casos com o
  1.0.1 e falha sem a correção.
- O APK compila com `assembleRelease`.
- `apksigner verify` passa, com o esquema v2 e a chave acima. O esquema v1 não faz falta a partir do Android 7.
- `aapt2 dump badging` e o manifesto final estão certos:
  - pacote `io.github.halgazark.trilha`, do Android 7 (API 24) ao 17 (API 37);
  - os meta-data acima;
  - os três atalhos, apontando para a `ShortcutTrampolineActivity`;
  - a `ManageDataLauncherActivity`, com o `MANAGE_SPACE_URL`;
  - o `FileProvider` e o filtro de links;
  - nenhuma permissão perigosa.
- As classes que o manifesto usa continuam no `classes.dex` depois do R8, com o nome original (`mapping.txt`).
- O ícone adaptável, os atalhos e a abertura foram desenhados lado a lado com o ícone maskable do site, e o ícone
  saiu igual ao dele.

**Não conferido:** abrir o APK num emulador (as imagens usadas não têm o Chrome). O teste da abertura chega até o
pedido ao Chrome. O resto foi visto no celular da pessoa: o site abre, sem a barra de endereço.

## Arquivos

| Arquivo | O que faz |
| --- | --- |
| `settings.gradle.kts`, `build.gradle.kts`, `gradle.properties` | O projeto Gradle: repositórios e plugin do Android |
| `app/build.gradle.kts` | O app: pacote, Android 7 ou mais novo, versão, assinatura, R8 e a biblioteca do Google |
| `gradlew`, `gradlew.bat`, `gradle/wrapper/` | O Gradle Wrapper, que baixa o Gradle 9.9.4 e confere a soma |
| `app/src/main/AndroidManifest.xml` | Tudo o que o app faz: endereço, Chrome, cores, abertura, atalhos e links |
| `res/values/strings.xml` | Nome, endereço, `asset_statements` e os nomes dos atalhos |
| `res/values/colors.xml`, `res/values-night/colors.xml` | As cores do site e o fundo da abertura em cada tema |
| `res/drawable/ic_launcher_foreground.xml`, `res/mipmap-anydpi-v26/ic_launcher.xml` | Ícone adaptável: a onda branca sobre o coral, do tamanho da do maskable do site. Tem versão monocromática, para os ícones temáticos do Android 13 |
| `res/mipmap-*dpi/ic_launcher.png` | O ícone para o Android 7, feito de `icons/icon-512.png` |
| `res/drawable/abertura.xml` | A imagem da abertura: o ícone do app (`icons/icon.svg`) |
| `res/drawable*/atalho_*.xml`, `res/xml/atalhos.xml` | Os atalhos e os ícones deles (os desenhos de `js/util.js`, em coral sobre branco) |
| `res/xml/arquivos.xml` | A pasta que o `FileProvider` mostra ao Chrome (a da imagem da abertura) |
| `player/build.gradle.kts` | O app que toca a música: pacote, Android 8 ou mais novo, `ENDERECO`, assinatura, R8, androidx.webkit e ZXing |
| `player/src/main/java/…/TelaActivity.java` | A janela: o WebView, as barras, o Voltar, os arquivos, a câmera, os links e os atalhos |
| `player/src/main/java/…/Ponte.java` | A conversa com a página (`js/nativo.js`) |
| `player/src/main/java/…/Midia.java`, `TocandoService.java` | A sessão de mídia e a notificação, com o símbolo da Trilha |
| `player/src/main/java/…/RecebendoService.java` | Serviço das músicas entre aparelhos, nos dois sentidos, com aviso próprio, prazo para desligar e trava temporária do processador |
| `player/src/main/java/…/Pagina.java` | O WebView que não conta à página que ela saiu da tela enquanto músicas passam: sem isso, o Chromium a congela |
| `player/src/main/java/…/Leitor.java` | Lê o QR code num quadro da câmera |
| `player/src/main/java/…/Cofre.java`, `Preparo.java` | A proteção da biblioteca com o celular quase cheio, e a preparação dela na primeira abertura |
| `player/src/main/res/drawable/ic_trilha.xml` | O símbolo da barra de cima: a onda, numa cor só (o Android pinta) |
| `player/src/test/java/…/` | `PlayerTest.java` e a página de mentira, `PaginaFalsa.java`. Não entram no APK |
| `player/src/debug/AndroidManifest.xml` | Só no debug: deixa abrir `http://localhost`, para o emulador |
| `app/src/test/java/io/github/halgazark/trilha/` | O teste da abertura: `AberturaTest.java`, o Chrome de mentira (`ChromeFalso.java`) e o PackageManager com a regra do Android (`PacotesComoNoAndroid.java`). Não entram no APK |
| `assetlinks.json` | A confirmação do site. A cópia no ar fica em `https://halgazark.github.io/.well-known/assetlinks.json`, no repositório `Halgazark.github.io` |

(`res/` é `app/src/main/res/`; o `player/` tem os mesmos arquivos de cores, nomes, ícone e atalhos na pasta dele.)

## Trocar o endereço do site

Troque o endereço nestes lugares:

- em `res/values/strings.xml`: `endereco`, e o `site` dentro de `asset_statements` (só a origem, sem a pasta);
- em `app/src/main/AndroidManifest.xml`: o `host` e o `pathPrefix` do filtro de links;
- em `res/xml/atalhos.xml`: os três endereços;
- no `player/`: `ENDERECO`, no `build.gradle.kts`; o filtro de links, no manifesto; e o `atalhos.xml`.

Depois ponha o `assetlinks.json` na raiz do domínio novo e gere um APK novo, com a mesma chave e um
`versionCode` maior.

## Referências

- [androidbrowserhelper](https://github.com/GoogleChrome/android-browser-helper): a biblioteca. Os nomes dos
  meta-data foram conferidos nas classes da versão 2.8.0 (`LauncherActivityMetadata`). Na mesma versão foram
  conferidos o fallback para o navegador fixado ("App indisponível") e o caminho da `ShortcutTrampolineActivity`.
- [Bubblewrap](https://github.com/GoogleChromeLabs/bubblewrap), o gerador de TWA do Google: o
  `template_project` dele serviu de conferência para o manifesto, a abertura e o `FileProvider`. Nada foi copiado.
- [Trusted Web Activity](https://developer.chrome.com/docs/android/trusted-web-activity) (Chrome para
  desenvolvedores) e [Digital Asset Links](https://developers.google.com/digital-asset-links/v1/getting-started).
- [Ícones adaptáveis](https://developer.android.com/develop/ui/views/launch/icon_design_adaptive): o quadro de
  108 dp com os 72 dp visíveis.
- O erro do 1.0: `ManageDataLauncherActivity.addSiteSettingsShortcut`, chamado no fim de
  `LauncherActivity.launchTwa`, nas classes da versão 2.8.0; e a regra do Android, em
  [`PackageManagerService.java`](https://github.com/aosp-mirror/platform_frameworks_base/blob/main/services/core/java/com/android/server/pm/PackageManagerService.java)
  ("Component class ... does not exist in ...", para apps com `targetSdkVersion` 16 ou mais).
- [Robolectric](https://robolectric.org): o Android simulado dos testes.
- [`WebViewCompat.addWebMessageListener`](https://developer.android.com/reference/androidx/webkit/WebViewCompat): a
  ponte só para a origem certa. [Serviço de mídia em primeiro plano](https://developer.android.com/develop/background-work/services/fgs/service-types#media).
- [ZXing](https://github.com/zxing/zxing) (Apache 2.0): o leitor de QR code.
- A limpeza de dados do WebView e a marca que ele nega às páginas: o código do Chromium 145, em `docs/REFERENCIAS.md`,
  "Falta de espaço (versão 1.7.2)".
- Chromium: [`MediaSessionTabHelper.java`](https://github.com/chromium/chromium/blob/main/chrome/android/java/src/org/chromium/chrome/browser/media/ui/MediaSessionTabHelper.java)
  e o commit do símbolo do app na notificação, citado acima.
