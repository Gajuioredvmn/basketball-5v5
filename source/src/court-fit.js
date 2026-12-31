// The court mesh spans the clavicle and the back of the knee with longer
// triangles than the studio mesh. Give the binding and the inside cuff
// clearance in the moving chest/thigh frame. The studio's seam solver
// handles its own contacts. Neither correction feeds the cloth springs.
import {smooth} from './skel.js';

// Bake once in the common, 2.14 m pattern. Store the court vertices first
// so the usual pass can stop before the extra high-resolution vertices.
// Each entry is one vertex, a bone matrix offset and four signed distances
// in the same 1/32767 m units as the GPU's normalised fabric buffer.
export function courtFit(garment,used){
  const {count,first,k,p}=garment,scale=32767*k;
  const data=new Int16Array(count*6);
  const back=new Int16Array(count*2),panel=new Int16Array(count*3),hems=new Int16Array(count);
  const yokeBand=new Int16Array(count*6);
  const collar=new Int16Array(count*3),sideSeam=new Int16Array(count*2);
  let seamEnd=0,courtSeam=0;
  let bandSize=0,courtBand=0,top=0,courtTop=0;
  let tails=0,courtHem=0,rearSize=0,courtBack=0;
  let end=0,court=0,usedPanel=0,courtPanel=0;
  for(let pass=1;pass>=0;pass--){
    for(let n=0;n<count;n++){
      if(used[n]!==pass)continue;
      const v=first+n,i=v*3;
      const x=Math.abs(p[i])/k,y=p[i+1]/k,z=p[i+2]/k+.043;
      const sign=p[i]>0?1:-1;
      let bone=3,dx=0,dy=0,dz=0,fold=0;
      if(y>1.14){
        // The binding rolls with the outer end of the clavicle.
        // Carry the chest panel separately when the elbow comes forward.
        const raised=smooth(1.709,1.79,y)*smooth(.04,.108,x);
        const drop=raised*smooth(.088,.148,x)*(1-smooth(.03,.068,Math.abs(z)));
        const chest=smooth(.025,.12,z)*smooth(1.32,1.455,y)*
          (1-smooth(1.5,1.66,y))*smooth(.029,.07,x);
        const edge=smooth(.045,.089,x)*smooth(1.65,1.74,y)*smooth(-.075,-.020,z);
        if(raised+chest+edge>.002){
          // At the top of the collar a high shoulder can trap the
          // binding against the jaw. Let this narrow strip roll away
          // from the neck, keeping the armhole supported further out.
          const inner=smooth(1.764,1.811,y)*(1-smooth(.109,.160,x));
          const neck=smooth(1.738,1.801,y)*smooth(.07,.135,x)*(1-smooth(.157,.194,x));
          const rear=smooth(1.734,1.812,y)*smooth(.02,-.006,z)*
            smooth(.046,.092,x)*smooth(.18,.136,x);
          if(neck>.004 || rear>.004){
            collar[top++]=v*sign;
            collar[top++]=Math.round(.0046*neck*scale);
            collar[top++]=Math.round(.0052*rear*scale);
          }
          yokeBand[bandSize++]=v*sign;
          yokeBand[bandSize++]=Math.round(.009*raised*(1-.68*smooth(.025,.066,z))*scale);
          yokeBand[bandSize++]=Math.round(.014*drop*scale);
          yokeBand[bandSize++]=Math.round(.016*chest*scale);
          yokeBand[bandSize++]=Math.round(.016*edge*scale)*sign;
          yokeBand[bandSize++]=Math.round(.011*inner*raised*scale);
        }
        // Lift the outer shoulder. Leave the scoop low under the chin.
        const outer=smooth(.060,.120,x),strap=smooth(1.664,1.756,y);
        dx=.015*sign*strap*smooth(.045,.076,x)*(1-smooth(.10,.20,x));
        // Follow the deltoid just inside the front armhole. Keep the
        // long court triangle off the biceps at the start of a gather.
        dx-=sign*.0019*smooth(.100,.132,x)*smooth(.196,.163,x)*
          smooth(1.67,1.731,y)*smooth(1.808,1.766,y)*smooth(.022,.075,z);
        const cap=smooth(.078,.14,x)*smooth(1.662,1.784,y);
        dy=.016*smooth(1.704,1.806,y)*outer+.008*cap;
        // Follow the slope of the throat where the chin dips.
        const throat=smooth(1.695,1.781,y)*smooth(.002,.075,z)*(1-smooth(.08,.132,x));
        // Scoop the inside edge, leaving the high point on the
        // clavicle. When the head turns into the raised shoulder, the
        // jaw travels beside the throat, not through its centre.
        const notch=smooth(1.681,1.758,y)*smooth(.013,.082,z)*(1-smooth(.087,.132,x));
        dx+=sign*.005*notch*smooth(.05,.096,x);
        dy-=.006*throat+.010*notch;
        dz+=.008*throat+.003*notch;
        // Leave fabric over the crest of the shoulder and under the
        // front of the neckline. These long court triangles can bridge
        // the moving shoulder even while both edge vertices are clear.
        const clavicle=smooth(1.71,1.792,y)*smooth(.122,.150,x);
        const frontSeam=smooth(1.66,1.726,y)*smooth(1.805,1.756,y)*
          smooth(.042,.08,z)*smooth(.14,.097,x);
        dy+=.0034*clavicle;
        dz+=.0022*frontSeam;
        // The back edge crosses the trapezius as a shoulder comes up.
        const yoke=smooth(1.726,1.8,y)*smooth(-.016,-.071,z)*(1-smooth(.115,.168,x));
        dy+=.006*yoke;
        dz-=.004*yoke;
        // Taper toward the waist, especially where the wrist swings past.
        const surface=smooth(.012,.093,Math.abs(z))*smooth(1.24,1.621,y);
        const side=smooth(.105,.16,x)*(1-smooth(1.48,1.62,y));
        const front=smooth(.061,.115,z)*smooth(1.23,1.32,y)*(1-smooth(1.43,1.63,y));
        // The chest bows across the long front triangles when the
        // shoulders counter-rotate. Taper the extra ease below the print.
        const ease=smooth(1.31,1.44,y)*smooth(1.63,1.54,y)*
          smooth(.17,.115,x)*smooth(.085,.133,z);
        dz+=(.011*surface*(1-.88*strap*(1-outer))*Math.sign(z)+.003*front)*(1-side)+.0013*ease;
        // Make room across the rib cage and around the armhole without
        // pushing the lower side seam into the returning forearm.
        const lower=1-smooth(1.445,1.68,y);
        const ribs=lower*(1-smooth(.10,.165,x))*smooth(1.211,1.30,y);
        const binding=smooth(1.51,1.704,y)*smooth(.08,.142,x);
        dx-=.009*sign*smooth(.123,.204,x)*(1-smooth(1.33,1.56,y))*smooth(1.14,1.22,y);
        // On the outside of the turn the jersey rides over the obliques.
        // Keep the knit outside that contour as the waist rotates, with
        // a soft taper back to the binding and the tucked hem.
        const flank=smooth(1.19,1.317,y)*(1-smooth(1.48,1.62,y))*
          smooth(.088,.15,x)*smooth(.022,.093,Math.abs(z));
        if(flank>.012){
          panel[usedPanel++]=v;
          panel[usedPanel++]=Math.round(sign*.008*flank*scale);
          panel[usedPanel++]=Math.round(Math.sign(z)*.011*flank*scale);
        }
        // Cut the lower front armhole around the deltoid. When the
        // pushing arm sweeps back, let that edge follow the pec instead
        // of extending into the upper arm.
        const inset=smooth(.143,.191,x)*smooth(1.48,1.56,y)*
          (1-smooth(1.613,1.693,y))*smooth(.012,.052,z);
        // The edge below the armhole can compress between the ribs and
        // upper arm. Keep the loose front panel and taper into the hem.
        const foldIn=smooth(.12,.18,x)*smooth(1.407,1.535,y)*
          (1-smooth(1.626,1.702,y))*smooth(-.004,.048,z);
        if(foldIn>.005){
          sideSeam[seamEnd++]=v*sign;
          sideSeam[seamEnd++]=Math.round(.014*foldIn*scale);
        }
        // A long side triangle spans the two rib joints. Leave
        // space over that convex curve just below the armhole.
        const gusset=smooth(.134,.181,x)*smooth(1.432,1.537,y)*
          (1-smooth(1.573,1.658,y))*(1-smooth(.039,.087,Math.abs(z)));
        dx+=sign*(.008*flank-.013*inset+.003*gusset);
        dz+=.005*inset;
        // The rear edge clears the lat as the arm reaches forward.
        const rear=smooth(.132,.174,x)*smooth(-.036,-.088,z)*
          smooth(1.435,1.565,y)*(1-smooth(1.62,1.705,y));
        dx-=.014*rear*sign;
        const flankBack=smooth(.102,.14,x)*smooth(-.015,-.064,z)*
          smooth(1.39,1.493,y)*(1-smooth(1.653,1.75,y));
        // A long court triangle spans the lower rib and the waist.
        // Give its rear edge ease through a bent, rotating trunk.
        const ribBack=smooth(1.17,1.28,y)*smooth(1.65,1.57,y)*
          smooth(.05,.113,x)*smooth(-.034,-.095,z);
        dz-=.012*rear+.004*flankBack+.00445*ribBack;
        if(flankBack>.025){
          back[rearSize++]=v;
          back[rearSize++]=Math.round(sign*.012*flankBack*scale);
        }
        dz+=Math.sign(z)*(.011*flank+.007*ribs*smooth(.025,.092,Math.abs(z))
                          +.007*binding*smooth(.006,.069,Math.abs(z)));
      }else if(y<.95){
        // The inside panel follows its own thigh away from the opposite
        // knee. Only the rear half of the cuff rises as the knee folds.
        bone=sign>0?14:18;
        const hem=1-smooth(.74,.95,y),inside=hem*(1-smooth(.02,.111,x));
        const rear=hem*(1-smooth(-.08,.04,z));
        dx=sign*(.013*inside+.004*hem*smooth(.125,.222,x));
        dy=.014*inside+.015*rear;
        dz=.004*rear;
        fold=.011*rear;
      }
      // A bent trailing knee turns the back panel of that cuff
      // toward the opposite thigh. Include those outer triangles
      // when updating the lining between two cloth solves.
      // A tucked knee can reach the outside front fold of the
      // shorts too, above the contrasting trim.
      if(y<.94 && (x<.166 || y<.715 || x<.231 && z<-.03 ||
          y<.864 && z>.091))hems[tails++]=sign*v;
      if(!(dx||dy||dz||fold))continue;
      // Both endpoints bound the linear fold for any knee angle.
      const peak=dx*dx+dz*dz+Math.max(dy*dy,(dy+fold)*(dy+fold));
      if(peak>.0285*.0285){
        const r=.0285/Math.sqrt(peak);
        dx*=r;dy*=r;dz*=r;fold*=r;
      }
      data[end++]=v;
      data[end++]=bone*16;
      data[end++]=Math.round(dx*scale);
      data[end++]=Math.round(dy*scale);
      data[end++]=Math.round(dz*scale);
      data[end++]=Math.round(fold*scale);
    }
    if(pass){courtSeam=seamEnd;court=end;courtPanel=usedPanel;courtHem=tails;courtBand=bandSize;courtTop=top;courtBack=rearSize}
  }
  return {sideSeam:sideSeam.subarray(0,seamEnd),courtSeam,collar:collar.subarray(0,top),courtTop,band:yokeBand.subarray(0,bandSize),courtBand,back:back.subarray(0,rearSize),courtBack,data:data.subarray(0,end),court,compress:panel.subarray(0,usedPanel),
    courtPanel,load:new Float32Array(2),hems:hems.subarray(0,tails),courtHem,legs:legFit(garment)};
}

