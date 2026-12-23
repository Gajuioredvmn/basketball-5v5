# 正式比賽裡真的出現的重播：每段拍幾張，看鏡頭有沒有被人擋住   repcam.py out.jpg [幾段=5] [種子=3] [每段幾張=4]
from play import *
from PIL import ImageDraw
async def main():
    a = sys.argv; out = a[1]; N = int(a[2]) if len(a) > 2 else 5; sd = int(a[3]) if len(a) > 3 else 3; per = int(a[4]) if len(a) > 4 else 4; ims = []
    async with G(port=8381, q='auto&manual&fast&pr=1&q=300', size=(844, 390)) as g:
        await g.ev('(seed)=>{let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};__g.newGame();__g.S.introT=99;}', sd)
        for k in range(N):
            r = await g.ev('''()=>{const g=__g,S=g.S;let h=null;for(let i=0;i<60000;i++){g.tick(1);if(S.phase==='intro')S.introT=99;if(S.phase==='timeout'){S.showT=0;const b=document.getElementById('subGo');b&&b.click();}if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click();}if(S.phase==='over'){g.newGame();S.introT=99;}
              h=g.players.find(p=>(p.action==='layup'||p.action==='dunk')&&p.actT<.03);if(S.phase==='live'&&h)break;h=null;}if(!h)return null;const kd=h.action;for(let i=0;i<80;i++){g.step(2);if(['timeout','break','over','intro'].includes(S.phase))break;}S.highlight={side:Math.sign(g.ball.pos.x)||1,kind:kd,who:h};if(!g.startReplay())return {fail:1};const R=S.replay;return {kind:R.kind,cp:R.cp&&R.cp.map(x=>+x.toFixed(1)),hide:R.hide?[...R.hide].map(p=>p.name||p.kind||'?'):null,T:+R.T.toFixed(1),who:R.who&&R.who.name};}''')
            if not r: break
            if r.get('fail'): print('沒錄到', r); continue
            print(k, r)
            for i in range(per):
                await g.ev('''([u])=>{const g=__g,S=g.S,R=S.replay;if(!R)return;R.t=R.T*u;g.step(0);g.step(1);}''', [.12 + .76 * i / max(1, per - 1)]); im = await g.shot(q=88); ImageDraw.Draw(im).text((8, 6), f"{k} {r['kind']} cam{r['cp']} hide{r['hide']}", fill=(255, 255, 0)); ims.append(im)
            await g.ev('()=>{const R=__g.S.replay;if(R)R.t=R.T+1;__g.tick(3);}')
    grid(ims, per, out, 85)
asyncio.run(main())
