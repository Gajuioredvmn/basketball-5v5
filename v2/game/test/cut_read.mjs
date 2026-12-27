import assert from 'node:assert/strict';
import {readCut,cutStep,sellCut} from '../src/cut-read.js';

function attempt(hz,side,opts={}){
  const dt=1/hz;
  const A={from:0,spd:1.3},m={A,kind:'xover',release:14,c:23,toSide:side,Dv:{x:.6*side,z:.8}};
  A.cut=m;
  const an={act:A,f:0,b:{L:[]}},p={mv:m,pos:{x:0,z:0},onCourt:true,drib:true,
    combo:2,A:{an,hand:1,bl:{x:0,z:.3,fly:false},body:{P:new Float32Array(66).fill(1.45)}}};
  const g={onCourt:true,pos:{x:0,z:1.15},facing:opts.away?0:Math.PI,vel:{x:-1.9*side,z:0}};
  const read=readCut(g,p,{x:-side,z:0},'xover',!opts.stay,opts.risk??.03);
  if(opts.away)return assert(!read);
  assert(read);
  let lean=0,plant=0;
  for(let i=0;i<hz*1.6;i++){
    const t=i*dt;
    an.f=t*30*A.spd;
    p.A.bl.fly=an.f>14 && an.f<21;
    if(an.f>=21&&!opts.noChange)p.A.hand=0;
    if(!opts.brake){
      p.pos.x=side*Math.max(0,t-.43)*2;
      p.pos.z=Math.max(0,t-.43)*2.1;
    }
    if(read.plant&&!opts.stay&&!opts.recover)g.pos.x=-side*Math.min(.52,2*(t-read.plant));
    const result=cutStep(read,g,opts.lose&&t>.4 ? null:p,dt,!!opts.human);
    if(result==='done')break;
    sellCut(an,(_,bone,...v)=>assert(v.every(Number.isFinite)));
    if(read.plant&&!plant)plant=t;
    lean=Math.max(lean,Math.abs(read.tilt));
    if(result==='fall'){
      assert(!p.A.bl.fly && an.f>21 && t>.5);
      assert(lean>.11 && plant>.20 && plant<.3);
      return t;
    }
    assert(read.look.y>1.1 && read.look.y<1.5);
  }
  return 0;
}
for(const hz of [30,60,90,120,165,240]){
  const a=attempt(hz,-1);
  assert(a>.5 && a<.72);
  assert.equal(a,attempt(hz,1));
  for(const side of [1,-1])for(const k of ['away','stay','brake','recover','human','lose','risk','noChange'])
    assert(!attempt(hz,side,{[k]:true}),k);
}
console.log('Cut reactions 30–240 Hz, actual plant and recovery, held ground, turned away, user control and turnover passed');

// Exercise the guarding body too. The fake is released 0.12 s after the
// plant. Forward and reverse drive tests use the same real-time interval.
function recovery(hz,side){
  const dt=1/hz, A={from:0,spd:1},m={kind:'dbl',A,release:9,c:20,Dv:{x:.6*side,z:.8}};
  const player={onCourt:true,mv:m,pos:{x:0,z:0},drib:true,A:{hand:1,an:{act:A,f:0},
    bl:{x:0,z:0},body:{P:new Float32Array(66).fill(1.45)}}};
  const setup=()=>{
    const g={onCourt:true,pos:{x:0,z:1.08},vel:{x:0,z:0},facing:Math.PI,A:{an:{b:{L:[]}}}};
    player.pos.x=player.pos.z=player.A.an.f=0;player.A.hand=1;
    const r=g.A.an.cutRead=readCut(g,player,{x:-side,z:0},'dbl',true,.001);
    return {g,r};
  };
  const {g,r}=setup();
  let last=3.2,finish,shift=0;
  for(let i=0;i<hz;i++){
    player.A.an.f=i*dt*30;
    if(i*dt>.33)player.A.hand=0; // an unfinished double swap must not register
    player.pos.x=side*Math.max(0,i*dt-.35);
    assert.equal(cutStep(r,g,player,dt,false),undefined);
    if(g.biteT>0){
      assert(r.speed>=0 && r.speed<=last);
      last=r.speed;shift+=r.speed*dt;
      g.pos.x=-side*shift;
      g.biteT-=dt;
      if(g.biteT<=0)finish=r.speed;
    }
  }
  assert(finish<.18 && Math.abs(shift-3.2*.305*.79)<.002,[hz,finish,shift]);
  assert.equal(r.changes,1);
  assert.equal(r.crossed,0);
  player.A.hand=1;
  assert.equal(cutStep(r,g,player,dt,false),'fall');
  const takeover=setup();
  for(let i=0;i<hz;i++){
    const t=i*dt;
    player.A.an.f=t*30;
    const control=t>=.33 && t<.39;
    if(t>.31)player.A.hand=0;
    if(t>.56)player.A.hand=1;
    if(t>.48){takeover.g.pos.x=-side*.48;player.pos.x=side*.36}
    assert.equal(cutStep(takeover.r,takeover.g,player,dt,control),undefined);
    if(control)assert.equal(takeover.g.biteT,0);
  }
  assert(takeover.r.crossed>0);
  assert(takeover.r.look.x*side>player.pos.x*side);

  const next=setup(),body=next.g.A.an;
  let roll=0;
  const bend=(L,j,x,y,z)=>{if(j===2||j===3)roll+=z};
  for(let i=0;i<hz*.36;i++){
    player.A.an.f=i*dt*30;
    cutStep(next.r,next.g,player,dt,false);
    roll=0;sellCut(body,bend,dt);
  }
  assert(roll*side<-.11);
  const peak=Math.abs(roll);
  assert(next.g.biteT>0);
  readCut(next.g,player,{x:side,z:0},'dbl',false,.8);
  assert.equal(next.g.biteT,0);
  body.cutRead=null;
  for(let i=0;i<hz*.35;i++){
    roll=0;sellCut(body,bend,dt);
    assert(Math.abs(roll)<=peak);
    if(!i)assert(Math.abs(roll)>peak*.35);
  }
  assert.equal(roll,0);
  return [shift,finish,peak];
}
const samples=[];
for(const hz of [30,60,90,120,144,165,240]){
  const sample=recovery(hz,1);
  assert.deepEqual(recovery(hz,-1),sample);
  samples.push(sample);
}
console.log('Guard recovery and handover 30–240 Hz, peak final goal speed',Math.max(...samples.map(s=>s[1])));
