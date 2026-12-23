#!/usr/bin/env python3
"""
Gera o pacote para compartilhar a Trilha com pessoas ou com outras IAs.

    python3 tools/empacotar.py          (a versão que está em js/util.js)
    python3 tools/empacotar.py 1.8      (outro número no nome dos arquivos)

Cria em dist/:
  trilha-<versão>.zip          o projeto inteiro (código, documentação, testes e ferramentas) numa pasta trilha/
  trilha-<versão>-para-ia.md   a documentação e o código num arquivo de texto só, para IAs que não aceitam .zip

Ficam de fora: dist/, arquivos e pastas que começam com ponto, __pycache__ e node_modules.
Só usa a biblioteca padrão (Python 3.8 ou mais novo).
"""
import datetime
import os
import re
import sys
import zipfile

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FORA = {'dist', '__pycache__', 'node_modules', 'build'}
# Nunca vão no pacote: a chave de assinatura do APK e o que aponta para ela ou para o SDK desta máquina.
SEGREDOS = {'local.properties', 'keystore.properties'}
FORA_EXT = ('.pyc', '.jks', '.keystore', '.apk', '.aab')
# Ordem de leitura do arquivo único: a documentação, a casca (com o manifesto e o service worker do app instalável),
# o visual e os scripts na ordem em que o navegador carrega.
# O que não estiver aqui vem depois, em ordem alfabética (testes e ferramentas).
PRIMEIROS = ['AGENTS.md', 'README.md', 'docs/ARQUITETURA.md', 'docs/DESIGN.md', 'docs/REFERENCIAS.md', 'index.html', 'manifest.json',
             'sw.js', 'css/app.css']
LINGUAGEM = {'.md': 'markdown', '.html': 'html', '.css': 'css', '.js': 'javascript', '.mjs': 'javascript',
             '.py': 'python', '.json': 'json', '.svg': 'xml', '.txt': 'text', '.xml': 'xml', '.kts': 'kotlin',
             '.properties': 'properties', '.bat': 'bat', '.java': 'java', '.gradle': 'groovy'}


def arquivos():
    """Todos os arquivos do projeto, com caminho relativo à raiz e barras normais."""
    achados = []
    for pasta, subpastas, nomes in os.walk(RAIZ):
        subpastas[:] = sorted(p for p in subpastas if p not in FORA and not p.startswith('.'))
        for nome in sorted(nomes):
            if nome.startswith('.') or nome in SEGREDOS or nome.endswith(FORA_EXT):
                continue
            achados.append(os.path.relpath(os.path.join(pasta, nome), RAIZ).replace(os.sep, '/'))
    return achados


def ordem_dos_scripts():
    """Os <script src="..."> do index.html, na ordem em que aparecem."""
    with open(os.path.join(RAIZ, 'index.html'), encoding='utf-8') as f:
        return re.findall(r'<script[^>]*\bsrc="([^"]+)"', f.read())


def ordenar(lista):
    prioridade = {c: i for i, c in enumerate(PRIMEIROS + ordem_dos_scripts())}
    return sorted(lista, key=lambda c: (prioridade.get(c, len(prioridade)), c))


def versao_do_app():
    """O número em js/util.js. O index.html tem de dizer o mesmo: é por ele que o sw.js percebe uma versão nova."""
    def achar(caminho, padrao):
        with open(os.path.join(RAIZ, *caminho.split('/')), encoding='utf-8') as f:
            m = re.search(padrao, f.read())
        return m.group(1) if m else None

    no_util = achar('js/util.js', r"V\.versao = '([^']+)'")
    no_index = achar('index.html', r'<meta name="versao" content="([^"]+)"')
    if not no_util or no_util != no_index:
        sys.exit(f'A versão está diferente em js/util.js ({no_util}) e no index.html ({no_index}). Deixe as duas iguais.')
    return no_util


def kb(n):
    return f'{n / 1024:.1f} KB'.replace('.', ',')


