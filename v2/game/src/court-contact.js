import {len2,len3,smooth,qrot,qaxis} from './skel.js';
import {BALL_R} from './const.js';
import {surfaceDepth} from './shape.js';

// A clear patch beyond the toe can still send the descending ball
// through the lead knee. Aim along its forward tangent at release.
// The free ball keeps its velocity until the next physical contact.
export function frontBounce(plan,actor,down,yaw,gravity){
  const {body,bl}=actor, P=body.P, k=body.c.H/2.14;
  const j=bl.from?57:45;
  const x=P[j]-bl.x,z=P[j+2]-bl.z,d2=x*x+z*z;
  const ax=plan.x-bl.x,az=plan.z-bl.z,proj=ax*x+az*z,l2=ax*ax+az*az;
  if(proj<=0 || proj>=l2 || d2<=1e-5)return;
  const radius=BALL_R+(actor.S?.contact?.[j/3] || .099*k)+.024*k;
  if(d2-proj*proj/l2>=radius*radius)return;
  const f=proj/l2,y=Math.max(BALL_R+.005,bl.y);
  const dy=y+(BALL_R-y)*f+.5*gravity*down*down*f*(1-f)-P[j+1];
  if(dy>=radius || dy<=-.37*k)return;
  // The tangency point becomes ill-defined if the ball is already
  // brushing the knee. Leave that overlap to the regular body solver.
  const r=Math.min(radius,.984*Math.sqrt(d2));
  const along=Math.sqrt(d2-r*r),side=z*Math.sin(yaw)-x*Math.cos(yaw)>0?1:-1;
  const tx=(x*along+side*z*r)/d2,tz=(z*along-side*x*r)/d2;
  const reach=Math.min(8*down,Math.max(.74*k,ax*tx+az*tz));
  plan.x=bl.x+tx*reach;plan.z=bl.z+tz*reach;
}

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
  [25,25,.021],[35,35,.021],
  [15,16,.078],[19,20,.078]
];
// 軀幹朝某個水平方向有多厚。身體左右寬、前後薄，用同一個半徑畫圓的話，胸貼背時中間會空一大段
export function trunkDepth(a,bone,ux,uz,round){
  const e=a.S?.contact?.dir?.[bone],M=a.body.sk?.data;
  if(!e || !M || globalThis.ROUND)return round;
  const o=bone*16,s=M[o]*ux+M[o+2]*uz,f=M[o+8]*ux+M[o+10]*uz;
  return Math.min(round,Math.sqrt((s*e[0])**2+(f*(f>0?e[1]:e[2]))**2)+.004*a.k);
}
const thumb=new Float64Array(3);
const clamp01=x=>Math.min(1,Math.max(0,x));

