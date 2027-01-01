// Controlled possessions for the spacing decisions. The match test in
// teamplay.py also exercises the steering, acceleration and collision code.
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const plays = readFileSync(new URL('../src/parts/10c_plays.js', import.meta.url), 'utf8');
const source = readFileSync(new URL('../src/parts/10d_spacing.js', import.meta.url), 'utf8');
// 補防的人來不來得及，用跟遊戲同一個算法（10e_rotate.js 的 eta）
const rotate = readFileSync(new URL('../src/parts/10e_rotate.js', import.meta.url), 'utf8');
const etaSource = 'const RUN=4.5,SPRINT=1.36,airborne=()=>false;'+/function eta\(q[\s\S]*?\n}/.exec(rotate)[0];
const hyp = Math.hypot;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(x, hi));
function smooth(lo, hi, x) {
  const f = clamp((x-lo)/(hi-lo), 0, 1);
  return f*f*(3-2*f);
}
const basketX = team => team ? -12.725 : 12.725;
const distB = (p, team=p.team) => hyp(p.pos.x-basketX(team),p.pos.z);
const teams = [0,1].map(team => Array.from({length:5}, (_,idx) => ({
  idx, team, role:idx, pos:{x:0,z:0}, vel:{x:0,z:0}, three:1, spd:1
})));
const S = {phase:'live',fc:true,screen:[],defense:['man','man']};
const ball = {};
const {helpWanted,yieldLane,helpAssignment,cutTarget,canCut,driveOutlet,transitionSafety} = runInNewContext(etaSource+'\n'+plays+'\n'+source+'\n;({helpWanted,yieldLane,helpAssignment,cutTarget,canCut,driveOutlet,transitionSafety})', {
  teams, S, ball, basketX, distB, hyp, smooth, clamp, HZ:7.62,
  lerp:(a,b,t)=>a+(b-a)*t, toWorld:(t,u,z)=>({x:basketX(t)-(t?-1:1)*u,z}),
  guardOf:p=>S.dmap && p.team===1?teams[0][S.dmap.indexOf(p.idx)]:teams[1-p.team][p.idx],
  manOf:p=>teams[1-p.team][S.dmap && p.team===0?S.dmap[p.idx]:p.idx],
  solid:()=>true, downed:p=>p.down, bookOn:()=>false, bookOf:()=>null, fresh:()=>true,
  scoutRead:()=>null, SCW:{help:0,drive:0}, guardLine:()=>false,
  isUser:p=>p.user, isThreeSpot:(x,z,t)=>hyp(x-basketX(t),z)>=7.24
});

