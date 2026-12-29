import assert from 'node:assert/strict';
import {BALL_R,G} from '../src/const.js';
import {receiveHands,receivePoint,meetPass} from '../src/receive.js';
import {bounceFlight} from '../src/passing.js';
import {damp,lerp} from '../src/skel.js';
import {ROSTER} from '../src/roster.js';
import {readFileSync} from 'node:fs';
import {B,LEG} from '../src/skel.js';

const rates=[30,60,90,120,144,165,240];
let forecasts=0,players=0;
for(const hz of rates){
  const dt=1/hz,h=dt/4;
  for(const bounce of [false,true])for(const T of [.24,.31,.46,.6,.78]){
    const p={x:0,y:1.04,z:0},y=.99;
    const f=bounceFlight(p.y,y,BALL_R,G,T);
    const v={x:5*(bounce?f.horizontal:1/T),y:bounce?f.vy:(y-p.y)/T+G*T*.5,z:.3};
    const n=Math.round(T*hz);
    const targets=[];
    for(let i=0;i<n;i++){
      targets.push(receivePoint({},p,v,(n-i)*dt,dt));
      for(let j=0;j<4;j++){
        v.y-=G*h;p.x+=v.x*h;p.y+=v.y*h;p.z+=v.z*h;
        if(p.y<BALL_R){p.y=BALL_R;v.y*=-.76;v.x*=.88;v.z*=.88}
      }
    }
    for(const q of targets){
      assert(Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)<1e-6,[hz,T,bounce]);
      forecasts++;
    }
  }
}
for(const [name] of ROSTER.flat()){
  const data=readFileSync(new URL('../../assets/'+('hjny'.includes(name[0])?'pro_':'')+name+'.bin',import.meta.url));
  const {off}=JSON.parse(data.subarray(24,24+data.readUInt32LE(20)));
  const k=(Math.hypot(...off[B.LLeg])+Math.hypot(...off[B.LFoot]))/LEG;
  for(const hz of rates)for(const side of [-1,1]){
    const A={body:{P:[0,1.5*k,0]},k},dt=1/hz;
    const ball={pos:{x:0,y:1.28*k,z:0},vel:{x:-side*6,y:-2,z:0}};
    const pass={T:1,t:0};
    let strength=0,prior;
    for(let j=0;j<=hz;j++){
      pass.t=j/hz;
      const t=pass.T-pass.t,yaw=side*(t-.12)*.8,s=Math.sin(yaw),c=Math.cos(yaw);
      ball.pos.x=side*6*t;
      ball.pos.y=1.28*k+2*t-G*t*t*.5;
      ball.vel.y=-2+G*t;
      const [L,R]=receiveHands(A,0,s,c,ball,pass,dt);
      const next=lerp(L.w,strength,damp(.05,dt));
      assert(next>=strength-1e-9,[name,hz,t,strength,next]);
      assert((L.x-R.x)*c-(L.z-R.z)*s>.15*k,[name,hz,t]);
      assert(Math.abs(Math.hypot(...L.n)-1)<1e-6);
      if(prior)assert(Math.hypot(...L.n.map((x,i)=>x-prior[i]))<dt*7,[name,hz,t]);
      strength=next;prior=L.n.slice();
    }
    assert(strength>.96);
  }
  players++;
}
console.log(players,'player scales, both sides at 30–240 Hz, continuous hands and',forecasts,'flight forecasts');

// Cross both moving palms between samples, stop short, miss off axis, or
// interrupt the sampling interval. Only the continuous crossings may attach.
for(const hz of rates)for(const sign of [-1,1])for(const hand of [0,1]){
  for(const mode of ['through','inside','short','wide','gap']){
    let moved=0;
    const actor={palm(h,a){a[0]=moved;a[1]=1;a[2]=h===hand?0:.8}};
    const dt=1/hz,ps={t:.6-dt};
    const p={x:-.26*sign,y:1,z:mode==='wide'?.19:0};
    assert.equal(meetPass(ps,actor,p,dt),false);
    moved=.02*sign;
    p.x=moved+sign*(mode==='inside'?-.02:mode==='short'?-.19:.26);
    const x=p.x;
    ps.t=mode==='gap'?.6+dt:.6;
    const hit=mode==='through'||mode==='inside';
    assert.equal(meetPass(ps,actor,p,dt),hit,[hz,sign,hand,mode]);
    assert(Math.abs(p.x-(hit?moved-(BALL_R+.015)*sign:x))<1e-6);
  }
}

