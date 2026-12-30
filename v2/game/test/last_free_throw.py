"""Last FT at 0.3 on the game clock, including actual meter and inbound."""
import asyncio
from itertools import product
import os
from ft_return import RETURN
from receive_low import G, SEED, START

PLAY=RETURN[:RETURN.index(" let start=-1")].replace('g.startFT(q,3,false);','g.startFT(q,1,false);')+r"""
 Object.assign(S,{clock:.3,shotClock:4,quarter:4,score:[80,80],pendingEnd:false,
   hornQuarter:0,runClock:false});
 let launched=false,shot=false,elapsed=0,grade;
 g.renderer.render=()=>{};
 for(let i=0;i<8*hz;i++){
   if(i===Math.round(.28*hz))ft.t=4.55;
   if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
   if(!shot && ft.stage==='aim' && !q.action && !q.A.bl.fly){
     g.ftShoot(q);I.b1=true;shot=true;
   }
   const m=q.sh;
   if(shot && m && m.shown>=m.T && I.b1){
     I.b1=false;I.b1Up=true;
   }
   g.tick(1,dt);I.b1Up=false;
   if(shot && m && !q.released)g.render(dt);
   if(b.shot?.kind==='ft'){
     launched=true;
     grade=b.shot.mark?.grade;
     elapsed+=dt;
   }
   if(launched && (S.phase==='dead' || S.phase==='over' || S.phase==='break'))break;
 }
 return {hz,side,launched,elapsed,grade,phase:S.phase,clock:S.clock,points:S.score[0]-80,
   next:S.next?.team, horn:S.hornQuarter,pending:S.pendingEnd};
}"""


async def main():
    os.environ['INIT']=SEED
    async with G(port=8986,size=(915,412),q='manual&fast&pr=.4&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        for hz,side in product((30,60,120,240),(1,-1)):
            await game.ev('()=>{resetRandom(34);__g.newGame();__g.S.introT=99}')
            r=await game.ev(PLAY,[hz,side,False])
            print(r,flush=True)
            assert r['launched'] and r['grade']=='perfect' and r['points']==1,r
            assert r['elapsed']>.5 and r['clock']==.3 and r['next']==1,r
            assert r['phase']=='dead' and not r['pending'] and not r['horn'],r
        assert not game.err,game.err


if __name__=='__main__':
    asyncio.run(main())
