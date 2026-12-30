// From source/: node tools/athletes/physique.mjs <input assets> <output assets> [p5 c1 ...]
// A Blender pass on the existing game meshes. Keep every rig, UV, material,
// joint, hand, animation and original compressed texture bytes. The
// armscyes and shorts hems are rounded in place, preserving topology.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {MeshoptDecoder as decoder,MeshoptEncoder as encoder} from 'meshoptimizer';
import {ARM_BUILD} from '../../src/skin-light.js';
import {fitCalves} from '../../src/calf-fit.js';

const [from,to,...names]=process.argv.slice(2);
if(!from||!to||path.resolve(from)===path.resolve(to))
  throw Error('Supply separate original and output asset directories');
const ids=names.length?names:Object.keys(ARM_BUILD);
const file=id=>id==='k2'?'hu50.bin':'pro_'+id+'.bin';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'basketball-sculpt-'));
fs.mkdirSync(to,{recursive:true});
await Promise.all([decoder.ready,encoder.ready]);
function load(id) {
  const buf=fs.readFileSync(path.join(from,file(id)));
  const size=buf.readUInt32LE(20),top=24+size;
  const m=JSON.parse(buf.subarray(24,top));
  if(!m.parts || !ARM_BUILD[id] || m.physique)throw Error('Expected an original rig '+id);
  function section(k){
    const [offset,n]=m.secs[k];
    return buf.subarray(top+offset,top+offset+n);
  }
  const attr=(k,n=4)=>{
    const data=new Uint8Array(n*m.n);
    decoder.decodeVertexBuffer(data,m.n,n,section(k));
    return data;
  };
  return {m,buf,section,attr};
}

// Split each shin strip along its height. A game rig has 24 samples on
// each of eight rings per leg. New vertices live before the uniform so
// hand and wrist slots are unchanged and the jersey stays contiguous.
function loft(id) {
  const {m,attr,buf,section}=load(id);
  const old=new Uint32Array(m.t0),half=new Uint32Array(m.t1);
  for(const [k,t] of [['i0',old],['i1',half]])
    decoder.decodeIndexBuffer(new Uint8Array(t.buffer),t.length,4,section(k));
  const raw=new Int16Array(attr('pos',8).buffer),normals=new Int8Array(attr('nor').buffer);
  const P=Float32Array.from(raw.filter((_,k)=>k%4!==3),x=>x/14000);
  const ref=new Int16Array(attr('ref',8).buffer);
  fitCalves(m,{normal:{array:normals},position:{array:P},aPattern:{array:ref}},old);
  const kit=attr('kit');
  const pivot=kit.findIndex((val,i)=>i%4===0&&val===192)/4;
  if(!Number.isInteger(pivot)||pivot<=0)throw Error('No kit border '+id);
  const w=24,steps=7,extra=steps*w*2,faces=[],parts={},legs=[],parents=[];
  const shift=i=>i>=pivot?i+extra:i;
  const connect=(top,low)=>{
    for(let j=0;j<w;j++){
      const k=(j+1)%w;
      faces.push(low[j],low[k],top[k],low[j],top[k],top[j]);
    }
  };
  for(const [label,[start,count]] of Object.entries(m.parts)){
    const from=faces.length;
    if(label.endsWith('quadriceps + calf')){
      if(count!==2*steps*w)throw Error('Review the new leg cut '+id);
      const rings=[];
      for(let i=start*3;i<(start+count)*3;i+=6*w){
        const hi=[],lo=[];
        for(let j=0;j<w;j++){
          const f=i+6*j,a=old.subarray(f,f+3),b=old.subarray(f+3,f+6);
          // Meshopt cycles triangles. Identify the two diagonally
          // opposite corners that only occur on one triangle.
          const top=b.find(q=>!a.includes(q)),bottom=a.find(q=>!b.includes(q));
          const other=a.find(q=>b.includes(q)&&P[3*q+1]<P[3*top+1]-.005);
          if(other===undefined || !(P[3*top+1]>P[3*bottom+1]))
            throw Error('Unknown strip order '+id+' '+label);
          hi.push(top); lo.push(other);
        }
        if(!rings.length)rings.push(hi);
        if(hi.some((i,j)=>i!==rings.at(-1)[j]))throw Error('Open leg seam '+id);
        const mid=hi.map((q,j)=>pivot+parents.push([q,lo[j]])-1);
        connect(hi,mid);connect(mid,lo);rings.push(mid,lo);
      }
      legs.push(rings);
    }else{
      for(let j=3*start;j<3*(start+count);j++)faces.push(shift(old[j]));
    }
    parts[label]=[from/3,(faces.length-from)/3];
  }
  if(parents.length!==extra)throw Error('Expected two legs '+id);
  const n=m.n+extra;
  const values={};
  for(const [key,l,T] of [['pos',4,Int16Array],['nor',4,Int8Array],['ref',4,Int16Array],
    ['uv',2,Uint16Array],['kit',4,Uint8Array],['jnt',4,Uint8Array],['wgt',4,Uint8Array],['sway',4,Uint8Array]]){
    const arr=({pos:raw,ref,kit,nor:normals})[key]||new T(attr(key,l*T.BYTES_PER_ELEMENT).buffer);
    const out=values[key]=new T(l*n);
    out.set(arr.subarray(0,l*pivot));out.set(arr.subarray(l*pivot),l*(pivot+extra));
    for(let i=0;i<extra;i++){
      const [a,b]=parents[i];
      for(let j=0;j<l;j++)out[(pivot+i)*l+j]=Math.round(.5*(arr[a*l+j]+arr[b*l+j]));
    }
  }
  for(let i=0;i<pivot;i++)for(let j=0;j<3;j++)values.pos[4*i+j]=Math.round(P[i*3+j]*14000);
  for(let i=0;i<extra;i++){
    const weights=new Map();
    for(const j of parents[i])for(let k=0;k<4;k++){
      const joint=values.jnt[4*j+k],w=values.wgt[4*j+k];
      if(w)weights.set(joint,(weights.get(joint)||0)+.5*w);
    }
    const sorted=[...weights].sort((a,b)=>b[1]-a[1]);
    if(!sorted.length || sorted.length>2)throw Error('Unknown leg weights '+id);
    const j=(pivot+i)*4;
    values.jnt.set([sorted[0][0],sorted[1]?.[0]||0,0,0],j);
    const w=Math.round(sorted[0][1]);
    values.wgt.set([w,255-w,0,0],j);
  }
  values.i0=new Uint32Array(faces);values.i1=half.map(shift);
  const next={...m,n,parts,t0:faces.length,physique:1};
  return {m:next,values,legs,buf};
}

