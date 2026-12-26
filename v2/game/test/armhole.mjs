// A hole in the flank can be seen through a loose jersey without any
// intersecting triangles. Check the exported cut at both side seams
// against the low point of the binding at full overhead reach.
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {Fabric} from '../src/fabric.js';

const ids=readdirSync(new URL('../../assets/',import.meta.url))
  .filter(file=>/^pro_[ckqp]\d\.bin$/.test(file)).map(file=>file.slice(4,6));
ids.push('k2');
assert.equal(ids.length,20);
function edgeVertices(rig,index,part){
  const edges=new Set();
  for(const [name,[start,n]] of Object.entries(rig.parts)){
    if(!name.includes(part))continue;
    for(let i=3*start;i<3*(start+n);i+=3){
      for(let j=0;j<3;j++){
        const a=index[i+j],b=index[i+(j+1)%3];
        if(!edges.delete(b*rig.n+a))edges.add(a*rig.n+b);
      }
    }
  }
  return new Set(Array.from(edges,e=>e%rig.n));
}
let smallest=Infinity;
for(const id of ids){
  const {attrs,index,rig}=await courtRig(id);
  const fabric=new Fabric(attrs,index,rig.jp.flat(),rig.H);
  const skin=edgeVertices(rig,index,'Upper body'),trim=edgeVertices(rig,index,'Jersey');
  const p=attrs.position.array,k=rig.H/2.14;
  // From above the front binding must cover the cropped sternum.
  // Under a two-hand dunk this extension must follow the waist, not
  // the elevated shoulders and upper chest.
  const sternum=Array.from(skin).filter(i=>Math.abs(p[3*i])<.11*k &&
    p[3*i+2]>.037*k && p[3*i+1]<1.38*k);
  assert(sternum.length>=8,id+' short sternum');
  for(const i of sternum){
    const b=4*i,w=attrs.skinWeight.array,j=attrs.skinIndex.array;
    assert.equal(w[b]+w[b+1]+w[b+2]+w[b+3],255);
    assert(j[b]===1 && w[b]>=128 && !w[b+2] && !w[b+3],id+' chest pulled by shoulder');
  }
  for(const side of [-1,1]){
    const flank=Array.from(skin).filter(i=>side*p[3*i]>.13*k && side*p[3*i]<.22*k
      && Math.abs(p[3*i+2]+.034*k)<.04*k && p[3*i+1]<1.6*k);
    const opening=Array.from(trim).filter(i=>side*p[3*i]>.17*k && p[3*i+1]>1.49*k);
    assert(flank.length && opening.length,id);
    // Full closure uses .79 + .51 in Fabric. Measure the centre of the
    // rib cut by its median height to avoid weighting dense triangles.
    const bottom=Math.min(...opening.map(i=>p[3*i+1]-1.30*fabric.underarm[i-fabric.first]));
    const heights=flank.map(i=>p[3*i+1]).sort((a,b)=>a-b);
    const cover=bottom-heights[Math.floor(heights.length/2)];
    assert(cover>0,`${id} side ${side} exposes the rib cut at full reach`);
    smallest=Math.min(smallest,cover);
  }
}
console.log('Minimum median coverage at side seams (mm)',(1000*smallest).toFixed(1));
