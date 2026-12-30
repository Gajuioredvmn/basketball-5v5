"""Play all period restarts. Exercise the actual timeout buttons and the next throw-in."""
import asyncio
from itertools import product
import json
import os
from pass_direction import RESET
from receive_low import G, SEED, START

LENGTH=r"""()=>{
 const g=__g,S=g.S,u=document.querySelector('.opt[data-k=q] [data-v="12"]');
 const before=S.qlen;
 if(u)u.click();
 g.newGame();
 const periods=[];
 const collect=()=>periods.push([S.quarter,S.clock,S.phase,S.ib?.team,S.timeouts.slice(),S.attack[0]]);
 collect();
 S.arrow=1;
 // Skip only the play before each break.
 for(let q=2;q<=6;q++){
   S.phase='break';S.score=[70,70];S.clock=0;
   if(q===5)S.timeouts=[1,0];
   if(q===6)S.timeouts=[0,1];
   document.getElementById('brkBtn').click();
   collect();
 }
 return {before,minutes:S.qlen/60,periods};
}"""

RESTART="([s,hz,mode])=>{const idx=0;"+RESET+r"""
 const el=id=>document.getElementById(id),inback=mode!=='front';
 const team=mode==='offaway'||mode==='away'?1:0;
 const who=mode==='defense'?1-team:team;
 const x=(inback?-9:6)*s;
 Object.assign(S,{attack:[s,-s],quarter:mode==='q3'?3:mode==='ot'?5:4,
   score:[91,91],clock:mode==='early'?121:12.4,shotClock:9.3,qlen:720,
   autoSub:false,timeouts:[2,2],pendingEnd:false,rb:null,runClock:false});
 const team0=g.teams[team],s0=S.attack[team],P=team0[0];
 for(const z of g.players)z.scripted=null;
 g.setPos(P,x*(team?-1:1),2,s0*Math.PI/2);
 b.holder=null;b.state='loose';b.shot=null;b.rimTouched=b.missed=false;
 b.pos.set(P.pos.x,1.4,2);b.lastTeam=1-team;
 S.poss=1-team;
 g.giveBall(P,'steal');
 S.shotClock=9.3;S.bcT=1.3;S.fc=!inback;
 if(mode==='dribble'){
   g.ctrl=P;Object.assign(g.inp,{x:.72*s,z:0,mag:.72});
   for(let j=0;j<Math.ceil(hz*.07);j++)g.tick(1,dt);
   if(!P.drib)throw Error('no dribble');
 }else if(!['steal','offaway','catch'].includes(mode)){
   const made=['score','stay','away','defense','ot'].includes(mode);
   g.deadBall({team,kind:made?'baseline':'side',x:made?-s0*(g.HX+.5):P.pos.x,
      z:made?-1.9:g.HZ+.45,keepClock:!made,live:made,backTime:made?0:S.bcT},1.3);
 }else if(mode==='catch'){
   P.A.drop();b.holder=null;
   S.phase='inbound';S.ibFront=false;S.ib={team,step:'passed',thrower:team0[3]};
   b.state='pass';b.pass={from:team0[3],to:P};b.lastTeam=team;
   g.giveBall(P,'pass');
 }
 const old=S.shotClock,clock=S.clock;
 g.callTimeout(who);
 const control=el('toSpot'),shown=!!control&&!control.hidden;
 if(mode==='stay' && shown)el('toOriginal').click();
 el('toGo').click();
 const ib=S.ib;
 if(!ib)throw Error('no inbound after timeout');
 const start={mode,s,hz,who,team,shown,x:+(ib.spot.x*s0).toFixed(4),z:+ib.spot.z.toFixed(4),
    phase:S.phase,fc:S.fc,bc:+S.bcT.toFixed(2),old,clock:S.clock-clock,limit:S.shotClock,
    left:S.timeouts,thrower:ib.thrower.model};
 if(mode==='score'||mode==='stay'){
   for(let i=0;i<10*hz && S.phase==='inbound';i++){
     if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
     if(S.ib.step==='wait')g.inp.b2Down=true;
     g.tick(1,dt);
   }
   Object.assign(start,{next:S.phase,got:b.holder?.team,viol:window.__viol});
 }
 return start;
}"""


