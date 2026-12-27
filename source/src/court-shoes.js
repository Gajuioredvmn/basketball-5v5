// Sample the solved pose. A clip's 'land' marker can precede the first shoe
// reaching the floor, and its second foot can arrive several ticks later.
const unit=x=>Math.min(1,Math.max(0,x));
export class ShoeContact {
  constructor(p){
    this.x=p.vel.x;this.z=p.vel.z;
    this.plants=0;this.landing=null;
    this.cool=0;this.pending=0;
    this.sample=(p.num*3+p.team)%7;
    this.pitch=1;
  }
  step(p,dt,allowCuts){
    const a=p.A.an, f=a.feet, l=a.landing, v=p.vel;
    const oldX=this.x, oldZ=this.z;
    const blend=1-Math.exp(-dt/.082);
    this.x+=(v.x-this.x)*blend;
    this.z+=(v.z-this.z)*blend;
    const air=p.jy>.02 || a.pin || a.act?.air;
    const feet=air?0:(f[0].lock&&!f[0].st?1:0)|(f[1].lock&&!f[1].st?2:0);
    const plant=feet&~this.plants;
    this.plants=feet;
    this.cool-=dt;
    if(air || p.fallen || a.fall || a.fresh){
      this.pending=0;
      this.x=v.x;this.z=v.z;
      return;
    }
    if(l){
      this.pending=0;
      if(l!==this.landing && l.age<.16 && feet){
        this.landing=l;
        this.cool=.19;
        this.volume=(.32+.68*l.weight)*(.92+.08*unit((p.H-1.8)/.3));
        return 'land';
      }
      return;
    }
    if(!allowCuts || this.cool>0){this.pending=0;return;}
    // Only deceleration or a real change in heading loads the sole.
    // Carry the peak briefly across the last airborne part of a stride.
    const speed=Math.hypot(oldX,oldZ);
    const brake=speed-Math.hypot(v.x,v.z);
    const cut=Math.abs(oldX*v.z-oldZ*v.x)/Math.max(1,speed);
    const load=Math.max(brake,.82*cut)*unit((speed-.68)/.88);
    this.pending=Math.max(0,this.pending-6*dt);
    if(load>this.pending){this.pending=load;this.turn=.82*cut>brake;}
    if(!feet || this.pending<(plant?.49:.69))return;
    this.volume=.32+.68*unit((this.pending-.45)/1.9);
    this.cool=.23;
    this.pending=0;
    return this.turn?'cut':'brake';
  }
}

// In camera space the sound must swap sides when the broadcast cuts to the
// opposite baseline. Leave some room in both channels on phone speakers.
export function shoePan(pos,camera){
  const m=camera.matrixWorldInverse.elements;
  const x=m[0]*pos.x+m[8]*pos.z+m[12];
  const depth=-(m[2]*pos.x+m[10]*pos.z+m[14]);
  return depth<=0?0:.64*Math.max(-1,Math.min(1,x*camera.projectionMatrix.elements[0]/depth));
}
