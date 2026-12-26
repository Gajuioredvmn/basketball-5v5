// Compare every output bit, including the floating point offsets *before*
// conversion to a packed GPU attribute. Both solvers run the same timeline.
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import scalar,{vector} from '../src/fabric-kernel.js';
import {Fabric} from '../src/fabric.js';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';

const engines=[scalar,vector].map(s=>new WebAssembly.Module(Buffer.from(s,'base64')));
const ids=readdirSync(new URL('../../assets/',import.meta.url))
  .filter(f=>/^pro_[ckqp]\d\.bin$/.test(f)).map(f=>f.slice(4,6)).concat('k2');
assert.equal(ids.length,20);
let checked=0;
for(const id of ids){
  const {attrs,index,rig,lowDetail}=await courtRig(id);
  const low=lowDetail();
  const [base,fast]=engines.map(module=>{
    const g=new Fabric(attrs,index,rig.jp.flat(),rig.H);
    g.court(low);
    g.prepare(module);
    return g;
  });
  const M=new Float32Array(1024),kit=new Float32Array(5),ball=new Float32Array(3);
  for(let i=0;i<28;i++){
    const yaw=1.6*Math.sin(i*.39);
    const x=Math.sin(i*.55)*.12+(i<13?-10.2:11),z=(i-14)*.058;
    for(let j=0;j<56;j++){
      const a=yaw+.1*Math.sin(.54*i+j*.23),c=Math.cos(a),s=Math.sin(a);
      M.set([c,0,s,0,0,1,0,0,-s,0,c,0,x,.2*Math.sin(i*.44),z,1],j*16);
    }
    for(let j=0;j<5;j++)kit[j]=Math.cos(.48*i+j)*.031;
    ball.set([x-.08,1.34,z+.13]);
    for(const g of [base,fast]){
      g.detail(i%7<4);
      if(i===19)g.reset();
      g.step(M,kit,i%3?ball:null,[1/30,1/60,1/90,1/120,1/240][i%5]);
    }
    assert.deepEqual(fast.packed,base.packed,id+' packed '+i);
    assert.deepEqual(fast.offset,base.offset,id+' float '+i);
    checked+=base.list.length*3;
  }
}
console.log('Matched scalar and SIMD float and packed offsets for',ids.length,'players,',checked,'updates');
