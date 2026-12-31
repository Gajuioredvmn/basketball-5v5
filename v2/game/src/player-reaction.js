import {MatchFeel} from './match-feel.js';
import {B,clamp, smooth, wrap} from './skel.js';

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
    this.lastTeam=this.changeAge=-1;
    this.watch=this.brace=this.bank=0;
    this.catchAge=-1;
    this.catchX=this.catchZ=this.catchStrength=this.receive=0;
    this.feel.reset();this.settle=this.pairReady=false;
    this.time=this.effort=this.load=this.press=this.release=this.focus=0;
    this.turn=this.lean=this.sway=this.raise=this.chest=this.nod=0;
    this.inhale=this.airflow=this.lag=this.dip=0;
    this.wasReleased=false;
    this.breath=this.phase;
    this.mode=null;
    this.age=this.accent=0;
    this.intent=this.ready=this.relax=this.impact=this.impactSide=0;
    this.stance=this.board=null;
    this.freePose=this.seated=false;
    this.clearPlay();
  }
  clearPlay(){
    this.joy=this.regret=this.surprise=0;
    this.playTime=this.playLife=this.valence=this.startle=0;
    this.acknowledge=null;
    this.exchange=null;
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
  // Wait for the rebound with the elbows below the shoulders. Use only
  // visible flight and actual spacing, never the predetermined outcome.
  // This is the last arm priority, below a grab, tip, loose ball or screen.
  prepareRebound(p,ball,range,s,c,dt){
    const A=p.A,an=A.an;
    if(range>=3.8 || p.onCourt===false || p.fallen || p.cel || p.pairing || p.post || p.follow ||
       A.bl.on || A.rim || A.fold || A.seat || an.act || an.ov || an.pin || an.air || an.fall ||
       an.over || an.bq || ball.shot.kind==='dunk')return null;
    // One pair of reusable targets. The arm solver already eases their
    // influence in and out. Don't keep an outgoing target on a new play.
    const r=this.board ??= {targets:[{n:[0,.25,0]},{n:[0,.25,0]}]};
    const shot=ball.shot;
    if(r.shot!==shot || an.fresh || this.time-r.time>.13){
      r.shot=shot;r.side=r.box=r.brace=r.rise=r.age=0;
    }
    r.time=this.time;r.age+=dt;
    const P=A.body.P,k=A.k;
    const dx=ball.pos.x-p.pos.x,dz=ball.pos.z-p.pos.z;
    const near=1-smooth(1.35,4.45,Math.sqrt(dx*dx+dz*dz));
    const downhill=smooth(.25,3.1,-ball.vel.y);
    const high=smooth(1.35,2.22,ball.pos.y);
    // Rising ball, contact at the back, then extend toward the descent.
    // Low caroms belong to the existing loose-ball reach.
    const lift=near*downhill*high;
    let contact=0,shoulder=0;
    const man=p.boxing;
    if(man && !(man.beatBoxT>0) && !man.fallen && !(man.jy>.08)){
      const x=man.pos.x-p.pos.x,z=man.pos.z-p.pos.z;
      contact=(1-smooth(.42,1.17,x*x+z*z))*smooth(.04,.44,-x*s-z*c);
      shoulder=clamp((x*c-z*s)*2.5,-1,1);
    }
    const side=clamp((dx*c-dz*s)*.82,-1,1);
    const follow=1-Math.exp(-dt*14);
    r.side+=((side*near+this.side*.16*(1-near))-r.side)*follow;
    r.box+=(contact*(1-.75*lift)-r.box)*follow;
    r.brace+=(r.box*shoulder-r.brace)*follow;
    r.rise+=(lift-r.rise)*follow;
    const inside=1-smooth(2.5,3.8,range);
    // Use time in position as well as flight time. An athlete arriving
    // late still has to gather, including after a missed final free throw.
    const read=smooth(.015+this.notice*.33,.16+this.notice*.47,r.age);
    const load=read*inside*(1-.72*this.impact);
    r.weight=load;
    for(let h=0;h<2;h++){
      const sign=h?-1:1,i=3*(h?B.RArm:B.LArm),target=r.targets[h];
      const lead=sign*r.side;
      const span=(.105+.048*r.box+.034*lead)*k*sign;
      const reach=(.284-.066*r.box+.082*r.rise+.031*lead)*k;
      const height=(-.187+.067*this.flair-.081*r.box+.404*r.rise+.092*lead)*k;
      // Read the airborne ball from the moving shoulder. On the first
      // box-out step the chest can travel farther than the forearm.
      target.anchor=i;
      target.dx=c*span+s*reach;
      target.dy=height;
      target.dz=-s*span+c*reach;
      target.x=P[i]+target.dx;
      target.z=P[i+2]+target.dz;
      target.y=P[i+1]+height;
      target.w=load*(.59+.17*r.rise+.065*lead+.073*r.box);
      target.hl=.076-.043*r.rise;
      // While sealing, the palms face out. Present the pads to the
      // descending ball, leading a little with the nearer hand.
      const cup=target.cup=r.rise*(.90+.10*lead);
      const inward=.35+.31*cup,up=.25+.22*cup;
      const front=Math.sqrt(1-inward*inward-up*up);
      target.n[0]=s*front-c*sign*inward;
      target.n[1]=up;
      target.n[2]=c*front+s*sign*inward;
    }
    return r.targets;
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
    // giveBall clears the velocity on possession. Keep the last relative
    // velocity in court space, but only react if this receiver gets the ball.
    if(offBall && receiving && ball.vel && !ball.pass.lob && !ball.pass.hand){
      this.catchX=ball.vel.x-vx;this.catchZ=ball.vel.z-vz;
      this.catchAge=this.receive=0;
    }else if(this.catchAge>=0){
      if(!live || ball.state!=='held' || ball.holder!==p || p.onCourt===false ||
         p.fallen || p.post || (act && act!=='shoot') || lettingGo || an.air || an.pin){
        this.catchAge=-1;this.receive=0;
      }else{
        if(this.catchAge===0){
          const v=Math.sqrt(this.catchX*this.catchX+this.catchZ*this.catchZ);
          this.catchStrength=smooth(2,15,v);
          this.catchX/=Math.max(1,v);this.catchZ/=Math.max(1,v);
        }
        const age=this.catchAge+=dt;
        this.receive=this.catchStrength*smooth(0,.085,age)*(1-smooth(.105,.30,age));
        if(age>=.30)this.catchAge=-1;
      }
    }
    // An outlet on the far wing tracks the ball without assuming the
    // same catch pose as an interior player about to contest the rebound.
    let pursuit=.83;
    if(chase && offBall && ball.pos){
      const x=ball.pos.x-p.pos.x,z=ball.pos.z-p.pos.z;
      pursuit-=.51*smooth(7,42,x*x+z*z);
    }
    // A tipped ball is still unclaimed. React to a change of direction
    // only once the other team has secured it, never to the planned pass.
    const h=ball.holder;
    if(phase!=='live' || p.onCourt===false)this.lastTeam=this.changeAge=-1;
    else if(h?.team!=null){
      if(this.lastTeam!==-1 && this.lastTeam!==h.team)this.changeAge=-this.notice;
      this.lastTeam=h.team;
    }
    let switchPlay=0;
    if(this.changeAge!==-1){
      const t=this.changeAge+=dt;
      switchPlay=smooth(0,.092,t)*(1-smooth(.115,.43,t));
      if(t>=.43)this.changeAge=-1;
    }
    // Both countdowns can overshoot zero on the last running step.
    const cut=(p.cutting>0 || p.vcutT>0) && (!h || h.team===p.team);
    const tracking=offBall && phase==='live' && h!==p && !receiving && !act && !p.post &&
      !p.cel && !p.follow && !p.pairing && !p.screening && !p.chat && !p.lookQ &&
      !p.dunk && !p.unhook && !A.rim && !A.seat && !A.fold && !A.hd &&
      !an.pin && !an.air && !an.fall && !an.bq && !an.over && !an.ov;
    const read=tracking && !an.act;
    let scan=0,brace=0,side=0,lead=0;
    const mark=read && h && !h.action && assignment && assignment!==h && assignment.pos;
    if(read){
      brace=switchPlay;
      if(mark){
        // Help defenders need both the ball and their man. A cut calls
        // for a longer shoulder check, a drive at us cuts it short.
        const x=mark.x-p.pos.x,z=mark.z-p.pos.z;
        const u=h.pos.x-p.pos.x,v=h.pos.z-p.pos.z;
        const near=smooth(2.5,11,u*u+v*v);
        const moving=assignment.vel?smooth(1,13,assignment.vel.x**2+assignment.vel.z**2):0;
        const threat=Math.max(moving,assignment.cutting>0 ? .96:0)*(1-smooth(12,50,x*x+z*z));
        const glance=smooth(.6,.96,Math.sin(this.time*2.48+this.phase));
        // Angular mixing keeps a close cutter visible across a long
        // diagonal pass. Avoid turning through the back of the neck.
        const theta=wrap(Math.atan2(u,v)-an.root.yaw);
        const phi=wrap(Math.atan2(x,z)-an.root.yaw);
        const view=smooth(.04,.32,x*x+z*z)*
          (1-smooth(1.85,2.85,Math.max(Math.abs(theta),Math.abs(phi))));
        scan=(.17+.42*threat+.3*glance)*near*(1-switchPlay)*view*clamp(phi-theta,-1.55,1.55);
        brace=Math.max(brace,.63*threat*near);
      }else if(h && cut && h.team===p.team){
        // Check the passing window over the inside shoulder while running.
        brace=Math.max(brace,.68*smooth(.4,3.4,speed));
        side=clamp((h.pos.x-p.pos.x)*vz-(h.pos.z-p.pos.z)*vx,-4,4)*.25;
      }else if((ball.state==='pass' || ball.state==='loose') && ball.pos && ball.vel){
        // Follow the next fraction of visible flight. Only players in the
        // lane brace for a deflection, and not under a high lob.
        const x=ball.pos.x-p.pos.x,z=ball.pos.z-p.pos.z;
        const dx=ball.vel.x-vx,dz=ball.vel.z-vz;
        const t=clamp(-(x*dx+z*dz)/(dx*dx+dz*dz+.01),0,.27);
        const u=x+dx*t,v=z+dz*t;
        const height=1-smooth(1.9,2.7,ball.pos.y);
        const lane=(1-smooth(.42,4.84,u*u+v*v))*height;
        const loose=ball.state==='loose';
        brace=lane*(loose?1:.89*smooth(0,.09,t));
        lead=brace*Math.min(.078,t);
        side=clamp(u*Math.cos(an.root.yaw)-v*Math.sin(an.root.yaw),-1,1);
      }
    }
    // Eyes lead the ribs. Limit the extra weight shift when another body
    // is close or an arm solver has already taken over the reach.
    this.watch+=(scan-this.watch)*fast;
    const clear=read && !A.reach?.[0] && !A.reach?.[1];
    const room=clear && !A.near?.length;
    const load=room?brace*(1-this.impact)*(.73+.27*this.flair):0;
    // Decay across the 1.5 m neighbour threshold. Cutting the lean to
    // zero there would snap the ribs back before contact actually occurs.
    this.brace+=(load-this.brace)*(!room || load>this.brace?fast:soft);
    this.bank+=(load*side-this.bank)*(room?soft:fast);
    let active=offBall?(receiving?1:chase ? pursuit : p.guard ? .72 : cut ? .66 : assignment ? .51 : .26):0;
    if(room)active=Math.max(active,.89*load);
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
      if(tracking && h && !h.action){
        const point=this.target;
        point.x=h.pos.x+.31*(gaze.x-h.pos.x);
        point.z=h.pos.z+.31*(gaze.z-h.pos.z);
        point.y=1.37+(gaze.y-1.1)*.14;
        if(read && Math.abs(this.watch)>.001){
          const x=point.x-p.pos.x,z=point.z-p.pos.z;
          const sn=Math.sin(this.watch),cs=Math.cos(this.watch);
          point.x=p.pos.x+cs*x+sn*z;
          point.z=p.pos.z+cs*z-sn*x;
          point.y+=Math.abs(this.watch)*.09;
        }
        A.look=point;
      }else if(lead>0){
        const point=this.target;
        point.x=gaze.x+ball.vel.x*lead;
        point.z=gaze.z+ball.vel.z*lead;
        point.y=gaze.y;
        A.look=point;
      }
      // Acknowledge the shooter or the passer just after a score.
      // Explicit conversation partners and active play retain their gaze.
      const mate=this.acknowledge;
      if(mate && !this.exchange && phase==='dead' && this.joy>.01 && this.freePose && !p.chat && !p.lookQ){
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
    this.raise+=((this.inhale*(.022+.019*this.load)+.036*this.dip)*this.lean+
      (clear ? .029*this.brace : 0)-this.raise)*soft;
    this.sway=this.lean*(.026*Math.sin(this.breath*.72+this.phase)+.025*this.turn);
    this.nod=.057*(this.lag-this.dip)+.012*this.inhale*this.lean;
    if(clear){
      this.chest+=.054*this.brace;
      this.sway-=.052*this.bank;
    }
    const b=this.board;
    if(b && b.weight){
      if(!offBall || !chase || act || b.shot!==ball.shot ||
         A.reach?.[0]!==b.targets[0] || A.reach[1]!==b.targets[1]){
        b.shot=null;
        // A dead ball can end the seal before the opponent has moved.
        // Ease out with the arms, unless a new clip or reach owns them.
        b.weight=act || A.bl.on || an.pin || an.fall || A.reach?.[0] ||
          A.reach?.[1] || an.fresh ? 0 : b.weight*(1-fast);
        if(b.weight<.001)b.weight=0;
      }
    }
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
