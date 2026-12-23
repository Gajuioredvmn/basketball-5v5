# 上籃手路：把收球→出手→進籃的球軌跡畫成弧線，疊上幾個關鍵姿勢
# layfilm.py out.jpg 片段代號(lA/lB/lC/lR/lF/lP) 背號,背號… [LAT 起點左右=2.4] [影數=6] [鏡頭 side|front|both] [起點離籃框=5.4]   環境變數 STARTD
from play import *
import numpy as np
REC = r'''([n,tag,LAT,SD])=>{const g=__g,I=g.inp;g.startPractice(false);const p=window.P=g.ctrl;p.sid=n;p.lefty=[0,109,125].includes(n);p.A.hand=p.lefty?0:1;p.jmp=1.05;p.sta=1;const s=g.S.attack[0],lt=p.lefty?-LAT:LAT,st=tag==='lP',rv=tag==='lR'||tag==='lV';const x0=s*(st?11.1:rv?8.4:12.6-SD),z0=st?.7:rv?lt*2.2:lt*1.5;g.setPos(p,x0,z0,0);const yaw=Math.atan2(s*12.6-p.pos.x,-p.pos.z);g.setPos(p,x0,z0,yaw);p.forceMake=true;p.forceLU=tag;
 I.mag=st?0:1;const go=()=>{const dx=s*12.6-p.pos.x,dz=(rv?-Math.sign(lt)*.6:0)-p.pos.z,l=Math.hypot(dx,dz);I.x=dx/l;I.z=dz/l;};go();I.sprintHeld=false;I.b1=I.b1Down=I.b1Up=false;let i=0;const D=()=>Math.hypot(s*12.6-p.pos.x,p.pos.z);
 if(!st){for(;i<200&&D()>(window.STARTD||5.0);i++){go();g.tick(1);}}else for(;i<30;i++)g.tick(1);
 I.b1=true;I.b1Down=true;let k=0;for(;k<90&&!(p.action==='layup'||p.action==='dunk'||p.action==='shoot');k++){go();g.tick(1);if(p.queue||p.appr||p.action)I.b1Down=false;}I.b1Down=false;I.b1=false;const A=p.A.an.act,F=[];let rel=-1,land=-1,made=0;
 for(let t=0;t<190;t++){g.tick(1);if(g.S.phase==='replay')g.S.replay.t=99;F.push({m:p.A.body.sk.data.slice(0,44*16),b:g.ball.pos.toArray(),P:[p.A.body.P[0],p.A.body.P[1],p.A.body.P[2]],jy:p.jy,net:0});if(rel<0&&p.released)rel=t;if(rel>=0&&g.ball.pos.y<2.6&&t>rel+8)break;}
 window.LF={F,rel,s};const off=F.findIndex(f=>f.jy>.02);const R=F[Math.max(0,rel)];return {act:A&&A.name,mir:A&&A.mir,n:F.length,rel,off,air:+(F.filter(f=>f.jy>.02).length/60).toFixed(2),relH:+R.b[1].toFixed(2),relD:+Math.hypot(R.b[0]-s*12.725,R.b[2]).toFixed(2),bodyD:+Math.hypot(R.P[0]-s*12.725,R.P[2]).toFixed(2),apex:+Math.max(...F.slice(Math.max(0,rel)).map(f=>f.b[1])).toFixed(2),hop:+Math.max(...F.map(f=>f.jy)).toFixed(2)};}'''
