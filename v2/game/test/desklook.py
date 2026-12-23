# 主播的手與桌面：把桌子換成一片半透明的板子，從側面平視，看手指有沒有插到桌面下   desklook.py out.jpg [等幾秒=2]
import os; from play import *
import base64
JS = r'''
(a) => { const g = __g, T = g.THREE, [wait] = a; for (let i = 0; i < wait * 60; i++) g.tick(1); g.render(1/60);
  if (!g.__dl) { g.__dl = 1; for (const o of g.stage.fg) if (!o.isGroup && !g.crew.some(p => p.set === o)) o.visible = false; const pl = new T.Mesh(new T.BoxGeometry(7, .002, .72), new T.MeshBasicMaterial({ color: 0x33aaff, transparent: true, opacity: .45, depthWrite: false })); pl.position.set(0, .806, -9.57); g.scene.add(pl); g.__pl = pl; }
  const cam = g.camera.clone(); cam.fov = 30; cam.aspect = 1; cam.updateProjectionMatrix(); const out = [], R = g.renderer, sz = new T.Vector2(); R.getSize(sz);
  for (const p of g.crew) { const b = p.A.body, hx = (b.P[27] + b.P[39]) / 2, hy = .82, hz = (b.P[29] + b.P[41]) / 2; for (const [dx, dy, dz] of [[.75, .0, .0], [-.75, .0, .0], [0, .55, .45], [0, -.02, .8]]) { cam.position.set(hx + dx, hy + dy, hz + dz); cam.up.set(0, 1, 0); cam.lookAt(hx, hy, hz); cam.updateMatrixWorld(); R.render(g.scene, cam); out.push(R.domElement.toDataURL('image/jpeg', .9)); } }
  return out; }
'''
async def main():
    out = sys.argv[1]; wait = float(sys.argv[2]) if len(sys.argv) > 2 else 2; ims = []
    async with G(port=8446, q='manual&fast&pr=1&botinput&q=180&vo&noblur', size=(520, 520)) as g:
        await g.ev('()=>{const g=__g;g.newGame();}')
        for i in range(600):
            if await g.ev('()=>{const g=__g;g.tick(3);g.render(1/20);return g.S.boothOn;}'): break
        r = await g.ev(JS, [wait])
        for d in r: ims.append(Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB'))
        if g.err: print(g.err[:3])
    grid(ims, 4, out, 90)
asyncio.run(main())
