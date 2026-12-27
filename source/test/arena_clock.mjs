import assert from 'node:assert/strict';
import {fmtClock,possessionClock,periodHorn,arenaPlay} from '../src/arena-clock.js';
import {Rally} from '../src/response-book.js';

for(const [time,label] of [[121,'2:01'],[60,'1:00'],[59.81,'59.9'],[.04,'0.1'],[0,'0.0'],[-.05,'0.0']]){
  assert.equal(fmtClock(time),label);
}
for(const [time,label] of [[null,''],[24,'24'],[5.01,'6'],[5,'5'],[4.93,'5.0'],[.01,'0.1'],[-.01,'0.0']]){
  assert.equal(possessionClock(time),label);
}
for(const hz of [30,60,90,120,144,165,240]){
  let previous=5;
  for(let i=5*hz;i>0;i--){
    const t=i/hz,shown=Number(possessionClock(t));
    assert(shown<=previous && shown>=t-1e-8 && shown-t<.1+1e-8);
    assert.equal(Number(fmtClock(t)),shown);
    previous=shown;
  }
}
let calls=0;
const game={quarter:4,qlen:180,clock:0,pendingEnd:true,score:[70,71]};
const sound={buzzer(){calls++}};
periodHorn(game,sound);
periodHorn(game,sound);
assert.equal(calls,1);
game.quarter++;
periodHorn(game,sound);
assert.equal(calls,2);
const r=new Rally();
const shot={kind:'jump',buzzer:true};
r.score(1,3,5,25,game,shot);
assert.equal(arenaPlay(1,3,shot,r,r.moment),'壓哨反超');
game.score[0]=71;
r.score(0,1,5,27,game,{kind:'ft'});
assert.equal(r.moment.label,'追平');
game.pendingEnd=false;game.clock=.25;
game.score[1]=74;
r.score(1,3,5,28,game,{kind:'jump',lateRelease:true});
assert.equal(r.moment.label,'取得領先');
assert.equal(arenaPlay(0,2,{kind:'layup'},r,null),'');
assert.equal(arenaPlay(0,2,{kind:'dunk'},r,null),'SLAM DUNK');
assert.equal(arenaPlay(1,3,{},r,null),'3  POINTS');
assert.equal(arenaPlay(1,2,{}, {team:1,points:8},null),'8 – 0   RUN');
console.log('Clocks, late free throws, overtime and confirmed ribbons passed');
