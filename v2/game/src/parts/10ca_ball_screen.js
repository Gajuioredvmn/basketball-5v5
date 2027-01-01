// Selecting the play in the tactics menu is also a live call for the
// current handler. It never retries on a later possession or doubles a pick.
function requestOffense(t,play){
  S.play[t]=play;
  if(S.screenCall?.h.team===t)S.screenCall=null;
  const h=ball.holder;
  if(play==='pnr' && S.phase==='live' && S.fc && S.poss===t &&
     h?.team===t && !S.screen[t] && !bookOn(t) && !h.post && !h.sh){
    S.screenCall={h,group:S.screen,left:1.35};
  }
}

function startHighScreen(t,h,user,asked){
  const pnr=S.play[t]==='pnr',d=distB(h);
  if(!asked && (h.role>=3 || S.screenCD[t]>=(pnr?4:0)))return;
  if(d<(asked?4.45:5.8) || d>(asked?11.4:10))return;
  const g=guardOf(h);
  if(!g || downed(g) || hyp(g.pos.x-h.pos.x,g.pos.z-h.pos.z)>(asked?3.55:2.6))return;
  const wait=user ? (inp.mag<.55?1.1:2)*(1-.35*userStyle(h).three) : pnr ? .4 : 1;
  if(!asked && h.holdT<=wait)return;
  let p=null,best=Infinity;
  for(const q of teams[t]){
    if(q===h || !q.onCourt || q.post || q.oop || q.cutting>0 || downed(q) ||
       q.action || q.pairing || isUser(q) || q.scripted)continue;
    if(!asked && q.role<3 && !(q.role===2 && q.H>1.95))continue;
    const far=hyp(q.pos.x-h.pos.x,q.pos.z-h.pos.z);
    if(far>9.5)continue;
    const rank=far-(q.role>=3 ? 1.5 : 0)+(asked && q.role<2?3:0);
    if(rank<best){best=rank;p=q;}
  }
  if(!p)return;
  const side=openSide(h);
  p.cutting=p.relocT=p.vcutT=0;
  const pop=p.three>1.05 && Math.random()<.65+.3*userStyle(h).drive-.35*userStyle(h).three;
  const sc={screener:p,handler:h,stage:'set',t:0,side,spot:V3(p.pos.x,0,p.pos.z),
    pop,used:false,user,asked};
  S.screenCD[t]=user || pnr ? rand(5,8) : rand(8,13);
  S.screen[t]=sc;
  return sc;
}

// 擋拆先到位、收步、站穩，再看持球人的路線決定何時轉身。
// ox 指向持球人要繞出的那一肩，ux 指向籃框。最後兩步不再追著防守者跑。
function approachScreen(sc,g,dt){
  const {handler:h,screener:p,spot}=sc, t=h.team;
  if(!sc.marked){
    const d=distB(h)||1, ux=sc.ux=(basketX(t)-h.pos.x)/d, uz=sc.uz=-h.pos.z/d;
    const side=sc.side*(ux<0?-1:1), ox=sc.ox=-uz*side, oz=sc.oz=ux*side;
    // 側邊保留一步。防守者正在朝這裡跑時要多留煞停距離。
    const closing=Math.max(0,g.vel.x*ox+g.vel.z*oz);
    // Leave room for the handler to pass behind the screener even if
    // the guard has pressed right up against the ball. Don't plant on
    // top of a defender moving across the pick.
    const gap=.94+Math.min(.48,.14*closing);
    const gx=g.pos.x-h.pos.x,gz=g.pos.z-h.pos.z;
    const depth=clamp(gx*ux+gz*uz-.09,1.09,1.82);
    const edge=Math.max(.76,gx*ox+gz*oz+gap);
    const tx=h.pos.x+edge*ox+depth*ux,tz=h.pos.z+edge*oz+depth*uz;
    spot.set(clamp(tx,-HX+.75,HX-.75),0,clamp(tz,-HZ+.78,HZ-.78));
    sc.yaw=Math.atan2(-ox-.14*ux,-oz-.14*uz);
    const left=hyp(p.pos.x-tx,p.pos.z-tz);
    if(left<.84+speedOf(p)*.077)sc.marked=true;
  }
  const d=hyp(p.pos.x-spot.x,p.pos.z-spot.z);
  if(sc.marked && !p.A.an.screenStance && d>.47 && !sc.adjusted &&
     hyp(g.pos.x-spot.x,g.pos.z-spot.z)>1.61 && sc.t<2.9){
    // One last adjustment before either foot is set. Never chase a
    // defensive slide during the hold.
    sc.marked=false;sc.adjusted=true;
  }
  if(!sc.sg && d<5 && d>2.3){sc.sg=1;signal(p,'call');}
  if(sc.t>4.3 || distB(h)<3.6 || sc.marked && hyp(h.pos.x-spot.x,h.pos.z-spot.z)>3.4){
    endScreen(t,sc.user?rand(9,12):2.5);
    return;
  }
  if(!anchoredPick(sc,g,dt))return;
  sc.stage='hold';
  cast(['pnr'], { pri: 2, ttl: 0.8, pr: 0.25, cd: 60 });
  sc.t=0;
  sc.spot.copy(p.pos);
  sc.start=(h.pos.x-p.pos.x)*sc.ox+(h.pos.z-p.pos.z)*sc.oz;
  if(!sc.user)h.decT=Math.min(h.decT||0,.11);
}

