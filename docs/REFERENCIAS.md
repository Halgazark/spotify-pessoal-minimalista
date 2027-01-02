# Referências

Projetos gratuitos e de código aberto com a mesma finalidade da Trilha (até a versão 1.2, Vitrola): ouvir a própria coleção de músicas. A pesquisa foi feita em **18 de dezembro de 2026**. As estrelas e licenças vêm da API do GitHub nessa data.

> **Regra do projeto:** estes projetos serviram de inspiração de ideias e de organização. **Nenhuma linha de código foi copiada.** Vários são GPL ou AGPL: copiar trechos obrigaria a Trilha a adotar a mesma licença. Ideias e padrões de interface podem ser reaproveitados; código, não.

## Onde a Trilha se encaixa

| | Servidores (Navidrome, Swing Music, Koel...) | Players de computador (Museeks, Dopamine, Musicat...) | **Trilha** |
| --- | --- | --- | --- |
| Instalação | Um programa ou contêiner sempre ligado | Instalar o app | Nenhuma: abrir o `index.html` |
| Ouvir em outros aparelhos | Sim, pela rede | Não | Sim, com cópias: o celular recebe as músicas do computador pelo Wi-Fi e toca sem internet (versão 1.5) |
| Onde ficam os arquivos | No servidor | No disco | No disco (pasta vinculada) ou copiados para o navegador |
| Formatos | Em geral todos, com conversão no servidor | Em geral todos | Os que o navegador toca (veja "Formatos" no README) |
| Contas e vários usuários | Em geral sim | Não | Não |

Os servidores são a melhor escolha para ouvir a coleção inteira do celular, fora de casa, sem copiar nada. A Trilha mira o caso mais simples, o mesmo de players como hihat e Diffuse: "a minha pasta de músicas, bonita, sem instalar nada".

## Projetos analisados

### Servidores de música (self-hosted)

