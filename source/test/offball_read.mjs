// Replay both sides of the same visible play. Never read AI destinations,
// future catches or shot outcomes. No animation may change court positions.
import assert from 'node:assert/strict';
import {ROSTER} from '../src/roster.js';
import {PlayerReaction} from '../src/player-reaction.js';

const roster=ROSTER.flatMap((squad,team)=>squad.map(([,,,num])=>num+team*100));
assert.equal(roster.length,ROSTER.flat().length);
function setup(id,hz){
  const r=new PlayerReaction(id);
  const p={team:0,onCourt:true,pos:Object.freeze({x:0,z:0}),vel:{x:0,z:0},
    A:{an:{root:{yaw:0}},bl:{on:false},near:[],reach:[]}};
  const h={team:1,pos:{x:0,z:6}};
  const mark={team:1,pos:{x:2,z:1},vel:{x:0,z:0}};
  const b={state:'held',holder:h,pos:{x:0,y:1.1,z:6},vel:{x:0,z:0}};
  function tick(seconds,assignment=null,phase='live'){
    for(let n=0;n<Math.round(hz*seconds);n++){
      p.A.look=b.pos;
      r.step(p,1/hz,phase,b,assignment);
      assert(Number.isFinite(r.ready+r.chest+r.turn+r.raise+r.sway+p.A.look.y));
      assert(Math.abs(r.raise)<.09 && Math.abs(r.bank)<=1 && r.brace<=1);
    }
  }
  return {r,p,h,b,mark,tick};
}
let count=0;
const peaks=new Set();
for(const id of roster)for(const hz of [30,60,90,120,144,165,240]){
  for(const sign of [1,-1]){
    // Check a man cutting away from the ball, including when guarding him
    // tightly. Weight should swing back to the ball when its handler drives.
    const {r,p,h,b,mark,tick}=setup(id,hz);
    p.guard=true;
    mark.pos.x*=sign;
    const idle=setup(id,hz);
    idle.p.guard=true;idle.mark.pos.x*=sign;
    mark.vel.x=sign*4;
    tick(.38,mark);idle.tick(.38,idle.mark);
    assert(sign*(p.A.look.x-idle.p.A.look.x)>1.3);
    assert(sign*r.turn>.32 && r.brace>.45);
    assert(r.brace>idle.r.brace+.4);
    h.pos.z=b.pos.z=1.2;
    tick(.45,mark);
    assert(Math.abs(p.A.look.x)<.01 && r.brace<.05);
    assert.equal(b.pos.x,0);
    // A new assignment can replace the old one without a stale target.
    h.pos.z=b.pos.z=6;mark.pos.z=-3;mark.pos.x=0;
    tick(.6,mark);assert(Math.abs(p.A.look.x)<.01);
    tick(.5,h);assert.equal(p.A.look.x,0);
    // A stale negative cut timer must not keep a stationary wing loaded.
    h.team=0;h.pos.x=b.pos.x=3*sign;
    p.guard=false;p.cutting=1.2;p.vel.z=4;
    tick(.9);
    assert(sign*r.bank>.5 && r.ready>.64);
    p.cutting=-.009;p.vel.z=0;
    tick(.8);assert(r.ready<.3 && r.brace<.01);
    count++;
  }
  // Track the near passing lane without reading the predicted endpoint.
  const {r,p,h,b,tick}=setup(id,hz);
  b.state='pass';b.holder=null;
  b.pass={to:h,get tgt(){throw Error('predicted receiver')}};
  b.pos=Object.freeze({x:.7,y:1.4,z:2.6});
  b.vel=Object.freeze({x:0,z:-12});
  tick(.3);
  assert(r.brace>.65 && r.ready>.55 && p.A.look.z<b.pos.z-.55);
  const peek=p.A.look.z;
  b.pos={...b.pos,y:3.1};tick(.6);
  assert(p.A.look===b.pos && r.brace<.045);
  b.state='loose';b.pass=null;b.pos.y=.38;
  tick(.4);assert(r.brace>.7 && p.A.look.z<=peek);
  b.pos.x=5;tick(.7);
  assert(p.A.look===b.pos && r.brace<.025);
  b.state='held';b.holder=h;
  tick(.85);
  assert(r.changeAge===-1 && r.brace<.001);
  b.holder={...h,team:0};
  tick(.25);assert(r.brace>.09);
  if(hz===60)peaks.add(r.brace.toFixed(3));
  tick(.98);assert(r.changeAge===-1 && r.brace<.04);
  for(const flag of ['screening','fallen','follow','post','pairing','chat','lookQ']){
    r.reset();p[flag]=true;
    p.cutting=1.5;p.vel.z=4;
    tick(.4);
    assert(r.brace===0 && p.A.look===b.pos,flag);
    p[flag]=false;
  }
  r.reset();tick(.4);
  const before=r.brace,tilt=r.chest;
  assert(before>.45);
  p.A.near.push({});
  tick(1/hz);assert(r.brace>0 && r.brace<before);
  assert(Math.abs(r.chest-tilt)<.02);
  tick(.5);assert(r.brace<.001);
  p.A.near.length=0;r.reset();
  tick(.3,null,'dead');assert.equal(r.brace,0);
}
assert(peaks.size>12);
console.log(count,'mirrored defensive reads and cuts,',peaks.size,'distinct turnover responses at 60 Hz');
