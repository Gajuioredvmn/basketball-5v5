// The court and the bench have different bind poses. Solve a signal in
// the frame of the actual shoulders, including a coach leaning into play.
import {smooth,lerp,clamp,qrot,qnlerp,len2,len3} from './skel.js';
import {pushOut,limitWrist} from './shape.js';

const hand=new Float64Array(8),pole=new Float64Array(3),p=new Float64Array(3);
const suit=[0,1,2,3,4,5,6,7,10,11];
const offSleeve=[[16,17],[14,15]],head=[4,5];
const clap={
  cClap:[2.35,.12,-.153],gClap:[2.75,.128,-.093],
  gClap2:[2.1,.165,-.047],gMadClap:[3.04,.175,.021]
};

export function benchPose(a){
  const {an,body}=a,{P}=body,act=an.act,n=act?.name;
  const q=a.benchPose??={};
  const x=P[21]-P[33],z=P[23]-P[35],l=Math.hypot(x,z)||1;
  const c=q.c=x/l,s=q.s=-z/l;
  const k=a.k,t=act?(an.f-act.c.s)/30:0;
  const cue=clap[n],head=n==='cHead' || n==='gHead';
  const rest=n==='cArms';
  const hip=n==='iHipB' || n==='cHips' || n==='hHips' || n==='iHips';
  const w=act && (cue || head || rest || hip) ?
    smooth(0,.32,t)*smooth(0,.27,(act.to-an.f)/30) : 0;
  q.clap=cue?w:0;q.hip=hip?w:0;q.rest=rest?w:0;
  if(!w)return;
  const phase=cue?Math.max(0,t-.25)*cue[0]*Math.PI*2:0;
  // Accelerate towards contact, spend a moment on the pads and
  // recoil. Keep the hands moving at different heights and tempos.
  const beat=(1+Math.cos(phase))*.5;
  const open=smooth(.035,1,beat);
  q.open=open;
  const sway=.037*Math.sin(t*4.1+.72*a.coach.id);
  const ox=(P[21]+P[33])*.5,oy=(P[22]+P[34])*.5,oz=(P[23]+P[35])*.5;
  const old=a.pole,pw=a.poleW;
  for(let h=0;h<2;h++){
    const g=h?-1:1,i=h?39:27;
    let side,up,depth,elbow,down=-1,back=-.22;
    if(cue){
      side=g*(.036+cue[1]*open)+sway;
      up=cue[2]+.022*Math.sin(phase+.44)+.016*g+.021*Math.sin(t*4.1);
      depth=.324-.028*open+.017*g;
      elbow=-.091*g;
    }else if(hip){
      // Let the heel of the hand bear on the waist. Thumbs point
      // back and the spread fingers lie along the front of the hip.
      const tilt=n==='iHipB'?-.023:n==='cHips'?.018:0;
      side=.247*g+.05*sway;up=.133+tilt+.004*g;depth=-.018+.12*sway;
      elbow=.99*g;down=-.13;back=-1.23;
    }else if(head){
      // Fingers at either temple, elbows out. The far hand must
      // not cross the brow on a turn towards the referee.
      side=.197*g;up=.219+.018*g;depth=.128;
      elbow=.93*g;down=-.45;back=.36;
    }else{
      // One forearm supports the other, the upper hand considers
      // the play. Leave a separate lane for the lower cuff.
      const low=(a.coach.id&1)===h;
      side=low?-.047*g:.127*g;up=low?-.253:.016;depth=low?.23:.178;
      elbow=.43*g;
    }
    const tx=(hip?P[0]:ox)+k*(c*side+s*depth),ty=(hip?P[1]:oy)+k*up;
    const tz=(hip?P[2]:oz)+k*(c*depth-s*side);
    pole[0]=c*elbow+s*back;pole[1]=down;pole[2]=c*back-s*elbow;
    a.pole=pole;a.poleW=w;
    a.armIK(h,lerp(P[i],tx,w),lerp(P[i+1],ty,w),lerp(P[i+2],tz,w),1,w);
  }
  a.pole=old;a.poleW=pw;
}
export function signalWrist(a,h,basis){
  const {D,P}=a.body,{c,s,clap:w}=a.benchPose;
  const j=h?52:36,i=h?39:27;
  if(w>0){
    // Let the fingers carry on up the line of the elbow. Turn the
    // palm towards its partner around that line, not at the wrist.
    const g=h?-1:1,dy=P[i+1]-P[i-2],f=(P[i]-P[i-3])*s+(P[i+2]-P[i-1])*c;
    const pitch=clamp(Math.atan2(dy,f)+.06,.21,1.35);
    const along=Math.cos(pitch);
    basis(hand,0,g,along*s,Math.sin(pitch),along*c,g*c,0,-g*s);
    qnlerp(D,j,D,j,hand,0,w);
  }else if(a.benchPose.hip>0){
    const g=h?-1:1,along=Math.sqrt(1-.24**2-.66**2);
    basis(hand,0,g,along*s-.24*g*c,-.66,along*c+.24*g*s,g*c,0,-g*s);
    qnlerp(D,j,D,j,hand,0,a.benchPose.hip);
  }
  limitWrist(D,h,.147+.19*w,.119+.14*w,.095+.06*w);
}

