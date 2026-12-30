"""Isolate every signature free throw on the real court rigs. The live
three-shot meter and scoring sequence is exercised by free_throw_meter.py."""
import asyncio
import os
from receive_low import SEED
from play import G
from hand_surface import HAND_SURFACE

SHOT = r"""([id,hz,left,live])=>{
 const g=__g,t=+(id>=100),team=g.roster[t],k=team.findIndex(p=>p.num===id%100);
 const old=g.roster[0][2],p=team[k],sid=p.sid,hand=p.lefty,b=g.ball;
 // Keep the actual shooting style when borrowing a practice slot.
 // New teams can share a release without sharing a jersey number.
 const signature=g.db.by['h'+p.uid] ? p.uid : sid;
 const dt=1/hz,a=p.A.an,{P,D,c}=a.b;
 """ + HAND_SURFACE + r"""

 const wrist=left?9:13,guide=22-wrist,pad=[];
 function distance(h){
   p.A.palm(h,pad);
   return Math.hypot(pad[0]-b.pos.x,pad[1]-b.pos.y,pad[2]-b.pos.z);
 }
 try{
   if(live){
     const S=g.S;
     g.tick(20);S.introT=99;
     for(let i=0;i<3000&&!(S.phase==='live'&&b.state==='held');i++)g.tick(1);
     if(b.holder){b.holder.A.drop();b.holder=null}
     b.state='dead';
     g.startFT(p,3,false);
     let i=0;
     for(;i<1100&&!(S.ft?.stage==='aim'&&!p.action&&!p.A.bl.fly);i++)g.tick(1);
     if(i===1100)throw Error('No free throw');
     g.tick(9);
   }else{
     g.roster[0][2]=p;team[k]=old;p.team=0;p.lefty=left;
     g.startPractice(false);
     g.setPos(p,8.3,0,Math.PI/2);
     g.tick(24);
     g.S.ft={team:0,shooter:p,n:2,k:0,t:0,stage:'aim'};
   }
   g.ftShoot(p);
   const A=a.act,deadline=p.sh.T;
   let airtime=0,release=-1,peak=0,hip=9,drive=0,drop=0,atRelease=0;
   let grip=0,finish=0,gap=0,free=0,pen=0,main=0,step=0,twist=0;
   // Compare final displayed poses, including the last contact solve.
   let liftSpeed=0,guideSpeed=0,digit=0,wristRate=0,guideOpen=0,point=1;
   const previous=new Float32Array(26),lastBall=new g.THREE.Vector3();
   let ballSpeed=0,guideGap=0;
   const before=[],offHand=[],after=[],last=new g.THREE.Quaternion();
   const q=new g.THREE.Quaternion(),fore=q.clone(),axis=new g.THREE.Vector3();
   for(let i=0;i<hz*1.5;i++){
     p.A.palm(left?0:1,before);
     p.A.palm(left?1:0,offHand);
     last.fromArray(D,wrist*4);
     for(let h=0;h<2;h++)for(let k=0;k<13;k++)previous[13*h+k]=a.b.fp[h][k];
     g.tick(1,dt);
     if(a.act===A && a.f>=A.ev.load){
       for(let h=0;h<2;h++)for(let k=0;k<13;k++){
         const delta=Math.abs(a.b.fp[h][k]-previous[13*h+k]);
         digit=Math.max(digit,delta/dt);
       }
     }
     if(!P.every(Number.isFinite)||!D.every(Number.isFinite))throw Error('invalid pose');
     if(a.act===A && A.air)airtime+=dt;
     if(!p.released){
       hip=Math.min(hip,P[1]);
       if(a.f>=A.ev.load){
         // The ball can roll to the fingertips beyond the nominal
         // palm pad. Check the deformed surface separately.
         // A one-frame switch from the side of the ball to underneath
         // it can keep the pads touching while the wrist jumps across.
         if(grip>0){
           ballSpeed=Math.max(ballSpeed,lastBall.distanceTo(b.pos)/dt);
           p.A.palm(left?0:1,after);
           liftSpeed=Math.max(liftSpeed,Math.hypot(...before.map((v,j)=>after[j]-v))/dt);
           p.A.palm(left?1:0,after);
           guideSpeed=Math.max(guideSpeed,Math.hypot(...offHand.map((v,j)=>after[j]-v))/dt);
         }
         lastBall.copy(b.pos);
         grip++;
         const one=fingerDistance(left?0:1),two=fingerDistance(left?1:0);
         const d=Math.min(one.far,two.far);
         // Test both hands through the dip. After the guide peels
         // away, the shooting hand alone must support the ball.
         if(A.ev.rel-a.f>4)guideGap=Math.max(guideGap,two.far);
         main=Math.max(main,one.far);
         free=Math.max(free,d);
         pen=Math.max(pen,-one.near,-two.near);
         gap=Math.max(gap,Math.min(distance(0),distance(1)));
       }
       continue;
     }
     if(release<0){
       if(b.shot?.kind!=='ft'||b.state!=='shot'||b.vel.y<=0)throw Error('No FT launch');
       p.A.palm(left?0:1,after);
       step=Math.hypot(...before.map((v,j)=>after[j]-v));
       twist=last.angleTo(q.fromArray(D,wrist*4));
       release=i*dt;
       drive=P[1]-hip;
       atRelease=P[guide*3+1]-P[16];
     }
     const elapsed=i*dt-release;
     if(elapsed<.2){
       wristRate=Math.max(wristRate,last.angleTo(q.fromArray(D,wrist*4))/dt);
     }
     if(elapsed>=.13 && elapsed<=.23){
       // Index tip descends while the open guide hand stays upright.
       const h=left?0:1;
       const tip=(27+h*10)*4;
       axis.set(left?1:-1,0,0).applyQuaternion(q.fromArray(D,tip));
       point=Math.min(point,axis.y);
       axis.set(left?-1:1,0,0).applyQuaternion(q.fromArray(D,guide*4));
       if(axis.y>.2)guideOpen=Math.max(guideOpen,a.b.fp[h^1][12]);
     }
     if(elapsed<.2)peak=Math.max(peak,Math.min(P[52],P[64])-c.toeY);
     if(elapsed>=.13 && elapsed<=.23){
       // Measure flexion in palm space so the mirrored pose is comparable.
       q.fromArray(D,wrist*4).invert().multiply(fore.fromArray(D,(wrist-1)*4));
       const sign=left?1:-1;
       axis.set(sign,0,0).applyQuaternion(q);
       finish=Math.max(finish,Math.atan2(axis.y,sign*axis.x));
     }
     if(elapsed>=.38){drop=atRelease-(P[guide*3+1]-P[16]);break;}
   }
   return {id,signature,hz,guideGap,ballSpeed,left,main,liftSpeed,guideSpeed,digit,wristRate,guideOpen,point,live,clip:A.name,peak,drive,drop,finish,deadline,release,airtime,grip,gap,free,pen,step,twist};
 }finally{
   g.roster[0][2]=old;team[k]=p;p.team=t;p.sid=sid;p.lefty=hand;
 }
}"""


