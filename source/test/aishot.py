"""電腦持球人的出手選擇：兩個擺好的情境各跑很多次，看它怎麼選。

aishot.py [每種幾次=12] [種子=1]   環境變數 ROOT（要測的版本）
break：持球人跑在最前面（離框 11 公尺、五個防守者都在身後追、隊友在後面跟），有快攻狀態和沒有快攻狀態各一半。
       前面沒人就該自己上籃或灌籃：傳球的次數要是 0，九成以上要在籃下出手。
catch：隊友在三分線或中距離接到球時是空檔（最近的防守者在 3.5 公尺外、正衝過來）。
       該趁空檔出手：從接到球到起手的時間中位數要在 0.6 秒內，出手時防守者平均還在 1.5 公尺外。
"""
import asyncio
import statistics
import sys

from play import G

RESET = r"""
 const g=__g,S=g.S;
 if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
 Object.assign(S,{phase:'live',poss:1,fc:true,shotClock:20,clock:200,pendingFT:null,trans:null,screen:[null,null]}); if(S.off)S.off=[null,null];
 for(const p of g.players){
   if(p.A.an.act)p.A.an.endAct(); if(p.A.bl.on)p.A.drop();
   Object.assign(p,{action:null,oop:null,post:null,mv:null,act:null,queue:null,buf:null,drib:false,keyT:0,amb:null,jy:0,passTo:null,appr:null,sta:1,cutting:0,fallen:false,wantLob:false,plan:null,decT:0,holdT:0,triT:0,pumpT:0});
   p.A.an.pin=null;p.A.rim=null;p.A.fix=null;p.A.an.ov=null;p.vel.set(0,0,0);
 }
 g.ball.pass=null;g.ball.shot=null;
 const a=S.attack[1],bx=a*12.725,R=()=>Math.random()-.5, at=(p,u,v,yaw)=>g.setPos(p,bx-a*u,v,yaw==null?(a>0?Math.PI/2:-Math.PI/2):yaw);   // u＝離籃框幾公尺、v＝離中線幾公尺
 const off=g.teams[1],def=g.teams[0];
"""
BREAK = r"""([seed,trans])=>{ let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};""" + RESET + r"""
 const h=off[0]; at(h,11,R()*4); at(off[1],14+R(),h.pos.z+(R()>0?3:-3)); at(off[2],17,-5); at(off[3],18,4); at(off[4],20,0);
 def.forEach((q,i)=>at(q,13+i*1.1+R(),h.pos.z+(i-2)*1.6+R()));
 for(const p of g.players)p.vel.set(a*4.5,0,0);
 g.giveBall(h,'pass'); S.poss=1;S.fc=true;S.phase='live'; if(trans)S.trans={team:1,t:4.5}; else S.trans=null;
 const sc0=S.score.slice(); let out='none',t=-1,dist=-1,to=-1;
 for(let i=0;i<60*7;i++){ g.tick(1); if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   if(out==='none'){ if(g.ball.holder!==h&&(g.ball.state==='pass'||h.passTo)){out='pass';t=i/60;dist=+Math.hypot(bx-h.pos.x,h.pos.z).toFixed(1);to=g.ball.pass&&g.ball.pass.to?g.ball.pass.to.num:-1;break;}
     if(['layup','dunk','shoot'].includes(h.action)){out=h.action;t=i/60;dist=+Math.hypot(bx-h.pos.x,h.pos.z).toFixed(1);} }
   else if(S.phase!=='live'||S.score[1]!==sc0[1]||(g.ball.holder&&g.ball.holder!==h))break; }
 return {out,t:+t.toFixed(2),dist,to,made:S.score[1]>sc0[1]}; }"""
