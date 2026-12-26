"""手機跑不跑得順：量比賽中每一格的運算時間（遊戲運算＋準備畫面，不含顯示卡），太重就不過。

perf.py [秒數=20]　60 張的手機一格只有 16.7 毫秒，還要留給顯示卡送出和瀏覽器；這裡用電腦量，平均要在 12 毫秒內、最慢的 5% 要在 20 毫秒內。
2026-12-26 中午有一版平均 42 毫秒（球衣布料每格做三角形級的縫合檢查），手機只剩二十幾張、變成慢動作。
"""
import sys, asyncio
from play import G
JS = r"""([secs])=>{let s=7919*3+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const g=__g,S=g.S,R=g.renderer;for(let i=0;i<60*60&&!(S.phase==='live'&&S.fc&&i>900);i++){if(S.phase==='intro')S.introT=99;g.tick(1);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}}
 g.tick(1);g.render(1/60);R.info.autoReset=false;R.info.reset();g.tick(1);g.render(1/60);const tri=R.info.render.triangles,calls=R.info.render.calls;R.render=()=>{};
 const T=[],A=[],B=[];for(let i=0;i<secs*60;i++){if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;const a=performance.now();g.tick(1);const b=performance.now();if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}const c=performance.now();g.render(1/60);const d=performance.now();if(i<120)continue;T.push(b-a+d-c);A.push(b-a);B.push(d-c);}
 const av=L=>L.reduce((a,b)=>a+b,0)/L.length;T.sort((a,b)=>a-b);return {avg:av(T),tick:av(A),prep:av(B),p95:T[Math.floor(T.length*.95)],max:T[T.length-1],tri,calls};}"""


async def main():
    async with G(port=8856, q='auto&manual&fast&pr=2', size=(844, 390)) as g:
        r = await g.ev(JS, [int(sys.argv[1]) if len(sys.argv) > 1 else 20])
        print(f"每格運算 平均 {r['avg']:.1f} 毫秒（遊戲 {r['tick']:.1f}＋準備畫面 {r['prep']:.1f}）｜最慢 5% {r['p95']:.1f}｜最久 {r['max']:.0f}｜三角形 {r['tri'] / 1e6:.2f} 百萬｜繪製 {r['calls']} 次")
        assert not g.err and r['avg'] < 12 and r['p95'] < 20, (g.err, r)


if __name__ == '__main__': asyncio.run(main())
