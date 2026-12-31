"""每一次出界前發生什麼事：是誰踩出去、球是滾出去還是接出去的、旁邊有沒有人搆得到卻沒動。
oob.py 場數 clubs 每節秒數"""
import sys,asyncio,os,collections,json; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from play import *
JS='''([seed,ql,mx])=>{const DT=1/60,g=__g,S=g.S,b=g.ball,HX=g.HX,HZ=g.HZ;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};S.qlen=ql;S.diff=1;g.newGame();S.outN=0;const O=[],B=[];let n0=0,sv=0,last=null,near=0,back=0,edge=null;
 const Q0=[0,0,0],out=p=>Math.abs(p.pos.x)>HX||Math.abs(p.pos.z)>HZ;
 for(let i=0;i<60*mx;i++){if(S.phase==='over')break;if(S.phase==='intro')S.introT=99;
  const lv=S.phase==='live',f=lv?{t:S.gameT,x:b.pos.x,y:b.pos.y,z:b.pos.z,vx:b.vel.x,vz:b.vel.z,st:b.state,lt:b.lastTeam,h:b.holder?b.holder.name:null,to:b.pass&&b.pass.to?b.pass.to.name:null,ps:!!b.pass,ms:b.missed,P:g.players.map(p=>({n:p.name,t:p.team,d:Math.hypot(p.pos.x-b.pos.x,p.pos.z-b.pos.z),a:p.action||'',o:out(p),x:p.pos.x,z:p.pos.z,v:Math.hypot(p.vel.x,p.vel.z),j:p.jy>.05,ng:p.noGrabT>0,vx:p.vel.x,vz:p.vel.z,gx:p.A.an.goal.vx,gz:p.A.an.goal.vz,dr:p.drib?1:0,ps:p.passTo?1:0,mv:p.moveOn>0?1:0,g:b.holder||Math.hypot(p.pos.x-b.pos.x,p.pos.z-b.pos.z)>1.3?9:Math.min(...[0,1].map(h=>{p.A.palm(h,Q0);return Math.hypot(Q0[0]-b.pos.x,Q0[1]-b.pos.y,Q0[2]-b.pos.z)-.12}))}))}:null;
  if(f){B.push(f);if(B.length>120)B.shift()}else B.length=0;
  if(lv&&b.state==='loose'){const w=Math.min(HX-Math.abs(b.pos.x),HZ-Math.abs(b.pos.z)),vo=(Math.abs(b.pos.x)>HX-2.5?b.vel.x*Math.sign(b.pos.x):0)+(Math.abs(b.pos.z)>HZ-2.5?b.vel.z*Math.sign(b.pos.z):0);if(w<2&&vo>1&&!edge){edge={t:S.gameT};near++}}
  if(edge&&(b.holder||b.state==='pass'||!lv||S.gameT-edge.t>4)){if(lv)back++;edge=null}
  const pre=B.slice();g.tick(1,DT);if(g.CIN.p){g.CIN.skip=true;g.cineStep(DT)}
  if(S.outN!==n0){n0=S.outN;const H=S.outBy,L=pre[pre.length-1];if(!L)continue;
   const e={q:S.quarter,c:+S.clock.toFixed(0),lt:b.lastTeam,kind:H?'拿著球踩出去':L.st==='pass'?'傳出去':L.ms?'投籃彈出去':'鬆球滾出去',h:H&&H.name,act:H&&H.action,ht:H?+H.holdT.toFixed(2):null};
   const gi=H?pre.findIndex((f,i)=>f.h===H.name&&pre.slice(i).every(g=>g.h===H.name)):-1;if(gi>0){const G=pre[gi],p=G.P.find(p=>p.n===H.name);e.got={o:p.o,a:p.a,ago:+(L.t-G.t).toFixed(2),ex:+Math.max(Math.abs(p.x)-HX,Math.abs(p.z)-HZ).toFixed(2),from:pre[Math.max(0,gi-1)].st}}
   const IW=pre.filter(f=>L.t-f.t<1.6&&!f.h),idl=[];if(!H)for(const p of g.players)if(p.team===b.lastTeam){let n=0,mg=9,act=0;for(const f of IW){const q=f.P.find(q=>q.n===p.name),v=Math.hypot(f.vx,f.vz);if(q.a||q.ng)act=1;if(q.d<1&&f.y>.3&&f.y<2.2&&v<7.5){n++;mg=Math.min(mg,q.g)}}if(n>=8&&mg>.22&&!act)idl.push(p.name+':'+n+':'+mg.toFixed(2))}e.idl=idl;const W=pre.filter(f=>L.t-f.t<1.6&&f.st!=='held');if(H)e.tr=pre.slice(-84).filter((f,i,a)=>(a.length-1-i)%7===0).map(f=>{const q=f.P.find(q=>q.n===H.name),ax=HX-Math.abs(q.x)<HZ-Math.abs(q.z),sg=Math.sign(ax?q.x:q.z);return (ax?'底':'邊')+(ax?HX-Math.abs(q.x):HZ-Math.abs(q.z)).toFixed(2)+' 往外'+(sg*(ax?q.vx:q.vz)).toFixed(1)+' 想'+(sg*(ax?q.gx:q.gz)).toFixed(1)+' '+(q.a||(q.dr?'運球':'拿著'))+(q.ps?'傳':'')+(q.mv?'招':'')+(q.j?'空中':'')+(f.h===H.name?'':'沒球')});e.y=L.y.toFixed(1);e.v=+Math.hypot(L.vx,L.vz).toFixed(1);const mn={};for(const f of W)for(const p of f.P)if(!mn[p.n]||p.d<mn[p.n].d)mn[p.n]={d:+p.d.toFixed(2),t:p.t,a:p.a,v:+p.v.toFixed(1),y:+f.y.toFixed(1),bv:+Math.hypot(f.vx,f.vz).toFixed(1),ng:p.ng,ago:+(L.t-f.t).toFixed(2),o:p.o};e.nr=Object.entries(mn).sort((a,b)=>a[1].d-b[1].d).slice(0,3).map(([n,m])=>({n,mine:m.t===b.lastTeam,...m}));O.push(e)}}
 return {O,near,back,score:S.score,fin:S.phase}}'''
async def main():
    N=int(sys.argv[1]) if len(sys.argv)>1 else 3; cl=sys.argv[2] if len(sys.argv)>2 else '0,1'; ql=int(sys.argv[3]) if len(sys.argv)>3 else 120; A=[]; near=back=0
    async with G(9400+os.getpid()%90,(300,200),f'auto&manual&fast&pr=.3&norender&clubs={cl}') as g:
        for k in range(N):
            r=await g.ev(JS,[1031+k*7,ql,ql*12]); A+=r['O']; near+=r['near']; back+=r['back']
            for e in r['O']:
                T=e.pop('tr',None); print(k,json.dumps(e,ensure_ascii=False),flush=True)
                for x in T or []: print('        ',x)
            print('第',k,'場',r['score'],r['fin'],'快出界的鬆球',r['near'],'留在場內',r['back'],flush=True)
    c=collections.Counter(e['kind'] for e in A); print('每場出界',round(len(A)/N,1),dict(c),'｜人已經在界外才拿到球',sum(1 for e in A if e.get('got') and e['got']['o']),'｜站在球旁邊眼睜睜看它出界',sum(1 for e in A if e.get('idl')),'｜快出界的鬆球留在場內 %d/%d'%(back,near))
asyncio.run(main())
