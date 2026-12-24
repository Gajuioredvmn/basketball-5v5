# 頭髮測試：讓有頭髮的人站好，頭左右轉、點頭、身體跳，連拍看髮尾怎麼動   hairtest.py out.jpg [模型=ca3] [動作=yaw|nod|hop|still] [張數=8] [視角 f,b,l…]
# 環境變數：INIT（例如 'globalThis.__hp={noBody:1}'）、DIST、STYLE（換髮型，需已在 assets）
import os; from play import *
import base64
from PIL import ImageDraw
JS = r'''
async (a) => { const g = __g, T = g.THREE, [model, mode, k, N, views, dist] = a; if (!g.__ht) { g.S.qlen = 300; g.newGame(); g.S.introT = 5; for (let i = 0; i < 30; i++) g.tick(1); g.__ht = 1; }
  const p = g.staff.find(q => q.model === model && q.hair) || g.staff.find(q => q.hair); if (!p) return 'no hair'; const b = p.A.body, c = b.c, L = b.L, R = (ax, d) => new T.Quaternion().setFromAxisAngle(new T.Vector3(...ax), d * Math.PI / 180), X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  const set = (i, q) => { L[i*4] = q.x; L[i*4+1] = q.y; L[i*4+2] = q.z; L[i*4+3] = q.w; }; const out = [];
  for (const q of [...g.roster[0], ...g.roster[1], ...g.staff]) if (q.A) q.A.body.group.visible = q === p; g.ballMesh.visible = false; b.lod(0); for (const q of g.crew) if (q.set) q.set.visible = false;
  const steps = 12; for (let s = 0; s < steps; s++) { const t = (k * steps + s) / 60; for (let i = 0; i < 22; i++) { L[i*4] = L[i*4+1] = L[i*4+2] = 0; L[i*4+3] = 1; }
    set(7, new T.Quaternion().multiplyQuaternions(R(Y, -10), R(Z, -72))); set(11, new T.Quaternion().multiplyQuaternions(R(Y, 10), R(Z, 72)));
    let hop = 0; if (mode === 'yaw') { set(5, R(Y, 55 * Math.sin(t * 3.2))); set(4, R(Y, 15 * Math.sin(t * 3.2))); } else if (mode === 'nod') { set(5, R(X, 25 * Math.sin(t * 4))); } else if (mode === 'tilt') { set(5, R(Z, 28 * Math.sin(t * 3))); } else if (mode === 'hop') { hop = Math.max(0, Math.sin(t * 6)) * .35; } else if (mode === 'spin') { set(0, R(Y, t * 220)); }
    b.root[0] = p.pos.x; b.root[1] = c.jp[1] + hop; b.root[2] = p.pos.z; b.fk(); b.skin(); p.hair.update(1 / 60); }
  const cam = g.camera, P3 = i => new T.Vector3(b.P[i*3], b.P[i*3+1], b.P[i*3+2]), ctr = P3(4).add(new T.Vector3(0, .06 + (+a[6] || 0), 0)), V = { f: [0, 5], fl: [40, 5], l: [90, 5], bl: [140, 8], b: [180, 8], fr: [-40, 5], r: [-90, 5], top: [20, 55] };
  for (const v of views) { const [az, el] = V[v], a2 = az * Math.PI / 180, e = el * Math.PI / 180; cam.position.set(ctr.x + Math.sin(a2) * Math.cos(e) * dist, ctr.y + Math.sin(e) * dist, ctr.z + Math.cos(a2) * Math.cos(e) * dist); cam.up.set(0, 1, 0); cam.lookAt(ctr); cam.fov = 24; cam.near = .1; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); g.stage.render(cam); out.push(g.renderer.domElement.toDataURL('image/jpeg', .92)); }
  return out; }
'''
async def main():
    out = sys.argv[1]; model = sys.argv[2] if len(sys.argv) > 2 else 'ca3'; mode = sys.argv[3] if len(sys.argv) > 3 else 'yaw'; N = int(sys.argv[4]) if len(sys.argv) > 4 else 8; views = (sys.argv[5] if len(sys.argv) > 5 else 'f').split(','); dist = float(os.environ.get('DIST', '1.9')); ims = []
    async with G(port=8443, q='manual&fast&pr=1&botinput&noblur' + ('&hair=' + os.environ['STYLE'] if os.environ.get('STYLE') else ''), size=(520, 520)) as g:
        for k in range(N):
            r = await g.ev(JS, [model, mode, k, N, views, dist, float(os.environ.get('CY', '0'))])
            if isinstance(r, str): print(r); return
            for d in r: ims.append(Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB'))
        if g.err: print(g.err[:3])
    grid(ims, int(os.environ.get('COLS', N if len(views) == 1 else len(views))), out, 90)
asyncio.run(main())
