// Plan only the release. From then on, the same rim and glass response
// applies to makes, misses, live tips and blocks. Distances are in metres.
import {G,RIM_R,RIM_MID,RIM_TUBE,RIM_H,BALL_R,BASKET_X,BOARD_X,BOARD_BOTTOM,BOARD_H,BOARD_W,HX} from './const.js';
export const SHOT_STEP=1/480;
const tube=BALL_R+RIM_TUBE,plane=BOARD_X-BALL_R;
const rimRestitution=.55,rimDrag=.9;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// While a shot still has a chance to score, contact above the
// cylinder or after the glass cannot be credited as a legal block.
export function protectedAttempt(pos,vy,bx,glass) {
  const dx=pos.x-bx,r2=dx*dx+pos.z*pos.z;
  if(pos.y>RIM_H && r2<RIM_R*RIM_R)return true;
  if(r2>=1.6*1.6)return false;
  if(glass && vy>0)return pos.y+vy*vy/(2*G)>RIM_H;
  return pos.y>RIM_H && (glass || vy<0);
}

// The centre of a ball wedged against the glass sits OUTSIDE the
// rim centreline. An inside roll can be slower than 0.4 m/s for
// almost a second, especially after several contacts on a deep shot.
// Leave its path to the same physics that evaluated the launch.
export function perchedBall(p,v) {
  if(p.y<RIM_H+.04 || p.y>RIM_H+tube+.005 || v.x*v.x+v.y*v.y+v.z*v.z>.16)return false;
  const x=Math.abs(p.x),d=x-BASKET_X;
  const r2=d*d+p.z*p.z;
  if(x>=plane-.003 && x<=plane+.003 && r2>RIM_MID*RIM_MID){
    return r2<(RIM_MID+tube)**2;
  }
  // A perfectly balanced ball on top of the tube also has no
  // downhill direction. Require essentially no horizontal motion.
  return Math.abs(r2-RIM_MID*RIM_MID)<.00075 &&
    p.y>=RIM_H+tube-.002 && v.x*v.x+v.z*v.z<.000144;
}

export function meterRange(q){
  return [Math.max(0,(q.T-q.win)/q.R),Math.min(1,(q.T+q.win)/q.R)];
}

export function timing(q){
  const time=clamp(q.up??q.t,0,q.R),err=time-q.T,offset=err/q.win;
  const grade=Math.abs(offset)<=1+1e-10?'perfect':Math.abs(offset)<=2.3?'good':'bad';
  return {time,err,offset,grade,fill:time/q.R};
}

// A diagonal scoop can clear the iron but still rise straight into
// the bottom of the backboard. Preserve the radial clearance, steering
// the lifting arm towards the exposed side before the fingertips let go.
// Keep that side for the rest of the lift even if the torso turns.
export function curveScoop(q,bx,w,side,hint){
  const end=Math.sign(bx),lip=plane-BASKET_X-.035;
  const depth=end*(q[0]-bx);
  if(depth>lip && Math.abs(q[2])<BOARD_W*.5+BALL_R){
    if(!side)side=Math.sign(q[2] || hint || 1);
    const wide=Math.sqrt(depth*depth+q[2]*q[2]-lip*lip);
    q[0]-=w*end*(depth-lip);
    q[2]+=w*(side*wide-q[2]);
  }
  return side;
}

export function newFlight(){
  return {remainder:0,rims:0,boards:0,firstX:0,firstZ:0,peak:0,rimSpeed:0,boardSpeed:0};
}

