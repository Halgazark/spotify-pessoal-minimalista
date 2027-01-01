# Uma folha com os quadros de uma cena, e o que salta de um quadro para o outro: um pedaço da tela que muda de uma vez (corte, clarão)
# e uma peça que pula de lugar ou de transparência.
import sys, json, glob, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont
d, base, vw = sys.argv[1], sys.argv[2], int(sys.argv[3])
files = sorted(glob.glob(d + '/*.jpg'))
info = json.load(open(d + '/dados.json'))
data = info['data']
n = len(files)
ims = [Image.open(f).convert('RGB') for f in files]
w, h = ims[0].size
# --- folha
tw = 250 if w < h else 400
th = round(h * tw / w)
cols = 8 if w < h else 5
most = 40 if w < h else 30
step = max(2, -(-n // most))
pick = list(range(4, n, step))
rows = -(-len(pick) // cols)
sheet = Image.new('RGB', (cols * (tw + 4), rows * (th + 18)), '#222')
g = ImageDraw.Draw(sheet)
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 12)
except Exception: font = None
for i, k in enumerate(pick):
    x, y = (i % cols) * (tw + 4), (i // cols) * (th + 18)
    sheet.paste(ims[k].resize((tw, th), Image.LANCZOS), (x, y + 16))
    g.text((x + 3, y + 1), f'{round((k - 5) * 1000 / 60)} ms', fill='#fff', font=font)
sheet.save(base + '.jpg', quality=82)
# --- cortes: a tela em pedaços
sw = 192 if w < h else 320
sh = round(h * sw / w)
small = np.stack([np.asarray(im.resize((sw, sh), Image.BILINEAR), dtype=np.float32) for im in ims])
diff = np.abs(np.diff(small, axis=0)).mean(axis=3)
B = 16
bh, bw = sh // B, sw // B
blocks = diff[:, :bh * B, :bw * B].reshape(n - 1, bh, B, bw, B).mean(axis=(2, 4))
out = []
for k in range(1, n - 2):
    b = blocks[k]
    near = np.maximum(blocks[k - 1], blocks[k + 1])
    hit = (b > 14) & (b > 3.2 * (near + 1.2))
    if hit.sum() >= 2:
        ys, xs = np.where(hit)
        out.append((k + 1, int(hit.sum()), float(b[hit].max()), xs.min() * B * vw // sw, ys.min() * B * vw // sw, (xs.max() + 1) * B * vw // sw, (ys.max() + 1) * B * vw // sw))
ms = lambda k: round((k - 5) * 1000 / 60)
for k, c, m, x0, y0, x1, y1 in out:
    print(f'  CORTE q{k} ({ms(k)} ms): {c} pedaços, força {m:.0f}, área {x0},{y0} a {x1},{y1}')
# --- pulos das peças
keys = sorted({s for q in data for s in q['at']})
lines = []
for s in keys:
    tr = [q['at'].get(s) for q in data]
    for k in range(1, len(tr)):
        a, b = tr[k - 1], tr[k]
        if a is None or b is None:
            v = (b or a)
            if (a is None) != (b is None) and v[4] > .25: lines.append((k, s, 'aparece' if a is None else 'some', f'opacidade {v[4]}'))
            continue
        dx, dy, do = b[0] + b[2] / 2 - a[0] - a[2] / 2, b[1] + b[3] / 2 - a[1] - a[3] / 2, b[4] - a[4]
        jump = (dx * dx + dy * dy) ** .5
        def sp(i):
            if i < 1 or i >= len(tr) or not tr[i] or not tr[i - 1]: return 0
            p, q = tr[i - 1], tr[i]
            return ((q[0] + q[2] / 2 - p[0] - p[2] / 2) ** 2 + (q[1] + q[3] / 2 - p[1] - p[3] / 2) ** 2) ** .5
        near = max(sp(k - 1), sp(k + 1))
        seen = max(a[4], b[4])
        if jump > 10 and jump > 2.6 * near + 6 and seen > .2: lines.append((k, s, 'pula', f'{dx:.0f},{dy:.0f} px (perto: {near:.0f}) opac {a[4]}>{b[4]}'))
        if abs(do) > .3: lines.append((k, s, 'opacidade', f'{a[4]} > {b[4]}'))
        sw_ = abs(b[2] - a[2])
        if sw_ > 12 and jump <= 10 and seen > .2 and k > 1 and tr[k-2] and sw_ > 3 * abs(a[2] - tr[k-2][2]) + 6: lines.append((k, s, 'muda de largura', f'{a[2]} > {b[2]}'))
lines.sort()
for k, s, what, more in lines[:60]: print(f'  PEÇA q{k} ({ms(k)} ms) {s}: {what} {more}')
last = data[-1]
print(f'  FIM: animações {last["anims"]}, giro {last["spin"]}, título {last["title"]!r}, visor {last["what"]!r}, caixa {last["cap"]!r}')
json.dump({'cortes': out, 'pecas': lines, 'visor': [[ms(k), q['what']] for k, q in enumerate(data) if k == 0 or q['what'] != data[k - 1]['what']], 'titulo': [[ms(k), q['title']] for k, q in enumerate(data) if k == 0 or q['title'] != data[k - 1]['title']]}, open(base + '.json', 'w'), default=float)
