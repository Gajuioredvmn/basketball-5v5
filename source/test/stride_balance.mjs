// Inspect both knees, since a player with one leg perpetually bent passes
// a check of the straighter leg alone. Run the match solver on every rig.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Animator,buildSets} from '../src/animator.js';
import {wrap,B,LEG,NB,PARENT,qmul,qrot,qaxis} from '../src/skel.js';
import {separateSteps} from '../src/body-motion.js';
import {ROSTER} from '../src/roster.js';
import {MoDB} from '../src/mocap.js';

const bytes=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const db=new MoDB(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
globalThis.window={};
const sets=buildSets(db);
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
function flex(P,i){
  const x=P[i+3]-P[i],y=P[i+4]-P[i+1],z=P[i+5]-P[i+2];
  const u=P[i+6]-P[i+3],v=P[i+7]-P[i+4],w=P[i+8]-P[i+5];
  return Math.acos((x*u+y*v+z*w)/Math.hypot(x,y,z)/Math.hypot(u,v,w))*180/Math.PI;
}
const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
// Both soles are anchored during a change of direction, but one
// heel is still turning inward. At the new ankle angle both heels
// must have room within the first 10 ms without sliding either toe.
for(const hz of [30,60,120,144,240])for(const sg of [1,-1])for(const k of [.86,1,1.055]){
  const P=new Float64Array(66),D=new Float64Array(88),off=P.slice(),feet=[];
  const body={P,D,c:{H:2.14*k,off,jp:P.slice()}};
  const tmp=new Float64Array(3);
  for(let i=0;i<2;i++){
    const j=42+12*i,h=j/3,s=i?-1:1,side=sg*s;
    const angle=sg*(side>0?.36:-.80),z=side*.030;
    P.set([.116*s*k,1.066*k,z*k,.103*s*k,.609*k,(z+.04)*k,.090*s*k,.152*k,z*k],j);
    D[h*4+3]=D[h*4+7]=1;
    for(let d=j+3;d<j+9;d++)off[d]=P[d]-P[d-3];
    off.set([0,-.12*k,.176*k],j+9);
    for(let f=h+2;f<h+4;f++)qaxis(D,4*f,0,1,0,angle);
    qrot(tmp,0,D,4*h+8,0,-.12*k,.176*k);
    for(let n=0;n<3;n++)P[j+9+n]=P[j+6+n]+tmp[n];
    feet.push({lock:true,held:.12,lx:P[j+9],lz:P[j+11],stepYaw:sg*(side>0?-.04:-.20)});
  }
  const source=P.slice(),base=D.slice();
  for(let tick=0;tick<Math.ceil(.008*hz);tick++){
    P.set(source);D.set(base);
    const prior=feet.map(f=>f.stepYaw);
    separateSteps(body,feet,1/hz);
    for(let i=0;i<2;i++){
      const f=feet[i],j=51+12*i;
      assert(Math.abs(f.stepYaw-prior[i])*hz<=11.401);
      assert(Math.hypot(P[j]-source[j],P[j+2]-source[j+2])<1e-6);
    }
  }
  const heel=feet.map((_,i)=>{
    qrot(tmp,0,D,64+16*i,(i?.003:-.003)*k,-.126*k,-.045*k);
    return tmp.map((v,j)=>v+P[48+12*i+j]);
  });
  assert(Math.hypot(...heel[0].map((v,j)=>v-heel[1][j]))>.133*k);
}
// A wide pivot needs a complete heel-to-toe span. When both feet
// arrive together preserve the landing centre. On a staggered landing
// leave the loaded sole alone. Once down, neither mark may migrate.
for(const k of [.86,1,1.055])for(const yaw of [0,.81,Math.PI,-1.93]){
  const x=Math.cos(yaw),z=Math.sin(yaw);
  for(const lock of [-1,0,1]){
    const P=new Float32Array(66);
    const feet=[1,-1].map((s,i)=>{
      const lx=.062*s*k*x,lz=.062*s*k*z;
      P.set([.115*s*k*x,k,.115*s*k*z],42+12*i);
      P.set([lx,.04*k,lz],51+12*i);
      return {lock:true,held:lock===i?.14:0,lx,lz,px:lx,pz:lz};
    });
    const stand=Object.assign(Object.create(Animator.prototype),{feet,k,b:{P,c:{}}});
    const distance=()=>Math.hypot(feet[0].lx-feet[1].lx,feet[0].lz-feet[1].lz)/k;
    const before=feet.map(f=>({...f}));
    stand.landStride();
    assert(distance()>.18 && distance()<.214);
    if(lock>=0)assert.deepEqual(feet[lock],before[lock]);
    else assert(Math.hypot(feet[0].lx+feet[1].lx,feet[0].lz+feet[1].lz)<1e-7);
    for(const f of feet){assert.equal(f.px,f.lx);assert.equal(f.pz,f.lz);f.held=.05}
    const fixed=feet.map(f=>({...f}));
    stand.landStride();
    assert.deepEqual(feet,fixed);
  }
}
// On a hard change of direction one foot may cross the shin just
// as its support tag comes on. Correct only the arriving foot,
// including its world target, exactly once.
for(const k of [.86,1,1.055])for(const yaw of [0,.81,Math.PI,-1.93])for(const left of [0,1]){
  const x=Math.cos(yaw),z=Math.sin(yaw),P=new Float32Array(66);
  const feet=[1,-1].map((s,i)=>{
    P.set([.11*s*k*x,k,.11*s*k*z],42+12*i);
    const lx=s*k*(-.082*x+.204*z),lz=s*k*(-.082*z-.204*x);
    return {lock:true,held:i===left?.061:0,lx,lz,px:lx,pz:lz};
  });
  const a=Object.assign(Object.create(Animator.prototype),{feet,k,goal:{},b:{P}});
  const targets=feet.map(f=>[f.lx,.04*k,f.lz]);
  const saved={...feet[left]};
  a.steerSwing(targets);
  assert.deepEqual(feet[left],saved);
  const f=feet[1-left],p=targets[1-left];
  assert(Math.hypot(f.px-saved.px,f.pz-saved.pz)<.44*k);
  assert.equal(f.lx,p[0]);assert.equal(f.lz,p[2]);
  assert.equal(f.px,f.lx);assert.equal(f.pz,f.lz);
  assert(((f.px-saved.px)*x+(f.pz-saved.pz)*z)*(left?1:-1)>-.04*k);
  f.held=.01;
  const fixed=JSON.stringify([feet,targets]);
  a.steerSwing(targets);
  assert.equal(JSON.stringify([feet,targets]),fixed);
}
// A lateral close-out can turn the rib cage well ahead of the
// loaded knee. The lifted leg stays in front of the hip, and neither
// its flexion plane nor the planted ankle flips to the other side.
for(const hz of [30,60,120,144,240])for(const hand of [0,1])for(const yaw of [.1,1.8,-2.62]){
  const x=Math.cos(yaw),z=Math.sin(yaw),sg=hand?-1:1;
  const P=new Float32Array(66);
  P.set([.11*x,1,.11*z],42);P.set([-.11*x,1,-.11*z],54);
  const a=Object.assign(Object.create(Animator.prototype),{supportDt:1/hz,b:{P},k:1,feet:[{},{}]});
  let last;
  for(let t=0;t<=hz;t++){
    const turn=1.31*Math.sin(Math.PI*t/hz),u=-sg*Math.sin(turn),v=Math.cos(turn);
    const pole=a.bendPlane(hand,0,-1,0,u*x-v*z,0,u*z+v*x);
    assert(Math.abs(Math.hypot(...pole)-1)<1e-5 && Math.abs(pole[1])<1e-5);
    assert((pole[0]*x+pole[2]*z)*sg>-.27);
    if(last)assert(Math.hypot(...pole.map((v,i)=>v-last[i]))<10/hz);
    last=pole.slice();
  }
}
// A defender braking on the baseline needs a 66 degree turn. A
// mirrored running block winds the other way. Check total travel
// through takeoff as well as final heading, including the ±π seam.
function checkTurn(b,id){
  const rad=Math.PI/180;
  for(const hz of [30,60,72,90,120,144,240])for(const dir of [-1,1])
  for(const rotated of [0,174])for(const load of [4,9,11]){
    const a=new Animator(db,b,sets,id),mir=dir>0;
    const start=wrap((rotated-18)*rad*dir),yaw=wrap((rotated+48)*rad*dir);
    const ux=Math.sin(start),uz=Math.cos(start),fx=Math.sin(yaw),fz=Math.cos(yaw);
    a.place(0,0,start);
    const chase={x:fx,z:fz,load,braking:load===11,ux,uz,fx,fz,initialX:3*ux,initialZ:3*uz,hand:mir?0:1};
    const block=a.play('gb1',{mir,key:'apex',from:db.by.gb1.i.off-load,
      gain:1.5,rate:1.14,tgt:{yaw},chase,
      on(kind,act){if(kind==='off')act.bal=chase}});
    let arc=0,last=start;
    for(let step=0;a.f<block.key && step<hz;step++){
      a.update(1/hz);
      arc+=Math.abs(wrap(a.root.yaw-last));
      last=a.root.yaw;
    }
    const error=Math.abs(wrap(yaw-last));
    assert(a.f>=block.key && error<4*rad && arc<85*rad,
      [hz,dir,rotated,load,arc/rad,error/rad]);
  }
}
// At the apex of a chase-down the trailing ankle brushes the front
// knee, while the two kneecaps stay half a metre apart. The shoe
// normal alone used to swing the heel through the opposite cuff.
for(const hz of [30,60,90,120,144,240])for(const sg of [-1,1])for(const k of [.86,1,1.055]){
  const P=new Float64Array(3*NB),D=new Float64Array(4*NB),off=P.slice(),jp=P.slice();
  const body={P,D,c:{H:2.14*k,off,jp}},feet=[{},{}];
  const a=[.106,.005,0,-.023,-.428,-.095,-.135,-.819,-.263,-.163,-.992,-.243];
  const b=[-.106,-.005,0,-.326,-.291,.289,-.118,-.354,-.072,-.012,-.400,-.214];
  for(const h of [0,1]){
    const base=h?54:42,pose=h===(sg>0?0:1)?a:b;
    for(let i=0;i<12;i++){
      P[base+i]=k*(i%3===0?sg*pose[i]:i%3===1?pose[i]+1.57:pose[i]);
      if(i>=3)off[base+i]=P[base+i]-P[base+i-3];
      if(!(i%3))D[(base+i)/3*4+3]=1;
    }
  }
  const original=P.slice(),bind=D.slice();
  for(let tick=0;tick<Math.ceil(.055*hz);tick++){
    P.set(original);D.set(bind);
    separateSteps(body,feet,1/hz);
    for(let i=42;i<=60;i+=3){
      if(i===51)continue;
      const length=p=>Math.hypot(p[i+3]-p[i],p[i+4]-p[i+1],p[i+5]-p[i+2]);
      assert(Math.abs(length(P)-length(original))<1e-7);
    }
  }
  const knee=sg>0?45:57,heel=sg>0?60:48;
  assert((P[knee]-P[heel])*sg>.163*k,[hz,sg,k,P[knee]-P[heel]]);
}
const rest=[],ready=[],push=[],sprint=[];
let jump=0,slip=0,count=0;
for(const [team,squad] of ROSTER.slice(0,2).entries())for(const [name,,,id] of squad){
  const data=readFileSync(new URL('../../assets/'+name+'.bin',import.meta.url));
  const model=JSON.parse(data.subarray(24,24+data.readUInt32LE(20)));
  const k=(Math.hypot(...model.off[B.LLeg])+Math.hypot(...model.off[B.LFoot]))/LEG;
  const off=new Float32Array(model.off.flat()),jp=new Float32Array(model.jp.flat());
  const c={name,build:{parts:true},k,off,jp,H:model.H,ankleY:jp[3*B.LFoot+1],toeY:jp[3*B.LToe+1]};
  const b={c,L:new Float32Array(4*NB),D:new Float32Array(4*NB),
    P:new Float32Array(3*NB),root:new Float32Array(3),fk};
  if(name==='q6')checkTurn(b,id);
  const a=new Animator(db,b,sets,id),sign=team?-1:1,P=b.P;
  // Reposition during a pivot, then immediately give the player the
  // ball again. There is no planted foot to turn around on the new spot.
  for(const hz of [30,60,120])for(const foot of [0,1]){
    a.place(-9*sign,2.6,0);
    a.pvOn=true;a.pvH=foot;a.goal.yaw=sign*1.4;
    for(const [i,f] of a.feet.entries()){
      f.lock=true;f.lx=a.root.x+(i?-.18:.18);f.lz=a.root.z;
    }
    assert(a.pivot(1/hz,0),name);
    a.place(4.4*sign,-2.6,0);
    a.pvOn=true;
    assert.equal(a.pivot(1/hz,0),null,[name,hz,foot]);
    assert.equal(a.pvH,-1);
  }
  for(const [mode,sp,am] of [['rest',0,3.6],['ready',0,6],['low',0,7],['free',5.6,5.5],['ready',6.7,6],['free',3.6,5.5]]){
    a.place(-9*sign,1,sign*Math.PI/2);
    a.set=sets[mode];
    Object.assign(a.goal,{vx:sign*sp,vz:0,yaw:sign*Math.PI/2,am});
    const prev=[],toe=[],angle=[[],[]];
    for(let i=0;i<180;i++){
      a.update(1/60);
      if(i<60)continue;
      if(mode==='low')assert(!a.stanceRoll && !a.strideLift && !a.extension);
      for(let h=0;h<2;h++){
        const j=3*(h?B.RUpLeg:B.LUpLeg),f=a.feet[h],v=flex(P,j);
        assert(v>4 && v<145,[name,mode,h,i,v]);
        angle[h].push(v);
        if(sp>=5.6 && f.con && sign*(P[j+6]-P[0])<-.18*k)(mode==='free'?push:sprint).push(v);
        if(prev[h]!=null)jump=Math.max(jump,Math.abs(prev[h]-v));
        prev[h]=v;
        if(!sp && f.lock && toe[h])
          slip=Math.max(slip,Math.hypot(P[j+9]-toe[h][0],P[j+11]-toe[h][1]));
        toe[h]=f.lock?[P[j+9],P[j+11]]:null;
        assert(P[j+7]>=c.ankleY-1e-5 && P[j+10]>=c.toeY-1e-5,[name,mode,h,i]);
      }
    }
    const both=angle.map(median),more=Math.max(...both);
    if(sp)assert(angle.every(leg=>Math.min(...leg)<25 && Math.max(...leg)>50),[name,mode,sp,both]);
    else if(mode==='low')assert(Math.min(...both)>40,[name,both]);
    else (mode==='rest'?rest:ready).push(more);
  }
  count++;
}
assert(Math.max(...rest)<22 && median(rest)<17,rest);
assert(median(ready)>median(rest) && median(ready)<28,ready);
assert(median(push)<20 && median(sprint)<18);
assert(jump<16 && slip<.015,[jump,slip]);
console.log(count,'rigs, more flexed knee at rest / ready',median(rest),median(ready),
  'push-off / sprint',median(push),median(sprint),'peak change',jump,'stationary toe drift',slip);
