# AGENTS.md: guia para IAs que forem trabalhar na Trilha

Leia este arquivo inteiro antes de mudar qualquer coisa. Ele é a fonte de verdade sobre regras, estrutura e convenções. Detalhes de fluxo estão em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md) e o visual em [`docs/DESIGN.md`](docs/DESIGN.md).

## Resumo

1. **O que é:** um player de música pessoal que roda no navegador. A pessoa adiciona os próprios MP3/FLAC/M4A/OGG/Opus/WAV e ouve por álbuns, artistas, playlists e busca.
2. **Como é feito:** HTML, CSS e JavaScript puros, **sem build, sem dependências e sem servidor**. Abre direto do `index.html` (inclusive por `file://`). Num endereço `https` (GitHub Pages, por exemplo), vira app instalável (PWA) no celular e no computador, que abre sem internet: `manifest.json`, `sw.js` e `js/pwa.js`.
3. **Onde ficam os dados:** no IndexedDB `vitrola` do navegador (metadados, capas, letras, playlists e, no modo cópia, o próprio áudio). Nada sai do aparelho, com três exceções, as três ligadas só pela pessoa: os nomes usados na busca de fotos e capas (versão 1.4, desligada no começo); a conexão entre os aparelhos dela (versão 1.5), cifrada de ponta a ponta; e o título, o artista e a duração usados na busca de letras (versão 1.9, desligada no começo).
   - O app se chamava **Vitrola** até a versão 1.2 e virou **Trilha** na 1.3 (a primeira publicação da 1.3, por algumas horas, se chamou **Onda**). Os nomes internos `vitrola` ficaram de propósito: o banco IndexedDB, a chave `localStorage` `vitrola:player`, o cache do service worker e o id `vitrola-musica` do seletor de pasta. **Não troque:** a pessoa perderia a biblioteca, o estado do player ou a pasta lembrada. Backups com `app: 'vitrola'` ou `'onda'` continuam aceitos.
4. **Como o código se fala:** cada arquivo de `js/` pendura um módulo em `window.V` (`V.u`, `V.nativo`, `V.store`, `V.tags`, `V.lib`, `V.art`, `V.letras`, `V.retro`, `V.qr`, `V.nostr`, `V.rede`, `V.sync`, `V.player`, `V.curvas`, `V.som`, `V.eq`, `V.demo`, `V.ui`, `V.views`, `V.montar`, `V.fluxo`, `V.plat`, `V.pwa`, `V.devices`, `V.copia`, `V.eqTela`; `js/rio.js` completa `V.fluxo`). Os módulos conversam por eventos (`V.on` / `V.emit`).
5. **Duas interfaces (versão 1.4):** a **Clássica** (barra lateral, telas, player embaixo) e o **Fluxo** (`js/fluxo.js` e `js/rio.js`), em tela cheia por cima dela. A pessoa escolhe em Ajustes, pela tecla V ou pelos botões de onda e "Clássica".
6. **Aparelhos conectados (versão 1.5):** o celular (Android) com as mesmas músicas do computador, pareado por QR code, e as mesmas curtidas, playlists, contagens, tocadas recentemente, Retrospectiva e, na 1.8, curvas do equalizador nos dois. Motor em `js/sync.js`, telas em `js/aparelhos.js`. Seção "Aparelhos conectados (versão 1.5)", no fim deste arquivo. Na 1.6: o celular lê o código pela própria Trilha ("Ler código") e, quando a conexão direta não abre, a tela diz por quê e o que fazer (o caso comum, um roteador sem multicast, se resolve com a permissão da câmera).
7. **Apps para Android (APK):** são dois, em `android/`. O de `android/app` (versão 1.6, APK 1.0.1) não tem código: abre o site num Trusted Web Activity do Chrome (biblioteca androidbrowserhelper do Google) e divide a biblioteca com ele. O de `android/player` (versão 1.7.1; hoje, APK 2.1) abre o mesmo site num WebView e toca a música ele mesmo, para o Android mostrar o símbolo da Trilha, e não o do Chrome; a biblioteca dele é outra. Os dois se atualizam com o site. Seções "App para Android (APK, versão 1.6)" e "Versão 1.7.1", no fim deste arquivo, e `android/LEIA-ME.md`.
8. **Uma Trilha por vez em cada aparelho (versão 1.6.1):** as cópias abertas no mesmo navegador dividem o armazenamento e o id de aparelho conectado. No Android, contam o APK, o app instalado pelo Chrome e as abas; no computador, a janela do app e as abas. Só uma cópia fica ativa (`js/copias.js`, `V.copia`). As outras mostram um aviso com "Usar aqui", não gravam nada e não falam com a rede. Antes, as duas respondiam ao outro aparelho, e a conexão direta caía. Seção "Uma Trilha por vez (versão 1.6.1)", no fim deste arquivo.
9. **A permissão de rede local do Android (versão 1.6.2):** desde o Android 17, um app só fala com os aparelhos do mesmo Wi-Fi se a pessoa permitir "Dispositivos por perto". A Trilha roda no Chrome, então quem precisa da permissão é o Chrome. Sem ela, a conexão direta não abre, e nem o navegador nem o Android avisam. `js/rede.js` (`V.rede`) descobre se a permissão falta e a pede (botão "Permitir no Android"), e `js/aparelhos.js` explica nos dois aparelhos. Seção "Permissão de rede local do Android (versão 1.6.2)", no fim deste arquivo.
10. **Versão 1.7:** uma tela para montar playlists (`js/montar.js`), com sugestões da própria biblioteca, seleção de várias músicas e arrastar até a barra lateral; o rio do Fluxo, que abre álbuns, artistas e playlists sem sair dele (`js/rio.js`), a letra inteira e o descanso; o aleatório que só liga o modo; o Início refeito; o Voltar do Android; as capas que sumiam ao receber músicas; e a conexão direta que tenta de novo sozinha. Seção "Versão 1.7", no fim deste arquivo.
11. **Versão 1.7.1:** uma busca por defeitos no app inteiro, com um teste para cada correção; a prova, medida, de que o som sai igual ao do arquivo; e o segundo app para Android. Seção "Versão 1.7.1", no fim deste arquivo.
12. **Versão 1.7.2:** o que acontece com a biblioteca quando o aparelho fica sem espaço. Seção "Versão 1.7.2", no fim deste arquivo.
13. **Versão 1.8:** o equalizador. As curvas e as regras ficam num texto só, o mesmo que a pessoa cola e exporta, e a curva troca sozinha a cada música. O texto e as regras em `js/curvas.js`, o som em `js/som.js`, o estado em `js/equalizador.js` e as telas em `js/equalizador-tela.js`. Seção "Versão 1.8", no fim deste arquivo.
14. **Versão 1.8.1:** outra busca por defeitos no app inteiro, com um teste para cada um dos 31 corrigidos. Os que mais importam: no celular, rolar a tela com o dedo em cima de um controle mudava o valor dele, e tocar no nome do artista numa lista não tocava a música; Enter ao colar o link de conexão a cancelava; e, ao limpar a biblioteca no meio de um envio, algumas músicas voltavam. Seção "Versão 1.8.1", no fim deste arquivo.
15. **Versão 1.9:** a busca de letras na internet (`js/letras.js`, `V.letras`), no LRCLIB, opcional e desligada no começo: ligada, preenche as letras que faltam na coleção inteira e as guarda no aparelho. E o volume em "Tocando agora", no computador. Seção "Versão 1.9", no fim deste arquivo.
16. **Versão 1.9.1:** o equalizador conta também as curvas próprias, e uma limpeza das telas: um nome por tela, menus sem o que já está à vista, a ordem das listas num botão só no celular, a seta de voltar que sempre leva a algum lugar e Ajustes mais curto. Seção "Versão 1.9.1", no fim deste arquivo.
17. **Versão 1.9.2:** a barra do player sem o botão de tela cheia (a capa faz o mesmo) e sem nada por cima do tempo da música, e os gêneros em cartões neutros, com a mesma cor em todos os lugares. Seção "Versão 1.9.2", no fim deste arquivo.
18. **Idioma:** toda a interface, os comentários e os documentos estão em português do Brasil.

## Regras de ouro

1. **Sem build e sem dependências.** Nada de npm, bundler, framework ou `import`/`export` no app: módulos ES não carregam por `file://`. Cada arquivo de `js/` é uma função autoexecutável no formato `(() => { const V = window.V; ... V.algo = {...}; })();`.
2. **Ordem de carregamento** (no fim do `index.html`): `util → nativo → store → tags → library → artwork → letras → retro → qr → nostr → rede → sync → player → curvas → som → equalizador → demo → ui → views → montar → fluxo → rio → platform → pwa → aparelhos → copias → equalizador-tela → app`. No topo de um arquivo (na hora em que ele carrega) só se pode usar os módulos que vieram antes. Dentro de funções chamadas depois do boot, qualquer módulo pode ser usado.
3. **Escape de HTML.** Todo texto que vem de arquivo ou da pessoa (título, artista, álbum, nome de arquivo, nome de playlist, letra) passa por `u.esc()` antes de entrar em `innerHTML`, ou vai por `textContent`. O teste de ponta a ponta importa um arquivo com título `<img src=x onerror=...>` e falha se ele executar.
4. **Sem `alert`, `confirm` e `prompt`** (a plataforma de artefatos bloqueia). Use `UI.dialog`, `UI.confirmDlg`, `UI.promptDlg` e `UI.toast`.
5. **Texto da interface em pt-BR**, direto e simples, sem jargão técnico (veja "Tom do texto" em `docs/DESIGN.md`).
6. **Acessibilidade não é opcional:**
   - alvos de toque de pelo menos 44 px;
   - foco visível;
   - `aria-label` em todo botão que só tem ícone;
   - `role="switch"` com `aria-checked` nas chaves liga/desliga;
   - tudo precisa funcionar pelo teclado;
   - respeite `prefers-reduced-motion`;
   - o alto contraste do Windows apaga fundos e sombras: o que é desenhado só com eles (uma barra, uma chave, um "escolhido") entra no bloco `forced-colors`, no fim de `css/app.css`.
7. **Cores só por tokens CSS** (`--bg`, `--ink`, `--accent`...), definidos com `light-dark()` em `css/app.css`. Não crie cor solta. Não use nada que lembre a marca de um serviço real (nome, logo, o verde do Spotify).
8. **Navegação só com âncoras simples.** As únicas URLs com `#` são as telas de primeiro nível: `#inicio`, `#busca`, `#retrospectiva`, `#biblioteca`, `#albuns`, `#artistas`, `#musicas`, `#curtidas`, `#playlists`, `#equalizador`, `#ajustes`.
   - Telas de detalhe (álbum, artista, playlist, gênero, década, mix) **não** ganham âncora própria: ficam no histórico interno `UI.hist`.
   - Numa tela de detalhe, a âncora é a da seção dela (um álbum: `#albuns`). Quem sabe é `UI.hashName()`, e o ouvinte de `hashchange` só navega quando a âncora é outra. Não compare com "a última que o app escreveu": o aviso chega atrasado, e dois Voltar seguidos paravam na tela errada (até a 1.6.2).
   - Motivo: a plataforma de artefatos só aceita `#nome` simples.
9. **Local-first e sem rede.** Fora as três exceções abaixo, nenhuma requisição leva dados da biblioteca, e o app não pede nada de fora para funcionar: a fonte Figtree está em `fonts/` (licença SIL OFL, em `fonts/OFL.txt`). Não acrescente CDN, fonte ou script de outro endereço: além da privacidade, o app instalado precisa abrir sem internet.
   - **A primeira exceção é a busca de fotos e capas** (`js/artwork.js`, versão 1.4): opcional e desligada no começo. Ela manda ao Deezer só nomes (artista, álbum, título de música), de dentro de um `iframe` com `sandbox="allow-scripts"` (outra origem, sem acesso ao IndexedDB nem ao DOM do app), e só aceita endereços de imagem do servidor de imagens do Deezer (`L.webOk`). Detalhes em "Fotos e capas da internet (versão 1.4)", no fim deste arquivo.
   - **A segunda exceção são os aparelhos conectados** (`js/sync.js` e `js/nostr.js`, versão 1.5), que só usam a rede quando a pessoa conecta um aparelho (o QR code) e enquanto houver um conectado. As músicas vão direto de um aparelho ao outro (WebRTC). Curtidas, playlists, escutas, as curvas do equalizador (1.8) e os convites da conexão passam por relays públicos da rede Nostr, sempre cifrados com AES-GCM pela chave do par (`seal`): nenhum nome de música, playlist, curva ou aparelho sai em texto aberto. O teste `tests/aparelhos.mjs` confere isso no relay. Os servidores STUN (Google e Cloudflare) só ajudam a achar o caminho da conexão direta. A câmera (1.6) só liga no celular, no leitor de código e, por um instante, no botão "Permitir a câmera": nenhuma imagem é gravada ou enviada; com a permissão, o Chrome põe o endereço do celular no Wi-Fi nos candidatos da conexão direta, que vão cifrados só para o outro aparelho do par. Detalhes em "Aparelhos conectados (versão 1.5)", no fim deste arquivo.
   - **A conferência da permissão de rede local** (`js/rede.js` e `sw.js`, versão 1.6.2) faz parte dessa segunda exceção: com um aparelho conectado, num Android que pode exigir a permissão, o `sw.js` tenta abrir uma conexão com 9 endereços de rede de casa onde quase nunca há um aparelho. Nenhum dado vai junto, e nada disso sai para a internet.
   - **A terceira exceção é a busca de letras** (`js/letras.js`, versão 1.9): opcional e desligada no começo. Ela manda ao LRCLIB só o título, o artista principal e a duração, por `fetch`, sem cookies, sem referrer e sem cabeçalho a mais: nada diz que é a Trilha nem quem é a pessoa. Não acrescente identificação ao pedido. Detalhes em "Versão 1.9", no fim deste arquivo.
   - Não acrescente outra fonte de imagens, de letras ou de dados, nem outro servidor, sem a pessoa pedir.
10. **Código original.** Os projetos de `docs/REFERENCIAS.md` foram só inspiração, e vários são GPL ou AGPL: **não copie código deles**.
11. **Testes passando antes e depois.** Mudou leitura de caminho, LRC ou agrupamento de álbuns? Acrescente um caso em `tests/library.test.mjs`. Mudou o leitor de tags? Acrescente um arquivo em `tests/make_fixtures.py`. Mudou o texto das curvas ou a escolha da curva de uma música? Acrescente um caso em `tests/curvas.test.mjs`. Mudou qualquer tela? `node tests/situacoes.mjs telas` passa por todas, com nomes difíceis e em seis tamanhos, e acusa também o texto que passa da borda. **Nenhum teste fala com servidores de fora:** a conexão entre aparelhos usa o relay de `tests/servidor.mjs`, e o Deezer e o LRCLIB são simulados (`tests/navegador.mjs` bloqueia os dois em toda página que abre; quem precisa deles põe a própria resposta por cima). **Nenhuma letra de verdade** entra no código, nos testes ou nos documentos: elas têm dono.
12. **Chromium em contêiner precisa de locale UTF-8** (`LANG=C.UTF-8`). Sem isso, arquivos com acento no caminho chegam com tamanho 0. O `tests/e2e.mjs` já cuida disso, e o app recusa arquivos de 0 byte com erro.
13. **Bibliotecas grandes (20 mil músicas ou mais) precisam continuar leves.** Meça com `node tests/perf.mjs` antes e depois de mexer em `L.rebuild`, na busca, nas ordenações ou nas contas da Retrospectiva.
    - Nunca chame `toLocaleString` com opções (nem crie `Intl.*`) em código que roda uma vez por música: crie o formatador uma vez só, fora da função. Um único `toLocaleString` em `quality()` custava mais que todo o resto de `L.rebuild`.
    - Os campos de texto de uma música (título, artistas, álbum, gênero, ano, nome do arquivo) **nunca mudam no lugar**: reler o arquivo cria outro objeto. O texto da busca fica guardado por objeto (`WeakMap` em `library.js`) e depende disso.
    - `u.norm` guarda os textos curtos já convertidos. Use-o à vontade.
    - Durante uma importação, os índices são refeitos no máximo a cada 2 s, e a tela só se redesenha quando a pessoa para de rolar ou digitar.
14. **Contagem de plays e diário de escuta andam juntos.** Uma música conta uma vez por audição (regra em `player.js`). Recarregar a página no meio dela continua a mesma audição; voltar ao começo ou repetir abre uma audição nova. Detalhes em `docs/ARQUITETURA.md`, seção 5.5.
15. **App instalável: rede primeiro, e uma página nunca mistura versões.** O `sw.js` responde com a rede e usa a cópia guardada só sem internet ou com o servidor mudo por 4 s.
    - Não troque por "cache primeiro": a versão nova deixaria de aparecer sozinha.
    - **Uma página, uma versão** (1.7.1). O GitHub Pages deixa o navegador guardar cada arquivo por 10 minutos, e até a 1.7 a página logo depois de uma versão nova misturava o `index.html` novo com scripts antigos. Agora os pedidos vão com `cache: 'no-cache'` (`ask`); quando o texto do `index.html` muda, o `sw.js` baixa o app inteiro, tudo ou nada (`renew`), e a página fica marcada como `'nova'` ou `'copia'` (`pages`), para todos os arquivos dela virem do mesmo lugar.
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
    - Nos testes, páginas no mesmo contexto do Playwright dividem o armazenamento: a página nova assume e a anterior para. Veja `tests/duas-copias.mjs` e o passo "Fluxo: aberto numa janela nova" do `tests/e2e.mjs`.

## Mapa dos arquivos

