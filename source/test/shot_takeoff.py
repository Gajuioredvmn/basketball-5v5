"""Check takeoff versus airborne positions in practice and keep the contest's 1/2-point scoring."""
import asyncio
from play import G

SOLO = r"""([mode,distance,money])=>{
 const g=__g, S=g.S, b=g.ball, c=g.camera;
 if(mode==='contest3'){
   g.startThree();
   S.c3.intro=0;
   if(money)S.c3.k=4;
 } else {
   g.startPractice(false);
   g.setPos(g.ctrl,12.725-distance,.8,Math.PI/2);
 }
 const p=g.ctrl;
 p.forceMake=true;
 g.CAM.cut=true;
 let flight=0,edge=0,peak=0,post=0,goal=null,takeoff=null,release=null;
 for(let i=0;i<280;i++){
   if(i===22)g.startShot(p,'jump');
   g.tick(1);
   g.updateCamera(1/60);c.updateMatrixWorld();
   const rb=new g.THREE.Vector3(12.725,3.048,0).project(c);
   if(b.state==='shot' && !S.goal && !goal){
     if(!flight){
       takeoff=Math.hypot(12.725-p.shotX,p.shotZ);
       release=Math.hypot(12.725-p.pos.x,p.pos.z);
     }
     flight++;
     const ball=b.pos.clone().project(c);
     peak=Math.max(peak,Math.abs(ball.x),Math.abs(ball.y));
   }
   if(S.goal){goal=S.goal.pts;post++}
   if(flight>0)edge=Math.max(edge,Math.abs(rb.x),Math.abs(rb.y));
   if(post>=36)break;
 }
 return {flight,peak,edge,post,goal,takeoff,release};
}"""

async def main():
    # Drive the shooter manually. In auto mode the CPU walks towards
    # its offensive spot during the 22 setup ticks and can cross the
    # arc before the intended test even starts.
    async with G(q='manual&norender&seed=8&fast&pr=.4&botinput',size=(844,390)) as game:
        for mode,distance,points in [('practice',7.4,3),('practice',8.15,3),('practice',10.5,3),('practice',5,2),
                                     ('contest3',None,1),('contest3',None,2)]:
            r=await game.ev(SOLO,[mode,distance,points==2])
            print(mode,distance,r,flush=True)
            if distance==7.4:
                # The player crosses the arc in the air after the last grounded step.
                assert r['takeoff']>7.269>r['release'], r
            assert r['goal']==points and r['post']==36, r
            assert r['flight']>30 and r['edge']<.87 and r['peak']<.95, r
        assert not game.err

if __name__=='__main__':
    asyncio.run(main())
