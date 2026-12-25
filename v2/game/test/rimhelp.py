"""籃下的補防：對方把防他的人甩在身後、從弧頂切進來。
兩種情境：低位有人（籃下有一個防守者正顧著低位的人）；five＝五個進攻球員都拉在外線（禁區本來是空的，要靠弱側低位的人先縮進來）。

rimhelp.py [次數=16] [種子=1] [five]   環境變數 ROOT（要測的版本）
看對方從起步到出手：補防的人（不是原本防他的那個）有沒有貼到他 1.2 公尺內（hd）、或出手那一刻擋在他和籃框之間（cov），最近的防守者多遠、進了沒有。
籃下的人不該站著看：對方上籃或灌籃時，至少七成要有人擋到。
"""
import asyncio
import statistics
import sys

from play import G

RUN = r"""([seed,side,five])=>{ let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const g=__g,S=g.S;
 if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
 Object.assign(S,{phase:'live',poss:1,fc:true,shotClock:18,clock:200,pendingFT:null,trans:null,screen:[null,null],screenCD:[9,9]}); if(S.off)S.off=[null,null];
 for(const p of g.players){
   if(p.A.an.act)p.A.an.endAct(); if(p.A.bl.on)p.A.drop();
   Object.assign(p,{action:null,oop:null,post:null,mv:null,act:null,queue:null,buf:null,drib:false,keyT:0,dkeyT:0,amb:null,jy:0,passTo:null,appr:null,sta:1,cutting:0,fallen:false,wantLob:false,plan:null,decT:0,holdT:0,triT:0,pumpT:0,contestT:0,closeT:0,slowT:0});
   p.A.an.pin=null;p.A.rim=null;p.A.fix=null;p.A.an.ov=null;p.vel.set(0,0,0);
 }
 g.ball.pass=null;g.ball.shot=null;
 const a=S.attack[1],bx=a*12.725,R=()=>Math.random()-.5,at=(p,u,v)=>g.setPos(p,bx-a*u,v,a>0?Math.PI/2:-Math.PI/2),off=g.teams[1],def=g.teams[0];
 const h=off[0];
 if(five){   // 五個人都拉在外線（弧頂、兩翼、兩個底角），防守方各自跟著；先讓防守站 2.2 秒（進攻的人不動），再讓持球人把防他的人甩在身後往裡面切
   const P=[[8.3,R()*3],[6.0,5.6],[6.0,-5.6],[0.9,7.0],[0.9,-7.0]]; P.forEach(([u,v],k)=>{at(off[k],u,v);at(def[k],Math.max(0.9,u-1.1),v*0.86);});
   g.giveBall(h,'pass'); S.poss=1;S.fc=true;S.phase='live';
   for(let i=0;i<132;i++){ h.decT=5; h.drive={x:h.pos.x,z:h.pos.z}; for(const q of off){q.cutT=9;q.cutting=0;} g.tick(1); if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
     P.forEach(([u,v],k)=>{const q=off[k]; if(Math.hypot(q.pos.x-(bx-a*u),q.pos.z-v)>0.5)at(q,u,v);}); if(g.ball.holder!==h){g.ball.pass=null;g.ball.shot=null;g.giveBall(h,'pass');} S.shotClock=18; S.poss=1;S.fc=true;S.phase='live'; }
   at(def[0],h.pos.x===0?10:(bx-h.pos.x)*a+1.7,h.pos.z+.6); def[0].slowT=2.6; h.decT=0; h.holdT=0.5;
 } else {
 at(h,8.5,R()); at(def[0],10.2,h.pos.z+.6); def[0].slowT=2.6;   // 防持球人的那個被甩在身後
 at(off[4],1.6,2.6*side); at(def[4],1.0,1.6*side);                              // 低位的長人和顧他的人
 at(off[1],6.3,5.0); at(def[1],5.3,4.2); at(off[2],6.3,-5.0); at(def[2],5.3,-4.2); at(off[3],1.2,-6.8*side); at(def[3],1.7,-5.5*side);
 g.giveBall(h,'pass'); S.poss=1;S.fc=true;S.phase='live'; }
 h.vel.set(a*3,0,0);
 const sc0=S.score.slice(); let tp=0,hd=9,out='none',rel=null,blk=false,t0=-1;
 for(let i=0;i<60*7;i++){ g.tick(1); if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   if(out==='none'){ if(g.ball.holder!==h&&(g.ball.state==='pass'||h.passTo)){out='pass';tp=i;break;}
     if(['layup','dunk','shoot'].includes(h.action)){out=h.action;t0=i;} }
   if(out!=='none'&&out!=='pass'){ if(def.some(q=>q.action==='block'))blk=true; if(!rel)for(const q of def)if(q!==def[0])hd=Math.min(hd,Math.hypot(q.pos.x-h.pos.x,q.pos.z-h.pos.z));
     if(!rel&&(g.ball.state==='shot'||h.released)){const D=def.map(q=>Math.hypot(q.pos.x-h.pos.x,q.pos.z-h.pos.z));const L=Math.hypot(bx-h.pos.x,h.pos.z)||1,ux=(bx-h.pos.x)/L,uz=-h.pos.z/L,cov=def.some(q=>{const ex=q.pos.x-h.pos.x,ez=q.pos.z-h.pos.z,t=ex*ux+ez*uz;return t>-0.3&&t<L+0.4&&Math.abs(ex*uz-ez*ux)<0.9;});rel={cd:+Math.min(...D).toFixed(2),who:D.indexOf(Math.min(...D)),n:D.filter(d=>d<1.4).length,dB:+L.toFixed(1),cov,hd:+hd.toFixed(2)};}
     if(S.phase!=='live'||S.score[1]!==sc0[1]||(g.ball.holder&&g.ball.holder!==h)||i-t0>150)break; } }
 let kick=null; if(out==='pass'){ let sh=null,k0=0;   // 分出去之後：接球的人出手時最近的防守者多遠
   for(let i=0;i<60*6;i++){ g.tick(1); if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
     if(!sh){ for(const q of off) if(['layup','dunk','shoot'].includes(q.action)&&g.ball.holder===q){sh=q;k0=i;kick={k:q.action,who:q.idx,three:Math.hypot(bx-q.pos.x,q.pos.z)>6.7,t:+((i)/60).toFixed(1)};} if(S.poss!==1||S.phase!=='live')break; }
     else { if(kick.cd==null&&(g.ball.state==='shot'||sh.released)){kick.cd=+Math.min(...def.map(q=>Math.hypot(q.pos.x-sh.pos.x,q.pos.z-sh.pos.z))).toFixed(2);}
       if(S.phase!=='live'||S.score[1]!==sc0[1]||(g.ball.holder&&g.ball.holder!==sh)||i-k0>150)break; } }
   if(kick)kick.made=S.score[1]>sc0[1]; }
 return {out,rel,blk,made:S.score[1]>sc0[1],kick}; }"""


