"""Check the loose arm, wrist and fingers in the same player drills used by studio.html."""
import asyncio,sys,json,math
from pathlib import Path
from play import G

DRILL=(Path(__file__).resolve().parents[1]/'tools/athletes/drills.js').read_text()
SCRIPT="""sid=>{
 const g=__g,T=g.THREE,p=g.roster[+(sid>=100)].find(v=>v.num===sid%100);
 """+DRILL.replace('++landed>21','++landed>(kind==="set"?115:21)')+"""
 function angles(h){
   const i=h?11:7,{P,D,fp}=p.A.body;
   const v=k=>new T.Vector3().fromArray(P,3*k),upper=v(i+1).sub(v(i)),arm=v(i+2).sub(v(i+1)),
     palm=new T.Quaternion().fromArray(D,4*(i+2)),
     fingers=new T.Vector3(h?-1:1,0,0).applyQuaternion(palm);
   const wrist=v(i+2).sub(v(i));
   return {fp:[...fp[h]],elbow:upper.angleTo(arm)*180/Math.PI,bend:arm.angleTo(fingers)*180/Math.PI,
     curl:[...fp[h].slice(4,8)],wrist:wrist.toArray(),q:palm.toArray()};
 }
 const rows=[],celebrations=[],score=[];
 const shot=drill(g,sid,'set',(p,q,k)=>{
    if(p.A.scoreAge==null)return;
    score.push({k,hand:p.A.scoreHand,age:p.A.scoreAge,follow:!!p.follow,hands:[angles(0),angles(1)],bend:[angles(0).bend,angles(1).bend]});
 });
 const mark=drill(g,sid,'tom',(p,q,k)=>{
    if(!p.dunk||p.dunk.two)return;
    const h=1-p.dunk.hand;
    rows.push({k,t:p.dunk.t,loose:p.A.looseArm===h,weight:p.dunk.balanceWeight,
      hold:p.A.last[h][6],...angles(h)});
 });
 const A=p.A;
 if(A.an.act)A.an.endAct();
 if(A.bl.on)g.releaseBall(p,'dead');
 A.an.ov=null;
 p.action=null;
 const ok=g.sigCeleb(p);
 for(let i=0;i<155 && A.an.ov;i++){
   g.stepActor(p,1/60);
   celebrations.push([angles(0),angles(1)]);
 }
 return {sid,rows,mark,celebrations,ok,score,shot};
}"""
async def main():
    async with G(port=8762,q='manual&fast&norender&botinput&seed=7',size=(580,320)) as game:
        reports=[]
        for sid in await game.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)'):
            r=await game.ev(SCRIPT,sid)
            reports.append(r)
            rows=r['rows']
            print(sid,len(rows),len(r['celebrations']),round(max((v['bend'] for v in rows),default=0),1),sum(v['loose'] for v in rows))
            if len(sys.argv)>1:Path(sys.argv[1]).write_text(json.dumps(reports))
        assert len(reports)==20 and not game.err,game.err
        for r in reports:
            verify(r)

def verify(r):
    mark=r['mark']
    sid=r['sid']
    assert r['ok'] and mark['release']>0 and mark['drop']>mark['release'],sid
    arms=[v for v in r['rows'] if mark['release']-9<=v['k']<mark['drop']]
    hang=[v for v in arms if v['t']>.12]
    assert hang and all(v['loose'] for v in hang),sid
    assert max(v['bend'] for v in hang)<30,sid
    for key in ('elbow','curl'):
        values=[v[key] if key=='elbow' else v[key][-1] for v in arms]
        assert max(values)-min(values)>(12 if key=='elbow' else .05),sid
    # Fingers fan during the backswing, then recover independent of
    # arm orientation. Catch rapid twists even with a straight wrist.
    fan=[v['fp'][12] for v in arms]
    assert max(fan)-min(fan)>.04,sid
    for a,b in zip(arms,arms[1:]):
        dot=sum(x*y for x,y in zip(a['q'],b['q']))
        assert 2*math.degrees(math.acos(min(1,abs(dot))))<25,sid
    assert r['score'] and all(not v['follow'] for v in r['score']),sid
    assert all(max(v['bend'])<33 for v in r['score'] if .3<v['age']<1.2),sid
    hand=r['score'][0]['hand']
    assert hand in (0,1),sid
    near=[v['hands'][hand]['fp'] for v in r['score'] if .12<v['age']<.38]
    late=[v['hands'][hand]['fp'] for v in r['score'] if .56<v['age']<.89]
    assert max(f[12] for f in near)>min(f[12] for f in late)+.025,sid
    for i in (4,7,8,11):
        assert min(f[i] for f in near)+.08<max(f[i] for f in late),sid
    assert len(r['celebrations'])>30,sid
    raised=[v for pair in r['celebrations'][14:-15] for v in pair if v['wrist'][1]>0]
    assert all(v['bend']<44 for v in raised),sid

if __name__=='__main__':asyncio.run(main())