| Projeto | Licença | ★ | Linguagem | O que levamos dele |
| --- | --- | --- | --- | --- |
| [Navidrome](https://github.com/navidrome/navidrome) | GPL-3.0 | 25.412 | Go | A biblioteca montada pelas tags: álbum, "artista do álbum" separado do artista da faixa, coletâneas como "Vários artistas", discos múltiplos |
| [Jellyfin](https://github.com/jellyfin/jellyfin) | GPL-2.0 | 60.665 | C# | Mostrou o que evitar num player pessoal: um sistema de mídia completo é pesado demais para "ouvir a minha pasta" |
| [Koel](https://github.com/koel/koel) | MIT | 17.384 | PHP | Player web com cara de app de streaming: barra lateral, área principal e player fixo embaixo |
| [Swing Music](https://github.com/swingmx/swingmusic) ([site](https://swingmx.com)) | AGPL-3.0 | 2.115 | Python | Indicado pela pessoa. Inspirou o "Mix do dia" (as *Daily Mixes*), o cuidado com metadados e a interface limpa. As estatísticas de escuta inspiraram a ideia da "Retrospectiva particular" |
| [Ampache](https://github.com/ampache/ampache) | AGPL-3.0 | 3.850 | PHP | Veterano do streaming pela web; referência de recursos clássicos (playlists, busca, curtidas) |
| [gonic](https://github.com/sentriz/gonic) | GPL-3.0 | 2.689 | Go | Servidor Subsonic leve que lê a coleção pela estrutura de pastas |
| [mStream](https://github.com/IrosTheBeggar/mStream) | GPL-3.0 | 2.453 | JavaScript | "O servidor mais fácil": a facilidade de começar como prioridade |
| [Polaris](https://github.com/agersant/polaris) | MIT | 2.753 | Rust | Servidor focado em desempenho; reforçou a meta de aguentar coleções grandes |
| [Black Candy](https://github.com/blackcandy-org/blackcandy) | MIT | 4.447 | Ruby | Interface simples e bem acabada para servidor pessoal |
| [LMS](https://github.com/epoupon/lms) | GPL-3.0 | 1.709 | C++ | Servidor leve com interface web própria |
| [Meelo](https://github.com/Arthi-chaud/Meelo) | GPL-3.0 | 1.453 | TypeScript | Foco em metadados bem organizados e em interface |

### Clientes para servidores (Subsonic, Navidrome, Jellyfin)

| Projeto | Licença | ★ | Plataforma | O que levamos dele |
| --- | --- | --- | --- | --- |
| [Feishin](https://github.com/jeffvli/feishin) | GPL-3.0 | 10.695 | Desktop e web | O layout moderno em três áreas e a tela "tocando agora" em tela cheia com letra |
| [Aonsoku](https://github.com/victoralvesf/aonsoku) ([Flathub](https://flathub.org/apps/io.github.victoralvesf.aonsoku)) | MIT | 991 | Desktop | Prateleiras e cartões de álbum numa interface atual |
| [Finamp](https://github.com/finamp-app/finamp) | MPL-2.0 | 4.684 | Celular | Player de celular para Jellyfin; referência de navegação por abas e mini player |
| [Tempus](https://github.com/eddyizm/tempus) | GPL-3.0 | 1.494 | Android | Cliente leve; referência de simplicidade no celular |

### Players locais (sem servidor)

| Projeto | Licença | ★ | Plataforma | O que levamos dele |
| --- | --- | --- | --- | --- |
| [Diffuse](https://github.com/icidasset/diffuse) | Própria | 874 | Navegador | A prova de que um player completo pode rodar inteiro no navegador |
| [hihat](https://github.com/johnnyshankman/hihat) | MIT | 25 | macOS | O lema "sem anúncios, sem contas, sem internet, só a sua música" resume o espírito da Trilha |
| [Museeks](https://github.com/martpie/museeks) | MIT | 2.141 | Desktop | "Simples e limpo": a lista de músicas como centro |
| [Dopamine](https://github.com/digimezzo/dopamine) | GPL-3.0 | 2.493 | Desktop | "O player que mantém tudo simples" |
| [Tambourine](https://github.com/MMarco94/tambourine-music-player) | GPL-3.0 | 107 | Desktop | "Sua música, sem a bagunça": minimalismo |
| [Musicat](https://github.com/basharovV/musicat) | GPL-3.0 | 960 | Desktop | Player offline elegante para coleções locais |
| [Strawberry](https://github.com/strawberrymusicplayer/strawberry) | GPL-3.0 | 4.147 | Desktop | Pensado para colecionadores: mostrar a qualidade do arquivo (FLAC 24-bit/96 kHz) |
| [Tauon](https://github.com/Taiko2k/Tauon) | GPL-3.0 | 3.045 | Desktop | Player de computador cheio de recursos; referência do que um player completo oferece |
| [Harmonoid](https://github.com/harmonoid/harmonoid) | Própria | 4.856 | Desktop e celular | Visual bonito com capas grandes |
| [Nuclear](https://github.com/nukeop/nuclear) | AGPL-3.0 | 19.186 | Desktop | Player popular, mas busca música em fontes da internet; serviu de contraste com a proposta local |
| [Auxio](https://github.com/OxygenCobalt/Auxio) | GPL-3.0 | 4.600 | Android | "Simples e racional": respeito às tags (artista do álbum, discos) |
| [Gramophone](https://github.com/FoedusProgramme/Gramophone) | GPL-3.0 | 2.450 | Android | Player local "sensato" para celular: menos recursos, mais cuidado |
| [Namida](https://github.com/namidaco/namida) | Própria | 7.162 | Celular e desktop | Referência de visual caprichado num player local |

"Própria" quer dizer que o GitHub não reconhece a licença como uma das padrão (`NOASSERTION`). Leia o arquivo de licença antes de reaproveitar qualquer coisa.

## O que veio de onde, em resumo

| Na Trilha | Inspirado por |
| --- | --- |
| Álbuns e artistas a partir das tags, "Vários artistas", discos | Navidrome, Auxio |
| Cada artista de uma música com página própria, participações em "Aparece em" | O guia de metadados do Spotify (veja "Artistas separados", abaixo) |
| O campo `ARTISTS`, com um valor por artista | MusicBrainz Picard |
| Mix do dia | Swing Music |
| Layout em três áreas, tela "tocando agora" com letra | Koel, Feishin |
| Prateleiras e cartões na tela inicial | Aonsoku, Feishin |
| Abas embaixo e mini player no celular | Finamp e players de celular em geral |
| Qualidade do arquivo à mostra | Strawberry |
| Rodar no navegador, sem servidor | Diffuse |
| Simplicidade como regra | Museeks, Dopamine, Tambourine, hihat |

**Ideias próprias da Trilha:**
- os três modos de guardar o áudio (vinculado, cópia, sessão);
- o agrupamento que só separa álbuns quando as tags mostram que são álbuns diferentes;
- o destaque que segue a cor da capa com contraste garantido;
- as músicas de exemplo sintetizadas no próprio navegador;
- a separação de artistas que só divide "A & B" quando A e B existem sozinhos na biblioteca;
- o motivo visual da linha em onda, que é onda sonora e caminho de trilha;
- as curvas do equalizador que cada aparelho junta com as do outro, uma por uma, sem um arquivo passar por cima do outro (1.8);
- os aparelhos conectados sem servidor próprio e sem conta: QR code, recados cifrados por relays públicos e as músicas direto de um aparelho ao outro.

## Fontes consultadas

- [GitHub API](https://api.github.com) (estrelas, licenças e datas dos repositórios)
- [Swing Music (site)](https://swingmx.com) e o [README do Swing Music](https://raw.githubusercontent.com/swingmx/swingmusic/master/README.md)
- [Navidrome: apps compatíveis](https://www.navidrome.org/apps/)
- [Self-hosted music streaming (dev.to)](https://dev.to/selfhostingsh/music-streaming-3ghb)
- [Best self-hosted media servers (Pinggy)](https://pinggy.io/blog/best_self_hosted_media_servers/)
- [Alternativas self-hosted ao Spotify (AlternativeTo)](https://alternativeto.net/software/spotify/?platform=self-hosted)
- [Best free self-hosted music streaming software (Linuxiac)](https://linuxiac.com/best-free-self-hosted-music-streaming-software/)
- [SelfHosted Music Awesome](https://tal0na.github.io/SelfHosted-Music-Awesome)
- [Aonsoku no Flathub](https://flathub.org/apps/io.github.victoralvesf.aonsoku)
- [Musicat](https://github.com/basharovV/musicat), [Tambourine](https://github.com/MMarco94/tambourine-music-player), [noiz](https://codeberg.org/armin/noiz)

### App instalável (versão 1.2)

- [File Handling API (Chrome for Developers)](https://developer.chrome.com/docs/capabilities/web-apis/file-handling): `file_handlers` e `launchQueue`, Chrome e Edge 102 ou mais novos, com pedido de permissão na primeira vez
- [Abrir arquivos com um PWA (Microsoft Edge)](https://learn.microsoft.com/microsoft-edge/progressive-web-apps-chromium/how-to/handle-files)
- [Associar arquivos ao seu PWA (MDN)](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Associate_files_with_your_PWA)
- iPhone, música parando com a tela bloqueada em apps da Tela de Início: [WebKit, bug 198277](https://bugs.webkit.org/show_bug.cgi?id=198277), [Apple Developer Forums](https://developer.apple.com/forums/thread/762582), [Discourse Meta](https://meta.discourse.org/t/media-playback-with-pwa-keep-playing-when-phone-locked/182219)
- iPhone, a pausa com a tela bloqueada corrigida no iOS 15.4 (o mesmo bug 198277) e, no iOS 26, relatos de som que falha e de a música seguinte não começar com a tela bloqueada, só no app da Tela de Início: [MacRumors](https://forums.macrumors.com/threads/ios-26-audio-issues-in-web-apps.2466839) (consultado em 28/12/2026)
- iPhone, o app da Tela de Início com o armazenamento separado do Safari: [WebKit, bug 181849](https://bugs.webkit.org/show_bug.cgi?id=181849). A lista do que o iOS faz com apps da web, com a biblioteca à parte e os links que nunca abrem no app instalado: [firt.dev](https://firt.dev/notes/pwa-ios/)
- iPhone, onde fica o Compartilhar do Safari em cada desenho da barra: [Manual do Usuário do iPhone](https://support.apple.com/pt-br/guide/iphone/iphea86e5236/ios)
- Dados apagados pelo Safari depois de 7 dias sem uso, e os apps da Tela de Início com contagem à parte: [Apple Developer Forums](https://developer.apple.com/forums/thread/710157), [iTnews](https://www.itnews.com.au/news/apple-cops-flak-for-deleting-local-browser-storage-after-7-days-539833)
- Servidor que tira o `index.html` dos endereços com um redirecionamento, e a resposta redirecionada que o navegador recusa ao abrir uma página (o motivo da cópia limpa em `saved()`, no `sw.js`): [Cloudflare Pages, "Serving Pages"](https://developers.cloudflare.com/pages/configuration/serving-pages/) e o teste da plataforma web [redirected-response.https.html](https://github.com/web-platform-tests/wpt/blob/master/service-workers/service-worker/redirected-response.https.html)
- Hospedagem sem servidor: [Netlify Drop](https://docs.netlify.com/start/get-started-with-drop/) e [Vercel Drop x Netlify Drop](https://vercel.com/kb/guide/vercel-drop-vs-netlify-drop). O GitHub Pages ficou como caminho recomendado por ser grátis e permanente.

### Pasta no Android e música que o navegador não guarda (versão 2.2.2)

- O seletor de pastas (`showDirectoryPicker`) e o `<input webkitdirectory>` chegaram ao Chrome do Android na versão 132: [aviso do Chromium](https://groups.google.com/a/chromium.org/g/blink-dev/c/x3IcFv2jY6c)
- A pergunta sobre o “upload” de uma pasta, com o Cancelar em destaque, e os arquivos de pastas ocultas, que o Chrome entrega junto: [file_select_helper.cc](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/file_select_helper.cc)
- A permissão de uma pasta que o Chrome de computador pode lembrar desde a versão 122 (a página não fala do Android): [Chrome for Developers](https://developer.chrome.com/blog/persistent-permissions-for-the-file-system-access-api)
- O Safari que recusa guardar arquivos no IndexedDB numa aba privada: [WebKit, bug 156347](https://bugs.webkit.org/show_bug.cgi?id=156347)

### Artistas separados (versão 1.3)

- [Spotify Metadata Style Guide](https://providersupport.spotify.com/article/spotify-metadata-style-guide-msg) e [Spotify for Artists: metadata formatting guidelines](https://support.spotify.com/artists/article/metadata-formatting-guidelines): cada artista de uma faixa, principal ou participação, é listado à parte, e o nome do artista fica como o artista usa (inclusive com "&"). É a base das regras em `js/library.js` ("artistas: o mesmo critério do Spotify").
- [MusicBrainz Picard, Basic Tags](https://picard-docs.musicbrainz.org/en/variables/tags_basic.html): `artists` é um campo de vários valores com os nomes dos artistas da faixa. No ID3 ele vai num quadro `TXXX:ARTISTS` ([MetaBrainz Community, "ARTIST vs ARTISTS tag"](https://community.metabrainz.org/t/artist-vs-artists-tag/672616)). O formato de cada tipo de arquivo foi conferido gravando os campos com o `mutagen` (a mesma biblioteca que o Picard usa) em MP3 (ID3v2.3 e 2.4), FLAC, OGG, Opus e M4A.

### Nome (versão 1.3)

Antes de propor nomes, em 20 de dezembro de 2026, buscamos apps e serviços de música com cada um deles:

- **Trilha** (o escolhido), **Refrão** e **Escuta:** nenhum app de música com esses nomes apareceu.
- **Toca:** só nomes parecidos, como a [Radio Toca Tudo](https://apps.apple.com/us/app/id1126494222) e o podcast [Toca Brasil](https://podnews.net/podcast/ivdsi).
- **Canto:** existe um app pequeno de iPad com esse nome, o [Canto App Player](https://apps.apple.com/us/app/id1533097196).
- **Onda**, a primeira sugestão, ficou no ar por algumas horas antes da troca.

### Correções da versão 1.3.1

- Nome e ícone do app instalado que não mudavam sozinhos no Windows ("Atualização de aplicativo disponível" na barra de título): o Chrome trata a troca de nome ou de ícone de um app da web instalado como mudança sensível e pede a confirmação da pessoa. Fontes: [Chrome for Developers, "Improvements to web app updates"](https://developer.chrome.com/blog/improvements-to-web-app-updates) e [web.dev, "How Chrome handles updates to the web app manifest"](https://web.dev/articles/manifest-updates).
- Pastas "Álbum - Artista" e "Artista - Álbum": não há padrão único entre os organizadores de música, por isso a Trilha decide o lado do artista por pistas do próprio arquivo (tags, nome do arquivo, pasta de cima) e só usa a convenção "Artista - Álbum" quando não há pista nenhuma (`js/library.js`, `fromPath`).

### Fotos e capas (versão 1.4)

- **Deezer, a fonte escolhida.** A [API pública](https://developers.deezer.com/api) responde sem conta e sem chave, busca por nome e traz fotos de artistas e capas de álbuns em vários tamanhos (até 1000 px).
- **Regras do Deezer:** a [FAQ de desenvolvedores](https://support.deezer.com/hc/en-gb/articles/360011538897-Deezer-FAQs-For-Developers) diz que as imagens não podem ser guardadas ("No, images are not allowed to be stored for legal reasons"), que nomes de artistas e músicas podem, e que uso comercial precisa de um acordo com o Deezer. A Trilha guarda cópias das imagens mesmo assim, a pedido do dono, por ser um app pessoal (`docs/HISTORICO.md`, "Fotos e capas da internet").
- **Limite de pedidos:** o Deezer não publica um número. Bibliotecas da comunidade citam 50 pedidos a cada 5 segundos ([deezer-ts](https://guiepi.github.io/deezer-ts/documents/Usage.html)). A Trilha faz no máximo 4 por segundo e espera quando a API responde com o erro de limite (código 4).
- **Outras fontes consideradas:**
  - [Cover Art Archive](https://wiki.musicbrainz.org/Cover_Art_Archive/API), do MusicBrainz: aberta e sem chave, mas só tem capas de lançamentos, sem fotos de artistas, e pede o identificador MusicBrainz de cada álbum;
  - [iTunes Search API](https://performance-partners.apple.com/resources/documentation/itunes-store-web-service-search-api/): sem chave e com capas, mas sem fotos de artistas, e com relatos de pedidos bloqueados pelo navegador ([Treehouse](https://teamtreehouse.com/community/fetch-how-would-you-access-itunes-feeds-it-doesnt-work-to-me)).

**Conferido de verdade em 21 de dezembro de 2026**, com o app num Chromium e as respostas reais do Deezer:

- **API (`api.deezer.com`):** as respostas mandam alguns cabeçalhos CORS (`Access-Control-Allow-Methods`, `Access-Control-Allow-Headers`), mas não `Access-Control-Allow-Origin`. Por isso um `fetch` do navegador não lê a resposta, e a Trilha pede em JSONP: com `output=jsonp&callback=cb7`, a resposta é `cb7({...})`, servida como `text/javascript`.
- **Imagens (`cdn-images.dzcdn.net`):** endereços no formato `/images/artist/<32 hexadecimais>/500x500-000000-80-0-0.jpg` (e `/images/cover/...`), de 56 a 1000 px. A Trilha baixa a foto do artista em 500 px (umas 40 KB) e a capa em 1000 px (umas 120 KB). O servidor responde com `Access-Control-Allow-Origin: *` e não exige referrer, então o `fetch` da cópia funciona num app só da web. As imagens são JPEG.
- **Busca automática com artistas reais:** 9 músicas sem capa nos arquivos, com 10 artistas e 9 álbuns, entre eles nomes com acento (Anavitória), letra estrangeira e só duas letras (MØ), um nome com muitos homônimos (Silva), uma participação (Tiago Iorc, em "Trevo (Tu) (feat. Tiago Iorc)") e um artista e um álbum inventados. Os 9 artistas reais ganharam a foto certa, todos confirmados por uma música. Os 8 álbuns reais ganharam a capa certa: 6 pela busca de álbum (título e artista iguais) e 2 por uma música. O artista e o álbum inventados ficaram marcados como não achados. A última rodada levou 7,7 s, com 21 pedidos e pelo menos 298 ms entre um e outro.
- **Caso que mudou a regra:** o álbum "Tim Maia" (1970) ganhava a capa de "Tim Maia 1973", o primeiro título parecido da lista do Deezer. Agora, com vários títulos parecidos, vale o álbum que tem uma música da pessoa ("Azul da Cor do Mar" está em "Tim Maia 1970").
- **Cópias:** todas as imagens foram guardadas no aparelho. Com o servidor de imagens bloqueado e a página recarregada, todas vieram das cópias.

### Aparelhos conectados (versão 1.5, com a 1.6)

- **O problema:** a página é estática (GitHub Pages) e não há servidor da Trilha. Para o celular e o computador se acharem e trocarem recados, mesmo com um deles fechado, foi preciso um serviço público e gratuito que o navegador alcance e que guarde o último recado.
- **ntfy.sh, a primeira escolha, descartada:** serviço público de notificações, sem conta, com publicação por HTTP ([ntfy: publicar](https://docs.ntfy.sh/publish/), [ntfy: perguntas frequentes](https://docs.ntfy.sh/faq/)). **Conferido em 21 de dezembro de 2026:** publicar com o cabeçalho `Origin` de uma página (github.io, example.com e localhost) recebe 403 com `{"code":40399,"http":403,"error":"blocked","origin":"ntlb"}`, e o mesmo pedido sem `Origin`, fora do navegador, é aceito. O servidor público recusa, de propósito, publicações vindas de páginas da web. A Trilha não usa o ntfy.sh e não tenta contornar o bloqueio.
- **Relays Nostr, os escolhidos:**
  - [NIP-01](https://github.com/nostr-protocol/nips/blob/master/01.md): eventos assinados e as mensagens `REQ`, `EVENT`, `OK`, `EOSE` e `CLOSED`. Tipos de 20000 a 29999 são efêmeros (o relay entrega e não guarda); de 30000 a 39999 são endereçáveis (o relay guarda só o último de cada chave, tipo e etiqueta `d`).
  - [NIP-78](https://github.com/nostr-protocol/nips/blob/master/78.md): o tipo 30078, para dados de aplicativo, sem formato definido.
  - [NIP-42](https://github.com/nostr-protocol/nips/blob/master/42.md): o `AUTH`, a resposta assinada ao desafio que alguns relays mandam.
- **Assinatura:** [BIP-340](https://github.com/bitcoin/bips/blob/master/bip-0340.mediawiki) (Schnorr na curva secp256k1). O `js/nostr.js` reproduz os 8 vetores de assinatura da [lista oficial](https://github.com/bitcoin/bips/blob/master/bip-0340/test-vectors.csv), conferidos em `tests/sync.test.mjs`. Assinar leva uns 2 ms no Node.
- **Relays conferidos de verdade em 21 de dezembro de 2026**, num Chromium com o `js/nostr.js` da Trilha. Em cada relay: publicar um recado de 1 KB e outro de 40 KB (tipo 30078, etiquetas `d` diferentes) e um aviso efêmero de 800 bytes (tipo 21088); numa segunda conexão, ler de volta os dois guardados e receber o efêmero.

  | Relay | Conectou em | Guardou os de 1 KB e 40 KB | Entregou o efêmero | Pediu `AUTH` |
  | --- | --- | --- | --- | --- |
  | relay.damus.io | 802 ms | Sim | Sim | Não |
  | nos.lol | 702 ms | Sim | Sim | Não |
  | relay.primal.net | 601 ms | Sim | Sim | Não |
  | nostr.mom | 501 ms | Sim | Sim | Não |
  | offchain.pub | 300 ms | Sim | Sim | Sim |

  A Trilha usa os quatro primeiros. O offchain.pub também funcionou, com `AUTH`, mas ficou fora da lista: quatro bastam.
- **QR code:** código próprio, pela norma ISO/IEC 18004. Para conferir, o gerador [segno](https://github.com/heuer/segno) 1.6.6 (Python) fez matrizes de referência: em 448 combinações (versões 1 a 40, níveis L, M, Q e H, as 8 máscaras, texto com acentos) as duas saíram iguais módulo a módulo, e os códigos com a máscara automática foram lidos pelo [zxing-cpp](https://github.com/zxing-cpp/zxing-cpp). O QR na tela do teste de ponta a ponta também foi lido pelo zxing-cpp, com o link certo e o nível M.
- **Conexão direta (WebRTC):** o Chrome esconde os endereços locais nos candidatos de rede atrás de nomes mDNS terminados em `.local` ([aviso no grupo discuss-webrtc](https://groups.google.com/g/discuss-webrtc/c/6stQXi72BEU)). No contêiner dos testes não há mDNS, então o Chromium roda com `--disable-features=WebRtcHideLocalIpsWithMdns` e `--allow-loopback-in-peer-connection`. Nos aparelhos de verdade, no mesmo Wi-Fi, valem esses nomes ou o endereço que os servidores STUN (`stun.l.google.com` e `stun.cloudflare.com`) devolvem. Sem servidor TURN, redes que bloqueiam a conexão direta não passam músicas.
- **Conexão direta no mesmo Wi-Fi (1.6):** a pessoa conectou o celular ao computador, no mesmo Wi-Fi, e as músicas não passaram. Os nomes `.local` só funcionam se o roteador repassar multicast (UDP 5353) entre os aparelhos; a proposta do IETF para esses nomes, [draft-ietf-mmusic-mdns-ice-candidates](https://datatracker.ietf.org/doc/draft-ietf-mmusic-mdns-ice-candidates/), expirou em 2022 sem virar norma. **Conferido em 21 de dezembro de 2026**, com o Chromium 158 em duas redes do Linux ligadas por uma ponte (o laboratório virou o `tests/rede.mjs`): com o multicast passando, as 21 músicas de teste chegam em uns 3 s; com o UDP 5353 bloqueado, a conexão direta não abre, como no relato; com a permissão de câmera dada a um dos lados, os candidatos desse lado trazem o endereço de verdade, e as músicas passam nas duas ordens (quem abre a conexão pode ser qualquer um). Numa busca, trechos da conversa do [aviso no discuss-webrtc](https://groups.google.com/g/discuss-webrtc/c/6stQXi72BEU) dizem que o Chrome mostra os endereços a páginas com permissão de câmera ou microfone, e trazem uma resposta do lado do Chrome que desaconselha pedir a permissão só para isso; a página não abriu daqui. A Trilha pede a permissão dizendo para que serve, e a câmera já tem uso no app, o leitor de código. A [RFC 8828](https://www.rfc-editor.org/rfc/rfc8828.html) trata de como os navegadores devem lidar com os endereços IP no WebRTC.
- **Leitor de código:** [Barcode Detection API](https://developer.mozilla.org/en-US/docs/Web/API/Barcode_Detection_API) (`BarcodeDetector`, que o Chrome do Android tem e o do Linux não), [`getUserMedia`](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) com `facingMode: 'environment'` (a câmera traseira) e a [Permissions API](https://developer.mozilla.org/en-US/docs/Web/API/Permissions/query) (`navigator.permissions.query({ name: 'camera' })`, para saber quando a câmera foi permitida). Sem leitor, a Trilha aceita o link colado.
- **Recursos do navegador usados:** [Screen Wake Lock](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Wake_Lock_API) (a tela acesa enquanto recebe), [`StorageManager.estimate()`](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/estimate) e [`persist()`](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist) (o espaço livre e o pedido para o navegador não apagar as músicas), [`NetworkInformation.type`](https://developer.mozilla.org/en-US/docs/Web/API/NetworkInformation/type) (4G ou 5G, só no Chrome do Android) e [`RTCDataChannel.bufferedAmountLowThreshold`](https://developer.mozilla.org/en-US/docs/Web/API/RTCDataChannel/bufferedAmountLowThreshold) (o ritmo do envio).

### Uma Trilha por vez e o diagnóstico da conexão (versão 1.6.1)

- **Web Locks API:** [MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) e a [especificação do W3C](https://w3c.github.io/web-locks/). Uma trava por nome, para todas as páginas do mesmo site no mesmo navegador, que sai sozinha quando a página fecha. A Trilha usa as opções `ifAvailable` (pedir sem esperar), `steal` (tomar de quem tem) e `signal` (desistir de um pedido na fila). Sem ela, a saída seria um "batimento" no `localStorage`, que não percebe na hora uma página fechada ou congelada.
- **BroadcastChannel:** [MDN](https://developer.mozilla.org/en-US/docs/Web/API/BroadcastChannel). Mensagens entre as páginas do mesmo site no mesmo navegador. A Trilha só pergunta por ele o que a outra cópia está fazendo; a trava decide quem fica ativa.
- **`inert`:** [MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/inert). Tira a página de baixo do aviso do foco, dos cliques e dos leitores de tela.
- **Estados do ICE:** o [WebRTC do W3C](https://w3c.github.io/webrtc-pc/#rtcicetransportstate) define `disconnected` como conexão perdida ou, também, como "verificou todos os pares de candidatos, não achou conexão e ainda espera candidatos" (conferido no texto da norma em 22 de dezembro de 2026). Por isso `disconnected` não prova que a conexão abriu: o `tests/rede.mjs` viu o Chromium 158 ir de `checking` a `disconnected` em uns 15 s, sem nunca conectar. A 1.6.1 só diz que a conexão caiu com `connected` ou `completed` registrado.

### Permissão de rede local do Android (versão 1.6.2)

Tudo conferido em 22 de dezembro de 2026.

- **O caso:** com a 1.6.1 nos dois aparelhos, as músicas da pessoa continuaram sem passar, com o motivo "o Wi-Fi não deixa os aparelhos conversarem entre si".
- **A regra do Android:** [Local network permission](https://developer.android.com/privacy-and-security/local-network-permission), na documentação do Android.
  - "Starting in Android 17, local network protections are mandatory and enforced for apps targeting Android 17 or higher." Apps feitos para o Android 16 ou antes continuam com a rede local liberada.
  - A permissão é `ACCESS_LOCAL_NETWORK`, do grupo `NEARBY_DEVICES` ("Dispositivos por perto"). Precisam dela o TCP e o UDP com a rede local, de ida e de volta, e os nomes `.local`.
  - Quem já deu outra permissão do mesmo grupo ao app, como a de Bluetooth, não recebe a pergunta de novo.
  - A página recomenda aos navegadores a função `android_getnetworkblockedreason` para saber se foi a permissão que barrou uma conexão TCP, que sem isso termina em tempo esgotado.
- **O Chrome:** lido no código do Chromium, versões 145 a 159 ([espelho no GitHub](https://github.com/chromium/chromium)). A tabela por versão está em `docs/ARQUITETURA.md`, 16.12. Os arquivos, na 159:
  - [`build/config/android/config.gni`](https://github.com/chromium/chromium/blob/159.0.8154.82/build/config/android/config.gni): `default_target_sdk_version` é 37;
  - [`net/socket/socket_posix.cc`](https://github.com/chromium/chromium/blob/159.0.8154.82/net/socket/socket_posix.cc) e [`net/android/network_library.cc`](https://github.com/chromium/chromium/blob/159.0.8154.82/net/android/network_library.cc): a conexão TCP barrada termina na hora, com `ERR_LOCAL_NETWORK_PERMISSION_MISSING`;
  - [`content/browser/storage_partition_impl.cc`](https://github.com/chromium/chromium/blob/159.0.8154.82/content/browser/storage_partition_impl.cc): um pedido de service worker, sem página, recebe "não" sem mostrar pergunta. É nisso que a conferência silenciosa da Trilha se apoia;
  - [`services/network/public/cpp/features.cc`](https://github.com/chromium/chromium/blob/159.0.8154.82/services/network/public/cpp/features.cc): `kLocalNetworkAccessChecksWebRTC`, a verificação da permissão do site para o WebRTC, vem desligada.
- **A permissão do site ("Rede local"):** o [aviso do Chrome](https://developer.chrome.com/blog/local-network-access?hl=pt-br). A página não abriu daqui; segundo os trechos que uma busca mostrou, o pedido chegou no Chrome 142, e o Android, o iOS e o macOS têm uma permissão de rede local própria, à parte.
- **O mesmo problema em outro projeto com WebRTC:** o [issue 80](https://github.com/gunnargehtab/RoGuPong/issues/80) e o [PR 81](https://github.com/gunnargehtab/RoGuPong/pull/81) do RoGuPong. Dois celulares no mesmo Wi-Fi não se conectavam: "Android 17 keeps Chrome off the local network until Chrome is allowed under Nearby devices." Com a permissão, conectaram na primeira tentativa. Serviu só de confirmação: nada foi copiado.
- **Negar e permitir de novo:** um [relato na comunidade da Samsung](https://community.samsung.com/us/conversations/samsung-apps-and-services/Local-Connection-fails-in-Android-17/us_3690172) sobre o Android 17, em que só isso, com o Chrome reaberto, resolveu para algumas pessoas.
- **Reproduzido no laboratório** (`tests/rede.mjs`): com o UDP e o TCP da rede local barrados na rede do celular, a 1.6.1 deu a mesma tela e o mesmo relatório da pessoa. Não foi testado num Android 17 de verdade, e a versão do Android da pessoa não era conhecida. O teste barrava todas as faixas de rede de casa, e o Android só barra a do próprio aparelho: a conferência nunca funcionou num Android 17 (2.8.13).
- **O nome do arquivo no seletor do Android:** o [`MediaDocumentsProvider`](https://github.com/aosp-mirror/platform_packages_providers_mediaprovider/blob/master/src/com/android/providers/media/MediaDocumentsProvider.java) entrega o nome do arquivo (`DISPLAY_NAME`), e não o título da música, também quando a pessoa escolhe pela lista de áudios. Por isso as músicas levadas pelo cabo casam com as do computador pelo nome e pelo tamanho.

### A mensagem que se perdia ao abrir o canal (versão 1.6.2)

Lido no código em 22 de dezembro de 2026, depois de uma sincronização parar por 60 s num teste.

- [`rtc_peer_connection.cc`](https://github.com/chromium/chromium/blob/159.0.8154.82/third_party/blink/renderer/modules/peerconnection/rtc_peer_connection.cc), do Chromium 159: `DidAddRemoteDataChannel` marca o canal que chegou do outro lado como aberto e dispara `datachannel` e `open`, sem conferir a camada de baixo.
- [`sctp_data_channel.cc`](https://github.com/webrtc-sdk/webrtc/blob/m144_release/pc/sctp_data_channel.cc), do WebRTC (cópia no GitHub, versão m144): `SendImpl` recusa a mensagem (`INVALID_STATE`) se o canal ainda não abriu de fato, e guarda as que chegam até ele abrir. Quem já recebeu algo do outro, portanto, já pode mandar.
- [`rtc_data_channel.cc`](https://github.com/chromium/chromium/blob/159.0.8154.82/third_party/blink/renderer/modules/peerconnection/rtc_data_channel.cc), do Chromium 159: a recusa vira só um evento `error` no canal; o `send()` da página não falha.

### Playlists, Fluxo e Início (versão 1.7)

Nenhuma fonte nova. A tela única de montar uma playlist, as sugestões embaixo dela, o "Continue ouvindo" e a letra em que se toca num verso são ideias comuns em apps de streaming; o desenho, as contas das sugestões (`L.suggest`) e o código são da Trilha. As capas da busca continuam vindo só do Deezer (acima).

### Som, atualização e o app que toca a música (versão 1.7.1)

Consultado em 22 e 23 de dezembro de 2026.

- **O símbolo do Chrome na barra de cima:** [`MediaSessionTabHelper.java`](https://github.com/chromium/chromium/blob/main/chrome/android/java/src/org/chromium/chrome/browser/media/ui/MediaSessionTabHelper.java), do Chromium: o símbolo da notificação de mídia é sempre o do produto (`chrome_product_vd_24`), também num TWA. A mudança em andamento: [parte 1, de 10 de dezembro de 2026](https://github.com/chromium/chromium/commit/15798ff4119e138f5a36b3420c310d136ab5b0ce), "Support bitmap small icon for media". Até 22 de dezembro, não havia a parte 2.
- **Tocar fora da tela no Android 17:** [Background audio hardening](https://developer.android.com/about/versions/17/changes/bg-audio), do Android Developers. Sem uma tela visível nem um serviço em primeiro plano, o som é barrado; o serviço deve começar com o app na tela. Também os [tipos de serviço em primeiro plano](https://developer.android.com/develop/background-work/services/fgs/service-types#media) (`mediaPlayback`).
- **A ponte entre a página e o app:** [`WebViewCompat.addWebMessageListener`](https://developer.android.com/reference/androidx/webkit/WebViewCompat), da biblioteca androidx.webkit 1.15.0 (Google, Apache 2.0): só as origens escolhidas veem o objeto. Foi preferida ao `addJavascriptInterface`, que aparece para qualquer página aberta no WebView.
- **Ler o QR code no app:** [ZXing](https://github.com/zxing/zxing) core 3.5.3 (Apache 2.0). O leitor do Chromium (`BarcodeDetector`) depende dos serviços do Google e, dentro de um app sem o `meta-data` deles, derruba o WebView.
- **Permissão de rede local:** a [página do Android](https://developer.android.com/privacy-and-security/local-network-permission) diz que a exigência vale para apps feitos para a API 37. O app novo é feito para a 36.
- **O espaço livre que o navegador inventa:** o [aviso do Chromium](https://groups.google.com/a/chromium.org/g/blink-dev/c/7q0YGQNVkjs): desde a versão 133, `navigator.storage.estimate()` responde uma cota fixa, "o usado mais 10 GB", para um site não reconhecer a pessoa pelo tamanho do disco.
- **O som:** medido, não lido. O método e os números estão em `docs/HISTORICO.md`, "Versão 1.7.1". A referência de cada arquivo saiu do `ffmpeg`, com o conversor de taxa soxr quando a placa tinha outra taxa. As músicas de teste foram feitas para isso: ruído rosa, acordes e batidas, com pico em −3 dB.

### Falta de espaço (versão 1.7.2)

Lido no código do Chromium 145 em 23 de dezembro de 2026, e conferido em aparelhos simulados (`docs/HISTORICO.md`, "Versão 1.7.2").

- **Quando o navegador apaga dados:** [`quota_settings.cc`](https://github.com/chromium/chromium/blob/145.0.7632.218/storage/browser/quota/quota_settings.cc): deve sobrar no disco o menor entre 2 GB e 10%. Abaixo disso, [`quota_temporary_storage_evictor.cc`](https://github.com/chromium/chromium/blob/145.0.7632.218/storage/browser/quota/quota_temporary_storage_evictor.cc) apaga dados sem a marca de permanentes, 5 minutos depois de abrir e, daí em diante, a cada 30.
- **Quem o Chrome protege:** [`durable_storage_permission_context.cc`](https://github.com/chromium/chromium/blob/145.0.7632.218/chrome/browser/storage/durable_storage_permission_context.cc): sites instalados como app (no Android, também por um TWA) e os mais usados. Sem pergunta.
- **No WebView, ninguém:** [`aw_permission_manager.cc`](https://github.com/chromium/chromium/blob/145.0.7632.218/android_webview/browser/aw_permission_manager.cc) nega `DURABLE_STORAGE` a qualquer página. O registro dos dados e a coluna `persistent`, que tira uma linha da ronda (`GetBucketsForEviction`): [`quota_database.cc`](https://github.com/chromium/chromium/blob/145.0.7632.218/storage/browser/quota/quota_database.cc).
- **O erro do disco cheio:** [`transaction.cc`](https://github.com/chromium/chromium/blob/145.0.7632.218/content/browser/indexed_db/instance/transaction.cc) cancela a transação com `kDataError`, "Failed to write blobs", quando o arquivo do áudio não cabe no disco. A cota do site é outro caminho (`kQuotaError`).

### Equalizador (versão 1.8)

- **As funções e o formato do texto** vêm de um equalizador que a própria pessoa fez em outro projeto e já usa: as 10 faixas, as curvas com nome, as regras por música e por artista, os blocos, colar com resumo e as cópias. O texto precisava ser o mesmo, para ela colar o que já tem. O código da Trilha foi escrito do zero, e as respostas dos dois foram comparadas (`docs/HISTORICO.md`, "Versão 1.8").
- **A norma:** [Web Audio API, do W3C](https://webaudio.github.io/web-audio-api/). Lido no [texto-fonte dela](https://github.com/WebAudio/web-audio-api) em 23 de dezembro de 2026:
  - `createMediaElementSource` tira o som do `<audio>` do caminho normal, de vez;
  - os filtros do `BiquadFilterNode` seguem o [Audio EQ Cookbook](https://webaudio.github.io/Audio-EQ-Cookbook/audio-eq-cookbook.html), de Robert Bristow-Johnson. É a conta que `V.curvas.response` repete para desenhar a curva;
  - o `DynamicsCompressorNode` adianta a análise em 6 ms e soma um ganho automático.
- **O limitador no Chromium:** [`dynamics_compressor.cc`](https://github.com/chromium/chromium/blob/158.0.8127.88/third_party/blink/renderer/platform/audio/dynamics_compressor.cc), do Chromium 158: o atraso (`kPreDelay`, 0,006 s, até 1.023 amostras) e o ganho automático, que é o inverso do que ele faz com um som no máximo, elevado a 0,6. São os números que `js/som.js` desconta.
- **O som só começa depois de um toque:** [Chrome, "Autoplay policy"](https://developer.chrome.com/blog/autoplay/#web_audio).

### Letras (versão 1.9)

- **LRCLIB, a fonte escolhida:** [lrclib.net](https://lrclib.net), um acervo de letras com os tempos de cada verso, mantido pela comunidade e feito para players. Não pede conta nem chave. O programa do servidor é aberto ([GitHub](https://github.com/tranxuanthang/lrclib), licença MIT).
- **Como ele responde** foi lido no código do servidor, na versão de 12 de dezembro de 2026 ([`router.rs`](https://github.com/tranxuanthang/lrclib/blob/main/server/src/router.rs), [`get_lyrics_by_metadata.rs`](https://github.com/tranxuanthang/lrclib/blob/main/server/src/routes/get_lyrics_by_metadata.rs), [`search_lyrics.rs`](https://github.com/tranxuanthang/lrclib/blob/main/server/src/routes/search_lyrics.rs) e [`errors.rs`](https://github.com/tranxuanthang/lrclib/blob/main/server/src/errors.rs)). Nenhum código foi copiado:
  - `/api/get`, com título, artista e duração: compara o texto normalizado e aceita até 2 s de diferença; sem resultado, 404 com `{ "name": "TrackNotFound" }`;
  - `/api/search`, com título e artista ou com `q`: no máximo 20 registros;
  - cada registro tem `trackName`, `artistName`, `albumName`, `duration`, `instrumental`, `plainLyrics` e `syncedLyrics` (LRC);
  - qualquer site pode ler as respostas (`Access-Control-Allow-Origin: *`), e o `Retry-After` do 503, que vem quando ele está cheio, também.
- **Direitos:** as letras são de quem as escreveu. A Trilha guarda no aparelho só as das músicas que a pessoa já tem, para uso dela, e nenhuma letra de verdade está no código, nos testes ou nestes documentos: as dos exemplos e dos testes foram escritas para isso.
- **Outras fontes consideradas:** [Musixmatch](https://apis.guru/apis/musixmatch-com) e [Genius](https://github.com/johnwmillr/LyricsGenius) pedem cadastro e uma chave, que ficaria à mostra num app que é só uma página da web.

### A letra na tela (versão 1.9.3)

A pessoa pediu a letra "sempre embaixo da capa/título", "tipo do spotify mesmo". Como o Spotify faz, segundo a busca na web de 24 de dezembro de 2026 (as páginas não abriram daqui; vale o que os resultados mostraram):

- **No celular,** os versos aparecem ao vivo logo abaixo da capa, na tela da música, e dali se abre a letra inteira. Vem ligado, e dá para desligar no menu ⋯: [anúncio do Spotify](https://newsroom.spotify.com/2026-02-04/lyric-translations-offline-previews/), [ajuda do Spotify](https://support.spotify.com/ao-en/article/lyrics/), [GSMArena](https://m.gsmarena.com/spotify_update_puts_lyrics_right_in_your_now_playing_screen-news-71340.php) e [Android Authority](https://www.androidauthority.com/spotify-now-playing-interface-lyrics-update-3636643/).
- **O que veio daí:** a ordem (a capa, o nome, a letra), os versos à vista sem abrir nada e a chave para desligar. O desenho, o texto e o código são da Trilha.

### Procurar o computador na rede de casa (versão 1.9.9)

Conferido em 25 de dezembro de 2026, depois de as músicas voltarem a não passar (`docs/ARQUITETURA.md`, 16.14).

- **Quem esconde o endereço**, no código do Chromium 160 ([espelho no GitHub](https://github.com/chromium/chromium)):
  - [`filtering_network_manager.cc`](https://github.com/chromium/chromium/blob/160.0.8195.60/third_party/blink/renderer/platform/p2p/filtering_network_manager.cc): o navegador consulta duas permissões do site, a do microfone e a da câmera. Basta uma, e ele mostra os endereços. Ele olha a permissão, não o aparelho: sem câmera e sem microfone, vale do mesmo jeito (conferido também no navegador, com a permissão dada à mão);
  - [`net/features.gni`](https://github.com/chromium/chromium/blob/160.0.8195.60/net/features.gni): `enable_mdns` vale para Windows, Linux, ChromeOS, Fuchsia e Apple, e não para o Android do celular. Sem quem responda pelo nome `.local`, o endereço da rede em uso aparece;
  - [`features.cc`](https://github.com/chromium/chromium/blob/160.0.8195.60/services/network/public/cpp/features.cc): `kLocalNetworkAccessChecksWebRTC` continua desligada. A permissão "Rede local" do site ainda não vale para o WebRTC.
- **O ritmo e a paciência do WebRTC**, na [cópia do código no GitHub](https://github.com/webrtc-sdk/webrtc/tree/m144_release), versão m144:
  - [`p2p_constants.h`](https://github.com/webrtc-sdk/webrtc/blob/m144_release/p2p/base/p2p_constants.h): um par que parou de responder expira em 15 s (`kConnectionWriteTimeout`), e o intervalo entre verificações é de 48 ms (`kWeakPingInterval`). No Chromium 158, o medido foi 62,5 ms, com 1 ou com 253 endereços na fila. Vale o medido;
  - [`network_constants.h`](https://github.com/webrtc-sdk/webrtc/blob/m144_release/rtc_base/network_constants.h): o custo de cada tipo de rede, que vai escrito no candidato. Wi-Fi, 10; cabo, 0; 5G, 250; 4G, 500; outras redes da operadora, de 900 a 980; desconhecida, 50 ou 999. Uma VPN soma 1. É assim que a procura fica fora da rede da operadora e das VPNs.
- **As normas** (as páginas não abriram daqui; vale o que já se sabe delas): [RFC 826](https://www.rfc-editor.org/rfc/rfc826), o ARP, em que a pergunta vai para a rede toda, a resposta volta só para quem perguntou, e quem ouve uma pergunta atualiza o endereço de quem a fez, se já o procurava; e [RFC 8445](https://www.rfc-editor.org/rfc/rfc8445), o ICE, em que cada verificação vai assinada com a senha da conexão, e uma que chega de um endereço novo já serve de caminho (`prflx`).
- **Reproduzido no laboratório** (`tests/rede.mjs`, cenário `mao-unica`): com o broadcast e o multicast barrados na entrada do celular, e o computador sem câmera nem microfone, a 1.9.8 deu a mesma tela da captura da pessoa e nenhuma música passou. A 1.9.9 passou as 21 em 5 s.
- **Redes mesh maiores que 254 endereços:** a [TP-Link](https://www.tp-link.com/us/support/faq/2331/) dá 192.168.68.1 como o endereço de fábrica dos Deco, e a comunidade dela [mostra a máscara 255.255.252.0](https://community.tp-link.com/en/home/forum/topic/722080), que junta de 192.168.68 a 71. Nos da eero, a máscara é a mesma, a partir de 192.168.4.1, segundo a [Roon](https://help.roonlabs.com/portal/en/kb/articles/eero-mesh-networks-with-roon). As páginas não abriram daqui; vale o que a busca mostrou.
- **O que ficou sem fonte:** o nome exato das permissões do site num app instalado pelo Edge. O texto da Trilha ficou genérico: "nas configurações do navegador (Configurações do site → Câmera)".

### App para Android (versão 1.6)

- **O pedido:** "um app mesmo, tipo um APK no celular", para usar e para mandar a um amigo. A primeira resposta, que um APK de desenvolvedor sem cadastro não instalaria no Brasil, estava errada. A pessoa tinha instalado um APK próprio sem cadastro. A correção, com as fontes, está no item da verificação, abaixo.
- **Trusted Web Activity:** [documentação do Chrome](https://developer.chrome.com/docs/android/trusted-web-activity). O app abre o site no próprio Chrome, com o armazenamento e os recursos do Chrome. Foi escolhido em vez de um WebView, que teria outra biblioteca e precisaria de código para arquivos, câmera, WebRTC e música em segundo plano.
- **androidbrowserhelper 2.8.0** ([GitHub](https://github.com/GoogleChrome/android-browser-helper), Apache 2.0), a versão estável mais nova no Maven do Google em 22 de dezembro de 2026. Lido nas classes da biblioteca, com o `javap`:
  - os nomes dos meta-data (`LauncherActivityMetadata`);
  - que `LAUNCHING_BROWSER` fixa o navegador e, sem ele, leva ao diálogo "App indisponível", traduzido para o português na própria biblioteca;
  - o caminho da `ShortcutTrampolineActivity` (tarefa aberta ou não);
  - que a `FocusActivity` precisa estar no manifesto do app.
  - **O que essa leitura deixou passar:** o fim do `LauncherActivity.launchTwa`, que chama `ManageDataLauncherActivity.addSiteSettingsShortcut` e liga essa tela com `setComponentEnabledSetting`. O APK 1.0 não a declarava e fechava ao abrir. A causa foi achada depois, com as classes descompiladas pelo [CFR](https://github.com/leibnitz27/cfr) 0.152 (licença MIT), só para leitura, e confirmada no Android simulado.
- **A regra do Android para telas não declaradas:** [`PackageManagerService.java`](https://github.com/aosp-mirror/platform_frameworks_base/blob/main/services/core/java/com/android/server/pm/PackageManagerService.java), no espelho do AOSP no GitHub. Para apps com `targetSdkVersion` 16 ou mais, ligar ou desligar uma tela que o pacote não tem lança `IllegalArgumentException("Component class ... does not exist in ...")`.
- **Robolectric 4.18.1** ([robolectric.org](https://robolectric.org), [GitHub](https://github.com/robolectric/robolectric), licença MIT): o Android simulado do teste da abertura (`android/app/src/test/`). Roda no computador, sem emulador, o código de verdade da biblioteca e do Android, com o manifesto e os recursos do app. Tem as versões do Android até a 17 (API 37). Só entra nos testes, não no APK.
- **Espelho do Maven Central do Google** (`maven-central.storage-download.googleapis.com`): usado quando a rede bloqueia `gcp.mirrors.maven.org`, para onde o Maven Central redireciona os arquivos grandes, como o Android do Robolectric (de 110 a 240 MB por versão).
- **Bubblewrap** ([GitHub](https://github.com/GoogleChromeLabs/bubblewrap)), o gerador de TWA do Google. O `template_project` dele serviu de conferência para o tema transparente, a abertura com `FileProvider` e o `alwaysRetainTaskState`. Nada foi copiado. O template usa Gradle 8.11 e AGP 8.9; a Trilha usa o Gradle 9.9.4 e o AGP 9.5.3, os mais novos na época.
- **Digital Asset Links:** [primeiros passos](https://developers.google.com/digital-asset-links/v1/getting-started). Em 22 de dezembro de 2026, a API de conferência (`digitalassetlinks.googleapis.com/v1/statements:list`) respondeu primeiro com o 404 do `https://halgazark.github.io/.well-known/assetlinks.json`, porque faltava o repositório `Halgazark.github.io`. Minutos depois de o repositório ir ao ar, o `assetlinks:check` respondeu `"linked": true`. O arquivo sai com `content-type: application/json`, sem redirecionamento.
- **Ícone adaptável:** [Android Developers](https://developer.android.com/develop/ui/views/launch/icon_design_adaptive). São 108 dp por camada, com 72 dp visíveis.
- **Verificação de desenvolvedor do Android:**
  - Vale desde 30 de setembro de 2026 no Brasil, na Indonésia, em Singapura e na Tailândia.
  - A [página do Android](https://developer.android.com/developer-verification) diz que a proteção vale para instalações feitas pelas lojas participantes (Google Play, Galaxy Store, HONOR App Market, OPPO App Market, Xiaomi GetApps, vivo V-Appstore e Palm Store) em aparelhos certificados com Android 7 ou mais novo.
  - O [blog do Android](https://android-developers.googleblog.com/2026/06/android-developer-verification.html) diz que os apps de quem não se cadastrou ainda instalam pelo `adb` ou pelo "fluxo avançado". O mesmo blog fala da conta de distribuição limitada, para até 20 aparelhos, sem documento e sem taxa.
  - Sobre o fluxo avançado: [Android Authority, como usar](https://www.androidauthority.com/how-to-bypass-android-developer-verification-sideloading-rules-3718002/), [Android Authority, a liberação](https://www.androidauthority.com/google-android-advanced-flow-sideloading-rollout-begins-3700073/), [Android Authority, a primeira fase](https://www.androidauthority.com/android-sideloading-developer-verification-first-wave-rollout-3717921/) e [XDA](https://www.xda-developers.com/googles-controversial-advanced-flow-sideloading-rolling-out-ahead-of-stricter-developer-verification/). Ele libera os apps de desenvolvedores não verificados por 7 dias ou para sempre, depois de uma espera na primeira vez; o `adb` não passa por ela.
  - As [perguntas frequentes do Google](https://support.google.com/android-developer-console/answer/16561738) falam de forma mais ampla ("indisponíveis para novas instalações em aparelhos certificados"), então a regra pode apertar.
  - O Google planeja estender a verificação para o mundo todo em 2027.
  - O que se viu de fato: em dezembro de 2026, a pessoa instalou no Android, no Brasil, um APK feito por ela, sem cadastro.

### Rótulos de CD (versão 1.9.22)

- [ID3v2.4, APIC](https://id3.org/id3v2.4.0-frames) e [FLAC, PICTURE](https://xiph.org/flac/format.html#metadata_block_picture) distinguem a capa frontal (3) da imagem da mídia (6).
- [MusicBrainz, busca de edições](https://musicbrainz.org/doc/MusicBrainz_API/Search#Release) e [limites da API](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting).
- [Cover Art Archive, API](https://musicbrainz.org/doc/Cover_Art_Archive/API) e [tipos de imagem](https://musicbrainz.org/doc/Cover_Art/Types). A busca da Trilha usa o tipo Medium. Os testes automáticos simulam as respostas com imagens próprias.

### O tablet que se diz um computador (versão 2.0.3)

- **O modo computador do Chrome:** [Chrome for Developers](https://developer.chrome.com/blog/desktop-mode) explica que, em tablets Android grandes, os sites abrem por padrão como num computador, e que o navegador passa a se apresentar como `X11; Linux x86_64`. O [9to5Google](https://9to5google.com/2023/12/11/chrome-android-tablet-desktop/) dá a medida: telas de 10 polegadas ou mais e 8 GB de memória ou mais.
- **Vale também para o app instalado.** No código do Chromium, a escolha é feita por aba (`TabImpl.calculateUserAgentOverrideOption`), e o app instalado pelo Chrome e o `trilha.apk` são abas dele. O WebView do `trilha-2.0-android.apk` não passa por isso.
- **Nesse modo, a página é desenhada com no mínimo 980 px de largura** e encolhida para caber: o Chrome deixa de lado a `meta viewport` ([`web_contents_impl.cc`](https://github.com/chromium/chromium/blob/main/content/browser/web_contents/web_contents_impl.cc) e [`viewport_style_resolver.cc`](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/core/css/resolver/viewport_style_resolver.cc)). Um tablet de 800 px em pé vira uma janela de 980 × 1568, com tudo 18% menor; deitado, nada muda. Quem achar pequeno desliga **Site para computador** no menu do Chrome, ou usa o `trilha-2.0-android.apk`.
- **O ponteiro principal** decide se é um tablet: em [`pointer_device_android.cc`](https://github.com/chromium/chromium/blob/main/ui/base/pointer/pointer_device_android.cc), o Chrome prefere o toque como ponteiro principal num Android que não é de mesa, mesmo com um mouse ou trackpad ligado.
- **600 px** no menor lado é a medida com que o Android separa o leiaute do celular do leiaute do tablet (`sw600dp`), na página dele sobre [telas que se adaptam](https://developer.android.com/develop/ui/views/layout/responsive-adaptive-design-with-views). A Trilha só a usa para escolher a palavra dos textos: o leiaute depende do tamanho da janela.

### O serviço ocupado (versão 1.9.24)

- **O limite é do servidor inteiro.** A [página dos limites](https://musicbrainz.org/doc/MusicBrainz_API/Rate_Limiting) fala em um pedido por segundo de cada endereço e também num total para todo mundo; quando esse total se esgota, a resposta é 503 para qualquer um. A [explicação dos cabeçalhos](https://community.metabrainz.org/t/what-do-the-x-ratelimit-headers-mean-and-how-should-they-be-used/259737), o [estado do serviço](https://community.metabrainz.org/t/musicbrainz-current-status/815551) e [outro relato de 503 no navegador](https://community.metabrainz.org/t/http-503-other-cors-errors-trying-to-get-some-results/741095) estão no fórum do MetaBrainz.
- **Medido em 27 de dezembro de 2026**, num Chromium, com um pedido por segundo: passaram uns 15 de cada 100 pedidos da busca por edição (`release`, a da 1.9.22), 20 de cada 100 da busca por grupo (`release-group`) e 56 de cada 100 das listas de edições de um grupo. As recusas são avulsas: logo depois de uma, a mesma pergunta pode passar. Daí as duas decisões: insistir, e pedir o máximo em cada pergunta (até 8 álbuns).
- **Que edição tem a foto do disco.** A lista de edições já diz quantas fotos cada uma tem. Em 113 edições em CD de álbuns conhecidos, nenhuma das 16 que só tinham frente e verso trazia o disco. Com uma ou duas fotos a mais, 1 de 5; de três a sete, 13 de 16; com oito ou mais, 72 de 76.
- **O Internet Archive** guarda as imagens do Cover Art Archive. O endereço normal leva a um servidor numerado dele; `https://archive.org/cors/mbid-<edição>/<arquivo>` entrega o mesmo arquivo sem o desvio, e é o caminho de reserva da Trilha.
- **Conferido de verdade**, com a versão nova num Chromium e 16 álbuns conhecidos: 14 com o disco certo em 126 segundos. Dos outros dois, um não tem foto do disco em nenhuma edição, e o outro é uma coletânea que o MusicBrainz não credita a vários artistas. As fotos têm dono: nenhuma entrou no projeto.

### O site dos amigos (versão 2.2.3)

- **GitHub Pages para uma organização:** a [página do GitHub](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) diz que o site na raiz do endereço sai de um repositório chamado `<organização>.github.io`, que ele precisa ser público no plano grátis e que uma mudança leva até 10 minutos para aparecer.
- **O cartão do link no WhatsApp:** a [página da Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/link-previews/) pede `og:title`, `og:description` e `og:url` no `<head>`, dentro dos primeiros 300 KB da página, e uma imagem de endereço completo, com menos de 600 KB, 300 px ou mais de largura e no máximo quatro vezes mais larga do que alta.
- **As imagens do Deezer:** a mesma FAQ citada em "Fotos e capas (versão 1.4)" diz "No, images are not allowed to be stored for legal reasons". Num app que várias pessoas usam, a exceção pedida pelo dono não se aplica, e a edição dos amigos não guarda cópias.

### Os sons do aparelho (versão 2.3)

Conferido em 29 de dezembro de 2026, para saber se um segundo caminho de som na página pode atrapalhar a música:

- **A especificação** [Audio Session](https://www.w3.org/TR/audio-session/) dá a um `AudioContext`, quando a página não diz nada, o tipo `ambient`, que se mistura aos outros sons do aparelho.
- **O Chromium** tem, desde a versão 136, o estado `interrupted` para um `AudioContext` que o sistema calou, e as sessões de mídia dele conhecem players `ambient` ([aviso na lista blink-dev](https://groups.google.com/a/chromium.org/g/blink-dev/c/iNj-OIZ1T3Q/m/ubWU19EkBgAJ)).
- **Um relato em contrário:** num projeto aberto de outras pessoas, um teste num aparelho anotou que o WebView do Android pediu o som para si por causa da música de um menu. Só o título foi lido: a página não abriu daqui.
- **O que fica em aberto** só um celular de verdade responde. Por isso a chave vem desligada (`docs/ARQUITETURA.md`, 15.12).

### A Trilha fora da tela (versão 2.8.7)

Conferido em 31 de dezembro de 2026, para saber o que para uma transferência:

- **A página congelada:** no código do Chromium, [`page_scheduler_impl.cc`](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/platform/scheduler/main_thread/page_scheduler_impl.cc) e [`features.cc`](https://github.com/chromium/chromium/blob/main/third_party/blink/common/features.cc) (`StopInBackground`) congelam no Android a página escondida e sem som. Não há exceção para o WebRTC, e nada desliga isso no WebView. Medido: 5 minutos no WebView 133, 1 minuto no 149.
- **O serviço em primeiro plano:** a [página do Android sobre o limite de tempo](https://developer.android.com/develop/background-work/services/fgs/timeout) dá 6 horas por dia ao tipo `dataSync`, e a [das restrições](https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start) diz que, desde o Android 12, um app fora da tela não pode ligar um. Medido: manter um que já estava ligado funciona.
- **O corte da internet e o congelamento do app** sem serviço foram medidos no Android 16 e no 17 simulados: 15 a 20 segundos e 47 segundos depois de sair da tela.
