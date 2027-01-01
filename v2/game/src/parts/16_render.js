
// ================= 鏡頭 =================
// 電視轉播視角：場邊高處、長焦鏡頭，跟著球平移並小角度轉動
// Sample the viewport once, before any HUD mutations in the frame.
import {FollowCamera} from './follow-camera.js';
const followView=new FollowCamera();
let viewWidth=innerWidth,viewHeight=innerHeight;
const CAM = { x: 0, z: 0, w: 18, fx: 0, fz: 0, yaw: 0, cut: true, lead: 0, poss: -1, run: 0 }, _cp = V3(), _cl = V3();
function setFov(w, dist, minH) { const asp = viewWidth / Math.max(1, viewHeight), h = Math.max(w / asp, minH), v = clamp(2 * Math.atan(h / 2 / dist) / D2R, 8, 62); if (Math.abs(camera.fov - v) > 0.005 || Math.abs(camera.aspect - asp) > 1e-3) { camera.fov = v; camera.aspect = asp; camera.updateProjectionMatrix(); } }
// 轉播台鏡頭：先拍三個人，之後誰講話就切到誰（近景、兩人、三人輪流用）
const TX = 4.4;   // 標題畫面兩隊各站在場中央左右
const BC = { k: 'all', t: 0, v: null };
function boothCam(dt) {
  if (!S.boothOn) { BC.k = 'all'; BC.t = 0; BC.v = null; } BC.t += dt; const z0 = -(HZ + 2.42), s = crew.find(p => { const q = speaking(p.v); return q && q.dur > 1 && q.key[1] !== 'y' && q.key[1] !== 'b' && CA.t - q.t0 > 0.12; });
  if (s && s.v !== BC.v) { if (BC.t > (BC.k === 'all' ? 4.2 : 2.4)) { const r = Math.random(); BC.k = BC.k !== 'all' && r < 0.4 ? 'all' : r < 0.72 ? s.v : s.v === 'A' ? pick(['C2', 'D2']) : s.v + '2'; BC.t = 0; } BC.v = s.v; } else if (BC.t > 7 && BC.k !== 'all') { BC.k = 'all'; BC.t = 0; }
  const k = BC.k, u = Math.min(1, BC.t / 7), X = v => crew.find(p => p.v === v).home.x, one = k.length === 1, x = k === 'all' ? 0 : one ? X(k) : X(k[0]) / 2, w = k === 'all' ? 3.9 : one ? 2.0 : 2.8, d = k === 'all' ? 4.4 : one ? 2.9 : 3.5;
  camera.position.set(x * (one ? 0.62 : 0.8) + lerp(-0.12, 0.12, u) * (one ? 0.5 : 1.4), one ? 1.36 : 1.5, z0 + d); camLook.set(x, one ? headOf(crew.find(p => p.v === k), _hd).y - 0.17 : 1.12, z0); camera.lookAt(camLook); setFov(w * lerp(1, 0.965, u), d, one ? 0.92 : 1.2); stage.blur(one ? 4.6 : k === 'all' ? 3.0 : 3.8); CAM.x = 0; CAM.yaw = 0; CAM.cut = true;
}
// 得分的那一格已經換球權，鏡頭仍要看原來那一端的籃網。
function jumpGoal() {
  return S.goal?.phase === S.phase && S.goal;
}
const finishLabel = {clean:'空心', graze:'擦框', bounce:'彈框', rattle:'連彈', bank:'擦板', 'bank-rim':'框＋板'};
function rimPoints() {
  const el = $('rimPoints'), goal = jumpGoal(), age = goal?.age;
  el.hidden = !goal || age < .05 || age >= .74 || !!CU.p;
  if (el.hidden) return;
  const v = _cl.set(goal.side * BASKET_X, RIM_H, 0).project(camera);
  const rimX=(v.x+1)*viewWidth/2, gap=Math.max(54,viewHeight*.15);
  const x=rimX+goal.side*gap;
  // The confirmed score card occupies the band just below the clock.
  const safeTop=goal.slot>=0 ? 99 : 68;
  const y=clamp((1-v.y)*viewHeight/2-15*smooth(.05,.6,age),safeTop,viewHeight-36);
  const text='+'+goal.pts, detail=finishLabel[goal.finish]||'';
  if(el.firstElementChild.textContent!==text)el.firstElementChild.textContent=text;
  if(el.lastElementChild.textContent!==detail)el.lastElementChild.textContent=detail;
  const anchor=x<42 || x>viewWidth-42 ? rimX-goal.side*gap : x;
  el.style.transform = `translate(${anchor}px,${y}px) translate(-50%,-50%)`;
  el.style.opacity = smooth(.05,.14,age) * (1 - smooth(.53,.74,age));
}
// Share a fixed two-person shot with the delayed viewer. Send the
// framing in court metres. Each phone still chooses its own FOV.
function deliveryHeight(z){
  const row=Math.max(1.4,KEY_HALF-.09-z);
  return clamp(BALL_R+7.25*(2.39-BALL_R)/row,9.2,11.5);
}
function deliveryView(){
  if(LINK.guest)return LINK.delivery;
  const f=S.ft;
  if(!f || !(f.b?.serve || f.stage==='aim' && f.t<.16 && !f.shooter.action))return null;
  if(f.deliveryView && (!f.b?.serve || f.b.framed))return f.deliveryView;
  const sh=f.shooter,r=ftRef();
  if(!r)return null;
  const x=(r.pos.x+sh.pos.x)*.5,z=(r.pos.z+sh.pos.z)*.5;
  // Keep a clear ray over the near row of raised hands, all the
  // way down to floor contact, even when the lead pivots.
  const width=Math.max(7.58,hyp(sh.pos.x-r.pos.x,sh.pos.z-r.pos.z)+2.1);
  if(f.b?.serve)f.b.framed=true;
  return f.deliveryView={x,z,width};
}
function updateCamera(dt) {
  const goal = jumpGoal(), phNow=S.phase;
  const following=SET.view==='follow' && ['live','tipoff','inbound','ft','dead','practice'].includes(phNow);
  if(!following)followView.active=false;
  // 球從觀眾席前方飛過時，只調整看台貼圖，球、網和球員保留原本的細節。
  const finish = goal || CIN.p || S.phase === 'replay' || ball.state === 'shot' ||
    (ball.state==='pass' && ball.pass?.lob) || ball.holder?.action === 'shoot' || ball.holder?.action === 'dunk' || ball.holder?.action === 'layup';
  CAM.crowdFade = lerp(CAM.crowdFade || 0, finish ? 1 : 0, 1 - Math.exp(-dt * (finish ? 4.6 : 2.8)));
  if (cineCam()) return; if (boothTime()) { boothCam(dt); S.boothOn = true; return; } if (S.boothOn) { S.boothOn = false; stage.blur(0); } if ((!goal || goal.age > (goal.slot>=0 ? 1.16 : .74)) && (CU.p || CU.q.length) && cuCam(dt)) return;
  const ph = S.phase, cut = CAM.cut; CAM.cut = false; const ease = r => cut ? 1 : 1 - Math.exp(-dt * r);
  // Stay on both people through the catch. Cut to the shooting
  // view for the routine, or immediately on an early button press.
  const line=ph==='ft' && deliveryView();
  if(line){
    const {x,z,width}=line;
    camLook.set(x,1.15,z);
    camera.position.set(x,deliveryHeight(z),z+7.25);
    camera.lookAt(camLook);
    setFov(width,camera.position.distanceTo(camLook),3.62);
    CAM.x=x;CAM.z=z;CAM.cut=true;
    return;
  }
  if(following){
    followView.update(camera,camLook,dt,cut,viewWidth,viewHeight,S,ball,goal,players,ctrl,LINK.guest ? LINK.lens : null);
    CAM.x=camLook.x; CAM.z=camLook.z; CAM.yaw=-Math.atan2(followView.rightZ,followView.rightX);
    return;
  }
  if (ph === 'title') { // 標題：先看自己的五個人，過幾秒平移到對手
    if(showcase){
      const v=showcase,H=v.player.A.body.c.H,r=v.close?3.6:5.0;
      const h=(v.close?.95:1.42)*H, y=H*(v.close?.817:.568);
      v.angle=lerp(v.angle,+$('poseOrbit').value*D2R,1-Math.exp(-12*dt));
      const sn=Math.sin(v.angle),cs=Math.cos(v.angle);
      const dx=Math.min(viewWidth/viewHeight,2.65)*h*.18;
      const x=v.player.pos.x-dx*cs,z=v.player.pos.z+dx*sn;
      camera.position.set(x+sn*r,y+.03,z+cs*r);camera.lookAt(x,y,z);
      setFov(2.44,r,h);return;
    }
    CAM.t=(CAM.t||0)+dt;
    const H=4.8,P=1.34,T=CAM.t%(2*(H+P));
    const k=smooth(H,H+P,T)-smooth(2*H+P,2*(H+P),T);
    const w=8.66,asp=viewWidth/viewHeight;
    const a=Math.sin(CAM.t*.52)*.065,r=6.42+Math.sin(CAM.t*.74)*.16;
    const shift=asp<1?0:Math.min(.247, .102+154/viewWidth);
    const sh=lerp(-TX,TX,k)-Math.max(w,asp*2.95)*shift;
    camera.position.set(sh+Math.sin(a)*r,1.22+Math.sin(CAM.t*.42)*.09,2+Math.cos(a)*r);
    camera.lookAt(sh,asp<1?-1.12:1.09,2);setFov(w,r,2.95);return;
  }
  if (ph === 'intro') { const t = S.introT; if (t < IN.t0) { const u = t / IN.t0, a = lerp(-1.1, 0.1, u * u * (3 - 2 * u)), r = lerp(24, 10.4, u); camera.position.set(Math.sin(a) * r, lerp(11, 1.9, smooth(0.12, 1, u)), Math.cos(a) * r); camera.lookAt(0, lerp(2.5, 1.25, u), 0.8); setFov(lerp(26, 11.8, u), r, 3.4); } else { // 先發介紹：近距離橫移，每個人停一下
      const u = clamp((t - IN.t0) / IN.per, 0, 9.999), i = Math.floor(u), f = u - i, a = introWho(i), b = introWho(Math.min(9, i + 1)), x = lerp(a.pos.x, b.pos.x, smooth(0.70, 1.12, f)) - (i > 0 && f < 0.12 ? (a.pos.x - introWho(i - 1).pos.x) * (1 - smooth(0.70, 1.12, f + 1)) : 0) + lerp(-0.07, 0.07, f), z = 1.6, h = lerp(a.hcm, b.hcm, smooth(0.7, 1.1, f)) / 190; camera.position.set(x + 0.30, 1.42 * h, z + 3.1); camera.lookAt(x + 0.12, 1.33 * h, z); setFov(2.2, 3.1, 1.66 * h); } CAM.yaw = 0; return; }
  if ((ph === 'contest3' || (S.contestOver && S.mode === 'three')) && ctrl) {
    // 保留射手後方視角。球越過頭頂後再帶向籃框，下一球回到原本的球架。
    const flight = ball.state === 'shot' && ball.shot?.kind === 'jump';
    const rackFocus = flight ? .82 : goal ? .52 : 0;
    const aw = V3(ctrl.pos.x - BASKET_X, 0, ctrl.pos.z).normalize(), rt = V3(aw.z, 0, -aw.x); _cp.set(ctrl.pos.x + aw.x * 4.6 + rt.x * 1.5, 2.5, ctrl.pos.z + aw.z * 4.6 + rt.z * 1.5); camera.position.lerp(_cp, ease(3)); camLook.lerp(_cl.set(lerp(ctrl.pos.x,BASKET_X,.55+.36*rackFocus), 2 + 1.36*rackFocus, ctrl.pos.z * (.45-.36*rackFocus)), ease(4)); camera.lookAt(camLook); setFov(9, 9, 4.6); CAM.yaw = Math.atan2(camera.position.x - camLook.x, camera.position.z - camLook.z); return; }
  if (ph === 'timeout') { // 暫停：大螢幕 → 板凳前圍圈聽教練講戰術 → 中場啦啦隊（08b_timeout.js），一直看到按「回到比賽」
    const T = S.showT, seg = T > 2.6 ? 0 : T > 0 ? 1 : 2, X = S.toTeam ? 6.4 : -6.4, sd = S.toTeam ? -1 : 1, u = seg === 0 ? TOS.lead - T : (2.6 - T) / 2.6; CAM.yaw = 0; CAM.cut = true;
    if (seg === 2) { danceCam(extras.camT); return; } danceCam.k = -1;
    if (seg === 0) { camera.position.set(0, 9.2, lerp(19.6, 18.2, u)); camLook.set(0, 11.7, 2); CAM.tw = 12.6; } else { camera.position.set(X + sd * lerp(2.3, 0.7, u), lerp(1.75, 2.0, u), lerp(-2.7, -3.5, u)); camLook.set(X + sd * lerp(0.3, 0, u), 1.18, -(HZ + 0.7)); CAM.tw = lerp(5.6, 4.6, u); }
    camera.lookAt(camLook); setFov(CAM.tw, camera.position.distanceTo(camLook), seg === 1 ? 2.6 : 6.2); return; }
  if (ph === 'replay' && S.replay) { const R = S.replay, s = R.side, b = ball.pos, w = R.who && R.who.A ? R.who.A.body.sk.data : null, near = R.kind !== 'jump'; if (R.cp) _cp.set(R.cp[0], R.cp[1], R.cp[2]); if (near && R.base) { if (!R.cp) _cp.set(s * (HX + 1.5), 1.5, 4.4); _cl.set(lerp(b.x, s * BASKET_X, 0.35), clamp(b.y * 0.7 + 0.3, 1.2, 2.6), b.z * 0.6); setFov(6.2, 6, 3.4); } else if (near) { if (!R.cp) _cp.set(s * (BASKET_X - 5.4), 1.3, 7.2); _cl.set(lerp(b.x, s * BASKET_X, 0.45), clamp(b.y * 0.62 + 0.4, 1.2, 2.5), b.z * 0.5); setFov(6.8, 8, 3.7); } else { if (!R.cp) _cp.set(s * 3.0, 2.1, 9.6); _cl.set(lerp(b.x, s * BASKET_X, 0.3), clamp(b.y * 0.6 + 0.3, 1.3, 3.0), b.z * 0.7); setFov(9.5, 11, 4.8); } const first = R.t < 0.02 || cut; camera.position.copy(_cp); if (first) camLook.copy(_cl); else camLook.lerp(_cl, 1 - Math.exp(-dt * 7)); camera.lookAt(camLook); return; }
  const h = ball.holder, bx = h ? h.pos.x : ball.pos.x, bz = h ? h.pos.z : ball.pos.z, live = ['live', 'dead', 'inbound'].includes(ph); let tx = bx, tz = bz * 0.35, w = 15.8;
  // Direction and pace belong to the current possession. A steal at
  // half court must not inherit the old ball handler's running lead.
  if(cut || ph!=='live' || S.poss!==CAM.poss){
    CAM.poss=S.poss;
    CAM.lead=CAM.run=0;
  }
  if (ph === 'ft' && S.ft) { tx = basketX(S.ft.team) * 0.74; tz = 0.2; w = 12.5; } else if (ph === 'tipoff') { tx = 0; tz = 0; w = 10.2; } else if (ph === 'contestD') { tx = lerp(bx, BASKET_X, 0.5); tz = 0; w = 12.5; } else if (ph === 'practice') { tx = lerp(bx, basketX(0), 0.45); w = 14.5; }
  else if (live) {
    const at = S.poss >= 0 ? S.attack[S.poss] : 0, shot = ball.state === 'shot' || (ball.state === 'loose' && ball.missed);
    if (shot && ball.shot) { const b = basketX(ball.shot.team); tx = lerp(bx, b * 0.74, 0.62); w = 13.4; } else if (S.fc && at && bx * at > 0) { /* 球權剛換邊、球還在這一頭時跟著球，不先甩到對面再拉回來 */ tx = lerp(bx, at * 7.9, 0.62); w = h && distB(h) < 5.4 ? 13.0 : 15.0; } else if (at) { CAM.lead = lerp(CAM.lead, clamp((h ? h.vel.x : 0) * 0.75, -4, 4), ease(1.6)); tx = bx + at * 1.6 + CAM.lead; w = 17.0; } else tx = bx;
  }
  if (live || ph === 'practice') w += clamp(((ball.shot && ball.state === 'shot' ? ball.shot.shooter.pos.z : bz) - 4.2) * 0.5, 0, 1.5); // 近側底角拉遠一點，腳不會被切掉
  // 起手時留住射手和籃框。出手後依剩餘距離推近，底角球也要算縱深。
  const inPlay = ph === 'live' || ph === 'practice';
  const gather = inPlay && h?.action === 'shoot' && h.shotKind === 'jump';
  const fly = ball.state === 'shot' && !ball.missed && ball.shot;
  const jump = inPlay && !h && ball.shot?.kind === 'jump' && (fly || ball.missed) && (ph !== 'practice' || !S.pr.ret);
  // 勾射用的是 shoot 動作。從起手就跟進禁區，避免進球換邊時才突然追框。
  const paintGather = inPlay && h && (h.action==='layup' || (h.action==='shoot' && h.shotKind==='hook'));
  const paintArc = inPlay && fly && !h && (fly.kind==='layup' || fly.kind==='hook');
  const attack = paintGather || (inPlay && h && (h.action==='dunk' || h.appr));
  const closeFlight = paintArc || (inPlay && fly && !h && (fly.kind==='dunk' || fly.kind==='tip'));
  const hang = !h && !goal && live && players.find(p=>p.action==='hang');
  const inside = attack || closeFlight || hang;
  // A missed layup and a blocked jump shot share the live loose-ball
  // camera. Do not keep aiming at the iron after a perimeter deflection.
  const board=ph==='live' && !h && !goal && !hang && ball.missed && ball.shot &&
    (ball.state==='shot' || ball.state==='loose');
  const focus = goal || gather || jump || inside || board;
  // 長傳先帶到接球人，讓最後一段球路、接球和第一步留在同一鏡。
  // 只使用已出手的傳球；短傳、手遞手、失誤和出手不沿用預測落點。
  const pass=!focus && !h && (ph==='live'||ph==='inbound') && ball.state==='pass' ? ball.pass : null;
  if(CAM.pass!==pass){
    CAM.pass=pass;
    // 出球後傳球者可能立刻反跑，只在第一次看到傳球時量距離。
    if(pass?.tgt){
      const start=pass.from?.pos || ball.pos;
      // Use the released ball, not the receiver's catch pose. A high lob
      // can cross behind the clock before a camera tracking only Y can tilt.
      if(pass.lob)CAM.lobPeak=ball.pos.y+Math.max(0,ball.vel.y)**2/19.6;
      CAM.passLength=hyp(pass.tgt.x-start.x,pass.tgt.z-start.z);
    }
  }
  let pan=0,lobRise=0;
  if(pass?.tgt && !pass.hand){
    const b=pass.tgt,span=CAM.passLength;
    pan=(pass.lob?1:smooth(4.5,8,span))*smooth(0,.14,pass.t)*(1-smooth(0,.18,pass.t-pass.T));
    if(pan){
      const lead=.28/Math.max(.28,pass.T-pass.t);
      // 半場回傳外線不能把籃框帶出畫面。空接則要先看到接球點。
      const at=S.attack[S.poss];
      const end=S.fc && !pass.lob && b.x*at>0 ? lerp(b.x,at*8.4,.52) : b.x;
      tx=lerp(tx,lerp(bx,end,lead),pan);
      tz=lerp(tz,lerp(bz,b.z,lead)*.61,pan);
      const wide=15.4+2.2*smooth(10,19,span)+clamp(b.z-3.6,0,3)*1.12;
      w=lerp(w,pass.lob?14:wide,pan);
      if(pass.lob){
        // The far wing projects higher. Release the extra tilt before
        // the catch so the dunker's feet and rim stay together in frame.
        const depth=smooth(5,-6,bz);
        lobRise=pan*(1-smooth(.56,.86,pass.t/pass.T))*clamp(.54*(CAM.lobPeak-3.7)+.66*depth,0,1.8);
        w+=lobRise*1.85;
      }
    }
  }
  const soloHandle = ph==='practice' && h && !S.tut && !focus && !h.post &&
    (h.mv?.A.stationary || (h.drib && inp.mag<.3 && speedOf(h)<1.25));
  const up = fly ? ball.pos.y + Math.max(0, ball.vel.y) ** 2 / (2 * 9.81) : ball.pos.y;
  // Keep the catch and the first grounded step in one shot. Blend out
  // sooner on a defensive board so the outlet can take over immediately.
  let settle=0;
  if(board){
    CAM.boardTeam=ball.shot.team; CAM.caught=null; CAM.held=0;
  }else if(CAM.boardTeam!=null){
    if(!cut && !focus && ph==='live' && h && (!CAM.caught || CAM.caught===h)){
      CAM.caught=h;
      CAM.held+=dt;
      settle=1-smooth(.055,h.team===CAM.boardTeam ? .45 : .29,CAM.held);
    }
    if(!settle)CAM.boardTeam=CAM.caught=null;
  }
  if (inside && !goal) {
    const basket = basketX(attack ? h.team : closeFlight ? fly.team : hang.team);
    const d = hyp(bx-basket,bz);
    const lead = attack ? .4 : .68;
    tx = lerp(bx,basket,lead);
    tz = bz*(1-lead);
    w = (ph==='practice'?9.65:10.45) + .84*Math.max(0,d-2.3) + .46*Math.max(0,bz-1.4);
    CAM.lead = 0;
  } else if (soloHandle) {
    tx = bx; tz = bz; w = 5.95;
  } else if (focus && !board) {
    const basket = goal ? goal.side * BASKET_X : basketX(gather ? h.team : ball.shot.team);
    const distance = goal ? 0 : hyp(bx - basket, bz);
    const near = 1 - smooth(.55, 6.5, distance);
    // 彈框後跟籃板球走。進球則留住框和網，直到要發球或播重播。
    const rebound = jump && ball.missed;
    const lead = rebound ? .26 : gather ? .49 : .54 + near * .28;
    tx = goal ? basket : lerp(bx, basket, lead);
    tz = goal ? 0 : bz * (1 - lead);
    w = 10.1 + 4.8 * (1 - near) + Math.max(0, distance - 8) * 1.35;
    if (rebound) w = Math.max(w, 12.6);
    // Hold the net first, then widen towards the actual scorer. The dead
    // ball can roll under the stand and must not pull this shot with it.
    if(goal && goal.slot>=0 && goal.age>.18){
      const p=teams[goal.team][goal.slot];
      if(p?.onCourt && !p.hidden){
        const u=smooth(.18,.80,goal.age);
        const dx=clamp(p.pos.x-basket,-10,10),z=p.pos.z;
        tx+=.44*dx*u;
        tz=clamp(.55*z,-2.3,3.6)*u;
        const nearSide=Math.max(0,z);
        w=lerp(w,Math.max(11.4+1.28*nearSide,2.3+1.58*Math.abs(dx)+.45*nearSide),u);
      }
    }
    if (gather && h.act?.fadeAway) w -= .85;
    CAM.lead = 0;
  } else {
    const lim = Math.max(2, HX - w * (.40-.114*pan));
    tx = clamp(tx, -lim, lim);
  }
  // 底角起跳到落地先保留鞋底，球升高再逐漸交給追球鏡頭。
  const plant = gather || paintGather ? 1 :
    (jump && fly) || paintArc ? 1-smooth(.16,.51,fly.t ?? 1) : 0;
  let corner=0;
  if(plant){
    const z=h ? bz : fly.shooter.pos.z;
    corner=plant*smooth(3,7,z);
    w+=plant*Math.max(0,11.3+Math.max(0,z)*1.15-w);
  }
  const dribble=ph==='live' && h && !focus && S.poss===h.team;
  const scramble=ph==='live' && !h && !focus && ball.state==='loose' && !ball.missed;
  let sideline=0, attackingLift=0;
  if(dribble){
    const dir=S.attack[h.team],progress=bx*dir;
    const pace=smooth(2.2,6.4,h.vel.x*dir);
    if(pace || CAM.run)CAM.run=lerp(CAM.run,pace,ease(8));
    if(CAM.run<.001)CAM.run=0;
    // Lead a sprint across midcourt, then meet the finisher near the lane.
    // Leave foot room as the runner comes down the near sideline.
    const run=CAM.run, lane=clamp(progress+4.55,-8.4,10.15);
    sideline=smooth(3,7,bz);
    attackingLift=.46*smooth(4,9,progress)*smooth(-3,1,bz)*(1-sideline);
    // Hold the corner as the wing decelerates near the baseline.
    tx=lerp(lerp(tx,dir*10.15,smooth(7.2,11.5,progress)),dir*lane,run);
    tz+=1.1*sideline;
    w=lerp(w,17.5-2.9*smooth(4,11,progress)+sideline*1.8,run);
    // Keep the glass in frame as the handler sets up in the near corner.
    w=Math.max(w,11.3+Math.max(0,bz)*1.15*smooth(6.5,10,progress));
  }else if(scramble){
    // A poke can be recovered by either side. Hold the contest while the
    // loose ball is between them, without the former offence's lead.
    CAM.run=CAM.lead=0;
    tx=clamp(bx+.12*ball.vel.x,-10.5,10.5);
    sideline=smooth(3,7,bz);
    tz+=sideline;
  }else if(CAM.run>.12 && pass?.tgt && !pass.lob && !pass.hand && S.poss>=0 &&
           (pass.tgt.x-bx)*S.attack[S.poss]>0){
    // Forward pass after a sprint. The passer is already behind the camera
    // centre, so wait for the ball instead of panning back to the passer.
    const dir=S.attack[S.poss];
    tx=dir*Math.max(tx*dir,Math.min(CAM.x*dir,pass.tgt.x*dir));
  }else CAM.run=0;
  if(board || settle){
    const basket=basketX(CAM.boardTeam),wide=smooth(.7,5,hyp(bx-basket,bz));
    const iron=.33*(1-wide),mix=board ? 1 : settle;
    // Allow a small lead in flight, meeting the ball at the first
    // bounce. A blocked shot can reverse direction in a single frame.
    const lead=board ? clamp((ball.pos.y-.12)/Math.max(1,-ball.vel.y),0,.14) : 0;
    const x=bx+clamp(ball.vel.x*lead,-.85,.85),z=bz+clamp(ball.vel.z*lead,-.85,.85);
    tx=lerp(tx,lerp(x,basket,iron),mix);
    if(board){
      if(!cut)tx=CAM.x+clamp(tx-CAM.x,-2.65,2.65);
      CAM.lead=0;
    }
    tz=lerp(tz,z*(.72-.21*iron),mix);
    // At the near sideline the catcher is closer to the lens. Leave
    // foot room as the ball comes down and the rebounder plants.
    w=lerp(w,11.25+4.55*wide+clamp((bz-1.2)*.9,0,4.2),mix);
  }
  // Give high, late arcs room below the clock on wide phone screens.
  // This uses current velocity only. Makes and misses get the same framing.
  // A long floater can reach the clock too. Anticipate its peak from
  // the launch velocity; keep the near side's feet at take-off.
  const loft=paintArc ? smooth(3.8,5.35,up)*smooth(0,.19,fly.t??0) : 0;
  w+=.68*loft;
  const margin=jump && fly && S.quarter>=4 && S.clock<=24 && Math.abs(S.score[0]-S.score[1])<=3
    ? smooth(3.9,5.1,up)*smooth(0,.20,fly.t)*(1+.55*smooth(-2,-6,bz)) : 0;
  w+=.91*margin;
  const follow = focus && !gather && !attack;
  const rate=follow ? 5.4 : w < 11 ? 4 : 2.5+1.9*pan+1.3*CAM.run*(1-pan);
  const move=(tx-CAM.x)*ease(rate);
  CAM.x+=(dribble || scramble) && !cut ? clamp(move,-12*dt,12*dt) : move;
  const nearLimit=goal && goal.slot>=0 ? 3.6 : 2.2+1.1*corner+1.4*sideline+.95*pan+2.6*(board ? 1 : settle);
  CAM.z = lerp(CAM.z, soloHandle ? tz : clamp(tz, -2.4, nearLimit), ease(soloHandle ? 4.5 : follow ? 4 : 2+2.5*pan+1.5*CAM.run*(1-pan)));
  CAM.w = lerp(CAM.w, w, ease(follow ? 3.9 : plant ? 3.1 : w < 11 ? 3.4 : 1.5+1.6*pan));
  // 拋物線頂點先留上緣空間，落下時讓視線回到籃網。高度和縮放分開緩動。
  // A dunk already travels down on its first frame. Never reuse the
  // previous jumper's apex and zoom out again after the catch.
  if (fly && (fly!==CAM.arcShot || ball.vel.y>0)) CAM.apex=up;
  CAM.arcShot=fly;
  const height = fly || (!board && ball.missed && ball.pos.y > 3.6) ? clamp((CAM.apex || 0) - 3.7, 0, 3.2) : 0;
  CAM.up = lerp(CAM.up || 0, height, ease(fly ? 3.6 : 1.8));
  // Keep the toss below the scoreboard even on ultra-wide phones.
  // Tilt as the referee lifts the ball. The two jumpers' feet stay in
  // frame, and the extra height fades into the first possession.
  const toss=ph==='tipoff';
  const lift = toss ? (S.tip?.tossed ? .63 : .16) :
    goal ? (goal.slot>=0 ? .66 : .48) : board ? -.4+.85*smooth(.3,2,ball.pos.y) :
    gather || paintGather || paintArc ? .43+.51*loft : inside ? .09 : soloHandle ? -.8 :
    jump ? lerp(.68 + clamp((up-3.65)*.38, 0, 1.1),.43,plant)+.38*margin :
    pan ? pan*clamp((ball.pos.y-2)*.58,0,1.3)+lobRise : attackingLift;
  CAM.lift = lerp(CAM.lift || 0, lift, ease(follow ? 6 : 3.8));
  const zoomY = smooth(16, 10, CAM.w);
  CAM.tossRoom=toss ? 1 : cut ? 0 : Math.max(0,(CAM.tossRoom||0)-2.5*dt);
  const minH=6.9*(CAM.w+CAM.up*1.3)/17;
  const frameH=minH+Math.max(0,5.36-minH)*CAM.tossRoom;
  _cp.set(CAM.x * .74, 7.9 - zoomY * 2.2, 19.8 - zoomY * 1.4);
  // 練習原地控球時從斜前方看兩腳。方向依進攻籃框固定，避免隨換手左右搖擺。
  CAM.handle = ph === 'practice' ? lerp(CAM.handle || 0, soloHandle ? 1 : 0, ease(soloHandle ? 3.4 : 6)) : 0;
  if (CAM.handle > .001) {
    const u = CAM.handle;
    _cp.x = lerp(_cp.x, CAM.x + S.attack[0]*8.5, u);
    _cp.y = lerp(_cp.y, 3.8, u);
    _cp.z = lerp(_cp.z, CAM.z + 11.2, u);
  }
  _cl.set(CAM.x, 0.95 + CAM.lift + zoomY * 0.85 + CAM.up * clamp(0.44 - ball.pos.z * 0.035, 0.18, 0.7), CAM.z - 0.15 + zoomY * 0.1); camera.position.copy(_cp); camLook.copy(_cl); if (S.shake > 0) { camera.position.x += rand(-1, 1) * S.shake * 0.05; camera.position.y += rand(-1, 1) * S.shake * 0.05; } camera.lookAt(_cl); setFov(CAM.w + CAM.up * 0.9, _cp.distanceTo(_cl), frameH); CAM.yaw = Math.atan2(_cp.x - _cl.x, _cp.z - _cl.z);
}
const camLook = V3(0, 1, 0);

