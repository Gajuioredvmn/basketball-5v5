import {clamp,smooth} from './skel.js';

// Two brief fixations with unequal dwell times. The eyes lead the brow.
// Both ends of the cycle are at rest, even across a camera cut.
function scan(t) {
  if(t>.16 && t<.74)return smooth(.16,.28,t)*(1-smooth(.58,.74,t));
  if(t>1.83 && t<2.26)return -.72*(smooth(1.83,1.94,t)*(1-smooth(2.09,2.26,t)));
  return 0;
}

// Muscle response is layered over the expression library, before recording
// the six uniform vectors for replays. The lids react first, the corners of
// the mouth catch up and the cheek pads take longest to relax.
export class FacePerformance {
  constructor() {
    this.reset();
  }
  reset() {
    this.hit=this.brace=this.side=this.wake=this.startle=0;
    this.joy=this.loss=this.cheeks=0;
    this.time=-1;
  }

  apply(E,r,dt,first) {
    if(first || r.time<this.time)this.reset();
    this.time=r.time;
    const fast=1-Math.exp(-dt*44), decay=Math.exp(-dt*9), soft=1-decay;
    const hit=clamp(r.impact??0), surprise=clamp(r.surprise??0);
    // Fast and slow responses to the same force give a brief protective
    // blink, even when the players continue leaning on each other.
    this.hit+=(hit-this.hit)*fast;
    this.side+=(hit*clamp(r.impactSide??0,-1,1)-this.side)*fast;
    this.brace+=(hit-this.brace)*soft;
    this.wake+=(surprise-this.wake)*fast;
    this.startle+=(surprise-this.startle)*soft;
    // Exact solution of the two linked lags for this time step. The
    // cheek follows the lip corners by the same amount at 30 and 240 Hz.
    const joy=clamp(r.joy??0);
    this.cheeks+=(joy-this.cheeks)*soft+(this.joy-joy)*9*dt*decay;
    this.joy+=(joy-this.joy)*soft;
    this.loss+=(clamp(r.regret??0)-this.loss)*soft;

    const signature=r.signature??0;
    const hot=signature===1, play=signature===2, warm=signature===3;
    const gain=.68+.32*clamp(r.flair??.5), sign=r.side??1;
    const impact=this.hit, recoil=this.brace;
    const blink=clamp(1.9*(impact-recoil)), flinch=.56*impact+.44*recoil;
    const notice=(1-impact)*(.34*this.wake+.66*clamp(1.8*(this.wake-this.startle)));
    const settled=1-.65*flinch;
    const smile=gain*this.joy*settled, loss=gain*this.loss*settled;
    const focus=clamp(r.intent??0)*(1-.8*notice);
    const tired=clamp(r.load??0)*(1-.68*focus);
    const glance=clamp(r.turn??0,-1,1);
    const intro=r.intro ? (r.accent??0) : 0;
    const eye=E[0], brow=E[1], mouth=E[2], gaze=E[3], lip=E[4];

    // The eye nearest the impact shuts a little sooner. Keep both
    // eyelids and the corneal highlight on the same existing controls.
    const close=.76*blink+.14*flinch+.11*loss+.075*tired;
    eye.x=clamp(eye.x+(1-eye.x)*(close+.16*Math.max(0,this.side)));
    eye.y=clamp(eye.y+(1-eye.y)*(close+.16*Math.max(0,-this.side)));
    eye.z=clamp(eye.z+.4*flinch+.11*focus+.21*smile-.35*notice);
    eye.w=clamp(eye.w+.62*notice+.13*intro)*(1-.85*flinch)*(1-.65*eye.z);
    brow.x=clamp(brow.x+.48*notice+(warm ? .39:.25)*loss-.28*flinch-.14*focus,-1,1);
    brow.y=clamp(brow.y+.32*notice+.17*smile-.17*loss+.12*intro,-1,1);
    brow.z=clamp(brow.z+.41*flinch+.16*focus+(hot ? .34:.16)*loss-.18*smile,0,1.1);
    brow.w=clamp(brow.w+.12*glance-.20*this.side+sign*((play ? .28:.09)*smile+.14*intro),-.62,.62);

    // Restrain jaw travel on an authored shout. Different temperaments
    // favour a restrained smile, a call, a half-grin or a softer beam.
    const stretch=(warm ? .66:play ? .54:hot ? .28:.36)*smile;
    const air=(hot ? .35:warm ? .21:.09)*smile+.15*this.startle+.07*loss;
    const press=.22*flinch+.14*loss;
    mouth.x=clamp(mouth.x*(1-.22*impact)+air*(1-clamp(mouth.x)));
    mouth.z=clamp(mouth.z+stretch*(1-clamp(mouth.z))-(warm ? .46:.33)*loss-.11*flinch,-.85,1);
    mouth.w=clamp(mouth.w+.46*stretch-.13*loss-.19*notice,-.94,.92);
    lip.x=clamp(lip.x+.30*stretch+.14*recoil-.13*loss,-.85,.94);
    lip.y=clamp(lip.y+.21*stretch-press,-.85,.9);
    lip.w=clamp(lip.w+.39*flinch+(hot ? .18:.07)*focus);
    gaze.z=clamp(gaze.z+.38*flinch+.53*this.cheeks*gain+.16*smile);
    E[5].z=clamp(E[5].z+.26*loss+.13*recoil);
    // Preserve a slight expression between possessions. The nostrils
    // flare on inspiration, then the jaw sets a beat after the brow.
    const feel=r.feel;
    if(feel){
      const positive=clamp((feel.mood-.23)*1.30),tense=clamp((-feel.mood-.18)*1.36);
      const fatigue=feel.wear*(1-.72*focus);
      const airIn=.5+.5*Math.cos(r.breath);
      const idle=(1-focus)*(1-impact)*(1-notice);
      const rest=clamp(r.relax??0);
      const free=idle*(1-clamp(smile+loss))*(1-clamp(r.press??0));
      // A player recovering on the sideline can look farther away. Stay
      // on an explicit target when the eyes have already turned to it.
      const room=1-smooth(.18,.71,Math.max(Math.abs(gaze.x),Math.abs(gaze.y)));
      const look=free*(.31+.69*rest)*room;
      const clock=(r.time+r.phase)%((r.period??3.7)+1.27);
      const shift=look*scan(clock);
      const follow=look*scan(clock-.067);
      // Let the breath move from the nostrils into the jaw and lips, then
      // the cheeks. Leave room for authored smiles, shouts and pursed lips.
      const recovery=free*rest*clamp(.72*feel.wear+.52*r.load);
      const ease=recovery*(1-smooth(.14,.52,mouth.x+Math.abs(mouth.w)*.45));
      const out=ease*(r.airflow??0);
      const cheeks=ease*Math.max(0,-Math.cos(r.breath-.37));
      // A brief lip seal between occasional recovery breaths. Offset the
      // cycle by jersey number, retaining the same phase as the chest.
      const cycle=(r.breath+2*Math.PI*((feel.id??0)%3))%(6*Math.PI);
      const seal=ease*smooth(4.28,4.78,cycle)*(1-smooth(5.02,5.68,cycle));
      const set=clamp(.46*tense+.32*focus+.46*loss+.21*impact)*(1-mouth.x);
      const clench=set*(.62+.38*airIn);
      const droop=.082*cheeks+.041*Math.abs(follow);
      eye.x=clamp(eye.x+(.11*fatigue+droop)*(1-eye.x));
      eye.y=clamp(eye.y+(.10*fatigue+droop)*(1-eye.y));
      brow.x=clamp(brow.x+.082*recovery*(airIn-.5)+.065*Math.abs(follow),-1,1);
      brow.z=clamp(brow.z+.22*tense-.08*positive,0,1.1);
      brow.w=clamp(brow.w+sign*(.12*follow+.11*positive-.085*tense),-.62,.62);
      gaze.x=clamp(gaze.x+sign*.32*shift,-1,1);
      gaze.y=clamp(gaze.y-.18*fatigue-.12*tense*idle+.08*positive-.073*shift-.055*cheeks,-1,1);
      gaze.w+=.13*cheeks*clamp(1-gaze.w);
      mouth.x=clamp((mouth.x*(1-.46*clench)+.125*fatigue*(1-airIn)*(1-mouth.x))*(1-.89*seal));
      mouth.w=clamp(mouth.w-.14*out,-.94,.92);
      mouth.z=clamp(mouth.z+idle*(.19*positive-.145*tense),-.85,1);
      lip.x=clamp(lip.x-.14*clench-.083*seal,-.85,.94);
      lip.y=clamp(lip.y-.29*clench+.060*out-.14*seal,-.85,.90);
      lip.w=clamp(lip.w+(.34*r.load+.50*feel.wear)*airIn+.16*clench);
      E[5].z=clamp(E[5].z+.56*clench+.22*seal);
    }
    // Limit side travel separately from mouth opening. Keep the jaw
    // under the nose even if a smirk coincides with a shoulder hit.
    const room=1-.55*mouth.x;
    mouth.y=clamp(mouth.y,-.22*room,.22*room);
    lip.z=clamp(lip.z+sign*(play ? .19:.055)*smile+.07*this.side,-.35*room,.35*room);
  }
}
