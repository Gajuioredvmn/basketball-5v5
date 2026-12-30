"""Tap a teammate before the inbounder has turned to face the court.

Exercise both sidelines and baselines, including a reach above or below
the flight path. INBOUND_ROSTER=1 rotates all 20 starters and reserves.
EARLY_PASS=1 presses the pass button before the feet have cleared the line.
INBOUND_HZ=30,60,144,120,240 INBOUND_VIEW=915,412 adds phone samples.
"""
import asyncio
import json
import os
from itertools import product

from pass_direction import RESET
from receive_low import G, SEED, START, SWAP

TAP = "([angle,hz,idx,mark,base,side,early])=>{"+RESET+r"""
 S.attack=[1,-1];
 const edge=base?g.HX:g.HZ;
 const spot=base?p.pos.clone().set(side*(edge+.45),0,1.9):p.pos.clone().set(3,0,side*(edge+.45));
 const inward=spot.clone().set(base?-side:0,0,base?0:-side);
 const stance=spot.clone().addScaledVector(inward,-.32*p.scale);
 const a=Math.atan2(inward.x,inward.z),yaw=a+angle*Math.PI/180;
 // Also replay a baseline step that coasted toward the court after
 // the arrival flag latched. Keep the running five-second count.
 const drift=early && base;
 const place=drift ? stance.clone().addScaledVector(inward,.27) :
   early ? spot.clone().addScaledVector(inward,.53) : stance;
 g.setPos(p,place.x,place.z,yaw);p.scripted=null;
 b.pass=null;b.state='loose';b.holder=null;
 b.pos.set(p.pos.x+.35*Math.sin(yaw),1.3,p.pos.z+.35*Math.cos(yaw));
 g.giveBall(p,'pass');
 g.setPos(q,p.pos.x+4.5*inward.x,p.pos.z+4.5*inward.z,a+Math.PI);
 q.scripted={x:q.pos.x,z:q.pos.z};
 g.ctrl=q;A.setMode('hold');an.pvOn=an.brk=an.stay=false;
 Object.assign(an.sim,{vx:0,vz:0,ax:0,az:0,yr:0});
 Object.assign(an.goal,{hl:.15,vx:0,vz:0,tx:null,tz:null,yaw});
 for(let i=0;i<Math.round(hz*.36);i++)g.stepActor(p,dt);
 if(drift)p._arr=true;
 Object.assign(S,{phase:'inbound',ibFront:false,rb:null,ib:{thrower:p,receiver:q,tapTo:early?null:q,
    t:drift?2.2:.5,at:drift||!early,step:'wait',team:0,spot,stance,inward,kind:base?'baseline':'side'}});
 if(mark){
    const guard=g.teams[1][2];
    g.setPos(guard,(q.pos.x+p.pos.x)/2,(q.pos.z+p.pos.z)/2,a+Math.PI);
    for(const i of [27,39])guard.A.body.P.set([guard.pos.x,mark===1?1.95:.85,guard.pos.z],i);
 }
 const bl=A.bl,P=A.body.P;
 let peak=0,wrist=0,turn=0,foot=4,lo=1,hi=-1,clip,kind,one;
 let face=p.facing,previous,release=false,wait=-1;
 for(let n=0;n<=(early?4:1)*hz;n++){
   g.inp.b2Down=early && n===0;
   g.tick(1,dt);
   if(b.holder!==p){
     if(b.state!=='pass'||b.pass?.to!==q||b.pass.kind!==kind)
       throw Error('Wrong delivery '+[S.phase,p.action,b.state,kind,n,p.model]);
     release=true;break;
   }
   if(p.action!=='pass'){
     if(drift && S.ib.t<2.2)throw Error('restarted throw-in clock');
     continue;
   }
   if(!kind){wait=n;kind=p.passKind;clip=an.act?.name;one=an.act?.stroke?.one}
   const dx=q.pos.x-p.pos.x,dz=q.pos.z-p.pos.z;
   const yaw=p.facing;
   const offset=Math.atan2(dx*Math.cos(yaw)-dz*Math.sin(yaw),dx*Math.sin(yaw)+dz*Math.cos(yaw));
   const gap=[0,1].map(h=>A.handContact(h,[],null,bl)-.12);
   for(const k of [48,51,60,63])if(P[k+1]<(k===48||k===60?.118:.07))
      foot=Math.min(foot,(base?P[k]:P[k+2])*side-edge);
   const z=[bl.x,bl.y,bl.z],wr=[0,1].map(h=>A.body.D.slice(36+16*h,40+16*h));
   if(previous){
     peak=Math.max(peak,hz*Math.hypot(...z.map((v,k)=>v-previous.z[k])));
     for(let h=0;h<2;h++){
       const dot=Math.abs(previous.wr[h].reduce((a,t,j)=>a+t*wr[h][j],0));
       wrist=Math.max(wrist,2*Math.acos(Math.min(1,dot))*hz);
     }
   }
   turn+=Math.abs(Math.atan2(Math.sin(yaw-face),Math.cos(yaw-face)));face=yaw;
   lo=Math.min(lo,...gap);hi=Math.max(hi,Math.min(...gap));
   previous={z,wr,offset,gap};
 }
 if(!previous||!release)throw Error('Did not release '+[S.phase,S.ib?.step,p.action,p.model]);
 const mm=x=>Math.round(x*1000),deg=x=>Math.round(x*180/Math.PI);
 return {model:p.model,angle,hz,mark,base,side,wait,clip,kind,one,foot:mm(foot),lo:mm(lo),hi:mm(hi),
    late:previous.gap.map(mm),deg:deg(previous.offset),turn:deg(turn),
    peak:+peak.toFixed(1),wrist:+wrist.toFixed(1)};
}"""


