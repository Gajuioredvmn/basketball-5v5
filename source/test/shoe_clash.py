"""Check the displayed shoes, socks and legs during real changes of direction.

Use FOOT_HZ=30,60,120 FOOT_SEEDS=27,43 FOOT_VIEW=844,390 and CLUBS=0,1
to change the clock, possession seeds, aspect and teams.
"""
import asyncio
import json
import os
from pair_court import JS,probe
from receive_low import G,SEED

RUN="""
([count,dt])=>{
  const g=__g,S=g.S,I=g.inp,run=window.footRun;
  const result={checks:0,poses:0,cross:[]};
  for(let i=0;i<count;i++){
    g.tick(1,dt);
    if(S.phase==='over')g.newGame();
    if(S.phase==='break')document.getElementById('brkBtn').click();
    if(S.phase==='intro')S.introT=99;
    if(--run.wait<=0){
      run.wait=20+Math.random()*50;
      const a=Math.random()*6.28;
      I.x=Math.cos(a);I.z=Math.sin(a);I.mag=Math.random()<.2?0:1;
      I.sprintHeld=Math.random()<.4;
      const r=Math.random();
      if(r<.35)I.b2Down=true;
      else if(r<.6)I.b4Down=true;
    }
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    g.camStep(dt);g.render(dt);
    run.n++;
    for(const p of g.players){
      const A=p.A,b=A.body,P=b.P;
      if(!p.onCourt||!b.shown)continue;
      const k=b.c.H/2.14;
      result.poses++;
      const distance=(u,v)=>Math.hypot(P[u]-P[v],P[u+1]-P[v+1],P[u+2]-P[v+2]);
      if(distance(48,60)>.61*k && distance(45,57)>.41*k)continue;
      result.checks++;
      if(screenSurface(p))result.cross.push([run.n,p.model,A.an.act?.name||A.mode]);
    }
  }
  return result;
}
"""
async def run():
    os.environ['INIT']=SEED
    view=tuple(map(int,os.getenv('FOOT_VIEW','844,390').split(',')))
    async with G(port=9122,q='manual&fast&pr=.6&norender&q=180&botinput&seed=7',size=view) as g:
        await g.ev(JS,dict(court=True,screen=True,feet=True,wasm=probe()))
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=120000)
        failures=[]
        for hz in map(int,os.getenv('FOOT_HZ','60').split(',')):
            for seed in map(int,os.getenv('FOOT_SEEDS','27,43').split(',')):
                await g.ev('''s=>{
                  const g=__g;resetRandom(s);g.newGame();g.S.introT=99;
                  window.footRun={n:0,wait:0};resetRandom(s);
                }''',seed)
                for part in range(2):
                    row=await g.ev(RUN,[5*hz,1/hz])
                    print(json.dumps(dict(hz=hz,seed=seed,part=part,**row)),flush=True)
                    assert row['checks'] and row['poses']>=5*hz*9,row
                    if row['cross']:failures.append((seed,hz,row['cross']))
        assert not g.err,g.err
        assert not failures,failures

if __name__=='__main__':asyncio.run(run())
