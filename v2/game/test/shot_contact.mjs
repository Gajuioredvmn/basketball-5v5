// A high normal speed alone need not produce a visible rebound. Count the
// frames and displacement between real contacts and the downward crossing.
import assert from 'node:assert/strict';
import {G,RIM_H,RIM_R,BASKET_X,BALL_R} from '../src/const.js';
import {SHOT_STEP as h,through,hoopImpact,newFlight,planShot,traceShot} from '../src/shot-flight.js';

let seed=94332;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/2**32);
function observe(from,v,s,hz){
  const p={...from},f=newFlight();
  let step=0,first=0,y0=0,rise=0,spread=0,inside=false;
  for(let frame=0;frame<3*hz;frame++){
    f.remainder+=1/hz;
    const n=Math.floor(f.remainder/h+1e-9);
    f.remainder-=n*h;
    for(let i=0;i<n;i++){
      step++;
      const prev=p.y;
      v.y-=G*h;p.x+=v.x*h;p.y+=v.y*h;p.z+=v.z*h;
      hoopImpact(p,v,s,f);
      if(f.rimSpeed && !first){first=step;y0=p.y}
      if(first){
        rise=Math.max(rise,p.y-y0);
        const x=p.x-s*BASKET_X;
        if(f.rimSpeed>.35)spread=Math.max(spread,Math.abs(f.firstX*p.z-f.firstZ*x));
        if(p.y<RIM_H+.16 && x*x+p.z*p.z<(RIM_R-BALL_R)**2)inside=true;
      }
      const made=through(p,v.y,prev,s);
      if(made || (p.y<RIM_H-.5 && v.y<0)){
        return {made,time:step*h,rims:f.rims,rise,inside,spread,delay:first?(step-first)*h:0};
      }
    }
  }
  assert.fail('unresolved shot at the contest timeout');
}

for(const d of [4.6,7.6,10.5,12]){
  let high=0,skip=0,diagonal=0,out=0;
  const visible=[];
  for(const offset of [null,0,-.7,.7,-1.4,1.4]){
    let count=0,clean=0;
    for(let i=0;i<120;i++){
      const s=i%2?1:-1,a=i%4<2?.24:-.24;
      const from={x:s*(BASKET_X-d*Math.cos(a)),z:d*Math.sin(a),y:2.1+.5*random()};
      // Rotate the missed attempt through both baskets and both flanks.
      const make=(i+Math.floor(i/4))%4!==0 || offset===0;
      const v=planShot(from,s,'jump',make,offset===null?null:{offset},random);
      assert(v);
      const f=traceShot(from,v,s);
      const view=observe(from,v,s,[30,60,120,144,240][i%5]);
      assert.equal(f.made,make);
      assert.equal(view.made,make);
      assert.equal(view.time,make?f.time:f.exit);
      assert.equal(view.rims,f.rims);
      assert(view.time<2.9);
      if(offset && f.rims)assert((s*Math.cos(a)*f.firstX-Math.sin(a)*f.firstZ)*offset>0);
      if(!make){
        if(view.inside && view.rims>1)out++;
        continue;
      }
      if(!f.rims && !f.boards)clean++;
      if(view.delay>=.1)count++;
      if(view.rise>.2)high++;
      if(view.delay>=.1 && view.rise<.1 && f.rims>1)skip++;
      if(view.spread>.045 && view.delay>=.1)diagonal++;
    }
    if(offset===0)assert(clean>80);
    else assert(count>=5,`no visible rim variation at ${d} m, offset ${offset}: ${count}`);
    visible.push(count);
  }
  assert(high>5 && skip>8 && diagonal>2 && out>2,JSON.stringify({d,high,skip,diagonal,out}));
  console.log(d,{visible,high,skip,diagonal,out});
}
