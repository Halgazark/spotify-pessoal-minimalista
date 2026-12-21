# AGENTS.md: guia para IAs que forem trabalhar na Trilha

Leia este arquivo inteiro antes de mudar qualquer coisa. Ele é a fonte de verdade sobre regras, estrutura e convenções. Detalhes de fluxo estão em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) e o visual em [`docs/DESIGN.md`](docs/DESIGN.md).

## Resumo

1. **O que é:** um player de música pessoal que roda no navegador. A pessoa adiciona os próprios MP3/FLAC/M4A/OGG/Opus/WAV e ouve por álbuns, artistas, playlists e busca.
2. **Como é feito:** HTML, CSS e JavaScript puros, **sem build, sem dependências e sem servidor**. Abre direto do `index.html` (inclusive por `file://`). Num endereço `https` (GitHub Pages, por exemplo), vira app instalável (PWA) no celular e no computador, que abre sem internet: `manifest.json`, `sw.js` e `js/pwa.js`.
3. **Onde ficam os dados:** no IndexedDB `vitrola` do navegador (metadados, capas, letras, playlists e, no modo cópia, o próprio áudio). Nada sai do computador, a não ser os nomes usados na busca opcional de fotos e capas (versão 1.4, desligada no começo).
   - O app se chamava **Vitrola** até a versão 1.2 e virou **Trilha** na 1.3 (a primeira publicação da 1.3, por algumas horas, se chamou **Onda**). Os nomes internos `vitrola` ficaram de propósito: o banco IndexedDB, a chave `localStorage` `vitrola:player`, o cache do service worker e o id `vitrola-musica` do seletor de pasta. **Não troque:** a pessoa perderia a biblioteca, o estado do player ou a pasta lembrada. Backups com `app: 'vitrola'` ou `'onda'` continuam aceitos.
4. **Como o código se fala:** cada arquivo de `js/` pendura um módulo em `window.V` (`V.u`, `V.store`, `V.tags`, `V.lib`, `V.art`, `V.retro`, `V.player`, `V.demo`, `V.ui`, `V.views`, `V.fluxo`, `V.plat`, `V.pwa`). Os módulos conversam por eventos (`V.on` / `V.emit`).
5. **Duas interfaces (versão 1.4):** a **Clássica** (barra lateral, telas, player embaixo) e o **Fluxo** (`js/fluxo.js`), em tela cheia por cima dela. A pessoa escolhe em Ajustes, pela tecla V ou pelos botões de onda e "Clássica".
6. **Idioma:** toda a interface, os comentários e os documentos estão em português do Brasil.

## Regras de ouro

1. **Sem build e sem dependências.** Nada de npm, bundler, framework ou `import`/`export` no app: módulos ES não carregam por `file://`. Cada arquivo de `js/` é uma função autoexecutável no formato `(() => { const V = window.V; ... V.algo = {...}; })();`.
2. **Ordem de carregamento** (no fim do `index.html`): `util → store → tags → library → artwork → retro → player → demo → ui → views → fluxo → platform → pwa → app`. No topo de um arquivo (na hora em que ele carrega) só se pode usar os módulos que vieram antes. Dentro de funções chamadas depois do boot, qualquer módulo pode ser usado.
3. **Escape de HTML.** Todo texto que vem de arquivo ou da pessoa (título, artista, álbum, nome de arquivo, nome de playlist, letra) passa por `u.esc()` antes de entrar em `innerHTML`, ou vai por `textContent`. O teste de ponta a ponta importa um arquivo com título `<img src=x onerror=...>` e falha se ele executar.
4. **Sem `alert`, `confirm` e `prompt`** (a plataforma de artefatos bloqueia). Use `UI.dialog`, `UI.confirmDlg`, `UI.promptDlg` e `UI.toast`.
5. **Texto da interface em pt-BR**, direto e simples, sem jargão técnico (veja "Tom do texto" em `docs/DESIGN.md`).
6. **Acessibilidade não é opcional:**
   - alvos de toque de pelo menos 44 px;
   - foco visível;
   - `aria-label` em todo botão que só tem ícone;
   - `role="switch"` com `aria-checked` nas chaves liga/desliga;
   - tudo precisa funcionar pelo teclado;
   - respeite `prefers-reduced-motion`.
7. **Cores só por tokens CSS** (`--bg`, `--ink`, `--accent`...), definidos com `light-dark()` em `css/app.css`. Não crie cor solta. Não use nada que lembre a marca de um serviço real (nome, logo, o verde do Spotify).
8. **Navegação só com âncoras simples.** As únicas URLs com `#` são as telas de primeiro nível: `#inicio`, `#busca`, `#retrospectiva`, `#biblioteca`, `#albuns`, `#artistas`, `#musicas`, `#curtidas`, `#playlists`, `#ajustes`.
   - Telas de detalhe (álbum, artista, playlist, gênero, década, mix) **não** ganham âncora própria: ficam no histórico interno `UI.hist`.
   - Motivo: a plataforma de artefatos só aceita `#nome` simples.
9. **Local-first e sem rede.** Nenhuma requisição leva dados da biblioteca, e o app não pede nada de fora para funcionar: a fonte Figtree está em `fonts/` (licença SIL OFL, em `fonts/OFL.txt`). Não acrescente CDN, fonte ou script de outro endereço: além da privacidade, o app instalado precisa abrir sem internet.
   - **A única exceção é a busca de fotos e capas** (`js/artwork.js`, versão 1.4): opcional e desligada no começo. Ela manda ao Deezer só nomes (artista, álbum, título de música), de dentro de um `iframe` com `sandbox="allow-scripts"` (outra origem, sem acesso ao IndexedDB nem ao DOM do app), e só aceita endereços de imagem do servidor de imagens do Deezer (`L.webOk`). Detalhes em "Fotos e capas da internet (versão 1.4)", no fim deste arquivo.
   - Não acrescente outra fonte de imagens ou de dados sem a pessoa pedir.
10. **Código original.** Os projetos de `docs/REFERENCIAS.md` foram só inspiração, e vários são GPL ou AGPL: **não copie código deles**.
11. **Testes passando antes e depois.** Mudou leitura de caminho, LRC ou agrupamento de álbuns? Acrescente um caso em `tests/library.test.mjs`. Mudou o leitor de tags? Acrescente um arquivo em `tests/make_fixtures.py`.
12. **Chromium em contêiner precisa de locale UTF-8** (`LANG=C.UTF-8`). Sem isso, arquivos com acento no caminho chegam com tamanho 0. O `tests/e2e.mjs` já cuida disso, e o app recusa arquivos de 0 byte com erro.
13. **Bibliotecas grandes (20 mil músicas ou mais) precisam continuar leves.** Meça com `node tests/perf.mjs` antes e depois de mexer em `L.rebuild`, na busca, nas ordenações ou nas contas da Retrospectiva.
    - Nunca chame `toLocaleString` com opções (nem crie `Intl.*`) em código que roda uma vez por música: crie o formatador uma vez só, fora da função. Um único `toLocaleString` em `quality()` custava mais que todo o resto de `L.rebuild`.
    - Os campos de texto de uma música (título, artistas, álbum, gênero, ano, nome do arquivo) **nunca mudam no lugar**: reler o arquivo cria outro objeto. O texto da busca fica guardado por objeto (`WeakMap` em `library.js`) e depende disso.
    - `u.norm` guarda os textos curtos já convertidos. Use-o à vontade.
    - Durante uma importação, os índices são refeitos no máximo a cada 2 s, e a tela só se redesenha quando a pessoa para de rolar ou digitar.
