# 裁判、啦啦隊、吉祥物、教練有沒有和球員（或彼此）疊在一起：python test/refgap.py [秒數] [種子]
import sys, asyncio
from play import G
JS=r"""([secs,seed])=>{let s=seed*7919+1;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
 const g=__g,S=g.S,R=g.refs;let n=0,rr=0,rp=0,ev=[],on={};let minrr=9,minrp=9,held={},xs={};
 for(let i=0;i<secs*60;i++){ if(S.phase==='intro')S.introT=99; if(S.phase==='break'){const b=document.getElementById('brkGo');} g.tick(1); if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  if(!['live','ft','inbound'].includes(S.phase))continue; n++; for(const q of g.staff){if(!q.A||q.hidden||R.includes(q))continue;for(const p of g.players){if(p.hidden)continue;const d=Math.hypot(q.pos.x-p.pos.x,q.pos.z-p.pos.z);if(d<.5){const k=(q.kind||'')+(q.model||'');xs[k]=(xs[k]||0)+1;const kk=k+p.num;if(!on[kk]||i-on[kk]>30)ev.push(['XX',k,'p'+p.num,(i/60).toFixed(1),S.phase,d.toFixed(2),p.pos.x.toFixed(1),p.pos.z.toFixed(1),p.vel.length().toFixed(1),p.action].join(' '));on[kk]=i;}}}
  for(let a=0;a<3;a++){for(let b=a+1;b<3;b++){const d=Math.hypot(R[a].pos.x-R[b].pos.x,R[a].pos.z-R[b].pos.z);minrr=Math.min(minrr,d);const k=a+'-'+b;if(d<.55){rr++;if(!on[k]){on[k]=1;ev.push([ 'RR',k,(i/60).toFixed(1),S.phase,d.toFixed(2),R[a].pos.x.toFixed(1),R[a].pos.z.toFixed(1)].join(' '))}}else on[k]=0;}
   for(const p of g.players){const d=Math.hypot(R[a].pos.x-p.pos.x,R[a].pos.z-p.pos.z);minrp=Math.min(minrp,d);const k=a+'p'+p.num+p.team;if(d<.5){rp++;if(!on[k]){on[k]=1;ev.push(['RP',k,(i/60).toFixed(1),S.phase,S.ib?S.ib.step:'',S.rb?S.rb.st:'',d.toFixed(2),R[a].pos.x.toFixed(1),R[a].pos.z.toFixed(1),p.vel.length().toFixed(1)].join(' '))}}else on[k]=0;}}
 }
 const X=g.staff.filter(q=>q.A&&!q.hidden&&!R.includes(q));return {xs:Object.entries(xs).filter(e=>e[1]>0).map(e=>e.join(':')).join(' '),n,rr:(rr/n*100).toFixed(2),rp:(rp/n*100).toFixed(2),minrr,minrp,ev}}"""
async def main():
    async with G(port=8911,q='auto&manual&fast&pr=.4&norender&q=300',size=(400,240)) as g:
        a=sys.argv[1:]; r=await g.ev(JS,[int(a[0]) if a else 240,int(a[1]) if len(a)>1 else 3]); print({k:v for k,v in r.items() if k!='ev'}); c=r['ev']
        print(len(c)); [print('  ',x) for x in c[:40]]; assert not g.err and r['minrp']>.5 and float(r['rr'])==0 and not r['xs'], (g.err, r['minrp'], r['rr'], r['xs'])
asyncio.run(main())
