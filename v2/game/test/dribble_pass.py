"""Turn out of a live dribble into a wing or trailer pass.

Both wings, using a real bounce, not a frozen actor. Set SEND_ROSTER=1
to rotate every starter and reserve, and SEND_HZ to select rates.
With SEND_LOB=1, raise the same pickup to an actual alley-oop and
follow the airborne catch through the dunk release on both wings.
Measure the crossover from guiding fingertips into the loaded catch.
"""
import asyncio
import json
import os
from itertools import product
from pass_direction import RESET
from receive_low import G, SEED, START, SWAP

# Keep the receiver in the lane when testing the overhead gather.
setup=RESET.replace('q=g.teams[0][(idx+2)%5]',
                    'q=lob?g.teams[0].find(r=>r!==p && r.canDunk):g.teams[0][(idx+2)%5]')
assert setup!=RESET
SEND = "([angle,hz,idx,hand,lob])=>{"+setup+r"""
 S.attack=[1,-1];
 g.setPos(p,5.7,-1.75,0);p.scripted=null;
 b.pass=null;b.state='loose';b.holder=null;b.pos.set(5.7,1.27,-1.37);
 g.giveBall(p,'pass');g.ctrl=p;
 // Shade either side for the approach. Leave the passing lane empty
 // to check a natural pivot without a screen, foul or interception.
 const I=g.inp,shade=g.teams[1][4];
 g.setPos(shade,5.7+(hand?1:-1)*3.9,1.25,0);
 shade.scripted={x:shade.pos.x,z:shade.pos.z};
 A.hand=hand;
 Object.assign(I,{mag:.73,x:.82,z:.32});
 let down=false;
 for(let i=0;i<hz*2;i++){
   g.tick(1,dt);
   if(b.holder!==p || S.phase!=='live')throw Error('interrupted '+[p.model,S.phase,b.state]);
   if(p.drib && A.bl.fly)down=true;
   if(down && !A.bl.fly)break;
 }
 const bl=A.bl,drib=bl.h;
 if(!down || !p.drib || bl.fly || drib<0)throw Error('no dribble '+p.model);
 g.setPos(shade,-10,-5.5,0);shade.scripted={x:-10,z:-5.5};
 const start=p.facing,dir=start+angle*Math.PI/180;
 const x=lob?10.5:p.pos.x+Math.sin(dir)*5,z=lob?(angle>0?-2.3:2.55):p.pos.z+Math.cos(dir)*5;
 g.setPos(q,x,z,Math.PI);q.scripted={x,z};
 const {P,D,fp}=A.body;
 const chest=()=>Math.atan2(P[35]-P[23],P[21]-P[33]);
 const prevChest=chest();
 const norm=a=>Math.atan2(Math.sin(a),Math.cos(a));
 const deg=a=>Math.round(norm(a)*180/Math.PI);
 const dist=(v,w)=>Math.hypot(v[0]-w[0],v[1]-w[1],v[2]-w[2]);
 const sample=()=>({pos:[bl.x,bl.y,bl.z],hands:[0,1].map(h=>({
   v:A.palm(h,[]),q:D.slice(36+h*16,40+h*16),f:fp[h].slice(0,12),
   gap:A.handContact(h,[],null,bl)-.12
 }))});
 let last=sample(),yaw=start,travel=0,lo=1,hi=-1,speed=0,wrist=0,digit=0,palm=0;
 g.doPass(p,q,12.5,lob);
 const kind=p.passKind,stroke=an.act?.stroke || an.ov?.stroke;
 if(!stroke || stroke.pickup!==drib)throw Error('missing pickup '+[kind,drib,p.model]);
 let width=0,unloaded=0,guided=0;
 for(let i=1;i<=hz;i++){
   g.tick(1,dt);
   if(S.phase!=='live')throw Error('bad pass '+[S.phase,angle,p.model]);
   const f=sample();
   if(stroke.clip.wingStep){
     const c=A.body.c;
     width=Math.max(width,Math.hypot(P[48]-P[60],P[50]-P[62])/A.k);
     // Account for the different heights of a rotating toe and a heel.
     // During load transfer a step must have at least one support.
     const gap=Math.min(P[49]-c.ankleY,P[61]-c.ankleY,P[52]-c.toeY,P[64]-c.toeY);
     if(stroke.u>.24 && stroke.u<.85 && gap>.045*A.k)unloaded+=dt;
   }
   travel+=Math.abs(norm(p.facing-yaw));yaw=p.facing;
   for(let h=0;h<2;h++){
     const a=last.hands[h],v=f.hands[h];
     palm=Math.max(palm,hz*dist(a.v,v.v));
     const dot=Math.abs(a.q.reduce((n,x,k)=>n+x*v.q[k],0));
     wrist=Math.max(wrist,hz*2*Math.acos(Math.min(1,dot)));
     for(let j=0;j<a.f.length;j++)digit=Math.max(digit,hz*Math.abs(a.f[j]-v.f[j]));
   }
   const gap=Math.min(f.hands[0].gap,f.hands[1].gap);
   if(lob && stroke.u>.70 && f.hands.every(v=>v.gap<.015))guided++;
   speed=Math.max(speed,hz*dist(f.pos,last.pos));
   lo=Math.min(lo,gap);hi=Math.max(hi,gap);
   if(!bl.on){
     if(b.state!=='pass' || b.pass?.to!==q)throw Error('wrong target '+[p.model,angle,b.state]);
     const line=Math.atan2(b.vel.x,b.vel.z),h=stroke.hand;
     const push=h<0 ? f.pos : f.hands[h].v;
     const arm=Math.atan2(push[0]-P[9],push[2]-P[11]);
     const vel=v=>+v.toFixed(2),mm=v=>Math.round(1000*v);
     const result={model:p.model,hz,angle,drib,kind,h,release:i,lo:mm(lo),hi:mm(hi),
       width:mm(width),unloaded:Math.round(1000*unloaded),
       speed:vel(speed),wrist:vel(wrist),palm:vel(palm),digit:vel(digit),
       travel:Math.round(travel*180/Math.PI),hips:deg(yaw-start),shoulders:deg(chest()-prevChest),
       flight:deg(line-start),pose:deg(chest()-line),aim:deg(arm-line),
       throwing:mm(h<0?gap:f.hands[h].gap)};
     if(lob){
       Object.assign(result,{receiver:q.model,lob:!!b.pass.lob,guided,caught:false,dunk:false});
       q.scripted=null;
       const arms=[[],[]],a=q.A;
       let hold=-1,samples=0,peak=0,step=0,low=1,high=-1,previous=null;
       let fingers=0,first=null,early=0;
       for(let k=0;k<hz*2.2;k++){
         g.tick(1,dt);
         if(hold<0 && b.state==='loose' && b.pass?.to===q && b.pass.rolled){
           if(b.holder || q.oop || q.dunk || q.A.bl.on || q.A.fix || q.A.rim || q.noGrabT<.4)
             throw Error('Stale attachment on dropped lob '+q.model);
           result.dropped=true;
           break;
         }
         if(b.holder===q && hold<0){
           result.caught=true;hold=k;
         }
         // Include the step into the catch. A smooth airborne arc
         // can still hide a one-frame switch of the supporting wrist.
         if(q.action==='dunkcatch' || b.holder===q && k-hold<.1*hz){
           let contact=Infinity,radius=Infinity;
           for(let h=0;h<2;h++){
             const arm=arms[h],v=a.palm(h,[]);
             if(b.holder===q || q.dunk?.guiding){
               if(arm.length)peak=Math.max(peak,hz*dist(v,arm));
               radius=Math.min(radius,dist(v,b.pos.toArray()));
               contact=Math.min(contact,a.handContact(h,[],null,b.pos)-.12);
             }
             arms[h]=v;
           }
           if(q.dunk?.guiding){
             fingers++;early=Math.max(early,Math.abs(contact));
           }
           if(b.holder===q){
             if(!samples)first=mm(radius);
             low=Math.min(low,contact);high=Math.max(high,contact);
             if(previous)step=Math.max(step,hz*previous.distanceTo(b.pos));
             previous=b.pos.clone();
             samples++;
           }
         }
         if(b.state==='shot'){
           result.dunk=b.shot?.shooter===q && b.shot.kind==='dunk';
           break;
         }
         if(S.phase!=='live'||b.holder&&b.holder!==q||b.state==='loose')break;
       }
       Object.assign(result,{samples,first,early:mm(early),fingers,
         low:mm(low),high:mm(high),handStep:vel(peak),step:vel(step)});
     }
     return result;
   }
   last=f;
 }
 throw Error('did not release '+[p.model,angle,hz]);
}"""


