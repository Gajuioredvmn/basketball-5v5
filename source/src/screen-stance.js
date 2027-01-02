import {clamp,smooth,damp,lerp,qrot,qnlerp,qaxis,qexp,qmul,len2,len3,wrap} from './skel.js';

const q=new Float32Array(12);
// The final two braking steps have real landing targets. Keep the targets
// in court space even if the screener turns his head or braces for contact.
export function screenBase(an,dt){
  const {goal:g,b,k,root:r}=an,L=b.L;
  let t=lerp(g.brace||0,an.screenLoad||0,damp(.065,dt));
  if(an.act || an.pin || an.fall || t<.0005)t=0;
  an.screenLoad=t;
  if(!t || !(g.brace>.8))an.screenStance=null;
  if(!t){an.ribTurn=0;return;}
  const read=g.brace?g.screenLook||0:0;
  const rib=an.ribTurn=lerp(read,an.ribTurn||0,damp(.072,dt));
  const yaw=g.pickAngle, sn=Math.sin(yaw),cs=Math.cos(yaw);
  const speed=len2(an.vx,an.vz);
  const side=g.frontArm;
  // The screener can be bumped while braking. A lost step on the way
  // in must not leave the next two foot targets behind the hips.
  const mark=an.screenStance;
  if(mark && !g.pickSet && len2(r.x-mark.cx,r.z-mark.cz)>.153*k)
    an.screenStance=null;
  if(!an.screenStance && t>.71 && g.toScreen<.305 && g.brace>.87 && speed<.64 &&
     Math.abs(wrap(yaw-r.yaw))<.36){
    const x=r.x+an.vx*.13,z=r.z+an.vz*.13;
    an.screenStance=[1,-1].map(j=>{
      const half=.27+.022*g.screenForm+.023*g.screenPressure;
      const a=j*half*k,f=(.127+(.032+.029*g.screenForm)*j*side)*k;
      return {x:x+cs*a+sn*f,z:z-sn*a+cs*f};
    });
    an.screenStance.cx=x;
    an.screenStance.cz=z;
  }
  // Hips a little behind the feet, chest over the base. Distribute the
  // lean along the back. Leave the cervical chain and the gaze independent.
  const w=smooth(.13,.94,t);
  const breath=.008*Math.sin(an.t*3.7);
  const loaded=.071+.046*g.screenPressure-.063*g.screenForm;
  // Keep the shoes fixed but let the ribs and shoulders move into
  // the impulse and recoil. Reuse the real collision oscillator, never
  // add a canned flinch for a defender who just ran around the screen.
  const hit=an.hit;
  const gain=hit ? Math.min(1,.32/(len2(hit.x,hit.z)||1)) : 0;
  const tx=hit ? (hit.x*cs-hit.z*sn)*gain : 0;
  const tz=hit ? (hit.x*sn+hit.z*cs)*gain : 0;
  const turn=hit ? hit.twist*gain : 0;
  const sink=hit ? .044*Math.min(.36,hit.impact) : 0;
  qaxis(q,0,0,1,0,r.yaw);
  qexp(q,4,.151+loaded+tz*.072,-.058*side+.22*turn,.02*side-tx*.077);
  qmul(q,8,q,0,q,4);
  qnlerp(L,0,L,0,q,8,w*.92);
  for(let i=1;i<4;i++){
    const bend=i===1 ? .084 : i===2 ? .016+breath : -.059-loaded*.7;
    const share=i===1 ? .156 : i===2 ? .082 : -.064;
    // The hips and the shoes keep their angle. Read the cut with
    // the upper spine, leaving the chin free to follow a lower guard.
    const twist=rib*(i===1?.17:i===2?.39:.44);
    // Lower the near shoulder with the eyes. A chin already turned
    // toward the collar has very little safe room left to nod down.
    qexp(q,0,bend+tz*share,side*.023+turn*.28+twist,-side*.004-tx*share-.38*twist);
    qnlerp(L,4*i,L,4*i,q,0,.92*w);
  }
  b.root[0]=lerp(b.root[0],r.x-(.048+.23*loaded)*k*sn,w*.95);
  b.root[2]=lerp(b.root[2],r.z-(.048+.23*loaded)*k*cs,w*.95);
  b.root[1]=lerp(b.root[1],(.912+.041*g.screenForm-.021*g.screenPressure+breath*.29-sink)*k,.91*w);
}
export function screenFoot(an,h,fk){
  const w=smooth(.22,.92,an.screenLoad);
  const yaw=an.goal.pickAngle+(h ? -.19 : .19);
  qaxis(q,0,0,1,0,yaw);
  const D=an.b.D;
  qnlerp(D,fk,D,fk,q,0,w);
  qnlerp(D,fk+4,D,fk+4,q,0,w);
}
export function screenKnee(an,h,dx,dy,dz,out,ox,oy,oz){
  const angle=an.goal.pickAngle+(h ? -.235 : .235);
  const sn=Math.sin(angle),cs=Math.cos(angle),dot=sn*dx+cs*dz;
  const x=sn-dx*dot,y=-dy*dot,z=cs-dz*dot;
  const w=.95*smooth(.29,.94,an.screenLoad);
  const m=len3(ox,oy,oz)*w/(len3(x,y,z)||1);
  out[0]=ox*(1-w)+x*m;out[1]=oy*(1-w)+y*m;out[2]=oz*(1-w)+z*m;
}

