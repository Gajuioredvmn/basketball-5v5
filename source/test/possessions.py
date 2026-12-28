"""訓練場：直接從前場開始打一個回合，結束就重來。比打整場快很多，用來比較進攻戰術。
用法：possessions.py <回合數> <亂數> <輸出.jsonl> [man,zone] [選項 JSON]
每行一個回合：防守、戰術、得分（罰球用命中率折算）、有沒有失誤、花幾秒、出手種類與防守距離"""
import asyncio,json,sys,os,time
from play import G
JS='''async([N,seed,defs,opt])=>{const g=__g,S=g.S,b=g.ball;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 const D=(a,c)=>Math.hypot(a.pos.x-c.pos.x,a.pos.z-c.pos.z),out=[];Object.assign(globalThis,opt.globals||{});const K0=p=>{const K=S.book&&S.book[p.team];return (K?K.slot.get(p)+K.i:'-')+p.role+(p.drib?'d':'')+(p.action||'')};
 for(let n=0;n<N;n++){const t=n%2,df=defs[(n>>1)%defs.length];let tr=null;if(opt.tryG){tr={};for(const k in opt.tryG){const a=opt.tryG[k];tr[k]=globalThis[k]=a[Math.floor(Math.random()*a.length)]}}if(opt.try){const pk=a=>a[Math.floor(Math.random()*a.length)];tr={};for(const k in opt.try)tr[k]=pk(opt.try[k]);const o={};for(const id in g.BOOK)o[id]=tr;globalThis.TUNE_TRY=o}g.resetPossession(t,df,opt.play||null);globalThis.__viol='';
  const rec={t,df,pts:0,to:0,sec:0,k:null,cd:null,d:null,pass:0,play:null,made:0,ev:0};let nS=(window.__shots||[]).length,sr=null,sv=0;let kk=null,ls=null,lp=null,s0=S.score.slice(),ft0=null;
  for(let f=0;f<60*26;f++){S.defense[1-t]=df;if(S.book&&S.book[t]){kk=S.book[t];if(!rec.play)rec.play=kk.id}g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}rec.sec+=1/60;
   if(b.pass&&b.pass!==lp){lp=b.pass;rec.pass++}
   const W=window.__shots||[];if(W.length>nS){nS=W.length;const w=W[nS-1];if(w.team===t){sr=w;sv=w.p*(w.three?3:2);rec.ev+=sv;rec.p=w.p;rec.ns=(rec.ns||0)+1}}
   const sh=b.shot;if(sh&&sh!==ls&&sh.shooter&&sh.kind!=='ft'&&sh.team===t){ls=sh;const p=sh.shooter;rec.k=sh.kind;rec.three=sh.three?1:0;rec.cd=+Math.min(...g.teams[1-t].map(q=>D(q,p))).toFixed(2);rec.d=+Math.hypot(p.pos.x-S.attack[t]*12.725,p.pos.z).toFixed(1);rec.by=p.role;rec.pull=S.gameT-(p.pickAt??-9)<1.2?1:0;const K=kk;rec.sl=K&&K.slot.get(p)||null;rec.stp=K?K.i:null;const G=g.teams[1-t].map(q=>[D(q,p),q]).sort((x,y)=>x[0]-y[0])[0][1];rec.gs=+(G.slowT>0?1:0)}
   if(S.score[t]>s0[t]){rec.pts=S.score[t]-s0[t];rec.made=1}
   const F=S.pendingFT||S.ft;if(F&&(F.shooter&&F.shooter.team===t)){rec.ft=F.n;const air=S.pendingFT&&sr,pm=air?sr.p:0,vv=air&&sr.make?(sr.three?3:2)+.75:F.n*.75;rec.pts+=vv;rec.ev+=pm*.75+(1-pm)*F.n*.75;break}
   if(rec.made)break;
   if(b.holder&&b.holder.team===t){rec.lh=(K0(b.holder))}
   if(b.state==='loose'&&!ls)rec.lo=1;
   if(S.phase!=='live'){if(S.poss!==t||S.next&&S.next.team!==t)rec.to=ls?0:1;break}
   if(b.holder&&b.holder.team!==t){rec.to=ls?0:1;break}}
  if(sr&&/bl/i.test(sr.res||''))rec.ev-=sv;rec.ev=+rec.ev.toFixed(3);rec.res=sr&&sr.res;
  if(tr)Object.assign(rec,{T:tr});rec.sec=+rec.sec.toFixed(1);if(rec.to)rec.why=S.phase+'|'+(b.lastTeam===t?'我方最後碰':'對方碰')+' 框'+(12.725-S.attack[t]*b.pos.x).toFixed(0)+',z'+b.pos.z.toFixed(0)+' y'+b.pos.y.toFixed(1)+' '+JSON.stringify(S.fk||0)+'|'+(globalThis.__viol||'')+'|'+(b.pass&&!b.holder?'pass':'')+(b.holder&&b.holder.team!==t?'steal':'');out.push(rec)}
 return out}'''
# 訓練時不需要的東西：板凳、教練、裁判、主播，以及沒拿球的人的手部細修。full=true 時全部保留，用來確認兩種模式得分一樣
LIGHT='''()=>{const g=__g;for(const p of g.roster.flat())if(!p.onCourt)p.A=null;for(const p of [...(g.crew||[]),...(g.staff||[])])p.A=null;if(g.referee)g.referee.A=null;
 const q=g.players[0],A=Object.getPrototypeOf(q.A);for(const k of ['steadyArms','selfClear','armClear','fingers','foldArms','leanOn','steadyGaze']){const f=A[k];if(f)A[k]=function(...a){if(this.bl.on||this.an.act||this.reach[0]||this.reach[1])return f.apply(this,a)}}}'''
async def main():
    N,seed,path=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]; defs=(sys.argv[4] if len(sys.argv)>4 else 'man,zone').split(','); opt=json.loads(sys.argv[5]) if len(sys.argv)>5 else {}
    t0=time.time()
    async with G(9100+seed%50,(520,300),'auto&manual&fast&pr=.3&norender&q=900') as g:
        await g.ev("()=>{__g.tick(60,1/60)}")
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=60000)
        if not opt.get('full'): await g.ev(LIGHT)
        with open(path,'a') as f:
            for i in range(0,N,40):
                for x in await g.ev(JS,[min(40,N-i),seed*1000+i,defs,opt]): f.write(json.dumps(x)+'\n')
                f.flush(); assert not g.err,g.err[:2]
    print('完成',N,'回合',round(time.time()-t0),'秒')
if __name__=='__main__': asyncio.run(main())
