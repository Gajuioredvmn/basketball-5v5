// Presentation must be independent of frame rate, substitution and the
// random decisions used for shot probabilities and defensive rotations.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PlayerReaction} from '../src/player-reaction.js';
import {habit} from '../src/match-feel.js';
import {MoDB} from '../src/mocap.js';
import {ROSTER} from '../src/roster.js';

const file=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const db=new MoDB(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
const roster=ROSTER.flatMap((s,t)=>s.map(([,,,n])=>n+100*t));
const names=new Set();
for(const id of roster){
  const results=[];
  for(const hz of [30,60,90,120,144,165,240]){
    const r=new PlayerReaction(id,'hot'),m=r.feel,dt=1/hz;
    const a={k:.96,root:{yaw:.6},sim:{vx:0,vz:0},b:{root:[0,1,0]},
      feet:[{lock:true,lx:.17,lz:.1},{lock:true,lx:-.17,lz:.1}]};
    const p={A:{an:a,bl:{on:false}},vel:{x:4,z:0},sta:.29,onCourt:true};
    a.reaction=r;
    for(let i=0;i<hz*8;i++)r.step(p,dt,'live',{state:'held'},null,4);
    assert(m.wet>.6 && m.wear>.58);
    const wet=m.wet,wear=m.wear;
    p.onCourt=false;
    for(let i=0;i<hz*5;i++)r.step(p,dt,'dead',{state:'dead'},null,4);
    assert(m.wet<wet && m.wet>wet*.6 && m.wear<wear);
    p.onCourt=true;p.vel.x=0;
    for(let i=0;i<3;i++)m.play('score',true,false,false,true);
    assert(m.run===3 && m.confidence>.8);
    r.react(1,.63,0,1.65);
    let steps=0,drop=0,maxX=0;
    for(let i=0;i<hz*2;i++){
      a.b.root=[0,1,0];
      r.step(p,dt,'dead',{state:'dead'},null,4);
      m.feet(a,r,dt);
      drop=Math.max(drop,1-a.b.root[1]);
      maxX=Math.max(maxX,Math.hypot(a.b.root[0],a.b.root[2]));
      for(const f of a.feet)if(f.st){
        assert(f.st.h>0 && f.st.T>.2 && a.feet.some(other=>other.lock));
        assert(Math.hypot(f.st.catchX,f.st.catchZ)<.19);
        f.lock=true;f.st=null;steps++;
      }
    }
    assert(steps===1 && drop>.03 && drop<.12 && maxX>.04 && m.mood>.74);
    for(let i=0;i<4;i++)m.play('miss',true,false,false,false);
    assert(m.run===-4 && m.confidence<-.7);
    results.push([drop,maxX,wear,wet]);
    for(const key of ['air','hit','bq','landing','pin','pvOn','act','over','fall']){
      m.reset();a[key]={};r.joy=1;r.playTime=.22;r.settle=true;r.freePose=true;
      a.b.root=[0,1,0];m.feet(a,r,dt);
      assert.deepEqual(a.b.root,[0,1,0],key);
      assert(!m.stepped && a.feet.every(f=>f.lock),key);
      delete a[key];
    }
    m.reset();r.intro=false;
    for(let i=0;i<12;i++){
      const key=habit(p,{T:7},db,[],[],[]);
      assert(key && db.by[key] && key!==m.lastHabit);
      names.add(key);m.lastHabit=key;m.habits++;
    }
    assert.notEqual(habit(p,{move:true,T:1.8},db,[],[],[]),'fLace');
    m.rest=1;assert.equal(habit(p,{T:7},db,[],[],[]),null);
    m.reset();assert.equal(m.confidence+m.wear+m.wet+m.run,0);
  }
  for(let i=0;i<4;i++){
    const range=results.map(r=>r[i]);
    assert(Math.max(...range)-Math.min(...range)<.015,[id,i,range]);
  }
}
assert.equal(roster.length,ROSTER.flat().length);
for(const key of ['hSweat','hAir','hWrist','hShake','hNose','gDrop','fLace'])assert(names.has(key));
console.log('20 athletes x 7 rates, one support step, motion interruptions, streaks, drying, and',names.size,'available habits passed');
