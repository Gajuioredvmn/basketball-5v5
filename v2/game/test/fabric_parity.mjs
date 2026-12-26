// The packed vertex offsets are the data actually sent to both render meshes.
// The reference was made using the JS solver at d83fa26. Each digest covers
// both LODs, resets, long frames, moving skin, ball contact and cloth sway.
import {createHash} from 'node:crypto';
import {readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {Fabric} from '../src/fabric.js';

const expected={
  c1:'46b04910dca410270e270cff67e66bc788ba608b7ebb37f73253ed4884ee2fda',
  c2:'288ead8d5ed5ac56fcab5544e7f6b9fbf2db17b721da7bc791734aa49731d980',
  k1:'93495e207b4daf53b41472a59421126b854010e078e55ca92d5f287060fa6621',
  p1:'75beb37a49a45667f81011a3749620fa8f2c65e977bd3d754d2086167bec93f6',
  p2:'f54d99d9d87f9f9a2bed279608dacee632e09ff1c855cb9ca640fe781ed7e3f4',
  p3:'4519bd14d9fc4af1f0797f697ff4e39c7e9c8fff857b210deddf329072699142',
  p4:'6eb95487eb082258551b70f0014beb3547aa8cd60cf9d9211df11a06ca3d2709',
  p5:'464e047741f2cfc3343f35dad8e1fb00811cd9db38db73b51092ec36d88dbde5',
  p6:'d302d2b011b5fb59554f857580d8ca300752a2f0b78eb1bf2c1467b790485f15',
  p7:'f7cebaf5d370f1050cc0e2c100b5e5089cf88a58bfbed27f0fbb9754dd7bb638',
  p8:'c9c4b2ed6c8b2ff7df12cc0bc10b1e6bd923eb66a2ec952b7ec6899de6e259ae',
  q1:'66f230dc569fc44ecb7c461ee38ffb0c458636b02a253389eafedb9164ef5c0b',
  q2:'a0d99cecd10a7635db93888c571883b1c43db6b3922052e1ea31264313fc15f2',
  q3:'4d501f270dd28125de04986cb40e1f7b38841b90397579c389c849dbc62a9536',
  q4:'069bf891cb62046757195ccc8f2d39bf1ed34297250c7ca6c087aca658abd46a',
  q5:'20fc32cf831fd54d1c3d51a3d4426527ad33b22f62cbe0ba01174f341dd79a7b',
  q6:'dcc3a29110f6095c245bfe6e9d2790f9e264faf84b582154b97b9d7c554cad2f',
  q7:'4476efb1dbf5c0c79ef9d3ff28cce8df38cd0c602c089410c2217b4e980cb094',
  q8:'3d1e5c97dbf7f062c560097b00b99b50bf3814c91612e47f9a24878aeeab7624',
  k2:'5979c8ce539d46a9831cddf03f0f139c4b9c90ff9e39937eb76d0ca7296d55f2',
};
const ids=readdirSync(new URL('../../assets/',import.meta.url))
  .filter(f=>/^pro_[ckqp]\d\.bin$/.test(f)).map(f=>f.slice(4,6)).concat('k2');
assert.equal(ids.length,20);
let samples=0;
for(const id of ids){
  const {attrs,index,rig,lowDetail}=await courtRig(id);
  const garment=new Fabric(attrs,index,rig.jp.flat(),rig.H);
  garment.court(lowDetail());
  const M=new Float32Array(1024),kit=new Float32Array(5),ball=new Float32Array(3);
  const digest=createHash('sha256'),packed=new Int16Array(garment.count*3);
  for(let i=0;i<36;i++){
    for(let q=0;q<56;q++){
      const t=Math.sin(i/7+q*.45)*.24,c=Math.cos(t),s=Math.sin(t);
      M.set([1,0,0,0,0,c,s,0,0,-s,c,0,Math.sin(i/30)*4,Math.sin(i/6)*.3,Math.cos(i/40)*3,1],q*16);
    }
    for(let q=0;q<5;q++)kit[q]=.02*Math.cos(q+i/5);
    ball.set([M[12]+.11,M[13]+1.3,M[14]+.18]);
    if(i===8)garment.reset();
    garment.detail(i%11<6);
    const out=garment.step(M,kit,i%4?ball:null,i===17?.14:i%2?1/60:1/30);
    for(const n of garment.list)for(let j=n*3;j<n*3+3;j++){
      samples++;
      packed[j]=Math.round(out[j]*32767);
    }
    assert.deepEqual(garment.packed,packed,id+' frame '+i);
    digest.update(packed);
  }
  assert.equal(digest.digest('hex'),expected[id],id);
}
console.log('Matched original cloth offsets for',ids.length,'players and',samples,'coordinate updates');
