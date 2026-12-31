// Player-space checks for both sides of a live pass. Keep dead-ball
// selection, hand ownership, interruption and the release arc independent.
import assert from 'node:assert/strict';
import {readLane, passStyle} from '../src/passing.js';
import {PassStroke,bouncePlant,inboundArc,passHand,finishPass,passFingers,catchPoint,recoverGuide,rollPassWrist} from '../src/pass-motion.js';
import {BALL_R,G} from '../src/const.js';
import {ROSTER} from '../src/roster.js';
import {readFileSync} from 'node:fs';
import {B,LEG,qrot} from '../src/skel.js';

// A cutter stepping back across a high guard's lane is already led
// by their velocity. Mirror the same catch at both baskets and wings.
for(const sx of [-1,1])for(const sz of [-1,1]){
  for(const [x,z,vx,vz,angle,k] of [
    [-8.93,2.82,1.86,.594,77,.985],[-8.92,2.811,1.873,.505,78,1.02]
  ]){
    const vec=(a,b)=>({x:sx*a,z:sz*b});
    const theta=angle*Math.PI/180;
    const to={pos:vec(x,z),vel:vec(vx,vz),scale:k,
      facing:Math.atan2(sx*Math.sin(theta),sz*Math.cos(theta))};
    const p={pos:vec(-4.5,2.60),passSpd:12.8,pass:.92};
    const q={pos:vec(-6.704,2.708),vel:vec(.5,-.34)};
    const from={...vec(-5,2.852),y:1.03},plain={},target={};
    const t=catchPoint(plain,p,to,'passB',from);
    p.bounceLane={q,sign:sx*sz,committed:true};
    assert.equal(catchPoint(target,p,to,'passB',from),t);
    const offset=Math.hypot(target.x-plain.x,target.z-plain.z)/k;
    assert(offset>.42 && offset<=.53,offset);
    assert((target.z-plain.z)*sz>0);
    assert(Math.hypot(target.x-to.pos.x-to.vel.x*t,target.z-to.pos.z-to.vel.z*t)<.68*k);
  }
}

// At the end of a closing step the outside edge of the hip is
// enough to clear a retreating defender close to the receiver.
// A longer lead here used to catch the back of the hand at 144 Hz.
for(const sx of [-1,1])for(const sz of [-1,1])for(const scale of [.93,1,1.06]){
  const point=(x,z)=>({x:sx*x,z:sz*z});
  const from={...point(-5,2.68),y:1.032},base={},wide={};
  const p={pos:point(-4.5,2.6),passSpd:12.8,pass:.92};
  const to={pos:point(-8.86,2.78),vel:point(2.2,.6),scale,facing:Math.atan2(sx,.21*sz)};
  const time=catchPoint(base,p,to,'passB',from);
  p.bounceLane={q:{pos:point(-7.15,2.86),vel:point(-1.44,.15)},sign:sx*sz,committed:true};
  assert.equal(catchPoint(wide,p,to,'passB',from),time);
  const offset=Math.hypot(wide.x-base.x,wide.z-base.z)/scale;
  assert(offset>.30 && offset<.38,offset);
  assert((wide.z-base.z)*sz>0);
}

// Two late sideline passes. A marker is closing the inbounder's
// space in one and crossing the middle of the lane in the other.
// Mirror the same releases. Do not change the receiver's spot or
// float an unguarded throw.
for(const sx of [-1,1])for(const sz of [-1,1]){
  const point=(x,z,y=0)=>({x:sx*x,y,z:sz*z});
  const check=(from,tgt,T,pos,vel,reach)=>{
    const q={onCourt:true,pos,vel,reach,scale:reach/2.28};
    const spot={...tgt};
    const flight=inboundArc(from,tgt,T,[q]);
    assert(flight>T+.14 && flight<1);
    assert.deepEqual(spot,tgt);
    const vy=(tgt.y-from.y)/flight+G*flight/2;
    assert(from.y+vy*vy/(2*G)<=2.781);
    let cross=false;
    for(let i=0;i<=200;i++){
      const u=i/200,t=u*flight;
      const x=from.x+u*(tgt.x-from.x)-q.pos.x-t*q.vel.x;
      const z=from.z+u*(tgt.z-from.z)-q.pos.z-t*q.vel.z;
      if(Math.hypot(x,z)<.22){
        cross=true;
        assert(from.y+t*(vy-t*G/2)>reach);
      }
    }
    assert(cross);
    assert.equal(inboundArc(from,tgt,T,[]),T);
    q.pos=point(3,3);
    assert.equal(inboundArc(from,tgt,T,[q]),T);
  };
  check(point(6.195,7.807,1.918),point(9.045,4.44,1.139),.417,
        point(7.031,6.782),point(-1.535,.64),2.35);
  check(point(5.838,7.753,1.915),point(5.506,-.316,1.139),.630,
        point(5.379,4.032),point(.649,-1.997),2.222);
}

