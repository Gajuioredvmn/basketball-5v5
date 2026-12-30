"""Press shoot while the free-throw routine still holds the ball.

Use CLUBS=4,5 FT_SLOTS=7,10,3 FT_HZ=120,240 for the other lineups.
Runs the real user input, clock and meter. The isolated release test
checks the detailed finger pose once the shooter reaches the load.
"""
import asyncio
from itertools import product
import json
import os
from ft_return import G, SEED, START, SWAP, RETURN


setup, sep, _ = RETURN.partition(" const feed={")
assert sep
SHOT = setup + r"""
 g.renderer.render=()=>{};
 const mm=x=>Math.round(x*1000);
 let open=-1,req=-1,last=null,mark,deadline,shown;
 const row={model:q.model,hz,side,low:0,high:0,arm:0,wrist:0,entry:0,speed:0,n:0};
 const sample=()=>{
   const h=[0,1].map(j=>[mm(a.handContact(j,[],null,b.pos)-.12),
                       a.palm(j,[]),a.body.D.slice(36+j*16,40+j*16)]);
   h.pos=b.pos.clone();
   return h;
 };
 for(let i=0;i<hz*8;i++){
   if(i===Math.round(.28*hz))ft.t=4.55;
   if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
   I.b1Down=I.b1Up=false;
   if(req<0 && ft.stage==='aim' && ft.rt && !q.action && !q.drib && !a.bl.fly){
     if(open<0)open=i;
     if(i-open>=hz*watch){
       row.pose=a.an.ov?.c.n;
       req=i;
       last=sample();
       I.b1Down=I.b1=true;
     }
   }
   if(q.sh && I.b1 && q.sh.shown>=q.sh.T-q.sh.win*.6){
     I.b1Up=true;I.b1=false;shown=q.sh.shown/q.sh.R;
   }
   g.tick(1,dt);
   if(req<0)continue;
   if(i===req){
     if(q.action!=='ftshoot' || !q.sh)throw Error('Dropped shoot input '+q.model);
     deadline=q.sh.T;
   }
   if(q.released){
     mark=b.shot?.mark;
     row.grade=mark?.grade;
     row.match=mark && Math.abs(shown-mark.fill)<.001;
     row.make=b.shot?.make;
     // The sample containing the input is time zero, matching
     // ft_release.py. Count the intervals between the two poses.
     row.delay=mm((i-req)*dt-deadline);
     break;
   }
   if(b.holder!==q || q.action!=='ftshoot' || a.an.act?.air)
     throw Error('Lost the ball or lifted off '+q.model);
   g.render(dt);
   const next=sample(),gap=Math.min(next[0][0],next[1][0]);
   row.low=Math.min(row.low,gap);row.high=Math.max(row.high,gap);
   for(let j=0;j<2;j++){
     const dot=Math.abs(next[j][2].reduce((t,x,k)=>t+x*last[j][2][k],0));
     const wrist=2*hz*Math.acos(Math.min(1,dot));
     if((i-req)*dt<.10)row.entry=Math.max(row.entry,wrist);
     if(wrist>row.wrist){
       row.wrist=wrist;row.peak=[j,mm((i-req)*dt)];
     }
     row.arm=Math.max(row.arm,hz*Math.hypot(...next[j][1].map((x,k)=>x-last[j][1][k])));
   }
   row.speed=Math.max(row.speed,hz*next.pos.distanceTo(last.pos));
   last=next;row.n++;
 }
 return row;
}"""


async def main():
    os.environ['INIT']=SEED
    slots=list(map(int,os.getenv('FT_SLOTS','10,3,8,0').split(',')))
    rates=list(map(int,os.getenv('FT_HZ','120,30').split(',')))
    bad=[]
    view=tuple(map(int,os.getenv('FT_VIEW','915,412').split(',')))
    async with G(8819,view,'manual&fast&botinput&norender&seed=7&pr=.35') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=110000)
        for slot in slots:
            model=(await game.ev(SWAP,slot))[0]
            try:
                for hz,side in product(rates,(1,-1)):
                    await game.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",7+slot)
                    row=await game.ev(SHOT,[hz,side,side<0,.52 if side==1 else .053])
                    print(json.dumps(row),flush=True)
                    assert row['model']==model and row.get('pose') in ('frA','frB','frC','frD'),row
                    assert row['n']>.3*hz and row.get('grade')=='perfect' and row['match'] and row['make'],row
                    if not (abs(row['delay'])<=1000/hz+1 and -7<=row['low']<=row['high']<=6 and
                            row['arm']<12.5 and row['speed']<10 and row['entry']<24 and row['wrist']<32):
                        bad.append(row)
            finally:
                await game.ev(SWAP,slot)
        assert not game.err,game.err
        assert not bad,bad


if __name__=='__main__':
    asyncio.run(main())
