import {len2,len3,smooth} from './skel.js';
// Contact zones in the fitted 2.14 m rest rig, before scaling by the player.
// Follow both shorts legs independently. The waist, chest and shoulder seams
// are much narrower front-to-back than a single shoulder-width cylinder.
const kit=[
  [0,1,.224],[1,2,.213],[2,3,.211],[3,6,.148],[3,10,.148],
  [14,15,.17],[18,19,.17]
];
// The front depth of the sternum on the fitted kit is smaller than
// the side radius. Both clavicles retain their own contact surfaces.
// Use this profile only for a scripted, face-to-face chest greeting.
const frontKit=kit.slice();
frontKit[2]=[2,3,.155];
const head=[[4,5,.148]];
const limbs=[
  // A ducking cutter can put his chin in another player's shoulder
  // opening while both torsos still clear. Cover the neck and jaw.
  [4,5,.132],[5,5,.143],
  [7,8,.09],[11,12,.09],[8,9,.066],[12,13,.066],
  [9,29,.069],[13,39,.069],[28,29,.064],[38,39,.064],[30,31,.060],[40,41,.060],[9,25,.034],[13,35,.034],
  [9,27,.063],[13,37,.063],[9,33,.047],[13,43,.047],
  [15,16,.078],[19,20,.078]
];
const clamp01=x=>Math.min(1,Math.max(0,x));

