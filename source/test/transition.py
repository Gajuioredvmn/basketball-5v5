"""對方快攻時的回防：我方正在進攻，球投丟被對方抓下籃板、或被抄走，對方馬上往我方籃框打。

transition.py [次數=20] [種子=1]   環境變數 ROOT（要測的版本）
每次先讓我方五個人站在平常的進攻位置，由弧頂附近的人出手（籃板）或把球弄丟（抄截），之後十秒看對方怎麼結束。
守下籃板之後的快攻：對方在籃下出手、卻沒有人擋在他和籃框之間也沒有人貼到他 1.5 公尺內的，不能超過全部快攻的兩成；直接打進籃下的不能超過一半。
被抄走的只印出來看，不判定（球在弧頂被抄走，本來就常常追不到）。
"""
import asyncio
import statistics
import sys

from play import G

RUN = r"""([seed,kind])=>{ let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const g=__g,S=g.S,T=()=>{g.tick(1);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}}; if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
 Object.assign(S,{phase:'live',poss:0,fc:true,shotClock:12,clock:300,pendingFT:null,trans:null,back:null,dmap:null,dmapB:null,screen:[null,null],screenCD:[9,9]}); if(S.off)S.off=[null,null]; S.defense=['man','man'];
 for(const p of g.players){
   if(p.A.an.act)p.A.an.endAct(); if(p.A.bl.on)p.A.drop();
   Object.assign(p,{action:null,oop:null,post:null,mv:null,act:null,queue:null,buf:null,drib:false,keyT:0,dkeyT:0,amb:null,jy:0,passTo:null,appr:null,sta:1,cutting:0,fallen:false,wantLob:false,plan:null,decT:0,holdT:0,triT:0,pumpT:0,contestT:0,closeT:0,slowT:0});
   p.A.an.pin=null;p.A.rim=null;p.A.fix=null;p.A.an.ov=null;p.vel.set(0,0,0);
 }
 g.ball.pass=null;g.ball.shot=null;
 const a=S.attack[0],bx=a*12.725,R=(k=1)=>(Math.random()-.5)*2*k,at=(p,u,v)=>g.setPos(p,bx-a*u,v,a>0?Math.PI/2:-Math.PI/2),us=g.teams[0],op=g.teams[1],D=(p,q)=>Math.hypot(p.pos.x-q.pos.x,p.pos.z-q.pos.z),r2=x=>+x.toFixed(2);
 [[7.6,R(1.5)],[6.1,5.0],[6.1,-5.0],[1.2,6.8],[1.8,-2.9]].forEach(([u,v],k)=>{at(us[k],u+R(.5),v+R(.5));at(op[k],Math.max(0.9,u-1.3+R(.3)),v*.8+R(.3));});
 const h=us[0]; g.giveBall(h,'pass'); S.poss=0;S.fc=true;S.phase='live'; S.back=null;
 for(let i=0;i<20;i++){h.decT=5;h.drive={x:h.pos.x,z:h.pos.z};T();}
 let t0=-1; const sc=S.score[1];
 if(kind==='steal'){ const q=op[0]; g.ball.holder.A.drop(); g.ball.state='loose'; g.ball.holder=null; g.ball.lastTeam=0; g.ball.missed=false; at(q,h.pos.x===0?7:(bx-h.pos.x)*a-0.9,h.pos.z); g.ball.pos.set(q.pos.x,1.1,q.pos.z); g.giveBall(q,'steal'); }
 else { h.forceMake=false; g.startShot(h); for(let i=0;i<60*4;i++){ T(); if(S.phase!=='live')return {out:'dead'}; if(S.poss===1&&g.ball.holder&&g.ball.holder.team===1)break; if(S.poss===0&&g.ball.holder&&i>60)return {out:'oreb'}; } if(S.poss!==1)return {out:'none'}; }
 const BX=S.attack[1]*12.725,rd=p=>Math.hypot(BX-p.pos.x,p.pos.z); let out={out:'slow',ahead:us.filter(q=>rd(q)<rd(g.ball.holder)-.5).length};
 for(let i=0;i<60*10;i++){ T(); if(S.phase!=='live'||S.poss!==1){out.out=S.score[1]!==sc?'score':'end';break;}
   if(g.ball.state==='shot'&&g.ball.shot&&g.ball.shot.shooter&&g.ball.shot.shooter.team===1){ const p=g.ball.shot.shooter,L=rd(p)||1,ux=(BX-p.pos.x)/L,uz=-p.pos.z/L; Object.assign(out,{out:'shot',t:r2(i/60),d:r2(L),k:p.shotKind||p.action,cd:r2(Math.min(...us.map(q=>D(p,q)))),cov:us.some(q=>{const ex=q.pos.x-p.pos.x,ez=q.pos.z-p.pos.z,t=ex*ux+ez*uz;return t>-0.3&&t<L+0.4&&Math.abs(ex*uz-ez*ux)<0.9;})}); break; } }
 return out; }"""


async def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 20; seed = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    async with G(q='auto&manual&fast&pr=.4&norender&q=300', size=(400, 240)) as g:
        await g.ev("()=>{const g=__g,S=g.S;for(let i=0;i<900&&S.phase!=='live';i++){if(S.phase==='intro')S.introT=99;g.tick(1);}return S.phase}")
        bad = None
        for kind, name in (('reb', '投丟被抓下籃板'), ('steal', '弧頂被抄走')):
            rows = [await g.ev(RUN, [seed * 100 + k, kind]) for k in range(n)]; A = [r for r in rows if r['out'] in ('shot', 'slow', 'end', 'score')]
            X = [r for r in A if r['out'] == 'shot']; rim = [r for r in X if r['d'] < 3.2]; met = [r for r in rim if r['cov'] or r['cd'] < 1.5]; free = [r for r in rim if r['cd'] > 2.5 and r['t'] < 8]
            print(f"{name} {len(A)} 次（球權轉換時已經有 {statistics.mean(r['ahead'] for r in A) if A else 0:.1f} 個人在球前面）｜十秒內出手 {len(X)}（中位 {statistics.median([r['t'] for r in X]) if X else 0:.1f} 秒）｜籃下 {len(rim)}：有人擋或貼近 {len(met)}、大空檔 {len(free)}｜外圍 {len(X) - len(rim)}：防守者中位 {statistics.median([r['cd'] for r in X if r['d'] >= 3.2] or [0]):.1f}m｜被擋下來重新組織 {sum(r['out'] == 'slow' for r in A)}、失誤或犯規 {sum(r['out'] == 'end' for r in A)}")
            for r in rows[:5]: print('   ', r)
            if kind == 'reb' and A and (len(rim) - len(met) > 0.2 * len(A) or len(rim) > 0.5 * len(A)): bad = f'快攻沒人回籃下：{len(A)} 次裡籃下出手 {len(rim)}、有人擋 {len(met)}'
        assert not g.err and not bad, bad or g.err


if __name__ == '__main__':
    asyncio.run(main())
