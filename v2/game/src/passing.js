// Passes selected at button-down, independent of how long the gather takes.
// Lane estimates include both moving defenders and their extended hands.
export function readLane(p,to,defenders){
  const x=p.pos.x,z=p.pos.z,dx=to.pos.x-x,dz=to.pos.z-z;
  const d=Math.hypot(dx,dz)||.01,ux=dx/d,uz=dz/d;
  let cover=0,high=0,low=0,guards=0,shade=0,screened=false;
  const sn=Math.sin(p.facing),cs=Math.cos(p.facing);
  // Read the receiver at the end of the hip sweep, in the passer's
  // coordinates. A hard cut can cross the back or clear the shoulder
  // between the button press and the actual release.
  const lateral=dx*cs-dz*sn,front=dx*sn+dz*cs;
  const depth=front+.37*(to.vel.x*sn+to.vel.z*cs);
  const wing=Math.sign(lateral)*(lateral+.37*(to.vel.x*cs-to.vel.z*sn));
  const backCut=to.cutting>0 && depth>=-.62 && depth<.88 && wing>2.3;
  let rear=front<-.7 && wing>1.18 && (depth<-.62 || backCut);
  let pressure=false,highGuard=null;
  for(const q of defenders){
    if(!q.A || q.fallen || q.action==='dive')continue;
    // The defender stopping a drive can be outside the passing lane.
    // Read the front of the ballhandler before discarding off-line bodies.
    const rx=q.pos.x-x,rz=q.pos.z-z,ahead=rx*sn+rz*cs;
    if(ahead>.18 && ahead<1.6 && Math.abs(rx*cs-rz*sn)<.78)pressure=true;
    if(rear && (dx-rx+.37*(to.vel.x-q.vel.x))**2+(dz-rz+.37*(to.vel.z-q.vel.z))**2<.94**2)rear=false;
    const t=(rx*ux+rz*uz)/d;
    if(t<.06 || t>.94)continue;
    const lead=Math.min(.36,d*t/12);
    const side=(q.pos.x+q.vel.x*lead-x)*uz-(q.pos.z+q.vel.z*lead-z)*ux;
    cover=Math.max(cover,1-Math.abs(side)/1.03);
    // An outside wrap can clear one defender shading the inside shoulder.
    // Count other bodies down the lane even if their hands are tucked in.
    if(Math.abs(side)<1.03){
      guards++;
      // A close chest in the throwing lane calls for a high outside arc.
      // A defender further down the line leaves room for a normal pass.
      if(t*d<2.18 && t<.51 && Math.abs(side)<.5)screened=true;
      if(t<.5 && t*d<1.9)shade=side;
      if(t>.24 && t<.82 && Math.abs(side)<.75)
        highGuard={q,sign:side<0?1:-1};
    }
    const P=q.A.body.P;
    for(const hand of [27,39]){
      const u=P[hand]-x,v=P[hand+2]-z,along=(u*ux+v*uz)/d;
      if(along<.04 || along>.95)continue;
      const intercept=1-Math.abs(u*uz-v*ux)/.82;
      if(P[hand+1]>1.37*q.scale)high=Math.max(high,intercept);
      else low=Math.max(low,intercept);
    }
  }
  const turn=Math.atan2(lateral,front);
  return {d,turn,cover,high,low,screened,guards,pressure,rear,depth,backCut,
    bounceLane:guards===1 && high>.35 ? highGuard : null,
    across:z*to.pos.z<0 && Math.abs(dz)>6.85,run:Math.hypot(to.vel.x,to.vel.z),
    along:to.vel.x*ux+to.vel.z*uz,approach:p.vel.x*ux+p.vel.z*uz,cut:to.cutting>0,shade:guards===1?shade:0};
}
// The inbounder stays outside the line. A late turn towards a cutter
// must never select an off-the-dribble delivery or a handoff.
function inboundStyle({d,cover,low,high}){
  if(d>7.6)return 'passO';
  if(d>2.5 && high>.42 && low<.28)return 'passB';
  if(d>2.5 && (cover>.32 || low>.42))return 'passO';
  return 'passC';
}
export function passStyle(lane,post,handoff,live=null,recentBehind=false){
  if(!live)return inboundStyle(lane);
  const {d,turn,cover,high,low,run}=lane,side=Math.abs(turn);
  if(handoff)return 'passH';
  if(d>11)return 'outlet';
  // Read the short window first, then the help side and the nearest defender.
  if(d>7.25 && lane.across && (lane.guards>=2 || cover>.38 && high>.3))return 'skip';
  const across=side>.42 && side<2.26;
  if(lane.screened && lane.guards===1 && d>3.15 && d<9.1 && (post || across) &&
     (high<.48 || low>.32))return 'hook';
  if(!post){
    if(d>2.3 && d<6.7 && side<1.55 && lane.cut && run>1.6 &&
       high>.34 && low<.24 && cover>.2)return 'pocket';
    if(d>=1.55 && d<3.12 && side>.24 && side<1.64 &&
       cover<.16 && high<.28 && low<.25)return 'shovel';
    if(live.A?.receiveT>.075 && !live.drib && d>2.2 && d<5.8 &&
       side<.95 && cover<.18 && high<.25 && low<.25)return 'touch';
    const speed=Math.hypot(live.vel.x,live.vel.z);
    if(speed>=1.5)return movingPass(lane,live,speed,recentBehind);
  }
  if(d>3.1 && (cover>.48 || low>.66) && high<.4 && low>.24)return 'high';
  if(d>2 && d<8.6 && (high>.45 || cover>.2))return 'passB';
  if(post || d>8.8)return 'passO';
  if(d<7.6 && side>.88 && side<1.6 && cover<.17)return 'lookaway';
  if(run>2.2 && d>3)return 'lead';
  return 'passC';
}

