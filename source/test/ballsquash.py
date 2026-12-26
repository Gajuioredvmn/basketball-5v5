"""球落地壓扁、用力拍時像子彈射出去：用真正的比賽鏡頭、手機的像素大小量，看得出來才算過。

ballsquash.py [out.jpg]   環境變數 ROOT（要測的版本）、SUB（1＝60 Hz、2＝120 Hz、3＝180 Hz）
另可用 --matrix 只更新模擬、自轉和球的顯示矩陣，省去繪製整座球場的時間。
四種情境：站著運球、crossover、起跑第一拍、灌籃前最後一拍。每種量落地那一拍：
  最扁的那一格垂直剩幾成、看得出壓扁（垂直不到八成七）的時間有多長、放開後最長拉到幾倍、反彈多快、球底有沒有陷進地板。
這是使用者指定的效果：不能調到比賽中看不出來。站著的一拍至少壓 12%；另外三種至少壓 35%、看得出壓扁的時間至少 0.04 秒、拉長至少 1.2 倍；越扁彈得越快。
"""
import asyncio
import os
import sys

from PIL import Image, ImageDraw

from play import G
from lib import img

SUB = int(os.environ.get('SUB', '1'))
SETUP = r"""([sub]) => { const g = __g; g.startPractice(false); g.tick(40); window.BF = { sub };
  document.querySelectorAll('#hud,#sub,.btns,#joy,#meter,#tbtn,.ib,#pad,#msg,#score,#ui,#chud').forEach(e => e.style.visibility = 'hidden'); }"""
# 走一格；i＝第幾個六十分之一秒。畫面就是比賽鏡頭，只裁球附近那一塊
STEP = r"""([kind, film]) => {
  const g = __g, I = g.inp, p = g.ctrl, bl = p.A.bl, F = window.BF, out = []; F.i = (F.i || 0) + 1;
  I.x = I.z = I.mag = 0; I.sprintHeld = false; I.b4Down = false;
  if (F.i > 5 && F.i < 30) { I.x = 1; I.mag = .5; }
  if (kind === 'sprint' && F.i > 110) { I.x = 1; I.mag = 1; I.sprintHeld = true; }
  if (kind === 'xover' && F.i === 120) { I.z = 1; I.mag = 1; I.b4Down = true; }
  if (kind === 'dunk') { if (F.i === 31) g.setPos(p, 12.725 - 7.2, 0, Math.PI / 2); if (F.i > 60) { I.x = 1; I.mag = 1; I.sprintHeld = true; } const d = Math.hypot(12.725 - p.pos.x, p.pos.z); if (!F.pressed && F.i > 60 && d < 5.3) { I.b1Down = true; F.pressed = F.i; } else if (F.pressed && F.i === F.pressed + 2) I.b1Up = true; }
  for (let k = 0; k < F.sub; k++) {
    const up0 = bl.fly && bl.up, dt = 1 / 60 / F.sub;
    if (film === 3) { g.tick(1, dt); g.spinBall(dt); g.drawBall(dt); }
    else if (film === 2) g.tick(1, dt);
    else g.step(1, dt);
    if (k) I.b1Down = I.b1Up = I.b4Down = false; const hit = bl.fly && bl.up && !up0;
    const e = g.ballMesh.matrix.elements, L = (r) => Math.hypot(e[r], e[r + 4], e[r + 8]), sy = L(1), wide = Math.max(L(0), L(2)), v = Math.hypot(bl.vx || 0, bl.vy || 0, bl.vz || 0);
    const fall = Math.max(sy, wide); let shot = null, box = null;
    if (film === 1) { const V = g.ballMesh.position.clone(), c = g.camera; V.set(e[12], e[13], e[14]).project(c); const W = g.renderer.domElement.width, H = g.renderer.domElement.height; box = [(V.x * .5 + .5) * W, (-V.y * .5 + .5) * H]; shot = g.renderer.domElement.toDataURL('image/jpeg', .92); }
    out.push({ hit, sy, wide, long: fall, low: e[13] - .12 * sy, y: e[13], up: !!(bl.fly && bl.up), v, action: p.action || '', shot, box });
  }
  return out;
}"""
NEED = {'stand': (.12, 0, 0), 'xover': (.35, .04, 1.2), 'sprint': (.35, .04, 1.2), 'dunk': (.35, .04, 1.2)}
NAME = {'stand': '站著運球', 'xover': 'crossover', 'sprint': '起跑第一拍', 'dunk': '灌籃前最後一拍'}


