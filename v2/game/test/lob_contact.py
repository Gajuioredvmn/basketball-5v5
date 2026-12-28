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
                        await game.ev('n=>{resetRandom(n);__g.newGame();__g.S.introT=99}',7+i)
                        drill=SETUP.replace('const s=S.attack[0];',f'const s={side};S.attack=[s,-s];')
                        drill=drill.replace('s*4.4,-2.6','s*4.4,-2.6*s').replace('h.pos.z+z','h.pos.z+s*z')
                        await game.ev(drill,'oop')
                        row=await game.ev(CHECK,hz)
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
        await game.ev('()=>{resetRandom(7);__g.newGame();__g.S.introT=99}')
        await game.ev(SETUP,'oop')
        assert await game.ev("""()=>{
          const g=__g,q=g.teams[0][4],guard=g.teams[1][0];
          for(let i=0;i<220;i++){
            g.tick(1,1/120);
            if(!q.dunk?.guiding)continue;
            g.giveBall(guard,'steal');
            return g.ball.holder===guard && !q.A.bl.on && !q.A.fix && !q.A.rim && !q.dunk;
          }
          return false;
        }"""),'Interrupted alley-oop'
        assert not game.err,game.err


if __name__=='__main__':
    asyncio.run(main())
