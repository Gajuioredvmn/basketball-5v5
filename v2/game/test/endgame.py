"""最後一分鐘：落後的一方會不會搶時間、故意犯規、找三分；領先的會不會把時間用掉。電腦對電腦，從第四節剩幾十秒開始打到結束。
用法：endgame.py <每種狀況幾場> <亂數> [選項 JSON]。OLD3=2 是這一輪之前的打法，拿來對照"""
import asyncio,json,sys,collections
from play import G
from possessions import LIGHT
JS='''([N,seed,c0,d,own,opt])=>{const g=__g,S=g.S,b=g.ball;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};globalThis.OLD3=undefined;Object.assign(globalThis,opt.globals||{});const out=[];
 for(let n=0;n<N;n++){const tr=n%2,at=own?tr:1-tr;g.resetPossession(at,'man',null);S.mode='game';S.quarter=4;S.qlen=720;S.clock=c0;S.score=[60,60];S.score[tr]-=d;S.timeouts=[2,2];S.teamFouls=[5,5];S.shotClock=24;for(const p of [...g.roster[0],...g.roster[1]])p.st.pf=1;let f=0,sh=(window.__shots||[]).length,w0=sh,fl=0,at3=0;const s0=S.stats.map(x=>x.pf||0);
  for(;f<60*110;f++){g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}if(S.phase==='break'||S.phase==='over'||S.phase==='replay')break}
  const W=(window.__shots||[]).slice(w0),mine=W.filter(w=>w.team===tr);out.push({win:S.score[tr]>S.score[1-tr]?1:0,tie:S.score[tr]===S.score[1-tr]?1:0,m:S.score[tr]-S.score[1-tr],sh:mine.length,three:mine.filter(w=>w.three).length,foul:(S.stats[tr].pf||0)-s0[tr],ph:S.phase});S.phase='live'}return out}'''
async def main():
    N,seed=int(sys.argv[1]),int(sys.argv[2]); opt=json.loads(sys.argv[3]) if len(sys.argv)>3 else {}; tot=collections.Counter()
    async with G(9230+seed%20,(520,300),'auto&manual&fast&pr=.3&norender') as g:
        await g.ev("()=>{__g.tick(60,1/60)}"); await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=60000)
        await g.ev(LIGHT)
        for c,d,own in ((40,3,1),(40,4,0),(25,2,0)):
            L=[]
            for i in range(0,N,8): L+=await g.ev(JS,[min(8,N-i),seed*1000+i+d*17,c,d,own,opt])
            n=len(L); tot['n']+=n; tot['w']+=sum(x['win']+.5*x['tie'] for x in L); print(f'剩 {c} 秒、落後 {d} 分、{"自己" if own else "對方"}的球：追平或逆轉 {100*sum(x["win"]+x["tie"] for x in L)/n:.0f}%（贏 {100*sum(x["win"] for x in L)/n:.0f}%）｜終場差 {sum(x["m"] for x in L)/n:+.1f}｜出手 {sum(x["sh"] for x in L)/n:.1f} 次、三分 {sum(x["three"] for x in L)/n:.1f}｜犯規 {sum(x["foul"] for x in L)/n:.1f}',flush=True)
        assert not g.err,g.err[:2]; print(f'合計 勝率 {100*tot["w"]/tot["n"]:.1f}%（{tot["n"]} 場）')
if __name__=='__main__': asyncio.run(main())
