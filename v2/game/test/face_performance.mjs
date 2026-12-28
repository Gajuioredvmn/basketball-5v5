import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {ROSTER} from '../src/roster.js';
import {PlayerReaction,reactToPlay} from '../src/player-reaction.js';
import {FacePerformance} from '../src/face-performance.js';

const bundle=await build({entryPoints:[new URL('../src/face.js',import.meta.url).pathname],
  bundle:true,format:'esm',write:false,logLevel:'silent'});
const {Face,faceUniforms}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const players=ROSTER.flatMap((team,t)=>team.map(([model,,,num])=>({model,id:t*100+num})));
function face(player,boothSpeech=false){
  const {model,id}=player;
  const f=new Face({userData:{boothSpeech,u:faceUniforms(model)}},id);
  f.reaction=new PlayerReaction(id);
  f.t=f.seed=0;
  f.bk=f.st=20;
  return f;
}
function frame(f,dt){
  f.reaction.time+=dt;
  f.update(dt,null,null,true);
  for(const v of f.E)assert(Number.isFinite(v.x+v.y+v.z+v.w));
}
const hzList=[30,60,90,120,144,165,240];
assert.equal(players.length,ROSTER.flat().length);
for(const p of players){
  for(const hz of hzList){
    const f=face(p),dt=1/hz;
    const [eye,brow,mouth,gaze,lip,chin]=f.E;
    const r=f.reaction;
    Object.assign(r,{joy:1,flair:.9,signature:3,impact:0});
    for(let i=0;i<hz/3;i++)frame(f,dt);
    assert(mouth.z>.50 && mouth.x>.15 && gaze.z>.39 && eye.z>.1 && lip.x>.12);
    const top=gaze.z;
    r.joy=0;
    for(let i=0;i<hz*.1;i++)frame(f,dt);
    assert(gaze.z>top*.50 && mouth.z<.34,'cheeks should linger after a smile');
    r.regret=1;
    for(let i=0;i<hz*.5;i++)frame(f,dt);
    assert(mouth.z<-.35 && chin.z>.19 && brow.x>.20 && eye.x>.06);
    r.regret=0;
    r.intent=1;
    f.sx=.24;
    for(let i=0;i<hz*.6;i++)frame(f,dt);
    assert(Math.abs(gaze.x)<.04 && Math.abs(mouth.z)<.07,'fixation after disappointment');
    r.surprise=1;
    for(let i=0;i<hz*.05;i++)frame(f,dt);
    assert(eye.w>.27 && brow.x>.16,'eyes lead the jaw');
    r.surprise=0;
    for(let i=0;i<hz*.35;i++)frame(f,dt);
    assert(eye.w<.01);
    f.base='holler';
    let peak=0;
    for(let i=0;i<hz;i++){
      Object.assign(r,{impact:i<hz*.1?1:0,impactSide:1});
      frame(f,dt);
      peak=Math.max(peak,mouth.x);
      assert(Math.abs(lip.z)<=.35 && Math.abs(mouth.y)<=.22 && mouth.x<=1);
    }
    assert(peak>.54 && mouth.x<.19,'shout and release');
  }
}

// Check the transient itself without the authored expression or random
// blinks. A sustained shoulder-to-shoulder lean must not shut both eyes.
for(const hz of hzList){
  const dt=1/hz, E=face(players[0]).E;
  for(const sign of [-1,1]){
    const c=new FacePerformance();
    let blink=0;
    for(let i=0;i<hz*2;i++){
      for(const v of E)v.set(0,0,0,0);
      c.apply(E,{impact:i<hz?1:0,impactSide:sign,time:i*dt},dt,false);
      blink=Math.max(blink,E[0].x,E[0].y);
      if(i===Math.ceil(hz/30)-1)assert((E[0].x-E[0].y)*sign>.09);
      if(i===hz-1)assert(Math.max(E[0].x,E[0].y)<.31 && E[1].z>.4);
    }
    assert(blink>.8 && blink<=1);
    assert(E[0].x<.001 && E[0].y<.001 && E[1].z<.001);
  }
}
// Run the real score cue. A scorer, passer and defender read the same
// play from opposite sides, and the face settles after the event.
const styles=new Set();
for(const kind of ['iron','hot','joker','young']){
  const squad=[0,1,2].map(i=>{
    const f=face(players[i]),r=f.reaction=new PlayerReaction(players[i].id,kind);
    return {team:i===2?1:0,onCourt:true,A:{an:{reaction:r}},face:f};
  });
  const [scorer,assist,defender]=squad;
  reactToPlay([[scorer,assist],[defender]],'score',scorer,{team:0,asst:assist,big:true});
  for(let n=0;n<180;n++){
    for(const p of squad){
      p.face.reaction.respond(1/60);
      frame(p.face,1/60);
    }
    if(n===35){
      const E=scorer.face.E;
      styles.add([E[2].x,E[2].z,E[4].z].map(v=>v.toFixed(2)).join('/'));
      assert(E[2].z>.14 && assist.face.E[2].z>.12 && defender.face.E[2].z<-.05);
    }
  }
  for(const p of squad)assert(Math.abs(p.face.E[2].z)<.05 && p.face.E[3].z<.01);
}
assert.equal(styles.size,4);

// Dialogue is entirely controlled by its original viseme track.
for(const booth of [true,false]){
  const plain=face(players[1],booth),hit=face(players[1],booth);
  Object.assign(hit.reaction,{impact:1,impactSide:-1,surprise:1,joy:1,intent:1,flair:1});
  for(let i=0;i<60;i++){
    for(const f of [plain,hit]){
      f.talk={s:'maeoiumm',t:i/60,d:1,a:.85};
      frame(f,1/60);
    }
    assert.deepEqual(plain.E,hit.E);
  }
}
console.log('Face controls matched across',players.length,'players at',hzList.length,'rates. Flinch, gaze, four reactions and dialogue passed.');