// A fingertip extends beyond the palm probe on a low scoop. Resolve it
// only after a swept hit, within the same catch radius, on the same hand.
for(const hz of rates)for(const sign of [-1,1])for(const hand of [0,1]){
  for(const mode of ['bounce','chest','jump','wide','high','move']){
    let samples=0;
    const A={an:{receiveDrop:mode==='high'?0:.1,air:mode==='jump',act:mode==='move'},
      body:{c:{build:{parts:true}}},
      palm(h,p){p[0]=0;p[1]=1;p[2]=h===hand?0:.8},
      handContact(h,p,offsets,b){
        samples++;assert.equal(h,hand);
        p[0]=b.x+sign*.045;p[1]=b.y-1;p[2]=b.z;
        return Math.hypot(...p);
      }};
    const dt=1/hz,ps={t:0,bounced:mode!=='chest'},b={x:-.27*sign,y:1,z:mode==='wide'?.19:0};
    assert(!meetPass(ps,A,b,dt));
    ps.t=dt;b.x=-.065*sign;
    assert.equal(meetPass(ps,A,b,dt),mode!=='wide');
    assert.equal(samples>0,mode==='bounce');
    const target=mode==='wide'?.065:BALL_R+.015;
    const push=-b.x*sign-target;
    if(mode==='bounce'){
      assert(push>0 && push<=3*dt+1e-7);
      assert(Math.abs(b.x)<=BALL_R+.05);
    }else assert(Math.abs(push)<1e-7);
  }
}

// A cupped hand on a confirmed low catch can start 25 mm away from
// the ball surface. Never chase the same trajectory before contact.
for(const hz of rates)for(const direction of [-1,1]){
  const a={an:{receiveDrop:.1},body:{c:{build:{parts:true}}},
    palm(h,p){p[0]=0;p[1]=1;p[2]=h*.8},
    handContact(h,p,o,b){
      p[0]=b.x+direction*.01;p[1]=b.y-1;p[2]=b.z;
      return Math.hypot(...p);
    }};
  const dt=1/hz,pass={t:0,bounced:true},b={x:.28*direction,y:1,z:0};
  assert(!meetPass(pass,a,b,dt));assert.equal(b.x,.28*direction);
  pass.t=dt;b.x=.09*direction;
  assert(meetPass(pass,a,b,dt));
  const shift=BALL_R+.015-b.x*direction;
  assert(shift>0 && shift<=1.52*dt+1e-7 && b.x*direction+.01>BALL_R);
}

// A tucked elbow and cloth clearance can separate each solved palm
// from its target. Reproduce the 44–65 mm lateral error at low catches
// without modifying the radius, taking possession or moving the ball.
for(const hz of rates)for(const side of [-1,1])for(const spread of [.044,.065]){
  const dt=1/hz, ball={pos:{x:0,y:.94,z:0},vel:{x:0,y:3,z:-side*8}};
  let half=.132+spread;
  const actor={k:1,body:{P:[0,1.43,0],c:{build:{parts:true}}},
    palm(h,v){v[0]=(h?-1:1)*side*half;v[1]=.90;v[2]=0}};
  const pass={T:.45,t:0,prep:.2,bounce:true,bounced:true};
  for(let j=Math.ceil(.24*hz);j>=0;j--){
    const t=j*dt;
    pass.t=pass.T-t;
    const p=ball.pos;
    p.y=.94-3*t-.5*G*t*t;p.z=side*8*t;ball.vel.y=3+G*t;
    const [l,r]=receiveHands(actor,0,0,side,ball,pass,dt);
    assert.equal(p.z,side*8*t);
    const target=side*(l.x-r.x)*.5;
    assert(target>=.078-1e-8 && target<.17);
    half=target+spread;
    assert.equal(l.flex,r.flex);
    assert(l.flex>=0 && l.flex<=1);
    if(j===0 && spread>.054)assert(l.flex>.9);
    if(j===0)assert(Math.hypot(half,l.y-p.y,l.z-p.z)<=.17,[hz,side,spread,half]);
  }
  // Sink into a low bouncing pass only; a chest pass at the same
  // position must immediately drop the extra knee request.
  assert(actor.receivePair.low>1 && actor.receivePair.low<=1.3);
  pass.bounce=false;
  const [l,r]=receiveHands(actor,0,0,side,ball,pass,dt);
  assert(actor.receivePair.low<=1);
  assert.equal(l.flex,0);
  assert.equal(r.flex,0);
  assert(Math.abs(side*(l.x-r.x)*.5-.132)<1e-8);
}

