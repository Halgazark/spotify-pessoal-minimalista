# Design da Trilha

Guia visual e de texto. Os valores abaixo são os que estão em `css/app.css`. Se mudar um, mude o outro.

## Ideia

**A sua coleção, com a cara de um app de streaming, mas calma.**

- A moldura é neutra (branco no tema claro, quase preto no escuro). Assim, as capas dos álbuns são a cor da tela.
- Existe uma única cor de destaque. Ela começa coral e passa a ser a cor da capa que está tocando.
- O motivo visual é uma linha em onda, sempre o mesmo traço. Ela é ao mesmo tempo onda sonora e o caminho de uma trilha (o nome vem de trilha sonora). Aparece em:
  - o logo e o ícone do app instalado: a onda branca sobre o coral;
  - as capas que faltam;
  - a onda pequena dos cartões de gênero e o enfeite do resumo da Retrospectiva.
- Duas interfaces (versão 1.4): a **Clássica**, que é a biblioteca, e o **Modo CD**, que é a música em tela cheia (seção "Modo CD"). As regras deste guia valem para as duas; o Modo CD tem as dele por cima.
- Até a versão 1.2 o app se chamava Vitrola e o motivo era o disco de vinil. Na 1.3 a pessoa pediu um nome moderno, porque não ouve vinil: saíram o nome e todos os discos. O app se chamou Onda por algumas horas e ficou Trilha; o desenho da onda continuou.

## Princípios

1. **Capa primeiro.** Cartões sem borda nem fundo: a capa, o nome e uma linha de apoio. A sombra fica só embaixo da capa.
   - **Capa, nome, letra, nesta ordem** (1.9.3). Onde a música toca, a letra fica embaixo da capa e do nome, nunca ao lado, e a capa tem o mesmo tamanho com ou sem letra. Veja "Letra".
2. **Um destaque por vez.** O destaque marca o que está ativo (a música tocando, o botão principal, o modo ligado). Nunca é decoração.
3. **Separar por espaço, não por linha.** Linhas só em divisões estruturais: barra lateral, barra do player, cabeçalho de lista.
4. **Texto curto.** Títulos grandes e diretos, sem frases de efeito.
   - **Uma vez cada coisa** (1.9.1): o nome da tela, um botão, uma explicação. O que já está à vista não se repete num menu, nem em outro canto da mesma tela.
5. **Pronto para teclado e toque.** Todo controle tem foco visível e área de toque de 44 px.

## Cores

Todas as cores vêm de tokens com `light-dark()`. A raiz aceita `data-theme="light"` ou `"dark"` para forçar um tema. Sem o atributo, vale o tema do sistema. Navegadores sem `light-dark()` recebem as mesmas cores por `@media (prefers-color-scheme)`.

| Token | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| `--bg` | `#ffffff` | `#0b0b0c` | Fundo da área principal |
| `--side` | `#f5f5f6` | `#111113` | Barra lateral, barra do player, fila, abas do celular |
| `--panel` | `#f0f0f2` | `#18181b` | Campo de busca, atalhos, chips, cartões de número |
| `--raise` | `#ffffff` | `#1e1e22` | Menus e diálogos |
| `--ink` | `#141416` | `#f4f4f5` | Texto principal; fundo do botão de tocar |
| `--mute` | `#62626b` | `#a3a3ad` | Texto secundário, ícones em repouso |
| `--line` | `#e6e6ea` | `#26262b` | Divisórias e bordas de botão |
| `--track` | `#d9d9de` | `#3a3a40` | Trilho das faixas de progresso |
| `--off` | `#85858e` | `#6a6a73` | A chave desligada (2.0.1): pelo menos 3:1 com qualquer fundo. Com o `--track`, ela quase sumia no claro (1,2:1) |
| `--hover` / `--press` | preto 5% / 9% | branco 6% / 10% | Fundo ao passar o mouse e ao apertar |
| `--coral` | `#c8343a` | `#f2555a` | Destaque padrão; ações destrutivas; o pico dos gráficos |
| `--viz-soft` | `#e69b9e` | `#7f3033` | Colunas comuns dos gráficos (só na Retrospectiva) |
| `--accent` | `--coral` ou a cor da capa | | Item ativo, botão principal, foco, barra de progresso |
| `--on-accent` | `#ffffff` | `#1a0a0b` | Texto e ícone sobre o destaque |

**Contraste medido** (razão WCAG):
- `--mute` sobre o fundo: 6,0:1 no claro e 7,8:1 no escuro.
- Coral padrão com `--on-accent`: 5,2:1 no claro e 5,7:1 no escuro. Como texto, no fundo em que menos aparece: 4,6:1 no claro (`--panel`) e 4,9:1 no escuro (`--raise`).

### Destaque com a cor da capa

1. Na importação, `u.dominantColor` reduz a capa a 32×32 e separa os pixels em 12 faixas de matiz mais uma de cinzas. Saturação e luminosidade média pesam mais. A cor escolhida é a média da faixa mais pesada, guardada no registro da capa.
2. Quando uma música começa a tocar, `UI.applyAccent` chama `u.accentFrom(cor, escuro)`:
   - capa quase cinza (saturação abaixo de 14%): continua o coral;
   - senão, a saturação é limitada a 50–85% e a luminosidade parte de 46% (claro) ou 62% (escuro);
   - então o tom escurece (claro) ou clareia (escuro) até o contraste com `--on-accent` chegar a **5:1** e o dele com os cartões (`--panel` no claro, `--raise` no escuro), a **4,5:1** (2.0.1).
3. Testado em todos os matizes: pior caso 5,1:1 com `--on-accent` e 4,5:1 sobre os cartões, com o matiz mudando no máximo 1°.
4. O resultado vai para `--dyn-l` e `--dyn-d`, e a classe `dyn` no `<html>` troca o `--accent`.
5. Ajustes tem a chave "Cor da capa no destaque" para desligar.

O cabeçalho das telas de detalhe (`.hero`) usa a mesma cor como `--tint`: um degradê de 42% para 14% e depois o fundo. Sem capa, o tom vem de um hash do nome (`u.hueOf`).

## Tipografia

**Figtree** (licença SIL OFL 1.1), com a fonte do sistema como reserva. Vem junto com o app, em `fonts/`: uma fonte variável (o CSS usa os pesos de 400 a 800; o arquivo vai de 300 a 900) em dois arquivos woff2, `latin` (20 KB) e `latin-ext` (10 KB), declarados com `unicode-range` para o navegador só baixar o segundo se a página tiver um caractere dele. `font-display: swap`: o texto aparece na hora, na fonte do sistema, e troca quando a Figtree chega. Corpo de 16 px com altura de linha 1,5. Nada abaixo de 13 px.

| Elemento | Tamanho | Peso | Outros |
| --- | --- | --- | --- |
| Título de álbum, artista ou playlist (`.hero h1`) | `clamp(32px, 5.2vw, 52px)` | 800 | Altura de linha 1,05; espaçamento −0,03em; até 3 linhas |
| Título de tela (`.page-h h1`) | `clamp(32px, 4vw, 48px)` | 800 | Espaçamento −0,025em |
| Saudação do Início (`.home-h h1`) | `clamp(32px, 4vw, 44px)` | 800 | Espaçamento −0,025em. No celular, fica só na barra do alto |
| Título de seção (`.sec-h h2`) | 22 px | 800 | |
| Título na tela cheia | `clamp(22px, 3vw, 32px)` | 800 | |
| Verso atual embaixo da capa (`.verso`) | "Tocando agora", `clamp(20px, 2.6dvh, 28px)`; Modo CD, `clamp(22px, min(2.7vw, 3.6dvh), 38px)` | 800 | Apenas o verso cantado em `--ink` |
| Letra inteira | "Tocando agora", `clamp(24px, 2.6vw, 34px)`; Modo CD, `clamp(26px, min(3.2vw, 5dvh), 44px)` | 800 | Os próximos em 61% da tinta e os anteriores em 48% |
| Verso no celular | `clamp(20px, 5.8vw, 24px)` | 800 | Diminui até 14 px para caber inteiro |
| Verso no player | 15 px | 800 | Uma linha |
| Nome em cartão e em linha | 15 px | 700 / 600 | Uma linha com reticências |
| Texto de apoio | 13,5–14 px | 400–600 | `--mute` |
| Abas do celular, marcas como "ALAC não toca aqui" | 13 px | 700 | |

Números de tempo usam `font-variant-numeric: tabular-nums` para não tremer.

## Espaço e forma

| Medida | Valor |
| --- | --- |
| Margem lateral (`--gut`) | `clamp(16px, 3vw, 32px)`; 16 px no celular |
| Largura máxima do conteúdo | 1600 px (`.view`); tela cheia com 1400 px |
| Ritmo vertical entre blocos | 28 px (22 px no celular); no Início, 36 px (26 px no celular) |
| Grade de cartões | `auto-fill` com mínimo de 172 px (140 px no celular), espaço de 26 × 20 px |
| Prateleira | no computador, um número inteiro de capas: 3, e 4, 5, 6, 7 ou 8 a partir de 680, 905, 1090, 1275 e 1460 px de largura da seção, com 20 px entre elas. No celular, capas de 136 px a 40vw, com 14 px entre elas, até a borda da tela |
| Cantos | 6 px nas capas, 8 px nos itens de menu lateral, 10 px (`--r`) em painéis, 12 px em cartões, pílula (999 px) em botões, chips e busca |
| Barra do player (`--bar-h`) | 88 px; 64 px no celular. Com o verso (`html.sing`), 116 px no computador, 123 px numa tela de toque larga e 96 px no celular |
| Capa em "Tocando agora" (`--np-art`) | O que sobra da altura, tirando as outras partes da coluna (`--rest`), o lugar do verso (`--np-lyr`) e, no computador, as duas margens extras (`--np-in`). A largura disponível limita o quadrado. No celular em pé, quase sempre é a largura da tela menos as margens |
| Capa no Modo CD (`--art`) | a mesma ideia: o que sobra da altura (`--room`), tirando a barra (`--seek`), o texto (`--text`) e o resto (`--rest`). De 120 a 960 px no computador. Ela sobe até o alto da tela, entre as abas e os botões; numa janela estreita e alta, fica maior embaixo deles |
| Lugar do verso | **Duas linhas no computador e três no celular, com a letra no tamanho cheio.** "Tocando agora" (`--np-lyr`): `clamp(88px, 6.6dvh + 24px, 104px)`, e 3,75 vezes o corpo do verso mais 18 px no celular. Modo CD: `--lines` (2,5 e 3,1) vezes o corpo do verso, dentro de `--text`. Fica guardado também sem letra |
| Linha de música | 56 px |

## Quebras de tela

| Largura | Layout |
| --- | --- |
| A partir de 1200 px | Barra lateral completa (248 px) e conteúdo; a fila, quando aberta, vira uma terceira coluna de 340 px |
| 1000 a 1199 px | Barra lateral completa; a fila abre por cima, à direita (abaixo da tela cheia e do Modo CD) |
| A partir de 1000 px | Em "Tocando agora", a fila ou os detalhes ficam à direita. A coluna da música só se desloca se o painel precisar de espaço para manter 256 px de largura |
| Até 999 px | Em "Tocando agora", a fila e os detalhes abrem no lugar da capa, com uma linha do verso embaixo |
| 760 a 999 px | Barra lateral vira trilho de ícones (76 px); o atalho da letra some da barra do player |
| 760 a 899 px | O + (pôr a música numa playlist) também some da barra do player; continua no menu ⋯ e na tecla A |
| Até 1100 px | A coluna "Álbum" das listas some |
| Até 1239 px | A faixa do volume da barra do player encurta de 110 para 80 px (72 px abaixo de 1000) |
| Abaixo de 760 px | Celular: barra no alto de 60 px, com o nome da tela (veja "Barra do alto"); abas embaixo (Início, Buscar, Biblioteca, Ajustes); mini player de 64 px com uma linha de progresso de 2 px no topo, que abre "Tocando agora" em qualquer ponto fora dos botões; cabeçalhos centralizados; atalhos do Início em 2 colunas; a tela de montar uma playlist ocupa tudo, com duas abas |
| Até 399 px, com o timer contando | No Modo CD, as abas do alto e os botões ficam mais juntos, para a ordem caber; abaixo de 360 px, ela fica só em Procurar (2.0.2) |
| Até 349 px (celular pequeno, zoom do Android no máximo, duas janelas lado a lado) | Os botões dos cabeçalhos perdem o ícone e podem quebrar de linha; no Modo CD, as abas do alto e os botões ficam mais juntos; até 340 px, os números da curva ficam em 12 px, mais juntos |
| Tela de toque a partir de 760 px (2.0.3) | A barra do player não tem volume, e o lugar dele passa para o nome da música: `minmax(312px, 1.25fr)` na primeira coluna |
| A partir de 760 px, em pé (até 5:6) (2.0.3) | O tablet em pé. No Modo CD, o encarte é uma folha só, como no celular, com até 760 px de largura, a capa em miniatura (116 px) e a letra maior; a caixa cresce até 640 px. O limite é a forma, e não a largura: metade de um monitor (960 × 1040) continua com duas folhas |
| 760 a 999 px, com até 680 px de altura (2.0.3) | O trilho de ícones deixa o logo e as capas das playlists de lado, para os ícones caberem |
| Altura até 480 px, deitado (1.7.1; refeito na 1.9.3) | "Tocando agora": a capa à esquerda, com o nome, o tempo e os botões ao lado; embaixo dos dois, de ponta a ponta, o verso; as abas na linha de cima. Nada rola |

