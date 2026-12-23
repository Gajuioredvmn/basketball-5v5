# 真的比賽裡（有人防守）玩家切入時：從哪裡起跳、飛多遠、手臂打多直   gamereach.py [秒數=900] [加速 0/1=1] [按的距離=4.6] [種子=3]
from play import *
import collections, numpy as np
JS = r'''([T,SP,PD,seed])=>{const g=__g,S=g.S,I=g.inp;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const out=[],f2=x=>+(+x).toFixed(2);let R=null,held=0;
 for(let i=0;i<T*60;i++){if(S.phase==="intro")S.introT=99;if(S.phase==="replay")S.replay.t=99;if(S.phase==="timeout"){S.showT=0;document.getElementById("subGo").click();}if(S.phase==="over")g.newGame();if(S.phase==="break")document.getElementById("brkBtn").click();
  const c=g.ctrl;I.mag=0;I.b1=I.b1Down=I.b1Up=I.b2Down=false;I.sprintHeld=false;if(S.phase==="inbound"&&S.ib&&S.ib.team===0&&S.ib.step==="wait"&&S.ib.t>.6)I.b2Down=true;
  if(c&&g.ball.holder===c&&S.phase==="live"){const bx=g.basketX(0),dx=bx-c.pos.x,dz=-c.pos.z,l=Math.hypot(dx,dz)||1;I.x=dx/l;I.z=dz/l;I.mag=1;I.sprintHeld=!!SP;if(!c.action&&l<PD&&c.drib){if(!R||R.p!==c||R.done){R={p:c,press:f2(l),v:f2(Math.hypot(c.vel.x,c.vel.z)),t:S.gameT};}I.b1=true;I.b1Down=i%14===0;}}
  g.tick(1);
  if(R&&!R.done){const p=R.p,an=p.A.an,A=an.act;if(['layup','dunk'].includes(p.action)&&A&&A.ev.off!=null&&A.ev.rel!=null){R.k=p.action;R.n=A.name;const D=Math.hypot(g.basketX(0)-p.pos.x,p.pos.z);if(R.off==null&&an.f>=A.ev.off)R.off=f2(D);if(R.rel==null&&an.f>=A.ev.rel-.5){R.rel=f2(D);const h=p.A.hand!=null?(A.mir?0:1):1;let e=0;for(const q of [0,1]){const b=p.A.body.P,s=(q?11:7)*3,o=[0,0,0];p.A.palm(q,o);e=Math.max(e,Math.hypot(o[0]-b[s],o[1]-b[s+1],o[2]-b[s+2])/(p.A.aA+p.A.aB+.06*p.A.k));}R.arm=f2(e);R.done=1;out.push([R.k,R.n,R.press,R.v,R.off,R.rel,R.arm,p.name]);}}
   else if(p.action==='shoot'){R.done=1;out.push(['shoot',A&&A.name,R.press,R.v,null,null,null,p.name]);}
   else if(S.gameT-R.t>3||g.ball.holder!==p&&!p.action)R.done=1;}}
 return out;}'''
async def main():
    a = sys.argv; v = [float(x) for x in a[1:]]; T, SP, PD, sd = (v + [900, 1, 4.6, 3][len(v):])[:4]
    async with G(port=8270, q='manual&fast&pr=.3&norender&botinput&q=600', size=(300, 200)) as g:
        await g.ev('()=>{const g=__g;g.newGame();g.S.introT=99;}'); R = await g.ev(JS, [T, SP, PD, sd]); print('次數', len(R), collections.Counter(r[0] for r in R), g.err[:2])
        for k in ('layup', 'dunk'):
            L = [r for r in R if r[0] == k and r[4] is not None and r[5] is not None]
            if not L: continue
            o, e, m = (np.array([r[i] for r in L]) for i in (4, 5, 6)); print(k, len(L), '起跳離框 中位', np.median(o).round(2), '10/90%', np.percentile(o, [10, 90]).round(2), '出手離框', np.median(e).round(2), '飛行', np.median(o - e).round(2), '手臂', np.median(m).round(2), '最短', m.min())
            print('   ', [(r[1], r[2], r[3], r[4], r[5], r[6]) for r in L][:16])
asyncio.run(main())
