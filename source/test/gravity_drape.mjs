// Load both teams from the release assets. Compare the cloth to the same
// skinned pattern with no displacement, in world metres.
import {readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {Fabric} from '../src/fabric.js';

const ids=readdirSync(new URL('../../assets/',import.meta.url))
  .filter(f=>/^pro_[ckqp]\d\.bin$/.test(f)).map(f=>f.slice(4,6));
ids.push('k2');
assert.equal(ids.length,20);
const kit=new Float32Array(5);
function pose(tilt){
  const M=new Float32Array(56*16);
  for(let i=0;i<56;i++){
    const t=tilt(i),c=Math.cos(t),s=Math.sin(t);
    M.set([1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1],16*i);
  }
  return M;
}
const standing=pose(()=>0),lean=pose(()=>.68);
const ranges=[[],[],[]];
for(const id of ids){
  const {attrs,index,rig}=await courtRig(id);
  const cloth=new Fabric(attrs,index,rig.jp.flat(),rig.H);
  const {p,k,first,regions,sw}=cloth;
  const front=[],cuffs=[],fixed=[];
  for(let i=0;i<cloth.count;i++){
    const j=i+first,h=p[j*3+1]/k;
    if(regions[i]){
      if(sw[4*j+1]>204 && Math.abs(p[3*j])>.085*k)cuffs.push(3*i);
    }else{
      if(h>1.17 && h<1.31 && p[3*j+2]>.051*k)front.push(3*i);
      if(h>1.69)fixed.push(3*i);
    }
  }
  assert(front.length && cuffs.length && fixed.length);
  const avg=(arr,x,d)=>arr.reduce((sum,i)=>sum+x[i+d],0)/arr.length;
  function settle(M){
    cloth.reset();
    for(let i=0;i<18;i++)cloth.step(M,kit,null);
    assert(cloth.offset.every(v=>Number.isFinite(v)&&Math.abs(v)<.06201),id);
    return cloth.offset.slice();
  }
  const rest=settle(standing),forward=settle(lean);
  const down=-avg(front,rest,1),hem=-avg(cuffs,rest,1);
  // Project the extra slack onto the front of the tilted body.
  const away=avg(front,forward,2)*Math.cos(.68)-avg(front,forward,1)*Math.sin(.68)-avg(front,rest,2);
  for(const [i,x] of [down,hem,away].entries())ranges[i].push(x*1000);
  assert(down>.007 && hem>.007 && away>.008,JSON.stringify({id,down,hem,away}));
  assert(fixed.every(i=>!cloth.slack[i/3] && !cloth.free[i/3]),id);
  // A stop must settle, without one-frame pops or a permanent lean.
  const prev=cloth.offset.slice();
  for(let i=0;i<36;i++){
    const now=cloth.step(standing,kit,null);
    for(let j=0;j<now.length;j++)if(Math.abs(now[j]-prev[j])>1.05/60+.00001)assert.fail(id);
    prev.set(now);
  }
  assert(Math.abs(avg(front,prev,2)-avg(front,rest,2))<.0035,id);
  for(const hz of [30,60,120,240]){
    cloth.suspend(standing,1/hz,true);
    const raised=pose(i=>i===14?-.97:0);
    for(let i=0;i<hz/2;i++)cloth.suspend(raised,1/hz,false);
    assert(cloth.hang[4]<-.024 && cloth.hang[7]===0,id);
  }
}
console.log(ids.length,'players, mm per test (shirt down, cuffs down, leaning clearance)');
for(const r of ranges)console.log(Math.min(...r).toFixed(1),Math.max(...r).toFixed(1));
