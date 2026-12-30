"""Render the real match cut at two scales. Guard against a broad white
film over the upper arms, featureless faces or lost skin reflections."""
import asyncio
import os
import base64
from pathlib import Path

from play import G
from sweat_roster import ROSTER


CHECK = r"""save=>{
  const w=224, h=216, lod=2, dy=-.165, view=[.52,.14,1.8];
""" + ROSTER + r"""
  for(const {b} of tiles)if(!b.m2?.visible)throw Error('Missing match cut');
  const dry=read(0,0,'dry'), wet=read(.9,0,'wet');
  cam.fov=49; cam.updateProjectionMatrix();
  view.splice(0,3,-.26,.24,1.8);
  const wide=read(.63,.37,'wide');
  const lum=(a,k)=>.25*a[k]+.6*a[k+1]+.15*a[k+2];
  const rows=tiles.map(({x,y},i)=>{
    const at=(u,v)=>4*((y+h-1-v)*W+x+u);
    // Central face region at both distances. Avoid the outline, where
    // a player against a plain background would appear artificially sharp.
    function contrast(frame,left,right,top,bottom){
      let sum=0;
      for(let v=top;v<bottom;v++)for(let u=left;u<right;u++){
        const k=at(u,v);
        sum+=.5*Math.hypot(lum(frame,k+4)-lum(frame,k-4),
                          lum(frame,k+W*4)-lum(frame,k-W*4));
      }
      return sum/((bottom-top)*(right-left));
    }
    // Use the dry image to find skin on either side of the jersey.
    // Measure change at the same pixel; do not compare players' skin tones.
    const arms=[6,167].map(left=>{
      const delta=[];
      for(let v=70;v<116;v++)for(let u=left;u<left+47;u++){
        const k=at(u,v);
        if(dry[k]-dry[k+2]>19&&dry[k+1]>45&&dry[k]>60)
          delta.push(lum(wet,k)-lum(dry,k));
      }
      return delta;
    });
    return {id:roster[i].model,arms,near:contrast(wet,93,126,10,53),
            far:contrast(wide,103,120,62,82)};
  });
  return {rows,images};
}"""


async def main():
    sheets = os.environ.get('COURT_SHEETS')
    async with G(port=8931, q='manual&fast&norender&pr=1&seed=7', size=(844, 390)) as game:
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)', timeout=110000)
        result = await game.ev(CHECK, bool(sheets))
        assert not game.err, game.err
    if sheets:
        folder = Path(sheets)
        folder.mkdir(parents=True, exist_ok=True)
        for name, data in result['images'].items():
            (folder / f'court-{name}.jpg').write_bytes(base64.b64decode(data))
    rows = result['rows']
    assert len(set(row['id'] for row in rows)) == 20
    for row in rows:
        assert min(map(len, row['arms'])) > 100, row['id']
        assert row['near'] > 8 and row['far'] > 12, row['id']
    for side in [0, 1]:
        # A single player can disappear into a roster average. The top
        # five percent may still contain small, very bright reflections.
        def peak(row):
            arm = sorted(row['arms'][side])
            return arm[int(.95 * len(arm))]
        worst = max(rows, key=peak)
        print(f"brightest arm {side}: {worst['id']} P95 {peak(worst):.1f}/255")
        assert peak(worst) < 48, worst['id']
        # Wet skin absorbs diffuse light. Even on light skin at
        # least some arm pixels should still catch the overhead lamps.
        for row in rows:
            assert peak(row)>0, (row['id'], side, peak(row))
        values = sorted(d for row in rows for d in row['arms'][side])
        p95 = values[int(.95*len(values))]
        print(f'arm {side}, {len(values)} samples, P95 increase {p95:.1f}/255')
        # Keep local sparkles. A broad reflective coating spills past
        # the upper five percent even when individual beads are unresolved.
        assert 4 < p95 < 19, p95
    print('Both arms and both face scales checked on 20 match models')


if __name__ == '__main__':
    asyncio.run(main())
