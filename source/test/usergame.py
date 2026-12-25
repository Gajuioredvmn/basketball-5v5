"""玩家操作的整場模擬：玩家防守時一直追著持球人跑、偶爾抄球或換人，進攻時往籃框走、偶爾投籃或傳球。

usergame.py [秒數=300] [種子=1]　檢查換防的對位表（S.dmap）一直是 0～4 各一個、沒有執行錯誤、比賽時間沒有卡住；
另外印出換防次數、照對位防持球人的人離他超過 4 公尺的比例。
"""
import sys, asyncio
from play import G
JS = r'''([T,seed])=>{const g=__g,S=g.S,I=g.inp;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 let swaps=0,key='',bad=0,err=null,live=0,stuckT=0,lastT=-1,maxStuck=0,defN=0,noGuard=0;
 for(let i=0;i<T*60;i++){const c=g.ctrl,hb=g.ball.holder;I.x=I.z=I.mag=0;I.sprintHeld=false;I.b1=I.b1Down=I.b1Up=I.b2Down=I.b4Down=false;
  if(c&&S.phase==='live'){ if(hb&&hb.team===1){const ex=hb.pos.x-c.pos.x,ez=hb.pos.z-c.pos.z,e=Math.hypot(ex,ez);if(e>0.9){I.x=ex/e;I.z=ez/e;I.mag=1;I.sprintHeld=e>3;} if(Math.random()<0.01)I.b2Down=true; if(Math.random()<0.004)I.b4Down=true;}
   else if(hb===c){const bx=S.attack[0]*12.725,ex=bx-c.pos.x,ez=-c.pos.z,e=Math.hypot(ex,ez);I.x=ex/e;I.z=ez/e;I.mag=e>6?1:0;if(e<=6.5&&Math.random()<0.03){I.b1Down=I.b1=true;} if(Math.random()<0.01)I.b2Down=true;} }
  try{g.tick(1);}catch(e){err=String(e.stack||e).slice(0,400);break;}
  if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click();}if(S.phase==='timeout'){S.showT=0;const b=document.getElementById('subGo');b&&b.click();}
  if(S.gameT===lastT){stuckT++;maxStuck=Math.max(maxStuck,stuckT);}else{stuckT=0;lastT=S.gameT;}
  const m=S.dmap;if(m){const k=m.join('');if(k!==key){key=k;swaps++;}if([...m].sort().join('')!=='01234')bad++;}else key='';
  if(S.phase==='live'){live++;const h=g.ball.holder;if(h&&h.team===1&&S.fc){defN++;const def=g.teams[0],dm=S.dmap,gd=dm?def.find(q=>dm[q.idx]===h.idx):def[h.idx];if(!gd||Math.hypot(gd.pos.x-h.pos.x,gd.pos.z-h.pos.z)>4)noGuard++;}}
 }
 return {swaps,bad,err,live,maxStuck,score:S.score,noGuard:+(noGuard/Math.max(1,defN)).toFixed(3),wd:(window.__wd||[]).length};}'''
async def main():
    T = int(sys.argv[1]) if len(sys.argv) > 1 else 300; sd = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    async with G(port=8360, q='manual&fast&pr=.4&norender&botinput&q=120', size=(400, 240)) as g:
        await g.pg.click('#start'); r = await g.ev(JS, [T, sd]); print(r); assert not r['err'] and not r['bad'] and not g.err
asyncio.run(main())
