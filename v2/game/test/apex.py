# 各位置投籃時球是否留在畫面內（轉播鏡頭，投影計算，不看圖）；最後一個位置出圖
from play import *
async def main():
    ims = []
    async with G(q='manual&fast&pr=1&botinput', size=(844, 390)) as g:
        await g.ev('__g.startPractice(false)')
        for mode in ('practice', 'live'):
            for u, v in ((7.8, 1.5), (1.5, 6.9), (1.5, -6.9), (5, 5.5), (9.5, 0), (4.6, 0), (6, -5)):
                r = await g.ev('''([u,v,mode])=>{const g=__g,p=g.ctrl;window.P=p;p.sh=null;if(p.A.an.act)p.A.an.endAct();p.action=null;g.S.pr.ret=null;g.setPos(p,12.725-u,v,Math.atan2(u,-v));g.ball.state="held";g.ball.holder=p;p.A.take(p.pos.x,1.1,p.pos.z,"hold");p.drib=false;p.usedDrib=false;g.inp.mag=0;for(let i=0;i<70;i++)g.tick(1);g.CAM.cut=true;for(let i=0;i<30;i++)g.render(1/60);g.inp.b1=true;g.inp.b1Down=true;for(let i=0;i<30&&!p.sh;i++)g.tick(1);let mx=-9,mn=9,ft=9,rim=9,pv=null,jump=0;for(let i=0;i<220;i++){if(p.sh&&p.sh.up==null&&p.sh.t>=p.sh.T){g.inp.b1=false;g.inp.b1Up=true;}g.tick(1);if(mode==='live'){g.S.phase='live';g.S.fc=true;g.S.poss=0;}g.updateCamera(1/60);g.camera.updateMatrixWorld();if(mode==='live')g.S.phase='practice';const c=g.camera,b=g.ball.pos.clone().project(c);if(g.ball.state==='shot'){mx=Math.max(mx,b.y);}const q=p.pos.clone().project(c);if(g.ball.state==='shot')ft=Math.min(ft,q.y);if(pv)jump=Math.max(jump,Math.abs(c.position.y-pv[0])+Math.abs(c.fov-pv[1])*.1);pv=[c.position.y,c.fov];}return [mx,ft,jump].map(x=>+x.toFixed(2))}''', [u, v, mode]); print(mode, u, v, 'ball top', r[0], 'feet', r[1], 'cam step', r[2])
asyncio.run(main())
