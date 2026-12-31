"""The mobile shot button through a live change of control.

Start the pass in the actual 5v5 tick, then send the HUD a touch just
before the catch, on the catch, or afterwards. Require an actual release
and a clean handoff of the controls. Never force a basket.
"""
import asyncio
import json
import os
from itertools import product

from paint_finish import G, SEED, START, SWAP, reset


PLAY = reset.replace("kind=>{", "([s,hz,mode,timing,seed])=>{").replace(
    "const s=S.attack[0];", "S.attack=[s,-s];") + r"""
  const b=g.ball,dt=1/hz,bx=12.725*s;
  const tick=()=>{if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}g.tick(1,dt)};
  const btn=document.getElementById('b1');
  const touch=event=>btn.dispatchEvent(new PointerEvent(event,{
    pointerId:12,pointerType:'touch',bubbles:true,cancelable:true}));
  Object.assign(I,{b1Down:false,b1Up:false,b3Down:false,b3Up:false});
  for(const p of g.players){
    p.scripted={x:p.pos.x,z:p.pos.z};p.noGrabT=p.stealCD=6;p._arr=false;
  }
  const [depth,wing]=({middle:[5.18,2.3],corner:[3.2,6.38],three:[5.17,-5.62],blind:[5.17,-5.62],turning:[5.17,-5.62],
                block:[.68,-.25],rim:[.05,.08],base:[-.3,-.82]})[mode];
  // Cross the near shoulder on a wing three. Change the angle at
  // the point, leaving both the pass selector and the receiver live.
  const x=bx-depth*s,z=wing*s;
  const cross=mode==='blind'||mode==='turning';
  const px=x-s*(mode==='corner'?2.65:cross?3.24:4.8);
  const pz=z*(cross?.12:.4);
  h.scripted=null;h.noGrabT=q.noGrabT=0;
  // Start a no-look pass facing the rim. If facing the receiver
  // first, the turn after 350 ms may still be short of the window.
  // Exercise that original setup independently on the same wing.
  g.ctrl=h;g.setPos(h,px,pz,mode==='blind'?Math.atan2(bx-px,-pz):Math.atan2(x-px,z-pz));
  g.setPos(q,x,z,Math.atan2(px-x,pz-z));q.scripted={x,z};
  Object.assign(b,{holder:null,pass:null,state:'loose'});
  b.pos.set(px+.32*s,1.2,pz);g.giveBall(h,'pass');
  for(let i=0;i<Math.ceil(hz*.35);i++)tick();
  if(mode==='corner'){
    q.scripted=null;q.vel.z=q.A.an.sim.vz=q.A.an.goal.vz=s*2.75;
  }
  const dx=q.pos.x-h.pos.x,dz=q.pos.z-h.pos.z;
  const sn=Math.sin(h.facing),cs=Math.cos(h.facing);
  const angle=Math.abs(Math.atan2(dx*cs-dz*sn,dx*sn+dz*cs));
  window.__shots=[];resetRandom(seed);g.doPass(h,q);
  const windup=timing==='windup' || timing==='quick';
  const graze=['graze','grazeTap','scramble'].includes(timing);
  const early=graze || ['lead','tap','turnover'].includes(timing);
  let thrown,press,receive,lift,release,button,kind,match=false,wrong=false,out=false;
  let up=false,grade,clip,drift=0,centre,caught,cut=false;
  for(let i=0;i<hz*3.7;i++){
    const feed=b.state==='pass' && b.pass?.to===q && b.pass;
    if(feed && thrown==null){thrown=i;kind=feed.kind;q.scripted=null}
    if(press==null && (windup ? b.holder===h && h.action==='pass' && i>=Math.ceil(hz*.04) :
         early ? feed && (feed.T-feed.t<.116 ||
         Math.hypot(q.pos.x-b.pos.x,q.pos.z-b.pos.z)<1.45) :
         receive!=null && i-receive-1>=Math.round((timing==='late'?.065:0)*hz))){
      if(early || windup){g.hud();button=document.getElementById('b1t').textContent}
      touch('pointerdown');press=i;
      if(!I.b1Down)throw Error('missed touch');
    }
    if(press!=null && !up && ((timing==='tap' || timing==='quick') && i>press ||
       q.sh && q.sh.t>=q.sh.T || i-press>hz*.54)){
      up=true;touch('pointerup');
    }
    tick();
    if(receive==null && b.pass?.deflected)cut=true;
    if(b.holder===q && receive==null){
      receive=i;centre=q.pos.clone();caught=g.ctrl===q;
    }
    if(graze && press!=null && !match){
      // Isolate input ownership from the path of a random deflection.
      // Reproduce the loose-ball state on a shirt brush 17 ms before
      // control. A slower recovery or a released tap cannot auto-shoot.
      if(!b.pass?.quickShot || b.state!=='pass')throw Error('missing held press');
      Object.assign(b.pass,{deflected:true,carom:g.teams[1][1],
        caromTime:S.gameT-(timing==='scramble'?.15:.017)});
      b.state='loose';b.lastTeam=1;
      g.giveBall(q,'loose');match=true;
      if(timing==='grazeTap'){touch('pointerup');up=true}
    }
    if(timing==='turnover' && press!=null && !match){
      if(!b.pass?.quickShot || b.state!=='pass')throw Error('press did not precede catch');
      // A defender takes this pass. The shot may not follow the input
      // to the other team or the next possession.
      g.giveBall(g.teams[1][1],'steal');touch('pointerup');up=true;match=true;
    }
    if(press!=null && receive==null && (h.sh || h.action==='rebound' ||
           h.action==='block' || q.sh))wrong=true;
    if(thrown!=null && release==null){
      out ||= Math.abs(q.pos.x)>=g.HX || Math.abs(q.pos.z)>=g.HZ;
      wrong ||= !!h.sh || ['shoot','layup','dunk'].includes(h.action);
      if(receive!=null)drift=Math.max(drift,q.pos.distanceTo(centre));
      if(lift==null && (q.sh || q.appr || q.queue?.shot ||
          ['shoot','layup','dunk'].includes(q.action))){
        lift=i;clip=q.act?.c.n;
      }
      if(!clip && ['shoot','layup','dunk'].includes(q.action))clip=q.act?.c.n;
      if(__shots.length){release=i;grade=q.shotGrade?.name;break}
    }
    if(match && timing!=='graze' && i-press>hz*.16)break;
    if(S.phase!=='live' || receive!=null && i-receive>hz*1.8)break;
  }
  if(!up)touch('pointerup');
  const ms=t=>!Number.isFinite(t)?null:Math.round(t*dt*1000);
  // Someone reading the lane got a hand to it first. That is a different
  // play, repeat it with the next draw.
  if(cut && !match)return {read:true};
  return {model:q.model,side:s,hz,mode,timing,kind,angle,thrown,press,button,receive,caught,lift,release,
          clip,match,wrong,out,grade,drift:Math.round(1000*drift),
          ms:ms(release-receive),wait:ms(lift-Math.max(press,receive))};
}"""


