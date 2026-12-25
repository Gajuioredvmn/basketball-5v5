// Run from source. Use the game's own rest pose, hand corrections and Meshy atlas.
import fs from 'node:fs';
import {build} from 'esbuild';
import {MeshoptDecoder as D, MeshoptEncoder as E, MeshoptSimplifier as S} from 'meshoptimizer';
import {BONES,XP,FING} from '../../src/skel.js';
import sharp from 'sharp';
const [mode,dir,id='k2']=process.argv.slice(2);
const buf=fs.readFileSync('../assets/'+id+'.bin'), b=buf.subarray(20), hl=b.readUInt32LE(0);
const m=JSON.parse(b.subarray(4,4+hl)), tex=b.subarray(buf.readUInt32LE(4));
function section(k){const [off,len]=m.secs[k];return b.subarray(4+hl+off,4+hl+off+len)}
const file=k=>dir+'/'+k;
if (mode==='extract') {
  fs.mkdirSync(dir,{recursive:true});
  const res=await build({entryPoints:['src/proportions.js'],bundle:true,format:'esm',write:false});
  const {fitAthlete}=await import('data:text/javascript;base64,'+Buffer.from(res.outputFiles[0].contents).toString('base64'));
  await D.ready;
  const dec=(k,sz,T)=>{const a=new Uint8Array(m.n*sz); D.decodeVertexBuffer(a,m.n,sz,section(k));return new T(a.buffer)};
  const ps=dec('pos',8,Int16Array), uv=dec('uv',4,Uint16Array), j=dec('jnt',4,Uint8Array),w=dec('wgt',4,Uint8Array);
  const a=new Uint32Array(m.t0);D.decodeIndexBuffer(new Uint8Array(a.buffer),m.t0,4,section('i0'));
  const jp=new Float32Array(m.jp.flat()), off=new Float32Array(m.off.flat()), A=new Float32Array(m.bind.flat().map((v,i)=>i%4===3?v:-v));
  const p=new Float32Array(ps.filter((_,i)=>i%4!==3)).map(x=>x/14000);
  const skin=j.slice(), {headScale,base}=fitAthlete(id,m.H,p,jp,off,A,j,w,skin);
  const rows=(a,d)=>Array.from({length:a.length/d},(_,i)=>Array.from(a.slice(i*d,i*d+d)));
  const bones=[...BONES,'LForeTw','RForeTw',...['L','R'].flatMap(h=>FING.flatMap(f=>[h+f+'1',h+f+'2']))];
  const meta={id,H:m.H,base:rows(base,3),jp:rows(jp,3),off:rows(off,3),headScale,bind:m.bind,bones,parents:XP};
  const atlas=tex.subarray(0,buf.readUInt32LE(8));fs.writeFileSync(file('hu.webp'),atlas);
  const {data,info}=await sharp(atlas).removeAlpha().raw().toBuffer({resolveWithObject:true});
  const colors=[];
  for(let i=0;i<m.n;i++)if([7,8,11,12].includes(j[4*i]) && w[4*i]>195) {
    const ofs=3*(Math.floor(uv[2*i+1]/65536*info.height)*info.width+Math.floor(uv[2*i]/65536*info.width));
    if(data[ofs]>data[ofs+2]+22)colors.push([...data.subarray(ofs,ofs+3)]);
  }
  meta.tint=[0,1,2].map(k=>colors.map(c=>c[k]).sort((a,b)=>a-b)[Math.floor(colors.length*.54)]);
  console.log(meta.tint,meta.jp.slice(0,22).map(x=>x.map(a=>a.toFixed(3)).join(' ')).join('\n'));
  fs.writeFileSync(file('rig.json'),JSON.stringify(meta));
  fs.writeFileSync(file('donor.json'),JSON.stringify({p:rows(p,3),orig:rows(ps,4),f:rows(a,3),j:rows(skin,4),w:rows(w,4),uv:rows(uv,2)}));
} else if(mode==='pack'){
  await Promise.all([S.ready,E.ready]);
  const meta=JSON.parse(fs.readFileSync(file(id==='k2'?'rig.json':'fitted.json'))), {v,t,parts}=JSON.parse(fs.readFileSync(file('mesh.json')));
  const p=new Float32Array(v.flatMap(x=>x.p)), i0=new Uint32Array(t.flat());
  const [i1,err]=S.simplify(i0,p,3,Math.floor(i0.length*.46/3)*3,.006,['LockBorder']);
  const secs={},data=[];let o=0;
  function put(k,d){const pad=(4-d.length%4)%4;secs[k]=[o,d.length];data.push(d,Buffer.alloc(pad));o+=d.length+pad}
  const attr=(k,T,f)=>{const a=new T(v.flatMap(f));put(k,E.encodeVertexBuffer(new Uint8Array(a.buffer),v.length,a.byteLength/v.length))};
  const xyz=x=>x.p.map(a=>Math.round(a*14000));
  attr('pos',Int16Array,x=>[...xyz(x),0]); attr('ref',Int16Array,x=>x.orig||[...xyz(x),0]);
  attr('nor',Int8Array,x=>[...x.n.map(n=>Math.round(n*127)),0]);attr('uv',Uint16Array,x=>x.uv||[0,0]);
  attr('jnt',Uint8Array,x=>x.j);attr('wgt',Uint8Array,x=>x.w);
  attr('kit',Uint8Array,x=>x.mat);attr('sway',Uint8Array,x=>x.sway);
  put('i0',E.encodeIndexBuffer(new Uint8Array(i0.buffer),i0.length,4));put('i1',E.encodeIndexBuffer(new Uint8Array(i1.buffer),i1.length,4));
  const js=Buffer.from(JSON.stringify({...m,...meta,parts,atelier:true,secs,n:v.length,t0:i0.length,t1:i1.length,hemY:.66*meta.H/2.14}));
  const h=Buffer.alloc(4);h.writeUInt32LE(js.length);const bin=Buffer.concat([h,js,...data]);
  const head=Buffer.from(buf.subarray(0,20));head.writeUInt32LE(bin.length,4);
  fs.writeFileSync('../assets/'+(id==='k2'?'hu50':'pro_'+id)+'.bin',Buffer.concat([head,bin,tex]));
  console.log(id,v.length,i0.length/3,i1.length/3,err,parts);
} else throw new Error('mode: extract or pack');
