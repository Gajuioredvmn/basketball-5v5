# 講話嘴型與露齒表情大圖   vise.py out.jpg [model,…=q8,rf,ch2] [角度=0]
from play import *; import re
JS = re.search(r"JS = r'''(.*?)'''", open(os.path.dirname(os.path.abspath(__file__)) + '/facesheet.py').read(), re.S).group(1).replace('F.t=3;', 'F.t=3;F.talk=TALK;')
async def main():
    from PIL import ImageDraw
    a = sys.argv; ms = (a[2] if len(a) > 2 else 'q8,rf,ch2').split(','); ang = float(a[3]) if len(a) > 3 else 0; ims = []
    async with G(q='manual&fast&pr=1.6&q=180', size=(230, 250)) as g:
        await g.ev('()=>{const g=__g;g.newGame();g.S.introT=99;for(let i=0;i<40;i++)g.tick(1);g.render();document.querySelectorAll("body>*:not(canvas)").forEach(e=>{if(!e.querySelector("canvas"))e.style.visibility="hidden"});}')
        L = [('calm', c) for c in 'aoeium'] + [('smile', 'a'), ('smile', 'i')] + [(n, None) for n in ('joy', 'grin', 'shout', 'laugh')]
        for m in ms:
            for n, c in L: await g.ev('(c)=>{window.TALK=c?{s:c+c,t:.1,d:1,a:.8}:null;}', c); await g.ev(JS, [m, n, .42, ang, 20, None, .055]); im = await g.shot(q=94); ImageDraw.Draw(im).text((6, 4), f'{m} {n} {c or ""}', fill=(255, 255, 0)); ims.append(im)
        print(g.err[:3]); grid(ims, len(L), a[1], 90)
asyncio.run(main())
