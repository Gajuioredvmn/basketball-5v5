// ================= 看得出來的對抗動作：誰在卡位、誰被卡住、誰被撞到踉蹌、誰在背框頂人 =================
import {setDuel,duelHands,REEL,SWIM} from './duel-stance.js';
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
function readDuels(dt) {
  const live = S.phase === 'live' || S.phase === 'practice', reb = live && !ball.holder && reboundPhase(), H = live ? ball.holder : null, hs = H && H.post && H.drib ? H : null;
  const pq = hs && hs.post.duel; if (pq && pq.bump) { const g = guardOf(hs); if (g && pq.bump > .7) startReel(g, pq.bx, pq.bz, .3 + .55 * (pq.bump - .7)); pq.bump = 0; }
  for (const p of players) {
    if (!p.A) continue; const an = p.A.an; if (!an.duel && !(live && p.onCourt)) continue;
    let kind = null, o = null, man = null; p.duelMan = null;
    if (p.reel && (p.reel.t += dt) > REEL) p.reel = null;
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
    p.duelMan = man; setDuel(p, kind, dt, o);
  }
}