- **Nomes enormes:** todo texto que a pessoa não controla (título, artista, álbum, busca) quebra em qualquer ponto (`overflow-wrap: anywhere`) ou termina em reticências. Um nome sem espaços não pode empurrar a tela para o lado. `node tests/situacoes.mjs telas` confere todas as telas, menus e janelas em seis tamanhos, com uma biblioteca de nomes estranhos (`tests/estranha.mjs`).
- **Texto comprido e curto:** um botão que precisa de um rótulo menor no celular leva os dois, em `.t-wide` e `.t-slim`. Não use classes de nome genérico (`wide`, `slim`) fora disso: até a 1.7, a regra que escondia `.wide` no celular escondia também os diálogos largos (`.dlg.wide`), e três janelas abriam invisíveis.

No celular, o topo respeita `env(safe-area-inset-top)` e as abas respeitam `env(safe-area-inset-bottom)`. Num tablet, num celular deitado e na janela larga, `.app` guarda os quatro lados (2.0.1), e tudo que fica fixo embaixo (avisos, seleção, progresso, a fila) soma o mesmo espaço. A cor do player continua atrás da barra de gestos com uma sombra sem desfoque (`.bar`), **só onde não há nada embaixo dele**: no celular ficam as abas, e a sombra cobriria os ícones.

**A barra lateral numa janela baixa** (2.0.3): **Equalizador** e **Ajustes** (`.foot`) ficam presos embaixo, sempre à vista, e o resto rola por trás deles. Quem recebe o foco do teclado sobe para a parte livre (`scroll-padding-bottom`). Antes, com menos de uns 700 px de altura, os dois sumiam sem sinal de que a barra rolava.

## Componentes

| Componente | Onde | Notas |
| --- | --- | --- |
| Botão (`.btn`) | Ações com texto | Pílula de 44 px com borda `--line`. `.primary` é preenchido com o destaque. `.sm` tem 36 px de desenho e 44 px de alvo |
| Botão de ícone (`.ib`) | Barra, cabeçalhos, linhas | Círculo de 44 px, ícone em `--mute`, que vira `--ink` ao passar o mouse. Modo ligado (`aria-pressed="true"`) fica no destaque com um ponto embaixo |
| Tocar (`.play`) | Barra, cabeçalhos | Círculo `--ink` com ícone `--bg`; `.big` tem 64 px e `.accent` usa o destaque. Pulsa enquanto carrega |
| Botão flutuante (`.fab`) | Sobre capas | 48 px, aparece ao passar o mouse; escondido em telas de toque |
| Cartão (`.card`) | Grades e prateleiras | Capa quadrada, nome (1 linha), apoio (até 2 linhas). O cartão todo é clicável (`.c-link::after`). Com o dedo nele, encolhe para 95,5% e fica a 72% (2.3; veja "Movimento") |
| Barra do alto (`.top`), no celular | Todas as telas | O nome da tela aparece uma vez só (1.9.1): na barra, com o `<h1>` da página escondido, mas presente para o leitor de tela; numa tela com cabeçalho de capa, embaixo da capa, e a barra fica sem o nome e com a cor em que o cabeçalho começa (`.on-hero`, 42% do `--tint`) até o nome sair da tela. A seta de voltar aparece em toda tela que não é uma das quatro abas. O + de adicionar músicas só aparece na Biblioteca |
| Atalho (`.start`) | Topo do Início; Biblioteca, no celular | Botão de 44 px em pílula, sem borda, fundo `--panel`, ícone em `--mute`. Fica na linha da saudação, à direita. No celular, grade de 2 colunas, 48 px de altura e cantos de 10 px, com Curtidas e Retrospectiva junto (no computador, elas estão na barra lateral); se sobrar um sozinho, ele ocupa a linha. Na Biblioteca do celular (1.9.1), os mesmos botões, com a conta de cada um à direita, em `--mute` |
| Capa com ícone (`.src-art`) | Prateleira "Continue ouvindo" | Curtidas e Mix do dia, que não têm capa própria: as capas das músicas deles, escurecidas em 46%, com um ícone branco de 32% no meio. Um gênero ou uma década é um quadrado na cor do nome (a mesma do cartão dele em Buscar), com o ícone de nota |
| Gênero e década (`.genre`) | Buscar, sem texto (1.9.2) | Um cartão baixo (56 px) e neutro, em `--panel`: uma onda de 20 px na cor do nome (`u.hueOf(nome)`), o nome, em até 2 linhas, e quantas músicas há. No celular, duas colunas e sem o número, que o leitor de tela diz. A cor é a mesma na página do gênero e em "Continue ouvindo" |
| Cabeçalho (`.hero`) | Telas de detalhe | Capa grande com sombra, tipo ("Álbum"), título enorme, metadados separados por "·". No celular (2.3), a capa tem 46% da largura, até 190 px (eram 62%, até 260), tudo fica mais junto, e o tipo é só para o leitor de tela: quem abre um álbum quer ver as músicas. Num celular de 360 × 780 aparecem pelo menos quatro, e num de 412 × 915, seis |
| Lista de músicas (`.tl`) | Álbuns, playlists, busca | Colunas: número (vira ▶ ao passar o mouse, vira barrinhas de equalizador na música tocando), título e artista, álbum, curtir, duração, mais. Linha tocando com título no destaque. Linha selecionada com 14% do destaque no fundo e um ✓ depois do nome. Com o mouse, os nomes do artista e do álbum são links; com o dedo, a linha inteira toca a música, e as páginas deles ficam no menu ⋯ |
| Tocar e pausar (`UI.playBtn`) | O botão grande de uma tela, o de cada cartão, o da linha da música (1.9.11) e o do encarte (2.0) | No que está tocando, o ▶ vira ⏸, sempre: o mesmo botão que começou é o que para |
| "A seguir" (`.qi`, `.fx-cell`) | A fila ao lado, a aba de "Tocando agora" e a lista do Modo CD (1.9.11) | Cada linha termina com o × (as da fila) ou o ⋯ (as outras) e a alça ≡. No computador, eles só aparecem com o mouse ou o foco na linha, que se arrasta de qualquer ponto; no celular, ficam à vista, e só a alça arrasta. A linha levantada ganha fundo opaco e sombra, e as outras abrem o lugar dela em 0,15 s |
| Seleção (`.selbar`) | Listas de músicas, com uma ou mais selecionadas | Pílula flutuante em `--raise`, 16 px acima da barra do player: quantas são, "Adicionar à playlist" (principal; no celular, "Playlist"), "Remover" (só dentro de uma playlist, no computador; Delete faz o mesmo) e, só com o ícone, adicionar à fila, ⋯ e × |
| Arrastar músicas (`.drag-tip`) | Só com o mouse | Uma pílula `--ink` ao lado do mouse diz o que vai ("3 músicas"). A playlist embaixo dele ganha um contorno de 2 px no destaque, e "Nova playlist", tracejada, cobre o título "Suas playlists", sem empurrar a lista |
| Montar uma playlist (`.dlg.montar`) | "Nova playlist", "Adicionar músicas", "Editar playlist" | Diálogo de até 980 × 780 px em duas colunas: à esquerda, de onde tirar (busca, chips e a lista); à direita, a playlist (até 400 px, com 3% de `--ink` no fundo). O nome, com 26 px, se edita no lugar. Linhas de 60 px com capa de 44 px; tocar na capa ouve um trecho. O + é um círculo de 28 px (alvo de 44 px), que vira ✓ no destaque quando a música entra. No celular, tela cheia com duas abas ("Adicionar" e "Na playlist 12"), e o × no lugar do voltar |
| Sugestões (`.mt-sug`) | Embaixo de cada playlist | As mesmas linhas, em colunas de pelo menos 340 px, com o + e "Mostrar outras" no cabeçalho |
| Prateleira (`.shelf`) | Início, artista | Nenhuma capa cortada no computador: a coluna cresce para caber um número inteiro. Setas ‹ › no cabeçalho, que somem quando cabe tudo, e setas do teclado entre cartões. Cada uma tem um tipo de coisa só; "Continue ouvindo" mistura, e por isso o apoio diz o que cada cartão é ("Playlist · 23 músicas", "Álbum · Artista"). A que a pessoa rolou fica no lugar quando a tela se refaz |
| Chips (`.chip`) | Ordenação, no computador | Pílula de 36 px (alvo de 44 px); escolhido = fundo `--ink` |
| Botão de ordem (`.sort-b`) | Álbuns, Artistas e Músicas, no celular (1.9.1) | No lugar dos chips, que ocupariam duas linhas: um botão com o ícone `sort` e a ordem de agora, na linha da contagem. Abre um menu com as outras e um ✓ na atual |
| Explicação (`.hint`) | Ajustes, Artistas, playlist, biblioteca vazia | 14 px em `--mute`, embaixo do que explica. É o tamanho de toda nota pequena |
| Chave (`.sw`) | Ajustes | 52 × 30 px (alvo de 44 px de altura), `role="switch"` |
| Abas (`.seg`) | Tela cheia, Equalizador | Segmentos em pílula: Capa, Letra, A seguir, Detalhes (no alto, no meio; no celular, embaixo, com a largura toda); Agora, Curvas, Arquivo. A mesma peça, com `aria-pressed`, serve para uma escolha entre dois lados: "Com a curva" e "Sem a curva" (1.9.13) |
| Menu (`.menu`) | Botão "mais", botão direito | Itens de 44 px com ícone, atalho à direita, separadores, títulos de grupo e submenu (com "Voltar"). "Ir para o artista" de uma música com vários artistas abre um submenu com cada um |
| Diálogo (`.dlg`) | Confirmações, nomes e as janelas do equalizador | Até 460 px (`.wide`, 640 px), título 22 px, botões alinhados à direita, destrutivo em coral. O foco entra no primeiro campo ou no botão principal à vista, um clique no texto não o tira de lá, e ao fechar ele volta para quem abriu |
| Toast (`.toast`) | Avisos | Fundo `--ink`, texto `--bg`, ação sublinhada ("Desfazer", "Abrir"), até 2 ao mesmo tempo, sobe acima da barra do player. Fica 3,2 s, ou 8 s quando tem um botão (6 s até a 2.0). O tempo para enquanto o mouse está em cima, o foco do teclado está no botão ou a janela está escondida: ninguém perde um "Desfazer" no meio do caminho (2.0.1). Um aviso novo do mesmo assunto toma o lugar do anterior: tocar várias vezes seguidas no mesmo botão não pode cobrir a tela. **Nunca fica na frente de um controle:** com um diálogo aberto, vai para o topo (no computador e no tablet também, desde a 2.0.3), porque embaixo cobriria os botões dele; em "Tocando agora", fica 12 px acima da beirada de baixo da capa ou, com uma aba no lugar dela, do painel, e não mais largo que a capa (2.0.3); e um menu aberto passa por cima dele (2.0.3). Se a ação leva a outra tela, as janelas abertas fecham antes (1.9.13) |
| Progresso (`#task`) | Importação local | No canto, com título, contagem, barra e botão “Parar” |
| Transferência (`#sync-progress`) | Músicas entre aparelhos | Seta e porcentagem no cabeçalho. Nos players, um anel de progresso em volta do ⋯. O cartão em Ajustes já traz os detalhes |
| Arrastar arquivos (`#drop`) | Janela inteira | Véu translúcido com desfoque e a mensagem para soltar |
| Faixas (`.range`) | Progresso e, só no computador, volume (1.7.1: no celular quem manda é o botão do aparelho, e a Trilha toca no máximo dela) | Trilho de 4 px que se preenche até a posição. A bolinha só aparece ao passar o mouse ou com foco (sempre visível na tela cheia, no progresso e no volume). Alvo de 44 px de altura |
| Resumo (`.r-hero`) | Retrospectiva | Painel tingido com o destaque (segue a cor da capa), frase curta, o tempo ouvido em número enorme e quatro ondas finas saindo pela direita (`::after`), na cor do destaque. No celular, as ondas ficam menores, no canto de cima |
| Número (`.stat`) | Retrospectiva | Cartão `--panel` com o número em negrito e a legenda embaixo. 4 colunas; 2 no celular |
| Ranking (`.r-song`) | Retrospectiva | Posição, capa, título e artista, "N vezes". A linha inteira toca; ao passar o mouse, a posição vira ▶. Música que saiu da biblioteca fica apagada, com "fora da biblioteca" |
| Barras de artista (`.r-bar`) | Retrospectiva | Barra de 8 px em `--coral`, proporcional ao primeiro, com o número ao lado |
| Destaque (`.r-fact`) | Retrospectiva | Ícone, frase em negrito ("12 dias seguidos") e uma linha de contexto. No máximo 4 |
| Gráfico de colunas (`.viz`) | Retrospectiva | Veja "Gráficos" |
| Verso no player (`#bar-verso`) | Barra do player, em todas as telas da Clássica (1.9.3) | O verso cantado, numa linha, alinhado à esquerda, embaixo da capa, do nome e dos botões. No computador, a barra guarda o lugar dele em todas as músicas, se a biblioteca tem alguma letra que acompanhe: os botões não saem do lugar. No celular, ela cresce só nas músicas com verso, e a faixa toda, de 44 px, responde ao dedo. Clicar abre a letra inteira. A chave "Letra no player", em Ajustes → Letras, tira |
| Capa do player (`.bar-art`) | Barra do player | A capa e o nome da música abrem "Tocando agora"; não há um botão só para isso (1.9.2). No computador, o nome da música e o do artista têm 24 px de altura para acertar com o mouse, sem ocupar mais lugar (1.9.13). Com o mouse em cima, um véu preto de 52% mostra o ícone `expand`, e a dica diz a tecla (F). Com o foco, só o contorno: ele volta para a capa quando a tela fecha, e ela não pode ficar escura |
| Lado direito do player (`.bar-side`) | Barra do player | Letra, fila, volume, equalizador e Modo CD. A coluna nunca é menor do que os botões (`max-content`): numa janela estreita, quem cede lugar é o nome da música, e nada passa por cima do tempo (1.9.2) |
| Timer (`.nap`) | Barra do player, "Tocando agora" e Modo CD (1.9.13) | Só existe enquanto conta: a lua no destaque e, nas telas cheias, "27 min" ou "Fim da música". Na barra (a partir de 1000 px), só a lua, com o tempo na dica. No Modo CD, fica no alto, antes da lupa (no celular, só o número). Tocar abre o menu para mudar ou desistir. Para ligar, o ⋯ da música que toca: um timer desligado não ocupa lugar na tela |
| Músicas repetidas (`.dlg.rep`) | Ajustes → Sua biblioteca (1.9.13) | A linha só aparece quando há alguma. A janela agrupa por álbum e diz, em cada música, "Aparece: FLAC · 24 MB" e "Escondido: MP3 · 8 MB", com "Separar" à direita. "Apagar as cópias · 312 MB", em coral, já diz quanto espaço volta, e pergunta antes |
| Volume na tela cheia (`.np-loud`) | "Tocando agora", só no computador (1.9) | O alto-falante, que silencia, e a faixa, no canto de baixo à direita, na linha dos botões (180 px), como no player. Mais discreto que eles: sem número e sem rótulo à vista |
| Compartilhar trecho (`#np-share`, `#fx-share`) | No alto à direita em “Tocando agora” e nos controles de Tocando no Modo CD | Ícone de 20 px em círculo de 36 px com a cor de destaque. Área de toque de 44 × 44 px. O nome fica em `aria-label` e a dica em `title`. O botão some quando não há música |
| Letra andando (`.rolo`) | "Tocando agora", Modo CD | A letra inteira, que anda sozinha. Cada ponta some num degradê do tamanho do que está escondido daquele lado: no começo e no fim da letra, não há degradê nem vão. Cada verso é um botão que leva a música até ele. Só com o texto (`.plain`), 18 px, tudo em `--ink`, e rola à mão. Veja "Letra" |
| Verso (`.verso`) | Clássica e Modo CD, inclusive nos dois players pequenos | Apenas o verso atual. Com `.one`, uma linha só. Tocar abre a letra inteira. Veja "Letra" |
| Escolha de letra (`.lyr-hit`) | Diálogo "Letra de …" (1.9) | Linhas de pelo menos 56 px: o título em negrito, artista e álbum em `--mute` e, à direita, a duração e "Acompanha", "Só o texto" ou "Atual". A duração igual à da música fica em `--ink` e negrito: é ela que diz qual letra vai acompanhar. A atual tem borda de 2 px no destaque |
| Escolha de interface (`.choice.lay`) | Ajustes → Interface e Modo CD | Dois cartões lado a lado, cada um com um desenho pequeno da interface (`.lay-pv`, 92 × 64 px): a Clássica com barra lateral e player, o Modo CD com o disco e a barra segmentada. O escolhido (`aria-pressed`) tem borda e um fundo leve no destaque |
| Aparelho (`.dev`) | Ajustes → Seus aparelhos | Cartão `--panel`, cantos de 12 px: o ícone (`computer` ou `phone`, em `--mute`), o nome em negrito, o estado e "N músicas vieram de lá" em `--mute`, a barra de progresso (`.meter`, 6 px, trilho `--bg`) durante o envio e, se houver, um aviso, com os botões que resolvem a falha logo embaixo (`.dev-fix`: "Permitir a câmera", principal e pequeno, com o ícone `camera`; "O que fazer", pequeno, com o ícone `info` (1.9.9); e "Copiar detalhes", fantasma e pequeno, com o ícone `copy`; o fantasma que começa a linha recua 15 px, para o ícone ficar alinhado ao texto do aviso, e no celular eles ficam um embaixo do outro). Num computador sem câmera, "Permitir o microfone", com o ícone `mic`. "Trazer músicas de lá" (`.dev-rule`) são chips com fundo `--bg`; o escolhido, fundo `--ink`. À direita, "Sincronizar agora", que vira "Parar" enquanto as músicas passam, e "Desconectar" (fantasma, em coral). No celular (até 559 px), a regra e os botões descem para a largura toda, o rótulo da regra fica numa linha só dele e os dois botões vão para as pontas |
| QR code do pareamento (`.pair`) | Diálogo "Conectar outro aparelho" | Diálogo largo: o QR à esquerda (`.pair-qr`) e, à direita, três passos numerados (`.pair-steps`, números em `--ink`), o estado em negrito (`.pair-st`, `aria-live`) e "Copiar link". O QR é preto sobre branco nos dois temas (as câmeras leem escuro sobre claro), com a margem de 4 módulos da norma e módulos de 5 px inteiros (`--qr` = módulos com a margem; o link dá 49, ou 245 px). Enquanto o código não fica pronto, um quadrado `--panel` pulsa no lugar (`.pair-ph`). No celular, o QR fica centralizado em cima e o texto embaixo |
| Leitor de código (`.scan`) | Diálogo "Ler código" (celular) | O vídeo da câmera traseira num quadrado (até 320 px, cantos de 14 px, fundo `#111` enquanto a câmera abre), com uma moldura branca de 3 px no meio (`.scan-frame`, a 15% das bordas) e o resto escurecido em 28%. Embaixo, o estado em negrito (`.pair-st`, `aria-live`), a ajuda em `--mute` (`.scan-help`) e "Colar o link" (fantasma, pequeno, ícone `link`, alinhado ao texto como o "Copiar detalhes"), que abre um campo com "Conectar" (`.scan-paste`). Sem câmera, o quadrado some e o campo aparece direto |
| Detalhes da conexão (`.dev-details`) | Diálogo, quando a área de transferência não aceita "Copiar detalhes" | O texto em 13 px, quebrando linha, num bloco `--panel` com cantos de 10 px, para selecionar e copiar à mão |
| Trocar foto ou capa (`.picks`) | Menu de artista e de álbum | Diálogo largo: campo de busca, grade de resultados (cartões de pelo menos 96 px, com nome e apoio; a grade rola sozinha para os botões ficarem à vista) e a nota da fonte. O escolhido tem borda no destaque. Botões: "Escolher deste aparelho…", "Voltar ao padrão" (ou "Tirar a capa") e "Cancelar" |

