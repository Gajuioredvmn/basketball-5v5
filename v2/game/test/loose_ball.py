"""往邊線滾的球、最近的是玩家操作的人而他沒去追：隊友要去追，不能放著它出界。用法：loose_ball.py [亂數]"""
import asyncio,json,sys,os
from play import G
JS='''async([N,seed,USER])=>{const g=__g,S=g.S,b=g.ball;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 const o=[];const D=(q,x,z)=>Math.hypot(q.pos.x-x,q.pos.z-z);let guard=0;
 while(o.length<N&&guard++<26000){
  if(USER){const I=g.inp,h=b.holder;I.x=I.z=0;I.mag=0;if(S.phase==='live'&&h&&h.team===0){if(!S.fc){I.x=S.attack[0];I.mag=1}else{const tx=S.attack[0]*6,tz=(h.pos.z>=0?1:-1)*3.4,dx=tx-h.pos.x,dz=tz-h.pos.z,l=Math.hypot(dx,dz);if(l>.6){I.x=dx/l;I.z=dz/l;I.mag=.8}}}if(S.phase==='live')S.shotClock=Math.max(S.shotClock,12)}
  g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  if(!(S.phase==='live'&&S.fc&&b.state==='held'&&b.holder&&b.holder.holdT>.4&&!b.holder.action&&b.holder.jy<.02))continue;
  const h=b.holder,tm=h.team;if(tm!==0||Math.abs(h.pos.x)>g.HX-3)continue;const end=false,ang=end?(S.attack[tm]>0?Math.PI/2:-Math.PI/2)+(Math.random()-.5)*.9:(h.pos.z>=0?0:Math.PI)+(Math.random()-.5)*1.1,v=2.6+2.6*Math.random();
  g.releaseBall?g.releaseBall(h,'loose'):0;b.state='loose';b.holder=null;b.pos.set(h.pos.x,.9,(h.pos.z>=0?1:-1)*(g.HZ-3-2*Math.random()));b.shot=null;b.missed=false;b.pass=null;b.lastTeam=tm;b.vel.set(Math.sin(ang)*v,1+1.6*Math.random(),Math.cos(ang)*v);h.noGrabT=.8;
  if(USER){if(Math.random()<.999){}const q=g.teams[0].filter(q=>q!==h).sort((a,c)=>D(a,b.pos.x,b.pos.z)-D(c,b.pos.x,b.pos.z))[0];g.setCtrl(q);g.inp.mag=0;g.inp.x=g.inp.z=0}const X=g.HX,Z=g.HZ;const st={v:+v.toFixed(1),end,t:0,min:9,stand:0,wasOut:false,sprint:0,res:null,who:null,near0:+Math.min(...g.players.filter(q=>q!==h).map(q=>D(q,b.pos.x,b.pos.z))).toFixed(1),act:null};st.dl=+(end?(X-Math.abs(b.pos.x)):(Z-Math.abs(b.pos.z))).toFixed(1);st.mates=g.teams[tm].filter(q=>q!==h).map(q=>+D(q,b.pos.x,b.pos.z).toFixed(1)).sort((a,c)=>a-c).slice(0,2);const S0=g.players.map(q=>D(q,b.pos.x,b.pos.z));
  for(let f=0;f<60*5;f++){const bx=b.pos.x,bz=b.pos.z;g.tick(1,1/60);st.t+=1/60;
   for(const q of g.players){if(b.state==='loose'){st.min=Math.min(st.min,D(q,b.pos.x,b.pos.z));const vv=Math.hypot(q.vel.x,q.vel.z),dx=b.pos.x+b.vel.x*.3-q.pos.x,dz=b.pos.z+b.vel.z*.3-q.pos.z,l=Math.hypot(dx,dz)||1;if(vv>4.2&&q.team===tm&&(dx*q.vel.x+dz*q.vel.z)/(l*vv)>.7)st.sprint++;if(['save','dive'].includes(q.action)||q.swat)st.act=q.swat?'swat':q.action;if(q.team===tm&&q!==h&&!q.action&&!q.swat&&D(q,b.pos.x,b.pos.z)<1&&vv<1.6&&b.pos.y<2.2)st.stand+=1/60}}
   if(S.phase!=='live'){st.res=st.held?'拿到球又踩出界':'出界';break}if(b.holder&&!st.held){st.held=b.holder.name;const q=b.holder;st.wasOut=Math.abs(q.pos.x)>X-.05||Math.abs(q.pos.z)>Z-.05;st.t0=st.t}if(st.held&&st.t-st.t0<.9&&b.holder)continue;if(b.holder){st.res='撿到';st.who=b.holder.team===tm?'自己隊':'對方';break}if(b.state==='pass'){st.res='救回';break}}
  if(!st.res)st.res='沒人撿';st.t=+st.t.toFixed(1);st.min=+st.min.toFixed(1);o.push(st);for(let k=0;k<60*20&&!(S.phase==='live'&&b.holder);k++){g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}}}
 return o}'''
SEED=int(sys.argv[1]) if len(sys.argv)>1 else 100
async def main():
    import collections
    for u in (1,):
        O=[]
        for sd in (SEED,SEED+7):
            async with G(9030,(520,300),('manual&fast&pr=.3&norender&q=900&botinput' if u else 'auto&manual&fast&pr=.3&norender&q=900')) as g:
                if u: await g.ev("()=>{const a=__g;(a.newGame||(()=>{}))()}")
                O+=await g.ev(JS,[22,sd,u]); assert not g.err,g.err[:2]
        c=collections.Counter(x['res']+('·'+x['who'] if x['who'] else '') for x in O); n=len(O); print('　踩在界外才拿到球',sum(bool(x['wasOut']) for x in O),'｜在球旁邊一公尺內站著不動超過 0.25 秒',sum(x['stand']>.25 for x in O)); [print('　　',x['held'],x['who'],x.get('t'),x.get('v'),x.get('act')) for x in O if x['res']=='拿到球又踩出界'] and 0; print('結果',os.environ['ROOT'].split('/')[-1],'玩家沒按' if u else '電腦對電腦','共',n,{k:'%d%%'%(100*v/n) for k,v in c.items()},'｜救球或撲球',sum(bool(x['act']) for x in O))
        out=sum(x['res']=='出界' for x in O); assert n>=8 and out<=.75*n,(out,n)   # 舊版約九成出界；最近的隊友常在五公尺外，全部救到不可能
asyncio.run(main())
