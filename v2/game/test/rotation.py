"""協防之後的輪轉：五個進攻球員都拉在外線，持球人把防他的人甩在身後切進來；籃下的人一離開自己的人去補，就把球傳給被放掉的那個人。

rotation.py [次數=16] [種子=1]   環境變數 ROOT（要測的版本）
看被放掉的人接到球的時候、接到後 0.3 秒，最近的防守者離他多遠；有沒有兩個人一起撲過去；之後那一投被干擾到什麼程度。
外圍的人接到球 0.3 秒後，防守者離他超過 2.6 公尺的不能超過三成；也不能常常兩個人撲同一個（他接到球就往籃下切、離框 4 公尺內的不算，那時籃下的人本來就該過來）。
"""
import asyncio
import statistics
import sys

from play import G

RUN = r"""([seed])=>{ let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const g=__g,S=g.S,T=()=>{g.tick(1);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}};
 if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
 Object.assign(S,{phase:'live',poss:1,fc:true,shotClock:18,clock:200,pendingFT:null,trans:null,dmap:null,dmapB:null,screen:[null,null],screenCD:[9,9]}); if(S.off)S.off=[null,null]; S.defense=['man','man'];
 for(const p of g.players){
   if(p.A.an.act)p.A.an.endAct(); if(p.A.bl.on)p.A.drop();
   Object.assign(p,{action:null,oop:null,post:null,mv:null,act:null,queue:null,buf:null,drib:false,keyT:0,dkeyT:0,amb:null,jy:0,passTo:null,appr:null,sta:1,cutting:0,fallen:false,wantLob:false,plan:null,decT:0,holdT:0,triT:0,pumpT:0,contestT:0,closeT:0,slowT:0});
   p.A.an.pin=null;p.A.rim=null;p.A.fix=null;p.A.an.ov=null;p.vel.set(0,0,0);
 }
 g.ball.pass=null;g.ball.shot=null;
 const a=S.attack[1],bx=a*12.725,R=()=>Math.random()-.5,at=(p,u,v)=>g.setPos(p,bx-a*u,v,a>0?Math.PI/2:-Math.PI/2),off=g.teams[1],def=g.teams[0],h=off[0],D=(p,q)=>Math.hypot(p.pos.x-q.pos.x,p.pos.z-q.pos.z),r2=x=>+x.toFixed(2);
 const P=[[8.3,R()*3],[6.0,5.6],[6.0,-5.6],[0.9,7.0],[0.9,-7.0]]; P.forEach(([u,v],k)=>{at(off[k],u,v);at(def[k],Math.max(0.9,u-1.1),v*0.86);});
 g.giveBall(h,'pass'); S.poss=1;S.fc=true;S.phase='live';
 for(let i=0;i<132;i++){ h.decT=5; h.drive={x:h.pos.x,z:h.pos.z}; for(const q of off){q.cutT=9;q.cutting=0;} T();
   P.forEach(([u,v],k)=>{const q=off[k]; if(Math.hypot(q.pos.x-(bx-a*u),q.pos.z-v)>0.5)at(q,u,v);}); if(g.ball.holder!==h){g.ball.pass=null;g.ball.shot=null;g.giveBall(h,'pass');} S.shotClock=18; S.poss=1;S.fc=true;S.phase='live'; }
 at(def[0],(bx-h.pos.x)*a+1.7,h.pos.z+.6); def[0].slowT=2.6; h.decT=0; h.holdT=0.5; h.vel.set(a*3,0,0);
 let M=null,H=null,rel=-1; const sc0=S.score[1];
 // 切進來；補防的人離開自己的人 2.5 公尺以上、或持球人已經到 4.2 公尺：把球傳給被放掉的那個人
 for(let i=0;i<150;i++){ const q=(bx-h.pos.x)*a; h.decT=5; h.plan={k:'drive',t:1,sp:true}; h.drive={x:bx-a*1.0,z:h.pos.z*0.25,sprint:true,spd:1}; for(const o of off)if(o!==h){o.cutT=9;o.cutting=0;} T();
   if(g.ball.holder!==h)return {out:'lost'}; const hs=S.helpRot&&S.helpRot[0],d=Math.hypot(bx-h.pos.x,h.pos.z); if(!hs||hs.handler!==h)continue;
   if((D(hs.helper,hs.man)>3&&d<6.4)||d<4.2){M=hs.man;H=hs.helper;break;} }
 if(!M)return {out:'nohelp'};
 const dH=D(H,M); g.doPass(h,M); let t0=-1,o={out:'pass',who:M.idx,helper:H.idx,dHelp:r2(dH)};
 for(let i=0;i<90;i++){ T(); if(rel<0&&g.ball.state==='pass')rel=i; if(g.ball.holder===M){t0=i;break;} if(S.phase!=='live'||(g.ball.holder&&g.ball.holder!==h))return {out:'steal'}; }
 if(t0<0)return {out:'nocatch'};
 const near=()=>{const v=def.map(q=>D(q,M)),k=v.indexOf(Math.min(...v));return {d:r2(v[k]),k,n2:v.filter(x=>x<2).length};};
 o.air=r2((t0-rel)/60); o.c0=near(); let shot=null;
 for(let i=1;i<=150;i++){ T(); if(!shot&&g.ball.state==='shot'&&g.ball.shot&&g.ball.shot.shooter===M){const n=near();shot={t:r2(i/60),cd:n.d,k:M.shotKind||'',d:r2(Math.hypot(bx-M.pos.x,M.pos.z))};}
   if(i===18)o.c3=near(); if(i===36){o.c6=near();o.r6=r2(Math.hypot(bx-M.pos.x,M.pos.z));} if(S.phase!=='live'&&!shot)break; if(shot&&(S.score[1]!==sc0||g.ball.holder||S.phase!=='live'))break; }
 if(shot){shot.made=S.score[1]>sc0;o.shot=shot;}
 return o; }"""


