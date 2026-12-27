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
  const data=readFileSync(new URL('../../assets/'+name+'.bin',import.meta.url));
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
