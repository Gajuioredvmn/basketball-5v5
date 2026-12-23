# 肩膀蒙皮檢查：把一個球員擺成指定姿勢，從幾個角度近拍   shview.py out.jpg 模型 姿勢,姿勢... [視角,視角...] [side=L]
# 姿勢：T A abd45 up60 up85 flex90 flex150 ext40 twin90 twout90 muscle hold cross  或 ui（開場亮相的原姿勢，模型參數改成先發順位 0-9）
# 視角：f fl l bl b fr r br under top  ；環境變數 BIG=1 每格大一點、DIST 距離、PAGE 指定頁面
import os; from play import *
import base64
from PIL import ImageDraw
JS = r'''
async (a) => { const g = __g, T = g.THREE, [model, pose, views, side, dist, ui] = a;
  if (g.S.phase !== 'intro') { g.S.qlen = 300; g.newGame(); g.S.introT = 5.0; }
  let p;
  if (ui) { const k = +model; let n = 0; while (g.S.introCard !== k && n < 5000) { g.tick(1); n++; } for (let i = 0; i < 30; i++) g.tick(1); p = k < 5 ? g.teams[0][4 - k] : g.teams[1][k - 5]; }
  else { if (!g.__sh) { for (let i = 0; i < 30; i++) g.tick(1); g.__sh = 1; } p = [...g.roster[0], ...g.roster[1]].find(q => q.model === model && q.A) || g.staff.find(q => q.model === model && q.A); if (!p) return 'no ' + model; }
  const b = p.A.body, c = b.c, R = (ax, d) => new T.Quaternion().setFromAxisAngle(new T.Vector3(...ax), d * Math.PI / 180), X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  if (!ui) { const L = b.L; for (let i = 0; i < 22; i++) { L[i*4] = L[i*4+1] = L[i*4+2] = 0; L[i*4+3] = 1; }
    const set = (bn, q) => { const i = g.__BI[bn]; L[i*4] = q.x; L[i*4+1] = q.y; L[i*4+2] = q.z; L[i*4+3] = q.w; }, m = (...q) => q.reduce((u, v) => u.multiply(v), new T.Quaternion());
    // 左臂 +X：繞 Z 負角度＝放下；繞 Y 負角度＝往前；繞 X＝扭轉。右臂鏡射。
    const arm = (down, fwd, tw, elbow = 0, fo = Y) => { for (const [s, sg] of [['L', 1], ['R', -1]]) { set(s + 'Arm', m(R(Y, -fwd * sg), R(Z, -down * sg), R(X, tw))); set(s + 'ForeArm', R(fo, -elbow * sg)); } };
    const P = { T: () => arm(0, 0, 0), A: () => arm(73, 0, 0), abd45: () => arm(45, 0, 0), up60: () => arm(-60, 0, 0), up85: () => arm(-85, 0, 0), flex90: () => arm(0, 90, 0), flex150: () => { for (const [s, sg] of [['L', 1], ['R', -1]]) set(s + 'Arm', m(R(Y, -80 * sg), R(Z, 70 * sg))); }, ext40: () => { for (const [s, sg] of [['L', 1], ['R', -1]]) set(s + 'Arm', m(R(Z, -70 * sg), R(Y, 40 * sg))); },
      twin90: () => arm(70, 0, 90), twout90: () => arm(70, 0, -90), muscle: () => arm(0, 0, -90, 95), hold: () => arm(40, 35, 75, 95), cross: () => arm(62, 30, 80, 100), down: () => arm(80, 0, 0), shoot: () => arm(-50, 60, -60, 70), reach: () => arm(-80, 25, 0, 5), elb90: () => arm(45, 30, 0, 90), elb140: () => arm(45, 30, 0, 140), squat: () => { arm(60, 30, 0, 60); for (const sd of ['L', 'R']) { set(sd + 'UpLeg', R(X, -85)); set(sd + 'Leg', R(X, 110)); } }, knee60: () => { arm(70, 0, 0, 0); for (const sd of ['L', 'R']) { set(sd + 'UpLeg', R(X, -40)); set(sd + 'Leg', R(X, 60)); } }, hip: () => arm(48, -22, 70, 85), hip0: () => arm(48, -22, 0, 0), tw70: () => arm(48, 0, 70, 0) };
    const names = pose.split('+'); (P[names[0]] || P.T)(); b.root[0] = p.pos.x; b.root[1] = c.jp[1] + 0; b.root[2] = p.pos.z; b.root[1] = c.jp[1]; b.fk(); }
  b.skin(); b.lod(0); for (const q of [...g.roster[0], ...g.roster[1], ...g.staff]) if (q.A) q.A.body.group.visible = q === p; g.ballMesh.visible = false;
  const cam = g.camera, sj = side === 'R' ? 11 : 7, P3 = i => new T.Vector3(b.P[i*3], b.P[i*3+1], b.P[i*3+2]), ctr = side === 'C' ? P3(3).add(new T.Vector3(0, .08, 0)) : side === 'K' ? P3(15).lerp(P3(19), .5) : side === 'E' ? P3(8) : P3(sj).lerp(P3(3), .25), out = [];
  const V = { f: [0, 5], fl: [45, 5], l: [90, 5], bl: [135, 5], b: [180, 5], fr: [-45, 5], r: [-90, 5], br: [-135, 5], under: [35, -40], top: [20, 50], fu: [0, -30] };
  for (const v of views) { const [az, el] = V[v], a = az * Math.PI / 180, e = el * Math.PI / 180; cam.position.set(ctr.x + Math.sin(a) * Math.cos(e) * dist, ctr.y + Math.sin(e) * dist, ctr.z + Math.cos(a) * Math.cos(e) * dist); cam.up.set(0, 1, 0); cam.lookAt(ctr); cam.fov = 24; cam.near = .1; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); g.stage.render(cam); out.push(g.renderer.domElement.toDataURL('image/jpeg', .93)); }
  return out; }
'''
async def main():
    out = sys.argv[1]; model = sys.argv[2]; poses = sys.argv[3].split(','); views = (sys.argv[4] if len(sys.argv) > 4 else 'f,fl,l,bl,under').split(','); side = sys.argv[5] if len(sys.argv) > 5 else 'L'; dist = float(os.environ.get('DIST', '2.1')); big = os.environ.get('BIG'); W, H = (640, 640) if big else (460, 460); ims = []
    async with G(port=8420, q='manual&fast&pr=1&botinput&noblur', size=(W, H)) as g:
        await g.ev('()=>{ __g.__BI = {}; ["Hips","Spine","Chest","UpperChest","Neck","Head","LShoulder","LArm","LForeArm","LHand","RShoulder","RArm","RForeArm","RHand","LUpLeg","LLeg","LFoot","LToe","RUpLeg","RLeg","RFoot","RToe"].forEach((b,i)=>__g.__BI[b]=i); }')
        for md in model.split(','):
          for ps in poses:
            r = await g.ev(JS, [md, ps, views, side, dist, ps == 'ui'])
            if isinstance(r, str): print(r); continue
            for d in r:
                im = Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB'); ImageDraw.Draw(im).text((6, 4), md + ' ' + ps, fill=(255, 255, 0)); ims.append(im)
        if g.err: print(g.err[:3])
    grid(ims, int(os.environ.get('COLS', len(views))), out, 90)
asyncio.run(main())