for (const team of [0,1]) {
  const atk=teams[team],def=teams[1-team],s=team?-1:1;
  const [h,cutter,wing]=atk;
  ball.holder=h;
  const place=(p,d,z,vx=0,vz=0)=>{
    p.pos={x:basketX(team)-s*d,z};
    p.vel={x:vx*s,z:vz};
    p.user=p.down=p.cutting=p.oop=false;
  };
  const steer=(p,vx=0,vz=0)=>{
    const goal={vx,vz,tx:1,tz:2};
    yieldLane(p,goal);
    return goal;
  };
  for(const side of [-1,1]){
    place(h,7,0,3.8);
    place(cutter,2,.3*side);
    place(wing,6,6*side);
    place(atk[3],7,-6*side);
    place(atk[4],2,-5*side);
    cutter.cutSide=side*.25;
    assert.equal(cutTarget(cutter).z,side*2.55);
    assert.equal(canCut(cutter),false);
    h.passTo=cutter;
    assert.equal(cutTarget(cutter).z,cutter.cutSide);
    h.passTo=null;
    cutter.keyT=1.4;
    const exit=driveOutlet(cutter,h);
    assert(exit.run && exit.z*side>2.7);
    h.passTo=cutter;
    assert.equal(driveOutlet(cutter,h),null);
    h.passTo=null;
    cutter.keyT=0;
    const drift=steer(cutter);
    assert(drift.vz*side>0 && drift.tx===null);
    assert.equal(steer(wing).vz,0);
    for(const flag of ['cutting','oop','user','down']){
      cutter[flag]=true;
      assert.equal(steer(cutter).tz,2);
      cutter[flag]=false;
    }
    S.screen[team]={screener:cutter,handler:h};
    assert.equal(steer(cutter).tz,2);
    S.screen[team]=null;
    S.trans={team};
    assert.equal(steer(cutter).tz,2);
    S.trans=null;
    place(wing,5,4*side,0,-3*side);
    place(cutter,5,1*side,0,3*side);
    const u=steer(cutter,0,3*side),v=steer(wing,0,-3*side);
    assert(u.vx*v.vx<0,'Head-on runners should use opposite shoulders');
    assert(hyp(u.vx,u.vz)<=3.501 && hyp(v.vx,v.vz)<=3.501);
  }
  // A wing running to the opposite corner must brake before crossing
  // a downhill drive, including when the driver is coming off the wing.
  for(const angle of [-.47,0,.47])for(const side of [-1,1]){
    const ux=s*Math.cos(angle),uz=Math.sin(angle),nx=-side*uz,nz=side*ux;
    place(h,7*Math.cos(angle),-7*uz,3.5*Math.cos(angle),3.5*uz);
    place(cutter,11,-6);
    place(atk[3],11,6);
    place(atk[4],12,0);
    place(wing,0,0);
    wing.pos={x:h.pos.x+4*ux+1.8*nx,z:h.pos.z+4*uz+1.8*nz};
    let min=Infinity;
    for(let frame=0;frame<30;frame++){
      const g=steer(wing,-5*nx,-5*nz);
      for(const k of ['x','z']){
        wing.vel[k]+=.18*(g['v'+k]-wing.vel[k]);
        wing.pos[k]+=wing.vel[k]/30;
        h.pos[k]+=h.vel[k]/30;
      }
      min=Math.min(min,(wing.pos.x-h.pos.x)*nx+(wing.pos.z-h.pos.z)*nz);
    }
    assert(min>=1.2,'Wing cut across driver at '+min.toFixed(2)+' m');
    h.passTo=wing;
    const receive=steer(wing,-5*nx,-5*nz);
    assert.equal(receive.tz,2);
    h.passTo=null;
  }
  // The primary defender is beaten. A second defender protects the rim
  // and another splits back toward the abandoned assignment.
  place(h,3.4,0,3);
  place(def[0],4.6,0);
  place(def[1],5,4);
  place(def[2],5,-5);
  place(def[3],2,.4);
  place(def[4],3,-3);
  const a=helpAssignment(h);
  assert.equal(a.helper,def[3]);
  assert.equal(a.man,atk[3]);
  assert(a.rot && a.rot!==a.helper && a.rot!==def[0]);
  if(team===1){
    // After two switches the big has the wing and the former primary
    // guards the screener. Neither can rotate to his original matchup.
    S.dmap=[1,0,3,2,4];
    const switched=helpAssignment(h);
    assert.equal(switched.helper,def[3]);
    assert.equal(switched.man,atk[2]);
    assert(switched.rot && switched.rot!==def[1] && switched.rot!==switched.helper);
    S.dmap=null;
  }
  a.helper.user=true;
  assert.notEqual(helpAssignment(h).helper,a.helper);
  S.defense[1-team]='zone';
  assert.equal(helpAssignment(h),null);
  S.defense[1-team]='man';
  place(h,8,0);
  assert.equal(helpAssignment(h),null);

  // Recover to the shooter after a stopped drive. A short hesitation
  // must not cancel the rotation or recruit a second helper.
  place(h,3.8,0,3);
  place(def[0],2.6,0);
  S.gameT=8;
  assert(helpWanted(h));
  place(h,3.6,0,0);
  S.gameT+=.07;
  assert(helpWanted(h));
  S.gameT+=.15;
  assert(!helpWanted(h),'Recovered primary should release help on a stop');
  assert(!S.helpNeed);
  place(h,3.6,0,3);
  assert(helpWanted(h));
  place(h,3.4,0,.1);
  place(def[0],4.1,0);
  S.gameT+=.22;
  assert(helpWanted(h),'Helper left before the primary recovered');
  def[0].down=true;
  assert(helpWanted(h));
  assert(S.helpNeed);
  place(h,2.2,0);
  place(def[0],1.5,0);
  assert(helpWanted(h));
  assert(S.helpNeed);

  // A slow back-down and a true shoulder past the primary are
  // different reads. A guard two metres to one side may be farther
  // from the rim without actually being behind the dribbler.
  for(const side of [-1,1]){
    S.helpH=null;
    h.post={t:.4};
    place(h,3.64,0,1.12);
    place(def[0],3.93,side*1.95);
    assert(!helpWanted(h),'Post footwork alone should not send a double');
    assert(!S.helpNeed);
    place(def[0],4.42,side*.43);
    assert(helpWanted(h),'A beaten primary still needs a rim protector');
    assert(S.helpNeed);
    place(h,3.5,0,.3);
    place(def[0],3.61,side*1.22);
    S.gameT+=.07;
    assert(helpWanted(h),'Allow a short hesitation');
    S.gameT+=.11;
    assert(!helpWanted(h),'Let the helper recover once the post settles');
    assert(!S.helpNeed);
    def[0].down=true;
    assert(helpWanted(h));
    assert(S.helpNeed);
    h.post=null;
    place(h,3.64,0,3.4);
    place(def[0],3.93,side*1.95);
    assert(helpWanted(h),'Commit to the same lane on a real drive');
    assert(S.helpNeed);
    place(h,3.1,0,-.22);
    place(def[0],.65,side*.04);
    S.gameT+=.27;
    assert(!helpWanted(h),'Do not stack two defenders in a recovered rim lane');
    assert(!S.helpNeed);
  }

  // Play back the midcourt crossing on either wing, before and after
  // crossing half court. The guard heads to the same matchup sooner.
  S.poss=team;
  S.trans={team};
  for(const side of [-1,1])for(const front of [false,true]){
    S.fc=front;
    const d=front?12.55:13.4;
    const q=def[2];
    for(const other of def)place(other,2,other.idx*2-4);
    place(h,d,-1.2*side,4.6);
    place(wing,d-7.3,5.5*side);
    place(q,d-1.9,-.6*side,4.5,.6*side);
    function route(p=q){
      const g={vx:4.8*s,vz:3.7*side,tx:wing.pos.x,tz:3.9*side};
      yieldLane(p,g);
      return g;
    }
    const turn=route();
    assert(turn.vz*side>4.15 && turn.vx*s>0);
    assert(Math.abs(hyp(turn.vx,turn.vz)-hyp(4.8,3.7))<1e-6);
    const unchanged=()=>assert.equal(route().tz,3.9*side);
    q.user=true;unchanged();q.user=false;
    S.screen[team]={screener:wing};unchanged();S.screen[team]=null;
    S.helpRot=[];S.helpRot[1-team]={helper:q};unchanged();
    S.helpRot[1-team]={rot:q};unchanged();S.helpRot=null;
    S.defense[1-team]='press';unchanged();S.defense[1-team]='man';
    place(def[0],d-1.9,-.6*side,4.5,.6*side);
    place(q,2,4);
    assert.equal(route(def[0]).tz,3.9*side);
  }
  S.fc=true;
  // After a loose-ball recovery the primary meets the dribbler. The
  // deepest defender sees a trailing assignment on the other side.
  const last=def[3], trailer=atk[3];
  for(const side of [-1,1]){
    for(const q of def)place(q,13,2*q.idx-4);
    place(h,12.4,side,4);
    place(last,6.1,-1.4*side);
    place(trailer,15,1.9*side);
    const spot=transitionSafety(last,h);
    assert(spot && spot.face===h && (spot.x-h.pos.x)*s>6);
    assert.equal(transitionSafety(def[0],h),null);
    const released=()=>assert.equal(transitionSafety(last,h),null);
    h.passTo=trailer;released();h.passTo=null;
    S.helpRot=[];S.helpRot[1-team]={helper:def[2]};released();S.helpRot=null;
    S.screen[team]={screener:trailer};released();S.screen[team]=null;
    S.defense[1-team]='zone';released();S.defense[1-team]='man';
    if(team===1){
      S.dmap=[3,1,2,0,4]; // A switch put the deepest player on the ball.
      released();
      S.dmap=null;
    }
    place(trailer,12.7,side);released();
    place(trailer,15,side);place(def[4],5,0);released();
    place(def[4],13,4);place(h,6.5,side);released();

    // A wing opening toward the corner has not yet reached three metres
    // of separation. Anticipate the run without increasing sprint speed.
    place(h,13,0,4);
    S.fc=false;
    place(wing,9,2.9*side,4,4*side);
    place(def[2],11,.3*side,4,.1*side);
    const run=()=>{
      const g={vx:5*s,vz:2*side,tx:wing.pos.x,tz:wing.pos.z};
      yieldLane(def[2],g);
      return g;
    };
    const g=run();
    assert(g.vz*side>3.6 && g.vx*s>0 && Math.abs(hyp(g.vx,g.vz)-Math.sqrt(29))<1e-6);
    wing.vel.z=-4*side;
    assert.equal(run().vz,2*side);
    S.fc=true;
  }
  S.trans=null;
  // Two sideline recoveries. Slow shuffles and a stale arrival flag both
  // used to leave an extra defender standing in front of the dribbler.
  for(const side of [-1,1]){
    for(const p of def)place(p,13,2*p.idx-4);
    const q=def[2];
    for(const [hx,hz,qx,qz,wx,wz] of [[9.1,7.1,8.4,4.9,7.1,3.6],[9.7,5.6,7.9,4.7,6,4.1]]){
      place(h,12.725-hx,side*hz);
      place(q,12.725-qx,side*qz);
      place(wing,12.725-wx,side*wz);
      const g=steer(q);
      assert(g.vx*s<0 && g.vz*side<0 && hyp(g.vx,g.vz)>2.5);
      assert(hyp(g.vx,g.vz)<=4.401);
      const stay=()=>assert.equal(hyp(steer(q).vx,steer(q).vz),0);
      S.lowMan={p:q};stay();S.lowMan=null;
      S.screen[team]={screener:wing};stay();S.screen[team]=null;
      S.helpRot=[];S.helpRot[1-team]={helper:q};stay();S.helpRot=null;
      h.passTo=wing;stay();h.passTo=null;
      q.user=true;stay();q.user=false;
    }
  }
}
console.log('Spacing and help rotations passed at both baskets');
