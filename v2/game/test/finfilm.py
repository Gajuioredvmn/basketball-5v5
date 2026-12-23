# 終結動作連續畫面（跟拍）：finfilm.py out.jpg 片段代號[,代號…] 背號[,背號…] [按下的距離=4.3] [加速=1] [左右=.8]   環境變數 N 張數 DT 間隔 CAM=tv|side|quarter|front FOV R 距離 PRE 起跳前幾格
from play import *
import os
GO = r'''([sid,tag,PD,SP,LAT])=>{const g=__g,I=g.inp;g.startPractice(false);const p=window.P=g.ctrl;p.sid=sid;p.lefty=[0,109,125].includes(sid);p.A.hand=p.lefty?0:1;p.sta=1;if(window.NODK!=null)p.canDunk=!window.NODK;const s=g.S.attack[0],bx=window.BX=s*12.725,rv=/^lR/.test(tag),lt=p.lefty?-LAT:LAT;p.forceMake=true;if(tag&&tag!=='-')p[/^d/.test(tag)?'forceDK':'forceLU']=tag;
 const D=()=>Math.hypot(bx-p.pos.x,p.pos.z),x0=rv?bx-s*3.6:bx-s*10,z0=rv?lt*7.5:lt*2;g.setPos(p,x0,z0,0);g.setPos(p,x0,z0,Math.atan2(bx-p.pos.x,-p.pos.z));I.mag=1;I.sprintHeld=!!SP;I.b1=I.b1Down=I.b1Up=false;let i=0;
 const go=()=>{const past=D()<PD+.05,tx=rv?bx-s*.5:past?bx:bx-s*PD,tz=rv?-Math.sign(lt)*.6:past?0:lt,dx=tx-p.pos.x,dz=tz-p.pos.z,l=Math.hypot(dx,dz)||1;I.x=dx/l;I.z=dz/l;};
 for(;i<400&&D()>PD;i++){go();g.tick(1);}I.b1=true;I.b1Down=true;let k=0;for(;k<120&&!['layup','dunk','shoot'].includes(p.action);k++){go();g.tick(1);if(p.queue||p.appr||p.action)I.b1Down=false;}I.b1Down=false;I.b1=false;const A=p.A.an.act;return [p.action,A&&A.name,A&&A.mir,+D().toFixed(2),i,k];}'''
CAMJ = r'''([DT,CAM,R,FOV,first])=>{const g=__g;for(let i=0;i<(first?0:DT);i++){g.tick(1);if(g.S.phase==='replay')g.S.replay.t=99;g.stageStep(1/60);}g.updateFaces(1/60);g.render(1/60);const c=g.camera,q=P.A.body.P,s=Math.sign(BX);P.A.body.lod(0);if(window.HIDE)for(const o of g.players)if(o!==P)o.A.body.group.visible=false;
 if(CAM!=='tv'){const cx=q[0],cy=Math.max(1.35,q[1]+.35),cz=q[2];if(CAM==='side'){c.position.set(cx,cy+.15,cz+R);c.lookAt(cx,cy,cz);}else if(CAM==='side2'){c.position.set(cx,cy+.15,cz-R);c.lookAt(cx,cy,cz);}else if(CAM==='quarter'){c.position.set(cx-s*R*.62,cy+.3,cz+R*.8);c.lookAt(cx,cy,cz);}else if(CAM==='front'){c.position.set(cx+s*R,cy+.3,cz+.4);c.lookAt(cx,cy,cz);}else if(CAM==='rim'){c.position.set(BX-s*.9,2.75,R);c.lookAt(BX-s*.15,2.75,0);}else if(CAM==='fix'){c.position.set(BX-s*1.3,2.0,R);c.lookAt(BX-s*1.3,1.9,0);}c.fov=FOV;c.aspect=innerWidth/innerHeight;c.updateProjectionMatrix();c.updateMatrixWorld();g.stage.render(c);}
 const an=P.A.an,v=new g.THREE.Vector3(q[0],q[1],q[2]).project(c);return [P.action,an.act?+(an.f-an.act.c.s).toFixed(1):-1,!!(an.act&&an.act.air),+Math.hypot(q[0]-BX,q[2]).toFixed(2),(v.x+1)/2*innerWidth,(1-v.y)/2*innerHeight,!!P.released];}'''
async def main():
    from PIL import ImageDraw
    a = sys.argv; out, tags, nums = a[1], a[2].split(','), [int(x) for x in a[3].split(',')]; PD = float(a[4]) if len(a) > 4 else 4.3; SP = int(a[5]) if len(a) > 5 else 1; LAT = float(a[6]) if len(a) > 6 else .8; N, DT, CAM, FOV, R, PRE = int(os.environ.get('N', '12')), int(os.environ.get('DT', '5')), os.environ.get('CAM', 'side'), float(os.environ.get('FOV', '32')), float(os.environ.get('R', '4.6')), int(os.environ.get('PRE', '12')); ims = []
    tv = CAM == 'tv'; size = (1170, 540) if tv else (330, 440)
    async with G(q='manual&fast&pr=1.3&botinput', size=size) as g:
        await g.ev('document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,.ib,#pad,#msg,#score").forEach(e=>e.style.visibility="hidden")')
        if os.environ.get('NODUNK'): await g.ev('window.NODK=1')
        for tag in tags:
            for n in nums:
                r = await g.ev(GO, [n, tag, PD, SP, LAT]); print(tag, n, r)
                for k in range(80):
                    t = await g.ev('(P0)=>{const an=P.A.an,A=an.act;if(!A||!A.ev.off||an.f>=A.ev.off-P0)return 1;__g.tick(1);__g.stageStep(1/60);return 0;}', PRE / 2)
                    if t: break
                for i in range(N):
                    q = await g.ev(CAMJ, [DT, CAM, R, FOV, i == 0]); im = await g.shot(q=92)
                    if tv: h = 130; im = im.crop((int(q[4] - h), int(q[5] - h * 1.15), int(q[4] + h), int(q[5] + h * .85))).resize((330, 330), Image.LANCZOS)
                    os.environ.get('NOTEXT') or ImageDraw.Draw(im).text((5, 5), f'{tag}{n if i == 0 else ""} f{q[1]} {"空" if 0 else ("air" if q[2] else "gnd")} d{q[3]}{" REL" if q[6] else ""}', fill=(255, 255, 0)); ims.append(im)
        print(g.err[:3]); grid(ims, N, out, 86)
asyncio.run(main())