// When the cutter has already reached the predicted point, show the
// pocket to the rising ball in front of the chest. Anchoring the ball
// to the hands, or changing the reach of a chest pass, is not allowed.
for(const hz of rates)for(const side of [-1,1])for(const k of [.85,1,1.05]){
  const left=.082,dt=1/hz;
  for(const wide of [false,true])for(const bounce of [false,true]){
    const a={k,body:{P:[0,1.3*k,0],c:{build:{parts:true}}},
      palm(h,p){p[0]=(h?-1:1)*side*.23;p[1]=.90;p[2]=0}};
    const lane=wide?.45:0;
    const ball={pos:{x:0,y:.68,z:side*(8.8*left+lane)},vel:{x:0,y:3.8,z:-side*8.8}};
    const before=JSON.stringify(ball),ps={T:.4,t:.4-left,bounce,bounced:bounce};
    const pair=receiveHands(a,0,0,side,ball,ps,dt);
    pair.take=.054;
    const [l,r]=receiveHands(a,0,0,side,ball,ps,dt);
    const depth=side*(l.z+r.z)*.5;
    assert.equal(JSON.stringify(ball),before);
    // Keep a ball radius plus torso clearance even for a short player.
    if(!wide && bounce)assert(depth>.22*k && depth<.34*k,[depth,hz,side,k]);
    else {
      const lead=bounce?Math.min(.007,dt*.5):.012;
      assert(Math.abs(depth-lane-8.8*lead-.022)<1e-6);
    }
  }
}

// The arm may close a residual gap only after a swept bounce catch.
// A guide already touching the ball must keep the other hand passive.
for(const hz of [120,240])for(const side of [1,-1])for(const guide of [false,true]){
  let turns=0,skins=0;
  const a={an:{receiveDrop:.1},body:{c:{build:{parts:true}},skin(){skins++}},
    palm(h,p){p[0]=0;p[1]=1;p[2]=h?.8:0},
    handContact(h,p,offsets,b){
      p[0]=b.x+side*.022;p[1]=0;p[2]=0;
      return h?(guide?.12:.30):Math.abs(p[0]);
    },
    cupCatch(h,b,dt,d,u,v,w,limit){
      assert.equal(h,0);assert.equal(dt,1/hz);
      assert(Math.abs(d-Math.hypot(u,v,w))<1e-9 && d>.123);
      assert(Math.abs(limit-.17)<1e-9);
      turns++;return true;
    }};
  const dt=1/hz,pass={t:0,bounced:true},b={x:.24*side,y:1,z:0};
  assert.equal(meetPass(pass,a,b,dt),false);
  assert.equal(turns,0);
  pass.t=dt;b.x=.09*side;
  assert(meetPass(pass,a,b,dt));
  assert.equal(turns,guide?0:1);assert.equal(skins,turns);
  assert(Math.abs(b.x*side-(.135-1.52*dt))<1e-8);
}

