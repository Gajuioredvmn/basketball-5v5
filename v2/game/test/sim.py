# 不畫圖跑完整場：檢查流程、得分、犯規、動作使用次數、瞬移、抖動
from play import *
JS = '''async (N)=>{ const g=__g, S=g.S, W=window; const st=W.__st=W.__st||{act:{},tele:[],spin:[],ballgap:[],t:0,ph:{},stuck:0,maxstuck:0,err:null};
 const prev=new Map(); for(let i=0;i<N;i++){ try{ g.tick(1);}catch(e){ st.err=(e.stack||String(e)).slice(0,900); break; } st.t+=1/60; st.ph[S.phase]=(st.ph[S.phase]||0)+1/60;
  for(const p of g.players){ const a=p.A.an; const q=prev.get(p); const P=p.A.body.P; if(q){ const d=Math.hypot(P[0]-q.x,P[2]-q.z), dy=Math.abs(P[1]-q.y); if((d>.22||dy>.16)&&S.phase===q.ph&&st.tele.length<60) st.tele.push([+st.t.toFixed(2),p.name,+d.toFixed(2),+dy.toFixed(2),p.action,q.act,a.act?a.act.name:a.db.clips[a.db.cid[a.f|0]].n,S.phase]); }
   prev.set(p,{x:P[0],y:P[1],z:P[2],ph:S.phase,act:p.action}); if(p.action&&(!q||q.act!==p.action)){ const k=p.action+':'+(a.act?a.act.name:a.ov?a.ov.name:''); st.act[k]=(st.act[k]||0)+1; } }
  if(g.ball.state==='held'){ const b=g.ball.holder.A.bl; const P=g.ball.holder.A.body.P; const d=Math.hypot(b.x-P[0],b.z-P[2]); if(d>1.25&&st.ballgap.length<30) st.ballgap.push([+st.t.toFixed(2),g.ball.holder.name,+d.toFixed(2),b.m,g.ball.holder.action,S.phase]); }
  if(S.phase==='over') break; }
 return JSON.stringify({err:st.err,t:+st.t.toFixed(0),ph:S.phase,q:S.quarter,cl:+S.clock.toFixed(1),sc:S.score,phs:Object.fromEntries(Object.entries(st.ph).map(([k,v])=>[k,+v.toFixed(0)])),act:st.act,tele:st.tele,ballgap:st.ballgap,stats:S.stats,fk:S.fk,v3:S.v3,d3:S.d3}); }'''
async def main():
    q = sys.argv[1] if len(sys.argv) > 1 else '60'; n = int(sys.argv[2]) if len(sys.argv) > 2 else 60
    async with G(q=f'auto&manual&fast&pr=.5&norender&q={q}', size=(600, 300)) as g:
        t = time.time(); r = None
        for i in range(n):
            r = json.loads(await g.ev(JS, 600)); 
            if r['err'] or r['ph'] == 'over': break
        print('real', round(time.time() - t, 1)); L = await g.ev('(window.__log||[])'); sh = await g.ev('(window.__shots||[])')
        print({k: r.get(k) for k in ('err', 't', 'ph', 'q', 'cl', 'sc', 'phs', 'fk', 'v3', 'd3')}); print('ACT', json.dumps(r['act'], ensure_ascii=False)); print('TELE', len(r['tele']), r['tele'][:14]); print('GAP', r['ballgap'][:10]); print('STATS', r['stats']); import collections; c = collections.defaultdict(lambda: [0, 0])
        for x in sh: c[x['k'] + ('3' if x['d'] > 7.2 and x['k'] == 'jump' else '')][0] += 1; c[x['k'] + ('3' if x['d'] > 7.2 and x['k'] == 'jump' else '')][1] += x['res'] == 'in'
        print('SHOTS', dict(c)); mm = [x for x in sh if x['make'] != (x['res'] == 'in')]; print('進球判定與實際不符', len(mm), '/', len(sh), mm[:12]); print('平均命中率', {k: round(sum(x['p'] for x in sh if x['k'] == k) / max(1, sum(x['k'] == k for x in sh)), 2) for k in set(x['k'] for x in sh)}, '防守距離', [x['cd'] for x in sh][:40]); print('\n'.join(L[:int(sys.argv[3]) if len(sys.argv) > 3 else 60]))
if __name__ == "__main__": asyncio.run(main())