CATCH = r"""([seed,u,v])=>{ let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};""" + RESET + r"""
 const w=off[1],h=off[0]; at(w,u,v); at(h,8,-v*.6); at(off[2],7.2,-5.2); at(off[3],2.2,4.4*Math.sign(-v||1)); at(off[4],3.0,-1.5);
 // 防守者：防接球人的那個在 3.6 公尺外正衝過來，其他人各自在自己的人和籃框之間
 def.forEach((q,i)=>{const m=off[i],ux=bx-m.pos.x,uz=-m.pos.z,l=Math.hypot(ux,uz)||1;g.setPos(q,m.pos.x+ux/l*(i===1?3.6:1.2),m.pos.z+uz/l*(i===1?3.6:1.2),0);});
 const dq=def[1];dq.vel.set((w.pos.x-dq.pos.x)/3.6*5,0,(w.pos.z-dq.pos.z)/3.6*5);
 g.giveBall(w,'pass'); S.poss=1;S.fc=true;S.phase='live';S.shotClock=14;
 const sc0=S.score.slice(); let out='none',t=-1,cd=-1;
 for(let i=0;i<60*6;i++){ g.tick(1); if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   if(out==='none'){ if(g.ball.holder!==w){out=g.ball.state==='pass'||w.passTo?'pass':'lost';t=i/60;break;}
     if(['layup','dunk','shoot'].includes(w.action)){out=w.action;t=i/60;cd=Math.min(...def.map(q=>Math.hypot(q.pos.x-w.pos.x,q.pos.z-w.pos.z)));} }
   else if(S.phase!=='live'||S.score[1]!==sc0[1]||(g.ball.holder&&g.ball.holder!==w))break; }
 return {out,t:+t.toFixed(2),cd:+cd.toFixed(1),made:S.score[1]>sc0[1]}; }"""


async def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 12; seed = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    async with G(q='auto&manual&fast&pr=.4&norender&q=300', size=(400, 240)) as g:
        await g.ev("()=>{const g=__g,S=g.S;for(let i=0;i<900&&S.phase!=='live';i++){if(S.phase==='intro')S.introT=99;g.tick(1);}return S.phase}")
        rows = [await g.ev(BREAK, [seed * 100 + k, k % 2 == 0]) for k in range(n)]
        passes = [r for r in rows if r['out'] == 'pass']; fin = [r for r in rows if r['out'] in ('layup', 'dunk')]; made = [r for r in rows if r['made']]
        print(f"快攻跑在最前面 {n} 次｜傳球 {len(passes)}｜上籃或灌籃 {len(fin)}｜跳投 {sum(r['out']=='shoot' for r in rows)}｜沒出手 {sum(r['out']=='none' for r in rows)}｜進 {len(made)}")
        for r in rows[:6]: print('   ', r)
        res = []
        for k in range(n):
            u, v = [(7.0, 3.2), (5.2, -3.0), (7.1, -4.6), (4.6, 2.6)][k % 4]; res.append(await g.ev(CATCH, [seed * 100 + 50 + k, u, v]))
        shots = [r for r in res if r['out'] in ('shoot', 'layup', 'dunk')]; ts = [r['t'] for r in shots]; cds = [r['cd'] for r in shots]
        print(f"空檔接到球 {n} 次｜出手 {len(shots)}｜傳球 {sum(r['out']=='pass' for r in res)}｜其他 {sum(r['out'] in ('none','lost') for r in res)}｜接球到起手 中位 {statistics.median(ts) if ts else -1:.2f}s 最慢 {max(ts) if ts else -1:.2f}s｜起手時最近的防守者 平均 {statistics.mean(cds) if cds else -1:.1f}m｜進 {sum(r['made'] for r in res)}")
        for r in res[:6]: print('   ', r)
        ok1 = len(passes) <= 0.1 * n and len(fin) >= 0.9 * n; ok2 = bool(ts) and statistics.median(ts) <= 0.6 and statistics.mean(cds) >= 1.5
        assert not g.err and ok1 and ok2, f'出手選擇不對：快攻傳球 {len(passes)} 次、籃下出手 {len(fin)}/{n}；空檔接球到起手中位 {statistics.median(ts) if ts else -1:.2f}s、防守者平均 {statistics.mean(cds) if cds else -1:.1f}m'


if __name__ == '__main__':
    asyncio.run(main())