// The normal points from the closest point on the hoop to the ball centre.
// Preserve the tangential component apart from surface friction.
function bounce(p,v,x,y,z,r,restitution,drag,s){
  let a=p.x-x,b=p.y-y,c=p.z-z;
  const d2=a*a+b*b+c*c;
  if(d2>=r*r)return 0;
  if(d2<1e-12){a=-s;b=c=0}
  else {const f=1/Math.sqrt(d2);a*=f;b*=f;c*=f}
  p.x=x+r*a;p.y=y+r*b;p.z=z+r*c;
  const speed=-(v.x*a+v.y*b+v.z*c);
  if(speed<=0)return 0;
  const j=(1+restitution)*speed;
  v.x=(v.x+j*a)*drag;v.y=(v.y+j*b)*drag;v.z=(v.z+j*c)*drag;
  return speed;
}

export function hoopImpact(p,v,s,f,skipRim=false){
  f.rimSpeed=f.boardSpeed=0;
  const cx=s*BASKET_X,x=p.x-cx,z=p.z;
  if(!skipRim && Math.abs(p.y-RIM_H)<tube && x*x+z*z<(RIM_MID+tube)**2){
    const d=Math.sqrt(x*x+z*z);
    if(d>1e-5){
      const rising=!f.rims && v.y>0;
      const hit=bounce(p,v,cx+x/d*RIM_MID,RIM_H,z/d*RIM_MID,tube,rimRestitution,rimDrag,s);
      if(hit){
        if(rising)f.upRim=true;
        f.rimSpeed=hit;
        if(!f.rims){f.firstX=x/d;f.firstZ=z/d}
        // Sustained rolling contact is a single sound, not a new bounce
        // at each solver sample.
        if(!f.rims || hit>.35)f.rims++;
        f.peak=Math.max(f.peak,hit);
      }
    }
  }
  if(s*p.x>=plane && s*p.x<=BOARD_X+.03+BALL_R){
    const hit=bounce(p,v,s*clamp(s*p.x,BOARD_X,BOARD_X+.03),
      clamp(p.y,BOARD_BOTTOM,BOARD_BOTTOM+BOARD_H),clamp(p.z,-BOARD_W/2,BOARD_W/2),BALL_R,.6,.92,s);
    if(hit){f.boardSpeed=hit;f.boards++}
  }
  if(Math.abs(p.z)<.25 && s*p.x>BOARD_X && s*p.x<HX+2.9 &&
    Math.abs(p.y-(BOARD_BOTTOM+BOARD_H/2+.1))<.22)v.y=-Math.abs(v.y)*.5;
}

export function through(p,vy,previousY,s){
  return previousY>=RIM_H && p.y<RIM_H && vy<0 &&
    (p.x-s*BASKET_X)**2+p.z*p.z<(RIM_R-.035)**2;
}

export function traceShot(from,velocity,s){
  const h=SHOT_STEP,f=newFlight(),p={x:from.x,y:from.y,z:from.z},v={x:velocity.x,y:velocity.y,z:velocity.z};
  // Advance the empty stretch analytically using the same semi-implicit
  // integration as live play. No rim or board extends 1.3 m from the basket.
  const d=Math.hypot(p.x-s*BASKET_X,p.z),speed=Math.hypot(v.x,v.z);
  const n=speed>0?Math.max(0,Math.floor((d-1.3)/(speed*h))):0;
  p.x+=v.x*n*h;p.z+=v.z*n*h;p.y+=v.y*n*h-G*h*h*n*(n+1)/2;v.y-=G*h*n;
  f.made=false;
  for(let i=n;i<3/h;i++){
    const prev=p.y;
    v.y-=G*h;p.x+=v.x*h;p.y+=v.y*h;p.z+=v.z*h;
    hoopImpact(p,v,s,f);
    if(through(p,v.y,prev,s)){f.made=true;f.time=(i+1)*h;break}
    if(p.y<RIM_H-.5 && v.y<0){f.exit=(i+1)*h;break}
  }
  return f;
}

export function shotFinish(f){
  if(f.boards)return f.rims?'bank-rim':'bank';
  if(f.rims>1)return 'rattle';
  if(f.rims)return f.peak<1.65?'graze':'bounce';
  return 'clean';
}

