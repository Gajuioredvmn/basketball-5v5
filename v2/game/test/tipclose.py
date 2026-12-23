# 開場跳球特寫：只看跳球的兩個人（可換鏡頭）  python3 tipclose.py out.jpg 起始tick 間隔 張數 [CAMX CAMY CAMZ FOV]
import os
from play import *
async def main():
    out, st, dt, n = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]); C = [float(x) for x in os.environ.get('CAM', '0.4,1.75,5.2,38').split(',')]; ims = []; L = []
    async with G(q='auto&manual&fast&pr=2&seed=' + os.environ.get('SEED', '3'), size=(520, 620)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score").forEach(e=>e.style.visibility="hidden")')
        await g.ev('()=>{const g=__g;for(let i=0;i<4000;i++){if(g.S.phase==="intro")g.S.introT=99;if(g.S.phase==="tipoff")break;g.tick(1);}}')
        await g.ev(f'__g.tick({st})')
        for i in range(n):
            r = await g.ev('''([dt,X,Y,Z,F])=>{const g=__g;for(let i=0;i<dt;i++)g.tick(1);g.render(1/60);const c=g.camera;for(const p of [...g.players,...g.refs])p.A.body.lod(0);c.position.set(X,Y,Z);c.fov=F;c.aspect=520/620;c.updateProjectionMatrix();c.lookAt(0,1.62,0);c.updateMatrixWorld();g.stage.render(c);const q=g.teams.map(t=>t[4]);return [g.S.phase,+g.S.timer.toFixed(2),+g.ball.pos.y.toFixed(2),...q.map(p=>[p.num,p.action||'-',p.A.an.act?p.A.an.act.name+':'+(p.A.an.f-p.A.an.act.c.s).toFixed(0):p.A.an.mode,+p.A.body.P[1].toFixed(2),+(p.A.an.air?1:0)].join(' '))].join(' | ')}''', [dt, *C]); L.append(r)
            ims.append((await g.shot(q=90)).resize((312, 372) if not os.environ.get('BIG') else (520, 620), Image.LANCZOS))
        print('\n'.join(L)); grid(ims, 8, out, 90)
asyncio.run(main())
