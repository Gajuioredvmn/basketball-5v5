"""Mirror a low, contested bounce pass. Measure both palm centre and skinned pads."""
import asyncio
import json
import os
from lob_roster import SWAP
from passing import START, SETUP
from play import G

# Repeat the same pass and the same handoff from reach to hold on each build.
SEED = """window.resetRandom=(seed=7)=>{
  let s=seed*7919+1;
  Math.random=()=>{
    s=(s+0x6D2B79F5)|0;
    let t=Math.imul(s^s>>>15,1|s);
    t=t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
};resetRandom()"""

TRACE = """([hz,seed])=>{
  resetRandom(seed);
  const g=__g,q=g.teams[0][4],b=g.ball,dt=1/hz;
  for(const p of g.teams.flat()){
    const a=p.A;
    if(a.seat || a.fold || a.fw || a.sl) throw Error('Bench pose on court: '+p.model);
  }
  let got=-1,kind,bounced=false,loose=false;
  const palm=[],pad=[];
  for(let i=0;i<2.58*hz;i++){
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    g.tick(1,dt);
    if(b.state==='pass'&&b.pass){
      kind=b.pass.kind;
      if(b.pass.bounced)bounced=true;
    }
    if(!kind)continue;
    if(got<0 && b.state==='loose')loose=true;
    if(b.holder===q && got<0)got=i;
    if(got<0)continue;
    if(i-got<Math.ceil(.10*hz)){
      if(b.holder!==q)throw Error('Lost possession during the catch');
      const a=q.A;
      const dist=[0,1].map(h=>{
        const v=[];a.palm(h,v);
        return Math.hypot(v[0]-b.pos.x,v[1]-b.pos.y,v[2]-b.pos.z);
      });
      const near=Math.min(a.handContact(0,[],null,b.pos),a.handContact(1,[],null,b.pos));
      palm.push(Math.round(1000*Math.min(...dist)));
      pad.push(Math.round(1000*(near-.12)));
    }
    if(i-got>hz*.18)break;
  }
  return {model:q.model,kind,got,bounced,loose,palm,pad}
}"""


async def main():
    os.environ['INIT']=SEED
    async with G(port=8879,q='manual&fast&pr=.35&botinput&norender&seed=7',size=(844,390)) as g:
        assert (await g.ev(START))[0]=='live'
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)', timeout=110000)
        for hz in (30,60,120):
            rows=[]
            for i in [4,0,1,2]+([3,*range(5,20)] if hz==30 else []):
                model,_,_=await g.ev(SWAP,i)
                try:
                    for side in (1,-1):
                        await g.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",7+i)
                        drill=SETUP.replace('const s=S.attack[0];',f'const s={side};S.attack=[s,-s];')
                        drill=drill.replace('s*4.4,-2.6','s*4.4,-2.6*s').replace('h.pos.z+.2','h.pos.z+.2*s')
                        await g.ev(drill,'passB')
                        r=await g.ev(TRACE,[hz,7+i])
                        assert r['model']==model and r['kind']=='passB' and r['bounced'],r
                        print(json.dumps(dict(r,hz=hz,side=side,i=i)),flush=True)
                        rows.append(r)
                finally:
                    await g.ev(SWAP,i)
            held=[r for r in rows if r['palm']]
            # A missed pass is not a handoff. Keep misses visible, so
            # deferring a catch cannot make its high-distance frames vanish.
            assert len(held)>=len(rows)*.6 and all(r['palm'] or r['loose'] for r in rows),rows
            for r in held:
                assert len(r['palm'])==hz//10 and r['palm'][0]<=170,r
                assert max(r['pad'][1:])<=30 and min(r['pad'][1:])>=-60,r
            if hz==30:
                # Original two low, one-hand traps: palm peaks 198 and 221 mm.
                # Check the contact frame as well as the supporting hand after it.
                # q7 and q4 coming off the bench (roster slots 8 and 16)
                # must also have both arms available for the first pass.
                for index in (3,6,16,32):
                    r=rows[index]
                    assert r['palm'] and max(r['palm'])<=175 and max(r['pad'][1:])<=10,r
            print(hz,'Hz',len(held),'caught, peak palm / positive gap after handoff (mm)',
                  max(max(r['palm']) for r in held),max(max(r['pad'][1:]) for r in held))
        assert not g.err,g.err


if __name__=='__main__':
    asyncio.run(main())