14. **Contagem de plays e diário de escuta andam juntos.** Uma música conta uma vez por audição (regra em `player.js`). Recarregar a página no meio dela continua a mesma audição; voltar ao começo ou repetir abre uma audição nova. Detalhes em `docs/ARQUITETURA.md`, seção 5.5.
15. **App instalável: rede primeiro.** O `sw.js` responde com a rede e usa a cópia guardada só sem internet ou com o servidor mudo por 4 s.
    - Não troque por "cache primeiro": a versão nova deixaria de aparecer sozinha, e não há número de versão para lembrar de trocar.
    - **Arquivo novo no app** (script, folha de estilo, ícone, fonte) entra na lista `SHELL` do `sw.js`, e script novo também no `index.html`. O teste de ponta a ponta confere `SHELL` contra as pastas.
    - O service worker só é registrado em `https` ou `localhost`, na janela principal e fora da plataforma do Claude (`js/pwa.js`). Por `file://` e dentro do artefato, nada disso liga.
    - Numa navegação, a cópia guardada sai por `saved()`, que tira a marca de redirecionamento. Servidores como o Cloudflare Pages trocam `/index.html` por `/`, e o navegador não abre uma página com uma resposta redirecionada. Não devolva `caches.match(...)` direto numa navegação.
    - Não use `<link rel="preload">` para a fonte: por `file://` o navegador bloqueia esse pedido e o console mostra erro (o `@font-face` sozinho funciona).

## Mapa dos arquivos

| Arquivo | Expõe | Responsabilidade | Funções principais |
| --- | --- | --- | --- |
| `index.html` | | Casca estática: barra lateral, topo, `#view`, fila, barra do player, abas do celular, tela "tocando agora" (`#np`), o Fluxo (`#fx`), `#task`, `#toasts`, `#layer`, `#drop` e os `<input type=file>` escondidos. No `<head>`: manifesto do app, ícones, `theme-color` claro e escuro e as metas do iPhone | Manifesto da plataforma em `#claude-artifacts-manifest` |
| `manifest.json` | | Manifesto do app instalável: nome, ícones (normal e *maskable*), cores, atalhos do ícone (Retrospectiva, Buscar, Curtidas), `file_handlers` (abre MP3, FLAC, M4A, AAC, OGG, Opus e WAV pelo sistema) e `launch_handler` `focus-existing` (uma janela só, um player só). Sem `id` de propósito: a identidade do app é o `start_url` | |
| `sw.js` | | Service worker: na instalação guarda os arquivos de `SHELL`; depois responde rede primeiro, com a cópia de reserva (nas navegações, sem a marca de redirecionamento) | `SHELL`, `WAIT` (4 s), `answer`, `saved` |
| `css/app.css` | | Todo o visual: tokens, layout, componentes, quebras de tela. No topo, o `@font-face` da Figtree | |
| `fonts/` | | Figtree variável em dois recortes woff2: `latin` e `latin-ext`. O `@font-face` declara os pesos de 400 a 800; os arquivos vão de 300 a 900, se um dia precisar (amplie a faixa no CSS). Licença em `OFL.txt` | |
| `icons/` | | Ícones do app: `icon.svg` e `favicon-32.png` (aba), `icon-192/512.png` (normal), `maskable-192/512.png` (com fundo, para recorte do Android), `apple-touch-icon.png` (iPhone). Desenho em `docs/DESIGN.md`, "Ícone do app" | |
| `js/util.js` | `V.u`, `V.on`, `V.emit` | DOM, escape, formatação, hashes, aleatoriedade com semente, cores, ícones SVG e o barramento de eventos | `$`, `$$`, `esc`, `fmtTime`, `fmtBytes`, `plural`, `norm` (sem acento e minúsculo), `cmp`, `hashId`, `hashBytes`, `debounce`, `throttle`, `rng`, `shuffle`, `daySeed`, `dominantColor`, `accentFrom`, `icon(nome)` |
| `js/store.js` | `V.store` | IndexedDB com reserva em memória | `init`, `all`, `get`, `put`, `putMany`, `del`, `delMany`, `clear`, `range(store, de, até)`, `delRange`, `kv(k, padrão)`, `setKv`, `estimate`, `persist`, `persisted`, `persistent` |
| `js/tags.js` | `V.tags` | Leitor de tags e duração sem dependências (ID3, Vorbis, MP4, RIFF). Com o campo `ARTISTS` (um valor por artista), ele substitui `ARTIST` | `parse(blob) → Meta`, `genreName`, `GENRES` |
| `js/library.js` | `V.lib` | Importação, capas, letras, separação de artistas (o critério do Spotify), índices (álbuns, artistas, gêneros, décadas), busca, curtidas, plays, playlists, pastas vinculadas, backup | `splitNames`, `creditsOf`, `creditNames`, `artistsOf`, `artistName`, `importEntries`, `classify`, `fromFileList`, `fromDrop`, `pickRoot`, `scanRoot`, `unlinkRoot`, `rebuild`, `changed`, `search`, `dailyMix`, `rediscover`, `recentSources`, `getFile`, `lyricsOf`, `toggleLike`, `countPlay`, `createPlaylist`..., `exportBackup`, `importBackup`, `load`, `clearListening`, `clearAll` |
| `js/artwork.js` | `V.art` | Fotos de artistas e capas de álbuns pela internet (Deezer), opcional: busca automática, escolha manual ("Trocar foto…", "Trocar capa…"), imagem do computador e as cópias guardadas no aparelho. Os pedidos saem de um `iframe` isolado, em JSONP | `init`, `start`, `setOn`, `run`, `offer`, `statusText`, `pick`, `keep`, `keepAll`, `findArtist`, `findAlbum`, `get`, `fetchBytes`, `available`, `on` |
| `js/retro.js` | `V.retro` | Diário de escuta (um registro por música ouvida, no store `kv`) e as contas da Retrospectiva, puras e testadas | `start`, `progress`, `end`, `flush`, `live`, `resume`, `load`, `clear`, `forget`, `exportData`, `importData`, `periods`, `defaultPeriod`, `bounds`, `topName`, `summarize` |
| `js/player.js` | `V.player` | Um único `<audio>`: contexto, fila manual, aleatório, repetir, volume, ReplayGain, contagem de plays (e o diário), pré-carga, Media Session, estado salvo (com a audição em andamento) | `playContext`, `next`, `prev`, `toggle`, `seek`, `addToQueue`, `playNext`, `upcoming`, `setShuffle`, `cycleRepeat`, `setVolume`, `setRG`, `restore`, `retry`, `time`, `duration`, `isPlaying` |
| `js/demo.js` | `V.demo` | 6 álbuns de exemplo fictícios: capas desenhadas em canvas e áudio sintetizado na hora; letra sincronizada em "Manhã de Domingo" | `install`, `render`, `ALBUMS` |
| `js/ui.js` | `V.ui` (`UI`) | Navegação e histórico, lista virtual de músicas (`VList`), cartões, menus, diálogos, toasts, barra do player, fila, tela "tocando agora", cor dinâmica, fluxo de importação, erros de reprodução | `go`, `step`, `render`, `refresh`, `resolve`, `playCtx`, `mountList`, `menu`, `trackMenu`, `ctxMenu`, `dialog`, `confirmDlg`, `promptDlg`, `toast`, `details`, `applyAccent`, `openNp`, `closeNp`, `importFlow`, `addFolder` |
| `js/views.js` | `V.views` | As telas. Cada uma é `views.nome = (route) => ({ title, html, mount(el) })` | `inicio`, `busca`, `retrospectiva`, `biblioteca`, `albuns`, `album`, `artistas`, `artista`, `musicas`, `curtidas`, `playlists`, `playlist`, `genero`, `decada`, `mix`, `ajustes`; também define `UI.setSort`, `UI.setQuery`, `UI.KEYS`, `UI.keysHTML`, `UI.retroPeriod`, `UI.retroSave`, `UI.retroIds`, `UI.vizTable` |
| `js/fluxo.js` | `V.fluxo` | O Fluxo, a interface alternativa em tela cheia: campo de cor tirado da capa, a onda da música como barra de progresso (decodificada do arquivo), título e letra sincronizada, e o "rio" do que ouvir. As contas não usam o DOM e têm teste no Node | `show(on, { instant, restore })`, `setLayout(v, { tell })`, `chip(aba, foco)`, `state()`, `on`, `tab`; contas: `peaks`, `calmWave`, `sample`, `lineAt`, `fieldColors`, `titleSize`, `blend` |
| `js/platform.js` | `V.plat` | Integração opcional com a plataforma de artefatos do Claude (`window.claude`): downloads, app de desktop, exportar, recarga a quente | `exportBackup`, `saveFile`, `initDesktop`, `trayToggle`, `install`, `applyHot` |
| `js/pwa.js` | `V.pwa` | App instalável: registra o `sw.js`, preenche "Ajustes → Aplicativo" (botão Instalar, caminho no iPhone, "você está no app") e recebe músicas e atalhos vindos do sistema (`launchQueue`) | `start` (chamado no boot), `install`, `openFiles(files)`, `launch(params)`, `usable`, `standalone()` |
| `js/app.js` | | Boot, cliques (`data-go` e `data-act` → mapa `ACT`), atalhos de teclado, arrastar e soltar. Publica `UI.TOP` (as telas de primeiro nível) | `boot`, `ACT`, `grant` |
| `tests/library.test.mjs` | | Funções puras: caminho, LRC, qualidade, agrupamento de álbuns, separação de artistas e coletâneas | |
| `tests/retro.test.mjs` | | Diário e contas da Retrospectiva: totais, rankings, destaques, fusos e horário de verão, backup, apagar e as corridas entre leitura, gravação e retomada | |
| `tests/artwork.test.mjs` | | Fotos e capas com respostas do Deezer simuladas: como confere artista e álbum, fila de pedidos, escolhas, cópias no aparelho (fila, falhas, pausa) e backup | |
| `tests/fluxo.test.mjs` | | As contas do Fluxo: onda (`peaks`), ondulação regular, `sample`, linha da letra (`lineAt`), cores do fundo e tamanho do título | |
| `tests/perf.mjs` | | Mede o desempenho com uma biblioteca sintética (padrão: 20 mil músicas) | |
| `tests/make_fixtures.py` | | Gera 21 arquivos de áudio de teste e `expected.json` | |
| `tests/tags.test.mjs` | | Confere `V.tags.parse` contra os arquivos gerados, e o campo `ARTISTS` em MP3, FLAC e M4A montados byte a byte | |
| `tests/e2e.mjs` | | Ponta a ponta no Chromium via Playwright | |
| `tests/estresse.mjs` | | Estresse: centenas de ações aleatórias, repetíveis pela semente, no computador, no celular e numa tela média clara. Falha com erro no console, dois menus abertos, tela de erro, volume inválido ou player apontando para música que não existe | |
| `tools/empacotar.py` | | Ferramenta de entrega, fora do app: gera `dist/trilha-<versão>.zip` e `dist/trilha-<versão>-para-ia.md` (tudo num arquivo de texto). Veja "Entregar uma versão" | |
| `tools/icones.mjs` | | Ferramenta, fora do app: gera `icons/icon.svg` e os PNG a partir de um desenho só (a onda branca sobre o coral). Precisa do Playwright. Veja `docs/DESIGN.md`, "Ícone do app" | |

