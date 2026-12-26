"""Check all three releases against the rendered meter and actual FT score."""
import asyncio
from play import G

SERIES=r"""()=>{
 const g=__g,S=g.S,b=g.ball,I=g.inp;
 g.newGame();
 for(let i=0;i<20;i++)g.tick(1);
 S.introT=99;
 for(let i=0;i<3000 && !(S.phase==='live' && b.state==='held');i++)g.tick(1);
 const p=g.teams[0][1];
 if(b.holder){b.holder.A.drop();b.holder=null}
 b.state='dead';S.ft=null;g.startFT(p,3,false);
 g.renderer.render=()=>{};
 const log=[];
 for(const off of [-1.5,0,1.3]){
   let i=0;
   for(;i<1100 && !(S.ft?.stage==='aim' && !p.action && !p.A.bl.fly);i++)g.tick(1);
   if(i===1100)throw Error('FT aim '+S.phase);
   const score=S.score[0];
   g.ftShoot(p);I.b1=true;
   let mark,f,make,fill;
   for(let j=0;j<310;j++){
     const q=p.sh;
     if(q && q.shown>=q.T+off*q.win && I.b1){
       I.b1=false;I.b1Up=true;fill=q.shown/q.R;
     }
     g.tick(1);I.b1Up=false;
     if(q && !p.released)g.render(1/60);
     if(b.shot?.kind==='ft' && b.shot.mark)({mark,make,flight:f}=b.shot);
     if(mark && (S.score[0]!==score || b.missed || b.state!=='shot'))break;
   }
   log.push({off,fill,grade:mark?.grade,got:mark?.fill,first:f?.firstX,finish:S.goal?.finish,rims:f?.rims,boards:f?.boards,make,points:S.score[0]-score});
 }
 return log;
}"""

async def main():
    async with G(port=8847,q='manual&fast&pr=.4&botinput&norender&q=300',size=(844,390)) as g:
        r=await g.ev(SERIES)
        print(r,flush=True)
        assert len(r)==3 and all(abs(q['fill']-q['got'])<.001 and q['points']==int(q['make']) for q in r)
        assert [q['grade'] for q in r]==['good','perfect','good']
        assert r[1]['points']==1 and not r[1]['boards']
        for shot in r:
            if shot['points']:
                assert shot['finish'] and (shot['finish']=='clean') == (not shot['rims'] and not shot['boards'])
            else:
                assert shot.get('finish') is None
        assert not g.err,g.err

if __name__=='__main__':asyncio.run(main())
