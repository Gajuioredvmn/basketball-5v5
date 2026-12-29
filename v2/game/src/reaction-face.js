import {clamp,smooth} from './skel.js';

// A habitual first movement for each permanent actor in response-book.
// Keep it independent of the outcome. A tightened jaw or a lifted brow
// can precede both an objection and a cheer without reversing the emotion.
const anticipation=[
  {sq:.16,bi:-.12,cr:.12},  // 3 studies the play
  {as:.26,ck:.14,gx:.13},   // 11 lifts one brow
  {nw:.30,fu:.23,ur:.12},   // 7 flares the nostrils
  {wd:.21,jw:.11,bo:.12},   // 23 speaks up
  {cr:.25,ll:-.16,lid:.09}, // 34 sets his jaw
  {as:-.24,sm:-.13,sq:.14},
  {lid:.16,co:-.13,cr:.12},
  {bi:.21,ck:.18,wd:.12},
  {gx:-.23,gy:.12,sq:.12},
  {bo:.21,bi:.16,jw:.10},
  {sm:.17,as:.18,lid:.13},
  {ll:-.19,ur:-.15,sq:.13},
  {fu:.29,bi:-.19,nw:.14},
  {gx:.19,as:-.16,bo:.12},
  {cr:.21,nw:.24,bi:-.12},
  {wd:.28,bo:.18,jw:.06},
  {ck:.21,sq:.17,sm:-.10},
  {bi:.23,co:-.17,gy:.08},
  {gy:-.27,lid:.13,cr:.09},
  {bi:-.22,cr:.18,fu:.15},
  {ck:.17,lid:.10,sm:.09},  // 204 softens before he speaks
  {lid:.17,as:.27,jw:.12,sm:.15},
  {cr:.27,ll:-.12,gy:-.13,bi:-.09},
  {pf:.24,ck:.20,bo:.14},
  {lid:.27,bi:.14,co:-.08},
  {wd:.33,bo:.21,ck:.15},
  {gy:-.21,ll:-.14,bi:.17},
  {nw:.33,ur:.18,as:-.21},
  {sq:.20,ck:.15,cr:.13},
  {pf:.29,sm:-.17,bo:.17},
  {sq:.27,lid:.12,gx:-.11}, // 302 narrows his eyes first
  {jw:.24,wd:.15,fu:.12},
  {cr:.31,ll:-.21,nw:.13},
  {co:-.19,sm:.12,bi:.14},
  {lid:.21,cr:.05,ll:-.10},
  {as:.33,ck:.11,gy:-.10},
  {bi:.12,sm:.08,sq:.23,co:-.10},
  {fu:.22,wd:.26,bo:-.12},
  {ur:.27,gx:.22,co:-.12},
  {pf:.18,cr:.20,ur:.14,jw:-.05},
  {bi:.27,sm:.14,ck:.09},   // 412 leans in with raised inner brows
  {lid:.19,as:.15,cr:.17},
  {wd:.18,ck:.28,jw:.13},
  {sq:.12,gy:-.18,co:.10},
  {ll:-.23,sq:.18,cr:.08},
  {as:.21,sm:.23,gx:-.17},
  {bo:.26,gy:-.15,ll:-.08},
  {nw:.27,cr:.27,sq:.11},
  {as:-.29,ur:.13,sq:.20},
  {ck:.25,pf:.15,bi:.10},
  {bo:.17,sm:.21,wd:.10},   // 505 lights up
  {lid:.36,jw:.07,ck:.08},
  {sq:.33,ll:-.07,bi:-.13},
  {ck:.31,bi:.18,sm:.05},
  {gy:-.32,bi:.24,cr:.11},
  {wd:.35,jw:.17,as:.10},
  {sm:.28,lid:.14,gx:.15},
  {sq:.24,cr:.14,bo:.09},
  {bi:.29,pf:.21,ck:.12},
  {fu:.32,ll:-.22,ur:.10}
];