// Keep fingers out of the wool at the hip or at rest. Since the
// palm can lag the turn of the torso, probe after wrist limits too.
export function signalSpace(a){
  const {D,P}=a.body,{c,s,clap:w}=a.benchPose;
  const k=a.k;
  for(let h=0;h<2;h++){
    const j=h?52:36,i=h?39:27,g=h?-1:1;
    let dx=0,dy=0,dz=0;
    for(let m=0;m<3;m++){
      qrot(hand,0,D,j,g*(.02+.066*m)*k,-.013*k,0);
      const x=P[i]+hand[0]+dx,y=P[i+1]+hand[1]+dy,z=P[i+2]+hand[2]+dz;
      p[0]=x;p[1]=y;p[2]=z;
      const rad=(m===2?.052:.064)-.009*a.benchPose.hip;
      pushOut(a.S,a.body,p,rad*k,suit,false,2);
      if(y>P[13]-.17*k)pushOut(a.S,a.body,p,(m===2?.069:.08)*k,head,false,2);
      if(Math.abs(x-P[0])+Math.abs(z-P[2])<.72*k)
        pushOut(a.S,a.body,p,(m===2?.053:.057)*k,offSleeve[h],false,2);
      dx+=p[0]-x;dy+=p[1]-y;dz+=p[2]-z;
    }
    const len=len3(dx,dy,dz);
    if(len>.0002){
      const e=Math.min(1,.108*k/len);
      a.armIK(h,P[i]+e*dx,P[i+1]+e*dy,P[i+2]+e*dz,1,0);
      limitWrist(D,h,.147+.19*w,.119+.14*w,.095+.06*w);
    }
  }
}

