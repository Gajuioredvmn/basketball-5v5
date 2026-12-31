"""Button-to-basket checks in the real 5v5 court, including the last bounce.

PAINT_CASES=postCentre,postHook,postTurn checks the hold button and a
one-frame direction input on the last dribble before a post attempt.
PAINT_ROSTER=1 rotates all 20 players. PAINT_HZ and PAINT_CASES accept CSV.
PAINT_RUNUP varies the approach in metres to catch the last dribble at
different phases, without setting any internal bounce or grip state.
PAINT_CASES=clutch,wing checks the second lift on a straight and diagonal
drive. PAINT_LANE can also fix the approach side independently of the hoop.
PAINT_CASES=power,behind,turn,line checks planted finishes with the
player directly below the rim or between the rim and the baseline.
Use late,last to delay the button until the final step on a full drive.
Use fake,fake2,fake3,fake4,fake5 for a step through after a pump fake.
These start after the fake with the dribble spent and record the last
planted step separately from the motion during the jump.
The shot outcome is seeded to test both branches, never used to move the
ball after launch. Nobody contests the shot. A defender can still block
the same move in a game.
"""
import asyncio
import json
import os
from itertools import product

from receive_low import G, SEED, START, SWAP, SETUP


reset, split, _ = SETUP.partition("    g.setPos(h,")
assert split
DRILL = reset.replace("kind=>{", "([side,hz,dep,lat,mode,make,seed,length],track=null)=>{").replace(
    "const s=S.attack[0];", "const s=side;S.attack=[s,-s];") + r"""
  const p=q,a=p.A,b=g.ball,dt=1/hz,bx=s*12.725;
  const rim=v=>Math.hypot(v.x-bx,v.z);
  const mm=x=>Math.round(1000*x);
  const point=v=>[mm((v.x-bx)*s),mm(v.y),mm(v.z*s)];
  const clutch=mode==='clutch'||mode==='wing';
  const stride=mode==='last',late=mode==='late'||stride;
  const boost=mode==='power'||mode==='behind'||stride;
  const light=mode==='runner';
  const run=clutch||mode==='drive'||mode==='scoop'||late||light;
  for(const other of g.players){
    other.scripted={x:other.pos.x,z:other.pos.z};
    other.stealCD=4;other.noGrabT=4;
  }
  p.scripted=null;p.noGrabT=0;p.forceLU=p.forceDK=p.forceStyle=null;
  p.floater=p.reverse=p.clutched=false;
  const x=bx-s*(run?length:dep),z=s*lat*(run?1.9:1);
  const pump=mode.startsWith('fake');
  const post=mode.startsWith('post');
  const yaw=post?(Math.hypot(dep,lat)>.005?Math.atan2(-dep*s,lat*s):-s*1.57):
    mode==='fake'?-Math.atan2(s*.552,.834):
    run||pump?Math.atan2(bx-x,-z):s*Math.PI/2;
  g.ctrl=p;g.setPos(p,x,z,yaw);g.giveBall(p,'pass');
  Object.assign(I,{b1:false,b1Down:false,b1Up:false,b3Down:false,b3Up:false,mag:0,sprintHeld:false});
  const tick=()=>{
    if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
    g.tick(1,dt);
    if(track)track.frame(g,dt);
  };
  const drive=()=>{
    const r=rim(p.pos)||1;
    Object.assign(I,{mag:1,x:(bx-p.pos.x)/r,z:-p.pos.z/r});
  };
  const gather=()=>{
    drive();
    if(light){I.x*=.61;I.z*=.61;I.mag=.61}
  };
  for(let i=0;i<Math.max(10,Math.round(.35*hz));i++)tick();
  if(run){
    for(let i=0;i<3*hz && rim(p.pos)>dep;i++){drive();tick()}
    if(light)gather();
    if(mode==='scoop')p.forceLU='lB';
    if(clutch)p.forceLU='lC';
  }else{
    // A received pass can shift the stance during the warmup. Translate
    // the whole held pose once so the button press is on the exact mark.
    const dx=x-p.pos.x,dz=z-p.pos.z;
    g.setPos(p,x,z,yaw);
    for(const v of [a.bl,b.pos]){v.x+=dx;v.z+=dz}
    if(a.catchHands)for(let k=0;k<9;k+=3){a.catchHands[k]+=dx;a.catchHands[k+2]+=dz}
    tick();
  }
  if(post){
    I.footHold=true;tick();I.footHold=false;
    for(let j=0;j<Math.round(hz*.29);j++)tick();
    if(!p.post)throw Error('failed to establish post position');
    if(mode!=='postCentre'){
      const r=rim(p.pos)||1;
      if(mode==='postHook'){I.z=(p.pos.x-bx)/r;I.x=-p.pos.z/r}
      else {I.z=-p.pos.z/r;I.x=(bx-p.pos.x)/r}
      I.mag=1;
    }
  }
  let take,travel=0;
  const x0=p.pos.x,z0=p.pos.z,init=mm(rim(p.pos)),model=p.model;
  let clip,action,first,release,shot,flight,origin,hit,basket=false,pressed=true;
  let drift=0,arm=0,handMin=1,handMax=-1,grip=0,iron=1,glass=1,speed=0;
  let last,peak=-10,blocked=false,scoop,elbow=0;
  const elbowPos=[[],[]];
  const hands=[[],[]],pad=[];
  const pts=a.S.hand.map(hand=>new Float64Array(hand.surface.length*3));
  let rail=1,board=1,after=1,follow=0;
  const prev=[[],[]];
  // Cover both hands through the change from a loaded wrist to an
  // unloaded one. No simplified capsule or centre-only finger test.
  function sweep(hand){
    const w=hand?39:27;
    if(a.body.P[w+1]<2.52)return;
    const O=pts[hand],d=a.handContact(hand,pad,O,b.pos)-.12;
    if(b.holder!==p)after=Math.min(after,d);
    // A live power finish can bend the rim during the follow-through.
    // Undo the rotation about the board hinge exactly as in dunk_live.
    // At takeoff and on an ordinary layup this is the original circle.
    const tilt=p.dunk?.grip?p.dunk.tilt||0:0,c=Math.cos(tilt),n=Math.sin(tilt);
    for(let k=0;k<O.length;k+=3){
      const y=b.pos.y-O[k+1];
      if(y<2.86)continue;
      const x=s*(b.pos.x-bx-O[k]),z=b.pos.z-O[k+2];
      if(y>2.896 && Math.abs(z)<.9145)board=Math.min(board,.381-x);
      const u=x-.361,v=y-3.048,r=Math.hypot(u*c+v*n+.361,z);
      rail=Math.min(rail,Math.hypot(r-.2376,v*c-u*n)-.0095);
    }
  }
  p.forceMake=make;resetRandom(seed);window.__shots=[];
  I.b3=I.sprintHeld=boost;
  let legs=0,angle=p.facing,mx=0,leg0=null;
  if(pump){
    p.fakeT=S.gameT-.52;p.usedDrib=true;p.drib=false;
    drive();
  }
  I.b1=I.b1Down=true;
  for(let i=0;i<hz*3.8;i++){
    if(post && i===1)I.mag=I.x=I.z=0;
    if(stride){I.x=s;I.z=0;I.mag=1}
    else if(run&&!clip)gather();
    if(boost&&i===Math.ceil(hz*.33))I.sprintHeld=I.b3=false;
    tick();
    if(track)track.step(g,p,b,bx,release,hit);
    if((pump || post) && release==null){
      if(!take && p.jy>.045)take=[p.pos.x,p.pos.z];
      if(take)travel=Math.max(travel,Math.hypot(take[0]-p.pos.x,take[1]-p.pos.z));
      const a=p.facing-angle;
      mx=Math.max(mx,Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))*hz);angle=p.facing;
      if(p.jy>.045 && leg0==null)leg0=mm(Math.hypot(p.pos.x-x0,p.pos.z-z0));
      legs=Math.max(legs,Math.hypot(p.vel.x,p.vel.z));
    }
    if(pressed && (late||boost||post ? i>=hz*.31 : p.action||p.queue||p.appr)){
      pressed=I.b1=I.b1Down=false;I.b1Up=true;
    }else if(!pressed)I.b1Up=false;
    if(!clip && ['layup','shoot','dunk'].includes(p.action)){
      first=i;action=p.action;clip=p.act.c.n;I.x=I.z=I.mag=0;
    }
    // Include the frame entering the second lift. A stable ball
    // and wrist can still hide an elbow flipping around the forearm.
    if(clip && clutch && release==null){
      const P=a.body.P;
      for(let h=0;h<2;h++){
        const e=h?36:24,old=elbowPos[h];
        if(p.clutched && old.length){
          const d=Math.hypot(P[e]-old[0],P[e+1]-old[1],P[e+2]-old[2]);
          elbow=Math.max(elbow,d*hz);
        }
        for(let j=0;j<3;j++)old[j]=P[e+j];
      }
    }
    if(clip && (release==null || i-release<=hz*.25)){
      for(let j=0;j<2;j++){
        sweep(j);
        const palm=a.palm(j,hands[j]),old=prev[j];
        if(old.length && b.holder!==p){
          const v=Math.hypot(palm[0]-old[0],palm[1]-old[1],palm[2]-old[2]);
          follow=Math.max(follow,v*hz);
        }
        for(let k=0;k<3;k++)old[k]=palm[k];
      }
    }
    if(release==null){
      drift=Math.max(drift,Math.hypot(p.pos.x-x0,p.pos.z-z0));
      const v=a.bl;
      // The release event leaves the actor's final held centre in bl.
      // Only test hand contact while the player still owns that ball.
      if(clip && v.on && b.holder===p){
        if(p.clutched)scoop=p.act;
        const clearance=Math.hypot(rim(v)-.2376,v.y-3.048)-.1295;
        iron=Math.min(iron,clearance);
        const edge=Math.hypot(Math.max(0,Math.abs(v.z)-.9145),Math.max(0,2.896-v.y),
                              Math.max(0,13.106-v.x*s,v.x*s-13.136))-.12;
        glass=Math.min(glass,edge);
        // During the gather the ball may still be on its way up from
        // a bounce, but neither hand may cut through it. Once loaded,
        // also check that the ball remains supported until release.
        const d=Math.min(a.handContact(0,pad),a.handContact(1,pad))-.12;
        handMin=Math.min(handMin,d);
        if(p.clutched || a.an.f>=p.act.ev.rel-6){
          handMax=Math.max(handMax,d);grip++;
        }
        for(let j=0;j<2;j++){
          const hand=a.palm(j,hands[j]);
          if(last)arm=Math.max(arm,hz*Math.hypot(...hand.map((v,k)=>v-last[j][k])));
        }
        if(last)speed=Math.max(speed,hz*Math.hypot(v.x-last[2],v.y-last[3],v.z-last[4]));
        last=[hands[0].slice(),hands[1].slice(),v.x,v.y,v.z];
      }
      if(__shots.length){
        release=i;shot=__shots[0];flight=b.shot?.flight;origin=point(v);
        if(track)track.launch(p,b,bx,v);
      }
    }
    if(release!=null){
      if(!hit&&flight?.rims){
        hit=[i-release,...point(b.pos)];
        blocked=!!flight.upRim || peak<3.048 && b.pos.y<3.048 && b.vel.y<0;
      }
      peak=Math.max(peak,b.pos.y);
      if(shot.res==='in'||shot.finish){basket=true;break}
      if(b.state!=='shot'||b.pos.y<1.35 && b.vel.y<0||i-release>2.4*hz)break;
    }
  }
  p.forceLU=p.forceMake=null;
  const completed=!!scoop && scoop.scoopHand===scoop.finishHand;
  return {model,side,hz,mode,...track?.end(g,flight),travel:mm(travel),leg0,legs:+legs.toFixed(2),mx:+mx.toFixed(2),length,dep,lat,make,clip,action,init,first,release,completed,drift:mm(drift),
          grip,lo:mm(handMin),hi:mm(handMax),iron:mm(iron),glass:mm(glass),
          speed:+speed.toFixed(2),arm:+arm.toFixed(2),elbow:+elbow.toFixed(2),origin,hit,blocked,basket,
          rail:mm(rail),board:mm(board),after:mm(after),follow:+follow.toFixed(2),
          finish:shot?.finish||shot?.res||b.state};
}"""