// Keep the flight untouched until the actual intercept, including a
// sideways lead pass that misses both palms and continues downcourt.
for(const hz of rates)for(const hand of [0,1])for(const side of [-1,1]){
  for(const mode of ['chest','wide','air','shot','preBounce']){
    let calls=0;
    const dt=1/hz,b={x:.3*side,y:1,z:mode==='wide'?.25:0};
    const actor={an:{air:mode==='air',act:mode==='shot'},body:{c:{build:{parts:true}}},
      palm(h,p){p[0]=0;p[1]=1;p[2]=h===hand?0:.7},
      clearCatch(p,t){assert.equal(p,b);assert.equal(t,dt);calls++}};
    const pass={t:0,bounce:mode==='preBounce'};
    assert(!meetPass(pass,actor,b,dt));
    assert.equal(calls,0);
    pass.t=dt;b.x=-.15*side;
    assert.equal(meetPass(pass,actor,b,dt),mode!=='wide');
    assert.equal(calls,mode==='chest'?1:0);
    assert(Math.abs(b.x*side-(mode==='wide'?-.15:.135))<1e-6);
  }
}

// An incoming pass meets the fingers before the palm. Stop only along
// the sampled approach, and never back through a supporting hand.
for(const hz of rates)for(const sign of [1,-1])for(const active of [0,1]){
  for(const guard of [true,false]){
    const dt=1/hz,b={x:.32*sign,y:1,z:0},pass={t:0};
    let tests=0;
    const actor={an:{},body:{c:{build:{parts:true}}},
      palm(h,p){p[0]=0;p[1]=1;p[2]=h===active?0:.6},
      handContact(h,p,o,q){
        tests++;
        p[0]=q.x-sign*(h===active?.045:guard?.256:.6);
        p[1]=p[2]=0;
        return Math.abs(p[0]);
      },clearCatch(){}};
    assert(!meetPass(pass,actor,b,dt));
    assert.equal(tests,0);
    b.x=sign*.040;pass.t=dt;
    assert(meetPass(pass,actor,b,dt));
    const delta=sign*b.x-.135;
    assert(guard ? Math.abs(delta)<1e-7 : delta>.005 && delta<=Math.min(.035,dt*3)+1e-7,[guard,hz,delta]);
    assert.equal(b.y,1);assert.equal(b.z,0);
  }
}

// A cutting receiver must leave the incoming lane clear. Offer the
// near palm below the ball, with the other palm behind it. Mirroring
// the court must swap those roles without crossing the forearms.
for(const kind of ['passC','lead'])for(const hz of rates)for(const sign of [-1,1])for(const speed of [6,12]){
  const A={body:{P:[0,1.55,0]},k:1};
  const pass={T:.42,prep:.2,bounce:false,kind};
  const ball={pos:{x:0,y:1.27,z:.38},vel:{x:-sign*speed,y:0,z:0}};
  let last=0;
  for(let j=Math.floor(.29*hz);j>=0;j--){
    const t=j/hz;
    pass.t=pass.T-t;
    ball.pos.x=sign*speed*t;
    ball.pos.y=1.27+.5*G*t*t;
    ball.vel.y=-G*t;
    const hands=receiveHands(A,0,0,1,ball,pass,1/hz);
    const near=hands[sign<0?1:0],far=hands[sign<0?0:1];
    const height=far.y-near.y;
    assert(height>=last-1e-7 && height-last<1/hz);
    assert(sign*(near.x-far.x)>.16 && height<=BALL_R);
    assert(Math.abs(Math.hypot(...near.n)-1)<1e-6);
    if(t<.06)assert(height>.05 && near.n[1]>far.n[1]+.25);
    last=height;
  }
  // Keep the low two-hand pocket level for a rising bounce.
  pass.bounce=true;
  const low=receiveHands(A,0,0,1,ball,pass,1/hz);
  assert.equal(low[0].y,low[1].y);
  pass.bounce=false;
  ball.vel.x=0;ball.vel.z=-speed;
  const pair=receiveHands(A,0,0,1,ball,pass,1/hz);
  assert.equal(pair[0].y,pair[1].y);
  assert.equal(pair[0].n[1],pair[1].n[1]);
}

