import {len3} from './skel.js';
// Replacement for the fused K2 scan shared by the fitted roster. Keep the
// original vertex slots so clothing, tape, face and seam indices stay valid.
// Measurements in mm, +Y dorsal, +Z radial. Only the long axis is mirrored.
import {qrot, smooth, lerp, clamp} from './skel.js';
import SHAPE from './hand-shape.js';   // 每個點的外形：Blender 做的手（tools/athletes/hand.py），關節和指長沒有變

const slots=1539;
const fingers=[
  // knuckle, length, half-width
  [116, 0, 36, 88, 11.4],
  [121, 1, 11, 94, 11.8],
  [115, 0,-14, 86, 11.0],
  [104,-3,-36, 71, 9.6],
];
const profile=[
  // distance, radius, ambient light
  [.115,1.03,236],[.25,.96,250],[.39,.92,248],[.46,.97,245],
  [.50,1,238],[.55,.94,246],[.68,.86,252],[.77,.84,239],
  [.86,.83,252],[.94,.72,248],[.98,.45,251]
];
function makeHand(){
  const vertices=[],faces=[],joints=[];
  function point(x,y,z,j=0,b=0,w=0,light=246,nail=0){
    vertices.push({x,y,z,j,b,w,light,nail});
    return vertices.length-1;
  }
  function bridge(a,b,hole=false){
    for(let i=0;i<a.length;i++){
      if(hole && (i>=25||i===0))continue;
      const n=(i+1)%a.length;
      faces.push(a[i],b[i],b[n],a[i],b[n],a[n]);
    }
  }
  function cap(a,v,reverse=false){
    for(let i=0;i<a.length;i++){
      const n=(i+1)%a.length;
      faces.push(a[i],reverse?a[n]:v,reverse?v:a[n]);
    }
  }

  // Arched metacarpals and thenar pad. The distal boundary splits into
  // four loops which share their interdigital webs with the adjacent loop.
  const palm=[];
  const rowX=[-16,6,30,54,78,0,0];
  const edgeX=[111,119,118,110,103],edgeZ=[48,24,-2,-26,-45.8];
  // Palm half-width at the ulnar edge, tapering into the little finger.
  // Follow the same tangent as its first ring (36 + 9.6 * 1.03 mm).
  const ulnar=[37,38,40.8,43.0,44.6,45.3,45.8];
  for(let r=0;r<7;r++){
    const row=[];
    for(let j=0;j<28;j++){
      // The two side poles are the ends of the 12-interval grid. Letting
      // the ulnar pole extrapolate by one interval adds a 7 mm ledge.
      const i=j===27?0:Math.min(j,12,26-j);
      const k=Math.min(3,Math.floor(i/3)),u=i/3-k;
      const arc=Math.PI*((j+1)/14);
      const a=smooth(0,5,r);
      const side=j===13 || j===27;
      const edge=Math.abs(j-13);
      const z=edge===0 ? -ulnar[r] : edge===1 ? -ulnar[r]+lerp(1,2.05,a)
        : lerp([37,38,41,46,49,49,49][r]*Math.cos(arc),lerp(edgeZ[k],edgeZ[k+1],u),a);
      const pad=Math.exp(-((z-26)**2)/310);
      const height=[32,32,25,21,18,15,13][r];
      const lobe=side?0:Math.sin(Math.PI*u);
      const arch=lerp(-2,1-.0021*(z-5)**2,a);
      const tendon=j<13 ? Math.cos((j-1.5)*Math.PI/1.5)*[0,0,.3,.54,.72,.66,0][r] : 0;
      const depth=edge===1 ? height*.52 : height-3+3*lobe;
      const y=arch+tendon+lerp(Math.sin(arc)*height,side?0:(j<13?1:-1)*depth,a)
        -(j>13&&j<27?pad*[0,2,6,10,6,2,0][r]:0);
      const x=r<5?rowX[r]:lerp(edgeX[k],edgeX[k+1],u)-(r===5?17:0);
      const flex=r===6 ? (edge<2?.26:.36*lobe) : 0;
      row.push(point(x,y,z,0,3+k*2,flex,239+Math.round(10*lobe)));
    }
    if(r)bridge(palm[r-1],row,r===3||r===4);
    palm.push(row);
  }
  cap(palm[0],point(-16,-2,0),true);
  const end=palm[6],web=[end[27], ...[1,2,3].map(i=>point(edgeX[i]+5,-2,edgeZ[i],0,0,0,218)),end[13]];
  for(let d=0;d<4;d++){
    const [x,y,z,len,r]=fingers[d],j=d*3,k=3+2*d;
    joints.push([k,[x,y,z],[len/2,0,0]]);
    let prev=[...end.slice(j,j+4),web[d+1],...end.slice(23-j,27-j),web[d]];
    for(const [t,scale,light] of profile){
      const ring=[];
      for(let i=0;i<10;i++){
        const a=(i-1.5)*Math.PI/5,c=Math.cos(a),s=Math.sin(a);
        const w=smooth(.39,.61,t),base=t<.2;
        const nail=c>.8 && t>=.86 && t<=.94;
        ring.push(point(x+t*len,y+scale*r*c-3*smooth(.7,1,t),z-scale*r*s,
          base?0:k,base?k:k+1,base?.89:w,light,nail?255:0));
      }
      bridge(prev,ring);prev=ring;
    }
    cap(prev,point(x+len,y-3,z,k+1));
  }

  // The thumb comes out of a window in the side wall, with its own
  // oblique opposition axis and a broad blend into the heel of the palm.
  const [a,b,c]=palm.slice(2,5);
  let prev=[a[27],a[0],a[1],b[1],c[1],c[0],c[27],c[26],c[25],b[25],a[25],a[26]];
  joints.push([1,[60,-12,42],[39,-5,25]]);
  for(const [t,scale,light] of profile){
    if(t===.46)continue;
    const ring=[];
    for(let i=0;i<12;i++){
      const angle=(i-3)*Math.PI/6,r=scale*lerp(18,13,smooth(.1,.57,t));
      const u=r*Math.sin(angle),v=r*Math.cos(angle),q=lerp(1.26,.52,smooth(0,.46,t));
      const base=t<.5;
      ring.push(point(60+70*t+u*Math.sin(q),-12-9*t+v,42+45*t-u*Math.cos(q),
        base?0:1,base?1:2,base?smooth(-.06,.4,t):smooth(.42,.68,t),light,
        v>.75*r && t>=.86 && t<=.94?255:0));
    }
    bridge(prev,ring);prev=ring;
  }
  cap(prev,point(130,-21,87,2));
  if(vertices.length*2>slots)throw Error('Hand vertex budget exceeded');
  return {vertices,faces,joints};
}