// The part of each leg that can meet the cuff is present even on the
// court rig. Measure the exposed section, not the radius of the shorts.
export function legFit({first,p,j,jp,k}){
  if(!j || !jp)return null;
  const spans=new Float32Array(4);
  for(let n=0;n<first;n++){
    const b=j[n*4];
    if(b!==14 && b!==15 && b!==18 && b!==19)continue;
    const i=n*3,s=b*3;
    const x=p[i]-jp[s],y=p[i+1]-jp[s+1],z=p[i+2]-jp[s+2];
    const u=jp[s+3]-jp[s],v=jp[s+4]-jp[s+1],w=jp[s+5]-jp[s+2];
    const t=(x*u+y*v+z*w)/(u*u+v*v+w*w);
    if(b&1 ? t<.23 || t>.57 : t<.54 || t>.78)continue;
    const a=x-t*u,c=y-t*v,d=z-t*w,q=(b>16?2:0)+(b&1);
    spans[q]=Math.max(spans[q],a*a+c*c+d*d);
  }
  for(let i=0;i<4;i++)spans[i]=Math.min(.111*k,Math.sqrt(spans[i])+.004*k);
  return spans;
}

// The coarse spring solve is expressed in the moving skin frame. Its
// damping and the folded trim are applied last. Recheck that final point
// at a crossing knee, without feeding a contact back into the springs.
const cuffPoint=new Float64Array(6);
// Four moving segments serve all vertices of the two bindings. Their
// direction and squared length stay fixed for one pose.
const axes=new Float64Array(24);
const calfEase=new Float64Array(3),thighEase=new Float64Array(3);
let hemTravel,liner,thighTravel;
function cuffAxes(P,k,compress){
  // With both knees closing, the inside fold has less room for
  // sideways travel. Spend that slack keeping the lining off the
  // loaded thigh. The preview also has to absorb the leg's travel
  // since the previous fabric solve.
  hemTravel=(.050-.010*compress)*k;
  liner=(.012+.015*compress)*k;
  thighTravel=.044-.012*compress;
  for(let i=0;i<24;i+=3){
    if(i%12>=6)continue;
    const j=42+i,u=axes[i]=P[j+3]-P[j],v=axes[i+1]=P[j+4]-P[j+1],w=axes[i+2]=P[j+5]-P[j+2];
    axes[i+6]=u*u+v*v+w*w+1e-9;
  }
  // A very deep bend traps the back of the trim between the thigh
  // and the broad part of the calf. Leave a little extra at that
  // binding only. The two radii still come from each player's skin.
  for(let j=0;j<=12;j+=12){
    const dot=axes[j]*axes[j+3]+axes[j+1]*axes[j+4]+axes[j+2]*axes[j+5];
    const cosine=dot/Math.sqrt(axes[j+6]*axes[j+9]);
    // As the shin closes, the long triangles of the inner fold
    // can bridge the knee. Roll the lining over the thigh first,
    // then let the binding ride up over the approaching calf.
    thighEase[j/6]=Math.max(liner,(.011+.014*smooth(-.28,-.51,cosine))*k);
    calfEase[j/6]=(.010+.020*smooth(-.49,-.72,cosine))*k;
  }
}
function freeHem(P,j,r,shin,k,fold=0){
  const u=axes[j-42],v=axes[j-41],w=axes[j-40];
  const x=cuffPoint[0]-P[j],y=cuffPoint[1]-P[j+1],z=cuffPoint[2]-P[j+2];
  const t=Math.max(shin?0:.365,Math.min(shin?.65:1,(x*u+y*v+z*w)/axes[j-36]));
  const a=x-u*t,b=y-v*t,d=z-w*t,n=a*a+b*b+d*d;
  if(n>r*r || n<1e-10)return;
  r-=k*(shin?.016*(1-smooth(.02,.3,t)):.008*smooth(.82,1,t));
  if(n>=r*r)return;
  if(fold<0){
    // The opposing calf can close the gap again after the lining has
    // met its own thigh. Let that fold slide along the tangent plane,
    // without sending the trim back through either leg.
    const ux=cuffPoint[3],uy=cuffPoint[4],uz=cuffPoint[5];
    const along=Math.min(0,a*ux+b*uy+d*uz);
    const X=a-ux*along,Y=b-uy*along,Z=d-uz*along;
    const len=Math.sqrt(X*X+Y*Y+Z*Z);
    // Less lateral travel near the gusset: the trim has more room
    // to swing at the calf than at the top of a closing thigh.
    const push=Math.min((shin?.044:thighTravel)*k,Math.sqrt(Math.max(0,r*r-along*along))-len)/Math.max(len,.015*k);
    cuffPoint[0]+=X*push;cuffPoint[1]+=Y*push;cuffPoint[2]+=Z*push;
    return;
  }
  const l=Math.sqrt(n),m=Math.min(hemTravel,r-l)/l;
  if(fold){cuffPoint[3]=a/l;cuffPoint[4]=b/l;cuffPoint[5]=d/l;}
  cuffPoint[0]+=a*m;cuffPoint[1]+=b*m;cuffPoint[2]+=d*m;
  return true;
}
function clearPoint(P,h,legs,d,k,cross,travel=0){
  freeHem(P,h,legs[d]+.010*k+travel,false,k);
  if(cross){
    freeHem(P,96-h,(legs[2-d]+.040*k)*cross,false,k);
    freeHem(P,99-h,(legs[3-d]+.020*k)*cross,true,k);
    // When the gap narrows past two layers of cloth, compress the
    // ease instead of pushing the inner fold into its own thigh.
    if(freeHem(P,h,legs[d]+thighEase[d],false,k,1)){
      freeHem(P,96-h,(legs[2-d]+.022*k)*cross,false,k,-1);
      freeHem(P,99-h,(legs[3-d]+.022*k)*cross,true,k,-1);
    }
  }
  freeHem(P,h+3,legs[d+1]+calfEase[d],true,k);
}
function clearBinding(fit,coarse,out,g){
  const {hems,legs}=fit,{pose,bones:P,k,first}=g;
  if(!legs || !pose)return;
  const dx=P[45]-P[57],dy=P[46]-P[58],dz=P[47]-P[59];
  // Allow for the next draw between solves. Do not widen the whole
  // leg or affect player spacing when the knees move apart.
  const space=Math.sqrt(dx*dx+dy*dy+dz*dz)/k;
  const cross=smooth(.50,.425,space);
  cuffAxes(P,k,smooth(.264,.222,space));
  fit.preview=false;
  const end=coarse?fit.courtHem:hems.length;
  // Keep the spring solution plus a small part of the fold for
  // intermediate draws. Reapplying the whole push as the calf crosses
  // can invert the binding. Never accumulate pushes between previews.
  const saved=fit.solved??=new Int16Array(3*fit.courtHem);
  for(let s=0;s<end;s++){
    const n=hems[s],d=n<0?2:0,i=Math.abs(n)*3,j=i-first*3,h=d?54:42;
    if(s<fit.courtHem){
      const o=s*3;
      saved[o]=out[i];saved[o+1]=out[i+1];saved[o+2]=out[i+2];
    }
    const x=pose[j]+out[i]/32767,y=pose[j+1]+out[i+1]/32767,z=pose[j+2]+out[i+2]/32767;
    cuffPoint[0]=x;cuffPoint[1]=y;cuffPoint[2]=z;
    clearPoint(P,h,legs,d,k,cross);
    if(cuffPoint[0]===x && cuffPoint[1]===y && cuffPoint[2]===z)continue;
    const ax=Math.floor((cuffPoint[0]-x)*32767+.5),ay=Math.floor((cuffPoint[1]-y)*32767+.5);
    const az=Math.floor((cuffPoint[2]-z)*32767+.5);
    out[i]+=ax;out[i+1]+=ay;out[i+2]+=az;
    if(s<fit.courtHem){
      const o=s*3;
      saved[o]+=(ax+4)>>3;saved[o+1]+=(ay+4)>>3;saved[o+2]+=(az+4)>>3;
    }
  }
}

