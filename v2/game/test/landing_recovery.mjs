// Replay the flight and absorption of every roster jumper. Use a controlled
// support trace so left, right and delayed touchdowns can be compared exactly.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Animator,buildSets} from '../src/animator.js';
import {shiftWeight,startLanding} from '../src/body-motion.js';
import {B,LEG,NB,PARENT,qlog,qmul,qrot} from '../src/skel.js';
import {ROSTER} from '../src/roster.js';
import {MoDB} from '../src/mocap.js';
const bytes=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const db=new MoDB(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));

function legScale(model){
  return (Math.hypot(...model.off[B.LLeg])+Math.hypot(...model.off[B.LFoot]))/LEG;
}
function rig(model,yaw,side=0,flex=.7){
  const k=legScale(model);
  const P=new Float32Array(NB*3),L=new Float32Array(NB*4);
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const feet=[B.LFoot,B.RFoot].map((foot,i)=>{
    const x=model.jp[foot][0];
    P.set([x*c,.12*k,-x*s,x*c,.04*k,-x*s],3*foot);
    return {track:true,motion:{flex},lock:!side || (i? -1:1)===side};
  });
  const a={db,b:{c:{build:{parts:true},ankleY:.12*k,toeY:.04*k},P,L,root:[0,1,0]},
    k,feet,airH:0,a:{c0:false,c1:false},sim:{vx:0,vz:0,ax:0,az:0},
    vx:2.7*side*c,vz:-2.7*side*s,root:{yaw}};
  const q=new Float64Array(11);
  function tick(dt){
    const y=1+Animator.prototype.sinkY.call(a,dt);
    a.b.root[0]=a.b.root[2]=0;
    a.b.root[1]=y;
    for(let i=0;i<L.length;i++)L[i]=+(i%4===3);
    shiftWeight(a,dt);
    qmul(q,0,L,4,L,8);qmul(q,0,q,0,L,12);qlog(q,4,q,0);
    qlog(q,8,L,4*B.Neck);
    assert(q.every(Number.isFinite)&&a.b.root.every(Number.isFinite));
    return (a.b.root[1]-y)/k;
  }
  return {a,q,tick};
}
let settled=0,runs=0,lo=1,hi=0,offset=0;
for(const [team,squad] of ROSTER.entries())for(const [name,,,id] of squad){
  const data=readFileSync(new URL('../../assets/'+('hjny'.includes(name[0])?'pro_':'')+name+'.bin',import.meta.url));
  const model=JSON.parse(data.subarray(24,24+data.readUInt32LE(20)));
  const clip=db.by['j'+(id+100*team)];
  const yaw=id*.83;
  const ev={off:clip.s+clip.i.off,land:clip.s+clip.i.land};
  for(const hz of [30,60,90,120,144,165,240]){
    const dt=1/hz,{a,q,tick}=rig(model,yaw);
    Animator.prototype.touch.call(a,{ev,c:clip,spd:1,hs:1});
    const weight=a.landing.weight;
    let peak=0;
    for(let i=0;i<hz*.55;i++){
      const lift=tick(dt);
      assert(lift>=0 && lift<.0111 && (i*dt>.10 || lift===0));
      offset=Math.max(offset,Math.abs(a.load.left-.5));
      assert.equal(a.load.left,.5);
      if(q[4]>peak){
        peak=q[4];
        if(peak>.01)assert(q[8]<0 && -q[8]<peak);
      }
    }
    assert(peak>.037*weight && peak<.065*weight && !a.landing);
    lo=Math.min(lo,peak);hi=Math.max(hi,peak);settled++;
    for(const side of [-1,1]){
      const t=rig(model,yaw,side);
      startLanding(t.a,3.8);
      let amount=0,roll=0,rise=0,at=0;
      for(let j=1;j<=Math.ceil(hz*.6);j++){
        if(j*dt>.125)t.a.feet[side===1?1:0].lock=true;
        const dy=t.tick(dt);
        amount=Math.max(amount,side*(t.a.load.left-.5));
        roll=Math.max(roll,-side*t.q[6]);
        if(dy>rise){rise=dy;at=j*dt}
      }
      assert(amount>.18 && amount<.31 && roll>.05 && roll<.069);
      assert(rise>.008 && rise<.011 && at>.215 && at<.30,[rise,at]);
      assert(Math.abs(t.a.load.left-.5)<.001 && !t.a.landing);
      assert(t.a.feet.every(f=>f.lock) && Math.abs(t.q[4])<1e-6);
      runs++;
    }
  }
}
console.log(settled,'jump contacts, peak pitch',lo,hi,'two-foot bias',offset,runs,'moving contacts');

