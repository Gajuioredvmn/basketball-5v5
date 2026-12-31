// ================= 表情 =================
// 每個人平常有自己的神情（個性），場上發生事情時換表情：出手專注、灌籃怒吼、沒進懊惱、被吹哨傻眼、被撞痛、累了喘……；眨眼、眼神、喘氣一直都在動（face.js）
import VMAP from './vismap.json';
import {cueScoreFaces,applyScoreFace} from './reaction-face.js';
const VCH = {}; for (const k in VMAP) for (const c of VMAP[k]) VCH[c] = k;
const mouthOf = t => { let s = ''; for (const c of t) if (VCH[c]) s += VCH[c]; else if (/[a-zA-Z0-9]/.test(c)) s += 'e'; else if (/[，。！？、：…]/.test(c)) s += 'm'; return s || 'e'; };   // 台詞 → 嘴型
const TEMPER = {
  hot: { score: ['roar', 'yell', 'scream', 'rage', 'holler', 'evil'], miss: ['angry', 'frust', 'yell', 'rage', 'holdIn', 'snarl'], def: ['fierce', 'grit', 'glare', 'snarl', 'stare', 'resolve'], idle: ['fierce', 'stern', 'press', 'chinUp', 'stare', 'resolve', 'exhale', 'sneer'], foul: ['yell', 'protest', 'angry', 'rage', 'disgust', 'eyeRoll', 'sneer'] },
  joker: { score: ['laugh', 'tease', 'wink', 'grin', 'tongueOut', 'tongueWink', 'cackle', 'winkL', 'browUp'], miss: ['oops', 'laugh', 'huh', 'awkward', 'tongueBite', 'giggle'], def: ['smirk', 'tease', 'focus', 'evil', 'tongueBite', 'chew'], idle: ['smile', 'smirk', 'tongue', 'chew', 'halfL', 'sideL', 'lick', 'browUp', 'giggle'], foul: ['laugh', 'huh', 'oops', 'doubt', 'awkward', 'blink2', 'ooh'] },
  cool: { score: ['cool', 'smirk', 'proud', 'nod', 'smug', 'halfL', 'chinUp'], miss: ['cool', 'think', 'press', 'meh', 'exhale', 'tsk'], def: ['cool', 'focus', 'glare', 'stare', 'squint', 'chew'], idle: ['cool', 'calm', 'bored', 'chew', 'smug', 'sideEye', 'squint', 'hmm', 'lick'], foul: ['huh', 'cool', 'think', 'doubt', 'eyeRoll', 'meh', 'sideEye'] },
  heart: { score: ['joy', 'scream', 'laugh', 'cry', 'beam', 'moved', 'heaven'], miss: ['regret', 'sad', 'disbelief', 'holdIn', 'quiver', 'heaven'], def: ['shout', 'focus', 'worry', 'resolve', 'holler', 'chant'], idle: ['soft', 'awe', 'smile', 'content', 'exhale', 'humble', 'moved', 'mutter'], foul: ['disbelief', 'worry', 'protest', 'plead', 'panic', 'gasp', 'blink2'] },
  iron: { score: ['nod', 'proud', 'fierce', 'resolve', 'chinUp', 'snarl'], miss: ['press', 'stern', 'sigh', 'resolve', 'exhale', 'grimace'], def: ['stern', 'glare', 'grit', 'stare', 'resolve', 'grimace'], idle: ['stern', 'calm', 'focus', 'resolve', 'hmm', 'exhale', 'squint', 'seal'], foul: ['stern', 'glare', 'sigh', 'meh', 'doubt', 'suspect', 'tsk'] },
  young: { score: ['wow', 'joy', 'grin', 'scream', 'beam', 'gasp', 'tongueOut'], miss: ['oops', 'worry', 'bite', 'pout', 'grimace', 'awkward', 'gulp'], def: ['awe', 'worry', 'focus', 'grit', 'gulp', 'tongueBite'], idle: ['awe', 'calm', 'bite', 'shy', 'gulp', 'lick', 'pout', 'sniff', 'sideR'], foul: ['shock', 'disbelief', 'oops', 'panic', 'gasp', 'plead', 'pout'] },
};
// uid → [個性, 招牌表情, 出手時的表情]
const FACEOF = { ...{ 3: ['cool', 'cool', 'aim'], 11: ['joker', 'smirk', 'tongue'], 7: ['hot', 'roar', 'grit'], 23: ['hot', 'fierce', 'aim2'], 34: ['iron', 'glare', 'press'], 0: ['joker', 'tongue', 'aim'], 8: ['iron', 'stern', 'aim2'], 15: ['heart', 'joy', 'aim'], 20: ['cool', 'proud', 'press'], 42: ['heart', 'laugh', 'bite'] },
  ...{ 101: ['joker', 'wink', 'tongue'], 105: ['iron', 'press', 'aim2'], 109: ['hot', 'scream', 'grit'], 121: ['cool', 'nod', 'aim'], 133: ['hot', 'grit', 'bite'], 102: ['young', 'awe', 'aim'], 110: ['joker', 'kiss', 'aim'], 114: ['heart', 'grin', 'press'], 125: ['young', 'smile', 'aim2'], 150: ['iron', 'angry', 'puff'] },
  ...{ 204: ['cool', 'calm', 'aim'], 230: ['cool', 'smirk', 'aim2'], 206: ['iron', 'proud', 'press'], 212: ['joker', 'grin', 'tongue'], 255: ['iron', 'stern', 'puff'], 213: ['young', 'joy', 'bite'], 217: ['young', 'shy', 'aim'], 224: ['hot', 'fierce', 'grit'], 231: ['iron', 'resolve', 'aim2'], 244: ['heart', 'laugh', 'bite'] },
  ...{ 302: ['cool', 'think', 'aim2'], 322: ['hot', 'shout', 'aim'], 316: ['iron', 'stern', 'grit'], 332: ['heart', 'soft', 'press'], 345: ['iron', 'cold', 'seal'], 301: ['joker', 'tongueOut', 'tongue'], 319: ['cool', 'content', 'aim'], 327: ['hot', 'resolve', 'grit'], 335: ['joker', 'mutter', 'bite'], 352: ['heart', 'pout', 'puff'] },
  ...{ 412: ['heart', 'relief', 'aim'], 477: ['cool', 'chinUp', 'aim2'], 433: ['joker', 'cackle', 'tongue'], 440: ['cool', 'hmm', 'aim'], 499: ['iron', 'stare', 'seal'], 403: ['joker', 'evil', 'tongueBite'], 428: ['young', 'browUp', 'aim'], 421: ['hot', 'grit', 'strain'], 441: ['iron', 'squint', 'press'], 466: ['heart', 'beam', 'puff'] },
  ...{ 505: ['heart', 'joy', 'aim'], 511: ['cool', 'doze', 'halfL'], 525: ['iron', 'focus', 'aim2'], 544: ['heart', 'laugh', 'bite'], 588: ['young', 'shy', 'gulp'], 507: ['young', 'wow', 'tongue'], 520: ['joker', 'smile', 'tongueOut'], 529: ['cool', 'content', 'squint'], 536: ['heart', 'moved', 'puff'], 554: ['iron', 'glare', 'grit'] } };
