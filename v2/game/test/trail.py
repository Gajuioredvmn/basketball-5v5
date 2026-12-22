# 完美出手的球路（轉播鏡頭）
from play import *
async def main():
    ims = []
    async with G(q='manual&fast&pr=1.5&botinput', size=(844, 390)) as g:
        await g.ev('__g.startPractice(false)')
        await g.ev('''([u,v])=>{const g=__g,p=g.ctrl;window.P=p;g.setPos(p,12.725-u,v,Math.PI/2);g.ball.state="held";g.ball.holder=p;p.A.take(p.pos.x,1.1,p.pos.z,"hold");p.drib=false;p.usedDrib=false;g.inp.mag=0;for(let i=0;i<70;i++)g.tick(1);g.CAM.cut=true;g.render(1/60);g.inp.b1=true;g.inp.b1Down=true;for(let i=0;i<30&&!p.sh;i++)g.tick(1);for(let i=0;i<140&&!p.released;i++){if(p.sh&&p.sh.up==null&&p.sh.t>=p.sh.T){g.inp.b1=false;g.inp.b1Up=true;}g.tick(1);if(i%2==0)g.render(1/30);}}''', [7.8, 1.5])
        for i in range(9):
            await g.ev('()=>{const g=__g;for(let i=0;i<8;i++){g.tick(1);g.render(1/60);}}'); await g.pg.wait_for_timeout(50); ims.append((await g.shot(q=92)).resize((844, 390)))
    grid(ims, 3, '/tmp/trail.jpg', 86)
asyncio.run(main())
