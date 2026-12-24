
// ================= 鏡頭 =================
// 電視轉播視角：場邊高處、長焦鏡頭，跟著球平移並小角度轉動
const CAM = { x: 0, z: 0, w: 18, fx: 0, fz: 0, yaw: 0, cut: true, lead: 0 }, _cp = V3(), _cl = V3();
function setFov(w, dist, minH) { const asp = innerWidth / Math.max(1, innerHeight), h = Math.max(w / asp, minH), v = clamp(2 * Math.atan(h / 2 / dist) / D2R, 8, 62); if (Math.abs(camera.fov - v) > 0.005 || Math.abs(camera.aspect - asp) > 1e-3) { camera.fov = v; camera.aspect = asp; camera.updateProjectionMatrix(); } }
// 轉播台鏡頭：先拍三個人，之後誰講話就切到誰（近景、兩人、三人輪流用）
const TX = 4.4;   // 標題畫面兩隊各站在場中央左右
const BC = { k: 'all', t: 0, v: null };
function boothCam(dt) {
  if (!S.boothOn) { BC.k = 'all'; BC.t = 0; BC.v = null; } BC.t += dt; const z0 = -(HZ + 2.42), s = crew.find(p => { const q = speaking(p.v); return q && q.dur > 1 && q.key[1] !== 'y' && q.key[1] !== 'b' && CA.t - q.t0 > 0.12; });
  if (s && s.v !== BC.v) { if (BC.t > (BC.k === 'all' ? 4.2 : 2.4)) { const r = Math.random(); BC.k = BC.k !== 'all' && r < 0.4 ? 'all' : r < 0.72 ? s.v : s.v === 'A' ? pick(['C2', 'D2']) : s.v + '2'; BC.t = 0; } BC.v = s.v; } else if (BC.t > 7 && BC.k !== 'all') { BC.k = 'all'; BC.t = 0; }
  const k = BC.k, u = Math.min(1, BC.t / 7), X = v => crew.find(p => p.v === v).home.x, one = k.length === 1, x = k === 'all' ? 0 : one ? X(k) : X(k[0]) / 2, w = k === 'all' ? 3.9 : one ? 2.0 : 2.8, d = k === 'all' ? 4.4 : one ? 2.9 : 3.5;
  camera.position.set(x * (one ? 0.62 : 0.8) + lerp(-0.12, 0.12, u) * (one ? 0.5 : 1.4), one ? 1.36 : 1.5, z0 + d); camLook.set(x, one ? headOf(crew.find(p => p.v === k), _hd).y - 0.17 : 1.12, z0); camera.lookAt(camLook); setFov(w * lerp(1, 0.965, u), d, one ? 0.92 : 1.2); stage.blur(one ? 4.6 : k === 'all' ? 3.0 : 3.8); CAM.x = 0; CAM.yaw = 0; CAM.cut = true;
}
function updateCamera(dt) {
  if (cineCam()) return; if (boothTime()) { boothCam(dt); S.boothOn = true; return; } if (S.boothOn) { S.boothOn = false; stage.blur(0); } if ((CU.p || CU.q.length) && cuCam(dt)) return;
  const ph = S.phase, cut = CAM.cut; CAM.cut = false; const ease = r => cut ? 1 : 1 - Math.exp(-dt * r);
  if (ph === 'title') { // 標題：先看自己的五個人，過幾秒平移到對手
    CAM.t = (CAM.t || 0) + dt; const H = 7.5, P = 1.7, T = CAM.t % (2 * (H + P)), k = T < H ? 0 : T < H + P ? smooth(0, 1, (T - H) / P) : T < 2 * H + P ? 1 : 1 - smooth(0, 1, (T - 2 * H - P) / P), W = 8.0, a = Math.sin(CAM.t * 0.21) * 0.10, sh = lerp(-TX, TX, k) - W * 0.235; camera.position.set(sh + Math.sin(a) * 7.2, 1.5 + Math.sin(CAM.t * 0.13) * 0.12, 2.0 + Math.cos(a) * 7.2); camera.lookAt(sh, 1.16, 2.0); setFov(W, 7.2, 2.75); return; }
  if (ph === 'intro') { const t = S.introT; if (t < 5) { const u = t / 5, a = lerp(-1.1, 0.1, u * u * (3 - 2 * u)), r = lerp(24, 10.4, u); camera.position.set(Math.sin(a) * r, lerp(11, 1.9, smooth(0.12, 1, u)), Math.cos(a) * r); camera.lookAt(0, lerp(2.5, 1.25, u), 0.8); setFov(lerp(26, 11.8, u), r, 3.4); } else { // 先發介紹：近距離橫移，每個人停一下
      const u = clamp((t - IN.t0) / IN.per, 0, 9.999), i = Math.floor(u), f = u - i, a = introWho(i), b = introWho(Math.min(9, i + 1)), x = lerp(a.pos.x, b.pos.x, smooth(0.70, 1.12, f)) - (i > 0 && f < 0.12 ? (a.pos.x - introWho(i - 1).pos.x) * (1 - smooth(0.70, 1.12, f + 1)) : 0) + lerp(-0.07, 0.07, f), z = 1.6, h = lerp(a.hcm, b.hcm, smooth(0.7, 1.1, f)) / 190; camera.position.set(x + 0.30, 1.42 * h, z + 3.1); camera.lookAt(x + 0.12, 1.33 * h, z); setFov(2.2, 3.1, 1.66 * h); } CAM.yaw = 0; return; }
  if ((ph === 'contest3' || (S.contestOver && S.mode === 'three')) && ctrl) { const aw = V3(ctrl.pos.x - BASKET_X, 0, ctrl.pos.z).normalize(), rt = V3(aw.z, 0, -aw.x); _cp.set(ctrl.pos.x + aw.x * 4.6 + rt.x * 1.5, 2.5, ctrl.pos.z + aw.z * 4.6 + rt.z * 1.5); camera.position.lerp(_cp, ease(3)); camLook.lerp(_cl.set(BASKET_X * 0.55 + ctrl.pos.x * 0.45, 2.0, ctrl.pos.z * 0.45), ease(4)); camera.lookAt(camLook); setFov(9, 9, 4.6); CAM.yaw = Math.atan2(camera.position.x - camLook.x, camera.position.z - camLook.z); return; }
  if (ph === 'timeout') { // 暫停：大螢幕 → 切到板凳前圍圈聽教練講戰術 → 切到中場啦啦隊
    const T = Math.min(S.showT, 2.4) + Math.max(0, S.showT - 2.4 - S.showB), seg = T > 5.3 ? 0 : T > 2.4 ? 1 : 2, X = S.toTeam ? 6.4 : -6.4, sd = S.toTeam ? -1 : 1, u = seg === 0 ? (6.6 - T) / 1.3 : seg === 1 ? (5.3 - T) / 2.9 : clamp((2.4 - T) / 2.4, 0, 1);
    if (seg === 0) { camera.position.set(0, 9.2, lerp(19.6, 18.2, u)); camLook.set(0, 11.7, 2); CAM.tw = 12.6; } else if (seg === 1) { camera.position.set(X + sd * lerp(2.3, 0.7, u), lerp(1.75, 2.0, u), lerp(-2.7, -3.5, u)); camLook.set(X + sd * lerp(0.3, 0, u), 1.18, -(HZ + 0.7)); CAM.tw = lerp(5.6, 4.6, u); } else { camera.position.set(0, lerp(3.4, 4.2, u), lerp(11.6, 13.8, u)); camLook.set(0, 1.1, -1.2); CAM.tw = lerp(11.5, 14, u); }
    camera.lookAt(camLook); setFov(CAM.tw, camera.position.distanceTo(camLook), seg === 1 ? 2.6 : 6.2); CAM.yaw = 0; CAM.cut = true; return; }
  if (ph === 'replay' && S.replay) { const R = S.replay, s = R.side, b = ball.pos, w = R.who && R.who.A ? R.who.A.body.sk.data : null, near = R.kind !== 'jump'; if (R.cp) _cp.set(R.cp[0], R.cp[1], R.cp[2]); if (near && R.base) { if (!R.cp) _cp.set(s * (HX + 1.5), 1.5, 4.4); _cl.set(lerp(b.x, s * BASKET_X, 0.35), clamp(b.y * 0.7 + 0.3, 1.2, 2.6), b.z * 0.6); setFov(6.2, 6, 3.4); } else if (near) { if (!R.cp) _cp.set(s * (BASKET_X - 5.4), 1.3, 7.2); _cl.set(lerp(b.x, s * BASKET_X, 0.45), clamp(b.y * 0.62 + 0.4, 1.2, 2.5), b.z * 0.5); setFov(6.8, 8, 3.7); } else { if (!R.cp) _cp.set(s * 3.0, 2.1, 9.6); _cl.set(lerp(b.x, s * BASKET_X, 0.3), clamp(b.y * 0.6 + 0.3, 1.3, 3.0), b.z * 0.7); setFov(9.5, 11, 4.8); } const first = R.t < 0.02 || cut; camera.position.copy(_cp); if (first) camLook.copy(_cl); else camLook.lerp(_cl, 1 - Math.exp(-dt * 7)); camera.lookAt(camLook); return; }
  const h = ball.holder, bx = h ? h.pos.x : ball.pos.x, bz = h ? h.pos.z : ball.pos.z, live = ['live', 'dead', 'inbound'].includes(ph); let tx = bx, tz = bz * 0.35, w = 15.8;
  if (ph === 'ft' && S.ft) { tx = basketX(S.ft.team) * 0.74; tz = 0.2; w = 12.5; } else if (ph === 'tipoff') { tx = 0; tz = 0; w = 10.2; } else if (ph === 'contestD') { tx = lerp(bx, BASKET_X, 0.5); tz = 0; w = 12.5; } else if (ph === 'practice') { tx = lerp(bx, BASKET_X, 0.45); w = 14.5; }
  else if (live) {
    const at = S.poss >= 0 ? S.attack[S.poss] : 0, shot = ball.state === 'shot' || (ball.state === 'loose' && ball.missed), sc = ph === 'dead' && S.lastScoreSide && S.timer > 0.2 && S.next && S.next.live;
    if (shot && ball.shot) { const b = basketX(ball.shot.team); tx = lerp(bx, b * 0.74, 0.62); w = 13.4; } else if (S.fc && at) { tx = lerp(bx, at * 7.9, 0.62); w = h && distB(h) < 5.4 ? 13.0 : 15.0; } else if (at) { CAM.lead = lerp(CAM.lead, clamp((h ? h.vel.x : 0) * 0.75, -4, 4), ease(1.6)); tx = bx + at * 1.6 + CAM.lead; w = 17.0; } else tx = bx;
    const dk = players.find(p => p.action === 'dunk' || p.action === 'hang'); if (dk) { tx = basketX(dk.team) * 0.86; w = 10.6; tz = 0; }
  }
  if (live || ph === 'practice') w += clamp(((ball.shot && ball.state === 'shot' ? ball.shot.shooter.pos.z : bz) - 4.2) * 0.5, 0, 1.5); // 近側底角拉遠一點，腳不會被切掉
  const lim = HX - w * 0.40; tx = clamp(tx, -Math.max(2, lim), Math.max(2, lim)); const k1 = ease(w < 11 ? 4 : 2.5); CAM.x = lerp(CAM.x, tx, k1); CAM.z = lerp(CAM.z, clamp(tz, -2.4, 2.2), ease(2)); CAM.w = lerp(CAM.w, w, ease(w < 11 ? 3.4 : 1.5));
  const fly = ball.state === 'shot' && !ball.missed && ball.shot, apex = fly ? ball.pos.y + Math.max(0, ball.vel.y) ** 2 / (2 * 9.81) : 0; if (fly && ball.vel.y > 0) CAM.apex = apex; CAM.up = lerp(CAM.up || 0, fly || (ball.missed && ball.pos.y > 3.6) ? clamp((CAM.apex || 0) - 3.7, 0, 3.2) : 0, ease(fly ? 3.6 : 1.8)); // 球飛高時鏡頭跟著抬、拉遠一點，球不會跑出畫面
  const Y = 7.9, Zc = 19.8, px = CAM.x * 0.74, zoomY = smooth(16, 10, CAM.w); _cp.set(px, Y - zoomY * 2.2, Zc - zoomY * 1.4); _cl.set(CAM.x, 0.95 + zoomY * 0.85 + CAM.up * clamp(0.44 - ball.pos.z * 0.035, 0.18, 0.7), CAM.z - 0.15 + zoomY * 0.1); camera.position.copy(_cp); camLook.copy(_cl); if (S.shake > 0) { camera.position.x += rand(-1, 1) * S.shake * 0.05; camera.position.y += rand(-1, 1) * S.shake * 0.05; } camera.lookAt(_cl); setFov(CAM.w + CAM.up * 0.9, _cp.distanceTo(_cl), 6.9 * (CAM.w + CAM.up * 1.3) / 17); CAM.yaw = Math.atan2(_cp.x - _cl.x, _cp.z - _cl.z);
}
const camLook = V3(0, 1, 0);