function anchoredPick(sc,g,dt){
  const p=sc.screener,a=p.A.an;
  const d=hyp(p.pos.x-sc.spot.x,p.pos.z-sc.spot.z);
  const sep=hyp(g.pos.x-p.pos.x,g.pos.z-p.pos.z);
  // 宣告擋人前等兩腳落地，滑步和舉手叫戰術都不該造成碰撞。
  const planted=a.screenStance && a.feet.every(f=>f.lock && !f.st && f.lift<.022);
  const ready=planted && a.goal.brace>.94 && d<.31 && sep>.69 &&
    speedOf(p)<.18 && hyp(a.vx,a.vz)<.22 &&
    Math.abs(wrap(p.facing-sc.yaw))<.36;
  sc.planted=ready?(sc.planted||0)+dt:0;
  return sc.planted>=.06;
}
function readScreen(sc,g){
  const {handler:h,screener:p}=sc;
  const dx=h.pos.x-p.pos.x, dz=h.pos.z-p.pos.z;
  const side=dx*sc.ox+dz*sc.oz, depth=dx*sc.ux+dz*sc.uz;
  const gap=hyp(dx,dz), second=guardOf(p);
  // 一定要從掩護旁繞出去。運球等待、反方向突破、提前往籃下跑都不能算使用。
  // A guard can squeeze round a set pick between the two attackers.
  // Make room for him without treating the route as a collision.
  const squeezed=sc.trail===g && sc.t-sc.trailAt<1.12;
  const lane=squeezed ? 1.89 : 1.48;
  if(!sc.used && side>.12 && side>sc.start+.52 && gap<lane &&
     depth>(squeezed ? -1.8 : -1.38) && depth<.78){
    sc.used=true;
    sc.usedAt=sc.t;
  }
  const cover=S.cover?.[1-h.team];
  const blitz=cover?.sc===sc && cover.k==='hedge' || S.trap?.on===h && S.trap.q===second;
  const trap=blitz && sc.t>.36 && second && second!==g &&
    hyp(second.pos.x-h.pos.x,second.pos.z-h.pos.z)<1.28 &&
    hyp(g.pos.x-h.pos.x,g.pos.z-h.pos.z)<1.48 && (side>sc.start+.45 || S.trap?.on===h);
  const reject=!sc.used && sc.t>.24 && (side<sc.start-.74 || depth>.65 || gap>2.85);
  if(reject || !sc.used && !trap && sc.t>(sc.user?2.5:1.85)){
    endScreen(h.team);
    return;
  }
  if(!trap && !(sc.used && sc.t-sc.usedAt>.16 && (side>.56 || depth>.15 || sc.t-sc.usedAt>.47)))return;
  if(trap){sc.pop=false;sc.slip=true;}
  sc.stage=sc.pop?'pop':'roll';
  sc.t=0;
  sc.rs=-sc.side;
}
// 跑向固定的最後落腳點，用減速步卸力，不把高速滑行算成掩護時間。
function screenSteps(sc,p,base){
  const an=p.A.an, dx=sc.spot.x-p.pos.x, dz=sc.spot.z-p.pos.z;
  const d=hyp(dx,dz), set=sc.stage==='hold';
  // Once the feet have their final targets, the spot is a footprint,
  // not a point to chase. Counter-steering against a bump here would
  // slide the hips over two locked shoes for the rest of the call.
  const settling=an.screenStance && d<.204 && speedOf(p)<.61;
  const speed=set || settling || d<.115 ? 0 : Math.min(base, Math.sqrt(15*d), Math.max(0,d-.08)*3.7);
  an.goal.setFeet=set?1:smooth(1.65,.34,d);
  an.goal.pickSet=set;
  an.goal.screenFlow=true;
  an.goal.toScreen=d;
  const k=speed/(d||1);
  p.guard=set || d<1.14;
  if(sc.form==null){
    const individual=(p.uid??p.num??0)%5;
    // The same player has a preferred arm height and stagger. A strong
    // downhill drive calls for a lower centre of gravity and a wider base.
    sc.form=.16*individual+(sc.pop ? .27:.08);
    const mark=guardOf(sc.handler);
    sc.pressure=mark ? clamp((speedOf(mark)-1.2)*.28,0,1) : 0;
  }
  an.goal.screenForm=sc.form;
  an.goal.screenPressure=sc.pressure;
  if(d<1.8 && an.ov?.name==='sgF')an.ov.out=true;
  an.goal.brace=set ? 1 : smooth(1.42,.24,d);
  if(!sc.forearm)sc.forearm=(sc.ox*Math.cos(sc.yaw)-sc.oz*Math.sin(sc.yaw))>0?1:-1;
  an.goal.frontArm=sc.forearm;
  // Spot the cutter over the near shoulder. The passer can cross the
  // back of the neck on a hedge. Keep turning through the same shoulder
  // until the pivot, never whip the head to the opposite side.
  const focus=sc.handler;
  let look=wrap(dirTo(p,focus.pos.x,focus.pos.z)-sc.yaw);
  if(Math.abs(look)<2.13)sc.lookSide=Math.sign(look);
  else if(sc.lookSide)look=Math.abs(look)*sc.lookSide;
  an.goal.screenLook=clamp(look*.32,-.405,.405)*smooth(.1,.64,Math.abs(look));
  an.goal.pickAngle=sc.yaw;
  p.screening=set;
  p._arr=false;
  an.brk=false;
  an.stay=set;
  an.pvOn=false;
  an.pvH=-1;
  steer(p,dx*k,dz*k,sc.marked ? sc.yaw:null,sc.marked ? .079 : .124);
  an.goal.yhl=sc.marked ? .112 : 0;
  p.A.setMode(p.guard?'low':'free');
}
// 靠近防守人前先從跑姿收攏雙臂，外側前臂護住另一側手腕。
// 兩手留在胸腹前，不伸肘攔人。開始順下或接到傳球便讓出雙手。
function protectScreen(p,A,s,c){
  const P=A.body.P,u=BN.Hips*3,k=A.k,b=A.an.goal;
  const weight=b.brace || b.unwind;
  const load=smooth(.45,.88,weight);
  // Keep the hands over the moving ribs while the feet stay planted.
  // A fixed hip target can send one hand into the turning jersey,
  // then both arms get knocked apart by the contact constraints.
  const spanX=P[21]-P[33],spanZ=P[23]-P[35];
  const turn=hyp(spanX,spanZ)>.23*k ?
    clamp(wrap(Math.atan2(-spanZ,spanX)-Math.atan2(s,c)),-.48,.48) : 0;
  const gather=smooth(.38,.88,A.an.screenLoad||0)*load;
  if(gather){
    const theta=turn*gather*.79,cs=Math.cos(theta),sn=Math.sin(theta),old=s;
    s=s*cs+c*sn;c=c*cs-old*sn;
  }
  const lean=((P[9]-P[0])*s+(P[11]-P[2])*c)/k;
  const chest=gather*(.016+.047*smooth(.012,.082,lean));
  // Open a channel above the other wrist during the gather. Let the
  // forearms settle closer only after the last foot has landed.
  const move=smooth(.18,.83,hyp(A.an.vx,A.an.vz));
  let impact=0;
  if(A.near)for(const rival of A.near){
    const Q=rival.body.P,X=Q[u]-P[u],Z=Q[u+2]-P[u+2];
    const front=X*s+Z*c;
    if(front<=0)continue;
    const dist=hyp(X,Z);
    const to=-(rival.an.vx*X+rival.an.vz*Z)/(dist||1);
    impact=Math.max(impact,smooth(1.04,.79,dist-clamp(to*.092,0,.27))*smooth(.3,.65,front));
  }
  // On contact, the hands stay down against the body. Only the
  // gather and the exit need space for one wrist to pass the other.
  const guard=Math.max(impact*(b.pickSet ? .29 : 1),move,b.unwind ? 1 : b.pickSet ? 0 : .52);
  const palm=h=>{
    const sign=h ? -1 : 1, outside=sign===b.frontArm;
    // A trailing arm must come around the hip before crossing the
    // midline. A straight reach from behind would run through the vest.
    const j=(h?BN.RHand:BN.LHand)*3;
    const front=((P[j]-P[u])*s+(P[j+2]-P[u+2])*c)/k;
    // Stagger the gather. When the signalling hand comes down from
    // above the shoulder, the lower hand should finish passing the hip
    // before either forearm closes across the abdomen. A simultaneous
    // sweep used to put both sets of fingertips on the same line.
    const trail=outside ? 0 : .16*move;
    const swing=b.unwind ? .74*(1-weight) :
      Math.max(smooth(.82+trail,.34+trail,b.brace),smooth(.208,.04,front));
    const behind=smooth(.152,-.082,front)*(b.unwind?0:1);
    const x=sign*((outside ? -.046 : -.012)*(1-swing)+(.38+.122*behind)*swing)*k;
    const low=-.063+.139*b.screenForm-.014*guard;
    const y=(low+(outside ? .080+.066*guard : 0)+(.105-low)*swing)*k;
    const z=((chest+(outside ? .320+.055*guard : .251))*(1-swing)+(.409-.236*behind)*swing)*k;
    const lateral=sign*(.043+.15*swing+.16*behind);
    return {x:P[u]+c*x+s*z,y:P[u+1]+y,z:P[u+2]-s*x+c*z,
      anchor:u,dx:c*x+s*z,dy:y,dz:-s*x+c*z,
      pole:[lateral*c-s*.143,-1,-lateral*s-c*.143],
      n:[-s*.992,outside ? -.12 : .12,-c*.992],o:.89,w:weight,hl:.034,brace:weight,
      cover:outside,close:load*(1-swing)};
  };
  return [palm(0),palm(1)];
}
// A hip-to-hip radius includes a lot of air when either player turns.
// Test the shoulders, upper arms and trunk in the *posed* rig. Keep a
// small allowance for the jersey. A hand reaching out is not a screen.
const pickZones=[[7,11,.11],[0,3,.2],[14,18,.134],[7,8,.09],[11,12,.09]];
function screenTouch(a,b){
  const P=a.body.P,Q=b.body.P;
  for(const x of pickZones)for(const y of pickZones){
    const d=segGap(P,x[0],x[1],Q,y[0],y[1]);
    if(d<a.k*x[2]+b.k*y[2]+.039)return true;
  }
  return false;
}
// 只有撞進已站穩的身體才卸力，原地站在旁邊或往外繞不會觸發。
function screenContact(p){
  if(!p.screening || S.phase!=='live' || speedOf(p)>.48)return;
  for(const q of opp(p)){
    if(q.screenHitT>0 || q.slowT>0 || downed(q) || airborne(q))continue;
    const dx=p.pos.x-q.pos.x,dz=p.pos.z-q.pos.z, d=hyp(dx,dz);
    if(d>.77 || d<.01)continue;
    const into=(dx*q.vel.x+dz*q.vel.z)/d;
    if(into<.65)continue;
    const sc=S.screen[p.team];
    const guard=sc && sc.screener===p && sc.stage==='hold' && guardOf(sc.handler)===q;
    if(guard && (sc.trail!==q || sc.t-sc.trailAt>1.12)){
      sc.trail=q;
      sc.trailAt=sc.t;
    }
    if(!screenTouch(p.A,q.A))continue;
    if(guard){
      sc.checked=q;
      sc.bumpAt=sc.t;
    }
    // Share the same pair latch as the uniform solver. A shoulder
    // caught on the edge of the screen can load the chest once only.
    absorbContact(p.A.an,q.A.an,dx/d,dz/d,into,0);
    absorbContact(q.A.an,p.A.an,-dx/d,-dz/d,into,1);
    q.slowT=clamp(.12+.07*into,.17,.41);
    q.screenHitT=1.25;
    if(into>1.5)startReel(q,-dx/d,-dz/d,.25+.16*into);   // 沒看到掩護，一頭撞上去
    sfx.bump?.(Math.min(.48,.14+.075*into));
  }
}

