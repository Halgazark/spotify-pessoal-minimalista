#!/usr/bin/env python3
"""
Gera o pacote para compartilhar a Trilha com pessoas ou com outras IAs.

    python3 tools/empacotar.py                              (a versão que está em js/util.js)
    python3 tools/empacotar.py 1.8                          (outro número no nome dos arquivos)
    python3 tools/empacotar.py --desde trilha-1.9.3.zip     (também separa o que mudou desde aquele pacote)
    python3 tools/empacotar.py --teste                      (também prepara uma cópia para amigos abrirem no computador)
    python3 tools/empacotar.py --site                       (também monta o site dos amigos)

Cria em dist/:
  trilha-<versão>.zip          o projeto inteiro (código, documentação, testes e ferramentas) numa pasta trilha/
  trilha-<versão>-teste.zip    com --teste, o app na edição dos amigos, para abrir no computador, e um guia curto
  trilha-<versão>-para-ia.md   a documentação e o app num arquivo de texto só, para IAs que não aceitam .zip
  trilha-<versão>-mudou.zip    com --desde: só os arquivos novos e alterados, cada um na sua pasta, prontos para
                               arrastar para o projeto no GitHub
  site/                        com --site, o que vai para o repositório do site dos amigos: a página de entrada (amigos/)
                               na raiz e o app em app/. trilha-<versão>-site.zip traz o mesmo

Ficam de fora: dist/, __pycache__, node_modules, o que o Gradle gera, a chave do APK e o que começa com ponto
(menos o .gitignore e o .nojekyll). Os testes e os apps para Android vão só no .zip.
Só usa a biblioteca padrão (Python 3.8 ou mais novo).
"""
import datetime
import os
import re
import shutil
import sys
import zipfile

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FORA = {'dist', '__pycache__', 'node_modules', 'build'}
COM_PONTO = {'.gitignore', '.nojekyll'}
# Nunca vão no pacote: a chave de assinatura do APK e o que aponta para ela ou para o SDK desta máquina.
SEGREDOS = {'local.properties', 'keystore.properties'}
FORA_EXT = ('.pyc', '.jks', '.keystore', '.apk', '.aab')
# Ordem de leitura do arquivo único: a documentação, a casca (com o manifesto e o service worker do app instalável),
# o visual e os scripts na ordem em que o navegador carrega. O que não estiver aqui vem depois, em ordem alfabética.
PRIMEIROS = ['COMECE-AQUI.md', 'AGENTS.md', 'README.md', 'docs/ARQUITETURA.md', 'docs/DESIGN.md', 'docs/HISTORICO.md',
             'docs/REFERENCIAS.md', 'index.html', 'manifest.json', 'sw.js', 'css/app.css']
# Só no .zip: juntos, fariam o arquivo único passar do que muitas IAs leem de uma vez.
SO_NO_ZIP = ('tests/', 'android/', '.')
LINGUAGEM = {'.md': 'markdown', '.html': 'html', '.css': 'css', '.js': 'javascript', '.mjs': 'javascript',
             '.py': 'python', '.json': 'json', '.svg': 'xml', '.txt': 'text'}


def arquivos():
    """Todos os arquivos do projeto, com caminho relativo à raiz e barras normais."""
    achados = []
    for pasta, subpastas, nomes in os.walk(RAIZ):
        subpastas[:] = sorted(p for p in subpastas if p not in FORA and not p.startswith('.'))
        for nome in sorted(nomes):
            if (nome.startswith('.') and nome not in COM_PONTO) or nome in SEGREDOS or nome.endswith(FORA_EXT):
                continue
            achados.append(os.path.relpath(os.path.join(pasta, nome), RAIZ).replace(os.sep, '/'))
    return achados


def conteudo(caminho):
    with open(os.path.join(RAIZ, *caminho.split('/')), 'rb') as f:
        return f.read()


def ordem_dos_scripts():
    """Os <script src="..."> do index.html, na ordem em que aparecem."""
    return re.findall(r'<script[^>]*\bsrc="([^"]+)"', conteudo('index.html').decode('utf-8'))


def ordenar(lista):
    prioridade = {c: i for i, c in enumerate(PRIMEIROS + ordem_dos_scripts())}
    return sorted(lista, key=lambda c: (prioridade.get(c, len(prioridade)), c))


def versao_do_app():
    """O número em js/util.js. O index.html tem de dizer o mesmo: é por ele que o sw.js percebe uma versão nova."""
    def achar(caminho, padrao):
        m = re.search(padrao, conteudo(caminho).decode('utf-8'))
        return m.group(1) if m else None

    no_util = achar('js/util.js', r"V\.versao = '([^']+)'")
    no_index = achar('index.html', r'<meta name="versao" content="([^"]+)"')
    if not no_util or no_util != no_index:
        sys.exit(f'A versão está diferente em js/util.js ({no_util}) e no index.html ({no_index}). Deixe as duas iguais.')
    return no_util


