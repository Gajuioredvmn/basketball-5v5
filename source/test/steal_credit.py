"""A poke is a loose ball, only a defensive recovery is a steal."""
import os
import asyncio
from receive_low import G, START, SETUP, SEED

reset,split,_=SETUP.partition("    g.setPos(h,")
assert split
POKE=reset.replace("kind=>{","([hz,seed,dest])=>{")+r"""
  const b=g.ball,p=g.teams[0][0],handler=g.teams[1][0],other=dest===1?g.teams[0][1]:g.teams[1][1];
  if(p.reachN || b.swipes?.length)throw Error('previous match reach penalty');
  S.poss=1;S.shotClock=18;S.assist=null;
  for(const v of g.players){
    v.stealCD=3;v.noGrabT=3;
    v.scripted={x:v.pos.x,z:v.pos.z};
  }
  p.scripted=null;g.ctrl=p;
  g.setPos(p,-s*4.8,1.2,s*1.57);g.setPos(handler,-s*3.8,1.2,-s*1.57);
  handler.scripted={x:handler.pos.x,z:handler.pos.z};
  g.giveBall(handler,'pass');
  for(let i=0;i<Math.round(.20*hz);i++)g.tick(1,1/hz);
  if(b.holder!==handler || S.phase!=='live')throw Error('setup');
  const state=()=>[p.st.stl,handler.st.tov,S.stats[0].stl,S.stats[1].tov];
  const before=state(),diff=()=>state().map((n,k)=>n-before[k]);
  g.pbpReset();window.__cast=[];
  resetRandom(seed);p.stealCD=0;p.noGrabT=2;
  g.ctrl=p;
  Object.assign(I,{b2Down:true,b2:true});
  g.tick(1,1/hz);
  Object.assign(I,{b2Down:false,b2:false});
  let frames=1;
  if(b.state==='loose')throw Error('lost on the button press');
  // A successful attempt has to play through the reach. Skip seeds
  // where no swipe was attempted rather than waiting for a later play.
  if(!b.swipes?.length)return {seed,miss:true,b:b.state,a:p.action};
  while(frames<Math.ceil(.34*hz) && b.swipes?.length && b.holder===handler && S.phase==='live'){
    g.tick(1,1/hz);frames++;
  }
  if(b.state!=='loose'||S.phase!=='live')return {seed,miss:true,b:b.state,a:p.action};
  const gap=p.A.handContact(p.stealHand,[],null,b.pos)-.12;
  if(gap<-.012 || gap>.012 || frames/hz<.04)throw Error('phantom swipe '+[seed,hz,frames,gap]);
  const calls=()=>__cast.filter(c=>/(?:^|\+)(?:stl|qpoke|qcut|int)[:.]/.test(c[2])).map(x=>x[2]);
  const loose=diff(),prior=calls();
  // Control only who recovers it, using the live loose-ball handoff.
  if(dest===2)g.outOfBounds(b.pos.x,7.8,b.lastTeam);
  else g.giveBall(dest===3?p:other,'loose');
  const take=diff(),poss=S.poss;
  for(let i=0;i<Math.ceil(hz*.90);i++)g.tick(1,1/hz);
  return {seed,hz,dest,loose,prior,take,poss,calls:calls()};
}"""

async def main():
    os.environ['INIT']=SEED
    async with G(port=int(os.getenv('PORT',8962)),size=(915,412),q='manual&fast&botinput&norender&pr=.55&seed=7') as g:
        assert (await g.ev(START))[0]=='live'
        for hz in (60,30,120,144,240):
            seed=9
            for dest in (0,1,2,3):
                while seed<=60:
                    await g.ev('''s=>{
                       const p=__g.teams[0][0];
                       p.reachN=6;p.reachAt=1799;
                       resetRandom(s);__g.newGame();__g.S.introT=99;
                    }''',37)
                    r=await g.ev(POKE,[hz,seed,dest])
                    if not r.get('miss'): break
                    seed+=1
                assert seed<=60,r
                changed=dest in (1,3)
                assert r['prior']==[],r
                assert r['loose']==[0]*4,r
                assert r['poss']==int(not changed),r
                assert r['take']==[int(changed)]*4,r
                assert len(r['calls'])==int(changed),r
            print(hz,'Hz, both defenders, offense recovery and out of bounds OK')
        assert not g.err,g.err
if __name__=='__main__':asyncio.run(main())
