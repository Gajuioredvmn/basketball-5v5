# 看得見的滑步：腳底（腳尖或腳跟）貼著地板時，貼地那一點的水平速度。抬起來的腳不算。
# slip.py 分鐘 種子 [user=1 隨機搖桿] [MM參數JSON陣列]
from play import *
JS = '''([N,user])=>{const g=__g,S=g.S,W=window,I=g.inp;const R=W.__sr=W.__sr||{n:0,sl:0,sl2:0,d:0,by:{},t:0,hist:new Array(12).fill(0),lens:[],st:0,sw:0,pn:0,u:{n:0,sl:0,d:0},m:{},cat:{}};const pv=W.__sp=W.__sp||new Map();const O=[0,0,0];
 const rot=(D,i,x,y,z)=>{const a=D[i*4],b=D[i*4+1],c=D[i*4+2],w=D[i*4+3],tx=2*(b*z-c*y),ty=2*(c*x-a*z),tz=2*(a*y-b*x);O[0]=x+w*tx+b*tz-c*ty;O[1]=y+w*ty+c*tx-a*tz;O[2]=z+w*tz+a*ty-b*tx;};
 for(let i=0;i<N;i++){ if(user&&i%45===0){const a=Math.random()*6.283,on=Math.random()<.75;I.x=on?Math.cos(a):0;I.z=on?Math.sin(a):0;I.mag=on?(Math.random()<.3?.5:1):0;I.sprintHeld=Math.random()<.35;if(Math.random()<.10)I.b4Down=true;if(Math.random()<.06)I.b2Down=true;if(Math.random()<.10){I.b1Down=true;I.b1=true;}else if(I.b1){I.b1=false;I.b1Up=true;}}
  g.tick(1);R.t+=1/60;if(S.phase==='intro')S.introT=99;if(S.phase==='replay')S.replay.t=99;if(S.phase==='break'&&user){const b=document.getElementById('brkBtn');b&&b.click();}if(S.phase==='timeout'&&user){const b=document.getElementById('subGo');b&&b.click();}
  if(!['live','inbound','dead','ft'].includes(S.phase)){pv.clear();continue;}
  for(const p of g.players){const b=p.A.body,P=b.P,D=b.D,a=p.A.an,k=a.k;let q=pv.get(p);const cur=[];for(const h of [0,1]){const f=h?20:16,t=f+1;rot(D,f,0,-b.c.ankleY,-.075*k);cur.push(P[t*3],P[t*3+1]-b.c.toeY,P[t*3+2],P[f*3]+O[0],P[f*3+1]+O[1],P[f*3+2]+O[2]);}
   if(q&&q.ph===S.phase){R.pn++;R.sw+=a.switches-q.sw;const U=user&&p===g.ctrl;const key=(U?'U ':'')+(p.action||p.A.mode)+':'+(a.act?a.act.name:a.db.clips[a.db.cid[a.f|0]].n);const sp=Math.hypot(P[0]-q.P0,P[2]-q.P2)*60;const mk=(p.action?'A':p.A.mode)+(sp<.3?' 站':sp<1.5?' 慢':sp<3.5?' 中':' 快');const M=R.m[mk]=R.m[mk]||[0,0,0,0];M[0]++;R.te=(R.te||0)+Math.hypot(a.sim.vx-a.vx,a.sim.vz-a.vz);M[1]+=a.switches-q.sw;
    for(const h of [0,1]){if(a.feet[h].st&&!q.st[h]){R.st++;M[3]++;const w=q.lk[h]?'鎖破':q.cn[h]?'其他':'落地';R.sty=R.sty||{};R.sty[w]=(R.sty[w]||0)+1;const z=a.feet[h].st;R.std=R.std||new Array(10).fill(0);}q.lk[h]=a.feet[h].lock;q.cn[h]=a.feet[h].con;q.st[h]=!!a.feet[h].st;let v=9;for(const o of [0,3]){const i0=h*6+o;if(cur[i0+1]<.018&&q.c[i0+1]<.018)v=Math.min(v,Math.hypot(cur[i0]-q.c[i0],cur[i0+2]-q.c[i0+2])*60);}
     if(v<9){R.n++;if(U)R.u.n++;R.hist[Math.min(11,Math.floor(v/.25))]++;{const F=a.feet[h],c=F.con?(F.lock?'鎖住':F.st?'補步':'未鎖'):(a.act&&a.act.air?'空中':'擺盪');const o=R.cat[c]=R.cat[c]||[0,0,0];o[0]++;if(v>.35){o[1]++;o[2]+=v/60;}}if(v>.35){R.sl++;M[2]+=v/60;R.d+=v/60;if(U){R.u.sl++;R.u.d+=v/60;}if(v>.9)R.sl2++;R.by[key]=(R.by[key]||0)+v/60;q.s[h]+=v/60;q.k[h]=key;continue;}}
     if(q.s[h]>.05)R.lens.push([+q.s[h].toFixed(2),q.k[h],p.name,+R.t.toFixed(1)]);q.s[h]=0;}}
   if(!q){q={s:[0,0],k:['',''],st:[0,0],lk:[0,0],cn:[0,0]};pv.set(p,q);}q.c=cur;q.ph=S.phase;q.sw=a.switches;q.P0=P[0];q.P2=P[2];}}return 1;}'''