def cerca(texto):
    """Uma crase a mais que a maior sequência de crases do texto (mínimo 3), para o bloco não fechar antes da hora."""
    maior = max((len(m) for m in re.findall(r'`+', texto)), default=0)
    return '`' * max(3, maior + 1)


def main():
    atual = versao_do_app()
    versao = sys.argv[1] if len(sys.argv) > 1 else atual
    if not re.fullmatch(r'[0-9A-Za-z][0-9A-Za-z.\-]*', versao):
        sys.exit('Versão inválida. Use algo como 1.0, 1.1 ou 2.0-beta.')
    lista = ordenar(arquivos())
    dist = os.path.join(RAIZ, 'dist')
    os.makedirs(dist, exist_ok=True)

    # 1. O .zip, com tudo dentro de uma pasta trilha/
    caminho_zip = os.path.join(dist, f'trilha-{versao}.zip')
    with zipfile.ZipFile(caminho_zip, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for c in lista:
            z.write(os.path.join(RAIZ, c), 'trilha/' + c)
    with zipfile.ZipFile(caminho_zip) as z:
        defeito = z.testzip()
    if defeito:
        sys.exit(f'O .zip saiu com defeito em {defeito}.')

    # 2. O arquivo único em texto
    textos, binarios = [], []
    for c in lista:
        with open(os.path.join(RAIZ, c), 'rb') as f:
            dados = f.read()
        try:
            textos.append((c, dados.decode('utf-8'), len(dados)))
        except UnicodeDecodeError:
            binarios.append(c)

    hoje = datetime.date.today().strftime('%d/%m/%Y')
    partes = [
        f'# Trilha {versao}: projeto completo num arquivo só\n',
        f'Gerado em {hoje} por `tools/empacotar.py`. São {len(textos)} arquivos, todos inteiros, '
        'cada um num bloco de código com o caminho no título.\n',
        'A Trilha é um player de música local feito em HTML, CSS e JavaScript puros, sem build e sem dependências. '
        'A pessoa adiciona os próprios MP3 e FLAC, e as músicas e os dados ficam no navegador, nos aparelhos dela '
        '(desde a versão 1.5, o celular e o computador ficam com as mesmas músicas, sem servidor próprio).\n',
        'Se você é uma IA que vai trabalhar neste projeto:\n',
        '1. Leia primeiro `AGENTS.md` (regras, mapa dos arquivos, modelo de dados, eventos) e depois `docs/ARQUITETURA.md`.\n'
        '2. Siga as regras de ouro do `AGENTS.md`: sem build, texto da interface em pt-BR, escape de HTML, '
        'alvos de toque de 44 px, cores só por tokens.\n'
        '3. Ao devolver uma mudança, diga o caminho de cada arquivo e mande o arquivo inteiro, '
        'ou o trecho com contexto suficiente para achar o lugar.\n',
        '## Arquivos\n',
        '\n'.join(f'- `{c}` ({kb(n)})' for c, _, n in textos) + '\n',
    ]
    if binarios:
        partes.append('Ficaram só no .zip, por não serem texto: ' + ', '.join(f'`{c}`' for c in binarios) + '.\n')
    for c, texto, _ in textos:
        lang = LINGUAGEM.get(os.path.splitext(c)[1].lower(), '')
        fence = cerca(texto)
        corpo = texto if texto.endswith('\n') else texto + '\n'
        partes.append(f'---\n\n## `{c}`\n\n{fence}{lang}\n{corpo}{fence}\n')
    unico = '\n'.join(partes)
    caminho_md = os.path.join(dist, f'trilha-{versao}-para-ia.md')
    with open(caminho_md, 'w', encoding='utf-8', newline='\n') as f:
        f.write(unico)

    rel = lambda p: os.path.relpath(p, RAIZ).replace(os.sep, '/')
    print(f'{rel(caminho_zip)}: {len(lista)} arquivos, {kb(os.path.getsize(caminho_zip))}')
    print(f'{rel(caminho_md)}: {len(textos)} arquivos, {kb(os.path.getsize(caminho_md))}, '
          f'por volta de {round(len(unico) / 3500)} mil tokens (estimativa)')


if __name__ == '__main__':
    main()
