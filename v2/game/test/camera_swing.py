"""轉播鏡頭不能來回晃：球待在原地附近，鏡頭卻往遠離球的方向移 3.5 公尺以上、三秒內又移回來，就算晃一次
（例如罰進之後球還在這邊底線，鏡頭先甩到中場再拉回來）。投籃時推近籃框再退回來、比賽進行中在中場連續換球權，是正常運鏡，不算。

camera_swing.py [秒數=300] [種子=1]　切鏡頭（特寫、重播、暫停）不算，只看同一顆連續鏡頭。
"""
import sys, asyncio
from play import G
JS = r"""([secs,seed])=>{let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const g=__g,S=g.S,C=g.CAM;let B=[];const ev=[];let last=-99,n=0;
 for(let i=0;i<secs*60;i++){ if(S.phase==='intro')S.introT=99; g.tick(1); if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60);B=[]} if(S.phase==='over')g.newGame(); const cut=C.cut; g.camStep(1/60);
  if(cut||g.CU.p||S.phase==='timeout'||S.phase==='replay'||S.phase==='break'){B=[];continue;} n++;
  B.push([C.x,g.ball.pos.x,i,S.phase]); if(B.length>180)B.shift(); if(i%6||B.length<60||i-last<180)continue;
  const now=B[B.length-1]; let far=0,fk=0; B.forEach((b,k)=>{const d=Math.abs(b[0]-now[0]);if(d>far){far=d;fk=k;}}); if(far<3.5)continue; const m=B[fk]; let start=-1; for(let k=0;k<fk;k++)if(Math.abs(B[k][0]-now[0])<1.2&&Math.abs(B[k][0]-m[0])>3.5)start=k; if(start<0)continue;
  const X=B.slice(start).map(b=>b[1]),span=Math.max(...X)-Math.min(...X); if(span<4&&!(m[3]==='live'&&now[3]==='live')&&Math.abs(m[0]-m[1])>Math.abs(B[start][0]-B[start][1])+2){ev.push([(i/60).toFixed(1)+'s',B[start][3]+'→'+m[3]+'→'+now[3],'鏡頭 '+B[start][0].toFixed(1)+'→'+m[0].toFixed(1)+'→'+now[0].toFixed(1),'球 '+B[start][1].toFixed(1)+'→'+now[1].toFixed(1)].join('｜'));last=i;} }
 return {ev,min:+(n/3600).toFixed(1)};}"""


async def main():
    T = int(sys.argv[1]) if len(sys.argv) > 1 else 300; sd = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    async with G(port=8760 + sd % 30, q='auto&manual&fast&pr=.3&norender&q=300', size=(844, 390)) as g:
        r = await g.ev(JS, [T, sd]); print(f"連續鏡頭 {r['min']} 分鐘｜來回晃 {len(r['ev'])} 次")
        for e in r['ev']: print('  ', e)
        assert not g.err and not r['ev'], (g.err, len(r['ev']))


if __name__ == '__main__': asyncio.run(main())