import {narrowStep,tuckElbow} from './screen-stance.js';
function screenPath(p,h){
  if(!h || p.team===h.team || h.sh || h.passTo || p.action || p.scripted ||
     S.defense[p.team]==='zone')return null;
  const sc=S.screen?.[h.team];
  if(sc && sc.handler===h && guardOf(h)===p){
    const big=sc.screener;
    // A defender can see the last braking step. Begin to tuck the
    // elbow then, without applying a hit or changing the matchup.
    if(big.screening || sc.stage==='set' && big.A.an.goal.brace>.82 &&
       speedOf(big)<1.48)return big;
  }
  const book=S.book?.[h.team];
  const pair=S.off?.[h.team] || book?.pk;
  if(pair?.stage!=='run' || !pair.pad || guardOf(pair.pad.handler)!==p)return null;
  const first=pair.pad.screener,next=book?.stack?.pad?.screener;
  if(next?.screening && hyp(next.pos.x-p.pos.x,next.pos.z-p.pos.z)<
      hyp(first.pos.x-p.pos.x,first.pos.z-p.pos.z))return next;
  return first.screening?first:null;
}

function playHighScreen(p,sc,d,cd,three,bx,s){
  const q=sc.screener;
  if(sc.stage==='roll'||sc.stage==='pop'){
    // First look after the hip turn. Let the big separate from the
    // defender, then reward the opening before the defence recovers.
    if(sc.t>.27 && !p.A.bl.fly && d>2.65 && canFeed(p,q)){
      const free=nearestOpp(q)[1],range=distB(q);
      const dive=sc.stage==='roll' && range<d-.38 &&
        (range<3.7 && free>1.03 || range<5.7 && free>1.48 && cd<1.34);
      const pop=sc.stage==='pop' && q.three>.96 && free>1.74 &&
        isThreeSpot(q.pos.x,q.pos.z,q.team);
      if((dive || pop) && laneClear(p,q)){
        doPass(p,q);return p.drive;
      }
    }
    return null;
  }
  if(cd>2.6 && three)return null;
  if(sc.stage==='set'||sc.t<.14){
    if(!sc.wait)sc.wait={x:p.pos.x,z:p.pos.z};
    const a=sc.wait;
    if(sc.stage==='hold')p.decT=Math.min(p.decT,.15-sc.t);
    return {x:a.x,z:a.z,spd:.28};
  }
  // Use two points on an arc around the outside shoulder. A single
  // target beyond the big would send the ball handler straight into him.
  const edge=(p.pos.x-q.pos.x)*sc.ox+(p.pos.z-q.pos.z)*sc.oz;
  p.plan={k:'drive',t:1.6,sp:true};
  p.burstT=Math.max(p.burstT||0,.3);
  p.decT=Math.min(p.decT,.108);
  if(edge<.69){
    const u=smooth(-.66,.43,edge),wide=.55+.47*u,back=.77-.65*u;
    return {x:q.pos.x+sc.ox*wide-sc.ux*back,z:q.pos.z+sc.oz*wide-sc.uz*back,
      sprint:true,spd:1};
  }
  return {x:bx-s,z:p.pos.z*.25,sprint:true,spd:1};
}

