import {fitCalves} from '../../src/calf-fit.js';
import {fitNeck} from '../../src/neck.js';
// Recreate the exact on-court inputs for a seam audit. Meshopt can cycle
// the three indices of a face, which changes cloth edge iteration order.
import fs from 'node:fs';
import path from 'node:path';
import {MeshoptDecoder as decoder} from 'meshoptimizer';
import {fitHands} from '../../src/hand-rig.js';
import {extendFlanks} from '../../src/skin-contact.js';

export async function courtRig(id,clips){
  if(!/^([cpqk][1-8]|[hjny](?:[1-9]|10))$/.test(id))throw Error('Unknown athlete '+id);
  const file=fs.readFileSync(new URL('../../../assets/'+(id==='k2'?'hu50':'pro_'+id)+'.bin',import.meta.url)).subarray(20);
  const start=4+file.readUInt32LE(0);
  const m=JSON.parse(file.subarray(4,start));
  const section=k=>{
    const [offset,size]=m.secs[k];
    return file.subarray(start+offset,start+offset+size);
  };
  await decoder.ready;
  function attr(name,stride=4,T=Uint8Array){
    const bytes=new Uint8Array(m.n*stride);
    decoder.decodeVertexBuffer(bytes,m.n,stride,section(name));
    return {array:new T(bytes.buffer)};
  }
  const raw=attr('pos',8,Int16Array).array;
  const position={array:Float32Array.from(raw.filter((_,i)=>i%4!==3),x=>x/14000)};
  const attrs={position,skinIndex:attr('jnt'),skinWeight:attr('wgt'),aDrape:attr('sway'),
    aCl:attr('kit'),normal:attr('nor',4,Int8Array)};
  if(m.atelier && m.parts){
    extendFlanks(attrs,m.H,m.jp);
    attrs.aPattern=attr('ref',8,Int16Array);
  }
  let index=new Uint32Array(m.t0);
  decoder.decodeIndexBuffer(new Uint8Array(index.buffer),m.t0,4,section('i0'));
  fitNeck(m,attrs);
  const replaceHands=fitHands(m,attrs);
  if(replaceHands)index=replaceHands(index);
  if(m.atelier&&m.parts)fitCalves(m,attrs,index);
  if(!clips)return {attrs,index,rig:m,lowDetail(){
    const low=new Uint32Array(m.t1);
    decoder.decodeIndexBuffer(new Uint8Array(low.buffer),m.t1,4,section('i1'));
    return replaceHands?replaceHands(low):low;
  }};
  const header=new Uint32Array([m.n,index.length/3,attrs.aCl.array.findIndex((x,k)=>k%4===0&&x===192)/4]);
  const v=new Float32Array(m.n*14),faces=new Uint32Array(header[1]*4);
  for(let i=0;i<m.n;i++){
    const {skinIndex,skinWeight,aDrape}=attrs;
    v.set(position.array.subarray(3*i,3*i+3),14*i);
    for(const [a,offset,n] of [[skinIndex,3,4],[skinWeight,7,4],[aDrape,11,3]])
      v.set(a.array.subarray(4*i,4*i+n),14*i+offset);
  }
  const parts=['Upper body','Jersey','quadriceps','Shorts','Hands'];
  for(const [label,[base,n]] of Object.entries(m.parts)){
    const group=1+parts.findIndex(p=>label.includes(p));
    for(let i=base;i<base+n;i++){
      faces.set(index.subarray(i*3,i*3+3),4*i);faces[4*i+3]=group;
    }
  }
  const data=[header,v,faces,new Float32Array([m.H/2.14])].map(x=>Buffer.from(x.buffer));
  fs.writeFileSync(path.join(clips,'packed.bin'),Buffer.concat(data));
  fs.writeFileSync(path.join(clips,'joints.bin'),new Float32Array(m.jp.slice(0,22).flat()));
  return {attrs,index,rig:m};
}
