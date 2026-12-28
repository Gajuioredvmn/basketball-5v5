// ================= 灌籃定格：慢動作起跳 → 看見球落入網後才定格 → 臉部特寫 → 墨散開、掛在籃框上盪 =================
// 階段：wait 等球員飛到籃框附近、rise 慢動作起跳及離手、ink1 全身水墨定格、ink2 臉部水墨特寫、back 恢復彩色看他掛框。點一下畫面可以跳過
let INKER = null, inkTry = false;
const CIN = { p: null, st: '', t: 0, T: 0, skip: false, cover: false, tr: [] }, INKON = !AUTO || params.has('ink');
function inkLoad() { if (inkTry) return; inkTry = true; get('ink.webp', 1).then(im => { INKER = new Ink(renderer, scene, im); inkWarm(); }).catch(() => { inkTry = false; }); }
// 先偷偷畫一張小的，讓顯示卡把水墨程式編譯好，第一次灌籃才不會卡一下
function inkWarm() { try { const p = players.find(q => q.A); if (p && stage) inkBody(p, true); } catch (e) { console.warn(e); } }
// 這球會不會進，起飛後就先決定好；會進的才放慢鏡頭
function cineQueue(p) { if (CIN.p && CIN.p.action !== 'hang' && CIN.st === 'back') cineEnd(); if (!INKON || !INKER || CIN.p || linked() || SET.quality === 'low' && Math.random() < 0.5 || !['live', 'practice', 'contestD'].includes(S.phase)) return; Object.assign(CIN, { p, st: 'wait', t: 0, T: 0, skip: false, cover: false, tr: [], act: p.A.an.act, dunk:p.dunk, through:false, netTime:0, clearTime:0, nextTrace:0, full: p.team === 0 || Math.random() < 0.5 }); }
function cineEnd() { const p = CIN.p; CIN.p = CIN.act = CIN.dunk = null; CIN.through = false; CIN.st = ''; CIN.need = 0; CIN.cover = false; CIN.tr.length = 0; document.body.classList.remove('ink','ink-score'); CAM.cut = true; if (p) for (const q of players) inkMark(q, 0); sfx.hush(0); }
function dunkWill(p) { // 先算好這個灌籃會不會進
  const dk = p.dunk; if (p.forceMake != null) return p.forceMake; if (dk && dk.mk != null) return dk.mk; const d = hyp(p.pos.x - basketX(p.team), p.pos.z), cd = contest(p)[1]; let q = shotProb(p, d, cd, false, 'dunk'); if (p.team === 1) q += (D().ai - 1) * 0.4 * (1 - openness(cd)); const r = Math.random() < clamp(q, 0.02, 0.99); if (dk) dk.mk = r; else p.forceMake = r; return r; }   // 記在這一次灌籃上：動作被打斷時不會變成下一次出手的結果
const TRJ = [BN.LHand, BN.RHand, BN.LFoot, BN.RFoot, BN.Hips, BN.Head, BN.LLeg, BN.RLeg];
function cineRec() {
  // A 240 Hz screen should keep the same length of brush trails as 60 Hz.
  if(CIN.T+1e-6<CIN.nextTrace)return;
  CIN.nextTrace=Math.max(CIN.nextTrace+1/60,CIN.T+.5/60);
  const P = CIN.p.A.body.P, f = new Float32Array(TRJ.length * 3 + 3); TRJ.forEach((b, i) => { f[i * 3] = P[b * 3]; f[i * 3 + 1] = P[b * 3 + 1]; f[i * 3 + 2] = P[b * 3 + 2]; }); f[24] = ball.pos.x; f[25] = ball.pos.y; f[26] = ball.pos.z; CIN.tr.push(f); if (CIN.tr.length > 90) CIN.tr.shift(); }
