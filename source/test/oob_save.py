"""快出界的球救不救得回來：在邊線、底線附近放一顆往外飛的球（自己隊最後碰到），看結果。oob_save.py 亂數 顆數
近＝球剛放出去時最近的隊友在 1.5 公尺內；印出每種距離留在場內的比例、界外才碰到球、擋在旁邊不伸手的次數"""
from play import *
JS='''([seed,N,SLOW])=>{const g=__g,S=g.S,b=g.ball,HX=g.HX,HZ=g.HZ;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};S.diff=1;const O=[];const T=()=>{g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}if(S.phase==='over')g.newGame()};
 const out=p=>Math.abs(p.pos.x)>HX-.02||Math.abs(p.pos.z)>HZ-.02,D=(p,x,z)=>Math.hypot(p.pos.x-x,p.pos.z-z);let gd=0,wait=0;
 while(O.length<N&&gd++<90000){T();if(wait-->0)continue;if(!(S.phase==='live'&&S.fc&&b.state==='held'&&b.holder&&!b.holder.action&&b.holder.holdT>.4&&S.clock>6))continue;const h=b.holder;
  const near=q=>Math.min(HX-Math.abs(q.pos.x),HZ-Math.abs(q.pos.z)),q=g.teams[h.team].filter(q=>q!==h&&!q.action&&near(q)<3.2&&near(q)>.4)[0];if(!q)continue;const side=HZ-Math.abs(q.pos.z)<HX-Math.abs(q.pos.x),n=side?[0,Math.sign(q.pos.z)]:[Math.sign(q.pos.x),0],R=Math.random,a=(R()-.5)*1.2,off=(R()-.5)*3.4,bk=.6+2*R(),v=SLOW?1.3+2.4*R():3+5*R();
  h.noGrabT=.5;b.state='loose';b.holder=null;b.shot=null;b.pass=null;b.missed=false;b.lastTeam=SLOW&&R()<.4?1-h.team:h.team;const lt=b.lastTeam;b.pos.set(q.pos.x-n[0]*bk+n[1]*off,SLOW?.2+.5*R():.6+1.1*R(),q.pos.z-n[1]*bk+n[0]*off);const c=Math.cos(a),s=Math.sin(a);b.vel.set((n[0]*c+n[1]*s)*v,SLOW?R():.4+2.4*R(),(n[1]*c-n[0]*s)*v);
  const e={lt:lt===h.team?'自己':'對手',v:+v.toFixed(1),d:+Math.min(...g.teams[h.team].filter(p=>p!==h).map(p=>D(p,b.pos.x,b.pos.z))).toFixed(1),line:+(near({pos:b.pos})).toFixed(1),sw:0,min:9,idle:0},s0=S.swats||0,o0=S.outN||0;let who=null,tr=[],HT=[];
  const sws=new Set();for(let f=0;f<60*4;f++){T();for(const p of g.players)if(p.swat)sws.add(p.swat);if(f%6===0&&!who){const M=g.teams[h.team].filter(p=>p!==h).sort((a,c)=>D(a,b.pos.x,b.pos.z)-D(c,b.pos.x,b.pos.z))[0];tr.push([f,M.name,'d'+D(M,b.pos.x,b.pos.z).toFixed(2),'v'+Math.hypot(M.vel.x,M.vel.z).toFixed(1),M.action||'-',M.swat?'swat':'','y'+b.pos.y.toFixed(1),'L'+near({pos:b.pos}).toFixed(1),'bv'+Math.hypot(b.vel.x,b.vel.z).toFixed(1),b.state,M.sprint?'衝':'','角'+(((Math.atan2(b.pos.x-M.pos.x,b.pos.z-M.pos.z)-M.facing)*180/Math.PI+540)%360-180).toFixed(0),'手'+[0,1].map(h=>{const o=[0,0,0];M.A.palm(h,o);return (Math.hypot(o[0]-b.pos.x,o[1]-b.pos.y,o[2]-b.pos.z)-.12).toFixed(2)}).join('/'),M.noGrabT>0?'NG':'','g'+Math.hypot(M.A.an.goal.vx,M.A.an.goal.vz).toFixed(1),M.slowT>0?'慢':'',M.landT>0?'落':''].join(' '))}for(const p of g.players)if(!b.holder&&S.phase==='live'){const d=D(p,b.pos.x,b.pos.z);if(p.team===h.team&&d<e.min)e.min=+d.toFixed(2);if(p.team===h.team&&d<.75&&b.pos.y>.5&&b.pos.y<2.2&&!p.swat&&!p.action&&!(p.noGrabT>0)&&!p.A.reach?.[0]&&!p.A.reach?.[1])e.idle++}
   if(b.holder){const w=b.holder,ax=HX-Math.abs(w.pos.x)<HZ-Math.abs(w.pos.z);HT.push(w.name+(w.team===h.team?'':'*')+' 離線'+near(w).toFixed(2)+' 往外'+((ax?w.vel.x*Math.sign(w.pos.x):w.vel.z*Math.sign(w.pos.z))).toFixed(1)+' '+(w.action||'-')+' 拿'+w.holdT.toFixed(2)+(w.passTo?'傳':'')+(w.jy>.02?'空中':''))}if(S.phase!=='live'){e.res=(S.outN||0)===o0?'留在場內':who?'拿到又踩出去':'出界';if(who)e.ht=HT.slice(-14);break}if(b.holder){if(!who){who=b.holder;e.t=f;e.o=out(who);e.own=who.team===h.team;e.act=who.action||''}if(f-e.t>50||b.holder!==who){e.res='留在場內';break}}else if(who&&b.state==='pass'){e.res='留在場內';break}}
  e.res??='沒人撿';e.sw=(S.swats||0)-s0;e.gap=[...sws].map(w=>+(w.mg??9).toFixed(2)+(w.done!=null?'中':''));if(e.res!=='留在場內'||e.min<.6&&e.t>30)e.tr=tr;O.push(e);wait=60}
 return O}'''