async def main():
    os.environ['INIT'] = SEED
    rates = tuple(map(int, os.getenv('PAINT_HZ', '30,120').split(',')))
    modes = os.getenv('PAINT_CASES', 'centre,drive').split(',')
    lengths = tuple(map(float, os.getenv('PAINT_RUNUP', '7').split(',')))
    slots = list(map(int, os.getenv('PAINT_SLOTS', '16,8,4,3,0').split(',')))
    if os.getenv('PAINT_ROSTER') == '1':
        slots.extend(i for i in range(20) if i not in slots)
    size = tuple(map(int, os.getenv('PAINT_VIEW', '844,390').split(',')))
    bad = []
    async with G(port=int(os.getenv('PORT', 8863)), size=size,
                 q='manual&fast&pr=.65&botinput&norender&seed=7') as game:
        assert (await game.ev(START))[0] == 'live'
        await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)', timeout=110000)
        for i in slots:
            model = (await game.ev(SWAP, i))[0]
            try:
                for hz, mode, length, side in product(rates, modes, lengths, (1, -1)):
                    if mode not in ('drive', 'scoop', 'clutch', 'wing', 'last', 'late') and length != lengths[0]:
                        continue
                    cases = {
                        'fake':(2.995,.904,True),
                        'fake2':(2.10,.056,True),
                        'fake3':(3.09,-.904,False),
                        'fake4':(2.36,-.307,True),
                        'fake5':(2.69,.448,True),
                        'centre': (0, 0, True),
                        'power': (0, 0, True),
                        'behind': (-.37, -.10, True),
                        'line': (-.68, .15, True),
                        'turn': (-.09, .35, True),
                        'late': (.36, 0, True),
                        'last': (.42, 0, True),
                        'offset': (.65, side*.15, True),
                        'baseline': (-.37, side*.34, True),
                        'postCentre': (0,0,True),
                        'postHook': (2.28,.1,True),
                        'postTurn': (.36,1.2,True),
                        'scoop': (2.35, side, True),
                        'clutch': (3.35, 0, True),
                        'wing': (3.35, float(os.getenv('PAINT_LANE', side*1.3)), True),
                        'drive': (1.60, 0 if side > 0 else -1.3, side > 0),
                    }
                    dep, lat, make = cases[mode]
                    await game.ev('n=>{resetRandom(n);__g.newGame();__g.S.introT=99}', 7+i)
                    result = await game.ev(DRILL, [side, hz, dep, lat, mode, make, 7+i, length])
                    print(json.dumps(result), flush=True)
                    assert result['model'] == model
                    if (not result.get('release') or result['grip'] < 1 or
                            mode in ('clutch','wing') and not result['completed'] or
                            result['blocked'] or result['basket'] != make or
                            result['iron'] < -3 or result['glass'] < -3 or
                            result['rail'] < -1 or result['board'] < -1 or
                            result['after'] < -12 or result['follow'] > 16 or
                            result['elbow'] > 14 or
                            result['speed'] > 18 or result['arm'] > 18 or
                            result['lo'] < -20 or result['hi'] > 12 or
                            mode=='postCentre' and (result['action']!='layup' or
                                result['travel']>180 or result['drift']>380) or
                            mode=='postHook' and result['clip']!='lu4' or
                            mode=='postTurn' and result['action']!='layup' or
                            mode in ('centre','power') and result['init'] > 15 or
                            mode in ('centre','power','behind','line','turn') and
                            (result['action']!='layup' or result['drift']>190) or
                            mode.startswith('fake') and (result['clip'] not in ('lu1','lu2') or
                                result['leg0'] is None or result['leg0']>1150 or result['drift']>1800) or
                            mode in ('last','late') and
                            (result['action']!='layup' or result['drift']>900)):
                        bad.append(result)
            finally:
                await game.ev(SWAP, i)
        assert not game.err, game.err
        assert not bad, (len(bad), bad[:5])


if __name__ == '__main__':
    asyncio.run(main())