| Arquivo | Expõe | Responsabilidade | Funções principais |
| --- | --- | --- | --- |
| `index.html` | | Casca estática: barra lateral, topo, `#view`, fila, barra do player, abas do celular, tela "tocando agora" (`#np`), o Fluxo (`#fx`), `#task`, `#toasts`, `#layer`, `#drop` e os `<input type=file>` escondidos. No `<head>`: manifesto do app, ícones, `theme-color` claro e escuro e as metas do iPhone | Manifesto da plataforma em `#claude-artifacts-manifest` |
| `manifest.json` | | Manifesto do app instalável: nome, ícones (normal e *maskable*), cores, atalhos do ícone (Retrospectiva, Buscar, Curtidas), `file_handlers` (abre MP3, FLAC, M4A, AAC, OGG, Opus e WAV pelo sistema) e `launch_handler` `focus-existing` (uma janela só, um player só). Sem `id` de propósito: a identidade do app é o `start_url` | |
| `sw.js` | | Service worker: na instalação guarda os arquivos de `SHELL`; depois responde rede primeiro, com a cópia de reserva (nas navegações, sem a marca de redirecionamento), e cuida de cada página ter uma versão só (1.7.1). A pedido de `js/rede.js`, confere em silêncio se o sistema deixa este navegador falar com a rede local (1.6.2) | `SHELL`, `WAIT` (4 s), `ask`, `open`, `answer`, `renew`, `pages`, `asks`, `saved`; `lanState`, `lets`, `DOORS`, `PATIENCE` (1,5 s) |
| `css/app.css` | | Todo o visual: tokens, layout, componentes, quebras de tela. No topo, o `@font-face` da Figtree | |
| `fonts/` | | Figtree variável em dois recortes woff2: `latin` e `latin-ext`. O `@font-face` declara os pesos de 400 a 800; os arquivos vão de 300 a 900, se um dia precisar (amplie a faixa no CSS). Licença em `OFL.txt` | |
| `icons/` | | Ícones do app: `icon.svg` e `favicon-32.png` (aba), `icon-192/512.png` (normal), `maskable-192/512.png` (com fundo, para recorte do Android), `apple-touch-icon.png` (iPhone). Desenho em `docs/DESIGN.md`, "Ícone do app" | |
| `js/util.js` | `V.u`, `V.on`, `V.emit`, `V.versao` | DOM, escape, formatação, hashes, aleatoriedade com semente, cores, ícones SVG e o barramento de eventos. `V.versao` é o número da versão (também no `<meta name="versao">` do `index.html`) | `$`, `$$`, `esc`, `fmtTime`, `fmtBytes`, `plural`, `norm` (sem acento e minúsculo), `cmp`, `hashId`, `hashBytes`, `debounce`, `throttle`, `rng`, `shuffle`, `daySeed`, `dominantColor`, `accentFrom`, `readText(arquivo)` (um texto em UTF-8, UTF-16 ou Windows-1252, 1.9), `icon(nome)` |
| `js/nativo.js` | `V.nativo` | A ponte com o app para Android que toca a música ele mesmo (1.7.1, `android/player`). Só liga quando existe `window.trilhaApp`. Imita a parte da Media Session que o WebView não tem, conta ao app o que toca, recebe os botões da notificação e do fone, o Voltar e o QR lido pelo app, guarda arquivos pelo Android e, no app 2.1 em diante, imita o `navigator.share`, que o WebView não tem | `on`, `save(nome, tipo, texto)`, `open`; as mensagens estão no topo do arquivo |
| `js/store.js` | `V.store` | IndexedDB com reserva em memória. Quem já tem biblioteca espera um banco lento (até 45 s) e tenta 3 vezes antes de desistir, com uma tela que explica (1.7.1); um banco fechado pelo navegador no meio do uso é reaberto. Com `V.copia.mute` (cópia parada), recusa as gravações, menos as com `force` | `init`, `all`, `get`, `put`, `putMany`, `del`, `delMany`, `clear`, `range(store, de, até)`, `delRange`, `kv(k, padrão)`, `setKv`, `estimate`, `free` (espaço livre, ou `null` quando o navegador não diz a verdade), `isFull(erro)` (a cota do site ou o disco cheio de verdade: são dois erros), `skip` (abre sem a biblioteca, só por agora), `persist`, `persisted`, `persistent` |
| `js/tags.js` | `V.tags` | Leitor de tags e duração sem dependências (ID3, Vorbis, MP4, RIFF). Com o campo `ARTISTS` (um valor por artista), ele substitui `ARTIST` | `parse(blob) → Meta`, `genreName`, `GENRES` |
| `js/library.js` | `V.lib` | Importação, capas, letras, separação de artistas (o critério do Spotify), índices (álbuns, artistas, gêneros, décadas), busca, curtidas, plays, playlists, pastas vinculadas, backup | `splitNames`, `creditsOf`, `creditNames`, `artistsOf`, `artistName`, `importEntries`, `classify`, `fromFileList`, `fromDrop`, `pickRoot`, `scanRoot(root, ask)` (`ask`: a pergunta quando some quase tudo da pasta), `unlinkRoot`, `rebuild`, `changed`, `search`, `dailyMix`, `rediscover`, `recentSources`, `suggest` (sugestões para uma playlist), `getFile`, `lyricsOf`, `setLyrics` (a única porta para gravar uma letra que não veio do arquivo, 1.9), `cleanLyrWeb`, `toggleLike`, `countPlay`, `createPlaylist`, `addToPlaylist`, `removeFromPlaylist`, `movePlaylistItems`, `setPlaylistIds`..., `held` e `sweepCovers` (limpeza de capas), `exportBackup`, `importBackup`, `load`, `clearListening`, `clearAll` |
| `js/artwork.js` | `V.art` | Fotos de artistas e capas de álbuns pela internet (Deezer), opcional: busca automática, escolha manual ("Trocar foto…", "Trocar capa…"), imagem deste aparelho e as cópias guardadas no aparelho. Os pedidos saem de um `iframe` isolado, em JSONP | `init`, `start`, `setOn`, `run`, `offer`, `statusText`, `pick`, `keep`, `keepAll`, `findArtist`, `findAlbum`, `get`, `fetchBytes`, `available`, `on` |
| `js/letras.js` | `V.letras` | Letras pela internet (LRCLIB), opcional (1.9): a busca da biblioteca inteira, a escolha manual ("Buscar letra…", "Trocar letra…"), abrir um `.lrc`, o que o painel "Letra" diz numa música sem letra e o andamento em Ajustes | `init`, `start`, `setOn`, `run(de novo)`, `retry`, `look(música)`, `find`, `judge`, `split`, `sameArtist`, `needs`, `todo`, `stateOf`, `statusText`, `emptyHTML`, `sourceHTML`, `ask`, `pick`, `send` (os testes trocam), `available`, `on` |
| `js/retro.js` | `V.retro` | Diário de escuta (um registro por música ouvida, no store `kv`) e as contas da Retrospectiva, puras e testadas | `start`, `progress`, `end`, `flush`, `live`, `resume`, `load`, `clear`, `forget`, `exportData`, `importData`, `periods`, `defaultPeriod`, `bounds`, `topName`, `summarize` |
| `js/qr.js` | `V.qr` | Gerador de QR code, código próprio (ISO/IEC 18004): modo byte (UTF-8), níveis L, M, Q e H, versões 1 a 40, máscara escolhida pela pontuação da norma. Desenha em SVG, preto no branco, com `role="img"` e rótulo | `svg(texto, { ecl, border, label })`, `matrix(texto, { ecl, mask, version })` → `{ size, version, ecl, mask, get(linha, coluna) }` |
| `js/nostr.js` | `V.nostr` | Cliente mínimo da rede Nostr: chaves secp256k1 e assinaturas Schnorr (BIP-340) em `BigInt`, eventos (NIP-01), resposta ao `AUTH` (NIP-42) e um conjunto de relays com reconexão, fila de eventos e confirmação (`OK`) | `keys(semente)` → `{ sk, pub }`, `sign(sk, mensagem)`, `event(chaves, tipo, etiquetas, texto, criado)`, `pool(urls, { key, onEvent, onStatus, onEose })` → `{ sub, unsub, publish, wake, close, open }` |
| `js/rede.js` | `V.rede` | A permissão "Dispositivos por perto" do Android 17 (1.6.2): descobre se falta, sem mostrar aviso (pelo `sw.js`), e pede. Também sabe o sistema, o navegador e a permissão "Rede local" que o navegador dá ao site | `check()`, `ask()`, `works()` (uma conexão direta abriu), `saw(endereço)`, `report()`, `suspect()`; estado em `state` (`'falta'`, `'ok'` ou `''`), `site`, `ms`, `os`, `ver`, `browser`, `android`, `asked`, `asking` |
| `js/sync.js` | `V.sync` | Aparelhos conectados, sem DOM: pareamento pelo link do QR, diário de saída de operações, recados cifrados nos relays, presença, conexão direta (WebRTC) com o estado completo e as músicas, junção das duas bibliotecas | `start`, `invite(onState)`, `join(código, onState, { signal, wait })`, `list`, `syncNow(id, fresh)` (com `fresh`, larga uma tentativa que ainda não abriu e recomeça), `sleep` (cópia parada: fecha as conexões e não abre mais), `stop`, `setRule`, `unpair`, `reset` ("Limpar tudo": desconecta todos e espera o que estava sendo gravado), `excluded`, `forgetExcluded`, `receiving`, `ui` (ganchos das telas), `_t` (só para os testes) |
| `js/player.js` | `V.player` | Um único `<audio>`, que recebe o arquivo original. Sem curva no equalizador, não há nenhum efeito no caminho; com alguma, o som passa por `som.js` (1.8). Cuida de contexto, fila manual, aleatório, repetir, volume (100% desde a 1.7.1; no celular, quem manda é o botão do aparelho), ReplayGain, contagem de plays (e o diário), pré-carga, Media Session, estado salvo (com a audição em andamento; numa cópia parada, não grava) | `flush`, `playContext`, `next`, `prev(mesmo depois de 3 s)`, `peek(dir)`, `toggle`, `seek`, `addToQueue`, `playNext`, `upcoming`, `setShuffle`, `cycleRepeat`, `setVolume`, `level(música)` (o ganho que vai para o `<audio>`), `setRG`, `restore`, `retry`, `time`, `duration`, `isPlaying` |
| `js/curvas.js` | `V.curvas` | O equalizador como texto, sem tela, sem som e sem banco (1.8): ler as curvas e as regras, escolher a de cada música, colar, excluir, renomear, exportar, a conta do som (a resposta dos 10 filtros e o quanto baixar antes) e a junção com outro aparelho. Nenhuma função muda a lista de linhas que recebe | `parse(linhas)` → `{ curves, rules, info, errors }`, `pick(regras, artistas, título)`, `paste(linhas, texto)` → `{ lines, changed, list, total }`, `choose`, `save`, `rename`, `repoint`, `dropCurve`, `dropRule`, `drop`, `exportText`, `response`, `preamp`, `scale`, `items`, `stamp`, `join`, `bring` |
| `js/som.js` | `V.som` | O caminho do som com curva (Web Audio, 1.8): dois ramos, um que não muda nada e outro com volume de entrada, 10 filtros e limitador. Só existe quando alguma curva está em uso | `use` (há curva a usar), `wake` (dentro do toque da pessoa), `ready`, `set(valores, rápido)`, `start`, `chain(contexto)` (o mesmo caminho num `OfflineAudioContext`, para medir), `routed`, `context` |
| `js/equalizador.js` | `V.eq` | O estado do equalizador (1.8): o texto gravado, a curva da música atual, ligar e desligar, a intensidade, a prévia do editor, as cópias anteriores | `load`, `commit(linhas, motivo)` (a única porta para mudar o texto), `of(música)`, `ofArtist(nome)`, `usage()`, `attempt(valores)`, `setOn`, `setPct`, `swap`, `restore`, `text`; estado em `lines`, `data`, `now`, `trying`, `copies` |
| `js/demo.js` | `V.demo` | 6 álbuns de exemplo fictícios: capas desenhadas em canvas e áudio sintetizado na hora; letra sincronizada em "Manhã de Domingo" | `install`, `render`, `ALBUMS` |
| `js/ui.js` | `V.ui` (`UI`) | Navegação e histórico, o Voltar do Android, lista virtual de músicas (`VList`), seleção de várias, arrastar, cartões e prateleiras, menus, diálogos, toasts, barra do player, fila, tela "tocando agora", cor dinâmica, fluxo de importação, erros de reprodução | `go`, `step`, `hashName`, `onBack`, `goBack`, `render`, `refresh`, `resolve`, `playCtx`, `mountList`, `sel`, `selIds`, `shelf`, `sourceCard`, `menu`, `trackMenu`, `ctxMenu`, `playlistSub`, `newPlaylist`, `addTo`, `dialog`, `confirmDlg`, `promptDlg`, `closeDialogs`, `toast`, `details`, `applyAccent`, `openNp`, `closeNp`, `importFlow`, `addFolder` |
| `js/views.js` | `V.views` | As telas. Cada uma é `views.nome = (route) => ({ title, html, mount(el) })` | `inicio`, `busca`, `retrospectiva`, `biblioteca`, `albuns`, `album`, `artistas`, `artista`, `musicas`, `curtidas`, `playlists`, `playlist`, `genero`, `decada`, `mix`, `ajustes`; também define `UI.setSort`, `UI.sortItems` (as ordens de uma lista, para o menu), `UI.setQuery`, `UI.KEYS`, `UI.keysHTML`, `UI.retroPeriod`, `UI.retroSave`, `UI.retroIds`, `UI.vizTable` |
| `js/montar.js` | `V.montar` | A tela de montar uma playlist (1.7), um diálogo que abre também por cima do Fluxo: nome, de onde tirar músicas (sugestões, recentes, novas, curtidas, álbuns, artistas, busca), a ordem, ouvir um trecho e desfazer. Também desenha as sugestões da tela de uma playlist | `open(pid, aba)`, `sugHTML(playlist, rota)`, `hear`, `hearStop` |
| `js/fluxo.js` | `V.fluxo` | O palco do Fluxo, a interface alternativa em tela cheia: campo de cor tirado da capa, a capa que se arrasta para trocar de música, a onda da música como barra de progresso (decodificada do arquivo), título, letra em linhas ou inteira, o descanso e a tela inteira. As contas não usam o DOM e têm teste no Node | `show(on, { instant, restore })`, `setLayout(v, { tell })`, `back()`, `setWhole(on)`, `screen()`, `sleep()`, `flip(mudança)`, `state()`, `on`, `tab`; contas: `peaks`, `calmWave`, `sample`, `lineAt`, `fieldColors`, `titleSize`, `blend` |
| `js/rio.js` | (em `V.fluxo`) | O rio do Fluxo (1.7), o que ouvir em seguida: as abas, os cartões, a lista aberta, um álbum, artista ou playlist aberto ali mesmo, a busca e o teclado | `chip(aba, foco)`, `openInto('album:<id>')`, `goTo(rota)`, `rio` (`start`, `reset`, `rise`, `back`, `state`) |
| `js/platform.js` | `V.plat` | Integração opcional com a plataforma de artefatos do Claude (`window.claude`): downloads, app de desktop, exportar, recarga a quente | `exportBackup`, `saveFile`, `initDesktop`, `trayToggle`, `install`, `applyHot` |
| `js/pwa.js` | `V.pwa` | App instalável: registra o `sw.js`, preenche "Ajustes → Aplicativo" (botão Instalar, caminho no iPhone, "você está no app") e recebe músicas e atalhos vindos do sistema (`launchQueue`). Numa cópia parada, guarda os arquivos em `kv` `abrir`, assume e os abre depois de recarregar | `start` (chamado no boot), `install`, `openFiles(files)`, `launch(params)`, `usable`, `standalone()` |
| `js/aparelhos.js` | `V.devices` | As telas dos aparelhos conectados: Ajustes → Seus aparelhos (lista, estado, regra, botões), o diálogo do QR code, o link `#parear=` (o segredo sai do endereço na hora), a confirmação, "Quais músicas trazer?", o andamento no canto (`#task`) e os avisos. Preenche os ganchos `V.sync.ui` | `start` (chamado no boot), `section`, `invite`, `join`, `scan`, `allowLan`, `allowCamera`, `copyDetails`, `syncNow`, `unpair`, `setRule`, `stop`, `forget`, `removeNote`, `paired`, `pairing` (convite ou entrada em andamento), `hasCode` (link `#parear=` lido) |
| `js/copias.js` | `V.copia` | Uma Trilha ativa por aparelho (1.6.1): a trava `trilha:ativa` (Web Locks), o canal `trilha:copias` (BroadcastChannel) para perguntar o que a outra cópia faz, o aviso ("A Trilha já está aberta em outra janela" ou "foi aberta", com "Usar aqui") e a parada (`lost`), que pausa, grava o player, fecha os diálogos, chama `V.sync.sleep()`, cancela a importação, desliga a busca de imagens, limpa a Media Session e bloqueia as gravações. Não liga dentro de iframe nem sem Web Locks | `claim` (no começo do boot), `take(antes)`, `active`, `dormant`, `guarded`, `mute` |
| `js/equalizador-tela.js` | `V.eqTela` | As telas do equalizador (1.8): a página (Agora, Curvas e Arquivo), a janela de uma música ou de um artista, o editor, colar com o resumo, as cópias. Um clique chega por `data-act="eq"` e o que fazer vem em `data-key` (mapa `ACTS`) | `act`, `open('t:' + id` ou `'a:' + nome)`, `edit`, `paste`, `toggle`, `paint`, `sayOf(música)`, `link()` |
| `js/app.js` | | Boot, cliques (`data-go` e `data-act` → mapa `ACT`), atalhos de teclado, arrastar e soltar. Publica `UI.TOP` (as telas de primeiro nível) | `boot`, `ACT`, `grant` |
| `tests/library.test.mjs` | | Funções puras: caminho, LRC, qualidade, agrupamento de álbuns, separação de artistas e coletâneas | |
| `tests/retro.test.mjs` | | Diário e contas da Retrospectiva: totais, rankings, destaques, fusos e horário de verão, backup (também restaurado em outro aparelho), apagar e as corridas entre leitura, gravação e retomada | |
| `tests/artwork.test.mjs` | | Fotos e capas com respostas do Deezer simuladas: como confere artista e álbum, fila de pedidos, escolhas, cópias no aparelho (fila, falhas, pausa) e backup | |
| `tests/letras.test.mjs` | | A busca de letras sem navegador, com respostas prontas: título e versão, artista, duração, o que pede, os erros, o que fica guardado e o que nunca é trocado | |
| `tests/letras.mjs` | | As letras no navegador, num computador e num Android emulado (1.9): ligar, ver a letra chegar e acompanhar, sem internet, trocar, `.lrc`, Ajustes, Fluxo, falhas, e o volume em "Tocando agora" | Grupos: `computador`, `falhas`, `volume`, `celular`, `dentro` |
| `tests/lrclib.mjs` | | O LRCLIB de mentira dos testes, com a mesma forma das respostas do de verdade, e versos inventados | `lrclib(registros)`, `lrc`, `verse` |
| `tests/fluxo.test.mjs` | | As contas do Fluxo: onda (`peaks`), ondulação regular, `sample`, linha da letra (`lineAt`), cores do fundo e tamanho do título | |
| `tests/qr.test.mjs` | | O gerador de QR code: matrizes iguais, módulo a módulo, às de outro gerador (segno, em Python), capacidades, alinhamento, Reed-Solomon e o SVG | |
| `tests/sync.test.mjs` | | A sincronização sem navegador: dois (e três) aparelhos simulados em contextos `vm` separados, trocando operações e o estado completo | |
| `tests/permissao.test.mjs` | | A permissão de rede local do Android, sem navegador: a conferência do `sw.js` com respostas, esperas e recusas simuladas, e o `V.rede` | |
| `tests/aparelhos.mjs` | | Ponta a ponta dos aparelhos conectados: dois Chromium (computador e celular Android, com câmera e leitor de QR simulados) e o relay de `tests/servidor.mjs` | |
| `tests/duas-copias.mjs` | | A Trilha aberta duas vezes no mesmo aparelho (1.6.1): a trava, o aviso, quem assume e quando, a cópia parada que não grava, a sincronização com um dos aparelhos aberto duas vezes e o motivo em "Copiar detalhes" | |
| `tests/servidor.mjs` | | O site e um relay Nostr mínimo (NIP-01, NIP-42) num servidor só, para os testes dos aparelhos; confere ids e, se pedido, as assinaturas; `/ctl` é um quadro de recados entre processos | `startServer` |
| `tests/rede.mjs` | | Opcional (Linux, root): a conexão direta numa rede de verdade, com dois Chromium em network namespaces numa ponte e o mDNS do Chrome ligado: Wi-Fi comum, roteador sem multicast, dois roteadores, rede que volta, isolamento de clientes e o Android 17 sem a permissão de rede local (imitado com `iptables`) | |
| `tests/perf.mjs` | | Mede o desempenho com uma biblioteca sintética (padrão: 20 mil músicas) | |
| `tests/make_fixtures.py` | | Gera 21 arquivos de áudio de teste e `expected.json` | |
| `tests/tags.test.mjs` | | Confere `V.tags.parse` contra os arquivos gerados, e o campo `ARTISTS` em MP3, FLAC e M4A montados byte a byte | |
| `tests/e2e.mjs` | | Ponta a ponta no Chromium via Playwright | |
| `tests/navegador.mjs` | | A base dos testes de tela abaixo: acha o Playwright, entrega o app, abre um computador e um Android emulado (toques de verdade e o botão Voltar), prende a conexão entre aparelhos ao relay local, bloqueia o Deezer e o LRCLIB e conta as etapas | `start`, `ok`, `PC`, `PHONE` |
| `tests/playlists.mjs` | | Criar e montar playlists: a tela de montar, a seleção, arrastar, o menu com ✓, as sugestões, a fila que vira playlist | |
| `tests/fluxo.mjs` | | O Fluxo no navegador: o rio, a capa que se arrasta, a letra inteira, o descanso, o Voltar, e 7 estados em muitas formas de tela | |
| `tests/imagens.mjs` | | Fotos e capas entre dois aparelhos: a mesma imagem nos dois, e a busca que nunca troca uma que já existia | |
| `tests/inicio.mjs` | | O Início: o que cada cartão diz, nenhuma capa cortada em nenhuma largura, as setas, a prateleira que fica no lugar e a Trilha aberta de um dia para o outro (o relógio é simulado) | |
| `tests/navegar.mjs` | | As telas e o caminho entre elas (1.9.1): um título por tela, a seta de voltar do celular, a ordem das listas, a Biblioteca, o campo de busca e os menus sem repetição. E (1.9.2) a barra do player em todas as larguras e os cartões de gênero | |
| `tests/situacoes.mjs` | | Situações ruins e cantos da interface (1.7.1 em diante): banco lento ou que não abre, pasta que volta vazia, disco cheio e a proteção dos dados, volume, foco do teclado, dedo na tela, alto contraste; e, com nomes difíceis, todas as telas, menus e janelas em seis tamanhos, o celular deitado e a letra que acompanha | Grupos: `computador`, `pasta`, `volume`, `disco`, `dedo`, `abertura`, `deitado`, `contraste`, `telas` |
| `tests/envio.mjs` | | O envio entre aparelhos (1.7.1, 1.7.2 e 1.8.1): as músicas chegam iguais, byte por byte; o arquivo que sumiu lá e volta; o celular que enche no meio, pela cota e pelo disco; limpar a biblioteca ou desconectar no meio | |
| `tests/atualizacao.mjs` | | A troca de versão do app instalado (1.7.1), com a rede boa, lenta ou caindo e sem internet: uma página nunca mistura versões. Confere também o número da versão | |
| `tests/nativo.mjs` | | A ponte com o app para Android (`js/nativo.js`), com um app de mentira no lugar dele | |
| `tests/estranha.mjs` | | Uma biblioteca com tudo o que costuma quebrar uma tela: nomes enormes, vazios, em árabe e hebraico, com HTML e emojis. E curvas e regras no mesmo estilo, para qualquer biblioteca. Usada por `situacoes.mjs` e `estresse.mjs` | `strange`, `curves` |
| `tests/curvas.test.mjs` | | O texto do equalizador, sem navegador (1.8): ler, escolher a curva de cada música, colar, excluir, renomear, exportar, a conta do som e a junção entre aparelhos | |
| `tests/equalizador.mjs` | | O equalizador num computador e num Android emulado (1.8): as telas, o que fica gravado e o som que sai, medido de verdade | |
| `tests/estresse.mjs` | | Estresse: centenas de ações ao acaso, repetíveis pela semente, em cinco cenários ao mesmo tempo: computador, celular, tela média clara, e um computador e um celular com a biblioteca estranha; todos com curvas no equalizador, menos a tela média. Cliques, toques, teclas, botão direito, arrastar, segurar, deslizar e o Voltar. Falha com erro no console, estado impossível, tela mais larga que a janela, janela invisível ou sem o foco, uma curva experimentada que ficou tocando, ou se o que ficou gravado não for o que a tela mostrava | |
| `tools/empacotar.py` | | Ferramenta de entrega, fora do app: gera `dist/trilha-<versão>.zip` e `dist/trilha-<versão>-para-ia.md` (tudo num arquivo de texto). Veja "Entregar uma versão" | |
| `android/` | | Os dois apps para Android (APK), num projeto Gradle só: `app` (abre o site no Chrome) e `player` (toca a música ele mesmo). Como gerar, assinar, testar e conferir: `android/LEIA-ME.md` | |
| `android/app/src/test/` | | O teste da abertura, no Robolectric: o ícone, um atalho e o celular sem Chrome, no Android 10, 14 e 17, com um Chrome de mentira e a regra do Android para telas não declaradas | `./gradlew testDebugUnitTest` |
| `android/app/src/main/AndroidManifest.xml` | | Tudo o que o primeiro app faz, em `meta-data` da `LauncherActivity`: endereço, Chrome fixo, cores das barras, abertura, atalhos e links do site | |
| `android/player/src/main/java/` | | O segundo app (1.7.1): `TelaActivity` (o WebView com o site, a câmera, os arquivos, o Voltar, as barras), `TocandoService` (o serviço em primeiro plano com a notificação e a sessão de mídia), `Ponte` (as mensagens com `js/nativo.js`, só para o endereço do site), `Leitor` (o QR, com o ZXing), `Midia` (o que está tocando), `Cofre` e `Preparo` (a proteção da biblioteca com o celular quase cheio, 1.7.2) | |
| `android/player/src/test/` | | Os testes dele, no Robolectric: 19 casos no Android 8, 10, 14 e 16 | `./gradlew :player:testDebugUnitTest` |
| `android/assetlinks.json` | | A confirmação do site (Digital Asset Links). A cópia no ar fica em `https://halgazark.github.io/.well-known/assetlinks.json`, no repositório `Halgazark/Halgazark.github.io`. Sem ela, o app abre com uma barra de endereço em cima | |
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
| `lyrWeb` | `{ k, at, d?, ref? }` ou nada | O que a busca de letras sabe da música (1.9). `k`: `'auto'` (a busca achou), `'mine'` (a pessoa escolheu), `'own'` (ela preferiu a do arquivo), `'off'` (ela tirou), `'none'` (o LRCLIB não tem) ou `'inst'` (é instrumental). `at`, quando; `d`, a duração que a música tinha na procura; `ref`, o registro no LRCLIB. A busca nunca mexe numa música com `mine`, `own` ou `off`. Só `L.setLyrics` e `fileLyrics` escrevem aqui |
| `plays`, `lastPlayed` | number | Uma música conta como ouvida depois de min(30 s, max(5 s, metade da duração)) |
| `liked` | number | 0 ou o momento da curtida (ordena as Curtidas) |
| `likedAt` | number | Quando a curtida mudou pela última vez (curtir ou descurtir). Sempre cresce, mesmo no mesmo milissegundo. A sincronização fica com a mudança de `likedAt` maior |
| `from` | string | Só nas cópias recebidas de outro aparelho (versão 1.5): o id do par de onde veio. Apagar a música lá apaga a cópia aqui; apagar a cópia aqui não mexe lá |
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
| `lyrics` | `id` | `{ id, text, own? }`: a letra que aparece (LRC ou texto simples) e, quando outra tomou o lugar dela, a que veio no arquivo (`own`, 1.9) |
| `playlists` | `id` | `{ id, name, ids[], created, updated }`. A ordem de `ids` é a ordem da playlist; repetições são permitidas |
| `roots` | `id` | `{ id, name, handle, added }`: pastas vinculadas |
| `kv` | `k` | `{ k, v }`: chaves na tabela abaixo |

