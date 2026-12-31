"""Live shooting-foul attempts, misses, continuation and shot chart."""
import asyncio
import os
from itertools import product
from receive_low import SEED, START, G
from pass_direction import RESET

PLAY = "([s,hz,seed,three,make,flank])=>{const idx=0;"+RESET+r"""
 const defender=g.teams[1][2],off=p.team,fx=three?4.8:7.4;
 resetRandom(seed);
 S.next=S.pendingEnd=null;S.lastReplay=S.gameT;S.fc=S.fcP=true;
 S.attack=[s,-s];S.quarter=3;
 S.teamFouls[1]=S.lateFouls[1]=0;
 const at=(v,x,z,yaw)=>{g.setPos(v,x*s,z,yaw*s);v.vel.set(0,0,0);v.scripted={x:x*s,z};v.stealCD=8};
 at(p,fx,0,Math.PI/2);at(defender,fx+(flank ? .20 : .68),flank ? .67 : .13,-Math.PI/2);
 p.scripted=null;b.holder=null;b.state='loose';b.pass=b.shot=null;b.lastTeam=0;b.missed=b.rimTouched=false;
 b.pos.set(fx*s,.91,.21);g.giveBall(p,'pass');g.ctrl=p;
 const team=S.stats[off],other=S.stats[1-off],a=p.st;
 const stats=()=>[team.fga,a.fga,team.tpa,a.tpa,team.fgm,a.fgm,team.tpm,a.tpm,(S.shots||[]).length,
   other.blk,other.pf,S.score[off]];
 const st=stats();let shot=false,guard,ft=false,t=0;
 p.forceMake=make;
 g.startShot(p,'jump');
 for(let i=0;i<3*hz && S.phase==='live';i++){
   if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
   g.tick(1,dt);t=i;
   if(b.shot && !shot){shot=true;guard=[defender.action,defender.jy,b.shot.cd]}
   if(S.pendingFT)ft=true;
   if(!ft && shot && i>(flank ? 1.7 : 1.2)*hz)break;
 }
 const change=stats().map((v,j)=>v-st[j]);
 p.forceMake=null;
 return {s,hz,seed,three,make,guard,whistle:ft||!!S.next?.ft,award:S.next?.n,phase:S.phase,t,change,res:b.shotRec?.res};
}"""

async def main():
    os.environ['INIT']=SEED
    seen=set()
    count=0
    for flank in [False,True]:
        async with G(port=9147,size=(844,390),q='manual&fast&pr=.6&botinput&norender&seed=7') as game:
            assert (await game.ev(START))[0]=='live'
            for seed,three,make in product(range(1,13),[False,True],[True] if flank else [False,True]):
                r=await game.ev(PLAY,[1,30,seed,three,make,flank])
                if not r['whistle']:
                    continue
                print(r,flush=True)
                a=r['change']
                hit=int(a[-1]>0)
                deep=hit*int(three)
                # A planned make can be swatted or bounce out. Only the
                # actual score determines whether to record the shot.
                assert a[:11]==[hit,hit,deep,deep,hit,hit,deep,deep,hit,0,1],r
                assert a[-1]==hit*(3 if three else 2),r
                assert r['award']==(1 if hit else 3 if three else 2),r
                assert r['res']==('in' if hit else 'foul'),r
                seen.add(r['award'])
                count+=1
            assert not game.err,game.err
    assert seen=={1,2,3},seen
    print(count,'shooting fouls, verified and-ones, missed twos and missed threes')


if __name__=='__main__':asyncio.run(main())
