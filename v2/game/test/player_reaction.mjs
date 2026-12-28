import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {ROSTER} from '../src/roster.js';
import {PlayerReaction} from '../src/player-reaction.js';

// Build the game's JSON-backed expression table with the release loader.
const bundle=await build({entryPoints:[new URL('../src/face.js',import.meta.url).pathname],
  bundle:true,format:'esm',write:false,logLevel:'silent'});
const {Face,faceUniforms}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const players=ROSTER.flatMap((squad,team)=>squad.map(([model,,,num])=>({model,id:num+team*100})));
assert.equal(players.length,ROSTER.flat().length);
function rig(id,model){
  const r=new PlayerReaction(id),an={fresh:true,act:{c:{}},root:{yaw:0}};
  const f=new Face({userData:{u:faceUniforms(model)}},id);
  f.reaction=r;f.base='roar';f.bk=30;
  const p={vel:{x:0,z:0},pos:{x:0,z:0},A:{an,bl:{on:false},look:null},sta:1};
  return {p,f,r};
}
const faceMoments=new Set();
for(const {model,id} of players){
  for(const hz of [30,60,90,120,144,165,240]){
    const {p,f,r}=rig(id,model);
    const target=Object.freeze({x:0,y:1.8,z:4});
    const dt=1/hz,ball={holder:null};
    let peak=0,settled=0,previous=0,change=0;
    for(let n=0;n<2*hz;n++){
      p.A.look=target;
      r.step(p,dt,'title',ball,null);
      f.update(dt,null,null,true);
      const jaw=f.E[2].x;
      if(n>hz*1.45)settled=Math.max(settled,jaw);
      if(n)change=Math.max(change,Math.abs(previous-jaw));
      peak=Math.max(peak,jaw);previous=jaw;
      assert.ok(f.E.every(v=>Number.isFinite(v.x+v.y+v.z+v.w)));
      assert.ok(Math.abs(r.chest)<.05 && Math.abs(r.nod)<.085);
    }
    if(hz===60)faceMoments.add(r.delay);
    assert.ok(peak>.77 && settled<.11 && change<.19,[id,hz,peak,settled,change].join(' '));
    // A release is one exhale. Do not restart it every draw or frame.
    p.A.an.fresh=false;p.action='shoot';f.base='aim';
    for(let i=0;i<hz/2;i++)r.step(p,dt,'live',ball);
    assert.ok(r.press>.98);
    p.released=true;
    r.step(p,dt,'live',ball);
    assert.ok(r.release>.8);
    const before=r.release;
    f.update(dt,null,null,true);
    assert.equal(r.release,before);
    for(let i=0;i<hz;i++)r.step(p,dt,'live',ball);
    assert.ok(r.release<.01 && r.press<.005);
    p.action=null;p.vel.z=5;
    r.step(p,dt,'live',ball);p.vel.z=0;r.step(p,dt,'live',ball);
    assert.ok(r.dip>0 && r.lag<r.dip);
    p.guard=true;ball.holder={pos:{x:2,z:4}};
    p.A.look=target;
    r.step(p,dt,'live',ball,{pos:{x:-4,z:5}});
    assert.ok(p.A.look.x>1 && p.A.look.y>1 && p.A.look.y<1.7);
    p.action='block';p.A.look=target;
    r.step(p,dt,'live',ball);
    assert.equal(p.A.look,target);
  }
}
assert.ok(faceMoments.size>=8);
console.log('20 players, seven frame rates, staggered introductions, braking, shot release and defensive gaze passed');
