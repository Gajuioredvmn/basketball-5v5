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
  {bi:-.22,cr:.18,fu:.15}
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
