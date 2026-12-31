"""接到球之後做了什麼：每次在前場接到傳球，記下離籃框多遠、防守者離多遠、接球後 1.2 秒內做的第一件事，找出「明明有空檔卻不投、讓人追上來才投」的情況。
catches.py 分鐘 亂數　CL=隊伍 USER=1 玩家（假玩家追球防守）在第一隊"""
from play import *
JS=r'''([mins,seed,user])=>{const g=__g,S=g.S,b=g.ball,I=g.inp;let r=seed;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};S.qlen=720;g.newGame();const O=[];let last=null,cur=null;const pos=[0,0],TO=[0,0];
 for(let i=0;i<60*60*mins;i++){if(S.phase==='intro')S.introT=99;const was=S.poss;g.tick(1,1/60);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  if(S.poss!==was&&S.poss>=0)pos[S.poss]++;const h=b.holder;
  if(cur){cur.t+=1/60;const p=cur.q,dn=Math.min(...g.teams[1-p.team].map(o=>Math.hypot(o.pos.x-p.pos.x,o.pos.z-p.pos.z)));let end=null;
    if(['shoot','layup','dunk'].includes(p.action))end=p.action;else if(p.action==='pass')end='pass';else if(h!==p)end='lost';else if(p.drib&&p.vel.length()>2.4)end='drive';else if(cur.t>2)end='hold';
    if(end){cur.end=end;cur.d1=+dn.toFixed(2);cur.t=+cur.t.toFixed(2);cur.q=undefined;O.push(cur);cur=null}}
  if(h!==last){if(h&&last===null&&S.phase==='live'&&S.fc&&h.team===S.poss&&b.lastPass!==0&&!cur&&(!user||h!==g.ctrl)){const bx=S.attack[h.team]*12.725,d=Math.hypot(h.pos.x-bx,h.pos.z),dn=Math.min(...g.teams[1-h.team].map(o=>Math.hypot(o.pos.x-h.pos.x,o.pos.z-h.pos.z)));cur={q:h,team:h.team,role:h.role,th:+h.three.toFixed(2),d:+d.toFixed(1),dn:+dn.toFixed(2),sc:+(S.shotClock||0).toFixed(0),t:0,name:h.name}}last=h}}
 return {O,pos,fg:g.teams.map(t=>t.reduce((a,q)=>[a[0]+q.st.fgm,a[1]+q.st.fga,a[2]+q.st.tpm,a[3]+q.st.tpa,a[4]+q.st.tov,a[5]+q.st.ast,a[6]+q.st.fta],[0,0,0,0,0,0,0])),score:S.score}}'''
async def main():
    a=sys.argv; 
    async with G(9300+os.getpid()%200,(300,200),'auto&manual&fast&pr=.3&norender&clubs='+os.environ.get('CL','0,1')) as g:
        R=await g.ev(JS,[float(a[1]),int(a[2]),0]); assert not g.err,g.err[:2]
    O=R['O']; print('回合',R['pos'],'比分',R['score'],'fgm fga 3m 3a tov ast fta',R['fg'])
    import collections
    def tab(nm,L):
        c=collections.Counter(x['end'] for x in L); n=len(L) or 1; print(nm.ljust(26),len(L),' '.join(f"{k}:{100*v//n}%" for k,v in c.most_common()))
    for nm,f in (('外線空檔 >2.0m (6.6-8.6m)',lambda x:x['dn']>2 and 6.6<x['d']<8.6),('外線半空 1.4-2.0',lambda x:1.4<x['dn']<=2 and 6.6<x['d']<8.6),('外線被貼 <1.4',lambda x:x['dn']<=1.4 and 6.6<x['d']<8.6),('中距離空檔 >1.8 (3-6.6)',lambda x:x['dn']>1.8 and 3<x['d']<=6.6),('中距離被貼',lambda x:x['dn']<=1.8 and 3<x['d']<=6.6),('籃下 <3',lambda x:x['d']<=3),('很遠 >8.6',lambda x:x['d']>8.6)): tab(nm,[x for x in O if f(x)])
    if len(a)>3:
        for x in O:
            if x['dn']>1.8 and x['d']<8.6 and x['end'] not in('shoot','layup','dunk'): print(x)
asyncio.run(main())
