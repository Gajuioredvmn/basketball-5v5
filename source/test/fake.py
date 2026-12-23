# 投籃假動作：使用者點一下投籃鍵  fake.py out.jpg [秒/格] [格數] [試幾次]
from play import *
SETUP = '''([d,dr])=>{const g=__g,S=g.S;g.newGame();S.introT=99;for(let i=0;i<900&&S.phase!=="live";i++){g.tick(1);if(S.phase==="intro")S.introT=99;}for(let i=0;i<600&&!(S.phase==="live"&&g.ball.holder&&g.ball.holder.team===0);i++)g.tick(1);const p=g.teams[0][1],q=g.teams[1][1];g.ctrl=p;for(const r of g.players){r.action=null;if(r.A.an.act)r.A.an.endAct();r.slowT=0;r.contestT=-1;r.bitFake=0;}
 const s=S.attack[0];g.setPos(p,s*(14.325-7.6),1.2,s>0?Math.PI/2:-Math.PI/2);g.setPos(q,s*(14.325-7.6+d),1.2,s>0?-Math.PI/2:Math.PI/2);let k=0;for(const r of g.players)if(r!==p&&r!==q){k++;g.setPos(r,s*(14.325-3-k*.9),(k%2?1:-1)*(3+k*.45),0);}for(const r of g.players){r.fallen=false;}g.ball.state="held";g.ball.holder=p;p.A.take(p.pos.x+s*.3,1.1,p.pos.z,"hold");p.drib=false;p.usedDrib=false;p.fakes=0;p.fakeT=-9;S.shotClock=20;S.phase="live";S.poss=0;S.fc=true;window.P=p;window.Q=q;g.CAM.cut=true;for(let i=0;i<18;i++)g.tick(1);}'''
async def main():
    a = sys.argv; dt = float(a[2]) if len(a) > 2 else .1; n = int(a[3]) if len(a) > 3 else 12; K = int(a[4]) if len(a) > 4 else 24
    async with G(q='manual&fast&pr=1.5&q=300', size=(844, 390)) as g:
        await g.ev('document.querySelectorAll("#hud,.btns,#joy,#pad").forEach(e=>e.style.visibility="hidden")')
        r = await g.ev('([K,SET])=>{const set=eval(SET),g=__g,I=g.inp;let bit=0,fk=0,sh=0;for(let k=0;k<K;k++){set([1.4,0]);I.b1Down=true;I.b1=true;g.tick(1);I.b1Down=false;for(let i=0;i<5;i++)g.tick(1);I.b1Up=true;I.b1=false;g.tick(1);I.b1Up=false;if(P.action==="fake")fk++;for(let i=0;i<50;i++){g.tick(1);if(Q.action==="block"){bit++;break;}}if(g.ball.state==="shot")sh++;}return {fk,bit,sh,K};}', [K, SETUP]); print(r)
        for tr in range(12):   # 找一次被騙到的來拍
            ok = await g.ev('([SET])=>{const set=eval(SET),g=__g,I=g.inp;const st=Math.random;set([1.4,0]);window.HOLD=[0];I.b1Down=true;I.b1=true;g.tick(1);I.b1Down=false;for(let i=0;i<5;i++)g.tick(1);I.b1Up=true;I.b1=false;g.tick(1);I.b1Up=false;return Q.bitFake;}', [SETUP])
            if ok: break
        ims = []; 
        for i in range(n):
            await g.ev(f'__g.tick({int(dt*60)});__g.CAM.cut=true;__g.render({dt})'); await g.ev('''()=>{const g=__g,c=g.camera,q=P.A.body.P;const s=g.S.attack[0];c.position.set(q[0]+s*.7,1.55,q[2]+4.4);c.fov=34;c.aspect=844/390;c.updateProjectionMatrix();c.lookAt(q[0]+s*.7,1.15,q[2]);c.updateMatrixWorld();g.stage.render(c);}'''); im = await g.shot(q=92); ims.append(im.crop((262, 0, 582, 390)))
        print(g.err[:2]); grid(ims, min(8, n), a[1], 90)
asyncio.run(main())
