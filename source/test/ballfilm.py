"""球落地壓扁、用力拍時拉長的連續畫面（鏡頭貼近地板，每一格都拍）。

ballfilm.py out.jpg [情境=stand,xover,sprint；還有 walk、dunk（灌籃前最後一拍）] [每次落地前後各幾格=3,6]   環境變數 ROOT、SIZE=寬,高（每格大小）
每個情境一列：落地前幾格 → 落地 → 落地後幾格。左上角是離落地差幾格、球的垂直壓縮比例。
"""
import asyncio
import os
import sys

from PIL import ImageDraw

from play import G
from lib import grid, img

SETUP = r"""() => {
  const g = __g; g.startPractice(false); g.tick(40);
  document.querySelectorAll('#hud,#sub,.btns,#joy,#meter,#tbtn,.ib,#pad,#msg,#score,#ui,#chud').forEach(e => e.style.visibility = 'hidden');
  const cam = g.camera.clone(); cam.fov = 26; cam.aspect = innerWidth / innerHeight; cam.near = .05; cam.updateProjectionMatrix(); window.BF = { cam, hist: [] };
}"""

# 走一格、用貼地的鏡頭重畫，回傳 [這一格是不是剛落地, 畫面, 垂直壓縮比例]
STEP = r"""([kind]) => {
  const g = __g, I = g.inp, p = g.ctrl, bl = p.A.bl, F = window.BF; F.i = (F.i || 0) + 1;
  I.x = I.z = I.mag = 0; I.sprintHeld = false; I.b4Down = false;
  if (F.i > 5 && F.i < 30) { I.x = 1; I.mag = .5; }   // 先走幾步開始運球，再停下來
  if (kind === 'sprint' && F.i > 110) { I.x = 1; I.mag = 1; I.sprintHeld = true; }
  if (kind === 'walk' && F.i >= 30) { I.x = 1; I.mag = .5; }
  if (kind === 'xover' && F.i === 120) { I.z = 1; I.mag = 1; I.b4Down = true; }
  if (kind === 'dunk') { if (F.i === 31) g.setPos(p, 12.725 - 7.2, 0, Math.PI / 2); if (F.i > 60) { I.x = 1; I.mag = 1; I.sprintHeld = true; } const d = Math.hypot(12.725 - p.pos.x, p.pos.z); if (!F.pressed && F.i > 60 && d < 5.3) { I.b1Down = true; F.pressed = F.i; } else if (F.pressed && F.i === F.pressed + 2) I.b1Up = true; }
  const up0 = bl.fly && bl.up; g.step(1); const hit = bl.fly && bl.up && !up0;
  const b = g.ball.pos, c = F.cam, a = p.facing + 1.25; c.position.set(b.x + Math.sin(a) * 2.1, .32, b.z + Math.cos(a) * 2.1); c.up.set(0, 1, 0); c.lookAt(b.x, .3, b.z); c.updateMatrixWorld(); g.stage.render(c);
  const e = g.ballMesh.matrix.elements, sy = Math.hypot(e[1], e[5], e[9]);   // 垂直方向的縮放（形變矩陣那一列的長度）
  return [hit, g.renderer.domElement.toDataURL('image/jpeg', .85), +sy.toFixed(2), +b.y.toFixed(2), p.action || ''];
}"""


async def main():
    out = sys.argv[1]
    kinds = (sys.argv[2] if len(sys.argv) > 2 else 'stand,xover,sprint').split(',')
    pre, post = [int(x) for x in (sys.argv[3] if len(sys.argv) > 3 else '3,6').split(',')]
    ims = []
    for kind in kinds:
        async with G(q='manual&fast&pr=1&botinput', size=tuple(int(x) for x in os.environ.get('SIZE', '300,230').split(','))) as game:
            await game.ev(SETUP)
            frames, row, last = [], None, None
            for i in range(330):
                hit, data, sy, y, action = await game.ev(STEP, [kind])
                frames.append((data, sy, y))
                if kind == 'dunk':   # 灌籃：起跳前最後一次落地
                    if hit and not action:
                        last = i
                    if action == 'dunk' and row is None:
                        row = last
                    if row is not None and i >= row + post:
                        break
                    continue
                # 站著：第二次落地；招式：按下之後第一次落地；起跑：開始衝之後第一次落地
                if hit and row is None and i > (100 if kind == 'stand' else 120 if kind == 'xover' else 112 if kind == 'sprint' else 61 if kind == 'dunk' else 60):
                    row = i
                if row is not None and i >= row + post:
                    break
            assert row is not None, f'{kind}: 沒有等到落地'
            for k in range(row - pre, row + post + 1):
                data, sy, y = frames[k]
                im = img(data)
                ImageDraw.Draw(im).text((6, 4), f'{kind} {k - row:+d}  y={sy}  h={y}', fill=(255, 255, 0))
                ims.append(im)
            print(kind, '垂直比例', [f[1] for f in frames[row - pre:row + post + 1]])
    grid(ims, pre + post + 1, out, 90)


if __name__ == '__main__':
    asyncio.run(main())
