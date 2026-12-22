from play import *; from soak import JS
async def main():
    for rep in range(6):
        async with G(port=8170 + rep, q='auto&manual&fast&pr=2&q=180', size=(844, 390)) as g:
            await g.ev('document.querySelectorAll(".btns,#joy,#tbtn,.ib").forEach(e=>e.style.visibility="hidden");document.getElementById("brk").style.display="none"')
            for k in range(15):
                r = json.loads(await g.ev(JS, 3600))
                if 'stuck' in r or 'err' in r: print(rep, json.dumps(r, ensure_ascii=False)[:2500]); break
            else: print(rep, r)
asyncio.run(main())
