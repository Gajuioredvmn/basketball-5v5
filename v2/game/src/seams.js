// The body and jersey share the packed court vertex indices at both LODs.
// Run this pass on the final displayed pose, including interpolated replays.
import encoded,{vector} from './seam-kernel.js';
function compileSeams(){
  const unpack=text=>Uint8Array.from(atob(text),s=>s.charCodeAt(0));
  try{
    return new WebAssembly.Module(unpack(vector));
  }catch(error){
    if(!(error instanceof WebAssembly.CompileError))throw error;
    return new WebAssembly.Module(unpack(encoded));
  }
}
let kernel;
const groups=['Upper body','Jersey','quadriceps','Shorts','Hands'];
export function prepareSeams(c,cloth,program){
  if(!program)program=kernel??=compileSeams();
  const e=new WebAssembly.Instance(program).exports;
  const mem=e.memory.buffer;
  const {attributes:a,index}=c.geo0,n=a.position.count;
  const pos=a.position.array,skin=a.skinIndex.array,weight=a.skinWeight.array,drape=a.aDrape.array;
  if(n>27000 || index.count>46000*3)throw Error('Unsupported player surface size');
  const xyz=new Float32Array(mem,e.ptr(0),6*n),bytes=new Uint8Array(mem,e.ptr(0),24*n);
  for(let i=0;i<n;i++){
    for(let d=0;d<3;d++)xyz[i*6+d]=pos[i*3+d];
    for(let d=0;d<4;d++){
      bytes[i*24+12+d]=skin[i*4+d];
      bytes[i*24+16+d]=weight[i*4+d];
      bytes[i*24+20+d]=drape[i*4+d];
    }
  }
  const faces=new Uint16Array(mem,e.ptr(1),4*index.count/3);
  let j=0;
  groups.forEach((part,g)=>{
    for(const [name,[first,count]] of Object.entries(c.build.parts)){
      if(!name.includes(part))continue;
      for(let k=first*3;k<(first+count)*3;k+=3){
        for(let d=0;d<3;d++)faces[j++]=index.array[k+d];
        faces[j++]=g+1;
      }
    }
  });
  new Float32Array(mem,e.ptr(2),66).set(c.jp.subarray(0,66));
  if(!e.prepare(n,cloth.first,j/4,c.H/2.14))throw Error('Missing player surface group');
  return {solve:e.solve,follow:e.follow,frame:new Float32Array(mem,e.ptr(3),841),
    cloth:new Int16Array(mem,e.ptr(4),3*cloth.count),output:new Int16Array(mem,e.ptr(5),3*n)};
}
function sample(s,body,ball){
  const {uSway,uHem}=body.mat.userData.u;
  s.frame.set(body.sk.data.subarray(0,832));
  uSway.value.toArray(s.frame,832);
  s.frame[835]=uHem.value.z;s.frame[836]=uHem.value.w;
  ball.toArray(s.frame,837);
  s.cloth.set(body.clothAttr.array.subarray(3*body.cloth.first));
}
export function resolve(body,ball){
  const s=body.contact ??= prepareSeams(body.c,body.cloth);
  s.followed=false;
  sample(s,body,ball);
  const a=body.contactAttr;
  let step=s.solve();
  if(step<0){
    // A fold can be caught between the thigh and a moving wrist. Let
    // the cloth give a little before sacrificing more arm clearance.
    // Keep the simulated fabric state intact and upload only a verified
    // correction. If neither amount clears the seam, retain the first fit.
    const start=3*body.cloth.first,raw=body.clothAttr.array;
    const saved=s.saved ||= new Int16Array(s.output.length);
    saved.set(s.output);
    for(const amount of [.83,.56]){
      for(let i=0;i<s.cloth.length;i++)s.cloth[i]=Math.round(raw[start+i]*amount);
      step=s.solve();
      if(step>=0){
        raw.set(s.cloth,start);
        body.uploadFabric();
        break;
      }
    }
    if(step<0)s.output.set(saved);
  }
  if(step || s.active){
    if(step)a.array.set(s.output);
    else a.array.fill(0);
    a.needsUpdate=true;
  }
  s.active=step;
}

// Arms and legs keep moving between spring steps in slow motion.
// Reproject the binding and cuffs from the last complete fit on
// every such draw. Never feed that adjustment into the cloth.
export function followSeams(body,ball){
  const s=body.contact;
  if(!s)return;
  const a=body.contactAttr;
  if(!s.followed){
    (s.saved??=new Int16Array(s.output.length)).set(a.array);
  }
  s.output.set(s.saved);
  sample(s,body,ball);
  const changed=s.follow();
  if(!changed && !s.followed)return;
  a.array.set(s.output);
  a.needsUpdate=true;
  s.followed=true;
  s.active ||= changed;
}