## Modelo de dados

### Música (`track`)

Guardada no store `tracks` e mantida em `L.tracks` (um `Map` de id para track).

| Campo | Tipo | Observação |
| --- | --- | --- |
| `id` | string | `'t' + hashId(...)`. Dentro de pasta: `'p:' + caminho em minúsculas`. Arquivo solto: `'f:' + caminho + '\|' + tamanho`. Assim, adicionar a mesma pasta de novo reconhece as mesmas músicas. |
| `path`, `name` | string | Caminho relativo (`Pasta/Álbum/01 - Faixa.flac`) e nome do arquivo |
| `size`, `mtime` | number | Tamanho e data do arquivo. Se os dois não mudarem, a reimportação **não relê as tags** |
| `added` | number | Quando entrou na biblioteca (ms) |
| `title`, `artists[]`, `albumArtist`, `album`, `year`, `track`, `trackTotal`, `disc`, `discTotal`, `genre`, `compilation` | | Das tags. Sem tags, vêm do caminho (`fromPath`). `artists[]` já vem separado pelas regras 1 a 3 de "Artistas" (abaixo), na importação e de novo em `L.load()`. Para exibir e agrupar, use `L.artistsOf(t)`, nunca `t.artists` direto |
| `duration` | number | Segundos |
| `codec`, `sampleRate`, `bits`, `channels`, `bitrate`, `lossless` | | Qualidade técnica. `quality(t)` monta "FLAC · 24-bit/96 kHz" |
| `rgTrack`, `rgAlbum` | number ou undefined | ReplayGain em dB |
| `cover` | string ou null | Id da capa (`'c' + hashBytes`), no store `covers`. Faixas com a mesma imagem dividem o registro |
| `lyr` | 0, 1 ou 2 | 0 sem letra, 1 letra simples, 2 letra sincronizada (LRC). O texto fica no store `lyrics` |
| `plays`, `lastPlayed` | number | Uma música conta como ouvida depois de min(30 s, max(5 s, metade da duração)) |
| `liked` | number | 0 ou o momento da curtida (ordena as Curtidas) |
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
- 4 depende da biblioteca inteira: `rebuild()` refaz o conjunto de nomes conhecidos e grava em `L.credits` só as músicas que mudam. Antes da conta, saem do conjunto os nomes compostos de outros nomes conhecidos: "(feat. Biffe & Hakuro)" no título de uma música põe "Biffe & Hakuro" na lista dela, e com ele "Massaru, Biffe & Hakuro" virava Massaru e "Biffe & Hakuro" (a divisão em menos partes) em vez dos três. Uma passada basta: as partes de um composto também se dividem em nomes que ficam.
- **Use sempre `L.artistsOf(t)`** (nomes) ou `L.artistName(t)` (texto "A, B"). `L.primary(t)` é o primeiro nome; `L.splitArtists` ficou como sinônimo de `artistsOf`.
- O campo de tag `ARTISTS` (um valor por artista, do MusicBrainz Picard e outros) substitui `ARTIST` em `tags.js`. Ele só vale para músicas lidas a partir da 1.3: arquivos já importados e não modificados não são relidos, e não houve troca de versão do track para forçar a releitura (numa pasta vinculada, isso releria a coleção inteira na abertura seguinte, sem ganho para quem não usa esse campo).
- Na interface, cada nome é um link; "Ir para o artista" abre um submenu quando há mais de um. A página de quem só participa mostra o álbum em "Aparece em".
- Mexeu nas regras? Acrescente casos em `tests/library.test.mjs` (blocos "regras 1 e 2", "participação no título", "regra 4" e "coletânea") e rode `node tests/perf.mjs`.

### Arquivos sem tags: o caminho

`L.fromPath(caminho, artistasDasTags)` tira do caminho o que falta nas tags, e `L.fileTitle(pi, artistasDasTags)` escolhe o título pelo nome do arquivo. As regras, todas em `library.js`:

- Pasta de disco (`CD2`, `Disco 2`, `Vol. 2`) vira o número do disco e sai do caminho. Pastas de nome genérico (`GENERIC`: "Música", "Downloads", "Álbuns"...) não contam como artista nem como álbum.
- Nome do arquivo: "1-04 Título" (disco e faixa), "03 - Título", "Artista - Título" e "Artista - 07 - Título". Em "01 - Fulano - Título", Fulano só sai do título se for o artista (o da pasta ou um das tags); senão o título fica inteiro ("05 - Intro - Reprise").
- Ano no nome da pasta do álbum: "Álbum (2003)", "Álbum [2003]" e "2003 - Álbum".
- Pasta "X - Y": o artista é o lado que está nas tags do arquivo, o do nome do arquivo ou o da pasta de cima, nessa ordem ("Jean - Yebba/Yebba - Música.mp3" → Yebba, álbum Jean). Sem pista, vale "Artista - Álbum" quando não há pasta de artista acima; com uma, ela é o artista e o nome inteiro é o álbum ("Pink Floyd/Live - 1994").
- "X - Y/X - Y/" (um `.zip` extraído numa pasta de mesmo nome) conta uma vez. "Artista/Artista/", sem traço, continua artista e álbum: é o álbum com o nome do artista.

**Biblioteca gravada com as regras antigas (correção da 1.3.1).** Arquivos que não mudaram não são relidos, então `L.load()` refaz uma vez, sem ler os arquivos, o que as regras novas mudam (`repath`). Para cada música, compara o que as regras de antes tiravam do caminho (`fromPath(caminho, null, true)`: o terceiro parâmetro, `v1`, desliga as regras novas) com o que as novas tiram. Muda só o campo igual ao que as regras de antes dariam, ou seja, que veio do caminho; os artistas só mudam se nenhum deles veio das tags. Os artistas da música servem de pista para o lado do artista numa pasta "X - Y", como as tags numa importação, menos quando nada na música indica tags (título, artistas e álbum iguais ao que o caminho dava, sem gênero, artista do álbum nem totais, e faixa, disco e ano iguais aos do caminho). Por isso, uma música com alguma tag mas sem a de artista pode ficar como estava: não dá para saber se o artista igual ao das regras de antes veio de uma tag. As músicas alteradas são gravadas e só depois a chave `kv` `pathRules` recebe `PATH_RULES` (hoje 2); com ela gravada, a conta não roda mais. Numa biblioteca de 20 mil músicas com muitos " - " nos nomes, a conta leva uns 75 ms, uma vez só.

Limite conhecido: uma tag idêntica ao que as regras de antes tirariam do caminho (um álbum marcado "Jean - Yebba" dentro da pasta "Jean - Yebba") é tratada como vinda do caminho. Se o arquivo mudar e for relido, a tag volta a valer.

Mexeu nessas regras de novo? A comparação precisa do resultado da versão anterior: troque o `v1` por um número de versão, suba `PATH_RULES` e acrescente casos ao bloco "fromPath" de `tests/library.test.mjs` (inclusive os de carga, com `L.repath`).

### IndexedDB (`vitrola`, versão 1)

| Store | Chave | Valor |
| --- | --- | --- |
| `tracks` | `id` | A música (acima) |
| `media` | `id` | `{ id, blob }` (cópia) ou `{ id, handle }` (`FileSystemFileHandle`) |
| `covers` | `id` | `{ id, thumb: Blob 360 px, full: Blob 960 px ou null, color: [r, g, b] }`. Também guarda as cópias das imagens da internet e as imagens escolhidas do computador (`L.coverFromBytes`) |
| `lyrics` | `id` | `{ id, text }` (LRC ou texto simples) |
| `playlists` | `id` | `{ id, name, ids[], created, updated }`. A ordem de `ids` é a ordem da playlist; repetições são permitidas |
| `roots` | `id` | `{ id, name, handle, added }`: pastas vinculadas |
| `kv` | `k` | `{ k, v }`: chaves na tabela abaixo |

Se o IndexedDB não abrir em 5 segundos (modo privado, frame sem armazenamento), `store.js` passa a usar `Map`s em memória e `V.store.persistent` fica `false`. A interface avisa que a biblioteca dura só até fechar a página.

| Chave `kv` | Valor |
| --- | --- |
| `settings` | `{ dynColor, webArt, layout }`: destaque com a cor da capa; busca de fotos e capas (`true`, `false` ou ausente, enquanto a pessoa não decidiu: aí a tela Artistas oferece a busca); a interface que abre com o app (`'classica'` ou `'fluxo'`) |
| `sorts` | `{ albuns, artistas, musicas }`: ordenação escolhida em cada tela |
| `player` | `{ ctx, queue, fromQueue, current, shuffle, repeat, volume, muted, rg, pos, heard, at }`. `heard = { id, at, s }` é a audição da música atual que já contou: ao recarregar, ela continua em vez de contar de novo |
| `pos` | `{ id, t }`: posição na música atual, gravada a cada 5 s |
| `history` | `[{ id, at, src }]`, gravado na hora a cada música que conta |
| `play:<momento>:<id>` | Um registro do diário de escuta: `{ id, at, s, ti, ar, al }` (momento em ms com 13 dígitos, para a ordem das chaves ser a do tempo). Veja `js/retro.js` |
| `retroSeeded` | `true` depois que o diário começou pelo histórico recente da 1.0 (acontece uma vez só) |
| `demoDone` | `true` depois que os exemplos foram instalados uma vez (não voltam sozinhos) |
| `pathRules` | Versão das regras de caminho (`PATH_RULES`, hoje 2) com que as músicas gravadas já foram conferidas. Abaixo dela, `L.load()` refaz uma vez o que tinha vindo do caminho (seção "Arquivos sem tags: o caminho") |
| `tray` | Se os controles na barra de menus estão ligados (app de desktop) |
| `arte:r:<chave do artista>`, `arte:a:<id do álbum>` | Uma imagem escolhida (`js/library.js`, bloco "imagens escolhidas"). Imagem da internet: `{ s, b, by, src: 'deezer', ref, name, how, at, cover? }`, com os endereços de 500 e 1000 px e, depois de baixada, `cover`, o id da cópia no store `covers`. Imagem do computador: `{ cover, by: 'manual', src: 'arquivo', at }`. Volta ao padrão: `{ off: 1, by: 'manual', at }`. A busca não achou: `{ none: 1, by: 'auto', at }` (procura de novo depois de 30 dias). `by: 'manual'` é escolha da pessoa e vale mais que tudo; `'auto'` só preenche o que falta. Todo valor passa por `L.cleanArt` |

**sessionStorage `trilha:fluxo`** (versão 1.4): `'1'` ou `'0'`, se o Fluxo estava aberto nesta aba. Ao recarregar a página (F5), o boot abre o Fluxo de novo se ele estava aberto (e a escolha em Ajustes continua sendo o Fluxo). Numa janela nova, sem o valor, vale a escolha: o Fluxo abre se a âncora for vazia ou `#inicio`.

**localStorage `vitrola:player`** (nome antigo, mantido): cópia do estado do player gravada ao esconder ou fechar a página (`pagehide`, `visibilitychange`). O IndexedDB pode não terminar de gravar nesse momento. Na volta, `P.restore()` usa a cópia mais nova pelo campo `at`.

## Eventos (`V.on(nome, fn)` / `V.emit(nome, dados)`)