// Compute a minimum separating direction in the court plane. Project onto
// the horizontal slice of the combined radius at the actual height gap.
// Resolve just the deepest constraint per pass, so an entire row of fingers
// cannot contribute five independent impulses to a single contact.
function check(a,b,parts,out,sign,kit){
  const A=a.body.P,B=b.body.P;
  for(let i=0;i<parts.length;i++){
    const s=parts[i],x=s[0]*3,y=s[1]*3;
    let ox=0,oy=0,oz=0;
    if(s[0]===5){
      // A low cutter can put the crown into a jersey while the neck
      // clears it. Follow the head's up axis, not the vertical axis.
      const M=a.body.sk?.data;
      if(!out.drape || !M || A[16]-A[1]>.60*a.k)continue;
      const height=.137*a.k;
      ox=M[84]*height;oy=M[85]*height;oz=M[86]*height;
    }
    const ux=A[y]-A[x],uy=A[y+1]-A[x+1],uz=A[y+2]-A[x+2];
    const U=ux*ux+uy*uy+uz*uz;
    // A swinging cuff can reach a fingertip even when the wrist clears
    // the underlying thigh. Keep the arm pose and move the pair together.
    const hand=parts===limbs && (s[0]===9 || s[0]===13 || s[0]>=24);
    const cuff=hand || (parts===kit && s[0]>=14) ? out.cuff : 0;
    // The thumb capsule ends at the last articulated joint, before
    // the fleshy pad. Account for this only at the moving shirt.
    const pad=hand && out.palm ? out.palm+((s[1]===25||s[1]===35)?.010*a.k:0) : 0;
    const radius=a.k*s[2]+(hand ? 0 : out.drape);
    const mx=ux*.5,my=uy*.5,mz=uz*.5;
    const ex=Math.abs(mx)+.001,ey=Math.abs(my)+.001,ez=Math.abs(mz)+.001;
    for(let j=0;j<kit.length;j++){
      const t=kit[j],z=t[0]*3,w=t[1]*3;
      const depth=s[0]===4 && out.greeting && t[0]===2 ? frontKit[2][2] : t[2];
      const r=radius+b.k*depth+(t[0]<14 ? pad : cuff);
      // Midpoint bounds reject separated axes before the closest-pair solve.
      const dx=A[x]+ox-B[z],vx=B[w]-B[z];
      if(Math.abs(dx+mx-.5*vx)>r+ex+.5*Math.abs(vx))continue;
      const dz=A[x+2]+oz-B[z+2],vz=B[w+2]-B[z+2];
      if(Math.abs(dz+mz-.5*vz)>r+ez+.5*Math.abs(vz))continue;
      const dy=A[x+1]+oy-B[z+1],vy=B[w+1]-B[z+1];
      if(Math.abs(dy+my-.5*vy)>r+ey+.5*Math.abs(vy))continue;
      const V=vx*vx+vy*vy+vz*vz,C=ux*vx+uy*vy+uz*vz;
      const L=ux*dx+uy*dy+uz*dz,H=vx*dx+vy*dy+vz*dz,D=U*V-C*C;
      let p=D>1e-10?clamp01((C*H-V*L)/D):0;
      const q=clamp01((H+C*p)/(V+1e-10));
      p=clamp01((C*q-L)/(U+1e-10));
      const gx=sign*(dx+p*ux-q*vx),gz=sign*(dz+p*uz-q*vz),gy=dy+p*uy-q*vy;
      const d2=gx*gx+gz*gz;
      if(d2+gy*gy>=r*r)continue;
      const d=Math.sqrt(d2),pen=Math.sqrt(r*r-gy*gy)-d;
      if(pen<=out.pen)continue;
      const approach=out.nx*gx+out.nz*gz;
      // Deeply folded or crossed limbs must separate on the entry side.
      const blend=Math.max(0,.65*d-approach)+.003;
      const u=gx+out.nx*blend,v=gz+out.nz*blend,k=1/len2(u,v);
      out.x=u*k;out.z=v*k;out.pen=pen;
      out.handShirt=hand && t[0]<14 && !!out.palm;
      out.caught=hand && t[0]>=14 ? sign*(s[0]===13||s[0]>=34?2:1) : 0;
    }
  }
}
export function kitGap(a,b,out,nx,nz,crowd=false,front=false,moving=false){
  // In a double team both shoulders can pivot into a sleeve opening
  // in one step. Leave room for the side panel to move independently.
  out.drape=crowd?.014*Math.max(a.k,b.k):0;
  // A live jersey can lag the ribs between fabric updates. Reserve
  // the knit thickness and one interval of sway at the exposed palm.
  // Cuffs already have their own allowance below, never add both.
  out.palm=moving?(crowd?.019:.014)*Math.max(a.k,b.k):0;
  out.nx=nx;out.nz=nz;out.pen=0;out.handShirt=false;out.caught=0;
  // Cloth keeps moving during ordinary strides, too. Each thigh needs
  // room for the hanging side panel even outside a named action.
  const gathering=a.an.act?.gw && b.an.act?.gw;
  const cutting=a.an.act?.handleMove || b.an.act?.handleMove;
  out.cuff=(gathering?.062:cutting?.052:.042)*Math.max(a.k,b.k);
  out.greeting=front && !crowd;
  const suit=out.greeting?frontKit:kit;
  if(out.greeting)check(a,b,head,out,1,head);
  check(a,b,suit,out,1,suit);
  check(a,b,limbs,out,1,kit);
  check(b,a,limbs,out,-1,kit);
  return out.pen;
}

// A dribble can sweep across the waist just as the third player clears.
// Spread the remaining clearance over the two existing follow-up passes.
// The first impulse, planted feet and the hand-to-ball pose stay unchanged.
export function uniformStep(contact,pass,cluster,dt){
  const speed=pass===0?2.45:pass<3?1.35:.85;
  const extra=!cluster && contact.handShirt && (pass===1 || pass===2)
    ? Math.min(.011,.72*dt)*smooth(.055,.087,contact.pen) : 0;
  return Math.min(contact.pen+.001,dt*speed+extra);
}

