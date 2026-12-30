"""The referee and shooter should stay in the same shot on a delayed guest."""
import asyncio
import os
from ft_return import RETURN, SEED
from online_pair import Pair
setup, sep, _ = RETURN.partition(' const feed={')
assert sep
INIT=setup+r"""
 g.CU.q.length=0;
 window.rec=[];window.k=0;g.CAM.cut=true;
 return g.refs.indexOf(r)
}"""
HOST=r"""
 if(++window.k===24)g.S.ft.t=4.55;
"""
OBS=r"""
 const f=g.S.ft,b=g.ball;
 g.camStep(1/60);
 if(!f || !f.shooter || !window.rec)return;
 const c=g.camera,q=f.shooter,r=g.refs[ri];
 const proj=p=>{const w=p.clone().project(c);return (w.z>-1&&w.z<1)?Math.max(Math.abs(w.x),Math.abs(w.y)):9};
 const head=p=>b.pos.clone().fromArray(p.A.body.P,15);
 const edge=Math.max(...[b.pos,head(r),head(q),r.pos,q.pos,...[0,1].map(h=>b.pos.clone().fromArray(r.A.palm(h,[])))].map(proj));
 const s=Math.abs(head(q).project(c).y-q.pos.clone().project(c).y);
 rec.push({stage:f.stage,height:b.pos.y,to:!!f.b?.to,serve:!!f.b?.serve,
    cam:[...c.position.toArray(),c.fov],edge,scale:s/2});
"""

async def test():
    lag=int(os.getenv('NET_LAG',45))
    size=tuple(map(int,os.getenv('FT_VIEW','844,390').split(',')))
    async with Pair(port=int(os.getenv('PORT',8979)),size=size,
                    q='manual&fast&norender&botinput&pr=.4&q=600&seed=7') as P:
        for page in P.p:
            await page.evaluate('()=>{'+SEED+';__g.renderer.render=()=>{}}')
        await P.start(teams=[1],lag=lag)
        for _ in range(56):
            await P.step(6)
        for side in (1,-1):
            for follow in (False,True):
                await P.g.evaluate("""v=>{
                    document.querySelector('#setBtn').click();
                    const all=document.querySelectorAll('[data-s=view] [data-v]');
                    const b=Array.from(all).find(p=>(p.dataset.v==='follow')===v);
                    b.click();document.querySelector('#setClose').click()
                }""",follow)
                ri=await P.h.evaluate(INIT,[60,side,follow,False])
                for page in P.p:
                    await page.evaluate('i=>{window.ri=i;window.rec=[]}',ri)
                for _ in range(53):
                    await P.step(4,HOST+OBS,OBS)
                    if await P.g.evaluate("()=>rec.filter(r=>r.stage==='aim').length>24"):
                        break
                h,g=[await p.evaluate('()=>rec')for p in P.p]
                air=[r for r in h if r['to']]
                assert len(air)>31,(side,follow,len(air),h[-1])
                c=air[0]['cam']
                def drift(r):
                    return max(abs(a-b) for a,b in zip(c,r['cam']))

                for key,data in [('host',h),('guest',g)]:
                    # No gesture-only camera test. Verify the floor,
                    # both heads, the feet and the official's palms
                    # with the ball already in flight in each tab.
                    low=min(range(len(data)),key=lambda j:data[j]['height'])
                    floor=data[low]['height']
                    arc=data[low-18:low+19]
                    aim=next(i for i,r in enumerate(data) if r['stage']=='aim')
                    lock=sum(drift(r)<.08 for r in data)
                    error=max(drift(r) for r in arc)
                    edge=max(r['edge'] for r in arc)
                    scale=min(r['scale'] for r in arc)
                    print(side,follow,key,lock,round(floor,3),round(error,3),
                          round(scale,3),round(edge,3),flush=True)
                    assert .119<=floor<=.132,(floor,lag,side,follow)
                    assert len(arc)==37 and lock>=56 and error<.08 and edge<.94
                    assert all(drift(r)<.08 for r in data[low-18:aim+3])
                    assert drift(data[-1])>.4,'stuck on delivery at the meter'
        assert not P.err,P.err
if __name__=='__main__':
    asyncio.run(test())
