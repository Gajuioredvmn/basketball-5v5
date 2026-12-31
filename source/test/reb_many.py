"""很多回合的籃板：每回合從前場開始，投不進就記下誰搶到、出手和碰框那一刻兩隊各站在哪。
reb_many.py 回合數 亂數 [user=0 沒有玩家|1 玩家追著球防守、會跳起來封蓋|2 玩家站著不太動|3 玩家操作中鋒亂跑|4 玩家進攻：自己運球到一個地方就出手] [diff=1]　CL=隊伍"""
from play import *
JS=r'''([N,seed,user,diff])=>{const g=__g,S=g.S,b=g.ball,I=g.inp;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};let o2=seed*7+3;const rnd=()=>{o2=(o2*16807)%2147483647;return o2/2147483647};
 S.qlen=720;S.diff=diff;g.newGame();const O=[];let shots=0,made=0;
 for(let n=0;n<N;n++){const T=user===4?0:user?1:n%2;g.resetPossession(T,null,null);S.shotClock=10+rnd()*6;S.phase='live';S.score[0]=S.score[1]=20;S.T=400;let cur=null,sh=null,wx=0,wz=0,wt=0,jt=-1;const sp={r:2.5+rnd()*5.8,a:(rnd()-.5)*2.6,w:60+rnd()*150,pr:0,fired:0};if(user===4){}else if(user){const q=g.teams[0][user===3?4:Math.floor(rnd()*3)];g.setCtrl(q)}
  for(let i=0;i<60*20;i++){
   if(user){I.x=I.z=I.mag=0;I.b1Down=I.b1Up=I.b2Down=false;const p=g.ctrl,h=b.holder;if(sp.pr>0){sp.pr--;I.b1=sp.pr>0;if(!sp.pr)I.b1Up=true}else I.b1=false;if(p){if(user===4&&h===p&&!sp.fired){const s=S.attack[0],tx=s*(12.725-Math.cos(sp.a)*sp.r),tz=Math.sin(sp.a)*sp.r,dx=tx-p.pos.x,dz=tz-p.pos.z,d=Math.hypot(dx,dz);if(d>.6&&i<sp.w){I.x=dx/d;I.z=dz/d;I.mag=1}else{I.b1Down=I.b1=true;sp.pr=34;sp.fired=1}}
     if(user===1&&h&&h.team===1){const bx=S.attack[1]*12.725,dx=h.pos.x+(bx-h.pos.x)*.15-p.pos.x,dz=h.pos.z*.85-p.pos.z,d=Math.hypot(dx,dz)||1;if(d>.4){I.x=dx/d;I.z=dz/d;I.mag=Math.min(1,d)}}
     else if(user===3||user===2){if((wt-=1)<0){wt=40+rnd()*60;wx=rnd()*2-1;wz=rnd()*2-1}I.x=wx;I.z=wz;I.mag=user===3?.8:.3}
     if(user===1&&b.state==='shot'&&!b.missed&&jt<0&&b.shot&&Math.hypot(p.pos.x-b.shot.shooter.pos.x,p.pos.z-b.shot.shooter.pos.z)<2){jt=n;I.b1Down=true}}}
   const uc=user?g.ctrl:null;g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   const bx=S.attack[T]*12.725,D=q=>Math.hypot(q.pos.x-bx,q.pos.z),near=t=>g.teams[t].map(q=>+D(q).toFixed(1)).sort((a,c)=>a-c).slice(0,3);
   if(!sh&&b.state==='shot'&&b.shot&&b.shot.shooter.team===T){shots++;sh={k:b.shot.kind,d:+D(b.shot.shooter).toFixed(1),dd:near(1-T),od:near(T),t:i}}
   if(sh&&!cur&&S.phase==='live'&&b.missed){cur={of:T,k:sh.k,d:sh.d,rd:sh.dd,ro:sh.od,dd:near(1-T),od:near(T),ft:+((i-sh.t)/60).toFixed(2),t:0,P:g.players.map(q=>[q.pos.x,q.pos.z])}}
   if(sh&&!cur&&(S.phase!=='live')){if(S.phase==='dead')made++;break}
   if(cur){cur.t++;const h=b.holder;if(globalThis.TR&&cur.t%5===1){const L=[];for(const t of [1-T,T]){L.push(g.teams[t].map(q=>[Math.hypot(q.pos.x-b.pos.x,q.pos.z-b.pos.z),q]).sort((a,c)=>a[0]-c[0]).slice(0,2).map(([d,q])=>(q===g.ctrl&&user?'U':'')+q.role+':'+d.toFixed(1)+'m v'+Math.hypot(q.vel.x,q.vel.z).toFixed(1)+(q.boxing?'B':'')+(q.boxedT>0?'b':'')+(q.action?'/'+q.action:'')+(q.noGrabT>0?'x':'')).join(' '))}(cur.tr=cur.tr||[]).push((cur.t/60).toFixed(2)+' 球高'+b.pos.y.toFixed(1)+' 守 '+L[0]+' ｜攻 '+L[1])};if(h&&S.phase==='live'){cur.by=h.team;cur.role=h.role;cur.name=h.name;cur.user=user&&h===uc?1:0;cur.hd=+D(h).toFixed(1);cur.act=h.action;const E=g.teams[1-h.team].map(q=>Math.hypot(q.pos.x-h.pos.x,q.pos.z-h.pos.z));cur.opp=+Math.min(...E).toFixed(1);const at=q=>{const j=g.players.indexOf(q);return Math.hypot(cur.P[j][0]-h.pos.x,cur.P[j][1]-h.pos.z)},F=t=>{const a=g.teams[t].map(q=>[at(q),q]).sort((x,y)=>x[0]-y[0])[0],q=a[1];return [+a[0].toFixed(1),+Math.hypot(q.pos.x-h.pos.x,q.pos.z-h.pos.z).toFixed(1),q.role,q===g.ctrl&&user?'玩家':'',q.action||'',q.boxing?'卡位':'']};cur.gd=F(1-T);cur.go=F(T);delete cur.P;O.push(cur);break}if(S.phase!=='live'||cur.t>300){cur.by=-1;cur.ph=S.phase;delete cur.P;O.push(cur);break}}
   if(S.poss!==T&&!sh)break;
  }}
 return {O,shots,made}}'''
