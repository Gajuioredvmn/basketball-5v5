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
  let end=0,court=0;
  for(let pass=1;pass>=0;pass--){
    for(let n=0;n<count;n++){
      if(used[n]!==pass)continue;
      const v=first+n,i=v*3;
      const x=Math.abs(p[i])/k,y=p[i+1]/k,z=p[i+2]/k+.043;
      const sign=p[i]>0?1:-1;
      let bone=3,dx=0,dy=0,dz=0,fold=0;
      if(y>1.23){
        // Lift the outer shoulder. Leave the scoop low under the chin.
        const outer=smooth(.060,.120,x),strap=smooth(1.664,1.756,y);
        dx=.015*sign*strap*smooth(.045,.076,x)*(1-smooth(.10,.20,x));
        dy=.016*smooth(1.704,1.806,y)*smooth(.051,.094,x)*outer;
        // Taper toward the waist, especially where the wrist swings past.
        const surface=smooth(.012,.093,Math.abs(z))*smooth(1.24,1.621,y);
        const side=smooth(.105,.16,x)*(1-smooth(1.48,1.62,y));
        const front=smooth(.061,.115,z)*smooth(1.23,1.32,y)*(1-smooth(1.43,1.63,y));
        dz=(.011*surface*(1-.88*strap*(1-outer))*Math.sign(z)+.003*front)*(1-side);
      }else if(y<.95){
        // The inside panel follows its own thigh away from the opposite
        // knee. Only the rear half of the cuff rises as the knee folds.
        bone=sign>0?14:18;
        const hem=1-smooth(.74,.95,y),inside=hem*(1-smooth(.02,.111,x));
        const rear=hem*(1-smooth(-.08,.04,z));
        dx=sign*(.012*inside+.004*hem*smooth(.125,.222,x));
        dy=.007*inside+.005*rear;
        dz=.004*rear;
        fold=.013*rear;
      }
      if(!(dx||dy||dz||fold))continue;
      data[end++]=v;
      data[end++]=bone*16;
      data[end++]=Math.round(dx*scale);
      data[end++]=Math.round(dy*scale);
      data[end++]=Math.round(dz*scale);
      data[end++]=Math.round(fold*scale);
    }
    if(pass)court=end;
  }
  return {data:data.subarray(0,end),court};
}

export function fitCourtBuffer(fit,coarse,M,flexL,flexR,out){
  const d=fit.data,end=coarse?fit.court:d.length;
  for(let j=0;j<end;j+=6){
    const i=d[j]*3,b=d[j+1],x=d[j+2],y=d[j+3]+d[j+5]*(b===224?flexL:flexR),z=d[j+4];
    out[i]+=Math.round(M[b]*x+M[b+4]*y+M[b+8]*z);
    out[i+1]+=Math.round(M[b+1]*x+M[b+5]*y+M[b+9]*z);
    out[i+2]+=Math.round(M[b+2]*x+M[b+6]*y+M[b+10]*z);
  }
}