const CEFACE = { 3: 'cool', 11: 'smirk', 7: 'roar', 23: 'yell', 34: 'tease', 0: 'laugh', 8: 'proud', 15: 'huh', 20: 'nod', 42: 'scream', 101: 'kiss', 105: 'fierce', 109: 'tease', 121: 'grin', 133: 'roar', 102: 'laugh', 110: 'blow', 114: 'kiss', 125: 'fierce', 150: 'joy',
  204: 'content', 230: 'smug', 206: 'resolve', 212: 'grin', 255: 'soft', 213: 'laugh', 217: 'winkL', 224: 'scream', 231: 'nod', 244: 'kiss',
  302: 'smirk', 322: 'holler', 316: 'stern', 332: 'moved', 345: 'cold', 301: 'tongueOut', 319: 'content', 327: 'shout', 335: 'mutter', 352: 'pout',
  412: 'soft', 477: 'smug', 433: 'cackle', 440: 'hmm', 499: 'stare', 403: 'evil', 428: 'chinUp', 421: 'grit', 441: 'squint', 466: 'beam', 505: 'grin', 511: 'yawn', 525: 'focus', 544: 'content', 588: 'shy', 507: 'wow', 520: 'winkL', 529: 'squint', 536: 'giggle', 554: 'strain' };   // 招牌慶祝動作配的表情