// On a fast change of support the live shin can pass the last spring
// solution before that player's next cloth update. Follow just the trim
// in between. Always start from the last solved offset, never from an
// earlier contact correction. Do not advance spring time or change gait.
function foldingCalf(P,Q,i,k){
  // A bending leg sweeps the lining even when the two knees are
  // moving apart. Measure change of shin relative to thigh, cancelling
  // any translation of the whole runner between fabric solves.
  const a=P[i]-2*P[i+3]+P[i+6]-(Q[i]-2*Q[i+3]+Q[i+6]);
  const b=P[i+1]-2*P[i+4]+P[i+7]-(Q[i+1]-2*Q[i+4]+Q[i+7]);
  const c=P[i+2]-2*P[i+5]+P[i+8]-(Q[i+2]-2*Q[i+5]+Q[i+8]);
  if(a*a+b*b+c*c>.061*.061*k*k)return true;
  // Near full flexion the calf can roll into its own cuff even
  // with the knees far apart and little change in hip direction.
  const x=P[i+3]-P[i],y=P[i+4]-P[i+1],z=P[i+5]-P[i+2];
  const u=P[i+6]-P[i+3],v=P[i+7]-P[i+4],w=P[i+8]-P[i+5];
  const dot=x*u+y*v+z*w;
  return dot<0 && dot*dot>.23*(x*x+y*y+z*z)*(u*u+v*v+w*w);
}
// During a hard plant the hips and knee can turn across one another
// between two cloth solves. Long triangles bridge the rounded rear of
// the thigh even if each corner clears it. Allow a few mm of travel
// on that side only. Translation of the whole runner cancels out.
function thighSweep(P,Q,i,k){
  const x=P[i]-P[i+3]-Q[i]+Q[i+3],y=P[i+1]-P[i+4]-Q[i+1]+Q[i+4],
        z=P[i+2]-P[i+5]-Q[i+2]+Q[i+5];
  return .0065*k*smooth(.12*.12,.40*.40,(x*x+y*y+z*z)/(k*k));
}
export function followBinding(body){
  const g=body.cloth,{fit,k}=g,P=body.P,Q=g.bones;
  if(!fit.legs || !fit.courtHem || !fit.solved)return;
  const dx=P[45]-P[57],dy=P[46]-P[58],dz=P[47]-P[59];
  const dist=dx*dx+dy*dy+dz*dz;
  const ax=dx-Q[45]+Q[57],ay=dy-Q[46]+Q[58],az=dz-Q[47]+Q[59];
  // Track a cuff until the next solve so it returns to its saved
  // shape if the leg unfolds. Leave a stationary opposite leg alone.
  let mask=fit.preview ? (fit.previewMask || 3) : 0;
  if(dist<=.55*.55*k*k && ax*ax+ay*ay+az*az>=.012*.012*k*k)mask=3;
  if(!(mask&1) && foldingCalf(P,Q,42,k))mask|=1;
  if(!(mask&2) && foldingCalf(P,Q,54,k))mask|=2;
  const shoulder=followShoulder(body,fit,P,k);
  if(!mask){
    if(shoulder)body.uploadFabric();
    return;
  }
  // The preview reuses a previous solve, so leave room for the
  // moving leg without closing the gap between the two cuffs.
  // Start taking up the inner slack just before a crossing step
  // loads the trim against the other thigh. The lining must clear
  // that thigh even on the last draw before the next spring solve.
  cuffAxes(P,k,Math.max(.16,smooth(.255,.214,Math.sqrt(dist)/k)));
  const {p,j,w,sw}=g,{hems,legs,courtHem:end}=fit;
  const M=body.sk.data,out=body.clothAttr.array;
  const saved=fit.solved;
  const u=body.mat.userData.u,sway=u.uSway.value,hem=u.uHem.value;
  const flex=i=>smooth(.8,-.19,M[i+4]*M[i+20]+M[i+5]*M[i+21]+M[i+6]*M[i+22]);
  const L=flex(224),R=flex(288),cross=smooth(.50,.425,Math.sqrt(dist)/k);
  const left=mask&1 ? thighSweep(P,Q,42,k) : 0, right=mask&2 ? thighSweep(P,Q,54,k) : 0;
  let changed=false;
  for(let s=0;s<end;s++){
    const n=hems[s],d=n<0?2:0,v=Math.abs(n),i=v*3,b=v*4,h=d?54:42,o=s*3;
    if(!(mask & (d?2:1)))continue;
    const lag=d?hem.w:hem.z,curl=sw[b+2]*(d?R:L)/255;
    const rise=sw[b]/255,fall=sw[b+1]/255,amt=rise+.65*fall;
    const a=p[i]+sway.x*amt,l=p[i+1]+sway.y*rise+Math.abs(lag)*fall*.55+.108*curl;
    const c=p[i+2]+sway.z*amt+lag*fall+.012*curl;
    let x=0,y=0,z=0;
    for(let r=b;r<b+4 && w[r];r++){
      const m=j[r]*16,q=w[r]/255;
      x+=q*(M[m]*a+M[m+4]*l+M[m+8]*c+M[m+12]);
      y+=q*(M[m+1]*a+M[m+5]*l+M[m+9]*c+M[m+13]);
      z+=q*(M[m+2]*a+M[m+6]*l+M[m+10]*c+M[m+14]);
    }
    cuffPoint[0]=x+saved[o]/32767;
    cuffPoint[1]=y+saved[o+1]/32767;
    cuffPoint[2]=z+saved[o+2]/32767;
    clearPoint(P,h,legs,d,k,cross,d?right:left);
    const X=Math.floor((cuffPoint[0]-x)*32767+.5),Y=Math.floor((cuffPoint[1]-y)*32767+.5),Z=Math.floor((cuffPoint[2]-z)*32767+.5);
    if(out[i]===X && out[i+1]===Y && out[i+2]===Z)continue;
    changed=true;out[i]=X;out[i+1]=Y;out[i+2]=Z;
  }
  fit.preview=true;fit.previewMask=mask;
  if(changed || shoulder)body.uploadFabric();
}

