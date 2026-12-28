"""真的走 WebRTC：開房間 → 兩位朋友加入（一位換到對面）→ 開始 → 畫面同步、按鍵送得到 → 一位離開、用同一個房號再加入。
需要本機的配對伺服器（專案外裝 npm i peer，PeerServer({port:9000,host:'127.0.0.1',path:'/'})）。用法：online_room.py [截圖資料夾]"""
import asyncio,json,sys,os
from lib import *
async def main():
    port=9400; out=sys.argv[1] if len(sys.argv)>1 else None
    for k in range(60):
        try: serve(port); break
        except OSError: port+=1
    pw=await async_playwright().start(); b=await browser(pw); err=[]; q='peer=127.0.0.1:9000&pr=.3&fast&norender'
    if out: os.makedirs(out,exist_ok=True)
    async def page(n,extra=''):
        cx=await b.new_context(viewport=dict(width=740,height=340)); p=await cx.new_page(); p.on('pageerror',lambda e:(err.append(n+' '+str(e)),print('PAGEERR',n,str(e)[:300]))); p.on('console',lambda m:print('CON',n,m.type,m.text[:200]) if m.type=='error' and '404' not in m.text and 'google' not in m.text else None)
        await p.goto(f'http://127.0.0.1:{port}/index.html?{q}{extra}'); await p.wait_for_function('window.__loaded',timeout=120000); await p.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=120000); return p
    shot=lambda p,n: p.screenshot(path=f'{out}/{n}.png') if out else asyncio.sleep(0)
    # 省時間：沒在看畫面時不畫
    h=await page('host'); await h.click('#netBtn'); await h.fill('#netName','阿德'); await shot(h,1)
    await h.click('#netHost'); await h.wait_for_function("()=>/^\\d{4}$/.test(document.getElementById('netCode').textContent)&&!document.getElementById('netTop').hidden",timeout=30000); code=await h.evaluate("()=>document.getElementById('netCode').textContent"); print('房號',code); await shot(h,2)
    G=[]
    for n,name in ((1,'小明'),(2,'')):
        g=await page(f'guest{n}',f'&room={code}&dev=d{n}'); await g.fill('#netName',name); await shot(g,2+n); await g.click('#netJoin'); await g.wait_for_function("()=>!document.getElementById('netTeams').hidden",timeout=60000); G.append(g)
    await G[1].click('[data-t="1"].empty >> nth=0'); await h.wait_for_function("()=>document.getElementById('netGo').textContent==='開始對打'",timeout=30000); await shot(h,5); await shot(G[1],6)
    await h.click('#netGo')
    for g in G: await g.wait_for_function("()=>__g.LINK.guest&&__g.LINK.buf.length>1",timeout=60000)
    S="()=>{const g=__g;return {ph:g.S.phase,sc:g.S.score.join(),clk:g.S.clock,hu:g.LINK.host?g.humans.map(h=>h.p.num+100*h.p.team):null,me:g.ctrl2().num+100*g.ctrl2().team,vs:g.LINK.vs}}"
    for i in range(4): await h.wait_for_timeout(2500)
    a=await h.evaluate(S); c=[await g.evaluate(S) for g in G]; print(a,c); await shot(h,7); await shot(G[1],8)
    assert a['vs'] and [x['me'] for x in c]==a['hu'] and a['hu'][1]>=100 and all(x['ph']==a['ph'] and abs(x['clk']-a['clk'])<3 for x in c),(a,c)
    await G[1].keyboard.down('KeyD'); await G[1].wait_for_timeout(1500); I=await h.evaluate("()=>__g.humans.map(h=>+h.inp.x.toFixed(1))"); await G[1].keyboard.up('KeyD'); print('第二位推右，房主收到',I); assert I[1]>.5 and abs(I[0])<.2,I
    await G[1].close(); await h.wait_for_function("()=>__g.humans.length===1",timeout=40000); print('一位離開後',await h.evaluate("()=>[__g.S.phase,__g.humans.length,document.getElementById('sub').textContent]"))
    g=await page('guest3',f'&room={code}&dev=d2'); await g.click('#netJoin'); await g.wait_for_function("()=>__g.LINK.guest&&__g.LINK.buf.length>1",timeout=60000); await h.wait_for_timeout(2500); a=await h.evaluate(S); c=await g.evaluate(S); print('再加入',a,c); assert len(a['hu'])==2 and c['me']==a['hu'][1],(a,c)
    assert not err,err[:3]; print('通過'); await b.close(); await pw.stop()
asyncio.run(main())
