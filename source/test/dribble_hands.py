"""Follow all 20 live dribblers through a bounce, a turn and a deceleration.

Use DRIBBLE_FULL=1 to repeat both hands and three rates for every rig.
Track actual finger angles and skinned hand clearance in the practice camera.
"""
import asyncio
import os
from itertools import product

from hand_surface import HAND_SURFACE
from play import G
from receive_low import SEED

DRILL = """([index,hz,hand])=>{
 const g=__g,I=g.inp,dt=1/hz,t=+(index>=10),k=index%10,r=g.roster[t],a=g.roster[0],p=r[k],old=a[2];
 """ + HAND_SURFACE + """
 resetRandom(7+index);
 a[2]=p;r[k]=old;p.team=0;
 try{
   g.startPractice(false);
   const A=p.A,b=A.body,bl=A.bl,D=b.D;
   Object.assign(I,{x:0,z:0,mag:0,sprintHeld:false});
   g.tick(26);A.hand=hand;bl.h=hand;
   const rates=[],wrists=[],seen=new Set(),probe=[];
   let before,closed=0,contact=0,free=0,overlap=0,gap=0;
   for(let n=0;n<hz*2.5;n++){
     I.x=n<hz?1:-.45;I.z=n<hz?0:(hand?1:-1);I.mag=n<1.6*hz?.44:.12;
     g.tick(1,dt);
     if(!bl.on || bl.m!=='drib'){before=null;continue}
     const h=bl.fly?bl.to:bl.h,j=h?52:36,f=b.fp[h],q=D.slice(j,j+4);
     if(before && before.h===h && n>=.12*hz){
       const peak=Math.max(...before.angles.map((v,i)=>Math.abs(v-f[i])));
       const dot=Math.abs(q.reduce((s,x,i)=>s+x*before.q[i],0));
       rates.push(peak*hz);
       wrists.push(2*Math.acos(Math.min(1,dot))*hz);
       if(Math.max(...f.slice(8,12))>1.5)closed++;
       seen.add(h);
       if(bl.fly)free++;else contact++;
       if(!bl.fly || A.handContact(h,probe)<.14){
         const d=fingerDistance(h);
         overlap=Math.max(overlap,-d.near);
         if(!bl.fly)gap=Math.max(gap,d.far);
       }
     }
     before={h,q,angles:f.slice(0,13)};
   }
   return {model:p.model,hz,contact,free,rates,wrists,closed,overlap,gap,hands:[...seen]};
 }finally{a[2]=old;r[k]=p;p.team=t}
}"""


async def main():
    os.environ['INIT'] = SEED
    full = os.environ.get('DRIBBLE_FULL') == '1'
    rates, wrists, rows = [], [], []
    async with G(port=8919, q='manual&fast&pr=.4&norender&botinput&seed=7', size=(844,390)) as game:
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)', timeout=110000)
        for i in (2,8,4,0,7,11,16,19,1,3,5,6,9,10,12,13,14,15,17,18):
            cases = product((30,60,120),(0,1)) if full else [((120,30,60)[i%3],i%2)]
            for hz, hand in cases:
                row = await game.ev(DRILL, [i,hz,hand])
                rates.extend(row.pop('rates'))
                wrists.extend(row.pop('wrists'))
                rows.append(row)
                print(row)
        assert not game.err, game.err
    assert len({r['model'] for r in rows}) == 20
    assert {h for r in rows for h in r['hands']} == {0,1}
    assert all(r['free'] > 0 and r['contact'] > 0 for r in rows)
    rates.sort()
    wrists.sort()
    print(len(rates), 'frames, peak finger speed P95/max rad/s',rates[int(.95*len(rates))],max(rates))
    print('Wrist P95/max rad/s', wrists[int(.95*len(wrists))],max(wrists))
    print('Closed',sum(r['closed'] for r in rows),'max overlap/gap mm',
          max(r['overlap'] for r in rows)*1000,max(r['gap'] for r in rows)*1000)
    assert not any(r['closed'] for r in rows)
    assert rates[int(.95*len(rates))] < 10 and max(rates) < 20
    assert wrists[int(.95*len(wrists))] < 25
    for row in rows:
        assert row['gap'] < .005 and row['overlap'] < .009, row


if __name__ == '__main__':
    asyncio.run(main())
