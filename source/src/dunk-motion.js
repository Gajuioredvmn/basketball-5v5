import {clamp,smooth,lerp} from './skel.js';

// Body-relative reads for game play. A power finish still needs the
// player's available lift and an open takeoff lane in layup().
export function dunkForm(c,space,guard,range,stamina,last){
  const {lane,speed,dist,across,hand,spin,lift}=c;
  const edge=Math.abs(lane),open=!guard && space>1.7;
  const runway=open && range>2.25 && dist>3.25 && speed>3.2;
  // Give the defender the empty shoulder. No showy wind-up in traffic.
  if(range<1.85 || dist<2.50)return 'power';
  if(!open){
    if(space<.85 || speed<3.15)return 'power';
    // When help is coming across the lane, protect with the body or
    // reach past the outside shoulder. No circle or 360 in traffic.
    if(edge>.91 && space>1.22 && range>2.10)return 'backTwo';
    if(range<2.42)return 'power';
    return guard || space<1.36 ? 'clutch' : 'reach';
  }
  if(edge>.9 && range>2.02){
    const far=dist>4.15 && speed>3.7 && space>2.6;
    return far && (dist>4.55 || hand===(lane>0?1:0) || last==='backTwo') ?
      'backOne':'backTwo';
  }
  if(runway && space>3 && stamina>.54 && lift>3.31 && speed>4.1){
    // A curl gives the hip room to turn. On an open diagonal the
    // ball can be swept around the outside leg instead.
    const turn=spin || Math.abs(across)>.36 || edge>.18 && edge<.39 && dist>4.4;
    if(turn && range>2.85 && last!=='spin')return 'spin';
    if(edge>.16 && edge<.61 && dist>3.96 && last!=='windmill')return 'windmill';
  }
  if(runway && edge>.45 && dist>3.45)return 'sideTom';
  if(dist<3.45)return 'power';
  if(speed>4.2 && dist>4.2)return 'tom';
  if(edge<.36 && speed>4.25 && space>2.35 && stamina>.43 && range>2.25 && lift>3.28)
    return 'twoTom';
  return speed>3.4 ? 'reach' : 'power';
}

// Read the actual recovering dribble at the plant. A mirrored finish
// need not use the hand that brought the ball up the floor.
export function gatherDunk(a,d){
  const {P}=a.body,b=a.bl,pad=[];
  const near=a.handContact(0,pad)<a.handContact(1,pad)?0:1;
  const yaw=a.an.root.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw),x=b.x-P[9],z=b.z-P[11];
  const g=d.load={near,x:cs*x-sn*z,z:sn*x+cs*z,y:b.y-P[10],arms:[]};
  // Just off a low bounce the chest is still sinking into the
  // plant, but the ball is rising. Retain vertical momentum long
  // enough for the inside elbow to fold rather than overextending.
  if(b.y<1.04*a.k && b.vy>0){
    g.bounce=b.y;
    g.up=Math.min(3.4,b.vy);
    g.age=0;
  }
  for(let h=0;h<2;h++){
    const palm=a.palm(h,[]),j=h?33:21;
    g.arms.push({seated:h===near,x:palm[0]-b.x,y:palm[1]-b.y,z:palm[2]-b.z,
      fore:a.body.D.slice(h?48:32,h?56:40),
      offset:new Float32Array([P[j+6]-P[j],P[j+7]-P[j+1],P[j+8]-P[j+2],
        P[j+3]-P[j],P[j+4]-P[j+1],P[j+5]-P[j+2]])});
  }
}

