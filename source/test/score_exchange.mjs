import {ROSTER} from '../src/roster.js';
import assert from 'node:assert/strict';
import {PlayerReaction} from '../src/player-reaction.js';
import {profiles} from '../src/response-book.js';
import {planExchange,exchangeStep} from '../src/score-exchange.js';

const freeze=Object.freeze;
const at=319.25,dt=1/60;
const dead=freeze({state:'dead',holder:null});
const read=p=>p.A.an.reaction.exchange;
function player(i,x,z,facing=0,o={}){
  const {id,nature}=profiles[i],r=new PlayerReaction(id,nature);
  assert.equal(r.feel.responses.profile.id,id);
  // Only exchange metadata belongs to these routines. Strict-mode writes
  // to motion, possession, control or any other reaction field must fail.
  const reaction=new Proxy(r,{set(target,key,value){
    assert.equal(key,'exchange');target.exchange=value;return true;
  }});
  const A=freeze({bl:freeze({on:false}),...o.A,an:freeze({reaction,...o.an})});
  return freeze({onCourt:true,team:Math.floor(id/100),pos:freeze({x,z}),facing,
    vel:freeze({x:0,z:0}),...o,A});
}
function step(p,t,delta=dt,phase='dead',ball=dead,controlled=false,ib=null){
  const match=freeze({gameT:at+t,phase,ib,score:freeze([74,72])});
  exchangeStep(p,match,ball,delta,controlled);
  return read(p);
}
function pair(i=0,side=1,o={},clutch=false){
  const j=profiles.findIndex(q=>q.id!==profiles[i].id && Math.floor(q.id/100)===Math.floor(profiles[i].id/100));
  const a=player(i,0,0,0,o),b=player(j,1.8*side,3,Math.PI);
  const e=planExchange(a,freeze([a,b]),freeze({asst:b}),at,clutch);
  assert(e && e.partner===b && e.leader===a && e.assisted);
  assert(read(a).event===e && read(b).event===e && read(a).mate===b && read(b).mate===a);
  assert(e.delay>0 && e.reply>e.delay+.1);
  return {a,b,e};
}

function motion(i,hz,side,reverse){
  const {a,b,e}=pair(i,side,{},i%2===0);
  const order=reverse?[b,a]:[a,b];
  const stats=[a,b].map(()=>({first:0,nod:0,yaw:0,dip:0,lift:0}));
  for(let frame=0;frame<=hz*1.65;frame++){
    const t=frame/hz;
    for(const p of order){
      if(!read(p))continue;
      const x=step(p,t,1/hz);
      if(!x)continue;
      const n=stats[+(p===b)];
      if(t<x.delay)assert.equal(x.focus,0);
      if(x.focus>.015 && !n.first)n.first=t;
      if(x.pitch>.006 && !n.nod)n.nod=t;
      assert(x.focus>=0 && x.focus<=1 && Math.abs(x.pitch)<.18);
      const signed=x.yaw*side;
      assert(signed>=-1e-7 && signed<.17);
      n.yaw=Math.max(signed,n.yaw);
      n.dip=Math.min(x.lift,n.dip);
      n.lift=Math.max(x.lift,n.lift);
    }
  }
  assert(!read(a) && !read(b));
  const [first,answer]=stats;
  assert(first.first>e.delay && answer.first>e.reply && answer.first>first.first+.06);
  for(const n of stats)assert(n.nod>n.first && n.yaw>.02);
  assert(first.dip<-.006 && answer.lift>.016);
  return stats;
}

