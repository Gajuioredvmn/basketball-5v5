"""切入實驗：玩家站在弧頂，指定一個隊友做一種切法，看接下來一秒半「現在傳給他」最高值幾分、什麼時候；pass=1 就在到門檻時真的傳，接到就上籃，算期望得分。
cutlab.py [回合] [種子] [切法 none|old|straight|fake] [JSON]"""
import sys,asyncio,json,statistics as st; from play import G
JS=r'''([N,seed,kind,opt])=>{const g=__g,S=g.S,b=g.ball,hy=Math.hypot;globalThis.LITE=1;Object.assign(globalThis,opt.globals||{});let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};let o1=seed*7+3;const rnd=()=>{o1=(o1*16807)%2147483647;return o1/2147483647};for(let i=0;i<9;i++)rnd();const out=[];
 for(let n=0;n<N;n++){g.resetPossession(0,'man');const p=g.teams[0][0],s=S.attack[0],bx=s*12.725,D=q=>hy(q.pos.x-bx,q.pos.z);g.setCtrl(p);const I=g.inp;I.x=I.z=I.mag=0;I.b1=false;S.offCD=[99,99];S.screenCD=[99,99];const w=(1+rnd()*.8)*60|0,q=g.teams[0][opt.role||1+(n%2)];const rec={n,role:q.role,best:0,bt:0,ev:null};let nS=(window.__shots||[]).length,sent=0,sh=0;const tov0=S.stats[0].tov;
  for(let f=0;f<w+330;f++){I.b2Down=I.b1Down=I.b1Up=false;I.x=I.z=I.mag=0;I.sprintHeld=false;const h=b.holder;S.shotClock=16;
   if(f===w){for(const m of g.teams[0]){m.cutT=99;if(m!==q){m.cutting=0;m.vcutT=0}}q.vcutT=0;rec.d0=+D(q).toFixed(1);const G=g.guardOf(q);rec.g0=+hy(G.pos.x-q.pos.x,G.pos.z-q.pos.z).toFixed(2);if(kind==='old'){q.cutting=1.7;q.cutFor=0;q.cutWay=null;q.cutSide=rnd()*2-1}else if(kind!=='none')g.startCut(q,p,kind==='fake')}
   if(f>=w&&h===p&&!sent&&!p.action){const v=Math.max(D(q)<4.6?g.passWorth(p,q):0,g.cutWorth?g.cutWorth(p,q):0),t=(f-w)/60;if(t<3){if(v>rec.best){rec.best=+v.toFixed(2);rec.bt=+t.toFixed(2);rec.bd=+D(q).toFixed(1)}if(opt.pass&&v>(opt.fw||1.15)){sent=1;rec.pt=+t.toFixed(2);rec.pd=+D(q).toFixed(1);const dx=q.pos.x-p.pos.x,dz=q.pos.z-p.pos.z,l=hy(dx,dz);I.x=dx/l;I.z=dz/l;I.mag=1;I.b2Down=true}}if(t>3.1)break}
   if(sent&&h===q&&g.ctrl2()===q){if(rec.cd==null){rec.cd=+D(q).toFixed(1);let m=9;for(const o of g.teams[1])m=Math.min(m,hy(o.pos.x-q.pos.x,o.pos.z-q.pos.z));rec.cn=+m.toFixed(1);rec.cf=+Math.min(9,g.rimFront(q)).toFixed(1)}const l=D(q);I.x=(bx-q.pos.x)/l;I.z=-q.pos.z/l;I.mag=1;I.sprintHeld=true;if(!sh&&(l<2.9||f>w+200)){I.b1Down=true;I.b1=true;sh=f}}
   if(sh&&I.b1&&(q.sh&&q.sh.R>0&&q.sh.t>=q.sh.T+1.6*q.sh.win||f-sh>70)){I.b1=false;I.b1Up=true}
   g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   const W=window.__shots||[];if(W.length>nS){const x=W[W.length-1];nS=W.length;rec.ev=x.p*(x.three?3:2);rec.k=x.k;rec.sd=+D(b.shot&&b.shot.shooter||q).toFixed(1);if(/bl/i.test(x.res||''))rec.ev=0;break}
   if(sent&&(S.phase==='ft'||S.pendingFT)){rec.ev=1.5;rec.ft=1;break}if(sent&&(h&&h.team===1||S.phase!=='live')){rec.ev=0;rec.to=1;break}}
  I.b1=false;out.push(rec)}
 return out}'''
async def main():
    N,seed,kind=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]; opt=json.loads(sys.argv[4]) if len(sys.argv)>4 else {}
    async with G(9391+seed%50,(300,200),'manual&botinput&fast&pr=.3&norender&q=300&clubs='+opt.get('clubs','0,1')) as g:
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000); L=[]
        for i in range(0,N,40): L+=await g.ev(JS,[40,i*77+seed*1009,kind,opt])
        assert not g.err,g.err[:2]
    m=[x['best'] for x in L]; print(kind,len(L),'最高值平均',round(st.mean(m),2),'≥1.15',f"{100*sum(v>=1.15 for v in m)/len(m):.0f}%",'≥1.3',f"{100*sum(v>=1.3 for v in m)/len(m):.0f}%",'時間',round(st.mean(x['bt'] for x in L),2),'離框',round(st.mean(x.get('bd',0) for x in L),1))
    P=[x for x in L if x.get('pt') is not None]
    if P: E=[x['ev'] or 0 for x in P]; print('  傳了',len(P),'期望',round(st.mean(E),2),'±',round(st.pstdev(E)/len(E)**.5,2),'失誤',sum(x.get('to',0) for x in P),'罰球',sum(x.get('ft',0) for x in P),'籃下出手',sum((x.get('sd') or 9)<3 for x in P),'接到離框',round(st.mean(x['cd'] for x in P if x.get('cd') is not None),1),'接到防距',round(st.mean(x['cn'] for x in P if x.get('cn') is not None),1))
if __name__=='__main__': asyncio.run(main())