// A defender getting over a ball screen leads with the inside shoulder.
// Select it on the way in, and keep that arm tucked until he clears the
// big. Turning the trunk must not change the foot path or the assignment.
export function narrowStep(p,mark,track,dt){
  const an=p.A.an;
  let r=an.squeeze;
  if(p.action || an.pin || an.fall || p.screening || p.A.bl.on){
    an.squeeze=null;
    return;
  }
  let load=0;
  if(mark && !p.boxing && !(p.handsUp>0)){
    const x=mark.pos.x-p.pos.x,z=mark.pos.z-p.pos.z,d=len2(x,z);
    if(d>0 && d<1.76){
      const vx=p.vel.x,vz=p.vel.z;
      const closing=(vx*x+vz*z)/d;
      const motion=Math.max(len2(vx,vz),len2(an.goal.vx,an.goal.vz)*.72);
      // Start drawing the elbow in on the step before the shoulder
      // crosses the screen, leaving time for the reach spring to settle.
      load=smooth(1.54,.94,d-.175*clamp(closing,0,3))*smooth(.24,1.26,motion);
      if(load>0){
        const t=wrap(Math.atan2(x,z)-p.facing);
        if(!r)an.squeeze=r={w:0,side:t<0?-1:1,yaw:0};
        // Turn the ribs away from the obstruction and dip the near
        // shoulder. Stay in the runner's line of sight with the head.
        let aim=-r.side*clamp(Math.PI-Math.abs(t),0,.52);
        // Once the handler has turned the corner, open the chest to
        // him before the neck would have to turn past the shoulder.
        if(track){
          const angle=wrap(Math.atan2(track.pos.x-p.pos.x,track.pos.z-p.pos.z)-p.facing);
          const gap=wrap(angle-aim);
          aim+=smooth(.33,1.41,Math.abs(gap))*clamp(gap,-.61,.61)*
            (1-smooth(2.1,2.9,Math.abs(gap)));
        }
        r.yaw=lerp(aim,r.yaw,damp(.058,dt));
      }
    }
  }
  if(!r)return;
  r.w=lerp(load,r.w,damp(load>r.w ? .048 : .083,dt));
  if(r.w<.002 && !load)an.squeeze=null;
}

export function turnInside(an,bend){
  const {w,side,yaw}=an.squeeze,L=an.b.L;
  const dip=-side*w;
  bend(L,1,.045*w,yaw*.29*w,dip*.069);
  bend(L,2,.031*w,yaw*.36*w,dip*.068);
  bend(L,3,-.024*w,yaw*.25*w,dip*.032);
  bend(L,4,-.023*w,-yaw*.22*w,-dip*.081);
}

