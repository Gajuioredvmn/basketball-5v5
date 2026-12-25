// Compare the WebAssembly shipped by the court with the native audit on
// every frame that needed a correction. Run after verify_seams.cpp.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {Vector3,Vector4} from 'three';
import {resolve} from '../../src/seams.js';
import {courtRig} from './packed-surfaces.mjs';
const [, , root,results=root,...choose]=process.argv;
const rows=p=>fs.readFileSync(p,'utf8').trim().split('\n').map(x=>x.split(','));
let checked=0;
for(const id of choose.length?choose:fs.readdirSync(path.join(root,'clips'))){
  const folder=path.join(root,'clips',id);
  const {attrs,index,rig}=await courtRig(id);
  const first=attrs.aCl.array.findIndex((x,k)=>k%4===0&&x===192)/4;
  const jp=Float32Array.from(rig.jp.flat());
  const u={uSway:{value:new Vector3()},uHem:{value:new Vector4()}};
  const n=rig.n*3;
  const body={
    c:{geo0:{attributes:{...attrs,position:{...attrs.position,count:rig.n}},index:{array:index,count:index.length}},
       build:rig,jp,H:rig.H},
    sk:{data:new Float32Array(832)},mat:{userData:{u}},
    cloth:{first,count:rig.n-first},clothAttr:{array:new Int16Array(n)},contactAttr:{array:new Int16Array(n)}
  };
  const ball=new Vector3();
  let last,motion,cloth;
  const read=(name,T)=>{
    const b=fs.readFileSync(path.join(folder,name));
    return new T(b.buffer,b.byteOffset,b.byteLength/T.BYTES_PER_ELEMENT);
  };
  for(const [name,frame,,,,,,steps,skin,kit] of rows(path.join(results,id+'.csv'))){
    if(+steps===0)continue;
    if(name!==last){
      last=name;motion=read(name+'.f32',Float32Array);cloth=read(name+'.i16',Int16Array);
    }
    const a=frame*841,b=frame*3*body.cloth.count;
    body.sk.data.set(motion.subarray(a,a+832));
    u.uSway.value.fromArray(motion,a+832);u.uHem.value.z=motion[a+835];u.uHem.value.w=motion[a+836];
    body.clothAttr.array.set(cloth.subarray(b,b+3*body.cloth.count),3*first);
    resolve(body,ball.fromArray(motion,a+837));
    const label=[id,name,frame].join(' ');
    assert.equal(body.contact.active,+steps,label);
    const out=body.contactAttr.array;
    for(const [lo,hi,expected] of [[0,3*first,skin],[3*first,n,kit]]){
      let max=0;
      for(let i=lo;i<hi;i+=3)max=Math.max(max,out[i]**2+out[i+1]**2+out[i+2]**2);
      const value=Math.sqrt(max)*1000/32767;
      assert(Math.abs(value-expected)<.01,label+' '+value+' vs '+expected);
    }
    checked++;
  }
}
console.log(checked,'corrections matched the native audit');
