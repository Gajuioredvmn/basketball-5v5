import {signalOptions,chooseSignal,mirrorSignal} from './live-signals.js';
import {habit} from './match-feel.js';
// ================= 肢體語言 =================
// 死球、走回去、等罰球、暫停…的時候，每個人看狀況做不同的小動作：抱怨、認錯、打氣、叫戰術、擦汗、伸展…
// 同一時間場上不會有兩個人做一樣的；每個人有自己的個性和習慣。動作以真人捕捉為主（mo/real.py），籃球特有的手勢另外編（mo/gest.py）
const BLQ = { hist: [], pairs: [], ph: '' }, WL = s => s.trim().split(/\s+/).map(x => { const [n, w] = x.split(':'); return [n, +(w || 1)]; });
const BLG = {
  lineWait: WL('iWatch iShift iHipOne iClasp hFront hWrist'),
  lineRest: WL('hSweat hBrow hHips hAir hHem'),
  foulBy: WL('aWide:2 aPoint aSelf:2 aOpen:2 aOpen2 aSky aThrow aBig aFinger aHands:2 aInsist aBoth aEars gMe:2 gClean:3 gNo:2 gReplay gBeg gMadClap gDrop:2 gHead gPalm gRaise:2 gMyBad:2 eShrug:2 eShrug2:2'),   // 被吹犯規
  foulOn: WL('gAnd1:2 gPump:2 gClap gPump2 gClap2 gThumb hWipe hShorts gKong hHips aOpen'),                       // 被犯規的人
  viol: WL('gHead:2 gPalm:2 gDang:2 gDrop:2 eUpset wFace:2 eShrug gMyBad:2 fStomp wHead gMadClap wDrop gRaise'),   // 自己失誤
  cheer: WL('gClap:3 gClap2:2 gThumb gFistB gPass dUp gPump gCalm'),                                              // 幫隊友打氣
  big: WL('gThree2 gSleep gSmall gYap gBrush gMoney gBye gHouse gKong gAnd1 gPump gPump2 dRaise'),               // 得意
  beat: WL('gDrop:2 gMadClap wDrop:2 gPalm aChop gTellD:2 gClap:2 wShrug aThrow wFace gCalm wOut aOut'),        // 被對手得分
  idle: WL('iLook iFar iHipOne iWatch iShift iHipB iHips iWrist iSway iTeen iKnee iRestless iStill iClasp iTall hSweat hBrow hShorts hHem hAir hTuck hWrist hSleeve:.4 hHair:.6 hNose hChin hNape hShoulder hShake hWipe hHips hHip1 hBack hCollar hWaist hFront hBoard hScratch oHair:.4 oBand:.4 oFace fSole:.8 fAnkle'),
  warm: WL('sSwing sLean sKick sLegOut sArms sTwist sCirc sNeck sSide sHipT hCross hShoulder hShake fQuad fLunge fHug fFeet fSole:2 fLace fAnkle sElbow'),   // 熱身
  tired: WL('fKnees:3 fKnee1:2 fBend:2 hBehind:2 hHips:2 hBrow fSquat hAir hSweat oFace'),
  walk: WL('hHips:2 hHip1 hBack:.7 hCollar hFront hNape hScratch hSleeve:.4 hHem gCalm gThumb hSweat hBrow hShorts hAir hTuck hWrist hHair:.6 hNose hWipe hShake hBehind hWaist hNape wHead wFace wChest wClasp gClap'),
  talk: WL('tTell:2 tSpread tFlow tHigh tSide tSmall tLeft aOpen aOpen2 aChop aChop2 aOut aHands aClap1 wPalm wUp wOut wLeft wTwo wTalk wBack gSpot gRotate gWhisper'),
  hear: WL('hHips hHip1 hChin:2 hFront hBack hWaist iStill iSway iClasp eShrug2 hNape'),
  play: WL('kOne kTwo kFive kFist kMotion:2 kIso kDown gTapHead gSpot'),                                          // 控球的人用空著的那隻手叫戰術
  win: WL('eJoy:2 eJoy2:2 eHappy gPump2 dUp eFlexR eFlexL eCrab gThree2 eLaugh eBelly2 dRaise gKong dWide gClap2'),
  lose: WL('eSad eWeep eCry eUpset fSquat:2 fKnees:2 gHead:2 hBehind:2 hHips wFace fKnee1 hCollar iClasp'),
  ftDone: WL('gPump hWipe hShoulder hShake hBrow gRaise hSweat'), ftMiss: WL('gPalm gDang wFace hHips gDrop eShrug2 hNape'),
};
const TB = { hot: /^(aWide|aPoint|aBig|aSky|aThrow|aFinger|gMadClap|gClean|gDang|gKong|gAnd1|eFlex|eCrab|fStomp|gHouse|iHipB|gBack)/, joker: /^(eShrug|gMe|eLaugh|eBelly|gYap|gSmall|gSleep|gBeg|gBye|gMoney|gWhisper|tFlow|hScratch|iKnee)/, cool: /^(gRaise|eShrug2|gDrop|oHair|hHair|hWaist|hHip1|gBrush|hBack|iHipOne|hChin)/, heart: /^(gMyBad|gClap|gPalm|aHands|eHappy|eCry|dUp|hCollar|iClasp|gFistB|gThumb)/, iron: /^(gRaise|gMyBad|gNo|iStill|iTall|hBack|hHips|gPump|hChin|gCalm|aChop|fKnee1)/, young: /^(gHead|aSelf|iRestless|iTeen|hNose|hScratch|gThumb|eJoy|sTwist|fFeet|wHead|hHem)/ };
const HAB = { 3: 'hWaist hHip1 hNose iHipOne', 11: 'hBehind hAir gWhisper hScratch', 7: 'oBand hShake fFeet hBehind', 23: 'hWrist hBrow iHipB hTuck', 34: 'iShift hHips hWipe fKnee1', 0: 'hHem hShoulder iRestless fSole', 8: 'oHair hChin hBack iTall', 15: 'hCollar hHair iClasp hFront', 20: 'hShorts hNape iStill hCross', 42: 'hHair hSweat iTeen hAir', 101: 'hHip1 oHair hNose iKnee', 105: 'hSleeve hBack iTall hWipe', 109: 'hShake hBrow fFeet hShorts', 121: 'hBack hChin iStill hFront', 133: 'oBand2 hHips fSquat hTuck', 102: 'oHair iRestless hScratch sTwist', 110: 'hSleeve hWaist iTeen hAir', 114: 'hHair hCollar iSway hShoulder', 125: 'hHem fQuad iRestless hCross', 150: 'hNape hBrow fKnees iShift',
  204: 'hFront hChin iClasp gWhisper', 230: 'hAir oHair hCollar iHipOne', 206: 'hWrist hTuck iStill hSleeve', 212: 'hNape hScratch hShorts iShift', 255: 'iTall hNose iSway hBack', 213: 'hShake fFeet iRestless sTwist', 217: 'hBrow hShorts iStill hWaist', 224: 'oBand hShoulder iTeen fSole', 231: 'iHipB hHips fQuad hWipe', 244: 'hHem hHair hCross fSquat',
  302: 'hChin iStill hWrist hFront', 322: 'hShake iRestless hSweat hHips', 316: 'iHipB hTuck hBehind iStill', 332: 'hNape iClasp hWipe iSway', 345: 'iTall iStill hCross hFront', 301: 'fFeet hScratch gWhisper iRestless', 319: 'hBack iHipOne hBehind hWaist', 327: 'fSquat hSleeve hShoulder hBrow', 335: 'hNose hAir gWhisper hShorts', 352: 'hHem fKnees hHips hTuck',
  412: 'hSleeve iClasp hWrist hTuck', 477: 'hHair hHip1 oHair iHipOne', 433: 'gWhisper hSweat hShake iSway', 440: 'hBehind hChin iStill hBack', 499: 'hFront iTall hCross iStill', 403: 'hScratch fFeet hNose iKnee', 428: 'hBrow hChin hCollar iTeen', 421: 'fQuad hShorts iRestless hWipe', 441: 'hWipe hNape iHipB fSquat', 466: 'hHips hBack iSway hSweat',
  505: 'hHips hAir iHipOne hShoulder', 511: 'hNape hWaist iShift hHair', 525: 'hWrist fSole hShoulder iStill', 544: 'iHipB hCollar hWipe hShake', 588: 'hHem hScratch iClasp hNose', 507: 'fFeet sTwist hShake iRestless', 520: 'iSway hAir oHair hShoulder', 529: 'hBrow hBack iTall hHips', 536: 'hTuck iShift hHem fKnees', 554: 'oBand hCross fSquat iHipB' };
