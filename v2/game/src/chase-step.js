import {smooth,clamp,lerp,wrap,qaxis,qmul,qnlerp,qrot} from './skel.js';
const tmp=new Float64Array(18);
function plan(an,x,P){
  // At the button press either foot might still be travelling behind
  // the hips. Let the advancing foot take the last step.
  const {k,feet}=an, g=x.hand?1:-1;
  const score=h=>{
    const b=48+12*h,track=feet[h].track;
    const ahead=(P[b]-P[0])*x.ux+(P[b+2]-P[2])*x.uz;
    const approach=track?track[3]*x.ux+track[5]*x.uz:0;
    return ahead+clamp(approach*1.5,-.15,.26);
  };
  x.foot=score(0)+.16*g*k>=score(1)?0:1;
}
// Choose the short turn in world space before compensating the
// remaining yaw of the recorded block. A mirrored arm can bring a
// 122 degree turn in the opposite direction. Wrapping the difference
// a second time would turn a 66 degree pivot into a 294 degree spin.
export function chaseYaw(start,now,target,clipLeft){
  return wrap(target-start)-wrap(now-start)-clipLeft;
}

// Passing the shooter calls for a turning stop. The running velocity
// still carries the body forward, but the stopping foot lands obliquely
// and the free leg turns with the pelvis. Never point a raised knee
// along the old sprint when the hips already face across that line.
function brakeHeading(x,plant,P) {
  const t=plant?.67:.90;
  const u=lerp(x.ux,x.fx,t),v=lerp(x.uz,x.fz,t),d=Math.hypot(u,v)||1;
  // On an overrun the legs can already be backpedalling while
  // velocity still points past the shooter. Steer the foot and knee
  // in the forward sector of the *current* pelvis, preserving a
  // little obliquity for the last plant. Never aim through the thigh.
  const a=P[42]-P[54],b=P[44]-P[56],span=Math.hypot(a,b);
  let ex=u/d,ez=v/d;
  if(span>.04){
    const side=(ex*a+ez*b)/span,front=(ez*a-ex*b)/span;
    const w=smooth(.79,.25,front);
    if(w>0){
      const bias=side*(plant?.34:.43),scale=1/(span*Math.sqrt(1+bias*bias));
      ex=lerp(ex,(a*bias-b)*scale,w);
      ez=lerp(ez,(b*bias+a)*scale,w);
      const m=1/(Math.hypot(ex,ez)||1);
      ex*=m;ez*=m;
    }
  }
  tmp[16]=ex;tmp[17]=ez;
}
// World-space targets for the last step of a running block. Keep the
// toe fixed through compression; the heel rolls off before the shoe
// leaves the floor. Only pose targets move, never the court trajectory.
export function loadStep(an,goals){
  const {b,act,f,k}=an,{P,D,c}=b,{chase:x,ev}=act;
  const phase=f-ev.off;
  x.plantWeight=0;
  if(phase>=10){
    if(phase<15 && x.foot!=null)
      settleKnee(an,goals,1-x.foot,1-smooth(9,15,phase));
    return;
  }
  if(x.foot===undefined)plan(an,x,P);
  const h=x.foot,sg=h?-1:1,i=42+12*h,t=goals[h];
  const down=Math.min(3.45,x.load*.46);
  const load=smooth(-x.load,-down,phase);
  const release=smooth(.1,10,phase);
  const v=x.plantWeight=load*(1-release);
  const roll=smooth(-2.45,.42,phase);
  if(phase<-down || !x.planted){
    const time=Math.min(-phase,down+.74)/(30*act.spd);
    const side=.028*sg*k;
    x.markX=P[i]+time*(.62*an.vx+.38*x.x)-.092*k*x.ux+side*x.uz;
    x.markZ=P[i+2]+time*(.62*an.vz+.38*x.z)-.092*k*x.uz-side*x.ux;
    x.planted=true;
  }
  const d=Math.max(0,phase)/(30*act.spd);
  if(x.braking)brakeHeading(x,true,P);
  const yaw=(x.braking?Math.atan2(tmp[16],tmp[17]):Math.atan2(x.ux,x.uz))+sg*.062;
  const pitch=-.027+.70*roll;
  const j=(16+4*h)*4;
  qaxis(tmp,0,0,1,0,yaw);qaxis(tmp,4,1,0,0,pitch);qmul(tmp,8,tmp,0,tmp,4);
  qnlerp(D,j,D,j,tmp,8,v);
  qaxis(tmp,4,1,0,0,.12*pitch);qmul(tmp,8,tmp,0,tmp,4);
  qnlerp(D,j+4,D,j+4,tmp,8,v);
  qrot(tmp,0,D,j,c.off[i+9],c.off[i+10],c.off[i+11]);
  const ax=x.markX-tmp[0]+x.x*d*.78,az=x.markZ-tmp[2]+x.z*d*.78;
  const floor=Math.max(c.ankleY,c.toeY-tmp[1]);
  const y=floor+.018*k*roll;
  const loadY=.751+.228*smooth(-3.1,.74,phase);
  const high=smooth(-x.load,-down+.6,phase);
  if(phase<=0){
    const lower=Math.max(0,P[i+1]-k*loadY);
    x.compression=lower;
  }
  const drop=high*(1-smooth(0,7,phase))*(x.compression||0);
  if(drop>0){
    b.root[1]-=drop;
    for(let n=1;n<P.length;n+=3)P[n]-=drop;
  }
  t[0]=lerp(t[0],ax,v);t[1]=lerp(t[1],y,v);t[2]=lerp(t[2],az,v);
  // The recovery thigh should not fold into the abdomen. Carry the
  // forward knee with the opposite arm, leaving room for the calf.
  const q=goals[1-h],p=96-i;
  const u=smooth(-x.load,-Math.min(4,x.load*.55),phase)*(1-smooth(2,10,phase));
  const w=smooth(-4,3,phase),front=lerp(-.37,.058,w)*k;
  const out=-sg*.073*k;
  const y0=P[p+1]-(.58-.31*w)*k;
  if(x.braking)brakeHeading(x,false,P);
  const ux=x.braking?tmp[16]:x.ux,uz=x.braking?tmp[17]:x.uz;
  q[0]=lerp(q[0],P[p]+front*ux+out*uz,u*.78);
  q[1]=lerp(q[1],Math.max(.248*k,y0),u*.83);
  q[2]=lerp(q[2],P[p+2]+front*uz-out*ux,u*.78);
  settleKnee(an,goals,1-h,load*(1-smooth(9,15,phase)));
}
// The recovery shoe may trail the pelvis in one stride and lead
// it in the next. Linear blending can pull the ankle through the
// hip, folding the thigh into the abdomen. Keep a soft vertical
// separation throughout that changeover, including the return to
// the recorded clip. Leave the planted shoe and hip path alone.
function settleKnee(an,goals,h,weight){
  if(weight<=0)return;
  const {P,c}=an.b,i=42+12*h,q=goals[h];
  const span=h?an.rightA+an.rightB:an.lenA+an.lenB;
  const down=P[i+1]-q[1];
  if(!(down<.61*span))return;
  const reach=span*(.459+.151*Math.exp((down/span-.61)/.151));
  const floor=c.ankleY+.012*an.k;
  q[1]=lerp(q[1],Math.max(floor,P[i+1]-reach),weight);
}
// The base clip can be mirrored against the runner's lead leg.
// Blend its bend plane towards the line of travel before toe-off.
export function aimKnee(an,h,dx,dy,dz,pole){
  const {chase:x,ev}=an.act,f=an.f-ev.off;
  const w=smooth(-x.load,-Math.min(3.9,x.load*.55),f)*(1-smooth(.12,8.2,f));
  if(w<=0)return;
  const spread=(h?-1:1)*(h===x.foot ? .115 : .198);
  if(x.braking)brakeHeading(x,h===x.foot,an.b.P);
  const ux=x.braking?tmp[16]:x.ux,uz=x.braking?tmp[17]:x.uz;
  const tx=ux+spread*uz,tz=uz-spread*ux;
  const t=tx*dx+tz*dz;
  const ax=tx-t*dx,ay=-t*dy,az=tz-t*dz;
  const L=Math.sqrt(ax*ax+ay*ay+az*az);
  if(L<.04)return;
  const amt=w*smooth(.10,.33,L);
  const p=lerp(pole[0],ax/L,amt),q=lerp(pole[1],ay/L,amt),r=lerp(pole[2],az/L,amt);
  const m=1/(Math.sqrt(p*p+q*q+r*r)||1);
  pole[0]=m*p;pole[1]=m*q;pole[2]=m*r;
}