CHARGE="hz=>{const idx=0;"+RESET+r"""
 Object.assign(S,{attack:[1,-1],quarter:4,score:[91,91],clock:419.1,shotClock:18.3,
    qlen:720,autoSub:false,timeouts:[4,4],pendingEnd:false,rb:null,runClock:false,
    periodTO:0,highlight:null,run:[0,0]});
 const states=[];
 const stop=(x,live=false)=>{
   S.clock=x;
   g.deadBall({team:0,kind:live?'baseline':'side',live,x:live?-(g.HX+.5):-7,
      z:live?-1.9:g.HZ+.45,keepClock:true},dt*.5);
   for(let i=0;i<7*hz && S.phase==='dead';i++){if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}g.tick(1,dt);}
   const called=S.phase==='timeout';
   states.push([S.phase,called?S.toTeam:null,called?S.toMandatory:null,
                S.timeouts.slice(),S.clock,S.shotClock,S.periodTO]);
   if(called)document.getElementById('toGo').click();
 };
 stop(419.1);stop(419,true);stop(418.9);stop(179.1);stop(178.9);stop(165);
 return states;
}"""


async def main():
    os.environ['INIT']=SEED
    view=tuple(map(int,os.getenv('TO_VIEW','844,390').split(',')))
    async with G(port=8838,size=view,q='manual&fast&pr=.4&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        length=await game.ev(LENGTH)
        assert length['minutes']==12 and length['before']==180,length
        assert length['periods']==[
            [1,720,'intro',None,[7,7],1],
            [2,720,'inbound',1,[7,7],1],
            [3,720,'inbound',1,[7,7],-1],
            [4,720,'inbound',0,[4,4],-1],
            [5,300,'tipoff',None,[2,2],-1],
            [6,300,'tipoff',None,[2,2],-1],
        ],length
        print(length,flush=True)
        for hz in (30,120):
            await game.ev('()=>{resetRandom(3);__g.newGame();__g.S.introT=99}')
            charges=await game.ev(CHARGE,hz)
            assert charges==[
                ['inbound',None,None,[4,4],419.1,18.3,0],
                ['inbound',None,None,[4,4],419,18.3,0],
                ['timeout',0,True,[3,4],418.9,18.3,1],
                ['inbound',None,None,[3,4],179.1,18.3,1],
                ['timeout',1,True,[2,2],178.9,18.3,2],
                ['inbound',None,None,[2,2],165,18.3,2],
            ],(hz,charges)
        problems=[]
        for s,hz,k in product((1,-1),map(int,os.getenv('TO_HZ','30,120').split(',')),
              'score stay steal away offaway ot front defense q3 early dribble catch'.split()):
            await game.ev('()=>{resetRandom(3);__g.newGame();__g.S.introT=99;window.__viol=""}')
            row=await game.ev(RESTART,[s,hz,k])
            print(json.dumps(row),flush=True)
            try:
                advanced=k in ('score','steal','away','offaway','ot')
                made=k in ('score','stay','away','defense','ot')
                assert row['phase']=='inbound' and row['clock']==0
                assert row['limit']==(24 if made else row['old'])
                assert row['shown']==(k in ('score','stay','steal','ot'))
                assert row['fc']==(advanced or k=='front')
                assert row['left'][row['who']]==1 and sum(row['left'])==3
                if advanced:
                    assert row['x']==5.7906 and abs(row['z'])==8.07
                elif k=='front':
                    assert row['x']==6 and abs(row['z'])==8.07
                elif made:
                    assert row['x']==-14.825
                else:
                    assert row['x']<0 and abs(row['z'])==8.07 and row['bc']>=1.3
                if row['fc'] or made:
                    assert row['bc']==0
                if k in ('score','stay'):
                    assert row['got']==0 and row['next']=='live'
            except AssertionError:
                problems.append(row)
        assert not problems,problems
        assert not game.err,game.err


if __name__=='__main__':
    asyncio.run(main())
