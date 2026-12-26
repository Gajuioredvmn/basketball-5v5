// The best candidate, including the first eligible candidate in a tie,
// must match exhaustive search. Check the skip callback order as well.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MoDB,FEAT} from '../src/mocap.js';
import {buildSets} from '../src/animator.js';

const file=readFileSync(new URL('../../assets/mo.bin',import.meta.url));
const db=new MoDB(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
const sets=buildSets(db);
const groups=[...Object.values(sets),...Object.values(sets.mv).flat()].filter(g=>g?.n);
let seed=612;
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
let cases=0,frames=0;
function check(S,q,best,rule){
  const expected=[],seen=[];
  let k=-1,limit=best;
  for(let i=0;i<S.n;i++){
    const score=db.cost(S,q,i);
    if(score>=limit)continue;
    if(rule){
      expected.push(S.id[i]);
      if(rule(S.id[i]))continue;
    }
    limit=score;k=i;
  }
  const skip=rule?id=>{seen.push(id);return rule(id)}:null;
  assert.deepEqual(db.search(S,q,best,skip),[k,limit]);
  assert.deepEqual(seen,expected);
  frames+=S.n;cases++;
}
assert.equal(FEAT,31);
for(const S of groups){
  for(let i=0;i<16;i++){
    const at=(i===0?S.n-1:Math.floor(rand()*S.n))*FEAT;
    const q=S.F.slice(at,at+FEAT);
    if(i>1)for(let j=0;j<FEAT;j++)q[j]+=(rand()-.5)*1.8;
    check(S,q,i===1?0:i%3?1e9:3.2,i%2?id=>(id%7)<3:null);
  }
}
const f=db.clips.find(c=>c.l>20).s;
const ties=db.makeSet(Array.from({length:19},()=>[f,false]),[1,1,1,1,1,1,1,1]);
check(ties,ties.F.slice(0,FEAT),1,null);
check(ties,ties.F.slice(0,FEAT),1,()=>true);
console.log('Matched',cases,'motion searches against',frames,'candidate frames in',groups.length,'sets');
