# 指定人員群組＋動作名稱，抓那一刻近拍（正面、斜側兩個角度）  clipshot.py out.jpg 群組:動作 ...   群組 bench coach ref cheer crew desk players
from play import *
async def main():
    ims = []
    async with G(q='auto&manual&fast&pr=2&norender&q=180&seed=5', size=(330, 330)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,#letterbox,#intro,#tac,#pad").forEach(e=>e.style.visibility="hidden")')
        for a in sys.argv[2:]:
            gr, nm = a.split(':')
            r = await g.ev('''([gr,nm])=>{const g=__g,S=g.S,L=()=>({bench:[...g.roster[0],...g.roster[1]].filter(p=>!p.onCourt&&p.A),coach:g.side.coaches,ref:g.refs,cheer:g.side.dancers,crew:g.crew,desk:g.desk,players:g.players})[gr];for(let i=0;i<30000;i++){g.tick(2);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;for(const p of L()){const an=p.A&&p.A.an,A=an&&(an.act&&an.act.name===nm?an.act:an.ov&&an.ov.name===nm?an.ov:null);if(A&&(A.t==null||A.t>1||an.f-A.c.s>40)){window.Q=p;return [p.num,i];}}}return null}''', [gr, nm]); print(a, r)
            if not r: continue
            for v in (0, .75):
                await g.ev('''(v)=>{const g=__g;g.render(1/60);const c=g.camera,p=Q,P=p.A.body.P;p.A.body.lod(0);const f=p.A.an.root.yaw+v,y=P[10]-.02,R=1.55;for(const o of [...g.roster[0],...g.roster[1],...g.refs,...g.side.coaches])if(o!==p&&o.A){o._v=o.A.body.group.visible;o.A.body.group.visible=false;}c.position.set(P[0]+Math.sin(f)*R,y+.28,P[2]+Math.cos(f)*R);c.fov=44;c.aspect=1;c.updateProjectionMatrix();c.lookAt(P[0],y,P[2]);c.updateMatrixWorld();g.stage.render(c);for(const o of [...g.roster[0],...g.roster[1],...g.refs,...g.side.coaches])if(o!==p&&o.A)o.A.body.group.visible=o._v;}''', v); ims.append(await g.shot(q=90))
        grid(ims, 8, sys.argv[1], 90)
asyncio.run(main())
