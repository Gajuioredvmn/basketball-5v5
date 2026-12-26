"""Run every film-room move from the actual roster and check its events."""
from play import G
from pathlib import Path
import asyncio,json,sys
async def run(g,ids=None):
 source=(Path(__file__).resolve().parents[1]/'tools/athletes/drills.js').read_text()
 await g.ev('()=>{'+source+';Object.assign(window,{drills,drill})}')
 if ids is None:ids=await g.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)')
 report={}
 for n in ids:
    cases=report[n]=await g.ev('''n=>Object.fromEntries(Object.keys(drills).map(k=>{
      try{return [k,drill(__g,n,k)]}catch(e){return [k,{error:String(e.stack).slice(0,240)}]}
    }))''',n)
    for k,r in cases.items():
        clip=r.get('clip','')
        cond={'ankle':r.get('fall',-1)>0,'free':clip.startswith(('h','ss')),
            'tom':r.get('finish',-1)>0 and clip.startswith('d'),
            'two':r.get('finish',-1)>0 and clip.startswith(('d','gd')),
            'spin':r.get('spin') and clip.startswith(('l','gl')),
            'clutch':r.get('clutch'),'float':clip.startswith('lF'),
            'reverse':clip.startswith(('lR','gl3')),'post':clip.startswith('po'),
            'behind':clip=='behind','cross':clip=='cross','xover':clip in ('xover','dbl'),
            'hesi':clip=='hesi','stepback':clip=='stepback','set':clip.startswith('j'),
            'retreat':clip=='retreat' and r.get('loaded',0)>8 and r.get('distance',0)>.65,
            'pull':clip.startswith('p'),'fade':clip.startswith('f')}
        r['pass']=bool(clip and cond.get(k,True) and (k in ('ankle','post','behind','cross','xover','hesi','stepback','retreat') or r['release']>=0))
    print(n,{k:r for k,r in cases.items() if not r['pass']},flush=True)
 return report
async def main():
 async with G(q='manual&fast&pr=.45&botinput&norender&seed=7',size=(640,320)) as g:
    report=await run(g)
    if sys.argv[1:]:Path(sys.argv[1]).write_text(json.dumps(report))
    assert all(row['pass'] for p in report.values() for row in p.values()) and not g.err
if __name__=='__main__':asyncio.run(main())
