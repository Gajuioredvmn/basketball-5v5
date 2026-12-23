# 站著時重心有沒有落在兩腳中間（歪斜、像要倒）  balance.py 分鐘 種子
from play import *
JS = r'''([N])=>{const g=__g,S=g.S,W=window,R=W.__ba=W.__ba||{n:0,h:new Array(12).fill(0),by:{},tot:{}},H=W.__bh=W.__bh||new Map();for(let i=0;i<N;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;
 for(const p of [...g.players,...g.refs]){if(!p.A)continue;const v=Math.hypot(p.vel.x,p.vel.z);let t=H.get(p)||0;t=v<.3?t+1/60:0;H.set(p,t);if(t<.35||i%3)continue;const A=p.A,an=A.an,P=A.body.P,k=A.k;if(an.act&&an.act.air)continue;const cx=P[0]*.55+P[9]*.45,cz=P[2]*.55+P[11]*.45,m=(a)=>(P[16*3+a]+P[17*3+a]+P[20*3+a]+P[21*3+a])/4;
  const ax=(P[48]+P[51])/2,az=(P[50]+P[53])/2,bx=(P[60]+P[63])/2,bz=(P[62]+P[65])/2,dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1,u=Math.max(0,Math.min(1,((cx-ax)*dx+(cz-az)*dz)/l2)),d=Math.hypot(cx-ax-dx*u,cz-az-dz*u)/k;R.n++;R.h[Math.min(11,Math.floor(d/.025))]++;const nm=(an.ov&&an.ov.w>.4?'ov:'+an.ov.name:an.act?an.act.name:'~'+A.mode+':'+an.db.clips[an.db.cid[Math.round(an.f)]].n);R.tot[nm]=(R.tot[nm]||0)+1;if(d>.13){const q=R.by[nm]=R.by[nm]||{n:0,m:0};q.n++;q.m=Math.max(q.m,d);}}}return 0}'''
async def main():
    async with G(q='auto&manual&fast&pr=.5&norender&q=180&seed=' + sys.argv[2], size=(400, 240)) as g:
        for _ in range(int(float(sys.argv[1]) * 4)): await g.ev(JS, [900])
        R = await g.ev('__ba'); bad = sum(q['n'] for q in R['by'].values()); print('格數', R['n'], '重心偏出 13 公分', f"{bad/R['n']*100:.2f}%", '分布(2.5cm一格)', [round(x / R['n'] * 100, 1) for x in R['h']])
        for k, q in sorted(R['by'].items(), key=lambda x: -x[1]['n'])[:25]: print(f"{k:26s} {q['n']:5d}/{R['tot'][k]:6d} {q['n']/R['tot'][k]*100:5.1f}% 最大{q['m']*100:.0f}cm")
asyncio.run(main())
