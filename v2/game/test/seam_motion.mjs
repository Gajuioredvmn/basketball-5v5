// Exercise actual packed uniforms with both kernels. Move the clavicles
// between spring steps, including a replay of the very same draw. A
// shoulder correction must not feed back into cloth or the next draw.
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import scalar,{vector} from '../src/seam-kernel.js';
import {prepareSeams,resolve,followSeams} from '../src/seams.js';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';

const engines=[scalar,vector].map(s=>new WebAssembly.Module(Buffer.from(s,'base64')));
const teams=readdirSync(new URL('../../assets/',import.meta.url))
  .filter(f=>/^pro_[ckqphjny](?:[1-9]|10)\.bin$/.test(f))
  .map(f=>f.slice(4,-4)).concat('k2');
assert(teams.length>=60);
const vector3=(x,y,z)=>({toArray(a,i){a.set([x,y,z],i)}});
const ball=vector3(0,-2,0);
let lifted=0,cleared=0,full=0;
for(const id of teams){
  const {attrs,index,rig}=await courtRig(id);
  const n=rig.n,first=attrs.aCl.array.findIndex((x,j)=>j%4===0 && x===192)/4;
  const cloth={first,count:n-first};
  const geo0={attributes:{...attrs,position:{...attrs.position,count:n}},index:{array:index,count:index.length}};
  const c={geo0,build:rig,H:rig.H,jp:new Float32Array(rig.jp.flat())};
  const data=new Float32Array(832);
  for(let m=0;m<52;m++)for(let i=0;i<4;i++)data[16*m+5*i]=1;
  const u={uSway:{value:vector3(.001,.002,-.001)},uHem:{value:{z:0,w:0}}};
  const [base,fast]=engines.map(program=>({
    c,cloth,mat:{userData:{u}},sk:{data},contact:prepareSeams(c,cloth,program),
    clothAttr:{array:new Int16Array(n*3)},contactAttr:{array:new Int16Array(n*3)},uploadFabric(){}
  }));
  function pose(m,side,t){
    const [x,y]=rig.jp[side?11:7];
    const a=t*(side?-1:1),cs=Math.cos(a),s=Math.sin(a);
    data.set([cs,s,0,0,-s,cs,0,0,0,0,1,0,x*(1-cs)+y*s,y*(1-cs)-x*s,0,1],16*m);
  }
  for(const side of [0,1]){
    const bones=side?[10,11,47,48,49]:[6,7,44,45,46];
    for(const m of bones)pose(m,side,0);
    for(const b of [base,fast])resolve(b,ball);
    assert.equal(fast.contact.active,base.contact.active,id);
    assert.deepEqual(fast.contactAttr.array,base.contactAttr.array,id);
    full+=+!!fast.contact.active;
    const original=fast.clothAttr.array.slice(),prior=fast.contactAttr.array.slice();
    for(const m of bones)pose(m,side,.65);
    for(const b of [base,fast])followSeams(b,ball);
    assert.deepEqual(fast.contactAttr.array,base.contactAttr.array,id);
    const draw=fast.contactAttr.array.slice();
    if(draw.some((x,j)=>x!==prior[j]))lifted++;
    followSeams(fast,ball);
    assert.deepEqual(fast.contactAttr.array,draw,id);
    assert.deepEqual(fast.clothAttr.array,original,id);
    for(const m of bones)pose(m,side,0);
    followSeams(fast,ball);
    if(fast.contact.active>=0){
      assert.deepEqual(fast.contactAttr.array,prior,id);
      cleared++;
    }
  }
}
assert(lifted>0 && cleared>0 && full>0,[lifted,cleared,full]);
console.log(teams.length,'rigs, matched both seam kernels', {full,lifted,cleared});
