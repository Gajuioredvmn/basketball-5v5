import {B, qrot, qbetween, qmul, qnorm, qaxis} from './skel.js';
import {BALL_R} from './const.js';

const q=new Float64Array(16),pole=new Float32Array(3);
// Keep the index extended, the other fingers flexed by progressively
// different amounts. These are the two phalange channels per digit.
const relaxed=[.04,-.46,.11,.15,.24,.32,.4,.5,.31,.34,.45,.47,.025];
const spinPose=[.21,-.25,.19,.25,.03,.85,1.13,1.24,.04,1.14,1.31,1.26,.064];

// The menu clip originally presented the ball on the open palm. Anchor
// it to the actual highest point on the skinned index pad after wrist IK.
export function spinOnFinger(actor,yaw,dt){
  const b=actor.body,{D,P,c}=b,k=c.H/1.9;
  const sx=P[33],sy=P[34],sz=P[35],sn=Math.sin(yaw),cs=Math.cos(yaw);
  const phase=actor.spinTime=(actor.spinTime||0)+dt;
  const out=k*(.182+.013*Math.sin(phase*1.9)),ahead=k*(.29+.012*Math.cos(phase*1.5));
  pole[0]=-.40*cs+.06*sn;pole[1]=-.92;pole[2]=.40*sn+.06*cs;
  actor.pole=pole;actor.poleW=1;actor.rimBasis=1;
  actor.armIK(1,sx-out*cs+ahead*sn,sy+k*(.082+.014*Math.sin(phase*2.3)),sz+out*sn+ahead*cs);
  // The original off-hand followed the earlier two-hand toss across the
  // face. Let the upper arm hang and the relaxed palm settle near the ribs.
  const drift=k*(.019*Math.cos(phase*1.8)-.128);
  const front=k*(.26+.014*Math.sin(phase*1.6));
  pole[0]=.65*cs-.25*sn;pole[1]=-.86;pole[2]=-.65*sn-.25*cs;
  actor.palmTo(0,P[21]+drift*cs+front*sn,P[22]-.31*k,
    P[23]-drift*sn+front*cs,-sn,-.055,-cs);
  actor.pole=actor.poleW=actor.rimBasis=null;
  b.fp[0].set(relaxed);
  for(let i=0;i<4;i++){
    const curl=.072*Math.sin(phase*2.35-i*.38);
    b.fp[0][4+i]+=curl;
    b.fp[0][8+i]+=.084*Math.sin(phase*2.35-i*.38-.32);
  }
  // Align hand and forearm, then roll the palm slightly towards the face.
  const hand=B.RHand*4;
  qrot(q,0,D,hand-4,-1,0,0);
  // Keep some of the forearm direction in the wrist extension. The
  // skinned fingertip still determines the exact ball centre below.
  const dx=.036+.26*q[0],dy=1+.26*q[1],dz=.035+.26*q[2];
  const inv=1/Math.hypot(dx,dy,dz);
  qbetween(q,4,q[0],q[1],q[2],dx*inv,dy*inv,dz*inv);
  qmul(D,hand,q,4,D,hand-4);
  qrot(q,0,D,hand,0,-1,0);
  const roll=Math.atan2(q[2],q[0])+yaw-.34;
  qaxis(q,4,0,1,0,roll);
  qmul(D,hand,q,4,D,hand);qnorm(D,hand);
  b.fp[1].set(spinPose);
  b.fp[1][0]+=.045*Math.sin(phase*2.5);
  for(let i=1;i<4;i++){
    b.fp[1][4+i]+=.058*Math.sin(phase*2.8+i*.6);
    b.fp[1][8+i]+=.085*Math.sin(phase*2.8+i*.6-.25);
  }
  b.skin();
  const attr=c.geo0.attributes,pos=attr.position.array,J=attr.skinIndex.array,W=attr.skinWeight.array;
  const M=b.sk.data;
  let top=-Infinity,x=0,z=0;
  for(const i of actor.S.hand[1].surface){
    if(J[4*i]!==37 && J[4*i]!==36)continue;
    const u=pos[3*i],v=pos[3*i+1],w=pos[3*i+2];
    let px=0,py=0,pz=0;
    for(let j=4*i;j<4*i+4 && W[j];j++){
      const m=16*J[j],weight=W[j]/255;
      px+=weight*(M[m]*u+M[m+4]*v+M[m+8]*w+M[m+12]);
      py+=weight*(M[m+1]*u+M[m+5]*v+M[m+9]*w+M[m+13]);
      pz+=weight*(M[m+2]*u+M[m+6]*v+M[m+10]*w+M[m+14]);
    }
    if(py>top){top=py;x=px;z=pz}
  }
  if(Number.isFinite(top)){
    actor.bl.x=x;actor.bl.y=top+BALL_R;actor.bl.z=z;
  }
}