// When a cuff sweeps into the extended fingers in a cluster, the
// body separation budget is shared with other defenders. Withdraw the
// unloaded arm once about the shoulder, leaving the pivot and grip alone.
export function withdrawArm(actor,hit,dt){
  const h=Math.abs(hit.caught)-1;
  if(actor.rim || actor.last[h][6]>.25 || actor.an.act || actor.an.ov)return;
  const P=actor.body.P,s=h?33:21,ball=actor.bl;
  if(ball.on && (ball.h===h || ball.to===h)){
    // A downward bounce is free flight even though the same player
    // will receive it. Fold the arm only after the leather has cleared
    // the fingertips, and leave the path back up to the receiver alone.
    if(!ball.fly || ball.m!=='drib' || ball.up ||
        len3(P[s+6]-ball.x,P[s+7]-ball.y,P[s+8]-ball.z)<.338)return;
  }
  const x=P[s+6]-P[s],y=P[s+7]-P[s+1],z=P[s+8]-P[s+2];
  const ax=y*hit.z,ay=z*hit.x-x*hit.z,az=-y*hit.x;
  const radius=len3(ax,ay,az);
  if(radius<.18)return;
  const step=Math.min(.128,6.8*dt,(hit.pen-.054)/radius);
  const u=step*Math.sign(hit.caught)/radius;
  actor.turnArm(h,ax*u,ay*u,az*u);
  actor.body.skin();
}

// Deflect a free forearm before impact. Both actors read the same pre-step
// pose, even when the defender is later in the update order.
export function yieldArm(actor,h,dt){
  const state=actor.av || (actor.av=[new Float32Array(3),new Float32Array(3)]);
  const v=state[h],arm=actor.body.P,elbow=h?36:24,w=elbow+3;
  if(actor.fr_ || actor.rim || actor.last[h][6]>.30){v.fill(0);return}
  if(!actor.near?.length && !v[0] && !v[1] && !v[2])return;
  const a=actor.an.sim;
  const fx=arm[w]-arm[elbow],fy=arm[w+1]-arm[elbow+1],fz=arm[w+2]-arm[elbow+2];
  const reach=(actor.near?.length>1 ? .121 : .095)*actor.k;
  let bx=0,by=0,bz=0,weight=0,peak=0;
  if(actor.near)for(const other of actor.near){
    let xBest=0,yBest=0,zBest=0,depth=0;
    const M=other.beforeContact || other.body.P,b=other.an.sim;
    const rx=a.vx-b.vx,rz=a.vz-b.vz;
    const lead=Math.min(.046,.19/(.01+len2(rx,rz)));
    const dx=rx*lead-b.vx*dt,dz=rz*lead-b.vz*dt;
    // An expanded box around each clothing segment must intersect the
    // entire sampled arm, including the palm beyond the wrist. Reject
    // separated segments once, preserving sample and tie-breaking order.
    const x0=arm[elbow]+dx,y0=arm[elbow+1],z0=arm[elbow+2]+dz;
    const x1=arm[elbow]+(6*.255)*fx+dx,y1=y0+(6*.255)*fy,z1=arm[elbow+2]+(6*.255)*fz+dz;
    const loX=Math.min(x0,x1),hiX=Math.max(x0,x1),loY=Math.min(y0,y1),
      hiY=Math.max(y0,y1),loZ=Math.min(z0,z1),hiZ=Math.max(z0,z1);
    let mask=0;
    for(let n=0;n<kit.length;n++){
      const band=kit[n],i=band[0]*3,j=band[1]*3,r=other.k*band[2]+reach+1e-7;
      if(hiX+r<Math.min(M[i],M[j])||loX-r>Math.max(M[i],M[j])||
         hiZ+r<Math.min(M[i+2],M[j+2])||loZ-r>Math.max(M[i+2],M[j+2])||
         hiY+r<Math.min(M[i+1],M[j+1])||loY-r>Math.max(M[i+1],M[j+1]))continue;
      mask|=1<<n;
    }
    if(!mask)continue;
    for(let sample=0;sample<7;sample++){
      const f=sample*.255,x=arm[elbow]+f*fx+dx,y=y0+f*fy,z=arm[elbow+2]+f*fz+dz;
      for(let bits=mask;bits;bits&=bits-1){
        const band=kit[31-Math.clz32(bits&-bits)];
        const i=band[0]*3,j=band[1]*3;
        const r=other.k*band[2]+reach;
        const px=x-M[i],py=y-M[i+1],pz=z-M[i+2];
        const u=M[j]-M[i],vy=M[j+1]-M[i+1],t=M[j+2]-M[i+2];
        const k=clamp01((px*u+py*vy+pz*t)/(u*u+vy*vy+t*t+1e-9));
        const ox=px-u*k,oy=py-vy*k,oz=pz-t*k;
        const d2=ox*ox+oy*oy+oz*oz,limit=r-depth;
        if(limit<=0 || d2>=limit*limit)continue;
        const d=Math.sqrt(d2);
        depth=r-d;
        const extra=Math.max(.04,.22-d);
        const nx=ox+extra*(arm[0]-M[0]),nz=oz+extra*(arm[2]-M[2]);
        const m=Math.min(.23,depth*1.2)/Math.max(.025,len3(nx,oy,nz));
        xBest=nx*m;yBest=oy*m;zBest=nz*m;
      }
    }
    if(!depth)continue;
    // Give each opponent one vote. If two normals cancel, bring
    // the wrist up towards the same shoulder instead of flipping sides.
    if(!weight){bx=xBest;by=yBest;bz=zBest}
    else {
      const share=depth/(weight+depth);
      bx+=(xBest-bx)*share;by+=(yBest-by)*share;bz+=(zBest-bz)*share;
    }
    weight+=depth;peak=Math.max(peak,depth);
  }
  if(weight>peak){
    const tuck=Math.min(.32,(weight-peak)*1.8);
    bx+=(arm[elbow-3]-arm[w])*tuck;
    by+=Math.max(.12,arm[elbow-2]-arm[w+1])*tuck;
    bz+=(arm[elbow-1]-arm[w+2])*tuck;
  }
  const x=bx-v[0],y=by-v[1],z=bz-v[2];
  const f=Math.min(1-Math.exp(-dt*(peak>0?32:14)),dt*2.6/(.00001+len3(x,y,z)));
  v[0]+=f*x;v[1]+=f*y;v[2]+=f*z;
  const l=Math.hypot(v[0],v[1],v[2]);
  if(l>.001)actor.armIK(h,arm[w]+v[0],arm[w+1]+v[1],arm[w+2]+v[2],Math.min(1,l/.018));
}

