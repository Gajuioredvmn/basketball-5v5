import {Responses} from './response-book.js';
import {clamp,smooth,len2} from './skel.js';

// Presentation memory lives on the athlete, not the on-court slot.
// Neither the shot probabilities nor the random stream depend on it.
export class MatchFeel {
  constructor(id){
    this.id=id;
    this.responses=new Responses(id);
    // Individual reservoirs in garment order: neckline, underarms, torso,
    // waistband. The state stays with the player through substitutions.
    this.cloth=new Float32Array(4);
    this.reset();
  }
  reset(){
    this.run=0;
    this.cloth.fill(0);
    this.responses.reset();
    this.confidence=this.mood=this.wear=this.wet=0;
    this.age=100;
    this.lastHabit='';this.apology=null;this.apologyLife=0;
    this.habits=this.pairCount=0;
    this.rest=0;
    this.drop=this.travel=this.rock=this.pair=this.lean=0;
    this.stepped=false;
  }
  play(kind,mine,assist,against,made){
    const shot=mine && (kind==='score'||kind==='miss'||kind==='ft');
    const win=kind==='score'||kind==='ft' && made;
    let change=0;
    if(shot){
      const direction=win?1:-1;
      this.run=clamp((this.run*direction>0?this.run:0)+direction,-5,5);
      change=(win?.28:-.24)*(kind==='ft'?.62:1)*(1+.17*(Math.abs(this.run)-1));
    }else if(assist)change=.17;
    else if(kind==='block'||kind==='steal')change=mine?.23:against?-.23:0;
    else if(mine && (kind==='viol'||kind==='foul'))change=-.19;
    if(change){
      if(this.confidence*change<0)this.confidence*=.52;
      this.confidence=clamp(this.confidence+change,-1,1);
      this.age=0;
    }
  }
  tick(p,r,dt,phase,quarter,elapsed=dt){
    const live=phase==='live',bench=p.onCourt===false;
    this.age+=dt;
    this.responses.cool(elapsed);
    if(this.age>45)this.run=0;
    const tired=1-(p.sta??1);
    const activity=live && !bench ? clamp(.42*r.effort+.55*tired+.09*Math.max(0,quarter-1)) : 0;
    this.wear+=dt*(activity-this.wear)*(activity>this.wear?.30:bench?.065:.018);
    // Solo play has no game clock. React to actual movement without
    // introducing fatigue or changing match reactions in training.
    const solo=phase==='practice'||phase==='contest3'||phase==='contestD';
    const sweat=bench?0:live?clamp(.09+.77*r.effort+.54*this.wear+.32*tired):solo?.97*r.effort:0;
    this.wet+=elapsed*(sweat-this.wet)*(sweat>this.wet?.21:bench?.035:.012);
    // Only exertion feeds new moisture. Moisture already in the yoke
    // wicks down into the shirt, then into the waistband. Cloth dries
    // more slowly than skin, even on the bench or during a whistle.
    const w=this.cloth;
    const contact=clamp((this.wet-.12)*1.24)*clamp(sweat*2.8);
    const dry=bench?.015:.007;
    const collar=clamp(contact*1.07), pits=clamp(contact*1.18);
    const trunk=.53*contact+.29*w[0]+.18*w[1];
    const belt=.31*contact+.57*w[2];
    w[0]+=elapsed*(collar-w[0])*(collar>w[0]?.16:dry);
    w[1]+=elapsed*(pits-w[1])*(pits>w[1]?.21:.79*dry);
    w[2]+=elapsed*(trunk-w[2])*(trunk>w[2]?.108:.87*dry);
    w[3]+=elapsed*(belt-w[3])*(belt>w[3]?.074:.67*dry);
    this.confidence*=1-dt*(bench?.024:.012);
    this.mood+=dt*3.8*(this.confidence-this.mood);
    this.pair=p.pairing?.pulse||0;
    this.lean=p.pairing?.lean||0;
    this.rest=Math.max(0,this.rest-dt);
  }
  // Dead-ball reactions have their own support foot. Never steal a
  // plant from a landing, pivot, catch, screen, or active ball action.
  feet(a,r,dt){
    const group=r.pairReady;
    const free=r.settle && (r.freePose || a.ov?.variant) && !a.act && !r.seated;
    const ok=(free||group) && !a.air && !a.pin && !a.pvOn && !a.bq && !a.over &&
      !a.landing && !a.fall && (!a.hit || group) && !a.airH && len2(a.sim.vx,a.sim.vz)<(group?1.1:.72);
    const t=r.playTime;
    const rise=ok && !group ? r.joy : 0;
    const loss=ok && !group ? r.regret : 0;
    const pop=rise*(.71+.38*r.flair+.14*this.mood);
    const k=a.k,sign=r.side;
    const w=Math.min(1,dt*13);
    const bounce=ok?this.pair:0;
    this.rock+=w*((rise+loss)*(.8+.2*r.flair)-this.rock);
    const coil=smooth(0,.17,t)*(1-smooth(.19,.4,t));
    const land=smooth(.38,.51,t)*(1-smooth(.55,.83,t));
    const dip=pop*(.079*coil+.050*land)+loss*(.066+.022*this.wear);
    this.drop+=w*(dip+(ok?(r.relax*this.wear*.023+Math.max(0,-bounce)*.040):0)-this.drop);
    this.travel+=w*(pop*smooth(.17,.42,t)*(1-smooth(.7,1.45,t))-this.travel);
    if(!ok && (a.air||a.airH||a.act||a.pin||a.pvOn||a.bq)){
      this.drop=this.travel=this.rock=0;
      return;
    }
    const [left,right]=a.feet;
    // First move over the planted foot, then open the base on the
    // accent. F.st uses the same floor arc as a contact recovery.
    if(ok && !group && !this.stepped && t>.13 && t<.42 && pop>.38 &&
      left.lock && right.lock && !left.st && !right.st){
      const f=sign>0?left:right;
      const lateral=.080*k,forward=(.108+.035*r.flair)*k;
      const s=Math.sin(a.root.yaw),c=Math.cos(a.root.yaw);
      f.lock=false;
      f.st={x:f.lx,z:f.lz,t:0,T:.235,h:.061*k,
        catchX:s*forward+c*sign*lateral,catchZ:c*forward-s*sign*lateral};
      this.stepped=true;
    }
    const slide=sign*(.063*this.travel-.038*this.rock*(1-smooth(.21,.39,t)));
    const reach=.043*this.travel+(ok?Math.max(0,bounce)*.026:0);
    const s=Math.sin(a.root.yaw),c=Math.cos(a.root.yaw);
    a.b.root[0]+=k*(c*slide+s*reach);
    a.b.root[2]+=k*(-s*slide+c*reach);
    a.b.root[1]-=k*this.drop;
  }
}

