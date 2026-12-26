"""只改效能、不該改到動作時用：兩個版本跑同一場，逐格比對每個球員的每一個關節和球的位置，要完全相同。

same_play.py 版本A資料夾 版本B資料夾 [比賽秒數=180]　（資料夾＝build 的輸出，裡面有 index.html）
"""
import os, sys, asyncio
RAND = "let s=%s;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};"
os.environ['INIT'] = '{' + RAND % 12345 + '}'
JS = "([seed,sec])=>{" + RAND % "seed*7919+1" + r"""
 const g=__g,S=g.S,f=new Float32Array(1),u=new Uint32Array(f.buffer),out=[];let h=2166136261;const add=v=>{f[0]=v;h=Math.imul(h^u[0],16777619)};performance.now=()=>0;
 g.newGame();for(const p of [...g.roster[0],...g.roster[1]])p.cutT=3+p.num%5;
 for(let i=0;i<sec*60;i++){if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  add(g.ball.pos.x);add(g.ball.pos.y);add(g.ball.pos.z);for(const p of g.players){add(p.pos.x);add(p.pos.z);const P=p.A&&p.A.body.P;if(P)for(let k=0;k<P.length;k++)add(P[k])}
  if(i%60===59)out.push((h>>>0).toString(16)+' '+S.score.join(':'))}
 return out}"""


async def run(root, sec):
    os.environ['ROOT'] = root
    for m in ('play',): sys.modules.pop(m, None)
    from play import G
    async with G(port=8871, q='auto&manual&fast&pr=.4&norender', size=(400, 240)) as g: return await g.ev(JS, [3, sec])


async def main():
    sec = int(sys.argv[3]) if len(sys.argv) > 3 else 180; a = await run(sys.argv[1], sec); b = await run(sys.argv[2], sec)
    bad = next((i for i in range(len(a)) if a[i] != b[i]), None)
    print(f'{sec} 秒、{sec * 60} 格' + ('完全相同' if bad is None else f'，從第 {bad} 秒開始不同') + f'　比分 {a[-1].split()[1]}／{b[-1].split()[1]}'); assert bad is None, '動作不同'


if __name__ == '__main__': asyncio.run(main())
