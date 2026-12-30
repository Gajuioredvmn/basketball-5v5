"""Track the official's bounce, the actual grip and the last bounce of the FT ritual.

FT_ROSTER=1 rotates the entire team pair through both sides of the lane.
Use FT_HZ=30,60,120,144,240 to include the high-rate handoff.
FT_RITUAL=1 follows the loaded hands to the end of the pre-shot routine.
"""
import asyncio
from itertools import product
import json
import os
from receive_low import G, SEED, START, SWAP, SETUP

reset, sep, _ = SETUP.partition("    g.setPos(h,")
assert sep
RETURN = reset.replace('kind=>{','([hz,side,second,watch])=>{').replace(
    "const s=S.attack[0];","const s=side;S.attack=[s,-s];") + r"""
 const b=g.ball,a=q.A,dt=1/hz;
 Object.assign(b,{holder:null,shot:null,pass:null,state:'dead',missed:false,rimTouched:false});
 S.ft=S.rb=S.replay=S.ib=null;
 b.pos.set(s*(g.HX-1.04),1.26,.71);b.vel.set(0,0,0);
 g.startFT(q,3,false);
 // startFT selects the lead for this end of the floor. The lead of
 // the previous possession may now be walking to the other sideline.
 const ft=S.ft,r=g.refs.find(p=>p.role===1 && p.A && !p.hidden);
 if(!r)throw Error('No official');
 // Skip the walk after the foul. Keep the actual pass, its floor
 // contact, the shooter tracking it and the transition into aim.
 S.rb=null;
 for(const p of g.players)g.setPos(p,p.ftSpot.x,p.ftSpot.z,s*1.57);
 Object.assign(ft.b,{rb:false,has:true,r});
 if(second){ft.stage='between';ft.got=true;}
 g.setPos(r,s*(g.HX-.75),.7,-s*1.57);
 r.A.take(b.pos.x,b.pos.y,b.pos.z,'hold');
 const feed={low:0,high:0,reach:0,load:0,kick:0,error:0};
 const palms=h=>r.A.palm(h,[]);
 let front=Infinity,peakY=-Infinity,origin,prevRef;
 let start=-1,got=-1,bounce=false,prev,peak=0,arm=0,roll=0;
 let low=Infinity,high=-Infinity,incoming=Infinity,grip=0,palm=0;
 // Keep the first catch and the last gather separate. A shooter may
 // have a pre-shot gesture but no dribble, or start it right at pickup.
 let dribbled=false,pickup=-1;
 const end={n:0,low:0,high:0,palm:0,arm:0,ball:0,wrist:0};
 const prep={n:0,low:0,high:0,wrist:0,arm:0,speed:0,kind:null};
 for(let i=0;i<hz*(watch?9:6);i++){
   if(i===Math.round(.28*hz))ft.t=4.55;
   if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
   g.tick(1,dt);
   if(S.phase!=='ft')throw Error('FT lost '+S.phase);
   const mm=x=>Math.round(1000*x);
   if(ft.b?.serve && start<0){
     const reach=[0,1].map(h=>{
       const gap=mm(r.A.handContact(h,[],null,b.pos)-.12);
       feed.low=Math.min(feed.low,gap);
       feed.high=Math.max(feed.high,gap);
       return palms(h);
     });
     const forward=h=>Math.sin(r.facing)*(reach[h][0]-r.pos.x)+Math.cos(r.facing)*(reach[h][2]-r.pos.z);
     const extension=(forward(0)+forward(1))/2,level=(reach[0][1]+reach[1][1])/2;
     front=Math.min(front,extension);peakY=Math.max(peakY,level);
     if(prevRef)for(let h=0;h<2;h++)feed.kick=Math.max(feed.kick,
       +Math.hypot(...reach[h].map((x,j)=>(x-prevRef[h][j])*hz)).toFixed(2));
     prevRef=reach;
     if(ft.b.to){
       feed.reach=mm(extension-front);feed.load=mm(peakY-level);
       origin=b.pos.clone();
     }
   }
   if(ft.b?.to && start<0){
     start=i;
     if(!origin)throw Error('No delivery');
   }
   if(ft.b?.to && !ft.b.bn && (i-start)*dt<=.11){
     for(let h=0;h<2;h++)feed.error=Math.max(feed.error,mm(palms(h)[1]-prevRef[h][1]));
   }
   if(ft.b?.bn)bounce=true;
   if(ft.stage==='aim' && got<0)got=i;
   if(start<0)continue;
   const p=[0,1].map(j=>{
     const v=a.palm(j,[]),d=a.handContact(j,[],null,b.pos)-.12;
     return [mm(d),mm(Math.hypot(v[0]-b.pos.x,v[1]-b.pos.y,v[2]-b.pos.z)),v,a.body.D.slice(36+j*16,40+j*16)];
   });
   let mx=0,v=0,angle=0;
   if(prev){
     v=hz*b.pos.distanceTo(prev.pos);
     for(let j=0;j<2;j++){
       mx=Math.max(mx,hz*Math.hypot(...p[j][2].map((x,i)=>x-prev[j][2][i])));
       const q=p[j][3],last=prev[j][3];
       angle=Math.max(angle,2*Math.acos(Math.min(1,Math.abs(q.reduce((s,x,i)=>s+x*last[i],0))))*hz);
     }
   }
   prev=p;prev.pos=b.pos.clone();
   const gap=Math.min(p[0][0],p[1][0]);
   if(got<0 || (i-got-1)*dt<.23){
     if(got>=0)peak=Math.max(peak,v);
     arm=Math.max(arm,mx);
     roll=Math.max(roll,angle);
   }
   if(got<0)incoming=Math.min(gap,incoming);
   else if((i-got-1)*dt<.23){
     low=Math.min(low,gap);high=Math.max(high,gap);
     palm=Math.max(palm,Math.min(p[0][1],p[1][1]));
     grip++;
     if(b.holder!==q || q.drib || q.action || ft.k!==+second)throw Error('FT interrupted '+[q.model,ft.k,q.action,q.drib]);
   }else{
     if(q.drib)dribbled=true;
     if(watch && ft.rt){
       // No airborne dribble samples or released shots. The routine
       // can be a breath, a turn, a lift, or a simple pause.
       if(q.drib || a.bl.fly || b.holder!==q || q.action || ft.stage!=='aim')
         throw Error('Lost the free-throw hold '+q.model);
       prep.n++;
       prep.kind??=a.an.ov?.c.n;
       prep.low=Math.min(prep.low,gap);prep.high=Math.max(prep.high,gap);
       prep.wrist=Math.max(prep.wrist,angle);
       prep.arm=Math.max(prep.arm,mx);prep.speed=Math.max(prep.speed,v);
       if(ft.t>ft.rt+.29){prep.complete=true;break}
       continue;
     }
     if(!watch && !dribbled && ft.t>.56)break;
     if(!dribbled || q.drib || a.bl.fly)continue;
     if(a.bl.m!=='hold'||q.action)break;
     if(pickup>=0 && (i-pickup-1)*dt>=.2)continue;
     if(pickup<0)pickup=i;
     end.n++;
     end.low=Math.min(end.low,gap);end.high=Math.max(end.high,gap);
     end.palm=Math.max(end.palm,Math.min(p[0][1],p[1][1]));
     end.arm=Math.max(end.arm,mx);end.ball=Math.max(end.ball,v);
     end.wrist=Math.max(end.wrist,angle);
     if(!watch && (i-pickup)*dt>=.2)break;
   }
 }
 return {model:q.model,hz,side,feed,second,bounce,start,got,grip,palm,incoming,low,high,dribbled,end,prep,
   arm:+arm.toFixed(2),roll:+roll.toFixed(2),peak:+peak.toFixed(2)};
}"""