// The near arm bends beside the ribs. The far arm remains available
// to contest the ball. A pass, steal or shot always takes priority.
export function tuckElbow(a,h){
  const r=a.an.squeeze,k=a.k,P=a.body.P,sign=h?-1:1;
  const inside=sign===r.side;
  // Follow the actual shoulder. Reaching up from a fixed hip target
  // as the ribs dip used to fold the forearm back against the biceps.
  const j=h?33:21;
  const yaw=a.an.root.yaw+r.yaw*.62*r.w;
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const x=k*sign*(inside ? -.077 : .201),z=k*(inside ? .354 : .385);
  const y=(inside ? -.172 : -.229)*k;
  const pole=sign*(inside ? .045 : .218);
  return {x:P[j]+x*c+z*s,y:P[j+1]+y,z:P[j+2]+z*c-x*s,
    anchor:j,dx:x*c+z*s,dy:y,dz:z*c-x*s,
    pole:[pole*c-.12*s,-1,-pole*s-.12*c],
    n:[-sign*c*.79+s*.35,-.18,sign*s*.79+c*.35],
    tuck:true,o:.59,w:r.w*(inside ? .99 : .71),hl:.024,brace:r.w*(inside ? 1 : .42)};
}


// The guard coming through a pick has to shorten the next shuffle.
// Shape both the free foot and its landing mark before either locks.
export function shuffleStep(an,h,x,z,out){
  const {b,k,root:r}=an;
  const yaw=r.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw);
  const dx=x-b.P[0],dz=z-b.P[2];
  const width=(cs*dx-sn*dz)/k,deep=(sn*dx+cs*dz)/k-.136;
  const run=smooth(2.4,5.3,len2(an.vx,an.vz));
  const d=len2(width,deep*(.91-.38*run));
  const slack=.321+.052*run;
  if(d<=slack){out[0]=x;out[1]=z;return;}
  const shift=(d-slack-.064*(1-Math.exp((slack-d)/.064)))/d*an.slideStep;
  out[0]=x-(dx-sn*.136*k)*shift;
  out[1]=z-(dz-cs*.136*k)*shift;
}

// Rise through the recovery step. Use the remaining reach of both legs
// to avoid lifting a planted shoe while recovering from a deep change
// of direction. Never overwrite a shot, a fall, or the foot pivots.
export function trailHeight(an,tg,dt){
  const b=an.b,k=an.k,P=b.P;
  let lift=an.slideStep*(1-(an.guardW||0))*Math.min(.122*k,Math.max(0,.897*k-P[1]));
  for(let h=0;h<2 && lift>0;h++){
    const t=tg[h],i=h?54:42;
    const x=t[0]-P[i],z=t[2]-P[i+2];
    const len=(h?an.rightA+an.rightB:an.lenA+an.lenB)*.968;
    const spare=Math.sqrt(Math.max(0,len*len-x*x-z*z))-(P[i+1]-t[1]);
    lift=Math.min(lift,Math.max(0,spare));
  }
  const v=an.trailRise||0;
  const dy=Math.min(lift+.012*k,lerp(lift,v,damp(lift>v?.05:.023,dt)));
  an.trailRise=dy>.0001?dy:0;
  if(!an.trailRise)return;
  b.root[1]+=dy;
  for(let i=1;i<P.length;i+=3)P[i]+=dy;
}


