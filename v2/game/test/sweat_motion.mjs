// Hold effort constant to isolate the sweat response from locomotion and AI.
import assert from 'node:assert/strict';
import {MatchFeel} from '../src/match-feel.js';
import {ROSTER} from '../src/roster.js';

const roster=ROSTER.flatMap((team,t)=>team.map(([,,,num])=>num+100*t));
const rates=[30,60,90,120,144,165,240];
assert.equal(new Set(roster).size,ROSTER.flat().length);

function simulate(id,hz){
  const m=new MatchFeel(id),samples=[],tag=`player ${id}, ${hz} Hz`;
  function run(seconds,effort,sta,phase='live',onCourt=true,quarter=1){
    const p={sta,onCourt},r={effort};
    for(let i=1;i<=hz*seconds;i++){
      m.tick(p,r,1/hz,phase,quarter);
      assert(m.wet>=0 && m.wet<=1,tag);
      if(i%hz===0){
        for(const v of m.cloth)assert(v>=0 && v<=1,tag);
        samples.push(m.wet,...m.cloth);
      }
    }
    return m.wet;
  }

  assert.equal(m.wet,0,tag);
  assert.equal(run(2,.5,.95,'intro'),0,tag);
  assert.deepEqual([...m.cloth],[0,0,0,0],tag);
  const first=run(2,.5,.95);
  assert(first>Math.max(...m.cloth),tag);
  const moving=run(10,.5,.95);
  const [collar,pits,shirt,shorts]=m.cloth;
  assert(pits>collar && collar>shirt && shirt>shorts && shorts>0,tag);
  assert(first>0 && first<moving,tag);
  assert(moving>=.55,`${tag}: first-quarter run at 12 s reached ${moving}`);

  // A whistle should retain the sheen for a close-up. Over an equal
  // interval the athlete should cool faster on the bench, even in live play.
  const pause=run(5,0,.95,'dead');
  assert(pause<moving && pause>.6*moving,tag);
  const bench=run(5,0,.95,'live',false);
  assert(bench>.6*pause && bench/pause<pause/moving,tag);

  m.reset();
  assert.equal(m.wet,0,tag);
  assert.equal(m.wear,0,tag);
  assert.deepEqual([...m.cloth],[0,0,0,0],tag);
  assert.equal(run(2,.5,.95,'live',false),0,tag);
  for(const phase of ['practice','contest3','contestD']){
    assert.equal(run(2,0,1,phase),0,tag);
    assert(run(10,.7,1,phase)>.55,tag);
    assert.equal(m.wear,0,tag);
    assert(m.cloth.every(v=>v>0),tag);
    m.reset();
  }
  const idle=run(12,0,1);
  assert(idle<.2,`${tag}: rested player reached ${idle}`);
  m.reset();
  const tired=run(12,.5,.30);
  assert(tired>moving,tag);
  assert(run(8,1,.15,'live',true,4)>=tired,tag);
  m.reset();
  assert.equal(run(12,.5,.95),moving,tag);
  const retained=m.cloth.slice();
  const cold=run(40,0,1,'live',false);
  assert(m.cloth.every((v,i)=>v/retained[i]>cold/moving),tag);
  run(300,0,1,'live',false);
  assert(m.cloth.every(v=>v<.03),tag);
  return samples;
}

for(const id of roster){
  const curves=rates.map(hz=>simulate(id,hz));
  // Compare every second of the rise and recovery.
  for(let i=0;i<curves[0].length;i++){
    const values=curves.map(c=>c[i]);
    assert(Math.max(...values)-Math.min(...values)<.01,[id,i+1,values]);
  }
}
console.log(roster.length,'athletes x',rates.length,'rates passed sweat onset, fatigue, rest, independent cloth uptake, drying and reset');
