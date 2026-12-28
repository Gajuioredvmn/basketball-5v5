"""客人的力道條：在有延遲的情況下，客人看著自己畫面上的條、在綠色中央放開，房主要判成「完美」；太早放要判不好。
用法：online_meter.py"""
import asyncio,collections
from online_pair import Pair
async def main():
    async with Pair(port=9340,q='manual&fast&pr=.5&botinput&norender&q=600') as P:
        ok=True
        import sys
        for lag in map(int,sys.argv[1:] or (20,60,110)):
            await P.start(room=f'm{lag}',qlen=600,lag=lag,loss=.03)
            for i in range(60): await P.step(6)
            for want,off in (('perfect',0),('early',-.16)):
                R=collections.Counter(); D=[]
                for k in range(8):
                    await P.h.evaluate("""()=>{const g=__g,S=g.S;g.resetPossession(0,'man',null);S.shotClock=22;const p=g.teams[0][0],s=S.attack[0];g.humans[0].p=p;g.setCtrl(g.teams[0][2]);window.Q=p;p.shotGrade=undefined;for(const q of g.teams[1])if(Math.hypot(q.pos.x-p.pos.x,q.pos.z-p.pos.z)<3)g.setPos(q,-s*4,5,0);window.__shots=[]}""")
                    for i in range(3): await P.step(6)
                    await P.g.evaluate("([o])=>{window.PR=0;window.OFF=o;window.LOG=null}",[off])
                    G="const p=g.ctrl2(),I=g.inp;I.x=I.z=I.mag=0;if(!PR){PR=1;I.b1Down=true;I.b1=true}else if(PR===1&&p&&p.sh&&p.sh.R>0&&p.sh.t>=p.sh.T+OFF){PR=2;I.b1=false;I.b1Up=true;LOG=[p.sh.t,p.sh.T]}"
                    for i in range(16): await P.step(6,"g.inp.x=g.inp.z=g.inp.mag=0;for(const q of g.teams[1])q.contestT=0",G)
                    r=await P.h.evaluate("()=>[Q.shotGrade,Q.timingErr,(window.__shots||[]).length&&__shots[0].k]"); l=await P.g.evaluate("()=>LOG"); R[r[0]]+=1; D.append(round(r[1]*1000) if r[1] is not None else None)
                    for i in range(8): await P.step(6)
                print(f'單程延遲 {lag} 毫秒｜客人在{"正中央" if off==0 else "太早"}放開 →',dict(R),'誤差毫秒',D,'來回',round(await P.g.evaluate("()=>__g.LINK.rtt||0"),3),flush=True); ok&=lag>60 or (R['perfect']>=6 if off==0 else R['perfect']<=1+lag/12)
            if lag==60:   # 傳球鍵（搖桿指方向）、直接點隊友、切換防守的人
                for how in ('btn','tap','swap'):
                    await P.h.evaluate("(how)=>{const g=__g,S=g.S;g.resetPossession(how==='swap'?1:0,'man',null);S.shotClock=22;const p=g.teams[0][0];g.humans[0].p=how==='swap'?g.teams[0][4]:p;g.setCtrl(g.teams[0][2]);window.LP=null;window.LO=null}",how)
                    for i in range(6): await P.step(6)
                    await P.g.evaluate("()=>{window.PR=0}")
                    G={'btn':"const p=g.ctrl2(),I=g.inp,q=g.teams[0][1],x=q.pos.x-p.pos.x,z=q.pos.z-p.pos.z,l=Math.hypot(x,z);I.x=x/l;I.z=z/l;I.mag=1;if(i===5&&!PR){PR=1;I.b2Down=true}",
                       'tap':"g.inp.x=g.inp.z=g.inp.mag=0;if(!PR){PR=1;g.LINK.tr.send(JSON.stringify({k:'tap',p:3}),true)}",'swap':"g.inp.x=g.inp.z=g.inp.mag=0;if(!PR){PR=1;g.inp.b4Down=true}"}[how]
                    for i in range(14): await P.step(6,"g.inp.x=g.inp.z=g.inp.mag=0;const b=g.ball;if(b.pass){window.LP=[b.pass.from.num,b.pass.to.num]}",G)
                    r=await P.h.evaluate("()=>[window.LP,__g.LINK.seat.p.num,__g.teams[0].map(p=>p.num),__g.ball.holder&&__g.ball.holder.num+(__g.ball.holder.team?'敵':''),__g.ball.state,'房主'+__g.ctrl2().num]"); c=await P.g.evaluate("()=>__g.ctrl2().num"); print(how,'傳球',r[0],'客人現在操作',r[1],'客人畫面',c,'五人',r[2],'球在',r[3:],flush=True)
                    ok&=c==r[1] and (r[1]!=r[2][4] if how=='swap' else bool(r[0]) and r[0][0]==r[2][0] and (how=='btn' or r[0][1]==r[2][3]))
            for p in P.p: await p.evaluate("()=>{__g.linkEnd()}")
        assert ok and not P.err,P.err[:2]; print('通過')
if __name__=='__main__': asyncio.run(main())
