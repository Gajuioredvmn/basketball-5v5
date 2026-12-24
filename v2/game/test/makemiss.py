# 「判定會進卻沒進」逐球追原因：玩家放著不動，敵我雙方照常打；每一球記錄出手後的軌跡、有沒有碰框碰板、最後變成什麼狀態   makemiss.py [秒數=600] [種子=1] [難度=1]
from play import *; import collections, json
async def main():
    a = sys.argv; sec = int(a[1]) if len(a) > 1 else 600; sd = int(a[2]) if len(a) > 2 else 1; df = int(a[3]) if len(a) > 3 else 1
    async with G(q='manual&fast&pr=.3&norender&botinput&q=600', size=(300, 200)) as g:
        await g.ev('([seed,df])=>{let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};const g=__g;g.S.diff=df;g.newGame();g.S.introT=99;window.__shots=[];window.__mm=[];window.__cur=null;}', [sd, df])
        for i in range(sec // 10):
            r = await g.ev('''()=>{const g=__g,S=g.S,I=g.inp,B=g.ball;for(let i=0;i<600;i++){if(S.phase==="intro")S.introT=99;if(S.phase==="replay")S.replay.t=99;if(S.phase==="timeout"){S.showT=0;document.getElementById("subGo").click();}if(S.phase==="over")g.newGame();if(S.phase==="break")document.getElementById("brkBtn").click();
 const c=g.ctrl;I.mag=0;I.b1=I.b1Down=I.b1Up=false;if(c&&B.holder===c&&S.phase==="live"){const bx=g.basketX(0),dx=bx-c.pos.x,dz=-c.pos.z,l=Math.hypot(dx,dz)||1;I.x=dx/l;I.z=dz/l;I.mag=l>1.5?1:0;I.sprintHeld=false;if(l<4.6&&!c.action){I.b1=true;I.b1Down=i%20===0;I.b1Up=false;}}
 const n0=window.__shots.length;g.tick(1);const L=window.__shots;if(L.length>n0){const x=L[L.length-1];window.__cur={x,tr:[],rim:false,brd:false,ph:S.phase,bx:g.basketX(x.team)};}
 const C=window.__cur;if(C){const x=C.x;C.tr.push([+(B.pos.x-C.bx).toFixed(2),+B.pos.y.toFixed(2),+B.pos.z.toFixed(2),+B.vel.y.toFixed(1)]);if(B.rimTouched)C.rim=true;if(B.boardT>0)C.brd=true;
   if(x.res||B.state!=="shot"||C.tr.length>260){if(x.make&&x.res!=="in"&&x.res!=="blk"&&x.k!=="ft")window.__mm.push({k:x.k,c:x.c,d:x.d,cd:x.cd,res:x.res,st:B.state,ph0:C.ph,ph:S.phase,rim:C.rim,brd:C.brd,missed:B.missed,n:C.tr.length,tr:C.tr.filter((_,j)=>j%3===0).slice(0,40),clk:+S.clock.toFixed(1),sc:+S.shotClock.toFixed(1)});window.__cur=null;}}
 }return [S.phase,S.score.join("-"),window.__shots.length,window.__mm.length];}''')
        L = await g.ev('window.__shots'); M = await g.ev('window.__mm'); print(r, g.err[:2])
        mk = [x for x in L if x['make'] and x['k'] != 'ft']; print('判定進', len(mk), '其中沒進', len(M), '被蓋', sum(x['res'] == 'blk' for x in L))
        for m in M: print(json.dumps({k: v for k, v in m.items() if k != 'tr'}, ensure_ascii=False)); print('   ', m['tr'])
        nm = [x for x in L if not x['make'] and x['res'] == 'in']; print('判定不進卻進了', len(nm), [(x['k'], x['c'], x['d']) for x in nm][:10])
asyncio.run(main())
