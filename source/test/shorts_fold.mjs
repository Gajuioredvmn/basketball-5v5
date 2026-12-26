// Taipei 23 at frames 411–413 in the 5v5 surface audit. The two inner folds
// touch the thighs at different angles. Keep the exact displayed pose
// independent of the order in which substitute models finish loading.
// Fixture layout (little endian): 841 float32 values in solve() frame
// order, then three int16 fabric displacements per clothing vertex.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {courtRig} from '../tools/athletes/packed-surfaces.mjs';
import {Fabric} from '../src/fabric.js';
import {resolve} from '../src/seams.js';

const {attrs,index,rig}=await courtRig('p7');
const n=attrs.position.count=attrs.position.array.length/3;
const cloth=new Fabric(attrs,index,rig.jp.flat(),rig.H);
const c={geo0:{attributes:attrs,index:{array:index,count:index.length}},
  jp:new Float32Array(rig.jp.flat()),build:rig,H:rig.H};
const steps=[];
for(const number of [411,412,413]){
  const suffix=number===413?'':'-'+number;
  const raw=readFileSync(new URL('./fixtures/shorts-p7'+suffix+'.bin',import.meta.url));
  assert.equal(raw.byteLength,841*4+6*cloth.count);
  const frame=new Float32Array(raw.buffer,raw.byteOffset,841);
  const offsets=new Int16Array(raw.buffer,raw.byteOffset+841*4,3*cloth.count);
  const body={c,cloth,sk:{data:frame},mat:{userData:{u:{
    uSway:{value:new Vector3().fromArray(frame,832)},
    uHem:{value:{z:frame[835],w:frame[836]}}
  }}},clothAttr:{array:new Int16Array(n*3)},contactAttr:{array:new Int16Array(n*3)},
    uploadFabric(){assert.fail('The original cloth offsets should clear without damping')}};
  body.clothAttr.array.set(offsets,cloth.first*3);
  resolve(body,new Vector3().fromArray(frame,837));
  assert.ok(body.contact.active>=0,'unresolved leg contacts at frame '+number);
  assert.deepEqual(body.clothAttr.array.subarray(cloth.first*3),offsets);
  steps.push(body.contact.active);
}
console.log('Taipei 23 cleared the folds in frames 411–413 without damping',steps);