### Camadas

| Camada | `z-index` | Notas |
| --- | --- | --- |
| A capa que viaja (`.air`, 2.3) | 4 | Cortada no tamanho de `#main`: não chega à barra do alto, ao player nem às abas, e fica por baixo da fila flutuante. Entre o mini player e "Tocando agora", 41, por cima dela. Não recebe toque |
| Fila flutuante (até 1199 px) | 30 | Abaixo da tela cheia e do Modo CD, que a cobrem; continua aberta quando eles fecham |
| Seleção (`.selbar`) | 35 | Acima da fila, abaixo do que ocupa a tela toda |
| Tela cheia (`#np`) | 40 | Deixa o `#app` inerte |
| Modo CD (`#fx`) | 44 | Deixa o `#app` inerte; nunca fica aberto junto com a tela cheia |
| Progresso da importação (`#task`) | 50 | |
| Diálogos (`.scrim`) | 70 | |
| Avisos (`.toasts`) | 80 | |
| Menus (`.menu`) | 85 | Também por cima de um diálogo (1.8): a janela de equalização abre um. Abrir um diálogo fecha o menu que houver. E por cima de um aviso (2.0.3; era 75): foi a pessoa que abriu o menu, e o aviso cobria os itens dele por até 8 segundos |
| Soltar arquivos (`#drop`) | 90 | |
| O que se arrasta (`.drag-tip`) | 95 | Só com o mouse |
| Outra Trilha aberta (`.copia`) | 100 | Tela cheia, por cima de tudo; deixa os outros filhos do `body` inertes (1.6.1) |

A tela cheia, o Modo CD, o progresso, os avisos, os menus e os diálogos ficam fora do `#app` no `index.html`: assim funcionam por cima da Clássica inerte.

## Ícones

- **Formato:** SVG inline desenhado à mão para a Trilha, sem biblioteca externa. `u.icon(nome)` devolve `<svg class="ic" viewBox="0 0 24 24">`.
- **Traço:** 1,8 px com pontas e junções arredondadas, cor `currentColor`, tamanho padrão de 22 px.
- **Nomes disponíveis:** `home`, `search`, `library`, `album`, `artist`, `note`, `heart`, `heartf`, `plus`, `play`, `pause`, `next`, `prev`, `shuffle`, `repeat`, `queue`, `repeat1`, `vol`, `vol1`, `mute`, `expand`, `down`, `left`, `right`, `more`, `minus`, `undo`, `x`, `sliders`, `eq`, `folder`, `file`, `trash`, `edit`, `mic`, `disc`, `wave`, `layout`, `check`, `download`, `upload`, `clock`, `info`, `refresh`, `computer`, `phone`, `list`, `link`, `scan`, `camera`, `stats`, `calendar`, `image`, `grip`, `lines`, `copy`, `spark`, `moon`.
- **Ícone novo:** acrescente o `<path>` no mapa `ICONS` de `js/util.js`, no mesmo estilo: grade de 24, só traço. As exceções preenchidas (com a constante `F`) são:
  - os de transporte: `play`, `pause`, `next`, `prev`;
  - `heartf` e `more`;
  - o alto-falante de `vol` e `mute`.
- **No HTML estático:** use `<i data-ic="nome"></i>`. O `ui.js` troca pelo SVG no carregamento.
- **`wave`** é a onda do logo na grade de 24 (aviso das músicas de exemplo, Mix do dia). O ícone `cd` abre o Modo CD. **`layout`** desenha a Clássica (barra lateral e player) e volta do Modo CD para ela; **`image`** é "Trocar foto…" e "Trocar capa…". **`grip`** é a alça de mudar a ordem, **`lines`** abre a letra inteira no Modo CD, e **`copy`** é "Duplicar". **`eq`** (1.8) são três controles em pé, em alturas diferentes: tudo o que é do equalizador. **`moon`** (1.9.13) é o timer para parar de tocar. **`disc`** ficou só nos separadores "Disco 1 / Disco 2" de álbuns com mais de um disco, onde quer dizer o número do disco. **`computer`** e **`phone`** são os aparelhos em "Seus aparelhos" (o do cartão segue o nome: "Celular Android", "Tablet Android", "iPhone" e "iPad" ganham `phone`).

## Gráficos

Só a Retrospectiva tem gráficos. As regras valem para qualquer gráfico novo:

