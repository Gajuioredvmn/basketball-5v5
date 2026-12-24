// 空切和擋拆共用同一條禁區通道。持球人已經切進去時，隊友要留在外圍接應。
function canCut(p) {
  const h = ball.holder, t = p.team, sc = S.screen[t], off = S.off && S.off[t];
  if (!h || h.team !== t || !S.fc || distB(h) < 4.6 || sc || off || S.trans || p.action || p.oop) return false;
  return !teams[t].some(q => q !== p && q !== h && (q.cutting > 0 || q.oop || distB(q) < 2.6));
}

// 在戰術原位附近挑落點。把隊友正在去的位置也算進來，留出持球人到籃框的路和傳球角度。
function spreadSpot(p, base) {
  const h = ball.holder, t = p.team, sc = S.screen[t], off = S.off && S.off[t];
  if (S.phase !== 'live' || !S.fc || !h || h.team !== t || p === h || p.oop || p.cutting > 0 ||
      p.vcutT > 0 || p.keyT > 1.3 || sc && sc.screener === p || off && (off.big === p || off.run === p)) {
    p.space = null; return base;
  }
  const prev = p.space, now = S.gameT;
  if (prev && prev.h === h && prev.until > now && prev.until - now < .4 &&
      hyp(prev.x - h.pos.x, prev.z - h.pos.z) > 2) return prev;
  const bx = basketX(t), rx = bx - h.pos.x, rz = -h.pos.z, len2 = rx*rx + rz*rz;
  const outside = isThreeSpot(base.x, base.z, t), mates = teams[t], dx = h.pos.x, dz = h.pos.z;
  let best = Infinity, X = base.x, Z = base.z;
  const trySpot = (x, z) => {
    if (Math.abs(z) > HZ - .42 || Math.abs(x) > HX - .55 || x * S.attack[t] < .8) return;
    let cost = .36 * hyp(x-base.x, z-base.z) + .09 * hyp(x-p.pos.x, z-p.pos.z);
    if (outside && !isThreeSpot(x, z, t)) cost += 1.8;
    if (prev && prev.h === h) cost += .18 * Math.min(3, hyp(x-prev.x, z-prev.z));
    const u = clamp(((x-dx)*rx + (z-dz)*rz) / Math.max(.01, len2), 0, 1);
    const lane = hyp(x-dx-u*rx, z-dz-u*rz);
    if (u > .05 && !h.post) cost += 1.7 * Math.max(0, 2.35-lane);
    for (const q of mates) {
      if (q === p) continue;
      const s = q.space, radius = q === h ? 3.7 : 3.15;
      let d = hyp(x-q.pos.x-q.vel.x*.26, z-q.pos.z-q.vel.z*.26);
      if (q !== h && s && s.h === h && s.until > now) d = Math.min(d, hyp(x-s.x, z-s.z));
      cost += 2.2 * Math.max(0, radius-d) ** 2;
    }
    for (const q of opp(p)) cost += .75 * Math.max(0, 1.55-hyp(x-q.pos.x, z-q.pos.z));
    if (cost < best) { best = cost; X = x; Z = z; }
  };
  trySpot(base.x, base.z);
  for (const [u,v] of SUPPORT) trySpot(bx - S.attack[t]*u, v);
  return p.space = { x: X, z: Z, h, until: now + .28 + .02*p.idx, run: base.run };
}
const SUPPORT = [[8,0],[7.2,3.2],[7.2,-3.2],[5.1,5.9],[5.1,-5.9],[1.2,7.05],[1.2,-7.05],[2.1,3.6],[2.1,-3.6],[4.8,2.9],[4.8,-2.9]];

// 同時看切入方向、邊線和下一步的防守位置。橫移過頭就反切，封死兩側時拉開再投。
function driveGap(p, B) {
  let best = -Infinity, dir;
  for (const side of [-1, 1]) {
    const x = B.x*.8 - B.z*.6*side, z = B.z*.8 + B.x*.6*side;
    const X = p.pos.x + x*2, Z = p.pos.z + z*2;
    let gap = Math.min(2.5, HX-Math.abs(X), HZ-Math.abs(Z));
    for (const q of players) {
      if (q === p || !solid(q)) continue;
      const dx = q.pos.x + q.vel.x*.2 - p.pos.x, dz = q.pos.z + q.vel.z*.2 - p.pos.z;
      const u = clamp(dx*x + dz*z, .6, 2.35);
      gap = Math.min(gap, hyp(dx-u*x, dz-u*z));
    }
    if (gap > best) { best = gap; dir = { x, z, gap }; }
  }
  return dir;
}
function dribbleRead(p, nd, cd, d) {
  const B = toRim(p), dir = driveGap(p, B), advance = p.vel.x*B.x + p.vel.z*B.z;
  const closing = -(nd.vel.x*B.x + nd.vel.z*B.z);
  let kind;
  if (dir.gap < .55 && d > 3.8 && d < 7.3) kind = 'stepback';
  else if (nd.action === 'steal' || cd < 1 && advance > 1.8) kind = 'behind';
  else if (cd < 1.35 && d < 5.3 && advance > .7 && dir.gap > .65) kind = 'spin';
  else if (closing > 1.8) kind = 'cross';
  else if (cd > 1.42 && advance > 1.5) kind = 'hesi';
  else kind = p.lastMove === 'xover' ? 'dbl' : 'xover';
  doMove(p, kind, null, dir);
  if (kind !== 'stepback') p.plan = { k: 'drive', t: 1.3, sp: true };
}
