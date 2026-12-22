# 點隊友傳球：逐步推進確認球真的傳到被點的人
from play import *
async def main():
    async with G(q='manual&fast&pr=.5', size=(844, 390)) as g:
        c = await g.pg.context.new_cdp_session(g.pg); T = lambda k, p: c.send('Input.dispatchTouchEvent', {'type': k, 'touchPoints': [dict(x=x, y=y, id=i) for i, x, y in p]})
        await g.ev('document.getElementById("start").click()'); await g.ev('__g.S.introT=99;__g.tick(2)'); ok = n = 0
        for k in range(12):
            r = await g.ev('''()=>{const g=__g;let k=0;for(;k<60*90;k++){g.tick(1);const S=g.S;if(S.phase==='break')document.getElementById('brkBtn').click();if(S.phase==='live'&&g.ball.state==='held'&&g.ball.holder===g.ctrl&&!g.ctrl.action&&g.ctrl.holdT>.3)break;}g.step(1);return [k,g.ctrl.name]}''')
            q = await g.ev('''()=>{const g=__g,v=new g.THREE.Vector3();const L=[];for(const t of g.teams[0]){if(t===g.ctrl)continue;v.set(t.pos.x,1.1,t.pos.z).project(g.camera);const x=(v.x+1)/2*innerWidth,y=(1-v.y)/2*innerHeight;const e=document.elementFromPoint(x,y);if(e&&e.id==='pad')L.push([t.name,x,y]);}return L}''')
            if not q: await g.ev('__g.tick(60)'); continue
            t = q[k % len(q)]; await T('touchStart', [(1, t[1], t[2])]); await T('touchEnd', []); a = await g.ev('[__g.ctrl.action,__g.ctrl.passTo?__g.ctrl.passTo.name:null,!!__g.ctrl.queue]'); res = await g.ev('''()=>{const g=__g;let k=0;for(;k<150;k++){g.tick(1);if(g.ball.state==='held'&&k>20&&g.ball.holder.action==null)break;}return [k,g.ball.state,g.ball.holder?g.ball.holder.name:null,g.ctrl.name]}'''); n += 1; ok += res[2] == t[0]; print(r[1], '→ 點', t[0], a, res, 'OK' if res[2] == t[0] else '沒傳到')
        print(ok, '/', n)
asyncio.run(main())
