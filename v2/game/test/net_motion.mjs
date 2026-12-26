// The reference covers all knot positions and velocities in 9fd90f9.
// Include ball, swinging forearm, tilt, kick, follow-through and settling.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Net} from '../src/net.js';
import {RIM_H,BASKET_X} from '../src/const.js';

const hash=createHash('sha256'),random=Math.random;
let coordinates=0;
try {
  for(const side of [-1,1])for(const hz of [30,60,90,120,240])for(const offset of [-.08,0,.09]){
    const cx=side*BASKET_X, net=new Net(side,{add(){}});
    for(let i=0;i<hz*2.5;i++){
      const t=i/hz,ball={pos:{x:cx+offset,y:RIM_H+1.2-5*t,z:.04*Math.sin(14*t)}};
      const arm=[[cx+.09,RIM_H+.18-.89*t,.14*Math.sin(10*t),.1]];
      let seed=108+i;
      Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
      if(i===Math.floor(.25*hz))net.kick(3);
      net.step(1/hz,ball,.04*Math.sin(20*t)*Math.exp(-t),arm);
      hash.update(net.p);hash.update(net.v);
      coordinates+=net.p.length;
    }
    net.cord.geometry.dispose();net.knot.geometry.dispose();
    net.knot.material.dispose();
  }
} finally {
  Math.random=random;
}
assert.equal(hash.digest('hex'),'135c48f51ab55ac8c17a87dfb6f523160cf09d2acb040c231ea9fb63a6254235');
console.log('Net motion matched for',coordinates,'coordinates and velocities');