| Evento | Dados | Emitido por | Ouvido por |
| --- | --- | --- | --- |
| `library` | | `library.js` (`changed`, agrupado em 60 ms) | `ui.js` (redesenha a tela), `player.js` (some a música atual se foi removida) |
| `import` | `job` = `{ total, done, added, updated, failed, removed?, cancel, quota, mode, rootId, finished? }` | `library.js` (`importEntries`) | `ui.js` (barra de progresso `#task`) |
| `like` | `id` | `library.js` (`toggleLike`) | `ui.js` |
| `playlists` | | `library.js` (qualquer mudança em playlist) | `ui.js` (barra lateral e telas de playlist) |
| `track` | track ou `null` | `player.js` (ao carregar e ao restaurar) | `ui.js` (barra, cartões, fila), `platform.js` (bandeja) |
| `state` | | `player.js` (tocar, pausar, carregando) | `ui.js`, `platform.js` |
| `time` | | `player.js` (`seek`, `timeupdate`) | `ui.js` |
| `volume` | | `player.js` | `ui.js` |
| `queue` | | `player.js` (fila ou contexto mudou) | `ui.js` |
| `mode` | | `player.js` (aleatório ou repetir) | `ui.js` |
| `play-error` | `{ track, code, auto? }`, com `code` = `permission`, `session`, `codec`, `missing` ou `error` | `player.js`, `ui.js` | `ui.js` (toast com a ação certa) |
| `permission` | | `ui.js` (acesso à pasta concedido pelo toast) | ninguém por enquanto (gancho livre) |
| `view` | route | `ui.js` (`render`) | `fluxo.js` (marca a interface escolhida nos botões de Ajustes) |
| `art` | | `library.js` (`setArt`, agrupado em 120 ms; `importBackup`), `artwork.js` (`setOn`) | `ui.js` (redesenha a tela e a barra), `player.js` (capa da notificação do sistema), `fluxo.js` (palco e cartões) |
| `art-progress` | `V.art` | `artwork.js` (andamento da busca automática) | ninguém por enquanto (o texto de Ajustes, `#art-status`, é trocado direto) |
| `fluxo` | `true` ou `false` | `fluxo.js` (`F.show`) | ninguém por enquanto (gancho livre) |
| `settings-mounted` | elemento da tela | `views.js` (Ajustes) | `platform.js` (app de desktop do Claude) e `pwa.js` (app instalável), os dois na seção `#desk-set` |
| `listens-cleared` | | `retro.js` (`clear`) | `player.js` (esquece a audição que retomaria depois de recarregar) |

## Rotas e contextos tocáveis

- **Rota:** `{ v: 'album', id: 'a12ab' }`. `UI.go(rota)` navega, `UI.step(-1 | 1)` volta ou avança, `UI.refresh()` redesenha mantendo a rolagem.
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
- **Tocar:** `UI.playCtx(ctx, { shuffle, index })` toca um contexto. O `src` vai para o histórico e aparece como "Tocando de..." na tela cheia.

## Fluxos principais (resumo)

Os detalhes estão em `docs/ARQUITETURA.md`.

1. **Boot** (`app.js`):
   1. `store.init()`;
   2. lê `settings` e `sorts`;
   3. `L.load()`;
   4. instala os exemplos se a biblioteca está vazia e `demoDone` não existe;
   5. `P.restore()`;
   6. pinta a barra;
   7. `UI.go(âncora ou 'inicio')`;
   8. `V.plat.applyHot()` e `initDesktop()`;
   9. `V.pwa.start()`: passa a receber as músicas e os atalhos que o sistema mandar (app instalado).
2. **Importar.** A entrada pode ser o botão (`<input webkitdirectory>` ou `showDirectoryPicker`) ou arrastar e soltar (`L.fromDrop`). Depois:
   1. `UI.importFlow` escolhe o modo (`copy`, ou `session` se não couber);
   2. `L.importEntries` lê as tags, a capa (embutida ou `cover.jpg` da pasta) e a letra (embutida ou `.lrc`);
   3. grava em lotes, chama `changed()` e emite `import`;
   4. os exemplos saem sozinhos quando entra a primeira música real.
3. **Pasta vinculada** (Chrome/Edge, fora de iframe):
   1. `L.pickRoot()` guarda o handle da pasta;
   2. `L.scanRoot(root)` lê a pasta e importa no modo `link` (`src: 'handle'`);
   3. o que sumiu da pasta é removido.
4. **Tocar:**
   1. `P.playContext(ids, índice, src)` monta a ordem (aleatória ou não);
   2. `load(id)` pede o arquivo a `L.getFile(t)`, que pode pedir permissão à pasta ou sintetizar o exemplo;
   3. cria um `blob:` URL e toca;
   4. com menos de 15 s para o fim, pré-carrega a próxima.
5. **Busca:** `L.search(q)` compara o texto normalizado de cada música (sem acento). Devolve `{ q, top, tracks[], albums[], artists[] }`, com ids nas listas e `top = { type, item }` para o "Melhor resultado".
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
   - no celular só há 4 abas: diga em `TAB` (`js/ui.js`) qual delas acende.

   Se for tela de detalhe: acrescente em `SECTION` (`ui.js`) qual item do menu deve ficar aceso.
4. Link para ela: `<button class="c-link" data-go="minhaTela" data-id="...">`. Não use `href="#..."` em links internos: só as telas de primeiro nível têm âncora.

### Adicionar uma ação de clique
1. Em `js/app.js`, acrescente uma entrada no mapa `ACT`: `'minha-acao': (el, evento) => { ... }`.
2. No HTML: `<button class="ib" data-act="minha-acao" data-id="..." aria-label="...">`. Os parâmetros vão em atributos `data-*`.

Não adicione `addEventListener` por botão: um único ouvinte de clique em `document` despacha tudo.

### Adicionar um ajuste
1. Valor padrão em `UI.settings` (`js/ui.js`).
2. Leitura no `boot()` e gravação em `saveSettings()` (`js/app.js`, também em `UI.saveSettings`). Hoje `saveSettings` grava `dynColor`, `webArt` e `layout`: inclua o campo novo.
3. Linha na tela `views.ajustes` com `.set-row` e uma chave `<button class="sw" role="switch" data-act="toggle-x" aria-checked="...">`.
4. A ação em `ACT` inverte o valor, grava e atualiza `aria-checked`.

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
2. `js/views.js`: uma linha em `KEYS`, que alimenta o diálogo "?" e a tela de Ajustes.
3. `README.md`: a tabela de atalhos.

## Testes

```bash
node tests/library.test.mjs
```

Precisa do Node 18 ou mais novo. Resultado atual: 105 de 105.

```bash
node tests/retro.test.mjs
```

Diário de escuta e contas da Retrospectiva, sem navegador (Node 18 ou mais novo). Resultado atual: 59 de 59.

```bash
node tests/artwork.test.mjs
```

Fotos e capas, sem rede e sem navegador, com respostas do Deezer simuladas: a conferência de artistas e álbuns, a regra do nome sozinho, os valores guardados (`L.cleanArt`, que só aceita endereços do Deezer), o que aparece na tela, as cópias no aparelho, os erros (limite de pedidos, sem internet, resposta estranha), a busca desligada e o backup. Resultado atual: 86 de 86.

```bash
node tests/fluxo.test.mjs
```

Contas do Fluxo, sem navegador: a onda (`peaks`, `calmWave`, `sample`), a linha da letra em cada instante (`lineAt`) e as cores do fundo (`fieldColors`). Resultado atual: 42 verificações.

```bash
python3 tests/make_fixtures.py /tmp/fixtures
```

```bash
node tests/tags.test.mjs /tmp/fixtures
```

Precisa de `ffmpeg`, `pip install mutagen pillow` e Node 20 ou mais novo. Resultado atual: 21 arquivos e mais 4 arquivos montados no próprio teste (o campo `ARTISTS`), 194 verificações.

```bash
node tests/e2e.mjs /tmp/fixtures /tmp/capturas
```

Precisa do Playwright com Chromium. Resultado atual: 106 etapas, sem erros no console. O teste sobe um servidor próprio numa porta livre e cobre:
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
- Fluxo (1.4): escolher em Ajustes e continuar aberto ao recarregar; tocar pelo rio, com a onda do arquivo e a letra sincronizada; a onda como barra de progresso (teclado, clique e dica); abas e cartões pelo teclado e a busca; o menu do cartão e a tecla Q; Esc, o botão Clássica e a tecla V; o nome do artista; janela nova e atalho para uma tela; tela baixa no tema claro, sem nada sobreposto; a fila aberta numa tela média, coberta pelo Fluxo e pela tela cheia; e o celular.

