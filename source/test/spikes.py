# 資料裡的尖峰：相鄰兩格關節角度突然跳（度／格），骨盆方向突然翻   spikes.py [門檻=30]
from play import *
JS = '''(TH)=>{const db=__g.db,NB=22,o=[],a={L:new Float32Array(NB*4),h:new Float32Array(3)},b={L:new Float32Array(NB*4),h:new Float32Array(3)};const nm=['骨盆','腰','胸','上胸','脖子','頭','左肩','左上臂','左前臂','左手','右肩','右上臂','右前臂','右手','左大腿','左小腿','左腳','左腳尖','右大腿','右小腿','右腳','右腳尖'];
 for(const c of db.clips){for(let f=c.s;f<c.e-1;f++){db.sample(f,false,a);db.sample(f+1,false,b);for(let j=0;j<NB;j++){let d=0;for(let k=0;k<4;k++)d+=a.L[j*4+k]*b.L[j*4+k];const g=2*Math.acos(Math.min(1,Math.abs(d)))*57.3,arm=j>=6&&j<=13,lim=arm?TH*1.9:j===17||j===21?TH*1.6:TH;if(g>lim)o.push([c.n,f-c.s,nm[j],Math.round(g)]);}const y=(db.X[(f+1)*db.C+71]-db.X[f*db.C+71])/10000,w=Math.abs(Math.atan2(Math.sin(y),Math.cos(y)))*57.3;if(w>14)o.push([c.n,f-c.s,'方向',Math.round(w)]);}}
 return o;}'''
async def main():
    async with G(q='auto&manual&fast&pr=.5&norender&seed=5', size=(300, 200)) as g:
        r = await g.ev(JS, float(sys.argv[1]) if len(sys.argv) > 1 else 30); import collections; C = collections.defaultdict(list)
        for n, f, j, d in r: C[n].append((f, j, d))
        print('有尖峰的片段', len(C), '共', len(r))
        for n, L in sorted(C.items(), key=lambda x: -max(y[2] for y in x[1])): print(n, len(L), sorted(L, key=lambda x: -x[2])[:7])
asyncio.run(main())
