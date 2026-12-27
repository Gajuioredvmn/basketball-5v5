// Project an actual shot trajectory through the broadcast camera, from
// the gather to the made basket. The camera never gets a predicted result.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {PerspectiveCamera,Vector3} from 'three';
import {BASKET_X,BOARD_BOTTOM,BOARD_H,BOARD_X,G,HX,RIM_H} from '../src/const.js';
import {SHOT_STEP,hoopImpact,newFlight,planShot,through} from '../src/shot-flight.js';
const source=readFileSync(new URL('../src/parts/16_render.js',import.meta.url),'utf8');
const flow=readFileSync(new URL('../src/parts/08_flow.js',import.meta.url),'utf8');
const script=new Script(source.slice(0,source.indexOf('const camLook = V3'))+
  flow.slice(flow.indexOf('function showGoal('),flow.indexOf('function creditBasket('))+
  ';({CAM,updateCamera,showGoal})');
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const V3=(...xyz)=>new Vector3(...xyz);
function run(hz,width,side,{kind='jump',x,z,fade=false,skip=false,pace=0},late=false){
  const rim=V3(side*BASKET_X,RIM_H,0),camera=new PerspectiveCamera();
  const board=V3(side*BOARD_X,BOARD_BOTTOM+BOARD_H,0);
  const target=V3((BASKET_X-x)*side,0,z);
  const p={team:0,idx:0,onCourt:true,pos:target.clone(),vel:V3(pace*side,0,0)};
  const S={phase:'live',fc:true,attack:[side,-side],poss:0};
  if(late)Object.assign(S,{quarter:4,clock:4,score:[70,72]});
  const ball={state:'held',holder:p,pos:p.pos.clone().setY(1.2),vel:V3()};
  const {CAM,updateCamera,showGoal}=script.runInNewContext({
    camera,V3,innerWidth:width,innerHeight:390,basketX:t=>S.attack[t]*BASKET_X,camLook:V3(),
    S,ball,teams:[[p],[]],players:[p],CIN:{},CU:{q:[]},cineCam:()=>false,boothTime:()=>false,
    BASKET_X,HX,hyp:Math.hypot,clamp,smooth,D2R:Math.PI/180,
    distB:p=>Math.hypot(p.pos.x-S.attack[p.team]*BASKET_X,p.pos.z),lerp:(a,b,t)=>a+(b-a)*t
  });
  const edge=v=>{const b=v.clone().project(camera);return Math.max(Math.abs(b.x),Math.abs(b.y))};
  const step=()=>{updateCamera(1/hz);camera.updateMatrixWorld()};
  if(skip){
    const from={team:0,pos:V3(6.8*side,0,-Math.sign(z)*5),vel:V3()};
    ball.holder=from;
    step();
    ball.state='pass';ball.holder=null;ball.pass={from,tgt:target.clone().setY(1.25),T:.75,t:0};
    for(let j=0;j<=Math.round(hz*.75);j++){
      const u=j/Math.round(hz*.75);
      ball.pass.t=u*.75;
      ball.pos.copy(from.pos).lerp(target,u);ball.pos.y=1.25+.5*G*.75*.75*u*(1-u);
      step();
    }
    ball.state='held';ball.holder=p;ball.pass=null;
  }else for(let j=hz/2;j>=0;j--){p.pos.x=target.x-pace*side*j/hz;step()}

  const stats={feet:0,contest:0,board:0,arc:0,pan:0,finish:0};
  function frame(){
    const old=CAM.x;
    step();
    stats.pan=Math.max(stats.pan,Math.abs(CAM.x-old)*hz);
    const t=ball.shot?.t||0;
    if(ball.holder||t<.27){
      const hand=p.pos.clone().lerp(rim,.12).setY(2.84);
      stats.feet=Math.max(stats.feet,edge(p.pos));
      stats.contest=Math.max(stats.contest,edge(hand));
    }
    stats.board=Math.max(stats.board,edge(board));
    stats.arc=Math.max(stats.arc,edge(ball.pos));
  }
  p.action=kind==='layup'?'layup':'shoot';p.shotKind=kind;p.act={fadeAway:fade};
  const gather=Math.round(hz*.37);
  for(let i=1;i<=gather;i++){
    const u=i/gather;
    if(kind==='layup')p.pos.copy(target).lerp(rim,.57*u).setY(0);
    else p.pos.x=target.x+side*(fade?-.42:pace*.05)*u;
    ball.pos.copy(p.pos).setY(1.25+u*1.34);
    frame();
  }

  ball.holder=null;ball.state='shot';ball.shot={kind,team:0,shooter:p,t:0};
  ball.pos.lerp(rim,.06);
  ball.vel.copy(planShot(ball.pos,side,kind,true,null,()=>.5));
  const f=newFlight(),h=SHOT_STEP;
  let made=false;stats.top=-1;
  for(let j=0;j<2*hz&&!made;j++){
    for(let k=0;k<Math.round(1/(hz*h))&&!made;k++){
      const y=ball.pos.y;
      ball.vel.y-=G*h;
      ball.pos.addScaledVector(ball.vel,h);
      hoopImpact(ball.pos,ball.vel,side,f);
      made=through(ball.pos,ball.vel.y,y,side);
      ball.shot.t+=h;
    }
    frame();
    stats.top=Math.max(stats.top,ball.pos.clone().project(camera).y);
  }
  assert.ok(made);
  const pts=late && Math.hypot(x,z)>7 ? 3 : 2;
  if(late)S.score[0]+=pts;
  S.phase='dead';S.poss=1;showGoal(side,pts,ball.shot);
  assert.equal(S.goal?.side,side);
  ball.state='dead';ball.shot=null;
  for(let i=0;i<hz*.6;i++){
    stats.finish=Math.max(stats.finish,edge(rim));
    const old=CAM.x;
    S.goal.age+=1/hz;step();
    stats.pan=Math.max(stats.pan,Math.abs(CAM.x-old)*hz);
  }
  if(late){
    assert.equal(S.goal.slot,0);
    // Extend the hold in a horn or replay situation. The scoreboard
    // changes possession, but the scorer and the net stay in the shot.
    for(let i=0;i<.56*hz;i++){
      S.goal.age+=1/hz;step();
      stats.finish=Math.max(stats.finish,edge(rim));
    }
    stats.face=edge(p.pos.clone().setY(1.82));
    stats.shooter=edge(p.pos);
  }
  return stats;
}
const cases=[
  {kind:'hook',x:3,z:2},{kind:'hook',x:1,z:-3},
  {kind:'layup',x:3,z:2,pace:5},{kind:'layup',x:.4,z:-4,pace:3},
  {x:2,z:6.95,skip:true},{x:2,z:-6.95,skip:true},{x:1,z:6.95,fade:true},
  {x:7.5,z:0,pace:6},{x:5.2,z:3,pace:6,fade:true},{x:2,z:3,pace:3}
];
let count=0;
for(const hz of [30,60,120,240])for(const width of [694,938])for(const side of [-1,1])for(const spec of cases){
  const s=run(hz,width,side,spec);
  assert.ok(s.feet<.96 && s.contest<.85 && s.board<.96 && s.arc<.90 &&
    s.pan<10 && s.finish<.42,JSON.stringify({hz,width,side,spec,s}));
  count++;
}
console.log(count,'paint, pull-up, fade and catch-and-shoot projections passed at 30–240 Hz');

let held=0;
for(const hz of [30,60,120,240])for(const width of [694,938])for(const side of [-1,1])for(const spec of cases){
  const s=run(hz,width,side,spec,true);
  assert.ok(s.face<.94 && s.shooter<.98 && s.finish<.6 && s.top<.72,JSON.stringify({hz,width,side,spec,s}));
  held++;
}
console.log(held,'late shots held the scorer and net');