for (const k in HAB) HAB[k] = HAB[k].split(' ');
const LEGS = /^[sf]/;   // 要用到腳的動作：走路時不能疊
// 全身動作（站著等、伸展、大笑…）：播整段，要走動就提早結束
function playFull(p, n, o = {}) {
  const c = db.by[n]; if (!c || !p.A || (p.team >= 0 && p.onCourt && !canAct(p))) return false; const J = c.j || {}, A = p.A, mir = o.mir ?? !!p.lefty, H = (J.h || ['relax', 'relax']).map(handSeq), T = act(p, 'gest', n, { from: 1, rate: o.rate || 1, mir, gain: 1.2, tgt: o.yaw == null ? null : { yaw: o.yaw }, key: o.yaw == null ? null : c.s + Math.min(c.l - 5, 26), end: () => { A.hands = null; A.hd = null; A.lkw = 1; p.cel = null; } });
  A.an.hl = 0.16; if (J.lp) { T.lp = [c.s + J.lp[0], c.s + J.lp[1]]; T.hold2 = o.hold || 0; } p.cel = { O: T, H, mir, J, s: c.s, full: 1 }; return true;
}
const blLen = c => { const L = c.j && c.j.lp; return (L ? c.l - (L[1] - L[0]) : c.l) / 30; }, blBusy = p => !p.A || !!p.action || !!p.A.an.ov || p.fallen || p.pairing;
function blPick(p, L, o = {}) {
  const me = p.blh || (p.blh = []), T = TB[p.fc ? p.fc[0] : 'cool'], H = HAB[p.uid] || [], C = []; let tot = 0;
  for (const [n, w0] of L) { const c = db.by[n]; if (!c || me.includes(n) || (o.move && LEGS.test(n))) continue; const J = c.j || {}; if (o.T && blLen(c) > o.T + 0.6 && !(J.full && o.T > 1.6)) continue; let w = w0; if (BLQ.hist.includes(n)) w *= 0.05; if (T && T.test(n)) w *= 2.4; if (H.includes(n)) w *= 3.2; C.push([n, w]); tot += w; }
  let r = Math.random() * tot; for (const [n, w] of C) if ((r -= w) <= 0) return n; return C.length ? C[0][0] : null;
}
function blDo(p, n, o = {}) {
  const c = db.by[n]; if (!c || blBusy(p)) return false; const J = c.j || {}, full = !!J.full && !o.move && speedOf(p) < 0.6 && !(isUser(p) && inp.mag > 0.12), mir = o.mir ?? (/^[gk]/.test(n) ? !!p.lefty : Math.random() < 0.5); if (!full && LEGS.test(n)) return false;
  const ok = full ? playFull(p, n, { mir, yaw: o.yaw, hold: J.lp ? o.hold ?? rand(0.6, 2.8) : 0, rate: rand(0.95, 1.06) }) : gesture(p, n, { mir, hold: J.lp ? o.hold ?? rand(0.3, 1.8) : 0, rate: rand(0.95, 1.08), arms: o.arms }); if (!ok) return false;
  const feel=p.A.an.reaction?.feel;
  if(feel && (/^h/.test(n) || n==='fLace' || n==='fSole' || n==='gDrop')){
    feel.lastHabit=n;feel.habits++;
    feel.rest=blLen(c)+2.35+(feel.id*7%9)*.22;
  }
  blh0(p);
  BLQ.hist.push(n); if (BLQ.hist.length > 22) BLQ.hist.shift(); p.blh.push(n); if (p.blh.length > 7) p.blh.shift(); p.blOn = { n, full, O: full ? p.A.an.act : p.A.an.ov, k: o.k, keep: o.keep }; if (J.fx && !o.nof) emo(p, pick(J.fx), Math.min(2.8, c.l / 30), 2, 0.05,p.blOn); return true;
}
const blSoon = (p, L, wait, o = {}) => { if (p && p.A) (p.blq = p.blq || []).push({ L, wait, o, ph: S.phase }); };
// 這個人還可以閒多久（秒）；0＝該動了
function blFree(p) {
  // The designated retriever needs both hands for the loose ball.
  // A full-body gesture also blocks the last step into the lane.
  if(S.rb?.ft && (S.rb.f===p || ball.holder===p))return 0;
  if(S.phase==='ft'){
    if(ball.holder===p || S.ft?.b?.serve || S.ft?.b?.to || S.ft?.stage==='aim')return 0;
    if(p.ftSpot && p!==S.ft?.shooter &&
       (hyp(p.pos.x-p.ftSpot.x,p.pos.z-p.ftSpot.z)>.375 ||
        Math.abs(p.ftSpot.x)>FT_X && Math.abs(p.pos.z)<KEY_HALF+.165))return 0;
  }
  const ph = S.phase; if (ph === 'over') return 9; if (ph === 'tipoff') return p.idx === 4 || S.tip && S.tip.tossed ? 0 : 1.7 - S.timer;
  if (ph === 'dead') return S.runClock || S.next && S.next.live ? 0 : S.timer + (S.next && S.next.ft ? 1.6 : 0.8);
  if (ph === 'ft' && S.ft) { const f = S.ft; if (f.shooter === p) return f.stage === 'between' && f.t < 0.6 ? 1.6 : 0; if (f.stage === 'flight') return 0; return 3.2; }
  if (ph === 'inbound' && S.ib && p !== S.ib.thrower && p !== S.ib.receiver) return S.ib.step === 'passed' ? 0 : S.runClock ? 0 : 1.3; return 0;
}
function langEvent(k, p, o = {}) {
  if (S.mode === 'practice' || S.mode === 'tutorial' || !players.length) return; const near = (q, L, d) => L.filter(r => r !== q && r.A && hyp(r.pos.x - q.pos.x, r.pos.z - q.pos.z) < d).sort((a, b) => hyp(a.pos.x - q.pos.x, a.pos.z - q.pos.z) - hyp(b.pos.x - q.pos.x, b.pos.z - q.pos.z));
  // A short, directed reply, with priority over generic gestures.
  // On a live turnover this only queues a cue for the next safe pause.
  if(p && (k==='viol'||k==='steal' && o.on)){
    const lost=k==='viol'?p:o.on;
    const mate=near(lost,teams[lost.team],7)[0];
    if(mate){
      lost.A.an.reaction.feel.apology=mate;
      lost.A.an.reaction.feel.apologyLife=k==='viol'?2.4:5;
    }
  }
  if(k==='score' && p){
    const mate=o.asst || near(p,teams[p.team],2.2)[0];
    if(mate && mate!==p && mate.A){
      const dist=hyp(p.pos.x-mate.pos.x,p.pos.z-mate.pos.z);
      if(o.asst && dist<9 && !o.exchange){
        p.lookQ={q:mate,t:.9};
        mate.lookQ={q:p,t:.78};
        blSoon(p,WL('gPass'),.16,{move:1,any:1,to:mate});
      }
      if(o.big && dist<1.7){
        const feel=p.A.an.reaction.feel;
        const bump=dist<1.14 && (feel.pairCount%2===0 || feel.run>=2);
        blPair(p,mate,bump?'chestBump':'pFive',.12);
      }
    }
  }
  if(k==='end'){
    const winners=teams[o.win];
    let a,b,d=4.2;
    for(let i=0;i<winners.length;i++)for(let j=0;j<i;j++){
      const u=winners[i],v=winners[j];
      if(!u?.A || !v?.A || u.fallen || v.fallen)continue;
      const gap=hyp(u.pos.x-v.pos.x,u.pos.z-v.pos.z);
      if(gap<d){a=u;b=v;d=gap}
    }
    if(a)blPair(a,b,'chestBump',.18);
  }
  if (k === 'foul') { blSoon(p, BLG.foulBy, rand(0.25, 0.5), { ref: 1 }); if (o.on) { blSoon(o.on, BLG.foulOn, rand(0.8, 1.2)); const m = near(o.on, teams[o.on.team], 6); if (o.ft && m[0] && Math.random() < 0.8) blPair(o.on, m[0], pick(['pFive', 'pFive2', 'pSlap', 'pPat', 'pShake']), 0.9); if (m[1]) blSoon(m[1], BLG.cheer, rand(0.5, 1)); } const d = near(p, teams[p.team], 7); if (d[0]) blSoon(d[0], Math.random() < 0.5 ? BLG.beat : BLG.cheer, rand(0.7, 1.4)); }
  else if (k === 'viol' && p) { blSoon(p, BLG.viol, rand(0.25, 0.45)); const m = near(p, teams[p.team], 9); if (m[0]) blSoon(m[0], BLG.cheer, rand(0.6, 1.2)); const q = near(p, teams[1 - p.team], 9); if (q[0]) blSoon(q[0], BLG.cheer, rand(0.3, 0.8)); if (q[1] && Math.random() < 0.5) blSoon(q[1], BLG.big, rand(0.5, 1)); }
  else if (k === 'score') { const T = o.team; if (p && !o.big && Math.random() < 0.55) blSoon(p, o.three ? WL('gThree2:3 gPump gSleep gBrush') : o.asst ? WL('gPass:5 gThumb gPump') : BLG.big, 0.6, { move: 1, any: 1 }); const m = p ? near(p, teams[T], 8) : []; if (m[0]) blSoon(m[0], BLG.cheer, rand(0.4, 0.9), { move: 1, any: 1 }); if (m[1] && Math.random() < 0.5) blSoon(m[1], BLG.cheer, rand(0.6, 1.2), { move: 1, any: 1 }); const g = p ? near(p, teams[1 - T], 5) : []; if (g[0] && Math.random() < 0.75) blSoon(g[0], BLG.beat, rand(0.3, 0.7), { move: 1, any: 1 }); if (g[1] && Math.random() < 0.3) blSoon(g[1], BLG.beat, rand(0.6, 1.1), { move: 1, any: 1 }); }
  else if (k === 'miss') { if (p && nearestOpp(p)[1] > 1.6 && Math.random() < 0.3) blSoon(p, WL('gPalm gDang gHead wDrop gMadClap'), 0.35, { move: 1, any: 1, far: 1 }); }
  else if (k === 'block') { if (Math.random() < 0.6) blSoon(p, WL('gKong gPump gHouse gNo gSmall gYap'), 0.95, { move: 1, any: 1, far: 1 }); }
  else if (k === 'ft') { const f = S.ft; if (f && f.k < f.n - 1 || f && f.keep) { const m = near(p, teams[p.team].filter(q => q.ftSpot), 7); if (m[0] && Math.random() < 0.75) blPair(p, m[0], pick(['pFive', 'pSlap', 'pFive2']), 0.35); else blSoon(p, o.made ? BLG.ftDone : BLG.ftMiss, 0.35); } }
  else if (k === 'end') for (const t of [0, 1]) for (const q of teams[t]) blSoon(q, t === o.win ? BLG.win : BLG.lose, rand(0.1, 1.6));
}
// 兩個人面對面：擊掌、拍肩、握手；q 走到 p 面前，手碰到的那一刻兩邊對齊
function blPair(p,q,clip,wait=0){
  const bump=clip==='chestBump';
  if(!p.A || !q.A || p===q || p.team!==q.team || p.pairing || q.pairing ||
    !bump && !db.by[clip] || isUser(q) && inp.mag>.2 || BLQ.pairs.length>2)return;
  if(BLQ.pairs.some(g=>g.p===p||g.q===p||g.p===q||g.q===q))return;
  BLQ.pairs.push({p,q,clip,wait,t:0,st:0,bump,pulse:0});
}
function bumpPose(g,dt){
  const t=g.t2+=dt;
  // Both partners load the knees first. Leave body and cloth separation
  // to the normal solver, including a third player entering the space.
  const load=smooth(0,.15,t)*(1-smooth(.15,.33,t));
  const contact=smooth(.16,.36,t)*(1-smooth(.37,.57,t));
  const land=smooth(.4,.56,t)*(1-smooth(.57,.81,t));
  g.pulse=contact-.67*load-.58*land;
  // Estimate the remaining reach while both feet are still planted.
  // Freeze the bend at lift-off so the collision response cannot feed
  // back into the shoulders and cause a second bob at contact.
  if(t<=.18){
    const a=g.p.A.body.P,b=g.q.A.body.P,i=BN.UpperChest*3;
    const gap=hyp(a[i]-b[i],a[i+2]-b[i+2]);
    g.lean=clamp((gap-.244)/.61,.39,.74);
  }
  if(t>=.30 && t<.48 && !g.snd){
    const a=g.p.A.body.P,b=g.q.A.body.P,i=BN.UpperChest*3;
    if(hyp(a[i]-b[i],a[i+2]-b[i+2])<.209*(g.p.scale+g.q.scale)){g.snd=true;sfx.bump?.(.32)}
  }
  if(t>=.83)pairEnd(g);
}
const pairEnd = g => { for (const a of [g.p, g.q]) { if (a.pairing === g) a.pairing = null; a.pairR = null; } g.done = true; };
function updatePairs(dt) {
  if(!BLQ.pairs.length)return;
  for (const g of BLQ.pairs) {
    const {p,q}=g;
    const unsafe=a=>a.fallen || !a.onCourt || a.hidden || a.dunk || a.unhook ||
      a.A.rim || a.A.bl.on || ball.holder===a || ball.pass?.to===a && ball.state==='pass' ||
      isUser(a) && (inp.mag>.12 || inp.b1Down || inp.b4Down);
    if(unsafe(p)||unsafe(q)){pairEnd(g);continue}
    if (g.wait > 0) { g.wait -= dt; if (g.wait > 0) continue; } if (g.st === 0) { if (blFree(p) <= 0.3 && !(S.phase==='dead' && S.timer>1.12) && !(S.phase === 'ft' && S.ft.shooter === p) || p.action && p.action !== 'gest' || q.action && q.action !== 'gest' || p.fallen || q.fallen) { g.done = true; continue; } g.st = 1; p.pairing = q.pairing = g; for (const a of [p, q]) { if (a.action === 'gest') a.A.an.endAct(); if (a.A.an.ov) a.A.an.ov.out = true; } }
    g.t += dt; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, d = hyp(dx, dz) || 1, D = g.bump ? .344*(p.scale+q.scale) : g.clip === 'pPat' ? .358*(p.scale+q.scale) : 1.02, stop = S.phase === 'live' || S.phase === 'inbound' || S.phase === 'replay' || S.phase === 'timeout' || S.phase === 'break' || S.phase === 'ft' && (S.ft.stage === 'aim' && S.ft.shooter === p && S.ft.t > 0.5 || S.ft.stage === 'flight'); if (stop || g.t > 4 || g.st === 1 && g.t > 2.4) { pairEnd(g); continue; }
    g.space=D;
    if(g.bump && g.st===2){bumpPose(g,dt);continue}
    if (g.st === 1) { if (d < D + (g.bump?.085:.21) && Math.abs(wrap(dirTo(p, q.pos.x, q.pos.z) - p.facing)) < 0.7 && Math.abs(wrap(dirTo(q, p.pos.x, p.pos.z) - q.facing)) < 0.7) { g.st = 2; g.t2 = 0;
      for(const a of [p,q]){
        a.emo=null;
        const r=a.A.an.reaction;
        r.feel.pairCount++;
        r.react(g.bump?.95:.56,.23,0,1.04,a===p?q:p);
      }
      if(g.bump){
        emo(p,'joy',1.15,3);emo(q,'grin',1.15,3);
        continue;
      }
      const c = db.by[g.clip], hit = c.i.hit, one = g.clip === 'pPat', f0 = Math.max(0, hit - 13); for (const a of one ? [q] : [p, q]) { if (a.A.an.ov) a.A.an.absorb(); gesture(a, g.clip, { mir: false, inT: 0.16 }); a.A.an.ov.f = c.s + f0; if (c.j.fx) emo(a, pick(c.j.fx), 1.6, 3); } g.hit = (hit - f0) / 30; if (one) { blh0(p); gesture(p, 'hFront', { hold: 0.6 }); emo(p, pick(['soft', 'nod', 'smile']), 1.6, 3); } } }
    else { g.t2 += dt; const e = g.t2 - g.hit, w = smooth(-0.24, -0.03, e) * (1 - smooth(g.clip === 'pPat' ? 0.9 : g.clip.startsWith('pShake') ? 0.8 : 0.05, g.clip === 'pPat' ? 1.2 : g.clip.startsWith('pShake') ? 1.05 : 0.24, e)), ux = dx / d, uz = dz / d, PU = BN.UpperChest * 3, hy = (p.A.body.P[PU + 1] + q.A.body.P[PU + 1]) / 2 + (g.clip === 'pFive' || g.clip === 'pFive2' ? 0.24 : -0.24), mx = (p.pos.x + q.pos.x) / 2, mz = (p.pos.z + q.pos.z) / 2;
      if(g.clip==='pPat'){
        // Tap twice, then retract the hand out to the side of the
        // ribs before yielding to the walking clip. Directly fading
        // from the far shoulder can pull the thumb through the jersey.
        const P=p.A.body.P,Q=q.A.body.P,i=BN.LArm*3,j=BN.RArm*3;
        const back=smooth(.55,1.04,e);
        const lift=.046*Math.sin(Math.min(1,Math.max(0,e/.52))*Math.PI*2)**2;
        const x=Q[j]+(.156*uz-.17*ux)*q.scale;
        const z=Q[j]-(.156*ux+.17*uz)*q.scale;
        q.pairR={x:lerp(P[i],x,back),y:lerp(P[i+1]+.075+lift,Q[j+1]-.29*q.scale,back),
          z:lerp(P[i+2],z,back),w,hl:.037,n:[-back*uz,back-1,back*ux]};
      } else { p.pairR = { x: mx - ux * 0.012, y: hy, z: mz - uz * 0.012, w, hl: 0.015, n: [ux, 0, uz] }; q.pairR = { x: mx + ux * 0.012, y: hy, z: mz + uz * 0.012, w, hl: 0.015, n: [-ux, 0, -uz] }; }
      // Follow the palm from wrist to middle finger. In a shoulder
      // pat the fingertips can land while the wrist is still clear.
      const pat=g.clip==='pPat';
      if(!g.snd && e>-.05 && e<(pat?.58:.18)){
        const P=p.A.body.P,Q=q.A.body.P;
        const gap=pat?segGap(P,BN.LShoulder,BN.LArm,Q,BN.RHand,39):
          segGap(P,BN.RHand,39,Q,BN.RHand,39);
        const threshold=pat?.135*p.A.k+.048*q.A.k:.062*(p.A.k+q.A.k);
        if(gap<threshold){g.snd=true;sfx.slap?.()}
      }
      if (e > (g.clip === 'pPat' ? 1.5 : g.clip.startsWith('pShake') ? 1.3 : 0.6)) pairEnd(g); }
  } BLQ.pairs = BLQ.pairs.filter(g => !g.done);
}
const blh0 = p => p.blh || (p.blh = []);
// 兩個隊友聊天：一個比手勢講、一個聽，講完換人
function blTalk(p, dt) {
  const q = teams[p.team].filter(r => r !== p && !blBusy(r) && !r.chat && blFree(r) > 1.2 && speedOf(r) < 0.5).map(r => [hyp(r.pos.x - p.pos.x, r.pos.z - p.pos.z), r]).filter(x => x[0] < 3.6).sort((a, b) => a[0] - b[0])[0]; if (!q) return false; const r = q[1]; p.chat = { q: r, t: rand(2.6, 5) }; r.chat = { q: p, t: p.chat.t }; if (!blDo(p, blPick(p, BLG.talk, { T: 3.5 }))) { p.chat = r.chat = null; return false; } blDo(r, blPick(r, BLG.hear, { T: 4 }), { nof: 1 }); r.blT = rand(1.8, 2.6); return true;
}
function bodyLang(dt) {
  const ph = S.phase; updatePairs(dt); if (ph !== BLQ.ph) { BLQ.ph = ph; for (const p of players) { p.blT = ph === 'inbound' ? Math.max(p.blT || 0, rand(0.4, 6)) : ph === 'dead' ? rand(0.3, 3.2) : rand(0.2, 2); if (ph === 'live') p.chat = null; } }
  for (const p of players) {
    if (!p.A) continue; const an = p.A.an, on = p.blOn, u = isUser(p), free = blFree(p);
    // Stop walking/stretching overlays before the official bounces
    // the ball. The shooter and lane players can still acknowledge
    // one another between attempts.
    if(ph==='ft' && on && !on.full && an.ov===on.O && free<=0 && !p.pairing)
      an.ov.out=true;
    // Yield the arms before a catch, switch of possession or player takeover.
    if(on?.signal&&an.ov===on.O&&(ph!=='live'||u||ball.holder!==on.signal||
       on.signal.passTo||p.action||p.oop||p.cutting>0||p.closeT>0))an.ov.out=true;
    if (on) { const cur = on.full ? an.act : an.ov; if (cur !== on.O) p.blOn = null; else if (on.full) { const go = ph === 'live' || ph === 'inbound' && (S.ib && (p === S.ib.thrower || p === S.ib.receiver) || S.ib && S.ib.step === 'passed') || free <= 0 || u && inp.mag > 0.12 || p.pairing || p.ftSpot && hyp(p.pos.x - p.ftSpot.x, p.pos.z - p.ftSpot.z) > 1.1; if (go) { an.hl = 0.12; an.endAct(); p.blOn = null; } } else if (!on.k && (ball.holder === p || ball.state === 'pass' && ball.pass && ball.pass.to === p || p.guard && ph === 'live' && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 4 || ball.state === 'loose' && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 3.5 || p.boxing || p.screening)) an.ov.out = true; else if (on.k && (ball.holder !== p || !p.drib || p.action || p.mv || nearestOpp(p)[1] < 1.5)) an.ov.out = true; }
    if(an.reaction?.exchange)exchangeStep(p,S,ball,dt,u && (inp.mag>.1 || inp.b1Down || inp.b2Down || inp.b4Down));
    if(responseStep(p,dt,free))continue;
    const feel=an.reaction?.feel;
    if(feel?.apology){
      const mate=feel.apology;
      if((feel.apologyLife-=dt)<=0 || !mate.onCourt || mate.hidden)feel.apology=null;
      else if(ph==='dead' && S.timer>.48 && !blBusy(p) && !p.A.bl.on){
        feel.apology=null;
        p.lookQ={q:mate,t:1.23};
        blDo(p,feel.id%2?'gMyBad':'eShrug2',{move:1});
        blSoon(mate,WL('gThumb gClap gCalm'),.21,{any:1,move:1,to:p});
      }
    }
    if (p.chat) { p.chat.t -= dt; if (p.chat.t <= 0 || free <= 0 || p.chat.q.chat === null) p.chat = null; }
    if (p.blq && p.blq.length) { for (let i = p.blq.length - 1; i >= 0; i--) { const e = p.blq[i]; if ((e.wait -= dt) > 0) continue; if (p.action === 'gest' && !p.pairing) an.endAct(); if (blBusy(p) && e.wait > -0.9) continue; p.blq.splice(i, 1); if (blBusy(p) || ball.holder === p && ph === 'live') continue; if (e.o.far && ph === 'live' && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 3.5) continue; const T = e.o.any ? 3 : Math.max(0, free); if (T <= 0.4) continue; const n = blPick(p, e.L, { T: Math.max(1.8, T), move: e.o.move || speedOf(p) > 0.7 }); let rf = null; if (e.o.ref) for (const q of refs) if (q.A && !q.hidden && (!rf || hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < hyp(rf.pos.x - p.pos.x, rf.pos.z - p.pos.z))) rf = q; if(e.o.to && (ph==='live' || !e.o.to.onCourt || ball.holder===p || p.pairing || p.A.bl.on))continue; if (n && blDo(p, n, { move: e.o.move, yaw: rf ? dirTo(p, rf.pos.x, rf.pos.z) : null })) { if(e.o.to)p.lookQ={q:e.o.to,t:1.25,point:n==='gPass'}; if (rf) { p.lookQ = { q: rf, t: 2.4 }; rf.argue = { q: p, t: 3, w: rand(0.5, 1) }; } p.blT = rand(1.4, 3); } } }
    if (p.lookQ && ((p.lookQ.t -= dt) <= 0 || ph === 'live')) p.lookQ = null;
    if (ph === 'live') { livePlayer(p, dt); continue; } p.blT = (p.blT ?? rand(0.3, 2)) - dt; if (p.blT > 0 || free <= 0.5 || blBusy(p) || (p.blq && p.blq.length) || u && inp.mag > 0.12) continue; if (ball.holder === p) { p.blT = 1; continue; }
    if(ph==='ft'){
      // Keep the lane on the shooter and official. Save conversation,
      // stretching and off-court idle gestures for other stoppages.
      p.blT=1.22+(p.idx%3)*.31;
      if(!p.pairing && p!==S.ft?.shooter && speedOf(p)<.42){
        const L=p.sta<.55?BLG.lineRest:BLG.lineWait;
        const n=blPick(p,L,{T:free,move:true});
        if(n)blDo(p,n,{move:1,nof:true});
      }
      continue;
    }
    const mv_ = speedOf(p) > 0.7; p.blT = rand(0.8, 3.6); if (Math.random() < (ph === 'inbound' ? 0.6 : 0.22)) continue; const tired = p.sta < 0.5 && Math.random() < 0.75 - p.sta * 0.8, q1 = S.quarter === 1 && ph === 'tipoff';
    if(!mv_ && idleResponse(p,free,tired))continue;
    if (!mv_ && !tired && ph !== 'inbound' && free > 1.8 && Math.random() < 0.34 && blTalk(p, dt)) continue; const own=habit(p,{T:free,move:mv_||ph==='inbound'},db,BLQ.hist,blh0(p),HAB[p.uid]||[]);
    if(own && blDo(p,own,{move:mv_||ph==='inbound'}))continue;
    const L = mv_ ? BLG.walk : tired ? BLG.tired : ph === 'tipoff' || Math.random() < 0.16 ? BLG.warm : p.chat ? BLG.talk : BLG.idle, n = blPick(p, L, { T: Math.max(1.6, free), move: mv_ || ph === 'inbound' }); if (n) blDo(p, n, { move: mv_ || ph === 'inbound' });
  }
}
// 比賽進行中：控球的人用空著的手叫戰術、防守的人指位置
function livePlayer(p, dt) {
  p.blT = (p.blT ?? 2) - dt; if (p.blT > 0 || blBusy(p)) return; p.blT = rand(2.2, 6);
  if (ball.holder === p) { if (p.drib && !isUser(p) && !p.mv && !p.post && distB(p) > 7.6 && nearestOpp(p)[1] > 1.9 && speedOf(p) < 4 && Math.random() < 0.75) { const n = blPick(p, BLG.play); if (n) blDo(p, n, { arms: true, mir: p.A.hand === 1, k: 1, move: 1 }); } return; }
  if(isUser(p)||ball.state!=='held'||!ball.holder)return;
  const attack=p.team===ball.holder.team;
  const mark=attack?ball.holder:manOf(p);
  if(!mark)return;
  const options=signalOptions(p,ball,S,mark,nearestOpp(p)[1],distB(attack?p:mark),teams[p.team]);
  if(!options)return;
  const n=chooseSignal(options,p,BLQ.hist,db.by);
  if(n&&blDo(p,n,{move:1,mir:mirrorSignal(n,p,mark)}))p.blOn.signal=ball.holder;
}