// Reverse pivot into the roll. The hips open toward the gap, keeping the
// passer on the inside shoulder instead of turning the back on the ball.
function openScreen(p,sc,h){
  const g=p.A.an.goal,t=sc.t;
  g.screenFlow=true;
  if(t<.235)g.unwind=smooth(.235,.015,t);
  const toBall=dirTo(p,h.pos.x,h.pos.z);
  const pop=sc.stage==='pop';
  const toward=Math.atan2(sc.ux,sc.uz);
  const lane=hyp(g.vx,g.vz)>.45 ? Math.atan2(g.vx,g.vz):toward;
  // Plant the inside foot and turn the near shoulder to the passer.
  // Use a fixed opening direction for the first step: a hedge can put
  // the ball behind the back and change the sign of atan2 mid-pivot.
  if(sc.entry==null){
    const turn=wrap(toBall-p.facing);
    sc.entry=p.facing+clamp(turn,-2.23,2.23);
  }
  const give=smooth(.11,.52,t);
  const aim=sc.entry+give*wrap(toBall-sc.entry);
  // Keep the ball in view on the short roll. Open the hips to the rim
  // as the handler comes level, not to an incidental avoidance step.
  const front=pop?lane:toward;
  const lead=wrap(front-toBall);
  const follow=smooth(.46,1.06,t)*clamp(lead,-1.15,1.15)*
    (1-smooth(2.42,3.07,Math.abs(lead)));
  const open=aim+follow;
  g.openPick=smooth(.006,.16,t)*smooth(pop ? 1.19 : 1.46,pop ? .73 : 1.04,t);
  if(g.openPick>.001){
    g.yaw=wrap(open);
    g.yhl=.119;
    if(t<.54){
      const w=.43+.57*smooth(.04,.54,t);
      g.vx*=w;g.vz*=w;g.hl=Math.min(g.hl,.122);
    }
  }
  // Signal with the hand facing the pass, only once the chest has
  // cleared the defender. A ball already on the way takes priority.
  if(!p.oop && t>.32 && t<1.43 && !h.sh && !h.passTo){
    const angle=wrap(toBall-p.facing);
    if(Math.abs(angle)<1.7){
      const offer=smooth(.32,.55,t)*smooth(1.43,.88,t)*smooth(1.7,1.2,Math.abs(angle));
      p.openH=Math.max(p.openH||0,.85*offer);
      p.openS=angle<0?-1:1;
    }
  }
}

