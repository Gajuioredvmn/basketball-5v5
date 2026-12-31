import assert from 'node:assert/strict';
import {kitGap} from '../src/court-contact.js';
import {qaxis,qrot} from '../src/skel.js';
import {clearCuffs,settleCuffs} from "../src/body-motion.js";

// Put a hand on the outside of one thigh. The palm clears the leg itself,
// but the hanging panel sweeps across it during the stride.
function actor(k, x, act) {
  const P=new Float64Array(44*3);
  for(let j=0;j<P.length;j+=3)P[j]=x;
  return {k,an:{act},body:{P}};
}

let checks=0;
for(const hand of [9,13])for(const hip of [14,18]){
  for(const [ka,kb] of [[1,1],[1.8/2.14,2.1/2.14],[2.13/2.14,1.85/2.14]]){
    for(const [act,width] of [[null,.042],[{handleMove:true},.052],[{gw:1},.062]]){
      const a=actor(ka,2,act),b=actor(kb,-2,act),out={};
      const contact=.069*ka+.17*kb+width*Math.max(ka,kb);
      b.body.P.set([0,.22,0,0,-.22,0],hip*3);
      for(const offset of [-.011,.003]){
        for(const i of [hand,hand===9?29:39])a.body.P[i*3]=contact+offset;
        for(const reverse of [false,true]){
          const gap=reverse?kitGap(b,a,out,-1,0):kitGap(a,b,out,1,0);
          assert.ok(Math.abs(gap-Math.max(0,-offset))<1e-8);
          if(gap)assert.ok((reverse?-1:1)*out.x>.99);
          checks++;
        }
      }
    }
  }
}
console.log('Passed',checks,'low-hand contacts and clearances');

// Taipei 20 after contact in the short approach of crowd_contact.py.
// Keep both endpoints fixed to isolate the final knee swivel.
for(const k of [.84,.91,1]){
  const P=new Float64Array(44*3),D=new Float64Array(44*4);
  P.set([-.213,.958,.151, -.125,.516,.150, -.015,.206,.426, -.018,.045,.364,
         -.006,.955,.160, -.067,.511,.109, -.129,.245,.459, -.139,.099,.355]
         .map(v=>v*k/.91),42);
  for(let j=0;j<44;j++)D[4*j+3]=1;
  const pose=P.slice();
  const dist=(p,i,j)=>Math.hypot(p[i]-p[j],p[i+1]-p[j+1],p[i+2]-p[j+2]);
  clearCuffs({P,D,c:{H:2.14*k,jp:pose}},[{lock:true},{lock:true}],1/60);
  assert.ok(dist(P,45,57)>.134*k);
  for(const i of [42,54]){
    assert.deepEqual(P.slice(i,i+3),pose.slice(i,i+3));
    assert.deepEqual(P.slice(i+6,i+12),pose.slice(i+6,i+12));
    for(const j of [i,i+3])assert.ok(Math.abs(dist(P,j,j+3)-dist(pose,j,j+3))<1e-7);
  }
}
console.log('Knee clearance preserved thigh and shin lengths, hips and soles');

// A planted foot is re-solved in braceLeg *after* clearCuffs, once for
// every closing defender. Reproduce the resulting knee positions from
// crowd_contact.py at 30 Hz. Neither toe nor ankle may move in this pass.
const contactCases=[
  [[-3,-122,100],[-271,-510,132],[44,-814,240],[56,-104,-108],[-158,-516,-19],[20,-893,185]],
  [[28,-105,115],[-172,-503,-45],[-114,-893,-263],[-13,-126,-99],[-192,-548,-218],[217,-720,-359]]
];
for(const k of [.84,.92,1])for(const [loaded,row] of contactCases.entries()){
  for(const mirror of [false,true])for(const yaw of [-29.99,0,29.99]){
    const feet=[],P=new Float64Array(3*44),D=new Float64Array(4*44),off=new Float64Array(P.length);
    const mm=v=>v*k/1000,sg=mirror?-1:1;
    for(let j=0;j<44;j++)D[j*4+3]=1;
    for(let s=0;s<2;s++){
      const hip=14+s*4,l=3*hip,h=s^Number(mirror),foot=4*(hip+2);
      for(let i=0;i<3;i++){
        const [x,y,z]=row[h*3+i];
        P.set([sg*mm(x),k+mm(y),mm(z)],l+i*3);
      }
      qaxis(D,foot,0,1,0,sg*yaw*Math.PI/180);
      D.set(D.slice(foot,foot+4),foot+4);
      off.set([0,mm(-65),mm(141)],l+9);
      qrot(P,l+9,D,foot,...off.slice(l+9,l+12));
      for(let i=0;i<3;i++)P[l+9+i]+=P[l+6+i];
      feet.push({lock:h!==loaded,motion:{ankle:new Float64Array([0,0,0,1,1])}});
    }
    const pose=P.slice(),rot=D.slice();
    let baked=0;
    const anim={braced:true,feet,b:{P,D,c:{off,H:2.14*k},skin(){baked++}}};
    const length=(p,i,j)=>Math.hypot(p[i]-p[j],p[i+1]-p[j+1],p[i+2]-p[j+2]);
    settleCuffs(anim);
    assert.equal(anim.braced,false);
    assert.equal(baked,1);
    assert.ok(length(P,45,57)>length(pose,45,57)+.005*k);
    for(let h=0;h<2;h++){
      const i=42+12*h;
      assert.deepEqual(P.slice(i,i+3),pose.slice(i,i+3));
      for(const j of [i,i+3])assert.ok(Math.abs(length(P,j,j+3)-length(pose,j,j+3))<1e-7);
      if(!feet[h].lock)continue;
      assert.deepEqual(P.slice(i+6,i+12),pose.slice(i+6,i+12));
      assert.deepEqual(D.slice(64+h*16,72+h*16),rot.slice(64+h*16,72+h*16));
    }
  }
}
console.log('Post-contact knee clearance kept both planted foot joints fixed.');