SHOW = r'''([i,view,W,H,PTS])=>{const g=__g,L=LF,s=L.s,f=i>=0?L.F[i]:null;for(const q of [...g.roster[0],...g.roster[1],...g.refs])if(q.A)q.A.body.group.visible=false;g.ballMesh.visible=false;
 if(f){P.A.body.sk.data.set(f.m);P.A.body.sk.boneTexture.needsUpdate=true;P.A.body.lod(0);P.A.body.group.visible=true;g.ballMesh.visible=true;g.ballMesh.position.set(...f.b);}
 const c=g.camera,r=L.F[Math.max(0,L.rel)],xs=PTS.map(k=>L.F[k].P[0]*s),zs=PTS.map(k=>L.F[k].P[2]);const x0=Math.min(...xs)-.5,mx=s*(x0+13.3)/2,span=Math.max(3.4,13.3-x0);
 if(view==='side'){c.fov=26;c.aspect=W/H;const d=Math.max(span/(2*Math.tan(13*Math.PI/180)*c.aspect),4.4/(2*Math.tan(13*Math.PI/180)))+1;const sg=Math.sign((Math.min(...zs)+Math.max(...zs))/2)||1;c.position.set(mx,2.5,sg*d);c.lookAt(mx,2.05,0);}
 else {c.fov=26;c.aspect=W/H;const mz=(Math.min(...zs,0)+Math.max(...zs,0))/2,sp=Math.max(3.4,Math.max(...zs,0)-Math.min(...zs,0)+1.6),d=Math.max(sp/(2*Math.tan(13*Math.PI/180)*c.aspect),4.4/(2*Math.tan(13*Math.PI/180)))+1;c.position.set(s*(12.7-d),2.5,mz);c.lookAt(s*12.7,2.05,mz);}
 c.updateProjectionMatrix();c.updateMatrixWorld();g.stage.render(c);const V=g.THREE.Vector3;return L.F.map(f=>{const v=new V(...f.b).project(c);return [(v.x*.5+.5)*W,(-v.y*.5+.5)*H];});}'''
async def main():
    from PIL import ImageDraw
    a = sys.argv; out, tag = a[1], a[2]; nums = [int(x) for x in a[3].split(',')]; LAT = float(a[4]) if len(a) > 4 else 2.4; N = int(a[5]) if len(a) > 5 else 6; view = a[6] if len(a) > 6 else 'both'; SD = float(a[7]) if len(a) > 7 else 7.2; W, H = 760, 620; rows = []
    async with G(q='manual&fast&pr=1&botinput', size=(W, H)) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,.ib,#pad,#msg,#score").forEach(e=>e.style.visibility="hidden")')
        if os.environ.get('STARTD'): await g.ev(f'window.STARTD={os.environ["STARTD"]}')
        for n in nums:
            r = await g.ev(REC, [n, tag, LAT, SD]); print(n, r); ims = []
            if r['rel'] < 0: continue
            t0, t1 = max(0, r['off'] - 12), min(r['n'] - 1, r['rel'] + 10); pts = [round(t0 + (t1 - t0) * i / (N - 1)) for i in range(N)]
            await g.ev('()=>{__g.S.paused=true;__g.render(1/60);}')
            for v in (['side', 'front'] if view == 'both' else [view]):
                await g.ev(SHOW, [-1, v, W, H, pts]); bg = np.asarray(await g.shot(q=95)).astype(np.int16); acc = bg.copy(); xy = None
                for i, k in enumerate(pts):
                    xy = await g.ev(SHOW, [k, v, W, H, pts]); im = np.asarray(await g.shot(q=95)).astype(np.int16); m = np.abs(im - bg).max(2) > 26; f = 1 if i == N - 1 or i % 2 == 0 else .72; acc[m] = im[m] * f + (1 - f) * np.array([70, 130, 255])
                o = Image.fromarray(np.clip(acc, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(o); a0 = max(0, r['off'] - 14)
                for k in range(a0, len(xy) - 1): d.line([tuple(xy[k]), tuple(xy[k + 1])], fill=(255, 235, 0) if k < r['rel'] else (0, 255, 160), width=4)
                x, y = xy[r['rel']]; d.ellipse([x - 7, y - 7, x + 7, y + 7], outline=(255, 0, 0), width=3); d.text((8, 6), f"{n} {r['act']} rel {r['relH']}m d{r['relD']} air {r['air']}", fill=(255, 255, 255)); ims.append(o)
            await g.ev('()=>{__g.S.paused=false;}'); w = Image.new('RGB', (W * len(ims), H)); [w.paste(im, (i * W, 0)) for i, im in enumerate(ims)]; rows.append(w)
    O = Image.new('RGB', (rows[0].width, H * len(rows))); [O.paste(r, (0, i * H)) for i, r in enumerate(rows)]; O.thumbnail((1520, 2600)); O.save(out, quality=88)
asyncio.run(main())
