# 腋下／肩膀檢查表：每位球員擺同一個片段的同一格，近拍正面、背面（看有沒有連皮、破洞、顏色不對）
# pitsheet.py out.jpg 背號,背號…（高雄＋100；all＝20 人） 片段:格[,片段:格…] [視角 f,b,l,r 預設 f,b]   環境變數 PR、DIST、SOLO=1 只留這個人並移到中場（不會被旁邊的人擋到）、PORT、CLAY=1 灰模、W/H 每格大小、UP 鏡頭往上移、LOD=0 精細／1 遠距離用的低面數
from play import *; import base64, os; from PIL import ImageDraw
ALL = [3, 11, 7, 23, 34, 0, 8, 15, 20, 42, 101, 105, 109, 121, 133, 102, 110, 114, 125, 150]
async def main():
    a = sys.argv; out = a[1]; ids = ALL if a[2] == 'all' else [int(x) for x in a[2].split(',')]; poses = [(x.split(':')[0], int(x.split(':')[1])) for x in a[3].split(',')]; views = (a[4] if len(a) > 4 else 'f,b').split(','); PR = os.environ.get('PR', '1'); W, H = int(os.environ.get('W', '300')), int(os.environ.get('H', '330'))
    async with G(port=int(os.environ.get("PORT", 8467)), q=f'manual&fast&pr={PR}&botinput&q=300&noblur', size=(W, H)) as g:
        await g.ev('()=>{const g=__g;g.S.qlen=300;g.newGame();document.querySelectorAll("#hud,#sub,.btns,#joy,#meter,#tbtn,.ib,#pad,#msg,#score,#ui,#chud,#introCard,#letterbox,#skip").forEach(e=>e.style.visibility="hidden");for(let i=0;i<60;i++){g.S.introT=Math.min(g.S.introT,3);g.tick(1);}}')
        ims = []; info = []
        for pid in ids:
            r = await g.ev('''([id,poses,views,W,H,DIST,UP])=>{const g=__g,T=g.THREE,out=[],p=[...g.roster[0],...g.roster[1]].find(q=>q.num+q.team*100===id);if(!p||!p.A)return null;const cam=g.camera.clone();cam.fov=24;cam.aspect=W/H;cam.near=.1;cam.updateProjectionMatrix();
 if(CLAY){for(const m of p.A.body.group.children){if(m.isMesh&&!m.userData.m0){m.userData.m0=m.material;m.material=new T.MeshStandardMaterial({color:0xb9b2aa,roughness:.75,metalness:0});}}}
 if(SOLO){const hide=(l,d=0)=>{if(!l||typeof l!=='object'||d>2)return;if(l.A&&l.A.body){if(l!==p)l.A.body.group.visible=false;return;}for(const q of Array.isArray(l)?l:Object.values(l)){try{hide(q,d+1);}catch(e){}}};hide([...g.roster[0],...g.roster[1]]);hide(g.staff);hide(g.refs);hide(g.extras);hide(g.crew);g.setPos(p,0,0,0);}
 p.A.body.group.visible=true;p.A.body.lod(LOD);p.A.body.group.traverse(o=>{if(o.isMesh)o.frustumCulled=false;});for(const [name,f] of poses){p.amb=null;p.A.bl.on=false;p.A.reach=[null,null];p.A.rw[0]=p.A.rw[1]=0;p.A.an.ov=null;g.side.amb(p,name,{from0:true,start:f,rate:.0001,sync:1,hl:.03});p.cel=null;p.A.fold=null;for(let i=0;i<40;i++){p.A.bl.on=false;g.stepActor(p,1/60);}g.updateFaces&&g.updateFaces(.1);const fc=p.facing,P=p.A.body.P,cy=P[2*3+1]+0.05+UP;
  for(const v of views){const a=fc+(v==="l"?0.8:v==="r"?-0.8:v==="b"?Math.PI:0);cam.position.set(P[0]+Math.sin(a)*DIST,cy+0.12,P[2]+Math.cos(a)*DIST);cam.up.set(0,1,0);cam.lookAt(P[0],cy,P[2]);cam.updateMatrixWorld();g.stage.render(cam);out.push(g.renderer.domElement.toDataURL("image/jpeg",.9));
   if(DUMP){const b=p.A.body,ge=b.c.geo0,Pp=ge.attributes.position.array,J=ge.attributes.skinIndex.array,Wt=ge.attributes.skinWeight,D=b.sk.data,n=Pp.length/3,o=new Float32Array(n*3);for(let i=0;i<n;i++){const x=Pp[i*3],y=Pp[i*3+1],z=Pp[i*3+2];let sx=0,sy=0,sz=0,sw=0;for(let k=0;k<4;k++){const w=k===0?Wt.getX(i):k===1?Wt.getY(i):k===2?Wt.getZ(i):Wt.getW(i);if(w<=0)continue;const m=J[i*4+k]*16;sx+=w*(D[m]*x+D[m+4]*y+D[m+8]*z+D[m+12]);sy+=w*(D[m+1]*x+D[m+5]*y+D[m+9]*z+D[m+13]);sz+=w*(D[m+2]*x+D[m+6]*y+D[m+10]*z+D[m+14]);sw+=w;}o[i*3]=sx/sw;o[i*3+1]=sy/sw;o[i*3+2]=sz/sw;}
    const b64=a=>{const u=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s_='';for(let i=0;i<u.length;i+=32768)s_+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s_);};const vp=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse),au=ge.attributes.aAu;
    (window.__dumps=window.__dumps||[]).push({pose:name,view:v,pos:b64(o),rest:b64(new Float32Array(Pp)),idx:b64(new Uint32Array(ge.index.array)),uv:b64(new Float32Array(Array.from({length:n*2},(_,i)=>i%2?ge.attributes.uv.getY(i>>1):ge.attributes.uv.getX(i>>1)))),cl:b64(new Uint8Array(ge.attributes.aCl.array)),au:au?b64(new Uint8Array(au.array)):null,vp:vp.elements,model:p.model});}}}
 return [out,p.model,window.__nanIK||0];}'''.replace('DUMP', '1' if os.environ.get('DUMP') else '0').replace('SOLO', os.environ.get('SOLO', '0')).replace('CLAY', os.environ.get('CLAY', '0')).replace('LOD', os.environ.get('LOD', '0')), [pid, poses, views, W, H, float(os.environ.get('DIST', '2.1')), float(os.environ.get('UP', '0'))])
            if not r: ims += [Image.new('RGB', (W, H))] * (len(poses) * len(views)); continue
            if os.environ.get('DUMP'):   # DUMP=資料夾：每個（球員、姿勢、視角）存一份蒙皮後的頂點位置、鏡頭矩陣與頂點屬性，給離線分析用（/tmp/sc/pickan*.py）
                import numpy as np
                for d in await g.ev('()=>{const d=window.__dumps||[];window.__dumps=[];return d;}'):
                    f = lambda k, t: np.frombuffer(base64.b64decode(d[k]), t); os.makedirs(os.environ['DUMP'], exist_ok=True)
                    np.savez(f"{os.environ['DUMP']}/{pid}_{d['pose']}_{d['view']}.npz", pos=f('pos', np.float32).reshape(-1, 3), rest=f('rest', np.float32).reshape(-1, 3), idx=f('idx', np.uint32).reshape(-1, 3), uv=f('uv', np.float32).reshape(-1, 2), cl=f('cl', np.uint8).reshape(-1, 4), au=f('au', np.uint8) if d['au'] else np.zeros(0, np.uint8), vp=np.array(d['vp']).reshape(4, 4).T, model=d['model'])
            row = [Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB') for d in r[0]]; ImageDraw.Draw(row[0]).text((6, 4), f'{pid} {r[1]}', fill=(255, 255, 0)); ims += row; info.append((pid, r[1], r[2]))
        print(len(ims), info, g.err[:2]); grid(ims, len(poses) * len(views) * (2 if len(ids) > 6 else 1), out, 88)
asyncio.run(main())
