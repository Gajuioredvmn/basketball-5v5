"""A legal throw-in touch starts both clocks even without possession.
An untouched throw returns to the original mark. A rolling ball alone
cannot start either stopped clock. Use the real four-substep flight.
"""
import asyncio
from itertools import product
import json
import os
from pass_direction import RESET
from receive_low import G, SEED, START

TOUCH="([s,hz,mode])=>{const idx=0;"+RESET+r"""
 Object.assign(S,{attack:[s,-s],quarter:4,score:[88,85],clock:12.4,shotClock:9.3,
   autoSub:false,timeouts:[1,1],pendingEnd:false,rb:null,runClock:false,ibFront:false,fc:false});
 const def=g.teams[1][3],D=mode==='defense';
 const r=D?def:q;
 g.ctrl=q;
 const x=-6*s;
 g.setPos(p,-g.HX*s-.7*s,0,s*Math.PI/2);
 p.scripted={x:p.pos.x,z:p.pos.z};
 g.setPos(q,D?x+3*s:x,0,s*Math.PI/2);
 q.scripted={x:q.pos.x,z:q.pos.z};
 g.setPos(def,D?x:4,2*(D?0:1),s*Math.PI/2);
 def.scripted={x:def.pos.x,z:def.pos.z};
 for(let i=0;i<hz/3;i++)g.stepActor(r,dt);
 S.ib={team:0,step:'passed',t:.53,thrower:p,receiver:q,spot:p.pos.clone(),stance:p.pos.clone(),
   inward:p.pos.clone().set(s,0,0),kind:'baseline'};
 S.phase='inbound';S.next=null;
 const expected=S.ib.spot.x;
 const pass={t:.35,T:D?.69:.46,kind:'passC',from:p,to:q,tried:new Set(),tgt:q.pos.clone().setY(1.25)};
 Object.assign(b,{state:'pass',lastTeam:0,missed:false,holder:null,pass,shot:null,rimTouched:false,freeT:.4});
 if(D){pass.readers=[def];def.lane={ps:pass,tc:.036,ok:true}}
 b.pos.set(x-.51*s,1.26*r.scale,.023);
 b.vel.set(10.7*s,-.25,0);
 if(mode==='untouched'){
   b.pos.set(x,1,s*(g.HZ-.17));b.vel.set(.23*s,-1,2.9*s);
   pass.T=2.35;pass.tgt.z=15*s;
 }
 const rolling=mode==='rolling' || mode==='running';
 if(rolling){
   if(mode==='running')Object.assign(S,{runClock:true,quarter:2,clock:84});
   b.pos.set(x,.129,3);b.vel.set(.6*s,-1,.1);
   pass.T=2.35;
 }
 let hit,prior=null,now,touch,clock=null;
 const state=()=>[S.phase,b.state,b.lastTeam,+S.clock.toFixed(4),+S.shotClock.toFixed(4),S.ib?.step,S.poss,S.next?.team];
 for(let i=0;i<hz*1.5;i++){
   const before=state();g.tick(1,dt);
   if(!touch && (pass.deflected || b.holder)){
     hit=i;prior=before;touch=state();
   }
   if(touch && i===hit+1)clock=state();
   if(touch && i>=hit+.20*hz){now=state();break}
   if(rolling && i+1>=Math.ceil(.2*hz) || S.phase==='dead')break;
 }
 return {s,hz,mode,hit,prior,touch,clock,now:now||state(),
         mark:S.next?.x,expected,waiting:!!b.pass?.untouched};
}"""


def check(row):
    k,hz=row['mode'],row['hz']
    end=row['now']
    if k=='untouched':
        assert end==['dead','dead',0,12.4,9.3,None,1,1],row
        assert abs(row['mark']-row['expected'])<.001,row
    elif k in ('rolling','running'):
        assert end[:3]==['live','loose',0] and row['waiting'],row
        assert end[4]==9.3 and (end[3]==12.4 if k=='rolling' else 83.77<end[3]<83.81),row
    else:
        assert row['prior'][:5]==['inbound','pass',0,12.4,9.3],row
        assert row['touch'][:7]==['live','pass',int(k=='defense'),12.4,9.3,None,0],row
        tick=row['clock']
        assert tick[0]=='live' and abs(tick[3]+1/hz-12.4)<.0001,row
        assert tick[6]==0 and abs(tick[4]+1/hz-9.3)<.0001,row


async def main():
    os.environ['INIT']=SEED
    async with G(port=8254,size=(740,360),q='manual&fast&pr=.5&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        rates=map(int,os.getenv('TOUCH_HZ','30,120').split(','))
        rows=[]
        for s,hz,k in product((1,-1),rates,'body defense untouched rolling running'.split()):
            await game.ev('()=>{resetRandom(5);__g.newGame();__g.S.introT=99}')
            rows.append(await game.ev(TOUCH,[s,hz,k]))
            print(json.dumps(rows[-1]),flush=True)
        assert not game.err,game.err
        for row in rows:
            check(row)


if __name__=='__main__':
    asyncio.run(main())
