"""玩家帶球走到三分線外停下來不動：隊友和防守者不該擠成一團，身體不該疊在一起。

crowd.py [次數=6] [種子=1] [停幾秒=7]   環境變數 ROOT（要測的版本）、OUT=資料夾（存每次的軌跡與俯視圖）、SHOT=1（另存實際畫面）、SPOT=0～3（只測一個停球位置；不給就四個輪流）
每次：打到玩家這一隊在前場拿球 → 用搖桿走到側翼三分線外 → 放開搖桿 → 記錄接下來幾秒十個人的位置。
"""
import asyncio
import json
import os
import sys

from play import G

# 停球的位置（離籃框幾公尺、離中線幾公尺）：側翼、弧頂偏一邊、側翼外面一點、底角上面
SPOTS = [(6.0, 4.6), (7.9, 1.2), (7.4, 3.2), (3.6, 6.4)]

SETUP = r"""([seed]) => {
  const g = __g; let s = seed * 7919;
  Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  window.__cw = { n: 0 };
}"""

# 走到定點（最多等 limit 秒的比賽時間），回傳是否到位
REACH = r"""([u, v, limit]) => {
  const g = __g, S = g.S, I = g.inp;
  for (let i = 0; i < limit * 60; i++) {
    if (S.phase === 'intro') S.introT = 99;
    if (S.phase === 'break') { const b = document.getElementById('brkBtn'); b && b.click(); }
    if (S.phase === 'timeout') { S.showT = 0; const b = document.getElementById('subGo'); b && b.click(); }
    if (S.phase === 'over') g.newGame();
    const c = g.ctrl, h = g.ball.holder; I.x = I.z = I.mag = 0; I.sprintHeld = false;
    if (S.phase === 'live' && h && h === c && c.team === 0 && !c.action) {
      const a = S.attack[0], tx = a * 12.725 - a * u, tz = v, dx = tx - c.pos.x, dz = tz - c.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.45 && S.fc) { g.tick(1); return { ok: true, clock: S.shotClock, t: S.gameT }; }
      I.x = dx / d; I.z = dz / d; I.mag = d > 1.5 ? 1 : 0.6;
    }
    g.tick(1);
  }
  return { ok: false, ph: S.phase };
}"""

# 放開搖桿，記錄 secs 秒（每 0.1 秒一筆）；球離手、換人拿球或死球就停
HOLD = r"""([secs]) => {
  const g = __g, S = g.S, I = g.inp, c = g.ctrl, rows = [], num = p => p ? p.num + p.team * 100 : null; let why = 'time';
  const sc0 = S.shotClock;
  for (let i = 0; i < secs * 60; i++) {
    I.x = I.z = I.mag = 0; I.sprintHeld = false; g.tick(1);
    if (S.phase !== 'live') { why = 'phase:' + S.phase; break; }
    if (g.ball.holder !== c) { why = g.ball.holder ? 'holder:' + num(g.ball.holder) : 'ball:' + g.ball.state; break; }
    if (i % 6) continue;
    const sc = S.screen[0], of = S.off && S.off[0], hr = S.helpRot && S.helpRot[1];
    rows.push({ t: +(i / 60).toFixed(2), sc: +S.shotClock.toFixed(1), b: [+g.ball.pos.x.toFixed(2), +g.ball.pos.y.toFixed(2), +g.ball.pos.z.toFixed(2)],
      scr: sc ? [num(sc.screener), sc.stage] : null, off: of ? [num(of.run), num(of.big), of.stage] : null, rot: hr && hr.rot ? num(hr.rot) : null,
      cd: +S.screenCD[0].toFixed(1), h: (() => { const an = c.A.an, G = an.goal; return [+c.vel.x.toFixed(2), +c.vel.z.toFixed(2), +G.vx.toFixed(2), +G.vz.toFixed(2), Object.keys(c.A.sets).find(k => c.A.sets[k] === an.set) || '', +(c.moveOn || 0).toFixed(2), !!c.post, !!c.drib, g.ctrl === c, +(an.pushT || 0).toFixed(2), c.action || '', !!c.pre, !!c.appr, !!c.mv, +(c.shoveT || 0).toFixed(2)]; })(),
      p: g.players.map(p => { const G = p.A.an.goal; return [num(p), +p.pos.x.toFixed(2), +p.pos.z.toFixed(2), p.idx, p.action || (p.cutting > 0 ? 'cut' : p.vcutT > 0 ? 'vcut' : p.relocT > 0 ? 'reloc' : p.closeT > 0 ? 'close' : ''), +p.facing.toFixed(2),
        (t => t ? [+t.x.toFixed(2), +t.z.toFixed(2)] : null)(window.CWDBG && p !== c && g.aiTarget ? g.aiTarget(p, null) : G.tx == null ? null : { x: G.tx, z: G.tz }), (p.screening ? 'S' : '') + (p.guard ? 'g' : '') + (p.slowT > 0 ? 'w' : '') + (p.keyT > 1.3 ? 'k' : '')]; }) });
  }
  return { why, held: sc0 - S.shotClock, me: num(c), attack: S.attack[0], rows };
}"""


