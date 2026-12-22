import sys, asyncio, math; sys.path.insert(0, '/home/claude/work/view'); from lib import *
async def main(names, out):
    serve(8124)
    async with async_playwright() as p:
        b = await browser(p); ims = []
        for n in names:
            pg = await b.new_page(viewport={'width': 400, 'height': 600})
            await pg.goto('http://127.0.0.1:8124/work/view/index.html'); await pg.wait_for_function('window.V')
            await pg.evaluate("V.size(330,560)"); await pg.evaluate("u=>V.load('a',u)", f'/ext/meshywork/glb/{n}_rig.glb')
            H = await pg.evaluate("(()=>{const b=new V.THREE.Box3().setFromObject(V.objs.a.scene); return b.max.y})()")
            ims.append(img(await pg.evaluate(f"V.shot(0.9,{H*.55},{H*2.3},0,{H*.5},0,28)")))
            ims.append(img(await pg.evaluate(f"V.shot(0.28,{H*.93},0.95,0,{H*.915},0,28)")))
            await pg.close()
        grid(ims, 10, out); await b.close()
asyncio.run(main(sys.argv[2:], sys.argv[1]))
