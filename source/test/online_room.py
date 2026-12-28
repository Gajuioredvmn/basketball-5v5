"""真的走 WebRTC：開房間 → 用房號加入 → 開始比賽 → 兩邊畫面同步 → 客人離開後房主繼續打。
需要本機的配對伺服器：node node_modules/.bin/peerjs --port 9000（專案外安裝 npm i peer）。用法：online_room.py [截圖資料夾]"""
import asyncio,json,sys,os
from lib import *
async def main():
    port=9400; out=sys.argv[1] if len(sys.argv)>1 else None
    for k in range(60):
        try: serve(port); break
        except OSError: port+=1
    pw=await async_playwright().start(); b=await browser(pw); err=[]; P=[]
    q='peer=127.0.0.1:9000&pr=.35&fast'
    async def page(url,n):
        cx=await b.new_context(viewport=dict(width=740,height=340)); p=await cx.new_page(); p.on('pageerror',lambda e:(err.append(n+' '+str(e)),print('PAGEERR',n,str(e)[:300]))); p.on('console',lambda m:print('CON',n,m.type,m.text[:200]) if m.type=='error' and '404' not in m.text and 'google' not in m.text else None)
        await p.goto(url); await p.wait_for_function('window.__loaded',timeout=120000); await p.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=120000); return p
    h=await page(f'http://127.0.0.1:{port}/index.html?{q}','host'); await h.click('#netBtn')
    if out: os.makedirs(out,exist_ok=True); await h.screenshot(path=out+'/1.png')
    await h.click('#netHost'); await h.wait_for_function("()=>/^\\d{4}$/.test(document.getElementById('netCode').textContent)&&!document.getElementById('netCode').hidden",timeout=20000); code=await h.evaluate("()=>document.getElementById('netCode').textContent"); print('房號',code)
    if out: await h.screenshot(path=out+'/2.png')
    g=await page(f'http://127.0.0.1:{port}/index.html?{q}&room={code}','guest')
    if out: await g.screenshot(path=out+'/3.png')
    await g.click('#netJoin'); await h.wait_for_function("()=>!document.getElementById('netGo').hidden",timeout=20000); await g.wait_for_timeout(400); print('客人：',await g.evaluate("()=>document.getElementById('netMsg').textContent"))
    if out: await h.screenshot(path=out+'/4.png')
    await h.click('#netGo'); await g.wait_for_function("()=>__g.LINK.guest&&__g.LINK.buf.length>1",timeout=30000)
    for i in range(6):
        await h.wait_for_timeout(1500); a=await h.evaluate("()=>{const g=__g;return [g.S.phase,g.S.score,+g.S.clock.toFixed(1),g.ball.pos.toArray().map(x=>+x.toFixed(1)),g.LINK.seat&&g.LINK.seat.p.num]}"); c=await g.evaluate("()=>{const g=__g;return [g.S.phase,g.S.score,+g.S.clock.toFixed(1),g.ball.pos.toArray().map(x=>+x.toFixed(1)),g.ctrl2().num,'延遲',+g.LINK.delay.toFixed(3),'來回',+(g.LINK.rtt||0).toFixed(3)]}"); print(a,c)
    if out: await h.screenshot(path=out+'/5.png'); await g.screenshot(path=out+'/6.png')
    assert a[0]==c[0] and abs(a[2]-c[2])<1.5 and a[4]==c[4],(a,c)
    # 客人用鍵盤移動自己的球員
    p0=await h.evaluate("()=>__g.LINK.seat.p.pos.toArray()"); await g.keyboard.down('KeyD'); await g.wait_for_timeout(1500); I=await h.evaluate("()=>[__g.LINK.seat.inp.x,__g.LINK.seat.inp.mag]"); await g.keyboard.up('KeyD'); print('客人推右，房主收到',I); assert I[0]>.5,I
    await g.close(); await h.wait_for_function("()=>!__g.LINK.host",timeout=20000); print('客人離開後：',await h.evaluate("()=>[__g.S.phase,__g.humans.length,document.getElementById('sub').textContent]"))
    assert not err,err[:3]; print('通過'); await b.close(); await pw.stop()
asyncio.run(main())
