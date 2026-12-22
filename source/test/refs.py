# 裁判手勢、教練、板凳近景：觸發事件後跟拍  python3 refs.py out.jpg 事件...
from play import *
async def main():
    out = sys.argv[1]; ims = []
    async with G(q='auto&manual&fast&pr=1.5', size=(500, 500)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score").forEach(e=>e.style.visibility="hidden")')
        await g.ev('()=>{const g=__g;for(let i=0;i<900;i++){g.tick(1);if(g.S.phase==="intro")g.S.introT=99;}}')
        for a in sys.argv[2:]:
            kind, k, dt = (a.split(':') + ['', '16'])[:3]; dt = int(dt or 16)
            await g.ev('''([kind,k])=>{const g=__g;for(let i=0;i<1200&&g.S.phase!=='live';i++)g.tick(1);for(let i=0;i<60;i++)g.tick(1);if(kind==='ref'){const r=g.refs[+k.split('/')[1]||0];g.side.amb(r,null);r.sig={k:k.split('/')[0],n:0,dir:1};window.W=r;}else if(kind==='coach'){const c=g.side.coaches[0];c.react={n:k,t:0};window.W=c;}else if(kind==='bench'){const q=g.roster[0].find(p=>!p.onCourt);q.react={n:k,t:0};window.W=q;}else if(kind==='dance'){window.W=g.side.dancers[0];g.side.seq(window.W,k,{});}}''', [kind, k])
            for i in range(10):
                await g.ev('''([dt])=>{const g=__g;for(let i=0;i<dt;i++)g.tick(1);g.render(1/60);W.A.body.lod(0);const c=g.camera,q=W.A.body.P,y=W.facing;const s=Math.sin(y+.35),k=Math.cos(y+.35);c.position.set(q[0]+s*4.2,1.55,q[2]+k*4.2);c.fov=33;c.aspect=1;c.updateProjectionMatrix();c.lookAt(q[0],1.12,q[2]);c.updateMatrixWorld();g.stage.render(c);}''', [dt]); im = await g.shot(q=88); ims.append(im.resize((250, 250), Image.LANCZOS))
        grid(ims, 10, out, 86)
asyncio.run(main())
