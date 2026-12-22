import sys; from events import *; from PIL import Image, ImageDraw
def draw(names, step=.6, out='/tmp/sig.jpg', cols=24, tmax=30, w=78, h=150):
    ims = []
    for n in names:
        o = clean(cmu(n), cal_of(n), fps=30); P = fkD(o.D, o.hips); hd = heading(o.D); N = len(P); row = []
        for f in range(0, min(N, int(tmax * 30)), max(1, int(step * 30))):
            im = Image.new('RGB', (w, h), 'white'); d = ImageDraw.Draw(im); a = hd[0]; q = P[f] - np.array([P[f, 0, 0], 0, P[f, 0, 2]]); c, s = np.cos(a), np.sin(a); x = c * q[:, 0] - s * q[:, 2]; y = q[:, 1]; X = lambda i: (w / 2 + x[i] * 62, h - 8 - y[i] * 70)   # 正面看（面向我們，左右相反）
            for i, p in enumerate(PARENT):
                if p >= 0: d.line([X(p), X(i)], fill=(200, 30, 30) if BONES[i][0] == 'L' and BONES[i][1].isupper() else (30, 60, 200) if BONES[i][0] == 'R' and BONES[i][1].isupper() else (40, 40, 40), width=2)
            d.text((2, 2), f'{f/30:.1f}', fill='black'); row.append(im)
        print(n, N / 30, len(row)); ims.append((n, row))
    H = sum((len(r) + cols - 1) // cols for _, r in ims); G = Image.new('RGB', (cols * w, H * (h + 2)), 'gray'); y = 0
    for n, r in ims:
        for i, im in enumerate(r): G.paste(im, (i % cols * w, (y + i // cols) * (h + 2)))
        ImageDraw.Draw(G).text((4, y * (h + 2) + 14), n, fill='red'); y += (len(r) + cols - 1) // cols
    G.save(out)
if __name__ == '__main__': draw(sys.argv[2:], out=sys.argv[1])
