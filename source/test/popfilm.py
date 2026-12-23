# 突跳近看：重跑 pop.py 同一局到某一刻，跟拍那個人   popfilm.py out.jpg 種子 名字:秒[,名字:秒…]   環境變數 N 張數 DT 間隔 PRE 提前幾格 CAM=front|side|quarter R FOV
from play import *
from PIL import ImageDraw
RUN = r'''([seed,first,name,t0])=>{const g=__g,S=g.S;if(first){let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
 for(let i=0;i<200000&&S.gameT<t0-1e-4;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;}window.P=g.players.find(p=>p.name===name);return [S.gameT,S.phase];}'''
STEP = r'''([DT,CAM,R,FOV])=>{const g=__g,S=g.S;for(let i=0;i<DT;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;}for(const o of g.players)o.A.body.group.visible=true;g.stageStep&&g.stageStep(1/60);const c=g.camera,q=P.A.body.P,y=P.A.an.root.yaw+(CAM==='front'?0:CAM==='side'?1.57:CAM==='back'?3.14:.8),cx=q[0],cy=q[1]+.35,cz=q[2];P.A.body.lod(0);
 for(const o of g.players)if(o!==P&&window.HIDE)o.A.body.group.visible=false;c.position.set(cx+Math.sin(y)*R,cy+.25,cz+Math.cos(y)*R);c.lookAt(cx,cy,cz);c.fov=FOV;c.aspect=innerWidth/innerHeight;c.updateProjectionMatrix();c.updateMatrixWorld();g.stage.render(c);const an=P.A.an,k=g.db.clips[g.db.cid[an.f|0]];return S.gameT.toFixed(2)+' '+(P.action||P.A.mode)+':'+(an.act?an.act.name:k.n)+' '+(an.f-k.s).toFixed(0)+' '+P.A.bl.m+(an.ov?'+'+an.ov.c.n:'');}'''
async def main():
    out, sd, L = sys.argv[1], int(sys.argv[2]), [x.split(':') for x in sys.argv[3].split(',')]; N, DT, PRE = int(os.environ.get('N', '10')), int(os.environ.get('DT', '1')), int(os.environ.get('PRE', '3')); ims = []
    async with G(port=8261, q='auto&manual&fast&pr=1&norender&q=300', size=(300, 380)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,.ib,#pad,#msg,#score,#ui").forEach(e=>e.style.visibility="hidden")')
        for i, (n, t) in enumerate(L):
            print(await g.ev(RUN, [sd, i == 0, n, float(t) - PRE / 60]))
            for k in range(N):
                s = await g.ev(STEP, [DT, os.environ.get('CAM', 'quarter'), float(os.environ.get('R', '3.6')), float(os.environ.get('FOV', '36'))]); im = await g.shot(q=92); ImageDraw.Draw(im).text((4, 4), s, fill=(255, 255, 0)); ims.append(im)
        print(g.err[:3]); grid(ims, N, out, 86)
asyncio.run(main())