// Only compress the soft ease over the ribs. Check the posed low arm,
// wrist and fingers against the moving trunk before uploading the buffer.
// A sleeve can bias its own panel but not a planted player or the grip.
const clothPads=[8,12,9,13,25,35,27,37,29,39,33,43];
function jerseyLoads(body,near,load){
  const {P,c,sk}=body,k=c.k,contact=c.shape?.contact,M=sk.data;
  if(!near?.length || !contact)return false;
  const x=P[6]-P[0],y=P[7]-P[1],z=P[8]-P[2];
  const inv=1/(x*x+y*y+z*z+1e-8);
  load.fill(0);
  let active=false;
  for(let n=0;n<near.length;n++){
    const other=near[n],v=other.body.P;
    for(let i=0;i<clothPads.length;i++){
      const j=clothPads[i]*3;
      const ox=v[j]-P[0],oy=v[j+1]-P[1],oz=v[j+2]-P[2];
      const t=Math.min(1,Math.max(0,(ox*x+oy*y+oz*z)*inv));
      const a=ox-t*x,b=oy-t*y,d=oz-t*z;
      const r=contact[0]+(contact[2]-contact[0])*t;
      const span=r+(i<2?.083:i<4?.062:.047)*other.k;
      const dd=a*a+b*b+d*d;
      if(dd>span*span)continue;
      const side=(a*M[48]+b*M[49]+d*M[50])>0?1:0;
      const pressure=smooth(span,span-.042*k,Math.sqrt(dd));
      load[side]=Math.max(load[side],pressure);
      active=true;
    }
  }
  return active;
}

