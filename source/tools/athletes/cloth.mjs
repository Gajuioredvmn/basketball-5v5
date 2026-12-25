// Run the same position-based cloth simulation as the court renderer at 60 Hz.
import { Fabric } from '../../src/fabric.js';
import fs from 'node:fs';
import path from 'node:path';
const [, ,root,...choose]=process.argv;
const read=f=>JSON.parse(fs.readFileSync(f));
for(const id of choose.length?choose:fs.readdirSync(root+'/clips')){
  const folder=path.join(root,id), clips=path.join(root,'clips',id);
  let sim;
  if(process.env.AUDIT_SEAMS){
    const {courtRig}=await import('./packed-surfaces.mjs');
    const {attrs,index,rig}=await courtRig(id,clips);
    sim=new Fabric(attrs,index,rig.jp.flat(),rig.H);
  }else{
    const rig=read(folder+(id==='k2'?'/rig.json':'/fitted.json'));
    const mesh=read(folder+'/mesh.json');
    const attr={};
    for(const [name,key] of Object.entries({skinIndex:'j',skinWeight:'w',aCl:'mat',aDrape:'sway',position:'p'})){
      const data=mesh.v.flatMap(v=>v[key]);
      attr[name]={array:key==='p'?Float32Array.from(data,x=>Math.round(x*14000)/14000):Uint8Array.from(data)};
    }
    attr.normal={array:Int8Array.from(mesh.v.flatMap(v=>[...v.n.map(n=>Math.round(n*127)),0]))};
    sim=new Fabric(attr,mesh.t.flat(),rig.jp.flat(),rig.H);
  }
  const start=performance.now();
  let count=0;
  for(const file of fs.readdirSync(clips).filter(f=>f.endsWith('.f32'))){
    const buf=fs.readFileSync(path.join(clips,file));
    const frames=new Float32Array(buf.buffer,buf.byteOffset,buf.byteLength/4);
    const n=frames.length/841, width=sim.count*3;
    const packed=new Int8Array(n*width);
    const full=process.env.AUDIT_SEAMS ? new Int16Array(n*width) : null;
    let sum=0,max=0,steps=0,maxChange=0;
    sim.reset();
    for(let t=0;t<n;t++){
      const a=t*841,offset=sim.step(frames.subarray(a,a+832),frames.subarray(a+832,a+837),frames.subarray(a+837,a+840));
      for(let i=0;i<width;i++){
        const mm=offset[i]*1000;
        if(!Number.isFinite(mm)||Math.abs(mm)>63.5)throw Error('Invalid displacement '+mm);
        packed[t*width+i]=Math.round(2*mm);
        if(full)full[t*width+i]=Math.round(offset[i]*32767);
        if(t)maxChange=Math.max(maxChange,Math.abs(mm-packed[t*width+i-width]*.5));
        sum+=mm*mm;steps++;
        max=Math.max(max,Math.abs(mm));
      }
    }
    const name=path.join(clips,file.slice(0,-4));
    if(full)fs.writeFileSync(name+'.i16',full);
    else fs.writeFileSync(name+'.cloth',packed);
    fs.writeFileSync(name+'.stats',JSON.stringify({n,rms:Math.sqrt(sum/steps),max,maxChange,first:sim.first,count:sim.count,nodes:sim.nodes.length}));
    count+=n;
  }
  console.log(id,sim.nodes.length,count,((performance.now()-start)/count).toFixed(3)+' ms/frame');
}
