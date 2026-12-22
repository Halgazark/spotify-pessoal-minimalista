# App para Android (APK)

O app da Trilha para Android, num arquivo `.apk`. Ele não traz uma cópia da Trilha: abre o site
([halgazark.github.io/spotify-pessoal-minimalista](https://halgazark.github.io/spotify-pessoal-minimalista/))
em tela cheia pelo Chrome, num *Trusted Web Activity* (TWA). Funciona como o app instalado pelo Chrome, só que
num APK, com nome de pacote e assinatura próprios.

Como instalar, e como mandar para outra pessoa: README, seção "App para Android (APK)".

## Como funciona

- **Sem código no app.** O app é o manifesto (`app/src/main/AndroidManifest.xml`), os recursos
  (`app/src/main/res/`) e a biblioteca [androidbrowserhelper](https://github.com/GoogleChrome/android-browser-helper)
  do Google (licença Apache 2.0), versão 2.8.0. A `LauncherActivity` dela lê os `meta-data` do manifesto e abre o
  endereço no Chrome. O único código Java do projeto é o teste da abertura (`app/src/test/`), que não entra no APK.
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

A confirmação é o arquivo [`assetlinks.json`](assetlinks.json): o nome do pacote e a impressão digital SHA-256 do
certificado que assina o APK. Ele precisa estar neste endereço:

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
ANDROID_HOME=/caminho/do/sdk ./gradlew assembleRelease
```

O APK sai em `app/build/outputs/apk/release/app-release.apk`, com uns 250 KB: o R8 tira da biblioteca o que o
app não usa. Sem a chave (abaixo), sai `app-release-unsigned.apk`, que o Android não instala.

### Assinar

O `app/build.gradle.kts` lê a chave de `android/keystore.properties`:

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

`versionName` 1.0.1 e `versionCode` 2, em `app/build.gradle.kts`. É a versão desta casca, não a da Trilha, que
aparece em Ajustes → Sobre. A cada APK novo, some 1 em `versionCode`: o Android recusa instalar por cima um número
menor.

| Versão | O que mudou |
| --- | --- |
| 1.0 (`versionCode` 1) | A primeira. Fechava ao abrir: faltava a `ManageDataLauncherActivity` no manifesto |
| 1.0.1 (`versionCode` 2) | Declara a `ManageDataLauncherActivity`. Mesma chave: instala por cima do 1.0 |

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

O Android 17 só deixa um app falar com os outros aparelhos do Wi-Fi com a permissão "Dispositivos por perto". Quem
abre as conexões da Trilha é o Chrome, então a permissão é a do **Chrome**: declarar `ACCESS_LOCAL_NETWORK` neste
manifesto não mudaria nada, e nenhum APK novo é preciso. O site pede a permissão quando ela falta (`js/rede.js`;
`docs/ARQUITETURA.md`, 16.12).

## O que foi conferido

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

**Não conferido:** abrir o APK num Android de verdade ou num emulador. A máquina onde ele foi gerado não tem
virtualização, e sem ela o emulador não roda. O teste da abertura chega até o pedido ao Chrome; o resto (o Chrome
abrir o site, sem a barra de endereço) só se vê no celular.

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
| `app/src/test/java/io/github/halgazark/trilha/` | O teste da abertura: `AberturaTest.java`, o Chrome de mentira (`ChromeFalso.java`) e o PackageManager com a regra do Android (`PacotesComoNoAndroid.java`). Não entram no APK |
| `assetlinks.json` | A confirmação do site. A cópia no ar fica em `https://halgazark.github.io/.well-known/assetlinks.json`, no repositório `Halgazark.github.io` |

(`res/` é `app/src/main/res/`.)

## Trocar o endereço do site

Troque o endereço nestes lugares:

- em `res/values/strings.xml`: `endereco`, e o `site` dentro de `asset_statements` (só a origem, sem a pasta);
- em `app/src/main/AndroidManifest.xml`: o `host` e o `pathPrefix` do filtro de links;
- em `res/xml/atalhos.xml`: os três endereços.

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
- [Robolectric](https://robolectric.org): o Android simulado do teste da abertura.
