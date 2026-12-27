// Project the ball and receiver with the actual broadcast perspective.
// Deliberately keep frontcourt status unchanged until a long pass is caught.
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {PerspectiveCamera,Vector3} from 'three';
import assert from 'node:assert/strict';
const source=readFileSync(new URL('../src/parts/16_render.js',import.meta.url),'utf8');
const cam=source.slice(0,source.indexOf('const camLook = V3'));
const V3=(x,y,z)=>new Vector3(x,y,z),hyp=Math.hypot;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
function follow({hz=60,side=1,start=-10,end=11,z1=-1,z2=6.2,T=1.2,lob=false,hand=false,blind=false,width=844,releaseY=1.22,finish=false}){
  const camera=new PerspectiveCamera(),basketX=()=>side*12.725;
  const from={team:0,pos:V3(side*start,0,z1),vel:V3()};
  const to={team:0,pos:V3(side*end,0,z2),vel:V3()};
  const tgt=V3(to.pos.x,lob?3.15:1.22,z2);
  const S={phase:'live',fc:start>0,attack:[side,-side],poss:0};
  const ball={holder:from,state:'held',pos:from.pos.clone(),vel:V3()};
  const {CAM,updateCamera}=runInNewContext(cam+';({CAM,updateCamera})',{
    innerWidth:width,innerHeight:390,camera,S,ball,players:[from,to],
    V3,camLook:V3(),basketX,BASKET_X:12.725,HX:14.325,hyp,clamp,smooth,D2R:Math.PI/180,
    distB:p=>hyp(p.pos.x-basketX(),p.pos.z),lerp:(a,b,f)=>a+(b-a)*f,
    cineCam:()=>false,boothTime:()=>false,CIN:{},CU:{q:[]}
  });
  const dt=1/hz;
  updateCamera(dt);
  ball.state='pass';ball.holder=null;ball.pass={from,to,tgt:blind?null:tgt,t:0,T,lob,hand};
  ball.vel.set((to.pos.x-from.pos.x)/T,0,(z2-z1)/T);
  let top=-1,worst=0,swing=0,edge=0,prev=CAM.x,foot=0,rim=0;
  const proj=v=>{const b=v.clone().project(camera);return Math.max(Math.abs(b.x),Math.abs(b.y))};
  const checkCatch=()=>{
    edge=Math.max(edge,proj(tgt));
    foot=Math.max(foot,proj(to.pos));
    rim=Math.max(rim,proj(V3(basketX(),3.048,0)));
  };
  for(let i=1;i<=Math.round(T*hz);i++){
    const u=i/Math.round(T*hz);
    ball.pass.t=u*T;
    ball.pos.copy(from.pos).lerp(tgt,u);
    ball.pos.y+=(1-u)*(releaseY+4.9*T*T*u);
    ball.vel.y=(tgt.y-releaseY)/T+4.9*T*(1-2*u);
    updateCamera(dt);camera.updateMatrixWorld();
    top=Math.max(top,ball.pos.clone().setY(ball.pos.y+.12).project(camera).y);
    worst=Math.max(worst,proj(ball.pos));
    swing=Math.max(swing,Math.abs(CAM.x-prev)*hz);
    prev=CAM.x;
    if(T*(1-u)<.14)checkCatch();
  }
  const catchX=CAM.x*side;
  S.fc=true;
  ball.state='held';ball.holder=to;
  if(lob)to.action='dunk';
  // Leave stale pass data available. Taking possession must cancel its influence.
  ball.pass.tgt=V3(-side*12,1,-7);
  for(let i=0;i<Math.ceil(.2*hz);i++){
    updateCamera(dt);camera.updateMatrixWorld();
    checkCatch();
  }
  if(finish){
    // An old jumper should have no influence on the follow-through.
    // The lob now becomes a new, already descending shot at the rim.
    CAM.apex=5.9;
    ball.state='shot';ball.holder=null;
    ball.shot={kind:'dunk',team:0,shooter:to,t:0};
    ball.vel.set(0,-7,0);ball.pos.set(basketX(),3.15,0);
    for(let i=0;i<Math.ceil(.06*hz);i++){
      updateCamera(dt);camera.updateMatrixWorld();
      assert.equal(CAM.up,0,'descending slam inherited the previous arc');
      assert(proj(ball.pos)<.78 && proj(V3(basketX(),3.048,0))<.78);
      ball.shot.t+=dt;ball.pos.y-=7*dt;
    }
  }
  return {worst,edge,foot,rim,swing,catchX,top};
}
const cases=[
  {}, // outlet to the near corner
  {start:-11,end:12,z1:3,z2:6.7,T:1.4},
  {start:-7,end:10,z2:0,T:1.1},
  {start:8,end:12,z1:-6,z2:6,T:.8},
  {start:4,end:12,z1:4,z2:0,T:1,lob:true},
  {start:-12,end:12,z1:5,z2:5,T:1.1},
  {start:10,end:6,z1:6,z2:-6,T:.8}
];
for(const item of cases){
 const results=[];
 for(const side of [1,-1])for(const hz of [30,60,120,240]){
   const r=follow({...item,hz,side});
   const context=JSON.stringify({item,hz,side,r});
   assert(r.worst<.9 && r.edge<.9 && r.foot<.96 && r.rim<.94,context);
   assert(r.swing<24,context);
   results.push(r.catchX);
 }
 assert(Math.max(...results)-Math.min(...results)<.12,'catch framing differs by rate or basket');
}

// A short pass or a handoff should retain the neutral broadcast composition.
for(const situation of [{start:6,end:8,z1:0,z2:1,T:.28},{hand:true}]){
  assert.deepEqual(follow(situation),follow({...situation,blind:true}));
}
console.log('Both baskets at 30–240 Hz: 56 outlet, corner, kick-out and lob sequences plus short-pass and handoff controls passed');


// The top of the ball should stay below the 40px game clock plus insets
// on a phone in landscape. Sweep approach times and both corners.
let peak=-1,checked=0;
for(const side of [-1,1])for(const hz of [30,60,120,240])for(const width of [694,938]){
  for(const [z1,T] of [[-6.8,1.5],[-6.8,1.15],[0,1.35],[6.8,1.5],[6.8,.82]]){
    const spec={side,hz,width,lob:true,start:5,end:11.5,z1,z2:Math.sign(z1)*.7,T,releaseY:1.92,finish:true};
    const r=follow(spec);
    assert(r.top<.74 && r.rim<.82 && r.foot<.94 && r.edge<.82,JSON.stringify({spec,r}));
    peak=Math.max(peak,r.top);checked++;
  }
}
console.log(checked,'lob-to-dunk projections passed, minimum space above ball',((1-peak)*195).toFixed(1),'px');
