// The contact rig, rendered mesh and gestures have to agree on handedness.
// Run with node test/hand_motion.mjs from source/.
import assert from 'node:assert/strict';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {shapeHand} from '../src/expression-motion.js';
import {fittedPoses, fingerSpread} from '../src/hand-poses.js';
import {B,qrot,qaxis} from '../src/skel.js';
import {followPalm} from '../src/arm-motion.js';
import {releaseWeight,softenWrist} from '../src/wrist-control.js';

// A half-turn target during the transfer must not turn the hand over
// in a single tick. Flipping the quaternion sign is the same physical
// pose. Both hands should reach the target at every tested update rate.
for(const hz of [30,60,90,120,144,165,240]){
  for(const h of [0,1])for(const contact of [true,false]){
    const D=new Float64Array(88),last=new Float64Array(8),j=h*4;
    const i=(h?B.RHand:B.LHand)*4;
    const arc=2.72*(h?1:-1),dt=1/hz;
    D[i-1]=last[j+3]=1;
    for(let n=0;n<Math.ceil(hz*.2);n++){
      qaxis(D,i,1,0,0,arc);
      if(n%2)for(let k=0;k<4;k++)D[i+k]*=-1;
      followPalm(D,h,last,dt,contact,[.98,.87]);
      const dot=Math.abs(last[j]*D[i]+last[j+3]*D[i+3]);
      assert.ok(2*Math.acos(Math.min(1,dot))<=(contact?38:32)*dt+1e-6);
      last.set(D.subarray(i,i+4),j);
    }
    assert.ok(Math.abs(Math.sin(arc/2)*D[i]+Math.cos(arc/2)*D[i+3])>.999999);
    qaxis(D,i,1,0,0,arc+dt);
    assert.equal(followPalm(D,h,last,dt,contact,[.98,.87]),false);
  }
}

// Both sides should relax at the same rate even when the previous
// frame is only a few milliseconds old. Grip and catch always win.
for(const h of [0,1])for(const hz of [30,60,90,120,144,165,240]){
  const dt=1/hz,i=(h?B.RHand:B.LHand)*4,j=h*4;
  const D=new Float64Array(88),history=new Float64Array(8);
  const a={body:{D,P:new Float32Array(66)},an:{handSeed:.4},k:1,scoreAge:.3,
    bl:{on:false},last:[[],[]],reach:[],looseArm:h,dunkPose:{balanceWeight:1,balanceOpen:.45}};
  D[i-1]=history[j+3]=1;
  for(let n=0;n<hz;n++){
    // A large twist in the source clip must not snap a free wrist
    // through half a turn, even if the forearm hasn't moved.
    qaxis(D,i,1,0,0,2.85);
    assert(softenWrist(a,h,history,dt,false));
    const dot=D.subarray(i,i+4).reduce((d,v,k)=>d+v*history[j+k],0);
    assert(2*Math.acos(Math.min(1,Math.abs(dot)))<10*dt,'free wrist twist '+hz);
    history.set(D.subarray(i,i+4),j);
  }
  for(const state of ['hold','catch','rim']){
    a.last[h][6]=state==='hold'?1:0;
    a.receiveT=state==='catch'?.1:0;
    a.hook=[false,false];a.hook[h]=state==='rim';
    const saved=D.slice();
    assert.equal(softenWrist(a,h,history,dt,false),false);
    assert.deepEqual(D,saved);
  }
}

// The reach target and fix callback can outlive contact with the
// rail. Their presence must not leave a hole in the wrist guard.
for(const h of [0,1])for(const two of [false,true]){
  const D=new Float64Array(88),history=new Float64Array(8);
  const i=(h?B.RHand:B.LHand)*4,j=h*4,sg=h?-1:1;
  const p={body:{P:new Float32Array(66),D},an:{act:{}},k:1,
    last:[[],[]],bl:{on:false},rw:[0,0],reach:[],fix:()=>{},
    dunkPose:{hand:h,two,g:[1,0],grip:true,releasedGrip:true}};
  p.reach[h]={w:1};D[i-1]=history[j+3]=1;
  qaxis(D,i,0,0,1,sg*Math.PI/2);
  const rail=D.slice();
  for(const t of [0,.05,.105]){
    p.unhookAge=t;
    assert.equal(releaseWeight(p,h),0);
    assert.equal(releaseWeight(p,1-h),two?0:1);
    assert.equal(softenWrist(p,h,history,1/60,false),false);
    assert.deepEqual(D,rail);
  }
  for(const hz of [30,60,90,120,144,165,240]){
    history.fill(0);history[j+3]=1;
    for(let frame=1;frame<=hz;frame++){
      p.unhookAge=frame/hz;
      D.set(rail);
      softenWrist(p,h,history,1/hz,false);
      history.set(D.subarray(i,i+4),j);
      if(p.unhookAge<.2)continue;
      const v=new Float64Array(3);
      qrot(v,0,D,i,sg,0,0);
      assert(v[0]*sg>Math.cos(22*Math.PI/180),'release gap '+hz);
    }
  }
  p.dunkPose=null;p.fix=null;p.an.act=null;p.reach[h]=null;
  D.set(rail);
  assert(softenWrist(p,h,history,1/60,false));
  const v=new Float64Array(3);
  qrot(v,0,D,i,sg,0,0);
  assert(v[0]*sg>Math.cos(30*Math.PI/180),'unowned wrist');
}

