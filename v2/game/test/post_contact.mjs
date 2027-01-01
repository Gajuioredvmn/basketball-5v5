// Exercise both post clips and both sides of the live reach-priority chain.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {ROSTER} from '../src/roster.js';
import {MoDB} from '../src/mocap.js';
import {B,NB,clamp,smooth,wrap} from '../src/skel.js';
import {articulate} from '../src/expression-motion.js';
import {markPost,stagePost} from '../src/post-contact.js';

const js=readFileSync(new URL('../src/parts/11_update.js',import.meta.url),'utf8');
const mo=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const db=new MoDB(mo.buffer.slice(mo.byteOffset,mo.byteOffset+mo.byteLength));
const ctx={S:{phase:'live'},BN:B,hyp:Math.hypot,clamp,smooth,fetching:()=>false};
const arms=runInNewContext(js.slice(js.indexOf('function arms(p,'),js.indexOf('function think(p,'))+'\narms',ctx);
const heights=[1.83,1.90,1.98,2.03,2.11,1.80,1.93,1.99,2.04,2.10,
  1.85,1.92,1.96,2.05,2.13,1.88,1.91,1.97,2.06,2.14];
const sample={L:new Float32Array(4*NB),h:new Float32Array(3)};
function player(i){
  const team=i>=10?1:0,[name,,,num]=ROSTER[team][i%10],scale=heights[i]/1.96;
  const body={P:new Float32Array(3*NB),L:new Float32Array(4*NB),c:{build:{parts:true},name}};
  const an={b:body},A={an,body,reach:[null,null],bl:{on:false},k:1.05*scale};
  return {num,team,A,scale,onCourt:true,facing:0,pos:{x:0,z:0}};
}
let duels=0;
const random=Math.random;
Math.random=()=>{throw Error('sampled gameplay RNG')};
try{
  for(let i=0;i<20;i++)for(const hand of [0,1])for(const name of ['poB','poI'])for(const hz of [30,60,120,240]){
    const h=player(i),g=player((i+10)%20),dt=1/hz,c=db.by[name],side=hand?1:-1;
    h.post={};h.drib=true;h.A.hand=hand;h.A.bl.on=true;
    ctx.ball={holder:h,state:'held'};
    const an=h.A.an;
    an.act={name,c,post:true,mir:!hand};
    const gap=.235*(g.scale+h.scale)+.04;
    h.pos.z=4;g.pos.z=h.pos.z-gap;
    for(const a of [h,g])a.A.body.P.set([0,1.35*a.scale,a.pos.z],B.UpperChest*3);
    let peak=0,peakAt=0,reply=0,replyAt=0;
    for(let k=0;k<(c.l-2)*hz/30;k++){
      const f=k*30/hz;an.f=c.s+f;
      db.sample(an.f,!hand,sample);h.A.body.L.set(sample.L);
      stagePost(h,g,dt);
      const {load,give}=h.post.duel;
      if(f<18 && load>peak){peak=load;peakAt=f}
      if(f<18 && give>reply){reply=give;replyAt=f}
      arms(g,dt);arms(h,dt);
      assert(h.A.reach.every(a=>a===null),'do not replace dribbling contacts');
      const low=g.A.reach[1-hand],high=g.A.reach[hand];
      assert(low.x*side>0 && high.x*side<0 && high.y>low.y);
      assert(low.z<=h.pos.z-.24*h.A.k && Math.abs(high.x)>.44*g.A.k);
      assert(low.w>0 && low.w<=1 && high.w>0 && high.w<=1);
      assert(an.postPose.look.x*side>0);
      articulate(an,dt);
      assert(an.postLean.turn*side>0 && Math.abs(an.postLean.turn)<.41);
      for(let j=0;j<NB;j++){
        const p=4*j,L=h.A.body.L;
        if(j===B.Chest || j===B.UpperChest)
          assert(Math.abs(Math.hypot(L[p],L[p+1],L[p+2],L[p+3])-1)<1e-5);
        else for(let u=p;u<p+4;u++)assert.equal(L[u],sample.L[u]);
      }
    }
    assert(replyAt>peakAt && replyAt-peakAt<=4,'defender yields after impact');
    assert(name==='poB'?peak>.8 && peakAt>=7 && peakAt<=11:peak<.34);
    an.postPose=null;
    for(let k=0;k<.32*hz;k++)articulate(an,dt);
    assert.equal(an.postLean,null);
    duels++;
  }
  const h=player(7),g=player(17);
  h.drib=true;h.post={};h.A.hand=1;
  for(const dir of [-1,1]){
    h.pos.x=8*dir;g.pos.x=9.8*dir;
    for(let frame=0;frame<120;frame++){
      const m=markPost(g,h,13*dir,1);
      assert(Math.hypot(m.vx,m.vz)<=2.20001);
      assert(Math.abs(wrap(m.yaw-Math.atan2(h.pos.x-g.pos.x,-g.pos.z)))<.35);
      g.pos.x+=m.vx/60;g.pos.z+=m.vz/60;
    }
    const gap=Math.hypot(h.pos.x-g.pos.x,h.pos.z-g.pos.z);
    assert(gap>.18*(h.scale+g.scale) && gap<.84);
    g.action='steal';assert(!markPost(g,h,13*dir,1));g.action=null;
    g.pos.x=7.5*dir;assert(!markPost(g,h,13*dir,1));
  }
  h.action='shoot';
  stagePost(h,g,1/60);
  assert(!h.A.an.postPose && !g.A.an.postPose);
}finally{Math.random=random}
console.log(duels,'post duels passed, all players and both hands, 30–240 Hz');
// Ensure the shorter steps do not replace any off-ball assignments,
// direct stick movement or zone responsibilities.
{
  const h=player(3),g=player(13);
  h.pos.x=9;h.post={};h.drib=true;h.A.hand=1;
  g.pos.x=10.4;g.facing=-1.6;g.sta=g.spd=1;
  const recovery=g.A.an.goal={edgeX:1,edgeZ:-1};
  g.A.an.pvOn=true;g.A.setMode=function(mode){this.mode=mode};
  const sim={ball:{holder:h,state:'held',pos:h.pos},S:{phase:'live',defense:['man','man'],poss:0},
    hyp:Math.hypot,RUN:4.5,basketX:()=>12.7,lineD:()=>0,paintD:()=>0,inp:{mag:0},dirTo:()=>-1.57,guardOf:()=>g,
    manOf:()=>h,markPost,speedOf:()=>0,isScreening:()=>false,lingers:()=>false,pressIn:()=>false,
    steer:(p,vx,vz,yaw)=>{p.A.an.goal={vx,vz,yaw,short:true}},
    walkTo:p=>{p.A.an.goal={vx:0,vz:0,yaw:0,short:false}}};
  const move=runInNewContext(js.slice(js.indexOf('function finishScorer('),js.indexOf('function openHips('))+'\nmove',sim);
  const short=user=>{move(g,1/60,{x:10.5,z:0,spd:.7},null,user);return g.A.an.goal.short};
  assert(short(false));
  assert.equal(recovery.edgeX,0);
  assert.equal(recovery.edgeZ,0);
  assert(!g.A.an.pvOn && g.A.mode==='low' && g.guard);
  assert(!short(true));
  sim.S.defense[1]='zone';assert(!short(false));
  sim.S.defense[1]='man';sim.guardOf=()=>null;assert(!short(false));
  sim.guardOf=()=>g;h.post=null;assert(!short(false));
  console.log('AI mark, zone defense, off-ball, direct control and exit guards passed');
}