// Rotate through a player's own repertoire. A shoe adjustment requires
// enough time for the entire crouch and return before the next live ball.
const rituals=['hSweat','hWrist','hAir','hNose','hShake','gDrop','fLace','hBrow','hTuck','hShorts','fSole','hCollar'];
export function habit(p,options,db,history,list,personal){
  const r=p.A?.an?.reaction,m=r?.feel;
  if(!m || m.rest>0 || r.intro || p.pairing || p.chat || p.emo || p.cel || p.post || !options.T)return null;
  const n=m.habits,hot=m.wet>.44||m.wear>.34;
  const first=m.id*7+Math.floor(m.id/10)+n*5;
  for(let i=0;i<rituals.length+personal.length;i++){
    const j=first+i;
    const key=i===0 && hot ? (n%2?'hBrow':'hSweat') :
      i===0 && m.mood<-.23 ? 'gDrop' :
      i<personal.length ? personal[j%personal.length] : rituals[j%rituals.length];
    const c=db.by[key];
    if(!c || key===m.lastHabit || history.includes(key) || list.includes(key))continue;
    if(options.move && (c.j?.full || key.startsWith('f') || key==='gDrop'))continue;
    if(c.l/30>options.T+.12 || key==='fLace' && options.T<6)continue;
    return key;
  }
  return null;
}