// Compute a minimum separating direction in the court plane. Project onto
// the horizontal slice of the combined radius at the actual height gap.
// Resolve just the deepest constraint per pass, so an entire row of fingers
// cannot contribute five independent impulses to a single contact.
function check(a,b,parts,out,sign,kit){
  const A=a.body.P,B=b.body.P;
  const left=parts===frontKit || parts===head ? null : a.S?.contact;
  const right=kit===frontKit || kit===head ? null : b.S?.contact;
  // A single broad rejection per moving limb, including thumb and pad
  // thickness. Keep the individual panel solve for all close pairs.
  let xmin=Infinity,xmax=-Infinity,zmin=Infinity,zmax=-Infinity;
  for(let j=0;j<kit.length;j++){
    const t=kit[j],o=t[0]*3,q=t[1]*3;
    let r=right?.[t[0]] || b.k*t[2];
    if(t[0]===2 && out.greeting)r=Math.max(r,b.k*frontKit[2][2]);
    xmin=Math.min(xmin,Math.min(B[o],B[q])-r);
    xmax=Math.max(xmax,Math.max(B[o],B[q])+r);
    zmin=Math.min(zmin,Math.min(B[o+2],B[q+2])-r);
    zmax=Math.max(zmax,Math.max(B[o+2],B[q+2])+r);
  }
  for(let i=0;i<parts.length;i++){
    const s=parts[i],x=s[0]*3,y=s[1]*3;
    let ox=0,oy=0,oz=0;
    if(s[0]===25 || s[0]===35){
      // The terminal thumb pad turns out toward the loose panel
      // even with a straight wrist. Use the same oblique segment as
      // the leather contact pass, not an inflated palm at all angles.
      if(!a.body.c?.build?.hands || !a.body.D)continue;
      qrot(thumb,0,a.body.D,s[0]*4,s[0]===25?.025:-.025,-.0032,.016);
      ox=thumb[0];oy=thumb[1];oz=thumb[2];
    }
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
    const loose=hand && right && out.palm ? (out.drape?.013:.011)*b.k:0;
    const radius=(left?.[s[0]] || a.k*s[2])+(hand ? 0 : out.drape);
    const margin=radius+Math.max(pad,cuff+loose)+.001;
    if(Math.max(A[x],A[y])+ox<xmin-margin || Math.min(A[x],A[y])+ox>xmax+margin ||
       Math.max(A[x+2],A[y+2])+oz<zmin-margin || Math.min(A[x+2],A[y+2])+oz>zmax+margin)continue;
    const mx=ux*.5,my=uy*.5,mz=uz*.5;
    const ex=Math.abs(mx)+.001,ey=Math.abs(my)+.001,ez=Math.abs(mz)+.001;
    for(let j=0;j<kit.length;j++){
      const t=kit[j],z=t[0]*3,w=t[1]*3;
      const depth=s[0]===4 && out.greeting && t[0]===2 ? b.k*frontKit[2][2] :
        right?.[t[0]] || b.k*t[2];
      const r=radius+depth+(t[0]<14 ? pad : cuff+loose);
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
      const d=Math.sqrt(d2);
      let R=r;
      if(out.close && d>.02){
        const ux=sign*gx/d,uz=sign*gz/d;   // 從 b 指向 a
        if(t[0]<3)R-=depth-trunkDepth(b,t[0],ux,uz,depth);
        if(s[0]<3){const base=left?.[s[0]] || a.k*s[2];R-=base-trunkDepth(a,s[0],-ux,-uz,base);}
        // 褲管最寬的地方在大腿中段，膝蓋細得多。貼身對抗時照腿真正的粗細算，才靠得過去
        if(out.close){
          if(t[0]>=14)R-=depth*(.40+.20*q);
          if(s[0]>=14)R-=(left?.[s[0]] || a.k*s[2])*(.40+.20*p);
          if(cuff)R-=cuff*.8;
          if(s[0]>5 && s[0]<14 || s[0]>=24)R-=pad*.8+.030*a.k;   // 手臂是靠著對方的，肉會壓下去一點
        }
        if(d2+gy*gy>=R*R)continue;
      }
      const pen=Math.sqrt(R*R-gy*gy)-d;
      if(pen<=out.pen)continue;
      // 貼身時手臂碰到人：手臂自己讓開（avoidArms），真的卡很深才推身體
      if(out.close && parts===limbs && (s[0]>5 && s[0]<14 || s[0]>=24) && pen<.075*a.k)continue;
      const approach=out.nx*gx+out.nz*gz;
      // Deeply folded or crossed limbs must separate on the entry side.
      const blend=Math.max(0,.65*d-approach)+.003;
      const u=gx+out.nx*blend,v=gz+out.nz*blend,k=1/len2(u,v);
      out.x=u*k;out.z=v*k;out.pen=pen;
      out.sa=s[0];out.sb=t[0];out.sign=sign;
      out.handShirt=hand && t[0]<14 && !!out.palm;
      out.knees=parts===kit && s[0]>=14 && t[0]>=14;
      // In a three-way trap the nearest point can be the elbow
      // dug into a shoulder seam. Tuck only the unloaded arm.
      out.elbow=!!out.drape && pen>.105 && parts===limbs && (s[0]===7 || s[0]===11) && (t[0]===2 || t[0]===3);
      out.caught=out.elbow ? sign*(s[0]===11?2:1) :
        hand && (t[0]>=14 || out.handShirt && (out.drape || a.an.act?.layup && b.an.act?.chase))
          ? sign*(s[0]===13||s[0]>=34?2:1) : 0;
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
  out.close=!globalThis.ROUND && a.close===b && b.close===a;
  out.nx=nx;out.nz=nz;out.pen=0;out.knees=false;out.handShirt=false;out.caught=0;out.elbow=false;
  // Cloth keeps moving during ordinary strides, too. Each thigh needs
  // room for the hanging side panel even outside a named action.
  const gathering=a.an.act?.gw && b.an.act?.gw;
  const cutting=a.an.act?.handleMove || b.an.act?.handleMove;
  out.cuff=(gathering?.062:cutting?.052:.042)*Math.max(a.k,b.k);
  out.greeting=front && !crowd;
  const suit=out.greeting?frontKit:kit;
  if(out.greeting)check(a,b,head,out,1,head);
  if(out.close){
    const d=Math.max(surfaceDepth(a,b),surfaceDepth(b,a))-.006;   // 球衣和肉會壓下去半公分
    if(d>0){out.pen=d;out.x=nx;out.z=nz;}
  }else check(a,b,suit,out,1,suit);
  check(a,b,limbs,out,1,kit);
  check(b,a,limbs,out,-1,kit);
  return out.pen;
}

// A dribble can sweep across the waist just as the third player clears.
// Spread the remaining clearance over the two existing follow-up passes.
// The first impulse, planted feet and the hand-to-ball pose stay unchanged.
export function uniformStep(contact,pass,cluster,dt){
  const speed=pass===0?2.45:pass<3?1.35:.85;
  // When the third player leaves the trap the pair loses four
  // solver passes at once. A hand still carrying the bounce can
  // cross a rising side panel on that step. Share just the deep
  // remainder between the two follow-ups, after the first impulse.
  const extra=!cluster && contact.handShirt && (pass===1 || pass===2)
    ? Math.min(.011,.72*dt)*smooth(.055,.087,contact.pen)+
      Math.min(.005,.30*dt)*smooth(.115,.14,contact.pen) : 0;
  // Opposing corrections in a trap can cancel most of the first
  // step. Recover only a deep, persisting overlap, sharing the load
  // between the remaining passes. A graze must not move either foot.
  const trapped=cluster && pass>=3 && contact.pen>.042
    ? Math.min(.017,dt*1.65)*smooth(.042,.104,contact.pen) : 0;
  // Even without a third player, two swinging knees can close
  // faster than the hips. Recover the fold on the two later passes,
  // leaving the approach, plant and first impulse unchanged.
  const stride=!cluster && contact.knees && pass>0 && contact.pen>.049 ?
    Math.min(.010,dt*1.65)*smooth(.049,.121,contact.pen) : 0;
  return Math.min(contact.pen+.001,dt*speed+extra+trapped+stride);
}

const retreat=new Float64Array(7);
// When a cuff sweeps into the extended fingers in a cluster, the
// body separation budget is shared with other defenders. Withdraw the
// unloaded arm once about the shoulder, leaving the pivot and grip alone.
export function withdrawArm(actor,hit,dt,swatted=false){
  const h=Math.abs(hit.caught)-1;
  if(actor.rim || actor.last[h][6]>.25 || actor.an.ov)return;
  const act=actor.an.act,step=act?.chase && !actor.bl.on && !hit.elbow && !hit.handShirt &&
    actor.an.f<act.ev.off && !act.boardGrip;
  // The ball has already been blocked and the guide is returning
  // past the chaser's back. Let the shoulder give, keeping the same
  // elbow and wrist angles. Leave both the live shot and rebound free.
  const follow=swatted && hit.handShirt && act?.layup && !actor.bl.on && actor.an.f>=act.ev.rel;
  if(act && !step && !follow)return;
  const P=actor.body.P,s=h?33:21,ball=actor.bl;
  if(ball.on && (ball.h===h || ball.to===h)){
    // A downward bounce is free flight even though the same player
    // will receive it. Fold the arm only after the leather has cleared
    // the fingertips, and leave the path back up to the receiver alone.
    if(!ball.fly || ball.m!=='drib' || ball.up ||
        len3(P[s+6]-ball.x,P[s+7]-ball.y,P[s+8]-ball.z)<.338)return;
  }
  const at=hit.elbow?s+3:s+6;
  const x=P[at]-P[s],y=P[at+1]-P[s+1],z=P[at+2]-P[s+2];
  const ax=y*hit.z,ay=z*hit.x-x*hit.z,az=-y*hit.x;
  const radius=len3(ax,ay,az);
  if(radius<(follow?.088:.18))return;
  // On the last stride a trailing knee can swing up in front of the
  // contesting fingers. Let the shoulder yield a few degrees instead
  // of moving the shooter's airborne body. Keep the forearm and wrist
  // angles, the launch point and the timing of the block intact.
  const sense=Math.sign(hit.caught)/radius;
  let angle=follow ? Math.min(.058,4.6*dt)*smooth(.069,.098,hit.pen) :
    step ? Math.min(.097,9.4*dt,(hit.pen-.067)/radius)*smooth(.075,.146,hit.pen) :
    Math.min(hit.elbow?.21:.128,6.8*dt,(hit.pen-.054)/radius);
  if(hit.elbow){
    // Sweeping a free elbow can fold the wrist back into its own
    // ribs. Shorten the rotation before the wrist touches the knit.
    const r=(actor.S?.contact?.[1] || .213*actor.k)+.027*actor.k;
    const x=P[s+6]-P[s],y=P[s+7]-P[s+1],z=P[s+8]-P[s+2];
    for(let i=0;i<3;i++){
      qaxis(retreat,0,ax*sense,ay*sense,az*sense,angle);
      qrot(retreat,4,retreat,0,x,y,z);
      const u=P[s]+retreat[4]-P[3],v=P[s+1]+retreat[5]-P[4],w=P[s+2]+retreat[6]-P[5];
      if(u*u+v*v+w*w>=r*r)break;
      angle*=.5;
    }
  }
  const u=angle*sense;
  actor.turnArm(h,ax*u,ay*u,az*u);
  if((step || follow) && actor.motionHistory){
    // The arm spring must start the lift from the displayed windup.
    const hist=actor.motionHistory;
    for(let j=0;j<2;j++)for(let i=0;i<3;i++){
      const q=s+3*j+i;
      hist[12*h+6*j+i]=P[q+3]-P[q];
    }
  }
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
    const radii=other.S?.contact;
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
      const band=kit[n],i=band[0]*3,j=band[1]*3,r=(radii?.[band[0]] || other.k*band[2])+reach+1e-7;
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
        const r=(radii?.[band[0]] || other.k*band[2])+reach;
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
  const tucked=actor.reach?.[h]?.close;
  if(tucked){
    // A supported forearm has no loose swinging fingertips beyond its
    // line of travel. Keep contact response, without prying the hands apart.
    const q=1-.69*tucked;
    bx*=q;by*=q;bz*=q;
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
