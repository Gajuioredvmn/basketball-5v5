import {BALL_R,G} from './const.js';
import {clamp,lerp,smooth} from './skel.js';

// Same four semi-implicit substeps per frame as a pass in stepBall. An
// ordinary pass can hit the floor once before the requested catch point.
export function receivePoint(out,p,v,t,dt){
  const h=dt*.25, u=v.y-.5*G*h;
  let travel=t,y=p.y+t*(u-.5*G*t);
  if(y<BALL_R && h>0){
    const hit=(1+Math.floor((u+Math.sqrt(u*u+2*G*Math.max(0,p.y-BALL_R)))/(G*h)))*h;
    const rise=Math.max(0,t-hit);
    y=BALL_R+rise*(-.76*(v.y-G*hit)-.5*G*(rise+h));
    travel-=.12*rise;
  }
  out.x=p.x+travel*v.x;out.z=p.z+travel*v.z;out.y=y;
  return out;
}

const target=()=>({x:0,y:0,z:0,w:0,hl:0,n:[0,0,0]});

// Start showing a target during the passer's gather. Keep the same two
// targets as the ball leaves the hands and approaches the receiver.
export function receiveHands(A,upper,s,c,ball,pass,dt){
  const pair=A.receivePair??=[target(),target()],P=A.body.P,k=A.k;
  const left=pass?pass.T-pass.t:Infinity;
  const age=pass?(pass.prep??0)+pass.t:ball.holder.actT;
  const ready=.78*smooth(.015,.20,age);
  const meet=smooth(.42,.12,left);
  const w=lerp(ready,1,meet),hl=lerp(.052,.014,meet);
  let x=P[upper]+s*.34*k,y=P[upper+1]-.12*k,z=P[upper+2]+c*.34*k;
  let lx=c,lz=-s,cup=.18;
  if(meet>0){
    const v=ball.vel;
    const B=receivePoint(pair.aim??={},ball.pos,v,Math.max(0,left-.012),dt);
    const l=Math.hypot(v.x,v.z)||1,fx=-v.x/l,fz=-v.z/l;
    // Across a cut the hands stay on their respective sides of the chest.
    // Project only part of the incoming yaw onto the shoulder line.
    const along=fx*s+fz*c,side=fx*c-fz*s;
    const yaw=meet*side*(.42+.32*along),sn=Math.sin(yaw),cs=Math.cos(yaw);
    lx=c*cs-s*sn;lz=-s*cs-c*sn;
    x+=meet*clamp(B.x+.022*fx-x,-.43,.43);
    z+=meet*clamp(B.z+.022*fz-z,-.43,.43);
    y=lerp(y,clamp(B.y,.68*k,2.16*k),meet);
    cup=lerp(cup,.10+.29*smooth(1.35,.88,y/k),meet);
  }
  const open=lerp(.16*k,BALL_R+.012,meet),front=lerp(.72,.18,meet);
  pair.low=pass?smooth(1.28,.97,y/k)*smooth(.39,.14,left):0;
  for(let h=0;h<2;h++){
    const g=h?-1:1,t=pair[h];
    const nx=-lz*front-g*lx,nz=lx*front-g*lz;
    const d=1/Math.sqrt(1+front*front+cup*cup);
    t.x=x+g*lx*open;t.y=y-BALL_R*cup;t.z=z+g*lz*open;
    t.w=w;t.hl=hl;t.meet=meet;t.n[0]=nx*d;t.n[1]=cup*d;t.n[2]=nz*d;
  }
  return pair;
}

// A fast outlet moves about half a metre per 30 Hz frame. Sweep relative
// ball/palm motion, preserving the receiver's travel after first contact.
export function meetPass(pass,actor,ball,dt){
  const r=BALL_R+.015,limit=BALL_R+.05;
  const prev=pass.palmPath??=new Float64Array(6);
  const palm=pass.probe??=new Float64Array(3);
  const continuous=pass.sampleAt!=null && Math.abs(pass.t-pass.sampleAt-dt)<.00001;
  pass.sampleAt=pass.t;
  let first=2,x=0,y=0,z=0,hand;
  for(let h=0;h<2;h++){
    actor.palm(h,palm);
    const j=h*3,X=ball.x-palm[0],Y=ball.y-palm[1],Z=ball.z-palm[2];
    const a=prev[j],b=prev[j+1],c=prev[j+2];
    prev[j]=X;prev[j+1]=Y;prev[j+2]=Z;
    const u=X-a,v=Y-b,w=Z-c,d=u*u+v*v+w*w;
    let f=1;
    if(continuous && d>1e-9){
      const t=-(a*u+b*v+c*w)/d;
      const ax=a+t*u,ay=b+t*v,az=c+t*w;
      const q=ax*ax+ay*ay+az*az;
      if(t>=0 && q<=limit*limit)f=clamp(t-Math.sqrt(Math.max(0,r*r-q)/d));
    }
    const dx=a+f*u,dy=b+f*v,dz=c+f*w;
    if(f<first && dx*dx+dy*dy+dz*dz<=limit*limit){
      first=f;hand=h;x=palm[0]+dx;y=palm[1]+dy;z=palm[2]+dz;
    }
  }
  if(first>1)return false;
  ball.x=x;ball.y=y;ball.z=z;
  // Only after a confirmed bounce catch, resolve the pad that intercepted
  // the pass. The palm sphere alone misses the extended fingertips.
  if(pass.bounced && dt>0 && actor.an?.receiveDrop>.045 && !actor.an.air && !actor.an.act && actor.body.c.build?.parts){
    const d=actor.handContact(hand,palm,null,ball);
    if(d>BALL_R+.002 && d<BALL_R+.052){
      // The swept palm has secured the pass, but a cupped hand can
      // leave a gap on that very frame. Seat the ball on the nearest
      // pad without extending the catch radius or changing a free pass.
      const k=Math.min(.026,1.52*dt,d-BALL_R-.001)/d;
      const a=x-k*palm[0],b=y-k*palm[1],c=z-k*palm[2];
      actor.palm(hand,palm);
      if(Math.hypot(a-palm[0],b-palm[1],c-palm[2])<=limit){
        ball.x=a;ball.y=b;ball.z=c;
      }
    }else if(d>0 && d<BALL_R-.002){
      const push=Math.min(.038,dt*3,BALL_R-.002-d)/d;
      const dx=x+palm[0]*push,dy=y+palm[1]*push,dz=z+palm[2]*push;
      actor.palm(hand,palm);
      const a=dx-palm[0],b=dy-palm[1],c=dz-palm[2];
      const g=Math.min(1,limit/(Math.hypot(a,b,c)||1));
      ball.x=palm[0]+a*g;ball.y=palm[1]+b*g;ball.z=palm[2]+c*g;
      if(actor.handContact(hand,palm,null,ball)<d){
        ball.x=x;ball.y=y;ball.z=z;
      }
    }
  }
  return true;
}
