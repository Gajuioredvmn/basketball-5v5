"""電腦球員不能自己犯三秒：整場模擬，數防守三秒、進攻三秒各被吹幾次，是誰被吹的。

three_seconds.py [秒數=600] [種子=1] [user]　加 user＝玩家操作我方一個人（防守時一直追持球人、進攻時往籃框走），不加＝兩隊都是電腦。
玩家自己站在禁區被吹的不算（那是規則），只看電腦控制的人。v＝1 會印出被吹的人前三秒每 0.2 秒在哪裡、往哪走。
"""
import os, sys, asyncio
from play import G
JS = r'''([T,seed,user])=>{const g=__g,S=g.S,I=g.inp;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const hist=new Map(),ev=[],n={d:0,o:0,ud:0,uo:0};let live=0,md=0,mo=0,err=null,d3=S.d3||0,v3=S.v3||0;
 for(let i=0;i<T*60;i++){
  if(user){const c=g.ctrl,hb=g.ball.holder;I.x=I.z=I.mag=0;I.sprintHeld=false;I.b1=I.b1Down=I.b1Up=I.b2Down=I.b4Down=false;
   if(c&&S.phase==='live'){ if(hb&&hb.team===1){const ex=hb.pos.x-c.pos.x,ez=hb.pos.z-c.pos.z,e=Math.hypot(ex,ez);if(e>0.9){I.x=ex/e;I.z=ez/e;I.mag=1;I.sprintHeld=e>3;} if(Math.random()<0.004)I.b4Down=true;}
    else if(hb===c){const bx=S.attack[0]*12.725,ex=bx-c.pos.x,ez=-c.pos.z,e=Math.hypot(ex,ez);I.x=ex/e;I.z=ez/e;I.mag=e>6?1:0;if(e<=6.5&&Math.random()<0.03){I.b1Down=I.b1=true;} if(Math.random()<0.01)I.b2Down=true;} }}
  const c0=user?g.ctrl:null,pre=g.players.map(p=>[p,p.dkeyT||0,p.keyT||0]);
  try{g.tick(1);}catch(e){err=String(e.stack||e).slice(0,300);break;}
  if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)} if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click();}if(S.phase==='timeout'){S.showT=0;const b=document.getElementById('subGo');b&&b.click();}
  if(S.phase==='live')live++;
  for(const [k,j,now] of [['d',1,S.d3||0],['o',2,S.v3||0]]){ if(now===(k==='d'?d3:v3))continue; if(k==='d')d3=now;else v3=now; const w=pre.slice().sort((a,b)=>b[j]-a[j])[0]; n[(w[0]===c0?'u':'')+k]++; if(w[0]!==c0)ev.push([(k==='d'?'防守':'進攻')+'三秒 '+(i/60).toFixed(1)+'s '+w[0].num+'號 隊'+w[0].team+' '+w[j].toFixed(2),...(hist.get(w[0])||[]).slice(-16)]); }
  for(const p of g.players)if(p!==c0){md=Math.max(md,p.dkeyT||0);mo=Math.max(mo,p.keyT||0);}
  if(i%12===0&&S.phase==='live'){const h=g.ball.holder;for(const p of g.players){if(p===c0||!((p.dkeyT||0)>0||(p.keyT||0)>0))continue;let H=hist.get(p);if(!H)hist.set(p,H=[]);const a=S.attack[S.poss],bx=a*12.725,hs=S.helpRot&&S.helpRot[p.team];H.push([(i/60).toFixed(1),'防'+(p.dkeyT||0).toFixed(1),'攻'+(p.keyT||0).toFixed(1),'離框'+((bx-p.pos.x)*a).toFixed(1)+','+p.pos.z.toFixed(1),'速'+((-p.vel.x)*a).toFixed(1)+','+p.vel.z.toFixed(1),(hs&&hs.helper===p?'協防':'')+(hs&&hs.rot===p?'輪轉':'')+(p.d3o?(p.d3o.q?'貼人':'出去'):'')+(p.action||''),h?(h===p?'自己拿球':'球'+((bx-h.pos.x)*a).toFixed(1)+','+h.pos.z.toFixed(1)):'球在空中',p.post?'背打':''].join(' '));if(H.length>40)H.splice(0,20);}}
 }
 return {ev,n,err,md:+md.toFixed(2),mo:+mo.toFixed(2),live:Math.round(live/60)};}'''


async def main():
    a = [x for x in sys.argv[1:] if x != 'user']; user = 'user' in sys.argv; T = int(a[0]) if a else 600; sd = int(a[1]) if len(a) > 1 else 1
    async with G(port=8700 + sd % 90, q='manual&fast&pr=.4&norender&botinput&q=300' + ('' if user else '&auto'), size=(400, 240)) as g:
        if user: await g.pg.click('#start')
        r = await g.ev(JS, [T, sd, user]); n = r['n']
        print(f"{'玩家操作一個人' if user else '兩隊都是電腦'}｜比賽 {r['live']} 秒｜電腦被吹：防守三秒 {n['d']}、進攻三秒 {n['o']}｜玩家自己：防守 {n['ud']}、進攻 {n['uo']}｜待最久 防守 {r['md']}s、進攻 {r['mo']}s")
        for e in r['ev']: print('  ' + ('\n      '.join(e) if os.environ.get('v') else e[0]))
        assert not r['err'] and not g.err and n['d'] + n['o'] == 0, (r['err'], g.err, n)


if __name__ == '__main__': asyncio.run(main())
