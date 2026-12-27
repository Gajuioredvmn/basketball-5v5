import {clamp,smooth} from './skel.js';

// A pass can arrive halfway through a cut. At the button press the
// receiver may already be braking below running speed. Use that last
// stride only for the immediate shot, never after a pivot or reversal.
export function gatherStep(p,az){
  let v=p.vel;
  const a=p.catchStride;
  if(!p.drib && !p.usedDrib && a && p.holdT<.34 &&
     (p.holdT<.18 || v.x*v.x+v.z*v.z>.36) && a.x*v.x+a.z*v.z>=0)v=a;
  else if(!p.drib && !(p.holdT<.45))return null;
  if(v.x*v.x+v.z*v.z<1.25**2)return null;
  const x=Math.sin(az),z=Math.cos(az);
  const forward=v.x*x+v.z*z,side=v.x*z-v.z*x;
  if(forward<-.55*Math.abs(side))return null;
  const tag=forward>Math.abs(side) ? 'p' : (p.lefty ? -side : side)<0 ? 'r' : 'l';
  return {tag,x:v.x,z:v.z};
}

// Keep the player's recorded grip, launch frame and meter. For extra
// range, spend more of the same windup loading the legs and less of it
// waiting in the air. Leave turnarounds and off-balance shots alone.
export function rangeShot(A,d,tag){
  const power=smooth(5.6,9.4,d)*(tag==='j' ? 1 : tag==='p' ? .82 : 0);
  const {load,off,rel,land}=A.ev;
  if(!power || !(A.from<off && load<off && off<rel && rel<land))return null;
  const u=(rel-off)/(land-off);
  // Some bigs already release almost at toe-off. Don't speed that up.
  const advance=power*clamp((u-.15)*.51,0,Math.min(.16,.29*u));
  const rise=u-advance;
  const fast=A.fast ? clamp(A.fast.to-A.from,0,off-A.from) : 0;
  const ground=off-A.from-fast+(fast ? fast/A.fast.r : 0);
  return {
    power,
    dip:clamp(load,A.from+Math.min(4,(off-A.from)*.45),off-1),
    windup:ground/(ground+advance*(land-off)),
    warp:[u,rise],
    drive:u/rise,
    recover:(1-u)/(1-rise)
  };
}

// Integrate any fraction of a tick that crosses a clip event at the new
// rate. Otherwise at 30 Hz the shortened rise can miss a whole frame.
export function rangeRate(A,f,dt){
  const {off,rel,land}=A.ev;
  const r=A.rangeForm,fast=A.fast;
  const step=30*dt;
  if(!step || f>=land)return A.spd;
  let t=step*A.spd,at=f;
  while(t>0 && at<land){
    let end,rate;
    if(at<off){
      const quick=fast && at<fast.to;
      end=quick ? Math.min(fast.to,off) : off;
      rate=(r?.windup??1)*(quick ? fast.r : 1)*(A.rush||1);
    }else if(!r){
      // A normal jumper has no range warp. Spend any time left after
      // the last planted frame at the original clip speed.
      break;
    }else if(at<rel){
      end=rel;rate=r.drive;
    }else{
      end=land;rate=r.recover;
    }
    const span=(end-at)/rate;
    if(t<=span)return (at-f+t*rate)/step;
    t-=span;
    at=end;
  }
  return (at-f+t)/step;
}

// Before toe-off, foot IK keeps the soles planted as the pelvis sinks.
// Unfold the ribs a little later than the hips so both palms and the ball
// sweep up together, with no edits to the recorded arm or finger poses.
export function rangeDrive(A,f){
  const {off}=A.ev,{dip,power}=A.rangeForm;
  return power*smooth(A.from,dip,f)*(1-smooth(dip,off,f));
}
