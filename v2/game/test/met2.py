# 轉播鏡頭下的力道條：蓄力中、完美、太早
from play import *
async def main():
    ims = []
    async with G(q='manual&fast&pr=2&botinput', size=(844, 390)) as g:
        await g.ev('__g.startPractice(false)')
        for off, fr in ((0, .55), (0, 1.02), (-.2, .9), (.0, .8)):
            await g.ev('''([u,v])=>{const g=__g,p=g.ctrl;g.S.pr.ret=null;g.S.meterHold=0;if(p.A.an.act)p.A.an.endAct();p.action=null;p.sh=null;g.setPos(p,12.725-u,v,Math.PI/2);g.ball.pos.set(0,-5,0);g.ball.state="held";g.ball.holder=p;p.A.take(p.pos.x,1.1,p.pos.z,"hold");p.drib=false;p.usedDrib=false;g.inp.mag=0;for(let i=0;i<70;i++)g.tick(1);g.CAM.cut=true;g.render(1/60);g.inp.b1=true;g.inp.b1Down=true;for(let i=0;i<30&&!p.sh;i++)g.tick(1);}''', [7.6, 1.5])
            await g.ev('''([off,fr])=>{const g=__g,p=g.ctrl;for(let i=0;i<90;i++){if(p.sh&&p.sh.up==null&&p.sh.t>=p.sh.T+off){g.inp.b1=false;g.inp.b1Up=true;}if(p.sh&&p.sh.t>=p.sh.T*fr)break;g.tick(1);}g.render(1/60);}''', [off, fr]); await g.pg.wait_for_timeout(90); ims.append((await g.shot(q=93)))
    a = [im.crop((120, 60, 480, 330)).resize((900, 675), Image.LANCZOS) for im in ims]; grid(a, 2, '/tmp/met.jpg', 90)
asyncio.run(main())
