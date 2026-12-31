"""對手進球後我方底線發球，對手全場緊迫：發球時就要站好三個人壓、兩個人留守，接到球以後不能有人從前場折返衝回後場。
press_shape.py [場數=6] [clubs=1,3] [press|man]；PRINT=1 印出每半秒十個人的位置（攻向為正，負＝後場）"""
import sys,asyncio,json,statistics as st; import os; from play import G
JS=r'''([n,mode,gl])=>{const g=__g,S=g.S,b=g.ball,I=g.inp;globalThis.LITE=1;Object.assign(globalThis,gl);let r=n*7919+5;Math.random=()=>{r=(r+0x6D2B79F5)>>>0;let t=Math.imul(r^r>>>15,1|r);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 g.newGame();S.introT=99;for(let i=0;i<4000;i++){g.tick(1);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}const q=b.holder;
  if(S.phase==='live'&&S.poss===1&&S.fc&&q?.team===1&&!q.action&&!q.appr&&!q.queue&&q.jy<=.06&&!q.A.bl.fly)break}
 // 對手直接上籃得分：真的走一次「進球 → 底線發球」
 S.quarter=1;S.clock=57;S.score=[6,6];const s1=S.attack[1];const sh=b.holder;
 // 剛過半場時可能已在傳球。只給 forceMake 會漏掉這次出手，誤把防守籃板當成底線發球。
 if(!sh||sh.team!==1||sh.action||sh.jy>.06||sh.A.bl.fly)throw Error('沒等到可出手的持球者 '+n);
 g.setPos(sh,s1*11.2,1.2,s1*Math.PI/2);sh.forceMake=true;g.startShot(sh,'float');
 let inbound=false;
 const L=[];let got=-1,rec=0,start=null;const s0=S.attack[0];
 for(let f=0;f<60*22;f++){I.b1Down=I.b1Up=I.b2Down=false;I.x=I.z=I.mag=0;I.sprintHeld=false;
  if(mode!=='auto')S.defense[1]=mode;
  const p=g.ctrl2(),h=b.holder;
  if(S.poss===0&&S.phase==='live'&&h===p&&p.team===0){if(got<0){got=f;start=null}I.x=s0*.9;I.z=.1;I.mag=1}
  if(S.phase==='inbound'&&S.ib&&S.ib.team===0&&h===S.ib.thrower){if(S.score[1]===8&&S.score[0]===6)inbound=true;if((S.__w=(S.__w||0)+1)===100)I.b2Down=true}else S.__w=0;
  g.tick(1);if(g.CIN.p){g.CIN.skip=true;g.cineStep(1/60)}
  if(S.poss===0&&(S.phase==='inbound'||S.phase==='live'||S.phase==='dead')){const X=t=>g.teams[t].map(q=>+(q.pos.x*s0).toFixed(1));if(!start&&got>=0)start=[X(0),X(1)];if(rec++%30===0)L.push([S.phase,got<0?'':((f-got)/60).toFixed(1),h?h.team+':'+h.idx:'-',X(0),X(1)]);if(got>=0&&f-got>60*6)break}
  if(S.poss===1&&got>=0)break}
 if(!inbound||got<0)throw Error('未完成進球、發球、接球 '+n+' '+S.score+' '+S.phase+' '+got);
 return {L,def:S.defense[1],got,start,end:[g.teams[0].map(q=>+(q.pos.x*s0).toFixed(1)),g.teams[1].map(q=>+(q.pos.x*s0).toFixed(1))],why:S.phase+' '+S.poss+' fc'+S.fc}}'''
async def main():
    A=sys.argv[1:]+['6','1,3','press'][len(sys.argv)-1:]; bad=0; seen=0
    async with G(9391,(300,200),'manual&botinput&fast&pr=.3&norender&q=300&clubs='+A[1]) as g:
        await g.pg.wait_for_function("()=>__g.roster.flat().every(p=>p.A)",timeout=90000)
        for n in range(int(A[0])):
            r=await g.ev(JS,[n+1,A[2],{}]); L=[x for x in r['L'] if x[0]=='live']
            if os.environ.get('PRINT'):
                print('---',n,r['def'],r['why'])
                for x in r['L']: print('  ',*x)
            assert L, (n, r['why'], r['L'][-2:])
            seen+=1; at=L[0]; back=[]
            for t in (3,4):
                for i in range(5):
                    if at[t][i]>2 and min(x[t][i] for x in L)<-1.5: back.append(('進攻','防守')[t-3]+str(i))
            up=sum(x<0 for x in at[4]); print(n,'接到球時 防守方在後場',up,'人，進攻方在前場',sum(x>0 for x in at[3]),'人，折返的人',back or '無'); bad+=bool(back) or A[2]=='press' and not 2<=up<=4
        assert seen==int(A[0])>0 and not bad and not g.err,(seen,bad,g.err[:2])
asyncio.run(main())
