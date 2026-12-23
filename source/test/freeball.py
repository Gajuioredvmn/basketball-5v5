# 沒人拿的球有沒有穿過球員身體：freeball.py [秒數=300] [種子=3] [NOBB=1 關掉碰撞做對照]
from play import *
import collections
JS = r'''([T,seed,nobb])=>{const g=__g,S=g.S;window.NOBB=nobb;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const SEG=[...g.LEGS_,...g.TORSO_],out={n:0,free:0,in3:0,in6:0,ev:[],dunk:0,dunkIn:0};let run=null,dk=0;
 for(let i=0;i<T*60;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='timeout'){S.showT=0;const b=document.getElementById('subGo');b&&b.click();}if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click();}out.n++;
  const B=g.ball,st=B.state;if(g.players.some(p=>p.action==='dunk'||p.action==='hang'))dk=90;else dk--;
  if(!(st==='dead'||st==='loose')||(S.rb&&S.rb.st!=='loose')||B.holder||B.pos.y<0){run=null;continue;}out.free++;if(dk>0)out.dunk++;let m=0,who=null;
  for(const p of g.players){if(!p.A)continue;const d=g.depth(p.A.S,p.A.body,B.pos.x,B.pos.y,B.pos.z,.12,SEG);if(d>m){m=d;who=p;}}
  if(m>.03){out.in3++;if(dk>0)out.dunkIn++;}if(m>.06)out.in6++;if(m>.05){if(!run){run={n:0,m:0,t:+S.gameT.toFixed(1),w:who.name,a:who.action||who.A.mode,ng:+(who.noGrabT||0).toFixed(2),st,ph:S.phase,y:+B.pos.y.toFixed(2)};out.ev.push(run);}run.n++;run.m=Math.max(run.m,+m.toFixed(2));}else run=null;}
 return out;}'''
async def main():
    a = sys.argv; T = int(a[1]) if len(a) > 1 else 300; sd = int(a[2]) if len(a) > 2 else 3; nobb = bool(int(os.environ.get('NOBB', '0')))
    async with G(port=8391, q='auto&manual&fast&pr=.3&norender&q=300', size=(400, 240)) as g:
        r = await g.ev(JS, [T, sd, nobb]); f = max(1, r['free']); print(f"{'關掉碰撞' if nobb else '有碰撞'}：沒人拿的球 {r['free']} 格  插進身體 >3公分 {r['in3']/f:.1%}  >6公分 {r['in6']/f:.1%}  事件 {len(r['ev'])}  灌籃後 {r['dunk']} 格其中插進身體 {r['dunkIn']}")
        print(collections.Counter(e['a'] + ' ' + e['st'] + ' ' + e['ph'] for e in r['ev']).most_common(8))
        for e in sorted(r['ev'], key=lambda e: -e['m'])[:8]: print('  ', e)
asyncio.run(main())
