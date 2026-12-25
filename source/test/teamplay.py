"""Seeded matches. Count crowding by side during live ball possession only."""
import asyncio
import json
import sys
from play import G

RUN = """([seconds,hz])=>{
 const g=__g,S=g.S;
 let live=0,front=0,close=0,pack=0,trio=0,back=0,dClose=0,drive=0,lane=0,offball=0,rolls=0,cuts=0,screens=0,passes=0;
 const blockers={};
 let lastScreen,lastCut,lastPass,lastRoll;
 const near=(a,b,r)=>Math.hypot(a.pos.x-b.pos.x,a.pos.z-b.pos.z)<r;
 for(let f=0;f<seconds*hz;f++){
   g.tick(1,1/hz);
   if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
   if(S.phase==='over')break;
   if(S.phase!=='live')continue;
   if(!g.players.every(p=>Number.isFinite(p.pos.x+p.pos.z)&&p.A.body.P.every(Number.isFinite)))throw Error('invalid pose');
   if(g.ball.state==='pass'&&lastPass!==g.ball.pass){passes++;lastPass=g.ball.pass}
   const h=g.ball.holder;
   if(!h)continue;
   live++;
   const atk=g.teams[h.team],def=g.teams[1-h.team],sc=S.screen[h.team];
   if(sc&&sc!==lastScreen){screens++;lastScreen=sc}
   if(sc&&sc.stage==='roll'&&lastRoll!==sc){rolls++;lastRoll=sc}
   let cut=atk.find(q=>q!==h&&q.cutting>0);
   if(cut&&lastCut!==cut)cuts++;lastCut=cut;
   if(!S.fc)continue;
   front++;
   let k=0,j=0,clump=false;
   for(let a=0;a<5;a++){
     let n=0;
     for(let b=0;b<5;b++){
       if(a===b)continue;
       if(near(atk[a],atk[b],2))n++;
       if(b<=a)continue;
       if(near(atk[a],atk[b],1.5))k++;
       if(near(def[a],def[b],1.2))j++;
     }
     if(n>=2)clump=true;
   }
   if(k)pack++;
   if(clump)trio++;
   close+=k;dClose+=j;
   if(cut && sc?.stage==='roll' && cut!==sc.screener)offball++;
   if(atk.some(q=>q!==h&&q!==sc?.screener&&near(q,h,1.8)))back++;
   const x=S.attack[h.team]*12.725-h.pos.x,z=-h.pos.z,d=Math.hypot(x,z);
   if(d>2.5&&d<8&& (h.vel.x*x+h.vel.z*z)/d>1.7){
      drive++;
      if(atk.some(q=>{
         if(q===h || q===sc?.screener)return false;
         const dx=q.pos.x-h.pos.x,dz=q.pos.z-h.pos.z,t=(dx*x+dz*z)/d;
         if(t<=.2 || t>=d || Math.abs(dx*z-dz*x)/d>=1.2)return false;
         const kind=q.oop?'lob':h.passTo===q?'receive':S.trans?'transition':q.cutting>0?'cut':
             S.off?.[q.team]?'set':q.action?'action':q.keyT>1.3?'exit':'other';
         blockers[kind]=(blockers[kind]||0)+1;
         return true;
      }))lane++;
   }
 }
 return {live,front,pack,trio,close,back,dClose,drive,lane,blockers,offball,cuts,screens,rolls,passes,score:S.score,stuck:window.__wd?.length||0};
}"""


async def main():
    seconds=int(sys.argv[1]) if len(sys.argv)>1 else 65
    seeds=list(map(int,sys.argv[2:])) or [7,18,35]
    for seed in seeds:
        async with G(q=f'auto&manual&norender&fast&seed={seed}&q=120',size=(600,360)) as game:
            row=await game.ev(RUN,[seconds,30])
            print(json.dumps(dict(seed=seed,**row)),flush=True)
            assert row['live'] and row['front'] and not row['stuck'] and not game.err


if __name__=='__main__':
    asyncio.run(main())