// ================= 籃球、籃網、標記 =================
function ballMaterial(cols) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, metalness: 0 }), ink = m.userData.ink = { value: 0 }; m.onBeforeCompile = s => { s.uniforms.uInk = ink; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO; uniform float uInk; float seam; float dots(vec3 p){ vec3 a = abs(p); vec2 q = a.x > a.y && a.x > a.z ? p.yz / a.x : a.y > a.z ? p.xz / a.y : p.xy / a.z; q *= 26.; q.x += .5 * floor(q.y); vec2 f = fract(q) - .5; return smoothstep(.42, .12, length(f)); }`).replace('#include <map_fragment>', `
      vec3 o = normalize(vO); float d = min(abs(o.y), abs(o.x)); d = min(d, abs(abs(o.z) - (.62 - .22 * o.y * o.y * 1.4))); float fw = fwidth(d) + .003; seam = 1. - smoothstep(.020 - fw, .020 + fw, d);
      ${cols ? `float sg = floor(mod(atan(o.x, o.z) / 6.2832 * 6. + 6., 3.)); vec3 c0 = sg < .5 ? ${V(cols[0])} : sg < 1.5 ? ${V(cols[1])} : ${V(cols[2])};` : 'vec3 c0 = vec3(.52, .165, .045);'}
      diffuseColor.rgb = mix(c0 * (.86 + .14 * dots(o)), vec3(.018, .014, .012), seam);`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.6, .45, seam);').replace('#include <opaque_fragment>', '#include <opaque_fragment>\n if (uInk > .5) gl_FragColor.a = mix(.6, 1., step(.5, seam));'); }; m.customProgramCacheKey = () => 'ball' + (cols || ''); return m; }
const V = c => { const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)},${k.g.toFixed(4)},${k.b.toFixed(4)})`; };
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 40, 28), ballMaterial()); ballMesh.castShadow = true; ballMesh.receiveShadow = true; ballMesh.layers.enable(1); scene.add(ballMesh); const _q = new THREE.Quaternion(), _ax = V3();
function spinBall(dt) {
  const b = ball; if (b.state === 'held') { const h = b.holder, A = h.A.bl; if (h._by != null) { _q.setFromAxisAngle(_ax.set(0, 1, 0), wrap(h.facing - h._by)); ballMesh.quaternion.premultiply(_q); } h._by = h.facing; if (A.m === 'drib') { const a = h.facing; _q.setFromAxisAngle(_ax.set(Math.cos(a), 0, -Math.sin(a)), dt * (A.fly ? 7 : 2)); ballMesh.quaternion.premultiply(_q); } return; } if (b.holder == null && ctrl) ctrl._by = null;
  const v = hyp(b.vel.x, b.vel.z); if (b.state === 'shot' && !b.missed) { if (v > 0.1) { _q.setFromAxisAngle(_ax.set(-b.vel.z / v, 0, b.vel.x / v), dt * 13); ballMesh.quaternion.premultiply(_q); } } else if (v > 0.05) { _q.setFromAxisAngle(_ax.set(b.vel.z / v, 0, -b.vel.x / v), dt * Math.min(v / BALL_R, 22) * (b.pos.y < 0.2 ? 1 : 0.35)); ballMesh.quaternion.premultiply(_q); }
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
function stageStep(dt) { stage.cam = camera; stage.update(dt, { near: netBodies(), ball: ball, hang: players.find(p => p.action === 'hang'), rimFlex, basketX, focus: CAM.x }); rimFlex[0] = Math.max(0, rimFlex[0] - dt); rimFlex[1] = Math.max(0, rimFlex[1] - dt); }
function render(dt) {
  const ph = S.phase, replay = ph === 'replay'; if (!replay && !S.paused) spinBall(dt); ballMesh.position.copy(ball.pos); ballMesh.visible = ball.pos.y > -1; if (['live', 'inbound', 'tipoff', 'dead'].includes(ph) && !S.paused) recordFrame(dt);
  for (const p of [...roster[0], ...roster[1], ...staff]) if (p.A) p.A.body.group.visible = !p.hidden && !(replay && !p.onCourt && !p.staff && p.walkTo) && !(replay && S.replay && (S.replay.hide && S.replay.hide.has(p) || tooClose(p))) && (ph !== 'title' || p.onCourt);
  for (const p of players) if (p.A) {
    const u = p.A.body.mat.userData.u.uBall.value;
    u.set(ball.pos.x, ball.pos.y, ball.pos.z, ballMesh.visible ? BALL_R : 0);
  }
  updateCamera(realDt); camera.updateMatrixWorld(); updateTrail(S.paused ? 0 : dt);
  for (const p of [...roster[0], ...roster[1], ...staff]) if (p.A) { const d = hyp(p.pos.x - camera.position.x, camera.position.y - 1, p.pos.z - camera.position.z), px = 2 * p.A.body.c.H / (2 * Math.tan(camera.fov * D2R / 2) * d) * renderer.domElement.height * 0.5; p.A.body.lod(px > (p.staff || !p.onCourt ? 330 : 190) ? 0 : 1); }
  ring.visible = !AUTO && !!ctrl && !['title', 'break', 'over', 'replay', 'intro', 'timeout'].includes(ph); if (ctrl) { ring.position.x = ctrl.pos.x; ring.position.z = ctrl.pos.z; ring.rotation.y = ctrl.facing; ring.material.opacity = 0.9 * (1 - Math.min(0.6, ctrl.jy)); }
  cineClear(); updateFaces(realDt || dt); uiBalls(); updateHair(S.paused || replay ? 0 : dt); updateProps(); stage.bodies.length = 0; for (const p of [...roster[0], ...roster[1], ...staff]) if (p.A && p.A.body.group.visible) stage.bodies.push(p.A.body);
  stageStep(dt);
  $('letterbox').className = replay || ph === 'intro' ? 'on' : ''; document.body.classList.toggle('cine', replay || ph === 'intro'); $('skip').className = ph === 'intro' || replay || (ph === 'timeout' && S.showT > 0) || (ph === 'break' && S.brkT > 0) ? 'on' : '';
  const m = $('meter'); S.meterHold = (S.meterHold || 0) - realDt; const sh = ctrl && ctrl.sh; const metering = ctrl && isUser(ctrl) && ((sh && !sh.tap && !ctrl.released && ['shoot', 'ftshoot'].includes(ctrl.action)) || S.meterHold > 0);
  if (metering) { const P0 = ctrl.A.body.P, v = _cl.set(P0[0], P0[1] + 0.15, P0[2]).project(camera), x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight, v2 = _cl.set(P0[0], P0[1] + 1.15, P0[2]).project(camera), hp = Math.abs((1 - v2.y) / 2 * innerHeight - y), k = clamp(hp * 1.95 / 128, 0.72, 1.35); m.style.transform = `translate(${(x + hp * 0.42 - 14 * k).toFixed(1)}px,${y.toFixed(1)}px) scale(${k.toFixed(3)})`; m.style.display = 'block'; if (sh && !ctrl.released) setMeter((sh.up != null ? sh.up : sh.t) / sh.T / METER); } else m.style.display = 'none';
  if (ph !== 'title') stage.setScore({ names: [TEAM_INFO[0].name, TEAM_INFO[1].name], score: S.score, q: S.quarter <= 4 ? ['1ST', '2ND', '3RD', '4TH'][S.quarter - 1] : 'OT', clock: fmtClock(S.clock), colors: [PALETTE[S.colors[0]].ui, PALETTE[S.colors[1]].ui] });
  let look; if (ph === 'timeout' || ph === 'break') look = [0, 1.7, 7.5, 0, 1.2, 0]; else { const f = ball.holder ? ball.holder.pos : ball.pos; look = [clamp(f.x, -11, 11) * 0.85, 2.4, f.z + 6.5, f.x, 1.3, f.z]; } stage.feed(look); if (!CIN.cover) stage.render(camera); cineDraw();
}
let resK = 1; // 動態解析度倍率（主迴圈依流暢度調整）
function applyQuality() { renderer.setPixelRatio(params.has('pr') ? +params.get('pr') : PR() * resK); renderer.shadowMap.enabled = SET.quality !== 'low'; if (stage) stage.quality(SET.quality); resize(); }
function resize() { renderer.setSize(innerWidth, innerHeight); if (stage) stage.resize(); }
addEventListener('resize', resize);
