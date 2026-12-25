"""運球在各種螢幕更新率下都要正常：球照節奏拍，不會一直趴在地上、也不會一直黏在手上。

hz.py [秒數=30] [更新率清單=30,60,90,120,144,165,240] [搖桿推多少=.45]   環境變數 ROOT（要測的版本）

遊戲是螢幕每更新一次算一格，高更新率的手機（90～165 Hz）一格只有 6～11 毫秒。
2026-12-23 22:30 那一版把「球落地」「球回到手上」的判斷寫成跟一格的長短比，結果 90 Hz 以上球一直躺在地上；
其他測試都用每秒 60 格在跑，量不到這個問題。這個測試直接用不同的步長跑同一段運球，各更新率的結果要跟 60 Hz 差不多。
（其他測試要用高更新率重跑：INIT='window.SUB=2'＝120 Hz、3＝180 Hz、'j'＝每格長短不一。）
"""
import asyncio
import os
import sys

from play import G

JS = r"""([hz, secs, seed, mag]) => {
  const g = __g, I = g.inp, dt = 1 / hz; let s = seed * 7919 + 1;
  Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const p = g.ctrl, bl = p.A.bl;
  let low = 0, lowRun = 0, lowMax = 0, hand = 0, handRun = 0, handMax = 0, bounces = 0, wasFly = false, t = 0, m = mag, next = 0, tgt = [6, 0], drib = 0;
  for (let i = 0; i < secs * hz; i++) {
    t += dt;
    // 走一段、停一下（三成的時間站著運）
    if (t > next) { next = t + 1 + Math.random() * 2.5; m = Math.random() < .3 ? 0 : mag; tgt = [2 + Math.random() * 9, (Math.random() * 2 - 1) * 6]; }
    const dx = tgt[0] - p.pos.x, dz = tgt[1] - p.pos.z, d = Math.hypot(dx, dz) || 1;
    I.x = dx / d; I.z = dz / d; I.mag = d < .6 ? 0 : m; I.sprintHeld = false;
    g.tick(1, dt);
    if (g.ball.holder !== p || bl.m !== 'drib' || !bl.on) { lowRun = handRun = 0; continue; }
    drib++;
    if (g.ball.pos.y < .25) { low++; lowRun += dt; lowMax = Math.max(lowMax, lowRun); } else lowRun = 0;
    if (!bl.fly) { hand++; handRun += dt; handMax = Math.max(handMax, handRun); } else handRun = 0;
    if (bl.fly && !wasFly) bounces++;
    wasFly = bl.fly;
  }
  return { drib: drib / hz, low: low / Math.max(1, drib), lowMax, hand: hand / Math.max(1, drib), handMax, perMin: bounces / Math.max(1e-6, drib / hz) * 60 };
}"""


async def main():
    secs = int(sys.argv[1]) if len(sys.argv) > 1 else 30
    rates = [int(x) for x in (sys.argv[2] if len(sys.argv) > 2 else '30,60,90,120,144,165,240').split(',')]
    mag = float(sys.argv[3]) if len(sys.argv) > 3 else .45
    bad = []
    for hz in rates:
        async with G(port=8330 + hz % 50, q='manual&fast&pr=.3&norender&botinput', size=(400, 240)) as game:
            await game.ev('__g.startPractice(false)')
            await game.ev('__g.tick(30)')
            r = await game.ev(JS, [hz, secs, 5, mag])
            assert not game.err
        ok = 60 < r['perMin'] < 130 and r['low'] < .16 and r['lowMax'] < .2 and r['handMax'] < 2.5
        print(f"{hz:>4} Hz｜運球 {r['drib']:.0f}s｜每分鐘拍 {r['perMin']:.0f} 下｜球在地板高度 {100*r['low']:.0f}%（最長連續 {r['lowMax']:.2f}s）｜球在手上 {100*r['hand']:.0f}%（最長連續 {r['handMax']:.2f}s）{'' if ok else '  ← 不正常'}")
        ok or bad.append(hz)
    assert not bad, f'這些更新率的運球不正常：{bad}'


if __name__ == '__main__':
    asyncio.run(main())
