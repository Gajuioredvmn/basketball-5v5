"""Compare the HUD and both hoop clocks at the instant each scene is drawn."""
import asyncio
import json
from play import G
from shot_camera import INIT

CHECK=r"""()=>{
 const g=__g,S=g.S,ctx=CanvasRenderingContext2D.prototype,paint=ctx.fillText;
 const shot=new Map(),clock=new Map(),results=[];
 const R=g.renderer,draw=R.render,hud=id=>document.getElementById(id).textContent;
 // Read actual text written on the clock canvases; skip GPU draws.
 ctx.fillText=function(value,x,y,...args){
   if(this.canvas.width===256 && this.canvas.height===192 && x===128){
     if(y===74)shot.set(this.canvas,value);
     if(y===162)clock.set(this.canvas,value);
   }
   return paint.call(this,value,x,y,...args);
 };
 let capture=null;
 R.render=function(scene){
   if(!capture && scene===g.scene)
     capture={court:[...clock.values()],rail:[...shot.values()],top:hud('clk'),limit:hud('sc'),q:hud('qtr')};
 };
 try{
   Object.assign(S,{mode:'game',phase:'live',quarter:3,clock:200,shotClock:20,pendingEnd:false});
   g.hud();
   const samples=[[198,18,'live'],[61,5,'live'],[60,4.99,'live'],[59.94,4.8,'live'],
     [59.83,.01,'live'],[59.82,0,'live'],[4.94,24,'live'],[4.86,24,'live'],
     [.05,24,'live'],[0,24,'dead'],[120,14,'inbound'],[119,13.9,'dead']];
   for(const [seconds,possession,phase] of samples){
     if(phase==='inbound')S.quarter=6;
     Object.assign(S,{clock:seconds,shotClock:possession,phase});
     capture=null;g.render(1/60);
     if(!capture)throw Error('no court draw');
     g.hud();
     results.push({...capture,seconds,expected:[hud('clk'),hud('sc')]});
   }
 }finally{ctx.fillText=paint;R.render=draw;}
 return results;
}"""
async def main():
    async with G(port=8995,size=(844,390),q='auto&manual&fast&pr=.4&seed=7&botinput') as game:
        assert await game.ev(INIT)=='live'
        frames=await game.ev(CHECK)
        wrong=[]
        expected=[('3:18','18'),('1:01','5'),('1:00','5.0'),('60.0','4.8'),
                  ('59.9','0.1'),('59.9','0.0'),('5.0',''),('4.9',''),
                  ('0.1',''),('0.0',''),('2:00','14'),('1:59','')]
        for i,r in enumerate(frames):
            print(json.dumps(r))
            t,s=expected[i]
            assert [t,s]==r['expected'] and r['q']==('OT2' if i>=10 else '3RD'),r
            if r['court']!=[t,t] or r['rail']!=[s,s] or [r['top'],r['limit']]!=[t,s]:
                wrong.append(r)
        assert len(frames)==12 and not game.err, game.err
        assert not wrong, (len(wrong),wrong[:2])
if __name__=='__main__':asyncio.run(main())
