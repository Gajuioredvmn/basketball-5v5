# 頻閃圖：固定機位把同一個人每隔幾格的樣子疊在一張圖上，看腳是不是真的踩在地板同一點、身體有沒有重量
# strobe.py out.jpg 種子 張數 [秒數=1.6] [每秒幾個影=10] [user=0] [鏡頭高=1.3] [最低速度=1.2] [最高速度=9] [mode 篩選]
from play import *
import numpy as np
REC = r'''([count,ticks,user,vmin,vmax,mode,maxT])=>{const g=__g,S=g.S,I=g.inp,N=44*16,out=[];let cur=null;
 for(let t=0;t<maxT&&out.length<count;t++){ if(user&&t%50===0){const a=Math.random()*6.283,on=Math.random()<.8;I.x=on?Math.cos(a):0;I.z=on?Math.sin(a):0;I.mag=on?1:0;I.sprintHeld=Math.random()<.35;}
  g.tick(1);if(S.phase==='intro')S.introT=99;if(S.phase==='replay')S.replay.t=99;if(S.phase==='break'&&user){const b=document.getElementById('brkBtn');b&&b.click();}
  if(S.phase!=='live'){cur=null;continue;}
  if(!cur){if(Math.random()<.02){const p=user?g.ctrl:g.players[Math.floor(Math.random()*10)];if(!mode||(p.action||p.A.mode).startsWith(mode))cur={p,fr:[],d:[],path:[],ball:[]};}continue;}
  const p=cur.p,a=p.A.an,c=g.db.clips[g.db.cid[a.f|0]];cur.fr.push(p.A.body.sk.data.slice(0,N));cur.ball.push([g.ball.pos.x,g.ball.pos.y,g.ball.pos.z,p.A.bl.on?1:0]);cur.path.push([p.A.body.P[0],p.A.body.P[2]]);cur.d.push((p.action||p.A.mode)+':'+(a.act?a.act.name:c.n));
  if(cur.fr.length>=ticks){let L=0;for(let i=1;i<cur.path.length;i++)L+=Math.hypot(cur.path[i][0]-cur.path[i-1][0],cur.path[i][1]-cur.path[i-1][1]);const v=L/ticks*60;if(v>=vmin&&v<=vmax){cur.v=v;out.push(cur);}cur=null;}}
 window.ST=out;return out.map(o=>[o.p.name,+o.v.toFixed(1),[...new Set(o.d)].join(' ')]);}'''
SET = r'''([e,i,h,W,H])=>{const g=__g,E=ST[e],p=E.p,c=g.camera;const xs=E.path.map(q=>q[0]),zs=E.path.map(q=>q[1]);const A=E.path[0],B=E.path[E.path.length-1];let dx=B[0]-A[0],dz=B[1]-A[1],l=Math.hypot(dx,dz)||1;if(l<.6){dx=1;dz=0;l=1;}dx/=l;dz/=l;let nx=-dz,nz=dx;if(nz<0){nx=-nx;nz=-nz;}const mx=(Math.min(...xs)+Math.max(...xs))/2,mz=(Math.min(...zs)+Math.max(...zs))/2;let ext=0;for(const q of E.path)ext=Math.max(ext,Math.abs((q[0]-mx)*dx+(q[1]-mz)*dz));const fov=30,asp=W/H,hw=Math.max(ext+.75,1.5*asp*.62),dist=hw/(Math.tan(fov*Math.PI/360)*asp);
 for(const q of [...g.roster[0],...g.roster[1],...g.refs])if(q.A)q.A.body.group.visible=false;g.ballMesh.visible=false;
 if(i>=0){p.A.body.sk.data.set(E.fr[i]);p.A.body.sk.boneTexture.needsUpdate=true;p.A.body.lod(0);p.A.body.group.visible=true;if(E.ball[i][3]){g.ballMesh.visible=true;g.ballMesh.position.set(E.ball[i][0],E.ball[i][1],E.ball[i][2]);}}
 c.position.set(mx+nx*dist,h,mz+nz*dist);c.fov=fov;c.aspect=asp;c.lookAt(mx,.92,mz);c.updateProjectionMatrix();c.updateMatrixWorld();g.stage.render(c);return 1;}'''
async def main():
    a = sys.argv; G_ = lambda i, d, f=float: f(a[i]) if len(a) > i else d
    out, seed, count, sec, fps, user, h, vmin, vmax = a[1], G_(2, 1, int), G_(3, 4, int), G_(4, 1.6), G_(5, 10), G_(6, 0, int), G_(7, 1.3), G_(8, 1.2), G_(9, 9.); mode = a[10] if len(a) > 10 else ''
    W, H = 1200, 460; ticks = round(sec * 60); n = round(sec * fps)
    async with G(port=8140 + seed % 40, q=('manual&fast&pr=1&botinput' if user else 'auto&manual&fast&pr=1&q=300'), size=(W, H)) as g:
        await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib,#pad,#hud,#msg,#sub,#score,#meter,#brk,#subp,#intro,#letterbox").forEach(e=>e.style.visibility="hidden")')
        await g.ev(f'()=>{{let s={seed}*7919;Math.random=()=>{{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}};}}')
        if user: await g.ev('()=>{__g.newGame();}')
        L = await g.ev(REC, [count, ticks, user, vmin, vmax, mode, 200000]); ims = []
        await g.ev('()=>{__g.S.paused=true;__g.render(1/60);}')
        for e, l in enumerate(L):
            print(e, l); await g.ev(SET, [e, -1, h, W, H]); bg = np.asarray(await g.shot(q=95)).astype(np.int16); acc = bg.copy()
            for i in range(n):
                k = round(i * (ticks - 1) / (n - 1)); await g.ev(SET, [e, k, h, W, H]); im = np.asarray(await g.shot(q=95)).astype(np.int16); m = np.abs(im - bg).max(2) > 26; f = .55 + .45 * (i % 2); acc[m] = (im[m] * f + (1 - f) * np.array([60, 120, 255]) * .9)
            ims.append(Image.fromarray(np.clip(acc, 0, 255).astype(np.uint8)))
        o = Image.new('RGB', (W, H * len(ims)))
        for i, im in enumerate(ims): o.paste(im, (0, i * H))
        o.save(out, quality=88); print(g.err[:2])
asyncio.run(main())
