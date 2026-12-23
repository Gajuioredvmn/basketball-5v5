# 運球中每次換片段的原因與球的狀態：dribwhy.py [秒數=40] [種子=5] [sprint=.5]
from play import *
JS = r'''([T,seed,spr])=>{const g=__g,S=g.S,I=g.inp,db=g.db;let s=seed*7919+1;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};Math.random=R;
 const p=g.ctrl,A=p.A,an=A.an,bl=A.bl,f2=x=>+(+x).toFixed(2),out=[];let n=0,mag=0,tgt=[6,0],mvT=0,sw=an.switches,pre=null;
 const info=()=>{const fi=Math.max(0,Math.min(db.N-1,Math.round(an.f))),c=db.clips[db.cid[fi]];let st=db.bs[fi];if(st<3&&st&&an.mir)st=3-st;let rem=null,to=null;if(db.bs[fi]===3){const v=c.ev[db.be[fi]];rem=f2((c.s+v[2]-fi)/30);to=(v[3]==='R'?1:0)^(an.mir?1:0);}return {c:c.n,f:Math.round(an.f-c.s),len:c.e-c.s,st,rem,to,mir:an.mir,fly:bl.fly,up:bl.up,T:f2(bl.T||0),h:bl.h,bto:bl.to,set:an.set===g.sets.dribR?'R':an.set===g.sets.dribL?'L':'?',hand:A.hand,act:p.action||'-',y:f2(bl.y)};};
 for(let i=0;i<T*60;i++){ if(n--<=0||Math.hypot(tgt[0]-p.pos.x,tgt[1]-p.pos.z)<.8){n=20+R()*110|0;const r=R();if(r<.14)mag=0;else{mag=r<.14+spr*.86?1:.75;tgt=[1.5+R()*10,(R()*2-1)*6.2];}I.sprintHeld=mag===1;}
  const dx=tgt[0]-p.pos.x,dz=tgt[1]-p.pos.z,d=Math.hypot(dx,dz)||1;I.x=dx/d;I.z=dz/d;I.mag=mag;mvT-=1/60;if(mvT<0&&R()<.006&&g.ball.holder===p&&!p.action){I.b4Down=true;mvT=1.2;}
  pre=info();g.tick(1);if(an.switches!==sw){sw=an.switches;const q=info();out.push([f2(i/60),(an.why||[]).join(' '),pre,q]);}}
 return out;}'''
async def main():
    a = sys.argv; T = int(a[1]) if len(a) > 1 else 40; seed = int(a[2]) if len(a) > 2 else 5; spr = float(a[3]) if len(a) > 3 else .5
    async with G(port=8321, q='manual&fast&pr=.3&norender&botinput', size=(400, 240)) as g:
        await g.ev('__g.startPractice(false)'); await g.ev('__g.tick(30)'); r = await g.ev(JS, [T, seed, spr]); bad = 0
        for t, why, a_, b in r:
            f = lambda q: f"{q['c']}:{q['f']}/{q['len']}{'m' if q['mir'] else ''} s{q['st']} rem{q['rem']} to{q['to']} | 球{'飛' if q['fly'] else '手'}{'↑' if q['up'] else ''} T{q['T']} h{q['h']} →{q['bto']} y{q['y']} 組{q['set']} {q['act']}"
            ok = True
            if a_['fly'] and b['st'] == 3 and (b['to'] != a_['bto'] or abs((b['rem'] or 0) - a_['T']) > .08): ok = False
            if a_['fly'] and b['st'] in (1, 2) and a_['T'] > .1: ok = False
            if not a_['fly'] and b['st'] == 3 and (b['rem'] or 0) < .2: ok = False
            if not a_['fly'] and b['st'] in (1, 2) and b['st'] - 1 != a_['h']: ok = False
            bad += not ok; print(('   ' if ok else '✗  ') + f"{t:6.2f} [{why}]\n       {f(a_)}\n    →  {f(b)}")
        print('換片段', len(r), '次  球對不上', bad)
asyncio.run(main())
