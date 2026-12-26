// Deterministic release-to-contact checks. Compare the live integrator at
// mixed frame rates with the analytic preflight, including both baskets.
import assert from 'node:assert/strict';
import {SHOT_STEP,through,planShot,traceShot,shotFinish,hoopImpact,newFlight,timing,meterRange} from '../src/shot-flight.js';
import {BASKET_X,RIM_H,G} from '../src/const.js';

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