// Near the midline, separate the *surface* of each finger and cuff.
// Use the moving shoulder axis for a clap. A teaching or pointing
// gesture can also pass over or in front of the opposite arm.
export function meetHands(a){
  const {body}=a,{D,P}=body,{c,s,clap:w}=a.benchPose;
  const k=a.k;
  for(let pass=0;pass<2;pass++){
    let changed=false;
    for(let h=0;h<2;h++){
      const j=h?39:27,g=h?-1:1;
      if(Math.abs(P[j+1]-P[1])>.335*k)continue;
      const pts=a.padPositions(h);
      let depth=0,nx=0,nz=0;
      for(let i=0;i<pts.length;i+=3){
        const y=(pts[i+1]-P[1])/k;
        if(Math.abs(y)>.298)continue;
        const x=pts[i]-P[0],z=pts[i+2]-P[2];
        const side=c*x-s*z,f=s*x+c*z;
        // Test the largest waist radius first. Most of the fingers
        // are clear even on the frame when one knuckle brushes the suit.
        const forward=f*1.24;
        const d2=side*side+forward*forward;
        if(g*side<0 || d2>.236*.236*k*k)continue;
        const l=Math.sqrt(d2);
        const d=k*(.215-.021*smooth(.03,.22,y)+.021*smooth(-.09,-.19,y))-l;
        if(d<=depth)continue;
        const r=1/(len2(side,1.54*f)||1);
        depth=d;nx=(c*side+1.54*s*f)*r;nz=(1.54*c*f-s*side)*r;
      }
      if(depth<.0004)continue;
      const dist=Math.min(.043*k,depth+.002);
      a.armIK(h,P[j]+nx*dist,P[j+1],P[j+2]+nz*dist,1,0);
      limitWrist(D,h,.147+.19*w,.119+.14*w,.095+.06*w);
      changed=true;
    }
    if(!changed)break;
    body.skin();
  }
  // As a pointing or folded arm comes across the body, the
  // fingertips can pass inside a sleeve even with palms well apart.
  // Project them on the actual moving forearm, including the cuff.
  for(let pass=0;pass<2;pass++){
    let changed=false;
    for(let h=0;h<2;h++){
      const i=h?39:27,j=h?24:36;
      const x=P[j+3]-P[j],y=P[j+4]-P[j+1],z=P[j+5]-P[j+2];
      const l2=x*x+y*y+z*z;
      if(l2<.01)continue;
      const u=P[i]-P[j],v=P[i+1]-P[j+1],w0=P[i+2]-P[j+2];
      const r=clamp((u*x+v*y+w0*z)/l2);
      if((u-r*x)**2+(v-r*y)**2+(w0-r*z)**2>.103*k*k)continue;
      const pts=a.padPositions(h);
      let amount=0,nx=0,ny=0,nz=0;
      for(let m=0;m<pts.length;m+=3){
        let dx=pts[m]-P[j],dy=pts[m+1]-P[j+1],dz=pts[m+2]-P[j+2];
        const t=clamp((dx*x+dy*y+dz*z)/l2);
        dx-=x*t;dy-=y*t;dz-=z*t;
        const radius=(.08-.02*t)*k;
        const d2=dx*dx+dy*dy+dz*dz;
        if(d2>radius*radius || d2<.000001)continue;
        const d=Math.sqrt(d2);
        if(radius-d<=amount)continue;
        amount=radius-d;nx=dx/d;ny=dy/d;nz=dz/d;
      }
      if(!amount)continue;
      const f=Math.min(.039*k,amount+.001);
      a.armIK(h,P[i]+nx*f,P[i+1]+ny*f,P[i+2]+nz*f,1,0);
      limitWrist(D,h,.147+.19*w,.119+.14*w,.095+.06*w);
      changed=true;
    }
    if(!changed)break;
    body.skin();
  }
  const x=P[27]-P[39],y=P[28]-P[40],z=P[29]-P[41];
  if(x*x+y*y+z*z>.46*.46*k*k)return;
  const u=Math.max(.15*k,x*c-z*s);
  const v=(x*s+z*c)*(1-w);
  const m=y*(1-w),r=1/len3(u,v,m);
  const nx=(c*u+s*v)*r,ny=m*r,nz=(c*v-s*u)*r;
  for(let pass=0;pass<3;pass++){
    let gap=0;
    for(let h=0;h<2;h++){
      const g=h?-1:1,pts=a.padPositions(h);
      let low=Infinity;
      for(let i=0;i<pts.length;i+=3){
        const d=g*(nx*pts[i]+ny*pts[i+1]+nz*pts[i+2]);
        if(d<low)low=d;
      }
      // The sleeve of a suit is wider than the wrist inside it.
      const j=h?39:27;
      const edge=g*(nx*P[j]+ny*P[j+1]+nz*P[j+2]);
      gap+=Math.min(edge-.056*k,low);
    }
    if(gap>=.001*k)return;
    const delta=Math.min(.09*k,(.002*k-gap)*.51);
    for(let h=0;h<2;h++){
      const j=h?39:27,f=h?-delta:delta;
      a.armIK(h,P[j]+f*nx,P[j+1]+f*ny,P[j+2]+f*nz,1,0);
      limitWrist(D,h,.147+.19*w,.119+.14*w,.095+.06*w);
    }
    body.skin();
  }
}
