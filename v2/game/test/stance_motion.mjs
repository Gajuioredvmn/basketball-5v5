// Exercise the game reaction clock and real mocap, including mirrored poses.
// The added stance must never move the floor contacts or take control of a catch.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MoDB} from '../src/mocap.js';
import {NB} from '../src/skel.js';
import {ROSTER} from '../src/roster.js';
import {PlayerReaction} from '../src/player-reaction.js';
import {articulate,shapeHand} from '../src/expression-motion.js';

const file=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const db=new MoDB(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
const squad=ROSTER.flatMap((team,t)=>team.map(([name,,,n])=>({name,id:n+t*100})));
const rates=[30,60,90,120,144,165,240];
const types=['cool','hot','joker','young'];
const variations=new Set();
function rig({name,id},style){
  const r=new PlayerReaction(id,style);
  const body={L:new Float32Array(4*NB),P:new Float32Array(3*NB),c:{build:{parts:true},name},
    fp:[new Float32Array(16),new Float32Array(16)],setFingers(h){this.fp[h].fill(0)}};
  const an={reaction:r,root:{yaw:0},sim:{vx:0,vz:0},feet:[{lock:true},{lock:true}],b:body};
  const A={an,body,bl:{on:false},reach:[],fp:[],rw:[0,0],last:[[],[]]};
  const p={A,vel:{x:0,z:0},onCourt:true,sta:.75,pos:{x:0,z:0}};
  return {r,body,an,A,p};
}
const frame={L:new Float32Array(4*NB),h:new Float32Array(3)};
const ball={holder:null,state:'dead'};
for(const [index,player] of squad.entries()){
  const clip=db.by.dStance;
  db.sample(clip.s+clip.l*.42,index%2,frame);
  const peaks=[];
  for(const hz of rates){
    const {A,r,body,an,p}=rig(player,types[index%4]);
    const dt=1/hz;
    r.react(1,.6,r.notice,1.28);
    let lift=0,flex=0,loss=0,change=0,prev=0;
    for(let i=0;i<hz*3;i++){
      if(i===Math.round(hz*1.5))r.react(-1,.26,r.notice,1.14);
      r.step(p,dt,'dead',ball);
      body.L.set(frame.L);
      articulate(an,dt);
      for(let h=0;h<2;h++)shapeHand(A,h,dt);
      const a=r.stance;
      assert(a?.active && body.fp.every(v=>v.every(Number.isFinite)));
      lift=Math.max(lift,-a.pitch);
      loss=Math.max(loss,a.pitch);
      flex=Math.max(flex,a.flex);
      change=Math.max(change,Math.abs(a.flex-prev)/dt);prev=a.flex;
      assert.ok(Math.abs(a.roll)<.21 && Math.abs(a.pitch)<.24 && Math.abs(a.nod)<.14);
      if(i===hz/2 && hz===60)variations.add([a.pitch,a.roll,a.flex,a.fan].map(x=>x.toFixed(3)).join('/'));
      for(let j=0;j<4;j++)assert.equal(body.L[j],frame.L[j]);
      for(let j=14*4;j<NB*4;j++)assert.equal(body.L[j],frame.L[j]);
      for(let j=4;j<14*4;j+=4){
        const L=body.L;
        assert.ok(Math.abs(Math.hypot(L[j],L[j+1],L[j+2],L[j+3])-1)<.00001);
      }
    }
    assert.ok(lift>.04 && loss>.06 && flex>.12 && change<2.7,[player.id,hz,lift,flex,change]);
    peaks.push(flex);
    const t=r.time;
    r.step(p,0,'dead',ball);
    assert.equal(t,r.time);
    A.bl.on=true;
    r.step(p,dt,'live',ball);
    articulate(an,dt);
    assert.equal(r.stance.active,false);
  }
  assert(Math.max(...peaks)-Math.min(...peaks)<.012,'inconsistent gesture peak');
}
assert.equal(variations.size,ROSTER.flat().length);

// All opening clips have look metadata. That alone must not suppress a
// weight shift. Ball handling, on the other hand, owns the original pose.
let free=0,carry=0;
for(const [i,player] of squad.entries()){
  const c=db.by['ui'+player.id];
  assert.ok(c?.j?.lk!=null);
  const {r,A,an,p,body}=rig(player,types[i%4]);
  an.act={amb:true,c};p.cel={full:true};A.bl.on=c.b!=null;
  const hasBall=A.bl.on;
  for(let t=0;t<c.l;t++){
    db.sample(c.s+t,false,frame);
    r.step(p,1/30,'intro',ball);
    body.L.set(frame.L);articulate(an,1/30);
    assert.equal(!!r.stance?.active,!hasBall,c.n);
    assert.ok(body.L.every(Number.isFinite));
  }
  if(hasBall)carry++;
  else free++;
}
assert.ok(free && carry && free+carry===ROSTER.flat().length);

// Verify the change in tension has an appropriate sign. An offered hand
// opens, the lead hand gathers as a fist, and the shooting opponent slumps.
function snapshot(value,state,seat=false){
  const {r,A,an,p,body}=rig(squad[0],'hot');
  if(seat)A.seat={};
  const ball={state,holder:null};
  if(value)r.react(value,0,0,1.5);
  for(let i=0;i<30;i++){
    r.step(p,1/60,state==='dead'?'dead':'live',ball);
    body.L.set(frame.L);
    articulate(an,1/60);
    for(let h=0;h<2;h++)shapeHand(A,h,1/60);
  }
  return {a:r.stance,curl:body.fp[r.side===1?0:1][5]};
}
const win=snapshot(1,'dead'),miss=snapshot(-1,'dead'),idle=snapshot(0,'dead');
const offer=snapshot(0,'shot'),clap=snapshot(1,'dead',true);
assert(win.curl>idle.curl+.24 && idle.curl>offer.curl+.05);
assert(win.a.pitch<-.07 && miss.a.pitch>.07 && miss.a.shoulder<-.03);
assert.equal(clap.a.shoulder,0);assert.equal(clap.a.flex,0);
for(const key of ['pin','fall','bq','ov','over','air','act']){
  const {an,p,r,body}=rig(squad[1],'hot');
  r.react(1,.4,0,1.2);
  r.step(p,1/60,'dead',ball);
  an[key]={};body.L.set(frame.L);articulate(an,1/60);
  assert.ok(!r.stance?.active,key);
}
console.log('20 athletes, seven rates, independent arm accents, protected contacts and seated claps passed,',free,'free and',carry,'ball-handling introductions');

// A real make also starts the post-shot relaxation on BOTH hands.
// Keep the fist closed on the lead side and ease the arm into the
// signature overlay just as emotes() does after the big play.
for(const side of [-1,1])for(const hz of rates){
  const {r,an,A,p,body}=rig(squad[2],'hot');
  r.side=side;
  const h=side===1?0:1,bone=h?12:8;
  A.scoreAge=0;A.scoreHand=h;
  r.react(.96,.83,.014,1.76);
  const tick=()=>{
    r.step(p,1/hz,'dead',ball);
    for(let i=0;i<4*NB;i++)body.L[i]=+(i%4===3);
    A.scoreAge+=1/hz;
    articulate(an,1/hz);
    for(let j=0;j<2;j++)shapeHand(A,j,1/hz);
    return body.L[bone*4+1];
  };
  let before;
  for(let f=0;f<Math.floor(.45*hz);f++)before=tick();
  assert(body.fp[h][5]>1 && body.fp[h][9]>1.12 && body.fp[h][3]>.79,'fist opens on the score timer');
  assert(body.fp[1-h][5]<.8,'both hands clench');
  an.ov={variant:{style:0,l:0,r:1},f:0,c:{s:0,l:72},w:0};
  p.cel={};
  for(let i=1;i<=Math.ceil(.21*hz);i++){
    an.ov.w=Math.min(1,i/(hz*.21));an.ov.f+=30/hz;
    const now=tick();
    assert(Math.abs(now-before)*hz<9,'elbow snapped as the gesture started');
    before=now;
  }
}
console.log('Made-shot release, leading fist and signature transition passed on both sides');
