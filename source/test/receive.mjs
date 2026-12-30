import assert from 'node:assert/strict';
import {BALL_R,G} from '../src/const.js';
import {receiveHands,receivePoint,meetPass,resolvePass,deflectPass,outletFacing,tipLob} from '../src/receive.js';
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

// A fast shovel from behind the shoulder. At the last reach before
// contact the tilted palm cannot sit below the bottom of the ball.
for(const hz of rates)for(const side of [-1,1])for(const kind of ['shovel','behind']){
  const A={body:{P:[0,1.617,0]},k:1};
  const ball={pos:{x:-.316*side,y:1.189,z:.128},vel:{x:5.32*side,y:-.536,z:-5.69}};
  const pass={kind,T:.42,t:.343};
  const s=.24*side,c=-Math.sqrt(1-s*s);
  const hands=receiveHands(A,0,s,c,ball,pass,1/hz);
  const near=hands[side>0?0:1],drop=A.receivePair.aim.y-near.y;
  assert.ok(near.n[1]>.55 && drop>0 && drop<=BALL_R,[hz,side,kind,drop]);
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

// The closest approach on a cutting pass can be a few millimetres
// outside the catch radius. Moving the palm is allowed only on an
// imminent near miss. A free ball must keep its full flight.
for(const hz of rates)for(const kind of ['passC','lead'])for(const h of [0,1]){
  for(const mode of ['close','blocked','wide','early','away','airborne','late']){
    const dt=1/hz,pass={kind,T:1,t:mode==='early'?.6:.94};
    const ball={x:(h?-1:1)*(mode==='wide'?.205:.173),y:1,z:mode==='away'?.01:mode==='late'?.08:.06};
    let off=0,offers=0,brushes=0;
    const a={
      an:{air:mode==='airborne'},body:{c:{build:{parts:true}}},
      palm(side,p){p[0]=side===h?off:0;p[1]=1;p[2]=side===h?0:.6},
      seatPass(p,t,phase,side){
        assert.equal(p,ball);assert.equal(t,dt);
        if(phase==='brush'){
          assert.equal(side,h^1);brushes++;return false;
        }
        assert.equal(phase,'offer');assert.equal(side,h);offers++;
        if(mode==='blocked')return false;
        off=h?-.01:.01;
        return Math.hypot(ball.x-off,ball.z)<.17;
      }
    };
    assert.equal(meetPass(pass,a,ball,dt),false);
    pass.t+=dt;
    ball.z=mode==='late'?.05:.02;
    const before={...ball};
    assert.equal(meetPass(pass,a,ball,dt),mode==='close',mode);
    assert.equal(offers,Number(mode==='close'||mode==='blocked'),mode);
    assert.equal(brushes,Number(mode==='close'));
    assert.deepEqual(ball,before);
  }
}

// Returning the ball to the jumper. The initial sphere may register
// a catch before braking the hand takes it outside the legal radius.
// A late brush must preserve the live pass and the next sweep origin.
for(const kind of ['shovel','behind'])for(const h of [0,1])for(const clearance of [-.055,0]){
  const dt=1/120,pass={kind,T:.6,t:.51},ball={x:0,y:1.24,z:0};
  let r=.231,depth=.003,blocked=true;
  const a={
    an:{},body:{c:{build:{parts:true}}},
    palm(j,p){p[0]=j===h?r:.48;p[1]=1.24;p[2]=0},
    seatPass(b,t,stage){
      if(stage==='brush'){r=.218;depth=-.006}
    },
    brakeTrap(b){
      if(blocked){b.x=.014;r=.198;depth=clearance;this.pendingGive=true}
    },
    handContact(j){return j===h?BALL_R+depth:.33}
  };
  assert.equal(meetPass(pass,a,ball,dt),false);
  pass.t+=dt;r=.165;
  assert.equal(meetPass(pass,a,ball,dt),false);
  assert.deepEqual(ball,{x:0,y:1.24,z:0});
  assert.equal(a.pendingGive,false);
  assert.equal(pass.palmPath[h*3],Math.fround(-.218));
  pass.t+=dt;r=.159;depth=-.003;blocked=false;
  assert.equal(meetPass(pass,a,ball,dt),true);
}

// A straight pass can touch a long finger one sample before reaching
// the palm. Only the overlapped arm may yield. The pass stays live.
for(const kind of ['passC','lead','passO'])for(const h of [0,1])for(const gap of [-.042,.012]){
  const dt=1/144,pass={kind,T:.36,t:.28},ball={x:0,y:1.3,z:.12};
  let brushes=0;
  const actor={
    an:{},body:{c:{build:{parts:true}}},
    palm(j,p){p[0]=j===h?.235:.34;p[1]=1.3;p[2]=0},
    handContact(j,p,o,b){
      assert.equal(b,ball);assert.equal(j,h);
      return .12+gap;
    },
    seatPass(b,t,phase,j){
      assert.equal(b,ball);assert.equal(t,dt);
      assert.equal(phase,'brush');assert.equal(j,h);brushes++;
    }
  };
  assert.equal(meetPass(pass,actor,ball,dt),false);
  pass.t+=dt;ball.z=.063;
  assert.equal(meetPass(pass,actor,ball,dt),false);
  assert.equal(brushes,+(gap<0));
  assert.deepEqual(ball,{x:0,y:1.3,z:.063});
}

// The solved elbows can still be 45 cm apart on a low pass. Let the
// arms narrow around the flight without moving the ball or bypassing
// the usual 17 cm palm test. Mirror the same posture across both wings.
for(const hz of rates)for(const side of [-1,1])for(const mode of ['close','off','air','late','turn']){
  const dt=1/hz,pass={bounce:true,bounced:true,T:.6,t:.581};
  const ball={x:0,y:.9,z:0},P=new Float32Array(42),hands=[[0,.91,.232*side],[0,.93,-.22*side]];
  const pair={aim:{x:.05*side,y:.91,z:0},axisX:0,axisZ:side,take:.054,
    frontal:mode==='turn'?.25:.98,probe:[]};
  if(mode==='late')pass.t=.42;
  if(mode==='off')pair.aim.z=.35*side;
  let changed=0;
  for(let h=0;h<2;h++){
    const i=3*(h?B.RArm:B.LArm);
    P[i]=.44*side;P[i+2]=(h?-.2:.2)*side;
  }
  const a={body:{P,c:{},skin(){changed++}},receivePair:pair,an:{air:mode==='air'},
    palm(h,p){for(let k=0;k<3;k++)p[k]=hands[h][k]},
    turnArm(h,x,angle,z){
      const v=hands[h],i=3*(h?B.RArm:B.LArm),dx=v[0]-P[i],dz=v[2]-P[i+2];
      assert.equal(x,0);assert.equal(z,0);assert(Math.abs(angle)<=.22);
      v[0]=P[i]+dx*Math.cos(angle)+dz*Math.sin(angle);
      v[2]=P[i+2]+dz*Math.cos(angle)-dx*Math.sin(angle);
    }};
  const before={...ball};
  assert.equal(meetPass(pass,a,ball,dt),mode==='close',[mode,side,hz]);
  assert.equal(changed,Number(mode==='close'));
  assert.deepEqual(ball,before);
  assert.equal(hands.every(v=>Math.hypot(v[0],v[1]-.9,v[2])<=.17),mode==='close');
}

// Miss both hands. A real shirt contact rebounds in the moving
// player's frame, while a near miss or a separating ball gets no kick.
for(const hz of rates)for(const side of [-1,1])for(const mode of ['graze','hit','leaving']){
  const seg={b:0,u:[0,1,0],L:.25,t0:0,t1:1,rr:.45,mx:.16,
    e1:[1,0,0],e2:[0,0,1],r:new Float32Array(84).fill(.16)};
  const to={A:{S:{segs:[seg]},body:{P:[0,1,0],D:[0,0,0,1]}},pos:{x:0,z:0},vel:{x:side,z:0}};
  const ball={pos:{x:side*(mode==='graze'?.29:.28-2/hz),y:1.1,z:0},
    vel:{x:side*(mode==='leaving'?4:-7),y:.6,z:1}};
  const pass={to},v={...ball.vel};
  const stop=deflectPass(pass,ball);
  if(mode==='hit'){
    assert(stop && stop.vx===v.x && stop.vz===v.z);
    const speed=side*(ball.vel.x-to.vel.x);
    assert(speed>0 && speed<2);
    assert(ball.vel.z>0 && ball.vel.z<1);
  }else{
    assert(!stop);
    assert.deepEqual(ball.vel,v);
  }
  assert(Math.abs(ball.pos.x*side-(mode==='graze'?.29:.28))<.00001);
}

// A substep may already have computed the residual shirt bounce.
// The first hand on the incoming segment wins. A hand only on the
// reflected segment must wait for the next sweep.
for(const hz of rates)for(const side of [-1,1])for(const caught of [true,false]){
  const brushes=[];
  const actor={palm(h,v){v[0]=side*.42;v[1]=1.1;v[2]=h||!caught?.6:0},an:{},
    yieldToBall(h,p,dt){brushes.push([h,p.x,dt])}};
  const pass={kind:'outlet',to:{A:actor},T:1,t:1-1/hz};
  const ball={pos:{x:side*.79,y:1.1,z:0,copy(q){this.x=q.x;this.y=q.y;this.z=q.z}},
    vel:{x:side,y:0,z:1,set(x,y,z){Object.assign(this,{x,y,z})}}};
  assert(!resolvePass(pass,ball,1/hz));
  pass.t+=1/hz;
  ball.pos.x=side*.32;
  const stop={x:side*.28,y:1.1,z:0,vx:-11*side,vy:-2,vz:.35};
  assert.equal(resolvePass(pass,ball,1/hz,stop),caught);
  assert.equal(!!pass.deflected,!caught);
  assert.deepEqual(brushes,caught?[]:[[0,side*.32,.25/hz],[1,side*.32,.25/hz]]);
  if(caught){
    assert(ball.pos.x*side>.5 && Math.abs(ball.pos.x*side-.42)<.17);
    assert.equal(ball.vel.x,-11*side);
  }else{
    assert.equal(ball.pos.x,.32*side);
    assert.equal(ball.vel.x,side);
  }
}

// A running outlet at 144 Hz entered the palm radius one frame
// before the pads reached it. Keep the live pass moving until the
// same palm and its fingertips are both close enough.
for(const hz of rates)for(const side of [-1,1]){
  const dt=1/hz,pass={kind:'outlet',T:1,t:1-2*dt};
  const actor={body:{c:{build:{parts:true}}},an:{},pendingGive:false,
    palm(h,v){v[0]=0;v[1]=1.3;v[2]=h?.32:0},
    handContact(h,v,n,b){return Math.hypot(b.x-side*.014,b.z-(h?.32:0))},
    seatPass(){this.pendingGive=true}
  };
  const ball={x:side*.244,y:1.3,z:0};
  assert(!meetPass(pass,actor,ball,dt));
  pass.t+=dt;ball.x=side*.167;
  assert(!meetPass(pass,actor,ball,dt));
  assert.equal(actor.pendingGive,false);
  assert.equal(ball.x,side*.167);
  pass.t+=dt;ball.x=side*.133;
  assert(meetPass(pass,actor,ball,dt));
  assert(Math.abs(ball.x*side-.135)<.00001);
}

// The lane can cross straight behind a runner between frames. Do not
// swing through the other shoulder or turn an already open player away.
for(const side of [-1,1]){
  const ps={T:.76,t:.02},v={x:0,z:-17};
  const early=outletFacing(ps,v,side*(Math.PI-.01));
  assert(early*side>.6 && early*side<.9);
  assert.equal(outletFacing(ps,v,-side*(Math.PI-.02)),early);
  ps.t=.66;
  assert(outletFacing(ps,v,side*1.5)*side<.25);
  assert.equal(outletFacing(ps,v,0),0);
}

// A lob can miss the palm sphere while touching the end of the
// index finger. At 30 Hz it can clear that fingertip in one tick.
for(const side of [-1,1])for(const h of [0,1])for(const hz of rates){
  const tip=[0,.05,.1],far=[1,1,1];
  const actor={
    padPositions(i){ return i===h ? tip : far; },
    handContact(i,n,_,b){
      const v=this.padPositions(i);
      n[0]=b.x-v[0];n[1]=b.y-v[1];n[2]=b.z-v[2];
      return Math.hypot(...n);
    }
  };
  const c={},pos={x:side*.19,y:.05,z:.1};
  assert.equal(tipLob(c,actor,pos),false);
  pos.x-=side*10/hz;
  tip[0]+=side*.8/hz;
  for(let i=0;i<hz;i++){
    if(tipLob(c,actor,pos))break;
    pos.x-=side*10/hz;
    tip[0]+=side*.8/hz;
  }
  assert.ok(Math.abs(side*(pos.x-tip[0])-BALL_R)<.001);
  assert.equal(pos.z,.1);
  // A near miss is still a live pass. No possession or correction
  // for a fingertip just outside the leather.
  const miss={},wide={x:-side*.2,y:.05,z:.1+BALL_R+.004};
  assert.equal(tipLob(miss,actor,wide),false);
  wide.x=side*.2;
  assert.equal(tipLob(miss,actor,wide),false);
  assert.deepEqual(wide,{x:side*.2,y:.05,z:.1+BALL_R+.004});
}
