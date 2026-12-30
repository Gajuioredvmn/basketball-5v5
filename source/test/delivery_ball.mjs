import assert from 'node:assert/strict';
import {deliveryBall,HEAD} from '../src/link-pose.js';
import {G,BALL_R as R} from '../src/const.js';
assert.equal(HEAD,62);
// Slide the broadcast cadence against 20, 15 and 10 Hz transport
// packets as well as a short 33 ms interval. Test both directions.
let tests=0;
for(const Hz of [30,60,90,120,144,165,240]){
 const frame=1/Hz;
 for(const interval of [1/30,3/60,4/60,6/60])for(const step of [-1,1]){
   for(const phase of [0,.011,.033,.051,.122,.23,.5,.78,.98]){
     for(let h=0;h<23;h++){
       const speed=5.8,t0=(h/23)*frame,up=speed*.84;
       const sample=t=>{
         const k=t*(t<0?1:.88);
         const y=R+t*((t<0?-speed:up)-G*t*.5);
         return {bx:Math.round(1900*(10+step*k*6))/1900,
                 bz:Math.round(1900*(.2-k*1.4))/1900,by:Math.round(y*3000)/3000,
                 floorT:Math.round(t*300)};
       };
       let prev,hit=0,forward=false;
       const track={};
       for(let i=-Math.floor(Hz*.17);i<Hz*.215;i++){
         const t=i*frame+t0;
         const sa=(Math.floor(t/interval-phase)+phase)*interval;
         const a=sample(sa),b=sample(sa+interval),u=(t-sa)/interval;
         const lerp=k=>a[k]+(b[k]-a[k])*u;
         const p={x:lerp('bx'),y:lerp('by'),z:lerp('bz')};
         deliveryBall(a,b,u,p,R,G,frame,track);
         const expect=sample(t);
         assert(Number.isFinite(p.y) && p.y>=R-.001);
         assert(Math.hypot(p.x-expect.bx,p.z-expect.bz)<.002);
         if(p.y===R)hit++;
         if(prev){
           const rate=Hz*(p.y-prev.y);
           assert(Math.abs(rate)<7);
           if(!forward && rate>.18)forward=true;
           if(forward)assert(rate>=-.18);
           assert((p.x-prev.x)*step>0);
         }
         prev=p;
       }
       tests++;
       assert.equal(hit,1,[Hz,interval,step,phase,h].join('/'));
     }
   }
 }
}
console.log(tests,'delayed free throws at seven display rates');
