"""Track visible wrist angles from the game skeleton, including both benches.

No access to the wrist filter or its state. A rolling 1/6 second window
counts only when the player was free throughout and the forearm swung >20°.
"""
import asyncio
import os

from play import G
from passing import START
from receive_low import SEED


TRACE = """hz=>{
 const g=__g,frames=Math.round(hz/6),rad=180/Math.PI;
 const track=new Map(),speeds=[];
 let swings=0,staticCount=0;
 const turn=([x,y,z,w],[a,b,c])=>{
   const u=2*(y*c-z*b),v=2*(z*a-x*c),r=2*(x*b-y*a);
   return [a+w*u+y*r-z*v,b+w*v+z*u-x*r,c+w*r+x*v-y*u];
 };
 const clip=x=>Math.max(-1,Math.min(x,1));
 for(let n=0;n<4*hz;n++){
   if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/hz)}
   g.tick(1,1/hz);
   for(const p of g.players)for(let h=0;h<2;h++){
     const a=p.A,k=p.model+'/'+h;
     if(!track.has(k))track.set(k,[]);
     const samples=track.get(k);
     if(a.an.act || a.bl.on || a.hook?.[h] || a.an.ov?.gs || a.fp[h] ||
        a.last[h][6]>=.1 || a.rw[h]>=.1 || a.reach[h] || a.receiveT ||
        a.snapT || a.fix || a.rim || a.passFinish || a.fold || a.seat ||
        a.scoreAge!=null && a.scoreAge<3 || a.hands?.[h] && a.hands[h]!=='relax'){
       samples.length=0;
       continue;
     }
     const D=a.body.D,j=h?52:36,s=h?-1:1;
     const arm=turn(D.subarray(j-4,j),[s,0,0]);
     const [x,y,z]=turn([-D[j],-D[j+1],-D[j+2],D[j+3]],arm);
     const flex=rad*Math.atan2(y,x*s),dev=rad*Math.asin(clip(z));
     samples.push({arm,flex,dev});
     if(samples.length<=frames)continue;
     const first=samples.shift(),prev=samples.at(-2);
     const rate=hz*Math.hypot(flex-prev.flex,dev-prev.dev);
     if(!Number.isFinite(rate))throw Error(k+' invalid wrist angle');
     speeds.push(rate);
     if(rad*Math.acos(clip(arm.reduce((s,v,i)=>s+v*first.arm[i],0)))<=20)continue;
     swings++;
     const span=key=>{
       let lo=first[key],hi=lo;
       for(const t of samples){lo=Math.min(lo,t[key]);hi=Math.max(hi,t[key])}
       return hi-lo;
     };
     if(Math.hypot(span('flex'),span('dev'))<1.5)staticCount++;
   }
 }
 return {models:g.players.map(p=>p.model),speeds,swings,staticCount};
}"""


async def main():
    os.environ['INIT'] = SEED
    async with G(port=8939, q='auto&manual&fast&norender&seed=7', size=(844, 390)) as game:
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)', timeout=110000)
        for hz in (30, 60, 120):
            models = set()
            speeds = []
            swings = stuck = 0
            for _ in range(2):
                await game.ev('()=>resetRandom(117)')
                assert (await game.ev(START))[0] == 'live'
                result = await game.ev(TRACE, hz)
                models.update(result['models'])
                speeds.extend(result['speeds'])
                swings += result['swings']
                stuck += result['staticCount']
                # Reserves are ordered by the same five positions.
                await game.ev('()=>{for(const r of __g.roster)r.push(...r.splice(0,5))}')
            assert len(models) == 20 and swings > 200, (models, swings)
            speeds.sort()
            p95 = speeds[int(.95 * len(speeds))]
            print(f'{hz} Hz: {stuck}/{swings} stiff windows, P95 {p95:.1f}, peak {max(speeds):.1f} deg/s')
            assert stuck < .05 * swings and p95 < 300 and max(speeds) < 360
        assert not game.err, game.err


if __name__ == '__main__':
    asyncio.run(main())
