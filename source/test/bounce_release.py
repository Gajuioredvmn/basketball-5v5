"""Two-handed live bounce passes through a high-hand contest at both wings.

BOUNCE_ROSTER=1 rotates all 20 athletes in the active pair of clubs.
BOUNCE_HZ=30,60,120,144,240 checks short and long simulation ticks.
"""
import asyncio
import json
import os
from itertools import product

from pass_sender import G, SEED, START, SWAP, setup


TRACE = setup + r"""
 const bl=A.bl,mm=x=>Math.round(x*1000);
 const stroke=an.ov?.stroke || an.act?.stroke;
 if(!stroke || stroke.one || !p.bounceLane || p.passKind!=='passB')
   throw Error('expected a live, two-handed bounce: '+[p.model,p.passKind]);
 const {D,fp}=A.body;
 // Use the shorter quaternion arc, including the case in which the
 // quaternion changes sign without a change in orientation.
 const rate=(a,b,j)=>{
   let dot=0;
   for(let i=j;i<j+4;i++)dot+=a[i]*b[i];
   let d=0;
   for(let i=j;i<j+4;i++)d+=(a[i]-(dot<0?-b[i]:b[i]))**2;
   return 4*Math.asin(Math.min(1,Math.sqrt(d)*.5))/dt;
 };
 let prev=D.slice(),arm=0,wrist=0,palm=0,digit=0;
 const pads=[A.palm(0,[]),A.palm(1,[])],fingers=fp.map(f=>f.slice());
 function motion(){
   for(let h=0;h<2;h++){
     const j=h?52:36;
     arm=Math.max(arm,rate(prev,D,j-8),rate(prev,D,j-4));
     wrist=Math.max(wrist,rate(prev,D,j));
     const v=A.palm(h,[]),u=pads[h];
     palm=Math.max(palm,Math.hypot(v[0]-u[0],v[1]-u[1],v[2]-u[2])/dt);
     pads[h]=v;
     for(let i=0;i<12;i++)digit=Math.max(digit,Math.abs(fp[h][i]-fingers[h][i])/dt);
     fingers[h].set(fp[h]);
   }
   prev.set(D);
 }
 let release=-1,held=0,free=0,grip=0,guide=0,deep=0,fly=0,atDrop;
 const gap=(h,v)=>mm(A.handContact(h,[],null,v)-.12);
 function contact(t){
   const x=gap(0,bl),y=gap(1,bl);
   // The guide can still be rolling into position on the gather.
   // The pushing hand must already be supported. Check BOTH in the push.
   grip=Math.max(grip,Math.min(x,y));
   if(t>=.16)guide=Math.max(guide,x,y);
   deep=Math.min(deep,x,y);
   held++;
   return [x,y];
 }
 const drop=A.drop;
 A.drop=function(...args){
   if(bl.on)atDrop=contact(Infinity);
   return drop.apply(this,args);
 };
 try{
   for(let i=1;i<=hz;i++){
     g.tick(1,dt);
     motion();
     if(bl.on){
       if(i*dt>.075)contact(i*dt);
     }else{
       if(release<0)release=i;
       // Compare the skin with the independently moving ball, never
       // with the last held point left in the animation.
       if(b.state==='pass' && b.pass?.from===p){
         fly=Math.min(fly,gap(0,b.pos),gap(1,b.pos));
         free++;
       }
     }
     if(release>=0 && (i-release)*dt>=.095)break;
   }
 }finally{A.drop=drop}
 const rnd=x=>+x.toFixed(3);
 return {model:p.model,hz,angle,release,held,free,grip,guide,deep,fly,atDrop,
   palm:rnd(palm),arm:rnd(arm),wrist:rnd(wrist),digit:rnd(digit)};
}"""


async def main():
    os.environ['INIT']=SEED
    rates=[int(v) for v in os.getenv('BOUNCE_HZ','30,120,240').split(',')]
    roster=range(20) if os.getenv('BOUNCE_ROSTER')=='1' else (19,4,0,14)
    async with G(port=8983,q='manual&fast&botinput&norender&seed=7',size=(915,412)) as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=110000)
        for i in roster:
            model=(await game.ev(SWAP,i))[0]
            try:
                for hz,angle in product(rates,(45,-45)):
                    await game.ev('s=>{resetRandom(s);__g.newGame();__g.S.introT=99}',7+i)
                    r=await game.ev(TRACE,[angle,5,hz,4,1,False])
                    print(json.dumps(r),flush=True)
                    assert r['model']==model and r['held']>1 and r['free']>0 and r['release']>0,r
                    assert r['deep']>=-10 and r['fly']>=-10,r
                    assert max(r['grip'],r['guide'],*map(abs,r['atDrop']))<=10,r
                    assert r['arm']<=27 and r['wrist']<=22,r
                    assert r['palm']<=12 and r['digit']<=16,r
            finally:
                await game.ev(SWAP,i)
        assert not game.err,game.err


if __name__=='__main__':
    asyncio.run(main())
