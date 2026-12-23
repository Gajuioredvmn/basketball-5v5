# 從轉播鏡頭看玩家做運球招式：站著、小跑、衝刺三種速度   python3 xo.py out.jpg 招式 [搖桿方向x,z] [格數] [間隔]
from play import *
import os
NEAR = '''()=>{const g=__g,c=g.camera,q=P.A.body.P;if(!window.CC||Math.hypot(CC[0]-q[0],CC[1]-q[2])>3)window.CC=[q[0],q[2]];CC[0]+=(q[0]-CC[0])*.3;CC[1]+=(q[2]-CC[1])*.3;P.A.body.lod(0);c.position.set(CC[0]+3.6,1.25,CC[1]+1.0);c.fov=34;c.aspect=844/390;c.updateProjectionMatrix();c.lookAt(CC[0],.78,CC[1]);c.updateMatrixWorld();g.stage.render(c);}'''
async def main():
    out, kind = sys.argv[1], sys.argv[2]; d = [float(v) for v in sys.argv[3].split(',')] if len(sys.argv) > 3 and sys.argv[3] != '-' else None; n = int(sys.argv[4]) if len(sys.argv) > 4 else 14; dt = int(sys.argv[5]) if len(sys.argv) > 5 else 4; ims = []
    sp = [float(x) for x in sys.argv[6].split(',')] if len(sys.argv) > 6 else [0, .75, 1]
    async with G(q='manual&fast&pr=2&botinput', size=(844, 390)) as g:
        await g.ev('__g.startPractice(false)'); await g.ev('document.querySelectorAll("#hud").forEach(e=>e.style.visibility="hidden")')
        for v in sp:
            await g.ev('''(v)=>{const g=__g,p=g.ctrl,I=g.inp;window.P=p;g.setPos(p,v?-1.5:4.6,1.2,Math.PI/2);g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.3,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;p.moveCD=0;I.x=1;I.z=0;I.mag=.3;I.sprintHeld=false;for(let i=0;i<20;i++)g.tick(1);I.mag=v;I.sprintHeld=v>=1;const n=v?78:50;for(let i=0;i<n;i++)g.tick(1);if(!v)I.mag=0;for(let i=0;i<40;i++){if(p.A.hand===1&&!p.A.bl.fly&&i>10)break;g.tick(1);}__g.CAM.cut=true;g.render(1/60);}''', v)
            print(await g.ev('[P.vel.length().toFixed(1),P.A.hand,P.A.bl.fly?1:0]'))
            await g.ev('([k,d])=>{const g=__g;g.doMove(P,k,null,d?{x:d[0],z:d[1]}:null);if(d&&g.inp.mag>0){g.inp.x=d[0];g.inp.z=d[1];}}', [kind, d]); L = []
            for i in range(n):
                await g.ev(f'__g.tick({dt});__g.render({dt}/60)'); await g.ev(NEAR) if os.environ.get('NEAR') else None; q = await g.ev('()=>{const v=new __g.THREE.Vector3(P.pos.x,.95,P.pos.z).project(__g.camera);const an=P.A.an;return [(v.x+1)/2*844,(1-v.y)/2*390,an.act?an.act.name:an.db.clips[an.db.cid[an.f|0]].n,+(an.f-an.db.clips[an.db.cid[an.f|0]].s).toFixed(0),P.A.hand,+P.vel.length().toFixed(1),+P.A.body.P[1].toFixed(2)]}'); im = await g.shot(q=92); x, y = q[0], q[1]; h = 70 if not os.environ.get('NEAR') else 178; ims.append(im.crop((int(x - h), int(y - h), int(x + h), int(y + h))).resize((330, 330), Image.LANCZOS)); L.append(q[2:])
            print(L)
        grid(ims, n, out, 88)
asyncio.run(main())
