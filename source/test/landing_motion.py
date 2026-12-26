"""Follow a dunk from rim release through landing and a scored shot into the first turn."""
import asyncio,json,os,sys
from pathlib import Path
from finish_motion import DRILL
from pair_court import G,JS,probe

# Use the production controls to start a retreat as soon as the basket counts.
ACTION=DRILL.replace('++landed>21','++landed>(kind==="set"?112:28)').replace(
    'step(); I.b1Up=I.b4Down=false;',
    '''if(kind==='set' && p.A.scoreAge>.2){I.x=-.94;I.z=.34;I.mag=1}
     step(); I.b1Up=I.b4Down=false;''')
TAKE=ACTION+r"""
window.traceLanding=([sid,kind,mesh])=>{
  const T=g.THREE,rows=[];
  let start=null,hand,drop,contact=0,checked=0;
  const mark=drill(g,sid,kind,(p,q,k)=>{
    const A=p.A,{P,D,c,fp}=A.body;
    if(p.unhook && drop==null){drop=k;hand=p.dunk.hand}
    if(start==null && (drop!=null || kind==='set' && A.scoreAge!=null))start=k;
    if(mesh && (start!=null || p.action==='hang' || p.action==='shoot')){
      g.render(1/60);
      if(start!=null){
        checked++;
        if(sample(p).self)contact++;
      }
    }
    if(start==null)return;
    if(!P.every(Number.isFinite)||!D.every(Number.isFinite))throw Error('invalid pose');
    const hands=[0,1].map(h=>{
      const i=h?11:7,j=i+2;
      const v=k=>new T.Vector3().fromArray(P,k*3),q=new T.Quaternion().fromArray(D,4*j);
      const palm=new T.Vector3(h?-1:1,0,0).applyQuaternion(q);
      const foot=h?20:16;
      const prev=rows.at(-1)?.hands[h];
      const toe=v(foot+1);toe.y-=c.toeY;
      const planted=A.an.feet[h].lock && toe.y<.018;
      return {bend:v(j).sub(v(j-1)).angleTo(palm)*180/Math.PI,
        turn:prev?prev.q.angleTo(q)*180/Math.PI:0,q,
        toe,planted,slip:planted && prev?.planted?Math.hypot(toe.x-prev.toe.x,toe.z-prev.toe.z):0,
        finger:fp[h][7],grip:A.last[h][6],reach:A.rw[h],held:!!A.reach[h]};
    });
    rows.push({f:k-start,hands,age:A.scoreAge,act:p.action,air:p.jy,dunk:!!p.dunk,
      locked:!!A.hook?.some(Boolean),fix:!!A.fix,ball:A.bl.on,vel:p.vel.x});
  });
  for(const row of rows)for(const h of row.hands){delete h.q;delete h.toe}
  return {sid,kind,mark,hand,rows,checked,contact};
};
"""
async def main():
    mesh='--mesh' in sys.argv
    os.environ.setdefault('INIT','{let n=612;Math.random=()=>((n=Math.imul(n,1664525)+1013904223>>>0)/4294967296)}')
    async with G(port=8792,q='manual&fast&pr=1&norender&botinput&seed=7',size=(600,320)) as game:
        if mesh:await game.ev(JS.replace('window.live=N=>{',TAKE+'window.live=N=>{'),probe())
        else:await game.ev('()=>{const g=__g;'+TAKE+'}')
        reports=[]
        for sid in await game.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)'):
            for kind in ('tom','two','set'):
                result=await game.ev('v=>traceLanding(v)',[sid,kind,mesh])
                reports.append(result)
                print(sid,kind,len(result['rows']),result['checked'],result['contact'],flush=True)
            if len(sys.argv)>1 and not sys.argv[1].startswith('--'):
                Path(sys.argv[1]).write_text(json.dumps(reports))
        assert not game.err,game.err
        assert len({r['sid'] for r in reports})==20 and len(reports)==60
        for r in reports:
            verify(r,mesh)

def verify(r,mesh):
    rows=r['rows']
    key=(r['sid'],r['kind'])
    dunk=r['kind']!='set'
    assert len(rows)>40,key
    if dunk:
        assert r['mark']['drop']>r['mark']['release']>0 and r['hand'] in (0,1),key
        assert rows[0]['air']>.1 and any(v['air']<.01 for v in rows),key
    else:
        assert rows[0]['age'] is not None,key
    if mesh:
        assert r['checked']==len(rows) and r['contact']==0,(key,r['contact'])
    # Do not clamp fingers sliding over the rail, or constrain a new
    # possession. Measure every intervening frame including the clip exit.
    free=[v for v in rows if not v['ball'] and (not dunk or v['f']>=12)]
    assert len(free)>30 and any(h['planted'] for v in free for h in v['hands']),key
    for v in free:
        for h in v['hands']:
            assert h['bend']<(22 if dunk else 30),(key,v['f'],h)
            assert h['turn']<18 and h['slip']<.012,(key,v['f'],h)
    for a,b in zip(rows,rows[1:]):
        if not a['ball'] and not b['ball']:
            for x,y in zip(a['hands'],b['hands']):
                assert abs(x['finger']-y['finger'])<.14,(key,b['f'])
if __name__=='__main__':asyncio.run(main())
