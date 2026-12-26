import assert from 'node:assert/strict';
import {courtRatio,nextScale} from '../src/display.js';

for(const [quality,min] of [['high',.82],['mid',.76],['low',.60]]){
  let r=1;
  const state={wait:0,prev:0,bad:0};
  function step(fps,count){
    for(let k=0;k<count;k++){
      r=nextScale(state,quality,r,fps);
      assert(r>=min && r<=1);
    }
  }
  step(56,10);
  step(25,1);
  assert(r<1);
  step(25,24);
  assert.equal(r,min);
  step(60,1);
  assert.equal(r,min);
  step(60,48);
  assert.equal(r,1);
  step(28,4);
  assert(r<1);
  step(30,10);
  assert.equal(r,1);
  step(50,10);
  assert.equal(r,1);
}
const high=courtRatio('high',3,864,396);
assert.equal(high,2.60);
assert.equal(courtRatio('high',1,1280,720),1.32);
assert.equal(courtRatio('high',3,396,864),high);
assert(courtRatio('high',2,1920,1080)**2*1920*1080<=3900001);
assert.equal(courtRatio('high',1,3840,2160),1);
assert.equal(courtRatio('low',3,864,396),1.1);
console.log('864 x 396 CSS, DPR 3, high quality');
for(const ratio of [high,.82*high])console.log(Math.floor(864*ratio),Math.floor(396*ratio));
