"""Evaluate both power finishes per player with the live skin and moving rim."""
from pathlib import Path
from rim_contact import SCRIPT, PROBE
from play import G
import asyncio,sys,json

TEST=(SCRIPT.replace('([hz,angle,style]) => { const n=150;', '([n,forced,hz,angle,style,side]) => {')
 .replace('g.startPractice(false);','g.startPractice(false);g.S.attack=[side,-side];')
 .replace('delete p.sid;', 'delete p.sid;delete p.forceDK;delete p.forceMake;delete p.forceHang;')
 .replace("p.forceDK='dD'","p.forceDK=forced")
 .replace('const stats={arm','const stats={samples:[],arm')
 .replace('Math.max(stats.gap,...d)','Math.max(stats.gap,dk.two?Math.max(...d):d[dk.hand])')
 .replace('if(Math.min(...d)<.01)',"""if(dk && !stats.contact && !dk.hk && p.A.fixU>.71){
     const v=vec=>[vec.x-rim.x,vec.y-rim.y,vec.z];
     const q=k=>v(point(k));
     const vec=A=>A.map(x=>+x.toFixed(3));
     stats.contact={hands:(dk.two?[0,1]:[dk.hand]).map(skinGap),arm:[elbow(7),elbow(11)],p:vec([dk.dir.x,dk.dir.z,...v(b),...q(7),...q(9),...q(11),...q(13)])};
    }
    if(dk && ((Math.min(...d)<0 || gap(b.x,b.y,b.z)<.12) && stats.samples.length<5))stats.samples.push([p.A.fixU,dk.t,b.y-rim.y,b.x-rim.x,b.z,...d]);
    if(Math.min(...d)<.01)"""))
async def run(g,ids=None,clips=('gd6','dD7'),hz=60,angle=2.4,side=1):
 if ids is None:ids=await g.ev('()=>__g.roster.flat().map(p=>p.num+100*p.team)')
 out=[]
 for sid in ids:
    for clip in clips:
        style='swing2' if clip=='gd6' else 'swing1'
        if clip=='dD':
            style=await g.ev("id=>__g.db.by['dD'+id].j.two?'swing2':'swing1'",sid)
        result=await g.ev(TEST,[sid,clip,hz,angle,style,side])
        s=result['stats']
        ok=(result['through'] and result['hang'] and not result['nan'] and s['arm']>=0 and
            s['ball']>0 and s['grip'] and s['gap']<.006)
        result.update(sid=sid,clip=clip,ok=bool(ok))
        out.append(result)
        if not ok:print(sid,clip,*(round(s[k]*1000,1) for k in ('arm','ball','gap')),s.get('at'),s.get('contact',{}).get('hands'),flush=True)
 return out
# A straight-on tomahawk in the studio has a different approach and
# release from the diagonal controller cases. Include the release frame
# itself, before the first pendulum step, for both dominant arms.
async def straight_release(g):
 source=(Path(__file__).resolve().parents[1]/'tools/athletes/drills.js').read_text()
 probe="""sid=>{
 const g=__g,p=g.roster[1].find(v=>v.num===sid-100),b=g.ball.pos;
 let rim,hang=false;
 """+source+PROBE+"""
 const take=drill(g,sid,'tom',player=>{
   if(!player.dunk || player.dunk.t>.1)return;
   rim=player.dunk.rim;
   hang=player.action==='hang';
   sample();
 });
 return [take,stats];
 }"""
 for sid in (102,125):
    take,stats=await g.ev(probe,sid)
    assert take['release']>0 and take['release']==take['hang'],take
    assert 0<=stats['arm']<.03 and stats['ball']>0,stats
    print(sid,take['clip'],'forearm clearance (mm)',round(1000*stats['arm'],2))

async def main():
 async with G(q='manual&fast&pr=.45&botinput&norender&seed=7',size=(640,320)) as g:
    rows=await run(g)
    if '--both' in sys.argv:
        from dunk_frame import CLIPS
        rows+=await run(g,clips=['dD'],ids=CLIPS)
        rows+=await run(g,angle=-2.4,side=-1)
    # Taipei #0 used to sweep the heel of his left hand through the near
    # edge for one step, between releasing the ball and closing his grip.
    if '--sweep' in sys.argv:
        for hz,z in [(30,2.4),(120,2.4),(60,0),(60,-3.6),(60,3.6)]:
            rows+=await run(g,ids=[0,7,150],clips=['gd6'],hz=hz,angle=z)
        await straight_release(g)
    print(len(rows),'tested')
    assert all(r['ok'] for r in rows) and not g.err
if __name__=='__main__':asyncio.run(main())
