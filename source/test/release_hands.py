"""Measure the skinned hands against the flying ball after release."""
import asyncio
from pathlib import Path
from play import G

PROBE = """sid=>{
 const g=__g,p=g.roster[+(sid>=100)].find(v=>v.num===sid%100);
 """ + (Path(__file__).resolve().parents[1]/'tools/athletes/drills.js').read_text() + """
 const out={};
 for(const kind of ['float','reverse','clutch','lay','euro','spin','pull','fade','set','free']){
   let count=0,min=1,frame=-1,peak=0;
   const result=drill(g,sid,kind,(q,guard,k)=>{
     if(!q.released || count>=8)return;
     const a=q.A,ball=g.ball.pos;
     const d=Math.min(a.handContact(0,[],null,ball),a.handContact(1,[],null,ball))-.12;
     if(d<min){min=d;frame=count}
     count++;
     const v=g.ball.shot?.handOffset;
     if(v)peak=Math.max(peak,Math.hypot(...v.slice(0,3)),Math.hypot(...v.slice(3)));
   });
   out[kind]=[count,Math.round(min*10000)/10,frame,Math.round(peak*1800/Math.PI)/10];
 }
 return out;
}"""

async def main():
    import sys
    async with G(port=8723,q='manual&norender&fast&botinput&seed=7',size=(600,360)) as g:
        ids=[int(x) for x in sys.argv[1:]] or await g.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)')
        failures=[]
        for sid in ids:
            report=await g.ev(PROBE,sid)
            # The live shader projects residual contact up to 18 mm out
            # to the sphere. Keep a margin for interpolation and rounding.
            bad={k:v for k,v in report.items() if v[0]!=8 or v[1]<-12.1}
            if bad:failures.append((sid,bad))
            print(sid,min(v[1] for v in report.values()),max(v[3] for v in report.values()),bad,flush=True)
        assert not failures and not g.err,(failures,g.err)
if __name__=='__main__':
    asyncio.run(main())
