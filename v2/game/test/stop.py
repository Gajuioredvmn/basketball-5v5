from play import *
async def main():
    async with G(q='manual&fast&pr=.5&botinput&norender', size=(600, 300)) as g:
        await g.ev('__g.startPractice(false)')
        for ball in (True, False):
            for dirn in ((1, 0), (0, 1), (-1, 0)):
                r = await g.ev('''([ball,d])=>{const g=__g,p=g.ctrl,I=g.inp;g.setPos(p,0,0,Math.PI/2);if(ball){g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.3,1.1,p.pos.z,'hold');}else{g.ball.holder=null;g.ball.state='dead';g.ball.pos.set(0,-5,0);p.A.drop();g.S.pr.idle=-999;}
                 I.mag=0;I.sprintHeld=false;for(let i=0;i<60;i++)g.tick(1);I.x=d[0];I.z=d[1];I.mag=1;for(let i=0;i<70;i++)g.tick(1);const x0=p.pos.x,z0=p.pos.z;I.mag=0;const L=[];for(let i=0;i<120;i++){g.tick(1);if(i%6===5)L.push([+Math.hypot(p.A.an.vx,p.A.an.vz).toFixed(2),+Math.hypot(p.A.an.sim.vx,p.A.an.sim.vz).toFixed(2),+Math.hypot(p.pos.x-x0,p.pos.z-z0).toFixed(2),p.A.an.db.clips[p.A.an.db.cid[p.A.an.f|0]].n]);}return L}''', [ball, dirn]); print('持球' if ball else '無球', dirn); print('  ', r)
asyncio.run(main())
