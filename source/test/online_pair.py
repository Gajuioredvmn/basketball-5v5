"""兩個分頁連線：房主算比賽、客人看畫面。比對兩邊每個人的位置、關節、球、比分，並讓客人操作自己的球員。
用法：online_pair.py [秒數] [截圖資料夾]"""
import asyncio,json,sys,os
from lib import *
from play import G
VT="(()=>{const o=performance.now.bind(performance);window.__vt=null;performance.now=()=>window.__vt==null?o():window.__vt})()"
class Pair:
    def __init__(s,port=9300,size=(860,400),q='manual&fast&pr=.5&botinput&q=600',guests=1): s.port,s.size,s.q,s.err,s.n=port,size,q,[],guests
    async def __aenter__(s):
        for k in range(60):
            try: serve(s.port); break
            except OSError: s.port+=1
        s.pw=await async_playwright().start(); s.b=await browser(s.pw); s.cx=await s.b.new_context(viewport=dict(width=s.size[0],height=s.size[1])); s.p=[]
        for n in ['host']+[f'guest{i+1}' for i in range(s.n)]:
            p=await s.cx.new_page(); await p.add_init_script(VT); p.on('pageerror',lambda e,n=n:(s.err.append(n+' '+str(e)),print('PAGEERR',n,str(e)[:300]))); p.on('console',lambda m,n=n:print('CON',n,m.type,m.text[:260]) if m.type=='error' and '404' not in m.text and 'google' not in m.text else None)
            await p.goto(f'http://127.0.0.1:{s.port}/index.html?{s.q}'); await p.wait_for_function('window.__loaded',timeout=120000); await p.wait_for_function('()=>__g.roster.flat().every(p=>p.A)',timeout=120000); s.p.append(p)
        s.h,s.g,s.gs=s.p[0],s.p[1],s.p[1:]; return s
    async def __aexit__(s,*a): await s.b.close(); await s.pw.stop()
    async def start(s,room='t',qlen=600,lag=0,loss=0,teams=None):
        """teams：每位客人在哪一隊（0 跟房主同隊、1 對面）"""
        teams=teams or [0]*s.n
        for i,g in enumerate(s.gs): await g.evaluate("([r,a,b])=>{__vt=5000;const g=__g;g.linkGuest(g.bcTransport(r,'g',a,b))}",[f'{room}{i}',lag,loss])
        await s.h.evaluate("([r,q,a,b,T])=>{__vt=1000;const g=__g;g.S.qlen=q;g.linkHost(T.map((t,i)=>({tr:g.bcTransport(r+i,'h',a,b),team:t,name:'友'+(i+1)})));g.newGame()}",[room,qlen,lag,loss,teams])
    async def step(s,n=4,hjs='',gjs='',render=False):
        """兩邊各走 n 格（每格 1/60 秒），訊息在中間送達"""
        await s.h.evaluate("([n,js])=>{const f=js&&new Function('g','i',js);for(let i=0;i<n;i++){__vt+=1000/60;f&&f(__g,i);__g.advance(1/60);if(__g.CIN.p){__g.CIN.skip=true;__g.cineStep(1/60)}}}",[n,hjs])
        for g in s.gs: await g.evaluate("([n,js,r])=>new Promise(ok=>setTimeout(()=>{const f=js&&new Function('g','i',js);for(let i=0;i<n;i++){__vt+=1000/60;f&&f(__g,i);__g.advance(1/60)}if(r)__g.cineFrame(1/60);ok()},0))",[n,gjs,render])
if __name__=='__main__':
    async def main():
        T=float(sys.argv[1]) if len(sys.argv)>1 else 20; out=sys.argv[2] if len(sys.argv)>2 else None
        async with Pair() as P:
            await P.start(); rows=[]
            drive="const S=g.S,I=g.inp,p=g.ctrl2();if(!p)return;const s=S.attack[0],b=g.ball,h=b.holder;let tx=b.pos.x,tz=b.pos.z;if(h===p){tx=s*11.5;tz=0}else if(h&&h.team===0){tx=s*6;tz=4.5}const dx=tx-p.pos.x,dz=tz-p.pos.z,l=Math.hypot(dx,dz)||1;I.x=l>.4?dx/l:0;I.z=l>.4?dz/l:0;I.mag=l>.4?1:0;I.sprintHeld=h===p;if(h===p&&Math.hypot(p.pos.x-s*12.7,p.pos.z)<4.5&&i===0)I.b1Down=true"
            for k in range(int(T*15)):
                await P.step(4,'g.inp.x=g.inp.z=g.inp.mag=0',drive)
                if k%15==14:
                    a=await P.h.evaluate("()=>{const g=__g,S=g.S;return {ph:S.phase,sc:S.score,clk:S.clock,me:g.LINK.seat.p.num,ball:g.ball.pos.toArray(),pl:g.players.map(p=>[p.num+100*p.team,p.pos.x,p.pos.z,[...p.A.body.P.slice(27,30)]])}}")
                    c=await P.g.evaluate("()=>{const g=__g,S=g.S;return {ph:S.phase,sc:S.score,clk:S.clock,me:g.ctrl2()&&g.ctrl2().num,ball:g.ball.pos.toArray(),delay:g.LINK.delay,starve:g.LINK.starve,buf:g.LINK.buf.length,pl:g.players.map(p=>[p.num+100*p.team,p.pos.x,p.pos.z,[...p.A.body.P.slice(27,30)]])}}")
                    m={x[0]:x for x in a['pl']}; e=max(((x[1]-m[x[0]][1])**2+(x[2]-m[x[0]][2])**2)**.5 for x in c['pl'] if x[0] in m)
                    rows.append((round(k/15),a['ph'],c['ph'],a['sc'],c['sc'],round(a['clk'],1),round(c['clk'],1),a['me'],c['me'],'位置最大差 %.2f'%e,round(c['delay'],3),c['buf'])); print(*rows[-1],flush=True)
            if out:
                os.makedirs(out,exist_ok=True)
                for n,p in (('host',P.h),('guest',P.g)): await p.evaluate("()=>{for(let i=0;i<3;i++)__g.cineFrame(1/60)}"); await p.screenshot(path=f'{out}/{n}.png')
            by=await P.h.evaluate("()=>__g.humans.reduce((a,h)=>a+h.tr.bytes,0)"); print('房主每秒送',round(by/T/1024,1),'KB'); assert not P.err,P.err[:3]
    asyncio.run(main())