// A receiver half-way through a turn can overrun a low bounce. If both
// arms are already trying to close on the ball, meet it on the rising
// path before it reaches the torso. Keep a clear target out in front.
for(const hz of rates)for(const sign of [-1,1])for(const depth of [.01,.4]){
  const A={body:{P:[0,1.55,0]},k:1,receivePair:[{n:[]},{n:[]}]};
  A.receivePair.take=.054;
  const dt=1/hz,t=.053,u=t-Math.min(.007,.5*dt);
  const vel={x:sign*9,y:3,z:-4.25};
  const pos={x:-u*vel.x,y:.87,z:depth-u*vel.z};
  const pass={T:.42,t:.42-t,bounce:true,bounced:true,kind:'passB'};
  const base=receivePoint({},pos,vel,u,dt);
  receiveHands(A,0,0,1,{pos,vel},pass,dt);
  const aim=A.receivePair.aim;
  if(depth<.1){
    assert(sign*aim.x<-.01 && aim.y<base.y && aim.z>depth);
    assert(Math.abs(aim.x/vel.x-(aim.z-base.z)/vel.z)<1e-6);
  }else assert(Math.hypot(aim.x-base.x,aim.y-base.y,aim.z-base.z)<1e-6);
}

// At 60 Hz the ball skimmed past a moving receiver, then a chest
// fallback took possession three ticks later with a 413 mm palm gap.
// A turn must physically bring the palm into the existing 170 mm gate.
for(const h of [0,1])for(const mode of ['reach','blocked','wide','closing','high']){
  const dt=1/60,sign=h?-1:1;
  const b={x:0,y:1,z:0},p={T:.4,t:.39-dt,bounced:mode!=='high',bounce:mode!=='high'};
  let now=false,moved=false,tries=0,bakes=0;
  const a={
    an:{receiveDrop:.14},body:{skin(){bakes++},c:{build:{parts:true}}},
    receivePair:{take:.054},
    palm(side,out){
      out[0]=side!==h?.5:now?0:-.14;
      out[1]=1;
      out[2]=sign*(moved?.151:mode==='wide'?.245:mode==='closing'&&!now?.225:now?.194:.192);
    },
    handContact(side,out){
      const d=moved?.12:.179;
      out[0]=0;out[1]=0;out[2]=-sign*d;
      return d;
    },
    cupCatch(side,ball,step,d,u,v,w,limit){
      tries++;
      assert.equal(side,h);assert.equal(ball,b);
      assert.equal(step,dt);assert.equal(limit,BALL_R+.05);
      assert.equal(w,-sign*.179);
      return moved=mode==='reach';
    }
  };
  assert(!meetPass(p,a,b,dt));
  now=true;p.t+=dt;
  assert.equal(meetPass(p,a,b,dt),mode==='reach',mode);
  assert.equal(tries,Number(mode==='reach'||mode==='blocked'),mode);
  assert.equal(bakes,Number(moved));
  assert.deepEqual(b,{x:0,y:1,z:0});
}

// A wrist can skim a lateral delivery before the palm closes. A missed
// offer must leave the free ball alone. The next sweep starts at the
// displayed wrist correction and cannot use the old, closer hand.
for(const hz of rates)for(const kind of ['behind','shovel'])for(const side of [-1,1]){
  const dt=1/hz,pass={kind,T:1,t:.9};
  const h=side>0?0:1,ball={x:0,y:1,z:0};
  let offset=.18;
  const actor={
    an:{},body:{c:{build:{parts:true}}},
    palm(hand,out){
      out[0]=side*(hand===h?offset:-.42);out[1]=1;out[2]=0;
    },
    seatPass(p,step,phase,only){
      assert.equal(p,ball);assert.equal(step,dt);
      if(phase==='offer'){assert.equal(only,h);return false}
      assert.equal(phase,'brush');
      offset=.195;
    }
  };
  assert.equal(meetPass(pass,actor,ball,dt),false);
  pass.t+=dt;
  assert.equal(meetPass(pass,actor,ball,dt),false);
  assert.deepEqual(ball,{x:0,y:1,z:0});
  assert.equal(pass.palmPath[3*h],-side*.195);
}