// Let the front of the binding give a few mm when a raised
// upper arm reaches across the body, without narrowing the collar
// in a relaxed pose or pushing the gripping hand off the ball.
function shoulderWrap(P,M,k,i,sg){
  const a=P[i+3]-P[i],b=P[i+4]-P[i+1],c=P[i+5]-P[i+2];
  const across=-sg*(a*M[48]+b*M[49]+c*M[50])/k;
  const forward=(a*M[56]+b*M[57]+c*M[58])/k;
  // The seam follows a reach across the chest. Keep the scoop
  // clear of the jaw on a shrug and free at waist level.
  const height=(a*M[52]+b*M[53]+c*M[54])/k;
  const fold=smooth(.074,.151,across)*smooth(.221,.265,forward)*smooth(-.044,.058,height);
  // During a catch the elbow may be level with the shoulder,
  // but the arm is already reaching forward across the chest.
  // Let the front binding roll over the moving cap before the
  // upper arm rises. Blend with, rather than add to, a high reach.
  const reach=smooth(.02,.074,across)*smooth(.256,.314,forward)*smooth(-.097,-.015,height);
  const wrap=smooth(.003,.077,across)*(1+.36*smooth(.231,.301,forward)+Math.max(.86*fold,.53*reach));
  return Math.max(.46*smooth(.068,.172,forward)+.32*smooth(.16,.285,forward),wrap);
}

