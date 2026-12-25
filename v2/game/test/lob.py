"""Run the fast-break deep link, the reset button, and the return to 5v5."""
import asyncio
from play import G

CHECK = """hz=>{
  const g=__g, q=g.teams[0][4], b=g.ball;
  let launch=false,jump=false,caught=false;
  for(let i=0;i<hz*2.5;i++){
    g.tick(1,1/hz);
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
    if(b.state==='pass' && b.pass?.kind==='oop' && b.pass.to===q)launch=true;
    if(launch && q.action==='dunkcatch')jump=true;
    if(jump && b.holder===q && q.action==='dunk')caught=true;
    if(g.S.score[0])break;
  }
  return [launch,jump,caught,g.S.score[0]]
}"""


async def main():
    async with G(q='lob&manual&fast&norender&seed=7', size=(844,390)) as game:
        page = game.pg
        for i, hz in enumerate((60, 60, 30, 30)):
            if i:
                await page.locator('#lobReset').click()
            await game.ev('()=>{__g.tick(20);__g.hud()}')
            assert await page.locator('#callLob').inner_text() == '空接 34 號'
            if i % 2:
                await page.keyboard.press('o')
            else:
                await page.locator('#callLob').click()
            result = await game.ev(CHECK,hz)
            print(hz, result, flush=True)
            assert result == [True,True,True,2]
        await page.locator('#lobReset').click()
        await page.keyboard.press('p')
        await page.locator('#quit').click()
        assert await page.locator('#title').is_visible()
        await game.ev('()=>{__g.newGame();__g.tick(3);__g.hud()}')
        assert await game.ev('()=>__g.S.phase') == 'intro'
        assert await page.locator('#lobReset').is_hidden()
        assert await page.locator('#lobStart').is_hidden()
        assert not game.err


if __name__ == '__main__':
    asyncio.run(main())
