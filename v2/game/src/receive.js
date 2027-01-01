import {depth,pushOut,LEGS_,TORSO_} from './shape.js';
import {BALL_R,G} from './const.js';
import {B,clamp,lerp,smooth,wrap} from './skel.js';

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

// A jumping defender can brush a lob with the tips before the palm
// arrives. Sweep the moving ball against each skinned pad in relative
// coordinates. Only sample the contesting player near the pass.
export function tipLob(guard,actor,pos,hand=-1,arm=-1){
  const history=guard.pads??=[];
  const radius=BALL_R+.0005;
  let first=2,mx=0,my=0,mz=0;
  for(let h=0;h<2;h++){
    if(hand!==-1 && h!==hand)continue;
    const xyz=actor.padPositions(h,h===arm);
    const track=guard.track && history[h]?.length===xyz.length;
    if(history[h]?.length!==xyz.length)history[h]=new Float32Array(xyz.length);
    const prev=history[h];
    for(let i=0;i<xyz.length;i+=3){
      const x=pos.x-xyz[i],y=pos.y-xyz[i+1],z=pos.z-xyz[i+2];
      const a=prev[i],b=prev[i+1],c=prev[i+2];
      prev[i]=x;prev[i+1]=y;prev[i+2]=z;
      // Backtrack to entry. At 30 Hz the far end of this sweep
      // can already be outside the opposite side of the ball.
      if(track){
        const u=x-a,v=y-b,w=z-c,d=u*u+v*v+w*w,k=-(a*u+b*v+c*w);
        if(k<=0 || d<1e-10)continue;
        const det=k*k-d*(a*a+b*b+c*c-radius*radius);
        if(det<0)continue;
        const t=Math.max(0,(k-Math.sqrt(det))/d);
        if(t<=1 && t<first){
          first=t;mx=u*(t-1);my=v*(t-1);mz=w*(t-1);
        }
      }else if(x*x+y*y+z*z<=radius*radius)first=1;
    }
  }
  guard.track=true;
  if(first>1)return false;
  pos.x+=mx;pos.y+=my;pos.z+=mz;
  // A wrist turning across the path can expose an adjacent fingertip.
  const n=guard.normal??=new Float32Array(3);
  for(let k=0;k<3;k++){
    let moved=false;
    for(let h=0;h<2;h++){
      const d=actor.handContact(h,n,null,pos,h===arm);
      if(d>=BALL_R || d<1e-6)continue;
      const s=(radius-d)/d;
      pos.x+=s*n[0];pos.y+=s*n[1];pos.z+=s*n[2];moved=true;
    }
    if(!moved)break;
  }
  return true;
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
  const sidePass=isSidePass(pass),look=pass?.kind==='lookaway';
  let blind=0,under=0,frontal=0,travel=.43,earlyCup=0;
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
    if(pass.bounced || look || pass.kind==='outlet'){
      pair.axisX=fz;pair.axisZ=-fx;pair.frontal=along;
    }
    const returning=pass.feet && (look || pass.kind==='passC');
    if((pass.bounce || returning) && along>.32 && left<.21 && left>0 && (returning || pair.take>.025)){
      // When a cutter turns across a bounce, the projected catch can
      // end up directly under the chest. Ease into the earlier meeting
      // point while turning, before both palms have passed the ball.
      const frontDepth=(B.x-P[upper])*s+(B.z-P[upper+2])*c;
      const earlier=smooth(.21,.1,left)*smooth(.32,.72,along)*(returning?1:smooth(.025,.052,pair.take))*
        smooth(returning?.34:.165,returning?.12:.012,frontDepth/k)*
        Math.min(.051,Math.max(0,(returning?.39:.29)*k-frontDepth)/(along*l));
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
      // A soft shovel can still roll into an open palm. Only get
      // underneath it early when the flight is outrunning the wrist.
      earlyCup=smooth(.14,.29,l*.04);
    }
    // On a short pass crossing the receiver's shoulder the chest target
    // can lie behind the wrist. Offer the hands earlier along that ray,
    // before the ball reaches the shirt or the near forearm.
    // In transition the receiver may run past the static lead point
    // while turning. Show the arms on the near side of the chest.
    const outlet=pass.kind==='outlet';
    // A quick chest return can cross the shoulder at the very
    // same angle as a shovel. Meet it before turning past the ball.
    // A disguised side delivery on a three-point cut also crosses
    // the receiver's near shoulder. Meet it in front of the shirt.
    const quick=pass.kind==='passC' && pass.T<=.32 || look;
    if(((sidePass || quick) && along<.5 || outlet) && left>lead && left<.29){
      const x=B.x-P[upper],z=B.z-P[upper+2],across=x*fz-z*fx;
      const alongReach=Math.sqrt(Math.max(0,.46*.46*k*k-across*across));
      // A sprint can end a full stride short of the predicted target.
      // Meet an outlet where that ray first enters the arm span. This
      // only changes where we reach, never the flight or catch radius.
      // While turning away, the near arm must get around the ribs
      // before the cross-body flight bounces off the jersey.
      const ahead=clamp(alongReach-x*fx-z*fz,0,outlet?1.45:.14+.16*blind*earlyCup)*smooth(.29,.105,left)*
        (outlet?1:smooth(.5,.05,along));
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
    if((pass.kind==='passC' || pass.kind==='lead' || sidePass || look) && !pass.bounce){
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
  // Show the near palm to the incoming bounce before trying to
  // cup it. The far hand is already facing the lane. Keep its support
  // underneath, and the reach targets and free flight unchanged.
  // A disguised pass can run across the back of the guide hand.
  // Unfold the forearms while there is still time to offer a palm.
  const offer=pass?.bounce ? close*clamp(pair.low) :
    look && meet ? smooth(.285,.135,left) : 0;
  const v=offer && ball.vel;
  const inv=offer ? 1/(Math.hypot(v.x,v.z)||1) : 0;
  const vx=offer ? v.x*inv : 0,vz=offer ? v.z*inv : 0;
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
    // The near hand under a pass coming from behind is tilted palm
    // up. Use the vertical component of its unit normal. The raw
    // slope can put the palm more than a ball radius underneath it.
    const drop=lerp(lift,lift*d,scoop*earlyCup);
    t.x=x+g*lx*pocket;t.y=y-BALL_R*drop;t.z=z+g*lz*pocket;
    t.x-=s*.068*scoop;t.z-=c*.068*scoop;
    t.flex=flex;
    t.w=w;t.hl=hl;t.meet=meet;t.n[0]=nx*d;t.n[1]=lift*d;t.n[2]=nz*d;
    if(offer){
      // A moving receiver can turn the shoulder past the incoming
      // lane. Open the catching pocket on that side while there is
      // time to move the forearm, so the back of the hand stays clear.
      if((pass.bounced || look) && pair.frontal>0){
        const q=pair.probe??=new Float32Array(3);
        A.palm(h,q);
        const span=g*((q[0]-pair.aim.x)*pair.axisX+(q[2]-pair.aim.z)*pair.axisZ);
        const open=offer*smooth(.08,.66,pair.frontal)*smooth(.093,-.053,span);
        let arc=.116*open;
        if(pass.bounced){
          // A cut across a low pass can leave the target on the wrong
          // side of the lane even at full opening. Let the elbow open
          // across the incoming path as the shoulders turn. Use the
          // projected pocket, not the last frame's lagging wrist.
          const reach=g*((t.x-pair.aim.x)*pair.axisX+(t.z-pair.aim.z)*pair.axisZ);
          const miss=smooth(.03,-.075,reach);
          arc+=miss*offer*smooth(.11,.46,pair.frontal)*clamp(BALL_R+.027-reach-arc,0,.355);
        }
        t.x+=g*arc*pair.axisX;
        t.z+=g*arc*pair.axisZ;
      }
      const show=offer*smooth(look?-.56:-.32,.46,vx*t.n[0]+vz*t.n[2]);
      if(show>0){
        const x=t.n[0]-show*1.56*vx,y=t.n[1]-show*.18,z=t.n[2]-show*1.56*vz;
        const scale=1/(Math.hypot(x,y,z)||1);
        t.n[0]=x*scale;t.n[1]=y*scale;t.n[2]=z*scale;
      }
    }
  }
  return pair;
}

// Open a running outlet receiver toward the incoming lane before
// slowing to a stop. Pick a shoulder once, even if the pass crosses the
// spine. The normal locomotion spring and planted feet execute the turn.
export function outletFacing(pass,velocity,facing){
  const lane=Math.atan2(-velocity.x,-velocity.z);
  const travel=wrap(facing-lane);
  if(pass.openSide==null){
    if(Math.abs(travel)<1.15)return lane;
    pass.openSide=Math.sign(travel);
  }
  const side=pass.openSide,left=pass.T-pass.t;
  const offset=lerp(.08,.66,smooth(.38,.78,left));
  const local=travel*side;
  return lane+side*(local< -Math.PI/2 ? offset : clamp(local,0,offset));
}

// A pass that slips between the forearms can hit the shirt. Resolve
// contact on each physics step, in the runner's frame of reference.
// The ball remains live. Only an actual palm intercept can secure it.
// An interception pocket may extend down to either bent knee.
const trapSurface=[LEGS_[0],LEGS_[4],...TORSO_];
export function deflectPass(pass,ball,p=pass.to){
  const a=p.A,b=ball.pos,v=ball.vel;
  if(!a?.S || b.y>2.8 || (b.x-p.pos.x)**2+(b.z-p.pos.z)**2>1.2)return;
  const q=pass.shirt??=new Float64Array(3);
  q[0]=b.x;q[1]=b.y;q[2]=b.z;
  // A defender leaning down for a bounce can meet it on the knee
  // ahead of either hand. Handle that before a possible interception.
  const parts=p!==pass.to && b.y<1.48 ? trapSurface : TORSO_;
  if(pushOut(a.S,a.body,q,BALL_R,parts)<.001)return;
  const x=q[0]-b.x,y=q[1]-b.y,z=q[2]-b.z;
  b.x=q[0];b.y=q[1];b.z=q[2];
  const u=v.x-p.vel.x,w=v.z-p.vel.z,d=x*x+y*y+z*z;
  const along=u*x+v.y*y+w*z;
  if(d<1e-10 || along>=0)return;
  // Cloth takes most of a chest-on impact. A glancing pass keeps
  // more of its tangential velocity and can escape to the sideline.
  // The man it was meant for is already giving with the pass: chest and
  // forearms soak it up and it drops at his feet instead of flying out.
  const own=p===pass.to;
  const normal=(own?1.12:1.24)*along/d,slide=clamp(.9+.045*along/Math.sqrt(d),.54,.9)*(own?.42:1);
  // Keep the incoming endpoint and velocity for the hand sweep. The
  // reflected flight only counts if neither hand arrived first.
  const stop={x:b.x,y:b.y,z:b.z,vx:v.x,vy:v.y,vz:v.z};
  v.x=p.vel.x+slide*(u-normal*x);
  v.y=slide*(v.y-normal*y);
  v.z=p.vel.z+slide*(w-normal*z);
  return stop;
}

// When a fast pass crosses the palms and shirt in one display frame,
// sweep only the incoming segment. Keep simulating the reflected ball
// for the rest of the frame so a real fumble doesn't hang in the air.
export function resolvePass(pass,ball,dt,stop){
  const hit=meetPass(pass,pass.to.A,stop||ball.pos,dt);
  if(stop){
    if(hit){
      ball.pos.copy(stop);
      ball.vel.set(stop.vx,stop.vy,stop.vz);
    }else{
      pass.deflected=true;
      // A bounce starts a new segment, never sweep across the corner.
      pass.sampleAt=null;
      // The miss above was evaluated at the shirt, before the last
      // substeps. The outgoing segment can still roll over a finger.
      // Give only the arms, leaving the free ball and its speed intact.
      const a=pass.to.A;
      if(a.yieldToBall && !a.an.air && !a.an.act && dt>0)
        for(let h=0;h<2;h++)a.yieldToBall(h,ball.pos,.25*dt);
    }
  }
  return hit;
}

// A fast outlet moves about half a metre per 30 Hz frame. Sweep relative
// ball/palm motion, preserving the receiver's travel after first contact.
export function meetPass(pass,actor,ball,dt){
  // The last stride of an outlet can fan the wrists wider than
  // the ball. Close the elbows as the palms straddle its flight,
  // before the ball has gone through the gap to the shirt.
  const pair=actor.receivePair;
  if(pair && (pass.bounced && pair.take>.042 || pass.kind==='outlet') && dt>0 &&
     pass.T-pass.t<.13 && actor.turnArm && !actor.an.air && !actor.an.act)
    narrowCatch(actor,pass.T-pass.t);
  if((pass.bounced || pass.kind==='lookaway') && dt>0 && actor.rollTrap &&
     actor.body.c.build?.parts && !actor.an.air && !actor.an.act){
    const x=ball.x,y=ball.y,z=ball.z;
    // On a no-look pass the first point of contact can be the
    // supporting thumb. Give that hand the same travel budget as a
    // bounce catch, measured from its last displayed position.
    const last=actor.brakeTrap && (pass.previousHands??=[new Float32Array(3),new Float32Array(3)]);
    const same=last && Math.abs(pass.t-pass.handAt-dt)<.00001;
    const hit=intercept(pass,actor,ball,dt);
    if(hit){
      // A glancing bounce can use both the offer and the clearance
      // correction at once. Enforce one reach budget over the handoff,
      // using the last displayed palms, including the trailing hand.
      if(same)for(let h=0;h<2;h++){
        const p=pass.probe,a=last[h];
        actor.palm(h,p);
        if((p[0]-a[0])**2+(p[1]-a[1])**2+(p[2]-a[2])**2>(11.4*dt)**2){
          actor.brakeTrap(ball,last,dt,true);
          break;
        }
      }
      // Braking the wrist to its remaining travel can fold a
      // fingertip back into the ball. Roll the held ball off that
      // finger before accepting the grip at its normal tolerance.
      if(seated(pass,actor,ball,pass.bounced?.008:.020))return true;
      actor.rollTrap(ball,dt,pass.bounced);
      if(seated(pass,actor,ball)){
        // On a rising bounce one hand can already be cradling the ball
        // while the far fingertips are still sweeping through its side.
        // Give at that elbow only. Don't drag the ball or delay the catch.
        if(pass.bounced && same && actor.yieldToBall)for(let h=0;h<2;h++){
          const p=pass.probe;
          if(actor.handContact(h,p,null,ball)>=BALL_R-.008)continue;
          actor.palm(h,p);
          const a=ball.x-p[0],b=ball.y-p[1],c=ball.z-p[2];
          if(a*a+b*b+c*c>(BALL_R+.05001)**2)actor.yieldToBall(h,ball,dt,last[h]);
        }
        return true;
      }
      // A rising pass or a blind-side delivery can reach the fingers
      // before the palm can close. Let it brush the hand and continue
      // on its own flight until there is room for a real grip.
      ball.x=x;ball.y=y;ball.z=z;
      actor.seatPass(ball,dt,'brush');
      actor.pendingGive=false;
    }
    if(!last && !hit)return false;
    pass.handAt=pass.t;
    for(let h=0;h<2;h++){
      const p=last?last[h]:pass.probe,path=pass.palmPath,j=h*3;
      if(!pass.bounced && pass.T-pass.t<.15)actor.yieldToBall?.(h,ball,dt,same?p:null);
      actor.palm(h,p);
      path[j]=x-p[0];path[j+1]=y-p[1];path[j+2]=z-p[2];
    }
    // A crossing pass can glance off the back of the first hand and
    // land in the other palm within the same frame. Check the original
    // incoming endpoint before declaring a shirt deflection.
    if(!pass.bounced && same && pass.T-pass.t<.08 && seated(pass,actor,ball)){
      actor.pendingGive=true;
      return true;
    }
    return false;
  }
  if(pass.kind==='outlet' && dt>0 && actor.handContact && actor.body.c.build?.parts){
    const x=ball.x,y=ball.y,z=ball.z;
    if(!intercept(pass,actor,ball,dt))return false;
    // An opening hand can still be a few centimetres short when the
    // swept palm first enters the pocket. Do not stop a long pass until
    // a pad on that hand has made contact. Resume from the actual ball
    // and re-sample the displayed wrists, not the trial contact point.
    if(seated(pass,actor,ball))return true;
    ball.x=x;ball.y=y;ball.z=z;
    actor.pendingGive=false;
    const path=pass.palmPath,p=pass.probe;
    for(let h=0;h<2;h++){
      if(actor.handContact(h,p,null,ball)<BALL_R-.006)actor.seatPass?.(ball,dt,'brush',h);
      actor.palm(h,p);
      path[3*h]=x-p[0];path[3*h+1]=y-p[1];path[3*h+2]=z-p[2];
    }
    return false;
  }
  const quick=pass.kind==='passC' && pass.T<=.32;
  if(!(isSidePass(pass) || quick) || !actor.brakeTrap || !(dt>0) || !actor.body.c.build?.parts)
    return intercept(pass,actor,ball,dt);
  const last=pass.previousHands??=[new Float32Array(3),new Float32Array(3)];
  const continuous=pass.sampleAt!=null && Math.abs(pass.t-pass.sampleAt-dt)<.00001;
  const x=ball.x,y=ball.y,z=ball.z;
  // A shirt deflection restarts the flight sweep. The wrist still
  // has to come from its last displayed position.
  const haveHands=continuous || quick && pass.handAt!=null && Math.abs(pass.t-pass.handAt-dt)<.00001;
  pass.handAt=pass.t;
  let hit=intercept(pass,actor,ball,dt);
  if(hit && haveHands){
    actor.brakeTrap(ball,last,dt);
    // A glancing shovel pass can cross the fingertips *before* the
    // palm reaches it. Braking a long reach can leave the palm outside
    // the catch radius again. A brush is not yet possession. Continue
    // the same live pass and sweep from the displayed hands next tick.
    if(actor.seatPass && actor.handContact && !seated(pass,actor,ball)){
      ball.x=x;ball.y=y;ball.z=z;
      actor.seatPass(ball,dt,'brush');
      actor.pendingGive=false;
      hit=false;
    }
  }
  if(!hit){
    const path=pass.palmPath;
    for(let h=0;h<2;h++){
      // A shirt bounce starts a new sweep, but the fingers still
      // yield to the outgoing ball. After a deep brush the raw
      // reach can also undo the last displayed elbow correction.
      const j=3*h,q=last[h];
      if(pass.T-pass.t<.15 && !actor.an.air && !actor.an.act)
        actor.yieldToBall?.(h,ball,dt,haveHands?q:null);
      actor.palm(h,q);
      path[j]=ball.x-q[0];path[j+1]=ball.y-q[1];path[j+2]=ball.z-q[2];
    }
  }
  return hit;
}
// A fingertip can be on the leather with the palm still outside the
// pocket. Check both on the same hand after braking.
// A short return can hit the shirt just outside either hand's
// sweep. The pocket is only a candidate. Finish the wrap with the
// closer hand or leave the free ball in play at the same position.
export function trapPass(pass,actor,ball,dt){
  if(!actor.handContact || !actor.body.c.build?.parts)return true;
  const p=pass.probe??=new Float32Array(3);
  if(seated(pass,actor,ball))return true;
  if(!actor.seatPass || actor.an.air || actor.an.act || !(dt>0))return false;
  const l=actor.handContact(0,p,null,ball),r=actor.handContact(1,p,null,ball);
  const h=+(r<l);
  actor.seatPass(ball,dt,'loose',h);
  if(actor.handContact(h^1,p,null,ball)<BALL_R-.012)
    actor.seatPass(ball,dt,'brush',h^1);
  if(seated(pass,actor,ball))return true;
  actor.pendingGive=false;
  return false;
}

function seated(pass,actor,ball,sink=.020){
  const p=pass.probe;
  let held=false;
  for(let h=0;h<2;h++){
    const gap=actor.handContact(h,p,null,ball)-BALL_R;
    if(gap< -sink)return false;
    actor.palm(h,p);
    const a=ball.x-p[0],b=ball.y-p[1],c=ball.z-p[2];
    if(a*a+b*b+c*c<=(BALL_R+.05001)**2 && gap<=.012 &&
       (!pass.bounced && pass.kind!=='lookaway' || !actor.facesPass || actor.facesPass(h,a,b,c)))held=true;
  }
  return held;
}
// On a low, head-on bounce the knees can spread both forearms even
// after the grip targets have closed. Turn the shoulders in together
// while there is still time, preserving elbow and wrist angles. Only
// the subsequent sweep may award possession. Never shift the pass.
function narrowCatch(actor,left){
  const pair=actor.receivePair,{axisX,axisZ,aim}=pair;
  if(!(pair.frontal>.52) || !aim)return;
  const {P}=actor.body,probe=pair.probe??=new Float32Array(3);
  actor.palm(0,probe);
  const x=probe[0],z=probe[2];
  const a=(x-aim.x)*axisX+(z-aim.z)*axisZ;
  actor.palm(1,probe);
  const b=(probe[0]-aim.x)*axisX+(probe[2]-aim.z)*axisZ;
  if(a*b>=0)return;
  const open=Math.min(Math.abs(a),Math.abs(b));
  if(open<.146)return;
  const u=smooth(.13,.038,left)*smooth(.146,.188,open)*smooth(.52,.82,pair.frontal);
  let moved=false;
  for(let h=0;h<2;h++){
    const j=3*(h?B.RArm:B.LArm);
    const reach=((h?probe[2]:z)-P[j+2])*axisX-((h?probe[0]:x)-P[j])*axisZ;
    if(reach<.205)continue;
    const d=h?b:a;
    const arc=-Math.sign(d)*Math.min(.22,(Math.abs(d)-.137)/reach)*u;
    if(Math.abs(arc)<.001)continue;
    actor.turnArm(h,0,arc,0);
    moved=true;
  }
  if(moved)actor.body.skin();
}
function intercept(pass,actor,ball,dt){
  const r=BALL_R+.015,limit=BALL_R+.05;
  const prev=pass.palmPath??=new Float64Array(6);
  const palm=pass.probe??=new Float64Array(3);
  const continuous=pass.sampleAt!=null && Math.abs(pass.t-pass.sampleAt-dt)<.00001;
  pass.sampleAt=pass.t;
  // A long outlet can cross the same pocket between two samples.
  // A lead to someone running away from us can cross the near
  // shoulder between ticks like a long outlet. Let the receiver
  // reach along that segment; require the same pad AND palm contact.
  const v=pass.to?.vel;
  const running=pass.kind==='lead' && v && v.x*v.x+v.z*v.z>1.7**2;
  const sweep=isSidePass(pass) || pass.kind==='outlet' || pass.stride || pass.kind==='lookaway' || running;
  let closest=.25**2,sideHand=-1,cx,cy,cz;
  let graze=false,skim=0,first=2,x=0,y=0,z=0,hand,rx,ry,rz;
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
      // A cut across a chest pass can touch the pads and miss the
      // palm by millimetres. Offer the near hand only at closest
      // approach or one sample before it, never during a normal catch.
      if(t>0 && t<=2 && q>limit*limit && q<.20**2 &&
         (pass.kind==='passC' || pass.kind==='lead'))graze=true;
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
  if(first>1 && dt>0 && continuous && pass.T-pass.t<.12 &&
     actor.seatPass && !actor.an.air && !actor.an.act && actor.body.c.build?.parts){
    const a=prev[0]**2+prev[1]**2+prev[2]**2,b=prev[3]**2+prev[4]**2+prev[5]**2;
    // At 30 Hz an outlet travels past the chest in one tick.
    // Allow the arm to use its full extension budget on that tick.
    // The palm radius and the required surface contact do not change.
    const reach=Math.min(pass.kind==='outlet'?.11:.087,7.7*dt);
    if((sweep || pass.bounced || graze) && Math.min(a,b)<(limit+reach)**2 &&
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
    // Extended fingers can brush even a straight chest pass before
    // the palm is close enough. Let them yield without counting a
    // catch, widening its radius, or steering the live ball.
    if(Math.min(a,b)<.285**2){
      if(sweep || pass.bounced)actor.seatPass(ball,dt,'brush');
      else if(actor.handContact){
        // Only the overlapping hand yields. A missed offer or a
        // trajectory passing just outside the fingers is left alone.
        for(let h=0;h<2;h++){
          if((h?b:a)<.285**2 && actor.handContact(h,palm,null,ball)<BALL_R-.006)
            actor.seatPass(ball,dt,'brush',h);
        }
      }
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
    // Even a chest pass can catch a thumb on a quick return.
    // Check both hands after the catch has stopped the ball. A
    // closing guide can still be folding as the first palm settles.
    if(actor.cradlePass)for(let h=0;h<2;h++){
      if(actor.handContact(h,palm,null,ball)>=BALL_R-.012)continue;
      actor.cradlePass(h,ball,dt,x,y,z);
      // The bend can expose a different finger. Use a small fraction
      // of the step for that residual, without moving the ball again.
      if(actor.handContact(h,palm,null,ball)<BALL_R-.012)
        actor.seatPass(ball,.25*dt,'impact',h);
    }
  }
  return true;
}