// Make room for the approaching shoe on a change of direction. Read the
// last displayed poses for both teams so player order cannot affect stride.
// Return a landing mark, never translate the floor or a planted foot.
export function avoidSole(an,h,x,z,out){
  const {b,k}=an,P=b.P,D=b.D,ankle=h?20:16;
  qrot(q,0,D,ankle*4,0,0,1);
  const sx=q[0]*k,sz=q[2]*k;
  let dx=0,dz=0,largest=0;
  for(const other of an.nearFeet){
    const B=other.beforeContact;
    if(!B)continue;
    const i=P[0]-B[0],j=P[2]-B[2],sep=len2(i,j);
    if(sep<.2||sep>1.51)continue;
    const nx=i/sep,nz=j/sep;
    const r=.105*(k+other.k);
    for(let f=48;f<=60;f+=12){
      const u=x-B[f],v=z-B[f+2];
      if(u*u+v*v>.62*.62 || B[f+1]>.345*other.k)continue;
      const ox=B[f+3]-B[f],oz=B[f+5]-B[f+2];
      // heel, instep, toe cap. Include the sole past the toe joint.
      for(let a=-1;a<=1;a++)for(let m=-1;m<=1;m++){
        const wx=u+(.11*a-.051)*sx-(.6+.99*m)*ox;
        const wz=v+(.11*a-.051)*sz-(.6+.99*m)*oz;
        const gap=wx*wx+wz*wz;
        if(gap>=r*r)continue;
        const forward=wx*nx+wz*nz;
        const amount=Math.sqrt(r*r-gap+forward*forward)-forward;
        if(amount<=largest)continue;
        largest=amount;
        const move=Math.min(.238*k,amount);
        dx=nx*move;dz=nz*move;
      }
    }
  }
  out[0]=x+dx;out[1]=z+dz;
}

// As a raised call turns into a screen the palm comes down in front of
// the near shoulder. Blending the two local rotations along the shortest
// quaternion arc alone can take the arm behind the shoulder blades.
export function lowerCall(a){
  const {an,body:{P,D}}=a,signal=an.ov;
  if(signal?.name!=='sgF' || !signal.out || !an.goal?.screenFlow || a.bl.on || an.act)return;
  const h=signal.mir?0:1,r=a.reach[h];
  if(r && r.cover==null && !a.offerArm)return;
  const sign=h?-1:1,j=h?33:21,u=1-signal.w,angle=.06+2.27*u;
  const w=smooth(.01,.28,u)*smooth(1,.73,u);
  if(w<.0005)return;
  const len=(a.aA+a.aB)*(.82-.11*u);
  qrot(q,0,D,12,sign*(.035+.092*Math.sin(Math.PI*u))*a.k,len*Math.cos(angle),len*Math.sin(angle));
  const x=P[j]+q[0],y=P[j+1]+q[1],z=P[j+2]+q[2];
  qrot(q,0,D,12,sign*.29,-Math.sin(angle),-Math.cos(angle));
  a.pole=q;
  a.armIK(h,x,y,z,w,1);
  a.pole=null;
}

// Keep two levels during the tuck. A narrow overlap of the palms is
// normal from the front, but an index finger must not cut through the
// other hand as it closes. Lift the outside arm around its shoulder,
// so both the elbow bend and the wrist angle are unchanged.
const coverHands=new Float64Array(6);
export function separateCover(a,h){
  const {k,body:{P},an}=a, j=h?33:21;
  a.palm(h,coverHands);a.palm(1-h,coverHands,3);
  const x=coverHands[0]-coverHands[3],y=coverHands[1]-coverHands[4],z=coverHands[2]-coverHands[5];
  if(x*x+y*y+z*z>.088*k*k)return false;
  const c=Math.cos(an.root.yaw),s=Math.sin(an.root.yaw);
  const side=Math.abs(x*c-z*s)/k,front=(x*s+z*c)/k;
  const along=.75*front+.66144*y/k;
  if(side>=.27 || along>=.135 || along<=-.035)return false;
  const load=smooth(.27,.15,side)*smooth(-.035,.016,along);
  if(!load)return false;
  const X=coverHands[0]-P[j],Y=coverHands[1]-P[j+1],Z=coverHands[2]-P[j+2];
  const u=.75*c*Y-.66144*Z,v=.75*(s*Z-c*X),w=.66144*X-.75*s*Y;
  const len=len3(u,v,w);
  if(len<.04*k)return false;
  const amount=Math.min(.126,load*(.135-along)*k/len);
  if(amount<.0005)return false;
  a.turnArm(h,u*amount/len,v*amount/len,w*amount/len);
  return true;
}
