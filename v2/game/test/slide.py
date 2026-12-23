# 全場檢查：貼地的腳有沒有滑（每一格量腳尖位移）、關節有沒有抖
from play import *
JS = '''async (N)=>{ const g=__g,S=g.S,W=window; const st=W.__sl=W.__sl||{t:0,con:0,sl:0,by:{},worst:[],jerk:[],jn:0}; const pv=W.__pv=W.__pv||new Map(); const D2=180/Math.PI;
 for(let i=0;i<N;i++){ g.tick(1); st.t+=1/60; if(!['live','inbound','dead','ft'].includes(S.phase)) { pv.clear(); continue; }
  for(const p of g.players){ const b=p.A.body,P=b.P,a=p.A.an,D=b.D; let q=pv.get(p); if(q&&q.ph===S.phase){ for(const t of [17,21]){ const y=P[t*3+1]-b.c.toeY, y0=q.P[t*3+1]-b.c.toeY, F=a.feet[t===21?1:0]; if(F.con&&q.con[t===21?1:0]&&y<.012&&y0<.012){ const v=Math.hypot(P[t*3]-q.P[t*3],P[t*3+2]-q.P[t*3+2])*60; st.con++; if(v>.35){ st.sl++; const k=(p.action||p.A.mode)+':'+(a.act?a.act.name:a.db.clips[a.db.cid[a.f|0]].n); st.by[k]=(st.by[k]||0)+1; if(v>2.4)(st.wc=st.wc||[]).push(k);if(v>1.2&&st.worst.length<4000) st.worst.push([+v.toFixed(1),k,+st.t.toFixed(2),p.name]); } } }
    // 關節角速度突變
    for(const k of [0,3,5,7,8,11,12,14,15,18,19]){ const dot=Math.abs(D[k*4]*q.D[k*4]+D[k*4+1]*q.D[k*4+1]+D[k*4+2]*q.D[k*4+2]+D[k*4+3]*q.D[k*4+3]); const an=2*Math.acos(Math.min(1,dot))*D2; st.jn++; if(an>32) st.jerk.push([+an.toFixed(0),k,p.action,a.act?a.act.name:'',+st.t.toFixed(2),p.name,p.A.mode+'/'+a.db.clips[a.db.cid[a.f|0]].n]); } }
   if(!q){q={P:new Float32Array(132),D:new Float32Array(176)};pv.set(p,q);} q.P.set(P.subarray(0,132)); q.D.set(D.subarray(0,176)); q.ph=S.phase; q.con=[a.feet[0].con,a.feet[1].con]; } }
 st.worst.sort((a,b)=>b[0]-a[0]); st.worst.length=Math.min(st.worst.length,400); st.jerk.sort((a,b)=>b[0]-a[0]); const jk=st.jerk.length; const H=(f)=>{const o={};for(const x of st.jerk){const k=f(x);o[k]=(o[k]||0)+1;}return Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,26);}; const V={};for(const w of st.wc||[])V[w]=(V[w]||0)+1; return JSON.stringify({jbone:H(x=>x[1]),jclip:H(x=>(x[2]||'')+':'+(x[3]||x[6])),jcb:H(x=>x[1]+' '+(x[2]||'')+':'+(x[3]||x[6])),big:Object.entries(V).sort((a,b)=>b[1]-a[1]).slice(0,24),t:st.t,con:st.con,sl:st.sl,pct:+(st.sl/st.con*100).toFixed(2),by:Object.entries(st.by).sort((a,b)=>b[1]-a[1]).slice(0,22),worst:st.worst.slice(0,14),jn:st.jn,jk,jerk:st.jerk.slice(0,16)}); }'''
async def main():
    async with G(q='auto&manual&fast&pr=.3&norender&q=120', size=(300, 200)) as g:
        for i in range(int(sys.argv[1]) if len(sys.argv) > 1 else 12): r = json.loads(await g.ev(JS, 600))
        for k, v in r.items(): print(k, json.dumps(v, ensure_ascii=False))
asyncio.run(main())
