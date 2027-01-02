// Run the same live shoot-or-share decision as the match, with a better shot
// available on the wing. The straight-line rule is also the regression control.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {indirectPass,passStyle,readLane} from '../src/passing.js';
import {ROSTER} from '../src/roster.js';
const source=readFileSync(new URL('../src/parts/10_ai.js',import.meta.url),'utf8')
  .replace(/^import .*indirectPass.*$/m,'');
const teams=[[],[]],S={phase:'live',fc:true,clock:40,shotClock:15,gameT:4};
const opp=p=>teams[1-p.team],basketX=t=>t?-12.725:12.725;
const options=readFileSync(new URL('../src/parts/05_dunk_pass.js',import.meta.url),'utf8');
const eligibility=options.slice(options.indexOf('function passOption('),options.indexOf('function passTarget('));
const ai=runInNewContext(eligibility+source+'\n;({laneClear,canFeed,shootOrShare})',{
  clubAI:()=>({}),HX:14.325,HZ:7.62,inboundFeet:[0,1],
  V3:()=>null,S,teams,opp,basketX,hyp:Math.hypot,indirectPass,
  clamp:(x,l,h)=>Math.max(l,Math.min(x,h)),isUser:p=>p.user,
  nearestOpp:p=>[opp(p)[0],1.65],isThreeSpot:()=>false,distB:()=>7,
  inFront:(team,x)=>x*(team?-1:1)>.05,airborne:p=>p.jy>.06,
  downed:p=>p.fallen,eta:()=>4,shotProb:p=>p.open?.92:.21,
  NOGATE:2,startShot:()=> 'shot',doPass:(p,t)=>passStyle(readLane(p,t,opp(p)),p.post,false,p)
});
let cases=0;
for(const team of [0,1])for(const [model] of ROSTER[team])for(const side of [-1,1]){
  const dir=team?-1:1;
  const vec=(forward,lateral)=>({x:dir*forward,z:-dir*side*lateral});
  const along=(d,s=0)=>vec(.6*d-.8*s,.8*d+.6*s);
  const p={team,vel:vec(0,0),pos:vec(1,0),facing:dir*Math.PI/2,
    A:{hand:+(side<0),bl:{}},pass:1,holdT:1};
  const to={team,pos:vec(4,4),vel:vec(0,0),open:true,onCourt:true,scale:1,A:{body:{P:new Float32Array(6)}}};
  teams[team]=[p,to];
  function guard(distance,offset=0,height=1.2){
    const v=along(distance,offset),pos={x:p.pos.x+v.x,z:p.pos.z+v.z},P=new Float32Array(42);
    for(const h of [27,39])P.set([pos.x,height,pos.z],h);
    return {pos,vel:vec(0,0),A:{body:{P}},scale:1};
  }
  function check(expected,...def){
    teams[1-team]=def;S.shareT=0;
    const label=[model,side,expected].join(' ');
    assert.equal(ai.laneClear(p,to),def.length===0,label);
    assert.equal(ai.shootOrShare(p),expected,label);
    cases++;
  }
  const close=guard(1.65);
  check('lookaway');                         // unchanged direct pass
  check('hook',close);
  const saved=to.pos.z;
  for(const z of [-7.8,7.8]){
    to.pos.z=z;
    assert.equal(ai.canFeed(p,to),false,'no direct or indirect feed over the line');
  }
  to.pos.z=saved;
  check('shot',guard(1.65,0,1.9));           // raised hands close the high lane
  check('shot',{...close,jy:.14});
  check('shot',guard(.74));                  // cannot gather beside the body
  check('shot',close,guard(3.4));
  check('shot',close,guard(4.9,1.26));        // target covered
  check('shot',close,{...guard(3.2,1.7),vel:along(0,-3.1)});
  p.A.bl.fly=true;check('shot',close);p.A.bl.fly=false;
  S.phase='inbound';check('shot',close);S.phase='live';
  S.shotClock=2;check('shot',close);S.shotClock=15;
  to.cutting=.7;to.vel=along(2.2);
  check('pocket',guard(1.65,.51,1.96));
  check('shot',guard(1.65,0,1.96));           // no space beside defender's legs
  check('shot',guard(1.65,.51,1.15));         // low hand reaches the window
  to.cutting=0;to.vel=along(0);p.vel=vec(2.8,0);p.drib=true;
  check('wrap',guard(1.45,-.77));
  p.A.hand=1-p.A.hand;check('shot',guard(1.45,-.77));
}
console.log(cases,'live AI wing reads, including moving help, hands, clock and blocked lanes');
