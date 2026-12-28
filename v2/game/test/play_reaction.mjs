// Exercise the actual event dispatch, including both teams and the bench.
import assert from 'node:assert/strict';
import {ROSTER} from '../src/roster.js';
import {PlayerReaction,reactToPlay} from '../src/player-reaction.js';

const roster=ROSTER.map((squad,team)=>squad.map(([,,,n],i)=>{
  const r=new PlayerReaction(n+100*team,['hot','joker','cool','young','iron'][i%5]);
  const A={an:{reaction:r,root:{yaw:0}},bl:{on:false},look:null};
  return {team,A,onCourt:i<5,vel:{x:0,z:0},pos:{x:0,z:0}};
}));
const all=roster.flat(),reaction=p=>p.A.an.reaction;
const tick=(p,phase='dead',ball={state:'dead'})=>reaction(p).step(p,1/60,phase,ball);
const advance=n=>{for(let i=0;i<n;i++)for(const p of all)tick(p)};
const reset=()=>all.forEach(p=>reaction(p).reset());
for(const [team,squad] of roster.slice(0,2).entries()){
  const other=roster[1-team];
  for(const [i,scorer] of squad.entries()){
    reset();
    const passer=squad[(i+1)%5],bench=squad[(i+2)%5+5],def=other[2];
    const s=reaction(scorer),a=reaction(passer),b=reaction(bench);
    const was=scorer.onCourt;scorer.onCourt=true;
    reactToPlay(roster,'score',scorer,{team,asst:passer,big:true});
    assert(s.playTime>a.playTime && b.playTime<-.15);
    assert.equal(a.acknowledge,scorer);
    assert.equal(s.acknowledge,passer);
    advance(8);
    assert(s.joy>0 && b.joy===0);
    advance(27);
    assert(s.joy>.75 && a.joy>.56 && b.joy>.38 && reaction(def).regret>.28);
    passer.pos.z=2;passer.pos.x=1;
    const gaze={x:0,y:1.7,z:5};scorer.A.look=gaze;
    tick(scorer);assert(scorer.A.look.x>.8);
    scorer.A.look=gaze;scorer.chat={};tick(scorer);assert.equal(scorer.A.look,gaze);
    scorer.chat=null;scorer.A.look=null;passer.pos.z=passer.pos.x=0;
    // A turnover can interrupt the response without a neutral frame.
    const joy=s.joy;
    reactToPlay(roster,'steal',def,{on:scorer});
    assert.equal(s.joy,joy);
    advance(10);assert(s.surprise>.63 && s.joy>0);
    advance(21);assert(s.regret>.52 && reaction(def).joy>.45);
    advance(150);assert(all.every(p=>!reaction(p).playLife&&!reaction(p).acknowledge));
    for(const [k,info] of [['miss',{}],['ft',{made:false}],['foul',{on:def}],['viol',{}]]){
      reset();reactToPlay(roster,k,scorer,info);advance(24);
      assert(s.regret>.54 && s.joy===0,k);
    }
    reset();reactToPlay(roster,'ft',scorer,{made:true});advance(23);
    assert(s.joy>.31 && s.joy<.66);
    reset();reactToPlay(roster,'block',def,{on:scorer});advance(11);
    assert(s.surprise>.65);
    tick(scorer,'live',{state:'pass',pass:{to:scorer}});
    assert(s.ready>0 && !s.freePose);
    for(const flag of ['rim','fold','hd']){
      scorer.A[flag]={};tick(scorer);assert(!s.freePose);scorer.A[flag]=null;
    }
    scorer.onCourt=was;
  }
  reset();reactToPlay(roster,'end',null,{win:team});advance(42);
  assert(squad.every(p=>reaction(p).joy>.58));
  assert(other.every(p=>reaction(p).regret>.52));
}
console.log('All 20 players, scoring, assisting, bench delays, interrupts, gaze, protected ball contacts and final result passed');
