// Deterministic release-to-contact checks. Compare the live integrator at
// mixed frame rates with the analytic preflight, including both baskets.
import assert from 'node:assert/strict';
import {perchedBall,SHOT_STEP,through,planShot,curveScoop,traceShot,shotFinish,hoopImpact,newFlight,timing,meterRange} from '../src/shot-flight.js';
import {BASKET_X,RIM_H,G} from '../src/const.js';

// Recover a wedged ball only next to the glass or balanced at rest.
for(const s of [-1,1]){
  const v={x:0,y:0,z:0};
  assert.ok(perchedBall({x:s*12.986,y:3.175,z:.015},v));
  assert.ok(perchedBall({x:s*(BASKET_X-.2376),y:3.1775,z:0},v));
  assert.ok(!perchedBall({x:s*(BASKET_X-.2376),y:3.1775,z:0},{...v,x:.08}));
  assert.ok(!perchedBall({x:s*12.81,y:3.13,z:-.11},{x:-.05,y:-.10,z:.07}));
  assert.ok(!perchedBall({x:s*12.7,y:3.12,z:.13},v));
}
// The 18-inch rim dimension is the opening. Check both faces of the
// actual orange tube, from each side of the hoop.
// Sample through tube vertices so the 48-sided render mesh has no chord
// error. The ball should touch neither air nor the far side of the wire.
{
  let contacts=0,missed=0,falseHits=0;
  for(const side of [-1,1])for(let i=0;i<48;i++){
    const phi=i*Math.PI/24,x=Math.cos(phi),z=Math.sin(phi);
    for(const dir of [-1,1])for(const inSteel of [true,false]){
      const dist=.2376+dir*(.12+.0095+(inSteel?-.003:.003));
      const p={x:side*BASKET_X+x*dist,y:RIM_H,z:z*dist};
      const v={x:-dir*x,y:0,z:-dir*z},f=newFlight();
      hoopImpact(p,v,side,f);
      if(inSteel && !f.rims)missed++;
      if(!inSteel && f.rims)falseHits++;
      contacts++;
    }
  }
  console.log(contacts,'rim probes',missed,'missed',falseHits,'false positives');
  assert.equal(missed+falseHits,0);
}

let seed=7919;
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
function fly(from,velocity,s,hz){
  const p={...from},v={...velocity},f=newFlight(),h=SHOT_STEP;
  for(let i=0;i<3*hz;i++){
    f.remainder+=1/hz;
    const n=Math.floor(f.remainder/h+1e-9);
    f.remainder-=n*h;
    for(let j=0;j<n;j++){
      const prev=p.y;
      v.y-=G*h;p.x+=v.x*h;p.y+=v.y*h;p.z+=v.z*h;
      hoopImpact(p,v,s,f);
      if(through(p,v.y,prev,s))return {...f,made:true};
      if(p.y<RIM_H-.5 && v.y<0)return {...f,made:false};
    }
  }
  return {...f,made:false};
}
for(const win of [.028,.062,.075,.1]){
  const q={T:.43,R:.43*1.18,win};
  const [min,max]=meterRange(q);
  for(let i=0;i<=1000;i++){
    q.up=q.R*i/1000;const mark=timing(q);
    assert.equal(mark.grade==='perfect',mark.fill>=min && mark.fill<=max);
  }
}
const outcomes={};
let shots=0;
for(const s of [-1,1])for(const [kind,d] of [['jump',4],['jump',7.6],['ft',4.2],['hook',2],['layup',1.5],['floater',2.6]]){
  for(let i=0;i<160;i++){
    const a=kind==='ft'?0:(rnd()-.5)*2.5;
    const from={x:s*(BASKET_X-d*Math.cos(a)),y:2.05+rnd()*.56,z:d*Math.sin(a)};
    const off=[0,-1.4,1.4,-3,3,null,null,null][i%8];
    const mark=kind==='jump'||kind==='ft'?off===null?null:{offset:off}:null;
    const make=Math.abs(off)<2;
    const v=planShot(from,s,kind,make,mark,rnd);
    assert(v);
    const pred=traceShot(from,v,s);
    assert.equal(pred.made,make);
    for(const hz of [30,60,90,120,144,165,240]){
      const f=fly(from,v,s,hz);
      assert.equal(f.made,pred.made);
      assert.equal(shotFinish(f),shotFinish(pred));
      if(mark && off===0)assert.ok(f.made && !f.boards,'central release must not need the glass');
      if(mark && Math.abs(off)>1 && f.rims){
        const axis=s*Math.cos(a)*f.firstX-Math.sin(a)*f.firstZ;
        assert(axis*off>0);
      }
      shots++;
    }
    const style=make?shotFinish(pred):'miss';
    outcomes[style]=(outcomes[style]||0)+1;
  }
}
for(const k of ['clean','graze','bounce','rattle','bank','bank-rim','miss'])assert(outcomes[k]>0,k);
console.log(shots,'flights',outcomes);

