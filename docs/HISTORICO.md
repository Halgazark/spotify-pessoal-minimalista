# Histórico da Trilha

O que mudou em cada versão da Trilha: o que a pessoa pediu, o que foi feito e por quê, como foi conferido e o que ficou sem conferir.

- **Não precisa ler inteiro.** Antes de mexer numa parte, procure o nome dela aqui (o arquivo, a função ou a palavra da tela), sobretudo nos trechos "Decisões que não devem mudar sem motivo". Quase tudo o que parece estranho no código tem o motivo escrito aqui.
- **Os números são do dia em que a versão saiu** (quantas etapas tem um teste, tamanhos, tempos). Os de hoje estão no `AGENTS.md`, em "Testes".
- **Cada versão nova ganha uma seção no fim**, no mesmo formato: o pedido, com as palavras da pessoa; o que mudou; as decisões; como foi conferido; o que não foi.
- Até a 1.9.2, estas seções ficavam no fim do `AGENTS.md`. Saíram de lá para ele caber na leitura de qualquer IA.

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

## Nome novo e artistas separados (versão 1.3)

- **Nome:** a pessoa não gostou de "Vitrola" ("não escuto vinil") e pediu um nome moderno e agradável. A primeira sugestão foi **Onda**, que ficou no ar por algumas horas. A pessoa pediu outras opções (Trilha, Toca, Refrão e Canto) e escolheu **Trilha**, de trilha sonora: o app guarda a trilha sonora da vida da pessoa, e a Retrospectiva mostra a do ano. Nenhum app de música conhecido usa esse nome (`docs/REFERENCIAS.md`, "Nome"). Para trocar de novo, procure "Trilha" em `index.html`, `manifest.json`, `js/`, `css/app.css` (comentários), `tools/`, testes e documentos. Mantenha os nomes internos `vitrola` (veja o Resumo) e a aceitação dos backups antigos (`vitrola` e `onda`).
- **Visual:** saíram todos os discos de vinil. O motivo agora é a linha em onda do logo, que é ao mesmo tempo onda sonora e o caminho de uma trilha: ícones, capa que falta, cartões de gênero, Retrospectiva e o ícone `wave` (`docs/DESIGN.md`, "Motivo de onda").
- **Artistas:** a tela Artistas mostrava "YUGO LAMA; Birel; Hamiro" como um artista só. Agora cada um é separado com o critério do Spotify (seção "Artistas: o mesmo critério do Spotify", acima), inclusive o campo `ARTISTS` das tags e as coletâneas marcadas só por "Various Artists".
- **Foco:** ao trocar de tela pelo teclado, o título ganhava um contorno de foco. O foco continua indo para o título (o leitor de tela anuncia a tela nova), sem o contorno.

## Correções da versão 1.3.1

A pessoa mandou capturas do app instalado no Windows com três problemas:

- **Participação repetida:** "Boa Hora (feat. Masoro, Birel & Hamiro)" aparecia como "YUGO LAMA, Masoro, Birel, Hamiro, Birel & Hamiro", e a tela Artistas ganhava um "Birel & Hamiro". Causa e correção na regra 4 de "Artistas: o mesmo critério do Spotify". Não precisa de nada na biblioteca gravada: a regra 4 é refeita em cada `rebuild()`.
- **Pasta "Álbum - Artista":** uma música sem tags em "Jade - Yelva/Jade - Yelva/Yelva - Terra, Vento & Calmaria.mp3" aparecia com artista e álbum "Jade - Yelva" e o título começando por "Yelva - ". Agora fica Yelva, álbum Jade, título "Terra, Vento & Calmaria", e as músicas já gravadas se arrumam ao abrir (seção "Arquivos sem tags: o caminho").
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
  - a onda da música como barra de progresso (`role="slider"`): clique ou arraste; setas ±5 s, PageUp/PageDown ±30 s, Home e End. Com o mouse em cima, a dica mostra o tempo e o verso cantado ali; ao arrastar, só o tempo, porque a letra já anda junto (1.9.3);
  - o título entra palavra por palavra. Com letra, ele fica menor, e ela vem logo embaixo dele e da capa, que não muda de tamanho (1.9.3): numa tela larga, a letra andando; no celular, o verso de agora e os próximos. O botão das linhas (no celular, também um toque nos versos) põe a letra inteira no lugar da capa. Um verso leva a música até ele. O botão "Letra" esconde e mostra;
  - descanso (1.7): depois de 5 s sem ninguém mexer (10 s no toque), ou com um toque na capa, ficam só a capa, o título, a letra e a onda (e, no toque, os três botões do meio). Nada muda de lugar nem de tamanho (1.9.3).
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

## Versão 1.9.3

Quatro pedidos, no mesmo dia da 1.9.2:

- "procure bugs, erros ou problemas no app, além disso, melhore a interface das letras das músicas, independente da interface que esteja, se tiver letra da música para acompanhar, quero ver a letra. / Além disso percebi que a letra fica alterando o tamanho da imagem do álbum, não quero isso, quero a imagem do album constante. / Procure por outros possíveis problemas de usabilidade e interface tanto no modo padrão quanto no fluxo";
- "não esqueça da documentação completa em zip para eu enviar para uma ia ajudar e colaborar, e alterar o app tb diretamente";
- "Eu não quero a letra do lado da capa, e sim sempre embaixo da capa/título";
- "Quero tipo do spotify mesmo".

### A letra, em toda parte

A letra que acompanha a música é toda de `js/verso.js` (`V.verso`): só ele lê a letra da música atual, só ele sabe que verso está sendo cantado, e só ele a desenha, de dois jeitos. O **rolo** é a letra inteira, que anda sozinha: clicar num verso leva a música até ele. A **legenda** é o verso de agora e, se couberem, os próximos: tocar nela abre a letra inteira. Cada tela só diz onde e quando quer uma das duas. Por dentro, em `docs/ARQUITETURA.md`, seção 21.

**A letra fica sempre embaixo da capa e do nome da música, nunca ao lado:**

| Onde | No computador | No celular |
| --- | --- | --- |
| "Tocando agora", aba **Capa** (é nela que a tela abre) | Uma coluna só, no meio: a capa, o nome, a letra andando, o tempo e os botões | A mesma ordem, com o verso de agora e os próximos |
| Aba **Letra** | A letra inteira, no lugar da capa | Igual |
| Abas **A seguir** e **Detalhes** | Abrem ao lado da coluna, que não se mexe. Numa janela com menos de 1000 px, no lugar da capa, com uma linha do verso embaixo | No lugar da capa, com uma linha do verso embaixo |
| **Player**, em todas as outras telas | Uma linha, embaixo da capa e do nome. A chave "Letra no player", em Ajustes → Letras, tira | Igual |
| **Fluxo** | A capa, o título, o artista e a letra andando, tudo centralizado. O botão das linhas põe a letra inteira no lugar da capa | A capa, o título, o artista e os versos |
| Fluxo, com o rio aberto | Uma linha embaixo da onda | Igual |
| Celular deitado | | O nome e os botões vão para o lado da capa, que não cabe em cima deles; a letra fica embaixo de tudo, de ponta a ponta |

- Um verso comprido diminui (até 14 px) em vez de empurrar o que está em volta. Numa linha só, ele corre para o lado enquanto é cantado, e para com a música.
- Sem letra, no lugar dela fica o motivo, em poucas palavras ("Buscar letras na internet", "Instrumental", "Letra não encontrada"). Tocar nele leva à aba Letra, que explica e deixa procurar.
- Uma letra sem os tempos aparece no mesmo lugar, como texto. Ela não tem um verso "de agora", e por isso não vai para o player.
- Uma letra que chega depois (pasta relida, outro aparelho, busca) aparece na hora, sem trocar de música.
- Com a letra aberta e a música tocando, a tela do celular não apaga sozinha.

### A capa, sempre do mesmo tamanho

O tamanho da capa sai só da janela: `--np-art`, em "Tocando agora", e `--art`, no Fluxo. As duas contas já descontam o lugar da letra (`--np-lyr` e `--lyr`), que fica guardado também nas músicas sem letra. De uma música para outra, com versos curtos, compridos ou sem letra, a capa e o botão de tocar não saem do lugar.

- **No player do computador** o lugar do verso também fica guardado em todas as músicas, se a biblioteca tem alguma letra que acompanhe (116 px de altura, em vez de 88): os botões de pular não podem andar de uma música para outra. No celular, onde a altura faz falta, o player só cresce, de 64 para 96 px, nas músicas com verso.
- **No descanso do Fluxo,** a capa crescia 5% e descia, e voltava quando alguém mexia o mouse. Agora só os controles somem: nada muda de lugar.
- **Em janelas com menos de 920 px de altura,** do rio do Fluxo, quando está baixo, ficam só as abas. O lugar dos cartões vai para a capa e a letra, e um clique numa aba abre a lista.

### Defeitos e problemas de uso corrigidos

| O que acontecia | Onde estava |
| --- | --- |
| Com a música pausada, arrastar a barra ou a onda não mudava o verso | A letra só andava com o relógio da música |
| No Fluxo, uma letra nova só aparecia ao trocar de música; em "Tocando agora", uma capa que chegava da internet redesenhava a letra, que voltava ao começo | Cada tela lia a letra por conta própria, em horas diferentes |
| Alguns arquivos `.lrc` saíam errados: marcas de tempo por palavra, `[mm:ss:xx]`, o verso e a tradução no mesmo instante | `L.parseLRC`. Uma letra com menos de 3 tempos diferentes agora aparece como texto, sem as marcas |
| Os versos que já passaram quase sumiam, sobretudo no tema claro | O contraste: 34% da tinta. Agora, 48% |
| O título, a barra e a capa de "Tocando agora" tinham larguras diferentes | Colunas separadas. Agora é uma só |
| No celular, puxar a página para baixo recarregava o app, e a música parava | O Chrome do Android. `overscroll-behavior` |
| Com "Tocando agora" aberto, a página era redesenhada a cada quadro, 60 vezes por segundo: bateria à toa | O laço de `js/ui.js` escrevia os mesmos valores. Em 1,5 s, eram 810 mudanças; agora, menos de 30 |
| Depois de clicar na barra da música ou no volume, os atalhos do teclado paravam de valer | O foco ficava na barra, que engolia as teclas |
| Espaço, depois de um clique num botão, apertava o botão de novo em vez de pausar; F seguido de espaço fechava "Tocando agora" | O navegador aperta com espaço o botão que tem o foco. Agora, depois do mouse, espaço é sempre tocar e pausar; pelo teclado, continua a apertar |
| Segurar M, L, F ou outra tecla de atalho repetia a ação sem parar | Faltava olhar `e.repeat` |
| Ao arrastar a onda do Fluxo, a dica repetia o verso que a letra já mostrava | A dica agora diz só o tempo |
| No celular, "Tocando agora" só fechava pela seta. Agora também fecha ao puxar a tela para baixo | Não existia |
| No Fluxo, em janelas de uns 800 a 1000 px de largura, arrastar a capa pelo alto dela não fazia nada | A caixa dos botões do canto, invisível, ia até o meio da tela |
| No celular, os nomes dos artistas, as abas do rio e "Salvar como playlist" tinham menos de 44 px para o dedo; alguns textos, menos de 13 px | O desenho ficou igual; cresceu a área que responde |
| Com uma música ainda abrindo: próxima e anterior em seguida paravam na música errada ou a recomeçavam; o ponto escolhido na barra se perdia; o fim da música de antes pulava a escolhida; não dava para pausar; o botão de tocar piscava | `js/player.js`. Os avisos da música antiga valiam para a nova. Seção 5.2 de `docs/ARQUITETURA.md` |

### Para outra IA alterar o app

- **`COMECE-AQUI.md`** é a porta de entrada, para a pessoa e para a IA: o que enviar a cada tipo de IA, um pedido pronto para colar, como testar e como pôr a mudança no ar; e, para a IA, onde fica cada coisa, que teste rodar e o que nunca fazer. O `CLAUDE.md` só aponta para ele.
- **Este histórico saiu do `AGENTS.md`,** que tinha 200 KB e passava do que algumas ferramentas leem de uma vez.
- **`tests/todos.mjs`** roda todos os testes, ou só alguns, com um comando, e **`tests/fotos.mjs`** fotografa as telas principais, para uma IA sem tela ver o que mudou.
- **O `-para-ia.md` ficou menor:** leva a documentação e o app, com uns 480 mil tokens em vez de 755 mil. Os testes e os dois apps para Android vão só no `.zip`, que tem tudo.
- **`tools/empacotar.py --desde <um .zip anterior>`** separa num `.zip` só os arquivos que mudaram, para a pessoa arrastar para o GitHub sem procurar um por um, e avisa quando o app mudou e o número da versão não.

### Decisões que não devem mudar sem motivo

- **A letra fica sempre embaixo da capa e do nome da música, nunca ao lado.** Foi a pessoa que pediu, com estas palavras, depois de ver a letra ao lado. Vale para as duas interfaces e para qualquer janela.
- **Nem a música nem a letra mudam a capa de tamanho ou de lugar.** Uma medida nova em volta da capa sai da janela, nunca do conteúdo.
- **Só `js/verso.js` sabe a letra e o verso.** Uma tela que queira a letra chama `V.verso.rolo` ou `V.verso.legenda`; não lê a letra nem procura a linha por conta própria.
- **"Tocando agora" abre sempre na capa,** com o foco no botão de tocar. Esc, Voltar e puxar para baixo desfazem uma coisa de cada vez: primeiro a aba, depois a tela.
- **O player do computador tem a mesma altura em todas as músicas;** o do celular cresce só quando há verso.
- **Espaço é tocar e pausar para quem usa o mouse,** e apertar o botão para quem chegou a ele pelo teclado (`viaKeys`, em `js/app.js`).
- **Uma música que já está no `<audio>` não é aberta de novo,** e o botão mostra o que a pessoa pediu (`P.isOn()`), não o que o navegador já conseguiu fazer.

### Como foi conferido

- **Teste novo, `tests/verso.mjs`** (37 etapas): toca músicas com letra curta, comprida, com versos enormes, sem tempos e sem letra, e confere que o verso certo está à vista em toda tela, embaixo da capa e do nome, e que nem a capa nem o botão de tocar mudam de tamanho ou de lugar. O grupo `tamanhos` repete isso em 13 janelas, de um celular deitado de 640 × 320 a um computador de 1920 × 1080, nas duas interfaces.
- **Todos os testes de tela e de contas,** e o de rede. Três deles apontaram algo na disposição nova: um era defeito (a caixa invisível do canto do Fluxo, na tabela acima), e dois eram etapas que contavam com a disposição antiga.
- **Etapas novas nos testes que já existiam** para o teclado depois do mouse, a música que ainda está abrindo, puxar para fechar e as variações do `.lrc`.
- **Com os olhos,** nas fotos: as duas interfaces, nos dois temas, no computador (janela grande, estreita e baixa) e no celular (em pé e deitado), com títulos e versos compridos.
- **A janela do computador da pessoa** (1246 × 1015) é uma das 13.

### Não conferido

- Um celular de verdade, o Windows, o iPhone, o Firefox e o Safari. O gesto de puxar para fechar e a tela que não apaga foram testados só no Chrome que imita um celular. No artefato do Claude, a aparência.

## Versão 1.9.4

### O verso atual junto da capa

Na Clássica e no Fluxo a pessoa pediu que aparecesse só o verso que está sendo cantado, no celular e no computador. A legenda de `js/verso.js` agora tem apenas um verso. Ele pode ocupar mais de uma linha. A área reservada para a letra continua fixa e a capa e os controles mantêm seus tamanhos. Sem tempos, a primeira linha dá acesso ao restante.

Tocar na legenda abre a letra inteira no lugar da capa. Nela, clicar num verso ainda leva a música até aquele ponto. No computador, abrir a letra pelo teclado na Clássica leva o foco ao verso atual.

### Compartilhar trecho

A pessoa pediu as duas formas de compartilhar e quis que os versos acompanhassem também o recorte de áudio. O menu **⋯** da música abre a mesma janela nas duas interfaces. O cartão PNG aceita até cinco versos seguidos. A escolha sugere os tempos do vídeo, que pode durar até 30 segundos. Cada quadro mostra o verso daquele instante. Sem marcações de tempo, os versos ficam fixos. Na falta da letra, a pessoa pode digitar o trecho sem cadastrar uma letra nova.

O vídeo quadrado reúne capa, título, artista, versos e som em um arquivo só. Ele usa o arquivo já aberto no player ou lê a faixa local. A gravação ocorre no aparelho, em tempo real, e pode ser cancelada. Não exige conta, servidor ou acesso à biblioteca de quem recebe. `js/trecho.js` está na lista de arquivos para abrir sem internet. O formato de saída depende do navegador. Os APKs 2.0 e 2.1, cuja ponte só salva texto, recebem uma página local para abrir e salvar o trecho pelo navegador. O APK não mudou.

### Restauração

A segunda conferência da versão 1.9.3 confirmou que restaurar o backup antes de adicionar as músicas deixa de fora curtidas e contagens. O manual agora orienta a adicionar os áudios no destino primeiro. A lógica de restauração, identificação das faixas, sincronização e atualização permaneceu igual.

### Como foi conferido

- Passaram as 1.075 verificações sem navegador e as 42 etapas de `tests/verso.mjs`. A conferência das duas interfaces em 13 tamanhos inclui o verso único, a letra inteira, o foco, o toque e os controles. As cinco etapas de trechos cobrem cartão, vídeo, cancelamento, troca de música, salvamento, ausência de letra e página do Android.
- Passaram Fluxo (31), letras (26), navegação (17), situações de tela, volume e abertura (50) e atualização (5). No teste de ponta a ponta, passaram 106 de 107 etapas.
- Com um MP3 fictício dos testes, o corte de 0,5 a 6 segundos produziu um WebM de 1080 × 1080 com vídeo VP8, áudio Opus audível pela medição de nível e mudança de verso conferida nos quadros. O tempo do player ficou no lugar. As capturas incluíram tema claro e escuro, computador e celular, em pé e deitado.

### Limites da conferência

O Chromium gerenciado aqui bloqueou a abertura em `file://` com `ERR_BLOCKED_BY_ADMINISTRATOR`, inclusive na versão de partida. O trecho da mesma etapa que abre dentro de uma página passou isoladamente. O seletor de compartilhamento e a ponte Android foram simulados. Faltam a entrega para outros aplicativos em telefone físico, a gravação em MP4, o APK real, o iPhone, Safari e Firefox.

## Versão 1.9.5

### O vídeo começa pela escolha dos versos

A pessoa pediu que os versos escolhidos determinassem o vídeo compartilhado. Na 1.9.4, ao abrir **Vídeo com áudio** com a letra sincronizada, a lista sumia e a pessoa podia mudar os tempos sem perceber que outros versos entrariam no vídeo.

Agora a lista fica nas duas abas. A seleção de até cinco versos seguidos vale para o cartão e para o vídeo. A Trilha recorta o áudio do começo do primeiro verso até a marca que vem depois do último, inclusive quando ela indica uma pausa. Se não houver outra marca, o trecho vai até o fim da música. O vídeo mostra só os versos marcados, um de cada vez. Mudar a escolha descarta a gravação anterior.

Mantivemos o limite de 30 segundos. Se o conjunto passar disso, a janela pede menos versos. Se um único verso for longo demais, a janela avisa que entram os primeiros 30 segundos. Só as músicas sem letra sincronizada têm controles manuais de início e fim.

### Como foi conferido

- Passaram as 1.075 verificações sem navegador e as 43 etapas de `tests/verso.mjs`, incluindo seis de compartilhamento. Os testes novos falhavam na 1.9.4. A seleção de 8,250 a 11,200 segundos entregou ao nó de áudio o início de 8,250 e a duração de 2,950 segundos. Também foram conferidos um verso com menos de um segundo, uma pausa, o fim da música e o limite de duração.
- Com um MP3 de teste, a seleção de dois versos gerou um WebM de 1080 × 1080 com vídeo VP8 e som Opus. A conferência dos quadros mostrou os dois versos na ordem escolhida, sem o seguinte. No Chromium, o arquivo teve cerca de 5,44 segundos para uma seleção de 5,5 segundos.
- Também passaram as 26 etapas de letras, as 5 de atualização e as 39 de telas, contraste e uso na horizontal. A janela foi conferida em temas claro e escuro, com títulos e versos compridos e com seleção por toque em 320 × 568.

### Limites da conferência

O teste de envio simulou o seletor de compartilhamento e a ponte do Android. Faltam conferir o envio a outros aplicativos em aparelho físico, o APK real, a gravação em MP4 e o funcionamento no Safari e no Firefox. A precisão do corte depende das marcas da letra da gravação local.

## Versão 1.9.6

### O fim do canto no vídeo

A pessoa relatou que o vídeo terminava antes da última palavra. A versão anterior parava na marca da próxima linha da letra. Essa marca indica quando a linha entra e pode chegar antes do fim do canto. A gravação também podia perder parte do último pacote de áudio ao parar junto com a fonte.

Agora a Trilha deixa até meio segundo de margem. Em versos muito rápidos ela começa em zero, para evitar trazer o verso seguinte inteiro. Em **Final**, a pessoa pode ajustar a margem de zero a três segundos com **−** e **+**, em passos de 0,25 s. O ajuste respeita o limite de 30 segundos de áudio e o fim da música. A última legenda escolhida permanece na tela. Ajustar o final descarta a prévia anterior e mantém os versos selecionados.

A fonte de áudio para no tempo escolhido. Uma entrada silenciosa permanece ativa por mais 120 ms para o gravador terminar o último pacote. Só adiar a parada do gravador deixava o pacote incompleto no Chromium.

### Como foi conferido

- Os testes novos falharam na versão 1.9.5. Passaram as 1.075 verificações sem navegador e as 44 etapas de `tests/verso.mjs`, incluindo sete de compartilhamento. A conferência decodifica o áudio do vídeo enviado ao seletor simulado e mede a duração. Também cobre passagens rápidas, limite de tempo, último verso, teclado, toque e troca de aba.
- O mesmo MP3 de teste usado na versão anterior permitiu medir o som gravado acima de −40 dB. Para 5,5 s de recorte, o WebM da versão anterior tinha cerca de 5,453 s de sinal. Na 1.9.6, com margens de 0, 0,5 e 1,25 s, os três vídeos tiveram cerca de 5,502, 6,000 e 6,750 s de sinal. Mesmo no mais longo, só os dois versos escolhidos apareceram.
- Também passaram as 26 etapas de letras, as 5 de atualização e as 39 de telas, contraste e uso na horizontal. A janela foi conferida em sete tamanhos, incluindo 320 × 568 e 760 × 340, com temas claro e escuro e textos longos.

### Limites da conferência

Os arquivos eram de teste. A posição real da voz depende da gravação e da letra disponíveis no aparelho. A margem pode incluir o começo do próximo verso no áudio. A prévia permite reduzir a margem e gerar de novo. O teste de arquivo usou WebM com VP8 e Opus no Chromium. Faltam o envio em telefone físico e a gravação em MP4, Safari e Firefox.

## Versão 1.9.7

### Capa maior com a barra mais próxima do verso

A aba **Capa** mostrava só o verso atual, mas o espaço para a letra ainda crescia como quando apareciam várias linhas seguintes. A pessoa pediu um meio-termo entre aumentar a capa e centralizar o conjunto. No computador, parte do espaço vira capa e o restante se divide entre as margens de cima e de baixo. A barra fica próxima ao verso e os controles permanecem na parte de baixo.

A reserva para a letra considera a área de toque da barra. O verso longo pode ocupar mais de uma linha sem empurrar os controles. A fila e os detalhes abrem ao lado quando há largura para isso. O celular em pé continua usando a largura disponível para a capa.

### Baixar o vídeo ao compartilhar

A pessoa queria ter acesso ao vídeo depois de enviá-lo. Até a 1.9.6, fechar a prévia liberava o arquivo temporário usado para compartilhar. A Trilha não apagava o que já tinha sido baixado. Não é possível saber, por um aviso do aplicativo de destino, o que aconteceu com a cópia dele.

Depois de experimentar a seleção dos versos, a pessoa quer baixar apenas quando tocar em **Compartilhar**. Por isso **Gerar vídeo** prepara a prévia em memória. O primeiro toque em **Compartilhar** solicita o download e abre o seletor de aplicativos com o mesmo vídeo. Se a pessoa cancelar o seletor, o pedido de download continua. Reenviar a mesma prévia aberta evita downloads automáticos repetidos. **Baixar vídeo** continua disponível para salvar sem enviar ou tentar outra vez.

**Meus vídeos** abre pelo menu da música e por Ajustes. Cada vídeo compartilhado ou baixado ganha uma cópia neste aparelho, se houver espaço. A lista carrega só os dados de apresentação. Abrir um trecho permite ver, baixar ou enviar o arquivo, mesmo sem a música original. A lixeira pede confirmação e remove só a cópia local da Trilha. Os vídeos ficam fora do backup e da sincronização. Apagar os dados do site pode removê-los. A atualização não recupera prévias antigas já fechadas.

### Projeto completo para colaborar

Toda entrega inclui o ZIP com a documentação completa e o código editável, inclusive quando publicada diretamente no GitHub. O guia explica como outra IA pode trabalhar nos arquivos ou no repositório. A ferramenta de empacotar verifica se os documentos principais e os scripts carregados pelo app estão presentes.

### Como foi conferido

- Passaram as 1.075 verificações sem navegador e 165 etapas no Chromium, incluindo 47 de versos, 39 de telas, contraste e uso na horizontal, 31 de Fluxo, 26 de letras, 17 de navegação e 5 de atualização.
- No teste de 1366 × 970, a capa passou de 445 para 514 px de lado. Para um verso curto, a distância até o centro da barra caiu de 201 para 64 px. As margens entre as abas e a capa e entre o botão de tocar e a base ficaram em 52 e 60 px. Além do teste com versos curtos e longos, os painéis de fila e detalhes foram medidos em seis janelas de 1000 a 1920 px de largura.
- Os nove testes de trechos cobrem o download no primeiro toque, o reenvio sem duplicação e a falta de espaço simulada. Em uma biblioteca de teste, o arquivo baixado foi idêntico ao enviado para o seletor simulado e ao baixado de novo depois de recarregar e limpar a biblioteca. Cancelar a exclusão manteve o vídeo. Confirmar removeu os dois registros.
- Uma conferência separada com MP3 de teste e o seletor simulado cancelado produziu um download WebM. A lista e o vídeo guardado foram conferidos com títulos longos em 320 × 568, 390 × 844, 844 × 390 e 1280 × 800, incluindo os temas claro e escuro.
- Na cópia de teste sem `docs/DESIGN.md`, o empacotador avisou qual documento faltava. No pacote completo, o conteúdo de cada arquivo foi comparado com a versão entregue.

### Limites da conferência

O navegador pode pedir confirmação ou bloquear um download sem avisar a página. O teste simulou o seletor de aplicativos e a ponte dos APKs. Faltam o envio pelo WhatsApp em telefone físico, o download nos APKs reais, a gravação em MP4 e os testes em Safari e Firefox.

## Versão 1.9.8 e APK 2.2

### Continuar recebendo músicas ao trocar de app

No Android, a pessoa percebia que a transferência parava ao abrir outro aplicativo. A versão anterior só anunciava a presença a cada dois minutos e tentava a reconexão automática com a página visível. Além disso, o serviço do APK cuidava da reprodução e podia não existir com o player pausado.

A página continua anunciando e tentando a conexão enquanto o sistema permitir, mesmo oculta. Reage à recuperação da rede, à volta da página e à saída da suspensão. A solicitação de armazenamento persistente não atrasa a primeira música. O plano marca o que ainda precisa ser comparado na próxima abertura. Cada música já salva fica na biblioteca e um arquivo incompleto é pedido de novo.

O APK 2.2 acompanha as transferências por um serviço Android de tipo `dataSync` separado da reprodução. A ponte só recebe um indicador de atividade. Nenhum título de música vai no aviso. A tela só é mantida acesa com a Trilha visível. O processador pode continuar ativo ao trocar de aplicativo. Concluir, tocar em **Parar** ou sair da última transferência encerra a proteção. Uma queda durante o recebimento dá até um minuto para reconectar. Sem renovação, o serviço tem prazo de dois minutos para sair.

### Instalar também no tablet

A assinatura original não estava disponível. Para preservar as instalações existentes, a edição entregue usa outro identificador, atalhos próprios, o nome **Trilha 2.2** e uma chave independente. Instalar lado a lado não transfere os dados. Cada aparelho deve ler um novo código pelo app. O modo de compilação e o teste manual estão em `android/LEIA-ME.md`.

