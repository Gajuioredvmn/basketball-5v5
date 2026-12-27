"""特寫時肩帶、袖口、胸口的皮膚有沒有穿到球衣外面。

strap_poke.py [種子...]　每個種子給場上 10 個人各一次特寫，看切進去後第 3、15、45 格。隨機值和時間都固定，同一版每次結果相同。
src/chars.js 讓軀幹和肩膀的皮膚在深度上往後排 2.4 公分，自己的球衣永遠蓋得住。同一格拍三張：不往後排、照遊戲的 2.4 公分、
往後排 5 公分（當成正確答案）。跟正確答案相比多出來的皮膚就是穿到球衣外面的。
（skin_poke.py 找的是四周都被球衣包住的塊，連著手臂的這種抓不到。）
"""
import os, sys, asyncio, io, base64
INIT = r"""{let s=12345;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const f=WebGL2RenderingContext.prototype.shaderSource;WebGL2RenderingContext.prototype.shaderSource=function(s,t){
 const K='float under=.024*',C='if (uInk > .5) gl_FragColor.a = uInk < 1.5';
 if(t.includes(K)){window.__poke=1;t=t.replace('void main() {','uniform float uPoke;\nvoid main() {').replace(K,'float under=uPoke*');}
 const i=t.indexOf(C);if(i>0)t=t.slice(0,i)+'if (vCl < .65) gl_FragColor.rgb = vec3(0., 1., 0.); '+t.slice(i);return f.call(this,s,t);};}"""
from play import G
from skin_poke import GO
os.environ['INIT'] = INIT   # skin_poke 也會設，要放在它後面
from PIL import Image
import numpy as np, cv2
RUN = r"""([k,n,first])=>{const g=__g,R=g.renderer,S=g.S,gl=R.getContext(),dead=()=>{S.phase='dead';S.timer=9;S.next=null;S.runClock=false};
 const bias=v=>{for(const p of R.info.programs){const l=gl.getUniformLocation(p.program,'uPoke');if(l){gl.useProgram(p.program);gl.uniform1f(l,v)}}R.resetState()};
 R.render=()=>{};if(first){S.phase='live';g.render(1/60);dead();g.CU.q.length=0;g.closeup(g.players[k],3,.35);for(let i=0;i<40&&!g.CU.p;i++){dead();g.tick(1);g.render(1/60)}}
 for(let i=0;i<n;i++){dead();g.tick(1);g.render(1/60)}
 if(!g.CU.p){R.render=R0;return [-1]}
 R.render=R0;g.render(0);const shot=v=>{bias(v);R.setRenderTarget(null);R.render(g.scene,g.camera);return R.domElement.toDataURL('image/png')};const L=[shot(0),shot(.024),shot(.05)];bias(.024);return [g.CU.p.team*100+g.CU.p.num,...L]}"""
load = lambda u: np.asarray(Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB'))
green = lambda a: (a[..., 1].astype(int) > 120) & (a[..., 1].astype(int) > a[..., 0].astype(int) + 45) & (a[..., 1].astype(int) > a[..., 2].astype(int) + 70)


def out(a, b):
    d = cv2.morphologyEx((green(a) & ~green(b)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)); c, lab, st, _ = cv2.connectedComponentsWithStats(d, connectivity=8)
    keep = np.isin(lab, [i for i in range(1, c) if st[i][4] >= 20]); return keep, int(keep.sum())


async def main():
    seeds = [int(x) for x in sys.argv[1:]] or [8]; n = 0; tot = [[0, 0], [0, 0]]
    for sd in seeds:
        async with G(port=8863, q='auto&manual&fast&pr=1', size=(844, 390)) as g:
            await g.ev(GO, sd)
            for k in range(10):
                for j, step in enumerate((3, 12, 30)):
                    r = await g.ev(RUN, [k, step, j == 0])
                    if r[0] < 0: continue
                    A = [load(u) for u in r[1:]]; n += 1
                    for i in (0, 1):
                        m, s = out(A[i], A[2]); tot[i][0] += s > 0; tot[i][1] += s
                        if s and os.environ.get('OUT'): p = A[i].copy(); p[m] = (255, 0, 255); Image.fromarray(np.hstack([A[i], p])).save(f"{os.environ['OUT']}_{sd}_{r[0]}_{j}_{'原本' if i == 0 else '現在'}_{s}.png")
            assert await g.ev('()=>window.__poke') and not g.err, g.err
    print(f'特寫 {n} 張｜皮膚穿出球衣：不往後排 {tot[0][0]} 張（{tot[0][1]} 點）→ 現在 {tot[1][0]} 張（{tot[1][1]} 點）')
    assert n >= 25 * len(seeds) and tot[1][1] <= 3 * n, '皮膚穿出球衣'


if __name__ == '__main__': asyncio.run(main())
