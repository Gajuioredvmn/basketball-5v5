import {depth,LEGS_,TORSO_} from './shape.js';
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

const isSidePass=pass=>pass && (pass.kind==='shovel' || pass.kind==='behind');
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
  const sidePass=isSidePass(pass);
  let blind=0,under=0,frontal=0,travel=.43;
  let lx=c,lz=-s,cup=.18,cut=0;
  if(meet>0){
    const v=ball.vel;
    // Leave at most half a sample for a rising bounce. A fixed lead
    // at high refresh rates puts the pocket behind the ball on a turn.
    const lead=pass.bounce ? Math.min(.007,.5*dt) : .012;
    let at=Math.max(0,left-lead);
    const B=receivePoint(pair.aim??={},ball.pos,v,at,dt);
    const l=Math.hypot(v.x,v.z)||1,fx=-v.x/l,fz=-v.z/l;
    // Across a cut the hands stay on their respective sides of the chest.
    const along=fx*s+fz*c,side=fx*c-fz*s;
    if(pass.bounce && along>.32 && left<.21 && left>0 && pair.take>.025){
      // When a cutter turns across a bounce, the projected catch can
      // end up directly under the chest. Ease into the earlier meeting
      // point while turning, before both palms have passed the ball.
      const frontDepth=(B.x-P[upper])*s+(B.z-P[upper+2])*c;
      const earlier=smooth(.21,.1,left)*smooth(.32,.72,along)*smooth(.025,.052,pair.take)*
        smooth(.165,.012,frontDepth/k)*Math.min(.051,Math.max(0,.29*k-frontDepth)/(along*l));
      if(earlier>0){
        at=Math.max(0,at-earlier);
        receivePoint(B,ball.pos,v,at,dt);
      }
    }
    // A rising pass aimed through a planted thigh would be ejected
    // from the leg on the first held frame. Show the palms sooner on
    // the same trajectory while the receiver is still reaching for it.
    if(pass.bounced && left>lead && left<.18 && A.S && along>.15){
      const overlap=depth(A.S,A.body,B.x,B.y,B.z,BALL_R+.015,LEGS_);
      if(overlap>.004){
        const ahead=Math.min(.024,overlap/l)*smooth(.18,.08,left);
        receivePoint(B,ball.pos,v,Math.max(0,at-ahead),dt);
      }
    }
    if(sidePass){
      under=smooth(.15,-.48,along)*smooth(.24,.09,left)*clamp(side/.15,-1,1);
      frontal=smooth(.35,.88,along);
      blind=smooth(-.74,-.855,along)*smooth(.215,.095,left);
    }
    // On a short pass crossing the receiver's shoulder the chest target
    // can lie behind the wrist. Offer the hands earlier along that ray,
    // before the ball reaches the shirt or the near forearm.
    if(sidePass && left>lead && left<.29 && along<.5){
      const x=B.x-P[upper],z=B.z-P[upper+2],across=x*fz-z*fx;
      const alongReach=Math.sqrt(Math.max(0,.46*.46*k*k-across*across));
      const ahead=clamp(alongReach-x*fx-z*fz,0,.14)*smooth(.29,.105,left)*smooth(.5,.05,along);
      at=Math.max(0,at-ahead/l);
      if(ahead>0)receivePoint(B,ball.pos,v,at,dt);
      // A catch inside the ribs would be ejected on the next frame.
      // Bring the meeting point back along the flight while still reaching.
      if(A.S && at>0){
        const overlap=depth(A.S,A.body,B.x,B.y,B.z,BALL_R+.035,TORSO_);
        if(overlap>0){
          // The endpoint has already advanced by a simulation tick.
          const early=Math.min(.20,overlap*1.32,Math.max(0,.29-l*dt))*smooth(.26,.09,left);
          travel+=early;
          receivePoint(B,ball.pos,v,Math.max(0,at-early/l),dt);
        }
      }
    }
    // When the pass arrives across the chest, the nearer hand would
    // otherwise cut through the flight path before the far palm can
    // brake the ball. Start turning that palm up as the arms unfold.
    if((pass.kind==='passC' || pass.kind==='lead' || sidePass) && !pass.bounce){
      cut=smooth(.22,.075,left)*smooth(.35,.88,Math.abs(side))*Math.sign(side)*
        (sidePass || pass.kind==='lead' ? .65 : .43);
    }
    // Project only part of the incoming yaw onto the shoulder line.
    const yaw=meet*side*(.42+.32*along),sn=Math.sin(yaw),cs=Math.cos(yaw);
    lx=c*cs-s*sn;lz=-s*cs-c*sn;
    x+=meet*clamp(B.x+.022*fx-x,-travel,travel);
    z+=meet*clamp(B.z+.022*fz-z,-travel,travel);
    y=lerp(y,clamp(B.y,.68*k,2.16*k),meet);
    cup=lerp(cup,.10+.29*smooth(1.35,.88,y/k),meet);
  }
  // The wrist limits and thigh clearance can fan the hands out on a
  // low pickup. Use the previous solved pose to close the forearms
  // before the ball arrives. Never widen the swept catch radius.
  const close=(pass?.bounce || sidePass) && A.body.c?.build?.parts ? smooth(.23,.078,left) : 0;
  const open=lerp(.16*k,BALL_R+.012,meet),front=lerp(.72,.18,meet);
  let pocket=open,flex=0;
  if(close){
    const q=pair.probe??=new Float32Array(3);
    A.palm(0,q);
    const a=q[0]*lx+q[2]*lz;
    A.palm(1,q);
    const spread=(a-q[0]*lx-q[2]*lz)*.5;
    const prev=pair.take||0;
    const target=clamp(prev+.72*(spread-open),0,.054);
    pair.take=lerp(prev,target,1-Math.exp(-dt*36));
    pocket-=close*pair.take*(sidePass?frontal:1);
    if(!sidePass)flex=close*smooth(.035,.054,pair.take);
  }else pair.take=0;
  pair.low=pass?smooth(1.28,.97,y/k)*smooth(.39,.14,left):0;
  // Bring the shoulder within reach on knee-high bounces. The leg
  // solver keeps the feet planted and still enforces its hip floor.
  if(close && !sidePass)pair.low*=1+.3*close*smooth(1.04,.86,y/k);
  // On a low pass from behind the shoulder the wrist would arrive
  // first. Open underneath; a frontal catch needs no extra drop.
  const support=under ? .48+.58*smooth(.16,.31,(P[upper+1]-y)/k) : 0;
  for(let h=0;h<2;h++){
    const g=h?-1:1,t=pair[h];
    const nx=-lz*front-g*lx,nz=lx*front-g*lz;
    // A cutter reaches further underneath a lead pass. Match the palm
    // height to its tilt, leaving the supporting hand at chest level.
    // A low pass from behind the shoulder needs the near palm
    // earlier and more upright, before the wrist crosses its path.
    const scoop=blind*smooth(.75,1,support)*clamp(4*g*under,0,1);
    const lift=cup+Math.max(0,g*cut)+support*Math.max(0,g*under)-.35*scoop;
    const d=1/Math.sqrt(1+front*front+lift*lift);
    t.x=x+g*lx*pocket;t.y=y-BALL_R*lift;t.z=z+g*lz*pocket;
    t.x-=s*.068*scoop;t.z-=c*.068*scoop;
    t.flex=flex;
    t.w=w;t.hl=hl;t.meet=meet;t.n[0]=nx*d;t.n[1]=lift*d;t.n[2]=nz*d;
  }
  return pair;
}

