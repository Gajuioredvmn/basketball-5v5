"""Dunk and chase in the actual camera LOD, including the first cut.

Emulate three draws between close-up spring steps. Check both uniforms
against the skinned bodies and each other on every draw. The game chooses
the shot result. CHASE_VIEW, CHASE_HZ and CLUBS match chase_block.py.
"""
import asyncio
import os
from chase_block import DRIVE, G, SEED, START, SWAP
from pair_court import JS, probe

WATCH = JS.split('const reset=seed=>')[0] + r"""
  g.stage.render=g.stage.feed=g.renderer.render=()=>{};
  window.beginCut=(live=false)=>{
    g.CLOTH.slow=live ? 1 : 1000;
    const trial=window.cutResult=blank();
    trial.wait=trial.close=trial.early=0;
    trial.tuck=trial.elbow=trial.elbowAt=0;
    const prev=new Float32Array(6);
    let near=0,seen=false;
    window.watchChase=(p,start,dt,hand,n)=>{
      if(live)g.camStep(dt);
      g.render(dt);
      if(n<0)return;
      const q=g.teams[1][0];
      if(g.CIN.p)trial.close++;
      for(const k of [p,q]){
        const b=k.A.body;
        if(!b.shown || !b.cloth.active)throw Error('missing uniform '+k.model);
        if(b.near && b.dense && !b.m0.visible)trial.early++;
        if(b.near && b.m0.visible && b.fabricTime>0)trial.wait++;
      }
      if(live){
        // A legal pose on either side of the backboard can still
        // conceal an abrupt elbow flip. Track both upper arms relative
        // to their shoulders while folding and on the first free draw.
        const c=p.act?.chase,P=p.A.body.P;
        const active=(c?.lowerL>.001?1:0)|(c?.lowerR>.001?2:0);
        if(active)trial.tuck++;
        for(let h=0;h<2;h++){
          const j=h?33:21,k=h*3;
          const x=P[j+3]-P[j],y=P[j+4]-P[j+1],z=P[j+5]-P[j+2];
          if(seen && ((active|near)&(1<<h))){
            const rate=Math.hypot(x-prev[k],y-prev[k+1],z-prev[k+2])/dt;
            if(rate>trial.elbow){
              trial.elbow=rate;trial.elbowAt=n;
            }
          }
          prev[k]=x;prev[k+1]=y;prev[k+2]=z;
        }
        near=active;seen=true;
      }
      audit(trial,p,q,n,new Map());
    };
  };
}"""


async def main():
    os.environ["INIT"]=SEED
    view=tuple(map(int,os.getenv("CHASE_VIEW","844,390").split(",")))
    hz_list=tuple(map(int,os.getenv("CHASE_HZ","30,60").split(",")))
    flags="manual&fast&pr=.65&norender&seed=7&botinput&touchin"
    async with G(port=9176,size=view,q=flags) as game:
        assert (await game.ev(START))[0]=="live"
        await game.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=120000)
        await game.ev(WATCH,dict(court=True,cut=True,wasm=probe()))
        poses=waiting=cuts=0
        for slot in [12,4,7]:
            await game.ev(SWAP,slot)
            try:
                for hz in hz_list:
                    for side in [1,-1]:
                        await game.ev("()=>beginCut()")
                        opt=[hz,side,"gather",43,3.2,.58,0,True,1,False,None,0,None,"twoTom"]
                        r=await game.ev(DRIVE,opt)
                        k=await game.ev("()=>cutResult")
                        print(r['model'],hz,side,k,flush=True)
                        assert r['press']>=0 and r['pre'][1]=='dunk',r
                        assert k['samples']>=hz*.35 and k['close'] and k['wait'],k
                        assert not (k['early'] or k['self'] or k['cross']),k
                        poses+=2*k['samples']
                        waiting+=k['wait']
                        cuts+=1
            finally:
                await game.ev(SWAP,slot)
        assert not game.err,game.err
        print(cuts,'cuts,',poses,'poses,',waiting,'between spring solves')


if __name__=='__main__':
    asyncio.run(main())
