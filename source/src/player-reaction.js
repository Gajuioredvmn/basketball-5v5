import {clamp, smooth, wrap} from './skel.js';

// One clock per player. Advance on simulation steps so an extra draw (a
// portrait, a reflection or a paused frame) cannot replay an effort cue.
export class PlayerReaction {
  constructor(id){
    this.phase=(id*.618033989%1)*6.283;
    this.period=3.32+(id*13%17)*.063;
    this.side=id%2?1:-1;
    this.delay=(id*17%11)*.043;
    this.target={x:0,y:0,z:0};
    this.reset();
  }
  reset(){
    this.time=this.effort=this.load=this.press=this.release=this.focus=0;
    this.turn=this.lean=this.sway=this.raise=this.chest=this.nod=0;
    this.inhale=this.airflow=this.lag=this.dip=0;
    this.wasReleased=false;
    this.breath=this.phase;
    this.mode=null;
    this.age=this.accent=0;
  }
  step(p,dt,phase,ball,assignment){
    const A=p.A,an=A.an;
    const intro=phase==='title'||phase==='intro';
    // An ambient clip can keep "fresh" set until the next clip switch.
    // Reset only on the leading edge, otherwise breathing never advances.
    if((an.fresh && !this.fresh) || intro!==this.intro || dt>.25){
      this.reset();
      this.intro=intro;
      this.vx=p.vel.x;this.vz=p.vel.z;
    }
    this.fresh=an.fresh;
    if(!(dt>0))return;
    dt=Math.min(dt,.1);
    this.time+=dt;
    const act=p.action;
    const shot=act==='shoot'||act==='layup'||act==='ftshoot'||act==='dunk'||act==='dunkcatch';
    const exert=act==='block'||act==='rebound'||act==='steal'||act==='move'||p.post;
    const lettingGo=shot && !!(p.released || p.dunk?.slam);
    if(lettingGo && !this.wasReleased)this.release=1;
    this.wasReleased=lettingGo;
    const hard=shot && !lettingGo || exert;
    const vx=p.vel.x,vz=p.vel.z,speed=Math.sqrt(vx*vx+vz*vz);
    const old=Math.sqrt(this.vx*this.vx+this.vz*this.vz);
    const brake=clamp((old-speed)/(dt*13))*smooth(.8,3.2,old);
    this.vx=vx;this.vz=vz;
    const fast=1-Math.exp(-dt*13),soft=1-Math.exp(-dt*6);
    this.dip+=(brake-this.dip)*(brake>this.dip?fast:soft);
    this.lag+=(this.dip-this.lag)*soft;
    const work=clamp(speed*.118+(hard ? .48 : 0)+this.dip*.32);
    this.effort+=(work-this.effort)*(1-Math.exp(-dt*(work>this.effort?4.8:1.15)));
    this.press+=((hard?1:0)-this.press)*(hard?fast:soft);
    this.focus+=((shot || p.guard || p.drib ? 1:0)-this.focus)*soft;
    this.release*=Math.exp(-dt*4.8);
    this.load+=(clamp(this.effort+.72*(1-(p.sta??1)))-this.load)*soft;
    this.breath+=dt*(6.283/this.period+2.32*this.load);
    this.inhale=Math.sin(this.breath);
    this.airflow=Math.max(0,-Math.cos(this.breath))*(1-this.press);
    // A brief accent, followed by recovery. A title pose can last several
    // seconds, but the athlete should not shout through that whole pose.
    const mode=an.ov?.variant??an.act?.c??act;
    const accent=mode!==this.mode && (this.mode==null || an.ov?.variant || act);
    this.age=accent?0:this.age+dt;
    this.mode=mode;
    const t=this.age-this.delay;
    this.accent=smooth(.035,.26,t)*(1-smooth(.34,.95,t));
    const gaze=A.look;
    let turn=0;
    if(gaze && !act && !p.post && !p.cel){
      // Players track the handler's torso between bounces. A help defender
      // glances at his own assignment before looking back to the ball.
      const h=ball.holder;
      if(phase==='live' && h && h!==p && !p.chat && !p.lookQ && !p.pairing && !h.action){
        const point=this.target;
        const watch=assignment && assignment!==h && !p.guard;
        const scan=watch?smooth(.69,.96,Math.sin(this.time*2.48+this.phase)):0;
        point.x=h.pos.x+.31*(gaze.x-h.pos.x)+scan*(watch?assignment.pos.x-h.pos.x:0);
        point.z=h.pos.z+.31*(gaze.z-h.pos.z)+scan*(watch?assignment.pos.z-h.pos.z:0);
        point.y=1.37+(gaze.y-1.1)*.14+scan*.14;
        A.look=point;
      }
      if(intro && !A.bl.on && !A.hd){
        // Briefly acknowledge the adjacent player between introductions.
        const u=(this.time+this.phase)%(this.period+1.15);
        const glance=this.side*smooth(.48,.70,u)*(1-smooth(1.05,1.39,u));
        if(glance){
          const scale=.43*glance;
          const x=gaze.x-p.pos.x,z=gaze.z-p.pos.z;
          const point=this.target;
          point.x=gaze.x+z*scale;
          point.y=gaze.y-.055*Math.abs(glance);
          point.z=gaze.z-x*scale;
          A.look=point;
        }
      }
      const x=A.look.x-p.pos.x,z=A.look.z-p.pos.z;
      if(x*x+z*z>.09){
        const d=wrap(Math.atan2(x,z)-an.root.yaw);
        turn=clamp(d,-1,1)*(1-smooth(1.9,2.85,Math.abs(d)));
      }
    }
    this.turn+=(turn-this.turn)*soft;
    const free=!A.bl.on && !p.dunk && !A.rim && !act && !p.follow && !p.post && !A.seat;
    const relaxed=free?(1-.62*smooth(.5,4,speed)):0;
    this.lean+=(relaxed-this.lean)*fast;
    // The sternum leads the clavicles. The head settles slightly later
    // after deceleration. All rotations are local and precede foot IK.
    this.chest=this.lean*(-(.017+.017*this.load)*this.inhale+.096*(this.dip-.55*this.lag));
    this.raise+=((this.inhale*(.022+.019*this.load)+.036*this.dip)*this.lean-this.raise)*soft;
    this.sway=this.lean*(.026*Math.sin(this.breath*.72+this.phase)+.025*this.turn);
    this.nod=.057*(this.lag-this.dip)+.012*this.inhale*this.lean;
    if(intro)this.nod+=.062*(this.accent-smooth(.37,.64,t)*(1-smooth(.68,.99,t)));
  }
}
