// ================= 選球隊 =================
// 主畫面點隊名就能換隊。每一隊是一面掛在球館橫樑上的隊旗；選到的會晃兩下。換隊時只下載新球員，舊的從顯示卡記憶體清掉
const CLUBSW = { busy: false, side: 0, want: null };
function dropPlayer(p, keep) {
  const A = p.A; if (!A) return; const b = A.body, c = b.c; scene.remove(b.group); b.mat.dispose(); p.numTex?.dispose(); b.sk.boneTexture.dispose(); if (p.hair) { p.hair.mat.dispose(); for (const g of [p.hair.gH, p.hair.gL, p.hair.gF]) g.dispose(); } p.A = p.hair = p.face = null;
  if (keep) return; for (const k of ['geo0', 'geo1', 'geo2', 'geo3', 'geoFocus']) c[k]?.dispose(); for (const k of ['base', 'nrm', 'msk']) c[k]?.dispose(); if (CH[p.model] === c) delete CH[p.model];
}
// 連線：客人要先把房主選的兩隊載好才開始（不改自己存的球隊）
async function clubsReady(want) { if (!want) return; for (let k = 0; k < 400 && (!READY || !ALLIN || CLUBSW.busy); k++) await new Promise(r => setTimeout(r, 100)); if (S.clubs.join() !== want.join()) await useClubs(want[0], want[1], false); for (let k = 0; k < 400 && !ALLIN; k++) await new Promise(r => setTimeout(r, 100)); }
async function useClubs(a, b, save = true) {   // 把場上兩邊換成這兩隊；先發到齊就能看，板凳在背後載
  if (CLUBSW.busy || S.clubs[0] === a && S.clubs[1] === b) return; CLUBSW.busy = true; ALLIN = false; const el = $('wait'), msg = el.querySelector('span'), old = [...roster[0], ...roster[1]], was = S.clubs.slice(); el.classList.add('show'); msg.textContent = `${CLUBS[was.includes(a) ? b : a].name}隊進場中…`;
  try {
    const keep = new Set([a, b].flatMap(c => ROSTER[c].map(x => x[0]))); for (const p of old) dropPlayer(p, keep.has(p.model)); ctrl = null; ball.holder = null; S.clubs = [a, b]; changeCoaches(); [a, b].forEach((c, t) => fillRoster(t, c)); rebuildLists(); setCourtPeople();
    if (VO.any || VO.busy) voLoad(...clubVo()); if (S.series) { S.series = null; store.set('series', null); } S.colors = [CLUBS[a].color, CLUBS[b].color]; if (save) { store.set('colors', S.colors); if (!params.has('clubs')) store.set('clubs', S.clubs); }
    const all = [...roster[0], ...roster[1]], join = async p => { if (!CH[p.model]) await getMan(p.model); else if (HAIRDO[p.uid]) await getHair(HAIRDO[p.uid].style); if (TATTOO[p.uid]) await getTat(p.uid); attach(p); if (!p.onCourt) p.chair = -1; }; await Promise.all(all.filter(p => p.onCourt).map(join)); applyTeamColors(); titleScene(); renderColorOpts(); renderClubs(); el.classList.remove('show');
    for (const p of all.filter(p => !p.onCourt)) { await join(p); if (!params.has('fast')) await new Promise(r => setTimeout(r, 20)); } applyTeamColors();
  } catch (e) { console.error(e); location.reload(); } finally { msg.textContent = '球員進場中…'; el.classList.remove('show'); CLUBSW.busy = false; ALLIN = true; }
}
const pickClub = (t, c) => { const o = S.clubs[1 - t]; if (o === c) return useClubs(...(t ? [S.clubs[1], c] : [c, S.clubs[0]])); return useClubs(...(t ? [o, c] : [c, o])); };   // 選到對手那一隊＝兩邊對調
const clubGauge = (c, k) => { const m = ROSTER[c].slice(0, 5).map((r, i) => (ATTR[i][k] || 1) * (ARCH[r[4]].m[k] || 1)); return m.reduce((a, b) => a + b, 0) / 5; };
const GAUGE = [['外線', c => .55 * clubGauge(c, 'three') + .45 * CLUBS[c].style.three], ['速度', c => .5 * clubGauge(c, 'spd') + .5 / CLUBS[c].style.tempo], ['傳導', c => .4 * clubGauge(c, 'handle') + .6 * CLUBS[c].style.move], ['防守', c => .6 * clubGauge(c, 'def') + .4 * CLUBS[c].style.rim], ['籃板', c => .6 * clubGauge(c, 'reb') + .4 * CLUBS[c].style.glass]];
let GMAX = null;
function renderClubs() {
  GMAX ||= GAUGE.map(([, f]) => { const v = CLUBS.map((_, i) => f(i)); return [Math.min(...v), Math.max(...v)]; }); for (let t = 0; t < 2; t++) { const c = CLUBS[S.clubs[t]], b = $('club' + t); b.innerHTML = `<i style="background:${PALETTE[S.colors[t]].ui}"></i>${c.name}`; }
  const t = CLUBSW.side, cur = CLUBSW.want ?? S.clubs[t]; $('clubHd').textContent = t ? '對手是誰？' : '今天帶哪一隊？';
  $('clubRow').innerHTML = CLUBS.map((c, i) => c.soon ? '' : `<button class="flag${i === cur ? ' on' : ''}" data-c="${i}" style="--f:${PALETTE[c.color].ui};--g:${PALETTE[c.color].trim}"><b>${c.name}</b><small>${c.city}</small><em>${c.feat}</em>${S.clubs[1 - t] === i ? `<u>${t ? '我方' : '對手'}</u>` : ''}</button>`).join('');
  const c = CLUBS[cur]; $('clubInfo').innerHTML = `<div class="cg">${GAUGE.map(([n, f], k) => { const v = GMAX[k][1] > GMAX[k][0] ? (f(cur) - GMAX[k][0]) / (GMAX[k][1] - GMAX[k][0]) : .5, d = Math.round(3 + v * 6); return `<p><span>${n}</span>${'<s></s>'.repeat(d)}${'<s class="o"></s>'.repeat(9 - d)}</p>`; }).join('')}</div><div class="cm"><h3>${c.feat}</h3><p>${c.note}</p><ol>${ROSTER[cur].slice(0, 5).map(r => `<li><b>${r[3]}</b>${r[1]}<span>${ARCH[r[4]].name}</span></li>`).join('')}</ol></div>`;
}
function openClubs(t) { if (!READY || LINK.guest) return; CLUBSW.side = t; CLUBSW.want = null; renderClubs(); $('clubp').classList.add('show'); }
for (const t of [0, 1]) $('club' + t).addEventListener('click', () => openClubs(t));
$('clubRow').addEventListener('click', e => { const b = e.target.closest('.flag'); if (!b) return; CLUBSW.want = +b.dataset.c; renderClubs(); });
$('clubGo').addEventListener('click', () => { const w = CLUBSW.want, t = CLUBSW.side; $('clubp').classList.remove('show'); CLUBSW.want = null; if (w != null && w !== S.clubs[t]) whenIn(() => pickClub(t, w)); });
$('clubNo').addEventListener('click', () => { CLUBSW.want = null; $('clubp').classList.remove('show'); });
renderClubs();
