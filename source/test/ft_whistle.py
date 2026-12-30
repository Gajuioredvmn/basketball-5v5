"""From an actual bonus whistle, through the face cut, to a playable free throw.

The return pass can start in dead ball and finish during free throw setup.
Calling startFT directly does not exercise the first half of this handoff.
"""
import asyncio
from itertools import product
import json
import os
from reach_contact import G, REACH, SEED, START

BEFORE, _, _ = REACH.partition("  return {hz,seed,offset")
BRIDGE = BEFORE.replace('S.poss=1;', 'S.poss=1;S.teamFouls[0]=4;') + r"""
  if(!S.next?.ft || S.phase!=='dead')return null;
  for(const a of g.players)a.scripted=null;
  const dt=1/hz, lead=S.rb.r;
  window.SUB=window.splitDelivery && hz<=40 ? 2 : 1;
  const contact=a=>Math.round(1000*(Math.min(a.handContact(0,[],null,b.pos),
                                             a.handContact(1,[],null,b.pos))-.12));
  let last,stages=[],pass=0,carry=0,serve=0,up=0,receive=null,lowest=10,cut=0;
  let release=null,airtime=0;
  // A 30 Hz render may include one simulation step of free flight.
  // Sample the actual launch before the second step moves the ball.
  const drops=g.players.map(p=>{
    const a=p.A,drop=a.drop;
    a.drop=function(...args){
      if(S.rb?.st==='pass' && S.rb.h===p && b.holder===p)release=contact(this);
      return drop.apply(this,args);
    };
    return ()=>{a.drop=drop};
  });
  g.renderer.render=()=>{};
  const rot=g.ballMesh.quaternion.clone();
  let spin=0,compression=0,edge=0,down=0,rise=0,impact=0;
  let drift=0,lag=0,rush=0,x,z;
  for(let i=0;i<hz*20;i++){
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    const R=S.rb,p=R?.h||b.holder,prev=R?.st;
    g.tick(1,dt);g.camStep(dt);
    const ft=S.ft,delivery=ft?.b;
    if(R && R.r!==lead || delivery?.r && delivery.r!==lead)throw Error('lead changed');
    const st=S.phase+'-'+(R?.st || (delivery?.serve && (delivery.has?'serve':'air')) || ft?.stage);
    if(st!==last){stages.push(st);last=st}
    if(p && R?.st==='pass')pass=Math.max(pass,Math.abs(contact(p.A)));
    if(prev==='pass' && R?.st==='air'){
      if(release===null)throw Error('missing launch');
      airtime=R.t;
      pass=Math.max(pass,Math.abs(release));
    }
    if(R?.st==='ref'||delivery?.has){
      const gap=Math.abs(contact(lead.A));
      if(delivery?.serve)serve=Math.max(serve,gap);
      else carry=Math.max(carry,gap);
    }
    if(delivery?.serve && g.CU.p)cut++;
    if(delivery?.to){
      rot.copy(g.ballMesh.quaternion);
      g.spinBall(dt);
      spin+=rot.angleTo(g.ballMesh.quaternion);
      const m=g.drawBall(dt);
      // A moving bounce must roll through contact. Testing b.pos alone
      // misses a mesh that pauses at the impact and then teleports.
      drift=Math.max(drift,Math.hypot(m[12]-b.pos.x,m[14]-b.pos.z));
      lag=Math.max(lag,Math.abs(m[13]-b.pos.y));
      if(x!=null && delivery.bn){
        const speed=Math.hypot(m[12]-x,m[14]-z)/dt;
        rush=Math.max(rush,speed/Math.hypot(b.vel.x,b.vel.z));
      }
      x=m[12];z=m[14];
      if(b.pos.y<lowest){
        lowest=b.pos.y;
        compression=1-Math.hypot(m[1],m[5],m[9]);
        edge=m[13]-.12*(1-compression);
      }
      if(delivery.bn){up++;rise=Math.max(rise,b.vel.y)}
      else down=Math.max(down,-b.vel.y);
      if(!delivery.bn)impact=delivery.down;
    }
    if(S.phase==='ft' && ft.stage==='aim'){
      if(b.holder!==carrier)throw Error('wrong shooter');
      receive=contact(carrier.A);
      break;
    }
  }
  drops.forEach(restore=>restore());
  window.SUB=1;
  return {hz,side,pass,release,airtime,carry,serve,receive,cut,up,lowest,spin,compression,edge,down,rise,impact,drift,lag,rush,stages};
}"""


async def main():
    os.environ['INIT']=SEED
    size=tuple(map(int,os.getenv('FT_VIEW','915,412').split(',')))
    rates=list(map(int,os.getenv('FT_HZ','30,60,120,144,240').split(',')))
    async with G(port=int(os.getenv('PORT',8994)),size=size,
                 q='manual&fast&botinput&norender&pr=.55&seed=7') as g:
        assert (await g.ev(START))[0]=='live'
        await g.ev('flag=>{window.splitDelivery=flag}',os.getenv('FT_SPLIT')=='1')
        samples=[]
        for hz,side in product(rates,(-1,1)):
            for offset,seed in product((.74,.89,.79,.85,.7),(11,21,34,6)):
                await g.ev("s=>{resetRandom(s);__g.newGame();__g.S.introT=99}",37)
                row=await g.ev(BRIDGE,[hz,seed,offset,side])
                if row:
                    print(json.dumps(row),flush=True)
                    assert row['receive'] is not None and row['cut']==0,row
                    if 'dead-pass' in row['stages']:
                        assert row['release'] is not None and abs(row['release'])<=12,row
                        assert 0<=row['airtime']<=.5/hz+1e-8,row
                    assert max(row['pass'],row['carry'],row['serve'],abs(row['receive']))<=12,row
                    assert row['up']>.25*hz and abs(row['lowest']-.12)<.001,row
                    assert 0<row['down']<row['impact'] and 0<row['rise']<row['impact'],row
                    assert row['spin']>2 and .10<row['compression']<.23 and abs(row['edge'])<.001,row
                    # A step straddling impact can include the faster incoming
                    # speed. The floor retains 88% of horizontal momentum.
                    assert row['drift']<.001 and row['lag']<.032 and 1<=row['rush']<=1/.88+.001,row
                    assert 'ft-serve' in row['stages'],row
                    samples.append(row)
                    break
        assert len(samples)==2*len(rates),samples
        assert any('dead-pass' in r['stages'] for r in samples),samples
        assert not g.err,g.err


if __name__=='__main__':
    asyncio.run(main())
