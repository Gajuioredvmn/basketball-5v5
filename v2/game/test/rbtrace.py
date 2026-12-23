# 搶籃板抓球瞬間追蹤
from play import *
JS = r'''([T,seed,min])=>{const g=__g,S=g.S;let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const out=[],a=new Float32Array(3),b=new Float32Array(3),H=new Map();let ph=null,rec=null;
 const snap=(p)=>{p.A.palm(0,a);p.A.palm(1,b);const L=p.A.bl,B=L.on?L:g.ball.pos,an=p.A.an,P=p.A.body.P,c=g.db.clips[g.db.cid[an.f|0]];const o=c.b!=null?g.db.ball(an.f,an.mir,{}):null;const d=q=>+(Math.hypot(q[0]-B.x,q[1]-B.y,q[2]-B.z)-.12).toFixed(2);return {f:+(an.f-c.s).toFixed(1),gr:p.act&&p.act.ev.grab?+(p.act.ev.grab-c.s).toFixed(1):0,ac:an.act?an.act.name:'',B:[B.x,B.y,B.z].map(x=>+x.toFixed(2)),gl:d(a),gr2:d(b),pl:Array.from(a).map(x=>+x.toFixed(2)),pr:Array.from(b).map(x=>+x.toFixed(2)),w:o?[+o.wl.toFixed(1),+o.wr.toFixed(1)]:0,hip:[P[0],P[1],P[2]].map(x=>+x.toFixed(2)),rw:p.A.rw.map(x=>+x.toFixed(2)),m:L.on?L.m:'-',st:g.ball.state};};
 for(let i=0;i<T*60&&out.length<14;i++){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;
  for(const p of g.players)if(p.action==='rebound'){let h=H.get(p);if(!h)H.set(p,h=[]);h.push(snap(p));if(h.length>8)h.shift();}else H.delete(p);
  const h=g.ball.state==='held'?g.ball.holder:null;if(h!==ph){ph=h;rec=h&&h.action==='rebound'?{n:h.name,pre:(H.get(h)||[]).slice(-7),post:[]}:null;}
  if(rec&&rec.post.length<9){rec.post.push(snap(ph));if(rec.post.length===9){const m=Math.max(...rec.post.map(x=>Math.min(x.gl,x.gr2)));rec.m=m;if(m>min)out.push(rec);rec=null;}}}
 return out;}'''
async def main():
    T = int(sys.argv[1]); sd = int(sys.argv[2]); mn = float(sys.argv[3])
    async with G(port=8264, q='auto&manual&fast&pr=.5&norender&q=300', size=(400, 240)) as g:
        for r in (await g.ev(JS, [T, sd, mn]))[:5]:
            print(r['n'], r['m'])
            for x in r['pre']: print('   前', x)
            for x in r['post']: print('   後', x)
asyncio.run(main())
