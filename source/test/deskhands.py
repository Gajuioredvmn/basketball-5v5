# 主播的手有沒有插進桌子／稿紙：轉播台跑一段，量每隻手（手掌＋手指的頂點）最低點比桌面低多少   deskhands.py [秒=20]
import os; from play import *
JS = r'''
(n) => { const g = __g, T = g.THREE, R = g.__dh || (g.__dh = {}); const HS = [[9, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33], [13, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43]];
  g.render(1/60); for (let s = 0; s < n; s++) { g.tick(1); if (s % 3) continue;
    for (const p of g.crew) { if (!p.A || !p.A.body.group.visible) continue; const b = p.A.body, c = b.c, geo = c.geo0, P = geo.attributes.position.array, J = geo.attributes.skinIndex.array, W = geo.attributes.skinWeight.array, M = b.sk.data, nv = P.length / 3;
      if (!c.__hv) { c.__hv = [[], []]; for (let i = 0; i < nv; i++) for (let h = 0; h < 2; h++) { let w = 0; for (let q = 0; q < 4; q++) if (HS[h].includes(J[i*4+q])) w += W[i*4+q]; if (w > .6 * (W[i*4] + W[i*4+1] + W[i*4+2] + W[i*4+3])) c.__hv[h].push(i); } }
      for (let h = 0; h < 2; h++) { let lo = 9, lx = 0, lz = 0; for (const i of c.__hv[h]) { const x = P[i*3], y = P[i*3+1], z = P[i*3+2]; let wx = 0, wy = 0, wz = 0, ws = 0; for (let q = 0; q < 4; q++) { const w = W[i*4+q]; if (!w) continue; const o = J[i*4+q] * 16; wx += w * (M[o] * x + M[o+4] * y + M[o+8] * z + M[o+12]); wy += w * (M[o+1] * x + M[o+5] * y + M[o+9] * z + M[o+13]); wz += w * (M[o+2] * x + M[o+6] * y + M[o+10] * z + M[o+14]); ws += w; } wy /= ws; if (wy < lo) { lo = wy; lx = wx / ws; lz = wz / ws; } }
        const k = p.model + (h ? 'R' : 'L') + ':' + (p.A.an.ov ? p.A.an.ov.name : 'rest'), r = R[k] || (R[k] = { n: 0, lo: 9, sum: 0, z: 0, x: 0, wr: 0 }); r.n++; r.sum += lo; if (lo < r.lo) { r.lo = lo; r.x = lx - p.pos.x; r.z = lz; } r.wr = b.P[(h ? 13 : 9) * 3 + 1]; } } }
  return [R, g.S.boothOn, g.stageZ]; }
'''
async def main():
    sec = float(sys.argv[1]) if len(sys.argv) > 1 else 20
    async with G(port=8445, q='manual&fast&pr=1&botinput&q=180&vo', size=(400, 300)) as g:
        await g.ev('()=>{const g=__g;g.newGame();}')
        for i in range(600):
            if await g.ev('()=>{const g=__g;g.tick(3);return g.S.boothOn;}'): break
        for k in range(int(sec)): r = await g.ev(JS, 60)
        for k in sorted(r[0]): v = r[0][k]; print(f"{k:22s} n={v['n']:4d} 最低 {v['lo']:.3f} 平均最低 {v['sum']/v['n']:.3f} 手腕 {v['wr']:.3f} (x{v['x']:+.2f} z{v['z']:.2f})")
        if g.err: print(g.err[:3])
asyncio.run(main())
