"""玩家拿球時隊友幫了多少忙：同一個假玩家（mates.py）打整場，每 0.1 秒看「現在傳給最好的那個隊友值幾分」、有幾個人可以傳、誰擋在路上。
support.py [分鐘=6] [種子=1] [JSON 選項]"""
import sys,asyncio,json,os,mates; from play import G
A="  if(S.phase!=='live')continue;const H=b.holder;"
JS=mates.JS.replace(A,"""  if(S.phase==='live'&&g.ctrl&&b.holder===g.ctrl&&S.fc&&!S.trans&&i%6===0&&!opt.auto){const h=b.holder,s=S.attack[0],bx=s*12.725,D=q=>hy(q.pos.x-bx,q.pos.z),d=D(h),pr=g.drivePressure(h),v=hy(h.vel.x,h.vel.z),bk=!!(S.book&&S.book[0]);
   const st=pr>.35&&d<8?'切入':v<1.2?'站著':'運球',U=W.__U=W.__U||{},u=U[st]=U[st]||{n:0,w:0,g:0,o:0,z:0,bk:0,cr:0,sp:0,away:0,key:0};u.n++;u.bk+=bk;let best=0,op=0,cr=0,key=0;const dx=bx-h.pos.x,dz=-h.pos.z;
   for(const q of g.teams[0]){if(q===h)continue;const w=g.passWorth(h,q),n=near(q,1),L=g.laneClear(h,q);if(L&&w>best)best=w;if(L&&n>1.6&&D(q)<9.2)op++;const ex=q.pos.x-h.pos.x,ez=q.pos.z-h.pos.z,al=(ex*dx+ez*dz)/d,la=Math.abs(ex*dz-ez*dx)/d;if(al>.3&&al<4.2&&la<1.3)cr++;if(D(q)<4.2)key++;const qv=hy(q.vel.x,q.vel.z);u.sp+=qv/4;const cl=(ex*q.vel.x+ez*q.vel.z)/(hy(ex,ez)||1);if(cl>2&&(q.vel.x*(bx-q.pos.x)-q.vel.z*q.pos.z)/(D(q)||1)<1)u.away+=.25}
   u.w+=best;u.g+=best>=1.05;u.o+=op;u.z+=op===0;u.cr+=cr>0;u.key+=key>=3;
   const V=W.__V=W.__V||{on:0,E:[]};if(st==='切入'){V.on+=.1;if(V.on>=.3&&!V.rec){V.rec={bk,b0:best,o0:op,best:0,op:0}}if(V.rec){V.rec.best=Math.max(V.rec.best,best);V.rec.op=Math.max(V.rec.op,op);if(d<4.5&&V.rec.near==null){V.rec.near=best;V.rec.no=op}}}else{if(V.rec)V.E.push(V.rec);V.on=0;V.rec=null}}
"""+A)
async def main():
    mi=float(sys.argv[1]) if len(sys.argv)>1 else 6; sd=int(sys.argv[2]) if len(sys.argv)>2 else 1; opt=json.loads(sys.argv[3]) if len(sys.argv)>3 else {}
    async with G(9500+(sd*7+os.getpid())%380,(300,200),'manual&botinput&fast&pr=.3&norender&q=300&clubs='+os.environ.get('CLUBS','0,1')) as g:
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000)
        for i in range(int(mi*2)):
            e=await g.ev(JS,[30,sd,i==0,opt]); assert not e,e
        U,E,sc,st=await g.ev('()=>[window.__U||{},(window.__V||{}).E||[],__g.S.score,__g.S.stats]'); assert not g.err,g.err[:2]
    print('JSON',json.dumps({'U':U,'E':E,'sc':sc,'st':st}))
if __name__=='__main__': asyncio.run(main())
