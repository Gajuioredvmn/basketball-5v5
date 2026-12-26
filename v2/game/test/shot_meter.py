"""Release the real practice control at a displayed meter position, then track the shot."""
import asyncio
from play import G

SHOT=r"""([hz,error,d])=>{
 const g=__g,b=g.ball,dt=1/hz,I=g.inp;
 g.startPractice(false);
 const p=g.ctrl;
 g.setPos(p,12.725-d,0,Math.PI/2);
 I.b1=I.b1Down=I.b1Up=false;
 for(let i=0;i<.4*hz;i++)g.tick(1,dt);
 if(Math.abs(error)>1)p.forceMake=true;g.startShot(p,'jump');I.b1=true;
 const zone=document.getElementById('mz').getAttribute('stroke-dasharray').split(' ').map(Number);
 let stopped=null,mark=null,f,scored=false,grade;
 for(let i=0;i<hz*4;i++){
   const q=p.sh;
   if(q && !p.released && !stopped && q.shown>=q.T+error*q.win){
     stopped=Number(document.getElementById('mf').getAttribute('stroke-dasharray').split(' ')[0]);
     I.b1Up=true;I.b1=false;
   }
   g.tick(1,dt);I.b1Up=false;
   if(!p.released)g.render(dt);
   if(b.state==='shot' && b.shot?.mark){
     f=b.shot.flight;grade=p.shotGrade;mark=b.shot.mark;
     if(g.S.pr.counted===b.shot){scored=true;break}
   }
 }
 if(!mark||!stopped||!f)throw Error(JSON.stringify({stopped,mark,grade,hz,error}));
 return {hz,stopped,fill:mark.fill*100,green:stopped>=zone[1] && stopped<=zone[1]+zone[2],
   grade,offset:mark.offset,contacts:f.rims,first:f.firstX,scored};
}"""

async def main():
    async with G(port=8849,q='manual&fast&pr=.4&norender&botinput&seed=7',size=(844,390)) as g:
        await g.ev("()=>{__g.renderer.render=()=>{}}")
        for hz in [30,60,120,240]:
            for offset in [-1.7,-.25,1.12]:
                r=await g.ev(SHOT,[hz,offset,4.6 if hz<90 else 7.7])
                print(r,flush=True)
                assert r['scored'] and abs(r['stopped']-r['fill'])<.006
                assert r['green']==(r['grade']=='perfect')
                if abs(offset)>1:
                    assert r['contacts'] and r['first']*offset>0
                else:
                    assert r['green'] and not r['contacts']
        assert not g.err,g.err

if __name__=='__main__':asyncio.run(main())