- **Forma pelo trabalho do dado:**
  - um total vira número grande, não gráfico;
  - ranking vira lista com barras horizontais de uma cor só;
  - distribuição no tempo (horas, dias da semana, meses, dias, anos) vira colunas.
- **Cor:**
  - colunas em `--viz-soft` e o pico (o maior valor) em `--coral`;
  - as duas cores foram conferidas com um validador de paletas (daltonismo e contraste) sobre o fundo claro e o escuro;
  - texto nunca usa a cor das colunas: valores e legendas ficam em `--ink` e `--mute`.
- **Marcas:**
  - colunas de no máximo 24 px, com 2 px de espaço entre elas e topo arredondado de 4 px, apoiadas na base;
  - valor diferente de zero tem pelo menos 2 px de altura.
- **Eixo:**
  - linhas de grade finas em `--line`, só no 0, no meio e no topo;
  - o topo é um número redondo (`niceTop`), escolhido para o pico ocupar de 75% a 100% da altura.
- **Rótulos:**
  - só o pico ganha o número em cima, com fundo `--bg` para cobrir a linha de grade;
  - no eixo de baixo, poucos rótulos: 0h, 6h, 12h, 18h; nos 30 dias, um por semana terminando hoje.
- **Legenda em frase:** cada gráfico diz a conclusão em texto ("Você ouve mais às 21h"), para quem não olha o desenho.
- **Interação:**
  - dica com o valor ao passar o mouse, ao tocar (fica até tocar fora) e pelo teclado (Tab entra no gráfico; ←, →, Home e End andam entre as colunas, sem mexer na música);
  - o texto da dica entra por `textContent`.
- **Acessibilidade:**
  - cada coluna é `role="img"` com `aria-label` completo;
  - cada gráfico tem o botão "Ver como tabela" (`aria-pressed`), que troca o desenho por uma tabela de verdade.
- **Largura:** a tela usa *container queries* (`.r-body`): duas colunas a partir de 880 px; números em 2 colunas abaixo de 640 px.

## Letra

### Onde fica (1.9.7, 1.9.10, 1.9.14)

Em qualquer janela, a capa vem primeiro, depois o título, o artista e **somente o verso atual**. Esse verso pode ocupar várias linhas. Tocar nele abre a letra inteira no lugar da capa.

- **Visualização simples da Clássica** (`.np.simple`). A própria capa é o botão para alternar os detalhes. A imagem, o título, o artista e o verso ficam centralizados. Embaixo, a barra de progresso sem tempos e os botões Anterior, Tocar/Pausar e Próxima. O cabeçalho, as abas, as etiquetas e as ações secundárias ficam ocultos. Sem letra sincronizada, o espaço do verso fica livre.
- A coluna simples fica no centro, com a capa quadrada de até 680 px e margens iguais no alto e embaixo. No celular deitado, título, artista e controles ficam à direita da capa, com o verso abaixo dos dois lados. A entrada do verso só tem movimento vertical quando há espaço para a linha inteira durante toda a transição.
- **O lugar dela é fixo.** A altura sai da janela, e a letra se ajeita dentro dela. Um verso de uma palavra ou de quatro linhas não empurra a capa, o título nem um botão.
- **O lugar é do tamanho dos versos de verdade** (1.9.10). São duas linhas no computador e três no celular, com a letra no tamanho cheio. A medida veio de 3.323 versos de 59 músicas conhecidas (só os números, nunca os textos): metade tem até 32 letras; 90%, até 51; 99%, até 69. Na Clássica do computador, entre 16% e 24% deles ocupam duas linhas, conforme a janela; no celular, mais de 40% ocupam duas, e até 3%, três. **Não tire esse espaço para fechar um vão:** o verso comprido encolheria ou correria para o lado.
- **O verso curto fica no meio do lugar dele**, com o mesmo espaço em cima e embaixo. Antes ele encostava no nome, e o resto virava um vão antes da barra.
- **O que nenhum verso usa não fica embaixo da letra.** No Modo CD, vai para o disco. Na aba Capa do computador, para as margens de cima e de baixo, iguais: `--np-in`, que cresce com a janela até 52 px (o meio-termo da 1.9.7 entre a capa maior e o conjunto no centro), e, quando é a largura que limita a capa, `--np-inset`. No celular alto, divide-se entre as partes da coluna (`--air`, até 28 px em cada uma).
- **Tamanho:** o que o lugar permitir, sem passar de um limite. Um verso comprido diminui até 14 px; se nem assim couber, corre para o lado enquanto é cantado, e para com a música.
- **A letra inteira começa logo embaixo do nome e termina logo acima da barra** (1.9.10). Antes, mais da metade da caixa ficava em branco depois do último verso, para ele poder chegar ao alto.
- **Na letra inteira**, o verso cantado está em `--ink`, os próximos em 61% da tinta e os anteriores em 48%.
- **Numa caixa baixa,** o verso cantado fica no alto, com os próximos embaixo. Numa alta, a um terço, com o que acabou de passar em cima.
- **A troca de verso** leva 0,42 s. Com "reduzir movimento", é na hora.
- **Alinhamento:** à esquerda na Clássica, como o nome; no meio no Modo CD, como o título, com as linhas do mesmo comprimento (`text-wrap: balance`).
- **Sem letra,** no lugar dela, o motivo em poucas palavras, em `--mute` ("Buscar letras na internet", "Instrumental"). Clicar leva à aba Letra.

### Compartilhar trecho

O ícone de compartilhar na cor de destaque abre a mesma janela na Clássica e no Modo CD (1.9.10; antes, era um item do ⋯). Ele fica perto de quem lê a letra e de quem procura no ⋯: no alto à direita em "Tocando agora", em todas as abas, e, no Modo CD, na fileira de curtir, embaixo dos botões de tocar no celular e ao lado deles no computador. Não ocupa o lugar da capa, do nome nem do verso. A prévia aparece acima dos controles no celular e ao lado deles em telas largas. A seleção tem marcas de confirmação e aceita as setas do teclado. O cartão e o vídeo têm 1080 × 1080 px, com título e artista ao lado da capa local, versos em destaque e a marca da Trilha no rodapé. O fundo combina a cor da capa com `--bg`. Sem capa, aparece a onda da Trilha.

Nas duas abas, a lista deixa visíveis as marcas dos versos escolhidos e a contagem até cinco. Trocar de aba preserva a escolha. Em **Vídeo com áudio**, a prévia começa no primeiro verso marcado. Com letra sincronizada, o intervalo aparece abaixo da lista e o botão de gerar mostra a duração. Ao lado do intervalo, **−** e **+** ajustam a margem **Final** em passos de 0,25 s. Cada botão tem 44 px de área de toque. O ajuste some quando não há espaço para estender o canto. Sem marcações de tempo, aparecem os controles de início e fim.

A última legenda continua na tela durante a margem. Trocar de aba conserva a margem. Escolher outros versos refaz o cálculo automático. Mudar os versos ou a margem descarta a prévia gravada.

Na prévia pronta, **Baixar vídeo** permite guardar o arquivo sem enviar. Quando o aparelho aceita compartilhar arquivos, **Compartilhar** é o botão principal e um aviso explica o download junto com o envio. A mensagem de estado informa separadamente se a Trilha solicitou o download e se conseguiu guardar a cópia.

### Meus vídeos

O menu da música e **Ajustes** abrem a mesma lista, do vídeo mais recente para o mais antigo. Cada linha reúne o botão de assistir, o título, o artista, o intervalo, a data e o tamanho. A lixeira fica separada e pede confirmação. Abrir um vídeo permite assistir, baixar ou compartilhar. Em telas baixas e largas, o vídeo fica à esquerda dos controles. A lista vazia explica como guardar o primeiro vídeo.

### Sem letra

Em "Tocando agora", a aba **Letra** (1.9) nunca é um beco sem saída. Sem letra, ela diz por quê numa frase e, se houver o que fazer, mostra um botão só:

- **Busca desligada:** "Sem letra", o que a Trilha pode fazer, o que vai para a internet e "Buscar letras na internet" (principal). É o único convite do app para ligar a busca: nada de aviso por cima da música.
- **Buscando:** uma linha, "Buscando a letra…", e a letra entra no lugar quando chega. Sem animação de espera.
- **Não achou, instrumental, sem internet, sem resposta:** o motivo em poucas palavras e a saída ("Procurar com outro nome", "Tentar agora"), sem o destaque.
- **De onde veio:** depois do último verso, "Letra do LRCLIB" em `--mute`, com "Trocar" ao lado. Fica no fim para não disputar com a letra.
- **O diálogo** já abre com a busca feita. As que acompanham a música vêm primeiro. "Abrir arquivo .lrc…", "Usar a do arquivo" e "Tirar a letra" só aparecem quando servem. No toque, o teclado não sobe sozinho.
- **Palavras:** "acompanha" e "só o texto". Nunca "sincronizada", "LRC" (fora do nome do arquivo), "timestamp" nem "metadados".

No Modo CD, o convite fica no lugar do verso e leva à mesma busca. Com uma música instrumental ou sem o que fazer, o lugar fica vazio, e nada muda de posição.

## Mini player e Ajustes (2.8)

**O mini player**, na Clássica do celular, dá ao título o espaço antes reservado ao **+**. Arrastar de lado troca a música: a capa e o nome vão com o dedo, e a próxima vem colada neles, na mesma linha, até tomar o lugar. Onde a fila acaba, eles cedem um pouco e voltam. Nada anda sem o dedo, e os botões não saem do lugar. Um toque na capa ou no nome abre **Tocando agora**, onde **+** continua disponível.

**Ajustes** é uma lista de nove partes. Cada linha traz o ícone num quadrado de 46 px na cor de destaque, o nome, o estado de agora ("Nenhum conectado", "Abre no Modo CD") e a seta, com 62 px de altura: num celular de 780 px, a lista cabe sem rolar. Cada parte abre numa página só dela, com o nome no alto e a seta de voltar. No computador, a parte fica ao lado da lista, sem as setas, e a linha dela tem o fundo `--panel`. O que apaga dados fica no fim de **Backup e dados**, com a pergunta de sempre.

## Modo CD

**Direção permanente.** A referência é o gesto de ouvir um CD físico. A caixa guarda a foto e a lombada, o papel traz faixas e letras, o disco tem serigrafia sobre metal e o aparelho tem teclas e visor. Preserve essas diferenças em toda evolução deste modo. A pessoa quer se aproximar da experiência analógica, sem vinil. Folhear as caixas deixa a música atual continuar.

**Uma fileira em cima, o objeto no meio, um bloco só embaixo (2.0).** A pessoa achou que o modo estava "com muita informação" e pediu: "revise a interface, melhore a usabilidade, deixe mais minimalista e mais bonito". Toda tela do Modo CD segue esse desenho, e cada função mora num lugar só. Antes de pôr mais um botão à vista, veja se ele cabe no 🔍 ou no ⋯.

| Tela | No alto, à esquerda | No meio | Embaixo |
| --- | --- | --- | --- |
| **Coleção** | as abas **Coleção** e **Tocando** | a caixa do CD, com a ponta das vizinhas; o nome, o artista e o ano; **Ouvir** e **Encarte** | o mini player |
| **Encarte** | a seta de voltar e as abas **Faixas** e **Letras** | a folha de papel (duas, numa tela larga) | o mini player |
| **Tocando** | **Coleção** e **Tocando** | o disco no aparelho, o título, o artista e o álbum, o verso | a barra, a duração e os botões |
| **Letra inteira** | a seta; no meio, a música e o artista | os versos | a barra, os dois tempos e os botões |
| **A seguir** | a seta, "A seguir" e "de *nome do CD*" | a lista | o mini player |

- **No alto à direita**, a lupa e o ⋯ continuam no mesmo lugar. A Coleção acrescenta a ordem. O ícone da Interface Clássica aparece a partir de 375 px, exceto com o timer ativo ou a letra inteira aberta. A primeira opção do ⋯ sempre faz a troca. Em seguida vêm **Navegar** e **Adicionar músicas**. As ações seguintes são do CD, da música ou da fila.
- **Nas páginas de Navegar**, a seta volta uma etapa e o botão com um CD volta direto ao ponto de partida. A área central recebe as mesmas telas completas da Clássica, com o player embaixo. O título da música leva a Tocando. A barra lateral e as abas da Clássica ficam escondidas.
- **Na Clássica**, o ícone de CD fica no player também no celular. Em menos de 360 px o atalho de adicionar à playlist fica em Tocando agora para dar espaço ao nome da música.
- **Fundo.** Três manchas radiais fixas usam a cor da capa e tons vizinhos, e uma cor entra por cima da outra em 1 s quando a capa muda. Na Coleção, elas ficam a 22%, e a luz vem do CD escolhido: entre dois CDs, ela tem um pouco da cor de cada um, conforme o dedo (2.4). O fundo mantém a escala durante a escuta.
- **Texto sobre a cor:** a tinta com transparência (`--fx-soft`, 68% de `--ink`), e não `--mute`, para o contraste valer sobre qualquer cor do campo. O destaque continua sendo a cor da capa.

