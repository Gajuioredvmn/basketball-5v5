# 轉播台畫面：開場聊天逐段拍   crew.py out.jpg [幾張=8] [每張間隔秒=2.5] [場合=intro|timeout|break]
from play import *
async def main():
    A = sys.argv; n = int(A[2]) if len(A) > 2 else 8; gap = float(A[3]) if len(A) > 3 else 2.5; kind = A[4] if len(A) > 4 else 'intro'; ims = []
    async with G(q='manual&fast&pr=1&q=180', size=(int(os.environ.get('W', 760)), int(os.environ.get('H', 351)))) as g:
        await g.ev('''(k)=>{const g=__g;window.__log=[];g.newGame();if(k!=='intro'){for(let i=0;i<30;i++)g.tick(1);g.S.introT=99;for(let i=0;i<900;i++)g.tick(1);if(k==='timeout'){for(let i=0;i<1200&&!(g.S.phase==='live'&&g.ball.state==='held');i++)g.tick(1);g.callTimeout(0);}else{g.S.clock=0.02;for(let i=0;i<400&&g.S.phase!=='break';i++)g.tick(1);}}else for(let i=0;i<270;i++)g.tick(1);}''', kind)
        for i in range(n):
            t = await g.ev('''(s)=>{const g=__g;const n=Math.round(s*30);for(let i=0;i<n;i++){g.tick(2);g.updateCamera(1/30);}g.step(2,1/60);return [g.S.phase,g.S.introT.toFixed(1),!!g.S.boothOn,document.getElementById('sub').textContent]}''', gap); print(i, t); ims.append(await g.shot(q=88))
    grid(ims, 2, A[1], 88)
asyncio.run(main())
