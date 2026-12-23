# 臉中線色差檢查：同一張臉拍三次——正常、關掉法線貼圖、只看底色（不打光）   faceseam.py out.jpg model...
from play import *
import base64
JS = r'''([m, mode]) => { const g = __g, T = g.THREE, all = [...g.roster[0], ...g.roster[1], ...g.staff].filter(p => p.A), p = all.find(q => q.model === m); if (!p) return 'no'; const b = p.A.body, c = b.c, mat = b.mat; for (const q of all) q.A.body.group.visible = q === p; b.lod(0); if (p.hair) p.hair.mesh.visible = false;
  const L = b.L; for (let i = 0; i < 22; i++) { L[i*4] = L[i*4+1] = L[i*4+2] = 0; L[i*4+3] = 1; } b.root[0] = p.pos.x; b.root[1] = c.jp[1] + 1.0; b.root[2] = p.pos.z; b.fk(); b.skin(); const F = p.face; if (F) { F.base = 'neutral'; F.amt = 1; F.ev = null; F.v.fill(0); F.on = false; F.bk = 99; F.bt = 9; F.st = 99; F.sx = F.sy = 0; F.t = 3; F.update(.016, b, null, true); }
  const keep = [mat.normalScale.x, mat.map]; let mesh = null; if (mode === 1) mat.normalScale.set(0, 0); if (mode === 2) { mesh = new T.Mesh(c.geo0, new T.MeshBasicMaterial({ map: c.base })); mesh.position.set(b.root[0], b.root[1] - c.jp[1], b.root[2]); g.scene.add(mesh); b.group.visible = false; }
  const cam = g.camera.clone(); cam.fov = 22; cam.aspect = 1; cam.near = .05; cam.updateProjectionMatrix(); const hx = b.P[15], hy = b.P[16] + .10, hz = b.P[17]; cam.position.set(hx, hy, hz + .75); cam.up.set(0, 1, 0); cam.lookAt(hx, hy, hz); cam.updateMatrixWorld(); g.renderer.render(g.scene, cam); const d = g.renderer.domElement.toDataURL('image/jpeg', .92);
  mat.normalScale.set(keep[0], keep[0]); if (mesh) { g.scene.remove(mesh); b.group.visible = true; } if (p.hair) p.hair.mesh.visible = true; return d; }'''
async def main():
    out = sys.argv[1]; ims = []
    async with G(port=8450, q='manual&fast&pr=1&botinput&noblur', size=(420, 420)) as g:
        await g.ev('()=>{const g=__g;g.S.qlen=300;g.newGame();g.S.introT=5;for(let i=0;i<30;i++)g.tick(1);}')
        for m in sys.argv[2:]:
            for mode in range(3):
                d = await g.ev(JS, [m, mode])
                if d == 'no': print('no', m); break
                ims.append(Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB'))
        if g.err: print(g.err[:3])
    grid(ims, 6, out, 90)
asyncio.run(main())
