// The shoe extends beyond the toe joint. Cache the lower part of each
// player's actual shoe in shin, ankle and toe coordinates. The two LODs
// share the vertex weights. Keep this out of the per-frame skinning loop.
import {B,clamp,smooth,qrot,qmul,qinvmul,qaxis,qnorm} from './skel.js';

const tmp=new Float64Array(16);
function buildSoles(c){
  const {position,skinIndex,skinWeight}=c.geo0.attributes;
  const p=position.array,j=skinIndex.array,w=skinWeight.array,points=[[],[]];
  for(let i=0;i<position.count;i++){
    const m=i*4,v=i*3,b=j[m],h=+(b>=B.RFoot),f=h?B.RFoot:B.LFoot;
    if((b!==f && b!==f+1) || p[v+1]>.68*c.ankleY)continue;
    const dst=points[h],start=dst.length;
    // Weighted homogeneous coordinates, three sets of (x,y,z,w).
    for(let k=0;k<12;k++)dst.push(0);
    const sum=w[m]+w[m+1]+w[m+2]+w[m+3];
    for(let k=m;k<m+4;k++){
      const a=j[k],o=3*a,t=w[k]/sum;
      if(!t || a<f-1 || a>f+1)continue;
      qrot(tmp,0,c.Ai,4*a,p[v]-c.jp[o],p[v+1]-c.jp[o+1],p[v+2]-c.jp[o+2]);
      const idx=start+4*(a-f+1);
      for(let n=0;n<3;n++)dst[idx+n]+=t*tmp[n];
      dst[idx+3]+=t;
    }
  }
  return points.map(p=>uniqueSoleSamples(new Float32Array(p)));
}

// UV seams duplicate many shoe vertices. Both passes below reduce by
// min/max, so repeated samples with identical weights and coordinates
// cannot change the result. Keep order and compare all twelve float words
// (including signed zero) even when two different samples share a bucket.
export function uniqueSoleSamples(points){
  const bits=new Uint32Array(points.buffer,points.byteOffset,points.length);
  const first=new Uint32Array(512),next=new Uint32Array(points.length/12);
  let size=0;
  sample: for(let j=0;j<points.length;j+=12){
    const hash=(bits[j]^bits[j+4]^bits[j+5]^bits[j+9]^bits[j+10])&511;
    for(let n=first[hash];n;n=next[n-1]){
      let k=0;
      while(k<12 && bits[(n-1)*12+k]===bits[j+k])k++;
      if(k===12)continue sample;
    }
    if(j!==size*12)bits.copyWithin(size*12,j,j+12);
    next[size]=first[hash];
    first[hash]=++size;
  }
  return points.subarray(0,size*12);
}

// World height as a linear function of a point in the joint's local frame.
function row(P,D,b,i){
  const o=4*b,x=D[o],y=D[o+1],z=D[o+2],w=D[o+3];
  tmp[i]=2*(x*y+w*z);
  tmp[i+1]=1-2*(x*x+z*z);
  tmp[i+2]=2*(y*z-w*x);
  tmp[i+3]=P[b*3+1];
}

// Dorsiflex the forefoot around the ball of the foot before using the
// pelvis lift for any remaining heel or outside-edge contact. The ankle,
// toe pivot and planted XZ coordinates stay fixed.
export function seatShoe(body,h,foot,lift,dt){
  if(globalThis.LITE)return 0;
  const {P,D,c}=body,f=h?B.RFoot:B.LFoot,i=3*f;
  const height=(P[i+4]-c.toeY+lift)/body.c.H;
  if(!c.build?.parts || !c.geo0 || (height>.11 && P[i+1]-c.ankleY+lift>.14))return lift;
  const points=(c.soles??=buildSoles(c))[h];
  row(P,D,f-1,0);row(P,D,f,4);row(P,D,f+1,8);
  const q=4*f;
  qinvmul(tmp,12,D,q,D,q+4);
  const flex=2*Math.atan2(tmp[12]*Math.sign(tmp[15]),Math.abs(tmp[15]));
  const limit=clamp(38*Math.PI/180+flex,0,.63);
  // As a jumping foot descends, roll the front of the shoe towards
  // level before the toe box reaches the court. Track uses metres per
  // 60 Hz reference step, independent of the display refresh rate.
  const descent=-(foot.track?.[4]??0)/c.H;
  const prepare=smooth(.11,.009,height)*smooth(.001,.013,descent);
  const pitch=Math.atan2(-tmp[10],tmp[9]);
  const budget=clamp(flex-(foot.motion.toePitch??flex)+13*dt,0,limit);
  let angle=clamp((pitch+.08)*prepare,0,budget),low=0;
  // The shin and ankle rows do not change when the toes flex. Keep their
  // partial dot product for the second pass, in the original vertex order.
  const cache=foot.baseHeight?.length===points.length/12 ? foot.baseHeight :
    (foot.baseHeight=new Float64Array(points.length/12));
  const a0=tmp[0],a1=tmp[1],a2=tmp[2],a3=tmp[3];
  const b0=tmp[4],b1=tmp[5],b2=tmp[6],b3=tmp[7];
  const t0=tmp[8],t1=tmp[9],t2=tmp[10],t3=tmp[11];
  for(let j=0,n=0;j<points.length;j+=12,n++){
    const base=cache[n]=a0*points[j]+a1*points[j+1]+a2*points[j+2]+a3*points[j+3]+
      b0*points[j+4]+b1*points[j+5]+b2*points[j+6]+b3*points[j+7];
    const fixed=t0*points[j+8]+t3*points[j+11]+base;
    // y(t) = fixed + a cos(t) + b sin(t). Use the first upward
    // crossing, in tan(t/2), or stop at the joint's safe limit.
    const y=points[j+9],z=points[j+10];
    const a=t1*y+t2*z,b=t1*z-t2*y;
    low=Math.min(low,fixed+a);
    const gap=fixed+a+lift;
    if(gap>=0 || b<.003)continue;
    const root=Math.sqrt(Math.max(0,b*b-gap*(gap-2*a)));
    angle=Math.max(angle,Math.min(limit,2*Math.atan(-gap/(b+root))));
  }
  if(!angle)return Math.max(lift,-low);
  qaxis(tmp,12,1,0,0,-angle);
  qmul(D,q+4,D,q+4,tmp,12);qnorm(D,q+4);
  qinvmul(foot.motion.toe,0,D,q,D,q+4);
  row(P,D,f+1,8);
  let raise=lift;
  for(let j=0,n=0;j<points.length;j+=12,n++){
    const y=cache[n]+tmp[8]*points[j+8]+tmp[9]*points[j+9]+tmp[10]*points[j+10]+tmp[11]*points[j+11];
    raise=Math.max(raise,-y);
  }
  return raise;
}
