// A tall and a broad player do not have interchangeable contact shapes.
// Recover the pattern from every packed kit, then isolate a single
// opposing hand on either side to check the true boundary in metres.
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {fitUniform,contactRadii} from '../src/shape.js';
import {kitGap} from '../src/court-contact.js';
import {LEG} from '../src/skel.js';
import {courtFit,fitCourtBuffer,followBinding} from '../src/court-fit.js';

const teams=readdirSync(new URL('../../assets/',import.meta.url))
  .filter(f=>/^pro_[ckqphjny](?:[1-9]|10)\.bin$/.test(f))
  .map(f=>f.slice(4,-4)).concat('k2');
assert(teams.length>=60);
function figure(k,x,contact){
  const P=new Float64Array(44*3);
  for(let i=0;i<P.length;i+=3)P[i]=x;
  return {k,body:{P},an:{},S:{contact}};
}
let checked=0;
const widths=new Set();
for(const name of teams){
  const {attrs,rig}=await courtRig(name);
  const k=(Math.hypot(...rig.off[15])+Math.hypot(...rig.off[16]))/LEG;
  const profile=fitUniform(new Float32Array(20),attrs,rig.jp.flat(),rig.H,k);
  for(const bone of [0,1,2,3,14,18]){
    const r=profile[bone]/k;
    assert.ok(.102<r&&r<.265,name+' garment zone '+bone+' '+r);
  }
  widths.add(Math.round(1000*profile[14]/k));
  for(const hip of [14,18])for(const hand of [9,13]){
    const ka=.97,a=figure(ka,2),b=figure(k,-2,profile),out={};
    b.body.P.set([0,.24,0,0,-.24,0],3*hip);
    const radius=.069*ka+profile[hip]+.042*Math.max(ka,k);
    for(const d of [-.009,.003])for(const reverse of [false,true]){
      a.body.P[3*hand]=a.body.P[3*(hand===9?29:39)]=radius+d;
      const gap=reverse?kitGap(b,a,out,-1,0):kitGap(a,b,out,1,0);
      assert.ok(Math.abs(gap-Math.max(0,-d))<1e-7,name+' '+hip+' '+hand+' '+gap);
      checked++;
    }
  }
}
assert.ok(widths.size>3,'lost the difference between loose and fitted cuffs');
for(const k of [.91,1.16]){
  const parts=[];
  for(const [i,b,r] of [[0,0,.201],[1,1,.19],[2,2,.186],[3,3,.143],
      [5,5,.127],[6,14,.142],[7,15,.089],[10,18,.137],[11,19,.085],
      [14,7,.066],[15,8,.052],[16,11,.074],[17,12,.056]]){
    parts[i]={b,r:new Float32Array(84).fill(r*k)};
  }
  // A loose upper fold must not bloat the entire thigh.
  parts[6].r[1]=.219*k;
  const c=contactRadii(parts,k);
  assert(c[14]>c[18] && c[14]<.17*k);
  assert(c[15]>c[19] && c[7]<c[11] && c[8]<c[12]);
  assert(Math.abs(c[0]/k-.215)<1e-6);
  assert.equal(c[9],0);
  assert.equal(c[13],0);
}
console.log(teams.length,'different uniforms,',checked,'hand/cuff thresholds');

// A defender moving into one side of the shirt takes up slack only
// there. This also checks that the shader offsets revert when he leaves,
// without changing body positions, cuffs or the opposite side.
const checkKit=await courtRig('h10');
const {attrs,rig,lowDetail}=checkKit;
const p=attrs.position.array;
const first=attrs.aCl.array.findIndex((x,i)=>i%4===0&&x===192)/4;
const used=new Uint8Array(p.length/3-first);
for(const i of lowDetail())if(i>=first)used[i-first]=1;
const k=rig.H/2.14;
const panel=courtFit({p,first,count:used.length,k},used);
const M=new Float32Array(16*22),P=new Float32Array(rig.jp.flat());
for(let j=0;j<22;j++)M.set([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1],16*j);
const contact=fitUniform(new Float32Array(20),attrs,P,rig.H,rig.H/1.815);
const body={P,sk:{data:M},c:{shape:{contact},k:rig.H/1.815}};
const peer=figure(1,3),rest=P.slice();
const evaluate=coarse=>{
  const out=new Int16Array(p.length);
  fitCourtBuffer(panel,coarse,M,.23,.48,out,body,[peer]);
  return out;
};
for(const coarse of [true,false])for(const sign of [1,-1]){
  const plain=evaluate(coarse);
  peer.body.P.set([sign*(contact[0]-.015),P[4],P[5]],24);
  const pressed=evaluate(coarse);
  let points=0;
  for(let i=0;i<p.length;i+=3){
    const d=pressed[i]-plain[i];
    if(!d)continue;
    assert(p[i+1]>1.14*k && sign*p[i]>0 && sign*d<0);
    assert(Math.abs(d)<.009*k*32767);
    points++;
  }
  assert(points>0);
  peer.body.P[24]=3;
  assert.deepEqual(evaluate(coarse),plain);
  assert.deepEqual(P,rest);
}