async def main():
    os.environ['INIT']=SEED
    full=os.getenv('INBOUND_ROSTER')=='1'
    early=os.getenv('EARLY_PASS')=='1'
    # Slot 16 used to lose the far hand through a baseline bounce
    # immediately before release, even with the other pad still seated.
    slots=range(20) if full else (4,0,8,16)
    rates=tuple(map(int,os.getenv('INBOUND_HZ','30,60,144').split(',')))
    size=tuple(map(int,os.getenv('INBOUND_VIEW','844,390').split(',')))
    expected=[('passC','ps2'),('passB','ps3'),('passO','gps1')]
    bad=[]
    async with G(port=8775,size=size,q='manual&fast&botinput&norender&pr=.4&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)',timeout=110000)
        seen=set()
        for i in slots:
            model=(await game.ev(SWAP,i))[0]
            seen.add(model)
            try:
                for (i_rate,hz),side,mark in product(enumerate(rates),(-1,1),range(1 if early else 3)):
                    # Repeat the same pivot on the extra high refresh rates.
                    j=i_rate if i_rate<3 else 0
                    angle=side*(135,176,51)[(i+j+mark)%3]
                    base=bool((i+j+mark)%2)
                    await game.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",7+i)
                    row=await game.ev(TAP,[angle,hz,4,mark,base,side,early])
                    print(json.dumps(row),flush=True)
                    assert row['model']==model and (row['kind'],row['clip'])==expected[mark],row
                    assert row['one'] is False,row
                    if early:
                        assert 0<row['wait']<3.4*hz,row
                    if not (row['foot']>0 and abs(row['deg'])<48 and row['turn']<=210 and
                            row['lo']>=-20 and row['hi']<=12 and max(map(abs,row['late']))<=20 and
                            row['peak']<=12 and row['wrist']<=38):
                        bad.append(row)
            finally:
                await game.ev(SWAP,i)
        assert len(seen)==len(slots)
        assert not game.err,game.err
        assert not bad,bad


if __name__=='__main__':
    asyncio.run(main())
