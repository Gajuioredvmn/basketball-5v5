"""每次傳球：起手前估的被抄機會、真的離手時的機會、結果（接到／被抄／被碰掉），看電腦是在哪一種情況下亂傳。passlog.py 分鐘 亂數"""
from play import *
JS=r'''([mins,seed])=>{const g=__g,S=g.S,b=g.ball;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};S.qlen=720;g.newGame();globalThis.PLOG=[];const ball_q=()=>{const k=b.poke,ps=cur.ps,q=k&&k.defender,f=ps.from;return [q?q.role+(q===ps.to?'收':q.team===f.team?'友':'敵'):'?','出手後'+(ps.t||0).toFixed(2),'高'+b.pos.y.toFixed(1),'離傳球人'+Math.hypot(b.pos.x-f.pos.x,b.pos.z-f.pos.z).toFixed(1),q?'他離傳球人'+Math.hypot(q.pos.x-f.pos.x,q.pos.z-f.pos.z).toFixed(1):'',ps.carom?'彈':'',ps.untouched?'沒碰':'',ps.cut?'攔':'']};const pos=[0,0];
 let cur=null;const O=[];for(let i=0;i<60*60*mins;i++){if(S.phase==='intro')S.introT=99;const was=S.poss;g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}if(S.poss!==was&&S.poss>=0)pos[S.poss]++;
  const e=PLOG[PLOG.length-1];if(e&&e!==cur){if(cur&&!cur.end)cur.end="沒傳出去";cur=e;O.push(e)}
  if(cur&&!cur.end&&cur.ps){if(cur.ps.deflected&&!cur.tip){cur.tip=1;const q=ball_q();cur.tw=q}if(b.holder&&b.holder.action!=='pass'||b.holder&&b.pass!==cur.ps){cur.end=b.holder.team===cur.team?'自己人':'對手'}else if(S.phase!=='live')cur.end='停錶'}else if(cur&&!cur.end&&S.phase!=='live')cur.end='沒傳停錶'}
 for(const e of O)delete e.ps;return {O,pos}}'''
async def main():
    a=sys.argv
    async with G(9300+os.getpid()%200,(300,200),'auto&manual&fast&pr=.3&norender&clubs='+os.environ.get('CL','0,1')) as g:
        R=await g.ev(JS,[float(a[1]),int(a[2])]); assert not g.err,g.err[:2]
    O=R['O']; print('回合',R['pos'],'傳球',len(O)); import collections
    for nm,f in (('起手前估 0',lambda e:e['p']==0),('0~.1',lambda e:0<e['p']<=.1),('.1~.2',lambda e:.1<e['p']<=.2),('.2~.35',lambda e:.2<e['p']<=.35),('>.35',lambda e:e['p']>.35)):
        L=[e for e in O if f(e)]; c=collections.Counter(e.get('end') for e in L); print(nm.ljust(12),len(L),dict(c),'離手時平均 %.2f'%(sum(e.get('cp',0) for e in L)/max(1,len(L))),'起手到離手 %.2f'%(sum(e.get('rel',0) for e in L)/max(1,len(L))))
    for e in O:
        if e.get('end') in('對手','停錶') or e.get('tip'): print(e)
asyncio.run(main())
