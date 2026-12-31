"""Measure the palms and skinned pads after a contested bounce pass.

Set FRESH_120=1 or FRESH_144=1 to start the mirror drill directly at that
rate. This exercises a different approach and turn for the same roster.
Set LOW_ROSTER=1 to repeat the bounce drill with all 20 players per rate.
Set UPPER_CATCH=1 in a fresh process for chest passes and moving cuts.
Set UPPER_ROSTER=1 to rotate all 20 receivers on both sides at each rate.
Use CATCH_HZ=240 to check a fresh 240 Hz session.
CATCH_SPLIT=1 checks the first visible frame after advanceSim substeps.
CATCH_VIEW=915,412 selects a different landscape viewport.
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

TRACE = """([hz,seed,watch=false,stance=null])=>{
  resetRandom(seed);
  const g=__g,q=g.teams[0][4],b=g.ball,dt=1/hz;
  for(const p of g.teams.flat()){
    const a=p.A;
    if(a.seat || a.fold || a.fw || a.sl) throw Error('Bench pose on court: '+p.model);
  }
  let got=-1,kind,bounced=false,loose=false,before=Infinity;
  let drift=0,lag=0;
  const guard=g.teams[1][1],hold=stance==='plant';
  const x=guard.pos.x,z=guard.pos.z,face=-g.S.attack[0]*Math.PI/2;
  const palm=[],pad=[],settling=[],push=[[],[]];
  let swing=0,angle=0,entry=0;
  const approach=[[],[]];
  let peak=0,handPeak=0,previous;
  const palms=[[],[]],fingers=[[],[]],wrists=[[],[]];
  let fingerPeak=0,rollPeak=0;
  for(let i=0;i<2.58*hz;i++){
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    if(hold){
      // Repeat the same offer, with the high contest planted at
      // its starting spot. The flight, hands and collision tests
      // still run. This second rep must reach the intended player.
      g.setPos(guard,x,z,face);
      guard.vel.set(0,0,0);guard.handsUp=.6;
    }
    const live=b.state==='pass' && b.pass;
    const read=live && guard.lane?.ps===live && guard.lane;
    g.tick(1,dt);
    if(stance==='live' && live?.bounce && live.to===q && live.bounced && got<0){
      // Only a measured touch by this defender justifies a second
      // rep. A missed catch or a rebound off the receiver never does.
      const cut=read?.hit || guard.lane?.ps===live && guard.lane.hit;
      const tip=b.poke?.pass && b.poke.defender===guard && live.deflected;
      const take=b.holder===guard && [0,1].some(h=>
        Math.abs(guard.A.handContact(h,[],null,b.pos)-.12)<=.018);
      const how=live.carom===guard?'body':cut?'trap':tip?'tip':take?'steal':null;
      if(how)return {model:q.model,kind:live.kind,stopped:how,at:i};
    }
    if(g.S.phase!=='live')throw Error('Interrupted catch: '+q.model+' '+g.S.phase+' at '+i);
    // A change in the guard's stance can flip the outside shoulder
    // during the push. Measure the live hand, including the release.
    if(!kind && i>hz*.16){
      const a=g.teams[0][0].A;
      for(let h=0;h<2;h++){
        const v=a.palm(h,[]),p=push[h];
        if(p.length)swing=Math.max(swing,Math.hypot(v[0]-p[0],v[1]-p[1],v[2]-p[2])/dt);
        push[h]=v;
      }
    }
    if(b.state==='pass'&&b.pass){
      kind=b.pass.kind;
      if(b.pass.bounced)bounced=true;
      if(kind==='passB'){
        const m=g.drawBall(dt);
        drift=Math.max(drift,Math.hypot(m[12]-b.pos.x,m[14]-b.pos.z));
        lag=Math.max(lag,Math.abs(m[13]-b.pos.y));
      }
      if(watch && b.pass.to!==q)throw Error('Wrong receiver');
      if(watch && b.pass.T-b.pass.t<.14){
        // A wrist can cross the leather on the final free frame.
        for(let h=0;h<2;h++){
          const d=q.A.handContact(h,[],null,b.pos)-.12;
          before=Math.min(before,d);
          if(d<.012 && palms[h].length){
            const v=q.A.palm(h,[]),p=palms[h];
            handPeak=Math.max(handPeak,Math.hypot(v[0]-p[0],v[1]-p[1],v[2]-p[2])/dt);
          }
        }
      }
    }
    if(!kind)continue;
    if(got<0 && b.state==='loose')loose=true;
    if(b.holder===q && got<0)got=i;
    if(got<0){
      // Start on the last free frame. Don't mix the approach with
      // the post-catch peak when reporting the low-bounce drill.
      if(watch && b.state==='pass')for(let h=0;h<2;h++)q.A.palm(h,palms[h]);
      if(bounced || kind==='lookaway')for(let h=0;h<2;h++)q.A.palm(h,approach[h]);
      continue;
    }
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
      if(i===got && (bounced || kind==='lookaway')){
        // Rotate the rig's inward palm normal (local -Y) by the solved
        // hand quaternion. A near sphere can still hit the back of the hand.
        const h=+(dist[1]<dist[0]),p=palms[h],j=h?52:36;
        const [x,y,z,t]=a.body.D.subarray(j,j+4);
        const cosine=((b.pos.x-p[0])*2*(t*z-x*y)+(b.pos.y-p[1])*(2*(x*x+z*z)-1)
          -(b.pos.z-p[2])*2*(t*x+y*z))/dist[h];
        angle=Math.round(Math.acos(Math.min(1,Math.max(-1,cosine)))*180/Math.PI);
        for(let j=0;j<2;j++){
          const v=palms[j],u=approach[j];
          if(u.length)entry=Math.max(entry,Math.hypot(v[0]-u[0],v[1]-u[1],v[2]-u[2])/dt);
        }
      }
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
  return {before:Math.round(before*1000),model:q.model,kind,got,bounced,loose,palm,pad,peak:+peak.toFixed(2),handPeak:+handPeak.toFixed(2),
    drift:Math.round(drift*1000),lag:Math.round(lag*1000),settling,angle,entry:+entry.toFixed(2),swing:+swing.toFixed(2),fingerPeak:+fingerPeak.toFixed(2),rollPeak:+rollPeak.toFixed(2)}
}"""


def wing(side):
    drill=SETUP.replace('const s=S.attack[0];',f'const s={side};S.attack=[s,-s];')
    return drill.replace('s*4.4,-2.6','s*4.4,-2.6*s').replace('h.pos.z+.2','h.pos.z+.2*s')


async def main():
    os.environ['INIT']=SEED
    view=tuple(map(int,os.environ.get('CATCH_VIEW','844,390').split(',')))
    async with G(port=8879,q='manual&fast&pr=.35&botinput&norender&seed=7',size=view) as g:
        assert (await g.ev(START))[0]=='live'
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>!!p.A)', timeout=110000)
        roster=os.environ.get('UPPER_ROSTER')=='1'
        upper=roster or os.environ.get('UPPER_CATCH')=='1'
        low_roster=not upper and os.environ.get('LOW_ROSTER')=='1'
        rates=(120,) if os.environ.get('FRESH_120')=='1' else (30,60,120)
        if os.environ.get('FRESH_144')=='1':
            rates=(144,)
        if os.getenv('CATCH_HZ'):
            rates=tuple(map(int,os.environ['CATCH_HZ'].split(',')))
        for hz in rates:
            if os.environ.get('CATCH_SPLIT')=='1':
                await g.ev('n=>{window.SUB=n}',ceil(1/hz/.0225))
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
                        await g.ev(wing(side),kind)
                        state='live' if kind=='passB' else None
                        r=await g.ev(TRACE,[hz,7+i,False,state])
                        if 'stopped' in r:
                            assert r['model']==model and r['kind']==kind and kind=='passB',r
                            print('guard contact',model,side,hz,r['stopped'],r['at'],flush=True)
                            await g.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",7+i)
                            await g.ev(wing(side),kind)
                            repeat=await g.ev(TRACE,[hz,7+i,False,'plant'])
                            repeat['contest']=r['stopped']
                            r=repeat
                        assert r['model']==model and r['kind']==('passC' if kind=='chest' else kind),r
                        assert bool(r['bounced'])==(kind=='passB'),r
                        if kind=='passB':
                            assert r['drift']<=1 and r['lag']<=60,r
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
                    # A fingertip graze from the back of the hand is not
                    # a catch. Verify the inward normal and follow-through
                    # on every refresh rate, not only the 30 Hz sample.
                    assert r['angle']<90 and r['entry']<=12,r
                    assert max(r['palm'])<=180,r
                    # A far finger used to cross the surface by 18 mm
                    # on the first frame even as the other hand held
                    # a clean grip (roster order, mirrored 240 Hz run).
                    assert min(r['pad'])>=-12 and max(r['pad'])<=12,r
                    assert r['peak']<=15 and r['handPeak']<=12 and r['swing']<=15,r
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