// ================= 籃球、籃網、標記 =================
import {ballMaterial} from './ball-material.js';
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 40, 28), ballMaterial()); ballMesh.castShadow = true; ballMesh.receiveShadow = true; ballMesh.layers.enable(1); scene.add(ballMesh); const _q = new THREE.Quaternion(), _ax = V3();
function spinBall(dt) {
  const b=ball;
  if(b.state==='held'){
    const h=b.holder,A=h.A.bl;
    if(A.m==='drib'){
      const x=A.rollX||0,z=A.rollZ||0,speed=hyp(x,z);
      if(speed>.001){
        _q.setFromAxisAngle(_ax.set(x/speed,0,z/speed),dt*speed);
        ballMesh.quaternion.premultiply(_q);
      }
    }else if(h._by!=null){
      _q.setFromAxisAngle(_ax.set(0,1,0),wrap(h.facing-h._by));
      ballMesh.quaternion.premultiply(_q);
    }
    h._by=h.facing;
    return;
  }
  if(!b.holder && ctrl)ctrl._by=null;
  const v = hyp(b.vel.x, b.vel.z); if (b.state === 'shot' && !b.missed) { if (v > 0.1) { _q.setFromAxisAngle(_ax.set(-b.vel.z / v, 0, b.vel.x / v), dt * 13); ballMesh.quaternion.premultiply(_q); } } else if (v > 0.05) { _q.setFromAxisAngle(_ax.set(b.vel.z / v, 0, -b.vel.x / v), dt * Math.min(v / BALL_R, 22) * (b.pos.y < 0.2 ? 1 : 0.35)); ballMesh.quaternion.premultiply(_q); }
}
// ================= 球有彈性：落地壓扁、用力拍出去時沿著飛的方向拉長 =================
// 使用者指定的效果（2026-12-25）：球落地要看得出被壓扁；crossover 壓得像子彈；運球起跑的第一拍、灌籃前的最後一拍要壓得很扁；壓得越扁，反彈越快越有力。
// 「看得出來」是以手機上的比賽鏡頭為準（球只有四十個像素左右），所以量不能小。test/ballsquash.py 會檢查，調小就不會過；要改請先問使用者。
// 做法：往下的速度越快、這一拍越用力，壓得越扁（旁邊鼓出來，體積不變），而且貼在地上的時間越長（0.03～0.07 秒，60 Hz 的手機也有兩到四格）；
// 放開之後在 0.05 秒內追回真正的球路，看起來就是「啪」一下射出去，沿著前進方向拉長，像子彈。只改畫面，球的判定和拍子完全不變。
// d＝畫面上的形變：對稱矩陣的六個數（xx yy zz xy xz yz）＋畫出來的位置跟真正位置差多少（y、x、z）
const BSH = { k: 0, kv: 0, pw: 0, pt: 9, a: 0, ct: 9, hold: 0, cx: 0, cz: 0, d: new Float32Array([1, 1, 1, 0, 0, 0, 0, 0, 0]), t: new Float32Array(9), last: new Float32Array(3) }, _bm = new THREE.Matrix4();
const squashOf = (v, pw) => clamp(0.03 * v + 0.22 * pw, 0, 0.5);   // 往下的速度（公尺／秒）與這一拍的力道 → 壓扁幾成
const SNAP = 0.05;   // 放開之後幾秒追回真正的球路
function ballSquash(v, pw = 0, x = ball.pos.x, z = ball.pos.z) { const a = squashOf(v, pw); if (a > BSH.k) Object.assign(BSH, { k: a, kv: 0, a, ct: 0, hold: 0.02 + 0.1 * a, cx: x, cz: z, hit: true }); }
function ballShape(dt) {
  const b = ball, T = BSH.t, held = b.state === 'held' && b.holder && b.holder.A, bl = held ? b.holder.A.bl : null, drib = bl && bl.m === 'drib' && bl.fly, R = BALL_R;
  // 收球：不把上一拍的壓縮帶到手上
  if (held && !drib) { BSH.hit = false; BSH.k = BSH.kv = 0; BSH.ct = 9; }
  // 剛落地的這一格畫最扁的樣子；貼地的那段時間維持壓扁，之後彈簧彈回（週期約 0.17 秒，回彈過頭兩成多，往上拉長一點再變圓）
  if (BSH.hit) BSH.hit = false; else BSH.ct += dt;
  if (hyp(BSH.cx - ball.pos.x, BSH.cz - ball.pos.z) > 0.9) BSH.ct = 9;   // 球已經不在那附近（換人拿、畫面跳過）：不再貼著上一個落點
  const gone = BSH.ct - BSH.hold;
  if (gone > 0) { const w = 38, z = 0.4, e = Math.min(dt, gone), n = Math.max(1, Math.ceil(e / 0.004)), h = e / n; for (let i = 0; i < n; i++) { BSH.kv += (-w * w * BSH.k - 2 * z * w * BSH.kv) * h; BSH.k += BSH.kv * h; } if (Math.abs(BSH.k) < 0.002 && Math.abs(BSH.kv) < 0.05) BSH.k = BSH.kv = 0; }
  BSH.pt += dt; if (!drib && !(bl && bl.m === 'drib')) BSH.pw = 0;
  const vx = bl ? bl.vx || 0 : b.vel.x, vy = bl ? bl.vy || 0 : b.vel.y, vz = bl ? bl.vz || 0 : b.vel.z, sp = Math.hypot(vx, vy, vz), y = b.pos.y, free = !held && (b.state === 'loose' || b.state === 'pass' || b.state === 'shot' || b.state === 'dead');
  // 快落地的最後零點零二秒先扁一點
  let pre = 0; if ((drib || free) && vy < -2.5 && y > R) { const t = (y - R) / -vy; if (t < 0.024) pre = squashOf(-vy, drib ? BSH.pw : 0) * smooth(0.024, 0.003, t); }
  // 還貼在地上多少：貼地時 1，放開後 SNAP 秒內回到 0（先慢後快：球先在原地彈回圓形，再射出去）；快回到手上時一定已經是 0，球不會離開手
  // A bounce pass carries forward momentum through the impact. The
  // dribble hold would park the mesh at the contact point even as
  // the ball continued past a defender, then rush to the receiver.
  const passing = b.state==='pass' || S.phase==='ft' && S.ft?.b?.to;
  const stick = !passing && (drib || free) ? (gone > 0 ? 1 - Math.min(1, gone / SNAP) ** 2.5 : 1) * (bl && bl.up ? smooth(0.012, 0.045, bl.T ?? 1) : 1) : 0;
  // 一離開地面就很快變回圓的、再拉長（用力的那種 0.03 秒內），不會扁扁地飛上來
  const sq = Math.max(BSH.k * (BSH.pw > 0.3 ? 1 - smooth(0, 0.03, gone) : 1), pre); let s = 1, nx = 0, ny = 1, nz = 0;
  // 放開後的拉長：沿著飛的方向，力道越大越長
  const st = drib && sp > 1 ? (clamp((sp - 6) * 0.03, 0, 0.12) + 0.42 * BSH.pw) * smooth(0, 0.04, BSH.pt) * (bl.up ? smooth(0.015, 0.07, bl.T ?? 1) * smooth(0, 0.02, gone) : 1) : 0;
  if (sq > 0.012 && (gone < 0.004 || pre > 0 || sq > st * 0.6)) s = 1 - sq;
  else if (st > 0.01) { s = 1 + st; nx = vx / sp; ny = vy / sp; nz = vz / sp; }
  else if (BSH.k < -0.012) s = 1 - BSH.k;
  const q = 1 / Math.sqrt(s), e = s - q; T[0] = q + e * nx * nx; T[1] = q + e * ny * ny; T[2] = q + e * nz * nz; T[3] = e * nx * ny; T[4] = e * nx * nz; T[5] = e * ny * nz;
  const D = BSH.d, f = T[1] < D[1] && sq > 0.012 ? 1 : 1 - Math.exp(-dt / 0.008); for (let i = 0; i < 6; i++) D[i] += (T[i] - D[i]) * f;   // 壓下去是立刻的，其他變化稍微平滑（換方向時不會跳一下）
  const low = R * D[1];
  // Compress the leather against the floor. Only compensate for the
  // change in radius, never subtract the flight since the last tick.
  D[6] = passing ? Math.min(0,low-R)*smooth(.075,0,y-R) : stick > 0 ? (low - y) * stick : pre > 0 ? Math.min(0, low - y) * smooth(0.12, 0.01, y - R) : 0; D[7] = (BSH.cx - b.pos.x) * stick; D[8] = (BSH.cz - b.pos.z) * stick;   // 壓扁時球底貼著地板
  // 球底離開地板多少，形狀就一定跟著彈回多少：不會有扁扁的球飛在半空中（球心高度 ÷ 球半徑＝最扁只能到這樣）
  { const need = clamp((y + D[6]) / R, 0, 1); if (D[1] < need - 0.01) { const m = Math.min(1, need + 0.02), h = 1 / Math.sqrt(m); D[0] = D[2] = h; D[1] = m; D[3] = D[4] = D[5] = 0; } }
  // 放開後追回球路的那一兩格飛得最快：照畫面上真正移動的方向拉長，看起來就是一顆子彈射出去（離地板太近時不拉長，免得插進地板）
  const L = BSH.last, px = b.pos.x + D[7], py = y + D[6], pz = b.pos.z + D[8];
  if (drib && bl.up && gone > 0 && gone < SNAP + dt && dt > 0) {
    const ux = px - L[0], uy = py - L[1], uz = pz - L[2], u = Math.hypot(ux, uy, uz), k = Math.min(clamp((u / dt - 6) * 0.025, 0, 0.12 + 0.5 * BSH.a), Math.max(0, py / R - 1) * 2);
    if (u < 1.2 && k > 0.03) { const s1 = 1 + k, q1 = 1 / Math.sqrt(s1), e1 = s1 - q1, ax = ux / u, ay = uy / u, az = uz / u; D[0] = q1 + e1 * ax * ax; D[1] = q1 + e1 * ay * ay; D[2] = q1 + e1 * az * az; D[3] = e1 * ax * ay; D[4] = e1 * ax * az; D[5] = e1 * ay * az; }
  }
  L[0] = px; L[1] = py; L[2] = pz;
  // 斜向拉長時，最下緣由形變矩陣垂直列的長度決定。最後才校正畫面上的球心，
  // 保留壓扁、拉長、上一格的球路記錄和手掌接球時機。
  if (y >= 0 && py < 2 * R)
    D[6] = Math.max(D[6], R * Math.hypot(D[3], D[1], D[5]) + .000001 - y);
  if (drib && (stick > 0 || s < 0.98)) clearShoes(b.holder.A, D);
}
// 壓扁的球比較寬、又在地上多貼一下，會碰到運球的人自己的鞋子：把畫出來的球往旁邊讓開（只讓比平常多出來的那一段）
function clearShoes(A, D) {
  const P = A.body.P, b = ball.pos, rv = BALL_R * D[1], rh = BALL_R * Math.max(D[0], D[2]);
  for (let k = 0; k < 2; k++) for (const f of [BN.LFoot, BN.RFoot]) {
    const a = f * 3, c = a + 3, x = b.x + D[7], y = b.y + D[6], z = b.z + D[8], dx = P[c] - P[a], dz = P[c + 2] - P[a + 2], l = dx * dx + dz * dz || 1, t = clamp(((x - P[a]) * dx + (z - P[a + 2]) * dz) / l, -0.35, 1.5), h = y - Math.min(P[a + 1], P[c + 1] + 0.03) + 0.03, r = rv + 0.055; if (Math.abs(h) > r) continue;
    const ex = x - P[a] - dx * t, ez = z - P[a + 2] - dz * t, d = Math.hypot(ex, ez) || 1e-4, need = rh * Math.sqrt(1 - h * h / (r * r)) + 0.05 - d; if (need > 0) { D[7] += ex / d * need; D[8] += ez / d * need; }
  }
}
// 把形變套到球上：位置 × 形變 × 自轉
function ballMatrix() {
  const D = BSH.d, m = _bm.makeRotationFromQuaternion(ballMesh.quaternion).elements, o = ballMesh.matrix.elements, p = ball.pos;
  for (let c = 0; c < 3; c++) { const x = m[c * 4], y = m[c * 4 + 1], z = m[c * 4 + 2]; o[c * 4] = D[0] * x + D[3] * y + D[4] * z; o[c * 4 + 1] = D[3] * x + D[1] * y + D[5] * z; o[c * 4 + 2] = D[4] * x + D[5] * y + D[2] * z; o[c * 4 + 3] = 0; }
  o[12] = p.x + D[7]; o[13] = p.y + D[6]; o[14] = p.z + D[8]; o[15] = 1; ballMesh.matrixAutoUpdate = false; ballMesh.matrixWorldNeedsUpdate = true;   // 只有遊戲自己畫圖時才接手球的矩陣；動作室（tools/athletes/team.js）不經過這裡，照舊用 position／rotation 擺球
}
const ringTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.translate(128, 128); g.lineWidth = 12; g.strokeStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(0, 0, 92, 0, 7); g.stroke(); g.lineWidth = 26; g.strokeStyle = 'rgba(255,255,255,.22)'; g.beginPath(); g.arc(0, 0, 92, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 126); g.lineTo(-17, 101); g.lineTo(17, 101); g.fill(); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; })();
const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, color: 0xffd23a, toneMapped: false })); ring.position.y = 0.012; ring.renderOrder = 3; scene.add(ring);

