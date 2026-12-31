"""Follow a real ball carrier and press the defensive jump control in stride.

CHASE_ROSTER=1 rotates a pair of teams through the pursuit. Run CLUBS
0,1 then 2,3 then 4,5 for the entire league. CHASE_HZ and CHASE_VIEW
set simulation rate and landscape viewport. CHASE_FINISH=1 rotates all
defenders through pull-ups and live gathers, including in-game dunks.
Add CHASE_MESH=1 to check both skinned uniforms and the elbow path
under the glass in the game camera on every live gather. Use
CHASE_HZ=30,60,90,120,144 to cover the full release sequence.
CHASE_CLOSE=1 checks a head-on
closeout. CHASE_HELP=1 adds a second defender at the near shoulder,
under the rim or across the lane. CHASE_CAROM=1 sends a teammate's
deflection across the high hand or the landing hand. CHASE_PAD=1
exercises the virtual stick and sprint with and
without releasing the stick on the block press. TOUCH=1 sends touch
lists instead of pointer events. No forced result or contact.
"""
import asyncio
import os
from itertools import product
from receive_low import G, START, SWAP, SEED

DRIVE = r"""([hz,side,play,seed,trail,lat,angle,sprint,amount=1,cut=false,depth=null,flank=0,carom=null,finishStyle=null,replay=null])=>{
  const g=__g,S=g.S,I=g.inp,b=g.ball,dt=1/hz;
  if(g.CIN.p){g.CIN.skip=true;g.cineStep(dt)}
  resetRandom(seed);g.newGame();S.introT=99;
  Object.assign(S,{phase:'live',attack:[-side,side],poss:1,fc:true,shotClock:22,clock:200,pendingFT:null});
  Object.assign(I,{x:0,z:0,mag:0,b1:false,b2Down:false,b3:false,lob:null,sprintHeld:false});
  let j=0;
  for(const p of g.players){
    if(p.A.an.act)p.A.an.endAct();
    if(p.A.bl.on)p.A.drop();
    Object.assign(p,{action:null,oop:null,post:null,mv:null,act:null,queue:null,buf:null,drib:false,
      keyT:0,amb:null,jy:0,passTo:null,appr:null,sta:1,cutting:0,fallen:false,wantLob:false,
      handsUp:0,contestT:0,stealT:0,shoveT:0,slowT:0,moveOn:0,burstT:0,triT:0,shieldT:0,dbuf:null,
      stealCD:6,noGrabT:6});
    p.A.an.pin=null;p.A.rim=null;p.A.fix=null;p.A.an.ov=null;
    p.vel.set(0,0,0);g.setPos(p,-side*(6+.38*j),-6+j*1.4,0);j++;
    p.scripted={x:p.pos.x,z:p.pos.z};
  }
  const h=g.teams[1][0],q=g.teams[0][4],a=q.A.an,bx=side*12.725;
  const yaw=side*(Math.PI/2-angle),x=side*Math.cos(angle),z=Math.sin(angle);
  const front=play==='front',stick=play==='stick',toward=front?-1:1;
  const along=(v,w)=>toward*(x*v+z*w);
  q.scripted=h.scripted=null;
  // For a cross-court drive the rim will be beside the runners.
  const across=play==='baseline',shift=across?side*2.60:0;
  const cx=bx-z*shift,cz=x*shift;
  const range=front?5.63:across?.36:play==='pull'?6.2:3.85;
  g.setPos(h,cx-x*(range+2.4),cz-z*(range+2.4),yaw);
  g.setPos(q,h.pos.x-toward*x*trail-z*lat,h.pos.z-toward*z*trail+x*lat,yaw+(front?Math.PI:0));
  const helper=depth==null?null:g.teams[0][2];
  let jump=0,stay=0,air=0;
  if(helper){
    g.setPos(helper,cx-x*(range+depth)-z*flank,cz-z*(range+depth)+x*flank,yaw+Math.PI);
    helper.scripted={x:helper.pos.x,z:helper.pos.z};
  }
  g.giveBall(h,'loose');g.ctrl=q;
  Object.assign(h,{triT:0,pumpT:0,holdT:.15,drive:{x:cx+(across?.84*x:0),z:cz+(across?.84*z:0),spd:front?.37:stick?Math.min(amount*.77,.64):.90,sprint:false},
    decT:6,usedDrib:false,forceDK:null,forceLU:null,forceStyle:null,forceHang:null});
  const blk=q.st.blk,team=S.stats[0].blk,fga=h.st.fga;
  const touch=location.search.includes('touchin');
  // Push the stick and keep the sprint finger down when the third
  // finger taps block. A missing identifier cancels the virtual stick.
  const down=new Map();
  function input(id,event,point){
    const start=event==='down',end=event==='up';
    const prev=down.get(id),at=point||prev;
    const target=prev?.target||document.elementFromPoint(at.x,at.y);
    const p={target,clientX:at.x,clientY:at.y,identifier:id};
    if(end)down.delete(id);
    else down.set(id,{...at,target,touch:touch?new Touch(p):null});
    if(touch){
      const list=[...down.values()].map(m=>m.touch);
      target.dispatchEvent(new TouchEvent(start?'touchstart':end?'touchend':'touchmove',
        {bubbles:true,cancelable:true,touches:list,
        targetTouches:list.filter(t=>t.target===target),changedTouches:[new Touch(p)]}));
    }else{
      target.dispatchEvent(new PointerEvent('pointer'+event,{...p,pointerId:id,
        pointerType:'touch',isPrimary:id===11,bubbles:true,cancelable:true}));
    }
  }
  function centre(id){
    const el=document.getElementById(id),r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
    if(!r.width||!el.contains(document.elementFromPoint(x,y)))throw Error('cannot press '+id);
    return {x,y};
  }
  const base={x:innerWidth*.21,y:innerHeight*.71};
  if(stick){
    g.hud();
    input(11,'down',base);
    input(11,'move',{x:base.x+x*65*amount,y:base.y+z*65*amount});
    if(sprint)input(12,'down',centre('b3'));
  }
  let button;
  function tap(first){
    if(first){
      g.hud();button=document.getElementById('b1t').textContent;
      if(cut)input(11,'up');
      input(21,'down',centre('b1'));
      if(!I.b1Down||!I.b1||button!=='火鍋')throw Error('block press dropped '+button);
    }else{
      input(21,'up');
      if(I.b1)throw Error('block release dropped');
    }
  }
  let thrown=-1,got=-1,secured=null,depthMm=0,separation=0,frames=0;
  const before=q.st.reb;
  let approach,start,ask=-1,press=-1,off,high,land,peak=0,back=0,furthest=-99,min=Infinity;
  let gap,v0,lateral,action,hand,path=0,pre,tip,release,near=99,clip;
  let glass=1,steel=1,overlap=0,armDepth=0;
  // The forearm can arrive a frame before the palm. Measure the
  // complete skinned surface as well as the normal fingertip pads.
  const impact=()=>Math.min(...[0,1].map(i=>q.A.handContact(i,[],null,b.pos,i===hand)));
  // A swat can clear the steel in both rendered poses and pass right
  // through it between those samples. Sweep each actual skinned pad
  // through the thin height band which can meet the 9.5 mm tube.
  const priorPads=[];
  // Follow through for both sides of the block. Clearing the nearest
  // fingertip alone can leave a forearm inside the ball or snap the
  // wrist to the opposite side. Remove the movement of the shoulder.
  const previous=new Float32Array(12),orientation=new Float32Array(16);
  let lastExit=-2,brush=0,armRate=0,palmRate=0;
  function postContact(frame,step){
    if(!tip || b.state!=='loose' || b.shot?.blocker!==q ||
        b.freeT-b.shot.swatTime>.31 || !(step>0))return;
    for(let k=0;k<2;k++){
      const t=k?h.A:q.A,{P,D}=t.body;
      for(let i=0;i<2;i++){
        const j=i?39:27,o=6*k+3*i,u=i?52:36,v=8*k+4*i;
        if((P[j]-b.pos.x)**2+(P[j+1]-b.pos.y)**2+(P[j+2]-b.pos.z)**2<.58*.58){
          const gap=t.handContact(i,[],null,b.pos,k===1 || i===b.shot.swatHand);
          brush=Math.max(brush,.12-gap);
        }
        const x=P[j]-P[j-6],y=P[j+1]-P[j-5],z=P[j+2]-P[j-4];
        if(frame===lastExit+1){
          const speed=Math.hypot(x-previous[o],y-previous[o+1],z-previous[o+2])/step;
          armRate=Math.max(armRate,speed);
          // A 110-degree palm flip can leave the wrist joint almost
          // still. Compare the final hand bones, including the IK pass.
          let dot=0;
          for(let z=0;z<4;z++)dot+=D[u+z]*orientation[v+z];
          const arc=2*Math.acos(Math.min(1,Math.abs(dot)));
          palmRate=Math.max(palmRate,arc/step);
        }
        for(let z=0;z<4;z++)orientation[v+z]=D[u+z];
        previous[o]=x;previous[o+1]=y;previous[o+2]=z;
      }
    }
    lastExit=frame;
  }
  let sweep=1;
  function pads(t,guard){
    for(let i=0;i<2;i++){
      const P=t.body.P,j=i?39:27;
      if(guard && P[j+1]>2.56 && Math.abs(P[j])>11.92){
        const v=t.padPositions(i),old=priorPads[i];
        for(let k=0;k<v.length;k+=3){
          const x=v[k]*side,y=v[k+1],z=v[k+2];
          if(old && Math.min(y,old[k+1])<=3.058 && Math.max(y,old[k+1])>=3.038){
            const ox=old[k]*side,oy=old[k+1],oz=old[k+2];
            const dx=x-ox,dy=y-oy,dz=z-oz;
            const d=Math.hypot(dx,dy,dz);
            if(Math.abs(Math.hypot(x-12.725,z)-.2376)<d+.011){
              const steps=Math.ceil(d/.003);
              for(let j=1;j<steps;j++){
                const u=j/steps,r=Math.hypot(ox+dx*u-12.725,oz+dz*u);
                sweep=Math.min(sweep,Math.hypot(r-.2376,oy+dy*u-3.048)-.0095);
              }
            }
          }
          if(y<2.78)continue;
          const r=Math.hypot(x-12.725,z);
          steel=Math.min(steel,Math.hypot(r-.2376,y-3.048)-.0095);
          glass=Math.min(glass,Math.max(13.106-x,x-13.16,2.896-y,y-3.963,Math.abs(z)-.9145));
        }
        if(old)old.set(v);else priorPads[i]=v.slice();
      }else if(guard)priorPads[i]=null;
      if(tip && b.state==='loose' && Math.abs(P[j+1]-b.pos.y)<.36)
        overlap=Math.max(overlap,.12-t.handContact(i,[],null,b.pos));
    }
  }
  const mm=x=>Math.round(1000*x);
  for(let f=0;f<3.15*hz;f++){
    if(S.phase!=='live')break;
    // A live gather can turn into a dunk. The camera queues while the
    // ball is still in play. Follow the game's clock up to the first
    // frozen frame instead of discarding an upcoming block press.
    const step=g.CIN.p?g.cineStep(dt):dt;
    if(!step)break;
    if(!stick)Object.assign(I,{x:toward*x,z:toward*z,mag:1,sprintHeld:sprint,b1Down:false,b1Up:false});
    const lead=along(h.pos.x-q.pos.x,h.pos.z-q.pos.z);
    const speed=along(q.vel.x,q.vel.z);
    const ready=front ? lead<2.46 && f>hz*.27 : stick ? f>hz*.47 :
      along(bx-h.pos.x,-h.pos.z)<range || play==='dribble' && lead<.95 && speed>2.35;
    if(ask<0 && b.holder===h && ready){
      ask=f;
      // The late drill needs a live upward release. A drive chosen
      // here can instead become a dunk, which has no block button
      // window after the ball is released through the ring.
      if(finishStyle)h.forceStyle=finishStyle;
      if(play!=='dribble'&&!across&&!stick)g.startShot(h,play==='rise'?'float':play==='pull'?'pull':front?'jump':null);
    }
    const A=h.act;
    let t=0;
    if(A && A.ev.rel!=null){
      const j=h.A.an.f,o=Math.min(A.ev.off??A.ev.rel,A.ev.rel);
      const k=A.fast?Math.max(0,Math.min(A.fast.to,o)-j):0;
      t=(Math.max(0,o-j)-k+(k?k/A.fast.r:0)+Math.max(0,A.ev.rel-Math.max(o,j))*Math.sqrt(A.hs||1))/(30*A.spd);
    }
    if(ask>=0 && press<0 && (across||front||stick||play==='dribble'||play==='pull'||play==='rise' && b.state==='shot'||
       play==='gather' && A && t<=(finishStyle?.49:.42))){
      if(replay){
        // Restore just the measured approach at the tap. Move the foot
        // anchors with the runner. Let the real controller choose the block.
        const [dx,dz,vx,vz,tx,tz]=replay.map(v=>side*v/1000);
        const sx=h.pos.x-dx-q.pos.x,sz=h.pos.z-dz-q.pos.z;
        for(const p of [q.pos,a.root,a.sim]){p.x+=sx;p.z+=sz}
        for(const foot of a.feet){
          foot.lx+=sx;foot.px+=sx;foot.lz+=sz;foot.pz+=sz;
        }
        a.vx=a.sim.vx=q.vel.x=vx;
        a.vz=a.sim.vz=q.vel.z=vz;
        h.vel.x=tx;h.vel.z=tz;
      }
      press=f;start=q.pos.clone();gap=along(h.pos.x-q.pos.x,h.pos.z-q.pos.z);
      v0=along(q.vel.x,q.vel.z);lateral=x*(h.pos.z-q.pos.z)-z*(h.pos.x-q.pos.x);
      approach={v:[mm(q.vel.x),mm(q.vel.z)],target:[mm(h.vel.x),mm(h.vel.z)],
        delta:[mm(h.pos.x-q.pos.x),mm(h.pos.z-q.pos.z)],rim:[mm(bx-h.pos.x),mm(-h.pos.z)]};
      // Leave the defender eligible for a real rebound. A long
      // no-grab timer would hide a one-frame catch during the swat.
      q.noGrabT=0;
      if(helper)helper.scripted=null;
      tap(true);pre=[b.state,h.action,g.ctrl===q];
    }else if(press>=0 && f===press+1)tap(false);
    // Start only the flight. The real loose-ball update, catch
    // decision, pads and rebound scorer all run from here on.
    if(carom!=null && q.action==='block' && thrown<0 &&
      (carom<2 ? q.jy>.38 : peak>.4 && q.jy<.135)){
      const id=carom<2?hand:1-hand,handPos=q.A.palm(id,[]);
      const distance=carom%2?.31:.22;
      thrown=f;
      h.A.drop();h.drib=false;
      Object.assign(b,{state:'loose',holder:null,missed:true,rimTouched:false,lastTeam:0,
        freeT:.071,pass:null,shot:{team:1,shooter:h,kind:'layup',t:.22,make:false,tried:new Set(),
          blocker:g.teams[0][2],swatHand:1,swatFrame:21}});
      b.pos.set(handPos[0]+x*distance,handPos[1]+(carom<2?.05:-.075),handPos[2]+z*distance);
      b.vel.set(q.vel.x*(carom%2?.2:.5),carom<2?-2.1:3.6,q.vel.z*.35);
    }
    g.tick(1,step);
    window.watchChase?.(q,thrown<0 ? -1 : f-thrown,step,hand,press<0?-1:f-press);
    if(thrown>=0){
      const pad=Math.min(...[0,1].map(i=>q.A.handContact(i,[],null,b.pos)));
      depthMm=Math.max(depthMm,mm(.12-pad));
      if(b.holder===q){
        if(got<0){
          const palm=Math.min(...[0,1].map(i=>{
            const v=q.A.palm(i,[]);
            return mm(Math.hypot(v[0]-b.pos.x,v[1]-b.pos.y,v[2]-b.pos.z));
          }));
          got=f;secured={wait:f-thrown,palm,pad:mm(pad)};
        }
        separation=Math.max(separation,mm(pad-.12));
        frames++;
      }
      // Run through the transition to standing with the ball. The
      // animation may retire the block clip in that very update.
      if(got<0 ? f-thrown>hz*.32 : f-got>.94*hz || b.holder!==q || q.drib || !q.action)break;
    }
    if(stick && (f===3 || !cut && press>=0 && f<=press+2) && (I.x*x+I.z*z<.25 || sprint && !I.sprintHeld))
      throw Error('lost movement during button press '+[I.x,I.z,I.mag,I.sprintHeld]);
    if(press<0)continue;
    if(!action && q.action){action=q.action;hand=q.reachBall;clip=a.act?.name}
    const at=f-press,u=along(q.pos.x-start.x,q.pos.z-start.z),advance=(u-path)*hz;
    const up=a.act?.air||q.jy>.015;
    if(helper){
      if(at>=0 && at/hz<.51){
        if(helper.action==='block')jump++;
        if(helper.handsUp>0)stay++;
      }
      if(up && helper.jy>.03 && Math.hypot(helper.pos.x-q.pos.x,helper.pos.z-q.pos.z)<.86)air++;
    }
    if(!off && up)off={at,u:mm(u),speed:mm(along(a.act?.bal?.x||0,a.act?.bal?.z||0))};
    if(q.jy>peak){peak=q.jy;high=mm(u)}
    if(off && up){min=Math.min(min,advance);furthest=Math.max(furthest,u);back=Math.max(back,furthest-u)}
    if(b.state==='shot' || b.shot?.shooter===h && b.shot.t>0)release??=at;
    if(up && b.pos.y>h.H)near=Math.min(near,...[0,1].map(i=>q.A.handContact(i,[],null,b.pos)));
    if(up && !across && (b.state==='shot' || b.state==='loose' && (tip || q.st.blk>blk)))
      armDepth=Math.max(armDepth,.12-impact());
    if(!tip && q.st.blk>blk){
      tip={at,free:b.state==='loose',last:b.lastTeam,height:mm(b.pos.y),speed:mm(b.vel.y),
        contact:mm(impact()),palm:mm(Math.min(...[0,1].map(i=>q.A.handContact(i,[],null,b.pos))))};
    }
    if(tip && (S.pendingFT?.shooter===h || S.phase==='dead' && S.next?.ft))
      throw Error('credited block and shooting foul on the same miss');
    if(tip && b.holder===q && q.action==='block' && up)
      throw Error('ball stuck to the extended arm during follow-through');
    if(tip)postContact(at,step);
    if(up && !across){
      pads(q.A,true);
      if(tip)pads(h.A,false);
    }
    path=u;
    if(carom==null && off && !up && peak>.1){land={at,u:mm(u)};break}
    if(at>1.34*hz)break;
  }
  for(const id of down.keys())input(id,'up');
  const support=helper?{depth,flank,jump,stay,air}:null;
  const recovery=carom==null?null:{carom,thrown,secured,depthMm,separation,frames,reb:q.st.reb-before};
  return {recovery,support,model:q.model,hz,side,play,sprint,cut,amount,angle,trail,lat,pre,press,action,hand,clip,approach,phase:S.phase,end:[mm(h.pos.x),mm(h.pos.z)],
    v0:mm(v0),gap:mm(gap),lateral:mm(lateral),off,high,land,min:mm(min),back:mm(back),
    peak:mm(peak),near:mm(near),glass:mm(glass),steel:mm(steel),sweep:mm(sweep),overlap:mm(overlap),armDepth:mm(armDepth),
    brush:mm(brush),armRate:mm(armRate),palmRate:Math.round(palmRate*100)/100,tip,release,blk:q.st.blk-blk,team:S.stats[0].blk-team,fga:h.st.fga-fga};
}"""

