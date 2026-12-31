// 手臂瘦一圈。比賽鏡頭裡上臂和三角肌太粗，整個人看起來方方正正、有稜有角。
// 只把上臂、前臂往骨頭方向收，肩窩（袖口底下）、手肘軸心、手腕和手掌都不動，
// 所以球衣、手模、手腕角度照舊；碰撞用的半徑是之後從這個表面量出來的，會跟著變細。
import {B, clamp, smooth} from './skel.js';
export function slimArms(P, J, W, jp, n, k = .13) {
  const over = u => smooth(.09, .36, u) * (1 - .45 * smooth(.76, 1, u)), fore = u => (.55 + .2 * smooth(0, .28, u)) * (1 - smooth(.42, .86, u));
  for (let i = 0; i < n; i++) {
    for (const a of [B.LArm, B.RArm]) {
      const e = a + 1, w = a + 2; let s = 0;
      for (let j = 0; j < 4; j++) { const b = J[4 * i + j]; if (b === a || b === e) s += W[4 * i + j] / 255; }
      if (s < .5) continue;
      const x = P[3*i], y = P[3*i+1], z = P[3*i+2], seg = (b, c) => { const dx = jp[3*c] - jp[3*b], dy = jp[3*c+1] - jp[3*b+1], dz = jp[3*c+2] - jp[3*b+2]; return [((x - jp[3*b]) * dx + (y - jp[3*b+1]) * dy + (z - jp[3*b+2]) * dz) / (dx*dx + dy*dy + dz*dz), dx, dy, dz]; };
      const U = seg(a, e), F = seg(e, w), up = U[0] < 1, g = clamp((s - .5) * 2.4), b = up ? a : e, [t, dx, dy, dz] = up ? U : F, q = 1 - k * g * (up ? over(Math.max(0, t)) : fore(Math.max(0, t)));
      const cx = jp[3*b] + t * dx, cy = jp[3*b+1] + t * dy, cz = jp[3*b+2] + t * dz;
      P[3*i] = cx + (x - cx) * q; P[3*i+1] = cy + (y - cy) * q; P[3*i+2] = cz + (z - cz) * q; break;
    }
  }
}