KEYS = ('tight', 'near', 'mate', 'crowd', 'lap')


def measure(run, t0=0):
    """一次試驗的統計（只看 t0 秒之後）。tight＝有第二個防守者貼到 1.6 公尺內（看起來就是包夾）；near＝兩公尺出頭有第二個防守者；
    mate＝有沒在掩護的隊友站在 2 公尺內；crowd＝身邊 2.5 公尺內有四個人以上；lap＝有兩個人的身體中心不到 0.42 公尺。"""
    rows, me = [r for r in run['rows'] if r['t'] >= t0], run['me']
    out = dict(n=len(rows), tight=0, near=0, mate=0, crowd=0, lap=0, lapmin=9.0, worst=0)
    for r in rows:
        P = {p[0]: p for p in r['p']}
        hx, hz = P[me][1], P[me][2]
        dist = lambda p: ((p[1]-hx)**2 + (p[2]-hz)**2) ** .5
        scr = r['scr'][0] if r['scr'] and r['scr'][1] in ('set', 'hold') else None
        near = sum(1 for p in r['p'] if p[0] != me and dist(p) < 2.5)
        pair = min(((a[1]-b[1])**2 + (a[2]-b[2])**2) ** .5 for i, a in enumerate(r['p']) for b in r['p'][i+1:])
        out['tight'] += sum(1 for p in r['p'] if p[0] >= 100 and dist(p) < 1.6) >= 2
        out['near'] += sum(1 for p in r['p'] if p[0] >= 100 and dist(p) < 2.2) >= 2
        out['mate'] += any(p[0] < 100 and p[0] not in (me, scr) and dist(p) < 2.0 for p in r['p'])
        out['crowd'] += near >= 4
        out['lap'] += pair < .42
        out['lapmin'] = min(out['lapmin'], pair)
        out['worst'] = max(out['worst'], near)
    return out


def add(tot, m):
    for key in ('n',) + KEYS:
        tot[key] += m[key]
    tot['lapmin'] = min(tot['lapmin'], m['lapmin'])
    tot['worst'] = max(tot['worst'], m['worst'])


def line(m, digits=0):
    pc = lambda key: round(100*m[key]/max(1, m['n']), digits) if digits else round(100*m[key]/max(1, m['n']))
    return f"貼身包夾 {pc('tight')}%（兩公尺內有第二個防守者 {pc('near')}%）｜隊友站在身邊 {pc('mate')}%｜身邊四人以上 {pc('crowd')}%（最多 {m['worst']} 人）｜身體重疊 {pc('lap')}%（最近 {m['lapmin']:.2f}m）"


