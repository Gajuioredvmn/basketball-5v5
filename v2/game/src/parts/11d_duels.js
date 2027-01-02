// ================= 看得出來的對抗動作：誰在卡位、誰被卡住、誰被撞到踉蹌、誰在背框頂人 =================
import {setDuel,duelHands,bodyHabit,REEL,SWIM} from './duel-stance.js';
const slamPulse = t => t < 0 || t > .4 ? 0 : smooth(0, .07, t) * (1 - smooth(.13, .38, t));
// 被撞到：往 nx,nz 方向踉蹌，k＝0～1 多嚴重
function startReel(p, nx, nz, k) {
  if (globalThis.NODU || k < .2 || p.action || airborne(p) || downed(p) || p === ball.holder && !p.post || p.reel && p.reel.t < .3) return;
  p.reel = { t: 0, k: Math.min(1, k), fx: nx, fz: nz };
}
const latOf = (p, x, z) => { const s = Math.sin(p.A.an.root.yaw), c = Math.cos(p.A.an.root.yaw); return x * c - z * s; };
// 玩家自己站在籃下、背後有人要搶籃板：自動擺出卡位姿勢（只有動作，移動還是玩家自己控制）
function userSeal(p) {
  const t = reboundTeam(); if (p.team === t || distB(p, t) > 4.6) return null; let m = null, b = 1.05; const bx = basketX(t);
  for (const o of teams[t]) { const dx = o.pos.x - p.pos.x, dz = o.pos.z - p.pos.z, d = hyp(dx, dz); if (d < b && !airborne(o) && distB(o, t) > distB(p, t) + .25 && dx * Math.sin(p.facing) + dz * Math.cos(p.facing) < .1) { b = d; m = o; } }
  return m;
}
// 守持球人要蹲多低、站多寬（0–1）：貼近才蹲；已經被過、要轉身追的時候就放開腳步去跑（真人這時改用交叉步）
function guardLow(p, h) {
  if (globalThis.NOGS || !h || h.team === p.team || !p.onCourt || p.action || airborne(p) || downed(p) || p.screening || guardOf(h) !== p) return 0;
  const dx = h.pos.x - p.pos.x, dz = h.pos.z - p.pos.z, d = hyp(dx, dz), v = speedOf(p); if (d > 3.4) return 0;
  const face = (dx * Math.sin(p.facing) + dz * Math.cos(p.facing)) / (d || 1), run = v > .5 ? (p.vel.x * Math.sin(p.facing) + p.vel.z * Math.cos(p.facing)) / v : 0;
  p.A.an.goal.guardHabit ||= bodyHabit(p);
  return (1 - smooth(2.2, 3.4, d)) * smooth(-.1, .5, face) * (1 - smooth(1.5, 4, v) * smooth(.45, .85, run)) * (1 - .75 * smooth(4.2, 6.2, v)) * (S.fc ? 1 : .7);
}
function readDuels(dt) {
  const live = S.phase === 'live' || S.phase === 'practice', reb = live && !ball.holder && reboundPhase(), H = live ? ball.holder : null, hs = H && H.post && H.drib ? H : null;
  const pq = hs && hs.post.duel; if (pq && pq.bump) { const g = guardOf(hs); if (g && pq.bump > .7) startReel(g, pq.bx, pq.bz, .3 + .55 * (pq.bump - .7)); pq.bump = 0; }
  for (const p of players) {
    if (!p.A) continue; const an = p.A.an; an.goal.guard = live ? guardLow(p, H) : 0; if (!an.duel && !(live && p.onCourt)) continue;
    let kind = null, o = null, man = null; p.duelMan = null;
    if (p.reel && (p.reel.t += dt) > REEL) p.reel = null;
    // 空中被撞過：落地站不穩，順著被撞的方向踉蹌一兩步
    if (p.landOff) { if (S.gameT - p.landOff.t > 2.2) p.landOff = null; else if (!p.action && !airborne(p) && p !== H) { const o = p.landOff; p.landOff = null; startReel(p, o.x, o.z, o.k); if (p.reel) shoved(p, o.x, o.z, .7 + o.k); } }
    if (live && p.onCourt && !globalThis.NODU && !p.screening && !(an.goal.brace > 0) && !p.scripted && !p.pairing && !airborne(p) && !downed(p)) {
      if (p.reel && !p.action && (p !== H || p.post)) { kind = 'reel'; const r = p.reel; o = { t: r.t, k: r.k, fx: r.fx, fz: r.fz, sideT: latOf(p, r.fx, r.fz) >= 0 ? 1 : -1 }; }
      else if (p === hs) { const q = p.post.duel; if (q) { kind = 'post'; o = { lift: q.pull || 0, slam: q.slam || 0, sideT: p.A.hand ? 1 : -1 }; } }
      else if (reb && !p.action) {
        man = p.boxing || isUser(p) && userSeal(p);
        const by = man ? null : opp(p).find(q => q.boxing === p && hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 1.0);
        if (man && !airborne(man) && !(man.jy > .05)) { const dx = man.pos.x - p.pos.x, dz = man.pos.z - p.pos.z, d = hyp(dx, dz); const on = an.duel && an.duel.kind === 'box'; if (d < (on ? 1.5 : 1.3) && (d < 0.95 || speedOf(p) < (on ? 3.6 : 2.9))) { kind = 'box'; o = { sideT: clamp(latOf(p, dx, dz) / .3, -1, 1), slam: slamPulse(S.gameT - (p.slamAt ?? -9)) }; } }
        else if (by) {
          const dx = by.pos.x - p.pos.x, dz = by.pos.z - p.pos.z, l = latOf(p, dx, dz);
          if (p.beatBoxT > .05 && S.gameT - (p.swimAt ?? -9) < SWIM) { kind = 'swim'; o = { t: S.gameT - p.swimAt, sideT: p.swimS }; }
          else if (p.boxedT > 0) { kind = 'seal'; if (Math.abs(l) > .12 || !p.sealS) p.sealS = l > 0 ? -1 : 1; o = { sideT: p.sealS, slam: slamPulse(S.gameT - (p.slamAt ?? -9)) }; }
          man = by;
        }
      }
    }
    if (p === hs) man = guardOf(p); else if (hs && p === guardOf(hs)) man = hs;
    p.duelMan = man; setDuel(p, kind, dt, o);
  }
  // 正在貼身對抗的一對：碰撞改用貼著身體的框
  for (const p of players) if (p.A) p.A.close = null;
  for (const p of players) { const m = p.duelMan; if (m && m.A && hyp(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 1.3) { p.A.close = m.A; m.A.close = p.A; } }
  if (!live || globalThis.NOCL) return;
  const free = p => p.A && !p.A.close && p.onCourt && !airborne(p) && !downed(p) && !p.action;
  const pair = (p, r) => { let m = null, b = r; for (const q of opp(p)) { if (!free(q)) continue; const d = hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z); if (d < b) { b = d; m = q; } } return m; };
  // 掩護：防守者要真的撞在擋人的人身上，肩膀擦著他擠過去
  for (const p of players) { const sc = S.screen && S.screen[p.team], on = p.screening || p.A && p.A.an.goal.pickSet || sc && sc.screener === p && sc.stage === 'hold'; if (!on || !free(p)) continue; const q = pair(p, 1.15); if (q) { p.A.close = q.A; q.A.close = p.A; } }
  // 切入：運球的人壓著防守者的身體往裡擠
  if (H && H.drib && !H.post && free(H) && speedOf(H) > 1.6) { const q = pair(H, 1.05); if (q) { const dx = q.pos.x - H.pos.x, dz = q.pos.z - H.pos.z, d = hyp(dx, dz) || 1; if ((H.vel.x * dx + H.vel.z * dz) / d > .9) { H.A.close = q.A; q.A.close = H.A; } } }
}
// 卡位的兩個人要真的貼在一起：不能用一般走路的「差不多到了就停」，要一直往對方身上靠、跟著他移動
function pressIn(p, h) {
  if (globalThis.ROUND || S.phase !== 'live' || h || p.action || airborne(p) || p.reel && p.reel.t < .3 || !reboundPhase()) return false;
  // 已經頂住了就撐到球掉下來，不要半秒就放掉
  if (p.boxing) { p.holdMan = p.boxing; } else if (p.holdMan && p.team !== reboundTeam() && p.sealT > S.gameT - .12 && ball.pos.y > 2.5 && !(ball.holder)) p.boxing = p.holdMan;
  const o = p.boxing, by = o ? null : opp(p).find(q => q.boxing === p && !airborne(q)), m = o || by; if (!m || airborne(m) || downed(m) || m.action) return false;
  const dx = m.pos.x - p.pos.x, dz = m.pos.z - p.pos.z, d = hyp(dx, dz) || 1; if (d > 1.7) return false;
  if (ball.missed && ball.pos.y < 2.7 && hyp(ball.pos.x - p.pos.x, ball.pos.z - p.pos.z) < 1.5) return false;   // 球到手邊了，去搶
  const t = reboundTeam(), gx = basketX(t) - m.pos.x, gz = -m.pos.z, gl = hyp(gx, gz) || 1;
  if (o) {   // 站到他和籃框中間，屁股頂上去
    const ahead = -(dx * gx + dz * gz) / gl; if (ahead < -.15) return false;
    if (d < .95) p.sealT = S.gameT; const c = .13 * (p.scale + m.scale), ex = m.pos.x + gx / gl * c - p.pos.x, ez = m.pos.z + gz / gl * c - p.pos.z;
    let vx = m.vel.x * .85 + ex * 6.5, vz = m.vel.z * .85 + ez * 6.5; const l = hyp(vx, vz), k = l > 3.6 ? 3.6 / l : 1;
    steer(p, vx * k, vz * k, Math.atan2(-dx, -dz), .09); p.guard = true; p.A.setMode('low'); return true;
  }
  if (p.beatBoxT > 0) return false;   // 找到空隙，從旁邊鑽
  const lane = latOf(p, dx, dz) > 0 ? -1 : 1, s = Math.sin(p.facing), c = Math.cos(p.facing), push = d < .62 ? 1.15 : 2.6;
  steer(p, dx / d * push + c * lane * .45, dz / d * push - s * lane * .45, Math.atan2(dx, dz), .1); p.guard = true; p.A.setMode('low'); return true;
}