// When the chin turns over a raised shoulder, the top binding can
// yield a few mm. Relaxing either the head or the shoulder releases
// that compression. Never sink the opposite strap or move the mesh.
for(const coarse of [true,false])for(const side of [-1,1]){
  const model={...body,P:rest.slice(),cloth:{k}};
  const sh=side>0?21:33;
  const trial=(up,yaw)=>{
    const m=M.slice();
    m[88]=Math.sin(yaw);m[90]=Math.cos(yaw);
    m[80]=m[90];m[82]=-m[88];
    model.P[sh+1]=model.P[sh-2]+up*k;
    const out=new Int16Array(p.length);
    fitCourtBuffer(panel,coarse,m,0,0,out,model);
    return out;
  };
  assert.deepEqual(trial(0,side*.69),trial(0,0));
  const still=trial(.081,0),raised=trial(.081,side*.69);
  let give=0;
  for(let i=0;i<p.length;i++)if(raised[i]!==still[i]){
    assert.ok(i%3===1 && side*p[i-1]>0 && p[i]>1.735*k);
    const mm=(still[i]-raised[i])*1e3/(32767*k);
    assert.ok(mm>0 && mm<4.7);
    give=Math.max(give,mm);
  }
  assert.ok(give>3);
  // At the recovery of a side block the jaw can reach the collar
  // before peak shrug. The far seam must not react to that turn.
  const near=trial(.054,side*1.13),straight=trial(.054,0);
  let rolled=0;
  for(let i=0;i<p.length;i++)if(near[i]!==straight[i]){
    assert.ok(i%3===1 && side*p[i-1]>0);
    rolled=Math.max(rolled,(straight[i]-near[i])*1000/(32767*k));
  }
  assert(rolled>.6 && rolled<1.4);
  assert.deepEqual(trial(.081,0),still);
}

// Compare a high reach across a shooter with the same reach below
// the shoulder. Both are taken from the block recovery, in chest space.
// At the peak the binding has to roll under the bulge of the deltoid,
// without pulling the opposite armhole or snapping on release.
for(const scale of [.87,1,1.06])for(const h of [1,-1]){
  const a=Math.round(.016*32767*scale);
  const band=Int32Array.of(1,0,0,0,a,0,-2,0,0,0,-a,0);
  const fit={band,courtBand:12,data:[],court:0,back:[],courtBack:0};
  const P=new Float32Array(3*22),i=h>0?21:33,o=h>0?3:6;
  const model={P,c:{k:scale},sk:{data:M},cloth:{k:scale}};
  P[i+1]=.062*scale;
  const sample=(height,coarse)=>{
    P.set([-.164*h*scale,(.062+height)*scale,.278*scale],i+3);
    const out=new Int16Array(9);
    fitCourtBuffer(fit,coarse,M,0,0,out,model);
    for(let d=0;d<3;d++)assert.equal(out[9-o+d],0);
    return Array.from(out.slice(o,o+3),x=>x/(scale*32767));
  };
  for(const coarse of [true,false]){
    const low=sample(-.084,coarse);
    let prev=low;
    for(let n=-8;n<=8;n++){
      const now=sample(.01*n,coarse);
      assert(Math.hypot(...now.map((v,i)=>v-prev[i]))<.003);
      prev=now;
    }
    assert((low[0]-prev[0])*h>.010 && (low[0]-prev[0])*h<.016);
    assert(low[1]-prev[1]>.004 && low[2]-prev[2]>.003);
    assert.deepEqual(sample(-.084,coarse),low);
  }
}