### Como foi conferido

- Dez grupos de testes de Node passaram, incluindo as 134 verificações da sincronização. O teste de atualização do site passou nas cinco etapas.
- Dois contextos do Chromium, relay local e canal de dados simulado pelo Playwright. A página perdeu a conexão depois de começar a receber, continuou oculta e terminou com as 21 músicas de teste, sem duplicação. A solicitação de armazenamento não respondeu de propósito. A presença continuou sendo anunciada. Em outra rodada, **Parar** durante a reconexão encerrou a proteção e impediu uma nova tentativa. Para repetir, use `FIXTURES=/tmp/trilha-fixtures node tests/envio.mjs segundo-plano` com as amostras de teste.
- Com o canal simulado, passaram também as verificações de envio, dos pares em janelas duplicadas e da ponte com o Android. Com WebRTC real, o Chromium deste ambiente não obteve candidatos para a conexão direta. A limitação também apareceu na versão anterior. A simulação não comprova a passagem pelo Wi-Fi real.
- Os dois módulos compilaram em release. Passaram 88 testes do player nas APIs 26, 29, 34 e 36 e nove do app que abre o Chrome. Foram conferidos os nomes das classes no R8, os três atalhos do pacote independente, a versão mínima 26, o alinhamento e as assinaturas v2 e v3 do instalador.
- Ainda falta conferir em aparelho físico a transferência com outro aplicativo na frente, o bloqueio de tela e as políticas de bateria do fabricante. O serviço depende de o WebView continuar vivo e o Android pode limitar a duração ou negar o início em segundo plano. Comece a receber com a Trilha aberta.

## Versão 1.9.9

O pedido, de 24 de dezembro de 2026: "eu fiz algumas atualizações, verifique o estado atual do app e resolva o seguinte problema:". Junto veio a tela do computador em Ajustes → Seus aparelhos. O celular aparecia "Aberto agora · sincronizado hoje às 20:20" e, logo embaixo, "não respondeu pelo Wi-Fi", com uma lista de causas da rede. O único botão era "Copiar detalhes".

### O estado do app

Leitura de tudo o que entrou entre a 1.9.4 e a 1.9.8, feito com outra IA (o verso sozinho perto da capa, os cartões e vídeos de trechos, "Meus vídeos", receber músicas em segundo plano e o APK 2.2): o código do site, o do app para Android e os documentos. Nenhum defeito encontrado.

Um efeito da 1.9.8 pesava neste problema: desde ela, o celular continua avisando que está ali com a Trilha fora da tela. O computador dizia "Aberto agora" e culpava o Wi-Fi por uma conexão que o Android podia estar segurando.

### Por que a conexão falhava

O navegador do computador esconde o endereço dele na rede atrás de um nome, e só o mostra a um site com a permissão da câmera ou do microfone. Naquele computador não havia o que permitir na tela. A conexão dependia então de um caminho só: o computador alcançar o celular. Esse caminho começa com uma pergunta que vai para a rede inteira, e o Wi-Fi às vezes deixa de entregar ao celular o que é para todos. É a leitura que explica melhor uma conexão que ora abre, ora não, sem nada mudar no app (`docs/ARQUITETURA.md`, 16.14). Ela foi reproduzida no laboratório, com a mesma tela da pessoa. Na rede dela, ninguém mediu.

### O que mudou

- **O celular procura o computador na rede de casa.** O nome esconde o endereço, mas não a porta, e o celular sabe em que rede está. Ele tenta essa porta em cada endereço dela, e só o computador certo responde: a senha da conexão veio no convite cifrado. Ninguém precisa permitir nada nem tocar em nada. A procura leva até uns 20 segundos, não sai da rede de casa e não acontece com os dois em lugares diferentes. Qualquer aparelho procura o outro, contanto que o navegador dele diga em que rede ele está. Nas redes mesh da Deco e da eero, que juntam quatro partes, cada tentativa procura numa.
- **A tentativa seguinte começa pelo último endereço que deu certo**, guardado só no aparelho.
- **O celular avisa quando a Trilha dele sai da tela.** O computador passa a dizer "Aberto em segundo plano" e, numa falha, pede para abrir a Trilha lá.
- **Dois roteadores em casa** ganharam uma mensagem própria. Antes, ficavam no meio das causas possíveis.
- **O aviso ficou curto, e os passos foram para "O que fazer".** É uma janela com até cinco passos, só os que valem para aquele par. O último é o cabo USB, que não depende do roteador.
- **O cabo USB com o celular no 4G** passou a trazer as músicas. Antes, elas esperavam um Wi-Fi mesmo com os dois ligados pelo cabo.
- **"Copiar detalhes"** conta também se o aparelho tem câmera e microfone, se a Trilha do outro está na tela, se os dois estão na mesma rede de casa e quantos endereços foram procurados.
- **"Como foi a última conexão que abriu"**, nos mesmos detalhes, ficava em branco quando ela terminava em menos de um segundo.

### Decisões

- **Procurar, em vez de pedir mais uma permissão.** A câmera resolvia, mas o aviso não servia a um computador sem câmera nem microfone, nem a quem já tinha negado.
- **Nenhum servidor no caminho das músicas.** Um repasse pela internet (TURN) atravessaria qualquer rede, mas levaria gigabytes por um servidor de terceiros. Os públicos não são para isso, e um da própria pessoa pede conta e configuração.
- **Um endereço de cada vez, no ritmo do navegador:** 16 por segundo. Mais que isso ele não faz.
- **Procurar só quando pode adiantar:** nas três primeiras tentativas depois de um sucesso e, daí em diante, uma em cada cinco.

### Como foi conferido

- **No laboratório de rede** (`tests/rede.mjs`), que ganhou quatro cenários e agora tem 11, nas duas ordens. No cenário que imita o caso da pessoa, a 1.9.8 mostrou a mesma tela, e nenhuma música passou. A 1.9.9 trouxe as 21 músicas em 5 segundos. No pior caso, com o computador no endereço de número 250, levou 20 segundos.
- **Nas telas** (`tests/conexao.mjs`, novo, 9 etapas): os textos, os botões e os passos num computador sem câmera nem microfone, num com a câmera negada e num celular.
- **A bateria inteira**, com as 27 suítes. Com três rodando ao mesmo tempo, uma etapa do `verso` e uma do `fluxo` passaram do tempo; repetidas sozinhas, as duas suítes passaram inteiras. O ajuste das redes mesh entrou depois dela. Por isso foram repetidas as suítes que passam pela sincronização (`sync.test`, `conexao`, `aparelhos` nas duas ordens, `envio`, `duas-copias`, `atualizacao` e `nativo`) e seis cenários do laboratório, também nas duas ordens. Todos passaram.
- **O que não foi testado:** um celular, um Windows e um roteador de verdade. Se o Wi-Fi separa os aparelhos de propósito (rede de convidados, "isolamento de clientes"), a procura não atravessa. Nesse caso, valem os passos de "O que fazer".
- **Depois do lançamento,** ainda em 25 de dezembro de 2026, a pessoa confirmou: com os dois aparelhos atualizados, as músicas já passam do computador para o celular dela. Não se sabe por qual dos caminhos a conexão abriu.

## Versão 1.9.10

O pedido, de 25 de dezembro de 2026, veio em quatro mensagens. A primeira trouxe uma foto do Fluxo no computador, com a área vazia marcada: "percebi que no modo fluxo, tanto do pc quanto do celular existem possíveis vácuos entre a letra e a parte de baixo, veja se é possível diminuir esse espaço vago, sem causar outros problemas". Depois: "mesmo no pc no modo normal eu vi que tem um vácuo também, faça uma análise mais completa desses vazios"; "não tire os espaços se eles forem necessários para versos maiores"; e "o botão de compartilhar trecho não deve ficar nos "3 pontinhos" e sim destacado".

### O que foi encontrado

O lugar do verso tem altura fixa, para a capa e os botões não saírem do lugar de um verso para outro. O verso começava no alto desse lugar, e o que ele não usava virava um vão antes da barra. Em pixels, o espaço em cima e embaixo de um verso de uma linha:

| Janela | Fluxo, antes | Fluxo, agora | Clássica, antes | Clássica, agora |
| --- | --- | --- | --- | --- |
| Computador, 1247 × 872 (como na foto) | 18 e 111 | 41 e 33 | 12 e 65 | 32 e 41 |
| Computador, 1360 × 720 | 19 e 88 | 37 e 28 | 12 e 68 | 34 e 43 |
| Computador, 1920 × 1080 | 19 e 131 | 43 e 35 | 12 e 66 | 33 e 42 |
| Monitor em pé, 1080 × 1920 | 18 e 961 | 41 e 34 | 12 e 750 | 37 e 46 |
| Celular, 412 × 915 | 16 e 152 | 47 e 39 | 12 e 192 | 60 e 67 |
| Celular, 390 × 844 | 16 e 98 | 47 e 39 | 12 e 145 | 51 e 58 |
| Celular, 360 × 740 | 16 e 109 | 46 e 38 | 12 e 79 | 39 e 45 |

A análise das duas interfaces achou outros vazios:

- **O maior ficava no fim da letra inteira.** Eram de 205 a 409 px em branco entre o último verso e a barra, para ele poder chegar ao alto da caixa. No começo, eram de 77 a 92 px entre o artista e o primeiro verso.
- **No Fluxo de um celular alto,** a aba Buscar encolhia a capa em 54 px com o rio baixo.
- **Na Clássica,** a barra descia 4 px nas músicas com a etiqueta da qualidade.

Olhado e deixado como estava: os lados da coluna no computador, porque a letra fica embaixo da capa, e nunca ao lado; as margens de cima e de baixo escolhidas na 1.9.7; o lugar do verso nas músicas sem letra, que mantém a capa parada; as telas vazias e o fim das listas curtas.

### O que mudou

- **O verso curto fica no meio do lugar dele**, com quase o mesmo espaço em cima e embaixo.
- **O lugar passou a ser do tamanho dos versos de verdade:** duas linhas no computador e três no celular, com a letra no tamanho cheio.
- **O que nenhum verso usa saiu de baixo da letra.** No Fluxo, foi para a capa, que cresceu (de 368 para 424 px numa janela como a da foto). Na Clássica, ela já usava a altura toda, então o tamanho ficou. O que sobra num celular alto se divide entre as partes da tela, e, num monitor em pé, entre as margens de cima e de baixo.
- **A letra inteira começa logo embaixo do nome e termina logo acima da barra.** O degradê de cada ponta tem o tamanho do que está escondido daquele lado. Nos últimos versos, a letra para, e a marca desce.
- **No Fluxo, um título comprido diminui até caber numa linha** quando há letra. Só com 17 px ele passa a ter duas, na mesma altura.
- **Na busca do Fluxo,** tocar no campo com o rio baixo abre a lista, como a aba já fazia: o teclado do celular cobriria os resultados.
- **Compartilhar trecho saiu do ⋯.** É um botão na cor de destaque: no alto à direita em "Tocando agora" e ao lado de "Letra" no Fluxo. No computador, com o nome por extenso; no celular, só o símbolo. **Meus vídeos** continua no ⋯ e em Ajustes.
- **No alto de "Tocando agora", no celular,** o nome de onde vem a música foi para o lado da seta, como no computador, para dar lugar ao botão. Com o celular deitado e a janela estreita (menos de 620 px), as abas também ficam ali, para não encostar nos botões da direita.
- **O que volta de um backup vale nos outros aparelhos.** Se a última mudança de uma curtida ou de uma playlist tivesse vindo de um aparelho com o relógio adiantado, a sincronização ficava com ela e desfazia o que o backup trouxe. Agora, o que volta é sempre o mais novo. Quem mostrou foi um teste antigo, que falhou uma vez por um empate de milissegundo.

### Decisões

- **O espaço dos versos compridos ficou.** Para saber quanto ele precisa ter, foram medidos 3.323 versos de 59 músicas conhecidas, só em números: metade tem até 32 letras; 90%, até 51; 99%, até 69. Na Clássica do computador, de 16% a 24% ocupam duas linhas; no celular, mais de 40% ocupam duas, e até 3%, três. Com o lugar novo, esses versos aparecem inteiros e do tamanho cheio (100% no Fluxo, de 99,9% a 100% na Clássica).
- **Centralizar, em vez de aproximar a barra do verso.** Uma barra que sobe com o verso curto desceria com o comprido, e os botões andariam a cada verso.
- **O botão de compartilhar é o único colorido entre os do alto.** É o que "destacado" pede, e ele não tira espaço da capa, do nome nem do verso.

### O preço

- **Letra com a tradução junto** (dois idiomas no mesmo verso): continua sempre inteira, mas num celular pequeno às vezes fica um pouco menor. No Fluxo de 360 × 740, 69% desses versos cabem no tamanho cheio, contra 97% antes, e o menor fica com 15,6 px.
- **A capa do Fluxo ficou um pouco menor em 64 das 387 janelas medidas,** de 2 a 13 px: quase todas com 412 px de largura ou mais e menos de 900 px de altura (celulares largos e não muito altos, tablets em janela dividida). O lugar para três linhas de verso, ali, custa mais que o vão que saiu. Em 301 ela cresceu, e em 22 ficou igual.

### Como foi conferido

- **387 janelas no Fluxo e 399 na Clássica,** de celulares pequenos a monitores em pé: nada sobreposto nem cortado no Fluxo (a 1.9.9 tinha 84 casos) e nenhum problema novo na Clássica. A capa e os botões ficam no mesmo lugar em todas as músicas.
- **Testes novos.** `verso.mjs` ganhou o grupo `vazios`, com dois lados: aponta um vão em volta da letra e também um lugar pequeno demais para o verso comprido. Na 1.9.9, ele falha em 6 das 8 etapas; numa cópia com o lugar reduzido de propósito, falha na do verso comprido. Há também uma etapa para o botão de compartilhar, nas duas interfaces, no celular e no computador. `fluxo.mjs` confere a capa em mais um estado, a busca com o rio baixo.
- **A bateria inteira,** com as 27 suítes. 26 passaram, e a outra (`situacoes`) apontou o empate do backup contado acima. Com a correção, passaram ela e as que usam o backup. O teste agora simula o relógio adiantado, e o código anterior falha nele.
- **O que não foi testado:** um celular e um Windows de verdade. As telas foram vistas num computador e em celulares emulados.

## Versão 1.9.11

O pedido, de 25 de dezembro de 2026: "procure por bugs e melhorias no app como um todo, principalmente melhorias no modo fluxo e na equalização". Com o trabalho em andamento, vieram outros quatro, sobre o aleatório: "O modo de reprodução aleatório tinha alguns problemas, verifique ele também"; "O aleatório não pode repetir músicas até finalizar, e quando finalizar parar de tocar"; "Procure como funciona o aleatório do spotify para ter uma base melhor"; e "Antes de tomar uma decisão final do shuffle random me avise". Esta versão traz o aleatório, "A seguir", o Fluxo e os defeitos achados no resto do app. As melhorias do equalizador vêm na seguinte.

### O que foi encontrado

**No aleatório:**

- **Ligado no meio da lista, ele repetia.** Tudo voltava para o sorteio: com 15 de 30 músicas já ouvidas, em média 5 das 10 seguintes já tinham tocado.
- **Escolher uma música na mesma lista** também recomeçava o sorteio, com as que já tinham tocado.
- **"Anterior", depois de ligar, não ia a lugar nenhum;** e, depois de pular em "A seguir", ia para uma música que não tinha tocado.
- **No fim da lista, parava com a mesma ordem pronta,** em vez de outra.
- **Uma música duas vezes na playlist,** ou também na fila, tocava duas vezes.

**No Fluxo:**

- **A onda da música demorava e se perdia.** Cada uma levava de 1 a 2 s para aparecer, todas as vezes, porque o arquivo era decodificado de novo, também com a tela apagada.
- **Um segundo dedo na onda** pulava a música, e um toque na capa sem nada tocando escondia os botões.
- **"A seguir" não se arrumava.** O × da fila não aparecia no celular, e "Tocar", no ⋯ de uma música, trocava a lista inteira por ela.
- **O nome da curva** do equalizador ficava cortado no celular.

**No resto do app:**

- **O ▶ do que já estava tocando recomeçava,** em vez de pausar.
- **Mudar a playlist que está tocando** não mudava o que vinha a seguir.
- **A busca não encontrava playlists.**
- **"Limpar fila" não tinha volta.**
- **O foco do teclado** caía para fora da tela de montar playlists e da fila depois de tirar uma música, e a tela cheia o tirava de uma janela que acabara de abrir.
- **Dezenas de "próxima" seguidas nas músicas de exemplo** derrubavam a página por falta de memória: cada uma compõe o áudio na hora.

### O que mudou

- **O aleatório,** com as regras da pessoa (abaixo).
- **"A seguir" se arruma** nas duas interfaces: arrastar com o mouse ou pela alça ≡ com o dedo, tirar uma, Alt + ↑ ↓ e Delete no teclado, e "Limpar fila" com "Desfazer" (`js/ordem.js`).
- **A onda fica guardada no aparelho,** e a da próxima música já vem pronta. Com MP3 de 3min30s num computador: de 1 a 2 s na primeira vez de cada uma, 0,02 s na próxima já preparada e 0,06 s numa que já tinha sido vista, também depois de reabrir o app.
- **O ▶ do que está tocando é ⏸** em todas as telas e no rio.
- **A playlist que toca acompanha as mudanças nela.** Ao desfazer, a música volta ao lugar de antes.
- **A busca encontra playlists,** na Clássica e no Fluxo.

### Decisões

