"""Measure the palms and skinned pads after a contested bounce pass.

Set FRESH_120=1 or FRESH_144=1 to start the mirror drill directly at that
rate. This exercises a different approach and turn for the same roster.
Set LOW_ROSTER=1 to repeat the bounce drill with all 20 players per rate.
Set UPPER_CATCH=1 in a fresh process for chest passes and moving cuts.
Set UPPER_ROSTER=1 to rotate all 20 receivers on both sides at each rate.
"""
import asyncio
import json
import os
from math import ceil
from itertools import product
from lob_roster import SWAP
from passing import START, SETUP
from play import G

# Repeat the same pass and the same handoff from reach to hold on each build.
SEED = """window.resetRandom=(seed=7)=>{
  let s=seed*7919+1;
  Math.random=()=>{
    s=(s+0x6D2B79F5)|0;
    let t=Math.imul(s^s>>>15,1|s);
    t=t+Math.imul(t^t>>>7,61|t)^t;
    return ((t^t>>>14)>>>0)/4294967296;
  };
};resetRandom()"""

TRACE = """([hz,seed])=>{
  resetRandom(seed);
  const g=__g,q=g.teams[0][4],b=g.ball,dt=1/hz;
  for(const p of g.teams.flat()){
    const a=p.A;
    if(a.seat || a.fold || a.fw || a.sl) throw Error('Bench pose on court: '+p.model);
  }
  let got=-1,kind,bounced=false,loose=false;
  const palm=[],pad=[],settling=[];
  let peak=0,handPeak=0,previous;
  const palms=[[],[]],fingers=[[],[]],wrists=[[],[]];
  let fingerPeak=0,rollPeak=0;
  for(let i=0;i<2.58*hz;i++){
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    g.tick(1,dt);
    if(g.S.phase!=='live')throw Error('Interrupted catch: '+q.model+' '+g.S.phase+' at '+i);
    if(b.state==='pass'&&b.pass){
      kind=b.pass.kind;
      if(b.pass.bounced)bounced=true;
    }
    if(!kind)continue;
    if(got<0 && b.state==='loose')loose=true;
    if(b.holder===q && got<0)got=i;
    if(got<0)continue;
    if(i-got<Math.ceil(.10*hz)){
      if(b.holder!==q)throw Error('Lost possession during the catch');
      if(previous)peak=Math.max(peak,b.pos.distanceTo(previous)/dt);
      else previous=b.pos.clone();
      previous.copy(b.pos);
      const a=q.A;
      const dist=[0,1].map(h=>{
        const v=[],p=palms[h];a.palm(h,v);
        // Both hands, including a trailing guide that has yet to meet the
        // ball. An empty grasp could previously snap to full curl in 8 ms.
        const {fp,D}=a.body,f=fingers[h],w=wrists[h],j=h?52:36;
        if(f.length){
          for(let k=0;k<12;k++)fingerPeak=Math.max(fingerPeak,Math.abs(f[k]-fp[h][k])/dt);
          let dot=0;
          for(let k=0;k<4;k++)dot+=w[k]*D[j+k];
          rollPeak=Math.max(rollPeak,2*Math.acos(Math.min(1,Math.abs(dot)))/dt);
        }
        for(let k=0;k<12;k++)f[k]=fp[h][k];
        for(let k=0;k<4;k++)w[k]=D[j+k];
        if(p.length)handPeak=Math.max(handPeak,Math.hypot(v[0]-p[0],v[1]-p[1],v[2]-p[2])/dt);
        p[0]=v[0];p[1]=v[1];p[2]=v[2];
        return Math.hypot(v[0]-b.pos.x,v[1]-b.pos.y,v[2]-b.pos.z);
      });
      const near=Math.min(a.handContact(0,[],null,b.pos),a.handContact(1,[],null,b.pos));
      palm.push(Math.round(1000*Math.min(...dist)));
      pad.push(Math.round(1000*(near-.12)));
    }
    // A second hand often joins after the first 100 ms. Do not count
    // a freely released dribble or a subsequent action as a held catch.
    if(i-got>hz*.18)break;
    if(i-got>=Math.ceil(.10*hz) && b.holder===q){
      const a=q.A;
      if(a.receiveT>0 && a.bl.m==='hold' && !a.bl.fly && !a.an.act && !a.an.air){
        const d=Math.min(a.handContact(0,[],null,b.pos),a.handContact(1,[],null,b.pos));
        settling.push(Math.round((d-.12)*1000));
      }
    }
  }
  return {model:q.model,kind,got,bounced,loose,palm,pad,peak:+peak.toFixed(2),handPeak:+handPeak.toFixed(2),
    settling,fingerPeak:+fingerPeak.toFixed(2),rollPeak:+rollPeak.toFixed(2)}
}"""


