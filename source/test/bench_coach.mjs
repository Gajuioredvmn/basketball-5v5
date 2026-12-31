// The two benches should read the same possession from opposite viewpoints.
import assert from 'node:assert/strict';
import { COACHES, readBench, nextSignal, benchFace } from '../src/bench-coach.js';

assert.equal(COACHES.length,6);
for(const key of ['features','kit','signals']){
  const unique=new Set(COACHES.map(c=>c[key].join(',')));
  assert.equal(unique.size,COACHES.length,'duplicate '+key);
}
for(const [id,coach] of COACHES.entries()){
  assert.equal(coach.id,id);
  for(const side of [0,1]){
    const c={side,coach,cycle:0};
    const read=(poss,options={},state='held')=>readBench(c,
      {poss,phase:'live',shotClock:12,...options},{state});
    const screen=[{screener:{}},{screener:{}}];
    const check=(reason,clip,face)=>{
      const amb=nextSignal(c,reason);
      assert.equal(amb,clip);
      if(face)assert.equal(benchFace({...c,amb,read:reason}),face);
    };
    assert.equal(read(side),'set');
    assert.equal(read(1-side),'guard');
    check(read(side),coach.signals[0]);
    check(read(side,{screen}),'kMotion');
    check(read(1-side,{screen}),coach.signals[1]);
    check(read(side,{trans:{team:side}}),coach.signals[2]);
    check(read(1-side,{trans:{team:1-side}}),'gBack','yell');
    check(read(side,{screen,shotClock:3}),'cYell','shout');
    check(read(1-side,{screen,shotClock:3}),'cShout','shout');
    for(const state of ['shot','loose'])check(read(side,{shotClock:2},state),'iWatch','focus');
    assert.equal(read(side,{phase:'inbound'}),'in');
    assert.equal(read(1-side,{phase:'inbound'}),'cover');
    assert.equal(read(side,{phase:'timeout'}),'watch');
    assert.equal(benchFace({amb:'cBoard'}),'mutter');
    assert.equal(benchFace({amb:'cAngry'}),'glare');
    assert.equal(benchFace({amb:'cFist'}),'joy');
  }
}
console.log('OK 6 coaches, home and away, possession, transition, screen, clock, face');
