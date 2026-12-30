
// ================= 違例 =================
const resetKeyT = () => { for (const p of players) { p.keyT = 0; p.dkeyT = 0; } };
// NBA Rule 4 VI. A dribble crosses with the ball AND both shoes.
// Use the skinned feet near midcourt. Away from it the sign is unambiguous.
function frontControl(h,s){
  const x=h.pos.x*s;
  if(x<=0 || x>1.25)return x>0;
  if(h.drib && ball.pos.x*s<=0)return false;
  const P=h.A.body.P;
  for(const k of inboundFeet){
    const i=3*k;
    const heel=k===BN.LFoot || k===BN.RFoot;
    if(P[i]*s<=0 && (h.drib || P[i+1]<(heel ? .118 : .070)*h.scale))return false;
  }
  return true;
}
function checkViolations(dt) {
  if (S.phase !== 'live' || S.poss < 0) { resetKeyT(); return; }
  const t = S.poss, s = S.attack[t];
  const h = ball.holder;
  const control = ball.state === 'held' || ball.state === 'pass';
  if (S.keyPoss !== t) { S.keyPoss = t; resetKeyT(); }
  if (h && h !== S.keyHolder) { S.keyHolder = h; if (h.team === t && inKey(h.pos.x, h.pos.z, s)) h.recvInKey = true; }
  if (!control) { resetKeyT(); return; }
  if (h && h.team === t) {
    if(!S.fc && frontControl(h,s))S.fc=true;
    else if(S.fc && !airborne(h) && h.pos.x*s<-.3){violation('回場違例',true);return}
  }else if(!S.fc && ball.state==='pass' && !ball.pass?.deflected && ball.pos.x*s+BALL_R>0){
    // The leading edge of an unheld pass can break the plane before
    // anyone catches it. The eight-second count stops on that frame.
    S.fc=true;ball.pass.crossed=true;
  }
  if(!S.fc){
    S.bcT+=dt;
    if(S.bcT>8){violation('8 秒違例',true);return}
  }
  if (!S.fc) { resetKeyT(); return; }
  for (const p of teams[t]) {
    if (inKey(p.pos.x, p.pos.z, s) && !(p === h && p.action)) {
      p.keyT += dt;
      if (p.keyT > 3) {
        // 裁判的寬容（照 NBA 實際吹法）：
        // 1. 沒拿球、正在往禁區外走（沒有得利）→ 先不吹（最多再給 1.5 秒走出去）
        // 2. 在禁區接到球、正在運球攻擊籃框或背打 → 不吹（出手前都算進攻動作）
        const bx = s * (HX - 2.9), awayV = p.pos.x * s > FT_X ? ((p.pos.x - bx) * p.vel.x + p.pos.z * p.vel.z) / Math.max(0.3, hyp(p.pos.x - bx, p.pos.z)) : 0;
        const leaving = p !== h && p.keyT < 4.5 && (awayV > 0.8 || (!isUser(p) && hyp(p.vel.x, p.vel.z) > 0.5)); // 正被人擋住、繞路走出去也算
        const attacking = p === h && (p.post || p.mv || p.moveOn > 0 || p.queue || (hyp(p.vel.x, p.vel.z) > 0.8 && distB(p) < p.prevDistB) || p.keyT < 3.0 + (p.recvInKey ? 1.5 : 0));
        if (!leaving && !attacking) { S.v3 = (S.v3 || 0) + 1; violation(`3 秒違例 ${tag(p)}`); return; }
      }
      if (p === h) p.prevDistB = distB(p);
    } else { p.keyT = 0; p.recvInKey = false; }
  }
  // 5 秒背身運球：罰球線延伸線以下，背對或側對籃框運球超過 5 秒
  if (h && h.team === t && h.drib && !h.action && !airborne(h)) {
    const bx = basketX(t), toB = Math.atan2(bx - h.pos.x, -h.pos.z), off = Math.abs(Math.atan2(Math.sin(h.facing - toB), Math.cos(h.facing - toB)));
    if (h.backC !== h.catchT) { h.backC = h.catchT; h.backT = 0; }   // 每次接到球重新算；原本上一次背打累積的秒數會留著，下一次才頂兩三秒就被吹
    if (h.pos.x * s > FT_X && (h.post || off > 1.2)) { h.backT = (h.backT || 0) + dt; if (h.backT > 5 + 1e-8) { h.backT = 0; violation(`5 秒背身運球違例 ${tag(h)}`); return; } } else h.backT = 0;
  }
  for (const p of teams[1 - t]) {
    let guarding = false; for (const q of teams[t]) if (hyp(q.pos.x - p.pos.x, q.pos.z - p.pos.z) < 1.7) { guarding = true; break; }
    // 防有球的人不必貼到一臂之內（NBA 規則 10 第 7 節 e）：上來補防持球人的（他切進來、或起步上籃）到他 3.2 公尺內就不算；
    // 他還在更外面、正往裡面切時，籃下等他的人先停錶（d(5)：馬上就要變合法），不然人會在他切進來的那一刻被趕出禁區
    let wait = false; if (!guarding && h && h.team === t && helpingNow(p)) { if (hyp(h.pos.x - p.pos.x, h.pos.z - p.pos.z) < 3.2) guarding = true; else wait = true; }
    if (inKey(p.pos.x, p.pos.z, s) && !guarding) {
      if (!wait) p.dkeyT += dt;
      if (p.dkeyT > 3 && !(p.dkeyT < 4.2 && !isUser(p) && (Math.abs(p.vel.z) > 0.6 && p.vel.z * p.pos.z > 0 || p.vel.x * s < -0.8 || (p.d3o && hyp(p.vel.x, p.vel.z) > 0.5)))) { // 已經在往外走就先不吹（正被人擋住、繞路走出去也算，跟進攻三秒同一個標準）
        S.d3 = (S.d3 || 0) + 1; sfx.whistle(); cast(['fd3'], { pri: 5, ttl: 1.5 });
        // Technical free throw, offensive possession and at least 14.
        // No personal foul is charged for defensive three seconds.
        p.dkeyT=0;
        S.shotClock=Math.max(14,S.shotClock);
        const shooter = teams[t].slice().sort((a, b) => b.ft - a.ft)[0];
        deadBall({ ft: true, shooter, n: 1, keep: true }, 1.3);
        S.keepAfterFT={team:t,x:s*FT_X,z:((h||ball).pos.z<0?-1:1)*(HZ+.45)};
        return;
      }
    } else p.dkeyT = 0;
  }
}
