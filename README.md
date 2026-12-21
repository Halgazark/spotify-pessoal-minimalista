# Trilha

Player de música pessoal que roda no navegador. Você adiciona os seus arquivos (MP3, FLAC, M4A, OGG, Opus, WAV) e ouve por álbuns, artistas, playlists e busca, com a cara de um app de streaming. A diferença: é a **sua** coleção, sem servidor, sem conta e sem nada sair do seu computador.

- **Sem instalação e sem build:** é HTML, CSS e JavaScript puros. Abra o `index.html` e pronto.
- **App de celular e de computador:** publicado num endereço `https` (o GitHub Pages é grátis), vira um app instalável no Android, no iPhone e no Windows, com ícone próprio, janela só sua e funcionando sem internet. Veja [Instalar no celular e no Windows](#instalar-no-celular-e-no-windows).
- **Local de verdade:** metadados, capas, playlists e (no modo cópia) o áudio ficam no IndexedDB do navegador. Nada é enviado para a internet e o app não faz nenhuma requisição externa: até a fonte (Figtree) vem junto.
- **Interface limpa:** tema claro e escuro automáticos, capas grandes, destaque que ganha a cor da capa que está tocando e layout próprio para computador, tela média e celular.
- **Artistas como no Spotify:** "A; B", "A feat. B" e participações no título viram artistas separados, cada um com página; duplas como "Jorge & Mateus" ficam inteiras.
- **Retrospectiva particular:** a trilha sonora do seu ano, que dá o nome ao app. É como as retrospectivas de fim de ano dos serviços de streaming, só que a qualquer hora e para qualquer período, calculada no seu navegador.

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
| Tocando agora | Tela cheia com capa grande, letra sincronizada (clique num verso para pular), fila e detalhes do arquivo |
| Início | Saudação, atalhos para o que você ouviu, "Mix do dia" (muda a cada dia), novos na coleção, mais tocados, redescubra, seus artistas |
| Retrospectiva | Tempo ouvindo, músicas, artistas e álbuns mais tocados, horário e dia da semana preferidos, linha do tempo e destaques (maior sequência de dias, dia recorde, a música repetida no mesmo dia, a descoberta do período, seu gênero). Por ano, últimos 30 dias ou desde o começo. As mais ouvidas tocam com um clique ou viram a playlist "Trilha sonora de 2026" (ou do período escolhido). Gráficos com dica pelo mouse, toque e teclado, e versão em tabela |
| Busca | Ignora acentos ("cancao" acha "Canção"), melhor resultado, músicas, artistas e álbuns |
| Backup | Exporta e restaura curtidas, playlists, contagem de plays, histórico e o diário da Retrospectiva em JSON (sem o áudio) |
| Desempenho | Feito para coleções grandes: com 20 mil músicas, abre em menos de 1 s, cada tela desenha em até 60 ms e a busca responde enquanto você digita |
| Acessibilidade | Tudo funciona pelo teclado, alvos de toque de 44 px, rótulos para leitores de tela, respeita "reduzir movimento" |

Na primeira visita aparecem **6 álbuns de exemplo** com capas desenhadas e músicas sintetizadas pelo próprio navegador (nada é baixado). Eles saem sozinhos quando você adiciona suas músicas e podem voltar em Ajustes.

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
- **Sem internet:** depois da primeira abertura, o app abre e toca sem internet.
- **Atualizar:** quando os arquivos do endereço mudam, o app pega a versão nova na próxima vez que abrir com internet (no GitHub Pages, pode levar até uns 10 minutos). Não precisa reinstalar. A versão aparece em **Ajustes → Sobre**.
- **Nome e ícone novos no Windows** (como na troca de Vitrola para Trilha): o navegador pede a sua confirmação. A janela da Trilha mostra **Atualização de aplicativo disponível** no canto de cima; clique, confira o nome e o ícone novos e aceite. Até lá, o menu Iniciar e a barra de tarefas mostram os antigos. Não desinstale para trocar o nome: a desinstalação pode apagar a biblioteca e o histórico.
- **Desinstalar:** no Windows, clique com o botão direito na Trilha do menu Iniciar → **Desinstalar**; no Android, toque e segure o ícone → **Desinstalar**. O navegador pode perguntar se apaga também os dados (biblioteca e histórico).

**Cuidados**

- **iPhone e iPad:** aberto pela Tela de Início, o iOS pode pausar a música quando a tela bloqueia ou quando você muda de app. É uma limitação antiga do iOS com apps da web ([WebKit, bug 198277](https://bugs.webkit.org/show_bug.cgi?id=198277)). Para ouvir com a tela bloqueada, use a Trilha numa aba do Safari: lá a música continua, com os controles na tela de bloqueio. Só que o Safari pode apagar os dados de um site que fica 7 dias de uso do Safari sem ser aberto ([Apple Developer Forums](https://developer.apple.com/forums/thread/710157)); o app da Tela de Início conta os dias à parte. Se for usar pelo Safari, abra a Trilha por lá pelo menos uma vez por semana e mantenha um backup.
- **Cada endereço tem a própria biblioteca.** As cópias da Trilha abertas como arquivo, como artefato do Claude e no seu endereço `https` não enxergam as músicas umas das outras. Para levar curtidas, playlists e histórico: **Ajustes → Exportar backup** no antigo e **Restaurar backup** no novo; depois adicione as músicas de novo, e elas são reconhecidas pelo caminho e pelo tamanho do arquivo. No computador e no Android, o app instalado e a aba do navegador no mesmo endereço dividem a biblioteca; no iPhone, o app da Tela de Início tem a dele.
- **Firefox no computador** não instala apps da web: use o Chrome ou o Edge.
- **Alternativa no computador:** aberta como artefato no app do Claude para computador, a Trilha também oferece **Ajustes → Aplicativo → Instalar como app** (com controles na barra de menus). Esse app tem a biblioteca separada da do navegador.

### Adicionar músicas

Use o botão **Adicionar** (pasta ou arquivos) ou arraste arquivos e pastas para a janela. A Trilha guarda o áudio de um de três jeitos, escolhidos sozinhos:

| Modo | Quando | O que acontece |
| --- | --- | --- |
| **Pasta vinculada** | Chrome ou Edge, com a Trilha aberta como página principal (arquivo local ou servidor) | O app guarda só o "endereço" da pasta e lê os arquivos onde estão. Não ocupa espaço. O navegador pede para confirmar o acesso a cada sessão. Em Ajustes dá para "Ler de novo" (pega músicas novas e tira as apagadas) ou desvincular. |
| **Cópia no navegador** | Demais casos (inclusive dentro de um artefato) | Os arquivos são copiados para o IndexedDB e ficam disponíveis sempre, mesmo sem a pasta. |
| **Só nesta sessão** | Quando não cabe no espaço livre ou a pessoa escolhe | Nada é copiado. Na próxima visita as músicas aparecem como indisponíveis até a pasta ser adicionada de novo. Curtidas, playlists e contagens continuam guardadas. |

Se a importação passar de 2 GB, ou do espaço livre, o app pergunta qual modo usar.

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
| Shift + ↑ ↓ | Volume |
| M / S / R / L / Q / F | Silenciar / aleatório / repetir / curtir / fila / tela cheia |
| / ou Ctrl + K | Buscar |
| Alt + ← → | Voltar ou avançar entre telas |
| ↑ ↓ e Enter | Escolher e tocar numa lista |
| Shift + F10 | Menu da música selecionada (Delete tira da playlist, Alt + ↑ ↓ reordena) |
| Esc | Fechar menus, painéis e a tela cheia |
| ? | Ver todos os atalhos |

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
- O app instalado guarda uma cópia dos **arquivos do próprio app** (código, fonte e ícones) para abrir sem internet. As músicas não passam por essa cópia.
- Em **Ajustes** você vê o espaço usado e pode exportar um backup, restaurar um backup, desvincular pastas, apagar só o histórico de escuta (o diário da Retrospectiva) ou limpar tudo.
- A Retrospectiva é calculada aqui mesmo, a partir de um diário de escuta guardado no navegador: música, momento e quanto tempo foi ouvido. Nada sai do computador.
- O backup em JSON não leva o áudio. Ao restaurar, as músicas são reconhecidas pelo id ou pelo caminho e tamanho do arquivo.
- Títulos e nomes vindos dos arquivos são sempre tratados como texto (escapados). Um título como `<script>` aparece escrito, sem executar.

## Estrutura do projeto

```
README.md           este arquivo
AGENTS.md           guia para IAs: regras, mapa dos arquivos, modelo de dados, eventos, receitas
index.html          casca estática: barra lateral, topo, área principal, fila, player, tela "tocando agora"
manifest.json       manifesto do app instalável: nome, ícones, cores, atalhos, arquivos de áudio que ele abre
sw.js               service worker: guarda os arquivos do app para abrir sem internet (rede primeiro)
css/app.css         todo o visual (tokens de cor, layout, componentes, quebras de tela)
fonts/              a fonte Figtree (woff2) e a licença dela (OFL.txt)
icons/              ícones do app: SVG, 192 e 512 px (normal e "maskable"), Apple e favicon
js/util.js          utilidades (V.u), ícones SVG e o barramento de eventos V.on / V.emit
js/store.js         IndexedDB (V.store), com reserva em memória
js/tags.js          leitor de tags e duração (V.tags): MP3, FLAC, OGG/Opus, MP4/M4A, WAV
js/library.js       biblioteca (V.lib): importação, índices, busca, curtidas, playlists, backup
js/retro.js         Retrospectiva (V.retro): diário de escuta, períodos e as contas do resumo
js/player.js        player (V.player): um <audio>, contexto, fila, modos, Media Session, estado salvo
js/demo.js          álbuns de exemplo (V.demo): capas em canvas e áudio sintetizado
js/ui.js            peças de interface (V.ui): navegação, lista virtual, menus, diálogos, barra, fila
js/views.js         as telas (V.views): início, busca, álbuns, artista, playlists, Retrospectiva, ajustes...
js/platform.js      integração opcional com a plataforma de artefatos do Claude (V.plat)
js/pwa.js           app instalável (V.pwa): registra o sw.js, botão "Instalar", "Abrir com" e atalhos do ícone
js/app.js           inicialização, cliques, atalhos de teclado, arrastar e soltar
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

O primeiro confere funções puras da biblioteca: leitura do caminho (inclusive as pastas "Álbum - Artista"), LRC, qualidade, agrupamento de álbuns, separação de artistas, coletâneas, uma biblioteca enorme sem tags e a correção das músicas lidas antes da 1.3.1 (105 verificações). O segundo confere a Retrospectiva: diário de escuta, períodos, as contas do resumo, backup (inclusive os feitos com os nomes antigos) e as corridas entre carregar, apagar e ouvir (59 verificações). Precisam só do Node 18+.

```bash
python3 tests/make_fixtures.py /tmp/fixtures
```

```bash
node tests/tags.test.mjs /tmp/fixtures
```

O primeiro comando gera 21 arquivos de áudio de teste; o segundo confere o leitor de tags contra eles e contra mais 4 arquivos montados no próprio teste (o campo `ARTISTS`). Precisa de `ffmpeg`, `mutagen` e `pillow` (`pip install mutagen pillow`) e do Node 20 ou mais novo.

```bash
node tests/e2e.mjs /tmp/fixtures /tmp/capturas
```

Teste de ponta a ponta num Chromium de verdade (89 etapas): tocar, fila, curtidas, playlists, busca, letra, backup, importação dos arquivos de teste, recarregar no meio da música, pasta vinculada, Retrospectiva com um ano de escuta, celular, tema claro, tela média, teclado, as correções da revisão e os artistas separados (com o submenu "Ir para o artista" e a biblioteca antiga se arrumando ao abrir, inclusive uma música numa pasta "Álbum - Artista" repetida). Também testa o app instalável: o Chrome o considera instalável; ele abre sem internet (inclusive numa subpasta de um servidor que troca `/index.html` por `/`), pega a versão nova do servidor, recebe músicas pelo "Abrir com" e os atalhos do ícone, explica a instalação no iPhone, reconhece quando está aberto como app e não liga o service worker como arquivo local ou dentro de um iframe. Precisa do Playwright (`npm i -D playwright && npx playwright install chromium`). As capturas de tela vão para a segunda pasta.

```bash
node tests/estresse.mjs 400 1
```

Teste de estresse: centenas de cliques, toques, teclas, rolagens e buscas aleatórios (mas repetíveis pela semente, o segundo número) no computador, no celular e numa tela média clara. Falha se aparecer erro no console ou se o player apontar para uma música que não existe mais. Foi ele que achou o erro da lista ao rolar a busca até o fim, corrigido na 1.2.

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

- `trilha-1.3.1.zip`: o projeto inteiro (código, documentação, testes, fontes e ícones), para quem aceita `.zip`;
- `trilha-1.3.1-para-ia.md`: a documentação e todo o código num arquivo de texto só, para IAs que não aceitam `.zip` (as imagens e as fontes ficam só no `.zip`). O script mostra o tamanho em tokens (hoje, por volta de 200 mil). Se a IA tiver um limite menor, mande o `AGENTS.md` e só os arquivos da parte que vai mudar.

Para uma versão nova, passe o número: `python3 tools/empacotar.py 1.4`.

Comece a conversa com algo como:

> Esta é a Trilha, um player de música local em HTML/CSS/JS puros (até a versão 1.2, chamada Vitrola). Leia `AGENTS.md` (regras, mapa dos arquivos, modelo de dados, eventos) e depois `docs/ARQUITETURA.md`. Rode `node tests/library.test.mjs` antes e depois de mudar algo.

## Créditos

Ideias de interface e de organização vieram de projetos abertos como Navidrome, Swing Music, Koel, Feishin, Museeks, Dopamine, Auxio e Diffuse. A lista completa está em [`docs/REFERENCIAS.md`](docs/REFERENCIAS.md). Todo o código da Trilha é original; nada foi copiado desses projetos.
