// The fitted players share Hu's 2.14 m pattern. Work in that space, not
// the donor face UV space, where the two sides of the cut disagree.
import { B, clamp, smooth, qinvmul, qmul, qrot, qaxis, qnorm, qnlerp } from './skel.js';

// UV duplicates are quantised separately in the packed kit. The shoulder
// adjustment during export also moved the skin side by up to 15 grid steps.
// Snap only the marked cut, keeping each side's texture coordinates intact.
function alignCut(a,k){
  const p=a.position.array, kit=a.aCl.array, ref=a.aPattern?.array;
  const head=[],body=[];
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    if(!kit[j+1] || p[i+1]<1.80*k || p[i+1]>1.89*k)continue;
    if(kit[j]===0)head.push(i);
    if(kit[j]===64)body.push(i);
  }
  for(const i of body){
    let match=-1, best=(16/14000)**2;
    for(const h of head){
      const d=(p[i]-p[h])**2+(p[i+1]-p[h+1])**2+(p[i+2]-p[h+2])**2;
      if(d<best){match=h;best=d}
      if(d===0)break;
    }
    if(match<0)continue;
    for(let r=0;r<3;r++){
      p[i+r]=p[match+r];
      if(ref)ref[4*(i/3)+r]=ref[4*(match/3)+r];
    }
  }
}

export function fitNeck(m,a){
  if(!m.atelier || !m.parts)return;
  const seam=new Map();
  const k=m.H/2.14,p=a.position.array, n=a.normal.array;
  alignCut(a,k);
  const ids=a.skinIndex.array, w=a.skinWeight.array, kit=a.aCl.array;
  for(let i=0,j=0;i<p.length;i+=3,j+=4){
    const y=p[i+1]/k;
    if(y<1.629 || y>1.904)continue;
    const x=p[i]/k,z=p[i+2]/k,side=Math.abs(x);
    if(side>.30)continue;
    // Carry the jersey and both sides of the trim over the upper traps.
    // Preserve the crown, shoulder pivots and the reach of either arm.
    const rise=.023*smooth(1.63,1.756,y)*(1-smooth(1.765,1.855,y))*
      (1-smooth(.128,.286,side))*(1-smooth(.105,.17,Math.abs(z+.04)));
    p[i+1]+=k*rise;
    if(kit[j]>64 || side>.125 || y<1.740)continue;
    const radius=Math.hypot(x,z+.047);
    const core=1-smooth(.083,.115,radius);
    if(!core)continue;
    const boundary=kit[j+1]===255;
    const shaft=core*smooth(1.752,1.797,y)*(1-smooth(1.837,1.872,y));
    const slope=core*smooth(1.742,1.775,y)*(1-smooth(1.785,1.856,y));
    p[i]+=k*x*(.071*shaft+.088*slope);
    p[i+2]+=k*(z+.047)*(.023*shaft+.026*slope);
    // Keep the throat round through the atlas boundary. Patched as a
    // function of position so both UV copies have identical normals.
    const mix=shaft*.81;
    const nx=x*(1-.1*slope), ny=.010+.026*slope, nz=z+.047;
    const gain=127*mix/Math.hypot(nx,ny,nz);
    const vx=n[j]*(1-mix)+gain*nx,vy=n[j+1]*(1-mix)+gain*ny,vz=n[j+2]*(1-mix)+gain*nz;
    const mag=127/(Math.hypot(vx,vy,vz)||1);
    n[j]=Math.round(mag*vx);n[j+1]=Math.round(mag*vy);n[j+2]=Math.round(mag*vz);
    if(boundary){
      const key=p[i]+','+p[i+1]+','+p[i+2];
      const first=seam.get(key);
      if(first===undefined)seam.set(key,j);
      else for(let d=0;d<3;d++)n[j+d]=n[first+d];
    }
    // Continuous rotation crossfade. The chin belongs to the head;
    // the nape follows it more gradually than the mandible.
    if(y<1.785 || radius>.094)continue;
    const f=smooth(1.785,1.811,y)*(1-smooth(.086,.094,radius));
    if(!f)continue;
    const head=smooth(1.808,1.889,y+.017*smooth(.013,.046,z));
    const chest=1-smooth(1.754,1.829,y);
    let wc=0,wh=0;
    for(let t=j;t<j+4;t++){
      if(ids[t]===B.Head)wh+=w[t];
      if(ids[t]!==B.Head && ids[t]!==B.Neck)wc+=w[t];
    }
    wc=Math.round(wc+(255*chest-wc)*f);
    wh=Math.min(255-wc,Math.round(wh+(255*head-wh)*f));
    const wn=255-wc-wh;
    ids[j]=wh>wn?B.Head:B.Neck; w[j]=Math.max(wh,wn);
    ids[j+1]=wh>wn?B.Neck:B.Head; w[j+1]=Math.min(wh,wn);
    // Both the spring solver and the contact verifier stop at the first zero.
    if(wc>w[j+1]){
      ids[j+2]=ids[j+1];w[j+2]=w[j+1];ids[j+1]=B.UpperChest;w[j+1]=wc;
    }else{
      ids[j+2]=B.UpperChest;w[j+2]=wc;
    }
    ids[j+3]=w[j+3]=0;
  }
}