const temper = p => TEMPER[p.fc ? p.fc[0] : 'cool'];
function emo(p,name,sec=1.4,pri=2,wait=0,gesture=null){
  const F=p?.face;
  if(!F)return;
  if(wait>0){
    (p.emq ||= []).push([wait,name,sec,pri,gesture]);
    return;
  }
  if(gesture && gesture!==p.blOn)return;
  const old=F.ev;
  F.play(Array.isArray(name)?pick(name):name,sec,pri);
  if(gesture && F.ev && F.ev!==old)F.ev.gesture=gesture;
}
const benchOf = t => roster[t].filter(p => !p.onCourt && p.face);
// 場上發生的事 → 大家的反應
function faceEvent(k, p, o = {}) {
  onCourtEvent(k,p,o);
  if(k==='score')cueScoreFaces(p,o,S);
  langEvent(k, p, o);
  reactToPlay(roster,k,p,o);
  if (k === 'score') { const T = o.team; if (p) { const n = p.A && p.A.an.ov && /^ce(\d+)/.exec(p.A.an.ov.name || ''); emo(p, n && CEFACE[n[1]] || temper(p).score, rand(1.8, 2.6), 3, 0.12); } for (const q of teams[T]) if (q !== p && Math.random() < 0.55) emo(q, pick(['smile', 'joy', 'shout', 'nod', 'grin']), rand(1, 1.8), 2, rand(0.1, 0.6)); for (const q of teams[1 - T]) if (Math.random() < 0.6) emo(q, pick(temper(q).miss.concat('press', 'sigh')), rand(1, 1.8), 1, rand(0.2, 0.8)); for (const q of benchOf(T)) emo(q, o.big ? pick(['scream', 'wow', 'laugh', 'joy', 'roar']) : pick(['smile', 'joy', 'grin', 'shout']), rand(1.2, 2.6), 2, rand(0, 0.4)); for (const q of benchOf(1 - T)) emo(q, pick(['press', 'sigh', 'worry', 'disbelief', 'bored']), rand(1, 2), 1, rand(0.2, 0.7)); emo(coaches[T], pick(['nod', 'joy', 'shout', 'proud']), 1.6, 2, 0.2); emo(coaches[1 - T], pick(['yell', 'frust', 'worry', 'disbelief', 'glare']), 1.8, 2, 0.3); for (const d of dancers) emo(d, pick(['joy', 'laugh', 'grin', 'scream']), rand(1.2, 2.4), 2, rand(0, 0.4)); }
  else if (k === 'miss') { emo(p, temper(p).miss, rand(1, 1.7), 2, 0.05); }
  else if (k === 'block') { emo(p, pick(['roar', 'yell', 'glare', 'tease', 'fierce']), rand(1.4, 2.2), 3, 0.08); emo(o.on, pick(['shock', 'disbelief', 'frust', 'gasp', 'blink2', 'grimace']), 1.3, 3); for (const q of benchOf(p.team)) emo(q, pick(['wow', 'scream', 'laugh', 'roar']), rand(1.4, 2.4), 2, rand(0, 0.3)); }
  else if (k === 'steal') { emo(p, pick(['grin', 'fierce', 'smirk']), 1.3, 2); emo(o.on, pick(['oops', 'shock', 'frust']), 1.3, 2); }
  else if (k === 'foul') { emo(p, temper(p).foul, rand(1.6, 2.6), 3, 0.15); if (o.on) { emo(o.on, pick(['pain', 'ouch', 'strain', 'wince', 'winceL', 'holdIn', 'grimace']), 0.8, 3); emo(o.on, pick(['grit', 'glare', 'smirk', 'protest']), 1.4, 2, 0.72); } emo(coaches[p.team], pick(['protest', 'yell', 'disbelief', 'angry']), 2.2, 2, 0.4); CU.q.length = 0; if (o.ft) { const r = Math.random(); closeup(r < 0.55 ? o.on : p, 1.9, 0.55); closeup(r < 0.55 ? (Math.random() < 0.6 ? p : coaches[p.team]) : o.on, 1.7, 0.02); } else if (Math.random() < 0.4 && !S.clutch) closeup(Math.random() < 0.6 ? p : o.on, 0.95, 0.35); }
  else if (k === 'viol') { emo(p, pick(['disbelief', 'oops', 'huh', 'frust']), 1.8, 3, 0.1); CU.q.length = 0; if (Math.random() < 0.45 && !S.clutch) closeup(p, 0.95, 0.35); }
  else if (k === 'ft') { emo(p, o.made ? pick(['nod', 'cool', 'blow', 'proud']) : pick(temper(p).miss.concat('blow')), 1.3, 2, 0.05); if (S.phase === 'ft' && Math.random() < 0.6) { CU.q.length = 0; closeup(p, 1.25, 0.2); } }
  else if (k === 'end') { for (const t of [0, 1]) for (const q of roster[t]) emo(q, t === o.win ? pick(['joy', 'laugh', 'scream', 'roar', 'moved', 'grin', 'beam', 'cackle', 'heaven', 'tongueOut']) : pick(['sad', 'regret', 'sigh', 'quiver', 'cry', 'disbelief', 'holdIn', 'humble', 'heaven']), 9, 4, rand(0, 0.8)); }
}
// 平常的表情：看他正在做什麼
function faceMood(p, dt) {
  const F = p.face, a = p.action, live = S.phase === 'live', T = temper(p), sp = speedOf(p); p.fmT = (p.fmT || 0) - dt; let b = null; F.breath = S.phase === 'title' ? 0 : clamp((0.72 - (p.sta ?? 1)) * 1.7, 0, 1) * (p.onCourt ? 1 : 0.3); const ov = p.A.an.ov && p.A.an.ov.name || '';
  b=F.actionExpression(p,ball.holder,a==='layup' && !p.released && nearestOpp(p)[1]<1.1);
  const active=p.onCourt && !p.cel && !p.pairing && !F.talk;
  const read=active && live ? liveExpression(p,S,ball,b,ov,sp) :
    active && S.phase==='ft' ? freeThrowExpression(p,S.ft,b) : null;
  setCourtRead(F,read,p.A.an.reaction);
  if(read){p.fmT=0;return;}
  if(!b){
    if (ov.startsWith('sg')) b = 'call'; else if (S.phase === 'ft' && S.ft && S.ft.shooter === p) b = S.ft.stage === 'between' ? 'blow' : 'focus'; else if (S.phase === 'title' || p.intro) b = p.fc ? p.fc[1] : 'calm';
  }
  if (b) { F.base = b; F.amt = 1; p.fmT = 0; return; } if (p.fmT > 0) return; p.fmT = rand(1.6, 4.2); F.amt = rand(0.75, 1);
  if (!p.onCourt) F.base = S.phase === 'timeout' ? pick(['focus', 'nod', 'stern', 'calm']) : pick(['calm', 'soft', 'smile', 'focus', 'think', 'awe', 'laugh', 'worry', 'nod', 'chew', 'mutter', 'yawn', 'hmm', 'giggle', 'sideEye', 'lick', 'content', 'chant', 'bite', 'eyeRoll']); else if (live && ball.holder === p) F.base = p.drib ? pick(sp > 3.4 ? ['focus', 'run', 'fierce'] : ['focus', 'call', 'calm', 'think', 'press', 'shout']) : pick(['focus', 'glare', 'think']); else if (live && p.guard) F.base = pick(T.def); else if (live && sp > 3.2) F.base = pick(['run', 'run', 'focus', 'shout', 'grit', 'resolve', 'pant', 'holler']); else if (live) F.base = pick(['focus', 'call', 'run', 'mutter'].concat(T.idle)); else F.base = pick(T.idle.concat(p.sta < 0.45 ? ['pant', 'tired', 'exhale', 'blow', 'relief', 'settle'] : ['calm', 'sigh', 'exhale', 'press', 'chew', 'sniff', 'survey', 'sideEye', 'mutter']));
}
function faceStaff(p, dt) {
  if(p.kind==='coach'){
    p.face.base=benchFace(p);
    p.face.amt=p.read==='reaction' || p.read==='hurry' ? 1 : .86;
    return;
  }
  const F = p.face, live = S.phase === 'live'; p.fmT = (p.fmT || 0) - dt; if (p.kind === 'caster') return faceCaster(p, dt); if (p.fmT > 0) return; p.fmT = rand(1.6, 4.5); F.amt = rand(0.75, 1);
  if (p.kind === 'dancer') F.base = pick(['smile', 'grin', 'joy', 'laugh', 'smile', 'wink']); else if (p.kind === 'photo') F.base = 'aim2'; else if (p.kind === 'desk') F.base = pick(['calm', 'focus', 'think', 'soft']); else F.base = pick(['stern', 'calm', 'focus', 'stern', 'squint', 'hmm', 'suspect', 'seal']);
}
// 主播：講話時嘴型對著台詞，表情看內容；聽別人講時會笑、點頭、思考
const TALKFACE = t => LAUGH.test(t) ? pick(['laugh', 'joy']) : /？/.test(t) ? pick(['huh', 'awe', 'think', 'soft']) : /漂亮|太強|厲害|精彩|好球|帥/.test(t) ? pick(['joy', 'wow', 'grin']) : /可惜|糟|麻煩|失誤|受傷|不妙/.test(t) ? pick(['worry', 'oops', 'disbelief', 'press']) : /！/.test(t) ? pick(['joy', 'awe', 'shout', 'grin']) : pick(['soft', 'smile', 'stern', 'think', 'calm', 'nod']);
function faceCaster(p, dt) {
  const F = p.face, s = speaking(p.v); if (s) { const t = s.txt || vtx(p.v, s.key) || (s.key.startsWith('Tb') ? (TD.B[p.v] || [])[+s.key.slice(3)] : '') || ''; if (s !== p.fsaid) { p.fsaid = s; p.lip = mouthOf(t); const y = s.key.startsWith('Ty'); F.ev = null; const lf = !y && LAUGH.test(t); emo(p, y ? pick(['wow', 'scream', 'shock', 'joy', 'laugh']) : lf ? 'laugh' : TALKFACE(t), lf ? Math.min(1.5, s.dur) : Math.max(0.7, s.dur), y ? 3 : 2); F.base = lf ? 'smile' : pick(['soft', 'calm', 'smile']); F.amt = 1; p.fmT = s.dur; } const E = s.h && s.h.env, tt = CA.t - s.t0 + 0.04, q = E ? E[Math.min(E.length - 1, Math.max(0, Math.round(tt * 40)))] : 0.45 + 0.4 * Math.sin(tt * 9); F.talk = { s: p.lip, t: tt, d: s.dur, a: clamp((q - 0.06) * 1.7, 0, 1) }; return; }
  F.talk = null; if (p.fmT > 0) return; p.fmT = rand(1.4, 3.4); const o = crew.find(q => q !== p && speaking(q.v)); F.base = o ? pick(['soft', 'nod', 'smile', 'think', 'awe', 'smirk', 'content', 'hmm', 'doubt', 'giggle', 'ooh', 'browUp', 'sideEye']) : S.phase === 'live' && ball.state === 'shot' ? pick(['awe', 'aim']) : pick(['soft', 'calm', 'focus', 'smile', 'think']); F.amt = rand(0.8, 1);
}
// Substitutions change onCourt, never membership. Staff slots are
// populated before play, and later model loads fill their existing A.
let courtPeople = []; const setCourtPeople = () => { courtPeople = [...roster[0], ...roster[1], ...staff]; }; setCourtPeople();
function updateFaces(dt) {
  const ppm=viewHeight*renderer.getPixelRatio()/(2*Math.tan(camera.fov*D2R/2)),c=camera.position;
  for(const p of courtPeople){
    const F=p.face;
    if(!F)continue;
    const b=p.A.body,P=b.P,h=BN.Head*3,vis=b.group.visible;
    const active=!p.kind && p.onCourt;
    const on=vis && courtFaceVisible(
      .24*ppm/Math.max(.5,Math.hypot(P[h]-c.x,P[h+1]-c.y,P[h+2]-c.z)),
      active,F.E?.[5]?.w>.5);
    if(p.emq)for(let i=p.emq.length-1;i>=0;i--)if((p.emq[i][0]-=dt)<=0){
      const [,name,sec,pri,gesture]=p.emq.splice(i,1)[0];
      emo(p,name,sec,pri,0,gesture);
    }
    if((S.phase==='replay'||LINK.guest) && (active || p.kind==='ref'))continue;
    const calc=on || active && vis;
    if(calc){
      if(p.kind)faceStaff(p,dt);
      else faceMood(p,dt);
      // Only cancel a filler gesture. A score, foul or reaction card
      // keeps its own timing, also when multiple events share a frame.
      if(F.ev?.gesture && (p.blOn!==F.ev.gesture ||
          active && S.phase==='ft' && (S.ft?.b?.serve || S.ft?.b?.to ||
          S.ft?.stage==='aim' || S.ft?.stage==='flight') || active && S.phase==='live' &&
          (p.action || p.screening || p.screenHitT>0 || p.A.an.goal.brace ||
           F.situation==='warn' || F.situation==='catchEye' || F.situation==='chase')))F.ev=null;
    }
    F.update(dt,b,p.A.look,on,calc);
    if(F.scoreBeat)applyScoreFace(p,S,calc);
  }
}

