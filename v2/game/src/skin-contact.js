// Embed small contact spheres beneath the skin. Spatial hashing keeps the
// cost proportional to surface area instead of body x garment vertex count.
// The hash wraps, but the distance test is in world coordinates.
export class SkinContact {
  constructor(attr,first,k){
    const normal=attr.normal.array,p=attr.position.array,j=attr.skinIndex.array;
    const anchors=[],seen=new Set();
    for(let i=0;i<first;i++){
      const x=p[3*i]/k,y=p[3*i+1]/k,z=p[3*i+2]/k,b=j[4*i];
      if(y<.53 || y>1.976 || b>=14 && b<22)continue;
      // Coarsen the hair and face. Preserve the silhouette at the nape.
      const head=b===5,hand=b===9 || b===13 || b>=24 && b<44;
      const grid=head?.011:hand?.011:.012;
      const key=(Math.round(x/grid)+90)*65536+Math.round(y/grid)*256+Math.round(z/grid)+70;
      if(seen.has(key))continue;
      seen.add(key);
      const r=(hand?.010:head?.025:.026)*k/127;
      anchors.push(i,x*k-normal[4*i]*r,y*k-normal[4*i+1]*r,z*k-normal[4*i+2]*r,
        (hand?.016:head?.034:.035)*k);
    }
    this.base=new Float32Array(anchors);
    this.xyzr=new Float32Array(anchors.length/5*4);
    this.next=new Int32Array(anchors.length/5);
    this.cells=new Int32Array(32768);
    this.scale=1/(.0701*k);
  }
  update(M,J,W){
    const {cells,next,base,xyzr,scale}=this;
    cells.fill(-1);
    for(let a=0,n=0;a<base.length;a+=5,n++){
      const i=base[a]*4,x=base[a+1],y=base[a+2],z=base[a+3];
      let u=0,v=0,w=0;
      for(let b=i;b<i+4 && W[b];b++){
        const t=J[b]*16,q=W[b]/255;
        u+=q*(M[t]*x+M[t+4]*y+M[t+8]*z+M[t+12]);
        v+=q*(M[t+1]*x+M[t+5]*y+M[t+9]*z+M[t+13]);
        w+=q*(M[t+2]*x+M[t+6]*y+M[t+10]*z+M[t+14]);
      }
      xyzr[n*4]=u;xyzr[n*4+1]=v;xyzr[n*4+2]=w;xyzr[n*4+3]=base[a+4];
      const h=(Math.floor(u*scale)&31)+32*(Math.floor(v*scale)&31)+1024*(Math.floor(w*scale)&31);
      next[n]=cells[h];cells[h]=n;
    }
  }
  project(v,i){
    const {cells,next,xyzr,scale}=this,x=v[i],y=v[i+1],z=v[i+2];
    const a=Math.floor(x*scale-.5),b=Math.floor(y*scale-.5),c=Math.floor(z*scale-.5);
    let rx=0,ry=0,rz=0,sum=0;
    for(let j=0;j<8;j++){
      const h=((a+(j&1))&31)+32*((b+((j>>1)&1))&31)+1024*((c+(j>>2))&31);
      for(let n=cells[h];n>=0;n=next[n]){
        const k=n*4,dx=x-xyzr[k],dy=y-xyzr[k+1],dz=z-xyzr[k+2],r=xyzr[k+3];
        const d2=dx*dx+dy*dy+dz*dz;
        if(d2>=r*r || d2<1e-12)continue;
        const d=Math.sqrt(d2),depth=r-d,weight=depth*depth;
        const q=weight*depth/d;
        rx+=dx*q;ry+=dy*q;rz+=dz*q;sum+=weight;
      }
    }
    if(sum>0){
      const gain=1.22/sum;
      v[i]+=rx*gain;v[i+1]+=ry*gain;v[i+2]+=rz*gain;
    }
  }
}

// The Blender export omits the trunk hidden under the jersey. A loose
// armhole can dip below that cut during a high reach. Continue the lower
// ribs under the binding, tapering in toward the waist. Use the same rest
// positions for both LODs, contact spheres and the triangle audit.
export function extendFlanks(attrs,height,jp){
  const p=attrs.position.array, j=attrs.skinIndex.array, w=attrs.skinWeight.array;
  const part=attrs.aCl.array, k=height/2.14;
  // The first binding vertex (192) starts the garment section.
  for(let i=0;i<part.length && part[i]!==192;i+=4){
    const o=i/4*3,x=p[o]/k,y=p[o+1]/k,z=p[o+2]/k;
    if(y<1.48 || y>=1.592 || Math.abs(x)>.209)continue;
    // Distinguish the ribs from the inner arm by spine/chest weights.
    let ribs=0;
    for(let l=i;l<i+4;l++)if(j[l]>=1 && j[l]<=3)ribs+=w[l];
    if(ribs<=105)continue;
    const t=Math.min(1,(1.592-y)/.046);
    const side=Math.min(1,Math.max(0,(Math.abs(x)-.066)/.073));
    // Continue the sternum as well. From above, a hanging front panel
    // can reveal the straight bottom edge of the cropped pectorals.
    const below=t*t*(3-2*t)*Math.min(1,(ribs-105)/78);
    const f=side*below;
    const chest=below*Math.max(0,Math.min(1,z/.058))*
      Math.max(0,Math.min(1,(.166-Math.abs(x))/.050));
    p[o]*=1-.062*f;
    p[o+1]-=k*Math.max(.073*f,.225*chest);
    p[o+2]-=(z+.034)*k*Math.max(.059*f,.028*chest);
    // The extended sternum now reaches the lumbar spine. Rebind this
    // strip to the same joints as the jersey at that height. Retaining
    // the upper chest weights levers it out through the waist on a dunk.
    const level=p[o+1];
    if(level<jp[2][1] && chest>0){
      // Follow the narrower abdominal cross-section under the front print.
      const taper=Math.min(1,(jp[2][1]-level)/(.195*k))*chest;
      p[o]*=1-.062*taper;
      p[o+2]-=.012*k*taper;
      const lower=level<jp[1][1]?0:1;
      const start=jp[lower][1]-.03*k,end=jp[lower+1][1]+.03*k;
      const u=Math.max(0,Math.min(1,(level-start)/(end-start)));
      const weight=Math.round(255*u*u*(3-2*u));
      j[i]=lower+(weight>=128?1:0);j[i+1]=2*lower+1-j[i];
      w[i]=Math.max(weight,255-weight);w[i+1]=255-w[i];
      w[i+2]=w[i+3]=0;
    }
  }
}
