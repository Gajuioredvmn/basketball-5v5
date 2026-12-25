// A flexion plane for an overhead reach. The hand can pronate to catch the
// ball without folding the elbow behind the shoulder. Work in thorax space
// so this also follows a turn, a left-handed takeoff or the opposite basket.
import {B, smooth} from './skel.js';

export function overheadPole(body, hand, x, y, z, out) {
  const {P}=body, m=body.sk.data;
  const c=B.UpperChest*16, shoulder=3*(hand?B.RArm:B.LArm);
  const dx=x-P[shoulder],dy=y-P[shoulder+1],dz=z-P[shoulder+2];
  const reach=Math.hypot(dx,dy,dz);
  if(reach<1e-5)return false;
  const up=(dx*m[c+4]+dy*m[c+5]+dz*m[c+6])/reach;
  const high=smooth(.24,.92,up);
  // Low hands put the elbow below the wrist. During elevation the elbow
  // opens laterally and then forward as the hand travels above the head.
  const lateral=(hand?-1:1)*(.66+.21*high);
  const forward=-.30+.94*high, lower=1-.92*high;
  for(let j=0;j<3;j++){
    out[j]=lateral*m[c+j]+forward*m[c+8+j]-lower*m[c+4+j];
  }
  return true;
}

// During the last dribble into a pull-up, the support hand travels forward
// and around the lead thigh before it meets the ball. Keep the wrist on
// the shooting side free. Work in the chest frame during a change of yaw.
export function gatherGuide(actor,h) {
  const a=actor.an.act, b=actor.bl;
  if(!a?.pullUp || !b.on || b.fly || h!==(a.mir?1:0))return false;
  const {P,sk}=actor.body,c=B.UpperChest*16,M=sk.data,sg=h?-1:1;
  const k=actor.body.c.H/2.14;
  const low=1-smooth(.26,.48,(b.y-P[1])/k);
  if(!low)return false;
  const w=(h?B.RHand:B.LHand)*3;
  const dx=P[w]-P[0],dy=P[w+1]-P[1],dz=P[w+2]-P[2];
  const along=(i)=>(dx*M[c+i]+dy*M[c+1+i]+dz*M[c+2+i])/k;
  const u=along(0)*sg,v=along(4),f=along(8);
  const wn=smooth(.42,.08,u);
  const side=sg*Math.max(0,.109-u)*low;
  const up=Math.max(0,.16-v)*low*wn;
  const out=Math.max(0,.39-f)*low*wn;
  if(Math.abs(side)+up+out<.001)return false;
  const goal=j=>P[w+j]+k*(side*M[c+j]+up*M[c+4+j]+out*M[c+8+j]);
  // Constrain the plane of flexion too. Moving just the wrist leaves
  // the elbow behind the ribs as the torso swings around the ball.
  const previous=actor.pole,weight=actor.poleW;
  const pole=actor.guidePole || (actor.guidePole=new Float32Array(3));
  for(let i=0;i<3;i++)pole[i]=sg*.82*M[c+i]-.63*M[c+4+i]-.18*M[c+8+i];
  actor.pole=pole;actor.poleW=.91*low*wn;
  actor.armIK(h,goal(0),goal(1),goal(2));
  actor.pole=previous;actor.poleW=weight;
  return true;
}