Num navegador que não deixa guardar nada (modo privado, frame sem armazenamento), `store.js` usa `Map`s em memória e `V.store.persistent` fica `false`. A interface avisa que a biblioteca dura só até fechar a página. Quem já tem uma biblioteca neste aparelho não cai aí por um banco lento: a Trilha espera, tenta de novo e, sem resposta, mostra "A biblioteca não abriu" (1.7.1).

| Chave `kv` | Valor |
| --- | --- |
| `settings` | `{ dynColor, webArt, webLyr, layout }`: destaque com a cor da capa; busca de fotos e capas (`true`, `false` ou ausente, enquanto a pessoa não decidiu: aí a tela Artistas oferece a busca); busca de letras (1.9, os mesmos três valores); a interface que abre com o app (`'classica'` ou `'fluxo'`) |
| `sorts` | `{ albuns, artistas, musicas }`: ordenação escolhida em cada tela |
| `player` | `{ v, ctx, queue, fromQueue, current, shuffle, repeat, volume, muted, rg, pos, heard, at }`. `v: 2` desde a 1.7.1: sem ele, um volume de 0,8 é o padrão antigo e passa para 1. `heard = { id, at, s }` é a audição da música atual que já contou: ao recarregar, ela continua em vez de contar de novo |
| `pos` | `{ id, t }`: posição na música atual, gravada a cada 5 s |
| `history` | `[{ id, at, src }]`, gravado na hora a cada música que conta |
| `play:<momento>:<id>` | Um registro do diário de escuta: `{ id, at, s, ti, ar, al }` (momento em ms com 13 dígitos, para a ordem das chaves ser a do tempo). Veja `js/retro.js` |
| `retroSeeded` | `true` depois que o diário começou pelo histórico recente da 1.0 (acontece uma vez só) |
| `demoDone` | `true` depois que os exemplos foram instalados uma vez (não voltam sozinhos) |
| `pathRules` | Versão das regras de caminho (`PATH_RULES`, hoje 2) com que as músicas gravadas já foram conferidas. Abaixo dela, `L.load()` refaz uma vez o que tinha vindo do caminho (seção "Arquivos sem tags: o caminho") |
| `tray` | Se os controles na barra de menus estão ligados (app de desktop) |
| `eq:texto` | As curvas e as regras do equalizador (1.8), no texto da pessoa, com comentários e blocos |
| `eq:modo` | `{ on, pct }`: equalizador ligado e intensidade (0 a 150). É de cada aparelho: não passa para o outro nem entra no backup |
| `eq:copias` | `[{ at, why, text }]`: como o texto era antes de cada mudança, as 10 últimas, a mais recente primeiro. O que chega sozinho do outro aparelho dentro de uma hora vale uma cópia só |
| `eq:quando` | Quando `eq:texto` mudou pela última vez (ms) |
| `sync:me` | `{ id, name }`: este aparelho para os pares (id aleatório de 16 hexadecimais; nome como "Celular Android") |
| `sync:pares` | Os pares: `[{ id, k, peer: { id, name }, rule, created, seen, synced, syncedLib, peerLib, need, more, ack, got, boxAt, lastCreated, stats, sent, bare, via, eq }]`. `k` é o segredo do par (base64url): quem lê o banco consegue falar como este aparelho com o par. `bare` (1.7): músicas vindas de lá que ficaram sem a capa na última comparação completa. `via` (1.7): como a última conexão direta abriu, só os tipos de endereço. `eq` (1.8): já recebeu todas as curvas daqui; depois disso, vai só o que muda |
| `sync:seq`, `sync:o:<número>` | O número da última operação daqui e o diário de saída: `{ seq, op, skip? }`, cada operação até todos os pares confirmarem (no máximo 5 mil) |
| `sync:excl` | Ids das cópias apagadas aqui, que não voltam sozinhas ("Receber de novo" esvazia) |
| `sync:pd` | Playlists apagadas: `{ id: momento }` (a remoção vence edições mais antigas, vindas de qualquer aparelho) |
| `sync:zera` | Momento do último "apagar histórico de escuta", daqui ou de um par: escutas até ele não voltam |
| `sync:antigos` | Pares desconectados: `{ id do par: id do aparelho }`, os 20 mais recentes. Conectar de novo o mesmo aparelho devolve a ele as cópias que vieram dele |
| `sync:eq` | `[[chave, { on, t, by, line, block }], …]`: cada curva e cada regra com a hora da última mudança (1.8), também as apagadas (`on: false`), para não voltarem do outro aparelho. Existe a partir da primeira conexão com outro aparelho |
| `arte:r:<chave do artista>`, `arte:a:<id do álbum>` | Uma imagem escolhida (`js/library.js`, bloco "imagens escolhidas"). Imagem da internet: `{ s, b, by, src: 'deezer', ref, name, how, at, cover? }`, com os endereços de 500 e 1000 px e, depois de baixada, `cover`, o id da cópia no store `covers`. Imagem do computador: `{ cover, by: 'manual', src: 'arquivo', at }`. Volta ao padrão: `{ off: 1, by: 'manual', at }`. A busca não achou: `{ none: 1, by: 'auto', at }` (procura de novo depois de 30 dias). `by: 'manual'` é escolha da pessoa e vale mais que tudo; `'auto'` só preenche o que falta. Entre dois aparelhos, veja "Imagens" nas regras da junção. Todo valor passa por `L.cleanArt` |

**sessionStorage `trilha:fluxo`** (versão 1.4): `'1'` ou `'0'`, se o Fluxo estava aberto nesta aba. Ao recarregar a página (F5), o boot abre o Fluxo de novo se ele estava aberto (e a escolha em Ajustes continua sendo o Fluxo). Numa janela nova, sem o valor, vale a escolha: o Fluxo abre se a âncora for vazia ou `#inicio`.

**localStorage `vitrola:player`** (nome antigo, mantido): cópia do estado do player gravada ao esconder ou fechar a página (`pagehide`, `visibilitychange`). O IndexedDB pode não terminar de gravar nesse momento. Na volta, `P.restore()` usa a cópia mais nova pelo campo `at`.

## Eventos (`V.on(nome, fn)` / `V.emit(nome, dados)`)

| Evento | Dados | Emitido por | Ouvido por |
| --- | --- | --- | --- |
| `library` | | `library.js` (`changed`, agrupado em 60 ms) | `ui.js` (redesenha a tela), `player.js` (some a música atual se foi removida), `equalizador.js` (a música pode ter mudado de nome ou de artista) e `equalizador-tela.js`, `fluxo.js`, `rio.js` e `montar.js` (se redesenham), `artwork.js` e `letras.js` (procuram o que falta), `sync.js` (conta ao outro que há músicas novas) |
| `import` | `job` = `{ total, done, added, updated, failed, removed?, cancel, quota, mode, rootId, finished? }` | `library.js` (`importEntries`) | `ui.js` (barra de progresso `#task`) |
| `like` | `id` | `library.js` (`toggleLike`), `sync.js` (curtida vinda de outro aparelho) | `ui.js`, `rio.js`, `sync.js` (vira operação) |
| `playlists` | `{ id, del? }` ou nada | `library.js` (qualquer mudança em playlist), `sync.js` | `ui.js` (barra lateral e telas de playlist), `montar.js`, `rio.js`, `sync.js` (vira operação) |
| `removed` | tracks removidas | `library.js` (`removeTracks`, antes de apagar) | `sync.js` (operação `rm`, ou a cópia entra em `sync:excl`) |
| `listen` | registro do diário `{ id, at, s, ti, ar, al }` | `retro.js` (ao contar e, se o tempo ouvido cresceu 5 s ou mais, ao terminar) | `sync.js` (operação `l`), `equalizador-tela.js` (as últimas músicas ouvidas) |
| `art-set` | `{ kind, key, v, old }` | `library.js` (`setArt`) | `sync.js` (operação `art`, só escolhas da pessoa) |
| `listening-cleared` | momento | `library.js` (`clearListening`) | `sync.js` (operação `z`) |
| `backup-restored` | | `library.js` (`importBackup`) | `sync.js` (compara tudo na próxima conexão) |
| `sync` | | `sync.js` (estado de um par mudou, agrupado em 80 ms) | `aparelhos.js` (redesenha a seção) |
| `synced` | `{ pair }` | `sync.js` (chegou algo de outro aparelho: músicas, curtidas, playlists, escutas) | `aparelhos.js` (redesenha Início e Retrospectiva) |
| `rede` | `{ was, now }`: o `V.rede.state` de antes e o de agora | `rede.js` (mudou o estado, ou a permissão "Rede local" do site) | `sync.js` (conta ao outro aparelho, no `hi`), `aparelhos.js` (redesenha, oferece a permissão e tenta de novo quando ela chega) |
| `lyrics` | id da música | `letras.js` (a procura começou ou acabou, ou a letra mudou) | `ui.js` (o painel "Letra") e `fluxo.js` (as três linhas), se for a música da tela |
| `track` | track ou `null` | `player.js` (ao carregar e ao restaurar) | `equalizador.js` (a curva da música; vem antes de todos) e `equalizador-tela.js`, `ui.js` (barra, cartões, fila), `fluxo.js`, `rio.js`, `letras.js` (procura a letra dela antes das outras), `platform.js` (bandeja) |
| `state` | | `player.js` (tocar, pausar, carregando) | `ui.js`, `platform.js`, `equalizador-tela.js` (o editor) |
| `time` | | `player.js` (`seek`, `timeupdate`) | `ui.js` |
| `volume` | | `player.js` | `ui.js` |
| `queue` | | `player.js` (fila ou contexto mudou) | `ui.js`, `rio.js` |
| `mode` | | `player.js` (aleatório ou repetir) | `ui.js` (o mesmo estado em todos os botões), `rio.js` |
| `play-error` | `{ track, code, auto? }`, com `code` = `permission`, `session`, `codec`, `missing` ou `error` | `player.js`, `ui.js` | `ui.js` (toast com a ação certa) |
| `permission` | | `ui.js` (acesso à pasta concedido pelo toast), `aparelhos.js` (o mesmo, pedido pelo outro aparelho) | ninguém por enquanto (gancho livre) |
| `view` | route | `ui.js` (`render`) | `fluxo.js` (marca a interface escolhida nos botões de Ajustes), `equalizador-tela.js` (sair da página larga a curva que era só experimentada) |
| `art` | | `library.js` (`setArt`, agrupado em 120 ms; `importBackup`), `artwork.js` (`setOn`) | `ui.js` (redesenha a tela e a barra), `player.js` (capa da notificação do sistema), `fluxo.js` (palco), `rio.js` (cartões) |
| `art-progress` | `V.art` | `artwork.js` (andamento da busca automática) | ninguém por enquanto (o texto de Ajustes, `#art-status`, é trocado direto) |
| `fluxo` | `true` ou `false` | `fluxo.js` (`F.show`) | ninguém por enquanto (gancho livre) |
| `eq` | | `equalizador.js` (`apply`: mudou o texto, o liga e desliga, a intensidade ou a prévia) | `equalizador-tela.js` (redesenha a página, a janela, o botão do player e as etiquetas) |
| `eq-texto` | o motivo (`'colar'`, `'curva'`, `'escolha'`, `'excluir'`, `'arquivo'`, `'copia'`, `'desfazer'`, `'backup'` ou `'aparelho'`) | `equalizador.js` (`commit`, depois de gravar ou de desistir) | `sync.js` (vira operação `eq`, menos o que veio de outro aparelho) |
| `settings-mounted` | elemento da tela | `views.js` (Ajustes) | `platform.js` (app de desktop do Claude) e `pwa.js` (app instalável), os dois na seção `#desk-set` |
| `listens-cleared` | | `retro.js` (`clear`) | `player.js` (esquece a audição que retomaria depois de recarregar) |

Os ganchos das telas para o motor dos aparelhos não são eventos: `aparelhos.js` preenche `V.sync.ui` com `ask(par, resumo)` (devolve a regra `'tudo'`, `'curtidas'` ou `'nada'`), `progress(par, sessão)`, `done(par, resultado)`, `paired(par, papel)`, `left(par)` (o outro aparelho desconectou este) e `needPerm(par)`.

## Rotas e contextos tocáveis

- **Rota:** `{ v: 'album', id: 'a12ab' }`. `UI.go(rota)` navega, `UI.step(-1 | 1)` volta ou avança, `UI.refresh()` redesenha mantendo a rolagem, as prateleiras e o foco. Com o Fluxo na frente, `UI.go` para um álbum, artista ou playlist abre dentro dele.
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
- **Tocar:** `UI.playCtx(ctx, { shuffle, index })` toca um contexto. Sem `index`, começa pela primeira ou, com o aleatório ligado, por qualquer uma. Um botão com o ícone do aleatório nunca toca: `data-act="shuffle-toggle"` só troca o modo. O `src` vai para o histórico e aparece como "Tocando de..." na tela cheia.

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
   10. `V.pwa.start()`: passa a receber as músicas e os atalhos que o sistema mandar (app instalado) e abre os arquivos deixados em `kv` `abrir` por uma cópia que assumiu.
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
   1. `P.playContext(ids, índice, src)` monta a ordem (aleatória ou não);
   2. `load(id)` pede o arquivo a `L.getFile(t)`, que pode pedir permissão à pasta ou sintetizar o exemplo;
   3. cria um `blob:` URL e toca. Com alguma curva em uso, `V.som.ready()` põe antes o `<audio>` no caminho do equalizador, e `V.eq.swap()` troca a curva junto com o arquivo (1.8);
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
   - no celular só há 4 abas: diga em `TAB` (`js/ui.js`) qual delas acende. É também para onde a seta de voltar leva quando não há tela anterior.

   Se for tela de detalhe: acrescente em `SECTION` (`ui.js`) qual item do menu deve ficar aceso.
4. **Um `<h1>` por tela, dentro do `html` dela**, com `pageH(título, contagem, botões)` ou `hero(...)`. No celular, o `title` já aparece na barra do alto: `pageH` esconde o `<h1>` ali, e o `hero` esconde o da barra. Numa tela sem nenhum dos dois, `<h1 class="sr">`. Acrescente-a em `routes`, de `tests/navegar.mjs`.
5. Link para ela: `<button class="c-link" data-go="minhaTela" data-id="...">`. Não use `href="#..."` em links internos: só as telas de primeiro nível têm âncora.

### Adicionar uma ação de clique
1. Em `js/app.js`, acrescente uma entrada no mapa `ACT`: `'minha-acao': (el, evento) => { ... }`.
2. No HTML: `<button class="ib" data-act="minha-acao" data-id="..." aria-label="...">`. Os parâmetros vão em atributos `data-*`.

Não adicione `addEventListener` por botão: um único ouvinte de clique em `document` despacha tudo.

### Abrir algo por cima da tela
1. Um diálogo sai de `UI.dialog` e já fecha com Esc, com um toque fora e com o Voltar do Android. O foco vai para o primeiro campo ou botão à vista. Se o botão que está com o foco for sumir, passe o foco adiante antes.
2. Uma camada própria (como a letra inteira do Fluxo) chama `const solta = UI.onBack(fechar)` ao abrir e `solta()` quando fecha por outro caminho. Sem isso, o Voltar do Android sai da Trilha.
3. Escolha o `z-index` na tabela "Camadas" de `docs/DESIGN.md`.
4. Confira no celular que a janela aparece. As classes que escondem algo por tamanho de tela têm nome próprio (`.t-wide`, `.t-slim`): na 1.7, `.wide { display: none }` escondia também as janelas `.dlg.wide`, e três delas abriam invisíveis no celular. Janela nova entra na lista do grupo `telas` de `tests/situacoes.mjs`.

5. Se um Enter dentro de um campo fecha a janela: `if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault();` antes de fechar. Sem isso, o resto da mesma tecla aperta o botão que recebe o foco de volta (1.8.1).

### Pôr algo que se arrasta
1. Um `<input type="range">` já vem com a regra do dedo (`slide`, em `ui.js`): rolar a tela a partir dele não muda nada. Um controle próprio, como a onda do Fluxo, precisa decidir pela direção: só vale depois que o dedo andar de lado.
2. Trate `pointercancel`: o sistema pode tomar o toque no meio (gesto de voltar, ligação), e o controle não pode ficar preso.
3. O que se arrasta pertence à música, ou à tela, em que o arrasto começou. Guarde qual era e confira ao soltar: ela pode ter acabado nesse meio-tempo.
4. Uma tela que se redesenha sozinha não pode trocar o elemento que está na mão da pessoa.

### Mostrar um aviso
`UI.toast('Texto', { key, action, run, ms })`. Dê a mesma `key` aos avisos do mesmo assunto: o novo toma o lugar do anterior, em vez de empilhar e cobrir os botões. O que muda uma playlist ou a fila oferece "Desfazer", que devolve só o que saiu, sem apagar o que mudou depois.

### Adicionar uma prateleira
`UI.shelf('Título', cartões, 'rota do "Mostrar tudo"')`, com cartões de `UI.albumCard`, `UI.artistCard`, `UI.playlistCard` ou `UI.sourceCard` (que diz o tipo embaixo do nome). Uma prateleira tem um tipo de coisa só, a não ser que o título diga a mistura ("Continue ouvindo").

### Adicionar um ajuste
1. Valor padrão em `UI.settings` (`js/ui.js`).
2. Leitura no `boot()` e gravação em `saveSettings()` (`js/app.js`, também em `UI.saveSettings`). Hoje `saveSettings` grava `dynColor`, `webArt`, `webLyr` e `layout`: inclua o campo novo.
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

```bash
node tests/library.test.mjs
```

Precisa do Node 18 ou mais novo. Resultado atual: 127 de 127. Desde a 1.7, também: as sugestões (`L.suggest`), as mudanças de ordem numa playlist e a limpeza das capas.

```bash
node tests/retro.test.mjs
```

Diário de escuta e contas da Retrospectiva, sem navegador (Node 18 ou mais novo), e o backup, inclusive restaurado em outro aparelho com os mesmos arquivos fora das pastas. Resultado atual: 62 de 62.

```bash
node tests/artwork.test.mjs
```

Fotos e capas, sem rede e sem navegador, com respostas do Deezer simuladas: a conferência de artistas e álbuns, a regra do nome sozinho, os valores guardados (`L.cleanArt`, que só aceita endereços do Deezer), o que aparece na tela, as cópias no aparelho, os erros (limite de pedidos, sem internet, resposta estranha), a busca desligada e o backup. Resultado atual: 86 de 86.

```bash
node tests/letras.test.mjs
```

A busca de letras (1.9), sem rede e sem navegador, com o LRCLIB de mentira de `tests/lrclib.mjs`: separar o título do que não muda a letra, a versão (ao vivo, acústica, remix...), o artista entre vários, a duração, o que vai no pedido, a ordem da busca, os erros (sem internet, limite de pedidos, resposta estranha, disco cheio), o que fica guardado, o que a busca nunca troca e a releitura do arquivo. Resultado atual: 123 de 123.

```bash
node tests/fluxo.test.mjs
```

Contas do Fluxo, sem navegador: a onda (`peaks`, `calmWave`, `sample`), a linha da letra em cada instante (`lineAt`) e as cores do fundo (`fieldColors`). Resultado atual: 42 verificações.

```bash
node tests/qr.test.mjs
```

O gerador de QR code: matrizes iguais às de referência (feitas pelo segno, em Python, em várias versões, níveis e máscaras), capacidade de cada versão, padrões de alinhamento, o exemplo de Reed-Solomon da norma, a escolha da versão (inclusive com acentos) e o SVG. Resultado atual: 32 verificações (Node 20 ou mais novo).

```bash
node tests/curvas.test.mjs
```

O texto do equalizador (1.8), sem navegador e sem som: ler curvas, regras, blocos e comentários, com os erros que cada linha pode ter; qual curva vale para cada música (música antes de `*`, a de cima, vários artistas, acentos, versões, Remix e Deluxe); colar com o resumo, trocar o igual e juntar o resto; excluir, e a recusa de excluir uma curva em uso; renomear; exportar e ler de volta; a resposta dos filtros e o quanto baixar antes; e a junção entre aparelhos, com um relógio adiantado e, ao acaso, três aparelhos que mudam coisas e se encontram em qualquer ordem. Resultado atual: 204 verificações.

```bash
node tests/sync.test.mjs
```

A sincronização sem navegador: cifra e chaves do par, as assinaturas de `js/nostr.js` contra os 8 vetores de assinatura do BIP-340 e o id dos eventos (NIP-01), operações locais, a primeira conexão (estado completo), os recados, a junção que conserta diferenças, o repasse com três aparelhos, desconectar e conectar de novo, o par guardado e, desde a 1.7, qual imagem vale entre dois aparelhos, as capas que não podem sumir e a playlist montada música por música; e, desde a 1.8, as curvas do equalizador (a mudança mais nova vence, o apagado não volta, três aparelhos, recados perdidos ou tortos, um aparelho sem espaço, um par numa versão anterior); e, desde a 1.9, as letras (a música nova chega com a dela, e ligar a busca num aparelho liga no outro). Resultado atual: 134 verificações.