// ================= 特寫鏡頭 =================
// 死球、走去罰球、兩罰之間：像電視轉播那樣切到球員或教練的臉，一兩秒就切回來；背景做散景
const CU = { p: null, t: 0, T: 0, q: [], a: 0.5 }, _cu = V3();
const cuOK = () => S.phase === 'dead' && !(S.next && S.next.live) && !S.runClock || S.phase === 'ft' && S.ft && !(LINK.guest && LINK.delivery) && !S.ft.b?.serve && !S.ft.b?.to && (S.ft.stage === 'setup' || S.ft.stage === 'between');
function closeup(p, T = 1.9, wait = 0.4) { if (p && p.A && !p.hidden && S.mode !== 'practice' && S.mode !== 'tutorial') CU.q.push([p, T, wait]); }
function cuEnd() { if (!CU.p) return; for (const m of CU.p.A.body.group.children) m.layers.disable(4); CU.p = null; stage.fgNow = null; stage.blur(0); CAM.cut = true; }
// The background pass clears depth for the portrait. A body between the
// lens and the face would therefore look like a giant behind the subject.
// Measure the *cone* from the real lens to the moving head, including
// the two shoulders, and reject shallow backgrounds before cutting in.
function portraitLane(p,h,yaw,d,height,ahead){
  const sn=Math.sin(yaw),cs=Math.cos(yaw);
  const slope=height*viewWidth/(2*viewHeight*d);
  let cost=0;
  for(const q of courtPeople){
    if(q===p || !q.A || q.hidden)continue;
    let x=q.pos.x-h.x,z=q.pos.z-h.z;
    if(x*x+z*z>49)continue;
    if(ahead){
      x+=(q.vel.x-p.vel.x)*ahead;
      z+=(q.vel.z-p.vel.z)*ahead;
    }
    const depth=d-sn*x-cs*z;
    if(depth<-.44 || depth>3.4*d)continue;
    const side=Math.abs(cs*x-sn*z),edge=side-depth*slope;
    if(edge>.45)continue;
    const scale=depth/d;
    if(scale<1.51)return Infinity;
    // Leave breathing space around the head, even for distant faces.
    cost+=Math.max(0,1.1-side/scale)*(.8/scale)+Math.max(0,2.3-scale);
  }
  return cost;
}
function startPortrait(p,T){
  if(!p.A || p.hidden)return;
  const weight=p.A.an.act || p.A.an.ov ? 1 : 0;
  const h=headOf(p,_hd),height=.88+weight*.19;
  let angle,best=Infinity;
  for(const a of [.38,-.38,.68,-.68,.10,-.10,.94,-.94]){
    const yaw=p.facing+a;
    let score=.55*Math.abs(a)-.18*Math.cos(yaw);
    for(const ahead of [0,.22,.48]){
      score+=portraitLane(p,h,yaw,1.56,height,ahead);
      if(score>=best)break;
    }
    if(score<best){best=score;angle=a}
  }
  if(angle==null)return;
  CU.p=p;CU.t=0;CU.T=T;CU.w=weight;CU.a=angle;CU.yaw=p.facing+angle;
  CU.h=h.clone();
  for(const m of p.A.body.group.children)m.layers.enable(4);
  stage.fgNow=[p.A.body.group];
}
function cuCam(dt){
  if(!cuOK()){
    if(!S.pendingFT)CU.q.length=0;
    cuEnd();return false;
  }
  if(!CU.p && CU.q.length && (CU.q[0][2]-=dt)<=0){
    const [p,T]=CU.q.shift();
    startPortrait(p,T);
  }
  if(!CU.p)return false;
  const p=CU.p;
  CU.t+=dt;
  if(CU.t>CU.T || p.hidden || !p.A){cuEnd();return false}
  headOf(p,_hd);
  CU.h.lerp(_hd,1-Math.exp(-dt*13));
  // Keep a walking player's face centred without copying the head bob.
  const drift=CU.h.distanceTo(_hd);
  if(drift>.078)CU.h.lerp(_hd,1-.078/drift);
  CU.yaw+=wrap(p.facing+CU.a-CU.yaw)*(1-Math.exp(-dt*2));
  CU.w=lerp(CU.w,p.A.an.act || p.A.an.ov ? 1 : 0,1-Math.exp(-dt*6));
  const u=smooth(0,1,CU.t/CU.T),d=lerp(1.56,1.46,u);
  const height=lerp(.88,.83,u)+CU.w*.19;
  if(!isFinite(portraitLane(p,CU.h,CU.yaw,d,height,0)) ||
     !isFinite(portraitLane(p,CU.h,CU.yaw,d,height,.095))){
    // Cut back before someone walks through the lens. No actors are
    // hidden and the line-up keeps advancing at game time.
    cuEnd();return false;
  }
  camera.position.set(CU.h.x+Math.sin(CU.yaw)*d,CU.h.y+.026,CU.h.z+Math.cos(CU.yaw)*d);
  camera.lookAt(_cu.set(CU.h.x,CU.h.y-.064-CU.w*.078,CU.h.z));
  setFov(.9,d,height);stage.blur(3.4);CAM.cut=true;return true;
}
