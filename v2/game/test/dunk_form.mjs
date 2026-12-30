// Read the approach made by a player before the gather is chosen.
import assert from 'node:assert/strict';
import {dunkForm} from '../src/dunk-motion.js';

const forms=new Set();
for(const side of [-1,1]){
  function drive(angle,dist,speed,overrides={}){
    const c={lane:side*Math.sin(angle*Math.PI/180),hand:side>0?1:0,
      across:0,spin:false,lift:3.43,dist,speed,...overrides};
    return (space=5,help=null,room=dist,energy=.95,last=null)=>{
      const name=dunkForm(c,space,help,room,energy,last);
      forms.add(name);
      return name;
    };
  }
  // Distance limits and stamina curb showy finishes even with a clear lane.
  assert.equal(drive(0,2.35,4.6)(),'power');
  assert.equal(drive(0,4.5,3.8)(),'reach');
  assert.equal(drive(0,4.6,5.1)(),'tom');
  assert.equal(drive(0,4.07,5.1)(),'twoTom');
  assert.equal(drive(45,4.29,5.1)(),'sideTom');
  assert.equal(drive(78,4.8,5.1)(),'backOne');
  assert.equal(drive(76,3.86,4.9)(),'backTwo');
  const diagonal=drive(25,4.4,5.4);
  assert.equal(diagonal(),'windmill');
  assert.notEqual(diagonal(4,null,4,.31),'windmill');
  assert.notEqual(diagonal(4,null,4,.9,'windmill'),'windmill');
  assert.notEqual(drive(25,4.4,5.4,{lift:3.2})(),'windmill');
  assert.equal(diagonal(1.31,{}),'clutch');
  assert.equal(diagonal(.68,{}),'power');
  assert.equal(drive(77,4.8,5.1)(1.6,{}),'backTwo');
  const turn=drive(0,4.6,5.3,{spin:true});
  assert.equal(turn(),'spin');
  assert.notEqual(turn(5,null,4,.9,'spin'),'spin');
  assert.equal(turn(4,null,1.68),'power');
}
assert.equal(forms.size,10);
console.log('Both wings, help defender, approach, stamina, available reach and recent move',forms);