async def main():
    os.environ['INIT']=SEED
    async with G(port=int(os.getenv("PORT",8958)),q='manual&fast&pr=.5&botinput&norender&seed=7',size=(844,390)) as game:
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=110000)
        ids=await game.ev('()=>{resetRandom(7);__g.newGame();return __g.roster.flat().map(p=>p.num+100*p.team)}')
        assert len(set(ids))==20
        starter,left=await game.ev('''()=>{
          const team=__g.teams[0],p=team.find(p=>p.num===11) || team[2];
          return [p.num,!!p.lefty];
        }''')
        series=await game.ev(SHOT,[starter,60,left,True])
        print('match',series)
        rows=[series]
        for sid in ids:
            for hz in map(int,os.getenv('FT_HZ','30,60,120,144,240').split(',')):
                for mirrored in (False,True):
                    rows.append(await game.ev(SHOT,[sid,hz,mirrored,False]))
        print(len(rows),'throws')
        for key in ['peak','drive','drop','ballSpeed','guideGap','finish','airtime','gap','free','pen','main','step','twist','liftSpeed','guideSpeed','digit','wristRate','point','guideOpen']:
            print(key,round(min(r[key] for r in rows),4),round(max(r[key] for r in rows),4))
        for key in ['main','step','twist']:
            print(key,max(rows,key=lambda r:r[key]))
        for r in rows:
            assert r['clip']=='h'+str(r['signature']) and r['grip']>0,r
            assert abs(r['release']-r['deadline'])<1.01/r['hz'],r
            assert r['airtime']==0 and r['drive']>.025,r
            assert r['peak']<.03 and r['drop']>.10 and .59<r['finish']<.90,r
            assert r['gap']<.18 and r['main']<.005 and r['free']<.004,r
            assert r['pen']<.004,r
            assert r['guideGap']<.04 and r['ballSpeed']<10,r
            # A wrist snap or position reset at the ball handoff would
            # otherwise pass both the hold and the follow-through checks.
            assert max(r['liftSpeed'],r['guideSpeed'])<12.5,r
            assert r['digit']<13.1 and r['wristRate']<18,r
            assert r['guideOpen']>.1 and r['point']<0,r
            assert r['step']<.10 and r['twist']<.90,r
        assert not game.err,game.err


if __name__=='__main__':
    asyncio.run(main())
