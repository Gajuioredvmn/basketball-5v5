"""Run the off-ball motion matcher for both teams, including substitutes."""
import asyncio
import os

from play import G
from receive_low import SEED

TRACE = """hz=>{
 const g=__g,hands=[];
 for(const p of g.roster.flat()){
   const a=p.A,an=a.an,sim=an.sim,dir=p.team?1:-1;
   if(an.act)an.endAct();
   if(a.bl.on)a.drop();
   an.ov=null;an.pin=null;a.hands=null;a.fold=null;a.seat=null;an.reaction=null;
   g.setPos(p,-dir*8,0,dir*Math.PI/2);
   a.setMode('ready');
   Object.assign(an.goal,{vx:dir*5.8,vz:0,yaw:dir*Math.PI/2,tx:null,tz:null});
   const pair=[[],[]];
   for(let n=0;n<1.8*hz;n++){
     a.update(1/hz);
     if(n<hz*.7 || dir*sim.vx<4.9)continue;
     for(let h=0;h<2;h++){
       const b=a.body,e=(h?12:8)*3,f=b.fp[h];
       // Elbow offset from its shoulder along the running direction.
       const lead=dir*(b.P[e]-b.P[e-3]);
       pair[h].push([dir*sim.vx,lead,f[1],f[4],f[7],f[12],...f.slice(8,12)]);
     }
   }
   hands.push(...pair);
 }
 return hands;
}"""


async def main():
    os.environ['INIT'] = SEED
    async with G(port=8921, q='auto&manual&fast&norender&seed=7', size=(844, 390)) as game:
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)', timeout=110000)
        for hz in (60, 30, 120):
            hands = await game.ev(TRACE, hz)
            assert len(hands) == 40
            front, back = [], []
            peak = 0
            for hand in hands:
                assert len(hand) >= .8*hz and max(frame[0] for frame in hand) > 5
                for speed, lead, thumb, index, little, spread, *_ in hand:
                    assert .3 < index < little < 1.12 and thumb < .03 and 0 < spread < .035
                    if lead > -.06:
                        front.append(index)
                    if lead < -.175:
                        back.append(index)
                for prev, now in zip(hand, hand[1:]):
                    peak = max(peak, *(abs(x-y)*hz for x, y in zip(prev[2:], now[2:])))
            gain = sum(front)/len(front)-sum(back)/len(back)
            print(f'{hz} Hz, {len(hands)} hands, forward curl +{gain:.3f} rad, peak {peak:.2f} rad/s')
            assert gain > .05 and peak < 4
        assert not game.err, game.err


if __name__ == '__main__':
    asyncio.run(main())
