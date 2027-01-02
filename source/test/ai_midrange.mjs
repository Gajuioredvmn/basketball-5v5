// Match-up decisions use court-relative positions and velocities. Test
// both sides, rotated bodies and fast breaks with a trailing defender.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {ROSTER,ARCH} from '../src/roster.js';
import {HX,HZ,BASKET_X} from '../src/const.js';

const src=readFileSync(new URL('../src/parts/10_ai.js',import.meta.url),'utf8');
const start=src.indexOf('function midrangeRead(');
assert(start>0);
const read=runInNewContext(src.slice(start,src.indexOf('\n}',start)+2)+'\nmidrangeRead',{
  HX,HZ,clubAI:()=>({}),smart:()=>true,S:{phase:'live'},downed:p=>p.fallen,airborne:p=>p.air
});
for(const [team,rows] of ROSTER.entries())for(const [model,,,,arch] of rows){
  for(const angle of [-.45,.45]){
    const sign=team?-1:1,bx=BASKET_X*sign,x=sign*Math.cos(angle),z=sign*Math.sin(angle);
    const v=d=>({x:d*x,z:d*z});
    function pick(d,s,g,w=0,flags={},state={}){
      const pos={x:bx-x*d,z:-z*d},p={pos,vel:v(s),drib:true,...ARCH[arch].m,...flags};
      const q={pos:{x:pos.x+x*g,z:pos.z+z*g},vel:v(w),...state};
      return read(p,q,Math.abs(g),d,bx);
    }
    assert.equal(pick(3.4,.15,.95),'fade',model);
    assert.equal(pick(4,.15,1.85,-2.1),'fade',model);
    assert.equal(pick(5.4,2.6,2.7),'pull',model);
    assert.equal(pick(4,.15,1.05,2.5),undefined,model);
    assert.equal(pick(4,.15,-.9),undefined,model);
    assert.equal(pick(5.4,2.6,-2.7),undefined,model);
    assert.equal(pick(8,.15,1.1),undefined,model);
    for(const state of [{fallen:true},{air:true}])
      assert.equal(pick(4,.15,1.1,0,{},state),undefined,model);
    for(const flags of [{post:{}},{lastMove:'spin',lastMoveT:.2},{sbShot:true},{forceJS:'j1'}])
      assert.equal(pick(4,.15,1.1,0,flags),undefined,model);
  }
}

// Once a shot is selected, compare that same expected value with the
// wing. Repricing it as an ordinary jumper loses a close-out fade.
const decision=src.indexOf('function shootOrShare(');
const court={S:{gameT:5,clock:25,shotClock:12},teams:[[]],smart:()=>true,
  nearestOpp:()=>[{},1],distB:()=>4,isThreeSpot:()=>false,basketX:()=>12.725,
  clubAI:()=>({}),roomAtRelease:()=>1,shotProb:()=>.45,airborne:()=>false,canFeed:()=>true,
  inFront:()=>true,hyp:Math.hypot,mateChance:(p,t)=>t.value,
  startShot:(p,read)=>read,aiShot:(p,read)=>read,doPass:()=> 'pass'};
const choose=runInNewContext(src.slice(decision,src.indexOf('\n}',decision)+2)+'\nshootOrShare',court);
const guard={team:0,holdT:.5,pos:{x:8.725,z:0},vel:{x:0,z:0},pass:1,A:{bl:{}}};
const wing={team:0,pos:{x:7,z:4},value:1.14};
court.teams[0]=[guard,wing];
assert.equal(choose(guard,'fade',1.02),'fade');
assert.equal(choose(guard,'pull',.90),'pass');
court.S.gameT+=1;
wing.value=1.35;
assert.equal(choose(guard,'fade',1.02),'pass');