const roster=['c1','c2','k1','k2'];
for(let j=1;j<=8;j++)roster.push('p'+j,'q'+j);
for(const id of roster){
  const {rig:m,index,attrs:a}=await courtRig(id);
  const [start,count]=m.parts['Hands • Meshy K2'];
  assert.equal(start,0);
  assert.equal(Object.values(m.parts).at(-1).reduce((a,b)=>a+b)*3,index.length);
  const used=new Set(index.subarray(0,3*count));
  const edges=new Map();
  for(let t=0;t<3*count;t+=3){
    for(let j=0;j<3;j++){
      const from=index[t+j],to=index[t+(j+1)%3];
      const a=from*65536+to;
      assert.notEqual(from,to);
      assert(!edges.has(a),id+' repeated directed edge');
      edges.set(a,to*65536+from);
    }
  }
  for(const reverse of edges.values())assert(edges.has(reverse),id+' hole in palm or web');
  assert.equal(used.size-edges.size/2+count,4); // two closed surfaces
  for(let i=count*3;i<index.length;i++)assert(!used.has(index[i]),id+' shared non-hand vertex');
  const pos=a.position.array,w=a.skinWeight.array;
  const points=[[],[]];
  for(const i of [...used].sort((a,b)=>a-b)){
    assert.equal(w[4*i]+w[4*i+1]+w[4*i+2]+w[4*i+3],255);
    const h=pos[3*i]<0?1:0,wr=h?13:9;
    const xyz=[0,1,2].map(d=>pos[3*i+d]-m.jp[wr][d]);
    const q=m.bind[wr].map((v,i)=>i===3?v:-v);
    const v=[];
    qrot(v,0,q,0,...xyz);
    points[h].push(h?-v[0]:v[0],v[1],v[2]);
  }
  assert.equal(points[0].length,points[1].length);
  assert(points[0].every((x,i)=>Math.abs(x-points[1][i])<.00001),id+' wrist space');
  // Inspect the outline in wrist coordinates on both sides. The palm
  // should blend into the little finger, without a projecting shelf.
  for(const hand of points){
    const widths=[0,24,50,68,80,90,108].map((lo,n)=>{
      const hi=[12,36,60,80,90,108,117][n];
      let outer=0;
      for(let i=0;i<hand.length;i+=3){
        const x=hand[i]*1000;
        if(x>=lo && x<hi)outer=Math.max(outer,-hand[i+2]*1000);
      }
      return outer;
    });
    assert(widths[0]>30 && widths.at(-1)>40);
    for(let n=1;n<widths.length;n++){
      const delta=widths[n]-widths[n-1];
      assert(delta>=-.25 && delta<3.5,id+' palm edge '+widths.join(','));
    }
    assert(Math.abs(widths.at(-1)-widths.at(-2))<.6,id+' little finger base');
  }
  for(let k=24;k<34;k++){
    const [x,y,z]=m.off[k],r=m.off[k+10];
    assert.deepEqual([-x,y,z],r,id+' mirrored joint '+k);
  }
}

