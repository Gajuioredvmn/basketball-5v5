import {clamp} from './skel.js';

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
      const glanceBeat=clamp((Math.sin(.71*r.breath+r.phase)-.50)*2)*idle;
      const set=clamp(.46*tense+.32*focus+.46*loss+.21*impact)*(1-mouth.x);
      const clench=set*(.62+.38*airIn);
      eye.x=clamp(eye.x+.11*fatigue*(1-eye.x));
      eye.y=clamp(eye.y+.10*fatigue*(1-eye.y));
      brow.z=clamp(brow.z+.22*tense-.08*positive,0,1.1);
      brow.w=clamp(brow.w+sign*(.12*glanceBeat+.11*positive-.085*tense),-.62,.62);
      gaze.x=clamp(gaze.x+sign*.16*glanceBeat,-1,1);
      gaze.y=clamp(gaze.y-.18*fatigue-.12*tense*idle+.08*positive,-1,1);
      mouth.x=clamp(mouth.x*(1-.46*clench)+.125*fatigue*(1-airIn)*(1-mouth.x));
      mouth.z=clamp(mouth.z+idle*(.19*positive-.145*tense),-.85,1);
      lip.x=clamp(lip.x-.14*clench,-.85,.94);
      lip.y=clamp(lip.y-.29*clench,-.85,.90);
      lip.w=clamp(lip.w+(.34*r.load+.50*feel.wear)*airIn+.16*clench);
      E[5].z=clamp(E[5].z+.56*clench);
    }
    // Limit side travel separately from mouth opening. Keep the jaw
    // under the nose even if a smirk coincides with a shoulder hit.
    const room=1-.55*mouth.x;
    mouth.y=clamp(mouth.y,-.22*room,.22*room);
    lip.z=clamp(lip.z+sign*(play ? .19:.055)*smile+.07*this.side,-.35*room,.35*room);
  }
}