// At high refresh rates the upper arm may travel across the chest
// between two cloth solves. Update only the binding when the front
// deltoid fills it. Take the difference of two rounded offsets relative
// to the last solve, so extra draws cannot accumulate fabric drift.
function followShoulder(body,fit,P,k){
  if(!fit.sleeve)return false;
  const {band,courtBand,sleeve}=fit,M=body.sk.data,out=body.clothAttr.array;
  let changed=false;
  for(let h=0;h<2;h++){
    const i=h?33:21,sg=h?-1:1,j=3*h;
    const up=((P[i]-P[i-3])*M[52]+(P[i+1]-P[i-2])*M[53]+(P[i+2]-P[i-1])*M[54])/k;
    const wrap=up>.035?shoulderWrap(P,M,k,i,sg):0;
    const load=smooth(.035,.058,up)*smooth(1.06,1.58,wrap);
    const base=h?fit.wrapR:fit.wrapL;
    const inward=sg*load*Math.max(0,wrap-base);
    if(!inward && !sleeve[j] && !sleeve[j+1] && !sleeve[j+2])continue;
    const roll=load*Math.max(0,wrap-Math.max(1.36,base));
    for(let n=0;n<3;n++){
      const delta=-M[48+n]*inward-(.46*M[52+n]+.38*M[56+n])*roll;
      const prev=sleeve[j+n];
      if(delta===prev)continue;
      for(let t=0;t<courtBand;t+=6){
        const w=sg*band[t+4];
        if(w<=0)continue;
        const shift=Math.floor(delta*w+.5)-Math.floor(prev*w+.5);
        if(!shift)continue;
        out[3*sg*band[t]+n]+=shift;
        changed=true;
      }
      sleeve[j+n]=delta;
    }
  }
  return changed;
}

// Track the inside of the swinging upper arm in the chest frame.
// The arm can come down along the seam on either end of a drive.
function pressEdge(P,M,k,i,sg){
  const x=P[i+3]-P[i],y=P[i+4]-P[i+1],z=P[i+5]-P[i+2];
  const outside=sg*(x*M[48]+y*M[49]+z*M[50])/k;
  if(outside>.082)return 0;
  const high=(x*M[52]+y*M[53]+z*M[54])/k;
  if(high>-.124)return 0;
  const front=(x*M[56]+y*M[57]+z*M[58])/k;
  // Once the elbow comes forward the ribs, rather than the arm,
  // limit the depth of the fold.
  const ease=1-.54*smooth(.16,.177,front);
  // The upper arm can close on the ribs while the hand is still
  // travelling forward. Keep the fold under the deltoid until
  // the elbow starts to lift clear of the armhole.
  const press=ease*smooth(.082,0,outside)*smooth(-.124,-.248,high);
  const pin=smooth(.062,.016,outside)*smooth(-.158,-.209,high)*smooth(.296,.247,front);
  // When the shoulder stays up as the elbow folds back down, the
  // inner biceps catches the outside fold below the binding. Only
  // the loose flank yields. Do not pull the chest panel with it.
  const lift=((P[i]-P[i-3])*M[52]+(P[i+1]-P[i-2])*M[53]+(P[i+2]-P[i-1])*M[54])/k;
  const close=smooth(.016,.05,lift)*smooth(-.203,-.262,high)*smooth(.257,.181,front);
  return Math.max(press,pin*(1+.6*close))*smooth(.027,.117,front);
}

