// Observe the last flying step, then clear the pass and velocity as giveBall does.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {B,NB,qlog,qmul} from '../src/skel.js';
import {PlayerReaction} from '../src/player-reaction.js';
import {shiftWeight} from '../src/body-motion.js';
import {ROSTER} from '../src/roster.js';

function catchPass(model,id,dt,yaw,side,speed=16,kind={}){
  const k=model.H/2.14,c=Math.cos(yaw),s=Math.sin(yaw);
  const P=new Float32Array(3*NB),L=new Float32Array(4*NB),root=[0,1,0];
  for(const foot of [B.LFoot,B.RFoot]){
    const x=model.jp[foot][0];
    P.set([x*c,.12*k,-x*s,x*c,.04*k,-x*s],3*foot);
  }
  const r=new PlayerReaction(id),vel={x:4*s,z:4*c};
  const a={b:{P,L,root,c:{ankleY:.12*k,toeY:.04*k}},feet:[{lock:true},{lock:true}],
    reaction:r,k,a:{c0:true,c1:true},root:{yaw},airH:0,sim:{vx:vel.x,vz:vel.z,ax:0,az:0}};
  const p={A:{an:a,bl:{on:false}},vel,pos:{x:0,z:0},sta:1};
  const ball={state:'pass',pass:{to:p,...kind},vel:{x:vel.x+side*speed*c,z:vel.z-side*speed*s}};
  r.step(p,dt,'live',ball);
  assert.equal(r.receive,0);
  ball.pass=null;ball.state='held';ball.holder=p;ball.vel.x=ball.vel.z=0;
  p.A.bl.on=true;
  const q=new Float64Array(8);
  function tick(){
    r.step(p,dt,'live',ball);
    for(let i=0;i<L.length;i++)L[i]=+(i%4===3);
    root[0]=root[2]=0;root[1]=1;
    shiftWeight(a,dt);
    qmul(q,0,L,4,L,8);qmul(q,0,q,0,L,12);qlog(q,4,q,0);
    assert(q.every(Number.isFinite)&&root.every(Number.isFinite));
  }
  return {a,p,r,ball,tick,q};
}

let receivers=0,minShare=1,maxShare=0;
for(const [i,[name,,,id]] of ROSTER.flat().entries()){
  const data=readFileSync(new URL('../../assets/'+('hjny'.includes(name[0])?'pro_':'')+name+'.bin',import.meta.url));
  const model=JSON.parse(data.subarray(24,24+data.readUInt32LE(20)));
  const yaw=i*.81;
  for(const hz of [30,60,90,120,144,165,240])for(const side of [-1,1]){
    const dt=1/hz,{a,r,tick,q}=catchPass(model,id,dt,yaw,side);
    let share=0,lean=0,sink=0;
    for(let j=0;j<.7*hz;j++){
      if(j===Math.round(.066*hz))a.bq={}; // First dribble during the catch
      tick();
      assert(Math.abs(q[6]+.042*side*r.receive)<.0001);
      share=Math.max(share,side*(a.load.left-.5));
      lean=Math.max(lean,-side*q[6]);
      sink=Math.max(sink,(1-a.b.root[1])/a.k);
      assert(Math.abs(q[4])<.0001 && a.feet.every(f=>f.lock));
    }
    assert(share>.02 && share<.08 && lean>.041 && lean<.043 && sink>.010 && sink<.012,[name,hz,share,lean,sink]);
    assert(!r.receive && Math.abs(a.load.left-.5)<.0001 && Math.abs(q[6])<1e-5);
    minShare=Math.min(minShare,share);maxShare=Math.max(maxShare,share);
    receivers++;
    // Turn ninety degrees into a pull-up. The same lateral impulse now
    // acts along the sagittal plane and must disappear before takeoff.
    const t=catchPass(model,id,dt,yaw,side);
    t.a.root.yaw+=side*Math.PI/2;
    t.p.action='shoot';t.a.act={jumpShot:true,ev:{off:7},gatherVelocity:t.p.vel};
    let pitch=0;
    for(let j=0;j<=Math.ceil(hz*.25);j++){
      t.a.f=j*30*dt;t.tick();
      pitch=Math.max(pitch,t.q[4]);
      assert(Math.abs(t.q[6])<.0001);
      if(t.a.f>=7)assert(Math.abs(t.q[4])<.0001 && Math.abs(t.q[5])<.0001);
    }
    assert(pitch>.053 && pitch<.056);
  }
  for(const change of ['lob','hand','intercepted','lead','air','reset']){
    const t=catchPass(model,id,1/60,yaw,1,change==='lead'?0:18,{[change]:true});
    if(change==='intercepted')t.ball.holder={};
    if(change==='air')t.a.air=true;
    if(change==='reset')t.r.reset();
    t.tick();t.ball.holder=t.p;t.a.air=false;
    for(let j=0;j<12;j++){t.tick();assert(!t.r.receive && t.a.load.left===.5);}
  }
}
console.log(receivers,'catches and turning jumpers, added weight share',minShare,maxShare);
