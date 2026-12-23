# 球跟手的距離：python3 grip.py [秒數] [種子] → 持球時最近的手掌離球面幾公分（分動作統計）
from play import *
JS = r'''([T,seed])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const all=[],by={},wst=[],a=new Float32Array(3),b=new Float32Array(3);let ph=null,ht=0,cat=[];
 for(let i=0;i<T*60;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;const B=g.ball,p=B.state==='held'?B.holder:null;if(p!==ph){ph=p;ht=0;}else ht++;if(!p||!p.A||p.A.bl.fly||!p.A.bl.on)continue;
  p.A.palm(0,a);p.A.palm(1,b);const L=p.A.bl,d=Math.min(Math.hypot(a[0]-L.x,a[1]-L.y,a[2]-L.z),Math.hypot(b[0]-L.x,b[1]-L.y,b[2]-L.z))-.12;const an=p.A.an,k=(p.action||p.A.mode)+(ht<12?'·接':'');all.push(d);(by[k]=by[k]||[]).push(d);if(d>.09&&wst.length<3000)wst.push([+d.toFixed(2),k,an.act?an.act.name:'',L.m,ht,+S.gameT.toFixed(1),p.name]);}
 const Q=l=>{l.sort((x,y)=>x-y);const q=f=>+(l[Math.min(l.length-1,Math.floor(l.length*f))]*100).toFixed(1);return [l.length,q(.5),q(.9),q(.99),q(1),+(l.filter(x=>x>.06).length/l.length*100).toFixed(1)];};
 wst.sort((x,y)=>y[0]-x[0]);return {all:Q(all),by:Object.fromEntries(Object.entries(by).filter(x=>x[1].length>30).sort((x,y)=>y[1].length-x[1].length).map(([k,l])=>[k,Q(l)])),wst:wst.slice(0,14)};}'''
async def main():
    T = int(sys.argv[1]) if len(sys.argv) > 1 else 200; sd = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    async with G(port=8262, q='auto&manual&fast&pr=.5&norender&q=300', size=(400, 240)) as g:
        r = await g.ev(JS, [T, sd]); print('格數 中位 90% 99% 最大(公分) >6cm%', r['all'])
        for k, v in r['by'].items(): print('  ', k, v)
        print(r['wst'])
asyncio.run(main())
