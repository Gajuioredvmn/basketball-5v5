// 看得出來的身體對抗：卡位、被卡住的人頂背／游泳式繞過、被撞到踉蹌、背框往後撞。
// 腳步還是動作匹配踩出來的，這裡負責骨盆、脊椎和雙手，讓轉播鏡頭的距離也認得出在做什麼。
import {B,clamp,smooth,damp,lerp,qexp,qmul,qaxis,qnlerp,len2,wrap} from './skel.js';

const q=new Float32Array(12);
const arm=()=>({n:[0,0,0],pole:[0,-1,0],hl:.045,o:.6,w:0});
const make=()=>({kind:null,w:0,side:1,sideT:1,t:0,k:0,fx:0,fz:0,slam:0,lift:0,hands:[arm(),arm()]});
export const REEL=.74, SWIM=.62;

// 每個人對抗的習慣：蹲多低、手張多開舉多高、多往後靠、被撞時甩得多大、頂人的節奏。
// 依角色打底（長人坐得深、手張得開；後衛用前臂、比較直），再加上自己的差異，同一個人每次都一樣
const habit=p=>p._habit ??= (()=>{
  const r=q=>{const v=Math.sin(p.uid*12.9898+q*78.233)*43758.5453;return v-Math.floor(v)-.5};
  const big=clamp(((p.role??2)-1)/3);
  return {low:.028*(big-.5)*-1+.05*r(1),wide:.05*(big-.5)+.09*r(2),high:.20*r(3),lean:.05*(big-.5)+.11*r(4),twist:.22*r(5),
    flail:1+.55*r(6),beat:4.2+3*(r(7)+.5),swing:r(8)>.18?1:0,press:.10*r(9)};
})();
export const bodyHabit=habit;
// 每一格先決定每個人現在在做哪一種對抗。kind 換掉時先把舊的收掉，再換成新的
export function setDuel(p,kind,dt,o){
  const an=p.A.an; let d=an.duel;
  if(!kind && !d)return null;
  if(an.act && !an.act.post || an.pin || an.fall || an.air || p.A.bl.on && kind!=='post')kind=null;
  if(!d){ if(!kind)return null; d=an.duel=make(); d.kind=kind; d.st=habit(p); }
  const same=d.kind===kind;
  if(!same && kind){ if(d.w<.12 || kind==='reel' || kind==='swim'){ if(kind!==d.kind){d.kind=kind;d.t=0;} } }
  const on=d.kind===kind && kind;
  d.w=lerp(on?1:0,d.w,damp(on ? kind==='reel'?.018:.055 : .085,dt));
  d.t+=dt;
  if(o && on)Object.assign(d,o);
  d.side=lerp(d.sideT,d.side,damp(.09,dt));
  if(!kind && d.w<.01)an.duel=null;
  return an.duel;
}

// 踉蹌的時間曲線：先被撞得往後甩，再往前彎回來找平衡
export const reelBack=t=>smooth(0,.10,t)*(1-smooth(.17,.42,t));
export const reelCatch=t=>smooth(.26,.43,t)*(1-smooth(.50,REEL,t));

