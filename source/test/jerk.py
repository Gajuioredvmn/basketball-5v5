from play import *
JS = '''async (N)=>{ const g=__g,S=g.S,W=window; const D2=180/Math.PI; const pv=W.__pv2=W.__pv2||new Map(), out=W.__jo=W.__jo||[];
 for(let i=0;i<N;i++){ g.tick(1); W.__tt=(W.__tt||0)+1/60; for(const p of g.players){ const A=p.A,D=A.body.D,P=A.body.P; let q=pv.get(p); const st=[p.action,A.bl.on?A.bl.m:'-',A.bl.fly?1:0,A.hand,[+A.rw[0].toFixed(2),+A.rw[1].toFixed(2)],A.reach.map(r=>r?+r.w.toFixed(2):0).join('/'),A.an.ov?A.an.ov.name+A.an.ov.w.toFixed(2):'',A.an.act?A.an.act.name:'',+A.holdW.toFixed(2),A.an.switches,A.an.feet.map(f=>(f.con?'C':'-')+(f.lock?'L':'-')+f.ox.toFixed(2)+','+f.oz.toFixed(2)+','+f.oy.toFixed(2)).join(' | '),+A.an.drop.toFixed(3),+A.an.lift.toFixed(2),A.an.db.clips[A.an.db.cid[A.an.f|0]].n,+(A.an.f-A.an.db.clips[A.an.db.cid[A.an.f|0]].s).toFixed(1)];
   if(q&&q.ph===S.phase) for(const k of (W.__legs?[14,15,18,19]:[7,8,11,12])){ const dot=Math.abs(D[k*4]*q.D[k*4]+D[k*4+1]*q.D[k*4+1]+D[k*4+2]*q.D[k*4+2]+D[k*4+3]*q.D[k*4+3]); const an=2*Math.acos(Math.min(1,dot))*D2; if(an>(W.__legs?34:60)&&out.length<4000) out.push([+an.toFixed(0),k,+W.__tt.toFixed(2),p.name,JSON.stringify(q.st),JSON.stringify(st), [7,8,9,11,12,13].includes(k+1)?[+(P[(k+1)*3]-q.P[(k+1)*3]).toFixed(2),+(P[(k+1)*3+1]-q.P[(k+1)*3+1]).toFixed(2),+(P[(k+1)*3+2]-q.P[(k+1)*3+2]).toFixed(2)]:0]); }
   if(!q){q={P:new Float32Array(132),D:new Float32Array(176)};pv.set(p,q);} q.P.set(P.subarray(0,132)); q.D.set(D.subarray(0,176)); q.ph=S.phase; q.st=st; } } return JSON.stringify(out); }'''
async def main():
    async with G(q='auto&manual&fast&pr=.3&norender&q=120', size=(300, 200)) as g:
        await g.ev('window.__legs=' + ('1' if len(sys.argv) > 3 else '0'))
        for i in range(int(sys.argv[1]) if len(sys.argv) > 1 else 10): r = json.loads(await g.ev(JS, 600))
        import collections; c = collections.Counter(); print(len(r))
        for x in r: a = json.loads(x[4]); b = json.loads(x[5]); c[(a[0], a[1], b[0], b[1], 'sw' if a[9] != b[9] else '', 'reach' if max(b[4]) > .02 else '')] += 1
        for k, v in c.most_common(20): print(v, k)
        for x in sorted(r, reverse=True)[:int(sys.argv[2]) if len(sys.argv) > 2 else 24]: print(x)
asyncio.run(main())
