// Midcourt steals, sideline sprints and quick passes to a runner.
// Project both players and the rim through the actual broadcast camera.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {PerspectiveCamera,Vector3} from 'three';

const source=readFileSync(new URL('../src/parts/16_render.js',import.meta.url),'utf8');
const script=new Script(source.slice(0,source.indexOf('const camLook = V3'))+';({CAM,updateCamera})');
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const V3=(...xyz)=>new Vector3(...xyz);

function fastBreak(hz,width,side,{start=7,z=0,poke=false,outlet=0,angle=0}){
  const rim=V3(-side*12.725,3.048,0),camera=new PerspectiveCamera();
  const old={team:0,pos:V3(start*side,0,z),vel:V3()};
  const guard={team:1,pos:old.pos.clone(),vel:V3(-side*7,0,0)};
  const S={phase:'live',fc:start>0,attack:[side,-side],poss:0};
  const ball={state:'held',holder:old,pos:old.pos.clone().setY(1.2),vel:V3()};
  const {CAM,updateCamera}=script.runInNewContext({
    camera,V3,innerWidth:width,innerHeight:390,basketX:t=>S.attack[t]*12.725,camLook:V3(),
    S,ball,players:[old,guard],CIN:{},CU:{q:[]},cineCam:()=>false,boothTime:()=>false,
    BASKET_X:12.725,HX:14.325,hyp:Math.hypot,clamp,smooth,D2R:Math.PI/180,
    distB:p=>Math.hypot(p.pos.x-S.attack[p.team]*12.725,p.pos.z),lerp:(a,b,t)=>a+(b-a)*t
  });
  const dt=1/hz,step=()=>{updateCamera(dt);camera.updateMatrixWorld()};
  const edge=v=>{const p=v.clone().project(camera);return Math.max(Math.abs(p.x),Math.abs(p.y))};
  // The previous handler may still have running speed at the interception.
  if(start<0)old.vel.x=side*6.8;
  for(let i=hz;i>=0;i--){old.pos.x=start*side-old.vel.x*i*dt;step()}
  let peak=0,feet=0,head=0,iron=0,arrival=Infinity,flow=0,flight=0,receive=0;
  if(poke){
    ball.holder=null;ball.state='loose';ball.vel.x=-side*2.2;
    for(let i=0;i<Math.round(hz*.25);i++){
      ball.pos.x+=ball.vel.x*dt;
      ball.pos.y-=dt*3;
      const prev=CAM.x;
      step();
      peak=Math.max(peak,Math.abs(CAM.x-prev)*hz);
      assert(edge(ball.pos)<.91);
    }
    guard.pos.x=ball.pos.x;
    assert.equal(CAM.lead,0);
  }
  S.poss=1;ball.holder=guard;ball.state='held';
  const p=guard.pos;
  const target=outlet ? -outlet : 11.5;
  while(-p.x*side<target){
    p.x+=guard.vel.x*dt;
    S.fc=p.x*side<-.05;
    ball.pos.copy(p).setY(1.2);
    const prev=CAM.x;
    step();
    peak=Math.max(peak,Math.abs(CAM.x-prev)*hz);
    feet=Math.max(feet,edge(p));
    head=Math.max(head,edge(p.clone().setY(2.32)));
    if(-p.x*side>6)iron=Math.max(iron,edge(rim));
    if(edge(rim)<.90)arrival=Math.min(arrival,-p.x*side);
  }
  if(outlet){
    const T=.85,end=V3(-11*side,1.35,angle||z),from=ball.pos.clone();
    ball.holder=null;ball.state='pass';ball.pass={from:guard,tgt:end,T,t:0};
    const count=Math.round(T*hz);
    let furthest=-CAM.x*side;
    const track=()=>{
      step();
      flow=Math.max(flow,furthest+CAM.x*side);
      furthest=Math.max(furthest,-CAM.x*side);
    };
    for(let i=1;i<=count;i++){
      const u=i/count;
      ball.pass.t=T*u;
      ball.pos.copy(from).lerp(end,u);ball.pos.y+=4.905*T*T*u*(1-u);
      track();
      flight=Math.max(flight,edge(ball.pos));
    }
    ball.holder={team:1,pos:end.clone().setY(0),vel:V3(-side*3,0,0)};
    ball.state='held';ball.pass=null;S.fc=true;
    for(let i=0;i<hz*.24;i++){
      ball.holder.pos.x+=ball.holder.vel.x*dt;
      track();
      receive=Math.max(receive,edge(ball.holder.pos));
    }
  }
  return {peak,feet,head,iron,arrival,flow,flight,receive};
}

const cases=[
  {z:6.9},{z:-6.9},{start:1,z:6.9},{start:1,z:-6.9},
  {start:-1,z:0},{start:-1,z:-6.9},{start:2,z:6.9,poke:true},
  {start:10,z:6.9,outlet:1},{start:10,z:-6.9,outlet:3,angle:5.8}
];
let count=0;
for(const spec of cases)for(const width of [694,844,938]){
  const samples=[];
  for(const side of [1,-1])for(const hz of [30,60,120,240]){
    const r=fastBreak(hz,width,side,spec);
    const ctx=JSON.stringify({spec,hz,width,side,r});
    assert(r.peak<12.01 && r.feet<.87 && r.head<.76,ctx);
    if(spec.outlet)assert(r.flight<.84 && r.flow<.15 && r.receive<.85,ctx);
    else assert(r.iron<.92 && r.arrival<(spec.start===7?4.6:6.3),ctx);
    samples.push(r.feet);
    count++;
  }
  assert(Math.max(...samples)-Math.min(...samples)<.06,JSON.stringify({spec,width,samples}));
}
console.log(count+' transition sequences passed, both baskets, steals, loose recoveries, sprints and outlets');
