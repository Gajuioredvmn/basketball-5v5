// Measure the visible cut in chest space, independent of the camera or
// the player's height. Also include the inward binding in the stop test.
import {readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {Fabric} from '../src/fabric.js';

const ids=readdirSync(new URL('../../assets/',import.meta.url))
  .filter(f=>/^pro_[ckqp]\d\.bin$/.test(f)).map(f=>f.slice(4,6));
ids.push('k2');
assert.equal(ids.length,20);
const kit=new Float32Array(5);
function pose(pitch,arm=0,joints){
  const M=new Float32Array(56*16);
  for(let i=0;i<56;i++){
    const lift=arm && arm<=i && i<arm+3;
    const a=lift?-1.61:pitch,c=Math.cos(a),s=Math.sin(a);
    const y=lift?joints[arm*3+1]:0,z=lift?joints[arm*3+2]:0;
    M.set([1,0,0,0,0,c,s,0,0,-s,c,0,0,y-c*y+s*z,z-s*y-c*z,1],i*16);
  }
  return M;
}
const standing=pose(0),lean=pose(.61);
const ranges=[[],[],[]];
for(const id of ids){
  const {attrs,index,rig}=await courtRig(id);
  const sim=new Fabric(attrs,index,rig.jp.flat(),rig.H);
  const {p,first,k}=sim,trim=attrs.aCl.array;
  const centre=[],band=[],straps=[];
  for(let i=first;i<p.length/3;i++){
    const j=(i-first)*3,y=p[i*3+1]/k,z=p[i*3+2]/k,x=Math.abs(p[i*3]/k);
    if(y>1.61 && x<.12 && z>0 && trim[4*i+1]>=190){
      band.push(j);
      if(x<.02)centre.push(j);
    }
    if(y>1.798 && x>.123 && Math.abs(z+.043)<.02)straps.push(j);
  }
  assert(centre.length>=4 && band.length>=30 && straps.length>=4,id);
  function settle(M){
    sim.reset();
    for(let j=0;j<8;j++)sim.step(M,kit,null);
    return sim.offset.slice();
  }
  const mean=(ids,a,M,b)=>ids.reduce((v,i)=>v+(a[i]*M[b]+a[i+1]*M[b+1]+a[i+2]*M[b+2]),0)/ids.length/k;
  const rest=settle(standing),forward=settle(lean);
  const shift=mean(centre,forward,lean,56)-mean(centre,rest,standing,56);
  const travel=shift-(mean(straps,forward,lean,56)-mean(straps,rest,standing,56));
  const stopped=sim.step(standing,kit,null).slice();
  const lag=mean(centre,stopped,standing,56)-mean(centre,rest,standing,56);
  for(let j=0;j<44;j++)sim.step(standing,kit,null);
  assert(Math.abs(mean(centre,sim.offset,standing,56)-mean(centre,rest,standing,56))<.002,id);
  const l=settle(pose(0,7,sim.jp)),r=settle(pose(0,11,sim.jp));
  const pull=mean(centre,l,standing,48)-mean(centre,r,standing,48);
  for(const [i,value] of [travel,lag,pull].entries())ranges[i].push(value*1000);
  assert(travel>.009 && lag>.002 && pull>.006,JSON.stringify({id,travel,lag,pull}));
}
console.log(ids.length,'players, mm per test (relative front opening, residual lag, opposite arm pulls)');
for(const r of ranges)console.log(Math.min(...r).toFixed(1),Math.max(...r).toFixed(1));