function exercise(h,hz){
  const body={c:{build:{parts:{},hands:true}},P:new Float32Array(66),
    fp:[new Float32Array(16),new Float32Array(16)],
    setFingers(h,name){this.fp[h].set(fittedPoses[name]);}};
  const actor={an:{sim:{vx:0,vz:0},handSeed:0,handClock:0},body,fp:[],hands:[],
    rw:[0,0],last:[[],[]]};
  const f=body.fp[h],dt=1/hz;
  function step(name){
    actor.an.handClock+=dt;
    actor.hands[h]=name;
    shapeHand(actor,h,dt);
    assert(f.every(Number.isFinite));
  }
  let min=1,max=0;
  for(let i=0;i<2*hz;i++){
    step('open');
    if(i>.35*hz){
      min=Math.min(min,f[12]);max=Math.max(max,f[12]);
      assert(f[7]<.21 && f[11]<.24,'flat fan');
    }
  }
  assert(min<.035 && max>.14);
  const before=f.slice();
  step('fist');
  assert.equal(f[3],before[3],'thumb waits for fingers');
  const samples=[];
  for(let i=1;i<=hz/3;i++){
    if(i%(hz/30)===0)samples.push(f.slice(0,13));
    step('fist');
  }
  for(let i=0;i<13;i++)assert(Math.abs(f[i]-fittedPoses.fist[i])<1e-5);
  const closed=f.slice();
  step('three');
  // At 30 Hz one frame can span both onsets. Require a distinct
  // thumb lead even when the index has already started to move.
  assert(closed[0]-f[0]>10*Math.abs(f[4]-closed[4]),'thumb releases first');
  for(let i=1;i<hz/3;i++)step('three');
  assert(f[4]<.1 && f[5]<.1 && f[6]>1 && f[7]>1);
  assert(fingerSpread(f,1)<0 && fingerSpread(f,4)>0);
  step('point');
  actor.fp[h]='ball';actor.last[h][6]=1;
  const old=f[7];
  step('point');
  assert(f[7]<old && actor.gestureState[h].name===null,'contact interrupts gesture');
  assert(body.fp[1-h].every(x=>x===0),'off-hand not overwritten');
  return samples;
}
for(const h of [0,1]){
  const ref=exercise(h,30);
  for(const hz of [60,120,240]){
    exercise(h,hz).forEach((sample,i)=>{
      assert(sample.every((v,j)=>Math.abs(v-ref[i][j])<.018),'gesture timing '+hz);
    });
  }
}

// Rotate the entire forearm and an initially rigid palm together, then
// stop. The palm lags on its own axes and settles even at 240 Hz.
function swing(h,hz,axis,rate){
  const dt=1/hz,sg=h?-1:1,j=(h?B.RHand:B.LHand)*4;
  const D=new Float64Array(88),v=new Float64Array(3);
  const body={c:{build:{parts:{}}},P:new Float32Array(66),D,
    fp:[new Float32Array(16),new Float32Array(16)],
    setFingers(h,name){this.fp[h].set(fittedPoses[name]);}};
  const a={body,k:1,an:{sim:{vx:0,vz:0},handSeed:.3,handClock:0},
    bl:{on:false},last:[[],[]],fp:[],hands:[],rw:[0,0],reach:[]};
  const finger=body.fp[h],history=new Float64Array(8);
  let peak,last=0;
  for(let n=0;n<=hz;n++){
    const t=n*dt,angle=rate*Math.min(t,.5);
    qaxis(D,j-4,0,axis?-sg:0,axis?0:sg,angle);
    for(let i=0;i<4;i++)D[j+i]=D[j-4+i];
    a.an.handClock=t;
    shapeHand(a,h,dt);
    softenWrist(a,h,history,dt,!n);
    qrot(v,0,D,j,sg,0,0);
    const lag=angle-Math.atan2(v[axis?2:1],sg*v[0]);
    assert(Math.abs(lag)<(axis?.201:.451));
    assert(Math.abs(lag-last)<=dt*5.251,'wrist speed');
    last=lag;
    if(n===hz/2)peak={lag,index:finger[4],little:finger[7],thumb:finger[1]};
    if(n===hz)assert(Math.abs(lag)<1e-5,'wrist recovery');
  }
  a.receiveT=.12;
  const before=D.slice();
  assert(!softenWrist(a,h,history,dt,false));
  assert.deepEqual(D,before);
  assert(!a.palmCarry[h][6],'grip clears wrist momentum');
  a.receiveT=0;
  D.fill(0);
  D[j-1]=D[j+3]=1;
  softenWrist(a,h,history,dt,false);
  assert(Math.abs(D[j+3]-1)<1e-6,'no drift after catch');
  return peak;
}
for(const h of [0,1])for(const hz of [30,60,90,120,144,240]){
  const up=swing(h,hz,0,5),down=swing(h,hz,0,-5);
  const out=swing(h,hz,1,5),back=swing(h,hz,1,-5);
  assert(up.lag>.14 && up.lag<.17 && down.lag<-.14,'palm trails flexion');
  assert(out.lag>.09 && out.lag<.11 && back.lag<-.09,'palm trails deviation');
  assert(Math.abs(up.index-down.index)<1e-6 && down.little-up.little>.13,'outer fingers yield');
  assert(out.thumb-back.thumb>.15 && Math.abs(out.little-back.little)<1e-6,'independent thumb');
}
console.log(roster.length+' players, closed mirrored hands, independent fan, cue timing and contact OK');
