# 標題畫面與先發亮相截圖   uishot.py out.jpg [種類 title,intro,intro2] [寬 高]
from play import *
async def main():
    a = sys.argv; W, H = (int(a[3]), int(a[4])) if len(a) > 4 else (844, 390); ims = []
    async with G(q='manual&fast&pr=2&q=180', size=(W, H)) as g:
        for k in (a[2] if len(a) > 2 else 'title,intro').split(','):
            if k == 'title': await g.ev('()=>{const g=__g;for(let i=0;i<150;i++)g.tick(1);for(let i=0;i<6;i++){g.updateCamera(1/60);g.step(2);}}')
            elif k == 'titlex': await g.ev('()=>{const g=__g;document.querySelectorAll("#title").forEach(e=>e.style.visibility="hidden");for(let i=0;i<60;i++)g.tick(1);for(let i=0;i<6;i++){g.updateCamera(1/60);g.step(2);}}')
            elif k == 'intro': await g.ev('()=>{const g=__g;document.querySelectorAll("#title").forEach(e=>e.style.visibility="");g.newGame();g.S.introT=5.2;for(let i=0;i<20;i++)g.tick(1);for(let i=0;i<4;i++){g.updateCamera(1/60);g.step(2);}}')
            elif k[0] == 'i' and k[1:].isdigit(): await g.ev('(n)=>{const g=__g;if(g.S.phase!=="intro"||g.S.introT<5){g.newGame();g.S.introT=5.0;}const t=5.15+.98*(n+.35);for(let i=0;i<2000&&g.S.introT<t&&g.S.phase==="intro";i++){g.tick(2);g.updateCamera(1/30);g.updateFaces(1/30);}g.step(1);}', int(k[1:]))
            elif k == 't1': await g.ev('()=>{const g=__g;for(let i=0;i<270;i++){g.tick(2);g.updateCamera(1/30);}g.step(2);}')
            elif k == 'intro2': await g.ev('()=>{const g=__g;document.querySelectorAll("#intro,#letterbox").forEach(e=>e.style.visibility="hidden");for(let i=0;i<59;i++)g.tick(1);for(let i=0;i<4;i++){g.updateCamera(1/60);g.step(2);}}')
            ims.append(await g.shot(q=92)); print(k, await g.ev('[__g.S.phase,__g.S.introT]'))
        print(g.err[:3])
    grid(ims, 1 if len(ims) < 3 else 2, a[1], 90)
asyncio.run(main())
