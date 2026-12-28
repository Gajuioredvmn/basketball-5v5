// Exercise only the post-expression layer. No authored blinks, random
// eye targets or dialogue contribute to these movements.
import assert from 'node:assert/strict';
import {Vector4} from 'three';
import {ROSTER} from '../src/roster.js';
import {PlayerReaction} from '../src/player-reaction.js';
import {FacePerformance} from '../src/face-performance.js';

const roster=ROSTER.flatMap((team,t)=>team.map(([,,,n])=>n+100*t));
const rates=[30,60,90,120,144,165,240];
const E=Array.from({length:6},()=>new Vector4());
const [lid,brow,jaw,gaze,lip,chin]=E;
function sample(layer,r,dt,eyeX=0,open=0){
  for(const e of E)e.set(0,0,0,0);
  gaze.x=eyeX;
  jaw.x=open;
  layer.apply(E,r,dt,false);
}
function breathe(r,phase){
  r.breath=phase;
  r.airflow=Math.max(0,-Math.cos(phase));
}
function cycle(id,hz){
  const r=new PlayerReaction(id),layer=new FacePerformance(),dt=1/hz;
  r.feel.wear=.85;
  r.load=.76;
  r.relax=1;
  const timeline=[];
  let left=0,right=0,lastX=0,lastJaw=0,puff=0,seal=0;
  for(let i=0;i<=7*hz;i++){
    r.time=i*dt;
    breathe(r,r.phase+r.time*3.4);
    sample(layer,r,dt);
    if(i){
      assert(Math.abs(gaze.x-lastX)<4.1*dt,'eye jump');
      assert(Math.abs(jaw.x-lastJaw)<dt,'jaw jump');
    }
    lastX=gaze.x;lastJaw=jaw.x;
    left=Math.min(left,gaze.x);right=Math.max(right,gaze.x);
    puff=Math.max(puff,gaze.w);seal=Math.max(seal,chin.z);
    if(i%hz===0)timeline.push(gaze.x,brow.w,gaze.w,jaw.w,lip.y,lid.x,chin.z);
  }
  assert(left<-.20 && right>.20,'should glance to either side');
  assert(puff>.10 && seal>.18,'cheek movement and closure between breaths');
  return timeline;
}
assert.equal(roster.length,ROSTER.flat().length);
const poses=new Set();
for(const id of roster){
  const baseline=cycle(id,rates[0]);
  poses.add(baseline.map(v=>v.toFixed(2)).join());
  for(const hz of rates.slice(1)){
    const test=cycle(id,hz);
    assert(test.every((v,i)=>Math.abs(v-baseline[i])<1e-6),'refresh-dependent expression');
  }
}
assert.equal(poses.size,ROSTER.flat().length);

const r=new PlayerReaction(3),layer=new FacePerformance();
r.phase=0;r.relax=1;r.time=.22;
sample(layer,r,1/60);
assert(gaze.x>.14 && brow.w===0,'eyes lead the brow');
r.time=.38;
sample(layer,r,1/60);
assert(gaze.x>.30 && brow.w>.11);
sample(layer,r,1/60,.79);
assert.equal(gaze.x,.79,'hold an explicit off-centre gaze');
r.intent=1;
sample(layer,r,1/60);
assert.equal(gaze.x,0,'retain fixation while committed');
r.intent=0;
breathe(r,Math.PI);
sample(layer,r,1/60);
assert.equal(gaze.w+chin.z+jaw.x,0,'rested player should not pant');
r.load=r.feel.wear=1;
sample(layer,r,1/60);
assert(jaw.w<-.11 && gaze.w>.1 && lid.x>.16);
breathe(r,Math.PI+.37);
sample(layer,r,1/60);
assert(gaze.w>.129 && jaw.w>-.14,'cheeks peak after the breath');
breathe(r,4.90);
sample(layer,r,1/60);
assert(chin.z>.20 && lip.y<-.1 && jaw.x<.01);
sample(layer,r,1/60,0,.85);
assert(jaw.x>=.85 && chin.z===0,'do not seal a shout');
console.log('Recovery and eye motion passed for 20 athletes at 7 rates, including target fixation and shout protection.');
