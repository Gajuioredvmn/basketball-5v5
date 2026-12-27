"""Check the crowded overtime scorebug against the touch controls on small screens."""
import asyncio
from pathlib import Path
from lib import async_playwright, browser

VIEW = r"""() => {
  const el=id=>document.getElementById(id), rect=id=>el(id).getBoundingClientRect();
  const text=(id,v)=>el(id).textContent=v;
  el('hud').classList.add('show');
  text('clk','14.7');text('qtr','OT2');text('sc','');
  for(let i=0;i<2;i++){
    text('s'+i,108+i);text('run'+i,i?'13–0':'');
    text('tn'+i,i?'高雄':'台北');text('to'+i,'○○○○○○○');
  }
  const board=el('board');
  let clearance=Infinity,min=Infinity,max=0;
  for(const phase of ['pressure','period','expired']){
    board.className=phase==='expired'?'period expired':phase;
    text('stakes',phase==='expired'?'':'拚反超');
    el('lastShot').hidden=phase!=='expired';
    const b=rect('board');
    for(const id of ['tbtn','pbtn','fsbtn']){
      const btn=rect(id);
      if(btn.top<b.bottom && btn.bottom>b.top)
        clearance=Math.min(clearance,id==='tbtn'?b.left-btn.right:btn.left-b.right);
    }
    const tag=rect(phase==='expired'?'lastShot':'stakes');
    if(tag.width<=0 || tag.left<rect('clk').right || tag.bottom>b.bottom)
      throw Error('obstructed cue');
    max=Math.max(max,b.width);min=Math.min(min,b.width);
  }
  return {clearance,shift:max-min};
}"""

async def main():
    html = (Path(__file__).resolve().parents[1]/'src/index.html').read_text()
    async with async_playwright() as pw:
        b = await browser(pw)
        try:
            pg = await b.new_page()
            await pg.set_content(html.split('<script')[0])
            for width in [360,390,440,496,500,568,667,701,720,750,761,844,938,1024]:
                await pg.set_viewport_size({'width':width,'height':min(width,390)})
                m = await pg.evaluate(VIEW)
                print(width,m)
                assert m['clearance']>=0 and m['shift']<=1, (width,m)
        finally:
            await b.close()

if __name__ == '__main__':
    asyncio.run(main())