// Work backwards from a possible second contact. In the shooter's frame
// the first hit is on the near (-1) or far (+1) lip. Adjust its normal
// over four iterations, then check the launch with the real integrator.
// No path or target is retained by the ball after release.
function reboundLaunch(from,d,ux,uz,height,lip,side,high,make){
  const vy=Math.sqrt(2*G*(height-from.y));
  const radius=high ? (make ? .018+.13*Math.sqrt(Math.abs(side)) : .25+.05*Math.abs(side)) : 0;
  const angle=side*(high ? Math.PI : .27);
  let c=Math.cos(angle),s=Math.sin(angle);
  const along=radius*c,across=radius*s;
  // More horizontal speed leaves a smaller window at the second lip.
  const deep=clamp((d-8)/4,0,1);
  const target=make ? (lip>0 ? .024-.006*deep+(.005-.003*deep)*side :
    .028-.0015*deep+(.003-.0025*deep)*side) : .05+.008*side;
  let nx=high ? -.38 : lip>0 ? -.88 : .46;
  if(high){c=1;s=0}
  for(let i=0;i<=4;i++){
    const ny=Math.sqrt(1-nx*nx),y=ny*tube,x=lip*RIM_MID+nx*tube;
    // Snap the contact time to the live solver grid and solve for the
    // release speed. A micron inside the tube avoids a tangent roundoff.
    const t=SHOT_STEP*Math.round((vy+Math.sqrt(2*G*(height-RIM_H-y)))/(G*SHOT_STEP));
    const up=(RIM_H+y-from.y-1e-6)/t+G*(t+SHOT_STEP)*.5;
    if(i===4){
      const forward=(d+x*c)/t,lateral=x*s/t;
      return {x:ux*forward-uz*lateral,y:up,z:uz*forward+ux*lateral};
    }
    const radial=(d*c+x)/t;
    const normal=(G*t-up)*ny-radial*nx;
    const impulse=(1+rimRestitution)*normal;
    const rise=rimDrag*(up-G*t+impulse*ny);
    if(!high){
      // Low skip across a chord. Solve the horizontal intersection
      // with the far inside lip, then steer the height there. A few
      // centimetres decide whether the second tap goes in or kicks out.
      const vx=rimDrag*(radial+impulse*nx),vz=rimDrag*d*s/t;
      const speed2=vx*vx+vz*vz,inner=RIM_MID-tube+.005;
      const disc=speed2*inner*inner-x*x*vz*vz;
      if(disc<=0)return null;
      const dt=(-x*vx+Math.sqrt(disc))/speed2;
      const atLip=y+dt*(rise-G*(dt+SHOT_STEP)*.5);
      nx=clamp(nx+clamp((target-atLip)*(lip>0 ? .72 : -1.8),-.08,.08),-.98,.75);
      continue;
    }
    // Higher rebound. Aim the second free parabola just inside or
    // outside the opening, allowing a second contact at another angle.
    const flight=(rise+Math.sqrt(rise*rise+2*G*y))/G;
    // Remove the incoming tangential drift. The remaining impulse must
    // be radial, so this also determines the azimuth of the first hit.
    const reach=rimDrag*flight,drift=reach/t;
    const a=along-d*drift;
    const slope=clamp(across/(a || 1e-6),-.24,.24);
    c=1/Math.sqrt(1+slope*slope);s=c*slope;
    nx=clamp((a/c-x*(1+drift))/(reach*impulse),-.68,.15);
  }
}

