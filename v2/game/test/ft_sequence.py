"""Three shots immediately after the tip, without teleporting the officials.

FT_EXPRESSIONS=1 FT_HZ=30 FT_STARTERS=4 python test/ft_sequence.py
FT_VIEW=915,412 FT_HZ=30,60,120 FT_STARTERS=4,0 CLUBS=2,3 python test/ft_sequence.py
FT_RETURN_ONLY=1 FT_HZ=30,120,240 FT_STARTERS=4,0,2,1,3 CLUBS=4,5 python test/ft_sequence.py
"""
import asyncio
from itertools import product
import json
import os
from ft_return import G, SEED, START

TRIP = r"""([hz,n,side,returnOnly,performance])=>{
  const g=__g,S=g.S,b=g.ball,I=g.inp,dt=1/hz,mm=x=>Math.round(x*1000);
  resetRandom(n+7);
  g.newGame();
  S.introT=99;
  const step=()=>{
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    g.tick(1,dt);
  };
  for(let i=0;i<hz*12 && !(S.phase==='live' && b.state==='held');i++)step();
  if(S.phase!=='live')throw Error('tip '+S.phase);
  const q=g.teams[0][n],body=q.A.body;
  // The first dead ball can precede the crew's rotation to the wing.
  // Mirror the attacking end while the tip official is still at centre.
  S.attack=[side,-side];
  if(b.holder){b.holder.A.drop();b.holder=null}
  b.state='dead';
  S.ft=S.rb=null;
  g.startFT(q,3,false);
  const attr=body.c.geo0.attributes,v=attr.position.array;
  const joints=attr.skinIndex.array,weights=attr.skinWeight.array,feet=[];
  for(let j=0;j<v.length/3;j++){
    if([16,17,20,21].includes(joints[4*j]))feet.push(j);
  }
  if(!feet.length)throw Error('shoe vertices missing');
  const shoe=()=>{
    const M=body.sk.data;
    let toe=-Infinity;
    for(const j of feet){
      let x=0,w=0;
      for(let k=j*4;k<j*4+4;k++){
        const a=joints[k]*16,t=weights[k];
        x+=t*(M[a]*v[j*3]+M[a+4]*v[j*3+1]+M[a+8]*v[j*3+2]+M[a+12]);
        w+=t;
      }
      toe=Math.max(toe,side*x/w);
    }
    return mm(toe-8.535);
  };
  const f=S.ft,passes=[],cam=g.camera,P=b.pos.clone(),project=b.pos.clone();
  const gap=a=>mm(Math.min(...[0,1].map(h=>a.handContact(h,[],null,b.pos)))-.12);
  let active=null,request=-1,last=null,lead=null,bounced=false;
  // A ball can be seated during the bounce but cut through a palm on
  // the return, or get left behind as the lead walks around a player.
  let transfer=null;
  // Run camera tracking but skip the extra render pass in the isolated
  // portrait. ft_camera.py separately checks the foreground cutout.
  g.renderer.render=()=>{};
  const expressions=performance ? {delivery:0,catch:0,settle:0,aim:0,watch:0,idle:0}:null;
  for(let i=0;i<55*hz;i++){
    I.b1Down=I.b1Up=false;
    if(f.stage==='aim' && f.t>(performance?1.78:.48) && !q.A.bl.fly && !q.action && request!==f.k){
      request=f.k;
      I.b1=I.b1Down=true;
    }
    if(q.sh && q.sh.shown>=q.sh.T && I.b1){
      I.b1Up=true;
      I.b1=false;
    }
    const handoff=S.rb,sender=b.holder;
    step();
    g.camStep(dt);
    if(S.phase!=='ft')break;
    const l=f.b;
    if(performance){
      // Run the actual face and uniform updates at game camera size.
      // A visible shooter needs to react before and after the catch,
      // and the lane must not go back to bench idles during the shot.
      g.render(dt);
      const face=q.face;
      if(face.E[5].w>.5){
        if((l?.serve||l?.to) && face.cn==='catchEye')expressions.delivery++;
        if(f.stage==='aim'){
          if(face.cn==='catchSet')expressions.catch++;
          if(face.cn==='settle')expressions.settle++;
          if(face.cn==='lineSet')expressions.aim++;
        }
        if(f.stage==='flight' && (face.cn==='aim'||face.cn==='track'))expressions.watch++;
      }
      if(f.stage==='aim' || f.stage==='flight'){
        // Hidden characters retain their previous cn until they re-enter
        // the camera. Check what is displayed, including that first frame.
        for(const p of g.players)if(p.onCourt && p.ftSpot && p.face.E[5].w>.5 &&
            ['yawn','doze'].includes(p.face.cn))expressions.idle++;
      }
    }
    if(handoff && sender && handoff.h===sender && (handoff.st==='pass'||handoff.st==='air')){
      transfer??={from:sender.model,back:0,carry:0};
      const d=gap(sender.A);
      transfer.back=Math.max(transfer.back,Math.abs(d));
      if(handoff.st==='air')transfer.release=d;
    }
    if(!l?.serve && (handoff?.st==='ref'||l?.has)){
      transfer??={carry:0};
      const d=gap((handoff?.r||l.r).A);
      transfer.carry=Math.max(transfer.carry,Math.abs(d));
    }
    // Stress the short return right after the tip without having
    // to wait for the other two free throws at high refresh rates.
    if(returnOnly && !S.rb && transfer?.from && l?.has)
      return {model:q.model,hz,side,transfer};
    if(l?.serve && !active){
      let lane=0,walk=0,spots=0;
      for(const p of g.players){
        if(p===q || !p.ftSpot || !p.onCourt || Math.abs(p.ftSpot.x)<8.535)continue;
        spots++;
        lane=Math.max(lane,mm(Math.hypot(p.pos.x-p.ftSpot.x,p.pos.z-p.ftSpot.z)));
        walk=Math.max(walk,mm(p.vel.length()));
      }
      active={lane,walk,spots,start:i,wait:mm(f.t),station:mm(Math.hypot(q.pos.x-q.ftSpot.x,q.pos.z)),
        speed:mm(q.vel.length()),face:Math.round(Math.sin(q.facing)*side*100),
        gap:0,impulse:0,edge:0,shoe:-Infinity,bounces:0,feed:0};
      lead=l.r;
      // The lead may have just picked up the return facing the
      // baseline. A blind feed at the setup timeout used to pass the
      // angle check on the shooter but not on the official.
      active.square=mm(Math.cos(Math.atan2(q.pos.x-lead.pos.x,q.pos.z-lead.pos.z)-lead.facing));
      active.planted=!lead.A.an.pvS?.st;
      active.eye=cam.position.toArray().map(mm);
      active.transfer=transfer;
      transfer=null;
      passes.push(active);
      bounced=false;
    }
    if(active){
      if(g.CU.p)throw Error('portrait during handoff');
      if(cam.position.toArray().some((u,k)=>Math.abs(mm(u)-active.eye[k])>1))
        throw Error('Moving camera during the bounce '+[q.model,hz,side,i]);
      const speed=b.pos.distanceTo(P)*hz;
      if(!lead||lead.hidden||lead.role!==1||l&&l.r!==lead)throw Error('lead changed');
      for(const v of [null,body,lead.A.body]){
        if(v)project.fromArray(v.P,15);
        else project.copy(b.pos);
        project.project(cam);
        active.edge=Math.max(active.edge,mm(Math.abs(project.x)),mm(Math.abs(project.y)));
      }
      // A ball can be inside the frame yet disappear behind the near
      // rebounder. Check sight lines to the whole leather, including
      // its lowest point, in front of each moving head, torso and arm.
      const eye=cam.position,ball=b.pos,ray=project.subVectors(ball,eye);
      const L=ray.lengthSq();
      let room=Infinity;
      for(const v of g.players){
        if(v===q || !v.onCourt || !v.A)continue;
        const a=v.A.body.P;
        const clearance=(k,r,dy=0)=>{
          const x=a[k*3]-eye.x,y=a[k*3+1]+dy-eye.y,z=a[k*3+2]-eye.z;
          const t=(x*ray.x+y*ray.y+z*ray.z)/L;
          if(t<=0 || t>=1)return;
          room=Math.min(room,Math.hypot(x-t*ray.x,y-t*ray.y,z-t*ray.z)-r-.12*t);
        };
        clearance(5,.15,.07);
        clearance(3,.24);
        for(const h of [7,11]){
          clearance(h,.116);
          clearance(h+1,.075);
          clearance(h+2,.097);
        }
      }
      active.room=Math.min(active.room??999,mm(room));
      if(room<0)active.blocked=(active.blocked||0)+1;
      if(f.stage==='aim'){
        active.catch=gap(q.A);
        active.clock=mm(f.t);
        active.duration=mm((i-active.start)/hz);
        last=active;
        active=null;
      }else if(l.to){
        if(l.bn && !bounced)active.bounces++;
        bounced=l.bn;
        active.floor=Math.min(active.floor??Infinity,mm(b.pos.y));
      }else{
        active.feed++;
        active.impulse=Math.max(active.impulse,mm(speed));
        active.gap=Math.max(active.gap,Math.abs(gap(lead.A)));
      }
    }
    if(last && f.stage==='aim' && (q.action!=='ftshoot' || !q.released))last.shoe=Math.max(last.shoe,shoe());
    P.copy(b.pos);
  }
  return {model:q.model,side,hz,request,phase:S.phase,passes,expressions};
}"""