// 骨盆與脊椎。turn：骨盆前傾，bend：脊椎各節
function tilt(an,w,pitch,yaw,roll,drop,back,slide,s1,s2,s3,twist=0,lean=0){
  const {b,k,root:r}=an,L=b.L,sn=Math.sin(r.yaw),cs=Math.cos(r.yaw);
  qexp(q,0,pitch*w,yaw*w,roll*w);qmul(q,4,L,0,q,0);
  L[0]=q[4];L[1]=q[5];L[2]=q[6];L[3]=q[7];
  [s1,s2,s3].forEach((v,i)=>{
    qexp(q,0,v*w,twist*w/3,lean*w/3);qmul(q,4,L,4*(i+1),q,0);
    for(let j=0;j<4;j++)L[4*(i+1)+j]=q[4+j];
  });
  b.root[0]+=w*k*(-back*sn+slide*cs);
  b.root[2]+=w*k*(-back*cs-slide*sn);
  b.root[1]+=w*k*drop;
}
// 守持球人的架式：兩腳比肩寬、屁股坐低、胸口抬著。真人防守兩腳距離大約是身高的四成，橫移時腳也不會併在一起；
// 動作片段裡的人站得太窄太直，這裡把骨盆放低，腳由 guardStep 往外放
export function guardBase(an,dt){
  const free=!(an.act || an.pin || an.fall || an.landing || an.pvOn || an.screenStance) && an.lift<.01;
  const go=free ? an.goal.guard||0 : 0,v=an.guardW||0;
  an.guardW=lerp(go,v,damp(go>v ? .10 : free ? .09 : .045,dt));
  if(an.guardW<.004){an.guardW=0;return;}
  const {b,k}=an,w=an.guardW,h=an.goal.guardHabit;
  const y=b.root[1]/k,sit=Math.min(0,.775+(h?h.low*.6:0)-y);
  tilt(an,w,.07+(h?h.lean*.2:0),0,0,Math.max(-.13,sit),.03,0,-.01,-.02,-.02);
}
// 兩腳各往外放一點。加的是固定距離，踩住的腳不會因此被拖動
export function guardStep(an,h,x,z,out){
  const {b,k}=an,r=an.root,cs=Math.cos(r.yaw),sn=Math.sin(r.yaw),g=h?-1:1;
  const lat=g*(cs*(x-b.P[0])-sn*(z-b.P[2]))/k,wide=.088+(an.goal.guardHabit?an.goal.guardHabit.wide*.25:0);
  // 滑步收腳時兩腳也留著大約一個肩寬，不會併在一起
  const low=.155-(lat+wide),more=low<-.05 ? 0 : low>.05 ? low : (low+.05)*(low+.05)/.2;
  const o=g*an.guardW*k*(wide+more*.85);
  out[0]=x+cs*o;out[1]=z-sn*o;
}
export function duelBase(an,dt){
  const d=an.duel;if(!d || d.w<.01 || an.pin || an.fall || an.air)return;
  const {b,k,root:r}=an,w=smooth(0,1,d.w),s=d.side,h=d.st;
  if(d.kind==='box'){
    // 屁股坐低往後頂，胸口抬著、背往人身上靠；隔一下就用力往後坐一次
    const y=b.root[1]/k,sit=Math.min(0,.765+h.low-y),push=d.slam;
    tilt(an,w,.30+.10*push,0,-.05*s,sit-.025*push,.085+.05*push,0,-.03-h.lean*.3,-.10-h.lean*.4-.05*push,-.12-h.lean*.4-.05*push,.16*s+h.twist,.07*s);
  }else if(d.kind==='seal'){
    // 被擋在後面：低頭彎腰、整個人往前壓，腿在後面蹬
    const y=b.root[1]/k,sit=Math.min(0,.885-y),push=d.slam;
    tilt(an,w,.06+.05*push,0,0,sit,-.10-.05*push,0,.07+h.press*.4+.05*push,.09+h.press*.5+.04*push,.05,-.20*s,.06*s);
  }else if(d.kind==='swim'){
    // 側身從旁邊擠過去，過去的那一側肩膀先鑽
    const u=clamp(d.t/SWIM),m=Math.sin(Math.PI*smooth(0,1,u));
    tilt(an,w*m,.10,-.22*s,-.06*s,-.045,0,.05*s,.07,.08,.03,-.62*s,-.24*s);
  }else if(d.kind==='reel'){
    const sn=Math.sin(r.yaw),cs=Math.cos(r.yaw),F=d.fx*sn+d.fz*cs,l=(d.fx*cs-d.fz*sn)*.62,f=F>0 ? F*.36 : F;   // 本來就蹲低前傾，往前、往旁邊只晃一點，不會整個人趴下去
    const a=reelBack(d.t),c=reelCatch(d.t),g=d.k*h.flail;
    const p=(a*.52-c*.11)*g,ro=(a*.40-c*.12)*g;
    // f<0 是往背後倒：上身後仰，骨盆被推著先走
    tilt(an,w,p*.34*f,0,-ro*.3*l,Math.max(-(.03*a+.055*c)*g,Math.min(.06,.80-b.root[1]/k)*Math.max(a,c)),-.07*a*g*f,.06*a*g*l,p*.5*f,p*.62*f,p*.5*f,(a*.42-c*.2)*g*(l||.4)*1.1,-ro*l*1.5);
  }else if(d.kind==='post'){
    // 先沉肩往前收，再整個背往後撞
    const load=d.lift,hit=d.slam;
    tilt(an,w,.05*load-.24*hit,0,0,-.07*load-.035*hit,-.045*load+.15*hit,0,.05*load-.06*hit,.06*load-.12*hit,.04*load-.15*hit,(.30*hit-.12*load)*s*(1+h.twist*2),-.10*hit*s);
  }
  for(let i=0;i<4;i++)if(!isFinite(b.L[i]))throw Error('duel');
}