function movingPass({d,turn,cover,high,low,run,along,approach,cut,shade,pressure,rear,depth},p,speed,recentBehind){
  const angle=Math.abs(turn),left=turn>0,heldLeft=p.A.hand===0;
  const outside=!p.drib || left===heldLeft;
  // A runner coming back to the ball needs a quick, short delivery.
  const running=run>2.2 && along>-.55*run;
  const clear=cover<.17 && high<.28 && low<.28;
  const inside=left?-shade:shade;
  if(d>2.3 && d<7 && angle>.35 && angle<1.75 && outside &&
     inside>.16 && inside<.93 && high<.45 && low<.45)return 'wrap';

  // Read hands before attempting a fake or reaching behind the back.
  if(d>3.1 && (cover>.48 || low>.66) && high<.4 && low>.24)return 'high';
  if(d>2 && d<8.6 && (high>.45 || cover>.2)){
    if(d>5.25 && high<.4 && low>.1)return 'passO';
    return 'passB';
  }
  if(d>8.8)return 'passO';
  if(cut && running && d>2.5 && d<6.4 && angle<1.45 && low<.22)return 'passB';

  // A cut-off drive or an open runner trailing the play can use the
  // opposite hip. A planted player or a sideways glance cannot.
  if(rear && !recentBehind && clear && speed<4.2 && approach<-.22*speed &&
     d>2.65 && d<5.65 && angle>1.83 && angle<2.50 &&
     (pressure || depth< -1.2 && running) && (!p.drib || left!==heldLeft))return 'behind';
  if(clear && outside && d>2.6 && d<7.6 && angle>.88 && angle<1.74 &&
     (p.pass>1.1 || running))return 'lookaway';
  if(d>3 && angle<1.55 && (running ||
     (p.drib && outside && angle>.32 && speed>3.2 && along>=0)))return 'lead';
  return 'passC';
}

// An occupied straight lane can still have one safe release window. Use the
// actual release selector, not a second set of rules for which pass will play.
// The post kick-out ends the post before doPass, so read it the same way here.
export function indirectPass(p,to,defenders){
  const lane=readLane(p,to,defenders);
  if(lane.guards!==1 || lane.run>4.5 || lane.along<-.9)return false;
  const kind=passStyle(lane,false,false,p);
  if(kind==='hook'){
    // Allow a low reach, but never throw into a raised hand on the same line.
    if(lane.high>.24 || lane.d>7.6 || lane.run>3.2)return false;
  }else if(kind==='pocket'||kind==='wrap'){
    // A high reach leaves a low angle beside the planted legs, not through them.
    if(lane.low>.15 || lane.cover>.58)return false;
  }else return false;

  // Allow for the receiver and help rotating toward the catch during the gather.
  const lead=kind==='hook'?.55:.35;
  const tx=to.pos.x+lead*to.vel.x,tz=to.pos.z+lead*to.vel.z;
  const dx=tx-p.pos.x,dz=tz-p.pos.z,len=Math.hypot(dx,dz);
  let screens=0;
  for(const q of defenders){
    if(q.fallen || q.action==='dive')continue;
    const x=q.pos.x+.3*q.vel.x,z=q.pos.z+.3*q.vel.z;
    if(Math.hypot(q.pos.x-to.pos.x,q.pos.z-to.pos.z)<1.55 ||
       Math.hypot(x-tx,z-tz)<1.35)return false;
    const rx=x-p.pos.x,rz=z-p.pos.z;
    const along=(rx*dx+rz*dz)/len,side=Math.abs(rx*dz-rz*dx)/len;
    if(along<=0 || along>=len || side>=1.03)continue;
    if(++screens>1 || q.jy>.06 || q.action==='block')return false;
    if(kind==='hook' ? along<.95 : side<.4)return false;
  }
  return true;
}

// Solve time to impact so the outgoing arc after the bounce meets the
// receiver at waist height. Restitution and friction match stepBall.
export function bounceFlight(y0,y1,floor,g,nominalTime){
  const T=Math.max(.21,nominalTime);
  let lo=T*.18,hi=T*.85;
  for(let i=0;i<16;i++){
    const down=(lo+hi)*.5,up=T-down;
    const impact=(y0-floor)/down+.5*g*down;
    const y=floor+.76*impact*up-.5*g*up*up;
    if(y>y1)lo=down;else hi=down;
  }
  const down=(lo+hi)*.5;
  return {T,down,vy:(floor-y0)/down+.5*g*down,horizontal:1/(down+.88*(T-down))};
}