def check(row):
    assert row['phase']=='live' and row['request']==2 and len(row['passes'])==3,row
    for p in row['passes']:
        transfer=p['transfer']
        assert transfer and transfer['carry']<=12,p
        if 'from' in transfer:
            assert transfer['back']<=12 and abs(transfer['release'])<=12,p
        assert p['spots']==5 and p['lane']<=500 and p['walk']<890,p
        assert p['wait']<12000 and p['station']<370 and p['speed']<435 and p['face']>=96,p
        assert p['square']>=930 and p['planted'] and p['clock']<=1,p
        assert p['gap']<=10 and p['impulse']<6000 and p['feed']>=row['hz']*.28,p
        assert p['bounces']==1 and 119<=p['floor']<=220 and abs(p['catch'])<=12,p
        assert 880<=p['duration']<=1210 and p['edge']<950,p
        assert p['room']>=0 and not p.get('blocked'),p
        assert -1100<p['shoe']<=0,p


async def main():
    os.environ['INIT']=SEED
    size=tuple(map(int,os.getenv('FT_VIEW','844,390').split(',')))
    rates=list(map(int,os.getenv('FT_HZ','30,60').split(',')))
    players=list(map(int,os.getenv('FT_STARTERS','4,0').split(',')))
    return_only=os.getenv('FT_RETURN_ONLY')=='1'
    perform=os.getenv('FT_EXPRESSIONS')=='1' and not return_only
    rows=[]
    async with G(port=int(os.getenv('PORT',8835)),size=size,
                 q='manual&fast&botinput&norender&seed=7&pr='+('1' if perform else '.37')) as g:
        assert (await g.ev(START))[0]=='live'
        await g.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=110000)
        for case in product(rates,players,[1,-1]):
            row=await g.ev(TRIP,[*case,return_only,perform])
            print(json.dumps(row),flush=True)
            rows.append(row)
        assert not g.err,g.err
    for row in rows:
        if return_only:
            # The retriever used to drag a finger through the ball
            # just before the two-hand release at 240 Hz.
            r=row.get('transfer')
            assert r and r['from'] and max(r['back'],r['carry'],abs(r['release']))<=12,row
        else:
            check(row)
            if perform:
                counts=row['expressions']
                assert not counts['idle'],row
                for name in ('delivery','catch','settle','aim','watch'):
                    assert counts[name]>0,(name,row)


if __name__=='__main__':
    asyncio.run(main())
