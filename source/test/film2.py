# 連續畫面：python3 film2.py out.jpg 起始tick 張數 每張間隔tick [模式:full|ball|p:<名字>] [種子]
from play import *
async def main():
    out, st, n, dt = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]); mode = sys.argv[5] if len(sys.argv) > 5 else 'full'; seed = sys.argv[6] if len(sys.argv) > 6 else '1'; cond = sys.argv[7] if len(sys.argv) > 7 else None
    W, H = (1170, 540)
    async with G(q='auto&manual&fast&pr=1&q=120', size=(W, H)) as g:
        await g.ev(f'(()=>{{let s={seed}*7919+13; Math.random=()=>((s=(s*16807)%2147483647)/2147483647);__g.newGame();}})()')
        await g.pg.evaluate('''()=>{document.querySelectorAll('.btns,#pad,.ib,#tbtn').forEach(e=>e.style.display='none')}'''); await g.ev(f'__g.tick({st})')
        if cond:
            k = await g.ev(f'(()=>{{const S=__g.S,ball=__g.ball,P=()=>__g.players;let i=0;for(;i<9000;i++){{if({cond})break;__g.tick(1);}}return i}})()'); print('等到條件', k)
        await g.ev('__g.CAM.cut=true;__g.render(1/60)'); ims = []; log = []
        for i in range(n):
            await g.ev(f'__g.step({dt});__g.hud()'); im = await g.shot(q=88); r = await g.ev('''()=>{const v=new __g.THREE.Vector3(),b=__g.ball.pos;v.copy(b).project(__g.camera);const f=p=>{v.set(p.pos.x,1,p.pos.z).project(__g.camera);return [(v.x+1)/2,(1-v.y)/2]};return {b:[(v.x+1)/2,(1-v.y)/2],p:Object.fromEntries(__g.players.map(p=>[p.name,f(p)])),h:__g.ball.holder&&__g.ball.holder.name,ph:__g.S.phase,st:__g.ball.state,ac:__g.players.filter(p=>p.action).map(p=>p.name+':'+p.action).join()}}'''); log.append((r['ph'], r['st'], r['h'], r['ac']))
            if mode != 'full': c = r['b'] if mode == 'ball' else r['p'][mode[2:]]; s = 210; x, y = int(min(max(c[0] * W, s // 2), W - s // 2)), int(min(max(c[1] * H, s // 2), H - s // 2)); im = im.crop((x - s // 2, y - s // 2, x + s // 2, y + s // 2)).resize((300, 300), Image.LANCZOS)
            else: im = im.resize((585, 270), Image.LANCZOS)
            ims.append(im)
        grid(ims, 6 if mode != 'full' else 3, out, 88); [print(i, l) for i, l in enumerate(log) if i % 3 == 0]
asyncio.run(main())
