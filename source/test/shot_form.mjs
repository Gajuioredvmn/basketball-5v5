// The original shot clips supply both palms and the release marker.
// Measure the extra gather on the mocap skeleton, then run the animator
// through toe-off, release and landing with different tick sizes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MoDB,OFF} from '../src/mocap.js';
import {Animator} from '../src/animator.js';
import {ROSTER} from '../src/roster.js';
import {B,NB,PARENT,qmul,qrot} from '../src/skel.js';
import {shiftWeight,shareLean} from '../src/body-motion.js';
import {gatherStep,rangeShot,rangeDrive} from '../src/shot-form.js';

const db=new MoDB(readFileSync(new URL('../../assets/mo.bin',import.meta.url)).buffer);
const ids=ROSTER.flatMap((team,i)=>team.map(p=>p[3]+i*100));
const rates=[30,60,90,120,144,165,240];
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} vs ${b}`);
const summary={};
function gather(A,mir){
  const f=A.rangeForm.dip;
  const a=db.sample(f,mir,{L:new Float64Array(4*NB),h:new Float64Array(3)});
  const b={root:a.h,P:new Float64Array(3*NB),L:a.L};
  const sim={vx:0,vz:0,ax:0,az:0};
  const anim={a:{},b,k:1,sim,f,root:{yaw:0},feet:[{},{}],act:A};
  const hip=b.root[1],arms=a.L.slice(24,56);
  shiftWeight(anim,1/60);
  shareLean(a.L);
  close(hip-b.root[1],.061*A.rangeForm.power);
  assert.deepEqual(a.L.slice(24,56),arms);
  const {P,L}=b,D=new Float64Array(NB*4);
  P.set(b.root); D.set(L.subarray(0,4));
  for(let j=1;j<=B.RHand;j++){
    const p=PARENT[j],o=j*3;
    qmul(D,j*4,D,p*4,L,j*4);
    qrot(P,o,D,p*4,OFF[o],OFF[o+1],OFF[o+2]);
    for(let k=0;k<3;k++)P[o+k]+=P[p*3+k];
  }
  const o=db.ball(f,mir,{}),v=[],p=[];
  let drop=0;
  for(let h=0;h<2;h++){
    const j=h?B.RHand:B.LHand;
    qrot(v,0,D,j*4,h?-.085:.085,-.02,.01);
    db.palmLerp(f,mir,h,p);
    drop+=(p[1]-P[3*j+1]-v[1])*(h?o.wr:o.wl);
  }
  return drop/(o.wl+o.wr);
}

function checkClock(A,hz){
  const an=Object.assign(Object.create(Animator.prototype),{
    db,k:1,act:A,f:A.from,lift:0,touch(){this.touched=true;}
  });
  A.t=0;A.was=false;A.done=new Set();
  const events=[];
  A.on=k=>{if(['off','rel','land'].includes(k))events.push(k);};
  const {off,rel,land}=A.ev,fast=Math.max(A.fast.to-A.from,0);
  const deadline=(rel-A.from-fast+fast/A.fast.r)/(30*A.spd);
  let err;
  for(let i=0;i<hz*3;i++){
    an.actStep(1/hz);
    if(an.touched)break;
    assert.ok(A.r>0 && Number.isFinite(an.lift));
    if(an.f>=rel && err==null)err=i/hz-deadline;
    an.f+=A.r*30/hz;
  }
  assert.deepEqual(events,['off','rel','land']);
  assert.ok(err>=-1e-7 && err<=1/hz+1e-7,`${A.name} ${hz}: ${err}`);
  const rise=A.rangeForm.warp[1];
  close(an.airLeft(A,rel),(land-off)*(1-rise)/(30*A.spd));
  an.hopY(A.ev,rel,1,A.spd,false,A.rangeForm.warp);
  close(an._up,4.905*((land-off)/(30*A.spd))**2*rise*(1-rise));
}
for(const tag of ['j','p']){
  const drops=[],before=[],after=[];
  for(const id of ids){
    const c=db.by[tag+id],{j}=c;
    const A=Animator.prototype.play.call({db,jump(){}},c.n,{rate:j.rt,from:j.fr[0]+1,key:'rel'});
    A.fast={to:A.ev.load,r:j.gr};
    for(const skip of ['f','t','b','l','r','h'])assert.equal(rangeShot(A,10,skip),null);
    assert.equal(rangeShot(A,5,tag),null);
    let prior=0;
    for(const d of [6,7.25,8,9.5]){
      A.rangeForm=rangeShot(A,d,tag);
      const {dip,power,warp:[u,rise]}=A.rangeForm;
      assert.ok(power>prior && rise>0 && rise<=u);
      prior=power;
      close(rangeDrive(A,A.from),0);close(rangeDrive(A,dip),power);
      close(rangeDrive(A,A.ev.off),0);
      if(d===9.5){
        before.push(u);after.push(rise);
        assert.ok(rise<.5,c.n);
        for(const mir of [false,true]){
          const drop=gather(A,mir);
          assert.ok(drop>.025 && drop<.2,`${c.n} ${drop}`);
          drops.push(drop);
        }
      }
      for(const hz of rates)checkClock(A,hz);
    }
  }
  const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  summary[tag]={clips:before.length,meanDropCM:100*avg(drops),meanReleasePhase:[avg(before),avg(after)]};
}
console.log(JSON.stringify({rates,summary}));

// Releasing early speeds up the gather. Even when a tick straddles
// toe-off, its airborne portion must use the normal ballistic clock.
for(const tag of ['j','p','l','r','b','f','t'])for(const id of ids){
  const c=db.by[tag+id],{j}=c;
  const A=Animator.prototype.play.call({db,jump(){}},c.n,{rate:j.rt,from:j.fr[0],key:'rel'});
  const an=Object.assign(Object.create(Animator.prototype),{db,k:1,act:A,lift:0});
  const {off,rel}=A.ev;
  A.fast={to:A.ev.load,r:j.gr};
  A.jumpShot=true;
  for(const d of [5,10])for(const hz of rates){
    A.rangeForm=rangeShot(A,d,tag);
    const step=30/hz,ground=A.spd*(A.rangeForm?.windup??1),rise=A.spd*(A.rangeForm?.drive??1);
    A.rush=1.22;
    an.f=off-2*step*ground*A.rush;
    an.actStep(1/hz);
    close(A.r,ground*A.rush);
    an.f=off-.8*step*ground*A.rush;
    an.actStep(1/hz);
    close(an.f+step*A.r,off+.2*step*rise);
    an.f=(off+rel)/2;
    an.actStep(1/hz);
    const rush=A.r;
    A.rush=1;
    an.actStep(1/hz);
    close(A.r,rush);
    A.was=false;
  }
  // Actions outside the jump-shot controller keep their original timing.
  A.jumpShot=false;A.rangeForm=null;A.rush=1.22;
  an.f=(off+rel)/2;
  an.actStep(1/60);
  const rate=A.r;
  A.rush=1;
  an.actStep(1/60);
  close(rate,A.r*1.22);
}

// Slow-moving catch-and-shoot and dribble stops. Keep a planted shooter
// stationary and mirror the lateral clips for the off-handed rig.
for(const dir of [-1,1])for(const lefty of [true,false]){
  const az=dir*Math.PI/2,vel={x:0,z:0},p={vel,lefty,holdT:.12};
  assert.equal(gatherStep(p,az),null);
  p.catchStride={x:dir*2,z:0};
  assert.equal(gatherStep(p,az).tag,'p');
  for(const side of [-1,1]){
    p.catchStride={x:0,z:side*dir*2.2};
    assert.equal(gatherStep(p,az).tag,(lefty?-side:side)>0?'r':'l');
    vel.z=-side*dir;
    assert.equal(gatherStep(p,az),null);
    vel.z=0;
  }
  p.holdT=.65;
  assert.equal(gatherStep(p,az),null);
  p.drib=true;vel.x=dir*1.55;
  assert.equal(gatherStep(p,az).tag,'p');
  vel.x*=-1;
  assert.equal(gatherStep(p,az),null);
}
