# 左右手臂有沒有互相穿過去；坐著、站著的場邊人員手臂有沒有插進自己身體   armarm.py 分鐘 種子
from play import *
JS = r'''([N])=>{const g=__g,S=g.S,W=window,R=W.__aa=W.__aa||{n:0,by:{},tot:{},bd:{}};const cl=x=>Math.max(0,Math.min(1,x));
 const sg=(A,B,C,D)=>{const u=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],v=[D[0]-C[0],D[1]-C[1],D[2]-C[2]],r=[A[0]-C[0],A[1]-C[1],A[2]-C[2]],dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2],a1=dot(u,u),e=dot(v,v),f=dot(v,r),c1=dot(u,r),b1=dot(u,v),den=a1*e-b1*b1;let s=den>1e-9?cl((b1*f-c1*e)/den):0,t=(b1*s+f)/e;if(t<0){t=0;s=cl(-c1/a1);}else if(t>1){t=1;s=cl((b1-c1)/a1);}let q=0;for(let i=0;i<3;i++){const z=A[i]+u[i]*s-C[i]-v[i]*t;q+=z*z;}return [Math.sqrt(q),s,t];};
 const all=()=>[...g.players.map(p=>['場上',p]),...[...g.roster[0],...g.roster[1]].filter(p=>!p.onCourt&&p.A).map(p=>['板凳',p]),...g.refs.map(p=>['裁判',p]),...g.side.coaches.map(p=>['教練',p]),...g.side.dancers.map(p=>['啦啦隊',p]),...g.crew.map(p=>['主播',p]),...g.desk.map(p=>['記錄',p])];
 for(let i=0;i<N;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(i%4)continue;for(const [gr,p] of all()){if(!p.A||p.hidden)continue;const A=p.A,b=A.body,P=b.P,k=A.k,an=A.an,nm=gr+' '+(an.ov&&an.ov.w>.4?'ov:'+an.ov.name:an.act?an.act.name:'~'+A.mode);R.n++;R.tot[nm]=(R.tot[nm]||0)+1;const pt=j=>[P[j*3],P[j*3+1],P[j*3+2]],tip=h=>{const w=h?13:9,e=w-1,D=b.D,o=w*4,x=(h?-1:1)*.15*k,X=D[o],Y=D[o+1],Z=D[o+2],Q=D[o+3];return [P[w*3]+x*(1-2*(Y*Y+Z*Z)),P[w*3+1]+x*2*(X*Y+Z*Q),P[w*3+2]+x*2*(X*Z-Y*Q)];};
   const LE=pt(8),LW=pt(9),LT=tip(0),RE=pt(12),RW=pt(13),RT=tip(1);let m=0,w='';for(const [a,b1,c,d,ra,n] of [[LE,LW,RE,RW,.070,'前臂×前臂'],[LE,LW,RW,RT,.052,'左前臂×右手'],[LW,LT,RE,RW,.052,'右前臂×左手'],[LW,LT,RW,RT,.034,'手×手']]){const q=ra*k-sg(a,b1,c,d)[0];if(q>m){m=q;w=n;}}
   if(m>.015){const q=R.by[nm]=R.by[nm]||{n:0,m:0,w:{}};q.n++;q.m=Math.max(q.m,m);q.w[w]=(q.w[w]||0)+1;}
   if(gr!=='場上'){let dm=0,dw='';for(const h of [0,1]){const e=h?RE:LE,wr=h?RW:LW;for(const [n,t,r] of [['肘',0,.041],['前臂',.35,.038],['前臂',.7,.032],['手',1.25,.022]]){const T=h?RT:LT,x=t<=1?[0,1,2].map(j=>e[j]+(wr[j]-e[j])*t):[0,1,2].map(j=>wr[j]+(T[j]-wr[j])*.5),d=g.depth(A.S,b,x[0],x[1],x[2],r*k,[0,1,2,3,4,5,6,7,10,11]);if(d>dm){dm=d;dw=n;}}}if(dm>.025){const q=R.bd[nm]=R.bd[nm]||{n:0,m:0,w:{}};q.n++;q.m=Math.max(q.m,dm);q.w[dw]=(q.w[dw]||0)+1;}}}}return 0}'''
async def main():
    async with G(q='auto&manual&fast&pr=.5&norender&q=180&seed=' + sys.argv[2], size=(400, 240)) as g:
        for _ in range(int(float(sys.argv[1]) * 4)): await g.ev(JS, [900])
        R = await g.ev('__aa'); print('人格數', R['n'], '手臂互穿>1.5公分', f"{sum(q['n'] for q in R['by'].values())/R['n']*100:.2f}%", '場邊的人手插身體>2.5公分', f"{sum(q['n'] for q in R['bd'].values())/R['n']*100:.2f}%")
        for t, k_ in (('互穿', 'by'), ('插身體', 'bd')):
            print('--', t)
            for k, q in sorted(R[k_].items(), key=lambda x: -x[1]['n'])[:22]: print(f"{k:22s} {q['n']:5d}/{R['tot'][k]:6d} {q['n']/R['tot'][k]*100:5.1f}% 最深{q['m']*100:.1f}cm", q['w'])
asyncio.run(main())
