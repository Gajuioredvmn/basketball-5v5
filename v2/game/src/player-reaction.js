import {MatchFeel} from './match-feel.js';
import {clamp, smooth, wrap} from './skel.js';

// One clock per player. Advance on simulation steps so an extra draw (a
// portrait, a reflection or a paused frame) cannot replay an effort cue.
export class PlayerReaction {
  constructor(id,temperament){
    // Match the player's existing character sheet. Timing and intensity
    // are independent of the RNG that decides passes and shot outcomes.
    this.feel=new MatchFeel(id);
    this.signature=temperament==='hot'?1:temperament==='joker'?2:
      temperament==='young'||temperament==='heart'?3:0;
    this.flair=(this.signature===0 ? .28 : .55)+.42*((id*37+13)%101)/100;
    this.notice=.042+.142*((id*23+7)%53)/52;
    this.phase=(id*.618033989%1)*6.283;
    this.period=3.32+(id*13%17)*.063;
    this.side=id%2?1:-1;
    this.delay=(id*17%11)*.043;
    this.target={x:0,y:0,z:0};
    this.intro=false;this.fresh=false;
    this.reset();
  }
  reset(){
    this.vx=this.vz=0;
    this.feel.reset();this.settle=this.pairReady=false;
    this.time=this.effort=this.load=this.press=this.release=this.focus=0;
    this.turn=this.lean=this.sway=this.raise=this.chest=this.nod=0;
    this.inhale=this.airflow=this.lag=this.dip=0;
    this.wasReleased=false;
    this.breath=this.phase;
    this.mode=null;
    this.age=this.accent=0;
    this.intent=this.ready=this.relax=this.impact=this.impactSide=0;
    this.stance=null;
    this.freePose=this.seated=false;
    this.clearPlay();
  }
  clearPlay(){
    this.joy=this.regret=this.surprise=0;
    this.playTime=this.playLife=this.valence=this.startle=0;
    this.acknowledge=null;
  }
  // A quick recognition, then a longer response. A second play can
  // interrupt one in progress without snapping back through a neutral face.
  react(value,startle,delay,life,teammate=null){
    this.feel.stepped=false;
    this.valence=value;
    this.startle=startle;
    this.playTime=-delay;
    this.playLife=life;
    this.acknowledge=teammate;
  }
  respond(dt){
    if(!this.playLife)return;
    const t=this.playTime+=dt, span=this.playLife;
    if(t<0)return;
    const start=smooth(0,.085,t)*(1-smooth(.10,.41,t));
    const hold=smooth(.045,.23,t)*(1-smooth(.34*span,span,t));
    const k=1-Math.exp(-dt*20);
    this.surprise+=(start*this.startle-this.surprise)*k;
    this.joy+=(hold*Math.max(0,this.valence)-this.joy)*k;
    this.regret+=(hold*Math.max(0,-this.valence)-this.regret)*k;
    if(t>span+.28)this.clearPlay();
  }
  step(p,dt,phase,ball,assignment,quarter=1){
    const A=p.A,an=A.an;
    const intro=phase==='title'||phase==='intro';
    // An ambient clip can keep "fresh" set until the next clip switch.
    // Reset only on the leading edge, otherwise breathing never advances.
    if((an.fresh && !this.fresh) || intro!==this.intro || dt>.25){
      if(intro!==this.intro || dt>.25)this.reset();
      else {
        this.dip=this.lag=this.impact=this.impactSide=0;
        this.release=0;this.wasReleased=false;
      }
      this.intro=intro;
      this.vx=p.vel.x;this.vz=p.vel.z;
    }
    this.fresh=an.fresh;
    if(!(dt>0))return;
    // A distant substitute can be stepped once every six frames.
    const elapsed=Math.min(dt,.25);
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
    const feel=this.feel;
    feel.tick(p,this,dt,phase,quarter,elapsed);
    this.breath+=dt*(6.283/this.period+2.32*this.load+1.07*feel.wear);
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
    this.respond(dt);
    this.impact=an.hit?.impact??0;
    this.impactSide=an.hit?.side??0;
    const live=phase==='live'||phase==='inbound';
    const receiving=ball.state==='pass' && ball.pass?.to===p;
    const chase=ball.state==='shot'||ball.state==='loose';
    const offBall=live && !A.bl.on && p.onCourt!==false && !p.fallen;
    const active=offBall?(receiving?1:chase ? .83 : p.guard ? .72 : p.cutting ? .66 : assignment ? .51 : .26):0;
    this.ready+=(active-this.ready)*(active>this.ready?fast:soft);
    const attention=Math.max(active,this.press,this.focus*.87,this.dip*.7,this.impact);
    this.intent+=(attention-this.intent)*(attention>this.intent?fast:soft);
    this.seated=!!A.seat;
    // Opening clips carry look metadata even when their hands are free.
    const ambient=intro && p.cel?.full && an.act?.amb;
    this.freePose=!(A.bl.on || A.rim || A.fold || A.fw>.02 || A.hook?.[0] || A.hook?.[1] ||
      A.reach?.[0] || A.reach?.[1] || A.rw?.[0]>.05 || A.rw?.[1]>.05 || A.hd ||
      p.dunk || p.unhook || p.post || p.follow || (p.cel && !ambient) || p.fallen || p.pairing || act ||
      an.act && (!an.act.amb || an.act.c?.b!=null) || an.pin || an.fall || an.airH>.02 ||
      an.bq || receiving);
    this.pairReady=!!p.pairing?.bump && p.pairing.st===2 && !live;
    this.settle=(phase==='dead'||phase==='over'||phase==='break'||phase==='timeout'||phase==='practice') &&
      !receiving && !A.bl.on && !A.rim && !A.fold && !p.fallen && !p.pairing && !p.screening &&
      !p.dunk && !p.follow && !p.post && !act && !A.reach?.[0] && !A.reach?.[1] && !A.near?.length;
    const quiet=this.freePose && (intro || phase==='dead' || phase==='timeout' ||
      phase==='break' || phase==='over' || this.seated);
    this.relax+=((quiet?1-smooth(.12,1.5,speed):0)-this.relax)*(quiet?soft:fast);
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
      // Acknowledge the shooter or the passer just after a score.
      // Explicit conversation partners and active play retain their gaze.
      const mate=this.acknowledge;
      if(mate && phase==='dead' && this.joy>.01 && this.freePose && !p.chat && !p.lookQ){
        const dx=mate.pos.x-p.pos.x,dz=mate.pos.z-p.pos.z;
        const front=dx*Math.sin(an.root.yaw)+dz*Math.cos(an.root.yaw);
        if(front>.2 && dx*dx+dz*dz<81){
          const w=smooth(.06,.43,this.joy),point=this.target;
          point.x=gaze.x+(mate.pos.x-gaze.x)*w;
          point.z=gaze.z+(mate.pos.z-gaze.z)*w;
          point.y=gaze.y+((mate.H??1.93)*.93-gaze.y)*w;
          A.look=point;
        }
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

// Dispatch from the actual referee / scoring event. The bench reacts later,
// while a defender and the passer read the result almost immediately.
export function reactToPlay(roster,kind,player,info){
  const goal=kind==='score', end=kind==='end', ft=kind==='ft';
  const team=end?info.win:info.team??player?.team;
  if(team==null)return;
  const big=end || info.big;
  for(const squad of roster)for(const p of squad){
    const r=p.A?.an?.reaction;
    if(!r || p.hidden)continue;
    const mine=p===player, same=p.team===team, bench=!p.onCourt;
    const wait=mine ? .014:r.notice+(bench ? .115:0);
    r.feel.play(kind,mine,goal && p===info.asst,p===info.on,info.made);
    if(goal || end || ft && info.made){
      const assist=p===info.asst;
      const gain=(ft ? .62:big?1:.87)*(.76+.24*r.flair);
      const value=same?(mine||end?1:assist ? .88:bench ? .8:.62):end?-.94:bench?-.32:-.51;
      const partner=goal && same?(mine?info.asst:player):null;
      r.react(value*gain,(big ? .85:.43)*gain,wait,ft ? .87:end?2.5:big?1.76:1.28,partner);
    }else if(kind==='miss'||ft){
      // The rebound is live. A miss is most visible on the shooter.
      if(mine)r.react(-.92,.39,.045,1.28);
      else if(same && bench)r.react(-.42,.22,wait,.89);
    }else if(kind==='steal'||kind==='block'){
      if(mine)r.react(.64,.54,.015,.98);
      else if(p===info.on)r.react(-.73,1,.01,.99);
      else if(bench)r.react(same ? .48:-.24,.51,wait,1.09);
    }else if(kind==='foul'||kind==='viol'){
      if(mine)r.react(-.8,.88,.034,1.57);
      else if(p===info.on)r.react(-.36,.67,.026,1.05);
    }
  }
}
