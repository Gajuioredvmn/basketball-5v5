# 手部近景：指定人物、手指姿勢  python3 hands.py out.jpg 人物(ref/coach0/coach1/p0-3) 姿勢...
from play import *
async def main():
    out, who = sys.argv[1], sys.argv[2]; ims = []
    async with G(q='auto&manual&fast&pr=2', size=(500, 500)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score").forEach(e=>e.style.visibility="hidden")')
        await g.ev('''([w])=>{const g=__g;for(let i=0;i<900;i++){g.tick(1);if(g.S.phase==="intro")g.S.introT=99;}window.W=w==='ref'?g.refs[0]:w[0]==='c'?g.side.coaches[+w[5]]:g.roster[+w[1]][+w[3]];}''', [who])
        for pose in sys.argv[3:]:
            for h in (0, 1):
                await g.ev('''([pose,h])=>{const g=__g;const A=W.A;A.hands=[pose,pose];for(let i=0;i<30;i++){A.fp[0]=A.fp[1]=pose;for(const q of [0,1])A.body.setFingers(q,pose,.3);}A.body.skin();g.render(0);A.body.lod(0);const c=g.camera,P=A.body.P,k=(h?13:9)*3,y=W.facing,s=h?-1:1;const p=[P[k],P[k+1],P[k+2]];c.position.set(p[0]+Math.sin(y)*.55+Math.cos(y)*s*.35,p[1]+.15,p[2]+Math.cos(y)*.55-Math.sin(y)*s*.35);c.fov=30;c.near=.05;c.aspect=1;c.updateProjectionMatrix();c.lookAt(p[0],p[1]-.05,p[2]);c.updateMatrixWorld();g.stage.render(c);c.near=.3;}''', [pose, h]); im = await g.shot(q=90); ims.append(im.resize((420, 420), Image.LANCZOS))
        grid(ims, 4, out, 88)
asyncio.run(main())
