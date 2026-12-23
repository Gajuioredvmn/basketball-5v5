# 運球時手臂一格轉太多（突跳）：dribpop.py [秒數=90|負數=正式比賽] [種子=5] [門檻度=25]
from play import *
import collections
JS = r'''([T,seed,TH])=>{const g=__g,S=g.S,I=g.inp,db=g.db;let s=seed*7919+1;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};Math.random=R;const GAME=T<0;if(GAME)T=-T;
 let p=g.ctrl,n=0,mag=0,tgt=[6,0],mvT=0,prev=null,pp=null,lastEv='',evT=99;const out={n:0,pops:[],hist:[0,0,0,0]},D2=180/Math.PI,K=[7,8,11,12],BN={7:'左上臂',8:'左前臂',11:'右上臂',12:'右前臂'};
 for(let i=0;i<T*60;i++){ if(GAME){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='timeout'){S.showT=0;const b=document.getElementById('subGo');b&&b.click();}if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click();}p=g.ball.holder;if(!p||S.phase!=='live'){prev=null;continue;}}
  else{ if(n--<=0||Math.hypot(tgt[0]-p.pos.x,tgt[1]-p.pos.z)<.8){n=20+R()*110|0;const r=R();if(r<.14)mag=0;else{mag=r<.5?1:.75;tgt=[1.5+R()*10,(R()*2-1)*6.2];}I.sprintHeld=mag===1;}
   const dx=tgt[0]-p.pos.x,dz=tgt[1]-p.pos.z,d=Math.hypot(dx,dz)||1;I.x=dx/d;I.z=dz/d;I.mag=mag;mvT-=1/60;if(mvT<0&&R()<.006&&g.ball.holder===p&&!p.action){I.b4Down=true;mvT=1.2;}g.tick(1);}
  const A=p.A,an=A.an,bl=A.bl;if(g.ball.holder!==p||bl.m!=='drib'||!bl.on||pp!==p){prev=null;pp=p;continue;}pp=p;const Dq=A.body.D,fi=Math.max(0,Math.min(db.N-1,Math.round(an.f))),c=db.clips[db.cid[fi]];
  const st=bl.fly?(bl.up?'上':'下'):'手';if(prev){if(prev.st!==st){lastEv=prev.st+'→'+st;evT=0;}else evT++;out.n++;for(const k of K){const d=Math.abs(Dq[k*4]*prev.D[k*4]+Dq[k*4+1]*prev.D[k*4+1]+Dq[k*4+2]*prev.D[k*4+2]+Dq[k*4+3]*prev.D[k*4+3]),a=2*Math.acos(Math.min(1,d))*D2;if(a>15)out.hist[0]++;if(a>25)out.hist[1]++;if(a>35)out.hist[2]++;if(a>45)out.hist[3]++;
    if(a>TH)out.pops.push([Math.round(a),BN[k],(p.action||'-')+' '+c.n,Math.round(an.f-c.s),st,evT<4?lastEv+'+'+evT:'',+(i/60).toFixed(2),(k>9)===(bl.fly?bl.to===1:bl.h===1)?'球手':'另手',an.switches!==prev.sw?'換片段':'']);}}
  prev={D:Dq.slice(0,56),st,sw:an.switches};}
 return out;}'''
async def main():
    a = sys.argv; T = int(a[1]) if len(a) > 1 else 90; seed = int(a[2]) if len(a) > 2 else 5; TH = float(a[3]) if len(a) > 3 else 25; game = T < 0
    async with G(port=8371, q='auto&manual&fast&pr=.3&norender&q=300' if game else 'manual&fast&pr=.3&norender&botinput', size=(400, 240)) as g:
        if not game: await g.ev('__g.startPractice(false)'); await g.ev('__g.tick(30)')
        r = await g.ev(JS, [T, seed, TH]); n = max(1, r['n']); P = r['pops']; print(f"運球格 {r['n']}  每分鐘手臂一格轉 >15度 {r['hist'][0]/n*3600:.0f} 次  >25度 {r['hist'][1]/n*3600:.0f}  >35度 {r['hist'][2]/n*3600:.1f}  >45度 {r['hist'][3]/n*3600:.1f}")
        print('時機', collections.Counter((x[5].split('+')[0] or x[4]) + ' ' + x[7] + (' ' + x[8] if x[8] else '') for x in P).most_common(12)); print('片段', collections.Counter(x[2] for x in P).most_common(10))
        for x in sorted(P, key=lambda x: -x[0])[:14]: print('  ', x)
asyncio.run(main())