// Project the actual shoulder onto the chest axis. Downstroke and
// elevation can differ on the two sides of a one-handed rebound.
function drapeShoulder(fit,coarse,M,out,P,k){
  const {band}=fit;
  const lift=i=>((P[i]-P[i-3])*M[52]+(P[i+1]-P[i-2])*M[53]+(P[i+2]-P[i-1])*M[54])/k;
  const l=lift(21),r=lift(33);
  const inL=pressEdge(P,M,k,21,1),inR=pressEdge(P,M,k,33,-1);
  if(inL || inR){
    const strip=fit.sideSeam,n=coarse?fit.courtSeam:strip.length;
    for(let j=0;j<n;j+=2){
      const a=strip[j],i=3*Math.abs(a);
      const load=(a>0?inL:inR)*strip[j+1],dx=a>0?-load:load;
      out[i]+=Math.round(M[48]*dx+M[56]*load*.18);
      out[i+1]+=Math.round(M[49]*dx+M[57]*load*.18);
      out[i+2]+=Math.round(M[50]*dx+M[58]*load*.18);
    }
  }
  // The binding moves well before a full shrug. At medium elevation
  // the chest still needs ease while the arm returns from the block.
  const upL=smooth(.008,.052,l),upR=smooth(.008,.052,r);
  const lowL=smooth(.007,-.072,l),lowR=smooth(.007,-.072,r);
  // Keep a little slack over the sternum as the shoulders lower
  // into a cradle. The front panel comes to rest after the binding.
  const frontL=Math.max(smooth(.035,.071,l),.16+.30*smooth(.004,.022,l));
  const frontR=Math.max(smooth(.035,.071,r),.16+.30*smooth(.004,.022,r));
  const left=upL && shoulderWrap(P,M,k,21,1),right=upR && shoulderWrap(P,M,k,33,-1);
  fit.wrapL=upL*left;fit.wrapR=upR*right;
  (fit.sleeve??=new Float64Array(6)).fill(0);
  // Only release the inner seam once the shoulder actually comes
  // up beside the jaw. Lower down, it still rests on the deltoid.
  const rollL=smooth(.042,.053,l),rollR=smooth(.042,.053,r);
  // A trailing elbow can pull the front of the strap over the
  // clavicle while the shoulder rolls forward. Follow the socket,
  // leaving the centre of the neckline free.
  const lead=i=>smooth(.071,.116,((P[i]-P[i-3])*M[56]+(P[i+1]-P[i-2])*M[57]+(P[i+2]-P[i-1])*M[58])/k);
  const frontEdgeL=upL && left<.2 ? .173*lead(21)*(1-5*left) : 0;
  const frontEdgeR=upR && right<.2 ? .173*lead(33)*(1-5*right) : 0;
  // Reaching across a defender can roll the upper arm into the
  // front binding even with a low clavicle. Roll the edge around
  // that arm according to its motion in the chest frame. Leave the
  // centre of the neckline, and the opposite shoulder, undisturbed.
  const cross=(i,sg)=>{
    const a=P[i+3]-P[i],b=P[i+4]-P[i+1],c=P[i+5]-P[i+2];
    const out=-sg*(a*M[48]+b*M[49]+c*M[50])/k;
    if(out<=.008)return 0;
    const front=(a*M[56]+b*M[57]+c*M[58])/k;
    const high=(a*M[52]+b*M[53]+c*M[54])/k;
    // At full elevation shoulderWrap already carries most of the
    // fabric. Limit the additional fold before it reaches the neck.
    // The clavicle takes over the tension earlier with the elbow
    // above the joint. Continuing to pull the inner strap then
    // drives it into the chest on the way back down from a block.
    const highArm=smooth(-.046,.036,high);
    const lifted=smooth(.049-.008*highArm,.062-.004*highArm,sg>0?l:r);
    // A low elbow draws the binding across the front of the deltoid
    // sooner. On a high reach keep the fabric below the clavicle.
    const draw=smooth(.104,.052,high)*smooth(.024,.052,out);
    // On the gather the elbow can cross the chest before the
    // shoulder rises. Roll the binding inside the deltoid, returning
    // its slack as the collar takes the load. Do not pull on the chin.
    const gather=smooth(.016,-.001,sg>0?l:r)*smooth(.28,.319,front)*
      smooth(.004,.044,high)*smooth(.024,.052,out)*smooth(.084,.046,high);
    // When a lifted elbow comes down across the ball, the front
    // edge stays under the biceps until the elbow clears the ribs.
    const cradle=smooth(.015,.041,sg>0?l:r)*smooth(-.018,-.071,high)*
      smooth(.277,.314,front)*smooth(.026,.056,out);
    const inward=.915*smooth(.008,.037,out)+.46*smooth(.129,.149,out)+.297*draw+.155*gather+.275*cradle;
    return smooth(.22,.271,front)*smooth(-.165,-.079,high)*inward*(1-lifted);
  };
  const tuckL=cross(21,1),tuckR=cross(33,-1);
  const slipL=upL*Math.max(0,left-1.36),slipR=upR*Math.max(0,right-1.36);
  const collarScale=1/(.007*32767*k);
  const end=coarse?fit.courtBand:band.length;
  for(let j=0;j<end;j+=6){
    const h=band[j],i=3*Math.abs(h),up=h>0?upL:upR;
    const free=(h>0?rollL:rollR)*band[j+5];
    // The inner binding rests against the neck. Only the outside
    // edge of the strap rolls around the reaching shoulder.
    const tuck=(h>0?tuckL:tuckR)*Math.max(0,1-band[j+5]*collarScale);
    const roll=(h>0?slipL+tuck:-slipR-tuck)*band[j+4];
    const y=up*band[j+1]-.81*(h>0?lowL:lowR)*band[j+2]+.57*free-.46*roll;
    const z=(h>0?frontL:frontR)*band[j+3]-.38*roll;
    const x=band[j+4]*(up*(h>0?left+frontEdgeL:right+frontEdgeR)+tuck)-.53*(h>0?free:-free);
    out[i]+=Math.floor(M[52]*y+M[56]*z-M[48]*x+.5);
    out[i+1]+=Math.floor(M[53]*y+M[57]*z-M[49]*x+.5);
    out[i+2]+=Math.floor(M[54]*y+M[58]*z-M[50]*x+.5);
  }
  // A turned jaw compresses the top seam only on the raised side.
  // Leave the front panel loose and maintain the outer armhole.
  if(!fit.collar || Math.max(l,r)<.020)return;
  const turn=M[88]*M[48]+M[89]*M[49]+M[90]*M[50];
  // Looking across the raised arm brings the chin over the binding
  // earlier. Ease the fabric there before the shoulder reaches full lift.
  const start=.052-.009*smooth(.65,.86,Math.abs(turn));
  const ease=smooth(start,.077,turn>0?l:r)*smooth(.24,.55,Math.abs(turn));
  // The back of the head can meet the opposite binding when the
  // neck inclines into the shrug. Let the rear lip slide down and out
  // along the shoulder, without dragging the front of the jersey.
  const tilt=M[84]*M[48]+M[85]*M[49]+M[86]*M[50];
  const rear=smooth(.020,.047,turn<0?l:r)*smooth(.20,.48,Math.abs(turn))*
    smooth(.021,.105,turn<0?tilt:-tilt);
  if(!(ease>0 || rear>0))return;
  const strip=fit.collar,n=coarse?fit.courtTop:strip.length;
  for(let j=0;j<n;j+=3){
    const a=strip[j],i=3*Math.abs(a),back=a*turn<0;
    const give=back?rear*strip[j+2]:ease*strip[j+1];
    if(!give)continue;
    const slip=back ? (a>0?give:-give) : 0;
    out[i]-=Math.floor(M[52]*give-M[48]*slip+.5);
    out[i+1]-=Math.floor(M[53]*give-M[49]*slip+.5);
    out[i+2]-=Math.floor(M[54]*give-M[50]*slip+.5);
  }
}
export function fitCourtBuffer(fit,coarse,M,flexL,flexR,out,body,near){
  const d=fit.data,end=coarse?fit.court:d.length;
  for(let j=0;j<end;j+=6){
    const i=d[j]*3,b=d[j+1],x=d[j+2],y=d[j+3]+d[j+5]*(b===224?flexL:flexR),z=d[j+4];
    out[i]+=Math.floor(M[b]*x+M[b+4]*y+M[b+8]*z+.5);
    out[i+1]+=Math.floor(M[b+1]*x+M[b+5]*y+M[b+9]*z+.5);
    out[i+2]+=Math.floor(M[b+2]*x+M[b+6]*y+M[b+10]*z+.5);
  }
  if(body?.cloth){
    drapeShoulder(fit,coarse,M,out,body.P,body.cloth.k);
    clearBinding(fit,coarse,out,body.cloth);
    // The back of the armhole loads up when the arm folds beside the
    // ribs. Use the garment solver's shoulder closure in chest space.
    const {back}=fit,P=body.P;
    const weight=a=>smooth(-.086,.153,((P[a]-P[a+3])*M[52]+
      (P[a+1]-P[a+4])*M[53]+(P[a+2]-P[a+5])*M[54])/body.cloth.k);
    const l=weight(21),r=weight(33);
    for(let j=0;j<(coarse?fit.courtBack:back.length);j+=2){
      const i=back[j]*3,z=back[j+1]>0?l*back[j+1]:-r*back[j+1];
      out[i]-=Math.floor(M[56]*z+.5);
      out[i+1]-=Math.floor(M[57]*z+.5);
      out[i+2]-=Math.floor(M[58]*z+.5);
    }
  }
  if(!body || !jerseyLoads(body,near,fit.load))return;
  const p=fit.compress;
  for(let j=0;j<(coarse?fit.courtPanel:p.length);j+=3){
    const load=fit.load[+(p[j+1]>0)];
    if(!load)continue;
    const i=p[j]*3,x=p[j+1]*load,z=p[j+2]*load;
    out[i]-=Math.floor(M[48]*x+M[56]*z+.5);
    out[i+1]-=Math.floor(M[49]*x+M[57]*z+.5);
    out[i+2]-=Math.floor(M[50]*x+M[58]*z+.5);
  }
}
