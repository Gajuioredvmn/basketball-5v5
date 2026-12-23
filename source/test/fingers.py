# 手指檢查：T 字站姿，各種手勢，近拍兩隻手（上方、前方）   fingers.py out.jpg model [poses=open,relax,point,fist]
import os; from play import *
import base64
JS = r'''
(a) => { const g = __g, T = g.THREE, [model, pose] = a; if (!g.__ft) { g.S.qlen = 300; g.newGame(); g.S.introT = 5; for (let i = 0; i < 30; i++) g.tick(1); g.__ft = 1; }
  const all = [...g.roster[0], ...g.roster[1], ...g.staff], p = all.find(q => q.model === model && q.A); if (!p) return 'no ' + model; const b = p.A.body, c = b.c, L = b.L;
  for (const q of all) if (q.A) q.A.body.group.visible = q === p; g.ballMesh.visible = false; for (const o of g.stage.fg) if (!o.isGroup) o.visible = false; b.lod(0);
  for (let i = 0; i < 22; i++) { L[i*4] = L[i*4+1] = L[i*4+2] = 0; L[i*4+3] = 1; } b.setFingers(0, pose, 1); b.setFingers(1, pose, 1); b.root[0] = p.pos.x; b.root[1] = c.jp[1] + 1.2; b.root[2] = p.pos.z; b.fk(); b.skin(); if (p.hair) p.hair.still();
  const cam = g.camera.clone(); cam.fov = 24; cam.aspect = 1; cam.near = .05; cam.updateProjectionMatrix(); const out = [], R = g.renderer;
  for (const h of [9, 13]) { const s = h === 9 ? 1 : -1, x = b.P[h*3] + s * .08 * p.A.k, y = b.P[h*3+1], z = b.P[h*3+2]; for (const [dx, dy, dz, up] of [[0, .62, .001, [s, 0, 0]], [0, -.62, .001, [s, 0, 0]], [0, .05, .62, [0, 1, 0]], [s * .62, .05, 0, [0, 1, 0]]]) { cam.position.set(x + dx, y + dy, z + dz); cam.up.set(...up); cam.lookAt(x, y, z); cam.updateMatrixWorld(); R.render(g.scene, cam); out.push(R.domElement.toDataURL('image/jpeg', .9)); } }
  return out; }
'''
async def main():
    out = sys.argv[1]; model = sys.argv[2]; poses = (sys.argv[3] if len(sys.argv) > 3 else 'open,relax,point,fist').split(','); ims = []
    async with G(port=8447, q='manual&fast&pr=1&botinput&noblur', size=(380, 380)) as g:
        for po in poses:
            r = await g.ev(JS, [model, po])
            if isinstance(r, str): print(r); return
            for d in r: ims.append(Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB'))
        if g.err: print(g.err[:3])
    grid(ims, 8, out, 88)
asyncio.run(main())
