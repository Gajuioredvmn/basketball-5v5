"""Exercise the released build using 60 Hz joystick and shoot inputs."""
from pathlib import Path
import asyncio
from play import G

PULL=r"""sid=>{
 const g=__g,T=g.THREE,dir=new T.Vector3,local=new T.Quaternion;
 let armError=0,brake=0,bias=0,old,plant=0,peak=0,lift=0,jitter=0,n=0,lengthError=0;
 const last=[null,null],velocity=[null,null];
 const result=drill(g,sid,'pull',p=>{
    const a=p.A.an,{c,D,P}=a.b,action=a.act;
    if(!P.every(Number.isFinite)||!D.every(Number.isFinite))throw Error('invalid joint');
    local.fromArray(D,12).multiply(new T.Quaternion().fromArray(c.Ai,12)).invert();
    for(let h=0;h<2;h++){
      const j=h?30:18;
      for(let i=j+3;i<=j+9;i+=3){
        dir.fromArray(P,i).sub(new T.Vector3().fromArray(P,i-3));
        const rest=Math.hypot(c.off[i],c.off[i+1],c.off[i+2]);
        if(i===j+3)lengthError=Math.max(lengthError,Math.abs(dir.length()-rest));
        else armError=Math.max(armError,Math.abs(dir.length()-(i===j+6?p.A.aA:p.A.aB)));
      }
      dir.fromArray(P,j+3).sub(new T.Vector3().fromArray(P,j)).applyQuaternion(local).normalize();
      if(last[h]){
        const v=dir.clone().sub(last[h]);
        if(velocity[h]){jitter+=v.distanceToSquared(velocity[h]);n++}
        velocity[h]=v;
      }
      last[h]=dir.clone();
      if(action?.pullUp && a.f<action.ev.off){
        brake=Math.max(brake,a.load?.brake||0);
        bias=Math.max(bias,Math.abs(.5-(a.load?.left??.5)));
        const i=h?63:51;
        if(old && a.feet[h].lock && P[i+1]-c.toeY<.018 && old[i+1]-c.toeY<.018){
          const d=Math.hypot(P[i]-old[i],P[i+2]-old[i+2]);
          plant++;peak=Math.max(peak,d);
        }
      }
      if(action?.pullUp && action.air && a.f>action.ev.off+6)
        lift=Math.max(lift,a.load?.brake||0);
    }
    old=P.slice();
 });
 return {clip:result.clip,release:result.release,brake,bias,plant,peak,lift,lengthError,jitter:Math.sqrt(jitter/n),armError};
}"""


# Insert a defender into the path for a single contact tick. Remove them
# afterwards to measure the runner's recovery without repeated collisions.
CONTACT=r"""([sid,stop])=>{
 const g=__g,t=+(sid>=100),team=g.roster[t],j=team.findIndex(v=>v.num===sid%100);
 const p=team[j],original=g.roster[0][2],q=g.roster[1][t&&j===2?0:2],I=g.inp;
 const dir=sid%2?1:-1;
 let peak=0,when=0,opposed=false,initial=0;
 let brake=0,plant=0,slip=0,old;
 try {
   g.roster[0][2]=p;team[j]=original;p.team=0;
   g.startPractice(false);
   Object.assign(I,{x:dir,z:0,mag:1,sprintHeld:false,b1:false,b1Up:false,b1Down:false,b4Down:false});
   g.setPos(p,-4*dir,0,dir*Math.PI/2);
   const a=p.A.an,b=q.A.an;
   for(let frame=-55;frame<=64;frame++){
     if(stop && frame===0)I.x=I.mag=0;
     if(!stop && frame===0){
       g.players.push(q);q.hidden=false;q.onCourt=true;
       g.setPos(q,p.pos.x+.56*dir,p.pos.z,-dir*Math.PI/2);
       q.scripted={x:q.pos.x,z:q.pos.z};
     }
     if(!stop && frame===1){
       g.players.pop();I.x=I.mag=0;
     }
     g.tick(1,1/60);
     if(!a.b.P.every(Number.isFinite))throw Error('non-finite contact pose');
     if(stop){
       const {P,c}=a.b;
       if(frame>=0){
         brake=Math.max(brake,a.load.brake);
         for(let h=0;h<2;h++){
           const i=h?63:51;
           if(a.load.brake>.05 && a.feet[h].lock && P[i+1]-c.toeY<.018 && old[i+1]-c.toeY<.018){
             plant++;
             slip=Math.max(slip,Math.hypot(P[i]-old[i],P[i+2]-old[i+2]));
           }
         }
       }
       old=P.slice();
       continue;
     }
     if(frame===0){
       opposed=a.hit?.vx*dir<0 && b.hit?.vx*dir>0;
       initial=a.hit?.x;
     }
     const impulse=-(a.hit?.x||0)*dir;
     if(impulse>peak){peak=impulse;when=frame}
   }
   return stop?{plant,slip,brake}:{opposed,initial,peak,when,settled:!a.hit};
 }finally{
   q.hidden=true;q.scripted=null;q.onCourt=false;
   g.roster[0][2]=original;team[j]=p;p.team=t;
 }
}"""

async def main():
    drills=Path(__file__).resolve().parents[1]/'tools/athletes/drills.js'
    async with G(port=8703,q='manual&fast&botinput&norender&seed=7',size=(580,320)) as game:
        await game.ev('()=>{'+drills.read_text()+';window.drill=drill}')
        ids=await game.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)')
        pulls={sid:await game.ev(PULL,sid) for sid in ids}
        hits={sid:await game.ev(CONTACT,[sid,False]) for sid in ids}
        stops={sid:await game.ev(CONTACT,[sid,True]) for sid in ids}
        errors=[]
        for sid,row in pulls.items():
            print(sid,*[round(v,6) if isinstance(v,float) else v for v in row.values()],hits[sid],stops[sid],flush=True)
            hit,stop=hits[sid],stops[sid]
            if stop['brake']<.1 or stop['plant']+row['plant']==0 or stop['slip']>.015:
                errors.append((sid,stop))
            # Clavicle lengths are invariant. The original rigs fit the
            # two arm chains to a shared IK length (within 3.71 mm).
            if not (row['release']>0 and row['brake']>.15 and row['bias']>.02 and row['lift']<.04
                    and row['lengthError']<.00001 and row['armError']<.004
                    and row['peak']<.002 and row['jitter']<.009):
                errors.append((sid,row))
            if not (hit['opposed'] and hit['initial']==0 and hit['peak']>.2 and 4<=hit['when']<=6 and hit['settled']):
                errors.append((sid,hit))
        assert len(pulls)==20 and not errors and not game.err,(errors,game.err)

if __name__=='__main__':
    asyncio.run(main())
