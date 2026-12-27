"""Run all 2,000 takes on the shipped rigs. Compare poses after IK.

Only local joint rotations at fixed fractions of the overlay are used for
comparison. Actor IDs, limb lengths, faces and total duration are excluded.
"""
import asyncio
import os
from pathlib import Path
from lib import async_playwright, browser, serve


CHECK = r"""idx=>{
 const g=window.__g,player=g.roster.flat()[idx];
 const result=[];
 for(const card of g.responseCards(player)){
   const key=card.id+'/'+card.slot,track=[],fractions=[.17,.32,.48,.64,.81];
   const duration=g.db.by[card.clip].l-1;
   let frames=0;
   reactionTake(g,player,card,p=>{
     const b=p.A.body;
     p.face.update(1/60,b,p.A.look,true);
     if(!b.P.every(Number.isFinite)||!b.L.every(Number.isFinite)||
       !p.face.E.every(v=>Number.isFinite(v.x+v.y+v.z+v.w)))throw Error('Non-finite '+key);
     while(fractions.length && frames>=Math.round(fractions[0]*duration*2)){
       fractions.shift();
       for(let j=1;j<=13;j++){
         if(j===4 || j===5)continue; // Exclude gaze and head shape.
         const q=j*4,sign=b.L[q+3]<0?-1:1;
         for(let k=0;k<3;k++)track.push(Math.round(sign*b.L[q+k]*100));
       }
     }
     frames++;
   });
   if(fractions.length)throw Error('Short take '+key);
   result.push([key,track.join(),frames]);
 }
 return result;
}"""


async def main():
    serve(8988)
    async with async_playwright() as pw:
        client = await browser(pw)
        try:
            pg = await client.new_page(viewport={'width': 864, 'height': 540})
            pg.set_default_timeout(180000)
            errors = []
            pg.on('pageerror', lambda exc: errors.append(str(exc)))
            await pg.goto('http://127.0.0.1:8988/studio.html?player=7&reaction=1')
            await pg.wait_for_function("filmLoading.hidden || filmLoading.textContent.includes('失敗')")
            assert await pg.locator('#filmLoading').is_hidden(), errors
            assert await pg.locator('#filmReaction option').count() == 100
            await pg.evaluate('()=>filmPeak.click()')
            seen = {}
            total = 0
            for idx in range(20):
                takes = await pg.evaluate(CHECK, idx)
                assert len(takes) == 100
                for key, track, frames in takes:
                    assert track not in seen, (key, seen.get(track))
                    seen[track] = key
                    total += frames
                print(takes[0][0].split('/')[0], len(seen), total, flush=True)
            assert not errors, errors
            print('Different final joint trajectories', len(seen), 'sampled frames', total)
            folder = os.environ.get('REACTION_SHEETS')
            if folder:
                dest = Path(folder)
                dest.mkdir(parents=True, exist_ok=True)
                for actor in [7, 150]:
                    await pg.evaluate("""id=>{
                        filmWho.value=id;filmWho.onchange();
                        filmPeak.click();
                        document.querySelector("[data-c='4']").click()
                    }""", actor)
                    for frac in [.25, .61]:
                        await pg.evaluate("""async t=>{
                          filmProgress.value=Math.floor(t*+filmProgress.max);
                          filmProgress.oninput();
                          await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)
                        }""", frac)
                        await pg.screenshot(path=str(dest/f'{actor}-{int(frac*100)}.jpg'),quality=92)
        finally:
            await client.close()


if __name__ == '__main__':
    asyncio.run(main())
