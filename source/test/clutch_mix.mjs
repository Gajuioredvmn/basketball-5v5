// Replay confirmed Rally events through the mixer. The source count must
// not change when the existing cheers or reactions are accented.
import assert from 'node:assert/strict';
import {Rally} from '../src/response-book.js';
import {sfx,initAudio,setMuted,voice} from '../src/audio.js';
let ac,starts=0;
const gains=[];
function param(){
  return {value:1,events:[],
    linearRampToValueAtTime(v,t){this.events.push(['ramp',v,t])},
    setTargetAtTime(v,t){this.events.push(['target',v,t])},
    cancelAndHoldAtTime(){},cancelScheduledValues(){},setValueAtTime(){},exponentialRampToValueAtTime(){}};
}
const node=(o={})=>Object.assign(o,{connect(){},start(){starts++},stop(){}});
globalThis.window={AudioContext:class {
  constructor(){ac=this;this.currentTime=0;this.sampleRate=8000;this.state='running'}
  createBuffer(){return {getChannelData:()=>new Float32Array(16000)}}
  createGain(){const gain=param();gains.push(gain.events);return node({gain})}
  createBiquadFilter(){return node({frequency:param(),Q:param()})}
  createDynamicsCompressor(){return node({threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()})}
  createConvolver(){return node()}
  createBufferSource(){return node()}
  createOscillator(){return node({frequency:param()})}
}};
initAudio();
const [,duck,lift,hush,pressure]=gains;
const state={phase:'live',quarter:4,qlen:180,score:[76,78],clock:12,shotClock:11};
const ball={state:'held',pos:{x:1,z:1},vel:{x:1,y:1,z:2}};
const frame=()=>sfx.pressure(state,ball);
const base=starts;
for(let i=0;i<240;i++)frame();
state.clock=5;
for(let i=0;i<240;i++)frame();
ball.state='shot';ball.shot={get make(){throw Error('prediction consumed')}};
state.clock=0;state.pendingEnd=true;
frame();ball.rimTouched=true;frame();
ball.missed=true;frame();
assert.deepEqual(pressure.map(e=>e[1]),[1.23,1.36,.36,.68,1]);
assert.equal(starts,base);
assert.equal(lift.length,0);
sfx.block();
assert.equal(lift.length,0,'clock expired');

const rally=new Rally();
function score(points,lead,quarter=4,clock=3,team=0){
  state.quarter=quarter;state.clock=clock;
  state.pendingEnd=clock===0;
  state.score[team]=state.score[1-team]+lead;
  const clip={kind:points===1?'ft':'jump',buzzer:state.pendingEnd};
  const strength=rally.score(team,points,quarter,ac.currentTime,state,clip);
  const n=starts;lift.length=0;
  sfx.runLift(strength*(team?.68:1),rally.moment,state);
  assert.equal(n,starts);
  return lift[0]?.[1]||1;
}
const tie=score(1,0), goAhead=score(2,2),flip=score(3,1),last=score(3,1,5,0);
assert(tie>1.21 && tie<goAhead && goAhead<flip && flip===last);
assert(score(3,1,5,24)<flip);
assert(score(3,1,5,0,1)<flip);
assert(score(3,6,5,0)<=1.21,'buzzer in a decided game');
assert(score(3,1,3)<=1.21);
assert(score(3,1,4,46)<=1.21);
voice.duck(true);sfx.hush(.75);
score(2,1);state.phase='dead';frame();
assert.deepEqual(lift.at(-1).slice(0,2),['ramp',1]);
state.phase='replay';frame();frame();
assert.equal(lift.length,4);
assert.deepEqual(lift.at(-1).slice(0,2),['target',1]);
assert.deepEqual(duck.map(e=>e[1]),[.55]);
assert.deepEqual(hush.map(e=>e[1]),[.25]);

state.phase='live';state.clock=7;frame();
lift.length=0;
ac.currentTime=1;sfx.block();
ac.currentTime=1.2;sfx.rebound(null,null,false);
assert.equal(lift.length,2,'one reaction per block and recovery');
ac.currentTime=2;sfx.rebound(null,null,true);
ac.currentTime=3;sfx.receive(ball,{vel:ball.vel},null,'steal');
assert.equal(lift.length,6);
state.paused=true;frame();state.paused=false;
setMuted(true);const muted=starts;
sfx.cheer(1);sfx.block();score(2,1);
assert.equal(starts,muted);assert.equal(lift.length,0);
setMuted(false);state.score=[80,87];frame();
ac.currentTime=5;sfx.rebound(null,null,true);
assert.equal(lift.length,0);
console.log('Close game pressure, confirmed ties, lead changes, overtime, blocks, recoveries and mute passed');
