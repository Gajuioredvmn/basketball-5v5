// Each athlete rotates without replacement within a situation, including
// the two teams' reserves. Test the scripted choices independently of RNG.
import {book,contexts,profiles,Responses,Rally} from '../src/response-book.js';
import {ROSTER} from '../src/roster.js';
import assert from 'node:assert/strict';
const ids=ROSTER.flatMap((team,t)=>team.map(([,,,num])=>t*100+num));
assert.deepEqual(profiles.map(p=>p.id),ids);
const all=new Set();
for(const id of ids){
  const controller=new Responses(id),cards=book(id);
  assert.equal(cards.length,100);
  for(const key of ['face','clip','slot','title'])
    assert.equal(new Set(cards.map(c=>c[key])).size,100,key);
  assert(cards.some(c=>c.clip===controller.profile.favorite));
  for(const group of contexts){
    const seen=new Set();
    for(let n=0;n<10;n++){
      const card=controller.choose(group.key);
      assert(card.face!==card.accent && card.title && card.actor===ids.indexOf(id));
      const k=[card.face,card.accent].join('/');
      assert(!all.has(k),k);all.add(k);
      controller.played(card,n);
      seen.add(card.clip);
    }
    assert.equal(seen.size,10);
    const last=controller.last[contexts.indexOf(group)];
    assert.notEqual(controller.choose(group.key).slot%10,last);
  }
  controller.reset();
  assert.equal(controller.choose('finish',()=>false),undefined);
  for(let n=0;n<20;n++){
    const card=controller.choose('finish',c=>c.clip!=='gThree2');
    assert.notEqual(card.clip,'gThree2');
    controller.played(card,n);
  }
  for(const mir of [false,true]){
    controller.reset();
    controller.wipe('hBrow',7,mir);
    assert.equal(controller.wipeLeft+controller.wipeRight,0);
    controller.wipe('hBrow',15,mir);
    assert((controller.wipeLeft>controller.wipeRight)===!mir);
    controller.wipe('hBrow',24,mir);
    assert.equal(controller.wipeLeft+controller.wipeRight,2);
    for(let i=0;i<12*60;i++)controller.cool(1/60);
    assert.equal(controller.wipeLeft+controller.wipeRight,0);
  }
}
const game=new Rally();
assert.equal(game.score(0,2,1,5),0);
assert(game.score(0,3,1,12)>.3);
assert.equal(game.points,5);
assert.equal(game.level(1,13),0);
assert.equal(game.level(0,54),0);
game.score(1,1,1,55);assert.equal(game.points,1);
game.score(1,3,2,59);assert.equal(game.points,3);
// Read the scoreboard after a confirmed make. A tie, a go-ahead basket
// and a lead extended have different meanings, including on free throws.
const close=new Rally();
const match=(score,clock=10)=>({score,clock,qlen:180});
assert.equal(close.score(0,3,4,20,match([67,66]),{kind:'jump'}),1);
assert.deepEqual(close.moment,{team:0,points:3,label:'反超',clutch:true,until:22.15});
assert.equal(close.level(1,21),0);
assert(close.level(0,22.16)<.2);
close.score(1,1,4,23,match([67,67]),{kind:'ft'});
assert.equal(close.moment.label,'追平');
close.score(1,1,4,24,match([67,68]),{kind:'ft'});
assert.equal(close.moment.label,'取得領先');
close.score(1,2,4,30,match([67,70]),{kind:'layup'});
assert.equal(close.moment.label,'上籃');
assert(!close.moment.clutch);
assert.equal(close.moment.until,31.1);
close.score(0,3,3,42,match([70,70]),{kind:'jump'});
assert.equal(close.moment,null);
close.score(1,2,4,45,match([70,72],46),{kind:'jump'});
assert.equal(close.moment,null);
close.score(0,2,5,48,match([72,72]),{kind:'dunk'});
assert.equal(close.moment.label,'追平');
close.reset();
assert.equal(close.moment,null);
const hot=new Responses(7),cool=new Responses(3);
assert(hot.contact(101,5,1));
assert(!cool.contact(101,5,1));
hot.disputeUntil=40;assert(!hot.contact(101,25,1));
hot.reset();assert.equal(hot.heat,0);
console.log(`${ids.length} profiles, ${all.size} unique primary + secondary pairs, rotations, wipe, recovery and runs passed`);