const rng=Math.random;
Math.random=()=>{throw Error('unexpected gameplay RNG draw')};
try{
  assert.equal(profiles.length,ROSTER.flat().length);
  for(let i=0;i<profiles.length;i++)for(const hz of [30,60,120,240]){
    const baseline=motion(i,hz,1,false);
    assert.deepEqual(motion(i,hz,1,true),baseline,'player update order changed the reply');
    const reflected=motion(i,hz,-1,true);
    for(const j of [0,1])for(const k of Object.keys(baseline[j]))
      assert(Math.abs(baseline[j][k]-reflected[j][k])<1e-9,'left/right mismatch');
  }

  // A nearby teammate may answer a big play, never claim a distant assist.
  const s=player(0,0,0),near=player(1,2,1),far=player(2,0,10.1);
  const team=[s,near,far];
  assert(!planExchange(s,team,{},at,false));
  assert(!planExchange(s,team,{asst:far,big:true},at,true));
  assert.equal(planExchange(s,team,{big:true},at,false).partner,near);
  const wing=player(2,0,6);
  assert(!planExchange(s,[s,wing],{big:true},at,false));
  assert.equal(planExchange(s,[s,wing],{},at,true).partner,wing);
  for(const invalid of [{team:1},{hidden:true},{onCourt:false},{fallen:true},
      {pairing:{}},{chat:{}},{dunk:{}},{A:{rim:true}}]){
    const q=player(1,0,1,0,invalid);
    assert(!planExchange(s,[s,near,q],{asst:q},at,true));
  }
  assert(!planExchange(s,[s,player(1,.1,.1)],{big:true},at,true));
  const held=pair(0,1,{dunk:{grip:true}});
  assert(held.e.delay>pair().e.delay+.3);

  // Turning toward a passer who started out of sight defers the nod.
  const {a,e}=pair(0,1,{facing:Math.PI});
  for(let i=1;i<=20;i++)assert.equal(step(a,e.delay+i*dt).focus,0);
  const turned=freeze({...a,facing:0});
  const awake=step(turned,e.delay+21*dt);
  assert(awake.focus>0 && awake.pitch===0 && awake.seenAt>.3);
  for(let i=22;i<=33;i++)step(turned,e.delay+i*dt);
  assert(read(turned).pitch>.02);

  for(const blocker of [{action:'shoot'},{dunk:{}},{unhook:{}},{follow:{}},
      {A:{rim:true}},{A:{reach:[{},null]}},{A:{reach:[null,{}]}},
      ...['act','pin','fall','air','over'].map(k=>({an:{[k]:true}}))]){
    const {a}=pair(1,1,blocker);
    const x=step(a,.46);
    assert(x && x.focus===0 && x.pitch===0 && x.yaw===0 && x.lift===0);
  }
  const still=pair().a,moving=pair(0,1,{vel:{x:4,z:0}}).a,crowded=pair(0,1,{A:{near:[{}]}}).a;
  for(const p of [still,moving,crowded])for(let i=1;i<=20;i++)step(p,i*dt);
  assert(read(crowded).focus>.8 && read(crowded).yaw===0 && read(crowded).lift===0);
  assert(read(moving).yaw>0 && read(moving).yaw<.5*read(still).yaw);
  for(const phase of ['live','replay','timeout','over'])assert.equal(step(pair().a,.4,dt,phase),null);
  for(const conflict of [{onCourt:false},{post:{}},{chat:{}},{fallen:true},{pairing:{}},{screening:true},
      {hidden:true},{A:{bl:{on:true}}}]){
    const {a}=pair();
    assert.equal(step(freeze({...a,...conflict,A:freeze({...a.A,...conflict.A})}),.36),null);
  }
  for(const role of ['thrower','receiver','passed']){
    const {a}=pair(),ib=role==='passed'?{step:role}:{[role]:a};
    assert.equal(step(a,.3,dt,'inbound',dead,false,freeze(ib)),null);
  }
  const q=pair().a;
  assert(step(q,.33,dt,'inbound').focus>0);
  assert.equal(step(q,.36,dt,'inbound',freeze({holder:q})),null);
  assert.equal(step(pair().a,.38,dt,'dead',dead,true),null);
  assert.equal(step(pair().a,-.01),null);
}finally{Math.random=rng}
console.log('Scorer and passer exchanges passed for 20 profiles, both directions and update orders, 30–240 Hz, turns, interrupts and gameplay-state guards');
