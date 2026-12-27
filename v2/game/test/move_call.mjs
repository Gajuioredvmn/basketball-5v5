import assert from 'node:assert/strict';
import {watchMove,readMoveCall,moveCurrent,layupReply} from '../src/move-call.js';

let tested=0;
for(const hz of [30,60,120,165])for(const side of [-1,1])for(const hand of [0,1]){
  // Both baskets, mirrored exchanges. The projected encounter is 1.1m
  // ahead. Contact is represented by a separate defender, not a "bite" flag.
  const dt=1/hz;
  function attempt(kind,expected,alter=()=>{}){
    const clip={},yaw=side*Math.PI/2;
    const an={root:{yaw},act:clip,f:0};
    const p={pos:{x:0,z:0},vel:{x:0,z:0},facing:yaw,drib:true,action:'move',act:clip,
      A:{an,bl:{fly:false},hand},mv:{kind,A:clip,c:15}};
    const g={pos:{x:side*1.1,z:0},A:{}};
    if(kind==='stepback')p.sbk={A:clip,end:20};
    if(kind==='euro'){p.action='layup';p.drib=false}
    alter(p,g,0);
    const m=watchMove(p,g,kind,side*9);
    let key=false;
    for(let i=1;m && i<hz*2;i++){
      const t=i*dt;
      p.pos.x=side*(kind==='stepback'?-1:2.2)*t;
      p.pos.z=(hand?1:-1)*Math.min(t*1.8,.95);
      p.vel.x=t<.32?1.1:3.8;
      an.root.yaw=yaw+(kind==='spin'?side*4*t:0);
      an.f=30*t;
      p.A.hand=t<.25 || kind==='hesi' || (kind==='dbl' && t>.49)?hand:1-hand;
      const holder=alter(p,g,t)===false?null:p;
      key=readMoveCall(m,holder,dt);
      if(key){
        assert(t>.64 && t<1,'wait for the possession to clear the defender');
        assert(moveCurrent(m,p));
        assert(!moveCurrent(m,g));
        g.fallen=true;
        assert(!moveCurrent(m,p));
        g.fallen=false;
        if(m.move){
          p.mv={...m.move};
          assert(!moveCurrent(m,p));
        }
        break;
      }
      if(key===false)break;
    }
    assert.equal(key,expected,[kind,expected,hz,side,hand].join('/'));
    tested++;
  }
  attempt('xover','cross');
  attempt('xover','shook',(p,g,t)=>{g.pos.z=-Math.sign(p.pos.z)*Math.min(.5,t)});
  attempt('dbl','cross');
  attempt('cross','legs');
  attempt('behind','behind');
  attempt('spin','spin');
  attempt('spin','dream',p=>{p.facing=-side*Math.PI/2});
  attempt('hesi','hesi');
  attempt('stepback','stepb');
  attempt('euro','euro');
  attempt('euro',false,p=>{p.clutched=true});
  attempt('xover',false,(p,g)=>{g.pos.x=side*3});
  attempt('xover',false,(p,g)=>{g.pos.x=-side});
  attempt('xover',false,(p,g)=>{g.pos.x=p.pos.x+side*.8});
  attempt('xover',false,(p,g)=>{g.pos.z=2.5});
  attempt('cross',false,p=>{p.mv.A.stationary=true});
  attempt('cross',false,p=>{p.A.hand=hand});
  attempt('xover',false,p=>{p.A.bl.fly=true});
  attempt('xover',false,p=>{p.A.bl.on=false});
  attempt('xover',false,(p,g,t)=>{if(t>.35)p.mv={...p.mv}});
  attempt('dbl',false,(p,g,t)=>{if(t>.25)p.A.hand=1-hand});
  attempt('xover',false,(p,g,t)=>{if(t>.62)g.pos.x=side*2+p.pos.x});
  attempt('behind',false,(p,g,t)=>{if(t>.61)return false});
  attempt('spin',false,(p,g,t)=>{if(t>.51)g.fallen=true});
  attempt('spin',false,p=>{p.A.an.root.yaw=0});
  attempt('hesi',false,p=>{p.vel.x=3.5});
  attempt('stepback',false,p=>{p.pos.x=0});
  attempt('spin',false,(p,g,t)=>{if(t>.42)p.A.an.act=null});
  attempt('xover',false,(p,g,t)=>{if(t>.52)p.action='pass'});
  attempt('xover',false,(p,g,t)=>{p.pos.x=0;g.pos.x=side*(1.1-3*t)});
}
console.log(tested,'move narration decisions, including turnovers, interruptions and recoveries');

for(const beat of [true,false])for(const dist of [undefined,.3,1.5,2.2])for(const clutch of [true,false]){
  const v=layupReply(beat,dist,clutch);
  const open=beat && dist>1.6 && !clutch;
  assert.equal(v.ctx,clutch?'aclu':'alay');
  assert.equal(v.id==='ala',open);
  assert.equal(v.side.includes('kl'),open);
  if(!open && !clutch)assert.equal(v.id,'alb');
}
console.log('16 layup follow-up lines checked against the actual drive and help distance');