def kb(n):
    return f'{n / 1024:.1f} KB'.replace('.', ',')


def rel(p):
    return os.path.relpath(p, RAIZ).replace(os.sep, '/')


def cerca(texto):
    """Uma crase a mais que a maior sequência de crases do texto (mínimo 3), para o bloco não fechar antes da hora."""
    maior = max((len(m) for m in re.findall(r'`+', texto)), default=0)
    return '`' * max(3, maior + 1)


def arquivo_do_app(c):
    return c in ('index.html', 'sw.js', 'manifest.json') or c.startswith(('js/', 'css/', 'fonts/', 'icons/'))


def zipar(destino, lista, pasta=''):
    """Os arquivos do projeto, como estão no disco; ou, num dicionário, caminho → conteúdo já pronto."""
    with zipfile.ZipFile(destino, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for c in lista:
            if isinstance(lista, dict):
                z.writestr(pasta + c, lista[c])
            else:
                z.write(os.path.join(RAIZ, *c.split('/')), pasta + c)
    with zipfile.ZipFile(destino) as z:
        defeito = z.testzip()
    if defeito:
        sys.exit(f'O .zip saiu com defeito em {defeito}.')
    print(f'{rel(destino)}: {len(lista)} arquivos, {kb(os.path.getsize(destino))}')


ENDERECO = re.compile(r'<link rel="canonical" href="(https://[^"/]+/(?:[^"]*/)?)">')


def endereco(caminho, texto):
    """O endereço em que a página fica, escrito nela uma vez só."""
    achados = ENDERECO.findall(texto)
    if len(achados) != 1:
        sys.exit(f'{caminho}: esperava um <link rel="canonical"> com o endereço, terminado em barra. Achei {len(achados)}.')
    return achados[0]


def site_dos_amigos(lista):
    """O que vai para o site dos amigos: caminho → conteúdo. O app é o mesmo, byte por byte: só o index.html muda, com o
    endereço de lá, a marca da edição (V.amigos, em js/util.js) e o cartão que o WhatsApp mostra junto do link."""
    tudo = {'.nojekyll': b''}
    for c in lista:
        if arquivo_do_app(c):
            tudo['app/' + c] = conteudo(c)
        elif c.startswith('amigos/'):
            nome = c[len('amigos/'):]
            tudo['README.md' if nome == 'LEIA-ME.md' else nome] = conteudo(c)
    entrada = tudo['index.html'].decode('utf-8')
    app = tudo['app/index.html'].decode('utf-8')
    endereco('index.html', app)
    raiz = endereco('amigos/index.html', entrada)
    cartao = re.findall(r'^<meta (?:name="(?:description|twitter:card)"|property="og:[^"]+") .*>$', entrada, re.M)
    novo = '\n'.join([f'<link rel="canonical" href="{raiz}app/">', '<meta name="edicao" content="amigos">',
                      *(m.replace(f'"{raiz}"', f'"{raiz}app/"') for m in cartao)])
    tudo['app/index.html'] = ENDERECO.sub(lambda _: novo, app).encode('utf-8')
    return tudo


def montar_site(dist, versao, lista):
    pasta = os.path.join(dist, 'site')
    shutil.rmtree(pasta, ignore_errors=True)
    tudo = site_dos_amigos(lista)
    for c, dados in tudo.items():
        fim = os.path.join(pasta, *c.split('/'))
        os.makedirs(os.path.dirname(fim), exist_ok=True)
        with open(fim, 'wb') as f:
            f.write(dados)
    print(f'{rel(pasta)}/: {len(tudo)} arquivos, {kb(sum(map(len, tudo.values())))}')
    zipar(os.path.join(dist, f'trilha-{versao}-site.zip'), tudo)


def antes(pacote):
    """O que havia num pacote antigo: caminho → conteúdo. Só lê, não extrai nada."""
    try:
        with zipfile.ZipFile(pacote) as z:
            tudo = {i.filename.replace('\\', '/'): z.read(i) for i in z.infolist() if not i.is_dir()}
    except (OSError, zipfile.BadZipFile) as e:
        sys.exit(f'Não consegui ler {pacote}: {e}')
    raiz = next((n[:-len('js/util.js')] for n in tudo if n.endswith('js/util.js')), None)
    if raiz is None:
        sys.exit(f'{pacote} não parece um pacote da Trilha: não tem o js/util.js.')
    return {n[len(raiz):]: d for n, d in tudo.items() if n.startswith(raiz)}


def em_texto(destino, versao, lista):
    textos, binarios = [], []
    outros = [c for c in lista if c.startswith(SO_NO_ZIP)]
    for c in lista:
        if c in outros:
            continue
        dados = conteudo(c)
        try:
            textos.append((c, dados.decode('utf-8'), len(dados)))
        except UnicodeDecodeError:
            binarios.append(c)
    hoje = datetime.date.today().strftime('%d/%m/%Y')
    partes = [
        f'# Trilha {versao}: a documentação e o app num arquivo só\n',
        f'Gerado em {hoje} por `tools/empacotar.py`. São {len(textos)} arquivos, todos inteiros, '
        'cada um num bloco de código com o caminho no título.\n',
        'A Trilha é um player de música local feito em HTML, CSS e JavaScript puros, sem build e sem dependências. '
        'A pessoa adiciona os próprios MP3 e FLAC, e as músicas e os dados ficam no navegador, nos aparelhos dela.\n',
        '**Se você é uma IA que vai mudar este projeto,** comece pelo primeiro arquivo, `COMECE-AQUI.md`, na parte '
        '"Para a IA", e leia depois o `AGENTS.md`. Para uma parte do app, procure o nome dela em `docs/ARQUITETURA.md` e em '
        '`docs/HISTORICO.md`. Entregue sempre o ZIP completo com a documentação atualizada e o código editável, '
        'mesmo depois de publicar. Para gerar o pacote completo, use o repositório ou o ZIP original como base.\n',
        '## Arquivos\n',
        '\n'.join(f'- `{c}` ({kb(n)})' for c, _, n in textos) + '\n',
        f'Só no `trilha-{versao}.zip`, para este texto caber em mais IAs:\n',
        '- os testes: ' + ', '.join(f'`{c}`' for c in outros if c.startswith('tests/')) + ';\n'
        f'- os dois apps para Android: a pasta `android/`, com {sum(c.startswith("android/") for c in outros)} arquivos;\n'
        '- o que não é texto: ' + ', '.join(f'`{c}`' for c in binarios) + '.\n',
    ]
    for c, texto, _ in textos:
        lang = LINGUAGEM.get(os.path.splitext(c)[1].lower(), '')
        fence = cerca(texto)
        corpo = texto if texto.endswith('\n') else texto + '\n'
        partes.append(f'---\n\n## `{c}`\n\n{fence}{lang}\n{corpo}{fence}\n')
    unico = '\n'.join(partes)
    with open(destino, 'w', encoding='utf-8', newline='\n') as f:
        f.write(unico)
    print(f'{rel(destino)}: {len(textos)} arquivos, {kb(os.path.getsize(destino))}, '
          f'por volta de {round(len(unico) / 3500)} mil tokens (estimativa)')


def main():
    args = sys.argv[1:]
    teste = '--teste' in args
    if teste:
        args.remove('--teste')
    site = '--site' in args
    if site:
        args.remove('--site')
    desde = None
    if '--desde' in args:
        i = args.index('--desde')
        if i + 1 >= len(args):
            sys.exit('Diga o pacote antigo: --desde trilha-1.9.3.zip')
        desde = antes(args[i + 1])  # antes de escrever: o pacote antigo pode ter o mesmo nome do novo
        del args[i:i + 2]
    versao = args[0] if args else versao_do_app()
    if not re.fullmatch(r'[0-9A-Za-z][0-9A-Za-z.\-]*', versao):
        sys.exit('Versão inválida. Use algo como 1.0, 1.1 ou 2.0-beta.')
    lista = ordenar(arquivos())
    # O arquivo único para IA não tem todos os arquivos necessários para reconstruir o projeto.
    faltam = [c for c in PRIMEIROS + ordem_dos_scripts() + ['android/LEIA-ME.md'] if c not in lista]
    if faltam:
        sys.exit('Projeto incompleto. Faltam arquivos para o ZIP completo: ' + ', '.join(faltam))
    dist = os.path.join(RAIZ, 'dist')
    os.makedirs(dist, exist_ok=True)
    zipar(os.path.join(dist, f'trilha-{versao}.zip'), lista, 'trilha/')
    em_texto(os.path.join(dist, f'trilha-{versao}-para-ia.md'), versao, lista)
    if teste:
        app = {c[len('app/'):]: dados for c, dados in site_dos_amigos(lista).items() if c.startswith('app/')}
        zipar(os.path.join(dist, f'trilha-{versao}-teste.zip'), {'LEIA-ME.txt': conteudo('docs/TESTE.txt'), **app}, 'Trilha/')
    if site:
        montar_site(dist, versao, lista)
    if desde is None:
        return
    mudou = [c for c in lista if desde.get(c) != conteudo(c)]
    saiu = sorted(set(desde) - set(lista))
    if mudou:
        zipar(os.path.join(dist, f'trilha-{versao}-mudou.zip'), mudou)
        print('Novos e alterados: ' + ', '.join(mudou))
    else:
        print('Nada mudou desde aquele pacote.')
    if saiu:
        print('Saíram do projeto (no GitHub, apague à mão): ' + ', '.join(saiu))
    app = [c for c in mudou if arquivo_do_app(c)]
    if app and desde.get('index.html') == conteudo('index.html'):
        print('ATENÇÃO: o app mudou, e o número da versão não. Troque-o em js/util.js e no index.html e rode de novo: '
              'é por ele que os aparelhos percebem a versão nova.')


if __name__ == '__main__':
    main()