// Down screens and staggered screens use the same foot plant as a high
// pick. The cutter's approach determines the angle, never a moving guard.
function prepareAway(pair,p,r,spot,to,dt,from=r.pos){
  const g=guardOf(r);
  if(!g || !p.onCourt || !r.onCourt || isUser(p) || isUser(r) ||
     p===ball.holder || r===ball.holder || p.action || r.action ||
     downed(p) || downed(r) || p.keyT>2.48 ||
     p.keyT>1.75 && inKey(spot.x,spot.z,S.attack[p.team]))return false;
  let pad=pair.pad;
  if(!pad){
    const dx=to.x-spot.x,dz=to.z-spot.z,d=hyp(dx,dz)||1;
    const ux=dx/d,uz=dz/d;
    const side=(from.x-spot.x)*-uz+(from.z-spot.z)*ux<0?-1:1;
    const ox=-uz*side,oz=ux*side;
    pad=pair.pad={screener:p,handler:r,spot,stage:'set',ux,uz,ox,oz,
      yaw:Math.atan2(-ux,-uz)};
  }
  const d=hyp(p.pos.x-spot.x,p.pos.z-spot.z);
  if(d<1.2)pad.marked=true;
  // A screener exiting the lane should complete the exit, never stop
  // inside it after the three-second count has started to build up.
  if(p.keyT>1.75 || !anchoredPick(pad,g,dt))return null;
  return pad;
}
function awaySpot(p,pair,to,from){
  const a=pair.pad;
  if(pair.stage==='set'){
    // In a baseline cut (floppy) the shooter can start seven metres
    // away. Cross the lane as the big arrives, but wait outside the
    // near shoulder until he has planted. A closer down screen needs
    // no extra run-up.
    if(a && hyp(from.x-a.spot.x,from.z-a.spot.z)>4.25){
      if(from.z*a.spot.z<0 && Math.abs(a.spot.z)>KEY_HALF)
        return {x:from.x,z:Math.sign(a.spot.z)*(KEY_HALF+.53),run:true};
      return {x:a.spot.x-a.ux*1.78+a.ox*1.24,z:a.spot.z-a.uz*1.78+a.oz*1.24,run:true};
    }
    return {...from,run:true};
  }
  if(!a || pair.stage!=='run')return {...to,run:true};
  const dx=p.pos.x-a.spot.x,dz=p.pos.z-a.spot.z;
  // First reach the near shoulder, then turn the corner into the pass.
  const deep=dx*a.ux+dz*a.uz;
  if(deep>.21)return {...to,run:true};
  const lead=-.12+.88*smooth(-1.04,-.16,deep);
  return {x:a.spot.x+a.ox*.77+lead*a.ux,z:a.spot.z+a.oz*.77+lead*a.uz,
    run:true,curl:true};
}