// Two rebounders can reach for one ball, but the animation's steering
// targets must stay on their respective sides of the contest. Project
// only the shared approach axis and retain tangential travel and height.
export function spaceRebounds(players){
  for(let i=0;i<players.length;i++){
    const a=players[i];
    if(a.action!=='rebound' || a.hidden || !a.A)continue;
    const A=a.A.an.act;
    if(!A || a.A.an.f>=A.key || A.tgt?.x==null)continue;
    for(let j=i+1;j<players.length;j++){
      const b=players[j];
      if(b.action!=='rebound' || b.hidden || !b.A)continue;
      const B=b.A.an.act;
      if(!B || b.A.an.f>=B.key || B.tgt?.x==null)continue;
      const u=A.tgt,v=B.tgt;
      const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d=len2(dx,dz);
      const x=d>.001?dx/d:1,z=d>.001?dz/d:0;
      const gap=.395*(a.A.k+b.A.k);
      const along=x*(v.x-u.x)+z*(v.z-u.z),side=z*(v.x-u.x)-x*(v.z-u.z);
      if(Math.abs(side)>=gap || along>=gap)continue;
      const missing=Math.sqrt(gap*gap-side*side)-along;
      if(missing<=0)continue;
      // Prefer the player already closer to the grab frame. Adjust the
      // body destinations, leaving the common hand target on the ball.
      const ta=Math.max(0,A.key-a.A.an.f),tb=Math.max(0,B.key-b.A.an.f);
      const share=.22+.56*ta/(ta+tb+.00001);
      u.x-=x*missing*share;u.z-=z*missing*share;
      v.x+=x*missing*(1-share);v.z+=z*missing*(1-share);
    }
  }
}