async def main():
    os.environ['INIT']=SEED
    full=os.getenv('SEND_ROSTER')=='1'
    rates=tuple(map(int,os.getenv('SEND_HZ','30,60,120,144,240').split(',')))
    lob=os.getenv('SEND_LOB')=='1'
    default='35,-35' if lob else '48,-48,84,-84,155,-155'
    angles=tuple(map(int,os.getenv('SEND_ANGLES',default).split(',')))
    slots=[4,0,8]+([i for i in range(20) if i not in (4,0,8)] if full else [])
    bad=[]
    async with G(port=8797 if lob else 8796,size=(844,390),q='manual&fast&pr=.5&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0]=='live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=110000)
        for i in slots:
            model=(await game.ev(SWAP,i))[0]
            try:
                for hz,angle in product(rates,angles):
                    for attempt in range(6):
                        await game.ev("n=>{resetRandom(n);__g.newGame();__g.S.introT=99}",7+i+101*attempt)
                        r=await game.ev(SEND,[angle,hz,4,int(angle>0),lob])
                        print(json.dumps(r),flush=True)
                        assert r['model']==model and r['kind']!='behind',r
                        contact=(r['lo']>=-20 and r['hi']<=12 and abs(r['throwing'])<=12 and
                                 r['speed']<=15 and r['palm']<=15 and r['wrist']<=38 and r['digit']<=22)
                        if not r.get('dropped'):
                            break
                        # Keep all release and guidance checks for a real fumble.
                        # A failed catch without the contest roll gets no retry.
                        assert (lob and contact and r['lob'] and not r['caught'] and
                                not r['dunk'] and r['h']==-1 and r['guided'] and
                                r['release']<=.56*hz and abs(r['pose'])<=15 and
                                abs(r['aim'])<=10 and r['early']<=10 and
                                r['handStep']<17),r
                    else:
                        raise AssertionError(('No loaded catch',r))
                    if lob:
                        if not (contact and r['lob'] and r['caught'] and r['dunk'] and
                                r['h']==-1 and r['guided'] and r['release']<=.56*hz and
                                abs(r['pose'])<=15 and abs(r['aim'])<=10 and
                                r['samples']>=.1*hz and r['first'] is not None and
                                r['first']<=170 and r['early']<=10 and
                                -10<=r['low']<=r['high']<=10 and
                                r['handStep']<17 and r['step']<11):
                            bad.append(r)
                        continue
                    # A sideways flight by itself can hide a straight-ahead
                    # two-hand push. Require the pelvis and shoulder line to
                    # open on the receiver's side before the last contact.
                    side=1 if angle>0 else -1
                    hip_turn=60 if abs(angle)>=120 else 32 if abs(angle)>=63 else 10
                    chest_turn=min(80,abs(angle)*.50)
                    if not (contact and r['width']<=1000 and r['unloaded']<=40 and
                            abs(r['aim'])<=35 and abs(r['pose'])<=65 and r['travel']<=200 and
                            r['flight']*side>0 and r['hips']*side>=hip_turn and
                            r['shoulders']*side>=chest_turn):
                        bad.append(r)
            finally:
                await game.ev(SWAP,i)
        assert not game.err,game.err
        assert not bad,(len(bad),bad[:3])



if __name__=='__main__':
    asyncio.run(main())
