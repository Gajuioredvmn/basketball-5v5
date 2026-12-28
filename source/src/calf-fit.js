// In older Blender exports the outer shin could hit the arm-width
// falloff. Restore only the samples pulled below their ring; match the
// undisturbed medial side in the original 24/32-sided cross-sections.
// The front and back points anchor each section's own centreline.
export function fitCalves(m, at, index) {
  const P=at.position.array,N=at.normal.array, ref=at.aPattern.array;
  let changed=0;
  for(const [name,[start,count]] of Object.entries(m.parts)){
    const w=name.endsWith('ribbed sock')?32:name.endsWith('quadriceps + calf')?24:0;
    if(!w || count!==2*w*(w===32?17:7))continue;
    // Each strip in the studio mesh is a list of quads. The next
    // strip shares only its first ring with this one. Sorting by angle
    // also works after Meshopt rotates individual triangle indices.
    let prior;
    for(let j=3*start;j<3*(start+count);j+=6*w){
      const strip=new Set(index.subarray(j,j+6*w));
      if(strip.size!==2*w)break;
      if(!prior){
        prior=new Set([...strip].sort((a,b)=>(w===32?1:-1)*(P[3*a+1]-P[3*b+1])).slice(0,w));
        correct([...prior]);
      }
      const row=[...strip].filter(i=>!prior.has(i));
      if(row.length!==w)break;
      correct(row);
      prior=new Set(row);
    }
    function correct(row) {
      let a=row[0],b=a,low=P[3*a+1],high=low;
      for(const i of row){
        if(P[i*3+2]>P[a*3+2])a=i;
        if(P[i*3+2]<P[b*3+2])b=i;
        low=Math.min(low,P[3*i+1]);
        high=Math.max(high,P[3*i+1]);
      }
      if(high-low<.0002)return;
      const cx=.5*(P[3*a]+P[3*b]),cz=.5*(P[3*a+2]+P[3*b+2]),dir=Math.sign(cx);
      const angle=i=>(Math.atan2(dir*(P[3*i]-cx),P[3*i+2]-cz)+2*Math.PI+Math.PI/w)%(2*Math.PI);
      row.sort((i,j)=>angle(i)-angle(j));
      if(row[0]!==a||row[w/2]!==b)return;
      // The entire medial arc must still agree on a single height.
      for(let j=w/2;j<w;j++)if(Math.abs(P[3*row[j]+1]-high)>.0002)return;
      for(let j=1;j<w/2;j++){
        const i=row[j],k=row[w-j];
        if(P[3*i+1]>=high-.0002)continue;
        P[3*i]=2*cx-P[3*k];P[3*i+1]=high;P[3*i+2]=P[3*k+2];
        for(let l=0;l<3;l++){
          ref[4*i+l]=Math.round(P[3*i+l]*14000);
          N[4*i+l]=l?N[4*k+l]:-N[4*k+l];
        }
        changed++;
      }
    }
  }
  return changed;
}
