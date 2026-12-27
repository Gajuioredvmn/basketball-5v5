// Exercise the actual broadcast projection from a shot through the loose
// ball, secure possession and first move. No knowledge of shot.make.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {PerspectiveCamera,Vector3} from 'three';
const source=readFileSync(new URL('../src/parts/16_render.js',import.meta.url),'utf8');
const script=new Script(source.slice(0,source.indexOf('const camLook = V3'))+';({CAM,updateCamera})');
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const V3=(...xyz)=>new Vector3(...xyz);
function sequence(hz,side,{kind='layup',block=false,tip=false,dx=-1,z=1,defense=false,high=false},width=844){
 const camera=new PerspectiveCamera(),rim=V3(12.725*side,3.048,0);
 const player={team:0,pos:V3(side*(block?5:11.5),0,block?3:1),vel:V3()};
 const S={phase:'live',fc:true,attack:[side,-side],poss:0};
 const ball={state:'shot',shot:{team:0,kind,shooter:player},holder:null,
   pos:block?V3(side*5,2.6,3):rim.clone(),vel:V3()};
 const {CAM,updateCamera}=script.runInNewContext({
   camera,V3,innerWidth:width,innerHeight:390,basketX:t=>S.attack[t]*12.725,camLook:V3(),
   S,ball,players:[player],CIN:{},CU:{q:[]},cineCam:()=>false,boothTime:()=>false,
   BASKET_X:12.725,HX:14.325,hyp:Math.hypot,clamp,smooth,D2R:Math.PI/180,
   distB:p=>Math.hypot(p.pos.x-S.attack[p.team]*12.725,p.pos.z),lerp:(a,b,t)=>a+(b-a)*t
 });
 let peak=0;
 const step=()=>{
   const x=CAM.x,z=CAM.z,wasCut=CAM.cut;
   updateCamera(1/hz);camera.updateMatrixWorld();
   if(!wasCut)peak=Math.max(peak,Math.hypot(CAM.x-x,CAM.z-z)*hz);
 };
 const edge=v=>{const p=v.clone().project(camera);return Math.max(Math.abs(p.x),Math.abs(p.y))};
 for(let i=0;i<hz;i++)step();
 if(high){CAM.up=1.21;CAM.apex=5.6}
 const from=ball.pos.clone();
 ball.missed=true;ball.rimTouched=!block;
 if(block)ball.state='loose';
 const air=block ? .8 : tip ? .23 : .68;
 let loose=0,iron=0,tipWidth=0,reach=0,stale=0,turn=0;
 for(let i=1;i<=Math.round(hz*air);i++){
   const u=i/Math.round(hz*air);
   const end=tip ? 2.7 : block ? .13 : 1.8;
   ball.vel.set(dx*side/air,(end-from.y)/air+4.905*air*(1-2*u),z/air);
   ball.pos.set(from.x+dx*side*u,from.y*(1-u)+end*u+4.905*air*air*u*(1-u),from.z+z*u);
   step();
   loose=Math.max(loose,edge(ball.pos));
   if(!block)iron=Math.max(iron,edge(rim),edge(rim.clone().setY(3.96)));
 }
 const p={team:+defense,pos:V3(ball.pos.x,0,ball.pos.z),vel:V3()};
 ball.missed=false;
 if(tip){
   const start=ball.pos.clone();
   ball.shot={team:0,kind:'tip',shooter:p};
   for(let i=1;i<=Math.round(hz*.33);i++){
     const u=i/Math.round(hz*.33);
     ball.pos.copy(start).lerp(rim,u);ball.pos.y+=.54*u*(1-u);
     ball.vel.y=(rim.y-start.y+.54*(1-2*u))/.33;
     step();
     iron=Math.max(iron,edge(rim),edge(ball.pos));
     tipWidth=Math.max(tipWidth,CAM.w);
   }
 }else{
   S.poss=p.team;S.fc=!defense;
   ball.holder=p;ball.state='held';ball.shot=null;ball.vel.set(0,0,0);
   for(let i=1;i<=Math.round(hz*.3);i++){
     step();
     reach=Math.max(reach,edge(p.pos),edge(p.pos.clone().setY(2.3)));
   }
   if(defense){
     p.vel.x=-side*6.4;
     for(let i=0;i<hz;i++){
       p.pos.x+=p.vel.x/hz;step();
       turn=Math.max(turn,edge(p.pos.clone().setY(1.3)));
     }
     stale=(CAM.x-p.pos.x)*side;
   }else{
     // A pass interrupts the settling shot immediately.
     ball.state='pass';ball.holder=null;
     ball.pass={from:p,tgt:V3(side*5,1,2),T:.5,t:.05};
     step();
     assert.equal(CAM.pass,ball.pass);
   }
 }
 assert.equal(CAM.caught,null);
 assert.equal(CAM.boardTeam,null);
 return {loose,iron,tipWidth,reach,turn,stale,peak};
}
const cases=[
 {tip:true,dx:-.4,z:.7},
 {kind:'jump',tip:true,dx:-.7,z:-.9},
 {kind:'jump',block:true,dx:-4.55,z:3.9,defense:true},
 {kind:'jump',block:true,dx:-4.1,z:-4.8},
 {kind:'jump',dx:-3,z:4.3},
 {kind:'layup',dx:-1.1,z:2.6},
 {kind:'dunk',dx:-2,z:-1.4,defense:true},
 {kind:'layup',dx:-.8,z:.8,defense:true},
 {kind:'jump',dx:-1.7,z:2.2,high:true},
 {kind:'jump',dx:-3.4,z:-3.6,high:true,defense:true},
 {kind:'jump',dx:-4.4,z:5.2,high:true,defense:true},
 {kind:'layup',dx:-1,z:4.9,defense:true},
];

// Screen edges are ±1. Keep the upper board in view on rim misses,
// but let it go on a block or after the defense turns up court.
let count=0;
for(const spec of cases)for(const width of [694,844,938]){
 const offsets=[];
 for(const side of [1,-1])for(const hz of [30,60,120,240]){
   const r=sequence(hz,side,spec,width);
   const context=JSON.stringify({spec,width,side,hz,r});
   assert(r.loose<.66 && r.iron<.97 && r.reach<.96 && r.turn<.58,context);
   assert(r.peak<16 && r.stale<.15,context);
   if(spec.tip)assert(r.tipWidth<11.1,context);
   offsets.push(r.loose);
   count++;
 }
 assert(Math.max(...offsets)-Math.min(...offsets)<.06,JSON.stringify({spec,width,offsets}));
}
console.log(count+' rebound, tip, block and outlet camera cases passed at 30–240 Hz');
