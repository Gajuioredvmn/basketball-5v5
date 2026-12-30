"""Verify motion from the incoming pass through the first 100 ms of possession."""
import asyncio
import json
import os
from receive_low import SEED
from passing import CASES, START, SETUP
from play import G

# Test the same 12 m release in the attacking direction. A pass from
# +4.4 to -7.6 with frontcourt possession ends in a backcourt violation,
# so the following samples can silently measure a dead ball.
OUTLET = SETUP.replace("s*4.4,-2.6", "-s*4.4,-2.6").replace(
    "outlet:[-12,3]", "outlet:[12,3]"
).replace("fc:true", "fc:false,fcP:false,bcT:0,back:null")

MEASURE = """hz=>{
    const g=__g,q=g.teams[0][4],b=g.ball,dt=1/hz;
    let rel=-1,got=-1,kind,finish,post=[],live=true,jump=false;
    for(let i=0;i<2.58*hz;i++){
      if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
      g.tick(1,dt);
      if(g.S.phase!=='live' || g.S.poss!==0)live=false;
      if(rel<0 && b.state==='pass' && b.pass){rel=i;kind=b.pass.kind}
      if(rel<0)continue;
      if(kind==='oop' && got<0){
        if(q.action==='dunkcatch')jump=true;
        // A loose-ball pickup seconds later is not an alley-oop.
        // Keep failed timing and a missed grip as hard failures.
        if(jump && live && b.state==='loose' && b.pass?.rolled && b.pass.to===q){
          if(b.holder || q.oop || q.dunk || q.A.bl.on || q.A.fix || q.A.rim || q.noGrabT<.4)
            throw Error('Attached after a fumble '+q.model);
          return {dropped:true,model:q.model,hz,frame:i,contest:b.pass.con};
        }
        if(!live || b.holder===q && q.action!=='dunk')
          throw Error('Interrupted aerial catch '+[q.model,hz,i,q.action,b.state]);
      }
      if(b.holder===q && got<0)got=i;
      if(got<0)continue;
      if(i-got<Math.ceil(.10*hz)){
        const gap=[0,1].map(h=>{
          const a=[];q.A.palm(h,a);
          return Math.hypot(a[0]-b.pos.x,a[1]-b.pos.y,a[2]-b.pos.z);
        });
        post.push(+Math.min(...gap).toFixed(3));
      }
      if(b.shot?.shooter===q)finish=b.shot.kind;
      if(i-got>hz*(kind==='oop'?.33:.18))break;
    }
    return {live,hz,rel,got,kind2:kind,finish,post,near:post[0]};
}"""


async def main():
    os.environ['INIT']=SEED
    async with G(q='manual&fast&pr=.35&botinput&norender&seed=7', size=(540,290)) as g:
        assert (await g.ev(START))[0] == 'live'
        for hz in [60,30,120]:
            for kind in ['oop','chest','high','passB','lead','lookaway','behind','post','near','outlet']:
                for attempt in range(6):
                    if attempt:
                        await g.ev('n=>{resetRandom(n);__g.newGame();__g.S.introT=99}',7+101*attempt)
                    # Each catch draws its own numbers, whatever the plays before it used.
                    await g.ev('n=>resetRandom(n)',int(os.getenv('RSEED','7'))+101*attempt)
                    await g.ev(OUTLET if kind=='outlet' else SETUP, kind)
                    row = await g.ev(MEASURE, hz)
                    if not row.get('dropped'):
                        break
                    assert kind=='oop',row
                    print('Dropped at contact',row,flush=True)
                else:
                    raise AssertionError(('No loaded catch',row))
                row['kind'] = kind
                print(json.dumps(row), flush=True)
                assert row['got'] > row['rel'] >= 0, row
                assert row['kind2'] == CASES.get(kind, 'oop'), row
                assert row['near'] <= .170 and max(row['post']) < .225, row
                if kind == 'outlet':
                    assert row['live'],row
                if kind == 'oop':
                    assert row.get('finish') == 'dunk', row
        assert not g.err, g.err


if __name__ == '__main__':
    asyncio.run(main())
