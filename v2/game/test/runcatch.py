"""快攻往前跑的隊友接不接得到：沒有防守的人干擾，只看傳跟接。我帶球往前推，隊友在前面不同距離、左右不同位置跑，傳給他。
runcatch.py [每格次數=6] [種子=1] [JSON globals]。印每一格的接到率、接到時的速度。
發布前執行 python test/runcatch.py 5，預設種子的 140 次需全部由原定隊友接到。"""
import json,collections,statistics as st
from play import *
JS=r'''([N,seed,Ls,Ws,gl,contact=false])=>{const g=__g,S=g.S,b=g.ball,hy=Math.hypot,I=g.inp;globalThis.LITE=0;Object.assign(globalThis,gl);let r=seed*7919+1;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};const out=[];
 for(const L of Ls)for(const w of Ws)for(let n=0;n<N;n++){g.resetPossession(0,'man');const s=S.attack[0],bx=s*12.725,T=g.teams[0],p=T[n%3],q=T[(n%3+1+n%2)%5===n%3?3:(n%3+1+n%2)%5];
  T.forEach((m,i)=>{if(m!==p&&m!==q)g.setPos(m,-s*(11+.4*i),(i%2?1:-1)*(5+.3*i),0)});g.teams[1].forEach((m,i)=>g.setPos(m,-s*(12.4),-4+2*i,0));
  g.setPos(p,-s*9,-w*.35,s>0?Math.PI/2:-Math.PI/2);g.setPos(q,-s*9+s*(L-.8),w*.65,s>0?Math.PI/2:-Math.PI/2);S.fc=false;S.fcP=false;S.shotClock=20;S.trans={team:0,t:4.5};S.back=null;g.giveBall(p,'reb');g.setCtrl(p);I.x=I.z=I.mag=0;I.b1=false;
  const rec={L,w,n,from:p.model,target:q.model,res:'沒傳',uid:q.uid};let sent=0,ps=null;
  for(let f=0;f<170;f++){const t=f/60;I.b1Down=I.b1Up=I.b2Down=false;I.x=s;I.z=0;I.mag=1;I.sprintHeld=hy(q.pos.x-p.pos.x,q.pos.z-p.pos.z)>L-.4;
   if(!sent&&t>.55+(n%4)*.12&&!p.action){const dx=q.pos.x-p.pos.x,dz=q.pos.z-p.pos.z,l=hy(dx,dz);I.x=dx/l;I.z=dz/l;I.b2Down=true;sent=1}
   g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   if(b.state==='pass'&&b.pass&&b.pass!==ps){ps=b.pass;rec.k=ps.kind;rec.to=ps.to===q?1:0;rec.v0=+hy(q.vel.x,q.vel.z).toFixed(1);rec.d=+hy(q.pos.x-p.pos.x,q.pos.z-p.pos.z).toFixed(1)}
   if(ps&&b.state==='held'&&b.holder!==p){rec.res=b.holder===q?'接到':'別人';rec.v1=+hy(q.vel.x,q.vel.z).toFixed(1);break}if(ps&&(b.state==='loose'||S.phase!=='live')){rec.res='漏';break}}
  if(contact && rec.res==='接到'){
    const a=q.A,r=b.pos,mm=v=>Math.round(1000*v);
    rec.pads=[0,1].map(h=>{
      const v=a.palm(h,[]);
      return [mm(hy(v[0]-r.x,v[1]-r.y,v[2]-r.z)),mm(a.handContact(h,[],null,r)-.12)];
    });
  }
  out.push(rec)}return out}'''
async def main():
    N=int(sys.argv[1]) if len(sys.argv)>1 else 6; seed=int(sys.argv[2]) if len(sys.argv)>2 else 1; gl=json.loads(sys.argv[3]) if len(sys.argv)>3 else {}
    Ls=[3.5,5,6.5,8]; Ws=[-4,-2,-.8,0,.8,2,4]; L=[]
    async with G(9300+seed%50+(7 if gl else 0),(300,200),'manual&botinput&fast&pr=.3&norender&q=300&clubs=0,1') as g:
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000); await g.ev('()=>{const b=document.getElementById("start");b&&b.click();__g.S.phase="live"}')
        for i,l in enumerate(Ls): L+=await g.ev(JS,[N,seed+i*13,[l],Ws,gl])
        print('錯誤',g.err[:2])
    ok=lambda X:f"{sum(x['res']=='接到' for x in X)}/{len(X)}"
    print('接到',ok(L),'｜傳出那刻速度',round(st.mean(x['v0'] for x in L if 'v0' in x),1),'接到那刻速度',round(st.mean([x['v1'] for x in L if x['res']=='接到'] or [0]),1),dict(collections.Counter(x['res'] for x in L)))
    print('距離＼左右',*[f'{w:>6}' for w in Ws])
    for l in Ls: print(f'{l:>8}',*[f"{ok([x for x in L if x['L']==l and x['w']==w]):>6}" for w in Ws])
    K=collections.defaultdict(list); [K[x.get('k')].append(x) for x in L]; print({k:ok(v) for k,v in K.items()})
    if N==5 and seed==1 and not gl:
        missed=[x for x in L if x['res']!='接到']
        if g.err or missed or len(L)!=140:
            raise AssertionError(('快攻傳接球需 140/140',len(L),missed,g.err[:2]))
if __name__=='__main__': asyncio.run(main())