function extract(id){
  const {m,values:v,legs}=loft(id);
  const p=Float32Array.from(v.pos.filter((_,k)=>k%4!==3),x=>x/14000);
  const data=[p,v.nor,v.kit,v.i0];
  fs.writeFileSync(path.join(dir,id+'.dat'),Buffer.concat(data.map(v=>Buffer.from(v.buffer))));
  return {id,n:m.n,h:m.H,t:m.t0,jp:m.jp,build:ARM_BUILD[id],parts:m.parts,legs};
}

// The green byte is a coverage field, with the fabric/trim boundary
// at 0.5. After lifting the bottom of the armscye, the side panel
// spans a longer distance on the same triangles. Keep the visible
// piping 8 mm wide at that join, matching both sides of the curve.
function bindingMask({pos,kit,i0},height){
  const units=14000*height/2.14;
  for(let f=0;f<i0.length;f+=3){
    for(let j=0;j<3;j++){
      const i=i0[f+j]*4;
      if(kit[i]!==192 || kit[i+1]<160 || kit[i+2]===176 ||
         Math.abs(pos[i])<.15*units || Math.abs(pos[i+2]+.038*units)>.012*units ||
         Math.abs(pos[i+1]-1.56*units)>.025*units)continue;
      for(let s=1;s<3;s++){
        const q=4*i0[f+(j+s)%3];
        const drop=(pos[i+1]-pos[q+1])/units;
        if(drop<.031 || kit[q+1]!==0)continue;
        kit[i+1]=Math.min(kit[i+1],Math.round(127.5/(1-.008/drop)));
      }
    }
  }
}

function pack(id){
  const {m,buf,values:v}=loft(id);
  const out=fs.readFileSync(path.join(dir,id+'.mesh'));
  if(out.length!==m.n*9)throw Error('Bad vertex count '+id);
  const at=Buffer.from(v.pos.buffer),normal=Buffer.from(v.nor.buffer);
  for(let i=0;i<m.n;i++){
    if(v.kit[i*4]!==64 && v.kit[i*4]!==192 && !(v.kit[i*4]===124 && v.pos[4*i+1]<.65*14000))continue;
    out.copy(at,i*8,i*9,i*9+6);
    out.copy(normal,i*4,i*9+6,i*9+9);
  }
  bindingMask(v,m.H);
  const data=[],secs={};
  let offset=0;
  for(const [key,a] of Object.entries(v)){
    const bytes=new Uint8Array(a.buffer);
    const d=key[0]==='i'?encoder.encodeIndexBuffer(bytes,a.length,4):
      encoder.encodeVertexBuffer(bytes,m.n,a.byteLength/m.n);
    const pad=(-d.length)&3;
    secs[key]=[offset,d.length];
    data.push(d,Buffer.alloc(pad));offset+=d.length+pad;
  }
  const header=Buffer.from(buf.subarray(0,24));
  const m2=Buffer.from(JSON.stringify({...m,secs,physique:1}));
  header.writeUInt32LE(m2.length,20);header.writeUInt32LE(4+m2.length+offset,4);
  fs.writeFileSync(path.join(to,file(id)),Buffer.concat([header,m2,...data,buf.subarray(20+buf.readUInt32LE(4))]));
}
try {
  fs.writeFileSync(path.join(dir,'athletes.json'),JSON.stringify(ids.map(extract)));
  const script=fileURLToPath(new URL('./physique.py',import.meta.url));
  const cmd=spawnSync(process.env.BLENDER||'blender',['-b','--factory-startup','-t','1','--python-exit-code','1','--python',script,'--',dir],{stdio:'inherit'});
  if(cmd.error || cmd.status)throw cmd.error||Error('Blender sculpt failed');
  for(const id of ids)pack(id);
} finally {
  fs.rmSync(dir,{recursive:true,force:true});
}