// Commit to the free side when a retreating guard will meet the
// receiver head on. With space to cut, retain the normal catch step.
for(const sx of [-1,1])for(const sz of [-1,1]){
  const point=(x,z)=>({x:sx*x,z:sz*z});
  const to={pos:point(-8.844,2.747),vel:point(1.954,.056),scale:.969};
  const q={pos:point(-7.210,2.769),vel:point(-1.683,.124)};
  const lane={q,side:sx*sz},target=point(-7.838,3.365);
  const v=point(-8.579,1.614),t=.364;
  const plant=bouncePlant(lane,to,target,v,t);
  assert(plant && (target.x-plant.x)*sx>.2 && (plant.z-target.z)*sz>.2);
  assert(Math.hypot(plant.x-target.x,plant.z-target.z)<.5);
  assert.deepEqual(target,point(-7.838,3.365));
  q.pos=point(-6.70,2.769);
  assert.equal(bouncePlant(lane,to,target,v,t),null);
}

let runs=0,mirrored=0;
const hzList=[30,60,90,120,144,165,240];
for(const [model] of ROSTER.flat()){
  const data=readFileSync(new URL('../../assets/'+('hjny'.includes(model[0])?'pro_':'')+model+'.bin',import.meta.url));
  const {off}=JSON.parse(data.subarray(24,24+data.readUInt32LE(20)));
  const k=(Math.hypot(...off[B.LLeg])+Math.hypot(...off[B.LFoot]))/LEG;
  for(const side of [-1,1]){
    const hand=+(side<0);
    const p={A:{hand},pos:{x:0,z:-4},vel:{x:0,z:3.6},pass:1,passSpd:12.5,facing:0};
    function check(want,x,z,guardHeight,opts={}){
      const d=Math.hypot(x,z),dx=side*x;
      const to={pos:{x:dx,z:z-4},vel:{x:0,z:opts.run||0},cutting:opts.run>0,scale:1,facing:Math.PI};
      const opp=[];
      if(guardHeight){
        const pos={x:dx*1.65/d,z:-4+z*1.65/d},P=new Float32Array(42);
        for(const j of [27,39])P.set([pos.x,guardHeight,pos.z],j);
        opp.push({pos,vel:{x:0,z:0},A:{body:{P}},scale:1});
      }
      p.A.receiveT=opts.caught?.15:0;
      const lane=readLane(p,to,opp);
      assert.equal(passStyle(lane,opts.post,opts.give,p),want,[model,side,want]);
      if(['shovel','pocket','touch','skip','hook'].includes(want)){
        assert.notEqual(passStyle(lane,opts.post,opts.give,null),want);
        assert.equal(passHand(lane,p,want),['skip','touch'].includes(want)?-1:hand);
      }
      mirrored++;
    }
    check('hook',4,3,1.2);
    check('hook',4,3,1.2,{post:true});
    check('passB',4,3,1.92);
    check('pocket',4,3,1.92,{run:2.2});
    check('shovel',1.3,2);
    check('touch',.3,4,0,{caught:true});
    check('skip',2,8,1.92);
    check('passH',.45,.9,1.2,{give:true});
    // The trailer starts just to one side of the spine. The pass leads
    // them across it. Do not change pivot feet or take a full turn.
    {
      const to={pos:{x:side*.14,z:-6.92},vel:{x:-side*2.6,z:0},scale:1,facing:0};
      const clip={c:{s:0},wingStep:true,turn:readLane(p,to,[]).turn};
      const body={P:new Float32Array(42)},bl={x:0,y:1.3,z:-3.6};
      const stroke=new PassStroke({...p,A:{body,bl}},to,'lead',hand,clip,0,0);
      assert(stroke.angle*side>Math.PI && stroke.hips()*side>1.5);
      to.vel.x*=-1;
      stroke.aim();
      assert(stroke.angle*side<Math.PI && stroke.hips()*side>1.5);
    }
    for(const hz of hzList)for(const kind of ['hook','passC','shovel','passB','pocket','passO','high',
      'lead','lookaway','wrap','touch','outlet','skip','oop'])
    for(const wing of (kind==='passC'||kind==='passB'?[false,true]:[false])){
      const P=new Float32Array(42),D=new Float32Array(56),dt=1/hz;
      const a=p.A={body:{P,D},k,hand,bl:{x:0,y:1.28*k,z:-3.8},aA:Math.hypot(...off[B.LForeArm]),
        aB:Math.hypot(...off[B.LHand]),an:{root:{yaw:0}},reach:[],palm(h,v){v.set(palms[h])}};
      const palms=[[],[]];
      const clip=a.an.ov={c:{s:0},f:0,ev:{rel:30}};
      P.set([0,1.51*k,-4],9);
      P.set([.21*k,1.54*k,-4],21);P.set([-.21*k,1.54*k,-4],33);
      D[39]=D[55]=1;
      const to={pos:{x:side*(wing?5:2.7),z:wing?-3:.8},vel:{x:0,z:0},facing:Math.PI,scale:1};
      const stroke=new PassStroke(p,to,kind,passHand({turn:side*(wing?1.4:.5)},p,kind),clip,0,0);
      let peak=0;
      const out=new Float64Array(3);
      for(let i=0;i<=hz;i++){
        clip.f=i*30/hz;stroke.carry(dt,out);
        for(const [h,g] of stroke.grips.entries()){
          assert(Math.abs(Math.hypot(g.x,g.y,g.z)-1)<1e-6);
          palms[h]=[out[0]+BALL_R*g.x,out[1]+BALL_R*g.y,out[2]+BALL_R*g.z];
        }
        if(kind==='hook' && i/hz>.4 && i/hz<.62)peak=Math.max(peak,out[0]*side);
      }
      if(kind==='hook'){
        assert(peak>.45*k && out[1]>P[22]+.45*k,[model,peak,out[1]]);
        const from={x:out[0],y:out[1],z:out[2]},dest={};
        const t=catchPoint(dest,p,to,kind,from);
        const v=(dest.y-from.y)/t+.5*G*t;
        assert(v>0 && from.y+v*v/(2*G)>2.34);
      }
      if(kind==='shovel')assert(out[1]<P[22]-.22*k && stroke.grips[hand].y<-.4);
      const sn=Math.sin(stroke.angle),cs=Math.cos(stroke.angle);
      const pitch=stroke.bounce?-.52:stroke.high?.60:stroke.shovel?.18:.08;
      stroke.sent=true;stroke.age=0;stroke.release(a,{x:10*sn,y:10*pitch,z:10*cs});
      const axis=new Float64Array(3);
      for(let h=0;h<2;h++){
        const active=!stroke.one || h===hand,o=h?52:36,sign=h?-1:1;
        stroke.age=0;
        assert.equal(rollPassWrist(a,h),active);
        assert.equal(D[o+3],1,'no jump away from solved grip');
        if(!active)continue;
        stroke.age=.109;
        assert(rollPassWrist(a,h));
        qrot(axis,0,D,o,sign,0,0);
        const dot=(sn*axis[0]+pitch*axis[1]+cs*axis[2])/Math.hypot(1,pitch);
        assert(dot>.93,[kind,model,h,dot]);
        qrot(axis,0,D,o,0,-1,0);
        if(kind==='passC' && !wing)assert(sign*(cs*axis[0]-sn*axis[2])>.4);
        if(kind==='shovel')assert(axis[1]>.7);
        if(kind==='lead'||wing)assert(sign*(cs*axis[0]-sn*axis[2])<-.2);
      }
      stroke.age=0;
      if(kind==='hook'||kind==='outlet'){
        let calls=0;
        a.palmTo=(h,x,y,z,nx,ny,nz,w)=>{
          assert.equal(h,hand^1);
          assert((h?-x:x)>.10*k && z>-4+.19*k && z<-4+.33*k);
          assert(y<P[22] && w>.9);
          calls++;
        };
        recoverGuide(a);
        a.reach[hand^1]={};recoverGuide(a);a.reach[hand^1]=null;
        assert.equal(calls,1);
      }
      let first=0;
      a.palmTo=(h,x,y,z,nx,ny,nz,w)=>{
        assert(!stroke.one||hand===h);
        assert(Math.abs(Math.hypot(nx,ny,nz)-1)<1e-6);
        assert(w>=0&&w<=1 && Number.isFinite(x+y+z));
        if(stroke.age>.075 && stroke.age<.116){
          first++;
          if(kind==='shovel')assert(ny>.55);
          if(kind==='passB'||kind==='pocket')assert(ny<-.64);
          const fingers=new Float32Array(16).fill(.17);
          passFingers(stroke,h,fingers);
          assert(fingers[4]<fingers[7] && fingers[8]<fingers[11]);
        }
      };
      // Retain the wrist through the last finger's return (.301 s).
      // The very next step at .31 s must give control back to locomotion.
      const end=Math.ceil(.31*hz);
      for(let i=1;i<end;i++){
        finishPass(a,dt);
        assert.equal(a.passFinish,stroke);
      }
      finishPass(a,dt);
      assert(first>0 && !a.passFinish);
      a.passFinish=stroke;a.bl.on=true;stroke.age=0;
      finishPass(a,dt);assert(!a.passFinish);
      runs++;
    }
  }
}
console.log(mirrored,'lane decisions and',runs,'follow-throughs, all rigs at 30–240 Hz');