// 用 Blender 做好的外形蓋掉算出來的位置；點的順序、三角形、骨頭權重都照原本的。
// 手的貼圖（assets/hand.webp）照原始姿勢從正上方對：上半手背、下半手心，side 是這一點朝手背多少
function shaped(){
  const h=makeHand(),V=h.vertices,F=h.faces;
  if(SHAPE.length!==V.length)throw Error('hand-shape.json does not match the hand mesh');
  V.forEach((v,i)=>{[v.x,v.y,v.z]=SHAPE[i];v.side=0});
  for(let i=0;i<F.length;i+=3){
    const [a,b,c]=[V[F[i]],V[F[i+1]],V[F[i+2]]];
    const n=(b.z-a.z)*(c.x-a.x)-(b.x-a.x)*(c.z-a.z);
    a.side+=n;b.side+=n;c.side+=n;
    for(const v of [a,b,c]){
      const j=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x),k=(b.y-a.y)*(c.z-a.z)-(b.z-a.z)*(c.y-a.y);
      v.sz=(v.sz||0)+j;v.sx=(v.sx||0)+k;
    }
  }
  for(const v of V)v.side=.5+.5*v.side/(Math.hypot(v.side,v.sx||0,v.sz||0)||1);
  return h;
}
export const handUV=(x,z)=>[(x+20)/240,(z+50)/146];

