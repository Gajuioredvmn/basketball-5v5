"""Frame the host's airborne ball on a delayed, interpolating handset."""
import asyncio, os
from receive_low import SEED
from online_pair import Pair
from aishot import RESET
FORM=r"""([sign,wing,kind])=>{
 __g.S.attack=[-sign,sign];
""" + RESET + """
 Object.assign(S,{goal:null,ib:null,tip:null,ft:null});
 g.resetPossession(1,'man',null);
 const p=off[0],q=off[1];
 off.forEach((u,i)=>at(u,3+i,3-i*1.35));
 def.forEach((u,i)=>at(u,14+i,4-i*2));
 if(kind==='pass'){
   at(p,1.42,4.95*wing);
   at(q,7.08,-3.97*wing);
 }else at(p,8.9,4.6*wing);
 g.humans[0].p=p;g.ctrl=def[0];
 g.giveBall(p,'pass');window.np={p,q,kind};
 return p.model;
}"""
START=r"""()=>{
 const g=__g,{p,q,kind}=np;
 if(kind==='pass')g.doPass(p,q);
 else {p.forceMake=kind==='make';g.startShot(p,'jump')}
}"""
OBS=r"""
 g.camStep(1/60);
 const b=g.ball, c=g.camera, l=g.LINK.lens;
 const bound=p=>{
   const {x,y,z}=p.clone().project(c);
   return (z>0&&z<1)?Math.max(Math.abs(x),Math.abs(y)):9;
 };
 const turn=window.last?60*last.angleTo(c.quaternion):0;
 window.last=c.quaternion.clone();
 if(window.obs&&g.S.phase==='live')
   obs.push({state:b.state,ball:bound(b.pos),foot:b.holder?bound(b.holder.pos):0,turn,
     from:l.from?.model,shooter:l.shooter?.model,t:l.t,lead:l.tgt.x,wing:l.tgt.z});
"""

async def test():
    lag=int(os.getenv("NET_LAG",45))
    async with Pair(port=int(os.getenv("PORT",8975)), size=(568,320),
                    q='manual&fast&norender&botinput&pr=.4&q=600&seed=7') as P:
        for page in P.p:
            await page.evaluate('()=>{'+SEED+'}')
        await P.g.evaluate("""()=>{
            document.querySelector('#setBtn').click();
            document.querySelector('[data-s=view] [data-v=follow]').click();
            document.querySelector('#setClose').click();
        }""")
        await P.start(teams=[1],lag=lag)
        for _ in range(53):
            await P.step(6,'',OBS)
        total=0
        for side in (1,-1):
            for wing in (1,-1):
                for kind in ('pass','make','miss'):
                    model=await P.h.evaluate(FORM,[side,wing,kind])
                    # Flush old packets before cutting to the staged formation.
                    for _ in range(7):
                        await P.step(5,'',OBS)
                    await P.g.evaluate('()=>{__g.CAM.cut=true;window.last=null;window.obs=[]}')
                    await P.h.evaluate(START)
                    for _ in range(30 if kind=='pass' else 39):
                        await P.step(4,'',OBS)
                    data=await P.g.evaluate('()=>obs')
                    passing=kind=='pass'
                    flight=[r for r in data if r['state']==('pass' if passing else 'shot')]
                    assert len(flight)>15,(kind,side,wing,model,len(flight))
                    for r in flight:
                        assert r['ball']<.9 and r.get('from' if passing else 'shooter')==model,r
                    if passing:
                        assert all(abs(r['lead'])<=15 and abs(r['wing'])<=8 for r in flight)
                    else:
                        assert flight[-1]['t']>flight[0]['t']+.3,(flight[0],flight[-1])
                    edge=max(r['foot'] for r in data)
                    pan=max(r['turn'] for r in data)
                    print(kind,side,wing,len(flight),round(edge,3),round(pan,3))
                    assert edge<.98 and pan<3.6,(kind,side,wing,edge,pan)
                    total+=len(flight)
        print(total,'airborne frames matched on delayed guest')
        assert not P.err,P.err

if __name__=='__main__':
    asyncio.run(test())
