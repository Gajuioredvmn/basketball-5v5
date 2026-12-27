"""找出遊戲運算真正的慢格。tick_spikes.py [比賽秒數=180] [重複次數=3]

單跑一次時，雲端機器自己的停頓會混進來，同一版有時 2 格、有時 100 多格超過 12 毫秒，沒辦法判斷。
這裡固定所有隨機值和時間，把完全相同的一場重複跑幾次，每格取最快的一次：每次都慢的才是遊戲的問題。
毫秒數和 perf.py 一樣換算成標準機。要單獨跑，同時跑別的測試會互相搶處理器。換節、暫停回來的那一格要讓十個人直接站好，上限 30；哨聲響、進入發球等轉換的那一格十個人同時重新決定跑位，上限 18；整場第一次灌籃時瀏覽器要現場編譯那段程式，灌籃的格上限 16；其他每一格上限 12。
"""
import os, sys, asyncio
RAND = "let s=%s;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};"
os.environ['INIT'] = '{' + RAND % 12345 + '}'
from play import G
from perf import SPEED, REF
JS = "([seed,sec])=>{" + RAND % "seed*7919+1" + r"""
 const g=__g,S=g.S,R=g.renderer,now=performance.now.bind(performance),out=[];let vt=1e5;performance.now=()=>vt;Date.now=()=>1.8e12+vt;
 R.render=()=>{};g.newGame();for(const p of [...g.roster[0],...g.roster[1]])p.cutT=3+p.num%5;
 for(let i=0;i<sec*60;i++){vt+=1000/60;if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;const from=S.phase,a=now();g.tick(1,1/60);const b=now();if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  out.push([b-a,from===S.phase?S.phase:from+'>'+S.phase,g.ball.state+' '+g.players.filter(p=>p.action).map(p=>p.team+'#'+p.num+p.action).join('/')])}
 return out}"""


async def main():
    sec = int(sys.argv[1]) if len(sys.argv) > 1 else 180; n = int(sys.argv[2]) if len(sys.argv) > 2 else 3; runs, speed = [], []
    for _ in range(n):
        async with G(port=8874, q='auto&manual&fast&pr=.4&norender', size=(844, 390)) as g:
            speed.append(await g.ev(SPEED)); runs.append(await g.ev(JS, [3, sec])); assert not g.err, g.err
    k = min(speed) / REF; assert all([x[1:] for x in r] == [x[1:] for x in runs[0]] for r in runs), '每次的比賽內容不同，不能這樣比'
    low = [min(r[i][0] for r in runs) / k for i in range(len(runs[0]))]; cut = lambda i: runs[0][i][1].startswith('break>') or runs[0][i][1].startswith('timeout>')
    top = lambda i: 30 if cut(i) else 18 if '>' in runs[0][i][1] else 16 if 'dunk' in runs[0][i][2] or 'hang' in runs[0][i][2] else 12; body = range(300, len(low)); most = lambda t: max([low[i] for i in body if top(i) == t], default=0); bad = [i for i in body if low[i] > top(i)]
    print(f'{len(low)} 格 × {n} 次，平均 {sum(low) / len(low):.2f} 毫秒｜單次超過 12 毫秒的格數 {[sum(x[0] / k > 12 for x in r) for r in runs]}（含機器雜訊）｜每次都超過各自上限的 {len(bad)} 格')
    print(f'最重：比賽中 {most(12):.1f}（上限 12）｜灌籃 {most(16):.1f}（上限 16）｜哨聲轉換 {most(18):.1f}（上限 18）｜換節、暫停回來 {most(30):.1f}（上限 30）')
    for i in sorted(range(300, len(low)), key=lambda i: -low[i])[:10]: print(f'  第 {i} 格 {low[i]:.1f}　{runs[0][i][1]}　{runs[0][i][2]}')
    assert not bad, '有每次都慢的格'


if __name__ == '__main__': asyncio.run(main())