let template;
export function fitHands(m,at){
  const range=m.parts?.['Hands • Meshy K2'];
  if(!range || range[0]!==0 || range[1]!==1864)return null;
  const {vertices,faces,joints}=template ||= shaped();
  const pos=at.position.array,nor=at.normal.array,J=at.skinIndex.array,W=at.skinWeight.array;
  const ref=at.aPattern?.array,cl=at.aCl.array,hand=new Uint16Array(4*m.n);
  const index=new Uint32Array(faces.length*2),v=new Float64Array(3);
  J.fill(0,0,slots*4);W.fill(0,0,slots*4);
  at.aDrape.array.fill(0,0,slots*4);
  for(let h=0;h<2;h++){
    const wr=h?13:9,sg=h?-1:1,start=h*vertices.length;
    const bone=j=>j?23+h*10+j:wr;
    function world(x,y,z){
      qrot(v,0,m.bind[wr],0,sg*x*.001,y*.001,z*.001);
      for(let a=0;a<3;a++)v[a]+=m.jp[wr][a];
      return v;
    }
    for(const [k,root,delta] of joints){
      for(let i=0;i<2;i++){
        const j=bone(k+i),p=i?delta:root;
        m.off[j]=[sg*p[0]*.001,p[1]*.001,p[2]*.001];
        m.jp[j]=[...world(...root.map((n,a)=>n+i*delta[a]))];
        m.bind[j]=m.bind[wr].slice();
      }
    }
    for(let i=0;i<vertices.length;i++){
      const {x,y,z,j,b,w,light,side}=vertices[i],t=start+i;
      pos.set(world(x,y,z),3*t);
      if(ref)for(let a=0;a<3;a++)ref[t*4+a]=Math.round(14000*(v[a]-m.jp[wr][a]+m.base[wr][a]));
      const f=Math.round(w*255),p=4*t+(f>127?1:0),q=4*t+(f>127?0:1);
      J[p]=bone(j);W[p]=255-f;J[q]=bone(b);W[q]=f;
      cl.set([72,0,light,0],4*t);   // 72：是手（身體其他皮膚是 64）
      hand.set([...handUV(x,z).map(a=>Math.round(65535*clamp(a,0,1))),Math.round(65535*side),65535],4*t);
    }
    for(let i=0;i<faces.length;i+=3){
      const t=h*faces.length+i;
      index[t]=start+faces[i];
      index[t+1]=start+faces[i+1+h];
      index[t+2]=start+faces[i+2-h];
    }
  }
  for(let i=vertices.length*2;i<slots;i++){
    pos.set(m.jp[9],3*i);J[4*i]=9;W[4*i]=255;
    if(ref)ref.set(m.base[9].map(x=>Math.round(14000*x)),4*i);
  }
  at.aHand=new at.aCl.constructor(hand,4,true);
  const normals=new Float32Array(slots*3);
  for(let i=0;i<index.length;i+=3){
    const a=3*index[i],b=3*index[i+1],c=3*index[i+2];
    for(let j=0;j<3;j++){
      const k=(j+1)%3,l=(j+2)%3;
      const n=(pos[b+k]-pos[a+k])*(pos[c+l]-pos[a+l])-(pos[b+l]-pos[a+l])*(pos[c+k]-pos[a+k]);
      normals[a+j]+=n;normals[b+j]+=n;normals[c+j]+=n;
    }
  }
  for(let i=0;i<slots;i++){
    const s=127/(len3(normals[i*3],normals[i*3+1],normals[i*3+2])||1);
    for(let a=0;a<3;a++)nor[i*4+a]=Math.round(normals[i*3+a]*s);
  }
  for(const part of Object.values(m.parts))if(part!==range)part[0]+=index.length/3-range[1];
  range[1]=index.length/3;
  return raw=>{
    const out=new Uint32Array(index.length+raw.length);
    out.set(index);
    let n=index.length;
    for(let i=0;i<raw.length;i+=3)if(raw[i]>=slots){
      out[n++]=raw[i];out[n++]=raw[i+1];out[n++]=raw[i+2];
    }
    return out.subarray(0,n);
  };
}