O aleatório foi decidido pela pessoa, entre opções explicadas antes. Para isso, foi visto como o Spotify faz. Hoje, o padrão dele sorteia várias ordens e fica com a que deixa mais para o fim o que tocou há pouco; quem quiser, escolhe o sorteio puro ([Spotify Engineering, 2025](https://engineering.atspotify.com/2025/11/shuffle-making-random-feel-more-human), [ajuda do Spotify](https://support.spotify.com/us/article/shuffle-play/)). Em 2014, ele também espalhava as músicas do mesmo artista ([Spotify Engineering, 2014](https://engineering.atspotify.com/2014/02/how-to-shuffle-songs)). Dessas páginas, só foi lido o que a busca mostra.

- **Um sorteio puro.** A pessoa preferiu esse. O custo foi dito antes: com 30 músicas de 4 artistas, 71% das ordens têm três ou mais seguidas do mesmo artista.
- **Cada música uma vez só, e no fim para.** "O aleatório não pode repetir músicas até finalizar, e quando finalizar parar de tocar."
- **Com "Repetir tudo", recomeça noutra ordem.**
- **Escolher uma música da playlist não recomeça o sorteio:** "A escolhida toca na hora. As que já tocaram não voltam, e as que faltavam ainda vão tocar."
- **Cópias da mesma música em arquivos diferentes** contam como músicas diferentes. Não foi perguntado; é como o resto do app as trata.

### O preço

- **A onda guardada** ocupa uns 500 bytes por música.
- **A onda da próxima** usa o processador uma vez por música, com o Fluxo aberto e a tela acesa.

### Como foi conferido

- **Testes novos.** `tests/ordem.mjs`, com 37 etapas: 4.000 mudanças ao acaso em "A seguir", comparadas com um modelo simples; o arrasto com o mouse e com o dedo; e as regras do aleatório, com 3.000 ações ao acaso sem nenhuma música repetida ou perdida e as 24 ordens possíveis de quatro músicas saindo com a mesma frequência. Na 1.9.10, passam 2 das 10 etapas do aleatório. `tests/fluxo.mjs` ganhou o grupo `onda` (na 1.9.10, nenhuma das 5 etapas passa) e os toques com dois dedos; `playlists.mjs`, o foco.
- **A bateria inteira,** com as 28 suítes. Vinte e cinco passaram de primeira. As outras três falharam por causa dos próprios testes: `situacoes` pedia quatro músicas de exemplo ao mesmo tempo (agora só duas são preparadas por vez); `ordem` contava como repetida uma música que a pessoa tinha posto na fila; e uma etapa de `verso`, que mede o tempo, falhou com três testes pesados juntos e passou sozinha. Corrigidos os dois primeiros, os três passam, e as 3.000 ações do aleatório também foram repetidas com 30 sorteios diferentes.
- **O que não foi testado:** um celular e um Windows de verdade. As telas foram vistas num computador e em celulares emulados.

## Versão 1.9.12

Os pedidos, de 25 de dezembro de 2026, com a versão seguinte já em andamento: "as vezes quando o app ta minimizado não tá passando de música na playlist" e, logo depois, "esse problema de não passar para a próxima música eu percebi no app de pc". É a função mais básica do app, então esta versão traz só isso. As músicas repetidas nos álbuns e as melhorias do equalizador vêm na seguinte.

### O que foi encontrado

**A troca comum funciona.** No Edge 159 de verdade (o de Linux), minimizado: 16 músicas seguidas na janela do app, com saída de som, e uma lista de músicas de 3min30s por 40 minutos, com o equalizador. No Chromium, também com o aleatório e com o Fluxo. Entre uma música e outra, de 5 a 11 ms de silêncio (uma vez, 34). As "guias em suspensão" do Edge também não são a causa: minimizado, o app só dorme parado, nunca entre duas músicas.

Depois, as situações ruins, uma a uma. **Quatro paravam a música, e quem voltava não achava nada na tela que explicasse:**

1. **Quatro ou mais arquivos seguidos que não abrem** (movidos, renomeados ou apagados numa pasta vinculada). A lista desistia depois da terceira falha.
2. **Uma música de uma pasta sem permissão no meio da lista.** Ela esperava por um clique num aviso que sumia em 6 s, com a janela minimizada.
3. **O fim do aleatório.** Desde a 1.9.11, cada música toca uma vez só, e as puladas contam. No fim, a primeira da volta seguinte ficava na tela, parada: igual a uma lista que não passou para a próxima.
4. **A saída de som que falha por um instante** (um fone que desliga, o Windows que troca de saída). Sem o equalizador, cada falha pulava uma música, e a lista acabava em segundos. Com ele, a música ficava congelada, com o botão dizendo que tocava, mesmo depois de a saída voltar.

**Outras três, mais raras, achadas no código:** um arquivo que nunca responde segurava a lista para sempre; um `play()` recusado pelo sistema se perdia sem aviso; e, no instante entre duas músicas, a Trilha respondia às outras cópias abertas que não estava tocando, e uma delas podia tomar a vez.

**No celular, outro defeito.** Em cada troca de música, o Chrome perde por um instante a sessão de mídia e tira a notificação. Com a tela apagada ele não pode pôr outra, e sem ela o Android 17 [não deixa o app tocar](https://developer.android.com/about/versions/17/changes/bg-audio). O app que toca a música ele mesmo (`android/player`) não tem esse defeito.

### O que mudou

- **O que não abre fica para trás,** sem limite e em silêncio, e um aviso só conta o que ficou e por quê.
- **A próxima música é aberta 30 s antes do fim da atual.** Se não abre, a Trilha já procura a seguinte.
- **A saída de som que falha** é religada na mesma música, do mesmo ponto, com e sem equalizador.
- **Uma vigia** confere, a cada 5 s, se era para haver som e não há.
- **Quando a música para, a tela diz por quê,** com o botão para seguir. O fim de uma lista também se explica: "Todas as músicas de “Nome” já tocaram.", com "Tocar de novo".
- **Os avisos esperam a pessoa voltar:** o tempo deles só conta com a janela à vista.
- **No Android,** um silêncio de verdade segura a notificação na passagem de uma música para outra (`js/emenda.js`).

O desenho está em `docs/ARQUITETURA.md`, 5.6.

### O que não está provado

Qual das quatro situações aconteceu no computador da pessoa não dá para saber daqui. O fim do aleatório é a que mais se parece com o relato, e tinha mudado naquele mesmo dia, na 1.9.11. Se acontecer de novo, o aviso na tela diz o motivo: é esse texto que interessa.

### O preço

- **O arquivo da próxima** fica aberto 15 s a mais do que antes.
- **No Android,** um segundo `<audio>` toca silêncio por uns 4 s em cada troca.

### Como foi conferido

- **Um teste novo, `tests/segundo-plano.mjs`,** com 19 etapas e a página escondida de verdade: o Playwright finge que toda página está à vista, então ele fala direto com o Chromium. Na 1.9.11, passa só uma.
- **No Edge de verdade,** com a janela minimizada, as mesmas situações, e a saída de som desligada por 10 s: a música volta sozinha do mesmo ponto, em 2 s com o equalizador e em 6 a 8 s sem ele.
- **A sessão de mídia,** num Chromium que se apresenta como Android e com a página escondida: na 1.9.11 ela some em cada troca; agora, em nenhuma.
- **A bateria inteira,** no código final: as 29 suítes passaram, em 6 min e meio.
- **O que não foi testado:** um Windows e um celular de verdade.

## Versão 1.9.13

Os pedidos, de 25 de dezembro de 2026: "procure por bugs e melhorias no app como um todo, principalmente melhorias no modo fluxo e na equalização" (o Fluxo saiu na 1.9.11); "Alguns álbuns estão com músicas duplicadas", com a foto de um álbum no celular em que cada faixa aparecia duas vezes; e, sobre o que fazer com elas, "dois arquivos iguais por mim pode apagar".

### Músicas repetidas

**A causa.** A Trilha reconhecia uma música pelo endereço do arquivo, e nunca como a mesma música em outro arquivo. Na 1.9.11, cada um destes caminhos dava um álbum em dobro: a pasta adicionada de novo depois de os arquivos mudarem de nome; dois arquivos por música na mesma pasta (MP3 e FLAC, ou uma cópia "(1)"); arquivos soltos adicionados outra vez; a pasta do artista e, depois, só a do álbum (dois álbuns de mesmo nome). E, só no celular, arquivos que mudaram de nome no computador enquanto os dois estavam desconectados. Qual deles aconteceu com a pessoa não dá para saber daqui; a correção vale para todos.

**O que a pessoa decidiu:**

- **Duas cópias idênticas:** uma sai sozinha, depois de os dois arquivos serem comparados do primeiro ao último byte.
- **A mesma música em arquivos diferentes:** nada é apagado sozinho. Aparece uma, a de melhor qualidade, e a outra fica guardada até a pessoa apagar, em Ajustes, "Músicas repetidas".
- **Uma pasta vinculada no computador:** a Trilha só lê, como sempre. Esconde a repetida e não apaga nada.

**O que mudou:**

- **Uma de cada nas telas.** Curtida, plays, letra escolhida, capa e lugar nas playlists passam para a que aparece. A que toca não para: o player troca o id, e o som continua.
- **Dois álbuns de mesmo nome** em pastas diferentes só viram um quando pelo menos metade das músicas do menor está nos dois e os anos não se contradizem. Duas coletâneas "Grandes Sucessos" continuam separadas.
- **"Separar",** para quando duas não forem a mesma música, e "Juntar de novo".
- **Quem adiciona de novo** um arquivo idêntico não gasta espaço: ele nem entra. A mensagem diz que a música já estava na biblioteca, ou que o arquivo novo é melhor.
- **Entre aparelhos,** os dois contam uns aos outros quais ids são da mesma música. Um arquivo que só mudou de nome no computador não é baixado de novo, e o que foi trocado por um melhor é buscado.

Tudo está em `js/repetidas.js` (as regras e a limpeza), `js/library.js` (`fold`, `pass`, `unite`) e `js/sync.js` (`filesOut`, `applyFiles`, `settle`). O desenho, em `docs/ARQUITETURA.md`, 4.4 e 16.15.

### Equalizador

- **Comparar:** "Com a curva" e "Sem a curva", na página, na janela de cada música e no editor. As duas tocam **no mesmo volume**, medido na própria música: sem isso, a mais alta das duas sempre pareceria a melhor. Antes, só havia a tecla E, que desliga tudo e muda o volume junto.
- **Uma curva para muitas músicas:** no ⋯ de um álbum, de uma playlist, de um gênero, das Curtidas ou das músicas marcadas. A janela diz o que já toca ali ("9 com rock, 3 sem curva") e deixa escolher só as que ainda não têm nenhuma. Tem "Desfazer".
- **Arrastar no desenho,** no editor: cada ponto é uma faixa.
- **Pedir curvas a uma IA:** a Trilha escreve o pedido, com a lista das músicas, o fone e o formato certo. A pessoa leva à IA que preferir e cola a resposta. Nada sai sozinho do aparelho, e a conversa em volta da resposta não atrapalha.
- **Um defeito nas regras:** uma música chamada "*" valia por todas do artista.

### Timer para parar de tocar

No ⋯ da música que toca: em 15, 30 ou 45 minutos, em 1 hora ou no fim da música. Enquanto conta, fica à vista na barra, em "Tocando agora" e no Fluxo. Pela hora, o som vai sumindo nos últimos 12 segundos, sem mexer no volume escolhido. Vale até fechar a Trilha.

### Outros defeitos corrigidos

- **O botão de um aviso** (que fica por cima das janelas) abria a outra tela **por baixo** da janela aberta, e o foco do teclado ia junto. Agora a janela fecha antes; com algo por salvar, ela pergunta e fica.
- **O ▶ demorava a virar ⏸:** esperava o aviso do `<audio>`, que leva alguns centésimos de segundo. Quem clicava duas vezes podia tocar em vez de pausar.
- **O botão direito na música da barra** abria o menu do navegador. Agora abre o da música.
- **Músicas adicionadas no meio de uma busca** de letras, fotos ou capas ficavam de fora, e só eram procuradas quando o app abria de novo. Agora, quando a busca termina, outra começa com o que chegou.
- **A busca de fotos e capas parava no primeiro soluço:** bastava uma resposta demorar mais de 10 segundos, com a internet ligada, e ela não voltava até o app abrir de novo. A tela ainda dizia "Sem internet". Agora diz que o Deezer não respondeu e tenta de novo em 2 minutos, como a busca de letras já fazia.
- **"Trocar foto…" e "Trocar capa…" no celular** abriam com o teclado por cima das imagens.
- **Montando uma playlist,** uma sugestão que saía da biblioteca deixava uma linha vazia no lugar.
- **O nome do artista na barra,** no computador, tinha 16 px de altura para acertar com o mouse. Tem 24, e nada mudou de lugar.

### O que não está provado

- **Qual dos caminhos** deixou o álbum da pessoa em dobro. Se sobrar algum depois desta versão, os detalhes da música (⋯, "Detalhes") dizem o arquivo e a pasta de cada uma: é isso que interessa.
- **As curvas que uma IA escreve** são sugestões de um texto, não medidas do fone. O pedido pede curvas suaves e mostra o resumo antes de aplicar.

### O preço

- **Juntar as repetidas** entra na conta de cada mudança da biblioteca. Com 20 mil músicas sem nenhuma repetida, não dá para medir a diferença. Com metade dos arquivos repetidos, são 200 ms em vez de 110.
- **A limpeza** lê inteiros os arquivos de mesmo tamanho que parecem a mesma música, uma vez só, com calma: espera a importação e o recebimento terminarem.
- **Comparar** acrescenta ao equalizador um analisador que só escuta. As músicas sem curva continuam saindo iguais, número por número.

### Como foi conferido

- **Testes novos:** `tests/repetidas.test.mjs` (114 verificações das regras), `tests/repetidas.mjs` (15 etapas na tela), 47 verificações a mais em `tests/sync.test.mjs`, `tests/timer.mjs` (10 etapas), 8 etapas em `tests/equalizador.mjs`, 26 verificações em `tests/curvas.test.mjs` e uma etapa em `tests/situacoes.mjs`. As das correções falham na versão anterior.
- **Dois aparelhos ao acaso,** sem navegador: arquivos que se repetem, mudam de nome, somem e voltam, com recados que se perdem. No começo, 14% das rodadas terminavam com uma diferença entre os dois; no fim, uma ou duas em mil, e todas esperadas, como a música que a pessoa apagou de propósito no celular.
- **O volume de comparar,** medido com a ponderação da norma BS.1770 em sons com curvas bem diferentes: a diferença ficou em até 0,2 dB, em 7 curvas e 4 sons.
- **O teste ao acaso** (`tests/estresse.mjs`) achou, antes da entrega, um texto novo do equalizador que passava da largura da tela com um nome enorme e o equalizador desligado. O teste das larguras olhava só com ele ligado e deixava passar texto cortado; agora confere os dois casos.
- **As telas novas** no claro e no escuro, no computador e em celulares de 360 e 320 px, e com um verificador de acessibilidade. Ele achou sete problemas nelas (valores apagados demais ao comparar, o nome do botão do timer, um texto que rolava e não recebia o foco do teclado), todos corrigidos.
- **A bateria inteira,** no código final: as 32 suítes passaram, em 7 minutos.
- **O que não foi testado:** um Windows e um celular de verdade.

## Versão 1.9.14

### Um toque na capa para ver menos detalhes

Na interface Clássica, a pessoa quis escolher o que ver em **Tocando agora**. Um toque na capa deixa só a imagem, o título, o artista, o verso que está sendo cantado, a barra de progresso e os botões Anterior, Tocar/Pausar e Próxima. Outro toque, Voltar ou Esc traz a tela completa. A visualização simples continua na próxima faixa. Fechar e reabrir a tela traz os detalhes de volta.

- A imagem virou um botão com nome acessível e estado `aria-pressed`. A visualização usa a própria aba Capa e os mesmos controles. A troca preserva a posição da música e a fila. O gesto de puxar para baixo continua fechando a tela.
- Tocar no verso abre a letra inteira. Quando faltam os tempos ou a letra, o espaço fica livre para manter os controles no lugar. Na passagem para um verso comprido, a animação de entrada podia cortar a última linha por um instante. Agora o texto só sobe quando cabe do começo ao fim do movimento.
- O título, o artista e o verso ficam centralizados. No celular deitado, a capa fica à esquerda e o verso continua embaixo da capa e do nome. O painel do Fluxo mantém os próprios gestos.

### Como foi conferido

As seis etapas novas de `node tests/verso.mjs simples` cobrem os dois toques, a barra e os três controles, as trocas de música, a falta de letra ou de tempos, o verso comprido, o teclado, Voltar e o gesto de fechar. As medidas vão do celular de 320 × 568 ao computador de 1360 × 820, incluindo tablet e celular deitado. As capturas no Chromium também cobrem os temas claro e escuro com título comprido.

O teste do menu do Fluxo às vezes parava antes de o menu abrir. O registro dos eventos mostrou que, logo depois do arrasto simulado com dois dedos, o Chromium podia registrar o toque seguinte sem gerar o clique. Aconteceu tanto na 1.9.13 quanto na 1.9.14. O teste agora separa os gestos por mais 350 ms. Continua verificando que o toque fora do menu só o fecha.

Passaram as 11 suítes de lógica e 205 etapas no Chromium, incluindo versos, letras, navegação, timer, atualização, Fluxo e os grupos de tela e de toque de `situacoes.mjs`. A mudança chega pelo site, sem trocar o APK. Não houve teste em celular ou tablet físico.

## Versão 1.9.15

### Fluxo com toca-discos

O pedido foi dar ao Fluxo uma identidade visual própria e facilitar o uso durante a reprodução. A experiência simples da Clássica continua como na 1.9.14.

No Fluxo, o vinil gira ao redor da capa, que fica na posição de leitura. A agulha acompanha a música, inclusive ao buscar um ponto na onda. A rotação pausa junto com a faixa e respeita a preferência de reduzir movimento. O fundo usa as cores do álbum e a tela mantém um verso por vez.

As capas laterais permitem voltar à faixa anterior ou tocar a próxima. Seguem a ordem real da fila, inclusive no aleatório e ao escolher **Tocar a seguir**. Arrastar o disco mostra o nome da faixa de destino antes de soltar. No celular deitado, as capas laterais saem para liberar espaço para os controles. Tocar no disco esconde os detalhes e outro toque os traz de volta.

### Quatro correções na biblioteca e na sincronização

A revisão da 1.9.13 apontou quatro problemas. Reproduzimos os quatro na 1.9.14 com bibliotecas de teste.

- Importar uma cópia permanente no aparelho que recebeu a faixa também registra a posse local quando o caminho, o tamanho e a data são os mesmos. Remover a música na origem preserva essa cópia e o acesso pela playlist.
- A limpeza automática protege versões locais diferentes, inclusive as marcadas como antigas em versões anteriores. Antes de remover uma cópia local idêntica, compara o conteúdo inteiro e garante que a cópia preservada registre a posse local.
- Quando as duas faixas têm artistas conhecidos, precisam ter pelo menos um intérprete em comum para serem agrupadas. Assim, o tamanho igual dos arquivos já não basta para misturar curtidas e playlists de artistas distintos.
- Quando o arquivo muda de nome ou pasta, a sincronização só reaproveita a cópia recebida pelo mesmo tamanho se também confirmar o conteúdo por SHA-256. A comparação usa a conexão direta e tem limite de 32 MiB por arquivo e 64 MiB por leitura do conjunto. Sem confirmação, a Trilha pode transferir a faixa de novo. A versão antiga fica disponível até a nova chegar.

Abra o app com internet nos dois aparelhos e confira a versão em **Ajustes → Sobre**. O APK continua o mesmo. Para proteger uma cópia importada pelo mesmo caminho antes desta versão, importe o original novamente no celular atualizado antes de removê-lo do computador. A atualização não recupera arquivos já apagados nem reconstitui curtidas e playlists que já tenham mudado de faixa.

### Verificação

Passaram as 11 suítes de lógica e 218 etapas no Chromium nos testes de Fluxo, repetidas, verso, timer, atualização, telas e gestos, envio e integração com Android. A reprodução dos quatro problemas passou nas seis verificações após as correções. As transferências usaram um canal simulado entre instâncias do app. Os testes de Android simularam a integração nativa. Ficam por conferir o Wi-Fi real e o uso em celular e tablet físicos.

## Versão 1.9.16

### Pulso no Fluxo

A pessoa pediu mais movimento e interesse visual ao ouvir música. O Pulso é a nova opção inicial do Fluxo. A capa aparece inteira, cercada por fios de luz nas cores do álbum. Os graves expandem o anel, os médios mudam as dobras e os agudos realçam o contorno e os pontos luminosos. A posição das dobras também varia conforme a faixa.

Tocar na capa abre o anel em ondas para os lados. O verso atual continua embaixo do título. Outro toque traz as prévias da fila de volta. O gesto lateral inclina a luz enquanto mostra a música de destino. A pausa congela a animação e buscar outro ponto na onda atualiza o desenho. O botão no alto à esquerda alterna entre **Pulso** e **Disco** sem reiniciar a faixa. A escolha fica guardada no aparelho. A Clássica continua com as duas visualizações da capa.

### Som e desempenho

O módulo `js/pulso.js` usa o mesmo áudio que o Fluxo já decodificava para a barra de progresso. A energia de cada região de frequência é calculada em janelas de 40 ms. Os dados ficam no aparelho junto com a onda, ocupando cerca de 13,5 kB adicionais para três minutos. Na primeira vez que uma música da versão anterior aparece, a onda antiga fica disponível enquanto a análise é completada.

A reprodução continua pelo mesmo caminho, sem microfone. As restrições de duração, tamanho e formato são as da onda. Sem dados das frequências, resta o movimento ambiente. O desenho usa o relógio do player, para com a tela oculta e respeita a preferência de reduzir movimento. Abrir a letra inteira ou a lista esconde o efeito.

### Verificação

Passaram as 11 suítes de lógica, com 56 verificações das contas do Fluxo, as 47 etapas do Fluxo no Chromium, as 45 dos grupos de tela e gestos, as 10 do timer, as 19 de segundo plano e as 5 de atualização. O teste da letra teve falhas intermitentes quando executado sob carga. Os grupos afetados passaram ao repetir. Foram conferidos os temas claro e escuro, a troca de estilo com a música tocando, a pausa, a busca, a preferência salva e o preenchimento dos níveis a partir de uma onda da 1.9.15.

A primeira rodada encontrou o timer encostando no botão de visual em janelas estreitas e o canvas passando das bordas. As larguras do cabeçalho e do desenho foram corrigidas. O teste do timer passou a cobrir também os pontos em que os nomes voltam a aparecer. No teste de segundo plano, o Chromium às vezes aceitava comandos antes de anunciar a primeira aba. O teste agora usa a mesma rotina de criar uma aba que já usava para as seguintes quando isso acontece.

A rodada ampla de referência, antes da alteração, teve limitações no acesso por `file://` e na simulação de conexão entre aparelhos. Os testes desta versão se concentraram no player. Não houve teste em celular ou tablet físico.

## Versão 1.9.17

### Movimento do Pulso

O pedido foi deixar a animação do Fluxo mais fluida e bonita. Na versão anterior, um intervalo fixo de 32 ms fazia o Pulso pular um quadro a cada dois numa tela de 60 Hz. A intensidade também mudava de velocidade na passagem entre as janelas do áudio.

Agora os fios formam uma fita contínua. Há reflexos que viajam pelas dobras no tema escuro, pontos que acompanham as curvas e uma passagem gradual entre as cores de duas capas. Tocar novamente durante a abertura das ondas inverte o movimento sem interrompê-lo. Ao soltar a capa depois de um arrasto, a luz desacelera até voltar à posição natural. A capa, o verso e os controles mantêm os mesmos lugares.

O Pulso pode aproveitar cada quadro oferecido pelo navegador. A intensidade interpola as três bandas do áudio com uma curva suave, inclusive nas extremidades da faixa. O cálculo da forma é compartilhado pelos fios e o canvas ocupa apenas a faixa que a máscara deixa visível. O áudio, os dados de análise já guardados e o visual Disco continuam como antes.

### Medições e testes

No Chromium a 60 Hz, foram contados os desenhos do canvas do Pulso durante 3,2 segundos por estado, com a mesma música de demonstração, a partir do mesmo ponto e com densidade de tela 2. Cada versão foi medida com a capa em destaque e depois de tocar nela para abrir as ondas.

| Tela simulada | Visual | 1.9.16 | 1.9.17 |
| --- | --- | ---: | ---: |
| Celular de 390 × 806 | Anel | 30 fps | 60 fps |
| Celular de 390 × 806 | Ondas | 30 fps | 60 fps |
| Tablet de 800 × 1280 | Anel | 30 fps | 60 fps |
| Tablet de 800 × 1280 | Ondas | 30 fps | 59,1 fps |

Os números medem a frequência de desenho na simulação. O desempenho em aparelhos físicos pode variar com o navegador, a tela e a economia de energia. A verificação visual incluiu os temas claro e escuro, a pausa, a troca de faixa e o movimento reduzido. Não houve medição em Android físico.

Passaram as 11 suítes de lógica, incluindo 65 verificações das contas do Fluxo. No Chromium passaram as 48 etapas de Fluxo, as 10 da letra no Fluxo e as 5 da atualização. Os testes novos cobrem continuidade entre janelas de áudio, duração da abertura em diferentes taxas de atualização, inversão do gesto, troca de tons e desenho em quadros consecutivos.

## Versão 1.9.18 e APK independente 2.3

**Pedidos**. “Eu não quero vinil, quero uma experiência de ouvir cd”. Antes, a pessoa relatou que “quando eu to escutando uma música e outro som entra, o app tem dificuldade de lidar com isso e de voltar para a música depois que o outro som para”.

**Fluxo**. A entrada passa a ser a coleção de caixas de CD. Álbuns e playlists abrem encartes com índice e uma página por letra. Folhear a coleção mantém o som atual. A caixa leva ao aparelho de CD, com reflexos no aro prateado, rótulo giratório, visor de faixa e pausa. A pessoa pode continuar usando o Pulso. O visor e o encarte respeitam a ordem original ao tocar no aleatório. A Clássica continua disponível.

**Som**. O APK 2.2 informava o estado ao sistema, mas faltava o caminho de volta para os avisos de foco. Uma pausa do elemento de áudio também podia apagar a intenção de continuar. Agora o APK 2.3 e a página distinguem atenuação, interrupção temporária e perda definitiva. A pausa da pessoa, o timer e a retirada do fone cancelam a retomada. A Trilha não força uma volta por tempo decorrido nem por reabrir a janela.

**Decisões**. A numeração do APK é independente da página. A versão 2.3 tem código 4 e usa o mesmo pacote e certificado da edição independente 2.2. A chave e os instaladores ficam fora do Git e dos ZIPs de código. Quem usa a versão anterior independente pode atualizar sem remover os dados.

**Verificação**. O Robolectric exercitou o módulo player nos níveis de API 26, 29, 34 e 36. O Chromium exercitou a ponte simulada, 15 etapas de interrupções com e sem equalizador, 19 de segundo plano, 7 da coleção de CDs e 48 do Fluxo. Foram verificados o toque, o teclado, o movimento reduzido e telas de celular, tablet e computador. O teste de ponta a ponta passou em 106 de 107 etapas. A política do Chromium do ambiente bloqueou a abertura de `file://` na etapa que também testaria o iframe. A verificação do iframe passou separadamente, com zero registros de service worker. A entrega HTTP local e as atualizações foram testadas à parte. Depois de ajustar os limites das capas laterais e a transição dos controles, as 30 etapas de tamanhos de tela passaram.

**Limites**. Falta confirmar em um aparelho físico a interação do Android System WebView com ligações, notificações, Bluetooth e aplicativos de vídeo. A retomada automática depende do sistema sinalizar que devolveu o áudio. Uma perda permanente exige novo comando de tocar.

## Versão 1.9.19

**Direção do Modo CD**

“Parece uma capa redonda girando, falta parecer um CD de verdade.” A pessoa também pediu para simplificar a navegação, trocar o nome Fluxo por Modo CD, tirar o Pulso e manter a experiência sempre o mais próxima possível da analógica. Essa preferência fica registrada nas instruções de colaboração e no guia de design.

**Coleção e Tocando**

Os dois botões substituem a alternância entre visuais. A escolha fica guardada. A capa abre o encarte e “Voltar às capas” fecha o encarte de qualquer página. Folhear não interrompe a música. Tocar na borda prateada ou puxá-la à direita coloca o CD no aparelho. “Ouvir CD” e “Ver CD” oferecem o mesmo caminho sem arrastar. O gesto curto volta à caixa. A tecla V e o botão de CD da Clássica abrem a interface.

**O aparelho**

A imagem quadrada continua na caixa. O disco tem superfície prateada, difração de luz, centro translúcido, eixo e impressão própria com o nome do álbum ou da playlist. A impressão acelera e freia com o mesmo relógio da onda. A rotação em câmera lenta permite acompanhar os detalhes. Reduzir movimento mantém o rótulo na posição de leitura. A bandeja, o visor de faixa e tempo e as teclas mantêm a posição quando o disco entra. A mudança é visual e de navegação. O áudio e os dois projetos Android permanecem iguais.

**Atualização e compatibilidade**

As chaves internas de interface continuam iguais. Quem usava o Pulso passa a Tocando. A barra de progresso conserva os 480 pontos da onda e lê os registros antigos sem recalcular a música. O processamento exclusivo de frequências e o canvas do Pulso saíram. Em uma atualização manual usando apenas o ZIP de diferenças, remova também o antigo arquivo `js/pulso.js`. O ZIP completo já traz a árvore atual e inclui o gerador opcional da superfície em `tools/cd.mjs`.

**Verificação**

Passaram as 11 suítes de Node, incluindo 52 verificações de cálculos do Modo CD. No Chromium passaram as 9 etapas da coleção, 43 do Modo CD, 30 de telas, 20 de versos nos grupos fluxo, vazios e tamanhos, 10 do temporizador, 26 de letras, 17 de navegação e 5 de atualização. Os testes incluem puxar a borda, cancelar, alternar sem reiniciar, respeitar movimento reduzido, migrar a preferência antiga e reutilizar a onda do arquivo.

O teste de ponta a ponta passou em 106 de 107 etapas. O Chromium deste ambiente bloqueia o acesso direto por arquivo local com ERR_BLOCKED_BY_ADMINISTRATOR. O trecho em iframe passou na verificação isolada. A interface foi conferida em telas simuladas de celular, tablet e computador. O comportamento em aparelhos físicos ainda precisa de confirmação.

## Versão 1.9.20

**Pedido**

“Esse cd girando lentamente não é realista e dá enjoo.” A pessoa pediu uma experiência mais realista. O Modo CD passa a representar a velocidade pelo aspecto da tinta e do eixo, mantendo a imagem estável durante a escuta.

**Aparelho**

Ao tocar, a impressão passa por um breve desfoque em arco e se funde em anéis. A cor e a densidade de cada anel vêm da impressão daquele álbum ou playlist. O eixo forma um aro e os reflexos do metal permanecem no lugar. Na pausa, o rótulo volta a ficar de pé. O título e o artista continuam abaixo do disco. Com movimento reduzido, o rótulo permanece legível o tempo todo.

A partida dura 260 ms e a parada dura 320 ms. Não há rotação de texto, oscilação dos reflexos, zoom de entrada ou pulsação do fundo. A troca de faixa pelo gesto sobre o CD e a retirada do disco da caixa continuam disponíveis. O áudio, a biblioteca e o APK permanecem iguais.

**Coleção e navegação**

O segundo pedido foi organizar os CDs por artista e facilitar o caminho entre a coleção e a reprodução. Em Álbuns, Ordenar oferece título, artista e ano, ano mais novo, adições recentes e mais tocados. Artistas permite folhear só os álbuns de um artista. O filtro fica visível até ser removido, até abrir outro artista na busca geral ou até sair do modo. Em Playlists a ordem pode seguir o nome, a alteração, a criação ou a quantidade de músicas presentes. Cada coleção guarda a própria ordem no aparelho.

Lista busca em todas as caixas disponíveis, incluindo as que ainda não aparecem na tela. Escolher uma caixa mantém a música. A miniatura do player abre Tocando e o Voltar retorna ao ponto de partida. Os atalhos Faixas e Letras ficam lado a lado no encarte. Capas volta direto à estante. A escolha da caixa e da página acompanha a pessoa ao trocar de faixa.

**Verificação**

O Chromium comparou capturas da área do CD acima do visor em 390 × 806, 800 × 1280 e 740 × 360. Em cada tamanho, duas capturas separadas por mais de um segundo foram idênticas enquanto o relógio do áudio avançava. Ao pausar de novo, a impressão voltou à imagem inicial. A comparação mede estabilidade visual em emulação. Não mede conforto individual nem substitui o uso em um aparelho físico.

O teste de coleção em Chromium cobre as ordens salvas, o filtro, a busca por artista e ano sem acentos, o retorno ao encarte e o acesso à última de 65 playlists. Uma playlist com duas músicas locais e outras 12 ausentes confirma que a contagem usa só arquivos presentes no aparelho. As verificações de posicionamento usam seis tamanhos de tela, de 320 × 568 a 1280 × 720, incluindo celular deitado e tablet. Não houve teste em Android físico.

## Versão 1.9.21

**Pedidos**

“Todos os CDs estão iguais.” A pessoa também observou que, durante a reprodução, o disco parecia parado. A versão anterior usava a mesma base prateada, uma impressão pequena e uma exposição que misturava toda a tinta de cada volta. O giro lento de uma versão anterior tinha causado enjoo.

**Uma estampa para cada edição**

A caixa e o aparelho usam a mesma impressão. Seis composições combinam desenhos, tipografia e tintas derivadas dos dados do disco e da cor da capa já presente no aparelho. Durante um álbum ou playlist, mudar de faixa conserva a edição. Uma playlist recebe uma estampa própria, inclusive ao reunir músicas de álbuns diferentes. Sem imagem ou com capa quase cinza, a Trilha calcula a paleta localmente. A impressão deixa aparecer o centro, a borda e o metal do CD.

**Giro**

A serigrafia gira de fato. A velocidade simula a leitura de um CD de áudio, por volta de 466 rpm no início e 201 rpm após 74 minutos. A Trilha usa a posição da música no disco para calcular a velocidade, mesmo no aleatório. A partida acelera até a velocidade de leitura. Na pausa, o giro continua no mesmo sentido e freia até o título ficar de pé.

A tinta em movimento tem um desfoque angular de 116° sobre a média da volta inteira. O desenho limita a variação de brilho e deixa os reflexos e o fundo imóveis. Uma vez preparadas as texturas, o player muda a rotação e a opacidade das camadas. O cálculo visual não muda a velocidade do áudio. A opção de reduzir movimento do aparelho mantém o rótulo nítido e parado. O motor também descansa quando o disco sai de vista.

**Verificação**

Os testes comparam as seis estampas de demonstração em repouso e em reprodução, além da continuidade entre caixa e aparelho. O teste do motor calcula partida, frenagem e retomada a 30, 60 e 120 quadros por segundo. No Chromium, o deslocamento angular medido no início da primeira faixa ficou entre 464 e 466 rpm em 390 × 806, 800 × 1280 e 740 × 360, com o relógio do áudio avançando e a luz fixa. Também foram verificados pausa, redução de movimento e retorno à coleção. As medidas são de telas simuladas. O desempenho e o conforto em um aparelho Android físico ainda precisam de avaliação.

## Versão 1.9.22

**Pedido**

A impressão genérica às vezes não tinha relação com o álbum. A pessoa pediu a aparência de um CD físico, com encaixe automático, sem a marca da Trilha e com uma opção de buscar a foto do disco em Ajustes, junto das outras buscas.

**Impressão e escolha da foto**

A caixa, a prévia e o aparelho passam a compartilhar a impressão preparada em `js/rotulo.js`. A escolha da pessoa tem prioridade, seguida da imagem da mídia gravada na música, da foto encontrada pela busca opcional e da composição feita com a capa. O leitor distingue a imagem da mídia, tipo 6, da capa frontal. Ao importar, a faixa guarda só a indicação de que há rótulo. Para músicas antigas ou recebidas sem indicação, a Trilha tenta a primeira faixa sem essa informação.

O enquadramento da capa compara os detalhes que continuam visíveis em torno do furo, dentro da borda e acima do título. Usa as cores da imagem. O ano e a quantidade de faixas ficam no aro superior. Em playlists, a arte reúne até quatro capas. Sem imagem, a impressão usa os dados do disco. O material prateado, os reflexos, o giro e a frenagem continuam. As exposições agora usam a impressão inteira, redimensionada para a textura de movimento.

O lápis da coleção atua sobre o CD selecionado. O menu em Tocando edita o que está no aparelho. É possível arrastar, usar as setas, ampliar, ocultar os textos, escolher uma imagem local e restaurar o ajuste automático. A capa da biblioteca fica intacta.

**Busca em Ajustes**

A chave em **Rótulos de CD** começa desligada. Quando ligada, a Trilha procura automaticamente por artista e álbum no MusicBrainz, começando pelo que toca. Verifica o formato CD, a edição oficial, os nomes, o ano e a quantidade de faixas. Pede ao Cover Art Archive fotos aprovadas da mídia. A busca não envia áudio, imagens locais, títulos de faixas nem letras. Desligar interrompe a busca. As fotos ficam no aparelho e voltam ao reativar. A foto pode ser de outra edição. Quando falta uma imagem adequada, o ajuste local continua disponível.

**Verificação**

Testes no Chromium com telas de celular, tablet e computador cobrem a arte na caixa e na bandeja, o furo livre, pausa e giro, teclado, cancelamento, restauração, preferência da busca, filtragem de resultados, uso sem nova consulta e interrupção de uma resposta em andamento. Um MP3 de teste com duas imagens verifica a separação da capa e do rótulo. A busca automática usa respostas simuladas nos testes. Em conferência separada, foram consultados os serviços públicos e reproduzidas no editor as respostas e a foto da edição japonesa de Abbey Road de 1983. Nenhum áudio externo foi usado.

Na suíte de ponta a ponta, 107 de 108 etapas passaram. A política do Chromium deste ambiente bloqueou a navegação direta para `file://`. A parte em iframe foi conferida separadamente. Não houve ensaio em Android físico. O APK 2.3 continua abrindo a versão publicada no site.

## Versão 1.9.23

**Pedido**

As capas e os títulos da faixa anterior e da próxima poluíam a tela Tocando do Modo CD. A pessoa pediu para retirar essas prévias.

**Mudança**

A área do disco mostra só o CD e o visor da faixa atual. Saíram os cartões laterais, suas áreas de toque e o aviso com o nome da outra faixa durante o arrasto. O tamanho do CD volta a depender das margens e da altura disponível. As caixas da Coleção e a fila A seguir continuam disponíveis.

O gesto consulta a fila para oferecer resistência quando não há destino. Ao soltar, confere novamente se há uma faixa na direção escolhida. A numeração do visor continua acompanhando a ordem do álbum ou da playlist. Os controles Anterior e Próxima, os atalhos e a preparação da onda da próxima música continuam funcionando.

**Verificação**

Com a segunda faixa de um álbum de três músicas, conferimos no Chromium o CD centralizado e a ausência de capas, títulos e botões laterais em 1798 × 1010, 800 × 1280 e 390 × 805. Os testes cobrem o arrasto com e sem destino, o título durante o gesto, a fila manual, os controles com toque e teclado e a volta do descanso. As telas de celular e tablet foram simuladas. O APK 2.3 recebe a atualização pelo site.

## Versão 1.9.24

**Pedido**

“veja as últimas atualizações feitas no aplicativo e veja como melhorar o modo cd e a pesquisa de rótulos de cd”, com uma captura de Ajustes → Rótulos de CD: a busca ligada e o aviso “Serviço ocupado. A Trilha tenta de novo mais tarde.”

**Por que a busca parava**

O MusicBrainz recusa a maior parte dos pedidos, de todo mundo, porque o servidor anda cheio. Não era a internet da pessoa nem um bloqueio. Medido em 27 de dezembro de 2026, passavam uns 15 de cada 100 pedidos como os da 1.9.23. Ela tentava cada busca duas vezes. Com qualquer falha, parava tudo, esperava 10 minutos e recomeçava do primeiro álbum, com a contagem no zero. Uma coleção de verdade nunca chegava ao fim. Uma foto que não vinha do Cover Art Archive também parava todos os outros álbuns.

**A busca nova** (`js/rotulo-web.js`)

- Insiste no mesmo pedido, um por vez e cada vez com mais calma. As recusas são avulsas: a próxima tentativa pode passar.
- Pergunta por até 8 álbuns de uma vez. Depois, pede todas as edições de um álbum numa lista só, que já diz quantas fotos cada uma tem: não perde pedidos com as que só têm a capa.
- Continua de onde parou. Um álbum que falha vai para o fim da fila sem segurar os outros. Se o Cover Art Archive não responde, os mesmos arquivos vêm direto do Internet Archive.
- Entende melhor os nomes: "(Deluxe Edition)", "[2011 Remaster]" e "Disc 2" saem da comparação, "Ao Vivo" e "Taylor's Version" ficam. Na dúvida entre dois álbuns parecidos, prefere nenhuma foto à foto errada.
- Em Ajustes, a linha embaixo da chave mostra quantos álbuns já foram vistos e quantos rótulos apareceram. Se a busca precisa parar, diz por quê, quantos faltam e que continua sozinha.
- O que a 1.9.23 tinha guardado é conferido: a foto boa fica, a do miolo do disco sai, e o que ela dizia não existir é procurado de novo.

**A foto do disco no lugar** (`js/disco.js`)

As fotos trazem um pouco de fundo em volta e quase nunca estão centradas. O CD da Trilha mostrava esse fundo como uma meia-lua clara, com o disco da foto menor do que ele e o furo fora do eixo. Agora a Trilha acha o CD dentro da foto, e a borda cai na borda. Uma foto em que não dá para ver o disco inteiro não é usada. A impressão acompanha o tamanho do disco na tela, até 1080 pontos, para dar para ler o rótulo na pausa.

**O Modo CD**

- **A letra impressa no encarte acompanha a música**: o verso cantado fica marcado e a página anda com ele. Quem rola para ler outro trecho não é puxado de volta. Tocar num verso leva a música até ele. Antes, o encarte era o único lugar em que a letra ficava parada.
- **Selecionar a letra com o mouse** não vira mais a página.
- **Uma playlist comprida** abre na faixa que toca, e a página continua no mesmo ponto quando a biblioteca muda durante a leitura.
- **As caixas vizinhas** eram transparentes, e uma aparecia através da outra. Agora escurecem sem deixar ver a de trás.
- **O nome do álbum ao lado das abas**, no computador, aparecia cortado em duas letras (“Ja”) em janelas médias. Agora usa o espaço que existe, termina em reticências e some quando não cabe um nome que se leia.
- **Usar a capa**, em Personalizar CD: quem não gosta da foto achada volta à arte feita com a capa, só naquele disco. **Restaurar** traz a foto de novo.
- Em Ajustes → Interface, o texto falava num “botão de onda” que não existe mais. É o botão do CD.
- **Para quem usa voz, teclado ou leitor de tela:** o botão Artistas da coleção se chama “Artistas”, o que se lê nele. Em Personalizar CD, Restaurar devolve o foco ao botão que entra no lugar.

**Decisões que não devem mudar sem motivo**

- Insistir é o que faz a busca funcionar. Não troque por "tentar mais tarde" nem recomece a fila. Mantenha um pedido por vez, com pelo menos 1,1 s entre eles: mais do que isso é abuso de um serviço gratuito.
- As duas fontes de impressão continuam as mesmas (o arquivo e o Cover Art Archive), e a busca continua só em Ajustes.
- A foto que chega sozinha só entra se o CD inteiro estiver à vista. Uma escolha da pessoa fica como ela deixou.
- O papel não anda com a letra enquanto a pessoa rola, seleciona ou lê longe do verso cantado.

**Verificação**

Com o serviço de verdade e a versão nova num Chromium, 16 álbuns conhecidos foram procurados: 14 ganharam o disco certo em 126 segundos. Dos outros dois, um não tem foto do disco em edição nenhuma, e o outro é uma coletânea que o MusicBrainz não credita a vários artistas. As 14 impressões foram olhadas uma a uma, da borda ao furo. Nenhuma foto entrou no projeto.

Os testes novos usam serviços de mentira e nomes inventados: `tests/rotulos.test.mjs` (o serviço que recusa seis de cada sete pedidos, o que não atende nunca, a foto que não chega, desligar no meio de uma espera, sem internet, sem espaço) e `tests/disco.test.mjs` (discos desenhados no próprio teste). `tests/encarte.mjs` ganhou a letra que acompanha, a playlist comprida e a troca entre a foto e a capa. `tests/fluxo.mjs` confere o nome ao lado das abas em oito larguras: ele pode entrar no canto vazio do quadrado do CD, que é redondo, mas não chegar ao disco. Com a 1.9.23, as etapas novas falham.

Não foi testado num celular de verdade nem no computador da pessoa. O tempo para uma coleção inteira depende de quanto o MusicBrainz estiver cheio na hora.

## Versão 2.0

**Pedido**

“O modo CD ta com muita informação, revise a interface, melhore a usabilidade, deixe mais minimalista e mais bonito”, com uma captura da Coleção no celular. O número 2.0 também foi pedido pela pessoa, com o Modo CD novo e antes das correções de uma revisão feita em paralelo, que ficam para a versão seguinte.

**O que atrapalhava**

Na 1.9.24, a Coleção do celular tinha três fileiras de botões em cima da caixa, uma embaixo e um player de duas linhas. A caixa do CD, que é o assunto da tela, ocupava menos de um terço dela. Funções parecidas ficavam em lugares diferentes: havia cinco botões só para achar um CD (Álbuns, Playlists, Ordenar, Artistas e Lista), além da busca, e as abas de baixo de Tocando repetiam quase todos.

Controles à vista, contados com a mesma música e o mesmo CD:

| Tela | Celular, 1.9.24 | Celular, 2.0 | Computador, 1.9.24 | Computador, 2.0 |
| --- | --- | --- | --- | --- |
| Coleção | 30 | 14 | 38 | 18 |
| Encarte | 25 | 14 | 32 | 17 |
| Tocando | 23 | 16 | 31 | 19 |

**O desenho novo**

Uma fileira em cima, o objeto no meio, um bloco só embaixo. Vale para todas as telas do Modo CD, e os detalhes estão em `docs/DESIGN.md`.

- **Coleção:** a caixa maior, sempre do mesmo tamanho; o nome do CD inteiro, sem reticências; "artista · ano"; e dois botões, **Ouvir** e **Encarte**. O player virou um cartão de altura fixa.
- **Passar os CDs** ficou mais rápido: um peteleco passa vários, e a roda do mouse também anda.
- **Encarte:** o papel ganhou o lugar das fileiras de botões. A seta volta à estante, ou a Tocando, se foi de lá que ele abriu.
- **Tocando:** o disco cresceu. Embaixo dele, só o título, "artista · álbum" e o verso. Os botões ficaram em duas fileiras no celular e numa só no computador.

**Para onde foi cada coisa.** Nenhuma função saiu; cada uma passou a morar num lugar só.

| Antes | Agora |
| --- | --- |
| Buscar, Lista, Artistas, Ordenar, Álbuns e Playlists | 🔍 **Procurar** |
| Setas e contador da Coleção | deslizar, a roda do mouse ou ← → |
| Lápis (Personalizar CD) | ⋯ do CD |
| Voltar à Clássica e tela inteira | no fim do ⋯, em qualquer tela |
| Botão Letra (esconder) | ⋯ da música |
| Botão das linhas (letra inteira) | tocar no verso |
| Abas embaixo do disco (o rio) | A seguir: botão ≡, tecla Q ou puxar os botões para cima. Curtidas e Mix do dia: os dois primeiros CDs das playlists. O resto: Coleção e Procurar |
| Mostrar as músicas de um álbum dentro da lista | o encarte dele |
| Limpar a fila e salvar como playlist | ⋯ de "A seguir" |

**Decisões que não devem mudar sem motivo**

- Antes de pôr mais um botão à vista, procure o lugar dele no 🔍 ou no ⋯. Foi o acúmulo, uma versão por vez, que encheu a tela.
- O ⋯ é o do que está na tela, e não repete um botão à vista.
- A caixa e o disco têm um tamanho só por janela. Nome comprido, letra, etiqueta e música não os mudam. Só num celular muito baixo a etiqueta "Playlists" tira um pouco da caixa.
- **Ouvir** leva a Tocando, e Voltar devolve a estante.
- Uma escolha feita em Tocando volta para Tocando: o encarte aberto pelo nome do álbum, a playlist criada ali.
- Continuam as preferências de antes: CD de verdade, sem vinil; nenhuma marca da Trilha no disco; a letra sempre embaixo; só o verso atual junto do disco; a busca de rótulos só em Ajustes.

**Defeitos encontrados no caminho**

- No celular, a área de toque da linha de progresso invadia a do verso no player: tocar no verso podia pular a música para outro ponto. Com o dedo, a linha agora só mostra.
- Um botão dentro de um diálogo, fora da fileira de ações, podia ser tomado por uma escolha e fechá-lo.
- Em "A seguir", tirar a última música deixava o teclado sem foco.

**O app do Android também é 2.0**

A pessoa pediu que o APK tivesse o mesmo número do app, com um `versionCode` maior que o atual, para continuar instalando por cima sem perder nada. O instalador original estava em 2.1, por cima de um 2.0; o código já ia em 2.3, entregue só na edição independente, com outra chave.

- **O nome** (`versionName`) passou a ser o da Trilha com que o app saiu: 2.0, `trilha-2.0-android.apk`. O próximo APK leva o número da Trilha do dia em que sair, e não uma conta à parte.
- **O que o Android compara** é o `versionCode`, que subiu de 2 (o 2.1 instalado) para 5, acima também do 4 da edição independente. Com o mesmo pacote e a mesma chave, ele entra por cima do 2.0 e do 2.1 originais.
- **O que o app sabe fazer** ganhou um número próprio, o da ponte (2.2). Antes, a página deduzia isso do nome do app, e voltar o nome para 2.0 desligaria o Compartilhar e o recebimento em segundo plano. O app agora escreve o número na página (`window.trilhaPonte`), e `js/nativo.js` continua lendo o dos apps antigos.

Como um instalador novo era preciso de qualquer jeito, ele leva junto o que só um instalador pode corrigir, para a pessoa instalar uma vez só:

- O nome do app saiu do "nome do navegador", que ia junto em todo pedido à internet, também aos serviços de letras e de fotos.
- Depois de uma ligação, a música volta sozinha, também com o app fora da tela. Numa ligação com mais de 10 minutos, o app saía do primeiro plano, e o Android não a deixaria voltar: agora ele espera até 3 horas.
- Começar e parar de receber músicas em milésimos de segundo podia derrubar o app, e uma mensagem estragada da página também.
- O app só aceita links da pasta exata da Trilha, e não de uma que comece com o mesmo nome.
- "Tentar de novo", na tela de quando não há internet, ficou legível nos dois temas.

A edição independente continua sendo outro app: tem outra chave, que não está neste projeto, e o 2.0 entra ao lado dela.

**O defeito que o emulador mostrou antes da entrega.** A primeira compilação do APK 2.0 tocava por meio segundo e parava. A parte que devolvia a música depois de uma ligação, herdada do 2.3, pedia o som ao Android, e o WebView já pede: um tirava do outro. Nunca tinha sido experimentada com um WebView de verdade, e os testes simulados passavam. O conserto foi tirar o pedido do app: o WebView sozinho pausa quando o telefone toca e volta quando a ligação acaba. O 2.3 independente continua com esse defeito; quem o usa deve passar para o 2.0.

**Verificação**

Os testes do Modo CD foram adaptados ao desenho novo, um a um, e ganharam etapas: a caixa e o disco no mesmo lugar em 18 formas de tela, com e sem letra; a janela Procurar em todas elas; o nome do CD sem corte; o peteleco; a volta a Tocando; e a área de toque de cada controle. As telas foram olhadas em fotos, no tema claro e no escuro, em dez tamanhos de janela, com nomes comuns e enormes.

O instalador foi usado num Android 17 simulado, por cima do 2.1: os dados continuaram lá; a música tocou, passou de uma para outra, seguiu com a tela apagada e voltou sozinha depois de ligações recusadas e atendidas, também com o app fora da tela. Os testes do app passaram (29, em quatro versões do Android).

Não foi testado num celular de verdade nem no computador da pessoa.

## Versão 2.0.1

**Pedido**

A pessoa mandou uma revisão do app feita em paralelo por outra IA, sobre a 1.9.24: um relatório com 45 problemas e um patch que corrigia 13. Pediu para aplicar o que fizesse sentido, com cuidado, e depois decidiu a ordem: “lance o trilha 2.0 com o "modo cd novo" antes de fazer as revisões e correções de bugs”. Por isso elas saíram aqui.

Cada ponto foi conferido no código e reproduzido antes de virar mudança. O patch serviu de ponto de partida; várias correções foram feitas de outro jeito, e algumas trouxeram problemas novos que os testes pegaram no caminho.

**O que a pessoa sente**

- **O som ficou mais estável no celular.** A página não manda mais ao app do Android o recado que fazia a edição independente (2.3) pedir o som, e ela para de se calar segundos depois de começar. Mesmo assim, quem a usa deve passar para o 2.0 original.
- **Metade do trabalho do processador com a música tocando**, em todas as telas menos a do disco girando. O relógio, a barrinha e o verso mudam poucas vezes por segundo, e as telas acordavam 60. Agora acordam por volta de 11, e o verso acende na hora dele porque o descanso termina quando ele chega (`u.pacer`, `W.due`).
- **Um aparelho sem espaço avisa.** Curtidas, playlists e contagens deixavam de ser guardadas em silêncio.
- **"Desfazer" espera.** Um aviso com botão fica 8 segundos (eram 6), e o tempo para enquanto o mouse está em cima dele, o foco do teclado está no botão ou a janela está escondida.
- **Tirar da biblioteca a música que toca** não acaba mais com a lista: a que viria a seguir fica na tela, pausada.
- **Mix do dia e Redescubra** são os mesmos o dia todo, mesmo depois de recarregar ou de entrar uma música nova.
- **Duas pastas vinculadas com o mesmo nome** (a "Música" do computador e a do HD) não se misturam mais: a segunda ganha um número. Uma pasta de dentro que o sistema não deixa abrir não interrompe mais a leitura das outras, e o que há nela não conta como sumido.
- **"Álbum/CD1" e "Álbum/CD2"** usam a capa que está na pasta do álbum.
- **MP3 com dois ID3, ou com zeros depois dele,** mostram a duração e os dados certos. M4A e ALAC de 88,2 e 96 kHz mostram a taxa certa.
- **O modo claro ficou mais legível:** o interruptor desligado aparece, o coral escureceu um pouco, e as cores tiradas das capas têm contraste também sobre os cartões.
- **Num tablet ou num celular deitado,** nada fica embaixo do entalhe, da barra do alto ou da barra de gestos, e a sombra da capa em "Tocando agora" não termina mais numa linha reta.
- **No teclado,** as setas trocam de aba quando o foco está numa delas, e o leitor de tela lê o texto das perguntas, e não só o título.
- **Modo CD:** uma capa que chega enquanto se puxa um CD não o tira mais da mão; Shift+↑ e Shift+↓ mudam o volume também com o foco na onda; e, no mini player, o nome da música responde ao toque mesmo logo depois de um Voltar (ele passava por cima do botão enquanto deslizava).

**O que não se vê**

- **Abrir o app logo depois de uma versão nova** podia juntar a página anterior com os scripts novos. Com o app fechado, o Chrome adianta a abertura pelo cache dele, que vale 10 minutos no GitHub Pages, e o `sw.js` recebia essa resposta velha. Apareceu ao conferir a troca da 2.0 pela 2.0.1 num app instalado, e existia desde que o Chrome passou a adiantar esse pedido.
- **A cópia para abrir sem internet** nunca mistura versões e não é trocada por uma página de erro do servidor. Ao se atualizar, ela só apaga as cópias da própria Trilha: no GitHub Pages, todos os sites de uma pessoa dividem o mesmo endereço.
- **Aparelhos conectados:** uma playlist enorme, que não cabe no recado, não segura mais as curtidas e as escutas que vieram depois; com três aparelhos, a comparação completa só acontece quando falta algo de verdade (`pair.hole`); e um relay que aceita e derruba a conexão em seguida não é mais procurado a cada 2 segundos.
- **O link do QR** com a janela já aberta agora pergunta se é para conectar. Antes, a janela só vinha para a frente.
- **Um estado estragado do player** não impede mais a Trilha de abrir, e um arquivo que não é um backup recebe um aviso claro.
- **O timer "no fim da música"** também vale quando é a vigia que percebe o fim (`finished`).
- **Uma curva chamada só com números** ("90", "2000") é um nome, e não um valor.
- **Num navegador que não grava vídeo,** Compartilhar trecho oferece só o cartão.
- **`css/cd.webp`** passou de 214 para 104 KB, sem diferença à vista.

**O que ficou como estava, e por quê**

| Ponto da revisão | Motivo |
| --- | --- |
| Endereço próprio, em vez do GitHub Pages | Mudaria o endereço do app instalado, e com ele a biblioteca. É uma decisão da pessoa |
| Um CSP na página; carregar parte dos 38 scripts só quando usados | A Trilha não tem build de propósito e abre até do disco (`file://`). Com a cópia guardada, os arquivos não pesam na abertura |
| O código do QR, sem prazo nem conferência | Só existe com a janela dele aberta, serve uma vez e sai do endereço na hora |
| Arrastar uma pasta copia as músicas | É o que permite tocá-las sem pedir permissão de novo. Para não copiar, existe **Vincular pasta** |
| O áudio inteiro na memória ao gravar um trecho | É preciso para cortar no ponto exato, e só acontece ao gerar o vídeo |
| Aviso de versão nova; a lista do `sw.js` antigo em `renew` | A rede vem primeiro: a próxima abertura já traz a versão nova, com o `sw.js` dela, que guarda a lista dela |
| Com o aparelho cheio, a cópia para abrir sem internet não se renova | A anterior continua inteira e abre. O que resolve é liberar espaço, e agora a Trilha avisa |
| Contas que pesam com 50 mil músicas (a escuta que chega do outro aparelho, a ordem a cada tecla, o estado do player); ler todas as capas ao abrir; guardar a posição a cada 5 s | Com 20 mil, medido em `tests/perf.mjs`, não atrapalham |
| O vídeo de um trecho passa como texto pela ponte do APK | Só ao guardar um vídeo. A cor inválida, que podia fechar o app, já saiu corrigida no APK 2.0 |
| Áudio que sobra de uma importação interrompida | Importar de novo o aproveita |

**Decisões que não devem mudar sem motivo**

- **Quem pausa e volta depois de uma ligação, no Android, é o navegador** (ou o WebView). A página só anota (`away`): se nesse meio-tempo alguém pausou, ela não deixa a música voltar. Nunca mande `espera` ao app nem peça o som por ele.
- **Quem anda com a música usa `u.pacer`.** Um laço que se chama a cada quadro sem necessidade gasta a bateria. O evento `time` acorda a tela na hora, porque a música pode ter pulado de ponto: sem isso, o verso atrasava depois de um salto.
- **Um aviso novo não apaga o anterior sem motivo,** e o de aparelho cheio volta só de meia em meia hora.

**Verificação**

Cada correção tem uma etapa que falha na 2.0 e passa aqui (`situacoes` `avisos`, `ordem` `remocao`, `timer`, `situacoes` `entalhe`, `encarte`, `fluxo`, `navegar`, `verso`, `aparelhos`, `atualizacao`, `interrupcao`, `nativo`, e os testes sem navegador). As áreas seguras foram simuladas pelo protocolo do Chrome em quatro formas de tela: celular em pé e deitado, tablet em pé e deitado. A troca da 2.0 pela 2.0.1 foi feita num app já instalado, com o `sw.js` de cada uma: a biblioteca e a curtida continuaram lá, e depois ele abriu sem internet.

As 26 telas foram fotografadas na 2.0 e na 2.0.1, em seis tamanhos de janela, no escuro, e em dois deles também no claro, e comparadas ponto a ponto: só mudou o que devia. **Foi uma dessas fotos que pegou um defeito desta própria versão, antes de sair:** a cor do player, que passou a continuar atrás da barra de gestos, cobria os ícones da barra de baixo no celular. Os 36 testes tinham passado, porque quem respondia ao toque ainda era o botão. O grupo `pintado` de `situacoes` nasceu disso.

O gasto do processador foi medido com a mesma música, por 8 segundos em cada tela, num Chromium sem placa de vídeo. Vale a comparação, e não o número:

| Tela, com a música tocando | 2.0 | 2.0.1 |
| --- | --- | --- |
| Celular, qualquer tela com o player | 4,0% | 1,8% |
| Celular, Tocando agora | 4,3% | 2,2% |
| Celular, Coleção do Modo CD | 5,4% | 2,3% |
| Computador, qualquer tela com o player | 4,2% | 3,1% |
| Computador, Tocando agora | 4,7% | 2,9% |
| Computador, Coleção do Modo CD | 5,6% | 2,4% |
| Disco girando (os dois) | 13% a 14% | 12% a 15% |

Com 20 mil músicas, as contas de `tests/perf.mjs` levam o mesmo tempo que na 2.0. A bateria completa passou: 36 de 36 testes (`node tests/todos.mjs tudo`), sem erros no console.

**Os aparelhos conectados**, conferidos também fora da bateria, com o código já publicado:

- `tests/rede.mjs`, que não rodava desde a 1.9.9 e simula redes de verdade (roteador sem multicast, dois roteadores, cabo USB, rede de convidados, Android 17 sem a permissão): os 11 cenários passaram nas duas ordens, nos mesmos tempos de antes.
- **Um aparelho na 2.0.1 e o outro ainda na 2.0**, que é o que acontece enquanto a versão nova não chega a todos: músicas, capas, letras, curtidas, playlists, curvas e contagens passam nos dois sentidos. `aparelhos` ganhou `CELULAR=` e `COMPUTADOR=` para isso. A única etapa que falha é a de uma correção da própria 2.0.1 (o link do QR com a janela já aberta), quando o celular é o que está na 2.0. A sincronização é igual da 1.9.24 à 2.0.

Não foi testado num celular de verdade nem no computador da pessoa.

## Versão 2.0.2

**Pedido**

“Sinto falta da possibilidade de ordenar minha coleção”, com uma captura da Coleção no celular.

**O que havia**

A ordem não tinha saído. Da 1.9.20 à 1.9.24, ela ficava num botão com nome, em cima do CD. A 2.0 juntou em 🔍 **Procurar** tudo o que servia para achar um CD, e a ordem foi junto, num ícone sem texto. Quem olhava para a estante não tinha como saber que ela existia.

**O que mudou**

- **A ordem tem um botão no alto da Coleção,** ao lado da lupa, com o mesmo ícone e o mesmo menu de Procurar: título, artista e ano, ano mais novo, ouvidos por último, mais tocados e adicionados recentemente. Nas playlists: nome, alteradas, criadas e mais faixas. Um ✓ marca a de agora, e a escolha continua guardada no aparelho.
- **A estante vai para o primeiro CD da ordem nova.** Até a 1.9.24, o CD do meio ficava parado e só as pontas dos vizinhos mudavam: numa estante que mostra um CD por vez, parecia que nada tinha acontecido. A música e o filtro de um artista continuam como estavam. Em Procurar, onde a lista inteira mostra a ordem nova, a estante continua no CD em que estava.
- **Com a estante de um artista de nome comprido,** a etiqueta no meio do alto não passa mais por cima das abas nem do timer. Num celular deitado, isso já acontecia na 2.0.1; com mais um botão no alto e o timer contando, aconteceria também num tablet e numa janela pequena.

**Por que ali**

| Outro lugar | Por que não |
| --- | --- |
| No ⋯ | É o do CD à vista, e já tem 10 itens no celular. A ordem é da estante, e continuaria escondida |
| Escrita em cima do CD ("Título de A a Z"), como na 1.9.24 | Diz a ordem sem um toque, mas é mais uma linha de texto na tela que a pessoa pediu mais limpa, e tira altura da caixa |
| No nome "Coleção", como um menu | Um segundo toque numa aba não costuma abrir nada: ninguém descobriria |

**Decisões que não devem mudar sem motivo**

- **A ordem fica à vista na Coleção.** A regra da 2.0 continua valendo (antes de mais um botão, procure o lugar dele no 🔍 ou no ⋯). Esta é a exceção, porque a pessoa sentiu falta dela.
- **Só na estante.** Num encarte, em Tocando e em "A seguir", à direita do alto continuam as duas coisas de sempre.
- **Com o timer contando num celular de menos de 360 px de largura,** as abas, o timer e três botões não cabem numa fileira: ali, a ordem fica só em Procurar.

**Verificação**

`encarte` ganhou uma etapa para o botão do alto: as ordens, os CDs montados em cada uma, a escolha guardada, a música e o filtro que não mudam, as playlists com Curtidas e Mix do dia de fora, e onde ele some. `fluxo` `telas` ganhou a estante de um artista de nome comprido, em todas as formas de tela, e o celular deitado com o timer. As duas falham sem a mudança. A bateria completa passou: 36 de 36 testes (`node tests/todos.mjs tudo`), sem erros no console.

As 26 telas foram fotografadas na 2.0.1 e nesta versão, no computador e no celular, no escuro, e as do Modo CD também no claro, em mais três janelas, e comparadas ponto a ponto: só mudou o alto da Coleção. O resto que difere também difere entre duas rodadas da mesma versão: as sugestões sorteadas ao montar uma playlist e, na estante, a hora em que a capa dos vizinhos aparece. Numa coleção inventada de 40 CDs, trocar a ordem a partir do 21º leva ao primeiro sem piscar.

Com o computador ocupado, a etapa "abre, lê e folheia" de `encarte` falha de vez em quando, também na 2.0.1 sem mudanças (3 de 15 vezes): o primeiro toque depois do gesto de virar a página chega, e o clique dele não. Não é desta versão, e a causa não foi encontrada.

Não foi testado num celular de verdade nem no computador da pessoa.

## Versão 2.0.3

**Pedido**

“E para tablet?”, logo depois de receber o instalador 2.0. Ele serve: é o mesmo arquivo, para Android 8 ou mais novo, e a tela se ajeita. Antes de responder, o app foi aberto num Android simulado em formato de tablet, e as telas foram fotografadas em cinco tamanhos, em pé e deitado. Apareceram oito coisas para acertar. As três últimas valem para todos os aparelhos.

**O que a pessoa sente**

- **O tablet é reconhecido como tablet.** Num tablet Android grande, o Chrome abre os sites no modo computador e se apresenta como um Linux ([Chrome for Developers](https://developer.chrome.com/blog/desktop-mode)). Pelo Chrome (a aba, o app instalado por ele ou o `trilha.apk`), a Trilha achava que estava num computador: o aparelho se chamava "Computador Linux", o Voltar saía do app em vez de fechar o que estava aberto, a permissão "Dispositivos por perto" do Android 17 não era conferida, e a troca de música com a tela apagada ficava sem a proteção da 1.9.12. O `trilha-2.0-android.apk` não tinha esse problema.
- **Os textos dizem "tablet"** num tablet. E o botão que mostra o código se chama sempre **Conectar outro aparelho**: no computador, ele mudava de nome depois do primeiro aparelho, e o segundo mandava tocar num botão que não estava mais lá.
- **O nome da música não aparece mais cortado** no player com espaço sobrando ao lado. No toque não há volume na barra, e o lugar dele passou para o nome.
- **Equalizador e Ajustes ficam sempre à vista** na barra lateral, também numa janela baixa: um tablet pequeno deitado, ou uma janela do computador com menos de uns 700 px de altura. Os dois ficavam escondidos embaixo, sem sinal de que a barra rolava.
- **Modo CD com o tablet em pé:** o encarte é uma folha só, que ocupa a tela, com a letra maior. Eram duas folhas baixas no meio dela. A caixa do CD também cresceu.
- **Modo CD: as capas já entram pintadas.** Ao abrir a Coleção, a caixa do CD e a capa do player apareciam pretas por um instante, de 0,3 a 1 segundo, também no computador e no celular.
- **Um aviso não cobre mais os botões de "Tocando agora".** Com "Desfazer", ele fica 8 segundos. Num tablet em pé, cobria os cinco botões de tocar; no celular e no computador, a barra da música e a etiqueta do equalizador. Agora ele aparece na beirada de baixo da capa (ou do painel, com uma aba aberta). Com uma janela aberta no computador, vai para o alto, como já fazia no celular: embaixo, cobria os botões dela. E um menu abre por cima dele: depois de criar uma curva, o aviso escondia por 8 segundos os itens do menu dela.
- **O progresso de um envio também sai da frente.** "Recebendo músicas, 11 de 436" fica na tela até o fim, às vezes por uma hora. Em "Tocando agora", num tablet em pé, cobria Próxima e Repetir; no celular, o verso e a barra da música. Onde não cabe no canto sem cobrir nada, ele espera fora desta tela.

**Decisões que não devem mudar sem motivo**

- **`u.ANDROID` e `u.kind()`** (`js/util.js`) são os dois lugares que sabem que aparelho é este. O `userAgent` sozinho engana.
- **O encarte segue a forma da janela, e não a largura:** uma folha até a proporção 5:6. Assim, metade de um monitor (960 × 1040) continua com duas.
- **Nada que aparece sozinho fica na frente de um controle.** Em "Tocando agora", o aviso segue a capa por uma âncora do CSS (`--np-say`), e não por uma altura fixa: a tela muda de forma demais para um número só. O Modo CD já cuidava disso.
- **O nome do aparelho é dado uma vez,** na primeira abertura, e os outros o conhecem por ele: um celular que dobra não muda de nome a cada vez que abre. A exceção é o tablet que já se chamava "Computador Linux": ele ganha o nome certo ao abrir a 2.0.3, e os outros ficam sabendo no próximo recado.

**Verificação**

- **Cada correção tem uma etapa** que falha na 2.0.1 e passa aqui: os grupos `tablet` (novo), `pintado` e `avisos` de `situacoes`, e `permissao.test`. As dos menus falham também na 2.0.2.
- **O instalador num tablet:** o `trilha-2.0-android.apk` foi instalado num Android 17 simulado em formato de tablet. Tocou, continuou tocando ao girar e com o app em segundo plano, e é o mesmo arquivo do celular.
- **O modo computador do Chrome** foi imitado com o `userAgent` e a janela que ele dá a um tablet de 800 px em pé: 980 × 1568, com tudo 18% menor.
- **As capas do Modo CD,** filmadas quadro a quadro ao abrir a Coleção: de 12 a 25 quadros sem capa antes, no máximo 1 agora.
- **Os avisos:** num tablet em pé, um "Desfazer" cobria os cinco botões de tocar. Agora nenhum controle fica coberto em onze formas de tela, nas cinco abas de "Tocando agora", num menu ou numa janela. Nas outras telas, rolando até o fim, também se alcança tudo com o progresso de um envio à vista.
- **As telas** foram fotografadas em seis formas de tablet, inteiras e sem nada cortado. No computador e no celular, comparadas ponto a ponto com as da 2.0.2, só mudou o que devia mudar.
- **Uma versão em cada aparelho:** a 2.0.3 num deles e a 2.0.1 no outro, nas duas ordens, passaram nas 33 etapas de `aparelhos`.
- **Com 20 mil músicas,** os tempos são os de antes.
- **A bateria completa:** 35 dos 36 testes na versão final. O que falhou foi `fluxo`, no prazo do próprio teste (logo abaixo). Com o prazo certo, ele passou, junto com outros seis, quatro ao mesmo tempo.
- **Testes com pressa.** Três falhavam só com o computador muito ocupado, e o app estava certo nos três. As músicas de exemplo são compostas na hora: uns 4 segundos com o computador livre e até 40 com vários testes juntos (um arquivo de verdade abre em uns 15 ms). `ordem` esperava 8 segundos por uma, e `fluxo`, 20 pela onda de outra, que fica guardada meio segundo depois de a música ficar pronta. Agora o prazo é um só, `COMPOSE`, em `tests/navegador.mjs`. Já o de `verso` esperava 90 ms por um verso que chega ao lugar em 40 a 95 ms, mesmo num processador 6 vezes mais lento: ele passou a esperar o verso.
- **A falha rara de `encarte`** anotada na 2.0.2 (o clique que não chega logo depois de virar a página) não apareceu em 108 tentativas, com o computador livre, lento e ocupado. A causa continua sem explicação, e nada no app segura o clique.
- **Não foi testado num tablet de verdade,** nem num Chrome que tenha entrado sozinho no modo computador.

Esta versão foi feita por cima da 2.0.2, de outra conversa, que continua inteira.

## Versão 2.0.4

**Pedido**

“Revise o Trilha buscando erros, caso encontre pode corrigir e publicar.” A revisão anterior, sobre a 1.9.24, já tinha sido tratada na 2.0.1. Esta olhou o que mudou da 2.0 à 2.0.3, em três partes: o Modo CD; o player e a Clássica; e a biblioteca, os aparelhos conectados e o app instalado. Não apareceu nenhum caminho que perca ou estrague dados. Apareceram oito defeitos pequenos.

**O que a pessoa sente**

- **M4A, Opus, Ogg e WAV com um ID3 na frente** mostram a duração, o formato e a taxa. Ficavam com 0:00 e sem formato, como o MP3 até a 2.0.1: a leitura pulava o ID3 para achar o tipo do arquivo, mas lia o áudio desde o byte 0. Há programas que põem um ID3 em qualquer arquivo. O M4A com zeros depois do ID3 também: o tamanho da primeira caixa dele começa com zeros, e a leitura pulava esses zeros junto.
- **MP3 com dois ID3:** o artista do álbum (quando vem num campo TXXX) e a foto do CD vêm do primeiro, o mais novo, como o resto. Vinham do antigo, porque esses dois só se gravam quando faltam, e o antigo era lido primeiro. Agora cada ID3 é lido à parte, e dos outros vem só o que falta no primeiro.
- **Tirar da biblioteca a última música de um álbum que está tocando** não mostra mais “Orvalho terminou”, com “Tocar de novo”: o álbum não terminou, a pessoa tirou uma música. A lista continua como a 2.0.1 a deixou, pronta e pausada no começo.
- **No celular, logo ao abrir** (antes da primeira tela, ou quando a biblioteca não abre), tocar na barra do player não trava mais a Trilha. O Voltar do Android perguntava pela tela atual antes de ela existir, e o erro deixava “Tocando agora” sem o Voltar e um menu vazio.
- **Modo CD, Voltar depois de “A seguir”:** num encarte, o mini player leva a Tocando. Se ali se abria “A seguir” e se tocava no mini player de novo, o Voltar saía do Modo CD em vez de voltar ao encarte. O mesmo da Coleção, com “A seguir” aberta por cima dela.
- **Modo CD, Voltar depois de trocar de estante:** um encarte aberto pelo nome do álbum, em Tocando, deixava uma marca. Depois de ir à estante de um artista por Procurar, o Voltar de qualquer encarte levava a Tocando, e não à estante.
- **Modo CD, um álbum que se junta a outro** (as mesmas músicas em duas pastas, ou chegando do outro aparelho) não tira mais a pessoa do encarte dele: a Trilha segue o álbum pelo id novo, como o player já fazia.
- **Modo CD, uma coleção só de playlists** (músicas sem álbum): a etiqueta “Playlists ×” levava a uma estante vazia, sem caminho de volta a não ser Procurar. Sem nenhum álbum, ela não aparece.

**O que não se vê**

- **“A seguir” no Modo CD** não quebra se uma música sai da biblioteca nos 80 ms em que a lista ainda não foi refeita.
- **Os comentários do `sw.js`** contam o que ele faz desde a 2.0.1: a cópia guardada só muda inteira, e um arquivo novo entra nela quando o `sw.js` novo se instala.

**O que ficou de fora, e por quê**

| Ponto | Motivo |
| --- | --- |
| Um aviso com “Desfazer” sai quando chega o terceiro, mesmo com o mouse ou o foco em cima | Três avisos seguidos são raros, e decidir qual sai mexe na regra de 2.0.3 de que nada fica na frente de um controle. Melhor conferir com a tela à vista |
| Um aviso parado pelo mouse fica até o mouse se mexer, se a capa sair de baixo dele | Só com o mouse parado em cima, e o aviso some no primeiro movimento |
| Mudar a ordem em Procurar com um encarte aberto refaz o encarte, e a letra volta ao começo | Pede uma mudança no Modo CD que só se confere no navegador |
| Um computador Linux de tela de toque seria tratado como Android (`u.ANDROID`) | Não há como diferenciar só pela página. É raro, e o pior que acontece é um texto dizer “tablet” |
| Uma pasta vinculada de novo depois de mudar de letra no Windows vira “Música (2)” | As curtidas e contagens passam para as cópias (repetidas). Falta conferir com playlists e o histórico, num Windows de verdade |

**Verificação**

- **Os testes sem navegador:** 12 de 13 passaram (`node tests/todos.mjs`). O `tags.test` não rodou com os arquivos de áudio, porque falta o `mutagen` aqui, mas a parte dele montada byte a byte rodou: `node tests/tags.test.mjs <pasta com um expected.json vazio>`. Ela ganhou cinco casos (M4A, Opus e WAV com ID3 na frente, M4A com zeros depois do ID3, e dois ID3 com o artista do álbum e a foto do CD), e os cinco falham na 2.0.3.
- **O player** foi carregado no Node com um `<audio>` e uma biblioteca de mentira, e passou por 60 sequências de 300 operações ao acaso (tocar, próxima, anterior, fila, aleatório, repetir, tirar músicas, o fim de uma música, o timer) e por 400 remoções da música que toca, sem nenhum estado errado. Tirar a última de uma lista emitia `play-end`; agora não emite. A etapa “a última do álbum” de `ordem` `remocao` passou a conferir isso.
- **Os testes de tela não rodaram:** não havia como instalar o Chromium. As mudanças do Modo CD e do Voltar foram conferidas lendo o código, passo a passo; nenhuma muda uma medida ou uma cor. Vale rodar `node tests/todos.mjs encarte fluxo ordem situacoes navegar` antes da próxima versão.
- **Não foi testado num celular de verdade,** nem no computador da pessoa.

## Versão 2.1

**Pedido**

“Estude possiveis melhorias de animações e interface no modo CD”, depois “Queria uma prévia de cada alteração” e, com as 13 prévias numeradas em preparo, “Prossiga com todas as alterações”. O estudo mostrou o que mais pesava: a ida entre as telas era animada, e a volta era um corte seco.

**O que a pessoa sente**

1. **Abrir e fechar o encarte.** A capa sai da caixa, cresce e vira, como a primeira página. Fechar faz o caminho de volta até a caixa. Antes, o papel aparecia virando, por cima das abas, e fechar não tinha movimento.
2. **O disco vai e volta.** Ao ouvir, a caixa desliza para o lado e o disco sai de trás dela. Ao voltar para o CD que toca, ele entra de novo atrás da capa. Se o CD do meio é outro, o disco encolhe até o mini player.
3. **“A seguir”.** O disco encolhe como disco até o mini player, e cresce dele ao fechar. Antes, virava uma capa quadrada do tamanho da tela no primeiro instante.
4. **A letra inteira.** O verso cantado sobe até o lugar dele, e os outros aparecem em volta. Antes, o texto passava por cima da onda e dos botões.
5. **O título fica quieto** quando a música é a mesma. Ele entrava de novo, palavra por palavra, a cada volta a Tocando.
6. **Mudar a ordem em Procurar com um encarte aberto** não mexe mais na página nem no ponto da letra. Era um dos pontos deixados de fora na 2.0.4.
7. **A caixa anda junto com o dedo.** Ela gira e escurece conforme sai do meio, e o dedo pode pegá-la em movimento. Antes, a estante andava 60% do que o dedo andava, até 160 px, com as caixas paradas na pose.
8. **Um trilho para a coleção grande** (24 CDs ou mais), só enquanto se passam os CDs, com a letra ou o ano. Arrastá-lo vai direto até lá.
9. **Trocar o disco.** Se a próxima música é de outro CD, um disco sai e o outro entra, já impresso. Antes, o disco ficava sem nada impresso por 0,3 a 0,4 segundo.
10. **O visor** diz LENDO e o total do CD quando entra um disco. Tocar nele troca o tempo que passou pelo que falta, e a escolha fica guardada.
11. **A caixa cresce** até 80% da largura num celular alto, em que sobravam uns 300 px vazios.
12. **A capa do álbum**, em miniatura, ao lado do nome dele em Tocando.
13. **Um toque leve no celular** quando um CD passa pelo meio com o dedo e quando o disco assenta.

**Decisões**

- **A tela muda primeiro, e o movimento vem por cima.** O que se move são as peças da tela nova, a caminho do lugar em que já estão, e cópias do que saiu. Nenhum estado, foco ou Voltar depende de uma animação acabar. As *View Transitions* do navegador fariam as cópias sozinhas, mas seguram o toque enquanto correm e trocam a tela um quadro depois.
- **As poses da estante são uma conta só, no CSS.** Com o dedo, só mudam as variáveis. Assim, parar não dá um salto, e uma medida nova muda num lugar.
- **O trilho e a capa ao lado do nome** contrariam a regra da 2.0 de não ter mais nada à vista. O estudo dizia isso, e a pessoa quis todas. O trilho mostra letra ou ano, nunca um contador.
- **O toque leve não acontece quando a música muda sozinha:** o celular vibraria no bolso a cada disco.
- **O que ficou como estava:** o giro borrado e a freada, puxar o disco para fora da caixa, o descanso e o Compartilhar trecho em destaque. Giro lento e fundo que pulsa continuam fora (1.9.18 a 1.9.24).
- **Em `tests/encarte.mjs`,** a etapa em que uma capa chega no meio de um arrasto passou a arrastar menos de meia caixa: dali em diante, o CD do meio já é o vizinho.

**Verificação**

- **`tests/passagens.mjs`, novo,** confere as 13 no Chromium, num celular emulado: 8 de 8 etapas. Cada passagem anima na ida e na volta, a tela nova responde no meio dela, e nenhuma cópia sobra no fim, também com quatro mudanças em 0,3 segundo.
- **O Modo CD:** `encarte` (30 etapas), `fluxo` no celular (10), no computador (12), nas formas de tela com o toque (8) e com o mouse (7) e no disco (4) passaram. As etapas do visor mudaram com ele: agora é um botão, e entra na lista do que está à vista.
- **O resto do app:** `ordem`, `verso`, `letras`, `navegar`, `timer`, `playlists`, `inicio`, `interrupcao`, `duas-copias` e `situacoes` passaram; de `situacoes`, a largura das telas foi conferida em 360 × 700, 280 × 600 e 860 × 600. Os que abrem muitas telas ao mesmo tempo falham por prazo nesta máquina, que desenha sem placa de vídeo. Repetidos um grupo por vez, passaram, e a 2.0.4 se comporta igual. O `fluxo.mjs` ganhou as partes `computador`, `celular`, `mouse` e `toque` por isso.
- **`e2e`** (90 etapas) e **`atualizacao`** passaram: o arquivo novo entra na cópia que abre sem internet, e quem está na 2.0.4 recebe a 2.1 inteira.
- **As passagens foram vistas quadro a quadro,** com as animações paradas em tempos exatos, em 390 × 844, 412 × 915 e 1360 × 820; as telas novas, também em 320 × 568, 820 × 1180 e 844 × 390, no claro e no escuro.
- **O peso:** arrastar a estante e o disco girando pedem o mesmo tempo por quadro que na 2.0.4, ou menos (metade dos quadros em até 17 ms; ao arrastar, 95% em até 83 ms, contra 150 ms), nesta máquina sem placa de vídeo.
- **Não rodaram:** `tags.test`, `aparelhos`, `envio` e `imagens`, que pedem arquivos de áudio feitos com o `mutagen`. Nada do que eles conferem mudou.
- **Não foi testado num celular de verdade.** Lá, falta sentir se a estante acompanha o dedo sem engasgar, o quanto o toque leve se percebe e o gasto de bateria.

## Versão 2.1.1

**Pedido**

Ao ver a forma de onda, a pessoa perguntou se ela ainda fazia sentido no Modo CD e aprovou a troca por uma barra que combinasse com o visor do aparelho.

**O que mudou**

- Em **Tocando**, uma linha de segmentos na cor do visor mostra quanto da faixa já tocou. A linha acesa tem 5 px de altura e responde ao toque em 44 px. A curva do equalizador tem seus próprios 44 px logo abaixo, para que os toques no centro da barra sempre mudem a posição da música.
- Os segmentos são só o desenho. Dá para tocar ou arrastar até qualquer ponto da faixa. A marca aparece durante a interação. Com o mouse, a dica mostra o tempo e o verso daquele ponto, se houver letra sincronizada. Ao arrastar, a letra na tela acompanha o gesto.
- O visor continua alternando entre o tempo decorrido e o restante. A duração da faixa fica à direita da barra. Ao abrir a letra inteira, o disco e o visor saem de cena e o tempo decorrido aparece à esquerda.
- O mini player da Coleção, do Encarte e de A seguir mantém o traço fino. A prévia do Modo CD em Ajustes ganhou os mesmos segmentos de Tocando. A interface Clássica mantém seus controles.

**Decisões**

- O disco e a letra já ocupam o centro da tela. A barra usa a cor do relógio e deixa o espaço livre para os dois. Um só cálculo de posição atende a barra e o mini player.
- A Trilha parou de decodificar a faixa atual e a próxima para desenhar a onda. A versão nova ignora os desenhos antigos e os remove quando a pessoa exclui as respectivas músicas ou limpa a biblioteca. Nenhuma migração de dados.

**Verificação**

- Passaram as 13 suítes de Node e, no Chromium, `fluxo`, `verso`, `encarte`, `ordem`, `timer`, `passagens`, `situacoes`, `e2e`, `atualizacao`, `equalizador`, `navegar` e `inicio`. As cinco etapas de `fluxo:barra` incluem precisão em pausa, relógio, letra inteira, teclado, valores acessíveis, alto contraste, ausência de decodificação extra e tratamento dos desenhos antigos.
- Com e sem equalizador, foram conferidos os alvos de toque em nove tamanhos de tela, de 320 × 568 a 1363 × 936, inclusive em paisagem. O teste de toque agora confere cada um dos 44 pixels de altura no centro dos dois controles.
- Os testes usaram bibliotecas isoladas, com telas e toques emulados. Ainda falta conferir em um celular físico e com leitor de tela.

## Versão 2.1.2

**Pedido**

“Procure por bugs e problemas no geral, quero deixar o app pronto para distribuir para alguns amigos”

**O que mudou**

- A abertura espera a biblioteca, os ajustes e a fila. Uma leitura interrompida oferece tentar de novo. Fechar a aba nesse intervalo preserva o estado salvo. O silêncio usado para ativar o áudio no primeiro toque deixou de aparecer como reprodução.
- Ao reler uma pasta, a Trilha compara o que sumiu com o que havia antes. Testamos um cartão que perdeu as duas faixas antigas e voltou com uma nova. Antes, a curtida e as faixas saíam sem confirmação. Uma segunda leitura que encontra as faixas também invalida a pergunta anterior.
- A releitura mantém a data da última mudança na curtida. Abrir um arquivo só por uma sessão preserva a cópia ou o vínculo anterior. Se o navegador recusar a gravação da pasta ou de um acesso, o app avisa.
- A restauração verifica a estrutura do backup antes de alterar as músicas, ignora contagens inválidas e evita somar duas vezes o mesmo arquivo. Se uma playlist ou outra parte falhar na gravação, o app avisa que a restauração foi parcial. Um erro ao ler o diário interrompe a exportação e permite uma nova tentativa.
- Em Ajustes, o texto lembra que o áudio fica fora do backup. O pacote de teste para computador inclui um guia de uso e de privacidade. Para gerá-lo junto com o projeto completo, use `python3 tools/empacotar.py --teste`.

**Decisões**

- O banco continua sendo `vitrola`, sem migração. O formato do backup foi preservado. O lote de músicas só aparece alterado em memória depois da gravação. Em uma restauração parcial, o que já foi salvo permanece no aparelho.
- A versão de teste abre pelo arquivo local. O ZIP para os amigos não inclui os projetos Android, as ferramentas, os testes nem dados de uma biblioteca pessoal. Nenhum site ou instalador foi atualizado nesta revisão.
- Os testes de conexão aceitam `CANAL_SIMULADO=1` em ambientes sem UDP. O modo padrão continua usando WebRTC. Na ponte Android, há verificações separadas para a próxima música pausada e para o fim da lista.

**Verificação**

- Base do GitHub em 27/12/2026, versão 2.1.1, commit `cc6fcfceeb3a5a1d49de44eab03818a7100be6df`. Todos os testes usaram perfis isolados e arquivos de teste.
- Das 37 suítes de `tests/todos.mjs tudo`, 36 passaram considerando as repetições e os grupos testados novamente. Passaram as 13 suítes sem navegador, com 177 verificações da biblioteca, 64 da Retrospectiva e 21 arquivos de áudio. O teste de desempenho usou 20 mil músicas fictícias.
- No Chromium, passaram as 108 etapas de ponta a ponta, as 10 de atualização e as 64 de letras e trechos. Os downloads foram repetidos com um diretório temporário absoluto normalizado e o teste de letras passou isolado após falhas intermitentes no Modo CD em paralelo. Após a rodada com 125 etapas de situações de uso, foram acrescentados dois casos de backup. Os cinco grupos diretamente afetados passaram nas 46 etapas, incluindo os dois novos casos.
- Em `aparelhos`, `duas-copias`, `envio`, `imagens` e `nativo`, o canal entre os navegadores foi simulado. A ponte do Android também foi simulada. A conexão WebRTC real não abriu neste ambiente.
- O pacote de teste foi extraído e aberto sem internet. Dois MP3 foram importados, uma faixa tocou e a curtida e a playlist continuaram depois de fechar e abrir a aba. O JSON exportado continha as duas alterações. A seção de backup foi conferida em 360 × 780, 768 × 1024 e 1360 × 835, nos temas claro e escuro.

**O que ainda precisa de teste**

- As 15 etapas de computador de `segundo-plano` passaram. Quatro verificações da sessão de mídia em celular dependiam de `chrome://media-internals`, ausente no Chromium disponível. Em uma verificação complementar com janela oculta, o player avançou, repetiu, pausou e parou ao fim da lista. A permanência da notificação do sistema continua pendente.
- Antes de recomendar para celulares, conferir em um Android real com tela bloqueada, fones e interrupção por outro app. Testar também transferência, desconexão e retomada entre dois aparelhos próprios. Safari, Firefox, instalação do APK e leitor de tela não foram verificados nesta rodada.

## Versão 2.2

**Pedido**

Usar a Trilha inteira no Modo CD, preservar a estética minimalista e facilitar a troca com a Clássica.

**O que mudou**

- O ⋯ começa com **Interface Clássica**, **Navegar** e **Adicionar músicas**. Abaixo ficam as ações da caixa, da faixa ou da fila. Com espaço no alto há também um botão direto para a Clássica. No celular, o mini player da Clássica ganhou o botão de CD.
- **Navegar** abre as onze seções principais, incluindo a Retrospectiva, a busca por gêneros e décadas, o equalizador e os ajustes com backup e aparelhos. Os links dessas páginas dão acesso à edição de playlists, aos artistas, aos detalhes dos álbuns e às ações das listas.
- A seta de voltar recua uma página. O botão com o CD retorna diretamente ao disco, à letra, à fila ou ao encarte de partida. Abrir o equalizador completo pela busca fecha as janelas que o encobririam.
- A aba **Músicas** em **Procurar** inclui as faixas sem álbum, em ordem de título. Quando só existem faixas avulsas, **Ver músicas** abre essa lista. Os avisos ficam longe do campo de busca.
- O visor inclui o tempo no nome acessível. A fila usa o próprio texto da música e do artista. No toque, o traço fino de progresso do mini player indica a posição e o controle deslizante fica em Tocando.

**Decisões**

- Coleção e Tocando continuam sendo as duas abas do disco. As demais páginas usam a mesma implementação da Clássica, com uma pilha de navegação separada e sem a barra lateral. Ao abrir uma delas, o disco deixa de ser desenhado e a barra do player assume a atualização do tempo e do verso.
- A música, a fila, as curtidas e as playlists pertencem à mesma biblioteca e ao mesmo player. Na mesma sessão, a Clássica conserva seu histórico e sua busca, enquanto o CD guarda o filtro de artista, a caixa e a página do encarte. A primeira entrada sem nenhuma escolha acompanha o álbum que começar a tocar. A seleção é conferida de novo se a biblioteca mudar.
- A tecla V, os botões de troca e **Ajustes → Interface ao abrir** guardam a preferência. Esc e o Voltar do Android fecham uma camada de cada vez. A versão mantém o banco, o formato de backup e os projetos Android.

**Verificação**

- As 16 etapas de `tests/modo-cd.mjs` passaram. Entre elas estão os onze destinos no computador e no celular emulado, o retorno do equalizador por dois caminhos, a troca com um encarte diferente do álbum que toca, o filtro por artista, a página de letras, a biblioteca vazia e a coleção sem álbuns.
- A revisão visual incluiu o celular em pé e deitado, o tablet e o computador. A verificação automática com axe-core em 26 combinações de tela e dispositivo terminou sem violações relatadas nas regras executadas. O teste de estresse usou a semente 41 e 300 ações por cenário.
- A bateria geral e as repetições dos grupos afetados incluíram as 108 etapas de ponta a ponta, o Modo CD, os encartes, as letras, as passagens, a ordem da fila, o equalizador, a navegação, a atualização e os testes de lógica.

**Limites da verificação**

- O celular e o tablet foram emulados no Chromium. As 15 etapas de segundo plano no computador passaram. As quatro de celular precisam de `chrome://media-internals`, que o navegador deste ambiente não fornece.
- A conexão entre aparelhos usou o canal simulado. Faltam a confirmação do transporte WebRTC real e os testes em aparelhos físicos. O pacote para amigos destina-se a computadores. A publicação depende de autorização para esta versão.

## Versão 2.2.1

**Pedido**

- “verifique possíveis melhorias de design, animação, interface, etc. uma coisa que eu acho estranho é quando eu abro o encarte com a letra, embaixo continua aparecendo a letra da música, fica redundante”
- “além disso o botão de compartilhar não precisa vir acompanhado de "compartilhar trecho", só o botão de compartilhar já é suficiente”
- “outra coisa, quando o app ta recebendo música, fica um aviso enorme de que está recebendo, atrapalhando a navegação”

**Mudanças e decisões**

- Na aba **Letras**, o mini player cede a linha do verso ao papel. O espaço de leitura aumenta em 32 px no celular em pé e 36 px na grade maior. Com o celular deitado em tela baixa, os controles já ocupavam só uma linha. A altura se mantém ao folhear outras músicas, para que os controles fiquem no mesmo lugar. A legenda pode voltar em **Faixas**, na estante e em **A seguir**.
- O destaque no papel muda em 160 ms. Com movimento reduzido, a mudança é imediata. A área de rolagem suaviza o corte nas bordas e o recuo deixa a primeira e a última linha legíveis.
- As duas interfaces usam o ícone de compartilhar em um círculo de 36 px com 44 px de área de toque. O nome “Compartilhar trecho” continua disponível para leitores de tela e na dica do mouse. A seleção de versos, os cartões e os vídeos continuam iguais.
- Durante uma transferência entre aparelhos, uma seta e a porcentagem ficam no cabeçalho. Nos players, um anel de progresso envolve o ⋯. O botão ou a opção do menu abre os detalhes atualizados e permite parar. Fechar a janela mantém o envio. Ao terminar a transferência, a janela fecha. Ajustes mantém o cartão por aparelho. A importação de arquivos locais continua com o painel próprio.
- A revisão encontrou a cópia animada do disco anterior saindo por cima da Coleção ao voltar da Clássica. O Modo CD agora abre com o disco atual. A troca animada continua quando a música muda de álbum em Tocando e termina ao entrar na Coleção.
- O banco, os backups, a transferência de áudio, o protocolo de conexão e os projetos Android permanecem iguais aos da 2.2.

**Verificação**

- Antes das correções, os novos testes detectaram a legenda duplicada e o texto ao lado do ícone. A revisão de largura detectou o disco antigo em uma tela de 1440 px e em outra de 280 px. Foi possível reproduzir a animação ao trocar de álbum na Clássica e reabrir o Modo CD.
- As verificações incluem os 13 grupos sem navegador, 31 etapas de encarte, 9 de animações, 16 de Modo CD, 64 de letras e compartilhamento e 108 de ponta a ponta. Também foram exercitados a navegação, a ordem da fila, o timer, as atualizações, os avisos e as telas com nomes longos. As capturas de teste incluem temas claro e escuro, celular em pé e deitado, tablet e computador.
- Com `CANAL_SIMULADO=1`, as 33 etapas de `tests/aparelhos.mjs` passaram, incluindo a transferência de 21 arquivos de teste, a navegação pela biblioteca, a consulta dos detalhes, a interrupção e a retomada. `situacoes:avisos` também verifica a janela pelo ⋯ de cada player e a retirada do indicador no fim.

**Limites da verificação**

Os testes usaram Chromium e aparelhos emulados. O pareamento funcionou, mas a conexão WebRTC direta não se estabeleceu no ambiente de testes. A transferência pelo canal simulado cobre a interface e o fluxo do aplicativo. A comunicação entre dispositivos físicos e o aviso nativo do Android ainda precisam de validação em aparelho real.

## Versão 2.2.2

**Pedido**

Corrigir quatro pontos que uma revisão da 2.2.1 encontrou antes de a Trilha ir para o celular de outras pessoas: a pasta adicionada no Android, as músicas que o navegador não guarda, a biblioteca à parte do iPhone e um erro que aparece quando a conexão entre aparelhos falha.

**Mudanças e decisões**

- **No Android, “Adicionar pasta” copia as músicas.** O Chrome de lá ganhou o seletor de pastas do computador na versão 132, e a Trilha passou a vincular a pasta: as músicas dependiam dela e de uma permissão. Agora elas entram como cópia e tocam sozinhas. O Chrome pergunta se pode fazer o “upload” dos arquivos, com o Cancelar em destaque. Um aviso da Trilha explica antes que nada sai do aparelho. As pastas ocultas ficam de fora, como já ficavam numa pasta vinculada.
- **Uma pasta vinculada antes, no Android, continua funcionando.** Ao adicioná-la de novo, as músicas viram cópias, com as curtidas, as contagens e os lugares nas playlists. Quando a última vira cópia, o vínculo sai, e o pedido de acesso não aparece mais.
- **Um aviso conta quando o navegador não guarda uma música.** Numa aba privada do Safari, o banco abre e guarda os textos, mas recusa os arquivos. A Trilha dizia só “3 músicas adicionadas”, e elas sumiam ao fechar. Agora um segundo aviso diz quantas não ficaram guardadas e o que fazer. A falta de espaço conserva o aviso próprio.
- **No iPhone e no iPad, a Trilha ensina a instalar antes de adicionar.** Lá, o app da Tela de Início não vê as músicas adicionadas na aba do navegador. Ao tocar em **Adicionar pasta** ou **Escolher arquivos** numa aba ainda sem músicas da pessoa, uma janela mostra os três passos. **Adicionar aqui** segue na aba, e a pergunta não volta. No app já instalado, no Android e no computador, a janela não aparece.
- **Os aparelhos conectados seguem a mesma ideia.** Quem chega à aba pelo código do computador lê que as músicas ficariam só ali. No app instalado do iPhone, **Ler código** manda colar o link: pela câmera do iPhone, ele abriria no navegador, com a outra biblioteca.
- **O erro da 2.2.1 saiu.** A função que diz se Ajustes está à vista tinha sido apagada, e a chamada dela ficou. Depois de uma falha na conexão entre aparelhos, isso gerava um erro a cada 30 segundos, e a Trilha não percebia um fone ligado sem o navegador avisar.
- O banco, os backups, o protocolo de conexão e os projetos Android permanecem iguais aos da 2.2.1.

**Verificação**

- Cada correção tem pelo menos um teste que falhava antes dela. São 11 verificações novas em `library.test`, 13 etapas em `situacoes` (os grupos `android` e `iphone`, e a aba privada em `disco`) e 2 em `conexao`.
- Passaram os 13 grupos sem navegador e os 25 de tela, com a conexão WebRTC de verdade entre os dois navegadores: entre eles, 108 etapas de ponta a ponta, 141 de situações de uso e 33 de aparelhos conectados. Uma etapa de `playlists` (“Mostrar outras”), numa parte que não mudou, falhou uma vez com três grupos rodando juntos e passou ao ser repetida.
- A janela do iPhone e a importação passaram também no WebKitGTK 2.52.6, que usa o motor do Safari, com o agente de um iPhone. “Adicionar aqui” abre a escolha dos arquivos no mesmo toque. A aba privada recusa os arquivos, e o aviso aparece; a comum guarda tudo. Na mesma aba privada, a 2.2.1 dizia só “3 músicas adicionadas”.
- Uma procura automática por nomes que não existem no código (ESLint, `no-undef`, fora do projeto) acusava só a função apagada na 2.2.1. Agora não acusa nenhum.
- As telas mudadas foram olhadas no claro e no escuro, em 390, 375 e 320 px de largura, com o celular deitado e no tablet. O texto da janela do iPhone foi encurtado para os dois botões aparecerem sem rolar numa tela de 375 × 553.

**Limites da verificação**

- Nada foi conferido num Android nem num iPhone de verdade. No Android, falta ver a pergunta do Chrome sobre o “upload” e o tempo de copiar uma pasta grande.
- No iPhone, falta ouvir com a tela bloqueada. A pausa antiga do iOS foi corrigida no 15.4, mas há relatos no iOS 26 de a música seguinte não começar com a tela bloqueada no app da Tela de Início, e não na aba do Safari (`docs/REFERENCIAS.md`). Por isso a janela continua oferecendo a aba, com esse aviso.

## Versão 2.2.3

**Pedido**

Preparar a Trilha para os amigos num endereço só deles, com uma página de entrada, sem mudar o endereço de hoje nem a biblioteca que está nele. A pessoa criou no GitHub a organização `ouvir-trilha`, e o site fica em `https://ouvir-trilha.github.io/`.

**Mudanças e decisões**

- **Duas edições, um app só.** A do dono continua em `halgazark.github.io/spotify-pessoal-minimalista`, e a dos amigos fica em `ouvir-trilha.github.io/app/`. Os arquivos são os mesmos, byte por byte, menos o `index.html`, que leva o endereço de lá, a marca `<meta name="edicao" content="amigos">` e o cartão que o WhatsApp mostra com o link. O que é diferente no app sai dessa marca (`V.amigos`). Com duas cópias do código, um defeito corrigido numa continuaria na outra.
- **O endereço mora num lugar só.** Ele estava escrito em `js/aparelhos.js` e em `js/sync.js`. Agora os dois leem `V.site`, que vem do `<link rel="canonical">` do `index.html`.
- **O endereço de hoje não muda,** porque a biblioteca fica presa a ele. A dos amigos começa só com os álbuns de exemplo, e nada passa de uma para a outra.
- **Um repositório à parte para os amigos.** A `main` do projeto vai ao ar em minutos, com o que ainda está em teste. O `ouvir-trilha/ouvir-trilha.github.io` só recebe uma versão que a pessoa viu e aprovou, montada por `tools/empacotar.py --site`.
- **A página de entrada** (`amigos/index.html`) diz logo no alto que a Trilha toca os arquivos de quem a usa e não vem com músicas. Mostra os passos do aparelho em que foi aberta, com os outros a um toque, e o que convém saber antes: o backup, os aparelhos conectados, o que vai para a internet e o que ainda está em teste no iPhone. Aberta dentro de outro app, diz em que navegador abrir. Não cita ninguém pelo nome, não leva ao projeto e não pede nada fora do site.
- **As imagens do Deezer não ficam guardadas na edição dos amigos.** O Deezer proíbe guardar imagens, e a exceção da 1.4 existe porque o app é pessoal e o dono pediu. Lá, elas aparecem direto do Deezer, só com internet, e os textos dizem isso. Na do dono, nada mudou.
- **Dois avisos ao conectar aparelhos, nas duas edições.** Conectar junta as duas bibliotecas, e desconectar não separa. Entre aparelhos da mesma pessoa, é o que se quer. Entre os de pessoas diferentes, as curtidas, as playlists e as estatísticas ficariam misturadas para sempre. A janela do código e a pergunta “Conectar aparelhos?” agora dizem isso, uma frase em cada. Não há confirmação nova.
- **O `trilha-<versão>-teste.zip` também leva a edição dos amigos,** porque é para eles. Antes, os textos dele mandavam para o endereço do dono.
- **O app para Android fica fora desta etapa:** o caminho dos amigos é o link.
- O banco, os backups, o protocolo de conexão e os projetos Android permanecem iguais aos da 2.2.2.

**Verificação**

- `tests/amigos.mjs` é novo, com 20 etapas: o que muda do projeto para o site, a página de entrada em 11 larguras e nos aparelhos imitados, o app que vai com ela e a edição do dono como era. Com a trava das imagens tirada de propósito, ele falha.
- Passaram os 13 grupos sem navegador e os 26 de tela, com a conexão WebRTC de verdade entre os dois navegadores. Algumas etapas de `situacoes`, `fluxo` e `verso`, em partes que não mudaram, falharam com três grupos rodando juntos e passaram ao ser repetidas.
- A 2.2.3 se conectou à 2.2.2, com a antiga no celular e depois no computador: 33 de 33 etapas nos dois casos.
- O Chromium aceita instalar a Trilha a partir da página de entrada, e o ícone abre em `/app/`.
- A página foi olhada no claro e no escuro, de 320 a 1440 px de largura; as janelas mudadas, em celulares de 320, 360 e 390 px e no computador.

**Limites da verificação**

- Nada foi conferido num iPhone nem num Android de verdade. O iPhone, o iPad e os navegadores de dentro de outros apps foram imitados só pelo nome que dão de si mesmos.
- O cartão do link só pode ser visto no WhatsApp depois que o site estiver no ar.

## Versão 2.3

**Pedido**

- Oito mudanças, escolhidas de um estudo com 16 ideias em que cada uma aparecia como era e como ficaria. As outras oito ficaram de fora.
- “Depois já pode publicar com tudo que é necessário para compartilhar com amigos”

**O que mudou no Modo CD**

- **A caixa abre.** Ao ouvir um CD, a tampa vira para a esquerda, pela lombada, com as faixas impressas por dentro. O disco solta do berço, sobe e vai para a bandeja, e a caixa fecha e sai. Voltar à Coleção é o mesmo caminho, ao contrário. Na estante, a caixa fica fechada e no meio: a ponta do disco ao lado dela e o gesto de puxá-la saíram, como a ideia propunha. Tocar na caixa abre o encarte, e quem põe o CD para tocar é o botão **Ouvir**.
- **O aparelho lê antes de tocar.** Com outro CD, a música de antes cala no toque. O disco assenta e começa a girar, o visor diz LENDO e depois quantas faixas e minutos ele tem, e a música sai do começo, uns 2,3 s depois do toque. Um toque em qualquer lugar pula a espera, e um botão faz o que ele faz. Não espera quem põe o CD que já está no aparelho, escolhe uma faixa no encarte, usa o teclado ou a Clássica, ou reduz o movimento.
- **No fim do CD, o disco freia.** Antes, a primeira faixa tomava o lugar da última, pausada, e um aviso branco cobria o disco. Agora a última continua na tela, a impressão para de pé, o visor conta o que o CD tem, e **Tocar de novo** ocupa o lugar do verso. Vale para álbuns, playlists, Curtidas e mixes, em Tocando. Nas outras telas, o aviso continua.
- **O miolo do disco é transparente,** com o furo, o anel de empilhar e uma faixa espelhada estreita, nas medidas de um CD. O eixo do aparelho tem três presilhas claras. A imagem do disco ficou 17% menor.
- **Os sons do aparelho:** a caixa, o disco que solta e assenta, o motor, a lente, as teclas e o freio, feitos na hora, sem nenhum arquivo. **Ajustes → Interface ao abrir → Sons do aparelho** liga e desliga, e a chave vem desligada.

**O que mudou no app inteiro**

- **A capa viaja.** Do cartão que a pessoa abriu, ela vai até o alto da tela dele, em 0,4 s, e do mini player até **Tocando agora**. Voltar é o mesmo caminho.
- **Cartões e músicas respondem ao dedo.** Com o dedo parado, o cartão encolhe e escurece, e a linha ganha um fundo, antes de a outra tela aparecer. Encostar para rolar não acende nada.
- **Mais músicas à vista.** Ao abrir um álbum, um artista, uma playlist ou as Curtidas no celular, a capa é menor e o cabeçalho, mais junto. Antes de rolar, cabem 4 músicas inteiras em 360 × 780, e cabia 1; em 390 × 844, 5, e cabiam 2; em 412 × 915, 6, e cabiam 3.
- **Na página dos amigos,** as imagens foram refeitas. A do Modo CD mostra a caixa aberta, com o disco solto do berço, porque na estante ela agora fica fechada: `tools/telas.mjs` para a passagem nesse quadro.

**Decisões**

- **A espera é da música, e não da animação.** O player abre o arquivo enquanto o disco é lido e conta o tempo por conta própria. Se a cena atrasa num celular ocupado, a música entra na hora combinada, e o som do motor se encurta para acabar antes dela.
- **O que fica guardado, no fim do CD, é o começo dele.** Quem fecha a Trilha ali a encontra na primeira faixa, pausada, como antes.
- **Os sons ficam prontos e desligados.** São o maior risco do estudo, que já recomendava deixá-los de fora se atrapalhassem. A página passa a ter duas saídas de som, e só um celular de verdade mostra se a segunda pausa a música, muda o volume ou mexe na notificação. Com a chave desligada, a segunda saída nem se abre. O roteiro da prova está em `docs/ARQUITETURA.md`, 15.12.
- **Nada soa por cima da música.** Os sons só existem com ela parada, e o que ainda soar se cala em 8 ms quando ela começa.
- **A viagem da capa é uma cópia por cima da tela.** Por baixo, a outra tela já está lá e já responde ao toque. Rolar, tocar ou sair acaba com ela na hora. Sem o cartão ou a capa à vista, a troca é a de sempre.
- **No celular, a palavra “Álbum” em cima do nome saiu da vista** para dar lugar às músicas. Os leitores de tela continuam a dizê-la.
- No caminho, três defeitos antigos saíram. A prévia do Modo CD em Ajustes mostrava um círculo escuro no lugar do disco. Em Tocando, um álbum sem capa deixava um vão antes do nome. E, no motor do Safari, o reflexo da caixa na mesa saía inteiro, de cabeça para baixo, por cima do nome e dos botões: lá, ela fica sem ele.
- O banco, os backups, o protocolo de conexão e os projetos Android permanecem iguais aos da 2.2.3.

**Verificação**

- `tests/ouvir-cd.mjs` é novo, com 28 etapas: põe um CD, espera a leitura, vai até o fim dele e anota tudo o que sai das duas saídas de som, contra o relógio da música. Os outros testes ganharam mais 10 etapas: quantas músicas se veem ao abrir um álbum, a resposta ao dedo, a viagem da capa, parada no começo e no fim de cada caminho, a caixa quadro a quadro, e o CD que ainda ia ser lido com a janela escondida. Com o app da 2.2.3, elas falham, menos uma: a que confere que nada viaja com o movimento reduzido.
- Passaram os 13 grupos sem navegador e os 27 de tela, com a conexão WebRTC de verdade entre os dois navegadores: entre eles, 108 etapas de ponta a ponta, 141 de situações de uso e 33 de aparelhos conectados. Três etapas de `playlists` e `verso`, em partes que não mudaram, falharam com o computador sobrecarregado e passaram ao ser repetidas.
- Rodar tudo junto mostrou defeitos que não apareciam com o computador livre, como num celular ocupado, e todos saíram: o som do motor encostava na primeira nota; a vigia do player tomava o silêncio da leitura por uma falha do som; e, durante a viagem da capa, a tela que saía repetia os nomes internos da que entrava.
- Com 606 álbuns na tela e o processador quatro vezes mais lento, um álbum leva 97 ms para começar a aparecer, e levava 78. A volta leva 406 ms, e levava 420.
- As telas foram olhadas no claro e no escuro, em celulares em pé e deitados, em tablets e no computador. A caixa que abre foi olhada quadro a quadro, também com uma capa em mosaico, um nome enorme e um rótulo que ainda não estava pronto.
- No WebKitGTK 2.52.6, que usa o motor do Safari, passaram a caixa que abre e fecha, a leitura (a música entrou 2,3 s depois do toque), o fim do CD, os sons ligados e a capa que viaja. Foi lá que apareceu o reflexo inteiro, e o brilho do disco que chegava atrasado na primeira caixa aberta.

**Limites da verificação**

- Nada foi conferido num celular de verdade: a vibração, a fluidez, a bateria e, sobretudo, os sons ao lado da música. O ambiente também não permitia baixar o emulador do Android.
- Ninguém ouviu os sons. Eles foram medidos, no volume e no tempo.
- O motor do Safari no Linux não é um iPhone.

## Versão 2.4

**Pedido**

- “Agora trabalhe em otimizar o app, além disso o reflexo dos CDs está estático altere isso”. O app dava travadas, e mais na estante, ao mudar de CD.
- “as animações precisam ser muito bonitas, fluidas e otimizadas”. A passagem entre Coleção e Tocando estava “meio dura”.
- “quando eu volto de tocando para a coleção, ele guarda o cd de volta, mesmo o cd ainda tocando”.

**O que mudou**

- **A estante anda sozinha.** Quando o dedo solta, o caminho das caixas já está calculado, e quem as move é o navegador. Montar o próximo CD, trocar o nome e desenhar o rótulo não seguram mais o movimento. O que pode esperar (o rótulo do disco guardado e as capas dos próximos) só é feito com ela parada, em pedaços curtos.
- **A cor do fundo passa com o dedo**, de um CD para o outro, sem a tela inteira ser pintada de novo a cada quadro.
- **O reflexo se move.** No plástico da caixa, a luz corre para o lado contrário quando ela gira e passeia devagar na do meio. No disco, dois pares de leques de cor balançam por cima da tinta enquanto ele toca, e mudam de lugar quando o dedo o puxa e quando ele viaja.
- **O CD que toca fica no aparelho.** De volta à Coleção, o disco desce girando até o player pequeno e continua ali, com a luz. **Tocando** faz o caminho ao contrário: o disco, o nome e os botões vão de um lugar ao outro, sem parar. Só outro CD o tira do aparelho.
- **Ao ouvir um CD,** o disco sai da caixa numa curva só, e o do CD de antes se apaga com o player pequeno.
- **As listas de músicas** são montadas em grupos, com uma folga maior: rolar pede menos trabalho.

**Decisões**

- **O giro do disco é do navegador.** Em velocidade constante, a página não faz nada por quadro: o disco gira igual com ela ocupada. O arranque e o freio continuam calculados, porque mudam de velocidade a cada instante.
- **Nada do que muda a cada quadro é uma variável do CSS.** Era o que fazia o navegador recalcular o estilo de tudo e pintar a tela inteira.
- **A luz da caixa para depois de um minuto** com a estante parada, para não gastar bateria. A do disco para com a música.
- **Com o movimento reduzido,** a luz fica parada, e as telas trocam na hora, como antes.
- O banco, os backups, o protocolo de conexão e os projetos Android permanecem iguais aos da 2.3.

**Verificação**

- **As medidas,** contra a 2.3, na mesma máquina, com o processador quatro vezes mais lento, a tela de um celular, 60 álbuns com capa e a mediana de quatro rodadas:

| | 2.3 | 2.4 |
|---|---|---|
| Passar 12 CDs, um por vez: trabalho da página | 7,5 s | 3,8 s |
| … vezes em que ela travou por mais de 50 ms | 10 | 0 |
| … quadros mostrados sem a parte que dependia da página | 526 | 27 |
| Pôr um CD para tocar: trabalho da página | 3,0 s | 1,3 s |
| … a travada maior | 332 ms | 150 ms |
| O disco girando por 5 s: trabalho da página | 2,3 s | 0,6 s |
| De Coleção para Tocando: trabalho da página | 0,80 s | 0,45 s |
| De Tocando para Coleção: a travada maior | 76 ms | 56 ms |
| Rolar a lista de músicas: trabalho da página | 3,7 s | 2,1 s |

- Abrir o app, rolar os álbuns e o Início e a memória do JavaScript ficaram iguais (0,43 s para abrir, contra 0,44 s).
- **Quadro a quadro:** cada passagem foi filmada a 60 quadros por segundo, no celular e no computador, e olhada em velocidade normal: a estante, a caixa que abre, a ida e a volta entre Coleção e Tocando, o encarte, o disco puxado e trocado, e a capa que viaja na Clássica.
- **`tests/passagens.mjs` tem 12 etapas.** São novas a do disco que vai ao mini player, a da caixa que abre para outro CD e a da estante que anda sem a página e para na mão. Com o app da 2.3, cinco das doze falham. O giro sem trabalho por quadro e a luz que balança são conferidos em `tests/fluxo.mjs`.
- Passaram os grupos sem navegador e os de tela. Três etapas que usam uma pasta vinculada (uma de `e2e` e duas de `repetidas`) não puderam correr: naquele computador, o Chromium fecha sozinho nelas, e também com a 2.3. Uma etapa de `playlists` falha às vezes nas duas versões, em partes que não mudaram.
- No motor do Safari (WebKit) e no Firefox, a estante anda, a caixa abre, e o disco vai e volta, sem erros.

**Limites da verificação**

- Nada foi conferido num celular de verdade: a fluidez em 120 quadros por segundo, a bateria e a memória.
- As medidas são de um computador com o processador quatro vezes mais lento e a tela de um celular. Servem para comparar a 2.4 com a 2.3, e não para dizer quantos quadros um celular mostra.

## Versão 2.4.1

**Pedido**

- “O brilho do cd agora ta mexendo sozinho loucamente”. Era a caixa da estante.

**O que mudou**

- **O reflexo da caixa para junto com ela.** Ele só anda quando a caixa anda: no dedo ou girando até o lugar dela. Com a estante parada, nada nela se mexe.
- O balanço da luz no disco que toca, a estante, a volta à Coleção e o resto da 2.4 continuam iguais.

**A causa**

- Não havia animação reiniciada nem duas ao mesmo tempo: a luz fazia o que a 2.4 mandava. Na caixa do meio, ela ia e voltava sozinha por um minuto, e o minuto recomeçava a cada CD. No fim da 2.4, o caminho dela dobrou, para aparecer mais no vídeo: numa caixa de 267 px, a luz cruzava 105 px a cada 4,5 s. O vídeo tinha poucos segundos, e nele não se via que ela não parava.

**Verificação**

- **A luz, medida em tempo real** num celular emulado: com a estante parada por 14 s, e por mais 20 s com a música tocando e mudando, ela não anda nada (na 2.4, andava 320 e 444 px). Com o dedo tremendo 2 px em cima da caixa, anda no máximo 1 px. Ao passar um CD, corre com a caixa e chega com ela.
- `tests/passagens.mjs` agora olha a estante parada, quadro a quadro, com e sem música: nada nas caixas pode se mexer. Com o app da 2.4, as duas etapas falham.
- Os 27 grupos de tela rodaram de novo. Continuam sem correr, também com a 2.3, as três etapas que usam uma pasta vinculada. Uma etapa de `playlists` e uma de `segundo-plano` falharam na primeira vez, por causa do computador dos testes, e passaram ao ser repetidas duas vezes.
- A estante parada e em movimento foi filmada e olhada em velocidade normal, no celular e no computador.

**Limites da verificação**

- Nada foi conferido num celular de verdade.

## Versão 2.5

**Pedido**

- “O efeito precisa ser muito bonito, realista e reagir de forma correta”.
- “Ao mesmo tempo precisa ser sutil, nada extravagante”.

**O que mudou**

- **O brilho na caixa é o reflexo de uma janela.** Ele entra pela esquerda, tem uma borda nítida em diagonal e se desfaz para baixo. A capa e o título continuam legíveis.
- **Ele reage como numa caixa de verdade.** Quando a caixa vira, o reflexo vai para o mesmo lado, à frente dela, e sai pela borda. No CD que chega, ele entra pela borda e para junto com a caixa. Vai com o dedo, sem atraso. Parada a estante, nada se mexe.
- **Ao abrir a caixa,** o reflexo sai da tampa assim que ela começa a virar, e volta quando ela se fecha.
- **O disco pega a mesma luz.** As cores apontam para uma lâmpada só, acima dele. Enquanto ele toca, balançam menos do que antes e todas juntas. Quando o disco sai do lugar, elas viram para continuar apontando para a lâmpada.

**O que estava errado**

- Na 2.4 e na 2.4.1, a luz da caixa corria para o lado contrário ao da caixa e devagar demais: andava um quinto de uma caixa por CD. Quando um espelho plano vira um ângulo, o que se vê nele vira o dobro: o reflexo vai para o mesmo lado da caixa, umas quatro caixas por CD. Uma estante desenhada raio a raio, com uma janela atrás de quem olha, serviu de modelo para o desenho e para o caminho.

**Verificação**

- **O peso**, na mesma máquina e uma versão depois da outra, seis vezes: passar um CD por vez ocupa a página o mesmo tempo que na 2.4.1, com os mesmos quadros perdidos. Num primeiro desenho, com a faixa de luz em todas as caixas, juntar as camadas custava o dobro: agora ela só existe nas caixas que veem a janela. O disco girando ficou um pouco mais leve.
- `tests/passagens.mjs` confere o lado para onde a luz vai e que nada nas caixas se mexe com a estante parada, com e sem música. `tests/fluxo.mjs` confere a luz do disco.
- A estante, a caixa que abre, o disco puxado, a troca de disco e a volta à Coleção foram filmadas e olhadas no celular e no computador, no claro e no escuro.
- **A luz, medida em tempo real** num celular emulado: com a estante parada por 14 s, e por mais 20 s com a música tocando e mudando, ela não anda nada. Ao passar um CD, sai para o lado da caixa e entra na próxima sem nunca voltar atrás. Com o dedo tremendo sobre a caixa, a luz tremia quatro vezes mais do que ele: agora a estante tem uma folga de 1,5 px, e só um tremor maior do que isso aparece.
- No WebKit, o motor do Safari, a estante, a caixa que abre e o disco aparecem iguais aos do Chromium, sem erros.
- Os 27 grupos de tela rodaram, e 12 dos 13 testes sem navegador passaram. O das etiquetas (`tags`), que precisa de arquivos de áudio e não tem relação com a luz, não foi repetido. Continuam sem correr as três etapas que usam uma pasta vinculada, como nas versões anteriores. Uma etapa de `encarte`, uma de `amigos` e uma de `segundo-plano` falharam numa das vezes, por causa do computador dos testes, e passaram ao ser repetidas.

**Limites da verificação**

- A beleza do efeito foi julgada em telas simuladas, e não na mão, num celular.

## Versão 2.5.1

**Pedido**

- “Quero mais forte”, sobre a luz dos CDs, depois de ver a 2.5 no celular.
- “Verifique também o realismo”.

**O que mudou**

- **O reflexo da caixa ficou quase duas vezes mais forte.** Junto da borda, a luz foi de 17% para 30%. Numa capa clara, em que ela quase não aparece, é o resto da tampa que ficou um pouco mais escuro.
- **Ele atravessa a caixa inteira, também a lombada.** Na 2.5, a luz parava onde a capa começa e parecia impressa nela.
- **Por dentro, a luz é quase igual,** como o céu numa janela. Antes, ela só brilhava junto da borda, como num botão de vidro desenhado.
- **As cores do disco também estão mais fortes** enquanto ele toca: de 50% para 70%. Parado, ficam nos 50%: num disco de verdade, elas vêm do metal, por baixo da tinta, e não clareiam o título.
- O caminho do reflexo e o balanço do disco são os da 2.5.

**Como o realismo foi verificado**

- **Com fotos** de caixas e discos de verdade. Nelas, a luz passa da lombada para a capa sem parar, as bordas brilham sempre, e as cores do disco saem do centro em leques. As bordas e os leques já estavam certos.
- **Com a física do poliestireno.** Cada face reflete uns 5%, e a tampa tem duas. Somar 10% de uma janela clara a uma capa escura dá, na tela, o mesmo tom dos 30% usados aqui. Uma janela a 3 m, vista por quem olha a caixa a meio metro, tem a borda borrada em uns 2% da caixa: é a medida da borda.
- **Uma barra no meio da janela** foi testada e ficou de fora: competia com a capa.

**Verificação**

- Rodaram os grupos que passam pela luz: `passagens`, `encarte`, `fluxo`, `ouvir-cd`, `modo-cd`, `verso` e `atualizacao`. Todos passaram. Uma etapa de som de `ouvir-cd` falhou uma vez, por causa do computador dos testes, e passou nas três repetições. O resto do app é o da 2.5.
- **O peso** foi medido de novo, seis vezes, ao lado da 2.5: passar os CDs, voltar por eles e deixar o disco girando custam o mesmo.
- A luz some inteira antes de a caixa chegar ao lado: nenhuma caixa muda de tom quando a estante para.
- A estante, a caixa que abre e o disco foram filmados e olhados no celular e no computador, no claro e no escuro, e fotografados no WebKit, o motor do Safari.

**Limites da verificação**

- A força foi escolhida em telas simuladas. Quem decide se ficou boa é a pessoa, no celular dela.

## Versão 2.5.2

**Pedido.** “Realize as alterações no código e publique”, depois da comparação das auditorias com a 2.5.1.

**Biblioteca e dados**

- A importação distingue avulsos com o mesmo nome e tamanho, caminhos que diferem por maiúsculas, arquivos temporários e pastas vinculadas. Usa um resumo do conteúdo quando disponível. Ao reler uma pasta, procura também letras e capas novas.
- A cópia do áudio, sua ficha e a mudança da letra entram na mesma transação. Uma leitura cancelada não deve repor o que a pessoa removeu. A substituição que falha preserva a cópia anterior. O app avisa sobre erros ao gravar playlists, apagar dados e abrir arquivos enviados pelo sistema.
- Backups e aparelhos conectados conferem a identidade das músicas antes de aplicar curtidas, contagens e playlists. O diário processa as escritas em sequência para evitar contar a mesma audição duas vezes. A limpeza do histórico inclui os registros, as contagens e as tocadas recentemente.
- A leitura preserva vários artistas de um M4A, vários gêneros das tags e as linhas de arquivos LRC separados por CR. Uma troca de arquivo invalida a comparação de cópias anterior.

**Reprodução e telas**

- A fila exibida e os comandos por posição consideram as mesmas músicas no aleatório. Foram revistos a remoção da origem da fila, o salto em ordem normal, o áudio depois de trocar o arquivo e o fim de um CD de faixa única.
- O editor de playlists preserva edições concorrentes ao desfazer. As prévias acompanham volume, pausa, temporizador e troca de aba. A busca, a tela inicial, o nome na fila e o Mix do dia acompanham o que está em exibição. O equalizador grava as mudanças em sequência.
- O Modo CD trata a estante vazia, cancela movimentos pendentes ao trocar de coleção, mantém a busca e o foco ao digitar depressa e estende o reflexo até o fim do movimento da tampa. O mini player pode usar a capa já na abertura da coleção.
- O serviço de atualização espera o pacote completo antes de trocar a versão. Se um arquivo faltar, pode abrir a cópia anterior. A inicialização detecta módulos incompatíveis entregues pelo serviço antigo e oferece recarregar antes de abrir a biblioteca.

**Verificação**

- Passaram 17 casos da primeira auditoria, 52 casos e controles da segunda, sete cenários da estante e dois do reflexo. Incluem a interrupção de uma gravação no IndexedDB e uma edição durante a limpeza da biblioteca.
- A bateria geral passou por 40 grupos. Nas repetições dirigidas passaram as 108 etapas de ponta a ponta, os 13 grupos sem navegador, as 39 etapas de ordem, as 27 de navegação, os cenários de pasta no Android, disco cheio e desenho das capas, além de Fluxo, encarte e atualização. As medições de desempenho usaram 20 mil músicas sintéticas.
- A atualização a partir da 2.3 e da 2.5.1 foi exercitada no mesmo endereço local, com e sem falhas de rede. Nos 14 cenários, depois da recuperação, as duas músicas, a curtida e a playlist de teste continuaram disponíveis e a reprodução offline funcionou. Na primeira abertura com o serviço antigo e rede interrompida pode ser necessário recarregar.
- A comunicação com a 2.5.1 passou nas 33 etapas em cada sentido, com canal de dados simulado e relay local.

**Limites da verificação**

- O Chromium de teste não expôs a página interna de diagnóstico de mídia. Passaram as 15 etapas de segundo plano no computador. As cinco de sessão de mídia com a tela apagada ficaram sem confirmação. O transporte WebRTC em rede real e o Android físico também ficaram sem verificação.
- O site pessoal recebeu as mudanças de código. Os projetos Android e a edição pública dos amigos ficaram fora desta publicação.

## Versão 2.6

**Pedido**

Incorporar as propostas de atualização do player, exceto a 8 e a 11, preservando o que já funcionava. Resolver também a dificuldade de voltar uma faixa no Modo CD e conferir o que acontece ao escolher novamente um CD.

**O que mudou**

- **Anterior** reiniciava a música depois de três segundos, apesar de o gesto sobre o disco voltar uma faixa. Na faixa 2 aos 12 segundos, o botão deixava a mesma faixa no início. No Modo CD, botão, atalho e comando de mídia agora voltam uma faixa com um comando. Na primeira faixa sem anterior, a música recomeça. Depois do fim do disco, a última fica pronta no início. A Clássica conserva o reinício no botão.
- Olhar outra caixa na estante preserva a música. Ao tocar outro CD e depois recolocar o anterior com **Ouvir**, ele começa pela primeira faixa em ordem normal. Escolher uma faixa no encarte continua levando direto a ela. A Trilha não guarda uma posição de retomada por álbum.
- **Visor (6)**. Números de sete segmentos mostram a faixa e o tempo. A fileira realça a faixa atual e apaga as anteriores. No aleatório, a fileira acompanha o que já tocou. O tempo pisca na pausa, exceto com movimento reduzido.
- **Tampa (10)**. Uma tampa transparente fecha sobre o disco durante a leitura. O reflexo dela fica parado enquanto o disco gira. O clique segue a preferência dos sons do aparelho, termina antes da música e cabe no tempo que a leitura já usava.
- **Mini player (15)**. Na Clássica do celular, arrastar para a esquerda avança e para a direita volta uma faixa. A capa e o título ainda abrem **Tocando agora** com um toque. O título ganhou o espaço do **+**, que continua em **Tocando agora**. Adicionar também está no menu.
- **Ajustes (16)**. Cada linha contém um estado ou um resumo. Toque para abrir os controles da seção. O redesenho conserva as seções abertas nessa visita. Após conectar um aparelho, a seção dele abre sozinha. O equalizador mantém a página própria.
- As propostas 1 a 5, 7, 9 e 12 a 14 já tinham correspondentes na 2.5.2. As propostas 8 e 11 ficaram de fora.

**Verificação**

- Comparação do botão **Anterior** com a 2.5.2, usando a segunda faixa aos 12 segundos. Os seis casos de `tests/novidades-26.mjs` conferem reprodução, pausa, gestos nos dois sentidos, movimento reduzido, visor, tampa, Ajustes e a diferença entre Clássica e Modo CD.
- As 29 etapas de `tests/ouvir-cd.mjs` incluem a volta ao CD que ainda estava no aparelho e a volta a um CD que foi substituído. A medição conjunta dos efeitos apontou um pico alto durante o teste. O novo clique recebeu uma batida mais leve e espaçada. As medições foram repetidas.
- A bateria geral foi executada antes e depois. Os testes que operam controles de Ajustes agora abrem a respectiva seção. Os casos de download foram repetidos no diretório temporário padrão do navegador. Passaram as 108 etapas de ponta a ponta, as 64 de versos e telas, as 33 de aparelhos e as duas baterias adicionais da 2.5.2, de 17 e 52 casos.

**Limites**

- O Chromium de teste não oferece o painel interno usado para observar a sessão de mídia no celular. As cinco verificações dependentes dele ficaram sem confirmação, como na 2.5.2. As 15 de segundo plano no computador passaram.
- Houve emulação de telas e toque e uso de um canal de dados simulado entre aparelhos. Faltou testar em telefone físico, ouvir o clique no Android e verificar o transporte WebRTC real. Os projetos Android e o site dos amigos ficaram fora desta publicação.

## Versão 2.7

**Pedido.** O visor e a tampa da 2.6 “não ficaram muito bons”. A pessoa os queria como na prévia do estudo de 29 de dezembro (ideias 6 e 10), e, antes disso, um relato de como a 2.6 estava.

**O que havia na 2.6, medido contra a prévia**

- O visor subia 52 px sobre o disco e cobria metade do nome do artista. Os algarismos eram traços finos, sem os segmentos apagados, e **Lendo** e o total do CD eram um texto pequeno numa caixa vazia. Cabiam 10 faixas. Uma música que ainda abria aparecia como **Pausa**, piscando.
- A tampa era 1,4% maior que o disco, sem aro: parada, quase não se via. Fechava com o disco já girando, nunca aparecia aberta, e, no arrasto, o disco saía por baixo dela fechada.

**O que mudou**

- **O visor** desceu para fora do disco: cobre só a borda, abaixo do que está escrito. Os segmentos são polígonos cheios, com os apagados quase invisíveis. **Lendo**, com traços, e **Faixas** e **Tempo total** usam os mesmos segmentos. A fileira vai até 15 faixas. O tempo pisca uma vez por segundo, só com a música em pausa.
- **O espaço dele** sai do vão embaixo do disco. Em celulares em pé, o disco e o título ficaram do mesmo tamanho e o disco subiu uns 20 px. No computador e com o celular deitado, o disco diminuiu cerca de 9%. Deitado, ou em pé com até 640 px de altura, a fileira das faixas não aparece.
- **A tampa** tem 9% a mais que o disco e o aro à vista. Fica em pé enquanto o disco vem da caixa, espera 90 ms, desce em 250 ms com um quique curto, e só então o disco gira e o aparelho lê. A música passou a entrar 0,34 s mais tarde, uns 2,6 s depois do toque, como na prévia. Um toque continua pulando a espera.
- **No arrasto**, a tampa abre com o dedo quando o próximo é outro CD. Entre faixas do mesmo CD, ela vai junto com o disco, que só cede um pouco. Pelos botões, ela abre, os discos se trocam, e ela fecha.
- **O reflexo** da tampa é a mesma janela das caixas da Coleção, com a mesma inclinação e a mesma força. Só se mexe enquanto a tampa se mexe.

**Verificação**

- Filmes quadro a quadro, a 60 por segundo, da caixa que abre, do arrasto e da troca, lado a lado com a prévia, no celular, no computador e nos dois temas.
- `ouvir-cd` confere, quadro a quadro, que o disco só gira com a tampa fechada. `passagens` confere a tampa no arrasto e na troca, e que ela termina sem animação nem estilo. `fluxo:telas` confere o visor em todas as telas.

**Limites**

- Faltou um telefone de verdade. As etapas de pasta vinculada não correm na máquina de testes: o Chromium dela fecha sozinho ao ler do banco o vínculo de um arquivo, também numa página em branco. O site dos amigos passa da 2.5.1 direto para esta.

## Versão 2.8

**Pedido.** Refazer também o player pequeno e os Ajustes da 2.6, como no estudo (ideias 15 e 16). Depois, usando a 2.7: “quando eu avançava faixa, às vezes avança várias”, no Modo CD; e “quando eu clicasse para ouvir um CD ele começasse da primeira música”, porque alguns CDs nunca ouvidos abriam em outra. O aleatório estava ligado; ao desligá-lo, “fui pular de faixa e pulou de CD”.

**Por que avançava várias**

Cada jeito de avançar foi contado na 2.5.1, na 2.6 e na 2.7, com as mesmas doze músicas (`tests/avancar.mjs`). As três se comportam igual. Um toque simples anda uma em todos: botões da Clássica, de **Tocando agora** e do Modo CD, setas, disco arrastado, mini player, música ainda abrindo, celular seis vezes mais lento. Andava mais de uma quando:

- o aleatório tinha ficado ligado. Ele continua ligado depois de fechar a Trilha, e o número no visor salta de uma faixa para outra. Pôr um CD também começava por uma sorteada. É o que melhor explica as duas queixas;
- havia no caminho uma música que o navegador não toca (ALAC num Android, por exemplo). Ela era saltada sem nenhum aviso, também quando era a primeira do CD;
- a música acabava no instante do toque: entrava a seguinte, e o toque ainda andava mais uma;
- o fone ou o teclado de mídia mandava o mesmo comando duas vezes;
- **Shift + seta**, ou **Enter** num botão de avançar, ficava segurado: até doze músicas;
- um arquivo falhava uma vez ao abrir: era saltado sem outra tentativa.

**Por que pulava de CD**

**Tocar tudo no aleatório** põe a coleção inteira na lista. Desligar o aleatório mantinha essa lista e devolvia a ordem dela, a da tela **Músicas**: por nome, por data ou pelo artista de cada faixa. A música seguinte podia ser de outro CD, com o visor mostrando a faixa 2 de 12.

**O que mudou**

- **Um comando anda uma música.** Os quatro últimos casos têm conserto na causa. Três toques rápidos continuam andando três.
- **Ouvir começa da primeira música**, na ordem do disco e da faixa. Com o aleatório ligado, só as outras vêm sorteadas. O CD que já está no aparelho continua de onde estava, e tocar numa faixa do encarte continua tocando essa faixa.
- **Próxima segue o CD do aparelho.** No Modo CD, sem o aleatório, a coleção inteira toca um CD de cada vez, faixa por faixa. Depois da última, vem o CD seguinte da lista. Num CD posto com **Ouvir**, ele para no fim, como antes. Vale para o botão, o disco, o fone e a tela bloqueada. Quem já estava com o aleatório desligado pela 2.7 também passa a seguir o CD ao abrir a 2.8. Na Clássica, a lista continua na ordem dela.
- **A música que não toca neste navegador diz isso**: um aviso, uma vez de cada, quando fica para trás, e uma linha apagada no encarte, com o motivo.
- **Mini player (15).** A capa e o nome acompanham o dedo, e a música seguinte entra ao lado, com a capa e o nome dela, pelo mesmo gesto. Solto no meio, volta. Na ponta da lista, resiste. Só anda uma por gesto, e só se a música ainda for a do começo dele.
- **Ajustes (16).** Uma lista curta de nove linhas, cada uma com o estado do momento, e cada parte numa página própria, com Voltar para a mesma linha. No computador, a lista fica à esquerda e a parte, à direita. A sanfona da 2.6 saiu.

**Verificação**

- `avancar` (nova, 26 etapas) falha na 2.7 nos casos acima e passa aqui. `novidades-26` confere o mini player com o dedo e as nove partes de Ajustes, no celular e no computador.
- A bateria geral, no Chromium.

**Limites**

- Faltou um telefone de verdade, com fone sem fio e tela bloqueada: os comandos de mídia foram simulados. O aleatório continua ligado depois de fechar a Trilha, como antes.

## Versão 2.8.1

**O problema.** No título grande do Modo CD, o acento das maiúsculas saía cortado em cima: o Ú de “Último”, o Ô de “Ônibus”. Já era assim na 2.5.1.

**Por quê.** Na fonte, o acento de uma maiúscula sobe até 0,96 do corpo, e a linha do título tem 1,02: faltava até um décimo do corpo em cima, e o título corta o que passa da caixa dele. A última letra também perdia um fio do lado direito, porque o espaço entre as letras é negativo.

**O que mudou.** O título ganhou uma folga por dentro, descontada na margem: a tinta aparece inteira, e nada sai do lugar. O mesmo no nome do CD na Coleção e no encarte, no nome da página de um álbum e em **Tocando agora**.

**Verificação.** `tests/acentos.mjs` (nova) mede cada letra pela fonte, contra a caixa do título e tudo em volta que corta: seis nomes com Á, À, Â, Ã, É, Ê, Í, Ó, Ô, Õ, Ú, Ü, Ç e as letras que descem, curtos e de três linhas, em cinco formas de tela.

## Versão 2.8.2

**O pedido.** "Os sons de troca de disco na coleção não são necessários, e os outros estão muitos altos", depois de ouvir os sons do aparelho no celular.

**O que mudou.**

- **Passar os CDs na Coleção não faz som.** Saiu o das caixas que se encostavam (`caixa`). O movimento e o toque leve da vibração são os mesmos. Encostar o dedo na estante também já não abre a saída de som.
- **Os outros ficaram de 10 a 16 dB mais baixos**, o que o ouvido percebe como metade a um terço do volume. Desceram mais os que saltavam: o disco que assenta (16), o motor (15), a caixa que abre (14) e o freio (13). A trava, a lente, o disco que solta e a tampa do aparelho desceram 10.
- **Ficaram parelhos.** Entre o mais forte e o mais fraco havia 13 dB, e agora há 7; sem as teclas, que são o som mais comum e o mais baixo de todos, 4.
- **Saiu o limitador**, que não tem mais o que segurar e deixava o primeiro som mais fraco que os seguintes.

**Decisões que não devem mudar sem motivo.** A pessoa não deu um número. Se pedir mais ou menos, mude só `ALL`, em `js/ruidos.js`. O volume da música, a chave em Ajustes e a escolha que a pessoa fez nela não mudaram.

**Verificação.** `tests/ouvir-cd.mjs` mede cada som com o peso que o ouvido dá a cada frequência, inteiro e só com o que sai do alto-falante de um celular, e passa os CDs no dedo, num arremesso e pelo teclado sem ouvir nada. O que já conferia segue valendo: com a música tocando, nada soa.

**O que não foi.** O volume num celular de verdade: quem o julga é a pessoa.

## Versão 2.8.3

**O pedido.** "Faça uma busca ampla por bugs e problemas no app", com a 2.8.2 no ar.

**Como foi procurado.** O código de tocar, da biblioteca, da sincronização, do uso sem internet e das telas foi quase todo lido. Um teste que toca ao acaso (`tests/estresse.mjs`) ganhou, numa cópia de trabalho, o Modo CD em cinco formatos de tela e a biblioteca vazia, e deu mais de 16 mil toques. Cada erro foi repetido na 2.8.2 antes de ser corrigido.

**O que estava errado, e como ficou**

- **Uma música corrigida no computador virava duas no celular** (desde a 2.5.2). Com o conteúdo diferente, a cópia do celular era tomada por outra música: a versão corrigida chegava ao lado da antiga. Pior: até os dois se conectarem direto, uma playlist mudada no celular **perdia essa música no computador**, e a curtida e a escuta feitas ali não chegavam. Agora a corrigida entra no lugar da antiga, com a curtida, a contagem, o lugar nas playlists e a letra escolhida no celular. Quem já tinha as duas fica com uma só na próxima conexão direta. Vale com a 2.8.3 nos dois aparelhos; com ela num só, nada piora (conferido nas quatro combinações com a 2.8.2).
- **Com nada tocado ainda, Tocar ignorava a fila.** Quem punha músicas na fila e apertava **Tocar** ouvia outra, da biblioteca, antes delas. Agora começa pela fila.
- **Ouvir num CD que este navegador não toca** (só com ALAC, por exemplo) fazia a cena toda, e a tela ia para **Tocando** com o CD de antes. Agora só aparece o aviso com o motivo, e nada sai do lugar.
- **"Abrir com" e uma seleção de Músicas, no Modo CD,** seguiam a ordem dos CDs, e não a escolhida. Abrindo três arquivos, um podia não tocar. Desde a 2.8, só a coleção inteira devia tocar assim.
- **Ver músicas de exemplo** demora um instante, e trazia de volta para o Início quem já tinha ido para outra tela.

**Nos testes**

- `segundo-plano` conferia se a página estava escondida sem esperar o navegador avisar: falhava em 7 de 8 voltas na máquina de testes. Agora espera, e nenhuma falhou em 8. `navegar` também espera a barra do alto acabar de trocar de nome.
- A etapa de pasta vinculada fecha o Chromium de teste, também numa página em branco. No Chrome 159 e no Edge 159 de verdade, a mesma leitura funciona, e as 108 etapas de `e2e` passam.
- O básico passou também no **Firefox** (a primeira vez) e no **WebKit**, o motor do Safari, no Linux: importar, todas as telas da Clássica, tocar, **Ouvir** no Modo CD, uma curva do equalizador e recarregar, em janela de computador e de celular.

**Ficou como estava, de propósito**

| O que | Por quê |
| --- | --- |
| Os botões de tocar da Clássica começam por uma sorteada com o aleatório ligado | O pedido da 2.8 foi sobre pôr um CD. É escolha da pessoa |
| A primeira leitura de uma pasta grande lê cada arquivo inteiro | É a conferência da 2.5.2. Em 12 arquivos de 30 MB, 363 MB lidos, contra 3 MB na 2.5.1 |
| Música que entrou antes da 2.5.2 não tem essa conferência | Uma correção feita nela no computador não chega ao celular |
| Adicionar outra pasta interrompe a que está entrando | Um aviso diz isso. A regra é antiga (`docs/ARQUITETURA.md`, 3) |
| Um nome de 300 letras sem nenhum espaço passa por cima do visor | Só acontece com um nome inventado |

**Verificação.** `tests/sync.test.mjs` ganhou 11 conferências, e `tests/revisao-283.mjs` é nova; as duas falham na 2.8.2. A bateria inteira, e `aparelhos` com a 2.8.2 em cada um dos lados.

**O que não foi.** Um celular de verdade, com fone sem fio e tela bloqueada, um iPhone e o Safari.

## Versão 2.8.4

**Receber com a Trilha fora da tela.** O recebimento no celular instalado pelo Chrome podia parar ao trocar de app. O computador desistia depois de um minuto sem resposta mesmo quando sabia que o celular estava em segundo plano. Agora, durante a transferência, os dois toleram até três minutos de silêncio com o destinatário fora da tela. Quando a página volta, a Trilha dá até 15 segundos para o navegador entregar os blocos pendentes. Se o canal realmente fechar, a reconexão segue como antes.

- O Android fora da tela pede uma música ou quatro capas por lote para reduzir a memória ocupada enquanto aguarda a gravação. A transferência continua sem redesenhar o progresso a cada bloco. No APK com a ponte 2.2, os dados das capas também renovam a proteção enquanto há faixas para receber.
- No navegador do Android, a janela de progresso explica a pausa do navegador. Na edição pessoal, em Seus aparelhos, um guia mostra como passar para o APK usando o computador e preservando a biblioteca antiga. O JSON de backup não inclui áudio.
- O Chrome ainda pode congelar ou descartar a página. A Trilha não consegue executar a transferência durante um congelamento. Uma faixa incompleta pode recomeçar quando os aparelhos se reencontram. Nenhuma mensagem nova no protocolo ou na ponte do Android.

**Conferência.** Passaram as 13 suítes de lógica. No Chromium, passaram aparelhos, envio, duas cópias, ponte nativa, atualização, conexão e os grupos de avisos e telas de situações. O novo caso de envio simula os dois documentos ocultos, uma gravação pendente e 75 segundos de inatividade. Verifica a mesma sessão e 21 arquivos gravados. Em outra conferência, os 21 áudios, uma curtida e uma playlist passaram do perfil do navegador para o computador e dele para um terceiro perfil com a ponte do APK simulada. As somas SHA-256 dos áudios coincidiram e a biblioteca de origem permaneceu intacta.

**Limites do teste.** O ambiente não abriu o WebRTC direto. Os testes de transferência usaram o canal local simulado e o IndexedDB do Chromium. A suspensão real do Chrome no Android, o Wi-Fi entre aparelhos físicos e o comportamento com a tela bloqueada ainda precisam de verificação.

## Versão 2.8.5

**O pedido.** Das mudanças que a revisão da 2.8.3 deixou para a pessoa decidir, ela quis todas. Três estão aqui. A quarta, a leitura mais rápida das pastas grandes, vem à parte.

- **Um álbum da Clássica começa sempre pela primeira música,** também com o aleatório ligado, como no Modo CD desde a 2.8. As outras vêm sorteadas. Quando ele termina, **Tocar** recomeça pela primeira. **Tocar no aleatório** continua sorteando todas, e as playlists, os artistas e as listas não mudaram.
- **A segunda pasta espera a primeira.** Antes, adicionar outra pasta interrompia a que estava entrando, e as músicas que faltavam ficavam de fora até ela ser lida de novo. Agora entra uma por vez, e a caixa do andamento diz quantas esperam. A mesma pasta lida de novo toma o lugar da leitura antiga, como antes. As músicas abertas pelo sistema passam na frente e tocam na hora.
- **Com a internet lenta, a Trilha abre em até 4 segundos.** Com uma versão nova no ar, ela esperava até 24 segundos por todos os arquivos. Agora abre a que está no aparelho, inteira, e a nova termina de chegar sozinha para a abertura seguinte. Sem versão nova, um arquivo que demora sai da cópia em menos de um segundo, e não em 4.
- **Um risco que ninguém relatou:** depois dos 24 segundos, a versão nova podia terminar de chegar por cima da cópia que a página aberta estava usando. As duas agora têm lugares separados, e a nova só vale depois de conferida inteira.

**Verificação.** `tests/library.test.mjs` ganhou a fila das importações, `tests/revisao-285.mjs` é nova, e `tests/atualizacao.mjs` tem mais quatro casos: a versão nova que demora, a internet que cai antes ou depois de ela chegar, o service worker parado no meio e outra versão que sai enquanto a nova chega. A troca foi feita também com o `sw.js` da 2.8.4 de verdade, na ida e na volta, com a rede boa e lenta. A bateria inteira passou; as etapas de pasta vinculada, no Chrome de verdade, porque o Chromium de teste fecha sozinho nelas.

**O que não foi.** Um celular de verdade, com a internet lenta de verdade, um iPhone e o Safari.

## Versão 2.8.6

**O pedido.** A última das quatro mudanças que a pessoa escolheu depois da revisão da 2.8.3: pastas grandes entrarem mais rápido, com a procura das cópias mais tarde.

- **A pasta entra lendo só as etiquetas.** Desde a 2.5.2, cada arquivo era lido inteiro ao entrar, para a Trilha saber quais são o mesmo nos dois aparelhos. Agora as músicas aparecem e tocam logo, e essa leitura vem depois, uma de cada vez. Em 12 arquivos de 30 MB, a entrada lê 3 MB, e não 363 MB.
- **Com um aparelho conectado,** cada música nova passa para ele quando a conferência dela termina. A linha dele em **Seus aparelhos** diz quantas faltam. O tempo até a última chegar é parecido com o de antes.
- **Quem adiciona uma pasta e já conecta o celular** vê em “Quais músicas trazer?” o total certo, com as que ainda faltam conferir. O teste do app pegou isso antes de publicar: a lista chegava vazia, e o celular passava a trazer tudo sem perguntar.
- **Fechar a Trilha no meio não perde nada:** ela continua de onde parou. Uma pasta sem permissão ou um HD desligado não segura as outras músicas.
- **Uma playlist mudada no outro aparelho antes de a música daqui ser reconhecida** se acerta na comparação seguinte. Antes, a música podia ficar faltando nela.
- **Nada mudou de lugar no banco.** A ficha ganhou um campo a mais, que uma versão anterior ignora: dá para voltar.

**Verificação.** `tests/conferencia.mjs` é nova: dois aparelhos de verdade, com a conferência ainda no meio, a Trilha fechada antes de ela terminar, uma playlist e uma curtida mudadas nesse intervalo, o mesmo arquivo dos dois lados e um celular que conecta logo depois de a pasta entrar. `tests/library.test.mjs` e `tests/sync.test.mjs` ganharam os mesmos casos, um por um. A passagem entre aparelhos foi testada também com um deles na 2.8.4, dos dois lados. A bateria inteira passou; as etapas de pasta vinculada, no Chrome de verdade, porque o Chromium de teste fecha sozinho nelas. Em `tests/regressao-252-extra.mjs`, a etapa N02 agora espera a conferência antes de comparar dois arquivos de mesmo tamanho.

**O que não foi.** Uma coleção de milhares de músicas num HD de verdade, um celular de verdade e um iPhone.

## Versão 2.8.7

**O pedido.** "Gostaria que a transferência de música acontecesse mesmo com os apps em segundo plano."

**O que se mediu antes de mexer.** A Trilha 2.8.4 (a 2.8.5 e a 2.8.6 não mudaram isso) passando músicas entre um computador e um Android simulado (16, com o Chrome 133, e 17, com o Chrome 149), com outro app na frente ou a tela apagada, e entre duas janelas minimizadas no Windows (Chrome e Edge 159):

| Onde | Sem música tocando | Com uma música da Trilha tocando |
| --- | --- | --- |
| Computador, janela minimizada | Não parou em 8 min, mandando e recebendo ao mesmo tempo | O mesmo |
| Chrome do Android (site, app instalado, APK 1.0.1) | Parou em 15 a 20 s, nos dois sentidos. O app inteiro congelou aos 47 s | Não parou em 5 e 6 min, nos dois sentidos, nem com a tela apagada |
| APK 2.0 | Recebendo, a página congelou em 1 min no WebView 149 e em 5 no 133, com o serviço ligado; mandando, sem serviço até a 2.8.6, parou em 15 s | Não parou em 5 min |

Em todos os casos, a transferência continuou sozinha na volta à tela, sem música perdida nem dobrada.

**O que para a transferência no celular são três coisas, uma atrás da outra.** O Android tira a internet de um app fora da tela em uns 15 a 20 segundos e congela o app inteiro antes de um minuto. Um serviço em primeiro plano, com a notificação dele, evita as duas. A terceira é o próprio Chromium, que congela uma página escondida e sem som em 5 minutos, ou em 1 nas versões novas, mesmo com o serviço. Ele só não congela a que está tocando.

**No site**

- **O celular que manda músicas** também mantém o serviço do app de Android ligado. Antes, só o que recebia: mandando, parava em 15 segundos.
- **Uma queda do Wi-Fi não desliga mais o serviço.** Quando o computador percebia a queda antes e já mandava uma oferta nova, o celular soltava o serviço entre uma conexão e outra, e fora da tela o Android não deixa ligá-lo de novo. Agora ele fica por até 10 minutos esperando a volta, também se o celular passar pelo 4G nesse meio-tempo, quando as músicas esperam. De volta ao Wi-Fi, a tentativa é na hora.
- **Trocar de app logo depois de abrir** também conta: o serviço vale enquanto os dois ainda se acham e comparam as listas. E dura de uma conversa para a outra quando ainda há músicas novas sendo conferidas (2.8.6).
- **No Chrome do Android,** a janela da transferência diz o que a mantém andando: uma música tocando. Quando ela parou fora da tela e continuou na volta, um aviso diz o mesmo, uma vez.
- **"Mudar para o APK Android"** dizia que o app 2.0 recebe em segundo plano. Sem música tocando, não recebe: o guia agora diz o que funciona em cada um.

**No app de Android** (`android/player`, 2.8.7, `versionCode` 6, ponte 2.5): enquanto músicas passam, a página não fica sabendo que saiu da tela (`Pagina.java`), e o Chromium não a congela. O aviso diz se o celular recebe ou envia, e quantas já foram. **O instalador ainda não existe:** falta compilar com a chave original (`android/LEIA-ME.md`).

**O que ficou de fora, de propósito.** Tocar um áudio mudo, ou quase, para segurar o Chrome: o mudo não conta para ele, e qualquer som tomaria a vez do app que a pessoa está ouvindo, com mais gasto de bateria.

**Verificação.** `tests/envio.mjs` ganhou cinco etapas, `tests/nativo.mjs` duas e `tests/conferencia.mjs` uma, e as de envio falham na versão anterior. A bateria inteira passou, também com a 2.8.6 em cada um dos lados; as etapas de pasta vinculada, no Chrome de verdade, porque o Chromium de teste fecha sozinho nelas. O app novo tem 124 testes e foi medido nos mesmos Androids simulados, sem música: recebendo e mandando, com outro app na frente, a tela apagada, a soneca profunda do Android e o Wi-Fi desligado por um minuto e meio no meio. Não parou, e depois do Wi-Fi continuou sozinho.

**O que não foi.** Um celular de verdade, com a economia de bateria do fabricante, um Wi-Fi de casa, um iPhone e o Safari.

## Versão 2.8.8

**O pedido.** Dois, no mesmo dia. "Parece que voltou o problema de pulos de faixas": um toque em **Próxima** "avança várias". E uma lista de 11 problemas que outra IA achou na 2.8.4: "verifique se eles são reais e procure correção de bugs".

**O que se mediu antes de mexer.** Um toque comum anda uma música só, na 2.8.2 e na 2.8.7, com 1.200 músicas na biblioteca, num celular simulado seis vezes mais lento, e também com músicas entrando ou sendo conferidas. O player não piorou nas últimas versões. Um toque anda ou parece andar várias nestes cinco casos, iguais no tamanho de celular e no de computador, na Clássica e no Modo CD:

| O que acontece | Na 2.8.7 | Agora |
| --- | --- | --- |
| **Tocar tudo no aleatório** deixava o aleatório ligado para sempre, também depois de fechar a Trilha. O CD posto depois começava na faixa 1, e Próxima ia para a 5, a 2, a 12 | O número da faixa saltava, sem nada na tela dizendo por quê | O aleatório de um **Tocar no aleatório** vale só para aquela lista |
| Um arquivo cortado, que acaba assim que começa | Passava por ele e pelos seguintes, sem aviso | O mesmo, com o aviso de quais foram puladas |
| A leitura de um arquivo falha uma vez | Pulava a música, com aviso | Tenta de novo, e toca |
| Músicas que este navegador não toca | O aviso vinha só na primeira vez | Vem em todo toque que passa por cima delas |
| A tela trava, a pessoa toca de novo, e os dois toques chegam juntos | Andava duas | Anda uma |

O primeiro é o que mais combina com a queixa: em 30 de dezembro, o aleatório estava ligado. Não dá para ter certeza sem o aparelho.

**O que muda no uso: o aleatório.**

- **Tocar no aleatório** e **Tocar tudo no aleatório** valem para a lista em que foram tocados. Outro CD, playlist ou artista, depois, toca na ordem.
- **O botão do aleatório** continua valendo para tudo, até ser desligado. Quem quer ouvir sempre sorteado usa esse.
- **Um aleatório que já estava ligado** de uma versão anterior sai na primeira lista nova, porque não há como saber qual dos dois o ligou. Um aviso diz, com **Ligar**.
- As regras do sorteio, escolhidas pela pessoa na 1.9.11, não mudaram.

**A lista da outra IA.** Os 11 acontecem, e cada um foi reproduzido na 2.8.7 antes de mexer.

| Item | O que era | O que foi feito |
| --- | --- | --- |
| 01 | Duas pastas de mesmo nome ("CD1" de dois álbuns): a música da segunda tomava o lugar da outra, com a curtida, a contagem e o lugar na playlist, e apagava a cópia do áudio dela | Ficam as duas. A mesma música com as etiquetas corrigidas, ou numa cópia melhor, continua uma só |
| 02 | No navegador, "Backup salvo" mesmo com o download recusado | A tela diz que pediu o download, e para conferir. O app de Android, que sabe, continua dizendo que salvou |
| 03 | Com "Curtidas e playlists", a playlist nova chegava ao celular sem a música | A música vem junto, na hora |
| 04 | O histórico apagado num aparelho voltava no outro ao retomar a música pausada | O outro esquece também essa audição |
| 05 | Com "Repetir tudo", a música tirada da playlist enquanto tocava voltava | Vai até o fim, e não volta |
| 06 | No Modo CD, desligar o aleatório mudava a ordem das músicas marcadas uma a uma, e uma ficava para trás | A ordem da pessoa fica |
| 07 | O banco falhava ao apagar, e a tela dizia "Música removida": ela voltava sem áudio, ou o áudio ficava ocupando espaço | A ficha, o áudio e a letra saem juntos. Se o banco recusar duas vezes, a remoção termina na abertura seguinte |
| 08 | O mesmo, na limpeza do histórico pedida pelo outro aparelho | Termina na abertura seguinte |
| 09 | Mudar a ordem da playlist não muda o que vem a seguir | Não mudou: é como foi planejado na 1.9.11. É escolha da pessoa |
| 10 | Na Clássica, com a fila montada e nada tocando, faltava **Salvar como playlist** | Aparece |
| 11 | O texto da Retrospectiva não dizia o mínimo de 5 segundos | Diz. A conta não mudou |

- **O mesmo erro do item 01 existia em outros dois lugares.** Numa pasta vinculada, um arquivo trocado por outra música herdava a curtida da anterior. E, com a música daqui ainda por conferir (2.8.6), o que o outro aparelho dizia da música dele, no mesmo endereço, ia para ela.
- **O que já se misturou antes da 2.8.8** não dá para separar sem adivinhar. Um sinal: na Retrospectiva, o título antigo continua. Adicionar de novo a pasta da música que sumiu a traz de volta, como outra música; a curtida fica com a que tomou o lugar.
- Os itens 07 e 08 só acontecem quando o banco do navegador falha. Aqui a falha foi provocada.

**Dá para voltar.** Nada mudou de lugar no banco. Os campos e as chaves novos são ignorados por uma versão anterior.

**Verificação.** `tests/revisao-288.mjs` é nova, com 48 etapas: os cinco casos dos pulos, nas duas interfaces e nos dois tamanhos de tela, e os itens da lista, dois deles com dois aparelhos conectados de verdade. Na 2.8.7, passam 5 das 28 etapas dos pulos (quatro conferem o botão do aleatório, que não devia mudar) e nenhuma das outras 20. `tests/library.test.mjs` ganhou 27 conferências, `tests/sync.test.mjs`, 9, e `tests/retro.test.mjs`, 4. Em `tests/regressao-252-extra.mjs`, N04A, N05 e N06 trocavam uma música por outra no mesmo endereço, sem nada que dissesse que era a mesma, o que agora são duas: passaram a usar outra gravação da mesma, com as etiquetas dela. `tests/e2e.mjs` montava o diário do ano com datas que ainda não chegaram, e falhava no dia 1º de janeiro, também na 2.8.7.

**O que não foi.** Um celular de verdade, com fone sem fio e tela bloqueada, arquivos cortados de verdade, um iPhone e o Safari.

## Versão 2.8.9

**O pedido.** O item 09 da lista da 2.8.8 ficou para a pessoa decidir, e ela escolheu "Seguir a nova ordem".

**A fila acompanha a playlist que toca.** Até a 2.8.8, pôr e tirar músicas mudava o que vinha a seguir, e mudar a ordem, não: a playlist mostrava A, D, B, C, e depois da A vinha a B. Agora toca o que está embaixo da música atual.

- **Uma música arrastada** vale pelo lugar novo. Para baixo da que toca, ela vem, e de novo, se já tocou. Para cima, não vem mais. **Desfazer** devolve tudo.
- **Mudar de lugar a própria música que toca** não pula as que faltavam. Seria o jeito mais fácil de perder músicas sem querer, porque é a que se está ouvindo que dá vontade de arrumar.
- **Ordenar ou embaralhar a playlist** inteira também não perde nem repete nada: o que faltava ouvir vem na ordem nova.
- **Com "Repetir tudo",** a volta seguinte é a playlist como ela está.
- Vale também quando a mudança chega de outro aparelho.

**O que não muda:**

- **O aleatório** em andamento. Ao desligar, a lista segue na ordem nova.
- **"A seguir" arrumado à mão.** Quem já mudou a ordem ali escolheu o que quer ouvir: essa ordem fica, até a playlist ser tocada de novo. Só tirar uma música de "A seguir" não conta: ela não volta, e o resto acompanha.
- **A fila,** que continua tocando antes, e uma seleção de músicas marcadas.

**Dá para voltar.** O estado salvo ganhou um campo, que uma versão anterior ignora.

**Verificação.** `tests/ordem.mjs` ganhou o grupo `reordenar`, com 18 etapas: no tamanho de computador, pelo teclado, e no de celular, com o dedo; recarregar no meio; e 3.000 mudanças ao acaso em cada um.

**O que não foi.** Um celular de verdade e duas pessoas mudando a mesma playlist ao mesmo tempo.

## Versão 2.8.10

**O pedido.** "Quero que verifique novamente todas as animações do modo cd para verificar se estão fluidas, bonitas e realistas."

**Como foi visto.** Um relógio de mentira filmou cada passagem quadro a quadro, 60 por segundo, sem depender da força do computador: mais de 90 cenas no tamanho de celular e no de computador, na ida, na volta e com um gesto no meio de outro. Depois, as mesmas em tempo real, com o processador de quatro a seis vezes mais lento e com 60 e 500 álbuns. Engasgo quase não havia: os quadros perdidos são avulsos, e a única espera que se nota é a do toque em **Ouvir** (0,15 a 0,4 s num celular lento), antes de a caixa se mexer.

**O que estava bom não mudou:** a estante, a caixa que abre, o arco do disco até a bandeja, a tampa, o visor, a capa do encarte, o disco que vai e volta do mini player, a pausa, o fim do CD e o descanso.

**O que tinha defeito:**

| O que se via | O que era | Agora |
| --- | --- | --- |
| **Próxima** três vezes seguidas: um CD aparecia do nada no meio da bandeja e sumia | A troca nova apagava a de antes, e copiava um disco que ainda não tinha chegado | Os discos passam um atrás do outro, cada um de onde está |
| Pegar o disco enquanto outro chegava: a tampa caía nele, e ele pulava ao soltar | O gesto mandava na tampa e no disco no meio da troca | O gesto vale, e a troca segue o caminho dela |
| O disco ficava parado um instante e começava a girar com um tranco de 36° | No primeiro quadro a conta dava zero, e o seguinte só vinha 0,1 s depois | Gira desde o quadro seguinte ao do toque |
| De volta da letra ou de outra tela, com a música tocando, o disco estava parado | O giro recomeçava do zero | Volta já girando |
| O verso que sobe para a letra inteira passava 160 px do lugar e pulava de volta | A linha dele era medida com a legenda ainda ocupando metade do espaço | Pousa na linha dele, e a letra espera por ele |
| Abrir e fechar a letra depressa: o verso pulava | O caminho de volta começava da ponta | Começa de onde ele está |
| Coleção para Tocando: o disco subia por baixo do visor e da tampa | Os dois apareciam cedo demais | Aparecem com o disco quase na bandeja |
| **Ouvir**: a luz colorida aparecia no disco num quadro só | Ela não existia no disco deitado na caixa | Vem enquanto ele sobe |
| Um toque para pular **Ouvir**, ou **Voltar** no meio: a caixa aberta sumia | A passagem interrompida acabava na hora | Pulando, o que falta corre em 0,22 s; voltando, a caixa se apaga |
| Encarte aberto e fechado depressa: a capa pulava | O caminho recomeçava da ponta | Volta do ponto em que estava |
| Virar a página do encarte: a de antes sumia, e a outra aparecia escura | Só a nova se mexia | A folha vira pela lombada, com a outra embaixo |
| No computador, o encarte pulava ao virar a página: até 160 px depois de puxado, 18 px ao passar das faixas às letras | Ele muda de altura com o mini player, e voltava de uma vez | O encarte inteiro desliza, e a folha vira com ele |
| Em Letras, o mini player pulava 32 px | O espaço do verso fechava de uma vez | Desliza |
| A estante, a lista, a letra, o visor e os botões sumiam num corte ao trocar de tela | Só o que chegava era animado | A tela de antes se apaga em 0,18 s |
| Da letra para **A seguir**, o disco aparecia grande do nada | A tela passava por Tocando no caminho | Vai direto |
| Sair do Modo CD era um corte; entrar, não | Só a entrada era animada | Apaga-se em 0,28 s, com a Clássica já respondendo |

**O que não mudou, de propósito.** Quando a Coleção passa a mostrar só os CDs de um artista, e quando volta a todos, a estante muda de uma vez, como os filtros da Clássica: pôr ali uma passagem curta é uma escolha da pessoa. Na troca de ordem, ela já corre até o primeiro CD da ordem nova. As páginas de **Navegar**, os menus e as janelas seguem a regra da Clássica. Com "reduzir movimento", nada disso corre.

**Dá para voltar.** Nenhum dado novo.

**Verificação.** `tests/movimento.mjs` é nova, com 12 etapas, e falha na 2.8.9. Em `tests/ouvir-cd.mjs`, duas etapas passaram a esperar o que agora acaba em vez de sumir: a cena, ao pular, e o disco, que freia ao pausar. Em `tests/encarte.mjs`, a que folheia espera 0,4 s depois de arrastar a página: o Chromium não dá clique para um toque colado no fim de um arrasto, na 2.8.9 também, e antes era a página ainda girando que fazia o teste esperar. A que mede o mini player em Letras espera ele deslizar. A da caixa vizinha espera a estante parar: numa máquina ocupada, falhou uma vez em doze. Nos tempos medidos com o processador mais lento, a versão nova fica na faixa da anterior.

No Firefox e no WebKit do Playwright, `movimento` passou nas 11 etapas que não usam o dedo (o dedo de mentira só existe no Chromium). No WebKit, a primeira tentativa media as cópias sem o CSS, e a página que virava saía do lugar: foi corrigido antes de publicar.

**O que não foi.** Um celular de verdade e um iPhone.

## Versão 2.8.11

**O pedido.** O mesmo da 2.8.10. Na conferência final, com ela já no ar, apareceram cortes que a lista de cenas não tinha: o mesmo destino, a Coleção, alcançado por outros caminhos.

| O que se via | O que era | Agora |
| --- | --- | --- |
| Em Tocando, tocar no nome do artista cortava para os CDs dele, e o disco aparecia pronto no mini player | `F.goTo` mudava a tela sem `F.flip`. O nome do álbum, ao lado, já passava por ele | O disco desce girando, e a estante chega, como pela aba |
| Ver só um artista, e voltar a todos: os CDs trocavam de uma vez, com a cor do fundo | `select` só redesenha | Os de antes se apagam, os novos chegam, e a cor passa de uma à outra |
| Mudar a ordem: com nenhum CD em comum à vista, um corte; com algum, só ele corria | Só o CSS das caixas que ficavam se mexia | Igual às outras trocas |
| Escolher um CD em Procurar, ou o álbum da música que toca, já na Coleção: um corte | O mesmo | O mesmo |
| Com "A seguir" ou a letra abertas por cima da Coleção, escolher um CD em Procurar: a lista se apagava, mas a estante já estava pronta embaixo, sem chegar | Eram duas mudanças, uma depois da outra, e a segunda encerrava a passagem da primeira | Uma só |

**As decisões.**

- A 2.8.10 deixou a troca por artista como escolha da pessoa, porque na Clássica os filtros também mudam de uma vez. Com o filme lado a lado, é o mesmo corte das outras telas: entrou na regra "nada some num quadro só".
- **O CD que continua no meio não se mexe.** É o caso comum: a pessoa toca no artista do CD que está vendo, e depois volta a todos. Só os vizinhos mudam.
- As janelas e os menus continuam fechando na hora.

**Dá para voltar.** Nenhum dado novo.

**Verificação.** Filmes de cada caminho até a Coleção, de cada tela em que ele aparece, no celular e no computador, na 2.8.10 e nesta. `tests/movimento.mjs` ganhou uma etapa, que falha na 2.8.10: o nome do artista em Tocando e na letra, a saída de "A seguir", a troca do CD do meio e a volta a todos com ele parado.

**O que não foi.** Um celular de verdade e um iPhone.

## Versão 2.8.12

**O pedido.** "Procure por erros e mais problemas no trilha, além disso eu gostaria de que quando eu clicasse no cd ele começasse a tocar, ou fosse para 'tocando' e não abrisse o encarte. No caso da embalagem do CD."

**A caixa toca.** Na Coleção, um toque na caixa do meio é o mesmo que **Ouvir**: o CD toca da primeira música, com a cena da caixa que se abre, e a tela vai para **Tocando**. Se ele já é o do aparelho, tocando ou em pausa, a tela só vai para lá, sem recomeçar. O encarte ficou no botão **Encarte**, à vista em todas as telas, também para playlists, Curtidas e Mix do dia. As decisões, que ela não precisou tomar:

- **As caixas vizinhas continuam só a vir para o meio.** O pedido falava de abrir o encarte, e só a do meio abria.
- **Com a estante ainda andando, o toque só a para.** Quem freia a estante com o dedo não escolheu aquele CD para ouvir.
- **Uma playlist vazia** leva à janela de pôr músicas nela, porque não há o que tocar.
- **Voltar**, de Tocando, dá na estante, na mesma caixa.

Até a 2.2.3, um toque no disco, que então saía da caixa, já punha o CD para tocar. Ele tinha saído com a caixa que abre (2.3).

**O que a busca achou.** Cada um visto na 2.8.11, antes de mudar qualquer coisa.

| O que acontecia | O que era | Agora |
| --- | --- | --- |
| No celular, dois toques rápidos num álbum ou num artista da Clássica tocavam uma música dele, ou abriam outra página | O primeiro abria a página, e o segundo caía no que apareceu embaixo do dedo | O segundo é do cartão, e não faz nada na página |
| No Modo CD, dois toques rápidos no verso levavam a música para outro ponto (de 6 para 33 segundos, no teste) | O mesmo: o segundo caía numa linha da letra inteira | A letra abre, e a música continua onde estava |
| Com a letra inteira aberta, vinha uma música sem letra, e o disco aparecia parado, com a música tocando | O giro perguntava se a pessoa tinha aberto a letra, e não se ela estava à vista | O disco gira |
| No mesmo caso, o CD seguinte entrava num corte, e o fim do CD não aparecia no aparelho | A mesma pergunta errada, em mais três lugares | Troca como sempre, e **Tocar de novo** aparece |
| A letra aberta pelo mini player, na Coleção, voltava sozinha por cima dela, músicas depois | A letra inteira ficava "aberta" à espera da próxima que tivesse uma | Na Coleção, ela não volta. Em Tocando, sim |
| "Tocar a seguir" e "Adicionar à fila" numa playlist vazia diziam que deu certo | O aviso não olhava se havia música | "Nada para tocar aqui." |
| Um atalho do ícone do app (Curtidas, Buscar) com uma janela aberta trocava a tela por baixo dela | Só o atalho que chega pelo endereço fechava as janelas | A janela fecha, e a tela pedida aparece |
| Pelo teclado, "Mostrar outras", o + das sugestões e o nome do artista em Tocando perdiam o foco | Os botões da sugestão não eram reconhecidos ao redesenhar; o link sumia com a tela | O foco fica no botão, ou na caixa do CD |

**O segundo toque** vale para o app inteiro (`stray`, em `ui.js`; as contas estão em `docs/ARQUITETURA.md`, 6.1). Um botão que continua no lugar recebe todos: dois toques em Próxima andam duas músicas, e duas setas de voltar, uma tela depois da outra, voltam duas.

**Como foi a busca.** Os arquivos da tela, lidos de novo a partir do que a 2.8.10 e a 2.8.11 mudaram; e três robôs, no celular e no computador simulados: um aperta cada botão de cada tela, outro abre cada menu e cada janela, e o terceiro compara um toque com dois em cada botão. Eles procuram erros no console, textos quebrados, botões sem nome, a tela andando de lado, camadas que sobram e o foco perdido.

**Dá para voltar.** Nenhum dado novo.

**Verificação.** `tests/caixa.mjs` (18 etapas) e `tests/revisao-2812.mjs` (18) são novas; na 2.8.11, só passam as etapas do que já era assim. Em `tests/encarte.mjs`, duas etapas passaram a esperar o que o toque na caixa faz agora. Nos testes, o dedo do robô espera 0,4 s antes de tocar em outro botão no mesmo ponto da tela (`fingers`, em `tests/navegador.mjs`): mais depressa do que isso, é o segundo de dois toques.

**O que não foi.** Um celular de verdade e um iPhone.

## Versão 2.8.13

**O relato** (2 de janeiro de 2027, com a 2.8.12 nos dois). "não quer conectar no tablet". O computador e o tablet estavam no mesmo Wi-Fi, e o celular conectava. O relatório dizia `isolado`: 236 verificações daqui e 227 de lá, nenhuma resposta, os dois endereços à mostra, a mesma rede de casa, e, sobre o tablet, "Android", sem versão, com a rede local "liberada". A pessoa permitiu **Dispositivos por perto** ao Chrome do tablet e respondeu: "Conectou". Antes, "Estava negada". E disse por que isso importa: "pretendo um dia publicar para amigos o app".

**A causa.** A conferência da permissão (1.6.2) nunca funcionou num Android 17. Ela pedia endereços de nove faixas comuns de redes de casa e dizia "liberada" se algum ficasse à espera. O Android só barra os endereços da rede em que o aparelho está; os outros ficam à espera com ou sem a permissão. Então dizia "liberada" a todo mundo. O pedido tinha o mesmo erro: o botão **Permitir no Android** pedia um endereço de outra rede, e o Chrome não tinha o que perguntar. O teste de rede recusava todas as faixas, e por isso mostrava tudo certo. Medido num Android 17 emulado (`docs/ARQUITETURA.md`, 16.12).

**O que mudou**

- **A conferência e o pedido usam a rede daqui.** A página descobre o endereço do aparelho, e o `sw.js` bate no roteador e nos vizinhos. Tudo recusado na hora: falta. Um recusa e outros esperam: a rede respondeu, liberada.
- **Sem prova, a Trilha não diz "liberada".** Diz que **pode faltar**, nos dois aparelhos, e oferece o botão. Se uma conexão direta já abriu com aquele aparelho, o motivo é outro, e ela não suspeita da permissão.
- **O tablet sabe que é um Android 17.** No modo computador, a página só sabe que é um Linux; o service worker sabe a versão.
- **A pergunta vem ao ler o código.** Quem conecta um aparelho pela primeira vez vê os avisos do Chrome e do Android ali, antes de a primeira tentativa falhar. Com a permissão dada, nada aparece.
- **O que fazer** fala da permissão antes do roteador, quando ela falta ou pode faltar.
- **Um tablet ainda na 2.8.12** diz "liberada" sem prova: o computador não acredita, lembra da permissão, e **Copiar detalhes** diz "liberada, sem prova".

**Decisões que não devem mudar sem motivo**

- **Um pedido à espera não prova nada.** Só vale `ok` quando a rede responde de dois jeitos diferentes, duas vezes, ou quando uma conexão direta abre.
- **Nunca testar endereços de outras redes.** Não dizem nada sobre a permissão.
- **Um teste que imita o sistema barra só o que ele barra.**

**O Wi-Fi que separa mesmo os aparelhos** (rede de convidados, isolamento de clientes) continua sem conexão direta. Dá para contornar com o cabo USB (1.9.9) ou com o hotspot do computador, que passou no laboratório (`hotspot`, em `tests/rede.mjs`). Um servidor de repasse (TURN) é escolha da pessoa.

**Dá para voltar.** Nenhum dado novo guardado. Com um aparelho na 2.8.12, os dois se entendem.

**Verificação.** Num Android 17 emulado, com um tablet no modo computador e a permissão negada, a 2.8.12 deu o mesmo relatório da pessoa. A 2.8.13 viu a falta em 0,1 s, os dois aparelhos disseram onde tocar, e as músicas vieram sozinhas 1,6 s depois de permitir. Com a permissão dada, ela soube disso nas três conferências, e nenhum aviso apareceu. `tests/permissao.test.mjs` tem 78 verificações (na 2.8.12, 32 falham), `tests/conexao.mjs` ganhou 5 etapas (4 falham na 2.8.12), e `tests/rede.mjs` passou a imitar o Android como ele é e ganhou três cenários: os quatro do Android 17 falham na 2.8.12 e passam na 2.8.13, nas duas ordens. O `rede.mjs` também espera a rede do teste assentar: o Linux confirmava um endereço IPv6 no meio do carregamento, o Chromium derrubava os scripts (`ERR_NETWORK_CHANGED`), e uma página ou outra não abria.

**O que não foi.** Os avisos de permissão do Chrome e do Android, que o emulador não mostra, e um tablet de verdade com a 2.8.13. Nenhum roteador de verdade que isole os aparelhos.
