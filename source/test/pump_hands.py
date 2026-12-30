"""Tap the real shot control and keep both hands loaded through the pump."""
import asyncio
import os
from play import G
from receive_low import SEED

FAKE = """([index,hz])=>{
 const g=__g,dt=1/hz,I=g.inp,t=+(index>=10),k=index%10,team=g.roster[t];
 const first=g.roster[0],old=first[2],p=team[k],a=p.A;
 first[2]=p;team[k]=old;p.team=0;
 try{
   resetRandom(7+index);g.startPractice(false);
   g.setPos(p,7.5,0,Math.PI/2);
   Object.assign(I,{x:0,z:0,mag:0,sprintHeld:false,b1:false,b1Down:false,b1Up:false});
   for(let i=0;i<.45*hz;i++)g.tick(1,dt);
   g.startShot(p,'jump');I.b1=true;
   const prev=a.body.fp.map(v=>v.slice());
   const wrists=[36,52].map(j=>a.body.D.slice(j,j+4));
   const palms=[a.palm(0,[]),a.palm(1,[])],last={...a.bl};
   let palm=0,turn=0,ball=0;
   let clip,frames=0,speed=0,height=-1,lo=1,hi=-1,nearest=-1;
   for(let i=0;i<hz*.9;i++){
     if(i===Math.round(hz*.08)){I.b1Up=true;I.b1=false}
     g.tick(1,dt);I.b1Up=false;
     if(p.action!=='fake' && frames)break;
     const fake=p.action==='fake';
     let gap=1;
     for(let h=0;h<2;h++){
       const f=a.body.fp[h],v=a.palm(h,[]),u=palms[h],w=wrists[h],j=36+16*h;
       let dot=0;
       for(let k=0;k<4;k++){
         const d=a.body.D[j+k];
         dot+=d*w[k];w[k]=d;
       }
       if(fake){
         palm=Math.max(palm,hz*Math.hypot(v[0]-u[0],v[1]-u[1],v[2]-u[2]));
         turn=Math.max(turn,2*hz*Math.acos(Math.min(1,Math.abs(dot))));
       }
       palms[h]=v;
       if(fake){
         for(let j=0;j<13;j++)speed=Math.max(speed,hz*Math.abs(f[j]-prev[h][j]));
         const d=a.handContact(h,[],null,a.bl)-.12;
         lo=Math.min(lo,d);hi=Math.max(hi,d);gap=Math.min(gap,d);
       }
       prev[h].set(f);
     }
     if(fake){
       if(!a.bl.on || g.ball.holder!==p)throw Error('lost the ball');
       frames++;clip=a.an.act.c.n;
       height=Math.max(height,(a.bl.y-a.body.P[16])/a.k);
       nearest=Math.max(nearest,gap);
       ball=Math.max(ball,hz*Math.hypot(a.bl.x-last.x,a.bl.y-last.y,a.bl.z-last.z));
     }
     last.x=a.bl.x;last.y=a.bl.y;last.z=a.bl.z;
   }
   return {model:p.model,hz,clip,frames,speed,height,lo,hi,nearest,palm,turn,ball};
 }finally{
   first[2]=old;team[k]=p;p.team=t;
 }
}"""


async def main():
    os.environ['INIT']=SEED
    rows=[]
    async with G(port=8943,q='manual&fast&botinput&norender&seed=7',size=(844,390)) as game:
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)',timeout=110000)
        for hz in (30,60,120,144,240):
            for i in range(20):
                row=await game.ev(FAKE,[i,hz])
                print(row,flush=True)
                rows.append(row)
        assert not game.err,game.err
    assert len({r['model'] for r in rows})==20
    assert {r.get('clip') for r in rows}=={'pf1','pf2'}
    for r in rows:
        assert r['frames']>=.3*r['hz'] and r['speed']<=13.01,r
        assert r['palm']<=12 and r['turn']<=24 and r['ball']<=12,r
        assert .035 < r['height'] < .21,r
        assert r['lo']>=-.009 and r['hi']<=.009 and r['nearest']<=.005,r


if __name__=='__main__':
    asyncio.run(main())
