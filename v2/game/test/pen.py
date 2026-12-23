# 穿模量測：電腦對電腦打一段，統計身體互相重疊的時間與深度   python3 pen.py [秒數=240] [場數=2] [種子]
from play import *
JS = r'''([T,seed])=>{const g=__g,S=g.S;let s=seed*7919+1;const R=Math.random;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const r0=.15,q=(P,k)=>[P[k*3],P[k*3+1],P[k*3+2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cl=x=>Math.max(0,Math.min(1,x));
 const seg=(p1,q1,p2,q2)=>{const d1=sub(q1,p1),d2=sub(q2,p2),r=sub(p1,p2),a=dot(d1,d1),e=dot(d2,d2),f=dot(d2,r),c=dot(d1,r),b=dot(d1,d2),den=a*e-b*b;let u=den>1e-9?cl((b*f-c*e)/den):0,v=(b*u+f)/e;if(v<0){v=0;u=cl(-c/a);}else if(v>1){v=1;u=cl((b-c)/a);}const x=[r[0]+d1[0]*u-d2[0]*v,r[1]+d1[1]*u-d2[1]*v,r[2]+d1[2]*u-d2[2]*v];return Math.hypot(...x);};
 const o={ticks:0,live:0,pair:0,p3:0,p8:0,arm:0,anyT:0,key:0,worst:[],ev:0,byAct:{}};const on=new Map();
 for(let i=0;i<T*60;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase!=='live')continue;o.live++;const L=g.players.filter(p=>p.A);let any=false;
  for(let a=0;a<L.length;a++)for(let b=a+1;b<L.length;b++){const p=L[a],m=L[b];if(Math.hypot(p.pos.x-m.pos.x,p.pos.z-m.pos.z)>1.6)continue;const P=p.A.body.P,M=m.A.body.P,d=seg(q(P,0),q(P,4),q(M,0),q(M,4)),pen=r0*(p.A.k+m.A.k)-d,kk=a*10+b;o.pair++;
   if(pen>.03){o.p3++;any=true;}if(pen>.08){o.p8++;const key=[p.action||'-',m.action||'-'].sort().join('+');o.byAct[key]=(o.byAct[key]||0)+1;}
   const w=on.get(kk);if(pen>.06){if(!w)on.set(kk,{m:pen,t:S.gameT,n:1,s:p.name+(p.action||'')+'／'+m.name+(m.action||'')+' '+g.ball.state+' '+(g.S.attack[0]&&Math.min(Math.hypot(Math.abs(p.pos.x)-12.6,p.pos.z)).toFixed(1))});else{w.n++;if(pen>w.m){w.m=pen;w.s=p.name+(p.action||'')+'／'+m.name+(m.action||'')+' '+g.ball.state+' '+Math.hypot(Math.abs(p.pos.x)-12.6,p.pos.z).toFixed(1);}}}else if(w){o.ev++;o.worst.push([+w.m.toFixed(2),+(w.n/60).toFixed(2),+w.t.toFixed(1),w.s]);on.delete(kk);}
   for(const [X,Y] of [[P,M],[M,P]])for(const [e,h] of [[8,9],[12,13]])if(seg(q(X,e),q(X,h),q(Y,1),q(Y,5))<.13)o.arm++;}
  if(any)o.anyT++;}
 o.worst.sort((x,y)=>y[0]*Math.min(1,y[1]*2)-x[0]*Math.min(1,x[1]*2));o.worst=o.worst.slice(0,14);Math.random=R;return o;}'''
async def one(port, T, seed):
    async with G(port=port, q='auto&manual&fast&pr=.5&norender&q=180', size=(400, 240)) as g:
        await g.ev('()=>{const g=__g;for(let i=0;i<600&&g.S.phase!=="live";i++)g.tick(1);}'); return await g.ev(JS, [T, seed])
async def main():
    T = int(sys.argv[1]) if len(sys.argv) > 1 else 240; n = int(sys.argv[2]) if len(sys.argv) > 2 else 2; sd = int(sys.argv[3]) if len(sys.argv) > 3 else 1
    for o in await asyncio.gather(*[one(8150 + i, T, sd + i) for i in range(n)]):
        v = o['live']; print('比賽秒數 %.0f　有人穿模的時間 %.1f%%　身體重疊>3cm %.2f 對秒/分　>8cm %.2f 對秒/分　手臂穿身體 %.1f 秒/分　事件 %d' % (v / 60, 100 * o['anyT'] / v, o['p3'] / v * 60, o['p8'] / v * 60, o['arm'] / v * 60, o['ev'])); print('  ', dict(sorted(o['byAct'].items(), key=lambda x: -x[1])[:10])); [print('  ', w) for w in o['worst'][:9]]
if __name__ == '__main__': asyncio.run(main())
