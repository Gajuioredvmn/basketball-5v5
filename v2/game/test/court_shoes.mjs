import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PerspectiveCamera} from 'three';
import {ShoeContact,shoePan} from '../src/court-shoes.js';
import {ROSTER} from '../src/roster.js';

const player=(num=7,team=0)=>({num,team,H:1.97,onCourt:true,pos:{x:0,z:0},vel:{x:0,z:0},jy:0,
  A:{an:{feet:[{lock:false},{lock:false}],landing:null}}});
for(const hz of [30,60,90,120,144,165,240]){
  for(const [team,roster] of ROSTER.entries())for(const [,,,num] of roster){
    const p=player(num,team),a=p.A.an,c=new ShoeContact(p),dt=1/hz;
    const step=()=>c.step(p,dt,true);
    // Accelerating in a straight line should not sound like a brake.
    for(let i=0;i<hz;i++){
      p.vel.x=Math.min(4,i*9/hz);a.feet[0].lock=i%4<2;
      assert.equal(step(),undefined);
    }
    a.feet[0].lock=false;
    p.vel.x=0;
    assert.equal(step(),undefined);
    a.feet[1].lock=true;
    assert.equal(step(),'brake');
    for(let i=0;i<hz;i++)assert.equal(step(),undefined);
    p.vel.x=4;
    for(let i=0;i<hz;i++)step();
    p.vel.x=0;p.vel.z=-4;
    assert.equal(step(),'cut');
    p.jy=.31;
    assert.equal(step(),undefined);
    p.jy=0;
    a.feet[1].lock=false;
    a.landing={age:dt,weight:.12};
    assert.equal(step(),undefined);
    a.feet[0].lock=true;
    assert.equal(step(),'land');
    const light=c.volume;
    // A delayed second shoe cannot replay the full jump impact.
    a.feet[1].lock=true;
    assert.equal(step(),undefined);
    a.landing=null;
    for(let i=0;i<hz;i++)step();
    a.landing={age:dt,weight:.94};
    assert.equal(c.step(p,dt,false),'land');
    assert(c.volume>light*1.6);
  }
}

const camera=new PerspectiveCamera(45,2,.1,100),right={x:3,z:0};
function look(z){camera.position.set(0,2,z);camera.lookAt(0,0,0);camera.updateMatrixWorld();}
look(6);assert(shoePan(right,camera)>0);
look(-6);assert(shoePan(right,camera)<0);

// Exercise the actual mixer using a Web Audio clock and an event log.
const starts=[],pans=[],gains=[];
function param(){
  return {value:1,events:[],setValueAtTime(v,t){this.events.push([v,t]);},
    cancelScheduledValues(){},linearRampToValueAtTime(v,t){this.events.push([v,t]);},
    exponentialRampToValueAtTime(){},setTargetAtTime(){}};
}
const node=props=>({connect(){},...props});
const source=()=>node({frequency:param(),playbackRate:param(),start(t){starts.push([this,t]);},stop(){}});
let context;
globalThis.window={AudioContext:class {
  constructor(){context=this;this.state='running';this.currentTime=22;this.sampleRate=8000;}
  createGain(){const g=node({gain:param()});gains.push(g.gain);return g;}
  createBufferSource(){return source();}
  createOscillator(){return source();}
  createConvolver(){return node();}
  createBiquadFilter(){return node({frequency:param(),Q:param()});}
  createDynamicsCompressor(){return node({threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()});}
  createStereoPanner(){const p=node({pan:param()});pans.push(p);return p;}
  createBuffer(ch,len){return {getChannelData:()=>new Float32Array(len)};}
  decodeAudioData(buf,ok){ok({sample:true});}
}};
let draws=0;
const original=Math.random;
Math.random=()=>{draws++;return .43;};
const {sfx,initAudio,setMuted,loadSounds}=await import('../src/audio.js');
initAudio();
starts.length=0;
sfx.slap();
assert.deepEqual(starts.map(v=>v[1]),[22,22.009]);
starts.length=0;
sfx.chant();
assert.equal(Math.max(...starts.map(v=>v[1])),22.844);
starts.length=0;
const players=Array.from({length:10},(_,i)=>player(i));
const mix=(phase='live')=>sfx.courtFeet(players,1/60,phase,camera,right,players[0]);
let before=draws;
sfx.shoeColour(players[0]);
sfx.shoeColour(players[1]);
assert.equal(draws-before,2);
before=draws;
mix();
players.forEach((p,i)=>{
  p.A.an.feet[0].lock=true;
  p.A.an.landing={weight:.95,age:.02};p.pos.x=i?-.4:3;
});
mix('replay');assert.equal(starts.length,0);
setMuted(true);mix();assert.equal(starts.length,0);
setMuted(false);mix('dead');
assert.equal(pans.length,1);assert(pans[0].pan.value<0);
assert.equal(starts.length,3);
mix('dead');assert.equal(starts.length,3);
sfx.runLift(20);
assert.deepEqual(gains[2].events.slice(-3),[[1.21,22.36],[1.21,23.2],[1,24.8]]);
assert.equal(draws,before);
context.currentTime++;
players.forEach(p=>{p.A.an.landing=null;p.vel.x=4;});
for(let i=0;i<60;i++)mix('practice');
players.forEach(p=>{p.vel.x=0;});
mix('practice');assert.equal(pans.length,2);
assert(!starts.some(([source])=>source.buffer?.sample));
const bank=readFileSync(new URL('../../assets/snd.bin',import.meta.url));
loadSounds(bank.buffer.slice(bank.byteOffset,bank.byteOffset+bank.byteLength));
context.currentTime++;
players.forEach(p=>{p.vel.x=4;});
for(let i=0;i<60;i++)mix();
players.forEach(p=>{p.vel.x=0;});
mix();assert.equal(starts.filter(([source])=>source.buffer?.sample&&!source.loop).length,1);
assert.equal(draws,before);
starts.length=0;
sfx.chant();
assert(Math.abs(Math.max(...starts.map(v=>v[1]))-(context.currentTime+1.124))<1e-8);
Math.random=original;
console.log('20 players × 7 rates, contact, cut, single landing, camera pan, mix, random cadence and relative clap timing passed.');
