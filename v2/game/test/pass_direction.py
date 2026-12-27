"""Measure the displayed hands immediately before release in live 5v5."""
import asyncio
from passing import START
from play import G

SHOT = r"""([angle,d,hz,idx,mark])=>{
 const g=__g,S=g.S,b=g.ball,dt=1/hz;
 if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
 Object.assign(S,{phase:'live',mode:'game',poss:0,fc:false,shotClock:22,clock:145,
   pendingFT:null,ib:null,trans:null,back:null});
 Object.assign(g.inp,{x:0,z:0,mag:0,b1:false,b2Down:false,b3:false,lob:null,sprintHeld:false});
 let j=0;
 for(const p of g.players){
   if(p.A.an.act)p.A.an.endAct();
   if(p.A.bl.on)p.A.drop();
   Object.assign(p,{action:null,oop:null,post:null,mv:null,act:null,queue:null,buf:null,drib:false,
     keyT:0,amb:null,jy:0,passTo:null,appr:null,sta:1,cutting:0,fallen:false,wantLob:false,
     usedDrib:false,scripted:null,passYaw:null,follow:null});
   p.A.an.pin=null;p.A.rim=null;p.A.fix=null;p.A.an.ov=null;
   g.setPos(p,-10+j*.52,-6.4,0);p.scripted={x:p.pos.x,z:p.pos.z};j++;
 }
 const p=g.teams[0][idx],A=p.A,q=g.teams[0][(idx+2)%5],an=A.an;
 g.setPos(p,0,-3.25,0);p.scripted=null;
 b.pass=null;b.state='loose';b.holder=null;b.pos.set(0,1.27,-2.87);
 g.giveBall(p,'pass');g.ctrl=p;
 A.hand=idx%2;A.setMode('free');
 an.pvOn=an.brk=an.stay=false;
 Object.assign(an.sim,{vx:0,vz:3.7,ax:0,az:0,yr:0});
 Object.assign(an.goal,{hl:.15,vx:0,vz:3.7,tx:null,tz:null,yaw:0});
 for(let i=0;i<Math.round(hz*.46);i++)g.stepActor(p,dt);
 if(p.vel.z<2.4)throw Error('not in stride '+[idx,angle,p.vel.z,an.sim.vz,an.goal.vz,an.act?.name]);
 const x=p.pos.x+Math.sin(angle*Math.PI/180)*d,z=p.pos.z+Math.cos(angle*Math.PI/180)*d;
 g.setPos(q,x,z,Math.PI);q.scripted={x,z};
 if(mark){
   const guard=g.teams[1][0];
   g.setPos(guard,p.pos.x*.45+x*.55,p.pos.z*.45+z*.55,0);
   for(const i of [27,39])guard.A.body.P.set([guard.pos.x,mark===1?1.9:.85,guard.pos.z],i);
 }
 if(S.phase!=='live')throw Error(S.phase);
 g.doPass(p,q);
 const frames=[];
 function sample(){
   const P=A.body.P;
   frames.push({ball:[A.bl.x,A.bl.y,A.bl.z],
     hands:[0,1].map(h=>{
       const pos=[];A.palm(h,pos);
       return {pos,arm:P.slice(21+h*12,24+h*12),grip:A.last[h][6]};
     })});
 }
 for(let i=0;i<hz*1.2;i++){
   sample();g.tick(1,dt);
   if(b.state==='pass'){
     const m=frames.at(-1),a=frames.at(-Math.max(2,Math.round(hz*.085)));
     const line=Math.atan2(b.vel.x,b.vel.z);
     const err=(to,from)=>{
       const angle=Math.atan2(to[0]-from[0],to[2]-from[2])-line;
       return +Math.abs(Math.atan2(Math.sin(angle),Math.cos(angle))*180/Math.PI).toFixed(1);
     };
     if(b.pass.to!==q || !A.body.P.every(Number.isFinite))throw Error('pass or pose');
     const hands=m.hands.map(h=>[+h.grip.toFixed(2),err(h.pos,h.arm),
       Math.round(Math.hypot(...h.pos.map((x,i)=>x-m.ball[i]))*100)]);
     return {angle,hz,idx,style:p.passKind,frame:i,height:+m.ball[1].toFixed(2),
       push:err(m.ball,a.ball),hands};
   }
 }
 throw Error('no pass '+[angle,p.action,p.passKind,b.state,A.bl.m]);
}"""

async def main():
    async with G(port=8317, q='manual&fast&botinput&norender&seed=7', size=(844,390)) as game:
        assert (await game.ev(START))[0]=='live'
        rows=[]
        for i,angle in enumerate([-90,90,-75,75,-90,90,-75,75,90,-90]):
            rows.append(await game.ev(SHOT,[angle,5,(60,60,30,120,60)[i%5],i%5,0]))
        for angle,d,mark in [(0,5,0),(60,5,1),(-60,6,2),(90,9,0),(116,4,0),(-116,4,0),(0,6,1),(90,11.4,0)]:
            rows.append(await game.ev(SHOT,[angle,d,60,len(rows)%5,mark]))
        for r in rows:
            print(r,flush=True)
        for r in rows[:10]:
            h=0 if r['angle']>0 else 1
            grip,err,cm=r['hands'][h]
            assert grip>.8 and err<28 and cm<19, r
        assert all(h[0]>.8 for h in rows[10]['hands'])
        assert rows[11]['height'] < rows[10]['height'] < rows[12]['height']
        assert all(h[0]>.8 and h[2]<20 for h in rows[11]['hands']), rows[11]
        for r in rows[14:16]:
            assert r['style']=='behind' and any(h[0]>.8 and h[2]<20 for h in r['hands']), r
        assert not game.err,game.err

if __name__=='__main__':
    asyncio.run(main())
