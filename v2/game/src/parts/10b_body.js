// ================= 身體碰撞：先看到人就繞開、真的碰到就頂住不穿過去，手臂也不會插進別人身體 =================
const TORSO = 0.168, _sg = { d: 0, x: 0, y: 0, z: 0 };   // 軀幹膠囊半徑（骨架單位）：骨盆到脖子
// 兩段線段最近距離；_sg.xyz＝從第二段指向第一段的向量
function segGap(P, a, b, M, c, d) {
  a *= 3; b *= 3; c *= 3; d *= 3; const ux = P[b] - P[a], uy = P[b+1] - P[a+1], uz = P[b+2] - P[a+2], vx = M[d] - M[c], vy = M[d+1] - M[c+1], vz = M[d+2] - M[c+2], rx = P[a] - M[c], ry = P[a+1] - M[c+1], rz = P[a+2] - M[c+2];
  const A = ux*ux + uy*uy + uz*uz, E = vx*vx + vy*vy + vz*vz, F = vx*rx + vy*ry + vz*rz, C = ux*rx + uy*ry + uz*rz, B = ux*vx + uy*vy + uz*vz, D = A * E - B * B; let s = D > 1e-9 ? clamp((B * F - C * E) / D, 0, 1) : 0, t = (B * s + F) / E; if (t < 0) { t = 0; s = clamp(-C / A, 0, 1); } else if (t > 1) { t = 1; s = clamp((B - C) / A, 0, 1); }
  _sg.x = rx + ux * s - vx * t; _sg.y = ry + uy * s - vy * t; _sg.z = rz + uz * s - vz * t; return _sg.d = Math.hypot(_sg.x, _sg.y, _sg.z);
}
const solid = q => q.A && !q.hidden && (!downed(q) || q.action === 'dive');
let _side = null; const sideFolk = () => _side || (_side = [...dancers, mascot, ...coaches].filter(Boolean));   // 站在線外、會讓路的人
// 補防的人站在持球人往籃框的路上：不讓路。原本人家一衝過來，補防的人跟別人一樣「看到有人要撞到就往旁邊繞」，等於自己把路讓開
function holdsLane(p, h) {
  if (S.phase !== 'live' || ball.holder !== h || h.team === p.team || p.team < 0) return false;
  if (!(helpingNow(p) && (p.rimT > 0 ? p.contestOf === h : true))) return false;
  const bx = basketX(h.team); return hyp(p.pos.x - bx, p.pos.z) < distB(h) + 0.15;
}
// 移動前先看路：照目前的方向再走 0.85 秒會撞到誰，就提早往旁邊繞（腳步自己踩出來，不是被推著滑）
function avoid(p, g) {
  const sp = hyp(g.vx, g.vz); if (sp < 0.5 || p.action || p.scripted) return; const nx = -g.vz / sp, nz = g.vx / sp, user = isUser(p), sc0 = S.screen[p.team], scr = sc0 && sc0.screener === p && sc0.stage === 'set' ? sc0 : null; /* 要去擋人的不用閃開他要擋的那個防守者（持球的隊友還是要繞開，不能把他撞開） */ let side = 0, brake = 1; p.avT = (p.avT || 0) - S.dt;
  // 防持球人的人被隊友或掩護的人擋到：往籃框那一側繞，不要繞到外面去——繞到外面就等於把往籃框的路讓出來
  const H = ball.holder, onb = !globalThis.NOIN && S.phase === 'live' && H && p.team >= 0 && H.team === 1 - p.team && !user && guardOf(H) === p && speedOf(H) > 1.8 ? toRim(H) : null;
  const out = Math.abs(p.pos.x) > HX - 1.5 || Math.abs(p.pos.z) > HZ - 1.5, M = players.length, N = M + refs.length;   // 跑到線外附近：啦啦隊、吉祥物、教練也要繞開
  for (let i = 0; i < (out ? N + sideFolk().length : N); i++) {
    const q = i < M ? players[i] : i < N ? refs[i - M] : _side[i - N];   /* 場上的裁判也要繞開，裁判自己走路也會繞開球員 */
    if (q === p || (p.pairing && p.pairing===q.pairing) || !solid(q) || q.boxing === p || p.boxing === q || q.action === 'hang' || (scr && q === guardOf(scr.handler))) continue; const dx = q.pos.x - p.pos.x, dz = q.pos.z - p.pos.z, D = hyp(dx, dz); if (D > 3.4 || D < 1e-3) continue;
    const rx = g.vx - q.vel.x, rz = g.vz - q.vel.z, a = rx * rx + rz * rz;
    if(a<.2)continue;
    // A player decelerating into the last two steps does not need to
    // swerve around someone beyond the point where he plans to stop.
    let horizon=g.screenFlow && g.setFeet ? Math.min(.85,g.toScreen/sp) : .85;
    if(i>=N && S.phase==='inbound' && S.ib?.thrower===p && ball.holder===p){
      // Predict up to the mark. A standing attendant BEYOND the spot
      // cannot obstruct a back-step that ends a metre in front of them.
      const mark=S.ib.stance;
      horizon=Math.min(horizon,hyp(mark.x-p.pos.x,mark.z-p.pos.z)/sp);
    }
    const t=clamp((dx*rx+dz*rz)/a,0,horizon);
    if(t<=0)continue; const cx = dx - rx * t, cz = dz - rz * t, m = hyp(cx, cz), R = (q.screening && q.team !== p.team && p.team >= 0 && !globalThis.NOCL ? 0.25 : 0.37) * (p.scale + q.scale) + (q.team === p.team ? 0.1 : 0); if (m >= R) continue;
    const lat = cx * nx + cz * nz; let sd = lat > 0 ? -1 : 1; if (Math.abs(lat) < 0.16 && p.avT > 0) sd = p.avS; if (onb && q !== ball.holder) { const e = nx * onb.x + nz * onb.z; if (Math.abs(e) > 0.25 && Math.abs(lat) < R * 0.75) sd = Math.sign(e); } p.avS = sd; p.avT = 0.45; // 一旦決定從哪邊繞就不要反覆
    const mine = ball.holder === q && q.team >= 0 && guardOf(q) === p, wall = !globalThis.NOWALL && !user && holdsLane(p, q), k = wall ? 0 : (1 - m / R) * (1 - t / 0.9) * (user ? 0.45 : mine ? 0.35 : ball.holder === p ? 0.85 : 1.15); side += sd * k; if (!wall && !(mine && !globalThis.NOREC && rx * rx + rz * rz < 4 && speedOf(q) > 2) && D < R * 1.25 && (dx * g.vx + dz * g.vz) / (D * sp) > 0.75) brake = Math.min(brake, user ? 0.8 : 0.55);
  }
  if (!side && brake === 1) return; side = clamp(side, -1.1, 1.1); const f = Math.max(0.15, 1 - Math.abs(side) * 0.55) * brake; g.vx = g.vx * f + nx * side * sp * 0.85; g.vz = g.vz * f + nz * side * sp * 0.85; const l = hyp(g.vx, g.vz); if (l > sp) { g.vx *= sp / l; g.vz *= sp / l; } g.tx = g.tz = null;
}
// 被衝過來的人頂到：自己往後退一兩步
// 搶籃板卡位的角力：隔半秒左右頂一下。壯的、會搶籃板的那一邊把對方頂開半步，另一邊被頂得晃一下再頂回來
function boxShove(p, o, nx, nz) {   // p 在裡面卡位、o 在外面想鑽進來；nx,nz 從 p 指向 o
  if (globalThis.NOFT || S.phase !== 'live' || (p.boxAt ?? -9) > S.gameT || p.action || o.action) return; p.boxAt = S.gameT + rand(0.38, 0.66);
  const a = heft(p) * p.reb * 1.35, b = heft(o) * o.reb * (1 + 0.5 * (clubAI(o.team).glass || 0)), win = Math.random() < a / (a + b), v = 0.75 + 0.5 * Math.random();
  if (win) { p.slamAt = S.gameT; if (v > 1.08) startReel(o, nx, nz, 0.3 + 0.9 * (v - 1.08)); shoved(o, nx, nz, v * 0.5); absorbContact(o.A.an, p.A.an, nx, nz, 2.5, 0.7); absorbContact(p.A.an, o.A.an, -nx, -nz, 1.7, 0.4); }
  else { o.slamAt = S.gameT; shoved(p, -nx, -nz, v * 0.4); absorbContact(p.A.an, o.A.an, -nx, -nz, 2.3, 0.7); absorbContact(o.A.an, p.A.an, nx, nz, 1.6, 0.4); }
  sfx.bump && sfx.bump(0.2);
}
// 運球切進去、肩膀頂到人：兩個人照體重、力量和速度交換一次速度。防守的人被頂退一兩步、中間空出一小塊，進攻的人自己也慢下來，再決定要停、要繼續往裡面壓還是換方向。
// 原本只是把重疊的兩個人慢慢推開：人黏在一起走，看不出誰撞了誰。照比賽影片看，頂到之後 0.4 秒兩人大約離一公尺，防守者被頂退半公尺到一公尺
const heft = p => p.scale ** 3 * (1 + 0.5 * ((p.postA || 1) - 1) + 0.25 * (p.slash || 0) + (p.role >= 3 ? 0.12 : 0));
function driveBump(h, q, nx, nz, va, vb) {   // nx,nz：從進攻的人指向防守的人；va、vb：兩人沿這個方向的速度
  if (globalThis.NOBUMP || S.phase !== 'live' || va < 1.5 || va - vb < 1.5 || h.post || h.screening || q.screening || airborne(h) || airborne(q) || downed(q) || q.action && q.action !== 'contest' || (h.bumpAt ?? -9) > S.gameT - 0.7) return;
  h.bumpAt = S.gameT; const set = speedOf(q) < 1.1 && q.guard ? 1 : 0, mh = heft(h), mq = heft(q) * (1 + 0.55 * (q.def - 1)) * (1 + 0.22 * set), M = mh + mq, dv = va - vb, vc = (mh * va + mq * vb) / M, e = 0.42;
  const vq = clamp(vc + e * mh / M * dv, 0.8, 3), vh = Math.max(0.15, vc - e * mq / M * dv); q.shoveT = 0.2 + 0.075 * vq; q.shoveX = nx * vq; q.shoveZ = nz * vq; q.bumped = S.gameT; if (vq > 1.25) startReel(q, nx, nz, (vq - 0.8) / 1.3);
  absorbContact(q.A.an, h.A.an, nx, nz, dv * 1.15, 0.8); absorbContact(h.A.an, q.A.an, -nx, -nz, dv * 0.8, 0.35);   // 防守的人胸口往後仰、進攻的人肩膀頂住
  const m = h.A.an.sim, c = Math.max(0, m.vx * nx + m.vz * nz - vh); m.vx -= nx * c; m.vz -= nz * c; h.bumpV = vh; sfx.bump && sfx.bump(clamp(0.18 + dv / 9, 0.2, 0.75));
}
// 上籃起跳以後在空中被撞到：身體被頂歪、往旁邊飄一點，手照樣把球往籃框送（一次起跳只算第一下）
function airBump(h, q, nx, nz, dv) {
  const A = h.A.an.act; if (globalThis.NOBUMP || S.phase !== 'live' || !A || !A.air || h.action !== 'layup' || A.bumped || dv < 1 || downed(q)) return;
  A.bumped = true; h.landOff = { x: -nx, z: -nz, k: clamp(0.3 + 0.14 * dv, 0.35, 0.85), t: S.gameT }; const k = clamp(0.22 + 0.15 * dv, 0.3, 0.8) * clamp(heft(q) / heft(h), 0.7, 1.35); A.push = { x: -nx * k, z: -nz * k };
  absorbContact(h.A.an, q.A.an, -nx, -nz, dv * 2, 0.8); absorbContact(q.A.an, h.A.an, nx, nz, dv * 1.1, 0.6); if (!q.action) { shoved(q, nx, nz, 1.1 + dv * 0.35); startReel(q, nx, nz, 0.25 + dv * 0.16); } sfx.bump && sfx.bump(clamp(0.2 + dv / 9, 0.2, 0.7));
}
function shoved(p, x, z, v) { if (p.action || airborne(p) || p === ball.holder) return; p.shoveT = 0.24; p.shoveX = x * v; p.shoveZ = z * v; }
// 碰撞發生在蒙皮之後。把本格修正量同步到關節和骨架，下一對碰撞也看得到更新的位置。
// The carry is relative to the athlete until the hands reach the rim.
// Once the rim is the anchor, a late shoulder correction would move the
// entire skeleton away from a stationary ball. Resolve that contact on
// the free player, including the second pass for sleeves and shorts.
function rimAnchor(p){
  return p.action==='hang' || p.unhook && p.unhook.t<.13 && p.dunk?.grip ||
    p.dunk && p.A.rim && !p.dunk.releasedGrip &&
    (p.dunk.g || p.A.fixU>.28);
}
function separateBody(p, dx, dz) {
  if (!dx && !dz) return;
  const turn=p.action==='block' && p.act?.chase;
  if(turn && p.act.bal && (p.act.air || p.jy>.015) && brushPast(turn,p.pos,dx,dz)){
    dx=turn.slipX;dz=turn.slipZ;
  }
  shift(p, dx, dz);
  const b = p.A.body, P = b.P, M = b.sk.data, ball = p.A.bl;
  for (let i = 0; i < P.length; i += 3) { P[i] += dx; P[i+2] += dz; }
  const left=braceLeg(p.A.an,0,dx,dz),right=braceLeg(p.A.an,1,dx,dz);
  if(left || right){
    // Keeping a pivot under the shoulder leaves just the swing shoe
    // travelling with the bump. It may have crossed the support shin.
    if(left!==right)separateSteps(b,p.A.an.feet,p.A.an.supportDt||1/60,true);
    b.skin();
  }
  else {
    for (let i = 0; i < RBN; i += 16) { M[i+12] += dx; M[i+14] += dz; }
    // A rigid shift bypasses skin(). Invalidate the sampled hand
    // positions before a second collision or the pass/catch test.
    if(b.sk.boneTexture)b.sk.boneTexture.needsUpdate=true;
  }
  if (ball.on && !ball.fly && !rimAnchor(p)) { ball.x += dx; ball.z += dz; }
}
// 每一格：兩兩檢查身體有沒有疊到，疊到就沿著接觸方向推開；衝得快的停下來、站著的往後退，空中的人也算。
// 拿著球站定（只能用軸心腳轉身）的人幾乎不會被擠動——貼上來的防守者自己退開；不然他被一路擠著走，軸心腳就得離地，看起來像走步
// Both shoes can already be down while the stationary
// interval is still accumulating. A closing big must step around that
// planted base. Do not award a pick, a switch or contact until hold.
function plantedBase(p){
  if(p.A.an.goal.pickSet)return true;
  const sc=S.screen?.[p.team];
  return sc?.screener===p && sc.stage==='set' && sc.planted>0 &&
    !!p.A.an.screenStance && speedOf(p)<.18;
}
const separation={};
function facingPartner(a,b,nx,nz){
  const pair=a.pairing;
  return pair?.bump && pair===b.pairing && pair.pulse>.22 &&
    !(a.A.near?.length>1 || b.A.near?.length>1) &&
    nx*Math.sin(a.facing)+nz*Math.cos(a.facing)>.90 &&
    nx*Math.sin(b.facing)+nz*Math.cos(b.facing)<-.90;
}
// Follow the clothes and moving limbs after the primary torso response.
// Project the contact onto the court, sharing displacement according to
// support. Protect the ball handler, the pivot foot and the hanging player.
function clearUniforms(dt){
  if(globalThis.LITE)return;
  const n=players.length;
  // A correction between two players may push one of them straight
  // back into a third. Identify just those groups, without adding
  // another impulse or changing the response of isolated pairs.
  let near=0,crowd=0;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const a=players[i],b=players[j];
    if(!solid(a)||!solid(b))continue;
    const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z;
    if(dx*dx+dz*dz>1.35*1.35)continue;
    const pair=(1<<i)|(1<<j);
    crowd|=near&pair;
    near|=pair;
  }
  for(let k=0;k<(crowd?7:3);k++){
    let pending=false;
    const reverse=k>=3 && k%2;
    for(let u=0;u<n;u++)for(let v=u+1;v<n;v++){
      const i=reverse?n-1-u:u,j=reverse?n-1-v:v;
      const cluster=crowd&((1<<i)|(1<<j));
      if(k>=3&&!cluster)continue;
      const a=players[i],b=players[j];
      if(!solid(a)||!solid(b))continue;
      const dx=b.pos.x-a.pos.x,dz=b.pos.z-a.pos.z,d2=dx*dx+dz*dz;
      if(d2>2.25)continue;
      const d=Math.sqrt(d2),nx=d>.0001?dx/d:1,nz=d>.0001?dz/d:0;
      const front=a.pairing && facingPartner(a,b,nx,nz);
      const gap=kitGap(b.A,a.A,separation,nx,nz,cluster,front,S.phase==='live' || S.phase==='tipoff' || S.phase==='practice');
      if(gap<.0006)continue;
      if(globalThis.__sep && (a.duelMan===b || b.duelMan===a)){const q=[a.duelMan===b?(separation.sign>0?'卡':'外'):(separation.sign>0?'外':'卡'),separation.sa,separation.sb].join(':');globalThis.__sep[q]=(globalThis.__sep[q]||0)+1}
      const fixedA=a.A.an.pin||rimAnchor(a),fixedB=b.A.an.pin||rimAnchor(b);
      if(fixedA&&fixedB)continue;
      // 掩護時讓持球人繞過站定的隊友。手或球衣擦過不會把人推著跑。
      const wa=fixedA ? 0 : fixedB ? 1 :
        plantedBase(a) ? 0 : plantedBase(b) ? 1 :
        a===ball.holder ? .14 : b===ball.holder ? .86 :
        a.screening ? .18 : b.screening ? .82 : a.action&&!b.action ? .24 : b.action&&!a.action ? .76 : .5;
      if(!k){
        // Only the closing component loads the stance. Brushing past an
        // outstretched hand must not cancel the other player's stride.
        const speed=(a.vel.x-b.vel.x)*nx+(a.vel.z-b.vel.z)*nz;
        const load=smooth(.004,.047,gap)*smooth(1.16,.75,d);
        if(speed>.65 && load>0){
          const hit=speed*(.32+.54*load);
          absorbContact(a.A.an,b.A.an,-nx,-nz,hit,wa);
          absorbContact(b.A.an,a.A.an,nx,nz,hit,1-wa);
          const brake=speed*load*(1-Math.exp(-dt*17));
          const ma=a.A.an.sim,mb=b.A.an.sim;
          if(!a.A.an.act){ma.vx-=nx*wa*brake;ma.vz-=nz*wa*brake;}
          if(!b.A.an.act){mb.vx+=nx*(1-wa)*brake;mb.vz+=nz*(1-wa)*brake;}
        }
      }
      if(separation.caught && gap>.074 && (k===2 || k===3)){
        const close=separation.caught>0 ? b.A : a.A;
        if(k===(close.an.act?.chase?2:3))withdrawArm(close,separation,dt);
      }
      let dist=uniformStep(separation,k,cluster,dt);
      if(a.A.close===b.A && separation.pen>.012)dist=Math.max(dist,separation.pen*.62);   // 衝進來貼身的那一下要馬上擋住，不能先陷進去再慢慢推開
      const x=separation.x*dist,z=separation.z*dist;
      separateBody(a,-x*wa,-z*wa);
      separateBody(b,x*(1-wa),z*(1-wa));
      pending=true;
    }
    if(!pending)break;
  }
  for(let i=0;i<n;i++){
    const anim=players[i].A?.an;
    if(anim?.braced)settleCuffs(anim);
  }
}
// 持球的人正往防守者身上切：讓肩膀真的頂到胸口，不要隔著一步就彈開
const rams = (a, b, nx, nz) => { const h = ball.holder; if (a.team === b.team || h !== a && h !== b || !h.drib || h.post || S.phase !== 'live') return false; return (a.vel.x - b.vel.x) * nx + (a.vel.z - b.vel.z) * nz > 1.5; };
function bodies(dt) {
  S.chargeCD -= dt; const n = players.length;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const a = players[i], b = players[j]; if (!solid(a) || !solid(b)) continue; let dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = hyp(dx, dz); if (d > 1.7) continue;
    // The broad hip-to-neck cylinder otherwise repels the pair before
    // the sternum, shoulder and jaw constraints in clearUniforms run.
    const depth=a.pairing && d>.01 && facingPartner(a,b,dx/d,dz/d) ? .141 : TORSO;
    const pa=a.A.an.pin,pb=b.A.an.pin,ka=a.A.k,kb=b.A.k;
    const gap=segGap(b.A.body.P,0,4,a.A.body.P,0,4);
    // 用身體真正的形狀判斷：前後薄、左右寬。一個大圓框會讓胸貼背的兩個人中間隔著一圈空氣
    const gl=hyp(_sg.x,_sg.z),duel=a.A.close===b.A && b.A.close===a.A,ram=!duel && rams(a,b,dx/(d||1),dz/(d||1)),thin=gl>.02 && !a.pairing && !globalThis.ROUND && (duel || ram),ux_=_sg.x/gl,uz_=_sg.z/gl;
    const wrap2=thin ? Math.max(trunkDepth(a.A,1,ux_,uz_,depth*ka),trunkDepth(a.A,0,ux_,uz_,depth*ka))+Math.max(trunkDepth(b.A,1,-ux_,-uz_,depth*kb),trunkDepth(b.A,0,-ux_,-uz_,depth*kb)) : depth*(ka+kb);
    const deep=wrap2-gap,up=Math.abs(a.A.body.P[1]-b.A.body.P[1]);
    // A shot blocker can be descending while the shooter is already
    // on the floor. Ease the landing space back in with hip height:
    // switching on the full cylinder at 55 cm kicked both bodies apart.
    const contest=a.action==='block' || b.action==='block';
    const radius=(duel ? .13 : ram ? .25 : .33)*(a.scale+b.scale);
    const circ=pa || pb ? 0 : contest ? radius-d-.54*Math.max(0,up-.20)
      : up<.55 ? radius-d : 0;
    const pen=Math.max(deep,circ);
    // 快要碰到的那一刻就要知道撞得多重：真的疊到才算的話，兩個人的速度已經被擋掉了
    if (pen > (ram ? -0.03 : -0.09) && a.team !== b.team && !pa && !pb && up < .7 && d > 1e-3) { const H = ball.holder === a ? a : ball.holder === b ? b : null; if (H && (H.drib || H.action === 'layup')) { const o = H === a ? b : a, sg = H === a ? 1 : -1, ux = dx / d * sg, uz = dz / d * sg; const vh = H.vel.x * ux + H.vel.z * uz, vo = o.vel.x * ux + o.vel.z * uz; if (H.A.an.act?.air) airBump(H, o, ux, uz, vh - vo); else driveBump(H, o, ux, uz, vh, vo); } }
    // 貼身前先用腿撐住：快碰到時把往對方衝的速度收掉，不然一格就走四公分，會陷進去再彈出來
    if(duel && !pa && !pb && d<.98 && d>.05){
      const cx=dx/d,cz=dz/d,into=(a.vel.x-b.vel.x)*cx+(a.vel.z-b.vel.z)*cz,lim=.45+5*Math.max(0,d-.70),cut=(into-lim)*.5*Math.min(1,dt*30);
      if(cut>0){const s=a.A.an.sim,t=b.A.an.sim;if(!a.A.an.act){s.vx-=cx*cut;s.vz-=cz*cut;}if(!b.A.an.act){t.vx+=cx*cut;t.vz+=cz*cut;}}
    }
    if(pen<=0)continue;
    let nx = dx / (d || 1), nz = dz / (d || 1); if (deep > 0 && deep >= circ) { const h = hyp(_sg.x, _sg.z); if (h > 0.035) { nx = _sg.x / h; nz = _sg.z / h; } } if (d < 1e-3) { nx = 1; nz = 0; }
    if (circ > 0 && up < .55 && S.phase === 'live' && S.chargeCD < 0 && a.team !== b.team && contactFoul(a, b, nx, nz)) continue;
    const fa = !!(a.A.an.act && a.action !== 'pickup'), fb = !!(b.A.an.act && b.action !== 'pickup'); let wa = pa ? 0 : pb ? 1 : a.post && a.team !== b.team ? 0.2 : b.post && a.team !== b.team ? 0.8 : fa && !fb ? 0.24 : fb && !fa ? 0.76 : 0.5; if (a.screening && !b.screening) wa = 0.12; else if (b.screening && !a.screening) wa = 0.88;
    { const ha = a === ball.holder && a.A.an.pvOn && !a.action && !a.drib, hb = b === ball.holder && b.A.an.pvOn && !b.action && !b.drib; if (ha && !hb) wa = Math.min(wa, 0.12); else if (hb && !ha) wa = Math.max(wa, 0.88); }
    // 隊友碰到持球的人：隊友讓開（正在幫他擋人的除外——那是他要貼著肩膀繞過去的）
    if (a.team === b.team && !pa && !pb) { if (a === ball.holder && !b.screening) wa = Math.min(wa, 0.15); else if (b === ball.holder && !a.screening) wa = Math.max(wa, 0.85); }
    // Check the foul first, even if the player is reaching the rim.
    if(rimAnchor(a))wa=0;
    else if(rimAnchor(b))wa=1;
    else if(!pa && !pb){
      if(plantedBase(a))wa=0;
      else if(plantedBase(b))wa=1;
    }
    const va = (a.vel.x * nx + a.vel.z * nz), vb = -(b.vel.x * nx + b.vel.z * nz), cl = Math.max(0, va) + Math.max(0, vb), ov = Math.min(pen, (2.2 + Math.min(5, pen * 24) + cl * 0.35) * dt); separateBody(a, -nx * ov * wa, -nz * ov * wa); separateBody(b, nx * ov * (1 - wa), nz * ov * (1 - wa)); a.A.an.pushT = b.A.an.pushT = 0.12;
    const closing=va+vb;
    absorbContact(a.A.an,b.A.an,-nx,-nz,closing,wa);
    absorbContact(b.A.an,a.A.an, nx, nz,closing,1-wa);
    // 往對方衝的速度被身體擋掉
    for (const [p, v, s] of [[a, va, 1], [b, vb, -1]]) if (v > 0 && !p.A.an.act) { const m = p.A.an.sim, c = v * (p.screening ? 0.2 : 0.55) * Math.min(1, dt * 20); m.vx -= nx * s * c; m.vz -= nz * s * c; }
    for (const [p, v, s] of [[a, va, 1], [b, vb, -1]]) { const A = p.A.an.act; if (A && A.tgt && A.tgt.x != null && p.action !== 'dunk' && p.action !== 'pickup') { A.tgt.x -= nx * s * ov * 0.6; A.tgt.z -= nz * s * ov * 0.6; } }
    if (S.phase === 'live' && pen > 0.03 && cl > 1.2) { if (fa && !fb) shoved(b, nx, nz, 1.3 + cl * 0.3); else if (fb && !fa) shoved(a, -nx, -nz, 1.3 + cl * 0.3); if (cl > 3 && (a.bumpS || 0) < S.gameT) { a.bumpS = b.bumpS = S.gameT + 0.7; sfx.bump && sfx.bump(clamp(cl / 7, 0.2, 0.7)); } }
  }
  clearUniforms(dt);
  for (const p of players) { if (!p.A) continue; const N = p.A.near || (p.A.near = []); N.length = 0; if (!solid(p)) continue; for (const q of players) if (q !== p && solid(q) && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 1.5) N.push(q.A); }
}
// 裁判和球員（或另一位裁判）疊到：裁判讓開；正拿著球等著遞給發球的人時站得穩一點，兩個人各退一些
// 啦啦隊、吉祥物、教練站在線外：球員衝出界時他們往後讓
function sideBodies(dt) {
  for (const p of players) {
    if (!solid(p) || Math.abs(p.pos.x) < HX - 0.6 && Math.abs(p.pos.z) < HZ - 0.2) continue;
    for (const d of sideFolk()) { if (!solid(d)) continue; const dx = d.pos.x - p.pos.x, dz = d.pos.z - p.pos.z, l = hyp(dx, dz), pen = 0.33 * (p.scale + d.scale) + (d === mascot ? 0.12 : 0) - l; if (pen <= 0) continue; const ov = Math.min(pen, (2.6 + Math.min(5, pen * 24)) * dt); separateBody(d, (l < 1e-3 ? 1 : dx / l) * ov, (l < 1e-3 ? 0 : dz / l) * ov); d.A.an.pushT = 0.12; }
  }
}
function refBodies(dt) {
  for (let i = 0; i < refs.length; i++) {
    const r = refs[i]; if (!solid(r)) continue; const busy = S.rb && S.rb.r === r && S.rb.st === 'ref';
    for (let j = 0; j < players.length + i; j++) {
      const q = j < players.length ? players[j] : refs[j - players.length]; if (!solid(q)) continue; const dx = r.pos.x - q.pos.x, dz = r.pos.z - q.pos.z, d = hyp(dx, dz), pen = 0.4 * (r.scale + q.scale) - d; if (pen <= 0 || q.jy > 0.6) continue;   /* 比球員之間多留一點，手臂擺動時才不會擦進裁判身體 */
      const nx = d < 1e-3 ? 1 : dx / d, nz = d < 1e-3 ? 0 : dz / d, cl = Math.max(0, q.vel.x * nx + q.vel.z * nz) + Math.max(0, -r.vel.x * nx - r.vel.z * nz), ov = Math.min(pen, (2.2 + Math.min(5, pen * 24) + cl * 0.35) * dt), w = q.team < 0 || busy && q !== ball.holder && !q.A.an.act ? 0.5 : 1;
      separateBody(r, nx * ov * w, nz * ov * w); r.A.an.pushT = 0.12; if (w < 1) { separateBody(q, -nx * ov * (1 - w), -nz * ov * (1 - w)); q.A.an.pushT = 0.12; }
    }
  }
}
// 帶球撞人、阻擋犯規
function contactFoul(a, b, nx, nz) {
  const [h, df, sgn] = ball.holder === a ? [a, b, 1] : (ball.holder === b ? [b, a, -1] : [null]); if (!h || airborne(h) || (h.vel.x * nx + h.vel.z * nz) * sgn <= 3.6) return false;
  S.chargeCD = 2.5; const dsp = speedOf(df), faceDot = Math.sin(df.facing) * (h.pos.x - df.pos.x) + Math.cos(df.facing) * (h.pos.z - df.pos.z), inRA = hyp(df.pos.x - basketX(h.team), df.pos.z) < RA_R + 0.1, set = dsp < 0.6 && faceDot > 0.15 && df.guard;
  if (set && !inRA) { if (Math.random() < 0.15) { callFoul(h, df, 'charge'); fallDown(df, dirTo(df, h.pos.x, h.pos.z)); return true; } } else if (Math.random() < (inRA ? 0.18 : 0.2)) { callFoul(df, h, 'block'); if (Math.random() < 0.3 && !(h.A.an.act && h.A.an.act.air)) { h.mv = null; fallDown(h, null); } return true; } return false;
}