async def main():
    os.environ['INIT'] = SEED
    rates = list(map(int, os.getenv('SHOT_HZ','30,120').split(',')))
    slots = list(map(int, os.getenv('SHOT_SLOTS','4,2').split(',')))
    if os.getenv('SHOT_ALL') == '1':
        slots += [i for i in range(20) if i not in slots]
    view = tuple(map(int,os.getenv('SHOT_VIEW','844,390').split(',')))
    cases = os.getenv('SHOT_CASES','three,corner,rim').split(',')
    if 'blind' in cases and 'turning' not in cases:
        cases.append('turning')
    inputs = os.getenv('SHOT_INPUT','windup,quick,lead,tap,catch,late,turnover').split(',')
    errors = []
    async with G(port=8908, size=view, q='manual&fast&pr=.5&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0] == 'live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=180000)
        for index in slots:
            model = (await game.ev(SWAP,index))[0]
            try:
                for hz, side, mode, timing in product(
                    rates, (1,-1), cases,
                    inputs + (['graze','grazeTap','scramble'] if index==slots[0] and
                              'SHOT_INPUT' not in os.environ else [])
                ):
                    await game.ev('n=>{resetRandom(n);__g.newGame();__g.S.introT=99}',7+index)
                    row = await game.ev(PLAY, [side,hz,mode,timing,7+index])
                    for again in range(1,4):
                        if not row.get('read'): break
                        await game.ev('n=>{resetRandom(n);__g.newGame();__g.S.introT=99}',107*again+index)
                        row = await game.ev(PLAY, [side,hz,mode,timing,107*again+index])
                    print(json.dumps(row,ensure_ascii=False),flush=True)
                    assert row['model'] == model
                    if mode=='blind':
                        assert .88<row['angle']<1.6 and row['kind']=='lookaway',row
                    elif mode=='turning':
                        expected='lookaway' if .88<row['angle']<1.6 else 'passC'
                        assert row['kind']==expected,row
                    if timing in ('turnover','grazeTap','scramble'):
                        failed = not row['match'] or row.get('lift') is not None or row.get('release') is not None
                    else:
                        if timing in ('windup','quick'):
                            assert row['press']<row['thrown']<=row['receive'],row
                        failed = (not row.get('caught') or not row.get('release') or
                                  not row.get('clip') or row['lift'] < row['receive'] or
                                  row['wait'] > 200 or row['ms'] > 1450)
                    if (failed or timing in ('lead','tap','turnover','windup','quick') and row.get('button')!='接投' or row['wrong'] or row['out'] or
                            mode=='rim' and row['drift']>235):
                        errors.append(row)
            finally:
                await game.ev(SWAP,index)
        assert not game.err,game.err
    assert not errors,(len(errors),errors[:3])


if __name__=='__main__':
    asyncio.run(main())