async def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 16; seed = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    async with G(q='auto&manual&fast&pr=.4&norender&q=300', size=(400, 240)) as g:
        await g.ev("()=>{const g=__g,S=g.S;for(let i=0;i<900&&S.phase!=='live';i++){if(S.phase==='intro')S.introT=99;g.tick(1);}return S.phase}")
        rows = [await g.ev(RUN, [seed * 100 + k]) for k in range(n)]
        K = [r for r in rows if r['out'] == 'pass']; md = lambda a: statistics.median(a) if a else -1
        c3 = [r['c3']['d'] for r in K if r.get('c3')]; two = sum(r['c6']['n2'] >= 2 and r['r6'] > 4 for r in K if r.get('c6')); sh = [r['shot'] for r in K if r.get('shot')]
        print(f"切入 {n} 次｜分給被放掉的人 {len(K)}（其他 { {o: sum(r['out'] == o for r in rows) for o in sorted(set(r['out'] for r in rows) - {'pass'})} }）｜補防的人離他 {md([r['dHelp'] for r in K]):.1f}m、球飛 {md([r['air'] for r in K]):.2f} 秒"
              f"｜接到時最近的防守者 {md([r['c0']['d'] for r in K]):.1f}m、0.3 秒後 {md(c3):.1f}m（>2.6m {sum(x > 2.6 for x in c3)}/{len(c3)}）、是別的隊友來頂的 {sum(r['c3']['k'] != r['helper'] for r in K if r.get('c3'))}｜0.6 秒後他還在外圍、兩個人都在他 2m 內 {two}"
              f"｜直接出手 {len(sh)}：防守者 {md([s['cd'] for s in sh]):.1f}m、進 {sum(s['made'] for s in sh)}")
        for r in rows[:6]: print('   ', r)
        assert not g.err and len(K) >= n * 0.5 and sum(x > 2.6 for x in c3) <= 0.3 * len(c3), f'分球之後沒人頂：{sum(x > 2.6 for x in c3)}/{len(c3)} 次接到 0.3 秒後防守者還在 2.6 公尺外'
        assert two <= 0.25 * len(K), f'兩個人撲同一個：{two}/{len(K)}'


if __name__ == '__main__':
    asyncio.run(main())
