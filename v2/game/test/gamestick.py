# 正式比賽裡所有持球者運球時「球貼在腳／小腿上」的統計（含電腦球員、各種身材、過人招式）：gamestick.py [秒數=600] [種子=1]
from play import *; import collections, json
async def main():
    a = sys.argv; sec = int(a[1]) if len(a) > 1 else 600; sd = int(a[2]) if len(a) > 2 else 1
    async with G(q='manual&fast&pr=.3&norender&botinput&q=600', size=(300, 200)) as g:
        await g.ev('([seed])=>{let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const g=__g;g.newGame();g.S.introT=99;window.__ev=[];window.__run=null;window.__n=[0,0,0];}', [sd])
        for i in range(sec // 10):
            r = await g.ev('''()=>{const g=__g,S=g.S,I=g.inp,B=g.ball,db=g.db;const seg=(a,b,x,y,z)=>{const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],l=ax*ax+ay*ay+az*az||1e-9,t=Math.max(0,Math.min(1,((x-a[0])*ax+(y-a[1])*ay+(z-a[2])*az)/l));return Math.hypot(x-a[0]-ax*t,y-a[1]-ay*t,z-a[2]-az*t);};
 for(let i=0;i<600;i++){if(S.phase==="intro")S.introT=99;if(S.phase==="replay")S.replay.t=99;if(S.phase==="timeout"){S.showT=0;document.getElementById("subGo").click();}if(S.phase==="over")g.newGame();if(S.phase==="break")document.getElementById("brkBtn").click();
 const c=g.ctrl;I.mag=0;I.b1=I.b1Down=I.b1Up=I.b2=I.b2Down=false;if(S.phase==="inbound"&&S.ib&&S.ib.team===0&&S.ib.step==="wait"&&S.ib.t>0.9){I.b2Down=true;I.b2=true;}
 if(c&&B.holder===c&&S.phase==="live"){const bx=g.basketX(0),dx=bx-c.pos.x,dz=-c.pos.z,l=Math.hypot(dx,dz)||1,w=Math.sin(S.gameT*1.3)*.8;I.x=dx/l*Math.cos(w)-dz/l*Math.sin(w);I.z=dz/l*Math.cos(w)+dx/l*Math.sin(w);I.mag=l>2.5?(Math.sin(S.gameT*.7)>.3?1:.7):0;I.sprintHeld=Math.sin(S.gameT*.5)>.2;if(l<3.6&&!c.action){I.b1=true;I.b1Down=i%20===0;}}
 g.tick(1);const p=B.holder,N=window.__n;N[0]++;let hit=false,lab=null;
 if(p&&B.state==="held"&&p.A.bl.m==="drib"&&S.phase==="live"){N[1]++;const A=p.A,bl=A.bl,P=A.body.P,J=k=>[P[k*3],P[k*3+1],P[k*3+2]];let lg=1e9,wh=-1;[[15,16],[16,17],[19,20],[20,21]].forEach((q,j)=>{const d=seg(J(q[0]),J(q[1]),bl.x,bl.y,bl.z)-.055;if(d<lg){lg=d;wh=j;}});
   if(lg<.135){hit=true;N[2]++;const an=A.an,fi=Math.max(0,Math.min(db.N-1,Math.round(an.f))),cl=db.clips[db.cid[fi]];lab={num:p.num+p.team*100,user:g.ctrl===p&&p.team===0?1:0,act:p.action||"-",clip:cl.n,f:Math.round(an.f-cl.s),fly:bl.fly?1:0,y:+bl.y.toFixed(2),v:+Math.hypot(p.vel.x,p.vel.z).toFixed(1),part:["左小腿","左腳掌","右小腿","右腳掌"][wh],lg:+lg.toFixed(3),hand:bl.h,k:+A.k.toFixed(2)};}}
 if(p&&B.state==="held"&&p.A.bl.m==="drib"&&S.phase==="live"){const bl=p.A.bl,W=window,P=p.A.body.P;if(W.__lp===p&&bl.fly&&W.__ly<bl.y&&W.__ly<=W.__ly2&&W.__ly<.2){const h2=(a,b)=>{const ax=P[b*3]-P[a*3],az=P[b*3+2]-P[a*3+2],l=ax*ax+az*az||1e-9,t=Math.max(0,Math.min(1,((W.__lx-P[a*3])*ax+(W.__lz-P[a*3+2])*az)/l));return Math.hypot(W.__lx-P[a*3]-ax*t,W.__lz-P[a*3+2]-az*t);};const d=Math.min(h2(16,17),h2(20,21)),f=p.facing,rx=W.__lx-P[0],rz=W.__lz-P[2];(W.__b=W.__b||[]).push([+d.toFixed(3),+(rx*Math.sin(f)+rz*Math.cos(f)).toFixed(2),+(rx*Math.cos(f)-rz*Math.sin(f)).toFixed(2),+Math.hypot(p.vel.x,p.vel.z).toFixed(1),p.num+p.team*100,p.action?1:0,+p.A.k.toFixed(2)]);}W.__ly2=W.__lp===p?W.__ly:9;W.__ly=bl.fly?bl.y:9;W.__lx=bl.x;W.__lz=bl.z;W.__lp=p;}else{window.__lp=null;}
 const R=window.__run;if(hit){if(!R)window.__run={n:1,a:lab,min:lab.lg,ymin:lab.y,ymax:lab.y};else{R.n++;R.min=Math.min(R.min,lab.lg);R.ymin=Math.min(R.ymin,lab.y);R.ymax=Math.max(R.ymax,lab.y);}}else if(R){window.__ev.push(R);window.__run=null;}}
 return [S.phase,S.score.join("-"),window.__n,window.__ev.length];}''')
        ev = await g.ev('window.__ev'); n = r[2]; print(r[:2], g.err[:2]); L = [e for e in ev if e['n'] >= 4]
        print(f'運球 {n[1]/60:.0f} 秒；球貼著腳／小腿 {n[2]} 格（{n[2]/max(1,n[1]):.1%}）；事件 {len(ev)} 次，4 格以上 {len(L)} 次（每分鐘 {len(L)/(n[1]/3600):.1f} 次），最長 {max([e["n"] for e in ev] or [0])} 格')
        import numpy as np; Bn = np.array(await g.ev('window.__b||[]'))
        if len(Bn):
            d = Bn[:, 0] - .12 - .05; print(f'落地共 {len(Bn)} 拍；球面離腳掌邊緣（公分）分位 2/10/25/50/75/90：', (np.percentile(d, [2, 10, 25, 50, 75, 90]) * 100).round(0), f' 小於 3 公分 {np.mean(d < .03):.0%}  小於 8 公分 {np.mean(d < .08):.0%}  小於 15 公分 {np.mean(d < .15):.0%}')
            for nm, m in (('站著或慢走(<1.5)', Bn[:, 3] < 1.5), ('跑(1.5~4)', (Bn[:, 3] >= 1.5) & (Bn[:, 3] < 4)), ('衝刺(>4)', Bn[:, 3] >= 4), ('做招式中', Bn[:, 5] > 0)):
                if m.sum() > 5: print(f'   {nm} {m.sum()} 拍：中位 {np.median(d[m])*100:.0f} 公分，小於 8 公分 {np.mean(d[m] < .08):.0%}；落點相對骨盆 前 {np.median(Bn[m, 1]):.2f} 側 {np.median(np.abs(Bn[m, 2])):.2f}')
        for key in ('clip', 'act', 'part', 'num', 'user'): print('  ', key, collections.Counter(str(e['a'][key]) for e in L).most_common(8))
        for e in sorted(L, key=lambda e: -e['n'])[:14]: print('  ', e['n'], '格 最近', e['min'], 'y', e['ymin'], '~', e['ymax'], json.dumps(e['a'], ensure_ascii=False))
asyncio.run(main())
