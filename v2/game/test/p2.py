from play import *
async def main():
    async with G(q='auto&manual&fast&pr=2') as g:
        await g.ev('__g.tick(200)'); await g.ev('__g.CAM.cut=true;__g.render(1/60);__g.hud()')
        await g.pg.evaluate('''()=>{document.getElementById('hud').style.display='none'; document.querySelectorAll('.btns,#pad').forEach(e=>e.style.display='none')}''')
        d = await g.pg.evaluate('''()=>{__g.render(1/60); return __g.renderer.domElement.toDataURL('image/jpeg',.92)}'''); im = img(d); print(im.size); im.save('/tmp/big.jpg', quality=92); W, H = im.size
        # 找球員在哪
        P = await g.ev('''()=>{const v=new __g.THREE.Vector3();return __g.players.map(p=>{v.set(p.pos.x,1,p.pos.z).project(__g.camera);return [p.name,(v.x+1)/2,(1-v.y)/2]})}'''); print(P); c = [p for p in P if 0.1 < p[1] < .9][:4]
        ims = [im.crop((int(p[1] * W - 200), int(p[2] * H - 260), int(p[1] * W + 200), int(p[2] * H + 260))) for p in c]; grid(ims, 4, '/tmp/crop.jpg', 92)
asyncio.run(main())
