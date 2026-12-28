import {spinOnFinger} from './finger-spin.js';

// ================= 重播 =================
// 直接錄下每個人的骨架矩陣（每秒 30 格），重播時兩格之間內插，慢動作也很順
const REC = { f: [], pool: [], list: [], max: 170, acc: 0 }, RBN = 56 * 16;   // 44 根骨頭＋12 根輔助骨（肩、腋下、手肘、膝蓋）
// Store the actual floor contact between samples. Straight interpolation
// from a falling ball to a rising ball cuts across the bottom of the arc.
function bounceKey(dt){
  const h=ball.holder?.A.bl;
  const hit=h?.m==='drib' && h.impact;
  return hit && hit.age>0 && hit.age<dt ? {u:1-hit.age/dt,x:hit.x,z:hit.z} : null;
}
function replayPoint(out,a,b,u,hit){
  if(!hit)return out.set(lerp(a[0],b[0],u),lerp(a[1],b[1],u),lerp(a[2],b[2],u));
  const t=u<hit.u?u/hit.u:(1-u)/(1-hit.u),v=u<hit.u?a:b;
  return out.set(lerp(v[0],hit.x,t),lerp(v[1],BALL_R,t),lerp(v[2],hit.z,t));
}
const replaySpin=new THREE.Quaternion();
function recordFrame(dt) {
  if(!(dt>0))return;
  REC.acc+=dt;
  if(REC.acc<.0333)return;
  const t=REC.acc,L=REC.list;
  REC.acc=0;
  // Keep the live roster in one slot table. Never interpolate across a
  // substitution or a change of visible officials, even for identical kits.
  let count=0,changed=false;
  for(let group=0;group<2;group++){
    const people=group?refs:players;
    for(const p of people){
      if(!p.A || p.hidden)continue;
      if(L[count]!==p){L[count]=p;changed=true}
      count++;
    }
  }
  if(changed || count!==L.length){L.length=count;REC.f.length=0}
  // Reuse the same 170 slots after a lineup reset as well as on wrap.
  // All samples retain full-precision matrices, kit motion and face weights.
  const slot=REC.f.length;
  const f=slot===REC.max ? REC.f.shift() :
    (REC.pool[slot]??={b:[],q:[],sq:new Float32Array(BSH.d.length)});
  if(!f.m || f.m.length<count*RBN){
    const cap=Math.max(count,10+refs.length);
    f.m=new Float32Array(cap*RBN);
    f.e=new Float32Array(cap*24);
    f.kit=new Float32Array(cap*5);
    f.sweat=new Float32Array(cap);
    f.sweatTime=new Float32Array(cap);
    f.clothWet=new Float32Array(4*cap);
    f.browDry=new Float32Array(2*cap);
  }
  f.L=L;f.dt=t;
  for(let i=0;i<count;i++){
    const p=L[i],body=p.A.body,u=body.mat.userData.u,o=i*5;
    f.sweat[i]=u.uSweat?.value||0;
    f.sweatTime[i]=u.uSweatTime?.value||0;
    u.uClothWet.value.toArray(f.clothWet,4*i);
    u.uBrowDry.value.toArray(f.browDry,2*i);
    u.uSway.value.toArray(f.kit,o);
    f.kit[o+3]=u.uHem.value.z;f.kit[o+4]=u.uHem.value.w;
    const E=p.face?.E;
    if(E)for(let k=0;k<6;k++)E[k].toArray(f.e,i*24+k*4);
    else f.e.fill(0,i*24,i*24+24);
    const sk=body.sk;
    f.m.set(sk.replayBones??=sk.data.subarray(0,RBN),i*RBN);
  }
  ball.pos.toArray(f.b);f.hit=bounceKey(t);
  ballMesh.quaternion.toArray(f.q);f.sq.set(BSH.d);
  REC.f.push(f);
}
function startReplay() {
  const hl = S.highlight; S.highlight = null; if (REC.f.length < 45) return false; let acc = 0, i = REC.f.length - 1; const back = hl.kind === 'jump' ? 4.2 : 3.4; while (i > 0 && acc < back) acc += REC.f[i--].dt; const F = REC.f.slice(i); let T = 0; for (const f of F) { f.t = T; T += f.dt; }
  S.replay = { F, T, t: 0, side: hl.side, kind: hl.kind, who: hl.who, saved: ball.pos.clone(), cut: 0, cam: Math.random() < 0.5 ? 0 : 1 }; S.phase = 'replay'; { const k = hl.kind === 'dunk' ? 'rdunk' : hl.kind === 'layup' ? 'rlay' : hl.three ? 'r3' : null; if (k) talk(k, { pri: 5, ok: () => S.phase === 'replay', wait: 0.12, gap: 60 }); } for (const p of players) p.A.body._keep = p.A.body.sk.data.slice(0, RBN); for (const r of refs) if (r.A) r.A.body._keep = r.A.body.sk.data.slice(0, RBN); replayCam(S.replay); applyFrame(0); return true;
}
// 重播機位：幾個位置裡挑「鏡頭到籃框之間最少人擋」的（球員、裁判逐格看，場邊的啦啦隊、吉祥物、教練、攝影看現在站哪）；還是貼在鏡頭前的人這段重播不畫
const bonePt = (M, q, c, b, o) => { const x = c[b*3], y = c[b*3+1], z = c[b*3+2]; o[0] = M[q] * x + M[q+4] * y + M[q+8] * z + M[q+12]; o[1] = M[q+1] * x + M[q+5] * y + M[q+9] * z + M[q+13]; o[2] = M[q+2] * x + M[q+6] * y + M[q+10] * z + M[q+14]; return o; };
function replayCam(R) {
  const s = R.side, F = R.F, jump = R.kind === 'jump', C = jump ? [[s * 3.0, 2.1, 9.6], [s * 4.6, 3.3, 9.8]] : [[s * (HX + 1.5), 1.5, 4.4], [s * (BASKET_X - 5.4), 1.3, 7.2], [s * (HX + 1.2), 3.0, 3.6], [s * (BASKET_X - 4.6), 2.9, 7.6], [s * (HX + 1.5), 1.5, -4.4]], pref = jump ? 0 : R.cam ? 0 : 1, tx = s * BASKET_X, ty = 2.0, tz = 0, o = [0, 0, 0], rec = new Set(F[0].L), still = staff.filter(p => p.A && !p.hidden && !rec.has(p) && p.A.body.group.visible);
  let best = 0, bs = 1e9, hide = null; C.forEach((c, ci) => { let sc = ci === pref ? 0 : ci < 2 ? 0.35 : 1.3 + ci * 0.05; const near = new Set(), dx = tx - c[0], dy = ty - c[1], dz = tz - c[2], L2 = dx * dx + dy * dy + dz * dz;
    const see = (p, w) => { const ex = o[0] - c[0], ey = o[1] - c[1], ez = o[2] - c[2], u = (ex * dx + ey * dy + ez * dz) / L2, d = Math.hypot(ex, ey, ez); if (u < 0.02 || u > 0.8) return; const off = Math.hypot(ex - dx * u, ey - dy * u, ez - dz * u), wide = 0.32 + d * 0.16; if (p === R.who) return; if (d < 2.3 && off < wide * 1.7) near.add(p); else if (off < wide) sc += 0.05 * w * clamp(5 / d, 0.3, 2); };
    for (let i = 0; i < F.length; i += 4) { const f = F[i]; for (let k = 0; k < f.L.length; k++) for (const b of [BN.Head, BN.UpperChest]) { bonePt(f.m, k * RBN + b * 16, f.L[k].A.body.c.jp, b, o); see(f.L[k], 1); } }
    for (const p of still) for (const b of [BN.Head, BN.UpperChest]) { bonePt(p.A.body.sk.data, b * 16, p.A.body.c.jp, b, o); see(p, F.length / 4); }
    sc += near.size * 0.12; if (sc < bs) { bs = sc; best = ci; hide = near; } });
  R.cp = C[best]; R.hide = hide; R.base = !jump && (best === 0 || best === 2 || best === 4);
}
// 鏡頭前面太近的人（頭離鏡頭不到兩公尺）先不畫：重播、特寫不會被一顆頭擋住半個畫面
function tooClose(p) { if (S.replay && S.replay.who === p) return false; const b = p.A.body, o = tooClose.o || (tooClose.o = [0, 0, 0]), c = camera.position; bonePt(b.sk.data, BN.Head * 16, b.c.jp, BN.Head, o); return Math.hypot(o[0] - c.x, o[1] - c.y, o[2] - c.z) < 1.9; }
function applyFrame(t) { const R = S.replay, F = R.F; let i = 0; while (i < F.length - 2 && F[i + 1].t <= t) i++; const a = F[i], b = F[i + 1], u = clamp((t - a.t) / Math.max(1e-3, b.t - a.t), 0, 1); a.L.forEach((p, k) => { const D_ = p.A.body.sk.data, o = k * RBN, A = a.m, B = b.m; for (let j = 0; j < RBN; j++) D_[j] = A[o + j] + (B[o + j] - A[o + j]) * u; p.A.body.sk.boneTexture.needsUpdate = true; const cloth = p.A.body.mat.userData.u, j = k*5;
    if(cloth.uSweat && a.sweat)cloth.uSweat.value=lerp(a.sweat[k],b.sweat[k],u);
    if(cloth.uSweatTime && a.sweatTime)cloth.uSweatTime.value=lerp(a.sweatTime[k],b.sweatTime[k],u);
    cloth.uBrowDry.value.set(lerp(a.browDry[2*k],b.browDry[2*k],u),
      lerp(a.browDry[2*k+1],b.browDry[2*k+1],u));
    const w=4*k;
    cloth.uClothWet.value.set(lerp(a.clothWet[w],b.clothWet[w],u),
      lerp(a.clothWet[w+1],b.clothWet[w+1],u),lerp(a.clothWet[w+2],b.clothWet[w+2],u),
      lerp(a.clothWet[w+3],b.clothWet[w+3],u));
    cloth.uSway.value.set(lerp(a.kit[j], b.kit[j], u), lerp(a.kit[j+1], b.kit[j+1], u), lerp(a.kit[j+2], b.kit[j+2], u));
    cloth.uHem.value.z = lerp(a.kit[j+3], b.kit[j+3], u); cloth.uHem.value.w = lerp(a.kit[j+4], b.kit[j+4], u);
    const E = p.face && p.face.E; if (E && a.e) for (let q = 0; q < 6; q++) { const o2 = k * 24 + q * 4; E[q].set(lerp(a.e[o2], b.e[o2], u), lerp(a.e[o2 + 1], b.e[o2 + 1], u), lerp(a.e[o2 + 2], b.e[o2 + 2], u), q === 5 ? 1 : lerp(a.e[o2 + 3], b.e[o2 + 3], u)); } }); replayPoint(ball.pos,a.b,b.b,u,b.hit); ballMesh.quaternion.fromArray(a.q).slerp(replaySpin.fromArray(b.q),u); if (a.sq && b.sq) for (let i = 0; i < 9; i++) BSH.d[i] = lerp(a.sq[i], b.sq[i], u); }
