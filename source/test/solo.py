# 單人情境：指定動作拍連續近照  python3 solo.py out.jpg <情境> [球員索引] [視角 side|front|cam] [間隔]
import os
from play import *
SC = {
 'dunk1': "p.forceStyle='one';p.forceMake=true;g.runDunk(p)", 'dunk2': "p.forceStyle='two';p.forceMake=true;g.runDunk(p)", 'wind': "p.forceStyle='windmill';p.forceMake=true;g.runDunk(p)", 'd360': "p.forceStyle='360';p.forceMake=true;g.runDunk(p)", 'rev': "p.forceStyle='reverse';p.forceMake=true;g.runDunk(p)",
 'shot': "g.startShot(p)", 'xover': "g.doMove(p,'xover')", 'cross': "g.doMove(p,'cross')", 'behind': "g.doMove(p,'behind')", 'spin': "g.doMove(p,'spin')", 'step': "g.doMove(p,'stepback')", 'hesi': "g.doMove(p,'hesi')", 'none': ''}
async def main():
    out, sc = sys.argv[1], sys.argv[2]; idx = int(sys.argv[3]) if len(sys.argv) > 3 else 2; view = sys.argv[4] if len(sys.argv) > 4 else 'side'; dt = int(sys.argv[5]) if len(sys.argv) > 5 else 4; start = json.loads(sys.argv[6]) if len(sys.argv) > 6 else [7.5, 1.5, 1.0, .9]; n = int(sys.argv[7]) if len(sys.argv) > 7 else 24
    async with G(q='manual&fast&pr=1&botinput', size=(600, 600)) as g:
        await g.ev('window.FOV='+os.environ.get('FOV','34'))
        await g.ev('''([idx,st])=>{const g=__g;g.startPractice(false);const p=g.ctrl;}''', [idx, start]); await g.ev('document.querySelectorAll("#hud,.btns,#pad").forEach(e=>e.style.visibility="hidden")')
        # 換成指定球員
        await g.ev('''([idx,st,sc])=>{const g=__g,S=g.S;const p=g.ctrl;g.setPos(p,12.725-st[0],st[1],Math.PI/2);g.ball.pos.set(0,-5,0);g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.3,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;window.P=p;for(let i=0;i<30;i++)g.tick(1);const a=Math.atan2(-p.pos.z*st[3],12.725-p.pos.x);g.inp.x=Math.cos(a)*st[2];g.inp.z=Math.sin(a)*st[2];g.inp.mag=st[2];g.inp.sprintHeld=st[2]>.95;}''', [idx, start, sc])
        pre = float(sys.argv[8]) if len(sys.argv) > 8 else .6; await g.ev(f'__g.tick({int(pre * 60)})'); print(await g.ev('JSON.stringify([P.pos.x,P.pos.z,Math.hypot(P.vel.x,P.vel.z),P.drib,P.reach,P.jmp,P.A.k])'))
        await g.ev(f'(()=>{{const g=__g,p=P;{SC[sc]}}})()'); ims = []; L = []
        for i in range(n):
            await g.ev(f'__g.tick({dt})'); await g.ev('''(v)=>{const g=__g,p=P,c=g.camera,b=g.ball.pos,P0=p.A.body.P;const fx=P0[0],fz=P0[2];g.step(0,1/60);const a=v==='side'?0:v==='front'?-Math.PI/2:v==='back'?Math.PI/2:.6;c.position.set(fx+Math.sin(a)*6.2*(v==='front'?-1:1),1.9,fz+Math.cos(a)*6.2);if(v==='front')c.position.set(fx+6,1.8,fz+1.2);if(v==='back')c.position.set(fx-6,1.8,fz+1.2);c.fov=(window.FOV||34);c.aspect=1;c.updateProjectionMatrix();c.lookAt(fx,1.55,fz);c.updateMatrixWorld();g.stage.render(c);}''', view); im = img(await g.ev('(()=>{return __g.renderer.domElement.toDataURL("image/jpeg",.9)})()')) if False else await g.shot(q=88); ims.append(im.resize((300, 300), Image.LANCZOS)); L.append(await g.ev('[P.action, P.A.an.act?+(P.A.an.f-P.A.an.act.c.s).toFixed(0):0, +P.A.body.P[1].toFixed(2), +P.vel.length().toFixed(1), __g.ball.state, +__g.ball.pos.y.toFixed(2)]'))
        grid(ims, 6, out, 88); print(L)
asyncio.run(main())
