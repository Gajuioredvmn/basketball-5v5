# 玩家運球的連續畫面：dribfilm.py out.jpg [種子=5] [模式 cont|skip|late|leg|move] [開始秒=2] [張數=36] [每幾格一張=2] [sprint 比例=.5]   環境變數 SIDE=1 鏡頭在人的側面（預設轉播方向）、MAXEV 最多幾段
from play import *
from PIL import ImageDraw
SET = r'''([seed,spr])=>{const g=__g,S=g.S,I=g.inp;let s=seed*7919+1;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};Math.random=R;document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,.ib,#pad,#msg,#score,#ui,#chud").forEach(e=>e.style.visibility="hidden");
 const W=window;W.DS={n:0,mag:0,tgt:[6,0],mvT:0,i:0,spr,R};
 W.dstep=()=>{const p=g.ctrl,D=W.DS,db=g.db;if(D.n--<=0||Math.hypot(D.tgt[0]-p.pos.x,D.tgt[1]-p.pos.z)<.8){D.n=20+R()*110|0;const r=R();if(r<.14)D.mag=0;else{D.mag=r<.14+spr*.86?1:.75;D.tgt=[1.5+R()*10,(R()*2-1)*6.2];}I.sprintHeld=D.mag===1;}
  const dx=D.tgt[0]-p.pos.x,dz=D.tgt[1]-p.pos.z,d=Math.hypot(dx,dz)||1;I.x=dx/d;I.z=dz/d;I.mag=D.mag;D.mvT-=1/60;if(D.mvT<0&&R()<.006&&g.ball.holder===p&&!p.action){I.b4Down=true;D.mvT=1.2;}g.tick(1);D.i++;
  const A=p.A,an=A.an,bl=A.bl,fi=Math.max(0,Math.min(db.N-1,Math.round(an.f))),c=db.clips[db.cid[fi]];let st=db.bs[fi];if(st<3&&st&&an.mir)st=3-st;const dr=g.ball.holder===p&&bl.m==='drib';
  let lg=1e9;const P=A.body.P,J=k=>[P[k*3],P[k*3+1],P[k*3+2]],seg=(a,b,x,y,z)=>{const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],l=ax*ax+ay*ay+az*az||1e-9,t=Math.max(0,Math.min(1,((x-a[0])*ax+(y-a[1])*ay+(z-a[2])*az)/l));return Math.hypot(x-a[0]-ax*t,y-a[1]-ay*t,z-a[2]-az*t);};for(const q of [[15,16],[16,17],[19,20],[20,21]])lg=Math.min(lg,seg(J(q[0]),J(q[1]),bl.x,bl.y,bl.z)-.055);
  return {t:+(D.i/60).toFixed(2),dr,skip:dr&&st===3&&!bl.fly,late:dr&&st>0&&st<3&&bl.fly&&bl.T>.03,leg:dr&&lg<.135,move:p.action==='move',lab:(p.action||'-')+' '+c.n+' '+(an.f-c.s).toFixed(0)+' s'+st+(bl.fly?(bl.up?'↑':'↓'):'手'+bl.h)+' T'+(bl.T||0).toFixed(2)+(an.mir?' m':'')};};
 W.dshot=(side)=>{const p=g.ctrl,c=g.camera;g.step(0);const f=p.facing,x=p.pos.x,z=p.pos.z;if(side==1)c.position.set(x+Math.cos(f)*4.4,1.25,z-Math.sin(f)*4.4);else if(side==2)c.position.set(x+Math.sin(f)*4.4,1.25,z+Math.cos(f)*4.4);else c.position.set(x,1.5,z+4.6);c.fov=24;c.aspect=innerWidth/innerHeight;c.updateProjectionMatrix();c.lookAt(x,.82,z);c.updateMatrixWorld();g.stage.render(c);};}'''
async def main():
    a = sys.argv; out = a[1]; seed = int(a[2]) if len(a) > 2 else 5; mode = a[3] if len(a) > 3 else 'cont'; t0 = float(a[4]) if len(a) > 4 else 2; N = int(a[5]) if len(a) > 5 else 36; ev = int(a[6]) if len(a) > 6 else 2; spr = float(a[7]) if len(a) > 7 else .5; side = int(os.environ.get('SIDE', 0)); mx = int(os.environ.get('MAXEV', 4)); ims = []
    async with G(port=8311, q='manual&fast&pr=1&botinput', size=(300, 330)) as g:
        await g.ev('__g.startPractice(false)'); await g.ev('__g.tick(30)'); await g.ev(SET, [seed, spr])
        async def grab(lab, mark=False):
            await g.ev('(s)=>dshot(s)', side); im = await g.shot(q=88); d = ImageDraw.Draw(im); d.rectangle([0, 0, 300, 13], fill=(255, 255, 255)); d.text((3, 1), lab, fill=(200, 0, 0) if mark else (0, 0, 0)); ims.append(im)
        if mode == 'cont':
            await g.ev('(n)=>{for(let i=0;i<n;i++)dstep();}', int(t0 * 60))
            for i in range(N):
                r = None
                for _ in range(ev): r = await g.ev('dstep()')
                await grab(f"{r['t']} {r['lab']}", r['skip'] or r['late'] or r['leg'])
        else:
            await g.ev('(n)=>{for(let i=0;i<n;i++)dstep();}', int(t0 * 60)); k = 0
            while k < mx:
                r = await g.ev('''([m,max])=>{let pre=null;for(let i=0;i<max;i++){const r=dstep();if(r[m]&&pre&&!pre[m])return r;pre=r;}return null;}''', [mode, 60 * 120])
                if not r: break
                await grab(f"{r['t']} {r['lab']}", True)
                for i in range(N - 1):
                    for _ in range(ev): r = await g.ev('dstep()')
                    await grab(f"{r['t']} {r['lab']}", r[mode])
                k += 1
    grid(ims, N if mode != 'cont' else 12, out, 86); print(len(ims), 'frames')
asyncio.run(main())
