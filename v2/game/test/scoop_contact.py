"""Measure support through the airborne exchange. Add --mesh for garment contact."""
from play import G
from hand_surface import HAND_SURFACE
import asyncio,sys,json,math
from pathlib import Path
DRILL=(Path(__file__).resolve().parents[1]/'tools/athletes/drills.js').read_text()
JS="""sid=>{
 const g=__g,p=g.roster[+(sid>=100)].find(q=>q.num===sid%100),rows=[];
 """+DRILL+HAND_SURFACE+"""
 let first=-1,checked=0;const hits=[];
 const mark=drill(g,sid,'clutch',(p,guard,f)=>{
   if(typeof sample==='function' && (p.action==='layup'||p.A.an.act?.layup||p.jy>.03)){
     g.render(1/60);
     checked++;
     const n=sample(p).self;
     if(n)hits.push([f,n]);
   }
   if(!p.clutched||p.released||!p.A.an.act?.scoop)return;
   const A=p.A,b=A.body,ball=g.ball.pos,P=b.P;
   if(first<0)first=f;
   const support=[];
   for(let h=0;h<2;h++){
     const j=h?13:9,Q=new T.Quaternion().fromArray(b.D,j*4);
     const norm=new T.Vector3(0,-1,0).applyQuaternion(Q);
     const palm=new T.Vector3().fromArray(A.palm(h,[0,0,0]));
     const r=ball.clone().sub(palm),d=fingerDistance(h,ball);
     const upper=[0,1,2].map(i=>P[(j-1)*3+i]-P[(j-2)*3+i]);
     support.push({upper,gap:d.near*1000,far:d.far*1000,face:norm.dot(r.clone().normalize()),dy:r.y,
      wrist:Q.toArray(),local:r.clone().applyQuaternion(Q.clone().invert()).toArray(),palm:palm.toArray(),r:r.length()});
   }
   const body=ball.clone().sub(new T.Vector3().fromArray(P,9));
   rows.push({f:f-first,body:body.toArray(),ball:ball.toArray(),support,hand:A.an.act.scoopHand});
 });
 return {sid,mark,rows,checked,hits}
}"""
async def main():
    async with G(port=8764,q='manual&fast&norender&botinput&seed=7',size=(580,320)) as game:
        reports=[]
        mesh='--mesh' in sys.argv
        if mesh:
            from pair_court import JS as probe_js,probe
            await game.ev(probe_js.replace('window.live=N=>{','window.scoopTest='+JS+';window.live=N=>{'),probe())
        for sid in await game.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)'):
            r=await game.ev('sid=>scoopTest(sid)' if mesh else JS,sid);rows=r['rows']
            assert rows and r['mark']['release']>0 and not game.err
            reports.append(r)
            verify(r)
            gaps=[min(v['gap'] for v in q['support']) for q in rows]
            print(sid,len(rows),round(min(gaps),2),round(max(gaps),2),flush=True)
            if mesh:print('mesh',sid,r['checked'],r['hits'],flush=True)
            if len(sys.argv)>1 and not sys.argv[1].startswith('--'):
                Path(sys.argv[1]).write_text(json.dumps(reports))
        assert len(reports)==20
        if mesh:
            for r in reports:
                assert r['checked']>=len(r['rows']) and not r['hits'],(r['sid'],r['hits'])

def verify(report):
    rows=report['rows']
    sid=report['sid']
    # A supported ball still needs a visible pull-back and second lift.
    # Measure against the chest so the jump cannot supply either motion.
    y=[v['body'][1] for v in rows]
    low=y.index(min(y))
    assert max(y[:low+1])-y[low]>.25 and y[-1]-y[low]>.28,(sid,y)
    changes=0
    for v in rows:
        grip=v['support'][v['hand']]
        assert min(h['gap'] for h in v['support'])>=-.1,(sid,v)
        assert grip['far']<6 and grip['face']>.60 and grip['r']<.21,(sid,v)
    for a,b in zip(rows,rows[1:]):
        changes+=a['hand']!=b['hand']
        assert math.dist(a['body'],b['body'])<.115,(sid,a,b)
        for first,last in zip(a['support'],b['support']):
            # Guide wrist continuity alone misses an elbow flipping to
            # the other side of the shoulder-to-wrist line in one tick.
            elbow=60*math.dist(first['upper'],last['upper'])
            assert elbow<12,(sid,elbow,a['f'],b['f'])
            dot=sum(x*y for x,y in zip(first['wrist'],last['wrist']))
            angle=2*math.degrees(math.acos(min(1,abs(dot))))
            assert angle<50,(sid,angle,a,b)
    # All of these drills request the switch on the first airborne tick.
    assert changes==1 and rows[-1]['support'][rows[-1]['hand']]['dy']>.08,sid

if __name__=='__main__':asyncio.run(main())
