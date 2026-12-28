// Inspect both knees, since a player with one leg perpetually bent passes
// a check of the straighter leg alone. Run the match solver on every rig.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Animator,buildSets} from '../src/animator.js';
import {B,LEG,NB,PARENT,qmul,qrot} from '../src/skel.js';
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
const rest=[],ready=[],push=[],sprint=[];
let jump=0,slip=0,count=0;
for(const [team,squad] of ROSTER.entries())for(const [name,,,id] of squad){
  const data=readFileSync(new URL('../../assets/'+(name[0]==='h'?'pro_':'')+name+'.bin',import.meta.url));
  const model=JSON.parse(data.subarray(24,24+data.readUInt32LE(20)));
  const k=(Math.hypot(...model.off[B.LLeg])+Math.hypot(...model.off[B.LFoot]))/LEG;
  const off=new Float32Array(model.off.flat()),jp=new Float32Array(model.jp.flat());
  const c={name,build:{parts:true},k,off,jp,H:model.H,ankleY:jp[3*B.LFoot+1],toeY:jp[3*B.LToe+1]};
  const b={c,L:new Float32Array(4*NB),D:new Float32Array(4*NB),
    P:new Float32Array(3*NB),root:new Float32Array(3),fk};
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
