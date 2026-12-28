# 開新版遊戲（電腦對電腦或指定情境），逐步推進、存畫面與記錄
import sys, asyncio, json, time, os
from lib import *
class G:
    def __init__(s, port=8140, size=(1170, 540), q='auto&manual&fast&pr=1'): s.port, s.size, s.q, s.err = port, size, q, []
    async def __aenter__(s):
        for k in range(80):   # 同時跑多個測試時自動換埠
            try: serve(s.port); break
            except OSError: s.port += 1
        s.pw = await async_playwright().start(); s.b = await browser(s.pw); s.pg = await s.b.new_page(viewport=dict(width=s.size[0], height=s.size[1])); s.pg.on('pageerror', lambda e: (s.err.append(str(e)), print('PAGEERR', str(e)[:300]))); s.pg.on('console', lambda m: print('CON', m.type, m.text[:300]) if m.type in ('error', 'warning') and 'GPU stall' not in m.text and 'accounts.google' not in m.text else None)
        init = os.environ.get('INIT'); init and await s.pg.add_init_script(init); t = time.time(); await s.pg.goto(f'http://127.0.0.1:{s.port}{os.environ.get("PAGE", "/index.html")}?{s.q}{"&clubs=" + os.environ["CLUBS"] if os.environ.get("CLUBS") and "clubs=" not in s.q else ""}'); await s.pg.wait_for_function('window.__loaded || document.getElementById("ldtxt").textContent.includes("失敗")', timeout=120000); print('load', round(time.time() - t, 1), await s.pg.evaluate('document.getElementById("ldtxt").textContent')); return s
    async def __aexit__(s, *a): await s.b.close(); await s.pw.stop()
    async def ev(s, js, *a): return await s.pg.evaluate(js, *a)
    async def shot(s, path=None, q=85):
        d = await s.pg.screenshot(type='jpeg', quality=q)
        if path: open(path, 'wb').write(d)
        return Image.open(io.BytesIO(d)).convert('RGB')
