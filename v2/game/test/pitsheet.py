# 腋下／肩膀檢查表：每位球員擺同一個片段的同一格，近拍正面、背面（看有沒有連皮、破洞、顏色不對）
# pitsheet.py out.jpg 背號,背號…（高雄＋100；all＝20 人） 片段:格[,片段:格…] [視角 f,b,l,r 預設 f,b]   環境變數 PR、DIST、CLAY=1 灰模、W/H 每格大小、UP 鏡頭往上移、LOD=0 精細／1 遠距離用的低面數
from play import *; import base64, os; from PIL import ImageDraw
ALL = [3, 11, 7, 23, 34, 0, 8, 15, 20, 42, 101, 105, 109, 121, 133, 102, 110, 114, 125, 150]
async def main():
    a = sys.argv; out = a[1]; ids = ALL if a[2] == 'all' else [int(x) for x in a[2].split(',')]; poses = [(x.split(':')[0], int(x.split(':')[1])) for x in a[3].split(',')]; views = (a[4] if len(a) > 4 else 'f,b').split(','); PR = os.environ.get('PR', '1'); W, H = int(os.environ.get('W', '300')), int(os.environ.get('H', '330'))
    async with G(port=8467, q=f'manual&fast&pr={PR}&botinput&q=300&noblur', size=(W, H)) as g:
        await g.ev('()=>{const g=__g;g.S.qlen=300;g.newGame();document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,.ib,#pad,#msg,#score,#ui,#chud,#introCard,#letterbox,#skip").forEach(e=>e.style.visibility="hidden");for(let i=0;i<60;i++){g.S.introT=Math.min(g.S.introT,3);g.tick(1);}}')
        ims = []; info = []
        for pid in ids:
            r = await g.ev('''([id,poses,views,W,H,DIST,UP])=>{const g=__g,T=g.THREE,out=[],p=[...g.roster[0],...g.roster[1]].find(q=>q.num+q.team*100===id);if(!p||!p.A)return null;const cam=g.camera.clone();cam.fov=24;cam.aspect=W/H;cam.near=.1;cam.updateProjectionMatrix();
 if(CLAY){for(const m of p.A.body.group.children){if(m.isMesh&&!m.userData.m0){m.userData.m0=m.material;m.material=new T.MeshStandardMaterial({color:0xb9b2aa,roughness:.75,metalness:0});}}}
 p.A.body.group.visible=true;p.A.body.lod(LOD);p.A.body.group.traverse(o=>{if(o.isMesh)o.frustumCulled=false;});for(const [name,f] of poses){p.amb=null;p.A.bl.on=false;p.A.reach=[null,null];p.A.rw[0]=p.A.rw[1]=0;p.A.an.ov=null;g.side.amb(p,name,{from0:true,start:f,rate:.0001,sync:1,hl:.03});p.cel=null;p.A.fold=null;for(let i=0;i<40;i++){p.A.bl.on=false;g.stepActor(p,1/60);}g.updateFaces&&g.updateFaces(.1);const fc=p.facing,P=p.A.body.P,cy=P[2*3+1]+0.05+UP;
  for(const v of views){const a=fc+(v==="l"?0.8:v==="r"?-0.8:v==="b"?Math.PI:0);cam.position.set(P[0]+Math.sin(a)*DIST,cy+0.12,P[2]+Math.cos(a)*DIST);cam.up.set(0,1,0);cam.lookAt(P[0],cy,P[2]);cam.updateMatrixWorld();g.stage.render(cam);out.push(g.renderer.domElement.toDataURL("image/jpeg",.9));}}
 return [out,p.model,window.__nanIK||0];}'''.replace('CLAY', os.environ.get('CLAY', '0')).replace('LOD', os.environ.get('LOD', '0')), [pid, poses, views, W, H, float(os.environ.get('DIST', '2.1')), float(os.environ.get('UP', '0'))])
            if not r: ims += [Image.new('RGB', (W, H))] * (len(poses) * len(views)); continue
            row = [Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB') for d in r[0]]; ImageDraw.Draw(row[0]).text((6, 4), f'{pid} {r[1]}', fill=(255, 255, 0)); ims += row; info.append((pid, r[1], r[2]))
        print(len(ims), info, g.err[:2]); grid(ims, len(poses) * len(views) * (2 if len(ids) > 6 else 1), out, 88)
asyncio.run(main())