async def main():
    os.environ['INIT']=SEED
    watch=os.getenv('FT_RITUAL')=='1'
    default='3,8,0,7,10' if watch else '13,3,10'
    slots=list(map(int,os.getenv('FT_SLOTS',default).split(',')))
    if os.getenv('FT_ROSTER')=='1':
        slots.extend(i for i in range(20) if i not in slots)
    rates=tuple(map(int,os.getenv('FT_HZ','30,60,120').split(',')))
    bad=[]
    async with G(int(os.getenv('PORT',8822)),(915,412),'manual&fast&botinput&norender&seed=7') as g:
        assert (await g.ev(START))[0]=='live'
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=110000)
        for slot in slots:
            model=(await g.ev(SWAP,slot))[0]
            try:
                for hz,side in product(rates,(1,-1)):
                    await g.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",7+slot)
                    r=await g.ev(RETURN,[hz,side,side<0,watch])
                    print(json.dumps(r),flush=True)
                    assert r['model']==model and r['bounce'] and r['got']>r['start']>=0,r
                    assert r['grip']>=.23*hz,r
                    feed=r['feed']
                    # The two hands must drive the pass down before release.
                    # A late overhead gesture used to rise 55 cm as the ball fell.
                    if (feed['low'] < -16 or feed['high'] > 22 or feed['reach'] < 60
                            or feed['load'] < 75 or feed['error'] > 108 or feed['kick'] > 9):
                        bad.append(r)
                    if watch:
                        prep=r['prep']
                        assert prep.get('complete') and prep['n']>=.25*hz,r
                        if not (-12<=prep['low']<=prep['high']<=12 and
                                prep['arm']<=9 and prep['wrist']<=24 and prep['speed']<=8):
                            bad.append(r)
                    end=r['end']
                    if r['dribbled']:
                        assert end['n']>0,r
                        if (end['low'] < -20 or end['high']>12 or end['palm']>200 or
                                end['arm']>15 or end['ball']>15 or end['wrist']>38):
                            bad.append(r)
                    if (min(r['incoming'],r['low']) < -12 or r['high']>12 or
                            r['palm']>180 or r['arm']>12 or r['peak']>12 or r['roll']>24):
                        bad.append(r)
            finally:
                await g.ev(SWAP,slot)
        assert not g.err,g.err
        assert not bad,bad

if __name__=='__main__':
    asyncio.run(main())