// A low clavicle and a reaching elbow can still sweep the shoulder
// through the outside edge. Use a measured forward reach, both arms
// and body sizes, and check the inner collar stays at rest throughout.
for(const scale of [.87,1,1.06])for(const side of [1,-1]){
  const rim=Math.round(.016*32767*scale)*side,collar=Math.ceil(.007*32767*scale);
  const band=Int32Array.of(side,0,0,0,rim,0,2*side,0,0,0,rim,collar);
  const fit={band,courtBand:12,data:[],court:0,back:[],courtBack:0,sideSeam:[],courtSeam:0};
  const P=new Float32Array(3*22),joint=side>0?21:33;
  const model={P,c:{k:scale},sk:{data:M},cloth:{k:scale}};
  let inner;
  const reach=(across,coarse,lift=.002,height=.045)=>{
    P[joint+1]=lift*scale;
    P.set([-side*across*scale,(lift+height)*scale,.324*scale],joint+3);
    const out=new Int16Array(9);
    fitCourtBuffer(fit,coarse,M,0,0,out,model);
    // The whole collar rises on a shrug. Only the binding should
    // move further when the same elbow sweeps across the body.
    if(!across)inner=Array.from(out.slice(6));
    if(lift===.002)assert.deepEqual(inner,[0,0,0]);
    assert.deepEqual(Array.from(out.slice(6)),inner);
    return [-side*out[3],-out[4],-out[5]].map(v=>v/(32767*scale));
  };
  for(const coarse of [false,true]){
    const neutral=reach(0,coarse);
    let previous=neutral;
    for(let i=1;i<=54;i++){
      const frame=reach(i/1000,coarse);
      assert(Math.hypot(...frame.map((v,j)=>v-previous[j]))<.0011);
      previous=frame;
    }
    assert(previous[0]>.017 && previous[0]<.022);
    assert(previous[1]>.007 && previous[2]>.006);
    assert.deepEqual(reach(0,coarse),neutral);
    // A 60 Hz chase exposed the inner chest with both the shoulder
    // and elbow up. Compare the same reach as the elbow rises.
    const shift=height=>{
      const up=reach(0,coarse,.051,height);
      return reach(.026,coarse,.051,height)[0]-up[0];
    };
    let prev=shift(-.044);
    assert(prev>.008 && prev<.011);
    for(let mm=-43;mm<=54;mm++){
      const curr=shift(mm/1000);
      assert(curr<=prev+.00007 && prev-curr<.00028);
      prev=curr;
    }
    assert(prev>.002 && prev<.005);
  }
}

// A turned head inclines toward the far shoulder at takeoff.
// Let the back lip slide out only on the loaded side, with no
// movement of the front of the collar or a level head.
for(const scale of [.87,1,1.06])for(const side of [1,-1]){
  const m=M.slice(),P=new Float32Array(66),i=side>0?21:33;
  const strip=Int16Array.of(side,0,170,2*side,140,0,-3*side,0,170);
  const fit={data:[],court:0,back:[],courtBack:0,collar:strip,courtTop:strip.length,
    band:[],courtBand:0,sideSeam:[],courtSeam:0};
  const model={P,c:{k:scale},sk:{data:m},cloth:{k:scale}};
  m[88]=-.52*side;
  P[i+1]=.047*scale;
  for(const coarse of [false,true]){
    const out=new Int16Array(12);
    m[84]=0;
    fitCourtBuffer(fit,coarse,m,0,0,out,model);
    assert(!out.some(Boolean));
    m[84]=.116*side;
    fitCourtBuffer(fit,coarse,m,0,0,out,model);
    assert(out[3]*side>160 && out[4]<-160 && !out.slice(5).some(Boolean));
  }
}

// Both cuffs can meet a calf between two spring updates. Reusing the
// rendered correction as the next input makes the shorts creep outwards
// on fast displays. Repeating a preview must leave the same vertex data.
for(const scale of [.88,1.04,1.12]){
  const point=new Float32Array(9);
  const bones=new Float32Array(3*22);
  const fit={data:[],court:0,back:[],courtBack:0,legs:Float32Array.of(.09,.084,.09,.084).map(x=>x*scale),
    hems:Int16Array.of(1,-2),courtHem:2};
  const cloth={k:scale,fit,p:point,bones,first:1,j:new Uint8Array(12),
    w:new Uint8Array(12),sw:new Uint8Array(12)};
  for(const [n,h,dir] of [[1,42,1],[2,54,-1]]){
    cloth.w[n*4]=255;
    point.set([.135*dir*scale,.624*scale,.081*scale],3*n);
    for(let j=0;j<3;j++)bones.set([.135*dir*scale,(1-.45*j)*scale,0],h+3*j);
  }
  cloth.pose=point.slice(3);
  const out=new Int16Array(9),zero={x:0,y:0,z:0,w:0};
  let uploads=0;
  const model={P:bones.slice(),c:{k:scale},sk:{data:M},cloth,clothAttr:{array:out},uploadFabric(){uploads++},
    mat:{userData:{u:{uSway:{value:zero},uHem:{value:zero}}}}};
  fitCourtBuffer(fit,true,M,0,0,out,model);
  const solved=fit.solved.slice();
  assert(out[5]>0 && out[5]===out[8]);
  assert(solved[2]>0 && solved[2]<out[5]/4 && solved[2]===solved[5]);
  const snapshot=z=>{
    model.P[47]=z*scale;
    model.P[59]=-z*scale;
    followBinding(model);
    assert.deepEqual(fit.solved,solved);
    return out.slice();
  };
  const bent=snapshot(.026);
  assert(uploads===1 && bent[5]>bent[8]);
  for(let i=0;i<5;i++)assert.deepEqual(snapshot(.026),bent);
  assert.equal(uploads,1);
  const mirrored=snapshot(-.026);
  assert.equal(mirrored[5],bent[8]);
  assert.equal(mirrored[8],bent[5]);
  assert.deepEqual(snapshot(.026),bent);
  // A stale hip during the penultimate stride must give the lining
  // room along the loaded leg, without changing the opposite cuff or
  // feeding the draw back into the next spring step.
  const keep=bones[44];
  bones[44]+=.40*scale;
  const turn=snapshot(.026);
  assert.deepEqual(turn.slice(6),bent.slice(6));
  assert.deepEqual(fit.solved,solved);
  assert(turn[5]>bent[5] && turn[5]-bent[5]<=.007*scale*32767);
  assert.deepEqual(snapshot(.026),turn);
  bones[44]=keep;
  assert.deepEqual(snapshot(.026),bent);
}

