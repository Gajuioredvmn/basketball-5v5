// Two players chasing the same missed shot, including diagonal approaches.
import assert from 'node:assert/strict';
import {spaceRebounds} from '../src/court-contact.js';

function jumper(x,z,k,frames,tx,tz){
  return {action:'rebound',pos:{x,z},A:{k,an:{f:100,act:{
    key:100+frames,tgt:{x:tx,z:tz,yaw:.32},ev:{grab:100+frames}
  }}}};
}
const target=p=>p.A.an.act.tgt;
const eps=1e-8;
for(const theta of [0,.69,Math.PI/2,2.9,-1.5]){
  for(const delta of [-.22,0,.24]){
    const u=Math.cos(theta),v=Math.sin(theta);
    const a=jumper(-u,-v,1.08,5,0,0),b=jumper(u,v,1.01,9,-v*delta,u*delta);
    const x=target(a),y=target(b);
    spaceRebounds([a,b]);
    const dx=y.x-x.x,dz=y.z-x.z;
    assert.ok(Math.abs(Math.hypot(dx,dz)-.395*(1.08+1.01))<eps);
    assert.ok(dx*u+dz*v>0);
    assert.ok(Math.abs(u*dz-v*dx-delta)<eps);
    assert.ok(Math.abs(x.x*u+x.z*v)<Math.abs(y.x*u+y.z*v));
    assert.equal(x.yaw,.32);
    const snapshot=[x.x,x.z,y.x,y.z];
    for(let i=0;i<12;i++)spaceRebounds([b,a]);
    assert.ok([x.x,x.z,y.x,y.z].every((n,i)=>Math.abs(n-snapshot[i])<eps));
  }
}
for(const skip of ['hidden','late','separate','jump shot','vertical']){
  const a=jumper(-.5,0,.89,8,0,0),b=jumper(.5,0,1,5,0,0);
  if(skip==='hidden')b.hidden=true;
  if(skip==='late')a.A.an.f=110;
  if(skip==='separate')target(a).z=-1;
  if(skip==='jump shot')b.action='shoot';
  if(skip==='vertical')a.A.an.act.tgt={yaw:0};
  const copy=structuredClone([a,b]);
  spaceRebounds([a,b]);
  assert.deepEqual([a,b],copy);
}
console.log('Rebound destinations separated without changing yaw or lateral travel');
