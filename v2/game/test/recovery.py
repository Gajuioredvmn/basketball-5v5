"""Run real controller inputs on all 20 rigs. ROOT points at the released build."""
import asyncio
from pathlib import Path
from play import G


LAND = r"""([sid, kind])=>{
 const g=__g;
 let wasAir=false,age=-1,last,hipDelta=null;
 // Check the final skin matrices independently from ankle and toe height.
 // Include both feet, even the trailing shoe which is not bearing weight.
 const body=g.roster[+(sid>=100)].find(p=>p.num===sid%100).A.body;
 const {position,skinIndex,skinWeight}=body.c.geo0.attributes;
 const pos=position.array,J=skinIndex.array,W=skinWeight.array,shoes=[[],[]];
 for(let i=0;i<position.count;i++){
   const bone=J[i*4];
   if(bone===16||bone===17)shoes[0].push(i);
   if(bone===20||bone===21)shoes[1].push(i);
 }
 function lowest(h){
   const M=body.sk.data;
   let height=Infinity;
   for(const i of shoes[h]){
     let y=0,w=0;
     for(let j=i*4;j<i*4+4;j++){
       if(!W[j])continue;
       const m=16*J[j];
       y+=W[j]*(pos[i*3]*M[m+1]+pos[i*3+1]*M[m+5]+pos[i*3+2]*M[m+9]+M[m+13]);
       w+=W[j];
     }
     height=Math.min(height,y/w);
   }
   return height;
 }
 let sole=Infinity,contact=Infinity;
 let touch=Infinity,plant=0,slip=0,shock=0,knee=0,low=0,peak=0;
 const mark=drill(g,sid,kind,p=>{
   const a=p.A.an,{c,D,P}=a.b;
   if(!P.every(Number.isFinite)||!D.every(Number.isFinite))throw Error("invalid pose");
   // Exclude the rim hang. Start the clock as the flight ends.
   if(wasAir && !a.act?.air && !a.pin && age<0)age=0;
   wasAir=!!a.act?.air;
   if(age<0||age>22)return;
   const sample={hip:P[1],feet:[]};
   if(last){
     const dy=P[1]-last.hip;
     if(hipDelta!=null)shock=Math.max(shock,Math.abs(dy-hipDelta));
     hipDelta=dy;
   }
   for(let h=0;h<2;h++){
     const i=h?63:51,F=a.feet[h];
     const gap=Math.min(P[i+1]-c.toeY,P[i-2]-c.ankleY);
     const shoe=lowest(h);
     sole=Math.min(sole,shoe);
     const down=F.lock && gap<.019;
     if(down && shoe<.019)contact=Math.min(contact,age);
     low=Math.min(low,gap);
     const prev=last?.feet[h];
     if(down){
       touch=Math.min(touch,age);
       if(prev?.down){
         slip=Math.max(slip,Math.hypot(P[i]-prev.x,P[i+2]-prev.z));
         plant++;
       }
     }
     const flex=F.motion.flex;
     if(prev)knee=Math.max(knee,Math.abs(flex-prev.flex));
     sample.feet.push({x:P[i],z:P[i+2],flex,down});
   }
   peak=Math.max(peak,a.landing?.load||0);
   last=sample;age++;
 });
 return {release:mark.release,age,touch,plant,slip,shock,knee,low,peak,sole,contact};
}"""