async def main():
    os.environ['INIT']=SEED
    async with G(port=8879,q='manual&fast&pr=.35&botinput&norender&seed=7',size=(844,390)) as g:
        assert (await g.ev(START))[0]=='live'
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)', timeout=110000)
        roster=os.environ.get('UPPER_ROSTER')=='1'
        upper=roster or os.environ.get('UPPER_CATCH')=='1'
        low_roster=not upper and os.environ.get('LOW_ROSTER')=='1'
        rates=(120,) if os.environ.get('FRESH_120')=='1' else (30,60,120)
        if os.environ.get('FRESH_144')=='1':
            rates=(144,)
        for hz in rates:
            rows=[]
            # Keep the original order in the short and low-pass drills.
            slots=[4,0] if upper else [4,0,1,2]
            if roster or low_roster or (not upper and hz==30):
                slots=[4,0,1,2,3,*range(5,20)]
            kinds=('chest','lead') if upper else ('passB',)
            for i in slots:
                model,_,_=await g.ev(SWAP,i)
                try:
                    for kind,side in product(kinds,(1,-1)):
                        await g.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",7+i)
                        drill=SETUP.replace('const s=S.attack[0];',f'const s={side};S.attack=[s,-s];')
                        drill=drill.replace('s*4.4,-2.6','s*4.4,-2.6*s').replace('h.pos.z+.2','h.pos.z+.2*s')
                        await g.ev(drill,kind)
                        r=await g.ev(TRACE,[hz,7+i])
                        assert r['model']==model and r['kind']==('passC' if kind=='chest' else kind),r
                        assert bool(r['bounced'])==(kind=='passB'),r
                        print(json.dumps(dict(r,hz=hz,side=side,i=i)),flush=True)
                        rows.append(dict(r,side=side))
                finally:
                    await g.ev(SWAP,i)
            # Each drill starts with a clear lane and an intended
            # receiver. Dropping a hard catch must not hide its measurements.
            if roster:
                assert len({(r['model'],r['kind'],r['side']) for r in rows})==80
            if low_roster:
                assert len({(r['model'],r['side']) for r in rows})==40
            missed=[r for r in rows if r['got']<0 or r['loose'] or not r['palm']]
            assert not missed, missed
            for r in rows:
                assert len(r['palm'])==ceil(.1*hz) and r['palm'][0]<=170,r
                if upper:
                    # Check the grip after contact separately. A lateral
                    # pass used to travel through the guiding fingers as
                    # the second hand closed, even with a legal first touch.
                    assert min(r['pad'])>=-40 and max(r['pad'])<=25,r
                    assert min(r['pad'][1:])>=-25,r
                else:
                    assert max(r['pad'])<=30 and min(r['pad'])>=-50,r
            if not upper:
                # A finger that toggles between an open hand and full curl in
                # one frame breaks this bound at every tested rate. Measure
                # the end result, not just the pose requested before contact.
                for r in rows:
                    assert r['fingerPeak']<=22,r
                    # In the seeded mirror sequence both arms are still
                    # opening on the rise. The loaded hand must stay on
                    # the ball at 150–167 ms even if the guide pulls away.
                    if not low_roster and rates[0]==30:
                        assert r['rollPeak']<=24,r
                        assert r['settling'] and all(-20<=d<=12 for d in r['settling']),r
            if low_roster:
                # A legal palm distance can conceal fingers inside the ball.
                # Check that frame separately from the following knee rise.
                for r in rows:
                    assert r['pad'][0]>=-20,r
                    assert min(r['pad'][1:])>=-20 and max(r['pad'])<=12,r
                    assert r['peak']<=15 and r['handPeak']<=12,r
            if not upper and not low_roster and hz==120 and rates[0]==30:
                # Check the second tick separately after a low pass.
                # A second full arm swing here can more than double
                # penetration even when the initial contact is clean.
                for r in rows:
                    assert r['pad'][1]>=-20 and r['handPeak']<=12,r
            if hz==30 and not upper:
                # A palm inside the catch radius can still leave daylight at
                # the surface. Include the first contact on both sides.
                assert all(max(r['pad'])<=10 for r in rows), [r for r in rows if max(r['pad'])>10]
                assert all(max(r['palm'])<=180 for r in rows), [r for r in rows if max(r['palm'])>180]
                # Original two low, one-hand traps: palm peaks 198 and 221 mm.
                # Check the contact frame as well as the supporting hand after it.
                # q7 and q4 coming off the bench (roster slots 8 and 16)
                # must also have both arms available for the first pass.
                for index in (3,6,16,32):
                    r=rows[index]
                    assert r['palm'] and max(r['palm'])<=175 and max(r['pad'][1:])<=10,r
            print(hz,'Hz',len(rows),'caught, peak palm / positive gap after handoff (mm)',
                  max(max(r['palm']) for r in rows),max(max(r['pad'][1:]) for r in rows))
        assert not g.err,g.err


if __name__=='__main__':
    asyncio.run(main())