// Do not anticipate a landing with a raised foot. A straight leg cannot
// pay for a rebound, and another jump takes over without stale recovery.
const base={off:{[B.LLeg]:[0,-LEG/2,0],[B.LFoot]:[0,-LEG/2,0]},jp:{[B.LFoot]:[.15],[B.RFoot]:[-.15]}};
for(const hz of [30,60,90,120,144,165,240]){
  const dt=1/hz,delayed=rig(base,0),straight=rig(base,0,0,.20);
  const normal=rig(base,0),low=rig(base,0);
  for(const t of [delayed,straight,normal,low])startLanding(t.a,t===low?1.6:3.8);
  for(const f of [B.LFoot,B.RFoot]){
    delayed.a.b.P[3*f+1]+=.1;delayed.a.b.P[3*f+4]+=.1;
  }
  for(let i=0;i<Math.floor(hz*.07);i++){
    assert.equal(delayed.tick(dt),0);
    assert.equal(delayed.q[4],0);
  }
  delayed.a.b.P.set(normal.a.b.P);
  let light=0,heavy=0;
  for(let j=0;j<hz*.40;j++){
    assert.equal(straight.tick(dt),0);
    normal.tick(dt);low.tick(dt);delayed.tick(dt);
    if(j*dt<.16)assert(Math.abs(normal.q[4]-delayed.q[4])<.0001);
    light=Math.max(light,low.q[4]);heavy=Math.max(heavy,normal.q[4]);
  }
  assert(light>0 && light<heavy*.4);
  startLanding(normal.a,3.8);
  for(let i=0;i<Math.ceil(hz*.235);i++)normal.tick(dt);
  normal.a.act={air:true};
  assert.equal(normal.tick(dt),0);
  assert(!normal.a.landing && normal.q[4]===0);
}

// Now let the real clip and leg solver pick all contact states. A skeleton
// is sufficient for this check of ankle/toe height, without WebGL or shoes.
function fk(from=0){
  const {P,L,D,root,c:{off}}=this;
  if(!from){P.set(root);D.set(L.subarray(0,4));from=1}
  for(let i=from;i<NB;i++){
    const p=PARENT[i],j=i*3;
    qmul(D,4*i,D,4*p,L,4*i);
    qrot(P,j,D,4*p,off[j],off[j+1],off[j+2]);
    for(let k=0;k<3;k++)P[j+k]+=P[p*3+k];
  }
}
globalThis.window={};
const sets=buildSets(db);
let count=0,raised=0,total=0,max=0;
for(const [team,squad] of ROSTER.entries())for(const [name,,,id] of squad){
  const data=readFileSync(new URL('../../assets/'+('hjny'.includes(name[0])?'pro_':'')+name+'.bin',import.meta.url));
  const model=JSON.parse(data.subarray(24,24+data.readUInt32LE(20)));
  const off=new Float32Array(model.off.flat()),jp=new Float32Array(model.jp.flat());
  const c={name,build:{parts:true},ankleY:jp[3*B.LFoot+1],toeY:jp[3*B.LToe+1],
    H:model.H,off,jp,k:legScale(model)};
  for(const hz of [30,60,120])for(const action of ['j'+(id+team*100),'p'+(id+team*100),'lu4','rb1']){
    const b={c,L:new Float32Array(4*NB),D:new Float32Array(4*NB),
      P:new Float32Array(3*NB),root:new Float32Array(3),fk};
    const a=new Animator(db,b,sets,id);
    a.place(0,0,id*.2);a.play(action,{mir:id%2===0});
    let supported=false,peak=0;
    for(let i=0;i<hz*3;i++){
      a.update(1/hz);
      const l=a.landing;
      if(l){
        if(l.load>.01)supported=true;
        peak=Math.max(peak,l.rise*l.tail*c.k);
        for(const foot of [B.LFoot,B.RFoot]){
          assert(b.P[3*foot+1]>=c.ankleY-1e-6 && b.P[3*foot+4]>=c.toeY-1e-6);
        }
      }
      assert(b.P.every(Number.isFinite));
      if(!a.act && !l)break;
    }
    assert(supported && !a.landing && peak<.0111*c.k,[id,hz,action,peak]);
    if(peak>.0001){total+=peak;raised++}
    max=Math.max(max,peak);count++;
  }
}
assert(raised>0 && raised<count);
console.log(count,'clip landings,',raised,'with return, mean',total/raised,'max',max);