// 完美出手才有的淡綠色尾光（由粗到細、越舊越淡，永遠面向鏡頭）
const TN = 16, trail = (() => { const g = new THREE.BufferGeometry(), idx = []; for (let i = 0; i < TN - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TN * 8), 4)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); m.frustumCulled = false; m.renderOrder = 4; m.visible = false; m.pts = []; m.a = 0; scene.add(m); return m; })();
function updateTrail(dt) {
  const T = trail, on = ball.state === 'shot' && !ball.missed && ball.shot && ball.shot.glow; if (on && !T.on) { T.pts.length = 0; T.a = 1; } T.on = on; if (!on) T.a = Math.max(0, T.a - dt * 4); T.visible = T.a > 0 && T.pts.length > 2; if (!on && !T.a) return;
  if (on && dt > 0) { T.pts.unshift(ball.pos.clone()); if (T.pts.length > TN) T.pts.length = TN; } if (T.pts.length < 3) return;
  const P = T.geometry.attributes.position.array, C = T.geometry.attributes.color.array; for (let i = 0; i < TN; i++) { const j = Math.min(i, T.pts.length - 1), p = T.pts[j], q = T.pts[Math.max(0, j - 1)], r = T.pts[Math.min(T.pts.length - 1, j + 1)], k = 1 - i / (TN - 1), w = BALL_R * 0.82 * k; _cp.copy(q).sub(r); _cl.copy(camera.position).sub(p); _cp.cross(_cl); const L = _cp.length() || 1; _cp.multiplyScalar(w / L);
    for (let s = 0; s < 2; s++) { const o = (i * 2 + s) * 3, c = (i * 2 + s) * 4, g = s ? -1 : 1; P[o] = p.x + _cp.x * g; P[o + 1] = p.y + _cp.y * g; P[o + 2] = p.z + _cp.z * g; C[c] = 0.25; C[c + 1] = 1; C[c + 2] = 0.42; C[c + 3] = j < i ? 0 : 0.42 * k * k * T.a; } }
  T.geometry.attributes.position.needsUpdate = T.geometry.attributes.color.needsUpdate = true;
}
// ================= 畫面 =================
let realDt = 1 / 60, lodT = 0;
// 籃網附近的手、前臂、頭：給籃網碰撞用
const NETB = [], NB_S = [[BN.LHand, 0.07, 0], [BN.RHand, 0.07, 0], [BN.LHand, 0.058, 0.5], [BN.RHand, 0.058, 0.5], [BN.LForeArm, 0.062, 0], [BN.RForeArm, 0.062, 0], [BN.Head, 0.125, -1]];
function netBodies() { let n = 0; for (const p of players) { if (!p.A || Math.abs(Math.abs(p.pos.x) - BASKET_X) > 1.5 || Math.abs(p.pos.z) > 1.4) continue; const P = p.A.body.P, k = p.A.k; for (const [b, r, m] of NB_S) { let x = P[b*3], y = P[b*3+1], z = P[b*3+2]; if (m > 0) { const e = b - 1; x = lerp(x, P[e*3], m); y = lerp(y, P[e*3+1], m); z = lerp(z, P[e*3+2], m); } else if (m < 0) y += 0.09 * k; if (y < RIM_H - 0.65 || y > RIM_H + 0.15) continue; const q = NETB[n] || (NETB[n] = [0, 0, 0, 0]); q[0] = x; q[1] = y; q[2] = z; q[3] = r * k; n++; } } NETB.length = n; return NETB; }
function stageStep(dt) { stage.cam = camera; stage.update(dt, { match:S, tracking:followView.active, grip: players.find(p=>p.dunk?.grip && (p.action==="hang" || p.unhook))?.dunk, near: netBodies(), ball: ball, hang: players.find(p => p.action === 'hang'), rimFlex, basketX, crowdFade: Math.max(CAM.crowdFade, S.phase==='practice' ? .8*(CAM.handle || 0) : 0), focus: CAM.x }); rimFlex[0] = Math.max(0, rimFlex[0] - dt); rimFlex[1] = Math.max(0, rimFlex[1] - dt); }
// Keep the team and the floor in one full-resolution pass. Reserve
// the depth-of-field composite for individual player portraits.
function renderLineup(){
  if(!showcase){stage.render(camera);return}
  const front=[...UIB.filter(m=>m.visible)];
  for(const team of roster)for(const p of team){
    const group=p.A?.body.group;
    if(group?.visible)front.push(group);
  }
  const mask=[];
  for(const obj of front)obj.traverse(m=>{
    if(m.isMesh&&!m.layers.isEnabled(4)){mask.push(m);m.layers.enable(4)}
  });
  const prev=stage.fgNow,blur=stage.dof;
  stage.fgNow=front;
  stage.blur(showcase.close?1.24:.86);
  try{stage.render(camera)}
  finally{
    stage.fgNow=prev;stage.blur(blur);
    for(const m of mask)m.layers.disable(4);
  }
}
// ================= 模型與布料的精細度：看人在畫面裡有多大 =================
// 布料是整個遊戲最吃 CPU 的東西：完整版（全部頂點＋三角形級的縫合檢查）一個人一次要 8 毫秒，一格 60 張只有 16 毫秒。
// near＝特寫、重播、灌籃特寫、練習近看、標題（人高超過畫面的一半；比賽進行中的轉播鏡頭一律不算，推近籃框時也不會突然變重）：完整模型、完整布料、縫合檢查。
// 比賽轉播鏡頭（人高約畫面的三成，手機上兩百多個像素）：輕量模型＋只算輕量模型用到的頂點，不做縫合檢查（修正量不到一個像素）。
// 大螢幕上人比較大：完整模型、布料全算、不做縫合檢查。test/perf.py 會量每一格的運算時間，超過就不過
const CLOTH = { due: [], full: false, slow: 1 };   // slow：測試用，當成慢幾倍的手機；full：測試用，不管多遠都用完整版（test/pair_court.py 查近身布料時打開）
function bodyDetail(ph) {
  const t = 2 * Math.tan(camera.fov * D2R / 2), h = renderer.domElement.height, play = ['live', 'inbound', 'dead', 'ft', 'tipoff'].includes(ph) && !CIN.p && !CU.p && !S.boothOn;
  const next = !CU.p && CU.q.length && cuOK() ? CU.q[0][0] : null;   // 下一個要特寫的人：球衣先開始完整計算，鏡頭切過去時已經穩定
  for (const p of courtPeople) if (p.A) {
    const b = p.A.body, d = hyp(p.pos.x - camera.position.x, camera.position.y - 1, p.pos.z - camera.position.z), tall = b.c.H / (t * d), px = tall * h;
    // 比賽中不在畫面裡的人不送去畫（陰影、倒影也一起省），留兩成多的邊；板凳和場邊的人看不到時動作也算得比較疏（seen，見 12b_side.js）
    b.seen = true; if (play) { const c = _cl.copy(p.pos); c.y = 1; c.project(camera); if (Math.abs(c.x) > 1.25 || Math.abs(c.y) > 1.6 || c.z > 1) { b.seen = false; b.group.visible = false; } }
    if (p.staff || !p.onCourt || !b.cloth) { if (b.cloth && b.cloth.active) { b.cloth.reset(); b.clothAttr.array.fill(0); b.uploadFabric(); b.clearSeams(); b.near = b.dense = false; } b.lod(px > 330 ? 0 : 2); continue; }
    b.near = CLOTH.full || p === CIN.p || p === next || !play && (!CU.p || CU.p === p) && (ph === 'title' || tall > (b.near ? 0.46 : 0.52)); b.fine = b.near ? 2 : px > (b.fine ? 390 : 430) ? 1 : 0;
    // Keep exposed joints round at phone scale. The fabric, court
    // shadows and floor reflection keep their original resolution.
    const focus=px > (b.focus?149:168) || tall > (b.focus?.225:.25);
    b.lod(b.fine && b.dense ? 0 : 2,focus); if (!b.near) b.clearSeams();   // dense：精細模型的球衣點都算過了才換上去；先換模型的話，沒算到的點停在舊位置，下襬會像被撕破（test/fabric_lod.py）
  }
}
// 布料排隊算：拿球、跳起來、正在做動作的人約每 1/30 秒一次，其他人約每 1/16 秒一次，近拍每一格都算；一格最多算固定的量，不會突然卡一下
// In a rapid cross-step the previous pose's cuff lift may be pointing
// into the other knee. Prioritise that panel for an existing cloth slot.
// Motion is measured relative to the opposite knee, so running downcourt
// at a constant stride cannot trigger an update by translation alone.
function panelInterval(p,b,busy){
  const base=busy?.030:.060;
  if(b.near || !b.cloth.active)return base;
  const P=b.P,H=b.c.H;
  const dx=P[45]-P[57],dy=P[46]-P[58],dz=P[47]-P[59];
  const d=dx*dx+dy*dy+dz*dz;
  if(d<.029*H*H){
    const raw=b.cloth.bones;
    const x=dx-(raw[45]-raw[57]),y=dy-(raw[46]-raw[58]),z=dz-(raw[47]-raw[59]);
    const v=(x*x+y*y+z*z)/(H*H);
    if(v>.00044 || (v>.00020 && d<.021*H*H))return .016;
    if(v>.000075)return .030;
  }
  // A low crossing dribble folds one binding while lifting the other.
  if(p.A.an.act?.handleMove && P[16]-P[10]<.078*H)return .016;
  return base;
}
function stepCloth(dt, ph) {
  const L = ph === 'title' && showcase ? [showcase.player] : players, Q = CLOTH.due; Q.length = 0;
  for (const p of L) if (p.A) {
    const b = p.A.body, u = b.mat.userData.u.uBall.value; u.set(ball.pos.x, ball.pos.y, ball.pos.z, ballMesh.visible ? BALL_R : 0); if (!b.cloth || !b.group.visible || S.paused || !(dt > 0)) continue;
    b.fabricTime = (b.fabricTime || 0) + dt;
    // 標題畫面鏡頭在兩隊之間平移：畫面外的先不算，進畫面前重新開始
    if (ph === 'title' && !showcase && camera.position.z > 5) { const c = _cl.copy(p.pos); c.y = 1; c.project(camera); if (Math.abs(c.x) > 1.31 || c.z > 1) { b.fabricTime = 0; b.cloth.reset(); continue; } }
    const busy = p.A.bl.on || p.action || p.jy > 0.04 || p === ctrl, gap = b.near ? (ph === 'title' && !showcase || ph === 'intro' ? 0.045 : 0.001) : panelInterval(p,b,busy);
    b.fabricPeers=p.A.near;
    // Prepare the dunker before the camera closes in. A cooldown
    // from a previous cut should not defer the first complete kit.
    if(b.near && !b.dense)b.clothRest=0;
    b.clothDue = !b.cloth.active ? 99 : b.fabricTime / gap + (b.near ? 9 : 0);
    if(p===CIN.p && !b.dense)b.clothDue+=100;
    if(b.clothDue>=1)Q.push(b);
  }
  Q.sort((a, b) => b.clothDue - a.clothDue); let room = ['live', 'inbound', 'dead', 'ft'].includes(ph) && !CU.p && !CIN.p && !CLOTH.full ? EASE.lv && dt < 0.028 ? 3 - EASE.lv : EASE.lv ? 2 : 3 : CLOTH.full ? 99 : 4; const full = room;   // 額度：近拍算 3、完整不縫合算 2、比賽距離算 1
  for (const b of Q) {
    const cost = b.near ? 3 : b.fine ? 2 : 1; if (room < cost && room < full) continue;
    // 近拍的縫合檢查算太久（手腳壓著衣服要重算很多次）：整件衣服晚幾格再算。布料和修正一定要同一刻一起更新，只停修正的話皮膚會透出來（test/skin_poke.py）
    if (b.near && b.clothRest > 0 && !CLOTH.full) { b.clothRest--; continue; }
    // Use the pose's four moisture channels, including interpolated replay frames.
    b.cloth.wet = b.mat.userData.u.uClothWet.value;
    room -= cost; const t0 = b.near ? performance.now() : 0; b.updateFabric(b.fabricTime, ball.pos, true, b.near ? 2 : b.fine,b.fabricPeers); b.dense = b.near || !!b.fine; b.fabricTime = 0;
    if (b.near) {
      b.clothRest = Math.min(3, Math.floor((performance.now() - t0) * CLOTH.slow / 14));
      // Switch on the draw which first has a complete fabric solution.
      // The court mesh bridges the newly corrected strap differently.
      if(!b.m0.visible)b.lod(0);
    }
  }
  if(dt>0 && !S.paused)for(const p of L){
    const b=p.A?.body;
    if(!(b?.fabricTime>0 && b.cloth?.active && b.group.visible))continue;
    if(!b.near && !b.fine)followBinding(b);
    else if(b.near && b.dense && (CU.p===p || CIN.p && (CIN.p===p || p.action==='block')))
      b.followSeams(ball.pos);
  }
}
function render(dt) {
  viewWidth=innerWidth;viewHeight=innerHeight;
  const ph = S.phase, replay = ph === 'replay'; if (!replay && !S.paused && !LINK.guest) { spinBall(dt); ballShape(dt); } ballMesh.position.copy(ball.pos); ballMatrix(); ballMesh.visible = ball.pos.y > -1 && ph !== 'timeout' /* 暫停時球收起來，不會停在半空中 */; if (['live', 'inbound', 'tipoff', 'dead'].includes(ph) && !S.paused && !LINK.guest) recordFrame(dt);
  for (const p of courtPeople) if (p.A) p.A.body.group.visible = !p.hidden && !(replay && !p.onCourt && !p.staff && p.walkTo) && !(replay && S.replay && (S.replay.hide && S.replay.hide.has(p) || tooClose(p))) && (ph !== 'title' || p.onCourt);
  if(ph==='title' && showcase){
    for(const team of roster)for(const p of team)if(p.A)p.A.body.group.visible=p===showcase.player;
  }
  // Give the team presentation a cold edge light. Restore normal court
  // lighting before the first play and before any ink cinematics.
  if((ph==='title')!==!!stage.lineup){
    const {back,side}=stage.lights;
    if(ph==='title'){
      stage.lineup=[back.intensity,side.intensity];
      back.intensity*=1.14;side.intensity*=.86;
    }else{
      [back.intensity,side.intensity]=stage.lineup;stage.lineup=null;
    }
  }
  updateCamera(realDt); camera.updateMatrixWorld(); rimPoints(); updateTrail(S.paused ? 0 : dt);
  bodyDetail(ph); stepCloth(dt, ph);
  const presentation=!!CU.p || (ph==='ft' && (S.ft?.stage==='setup' || S.ft?.stage==='between'));
  ring.visible = !presentation && !AUTO && !!ctrl && !['title', 'break', 'over', 'replay', 'intro', 'timeout'].includes(ph); if (ctrl) { ring.position.x = ctrl.pos.x; ring.position.z = ctrl.pos.z; ring.rotation.y = ctrl.facing; ring.material.opacity = 0.9 * (1 - Math.min(0.6, ctrl.jy)); } linkRings();
  cineClear(); updateFaces(realDt || dt); uiBalls(); updateHair(S.paused ? 0 : dt, replay ? S.replay : null); updateProps(); stage.bodies.length = 0; for (const p of courtPeople) if (p.A && p.A.body.group.visible) stage.bodies.push(p.A.body);
  stageStep(dt);
  // Changing a class, even to the same value, invalidates the HUD layout.
  const letter=$('letterbox'),skip=$('skip'),cine=replay || ph==='intro';
  const boxClass=cine?'on':'',skipClass=cine || (ph==='timeout' && S.showT>0) || (ph==='break' && S.brkT>0)?'on':'';
  if(letter.className!==boxClass)letter.className=boxClass;
  document.body.classList.toggle('cine',cine);
  // The drive and steal buttons otherwise overlap the official's arms.
  // Restore input on the same frame the shooter secures the ball.
  document.body.classList.toggle('officiating',presentation);
  document.body.classList.toggle('atLine',ph==='ft' && S.ft?.stage==='aim');
  if(skip.className!==skipClass)skip.className=skipClass;
  const m = $('meter'); S.meterHold = (S.meterHold || 0) - realDt; const sh = ctrl && ctrl.sh; const metering = ctrl && isUser(ctrl) && ((sh && !sh.tap && (!ctrl.released || ball.shot?.late?.q===sh) && ['shoot', 'ftshoot', 'layup'].includes(ctrl.action)) || S.meterHold > 0);
  if (metering) { const P0 = ctrl.A.body.P, v = _cl.set(P0[0], P0[1] + 0.15, P0[2]).project(camera), x = (v.x + 1) / 2 * viewWidth, y = (1 - v.y) / 2 * viewHeight, v2 = _cl.set(P0[0], P0[1] + 1.15, P0[2]).project(camera), hp = Math.abs((1 - v2.y) / 2 * viewHeight - y), k = clamp(hp * 1.95 / 128, 0.72, 1.35); m.style.transform = `translate(${(x + hp * 0.42 - 14 * k).toFixed(1)}px,${y.toFixed(1)}px) scale(${k.toFixed(3)})`; if(m.style.display!=='block')m.style.display='block'; if(sh && (!ctrl.released || ball.shot?.late?.q===sh)){
    sh.shown=Math.min(sh.R,sh.up??sh.t);setMeter(sh.shown/sh.R);
  } } else if(m.style.display!=='none')m.style.display='none';
  if(ph!=='title'){
    const clock=fmtClock(S.clock),q=syncBoard(clock);
    stage.setScore({names:[TEAM_INFO[0].name,TEAM_INFO[1].name],score:S.score,q,clock,
      colors:[PALETTE[S.colors[0]].ui,PALETTE[S.colors[1]].ui]});
  }
  let look; if (ph === 'timeout' || ph === 'break') look = [0, 1.7, 7.5, 0, 1.2, 0]; else { const f = ball.holder ? ball.holder.pos : ball.pos; look = [clamp(f.x, -11, 11) * 0.85, 2.4, f.z + 6.5, f.x, 1.3, f.z]; } stage.feed(look); if (!CIN.cover) { if(ph==='title' && SET.quality!=='low')renderLineup();else stage.render(camera); } cineDraw();
}
let resK = 1; // 動態解析度倍率（主迴圈依流暢度調整）
function applyQuality() { renderer.shadowMap.enabled = SET.quality !== 'low'; if (stage) stage.quality(SET.quality); resize(); }
function resize() {
  viewWidth=innerWidth;viewHeight=innerHeight;
  const ratio=params.has('pr') ? +params.get('pr') : PR()*resK;
  if(renderer.getPixelRatio()!==ratio)renderer.setPixelRatio(ratio);
  renderer.setSize(viewWidth,viewHeight);
  if(stage)stage.resize();
}
addEventListener('resize', resize);
// 轉橫、網址列出現或收起來之後，Safari 會把整頁推開一小段，按鍵看得到卻按不到：推回原位
const settleView = () => { const v = window.visualViewport; if (window.scrollX || window.scrollY || v && (v.offsetTop > 1 || v.offsetLeft > 1)) window.scrollTo(0, 0); };
if (IOS) for (const [o, n] of [[window, 'resize'], [window, 'orientationchange'], [window.visualViewport, 'resize'], [window.visualViewport, 'scroll']]) o?.addEventListener(n, () => { if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return; settleView(); setTimeout(() => { settleView(); if (viewWidth !== innerWidth || viewHeight !== innerHeight) resize(); }, 350); });
