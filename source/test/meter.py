from play import *
async def main():
    async with G(q='manual&fast&pr=1&botinput', size=(844, 390)) as g:
        await g.ev('__g.startPractice(false)'); out = []
        for i, (off, spot) in enumerate([(0, (6.5, 2)), (-.14, (7.9, -2)), (.16, (4.5, 0)), (0, (8.0, 3)), (0.01, (3, 3)), (-.05, (6, -4))]):
            await g.ev('([u,v])=>{const g=__g,p=g.ctrl;g.S.pr.ret=null;g.setPos(p,12.725-u,v,0);g.ball.pos.set(0,-5,0);g.ball.state="held";g.ball.holder=p;p.action=null;p.A.take(p.pos.x,1.1,p.pos.z,"hold");p.drib=false;p.usedDrib=false;g.inp.x=g.inp.z=g.inp.mag=0;g.tick(60);g.inp.b1=true;g.inp.b1Down=true;g.tick(1)}', list(spot))
            r = await g.ev('''(off)=>{const g=__g,p=g.ctrl;const T=p.sh?p.sh.T:null,w=p.sh?p.sh.win:null;let n=0,rel=null;while(n<120){n++;if(p.sh&&!g.inp._u&&p.sh.t>=p.sh.T+off){g.inp.b1=false;g.inp.b1Up=true;g.inp._u=1;}g.tick(1);if(p.released&&rel==null){rel=n/60;break;}}g.inp._u=0;return {T,w,rel,clip:p.act&&p.act.name,grade:p.shotGrade,err:p.timingErr,y:g.ball.pos.y,prob:window.__shots.at(-1)}}''', off); out.append((off, r)); 
            if i == 0: await g.ev('__g.render(1/60)')
        for o in out: print(o)
        # 力道條畫面
        await g.ev('()=>{const g=__g,p=g.ctrl;g.tick(200);g.S.pr.ret=null;g.setPos(p,6,1,0);g.ball.pos.set(0,-5,0);g.ball.state="held";g.ball.holder=p;p.action=null;p.A.take(p.pos.x,1.1,p.pos.z,"hold");p.drib=false;p.usedDrib=false;g.tick(60);g.inp.b1=true;g.inp.b1Down=true;g.tick(1);g.tick(22);g.CAM.cut=true;g.render(1/60);g.hud()}'); await g.shot('/tmp/m0.jpg', 92)
asyncio.run(main())
