
// ================= 數據表、熱區圖 =================
let boxTab = 0;
function renderBox() {
  const st = S.stats; const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
  const r = (lbl, f) => `<tr><td>${f(0)}</td><th>${lbl}</th><td>${f(1)}</td></tr>`;
  const team = `<table class="tm"><tr><td class="t0">${TEAM_INFO[0].name}</td><th></th><td class="t1">${TEAM_INFO[1].name}</td></tr>` +
    r('投籃', t => `${st[t].fgm}/${st[t].fga} ${pct(st[t].fgm, st[t].fga)}`) + r('三分', t => `${st[t].tpm}/${st[t].tpa}`) + r('罰球', t => `${st[t].ftm}/${st[t].fta}`) +
    r('籃板', t => st[t].reb) + r('抄截', t => st[t].stl) + r('火鍋', t => st[t].blk) + r('失誤', t => st[t].tov) + r('犯規', t => st[t].pf) + '</table>';
  const ps = boxTab > 1 ? '' : roster[boxTab].map(p => `<tr><td>#${p.num}</td><td class="nm">${p.name}</td><td>${POS_NAMES[p.role]}</td><td>${Math.round(p.st.sec / 60 * 12 * 60 / S.qlen)}</td><td><b>${p.st.pts}</b></td><td>${p.st.reb}</td><td>${p.st.ast}</td><td>${p.st.stl}</td><td>${p.st.blk}</td><td>${p.st.fgm}/${p.st.fga}</td><td>${p.st.tpm}/${p.st.tpa}</td><td>${p.st.ftm}/${p.st.fta}</td><td>${p.st.pf}</td></tr>`).join('');
  const tabs = `<div class="tabs"><button data-t="2" class="${boxTab === 2 ? 'on' : ''}">全隊</button><button data-t="0" class="${boxTab === 0 ? 'on' : ''}">${TEAM_INFO[0].name}</button><button data-t="1" class="${boxTab === 1 ? 'on' : ''}">${TEAM_INFO[1].name}</button><button data-t="3" class="${boxTab === 3 ? 'on' : ''}">投籃熱區</button></div>`;
  if (boxTab === 3) { renderHeat(tabs); return; }
  $('brkStats').innerHTML = tabs +
    (boxTab === 2 ? team : `<div class="scrollable box"><table class="ps"><tr><th>背號</th><th>球員</th><th>位置</th><th>上場</th><th>得分</th><th>籃板</th><th>助攻</th><th>抄截</th><th>火鍋</th><th>投籃</th><th>三分</th><th>罰球</th><th>犯規</th></tr>${ps}</table></div><div class="note">上場時間換算成 12 分鐘一節</div>`);
}
$('brkStats').addEventListener('click', e => {
  const b = e.target.closest('button[data-t]'); if (b) { boxTab = +b.dataset.t; renderBox(); return; }
  const h = e.target.closest('button[data-ht]'); if (h) { heatSel.team = +h.dataset.ht; heatSel.num = null; renderBox(); return; }
  const n = e.target.closest('button[data-hn]'); if (n) { heatSel.num = n.dataset.hn === '' ? null : +n.dataset.hn; renderBox(); }
});
// ---- 投籃熱區圖：半場、三個區域依命中率上色，進球實心點、沒進叉叉 ----
const heatSel = { team: 0, num: null };
function heatZone(r) { if (r.three) return 2; return (Math.abs(r.v) < KEY_HALF && r.dep < 5.79) ? 0 : 1; }
function renderHeat(tabs) {
  const all = (S.shots || []).filter(r => r.team === heatSel.team);
  const list = heatSel.num == null ? all : all.filter(r => r.num === heatSel.num);
  const nums = [...new Set(all.map(r => r.num))].sort((a, b) => a - b);
  const z = [0, 1, 2].map(i => { const a = list.filter(r => heatZone(r) === i); return [a.filter(r => r.made).length, a.length]; });
  const pct = ([m, a]) => a ? Math.round(m / a * 100) + '%' : '-';
  const chips = `<div class="tabs hchips"><button data-ht="0" class="${heatSel.team === 0 ? 'on' : ''}">${TEAM_INFO[0].name}</button><button data-ht="1" class="${heatSel.team === 1 ? 'on' : ''}">${TEAM_INFO[1].name}</button><span class="sep"></span><button data-hn="" class="${heatSel.num == null ? 'on' : ''}">全隊</button>${nums.map(n => `<button data-hn="${n}" class="${heatSel.num === n ? 'on' : ''}">#${n}</button>`).join('')}</div>`;
  $('brkStats').innerHTML = tabs + chips + `<div class="heat"><canvas id="heatC" width="400" height="300"></canvas><table class="tm hz"><tr><th>禁區</th><td>${z[0][0]}/${z[0][1]}</td><td>${pct(z[0])}</td></tr><tr><th>中距離</th><td>${z[1][0]}/${z[1][1]}</td><td>${pct(z[1])}</td></tr><tr><th>三分</th><td>${z[2][0]}/${z[2][1]}</td><td>${pct(z[2])}</td></tr></table></div><div class="note">紅色＝手感熱（命中率高）、藍色＝手感冷；● 進球　✕ 沒進</div>`;
  const c = $('heatC'), g = c.getContext('2d');
  const W = c.width, H = c.height, k = Math.min(W / (2 * HZ), H / HX);
  const X = v => W / 2 + v * k, Y = dep => dep * k; // 底線在上方
  const bD = HX - BASKET_X;
  const heatCol = ([m, a]) => { if (!a) return 'rgba(255,255,255,0.05)'; const f = m / a; return f >= 0.5 ? 'rgba(230,70,40,0.55)' : f >= 0.4 ? 'rgba(240,170,40,0.45)' : f >= 0.3 ? 'rgba(150,150,160,0.35)' : 'rgba(50,110,230,0.5)'; };
  g.fillStyle = '#2a2018'; g.fillRect(0, 0, W, H);
  const arcPath = () => { const a0 = Math.acos(THREE_SIDE / THREE_R); g.beginPath(); g.moveTo(X(-THREE_SIDE), 0); g.lineTo(X(-THREE_SIDE), Y(bD + Math.sin(a0) * THREE_R)); g.arc(X(0), Y(bD), THREE_R * k, Math.PI - a0, a0, true); g.lineTo(X(THREE_SIDE), 0); g.closePath(); };
  g.fillStyle = heatCol(z[2]); g.fillRect(0, 0, W, Y(HX));
  arcPath(); g.fillStyle = '#2a2018'; g.fill(); g.fillStyle = heatCol(z[1]); g.fill();
  g.fillStyle = '#2a2018'; g.fillRect(X(-KEY_HALF), 0, KEY_HALF * 2 * k, 5.79 * k); g.fillStyle = heatCol(z[0]); g.fillRect(X(-KEY_HALF), 0, KEY_HALF * 2 * k, 5.79 * k);
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.5;
  g.strokeRect(1, 1, W - 2, Y(HX) - 2); arcPath(); g.stroke();
  g.strokeRect(X(-KEY_HALF), 0, KEY_HALF * 2 * k, 5.79 * k);
  g.beginPath(); g.arc(X(0), Y(5.79), CIRCLE_R * k, 0, Math.PI); g.stroke();
  g.beginPath(); g.arc(X(0), Y(bD), RA_R * k, 0, Math.PI); g.stroke();
  g.beginPath(); g.arc(X(0), Y(HX), CIRCLE_R * k, Math.PI, 0); g.stroke();
  g.strokeStyle = '#ff7a1a'; g.lineWidth = 2; g.beginPath(); g.arc(X(0), Y(bD), RIM_R * k, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(X(-0.915), Y(HX - BOARD_X)); g.lineTo(X(0.915), Y(HX - BOARD_X)); g.stroke();
  for (const r of list) {
    // 起跳後身體會飄，點畫在三分線附近時依實際判定推到線的正確那一側
    let v = r.v, dp = r.dep; const rd = hyp(v, dp - bD), corner = Math.abs(v) >= THREE_SIDE - 0.05 && dp < bD + 2.6;
    if (r.three && !corner && rd < THREE_R + 0.18) { const k2 = (THREE_R + 0.18) / (rd || 1); v *= k2; dp = bD + (dp - bD) * k2; }
    if (!r.three && rd > THREE_R - 0.18) { const k2 = (THREE_R - 0.18) / rd; v *= k2; dp = bD + (dp - bD) * k2; }
    if (!r.three && Math.abs(v) > THREE_SIDE - 0.18) v = Math.sign(v) * (THREE_SIDE - 0.18);
    const x = X(clamp(v, -HZ + 0.2, HZ - 0.2)), y = Y(clamp(dp, 0.2, HX - 0.2));
    if (r.made) { g.fillStyle = '#ffd23a'; g.strokeStyle = '#3a2400'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill(); g.stroke(); }
    else { g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x - 3.5, y - 3.5); g.lineTo(x + 3.5, y + 3.5); g.moveTo(x + 3.5, y - 3.5); g.lineTo(x - 3.5, y + 3.5); g.stroke(); }
  }
}
function continueBreak() {
  $('brk').classList.remove('show');
  if (S.practiceDone) { S.practiceDone = false; startPractice(false); return; }
  if (S.boxFromPause) { S.boxFromPause = false; togglePause(); return; }
  if (S.phase === 'over' && S.mode === 'three') { startThree(); return; }
  if (S.phase === 'over' && S.mode === 'dunk') { startDunk(); return; }
  if (S.phase === 'over') { newGame(); return; }
  if (S.quarter === 2) S.attack = [-S.attack[0], -S.attack[1]];
  S.quarter++;
  startQuarter();
}
$('brkBtn').addEventListener('click', () => LINK.guest ? linkSend({ k: 'cont' }) : continueBreak());