function updateReplay(dt) { const R = S.replay, slow = R.t > R.T - 2.3 && R.t < R.T - 0.4 ? 0.36 : 0.8; R.t += dt * slow; applyFrame(Math.min(R.t, R.T)); if (R.t >= R.T) finishReplay(); }
function finishReplay() { const R = S.replay; S.replay = null; ball.pos.copy(R.saved); BSH.d.set([1, 1, 1, 0, 0, 0, 0, 0, 0]); BSH.k = BSH.kv = 0; BSH.ct = 9; for (const p of [...players, ...refs]) if (p.A && p.A.body._keep) { if(p.A.an.reaction)syncSweat(p.A); p.A.body.sk.data.set(p.A.body._keep); p.A.body.sk.boneTexture.needsUpdate = true; } S.phase = 'dead'; S.timer = 0.01; S.afterReplay = true; CAM.cut = true; }
function skipCinematic() { if (S.phase === 'replay') finishReplay(); else if (S.phase === 'intro') S.introT = 99; }

// ================= 賽前介紹 =================
const IN = { t0: 2.98, per: .9 }, introWho = k => k < 5 ? teams[0][4 - k] : teams[1][k - 5];
function startIntro() {
  leaveShowcase();
  S.phase = 'intro'; S.introT = S.boothElapsed = 0; S.introCard = S.introB = false; S.introH = 0; ball.pos.set(0, -5, 0);
  $('introCard').innerHTML = '';
  for (let t = 0; t < 2; t++) teams[t].forEach((p, i) => { setPos(p, (t ? 1 : -1) * (1.3 + i * 0.95), 1.6, 0); p.intro = 'ui'; p.amb = null; });
  pbpReset(); booth(); if (!talk('pre', { pri: 6, ok: () => S.phase === 'intro', gap: 60, wait: 0.3 })) (S.clubs[0] === 0 && S.clubs[1] === 1 ? cast : (_, o) => live([['=hello', 't:vsa', { s: 't:vsb', t: 1 }]], { ...o, team: 0, must: true, gap: 0 }))(['open'], { pri: 6, ttl: 3, then: [SIDE(['kh.0'], 1, { who: 0, pri: 6, ttl: 2, then: [SIDE(['kh.1'], 1, { who: 1, pri: 6, ttl: 2 })] })] });
}
// 站定亮相：20 個人各有自己的站姿（ui＋背號），有的手上拿球；表情是自己的招牌表情
const uiName = p => sig(p, 'ui'), WIDE = new Set(['ce0', 'ce109']);
function posed(p, dt, yaw) {
  const A = p.A, an = A.an, n = uiName(p); if (!n) { amb(p, null); steer(p, 0, 0, yaw); A.setMode('free'); A.look = camera.position; stepActor(p, dt); return; }
  const c = db.by[n], o = { hl: 0.15, rate:(S.phase==='intro'?1.29:1.10)+p.role*.024, tgt: { x: p.pos.x, z: p.pos.z, yaw } }; let first = false; if (p.amb !== n) { first = true; if (A.bl.on) A.drop(); seq(p, n, { ...o, start: Math.floor(rand(0, c.l * 0.8)) }); an.fresh = true; if (c.b != null) A.take(p.pos.x, 1.2, p.pos.z, 'act'); } else if (!ambOn(p)) seq(p, n, o);
  if(first) p.poseOwn=true, p.poseWait=.25+((p.num*7+p.team*3)%13)*.128;
  if(!A.bl.on && !an.ov && !first){
    p.poseWait-=dt;
    if(p.poseWait<=0){
      // 站成一排亮相：先做自己的招牌動作；雙手平舉、往旁邊伸太遠的會碰到隔壁的人，跳過
      let variant=p.poseOwn ? trademark(p) : nextCelebration(p);p.poseOwn=false;for(let k=0;k<6 && WIDE.has(variant.clip);k++)variant=nextCelebration(p);
      sigCeleb(p,variant,S.phase==='intro'?1.28:1.06);
      p.poseWait=.55+(variant.id%11)*.112;
    }
  }
  A.look = n==='ui11' ? _uiB.set(A.bl.x,A.bl.y-.061,A.bl.z+.13) : c.j && c.j.lk === 2 ? _uiB.set(A.bl.x, A.bl.y, A.bl.z) : camera.position; stepActor(p, dt);
  if (n==='ui11' && A.bl.on && A.body.c.build?.parts)spinOnFinger(A,yaw,dt);
  if (first) A.bl.ox = A.bl.oy = A.bl.oz = 0; turnTo(p, yaw, dt);
}
const _uiB = V3(), UIB = []; function unpose() { for (const p of players) if (p.A) { if (p.A.bl.on) p.A.drop(); amb(p, null); p.A.an.ov = null; p.cel=null; p.A.hands=null; p.A.hd=null; p.A.lkw=1; p.intro = null; } }
// 亮相時手上的球（跟比賽用球同一顆模型）
function uiBalls() { let n = 0; if (S.phase === 'title' || S.phase === 'intro' && !S.introB) for (const p of players) if (p.A && p.A.bl.on && p.A.body.group.visible) { const m = UIB[n] || (UIB[n] = (() => { const q = new THREE.Mesh(ballMesh.geometry, ballMesh.material); q.castShadow = true; q.layers.enable(1); scene.add(q); return q; })()), b = p.A.bl; m.visible = true; m.position.set(b.x, b.y, b.z); if (p.uid === 11) m.rotation.set(0, (p.A.spinTime||0)*14, 0.35); else m.rotation.set(0.5, p.num, 0.3); n++; } for (let i = n; i < UIB.length; i++) UIB[i].visible = false; }
// 什麼時候切到轉播台：開場聊天、暫停中段、節間一開始
function boothTime() { if (!VO.side.length || AUTO || crew.some(p => !p.dressed || !p.deskFit)) return false; const p = S.phase, t = TK.d; if (p === 'intro') return S.introB; if (p === 'timeout') return S.showT > 2.4 && S.showT <= 2.4 + S.showB; if (p === 'break') return !!(S.brkT > 0 && t); return false; }
function updateIntro(dt) {
  for (const p of players) posed(p, dt, 0); const chat = TK.d && TK.d.ctx === 'pre' && (TK.i < TK.d.t.length || (TK.d.t[TK.i - 1][0] !== 'A' && CA.t < TK.end)) && S.introT < 90; if(S.introT>IN.t0-.26 && S.introT<IN.t0 && chat && VO.side.length && !S.boothElapsed)S.introB=true;
  if(S.introB && (!chat || (S.boothElapsed+=dt)>2.1 || S.introT>=90)){
    S.introB=false;
    if(S.introT<90)S.introT=IN.t0;
  } if (!S.introB && !(S.introT >= IN.t0 && S.introT < IN.t0 + 0.12 && speaking('A') && (S.introH += dt) < 2.6)) S.introT += dt;   // 主播把話講完，才一個一個唱名
  // 主播開場白配空拍 → 切到轉播台聊天 → 最後一句回到場上介紹先發
  // 先發介紹：鏡頭從左到右一個一個帶過去，帶到誰就換誰的名字，那個人也會換上自己的招牌表情
  const k = S.introB || S.introT < IN.t0 ? -1 : Math.floor((S.introT - IN.t0) / IN.per + 0.12); if (k !== S.introCard && k >= 0 && k < 10) { S.introCard = k; const p = introWho(k); live([['nm']], { p, pri: 6.5, ttl: 0.3, must: true, gap: 0 }); $('introCard').innerHTML = `<div class="lu one c${p.team}" key="${k}"><b>${p.num}</b><p><span>${p.name}</span><small>${TEAM_INFO[p.team].name}　${POS_NAMES[p.role]}　${p.hcm} cm　${p.arch}</small><small class="hb">${(profileOf(p.uid) || {}).nature || ''}　最愛${HOBBY[p.uid] || '籃球'}</small></p></div>`; $('intro').classList.add('show'); if (p.fc) emo(p, p.fc[1], IN.per + 0.9, 4); } if (S.introT > IN.t0 + IN.per * 10 + 0.35) { S.introB = false; $('intro').classList.remove('show'); unpose(); startTipoff(); CAM.cut = true; } }