// Hold the release and shot origin still. Actual contact varies with launch
// dispersion. Good timing should make clean shots more common, not mandatory.
for(const [kind,d] of [['jump',7.6],['jump',4.6],['ft',4.2]]){
  const from={x:BASKET_X-d,y:2.33,z:0};
  const counts=[];
  for(const offset of [0,-.72,.72]){
    seed=15946;
    const styles={};
    for(let i=0;i<200;i++){
      const mark={offset};
      const v=planShot(from,1,kind,true,mark,rnd);
      const f=traceShot(from,v,1);
      assert.ok(f.made && !f.boards);
      if(offset && f.rims)assert.ok(f.firstX*offset>0);
      const finish=shotFinish(f);
      styles[finish]=(styles[finish]||0)+1;
    }
    counts.push(styles.clean);
    if(!offset){
      assert.ok(styles.clean>140 && styles.clean<195 && styles.graze && styles.bounce);
      console.log(kind,d,styles);
    }
  }
  assert.ok(counts[0]>counts[1]+15 && counts[0]>counts[2]+15);
}

// The first ascent must get past the near lip even on an intended miss.
// Preserve the live tube response: an actually deflected ball can still
// hit the underside. The planner, not the collider, chooses a clear arc.
{
  const p={x:BASKET_X-.22,y:RIM_H-.125,z:0},v={x:0,y:3,z:0},f=newFlight();
  hoopImpact(p,v,1,f);
  assert.ok(f.upRim && f.rims===1 && v.y<0);
}
const close={};
let tested=0;
for(const s of [1,-1])for(const make of [true,false])for(const soft of [false,true]){
  for(let i=0;i<420;i++){
    const y=1.86+1.38*rnd(),a=(rnd()-.5)*4;
    const d=.396+.19*Math.max(0,RIM_H-y)+[0,.03,.06,.12,.35][i%5];
    const x=-Math.cos(a)*d,z=Math.sin(a)*d;
    if(x>.228)continue;
    const p={x:(BASKET_X+x)*s,y,z:z*s};
    const v=planShot(p,s,'layup',make,null,rnd,soft);
    assert.ok(v,JSON.stringify({s,p,make,soft}));
    const f=fly(p,v,s,[30,60,120,144,240][i%5]);
    assert.ok(!f.upRim && f.made===make,JSON.stringify({s,p,make,soft,v,f}));
    const finish=make?shotFinish(f):'miss';
    close[finish]=(close[finish]||0)+1;
    tested++;
  }
}
assert.ok(close.clean && close.bank && close.bounce && close.rattle && close.miss);
console.log('Close finishes',tested,close);

// The previous close-shot sweep excluded this whole side of the board.
// Reproduce a left-wing gather from the 60 Hz drill on both baskets,
// then move the pivot progressively farther behind the rim.
let sweeps=0;
for(const side of [-1,1])for(const s of [-1,1]){
  const bx=BASKET_X*s;
  const ordinary=[bx-.53*s,2.42,.29*side],untouched=ordinary.slice();
  assert.equal(curveScoop(ordinary,bx,1,0,side),0);
  assert.deepEqual(ordinary,untouched);
  for(let i=0;i<90;i++){
    const y=i===0?2.546:1.86+1.38*rnd();
    const r=.414+.18*Math.max(0,RIM_H-y)+rnd()*.1;
    const x=i===0?.347:.23+rnd()*(r-.23);
    const z=i===0?.366:Math.sqrt(r*r-x*x);
    const q=[bx+s*x,y,side*z];
    const hand=curveScoop(q,bx,1,0,side);
    assert.equal(hand,side);
    assert.ok(Math.abs(Math.hypot(x,z)-Math.hypot(q[0]-bx,q[2]))<1e-6);
    const p={x:q[0],y:q[1],z:q[2]};
    for(const make of [true,false]){
      const v=planShot(p,s,'layup',make,null,rnd,i%2===0);
      assert.ok(v,JSON.stringify({p,make}));
      const f=fly(p,v,s,[30,60,120,144,240][i%5]);
      assert.ok(!f.upRim && f.made===make,JSON.stringify({p,v,f}));
      sweeps++;
    }
  }
}
console.log('Baseline scoops',sweeps);

// H6 and J6, 30 Hz, a two-foot finish from behind the hoop. Some
// release points are closer to the front lip than the usual sweep.
for(const s of [-1,1])for(const side of [-1,1]){
  for(const [x,y,z] of [[-.385,2.628,.153],[-.329,2.590,.258],
                        [-.332,2.600,.259],[-.388,2.638,.153]]){
    const p={x:(BASKET_X+x)*s,y,z:z*side};
    for(const make of [true,false])for(const soft of [true,false]){
      for(const hz of [30,60,120,144,240]){
        const v=planShot(p,s,'layup',make,null,rnd,soft);
        assert.ok(v,JSON.stringify({p,make,soft,hz}));
        const f=fly(p,v,s,hz);
        assert.ok(!f.upRim && f.made===make,JSON.stringify({p,v,f}));
      }
    }
  }
}