```bash
node tests/permissao.test.mjs
```

A permissão de rede local do Android (1.6.2), sem navegador e em uns 7 s (as esperas são de verdade):
- a conferência do `sw.js`, com endereços que respondem, ficam mudos ou recusam na hora, com e sem internet;
- o `V.rede`: a versão do Android e o navegador (também no Firefox), quando não precisa conferir, o pedido aceito, recusado e aceito depois, a troca do 4G pelo Wi-Fi, o service worker antigo que não conhece a pergunta e a cópia parada, que não fala com a rede.

Resultado atual: 51 verificações.

```bash
python3 tests/make_fixtures.py /tmp/fixtures
```

```bash
node tests/tags.test.mjs /tmp/fixtures
```

Precisa de `ffmpeg`, `pip install mutagen pillow` e Node 20 ou mais novo. Resultado atual: 21 arquivos e mais os montados no próprio teste (o campo `ARTISTS`; acentos gravados numa codificação e declarados em outra), 206 verificações.

```bash
node tests/e2e.mjs /tmp/fixtures /tmp/capturas
```

Precisa do Playwright com Chromium. Resultado atual: 107 etapas, sem erros no console. O teste sobe um servidor próprio numa porta livre e cobre:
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
- Fluxo (1.4): escolher em Ajustes e continuar aberto ao recarregar; tocar pelo rio, com a onda do arquivo e a letra sincronizada; a onda como barra de progresso (teclado, clique e dica); abas e cartões pelo teclado e a busca; o menu do cartão e a tecla Q; Esc, o botão Clássica e a tecla V; o nome do artista; janela nova e atalho para uma tela (com a trava da 1.6.1: a janela nova assume, a primeira mostra o aviso, e a vez volta quando a nova fecha); tela baixa no tema claro, sem nada sobreposto; a fila aberta numa tela média, coberta pelo Fluxo e pela tela cheia; e o celular.

Sem a pasta de fixtures, ele pula a importação. Se ele não achar o Playwright, aponte a variável `PLAYWRIGHT` para o pacote.

Depois de mudar algo visual, olhe as capturas da segunda pasta.

```bash
node tests/playlists.mjs
node tests/fluxo.mjs            # ou "uso" (computador e celular) e "telas" (formas de tela), separados
node tests/inicio.mjs
node tests/navegar.mjs
node tests/letras.mjs           # ou só alguns grupos: computador, falhas, volume, celular, dentro
node tests/imagens.mjs /tmp/fixtures        # ou "vazio" e "cheio" no fim, separados
```

Os testes de tela, todos sobre `tests/navegador.mjs`: um computador (mouse e teclado) e um Android emulado ("Galaxy S24": toques de verdade e o botão Voltar), ao mesmo tempo. `CAPTURAS=pasta` guarda uma foto de cada etapa que falhar. Resultado atual, sem erros no console:
- `playlists.mjs`, 18 etapas: montar uma playlist (sugestões, busca, álbum inteiro, ouvir um trecho, mudar a ordem com o mouse, o dedo e o teclado, desfazer, fechar sem escolher nada), selecionar várias, arrastar até a barra lateral, o menu com ✓, as sugestões na tela da playlist, a fila que vira playlist e o Voltar;
- `fluxo.mjs`, 31 etapas: 23 de uso (o rio, a fila, a busca, o teclado, arrastar a capa e a onda, a letra inteira, o descanso, a tela inteira, o Voltar, uma camada por vez) e 8 de telas (muitas formas de tela em 7 estados cada, sem nada sobreposto, cortado ou fora; "reduzir movimento"; letra sem os tempos; biblioteca vazia);
- `inicio.mjs`, 14 etapas: com uma coleção montada no teste, o que cada cartão diz, os atalhos, nenhuma capa cortada de 760 a 2000 px, as setas, a prateleira que fica no lugar, o toque e o Voltar; e, com o relógio do Playwright (`ctx.clock`), a saudação e o Mix do dia que trocam sozinhos de um dia para o outro;
- `navegar.mjs`, 17 etapas (1.9.1 e 1.9.2): em cada tela, um `<h1>` só e o nome uma vez só à vista; a seta de voltar numa tela aberta direto; a ordem das listas em botões (computador) e num menu (celular); a Biblioteca com a conta de cada parte; o clique no campo de busca; "Suas playlists"; "Ver atalhos"; e os menus, que não repetem o que está à vista; e, na 1.9.2, a capa do player que abre "Tocando agora", os botões da barra sem passar por cima do tempo da música em 18 larguras, de 760 a 1920 px, e os gêneros em cartões neutros, com a conta e a mesma cor em Buscar, na página, no Início e no Fluxo;
- `letras.mjs`, 26 etapas (1.9), com o LRCLIB de mentira: ligar pelo painel "Letra" e ver a letra chegar e acompanhar; o que sai do aparelho, pedido por pedido (só título, artista e duração; sem cookie, sem referrer, sem nome do app); a coleção inteira; sem internet, depois de recarregar; não encontrada, trocar, tirar, abrir um `.lrc` antigo, voltar para a do arquivo; Ajustes; o serviço fora do ar, sem internet e a resposta que chega depois de trocar de música; o arquivo lido de novo, ou trocado por outra gravação; o Fluxo; o celular; dentro de um iframe; e o volume em "Tocando agora", em nove tamanhos de janela, sem um botão cobrir o outro;
- `imagens.mjs`, 11 etapas: 5 com o celular vazio e 6 com o celular que já tinha as músicas. Um Deezer de mentira dá a cada aparelho imagens diferentes para o mesmo nome, para se ver de quem é cada uma. Com o código da 1.6.2, passam 2 das 5 e 4 das 6.

```bash
node tests/equalizador.mjs
```

O equalizador no navegador (1.8), num computador e num Android emulado ao mesmo tempo. Resultado atual: 31 etapas, sem erros no console. O som é medido de verdade: as músicas do teste são tons puros criados na hora, e o volume que sai do app em cada frequência tem que ser o da conta (`V.curvas.response`). Cobre colar com o resumo e os erros, a curva que troca junto com a música, a música sem curva que sai igual, escolher para a música ou para o artista, o editor (mouse, dedo, teclado, segurar − e +, sair sem salvar), renomear, excluir uma curva em uso, Desfazer, as cópias, editar o arquivo inteiro, Copiar, Compartilhar e Salvar, a intensidade, o liga e desliga, o backup e o que continua gravado depois de recarregar. Desde a 1.8.1, também: músicas chegando com a tela em uso, rolar com o dedo em cima de um controle, o editor aberto com a música pausada, um arquivo que começa com linha em branco e uma cópia estragada na lista.

```bash
node tests/situacoes.mjs                    # ou só alguns grupos: node tests/situacoes.mjs deitado telas
node tests/envio.mjs /tmp/fixtures
node tests/atualizacao.mjs
node tests/nativo.mjs
```

Os testes da 1.7.1 e da 1.7.2, com o que as versões seguintes acrescentaram. Cada etapa nasceu de um defeito que existia na versão anterior (as de `nativo.mjs`, da ponte nova). Resultado atual, sem erros no console:
- `situacoes.mjs`, 85 etapas, em nove grupos: o banco que demora, não abre ou apaga devagar, a pasta que volta vazia, o disco que enche no meio da importação e o pedido de proteção dos dados, o volume (e o do celular), pausar uma música que ainda abre, o foco do teclado em menus, janelas e no Voltar, o toque fora de uma janela ou de um menu, a fila de 3.000 músicas, o backup, o dedo que fica na tela, que rola por cima da barra de tempo ou que perde o toque no meio, o mini player, "Tocando agora" com o celular deitado, a letra que acompanha, o alto contraste (pelas cores de uma foto de cada controle), e o grupo `telas`: com a biblioteca de `estranha.mjs`, todas as telas (o equalizador nas três partes, com curvas e regras de nome enorme), a barra, a fila, o Fluxo, os menus e 24 janelas em 1440, 860, 360, 320 e 280 px de largura e num celular deitado, sem nada fora da tela, transbordando, cortado sem "…", por cima de outro texto, invisível ou sem o foco;
- `envio.mjs`, 18 etapas, com dois aparelhos: cada música chega igual ao arquivo do disco, byte por byte, e vai direto para o `<audio>`; "Limpar biblioteca" no celular não tira nada do computador; um arquivo que sumiu lá não trava os outros, e volta quando ele volta; o celular que enche no meio (pela cota do site, pelo disco, ou entre o áudio e a letra) guarda o que coube, avisa, não baixa de novo à toa e não deixa áudio sem dono; "Limpar tudo" no meio de um envio não deixa nada voltar, nem ao reabrir; "Desconectar" no meio não promete que o envio continua e, sem internet, vale na hora;
- `atualizacao.mjs`, 5 etapas: um servidor que responde como o GitHub Pages publica uma versão nova com a rede boa, lenta, caindo no meio e sem internet, e cada página aberta tem o `index.html` e os scripts da mesma versão. Com o `sw.js` da 1.7, elas falham;
- `nativo.mjs`, 16 etapas: a ponte com o app para Android, com um app de mentira que guarda o que a página manda e responde como a `Ponte.java`; também sem o Compartilhar, como no app 2.0.

```bash
node tests/aparelhos.mjs /tmp/fixtures /tmp/capturas-aparelhos
ORDEM=computador node tests/aparelhos.mjs /tmp/fixtures   # ou ORDEM=celular
```

Os aparelhos conectados de ponta a ponta, com dois Chromium (computador 1280×860 escuro e celular Android "Galaxy S24" claro) e um relay Nostr mínimo (`tests/servidor.mjs`: WebSocket, NIP-01, NIP-42 e conferência das assinaturas BIP-340, que antes confere a si mesma com os vetores da norma). O Chromium sobe com WebRTC liberado para endereços locais (sem os nomes `.local`: isso fica para o `tests/rede.mjs`) e com uma câmera falsa; no celular, um `BarcodeDetector` simulado devolve o que estiver em `window.__qr` (o Chromium do Linux não tem leitor de QR). Quem abre a conexão direta é o aparelho de id menor, e os ids são sorteados: `ORDEM` fixa qual dos dois abre, e o resumo do fim diz qual abriu. Ao mexer na conexão direta, rode com as duas ordens. Resultado atual: 32 etapas nas duas ordens, sem erros no console. Cobre:
- dentro de um iframe, a seção explica que não funciona;
- o QR code na tela é o do link copiado; um código estragado dá aviso claro; o link aberto no próprio computador, numa outra aba, espera com o aviso das cópias (a outra está conectando), que explica que o link é para o outro aparelho, e o código do computador continua valendo;
- o código sai do endereço do celular, a Trilha pergunta antes de conectar, os dois se veem em Ajustes;
- "Quais músicas trazer?" com os números certos; o andamento nos dois; "Parar" e "Sincronizar agora" no celular e depois no computador (assim, em toda execução, um deles é o que não abre a conexão direta): interrompe, o outro avisa que pausou lá, não recomeça sozinho, continua na hora e de onde parou, e o "Pausado no …" some;
- músicas, capas, letras, curtidas, playlist, contagens (inclusive as de antes do diário) e Retrospectiva iguais; a música recebida toca;
- as curvas do equalizador nos dois, com o que cada um mudou, e sem texto aberto no relay (1.8);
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

Opcional: a conexão direta numa rede de verdade. Só no Linux, como root, com `iproute2`, `iptables` e `ebtables`; sem isso, avisa e sai com 0. O mesmo arquivo é o maestro e cada aparelho (`--aparelho pc|cel`). Cada cenário tem a sua rede, e todos rodam ao mesmo tempo (uns 50 s no total):
- uma ponte (`trbr<n>`, 10.78.<n>.1, onde ficam o site e o relay) e dois network namespaces (`trilha-cel<n>` e `trilha-pc<n>`);
- um Chromium em cada um, com `ip netns exec`, sem proxy, com o mDNS do Chrome ligado (como no celular) e vendo o site em 127.0.0.1 por um encaminhamento local (contexto seguro);
- os dois conversam por `/ctl` (o link do convite, o que cada tela mostrou, quantas músicas chegaram).

Com uma pasta de capturas no segundo argumento, cada aparelho guarda uma imagem da tela a cada aviso novo e tudo o que aconteceu, com a hora. O terceiro argumento escolhe um cenário, ou vários separados por vírgula. `ORDEM=computador` ou `ORDEM=celular` fixa quem abre a conexão: rode com as duas. Resultado atual: 7 cenários, nas duas ordens:
- `livre`, mesmo Wi-Fi com multicast: as 21 músicas chegam (uns 4 s);
- `sem-multicast`, roteador sem multicast (UDP 5353 bloqueado nos dois): a conexão não abre; o celular mostra "O Wi-Fi não deixou os dois aparelhos se acharem" com "Permitir a câmera" e "Copiar detalhes", o computador diz para tocar em "Permitir a câmera" no celular; com a permissão, a Trilha tenta de novo sozinha e as 21 músicas chegam;
- `dois-roteadores` (1.7), o celular num segundo roteador da casa, com a câmera já permitida: o computador não alcança o endereço dele, e ele só vê um nome `.local` do computador, que não passa de um roteador para o outro. Os números são os do relato da pessoa. O computador oferece "Permitir a câmera", e, com ela, as 21 músicas chegam; os dois desistem da tentativa perdida juntos;
- `volta` (1.7), a rede segura tudo e depois volta: sem ninguém tocar em nada, a Trilha tenta de novo em poucos segundos e as músicas chegam;
- `isolado`, isolamento de clientes (`ebtables` corta o caminho entre os dois na ponte), com a câmera já permitida no celular: a pessoa permite também no computador, não adianta, e os dois dizem por quê;
- `android17`, celular com Android 17 sem a permissão "Dispositivos por perto", na tela Início: um aviso oferece "Permitir", o computador aponta para o celular, e as 21 músicas chegam em seguida;
- `android17-recusa`, o mesmo em Ajustes, com o botão "Permitir no Android": a pessoa recusa, lê o caminho pelas configurações do celular e permite por lá; a Trilha percebe sozinha e traz as músicas.

**A imitação do Android 17** é feita com `iptables` na rede do celular: conexões TCP para endereços de rede local são recusadas na hora, e UDP não entra nem sai; o site e o relay fazem as vezes da internet e continuam passando. O pedido da página que faria o Chrome perguntar (`V.rede.ask`) é visto pelo teste (`page.route`), que responde como a pessoa e tira o bloqueio. O que isso não prova: os avisos de verdade do Chrome e do Android.

Ao mexer em `candKind`, `netSummary`, `netWhy`, `whyNow`, `V.rede`, `lanState` ou nos textos de falha, rode este também. Ele apaga as pontes e os namespaces ao sair. Foi ele que mostrou, na 1.6.1, que o Chromium 158 diz `disconnected` sem nunca ter conectado: no isolamento, o lado que tinha o endereço do outro passou de `checking` a `disconnected` em uns 15 s. Por isso `netWhy` só diz `caiu` com `up`.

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

Estresse com 400 ações por cenário e semente 1 (troque os números para variar; o terceiro argumento escolhe os cenários, por nome). Na 1.7.1 ele foi refeito: cinco cenários ao mesmo tempo, os gestos do celular e do mouse, a biblioteca estranha e, a cada quatro ações, uma conferência da tela inteira. Na 1.8, quatro deles começam com curvas no equalizador, as janelas recebem a maioria dos cliques e textos ao acaso nos campos, e a curva em uso é comparada com a que as regras mandam. Resultado atual (1.8.1): sem problemas com as sementes 41, 43, 67, 71 e 73, com 300 ações em cada cenário (7.500 no total). Foi a 41 que mostrou, um pouco antes, as músicas removidas que continuavam na fila. Um estado ruim só conta se durar 0,7 s: a foto pode pegar a tela no meio de uma mudança. Ele também confere que o Fluxo e a tela cheia nunca ficam abertos juntos, que a Clássica só fica inerte com um deles na frente e que a fila nunca aparece por cima deles.

```bash
node tests/perf.mjs
```

Mede, com 20 mil músicas sintéticas (ou o número passado), quanto levam `L.rebuild`, as ordenações, a busca e as contas da Retrospectiva. Referência num contêiner Linux comum (versão 1.4; a mesma conta varia uns 30% de uma rodada para outra nessa máquina, então compare o antes e o depois rodando os dois alternados, várias vezes):
- refazer os índices: de 90 a 140 ms. A 1.3.1, medida junto e alternada com a 1.4, deu de 90 a 120 ms. A parte nova da 1.4 (`applyArt`, que põe as fotos e capas escolhidas sobre as dos arquivos) leva 0,2 ms sem escolhas e menos de 3 ms com uma imagem da internet em cada um dos 1.910 álbuns e 500 artistas;
- ordenar por artista: uns 40 ms;
- buscar "amor": uns 17 ms;
- Retrospectiva do ano, com 10 mil audições: uns 35 ms;
- a correção única de `L.load()` para bibliotecas gravadas antes da 1.3.1: uns 75 ms com 20 mil músicas cheias de " - " (`repath`, uma vez só).

No navegador, com 20 mil músicas, o app abre em menos de 1 s, e cada tela desenha em até uns 75 ms (1.7: Início 20 ms, Músicas 72 ms, uma playlist com sugestões 28 ms, abrir o Fluxo 13 ms).

## Entregar uma versão

Com os testes passando:

```bash
python3 tools/empacotar.py
```

O número sai de `js/util.js`. Numa versão nova, troque-o em `V.versao` (`js/util.js`: aparece em "Sobre" e em "Copiar detalhes" e vai para o outro aparelho no `hi`), no `<meta name="versao">` do `index.html` (é por ele que o `sw.js` percebe a versão nova) e nos nomes dos arquivos no README. Se os dois primeiros não baterem, o script para. Entregue os dois arquivos que ele cria em `dist/`:
- o `.zip`, com o projeto inteiro;
- o `-para-ia.md`, com tudo num arquivo de texto, para IAs que não aceitam `.zip`.

A pasta `dist/` é gerada e fica fora do git (`.gitignore`): não edite nada nela. O script deixa de fora `dist/`, arquivos e pastas que começam com ponto, `__pycache__`, `node_modules`, as pastas `build` (as do Gradle) e a chave do APK (`*.jks`, `*.keystore`, `keystore.properties`, `local.properties`), além de APKs prontos.

**Os APKs** não mudam a cada versão da Trilha: os dois abrem o site. Só gere um novo se mudar algo em `android/` (nome, ícone, cores, atalhos, código, bibliotecas), com a mesma chave e um `versionCode` maior (`android/LEIA-ME.md`). Antes de entregá-lo, rode os testes dos dois apps; no de `android/app`, confira no `mapping.txt` que as telas do manifesto mantiveram o nome. Entregue os `.apk` à parte, fora do pacote. **O site sai antes do app:** o de `android/player` precisa de um site que já tenha o `js/nativo.js` (e o 2.1, para o Compartilhar das curvas, o da 1.8). Ao contrário, um site novo precisa funcionar com um app antigo: `js/nativo.js` lê a versão do app no nome do navegador (`TrilhaAndroid/2.1`) e só usa o que ele tem. O 2.0 continua valendo com a 1.8.

## Integração com a plataforma de artefatos

Tudo em `js/platform.js`, e tudo opcional. Sem `window.claude` (arquivo local, outro servidor), cada recurso some sem erro.

| Recurso | Com a plataforma | Sem a plataforma |
| --- | --- | --- |
| Backup | `claude.use('downloads')` e `save({ filename, data })`; se não houver downloads, oferece copiar o texto | `<a download>` com um `Blob` |
| App de desktop | `claude.use('desktop')`: botão "Instalar como app", ícone do Dock desenhado em canvas e controles na barra de menus (permissão `menu-bar`, declarada no manifesto `#claude-artifacts-manifest` do `index.html`) | Seção escondida |
| Exportar a página | Ouve `claude:export` e entrega todas as linhas da lista atual, não só as desenhadas | Nada |
| Recarga a quente | `claude.hot.snapshot` / `ready` guardam a tela, a busca e se a tela cheia ou o Fluxo estava aberto | Nada |
| Fotos e capas da internet | A busca some: dentro do artefato o navegador bloqueia scripts e imagens de fora (`V.art.available` fica `false`, em `js/artwork.js`). Sobra a troca por uma imagem deste aparelho | Busca no Deezer, se a pessoa ligar |
| Letras da internet (1.9) | A busca some, pelo mesmo motivo (`V.letras.available`). Ficam as letras dos arquivos e "Abrir arquivo .lrc…" | Busca no LRCLIB, se a pessoa ligar |
| Compartilhar | `<claude-share>` no topo | O elemento fica vazio |

O app instalável (PWA) é outra coisa: fica em `js/pwa.js`, funciona fora do Claude e não liga dentro do artefato.

## Limitações conhecidas