Sem a pasta de fixtures, ele pula a importação. Se ele não achar o Playwright, aponte a variável `PLAYWRIGHT` para o pacote.

Depois de mudar algo visual, olhe as capturas da segunda pasta.

```bash
node tests/estresse.mjs 400 1
```

Estresse com 400 ações por cenário e semente 1 (troque os números para variar). Resultado atual (1.4): sem problemas com as sementes 1 a 5 e 400 ações. Desde a 1.4 ele também aperta V e clica na onda do Fluxo, e confere a cada ação que o Fluxo e a tela cheia nunca ficam abertos juntos, que a Clássica só fica inerte com um deles na frente e que a fila nunca aparece por cima deles.

```bash
node tests/perf.mjs
```

Mede, com 20 mil músicas sintéticas (ou o número passado), quanto levam `L.rebuild`, as ordenações, a busca e as contas da Retrospectiva. Referência num contêiner Linux comum (versão 1.4; a mesma conta varia uns 30% de uma rodada para outra nessa máquina, então compare o antes e o depois rodando os dois alternados, várias vezes):
- refazer os índices: de 90 a 140 ms. A 1.3.1, medida junto e alternada com a 1.4, deu de 90 a 120 ms. A parte nova da 1.4 (`applyArt`, que põe as fotos e capas escolhidas sobre as dos arquivos) leva 0,2 ms sem escolhas e menos de 3 ms com uma imagem da internet em cada um dos 1.910 álbuns e 500 artistas;
- ordenar por artista: uns 40 ms;
- buscar "amor": uns 17 ms;
- Retrospectiva do ano, com 10 mil audições: uns 35 ms;
- a correção única de `L.load()` para bibliotecas gravadas antes da 1.3.1: uns 75 ms com 20 mil músicas cheias de " - " (`repath`, uma vez só).

No navegador, com 20 mil músicas, o app abre em menos de 1 s e cada tela desenha em até 60 ms.

## Entregar uma versão

Com os testes passando:

```bash
python3 tools/empacotar.py 1.4
```

Troque `1.4` pelo número da versão nova; sem número, sai `1.4`. Numa versão nova, troque o número também em "Sobre" (Ajustes, `js/views.js`), no padrão do `tools/empacotar.py` e nos nomes dos arquivos no README. Entregue os dois arquivos que ele cria em `dist/`:
- o `.zip`, com o projeto inteiro;
- o `-para-ia.md`, com tudo num arquivo de texto, para IAs que não aceitam `.zip`.

A pasta `dist/` é gerada e fica fora do git (`.gitignore`): não edite nada nela. O script deixa de fora `dist/`, arquivos e pastas que começam com ponto, `__pycache__` e `node_modules`.

## Integração com a plataforma de artefatos

Tudo em `js/platform.js`, e tudo opcional. Sem `window.claude` (arquivo local, outro servidor), cada recurso some sem erro.

| Recurso | Com a plataforma | Sem a plataforma |
| --- | --- | --- |
| Backup | `claude.use('downloads')` e `save({ filename, data })`; se não houver downloads, oferece copiar o texto | `<a download>` com um `Blob` |
| App de desktop | `claude.use('desktop')`: botão "Instalar como app", ícone do Dock desenhado em canvas e controles na barra de menus (permissão `menu-bar`, declarada no manifesto `#claude-artifacts-manifest` do `index.html`) | Seção escondida |
| Exportar a página | Ouve `claude:export` e entrega todas as linhas da lista atual, não só as desenhadas | Nada |
| Recarga a quente | `claude.hot.snapshot` / `ready` guardam a tela, a busca e se a tela cheia ou o Fluxo estava aberto | Nada |
| Fotos e capas da internet | A busca some: dentro do artefato o navegador bloqueia scripts e imagens de fora (`V.art.available` fica `false`, em `js/artwork.js`). Sobra a troca por uma imagem do computador | Busca no Deezer, se a pessoa ligar |
| Compartilhar | `<claude-share>` no topo | O elemento fica vazio |

O app instalável (PWA) é outra coisa: fica em `js/pwa.js`, funciona fora do Claude e não liga dentro do artefato.

## Limitações conhecidas