**Coleção.**
- **A caixa** tem lombada estriada, tampa transparente e um reflexo curto embaixo, na mesa. Ela fica fechada, no meio (2.3): o disco só aparece quando ela abre. O tamanho dela (`--size`) só depende da janela: nem o nome, nem a música, nem a letra o mudam. No celular, 67% da largura, e até 72% numa tela alta, em que sobrava um terço da altura vazio (2.1); no computador, até 560 px. As vizinhas somem para trás com um véu da cor do fundo (45% e 74%), sem ficar transparentes: caixa de acrílico não deixa ver a de trás através da capa.
- **A luz no plástico é a de uma janela (2.4; refeita na 2.5).** Ela entra pela esquerda e pega a parte de cima da tampa: uma borda nítida em diagonal, 30% de luz junto dela (17% na 2.5, que a pessoa achou fraca), quase igual por dentro, que cai para baixo. Ela atravessa a caixa inteira, também a lombada, porque a tampa é uma peça só (2.5.1). O título e o desenho da capa continuam legíveis. Numa capa escura, aparece a luz; numa clara, o quarto em volta, um pouco mais escuro. Quando a caixa vira, o reflexo vai para o mesmo lado, à frente dela, e sai pela borda; na que chega, entra pela borda e se acomoda com ela. Vai com o dedo, sem atraso. **Parada a caixa, a luz para (2.4.1).** Na 2.4, a da caixa do meio ia e voltava sozinha: parecia bonito num vídeo de poucos segundos e, no celular, cansava. Um reflexo responde ao dedo, à caixa que gira ou ao disco que toca, e nunca se mexe do nada.
- **O nome** nunca é cortado, e os botões nunca saem do lugar por causa dele: a altura é fixa, e o corpo da letra diminui (de 42 px até caber em duas, três ou quatro linhas). Embaixo, "artista · ano" numa linha.
- **Dois botões:** **Ouvir** (com a cor da tinta; vira "Tocando", com as barras que se mexem, no CD que já toca) e **Encarte**. Tocar na caixa do meio é o mesmo que **Ouvir** (2.8.12, pedido da pessoa; até a 2.8.11, abria o encarte). Numa playlist vazia, leva a pôr músicas nela.
- **A caixa abre (2.3)** ao ouvir o CD. A tampa vira para a esquerda, pela lombada, com o encarte preso por dentro; o disco solta do berço, passa por cima da tampa e assenta na bandeja; a caixa fecha e sai. Ele solta com a tampa já aberta e vai num arco só, sem parar no meio (2.4). A volta à Coleção não o guarda: o CD que toca fica no aparelho (2.4). A caixa, o berço e o encarte usam as cores do disco e do papel que já existiam (`--steel`, `--case`, `--deck-edge`, `--paper`). A tampa em pé não chega às abas, e o disco não sai da tela.
- **Passar os CDs:** deslizar o dedo, um peteleco (quanto mais rápido, mais CDs, até seis), a roda do mouse e ← →. Não há setas nem contador na tela.
- **A estante segue o dedo (2.1).** A caixa anda o mesmo que ele, e cada uma gira, encolhe e escurece conforme sai do meio. Solta, ela para no CD mais perto, sem passar do ponto e voltar. O nome de um CD sai e o do outro entra no meio do caminho entre os dois.
- **O trilho** (`#cd-rail`, 2.1) aparece só enquanto se passam os CDs, numa estante com 24 ou mais, e some 2,4 s depois. O botão dele mostra a letra (por título ou artista) ou o ano, nunca um número de ordem, e arrastá-lo vai direto até lá. No celular, fica entre os botões e o mini player; na tela larga, no meio do alto. Onde encostaria em alguma coisa, não aparece. É uma exceção pedida pela pessoa à regra de não ter mais nada à vista na estante: não o deixe fixo.
- **A ordem** (`#cd-sort`, 2.0.2) é só o ícone `sort`, o mesmo de Procurar. O nome do botão diz a ordem de agora, e o menu marca com ✓. Escolher uma leva ao primeiro CD dela: com o do meio parado, só as pontas dos vizinhos mudariam, e pareceria que nada aconteceu. A 2.0 deixou a ordem só dentro de Procurar, e a pessoa sentiu falta dela: não a esconda de novo. O botão some quando há um CD só.
- **A etiqueta** (`#cd-only`) só existe quando a estante não mostra todos os CDs: "Playlists" ou o nome de um artista, com ×. Tocar nela volta para todos, no CD de antes. No celular em pé, fica embaixo do alto; no resto, no meio dele, e um nome comprido é cortado antes de chegar às abas e aos botões.
- **Curtidas** e **Mix do dia** são os dois primeiros CDs das playlists.

**Procurar** (🔍 ou /) ocupa a tela do celular e só abre o teclado ao tocar no campo. As quatro abas são **Álbuns**, **Artistas**, **Playlists** e **Músicas**. Álbuns e playlists seguem a ordem da estante. Músicas inclui as faixas avulsas e usa a ordem de título. Ao digitar, aparecem os melhores resultados de cada tipo e a opção **Ver mais**. Selecionar um CD o traz para o centro, um artista filtra a estante e uma música toca. **Nova playlist** é a primeira linha das playlists. Os avisos ficam junto ao rodapé durante a busca.

**O encarte** tem papel claro e tinta escura nos dois temas. No computador e no tablet deitado, a capa e a lombada ocupam a página esquerda; no celular e no tablet em pé (2.0.3), é uma folha só, e a capa vira uma miniatura no topo. O índice usa números de largura fixa e duração à direita. Cada letra tem uma página em fonte serifada, com rolagem vertical e mudança de página pelas setas ou gesto lateral, e "1 de 3" no rodapé. Nas bordas da área de leitura, os 12 px finais suavizam o corte durante a rolagem. O recuo de 16 px mantém inteiros os versos nas duas pontas. A marca muda em 160 ms ou de imediato com movimento reduzido. O verso cantado fica marcado como por uma caneta marca-texto na cor do disco (34% de `--disc-tint`), e o papel anda com ele, a um terço da altura. Quem está lendo outro trecho não é puxado de volta. A marca é só no papel: nas outras telas, o verso cantado se destaca pela cor da letra. A seta, Esc e Voltar levam à estante, ou a Tocando, se foi de lá que a pessoa abriu.

**O mini player** mantém a mesma altura na estante, em Faixas e em A seguir, mesmo ao mudar para uma música sem letra. Tem o disco do aparelho, girando enquanto toca (2.4; antes, a capa), e o nome, que abrem Tocando, controles de reprodução, uma linha para o verso e um fio de progresso na borda de baixo. No computador também há volume. Em **Letras**, a linha do verso dá lugar a mais papel. Assim, o texto aparece uma única vez e os controles ficam no mesmo lugar ao folhear as músicas. A tela baixa em paisagem já usa uma única linha de controles.

**Tocando.**
- **O disco** (`--art`) tem sempre o mesmo tamanho e o mesmo lugar: é o que sobra da altura, tirando a barra, o texto e os botões. Perto de 300 px num celular de 360 × 727 e de 500 px numa janela de 1250 × 903.
- **Embaixo dele:** o título, "artista · álbum" (o artista leva aos CDs dele; o álbum, com a capa em miniatura ao lado (2.1), ao encarte) e o verso de agora. Tocar no verso abre a letra inteira. Sem letra, no lugar do verso fica o que dá para fazer ("Procurar letra", ou "Escolher um CD" quando nada toca).
- **A barra segmentada (2.1.1)** tem 5 px de luz no fundo de 9 px do visor e 44 px para o dedo, também com o celular deitado. Os segmentos têm passo de aproximadamente 11 px, com 2 px de intervalo. O trecho tocado usa `--screen-ink` e o restante mistura 19% dessa cor com `--screen`. A curva do equalizador tem seus próprios 44 px logo abaixo, sem interceptar os toques na barra. A marca só aparece durante a interação. Ao apontar, aparecem o tempo e o verso daquele ponto. Ao arrastar, a letra na tela acompanha a posição.
- **O visor (2.7)** fica embaixo do disco, com um terço da altura por cima da borda, onde não há nada escrito. Tem 226 pontos de largura, os rótulos **Faixa** e **Tocando** ou **Pausa**, algarismos de sete segmentos com os apagados quase invisíveis, e até 15 números de faixa: a atual acesa, as que passaram apagadas. Ao ler um disco, o que muda é o que os mesmos segmentos dizem: **Lendo**, com traços, e **Faixas** e **Tempo total**. Só o tempo pisca na pausa, uma vez por segundo. Ele nunca cobre o nome do artista nem muda de tamanho.
- **A tampa (2.7)** é 9% maior que o disco, com o aro à vista, mais claro do lado da janela. Fica em pé enquanto o disco chega ou sai, fecha em 0,25 s depois que ele assenta, e só então ele gira. O reflexo é o da mesma janela que passa pelas caixas da Coleção, no mesmo lugar, e só se mexe com ela. Fechada, nada nela se move. Com movimento reduzido, já está fechada. O clique só soa com os sons do aparelho ligados e antes da música.
- **Os tempos.** O visor alterna entre o tempo decorrido e o restante. A duração fica à direita da barra. Na letra inteira, o visor sai de cena e o tempo decorrido aparece à esquerda. A coluna mantém o lugar dela para que o nome da curva do equalizador continue no centro. Durante o descanso, o controle do equalizador some junto com as teclas secundárias.
- **Os botões.** No celular, duas fileiras: aleatório, anterior, tocar, próxima e repetir; embaixo, curtir, **Compartilhar trecho** e "A seguir". No computador, uma só: à esquerda, curtir, + e **Compartilhar trecho**; no meio, os cinco; à direita, **A seguir** e o volume. As três teclas do meio têm curso curto, como as de um aparelho.
- **Faixa atual.** As laterais do CD ficam livres, sem miniaturas, títulos ou setas, também durante o arrasto. Só o disco passa por elas, por menos de meio segundo, quando a próxima música é de outro CD.
- **Troca de disco (2.1).** De um CD para outro, o disco sai por um lado e o próximo entra pelo outro, já impresso. Entre faixas do mesmo CD, ele continua na bandeja.
- **Arrasto.** O CD acompanha um pouco o dedo ou, se a música daquele lado é de outro CD, sai junto com ele. Um deslocamento de 28% da largura ou um gesto rápido troca de faixa. Para a esquerda, avança; para a direita, volta. Para cancelar, retorne ao centro.
- **Título:** peso 800, `letter-spacing` -0,035em, no máximo 3 linhas, de comprimentos parecidos, em três tamanhos pelo comprimento (até 108, 76 ou 54 px). Com a letra na tela, `clamp(22px, min(2.4vw, 4.4dvh), 34px)`, e o comprido diminui até caber numa linha; com 17 px, passa a ter duas, na mesma altura. As palavras entram uma a uma: sobem 0,42em saindo de um desfoque, em 0,8 s, com 60 ms entre elas. Só quando a música muda: ao voltar para Tocando com a mesma, o título já está lá (2.1).
- **Letra** (1.9.4): o verso atual embaixo do artista, no meio do lugar dele: duas linhas no computador, três no celular. Veja "Letra".

**"A seguir"** abre pelo botão, pela tecla Q ou puxando os botões de Tocando para cima; puxar a lista para baixo, do começo dela, fecha. Linhas de 64 px: capa, título e artista, a marca "Na fila" nas que a pessoa pôs, × ou ⋯ e a alça ≡, que muda o lugar. É uma lista só, na largura de leitura (760 px).

