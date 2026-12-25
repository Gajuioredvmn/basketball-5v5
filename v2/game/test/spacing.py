"""Measure teammates clustering during a live frontcourt possession."""
import asyncio
import sys

from play import G

MEASURE = r"""([seconds, seed]) => {
  const g = __g, S = g.S;
  let s = seed * 7919;
  Math.random = () => {
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  let n = 0;
  const limbs=new Map(), catches={count:0,frames:0,peak:0,change:0};
  const avg = [0,0], cl = [0,0], pack = [0,0], act = {}, mov = {}, last = new Map();
  for (let i = 0; i < seconds * 60; i++) {
    g.tick(1);
    if (S.phase === 'over') g.newGame();
    if (S.phase === 'intro') S.introT = 99;
    if (S.phase !== 'live') continue;
    for (const p of g.players) {
      const {goal, act: action} = p.A.an;
      const J=p.A.body.P, lastPose=limbs.get(p);
      const wrists=[27,28,29,39,40,41].map(k=>J[k]-J[k%3]);
      const speed=lastPose?.frame===i-1?wrists.map((v,k)=>v-lastPose.wrists[k]):null;
      const recv=p.A.receiveT>0;
      if(recv && !lastPose?.recv)catches.count++;
      if(recv && speed && lastPose?.speed && lastPose.frame===i-1){
        catches.frames++;
        for(const h of [0,3]){
          const norm=t=>Math.hypot(...t.slice(h,h+3));
          catches.peak=Math.max(catches.peak,norm(speed));
          const change=norm(speed.map((v,k)=>v-lastPose.speed[k]));
          if(change>catches.change){
            catches.change=change;
            catches.worst={frame:i,number:p.num,previous:norm(lastPose.speed),current:norm(speed),first:!lastPose.recv};
          }
        }
      }
      limbs.set(p,{wrists,speed,recv,frame:i});
      if (![goal.vx, goal.vz, p.pos.x, p.pos.z, p.vel.x, p.vel.z].every(Number.isFinite)) {
        throw Error('Invalid movement at frame ' + i + ' #' + p.num);
      }
      if (action && last.get(p) !== action) {
        last.set(p, action);
        act[p.action] = (act[p.action] || 0) + 1;
        if (p.action === 'move') mov[p.lastMove] = (mov[p.lastMove] || 0) + 1;
      }
    }
    if (!S.fc || !g.ball.holder) continue;
    n++;
    // 依進攻、防守排列。每格同隊最多計一次。
    for (let j = 0; j < 2; j++) {
      const team = g.teams[j ? 1-S.poss : S.poss];
      let nearest = Infinity, most = 0;
      for (const p of team) {
        let count = 0;
        for (const q of team) {
          if (q === p) continue;
          const d = Math.hypot(p.pos.x-q.pos.x, p.pos.z-q.pos.z);
          nearest = Math.min(nearest, d);
          if (d < 2.1) count++;
        }
        most = Math.max(most, count);
      }
      avg[j] += nearest;
      if (nearest < 1.5) cl[j]++;
      if (most >= 2) pack[j]++;
    }
  }
  if (!n) throw Error('No live frontcourt possessions');
  return {n, avg:avg.map(x=>x/n), cl:cl.map(x=>x/n), pack:pack.map(x=>x/n),
          act, mov, catches, score:S.score, nan:window.__nanIK || 0};
}"""


async def main():
    seconds, seed = map(int, sys.argv[1:3] or [180, 17])
    async with G(q='auto&manual&fast&pr=.3&norender&q=120', size=(300, 200)) as game:
        result = await game.ev(MEASURE, [seconds, seed])
        print(result)
        assert not game.err and not result['nan']


if __name__ == '__main__':
    asyncio.run(main())
