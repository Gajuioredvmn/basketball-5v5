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
 if(Math.abs(error)>1 || d>9)p.forceMake=true;g.startShot(p,'jump');I.b1=true;
 const zone=document.getElementById('mz').getAttribute('stroke-dasharray').split(' ').map(Number);
 const form=p.A.an.act?.rangeForm;
 if(d>9 && !(form && form.power>.95 && form.warp[1]<form.warp[0]))throw Error('Missing deep shot drive');
 let stopped=null,mark=null,f,scored=false,grade;
 for(let i=0;i<hz*4;i++){
   const q=p.sh;
   if(q && (!p.released || b.shot?.late?.q===q) && !stopped && q.shown>=q.T+error*q.win){
     stopped=Number(document.getElementById('mf').getAttribute('stroke-dasharray').split(' ')[0]);
     I.b1Up=true;I.b1=false;
   }
   g.tick(1,dt);I.b1Up=false;
   if(!p.released || b.shot?.late)g.render(dt);
   if(b.state==='shot' && b.shot?.mark){
     f=b.shot.flight;grade=p.shotGrade;mark=b.shot.mark;
     if(g.S.pr.counted===b.shot){scored=true;break}
     if(b.shot.finish || g.S.goal)throw Error('finish displayed before crossing');
   }
 }
 if(!mark||!stopped||!f)throw Error(JSON.stringify({stopped,mark,grade,hz,error}));
 const {boards,rims,peak,firstX}=f;
 const expected=boards?(rims?'框＋板':'擦板'):rims>1?'連彈':rims?(peak<1.65?'擦框':'彈框'):'空心';
 for(let n=0;n<.18*hz;n++)g.tick(1,dt);
 g.render(dt);
 const el=document.getElementById('rimPoints'),box=el.getBoundingClientRect();
 if(el.hidden || box.width===0 || box.left<0 || box.right>innerWidth || box.bottom>innerHeight ||
    el.lastElementChild.textContent!==expected || el.firstElementChild.textContent!==(d>7?'+3':'+2'))
   throw Error(JSON.stringify({hz,d,expected,box,text:el.textContent,goal:g.S.goal}));
 return {hz,stopped,fill:mark.fill*100,green:stopped>=zone[1] && stopped<=zone[1]+zone[2],
   grade,offset:mark.offset,contacts:rims,first:firstX,scored,expected};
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
                    assert r['green'] and r['scored'] and r['expected'] in ('空心','擦框','彈框','連彈')
        # Keep misses out of this display check. At this range even
        # an excellent release in normal play can still miss.
        for hz in (30,60,120):
            r=await g.ev(SHOT,[hz,-.25,10.5])
            print('deep',r,flush=True)
            assert r['green'] and r['grade']=='perfect' and r['scored'],r
            assert abs(r['stopped']-r['fill'])<.006,r
        assert not g.err,g.err

if __name__=='__main__':asyncio.run(main())
