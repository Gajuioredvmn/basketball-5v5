"""Compare a disciplined slide with a committed wrong step on the same cross."""
import asyncio
from play import G
from passing import START

DUEL=r"""roll=>{
 const g=__g,S=g.S,b=g.ball,I=g.inp,p=g.teams[0][0],q=g.teams[1][0];
 const s=S.attack[0],dt=1/60;
 if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
 Object.assign(S,{phase:'live',mode:'game',poss:0,fc:true,shotClock:22,clock:130,
   pendingFT:null,ib:null,trans:null,back:null,dmapB:null});
 Object.assign(I,{x:0,z:0,mag:0,b1:false,b2Down:false,b3:false,lob:null,sprintHeld:false});
 let j=0;
 for(const v of g.players){
   if(v.A.an.act)v.A.an.endAct();
   v.A.drop();
   Object.assign(v,{action:null,drib:false,usedDrib:false,queue:null,mv:null,post:null,moveCD:0,
     fallen:false,pairing:null,scripted:null,shoveT:0,approach:null,slowT:0,biteT:0,pre:null});
   const an=v.A.an;
   an.ov=an.pin=an.cutRead=null;
   Object.assign(an.goal,{tx:null,tz:null,vx:0,vz:0,yaw:0});
   if(v!==p&&v!==q){
     g.setPos(v,-s*(5+.77*j),-5+j,0);v.scripted={x:v.pos.x,z:v.pos.z};j++;
   }
 }
 g.setPos(p,s*5.2,0,s*Math.PI/2);
 g.setPos(q,s*6.41,0,-s*Math.PI/2);
 b.pass=null;b.holder=null;b.state='loose';b.pos.set(p.pos.x+s*.35,1.2,s*.21);
 g.giveBall(p,'pass');g.ctrl=p;
 p.A.hand=1;p.A.setMode('hold');q.A.setMode('low');
 for(const v of [p,q]){
   v.A.an.goal.yaw=v.facing;
   for(let t=0;t<15;t++)g.stepActor(v,dt);
 }
 p.A.bl.T=0;
 const random=Math.random;
 try{
   Math.random=()=>roll;
   g.doMove(p,'xover',null,{x:.78*s,z:-.625*s});
 }finally{Math.random=random}
 I.x=.78*s;I.z=-.625*s;I.mag=1;
 const read=q.A.an.cutRead;
 if(!read)throw Error('no read '+[p.action,p.mv?.kind,q.action,g.guardOf(p).idx,q.idx]);
 const row={bite:read.bites,plant:0,lean:0,tracked:0,fall:0,slip:0,beat:0,hand:0};
 for(let i=1;i<=85;i++){
   g.tick(1);
   if(read.plant && !row.plant)row.plant=i;
   if(read.plant)row.slip=Math.max(row.slip,(q.pos.z-read.z)*s);
   if(q.A.look===read.look || q.A.an.cutRead && q.A.look &&
     Math.hypot(q.A.look.x-p.pos.x,q.A.look.z-p.pos.z)<.62)row.tracked++;
   row.lean=Math.max(row.lean,Math.abs(read.tilt));
   if(p.A.hand===0 && !p.A.bl.fly && !row.hand)row.hand=i;
   if((p.pos.x-q.pos.x)*s>.25 && !row.beat)row.beat=i;
   if(q.action==='fall'&&!row.fall)row.fall=i;
   if(![p,q].every(v=>v.A.body.P.every(Number.isFinite)))throw Error('invalid pose');
 }
 return row;
}"""

async def main():
    async with G(port=8043,q='manual&fast&pr=.5&norender&botinput&seed=7') as game:
        rows=[]
        for roll in [.8,.001]:
            assert (await game.ev(START))[0]=='live'
            rows.append(await game.ev(DUEL,roll))
        print(rows,flush=True)
        stay,wrong=rows
        assert not stay['fall'] and not stay['bite']
        assert wrong['bite'] and wrong['tracked']>5 and wrong['slip']>.18
        assert wrong['fall']>wrong['hand']>0 and wrong['fall']>wrong['plant']
        assert not game.err

if __name__=='__main__':
    asyncio.run(main())
