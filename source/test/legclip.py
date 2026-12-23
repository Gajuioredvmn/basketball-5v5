# 兩隻腳、兩條小腿、膝蓋有沒有互相穿過去   python3 legclip.py 分鐘 種子 [user]
from play import *
JS = r'''([N,user])=>{const g=__g,S=g.S,W=window,I=g.inp,R=W.__lc=W.__lc||{n:0,by:{},tot:{},d:[]};const cl=x=>Math.max(0,Math.min(1,x));
 const seg=(P,a,b,c,d,ea,ec)=>{const A=[P[a*3],P[a*3+1],P[a*3+2]],B=[P[b*3],P[b*3+1],P[b*3+2]],C=[P[c*3],P[c*3+1],P[c*3+2]],D=[P[d*3],P[d*3+1],P[d*3+2]];for(let i=0;i<3;i++){B[i]+=(B[i]-A[i])*ea;D[i]+=(D[i]-C[i])*ec;}const u=B.map((x,i)=>x-A[i]),v=D.map((x,i)=>x-C[i]),r=A.map((x,i)=>x-C[i]),dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2],a1=dot(u,u),e=dot(v,v),f=dot(v,r),c1=dot(u,r),b1=dot(u,v),den=a1*e-b1*b1;let s=den>1e-9?cl((b1*f-c1*e)/den):0,t=(b1*s+f)/e;if(t<0){t=0;s=cl(-c1/a1);}else if(t>1){t=1;s=cl((b1-c1)/a1);}let q=0;for(let i=0;i<3;i++){const z=A[i]+u[i]*s-C[i]-v[i]*t;q+=z*z;}return Math.sqrt(q);};
 for(let i=0;i<N;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='break')document.getElementById('brkBtn').click();if(S.phase==='intro')S.introT=99;
  if(user){W.ut=(W.ut||0)-1;if(W.ut<=0){W.ut=20+Math.random()*50;const a=Math.random()*6.28;I.x=Math.cos(a);I.z=Math.sin(a);I.mag=Math.random()<.2?0:1;I.sprintHeld=Math.random()<.4;const r=Math.random();if(r<.35)I.b2Down=true;else if(r<.6)I.b4Down=true;}}
  if(i%2)continue;for(const p of g.players){const A=p.A,P=A.body.P,k=A.k,an=A.an;R.n++;const nm=an.act?an.act.name:'~'+A.mode+(Math.hypot(p.vel.x,p.vel.z)>.6?'':'(站)');R.tot[nm]=(R.tot[nm]||0)+1;
   const ft=.094*k-seg(P,16,17,20,21,.6,.6),sh=.095*k-seg(P,15,16,19,20,0,0),kn=.13*k-Math.hypot(P[45]-P[57],P[46]-P[58],P[47]-P[59]),m=Math.max(ft,sh,kn);if(m>.02){const q=R.by[nm]=R.by[nm]||{n:0,m:0,w:{}};q.n++;q.m=Math.max(q.m,m);const w=m===ft?'腳':m===sh?'小腿':'膝蓋';q.w[w]=(q.w[w]||0)+1;}}}return 0;}'''
async def main():
    mn = float(sys.argv[1]); us = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    async with G(q=('auto&' if not us else '') + 'manual&fast&pr=.5&norender&q=180&botinput&seed=' + sys.argv[2], size=(400, 240)) as g:
        if us: await g.ev('()=>{const g=__g;g.newGame();g.S.introT=99;}')
        print(await g.ev('()=>{const d=__g.db.idx||null;return null}'))
        for _ in range(int(mn * 4)): await g.ev(JS, [900, us])
        R = await g.ev('__lc'); bad = sum(q['n'] for q in R['by'].values()); print('人格數', R['n'], '互穿超過 2 公分', bad, f"{bad/R['n']*100:.2f}%")
        for k, q in sorted(R['by'].items(), key=lambda x: -x[1]['n'])[:30]: print(f"{k:16s} {q['n']:5d}/{R['tot'][k]:6d} {q['n']/R['tot'][k]*100:5.1f}% 最深{q['m']*100:.1f}cm", q['w'])
asyncio.run(main())
