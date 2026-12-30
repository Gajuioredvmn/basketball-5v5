import {BASKET_X, RIM_H} from './const.js';
import {lerp, smooth, wrap} from './skel.js';

const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));
const rad=Math.PI/180;

// Live, low three-quarter view. Follow the runner's hips, not the dribble.
// The ball becomes the subject between players and during a shot. Project
// the nearest shoe, peak of the arc and iron before setting tilt and zoom.
export class FollowCamera {
  active=false;
  yaw=0;
  rightX=1;
  rightZ=0;
  // A defender chasing a drive can hide the entire shooting shoulder.
  // Leave space on one side of a sustained screen. A cutter crossing the
  // lane in a few frames should not turn the camera back and forth.
  clearLane(players,h,line,b,start,aspect){
    const duel=smooth(1,4.5,h.pos.x*this.side)*(1-smooth(7,10,h.pos.x*this.side));
    // A low view straight through the back number hides a gather.
    // Pick the open shoulder once. Keep it through a crossover,
    // the dip and the lift, even when the ball swaps sides.
    if(start||this.handler!==h){
      // Use the actual basket line. At the wing even a small pan bias
      // can put a two-hand gather behind the player's shoulder.
      const x=this.side*BASKET_X-h.pos.x,z=-h.pos.z;
      const across=((b.x-h.pos.x)*z-(b.z-h.pos.z)*x)/Math.max(1,Math.hypot(x,z));
      this.shoulder=!start && Math.abs(this.avoid)>.21 ? Math.sign(this.avoid) :
        Math.abs(across)>.02 && Math.abs(across)<.7 ? Math.sign(across) : -this.side;
      this.handler=h;
    }
    const fx=Math.sin(line),fz=-Math.cos(line);
    let best=.0,turn=0;
    for(const p of players){
      if(p===h||p.hidden||!p.onCourt)continue;
      const dx=h.pos.x-p.pos.x,dz=h.pos.z-p.pos.z;
      const depth=fx*dx+fz*dz;
      const front=depth<0;
      if(front ? p.team===h.team || depth>-.52 || depth<-2.85 : depth<.42 || depth>2.38)continue;
      const drift=fz*dx-fx*dz;
      if(Math.abs(drift)>.80)continue;
      const cross=fz*(h.vel.x-p.vel.x)-fx*(h.vel.z-p.vel.z);
      const ahead=drift+cross*.19;
      if(front){
        // Leave the on-ball defender visible around the shooter's
        // shoulder. Avoid swinging from side to side on a crossover.
        const room=(1-smooth(3.4,5.8,Math.abs(h.pos.z)))*
          (1-smooth(3.4,6.6,Math.hypot(h.vel.x,h.vel.z)));
        const centre=ahead+.17*this.side*depth;
        const hold=duel*room*(1-smooth(.34,.79,Math.abs(centre)))*
          (1-smooth(1.84,2.85,-depth))*(1-smooth(.9,2.55,Math.abs(cross)));
        const risk=room*(.69-Math.abs(ahead))*(1-smooth(1.65,2.85,-depth))*
          (1-smooth(.9,2.55,Math.abs(cross)));
        if(hold>best || risk>best){
          const sign=Math.abs(ahead)<.13 ? Math.sign(this.avoid||-this.side) : -Math.sign(ahead);
          const clear=sign*Math.min(.45,1.2*Math.max(0,risk)/-depth);
          const wing=Math.abs(centre)<.36 ? this.shoulder : -Math.sign(centre);
          turn=lerp(clear,wing*(.65+.25*smooth(1.77,2.1,aspect))+.17*this.side,hold);
          best=Math.max(hold,risk);
        }
        continue;
      }
      const margin=.49-Math.abs(ahead);
      const risk=margin*(1-smooth(1.36,2.38,depth))*(1-smooth(1.8,3.6,Math.abs(cross)));
      if(risk>best){
        const lane=drift+.16*cross;
        const sign=Math.abs(lane)<.09 ? Math.sign(this.avoid||lane||1) : Math.sign(lane);
        turn=sign*clamp(1.45*risk/depth,0,.43);
        best=risk;
      }
    }
    return turn;
  }
  update(camera,look,dt,cut,width,height,S,ball,goal,players,ctrl,remote){
    const ph=S.phase,ft=ph==='ft', tip=ph==='tipoff', ib=ph==='inbound'&&S.ib;
    const h=ball.holder, b=ball.pos, v=ball.vel;
    // Guests have the interpolated leather but no running shot/pass
    // simulation. Use the cue from that snapshot, never a local play.
    const shot=!h && (ball.state==='shot'||ball.missed) && (remote ? remote.shooter && remote : ball.shot);
    const pass=!h && ball.state==='pass' && (remote?.from ? remote : ball.pass);
    // Older guests can have the thrower without the inbound spot.
    // A new packet is not a new shot.
    const spot=ib && (ib.spot || ib.thrower?.pos || b);
    const waiting=ib && !pass && ib.step!=='passed';
    const endLine=waiting && (ib.kind==='baseline' || Math.abs(spot.x)>14.325);
    const start=cut || !this.active || (ib && !this.inbound);
    this.active=true;
    this.inbound=ib;
    const rate=k=>start ? 1 : 1-Math.exp(-k*dt);
    const team=ib ? ib.team : ft && S.ft ? S.ft.team : h?.team ?? shot?.team ?? pass?.from?.team ?? S.poss;
    const side=goal ? goal.side : !start && ph==='dead' ? this.side :
      S.attack[team] || (start ? S.attack[ctrl?.team??0] : this.side) || 1;
    const rim=side*BASKET_X;
    this.side=side;
    // Don't start the return trip at the instant the score changes.
    let x=b.x,z=b.z;
    if(tip){
      x=z=0;
    }else if(goal){
      x=rim;z=0;
    }else if(waiting){
      // Fill the view with the inbound play. Leave the thrower on
      // the near third and the players breaking free within tap range.
      x=endLine ? spot.x*.59 : spot.x*.67+side*2.25;
      z=spot.z*.20;
      // A fly-ahead can be another full half-court beyond the first
      // receiver. Begin sharing the frame before he reaches the corner.
      if(endLine){
        const sign=Math.sign(spot.x);
        let run=0;
        for(const p of players)if(p.onCourt && p.team===ib.team)
          run=Math.max(run,-p.pos.x*sign);
        x-=sign*3.1*smooth(2,13,run);
      }
    }else if(h){
      x=h.pos.x+.087*h.vel.x;z=h.pos.z+.087*h.vel.z;
    }else if(pass && pass.tgt && !pass.deflected){
      x+=clamp(pass.tgt.x-b.x,-1.5,1.5)*.53;
      z+=clamp(pass.tgt.z-b.z,-1.5,1.5)*.53;
    }else if(shot && !ball.missed && shot.shooter){
      const p=shot.shooter.pos;
      // Hold the release while the wrist rolls, then accelerate with
      // the shot. Reduce lead as the ball reaches the front of the rim.
      const trail=1-smooth(.07,.45,shot.t||0);
      x=lerp(x,p.x,trail);z=lerp(z,p.z,trail);
    }
    x=clamp(x,-14.9,14.9);z=clamp(z,-8.2,8.2);
    // A long skip pass can cross half the court in a few tenths.
    // Pan over it. Keeping the ball mechanically centred would make
    // the lens sprint sideways at the speed of a baseball pass.
    const step=rate(pass?7:shot?6.1:8.6);
    this.x=start?x:lerp(this.x,x,step);
    this.z=start?z:lerp(this.z,z,step);
    const progress=this.x*side;
    // On a carom the user can take over a trailing defender. Leave
    // room for that first step before tracking the outlet upcourt.
    const board=ph==='live' && !h && ball.missed && (shot || ball.state==='shot');
    const near=1-smooth(1.8,5.6,Math.hypot(this.x-rim,this.z));
    const sprint=h?smooth(3,7.5,h.vel.x*side):0;
    // A retreat to the backcourt must turn away from the stanchion
    // before the ball arrives. Aim past the passer, not through glass.
    const trail=pass?.tgt && !pass.deflected ? Math.min(progress,side*pass.tgt.x):progress;
    const at=lerp(progress,trail,.64);
    const upcourt=smooth(-12.3,-4.6,at);
    const outlet=ib || tip || (this.toss && !h) ? 1 : 1-upcourt;
    // At a baseline throw-in see the floor from inside the backboard.
    // Swing behind the dribbler as the lane opens, without crossing glass.
    const lane=Math.atan2(-this.z,Math.max(3.4,BASKET_X-progress));
    // After a made basket keep looking up the floor on the outlet,
    // even though the ball is still in the backcourt.
    const deep=.68;
    const aspect=width/Math.max(1,height);
    const neutral=side*(Math.PI/2-.288+.91*lane);
    // During the dip and release the defender steps across the lane.
    // Hold the line chosen for the shooter; changing shoulders here
    // masks the shooting wrist and makes the rim slide behind the HUD.
    const locked=!start && h && h===this.handler && ph==='live' &&
      h.action==='shoot' && progress>2 && progress<9.4 && !goal;
    const swing=locked ? this.avoid :
      h && ph==='live' ? this.clearLane(players,h,neutral+side*.117,b,start,aspect) : 0;
    this.avoid=start?swing:lerp(this.avoid,swing,rate(swing?7.2:3.6));
    // A coast-to-coast outlet can leave the user chasing from under
    // the other rim. Keep that rim behind the lens and watch from
    // the sideline until the chaser has recovered.
    const guard=ph==='live' && !goal && ctrl?.onCourt && team!==ctrl.team;
    const forward=guard ? (this.x-ctrl.pos.x)*side : 0;
    const chase=smooth(3.8,9.7,forward)*(1-smooth(4,9,progress));
    this.chase=start?chase:lerp(this.chase,chase,rate(chase>this.chase?15:3.2));
    const line=lerp(neutral+this.avoid,side*.63,this.chase);
    if(tip)this.toss=true;
    else if(h || pass || ph!=='live' || start)this.toss=false;
    const inboundYaw=endLine ? -Math.sign(spot.x)*.66 : side*.18;
    const aim=this.toss ? .69*side : waiting ? inboundYaw : lerp(side*deep,line,upcourt);
    const turn=start?0:wrap(aim-this.yaw);
    this.turnSpeed=start?0:lerp(this.turnSpeed,clamp(turn*3.8,-1.8,1.8),rate(11));
    this.yaw=start?aim:wrap(this.yaw+this.turnSpeed*dt);
    const fx=Math.sin(this.yaw),fz=-Math.cos(this.yaw),rx=-fz,rz=fx;
    const wide=Math.max(this.chase,outlet,smooth(.34,1.4,Math.abs(turn)),tip?1:0);
    // If a trailing player would fill the frame, look over their
    // shoulder instead of hiding a defender or fading them to glass.
    let obstruction=0;
    for(const p of players){
      if(p===h||p.hidden||!p.onCourt)continue;
      const dx=this.x-p.pos.x,dz=this.z-p.pos.z;
      const depth=dx*fx+dz*fz;
      if(depth<.6||depth>6.7)continue;
      const overlap=1-smooth(.38,1.14,Math.abs(dx*rx+dz*rz));
      obstruction=Math.max(obstruction,overlap*smooth(.6,1.85,depth)*(1-smooth(5,6.7,depth)));
    }
    const lift=Math.max(wide,obstruction);
    // A low camera in the weak-side corner can pass through the
    // front row. Raise it above that side of the bowl on deep drives.
    const row=smooth(9.0,13.9,Math.abs(this.z-7*fz));
    const eye=2.65+(waiting?1.75:0)+Math.max(1.96*lift,1.86*row)+.45*near+.16*sprint;
    const priorHeight=start?eye:Math.min(this.y,6.4);
    // Let the handler fill the near third on a settled possession.
    // Ease back outside the key on a drive or change of possession.
    const duel=h && ph==='live' && !goal ? (1-wide)*(1-near)*(1-obstruction)*(1-row)*
      smooth(0,3.6,progress)*(1-smooth(3.8,6.9,Math.abs(this.z)))*(1-sprint) : 0;
    this.close=start?duel:lerp(this.close,duel,rate(duel>this.close?3.4:4.8));
    const d0=5.22-.47*this.close+near*1.22+wide*2.1+sprint*.45+obstruction*.82;
    // Keep a cushion in front of the camera for return passes, corner
    // drives and a defender controlled on the far side of the action.
    const shift=.71*side*(1-wide);
    const lateral=this.lateral=start ? shift : lerp(this.lateral,shift,rate(5.5));
    let d=board ? Math.max(10.7,d0) : d0;
    const fit=(p,pad)=>{
      const a=p.x-this.x,c=p.z-this.z;
      const run=a*fx+c*fz,drift=a*rx+c*rz;
      d=Math.max(d,pad-run, (Math.abs(drift+lateral)+.40)/(.36*aspect)-run);
    };
    if(!goal && !tip)fit(b,3.5);
    if(h&&!goal)fit(h.pos,4.7-.17*this.close);
    if(pass?.tgt&&!pass.deflected){
      // Kick-outs travel back towards the lens. Start the retreat on
      // the pass, while there's still room to see the receiver's feet.
      const along=(pass.tgt.x-this.x)*fx+(pass.tgt.z-this.z)*fz;
      const closing=clamp(-along,0,5);
      d=Math.max(d,5.95+closing);
    }
    // On a long lead pass, the sender can remain the input owner
    // until the catch. The ball and the receiver take precedence.
    // A guest may keep control of the passer throughout a deflection.
    // Stay with the live ball until a chaser takes over, even if the
    // loose sequence lasts longer than a single interpolated packet.
    const loose=!start && !h && ball.state==='loose';
    const handoff=loose && (this.inFlight || this.sender===ctrl);
    this.inFlight=!!pass;
    if(!loose)this.sender=pass?.from;
    const defend=(ib||ph==='live') && ctrl?.onCourt && ctrl!==h && ctrl!==pass?.from && !handoff && !goal;
    if(defend)fit(ctrl.pos,Math.max(4.76,1.36*priorHeight));
    if(waiting){
      fit(spot,5.6);
      for(const p of players)if(p.team===ib.team&&p.onCourt)fit(p.pos,5.6);
    }
    if(!tip&&!waiting&&progress>-3){
      const a=rim-this.x,c=-this.z;
      d=Math.max(d,(Math.abs(a*rx+c*rz+lateral)+.44)/(.38*aspect)-a*fx-c*fz);
    }
    d=Math.min(d,19.8);
    this.radius=start?d:lerp(this.radius,d,rate(d>this.radius?8.8:2.4));
    const tz=this.z-this.radius*fz-lateral*rz;
    let tx=this.x-this.radius*fx-lateral*rx;
    if(tx*side<0&&Math.abs(tz)<7){
      const room=11.55+8*smooth(2.8,7,Math.abs(tz));
      tx=side*Math.max(-room,tx*side);
    }
    // Keep the base on a continuous dolly path. Use separate damping
    // for its position and for the pan so the play can lead the lens.
    if(start){
      this.cx=tx; this.cz=tz;
    }else{
      const m=tx-this.cx,n=tz-this.cz,l=Math.hypot(m,n);
      const take=Math.min(rate(14),15.7*dt/(l||1));
      this.cx+=m*take;this.cz+=n*take;
    }
    const cx=this.cx,cz=this.cz,r=Math.hypot(this.x-cx,this.z-cz);
    // The offset over one shoulder pans the optical axis slightly
    // inwards. Use its actual ground-plane basis for touch and keys.
    const axis=1/(r||1);
    const dx=(cz-this.z)*axis,dz=(this.x-cx)*axis;
    // A skip to the opposite corner can put the controlled defender
    // beside the lens before the dolly catches up. Share the frame
    // horizontally, leaving the shooter and basket on the other side.
    let offset=0;
    if(defend){
      const a=ctrl.pos.x-cx,c=ctrl.pos.z-cz;
      const angle=Math.atan2(a*dx+c*dz,Math.max(1.6,a*dz-c*dx));
      const room=Math.atan(aspect*.272);
      offset=Math.sign(angle)*clamp((Math.abs(angle)-room)*.89,0,.53);
    }
    if(!ib && !tip && progress>1){
      // On a corner-to-corner pass the base moves behind the lane.
      // The rim still has to stay in view for the instant catch-and-shoot.
      const a=rim-cx,c=-cz,depth=a*dz-c*dx;
      const limit=Math.atan(aspect*(defend ? .29-.044*this.chase : .264));
      const edge=Math.atan2(a*dx+c*dz,Math.max(2,depth))-offset;
      // Frame the guard between the handler and the rim. Ease the
      // extra looking room away as the lens follows the release.
      const margin=defend ? 0 : this.close*(1-smooth(7,10,progress))*clamp(.19*Math.abs(edge),0,.106);
      const need=Math.max(margin,clamp(Math.abs(edge)-limit,0,.50))*smooth(1.4,3.1,depth)*smooth(1,3,progress);
      offset=clamp(offset+Math.sign(edge)*need*(defend ? .48+.18*this.chase : 1),-.53,.53);
    }
    this.pan=start ? offset : lerp(this.pan,offset,rate(Math.abs(offset)>Math.abs(this.pan)?15:5.2));
    const cs=Math.cos(this.pan),sn=Math.sin(this.pan);
    this.rightX=dx*cs-dz*sn;
    this.rightZ=dz*cs+dx*sn;
    // The lens can cross into the curved seating bowl on a long pass.
    // Clear the standing spectators, including the back corners, without
    // suppressing the crowd or changing the player's projection scale.
    const outside=Math.hypot(Math.max(0,Math.abs(cx)-14.4),Math.max(0,Math.abs(cz)-7));
    const deck=3.04+(outside-4.6)*(.39/.84);
    const heightGoal=Math.max(eye,deck+.12);
    const rise=start?heightGoal:this.y+clamp((heightGoal-this.y)*rate(heightGoal>this.y?5:2.25),-2.25*dt,3.8*dt);
    const y=this.y=Math.max(rise,deck);
    // Elevation angles above the ground-plane sight line. The scoreboard
    // covers the central top band, so the arc needs more room than shoes.
    const floor=h&&!goal?h.pos:waiting?spot:null;
    const camX=this.rightZ,camZ=-this.rightX;
    let footDepth=floor ? (floor.x-cx)*camX+(floor.z-cz)*camZ : r;
    if(waiting){
      for(const p of players)if(p.onCourt&&p.team===ib.team)
        footDepth=Math.min(footDepth,(p.pos.x-cx)*camX+(p.pos.z-cz)*camZ);
    }
    if(defend){
      const a=(ctrl.pos.x-cx)*camX+(ctrl.pos.z-cz)*camZ;
      footDepth=Math.min(footDepth,Math.max(3,a+.38));
    }
    // A low crossover can land half a stride in front of the shoes.
    // Reserve that strip throughout the move instead of tilting on impact.
    const lead=h && !ib ? .32+.26*smooth(2.85,4.12,y) : .32;
    let bottom=Math.atan2(y+.04,Math.max(2,footDepth-lead));
    if(board)bottom=Math.max(bottom,.96);
    const ironDepth=(rim-cx)*camX-cz*camZ;
    let top=!waiting && ironDepth>2 ? Math.atan2(RIM_H+.34-y,ironDepth):0;
    if(!goal && !tip){
      const depth=(b.x-cx)*camX+(b.z-cz)*camZ;
      let rise=0;
      if(shot || ball.state==='shot' || pass?.lob)rise=clamp(v.y/9.81,0,.85);
      const apex=b.y+.5*v.y*rise;
      top=Math.max(top,Math.atan2(b.y+.25-y,Math.max(2,depth)),
        Math.atan2(apex+.24-y,Math.max(2,depth+rise*(v.x*camX+v.z*camZ))));
      if(!h && !shot && !ib)bottom=Math.max(bottom,Math.atan2(y+.16-b.y,Math.max(2,depth)));
    }
    if(tip)top=.04;
    if(waiting)top=Math.max(top,-.12);
    // Allow a jump to raise the camera before release. Use angular
    // bounds rather than the player's scale to handle every height.
    const sceneTop=top;
    if(h?.action==='shoot')top=Math.max(top,.142);
    const extra=clamp(1.83-aspect,0,.65);
    const half=Math.min(34*rad,Math.max((22.8-1.42*this.close+extra*4.5+.82*wide+2.7*this.chase)*rad,(bottom+top)/1.43));
    this.half=start?half:this.half+clamp((half-this.half)*rate(half>this.half?9.5:3),-.2*dt,.37*dt);
    const view=Math.tan(this.half);
    const lo=bottom-Math.atan(.82*view),hi=Math.atan(.55*view);
    // When a corner catch leads straight to a jumper, open the lens
    // while tracking the plant, then tilt up with the ball as it rises.
    const high=Math.min(hi-sceneTop,Math.max(lo,hi-top));
    const tilt=clamp(Math.atan2(y-(waiting ? .78 : 1.40),r),Math.min(lo,high),high);
    this.pitch=start?tilt:lerp(this.pitch,tilt,rate(tilt<this.pitch?14:10));
    camera.position.set(cx,y,cz);
    look.set(cx+r*camX,y-Math.tan(this.pitch)*r,cz+r*camZ);
    camera.lookAt(look);
    const fov=2*this.half/rad;
    if(Math.abs(camera.fov-fov)>.005 || Math.abs(camera.aspect-aspect)>1e-4){
      camera.aspect=aspect;camera.fov=fov;camera.updateProjectionMatrix();
    }
  }
}
