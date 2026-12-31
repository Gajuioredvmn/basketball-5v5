"""Clock, possession and team-foul decisions in the live 5v5 update."""
import asyncio
import json
import os
from itertools import product

from pass_direction import RESET
from receive_low import SEED, START, G

PLAY = "([s,hz,mode])=>{const idx=0;"+RESET+r"""
 const third=['make3','roll3','early','air','carry','iron','front','eight'];
 const qtr=third.includes(mode)?3:mode.startsWith('ot')?5:4;
 const last=mode.startsWith('late')||mode.startsWith('ot');
 const back=['air','carry','eight','lateBack'].includes(mode);
 const shot=mode.startsWith('make') || mode.startsWith('roll');
 const fx=mode==='straddle' ? .045 : mode==='over' ? .95 : shot ? 5.8 : back ? -3.5 : 3.55;
 const tick=()=>{if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}g.tick(1,dt)};
 const loc=(z,x)=>{g.setPos(z,x*s,1.7,Math.PI*s*.5);z.scripted={x:x*s,z:1.7}};
 loc(p,fx);loc(q,fx>0?-4:3.6);
 b.holder=null;b.state='loose';b.pass=b.shot=null;b.lastTeam=0;b.rimTouched=b.missed=false;
 b.pos.set(p.pos.x,.99,1.43);g.giveBall(p,'pass');g.ctrl=p;
 Object.assign(S,{attack:[s,-s],score:[81,79],quarter:qtr,mode:'game',clock:last?10:135,
   fc:fx>0,fcP:fx>0,bcT:0,shotClock:12,teamFouls:[0,0],autoSub:false,
   pendingEnd:false,runClock:false,trans:null,next:null,rb:null});
 for(let i=0;i<Math.ceil(.21*hz);i++)g.stepActor(p,dt);
 window.__viol='';
 const stat=()=>({phase:S.phase,fc:S.fc,bc:+S.bcT.toFixed(2),viol:window.__viol,
   clock:+S.shotClock.toFixed(2),next:S.next?.team,x:S.next?.x,n:S.next?.n||0,keep:!!S.next?.keep,
   pf:S.stats[1].pf,tf:S.teamFouls[1],tov:S.stats[0].tov,holder:b.holder?.model});
 const results=[];
 if(shot){
   const rolling=mode.startsWith('roll');
   S.qlen=180;
   S.clock=(S.quarter>=4?120:60)+(rolling?7:-3);
   S.lastReplay=S.gameT;
   if(mode==='makeAndOne')S.clock=156;
   let atWhistle;
   p.forceMake=true;
   g.startShot(p,'jump');
   for(let i=0;i<3*hz && S.phase==='live';i++){
     tick();
     if(mode==='makeAndOne' && b.state==='shot' && !S.pendingFT){atWhistle=S.clock;S.pendingFT={shooter:p,n:2}}
   }
   const stopped=S.clock;
   for(let i=0;i<Math.ceil(.24*hz);i++)tick();
   results.push({...stat(),scored:S.score[0]-81,delay:atWhistle!=null?atWhistle-S.clock:0,elapsed:+(stopped-S.clock).toFixed(2),run:!!S.runClock});
 }else if(mode==='tap'||mode==='post'||mode==='tickout'){
   p.A.drop();Object.assign(b,{state:'loose',holder:null,lastTeam:1,missed:mode==='post',rimTouched:mode==='post'});
   b.pos.set(7*s,1.35,0);b.vel.set(0,.07,0);
   S.shotClock=mode==='tickout'?dt/2:4;
   for(let i=0;i<Math.ceil(.18*hz) && S.phase==='live';i++)tick();
   results.push(stat());
 }else if(mode==='straddle' || mode==='over'){
   S.fc=false;S.bcT=7.5;
   g.inp.x=.35*s;g.inp.mag=.35;p.scripted=null;
   for(let i=0;i<3;i++)tick();
   const feet=[48,51,60,63].map(j=>+(p.A.body.P[j]*s).toFixed(3));
   results.push({...stat(),drib:p.drib,feet,x:p.pos.x*s,ball:b.pos.x*s});
 }else if(mode==='air'){
   g.doPass(p,q);
   for(let i=0;i<2*hz;i++){
     tick();
     if(b.state==='pass' && b.pos.x*s>.15){
       S.bcT=8-dt/2;tick();results.push(stat());break;
     }
   }
 }else if(mode==='eight'){
   S.bcT=8-dt/2;tick();results.push(stat());
 }else if(mode==='carry'||mode==='iron'){
   S.bcT=mode==='carry'?5.25:0;S.shotClock=mode==='iron'?4:15;
   p.A.drop();
   Object.assign(b,{state:'loose',holder:null,lastTeam:1,rimTouched:mode==='iron',missed:mode==='iron'});
   g.outOfBounds(fx*s,8,1);
   S.timer=dt/2;tick();results.push(stat());
 }else if(mode==='touch'||mode==='front'||mode==='late'||mode==='ot'||mode==='early'){
   const inbound=mode!=='front'&&mode!=='touch';
   p.A.drop();
   S.phase=inbound?'inbound':'live';
   S.ibFront=true;S.fc=true;
   if(inbound)S.ib={team:0,step:'passed',thrower:p,receiver:q,spot:p.pos.clone()};
   Object.assign(b,{state:'pass',holder:null,lastTeam:mode==='touch'?1:0,pass:{from:p,to:q,t:.5,T:.55,kind:'passC'}});
   b.pos.set(q.pos.x,1.3,q.pos.z);
   g.giveBall(q,'pass');g.ctrl=q;tick();results.push(stat());
 }else if(mode==='technical'){
   const v=g.teams[1][2];loc(v,11);v.dkeyT=3.01;
   S.keyPoss=0;S.shotClock=6.5;
   tick();results.push(stat());
 }else{
   const v=g.teams[1][0];
   S.teamFouls[1]=mode==='otFoul'?3:mode==='lateFull'?4:0;
   S.shotClock=12;loc(v,fx+.8);v.scripted=null;
   for(let round=0;round<(mode==='latePair'?2:1);round++){
     if(round){
       Object.assign(S,{phase:'live',poss:0,fc:true,clock:7,next:null,shotClock:10});
       Object.assign(b,{holder:null,state:'loose',pass:null});
       b.pos.set(p.pos.x,1.3,p.pos.z);
       g.giveBall(p,'pass');g.ctrl=p;
     }
     const count=S.teamFouls[1];
     for(let i=0;i<8 && S.phase==='live' && S.teamFouls[1]===count;i++){
       v.action=null;v.stealCD=v.slowT=v.landT=0;v.A.an.ov=null;
       tick();
     }
     g.hud();
     results.push({...stat(),bonus:document.getElementById('bn0').style.visibility});
   }
 }
 return {s,hz,mode,results};
}"""


