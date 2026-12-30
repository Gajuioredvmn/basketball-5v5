"""Measure the displayed hands immediately before release in live 5v5."""
import asyncio
from passing import START
from play import G

RESET = r"""
 const g=__g,S=g.S,b=g.ball,dt=1/hz;
 if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
 Object.assign(S,{phase:'live',mode:'game',poss:0,fc:false,bcT:0,shotClock:22,clock:145,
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
"""
SHOT = "([angle,d,hz,idx,mark,finish])=>{"+RESET+r"""
 // A pivot straddling centre court can trigger a real backcourt
 // whistle before the release. Start two metres clear of the line.
 const laneX=-2*S.attack[0];
 g.setPos(p,laneX,-3.25,0);p.scripted=null;
 b.pass=null;b.state='loose';b.holder=null;b.pos.set(laneX,1.27,-2.87);
 g.giveBall(p,'pass');g.ctrl=p;
 A.hand=idx%2;A.setMode('free');
 an.pvOn=an.brk=an.stay=false;
 Object.assign(an.sim,{vx:0,vz:3.7,ax:0,az:0,yr:0});
 Object.assign(an.goal,{hl:.15,vx:0,vz:3.7,tx:null,tz:null,yaw:0});
 for(let i=0;i<Math.round(hz*.46);i++)g.stepActor(p,dt);
 if(p.vel.z<2.4)throw Error('not in stride '+[idx,angle,p.vel.z,an.sim.vz,an.goal.vz,an.act?.name]);
 const x=p.pos.x+Math.sin(angle*Math.PI/180)*d,z=p.pos.z+Math.cos(angle*Math.PI/180)*d;
 g.setPos(q,x,z,Math.PI);q.scripted={x,z};
 if(mark===1 || mark===2){
   const guard=g.teams[1][0];
   g.setPos(guard,p.pos.x*.45+x*.55,p.pos.z*.45+z*.55,0);
   for(const i of [27,39])guard.A.body.P.set([guard.pos.x,mark===1?1.9:.85,guard.pos.z],i);
 }
 // A near chest-high obstacle invites an outside hook. Raised
 // hands with a rolling receiver leave a pocket near the floor.
 if(mark===3 || mark===4 || mark===6){
   const guard=g.teams[1][0];
   g.setPos(guard,p.pos.x+(x-p.pos.x)*1.65/d,p.pos.z+(z-p.pos.z)*1.65/d,0);
   for(const k of [27,39])guard.A.body.P.set([guard.pos.x,mark===3?1.22:1.98,guard.pos.z],k);
 }
 if(mark===4){q.vel.set(1.9,0,1.3);q.cutting=.8}
 if(mark===5)A.receiveT=.16;
 if(mark===7 || mark===8){
   // The driver has been cut off. A trailer can stay behind the
   // shoulder or keep accelerating into the front quadrant.
   if(mark===8){
     g.setPos(q,x,z,0);q.scripted={x,z:z+6};
     q.vel.set(0,0,3.75);
     Object.assign(q.A.an.sim,{vx:0,vz:3.75,ax:0,az:0,yr:0});
     Object.assign(q.A.an.goal,{hl:.15,vx:0,vz:3.75,tx:null,tz:null,yaw:0});
     q.cutting=.95;
     // A velocity alone leaves the cutter in the previous game's
     // stop pose. Establish a running stride like the passer above,
     // retaining the requested separation and cutting direction.
     const anq=q.A.an;
     q.A.setMode('free');
     anq.stay=anq.brk=anq.pvOn=false;
     for(let j=0;j<Math.round(hz*.32);j++)g.stepActor(q,dt);
     const x0=x-q.pos.x,z0=z-q.pos.z;
     q.pos.set(x,0,z);
     anq.root.x+=x0;anq.root.z+=z0;
     anq.sim.x+=x0;anq.sim.z+=z0;
     for(const f of anq.feet){f.px+=x0;f.pz+=z0}
   }
   g.setPos(g.teams[1][0],p.pos.x,p.pos.z+1.25,Math.PI);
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
     if(finish){
       const hand=A.passFinish?.hand,style=b.pass.kind;
       const flight=b.vel.clone().normalize(),axis=new g.THREE.Vector3(),rot=new g.THREE.Quaternion();
       const measure=h=>{
         const D=A.body.D,j=4*(9+h*4),s=h?-1:1,v=[],f=A.body.fp[h];
         A.palm(h,v);
         rot.fromArray(D,j);
         axis.set(s,0,0).applyQuaternion(rot);
         const axisY=axis.y,aim=axis.dot(flight);
         axis.set(0,-1,0).applyQuaternion(rot);
         const outward=s*(axis.x*Math.cos(line)-axis.z*Math.sin(line));
         const pad=A.handContact(h,[],null,A.bl)-.12;
         const gap=Math.hypot(v[0]-A.bl.x,v[1]-A.bl.y,v[2]-A.bl.z);
         return {axisY,gap,pad,aim,outward,side:v[0]*Math.cos(line)-v[2]*Math.sin(line),
           y:v[1],index:f[4],little:f[7],elbow:A.body.P[j/4*3-2]};
       };
       const at=[measure(0),measure(1)];
       for(let k=0;k<Math.round(hz*.083);k++)g.tick(1,dt);
       return {angle,hz,style,hand,at,follow:[measure(0),measure(1)]};
     }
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
        for angle,d,mark in [(0,5,0),(60,5,1),(-60,6,2),(90,9,0),(116,4,7),(-116,4,7),(0,6,1),(90,11.4,0)]:
            if mark==7:
                await game.ev("()=>{__g.S.behindUntil[0]=0}")  # independent drives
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
        # Sample the displayed palm axis after the last contact, not just
        # the IK targets or the ball's flight direction.
        cases=[('passC',0,5,2,0),('hook',60,5,0,3),('hook',-60,5,1,3),
               ('shovel',45,2.38,1,0),('shovel',-45,2.38,3,0),
               ('pocket',35,5,0,4),('touch',0,4,3,5),('skip',25,8.35,1,6),
               ('passB',0,5,3,1)]
        checks=[(*row,60) for row in cases]
        for hz in (30,144):
            for side in (-1,1):
                checks.append(('passC',45*side,5,1,0,hz))
                checks.append(('passB',45*side,5,3,1,hz))
        for kind,ang,d,idx,mark,hz in checks:
            r=await game.ev(SHOT,[ang,d,hz,idx,mark,True])
            hand=r['hand']
            print(kind,ang,hz,hand,r['style'],[(round(x['gap'],3),round(y['axisY'],3),
                  round(x['pad']*1000,1),round(y['aim'],3),round(y['outward'],3))
                  for x,y in zip(r['at'],r['follow'])],flush=True)
            assert r['style']==kind, r
            assert hand==((0 if ang>0 else 1) if kind in ('hook','shovel','pocket') else -1), r
            for h in ([hand] if hand>=0 else [0,1]):
                at,after=r['at'][h],r['follow'][h]
                assert at['gap']<.19 and after['index']<after['little'], r
                # The palms can appear close enough while the actual pads
                # cross into opposite sides of the ball and cancel out.
                if kind in ('passC','passB','touch'):
                    assert abs(at['pad'])<.012, r
                if kind=='passC' and hz>=60:
                    assert after['outward']>.24, r
                if kind=='skip':
                    assert after['axisY']>.18 and after['aim']>.90, r
                if kind=='hook':
                    assert at['y']>at['elbow']+.22 and after['axisY']<at['axisY']-.25, r
                if kind in ('passC','passB','pocket','touch') and hz==60:
                    assert after['axisY']<.21, r
            if kind=='passC':
                assert r['at'][0]['side']-r['at'][1]['side']>.15, r
        assert not game.err,game.err

if __name__=='__main__':
    asyncio.run(main())
