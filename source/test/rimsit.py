# 球卡在框與板之間，鳴哨後應在 1.2 秒內回中圈跳球。另跑四分鐘連續搶籃板。
from play import *
JS = r'''([n]) => { const g = __g, S = g.S, B = g.ball, out = [];
  let s = 12345; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  for (let k = 0; k < n; k++) {
    for (let i = 0; i < 600 && !(S.phase === 'live' && B.holder && S.fc); i++) { g.tick(1); if (S.phase === 'over') g.newGame(); if (S.phase === 'intro') S.introT = 99; }
    const h = B.holder; if (!h) { out.push('沒有持球人'); continue; } const sx = Math.sign(h.pos.x) || 1;
    h.forceMake = false; g.startShot(h); let rel = false; for (let i = 0; i < 150 && !rel; i++) { g.tick(1); rel = B.state === 'shot'; } if (!rel) { out.push('沒出手'); continue; }
    B.pos.set(sx * 12.985, 3.175, (k % 3 - 1) * 0.015); B.vel.set(0, 0, 0); B.missed = true; B.rimTouched = true; B.sitT = 0; const n0 = B.sitN || 0;
    let left=-1,got=-1,called=false;
    for(let i=0;i<600;i++){
      g.tick(1);
      const on=B.pos.y>3.09 && Math.abs(Math.abs(B.pos.x)-12.725)<.39 && Math.abs(B.pos.z)<.39;
      if(S.phase==='dead' && S.next?.jump){called=true;continue}
      if(left<0 && !on)left=i;
      if(B.holder || S.phase!=='live'){got=i;break}
    }
    out.push({left:+(left/60).toFixed(2),got:+(got/60).toFixed(2),called,
      wedged:(B.sitN||0)-n0,holder:B.holder?B.holder.name:S.phase});
  }
  return out; }'''
JS2 = r'''([seconds]) => { const g = __g, S = g.S, B = g.ball; let sit0 = B.sitN || 0, miss = 0, was = false, longest = 0, cur = 0;
  for (let i = 0; i < seconds * 60; i++) { for (const q of g.players) q.forceMake = false; g.tick(1); if (S.phase === 'over') g.newGame(); if (S.phase === 'intro') S.introT = 99;
    const m = B.missed && !B.holder; if (m && !was) miss++; was = m; const on = !B.holder && B.pos.y > 3.09 && B.vel.lengthSq() < 0.16 && Math.abs(Math.abs(B.pos.x) - 12.725) < 0.39 && Math.abs(B.pos.z) < 0.39; cur = on ? cur + 1 : 0; longest = Math.max(longest, cur); }
  return { miss, wedged: (B.sitN || 0) - sit0, longestRest: +(longest / 60).toFixed(2) }; }'''
async def main():
    n = int(sys.argv[1]) if len(sys.argv) > 1 else 12
    async with G(q='auto&manual&fast&pr=.3&norender&q=300', size=(300, 200)) as g:
        r = await g.ev(JS, [n]); ok = [x for x in r if not isinstance(x, str) and x['wedged'] > 0 and x['called']]; bad = [x for x in ok if x['left'] < 0 or x['left'] > 1.2 or x['got'] < 0 or x['holder']!='tipoff']
        for x in r: print(x)
        print('放在框後緣', len(ok), '次（另有', len(r) - len(ok), '次情境沒擺成，不算）：1.2 秒內離開', sum(1 for x in ok if 0 <= x['left'] <= 1.2), '；回到中圈跳球', sum(1 for x in ok if x['holder']=='tipoff'), '；有問題的', len(bad))
        print('每球都不進的比賽 240 秒：', await g.ev(JS2, [240]))
        assert not g.err and not bad,(g.err[:2],bad)
asyncio.run(main())
