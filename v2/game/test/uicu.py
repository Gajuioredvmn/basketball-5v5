# 開場介紹姿勢的上半身特寫（看肩膀、手臂、手腕、眼睛）：uicu.py out.jpg 背號,背號…（高雄＋100） [視角 f=正面,l=左前,r=右前,b=背面；預設 f,l,r] [格數=1]   環境變數 PR 解析度倍率、DIST 距離、T0 先跑幾格
from play import *; import base64, os
async def main():
    a = sys.argv; out = a[1]; ids = [int(x) for x in a[2].split(',')]; views = (a[3] if len(a) > 3 else 'f,l,r').split(','); nf = int(a[4]) if len(a) > 4 else 1; PR = os.environ.get('PR', '1'); W, H = 560, 620
    async with G(port=8463, q=f'manual&fast&pr={PR}&botinput&q=300&noblur', size=(W, H)) as g:
        await g.ev('()=>{const g=__g;g.S.qlen=300;g.newGame();document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,.ib,#pad,#msg,#score,#ui,#chud,#introCard,#letterbox,#skip").forEach(e=>e.style.visibility="hidden");}')
        if os.environ.get('PRE'): await g.ev(os.environ['PRE'])
        await g.ev('(n)=>{const g=__g;for(let i=0;i<n;i++){g.S.introT=Math.min(g.S.introT,3);g.tick(1);if(i%6===0)g.updateFaces&&g.updateFaces(6/60);}}', int(os.environ.get('T0', '90')))
        ims = []
        for k in range(nf):
            r = await g.ev('''([ids,views,W,H,DIST,k])=>{const g=__g,T=g.THREE,out=[];for(let i=0;i<(k?37:0);i++){g.S.introT=Math.min(g.S.introT,3);g.tick(1);if(i%6===0)g.updateFaces&&g.updateFaces(6/60);}g.render(1/60);const cam=g.camera.clone();cam.fov=26;cam.aspect=W/H;cam.near=.1;cam.updateProjectionMatrix();
 for(const id of ids){const p=g.players.find(q=>q.num+q.team*100===id);if(!p){out.push(null);continue;}p.A.body.lod(0);if(CLAY){for(const m of p.A.body.group.children){if(m.isMesh&&!m.userData.m0){m.userData.m0=m.material;const c=new T.MeshStandardMaterial({color:CLAY===2?0xffffff:0xb9b2aa,roughness:.75,metalness:0,map:CLAY===2?m.material.map:null,flatShading:CLAY===3,polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:1});m.material=c;if(CLAY===3&&m.visible){const w=new T.SkinnedMesh(m.geometry,new T.MeshBasicMaterial({color:0x202020,wireframe:true}));w.bind(m.skeleton,m.bindMatrix);w.bindMode='detached';w.frustumCulled=false;w.matrixAutoUpdate=false;p.A.body.group.add(w);}}}}const f=p.facing,P=p.A.body.P,cy=P[2*3+1]+0.06;for(const v of views){const a=f+(v==="l"?0.75:v==="r"?-0.75:v==="b"?Math.PI:0);cam.position.set(p.pos.x+Math.sin(a)*DIST,cy+0.1,p.pos.z+Math.cos(a)*DIST);cam.up.set(0,1,0);cam.lookAt(p.pos.x,cy,p.pos.z);cam.updateMatrixWorld();g.stage.render(cam);out.push(g.renderer.domElement.toDataURL("image/jpeg",.92));}}return out;}'''.replace('CLAY', os.environ.get('CLAY', '0')), [ids, views, W, H, float(os.environ.get('DIST', '2.3')), k])
            ims += [Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB') if d else Image.new('RGB', (W, H)) for d in r]
        print(len(ims), g.err[:2]); grid(ims, len(views) * (2 if len(ids) > 3 and len(views) < 3 else 1), out, 90)
asyncio.run(main())
