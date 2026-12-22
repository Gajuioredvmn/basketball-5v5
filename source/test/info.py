from play import *
async def main():
    async with G(q='auto&manual&fast&pr=2', size=(844, 390)) as g:
        await g.ev('__g.tick(700);__g.CAM.cut=true;'); print(await g.ev('''()=>{const g=__g,r=g.renderer;r.info.autoReset=false;r.info.reset();g.render(1/60);const o={calls:r.info.render.calls,tri:r.info.render.triangles,tex:r.info.memory.textures,geo:r.info.memory.geometries,prog:r.info.programs.length};r.info.autoReset=true;return JSON.stringify(o)}''')); await g.ev('__g.hud()'); await g.shot('/tmp/i0.jpg', 90)
        print(await g.ev('''()=>{const g=__g;let t=performance.now();for(let i=0;i<300;i++)g.tick(1);return ((performance.now()-t)/300).toFixed(2)+' ms/tick'}'''))
asyncio.run(main())
