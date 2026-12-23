# 指定情境近景：ft（罰球）/timeout（暫停）/inbound（發界外球）/break/intro/title  python3 scene.py out.jpg 情境 [格數] [間隔]
from play import *
async def main():
    out, k = sys.argv[1], sys.argv[2]; n = int(sys.argv[3]) if len(sys.argv) > 3 else 12; dt = int(sys.argv[4]) if len(sys.argv) > 4 else 20; ims = []
    async with G(q='auto&manual&fast&pr=1.6', size=(900, 480)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score,#brk,#subp,#intro,#title,#home,.menu").forEach(e=>e.style.visibility="hidden")')
        r = await g.ev('''([k])=>{const g=__g,S=g.S;const run=n=>{for(let i=0;i<n;i++){g.tick(1);if(k!=='intro'&&S.phase==='intro')S.introT=99;}};if(k==='title'){g.titleScene();return 'title';}if(k==='intro'){return S.phase;}run(900);const until=(f,m=9000)=>{for(let i=0;i<m&&!f();i++){g.tick(1);if(S.phase==='intro')S.introT=99;}};until(()=>S.phase==='live'&&S.fc);if(k==='ft'){const p=g.players.find(q=>q.team===0&&q.role===1);g.startFT(p,2,null);}else if(k==='timeout'){until(()=>S.phase==='live'&&g.ball.state==='held'&&g.ball.holder.team===0);S.showT=0;g.callTimeout(0);S.showT=99;}else if(k==='inbound')until(()=>S.phase==='inbound');else if(k==='break')until(()=>S.phase==='break',60000);return S.phase;}''', [k]); print(r)
        for i in range(n):
            await g.ev('''([k,dt])=>{const g=__g,S=g.S;for(let i=0;i<dt;i++){g.tick(1);if(k==='timeout')S.showT=99;}g.render(1/60);for(const p of [...g.players,...g.roster[0],...g.roster[1],...g.refs,...g.side.coaches,...g.side.dancers])if(p.A)p.A.body.lod(0);const c=g.camera;if(k==='ft'){const s=Math.sign(S.ft?g.S.attack[S.ft.team]:1);c.position.set(s*3.5,2.6,8.4);c.fov=40;c.lookAt(s*10.2,1.2,-.2);}else if(k==='timeout'){c.position.set(-6.4,2.2,-1.6);c.fov=40;c.lookAt(-6.4,1.0,-8.6);}else if(k==='inbound'){const b=g.ball.pos;c.position.set(b.x*.82,2.6,b.z*.4+8.5);c.fov=40;c.lookAt(b.x*.9,1.1,b.z*.8);}else return;c.aspect=900/480;c.updateProjectionMatrix();c.updateMatrixWorld();g.stage.render(c);}''', [k, dt]); ims.append(await g.shot(q=90))
        grid([im.resize((700, 373), Image.LANCZOS) for im in ims], 3, out, 84)
asyncio.run(main())
