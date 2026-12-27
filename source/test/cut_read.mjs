import assert from 'node:assert/strict';
import {readCut,cutStep,sellCut} from '../src/cut-read.js';

function attempt(hz,side,opts={}){
  const dt=1/hz;
  const A={from:0,spd:1.3},m={A,kind:'xover',release:14,c:23,toSide:side,Dv:{x:.6*side,z:.8}};
  A.cut=m;
  const an={act:A,f:0,b:{L:[]}},p={mv:m,pos:{x:0,z:0},onCourt:true,drib:true,
    combo:2,A:{an,bl:{x:0,z:.3,fly:false},body:{P:new Float32Array(66).fill(1.45)}}};
  const g={onCourt:true,pos:{x:0,z:1.15},facing:opts.away?0:Math.PI,vel:{x:-1.9*side,z:0}};
  const read=readCut(g,p,{x:-side,z:0},'xover',!opts.stay,opts.risk??.03);
  if(opts.away)return assert(!read);
  assert(read);
  let lean=0,plant=0;
  for(let i=0;i<hz*1.6;i++){
    const t=i*dt;
    an.f=t*30*A.spd;
    p.A.bl.fly=an.f>14 && an.f<21;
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
  for(const side of [1,-1])for(const k of ['away','stay','brake','recover','human','lose','risk'])
    assert(!attempt(hz,side,{[k]:true}),k);
}
console.log('Cut reactions 30–240 Hz, actual plant and recovery, held ground, turned away, user control and turnover passed');
