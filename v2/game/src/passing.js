// Passes selected at button-down, independent of how long the gather takes.
// Lane estimates include both moving defenders and their extended hands.
export function readLane(p,to,defenders){
  const x=p.pos.x,z=p.pos.z,dx=to.pos.x-x,dz=to.pos.z-z;
  const d=Math.hypot(dx,dz)||.01,ux=dx/d,uz=dz/d;
  let cover=0,high=0,low=0,guards=0,shade=0,screened=false;
  for(const q of defenders){
    if(!q.A || q.fallen || q.action==='dive')continue;
    const t=((q.pos.x-x)*ux+(q.pos.z-z)*uz)/d;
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
  const turn=Math.atan2(dx*Math.cos(p.facing)-dz*Math.sin(p.facing),
                        dx*Math.sin(p.facing)+dz*Math.cos(p.facing));
  return {d,turn,cover,high,low,screened,guards,
    across:z*to.pos.z<0 && Math.abs(dz)>6.85,run:Math.hypot(to.vel.x,to.vel.z),
    along:to.vel.x*ux+to.vel.z*uz,approach:p.vel.x*ux+p.vel.z*uz,cut:to.cutting>0,shade:guards===1?shade:0};
}
// Only live ballhandlers in stride use the extra reads. Inbounds, post-ups
// and set feet keep their original clip selection and gather timing.
export function passStyle(lane,post,handoff,live=null){
  const {d,turn,cover,high,low,run}=lane,side=Math.abs(turn);
  if(handoff)return 'passH';
  if(d>11)return 'outlet';
  if(live){
    // Preserve the hand-off, called alley-oop and dead-ball actions. Read
    // the short window first, then the help side and the nearest defender.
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
    }
  }
  if(live && !post){
    const speed=Math.hypot(live.vel.x,live.vel.z);
    if(speed>=1.5)return movingPass(lane,live,speed);
  }
  if(d>3.1 && (cover>.48 || low>.66) && high<.4 && low>.24)return 'high';
  if(!post && d>2.35 && d<6.4 && side>1.62 && side<2.68 && cover<.44)return 'behind';
  if(d>2 && d<8.6 && (high>.45 || cover>.2))return 'passB';
  if(post || d>8.8)return 'passO';
  if(d<7.6 && side>.88 && side<2.2 && cover<.17)return 'lookaway';
  if(run>2.2 && d>3)return 'lead';
  return 'passC';
}

function movingPass({d,turn,cover,high,low,run,along,approach,cut,shade},p,speed){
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

  // A behind-the-back delivery starts on the opposite hip. Avoid the
  // planted crossover clip at sprint speed, or when dribbling on that side.
  // A shoulder swing during a stride can momentarily put a teammate on
  // the wing behind the chest. Require them behind the running line too.
  if(clear && approach<-.12*speed && d>2.35 && d<6.4 && angle>1.62 && angle<2.58 &&
     speed<4.2 && (!p.drib || left!==heldLeft))return 'behind';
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
