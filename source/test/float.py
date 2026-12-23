# 會不會飄：量「離地最近的那隻腳」在地上滑多快（滑步）、兩腳都離地太久（懸空）、跳起來的滯空時間合不合理
# float.py 分鐘 [user=1 用隨機搖桿操控] [種子]
from play import *
JS = '''([N,user])=>{const g=__g,S=g.S,W=window,I=g.inp;const R=W.__fl=W.__fl||{n:0,sk:0,sk2:0,hov:0,by:{},hby:{},jumps:[],ex:[],sum:0,spd:[],ks:{},t:0};const pv=W.__fp=W.__fp||new Map();
 for(let i=0;i<N;i++){ if(user&&i%45===0){const a=Math.random()*6.283,on=Math.random()<.75;I.x=on?Math.cos(a):0;I.z=on?Math.sin(a):0;I.mag=on?(Math.random()<.3?.5:1):0;I.sprintHeld=Math.random()<.35;if(Math.random()<.10)I.b4Down=true;if(Math.random()<.06)I.b2Down=true;if(Math.random()<.10){I.b1Down=true;I.b1=true;}else if(I.b1){I.b1=false;I.b1Up=true;}}
  g.tick(1);R.t+=1/60;if(S.phase==='intro')S.introT=99;if(S.phase==='replay')S.replay.t=99;if(S.phase==='break'&&user){const b=document.getElementById('brkBtn');b&&b.click();}if(S.phase==='timeout'&&user){const b=document.getElementById('subGo');b&&b.click();}
  if(!['live','inbound','dead','ft'].includes(S.phase)){pv.clear();continue;}
  for(const p of g.players){const b=p.A.body,P=b.P,a=p.A.an;let q=pv.get(p);const an=a.act,key=(p===g.ctrl&&user?'U ':'')+(p.action||p.A.mode)+':'+(an?an.name:a.db.clips[a.db.cid[a.f|0]].n);
   const H=[],V=[];for(const h of [0,1]){const f=h?20:16,t=f+1;const yt=P[t*3+1]-b.c.toeY,ya=P[f*3+1]-b.c.ankleY;const toe=yt<=ya+.01;H.push(Math.min(yt,ya));if(q){const vT=Math.hypot(P[t*3]-q.P[t*3],P[t*3+2]-q.P[t*3+2])*60,vA=Math.hypot(P[f*3]-q.P[f*3],P[f*3+2]-q.P[f*3+2])*60;V.push(Math.min(vT,vA));}}
   if(q&&q.ph===S.phase){const rv=Math.hypot(P[0]-q.P[0],P[2]-q.P[2])*60;R.n++;const low=[0,1].filter(h=>H[h]<.028);if(low.length){let m=9;for(const h of low)m=Math.min(m,V[h]);R.sum+=m/60;if(m>.30&&rv>.25){R.sk++;R.by[key]=(R.by[key]||0)+1;R.ks[key]=(R.ks[key]||0)+m/60;if(m>.8){R.sk2++;q.run=(q.run||0)+1;if(q.run===5&&R.ex.length<600)R.ex.push([+m.toFixed(2),key,+R.t.toFixed(2),p.name,+rv.toFixed(1)]);}else q.run=0;}else q.run=0;q.air=0;}
     else{q.air=(q.air||0)+1;const fly=p.jy>.05||(an&&an.air)||a.pin||p.fallen||['fall','getup','dive','hang'].includes(p.action);if(!fly&&q.air>14){R.hov++;R.hby[key]=(R.hby[key]||0)+1;}}
     // 跳躍：離地到落地的時間、骨盆升高多少
     if(an&&an.air&&!a.pin){if(!q.j){q.j={t:0,y0:P[1],m:P[1],k:key,hang:0};}q.j.t+=1/60;q.j.m=Math.max(q.j.m,P[1]);if(p.action==='hang')q.j.hang=1;}else if(q.j){if(a.pin||p.action==='hang'){q.j=null;}else{const h=q.j.m-Math.min(q.j.y0,P[1]+.0);if(!q.j.hang)R.jumps.push([q.j.k,+q.j.t.toFixed(2),+h.toFixed(2),+(q.j.t/Math.sqrt(8*Math.max(.02,h)/9.81)).toFixed(2)]);q.j=null;}} }
   if(!q){q={P:new Float32Array(132)};pv.set(p,q);}q.P.set(P.subarray(0,132));q.ph=S.phase;}}
 return 1;}'''
async def main():
    mins = float(sys.argv[1]) if len(sys.argv) > 1 else 5; user = int(sys.argv[2]) if len(sys.argv) > 2 else 0; seed = int(sys.argv[3]) if len(sys.argv) > 3 else 1
    async with G(port=8180 + seed % 20, q=('manual&fast&pr=.3&norender&botinput' if user else 'auto&manual&fast&pr=.3&norender&q=300'), size=(300, 200)) as g:
        await g.ev(f'()=>{{let s={seed}*7919;Math.random=()=>{{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;}};}}')
        if user: await g.ev('()=>{__g.newGame();}')
        for i in range(round(mins * 6)): await g.ev(JS, [600, user])
        r = await g.ev('()=>{const R=__fl;const T=(o,n)=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,n);R.ex.sort((a,b)=>b[0]-a[0]);const J={};for(const [k,t,h,r] of R.jumps){const o=J[k]=J[k]||[0,0,0,0];o[0]++;o[1]+=t;o[2]+=h;o[3]+=r;}return {n:R.n,sk:R.sk,sk2:R.sk2,hov:R.hov,avg:R.sum/(R.n/60),by:T(R.by,30),ks:T(R.ks,14),hby:T(R.hby,14),ex:R.ex.slice(0,24),J:Object.entries(J).map(([k,o])=>[k,o[0],+(o[1]/o[0]).toFixed(2),+(o[2]/o[0]).toFixed(2),+(o[3]/o[0]).toFixed(2)]).sort((a,b)=>b[4]-a[4]).slice(0,40)}}')
        print('人次格', r['n'], '滑步(>0.3m/s) %.2f%%' % (100 * r['sk'] / r['n']), '明顯滑(>0.8) %.2f%%' % (100 * r['sk2'] / r['n']), '懸空 %.2f%%' % (100 * r['hov'] / r['n']), '平均滑速 %.3f m/s' % r['avg'])
        print('滑步最多：', [(k, v) for k, v in r['by']]); print('滑最遠(公尺)：', [(k, round(v, 1)) for k, v in r['ks']]); print('懸空：', r['hby']); print('最快：', r['ex']); print('跳躍 名稱,次數,滯空秒,高度,時間比(1=合理)：'); [print('  ', x) for x in r['J'] if x[1] > 0][:0]; print(r['J']); print(g.err[:2])
asyncio.run(main())
