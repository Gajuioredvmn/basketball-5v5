"""做動作的時候有沒有「滑過去」：每一次動作量腳在地上時被硬拉了多遠、騰空時飛得比起跳前跑的速度快多少。
slideact.py [秒數=240] [種子=1] [lob＝玩家一直傳高球]　印出每種動作的中位數、最嚴重的一成、最大值，和最誇張的幾次"""
import sys,asyncio,json; from play import G
import human
JS='''([T,seed,first])=>{const g=__g,S=g.S,W=window;if(first){let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}globalThis.LITE=1;__TICK__ return W.__sa}'''
TICK='''{const W=window,M=W.__sm||(W.__sm=new Map());W.__sa=W.__sa||[];for(const p of g.players){const an=p.A.an;if(!an.dbg)an.dbg=new Float64Array(8);const A=an.act,q=M.get(p);if(q&&q.A!==A){if(['live'].includes(q.ph)&&q.n>4)W.__sa.push([q.k,+q.gw.toFixed(2),+q.gv.toFixed(1),+q.ad.toFixed(2),+q.av.toFixed(1),+q.v0.toFixed(1),q.nm,+q.t.toFixed(1),q.team,q.clip,+q.dd.toFixed(1),q.er==null?null:+q.er.toFixed(2)]);M.delete(p)}if(A&&S.phase==='live'){let r=M.get(p);if(!r){r={A,k:p.action||'-',gw:0,gv:0,ad:0,av:0,v0:Math.hypot(p.vel.x,p.vel.z),nm:p.name,t:S.gameT,n:0,ph:'live',team:p.team,clip:A.name,dd:A.tgt&&A.tgt.x!=null?Math.hypot(A.tgt.x-p.pos.x,A.tgt.z-p.pos.z):0,x:p.pos.x,z:p.pos.z};M.set(p,r)}r.n++;if(p.action)r.k=p.action;if(A.key!=null&&A.tgt&&A.tgt.x!=null&&an.f>=A.key&&r.er==null)r.er=Math.hypot(A.tgt.x-p.pos.x,A.tgt.z-p.pos.z);const d=an.dbg,w=Math.hypot(d[6],d[7]),v=Math.hypot(p.pos.x-r.x,p.pos.z-r.z)*60;r.x=p.pos.x;r.z=p.pos.z;if(A.air){r.ad+=v/60;if(v<14)r.av=Math.max(r.av,v)}else{r.gw+=w;r.gv=Math.max(r.gv,w*60);if(!r.air0)r.vt=v}}}}'''
import statistics as st
def show(R):
    by={}
    for r in R: by.setdefault(r[0],[]).append(r)
    q=lambda L,p:sorted(L)[min(len(L)-1,int(len(L)*p))]
    print('動作        次數｜地上硬拉（公尺）中位／九成／最大　最快｜騰空移動 中位／九成／最大　最快')
    for k,L in sorted(by.items(),key=lambda x:-q([r[1] for r in x[1]],.9)):
        if len(L)<3: continue
        a=[r[1] for r in L]; b=[r[3] for r in L]; print(f"{k:10s}{len(L):4d}｜{q(a,.5):.2f}／{q(a,.9):.2f}／{max(a):.2f}　{q([r[2] for r in L],.9):.1f}｜{q(b,.5):.2f}／{q(b,.9):.2f}／{max(b):.2f}　{q([r[4] for r in L],.9):.1f}"+(lambda E:f"｜關鍵那一刻離該到的位置 中位 {q(E,.5):.2f}／九成 {q(E,.9):.2f}" if E else '')([r[11] for r in L if r[11] is not None]))
    print('最誇張：'); [print('  ',r) for r in sorted(R,key=lambda r:-r[1])[:10]]; print('  空中：'); [print('  ',r) for r in sorted(R,key=lambda r:-r[3])[:8]]
async def main():
    T=int(sys.argv[1]) if len(sys.argv)>1 else 240; sd=int(sys.argv[2]) if len(sys.argv)>2 else 1; lob=sys.argv[3] if len(sys.argv)>3 else ''
    if lob:
        J=human.JS.replace("   g.tick(1,1/60);if(g.CIN.p)","   g.tick(1,1/60);"+TICK+"if(g.CIN.p)")
        async with G(9395,(300,200),'manual&botinput&fast&pr=.3&norender&q=900&clubs=0,1') as g:
            await g.ev("()=>{__g.tick(60,1/60)}"); await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000)
            for i in range(T//5//20): await g.ev(J,[20,sd*1000+i*20,lob,{'auto':False}])
            R=await g.ev('()=>window.__sa')
    else:
        async with G(9396,(300,200),'auto&manual&fast&pr=.3&norender&q=300&clubs=0,1') as g:
            await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000)
            for i in range(T//20): R=await g.ev(JS.replace('__TICK__','for(let i=0;i<1200;i++){g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}if(S.phase==="over")g.newGame();'+TICK+'}'),[20,sd,i==0])
    show(R)
if __name__=='__main__': asyncio.run(main())
