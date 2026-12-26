"""Smoke-test the published film room and its playback controls in Chromium."""
import asyncio
from pathlib import Path
import sys
from lib import serve, browser, async_playwright


async def check():
    save=Path(sys.argv[1]) if len(sys.argv)>1 else None
    if save:
        save.mkdir(parents=True,exist_ok=True)
    serve(8961)
    async with async_playwright() as pw:
        b=await browser(pw)
        page=await b.new_page(viewport={'width':1070,'height':750})
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text[:300]) if m.type=='error' and '404' not in m.text else None)
        page.set_default_timeout(180000)
        await page.goto('http://127.0.0.1:8961/studio.html')
        await page.wait_for_function("document.querySelector('#filmLoading').hidden || document.querySelector('#filmLoading div').textContent.includes('失敗')")
        assert await page.locator('#filmLoading').is_hidden(),await page.locator('#filmLoading').text_content()
        assert await page.locator('#filmWho option').count()==20
        assert await page.locator('#filmMove option').count()==21
        async def snap(name):
            await page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(1))))')
            assert not errors,errors
            assert await page.evaluate('()=>filmroom.scrollWidth <= innerWidth && filmroom.scrollHeight <= innerHeight')
            result=await page.evaluate('''()=>__g.roster.flat().filter(p=>p.A.body.group.visible).map(p=>{
                const b=p.A.body,a=b.clothAttr.array.subarray(b.cloth.first*3);
                return {num:p.num, finite:b.sk.data.every(Number.isFinite), drape:a.some(x=>x!==0),max:Math.max(...a)};
            })''')
            assert result and all(p['finite'] and p['drape'] for p in result),result
            print(name,await page.locator('#filmroom output').text_content(),result,flush=True)
            if save:
                await page.screenshot(path=str(save/(name+'.jpg')),quality=95)
        await snap('dunk')
        at=await page.locator('#filmProgress').input_value()
        await page.evaluate('()=>filmPlay.click()')
        await page.wait_for_function('v=>filmProgress.value!==v',arg=at)
        await page.evaluate('()=>{filmPlay.click();filmGrip.click()}')
        await snap('grip')
        await page.evaluate('()=>{filmPrev.click()}')
        await snap('back')
        for sid,key in [(7,'free'),(3,'xover'),(101,'ankle'),(11,'retreat'),(0,'tom')]:
            await page.evaluate('''([a,b])=>{filmWho.value=a;filmMove.value=b;filmMove.onchange();filmPeak.click()}''',[sid,key])
            await snap('u'+key)
        await page.set_viewport_size({'width':390,'height':820})
        await snap('phone')
        assert not errors,errors
        await b.close()


if __name__=='__main__':
    asyncio.run(check())