// 雙手。回傳 [左,右] 目標；prep 是看球準備搶籃板的雙手，球掉下來時慢慢交給它
export function duelHands(p,man,prep,rise){
  const A=p.A,an=A.an,d=an.duel;if(!d || d.w<.03)return prep;
  const k=A.k,P=A.body.P,yaw=an.root.yaw,c=Math.cos(yaw),s=Math.sin(yaw),out=d.hands;
  const set=(h,x,y,z,px,py,pz,nx,ny,nz,w,hl)=>{   // 都是以肩膀為原點、身體朝向為前方
    const T=out[h],g=h?-1:1,i=3*(h?B.RArm:B.LArm),e=h?1:0;
    let dx=(x*g*c+z*s)*k,dy=y*k,dz=(-x*g*s+z*c)*k,u=1;
    const o=prep?.[h];
    if(o && o.anchor!=null && rise>0){u=1-rise;dx=lerp(o.dx,dx,u);dy=lerp(o.dy,dy,u);dz=lerp(o.dz,dz,u);}
    T.anchor=i;T.dx=dx;T.dy=dy;T.dz=dz;T.x=P[i]+dx;T.y=P[i+1]+dy;T.z=P[i+2]+dz;
    T.pole[0]=px*g*c+pz*s;T.pole[1]=py;T.pole[2]=-px*g*s+pz*c;
    T.n[0]=nx*g*c+nz*s;T.n[1]=ny;T.n[2]=-nx*g*s+nz*c;
    if(u<1){for(let j=0;j<3;j++)T.n[j]=lerp(o.n[j],T.n[j],u);T.pole[1]=lerp(-1,T.pole[1],u);}
    T.cup=undefined;T.w=w*smooth(.02,.7,d.w);T.hl=hl;
  };
  const S=d.side;
  if(d.kind==='box'){
    for(let h=0;h<2;h++){
      const g=h?-1:1,near=smooth(-.25,.75,g*S);   // 人靠在哪一邊，那隻手肘就往後撐住他
      const q=d.st,beat=.02*Math.sin(an.t*q.beat+h*2)+.035*d.slam+(q.swing && h===(S>0?1:0) ? .07 : 0);   // 有的人外側那隻手習慣舉高等球
      set(h,.335+.06*near+q.wide,.155+q.high-.13*near+beat,.15-.07*near,.95,.02-.10*near,-.35,.15,.18,.95,.97,.05);
    }
  }else if(d.kind==='seal'){
    const up=S>0?0:1;   // 一隻手舉著等球，另一隻手前臂頂在他背上
    for(let h=0;h<2;h++){
      if(h===up)set(h,.16+d.st.wide*.6,.34+d.st.high*.5+.03*Math.sin(an.t*d.st.beat),.25,.75,-.35,.2,-.1,.25,.95,.95,.055);
      else{
        const T=out[h],g=h?-1:1,i=3*(h?B.RArm:B.LArm);
        set(h,-.02,-.20,.34,.8,-.55,.1,-.05,.1,1,.95,.04);
        if(man){ // 手掌真的貼在他的背上
          const M=man.A.body.P,j=3*B.Chest,dx=p.pos.x-man.pos.x,dz=p.pos.z-man.pos.z,l=len2(dx,dz)||1,mk=man.A.k;
          const x=M[j]+dx/l*.03*mk+c*g*.235*k,z=M[j+2]+dz/l*.03*mk-s*g*.235*k,y=M[j+1]-.10*mk;   // 手扶在他的腰側，不夾在兩人中間
          const rx=x-P[i],ry=y-P[i+1],rz=z-P[i+2];
          if(len2(rx,rz)<.52*k){T.dx=rx;T.dy=ry;T.dz=rz;T.x=x;T.y=y;T.z=z;T.n[0]=-c*g*.9-dx/l*.3;T.n[1]=.1;T.n[2]=s*g*.9-dz/l*.3;}
        }
      }
    }
  }else if(d.kind==='swim'){
    // 過去那一側的手從上面划過去再往下撥開，另一隻手按住他的腰
    const u=clamp(d.t/SWIM),over=S>0?1:0,a=-1.35+2.9*smooth(.06,.74,u),e=smooth(0,.12,u)*(1-smooth(.82,1,u));
    for(let h=0;h<2;h++){
      if(h===over)set(h,.10-.20*smooth(.25,.7,u),.47*Math.cos(a*.62+.1),.10+.40*Math.sin(Math.max(0,a+1.35)*.62),.55,.25-.9*smooth(.5,.9,u),-.2,-.2,-.3,.9,e*.96,.03);
      else set(h,.06,-.26,.33,.7,-.6,-.2,-.1,-.1,1,e*.85,.045);
    }
  }else if(d.kind==='reel'){
    const a=smooth(0,.06,d.t)*(1-smooth(.12,.26,d.t)),o=smooth(.10,.24,d.t)*(1-smooth(.48,REEL,d.t)),e=Math.max(a,o)*Math.min(1,.35+.8*d.k);
    for(let h=0;h<2;h++){
      const g=h?-1:1,hi=g*S>0?1:0,m=o/(a+o+1e-4);
      set(h,lerp(.14,.43,m),lerp(-.04,.06+.17*hi-.10*(1-hi),m),lerp(.40,.10+.08*(1-hi),m),.6+.3*m,-.55+.3*m,-.3,.1,-.5,.8,e*.95,.035);
    }
  }else return prep;
  return out;
}
