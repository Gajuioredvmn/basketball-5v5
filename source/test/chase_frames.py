"""追魂鍋：偶爾掉一格的 60、72、90 Hz 手機。掉格那一張會做兩次物理更新，火鍋可能發生在第一次，畫面看到的是球已經飛開一步之後；
所以量「手碰到球那一刻」的距離（touchGap），不是那一張畫面結束時的距離。CLUBS=0,1 VIEW=844,390、2,3／915,412、4,5／932,430"""
import asyncio,os,sys,math,json,itertools
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from chase_block import DRIVE,SWAP,G,START,SEED
# Reproduce intermittent 60, 72 or 90 Hz pictures with a dropped
# refresh during the plant/press and a return to full rate in flight.
new=DRIVE.replace('b=g.ball,dt=1/hz;', 'b=g.ball;let dt=1/hz,time=0;')
new=new.replace("    const step=g.CIN.p?g.cineStep(dt):dt;", """    const nearButton=press>=0 && f-press<=16;
    const panel=1/hz;
    dt=((nearButton && (f-press===1 || f-press===6 || f-press===13))? 2 :
       f%13===7 ? 2 : 1)*panel;
    time+=dt;
    const step=g.CIN.p?g.cineStep(dt):dt;
    window.SUB=Math.ceil(step/.0225);""")
new=new.replace('advance=(u-path)*hz','advance=(u-path)/step').replace('return {recovery,support','window.SUB=1;return {time,recovery,support')
new=new.replace('contact:mm(impact()),','contact:mm(impact()),touch:mm(b.shot?.touchGap??impact()),steps:window.SUB,ball:mm(Math.hypot(b.vel.x,b.vel.y,b.vel.z)*step),')
assert 'touch:mm' in new and 'let dt=' in new and 'window.SUB=Math' in new
async def run():
 os.environ['INIT']=SEED
 view=tuple(map(int,os.getenv('VIEW','915,412').split(',')))
 rat=tuple(map(int,os.getenv('RATES','60,72,90').split(',')))
 slots=tuple(map(int,os.getenv('SLOTS','4,17').split(',')))
 touch=os.getenv('TOUCH','1')=='1'
 pad='PAD' in os.environ
 flags='manual&fast&pr=.75&norender&seed=7'+('&touchin' if touch else '')+('' if pad else '&botinput')
 rows=[];flagsBad=[]
 async with G(port=9312,size=view,q=flags)as game:
  assert (await game.ev(START))[0]=='live'
  await game.pg.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=120000)
  for idx in slots:
   await game.ev(SWAP,idx)
   try:
    plays=[('dribble',1.9,.45,0),('gather',3.2,.58,0),('pull',2.72,-.44,-.4),('baseline',2.4,.32,.47)]
    opts=[(h,s,p,43,t,l,a,True)for h,(p,t,l,a),s in itertools.product(rat,plays,(1,-1))]
    if pad:opts=[(h,s,'stick',43,3.0,.54,.11,u==1,u,cut)for h,s,u,cut in itertools.product(rat,(1,-1),(.52,1),(False,True))]
    for params in opts:
     row=await game.ev(new,params)
     rows.append(row)
     fail=[]
     if not row['pre'] or not row['pre'][2] or row.get('action')!='block': fail.append('press')
     if row['v0']>1450 and (not row.get('off') or row['off']['speed']<0 or row['back']>24):fail.append('jump')
     if row['tip']:
      t=row['tip']; away=t['contact']-t['touch']
      if not 117<=t['touch']<=125 or away>t['ball']+6 or t['steps']<2 and abs(away)>6 or row['overlap']>3 or row['blk']!=row['team'] or row['fga']!=row['blk']:fail.append('tip')
     if row['play'] in ('dribble','baseline','stick') and row['blk']:fail.append('fake')
     if row['play']!='baseline' and min(row['glass'],row['steel'])<-1: fail.append('backboard')
     if row['armDepth']>3:fail.append('arm')
     if fail:flagsBad.append([idx,*params,fail])
     print(json.dumps(dict(row,fail=fail),separators=(',',':')),flush=True)
   finally:await game.ev(SWAP,idx)
  assert not game.err,game.err
 print('variable clocks',len(rows),'trails',sum(t['gap']>0 for t in rows),'back',max(t['back']for t in rows),'blocks',sum(t['blk'] for t in rows),'flagged',flagsBad)
 assert not flagsBad
asyncio.run(run())
