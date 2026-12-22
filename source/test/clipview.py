# 直接播放資料庫片段（當動作），從轉播鏡頭與側前方看  python3 clipview.py out.jpg 片段:起:迄:鏡像:入速 ...  [環境變數 DT 間隔 ticks]
import os; from play import *
async def main():
    out = sys.argv[1]; DT = int(os.environ.get('DT', '4')); ims = []; cols = int(os.environ.get('N', '12'))
    async with G(q='manual&fast&pr=2&botinput', size=(844, 390)) as g:
        await g.ev('__g.startPractice(false)'); await g.ev('document.querySelectorAll("#hud").forEach(e=>e.style.visibility="hidden")')
        for a in sys.argv[2:]:
            n, x, y, mir, v = (a.split(':') + ['0', '0'])[:5]; v = float(v)
            await g.ev('''([n,x,y,mir,v])=>{const g=__g,p=g.ctrl,I=g.inp;window.P=p;p.action=null;if(p.A.an.act)p.A.an.endAct();g.setPos(p,-1.5,1.2,Math.PI/2);g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.3,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;I.x=1;I.z=0;I.mag=.3;for(let i=0;i<20;i++)g.tick(1);I.mag=v;I.sprintHeld=v>=1;for(let i=0;i<60;i++)g.tick(1);p.A.hand=mir?0:1;p.action='mv';p.A.an.play(n,{from:x,to:y,mir:!!mir,gain:1.4,end:()=>{p.action=null;}});__g.CAM.cut=true;g.render(1/60);}''', [n, int(x), int(y), int(mir), v]); L = []
            for view in ('cam', 'front'):
                if view == 'front': await g.ev('''([n,x,y,mir,v])=>{const g=__g,p=g.ctrl,I=g.inp;p.action=null;if(p.A.an.act)p.A.an.endAct();g.setPos(p,-1.5,1.2,Math.PI/2);g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.3,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;I.x=1;I.z=0;I.mag=.3;for(let i=0;i<20;i++)g.tick(1);I.mag=v;I.sprintHeld=v>=1;for(let i=0;i<60;i++)g.tick(1);p.A.hand=mir?0:1;p.action='mv';p.A.an.play(n,{from:x,to:y,mir:!!mir,gain:1.4,end:()=>{p.action=null;}});}''', [n, int(x), int(y), int(mir), v])
                for i in range(cols):
                    await g.ev(f'__g.tick({DT});__g.render({DT}/60)')
                    if view == 'front': await g.ev('''()=>{const g=__g,c=g.camera,q=P.A.body.P;c.position.set(q[0]+4.4,1.7,q[2]+3.0);c.fov=26;c.aspect=844/390;c.updateProjectionMatrix();c.lookAt(q[0],.95,q[2]);c.updateMatrixWorld();g.stage.render(c);}''')
                    q = await g.ev('()=>{const b=P.A.body.P,v=new __g.THREE.Vector3(b[0],.95,b[2]).project(__g.camera);const an=P.A.an;return [(v.x+1)/2*844,(1-v.y)/2*390,an.act?+(an.f-an.act.c.s).toFixed(0):-1,P.A.hand,+Math.hypot(an.vx,an.vz).toFixed(1),+b[1].toFixed(2)]}'); im = await g.shot(q=92); h = 62 if view == 'cam' else 170; ims.append(im.crop((int(q[0] - h), int(q[1] - h), int(q[0] + h), int(q[1] + h))).resize((230, 230), Image.LANCZOS)); 
                    if view == 'cam': L.append(q[2:])
            print(a, L)
        grid(ims, cols, out, 88)
asyncio.run(main())
