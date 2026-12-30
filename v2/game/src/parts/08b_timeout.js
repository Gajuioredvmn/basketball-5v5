// ================= 暫停畫面 =================
// 整個畫面留給中場的啦啦隊，不蓋面板。換人直接在左下角：場上五個人的小背號，點一個、上面跳出板凳，再點一個就換好，暫停結束時上場。
// 開頭先看大螢幕和教練圍圈（lead 秒，點一下跳過），接著一直跳到按「回到比賽」。
const TOS = { lead: 3.6, sel: null };
function selectSpot(advance){
  TOS.advance=advance;
  $('toFront').setAttribute('aria-pressed',String(advance));
  $('toOriginal').setAttribute('aria-pressed',String(!advance));
}
function timeoutUI(on) {
  TOS.sel = null; document.body.classList.toggle('tshow', on); const show = on && !AUTO && !LINK.guest; $('tos').classList.toggle('show', show);
  $('toSpot').hidden=!(show && S.toTeam===0 && S.toAdvance);
  if(on)selectSpot(true);
  if (show) { $('toLeft').textContent = `${S.toMandatory?'官方暫停':TEAM_INFO[S.toTeam].name+'暫停'}${S.toTeam ? '' : `　剩 ${S.timeouts[0]} 次`}`; renderTos(); }
}
function renderTos() {
  const at = p => roster[0].indexOf(p), chip = (p, o) => { const pct = Math.round(p.sta * 100), out = p.st.pf >= 6; return `<button class="tc${o.sel ? ' sel' : ''}${o.q ? ' q' : ''}${out ? ' out' : ''}" data-${o.slot != null ? 'slot' : 'in'}="${o.slot ?? at(p)}"${out && o.slot == null ? ' disabled' : ''}><b>${p.num}</b><em>${p.st.pf >= 4 ? p.st.pf + '犯' : POS_NAMES[p.role]}</em><span>${p.name}</span><i style="width:${pct}%;background:${pct > 60 ? '#5dd36b' : pct > 40 ? '#f2c14e' : '#ff5a4a'}"></i></button>`; };
  const plan = o => { const q = S.subQueue.find(x => x[0] === o); return q ? q[1] : o; };
  $('toFive').innerHTML = teams[0].map((o, i) => chip(plan(o), { slot: i, sel: TOS.sel === o, q: plan(o) !== o })).join('') + `<button id="toAuto">自動換人<b>${S.autoSub ? '開' : '關'}</b></button>`;
  // 板凳：已經要上場的不列；這個位置原本換過人，就把原來那位放第一個，可以換回來
  const o = TOS.sel, back = o && plan(o) !== o ? [o] : [], L = o ? [...back, ...roster[0].filter(p => !p.onCourt && !S.subQueue.some(x => x[1] === p)).sort((a, b) => (b.role === o.role) - (a.role === o.role))] : [];
  $('toBench').innerHTML = L.map(p => chip(p, {})).join(''); $('toBench').classList.toggle('show', L.length > 0);
}
$('tos').addEventListener('click', e => {
  if (S.phase !== 'timeout') return; const b = e.target.closest('button'); if (!b) return;
  if(b.id==='toFront' || b.id==='toOriginal')return selectSpot(b.id==='toFront');
  if (b.id === 'toGo') return endTimeout(); if (b.id === 'toAuto') S.autoSub = !S.autoSub;
  else if (b.dataset.slot) { const o = teams[0][+b.dataset.slot]; TOS.sel = TOS.sel === o ? null : o; }
  else if (b.dataset.in && TOS.sel) { const p = roster[0][+b.dataset.in]; S.subQueue = S.subQueue.filter(x => x[0] !== TOS.sel && x[1] !== p); if (p !== TOS.sel) S.subQueue.push([TOS.sel, p]); TOS.sel = null; buzz(12); }
  renderTos();
});
// 啦啦隊的鏡頭：正面全景 → 貼地從左滑到右 → 斜側面 → 跟著一位的半身 → 高處俯看，每個停幾秒就切
const DCAM = [
  { t: 6, f: u => [[0, 2.9 + .5 * u, 11.6 - 1.0 * u], [0, .82, 0], 9.8 - .5 * u] },
  { t: 5, f: u => [[-4.4 + 8.8 * u, .75, 6.6], [-2.0 + 4.0 * u, 1.0, 0], 6.2] },
  { t: 4.5, f: u => [[6.6 - .8 * u, 1.7, 5.6 - .4 * u], [.2, 1.1, -.1], 6.0] },
  { t: 5, who: 1, f: u => [[1.0 - .7 * u, 1.45, 3.7 - .3 * u], [0, 1.15, 0], 2.9] },
  { t: 5, f: u => [[-2.4 + 2.4 * u, 6.2, 8.4], [0, .15, 0], 11] },
  { t: 4.5, f: u => [[-6.4 + .8 * u, 1.3, 4.6], [-.2, 1.15, 0], 5.6] },
];
function danceCam(t) {
  const k3 = 1 - Math.exp(-realDt * 3), sum = DCAM.reduce((a, c) => a + c.t, 0); let r = t % sum, k = 0; while (r > DCAM[k].t) r -= DCAM[k++].t; const c = DCAM[k], [p, l, w] = c.f(r / c.t); let ox = 0, oz = 0;
  if (c.who) { const L = dancers.filter(d => d.A && !d.hidden), d = L[(Math.floor(t / sum) * 2 + 1) % Math.max(1, L.length)]; if (d) { const P = d.A.body.P; if (danceCam.k !== k) danceCam.o = [P[0], P[2]]; danceCam.o[0] = lerp(danceCam.o[0], P[0], k3); danceCam.o[1] = lerp(danceCam.o[1], P[2], k3); [ox, oz] = danceCam.o; } }
  danceCam.k = k; camera.position.set(p[0] + ox, p[1], p[2] + oz); camLook.set(l[0] + ox, l[1], l[2] + oz); camera.lookAt(camLook); setFov(w, camera.position.distanceTo(camLook), c.who ? 1.9 : 2.6);
}
