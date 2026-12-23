# 籃網特寫：netfilm.py out.jpg kind(swish|drop|dunk) 張數 每張幾格 距離 高度 起始格
from play import *
SET = '''([kind])=>{const g=__g,S=g.S,b=g.ball;const s=1,cx=s*(g.basketX||12.725);window.CX=12.725;const p=g.ctrl;b.state='shot';b.holder=null;b.missed=false;b.rimTouched=false;b.shot={team:0,shooter:p,three:false,t:0,tried:new Set(),kind:kind==='dunk'?'dunk':'jump',make:true,cd:9};
 if(kind==='swish'){const vx=2.9,vy=-5.6;const t=.10;b.pos.set(12.725-vx*t,3.05-vy*t,0.0);b.vel.set(vx,vy+9.8*0*t,0);}else if(kind==='drop'){b.pos.set(12.725,3.05+.3,0);b.vel.set(0,-1.5,0);}else{b.pos.set(12.68,3.05+.1,0);b.vel.set(.1,-7,0);}window.K=0;}'''
async def main():
    a = sys.argv; kind = a[2]; n = int(a[3]); k = int(a[4]); dist = float(a[5]); hy = float(a[6]); st = int(a[7]) if len(a) > 7 else 0
    async with G(q='manual&fast&pr=1.5&q=300', size=(420, 420)) as g:
        await g.ev('document.querySelectorAll("#hud,.btns,#joy,#pad,#sub,#subp,#msg,#tbtn").forEach(e=>e.style.visibility="hidden")')
        await g.ev('()=>{__g.startPractice(false);for(let i=0;i<20;i++){__g.tick(1);}for(const p of [...__g.roster[0],...__g.roster[1]])if(p.A)p.A.body.group.visible=false;}')
        await g.ev(SET, [kind]); ims = []
        CAMJ = '([d,h])=>{const c=__g.camera;c.position.set(12.725-d*.72,3.05+h,d*.69);c.fov=22;c.aspect=1;c.updateProjectionMatrix();c.lookAt(12.725,2.92,0);c.updateMatrixWorld();}'
        await g.ev(CAMJ, [dist, hy])
        for i in range(st): await g.ev('()=>{const g=__g;g.tick(1);g.stageStep(1/60);}')
        for i in range(n):
            r = await g.ev('([k,d,h])=>{const g=__g;const c=g.camera;for(let i=0;i<k;i++){g.tick(1);c.position.set(12.725-d*.72,3.05+h,d*.69);c.fov=22;c.aspect=1;c.lookAt(12.725,2.92,0);c.updateProjectionMatrix();c.updateMatrixWorld();g.stageStep(1/60);}g.ballMesh.position.copy(g.ball.pos);g.ballMesh.visible=true;for(const p of [...g.roster[0],...g.roster[1]])if(p.A)p.A.body.group.visible=false;g.stage.render(c);return [g.ball.pos.y-3.05,g.ball.vel.y]}', [k, dist, hy]); print(i, [round(x, 2) for x in r]); ims.append(await g.shot(q=92))
        grid(ims, min(8, n), a[1], 90); print(g.err[:3])
asyncio.run(main())
