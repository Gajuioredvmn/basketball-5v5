"""連線打完一整場（每節 40 秒）：有延遲、會掉封包。兩邊都有人在打；檢查階段、比分、時間、場上的人都跟得上，客人投得進、傳得出去、罰得了球，節間按得了繼續。
用法：online_game.py [單程延遲毫秒] [掉包率] [每位客人的隊伍，例如 1 或 0,1,1]"""
import asyncio,sys,json,collections,os
from online_pair import Pair
H="""const S=g.S,I=g.inp,p=g.ctrl2(),b=g.ball,h=b.holder;I.x=I.z=I.mag=0;if(!p||S.phase!=='live'&&S.phase!=='inbound'&&S.phase!=='ft')return;const mt=p.team,s=S.attack[mt];
 if(S.phase==='inbound'){if(S.ib&&S.ib.team===mt&&S.ib.step==='wait'&&S.gameT%1<.02)I.b2Down=true;return}
 if(S.phase==='ft'){if(S.ft&&S.ft.shooter===p){const k=S.gameT%2;if(k<.02){I.b1Down=true;I.b1=true}else if(k>.5&&k<.53){I.b1=false;I.b1Up=true}}return}
 let tx=b.pos.x,tz=b.pos.z*.8;if(h===p){tx=s*11.6;tz=0;const d=Math.hypot(p.pos.x-s*12.7,p.pos.z);if(!SHOT&&(d<4||S.shotClock<5)){SHOT=S.gameT;I.b1Down=true;I.b1=true}else if(!SHOT&&S.fc&&p.holdT!==0){window.HT=(window.HB===p?(window.HT||0):0)+1/60;window.HB=p;const mate=g.LINK.host&&g.LINK.seat.p.team===mt?g.LINK.seat.p:(Math.floor(S.gameT/7)%2?g.teams[mt].find(q=>q!==p):null);if(mate&&HT>1.1){const mx=mate.pos.x-p.pos.x,mz=mate.pos.z-p.pos.z,ml=Math.hypot(mx,mz)||1;I.x=mx/ml;I.z=mz/ml;I.mag=1;I.b2Down=true;HT=-1;HN++;return}}if(SHOT&&p.sh&&p.sh.t>=p.sh.T&&I.b1){I.b1=false;I.b1Up=true}}else if(h&&h.team===mt){tx=s*SX;tz=SZ}if(SHOT&&S.gameT-SHOT>1.2){SHOT=0;I.b1=false}
 const dx=tx-p.pos.x,dz=tz-p.pos.z,l=Math.hypot(dx,dz)||1;if(l>.5){I.x=dx/l;I.z=dz/l;I.mag=1}I.sprintHeld=h===p;"""
async def main():
    lag=float(sys.argv[1]) if len(sys.argv)>1 else 60; loss=float(sys.argv[2]) if len(sys.argv)>2 else .05; teams=[int(x) for x in sys.argv[3].split(',')] if len(sys.argv)>3 else [0]
    async with Pair(port=9320,q='manual&fast&pr=.5&botinput&norender&q=600',guests=len(teams)) as P:
        for p,x,z in zip(P.p,(5,6,2,7.5,5),(4.6,-4.6,5,0,-5.5)): await p.evaluate("([x,z])=>{window.SHOT=0;window.HN=0;window.HT=0;window.SX=x;window.SZ=z}",[x,z])
        await P.start(qlen=40,lag=lag,loss=loss,teams=teams); ph=collections.Counter(); bad=collections.Counter(); seen=set(); n=0; far=0; pics=0; st=None
        await P.h.evaluate("()=>{const g=__g;window.__E={shot:0,made:0,pass:0,ft:0,grade:{}};let ls=null,lp=null;const S=g.S;window.__obs=()=>{const b=g.ball,q=g.LINK.seat&&g.LINK.seat.p;if(b.shot&&b.shot!==ls){ls=b.shot;if(ls.shooter===q||ls.shooter&&ls.shooter===window.__lastq){if(ls.kind==='ft')__E.ft++;else __E.shot++;const k=ls.shooter.shotGrade;__E.grade[k]=(__E.grade[k]||0)+1}}if(b.pass&&b.pass!==lp){lp=b.pass;if(b.pass.from===window.__lastq)__E.pass++}window.__lastq=q}}")
        while n<9000:
            await P.step(6,H+";window.__obs&&__obs()",H); n+=1
            if n%5: continue
            a,c=[await p.evaluate("()=>{const g=__g,S=g.S;return {ph:S.phase,q:S.quarter,sc:S.score.slice(),clk:S.clock,on:g.teams.map(t=>t.map(p=>p.num).join()).join('|'),me:g.LINK.host?g.LINK.seat.p.num:g.ctrl2()&&g.ctrl2().num,b:g.ball.pos.toArray(),brk:document.getElementById('brk').classList.contains('show'),delay:g.LINK.delay,pos:g.teams.flat().map(p=>[p.pos.x,p.pos.z])}}") for p in (P.h,P.g)]
            seen.add((a['ph'],a['q'])); ph[a['ph']]+=1; same=st==(a['ph'],tuple(a['sc']),a['on'],a['me']); st=(a['ph'],tuple(a['sc']),a['on'],a['me'])
            if same:   # 狀態已經穩定至少半秒才比
                for k in ('ph','q','sc','on','me','brk'):
                    if a[k]!=c[k]: bad[k]+=1
                if abs(a['clk']-c['clk'])>1: bad['clk']+=1
                e=max(((x[0]-y[0])**2+(x[1]-y[1])**2)**.5 for x,y in zip(a['pos'],c['pos'])); far+=e>2.2
            dup=await P.h.evaluate("()=>{const L=[__g.ctrl2(),...__g.humans.map(h=>h.p)];return [new Set(L).size!==L.length,__g.humans.some(h=>h.p.team!==h.team)]}"); bad['同一人']+=dup[0]; bad['換錯隊']+=dup[1]
            if a['ph']=='break' and a['brk']: await P.g.evaluate("()=>document.getElementById('brkBtn').click()")
            if a['ph']=='over': break
        E=await P.h.evaluate("()=>__E"); by=await P.h.evaluate("()=>__g.humans.reduce((a,h)=>a+h.tr.bytes,0)"); up=await P.g.evaluate("()=>__g.LINK.tr.bytes"); T=n*.1
        print(f'延遲 {lag} 毫秒、掉包 {loss}｜比賽跑了 {T:.0f} 秒｜終場 {a["sc"]}｜階段 {dict(ph)}｜不同步 {dict(bad)}｜位置差超過 2.2 公尺 {far}｜客人 {E}｜緩衝 {c["delay"]:.3f}｜下行 {by/T/1024:.0f} KB/s 上行 {up/T/1024:.1f} KB/s'); assert not P.err,P.err[:3]
        bad=+bad; N=sum(ph.values()); assert a['ph']=='over' and sum(bad.values())<N*.02 and E['shot']>1,(bad,N,E)
if __name__=="__main__": asyncio.run(main())
