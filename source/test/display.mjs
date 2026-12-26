import assert from 'node:assert/strict';
import {courtRatio,nextScale,skipRefresh} from '../src/display.js';

for(const quality of ['high','mid','low']){
  let r,state;
  const reset=()=>{r=1;state={wait:0,prev:0,bad:0}};
  function step(fps,count){
    for(let k=0;k<count;k++){
      r=nextScale(state,quality,r,typeof fps==='function' ? fps(r) : fps);
      assert(r>=.6-1e-9 && r<=1);
    }
  }
  // A smooth phone keeps the full size.
  reset();step(58,20);assert.equal(r,1);
  // vsync turns every frame between 17 and 33 ms into exactly 30 fps. The
  // buffer has to shrink until the frame fits, and stay there.
  for(const ms of [20,24,29]){
    reset();
    const phone=k=>{const t=ms*(.25+.75*k*k);return t<16.6 ? 60 : t<33.2 ? 30 : 20};
    step(phone,14);
    assert.equal(phone(r),60,`${quality} ${ms}`);
    let slow=0;
    for(let k=0;k<80;k++){step(phone,1);if(phone(r)<60)slow++}
    assert(slow<=6,`${quality} ${ms} swings ${slow}`);
  }
  // A power-saving 30 fps cap: nothing helps, so go back up.
  reset();step(30,14);assert(r>=.9);
  // Too slow at any size: stay small.
  reset();step(k=>22+4*(1-k),24);assert(r<=.7);
  // Recover after the load is gone.
  step(60,600);assert.equal(r,1);
}
// 165 and 120 Hz draw every second refresh; 60 and 90 Hz draw all of them.
for(const [hz,want] of [[60,60],[90,90],[120,60],[144,72],[165,82.5]]){
  let last=0,n=0;
  for(let k=1;k<=hz*4;k++){const t=k*1000/hz;if(!skipRefresh(t,last)){n++;last=t}}
  assert(Math.abs(n/4-want)<1.5,`${hz} Hz ${n/4}`);
}
assert(courtRatio('high',3,864,396,true)<=2);
const high=courtRatio('high',3,864,396);
assert.equal(high,2.60);
assert.equal(courtRatio('high',1,1280,720),1.32);
assert.equal(courtRatio('high',3,396,864),high);
assert(courtRatio('high',2,1920,1080)**2*1920*1080<=3900001);
assert.equal(courtRatio('high',1,3840,2160),1);
assert.equal(courtRatio('low',3,864,396),1.1);
console.log('864 x 396 CSS, DPR 3, high quality');
for(const ratio of [high,.82*high])console.log(Math.floor(864*ratio),Math.floor(396*ratio));
