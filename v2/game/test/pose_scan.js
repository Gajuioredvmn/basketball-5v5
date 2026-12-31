// Test-only. Read the skinning skeleton after all constraints. Use
// the player's anatomical frame, not the camera or the global axes.
import {armRoll,elbowPlane,guardHand} from '../src/joint-limits.js';
import {B,clamp,qrot,qinvmul,qlog,len3} from '../src/skel.js';
const T=new Float64Array(20),rad=180/Math.PI;
const asin=x=>Math.asin(clamp(x,-1,1))*rad;
const acos=x=>Math.acos(clamp(x,-1,1))*rad;
const round=x=>Math.round(x*10)/10;
const q=new Float64Array(8);
const active=new WeakMap();
const defs=Object.create(null),sides=Object.create(null),models={},actions={},roles={};
let frame=0,n=0,defenders=0,braces=0;
function joint(D,i,j){
  qinvmul(T,0,D,4*i,D,4*j);
  qrot(T,4,T,0,0,0,1);qrot(T,7,T,0,0,1,0);
  return [Math.atan2(T[4],T[6])*rad,Math.atan2(T[9],T[8])*rad,Math.atan2(T[7],T[8])*rad];
}
function local(D,j,x,y,z){
  T[0]=-D[j];T[1]=-D[j+1];T[2]=-D[j+2];T[3]=D[j+3];
  qrot(T,4,T,0,x,y,z);
}
function track(p,hz,i,phase){
  const a=p.A,{an,body:b}=a,{P,D}=b;
  let h=-1,role='body';
  const id=p.model||String(p.num);
  if(!P.every(Number.isFinite)||!D.every(Number.isFinite))
    throw Error('non-finite final skeleton '+[id,i,hz,phase]);
  const clip=an.db.clips[an.db.cid[an.f|0]]?.n;
  const state=p.action || an.act?.name || an.ov?.name || a.mode;
  const mark=(k,v,lo,hi)=>{
    if(!Number.isFinite(v))throw Error([k,v,id,h,i,clip,phase].join(' '));
    let t=defs[k];
    if(!t)t=defs[k]={n:0,lo:1e6,hi:-1e6,bad:0,limit:[lo,hi],worst:0,by:{}};
    t.n++;
    if(v<t.lo)t.lo=round(v);
    if(v>t.hi)t.hi=round(v);
    if(v>=lo && v<=hi)return;
    t.bad++;
    const key=phase+'/'+state+'/'+role;
    t.by[key]=(t.by[key]||0)+1;
    const err=Math.max(lo-v,v-hi);
    if(err>t.worst){
      t.worst=round(err);
      t.ex=[hz,i,id,h<0?'':h?'R':'L',phase,state,role,clip,round(v),round(an.f)];
    }
  };
  n++; models[id]=(models[id]||0)+1;actions[state]=(actions[state]||0)+1;
  const nk=joint(D,3,5),sp=joint(D,0,3);
  if(Math.abs(nk[1])<66){mark('neckTurn',nk[0],-82,82);mark('neckSide',nk[2],-48,48)}
  mark('neckTilt',nk[1],-72,68);
  if(Math.abs(sp[1])<66){mark('trunkTurn',sp[0],-58,58);mark('trunkSide',sp[2],-45,45)}
  mark('trunkTilt',sp[1],-42,95);
  const hist=active.get(a)??[];
  for(h=0;h<2;h++){
    const sg=1-h*2,arm=h?B.RArm:B.LArm,j=(arm+2)*4,k=arm*3;
    const guard=guardHand(a,h),r=a.reach[h];
    const tuck=!!r?.tuck;
    role=guard?(tuck?'tuck':'def'):a.bl.on?'ball':a.rim||a.hook?.[h]?'rim':tuck?'tuck2':r?'reach':an.act?'act':an.ov?'ov':'free';
    const name=id+(h?'/R':'/L');sides[name]=(sides[name]||0)+1;roles[role]=(roles[role]||0)+1;
    const x=P[k+3]-P[k],y=P[k+4]-P[k+1],z=P[k+5]-P[k+2],u=P[k+6]-P[k+3],v=P[k+7]-P[k+4],w=P[k+8]-P[k+5];
    const du=len3(x,y,z),df=len3(u,v,w);
    const e=acos((x*u+y*v+z*w)/(du*df));
    // P and D must agree after the last constraint, even on the
    // fractional step between two updates of the 60 Hz arm springs.
    qrot(T,4,D,j-4,sg,0,0);
    mark('forearmAxis',acos((u*T[4]+v*T[5]+w*T[6])/df),0,1);
    local(D,12,x/du,y/du,z/du);
    const back=-asin(T[6]),elev=acos(-T[5]);
    mark('elbow',e,0,151.1);
    if(elev<107)mark('shoulderBack',back,-90,60);
    mark('shoulderAcross',-asin(T[4]*sg),-90,56);
    local(D,j,u/df,v/df,w/df);
    const bend=Math.atan2(T[5],T[4]*sg)*rad,side=asin(T[6]);
    mark('wrist',bend,-58,51);mark('deviation',side,-23,23);
    const measured=elbowPlane(b,h,q);
    const valid=measured && q[4]<.3 && e>24;
    const plane=q[3]*rad;
    if(valid)mark('pole',plane,-100,96);
    const hist0=hist[h],cont=hist0 && hist0.i===i-1 && !a.fr_;
    const roll=armRoll(b,h,cont?hist0.Q:null,q);
    const rotation=q[3]*rad;
    if(e>32 && e<140 && roll)mark('pron',rotation,-95,95);
    if(state==='tri' && a.bl.on && !an.act && !a.receiveT && a.bl.m==='hold'){
      if(roll && e>32 && e<140)mark('tripleRoll',rotation,-95,95);
      if(!h){
        const d0=a.handContact(0,[],null,a.bl),d1=a.handContact(1,[],null,a.bl);
        mark('triplePads',1000*(Math.min(d0,d1)-.12),-18,12);
      }
    }
    const palm=a.palm(h,[]);
    const palmAngle=acos((u*(palm[0]-P[k+6])+v*(palm[1]-P[k+7])+w*(palm[2]-P[k+8]))/(df*len3(palm[0]-P[k+6],palm[1]-P[k+7],palm[2]-P[k+8])));
    const ticks=guard && cont ? hist0.ticks+1 : +!!guard;
    if(guard){
      defenders++;braces+=+!!tuck;
      if(valid)mark('guardPole',plane,-95,80);
      if(roll && e>32)mark('guardPron',rotation,-95,95);
      mark('guardElbow',e,0,131);
      // This measures the line to the pad centre, which includes a
      // palm offset. Thirty degrees is a low-guard pose target, not
      // the anatomical limit for a flexed wrist in a follow-through.
      mark('guardPalm',palmAngle,0,30);
      if(ticks>1+.08*hz)mark('settledPalm',palmAngle,0,30);
    }else if(role==='free')mark('freePalm',palmAngle,0,40);
    const Q=hist0?.Q||new Float64Array(8);
    if(cont){
      const prev=h*4;
      const dot=D[j]*Q[prev]+D[j+1]*Q[prev+1]+D[j+2]*Q[prev+2]+D[j+3]*Q[prev+3];
      const speed=2*acos(Math.abs(dot))*hz/rad;
      const palmSpeed=len3(palm[0]-hist0.palm[0],palm[1]-hist0.palm[1],palm[2]-hist0.palm[2])*hz;
      mark('palmSpeed',palmSpeed,0,13);
      mark('palmRate',speed,0,36);
      if(roll && guard && hist0.guard){
        mark('guardRoll',q[5]*hz,-12,12);
        mark('guardSpeed',palmSpeed,0,9);
        mark('guardRate',speed,0,22);
        mark('defensiveStep',speed*rad/hz,0,Math.min(45,30*rad/hz));
      }
    }
    for(let t=0;t<4;t++)Q[h*4+t]=D[j+t];
    hist[h]={i,Q,palm,guard,ticks};
    const fingers=b.fp[h];
    for(let f=4;f<=7;f++){
      mark('finger',fingers[f]*rad,-33,95);
      mark('tip',fingers[f+4]*rad,-15,110);
    }
    mark('thumb',fingers[3]*rad,-20,90);
    const hip=h?18:14,o=hip*3,a0=P[o+3]-P[o],a1=P[o+4]-P[o+1],a2=P[o+5]-P[o+2],b0=P[o+6]-P[o+3],b1=P[o+7]-P[o+4],b2=P[o+8]-P[o+5];
    const dl=len3(a0,a1,a2),dc=len3(b0,b1,b2);
    local(D,0,a0/dl,a1/dl,a2/dl);
    mark('hipSide',asin(sg*T[4]),-38,62);
    if(T[5]<-.2)mark('hipBack',-asin(T[6]),-90,48);
    local(D,hip*4,b0/dc,b1/dc,b2/dc);
    const knee=acos((a0*b0+a1*b1+a2*b2)/(dl*dc));
    mark('knee',knee,0,150);
    if(knee>7)mark('kneeReverse',asin(T[6]),-90,7);
    if(knee>18)mark('kneeSide',asin(T[4]),-18,18);
    // Diagnostic yaw-pitch-roll and the rotation vector that drives
    // the actual joint envelope use different axes in a bent pose.
    for(let part=1;part<=2;part++){
      const name=part===1?'shoe':'toe';
      qinvmul(T,0,D,4*(hip+part),D,4*(hip+part+1));qlog(T,4,T,0);
      mark(name+'Pitch',T[4]*rad,part===1?-39.5:-38.5,part===1?55.5:17.5);
      mark(name+'Yaw',T[5]*rad,part===1?-30.5:-6.5,part===1?30.5:6.5);
      mark(name+'Side',T[6]*rad,part===1?-24.5:-7.5,part===1?24.5:7.5);
    }
    const ankle=joint(D,hip+1,hip+2);
    mark('ankleRoll',ankle[2],-38,38);mark('ankleTwist',ankle[0],-42,42);mark('ankleTilt',ankle[1],-45,68);
  }
  active.set(a,hist);
}
globalThis.poseStep=(g,hz)=>{
  frame++;
  for(const p of g.players)if(p.A&&!p.hidden)track(p,hz,frame,g.S.phase);
};
globalThis.poseReport=()=>({n,frame,models,sides,roles,actions,braces,defenders,defs});
