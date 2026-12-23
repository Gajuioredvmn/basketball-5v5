# 手腕角度：前臂方向與手掌方向的夾角（0＝一直線）；正＝往手掌面彎（扣），負＝往手背仰。wrist.py 分鐘 種子
from play import *
JS = '''([N])=>{const g=__g,S=g.S,W=window;const R=W.__wr=W.__wr||{by:{},ex:[]};const T=[0,0,0];
 const rot=(D,i,x,y,z)=>{const a=D[i*4],b=D[i*4+1],c=D[i*4+2],w=D[i*4+3],tx=2*(b*z-c*y),ty=2*(c*x-a*z),tz=2*(a*y-b*x);return [x+w*tx+b*tz-c*ty,y+w*ty+c*tx-a*tz,z+w*tz+a*ty-b*tx];};
 for(let i=0;i<N;i++){g.tick(1);if(S.phase==='intro')S.introT=99;if(S.phase==='replay')S.replay.t=99;for(const p of g.players){const A=p.A,a=A.an,P=A.body.P,D=A.body.D;for(const h of [0,1]){const fa=h?12:8,ha=h?13:9,sg=h?-1:1;const fx=P[ha*3]-P[fa*3],fy=P[ha*3+1]-P[fa*3+1],fz=P[ha*3+2]-P[fa*3+2],l=Math.hypot(fx,fy,fz)||1;const d=rot(D,ha,sg,0,0),n=rot(D,ha,0,1,0);const c=(d[0]*fx+d[1]*fy+d[2]*fz)/l;const b=(n[0]*fx+n[1]*fy+n[2]*fz)/l;const ang=Math.acos(Math.max(-1,Math.min(1,c)))*57.3*(b>0?1:-1);
   const f=a.f,e=a.act&&a.act.ev;let ph='';if(e){if(e.rel!=null)ph=f<e.rel-4?'前':f<e.rel+1?'出手':'後';else if(e.apex!=null)ph=Math.abs(f-e.apex)<4?'頂':'';}const holds=A.bl.on&&(h?A.rw[1]:A.rw[0])>.5;const k=(p.action||A.mode)+(p.shotKind&&p.action&&(p.action==='shoot'||p.action==='layup'||p.action==='dunk')?'/'+p.shotKind:'')+' '+ph+(holds?' 拿球':' 空手');const o=R.by[k]=R.by[k]||{n:0,over:0,h:new Array(37).fill(0)};o.n++;if(Math.abs(ang)>65)o.over++;o.h[Math.max(0,Math.min(36,Math.round((ang+180)/10)))]++;}}}return 1;}'''
def pc(h, q):
    n = sum(h); c = 0
    for i, v in enumerate(h):
        c += v
        if c >= n*q: return i*10-180
async def main():
    mins = float(sys.argv[1]); seed = int(sys.argv[2])
    async with G(port=8180 + seed % 20, q='auto&manual&fast&pr=.3&norender&q=300', size=(300, 200)) as g:
        await g.ev(f'()=>{{let s={seed}*7919;Math.random=()=>{{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}};}}')
        for i in range(round(mins*6)): await g.ev(JS, [600])
        r = await g.ev('()=>__wr.by'); T = sum(o['n'] for o in r.values()); print('全部 超過65度 %.2f%%' % (100*sum(o['over'] for o in r.values())/T))
        for k, o in sorted(r.items(), key=lambda x: -x[1]['over'])[:44]: print(f"{k:28s} {o['n']:6d} 超過65度 {100*o['over']/o['n']:5.1f}%  5%/25%/50%/75%/95%: {[pc(o['h'],q) for q in (.05,.25,.5,.75,.95)]}")
asyncio.run(main())
