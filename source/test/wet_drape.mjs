// Compare the same pose across moisture states on the actual packed uniforms.
// Offsets are in world metres, before conversion to the GPU's signed shorts.
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {Fabric} from '../src/fabric.js';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';

const ids=readdirSync(new URL('../../assets/',import.meta.url))
  .filter(f=>/^pro_[ckqp]\d\.bin$/.test(f)).map(f=>f.slice(4,6)).concat('k2');
assert.equal(ids.length,20);
function pose(t){
  const m=new Float32Array(16*56),c=Math.cos(t),s=Math.sin(t);
  for(let i=0;i<56;i++)m.set([1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1],i*16);
  return m;
}
const kit=new Float32Array(5),upright=pose(0),lean=pose(.68);
const dry={x:0,y:0,z:0,w:0},wet={x:1,y:1,z:1,w:1};
const ranges={collar:[],hip:[],cuff:[],lean:[]};
for(const id of ids){
  const {attrs,index,rig,lowDetail}=await courtRig(id);
  const g=new Fabric(attrs,index,rig.jp.flat(),rig.H);
  g.court(lowDetail());
  const collar=[],trunk=[],hips=[],cuffs=[];
  for(let n=0;n<g.count;n++){
    const j=3*(g.first+n),x=Math.abs(g.p[j])/g.k,y=g.p[j+1]/g.k,z=g.p[j+2]/g.k;
    if(g.regions[n]){
      if(y<.8)cuffs.push(3*n);
      if(y>.934 && y<1.104 && x>.142)hips.push(3*n);
    }else if(x<.1 && z>0){
      if(y>1.54 && y<1.665)collar.push(3*n);
      if(y>1.17 && y<1.31)trunk.push(3*n);
    }
  }
  function settle(m,w){
    g.wet=w;g.reset();
    for(let i=0;i<10;i++)g.step(m,kit,null);
    assert(g.offset.every(v=>Number.isFinite(v)&&Math.abs(v)<.06201),id);
    return g.offset.slice();
  }
  const mm=(group,f)=>1000*group.reduce((s,i)=>s+f(i),0)/group.length;
  const rest=settle(upright,dry),soaked=settle(upright,wet);
  const drop=group=>mm(group,i=>rest[i+1]-soaked[i+1]);
  ranges.collar.push(drop(collar));ranges.hip.push(drop(hips));
  const drift=mm(cuffs,i=>Math.hypot(...[0,1,2].map(j=>rest[i+j]-soaked[i+j])));
  ranges.cuff.push(drift);
  assert(drop(collar)>3 && drop(collar)<9 && drop(hips)>1 && drop(hips)<5 && drift<.5,id);
  const forward=settle(lean,dry),close=settle(lean,wet);
  const cling=mm(trunk,i=>(forward[i+2]-close[i+2])*Math.cos(.68)-
    (forward[i+1]-close[i+1])*Math.sin(.68));
  ranges.lean.push(cling);
  assert(cling>6 && cling<18,id);

  // Replay supplies independent interpolated channels. Crossing a LOD and
  // returning to dry must not leave any player's previous grip in the solve.
  const sample={...dry};
  for(const key of Object.keys(sample)){
    g.wet=sample;sample[key]=.65;
    g.detail(true);g.step(upright,kit,null,1/30);
    const grip=g.mobility.slice();
    assert(grip.some((f,i)=>f<g.dryMobility[i]),id+' '+key);
    assert(grip.every((f,i)=>!!g.nodes[i].region===(key==='w') || f===g.dryMobility[i]),id);
    g.detail(false);g.step(lean,kit,null);
    assert.deepEqual(g.mobility,grip);
    sample[key]=0;
  }
  assert.deepEqual(settle(upright,sample),rest,id);
}
console.log(ids.length,'players, wet vs dry (min/max mm)');
for(const [part,r] of Object.entries(ranges))
  console.log(part,Math.min(...r).toFixed(2),Math.max(...r).toFixed(2));
