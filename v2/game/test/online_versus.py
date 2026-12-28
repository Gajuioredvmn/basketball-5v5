"""分兩隊對打：對面那位客人的力道條、點隊友傳球、換防守的人、戰術選單、暫停、終場勝負字樣、房主離開。用法：online_versus.py"""
import asyncio,collections
from online_pair import Pair
async def main():
    async with Pair(port=9360,q='manual&fast&pr=.5&botinput&norender&q=600') as P:
        await P.start(room='v',qlen=600,lag=50,loss=.03,teams=[1]); R=collections.Counter()
        for i in range(60): await P.step(6)
        for k in range(8):
            await P.h.evaluate("""()=>{const g=__g,S=g.S;g.resetPossession(1,'man',null);S.shotClock=22;const p=g.teams[1][0],s=S.attack[1];g.humans[0].p=p;g.setCtrl(g.teams[0][2]);window.Q=p;p.shotGrade=undefined;
              for(const q of g.teams[0])if(Math.hypot(q.pos.x-p.pos.x,q.pos.z-p.pos.z)<4)q.pos.x+=s*3}""")
            for i in range(3): await P.step(6)
            await P.g.evaluate("()=>{window.PR=0}")
            G="const p=g.ctrl2(),I=g.inp;I.x=I.z=I.mag=0;if(!PR){PR=1;I.b1Down=true;I.b1=true}else if(PR===1&&p&&p.sh&&p.sh.R>0&&p.sh.t>=p.sh.T){PR=2;I.b1=false;I.b1Up=true}"
            for i in range(16): await P.step(6,"g.inp.x=g.inp.z=g.inp.mag=0;for(const q of g.teams[0])q.contestT=0",G)
            R[await P.h.evaluate("()=>Q.shotGrade")]+=1
            for i in range(8): await P.step(6)
        print('對面的客人在正中央放開 →',dict(R)); assert R['perfect']>=6,R
        for how in ('tap','swap'):
            await P.h.evaluate("(how)=>{const g=__g,S=g.S;g.resetPossession(how==='swap'?0:1,'man',null);S.shotClock=22;g.humans[0].p=g.teams[1][how==='swap'?4:0];g.setCtrl(g.teams[0][2]);window.LP=null}",how)
            for i in range(6): await P.step(6)
            await P.g.evaluate("()=>{window.PR=0}")
            G={'tap':"g.inp.x=g.inp.z=g.inp.mag=0;if(!PR){PR=1;g.LINK.tr.send(JSON.stringify({k:'tap',p:window.T3}),true)}",'swap':"g.inp.x=g.inp.z=g.inp.mag=0;if(!PR){PR=1;g.inp.b4Down=true}"}[how]
            if how=='tap': await P.g.evaluate("(i)=>{window.T3=i}",await P.h.evaluate("()=>{const g=__g,p=g.teams[1][3];return p.team*32+g.roster[p.team].indexOf(p)}"))
            for i in range(14): await P.step(6,"g.inp.x=g.inp.z=g.inp.mag=0;const b=g.ball;if(b.pass)window.LP=[b.pass.from.num,b.pass.to.num]",G)
            r=await P.h.evaluate("()=>[window.LP,__g.humans[0].p.num,__g.humans[0].p.team,__g.teams[1].map(p=>p.num)]"); c=await P.g.evaluate("()=>__g.ctrl2().num"); print(how,r,'客人畫面上',c)
            assert c==r[1] and r[2]==1 and (r[1]!=r[3][4] if how=='swap' else r[0]==[r[3][0],r[3][3]]),(how,r,c)
        # 戰術：對面選了防守，只改他那隊
        await P.g.evaluate("()=>{document.getElementById('tbtn').click();document.querySelectorAll('#tacD button')[1].click()}")
        for i in range(12): await P.step(6)
        r=await P.h.evaluate("()=>[__g.S.defense.slice(),__g.S.tacBy.slice(),document.getElementById('tbtn').textContent]"); g=await P.g.evaluate("()=>document.getElementById('tbtn').textContent"); print('戰術',r,'｜客人',g); assert r[0][1]!=r[0][0] and r[1]==[False,True],r
        # 暫停、繼續
        for want in (True,False):
            await P.h.evaluate("()=>{const g=__g;if(g.S.phase!=='live')g.resetPossession(0,'man',null);document.getElementById('pbtn').click()}")
            for i in range(10): await P.step(6)
            z=[await p.evaluate("()=>__g.S.paused") for p in P.p]; print('暫停',z); assert z==[want,want],z
        # 終場：同一個比分，兩邊看到的勝負相反
        await P.h.evaluate("()=>{const g=__g,S=g.S;g.resetPossession(0,'man',null);S.quarter=4;S.score=[60,71];S.clock=.4}")
        for i in range(160):
            await P.step(6)
            if await P.h.evaluate("()=>__g.S.phase")=='over': break
        for i in range(90):
            await P.step(6)
            if await P.g.evaluate("()=>document.getElementById('brk').classList.contains('show')"): break
        t=[await p.evaluate("()=>[__g.S.phase,document.getElementById('brkTitle').textContent,document.getElementById('brk').classList.contains('show')]") for p in P.p]; print('終場',t); assert t[0][1]!=t[1][1] and t[1][1]=='勝利！' and t[1][2],t
        await P.h.evaluate("()=>document.getElementById('brkBtn').click()")   # 房主按「再來一場」，兩邊一起開新的一場
        for i in range(120):
            await P.step(6,"g.inp.x=g.inp.z=g.inp.mag=0")
            if await P.h.evaluate("()=>__g.S.phase")=='live' and i>20: break
        for i in range(6): await P.step(6,"g.inp.x=g.inp.z=g.inp.mag=0")
        r=[await p.evaluate("()=>[__g.S.phase,__g.S.quarter,__g.S.score.join(),document.getElementById('brk').classList.contains('show'),__g.ctrl2().team]") for p in P.p]; print('再來一場',r); assert r[0][:3]==r[1][:3]==['live',1,'0,0'] and not r[1][3] and r[1][4]==1,r
        await P.h.evaluate("()=>document.getElementById('quit').click()")
        for i in range(20): await P.step(6)
        e=await P.g.evaluate("()=>[__g.S.phase,document.getElementById('title').classList.contains('show'),!!__g.LINK.guest]"); print('房主離開後，客人',e); assert e==['title',True,False],e
        assert not P.err,P.err[:2]; print('通過')
if __name__=='__main__': asyncio.run(main())
