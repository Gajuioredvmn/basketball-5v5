# 肢體動作總表：真的在遊戲裡播（含接入接出），一次畫很多格  gsheet.py out.jpg 名稱,名稱… [每段幾格=6] [每列幾段=3] [人物編號起=0] [鏡頭角度=.45] [坐=0]
from play import *
JS = r'''([names,N,CO,who,ang,TW,TH,sit])=>{const g=__g,T=g.THREE,R=g.renderer,db=g.db;let cv=window.__cv;const rows=Math.ceil(names.length/CO),W=N*TW*CO,H=rows*TH;const all=[...g.roster[0],...g.roster[1]].filter(p=>p.A);
 R.setPixelRatio(1);R.setSize(W,H,false);const cam=new T.PerspectiveCamera(22,TW/TH,.1,60);cam.layers.set(4);const sc=g.scene,bg=sc.background,ref=g.stage;sc.background=null;R.setRenderTarget(null);R.setClearColor(0x8d939b,1);R.setScissorTest(false);R.setViewport(0,0,W,H);R.clear();R.autoClear=false;R.setScissorTest(true);const au=R.shadowMap.autoUpdate;R.shadowMap.autoUpdate=false;const miss=[];
 names.forEach((n,i)=>{const c=db.by[n];if(!c){miss.push(n);return;}const p=all[(who+i)%all.length],A=p.A,an=A.an;an.act=null;an.ov=null;A.hands=null;p.cel=null;p.action=null;if(A.bl.on)A.drop();for(const m of A.body.group.children)m.layers.enable(4);A.body.group.visible=true;g.setPos(p,0,0,0);an.fresh=true;A.setMode('rest');A.look=null;an.goal.vx=an.goal.vz=0;an.goal.tx=an.goal.tz=null;an.goal.yaw=0;for(let k=0;k<20;k++)g.stepActor(p,1/60);
  const full=c.j&&c.j.full||c.sit;if(full){g.playFull(p,n);}else g.gesture(p,n);const L=c.l-3;for(let j=0;j<N;j++){const goal=(j+.6)/N*L;let guard=0;while(guard++<900){const f=full?(an.act?an.f-c.s:1e9):(an.ov?an.ov.f-c.s:1e9);if(f>=goal)break;if(p.cel)g.celebHands(p);if(g.gestHead)g.gestHead(p);g.stepActor(p,1/60);}
   g.updateFacesOne&&g.updateFacesOne(p);A.body.lod(0);const P=A.body.P,x=(i%CO)*N*TW+j*TW,y=H-(Math.floor(i/CO)+1)*TH;const cy=c.sit?.75:1.02,d=5.1;cam.position.set(P[0]+Math.sin(ang)*d,cy+.25,P[2]+Math.cos(ang)*d);cam.lookAt(P[0],cy,P[2]);cam.updateMatrixWorld();R.setViewport(x,y,TW,TH);R.setScissor(x,y,TW,TH);R.clearDepth();R.render(sc,cam);}
  for(const m of A.body.group.children)m.layers.disable(4);an.act=null;an.ov=null;});
 const u=R.domElement.toDataURL('image/jpeg',.88);R.setScissorTest(false);R.autoClear=true;sc.background=bg;R.shadowMap.autoUpdate=au;return [u,miss];}'''
async def main():
    a = sys.argv; names = a[2].split(','); N = int(a[3]) if len(a) > 3 else 6; CO = int(a[4]) if len(a) > 4 else 3; who = int(a[5]) if len(a) > 5 else 0; ang = float(a[6]) if len(a) > 6 else .45; TW, TH = 104, 196
    from PIL import ImageDraw, ImageFont; import json, struct
    b = open('/home/claude/work/game/assets/mo.bin', 'rb').read(); k = struct.unpack('<I', b[:4])[0]; M = {c['n']: c for c in json.loads(b[4:4 + k])['clips']}
    if names[0].startswith('@'): names = [n for n in M if n[0] in names[0][1:] and M[n].get('j', {}).get('fx')]
    zh = {}; sys.path.insert(0, '/home/claude/work/mo')
    async with G(q='manual&fast&pr=1&q=300', size=(640, 360)) as g:
        await g.ev('()=>{const g=__g;g.newGame();g.S.introT=99;for(let i=0;i<30;i++)g.tick(1);}')
        u, miss = await g.ev(JS, [names, N, CO, who, ang, TW, TH, 0]); im = Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB'); d = ImageDraw.Draw(im); f = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 13)
        try: ZH = json.load(open('/tmp/zh.json'))
        except Exception: ZH = {}
        for i, n in enumerate(names): x, y = (i % CO) * N * TW, (i // CO) * TH; d.text((x + 3, y + 1), f'{n} {ZH.get(n, "")} {M[n]["l"]/30:.1f}s' if n in M else n, fill=(255, 240, 60), font=f, stroke_width=2, stroke_fill=(0, 0, 0)); d.line([(x, y), (x + N * TW, y)], fill=(40, 40, 40)); d.line([(x, y), (x, y + TH)], fill=(40, 40, 40), width=2)
        print(len(names), miss, g.err[:2], im.size); im.save(a[1], quality=88)
asyncio.run(main())
