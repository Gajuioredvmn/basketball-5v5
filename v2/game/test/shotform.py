# 投籃姿勢連續畫面（側面＋正面），對照真人教學：shotform.py out.jpg [u=6 離框距離] [v=0] [張數=12] [間隔格=3] [招牌代號＝背號（高雄隊＋100），例 11、23、133] [視角 s,f]
import os; from play import *
import base64
async def main():
    a = sys.argv; out = a[1]; u = float(a[2]) if len(a) > 2 else 6; v = float(a[3]) if len(a) > 3 else 0; n = int(a[4]) if len(a) > 4 else 12; dt = int(a[5]) if len(a) > 5 else 3; who = int(a[6]) if len(a) > 6 else -1; views = (a[7] if len(a) > 7 else 's,f').split(',')
    async with G(port=8454, q='manual&fast&pr=1&botinput&noblur', size=(460, 460)) as g:
        await g.ev('__g.startPractice(false)'); await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score").forEach(e=>e.style.visibility="hidden")')
        print(await g.ev('''([u,v,who])=>{const g=__g;const p=g.ctrl,I=g.inp;if(who>=0)p.sid=who;window.P=p;const tx=12.725-u;p.facing=Math.atan2(u,-v);g.setPos(p,tx,v,p.facing);g.ball.state='held';g.ball.holder=p;p.A.take(p.pos.x+.2,1.1,p.pos.z,'hold');p.drib=false;p.usedDrib=false;I.mag=0;for(let i=0;i<60;i++)g.tick(1);I.b1=true;I.b1Down=true;let k=0;for(;k<40&&!p.sh;k++)g.tick(1);return [p.name,p.model,p.num,k,p.A.an.act&&p.A.an.act.name,p.sh&&+p.sh.T.toFixed(2),p.lefty?'L':'R']}''', [u, v, who])); ims = []; L = []
        for i in range(n):
            r = await g.ev('''([dt,views])=>{const g=__g,p=P,T=g.THREE;for(let i=0;i<dt;i++){if(p.sh&&p.sh.up==null&&p.sh.t>=p.sh.T&&g.inp.b1){g.inp.b1=false;g.inp.b1Up=true;}g.tick(1);}g.render(dt/60);const c=g.camera.clone(),q=p.A.body.P,f=p.facing,fx=Math.sin(f),fz=Math.cos(f),out=[];c.fov=30;c.aspect=1;c.updateProjectionMatrix();
              for(const v of views){const K=DIST/4.3,d=v==='s'?[fz*4.3*K,0,-fx*4.3*K]:v==='r'?[-fz*4.3*K,0,fx*4.3*K]:v==='q'?[fx*2.6*K-fz*3.4*K,0,fz*2.6*K+fx*3.4*K]:v==='f'?[fx*4.3*K,0,fz*4.3*K]:v==='b'?[-fx*4.3*K,0,-fz*4.3*K]:[fx*3*K+fz*3*K,0,fz*3*K-fx*3*K];c.position.set(p.pos.x+d[0],LY+.1,p.pos.z+d[2]);c.up.set(0,1,0);c.lookAt(p.pos.x,LY,p.pos.z);c.updateMatrixWorld();g.stage.render(c);out.push(g.renderer.domElement.toDataURL('image/jpeg',.9));}
              return [out,[p.action,p.A.an.act?p.A.an.act.name+':'+(p.A.an.f-p.A.an.act.c.s).toFixed(0):'-',p.released?1:0,+p.jy.toFixed(2),g.ball.state]];}'''.replace('DIST', os.environ.get('DIST', '4.3')).replace('LY', os.environ.get('LY', '1.45')), [dt, views])
            for d in r[0]: ims.append(Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB'))
            L.append(r[1])
        print(L)
    k = len(views); rows = [ims[j::k] for j in range(k)]; cols = int(os.environ.get('COLS', n)); sheet = []
    for r_ in rows: sheet += r_
    grid(sheet, cols, out, 88)
asyncio.run(main())
