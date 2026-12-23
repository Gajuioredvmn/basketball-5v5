# 暫停畫面：python3 tosc.py out.jpg [near]
from play import *
async def main():
    out = sys.argv[1]; near = len(sys.argv) > 2; ims = []
    async with G(q='manual&fast&pr=1.2&botinput', size=(844, 390)) as g:
        await g.ev('''()=>{const g=__g;g.S.qlen=300;g.newGame();g.S.introT=99;let k=0;while(k++<4000&&!(g.S.phase==="live"&&g.ball.holder&&g.ball.holder.team===0&&g.S.fc))g.tick(1);document.querySelectorAll(".btns,#joy,#pad").forEach(e=>e.style.visibility="hidden");g.callTimeout(0);window.__PQ=[];const q=g.CA.q,q0=q.push;q.push=function(L){window.__PQ.push([g.S.phase,g.S.showT,L.list.join(),(new Error()).stack.split(String.fromCharCode(10)).slice(2,8).map(s=>s.trim().replace(/http.*game.js/,'').slice(0,46)).join(' < ')]);return q0.call(this,L)};}''')
        for k in range(12):
            await g.ev('(near)=>{const g=__g;for(let i=0;i<27;i++)g.tick(1);g.render(1/60);if(near){const c=g.camera;c.position.set(-6.4,2.2,-3.2);c.fov=46;c.aspect=844/390;c.updateProjectionMatrix();c.lookAt(-6.4,1.0,-8.6);c.updateMatrixWorld();g.stage.render(c);}}', near); ims.append(await g.shot(q=88)); print(await g.ev('[__g.S.phase,__g.S.showT.toFixed(1),__g.teams[0].map(p=>p.vel.length().toFixed(1)).join()]'))
        print(await g.ev('window.__log.slice(-9)')); print(await g.ev('window.__PQ||[]'))
        grid(ims, 4, out, 85)
asyncio.run(main())
