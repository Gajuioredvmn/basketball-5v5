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
