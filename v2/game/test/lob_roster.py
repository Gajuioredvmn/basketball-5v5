"""Put each rig into the same cutting position in the live fast-break drill."""
from play import G
from lob import play_lob
import asyncio

SWAP = """index=>{
  const g=__g,t=+(index>=10),i=index%10;
  const a=g.roster[0],b=g.roster[t],who=b[i],other=a[4];
  for(const p of [who,other]) p.sid ??= p.num+100*p.team;
  [a[4],b[i]]=[who,other];
  [other.team,who.team]=[who.team,other.team];
  [other.role,who.role]=[who.role,other.role];
  return [who.model,who.num,who.canDunk];
}"""


async def main():
    async with G(q='lob&manual&fast&norender&seed=7',size=(844,390)) as game:
        rows=[]
        for i in range(20):
            model,num,eligible=await game.ev(SWAP,i)
            try:
                await game.ev('()=>{lobReset.click();__g.hud()}')
                assert await game.ev('()=>__g.teams[0][4].model') == model
                if not eligible:
                    print(model,'not eligible',flush=True)
                    continue
                async def launch():
                    assert await game.ev('()=>__g.teams[0][4].model') == model
                    assert await game.pg.locator('#callLob').inner_text() == f'空接 {num} 號'
                    await game.pg.keyboard.press('o')
                result=await play_lob(game,60,launch)
                rows.append(result)
                print(model,num,result,flush=True)
            finally:
                await game.ev(SWAP,i)
        # Every rig must launch, jump and catch. A chased alley-oop can still
        # miss the rim now and then (about one in eighty), so allow two misses.
        assert len(rows) == 20 and all(launch and jump and caught for launch,jump,caught,_ in rows)
        assert sum(points == 2 for *_,points in rows) >= 18, rows
        assert not game.err


if __name__ == '__main__':
    asyncio.run(main())