**O disco.**
- **A impressão.** Use a face impressa do CD quando houver foto, com a borda do disco da foto na borda do CD e o furo no eixo: nenhum fundo da foto pode aparecer em volta (1.9.24, `js/disco.js`). Mantenha a tipografia da foto livre de sobreposição. Para a arte feita com a capa, procure as regiões de maior contraste e detalhe e ajuste a composição entre o aro transparente e a borda. Reserve a faixa inferior para o título em até duas linhas e o crédito. A cor do papel e da tinta acompanha a capa. O ano e a quantidade de faixas seguem a curva da borda superior, fora do visor. A caixa e a bandeja usam a mesma impressão, sem logotipo da Trilha.
- **O miolo (2.3)** é plástico transparente, do furo até onde começa o metal: um anel de empilhar e um risco de luz, e, através dele, o que está embaixo. Na bandeja, é o eixo com três presilhas claras, que viram um anel de luz quando o disco gira; na caixa, o berço.
- **Personalizar CD** (no ⋯ do CD e no da música) abre a prévia com arrasto, setas, zoom e escolha de imagem local. Em telas baixas, o disco fica à esquerda dos controles. Ao lado de **Escolher imagem** há um lugar só, discreto: **Usar a capa**, com a foto do disco como ela chegou, ou **Restaurar**, quando a pessoa mudou alguma coisa. A busca na internet tem chave própria em Ajustes, logo depois de Fotos e capas, e não aparece aqui.
- **Movimento.** Durante a reprodução, a impressão passa rapidamente por baixo da luz. Misture um arco desfocado que gira com a média de uma volta, reduzindo as oscilações de brilho. A borda e o aro têm marcas discretas que acompanham o giro. A partida é curta e a frenagem termina com o título de pé. A luz é de dois pares de leques com as cores do arco-íris, por cima da tinta, e balança 7° para cada lado em 9 s, toda junta, como num disco que gira quase plano debaixo de uma lâmpada só (2.5). Tocando, elas ficam a 70%; parado, a 50%, para o título continuar escuro (2.5.1). Ela não dá voltas: o que gira devagar na tela inteira enjoa. Quando o disco sai do lugar, no dedo ou de uma tela para a outra, as cores viram para continuar apontando para a lâmpada. Com movimento reduzido, o disco e a luz ficam parados.
- **Aparelho.** A bandeja escura tem aro chanfrado, e o visor verde mostra a faixa, o estado da reprodução e o tempo. Com um disco novo, ele diz LENDO e, em seguida, quantas faixas e minutos o disco tem. Quando é a pessoa que põe o CD, a música espera por isso (2.3): uns 2,5 segundos, do toque à primeira nota, com o disco já girando e o ▶ pulsando. Um toque em qualquer lugar pula. Tocar nele troca o tempo que passou pelo que falta, como a tecla TIME (2.1). Sem música, a bandeja aparece vazia, com o convite embaixo.
- **O fim do CD (2.3).** O disco freia até o título ficar de pé, o visor mostra quantas faixas e minutos ele tem, e no lugar do verso fica "O CD terminou. **Tocar de novo**". Nada muda de lugar, e nenhum aviso passa por cima do disco.
- **Os sons (2.3)** são curtos, secos e baixos, de plástico e de motor: a caixa, o disco que solta e assenta, a lente, as teclas, o freio. Ficam bem abaixo da música, e nenhum salta sobre os outros (2.8.2). Passar os CDs na Coleção é mudo. Só soam com ela parada. A chave, em Ajustes, vem desligada. Não acrescente um som que não seja o de uma peça do aparelho que se mexe na tela, nem um que confirme um toque.

**Descanso:** em Tocando, sem ninguém mexer por 5 s (10 s no toque), a fileira do alto e os botões somem em 0,9 s, e o cursor também. **Nada muda de lugar nem de tamanho** (1.9.3): o disco, o título, a letra e a barra ficam onde estavam. Ao mexer, tudo volta em 0,3 s. No toque, os três botões do meio ficam.

**Deitado** (até 560 px de altura): na Coleção, a caixa de um lado, o nome e os botões do outro, e o mini player numa linha só. Em Tocando, o disco à esquerda, com o título, o artista e os botões ao lado; embaixo dos dois, de ponta a ponta, o verso e a barra.

**Avisos:** ficam no alto, no meio, sem cobrir o título. O fim de um CD em Tocando não gera aviso (2.3). Em "A seguir", ficam logo acima do mini player: em cima, cobririam a lista.

**Ao mudar uma medida:** rode `node tests/fluxo.mjs telas`, `node tests/encarte.mjs` e `node tests/verso.mjs vazios`, e olhe as capturas (`CAPTURAS=pasta`). As telas não rolam: o que não cabe fica cortado, e o primeiro teste aponta. O último aponta um vão em volta da letra e também um lugar pequeno demais para o verso comprido.

## Equalizador

Versão 1.8. A ideia é uma só: **cada música tem o som dela, e quem troca é a Trilha**. A pessoa escolhe olhando desenhos, e não números.

- **O desenho da curva** (`.ez-g`) é o som que ela faz, do grave (esquerda) ao agudo (direita): uma linha de 2,5 px no destaque, 16% do destaque entre ela e o traço do zero, e o traço em `--track`. É sempre a mesma peça, em cinco tamanhos: 40 px nos botões de escolha, 56 px nos cartões, 84 px na janela, 120 a 140 px no editor e 150 px na página. A altura acompanha a curva mais forte, para uma suave não virar uma reta. Uma curva plana, ou que não está em uso, fica em `--mute`.
- **Embaixo do desenho grande**, os 10 valores, cada um na coluna da faixa dele. No celular, em 13 px; os de cinco letras ("+14,5"), um pouco menores, na mesma linha, para dois vizinhos não se encostarem. O editor põe os controles nessas mesmas colunas.
- **A página** tem três abas:
  - **Agora:** um cartão `--panel` com a música, o nome da curva em 24 px, de onde ela vem ("Escolhida para esta música", "Escolhida para todas de Maré Alta") e o desenho. Ao lado (embaixo, no celular), "Trocar a curva". Depois, "Intensidade" e "Últimas músicas", com o nome da curva de cada uma no destaque.
  - **Curvas:** "Criar curva" e "Colar equalizações", a busca em pílula, os cartões e "Onde cada curva toca". A regra de uma música que não está na biblioteca fica com a capa em 45%.
    - **Todas as curvas são contadas** (1.9.1). O título diz "Curvas com nome 5" e, na mesma linha, à direita, "32 curvas próprias ›" ("32 próprias ›" no celular). Um toque troca os cartões pelas próprias, que são os valores escritos na regra de uma música: o cartão leva o nome da música e do artista. O mesmo lugar, então, diz "5 com nome ›" e volta. Até a 1.9, a tela dizia só "Curvas 5", e quem tinha curvas em músicas achava que elas não contavam.
  - **Arquivo:** linhas como as de Ajustes (`.set-row`): o que faz, em negrito, uma frase e o botão. "Como escrever o texto" abre ali mesmo, com uma seta ao lado que gira.
  - **Sem nenhuma curva**, nada de abas: uma frase, "Colar equalizações" (principal) e "Criar curva".
- **Escolher uma curva** (`.ez-tile`): botões de pelo menos 124 × 90 px com o desenho e o nome. O escolhido tem borda de 2 px no destaque e 7% dele no fundo. Com o mouse em cima, a borda fica em `--ink`; no toque, não, porque ficaria presa no último botão tocado. Tocar num deles já faz ouvir, e nada fica salvo: o cartão diz "Ouvindo, sem salvar ainda", e **"Só esta música"** e **"Todas deste artista"** sobem para o pé da tela, sempre à vista (`.ez-use.on`), até a pessoa decidir. O que já vale tem um ✓.
- **Comparar** (`.ez-ab`, 1.9.13): "Com a curva" e "Sem a curva", embaixo do desenho, na página, na janela da música que toca e no editor. Sem a curva, o desenho fica a 40% e os valores passam para `--mute`, ainda legíveis. A linha embaixo do nome diz "Tocando sem a curva, no mesmo volume", e nada muda de lugar.
- **A janela "Equalização"** (`.dlg.ez-win`) é essa mesma escolha para qualquer música ou artista, a partir de um menu ou do player. 580 px no computador; no celular, sobe de baixo com a largura toda e cantos de 18 px em cima.
- **A mesma janela para um álbum, uma playlist, um gênero, as Curtidas ou as músicas marcadas** (1.9.13): em cima, o que já toca ali ("9 com rock, 3 sem curva"). Com curvas diferentes, o desenho mostra todas juntas, em linhas mais finas, sem valores. O botão principal diz o número ("Todas as 12 músicas"), e o outro só aparece quando há as que estão sem curva ("Só as 3 sem curva").
- **O editor** (`.dlg.ez-ed`): no computador, 860 px, com 10 controles em pé. No celular, a tela toda, com uma linha por faixa: o nome, −, a faixa de arrastar, + e o valor. − e + têm 44 px, mudam de meio em meio, e segurar repete. O desenho fica preso no alto enquanto as linhas rolam (não com o celular deitado, onde sobraria uma linha só). Graves, médios e agudos aparecem embaixo do desenho, para quem não conhece Hz.
  - **O desenho se arrasta** (1.9.13): um ponto de 11 px por faixa, em cima da linha, que cresce para 17 px na mão. O nome da faixa e o valor aparecem no canto oposto, onde o dedo não cobre. Com o celular deitado, os pontos somem, e o dedo rola a tela.
- **Um controle que tem zero no meio** pinta do zero até onde está (`.ez-r`), e não da ponta.
- **Colar** (`.dlg.ez-paste`): "Colar do que copiei" e "Abrir arquivo", a caixa de texto e "Conferir". O resumo vem antes de "Aplicar": uma frase com quantas curvas e regras mudam e a lista, com + (nova), as setas de `refresh` (troca) e a lixeira (sai). Com erro, a frase em coral diz a linha e o que há de errado, e a caixa continua como estava.
- **Pedir curvas a uma IA** (`.dlg.ez-ai`, 1.9.13): aberto pela aba Arquivo ou, para as músicas de uma lista, pelo último botão da janela dela ("Pedir a uma IA"). Dois passos numerados, no destaque: "Leve o pedido" e "Traga a resposta". O texto do pedido fica recolhido em "Ver o pedido". A resposta passa pelo mesmo resumo de "Colar".
- **No player:** o botão `eq` na barra (a partir de 1000 px), ligado quando há uma curva tocando; em "Tocando agora" e no Modo CD, uma etiqueta com o nome da curva ("Sem curva", "Experimentando", "Desligado"). A etiqueta só existe para quem tem alguma curva: quem não usa o equalizador não vê nada de novo.
- **Palavras.** A pessoa lê "curva", "regra", "intensidade", "grave" e "agudo". Não lê dB, ganho, banda, preamp, limitador nem Q. Quando o volume baixa para a curva caber, o cartão diz "toca mais baixo, para não distorcer". Hz aparece só como nome da faixa. "Sem equalização" é a curva plana; `plano` só no texto.
- **Excluir** pergunta antes e lista as regras que saem junto. Toda mudança tem "Desfazer" no aviso.
- **Uma busca sem resultado** diz isso uma vez só, com o que foi procurado (Nada encontrado para “xyz”).

## Aparelhos conectados

Versão 1.5 (com o leitor de código e os avisos de conexão da 1.6, e as novas tentativas da 1.7). O celular com as mesmas músicas do computador. Tudo acontece em Ajustes → Seus aparelhos, em diálogos e no indicador de transferência.

