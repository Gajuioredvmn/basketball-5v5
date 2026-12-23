# 手肘、前臂、上臂有沒有插進自己的身體或大腿；兩腿有沒有互穿   python3 armclip.py 分鐘 種子 [user] [門檻公分=2]
from play import *
JS = r'''([N,user,TH])=>{const g=__g,S=g.S,W=window,I=g.inp,R=W.__ac=W.__ac||{n:0,by:{},ph:{},ev:[]},p3=[0,0,0];
 const pts=[['手肘',0,0,.043],['前臂後',1,.28,.040],['前臂中',1,.55,.036],['前臂前',1,.82,.030],['上臂下',2,.72,.047]];
 for(let i=0;i<N;i++){g.tick(1);if(S.phase==='over'){g.newGame();}if(S.phase==='break')document.getElementById('brkBtn').click();if(S.phase==='intro')S.introT=99;
  if(user){W.ut=(W.ut||0)-1;if(W.ut<=0){W.ut=20+Math.random()*50;const a=Math.random()*6.28;I.x=Math.cos(a);I.z=Math.sin(a);I.mag=Math.random()<.2?0:1;I.sprintHeld=Math.random()<.4;const r=Math.random();if(r<.2){I.b1Down=true;I.b1=true;setTimeout(()=>{},0);W.up=20+Math.random()*30;}else if(r<.35)I.b2Down=true;else if(r<.6)I.b4Down=true;}if(W.up>0&&--W.up<=0){I.b1=false;I.b1Up=true;}}
  if(i%2)continue;
  for(const p of g.players){const A=p.A,b=A.body,P=b.P,k=A.k,SH=A.S;R.n++;const nm=(A.an.ov&&A.an.ov.w>.4?'ov:'+A.an.ov.name:A.an.act?A.an.act.name:'~'+A.mode)+(A.bl.on?'*':'');let worst=0,wn='';
   for(const h of [0,1]){const w=h?13:9,e=w-1,s=w-2;for(const [n,m,t,r] of pts){let x,y,z;if(m===0){x=P[e*3];y=P[e*3+1];z=P[e*3+2];}else if(m===1){x=P[e*3]+(P[w*3]-P[e*3])*t;y=P[e*3+1]+(P[w*3+1]-P[e*3+1])*t;z=P[e*3+2]+(P[w*3+2]-P[e*3+2])*t;}else{x=P[s*3]+(P[e*3]-P[s*3])*t;y=P[s*3+1]+(P[e*3+1]-P[s*3+1])*t;z=P[s*3+2]+(P[e*3+2]-P[s*3+2])*t;}
     const d=g.depth(SH,b,x,y,z,r*k,m===2?[0,1,2]:[0,1,2,3,4,5,6,7,10,11]);if(d>worst){worst=d;wn=(h?'右':'左')+n;}}}
   if(worst>TH/100){const q=R.by[nm]=R.by[nm]||{n:0,m:0,w:{}};q.n++;q.m=Math.max(q.m,worst);q.w[wn]=(q.w[wn]||0)+1;R.ph[S.phase]=(R.ph[S.phase]||0)+1;}
   const t=R.tot=R.tot||{};t[nm]=(t[nm]||0)+1;}}
 return 0;}'''
async def main():
    mn = float(sys.argv[1]); sd = sys.argv[2]; us = int(sys.argv[3]) if len(sys.argv) > 3 else 0; th = float(sys.argv[4]) if len(sys.argv) > 4 else 2
    async with G(q=('auto&' if not us else '') + 'manual&fast&pr=.5&norender&q=180&botinput&seed=' + sd, size=(400, 240)) as g:
        if us: await g.ev('()=>{const g=__g;g.newGame();g.S.introT=99;}')
        for _ in range(int(mn * 4)): await g.ev(JS, [900, us, th])
        R = await g.ev('__ac'); tot = R['n']; bad = sum(q['n'] for q in R['by'].values()); print('人格數', tot, '超過', th, '公分', bad, f'{bad/tot*100:.2f}%', R['ph'])
        for k, q in sorted(R['by'].items(), key=lambda x: -x[1]['n'])[:45]: print(f"{k:22s} {q['n']:5d}/{R['tot'][k]:6d} {q['n']/R['tot'][k]*100:5.1f}% 最深{q['m']*100:.1f}cm", dict(sorted(q['w'].items(), key=lambda x: -x[1])[:3]))
asyncio.run(main())
