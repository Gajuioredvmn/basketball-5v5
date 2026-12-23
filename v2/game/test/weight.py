# 有沒有重量感：骨盆的水平加速度（真人很少超過 10 m/s²）、方向急轉、騰空時有沒有照重力掉
# weight.py 分鐘 種子 [user=1]
from play import *
JS = '''([N,user])=>{const g=__g,S=g.S,W=window,I=g.inp;const R=W.__w=W.__w||{by:{},ev:[],h:{},t:0};const pv=W.__wp=W.__wp||new Map();const L=9;
 for(let i=0;i<N;i++){ if(user&&i%45===0){const a=Math.random()*6.283,on=Math.random()<.75;I.x=on?Math.cos(a):0;I.z=on?Math.sin(a):0;I.mag=on?(Math.random()<.3?.5:1):0;I.sprintHeld=Math.random()<.35;if(Math.random()<.10)I.b4Down=true;if(Math.random()<.06)I.b2Down=true;if(Math.random()<.10){I.b1Down=true;I.b1=true;}else if(I.b1){I.b1=false;I.b1Up=true;}}
  g.tick(1);R.t+=1/60;if(S.phase==='intro')S.introT=99;if(S.phase==='replay')S.replay.t=99;if(S.phase==='break'&&user){const b=document.getElementById('brkBtn');b&&b.click();}if(S.phase==='timeout'&&user){const b=document.getElementById('subGo');b&&b.click();}
  if(!['live','inbound','dead','ft'].includes(S.phase)){pv.clear();continue;}
  for(const p of g.players){const P=p.A.body.P,a=p.A.an;let q=pv.get(p);if(!q||q.ph!==S.phase){q={x:[],z:[],y:[],ph:S.phase,sw:a.switches,s:[]};pv.set(p,q);}
   q.x.push(P[0]);q.z.push(P[2]);q.y.push(P[1]);q.s.push(a.switches);if(q.x.length>2*L+1){q.x.shift();q.z.shift();q.y.shift();q.s.shift();}
   if(q.x.length===2*L+1){const d=L/60,ax=(q.x[2*L]-2*q.x[L]+q.x[0])/d/d,az=(q.z[2*L]-2*q.z[L]+q.z[0])/d/d,A=Math.hypot(ax,az),vx=(q.x[L+1]-q.x[L-1])*30,vz=(q.z[L+1]-q.z[L-1])*30,sp=Math.hypot(vx,vz);const c=a.db.clips[a.db.cid[a.f|0]];const U=user&&p===g.ctrl;const k=(U?'U ':'')+(p.action?'動作':p.A.mode)+(sp<.5?' 站':sp<1.5?' 慢':sp<3?' 中':sp<4.5?' 跑':' 衝');const o=R.by[k]=R.by[k]||{n:0,s:0,h:new Array(16).fill(0),sw:0};o.n++;o.s+=A;o.h[Math.min(15,Math.floor(A/2))]++;if(A>16){q.c=(q.c||0)+1;if(q.c===4&&R.ev.length<3000)R.ev.push([+A.toFixed(1),k,(p.action||'')+(a.act?a.act.name:c.n),p.name,+R.t.toFixed(2),+sp.toFixed(1),q.s[2*L]-q.s[0]]);}else q.c=0;}
  }}return 1;}'''
RAW = '''()=>{const db=__g.db,X=db.X,C=db.C,out={};const L=4.5;for(const c of db.clips){if(!['R','F','G','D','W'].includes(c.t))continue;const px=f=>{const i=Math.floor(f),u=f-i,g=j=>{const a=X[j*C+71]/10000,cs=Math.cos(a),sn=Math.sin(a),hx=X[j*C+66]/4000,hz=X[j*C+68]/4000;return [X[j*C+69]/2000+cs*hx+sn*hz,X[j*C+70]/2000-sn*hx+cs*hz];};const A=g(i),B=g(i+1);return [A[0]+(B[0]-A[0])*u,A[1]+(B[1]-A[1])*u];};
  for(let f=c.s+5;f<c.e-7;f++){const a=px(f-L),b=px(f),d=px(f+L),t=L/30,A=Math.hypot(d[0]-2*b[0]+a[0],d[1]-2*b[1]+a[1])/t/t,e=px(f+1),sp=Math.hypot(e[0]-b[0],e[1]-b[1])*30;const k=c.t+(sp<.5?' 站':sp<1.5?' 慢':sp<3?' 中':sp<4.5?' 跑':' 衝');const o=out[k]=out[k]||{n:0,s:0,h:new Array(16).fill(0)};o.n++;o.s+=A;o.h[Math.min(15,Math.floor(A/2))]++;}}return out;}'''
def show(d):
    for k, o in sorted(d.items(), key=lambda x: -x[1]['n'])[:26]:
        n = o['n']; c = 0; p50 = p95 = None
        for i, v in enumerate(o['h']):
            c += v
            if p50 is None and c >= n*.5: p50 = i*2+1
            if p95 is None and c >= n*.95: p95 = i*2+1
        print(f"{k:12s} {n:7d} 平均 {o['s']/n:5.1f} 中位 {p50:2d} 95% {p95:2d}  >10: {sum(o['h'][5:])/n*100:5.1f}%  >16: {sum(o['h'][8:])/n*100:5.1f}%")
async def main():
    mins = float(sys.argv[1]); seed = int(sys.argv[2]); user = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    async with G(port=8180 + seed % 20, q=('manual&fast&pr=.3&norender&botinput' if user else 'auto&manual&fast&pr=.3&norender&q=300'), size=(300, 200)) as g:
        if len(sys.argv) > 4: await g.ev('(m)=>Object.assign(window.MM,m)', json.loads(sys.argv[4]))
        await g.ev(f'()=>{{let s={seed}*7919;Math.random=()=>{{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}};}}')
        print('--- 原始真人資料'); show(await g.ev(RAW))
        if user: await g.ev('()=>{__g.newGame();}')
        for i in range(round(mins*6)): await g.ev(JS, [600, user])
        r = await g.ev('()=>{const R=__w;R.ev.sort((a,b)=>b[0]-a[0]);const H={};for(const e of R.ev){H[e[2]]=(H[e[2]]||0)+1;}return {by:R.by,ev:R.ev.slice(0,24),n:R.ev.length,H:Object.entries(H).sort((a,b)=>b[1]-a[1]).slice(0,24)}}')
        print('--- 遊戲裡'); show(r['by']); print('太急的次數', r['n'], r['H']); print(r['ev']); print(g.err[:1])
asyncio.run(main())