- **Sem aparelho:** uma frase ("Tenha no celular e no tablet as mesmas músicas daqui, com as mesmas curtidas, playlists, curvas do equalizador, contagens de plays e Retrospectiva") e o botão principal "Conectar outro aparelho". No celular, a nota "Comece pelo computador" vem antes (abrir a Trilha nele, tocar em "Conectar outro aparelho" e depois em "Ler código" aqui); os botões são "Ler código" (principal, ícone `scan`) e "Mostrar código daqui" (secundário). Com um aparelho conectado, o celular mostra os dois lado a lado, embaixo dos cartões.
- **Conectar:** o diálogo do QR (componente "QR code do pareamento") diz o que fazer em três passos curtos (no celular ou tablet, abrir a Trilha em Ajustes → Seus aparelhos e tocar em "Ler código"; apontar para o código, ou, sem a Trilha nele ainda, usar a câmera dele e tocar no link; deixar a Trilha aberta nos dois) e mostra o estado numa linha só: "Preparando o código…", "Esperando o outro aparelho…", "Aparelho encontrado. Terminando a conexão…", "Pronto: conectado com o Celular Android." Pronto, o diálogo fecha sozinho em 1,5 s, e os dois aparelhos mostram o aviso "Conectado com o …".
- **Só aparelhos da mesma pessoa** (2.2.3): conectar junta as bibliotecas e não tem volta, então as duas janelas em que a conexão começa avisam, uma frase em cada. Embaixo dos passos do QR, em `--mute`: "Conecte só aparelhos seus: com o de outra pessoa, as curtidas, playlists e estatísticas dos dois se misturam, e desconectar depois não separa." Em "Conectar aparelhos?", como segundo parágrafo: "Se o outro aparelho for de outra pessoa, cancele: …". Quem aponta a câmera por "Ler código" não vê pergunta; o texto de lá diz "No seu computador…". Não ponha mais uma confirmação: a pessoa conecta os próprios aparelhos, e o caso raro é o outro.
- **Ler código** (celular e tablet): "Abrindo a câmera…" e, com a câmera aberta, "Aponte para o código que aparece no computador.". Um QR de outro lugar diz "Este código não é da Trilha…" (no máximo a cada 3 s) e o leitor continua. Com o código certo, o diálogo fecha e a conexão segue direto em "Conectando…", sem a pergunta "Conectar aparelhos?": apontar a câmera para o código já foi a escolha. Sem câmera, com a câmera bloqueada ou sem leitor de QR no navegador, uma frase diz o motivo e o campo de colar aparece.
- **No celular, pelo link:** o link abre a Trilha e pergunta antes ("Conectar aparelhos?", com "Cancelar" e "Conectar"); depois, "Conectando…" com o que está fazendo. Na primeira vez, "Quais músicas trazer?": "Todas as músicas" e, se fizer diferença, "Só as curtidas e as das playlists", cada uma com quantas são e o tamanho, e "Agora não". A frase de baixo lembra que curtidas, playlists e estatísticas ficam iguais de qualquer jeito.
- **Durante a transferência**, o cabeçalho reserva um espaço fixo para a seta e a porcentagem. Em Ajustes o cartão de cada aparelho já tem progresso e **Parar**. Em Tocando agora e no Modo CD, o anel no **⋯** mantém livres os controles. O item **Recebendo músicas** ou **Enviando músicas** abre a mesma janela que o toque na porcentagem. A janela mostra aparelho, contagem, volume transferido e barra. **Fechar**, Esc e Voltar deixam a transferência em curso. Só **Parar** a interrompe.
- **Estado do aparelho:** uma linha curta, do mais importante para o menos: o que está acontecendo agora ("Recebendo 3 de 21 músicas · 12 MB de 80 MB"), uma pausa ("Pausado aqui até você tocar em “Sincronizar agora”", ou "Pausado no Celular Android" até ele voltar), se o outro está aberto ("Aberto agora"; "Aberto em segundo plano", com a Trilha de um celular fora da tela, 1.9.9; "Visto há 5 min") e, depois de um "·", "sincronizado hoje às 14:05". Avisos que pedem ação ficam numa segunda linha (`.dev-warn`), em frase completa.
- **Quando falta a permissão do Android** (1.6.2): o cartão mostra o estado de sempre ("Aberto agora"), o motivo e o que fazer, sem esperar uma tentativa falhar:
  - no celular: "Falta uma permissão: sem ela, o Android não deixa o Chrome falar com o Computador Windows pelo Wi-Fi. Toque em “Permitir no Android” e aceite os avisos. As músicas vêm em seguida.", com o botão principal "Permitir no Android" (ícone `phone`). Enquanto a pessoa responde, o botão fica desligado, com "Esperando a permissão…", e o texto vira "Aceite os avisos do Chrome e do Android. As músicas vêm em seguida.";
  - depois de uma recusa, o caminho pelas configurações do celular, com os nomes que aparecem lá: "…abra Apps → Chrome → Permissões → Dispositivos por perto e escolha Permitir (a permissão é do Chrome, não da Trilha)…". O botão continua;
  - no computador: "Falta uma permissão no Celular Android…" e onde tocar nele. O botão fica só onde resolve;
  - fora de Ajustes, um aviso com ação: "Para trocar músicas com o Computador Windows, falta uma permissão do Android.", "Permitir", por 20 s e uma vez por abertura. Em Ajustes, o botão já está na tela, e o aviso não aparece.
- **Quando as músicas não passam** (a conexão direta não abriu): o aviso do cartão diz o motivo provável em palavras simples e uma ação, nos dois aparelhos, sem termo técnico (nada de mDNS ou multicast na tela; o README explica para quem quiser):
  - "O Wi-Fi não deixou os dois aparelhos se acharem." No celular, com o botão "Permitir a câmera" e a frase que diz para que serve a permissão ("…o navegador deixa a Trilha usar o endereço deste celular no Wi-Fi… A câmera só serve para ler códigos."). No computador: "No Celular Android, abra a Trilha em Ajustes → Seus aparelhos e toque em “Permitir a câmera”…": o botão fica só onde a ação resolve, e o outro aparelho diz onde tocar. Desde a 1.7, o computador também ganha o botão ("Permitir a câmera", ou "Permitir o microfone", se ele não tem câmera) quando é o endereço dele que falta;
  - "…os dois parecem estar em redes diferentes (um no 4G, ou em outro Wi-Fi)…"; "O Celular Android não respondeu pelo Wi-Fi." e, depois, o botão que ajuda ("Toque em “Permitir a câmera”…") ou, sem um, "Deixe a Trilha aberta na tela dele e confira se os dois estão no mesmo Wi-Fi, com o mesmo nome." (1.9.9: antes, o aviso listava as causas da rede numa frase só, e a pessoa não sabia por onde começar);
  - "Os dois parecem estar em redes diferentes dentro de casa: um segundo roteador, um repetidor com rede própria ou uma VPN ligada…" (1.9.9), quando os endereços à mostra provam isso;
  - "A Trilha está fora da tela no Celular Android, e assim ele pode segurar a conexão. Abra a Trilha nele e deixe na tela: a conexão recomeça sozinha." (1.9.9), no lugar dos textos que culpam o Wi-Fi, quando o celular avisou que está com outro app na frente ou com a tela apagada;
  - "Os dois aparelhos chegaram a se conectar, mas a conexão caiu antes de começar. Deixe a Trilha aberta e na frente nos dois e toque em “Sincronizar agora”." (1.6.1; só quando a conexão chegou a abrir);
  - "Copiar detalhes" ao lado, para pedir ajuda, e o aviso continua na tela enquanto a Trilha tenta de novo sozinha (1.7): as tentativas vêm uma atrás da outra, e o que fazer não pode piscar. Sem mais o que a pessoa possa fazer, o texto termina em "A Trilha continua tentando sozinha.". Ao tocar em "Sincronizar agora" e falhar com motivo conhecido, o aviso do canto diz "Veja em Ajustes → Seus aparelhos o que fazer.".
- **"O que fazer"** (1.9.9): o aviso do cartão fica em uma ou duas frases, e os passos vão para uma janela, "Para o Celular Android se conectar". Uma lista numerada curta (até cinco, `.pair-steps`), do mais simples ao que não depende do roteador. Cada passo começa pelo que fazer, em negrito e `--ink`, e segue com o porquê ou o como, em `--mute`. Só entram os passos que valem para aquele par, e nunca um que a pessoa não possa dar dali. No fim, uma nota tranquiliza: "Enquanto isso, curtidas, playlists e escutas continuam passando pela internet." Os botões são "Fechar" e "Tentar agora", o principal.
- **Erros:** dizem o que fazer com o código ou com a rede, sem termo técnico: "Este código não funciona. No computador, toque em “Conectar outro aparelho” de novo e leia o código novo."; "O outro aparelho não respondeu. Confira se o código ainda aparece na tela dele e leia de novo.".
- **Transparência:** a nota no fim da seção diz por onde as coisas passam: as músicas vão direto, e curtidas, playlists e escutas passam cifradas por "servidores públicos da rede Nostr, que não conseguem ler nada". É o único lugar em que o nome da rede aparece, para quem quiser saber.
- **Dentro do Claude** (o artefato) e fora de `https`, a seção explica onde funciona, com o link do site.

## Página de entrada

Versão 2.2.3 (`amigos/index.html`). É o que um amigo vê ao abrir o link: o que a Trilha é, do que ela precisa e como instalar. As cores, a fonte, os botões e o jeito de escrever são os do app.

- **Ordem:** o que é, com "Abrir a Trilha" (principal) e "Como instalar"; a ressalva de que ela não vem com músicas; as telas de verdade, no tema do aparelho; "Você precisa ter os arquivos"; o Modo CD numa imagem larga; "Como instalar"; e "Bom saber". A ressalva fica no alto porque é a primeira surpresa de quem espera um streaming.
- **Como instalar:** três passos numerados por aparelho, com o verbo primeiro. A página abre nos passos do aparelho de quem lê, e um seletor (iPhone, Android, Computador) mostra os outros. Sem script, os três aparecem, um embaixo do outro.
- **Bom saber:** o que a pessoa se arrependeria de não ter lido (o backup, as bibliotecas que se misturam, o que ainda está em teste no iPhone), e não uma lista de vantagens. Cada item tem um título que já diz o principal e até três frases.
- **Medidas:** texto de 17 px (18 px a partir de 960 px), nada abaixo de 15 px, botões de 48 px e seletor de 44 px. Coluna de até 1.120 px. Abaixo de 600 px, só a tela do celular; a partir daí, a do computador com o celular na frente, cobrindo só a barra lateral. A partir de 760 px, o título de cada seção fica à esquerda do texto.
- **Dentro de outro app** (o navegador do Instagram, por exemplo), um aviso no alto diz em que navegador abrir: ali não dá para instalar, e o que se guarda some com o app.
- **O que não entra:** o nome de quem fez ou de quem mandou, link para o código, elogio, comparação com outros serviços e promessa do que ainda não foi testado.
- **O cartão do link** (`amigos/img/cartao.jpg`, 1200 × 630) tem o logo, uma frase e as telas. As mensagens mostram a imagem pequena, então a frase é grande.

## Uma Trilha por vez

Versão 1.6.1. Com a Trilha aberta duas vezes no mesmo aparelho, uma delas mostra este aviso, que cobre a tela toda.

- **Forma:** fundo `--bg`, sem transparência, para não parecer que a Trilha por baixo ainda responde. Uma coluna central de até 440 px, texto centralizado e espaço de 12 px entre as peças. Por cima, o logo da onda com 72 px. Depois, o título (22 px, peso 800), o porquê (15 px, `--mute`), o que a outra está fazendo (15 px, `--ink`, peso 600, só quando há) e o botão principal "Usar aqui".
- **Títulos:** "A Trilha já está aberta em outra janela" (esta espera a vez) e "A Trilha foi aberta em outra janela" (esta perdeu a vez).
- **O porquê:** "Só uma Trilha funciona por vez em cada aparelho, para uma não desfazer o que a outra muda." Depois, no celular, "No celular, o app da Trilha e a Trilha aberta no Chrome contam como duas."; no computador, "A janela do app instalado e uma aba do navegador contam como duas.".
- **O que a outra faz:** uma frase com a consequência de "Usar aqui", para a pessoa decidir sabendo o que perde. Por exemplo: "Ela está tocando música agora. Se você usar aqui, a música de lá para." Há também as frases de sincronizar, adicionar músicas e conectar um aparelho. Com o link do código aberto no próprio aparelho que mostra o código: "Este link é do próprio aparelho que mostra o código. Leia o código com a câmera do celular, ou abra o link no outro aparelho.".
- **Comportamento:** o foco vai para "Usar aqui" e fica nele; o resto da página fica inerte, e teclas, colar e arrastar não passam. Quando a outra fica livre, o aviso some sozinho, sem toque.

## Motivo de onda

A linha em onda é onda sonora e é o caminho da trilha. É um desenho só, um período de onda com pontas redondas: `M120 256C166 176 210 176 256 256S346 336 392 256` num quadro de 512. Ele aparece em:

- **Logo** (`.logo`): quadrado arredondado (cantos de 22%) em coral fixo `#f2555a`, com a onda branca no meio, desenhada por um SVG em `data:` no próprio CSS. O logo não acompanha a cor da capa. `.logo.big` (96 px) aparece na abertura (respira devagar enquanto carrega) e no véu de arrastar arquivos; na biblioteca vazia ele cresce até 136 px, com uma sombra coral.
- **Capa que falta** (`.cover.ph`): degradê diagonal no tom do álbum (`--h`, um hash do nome; coral quando não há tom, como em "Nada tocando") com a onda branca translúcida no centro.
- **Cartões de gênero e década** (`.genre .ic`): a onda sozinha, com 20 px, ao lado do nome. É a única cor do cartão. Até a 1.9.1, o cartão inteiro era colorido, com três ondas brancas no canto: vários deles juntos chamavam mais atenção do que as capas.
- **Retrospectiva** (`.r-hero::after`): quatro ondas finas saindo pela direita, na cor do destaque. A cor vem de `--accent` através de uma máscara (`mask` com o SVG), por isso acompanha a capa que está tocando.
- **Ícone do app do Claude para computador:** o mesmo ícone do app instalável, desenhado em canvas (`platform.js`, `drawIcon`). Na barra de menus, só a onda em preto (`trayIcon`).
- **Ícone do app instalável:** os arquivos de `icons/` (seção seguinte).
- **Músicas de exemplo:** capas ilustradas em canvas (ondas, sol, órbita, lua, colinas, cidade), em paletas próprias de cada álbum.

