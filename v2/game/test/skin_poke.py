"""特寫時皮膚有沒有透出球衣：把皮膚塗成純綠，找「四周都是球衣」的綠色塊。

skin_poke.py [當成慢幾倍的手機=1] [種子...]　每個種子給場上 10 個人各一次特寫，看切進去後的第 1、2、4、7、12、20 格。
2026-12-26：布料算太慢時只停「縫合修正」、衣服照動，切進特寫的第 4～7 格有四分之一會透出皮膚；手機越慢越常見。
"""
import os, sys, asyncio, io, base64
KEY = 'if (uInk > .5) gl_FragColor.a = uInk < 1.5'
os.environ['INIT'] = """{const f=WebGL2RenderingContext.prototype.shaderSource;WebGL2RenderingContext.prototype.shaderSource=function(s,t){const i=t.indexOf('"""+KEY+"""');if(i>0){window.__green=1;t=t.slice(0,i)+'if (vCl < .65) gl_FragColor.rgb = vec3(0., 1., 0.); '+t.slice(i);}return f.call(this,s,t);};}"""
from play import G
from PIL import Image
import numpy as np, cv2
GO = r"""(seed)=>{let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};window.R0=__g.renderer.render;const g=__g,S=g.S;g.renderer.render=()=>{};let n=0;for(let i=0;i<60*120&&n<200;i++){if(S.phase==='intro')S.introT=99;g.tick(1);if(i%2)g.render(1/30);if(S.phase==='live')n++;if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}}return S.phase}"""
RUN = r"""([k,n,first])=>{const g=__g,R=g.renderer,S=g.S;if(first){g.CU.q.length=0;S.phase='live';R.render=()=>{};g.render(1/60);S.phase='dead';g.CU.q.length=0;g.closeup(g.players[k],3,.35);for(let i=0;i<40&&!g.CU.p;i++){S.phase='dead';S.timer=9;S.next=null;S.runClock=false;g.tick(1);g.render(1/60);}n--;if(!n){R.render=R0;g.render(0);}}
 for(let i=0;i<n;i++){S.phase='dead';S.timer=9;S.next=null;S.runClock=false;R.render=()=>{};g.tick(1);R.render=i===n-1?R0:()=>{};g.render(1/60);}R.render=R0;return [g.CU.p?g.CU.p.num:-1,R.domElement.toDataURL('image/png')]}"""


def holes(im):
    rgb = np.asarray(im); a = rgb.astype(int); hsv = cv2.cvtColor(rgb, cv2.COLOR_RGB2HSV); h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    green = ((a[..., 1] > 120) & (a[..., 1] > a[..., 0] + 45) & (a[..., 1] > a[..., 2] + 70)).astype(np.uint8)
    cloth = (((h < 6) | (h > 170) | ((h > 105) & (h < 125))) & (s > 140) | (s < 70) & (v > 120)).astype(np.uint8)   # 紅、藍、白字
    n, lab, st, _ = cv2.connectedComponentsWithStats(green, connectivity=8); out = []
    for i in range(1, n):
        if not 8 <= st[i][4] <= 1200: continue
        x, y, w, hh, _ = st[i]
        if x < 6 or y < 6 or x + w > im.width - 6 or y + hh > im.height - 6: continue   # 手放在肚子前、手腕在畫面外，不是透出來
        m = (lab == i).astype(np.uint8); ring = cv2.dilate(m, np.ones((7, 7), np.uint8)) - cv2.dilate(m, np.ones((3, 3), np.uint8))
        if ring.sum() and (cloth * ring).sum() / ring.sum() > .93: out.append(int(st[i][4]))
    return out


async def main():
    slow = float(sys.argv[1]) if len(sys.argv) > 1 else 1; seeds = [int(x) for x in sys.argv[2:]] or [8]; n = bad = pts = 0
    for sd in seeds:
        async with G(port=8862, q='auto&manual&fast&pr=1', size=(844, 390)) as g:
            await g.ev('(m)=>{__g.CLOTH.slow=m}', slow); await g.ev(GO, sd)
            for k in range(10):
                for j, step in enumerate((1, 1, 2, 3, 5, 8)):
                    num, u = await g.ev(RUN, [k, step, j == 0])
                    if num < 0: continue
                    im = Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB'); h = holes(im); n += 1; bad += bool(h); pts += sum(h)
                    if h and os.environ.get('OUT'): im.save(f"{os.environ['OUT']}_{sd}_{num}_{j}.png")
            assert await g.ev('()=>window.__green') and not g.err, g.err
    print(f'特寫 {n} 張｜皮膚透出球衣 {bad} 張（{pts} 點）')
    assert n >= 50 * len(seeds) and bad <= n * .02, '皮膚透出球衣'


if __name__ == '__main__': asyncio.run(main())
