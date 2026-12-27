"""Drive a practice dunk, two alley-oops, the contest, a miss and interruptions."""
import asyncio
from dunk_frame import RUN
from play import G

# Same run-up as dunk_frame, different display rates and interrupted shots.
PRACTICE=RUN.split(" const point=")[0].replace("n => {","([n,hz,mode]) => {").replace(
    "dt=1/60","dt=1/hz").replace("p.forceMake=true","p.forceMake=mode!=='miss'")
SEQUENCE = r"""
 let scored=-1,raw=0,clear=0,entered=false,pose=false,armed=false;
 let axis=0,restored=false,invalidated=false,returned=false;
 const r3=new g.THREE.Vector3(rim.x,rim.y,0),frame=r3.clone();
 const direction=()=>{
   const a=p.dunk.dir,c=C.shot,r=p.dunk.rim;
   return (c.z-r.z)*a.x-(c.x-r.x)*a.z;
 };
 for(let i=0;i<5*hz;i++){
   const d=g.cineStep(dt);
   if(d)g.tick(1,d);
   if(C.st==='rise' && !entered){entered=true;axis=direction()}
   if(mode==='lost' && C.st==='rise' && !invalidated){
     // The anticipated make must not survive a change of possession.
     p.A.drop();ball.state='loose';ball.holder=null;invalidated=true;
   }
   if(p.dunk && p.action==='hang')armed=true;
   if(C.through && scored<0)scored=i;
   if(mode==='cancel' && C.st==='rise' && C.through)C.skip=true;
   if(C.st==='rise' && C.through){
     raw++;
     if(b.y<rim.y-.12)clear++;
   }
   // The ink portrait can put the lens behind the glass, while the
   // live camera must keep the board behind the hands at either end.
   if(C.st==='rise'||C.st==='back'){
     g.updateCamera(dt);
     const cam=g.camera;
     frame.copy(r3).project(cam);
     if(!(Math.sign(rim.x)*cam.position.x < 13.106 && Math.abs(frame.x)<1 &&
          Math.abs(frame.y)<1 && frame.z<1 && frame.z>-1))
       throw Error('hoop hidden '+JSON.stringify([n,hz,C.st,cam.position,frame]));
     if(C.st==='back')returned=true;
   }
   if(C.st==='back' && C.t>.3){
     restored=document.body.classList.contains('ink-score') && !C.cover;
     C.skip=true;
   }
   if(!pose && (C.st==='ink1'||C.st==='ink2')){
     pose=true;
     if(scored<0 || ball.holder || b.y>=rim.y-.24 || ball.vel.y>=0 ||
        offset()>.22 || (i-scored)*dt<.16 || (clear*dt)<.07 || !armed)
       throw Error('premature cut '+JSON.stringify([n,hz,scored,i,raw,clear,b.y]));
     if(Math.abs(axis)>.9 && direction()*axis<0)throw Error('crossed action axis');
     if(mode==='contest' && !g.S.cd.made)throw Error('not judged made');
     if(mode!=='oop')C.skip=true;
   }
   if(!C.p && (armed || pose || p.released || invalidated))break;
 }
 const result={mode,hz,n,pose,scored,entered,armed,raw,clear,restored,returned,end:Math.sign(rim.x)};
 if(C.p || document.body.classList.contains('ink'))throw Error('cinematic leaked');
"""
PRACTICE=PRACTICE.replace("g.startPractice(false);","if(mode==='contest')g.startDunk();else g.startPractice(false);").replace(
    "const rim=p.dunk.rim","if(mode==='contest')p.forceMake=true;const rim=p.dunk.rim")
PRACTICE+=SEQUENCE+r"""
 if(pose && mode==='hit'){
   // A reset during the hang bypasses the regular unhook and landing.
   if(!p.A.an.over)throw Error('expected a real hang before reset');
   g.startPractice(false);
   if(p.A.an.over || p.A.an.pin || p.A.an.pinFn || p.A.hook || p.dunk)
     throw Error('hang carried into next practice');
 }
 g.roster[0][2]=old;team[j]=who;who.team=t;delete p.sid;
 return result;
}"""
OOP=r"""n=>{
 const g=__g,S=g.S,C=g.CIN,dt=1/60,hz=60,mode='oop',t=+(n>=100),ball=g.ball,b=ball.pos;
 g.newGame();S.introT=99;
 for(let j=0;j<600 && !(S.phase==='live' && ball.state==='held');j++)g.tick(1);
 S.phase='live';S.poss=t;S.fc=true;S.shotClock=20;S.clock=200;S.rb=S.ib=S.ft=null;
 const p=g.teams[t].find(v=>v.num===n%100),h=g.teams[t].find(v=>v!==p);
 const s=S.attack[t],rim={x:s*12.725,y:3.048},offset=()=>Math.hypot(b.x-rim.x,b.z);
 let k=0;
 for(const q of g.players){
   if(q.A.an.act)q.A.an.endAct();
   q.A.an.pin=q.action=q.oop=q.post=q.mv=q.dunk=null;
   q.keyT=0;
   if(q!==p && q!==h){k++;g.setPos(q,-s*(4+k),-6+k*1.4,0)}
 }
 g.setPos(h,s*4.4,-2.6,s*1.57);g.setPos(p,s*8.1,1.7,s*1.57+.3);
 p.sta=1;p.vel.set(s*3,0,-.5);g.giveBall(h,'pass');
 for(let i=0;i<14;i++){p.scripted=null;g.tick(1)}
 p.forceMake=true;p.released=false;
 const points=S.score[t];
 g.lobPass(h,p);
"""+SEQUENCE+r"""
 return {...result,points:S.score[t]-points};
}"""
async def main():
    async with G(port=8873,q='manual&fast&pr=.4&norender&botinput&seed=7',size=(540,270)) as game:
        await game.pg.wait_for_function('__g.INKER && __g.roster.flat().every(p=>p.A)',timeout=120000)
        ends=set()
        for n in [7,109]:
            r=await game.ev(OOP,n)
            print(r,flush=True)
            assert r['pose'] and r['points']==2 and r['restored'] and r['returned'],r
            ends.add(r['end'])
        assert ends=={-1,1},ends
        for n,hz,mode in [(7,30,'hit'),(150,60,'hit'),(7,120,'hit'),(150,240,'hit'),
                          (7,60,'miss'),(150,60,'cancel'),(7,60,'lost'),(7,60,'contest')]:
            r=await game.ev(PRACTICE,[n,hz,mode])
            print(r,flush=True)
            assert r['pose']==(mode in ['hit','contest']) and (r['scored']>=0)==(mode not in ['miss','lost']),r
        assert not game.err,game.err

if __name__=='__main__':
    asyncio.run(main())
