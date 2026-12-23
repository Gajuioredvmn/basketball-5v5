# 運球中球離手很遠的瞬間：前後幾格的球狀態
from play import *
JS = r'''([T,seed,TH])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const out=[],H=[];let cool=0;const f2=x=>+(+x).toFixed(2);
 for(let i=0;i<T*60&&out.length<8;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;const p=g.ball.holder;if(!p){H.length=0;continue;}const A=p.A,an=A.an,b=A.bl,c=g.db.clips[g.db.cid[an.f|0]],a=[[0,0,0],[0,0,0]];const G=[0,1].map(h=>{A.palm(h,a[h]);return f2(Math.hypot(a[h][0]-b.x,a[h][1]-b.y,a[h][2]-b.z)-.12);});
  H.push([f2(S.gameT),p.name,p.action||A.mode,c.n+' '+(an.f-c.s).toFixed(1),'bs'+g.db.bs[Math.round(an.f)],b.m,b.src,b.fly?'fly':'',b.up?'up':'','h'+b.h,'球',f2(b.x-A.x),f2(b.y),f2(b.z-A.z),'偏',f2(b.ox),f2(b.oy),f2(b.oz),'gap',G,'gw',A.gw.map(f2),'ov',an.ov?an.ov.c.n:'']);if(H.length>7)H.shift();cool--;
  if(b.m==='drib'&&!b.fly&&Math.min(...G)>TH&&cool<0){cool=90;const L=H.slice(-5);for(let k=0;k<4;k++){g.tick(1);const G=[0,1].map(h=>{A.palm(h,a[h]);return f2(Math.hypot(a[h][0]-b.x,a[h][1]-b.y,a[h][2]-b.z)-.12);}),c=g.db.clips[g.db.cid[an.f|0]];L.push([f2(S.gameT),c.n+' '+(an.f-c.s).toFixed(1),'bs'+g.db.bs[Math.round(an.f)],b.m,b.src,b.fly?'fly':'','h'+b.h,'球',f2(b.x-A.x),f2(b.y),f2(b.z-A.z),'偏',f2(b.ox),f2(b.oy),f2(b.oz),'gap',G,'gw',A.gw.map(f2)]);}out.push(L);}}
 return out;}'''
async def main():
    a = sys.argv
    async with G(port=8266, q='auto&manual&fast&pr=.5&norender&q=300', size=(400, 240)) as g:
        for L in await g.ev(JS, [int(a[1]) if len(a) > 1 else 200, int(a[2]) if len(a) > 2 else 21, float(a[3]) if len(a) > 3 else .25]):
            print('###'); [print('  ', *x) for x in L]
asyncio.run(main())
