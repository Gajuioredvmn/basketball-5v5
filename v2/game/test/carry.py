# 接到球之後「還沒開始運球就移動」的距離（走步）：每次接球記錄到開始運球／傳球／出手之前走了多遠、多久；分發界外球後與一般接球、玩家與電腦   carry.py [秒數=600] [種子=1] [玩家搖桿=1（一直往籃框推）]
from play import *; import collections, json, os
async def main():
    a = sys.argv; sec = int(a[1]) if len(a) > 1 else 600; sd = int(a[2]) if len(a) > 2 else 1; push = int(a[3]) if len(a) > 3 else 1
    async with G(q='manual&fast&pr=.3&norender&botinput&q=600', size=(300, 200)) as g:
        await g.ev('([seed])=>{let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const g=__g;g.newGame();g.S.introT=99;window.__cr=[];window.__c=null;window.__ibn=0;}', [sd])
        for i in range(sec // 10):
            r = await g.ev('''([push])=>{const g=__g,S=g.S,I=g.inp,B=g.ball;for(let i=0;i<600;i++){if(S.phase==="intro")S.introT=99;if(S.phase==="replay")S.replay.t=99;if(S.phase==="timeout"){S.showT=0;document.getElementById("subGo").click();}if(S.phase==="over")g.newGame();if(S.phase==="break")document.getElementById("brkBtn").click();
 const c=g.ctrl;I.mag=0;I.b1=I.b1Down=I.b1Up=I.b2=I.b2Down=false;
 if(S.phase==="inbound"&&S.ib&&S.ib.team===0&&S.ib.step==="wait"&&S.ib.t>0.9){I.b2Down=true;I.b2=true;}
 if(push&&c&&S.phase!=="inbound"){const bx=g.basketX(0),dx=bx-c.pos.x,dz=-c.pos.z,l=Math.hypot(dx,dz)||1;if(B.holder===c){I.x=dx/l;I.z=dz/l;I.mag=l>1.5?1:0;I.sprintHeld=false;if(l<4.6&&!c.action&&!NOSHOOT){I.b1=true;I.b1Down=i%20===0;}}}
 if(push&&c&&S.phase==="inbound"&&S.ib&&S.ib.team===0){const bx=g.basketX(0),dx=bx-c.pos.x,dz=-c.pos.z,l=Math.hypot(dx,dz)||1;I.x=dx/l;I.z=dz/l;I.mag=1;}
 const ph0=S.phase,h0=B.holder;g.tick(1);const h=B.holder;
 if(h&&h!==h0&&B.state==="held"&&!(S.ib&&S.ib.thrower===h)){window.__c={p:h,ib:ph0==="inbound",x:h.pos.x,z:h.pos.z,d:0,t:0,user:g.ctrl===h&&h.team===0,acts:{},v0:Math.hypot(h.vel.x,h.vel.z),log:[]};if(ph0==="inbound")window.__ibn++;}
 const C=window.__c;if(C){const p=C.p;if(B.holder!==p||p.drib||p.usedDrib||S.phase!=="live"){window.__cr.push({ib:C.ib,user:C.user,team:p.team,d:+C.d.toFixed(2),t:+C.t.toFixed(2),end:B.holder!==p?B.state:p.drib?"drib":p.usedDrib?"used":S.phase,acts:Object.keys(C.acts).join("/"),v0:+C.v0.toFixed(1),num:p.num,log:C.log});window.__c=null;}else{const dx=p.pos.x-C.x,dz=p.pos.z-C.z;C.d+=Math.hypot(dx,dz);C.x=p.pos.x;C.z=p.pos.z;C.t+=1/60;if(C.log.length<40)C.log.push([+Math.hypot(p.vel.x,p.vel.z).toFixed(1),p.action||'',p.A.bl.m,+I.mag.toFixed(1),S.phase[0],p.A.an.act?p.A.an.act.name:'']);if(p.action)C.acts[p.action]=1;if(p.triT>0)C.acts.tri=1;if(p.pumpT>0)C.acts.pump=1;}}
 }return [S.phase,S.score.join("-"),window.__cr.length,window.__ibn];}'''.replace('NOSHOOT', os.environ.get('NOSHOOT', '0')), [push])
        L = await g.ev('window.__cr'); print(r, g.err[:2])
        for key, nm in (((True, True), '發球後・玩家'), ((True, False), '發球後・電腦'), ((False, True), '一般接球・玩家'), ((False, False), '一般接球・電腦')):
            X = [x for x in L if (x['ib'], x['user']) == key]
            if not X: print(nm, '0 次'); continue
            ds = sorted(x['d'] for x in X); print(f"{nm} {len(X)} 次  走的距離 中位 {ds[len(ds)//2]:.2f}  九成 {ds[int(len(ds)*.9)]:.2f}  最大 {ds[-1]:.2f}  超過0.6m {sum(d > .6 for d in ds)} 次  超過1.2m {sum(d > 1.2 for d in ds)} 次")
            for x in sorted(X, key=lambda x: -x['d'])[:6]: print('    ', json.dumps({k: v for k, v in x.items() if k != 'log'}, ensure_ascii=False)); (print('        ', x['log'][::3]) if os.environ.get('LOG') and x['d'] > .6 else None)
asyncio.run(main())
