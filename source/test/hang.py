from play import *
async def main():
    async with G(q='manual&fast&pr=.5&botinput&norender', size=(600, 300)) as g:
        await g.ev('__g.startPractice(false)')
        for style in ('one', 'two', 'windmill', 'reverse'):
            r = await g.ev('''(st)=>{const g=__g,p=g.ctrl,S=g.S;g.setPos(p,12.725-7.5,1.5,Math.PI/2);g.ball.pos.set(0,-5,0);g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.3,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;g.inp.mag=1;g.inp.x=1;g.inp.z=-.2;g.inp.sprintHeld=true;for(let i=0;i<60;i++)g.tick(1);p.forceStyle=st;p.forceMake=true;g.runDunk(p);const L=[];let hang=0;for(let i=0;i<200;i++){g.tick(1);const P=p.A.body.P;if(p.action==='hang')hang++;L.push([i,p.action,+P[1].toFixed(3),+P[0].toFixed(2),+P[2].toFixed(2),p.A.an.act?+(p.A.an.f-p.A.an.act.c.s).toFixed(1):0,g.ball.state,Math.min(P[17*3+1]||9,P[13*3+1]||9).toFixed(2)]);}return [p.name,hang,L]}''', style)
            print(style, r[0], 'hang', r[1]); L = r[2]; on = False; k = 0
            for a, b in zip(L, L[1:]):
                if a[1] == 'hang' and b[1] == 'dunk': on = True; k = 0
                if on and k < 40 and k % 3 == 0: print('  ', b)
                k += 1
asyncio.run(main())
