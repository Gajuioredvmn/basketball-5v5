"""A help defender tips an alley-oop. Only a recovery can earn the steal."""
import asyncio
import os

from receive_low import G, SEED, SETUP, START

# Freeze the other four defenders to isolate a rotating weak-side defender.
# Use the same lob and contest as live play. Control only the recovery.
warm,split,_=SETUP.partition("    if(kind==='oop')g.lobPass(h,q);")
assert split
PLAY=(warm.replace('kind=>{','([hz,side,x0,z0,dest,rx,rz,role,seed])=>{const kind="oop";')
      .replace('const s=S.attack[0];','const s=side;S.attack=[s,-s];')
      .replace('s*4.4,-2.6','s*4.4,-2.6*s')
      .replace('h.pos.z+z','h.pos.z+s*z'))+r"""
  // A centre cutting across the lane and a wing stunting in from
  // the other side. Both have to close legally, jump and touch the lob.
  g.setPos(q,s*rx,s*rz,-s*1.57);
  const v=g.teams[1][role];
  g.setPos(v,s*x0,s*z0,-s*Math.PI/2);
  for(const p of g.players)if(p!==q && p!==v){
    p.noGrabT=5;p.stealCD=5;p.scripted={x:p.pos.x,z:p.pos.z};
  }
  g.pbpReset();window.__cast=[];
  resetRandom(seed);g.lobPass(h,q);
  const b=g.ball,ps=b.pass,t=ps.cov?.q;
  if(t!==v)return null;
  const state=()=>[t.st.stl,h.st.tov,S.stats[t.team].stl,S.stats[h.team].tov];
  const before=state(),diff=()=>state().map((n,k)=>n-before[k]);
  const calls=()=>__cast.filter(c=>/(?:^|\+)(?:stl|qpoke|qcut|int|cut)[:.]/.test(c[2])).map(x=>x[2]);
  for(let i=0;i<hz*2;i++){
    g.tick(1,1/hz);
    if(b.state==='pass')continue;
    if(b.state!=='loose' || b.lastTeam!==t.team || !ps.cov?.j)return null;
    const gap=Math.min(t.A.handContact(0,[],null,b.pos),t.A.handContact(1,[],null,b.pos))-.12;
    const loose=diff(),prior=calls(),clear=!q.dunk&&!q.oop&&!q.A.bl.on&&!q.A.fix&&!q.A.rim;
    if(dest===2)g.outOfBounds(b.pos.x,7.8,b.lastTeam);
    else g.giveBall(dest===3?t:g.teams[dest][1],'loose');
    const take=diff(),poss=S.poss;
    for(let i=0;i<Math.ceil(hz*.90);i++)g.tick(1,1/hz);
    return {model:t.model,hz,side,dest,loose,prior,take,poss,clear,calls:calls(),gap:Math.round(gap*1000)};
  }
  return null;
}"""


async def main():
    os.environ['INIT']=SEED
    async with G(port=8957,q='manual&fast&clubs=4,5&botinput&norender&pr=.5&seed=7',
                 size=(818,382)) as g:
        assert (await g.ev(START))[0]=='live'
        for hz in map(int,os.environ.get('TIP_LOB_HZ','30,60,120,144,240').split(',')):
            for side in (1,-1):
                # The block clip can miss by a fingertip as the players
                # settle. Vary the starting point until there is a real tip.
                dest=0
                cuts = ([(10.013,-.429,4,42,11.779,-.150),
                         (10.013,-.429,4,42,11.644,-.095)] if side>0 else
                        [(9.999,.248,2,9,12.244,.432),
                         (10.425,1.493,4,36,11.482,1.013),
                         (11.018,1.117,4,40,11.690,.748),
                         (10.067,.831,3,118,12.023,.942)])
                for i in range(36*len(cuts)):
                    rx,rz,role,seed,x0,z0=cuts[i%len(cuts)]
                    j=i//len(cuts)
                    x=x0+(0,.045,-.045,.09,-.09,.135)[(j//4)%6]
                    z=z0+(0,.055,-.055,.11)[j%4]
                    await g.ev('n=>{resetRandom(n);__g.newGame();__g.S.introT=99}',37)
                    r=await g.ev(PLAY,[hz,side,x,z,dest,rx,rz,role,seed])
                    if r is None:
                        continue
                    print(r,flush=True)
                    changed=dest in (1,3)
                    assert r['clear'] and abs(r['gap'])<=4,r
                    assert not r['prior'] and r['loose']==[0]*4,r
                    assert r['take']==[int(changed)]*4 and r['poss']==int(changed),r
                    assert len(r['calls'])==int(changed),r
                    dest+=1
                    if dest==4:
                        break
                assert dest==4,(hz,side,dest)
        assert not g.err,g.err


if __name__=='__main__':
    asyncio.run(main())