async def main():
    matrix = sys.argv[1:] == ['--matrix']
    out = sys.argv[1] if not matrix and len(sys.argv) > 1 else None; bad, speed, rows = [], {}, []
    for kind in NEED:
        async with G(port=8561 if matrix else 8140, q='manual&fast&botinput&pr=' + ('2.8' if out else '.5&norender'), size=(844, 390) if out else (400, 240)) as game:
            await game.ev(SETUP, [SUB]); F, row = [], None
            for i in range(330):
                film = 3 if matrix else 0 if not out else 1 if i > {'stand': 95, 'xover': 118, 'sprint': 108, 'dunk': 72}[kind] else 2   # 拍照很慢：還沒到那一拍之前只走遊戲、不畫
                for r in await game.ev(STEP, [kind, film]):
                    F.append(r); n = len(F) - 1
                    if kind == 'dunk':
                        if r['hit'] and not r['action']: last = n
                        if r['action'] == 'dunk' and row is None: row = last
                    elif r['hit'] and row is None and i > {'stand': 100, 'xover': 120, 'sprint': 112}[kind]: row = n
                if row is not None and len(F) > row + 14 * SUB: break
            assert row is not None and not game.err, f'{NAME[kind]}：沒有等到落地 {game.err[:1]}'
            seg = F[row - 2 * SUB:row + 14 * SUB]; flat = 1 - min(r['sy'] for r in seg); t = sum(r['sy'] < .87 for r in seg) / 60 / SUB
            stretch = max(r['long'] for r in F[row - 6 * SUB:row + 14 * SUB] if r['sy'] >= .97 or r['long'] / max(.01, r['sy']) < 1.2) if seg else 0
            low = min(r['low'] for r in seg); up = max([r['v'] for r in F[row:row + 4 * SUB]]); speed[kind] = (flat, up)
            a, b, c = NEED[kind]; ok = flat >= a and t >= b and stretch >= c and low >= -.00001
            print(f"{NAME[kind]}｜最扁壓掉 {flat:.0%}｜看得出壓扁 {t:.3f} 秒｜拉長到 {stretch:.2f} 倍｜彈起 {up:.1f} 公尺/秒｜球底離地 {low * 100:+.1f} 公分｜{'過' if ok else '不夠'}")
            if not ok: bad.append(NAME[kind])
            if not out:
                # Include oblique stretches before and after the chosen bounce.
                assert all(r['low'] >= -.00001 for r in F), (kind, min(r['low'] for r in F))
            if os.environ.get('V'): print('   ', [(round(r['sy'], 2), round(r['long'], 2), round(r['y'], 2), 'U' if r['up'] else '') for r in seg])
            if out: rows.append((NAME[kind], [F[k] for k in range(row - 2 * SUB, row + 8 * SUB, SUB)]))
    if out:
        W = 230; S = Image.new('RGB', (W * 10, (W + 20) * len(rows)), (15, 15, 15)); d = ImageDraw.Draw(S)
        for y, (name, fr) in enumerate(rows):
            for x, r in enumerate(fr):
                im = img(r['shot']); cx, cy = r['box']; im = im.crop((int(cx - 115), int(cy - 150), int(cx + 115), int(cy + 80))); S.paste(im.resize((W, W)), (x * W, y * (W + 20) + 20)); d.text((x * W + 4, y * (W + 20) + 4), f"{list(NEED)[y]} {x - 2:+d}f  {r['sy']:.2f}", fill=(255, 230, 90))
        S.save(out, quality=92); print('存到', out)
    assert not bad, '壓扁或拉長的量在比賽鏡頭下看不出來：' + '、'.join(bad)
    assert speed['stand'][1] < min(speed[k][1] for k in ('xover', 'sprint', 'dunk')), f'壓得越扁要彈得越快：{speed}'


if __name__ == '__main__':
    asyncio.run(main())
