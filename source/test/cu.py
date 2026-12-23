# 特寫鏡頭：跑比賽，拍每次特寫  cu.py out.jpg [幾次] [每次幾張] [種子]
from play import *
async def main():
    a = sys.argv; N = int(a[2]) if len(a) > 2 else 4; M = int(a[3]) if len(a) > 3 else 3; sd = int(a[4]) if len(a) > 4 else 1; ims = []
    async with G(q='manual&fast&pr=1.5&q=300&botinput', size=(844, 390)) as g:
        await g.ev('(seed)=>{let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const g=__g;g.newGame();g.S.introT=99;document.querySelectorAll(".btns,#joy,#pad").forEach(e=>e.style.visibility="hidden");}', sd)
        for k in range(N):
            r = await g.ev('()=>{const g=__g,S=g.S;g.ctrl=null;for(let i=0;i<60000;i++){g.tick(1);g.ctrl=null;if(S.phase==="intro")S.introT=99;if(S.phase==="replay")S.replay.t=99;if(S.phase==="timeout")S.showT=0;if(S.phase==="over")g.newGame();if(S.phase==="break"){document.getElementById("brkBtn").click();}if(i%2===0){g.updateCamera(1/30);g.updateFaces(1/30);}if(g.CU.p)return [S.phase,g.CU.p.name||g.CU.p.kind,g.CU.T];}return null;}')
            print(r)
            if not r: break
            for i in range(M):
                await g.ev('(n)=>{const g=__g;for(let i=0;i<n;i++){g.tick(1);g.updateCamera(1/60);g.updateFaces(1/60);}g.step(1);}', 8 if i == 0 else int(r[2] * 60 / M) - 3); ims.append(await g.shot(q=90))
            await g.ev('()=>{const g=__g;for(let i=0;i<400&&g.CU.p;i++){g.tick(1);g.updateCamera(1/60);}}')
        print(g.err[:2])
    grid(ims, M, a[1], 88)
asyncio.run(main())
