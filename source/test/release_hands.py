"""Measure the skinned hands against the flying ball after release."""
import asyncio
from pathlib import Path
from play import G
from hand_surface import HAND_SURFACE

PROBE = """sid=>{
 const g=__g,p=g.roster[+(sid>=100)].find(v=>v.num===sid%100);
 """ + (Path(__file__).resolve().parents[1]/'tools/athletes/drills.js').read_text() + """
 """ + HAND_SURFACE + """
 const out={};
 for(const kind of ['float','reverse','clutch','lay','euro','spin','pull','fade','set','free']){
   let count=0,min=1,frame=-1,peak=0,rotation=0,prev;
   drill(g,sid,kind,q=>{
     {
       const D=q.A.body.D;
       if(prev)for(const wrist of [9,13]){
         let dot=0;
         for(let i=4*wrist;i<4*wrist+4;i++)dot+=D[i]*prev[i];
         rotation=Math.max(rotation,2*Math.acos(Math.min(1,Math.abs(dot)))*180/Math.PI);
       }
       prev=D.slice();
     }
     if(!q.released || count>=8)return;
     const ball=g.ball.pos;
     const left=fingerDistance(0,ball),right=fingerDistance(1,ball);
     const d=Math.min(left.near,left.separation,right.near,right.separation);
     if(d<min){min=d;frame=count}
     count++;
     const v=g.ball.shot?.handOffset;
     if(v)peak=Math.max(peak,Math.hypot(...v.slice(0,3)),Math.hypot(...v.slice(3)));
   });
   out[kind]=[count,min*1000,frame,Math.round(peak*1800/Math.PI)/10,rotation];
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
            # Test the posed mesh before any shader correction.
            bad={k:v for k,v in report.items() if v[0]!=8 or v[1]<-.1 or v[4]>60}
            if bad:failures.append((sid,bad))
            print(sid,round(min(v[1] for v in report.values()),3),max(v[3] for v in report.values()),round(max(v[4] for v in report.values()),1),bad,flush=True)
        assert not failures and not g.err,(failures,g.err)
if __name__=='__main__':
    asyncio.run(main())
