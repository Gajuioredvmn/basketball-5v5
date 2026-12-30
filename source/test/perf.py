"""手機跑不跑得順：量比賽中每一格的運算時間（遊戲運算＋準備畫面，不含顯示卡）和送給顯示卡的量，太重就不過。

perf.py [秒數=20] [當成慢幾倍的機器]
運算時間會跟著測試機的快慢變，所以先跑一段固定的計算量出這台機器多快，再換算成「標準機」的毫秒數；上限看的是換算後的數字，不要拿原始毫秒數跟別台機器比。
2026-12-26 中午有一版平均 42 毫秒（球衣布料每格做三角形級的縫合檢查），手機只剩二十幾張、變成慢動作。
"""
import sys, asyncio
from play import G
JS = r"""([secs])=>{let s=7919*3+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const g=__g,S=g.S,R=g.renderer;for(let i=0;i<60*60&&!(S.phase==='live'&&S.fc&&i>900);i++){if(S.phase==='intro')S.introT=99;g.tick(1);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}}
 g.tick(1);g.render(1/60);R.info.autoReset=false;R.info.reset();g.tick(1);g.render(1/60);const tri=R.info.render.triangles,calls=R.info.render.calls;R.render=()=>{};R.initTexture=()=>{};
 const T=[],A=[],B=[];for(let i=0;i<secs*60;i++){if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;const a=performance.now();g.tick(1);const b=performance.now();if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}const c=performance.now();g.render(1/60);const d=performance.now();if(i<120)continue;T.push(b-a+d-c);A.push(b-a);B.push(d-c);}
 const av=L=>L.reduce((a,b)=>a+b,0)/L.length;T.sort((a,b)=>a-b);return {avg:av(T),tick:av(A),prep:av(B),p95:T[Math.floor(T.length*.95)],max:T[T.length-1],tri,calls};}"""


# 固定的計算：跟遊戲一樣以浮點陣列的矩陣乘法為主。標準機（2026-12-26 的測試機）跑一次 REF 毫秒
SPEED = r"""()=>{const a=new Float32Array(4096).map((_,i)=>Math.sin(i)),b=new Float32Array(4096);const once=()=>{const t=performance.now();for(let r=0;r<400;r++)for(let m=0;m<4096;m+=16){const n=(m*7+r*16)&4080;for(let i=0;i<4;i++)for(let j=0;j<4;j++){let v=0;for(let k=0;k<4;k++)v+=a[m+k*4+j]*a[n+i*4+k];b[m+i*4+j]=Math.sqrt(v*v+1)*.9}}return performance.now()-t};for(let i=0;i<10;i++)once();const L=[];for(let i=0;i<25;i++)L.push(once());return L.sort((x,y)=>x-y)[12]}"""
REF = 10


async def main():
    async with G(port=8856, q='auto&manual&fast&pr=2', size=(844, 390)) as g:
        if len(sys.argv) > 2: await (await g.pg.context.new_cdp_session(g.pg)).send('Emulation.setCPUThrottlingRate', {'rate': float(sys.argv[2])})   # 當成慢幾倍的機器（檢查換算準不準）
        a = await g.ev(SPEED); r = await g.ev(JS, [int(sys.argv[1]) if len(sys.argv) > 1 else 20]); k = (a + await g.ev(SPEED)) / 2 / REF; avg, p95 = r['avg'] / k, r['p95'] / k
        print(f"換算後 平均 {avg:.1f} 毫秒（上限 8）｜最慢 5% {p95:.1f}（上限 14）｜三角形 {r['tri'] / 1e6:.2f} 百萬（上限 0.8）｜繪製 {r['calls']} 次（上限 260）")
        print(f"這台機器是標準機的 {k:.2f} 倍時間：原始 平均 {r['avg']:.1f}（遊戲 {r['tick']:.1f}＋準備畫面 {r['prep']:.1f}）、最慢 5% {r['p95']:.1f}、最久 {r['max']:.0f}")
        assert not g.err and avg < 8 and p95 < 14 and r['tri'] < 8e5 and r['calls'] < 260, (g.err, r)


if __name__ == '__main__': asyncio.run(main())
