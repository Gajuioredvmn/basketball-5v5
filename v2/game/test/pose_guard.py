"""Post-IK joint checks for ten active players on either side of a pick.

Run once per club pair with CLUBS=0,1 etc. Set POSE_ROSTER=1 to rotate
everyone into both defensive roles. SCREEN_VIEW is in CSS pixels. Game
time steps are simulated. This is not a device performance measurement.
"""
import asyncio
import json
import os
from pathlib import Path
import subprocess

from ball_screen import PLAY, SEED, START, G


# Keep the diagnostic code out of the game bundle. Install fresh measurement
# state per possession so a new lineup doesn't count as a frame of animation.
def sampler():
    bundle = """
    import {buildSync} from 'esbuild';
    const result=buildSync({entryPoints:['test/pose_scan.js'],
      bundle:true, format:'iife', write:false});
    process.stdout.write(result.outputFiles[0].text);
    """
    return subprocess.check_output(
        ['node', '--input-type=module', '-e', bundle],
        cwd=Path(__file__).resolve().parents[1], text=True)


ROTATE = """([i,slot])=>{
  const g=__g,a=g.roster[1],b=g.roster[+(i>=10)],k=i%10;
  const u=b[k],v=a[slot];
  for(const p of [u,v])p.sid??=p.num+100*p.team;
  [b[k],a[slot]]=[v,u];
  [u.team,v.team]=[v.team,u.team];
  [u.role,v.role]=[v.role,u.role];
  return u.model;
}"""


def scenario(i, slot):
    s = -1 if (i%2 == 0) == (slot == 4) else 1
    hz = ([120,60,144,240,30] if slot == 0 else [30,240,60,144,120])[i%5]
    wing = -s if i%3 != 1 else s
    mode = 'pop' if slot == 4 and (i+slot)%3 == 0 else 'turn'
    return [s, hz, wing, mode, ['switch','drop','hedge'][(i+slot)%3]]


def verify(results):
    # Do not silently pass with an empty defense, untested wrists, a
    # missing pose callback or a guard that has stopped running entirely.
    issues = []
    seen = set()
    metrics = {}
    for row in results:
        r = row['report']
        model = row['model']
        seen.add(model)
        assert r['n'] and r['frame'] and r['defenders'] > 0, row
        for suffix in ('/L','/R'):
            assert r['sides'].get(model+suffix, 0) >= .8*r['frame'], row
        assert r['defs']['wrist']['n'] == 2*r['n'], row
        for name, values in r['defs'].items():
            stats = metrics.setdefault(name, [0,0,999,-999,None])
            stats[0] += values['bad']
            stats[1] += values['n']
            stats[2] = min(stats[2],values['lo'])
            stats[3] = max(stats[3],values['hi'])
            if values['bad'] and (not stats[4] or values['worst'] > stats[4][0]):
                stats[4] = [values['worst'], values['ex'],row['index'],row['slot']]
    assert len(seen)*2 == len(results)
    assert sum(r['report']['braces'] for r in results) > 0
    print('possessions',len(results),'defenders',len(seen),'player frames',
          sum(r['report']['n'] for r in results))
    # The pole is undefined for a straight arm, and the upper arm may
    # swivel across the body during a wrap pass. Test the defensive pose
    # envelope only while defending, alongside the general joint stops.
    required = ('elbow','wrist','deviation','neckTurn','neckSide','neckTilt',
                'trunkSide','trunkTurn','trunkTilt','knee','kneeReverse','kneeSide',
                'finger','tip','thumb','guardElbow','guardPalm','guardPole',
                'guardPron','guardRoll','forearmAxis','defensiveStep')
    for name in required:
        assert name in metrics, ('missing samples',name)
    for name, values in sorted(metrics.items()):
        bad, count, lo, hi, worst = values
        print(f'{name} {bad}/{count} flagged, observed [{lo:.1f}, {hi:.1f}]', worst or '')
        # Triple threat is contextual, so it is not guaranteed in every
        # lineup. Never ignore a broken pad or joint when it is sampled.
        if (name in required or name in ('triplePads','tripleRoll')) and bad:
            issues.append((name, bad, worst))
    assert not issues, issues


async def main():
    os.environ['INIT'] = SEED
    view = tuple(map(int,os.getenv('SCREEN_VIEW','915,412').split(',')))
    library = sampler()
    results = []
    indices = range(20) if os.getenv('POSE_ROSTER') else (0,3,8,15)
    async with G(port=9385,size=view,q='manual&fast&botinput&norender&pr=1&seed=7') as game:
        assert (await game.ev(START))[0] == 'live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=180000)
        for i in indices:
            for slot in (0,4):
                model = await game.ev(ROTATE,[i,slot])
                await game.ev('''()=>{
                  resetRandom(4);__g.newGame();__g.S.introT=99;
                  __g.renderer.render=()=>{};
                }''')
                await game.pg.add_script_tag(content=library)
                args = scenario(i,slot)
                play = await game.ev(PLAY,args)
                report = await game.ev('poseReport()')
                row = dict(index=i,slot=slot,model=model,params=args,report=report)
                results.append(row)
                print(json.dumps(row,ensure_ascii=False),flush=True)
                assert play['active'] and play['ready'], play
                assert await game.ev('slot=>__g.teams[1][slot].model',slot) == model
                await game.ev(ROTATE,[i,slot])
        assert not game.err, game.err
    verify(results)


if __name__ == '__main__':
    asyncio.run(main())