// Only the scoring plane can confirm the finish. The animation event,
// a predicted make and grabbing the rim all happen before the crossing.
function cineScored(shot,side) {
  const C=CIN,p=C.p;
  if(!p || C.st!=='rise' || C.through || shot?.kind!=='dunk' ||
     shot.shooter!==p || shot.team!==p.team || p.dunk!==C.dunk ||
     !shot.make || ball.missed || ball.holder || ball.state!=='shot' ||
     ball.vel.y>=0 || Math.sign(C.dunk.rim.x)!==side)return;
  C.through=true;
  C.netTime=C.clearTime=0;
}
// 每格先問這裡：回傳這一格要走多少遊戲時間（0＝定格）
function cineStep(dt) {
  const C=CIN,p=C.p;
  if(!p || S.paused)return dt;
  C.T+=dt; C.t+=dt;
  if(C.skip || !p.A || !p.onCourt || !['live','practice','contestD','dead','ft'].includes(S.phase)){
    cineEnd();return dt;
  }
  if(C.st==='wait'||C.st==='rise'){
    const an=p.A.an,act=an.act;
    const flying=p.action==='dunk' && act && act===C.act;
    const hanging=p.action==='hang';
    if(!p.dunk || p.dunk!==C.dunk || (!flying && !hanging) || C.T>3 ||
       (!ball.holder && ball.missed) || (ball.holder && ball.holder!==p) ||
       (!C.through && !ball.holder && (ball.state!=='shot'||ball.shot?.shooter!==p))){
      cineEnd();return dt;
    }
    if(C.st==='wait'){
      if(!flying){cineEnd();return dt}
      if(an.f<act.ev.rel-8.5){
        if(act.ev.off!=null && an.f>act.ev.off-3)cineRec();
        return dt;
      }
      if(!dunkWill(p)){cineEnd();return dt}
      C.st='rise';C.t=0;
      cineShot(p);sfx.whoosh();document.body.classList.add('ink');
    }
    if(C.t>1.8){cineEnd();return dt}
    cineRec();
    if(!C.through)return dt*.45;
    const r=C.dunk.rim;
    if(ball.holder || ball.vel.y>=0 || hyp(ball.pos.x-r.x,ball.pos.z-r.z)>RIM_R){
      cineEnd();return dt;
    }
    // Keep the colour shot running through the net. On the first step
    // with the whole ball below the iron the previous frame may still
    // show it in the hoop. Allow several displayed frames before the cut.
    C.netTime+=dt;
    const clear=r.y-ball.pos.y;
    if(clear>BALL_R+.015)C.clearTime+=dt;
    if(C.netTime<.18 || C.clearTime<.09 || clear<.245)return dt*.22;
    C.approach=C.shot; C.roll=C.sway;
    frameDunk(p);
    C.st='ink1';C.t=0;C.need=1;
    S.slowmo=0;S.shake=0;
    p.face?.play(C.fx=pick(['roar','roar','roar','scream','yell']),2.2,9,.001);
    sfx.ink();sfx.hush(.75);buzz(90);
    return 0;
  }
  if (C.st === 'ink1') { if (C.t > (C.full ? 0.50 : 0.36)) { C.t = 0; if (C.full) { C.st = 'ink2'; C.need = 2; } else { cineReturn(); } } return 0; }
  if (C.st === 'ink2') { if (C.t > 0.48) { cineReturn(); } return 0; }
  if(C.st==='back'){
    // The impact happened before the freeze. Don't shake the camera or
    // replay the hit a second time while the player is already swinging.
    if(C.t>=.27 && !C.scoreShown && S.phase==='dead'){
      C.scoreShown=true;document.body.classList.add('ink-score');
    }
    if(C.t>1.7 || (p.action!=='hang' && C.t>.7)){cineEnd();return dt}
    return dt*lerp(.52,1,smooth(.2,.82,C.t));
  }
  return dt;
}
function cineReturn(){
  // Return to the live side of the glass. The portrait can look through
  // the backboard in the ink pass, but the colour pass renders its frame.
  CIN.st='back'; CIN.t=0; CIN.cover=false; CIN.scoreShown=false;
  CIN.shot=CIN.approach; CIN.sway=CIN.roll; CIN.look=null;
  sfx.hush(0);
}
// ---- 鏡頭 ----
function cineShot(p) { // 挑角度：底線低角度正面、側面低角度；選看得最清楚、比較沒人擋的那一個
  const d = p.dunk, rim = d.rim, s = Math.sign(rim.x), g = [d.dir.x, d.dir.z], n = [-g[1], g[0]], L = []; for (const sd of [1, -1]) { L.push({ k: 'base', x: rim.x - g[0] * 1.9 + n[0] * 1.55 * sd, z: rim.z - g[1] * 1.9 + n[1] * 1.55 * sd, y: 1.10, w: .78 }); L.push({ k: 'side', x: rim.x + g[0] * 0.5 + n[0] * 3.0 * sd, z: rim.z + g[1] * 0.5 + n[1] * 3.0 * sd, y: 1.54, w: .04 }); L.push({ k: 'q', x: rim.x + g[0] * -0.7 + n[0] * 2.7 * sd, z: rim.z - g[1] * 0.7 + n[1] * 2.7 * sd, y: 1.35, w: .18 }); }
  let best = null, bs = 1e9; const hx = rim.x + g[0] * 0.3, hz = rim.z + g[1] * 0.3; for (const c of L) { let v = c.w + rand(0, .21); if (Math.abs(c.x) > HX + 1.4) v += 1.5; for (const q of [...players, ...refs]) { if (q === p || !q.A) continue; const ax = hx - c.x, az = hz - c.z, l2 = ax * ax + az * az, t = clamp(((q.pos.x - c.x) * ax + (q.pos.z - c.z) * az) / l2, 0, 1), e = hyp(q.pos.x - c.x - ax * t, q.pos.z - c.z - az * t); if (t < 0.85) v += Math.max(0, 0.75 - e) * 3 * (1.1 - t * 0.6); } if (c.x * s > BOARD_X + 2.2 && c.y > 1.2) v += 1; if (v < bs) { bs = v; best = c; } }
  Object.assign(CIN, { fc: null, fs: 0, shot: best, sway: Math.random() < 0.5 ? 1 : -1, seed: Math.random() * 50, look: null });
}
// 以肩、肘、腕檢查持球側，雙手灌籃要兩邊都已伸展。
// Share the same visibility test between the ink shot and film room.
// Use the actual skinned face axes. A forearm behind the ear should not
// cost us the view of an eye. A wrist between the lens and eye should.
function portraitSight(m,joint,scale,ballPos) {
  const h=BN.Head*16, origin=joint(BN.Head);
  const side=V3().fromArray(m,h),up=V3().fromArray(m,h+4),forward=V3().fromArray(m,h+8);
  const at=(x,y,z)=>origin.clone().addScaledVector(side,x*scale)
    .addScaledVector(up,y*scale).addScaledVector(forward,z*scale);
  const center=at(0,.111,.055);
  const features=[at(-.035,.12,.115),at(.035,.12,.115),at(0,.045,.117)];
  const arms=[];
  for(const j of [BN.LArm,BN.RArm]){
    const elbow=joint(j+1),wrist=joint(j+2);
    arms.push([joint(j),elbow,.086*scale],[elbow,wrist,.059*scale]);
  }
  const ray=new THREE.Ray();
  function gap(cameraPos){
    let space=1;
    for(const feature of features){
      ray.origin.copy(feature);
      ray.direction.subVectors(cameraPos,feature).normalize();
      for(const [a,b,r] of arms){
        space=Math.min(space,Math.sqrt(Math.max(0,ray.distanceSqToSegment(a,b)))-r);
      }
      if(ballPos)space=Math.min(space,ray.distanceToPoint(ballPos)-BALL_R);
    }
    return space;
  }
  return {center,forward,gap};
}
function dunkSight(p){
  const b=p.A.body;
  return portraitSight(b.sk.data,j=>V3().fromArray(b.P,j*3),b.c.build.headScale||1,ball.pos);
}
// 沿著扣球方向的側面構圖。比較投影後的前臂長度、頭與網的間隔，避免手肘指向鏡頭。
function frameDunk(p) {
  const {rim,dir,hand,two} = p.dunk, P = p.A.body.P;
  if (p.A.body.c.build?.parts && !params.has('originalCam')) {
    // Evaluate the actual pose in perspective. Keep the face clear of
    // both arms and the hanging net without changing either hand's grip.
    const joint=i=>V3().fromArray(P,i*3),sight=dunkSight(p),head=sight.center;
    const shoulders=joint(BN.LArm).sub(joint(BN.RArm));
    const front=Math.atan2(-shoulders.z,shoulders.x);
    const arms=[BN.LArm,BN.RArm].map(i=>[joint(i),joint(i+1),joint(i+2)]);
    const bottom=V3().copy(rim).add(V3(0,-.43,0));
    const from=CIN.shot,axis=V3(from.x-rim.x,0,from.z-rim.z).normalize();
    // Stay on the approach side of the line of action, so the ball,
    // backboard and body don't swap sides on the cut to ink.
    const side=axis.z*dir.x-axis.x*dir.z;
    const footL=joint(BN.LFoot),footR=joint(BN.RFoot);
    let best=-Infinity;
    for(const sd of [-1,1])for(let i=0;i<=16;i++){
      const yaw=front+sd*i*.108;
      const x=Math.sin(yaw),z=Math.cos(yaw);
      const lateral=z*dir.x-x*dir.z;
      if(Math.abs(side)>.25 && lateral*side<0)continue;
      for(const height of [1.21,1.88,2.64,3.34]){
        const cameraPos=V3(rim.x+x*4.2,height,rim.z+z*4.2);
        const view=cameraPos.clone().sub(head),distance=view.length();
        view.normalize();
        const right=V3(view.z,0,-view.x).normalize(),up=view.clone().cross(right);
        const project=pt=>{
          const v=pt.clone().sub(head);
          return new THREE.Vector2(v.dot(right),v.dot(up)).multiplyScalar(distance/(distance-v.dot(view)));
        };
        const clearance=(a,b)=>{
          const d=b.clone().sub(a);
          return a.clone().addScaledVector(d,clamp(-a.dot(d)/(d.lengthSq()||1),0,1)).length();
        };
        const net=clearance(project(rim),project(bottom));
        const pts=arms.map(arm=>arm.map(project));
        let score=1.4*axis.dot(view)+1.2*Math.cos(yaw-front)-.15*Math.abs(height-2.3)
           -4*Math.max(0,.48-Math.abs(lateral))
           +2.8*view.dot(sight.forward)-78*Math.max(0,.046-sight.gap(cameraPos))
           -45*Math.max(0,.356-net)-18*Math.max(0,.32-project(ball.pos).length());
        for(let h=0;h<2;h++){
          const [sh,el,wr]=pts[h];
          const gap=Math.min(clearance(sh,el),clearance(el,wr));
          score+=5*Math.min(gap,.255)-48*Math.max(0,.197-gap);
          if(two || hand===h)score+=1.7*sh.distanceTo(wr);
        }
        score+=2.3*Math.min(.41,pts[0][2].distanceTo(pts[1][2]));
        score+=.75*Math.min(.8,project(footL).distanceTo(project(footR)));
        if(score>best){
          best=score;
          CIN.shot={k:'finish',x:cameraPos.x,y:height,z:cameraPos.z};
          CIN.sway=sd; CIN.look=null;
        }
      }
    }
    return;
  }
  const pos = k => V3().fromArray(P, k*3);
  const head = pos(BN.Head), v = head.clone().sub(rim); v.y = 0;
  if (v.length() < .18) v.copy(dir);
  v.normalize();
  const eyes = V3(0,0,1).applyQuaternion(new THREE.Quaternion().fromArray(p.A.body.D, BN.Head*4));
  let best = -Infinity;
  for (const sd of [-1,1]) for (const angle of (two ? [1.4,1.8,2.08,2.29,2.43] : [1.25,1.55,1.83,2.08])) {
    const ray = v.clone().applyAxisAngle(V3(0,1,0),angle*sd);
    const right = V3(ray.z,0,-ray.x);
    const projected = vec => hyp(vec.dot(right),vec.y);
    let score = Math.min(.62, Math.abs(head.clone().sub(rim).dot(right)))*4 + eyes.dot(ray)*.33;
    for (const k of two ? [BN.LArm, BN.RArm] : [hand ? BN.RArm : BN.LArm]) {
      const sh = pos(k), el = pos(k+1), wr = pos(k+2);
      score += 2.8*projected(wr.clone().sub(sh)) + projected(wr.clone().sub(el));
      score += .5*sh.clone().sub(head).dot(ray);
    }
    if (two) {
      const hands = pos(BN.LHand).sub(pos(BN.RHand));
      score += projected(hands)*6 + eyes.dot(ray)*1.45;
      for (const k of [BN.LForeArm, BN.RForeArm]) {
        const elbow = pos(k).sub(head);
        score += 2.4*Math.min(.18, Math.abs(elbow.dot(right)));
      }
    }
    if (score > best) {
      best = score;
      CIN.shot = { k:'finish', x:rim.x+ray.x*3.35, y:2.42, z:rim.z+ray.z*3.35 };
      CIN.look = null; CIN.sway = sd;
    }
  }
}
const _in = V3(), _in2 = V3(), _in3 = V3();
const FITJ = [BN.Head, BN.LHand, BN.RHand, BN.LFoot, BN.RFoot, BN.LLeg, BN.RLeg, BN.LToe, BN.RToe, BN.Hips], _fm = new THREE.Matrix4(), _fr = V3(), _fu2 = V3(), _ff = V3();
// 把整個人和籃框剛好裝進畫面：回傳畫面中心要偏多少、需要多高的視角（都用 tan）
function cineFit(P, rim) {
  _fm.copy(camera.matrixWorld).invert(); let y0 = 9, y1 = -9, x0 = 9, x1 = -9; const add = (x, y, z) => { _in.set(x, y, z).applyMatrix4(_fm); const d = Math.max(0.3, -_in.z), a = _in.x / d, b = _in.y / d; x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); };
  // Keep the lower edge of the swaying net in view. Once the player
  // swings away, the loose ball must not drag the camera to the floor.
  if(CIN.st!=='back')add(ball.pos.x,ball.pos.y+BALL_R,ball.pos.z);
  add(rim.x,rim.y-.48,rim.z);
  for (const j of FITJ) add(P[j * 3], P[j * 3 + 1] + (j === BN.Head ? 0.17 : 0), P[j * 3 + 2]); for (const a of [0, 1.57, 3.14, 4.71]) add(rim.x + Math.cos(a) * RIM_R, rim.y + 0.05, rim.z + Math.sin(a) * RIM_R); const asp = innerWidth / innerHeight; return [(x0 + x1) / 2, (y0 + y1) / 2, Math.max(y1 - y0, (x1 - x0) / asp * 1.25)];
}
function cineCam() {
  const C = CIN, p = C.p; if (!p || C.st === 'wait') return false; const P = p.A.body.P, c = C.shot, rim = p.dunk ? p.dunk.rim : C.rim; C.rim = rim; if (C.st === 'ink2') { faceCam(p); return true; }
  const k = C.st === 'rise' ? smooth(0, 0.6, C.t) : 1, bk = C.st === 'back' ? C.t : 0, first = !C.look, dx = c.x - rim.x, dz = c.z - rim.z, a = (bk * 0.10 - (1 - k) * 0.12) * C.sway, cs = Math.cos(a), sn = Math.sin(a), r = 1 + (1 - k) * 0.12 + bk * 0.03; if (first) C.look = V3(rim.x, 2.3, rim.z); camera.position.set(rim.x + (dx * cs - dz * sn) * r, c.y + bk * 0.05, rim.z + (dx * sn + dz * cs) * r); if (S.shake > 0) { camera.position.x += rand(-1, 1) * S.shake * 0.05; camera.position.y += rand(-1, 1) * S.shake * 0.05; }
  if(C.st==='back' || C.st==='rise'){
    const side=Math.sign(rim.x);
    // Travel along the baseline if the orbit would put the lens behind
    // the board. Preserve the camera radius so the framing doesn't jump.
    if(camera.position.x*side>BOARD_X-.10){
      const limit=side*(BOARD_X-.10)-rim.x;
      camera.position.x=rim.x+limit;
      camera.position.z=rim.z+Math.sign(dz||C.sway)*Math.sqrt((dx*dx+dz*dz)*r*r-limit*limit);
    }
  }
  const tilt = 0.14 * C.sway * (C.st === 'back' ? 1 - smooth(0.2, 1.1, bk) : k), aim = () => { _ff.copy(C.look).sub(camera.position).normalize(); _in3.set(_ff.z, 0, -_ff.x).normalize(); camera.up.set(_in3.x * tilt, 1, _in3.z * tilt).normalize(); camera.lookAt(C.look); camera.up.set(0, 1, 0); camera.updateMatrixWorld(); };
  aim(); const sn_ = C.st === 'rise' && !first ? 1 - Math.exp(-realDt * 7) : C.st === 'back' && !first ? 1 - Math.exp(-realDt * 6) : 1; for (let i = 0; i < (sn_ === 1 ? 3 : 1); i++) { const F = cineFit(P, rim), D_ = camera.position.distanceTo(C.look); _fr.set(1, 0, 0).applyQuaternion(camera.quaternion); _fu2.set(0, 1, 0).applyQuaternion(camera.quaternion); C.look.addScaledVector(_fr, F[0] * D_ * sn_).addScaledVector(_fu2, F[1] * D_ * sn_); const h = clamp(F[2] * (C.st === 'ink1' ? 1.23 : 1.22 + (1 - k) * 0.12), 0.5, 1.5); C.fh = first && !i ? h : lerp(C.fh, h, sn_); aim(); }
  const v = clamp(2 * Math.atan(C.fh / 2) / D2R, 20, 74), asp = innerWidth / Math.max(1, innerHeight); if (Math.abs(camera.fov - v) > 0.005 || Math.abs(camera.aspect - asp) > 1e-3) { camera.fov = v; camera.aspect = asp; camera.updateProjectionMatrix(); } CAM.cut = true; return true;
}
// Freeze the same pose for the close-up. Move the camera around the
// face instead of turning the head into the raised arm for the cut.
function portraitCam(p) {
  const C=CIN;
  if(!C.fc){
    const {center,forward,gap}=dunkSight(p);
    const front=Math.atan2(forward.x,forward.z),pitch=Math.asin(clamp(forward.y,-1,1));
    let best=-Infinity;
    const lens=V3();
    const sideView=V3(C.shot.x-center.x,C.shot.y-center.y,C.shot.z-center.z).normalize();
    for(let i=-10;i<=10;i++)for(let j=-6;j<=3;j++){
      const az=i*.087,el=clamp(pitch+j*.09,-.55,.78),yaw=front+az;
      lens.set(Math.sin(yaw)*Math.cos(el),Math.sin(el),Math.cos(yaw)*Math.cos(el));
      const facing=lens.dot(forward),continuity=lens.dot(sideView);
      lens.multiplyScalar(1.78).add(center);
      const clear=gap(lens);
      const score=.34*continuity+1.5*facing+4*Math.min(.099,clear)-60*Math.max(0,.04-clear)
        -Math.abs(Math.abs(az)-.31)-1.7*Math.abs(el-pitch+.13)+(C.sway*az>0?.075:0);
      if(score>best){best=score;C.fc=[yaw,el,az]}
    }
    C.fs=Math.sign(C.fc[2])||C.sway||1;
    C.portrait=center;
  }
  const [yaw,el]=C.fc,d=lerp(1.85,1.71,clamp(C.t/.48,0,1));
  const sn=Math.sin(yaw),cs=Math.cos(yaw),roll=.10*C.fs;
  camera.position.set(sn*Math.cos(el),Math.sin(el),cs*Math.cos(el)).multiplyScalar(d).add(C.portrait);
  camera.up.set(cs*roll,1,-sn*roll).normalize();
  camera.lookAt(C.portrait.x,C.portrait.y-.041,C.portrait.z);
  camera.up.set(0,1,0);
  camera.updateMatrixWorld();
  setFov(.425,d,.50);
  CAM.cut=true;
}
function faceCam(p) {
  if(p.A.body.c.build?.parts && !params.has('originalCam'))return portraitCam(p);
  const C=CIN,D_=p.A.body.D,P=p.A.body.P,o=BN.UpperChest*4;
  headOf(p,_hd);
  if (!C.fc) { _in.set(0, 0, 1).applyQuaternion(_q0.set(D_[o], D_[o + 1], D_[o + 2], D_[o + 3])); const y0 = Math.atan2(_in.x, _in.z); let bs = -1e9; for (const az of ([0.45, -0.45, 0.25, -0.25, 0.7, -0.7, 0, 1.0, -1.0, 1.35, -1.35])) for (const el of ([-0.12, -0.30, 0.05, 0.22])) { const y = y0 + az; _in.set(Math.sin(y) * Math.cos(el), Math.sin(el), Math.cos(y) * Math.cos(el)); let c = 9; for (const [a, b] of [[BN.LArm, BN.LForeArm], [BN.LForeArm, BN.LHand], [BN.RArm, BN.RForeArm], [BN.RForeArm, BN.RHand]]) for (let u = 0; u <= 1.25; u += 0.25) { const x = lerp(P[a * 3], P[b * 3], u) - _hd.x, yy = lerp(P[a * 3 + 1], P[b * 3 + 1], u) - _hd.y, z = lerp(P[a * 3 + 2], P[b * 3 + 2], u) - _hd.z, t = x * _in.x + yy * _in.y + z * _in.z; if (t > 0.0 && t < 1.1) c = Math.min(c, hyp(x - _in.x * t, yy - _in.y * t, z - _in.z * t) / (0.3 + 0.7 * (1 - t / 1.78))); } const s = Math.min(c, 0.32) * 7 - Math.abs(Math.abs(az) - .4) * .5 - Math.abs(el + .12) * .7 + (az * C.sway > 0 ? 0.04 : 0); if (s > bs) { bs = s; C.fc = [y, el, az]; } } C.fs = Math.sign(C.fc[2]) || 1; }
  const [y, el] = C.fc, u = C.t / 0.48, d = lerp(1.85, 1.71, u), sd = C.fs; _in.set(Math.sin(y) * Math.cos(el), Math.sin(el), Math.cos(y) * Math.cos(el)); _in2.set(_in.z, 0, -_in.x).normalize(); camera.position.set(_hd.x + _in.x * d, _hd.y + _in.y * d, _hd.z + _in.z * d); camera.up.set(_in2.x * 0.16 * sd, 1, _in2.z * 0.16 * sd).normalize(); camera.lookAt(_in3.set(_hd.x, _hd.y - .046, _hd.z)); camera.up.set(0, 1, 0); camera.updateMatrixWorld(); setFov(.39, d, p.dunk?.two ? .56 : .51); CAM.cut = true;
}
// 頭轉向鏡頭（留 20 度左右的側臉）：回傳還原用的函式
const _m0 = new THREE.Matrix4();
function faceTurn(p) {
  const b = p.A.body, D_ = b.D, P = b.P, n = BN.Neck, h = BN.Head, kD = D_.slice(), kP = P.slice(), sd = CIN.fs || 1, y = CIN.fc[0] - 0.36 * sd, el = clamp(CIN.fc[1] * 0.6 + 0.02, -0.2, 0.1), f = _in.set(Math.sin(y) * Math.cos(el), Math.sin(el), Math.cos(y) * Math.cos(el)), x = _in2.set(f.z, -0.10 * sd, -f.x).normalize(), up = _in3.crossVectors(f, x).normalize(); x.crossVectors(up, f); _q0.setFromRotationMatrix(_m0.makeBasis(x, up, f)); const q1 = new THREE.Quaternion(D_[n * 4], D_[n * 4 + 1], D_[n * 4 + 2], D_[n * 4 + 3]).slerp(_q0, 0.5), of = b.c.off; q1.toArray(D_, n * 4); _q0.toArray(D_, h * 4); _in.set(of[h * 3], of[h * 3 + 1], of[h * 3 + 2]).applyQuaternion(q1); P[h * 3] = P[n * 3] + _in.x; P[h * 3 + 1] = P[n * 3 + 1] + _in.y; P[h * 3 + 2] = P[n * 3 + 2] + _in.z; b.skin(); return () => { D_.set(kD); P.set(kP); b.skin(); };
}
// 擋在鏡頭前面的人先不畫（鏡頭切回去就恢復）
function cineClear() { const C = CIN, p = C.p; if (!p || C.st === 'wait') return; const P = p.A.body.P, cx = camera.position.x, cz = camera.position.z, ax = P[0] - cx, az = P[2] - cz, l2 = ax * ax + az * az || 1; for (const q of [...players, ...refs]) { if (q === p || !q.A || !q.A.body.group.visible) continue; const x = q.pos.x - cx, z = q.pos.z - cz, t = (x * ax + z * az) / l2, e = hyp(x - ax * t, z - az * t); if (hyp(x, z) < 1.1 || (t > 0 && t < 0.72 && e < 0.42 + 0.25 * t)) q.A.body.group.visible = false; } }
const _q0 = new THREE.Quaternion();
// ---- 作畫 ----
function inkMark(q, v) { if (!q.A) return; const m0 = q.A.body.mat, u = m0 && m0.userData.u && m0.userData.u.uInk; if (u) u.value = v; for (const m of q.A.body.group.children) if (v) m.layers.enable(5); else m.layers.disable(5); }
const _lp0 = V3(), _lk = V3();
function inkLight(on, bk) { // 作畫時換成強烈的側光，肌肉和五官的明暗才分明
  const L = stage.lights; if (!on) { L.hemi.intensity = bk[0]; L.key.intensity = bk[1]; L.back.intensity = bk[2]; L.side.intensity = bk[3]; scene.environmentIntensity = bk[4]; L.key.shadow.intensity = bk[5]; L.key.position.copy(bk[6]); L.key.target.position.copy(bk[7]); L.key.target.updateMatrixWorld(); L.back.position.copy(bk[8]); L.back.target.position.copy(bk[9]); L.back.target.updateMatrixWorld(); return; }
  const b = [L.hemi.intensity, L.key.intensity, L.back.intensity, L.side.intensity, scene.environmentIntensity, L.key.shadow.intensity, L.key.position.clone(), L.key.target.position.clone(), L.back.position.clone(), L.back.target.position.clone()], sd = CIN.sway || 1; L.hemi.intensity = CIN.st === 'ink2' ? .31 : .21; L.side.intensity = 0; scene.environmentIntensity = 0.10; L.key.intensity = 4.4; L.back.intensity = 1.5; L.key.shadow.intensity = 0; _lp0.set(0.95 * sd, 0.70, 0.32).applyQuaternion(camera.quaternion).multiplyScalar(12); _lk.copy(CIN.look || camera.position); L.key.position.copy(_lk).add(_lp0); L.key.target.position.copy(_lk); L.key.updateMatrixWorld(); L.key.target.updateMatrixWorld(); _lp0.set(-1.0 * sd, 0.35, -0.75).applyQuaternion(camera.quaternion).multiplyScalar(12); L.back.position.copy(_lk).add(_lp0); L.back.target.position.copy(_lk); L.back.updateMatrixWorld(); L.back.target.updateMatrixWorld(); return b;
}
const scr = (x, y, z, asp) => { _in.set(x, y, z).project(camera); return [(_in.x + 1) / 2 * asp, (_in.y + 1) / 2]; };
function inkBody(p, warm) {
  const C = CIN, asp = innerWidth / innerHeight, P = p.A.body.P, sd = C.sway || 1, sc = C.seed || 1; for (const q of players) inkMark(q, q === p ? 3 : !warm && q.team !== p.team && q.A && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 2.4 ? 2 : 0); const bm = ballMesh.material.userData.ink; ballMesh.layers.enable(5); if (bm) bm.value = 1; stage.ink.value = 1; ballMesh.position.copy(ball.pos); const rim = p.dunk ? p.dunk.rim : V3(BASKET_X, RIM_H, 0), R = scr(rim.x, rim.y, rim.z, asp), H = scr(P[0], P[1], P[2], asp), U = BN.UpperChest * 3, Ch = scr(P[U], P[U + 1], P[U + 2], asp), T = C.tr, rr = k => { const x = Math.sin((sc + k) * 127.1) * 43758.5; return x - Math.floor(x); };
  const path = j => { const L = []; for (let i = T.length - 1; i >= 0; i -= 2) { const f = T[i], q = scr(f[j * 3], f[j * 3 + 1], f[j * 3 + 2], asp); if (!L.length || hyp(q[0] - L[L.length - 1][0], q[1] - L[L.length - 1][1]) > 0.012) L.push(q); } return L; }, n = T.length, f0 = n > 8 ? T[n - 8] : null, h0 = f0 ? scr(f0[12], f0[13], f0[14], asp) : [H[0], H[1] - 0.05], mv = [H[0] - h0[0], H[1] - h0[1]], ml = hyp(mv[0], mv[1]) || 1;
  // Both baskets share the ink layer. Exclude the far hoop from this
  // exposure, even when looking down the whole court from the baseline.
  const farHoop=stage.hoops[rim.x>0?0:1].g, visible=farHoop.visible;
  farHoop.visible=false;
  try {
    return INKER.shot(camera, { light: inkLight, imp: R, mv: [mv[0] / ml * 0.30, mv[1] / ml * 0.30], seed: sc, team: PALETTE[S.colors[p.team]].ui, ball: 0xd9481c, exposure: 1.35, fine: 0.55, marks: I => {
    I.stamp('wash', lerp(Ch[0], R[0], 0.3) + (rr(1) - 0.5) * 0.5, 0.52 + (rr(2) - 0.5) * 0.2, 2.1, 1.75, rr(3) * 6.28, 0, 0.42); I.stamp('wash', H[0] - sd * 0.45, H[1] - 0.12, 1.2, 1.0, rr(4) * 6.28, 0, 0.30);
    const rs = 1.02 + rr(5) * 0.36; I.stamp('ring', lerp(Ch[0], R[0], 0.35), lerp(Ch[1], R[1], 0.25), rs, rs, rr(6) * 6.28, 0, 0.43, rr(7) < 0.5);
    I.ribbon('s1', path(4), u => 0.24 * (1 - 0.35 * u), 0, 0.72); for (const [j, k, w] of [[2, 's0', 0.085], [3, 's2', 0.075], [6, 's1', 0.10], [7, 's1', 0.09]]) I.ribbon(k, path(j), u => w * (1.1 - 0.5 * u), 0, 0.88); for (const j of p.dunk && p.dunk.two ? [0, 1] : [p.dunk && p.dunk.hand === 0 ? 0 : 1]) I.ribbon('s0', path(j), u => 0.12 * (1.05 - 0.45 * u), 0, 0.95); I.ribbon('s2', path(8), u => 0.10 * (1 - 0.4 * u), 0, 0.9);
    I.stamp('d2', R[0] + 0.02 * sd, R[1], .96, .82, rr(8) * 6.28, 0, .55); I.stamp('d0', R[0] - 0.12 * sd, R[1] + 0.10, .54, .46, rr(9) * 6.28, 0, .62); I.stamp('d1', H[0] - sd * 0.32, H[1] - 0.30, 0.55, 0.48, rr(10) * 6.28, 0, 0.85);
    for (let i = 0; i < 3; i++) { const a = rr(20 + i) * 6.28, r = 0.52 + rr(30 + i) * 0.4, x = lerp(Ch[0], R[0], 0.5) + Math.cos(a) * r * 1.3, y = 0.5 + Math.sin(a) * r * 0.62, z = 0.16 + rr(40 + i) * 0.22; I.stamp(['d1', 'd3', 'd2'][i], x, y, z * 1.14, z, a, 1, 0.92); } } });
  } finally {
    farHoop.visible=visible;
    ballMesh.layers.disable(5); if (bm) bm.value = 0; stage.ink.value = 0;
    for (const q of players) inkMark(q, 0);
  }
}
function inkFace(p) {
  const back = p.A.body.c.build?.parts && !params.has('originalCam') ? null : faceTurn(p), E = p.face && p.face.E, saved = E && E.map(v => v.clone()); if (E) { E[2].x = CIN.fx === 'yell' ? .91 : 1.16; E[0].x = E[0].y = 0; E[3].x = -0.3 * CIN.fs; E[3].y = 0.05; E[0].z = .15; E[1].x = -.75; E[1].y = .18; E[4].x = .8; E[4].y = .50; E[5].w = 1; } faceCam(p); const C = CIN, asp = innerWidth / innerHeight, sd = C.fs || 1, sc = C.seed + 9, rr = k => { const x = Math.sin((sc + k) * 127.1) * 43758.5; return x - Math.floor(x); }, hoop = stage.hoops[p.dunk && p.dunk.rim.x < 0 ? 0 : 1]; for (const q of players) inkMark(q, q === p ? 3 : 0); hoop.g.visible = false; stage.hoops[0].g.visible = false; stage.hoops[1].g.visible = false; headOf(p, _hd); const H = scr(_hd.x, _hd.y, _hd.z, asp);
  const id = INKER.shot(camera, { light: inkLight, imp: [H[0] + sd * 0.3, 0.2], mv: [sd * 0.2, 0.05], seed: sc, face: 1, team: PALETTE[S.colors[p.team]].ui, exposure: 1.40, fine: 0.56, marks: I => {
    // 大筆從肩後帶過，另一側保留宣紙空間。
    const x = a => asp*.5 + sd*a;
    I.stamp('wash', x(.46), .45, 1.35, 1.58, rr(1)*6.28, 0, .37);
    I.stamp('wash', x(-.65), .82, 1.34, .86, rr(2)*6.28, 0, .27);
    I.ribbon('s1', [[x(.2),.08],[x(.44),.245],[x(.73),.56],[x(.87),.74],[x(1.15),.90]],
      t => .048 + .28*(1.-t)*Math.sin(.6+2.2*t), 0, .87);
    I.stamp('d2', x(.69), .49, .60, .72, rr(3)*6.28, 0, .78);
    I.stamp('d3', x(-.51), .2, .28, .43, rr(4)*6.28, 0, .74);
  } });
  stage.hoops[0].g.visible = stage.hoops[1].g.visible = true; for (const q of players) inkMark(q, 0); back?.(); if (E) E.forEach((v, i) => v.copy(saved[i])); return id;
}
// 畫面最後一步：該作畫時作畫，再把水墨蓋上去
function cineDraw() {
  const C = CIN, p = C.p; if (!p) return; if (C.need === 1) { C.i1 = inkBody(p); C.need = 0; } else if (C.need === 2) { updateFaces(1 / 30); C.i2 = inkFace(p); C.need = 0; }
  const f = v => v < 0.05 ? 1 : 0; if (C.st === 'ink1') { INKER.draw(C.i1, smooth(-0.02, 0.13, C.t) * 1.05, 0, 1.0 + 0.055 * smooth(0, 0.5, C.t) + 0.05 * Math.exp(-C.t * 26), f(C.t), 0.5, 0.6); C.cover = C.t > 0.2; } else if (C.st === 'ink2') { INKER.draw(C.i2, 1.2, 0, 1.0 + 0.05 * C.t / 0.48 + 0.10 * Math.exp(-C.t * 24), 0, 0.5, 0.5); C.cover = true; } else if (C.st === 'back') { C.cover = false; if (C.t < 0.3) INKER.draw(C.full ? C.i2 : C.i1, smooth(0, 0.28, C.t) * 1.05, 1, 1.06, 0); }
}
addEventListener('pointerdown', () => { if (CIN.p && ['ink1', 'ink2', 'back'].includes(CIN.st) && CIN.T > 0.2) CIN.skip = true; }, true);