async def main():
    sd=int(sys.argv[1]) if len(sys.argv)>1 else 5; N=int(sys.argv[2]) if len(sys.argv)>2 else 60
    async with G(9500+os.getpid()%90,(300,200),'auto&manual&fast&pr=.3&norender&q=900') as g:
        O=await g.ev(JS,[sd,N,os.environ.get('SLOW','')!='']); assert not g.err,g.err[:2]
    import collections
    for nm,f in (('近 <1.5m',lambda e:e['d']<1.5),('中 1.5–3m',lambda e:1.5<=e['d']<3),('遠',lambda e:e['d']>=3)):
        L=[e for e in O if f(e)]; c=collections.Counter(e['res'] for e in L); print(nm,len(L),dict(c),'撥回',sum(e['sw'] for e in L),'自己隊拿回',sum(bool(e.get('own')) and e['res']=='留在場內' for e in L))
    for w in ('自己','對手'):
        L=[e for e in O if e['lt']==w]; print(w+'最後碰到',len(L),dict(collections.Counter(e['res'] for e in L)),'放球那隊拿回',sum(bool(e.get('own')) and e['res']=='留在場內' for e in L))
    GG=[x for e in O for x in e['gap']]; print('伸手撥球',len(GG),'次，碰到',sum('中' in str(x) for x in GG),'｜沒碰到的差距',sorted(float(x) for x in GG if '中' not in str(x))); print('界外才碰到球',sum(bool(e.get('o')) for e in O),'｜球從旁邊 0.75 公尺內過去、手沒伸（超過 6 格）',sum(e['idle']>6 for e in O),'｜',os.environ.get('ROOT','').split('/')[-1])
    if len(sys.argv)>3:
        for e in O:
            T=e.pop('tr',None); H=e.pop('ht',None) or []; print(e)
            for x in H[::2]: print('      持球',x)
            for x in T or []: print('      ',x)
asyncio.run(main())
