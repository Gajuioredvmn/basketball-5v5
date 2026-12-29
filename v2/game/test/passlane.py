"""傳球路線：玩家站一下就傳給某個隊友，看路線被擋到什麼程度、球從防守者身邊多近飛過、有沒有穿過身體、結果如何。
passlane.py [回合=160] [種子=1] [JSON 選項]　選項 safe=1：只傳給當下路線最通的隊友（看隊友有沒有跑到傳得到的地方）"""
import sys,asyncio,json; from play import G
from collections import Counter
JS=r'''([N,seed,opt])=>{const g=__g,S=g.S,b=g.ball,hy=Math.hypot;globalThis.LITE=1;Object.assign(globalThis,opt.globals||{});let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};let o1=seed*7+3;const rnd=()=>{o1=(o1*16807)%2147483647;return o1/2147483647};for(let i=0;i<9;i++)rnd();const out=[];
 const lane=(p,q)=>{const ex=q.pos.x-p.pos.x,ez=q.pos.z-p.pos.z,L=hy(ex,ez);let m=9,who='';for(const o of g.teams[1]){const dx=o.pos.x-p.pos.x,dz=o.pos.z-p.pos.z,u=(dx*ex+dz*ez)/L;if(u<.35||u>L-.2)continue;const la=Math.abs(dx*ez-dz*ex)/L;if(la<m){m=la;who=o===g.guardOf(p)?'主':o===g.guardOf(q)?'他':'別'}}return [m,who,L]};
 for(let n=0;n<N;n++){g.resetPossession(0,'man');const p=g.teams[0][0];g.setCtrl(p);const I=g.inp;I.x=I.z=I.mag=0;const w=(1+rnd()*4)*60|0;let q=null,rec=null,side=rnd()<.5?1:-1;const t0=S.stats[0].tov;
  for(let f=0;f<w+170;f++){I.b2Down=false;I.mag=0;if(f<w&&f>20&&f%90<45){I.x=0;I.z=side;I.mag=.45}
   if(f===w&&b.holder===p&&!p.action){const M=g.teams[0].filter(m=>m!==p);if(opt.safe){let v=-9;for(const m of M){const [la,,L]=lane(p,m);const s=Math.min(1.3,la)-(L>9?1:0);if(s>v){v=s;q=m}}}else q=M[n%4];const [m,who,L]=lane(p,q);let nr=9;for(const o of g.teams[1])nr=Math.min(nr,hy(o.pos.x-q.pos.x,o.pos.z-q.pos.z));const od=g.passOdds?g.passOdds(p,q):null;let bo=1;for(const kd of ['passC','passB','high','passO']){const o=g.passOdds(p,q,kd);bo=Math.min(bo,o?o.p:0)}rec={bo:+bo.toFixed(2),od:od?+od.p.toFixed(2):0,m:+m.toFixed(2),who,L:+L.toFixed(1),nr:+nr.toFixed(1),body:9,s2:g.passOdds?M.filter(k=>{let b=1;for(const kd of ['passC','passB','high','passO']){const o=g.passOdds(p,k,kd);b=Math.min(b,o?o.p:0)}const l=hy(k.pos.x-p.pos.x,k.pos.z-p.pos.z);let nr=9;for(const o of g.teams[1])nr=Math.min(nr,hy(o.pos.x-k.pos.x,o.pos.z-k.pos.z));return b<.06&&l<10&&nr>.55}).length:0,safe:M.filter(k=>{const [a,,l]=lane(p,k);return a>.8&&l<9.2}).length};I.x=(q.pos.x-p.pos.x)/L;I.z=(q.pos.z-p.pos.z)/L;I.mag=1;I.b2Down=true}
   g.tick(1,1/60);
   if(rec){if(p.passKind&&!rec.k&&p.action==='pass')rec.k=p.passKind;if(b.state==='pass'&&b.pass){rec.k=b.pass.kind;rec.fl=1;if(b.pass.cut&&rec.cp==null){const c=b.pass.cut;rec.cp=+c.p.toFixed(2);rec.ok=c.ok?1:0;rec.j=c.jump?1:0}for(const o of g.teams[1]){const P=o.A.body.P,d=hy(b.pos.x-(P[0]+P[22*0])/1,b.pos.z-P[2]);if(b.pos.y>.45&&b.pos.y<P[1]+.62&&d<rec.body){rec.body=+d.toFixed(2);rec.by=+b.pos.y.toFixed(2)}}}
    if(f>w+8&&b.holder&&b.holder!==p){rec.r=b.holder.team===0?(b.holder===q?'到':'別人'):'被抄';break}if(rec.fl&&b.state==='loose'&&!rec.def)rec.def=1;if(S.phase!=='live'){rec.r='死球';break}}}
  if(rec){rec.r=rec.r||'掉';out.push(rec)}}
 return out}'''
async def main():
    N,seed=int(sys.argv[1]) if len(sys.argv)>1 else 160,int(sys.argv[2]) if len(sys.argv)>2 else 1; opt=json.loads(sys.argv[3]) if len(sys.argv)>3 else {}
    async with G(9391+seed%50,(300,200),'manual&botinput&fast&pr=.3&norender&q=300&clubs=0,1') as g:
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000); L=[]
        for i in range(0,N,40): L+=await g.ev(JS,[40,i*77+seed*1009,opt])
    bad=lambda X:f"失誤 {100*sum(x['r'] in('被抄','死球','掉') for x in X)/len(X):.0f}% 碰到 {100*sum(bool(x.get('def')) or x['r']=='被抄' for x in X)/len(X):.0f}%"
    for lo,hi,nm in ((0,.35,'正中間有人'),(.35,.6,'擦身'),(.6,.9,'手搆得到'),(.9,1.3,'差一步'),(1.3,10,'通')):
        X=[x for x in L if lo<=x['m']<hi]
        if X: print(f"{nm}({lo}~{hi})",len(X),bad(X),'球穿過身體(<.24)',sum(x['body']<.24 for x in X),'｜出手後實際機會',round(sum(x.get('cp',0) for x in X)/len(X),3),dict(Counter(x.get('k') for x in X).most_common(6)))
    for lo,hi,nm in ((0,.06,'安全'),(.06,.2,'有點險'),(.2,2,'硬傳')):
        X=[x for x in L if lo<=x.get('bo',0)<hi]
        if X: print(nm,len(X),bad(X))
    C=[x for x in L if x.get('cp') is not None]; print('有人去攔',len(C),'該攔到',sum(x['ok'] for x in C),'真的碰到',sum(x['ok'] and (x['r']=='被抄' or bool(x.get('def'))) for x in C),'跳起來攔',sum(x['j'] for x in C),'｜伸手該到/真到',sum(x['ok'] and not x['j'] for x in C),sum(x['ok'] and not x['j'] and (x['r']=='被抄' or bool(x.get('def'))) for x in C))
    print('安全的隊友（算出來會被抄的機會 <6%）平均',round(sum(x['s2'] for x in L)/len(L),2),'個；一個都沒有',f"{100*sum(x['s2']==0 for x in L)/len(L):.0f}%")
    print('傳之前估的機會',round(sum(x.get('od',0) for x in L)/len(L),3))
    print('全部',len(L),bad(L),'傳球當下平均有',round(sum(x['safe'] for x in L)/len(L),2),'個隊友路線是通的；一個都沒有',f"{100*sum(x['safe']==0 for x in L)/len(L):.0f}%"); print('結果',dict(Counter(x['r'] for x in L)))
if __name__=='__main__': asyncio.run(main())
