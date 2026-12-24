# 邊線發球後逐格追：接球的人有沒有運球、球在哪、速度多少   ibtrace.py [team=0 我方｜1 敵方] [搖桿=1 一直推｜0 不推｜2 接到球後 0.5 秒才推] [次數=4]
from play import *; import json, os
async def main():
    a = sys.argv; tm = int(a[1]) if len(a) > 1 else 0; push = int(a[2]) if len(a) > 2 else 1; N = int(a[3]) if len(a) > 3 else 4
    async with G(q='manual&fast&pr=.3&norender&botinput&q=600', size=(300, 200)) as g:
        await g.ev('()=>{const g=__g;g.newGame();g.S.introT=99;}')
        await g.ev('()=>{window.__st=[];for(const p of __g.players){let u=p.usedDrib;Object.defineProperty(p,"usedDrib",{configurable:true,get(){return u;},set(v){if(v&&!u&&__g.S.phase==="live")window.__st.push([p.num,p.team,(new Error().stack||"").split("\\n").slice(2,7).map(x=>x.trim().split(" ")[1]).join(" < ")]);u=v;}});}}')
        await g.ev('()=>{const g=__g,S=g.S;for(let i=0;i<900&&S.phase!=="live";i++){if(S.phase==="intro")S.introT=99;g.tick(1);}for(let i=0;i<200;i++)g.tick(1);}')
        for k in range(N):
            r = await g.ev('''([tm,push,k])=>{const g=__g,S=g.S,I=g.inp,B=g.ball;const z=(k%2?-1:1)*(g.HZ+0.6),x=[-6,3,-2,7][k%4];
 g.deadBall({team:tm,kind:"side",x,z},0.8);const out=[];let catchT=-1,rec=null;
 for(let i=0;i<1500;i++){I.mag=0;I.b2=I.b2Down=I.b1=I.b1Down=false;const c=g.ctrl;
  if(S.phase==="inbound"&&S.ib&&S.ib.team===0&&S.ib.step==="wait"&&S.ib.t>0.9){I.b2Down=true;I.b2=true;}
  if(tm===0&&c){const bx=g.basketX(0),dx=bx-c.pos.x,dz=-c.pos.z,l=Math.hypot(dx,dz)||1;const on=push===1||(push===2&&catchT>=0&&i-catchT>30);if(on){I.x=dx/l;I.z=dz/l;I.mag=1;}}
  const ph0=S.phase;g.tick(1);const h=B.holder;
  if(catchT<0&&ph0==="inbound"&&S.phase==="live"&&h){catchT=i;rec=h;}
  if(catchT>=0){const p=rec,b=p.A.bl;out.push([i-catchT,+Math.hypot(p.vel.x,p.vel.z).toFixed(1),p.drib?1:0,p.usedDrib?1:0,b.m,+(b.y||0).toFixed(2),p.action||"",B.holder===p?1:0,g.ctrl===p?1:0,+I.mag.toFixed(1),+(p.holdT||0).toFixed(2),(()=>{const A=p.A,db=A.db,i=Math.max(0,Math.min(db.N-1,Math.round(A.an.f))),c=db.clips[db.cid[i]];return [c.n,Math.round(A.an.f-c.s),db.bs[i],b.fly?1:0,A.an.set===A.sets.dribR?'dR':A.an.set===A.sets.dribL?'dL':A.an.set===A.sets.hold?'h':A.an.set===A.sets.tri?'t':'?'];})()]);if(i-catchT>150||B.holder!==p)break;}}
 const st=window.__st.slice();window.__st.length=0;return {rec:rec&&rec.num,catchT,out,st};}''', [tm, push, k])
            o = r['out']; print('接球者', r['rec'], '共', len(o), '格', '收球來源', r['st'][-3:]); first = next((x[0] for x in o if x[2]), None); d = sum(x[1] for x in o if not x[2] and not x[3]) / 60
            low = next((x[0] for x in o if x[2] and x[5] < 0.5), None); print('  開始運球在第', first, '格；之前拿著球移動', round(d, 2), 'm；球第一次落到 0.5m 以下在第', low, '格')
            print('  [格, 速度, 運球中, 球模式, 球高, 片段, 片段內第幾格, 片段說球在哪(0無 1左手 2右手 3空中), 球在飛, 動作組]'); print('  ', [[x[0], x[1], x[2], x[4], x[5]] + x[11] for x in o[:int(os.environ.get('NF', '90')):3]])
asyncio.run(main())
