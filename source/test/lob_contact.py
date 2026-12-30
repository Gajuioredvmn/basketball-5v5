"""Live 5v5 alley-oops. Measure both skinned hands for 100 ms after the catch."""
import asyncio
import os

from lob_roster import SWAP
from passing import START, SETUP
from play import G
from receive_low import SEED


CHECK = """hz=>{
  const g=__g,q=g.teams[0][4],b=g.ball,dt=1/hz;
  const palm=[],pad=[],prev=[[],[]],v=[];
  let launch=false,jump=false,got=-1,release=-1,peak=0,step=0,previous,tips=0;
  for(let i=0;i<hz*2.55;i++){
    g.tick(1,dt);
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
    if(b.state==='pass' && b.pass?.kind==='oop' && b.pass.to===q)launch=true;
    if(launch && q.action==='dunkcatch')jump=true;
    // lobMiss rolls once, at actual hand contact. A failed grip or
    // late jump without that roll must still fail, even on a loose ball.
    if(jump && got<0 && b.state==='loose' && b.pass?.to===q && b.pass.rolled){
      if(b.holder || q.oop || q.dunk || q.A.bl.on || q.A.fix || q.A.rim || q.noGrabT<.4)
        throw Error('Stale lob attachment after a fumble '+q.model);
      return {model:q.model,hz,dropped:true,contest:b.pass.con};
    }
    if(jump && got<0 && b.holder===q && q.action==='dunk')got=i;
    if(got<0 && g.S.phase!=='live')throw Error('Interrupted lob to '+q.model);
    if(got>=0 && release<0 && b.holder!==q)release=i;
    const z=b.pos,a=q.A;
    if(q.dunk?.guiding){
      if(b.holder || b.state!=='pass')throw Error('Premature possession');
      const pad=Math.min(a.handContact(0,[],null,z),a.handContact(1,[],null,z));
      if(Math.abs(pad-.12)>.010)throw Error('Lost fingertip contact '+q.model+' '+pad);
      tips++;
    }
    if(jump && (got<0 || (i-got<hz*.1 && release<0))){
      let r=Infinity,d=Infinity;
      for(let h=0;h<2;h++){
        const p=prev[h];
        a.palm(h,v);
        if(got>=0){
          peak=Math.max(peak,Math.hypot(v[0]-p[0],v[1]-p[1],v[2]-p[2])/dt);
          d=Math.min(d,Math.hypot(z.x-v[0],z.y-v[1],z.z-v[2]));
          r=Math.min(r,a.handContact(h,[],null,z));
        }
        p[0]=v[0];p[1]=v[1];p[2]=v[2];
      }
      if(got>=0){
        if(previous)step=Math.max(step,z.distanceTo(previous)/dt);
        previous=z.clone();
        palm.push(Math.round(1000*d));
        pad.push(Math.round(1000*(r-.12)));
      }
    }
    if(g.S.score[0] || (release>=0 && i-release>hz*.5))break;
  }
  return {model:q.model,hz,got,release,peak,step,palm,pad,tips,points:g.S.score[0]};
}"""


async def catch_cut(game,drill,hz,i,check=CHECK):
    """Use a new play only for a confirmed, released loose-ball fumble."""
    for attempt in range(6):
        seed=7+i+101*attempt
        await game.ev('n=>{resetRandom(n);__g.newGame();__g.S.introT=99}',seed)
        await game.ev(drill,'oop')
        row=await game.ev(check,hz)
        if not row.get('dropped'):
            return row
        print('Dropped at contact',seed,row,flush=True)
    raise AssertionError(('No loaded catch',row))


async def main():
    os.environ['INIT']=SEED
    async with G(port=8833,q='manual&fast&pr=.35&botinput&norender&seed=7',size=(844,390)) as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)',timeout=110000)
        # Starting at 120 Hz also exercises turn-in offsets left over from warmup.
        for hz in (120,30,60):
            rows=[]
            for i in range(20):
                model,_,eligible=await game.ev(SWAP,i)
                try:
                    assert eligible,model
                    for side in (1,-1):
                        drill=SETUP.replace('const s=S.attack[0];',f'const s={side};S.attack=[s,-s];')
                        drill=drill.replace('s*4.4,-2.6','s*4.4,-2.6*s').replace('h.pos.z+z','h.pos.z+s*z')
                        row=await catch_cut(game,drill,hz,i)
                        assert row['model']==model,row
                        rows.append(dict(row,side=side))
                finally:
                    await game.ev(SWAP,i)
            assert len({(r['model'],r['side']) for r in rows})==40
            # These are unobstructed cuts. A legitimate miss at the rim is fine.
            for r in rows:
                assert r['release']>r['got']>=0 and len(r['pad'])==hz//10,r
                assert r['palm'][0]<=170 and max(r['palm'])<225,r
                assert min(r['pad'])>=-10 and max(r['pad'])<=10,r
                # A stale clearance offset could move the ball backwards
                # by 217 mm in a single 120 Hz tick after the catch.
                assert r['step']<11 and r['peak']<17,r
            assert any(r['tips'] for r in rows)
            print(hz,'Hz',len(rows),'catches, pad range (mm)',
                  min(min(r['pad']) for r in rows),max(max(r['pad']) for r in rows),
                  'peak palm speed (m/s)',round(max(r['peak'] for r in rows),2),
                  'made',sum(r['points']==2 for r in rows),flush=True)
        # Transfer possession during the brief fingertip phase. The cutter
        # must immediately release the animated ball and the rim constraint.
        # A direct two-palm catch can complete inside one tick. Require
        # two separate interruptions of a real fingertip-only interval.
        checks=0
        for seed in range(7,15):
            await game.ev('n=>{resetRandom(n);__g.newGame();__g.S.introT=99}',seed)
            await game.ev(SETUP,'oop')
            phase=await game.ev("""()=>{
              const g=__g,q=g.teams[0][4],guard=g.teams[1][0],b=g.ball;
              for(let i=0;i<220;i++){
                g.tick(1,1/120);
                if(q.dunk?.guiding){
                  const dist=Math.min(q.A.handContact(0,[],null,b.pos),
                                      q.A.handContact(1,[],null,b.pos));
                  if(b.holder || b.state!=='pass' || Math.abs(dist-.12)>.01)
                    throw Error('Not a supported tip');
                  g.giveBall(guard,'steal');
                  if(b.holder!==guard || q.A.bl.on || q.A.fix || q.A.rim || q.dunk || q.oop)
                    throw Error('Stale attachment on interrupted alley-oop');
                  return 'interrupted';
                }
                if(b.holder===q && q.action==='dunk')return 'loaded';
                if(b.state==='loose' && b.pass?.rolled)return 'fumbled';
              }
              throw Error('Missing catch attempt');
            }""")
            print(seed,phase,flush=True)
            checks+=phase=='interrupted'
            if checks==2:
                break
        assert checks==2
        assert not game.err,game.err


if __name__=='__main__':
    asyncio.run(main())
