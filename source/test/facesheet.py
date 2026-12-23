# 表情總表：每種表情近照   facesheet.py out.jpg [人物model=p1] [表情清單或 all] [每列=8] [距離=.62] [角度=0] [fov=24]
from play import *
JS = r'''([m,name,d,ang,fov,bl,uy])=>{const g=__g,all=[...g.roster[0],...g.roster[1],...g.staff].filter(p=>p.A),p=all.find(q=>q.model===m);window.PP=p;const A=p.A,b=A.body,P=b.P,h=15;for(const q of all)if(q.face)q.face.on=q.face.on;const F=p.face;F.base=name;F.amt=1;F.ev=null;F.v.fill(0);F.on=false;F.bk=99;F.bt=9;F.st=99;F.sx=F.sy=0;F.t=3;b.group.visible=true;b.lod(0);
 const D=b.D,o=5*4,R=[0,0,0];const qr=(x,y,z)=>{const qx=D[o],qy=D[o+1],qz=D[o+2],qw=D[o+3],tx=2*(qy*z-qz*y),ty=2*(qz*x-qx*z),tz=2*(qx*y-qy*x);return [x+qw*tx+qy*tz-qz*ty,y+qw*ty+qz*tx-qx*tz,z+qw*tz+qx*ty-qy*tx]};const f=qr(Math.sin(ang),0,Math.cos(ang)),u=qr(0,1,0);const c=[P[h]+u[0]*uy+qr(0,0,.03)[0],P[h+1]+u[1]*uy+qr(0,0,.03)[1],P[h+2]+u[2]*uy+qr(0,0,.03)[2]];const cam=g.camera;cam.position.set(c[0]+f[0]*d,c[1]+f[1]*d,c[2]+f[2]*d);cam.up.set(u[0],u[1],u[2]);cam.near=.05;cam.fov=fov;cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();cam.lookAt(...c);cam.updateMatrixWorld();F.update(.016,b,null,true);if(bl!=null){F.E[0].x=F.E[0].y=bl;}g.stage.render(cam);cam.up.set(0,1,0);cam.near=.3;return F.E.map(v=>[v.x,v.y,v.z,v.w].map(x=>+x.toFixed(2)));}'''
async def main():
    a = sys.argv; out = a[1]; m = a[2] if len(a) > 2 else 'p1'; W = int(a[4]) if len(a) > 4 else 8; d = float(a[5]) if len(a) > 5 else .62; ang = float(a[6]) if len(a) > 6 else 0; fov = float(a[7]) if len(a) > 7 else 24
    from PIL import ImageDraw, ImageFont
    async with G(q='manual&fast&pr=1&q=180', size=(300, 340)) as g:
        for i in range(120):
            if await g.ev('!!window.__loaded'): break
            await asyncio.sleep(.4)
        await g.ev('()=>{const g=__g;g.newGame();g.S.introT=99;for(let i=0;i<40;i++)g.tick(1);g.render();document.querySelectorAll("body>*:not(canvas)").forEach(e=>{if(!e.querySelector("canvas"))e.style.visibility="hidden"});}')
        names = await g.ev('Object.keys(__g.EX)'); L = names if len(a) < 4 or a[3] == 'all' else a[3].split(','); ims = []; print(len(names))
        for n in L:
            for mm in m.split(','):
                e = await g.ev(JS, [mm, n, d, ang, fov, None, float(a[8]) if len(a) > 8 else .085]); im = await g.shot(q=92); dr = ImageDraw.Draw(im); dr.text((6, 4), f'{mm} {n}', fill=(255, 255, 0)); ims.append(im)
        print(g.err[:3]); grid(ims, W, out, 90)
asyncio.run(main())
