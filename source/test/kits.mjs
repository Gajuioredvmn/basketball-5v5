// 兩隊球衣一定分得出來：任何兩種顏色對上，不是差很多，就是一深一淺；看台觀眾兩面都要畫（只畫正面會少一半的人）
import assert from 'node:assert';
import fs from 'node:fs';
import {PALETTE} from '../src/const.js';
import {kitOf, kitGap} from '../src/kit.js';
const lum=c=>[1,3,5].reduce((s,i,k)=>s+parseInt(c.slice(i,i+2),16)*[.3,.59,.11][k],0);
for(let a=0;a<PALETTE.length;a++)for(let b=0;b<PALETTE.length;b++){
  if(a===b)continue;
  const A=kitOf([a,b],0),B=kitOf([a,b],1);
  assert.equal(A.color,PALETTE[a].color,'主隊穿自己選的顏色');
  assert(kitGap(a,b)>=215 || Math.abs(lum(A.color)-lum(B.color))>55,PALETTE[a].name+'/'+PALETTE[b].name);
  if(B.light)assert(B.num===PALETTE[b].color && B.trim===PALETTE[b].color);
}
const stage=fs.readFileSync(new URL('../src/stage.js',import.meta.url),'utf8');
assert(/const cm = new THREE\.ShaderMaterial\(\{ side: THREE\.DoubleSide/.test(stage),'觀眾要雙面');
console.log('球衣對比與觀眾通過');