// A deflection comes down across the chest between cloth solves.
// The near-level upper arm moves about 11 cm relative to the ribs.
// Move just that binding, leave the opposite sleeve and cuffs at rest,
// and recover the exact last solution regardless of preview count.
for(const scale of [.86,1,1.06])for(const h of [1,-1]){
  const a=Math.round(.016*32767*scale);
  const band=Int32Array.of(1,0,0,0,a,0,-2,0,0,0,-a,0);
  const fit={band,courtBand:12,data:[],court:0,back:[],courtBack:0,
    legs:new Float32Array(4),courtHem:1,solved:new Int16Array(3),hems:[3]};
  const P=new Float32Array(66),i=h>0?21:33,o=h>0?3:6;
  P[i+1]=.063*scale;
  P.set([.03*h*scale,.050*scale,.326*scale],i+3);
  const cloth={k:scale,bones:P.slice(),fit},out=new Int16Array(12);
  let uploads=0;
  const model={P,c:{k:scale},sk:{data:M},cloth,clothAttr:{array:out},uploadFabric(){uploads++}};
  fitCourtBuffer(fit,true,M,0,0,out,model);
  const base=out.slice();
  P.set([-.077*h*scale,.060*scale,.319*scale],i+3);
  followBinding(model);
  const shift=h*(base[o]-out[o])/(32767*scale);
  assert(shift>.008 && shift<.021);
  assert.deepEqual(out.slice(9-o,12-o),base.slice(9-o,12-o));
  assert.deepEqual(out.slice(9),base.slice(9));
  const moved=out.slice();
  for(let j=0;j<5;j++)followBinding(model);
  assert.equal(uploads,1);
  assert.deepEqual(out,moved);
  P.set(cloth.bones);
  followBinding(model);
  assert.equal(uploads,2);
  assert.deepEqual(out,base);
  assert.deepEqual(cloth.bones,P);
}

// A single calf sweeps the back of its own shorts between cloth
// samples. The knees remain well separated throughout a long stride.
for(const scale of [.84,1,1.08])for(const side of [0,1]){
  const point=new Float32Array(9),bones=new Float32Array(66);
  const fit={legs:Float32Array.of(.090,.087,.090,.087).map(n=>n*scale),
    hems:Int16Array.of(1,-2),courtHem:2,solved:new Int16Array(6)};
  const cloth={k:scale,fit,p:point,bones,first:1,j:new Uint8Array(12),
    w:new Uint8Array(12),sw:new Uint8Array(12)};
  for(let h=0;h<2;h++){
    const x=(h?-.30:.30)*scale;
    for(let b=0;b<3;b++)bones.set([x,(1-.444*b)*scale,0],42+h*12+b*3);
    point.set([x,.44*scale,-.122*scale],(1+h)*3);
    cloth.w[(h+1)*4]=255;
  }
  const out=new Int16Array(9),zero={x:0,y:0,z:0,w:0};
  let uploads=0;
  const P=bones.slice();
  const model={P,sk:{data:M},cloth,clothAttr:{array:out},uploadFabric(){uploads++},
    mat:{userData:{u:{uSway:{value:zero},uHem:{value:zero}}}}};
  followBinding(model);
  assert.equal(uploads,0);
  P[49+side*12]=.156*scale;
  P[50+side*12]=-.185*scale;
  followBinding(model);
  assert.equal(uploads,1);
  assert(out[5+3*side]<-300);
  assert.equal(out[8-3*side],0);
  followBinding(model);
  assert.equal(uploads,1);
  P.set(bones);followBinding(model);
  assert.equal(uploads,2);
  assert(out.every(n=>!n));
  assert(fit.solved.every(n=>!n));
}
