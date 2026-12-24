# 運球時球貼在腳／小腿上的統計（執行時實際的球位置）：dribstick.py [秒數=120] [種子=5] [衝刺比例=.5]   印出：貼腳的時間比例、每分鐘幾次、最長幾格、發生時的片段與狀態
import importlib.util, sys, os; sys.argv0 = sys.argv[:]; spec = importlib.util.spec_from_file_location('df', os.path.join(os.path.dirname(__file__), 'dribfilm.py'))
src = open(os.path.join(os.path.dirname(__file__), 'dribfilm.py')).read(); SET = src.split("SET = r'''", 1)[1].split("'''", 1)[0]
from play import *; import collections
async def main():
    a = sys.argv; sec = int(a[1]) if len(a) > 1 else 120; seed = int(a[2]) if len(a) > 2 else 5; spr = float(a[3]) if len(a) > 3 else .5
    async with G(port=8312, q='manual&fast&pr=.3&norender&botinput', size=(300, 200)) as g:
        await g.ev('__g.startPractice(false)'); await g.ev('__g.tick(30)'); await g.ev(SET, [seed, spr]); ev = []; tot = 0; dr = 0; legf = 0
        for k in range(sec // 5):
            r = await g.ev('''()=>{const g=__g,out=[];let run=null,n=0,dr=0,lg=0;for(let i=0;i<300;i++){const r=dstep();n++;if(r.dr)dr++;const p=g.ctrl,bl=p.A.bl;if(r.leg){lg++;if(!run)run={t:r.t,n:0,lab:r.lab,y0:+bl.y.toFixed(2),ymin:9,ymax:0,fly:0,v:+Math.hypot(p.vel.x,p.vel.z).toFixed(1)};run.n++;run.ymin=Math.min(run.ymin,+bl.y.toFixed(2));run.ymax=Math.max(run.ymax,+bl.y.toFixed(2));if(bl.fly)run.fly++;}else if(run){out.push(run);run=null;}}if(run)out.push(run);return [n,dr,lg,out];}''')
            tot += r[0]; dr += r[1]; legf += r[2]; ev += r[3]
        long_ = [e for e in ev if e['n'] >= 4]; print(f'運球 {dr/60:.0f} 秒；球貼著腳／小腿的格數 {legf}（{legf/max(1,dr):.1%}）；事件 {len(ev)} 次，其中持續 4 格以上 {len(long_)} 次（每分鐘 {len(long_)/(dr/3600):.1f} 次），最長 {max([e["n"] for e in ev] or [0])} 格', g.err[:2])
        C = collections.Counter(e['lab'].split()[1] for e in long_); print('  最常發生的片段', C.most_common(8))
        for e in sorted(long_, key=lambda e: -e['n'])[:12]: print('  ', e)
asyncio.run(main())