// 節間：先看轉播台聊幾秒，再出現數據；點一下畫面直接看數據
function showBreak() { S.brkT = 0; $('brk').classList.add('show'); }
function updateBreak(dt) { if (S.brkT > 0 && (S.brkT -= dt) <= 0) showBreak(); }
addEventListener('pointerdown', () => { if (S.phase === 'break' && S.brkT > 0) showBreak(); }, true);

// Preview live overlays on the same rig used on court. A reserve stays a
// reserve, even when selected while the other models are still loading.
let showcase=null;
const poseLabels=['握拳','食指','勝利','三分','拇指','四指','OK','電話','搖滾','張掌'];
function leaveShowcase(){
  if(!showcase)return;
  const {player:p,origin}=showcase;
  p.A.an.ov=null;p.A.hands=null;p.cel=null;p.A.hd=null;p.A.lkw=1;p.amb=null;
  p.A.body.cloth?.reset();
  setPos(p,...origin);
  showcase=null;
  document.body.classList.remove('posing');
  CAM.cut=true;
}
function selectPose(i){
  const v=celebration(i),p=showcase.player;
  showcase.variant=v;
  $('poseIndex').value=v.id+1;
  $('poseInfo').textContent='左手　'+poseLabels[v.l]+'　／　右手　'+poseLabels[v.r];
  sigCeleb(p,v);
}
function selectModel(index){
  const p=roster.flat()[index];
  if(!p?.A)return;
  leaveShowcase();
  showcase={player:p,loading:true,origin:[p.pos.x,p.pos.z,p.facing],angle:0};
  document.body.classList.add('posing');
  if(p.A.bl.on)p.A.drop();
  amb(p,null);
  p.A.an.ov=null;p.action=null;clearBenchPose(p);
  p.A.body.cloth?.reset();p.A.setMode('free');
  setPos(p,0,1.1,0);
  $('posePlayer').value=index;
  $('poseOrbit').value=0;$('poseZoom').textContent='上身特寫';
  selectPose(+$('poseIndex').value-1);
}
function stepShowcase(dt){
  const v=showcase,p=v.player;
  // Bench players are fetched in the background during the opening.
  if(v.loading){
    v.loading=false;
    for(const option of $('posePlayer').options)if(option.disabled){
      const i=+option.value;
      if(roster[Math.floor(i/10)][i%10].A)option.disabled=false;
      else v.loading=true;
    }
  }
  if(!p.A.an.ov)sigCeleb(p,v.variant);
  const goal=p.A.an.goal;
  Object.assign(goal,{vx:0,vz:0,yaw:0,tx:0,tz:1.1});
  p.A.look=_uiB.set(0,1.64,5);
  stepActor(p,dt);
}
$('browsePoses').onclick=()=>{
  $('posePlayer').replaceChildren(...roster.flat().map((p,i)=>{
    const item=new Option(CLUBS[p.club].name+'　#'+p.num+' '+p.name,i);
    item.disabled=!p.A;return item;
  }));
  selectModel(2);
};
$('posePlayer').onchange=e=>selectModel(+e.target.value);
$('posePrev').onclick=()=>selectPose(showcase.variant.id-1);
$('poseNext').onclick=()=>selectPose(showcase.variant.id+1);
$('poseShuffle').onclick=()=>selectPose(showcase.variant.id+3571);
$('poseIndex').onchange=e=>selectPose(clamp(Math.floor(+e.target.value),1,POSE_COUNT)-1);
$('poseIndex').onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')e.target.blur()};
$('poseZoom').onclick=()=>{$('poseZoom').textContent=(showcase.close=!showcase.close)?'全身':'上身特寫'};
$('poseExit').onclick=()=>{leaveShowcase();titleScene();$('browsePoses').focus()};
