import sys, asyncio, math; sys.path.insert(0, '/home/claude/work/view'); from lib import *
async def main(names, out):
    serve(8125)
    async with async_playwright() as p:
        b = await browser(p); ims = []
        for n in names:
            pg = await b.new_page(viewport={'width': 400, 'height': 600})
            await pg.goto('http://127.0.0.1:8125/work/view/index.html'); await pg.wait_for_function('window.V')
            await pg.evaluate("V.size(300,300)"); await pg.evaluate("u=>V.load('a',u)", f'/ext/meshywork/glb/{n}_rig.glb')
            for side in ('LeftHand', 'RightHand'):
                h = await pg.evaluate("s=>{const o=V.objs.a.scene.getObjectByName(s), v=new V.THREE.Vector3(); o.updateWorldMatrix(true,false); v.setFromMatrixPosition(o.matrixWorld); return [v.x,v.y,v.z]}", side)
                sx = 1 if h[0] > 0 else -1
                for off in ((sx * .75, .05, .1), (0, 0, .75), (-sx * .72, -.1, .25)):
                    ims.append(img(await pg.evaluate(f"V.shot({h[0]+off[0]},{h[1]-.08+off[1]},{h[2]+off[2]},{h[0]+sx*.03},{h[1]-.08},{h[2]+.02},22)")))
            await pg.close()
        grid(ims, 12, out, 80); await b.close()
asyncio.run(main(sys.argv[2:], sys.argv[1]))
