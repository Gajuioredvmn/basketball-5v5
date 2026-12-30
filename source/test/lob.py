"""Run the fast-break deep link, the reset button, and the return to 5v5."""
import asyncio
import os
from play import G

CHECK = """([hz,retryMiss])=>{
  const g=__g, q=g.teams[0][4], b=g.ball;
  let launch=false,jump=false,caught=false;
  for(let i=0;i<hz*2.5;i++){
    g.tick(1,1/hz);
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
    if(b.state==='pass' && b.pass?.kind==='oop' && b.pass.to===q)launch=true;
    if(launch && q.action==='dunkcatch')jump=true;
    if(jump && !caught && b.state==='loose' && b.pass?.to===q && b.pass.rolled){
      if(b.holder || q.oop || q.dunk || q.A.bl.on || q.A.rim || q.A.fix || q.noGrabT<.4 || g.S.score[0])
        throw Error('incomplete loose-ball transition');
      return {dropped:true,model:q.model,contest:b.pass.con};
    }
    if(jump && b.holder===q && q.action==='dunk')caught=true;
    if(g.S.score[0])break;
    // A clean connection can still lead to a missed dunk. Require an
    // actual loaded release recorded as a miss, not a lost possession,
    // timeout, missing score or the finisher failing to catch.
    if(retryMiss && caught && b.shot?.shooter===q && b.shot.kind==='dunk' &&
       b.shot.make===false && b.missed && b.holder!==q){
      return {miss:true,model:q.model,release:b.state,contest:b.shot.cd};
    }
  }
  return [launch,jump,caught,g.S.score[0]]
}"""


async def play_lob(game, hz, launch, retry_miss=False):
    # A real fumble is a separate outcome. Check it at first touch,
    # before the offense can score on a recovery. Then reset the drill
    # for the same finisher and control to test the full dunk as well.
    for attempt in range(6):
        if attempt:
            await game.ev('()=>{lobReset.click();__g.hud()}')
        await launch()
        result = await game.ev(CHECK,[hz,retry_miss])
        if not isinstance(result,dict):
            return result
        if result.get('miss'):
            assert retry_miss and result['release'] in ('shot','loose'),result
            print('Missed dunk after the catch',hz,result,flush=True)
            continue
        assert result['dropped'] and 0<=result['contest']<=1, result
        print('Dropped at contact',hz,result,flush=True)
    raise AssertionError(('No loaded catch',hz,result))


async def main():
    # The URL selects the drill. It does not seed the in-game miss
    # roll. Use the same deterministic stream as the passing drills,
    # while lob_roster still covers fumbles and contested misses.
    from receive_low import SEED
    os.environ['INIT']=SEED
    async with G(q='lob&manual&fast&norender&seed=7', size=(844,390)) as game:
        page = game.pg
        for i, hz in enumerate((60, 60, 30, 30)):
            if i:
                await page.locator('#lobReset').click()
            async def launch():
                await game.ev('()=>{__g.tick(20);__g.hud()}')
                assert await page.locator('#callLob').inner_text() == '空接 34 號'
                if i % 2:
                    await page.keyboard.press('o')
                else:
                    await page.locator('#callLob').click()
            await game.ev('n=>resetRandom(n)',7+i)
            result = await play_lob(game,hz,launch,retry_miss=True)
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
