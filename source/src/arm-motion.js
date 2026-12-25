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