// Limit the combined motion in the rib cage frame. Several source takes
// counter-rotate the two joints, even when the face itself looks straight.
const Q=new Float32Array(24);
function shoulderLimit(v,start,limit){
  const a=Math.max(0,Math.abs(v)-start),d=limit-start;
  return a ? Math.sign(v)*(start+d*(1-Math.exp(-a/d))) : v;
}
export function balanceGaze(D,raised=0){
  const chest=B.UpperChest*4,h=B.Head*4,n=B.Neck*4;
  qinvmul(Q,0,D,chest,D,h);
  qrot(Q,4,Q,0,0,0,1);
  const yaw0=Math.atan2(Q[4],Q[6]),pitch0=Math.asin(clamp(Q[5],-1,1));
  qrot(Q,4,Q,0,0,1,0);
  const roll0=Math.atan2(Math.sin(yaw0)*Q[6]-Math.cos(yaw0)*Q[4],
    Math.cos(pitch0)*Q[5]-Math.sin(pitch0)*(Math.sin(yaw0)*Q[4]+Math.cos(yaw0)*Q[6]));
  const yaw=shoulderLimit(yaw0,.86,1.20),end=smooth(.56,1.17,Math.abs(yaw));
  // Turning toward a shoulder shortens the arc available for a chin tuck.
  // Keep forward flexion and upward ball tracking independent of this limit.
  const tuck=smooth(.40,.75,Math.abs(yaw));
  const pitch=pitch0<0 ? shoulderLimit(pitch0,.41-.26*tuck,.68-.41*tuck)
    : shoulderLimit(pitch0,.41-.19*end,.74-.22*end);
  // A raised shoulder leaves less room for ear-to-shoulder tilt,
  // even when the player is looking straight ahead at the rebound.
  const roll=shoulderLimit(roll0,.116,.34-.125*Math.max(end,raised));
  qaxis(Q,0,0,1,0,yaw);qaxis(Q,4,1,0,0,-pitch);qaxis(Q,8,0,0,1,roll);
  qmul(Q,12,Q,0,Q,4);qmul(Q,16,Q,12,Q,8);
  qmul(D,h,D,chest,Q,16);qnorm(D,h);
  // Keep a small amount of the captured lean, limited in all directions.
  qnlerp(Q,0,D,chest,D,h,.47);
  const angle=2*Math.acos(Math.min(1,Math.abs(Q[0]*D[n]+Q[1]*D[n+1]+Q[2]*D[n+2]+Q[3]*D[n+3])));
  qnlerp(D,n,Q,0,D,n,Math.min(.52,.117/Math.max(.001,angle)));
  qnorm(D,n);
}
