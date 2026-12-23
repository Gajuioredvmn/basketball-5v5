# 玩家自己運球時，球和手／腳有沒有對上：dribsync.py [秒數=90] [種子=5] [sprint 比例=.5]
#  少一拍＝片段在「球離手」的階段、球卻還黏在手上；晚到＝片段說接到了、球還在路上；貼腳＝球貼著小腿／腳掌連續好幾格；趴地＝球一直在地板高度
from play import *
import collections
JS = r'''([T,seed,spr])=>{const g=__g,S=g.S,I=g.inp,db=g.db;let s=seed*7919+1;const R=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};Math.random=R;
 const GAME=T<0;if(GAME)T=-T;let p=g.ctrl,A=p&&p.A,an=A&&A.an,bl=A&&A.bl;const BR=.12,f2=x=>+(+x).toFixed(2),P=()=>A.body.P;const out={n:0,dr:0,skip:0,late:0,low:0,leg:0,gap:0,flyN:0,ev:[],fl:[],runs:{skip:[],late:[],low:[],leg:[],float:[]},acts:{}};
 let n=0,dir=0,mag=0,tgt=[6,0],cur={},flT=0,flUp=0,lastB=null,mvT=0;const names=A.names||null;
 const seg=(a,b,x,y,z)=>{const ax=b[0]-a[0],ay=b[1]-a[1],az=b[2]-a[2],l=ax*ax+ay*ay+az*az||1e-9,t=Math.max(0,Math.min(1,((x-a[0])*ax+(y-a[1])*ay+(z-a[2])*az)/l));return Math.hypot(x-a[0]-ax*t,y-a[1]-ay*t,z-a[2]-az*t);};
 const J=k=>{const q=P();return [q[k*3],q[k*3+1],q[k*3+2]];};const BI={LLeg:15,LFoot:16,LToe:17,RLeg:19,RFoot:20,RToe:21};
 let ti=0;const run=(k,on,info)=>{if(on){cur[k]=cur[k]||{n:0,t:f2(ti/60),i:info};cur[k].n++;}else if(cur[k]){if(cur[k].n>=(k==='float'?1:3))out.runs[k].push([cur[k].n,cur[k].t,cur[k].i]);cur[k]=null;}};
 for(let i=0;i<T*60;i++){ if(GAME){g.tick(1);if(S.phase==='over')g.newGame();if(S.phase==='intro')S.introT=99;if(S.phase==='timeout'){S.showT=0;const b=document.getElementById('subGo');b&&b.click();}if(S.phase==='break'){const b=document.getElementById('brkBtn');b&&b.click();}out.n++;ti=i;p=g.ball.holder;if(!p||S.phase!=='live'){for(const k in cur)run(k,false);continue;}A=p.A;an=A.an;bl=A.bl;}else{ if(n--<=0||Math.hypot(tgt[0]-p.pos.x,tgt[1]-p.pos.z)<.8){n=20+R()*110|0;const r=R();if(r<.14)mag=0;else{mag=r<.14+spr*.86?1:.75;tgt=[1.5+R()*10,(R()*2-1)*6.2];}I.sprintHeld=mag===1;}
  const dx=tgt[0]-p.pos.x,dz=tgt[1]-p.pos.z,d=Math.hypot(dx,dz)||1;I.x=dx/d;I.z=dz/d;I.mag=mag;mvT-=1/60;if(mvT<0&&R()<.006&&g.ball.holder===p&&!p.action){I.b4Down=true;mvT=1.2;}
  g.tick(1);out.n++;ti=i;}if(g.ball.holder!==p||bl.m!=='drib'||!bl.on){for(const k in cur)run(k,false);continue;}out.dr++;
  const fi=Math.max(0,Math.min(db.N-1,Math.round(an.f))),c=db.clips[db.cid[fi]];let st=db.bs[fi];if(st<3&&st&&an.mir)st=3-st;const act=(GAME&&p.team?'電腦隊 ':'')+(p.action||'-');out.acts[act]=(out.acts[act]||0)+1;const inf=act+' '+c.n+' '+(an.f-c.s).toFixed(0)+' v'+f2(Math.hypot(p.vel.x,p.vel.z));
  const sk=st===3&&!bl.fly,lt=st>0&&st<3&&bl.fly&&bl.T>.03;if(sk)out.skip++;if(lt)out.late++;run('skip',sk,inf);run('late',lt,inf);
  const lw=bl.y<.2;if(lw)out.low++;run('low',lw,inf);
  let lg=1e9;for(const sd of ['L','R']){const k=BI[sd+'Leg'],a=BI[sd+'Foot'],t=BI[sd+'Toe'];lg=Math.min(lg,seg(J(k),J(a),bl.x,bl.y,bl.z)-.055,seg(J(a),J(t),bl.x,bl.y,bl.z)-.05);}const lc=lg<BR+.015;if(lc)out.leg++;run('leg',lc,inf+' d'+f2(lg));
  if(bl.fly){out.flyN++;flT+=1/60;if(bl.up)flUp+=1/60;}else{if(flT>0){out.fl.push(f2(flT));if(flT>.62)out.runs.float.push([Math.round(flT*60),f2(i/60),inf]);}flT=0;flUp=0;
   const h=bl.h,q=[0,0,0];if(h>=0){A.palm(h,q);const gp=Math.hypot(q[0]-bl.x,q[1]-bl.y,q[2]-bl.z)-BR;if(gp>.05)out.gap++;}}
 }
 return out;}'''
async def main():
    a = sys.argv; T = int(a[1]) if len(a) > 1 else 90; seed = int(a[2]) if len(a) > 2 else 5; spr = float(a[3]) if len(a) > 3 else .5
    game = T < 0
    async with G(port=8301, q='auto&manual&fast&pr=.3&norender&q=300' if game else 'manual&fast&pr=.3&norender&botinput', size=(400, 240)) as g:
        if not game: await g.ev('__g.startPractice(false)'); await g.ev('__g.tick(30)')
        r = await g.ev(JS, [T, seed, spr]); d = max(1, r['dr'])
        print(f"格 {r['n']} 運球格 {r['dr']}  少一拍 {r['skip']/d:.1%}  晚到 {r['late']/d:.1%}  趴地 {r['low']/d:.1%}  貼腳 {r['leg']/d:.1%}  手離球 {r['gap']/d:.1%}  在空中 {r['flyN']/d:.0%}"); print('動作', r['acts'])
        fl = sorted(r['fl']); 
        if fl: print('一拍多久（離手到回手）：中位', fl[len(fl)//2], ' 10%', fl[len(fl)//10], ' 90%', fl[len(fl)*9//10], ' 最長', fl[-1], ' 次數', len(fl), ' 每分鐘', round(len(fl) / (r['dr'] / 3600), 1))
        for k, L in r['runs'].items():
            L.sort(key=lambda x: -x[0]); print(f'【{k}】段數 {len(L)}  總格 {sum(x[0] for x in L)}'); C = collections.Counter(' '.join(x[2].split()[-4:-2]) for x in L); print('   ', C.most_common(8))
            for x in L[:6]: print('   ', x)
asyncio.run(main())