// Use the same expression library as the speech and action controller.
// The first pose reads as the immediate reaction, the second as the
// player's response to it. The eyes move first, the cheeks settle last.
export function createFaceTrack(keys,vectors,dynamic) {
  const leads=anticipation.map(pose=>keys.map(k=>pose[k]??0));
  const lanes=keys.map(key=>{
    if(['gx','gy','wd','wk','wl','lid','sq'].includes(key))return 0;
    if(['bi','bo','as','fu','nw'].includes(key))return 1;
    if(['ck','pf','cr'].includes(key))return 3;
    return 2;
  });
  // The eyes, brow, mouth and cheeks have four clocks shared by 25 controls.
  const groups=[[],[],[],[]];
  for(let i=0;i<keys.length;i++)groups[lanes[i]].push(i);
  const jaw=keys.indexOf('jw'), shift=keys.indexOf('mx'), smirk=keys.indexOf('sm');
  const tongue=keys.indexOf('tg'),brow=keys.indexOf('as');

  return function faceTrack(card,t,out=new Float32Array(keys.length)){
    const a=vectors[card.face],b=vectors[card.accent];
    const fire=clamp(card.fire??.5),poise=clamp(card.poise??.5);
    // Animate both expressions in their own time, including a double
    // blink, a lip tremor or a rolling glance from the authored library.
    const primary=dynamic[card.face]?.(Math.max(0,t-.025)*2.55);
    const secondary=dynamic[card.accent]?.(Math.max(0,t-.365)*2.85);
    const strength=.79+.20*fire;
    const response=.65+.21*poise;
    const lead=leads[card.actor];
    for(let lane=0;lane<groups.length;lane++){
      const group=groups[lane];
      const u=t-lane*(.020+.012*poise);
      const cross=smooth(.30+.035*poise,.555,u);
      const attack=smooth(0,.175-.034*fire,u)*(1-cross);
      const release=cross*(1-smooth(.63+.055*poise,.90,u));
      const rise=smooth(0,.105,u),fall=1-smooth(.22,.42,u);
      for(let j=0;j<group.length;j++){
        const i=group[j],k=keys[i];
        const first=a[i]+(primary?.[k]??0);
        const second=b[i]+(secondary?.[k]??0);
        const onset=lead?.[i]?lead[i]*rise*fall:0;
        out[i]=clamp(onset+first*attack*strength+second*release*response,-1,1);
      }
    }
    // Keep tongue and jaw in register as the lips close. Side travel
    // must leave space for the mandible to open through a shout.
    out[jaw]=Math.max(0,out[jaw],.235*out[tongue]);
    const room=1-.55*out[jaw];
    out[shift]=clamp(out[shift],-.22*room,.22*room);
    out[smirk]=clamp(out[smirk],-.35*room,.35*room);
    out[brow]=clamp(out[brow],-.62,.62);
    return out;
  };
}

// The scorer opens the exchange. A passer answers the look, not the
// shot release. Keep the timing on the match clock so a second camera
// pass or a pause cannot advance the reply.
const available=p=>p?.onCourt && !p.hidden && !p.fallen && p.face?.E;
function scoreBeat(p,role,at,delay,gain,mate=null){
  const profile=p.A?.an?.reaction?.feel?.responses?.profile;
  if(!profile || !Number.isFinite(delay))return;
  const {fire,poise,empathy}=profile;
  p.face.scoreBeat={role,at,delay,gain,mate,fire,poise,empathy};
}
export function cueScoreFaces(p,o,state){
  if((state.mode!=='game' && state.mode!=='series') || !available(p) ||
      p.team!==o.team || o.shot?.kind==='ft')return;
  const e=o.exchange;
  if(e?.leader===p && available(e.partner) && e.partner!==p && e.partner.team===p.team){
    const gain=e.clutch?1:e.assisted?.82:.68;
    scoreBeat(p,'leader',state.gameT,e.delay,gain,e.partner);
    scoreBeat(e.partner,'partner',state.gameT,e.reply,gain,p);
  }
  // Only an opponent who got a hand near this shot gets the extra
  // wince. Don't pick a bystander who arrived during the ball flight.
  if((o.big || e?.clutch) && o.shot?.tried?.size){
    for(const q of o.shot.tried)if(available(q) && q.team===1-p.team){
      scoreBeat(q,'defender',state.gameT,.095+(q.A?.an?.reaction?.notice??.1),e?.clutch?1:.74);
    }
  }
}

