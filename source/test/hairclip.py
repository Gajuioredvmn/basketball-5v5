# 頭髮穿模檢查：啦啦隊跳舞、歡呼時，量「跟著骨鏈甩的頭髮頂點」有多少跑進身體裡（用身體表面最近的點和它的法線判斷內外）
# hairclip.py out.jpg [秒=30]   輸出每個人：取樣次數、有穿模（>1.2cm）的比例、最深幾公分；並存每個人最糟那一刻的近照
import os; from play import *
import base64
JS = r'''
([n, shot]) => { const g = __g, T = g.THREE, R = g.__hc || (g.__hc = { t: 0, P: {} }), out = []; const HB0 = 56;
  for (let s = 0; s < n; s++) { R.t++; const ph = Math.floor(R.t / 150) % 4; if (ph === 1 && g.extras.cheerT < .3) g.extras.cheer(true); if (ph === 3 && g.extras.cheerT < .3) g.extras.cheer(false); g.tick(1); if (R.t % 5) continue;
    for (const p of g.staff) { if (!p.hair || !p.A.body.group.visible) continue; const b = p.A.body, c = b.c, M = b.sk.data, key = p.kind + (p.kind === 'dancer' ? g.side.dancers.indexOf(p) : '') + ':' + p.hairDo.style, r = R.P[key] || (R.P[key] = { n: 0, bad: 0, worst: 0, sum: 0, img: null, wt: 0, reg: {} });
      if (!c.__bv) { const P = c.geo0.attributes.position, N = c.geo0.attributes.normal, J = c.geo0.attributes.skinIndex, W = c.geo0.attributes.skinWeight, ok = new Set([1, 2, 3, 4, 6, 7, 8, 10, 11, 12, 22, 23, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53]), idx = []; for (let i = 0; i < P.count; i += 2) { let w = 0; for (let q = 0; q < 4; q++) if (ok.has(J.getComponent(i, q))) w += W.getComponent(i, q); if (w > .7 * (W.getX(i) + W.getY(i) + W.getZ(i) + W.getW(i))) idx.push(i); } c.__bv = { idx, P, N, J, W, w: new Float32Array(idx.length * 6) }; }
      const B = c.__bv, bw = B.w; for (let a = 0; a < B.idx.length; a++) { const i = B.idx[a], x = B.P.getX(i), y = B.P.getY(i), z = B.P.getZ(i), nx = B.N.getX(i), ny = B.N.getY(i), nz = B.N.getZ(i); let px = 0, py = 0, pz = 0, qx = 0, qy = 0, qz = 0, ws = 0; for (let q = 0; q < 4; q++) { const w = B.W.getComponent(i, q); if (!w) continue; const o = B.J.getComponent(i, q) * 16; px += w * (M[o] * x + M[o+4] * y + M[o+8] * z + M[o+12]); py += w * (M[o+1] * x + M[o+5] * y + M[o+9] * z + M[o+13]); pz += w * (M[o+2] * x + M[o+6] * y + M[o+10] * z + M[o+14]); qx += w * (M[o] * nx + M[o+4] * ny + M[o+8] * nz); qy += w * (M[o+1] * nx + M[o+5] * ny + M[o+9] * nz); qz += w * (M[o+2] * nx + M[o+6] * ny + M[o+10] * nz); ws += w; } const l = Math.hypot(qx, qy, qz) || 1; bw[a*6] = px / ws; bw[a*6+1] = py / ws; bw[a*6+2] = pz / ws; bw[a*6+3] = qx / l; bw[a*6+4] = qy / l; bw[a*6+5] = qz / l; }
      const H = p.hair, hp = H.gH.attributes.position.array, hj = H.gH.attributes.skinIndex.array, hw = H.gH.attributes.skinWeight; if (!H.__cv) { H.__cv = []; for (let i = 0; i < hp.length / 3; i += 3) { let w = 0; for (let q = 0; q < 4; q++) if (hj[i*4+q] >= HB0) w += hw.getComponent(i, q); if (w > .5) H.__cv.push(i); } }
      let deep = 0, cnt = 0; for (const i of H.__cv) { const x = hp[i*3], y = hp[i*3+1], z = hp[i*3+2]; let px = 0, py = 0, pz = 0, ws = 0; for (let q = 0; q < 4; q++) { const w = hw.getComponent(i, q); if (!w) continue; const o = hj[i*4+q] * 16; px += w * (M[o] * x + M[o+4] * y + M[o+8] * z + M[o+12]); py += w * (M[o+1] * x + M[o+5] * y + M[o+9] * z + M[o+13]); pz += w * (M[o+2] * x + M[o+6] * y + M[o+10] * z + M[o+14]); ws += w; } px /= ws; py /= ws; pz /= ws;
        let best = 1e9, bi = -1; for (let a = 0; a < B.idx.length; a++) { const dx = px - bw[a*6], dy = py - bw[a*6+1], dz = pz - bw[a*6+2], d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; bi = a; } } if (best > .0036) continue; const d = -((px - bw[bi*6]) * bw[bi*6+3] + (py - bw[bi*6+1]) * bw[bi*6+4] + (pz - bw[bi*6+2]) * bw[bi*6+5]); if (d > .012) { cnt++; if (d > deep) deep = d; const vi = B.idx[bi]; let bj = 0, bw2 = 0; for (let q = 0; q < 4; q++) { const w = B.W.getComponent(vi, q); if (w > bw2) { bw2 = w; bj = B.J.getComponent(vi, q); } } r.reg[bj] = (r.reg[bj] || 0) + 1; } }
      r.n++; if (cnt > 2) r.bad++; r.sum += cnt; if (deep > r.worst && cnt > 2) { r.worst = deep; r.wt = R.t;
        if (shot) { g.render(1/60); const cam = g.camera.clone(), hd = new T.Vector3(b.P[15], b.P[16], b.P[17]), f = p.A.an.yaw ?? p.facing ?? 0; cam.fov = 26; cam.aspect = 1; cam.updateProjectionMatrix(); const dir = new T.Vector3(-hd.x, 0, -hd.z - 2).normalize(); cam.position.set(hd.x + dir.x * 1.5, hd.y + .25, hd.z + dir.z * 1.5); cam.up.set(0, 1, 0); cam.lookAt(hd.x, hd.y - .12, hd.z); cam.updateMatrixWorld(); g.renderer.render(g.scene, cam); r.img = g.renderer.domElement.toDataURL('image/jpeg', .9); } } } }
  return Object.fromEntries(Object.entries(R.P).map(([k, v]) => [k, { n: v.n, bad: v.bad, worst: v.worst, avg: v.sum / Math.max(1, v.n), wt: v.wt, reg: v.reg, img: shot > 1 ? v.img : null }])); }
'''
async def main():
    out = sys.argv[1]; sec = float(sys.argv[2]) if len(sys.argv) > 2 else 30; ims = []
    async with G(port=8449, q='auto&manual&fast&pr=1&noblur' + ('&dh=' + os.environ['DH'] if os.environ.get('DH') else ''), size=(520, 520)) as g:
        await g.ev('()=>{const g=__g;for(let i=0;i<600;i++){g.tick(1);if(g.S.phase==="intro")g.S.introT=99;}g.render(1/60);}')
        for k in range(int(sec * 2)): r = await g.ev(JS, [30, 1])
        r = await g.ev(JS, [1, 2])
        for k in sorted(r):
            v = r[k]; print(f"{k:22s} 取樣 {v['n']:4d}  有穿模 {100*v['bad']/max(1,v['n']):5.1f}%  最深 {v['worst']*100:4.1f}cm  平均頂點數 {v['avg']:.1f}  t={v['wt']}  部位 {dict(sorted(((NAMES.get(int(a), a), b) for a, b in v['reg'].items()), key=lambda x: -x[1])[:5])}")
            if v['img']:
                im = Image.open(io.BytesIO(base64.b64decode(v['img'].split(',')[1]))).convert('RGB'); ImageDraw.Draw(im).text((6, 4), f"{k} {v['worst']*100:.1f}cm", fill=(255, 255, 0)); ims.append(im)
        if g.err: print(g.err[:3])
    if ims: grid(ims, 4, out, 88)
from PIL import ImageDraw
NAMES = {1: '腰', 2: '胸', 3: '上胸', 4: '脖', 6: '左肩', 7: '左上臂', 8: '左前臂', 10: '右肩', 11: '右上臂', 12: '右前臂', 22: '左前臂扭', 23: '右前臂扭', 44: '左肩半', 45: '左臂0', 46: '左臂半', 47: '右肩半', 48: '右臂0', 49: '右臂半', 50: '左腋', 51: '右腋', 52: '左肘', 53: '右肘'}
asyncio.run(main())