- **ALAC** (M4A sem perdas) só toca no Safari. Nos outros navegadores a faixa aparece marcada como "não toca aqui".
- **Pasta vinculada** só no Chrome e no Edge, com o app aberto como página principal. Dentro do artefato (iframe), cai no modo cópia.
- **Navegadores testados:** só Chrome/Chromium (computador e celular emulado). Firefox e Safari não foram testados.
- **A biblioteca é por endereço e por navegador:** `file://`, `localhost`, o artefato publicado e o endereço `https` do app instalável têm bibliotecas separadas. O backup em JSON leva curtidas, playlists, contagens e o diário de um para outro (sem o áudio). No computador e no Android, o app instalado divide a biblioteca com a aba do mesmo endereço, e no Android o APK de `android/app` também (ele abre o site no Chrome). O APK de `android/player` tem a dele, e conta como outro aparelho ("Celular (app)"). No iPhone, o app da Tela de Início tem a dele.
- **iPhone e iPad:** aberto pela Tela de Início, o iOS pode pausar a música quando a tela bloqueia ([WebKit, bug 198277](https://bugs.webkit.org/show_bug.cgi?id=198277)). Numa aba do Safari, ela continua. Ajustes avisa.
- **"Abrir com" e atalhos do ícone** só existem no Chrome e no Edge de computador. O Firefox de computador não instala apps da web.
- **Músicas "só nesta sessão"** ficam indisponíveis depois de recarregar, até a pasta ser adicionada de novo.
- **Tags:** o app só lê; não edita as tags dos arquivos.
- **Transições:** sem transição sem pausa (gapless) nem crossfade, porque o player usa um único `<audio>`.
- **Fotos e capas da internet:** dependem do Deezer (API pública, sem chave e sem contrato). As cópias dependem de o servidor de imagens permitir o download pelo navegador (CORS): hoje ele permite (conferido em 21 de dezembro de 2026, `docs/REFERENCIAS.md`); se mudar, as imagens continuam aparecendo pelo endereço, só que sem cópia. O Deezer não publica um limite de pedidos; a Trilha faz no máximo 4 por segundo. A regra prefere deixar um artista sem foto a mostrar a pessoa errada: nomes curtos ou muito comuns podem ficar sem foto (dá para escolher em "Trocar foto…").
- **Letras da internet (1.9):** dependem do LRCLIB (aberto, sem chave e sem contrato), e são escritas pela comunidade dele: uma ou outra vem com erro ou fora do tempo, e o que não está lá não aparece. A regra prefere não mostrar os tempos a mostrar tempos errados: com a duração mais de 3 s diferente, entra só o texto. Não dá para adiantar nem atrasar uma letra. Uma letra trocada à mão não passa para o outro aparelho, e o backup não leva letras.
- **Onda do Fluxo:** só de arquivos que o navegador decodifica, com até 12 minutos e 64 MB (6 minutos e 24 MB no celular e em aparelhos com menos de 4 GB de memória). Fora disso, fica a ondulação regular.
- **Aparelhos conectados:** veja "Limites" na seção "Aparelhos conectados (versão 1.5)" e a seção "Permissão de rede local do Android (versão 1.6.2)", no fim deste arquivo.
- **Uma Trilha por vez:** vale só dentro de um navegador (perfil). O Chrome e o Edge no mesmo computador já têm bibliotecas separadas e contam como aparelhos diferentes. Sem a Web Locks API e dentro do artefato, não há trava. A cópia parada que assume recarrega a página, em cerca de 1 s.
- **APK de `android/app`:** precisa do Chrome no celular, e é o Chrome que toca a música: o símbolo na barra de cima do Android é o dele (veja "Versão 1.7.1"). O teste da abertura vai até o pedido ao Chrome, num Android simulado; a 1.0.1 está em uso no celular da pessoa, com Android 17. Se o `assetlinks.json` sair da raiz do domínio (repositório `Halgazark.github.io`), volta a abrir com uma barra de endereço em cima. Veja a seção "App para Android (APK, versão 1.6)", no fim deste arquivo.
- **APK de `android/player`:** a biblioteca é separada da do Chrome, então é preciso conectar com o computador e receber as músicas de novo. Foi testado num Android 17 emulado, e não num celular de verdade.
- **Equalizador (1.8):**
  - uma música com curva sai mais baixa do que sem ela, no tanto que a curva sobe: sem isso, os picos distorceriam. Comparar com a tecla E mostra a diferença de volume junto com a do som;
  - depois que alguma curva entra em uso, o som passa pelo Web Audio até a página recarregar (`createMediaElementSource` não tem volta). Numa placa com outra taxa que não a do arquivo, quem converte passa a ser ele, e não o tocador; o navegador converteria de qualquer jeito;
  - o desenho e a conta das curvas são os de 48 kHz. Noutras taxas, os agudos saem um pouco diferentes do desenho: em 44,1 kHz, até 0,5 dB numa curva comum e 2,1 dB na mais extrema;
  - as curvas só passam entre dois aparelhos na 1.8 ou mais nova; o liga e desliga e a intensidade não passam;
  - Safari e Firefox não foram testados. No iPhone, não se sabe se a música com curva continua com a tela apagada.
- **Volume:** no celular, a Trilha não tem controle próprio e toca sempre a 100%; quem manda é o botão do aparelho. O caminho depois dela (o misturador do sistema, a conversão para a taxa da placa, o codec do Bluetooth, os efeitos do celular) está fora do alcance do app.
- **Diário de escuta:** cresce um registro por música ouvida (cerca de 150 bytes; 10 mil audições ocupam uns 1,5 MB) e não é podado sozinho. Dá para apagar em Ajustes.

## Diferencial: Retrospectiva particular (versão 1.1)

A pessoa escolheu a **Retrospectiva particular**: estatísticas de escuta calculadas no próprio navegador, no estilo "o seu ano em música", sem nada sair do computador.

- **Onde fica:** tela `#retrospectiva` (menu lateral; no celular, dentro da Biblioteca). No celular, o Início ganha o atalho "Retrospectiva" quando já há músicas ouvidas.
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
- **Quem manda:** a escolha da pessoa (`by: 'manual'`: uma opção da busca, uma imagem deste aparelho ou a volta ao padrão) vale mais que tudo e continua valendo com a busca desligada. O que a busca achou (`by: 'auto'`) só preenche o que falta, e só aparece com a busca ligada (`L.artAuto`). Ela nunca troca uma imagem que já existe, nem neste aparelho nem no outro (regras da junção, em "Aparelhos conectados").
- **Cópias no aparelho:** a FAQ de desenvolvedores do Deezer diz "No, images are not allowed to be stored for legal reasons" ([Deezer FAQs For Developers](https://support.deezer.com/hc/en-gb/articles/360011538897-Deezer-FAQs-For-Developers)). A primeira versão da busca seguia essa regra e mostrava as imagens só pelo endereço. A pessoa pediu a cópia para usar sem internet, e como o app é pessoal, a Trilha guarda as imagens que aparecem na tela, escolhidas ou achadas pela busca. Se o app for usado de outro jeito, reveja isso; para voltar atrás, basta não chamar `V.art.keep` e `V.art.keepAll`.
  - Como baixa: `fetch` com `mode: 'cors'`, sem cookies e sem referrer; confere os primeiros bytes (JPEG, PNG ou WebP, até 8 MB) e guarda pelo mesmo caminho das capas dos arquivos (`L.keepArt` → `L.coverFromBytes`). Álbum: a imagem de 1000 px; artista: a de 500 px.
  - Quando: logo depois de uma escolha, 3 s depois de abrir o app, quando a internet volta e em "Procurar de novo". Duas por vez; três falhas seguidas pausam até a próxima dessas ocasiões.
- **Na tela:** `UI.cover` mostra a cópia quando ela existe. Sem cópia, usa o endereço, com `referrerpolicy="no-referrer"` e `data-fb` (a capa dos arquivos); se a imagem não carrega (sem internet), troca para `data-fb` e depois para o desenho de capa vazia.
- **Dentro do artefato:** `V.art.available` é `false` (iframe ou `window.claude`): a busca some da interface e sobra a troca por uma imagem deste aparelho.
- **Backup:** o campo `art` leva só os endereços e as voltas ao padrão, sem `cover` (a cópia é deste aparelho; o outro baixa a dele). Imagens escolhidas do computador ficam de fora, como o áudio.
- **Testes:** `tests/artwork.test.mjs` e a seção "fotos e capas" do teste de ponta a ponta.

## Fluxo, a interface alternativa (versão 1.4)

A pessoa pediu: "faça também um layout/interface alternativa mais criativa para escutar músicas (mantenha a opção original e a mais disruptiva)". A Clássica continua igual; o Fluxo é uma tela cheia por cima dela, para deixar tocando.

- **Onde fica:** `js/fluxo.js` (o palco) e `js/rio.js` (o rio, 1.7), os dois em `V.fluxo`; a seção `#fx` do `index.html` e o bloco "Fluxo" do `css/app.css`. Visual em `docs/DESIGN.md`, seção "Fluxo"; por dentro em `docs/ARQUITETURA.md`, seção 15.
- **O palco:**
  - fundo: um campo de cor com três manchas tiradas da capa (`--c1`, `--c2`, `--c3`, registradas com `@property` para a troca de cor ser suave), que se move devagar e respira com o volume do trecho que toca (`--amp`);
  - a capa se arrasta para o lado, como uma carta de baralho, para trocar de música (1.7);
  - a onda da música como barra de progresso (`role="slider"`): clique ou arraste; setas ±5 s, PageUp/PageDown ±30 s, Home e End. A dica mostra o tempo e o verso cantado ali;
  - o título entra palavra por palavra; com letra sincronizada, três linhas, e a cantada em destaque. Tocar nelas abre a letra inteira (1.7): um verso leva a música até ele, e a tela não apaga;
  - descanso (1.7): depois de 5 s sem ninguém mexer (10 s no toque), ou com um toque na capa, ficam só a capa, o título, a letra e a onda (e, no toque, os três botões do meio).
- **O rio** (1.7), o que ouvir em seguida: as abas A seguir, Mix do dia, Recentes, Álbuns, Artistas, Playlists, Curtidas e Buscar. Baixo, é uma fileira em que tocar num cartão toca. Aberto, é uma lista, e tocar num álbum, artista ou playlist abre as músicas dele ali mesmo. A fila, a busca, uma playlist nova e "Adicionar músicas" também funcionam sem sair do Fluxo.
- **Camadas:** `#fx` tem `z-index` 44 e deixa a Clássica (`#app`) inerte. Menus, diálogos e avisos ficam fora do `#app` (`#layer`, `#toasts`) e aparecem por cima. A ordem toda está em `docs/DESIGN.md`, "Camadas". O Fluxo e a tela cheia nunca ficam abertos juntos: abrir o Fluxo fecha a tela cheia, e `UI.openNp` não abre com o Fluxo na frente. A fila flutuante (até 1199 px) fica por baixo dos dois e continua aberta quando eles fecham.
- **Mostrar ou escolher:** `V.fluxo.show(on)` só mostra ou esconde: Esc com nada aberto dentro dele, ou ir para uma tela da Clássica que não cabe no rio ("Mostrar tudo", Ajustes). `V.fluxo.setLayout('fluxo' | 'classica')` grava a escolha em `UI.settings.layout`: Ajustes → Interface, tecla V, o botão de onda do player (no celular, no Tocando agora) e o botão "Clássica" do Fluxo. Pelo botão "Clássica", um aviso diz como voltar ao Fluxo.
- **Uma coisa por vez:** Esc e o Voltar do Android passam por `V.fluxo.back()`: letra inteira, depois o que está aberto no rio, depois o rio, e só então sai do Fluxo.
- **Ao abrir o app:** com a escolha `fluxo`, o Fluxo abre na frente, a não ser que o endereço peça uma tela (`#curtidas`, `#busca`...). Ao recarregar a página, vale o que estava aberto nesta aba (`sessionStorage`, chave `trilha:fluxo`, gravada em `F.show`). Na recarga a quente do artefato, o snapshot leva `fx`.
- **Teclas com o Fluxo aberto:** V volta à Clássica e grava; Q vai para a aba A seguir; F ocupa a tela inteira; / e Ctrl+K vão para Buscar; A põe a música numa playlist; Alt+setas não fazem nada; espaço, setas, M, S, R e L funcionam como na Clássica. Nas abas e nos cartões, as setas andam, e Home e End vão às pontas.
- **Desempenho:**
  - um só `requestAnimationFrame` enquanto o Fluxo está aberto, e o da Clássica para;
  - o descanso e as mudanças grandes (abrir o rio, a letra inteira) só animam `opacity` e `transform`;
  - os cartões do rio são montados de 40 em 40, conforme a rolagem;
  - a onda é decodificada uma por vez, 350 ms depois de a música começar e só com o Fluxo aberto, a 8 kHz (`OfflineAudioContext`); as últimas 30 ficam em memória;
  - limites: 12 minutos e 64 MB, ou 6 minutos e 24 MB no celular e com menos de 4 GB de memória. Até a onda ficar pronta, ou fora dos limites, aparece uma ondulação regular, que não finge ser a música;
  - com "reduzir movimento" ligado no sistema, nada se mexe e as palavras do título aparecem inteiras.
- **Ao mexer no visual:** rode `node tests/fluxo.mjs telas`. Ele abre 7 estados em muitas formas de tela e aponta o que ficou sobreposto, cortado ou fora.
- **Testes:** `tests/fluxo.test.mjs` (as contas), `tests/fluxo.mjs` (o palco e o rio), a seção "Fluxo" do teste de ponta a ponta e as verificações de camadas do estresse.

## Aparelhos conectados (versão 1.5)

A pessoa pediu: "Eu quero que no celular eu tenha acesso as mesmas músicas que eu tenho no computador". O celular é Android, e ela escolheu o envio sem fio: o celular lê um QR code mostrado no computador, as músicas vão direto pelo Wi-Fi e ficam no celular para tocar sem internet; depois, só as novas. Em seguida acrescentou: "E eu quero que tenha as mesmas estatísticas nos dois, etc, como funciona no spotify".

- **Onde fica:** `js/qr.js` (`V.qr`), `js/nostr.js` (`V.nostr`), `js/sync.js` (`V.sync`, o motor, sem DOM) e `js/aparelhos.js` (`V.devices`, as telas), mais o bloco "aparelhos conectados" do `css/app.css`. Por dentro em `docs/ARQUITETURA.md`, seção 16; visual em `docs/DESIGN.md`, "Aparelhos conectados".
- **O que passa e por onde:**
  - **Músicas** (áudio, capa, letra e os dados da música): direto de um aparelho ao outro, por um canal de dados WebRTC, com os dois abertos. Ficam no celular como cópia (`src: 'blob'`, `from` = o par).
  - **Estado completo** (o diário de escuta inteiro, curtidas, playlists, playlists apagadas, imagens escolhidas, tocadas recentemente, as curvas do equalizador (1.8) e o último "apagar histórico"): pelo mesmo canal, no começo de cada conexão direta. Conserta qualquer diferença.
  - **Cada mudança** (curtida, escuta, playlist, imagem escolhida, curva ou regra do equalizador, música apagada, apagar histórico): uma operação no diário de saída, que vai cifrada num recado pelos relays. Chega mesmo que os dois nunca estejam abertos ao mesmo tempo.
- **Por que Nostr:** a página é estática (GitHub Pages) e não há servidor próprio. Os aparelhos precisam de um ponto de encontro gratuito, que o navegador alcance e que guarde o último recado enquanto o outro aparelho está fechado. Os relays públicos da rede Nostr fazem isso por WebSocket: guardam o último evento endereçável (tipo 30078, NIP-78) de cada chave e etiqueta `d`, e repassam na hora os efêmeros (tipo 21088), sem guardar. A Trilha usa quatro ao mesmo tempo (`CFG.relays`): se um cai, os outros levam.
- **ntfy.sh, não:** foi a primeira escolha e foi testado. O servidor público recusa publicações vindas de páginas da web (403, código 40399), de propósito, contra abuso. Contornar isso seria fugir de uma regra contra abuso: não volte a ele.
- **Pareamento** (`invite` no computador, `join` no celular):
  1. O computador sorteia `q` (16 bytes) e mostra o QR code do link `<site>#parear=<q em base64url>` (`V.qr.svg`, correção M).
  2. O canal do convite usa chaves tiradas de `q` (`inviteChannel`): as do Nostr e a do AES-GCM. Os recados são efêmeros (21088), com dados associados `'parear'`.
  3. O celular abre o link: `aparelhos.js` tira o código do endereço na hora (`history.replaceState`) e pergunta antes de conectar. Depois manda `join { id, name, nP }` a cada 3 s, por até 2 minutos.
  4. O computador aceita o primeiro `nP` (o código é de uso único), sorteia `nC` e responde `welcome { id, name, nC }`. Os dois calculam `k2 = SHA-256('trilha:par:' || q || nC || nP)`; o celular grava o par e responde `ok`. No computador, o par novo começa com a regra `'tudo'`; no celular, sem regra (ele pergunta "Quais músicas trazer?").
  5. Link aberto no mesmo navegador que mostra o código (mesmo `sync:me`): o computador responde `self`, e a tela explica que o link é para o outro aparelho. Fechar o diálogo do QR cancela o convite.
  6. De `k2` saem (`pairKeys`): as chaves Nostr do par (`'trilha:nostr:'`), a chave AES (`'trilha:aes:'`), o id do par (`'trilha:id:'`, 16 hexadecimais) e a etiqueta `d` de cada aparelho (`'trilha:d:'` + id do aparelho).
- **Recados** (o diário de saída):
  - `note(op)` grava a operação em `sync:o:<número>`. Tipos: `l` (escuta), `lk` (curtida), `pl` (a playlist inteira), `pd` (playlist apagada), `art` (imagem escolhida pela pessoa), `rm` (músicas apagadas, de 500 em 500), `z` (apagar histórico) e `eq` (curvas e regras do equalizador, em pedaços de até 6 mil caracteres, 1.8).
  - `publishBox` publica um evento 30078 por aparelho e par (`d` = a deste aparelho), cifrado com dados associados `'box'`: `{ v, from, name, at, ack, from0, upto, seq, ops, lib, need, eq }`. `ack` confirma o que chegou de lá, `lib` resume as músicas que este aparelho oferece `need` pede a comparação completa, e `eq: 1` diz que este lado entende curvas. Até 36 KB antes de cifrar: se passar, vão as operações mais antigas e o resto no próximo. O `created_at` sempre cresce (o relay guarda o maior).
  - Ritmo (`schedule`): no mínimo 15 s entre recados do mesmo par; 4 s depois de uma mudança, 10 s para confirmar o que chegou e 20 s para avisar músicas novas. Ao fechar ou esconder a página, publica na hora o que falta.
  - `onBox` aceita só recado do aparelho do par e mais novo que o último. Uma operação sai do diário quando todos os pares confirmaram (`prune`). Se faltou algo no meio (`from0` maior que o esperado), o par marca `need` e compara tudo na próxima conexão direta.
  - Com três ou mais aparelhos, o que chegou de um par é repassado aos outros (`forward`, com `skip` = de onde veio).
- **Avisos ao vivo** (efêmeros, dados associados `'live'`): `hi` ("estou aqui": ao ligar, a cada 2 minutos com a página visível, ao voltar para ela e quando a permissão de rede local muda; com `go: 1` quando a pessoa pede algo que precisa da conexão direta: "Sincronizar agora", "Receber de novo" ou outra escolha em "Trazer músicas de lá"; leva também a versão, a rede, o sistema e a permissão de rede local daqui, para o outro explicar uma falha, e, desde a 1.7, `fim`, a tentativa que acabou de falhar aqui, e `show`, a permissão que falta para este navegador mostrar o endereço dele), `hold` ("Parar"), `offer` e `answer` (a conexão WebRTC, com todos os candidatos de rede juntos) e `bye` (ao fechar; com `unpair: 1` em "Desconectar"). Aviso com mais de 5 minutos, ou repetido, é ignorado. O `at` de cada aviso (relógio de quem mandou) põe em ordem "Parar" e pedidos que chegam trocados por relays diferentes.
- **Avisos perdidos:** os relays não guardam os avisos ao vivo. O que sai enquanto o outro está sem conexão com todos eles (reconectando, a tela do celular acabou de acender) se perde. Por isso:
  - a oferta vai de novo a cada 4 s enquanto a resposta não chega (`signalingState === 'have-local-offer'`, no máximo os 30 s da sessão), e a mesma oferta (`sid`) faz o outro repetir a resposta (`s.reply`);
  - uma cópia atrasada de uma oferta velha não abre nada: `sid` de uma conexão que já terminou aqui (`rt.ended`) ou `at` mais velho que o da última oferta aceita (`rt.offerAt`);
  - tela acesa (`visibilitychange`) e internet de volta (`online`) chamam `pool.wake()`, que reconecta aos relays na hora, sem a espera crescente entre tentativas (até 1 minuto).
- **Conexão direta** (a sessão):
  - Começa (`maybeSession`) quando os dois estão abertos (o outro deu sinal há menos de 3 minutos) e um deles quer: comparação pendente (`need`), músicas novas lá (`lib` diferente do da última sincronização), mais músicas pela regra (`more`) ou uma imagem esperando. Quem tem o id menor abre a conexão.
  - Depois de uma falha, tenta de novo sozinha, com a página à vista: em 5, 15, 30, 60 e, daí em diante, 120 s (`AGAIN`, `later`, 1.7). A contagem volta ao começo se algo passou ou se a situação mudou (`renew`: a pessoa pediu, o relay ou a página voltou, o outro reapareceu). Se o outro nem respondeu ao convite, espera o próximo `hi` dele. Quem falha avisa (`fim`), e os dois recomeçam juntos. Depois de um "Parar" do outro lado, espera 30 minutos (a não ser que o outro peça). Depois de um "Parar" aqui, só volta com "Sincronizar agora" ou ao abrir a Trilha de novo.
  - "Parar", aqui ou lá, não é falha. A conexão direta costuma fechar antes de o `hold` chegar pelo relay: quando ele chega, a falha some, e a tela diz "pausado lá" em vez de "parou em…". O outro voltar a pedir (`hi` com `want`, ou uma oferta, mais novos que o `hold`) tira o "Pausado no …". "Sincronizar agora", "Receber de novo" e outra escolha em "Trazer músicas de lá" mandam `go` (`nudge`), e o outro tenta na hora, mesmo logo depois de uma falha. Isso importa porque quem abre a conexão é o de id menor, que pode ser qualquer um dos dois: sem isso, o pedido feito no outro ficava parado até 2 minutos.
  - No canal: `hello` (quem abriu a conexão, no `open`; o outro, só ao receber o dele), e cada um manda o estado completo (`state`) e a lista do que oferece (`man`: id, `tkey`, tamanho e capa). Arquivos e JSON grandes vão como `big`: um cabeçalho e pedaços de 64 KB, esperando o canal esvaziar acima de 4 MB.
  - `plan`: a regra deste aparelho decide (`'tudo'`; `'curtidas'` = curtidas ou numa playlist; `'nada'`; sem regra, pergunta). Fica de fora o que já está aqui (pelo id ou pela `tkey`) e o que a pessoa apagou daqui (`sync:excl`). No 4G ou 5G (`navigator.connection.type === 'cellular'`), não traz músicas. Traz só o que cabe em 95% do espaço livre. Pede primeiro as capas (40 por vez), depois as músicas, 3 por vez. As capas que esperam a música delas ficam em `L.held`, para nenhuma limpeza levar (1.7).
  - Quem envia (`provideTrack`) manda o arquivo, a letra e a música sem `src`, `rootId`, `from` e `plays`, com `extra` = os plays de antes do diário. Música de pasta sem permissão nesta sessão do navegador: responde `miss` com `perm`, e o aviso "Permitir" aparece no aparelho que envia.
  - Quem recebe (`takeTrack`) confere cada campo e o tamanho (`size === meta.bytes`) e grava áudio, letra e a música com `src: 'blob'` e `from` = o par. Plays = `extra` + as escutas dela no diário daqui, que já é a junção dos dois. A primeira música recebida tira os exemplos.
  - No fim, `done` dos dois lados e `bye`. `endSession` grava `synced`, as estatísticas da sessão e, se faltou algo, `more`. A tela fica acesa enquanto recebe (Wake Lock), e a Trilha pede armazenamento persistente.
  - O plano é feito uma vez por sessão. Pedido de mais músicas depois dele ("Receber de novo", outra regra em "Trazer músicas de lá", curtida de uma música que não está aqui com a regra "curtidas") passa por `wantMore`: a sessão fica marcada (`stale`), não apaga o pedido (`more`) ao terminar, e outra começa 1 s depois. Use `wantMore`, e não `pair.more = true`, para todo pedido novo.
- **Regras da junção:**
  - **Escutas:** juntam-se os registros do diário (`R.upsert`: o mesmo momento com a mesma música, pelo id ou pelo título, é um registro só; o que cresceu fica com o tempo maior). Cada registro novo soma um play na música e entra em "tocadas recentemente" (na comparação completa, a lista de recentes vem pronta do outro aparelho).
  - **Curtidas:** vale a mudança de `likedAt` maior, inclusive a de descurtir.
  - **Playlists:** vale a de `updated` maior, inteira. Apagar (`pd`) vence edições mais antigas que a remoção.
  - **Imagens** (`beats`, 1.7): a escolha da pessoa vence a busca automática, seja qual for a mais nova; entre duas escolhas da pessoa, a mais recente; entre duas da busca, a mais antiga, para a que já aparecia não ser trocada. Imagem do computador vem pela conexão direta; das imagens da internet vai só o endereço, e cada aparelho baixa a sua cópia.
  - **Apagar histórico:** vale para os dois (`sync:zera`); escutas até aquele momento não voltam.
  - **Música apagada:** apagar no computador apaga no celular só as cópias que vieram do computador (`rm`, conferido por `from`). Apagar uma cópia no celular não mexe no computador, e ela não volta sozinha (`sync:excl`); "Receber de novo" (`forgetExcluded`) traz de volta.
  - **Fotos e capas pela internet:** ligadas lá e nunca respondidas aqui, ligam aqui também.
  - **Curvas do equalizador (1.8):** cada curva com nome e cada regra é um item, com a hora da última mudança (`sync:eq`, `V.curvas.stamp`). Em cada item vale a mudança mais nova, e o apagado fica marcado, para não voltar. Uma regra que aponta para uma curva apagada sai junto (`join`). Uma regra que chega sem a curva dela espera pela comparação completa (`bring`). O texto daqui continua com a ordem, os comentários e os blocos dele; o que é novo entra no bloco de mesmo título. Antes de receber, fica uma cópia ("Vindo do outro aparelho"). Ligar, desligar e a intensidade são de cada aparelho.
- **A mesma música nos dois:** a cópia recebida guarda o id de lá. Arquivos iguais importados nos dois aparelhos (ids diferentes) se acham pela `tkey`: tamanho + `:` + nome do arquivo em minúsculas (`mapId`). Não mude a `tkey` sem migrar: pares antigos deixariam de reconhecer as músicas.
- **Desconectar:** os dois param de conversar na hora, também no meio de um envio, e as músicas que já passaram ficam. O outro aparelho avisa: "O … se desconectou". O par desfeito vai para `sync:antigos`: conectar de novo o mesmo aparelho devolve a ele as cópias que vieram dele (apagar lá volta a apagar aqui).
- **Onde não funciona** (`V.sync.why`): `'artefato'` (dentro do Claude: iframe ou `window.claude`), `'inseguro'` (página sem https) e `'navegador'` (sem `crypto.subtle`, WebSocket ou WebRTC). A seção de Ajustes explica cada caso.
- **Ao mexer no código:**
  - Toda mudança que precisa chegar ao outro aparelho emite um evento que `sync.js` escuta (`like`, `playlists` com `{ id }`, `listen`, `art-set`, `removed`, `listening-cleared`, `eq-texto`). Um dado novo precisa da operação em `note`, `cleanOp` e `applyOp`, e do campo em `buildState` e `mergeState`. Uma versão anterior confirma a operação que não conhece sem usá-la, e ela sai do diário: diga no recado e no `hi` que este lado entende, e só mande depois de o outro dizer (o `eq: 1` e o `shareEq`, na 1.8).
  - O que vem do par é aplicado dentro de `quiet()`, para não virar operação de novo (senão os dois ficam se mandando a mesma mudança).
  - Tudo que sai do aparelho passa por `seal`, com a chave do par. Nunca ponha nada legível nas etiquetas dos eventos, nem fora do texto cifrado. Os dados associados (`'box'`, `'live'`, `'parear'`) impedem que um recado seja reaproveitado como outro.
  - Confira tudo que chega do outro aparelho (`cleanOp`, `cleanPl`, `cleanSrc`, `takeTrack`, `takeCover`): ele é da mesma pessoa, mas o recado passou pela internet.
  - Formato: `v: 1` no recado, no estado e no `hello`. Se mudar, aceite o antigo: os dois aparelhos podem ficar em versões diferentes por um tempo. Pelo mesmo motivo, ao trocar a lista de relays, mantenha alguns em comum com a anterior.
  - **Quem recebe a conexão não manda nada antes de ouvir o outro** (`greet`, 1.6.2). No Chromium, o `open` desse lado vem um instante antes de o canal poder mandar, e a mensagem some sem erro: a sincronização parava por 60 s, de vez em quando (2 em cerca de 420 no laboratório). O `tests/aparelhos.mjs` perde sempre o que sair cedo demais.
  - `V.sync._t` é só para os testes.
- **Conexão direta no mesmo Wi-Fi (1.6):** o relato da pessoa foi "consegui conectar, só não sincronizou", com os dois no mesmo Wi-Fi. Causa: o Chrome esconde o endereço do aparelho na rede atrás de um nome `.local` (mDNS), que o outro só acha por multicast; muitos roteadores não repassam multicast entre os aparelhos, e sem TURN a conexão direta não abre. Com permissão de câmera ou microfone, o Chrome põe o endereço de verdade, e basta um lado ter. Por isso:
  - o celular lê o QR pela Trilha ("Ler código", `scan`: `getUserMedia` + `BarcodeDetector`, com "Colar o link" quando não dá), o que já pede a câmera;
  - `js/sync.js` anota os tipos de candidato de cada lado (`candKind`, `noteCands`, `s.net`) e, quando o canal nunca abriu, guarda o resumo em `lastFail.net` (`netSummary`); o `hi` leva o tipo de rede (`net`);
  - `js/aparelhos.js` tira o motivo (`netWhy`, e `whyNow` para o que vale agora) e o texto (`failText`), mostra "Permitir a câmera" (`allowCamera`) e "Copiar detalhes" (`copyDetails`, sem nenhum endereço), e tenta de novo sozinho quando a permissão vira `granted` (`retryAfterCamera`). Desde a 1.7, o botão aparece do lado cujo endereço está escondido, também no computador ("Permitir o microfone", se ele não tem câmera);
  - por dentro, com a tabela dos motivos, em `docs/ARQUITETURA.md`, seções 16.11 a 16.13.
- **O relatório de 21 de dezembro de 2026 (1.6.1):** a pessoa mandou o "Copiar detalhes" do computador (Windows, Edge 159): "sem conexão direta (motivo provável: isolado)", endereços daqui `mdns, stun`, de lá `ip, stun`, convite entregue, mesma saída para a internet, estado final `disconnected`. Três causas dão exatamente esse relatório, e ele não diz qual foi:
  - **a Trilha aberta duas vezes no mesmo aparelho** (o APK e o Chrome no celular, ou a janela do app e uma aba no computador): as cópias têm o mesmo id e o mesmo par e respondiam as duas; a sessão de um lado era trocada no meio, e a conexão caía antes de o canal abrir. Reproduzido no `tests/duas-copias.mjs` (4 de 4 rodadas falhavam) e corrigido com a trava (seção "Uma Trilha por vez (versão 1.6.1)");
  - **o Android 17 sem a permissão de rede local**, que a 1.6.1 não conhecia. É a causa mais provável no caso da pessoa: com a 1.6.1 nos dois aparelhos, a falha continuou. Seção "Permissão de rede local do Android (versão 1.6.2)";
  - **um Wi-Fi que não deixa os aparelhos conversarem** (o motivo `isolado`): no `tests/rede.mjs`, o Chromium 158 passou de `checking` a `disconnected` em uns 15 s, sem nunca conectar. A norma do WebRTC prevê isso: `disconnected` também quer dizer "verificou todos os pares e não achou conexão, mas ainda espera candidatos", e a Trilha nunca avisa que os candidatos acabaram.
  - Por isso, desde a 1.6.1, `s.net.up` anota se o ICE chegou a `connected` ou `completed`, e `netWhy` só diz `caiu` ("chegaram a se conectar, mas a conexão caiu antes de começar") com `up`. "Copiar detalhes" mostra "chegou a conectar" (sim, não, ou "não deu para saber" num relatório sem o campo) e as duas versões da Trilha (o `hi` leva `ver`, guardado em `rt.peerVer`). **`disconnected` sozinho não prova que a conexão abriu.**
- **Testes:** `tests/qr.test.mjs`, `tests/sync.test.mjs`, `tests/permissao.test.mjs`, `tests/aparelhos.mjs`, `tests/duas-copias.mjs` e, para a conexão direta numa rede de verdade, `tests/rede.mjs` (seção "Testes").
- **Limites:**
  - As músicas só passam com os dois abertos. O Android pausa a página com a tela apagada ou com a Trilha em segundo plano: a tela fica acesa enquanto recebe, mas a Trilha precisa ficar na frente.
  - Sem servidor TURN: em redes que não deixam conexão direta (algumas operadoras de 4G e 5G, Wi-Fi de empresa, de visitantes ou com isolamento de clientes), as músicas não passam; curtidas, playlists e escutas continuam pelos relays. Daí o "de preferência no mesmo Wi-Fi". Não use um servidor TURN público e gratuito para passar as músicas: seria abusar de um serviço de terceiros com tráfego pesado.
  - A saída da câmera (1.6) depende de um comportamento do Chrome (com a permissão, ele não esconde os endereços), conferido no Chromium 158. Se o Chrome mudar, o botão deixa de resolver, e a tela continua explicando o motivo. Dois computadores sem câmera nem microfone, num roteador sem multicast, não têm o que permitir.
  - Dois roteadores em casa (1.7, ARQUITETURA 16.13): resolvido no laboratório, com Linux e sem firewall. Que era esse o caso da pessoa é uma hipótese, e o firewall do Windows ainda pode barrar o primeiro pacote.
  - A permissão dada com "Só desta vez" vale até fechar a Trilha.
  - Músicas abertas só para esta sessão (`src: 'session'`) não vão.
  - Os relays são serviços de terceiros: podem sair do ar ou recusar recados. Veem a chave pública do par (aleatória), a hora, o tamanho e o IP de quem conecta. Os servidores STUN veem o IP.
  - Quem tiver uma foto do QR code e uma gravação do tráfego dos relays no momento do pareamento consegue calcular a chave do par. Mostre o código só para o seu celular.
  - As decisões usam o relógio de cada aparelho: um relógio muito errado pode fazer uma mudança antiga vencer, ou descartar escutas feitas logo depois de um "apagar histórico" vindo do outro aparelho.
  - Um aparelho que fica muito tempo fechado (mais de 5 mil operações esperando) perde as mais antigas do diário. A comparação completa recupera tudo, menos as músicas apagadas nesse intervalo: as cópias delas ficam nele.
  - A chave do par fica no IndexedDB (`sync:pares`): quem tem acesso ao navegador consegue falar como este aparelho.
  - Testado com dois Chromium, um deles simulando um Android ("Galaxy S24"), e, no `tests/rede.mjs`, em duas redes do Linux ligadas por uma ponte; não num celular de verdade. A pessoa usou num Android de verdade: o pareamento funcionou e as músicas não passaram, o que levou à 1.6, à 1.6.1 e à 1.6.2. Com a 1.6.2, em 22 de dezembro de 2026, depois de falhar por um tempo, a conexão abriu e as músicas começaram a passar, sem ninguém saber dizer o que mudou: daí as novas tentativas sozinhas da 1.7. No iPhone, pelo Safari, deve funcionar, mas não foi testado.
  - Quando a conexão direta não tem jeito (Wi-Fi com isolamento, por exemplo), sobra o caminho do cabo, no README ("Passar as músicas sem a conexão direta"): a pessoa copia os arquivos para o celular e os adiciona na Trilha de lá. A `tkey` reconhece os arquivos iguais, e as mudanças novas passam pelos relays. O que já existia antes (curtidas, playlists, contagens) só viaja pela conexão direta ou pelo backup, que desde a 1.6.2 também acha a música pelo nome do arquivo e o tamanho.

## App para Android (APK, versão 1.6)

**Desde a 1.7.1 há um segundo app, `android/player`, que toca a música ele mesmo (seção "Versão 1.7.1"). Esta seção fala do primeiro, `android/app`.**

A pessoa pediu "um app mesmo, tipo um APK no celular", para usar e para mandar a um amigo. A pasta `android/app` gera o `trilha.apk`. Tudo sobre ela, por extenso: `android/LEIA-ME.md`. Por dentro: `docs/ARQUITETURA.md`, seção 17.

- **O que é:** um Trusted Web Activity (TWA). O APK não tem a Trilha dentro: a `LauncherActivity` da biblioteca [androidbrowserhelper](https://github.com/GoogleChrome/android-browser-helper) (Google, Apache 2.0, versão 2.8.0) abre o site em tela cheia no Chrome. O app não tem código Java nem Kotlin: tudo está nos `meta-data` do `AndroidManifest.xml` e nos recursos. O único código Java é o teste da abertura, em `app/src/test/`, que não entra no APK.
- **O erro do 1.0 (22 de dezembro de 2026):** o APK fechava ao abrir, sem mostrar nada.
  - No fim de `LauncherActivity.launchTwa`, a biblioteca chama `ManageDataLauncherActivity.addSiteSettingsShortcut`, que liga essa tela com `setComponentEnabledSetting` e põe no ícone o atalho "Site Settings".
  - O manifesto não declarava a tela, e o Android recusa ligar uma tela que o app não tem: `IllegalArgumentException: Component class ... does not exist in ...`, em `PackageManagerService`.
  - O 1.0.1 (`versionCode` 2, mesma chave) declara a tela. O teste da abertura falha sem essa declaração, com a mesma mensagem, e passa com ela.
  - A conferência do 1.0 (compilação, `apksigner`, `aapt2`, classes depois do R8) não tinha como pegar o erro. Só abrir o app pega, e daí o teste.
- **Por que assim, e não um WebView:** no TWA, a Trilha roda no próprio Chrome, com tudo que o site já usa e que foi testado nele: IndexedDB, escolher arquivos, WebRTC, câmera e leitor de QR, a Media Session (os controles na tela de bloqueio) e a música tocando em segundo plano. Um WebView teria outra biblioteca, separada da do Chrome, e precisaria de código para cada um desses recursos.
- **Decisões que não devem mudar sem motivo:**
  - **Chrome fixo** (`LAUNCHING_BROWSER`): cada navegador guarda as músicas à parte, e as da pessoa estão no Chrome. Sem ele, o app abriria no navegador padrão do celular, com a biblioteca vazia. Com o Chrome ausente ou desativado, a biblioteca mostra "App indisponível".
  - **Atalhos pela `ShortcutTrampolineActivity`:** com o app aberto, o atalho leva o endereço para a mesma janela, sem parar a música. Apontar direto para a `LauncherActivity` recomeçaria o app.
  - **`ManageDataLauncherActivity` declarada, mas sem `manageSpaceActivity`:** a declaração é obrigatória (veja o erro do 1.0). Ela não vira o `android:manageSpaceActivity` do app: esse botão das configurações do Android abriria a tela de dados do site no Chrome, onde a pessoa poderia apagar a biblioteca. Sem ele, "Limpar armazenamento" apaga só os dados do próprio APK.
  - **O atalho "Site Settings" fica, em inglês:** a biblioteca o põe no ícone a cada abertura, com o nome escrito no código dela. Para trocá-lo, seria preciso código próprio no app (uma `LauncherActivity` filha que o apague depois), lutando contra a biblioteca. Ele abre as configurações do site no Chrome (permissões, como a da câmera, e dados), e o README avisa que excluir os dados ali apaga a biblioteca.
  - **Sem WebView de reserva** (`FALLBACK_STRATEGY`): ela abriria outra Trilha, com outra biblioteca e sem os recursos acima. Melhor o aviso claro de que falta o Chrome.
- **A biblioteca é a do Chrome:** o APK, o app instalado pelo Chrome e a aba do Chrome no endereço do site têm as mesmas músicas. Apagar os dados do site no Chrome apaga as dos três.
- **Atualização:** o site se atualiza sozinho (`sw.js`, rede primeiro), e o APK junto. Um APK novo só é preciso para mudar `android/`. Ele sai com a mesma chave, senão não instala por cima do antigo, e com `versionCode` maior.
- **Barra de endereço:** o Chrome só abre o app sem a barra em cima se o site confirmar que o app é dele.
  - A confirmação é o `https://halgazark.github.io/.well-known/assetlinks.json`, que fica no repositório [Halgazark/Halgazark.github.io](https://github.com/Halgazark/Halgazark.github.io), o site de usuário, público, com `.nojekyll`. Está no ar desde 22 de dezembro de 2026, e a API do Digital Asset Links respondeu `"linked": true`.
  - O original fica em `android/assetlinks.json`, com a impressão digital da chave atual. Se a chave mudar, ele muda junto, nos dois repositórios.
  - Não apague a pasta `.well-known` nem o `.nojekyll` daquele repositório.
- **Instalação:** a verificação de desenvolvedor do Google vale no Brasil desde 30 de setembro de 2026 para os apps instalados pelas lojas participantes. A pessoa instalou um APK próprio sem cadastro em dezembro de 2026. O README, seção "App para Android (APK)", tem os caminhos para quando o Android barrar (fluxo avançado e `adb`) e as fontes.
- **Conferido:**
  - a compilação, a assinatura (`apksigner`), o manifesto final (`aapt2`), os nomes das telas depois do R8 (`mapping.txt`), e os ícones desenhados ao lado do maskable do site;
  - o teste da abertura (Robolectric 4.18.1, `android/LEIA-ME.md`, "Testar a abertura"): o ícone, o atalho "Buscar" e o celular sem Chrome, no Android 10, 14 e 17. Os nove casos passam com o 1.0.1; o do ícone falha sem a correção.
- **Visto no celular da pessoa** (Android 17, dezembro de 2026): o app abre o site em tela cheia, sem a barra de endereço, e a música toca com o cartão e o símbolo do Chrome.
- **Não conferido:** os atalhos do ícone com a música tocando e a abertura num emulador (as imagens usadas não têm o Chrome). O teste para no pedido ao Chrome.

## Uma Trilha por vez (versão 1.6.1)

**Problema.** Cópias da Trilha abertas no mesmo navegador dividem o IndexedDB, o `localStorage` e, com eles, o id do aparelho (`sync:me`) e os pares. No Android, contam o APK (que abre o site no Chrome), o app instalado pelo Chrome e as abas; no computador, a janela do app e as abas. Para o outro aparelho, as duas cópias são o mesmo aparelho: as duas respondiam ao mesmo convite, e a conexão direta caía antes de abrir. As duas também gravavam o estado do player e as mudanças da biblioteca, uma por cima da outra.

**Solução** (`js/copias.js`, `V.copia`):
- **A trava.** A cópia ativa segura a trava `trilha:ativa` da Web Locks API. No boot (`claim`), a cópia nova pede a trava com `ifAvailable`. Se outra a tem, pergunta pelo canal `trilha:copias` (BroadcastChannel) o que ela está fazendo: tocando, sincronizando, adicionando músicas ou conectando um aparelho. Se a outra está livre (parada, sem resposta ou sem fazer nada) e a nova está à vista, a nova toma a trava (`steal`). A outra perde a trava e para (`lost`).
- **A espera.** Com a outra ocupada, a nova mostra "A Trilha já está aberta em outra janela", diz o que a outra está fazendo e espera numa fila da trava (com `AbortController`). A cada 3 s, pergunta de novo e assume sozinha, se estiver à vista, quando a mesma cópia ficar livre. Se uma terceira ficar com a vez no meio, espera a pessoa escolher. "Usar aqui" toma a trava na hora.
- **A parada** (`lost`), nesta ordem: pausa; grava o player (`P.flush`); fecha os diálogos (`UI.closeDialogs`, o que cancela convite e entrada); `V.sync.sleep()`; cancela a importação; desliga a busca de imagens; limpa a Media Session; liga `mute`; mostra "A Trilha foi aberta em outra janela"; entra na fila da trava.
- **A volta.** Quando a ativa fecha, a parada ganha a trava pela fila e recarrega depois de 2 s, para ler o que a outra gravou. Nesse intervalo, ela responde `dormant: true`, para uma cópia que esteja recarregando tomar a trava na hora. "Usar aqui" numa parada toma a trava e recarrega. A parada que volta à frente (`visibilitychange`) assume se a outra não estiver ocupada.
- **`mute`** começa ligado onde a trava funciona e só desliga quando a cópia ganha a trava. Assim, uma cópia que ainda espera não grava nada no carregamento, nem o estado vazio do player (o `flush` de `pagehide` é registrado antes do boot).
- **Ficha (`token`).** Cada pedido da trava tem uma ficha. Um pedido velho que ganha a trava depois de outro mais novo solta a trava na hora.
- **"Abrir com" numa cópia parada** (`pwa.js`): os arquivos vão para `kv` `abrir` (gravação com `force`, a única que passa pelo `mute`), a cópia assume e recarrega, e o `V.pwa.start()` do boot abre os arquivos.
- **O link `#parear=` numa cópia parada** (`aparelhos.js`, `hashchange`): a cópia assume e recarrega, e o boot lê o código.
- **Link aberto no próprio aparelho que mostra o código:** a aba nova espera, porque a outra está conectando, e o aviso explica que o link é para o outro aparelho. Antes, a aba abria e o computador respondia "self" ao convite.
- **Sem trava:** dentro de um iframe (o artefato) ou sem `navigator.locks`, `claim` desliga `mute` e segue, como antes da 1.6.1.

**Textos:** os títulos acima; "Só uma Trilha funciona por vez em cada aparelho, para uma não desfazer o que a outra muda." mais, no celular, "No celular, o app da Trilha e a Trilha aberta no Chrome contam como duas." ou, no computador, "A janela do app instalado e uma aba do navegador contam como duas."; o que a outra faz ("Ela está tocando música agora. Se você usar aqui, a música de lá para.", e os de sincronizar, adicionar músicas e conectar um aparelho); o botão "Usar aqui". O aviso é um diálogo de tela cheia, com o resto da página inerte e o foco preso no botão. Visual em `docs/DESIGN.md`.

**Testes:** `tests/duas-copias.mjs` (seção "Testes"); o passo "Fluxo: aberto numa janela nova" do `tests/e2e.mjs`; o passo do link aberto no próprio computador do `tests/aparelhos.mjs`.

**Por dentro:** `docs/ARQUITETURA.md`, seção "Uma Trilha por vez em cada aparelho".

## Permissão de rede local do Android (versão 1.6.2)

**O problema.** Com a 1.6.1 nos dois aparelhos, a pessoa mandou a tela do celular (22 de dezembro de 2026): "Computador Windows · Aberto agora", o celular no Wi-Fi e "Não deu para conectar direto: o Wi-Fi não deixa os aparelhos conversarem entre si".

- **A causa mais provável:** o Android 17 exige a permissão "Dispositivos por perto" (`ACCESS_LOCAL_NETWORK`) de todo app feito para ele (`targetSdk` 37) que fale com a rede local. O Chrome 159 é um deles. Sem a permissão, o sistema segura o UDP e o TCP com qualquer endereço da rede local, de ida e de volta, e a busca dos nomes `.local`.
- **Por que ninguém avisa:** o WebRTC não pede a permissão nem diz que ela faltou. O resultado é idêntico ao de um roteador com isolamento de clientes: `disconnected`, motivo `isolado`. Basta faltar num dos dois aparelhos.
- **O que está provado:** com esse bloqueio imitado no `tests/rede.mjs`, a 1.6.1 mostrava a mesma tela e o mesmo relatório da pessoa. **O que não está:** que foi isso no celular dela. A versão do Android não era conhecida, e não havia um Android 17 de verdade para testar.

**São duas permissões, com nomes parecidos:**

| Permissão | Quem dá | Para quem | A conexão direta precisa? |
| --- | --- | --- | --- |
| "Dispositivos por perto" | o Android 17 ou mais novo | o **Chrome** (o APK da Trilha só abre o site nele: não adianta declarar nada em `android/`) | sim |
| "Rede local" | o Chrome | o **site** | hoje, não: no código do Chromium 159, a verificação para o WebRTC existe e vem desligada |

**A solução:**

- **Descobrir sem incomodar** (`V.rede.check()`): o `sw.js` tenta conectar com 9 endereços de rede de casa onde quase nunca há um aparelho. Sem a permissão, o Chrome recusa todos na hora; com ela, os pedidos ficam esperando uma resposta que não vem. Um pedido do service worker não tem página onde mostrar a pergunta, então nada aparece na tela. Só confere no Android 17 ou mais novo (ou de versão desconhecida), fora do 4G, numa cópia ativa e com um aparelho conectado.
- **Pedir** (`V.rede.ask()`): o mesmo tipo de pedido, feito pela página, faz o Chrome mostrar o aviso dele e o do Android. Podem ser dois ou três avisos seguidos.
- **Contar ao outro:** o `hi` leva `os` e `lan` (`'falta'`, `'talvez'`, `'ok'` ou `''`), e o computador passa a dizer que falta uma permissão no celular e onde tocar.
- **Explicar** (`js/aparelhos.js`): o motivo `android` aparece neste aparelho com o botão "Permitir no Android"; `android-la`, no outro. `whyNow` mostra a falta sem esperar uma tentativa falhar. Fora de Ajustes, um aviso oferece "Permitir", uma vez por abertura (`offerLan`).
- **Recomeçar:** uma tentativa que começou sem a permissão está perdida, porque o navegador já fechou o caminho dela. Quando a permissão chega (`falta` → `ok`), `S.syncNow(id, true)` larga essa tentativa e avisa o outro no `hi` (`novo: 1`), que larga a dele. O fim `'trocada'` não é falha: não mostra aviso.
- **Recusou?** O texto passa a ensinar o caminho pelas configurações do celular (Apps → Chrome → Permissões → Dispositivos por perto), e a Trilha confere de novo quando a pessoa volta. Há relatos em que só negar e permitir de novo resolveu, e o texto diz isso.

**Ao mexer:**

- A conferência tem de sair do `sw.js`. O mesmo pedido pela página faz o Chrome perguntar, e a pessoa veria um aviso sem ter tocado em nada.
- Só diga que falta com `state === 'falta'`. A conferência exige todos os endereços recusados, duas vezes, com a internet funcionando: um roteador que recusa endereços que não conhece pareceria a falta da permissão.
- `state === 'ok'` não prova a permissão num navegador que não descobre o motivo da recusa (o pedido só ficaria esperando). Por isso, com um Android 17 no par e sem prova de que a permissão está lá (o `lan` dele não é `ok`), o texto de `isolado` também manda conferi-la.
- A falta da permissão não impede a tentativa: a conferência pode errar, e uma conexão que abre (`V.rede.works()`) vale mais que ela.
- O endereço do aparelho no Wi-Fi (`V.rede.saw`) só serve para a conferência. Não o ponha no `hi`, no "Copiar detalhes" nem em outro lugar.
- "Copiar detalhes" agora diz o sistema dos dois, a permissão dos dois e as tentativas da conexão de cada lado. Muitas enviadas e nenhuma recebida, dos dois lados, é o retrato de algo segurando tudo no caminho.

**Por dentro:** `docs/ARQUITETURA.md`, seção 16.12, com o que cada versão do Chromium faz. **Fontes:** `docs/REFERENCIAS.md`, "Permissão de rede local do Android (versão 1.6.2)". **Testes:** `tests/permissao.test.mjs` e os cenários `android17` e `android17-recusa` do `tests/rede.mjs`.

## Versão 1.7

A pessoa pediu: "Preciso que melhore a dinâmica de criar playlists e aprimore o modo fluxo". Durante o trabalho, acrescentou quatro coisas: o aleatório que começava a tocar sozinho, a conexão entre os aparelhos que falhava, imagens que pareciam trocadas pela busca e o Início ("esse "bom dia" ta bem desorganizado e feio"). Tudo saiu junto. O Fluxo está na seção dele, mais acima; a conexão, em "Aparelhos conectados".

### Playlists

**Antes:** criar uma playlist era dar um nome a uma lista vazia e procurar música por música no menu "Adicionar à playlist".

**Agora:**
- **A tela de montar** (`V.montar.open`, `js/montar.js`): "Nova playlist" (tecla N), "Adicionar músicas" e "Editar playlist" abrem a mesma tela, com o de onde tirar de um lado e a playlist do outro. No celular, são duas abas. Tudo é gravado na hora, com "Desfazer" para cada passo.
- **Sugestões** (`L.suggest`): músicas da própria biblioteca que combinam com as que já estão lá e com o nome da playlist ("Anos 90", "Samba"). Só contas locais, sem internet e sem IA. Também aparecem embaixo de cada playlist, com um + ao lado.
- **Várias de uma vez:** Ctrl ou Shift + clique no computador, "Selecionar" no menu ⋯ no celular. A barra `#selbar` diz o que dá para fazer com elas.
- **Arrastar** (mouse): uma música, a seleção, um álbum, um artista ou uma playlist até uma playlist da barra lateral, "Nova playlist" ou a fila.
- **O menu "Adicionar à playlist"** marca com ✓ as que já têm a música; escolher uma marcada tira de lá. A tecla A e o + do player abrem o menu para a música que toca.
- **Também novos:** ordenar, embaralhar e duplicar uma playlist, e salvar a fila como playlist.

**Ao mexer:**
- Toda mudança numa playlist passa pelas funções de `library.js` (uma gravação e um evento `playlists` com `{ id }`), senão o outro aparelho não fica sabendo.
- Uma playlist nova só passa a existir com a primeira música: fechar a tela sem escolher nada não pode deixar uma vazia.
- Quem está montando toca no mesmo lugar várias vezes seguidas. As sugestões já vistas não mudam de lugar, e os avisos trocam em vez de empilhar.

### Aleatório

O botão com o ícone do aleatório, em qualquer tela, só liga e desliga o modo (`shuffle-toggle`), e todos mostram o mesmo estado. A música só começa quando a pessoa toca em algo que diz "Tocar": o ▶, "Tocar tudo no aleatório" (Início) ou "Tocar no aleatório" (menu ⋯). Não faça um botão de modo tocar.

### Início

A tela tinha uma grade de atalhos em que playlists, álbuns, gêneros e "Curtidas" pareciam a mesma coisa, com capas pequenas, e as prateleiras cortavam a última capa. Agora: a saudação com os atalhos em botões, na mesma linha, e uma prateleira por tipo de coisa. "Continue ouvindo" junta o que foi ouvido por último, e cada cartão diz o que é ("Playlist · 23 músicas"). No computador, cabe sempre um número inteiro de capas; no celular, a saudação fica na barra do alto e não se repete. Medidas em `docs/DESIGN.md` ("Prateleira", "Atalhos do Início").

### Imagens

Dois defeitos, achados ao investigar "aparentemente o buscar fotos e capas está sobrepujando os que já tinham imagem" (depois, a pessoa disse que não tinha certeza de que alguma tinha mudado):
- **Capas que sumiam ao receber músicas:** as capas chegam antes das músicas, e a limpeza das que ninguém usa (`gcCovers`) as levava antes de as músicas chegarem. No celular, os álbuns ficavam sem a capa dos arquivos, e a da busca aparecia no lugar. Agora a limpeza só olha as capas que perderam o dono, e as esperadas ficam reservadas (`L.held`). As que já se perderam voltam na primeira conexão com a 1.7 (`pair.bare`).
- **Foto trocada no outro aparelho:** a mais nova sempre vencia, então uma achada depois pela busca tomava o lugar da escolhida à mão. Agora vale `beats` (regras da junção, em "Aparelhos conectados").

No mesmo aparelho, a busca nunca trocou uma capa que veio nos arquivos. Teste: `tests/imagens.mjs`.

### Voltar do Android

O botão ou o gesto de voltar fecha o que está por cima e, sem nada aberto, volta uma tela (`UI.onBack`). Antes, saía da Trilha. Usa o `CloseWatcher` (Chrome 126 em diante). O que abrir por cima precisa se registrar: veja a receita "Abrir algo por cima da tela".

### Não conferido

Tudo foi testado no Chromium, com um Android emulado: toques de verdade e o botão Voltar simulado pelo navegador. Não num celular de verdade, nem no Windows. No artefato do Claude, a aparência não foi conferida.

## Versão 1.7.1

Três pedidos, depois da entrega da 1.7: "Procure por bugs, problemas, erros, etc"; "Verifique também se existe alguma perca de qualidade do audio"; e "Me incomoda o simbolo do chrome aparecendo, seria melhor o simbolo do próprio app" (com a captura da barra de cima do Android).

### Qualidade do som

**A Trilha não tira qualidade.** O que foi medido, com a 1.7.1 no Chromium 158, um tocador de verdade (o `<audio>` da Trilha) e uma placa de som virtual que grava em ponto flutuante:

| O quê | Resultado |
| --- | --- |
| Arquivo guardado, e arquivo recebido pelo outro aparelho | idêntico, byte por byte (SHA-256), 21 de 21; também no app de `android/player` |
| FLAC 48 kHz/24 bits, placa em 48 kHz | idêntico ao arquivo (diferença abaixo de −240 dB) |
| FLAC 44,1 kHz/16 bits, placa em 44,1 kHz | diferença de −93 dB, menos que um degrau de 16 bits |
| MP3 de 320 kbps, placa em 44,1 kHz | igual ao que o `ffmpeg` decodifica (−121 dB) |
| 44,1 ou 96 kHz numa placa em 48 kHz | passa pela conversão de taxa do navegador: a diferença para um conversor de alta precisão (soxr) fica abaixo de −69 dB, menos entre 18 e 19,5 kHz (de −29 a −40 dB, só ali) |
| Volume de fábrica da 1.7 (80%) | **3,9 dB abaixo do arquivo** (ganho de 0,64) |
| Volume de fábrica da 1.7.1 (100%) | 0,0 dB |

- **Era só o volume.** A curva é quadrática, e 80% dava 0,64 de ganho. No celular, não havia controle na tela para mudar isso. Agora: 100% de fábrica; no celular, sempre 100% (`KEYS` em `player.js`); quem estava em 80% sem nunca ter mexido passa para 100% uma vez.
- **O que fica fora do alcance:** o misturador do sistema, a taxa da placa, os efeitos do celular e o Bluetooth, que comprime de novo.
- **WebAudio no caminho da música, só para uma curva do equalizador** (1.8, a pedido da pessoa). Sem nenhuma curva em uso, o `<audio>` continua direto, como nas medidas acima. Com alguma, ele passa pelo `js/som.js`, e as músicas sem curva seguem por um ramo que não muda uma amostra sequer ("Versão 1.8"). Não ponha outro efeito ali ("volume nivelado", por exemplo) sem a pessoa pedir e sem medir.

### Defeitos corrigidos

Todos existiam na 1.7 (muitos, desde bem antes) e têm teste: `situacoes.mjs`, `envio.mjs`, `atualizacao.mjs`, `tags.test.mjs`, `estresse.mjs`.

- **No celular, três janelas abriam invisíveis** ("Detalhes do arquivo", "Trocar foto/capa" e "Conectar outro aparelho"): só a tela escurecida, sem nada para tocar. Uma regra feita para textos (`.wide { display: none }`) valia também para os diálogos largos.
- **"Tocando agora" com o celular deitado** não mostrava os botões. A letra sincronizada, no celular, não acompanhava a música.
- **Biblioteca que parecia ter sumido:** com o banco demorando mais de 5 s para abrir, a Trilha abria vazia e gravava por cima do estado do player. E, se o navegador fechasse o banco no meio do uso, nada mais era salvo.
- **Pasta vinculada que volta vazia** (disco desligado, nuvem que não baixou) apagava todas as músicas dela, com curtidas e contagens, e as cópias no celular. Agora pergunta.
- **Envio entre aparelhos:** um arquivo ilegível no computador derrubava todas as conexões; com o celular cheio, a mesma música era baixada e perdida sem parar; depois de um envio com algo faltando, a conversa inteira se repetia a cada 2 minutos.
- **Atualização:** logo depois de uma versão nova, uma página podia abrir com arquivos de duas versões.
  - Um aparelho na 1.7 e o outro na 1.7.1 conversam normalmente, nos dois sentidos, e atualizar um deles no meio do envio não perde nem repete músicas. Foi conferido num teste avulso, que não ficou no repositório.
- **Espaço livre:** desde o Chrome 133, o navegador responde sempre "o usado mais 10 GB". A Trilha mostrava isso como verdade e decidia com base nisso (`V.store.free`).
- **Pausar** uma música que ainda abria não pausava. **Apagar** a música que tocava deixava o nome dela na notificação.
- **Foco do teclado** que se perdia: ao fechar uma janela aberta por um menu, ao voltar de tela, quando a biblioteca mudava sozinha, ao clicar no texto de uma janela, em "Ler código".
- **Tela que parava de se atualizar** depois de rolar uma lista comprida com o dedo. **Fila de 3.000 músicas** que travava a tela a cada troca.
- **"Desfazer"** numa playlist tirava uma música que tinha chegado de outro aparelho. **Restaurar um backup** podia repetir músicas e perder curtidas na sincronização seguinte.
- **Nomes enormes** empurravam para o lado a Biblioteca, as telas de álbum e artista, o melhor resultado da busca e a busca sem resultado. **Submenus** compridos passavam da tela.
- **Atalho do ícone** com uma janela aberta: a tela pedida aparecia por baixo dela.
- **Acentos trocados** ("CoraÃ§Ã£o") em arquivos cujas tags dizem uma codificação e usam outra. Vale para as músicas adicionadas daqui em diante.
- Textos que falavam em "computador" ou "navegador" no celular.

### O símbolo do Chrome

- **O motivo:** o Android mostra o símbolo do app que toca o som. No TWA (e no app instalado pelo Chrome) quem toca é o Chrome, e o símbolo está escrito no código dele. Nem o site nem o APK trocam.
- **O Google começou a mudar isso** em 10 de dezembro de 2026 ([parte 1](https://github.com/chromium/chromium/commit/15798ff4119e138f5a36b3420c310d136ab5b0ce)), sem data para chegar. Quando chegar, o `trilha.apk` ganha o símbolo sozinho. Se a pessoa perguntar de novo, veja se já saiu.
- **A saída de agora:** `android/player`, um app que toca a música ele mesmo, com a página num WebView e a ponte `js/nativo.js`. Por dentro: `docs/ARQUITETURA.md`, 17.7. Compilar, testar e o que foi conferido: `android/LEIA-ME.md`.
- **O preço:** a biblioteca dele é separada da do Chrome. A pessoa conecta de novo ao computador e recebe tudo outra vez. Por isso ele é **opcional**, em outro pacote, ao lado do antigo; o passo a passo está no README. Não sugira desinstalar o antigo antes de o novo ter todas as músicas.
- **A mudança de opinião:** na 1.6, o WebView foi descartado, porque teria outra biblioteca e precisaria de código para cada recurso. Os dois motivos continuam valendo; o símbolo é o que fez valer a pena, e só para quem quiser.

### Não conferido

- Nada foi testado num celular de verdade nem no Windows: Chromium de computador, Android emulado no Chromium e, para o app novo, um Android 17 emulado (sem a barra de cima, que a imagem não tem: foi conferido o registro da notificação).
- O som foi medido no Linux. No Windows e no Android, o caminho dentro da Trilha é o mesmo; o do sistema, não.
- No artefato do Claude, a aparência não foi conferida.

## Versão 1.7.2

A última parte da busca por defeitos, antes de entregar o app novo para Android: o que acontece com a biblioteca quando o aparelho fica sem espaço. Os quatro defeitos foram reproduzidos antes da correção.

- **O disco cheio de verdade não era reconhecido.** A falta de espaço chega de dois jeitos:
  - acabou a cota do site (60% do disco): `QuotaExceededError`, o único que a 1.7.1 conhecia;
  - o disco encheu antes disso, com fotos e outros apps, o caso comum num celular: `DataError`, "Failed to write blobs (IO Error)". O pedido dá certo, e a transação é cancelada no fim.
  - No segundo caso, a 1.7.1 continuava com o defeito que dizia ter corrigido: baixava e perdia a mesma música sem parar. E, ao copiar músicas para a Trilha, as que não coubessem sumiam ao fechar, sem aviso. Agora `V.store.isFull` reconhece os dois.
- **Áudio sem dono.** Se o disco enchia entre o áudio e a letra da mesma música recebida, o áudio ficava guardado sem a música, só ocupando espaço. Agora ou entra tudo, ou nada (`takeTrack`, em `sync.js`).
- **A Trilha nem sempre pedia proteção.** Com menos de 2 GB livres (ou 10%, num disco pequeno), o Chromium apaga os dados dos sites que não pediram para ficar (`navigator.storage.persist()`), a começar pelos menos usados. A Trilha só pedia ao copiar ou receber músicas. Quem vinculou uma pasta no computador podia perder playlists, curtidas, capas e histórico. Agora ela pede também ao vincular e a cada abertura, até conseguir (`boot`, em `app.js`), se houver músicas que não sejam os exemplos.
  - O Chrome e o Edge decidem sem perguntar: aceitam um app instalado ou um site muito usado. O Firefox pergunta à pessoa: nele, o pedido só sai ao adicionar músicas.
- **No app novo, o pedido é sempre recusado.** O WebView nega a permissão a qualquer página. Com o celular quase cheio, a biblioteca inteira do app sumia 5 minutos depois de abrir. O `Cofre.java` marca os dados como protegidos no registro do próprio WebView, antes de ele abrir: `docs/ARQUITETURA.md`, 17.7.

**Como foi conferido:**

- **Disco cheio, sem imitação:** dois Chromium de verdade, o "celular" com o perfil num disco de 260 MB (`mount -t tmpfs -o size=260m`) com 170 MB já ocupados, recebendo 14 músicas de 10 MB. Na 1.7.1: 8 chegam, e a tela repete "O envio parou em 0 de 6 músicas". Na 1.7.2: as mesmas 8 ficam, a Trilha diz que 6 não couberam, e nada mais é baixado até a pessoa pedir. Os testes do repositório imitam esse erro, porque montar um disco pede root.
- **Celular quase cheio, com o app novo:** Android 17 emulado, com 470 MB livres de 5,9 GB. Sem o `Cofre`, as músicas guardadas somem na primeira ronda do WebView. Com ele, a ronda passa, apaga um depósito de controle sem a marca, e as músicas continuam.
- As três etapas novas de `situacoes.mjs` e as seis de `envio.mjs` falham com o código da 1.7.1.

## Versão 1.8

A pessoa pediu "um equalizador embutido", com as mesmas funções do programa de equalização que ela já usa em outro projeto, e disse o que mais importa: "aceitar esse texto, para eu colar as equalizações que já tenho". Pediu também telas "pensadas para celular", com "textos simples, sem termos técnicos de áudio". Sincronizar pelo Google Drive ficou como opcional, "me pergunte antes". **Não foi feito:** perguntada na entrega da 1.8.1, a pessoa escolheu ficar sem. As curvas já passam sozinhas entre os aparelhos conectados. Não proponha de novo.

Por dentro, em `docs/ARQUITETURA.md`, seção 19. O visual, em `docs/DESIGN.md`, "Equalizador". Para usar, no README, "Equalizador".

### O que veio igual e o que é da Trilha

| Igual ao outro programa | Só na Trilha |
| --- | --- |
| 10 faixas (31 Hz a 16 kHz), de −15 a +15; intensidade de 0 a 150% | Tocar numa curva deixa ouvir na hora, e nada é salvo até a pessoa dizer onde usar |
| Volume de entrada automático e limitador; a curva plana desliga o efeito | "Desfazer" no aviso de cada mudança, além das cópias |
| O texto: curvas, regras, comentários, blocos e `excluir` | Os artistas de uma música são os da biblioteca (`L.artistsOf`): "A feat. B" acha a regra de A e a de B |
| Qual curva vale: música antes de `*`, a de cima, vários artistas com `;`, acentos, versões | As curvas passam entre os aparelhos conectados e entram no backup |
| Colar com o resumo do que muda, sem gravar nada se houver erro; editor com prévia | A tecla E, a etiqueta em "Tocando agora" e no Fluxo, e os menus de música e de artista |
| Recusar a exclusão de uma curva em uso, copiar antes de gravar, restaurar, editar o arquivo, buscar, exportar | O som é o da própria Trilha: o equalizador não mexe em nenhum outro app |

O nome do outro programa e o conteúdo dele (as curvas e as listas da pessoa) não entram neste repositório, que é público: exemplos e testes usam nomes inventados.

### Decisões que não devem mudar sem motivo

- **O texto é a verdade.** Não há outra lista de curvas ou de regras: as telas leem `V.eq.data`, que sai de `parse(V.eq.lines)`. Comentários, ordem e linhas com erro continuam lá.
- **Sem curva em uso, nada muda no app.** O caminho do som não é criado. Quem nunca fizer uma curva ouve exatamente como na 1.7.2.
- **Uma música sem curva sai igual.** Ela passa pelo ramo "direto", que não tem filtro nem limitador. Um limitador sempre ligado mexeria nos picos de uma música alta.
- **A curva troca junto com o arquivo** (`V.eq.swap`, em `load` do `player.js`), e não no evento `track`, que vem antes: senão o fim da música anterior tocaria com a curva da seguinte.
- **Um toque liga o som.** Os navegadores só deixam o Web Audio começar dentro de um gesto (`V.som.wake`, chamado pelo `play` do player). Se ele não andar em meio segundo, a música começa sem a curva, e ela entra depois. A música nunca deixa de tocar por causa do equalizador.
- **Ligar, desligar e intensidade são de cada aparelho.** O fone de um pode pedir mais que a caixa do outro.
- **Excluir uma curva em uso:** no texto colado, `excluir curva` é recusado enquanto alguma regra a usa, com a lista de quais. Nas telas, a pergunta lista as regras e avisa que elas saem junto.

### Defeitos corrigidos no caminho

Existiam antes do equalizador e apareceram nos testes novos:

- **Menu fora da tela:** com o foco num botão, dava para rolar a página até ele sumir e apertar Enter; o menu abria lá fora.
- **Nomes compridos sem espaços** alargavam algumas janelas ("Trocar capa…", "Excluir playlist", as músicas que sumiram de uma pasta) e os atalhos no celular. Agora a palavra quebra (`overflow-wrap` no `body`).
- **No celular, um toque fora de uma janela ou de um menu também apertava o que estava atrás:** sair de um menu podia tocar outra música, e fechar uma pergunta, trocar a ordem da lista. A janela sumia no começo do toque, e o clique, que vem no fim, caía no que restava ali. Agora ela espera o clique inteiro, e o toque que fecha um menu só faz isso (com o mouse, ele continua valendo para o que foi clicado). Pelo mesmo motivo, no computador, o teclado ficava sem lugar depois de um clique fora de uma janela.
- **O teclado perdia a janela aberta:** Ctrl+K levava o foco para a busca, por baixo dela; um clique num aviso o deixava em lugar nenhum, e o Tab passeava pela página de trás; e, ao fechar uma janela aberta por cima de outra, ele podia não voltar.
- **Numa moldura isolada** (um site que mostra a Trilha dentro dele, sem permissões), `js/rede.js` parava com um erro ao abrir.

### Como foi conferido

- **As mesmas respostas do outro programa:** 3.000 textos ao acaso, com e sem erros, lidos e colados nos dois, e 75.000 escolhas de curva: nenhuma diferença. O arquivo de verdade da pessoa entrou inteiro, sem erros, e colá-lo de novo não muda nada. Esses testes ficaram fora do repositório.
- **O som, medido no Chromium 158** com o próprio `V.som.chain`:

| O quê | Resultado |
| --- | --- |
| Música sem curva, em 44,1, 48, 96 e 192 kHz | diferença zero, amostra por amostra |
| Curva pedida e curva que sai, em 48 kHz | até 0,12 dB de diferença, com +15 em todas as faixas |
| A mesma curva extrema, em 44,1 kHz | até 0,5 dB abaixo de 8 kHz e 2,1 dB perto de 19 kHz (em 96 e 192 kHz, até 7,2 e 8,6 dB ali) |
| Uma curva comum (de −1 a +4), em 44,1 kHz | até 0,5 dB, nos agudos (em 192 kHz, até 1,9 dB) |
| Trocar de curva no meio de um som | sem estalo e sem passar do volume de antes |
| Picos, com o som no máximo | 1% acima do limite, no pior caso |

- **Uma versão nova com uma antiga:** a 1.8 num aparelho e a 1.7.2 no outro, nos dois sentidos. Tudo continua passando, menos as curvas, que chegam de uma vez quando o outro atualiza.
- **Biblioteca e arquivo grandes:** 8 mil músicas, 60 curvas e 1.500 regras. Gravar, abrir a tela, buscar, mudar uma curva e colar levam até 130 ms cada um no computador, e até uns 500 ms num celular quatro vezes mais lento que ele.
- **Quanto pesa:** a conta dos filtros e do limitador leva cerca de 1% de um núcleo num computador comum.
- **No app do Android:** o 2.1 num Android 17 emulado (WebView 145), com a página no endereço verdadeiro e um medidor na saída do som:
  - Cada música saiu com a curva dela, e a que não tem regra, igual ao arquivo, também com a tela apagada: mais de dois minutos e quatro trocas de música, sem parar.
  - Pausada, o contexto de som para; ao tocar, volta com a curva.
  - Copiar, colar, Compartilhar (abre a lista do Android), o editor e o Voltar, com toques do próprio Android.
  - O 2.1 assinado, instalado por cima do 2.0: as curvas continuaram lá.
  - Sem aceleração, aquele emulador não dá conta do equalizador com a tela acesa: a música andou 3,8 s em 10,9 s, e, sem ele, 8 s em 9,4 s. É a lentidão do emulador (lá, a mesma conta leva 74% de um núcleo).

### Não conferido

- Um celular de verdade, o Windows, o iPhone, o Firefox e o Safari. O som sai pelo mesmo Web Audio nos navegadores de base Chromium.
- No artefato do Claude, a aparência.

## Versão 1.8.1

A pessoa pediu, logo depois do equalizador: "Procure bugs, erros ou problemas no app". O código foi relido inteiro, passou por verificadores automáticos e foi posto em situações que os testes ainda não cobriam. Apareceram 31 defeitos. Cada um foi reproduzido na 1.8 antes da correção e ganhou uma etapa nos testes que falha com o código da 1.8 (menos as sobras do código, que não mudam nada na tela).

### Defeitos corrigidos

**Com o dedo, no celular:**

- **Rolar a tela mudava o que estava embaixo do dedo:** a curva no editor, a intensidade ou o ponto da música em "Tocando agora". Bastava começar a rolar em cima do controle (`slide`, em `ui.js`).
- **Deslizar para cima a partir da onda do Fluxo**, para abrir o rio, pulava a música para aquele ponto.
- **A barra de tempo parava de andar** depois de um toque interrompido pelo sistema (o gesto de voltar, uma ligação), até o arrasto seguinte.
- **Um toque fora do menu ⋯ do Fluxo** fechava o menu e também mexia na onda ou na capa.
- **Tocar no nome do artista, numa lista, abria a página dele em vez de tocar a música.** O nome tem 16 px de altura, no meio de uma linha que inteira deveria tocar. A página continua no menu ⋯ ("Ir para o artista"), e quem usa um leitor de tela ainda encontra o link.
- **O mini player só abria "Tocando agora" na capa e no título.** O nome do artista levava à página dele, e o espaço vazio não fazia nada.
- **Os números da curva se cobriam** quando dois vizinhos tinham cinco letras ("+14,5"), o que é comum com a intensidade abaixo de 100%.
- **Em telas muito estreitas** (o zoom do Android no máximo, duas janelas lado a lado), "Trilha" e "Fluxo" se encostavam, e os números da curva quebravam de linha.

**No teclado:**

- **Enter ao colar o link de conexão a cancelava na mesma hora**, sem aviso: a janela "Conectando…" abria com o foco em "Cancelar", e o resto da mesma tecla apertava o botão. Pelo mesmo motivo, dar nome a uma playlist abria de novo o menu, ou a própria janela.
- **Espaço em "Como escrever o texto"** tocava a música, em vez de abrir a ajuda.
- **Tab com um menu aberto** deixava o teclado em lugar nenhum.
- **Na busca do Fluxo**, digitar depressa e apertar Enter tocava o primeiro resultado da busca anterior.

**No equalizador:**

- **A tela se refazia inteira** a cada música ou capa que chegasse: o cursor da busca ia para o começo, a ajuda se fechava, e o controle saía da mão.
- **As curvas de outro aparelho se perdiam** se não houvesse espaço para gravá-las: o recado contava como recebido, e nada pedia de novo.
- **O editor aberto com "Ouvir" desligado** deixava no som a curva que a janela experimentava.
- **"Editar o arquivo inteiro"** comia uma linha em branco do começo do texto e, ao fechar sem mexer em nada, perguntava se era para descartar.
- **Uma cópia estragada** no banco impedia de abrir a lista das cópias anteriores.

**Entre dois aparelhos:**

- **"Limpar tudo" no meio de um envio não limpava tudo:** o celular dizia "Biblioteca limpa", e as músicas que estavam a caminho (três, em todos os testes) voltavam para ela. O envio só parava depois da limpeza, quando a despedida saía.
- **Desconectar no meio de um envio** fazia os dois aparelhos prometerem o que não ia acontecer: "Ele continua quando os dois estiverem abertos". Agora, quem desconecta lê só isso, e o outro lê "O … se desconectou".
- **"Desconectar" sem internet** deixava a tela parada por 5 segundos. Se a pessoa fechasse a Trilha nesse tempo, o aparelho continuava na lista.

**No resto:**

- **Músicas removidas continuavam na lista e na fila** até o banco terminar de apagar: de 0,1 a 0,3 s num processador lento, mais com o aparelho ocupado. Tocar numa delas não fazia nada. Do mesmo jeito, uma curtida ou um play durante "Limpar tudo" gravava a música de novo, e ela voltava ao reabrir, sem o arquivo.
- **A música acabava no meio de um arrasto** na barra de tempo ou na onda: ao soltar, a que entrou ia para aquele ponto.
- **A Trilha aberta de um dia para o outro** continuava com "Boa noite" e com o Mix do dia de ontem.
- **No alto contraste do Windows**, sumiam a barra de tempo, o volume, as chaves, a aba escolhida, a música que toca e os gráficos.
- **Na fila, um nome comprido** era cortado sem "…".
- **Capas em branco ao rolar** enquanto músicas saíam da biblioteca (uma pasta desvinculada, uma remoção vinda de outro aparelho). O endereço de cada capa era solto na hora, mas a tela ainda a mostrava até se refazer; agora, é solto um minuto depois.
- **Para leitores de tela:** o botão + do alto não tinha nome no celular, a busca não tinha título, e o editor de curvas parecia ter o cabeçalho da página.
- **O botão direito em cima do nome do artista ou do álbum**, numa lista, abria o menu do navegador, e não o da música.
- **Arrastar um texto selecionado** numa lista dava erro no console.
- **Sobras:** nomes que nada mais usava em quatro arquivos.

### Como foi conferido

- **Lado a lado:** as etapas novas rodaram na 1.8 e na 1.8.1, ao mesmo tempo. Na 1.8, falham; na 1.8.1, passam.
- **A bateria inteira** (21 suítes, a rede simulada e 5 sementes do estresse) passou com o código final, sem erros no console.
- **Verificadores:** ESLint, html-validate, Stylelint e axe-core (em 25 telas e janelas, no computador e no celular), rodados fora do repositório, que continua sem dependências. O que sobrou foi visto caso a caso e não é defeito.
- **Sem defeito nenhum:**
  - a atualização da 1.7.2 para a 1.8 e os backups nos dois sentidos;
  - títulos, artistas, curvas, regras e backups com HTML dentro: nada disso vira elemento da página;
  - cerca de 73 mil arquivos de música corrompidos de propósito;
  - uma lista de 60 mil regras; uma biblioteca de 12 mil músicas com 120 curvas e 1.500 regras;
  - a virada do ano na Retrospectiva; pausas longas e os botões do fone;
  - 40 trocas seguidas entre arquivos de 52 MB, com saltos no meio, e 30 trechos ouvidos em "Montar uma playlist";
  - 36 voltas seguidas por todas as telas, janelas e menus, sem a memória nem o número de elementos crescer.

### Não conferido

- Um celular de verdade, o Windows, o iPhone, o Firefox e o Safari. O alto contraste foi conferido com o modo do Chromium que o imita, e o dedo, com os toques do Chromium.
- No artefato do Claude, a aparência.

## Versão 1.9

A pessoa perguntou: "teria alguma forma de procurar por letras das músicas na internet e baixar para elas acompanharem a música?", e em seguida: "quero prioridade em buscar letras na internet, faça isso e lance logo para eu testar, depois proceda com as demais demandas". No meio do caminho, com uma foto de "Tocando agora" no computador: "outra coisa, cadê o controle de volume?".

### Letras da internet

Por dentro, em `docs/ARQUITETURA.md`, seção 20. Aqui, o que decide:

- **Fonte: LRCLIB.** Aberto, sem conta nem chave, feito para players, com os tempos de cada verso. Não acrescente outra fonte sem perguntar (regra 9).
- **Desligada até a pessoa ligar**, no painel "Letra" de uma música sem letra, no botão "Letra" do Fluxo ou em Ajustes → Letras. O convite só aparece ali, onde a letra faz falta: nada de aviso por cima da música. "Buscar letra…" e "Trocar letra…", no menu, funcionam também com a busca desligada, porque são um pedido.
- **Liga uma vez, vale para a coleção inteira,** e para as músicas que entrarem depois. Uma música por vez, a que toca na frente.
- **Saem só o título, o artista principal e a duração.** O pedido não diz que é a Trilha. O LRCLIB aceita um cabeçalho com o nome do programa; a Trilha não manda, porque o repositório é público e leva à pessoa.
- **Certo antes de cheio:** título, artista e versão têm de bater, e os tempos só valem com a duração quase igual (3 s). Uma letra que anda fora da música incomoda mais do que a falta dela. O texto sem os tempos entra quando é o que há.
- **O que já existe fica:** uma letra com os tempos que veio no arquivo nunca é trocada sozinha. A que veio só com o texto dá lugar a uma que acompanha, e o texto do arquivo continua guardado (`own`). A escolha da pessoa (`mine`, `own`, `off`) vale para sempre.
- **Um erro do serviço não é uma resposta:** só um 404 em JSON, com `name`, quer dizer "não tem". Marcar por engano a coleção inteira esconderia as letras por 30 dias.
- **Entre aparelhos:** a música nova chega com a letra. As que o outro já tinha, ele mesmo busca (ligar num aparelho liga no outro, se lá ninguém decidiu). Mandar a escolha de letra de um para o outro ficou de fora.
- **`u.readText`** (`js/util.js`): os `.lrc` antigos, em Windows-1252, e os em UTF-16 agora são lidos com os acentos certos, também na importação. Era do equalizador, e passou a ser de todos.

### Volume em "Tocando agora"

A tela cheia cobre a barra do player, onde ficava o único controle. Agora há um embaixo dos botões (`#np-mute`, `#np-vol`), só no computador: no celular quem manda são os botões do aparelho (classe `keys-vol`). A linha a mais não pode empurrar os botões para fora em janelas baixas: a capa cede o lugar (`--rest`, em `css/app.css`), e `tests/letras.mjs volume` confere nove tamanhos.

### Como foi conferido

- **`tests/letras.test.mjs`** (123 verificações) e **`tests/letras.mjs`** (26 etapas), novos, e a bateria inteira, sem erros no console.
- **O formato das respostas** foi lido no código do servidor do LRCLIB, na versão de 12 de dezembro de 2026 (`docs/REFERENCIAS.md`), e o LRCLIB de mentira dos testes o imita.
- **O LRCLIB de verdade** foi conferido no dia do lançamento (24 de dezembro de 2026), à parte dos testes, que nunca tocam na internet. As respostas têm exatamente os campos que o código espera. De 122 músicas conhecidas, de paradas públicas, 110 vieram com a letra que acompanha, 4 só com o texto, 5 marcadas como instrumentais e 3 sem nada, em 142 pedidos e sem nenhum erro. Uma tinha os tempos de outra gravação (o último verso depois do fim da música), e a Trilha usou só o texto, como deve. No site publicado, a letra apareceu, acendeu a linha certa e continuou lá sem internet.

### Não conferido

- Um celular de verdade, o Windows, o iPhone, o Firefox e o Safari. No artefato do Claude, a aparência.

## Versão 1.9.1

A pessoa olhou a aba Curvas do equalizador e perguntou: "não entendi, como só tem 5 curvas se também tem as curvas de músicas individuais?". Pediu então: "Contar curvas próprias" e "procure melhorias gerais de usabilidade, interface e minimalismo".

### As curvas próprias

A tela contava só as curvas com nome. As próprias (os valores escritos na regra de uma música) existiam apenas na lista de regras. Agora o título diz quantas há de cada tipo, e um toque troca os cartões. Por dentro, em `docs/ARQUITETURA.md`, 19.7. **"Curva própria"** é o nome que a pessoa lê, aqui e em toda a interface.

### A limpeza das telas

Todas as telas foram olhadas com uma biblioteca grande, no computador e no celular, nos dois temas. Mudou o que era repetido, desalinhado ou sem uso ali; o jeito de usar o app e a cara dele ficaram.

- **O nome da tela, uma vez.** No celular, ele aparecia na barra do alto e de novo, enorme, logo embaixo.
- **A seta de voltar** (celular) agora existe em toda tela que não é uma das quatro abas. Álbuns, Curtidas e o equalizador não tinham.
- **Menos botões iguais.** A barra lateral tinha "Buscar" ao lado do campo de busca, e "Playlists" ao lado de "Suas playlists". O menu ⋯ da música que toca repetia tocar, curtir e a playlist, que já estão à vista no player, e oferecia pôr na fila a própria música. O + do celular aparecia em todas as telas.
- **A ordem das listas** (celular) ocupava duas linhas de botões, antes da primeira capa. Virou um botão, com a ordem de agora escrita.
- **A Biblioteca** (celular) mostra a conta de cada parte.
- **Ajustes** perdeu os quatro cartões de números (uma frase diz o mesmo), a tabela de atalhos (está em "Ver atalhos" e na tecla ?) e a seção de exemplos para quem não os tem. O que apaga dados ficou junto, no fim.
- **Alinhamento** (celular): as listas começam na mesma margem dos títulos.
- **Um defeito antigo**, achado pelo teste de estresse: com a tela de montar uma playlist aberta, o "Desfazer" de um aviso que tirava a única música deixava o foco do teclado na página de baixo.

### Decisões que não devem mudar sem motivo

- **"Curvas com nome" e "curvas próprias" nunca somam caladas:** onde aparece um número só (Ajustes), ele é a soma das duas; onde há espaço, os dois.
- **Um item de menu não repete um botão que está na mesma tela,** nem leva para a tela em que a pessoa já está.
- **O computador e o celular podem mostrar a mesma escolha de jeitos diferentes** (chips e menu), mas nunca os dois ao mesmo tempo.

### Como foi conferido

- **`tests/navegar.mjs`** (13 etapas), novo, mais uma etapa em `tests/equalizador.mjs` e uma em `tests/playlists.mjs`, e a bateria inteira, sem erros no console.
- Fotos de todas as telas, antes e depois, em 1360, 1018 e 360 px.

### Não conferido

- Um celular de verdade, o Windows, o iPhone, o Firefox e o Safari. No artefato do Claude, a aparência.

## Versão 1.9.2

Depois da 1.9.1, a pergunta para a pessoa foi se o botão de tela cheia saía do player e se os cartões de gênero ficavam mais discretos. Ela respondeu: "Fazer as mudanças".

### O que mudou

- **O botão de tela cheia saiu da barra do player** (computador). Ele fazia o mesmo que clicar na capa ou no nome da música. A tecla F continua. Para a capa não ser um segredo, ela mostra o ícone de abrir com o mouse em cima, e a dica diz "Tocando agora (F)".
- **Nada passa por cima do tempo da música.** Entre 1240 e 1390 px de largura, e entre 1000 e 1120, os botões da direita eram mais largos do que a coluna deles e cobriam a ponta da barra de tempo (até 43 px, numa janela de 1240). A coluna agora nunca é menor do que os botões; quem cede é o nome da música.
- **Os gêneros e as décadas, em Buscar, são cartões neutros,** baixos, com uma onda pequena na cor do gênero, o nome e quantas músicas há. Antes, cada um era um retângulo de cor forte, com ondas brancas: a parte mais chamativa do app, sem dizer mais do que o nome. Numa janela de 1246 × 900, 18 gêneros e 4 décadas cabem sem rolar.
- **A mesma cor em todo lugar.** A cor de um gênero em Buscar e na página dele não era a do cartão dele no Início nem no Fluxo: uma conta usava o nome e o tipo, e a outra, só o nome. Agora é sempre `u.hueOf(nome)`.

### Decisões que não devem mudar sem motivo

- **Um caminho à vista para cada coisa.** Se a capa já abre "Tocando agora", a barra não tem outro botão para isso. O que um botão faz sem dizer ganha um sinal no próprio lugar, e não um segundo botão.
- **As capas são a cor da tela.** Um cartão sem capa é neutro e leva a cor num detalhe só.

### Como foi conferido

- **Quatro etapas novas em `tests/navegar.mjs`** (17 agora), que falham na 1.9.1, e a bateria inteira, sem erros no console.
- A barra do player medida em 23 larguras, de 760 a 1920 px: a folga até o tempo da música é de pelo menos 16 px.
- Fotos de Buscar, da página de um gênero e da barra em 1246, 1000, 900, 360 e 320 px, nos dois temas, com nomes de gênero enormes.

### Não conferido

- Um celular de verdade, o Windows, o iPhone, o Firefox e o Safari. No artefato do Claude, a aparência.
