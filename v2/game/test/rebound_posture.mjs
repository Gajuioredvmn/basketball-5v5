// Exercise the real arm priority chain, pose layer and shot clock together.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {PlayerReaction} from '../src/player-reaction.js';
import {articulate,shapeHand} from '../src/expression-motion.js';
import {fittedPoses} from '../src/hand-poses.js';
import {ROSTER} from '../src/roster.js';
import {MoDB} from '../src/mocap.js';
import {B,NB,clamp,smooth,damp} from '../src/skel.js';
const source=readFileSync(new URL('../src/parts/11_update.js',import.meta.url),'utf8');
const mo=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const db=new MoDB(mo.buffer.slice(mo.byteOffset,mo.byteOffset+mo.byteLength));
const ctx={S:{phase:'live'},BN:B,hyp:Math.hypot,clamp,smooth,distB:p=>p.range,
  looseReach:()=>false,fetching:()=>false};
const arms=runInNewContext(source.slice(source.indexOf('function arms(p,'),source.indexOf('function think(p,'))+'\narms',ctx);
const roster=ROSTER.flatMap((squad,t)=>squad.map(([name,,,num])=>[name,num+t*100]));
assert.equal(roster.length,ROSTER.flat().length);
const rates=[30,60,90,120,144,165,240];
const frame={L:new Float32Array(4*NB),h:new Float32Array(3)};
function setup([name,id],dir=1){
  const r=new PlayerReaction(id,'cool');
  const body={L:new Float32Array(4*NB),P:new Float32Array(3*NB),c:{name,build:{parts:true}}};
  body.P[3*B.LArm+1]=body.P[3*B.RArm+1]=1.6;
  const an={b:body,root:{yaw:0},sim:{vx:0,vz:0},reaction:r,feet:[{lock:true},{lock:true}]};
  const A={an,body,bl:{on:false},k:.96,reach:[null,null],rw:[0,0]};
  const p={A,vel:{x:0,z:0},facing:0,pos:{x:0,z:0},onCourt:true,sta:.9,
    range:1.6,boxing:{pos:{x:.26*dir,z:-.59}},num:id,noGrabT:0};
  const ball=ctx.ball={state:'shot',pos:{x:.92*dir,y:3.3,z:.48},vel:{y:3},
    holder:null,shot:{team:0,t:0,kind:'jump',shooter:{}}};
  function tick(dt){
    ball.shot.t+=dt;
    arms(p,dt);
    r.step(p,dt,'live',ball);
    body.L.set(frame.L);
    articulate(an,dt);
  }
  return {r,p,A,an,body,ball,tick};
}
let maxStep=0,maxTurn=0,maxFinger=0,reads=new Set();
for(const [n,player] of roster.entries()){
  const c=db.by.dStance;
  db.sample(c.s+.4*c.l,n%2,frame);
  const snapshots=[];
  for(const hz of rates){
    const sign=n%2?-1:1;
    const {r,p,A,body,ball,tick}=setup(player,sign);
    const near=sign>0?0:1;
    const dt=1/hz;
    body.fp=[new Float32Array(16),new Float32Array(16)];
    body.setFingers=(h,name)=>body.fp[h].set(fittedPoses[name]);
    A.last=[[],[]];A.fp=[];
    let previous,seal,sealNormal,sealGrip,lastNormal;
    for(let i=0;i<hz;i++){
      if(i===Math.floor(hz*.5)){
        seal=A.reach[near].y;
        sealNormal=A.reach[near].n.slice();
        sealGrip=body.fp[near].slice();
        assert(r.board.box>.96 && r.board.brace*sign>.54 && seal<1.57);
        ball.vel.y=-4;
      }
      tick(dt);
      for(let h=0;h<2;h++){
        // Actor.reachArms applies a 50 ms half-life before shapeHand.
        const target=A.reach[h],f=body.fp[h];
        A.rw[h]+=(target.w-A.rw[h])*(1-damp(.05,dt));
        const prior=h===near && sealNormal ? f.slice() : null;
        shapeHand(A,h,dt);
        if(prior){
          const last=lastNormal || sealNormal;
          maxTurn=Math.max(maxTurn,hz*Math.hypot(...target.n.map((v,j)=>v-last[j])));
          lastNormal=target.n.slice();
          for(let j=0;j<13;j++)maxFinger=Math.max(maxFinger,hz*Math.abs(f[j]-prior[j]));
        }
      }
      if(hz===60 && i===6)reads.add(r.board.weight);
      const [left,right]=A.reach;
      assert(left.x>0 && right.x<0);
      for(const t of A.reach){
        assert(Math.abs(Math.hypot(...t.n)-1)<1e-6);
        assert(t.w>=0 && t.w<.91 && t.hl>.025);
        assert(Math.hypot(t.x,t.y-1.6,t.z)<.55);
      }
      if(previous)maxStep=Math.max(maxStep,Math.abs(previous-left.y)*hz);
      previous=left.y;
      assert(body.L.every(Number.isFinite));
      assert.deepEqual(body.L.subarray(4*B.LUpLeg),frame.L.subarray(4*B.LUpLeg));
    }
    assert(A.reach[near].y>seal+.36 && A.reach[near].y>A.reach[1-near].y+.09);
    const palm=A.reach[near].n,f=body.fp[near];
    assert(palm[1]>sealNormal[1]+.16 && -sign*palm[0]>.59,'turn up and in');
    assert(palm[1]>A.reach[1-near].n[1]+.02,'near hand leads');
    assert(f[1]<sealGrip[1]-.27 && f[12]>sealGrip[12]+.1,'thumb clears and pads spread');
    assert(f[8]>.15 && f[11]>f[8]+.04,'fingers still cupped');
    snapshots.push(A.reach[near].y);
    p.action='rebound';
    tick(dt);
    assert.deepEqual(A.reach,[null,null]);
    assert.equal(r.board.weight,0);
  }
  assert(Math.max(...snapshots)-Math.min(...snapshots)<.006);
}
assert(maxStep<7 && reads.size>=12,[maxStep,reads.size]);
for(const key of ['fallen','post','cel','follow','pairing','guardingRim','shooter','cut','outside','gesture','jump','manual']){
  const {p,A,an,ball,tick,r}=setup(roster[0]);
  if(key==='guardingRim')A.rim={};
  else if(key==='shooter')ball.shot.shooter=p;
  else if(key==='outside')p.range=4;
  else if(key==='gesture')an.ov={};
  else if(key==='jump')an.air=1;
  else if(key==='cut')ball.shot.kind='dunk';
  else if(key==='manual')p.xreach=[{x:1},null];
  else p[key]=true;
  tick(1/60);
  assert.equal(r.board,null,key);
  if(key==='manual')assert.equal(A.reach[0].x,1);
}
// Mirroring both the player and the basket should keep the offensive
// shoulder lead. The make/miss prediction must not change that result.
for(const dir of [1,-1]){
  const straight=setup(roster[3],dir),reverse=setup(roster[3],-dir);
  straight.ball.shot.make=true;reverse.ball.shot.make=false;
  reverse.p.facing=reverse.an.root.yaw=Math.PI;
  reverse.ball.pos.z*=-1;reverse.p.boxing.pos.z*=-1;
  for(const candidate of [straight,reverse]){
    ctx.ball=candidate.ball;
    candidate.ball.vel.y=-4;
    for(let i=0;i<40;i++)candidate.tick(1/60);
  }
  for(let i=0;i<2;i++){
    const a=straight.A.reach[i],b=reverse.A.reach[i];
    assert(Math.hypot(a.n[0]+b.n[0],a.n[1]-b.n[1],a.n[2]+b.n[2])<1e-6);
    assert(Math.abs(a.y-b.y)<1e-6 && Math.abs(a.x+b.x)<1e-6 && Math.abs(a.z+b.z)<1e-6);
  }
  assert.deepEqual(straight.body.L,reverse.body.L);
}
for(const key of ['escaped','front','leaping','far']){
  const {p,r,tick}=setup(roster[8]);
  if(key==='escaped')p.boxing.beatBoxT=.45;
  if(key==='front')p.boxing.pos.z=.45;
  if(key==='leaping')p.boxing.jy=.25;
  if(key==='far')p.boxing.pos.x=2;
  for(let i=0;i<30;i++)tick(1/60);
  assert.equal(r.board.box,0);
}
const outlet=setup(roster[8]);
outlet.p.range=9;
outlet.ball.pos.x=-8;
for(let i=0;i<30;i++)outlet.tick(1/60);
assert(outlet.r.ready<.35 && !outlet.r.board);
const {r,p,ball,tick}=setup(roster[2]);
for(let i=0;i<30;i++)tick(1/60);
assert.equal(r.board.weight,1);
assert(r.ready>outlet.r.ready+.4);
ball.state='dead';
tick(1/60);
assert(r.board.weight>.7 && r.board.weight<1);
for(let i=0;i<40;i++)tick(1/60);
assert.equal(r.board.weight,0);
assert(maxTurn<6 && maxFinger<2.5,[maxTurn,maxFinger]);
console.log('Rebound posture passed for 20 players at seven rates, both shoulder leads, palm and finger preparation, release and higher-priority actions');
