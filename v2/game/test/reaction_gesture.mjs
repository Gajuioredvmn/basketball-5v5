// Verify the actual mocap plus the additive pre-IK performance. Ignore card
// text, bone lengths and facial channels when comparing rotation trajectories.
import {ROSTER} from '../src/roster.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MoDB} from '../src/mocap.js';
import {NB} from '../src/skel.js';
import {articulate} from '../src/expression-motion.js';
import {book,contexts,profiles} from '../src/response-book.js';
import {gestureTrack,GESTURE_STYLES,GESTURE_CHANNELS} from '../src/reaction-gesture.js';

const f=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const db=new MoDB(f.buffer.slice(f.byteOffset,f.byteOffset+f.byteLength));
const clips=contexts.flatMap(group=>group.clips);
const frame={L:new Float32Array(4*NB),h:new Float32Array(3)};
const out=new Float32Array(GESTURE_CHANNELS);
const tracks=new Set(),poses=new Set();
assert.equal(new Set(GESTURE_STYLES).size,ROSTER.flat().length);
assert.equal(new Set(clips).size,100);
for(const p of profiles)for(const card of book(p.id)){
  const {slot,clip}=card;
  assert.equal(clip,clips[slot]);
  const c=db.by[clip],L=new Float32Array(4*NB);
  const anim={b:{L,c:{build:{parts:true},name:'test'}},sim:{vx:0,vz:0},
    ov:{c,w:1,response:card,to:c.e-1,skip:c.j?.sk==='L'?[6,7,8,9]:c.j?.sk==='R'?[10,11,12,13]:null}};
  const gesture=[],pose=[];
  for(const t of [0,.16,.31,.49,.64,.83,1]){
    gestureTrack(card,t,out);
    assert(out.every(x=>Math.abs(x)<.21),[clip,p.id,t]);
    if(t===0 || t===1)assert(out.every(x=>x===0));
    gesture.push(...out.map(x=>Math.round(x*100)));
    anim.ov.f=c.s+t*(c.l-1);
    db.sample(anim.ov.f,false,frame);
    L.set(frame.L);
    articulate(anim,1/60);
    for(let j=0;j<NB;j++){
      const q=4*j;
      if(!j || j>=14 || j>=4 && /^h(Sweat|Brow)$/.test(clip) || anim.ov.skip?.includes(j)){
        for(let i=q;i<q+4;i++)assert.equal(L[i],frame.L[i]);
      }else{
        assert(Math.abs(Math.hypot(L[q],L[q+1],L[q+2],L[q+3])-1)<.0001);
        const sign=L[q+3]<0?-1:1;
        for(let i=q;i<q+3;i++)pose.push(Math.round(L[i]*sign*200));
      }
    }
  }
  tracks.add(gesture.join());
  poses.add(pose.join());
  // An interrupted card must not change pose while a scripted ball action
  // or transition is in progress.
  anim.ov.f=c.s+.4*c.l;
  for(const blocker of ['pin','act','bq','air','fall','over']){
    anim[blocker]={};L.set(frame.L);
    articulate(anim,1/60);
    assert.deepEqual(L,frame.L);
    anim[blocker]=null;
  }
}
assert.equal(tracks.size,100*profiles.length);
assert.equal(poses.size,100*profiles.length);
console.log(poses.size,'distinct pre-IK performances, matching contact arms, locked roots, feet and interruptions');
