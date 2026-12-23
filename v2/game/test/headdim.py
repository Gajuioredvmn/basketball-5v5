# 量主播的頭：耳朵位置、頭頂、頭髮厚度（給耳機用）   headdim.py [hair style]
import os; from play import *
JS = r'''
() => { const g = __g, out = {}; for (const p of g.crew) { const c = p.A.body.c, P = c.geo0.attributes.position.array, J = c.J0, W = c.W0, n = P.length / 3, jy = c.jp[5*3+1], jz = c.jp[5*3+2]; let top = -9, ex = [0, 0, 0], exn = [0, 0, 0], zf = -9, zb = 9; const prof = {};
    for (let i = 0; i < n; i++) { let w = 0; for (let j = 0; j < 4; j++) if (J[i*4+j] === 5) w += W[i*4+j]; if (w < 150) continue; const x = P[i*3], y = P[i*3+1], z = P[i*3+2]; if (y > top) top = y; if (x > ex[0]) ex = [x, y, z]; if (x < exn[0]) exn = [x, y, z]; const k = Math.round((y - jy) * 100); prof[k] = Math.max(prof[k] || 0, Math.abs(x)); if (Math.abs(x) < .01) { zf = Math.max(zf, z); zb = Math.min(zb, z); } }
    const o = { H: +c.H.toFixed(3), jy: +jy.toFixed(3), jz: +jz.toFixed(3), top: +(top - jy).toFixed(3), earL: ex.map((v, i) => +(v - (i === 1 ? jy : i === 2 ? jz : 0)).toFixed(3)), earR: exn.map((v, i) => +(v - (i === 1 ? jy : i === 2 ? jz : 0)).toFixed(3)), zf: +(zf - jz).toFixed(3), zb: +(zb - jz).toFixed(3), prof: Object.keys(prof).map(Number).sort((a, b) => a - b).map(k => k + ':' + prof[k].toFixed(3)).join(' ') };
    if (p.hair) { const hp = p.hair.gH.attributes.position.array; let ht = -9, hx = 0; const hprof = {}; for (let i = 0; i < hp.length / 3; i++) { const x = hp[i*3], y = hp[i*3+1], z = hp[i*3+2]; if (Math.abs(z - jz + .005) < .03) { if (y > ht) ht = y; const k = Math.round((y - jy) * 100); hprof[k] = Math.max(hprof[k] || 0, Math.abs(x)); } } o.hairTop = +(ht - jy).toFixed(3); o.hprof = Object.keys(hprof).map(Number).sort((a, b) => a - b).map(k => k + ':' + hprof[k].toFixed(3)).join(' '); o.fit = p.hair.fit; }
    out[p.model] = o; } return out; }
'''
async def main():
    async with G(port=8444, q='manual&fast&pr=1&botinput' + ('&hair=' + sys.argv[1] if len(sys.argv) > 1 else ''), size=(400, 300)) as g:
        await g.ev('()=>{const g=__g;g.newGame();for(let i=0;i<10;i++)g.tick(1);}')
        r = await g.ev(JS)
        for k, v in r.items(): print(k, json.dumps(v, ensure_ascii=False))
        if g.err: print(g.err[:3])
asyncio.run(main())
