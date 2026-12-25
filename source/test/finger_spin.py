"""Inspect the title-screen trick using the deformed hand mesh."""
from play import G
import asyncio

MEASURE = """([frames,hz])=>{
 const g=__g,p=g.teams[0].find(x=>x.num===11),a=p.A,b=a.body;
 const {position,skinWeight,skinIndex}=b.c.geo0.attributes;
 const P=b.P,ball=a.bl,M=b.sk.data;
 let worst=0,other=10,head=10,offHand=10,travel=0,prev=null,wrist=0;
 for(let t=0;t<frames;t++){
   g.tick(1,1/hz);
   if(!ball.on || !Number.isFinite(ball.y))throw Error('Ball lost');
   let nearest=10,tip=-10;
   for(const v of a.S.hand[1].surface){
     const u=position.getX(v),vv=position.getY(v),w=position.getZ(v);
     let x=0,y=0,z=0;
     for(let j=v*4;j<v*4+4;j++){
       const t=16*skinIndex.array[j],f=skinWeight.array[j]/255;
       x+=f*(M[t]*u+M[t+4]*vv+M[t+8]*w+M[t+12]);
       y+=f*(M[t+1]*u+M[t+5]*vv+M[t+9]*w+M[t+13]);
       z+=f*(M[t+2]*u+M[t+6]*vv+M[t+10]*w+M[t+14]);
     }
     const d=Math.hypot(x-ball.x,y-ball.y,z-ball.z)-.12;
     if(skinIndex.array[v*4]===37){
       nearest=Math.min(nearest,d);tip=Math.max(tip,y);
     }else other=Math.min(other,d);
   }
   const fore=new g.THREE.Vector3(P[39]-P[36],P[40]-P[37],P[41]-P[38]);
   const hand=new g.THREE.Vector3(P[108]-P[39],P[109]-P[40],P[110]-P[41]);
   wrist=Math.max(wrist,fore.angleTo(hand)*180/Math.PI);
   worst=Math.max(worst,Math.abs(nearest),Math.abs(ball.y-.12-tip));
   head=Math.min(head,Math.hypot(P[15]-ball.x,P[16]+.1-ball.y,P[17]-ball.z));
   offHand=Math.min(offHand,P[16]-Math.max(P[25],P[28]));
   if(prev)travel=Math.max(travel,Math.hypot(prev[0]-ball.x,prev[1]-ball.y,prev[2]-ball.z));
   prev=[ball.x,ball.y,ball.z];
 }
 return {worst,other,head,offHand,travel,wrist};
}"""

async def check():
    async with G(q='manual&fast&pr=.5&botinput&norender&seed=7',size=(640,320)) as g:
        for hz in (60,30):
            result=await g.ev(MEASURE,[hz*6,hz])
            print(hz,result,flush=True)
            assert result['worst'] < .001 and result['other'] >= 0
            assert result['offHand'] > .15 and result['travel'] < .015
            assert result['head'] > .30 and result['wrist'] < 46
        assert not g.err

if __name__=='__main__':
    asyncio.run(check())