// Signed timing error is measured in half-widths of the actual green zone.
// A little short loads the front lip. A long release meets the back iron.
// Choose a reachable trajectory, never pull the moving ball into the hoop.
export function planShot(from,s,kind,make,reading,random=Math.random,soft=false){
  const dx=s*BASKET_X-from.x,dz=-from.z,d=Math.sqrt(dx*dx+dz*dz);
  if(d<1e-5)return null;
  const ux=dx/d,uz=dz/d,front=dx*s;
  const ft=kind==='ft',jump=kind==='jump',hook=kind==='hook',lay=kind==='layup';
  // An extended scoop rolls over the lip. A runner clears a raised
  // hand earlier, then drops through. Use actual finger-to-rim range,
  // including the extra distance from the long one-foot gather.
  const runner=kind==='floater',touch=lay || runner;
  const arc=ft ? 1.2 : jump ? .95+.115*d : hook ? .75 :
    lay ? clamp((soft?.49:.33)+.285*d,soft?.61:.46,1.17) :
    clamp(.405+.347*d,.67,2.64);
  // On a low reverse finish the hand can clear the wire but leave
  // too little room to shoot directly towards the centre. Let u be
  // the fraction of the flight available to rise to rim height before
  // reaching the near lip. For a parabola the required apex above it
  // is drop*(1-u)^2/(4u). Include 6 cm of depth and clearance for the
  // sloping approach. The actual rim and glass still decide every shot.
  let lift=0;
  if(touch && d<.8 && from.y<RIM_H){
    const u=Math.max(.01,(d-RIM_MID-tube-.004)/(d+.06));
    lift=Math.min(1.25,(RIM_H-from.y)*(1-u)**2/(4*u));
  }
  const r=random(),side=random()*2-1;
  const error=reading?.offset??(random()-.5)*3.5,off=Math.abs(error);
  const bankable=!ft && front>.32 && d<5.45 && Math.abs(uz)>.29 && Math.abs(uz)<.91;
  const bank=bankable && (lay ? r<(soft ? .72 : .51) : (!reading || off>.55 && off<1) && r<.31);
  // On a made green release sample the entry point, not a finish type.
  // Keep the same two random draws as the unmetered shot. More range
  // leaves slightly more depth variation even with impeccable timing.
  const green=reading && off<=1+1e-10;
  const depth=green ? error*1.23+(2*r-1)*(1.06+.11*clamp((d-3)/5,0,1)) : 0;
  const clean=!reading && r<(touch ? .79 : .49);
  const long=error>=0;
  const desired=!make?'miss':bank?'bank':green?'entry':clean?'clean':'rim';
  // Keep centre releases clean unless the sampled depth actually reaches
  // a lip. An early release must still touch the near side first.
  const edge=green ? Math.abs(depth)>1 && depth*error>=0 : !clean;
  const kick=touch ? r>.965 && d>1.2 && !bank : make ? !bank && edge && (green ? Math.abs(side)<.5 : r>.74) :
    r>.81 && (!reading || off<2.3);
  function tryRebound(high,spread){
    const lip=(error || depth)>=0 ? 1 : -1;
    const height=Math.max(RIM_H,from.y)+arc*(.95+.09*r);
    const v=reboundLaunch(from,d,ux,uz,height,lip,spread,high,make);
    if(v){
      const f=traceShot(from,v,s);
      if(!f.upRim && f.made===make && !f.boards && (make ? f.time<2.8 : f.rims>1 && f.exit<2.8) &&
        (f.firstX*ux+f.firstZ*uz)*lip>0)return v;
    }
    return null;
  }
  const inRange=d>.8 && d<15;
  if(kick && inRange){
    const high=!touch && (make ? (green ? Math.abs(side)<.14 : r>.93) : r>.96);
    const v=tryRebound(high,green && make ? side/(high ? .14 : .5) : side);
    if(v)return v;
  }
  let best=null,penalty=Infinity;
  for(let i=0;i<16;i++){
    const glass=make && bank && i<6;
    const height=Math.max(RIM_H,from.y)+Math.max(lift,arc*(1+((i%5)-2)*.035+side*.04));
    const vy=Math.sqrt(2*G*(height-from.y));
    const T=vy/G+Math.sqrt(2*(height-RIM_H)/G);
    const slope=d/T/Math.sqrt(2*G*(height-RIM_H));
    const lip=tube*Math.sqrt(1+slope*slope)-RIM_MID;
    const u=(i*.61803398875+Math.abs(side))%1;
    let along,across;
    if(glass){
      along=(u-.45)*.13;across=.035*side;
    }else if(!make){
      const amount=.16+.055*Math.min(3,off)+.09*(u-.5);
      along=long?amount:-amount;across=side*(.04+.045*u);
      // A close shot aimed long can bank back in on every attempt. Try
      // the outside lip or the near side before abandoning the launch.
      if(i>=12 && !reading){
        along=i===12?-.24:i===13?-.33:0;
        across=i<14?side*.04:i===14?.25:-.25;
      }
    }else if(desired==='entry'){
      // At a shallow angle the ball must clear more of the near rim.
      // The far lip can be contacted up to the downward crossing. Ease
      // excess depth past either lip so a precise release grazes it.
      // If the preflight misses, narrow the spread before launch only.
      const aim=depth*Math.max(0,1-i*.14), inside=clamp(aim,-1,1);
      const clearance=aim<0 ? Math.max(.005,-lip) : RIM_MID-tube;
      along=inside*clearance+(aim-inside)*.065;
      across=side*.035;
    }else if(desired==='clean' || i>=13){
      along=.016+(i>=13 ? .015 : clamp(error,-1,1)*.032);across=side*.018;
    }else{
      along=long ? .107+.079*u : lip-.002-.046*u;
      across=side*(.017+.052*u);
    }
    const x=dx+ux*along-uz*across,z=dz+uz*along+ux*across;
    let velocity;
    if(glass){
      // Solve the two flights either side of the glass impact. The board
      // reverses the normal speed and damps vertical and sideways velocity.
      const first=plane-s*from.x,back=plane-(from.x+x)*s;
      const vx=(first+back/(.6*.92))/T;
      if(vx<=0)continue;
      const a=first/vx,b=T-a;
      if(a<=0 || b<=0)continue;
      const time=a+.92*b;
      velocity={x:s*vx,y:(RIM_H-from.y+G*(a*a*.5+.92*a*b+b*b*.5))/time+G*SHOT_STEP*.5,z:z/time};
    }else velocity={x:x/T,y:vy+G*SHOT_STEP*.5,z:z/T};
    const f=traceShot(from,velocity,s);
    // Do not select a wedged ball or let a contest advance before the
    // shot has resolved. A miss must actually fall away in the trace.
    // A rimmed make/miss must come off the top or side. A deliberate
    // launch into the underside is not a viable layup.
    if(f.upRim || f.made!==make || !(make ? f.time<2.9 : f.exit<2.9))continue;
    const contact=f.firstX*ux+f.firstZ*uz;
    if(reading && f.rims && contact*error<0)continue;
    // A straight, well timed shot should not need a kick off the glass
    // or a long roll. Retry a shallower launch error in those cases.
    if(desired==='entry'){
      if(!f.boards && f.time<=T+.72)return velocity;
      best??=velocity;
      continue;
    }
    let cost=desired==='bank'?+!f.boards:desired==='clean'?+(f.boards+f.rims>0):
      desired==='miss'?+(f.rims+f.boards===0):+(f.rims!==1);
    if(cost===1 && f.rims>1 && desired==='rim')cost=.5;
    // A soft miss usually rolls off to the rebounder after one
    // contact. Keep genuine rim rolls, but avoid long repeated
    // bounces on a light touch. Only the launch velocity is chosen.
    if(touch && !make && r<.88 && f.rims>1)cost+=Math.min(1,.43*(f.rims-1));
    if(f.made && f.time>T+.72)cost+=2;
    if(cost<penalty){best=velocity;penalty=cost}
    if(cost===0)break;
  }
  // Deep shots can miss all the narrow single-contact windows. Keep
  // the meter direction on a successful off-green release if possible.
  if(make && reading && off>1 && penalty>0 && inRange)return tryRebound(false,0) || best;
  return best;
}