// A fast outlet moves about half a metre per 30 Hz frame. Sweep relative
// ball/palm motion, preserving the receiver's travel after first contact.
export function meetPass(pass,actor,ball,dt){
  if(!isSidePass(pass) || !actor.brakeTrap || !(dt>0) || !actor.body.c.build?.parts)
    return intercept(pass,actor,ball,dt);
  const last=pass.previousHands??=[new Float32Array(3),new Float32Array(3)];
  const continuous=pass.sampleAt!=null && Math.abs(pass.t-pass.sampleAt-dt)<.00001;
  const hit=intercept(pass,actor,ball,dt);
  if(!hit)for(let h=0;h<2;h++)actor.palm(h,last[h]);
  else if(continuous)actor.brakeTrap(ball,last,dt);
  return hit;
}
function intercept(pass,actor,ball,dt){
  const r=BALL_R+.015,limit=BALL_R+.05;
  const prev=pass.palmPath??=new Float64Array(6);
  const palm=pass.probe??=new Float64Array(3);
  const continuous=pass.sampleAt!=null && Math.abs(pass.t-pass.sampleAt-dt)<.00001;
  pass.sampleAt=pass.t;
  // A long outlet can cross the same pocket between two samples.
  const sweep=isSidePass(pass) || pass.kind==='outlet';
  let closest=.25**2,sideHand=-1,cx,cy,cz;
  let skim=0,first=2,x=0,y=0,z=0,hand,rx,ry,rz;
  for(let h=0;h<2;h++){
    actor.palm(h,palm);
    const j=h*3,X=ball.x-palm[0],Y=ball.y-palm[1],Z=ball.z-palm[2];
    const a=prev[j],b=prev[j+1],c=prev[j+2];
    prev[j]=X;prev[j+1]=Y;prev[j+2]=Z;
    const u=X-a,v=Y-b,w=Z-c,d=u*u+v*v+w*w;
    let f=1;
    if(continuous && d>1e-9){
      if(pass.bounced && X*u+Y*v+Z*w>=0)skim|=1<<h;
      const t=-(a*u+b*v+c*w)/d;
      const ax=a+t*u,ay=b+t*v,az=c+t*w;
      const q=ax*ax+ay*ay+az*az;
      if(t>0 && t<1 && q<closest && sweep){
        closest=q;sideHand=h;
        cx=palm[0]+ax;cy=palm[1]+ay;cz=palm[2]+az;
      }
      if(t>=0 && q<=limit*limit)f=clamp(t-Math.sqrt(Math.max(0,r*r-q)/d));
    }
    const dx=a+f*u,dy=b+f*v,dz=c+f*w;
    if(f<first && dx*dx+dy*dy+dz*dz<=limit*limit){
      first=f;hand=h;x=palm[0]+dx;y=palm[1]+dy;z=palm[2]+dz;
      rx=-f*u;ry=-f*v;rz=-f*w;
    }
  }
  // On a cut the low arm can trail its target after both elbows have
  // reached their inward limit. When the pass starts to skim away, turn
  // the near arm into it. Only count a catch inside the usual radius.
  if(first>1 && skim && dt>0 && actor.receivePair?.take>.048 &&
     pass.T-pass.t<.035 && !actor.an.air && !actor.an.act && actor.body.c.build?.parts){
    const a=prev[0]**2+prev[1]**2+prev[2]**2,b=prev[3]**2+prev[4]**2+prev[5]**2;
    const h=b<a?1:0;
    if(Math.min(a,b)<.22**2 && (skim & (1<<h))){
      const d=actor.handContact(h,palm,null,ball);
      if(actor.cupCatch(h,ball,dt,d,palm[0],palm[1],palm[2],limit,.085,.115,8)){
        actor.body.skin();
        first=1;hand=h;x=ball.x;y=ball.y;z=ball.z;
      }
    }
  }
  // A low bounce or a short cross-body pass can meet the pads while the
  // centre of the palm is still outside. Close the arm to a legal catch
  // only if it can make physical contact without moving the live ball.
  if(first>1 && dt>0 && continuous && (sweep || pass.bounced) &&
     pass.T-pass.t<.12 && actor.seatPass && !actor.an.air && !actor.an.act && actor.body.c.build?.parts){
    const a=prev[0]**2+prev[1]**2+prev[2]**2,b=prev[3]**2+prev[4]**2+prev[5]**2;
    // At 30 Hz an outlet travels past the chest in one tick.
    // Allow the arm to use its full extension budget on that tick.
    // The palm radius and the required surface contact do not change.
    const reach=Math.min(pass.kind==='outlet'?.11:.087,7.7*dt);
    if(Math.min(a,b)<(limit+reach)**2 &&
       actor.seatPass(ball,dt,'offer',b<a?1:0)){
      actor.seatPass(ball,dt,'brush',b<a?0:1);
      return true;
    }
    // If both sampled endpoints missed on a cut, the receiving palm
    // can still meet the same relative sweep in between. Only commit
    // a position on the pass when the solved hand actually closes.
    if(sideHand>=0){
      const touch=pass.touch??={};
      touch.x=cx;touch.y=cy;touch.z=cz;
      if(actor.seatPass(touch,dt,'offer',sideHand)){
        ball.x=cx;ball.y=cy;ball.z=cz;
        actor.seatPass(ball,dt,'brush',sideHand^1);
        return true;
      }
    }
    // The wrist can already graze the ball before the palm is within
    // reach. Clear that contact without taking or moving a free ball,
    // then sweep from the position actually displayed on this frame.
    if(Math.min(a,b)<.285**2){
      actor.seatPass(ball,dt,'brush');
      for(let h=0;h<2;h++){
        actor.palm(h,palm);
        const j=h*3;
        prev[j]=ball.x-palm[0];prev[j+1]=ball.y-palm[1];prev[j+2]=ball.z-palm[2];
      }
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
      const u=palm[0],v=palm[1],w=palm[2];
      const a=x-k*u,b=y-k*v,c=z-k*w;
      actor.palm(hand,palm);
      if(Math.hypot(a-palm[0],b-palm[1],c-palm[2])<=limit){
        ball.x=a;ball.y=b;ball.z=c;
        // If the pad is still short after the bounded settle, let the
        // receiving arm give. Never draw a free pass into the catch.
        const m=1-k,gap=d*m;
        if(gap>BALL_R+.003 && actor.cupCatch &&
           actor.handContact(hand^1,palm,null,ball)>gap &&
           actor.cupCatch(hand,ball,dt,gap,u*m,v*m,w*m,limit))actor.body.skin();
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
      if(d<BALL_R-.014){
        if(actor.clearLayupHand?.(hand,palm,ball,null,dt))actor.body.skin();
        actor.cradlePass?.(hand,ball,dt,x,y,z);
      }
    }
  }else if(!pass.bounce && !pass.bounced && dt>0 && actor.clearCatch &&
           !actor.an.air && !actor.an.act && actor.body.c.build?.parts){
    // Fingers can meet a high pass before the palm sphere. For an
    // already secured ball, move the contact time back along this
    // sample only. Do not move through the other hand or widen the
    // catch radius, even on a lateral cut.
    if(continuous && actor.handContact){
      const d=actor.handContact(hand,palm,null,ball);
      if(d<BALL_R-.009 && rx*palm[0]+ry*palm[1]+rz*palm[2]>0){
        actor.palm(hand,palm);
        const room=limit-Math.hypot(x-palm[0],y-palm[1],z-palm[2]);
        const travel=Math.hypot(rx,ry,rz);
        const step=Math.min(room-.0001,travel,BALL_R-d-.001,3*dt);
        if(step>.001 && actor.handContact(hand^1,palm,null,ball)>=BALL_R+step){
          const t=step/travel;
          ball.x+=rx*t;ball.y+=ry*t;ball.z+=rz*t;
          if(actor.handContact(hand,palm,null,ball)<=d){
            ball.x=x;ball.y=y;ball.z=z;
          }
        }
      }
    }
    actor.clearCatch(ball,dt);
  }
  if(dt>0 && actor.seatPass && !actor.an.air && !actor.an.act && actor.body.c.build?.parts){
    actor.seatPass(ball,dt);
    if((isSidePass(pass) || pass.bounced) && actor.cradlePass && actor.handContact(hand,palm,null,ball)<BALL_R-.012){
      actor.cradlePass(hand,ball,dt,x,y,z);
      // The bend can expose a different finger. Use a small fraction
      // of the step for that residual, without moving the ball again.
      if(actor.handContact(hand,palm,null,ball)<BALL_R-.012)
        actor.seatPass(ball,.25*dt,'impact',hand);
    }
  }
  return true;
}
