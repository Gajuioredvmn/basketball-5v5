// Passes selected at button-down, independent of how long the gather takes.
// Lane estimates include both moving defenders and their extended hands.
export function readLane(p,to,defenders){
  const x=p.pos.x,z=p.pos.z,dx=to.pos.x-x,dz=to.pos.z-z;
  const d=Math.hypot(dx,dz)||.01,ux=dx/d,uz=dz/d;
  let cover=0,high=0,low=0;
  for(const q of defenders){
    if(!q.A || q.fallen || q.action==='dive')continue;
    const t=((q.pos.x-x)*ux+(q.pos.z-z)*uz)/d;
    if(t<.06 || t>.94)continue;
    const lead=Math.min(.36,d*t/12);
    const side=(q.pos.x+q.vel.x*lead-x)*uz-(q.pos.z+q.vel.z*lead-z)*ux;
    cover=Math.max(cover,1-Math.abs(side)/1.03);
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
  return {d,turn,cover,high,low,run:Math.hypot(to.vel.x,to.vel.z)};
}
export function passStyle(lane,post,handoff){
  const {d,turn,cover,high,low,run}=lane,side=Math.abs(turn);
  if(handoff)return 'passH';
  if(d>11)return 'outlet';
  if(d>3.1 && (cover>.48 || low>.66) && high<.4 && low>.24)return 'high';
  if(!post && d>2.35 && d<6.4 && side>1.62 && side<2.68 && cover<.44)return 'behind';
  if(d>2 && d<8.6 && (high>.45 || cover>.2))return 'passB';
  if(post || d>8.8)return 'passO';
  if(d<7.6 && side>.88 && side<2.2 && cover<.17)return 'lookaway';
  if(run>2.2 && d>3)return 'lead';
  return 'passC';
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
