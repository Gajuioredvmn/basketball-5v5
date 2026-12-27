// Exercise the actual dead-ball selector. Two successive first-time scorers
// used to repeat the same fist pump, even on opposite teams.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {book,profiles,Rally,Responses} from '../src/response-book.js';

const source=readFileSync(new URL('../src/parts/11c_responses.js',import.meta.url),'utf8')
  .replace(/^import .*$/gm,'');
const S={gameT:0,phase:'dead'};
const by=Object.fromEntries(book(3).map(c=>[c.clip,{l:50}]));
const math=Object.create(Math);
math.random=()=>{throw Error('unexpected gameplay RNG draw')};
const sim=runInNewContext(source+'\n;({rally,responseStep,cueResponse})',{
  Math:math,Rally,S,db:{by},ball:{state:'dead'},speedOf:()=>0,isUser:()=>false,
  gesture(p,clip){p.A.an.ov={clip};return true}
});
function player(id){
  const responses=new Responses(id);
  return {onCourt:true,face:{respond:()=>true},A:{bl:{on:false},an:{reaction:{feel:{responses}}}}};
}
const play=(p,key,option={})=>{
  S.gameT+=.3;
  const a=p.A.an;
  a.ov=null;a.reaction.exchange=option.exchange;
  sim.cueResponse(p,key,0,null,1,option.three);
  if(!sim.responseStep(p,1/60,2))return;
  return a.ov.response.clip;
};

const a=player(11),b=player(109);
assert.equal(play(a,'finish',{three:true}),'gPump');
assert.notEqual(play(b,'finish',{three:true}),'gPump');
sim.rally.reset();
assert.equal(play(player(109),'finish',{three:true}),'gPump');

// Neither a failed facial cue nor an interrupted setup reserves a take.
sim.rally.reset();
const blocked=player(11);
blocked.face.respond=()=>false;
assert.equal(play(blocked,'finish'),undefined);
S.phase='live';
assert.equal(play(player(109),'finish'),undefined);
S.phase='dead';
assert.equal(play(player(11),'finish'),'gPump');

// Added variety must preserve the scorer/passer roles and the player's
// own rotation. Each tiny pool remains playable when all takes are recent.
const exchange={event:{assisted:true,clutch:false}};
const scorer=['gPass','gThumb','wChest'];
const passer=['gClap','gClap2','wHi','dUp','wClasp'];
for(const {id} of profiles){
  const p=player(id);
  for(const [key,pool] of [['finish',scorer],['assist',passer]]){
    const shown=pool.map(()=>play(p,key,{exchange}));
    assert.deepEqual(new Set(shown),new Set(pool));
    const next=play(p,key,{exchange});
    assert(pool.includes(next)&&next!==shown.at(-1));
  }
  const baskets=Array.from({length:8},()=>play(p,'finish'));
  assert.equal(new Set(baskets).size,8);
  assert(!baskets.includes('gThree2') && !baskets.includes('gAnd1'));
}
console.log('Cross-team responses, interrupted cues, assist roles and scoring eligibility passed for all 20 players');