## Ícone do app

A onda do logo, em versão de ícone. Todos os arquivos saem de um desenho só, gerados por `node tools/icones.mjs` (precisa do Playwright com Chromium): ele escreve `icons/icon.svg` e renderiza os PNG. Cor chapada, sem degradê: os sete arquivos somam uns 45 KB.

- **Desenho:** fundo coral `#f2555a` e a onda branca, traço de 44 num quadro de 512, pontas redondas. Sem texto e sem letras: fica legível a partir de 16 px.
- **`any`** (`icon-192.png`, `icon-512.png`, `icon.svg`): quadrado com cantos arredondados (raio de 112 em 512) e cantos transparentes. É o que aparece no menu Iniciar, na barra de tarefas, no Dock e na aba.
- **`favicon-32.png`:** o mesmo, com o traço mais grosso (64), para continuar legível em 32 px.
- **`maskable`** (`maskable-192.png`, `maskable-512.png`): coral até a borda e a onda a 80%, dentro da zona segura (o círculo central de 80%). O Android recorta em círculo, gota ou "squircle" sem cortar a onda.
- **Apple** (`apple-touch-icon.png`, 180 px): coral até a borda, onda a 90% (o iOS arredonda os cantos, não recorta em círculo).
- **Cores da janela:** `theme-color` acompanha o tema, `#ffffff` no claro e `#0b0b0c` no escuro (o `--bg` de cada um). A tela de abertura do app instalado pelo Chrome usa o fundo escuro; a do APK segue o tema do celular.
- **APK** (`android/app/src/main/res/`):
  - **Ícone adaptável:** vetor com o fundo coral e a onda do mesmo tamanho da do `maskable` (o quadro de 512 vira os 108 dp do ícone, com a onda a 80%). Assim, ele sai igual ao do app instalado pelo Chrome. A mesma onda serve de ícone monocromático (Android 13). No Android 7, PNG feito de `icon-512.png`.
  - **Abertura:** o `icon.svg` a 128 dp sobre o fundo do tema, que some em 300 ms quando o site aparece.
  - **Atalhos:** os desenhos de Retrospectiva (`stats`), Buscar (`search`) e Curtidas (`heart`), em coral sobre branco.
  - **Ao mudar o ícone,** mude também os vetores dos dois APKs e gere APKs novos (`android/LEIA-ME.md`).
- **O app que toca a música** (`android/player/src/main/res/`, 1.7.1): a mesma onda, com as cores trocadas: onda coral sobre o fundo escuro `#0b0b0c`. É para os dois apps poderem ficar no mesmo celular sem se confundir.
  - **O símbolo na barra de cima e na notificação** (`drawable/ic_trilha.xml`): só a onda, num quadro de 24 dp, em branco. O Android pinta esse símbolo de uma cor só e ignora o resto: um ícone com fundo viraria um quadrado cheio.
  - **A cor da notificação** é o coral; em geral, o Android usa a da capa.
- **Ícone novo:** mude o desenho em `tools/icones.mjs` e rode de novo; mantenha a onda como única figura, sem nome nem letras dentro do ícone. Teste o `maskable` com recorte em círculo antes de trocar. Se mudar a onda, mude junto o `.logo` do CSS e o `drawIcon` do `platform.js`.

## Movimento

- **Durações curtas:**
  - 0,1–0,2 s em cores e escalas de botão;
  - 0,15 s no surgimento de menus e diálogos (`pop`, `fade`);
  - 0,2 s nos toasts;
  - 0,11 s num cartão e 0,09 s numa linha para responder ao dedo parado neles, e de 0,2 a 0,26 s para voltar (2.3). O cartão encolhe um pouco, e a linha ganha o fundo de quando é escolhida. Quem só passa o dedo para rolar não vê nada acender;
  - 0,4 s para a capa ir do cartão até o alto da tela dele, enquanto a tela de antes some em 0,28 s, e 0,38 s para voltar (`js/viagem.js`, 2.3). Só de um cartão, e de volta: menus, abas e links trocam a tela na hora;
  - 0,42 s para a capa do mini player chegar a "Tocando agora", que sobe 60 px em 0,32 s, e 0,38 s para voltar. No celular, puxada para baixo, a tela acompanha o dedo e sai em 0,18 s, ou volta ao lugar em 0,24 s (1.9.3);
  - 0,42 s na troca de verso, com 50 ms entre uma linha e a seguinte;
  - a entrada do Modo CD varia a opacidade por 0,45 s, sem zoom, e a saída, por 0,28 s (2.8.10),
  - de 0,42 a 0,5 s nas passagens entre as telas dele (`js/passagens.js`, 2.1), só com `transform` e `opacity`. **A volta faz o caminho da ida, ao contrário:** a capa sai da caixa e vira como a primeira página do encarte, e fecha até a caixa; o disco do aparelho desce girando até o mini player, com o nome e os botões, e sobe de volta (0,5 s, 2.4), enquanto a estante chega por trás, a caixa do meio primeiro; o verso cantado sobe até o lugar dele na letra e desce de volta. A tela nova já responde ao toque desde o primeiro instante. **Nada some num corte** (2.8.10): o que a tela de antes mostrava se apaga em 0,18 s, e um gesto no meio de outro parte de onde cada peça está. Dentro da Coleção também (2.8.11): ao trocar os CDs da estante, os de antes se apagam, os novos chegam dos lados, e o que continua no meio não se mexe. A única só de ida é a caixa que se abre para pôr outro CD, em 1 s;
  - a estante anda com uma mola sem rebote, de uns 0,45 s para um CD (2.1);
  - 0,15 s nas linhas que abrem espaço para a que se arrasta, ao mudar a ordem de uma playlist, e 1 s no fundo da linha que acabou de entrar.
- **Animações contínuas** só com significado:
  - barrinhas de equalizador na música que está tocando (param quando pausa);
  - pulso no botão de tocar enquanto carrega;
  - o logo respirando (diminui e volta, 1,4 s) no lugar do conteúdo enquanto o app abre. Ele só aparece se a abertura passar de 0,4 s (`.booting`);
  - no Modo CD, as palavras do título, a troca de linha da letra, a rotação da estampa e a luz do disco durante a reprodução, também no mini player (2.4). A luz na caixa da estante só anda com ela (2.4.1).
  - o ícone sobre a capa pulsando enquanto o trecho de uma música carrega, ao montar uma playlist.
- **Rolagens suaves** (prateleiras, letra) viram instantâneas com "reduzir movimento".
- **Com `prefers-reduced-motion: reduce`**, todas as animações e transições são desligadas. No Modo CD, as palavras do título já aparecem inteiras, o campo fica parado e "A seguir" abre de uma vez.

## Acessibilidade

- **Alvos:** todo controle tem pelo menos 44 × 44 px (um nome que é link no meio de um texto, pelo menos 32 px de altura). Quando o desenho é menor (chips, chave, botão `+` da barra lateral, abas da tela cheia, ação do toast), um pseudo-elemento invisível aumenta a área clicável. As faixas de progresso e volume têm 44 px de altura com margem negativa, sem mudar o layout. Os botões ficam por cima delas (`.btns` com `z-index: 1`).
- **Mouse e teclado** (1.9.3): depois de um clique, espaço é sempre tocar e pausar, e as letras são sempre atalhos, mesmo com o foco num botão ou numa faixa. Para quem chegou ao controle pelo teclado, espaço o aperta, como em qualquer página. Uma tecla segurada não repete a ação.
- **Abas** (`role="tab"`, 2.0.1): com o foco do teclado numa delas, ←, →, Home e End trocam de aba. Depois de um clique com o mouse, as setas continuam a andar na música.
- **Foco:** contorno de 2 px no destaque (`:focus-visible`). Ao trocar de tela, o foco vai para o `<h1>` (para o leitor de tela anunciar a tela nova), sem contorno nele: o título não é um controle, e o contorno aparecia como uma caixa em volta do nome da tela. Nas listas, só a linha selecionada entra no Tab, e as setas fazem o resto.
- **Leitores de tela:**
  - rótulos em todos os botões de ícone;
  - o texto de um diálogo lido junto com o título (`aria-describedby`, 2.0.1), e não só o botão com o foco;
  - `aria-pressed` nos modos;
  - `aria-checked` nas chaves;
  - `aria-valuetext` nas faixas ("1:02 de 3:45");
  - cada linha da lista anuncia "título, artista, tocando agora".
- **Tela cheia:** é um `role="dialog"` com `aria-modal`. O resto do app fica `inert` enquanto ela está aberta, e o foco volta ao botão que a abriu.
- **Modo CD:** a Clássica fica `inert` por baixo. A barra é um `role="slider"` com `aria-valuetext`; as abas são um `tablist`; cada cartão diz o que toca. Ao esconder, o foco volta a quem abriu o Modo CD.
- **Nada só com o mouse:** o que se arrasta também se faz de outro jeito. A ordem de uma playlist muda com Alt + ↑ ↓; músicas entram numa playlist pelo menu ou pela tecla A; a capa do Modo CD tem os botões de anterior e próxima ao lado; várias músicas se selecionam com Shift + ↑ ↓ e Ctrl + A.
- **Contraste:** texto e destaque com pelo menos 4,5:1 (veja "Cores").
- **Alto contraste do Windows** (`forced-colors: active`, 1.8.1): o sistema troca as cores pelas da pessoa e apaga fundos e sombras. Some tudo o que é desenhado só com fundo: a barra de tempo, as chaves, a aba escolhida, os gráficos. O bloco do fim de `css/app.css` devolve cada um, só com as cores do sistema (`CanvasText`, `Canvas`, `Highlight`, `HighlightText`). Um componente novo desse tipo entra nele, e o grupo `contraste` de `tests/situacoes.mjs` confere pelas cores da foto.
- **Rolar é diferente de mexer:** o dedo que passa por cima de um controle deslizante ou da barra do Modo CD, indo para cima ou para baixo, rola a tela e não muda nada.
- **Campos de texto** têm 16 px, para o iPhone não aproximar a tela.

## Tom do texto

- **Língua:** português do Brasil, tratando a pessoa por "você". Frases curtas.
- **Botões** com verbo no infinitivo e objeto claro: "Adicionar pasta", "Escolher arquivos", "Limpar tudo", "Desvincular".
- **Erros** dizem o que aconteceu e o que fazer, com o botão certo no toast:
  - "Permita o acesso à pasta “Música” para tocar." com o botão "Permitir";
  - "“Nome da música” foi pulada: não encontrei o arquivo.", e um aviso só quando são várias: "4 músicas foram puladas: não encontrei os arquivos.";
  - "A música parou: a saída de som não respondeu." com o botão "Continuar";
  - "Este navegador não toca ALAC. No Safari funciona; ou converta para FLAC."
- **O que para a música sempre se explica** (1.9.12), também quando nada deu errado: "Todas as músicas de “Nome” já tocaram.", com "Tocar de novo". Um aviso que surge com a janela minimizada espera a pessoa voltar.
- **O aparelho pelo nome dele** (2.0.3): "neste tablet", "nas configurações do celular" (`u.kind()`). Quando não dá para saber qual é o outro, ele é "o outro aparelho". O mesmo botão tem o mesmo nome em toda situação, porque as instruções falam dele.
- **Confirmações** só para o que não tem volta ("Limpar a biblioteca?", "Desvincular pasta?"). Elas explicam o que acontece com os arquivos: "Os arquivos originais não são tocados."
- **Números** com plural certo (`u.plural`: "1 música", "12 músicas") e separador de milhar brasileiro.
- **Aspas curvas** (“ ”) em nomes vindos da biblioteca.
- **Termos técnicos** só onde ajudam quem procura, como em "um .lrc com o mesmo nome da música, na mesma pasta". Nunca em mensagens de erro, nem no equalizador (veja "Equalizador", em "Palavras").
- **Sem** caixa alta com espaçamento, sem emojis como ícone, sem slogans.

## O que não fazer

- Não imite a marca de nenhum serviço real: nome, logo, ícones característicos, o verde do Spotify ou layouts copiados pixel a pixel.
- Não ponha borda nem fundo colorido em cartões de álbum. A capa basta.
- Não crie cores fora dos tokens. Para uma variação, use `color-mix()` sobre um token.
- Não use o destaque em texto longo nem em mais de um elemento "principal" por tela.
- Não ponha a letra ao lado da capa, e não deixe a letra, o título ou a música mudarem a capa de tamanho ou um botão de lugar.
- Não introduza fonte nova, biblioteca de ícones ou framework de CSS.