# Exercise both a single impact and a deeper, sustained contact.
# Sample just before the collision and again after separation, then cut
# both directions to test recovery and the return of normal footwork.
HIT = r"""([sid,left,strong])=>{
 const g=__g,t=+(sid>=100),team=g.roster[t],j=team.findIndex(v=>v.num===sid%100);
 const p=team[j],original=g.roster[0][2],q=g.roster[1][t&&j===2?0:2],I=g.inp;
 const dir=sid%2?1:-1;
 let applied=false,age=0,peak=0,reset=false,last,err=0,yaw=0,slip=[],resume=0,steps=0,plant=0;
 let p0,preFlex,limit=0,rebound=0,low=0,roll=0;
 const previous=[null,null];
 const a=p.A.an,update=p.A.update;
 try{
   g.roster[0][2]=p;team[j]=original;p.team=0;
   g.startPractice(false);
   Object.assign(I,{x:dir,z:0,mag:1,sprintHeld:false,b1:false,b1Up:false,b1Down:false,b4Down:false});
   g.setPos(p,-6*dir,0,dir*Math.PI/2);
   p.A.update=function(...args){
     update.apply(this,args);
     if(applied && !age){
       p0=a.b.P.slice();
       preFlex=a.feet.map(f=>f.motion.flex);
     }
   };
   for(let i=0;i<190;i++){
     const {P,c,D}=a.b;
     if(!applied && i>=42 && a.feet.some((f,h)=>f.lock && P[h?64:52]-c.toeY<.018)){
       applied=true;
       g.players.push(q);q.hidden=false;q.onCourt=true;
       g.setPos(q,p.pos.x+(strong ? .44 : .59)*dir,p.pos.z+(strong ? .155 : .06),-dir*Math.PI/2);
       q.scripted={x:q.pos.x,z:q.pos.z};
     }
     if(applied&&age===(strong?6:1))g.players.pop();
     if(applied&&age===1)I.x=I.mag=0;
     if(applied&&age===13){I.x=dir*.72;I.z=left ? .69 : -.69;I.mag=1}
     g.tick(1,1/60);
     if(!applied)continue;
     if(!P.every(Number.isFinite)||!D.every(Number.isFinite))throw Error('invalid skeleton');
     // Track the same support into the next tick: a slipping shoe
     // followed by a snap back is visible even if the net offset is zero.
     for(let h=0;h<2;h++){
       const t=h?63:51,gap=Math.min(P[t+1]-c.toeY,P[t-2]-c.ankleY);
       low=Math.min(low,gap);
       roll=Math.max(roll,a.feet[h].motion.rollUsed);
       const down=a.feet[h].lock && gap<.019,prev=previous[h];
       if(down && prev)rebound=Math.max(rebound,Math.hypot(P[t]-prev.x,P[t+2]-prev.z));
       previous[h]=down?{x:P[t],z:P[t+2]}:null;
     }
     if(!age){
       for(let h=0;h<2;h++){
         const t=h?63:51;
         limit=Math.max(limit,Math.abs(a.feet[h].motion.flex-preFlex[h]));
         if(a.feet[h].lock && p0[t+1]-c.toeY<.035)slip.push(Math.hypot(P[t]-p0[t],P[t+2]-p0[t+2]));
         for(let n=t-6;n<=t;n+=3){
           const len=v=>Math.hypot(v[n]-v[n-3],v[n+1]-v[n-2],v[n+2]-v[n-1]);
           err=Math.max(err,Math.abs(len(P)-len(p0)));
         }
       }
     }
     if(last!=null)yaw=Math.max(yaw,Math.abs(Math.atan2(Math.sin(a.root.yaw-last),Math.cos(a.root.yaw-last))));
     last=a.root.yaw;
     if(age>=13 && age<46){
       steps+=+a.feet.some(f=>f.st);plant+=+a.feet.some(f=>f.lock);
       resume=Math.max(resume,Math.hypot(a.sim.vx,a.sim.vz));
     }
     peak=Math.max(peak,Math.hypot(a.hit?.x||0,a.hit?.z||0));
     if(++age>64){reset=!a.hit;break;}
   }
   return {applied,age,peak,reset,limit,err,yaw,slip,resume,steps,plant,low,rebound,roll};
 }finally{
   if(g.players.at(-1)===q)g.players.pop();
   p.A.update=update;q.hidden=true;q.scripted=null;q.onCourt=false;
   g.roster[0][2]=original;team[j]=p;p.team=t;
 }
}"""


async def main():
    drills=Path(__file__).resolve().parents[1]/'tools/athletes/drills.js'
    async with G(port=8640,q='manual&fast&botinput&norender&seed=7',size=(520,330)) as game:
        await game.ev('()=>{'+drills.read_text()+';window.drill=drill}')
        ids=await game.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)')
        assert len(set(ids))==20
        errors=[]
        for strong in (False,True):
            slips=[]
            rebound=0
            for sid in ids:
                for left in (True,False):
                    r=await game.ev(HIT,[sid,left,strong])
                    slips.extend(r['slip'])
                    rebound=max(rebound,r['rebound'])
                    if not (r['applied'] and r['reset'] and r['age']==65 and r['peak']>.1 and
                            r['limit']<=.15001 and r['roll']<=.12501 and r['err']<.00001 and r['yaw']<.19 and
                            r['resume']>2 and r['plant']>0 and r['low']>-.0001 and r['rebound']<.003):
                        errors.append((sid,left,strong,r))
            assert len(slips)>=len(ids), 'not enough planted contacts to measure'
            print('sustained' if strong else 'single','samples / mean / max / rebound (mm)',
                  len(slips),round(1000*sum(slips)/len(slips),2),round(1000*max(slips),2),
                  round(1000*rebound,2),flush=True)
            if sum(slips)/len(slips)>.0005 or max(slips)>.002:
                errors.append(('separation',strong,slips))
        for kind in ('pull','fade','set','reverse','tom','two',
                     'lay','euro','clutch','float','spin','free'):
            results=[]
            for sid in ids:
                r=await game.ev(LAND,[sid,kind])
                results.append(r)
                # Regression bounds for the 60 Hz sample, not medical limits.
                if not (r['release']>=0 and r['age']>8 and r['touch']<=2 and
                        r['sole']>-.0001 and r['contact']<=2 and
                        r['plant'] and r['slip']<.014 and r['low']>-.002 and
                        r['shock']<.038 and r['knee']<.29 and r['peak']>.04):
                    errors.append((sid,kind,r))
            print(kind,'max ticks to plant',max(r['touch'] for r in results),
                  'lowest shoe (mm)',round(min(r['sole'] for r in results)*1000,3),
                  'max planted slip (mm)',round(max(r['slip'] for r in results)*1000,2),flush=True)
        assert not errors and not game.err,(errors,game.err)
    # A fresh spin used to land later than the same input after other drills.
    async with G(port=8641,q='manual&fast&botinput&norender&seed=7',size=(520,330)) as game:
        await game.ev('()=>{'+drills.read_text()+';window.drill=drill}')
        spins={sid:await game.ev(LAND,[sid,'spin']) for sid in ids}
        for sid,r in spins.items():
            assert r['release']>=0 and r['plant'] and r['touch']<=2 and r['contact']<=2,(sid,r)
            assert r['sole']>-.0001 and r['shock']<.038 and r['knee']<.29,(sid,r)
        print('fresh spin, max ticks to contact',max(r['contact'] for r in spins.values()))
        assert not game.err,game.err

if __name__=='__main__':
    asyncio.run(main())