// Face.update has just rebuilt these shader vectors, including automatic
// blinks and speech. No feedback to the base pose, blink clock or gaze.
export function applyScoreFace(p,state,calc){
  const F=p.face,beat=F.scoreBeat;
  const {role,at,delay,gain,fire,poise,empathy,mate}=beat;
  const age=state.gameT-at;
  const t=age-delay;
  const live=state.phase==='live';
  if(live && beat.release==null)beat.release=t;
  if(age<0 || t>=.89 || !available(p) || (mate && !available(mate)) ||
     (beat.release!=null && (beat.release<=0 || t>=beat.release+.12)) ||
     (!live && state.phase!=='dead' && state.phase!=='inbound') || F.talk || F.boothSpeech){
    F.scoreBeat=null;
    return;
  }
  if(!calc || t<=0)return;
  const E=F.E,eye=E[0],brow=E[1],mouth=E[2],gaze=E[3],lip=E[4];
  const fade=beat.release==null?1:1-smooth(0,.12,t-beat.release);
  const power=fade*gain*(1-clamp(F.reaction?.impact??0));
  const alert=power*smooth(0,.12-.043*fire,t)*(1-smooth(.14,.34,t));
  const answer=power*smooth(.07,.26,t)*(1-smooth(.33+.08*poise,.71,t));
  const settle=power*smooth(.13,.34,t)*(1-smooth(.46,.89,t));
  if(role==='defender'){
    // A quick intake, narrowed eyes, then a lip press. Leave a shout
    // or an exposed tongue enough room to return to the resting jaw.
    const press=answer*(1-clamp(mouth.x+E[5].y));
    brow.x+=.17*alert*(1-brow.x);
    brow.z+=(.13+.25*fire)*answer*(1-brow.z);
    eye.z+=.26*answer*(1-eye.z);
    mouth.z-=(.09+.12*poise)*settle*(mouth.z+.85);
    lip.y-=.14*press*(lip.y+.85);
    E[5].z+=.34*press*(1-E[5].z);
    return;
  }
  // The reply is a small eyelid dip and a warm cheek lift. A fiery
  // scorer calls out, a composed one usually keeps the smile closed.
  const reply=role==='partner';
  const dip=reply?alert*(.17+.21*poise):0;
  eye.x+=(1-eye.x)*dip;
  eye.y+=(1-eye.y)*dip;
  brow.y+=(1-brow.y)*alert*(reply?.18:.30);
  brow.z*=1-.24*answer;
  const call=answer*(.05+.31*fire*(1-.55*poise))*(reply?.55:1);
  const smile=answer*(.12+.22*empathy)*(reply?1:.76);
  gaze.z+=(1-gaze.z)*settle*(.19+.24*empathy);
  eye.z+=(1-eye.z)*settle*(reply?.18:.12);
  if(F.teeth)E[5].x*=1-.79*smile;
  mouth.z+=(1-mouth.z)*smile*(F.teeth?.18:1);
  mouth.x+=(1-mouth.x)*call*(F.teeth?.66:1);
  // Reapply the opening-dependent side limits after the brief call.
  const room=1-.55*mouth.x;
  mouth.y=clamp(mouth.y,-.22*room,.22*room);
  lip.z=clamp(lip.z,-.35*room,.35*room);
}
