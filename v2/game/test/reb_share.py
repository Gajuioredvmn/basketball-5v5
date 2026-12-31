"""籃板被誰搶走。玩家操作第一隊的一個人（防守時隨便跟、籃板不去搶），量兩隊的防守籃板率；真實比賽防守方大約搶到 73～75%。
reb_share.py 幾分鐘 亂數 [user=1] [diff=1]"""
from play import *
JS=r'''([mins,seed,user,diff,big])=>{const g=__g,S=g.S,b=g.ball,I=g.inp;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};let o2=seed*7+3;const rnd=()=>{o2=(o2*16807)%2147483647;return o2/2147483647};
 S.qlen=720;S.diff=diff;g.newGame();const O=[],PH={};let cur=null,hold=0,press=0,wx=0,wz=0,wt=0;
 for(let i=0;i<60*60*mins;i++){if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click()}if(S.phase==='timeout'){S.showT=0;const b=document.getElementById('subGo');b&&b.click()}
  if(user){I.x=I.z=I.mag=0;I.b1=I.b1&&press>0;const p=g.ctrl,h=b.holder;if(press>0){press--;if(!press){I.b1=false;I.b1Up=true}}
   if(p&&S.phase==='live'){if(h===p){hold++;const bx=S.attack[0]*12.725,d=Math.hypot(p.pos.x-bx,p.pos.z);if(!press){if(d>7.2||!S.fc){I.x=(bx-p.pos.x)/d;I.z=-p.pos.z/d;I.mag=1}else if(hold>70+rnd()*60){if(rnd()<.45){I.b2Down=true;hold=0}else{I.b1Down=true;I.b1=true;press=36;hold=0}}}}
    else{hold=0;if(big&&h&&h.team===1&&p.role<3&&S.shotClock<20){const q=g.teams[0].find(q=>q.role===4);if(q)g.setCtrl(q)}if((wt-=1)<0){wt=40+rnd()*60;wx=rnd()*2-1;wz=rnd()*2-1}if(b.state!=='shot'&&!b.missed&&h&&h.team===1){if(big===true){const dx=h.pos.x-p.pos.x,dz=h.pos.z-p.pos.z,d=Math.hypot(dx,dz)||1;if(d>1.6){I.x=dx/d;I.z=dz/d;I.mag=1}}else{I.x=wx;I.z=wz;I.mag=.5}}}}else hold=0}
  PH[S.phase]=(PH[S.phase]||0)+1/60;g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  if(!cur&&S.phase==='live'&&(b.missed)&&b.shot){const bx=Math.sign(b.pos.x)*12.725,D=q=>Math.hypot(q.pos.x-bx,q.pos.z);const of=b.shot.shooter.team,near=t=>g.teams[t].map(q=>[q,D(q)]).sort((a,c)=>a[1]-c[1]);const N0=near(1-of),N1=near(of);cur={of,k:b.shot.kind,dd:N0.slice(0,3).map(x=>+x[1].toFixed(1)),od:N1.slice(0,3).map(x=>+x[1].toFixed(1)),in3:[N0.filter(x=>x[1]<3).length,N1.filter(x=>x[1]<3).length],u:g.ctrl?+D(g.ctrl).toFixed(1):null,t:0}}
  if(cur){cur.t++;if(!b.holder)cur.uc=g.ctrl;if(b.holder&&S.phase==='live'){cur.by=b.holder.team;cur.user=user&&b.holder===cur.uc?1:0;cur.by1=b.holder.name;cur.dist=+Math.hypot(b.holder.pos.x-Math.sign(b.holder.pos.x)*12.725,b.holder.pos.z).toFixed(1);cur.role=b.holder.role;cur.act=b.holder.action;O.push(cur);cur=null}else if(S.phase!=='live'||cur.t>300){cur=null}}}
 return {O,ph:PH,sh:g.teams.map(t=>t.reduce((a,q)=>a+q.st.fga,0)),sc:S.score}}'''
async def main():
    a=sys.argv; m=float(a[1]) if len(a)>1 else 12; sd=int(a[2]) if len(a)>2 else 3; u=int(a[3]) if len(a)>3 else 1; df=int(a[4]) if len(a)>4 else 1
    async with G(9800+os.getpid()%90,(300,200),('manual&fast&pr=.3&norender&botinput' if u else 'auto&manual&fast&pr=.3&norender')+'&clubs='+os.environ.get('CL','0,1')) as g:
        R=await g.ev(JS,[m,sd,u,df,os.environ.get('BIG','')!='']); O=R['O']; print({k:round(v) for k,v in R['ph'].items()},R['sh'],R['sc']); assert not g.err,g.err[:2]
    n=os.environ.get('ROOT','').split('/')[-1]
    if len(a)>5:
        for e in O: print(e)
    for of,nm in ((1,'敵隊投不進 → 我方防守籃板'),(0,'我方投不進 → 敵隊防守籃板')):
        L=[e for e in O if e['of']==of]; k=sum(e['by']!=of for e in L)
        if not L: continue
        av=lambda f:sum(f(e) for e in L)/len(L); print(n,'玩家在場' if u else '電腦對電腦',nm,'%d/%d＝%d%%'%(k,len(L),100*k/len(L)),'｜籃下 3 公尺內 守%.1f 攻%.1f'%(av(lambda e:e['in3'][0]),av(lambda e:e['in3'][1])),'｜離籃最近 守%.1f 攻%.1f'%(av(lambda e:e['dd'][0]),av(lambda e:e['od'][0])),'玩家自己搶到',sum(e['user'] for e in L)); J=[e for e in L if e['k']=='jump']; j=sum(e['by']!=of for e in J); print('　　其中跳投',len(J),'防守搶到 %d%%'%(100*j/max(1,len(J))),'｜離籃最近 守%.1f 攻%.1f'%tuple(sum(e[k][0] for e in J)/max(1,len(J)) for k in('dd','od')),'第二近 守%.1f 攻%.1f'%tuple(sum(e[k][1] for e in J)/max(1,len(J)) for k in('dd','od')))
asyncio.run(main())
