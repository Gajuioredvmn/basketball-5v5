"""A risky steal needs a reaching arm. Test the foul and the clean miss."""
import asyncio
import os
from itertools import product
from steal_credit import reset, G, SEED, START

# Hold the rest of the floor still so no teammate can take a foul.
# Both guards have already reached repeatedly, with the same risk.
REACH=reset.replace("kind=>{","([hz,seed,offset,side])=>{")+r"""
  const b=g.ball,w=g.teams[0][0],carrier=g.teams[1][0];
  S.poss=1;S.shotClock=18;S.assist=null;
  for(const v of g.players){
    v.stealCD=3;v.noGrabT=3;v.scripted={x:v.pos.x,z:v.pos.z};
  }
  w.scripted=null;g.ctrl=w;
  g.setPos(w,-s*(3.8+offset),1.2+side*.14,s*1.57);
  g.setPos(carrier,-s*3.8,1.2,(offset>1?-1:1)*s*1.57);
  carrier.scripted={x:carrier.pos.x,z:carrier.pos.z};
  g.giveBall(carrier,'pass');
  for(let i=0;i<Math.round(.20*hz);i++)g.tick(1,1/hz);
  if(b.holder!==carrier || S.phase!=='live')throw Error('setup');
  const before=S.teamFouls[0],pf=w.st.pf;
  resetRandom(seed);w.stealCD=0;w.noGrabT=2;w.reachN=6;w.reachAt=S.gameT;
  g.ctrl=w;I.b2Down=I.b2=true;
  g.tick(1,1/hz);
  I.b2Down=I.b2=false;
  const swing=w.action;
  let frames=1;
  while(frames<Math.ceil(.32*hz) && b.swipes?.length && b.holder===carrier && S.phase==='live'){
    g.tick(1,1/hz);frames++;
  }
  return {hz,seed,offset,side,swing,frames,pf:w.st.pf-pf,ft:S.teamFouls[0]-before,
    dt:Math.round(1000*frames/hz),state:S.phase};
}"""


async def main():
    os.environ['INIT']=SEED
    async with G(port=int(os.getenv('PORT',8915)),size=(915,412),
                 q='manual&fast&botinput&norender&pr=.55&seed=7') as g:
        assert (await g.ev(START))[0]=='live'
        close=[]
        far=0
        for hz,side,off,seed in product((30,60,120,144,240), (1,-1), (1.48,.74,.89), (11,21)):
            await g.ev("s=>{resetRandom(s);__g.newGame();__g.S.introT=99}",37)
            row=await g.ev(REACH,[hz,seed,off,side])
            assert row['swing']=='steal' and row['pf']==row['ft'],row
            if off>1:
                assert row['pf']==0 and row['state']=='live',row
                far+=1
            elif row['pf']:
                assert row['pf']==1 and row['state']=='dead' and row['dt']>=40,row
                close.append(row)
        assert close and not g.err,(close,g.err)
        print(f"{far} clear misses, {len(close)} whistles after contact, earliest {min(r['dt'] for r in close)} ms")


if __name__=='__main__':
    asyncio.run(main())
