"""撥回快出界的球：連拍，看手真的有沒有碰到球、腳在不在界內。swatfilm.py 輸出.jpg 亂數 幾球"""
from play import *
SET='''()=>{const g=__g,S=g.S,b=g.ball;let gd=0;for(;;){if(gd++>30000)return null;g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}if(S.phase==='over')g.newGame();
 if(window.Z0&&g.players.some(p=>p.swat)){const p=g.players.find(p=>p.swat);window.Z0=0;window.Q=p;window.N0=S.swats||0;return [p.name,+p.pos.x.toFixed(1),+p.pos.z.toFixed(1),+b.pos.y.toFixed(1),+Math.hypot(b.vel.x,b.vel.z).toFixed(1),+p.swat.t.toFixed(2)]}
 if(window.Z0){if(S.gameT-window.Z0>1.6||S.phase!=='live')window.Z0=0;continue}
 if(!(S.phase==='live'&&S.fc&&b.state==='held'&&b.holder&&!b.holder.action&&b.holder.holdT>.4))continue;const h=b.holder,q=g.teams[h.team].filter(q=>q!==h&&!q.action&&Math.abs(q.pos.z)>g.HZ-3.4&&Math.abs(q.pos.x)<g.HX-1)[0];if(!q)continue;const s=Math.sign(q.pos.z),dx=(Math.random()<.5?-1:1)*(.3+.5*Math.random());
 h.noGrabT=.5;b.state='loose';b.holder=null;b.shot=null;b.pass=null;b.missed=false;b.lastTeam=h.team;b.pos.set(q.pos.x+dx,1+.5*Math.random(),q.pos.z-s*1.7);b.vel.set(0,1+Math.random(),s*(6+3*Math.random()));window.Z0=S.gameT}}'''
FR='''([i,st])=>{const g=__g;if(st)g.tick(st,1/60);g.render(1/60);const c=g.camera,p=Q,P=p.A.body.P,b=g.ball.pos;if(p.A.body.dense)p.A.body.lod(0);if(i===0)window.VA=Math.atan2(-p.pos.x,-p.pos.z)+.9;c.position.set(P[0]+Math.sin(VA)*3.6,1.7,P[2]+Math.cos(VA)*3.6);c.fov=46;c.aspect=300/380;c.updateProjectionMatrix();c.lookAt(P[0],1.0,P[2]);c.updateMatrixWorld();const near=[];for(const o of [...g.players,...g.refs]){if(o===p||!o.A)continue;const d=Math.hypot(o.pos.x-c.position.x,o.pos.z-c.position.z);if(d<1.7){o.A.body.group.visible=false;near.push(o)}}p.A.body.group.visible=true;p.A.body.group.traverse(o=>{o.frustumCulled=false;if(o.isMesh)o.visible=o.userData.lodHide?o.visible:o.visible});g.stage.render(c);for(const o of near)o.A.body.group.visible=true;return [(g.S.swats||0)-N0,g.ball.holder?g.ball.holder.name:g.ball.state,p.swat?+p.swat.t.toFixed(2):null,g.S.phase]}'''
async def main():
    a=sys.argv; ims=[]; n=int(a[3])
    async with G(q='auto&manual&fast&pr=1.4&norender&q=600&seed='+a[2],size=(300,380)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,#letterbox,#intro,#tac,#pad").forEach(e=>e.style.visibility="hidden")')
        for k in range(n):
            await g.ev('window.__g.CLOTH.full=false'); print(await g.ev(SET),flush=True); await g.ev('window.__g.CLOTH.full=true'); L=[]
            for i in range(9): L.append(await g.ev(FR,[i,3 if i else 0])); ims.append((await g.shot(q=88)).resize((240,304),Image.LANCZOS))
            print(L,flush=True); grid(ims,9,a[1],88)
        grid(ims,9,a[1],88); print(g.err)
asyncio.run(main())