def audit(row):
    k,states=row['mode'],row['results']
    assert len(states)==(2 if k=='latePair' else 1),row
    z=states[0]
    turnover={'front':'回場違例','early':'回場違例','eight':'8 秒違例','tickout':'24 秒違例'}
    assert z['viol']==turnover.get(k,'') and z['tov']==int(k in turnover),row
    if k in turnover:
        assert z['phase']=='dead' and z['next']==1,row
        if k!='tickout':
            assert z['x']==0,row
    elif k in ('air','over','straddle'):
        assert z['phase']=='live' and z['fc']==(k!='straddle'),row
        if k!='air':
            assert z['drib'] and z['ball']>0 and (min(z['feet'])>0)==(k=='over'),row
    elif k in ('late','ot','touch'):
        assert z['phase']=='live' and not z['fc'] and z['bc']<.05,row
    elif k in ('tap','post'):
        assert z['phase']=='live' and z['clock']<=4,row
        assert z['clock']==4 if k=='post' else 3.78<=z['clock']<3.85,row
    elif k in ('iron','carry'):
        assert z['phase']=='inbound' and z['next']==0,row
        assert (z['clock'],z['bc'])==((14,0) if k=='iron' else (15,5.25)),row
    elif k=='technical':
        assert z['phase']=='dead' and z['keep'] and z['n']==1 and z['clock']==14,row
        assert z['tf']==z['pf']==0,row
    elif k.startswith(('make','roll')):
        assert z['phase']=='dead' and z['scored'] in (2,3),row
        assert z['run']==k.startswith('roll') and z['delay']==0,row
        assert z['elapsed']>=.23 if z['run'] else z['elapsed']==0,row
        assert z['n']==int(k=='makeAndOne'),row
    else:
        counts={'lateFull':5,'latePair':2,'lateBack':1,'otFoul':4}
        assert all(a['bonus']=='visible' and a['phase']=='dead' for a in states),row
        if k in ('latePair','lateBack'):
            assert z['clock']==(14 if k=='latePair' else 24) and z['next']==0,row
            assert z['tf']==1 and z['n']==0,row
        assert states[-1]['tf']==counts[k] and states[-1]['n']==(0 if k=='lateBack' else 2),row


async def main():
    # Feet are measured to the centimetre here. Use the neutral stance,
    # not the personal one (persona.js), so the line runs between them.
    os.environ['INIT']='globalThis.NOPERS=1;\n'+SEED
    modes=os.getenv('RULE_CASES','air,eight,straddle,over,tap,post,tickout,carry,iron,front,touch,late,ot,early,technical,lateBack,latePair,lateFull,otFoul,make3,make4,roll3,roll4,makeAndOne').split(',')
    async with G(port=8976,size=(844,390),q='manual&fast&pr=.4&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        for hz,s,k in product(map(int,os.getenv('RULE_HZ','30,120').split(',')),(1,-1),modes):
            await game.ev("()=>{resetRandom(47);__g.newGame();__g.S.introT=99}")
            row=await game.ev(PLAY,[s,hz,k])
            print(json.dumps(row),flush=True)
            audit(row)
        assert not game.err,game.err


if __name__ == '__main__':
    asyncio.run(main())
