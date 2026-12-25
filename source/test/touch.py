# 用真正的觸控事件玩：搖桿、滑鍵、投籃、點隊友傳球（即時執行）。預設開本機建置（dist）；要測正式版：ROOT=儲存庫根目錄 python3 touch.py
from play import *
async def main():
    base = sys.argv[1] if len(sys.argv) > 1 else '/index.html'
    serve(8160); pw = await async_playwright().start(); b = await browser(pw); cx = await b.new_context(viewport=dict(width=844, height=390), has_touch=True, is_mobile=True, device_scale_factor=2); pg = await cx.new_page(); err = []; bad = []
    pg.on('pageerror', lambda e: err.append(str(e)[:300])); pg.on('response', lambda r: bad.append((r.status, r.url)) if r.status >= 400 else None); reqs = []; pg.on('request', lambda r: reqs.append(r.url)); t = time.time()
    await pg.goto(f'http://127.0.0.1:8160{base}?pr=.4'); await pg.wait_for_function('document.body.classList.contains("ready")', timeout=120000); print('首次可玩', round(time.time() - t, 1), '秒，請求', len(reqs)); c = await cx.new_cdp_session(pg)
    async def T(kind, pts): await c.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [dict(x=x, y=y, id=i) for i, x, y in pts]})
    ctr = lambda i: pg.evaluate('(i)=>{const r=document.getElementById(i).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}', i)
    await pg.wait_for_function('window.__loaded', timeout=120000); print('全部載完', round(time.time() - t, 1)); x, y = await ctr('start'); await T('touchStart', [(0, x, y)]); await T('touchEnd', []); await pg.wait_for_timeout(800); print('phase', await pg.evaluate('__g.S.phase')); await T('touchStart', [(0, 300, 150)]); await T('touchEnd', []); await pg.wait_for_timeout(500); print('略過介紹', await pg.evaluate('__g.S.phase'))
    for _ in range(60):
        await pg.wait_for_timeout(500)
        if await pg.evaluate('__g.S.phase==="live"&&__g.ball.holder&&__g.ball.holder===__g.ctrl'): break
    st = '()=>{const p=__g.ctrl;return [p.name,+p.pos.x.toFixed(1),+p.pos.z.toFixed(1),+p.vel.length().toFixed(1),p.action,__g.ball.state,__g.ball.holder===p,+__g.inp.mag.toFixed(1),__g.inp.sprintHeld]}'; print('持球', await pg.evaluate(st))
    s = await pg.evaluate('__g.S.attack[0]'); jx, jy = 120, 280; await T('touchStart', [(1, jx, jy)]); await T('touchMove', [(1, jx + 50 * s, jy)]); await pg.wait_for_timeout(700); print('推搖桿', await pg.evaluate(st)); b3 = await ctr('b3'); b1 = await ctr('b1'); await T('touchStart', [(1, jx + 50 * s, jy), (2, *b3)]); await pg.wait_for_timeout(700); print('加速', await pg.evaluate(st)); await T('touchMove', [(1, jx + 50 * s, jy), (2, *b1)]); await pg.wait_for_timeout(120); print('滑到投籃', await pg.evaluate(st)); await pg.wait_for_timeout(450); await T('touchEnd', [(1, jx + 50 * s, jy)]); await pg.wait_for_timeout(300); print('放開', await pg.evaluate(st)); await T('touchEnd', [])
    n = 0
    for _ in range(80):
        await pg.wait_for_timeout(300)
        if await pg.evaluate('__g.S.phase==="inbound"&&__g.S.ib&&__g.S.ib.step==="wait"&&__g.S.ib.team===0'): p = await ctr('b2'); await T('touchStart', [(3, *p)]); await T('touchEnd', []); n += 1
        if await pg.evaluate('__g.S.phase==="live"&&__g.ball.holder&&__g.ball.holder===__g.ctrl&&!__g.ctrl.action'):
            q = await pg.evaluate('()=>{const g=__g,v=new g.THREE.Vector3();for(const t of g.teams[0]){if(t===g.ctrl)continue;v.set(t.pos.x,1.1,t.pos.z).project(g.camera);const x=(v.x+1)/2*innerWidth,y=(1-v.y)/2*innerHeight;if(x>80&&x<600&&y>60&&y<230)return [t.name,x,y];}return null}')
            if q: await T('touchStart', [(4, q[1], q[2])]); await T('touchEnd', []); await pg.wait_for_timeout(900); print('點隊友', q[0], '→ 現在控制', await pg.evaluate(st), '發球', n); break
    await pg.screenshot(path='/tmp/touch.jpg', type='jpeg', quality=88); print('錯誤', err, bad); await b.close(); await pw.stop()
asyncio.run(main())
