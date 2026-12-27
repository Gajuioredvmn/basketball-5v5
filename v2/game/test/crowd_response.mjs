import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CrowdResponse,standingPose} from '../src/crowd-response.js';

const atlas=JSON.parse(readFileSync(new URL('../src/crowd.json', import.meta.url)));
assert.equal(standingPose.length,atlas.sit.length);
assert(standingPose.every(i=>i===-1 || atlas.up[i]));
assert.equal(standingPose[0],1); // red cap
assert.equal(standingPose[7],-1); // no standing counterpart
const game=()=>({mode:'game',phase:'live',quarter:4,score:[72,70],
  gameT:0,clock:6,attack:[-1,1]});

function arc(hz,team,side,make){
  const c=new CrowdResponse(),m=game(),dt=1/hz;
  m.attack[team]=side;m.attack[1-team]=-side;
  if(team===0)m.score.reverse();
  const b={state:'held'};
  function tick(){
    m.gameT+=dt;
    c.step(m,b,dt);
  }
  for(let i=0;i<hz;i++)tick();
  assert(c.value[0]>.24 && c.value[0]<.26);
  // Outcome fields are deliberately inaccessible before the score.
  m.clock=.3;
  b.state='shot';
  b.shot={team,three:true,get make(){throw Error('score predicted')}};
  for(let i=0;i<hz;i++){
    if(i>=hz/2){m.clock=0;m.pendingEnd=true;b.rimTouched=true}
    tick();
    assert.equal(c.value[3],0);
  }
  const pre=c.value.slice();
  assert(pre[0]>.99);
  if(make){
    m.phase='dead';m.score[team]+=3;m.goal={side,age:0};
    b.state='dead';b.shot=null;
  }else b.missed=true;
  tick();
  assert.equal(c.value[2],side*(team+1));
  assert(make ? c.value[3]>.9 : c.value[3]<0);
  for(let i=0;i<hz/3;i++)tick();
  assert(c.value[1]>.30 && c.value[1]<.38,'one response per result');
  const pair=c.value.slice();
  for(let i=0;i<20;i++)c.step(m,b,dt);
  assert.deepEqual(c.value,pair);
  m.paused=true;c.step(m,b,2);
  assert.deepEqual(c.value,pair);
  m.paused=false;
  for(let i=0;i<hz*5;i++)tick();
  assert(!c.value[3] && !c.value[0]);
  return pre;
}
for(const hz of [30,60,90,120,165,240])for(const team of [0,1])for(const side of [-1,1]){
  assert.deepEqual(arc(hz,team,side,false),arc(hz,team,side,true));
}
for(const reason of [{mode:'practice'},{phase:'timeout'},{phase:'replay'},
  {phase:'intro'},{quarter:3},{clock:24.1},{replay:{}}]){
  const c=new CrowdResponse(),m=game(),b={state:'shot',shot:{team:0}};
  c.step(m,b,.2);
  assert(c.value[0]>.5);
  c.step(Object.assign(m,reason),b,.1);
  assert.deepEqual([...c.value],[0,0,0,0]);
}
// Overtime, a free throw without a camera marker, and a reset.
const c=new CrowdResponse(),m={...game(),mode:'series',quarter:5,phase:'ft',score:[91,90]};
const b={state:'shot',shot:{team:1}};
c.step(m,b,.1);m.gameT+=.1;m.score[1]++;b.state='dead';c.step(m,b,.1);
assert(c.value[3]>.9);
m.score=[0,0];m.gameT=0;c.step(m,b,.1);
assert.equal(c.value[3],0);
m.score=[101,75];m.gameT=3;c.step(m,b,.1);
m.score[1]+=3;m.gameT++;c.step(m,b,.1);
assert.equal(c.value[3],0);
console.log('Both rims, teams, hits/misses at 30–240 Hz, pause, replay, reset, overtime and free throw passed');

// Two at the horn while down three. A pending foul shot keeps it live.
for(const team of [0,1])for(const extra of [false,true]){
  const c=new CrowdResponse(),m=game(),b={state:'shot',shot:{team}};
  m.score[1-team]=m.score[team]+3;
  c.step(m,b,.1);
  Object.assign(m,{clock:0,pendingEnd:true,phase:'dead',next:extra?{ft:true}:'end'});
  m.gameT+=.5;m.score[team]+=2;b.state='dead';
  c.step(m,b,.1);
  assert.equal(c.value[2],m.attack[team]*(extra ? team+1 : 2-team));
}