async def main():
    a=sys.argv; N=int(a[1]); sd=int(a[2]) if len(a)>2 else 3; u=int(a[3]) if len(a)>3 else 0; df=int(a[4]) if len(a)>4 else 1
    async with G(9000+os.getpid()%700,(300,200),('manual&fast&pr=.3&norender&botinput' if u else 'auto&manual&fast&pr=.3&norender')+'&clubs='+os.environ.get('CL','0,1')) as g:
        R=await g.ev(JS,[N,sd,u,df]); O=R['O']; assert not g.err,g.err[:2]
    n=os.environ.get('ROOT','').split('/')[-1]
    if len(a)>5:
        for e in O:
            tr=e.pop('tr',[])
            if e['by']==e['of']:
                print(e)
                for x in tr: print('     ',x)
    def row(nm,L):
        if not L: return
        k=[sum(e['by']==1-e['of'] for e in L),sum(e['by']==e['of'] for e in L),sum(e['by']<0 for e in L)]; av=lambda f:sum(f(e) for e in L)/len(L)
        print(n,'user%d diff%d'%(u,df),nm,'防守 %d 進攻 %d 出界等 %d ＝ 防守 %d%%'%(*k,100*k[0]/max(1,k[0]+k[1])),'｜出手時最近 守%.1f/%.1f 攻%.1f/%.1f'%(av(lambda e:e['rd'][0]),av(lambda e:e['rd'][1]),av(lambda e:e['ro'][0]),av(lambda e:e['ro'][1])),'｜碰框時 守%.1f/%.1f 攻%.1f/%.1f'%(av(lambda e:e['dd'][0]),av(lambda e:e['dd'][1]),av(lambda e:e['od'][0]),av(lambda e:e['od'][1])),'玩家搶到',sum(e.get('user',0) for e in L)); G=[e for e in L if 'gd' in e]; a=[e for e in G if e['gd'][0]<=e['go'][0]]; b=[e for e in G if e['gd'][0]>e['go'][0]]
        f=lambda X:'%d/%d'%(sum(e['by']!=e['of'] for e in X),len(X)); print('　　碰框時離落點：防守比較近的',f(a),'進攻比較近的',f(b))
    print('出手',R['shots'],'進',R['made']); row('全部',O); row('跳投',[e for e in O if e['k']=='jump']); row('上籃等',[e for e in O if e['k']!='jump'])
    if not u: row('第一隊防守',[e for e in O if e['of']==1]); row('第二隊防守',[e for e in O if e['of']==0])
asyncio.run(main())
