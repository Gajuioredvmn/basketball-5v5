import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MoDB} from '../src/mocap.js';
import {NB,wrap} from '../src/skel.js';

const file=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const db=new MoDB(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
const pose={L:new Float32Array(NB*4),h:new Float32Array(3)},root={};
let count=0;
for(const clip of db.clips)for(const mirror of [false,true]){
  const sign=mirror?-1:1;
  for(let i=clip.s;i<clip.e;i++){
    // Include the tail of each clip, including reversed defensive clips.
    const j=Math.min(i+1,clip.e-1), a=i*db.C,b=j*db.C,X=db.X;
    const t=(i%8)/8;
    db.sampleRoot(i+t,mirror,root);
    db.sample(i+t,mirror,pose);
    const start=X[a+71]/10000, end=X[b+71]/10000;
    assert.equal(root.rx,(X[a+69]*(1-t)+X[b+69]*t)/2000*sign);
    assert.equal(root.rz,(X[a+70]*(1-t)+X[b+70]*t)/2000);
    assert.equal(root.ry,(start+wrap(end-start)*t)*sign);
    assert.equal(root.rx,pose.rx);
    assert.equal(root.rz,pose.rz);
    assert.equal(root.ry,pose.ry);
    count++;
  }
}
console.log(count,'root samples matched, including mirrored and reversed clips');