async def main():
    os.environ["INIT"] = SEED
    meshes = os.getenv("CHASE_MESH") == "1"
    finish = meshes or os.getenv("CHASE_FINISH") == "1"
    full = finish or os.getenv("CHASE_ROSTER") == "1"
    close = os.getenv("CHASE_CLOSE")=="1"
    pad = os.getenv("CHASE_PAD")=="1"
    help_side = os.getenv("CHASE_HELP")=="1"
    carom = os.getenv("CHASE_CAROM")=="1"
    assert full+close+pad+help_side+carom<=1
    rates = tuple(map(int,os.getenv("CHASE_HZ","30,60,120,144,240").split(",")))
    view = tuple(map(int,os.getenv("CHASE_VIEW","915,412").split(",")))
    flags="manual&fast&pr=.65&norender&seed=7"
    if not pad:flags+="&botinput"
    if os.getenv("TOUCH")=="1":flags+="&touchin"
    async with G(port=9163, size=view, q=flags) as game:
        assert (await game.ev(START))[0]=="live"
        await game.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=120000)
        if meshes:
            from cinematic_kit import WATCH, probe
            await game.ev(WATCH,dict(court=True,cut=True,wasm=probe()))
        rows=[]
        for slot in (range(20) if full else [4]):
            model = (await game.ev(SWAP,slot))[0]
            try:
                scenarios=[
                    ('dribble',2.95,.46,0), ('dribble',2.65,-.48,.64),
                    ('pull',2.72,.44,-.4), ('gather',3.2,.58,0),
                    ('gather',2.6,-.58,0), ('rise',4.02,.64,0)
                ]
                if finish:
                    wing=1 if slot%2 else -1
                    scenarios=[('pull',2.72,.48*wing,-.4*wing),('gather',3.2,-.58*wing,0)]
                elif full:scenarios=scenarios[:1]
                plays=[(hz,side,play,43,trail,lat,angle,True)
                       for hz,(play,trail,lat,angle),side in product(rates,scenarios,[1,-1])]
                if close:
                    plays=[(hz,side,'front',43,trail,lat,angle,sprint)
                           for hz,(trail,lat,angle,sprint),side in product(
                               rates,[(5.6,.68,0,True),(4.9,-.42,.34,False)],[1,-1])]
                if pad:
                    plays=[(hz,side,'stick',43,1.3+.9*u+(.58 if sprint else 0),.43*side,.26,sprint,u,cut)
                           for hz,(u,sprint),cut,side in product(
                               rates,[(.3,False),(.54,False),(1,False),(1,True)],[False,True],[1,-1])]
                if help_side:
                    plays=[(hz,side,'gather',43,trail,lat,angle,True,1,False,depth,flank)
                           for hz,(trail,lat,angle),depth,flank,side in product(
                               rates,[(3.2,.58,0),(2.6,-.58,0),(3.1,.49,.36)],
                               [-2.65,-2.25,-1.82],[-.65,0,.65],[1,-1])]
                if carom:
                    plays=[(hz,side,'dribble',43,2.95,lat,0,True,1,False,None,0,mode)
                           for hz,mode,lat,side in product(rates,range(4),[.46,-.44],[1,-1])]
                for params in plays:
                    inspect=meshes and params[2]=="gather"
                    if inspect:await game.ev("()=>beginCut(true)")
                    row=await game.ev(DRIVE,params)
                    if inspect:
                        row['mesh']=await game.ev("()=>{window.watchChase=null;return cutResult}")
                    assert row["model"]==model
                    rows.append(row)
                    print(row,flush=True)
            finally:
                await game.ev(SWAP,slot)
        # Keep these after the normal possessions so the mirrored release
        # drills see the same preceding catches at every refresh rate.
        if not (full or close or pad or help_side or carom):
            for hz,side in product(rates,[1,-1]):
                row=await game.ev(DRIVE,[hz,side,'baseline',43,2.4,.32,.47,True])
                rows.append(row)
                print(row,flush=True)
            # Exercise a late turn into a pull-up from both shoulders.
            # In a straight line the wrist often arrives first; across
            # the lane it can be well clear when the forearm is hit.
            if rates==(30,60):
                for rate,trail,lat,side in product((60,30),(2.87,2.35),(.44,-.53),(-1,1)):
                    row=await game.ev(DRIVE,[rate,side,'pull',43,trail,lat,-.4,True])
                    rows.append(row)
                    print(row,flush=True)
            # During this side cut the carrier trails the stick by 76 cm
            # but is still ahead of the defender's running foot. Mirrored
            # replays used to send the airborne defender backwards.
            cross=[-762,1457,3040,2096,1690,-10]
            for rate,side in product((30,60,90,120,144),(1,-1)):
                row=await game.ev(DRIVE,[rate,side,'gather',43,3.2,.58,0,True,
                                          1,False,None,0,None,None,cross])
                assert row['gap']==cross[0] and row['v0']==cross[2],row
                assert row['action']=='block' and row['off'] and row['off']['speed']>0,row
                assert row['back']<=8 and row['land'] is not None,row
            print('10 mirrored cuts carried forward through landing')
        assert not game.err,game.err
    # Repeat both shoulders in a fresh match. A pull-up after several
    # drives and one on the opening possession take different footwork.
    # In the latter the runner can be level with the shooter by takeoff.
    fresh=not (full or close or pad or help_side or carom or os.getenv("CLUBS")) and rates==(30,60)
    if fresh:
        async with G(port=9174, size=view, q=flags) as game:
            assert (await game.ev(START))[0]=="live"
            await game.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=120000)
            await game.ev(SWAP,4)
            for trail,lat,side in product((2.72,2.35),(.44,-.53),(-1,1)):
                row=await game.ev(DRIVE,[60,side,'pull',43,trail,lat,-.4,True])
                rows.append(row)
                print(row,flush=True)
            # In the late presses above the runner can be ahead already.
            # Repeat on the other diagonal with a full stride of approach
            # left. Require genuine trailing contests from both wings.
            trailing=[]
            for rate,trail,lat,side in product((30,60),(3.48,3.86),(.53,-.44),(-1,1)):
                row=await game.ev(DRIVE,[rate,side,'pull',43,trail,lat,.4,True])
                rows.append(row)
                print(row,flush=True)
                if row['gap']>0 and row['v0']>=1450 and abs(row['lateral'])<=1850:
                    trailing.append((rate,side))
            assert set(trailing)==set(product((30,60),(-1,1))),trailing
            assert not game.err,game.err
    if carom:
        catches=0
        for r in rows:
            c=r['recovery']
            assert c['thrown']>0 and r['action']=='block' and r['blk']==0,r
            assert c['separation']<=9 and c['depthMm']<=9,r
            caught=c['secured']
            assert c['reb']==int(bool(caught)),r
            if caught:
                assert caught['palm']<=170 and c['frames']>1,r
                catches+=1
        # A fingertip brush may still remain live. An empty drill or
        # automatic possession without any touch cannot pass.
        for hz,side in product(rates,[1,-1]):
            assert any(r['hz']==hz and r['side']==side and r['recovery']['secured'] for r in rows)
        print(len(rows),'caroms,',catches,'recoveries, maximum overlap',
              max(r['recovery']['depthMm'] for r in rows),'mm and gap',
              max(r['recovery']['separation'] for r in rows),'mm')
        return
    if meshes:
        audit=[r for r in rows if "mesh" in r]
        assert len(audit)==len(rates)*2*20
        print(sum(2*r['mesh']['samples'] for r in audit),'live poses',
              sum(r['mesh']['tuck'] for r in audit),'draws under glass')
        for r in audit:
            m=r['mesh']
            assert m['samples']>0 and not (m['self'] or m['cross']),r
            assert m['elbow']<=9.5,r
    pursuit=[]
    for r in rows:
        assert r['pre'] and r['pre'][2] and r['action']=='block',r
        assert r['armDepth']<=3,r
        if r['tip']:
            hit=r['tip']
            assert hit['free'] and hit['last']==0,r
            if not close:assert hit['speed']<0,r
            assert 117<=hit['contact']<=125 and r['overlap']<=3,r
            assert r['blk']==r['team']==r['fga']==1,r
            # Millimetres and mm/s. Allow vigorous follow-through, but
            # reject a one-tick switch between opposite sides of the ball.
            assert r['brush']<=3 and r['armRate']<=11500,r
            # The ordinary palm limit is 38 rad/s. Leave room for the
            # forearm and the movement of the shoulder during contact.
            assert r['palmRate']<=52,r
        if r['play'] in ('dribble','baseline','stick'):
            assert r['blk']==r['fga']==0,r
        if r['play']!='baseline':
            assert min(r['glass'],r['steel'],r['sweep'])>=-1,r
        # A running defender can pass the shooter before reacting to
        # a stop. Brake and turn, without reversing during the jump.
        if r['v0']>1450:
            assert r['off'] and r['off']['speed']>=0 and r['back']<=24,r
        if close or pad or help_side:
            assert r['v0']>0 and r['off'] and r['off']['speed']>=0 and r['peak']>290,r
            assert r['back']<=24,r
            pursuit.append(r)
            continue
        if r['gap']<=0 or r['v0']<1450 or abs(r['lateral'])>1850:continue
        pursuit.append(r)
        off=r['off']
        assert off and off['speed']>500 and r['clip']=='gb1',r
        assert r['back']<=24,r
        if r['play']!='baseline':
            assert r['peak']>290 and r['high']>off['u']+75,r
        if r['play']=='dribble':
            assert r['land'] and r['land']['u']>=r['high']-10,r
    if help_side:
        assert len(pursuit)==54*len(rates)
        # Still jump on an open side. Stay up on the feet when the
        # chaser's last step is about to cross this defender's path.
        for s in [-1,1]:
            group=[r for r in pursuit if r['side']==s]
            assert any(r['support']['jump'] for r in group)
            assert any(not r['support']['jump'] and r['support']['stay'] for r in group)
        assert any(r['tip'] for r in pursuit)
    elif close or pad:
        assert len(pursuit)==len(rates)*(4 if close else 16)
        if close and rates[:2]==(30,60) and not os.getenv("CLUBS"):
            assert any(r['blk'] and r['tip']['palm']>150 for r in pursuit)
    elif finish:
        # A defender who passes a braking shooter must also take the
        # press in stride. Check the complete grid, including those cases.
        assert len({r['model'] for r in rows})==20
        assert len(rows)==80*len(rates)
        assert len({(r['model'],r['hz'],r['side'],r['play']) for r in rows})==len(rows)
        assert {r['side'] for r in pursuit}=={-1,1}
        assert all(r['off'] and r['peak']>290 for r in rows)
        assert any(r['blk'] for r in rows)
        assert any(r['release'] is not None and not r['blk'] for r in rows)
    elif full:
        assert len(pursuit)==len(rows) and len({r['model'] for r in rows})==20
    else:
        assert len(pursuit)>=len(rows)*.78
        assert any(r['play']=='baseline' for r in pursuit)
        if rates[:1]==(30,) and not os.getenv('CLUBS'):
            assert {r['side'] for r in rows if r['tip'] and r['tip']['palm']<=125}=={1,-1}
        if rates==(30,60) and not os.getenv('CLUBS'):
            # The ball met the raised forearm on a pull-up. Waiting
            # for the palm let it travel 66 mm through the arm.
            assert any(r['play']=='pull' and r['tip'] and r['tip']['palm']>150 for r in rows)
        if rates[:1]==(120,) and not os.getenv('CLUBS'):
            assert any(r['tip'] and r['release'] is not None and
                       r['tip']['at']>r['release'] for r in rows)
    print(len(pursuit),'pursuits, maximum retreat in flight',
          max(r['back'] for r in pursuit),'mm, blocks',sum(r['blk'] for r in rows))


if __name__=='__main__':asyncio.run(main())
