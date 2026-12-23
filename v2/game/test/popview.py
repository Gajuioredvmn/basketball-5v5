# 突跳近看（同一局偵測到就把前後幾格重畫出來）：popview.py out.jpg [秒數=200] [門檻=42] [種子=22] [篩選（動作:片段 的正規式）] [最多幾段=6]   環境變數 B 哪些骨頭(arm|leg|all) CAM R FOV N EVERY
from play import *
from PIL import ImageDraw
SET = r'''([seed])=>{const g=__g;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};window.H=[];window.PV=new Map();window.seen={};document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,.ib,#pad,#msg,#score,#ui").forEach(e=>e.style.visibility="hidden");}'''
FIND = r'''([ticks,TH,re,BS,HALF])=>{const g=__g,S=g.S,R=re?new RegExp(re):null,D2=180/Math.PI,K=BS==='leg'?[14,15,18,19]:BS==='all'?[7,8,11,12,14,15,18,19]:[7,8,11,12];let ev=window.pend||null;
 for(let i=0;i<ticks;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(!['live','inbound','dead','ft'].includes(S.phase)){H.length=0;PV.clear();ev=null;continue;}
  const F={t:S.gameT,b:g.ball.pos.toArray(),m:new Map(),st:new Map()};for(const p of g.players){F.m.set(p,p.A.body.sk.data.slice(0,16*44));const an=p.A.an,k=g.db.clips[g.db.cid[an.f|0]];F.st.set(p,S.gameT.toFixed(2)+' '+(p.action||p.A.mode)+':'+(an.act?an.act.name:k.n)+' '+(an.f-k.s).toFixed(0)+' '+p.A.bl.m+(an.ov?'+'+an.ov.c.n:''));}H.push(F);if(H.length>2*HALF+1)H.shift();
  for(const p of g.players){const D=p.A.body.D,h=PV.get(p);let m=0,mb=0;if(h)for(const k of K){const d=Math.abs(D[k*4]*h[k*4]+D[k*4+1]*h[k*4+1]+D[k*4+2]*h[k*4+2]+D[k*4+3]*h[k*4+3]),a=2*Math.acos(Math.min(1,d))*D2;if(a>m){m=a;mb=k;}}PV.set(p,D.slice(0,176));
   const an=p.A.an,key=(p.action||p.A.mode)+':'+(an.act?an.act.name:'')+(an.ov?'+'+an.ov.c.n:'');if(!ev&&m>TH&&(!R||R.test(key))&&(seen[key]||0)<1){seen[key]=(seen[key]||0)+1;ev={p,left:HALF,m:Math.round(m),mb,key};}}
  if(ev&&--ev.left<0){window.EV=ev;window.pend=null;window.SHOW=H.slice();return [ev.p.name,ev.key,ev.m,ev.mb,+S.gameT.toFixed(2)];}}window.pend=ev;return null;}'''
SHOW_ = r'''([i,CAM,R,FOV,UP,HIDE])=>{const g=__g,p=EV.p,F=SHOW[i],mid=SHOW[SHOW.length>>1],c=g.camera;for(const q of g.players){q.A.body.group.visible=!HIDE||q===p;q.A.body.sk.data.set(F.m.get(q));q.A.body.sk.boneTexture.needsUpdate=true;}p.A.body.lod(0);g.ballMesh.position.fromArray(F.b);g.ballMesh.visible=true;
 const P=p.A.body.P,y=p.A.an.root.yaw+(CAM==='front'?0:CAM==='side'?1.57:CAM==='back'?3.14:.8),cx=P[0],cy=P[1]+UP,cz=P[2];c.position.set(cx+Math.sin(y)*R,cy+.25,cz+Math.cos(y)*R);c.lookAt(cx,cy,cz);c.fov=FOV;c.aspect=innerWidth/innerHeight;c.updateProjectionMatrix();c.updateMatrixWorld();g.stage.render(c);return F.st.get(p);}'''
REST = r'''()=>{const g=__g;for(const q of g.players)q.A.body.group.visible=true;}'''
async def main():
    a = sys.argv; out, sec, th, sd, re_, mx = a[1], int(a[2]) if len(a) > 2 else 200, float(a[3]) if len(a) > 3 else 42, int(a[4]) if len(a) > 4 else 22, a[5] if len(a) > 5 else '', int(a[6]) if len(a) > 6 else 6; HALF = int(os.environ.get('HALF', '6')); EV = int(os.environ.get('EVERY', '1')); ims = []; n = 0
    os.environ.get('HIDE') and None
    async with G(port=8262, q='auto&manual&fast&pr=1&norender&q=300', size=(300, 380)) as g:
        await g.ev(SET, [sd])
        for k in range(sec):
            r = await g.ev(FIND, [60, th, re_, os.environ.get('B', 'arm'), HALF])
            if not r: continue
            print(r)
            for i in range(0, 2 * HALF + 1, EV):
                s = await g.ev(SHOW_, [i, os.environ.get('CAM', 'quarter'), float(os.environ.get('R', '3.4')), float(os.environ.get('FOV', '36')), float(os.environ.get('UP', '.3')), bool(os.environ.get('HIDE'))]); im = await g.shot(q=92); ImageDraw.Draw(im).text((4, 4), s, fill=(255, 255, 0)); ims.append(im)
            await g.ev(REST); n += 1
            if n >= mx: break
        print(g.err[:3]); grid(ims, len(range(0, 2 * HALF + 1, EV)), out, 86)
asyncio.run(main())
