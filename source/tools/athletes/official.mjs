// node tools/athletes/official.mjs <original rf.bin> <output rf.bin>
// Restore the two cuff seams of the lead official. Both sleeves share
// vertices with the upper arms. At a bent elbow the UV interpolant can
// cross the black side panel. Give the lip and skin separate UV islands.
// No extra triangles, textures, joints, materials or per-frame work.
import fs from 'node:fs';
import path from 'node:path';
import {MeshoptDecoder as D,MeshoptEncoder as E} from 'meshoptimizer';
await Promise.all([D.ready,E.ready]);
const [source,dest]=process.argv.slice(2);
if(!dest||path.resolve(source)===path.resolve(dest))throw Error('Use separate paths');
const b=fs.readFileSync(source),top=24+b.readUInt32LE(20);
const m=JSON.parse(b.subarray(24,top));
if(m.name!=='rf'||m.cuffs||m.n!==7074)throw Error('Expected original official');
const attrs={},idx={};
for(const [key,[start,n]] of Object.entries(m.secs)){
  const data=b.subarray(top+start,top+start+n);
  if(key.startsWith('i')){
    const a=idx[key]=new Uint32Array(m['t'+key[1]]);
    D.decodeIndexBuffer(new Uint8Array(a.buffer),a.length,4,data);
  }else{
    const stride=key==='pos'?8:4;
    const a=new Uint8Array(m.n*stride);
    D.decodeVertexBuffer(a,m.n,stride,data);
    attrs[key]=a;
  }
}
const pos=new Int16Array(attrs.pos.buffer),dup=[],seen=new Map();
function remap(i,skin) {
  const key=i*2+Number(skin);
  if(seen.has(key))return seen.get(key);
  const j=m.n+dup.length;
  seen.set(key,j);
  dup.push({i,skin});
  return j;
}
for(const joint of [7,11]){
  const o=m.jp[joint],d=m.jp[joint+1].map((x,i)=>x-o[i]);
  const len=Math.hypot(...d),edge=joint===7?.184:.192;
  const points=Array.from({length:m.n},(_,i)=>{
    const r=o.map((x,k)=>pos[4*i+k]/14000-x);
    const t=r.reduce((a,x,k)=>a+x*d[k],0)/len;
    const radius=Math.hypot(...r.map((x,k)=>x-t*d[k]/len));
    return {t,radius};
  });
  for(const faces of Object.values(idx)){
    for(let n=0;n<faces.length;n+=3){
      const tri=faces.subarray(n,n+3);
      if(tri.some(i=>i>=m.n))continue;
      const q=[...tri].map(i=>points[i]);
      if(!q.every(p=>p.t>.058&&p.t<.31&&p.radius<.096) ||
         !q.some(p=>Math.abs(p.t-edge)<.020))continue;
      // The rolled fabric is wider than the arm under the sleeve.
      const t=q.reduce((s,p)=>s+p.t,0)/3;
      const r=q.reduce((s,p)=>s+p.radius,0)/3;
      const skin=t>edge+.005 || (t>edge-.010 && r<.053);
      for(let j=0;j<3;j++)tri[j]=remap(tri[j],skin);
    }
  }
}
const count=m.n+dup.length,packed=[],secs={};
for(const [key,initial] of Object.entries(attrs)){
  const stride=initial.length/m.n;
  const bytes=attrs[key]=new Uint8Array(count*stride);
  bytes.set(initial);
  const uv=key==='uv'?new Uint16Array(bytes.buffer):null;
  dup.forEach(({i,skin},j)=>{
    const k=m.n+j;
    bytes.set(initial.subarray(i*stride,(i+1)*stride),k*stride);
    if(uv){
      // Continuous patches of the original fabric and arm in the
      // official's 768px atlas, including padding for distant mips.
      const x=(skin?510:342)+pos[4*i+2]/185;
      const y=(skin?67:24)+(pos[4*i+1]/14000-1.205)*85;
      uv[2*k]=Math.round(x*65535/768);
      uv[2*k+1]=Math.round(y*65535/768);
    }
  });
}
let at=0;
for(const [key,v] of Object.entries({...attrs,...idx})){
  const bytes=new Uint8Array(v.buffer);
  const z=key.startsWith('i') ? E.encodeIndexBuffer(bytes,v.length,4) :
    E.encodeVertexBuffer(bytes,count,bytes.length/count);
  const pad=(-z.length)&3;
  secs[key]=[at,z.length];packed.push(z,Buffer.alloc(pad));at+=z.length+pad;
}
const head=Buffer.from(b.subarray(0,24)),meta=Buffer.from(JSON.stringify({...m,n:count,secs,cuffs:1}));
head.writeUInt32LE(4+meta.length+at,4);
head.writeUInt32LE(meta.length,20);
fs.writeFileSync(dest,Buffer.concat([head,meta,...packed,b.subarray(20+b.readUInt32LE(4))]));
console.log(dup.length,'split UVs on the two cuffs');
