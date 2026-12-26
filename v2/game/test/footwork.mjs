import assert from 'node:assert/strict';
import {footwork,swingStep} from '../src/footwork.js';
import {plant,slide,retreat} from '../src/footwork-curves.js';

const sets={low:{},def:{},dribL:{},dribR:{},ready:{},free:{}};
function drive(clip,sign,hz,yaw){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const b={root:new Float32Array(3),L:new Float32Array(16),c:{toeY:.05}};
  const side=clip===slide?sign*2.4:0,z=clip===retreat?-2:clip===plant?3:0;
  const a=clip===plant?sign*14:0;
  const anim={b,sets,root:{yaw},set:clip===slide?sets.low:sign>0?sets.dribL:sets.dribR,
    sim:{vx:c*side+s*z,vz:c*z-s*side,ax:c*a,az:-s*a},k:1,
    feet:[{lock:false},{lock:false}],goal:{yaw}};
  function tick(){
    b.root.fill(0);b.L.fill(0);
    for(let i=3;i<16;i+=4)b.L[i]=1;
    footwork(anim,1/hz);
    assert(b.root.every(Number.isFinite) && b.L.every(Number.isFinite));
  }
  tick();
  assert(!anim.stepLayer,'Cannot push off in midair');
  anim.feet[sign>0?1:0].lock=true;
  let min=0,reach=0,shift=0,twist=0;
  for(let i=0;i<Math.round(hz*.35);i++){
    tick();
    assert.equal(anim.stepLayer.clip,clip);
    const fixed=[0,b.c.toeY,0],target=[0,.16,0];
    swingStep(anim,sign<0?1:0,fixed);
    assert.deepEqual(fixed,[0,b.c.toeY,0]);
    swingStep(anim,sign<0?1:0,target);
    min=Math.min(min,b.root[1]);
    reach=Math.max(reach,sign*(c*target[0]-s*target[2]));
    shift=Math.max(shift,sign*(c*b.root[0]-s*b.root[2]));
    twist=Math.max(twist,sign*b.L[13]);
  }
  assert(min<-.015 && min>-.043 && reach>.018 && shift>.003 && twist>.003);
  anim.act={air:true};
  for(let i=0;i<hz/4;i++)tick();
  assert(!anim.stepLayer);
  return [min,reach,shift,twist];
}
for(const clip of [plant,slide,retreat]){
  const ref=drive(clip,1,60,0);
  for(const hz of [30,60,90,120,144,165,240]){
    for(const sign of [-1,1]){
      const values=drive(clip,sign,hz,2.18);
      values.forEach((x,i)=>assert(Math.abs(x-ref[i])<.004,JSON.stringify({hz,sign,values,ref})));
    }
  }
}
console.log('Blender footwork: both feet, rotated court, support, release and 7 refresh rates passed');