OUT = '()=>{const R=__sr;R.lens.sort((a,b)=>b[0]-a[0]);return {...R,by:Object.entries(R.by).sort((a,b)=>b[1]-a[1]).slice(0,30).map(x=>[x[0],+x[1].toFixed(1)]),L:R.lens.length,lens:R.lens.slice(0,30)}}'
async def run(mins, seed, user=0, mm=None, port=None):
    async with G(port=port or 8180 + seed % 20, q=('manual&fast&pr=.3&norender&botinput' if user else 'auto&manual&fast&pr=.3&norender&q=300'), size=(300, 200)) as g:
        if mm: await g.ev('(m)=>Object.assign(window.MM,m)', mm)
        await g.ev(f'()=>{{let s={seed}*7919;Math.random=()=>{{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}};}}')
        if user: await g.ev('()=>{__g.newGame();}')
        for i in range(round(mins*6)): await g.ev(JS, [600, user])
        r = await g.ev(OUT); m = r['t'] / 60
        print(mm or '', '貼地格', r['n'], '滑 %.2f%% 明顯 %.2f%%' % (100*r['sl']/r['n'], 100*r['sl2']/r['n']), '每人每分鐘滑 %.2f m' % (r['d']/10/m), '換片段 %.2f/s' % (r['sw']/(r['pn']/60)), '補步 %.2f/s' % (r['st']/(r['pn']/60)), '踩地滑 %.2f m' % (sum(v[2] for k, v in r['cat'].items() if k in ('鎖住', '補步', '未鎖'))/10/m), '跟隨差 %.2f' % (r['te']/r['pn']), ('操控者滑 %.2f%% %.2f m/分' % (100*r['u']['sl']/max(1, r['u']['n']), r['u']['d']/m)) if user else '', g.err[:1], flush=True); return r
async def main():
    mins = float(sys.argv[1]); seed = int(sys.argv[2]); user = int(sys.argv[3]) if len(sys.argv) > 3 else 0
    for mm in (json.loads(sys.argv[4]) if len(sys.argv) > 4 else [None]): r = await run(mins, seed, user, mm)
    print(r['hist']); print('滑最多：', r['by']); print('最長：', r['L'], r['lens']); print('補步原因', r.get('sty')); print('類別 [格,滑格,公尺]：', {k: [v[0], v[1], round(v[2], 1)] for k, v in r['cat'].items()}); print('狀態 人格數,換片段,滑公尺,補步：', sorted([(k, v[0], round(v[1]/(v[0]/60), 2), round(v[2], 1), round(v[3]/(v[0]/60), 2)) for k, v in r['m'].items()], key=lambda x: -x[1])[:22])
if __name__ == '__main__': asyncio.run(main())
