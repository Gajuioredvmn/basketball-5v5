"""Check both levels of detail and contact geometry for all roster models."""
import asyncio
from play import G

CHECK = r'''() => __g.roster.flat().map(p => {
  const b=p.A.body, c=b.c, {base, headScale}=c.build, A=c.geo0.attributes;
  const v=A.position.array, old=A.aPattern.array;
  const chin=b.mat.userData.u.uF.value[5].z;
  const neck=(x, y)=>y-(x[22]+x[34])*.5;
  const span=(x,h)=>Math.hypot(...[0,1,2].map(d=>x[3*h+d]-x[3*h+3+d]));
  const arm=(x,h)=>span(x,h)+span(x,h+1);
  const report=(x,s)=>[c.H/((c.H-chin)*s),100*neck(x,c.H-(c.H-chin)*s),
    100*(x[21]-x[33]),50*(arm(x,7)+arm(x,11))].map(v=>+v.toFixed(2));
  // Hu's new wrist, calf and ankle transitions were sculpted in Blender.
  // Compare untouched donor surfaces at the fingers and soles on that rig.
  const pilot=!!c.build.parts;
  let fingerVertices=0, shoeVertices=0;
  let top=-1, sole=1, wrist=0, delta=0;
  for(let i=0;i<v.length;i+=3) {
    const j=i/3*4;
    top=Math.max(top,v[i+1]); sole=Math.min(sole,v[i+1]);
    const k=c.J0[j];
    if(c.W0[j]>200 && (k===9 || k===13 || k>=24)) {
      const w=k===9 || (k>=24 && k<34)?27:39;
      if (pilot && Math.hypot(v[i]-c.jp[w],v[i+1]-c.jp[w+1],v[i+2]-c.jp[w+2])<.10) continue;
      fingerVertices++;
      for(let d=0;d<3;d++) wrist=Math.max(wrist,Math.abs(v[i+d]-c.jp[w+d]-old[j+d]/14000+base[w+d]));
    }
    if(v[i+1]<(pilot ? .215 : .50)) {shoeVertices++; for(let d=0;d<3;d++)delta=Math.max(delta,Math.abs(v[i+d]-old[j+d]/14000));}
  }
  let knuckle=1, tip=1;
  for(let k=24;k<44;k+=2){
    const len=j=>Math.hypot(...c.off.subarray(3*j,3*j+3));
    knuckle=Math.min(knuckle,len(k));
    tip=Math.min(tip,len(k+1));
  }
  return {knuckle,tip,fingerVertices,shoeVertices,id:p.num+p.team*100, before:report(base,1),after:report(c.jp,headScale),
    lod:A.position===c.geo1.attributes.position, top:top-c.H,sole,wrist,delta};
})'''


async def main():
    async with G(q='manual&fast&pr=.4&norender&botinput',size=(400,240)) as g:
        rows=await g.ev(CHECK)
        assert len(rows)==20 and not g.err
        for row in rows:
            print(row['id'],row['before'],row['after'],[round(1000*row[k],3) for k in ('top','sole','wrist','delta')])
        for row in rows:
            assert row['fingerVertices']>20 and row['shoeVertices']>20, row
            assert row['knuckle']>.07 and row['tip']>.012, row
            assert row['lod'] and abs(row['top'])<.001 and abs(row['sole'])<.002, row
            assert row['wrist']<.001 and row['delta']<.0001, row
            heads, neck, shoulders, arm = row['after']
            assert 7.3 < heads < 8.2 and 10 < neck < 16, row
            assert shoulders >= row['before'][2] and arm >= row['before'][3], row


if __name__ == '__main__':
    asyncio.run(main())