def draw(run, path):
    """俯視圖：每 1.5 秒一格。紅＝玩家這隊、藍＝對手、黃圈＝持球的玩家。"""
    from PIL import Image, ImageDraw
    rows = run['rows']
    picks = [rows[min(len(rows)-1, int(t*10))] for t in (0, 1.5, 3, 4.5, 6)] if rows else []
    a = run['attack']
    W, H, k = 330, 330, 22
    im = Image.new('RGB', (W*len(picks), H), (232, 205, 160))
    d = ImageDraw.Draw(im)
    for n, r in enumerate(picks):
        ox = n*W
        to = lambda x, z: (ox + W - 14 - (a*12.725 - x)*a*k, H/2 + z*k)   # 籃框在右邊
        bx, by = to(a*12.725, 0)
        d.ellipse([bx-5, by-5, bx+5, by+5], outline=(200, 60, 30), width=2)
        d.rectangle([to(a*(12.725-5.8+1.2), 0)[0], H/2-2.45*k, bx+12, H/2+2.45*k], outline=(190, 70, 60))
        d.arc([bx-6.75*k, by-6.75*k, bx+6.75*k, by+6.75*k], 90, 270, fill=(255, 255, 255), width=2)
        d.line([ox, 0, ox, H], fill=(120, 100, 80))
        for p in r['p']:
            x, y = to(p[1], p[2])
            col = (215, 45, 45) if p[0] < 100 else (40, 80, 200)
            d.ellipse([x-.28*k, y-.28*k, x+.28*k, y+.28*k], fill=col)
            if p[0] == run['me']:
                d.ellipse([x-.6*k, y-.6*k, x+.6*k, y+.6*k], outline=(250, 200, 0), width=2)
            d.text((x+7, y-6), str(p[0] % 100), fill=(0, 0, 0))
        d.text((ox+6, 4), f"{r['t']}s  24s:{r['sc']}  scr:{r['scr']} off:{r['off']}", fill=(0, 0, 0))
    im.save(path, quality=90)


async def main():
    n, seed, secs = [int(x) for x in (sys.argv[1:4] + ['6', '1', '7'][len(sys.argv)-1:])]
    out = os.environ.get('OUT')
    out and os.makedirs(out, exist_ok=True)
    shot = os.environ.get('SHOT')
    q = 'manual&fast&botinput&pr=' + ('1' if shot else '.3&norender')
    new = lambda: dict(n=0, tight=0, near=0, mate=0, crowd=0, lap=0, lapmin=9.0, worst=0)
    tot, late = new(), new()
    async with G(q=q, size=(1170, 540) if shot else (500, 240)) as game:
        await game.pg.click('#start')
        await game.ev(SETUP, [seed])
        done = 0
        for k in range(n*4):
            if done >= n:
                break
            side = 1 if k % 2 else -1
            u, v = SPOTS[int(os.environ['SPOT'])] if os.environ.get('SPOT') else SPOTS[(k // 2) % len(SPOTS)]
            r = await game.ev(REACH, [u, v*side, 90])
            if not r['ok']:
                continue
            if shot:
                run = {'rows': []}
                for j in range(secs*2):
                    part = await game.ev(HOLD, [.5])
                    run = {**part, 'rows': run['rows'] + [{**x, 't': round(x['t'] + j*.5, 2)} for x in part['rows']]}
                    await game.ev('()=>{__g.render(1/60)}')
                    out and j % 2 == 1 and await game.shot(f'{out}/shot_{done}_{j//2}.jpg')
                    if part['why'] != 'time':
                        break
            else:
                run = await game.ev(HOLD, [secs])
            if len(run['rows']) < 20:   # 不到兩秒就被抄走或出手：不算這次
                continue
            m, m2 = measure(run), measure(run, 2)
            add(tot, m)
            add(late, m2)
            print(f"#{done} {run['why']:<12} 停 {m['n']/10:.1f}s｜" + line(m) + f"｜站定兩秒後：包夾 {round(100*m2['tight']/max(1, m2['n']))}% 隊友 {round(100*m2['mate']/max(1, m2['n']))}% 四人 {round(100*m2['crowd']/max(1, m2['n']))}%")
            if out:
                json.dump(run, open(f'{out}/run_{done}.json', 'w'))
                draw(run, f'{out}/top_{done}.jpg')
            done += 1
        if not tot['n']:
            raise SystemExit('沒有成功的試驗')
        print(f"合計 {done} 次、{tot['n']/10:.0f}s｜" + line(tot, 1))
        print(f"其中站定兩秒之後 {late['n']/10:.0f}s｜" + line(late, 1))
        assert not game.err


if __name__ == '__main__':
    asyncio.run(main())