// The ball goes round the shoulder in the player's frame. Travel with
// the planted foot and rise with the clavicles. Keep the overhead swing
// and the low sweeping windmill distinct before both hands meet the rim.
export function loadDunk(a,d,q){
  const g=d.load,A=a.an.act,f=a.an.f,{off,rel}=A.ev;
  const {P}=a.body,yaw=a.an.root.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw);
  const sg=d.hand?-1:1;
  const t=clamp((f-off+3)/(rel-off+3)),jump=smooth(.02,.76,t);
  const plant=smooth(A.from,Math.max(off,A.from+3),f),rise=smooth(.05,.59,t);
  const tom=d.form==='tom' || d.form==='sideTom',wind=d.form==='windmill';
  const open=d.two?0:smooth(.05,.48,t);
  const sky=smooth(.18,.77,t),across=smooth(.53,.82,t);
  let x=.07*(1-open)*(1-jump)+open*(.26-.17*across);
  let y=-.24+.18*plant+.61*jump;
  let z=.35+.04*jump-.10*sky;
  if(wind){
    const sweep=clamp((f-off+6)/(rel-off+6));
    const theta=-.82+3.83*sweep;
    x=.16+.355*Math.sin(theta);
    y=-.345*Math.cos(theta);
    z=.37-.59*smooth(.16,.6,sweep)+.31*across;
  }else if(d.form==='twoTom'){
    // Both hands go above the forehead before the backswing.
    y=-.24+.17*plant+.66*smooth(.08,.51,t);
    z-=.51*smooth(.39,.69,t)*(1-smooth(.68,.95,t));
  }else if(tom){
    // Raise outside the ear, load behind the shoulder, then unfold.
    const side=d.form==='sideTom';
    x+=open*(1-across)*(side?.17:.055);
    y+=.12*rise*(1-sky);
    z-=smooth(.16,.57,t)*(1-across)*(side?.53:.63);
  }else if(d.rev){
    x+=open*.06*(1-across);
    z-=.57*smooth(.27,.79,t);
  }else if(d.form==='clutch'){
    // Show the ball high, tuck it away on the way past the defender,
    // then reach above the rim. The guide releases during the dip.
    y+=.18*smooth(.01,.21,t)*(1-smooth(.21,.42,t))
      -.42*smooth(.19,.47,t)*(1-smooth(.47,.80,t));
    x+=open*.09*(1-across);
    z+=.06*smooth(.24,.47,t)*(1-across);
  }else if(d.form==='spin'){
    y-=.22*smooth(.05,.34,t)*(1-smooth(.34,.66,t));
    x+=open*.11*(1-across);
  }
  const blend=g.plant=smooth(A.from,Math.max(A.from+5.6,Math.min(A.from+8,off)),f);
  const k=a.k;
  const lat=lerp(g.x,x*k*sg,blend),fw=lerp(g.z,z*k,blend);
  q[0]=P[9]+cs*lat+sn*fw;
  let pocket=P[10]+g.y;
  if(g.up && blend<1){
    const time=g.age+=a.dt_;
    pocket=Math.max(pocket,g.bounce+g.up*.036*(1-Math.exp(-time/.036)));
  }
  q[1]=lerp(pocket,P[10]+y*k,blend);
  q[2]=P[11]-sn*lat+cs*fw;
  const high=smooth(.18,.72,t);
  const side=d.two ? .88 : lerp(.86,tom?.22:.48,high);
  for(let h=0;h<2;h++){
    const pad=g.arms[h],sign=h?-1:1;
    const release=d.two || !g.arms[d.hand].seated?1:1-(d.form==='clutch'?smooth(.22,.44,t):smooth(.04,.34,t));
    pad.w=h===g.near ? h===d.hand?1:release : smooth(.03,.81,blend)*(h===d.hand?1:release);
    const rear=d.rev?1:-1;
    const behind=lerp(-.36,rear*.82,high);
    let nx=sign*cs*side+sn*behind,ny=lerp(-.19,.46,high),nz=-sn*side*sign+cs*behind;
    if(wind){
      nx+=sg*cs*.26;nz-=sg*sn*.26;
      ny-=.21*(1-high);
    }
    const len=Math.hypot(nx,ny,nz);
    const mix=h===g.near?smooth(.015,.89,blend):1;
    const sx=lerp(pad.x,nx*.15/len,mix),sy=lerp(pad.y,ny*.15/len,mix),sz=lerp(pad.z,nz*.15/len,mix);
    const l=Math.hypot(sx,sy,sz)||1;
    pad.nx=sx/l;pad.ny=sy/l;pad.nz=sz/l;
  }
}
