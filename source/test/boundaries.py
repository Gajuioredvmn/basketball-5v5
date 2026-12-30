"""Boundary decisions on the live pass button, after a throw-in and on a drive.

Use a legal corner as the positive control. Ground checks sample the
simulated shoes. No clamp or relocation after the ball has been passed.
"""
import asyncio
import json
import os
from itertools import product

from paint_finish import G, SEED, START, SWAP, reset


PLAY = reset.replace("kind=>{", "([s,side,hz,axis,kind])=>{").replace(
    "const s=S.attack[0];","S.attack=[s,-s];") + r"""
 const b=g.ball,dt=1/hz,base=axis==='end',edge=base?g.HX:g.HZ;
 const position=(d,r=0)=>base?[s*(edge-d),side*(1.8+r)]:[s*(8.25+r),side*(edge-d)];
 const loc=(p,d,r=0)=>{
   const [x,z]=position(d,r);
   g.setPos(p,x,z,base?Math.PI*s/2:side>0?0:Math.PI);p.scripted={x,z};
 };
 const tick=()=>{if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}g.tick(1,dt)};
 for(const p of g.players){
   p.scripted={x:p.pos.x,z:p.pos.z};p.noGrabT=p.stealCD=5;
 }
 const drive=kind==='cross';
 const loose=kind==='sail';
 const valid=kind==='legal';
 const pressing=kind==='button';
 const seen=[];
 loc(h,drive?.87:4.35);
 loc(q,drive?5.6:kind==='run'?.44:valid?.98:-.6,1.55);
 h.noGrabT=q.noGrabT=0;
 g.ctrl=h;
 Object.assign(b,{pass:null,shot:null,state:'loose',holder:null});
 b.pos.set(h.pos.x,1.22,h.pos.z);g.giveBall(h,'pass');
 for(let i=0;i<hz*.42;i++)tick();
 if(S.phase!=='live'||b.holder!==h)throw Error('setup');
 let team=S.stats[0].tov,player=h.st.tov,prev=0,feet=0,trigger=-1,holder=false;
 const under=p=>{
   const P=p.A.body.P;
   let reach=-99;
   for(const k of [48,51,60,63]){
     if(P[k+1]<(k===48||k===60?.118:.070)*p.scale)
       reach=Math.max(reach,Math.abs(P[k+(base?0:2)])-edge);
   }
   return reach;
 };
 if(drive){
   h.scripted=null;h.usedDrib=false;
   Object.assign(I,{x:base?s:0,z:base?0:side,mag:1,sprintHeld:true});
 }else if(loose){
   h.A.drop();
   Object.assign(b,{holder:null,state:'pass',pass:{from:h,to:q,T:.6,t:.55,kind:'passC',
     tried:new Set(),bounce:false,tgt:q.pos.clone()},lastTeam:0});
   const [x,z]=position(-.23,-.93);
   b.pos.set(x,.123,z);b.vel.set(0,-3.3,0);
 }else{
   if(kind==='run'){
     q.vel.set(base?s*4.25:0,0,base?0:side*4.25);
     q.A.an.sim.vx=q.vel.x;q.A.an.sim.vz=q.vel.z;
   }
   if(pressing){
     const dx=q.pos.x-h.pos.x,dz=q.pos.z-h.pos.z,n=Math.hypot(dx,dz);
     Object.assign(I,{b2Down:true,mag:1,x:dx/n,z:dz/n});tick();
     I.b2Down=false;I.x=I.z=I.mag=0;
   }else g.doPass(h,kind==='bench'?g.roster[0][7]:q);
   if(h.passTo)seen.push(h.passTo.model);
 }
 for(let i=0;i<(drive||valid||pressing?hz*2:4);i++){
   tick();
   const to=h.passTo||b.pass?.to;
   if(to && seen[seen.length-1]!==to.model)seen.push(to.model);
   if(drive){
     const extent=under(h),at=Math.abs(base?h.pos.x:h.pos.z)-edge;
     if(extent>=0&&trigger<0)trigger=i;
     if(extent>-1)feet=Math.round(extent*1000);
     prev=Math.round(at*1000);
   }
   if(b.holder===q){holder=true;break}
   if(S.phase!=='live')break;
 }
 return {s,side,hz,axis,kind,model:q.model,targets:seen,phase:S.phase,holder,
     delta:S.stats[0].tov-team,player:h.st.tov-player,poss:S.poss,next:S.next?.team,prev,feet,trigger};
}"""


async def main():
    os.environ['INIT']=SEED
    errors=[]
    async with G(port=8911,size=(915,412),q='manual&fast&pr=.55&botinput&norender&seed=7') as g:
        assert (await g.ev(START))[0]=='live'
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=168000)
        for index in map(int,os.getenv('EDGE_SLOTS','4').split(',')):
            await g.ev(SWAP,index)
            try:
                for hz,s,axis,kind in product(
                        map(int,os.getenv('EDGE_HZ','30,120').split(',')),(1,-1),
                        ('end','side'),os.getenv('EDGE_CASES','out,button,run,bench,legal,cross,sail').split(',')):
                    await g.ev('()=>{resetRandom();__g.newGame();__g.S.introT=99}')
                    r=await g.ev(PLAY,[s,s,hz,axis,kind])
                    print(json.dumps(r),flush=True)
                    if kind in ('cross','sail'):
                        ok=(r['delta']==r['player']==1 and r['next']==1 and r['phase']=='dead')
                    elif kind=='legal':
                        ok=r['holder'] and r['targets']==[r['model']] and r['delta']==0
                    else:
                        ok=(not r['holder'] and r['model'] not in r['targets'] and
                            (kind=='button' or not r['targets']) and r['delta']==0)
                    if not ok:
                        errors.append(r)
            finally:
                await g.ev(SWAP,index)
        assert not g.err,g.err
        assert not errors,(len(errors),errors[:3])


if __name__=='__main__':
    asyncio.run(main())