- **ALAC** (M4A sem perdas) só toca no Safari. Nos outros navegadores a faixa aparece marcada como "não toca aqui".
- **Pasta vinculada** só no Chrome e no Edge, com o app aberto como página principal. Dentro do artefato (iframe), cai no modo cópia.
- **Navegadores testados:** só Chrome/Chromium (computador e celular emulado). Firefox e Safari não foram testados.
- **A biblioteca é por endereço:** `file://`, `localhost`, o artefato publicado e o endereço `https` do app instalável têm bibliotecas separadas. O backup em JSON leva curtidas, playlists, contagens e o diário de um para outro (sem o áudio). No computador e no Android, o app instalado divide a biblioteca com a aba do mesmo endereço; no iPhone, o app da Tela de Início tem a dele.
- **iPhone e iPad:** aberto pela Tela de Início, o iOS pode pausar a música quando a tela bloqueia ([WebKit, bug 198277](https://bugs.webkit.org/show_bug.cgi?id=198277)). Numa aba do Safari, ela continua. Ajustes avisa.
- **"Abrir com" e atalhos do ícone** só existem no Chrome e no Edge de computador. O Firefox de computador não instala apps da web.
- **Músicas "só nesta sessão"** ficam indisponíveis depois de recarregar, até a pasta ser adicionada de novo.
- **Tags:** o app só lê; não edita as tags dos arquivos.
- **Transições:** sem transição sem pausa (gapless) nem crossfade, porque o player usa um único `<audio>`.
- **Fotos e capas da internet:** dependem do Deezer (API pública, sem chave e sem contrato). As cópias dependem de o servidor de imagens permitir o download pelo navegador (CORS): hoje ele permite (conferido em 21 de dezembro de 2026, `docs/REFERENCIAS.md`); se mudar, as imagens continuam aparecendo pelo endereço, só que sem cópia. O Deezer não publica um limite de pedidos; a Trilha faz no máximo 4 por segundo. A regra prefere deixar um artista sem foto a mostrar a pessoa errada: nomes curtos ou muito comuns podem ficar sem foto (dá para escolher em "Trocar foto…").
- **Onda do Fluxo:** só de arquivos que o navegador decodifica, com até 12 minutos e 64 MB (6 minutos e 24 MB no celular e em aparelhos com menos de 4 GB de memória). Fora disso, fica a ondulação regular.
- **Diário de escuta:** cresce um registro por música ouvida (cerca de 150 bytes; 10 mil audições ocupam uns 1,5 MB) e não é podado sozinho. Dá para apagar em Ajustes.

## Diferencial: Retrospectiva particular (versão 1.1)

A pessoa escolheu a **Retrospectiva particular**: estatísticas de escuta calculadas no próprio navegador, no estilo "o seu ano em música", sem nada sair do computador.

- **Onde fica:** tela `#retrospectiva` (menu lateral; no celular, dentro da Biblioteca). A tela inicial ganha o atalho "Retrospectiva <ano>" quando já há músicas ouvidas.
- **Períodos:** cada ano com músicas, "Últimos 30 dias" e "Sempre" (quando há mais de um ano). Em janeiro, abre no ano que acabou.
- **Conteúdo:**
  - o tempo ouvido em destaque e 4 números (músicas tocadas, músicas diferentes, artistas, dias com música);
  - as 10 mais ouvidas (cada linha toca a seleção a partir dela) e os 5 artistas favoritos com barras;
  - até 4 destaques: sequência de dias, música repetida num dia, descoberta, dia com mais músicas, gênero;
  - álbuns favoritos, gráficos por hora e por dia da semana, e a linha do tempo. Cada gráfico vira tabela.
- **Ações:** "Tocar as mais ouvidas" e "Salvar como playlist". A playlist salva e o "Tocando de" usam `R.topName`: "Trilha sonora de 2026", "Trilha sonora dos últimos 30 dias" ou "Trilha sonora de todos os tempos".
- **Dados:** o diário fica no store `kv` (chaves `play:*`), entra no backup (versão 2, campo `listens`) e pode ser apagado em Ajustes, sem mexer nas músicas, curtidas e playlists.
- **Visual dos gráficos:** regras em `docs/DESIGN.md`, seção "Gráficos".

## App instalável (versão 1.2)

A pessoa pediu o app (então Vitrola) "para celular e Windows". Em vez de três apps nativos, o mesmo código virou um app da web instalável (PWA):

- **Onde mexer:** `manifest.json`, `sw.js`, `js/pwa.js`, o `<head>` do `index.html`, `icons/` e `fonts/`. Passo a passo para a pessoa no README ("Instalar no celular e no Windows"); por dentro em `docs/ARQUITETURA.md`, seção 13.
- **Endereço publicado:** https://halgazark.github.io/spotify-pessoal-minimalista/ (GitHub Pages da branch `main`, pasta raiz). Cada push na `main` publica de novo sozinho, e o app instalado pega a versão nova numa abertura seguinte com internet. O GitHub Pages manda `cache-control: max-age=600`, então a mudança pode levar até uns 10 minutos para chegar.
- **Hospedagem:** precisa de `https`. O caminho recomendado é o GitHub Pages (grátis); tudo usa endereços relativos (`./`), então funciona numa subpasta como `usuario.github.io/trilha/`. O repositório tem um `.nojekyll` vazio: o GitHub Pages serve os arquivos como estão, sem passar pelo Jekyll.
- **Sem internet:** o `sw.js` guarda os arquivos do app; as músicas já ficam no aparelho.
- **Windows e macOS:** instala pelo Chrome ou pelo Edge, abre músicas pelo "Abrir com" (`file_handlers` + `launchQueue`) e tem atalhos no ícone. Uma janela só (`launch_handler`), para não haver dois players tocando juntos.
- **Android:** instala pelo Chrome; toca com a tela desligada, com controles na notificação (Media Session).
- **iPhone:** "Adicionar à Tela de Início" no Safari, com o aviso da tela bloqueada.

## Ideias para depois

Outras opções de diferencial que estavam na mesa e não foram escolhidas. Pergunte antes de implementar qualquer uma:

1. **DJ com IA:** a pessoa descreve em linguagem natural ("algo calmo para cozinhar, sem vocal") e recebe uma playlist da própria coleção.
   - Mande para o modelo só metadados (título, artista, álbum, gênero, ano, BPM se houver), nunca o áudio.
   - Precisa de um caminho de reserva sem IA, por palavras-chave.
2. **Rádio infinita offline:** quando a fila acaba, continua sozinha com músicas parecidas, usando só sinais locais (artista, gênero, década, o que costuma tocar junto no histórico).

## Nome novo e artistas separados (versão 1.3)

- **Nome:** a pessoa não gostou de "Vitrola" ("não escuto vinil") e pediu um nome moderno e agradável. A primeira sugestão foi **Onda**, que ficou no ar por algumas horas. A pessoa pediu outras opções (Trilha, Toca, Refrão e Canto) e escolheu **Trilha**, de trilha sonora: o app guarda a trilha sonora da vida da pessoa, e a Retrospectiva mostra a do ano. Nenhum app de música conhecido usa esse nome (`docs/REFERENCIAS.md`, "Nome"). Para trocar de novo, procure "Trilha" em `index.html`, `manifest.json`, `js/`, `css/app.css` (comentários), `tools/`, testes e documentos. Mantenha os nomes internos `vitrola` (veja o Resumo) e a aceitação dos backups antigos (`vitrola` e `onda`).
- **Visual:** saíram todos os discos de vinil. O motivo agora é a linha em onda do logo, que é ao mesmo tempo onda sonora e o caminho de uma trilha: ícones, capa que falta, cartões de gênero, Retrospectiva e o ícone `wave` (`docs/DESIGN.md`, "Motivo de onda").
- **Artistas:** a tela Artistas mostrava "YUNG LIXO; Biffe; Hakuro" como um artista só. Agora cada um é separado com o critério do Spotify (seção "Artistas: o mesmo critério do Spotify", acima), inclusive o campo `ARTISTS` das tags e as coletâneas marcadas só por "Various Artists".
- **Foco:** ao trocar de tela pelo teclado, o título ganhava um contorno de foco. O foco continua indo para o título (o leitor de tela anuncia a tela nova), sem o contorno.

## Correções da versão 1.3.1

A pessoa mandou capturas do app instalado no Windows com três problemas:

- **Participação repetida:** "Back Home (feat. Massaru, Biffe & Hakuro)" aparecia como "YUNG LIXO, Massaru, Biffe, Hakuro, Biffe & Hakuro", e a tela Artistas ganhava um "Biffe & Hakuro". Causa e correção na regra 4 de "Artistas: o mesmo critério do Spotify". Não precisa de nada na biblioteca gravada: a regra 4 é refeita em cada `rebuild()`.
- **Pasta "Álbum - Artista":** uma música sem tags em "Jean - Yebba/Jean - Yebba/Yebba - Earth, Wind & California.mp3" aparecia com artista e álbum "Jean - Yebba" e o título começando por "Yebba - ". Agora fica Yebba, álbum Jean, título "Earth, Wind & California", e as músicas já gravadas se arrumam ao abrir (seção "Arquivos sem tags: o caminho").
- **Nome e ícone antigos no Windows:** o app instalado na 1.2 continuava "Vitrola", com o disco, no menu Iniciar, mas abria como Trilha. Não é defeito: o Chrome trata a troca de nome ou de ícone de um app instalado como mudança sensível, que precisa da confirmação da pessoa, e a janela mostra "Atualização de aplicativo disponível" até ela aceitar ([Chrome for Developers](https://developer.chrome.com/blog/improvements-to-web-app-updates), [web.dev](https://web.dev/articles/manifest-updates)). O README explica ("Nome e ícone novos no Windows"). Nunca sugira desinstalar para isso: a desinstalação pode apagar a biblioteca.

## Fotos e capas da internet (versão 1.4)

A pessoa pediu: "queria que o app tivesse a possibilidade de pesquisar na internet por capas de albuns, por artistas, etc", com uma captura da tela Artistas e a legenda "os artistas estão com as fotos dos albuns". Depois perguntou: "depois que eu escolho uma capa/imagem ela não é baixada para o pc? eu queria que baixasse para eu usar ela mesmo offline depois".

- **Onde fica:** `js/artwork.js` (`V.art`) busca e baixa; `js/library.js` guarda as escolhas (bloco "imagens escolhidas": `L.art`, `L.setArt`, `L.applyArt`, `L.keepArt`, `L.webOk`); `js/ui.js` desenha (`UI.cover`, o diálogo de "Trocar foto…") e `js/views.js` tem o aviso da tela Artistas e a seção de Ajustes.
- **Fonte: Deezer.** A API pública responde sem conta e sem chave e tem fotos de artistas, que as fontes abertas de capas não têm. A comparação das fontes está em `docs/REFERENCIAS.md`, "Fotos e capas (versão 1.4)". Não acrescente outra fonte sem perguntar (regra 9).
- **Privacidade:** desligada até a pessoa ligar, pelo aviso da tela Artistas ou em Ajustes → Fotos e capas, ou até ela pedir uma busca no menu de um artista ou álbum. Saem do aparelho só nomes: artista, álbum e título de música.
- **Isolamento:** a API responde em JSONP, um `<script>` de fora. Ele roda num iframe `sandbox="allow-scripts"`, sem `allow-same-origin`: outra origem, sem o IndexedDB e sem o DOM do app. O iframe devolve só os dados por `postMessage`, o app confere cada campo que usa, e endereço de imagem só entra se passar em `L.webOk` (`https`, um servidor `dzcdn.net`, caminho `/images/artist/` ou `/images/cover/` com 32 dígitos hexadecimais).
- **Busca automática** (`V.art.run`):
  - artista: primeiro uma música dele no Deezer com o mesmo nome de artista (numa participação, vale a lista de créditos da música), depois um álbum; o nome sozinho só vale se houver um único artista com ele e ele tiver pelo menos 4 letras;
  - álbum sem capa nos arquivos: título e artista iguais. Com vários álbuns de título parecido (no Deezer, os discos "Tim Maia" de 1970 a 1973 aparecem como "Tim Maia 1973", "Tim Maia 1970"...), vale o álbum que tem uma música da pessoa; sem ela, o de título igual;
  - o que não achou fica marcado e é procurado de novo depois de 30 dias, ou na hora em "Procurar de novo";
  - ritmo: um pedido a cada 250 ms, no máximo 10 s cada; se o Deezer pede uma pausa (erro 4), espera 6 s e depois 12 s, e então para por 2 minutos.
- **Quem manda:** a escolha da pessoa (`by: 'manual'`: uma opção da busca, uma imagem do computador ou a volta ao padrão) vale mais que tudo e continua valendo com a busca desligada. O que a busca achou (`by: 'auto'`) só preenche o que falta, e só aparece com a busca ligada (`L.artAuto`).
- **Cópias no aparelho:** a FAQ de desenvolvedores do Deezer diz "No, images are not allowed to be stored for legal reasons" ([Deezer FAQs For Developers](https://support.deezer.com/hc/en-gb/articles/360011538897-Deezer-FAQs-For-Developers)). A primeira versão da busca seguia essa regra e mostrava as imagens só pelo endereço. A pessoa pediu a cópia para usar sem internet, e como o app é pessoal, a Trilha guarda as imagens que aparecem na tela, escolhidas ou achadas pela busca. Se o app for usado de outro jeito, reveja isso; para voltar atrás, basta não chamar `V.art.keep` e `V.art.keepAll`.
  - Como baixa: `fetch` com `mode: 'cors'`, sem cookies e sem referrer; confere os primeiros bytes (JPEG, PNG ou WebP, até 8 MB) e guarda pelo mesmo caminho das capas dos arquivos (`L.keepArt` → `L.coverFromBytes`). Álbum: a imagem de 1000 px; artista: a de 500 px.
  - Quando: logo depois de uma escolha, 3 s depois de abrir o app, quando a internet volta e em "Procurar de novo". Duas por vez; três falhas seguidas pausam até a próxima dessas ocasiões.
- **Na tela:** `UI.cover` mostra a cópia quando ela existe. Sem cópia, usa o endereço, com `referrerpolicy="no-referrer"` e `data-fb` (a capa dos arquivos); se a imagem não carrega (sem internet), troca para `data-fb` e depois para o desenho de capa vazia.
- **Dentro do artefato:** `V.art.available` é `false` (iframe ou `window.claude`): a busca some da interface e sobra a imagem do computador.
- **Backup:** o campo `art` leva só os endereços e as voltas ao padrão, sem `cover` (a cópia é deste aparelho; o outro baixa a dele). Imagens escolhidas do computador ficam de fora, como o áudio.
- **Testes:** `tests/artwork.test.mjs` e a seção "fotos e capas" do teste de ponta a ponta.

## Fluxo, a interface alternativa (versão 1.4)

A pessoa pediu: "faça também um layout/interface alternativa mais criativa para escutar músicas (mantenha a opção original e a mais disruptiva)". A Clássica continua igual; o Fluxo é uma tela cheia por cima dela, para deixar tocando.

- **Onde fica:** `js/fluxo.js` (`V.fluxo`), a seção `#fx` do `index.html` e o bloco "Fluxo" do `css/app.css`. Visual em `docs/DESIGN.md`, seção "Fluxo"; por dentro em `docs/ARQUITETURA.md`, seção 15.
- **O que tem:**
  - fundo: um campo de cor com três manchas tiradas da capa (`--c1`, `--c2`, `--c3`, registradas com `@property` para a troca de cor ser suave), que se move devagar e respira com o volume do trecho que toca (`--amp`);
  - a onda da música como barra de progresso (`role="slider"`): clique ou arraste; setas ±5 s, PageUp/PageDown ±30 s, Home e End;
  - o título entra palavra por palavra; com letra sincronizada, três linhas, e a cantada em destaque;
  - o "rio" embaixo, com as abas A seguir, Mix do dia, Recentes, Álbuns, Artistas, Playlists, Curtidas e Buscar. Cada cartão toca sem sair do Fluxo; o botão direito ou a tecla de menu abre o menu dele.
- **Camadas:** `#fx` tem `z-index` 44 e deixa a Clássica (`#app`) inerte. Menus, diálogos e avisos ficam fora do `#app` (`#layer`, `#toasts`) e aparecem por cima. A ordem toda está em `docs/DESIGN.md`, "Camadas". O Fluxo e a tela cheia nunca ficam abertos juntos: abrir o Fluxo fecha a tela cheia, e `UI.openNp` não abre com o Fluxo na frente. A fila flutuante (até 1199 px) fica por baixo dos dois e continua aberta quando eles fecham; antes da correção ela aparecia por cima, sem responder.
- **Mostrar ou escolher:** `V.fluxo.show(on)` só mostra ou esconde: Esc, ou ir para uma tela da Clássica pelo nome de um artista, de um álbum ou por "Ver todos". `V.fluxo.setLayout('fluxo' | 'classica')` grava a escolha em `UI.settings.layout`: Ajustes → Interface, tecla V, o botão de onda do player (no celular, no Tocando agora) e o botão "Clássica" do Fluxo. Pelo botão "Clássica", um aviso diz como voltar ao Fluxo.
- **Ao abrir o app:** com a escolha `fluxo`, o Fluxo abre na frente, a não ser que o endereço peça uma tela (`#curtidas`, `#busca`...). Ao recarregar a página, vale o que estava aberto nesta aba (`sessionStorage`, chave `trilha:fluxo`, gravada em `F.show`). Na recarga a quente do artefato, o snapshot leva `fx`.
- **Teclas com o Fluxo aberto:** V volta à Clássica e grava; Esc esconde; Q vai para a aba A seguir; / e Ctrl+K vão para Buscar; F e Alt+setas não fazem nada; espaço, setas, M, S, R e L funcionam como na Clássica. Nas abas e nos cartões, as setas andam, e Home e End vão às pontas.
- **Desempenho:**
  - um só `requestAnimationFrame` enquanto o Fluxo está aberto, e o da Clássica para;
  - a onda é decodificada uma por vez, 350 ms depois de a música começar e só com o Fluxo aberto, a 8 kHz (`OfflineAudioContext`); as últimas 30 ficam em memória;
  - limites: 12 minutos e 64 MB, ou 6 minutos e 24 MB no celular e com menos de 4 GB de memória. Até a onda ficar pronta, ou fora dos limites, aparece uma ondulação regular, que não finge ser a música;
  - com "reduzir movimento" ligado no sistema, nada se mexe e as palavras do título aparecem inteiras.
- **Testes:** `tests/fluxo.test.mjs` (as contas), a seção "Fluxo" do teste de ponta a ponta e as verificações de camadas do estresse.