async def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 16; seed = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    five = len(sys.argv) > 3 and sys.argv[3] == 'five'
    async with G(q='auto&manual&fast&pr=.4&norender&q=300', size=(400, 240)) as g:
        await g.ev("()=>{const g=__g,S=g.S;for(let i=0;i<900&&S.phase!=='live';i++){if(S.phase==='intro')S.introT=99;g.tick(1);}return S.phase}")
        rows = [await g.ev(RUN, [seed * 100 + k, 1 if k % 2 else -1, five]) for k in range(n)]
        fin = [r for r in rows if r['out'] in ('layup', 'dunk') and r['rel']]; met = [r for r in fin if r['rel']['hd'] < 1.2 or r['rel']['cov']]
        cds = [r['rel']['cd'] for r in fin]
        print(f"{'五人拉開' if five else '低位有人'}｜切入 {n} 次｜上籃或灌籃 {len(fin)}｜傳球 {sum(r['out']=='pass' for r in rows)}｜跳投 {sum(r['out']=='shoot' for r in rows)}｜出手時有人擋到 {len(met)}/{len(fin)}（貼到 1.2 公尺內 {sum(r['rel']['hd'] < 1.2 for r in fin)}、擋在框前 {sum(r['rel']['cov'] for r in fin)}、跳起來封 {sum(r['blk'] for r in fin)}）｜出手時最近的防守者 中位 {statistics.median(cds) if cds else -1:.1f}m｜進 {sum(r['made'] for r in fin)}/{len(fin)}")
        K = [r['kick'] for r in rows if r.get('kick') and r['kick'].get('cd') is not None]
        if K: print(f"  分球之後的出手 {len(K)} 次：三分 {sum(k['three'] for k in K)}｜出手時最近的防守者 中位 {statistics.median(k['cd'] for k in K):.1f}m｜大空檔（>2.5m）{sum(k['cd'] > 2.5 for k in K)}｜進 {sum(k['made'] for k in K)}")
        for r in rows[:8]: print('   ', r)
        assert not g.err and (fin or five) and len(met) >= (0.6 if five else 0.7) * len(fin), f'籃下沒人補防：{len(met)}/{len(fin)} 次出手時有人擋到'


if __name__ == '__main__':
    asyncio.run(main())
